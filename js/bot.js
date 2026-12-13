// A simple AI player. It plays the demo behind the attract screen and drives
// the soak test that proves the game survives hundreds of rounds in a row.
// It is deliberately imperfect so the demo looks human.

import { W, H } from './stages.js';

export function createBot(rng = Math.random, skill = 0.85) {
  const rnd = (a, b) => a + (b - a) * rng();
  const b = { x: W / 2, y: H / 2, plan: null, thresholds: new WeakMap(), lastClickAt: -1e9 };

  b.reset = () => { b.plan = null; b.thresholds = new WeakMap(); };

  // Returns { x, y, click } for this frame of stage s.
  b.step = (s, dt) => {
    let tx = b.x, ty = b.y, rate = 0.01, click = false;
    if (s.kind === 'peek') {
      const tg = s.target;
      if (tg) {
        if (!b.plan || b.plan.tg !== tg) {
          b.plan = { tg, at: tg.born + rnd(190, 430) / skill, ox: rnd(-14, 14), oy: rnd(-14, 14), done: false, whiff: rng() > 0.93 + skill * 0.05 };
        }
        tx = tg.x + b.plan.ox; ty = tg.y + b.plan.oy; rate = 0.02;
        if (!b.plan.done && s.t >= b.plan.at) {
          b.plan.done = true; click = true;
          if (b.plan.whiff) { b.x += rnd(-120, 120); b.y += rnd(-120, 120); }
        }
      }
    } else if (s.kind === 'track') {
      tx = s.pos.x; ty = s.pos.y; rate = 0.004 + 0.008 * skill;
    } else if (s.kind === 'lasthit') {
      /** @type {Array<{ x: number, y: number, hp: number, alive: boolean }>} */
      const alive = s.units.filter((u) => u.alive).sort((a, c) => a.hp - c.hp);
      const u = alive[0];
      if (u) {
        if (!b.thresholds.has(u) || b.thresholds.get(u).hp0 < u.hp) {
          // A fresh life of this unit: pick when to strike (sometimes too early).
          const early = rng() > 0.85 + skill * 0.1;
          b.thresholds.set(u, { hp0: u.hp, at: early ? s.zone + rnd(0.03, 0.12) : s.zone * rnd(0.2, 0.95) });
        }
        b.thresholds.get(u).hp0 = u.hp;
        tx = u.x + rnd(-6, 6); ty = u.y - 20; rate = 0.015;
        const near = Math.hypot(b.x - tx, b.y - ty) < 50;
        if (near && u.hp <= b.thresholds.get(u).at && s.t - b.lastClickAt > 150) {
          click = true; b.lastClickAt = s.t;
          b.thresholds.get(u).at = s.zone * rnd(0.2, 0.9); // after an early click, wait properly
        }
      }
    }
    const k = 1 - Math.exp(-rate * dt);
    b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
    return { x: b.x, y: b.y, click };
  };
  return b;
}
