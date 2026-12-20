// app.js — cgChess application: UI, game flow, ELO, multiplayer client, sounds, clocks.
//
// Rules are handled exclusively by chess.js (vendor/chess.js). Bot strength is
// provided by vendor/stockfish.js driven through engine.js. No external
// network requests are made apart from the Google Fonts stylesheet (loaded by
// index.html) and the local multiplayer WebSocket.

import { Chess } from './vendor/chess.js';
import { BOTS, TIERS, mulberry32, hashString } from './bots.js';
import { ChessEngine } from './engine.js';

// ============================================================================
// Tiny DOM + misc helpers
// ============================================================================

const $ = (id) => document.getElementById(id);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastTimer = null;
function toast(message, isError) {
  const t = $('toast');
  t.textContent = message;
  t.classList.toggle('error', !!isError);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, 2600);
}

function askConfirm(title, text) {
  return new Promise((resolve) => {
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm').hidden = false;
    const done = (val) => {
      $('confirm').hidden = true;
      $('confirm-yes').onclick = null;
      $('confirm-no').onclick = null;
      resolve(val);
    };
    $('confirm-yes').onclick = () => done(true);
    $('confirm-no').onclick = () => done(false);
  });
}

function fmtClock(ms) {
  if (ms < 0) ms = 0;
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (ms < 20000) {
    const tenths = Math.floor(ms / 100) % 10;
    return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`;
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    /* storage unavailable */
  }
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

// ============================================================================
// Settings (sound / board theme) — persisted separately from the profile
// ============================================================================

const settings = Object.assign(
  { volume: 70, muted: false, theme: 'midnight' },
  load('cgos_chess_settings_v1', {})
);

function saveSettings() {
  store('cgos_chess_settings_v1', settings);
}

// ============================================================================
// Sounds — WebAudio synthesized, no external assets
// ============================================================================

const Sound = {
  ctx: null,
  master: null,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = settings.muted ? 0 : settings.volume / 100;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  },

  applyVolume() {
    if (this.master) {
      this.master.gain.value = settings.muted ? 0 : settings.volume / 100;
    }
  },

  tone(freq, dur, type, gain, when = 0) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  },

  noise(dur, gain, when = 0) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  },

  play(kind) {
    if (settings.muted || settings.volume === 0) return;
    if (!this.ensure()) return;
    try {
      switch (kind) {
        case 'move':
          this.tone(460 + Math.random() * 60, 0.07, 'triangle', 0.35);
          this.noise(0.03, 0.08);
          break;
        case 'capture':
          this.tone(180, 0.11, 'sawtooth', 0.22);
          this.noise(0.09, 0.3);
          break;
        case 'check':
          this.tone(660, 0.09, 'square', 0.16);
          this.tone(880, 0.1, 'square', 0.14, 0.09);
          break;
        case 'promote':
          this.tone(523, 0.08, 'sine', 0.25);
          this.tone(784, 0.1, 'sine', 0.25, 0.08);
          this.tone(1047, 0.14, 'sine', 0.25, 0.16);
          break;
        case 'start':
          this.tone(392, 0.1, 'sine', 0.22);
          this.tone(523, 0.12, 'sine', 0.22, 0.1);
          break;
        case 'win':
          this.tone(523, 0.12, 'sine', 0.26);
          this.tone(659, 0.12, 'sine', 0.26, 0.11);
          this.tone(784, 0.22, 'sine', 0.28, 0.22);
          break;
        case 'lose':
          this.tone(392, 0.14, 'sine', 0.24);
          this.tone(311, 0.14, 'sine', 0.24, 0.13);
          this.tone(233, 0.26, 'sine', 0.26, 0.26);
          break;
        case 'draw':
          this.tone(440, 0.12, 'sine', 0.22);
          this.tone(440, 0.16, 'sine', 0.18, 0.14);
          break;
        case 'lowtime':
          this.tone(880, 0.06, 'square', 0.18);
          break;
        default:
          break;
      }
    } catch (_) {
      /* audio hiccup — never fatal */
    }
  },
};

document.addEventListener(
  'pointerdown',
  () => {
    if (Sound.ctx && Sound.ctx.state === 'suspended') Sound.ctx.resume().catch(() => {});
  },
  { capture: true }
);

function applySoundUI() {
  $('sound-icon').textContent = settings.muted || settings.volume === 0 ? '\u{1F507}' : '\u{1F50A}';
  $('sound-toggle').classList.toggle('muted', settings.muted || settings.volume === 0);
  $('sound-volume').value = String(settings.volume);
}

$('sound-toggle').addEventListener('click', () => {
  settings.muted = !settings.muted;
  saveSettings();
  Sound.ensure();
  Sound.applyVolume();
  applySoundUI();
  if (!settings.muted) Sound.play('move');
});

$('sound-volume').addEventListener('input', () => {
  settings.volume = parseInt($('sound-volume').value, 10) || 0;
  if (settings.volume > 0) settings.muted = false;
  saveSettings();
  Sound.ensure();
  Sound.applyVolume();
  applySoundUI();
});

// ============================================================================
// Profile — local ELO, per time-control category, localStorage
// ============================================================================

const PROFILE_KEY = 'cgos_chess_profile_v1';
const K_FACTOR = 24;

function defaultProfile() {
  return {
    ratings: {
      bullet: { rating: 1200, w: 0, l: 0, d: 0 },
      rapid: { rating: 1200, w: 0, l: 0, d: 0 },
      bolt: { rating: 1200, w: 0, l: 0, d: 0 },
    },
    history: [],
  };
}

let profile = (() => {
  const p = load(PROFILE_KEY, null);
  if (!p || !p.ratings) return defaultProfile();
  const d = defaultProfile();
  for (const cat of ['bullet', 'rapid', 'bolt']) {
    p.ratings[cat] = Object.assign(d.ratings[cat], p.ratings[cat] || {});
  }
  p.history = Array.isArray(p.history) ? p.history : [];
  return p;
})();

function saveProfile() {
  store(PROFILE_KEY, profile);
}

// ELO: expected score formula, K=24, opponent rating = bot rating.
function recordResult(category, opponent, oppRating, score) {
  const r = profile.ratings[category];
  const expected = 1 / (1 + Math.pow(10, (oppRating - r.rating) / 400));
  const delta = Math.round(K_FACTOR * (score - expected));
  const before = r.rating;
  r.rating = Math.max(100, r.rating + delta);
  if (score === 1) r.w += 1;
  else if (score === 0) r.l += 1;
  else r.d += 1;
  profile.history.push({
    ts: Date.now(),
    opp: opponent,
    oppRating,
    result: score,
    delta: r.rating - before,
    ratingAfter: r.rating,
    category,
    mode: 'bot',
  });
  if (profile.history.length > 200) profile.history = profile.history.slice(-200);
  saveProfile();
  return { before, after: r.rating, delta: r.rating - before };
}

// ============================================================================
// Time controls
// ============================================================================

const TIME_CONTROLS = {
  bullet: [
    { id: '1+0', initial: 60, inc: 0 },
    { id: '1+1', initial: 60, inc: 1 },
    { id: '2+1', initial: 120, inc: 1 },
  ],
  rapid: [
    { id: '5+0', initial: 300, inc: 0 },
    { id: '10+0', initial: 600, inc: 0 },
    { id: '10+5', initial: 600, inc: 5 },
    { id: '15+10', initial: 900, inc: 10 },
  ],
  bolt: [
    { id: '30s', initial: 30, inc: 0 },
    { id: '1+0', initial: 60, inc: 0 },
    { id: '3+0', initial: 180, inc: 0 },
  ],
};

const CATEGORY_LABEL = { bullet: 'Bullet', rapid: 'Rapid', bolt: 'Bolt' };

function findTC(category, id) {
  const list = TIME_CONTROLS[category] || [];
  return list.find((t) => t.id === id) || list[0];
}

// ============================================================================
// Views / tabs
// ============================================================================

let currentView = 'bots';

function switchView(name) {
  currentView = name;
  for (const v of $$('[id^="view-"]')) v.classList.remove('active');
  const target = $(name === 'bots' ? 'view-bots' : name === 'mp' ? 'view-mp' : name === 'rating' ? 'view-rating' : 'view-game');
  // #view-game starts with the hidden attribute; class-based display cannot
  // override `[hidden] { display:none !important }`, so clear it explicitly.
  target.hidden = false;
  target.classList.add('active');
  for (const tab of $$('.tab')) tab.classList.toggle('active', tab.dataset.view === name);
  if (name === 'game') resumeClocks();
  else pauseClocks();
  if (name === 'rating') renderRating();
  if (name === 'mp') MP.ensureConnected();
  if (name === 'bots') renderBotGrid();
}

for (const tab of $$('.tab')) {
  tab.addEventListener('click', () => switchView(tab.dataset.view));
}

// ============================================================================
// Bot library
// ============================================================================

const tierById = Object.fromEntries(TIERS.map((t) => [t.id, t]));

function buildTierChips() {
  const wrap = $('bot-tier-chips');
  wrap.innerHTML = '';
  const all = el('button', 'tier-chip active', 'All bots');
  all.dataset.tier = 'all';
  wrap.appendChild(all);
  for (const t of TIERS) {
    const chip = el('button', 'tier-chip', `${t.label} (${t.min}\u2013${t.max})`);
    chip.dataset.tier = t.id;
    wrap.appendChild(chip);
  }
  wrap.addEventListener('click', (e) => {
    const chip = e.target.closest('.tier-chip');
    if (!chip) return;
    $('bot-tier-filter').value = chip.dataset.tier;
    for (const c of wrap.children) c.classList.toggle('active', c === chip);
    renderBotGrid();
  });
}

function botMatchesFilters(bot) {
  const q = $('bot-search').value.trim().toLowerCase();
  const tier = $('bot-tier-filter').value;
  if (tier !== 'all' && bot.tier !== tier) return false;
  if (q) {
    const hay = `${bot.name} ${bot.style} ${bot.personality} ${bot.quote} ${bot.openingName}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function renderBotGrid() {
  const grid = $('bot-grid');
  grid.innerHTML = '';
  const sort = $('bot-sort').value;
  let list = BOTS.filter(botMatchesFilters);
  if (sort === 'rating-asc') list = list.slice().sort((a, b) => a.rating - b.rating);
  else if (sort === 'rating-desc') list = list.slice().sort((a, b) => b.rating - a.rating);
  else if (sort === 'name') list = list.slice().sort((a, b) => a.name.localeCompare(b.name));

  $('bot-count').textContent = `${BOTS.length} bots \u00b7 ${list.length} shown`;
  $('bot-empty').hidden = list.length > 0;

  for (const bot of list) {
    const tier = tierById[bot.tier];
    const card = el('div', 'bot-card');
    card.style.setProperty('--tier-color', tier.color);
    card.style.setProperty('--tier-glow', hexToRgba(tier.color, 0.12));
    const top = el('div', 'bot-card-top');
    const avatar = el('div', 'avatar', bot.avatar);
    top.appendChild(avatar);
    const meta = el('div');
    meta.appendChild(el('div', 'bot-card-name', bot.name));
    meta.appendChild(el('div', 'bot-card-style', `${bot.style} \u00b7 ${tier.label}`));
    top.appendChild(meta);
    top.appendChild(el('div', 'bot-card-rating', String(bot.rating)));
    card.appendChild(top);
    card.appendChild(el('div', 'bot-card-quote', `\u201C${bot.quote}\u201D`));
    const bar = el('div', 'bot-card-bar');
    const fill = el('i');
    fill.style.width = `${Math.round(((bot.rating - 400) / 2500) * 100)}%`;
    bar.appendChild(fill);
    card.appendChild(bar);
    card.addEventListener('click', () => openBotProfile(bot));
    grid.appendChild(card);
  }
}

function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

$('bot-search').addEventListener('input', renderBotGrid);
$('bot-tier-filter').addEventListener('change', (e) => {
  for (const chip of $('bot-tier-chips').children) chip.classList.toggle('active', chip.dataset.tier === e.target.value);
  renderBotGrid();
});
$('bot-sort').addEventListener('change', renderBotGrid);

// ============================================================================
// Bot profile modal
// ============================================================================

let profileBot = null;
let profileColorChoice = 'random';

function fillTimeSelect(category, select, preferredId) {
  select.innerHTML = '';
  for (const tc of TIME_CONTROLS[category]) {
    const opt = el('option', null, `${CATEGORY_LABEL[category]} ${tc.id}`);
    opt.value = tc.id;
    if (tc.id === preferredId) opt.selected = true;
    select.appendChild(opt);
  }
}

function openBotProfile(bot) {
  profileBot = bot;
  const tier = tierById[bot.tier];
  const card = $('bot-profile');
  card.style.setProperty('--tier-color', tier.color);
  $('bp-avatar').textContent = bot.avatar;
  $('bp-name').textContent = bot.name;
  $('bp-tier').textContent = `${tier.label} \u00b7 ${bot.style}`;
  $('bp-tier').style.background = hexToRgba(tier.color, 0.22);
  $('bp-rating').textContent = String(bot.rating);
  $('bp-style').textContent = `Skill ${bot.skill}/20 \u00b7 depth ${bot.depth}`;
  $('bp-quote').textContent = `\u201C${bot.quote}\u201D`;
  $('bp-bio').textContent = bot.bio;
  $('bp-personality').textContent = `In its own words: ${bot.personality}.`;
  const rec = bot.record || { games: 0, wins: 0, draws: 0, losses: 0 };
  $('bp-stats').textContent = `Career: ${rec.games} games \u00b7 ${rec.wins}W ${rec.draws}D ${rec.losses}L`;
  $('bp-opening').textContent = `Signature opening: ${bot.openingName} (${bot.opening.join(' ')})`;
  const bars = bot.bars || {};
  for (const [key, id] of [
    ['aggression', 'bp-bar-aggression'],
    ['tactics', 'bp-bar-tactics'],
    ['positional', 'bp-bar-positional'],
    ['endurance', 'bp-bar-endurance'],
  ]) {
    const bar = $(id).querySelector('i');
    bar.style.width = `${Math.round((bars[key] ?? bot.aggression) * 100)}%`;
  }
  fillTimeSelect($('bp-category').value, $('bp-time'), '5+0');
  card.hidden = false;
}

$('bp-close').addEventListener('click', () => {
  $('bot-profile').hidden = true;
});
$('bot-profile').addEventListener('click', (e) => {
  if (e.target === $('bot-profile')) $('bot-profile').hidden = true;
});
$('bp-category').addEventListener('change', () => {
  fillTimeSelect($('bp-category').value, $('bp-time'), TIME_CONTROLS[$('bp-category').value][0].id);
});
$('bp-color').addEventListener('change', () => {
  profileColorChoice = $('bp-color').value;
});
$('bp-start').addEventListener('click', () => {
  if (!profileBot) return;
  const category = $('bp-category').value;
  const tc = findTC(category, $('bp-time').value);
  const color = $('bp-color').value || 'random';
  $('bot-profile').hidden = true;
  startBotGame(profileBot, category, tc, color);
});

// ============================================================================
// Board rendering
// ============================================================================

const FILES = 'abcdefgh';
const GLYPHS = {
  w: { k: '\u2654', q: '\u2655', r: '\u2656', b: '\u2657', n: '\u2658', p: '\u2659' },
  b: { k: '\u265A', q: '\u265B', r: '\u265C', b: '\u265D', n: '\u265E', p: '\u265F' },
};
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const boardEls = {
  board: null,
  squares: null,
  overlays: null,
  pieces: null,
  banner: null,
};

const pieceEls = new Map(); // square -> element

function squareToXY(sq, flipped) {
  const f = FILES.indexOf(sq[0]);
  const r = parseInt(sq[1], 10) - 1;
  return flipped ? { x: 7 - f, y: r } : { x: f, y: 7 - r };
}

function xyToSquare(x, y, flipped) {
  return flipped
    ? `${FILES[7 - x]}${y + 1}`
    : `${FILES[x]}${8 - y}`;
}

function setPiecePos(node, sq, flipped) {
  const { x, y } = squareToXY(sq, flipped);
  node.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
}

function buildBoardDOM() {
  boardEls.board = $('board');
  boardEls.squares = $('board-squares');
  boardEls.overlays = $('board-overlays');
  boardEls.pieces = $('board-pieces');
  boardEls.banner = $('board-banner');

  buildSquares();
  boardEls.squares.addEventListener('click', (e) => {
    const sq = e.target.closest('.sq');
    if (sq) onSquareClick(sq.dataset.square);
  });

  const ro = new ResizeObserver(() => {
    const w = boardEls.board.clientWidth;
    if (w > 0) boardEls.board.style.setProperty('--piece-size', `${(w / 8) * 0.76}px`);
  });
  ro.observe(boardEls.board);
}

function buildSquares() {
  boardEls.squares.innerHTML = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const sq = xyToSquare(x, y, G.flipped);
      const div = el('div', `sq ${(x + y) % 2 === 0 ? 'light' : 'dark'}`);
      div.dataset.square = sq;
      boardEls.squares.appendChild(div);
    }
  }
  buildCoords();
}

function buildCoords() {
  const ranks = $('coord-ranks');
  const files = $('coord-files');
  ranks.innerHTML = '';
  files.innerHTML = '';
  for (let i = 0; i < 8; i++) {
    const rankNum = G.flipped ? i + 1 : 8 - i;
    ranks.appendChild(el('span', null, String(rankNum)));
    const fileChar = G.flipped ? FILES[7 - i] : FILES[i];
    files.appendChild(el('span', null, fileChar));
  }
}

function makePieceEl(color, type) {
  const node = el('div', `piece ${color}`);
  node.textContent = GLYPHS[color][type];
  return node;
}

// Full rebuild of the piece layer from a chess.js instance (no animation).
function syncBoard(chess, lastMove) {
  boardEls.pieces.innerHTML = '';
  pieceEls.clear();
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue;
      const node = makePieceEl(cell.color, cell.type);
      node.dataset.square = cell.square;
      setPiecePos(node, cell.square, G.flipped);
      boardEls.pieces.appendChild(node);
      pieceEls.set(cell.square, node);
    }
  }
  decorateSquares(chess, lastMove);
}

function decorateSquares(chess, lastMove) {
  for (const sqDiv of boardEls.squares.children) {
    const sq = sqDiv.dataset.square;
    sqDiv.classList.toggle('sel', G.selected === sq);
    const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
    sqDiv.classList.toggle('last', !!isLast);
    sqDiv.classList.remove('check');
  }
  if (chess.isCheck()) {
    const kingSq = findKing(chess, chess.turn());
    if (kingSq) {
      const sqDiv = [...boardEls.squares.children].find((d) => d.dataset.square === kingSq);
      if (sqDiv) sqDiv.classList.add('check');
    }
  }
}

function findKing(chess, color) {
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) return cell.square;
    }
  }
  return null;
}

function clearSelection() {
  G.selected = null;
  boardEls.overlays.innerHTML = '';
  decorateSquares(G.chess, G.lastMove);
}

function showSelectionMoves(from) {
  boardEls.overlays.innerHTML = '';
  const moves = G.chess.moves({ square: from, verbose: true });
  for (const m of moves) {
    const { x, y } = squareToXY(m.to, G.flipped);
    const dot = el('div', m.captured || (m.flags && m.flags.includes('e')) ? 'ring' : 'dot');
    dot.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
    boardEls.overlays.appendChild(dot);
  }
}

// Animate one chess.js verbose move on the piece layer.
function animateMove(move) {
  const flipped = G.flipped;
  const from = move.from;
  const to = move.to;
  const movingEl = pieceEls.get(from);
  if (!movingEl) {
    syncBoard(G.chess, move);
    return;
  }

  // capture (including en passant — victim is not on `to`)
  const victimSq = move.flags && move.flags.includes('e') ? `${to[0]}${from[1]}` : to;
  const victimEl = pieceEls.get(victimSq);
  if (victimEl && victimEl !== movingEl) {
    victimEl.style.setProperty('--tx', victimEl.style.transform);
    victimEl.classList.add('capturing');
    pieceEls.delete(victimSq);
    setTimeout(() => victimEl.remove(), 300);
  }

  pieceEls.delete(from);
  pieceEls.set(to, movingEl);
  movingEl.dataset.square = to;
  setPiecePos(movingEl, to, flipped);

  if (move.promotion) {
    setTimeout(() => {
      movingEl.textContent = GLYPHS[move.color][move.promotion];
    }, 160);
  }

  // castling: also move the rook
  if (move.flags && (move.flags.includes('k') || move.flags.includes('q'))) {
    const rank = move.color === 'w' ? '1' : '8';
    const kingSide = move.flags.includes('k');
    const rookFrom = (kingSide ? 'h' : 'a') + rank;
    const rookTo = (kingSide ? 'f' : 'd') + rank;
    const rookEl = pieceEls.get(rookFrom);
    if (rookEl) {
      pieceEls.delete(rookFrom);
      pieceEls.set(rookTo, rookEl);
      rookEl.dataset.square = rookTo;
      setPiecePos(rookEl, rookTo, flipped);
    }
  }
}

function showBanner(text, sticky) {
  const banner = boardEls.banner;
  banner.textContent = text;
  banner.hidden = false;
  if (!sticky) {
    clearTimeout(showBanner._timer);
    showBanner._timer = setTimeout(() => {
      if (!banner.hidden) banner.hidden = true;
    }, 1600);
  }
}
function hideBanner() {
  boardEls.banner.hidden = true;
}

function showPromoPicker(color, choices) {
  const picker = $('promo-picker');
  const wrap = $('promo-choices');
  wrap.innerHTML = '';
  picker.hidden = false;
  for (const p of ['q', 'r', 'b', 'n']) {
    const btn = el('button', `promo-choice ${color}`, GLYPHS[color][p]);
    btn.title = p;
    btn.addEventListener('click', () => {
      picker.hidden = true;
      const chosen = choices.find((m) => m.promotion === p);
      if (chosen) doPlayerMove(chosen);
    });
    wrap.appendChild(btn);
  }
}

// ============================================================================
// Game state
// ============================================================================

const engine = new ChessEngine('vendor/stockfish.js');

const G = {
  mode: null, // 'bot' | 'mp' | null
  chess: new Chess(),
  history: [],
  lastMove: null,
  viewPly: null,
  selected: null,
  flipped: false,
  myColor: 'w',
  bot: null,
  tcCategory: 'rapid',
  tc: TIME_CONTROLS.rapid[0],
  colorChoice: 'random',
  over: false,
  started: false,
  thinking: false,
  clock: { w: 0, b: 0 },
  activeColor: 'w',
  clocksRunning: false,
  lastTick: 0,
  timer: null,
  lowTimeBeeped: {},
  abandoned: false,
};

function pauseClocks() {
  G.clocksRunning = false;
  G.lastTick = Date.now();
  renderClocks();
}

function resumeClocks() {
  if (!G.over && G.started) {
    G.clocksRunning = true;
    G.lastTick = Date.now();
  }
}

function startClockTimer() {
  if (G.timer) clearInterval(G.timer);
  G.timer = setInterval(tickClocks, 100);
}

function tickClocks() {
  const now = Date.now();
  if (G.clocksRunning && !G.over && G.started) {
    G.clock[G.activeColor] -= now - G.lastTick;
    if (G.clock[G.activeColor] <= 0) {
      G.clock[G.activeColor] = 0;
      onFlag(G.activeColor);
    }
  }
  G.lastTick = now;
  renderClocks();
}

function renderClocks() {
  const oppColor = G.myColor === 'w' ? 'b' : 'w';
  const myClock = $('my-clock');
  const oppClock = $('opp-clock');
  myClock.textContent = fmtClock(G.clock[G.myColor]);
  oppClock.textContent = fmtClock(G.clock[oppColor]);
  myClock.classList.toggle('active', G.activeColor === G.myColor && !G.over && G.started);
  oppClock.classList.toggle('active', G.activeColor === oppColor && !G.over && G.started);
  myClock.classList.toggle('low', G.clock[G.myColor] < 10000 && G.started && !G.over);
  oppClock.classList.toggle('low', G.clock[oppColor] < 10000 && G.started && !G.over);
  for (const color of [G.myColor, oppColor]) {
    if (G.clock[color] < 10000 && G.clock[color] > 0 && !G.over && G.activeColor === color) {
      if (!G.lowTimeBeeped[color]) {
        G.lowTimeBeeped[color] = true;
        Sound.play('lowtime');
      }
    } else if (G.clock[color] >= 10000) {
      G.lowTimeBeeped[color] = false;
    }
  }
}

function onFlag(color) {
  if (G.over || !G.started) return;
  const winner = color === 'w' ? 'b' : 'w';
  const winnerLacksMaterial = !hasMatingMaterial(winner);
  if (winnerLacksMaterial) {
    endGame(null, 'timeout \u2014 insufficient material');
  } else {
    endGame(winner, color === 'w' ? 'white ran out of time' : 'black ran out of time');
  }
}

function hasMatingMaterial(color) {
  let material = 0;
  for (const row of G.chess.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type !== 'k') material += PIECE_VALUES[cell.type] || 1;
    }
  }
  return material >= 5; // roughly: at least a rook / queen / pawn mass
}

// ============================================================================
// Move making & game flow (shared by bot and multiplayer modes)
// ============================================================================

function applyMove(from, to, promotion) {
  let move = null;
  try {
    move = G.chess.move({ from, to, promotion: promotion || undefined });
  } catch (_) {
    move = null;
  }
  if (!move) return null;
  onMoveApplied(move);
  return move;
}

function onMoveApplied(move) {
  G.lastMove = move;
  G.history = G.chess.history();
  G.viewPly = null;
  clearSelection();

  // clocks: increment to the mover, then switch the active side
  G.clock[move.color] += G.tc.inc * 1000;
  G.activeColor = move.color === 'w' ? 'b' : 'w';
  G.lastTick = Date.now();

  animateMove(move);
  decorateSquares(G.chess, move);
  renderMoveList();
  renderTrays();

  if (move.captured) Sound.play('capture');
  else Sound.play('move');
  if (move.promotion) Sound.play('promote');

  if (G.chess.isCheck() && !G.chess.isCheckmate()) {
    showBanner('Check!');
    Sound.play('check');
  }

  if (G.chess.isGameOver()) {
    finishByRules();
    return;
  }

  if (G.mode === 'bot' && !G.over) {
    if (G.chess.turn() !== G.myColor) scheduleBotMove();
  } else if (G.mode === 'mp' && move.color === G.myColor) {
    Net.sendMove(move);
  }
}

function finishByRules() {
  const chess = G.chess;
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    showBanner('Checkmate!', true);
    endGame(winner, 'checkmate');
  } else if (chess.isStalemate()) {
    showBanner('Stalemate', true);
    endGame(null, 'stalemate');
  } else if (chess.isThreefoldRepetition()) {
    showBanner('Draw', true);
    endGame(null, 'threefold repetition');
  } else if (chess.isInsufficientMaterial()) {
    showBanner('Draw', true);
    endGame(null, 'insufficient material');
  } else {
    showBanner('Draw', true);
    endGame(null, 'fifty-move rule');
  }
}

function endGame(winnerColor, reason) {
  if (G.over) return;
  G.over = true;
  G.clocksRunning = false;
  pauseClocks();
  renderClocks();
  clearSelection();
  $('game-status').hidden = true;

  let score = 0.5; // my score
  let headline = 'Draw';
  let sub = reason;
  if (winnerColor) {
    if (winnerColor === G.myColor) {
      score = 1;
      headline = 'You win!';
    } else {
      score = 0;
      headline = 'You lose';
    }
  }
  if (G.mode === 'bot') {
    sub = `${reason} \u2014 vs ${G.bot.name} (${G.bot.rating})`;
  }

  const resultText = winnerColor ? (winnerColor === 'w' ? '1\u20130' : '0\u20131') : '\u00BD\u2013\u00BD';
  $('go-result').textContent = `${headline} ${resultText}`;
  $('go-result').className = 'go-result ' + (score === 1 ? 'win' : score === 0 ? 'loss' : '');
  $('go-reason').textContent = sub;

  let deltaInfo = null;
  if (G.mode === 'bot' && G.started && !G.abandoned) {
    deltaInfo = recordResult(G.tcCategory, G.bot.name, G.bot.rating, score);
    $('go-delta').textContent = `${deltaInfo.delta >= 0 ? '+' : ''}${deltaInfo.delta} \u2192 ${deltaInfo.after} ${CATEGORY_LABEL[G.tcCategory]} rating`;
    $('go-delta').className = 'go-delta ' + (deltaInfo.delta > 0 ? 'up' : deltaInfo.delta < 0 ? 'down' : 'flat');
    updateMyRatingLabel();
  } else {
    $('go-delta').textContent = G.mode === 'mp' ? 'Multiplayer games do not change your local rating.' : '';
  }

  Sound.play(score === 1 ? 'win' : score === 0 ? 'lose' : 'draw');

  if (G.mode === 'mp') {
    $('go-rematch').textContent = 'Back to lobby';
  } else {
    $('go-rematch').textContent = 'Play again';
  }
  setTimeout(() => {
    $('gameover').hidden = false;
  }, 700);
}

function updateMyRatingLabel() {
  $('my-rating').textContent = `${profile.ratings[G.tcCategory].rating} ${CATEGORY_LABEL[G.tcCategory]}`;
}

// --- player input ------------------------------------------------------------

function onSquareClick(sq) {
  if (!G.started || G.over || G.viewPly !== null || G.mode === null) return;
  if (!$('promo-picker').hidden) {
    $('promo-picker').hidden = true;
    return;
  }
  if (G.thinking) return;
  if (G.chess.turn() !== G.myColor) return;

  const legalFromHere = G.chess.moves({ square: sq, verbose: true });
  if (legalFromHere.length && sq !== G.selected) {
    G.selected = sq;
    decorateSquares(G.chess, G.lastMove);
    showSelectionMoves(sq);
    return;
  }

  if (G.selected) {
    const options = G.chess
      .moves({ square: G.selected, verbose: true })
      .filter((m) => m.to === sq);
    if (options.length) {
      if (options[0].promotion) {
        boardEls.overlays.innerHTML = '';
        showPromoPicker(G.myColor, options);
      } else {
        doPlayerMove(options[0]);
      }
      return;
    }
  }
  clearSelection();
}

function doPlayerMove(move) {
  clearSelection();
  const applied = applyMove(move.from, move.to, move.promotion);
  if (!applied) toast('Illegal move', true);
}

// --- history navigation -------------------------------------------------------

function renderMoveList() {
  const list = $('move-list');
  list.innerHTML = '';
  const hist = G.history;
  const currentPly = G.viewPly === null ? hist.length : G.viewPly;
  for (let i = 0; i < hist.length; i += 2) {
    const row = el('div', 'move-row');
    row.appendChild(el('span', 'move-num', `${i / 2 + 1}.`));
    row.appendChild(moveSpan(hist[i], i + 1, currentPly));
    row.appendChild(hist[i + 1] ? moveSpan(hist[i + 1], i + 2, currentPly) : el('span'));
    list.appendChild(row);
  }
  $('btn-live').hidden = G.viewPly === null;
  list.scrollTop = list.scrollHeight;
}

function moveSpan(san, ply, currentPly) {
  const span = el('span', 'mv' + (ply === currentPly ? ' current' : ''), san);
  span.addEventListener('click', () => viewAtPly(ply));
  return span;
}

function viewAtPly(ply) {
  if (ply >= G.history.length) {
    G.viewPly = null;
    syncBoard(G.chess, G.lastMove);
    renderMoveList();
    return;
  }
  G.viewPly = ply;
  const viewer = new Chess();
  let lastMove = null;
  for (let i = 0; i < ply; i++) {
    try {
      const m = viewer.move(G.history[i]);
      if (i === ply - 1) lastMove = m;
    } catch (_) {
      break;
    }
  }
  syncBoard(viewer, lastMove);
  renderMoveList();
}

$('btn-live').addEventListener('click', () => {
  G.viewPly = null;
  syncBoard(G.chess, G.lastMove);
  renderMoveList();
});

// --- trays -------------------------------------------------------------------

function renderTrays() {
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const row of G.chess.board()) {
    for (const cell of row) {
      if (cell && counts[cell.color][cell.type] !== undefined) counts[cell.color][cell.type] += 1;
    }
  }
  const capturedBy = { w: [], b: [] }; // pieces captured BY w are black pieces
  let whiteAdv = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const blackLost = Math.max(0, initial[t] - counts.b[t]);
    const whiteLost = Math.max(0, initial[t] - counts.w[t]);
    for (let i = 0; i < blackLost; i++) capturedBy.w.push(GLYPHS.b[t]);
    for (let i = 0; i < whiteLost; i++) capturedBy.b.push(GLYPHS.w[t]);
    whiteAdv += (blackLost - whiteLost) * PIECE_VALUES[t];
  }
  const oppColor = G.myColor === 'w' ? 'b' : 'w';
  $('my-tray').textContent = capturedBy[G.myColor].join('');
  $('opp-tray').textContent = capturedBy[oppColor].join('');
  const myAdv = G.myColor === 'w' ? whiteAdv : -whiteAdv;
  $('my-material').textContent = myAdv > 0 ? `+${myAdv}` : '';
  $('opp-material').textContent = myAdv < 0 ? `+${-myAdv}` : '';
}

// --- controls ------------------------------------------------------------------

$('btn-flip').addEventListener('click', () => {
  G.flipped = !G.flipped;
  buildSquares();
  syncBoard(G.chess, G.lastMove);
  if (G.selected) showSelectionMoves(G.selected);
});

$('board-theme').addEventListener('change', () => {
  settings.theme = $('board-theme').value;
  saveSettings();
  applyBoardTheme();
});

function applyBoardTheme() {
  boardEls.board.dataset.theme = settings.theme;
  $('board-theme').value = settings.theme;
}

$('btn-resign').addEventListener('click', async () => {
  if (!G.started || G.over) return;
  const ok = await askConfirm('Resign?', 'Are you sure you want to resign this game?');
  if (!ok) return;
  if (G.mode === 'mp') {
    Net.send({ type: 'game:resign', code: MP.code });
  } else {
    endGame(G.myColor === 'w' ? 'b' : 'w', 'resignation');
  }
});

$('btn-draw').addEventListener('click', () => {
  if (!G.started || G.over) return;
  if (G.mode === 'mp') {
    toast('Draw offers are not available in multiplayer games');
    return;
  }
  const ply = G.history.length;
  let imbalance = 0;
  for (const row of G.chess.board()) {
    for (const cell of row) {
      if (cell) imbalance += (cell.color === 'w' ? 1 : -1) * (PIECE_VALUES[cell.type] || 0);
    }
  }
  if (ply >= 24 && Math.abs(imbalance) <= 1) {
    showBanner('Draw agreed', true);
    endGame(null, 'draw by agreement');
  } else {
    toast(`${G.bot.name} declines your draw offer.`);
  }
});

$('btn-new').addEventListener('click', () => {
  if (G.mode === 'mp') {
    if (MP.code) Net.send({ type: 'lobby:leave', code: MP.code });
    resetMPState();
    exitGameView();
    switchView('mp');
    return;
  }
  if (G.mode === 'bot' && G.bot) {
    startBotGame(G.bot, G.tcCategory, G.tc, G.colorChoice);
  } else {
    switchView('bots');
  }
});

$('game-back').addEventListener('click', async () => {
  if (G.started && !G.over) {
    const ok = await askConfirm('Leave game?', 'The game is still in progress. Leaving counts as abandoning it.');
    if (!ok) return;
  }
  if (G.mode === 'mp') {
    if (MP.inGame && !G.over) {
      Net.send({ type: 'game:resign', code: MP.code });
      Net.send({ type: 'lobby:leave', code: MP.code });
    } else if (MP.code) {
      Net.send({ type: 'lobby:leave', code: MP.code });
    }
    resetMPState();
  } else {
    G.abandoned = true;
    G.over = true;
    pauseClocks();
  }
  exitGameView();
  switchView(G.mode === 'mp' ? 'mp' : 'bots');
  G.mode = G.mode === 'mp' ? null : G.mode;
});

function exitGameView() {
  $('gameover').hidden = true;
  $('promo-picker').hidden = true;
  hideBanner();
  G.started = false;
  pauseClocks();
}

$('go-close').addEventListener('click', () => {
  $('gameover').hidden = true;
});

$('go-rematch').addEventListener('click', () => {
  $('gameover').hidden = true;
  if (G.mode === 'mp') {
    if (MP.code) Net.send({ type: 'lobby:leave', code: MP.code });
    resetMPState();
    exitGameView();
    switchView('mp');
  } else if (G.mode === 'bot' && G.bot) {
    startBotGame(G.bot, G.tcCategory, G.tc, G.colorChoice);
  } else {
    switchView('bots');
  }
});

// ============================================================================
// Bot game flow
// ============================================================================

function startBotGame(bot, category, tc, colorChoice) {
  G.mode = 'bot';
  G.bot = bot;
  G.tcCategory = category;
  G.tc = tc;
  G.colorChoice = colorChoice;
  G.chess = new Chess();
  G.history = [];
  G.lastMove = null;
  G.viewPly = null;
  G.selected = null;
  G.over = false;
  G.abandoned = false;
  G.started = true;
  G.thinking = false;
  G.lowTimeBeeped = {};
  G.myColor = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
  G.flipped = G.myColor === 'b';
  G.clock.w = tc.initial * 1000;
  G.clock.b = tc.initial * 1000;
  G.activeColor = 'w';

  const tier = tierById[bot.tier];
  $('opp-avatar').textContent = bot.avatar;
  $('opp-avatar').style.background = `linear-gradient(135deg, ${tier.color}, rgba(255,255,255,0.25))`;
  $('opp-name').textContent = bot.name;
  $('opp-rating').textContent = `${bot.rating} \u00b7 ${tier.label} \u00b7 ${bot.style}`;
  $('my-avatar').textContent = 'You'.slice(0, 1);
  $('my-name').textContent = 'You';
  updateMyRatingLabel();
  $('game-mode').textContent = `Bot game \u00b7 ${CATEGORY_LABEL[category]}`;
  $('game-time-label').textContent = `${tc.id} \u00b7 ${G.myColor === 'w' ? 'White' : 'Black'}`;
  $('game-status').hidden = true;
  $('btn-draw').hidden = false;

  buildSquares();
  syncBoard(G.chess, null);
  renderMoveList();
  renderTrays();
  renderClocks();
  hideBanner();
  $('promo-picker').hidden = true;
  $('gameover').hidden = true;
  applyBoardTheme();
  switchView('game');
  Sound.play('start');
  resumeClocks();
  startClockTimer();

  if (G.chess.turn() !== G.myColor) scheduleBotMove();
}

function scheduleBotMove() {
  const delay = 350 + Math.random() * 450;
  setTimeout(async () => {
    if (G.mode !== 'bot' || G.over || !G.started) return;
    if (G.chess.turn() === G.myColor) return;
    if (G.chess.isGameOver()) return;
    G.thinking = true;
    setStatus(`${G.bot.name} is thinking\u2026`);
    const ply = G.chess.history().length;
    const rng = mulberry32((hashString(G.bot.id) ^ Math.imul(ply + 1, 2654435761)) >>> 0);
    let move = null;
    try {
      move = await engine.chooseMove(G.chess, G.bot, rng);
    } catch (_) {
      move = null;
    }
    G.thinking = false;
    if (!G.started || G.over || G.mode !== 'bot') return;
    setStatus(null);
    if (!move) {
      finishByRules();
      return;
    }
    applyMove(move.from, move.to, move.promotion);
  }, delay);
}

function setStatus(text) {
  const node = $('game-status');
  if (text) {
    node.textContent = text;
    node.hidden = false;
  } else {
    node.hidden = true;
  }
}

// ============================================================================
// Rating view
// ============================================================================

let sparkCategory = 'bullet';

function renderRating() {
  const cards = $('rating-cards');
  cards.innerHTML = '';
  for (const cat of ['bullet', 'rapid', 'bolt']) {
    const r = profile.ratings[cat];
    const card = el('div', 'rating-card' + (cat === sparkCategory ? ' selected' : ''));
    card.appendChild(el('div', 'rc-label', `${CATEGORY_LABEL[cat]} rating`));
    card.appendChild(el('div', 'rc-value', String(r.rating)));
    const total = r.w + r.l + r.d;
    const wr = total ? Math.round((r.w / total) * 100) : 0;
    card.appendChild(el('div', 'rc-record', `${r.w}W / ${r.d}D / ${r.l}L \u00b7 ${total} games \u00b7 ${wr}% wins`));
    card.addEventListener('click', () => {
      sparkCategory = cat;
      renderRating();
    });
    cards.appendChild(card);
  }
  $('spark-label').textContent = `${CATEGORY_LABEL[sparkCategory]} progression`;
  drawSparkline();

  const list = $('history-list');
  list.innerHTML = '';
  const entries = profile.history.slice().reverse();
  $('rating-empty').hidden = entries.length > 0;
  for (const e of entries) {
    const row = el('div', 'history-row');
    const cls = e.result === 1 ? 'win' : e.result === 0.5 ? 'draw' : 'loss';
    const label = e.result === 1 ? 'W' : e.result === 0.5 ? 'D' : 'L';
    const badge = el('span', `hr-result ${cls}`, label);
    row.appendChild(badge);
    const opp = el('span', 'hr-opp', e.opp || 'Opponent');
    const small = el('small', null, `${e.oppRating} \u00b7 ${CATEGORY_LABEL[e.category] || ''}`);
    opp.appendChild(small);
    row.appendChild(opp);
    const delta = el('span', `hr-delta ${e.delta > 0 ? 'up' : e.delta < 0 ? 'down' : 'flat'}`, `${e.delta >= 0 ? '+' : ''}${e.delta}`);
    row.appendChild(delta);
    row.appendChild(el('span', 'hr-date', fmtDate(e.ts)));
    list.appendChild(row);
  }
}

function drawSparkline() {
  const canvas = $('sparkline');
  const entries = profile.history.filter((e) => e.category === sparkCategory);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 500;
  const h = 150;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const hint = $('spark-hint');
  if (entries.length < 1) {
    hint.textContent = 'Play rated games to build your progression.';
    drawGrid(ctx, w, h, 1200, 1200);
    drawBaseline(ctx, w, h, 1200, 1200);
    return;
  }
  const points = [profile.ratings[sparkCategory].rating - entries[entries.length - 1].delta].concat(
    entries.map((e) => e.ratingAfter)
  );
  let min = Math.min(...points);
  let max = Math.max(...points);
  if (max - min < 100) {
    min -= 50;
    max += 50;
  }
  const pad = 14;
  min -= pad;
  max += pad;
  hint.textContent = `${entries.length} rated ${CATEGORY_LABEL[sparkCategory]} games`;

  drawGrid(ctx, w, h, min, max);

  const xs = points.map((_, i) => (points.length === 1 ? w / 2 : (i / (points.length - 1)) * (w - 20) + 10));
  const ys = points.map((p) => h - 10 - ((p - min) / (max - min)) * (h - 22));

  // filled area
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(212, 175, 55, 0.32)');
  grad.addColorStop(1, 'rgba(212, 175, 55, 0.02)');
  ctx.beginPath();
  ctx.moveTo(xs[0], h);
  for (let i = 0; i < xs.length; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.lineTo(xs[xs.length - 1], h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // stroke
  ctx.beginPath();
  for (let i = 0; i < xs.length; i++) {
    if (i === 0) ctx.moveTo(xs[i], ys[i]);
    else ctx.lineTo(xs[i], ys[i]);
  }
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(212, 175, 55, 0.6)';
  ctx.shadowBlur = 6;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // last point
  ctx.beginPath();
  ctx.arc(xs[xs.length - 1], ys[ys.length - 1], 4, 0, Math.PI * 2);
  ctx.fillStyle = '#f0d264';
  ctx.fill();
}

function drawGrid(ctx, w, h, min, max) {
  if (!(max > min)) return; // degenerate range — nothing to grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  ctx.font = '10px JetBrains Mono, monospace';
  ctx.fillStyle = 'rgba(154, 160, 174, 0.55)';
  const start = Math.ceil(min / 100) * 100;
  for (let v = start; v <= max; v += 100) {
    const y = h - 10 - ((v - min) / (max - min)) * (h - 22);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(String(v), 4, y - 3);
  }
}

function drawBaseline(ctx, w, h, min, max) {
  ctx.font = '12px Manrope, sans-serif';
  ctx.fillStyle = 'rgba(154, 160, 174, 0.8)';
  ctx.textAlign = 'center';
  ctx.fillText('Everyone starts at 1200', w / 2, h / 2);
  ctx.textAlign = 'left';
}

$('btn-reset-stats').addEventListener('click', async () => {
  const ok = await askConfirm('Reset stats?', 'This clears your ratings and match history. It cannot be undone.');
  if (!ok) return;
  profile = defaultProfile();
  saveProfile();
  renderRating();
  toast('Rating stats reset.');
});

window.addEventListener('resize', () => {
  if (currentView === 'rating') drawSparkline();
});

// ============================================================================
// Multiplayer client — real-time over ws://<host>/ws/chess
// ============================================================================

const TOKEN_KEY = 'cgos_chess_token';
const NAME_KEY = 'cgos_chess_name_v1';

function ensureToken() {
  let token = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch (_) {
    token = null;
  }
  if (!token) {
    const bytes = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(bytes) : bytes.forEach((_, i) => (bytes[i] = Math.floor(Math.random() * 256)));
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch (_) {
      /* private mode */
    }
  }
  return token;
}

const MP = {
  code: null,
  myColor: null,
  lobby: null,
  host: false,
  inGame: false,
  connected: false,
  attempts: 0,
  maxAttempts: 6,
  reconnectTimer: null,
  everConnected: false,
  opponentDisconnected: false,

  ensureConnected() {
    if (!Net.ws || Net.ws.readyState > 1) Net.connect();
  },
};

const Net = {
  ws: null,

  url() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host || window.location.hostname;
    return `${proto}//${host}/ws/chess`;
  },

  connect() {
    // Ignore repeat clicks while the socket is already connecting or open.
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    let url;
    try {
      url = this.url();
    } catch (_) {
      updateNetStatus('offline');
      return;
    }
    if (!window.WebSocket) {
      updateNetStatus('offline');
      toast('WebSocket is not supported in this browser.', true);
      return;
    }
    let ws;
    try {
      ws = new WebSocket(url);
    } catch (_) {
      updateNetStatus('offline');
      return;
    }
    this.ws = ws;
    updateNetStatus('connecting');

    ws.onopen = () => {
      MP.connected = true;
      MP.attempts = 0;
      MP.everConnected = true;
      updateNetStatus('online');
      const name = ($('mp-name').value || '').trim() || 'Player';
      try {
        localStorage.setItem(NAME_KEY, name);
      } catch (_) {
        /* ignore */
      }
      this.send({ type: 'hello', token: ensureToken(), name });
      if (MP.code && (MP.inGame || MP.lobby)) {
        this.send({ type: 'game:sync', code: MP.code });
      }
      renderMPHome();
    };

    ws.onmessage = (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch (_) {
        return;
      }
      handleServerMsg(msg);
    };

    ws.onerror = () => {
      /* onclose follows */
    };

    ws.onclose = () => {
      MP.connected = false;
      this.ws = null;
      updateNetStatus('offline');
      if (MP.inGame || MP.lobby) {
        setStatus('Connection lost \u2014 reconnecting\u2026');
        setStatusClass(true);
      }
      if (MP.attempts < MP.maxAttempts) {
        MP.attempts += 1;
        clearTimeout(MP.reconnectTimer);
        MP.reconnectTimer = setTimeout(() => this.connect(), 1500 * MP.attempts);
      }
    };
  },

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  },

  sendMove(move) {
    if (!MP.code) return;
    this.send({
      type: 'game:move',
      code: MP.code,
      from: move.from,
      to: move.to,
      promotion: move.promotion || null,
      fen: G.chess.fen(),
      san: move.san,
      clock: { w: Math.round(G.clock.w), b: Math.round(G.clock.b) },
    });
  },
};

function updateNetStatus(state) {
  const node = $('mp-net-status');
  node.className = 'net-status ' + (state === 'online' ? 'online' : state === 'connecting' ? 'connecting' : 'offline');
  node.textContent =
    state === 'online' ? 'Connected \u2014 live server' : state === 'connecting' ? 'Connecting\u2026' : 'Not connected';
}

function setStatusClass(disconnected) {
  const node = $('game-status');
  node.classList.toggle('mp-disconnect', !!disconnected);
}

function renderMPHome() {
  const connected = MP.connected;
  $('mp-connect').hidden = connected;
  $('mp-home').hidden = !connected || !!MP.lobby;
  $('mp-lobby').hidden = !MP.lobby;
}

function resetMPState() {
  MP.code = null;
  MP.myColor = null;
  MP.lobby = null;
  MP.host = false;
  MP.inGame = false;
  MP.opponentDisconnected = false;
  renderMPHome();
}

function myName() {
  return ($('mp-name').value || '').trim() || 'Player';
}

// Build the MP time-control select (labelled by category)
function fillMPTimeSelect() {
  const select = $('mp-time');
  select.innerHTML = '';
  for (const cat of ['bullet', 'rapid', 'bolt']) {
    for (const tc of TIME_CONTROLS[cat]) {
      const opt = el('option', null, `${CATEGORY_LABEL[cat]} \u00b7 ${tc.id}`);
      opt.value = `${cat}|${tc.id}`;
      if (cat === 'rapid' && tc.id === '10+0') opt.selected = true;
      select.appendChild(opt);
    }
  }
}

$('mp-connect-btn').addEventListener('click', () => {
  const name = myName();
  if (!name) {
    toast('Enter a display name first.', true);
    return;
  }
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch (_) {
    /* ignore */
  }
  Net.connect();
});

$('mp-create').addEventListener('click', () => {
  const [cat, tcId] = $('mp-time').value.split('|');
  const tc = findTC(cat, tcId);
  if (!Net.send({
    type: 'lobby:create',
    name: myName(),
    token: ensureToken(),
    category: cat,
    initial: tc.initial,
    increment: tc.inc,
    color: $('mp-color').value || 'random',
  })) {
    toast('Not connected to the server.', true);
  }
});

$('mp-join').addEventListener('click', () => {
  const code = $('mp-code').value.trim().toUpperCase();
  if (!code) {
    toast('Enter a lobby code.', true);
    return;
  }
  if (!Net.send({ type: 'lobby:join', code, name: myName(), token: ensureToken() })) {
    toast('Not connected to the server.', true);
  }
});

$('mp-leave').addEventListener('click', () => {
  if (MP.code) Net.send({ type: 'lobby:leave', code: MP.code });
  resetMPState();
});

$('mp-start').addEventListener('click', () => {
  if (!MP.code) return;
  if (!Net.send({ type: 'game:start', code: MP.code })) {
    toast('Not connected to the server.', true);
  }
});

$('mp-copy-code').addEventListener('click', async () => {
  const code = $('mp-lobby-code').textContent.trim();
  let ok = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(code);
      ok = true;
    }
  } catch (_) {
    ok = false;
  }
  if (!ok) {
    try {
      const ta = el('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      ok = true;
    } catch (_) {
      ok = false;
    }
  }
  toast(ok ? `Lobby code ${code} copied \u2014 share it!` : `Share this code: ${code}`, !ok);
});

// --- server message handling --------------------------------------------------

function handleServerMsg(msg) {
  switch (msg.type) {
    case 'hello':
      MP.connected = true;
      updateNetStatus('online');
      break;

    case 'lobby:created':
    case 'lobby:joined':
      MP.code = msg.code;
      MP.myColor = msg.color || 'w';
      MP.lobby = msg.lobby || null;
      MP.host = msg.type === 'lobby:created';
      MP.inGame = false;
      renderLobbyUI();
      renderMPHome();
      break;

    case 'lobby:update':
      if (msg.lobby) {
        MP.lobby = msg.lobby;
        if (msg.lobby.code) MP.code = msg.lobby.code;
        if (msg.lobby.status === 'playing' && !MP.inGame) startMPGame(msg.lobby);
        else renderLobbyUI();
      }
      break;

    case 'game:started':
      if (msg.lobby) startMPGame(msg.lobby);
      break;

    case 'game:move':
      onServerMove(msg);
      break;

    case 'game:end':
      onServerEnd(msg);
      break;

    case 'opponent:left':
      MP.opponentDisconnected = true;
      if (MP.inGame) {
        setStatus('Opponent disconnected \u2014 waiting for them to return\u2026');
        setStatusClass(true);
      } else if (MP.lobby) {
        renderLobbyUI();
      }
      break;

    case 'lobby:error':
      toast(msg.message || 'Lobby error', true);
      break;

    default:
      // Generic fallback: any message carrying a lobby object resyncs us.
      if (msg.lobby) {
        MP.lobby = msg.lobby;
        if (msg.lobby.code) MP.code = msg.lobby.code;
        if (msg.lobby.status === 'playing') startMPGame(msg.lobby);
        else if (msg.lobby.status === 'finished' && MP.inGame) {
          onServerEnd({ code: msg.lobby.code, result: msg.lobby.result, reason: msg.lobby.reason });
        } else renderLobbyUI();
      }
      break;
  }
}

function renderLobbyUI() {
  renderMPHome();
  const lobby = MP.lobby;
  if (!lobby) return;
  $('mp-lobby-code').textContent = lobby.code || MP.code || '----';
  const players = $('mp-players');
  players.innerHTML = '';
  const sides = [
    { side: 'White', color: 'w', p: lobby.white },
    { side: 'Black', color: 'b', p: lobby.black },
  ];
  for (const s of sides) {
    const row = el('div', 'lobby-player' + (s.p && s.p.connected ? ' connected' : ''));
    const avatar = el('div', 'avatar', (s.p && s.p.name ? s.p.name[0].toUpperCase() : '?'));
    if (s.p && s.p.name === myName() && s.color === MP.myColor) {
      avatar.style.background = 'linear-gradient(135deg, #d4af37, rgba(255,255,255,0.25))';
    }
    row.appendChild(avatar);
    row.appendChild(el('span', 'lobby-player-name', s.p && s.p.name ? s.p.name : 'Waiting\u2026'));
    row.appendChild(el('span', 'side-tag', s.side + (s.color === MP.myColor ? ' (you)' : '')));
    row.appendChild(el('span', 'lobby-player-dot'));
    players.appendChild(row);
  }
  const both = lobby.white && lobby.black;
  const statusNode = $('mp-lobby-status');
  if (lobby.status === 'playing') statusNode.textContent = 'Game in progress\u2026';
  else if (both && both.connected) statusNode.textContent = 'Both players ready \u2014 host can start the game.';
  else if (both) statusNode.textContent = 'Waiting for the other player to reconnect\u2026';
  else statusNode.textContent = 'Waiting for an opponent to join\u2026';
  $('mp-start').hidden = !(MP.host && both && both.connected && lobby.status !== 'playing');
}

// --- multiplayer game start / sync ---------------------------------------------

function startMPGame(lobby) {
  // Duplicate-start guard: if we are already mid-game on this lobby and the
  // opponent never left, just refresh the authoritative clocks/turn.
  if (MP.inGame && G.started && G.mode === 'mp' && !MP.opponentDisconnected && !G.over) {
    if (lobby.clock && lobby.clock.w != null) {
      G.clock.w = lobby.clock.w;
      G.clock.b = lobby.clock.b;
    }
    if (lobby.turn) G.activeColor = lobby.turn;
    G.lastTick = Date.now();
    renderClocks();
    renderLobbyUI();
    return;
  }
  MP.inGame = true;
  MP.lobby = lobby;
  MP.code = lobby.code || MP.code;
  const myColor = MP.myColor || (lobby.white && lobby.white.name === myName() ? 'w' : 'b');
  MP.myColor = myColor;
  MP.opponentDisconnected = false;

  G.mode = 'mp';
  G.bot = null;
  G.myColor = myColor;
  G.flipped = myColor === 'b';
  G.tcCategory = lobby.category || 'rapid';
  G.tc = TIME_CONTROLS[G.tcCategory][0];
  let tcLabel = `${lobby.initial / 60 >= 1 ? lobby.initial / 60 + 'm' : lobby.initial + 's'}${lobby.increment ? '+' + lobby.increment : ''}`;
  for (const tc of TIME_CONTROLS[G.tcCategory] || []) {
    if (tc.initial === lobby.initial) {
      G.tc = tc;
      tcLabel = tc.id;
    }
  }
  G.over = false;
  G.abandoned = false;
  G.selected = null;
  G.viewPly = null;
  G.started = true;
  G.lowTimeBeeped = {};

  // Reconstruct the game from the server's move list (truth), fall back to FEN.
  G.chess = new Chess();
  const moves = Array.isArray(lobby.moves) ? lobby.moves : [];
  for (const m of moves) {
    try {
      if (typeof m === 'string') G.chess.move(m);
      else if (m && m.from && m.to) G.chess.move({ from: m.from, to: m.to, promotion: m.promotion || undefined });
      else if (m && m.san) G.chess.move(m.san);
    } catch (_) {
      break;
    }
  }
  if (lobby.fen && lobby.fen !== G.chess.fen()) {
    try {
      G.chess.load(lobby.fen);
    } catch (_) {
      /* keep reconstructed position */
    }
  }
  G.history = G.chess.history();
  G.lastMove = null;
  const vh = G.chess.history({ verbose: true });
  if (vh.length) G.lastMove = vh[vh.length - 1];

  G.clock.w = lobby.clock && lobby.clock.w != null ? lobby.clock.w : (lobby.initial || 300) * 1000;
  G.clock.b = lobby.clock && lobby.clock.b != null ? lobby.clock.b : (lobby.initial || 300) * 1000;
  G.activeColor = lobby.turn || G.chess.turn();

  const oppColor = myColor === 'w' ? 'b' : 'w';
  const oppInfo = oppColor === 'w' ? lobby.white : lobby.black;
  const myInfo = myColor === 'w' ? lobby.white : lobby.black;
  $('opp-avatar').textContent = oppInfo && oppInfo.name ? oppInfo.name[0].toUpperCase() : '?';
  $('opp-name').textContent = oppInfo && oppInfo.name ? oppInfo.name : 'Opponent';
  $('opp-rating').textContent = `${oppColor === 'w' ? 'White' : 'Black'} \u00b7 live opponent`;
  $('my-avatar').textContent = 'Y';
  $('my-name').textContent = (myInfo && myInfo.name) || 'You';
  $('my-rating').textContent = `${myColor === 'w' ? 'White' : 'Black'} \u00b7 live game`;
  $('game-mode').textContent = `Multiplayer \u00b7 ${CATEGORY_LABEL[G.tcCategory] || 'Game'}`;
  $('game-time-label').textContent = `${tcLabel} \u00b7 ${myColor === 'w' ? 'White' : 'Black'}`;
  $('btn-draw').hidden = true;
  setStatus(null);
  setStatusClass(false);

  buildSquares();
  syncBoard(G.chess, G.lastMove);
  renderMoveList();
  renderTrays();
  renderClocks();
  hideBanner();
  $('promo-picker').hidden = true;
  $('gameover').hidden = true;
  applyBoardTheme();
  renderMPHome();
  switchView('game');
  Sound.play('start');
  resumeClocks();
  startClockTimer();
}

function onServerMove(msg) {
  if (G.mode !== 'mp' || !MP.inGame) return;
  if (!msg.code || msg.code !== MP.code) return;
  if (G.over) return;

  const last = G.chess.history({ verbose: true }).pop();
  const isEcho =
    last && last.from === msg.from && last.to === msg.to && (last.promotion || null) === (msg.promotion || null);
  if (!isEcho) {
    let applied = null;
    try {
      applied = G.chess.move({ from: msg.from, to: msg.to, promotion: msg.promotion || undefined });
    } catch (_) {
      applied = null;
    }
    if (!applied) {
      // Fall back to the server FEN as the source of truth.
      try {
        G.chess.load(msg.fen);
        G.history = G.chess.history();
        const vh = G.chess.history({ verbose: true });
        G.lastMove = vh[vh.length - 1] || null;
        syncBoard(G.chess, G.lastMove);
        renderMoveList();
        renderTrays();
      } catch (_) {
        return;
      }
    } else {
      onMoveApplied(applied);
      // The server FEN is the truth after every move.
      if (msg.fen && msg.fen !== G.chess.fen()) {
        try {
          G.chess.load(msg.fen);
          G.history = G.chess.history();
          syncBoard(G.chess, G.lastMove);
        } catch (_) {
          /* keep local */
        }
      }
    }
  }

  // Server clocks and turn are the truth after every move.
  if (msg.clock && msg.clock.w != null) {
    G.clock.w = msg.clock.w;
    G.clock.b = msg.clock.b;
  }
  if (msg.turn) G.activeColor = msg.turn;
  else if (msg.fen) {
    const parts = msg.fen.split(' ');
    if (parts[1]) G.activeColor = parts[1];
  }
  G.lastTick = Date.now();
  renderClocks();
}

function onServerEnd(msg) {
  if (!MP.inGame || (msg.code && msg.code !== MP.code)) return;
  MP.inGame = false;
  const result = parseResult(msg.result);
  if (result.draw) {
    showBanner('Draw', true);
    endGame(null, msg.reason || 'agreed result');
  } else {
    const winnerColor = result.winner; // 'w' | 'b'
    showBanner(winnerColor === G.myColor ? 'You win!' : 'You lose', true);
    endGame(winnerColor, msg.reason || 'game over');
  }
  renderMPHome();
}

function parseResult(result) {
  const r = String(result == null ? '' : result).trim().toLowerCase();
  if (r === 'w' || r === 'white' || r === 'white wins' || r === '1-0') return { winner: 'w' };
  if (r === 'b' || r === 'black' || r === 'black wins' || r === '0-1') return { winner: 'b' };
  return { draw: true };
}

// ============================================================================
// Init
// ============================================================================

function init() {
  buildBoardDOM();
  buildTierChips();
  applyBoardTheme();
  applySoundUI();
  fillTimeSelect('rapid', $('bp-time'), '5+0');
  fillMPTimeSelect();

  // restore MP display name
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) $('mp-name').value = saved;
  } catch (_) {
    /* ignore */
  }

  renderBotGrid();
  renderRating();
  switchView('bots');
  startClockTimer();
}

init();
document.documentElement.dataset.cgosReady = '1';
