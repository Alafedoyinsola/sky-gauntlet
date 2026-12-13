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
