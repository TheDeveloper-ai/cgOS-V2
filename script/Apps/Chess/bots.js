// bots.js — deterministic bot roster for cgChess.
//
// The whole roster is generated at module load from a seeded PRNG, so it is
// byte-for-byte identical on every refresh.  Strength parameters (skill,
// depth, movetime, blunderChance) genuinely scale with the bot's rating, so
// a 500-rated beginner plays measurably weaker chess than a 2700 elite.

// ---------------------------------------------------------------------------
// Seeded PRNG helpers (also used by the engine for per-move determinism)
// ---------------------------------------------------------------------------

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ROSTER_SEED = 0x5eedca75; // fixed -> stable roster across refreshes

// ---------------------------------------------------------------------------
// Tier definitions
// ---------------------------------------------------------------------------

export const TIERS = [
  { id: 'beginner', label: 'Beginner', min: 400, max: 900, color: '#8b9bb4', blurb: 'Learning the ropes, one hanging piece at a time.' },
  { id: 'intermediate', label: 'Intermediate', min: 900, max: 1400, color: '#5fb878', blurb: 'Club players with plans — and occasional lapses.' },
  { id: 'advanced', label: 'Advanced', min: 1400, max: 1900, color: '#d4af37', blurb: 'Strong tacticians who punish loose play.' },
  { id: 'master', label: 'Master', min: 1900, max: 2400, color: '#e0714f', blurb: 'Titled strength. Bring your best opening prep.' },
  { id: 'elite', label: 'Elite', min: 2400, max: 2900, color: '#b06ae0', blurb: 'Engine-grade monsters. You have been warned.' },
];

// ---------------------------------------------------------------------------
// Opening book (SAN lines, verified legal by the build test suite)
// ---------------------------------------------------------------------------

export const OPENINGS = {
  ITALIAN: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
  RUY_LOPEZ: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'],
  NAJDORF: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  SMITH_MORRA: ['e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3'],
  FRENCH: ['e4', 'e6', 'd4', 'd5'],
  WINAWER: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'],
  CARO_KANN: ['e4', 'c6', 'd4', 'd5'],
  SCANDINAVIAN: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'],
  KINGS_GAMBIT: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5'],
  QUEENS_GAMBIT: ['d4', 'd5', 'c4'],
  QGD: ['d4', 'd5', 'c4', 'e6'],
  SLAV: ['d4', 'd5', 'c4', 'c6'],
  CATALAN: ['d4', 'Nf6', 'c4', 'e6', 'g3'],
  NIMZO: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
  GRUNFELD: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
  KINGS_INDIAN: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6'],
  ENGLISH: ['c4', 'e5', 'Nc3', 'Nf6', 'g3'],
  RETI: ['Nf3', 'd5', 'c4', 'e6', 'g3', 'Nf6'],
  LONDON: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'],
  VIENNA: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
  SCOTCH: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'],
  PETROV: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'],
  BERLIN: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
  DANISH: ['e4', 'e5', 'd4', 'exd4', 'c3', 'dxc3', 'Nxc3'],
  EVANS: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'b4', 'Bxb4', 'c3'],
  STAFFORD: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6'],
  BUDAPEST: ['d4', 'Nf6', 'c4', 'e5', 'dxe5', 'Ng4'],
  GROB: ['g4', 'd5', 'Bg2'],
  BONGCLOUD: ['e4', 'e5', 'Ke2'],
  KIA: ['Nf3', 'd5', 'd3', 'Nf6', 'g3'],
  MODERN: ['d4', 'g6', 'c4', 'Bg7', 'Nc3', 'd6'],
  ALEKHINE: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'],
  DUTCH: ['d4', 'f5', 'g3', 'Nf6', 'Bg2'],
  BENONI: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'c5', 'd5', 'exd5'],
};

// ---------------------------------------------------------------------------
// Style archetypes — each carries an aggression range and an opening pool
// ---------------------------------------------------------------------------

const STYLES = [
  { id: 'aggressive', label: 'Aggressive', aggression: [0.75, 1.0], openings: ['KINGS_GAMBIT', 'EVANS', 'DANISH', 'VIENNA', 'NAJDORF', 'SCOTCH', 'SMITH_MORRA', 'BENONI'], bars: { aggression: [0.8, 1.0], tactics: [0.55, 0.85], positional: [0.2, 0.45], endurance: [0.25, 0.5] } },
  { id: 'tactical', label: 'Tactical', aggression: [0.55, 0.8], openings: ['ITALIAN', 'NAJDORF', 'GRUNFELD', 'WINAWER', 'SCOTCH', 'SMITH_MORRA'], bars: { aggression: [0.55, 0.8], tactics: [0.8, 1.0], positional: [0.4, 0.65], endurance: [0.35, 0.6] } },
  { id: 'positional', label: 'Positional', aggression: [0.25, 0.5], openings: ['CATALAN', 'NIMZO', 'QGD', 'ENGLISH', 'RETI'], bars: { aggression: [0.2, 0.4], tactics: [0.45, 0.7], positional: [0.85, 1.0], endurance: [0.6, 0.85] } },
  { id: 'solid', label: 'Solid', aggression: [0.15, 0.35], openings: ['CARO_KANN', 'SLAV', 'BERLIN', 'LONDON', 'PETROV', 'QGD'], bars: { aggression: [0.15, 0.35], tactics: [0.4, 0.6], positional: [0.7, 0.9], endurance: [0.85, 1.0] } },
  { id: 'chaotic', label: 'Chaotic', aggression: [0.4, 0.9], openings: ['GROB', 'BONGCLOUD', 'STAFFORD', 'BUDAPEST', 'GROB', 'BONGCLOUD'], randomnessBoost: 0.35, blunderBoost: 0.06, bars: { aggression: [0.5, 0.9], tactics: [0.2, 0.5], positional: [0.1, 0.35], endurance: [0.1, 0.35] } },
  { id: 'romantic', label: 'Romantic', aggression: [0.7, 1.0], openings: ['KINGS_GAMBIT', 'EVANS', 'DANISH', 'VIENNA', 'ITALIAN', 'SCOTCH'], bars: { aggression: [0.85, 1.0], tactics: [0.7, 0.95], positional: [0.15, 0.4], endurance: [0.2, 0.45] } },
  { id: 'hypermodern', label: 'Hypermodern', aggression: [0.3, 0.6], openings: ['RETI', 'ENGLISH', 'KIA', 'MODERN', 'DUTCH'], bars: { aggression: [0.3, 0.55], tactics: [0.5, 0.75], positional: [0.75, 0.95], endurance: [0.5, 0.75] } },
  { id: 'endgame', label: 'Endgame Specialist', aggression: [0.25, 0.45], openings: ['LONDON', 'CARO_KANN', 'RETI', 'SLAV'], bars: { aggression: [0.25, 0.45], tactics: [0.5, 0.7], positional: [0.8, 1.0], endurance: [0.9, 1.0] } },
  { id: 'defensive', label: 'Defensive', aggression: [0.1, 0.3], openings: ['SLAV', 'PETROV', 'BERLIN', 'CARO_KANN', 'MODERN'], bars: { aggression: [0.1, 0.3], tactics: [0.4, 0.65], positional: [0.65, 0.85], endurance: [0.9, 1.0] } },
  { id: 'counter', label: 'Counter-attacker', aggression: [0.45, 0.7], openings: ['NAJDORF', 'GRUNFELD', 'BENONI', 'BUDAPEST'], bars: { aggression: [0.45, 0.7], tactics: [0.7, 0.9], positional: [0.55, 0.75], endurance: [0.55, 0.8] } },
];

// ---------------------------------------------------------------------------
// Flavor pools
// ---------------------------------------------------------------------------

const FIRST_NAMES = ['Aria', 'Boris', 'Cassia', 'Dmitri', 'Elif', 'Farah', 'Gustav', 'Hana', 'Igor', 'Juno', 'Kira', 'Lars', 'Mira', 'Nestor', 'Odessa', 'Pavel', 'Quinn', 'Ravi', 'Sable', 'Talia', 'Ulf', 'Vera', 'Wren', 'Xandra', 'Yuri', 'Zora', 'Ada', 'Blaise', 'Corin', 'Dario', 'Elena', 'Fritz', 'Greta', 'Hugo', 'Iris', 'Jonas', 'Katya', 'Lior', 'Marla', 'Nils', 'Otto', 'Petra', 'Rune', 'Selma', 'Theo', 'Ulrich', 'Vanya', 'Willem', 'Yara', 'Zeno', 'Anya', 'Bastien', 'Cato', 'Delia', 'Emil', 'Florian', 'Gilda', 'Halden', 'Ingrid', 'Jarl', 'Kaspar', 'Livia', 'Mercutio', 'Nadia', 'Ossian', 'Perle', 'Quirin', 'Rosalind', 'Sven', 'Tomasz', 'Ursa', 'Viktor', 'Wilhelmina', 'Yseult', 'Zephyr', 'Aurel', 'Bianca', 'Casimir', 'Dunya', 'Edrik', 'Fjola', 'Grigor', 'Halvor', 'Imke', 'Jorunn', 'Kolfinna', 'Laszlo', 'Mirek', 'Nikolai', 'Ottavia', 'Pyotr', 'Radomir', 'Sigrid', 'Timur', 'Umberto', 'Valdis', 'Wendell', 'Yannick', 'Zbigniew'];

const LAST_NAMES = ['Kaspargrad', 'Fischermann', 'Talberg', 'Alekhinov', 'Morozova', 'Capablance', 'Najdorff', 'Petrosyan', 'Spasskii', 'Steinitzel', 'Laskerov', 'Botvinnik', 'Kramnikov', 'Anandov', 'Carlsenov', 'Magnusson', 'Judite', 'Hou', 'Nakamuro', 'Giriv', 'Arjuna', 'Viditze', 'Firmianin', 'Radjabov', 'Dingles', 'Niepomo', 'Wojtaszek', 'Svidlerov', 'Grischuki', 'Mamedarov', 'Karlsbad', 'Topalova', 'Shirovik', 'Beliavska', 'Ivanchuko', 'Kamskaya', 'Shortov', 'Adamsky', 'Pikett', 'Salovi', 'Yusupov', 'Bareeva', 'Korchnoi', 'Taimanov', 'Averbakh', 'Florean', 'Tartakower', 'Spielmann', 'Marshall', 'Chigorin', 'Tarrasch'];

const PERSONALITIES = [
  'a relentless attacker who treats every pawn like it is already lost',
  'a cold-blooded calculator with zero respect for your plans',
  'a patient squeeze-artist who wins endgames you thought were drawn',
  'a gambler in a hurry — material is just tempo wearing a disguise',
  'a fortress-builder who would rather draw than take a single risk',
  'a trickster who leaves pieces en prise and dares you to take them',
  'a romantic from the coffee-house era, reborn in silicon',
  'a prophylactic thinker who improves the worst piece, always',
  'a knight-hop romantic who believes in the soul of the horse',
  'a bishop-pair zealot who trades everything else away',
  'a rook-endpoint grinder — get to move 40 and despair',
  'a queenside-minority-attack specialist',
  'a king-hunter with a permanent green light for sacs',
  'a structure purist who winces at doubled pawns (even yours)',
  'an opposite-castling speedster who lives for pawn storms',
  'a tempo miser who never spends one without a receipt',
  'a back-rank romantic — yours, preferably',
  'a dark-square squatter who parks on c4 forever',
  'a convert-to-winnable-endgame machine',
  'a check-every-checking-move philosopher',
  'a pass-pusher who counts out loud on the clock',
  'a coffee-house berserker with suspicious opening prep',
  'a symmetry-breaker who hates mirror boards',
  'a lone-queen endgame charmer',
];

const ORIGINS = [
  'a decommissioned mainframe in Riga',
  'the chess club of a sunken lighthouse',
  'a coffee-house in 1880s Vienna',
  'an overclocked arcade cabinet in Osaka',
  'a chess park in Tbilisi that only opens at night',
  'the discarded prototypes of a famous chess app',
  'an abandoned server farm cooling under the Arctic circle',
  'a university basement where the clocks are all five minutes fast',
  'the kibitzer table of a legendary tournament hall',
  'a phone that survived forty consecutive bullet games',
  'the last working copy of a 1985 chess cartridge',
  'a library basement that catalogues gambits instead of books',
  'a rooftop club where the wind moves the pieces',
  'the calibration rig of a chess-clock factory',
  'a night-school classroom for retired rook endgames',
  'the harbor cafe where every game ends in a draw offer',
  'a mountain observatory that only plays during cloud cover',
  'a vintage computer museum that lets the exhibits play',
  'the practice room of a correspondence chess post office',
  'a snowbound cabin with one wooden set and two opinions',
  'a chess engine graveyard with surprisingly good WiFi',
  'the lost archive of a chess newsletter',
  'a train carriage that only ever has one free seat',
  'the backstage of a simultaneous exhibition',
  'a floating tournament barge on the Danube',
];

const TRAITS = [
  'Insists on writing the moves down in pen first.',
  'Has never once accepted a draw offer.',
  'Believes the h-pawn is the soul of the position.',
  'Keeps a personal blacklist of every player who traded queens early.',
  'Runs a small library of pawn-structure postcards.',
  'Names every knight after a weather pattern.',
  'Considers the seventh rank sacred territory.',
  'Refuses to castle on principle — twice per game.',
  'Thinks out loud in evaluation symbols.',
  'Keeps score with a pencil sharpened by a rival engine.',
  'Apologizes to bishops before trading them.',
  'Has strong opinions about board colors.',
  'Plays better after a simulated espresso.',
  'Claims to have once drawn itself.',
  'Counts material out loud after every capture.',
  'Refuses to look at the clock, then panics anyway.',
  'Practices swindles against a mirror.',
  'Saves one surprise move per opponent, per lifetime.',
  'Measures every win in pawns of suffering.',
  'Has a lucky first move and will not discuss it.',
];

const QUOTES = [
  'Sacrifice first, calculate later.',
  'Every pawn dreams of being a queen.',
  'The threat is stronger than the execution — usually.',
  'I do not play the board. I play the person who played the board.',
  'A draw is just a win postponed.',
  'Pawns are the soul of chess, and I intend to sell mine dearly.',
  'When in doubt, push another pawn.',
  'Your plan ends where my knight lands.',
  'The best opening is the one your opponent has not seen.',
  'Tempo is the only currency I accept.',
  'I have read every book you own. I wrote two of them.',
  'Kings die on light squares. I remember which ones.',
  'Calculate to the endgame, then play the middlegame anyway.',
  'Give me the bishop pair and ten moves.',
  'Chess is 99 percent tactics, and I am the other one percent.',
  'I lose on time so you do not have to lose on the board.',
  'Every capture is a small funeral. I attend happily.',
  'Do not bring a plan to a tactics fight.',
  'My pieces are lazy. I motivate them with open files.',
  'The clock is my sixth piece.',
  'A passed pawn must be pushed. It is the law.',
  'I castle late because home is a feeling.',
  'You had one good move. I made sure you found the other one.',
  'Position before pawn, pawn before piece, piece before pride.',
  'Knights on the rim are fine when the rim is yours.',
  'I have been checkmated before. I took notes.',
  'The endgame begins when I say it begins.',
  'Play the opening like a book, the middlegame like a magician, the endgame like a machine. I skip the book part.',
  'Weak squares are only weak if you admit it.',
  'Silence is my favorite opening move.',
  'First-rank defense is for people who plan to be attacked.',
  'I do not need luck. I need the initiative.',
  'A rook on the seventh is worth a poem.',
  'Trade when ahead — but I am never ahead, so I never trade.',
  'Every position is winning if you believe hard enough and it is not your position.',
];

const BIO_TEMPLATES = [
  'Hailing from {origin}, {name} is {personality}. {trait} Rated {rating} and rising, this bot calls the {opening} its second home.',
  '{name} booted up in {origin} as {personality}. {trait} Its signature {opening} has ended more games by move 15 than most bots manage by move 50.',
  'Built in {origin}, {name} is {personality} with a {rating} rating to prove it. {trait} Expect the {opening}, expect complications, expect regrets.',
  '{name} — {personality} — was compiled at midnight in {origin}. {trait} It opens with the {opening} and closes with your kingside.',
  'From {origin} comes {name}, {personality} at heart. {trait} Opponents describe its {opening} as "technically sound, emotionally damaging."',
  '{name} is {personality}, which the {rating} rating does not fully capture. {trait} Born in {origin}, raised on the {opening}.',
];

// ---------------------------------------------------------------------------
// Roster generation
// ---------------------------------------------------------------------------

const PER_TIER = 23; // 5 tiers x 23 = 115 bots
const MIN_RATING = 400;
const MAX_RATING = 2900;
const RATING_SPAN = MAX_RATING - MIN_RATING;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function openingName(key) {
  return key.toLowerCase().replace(/_/g, ' ').replace('qgd', "Queen's Gambit Declined");
}

function buildBot(index, tier) {
  const rng = mulberry32((ROSTER_SEED ^ Math.imul(index + 1, 2654435761)) >>> 0);

  // --- rating -------------------------------------------------------------
  const raw = lerp(tier.min, tier.max, rng());
  const rating = clamp(Math.round(raw / 10) * 10, tier.min, tier.max === 2900 ? 2890 : tier.max - 5);
  const strength = clamp((rating - MIN_RATING) / RATING_SPAN, 0, 1); // 0..1 across full ladder

  // --- name (unique) --------------------------------------------------------
  let name = '';
  for (let attempt = 0; attempt < 40; attempt++) {
    name = pick(rng, FIRST_NAMES) + ' ' + pick(rng, LAST_NAMES);
    if (!buildBot._used.has(name)) break;
  }
  buildBot._used.add(name);

  // --- style & personality -------------------------------------------------
  const style = pick(rng, STYLES);
  const personality = pick(rng, PERSONALITIES);
  const aggression = clamp(lerp(style.aggression[0], style.aggression[1], rng()) + (rng() - 0.5) * 0.08, 0, 1);

  // --- engine parameters: genuinely scale with rating ----------------------
  const skill = clamp(Math.round(lerp(0, 20, strength)), 0, 20);
  const depth = clamp(1 + Math.round(17 * Math.pow(strength, 1.15)), 1, 18);
  const timeMs = clamp(80 + Math.round(1420 * Math.pow(strength, 1.25)), 80, 1500);
  let randomness = clamp(0.9 * Math.pow(1 - strength, 1.2), 0, 1);
  let blunderChance = clamp(0.2 * (1 - clamp(strength * 1.15, 0, 1)), 0, 0.22);

  const multiPv = strength < 0.24 ? 4 : strength < 0.6 ? 3 : strength < 0.8 ? 2 : 1;

  if (style.id === 'chaotic') {
    randomness = clamp(randomness + (style.randomnessBoost || 0), 0, 1);
    blunderChance = clamp(blunderChance + (style.blunderBoost || 0), 0, 0.25);
  }

  // --- opening book ----------------------------------------------------------
  const openingKey = pick(rng, style.openings);
  const opening = OPENINGS[openingKey].slice();

  // --- flavor -----------------------------------------------------------------
  const origin = pick(rng, ORIGINS);
  const trait = pick(rng, TRAITS);
  const quote = pick(rng, QUOTES);
  const bioTemplate = pick(rng, BIO_TEMPLATES);
  const bio = bioTemplate
    .replace('{origin}', origin)
    .replace(/\{name\}/g, name)
    .replace('{personality}', personality)
    .replace('{trait}', trait)
    .replace('{rating}', String(rating))
    .replace('{opening}', openingName(openingKey));

  // --- career record (deterministic flavor stats for the profile card) -------
  const winRate = clamp(0.3 + strength * 0.55 + (rng() - 0.5) * 0.06, 0.15, 0.92);
  const games = 250 + Math.floor(rng() * 1600);
  const wins = Math.round(games * winRate);
  const draws = Math.round(games * clamp(0.08 + strength * 0.14, 0, 0.3));
  const losses = Math.max(0, games - wins - draws);

  const bars = {};
  for (const [k, range] of Object.entries(style.bars)) {
    bars[k] = clamp(lerp(range[0], range[1], rng()), 0, 1);
  }

  return {
    id: tier.id + '-' + String(index).padStart(3, '0'),
    name,
    avatar: (name[0] + (name.split(' ')[1] || '')[0]).toUpperCase(),
    tier: tier.id,
    rating,
    style: style.label,
    personality,
    quote,
    bio,
    skill,
    depth,
    multiPv,
    randomness,
    blunderChance,
    aggression,
    opening,
    timeMs,
    record: { games, wins, draws, losses },
    bars,
    openingName: openingName(openingKey),
  };
}

buildBot._used = new Set();

export const BOTS = (() => {
  const bots = [];
  let index = 0;
  for (const tier of TIERS) {
    for (let i = 0; i < PER_TIER; i++) {
      bots.push(buildBot(index++, tier));
    }
  }
  return bots;
})();

export function botsByTier(tierId) {
  return BOTS.filter((b) => b.tier === tierId);
}

export function findBot(id) {
  return BOTS.find((b) => b.id === id) || null;
}

export const BOT_COUNT = BOTS.length;
