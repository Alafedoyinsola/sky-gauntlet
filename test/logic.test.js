import test from 'node:test';
import assert from 'node:assert/strict';
import { peekPoints, PEEK_MAX, PEEK_MIN, trackMultiplier, lastHitGrade, cleanTag, STAGE_MS, summarise, compareChallenge } from '../js/score.js';
import { createStore, dayKey } from '../js/store.js';
import { createPeek, createTrack, createLastHit, STAGES } from '../js/stages.js';
import { createBot } from '../js/bot.js';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function seeded(seed = 1) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
function playStage(make, rng, botSkill = 0.85) {
  const s = make(rng);
  const bot = createBot(rng, botSkill);
  while (s.t < STAGE_MS) {
    const a = bot.step(s, 16);
    s.update(16, a);
    if (a.click) s.click(a.x, a.y);
  }
  return s;
}

test('peek rewards faster reactions, within bounds', () => {
  assert.equal(peekPoints(0, 1000), PEEK_MAX);
  assert.equal(peekPoints(1000, 1000), PEEK_MIN);
  assert.equal(peekPoints(5000, 1000), PEEK_MIN);
  assert.ok(peekPoints(200, 1000) > peekPoints(600, 1000));
});

test('track streak multiplier caps at 1.75x', () => {
  assert.equal(trackMultiplier(0), 1);
  assert.equal(trackMultiplier(3000), 1.75);
  assert.equal(trackMultiplier(99999), 1.75);
});

test('last hit grades: early above the zone, perfect near zero', () => {
  assert.equal(lastHitGrade(0.5), 'early');
  assert.equal(lastHitGrade(0.1), 'good');
  assert.equal(lastHitGrade(0.02), 'perfect');
});

test('tags are 3 safe characters', () => {
  assert.equal(cleanTag('ab'), 'ABA');
  assert.equal(cleanTag('x!y?z'), 'XYZ');
  assert.equal(cleanTag('ass'), '???');
  assert.equal(cleanTag(''), 'AAA');
});

test('Pro challenge compares each rounded stage score and the supplied total', () => {
  assert.deepEqual(compareChallenge([101, 199, 300], 599, [100, 200, 300]), ['won', 'lost', 'tie', 'lost']);
});

test('store ranks scores, keeps today separate, and stays bounded', () => {
  let now = new Date(2026, 11, 13, 12, 0, 0);
  const store = createStore(memStorage(), { now: () => now });
  assert.equal(store.wouldRank(100), 1);
  const a = store.add({ name: 'AAA', score: 500 });
  const b = store.add({ name: 'BBB', score: 900 });
  assert.equal(a.dailyRank, 1);
  assert.equal(b.dailyRank, 1);
  assert.deepEqual(store.today().map((e) => e.name), ['BBB', 'AAA']);
  assert.equal(store.wouldRank(700), 2);
  now = new Date(2026, 11, 14, 9, 0, 0);
  assert.equal(store.today().length, 0, 'a new day starts empty');
  assert.equal(store.allTime().length, 2, 'all-time carries over');
  for (let i = 0; i < 300; i++) store.add({ name: 'ZZZ', score: i });
  assert.equal(store.today(1000).length, 50);
  assert.equal(store.allTime(1000).length, 50);
  store.clearToday();
  assert.equal(store.today().length, 0);
  assert.equal(store.allTime(1000).length, 50);
});

test('store survives corrupt storage', () => {
  const s = memStorage(); s.setItem('skyg:v1', '{not json');
  const store = createStore(s);
  assert.deepEqual(store.today(), []);
  store.add({ name: 'AAA', score: 1 });
  assert.equal(store.today().length, 1);
});

test('dayKey uses local date', () => {
  assert.equal(dayKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});

test('each stage ends at 20 s with a sensible score for a decent player', () => {
  const rng = seeded(42);
  const peek = playStage(createPeek, rng).stats();
  const track = playStage(createTrack, rng).stats();
  const last = playStage(createLastHit, rng).stats();
  assert.ok(peek.hits >= 10 && peek.score > 1500, `peek ${JSON.stringify(peek)}`);
  assert.ok(track.accuracy > 30 && track.score > 1000, `track ${JSON.stringify(track)}`);
  assert.ok(last.perfect + last.good >= 8 && last.score > 1000, `last hit ${JSON.stringify(last)}`);
  const sum = summarise([peek, track, last]);
  assert.equal(sum.parts.length, 3);
  assert.equal(sum.total, sum.parts.reduce((a, b) => a + b, 0) || sum.total);
});

test('mashing is punished: random clicking scores less than aimed play', () => {
  const rng = seeded(7);
  const s = createPeek(rng);
  while (s.t < STAGE_MS) { s.update(16); s.click(rng() * 1600, rng() * 900); }
  const aimed = playStage(createPeek, seeded(7)).stats();
  assert.ok(s.stats().score < aimed.score / 2, `mash ${s.stats().score} vs aimed ${aimed.score}`);

  const l = createLastHit(seeded(8));
  while (l.t < STAGE_MS) { l.update(16); for (const u of l.units) l.click(u.x, u.y); }
  assert.ok(l.stats().early > 0 && l.stats().score < 1000, `last-hit spam ${JSON.stringify(l.stats())}`);
});

test('soak: 500 full bot runs stay bounded and never throw', () => {
  const rng = seeded(2026);
  const store = createStore(memStorage());
  let maxFx = 0;
  for (let run = 0; run < 500; run++) {
    const results = STAGES.map((make) => {
      const s = playStage(make, rng, 0.5 + rng() * 0.5);
      maxFx = Math.max(maxFx, s.fx.length);
      return s.stats();
    });
    const sum = summarise(results);
    assert.ok(Number.isFinite(sum.total) && sum.total >= 0);
    store.add({ name: 'BOT', score: sum.total, parts: sum.parts });
  }
  assert.ok(maxFx <= 40, `fx list bounded (${maxFx})`);
  assert.ok(store.size() < 20000, `board stays small (${store.size()} bytes)`);
});
