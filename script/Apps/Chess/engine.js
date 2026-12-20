// engine.js — Stockfish worker wrapper + personality move selection for cgChess.
//
// The vendor build is Stockfish 10 compiled to asm.js as a classic Web Worker
// script (vendor/stockfish.js). It speaks UCI over postMessage strings:
//   worker.postMessage('uci') -> 'uciok', 'isready' -> 'readyok',
//   'go ...' -> 'info ...' lines then 'bestmove <uci>'.
//
// Only one search may run at a time, so all engine work funnels through a
// promise queue. If the worker errors or hangs it is terminated, restarted,
// and the pending search is retried once. Every chosen move is validated
// against chess.js before it is returned, so a bot can never play an
// illegal move — worst case it falls back to the engine's bestmove, then to
// a uniformly random legal move.

const DEFAULT_WORKER_PATH = 'vendor/stockfish.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Parse one "info" UCI line into a MultiPV candidate.
function parseInfoLine(line, out) {
  if (!line.startsWith('info') || !line.includes(' pv ')) return;
  const mpvMatch = /multipv (\d+)/.exec(line);
  const scoreMatch = /score (cp|mate) (-?\d+)/.exec(line);
  const pvMatch = /\b pv ([a-h][1-8][a-h][1-8])([qrbn])?/.exec(line);
  const depthMatch = / depth (\d+)/.exec(line);
  if (!scoreMatch || !pvMatch) return;
  const idx = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
  let cp;
  if (scoreMatch[1] === 'cp') {
    cp = parseInt(scoreMatch[2], 10);
  } else {
    const mate = parseInt(scoreMatch[2], 10);
    cp = mate > 0 ? 100000 - mate : -100000 - mate;
  }
  const depth = depthMatch ? parseInt(depthMatch[1], 10) : 0;
  const uci = pvMatch[1] + (pvMatch[2] || '');
  const prev = out.get(idx);
  // Keep the deepest (and latest) evaluation for each MultiPV slot.
  if (!prev || depth >= prev.depth) out.set(idx, { uci, cp, depth });
}

export class ChessEngine {
  constructor(workerPath = DEFAULT_WORKER_PATH) {
    this.workerPath = workerPath;
    this.worker = null;
    this.ready = null; // promise -> resolved after uci handshake
    this.queue = Promise.resolve();
    this.subs = new Set(); // pending line watchers
    this.terminated = false;
  }

  // -- worker lifecycle ----------------------------------------------------

  _createWorker() {
    const w = new Worker(this.workerPath);
    w.addEventListener('message', (e) => this._onMessage(e));
    w.addEventListener('error', (e) => this._onError(e));
    return w;
  }

  _destroyWorker() {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch (_) {
        /* already gone */
      }
      this.worker = null;
    }
    this.ready = null;
    for (const sub of this.subs) {
      clearTimeout(sub.timer);
      sub.reject(new Error('engine worker stopped'));
    }
    this.subs.clear();
  }

  _onError() {
    // Worker crashed (asm.js abort, OOM, ...). Fail anything in flight and
    // mark the engine for restart on the next use.
    this._destroyWorker();
  }

  ensureReady() {
    if (this.terminated) return Promise.reject(new Error('engine terminated'));
    if (this.ready) return this.ready;
    this.ready = this._handshake();
    this.ready.catch(() => {
      this.ready = null;
    });
    return this.ready;
  }

  async _handshake() {
    this.worker = this._createWorker();
    await this._waitFor(
      (line) => (line.includes('uciok') ? line : null),
      () => this.worker.postMessage('uci'),
      30000
    );
    this.worker.postMessage('setoption name Hash value 16');
    await this._waitFor(
      (line) => (line.includes('readyok') ? line : null),
      () => this.worker.postMessage('isready'),
      15000
    );
    this.worker.postMessage('ucinewgame');
  }

  async _restart() {
    this._destroyWorker();
    this.terminated = false;
    await this.ensureReady();
  }

  terminate() {
    this.terminated = true;
    this._destroyWorker();
  }

  // -- line plumbing --------------------------------------------------------

  _waitFor(filter, kick, timeoutMs) {
    // Register the watcher BEFORE kicking the command: some environments
    // (and synchronous worker shims) can deliver the reply immediately.
    return new Promise((resolve, reject) => {
      const sub = {
        filter,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.subs.delete(sub);
          reject(new Error('engine timeout'));
        }, timeoutMs),
      };
      this.subs.add(sub);
      if (kick) {
        try {
          kick();
        } catch (err) {
          this.subs.delete(sub);
          clearTimeout(sub.timer);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });
  }

  _onMessage(e) {
    let text;
    if (typeof e.data === 'string') text = e.data;
    else if (e.data && typeof e.data.data === 'string') text = e.data.data;
    else text = String(e.data == null ? '' : e.data);
    // The worker normally posts one line per message, but be defensive about
    // batched/concatenated stdout: split on newlines first.
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line) this._emitLine(line);
    }
  }

  _emitLine(line) {
    for (const sub of [...this.subs]) {
      let matched;
      try {
        matched = sub.filter(line);
      } catch (_) {
        matched = null;
      }
      if (matched !== null && matched !== undefined && matched !== false) {
        clearTimeout(sub.timer);
        this.subs.delete(sub);
        sub.resolve(matched);
      }
    }
  }

  // -- searches ---------------------------------------------------------------

  // Serialize: only one search runs at a time.
  search(params) {
    const run = this.queue.then(() => this._doSearch(params));
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  async _doSearch({ fen, skill = 20, depth = 10, movetime = 0, multiPv = 1 }) {
    await this.ensureReady();
    const w = this.worker;
    w.postMessage(`setoption name Skill Level value ${clamp(Math.round(skill), 0, 20)}`);
    w.postMessage(`setoption name MultiPV value ${clamp(Math.round(multiPv), 1, 4)}`);
    w.postMessage(`position fen ${fen}`);
    let go = 'go';
    if (depth > 0) go += ` depth ${clamp(Math.round(depth), 1, 30)}`;
    if (movetime > 0) go += ` movetime ${clamp(Math.round(movetime), 1, 60000)}`;

    const lines = new Map(); // multipv index -> {uci, cp, depth}
    const watchdog = Math.max(12000, (movetime || 0) + 10000);
    const best = await this._waitFor((line) => {
      if (line.startsWith('info')) parseInfoLine(line, lines);
      if (line.startsWith('bestmove')) {
        const m = /^bestmove\s+([a-h][1-8][a-h][1-8])([qrbn])?/.exec(line);
        return m ? m[1] + (m[2] || '') : '(none)';
      }
      return null; // keep watching
    }, () => w.postMessage(go), watchdog);

    if (best === '(none)') return { best: '', lines: [] };
    const arr = [...lines.values()].sort((a, b) => b.cp - a.cp);
    if (!arr.some((l) => l.uci === best)) arr.unshift({ uci: best, cp: arr.length ? arr[0].cp + 1 : 0, depth: 0 });
    return { best, lines: arr };
  }

  // -- move selection with personality -----------------------------------------

  _tryOpening(game, bot, legal) {
    const opening = bot.opening;
    if (!Array.isArray(opening) || opening.length === 0) return null;
    const played = game.history();
    if (played.length >= opening.length) return null;
    for (let i = 0; i < played.length; i++) {
      if (played[i] !== opening[i]) return null; // opponent (or we) deviated
    }
    const san = opening[played.length];
    const move = legal.find((m) => m.san === san);
    return move || null;
  }

  _styleBonus(move, bot) {
    const isCapture = move.flags ? move.flags.includes('c') || move.flags.includes('e') : !!move.captured;
    const isCheck = move.san ? move.san.includes('+') || move.san.includes('#') : false;
    let bonus = 0;
    if (isCapture) bonus += 60 * bot.aggression;
    if (isCheck) bonus += 32 * bot.aggression;
    if (move.promotion) bonus += 40;
    return bonus;
  }

  _randomMove(legal, rng) {
    return legal[Math.floor(rng() * legal.length) % legal.length];
  }

  _selectMove(legal, result, bot, rng) {
    if (!result || !result.lines.length) return this._randomMove(legal, rng);
    if (rng() < bot.blunderChance) return this._randomMove(legal, rng);

    const byUci = new Map();
    for (const m of legal) byUci.set(m.from + m.to + (m.promotion || ''), m);

    const bestUci = result.best || result.lines[0].uci;
    const bestMove = byUci.get(bestUci);

    if (bot.randomness < 0.02) return bestMove || this._randomMove(legal, rng);

    let worst = Infinity;
    for (const line of result.lines) worst = Math.min(worst, line.cp);
    if (!Number.isFinite(worst)) worst = -100;
    const fallbackCp = worst - 500;

    const evals = legal.map((m) => {
      const uci = m.from + m.to + (m.promotion || '');
      const line = result.lines.find((l) => l.uci === uci);
      const cp = (line ? line.cp : fallbackCp) + this._styleBonus(m, bot);
      return { m, cp };
    });
    const best = Math.max(...evals.map((e) => e.cp));
    const T = 45 + bot.randomness * 340; // centipawn temperature
    const weights = evals.map((e) => Math.exp((e.cp - best) / T));
    const total = weights.reduce((a, b) => a + b, 0);
    if (!Number.isFinite(total) || total <= 0) return bestMove || this._randomMove(legal, rng);
    let r = rng() * total;
    for (let i = 0; i < evals.length; i++) {
      r -= weights[i];
      if (r <= 0) return evals[i].m;
    }
    return bestMove || this._randomMove(legal, rng);
  }

  /**
   * Pick the bot's next move for the given chess.js game.
   * Returns a verbose chess.js move descriptor ({from,to,promotion,san,...})
   * that is guaranteed to be legal in `game`, or null when there are no legal
   * moves (game over).
   */
  async chooseMove(game, bot, rng = Math.random) {
    const legal = game.moves({ verbose: true });
    if (!legal.length) return null;

    const book = this._tryOpening(game, bot, legal);
    if (book) return book;

    let result = null;
    for (let attempt = 0; attempt < 2 && !result; attempt++) {
      try {
        result = await this.search({
          fen: game.fen(),
          skill: bot.skill,
          depth: bot.depth,
          movetime: bot.timeMs,
          multiPv: bot.multiPv,
        });
      } catch (_) {
        try {
          await this._restart();
        } catch (_e) {
          break; // engine unusable; caller falls back below
        }
      }
    }
    return this._selectMove(legal, result, bot, rng);
  }
}
