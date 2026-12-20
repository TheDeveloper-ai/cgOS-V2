import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

app.use(express.static(__dirname, { dotfiles: 'ignore' }));
app.use(express.json({ limit: '512kb' }));

app.get('/api/chat/channels', (_req, res) => {
  res.json({ channels: CHANNELS });
});

/* ------------------------------------------------------------------
   Assistant — secure backend for the cgOS AI app.
   The API key lives only in the server process environment
   (GEMINI_API_KEY, delivered by the platform secret store). It is never
   written to the repo and never sent to the browser.
------------------------------------------------------------------- */

const ASSISTANT_MODEL = process.env.ASSISTANT_MODEL || 'gemini-3.5-flash-lite';
const ASSISTANT_SYSTEM = [
  'You are Assistant, the built-in AI companion of cgOS V2, a cinematic web desktop.',
  'Be concise, warm and precise. Use short paragraphs and markdown when it helps',
  '(lists, bold, inline code, fenced code blocks). Never invent system capabilities.',
  'If asked about cgOS, its apps are Achroma (private browser), cgChess, App Store,',
  'Movies, Music, Global Chat, Camera, Camera Roll and Settings.'
].join(' ');

function assistantKey() {
  const key = process.env.GEMINI_API_KEY;
  return typeof key === 'string' && key.trim() ? key.trim() : '';
}

app.get('/api/assistant/status', (_req, res) => {
  res.json({ configured: Boolean(assistantKey()), model: ASSISTANT_MODEL });
});

app.post('/api/assistant/chat', async (req, res) => {
  const key = assistantKey();
  if (!key) {
    res.status(503).json({
      error: 'not_configured',
      message: 'Assistant is not connected yet. Add GEMINI_API_KEY in the app secrets, then try again.'
    });
    return;
  }

  const input = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const contents = [];
  for (const item of input.slice(-40)) {
    if (!item || typeof item.content !== 'string') continue;
    const text = item.content.replace(/\u0000/g, '').trim().slice(0, 12000);
    if (!text) continue;
    const role = item.role === 'assistant' ? 'model' : 'user';
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += '\n\n' + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  if (!contents.length) {
    res.status(400).json({ error: 'empty', message: 'Send at least one message.' });
    return;
  }
  if (contents[0].role !== 'user') {
    contents.unshift({ role: 'user', parts: [{ text: 'Hello' }] });
  }

  const controller = new AbortController();
  // Abort the upstream request only when the browser really disconnects.
  // req 'close' fires as soon as the body is consumed, so listen on res.
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  let upstream;
  try {
    upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ASSISTANT_MODEL)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: ASSISTANT_SYSTEM }] },
          contents,
          generationConfig: { temperature: 0.8, topP: 0.95, maxOutputTokens: 2048 }
        }),
        signal: controller.signal
      }
    );
  } catch (err) {
    if (controller.signal.aborted) return;
    res.status(502).json({ error: 'upstream_unreachable', message: 'Could not reach the AI service. Check the server connection.' });
    return;
  }

  if (!upstream.ok || !upstream.body) {
    let detail = '';
    try {
      const body = await upstream.text();
      detail = body.slice(0, 400);
      console.warn('Assistant upstream error', upstream.status, detail);
    } catch {
      /* ignore */
    }
    const message = upstream.status === 401 || upstream.status === 403
      ? 'The AI key was rejected. Update GEMINI_API_KEY in the app secrets.'
      : upstream.status === 429
        ? 'The AI service is rate limited right now. Try again in a moment.'
        : 'The AI service returned an error. Try again.';
    res.status(502).json({ error: 'upstream_error', status: upstream.status, message });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const decoder = new TextDecoder();
  let buffer = '';
  let sent = 0;

  const emit = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    for await (const chunk of upstream.body) {
      if (controller.signal.aborted) break;
      buffer += decoder.decode(chunk, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') continue;
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          continue;
        }
        const parts = parsed?.candidates?.[0]?.content?.parts;
        if (!Array.isArray(parts)) continue;
        for (const part of parts) {
          if (typeof part.text === 'string' && part.text) {
            sent += part.text.length;
            emit({ text: part.text });
          }
        }
      }
    }
    emit({ done: true });
  } catch (err) {
    if (!controller.signal.aborted) {
      console.warn('Assistant stream failed:', err.message);
      emit({ error: 'stream_failed', message: 'The response was interrupted. Try again.' });
    }
  } finally {
    res.end();
  }
  if (sent === 0 && !controller.signal.aborted) {
    // Nothing to do — the done frame above lets the client close cleanly.
  }
});

app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  next();
});

const CHANNELS = [
  { id: 'general', name: 'general', category: 'GLOBAL CHANNELS', topic: 'Global hangout for everyone on cgOS' },
  { id: 'random', name: 'random', category: 'GLOBAL CHANNELS', topic: 'Off-topic banter, memes, and chill talk' },
  { id: 'homework', name: 'homework-help', category: 'STUDY & TECH', topic: 'Study together, ask questions, and share tips' },
  { id: 'showcase', name: 'camera-showcase', category: 'COMMUNITY', topic: 'Share thoughts on photography and video clips' }
];

const HISTORY_FILE = path.join(__dirname, '.cgos-chat-history.json');
const MAX_MESSAGES_PER_CHANNEL = 200;
const VALID_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_REACTIONS = ['👍', '❤️', '😂', '🔥', '👀', '🎉', '💀', '✨'];

const messagesByChannel = new Map();
for (const ch of CHANNELS) {
  messagesByChannel.set(ch.id, []);
}

function loadHistory() {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
      for (const ch of CHANNELS) {
        if (Array.isArray(raw[ch.id])) {
          messagesByChannel.set(ch.id, raw[ch.id].slice(-MAX_MESSAGES_PER_CHANNEL));
        }
      }
    }
  } catch (err) {
    console.warn('Could not load chat history:', err.message);
  }
}
loadHistory();

let saveTimer = null;
function scheduleSaveHistory() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const out = {};
    for (const [chId, list] of messagesByChannel.entries()) {
      out[chId] = list.slice(-MAX_MESSAGES_PER_CHANNEL);
    }
    fs.promises.writeFile(HISTORY_FILE, JSON.stringify(out), 'utf8').catch((err) => {
      console.warn('Failed to save chat history:', err.message);
    });
  }, 500);
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

// Map<WebSocket, ClientSession>
const clients = new Map();
// Map<channelId, Map<userId, { username, expiresAt }>>
const typingByChannel = new Map();
for (const ch of CHANNELS) {
  typingByChannel.set(ch.id, new Map());
}

function cleanStr(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizeUserProfile(raw) {
  const userId = cleanStr(raw?.userId, 48) || crypto.randomUUID();
  const username = cleanStr(raw?.username, 24);
  const color = typeof raw?.color === 'string' && VALID_COLOR_RE.test(raw.color) ? raw.color : '#5865F2';
  const status = cleanStr(raw?.status, 60) || 'Online';
  const avatarIcon = cleanStr(raw?.avatarIcon, 8) || '';
  return { userId, username, color, status, avatarIcon };
}

function getOnlineMembers() {
  const unique = new Map();
  for (const session of clients.values()) {
    if (!session.user) continue;
    unique.set(session.user.userId, {
      userId: session.user.userId,
      username: session.user.username,
      color: session.user.color,
      status: session.user.status,
      avatarIcon: session.user.avatarIcon,
      activeChannel: session.channelId
    });
  }
  return Array.from(unique.values()).sort((a, b) => a.username.localeCompare(b.username));
}

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  for (const ws of clients.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function broadcastMembers() {
  broadcast({ type: 'members:update', members: getOnlineMembers() });
}

function getActiveTypers(channelId) {
  const chMap = typingByChannel.get(channelId);
  if (!chMap) return [];
  const now = Date.now();
  const active = [];
  for (const [uid, info] of chMap.entries()) {
    if (info.expiresAt <= now) {
      chMap.delete(uid);
    } else {
      active.push({ userId: uid, username: info.username });
    }
  }
  return active;
}

function broadcastTyping(channelId) {
  broadcast({
    type: 'typing:update',
    channelId,
    typers: getActiveTypers(channelId)
  });
}

setInterval(() => {
  const now = Date.now();
  for (const [chId, chMap] of typingByChannel.entries()) {
    let changed = false;
    for (const [uid, info] of chMap.entries()) {
      if (info.expiresAt <= now) {
        chMap.delete(uid);
        changed = true;
      }
    }
    if (changed) broadcastTyping(chId);
  }
}, 2000);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  const session = {
    user: null,
    channelId: 'general',
    rateTimestamps: []
  };
  clients.set(ws, session);

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  // Immediately send initial public channels & current members
  sendJson(ws, {
    type: 'sync:state',
    channels: CHANNELS,
    members: getOnlineMembers(),
    history: Object.fromEntries(
      CHANNELS.map((ch) => [ch.id, (messagesByChannel.get(ch.id) || []).slice(-100)])
    )
  });

  ws.on('message', (rawBuf) => {
    let data;
    try {
      data = JSON.parse(rawBuf.toString('utf8'));
    } catch {
      return;
    }
    if (!data || typeof data.type !== 'string') return;

    switch (data.type) {
      case 'user:join': {
        const profile = sanitizeUserProfile(data.user);
        if (profile.username.length < 2) {
          sendJson(ws, { type: 'error', message: 'Username must be at least 2 characters.' });
          return;
        }
        const wasLoggedIn = Boolean(session.user);
        const previousName = session.user?.username;
        session.user = profile;
        if (CHANNELS.some((c) => c.id === data.channelId)) {
          session.channelId = data.channelId;
        }
        sendJson(ws, {
          type: 'user:joined_ack',
          user: profile,
          channels: CHANNELS,
          members: getOnlineMembers(),
          history: Object.fromEntries(
            CHANNELS.map((ch) => [ch.id, (messagesByChannel.get(ch.id) || []).slice(-100)])
          )
        });
        broadcastMembers();

        if (!wasLoggedIn) {
          // Optional subtle system notice only if user explicitly joined fresh
        } else if (previousName && previousName !== profile.username) {
          broadcast({
            type: 'user:renamed',
            userId: profile.userId,
            oldName: previousName,
            newName: profile.username
          });
        }
        break;
      }

      case 'channel:switch': {
        if (!CHANNELS.some((c) => c.id === data.channelId)) return;
        if (session.user && session.channelId !== data.channelId) {
          const prevMap = typingByChannel.get(session.channelId);
          if (prevMap && prevMap.delete(session.user.userId)) {
            broadcastTyping(session.channelId);
          }
        }
        session.channelId = data.channelId;
        sendJson(ws, {
          type: 'channel:history',
          channelId: data.channelId,
          messages: (messagesByChannel.get(data.channelId) || []).slice(-100)
        });
        broadcastMembers();
        break;
      }

      case 'message:send': {
        if (!session.user) {
          sendJson(ws, { type: 'error', message: 'Create a username before sending messages.' });
          return;
        }
        const channelId = CHANNELS.some((c) => c.id === data.channelId) ? data.channelId : session.channelId;
        const content = typeof data.content === 'string'
          ? data.content.replace(/\r\n/g, '\n').trim().slice(0, 2000)
          : '';
        if (!content) return;

        // Rate limiting: max 8 messages per 5s
        const now = Date.now();
        session.rateTimestamps = session.rateTimestamps.filter((t) => now - t < 5000);
        if (session.rateTimestamps.length >= 8) {
          sendJson(ws, { type: 'error', message: 'You are sending messages too fast. Slow down a moment.' });
          return;
        }
        session.rateTimestamps.push(now);

        const list = messagesByChannel.get(channelId);
        const clientMsgId = cleanStr(data.clientMsgId, 64) || null;
        if (clientMsgId && list.some((m) => m.clientMsgId === clientMsgId)) {
          return; // Idempotent guard
        }

        let replyTo = null;
        if (data.replyTo && typeof data.replyTo.id === 'string') {
          const target = list.find((m) => m.id === data.replyTo.id);
          if (target) {
            replyTo = {
              id: target.id,
              username: target.username,
              color: target.color,
              snippet: target.content.slice(0, 90)
            };
          }
        }

        const msg = {
          id: crypto.randomUUID(),
          clientMsgId,
          channelId,
          userId: session.user.userId,
          username: session.user.username,
          color: session.user.color,
          avatarIcon: session.user.avatarIcon,
          content,
          replyTo,
          reactions: {},
          timestamp: now,
          edited: false
        };

        list.push(msg);
        if (list.length > MAX_MESSAGES_PER_CHANNEL) {
          list.splice(0, list.length - MAX_MESSAGES_PER_CHANNEL);
        }

        // Clear typing indicator for this user
        const tMap = typingByChannel.get(channelId);
        if (tMap && tMap.delete(session.user.userId)) {
          broadcastTyping(channelId);
        }

        scheduleSaveHistory();
        broadcast({ type: 'message:created', channelId, message: msg });
        break;
      }

      case 'message:delete': {
        if (!session.user) return;
        const channelId = CHANNELS.some((c) => c.id === data.channelId) ? data.channelId : session.channelId;
        const list = messagesByChannel.get(channelId);
        const idx = list.findIndex((m) => m.id === data.messageId);
        if (idx === -1) return;
        if (list[idx].userId !== session.user.userId) {
          sendJson(ws, { type: 'error', message: 'You can only delete your own messages.' });
          return;
        }
        list.splice(idx, 1);
        scheduleSaveHistory();
        broadcast({ type: 'message:deleted', channelId, messageId: data.messageId });
        break;
      }

      case 'reaction:toggle': {
        if (!session.user) return;
        const channelId = CHANNELS.some((c) => c.id === data.channelId) ? data.channelId : session.channelId;
        const emoji = typeof data.emoji === 'string' ? data.emoji : '';
        if (!ALLOWED_REACTIONS.includes(emoji)) return;

        const list = messagesByChannel.get(channelId);
        const msg = list.find((m) => m.id === data.messageId);
        if (!msg) return;

        if (!msg.reactions) msg.reactions = {};
        if (!Array.isArray(msg.reactions[emoji])) msg.reactions[emoji] = [];

        const uid = session.user.userId;
        const existingIdx = msg.reactions[emoji].indexOf(uid);
        if (existingIdx > -1) {
          msg.reactions[emoji].splice(existingIdx, 1);
          if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
        } else {
          msg.reactions[emoji].push(uid);
        }

        scheduleSaveHistory();
        broadcast({
          type: 'reaction:updated',
          channelId,
          messageId: msg.id,
          reactions: msg.reactions
        });
        break;
      }

      case 'typing:set': {
        if (!session.user) return;
        const channelId = CHANNELS.some((c) => c.id === data.channelId) ? data.channelId : session.channelId;
        const tMap = typingByChannel.get(channelId);
        if (!tMap) return;
        if (data.isTyping) {
          tMap.set(session.user.userId, {
            username: session.user.username,
            expiresAt: Date.now() + 4500
          });
        } else {
          tMap.delete(session.user.userId);
        }
        broadcastTyping(channelId);
        break;
      }
    }
  });

  ws.on('close', () => {
    const s = clients.get(ws);
    clients.delete(ws);
    if (s?.user) {
      const tMap = typingByChannel.get(s.channelId);
      if (tMap && tMap.delete(s.user.userId)) {
        broadcastTyping(s.channelId);
      }
      broadcastMembers();
    }
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

/* ------------------------------------------------------------------
   cgChess multiplayer lobby — real-time rooms over a dedicated socket.
   The server is authoritative for whose turn it is, the clock values it
   broadcasts and the lobby lifecycle; clients own chess rules.
------------------------------------------------------------------- */

const CHESS_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const chessWss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

// One upgrade router for both real-time endpoints (two path-scoped servers
// cannot share the same HTTP server: the first one rejects the other's path).
server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    pathname = '';
  }
  if (pathname === '/ws/chat') {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  } else if (pathname === '/ws/chess') {
    chessWss.handleUpgrade(req, socket, head, (ws) => chessWss.emit('connection', ws, req));
  } else {
    socket.destroy();
  }
});
const chessLobbies = new Map();
const chessClients = new Map();
const LOBBY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function chessSend(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function chessToken(raw) {
  return cleanStr(raw, 64);
}

function lobbyCode() {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) code += LOBBY_ALPHABET[Math.floor(Math.random() * LOBBY_ALPHABET.length)];
  } while (chessLobbies.has(code));
  return code;
}

function publicLobby(lobby) {
  return {
    code: lobby.code,
    category: lobby.category,
    initial: lobby.initial,
    increment: lobby.increment,
    status: lobby.status,
    white: lobby.white ? { name: lobby.white.name, connected: lobby.white.connected } : null,
    black: lobby.black ? { name: lobby.black.name, connected: lobby.black.connected } : null,
    fen: lobby.fen,
    moves: lobby.moves.slice(-400),
    clock: { w: Math.max(0, Math.round(lobby.clock.w)), b: Math.max(0, Math.round(lobby.clock.b)) },
    turn: lobby.turn,
    result: lobby.result,
    reason: lobby.reason
  };
}

function lobbySockets(lobby) {
  const out = [];
  for (const [ws, session] of chessClients.entries()) {
    if (session.lobbyCode === lobby.code) out.push(ws);
  }
  return out;
}

function broadcastLobby(lobby) {
  const payload = { type: 'lobby:update', lobby: publicLobby(lobby) };
  for (const ws of lobbySockets(lobby)) chessSend(ws, payload);
}

function lobbyPlayer(lobby, token) {
  if (lobby.white && lobby.white.token === token) return { color: 'w', player: lobby.white };
  if (lobby.black && lobby.black.token === token) return { color: 'b', player: lobby.black };
  return null;
}

function findLobbyByToken(token) {
  if (!token) return null;
  for (const lobby of chessLobbies.values()) {
    const hit = lobbyPlayer(lobby, token);
    if (hit) return { lobby, color: hit.color };
  }
  return null;
}

function leaveLobby(ws, session, silent) {
  const lobby = session.lobbyCode ? chessLobbies.get(session.lobbyCode) : null;
  session.lobbyCode = null;
  session.color = null;
  if (!lobby) return;
  const hit = lobbyPlayer(lobby, session.token);
  if (!hit) return;
  const opponent = hit.color === 'w' ? lobby.black : lobby.white;

  if (lobby.status === 'playing' && opponent) {
    lobby.status = 'finished';
    lobby.result = hit.color === 'w' ? 'black' : 'white';
    lobby.reason = 'abandonment';
    const payload = { type: 'game:end', code: lobby.code, result: lobby.result, reason: lobby.reason };
    for (const other of lobbySockets(lobby)) chessSend(other, payload);
  }

  if (hit.color === 'w') lobby.white = null;
  else lobby.black = null;

  if (!lobby.white && !lobby.black) {
    chessLobbies.delete(lobby.code);
    return;
  }
  if (lobby.status === 'waiting') {
    lobby.status = 'waiting';
    lobby.fen = CHESS_START_FEN;
    lobby.moves = [];
    lobby.turn = 'w';
    lobby.result = null;
    lobby.reason = null;
  }
  if (!silent) broadcastLobby(lobby);
}

function validTimeControl(body) {
  const category = ['bullet', 'rapid', 'bolt'].includes(body?.category) ? body.category : 'rapid';
  const initial = Math.round(Number(body?.initial));
  const increment = Math.round(Number(body?.increment));
  if (!Number.isFinite(initial) || initial < 10 || initial > 3600) return null;
  if (!Number.isFinite(increment) || increment < 0 || increment > 60) return null;
  return { category, initial, increment };
}

chessWss.on('connection', (ws) => {
  ws.isAlive = true;
  const session = { token: null, name: 'Player', lobbyCode: null, color: null };
  chessClients.set(ws, session);

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (rawBuf) => {
    let data;
    try {
      data = JSON.parse(rawBuf.toString('utf8'));
    } catch {
      return;
    }
    if (!data || typeof data.type !== 'string') return;

    switch (data.type) {
      case 'hello': {
        session.token = chessToken(data.token) || crypto.randomUUID();
        session.name = cleanStr(data.name, 24) || 'Player';
        chessSend(ws, { type: 'hello', token: session.token });
        const found = findLobbyByToken(session.token);
        if (found) {
          const hit = lobbyPlayer(found.lobby, session.token);
          if (hit) hit.player.connected = true;
          session.lobbyCode = found.lobby.code;
          session.color = found.color;
          chessSend(ws, { type: 'lobby:update', lobby: publicLobby(found.lobby), color: found.color });
          broadcastLobby(found.lobby);
        }
        break;
      }

      case 'lobby:create': {
        if (!session.token) return;
        const tc = validTimeControl(data);
        if (!tc) {
          chessSend(ws, { type: 'lobby:error', message: 'Choose a valid time control.' });
          return;
        }
        leaveLobby(ws, session, true);
        const name = cleanStr(data.name, 24) || session.name;
        const wanted = data.color === 'b' ? 'b' : data.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : 'w';
        const code = lobbyCode();
        const player = { token: session.token, name, connected: true };
        const lobby = {
          code,
          category: tc.category,
          initial: tc.initial,
          increment: tc.increment,
          status: 'waiting',
          white: wanted === 'w' ? player : null,
          black: wanted === 'b' ? player : null,
          fen: CHESS_START_FEN,
          moves: [],
          clock: { w: tc.initial * 1000, b: tc.initial * 1000 },
          turn: 'w',
          result: null,
          reason: null,
          createdAt: Date.now()
        };
        chessLobbies.set(code, lobby);
        session.lobbyCode = code;
        session.color = wanted;
        session.name = name;
        chessSend(ws, { type: 'lobby:created', code, color: wanted, lobby: publicLobby(lobby) });
        break;
      }

      case 'lobby:join': {
        if (!session.token) return;
        const code = cleanStr(data.code, 8).toUpperCase();
        const lobby = chessLobbies.get(code);
        if (!lobby) {
          chessSend(ws, { type: 'lobby:error', message: 'No lobby found with that code.' });
          return;
        }
        const existing = lobbyPlayer(lobby, session.token);
        if (!existing && lobby.status !== 'waiting') {
          chessSend(ws, { type: 'lobby:error', message: 'That game has already started.' });
          return;
        }
        if (!existing && lobby.white && lobby.black) {
          chessSend(ws, { type: 'lobby:error', message: 'That lobby is full.' });
          return;
        }
        leaveLobby(ws, session, true);
        const name = cleanStr(data.name, 24) || session.name;
        let color = existing ? existing.color : lobby.white ? 'b' : 'w';
        const player = { token: session.token, name, connected: true };
        if (color === 'w') lobby.white = player;
        else lobby.black = player;
        session.lobbyCode = code;
        session.color = color;
        session.name = name;
        chessSend(ws, { type: 'lobby:joined', code, color, lobby: publicLobby(lobby) });
        broadcastLobby(lobby);
        break;
      }

      case 'game:start': {
        const lobby = session.lobbyCode ? chessLobbies.get(session.lobbyCode) : null;
        if (!lobby) return;
        if (!lobby.white || !lobby.black) {
          chessSend(ws, { type: 'lobby:error', message: 'Waiting for an opponent to join.' });
          return;
        }
        lobby.status = 'playing';
        lobby.fen = CHESS_START_FEN;
        lobby.moves = [];
        lobby.clock = { w: lobby.initial * 1000, b: lobby.initial * 1000 };
        lobby.turn = 'w';
        lobby.result = null;
        lobby.reason = null;
        const payload = { type: 'game:started', lobby: publicLobby(lobby) };
        for (const other of lobbySockets(lobby)) chessSend(other, payload);
        break;
      }

      case 'game:move': {
        const lobby = session.lobbyCode ? chessLobbies.get(session.lobbyCode) : null;
        if (!lobby || lobby.status !== 'playing') return;
        const hit = lobbyPlayer(lobby, session.token);
        if (!hit || hit.color !== lobby.turn) return;
        const fen = typeof data.fen === 'string' ? data.fen.slice(0, 160) : '';
        if (!/^[rnbqkpRNBQKP1-8/]+ [wb] [KQkq-]+ [a-h1-8-]+ \d+ \d+$/.test(fen)) return;
        const maxMs = (lobby.initial + lobby.increment * 200) * 1000;
        const clock = data.clock && typeof data.clock === 'object' ? data.clock : {};
        const clamp = (v, fallback) => {
          const n = Number(v);
          if (!Number.isFinite(n)) return fallback;
          return Math.max(0, Math.min(maxMs, Math.round(n)));
        };
        lobby.clock = {
          w: clamp(clock.w, lobby.clock.w),
          b: clamp(clock.b, lobby.clock.b)
        };
        lobby.fen = fen;
        lobby.turn = hit.color === 'w' ? 'b' : 'w';
        lobby.moves.push({
          from: cleanStr(data.from, 2),
          to: cleanStr(data.to, 2),
          promotion: cleanStr(data.promotion, 1) || null,
          san: cleanStr(data.san, 12),
          fen
        });
        if (lobby.moves.length > 600) lobby.moves.splice(0, lobby.moves.length - 600);
        const payload = {
          type: 'game:move',
          code: lobby.code,
          from: cleanStr(data.from, 2),
          to: cleanStr(data.to, 2),
          promotion: cleanStr(data.promotion, 1) || null,
          san: cleanStr(data.san, 12),
          fen,
          clock: lobby.clock,
          turn: lobby.turn
        };
        for (const other of lobbySockets(lobby)) chessSend(other, payload);
        break;
      }

      case 'game:resign': {
        const lobby = session.lobbyCode ? chessLobbies.get(session.lobbyCode) : null;
        if (!lobby || lobby.status !== 'playing') return;
        const hit = lobbyPlayer(lobby, session.token);
        if (!hit) return;
        lobby.status = 'finished';
        lobby.result = hit.color === 'w' ? 'black' : 'white';
        lobby.reason = 'resignation';
        const payload = { type: 'game:end', code: lobby.code, result: lobby.result, reason: lobby.reason };
        for (const other of lobbySockets(lobby)) chessSend(other, payload);
        break;
      }

      case 'game:end': {
        const lobby = session.lobbyCode ? chessLobbies.get(session.lobbyCode) : null;
        if (!lobby || lobby.status !== 'playing') return;
        const hit = lobbyPlayer(lobby, session.token);
        if (!hit) return;
        const result = ['white', 'black', 'draw'].includes(data.result) ? data.result : null;
        if (!result) return;
        lobby.status = 'finished';
        lobby.result = result;
        lobby.reason = cleanStr(data.reason, 32) || 'game over';
        const payload = { type: 'game:end', code: lobby.code, result, reason: lobby.reason };
        for (const other of lobbySockets(lobby)) chessSend(other, payload);
        break;
      }

      case 'game:sync': {
        const code = cleanStr(data.code, 8).toUpperCase() || session.lobbyCode;
        const lobby = code ? chessLobbies.get(code) : null;
        if (!lobby) {
          chessSend(ws, { type: 'lobby:error', message: 'That lobby is no longer available.' });
          return;
        }
        const hit = lobbyPlayer(lobby, session.token);
        chessSend(ws, { type: 'lobby:update', lobby: publicLobby(lobby), color: hit ? hit.color : null });
        break;
      }

      case 'lobby:leave': {
        leaveLobby(ws, session, false);
        chessSend(ws, { type: 'lobby:left' });
        break;
      }
    }
  });

  ws.on('close', () => {
    const s = chessClients.get(ws);
    chessClients.delete(ws);
    if (!s || !s.lobbyCode) return;
    const lobby = chessLobbies.get(s.lobbyCode);
    if (!lobby) return;
    const hit = lobbyPlayer(lobby, s.token);
    if (!hit) return;
    hit.player.connected = false;
    const payload = { type: 'opponent:left', code: lobby.code };
    for (const other of lobbySockets(lobby)) chessSend(other, payload);
    broadcastLobby(lobby);
  });
});

setInterval(() => {
  for (const ws of chessWss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, lobby] of chessLobbies.entries()) {
    if (lobby.createdAt < cutoff && lobby.status !== 'playing') chessLobbies.delete(code);
  }
}, 10 * 60 * 1000);

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});

