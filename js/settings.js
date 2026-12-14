// Operator settings for running the game at a booth. Stored on the booth
// machine (localStorage), shared with the leaderboard window, and validated
// on every load so a bad value can never break the game.

export const SETTINGS_KEY = 'skyg-settings:v1';
export const BUS = 'skyg-bus'; // BroadcastChannel shared by the game and the board

export const DIFFICULTY = {
  casual: { label: 'Casual', note: 'Longer peeks, slower drone, slower drain. Good for kids and first-timers.', peekWindow: 1.3, trackSpeed: 0.8, drain: 0.8 },
  standard: { label: 'Standard', note: 'The default tuning.', peekWindow: 1, trackSpeed: 1, drain: 1 },
  pro: { label: 'Pro', note: 'Shorter peeks, faster drone, faster drain. For a pro-players showcase.', peekWindow: 0.8, trackSpeed: 1.2, drain: 1.2 },
};

export const DEFAULTS = Object.freeze({ eventName: '', difficulty: 'standard', sound: true, idlePlaySec: 10, idleResultsSec: 25, cardQR: true, cardBase: '', colorSafe: false, motion: 'auto', proChallenge: false, proName: '', proPeekScore: 0, proTrackScore: 0, proLastHitScore: 0 });

const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const cleanScore = (v) => typeof v === 'number' || typeof v === 'string' ? clampInt(v, 0, 9999, 0) : 0;

export function cleanSettings(raw = {}) {
  return {
    eventName: String(raw.eventName ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40),
    difficulty: Object.hasOwn(DIFFICULTY, raw.difficulty) ? raw.difficulty : DEFAULTS.difficulty,
    sound: raw.sound === undefined ? DEFAULTS.sound : !!raw.sound,
    idlePlaySec: clampInt(raw.idlePlaySec, 5, 60, DEFAULTS.idlePlaySec),
    idleResultsSec: clampInt(raw.idleResultsSec, 10, 120, DEFAULTS.idleResultsSec),
    cardQR: raw.cardQR === undefined ? DEFAULTS.cardQR : !!raw.cardQR,
    colorSafe: !!raw.colorSafe,
    motion: ['auto', 'full', 'reduced'].includes(raw.motion) ? raw.motion : DEFAULTS.motion,
    proChallenge: raw.proChallenge === true,
    proName: String(raw.proName ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16),
    proPeekScore: cleanScore(raw.proPeekScore),
    proTrackScore: cleanScore(raw.proTrackScore),
    proLastHitScore: cleanScore(raw.proLastHitScore),
    // Where scorecard links point. Empty means the public site. Only plain http(s) addresses are kept.
    cardBase: /^https?:\/\/[^\s"'<>]+$/i.test(String(raw.cardBase ?? '').trim()) ? String(raw.cardBase).trim().slice(0, 120) : '',
  };
}

export function loadSettings(storage) {
  try { return cleanSettings(JSON.parse(storage.getItem(SETTINGS_KEY) || '{}')); } catch { return cleanSettings(); }
}
export function saveSettings(storage, s) {
  const clean = cleanSettings(s);
  storage.setItem(SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}

// Each difficulty keeps its own leaderboard, so Casual scores never mix with Pro ones.
export function boardKey(difficulty, soak = false) {
  if (soak) return 'skyg-soak:v1';
  return difficulty === 'standard' ? 'skyg:v1' : `skyg:v1:${difficulty}`;
}
export const tuneFor = (difficulty) => {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.standard;
  return { peekWindow: d.peekWindow, trackSpeed: d.trackSpeed, drain: d.drain };
};

// ---- export / backup ----
const pad2 = (n) => String(n).padStart(2, '0');
export function localStamp(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCSV(entries, difficulty = 'standard') {
  const rows = [['rank', 'tag', 'score', 'peek', 'track', 'last_hit', 'difficulty', 'time']];
  entries.forEach((e, i) => rows.push([i + 1, e.name, e.score, e.parts?.[0] ?? '', e.parts?.[1] ?? '', e.parts?.[2] ?? '', difficulty, localStamp(e.at)]));
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// A backup holds every leaderboard plus the settings, as one JSON file.
export function makeBackup(storage, now = Date.now()) {
  const boards = {};
  for (const d of Object.keys(DIFFICULTY)) {
    const k = boardKey(d);
    const raw = storage.getItem(k);
    if (raw) { try { boards[k] = JSON.parse(raw); } catch { /* skip a corrupt board */ } }
  }
  return { app: 'sky-gauntlet', version: 1, exportedAt: new Date(now).toISOString(), settings: loadSettings(storage), boards };
}

const isEntry = (e) => e && typeof e.name === 'string' && Number.isFinite(e.score) && Number.isFinite(e.at);
const isBoard = (b) => b && typeof b === 'object' && Array.isArray(b.all) && b.all.every(isEntry)
  && b.days && typeof b.days === 'object' && Object.values(b.days).every((day) => Array.isArray(day) && day.every(isEntry));

// Throws a readable error if the file is not a Sky Gauntlet backup. Only known board keys are written.
export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!data || data.app !== 'sky-gauntlet' || data.version !== 1) throw new Error('That file is not a Sky Gauntlet backup.');
  const allowed = new Set(Object.keys(DIFFICULTY).map((d) => boardKey(d)));
  const boards = {};
  for (const [k, b] of Object.entries(data.boards || {})) {
    if (!allowed.has(k)) continue;
    if (!isBoard(b)) throw new Error(`The board "${k}" in that file is damaged.`);
    boards[k] = b;
  }
  return { exportedAt: data.exportedAt, settings: cleanSettings(data.settings), boards };
}
export function applyBackup(storage, backup) {
  for (const d of Object.keys(DIFFICULTY)) storage.removeItem(boardKey(d));
  for (const [k, b] of Object.entries(backup.boards)) storage.setItem(k, JSON.stringify(b));
  saveSettings(storage, backup.settings);
}
