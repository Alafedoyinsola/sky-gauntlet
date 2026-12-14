import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings, loadSettings, saveSettings, boardKey, tuneFor, toCSV, makeBackup, readBackup, applyBackup, DEFAULTS, SETTINGS_KEY } from '../js/settings.js';
import { createStore } from '../js/store.js';
import { STAGES } from '../js/stages.js';
import { createBot } from '../js/bot.js';
import { STAGE_MS, summarise } from '../js/score.js';
import { stickVelocity } from '../js/gamepad.js';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
function seeded(seed = 1) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

test('settings are validated: bad values fall back or clamp, never break', () => {
  assert.deepEqual(cleanSettings(), { ...DEFAULTS });
  const s = cleanSettings({ eventName: '  Fan\u0007 Fest '.padEnd(80, 'x'), difficulty: 'nightmare', sound: 0, idlePlaySec: 2, idleResultsSec: 'abc' });
  assert.equal(s.difficulty, 'standard');
  assert.equal(s.sound, false);
  assert.equal(s.idlePlaySec, 5);
  assert.equal(s.idleResultsSec, DEFAULTS.idleResultsSec);
  assert.ok(s.eventName.length <= 40 && !/\u0007/.test(s.eventName));
  const st = memStorage();
  st.setItem(SETTINGS_KEY, '{not json');
  assert.deepEqual(loadSettings(st), { ...DEFAULTS });
  saveSettings(st, { difficulty: 'pro', eventName: 'Fan Fest' });
  assert.equal(loadSettings(st).difficulty, 'pro');
});

test('Pro challenge settings clean names and keep scores as bounded integers', () => {
  const s = cleanSettings({ proChallenge: true, proName: '  Ace\u0007 Player Extra  ', proPeekScore: -1, proTrackScore: '10000', proLastHitScore: '2.6' });
  assert.equal(s.proChallenge, true);
  assert.equal(s.proName, 'Ace Player Extra');
  assert.equal(s.proPeekScore, 0);
  assert.equal(s.proTrackScore, 9999);
  assert.equal(s.proLastHitScore, 3);

  const invalid = cleanSettings({ proChallenge: 'true', proName: 'x'.repeat(24), proPeekScore: true, proTrackScore: 'bad', proLastHitScore: null });
  assert.equal(invalid.proChallenge, false);
  assert.equal(invalid.proName.length, 16);
  assert.equal(invalid.proPeekScore, 0);
  assert.equal(invalid.proTrackScore, 0);
  assert.equal(invalid.proLastHitScore, 0);
});

test('standard difficulty keeps the original board, others get their own', () => {
  assert.equal(boardKey('standard'), 'skyg:v1');
  assert.equal(boardKey('pro'), 'skyg:v1:pro');
  assert.equal(boardKey('pro', true), 'skyg-soak:v1');
});

test('casual is easier and pro harder than standard for the same bot', () => {
  const total = (d) => {
    let sum = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const rng = seeded(seed);
      const stages = STAGES.map((make) => {
        const s = make(rng, tuneFor(d)); const bot = createBot(rng, 0.85);
        while (s.t < STAGE_MS) { const a = bot.step(s, 16); s.update(16, a); if (a.click) s.click(a.x, a.y); }
        return s.stats();
      });
      sum += summarise(stages).total;
    }
    return sum;
  };
  const casual = total('casual'), standard = total('standard'), pro = total('pro');
  assert.ok(casual > standard && standard > pro, `${casual} > ${standard} > ${pro}`);
});

test('CSV export quotes awkward cells and has one row per score', () => {
  const csv = toCSV([{ name: 'A,"B', score: 9000, parts: [1, 2, 3], at: Date.UTC(2026, 11, 13) }], 'pro');
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], 'rank,tag,score,peek,track,last_hit,difficulty,time');
  assert.ok(lines[1].startsWith('1,"A,""B",9000,1,2,3,pro,'));
});

test('backup round-trips every board and rejects foreign or damaged files', () => {
  const st = memStorage();
  saveSettings(st, { eventName: 'Fan Fest', difficulty: 'casual', proChallenge: true, proName: 'Ace', proPeekScore: 1200, proTrackScore: 2300, proLastHitScore: 3400 });
  createStore(st, { key: boardKey('standard') }).add({ name: 'ACE', score: 9000 });
  createStore(st, { key: boardKey('casual') }).add({ name: 'KID', score: 4000 });
  const text = JSON.stringify(makeBackup(st));

  const fresh = memStorage();
  createStore(fresh, { key: boardKey('pro') }).add({ name: 'OLD', score: 1 });
  applyBackup(fresh, readBackup(text));
  assert.equal(createStore(fresh, { key: boardKey('standard') }).allTime()[0].name, 'ACE');
  assert.equal(createStore(fresh, { key: boardKey('casual') }).allTime()[0].name, 'KID');
  assert.equal(createStore(fresh, { key: boardKey('pro') }).allTime().length, 0, 'restore replaces boards');
  assert.equal(loadSettings(fresh).eventName, 'Fan Fest');
  assert.equal(loadSettings(fresh).proChallenge, true);
  assert.deepEqual([loadSettings(fresh).proPeekScore, loadSettings(fresh).proTrackScore, loadSettings(fresh).proLastHitScore], [1200, 2300, 3400]);

  assert.throws(() => readBackup('nope'), /not valid JSON/);
  assert.throws(() => readBackup('{"app":"other"}'), /not a Sky Gauntlet backup/);
  const bad = JSON.parse(text); bad.boards['skyg:v1'].all[0].score = 'lots';
  assert.throws(() => readBackup(JSON.stringify(bad)), /damaged/);
  const sneaky = JSON.parse(text); sneaky.boards['skyg-settings:v1'] = { days: {}, all: [] };
  assert.ok(!('skyg-settings:v1' in readBackup(JSON.stringify(sneaky)).boards), 'unknown keys are ignored');
});

test('gamepad stick has a dead zone and caps its speed', () => {
  assert.deepEqual(stickVelocity(0.1, -0.1, 16), { dx: 0, dy: 0 });
  const full = stickVelocity(1, 0, 1000);
  assert.ok(Math.abs(full.dx - 1500) < 1e-9 && full.dy === 0);
  const half = stickVelocity(0.6, 0, 1000);
  assert.ok(half.dx > 0 && half.dx < 750, 'squared curve gives fine aim at small tilts');
});

test('stored Pro challenge settings are revalidated when loaded', () => {
  const st = memStorage();
  st.setItem(SETTINGS_KEY, JSON.stringify({ proChallenge: 'yes', proName: 'x'.repeat(20), proPeekScore: -1, proTrackScore: 10000, proLastHitScore: 'bad' }));
  const settings = loadSettings(st);
  assert.equal(settings.proChallenge, false);
  assert.equal(settings.proName.length, 16);
  assert.deepEqual([settings.proPeekScore, settings.proTrackScore, settings.proLastHitScore], [0, 9999, 0]);
});
