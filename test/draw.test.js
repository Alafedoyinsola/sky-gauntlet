// Drawing and controller code, checked against a fake canvas and a fake
// Gamepad API. Canvas silently ignores bad numbers (a NaN arc just draws
// nothing), so these tests fail loudly where the browser would not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, createTrack, createLastHit, drawParts, burst } from '../js/stages.js';
import { createBot } from '../js/bot.js';
import { STAGE_MS } from '../js/score.js';
import { drawCard } from '../js/card.js';
import { encodeQR, drawQR } from '../js/qr.js';
import { applyA11y, PALETTES } from '../js/a11y.js';
import { createGamepads, PAD } from '../js/gamepad.js';

// A 2D context that records every call and style, and rejects non-finite numbers.
function fakeCanvas() {
  const calls = [], styles = [];
  const gradient = { addColorStop() {} };
  const handler = {
    get(target, prop) {
      if (prop in target) return target[prop];
      return (...args) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${String(prop)}(${args.join(', ')}): non-finite argument`);
        calls.push(String(prop));
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return gradient;
        if (prop === 'measureText') return { width: String(args[0]).length * 10 };
        return undefined;
      };
    },
    set(target, prop, value) {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${String(prop)} = ${value}`);
      if (typeof value === 'string') styles.push(value);
      target[prop] = value;
      return true;
    },
  };
  return { g: new Proxy({}, handler), calls, styles, count: (name) => calls.filter((c) => c === name).length };
}

function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// Plays a stage with the bot and draws every frame, as the game loop does.
function playAndDraw(make, rng, canvas) {
  const s = make(rng);
  const bot = createBot(rng, 0.85);
  while (s.t < STAGE_MS) {
    const a = bot.step(s, 16);
    s.update(16, a);
    if (a.click) s.click(a.x, a.y);
    s.draw(canvas.g);
    drawParts(canvas.g, s.parts ?? []);
  }
  return s;
}

test('every stage draws every frame of full runs with valid numbers', () => {
  const rng = seeded(11);
  for (let run = 0; run < 5; run++) {
    for (const make of STAGES) {
      const c = fakeCanvas();
      playAndDraw(make, rng, c);
      assert.ok(c.calls.length > 1000, `${make.name} drew (${c.calls.length} calls)`);
    }
  }
});

test('particles fade out and draw rings and sparks', () => {
  const c = fakeCanvas(), parts = [];
  burst(parts, 800, 450, '#fff');
  for (const p of parts) p.age = p.life / 2;
  drawParts(c.g, parts);
  assert.ok(c.count('arc') >= 1 && c.count('fillRect') >= 1);
});

test('colour-blind mode and reduced motion reach the drawing code', () => {
  const frames = (make, opts) => {
    applyA11y(opts);
    const c = fakeCanvas();
    const s = playAndDraw(make, seeded(5), c);
    return { c, s };
  };
  try {
    // Last Hit: the strike zone always gets stripes (a clip region), and its red follows the palette.
    const std = frames(createLastHit, { colorSafe: false, reduced: false }).c;
    const safe = frames(createLastHit, { colorSafe: true, reduced: false }).c;
    assert.ok(std.count('clip') > 0, 'stripes drawn in the strike zone');
    assert.ok(std.styles.includes(PALETTES.STANDARD.bad) && !std.styles.includes(PALETTES.SAFE.bad));
    assert.ok(safe.styles.includes(PALETTES.SAFE.bad) && !safe.styles.includes(PALETTES.STANDARD.bad));

    // Track: the brackets spin only with full motion (one extra rotate per frame).
    const full = frames(createTrack, { colorSafe: false, reduced: false }).c;
    const still = frames(createTrack, { colorSafe: false, reduced: true }).c;
    assert.ok(full.count('rotate') > still.count('rotate'), `${full.count('rotate')} vs ${still.count('rotate')}`);
  } finally {
    applyA11y({ colorSafe: false, reduced: false });
  }
});

test('scorecards draw with and without today\'s field to compare against', () => {
  const card = { tag: 'ACE', total: 9123, parts: [3200, 3100, 2823], reactionMs: 312, trackPct: 74, perfect: 6, difficulty: 'pro', date: '2026-12-13', eventName: 'Sky Arena' };
  const withField = fakeCanvas();
  drawCard(withField.g, { ...card, pct: [82, 40, 91] });
  assert.ok(withField.calls.includes('fillText'));
  const early = fakeCanvas();
  drawCard(early.g, { ...card, pct: [null, null, null], trackPct: null, eventName: '', difficulty: 'standard' });
  assert.ok(early.calls.includes('fillText'));
});

test('QR codes draw one square per dark module inside a quiet zone', () => {
  const m = encodeQR('https://alafedoyinsola.github.io/sky-gauntlet/card.html#x');
  const dark = m.flat().filter(Boolean).length;
  const c = fakeCanvas();
  drawQR(c.g, m, 0, 0, 300);
  assert.equal(c.count('fillRect'), dark + 1); // + the light background
});

test('controllers: presses fire once, two pads add up, unplugging stops input', () => {
  const pad = (buttons = [], axes = [0, 0]) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })) });
  let pads = [];
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
  try {
    const gp = createGamepads();
    assert.equal(gp.poll(16), null);
    assert.equal(gp.connected, false);

    pads = [pad([PAD.A], [1, 0]), null];
    const first = gp.poll(16);
    assert.ok(gp.connected && first.down.has(PAD.A) && first.dx > 0);
    assert.equal(gp.poll(16).down.size, 0, 'a held button does not repeat');

    pads = [pad([], [1, 0]), pad([PAD.START], [1, 0])];
    const both = gp.poll(16);
    assert.ok(both.down.has(PAD.START) && !both.down.has(PAD.A));
    assert.ok(Math.abs(both.dx - 2 * first.dx) < 1e-9, 'two sticks add up');

    pads[1].buttons[PAD.RT] = { pressed: false, value: 0.8 }; // analogue trigger past halfway
    assert.ok(gp.poll(16).down.has(PAD.RT));

    pads = [];
    assert.equal(gp.poll(16), null);
    pads = [pad([PAD.A])];
    assert.ok(gp.poll(16).down.has(PAD.A), 'after a replug, a held button counts as new');
  } finally {
    if (real) Object.defineProperty(globalThis, 'navigator', real); else delete globalThis.navigator;
  }
});
