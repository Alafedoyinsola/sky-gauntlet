// Pure scoring rules, shared by the game, the bot and the tests.

export const STAGE_MS = 20000;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);

// Peek: a faster hit scores more. 250 for an instant hit, 50 at the last moment.
export const PEEK_MAX = 250;
export const PEEK_MIN = 50;
export const PEEK_MISS = -25;
export function peekPoints(reactionMs, windowMs) {
  const frac = clamp(reactionMs / windowMs, 0, 1);
  return Math.round(PEEK_MIN + (PEEK_MAX - PEEK_MIN) * (1 - frac));
}

// Track: points per second while on target, with a streak multiplier up to 1.75x after 3 s.
export const TRACK_RATE = 150;
export function trackMultiplier(streakMs) {
  return 1 + clamp(streakMs / 3000, 0, 1) * 0.75;
}
export function trackPoints(dtMs, streakMs) {
  return (TRACK_RATE * dtMs / 1000) * trackMultiplier(streakMs);
}

// Last hit: click inside the zone. The closer to zero, the better.
export const LAST_HIT_ZONE = 0.14;
export const LAST_HIT_PERFECT = 200;
export const LAST_HIT_GOOD = 120;
export const LAST_HIT_EARLY = -20;
export function lastHitGrade(hpFrac, zone = LAST_HIT_ZONE) {
  if (hpFrac > zone) return 'early';
  if (hpFrac <= zone * 0.45) return 'perfect';
  return 'good';
}
export function lastHitPoints(grade) {
  return grade === 'perfect' ? LAST_HIT_PERFECT : grade === 'good' ? LAST_HIT_GOOD : LAST_HIT_EARLY;
}

// Player tags: three characters, A-Z and 0-9, with a short blocklist.
const BLOCKED = new Set(['ASS', 'FUK', 'FUC', 'FCK', 'FKU', 'SEX', 'CUM', 'KKK', 'NIG', 'FAG', 'TIT', 'DIK', 'DIC', 'COK', 'KYS', 'NAZ', 'SS1', 'HTL', 'RAP', 'PUS', 'VAG', 'WTF', 'PEN']);
export function cleanTag(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, 'A');
  return BLOCKED.has(s) ? '???' : s;
}

// Performance tiers, tuned so a first-time player usually lands in Contender or Pro.
export const TIERS = [
  { min: 12500, name: 'LEGEND', color: '#ffd166' },
  { min: 10500, name: 'ELITE', color: '#c49bff' },
  { min: 8000, name: 'PRO', color: '#7cf2c4' },
  { min: 5000, name: 'CONTENDER', color: '#3ab4f2' },
  { min: 0, name: 'ROOKIE', color: '#8a97b4' },
];
export const tierFor = (total) => TIERS.find((t) => total >= t.min);

export function summarise(stages) {
  const [peek, track, last] = stages;
  return {
    total: Math.round(peek.score + track.score + last.score),
    parts: stages.map((s) => Math.round(s.score)),
    reactionMs: peek.avgReaction,
    trackPct: track.accuracy,
    lastHits: `${last.perfect + last.good}/${last.perfect + last.good + last.missed}`,
  };
}

// A tie does not beat the featured score, but remains distinct for the result label.
export function compareChallenge(parts, total, featuredParts) {
  const scores = [...parts, total];
  const targets = [...featuredParts, featuredParts.reduce((sum, score) => sum + score, 0)];
  return scores.map((score, i) => score > targets[i] ? 'won' : score === targets[i] ? 'tie' : 'lost');
}

// Skill profile: the share of today's other players this run beat on one stage.
// Null until there are enough players for the comparison to mean anything.
export const MIN_FIELD = 3;
export function betterThan(value, others) {
  if (!others || others.length < MIN_FIELD) return null;
  const below = others.filter((v) => v < value).length;
  return Math.round((below / others.length) * 100);
}
export function skillProfile(parts, todayEntries) {
  return parts.map((v, i) => betterThan(v, todayEntries.map((e) => e.parts?.[i]).filter(Number.isFinite)));
}
