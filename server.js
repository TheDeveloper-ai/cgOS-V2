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

app.get('/api/chat/channels', (_req, res) => {
  res.json({ channels: CHANNELS });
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
const wss = new WebSocketServer({ server, path: '/ws/chat', maxPayload: 64 * 1024 });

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

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});

