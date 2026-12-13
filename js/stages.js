// The three 20-second stages. Each one has pure logic (update, click, stats)
// that the tests drive headless, and a draw(g) that paints it on the canvas.

import {
  STAGE_MS, clamp, lerp, peekPoints, PEEK_MISS, trackPoints, trackMultiplier,
  LAST_HIT_ZONE, lastHitGrade, lastHitPoints,
} from './score.js';
import { P, motion } from './a11y.js';

export const W = 1600;
export const H = 900;
export const ARENA = { x: 60, y: 150, w: W - 120, h: H - 210 };

const rnd = (rng, a, b) => a + (b - a) * rng();

// Difficulty multipliers. Standard is all 1s; see settings.js for the presets.
export const STANDARD_TUNE = { peekWindow: 1, trackSpeed: 1, drain: 1 };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function fxText(fx, x, y, text, color) { fx.push({ x, y, text, color, age: 0 }); }
export function updateFx(fx, dt) {
  for (const f of fx) { f.age += dt; f.y -= dt * 0.05; }
  while (fx.length && fx[0].age > 700) fx.shift();
  if (fx.length > 40) fx.splice(0, fx.length - 40);
}

// Particles are visual only, so they use Math.random and never touch scoring.
const MAX_PARTS = 240;
export function burst(parts, x, y, color, { n = 14, speed = 0.45, ring = true, size = 3 } = {}) {
  if (motion.reduced) { n = Math.ceil(n / 3); speed *= 0.5; ring = false; }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.9);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 320 + Math.random() * 280, color, size: size * (0.6 + Math.random() * 0.8) });
  }
  if (ring) parts.push({ ring: true, x, y, age: 0, life: 340, color, r0: 14 });
  if (parts.length > MAX_PARTS) parts.splice(0, parts.length - MAX_PARTS);
}
export function updateParts(parts, dt) {
  let i = 0;
  for (const p of parts) {
    p.age += dt;
    if (!p.ring) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.986; p.vy = p.vy * 0.986 + 0.0006 * dt; }
    if (p.age < p.life) parts[i++] = p;
  }
  parts.length = i;
}
export function drawParts(g, parts) {
  for (const p of parts) {
    const k = p.age / p.life;
    g.globalAlpha = 1 - k;
    if (p.ring) {
      g.strokeStyle = p.color; g.lineWidth = 4 * (1 - k) + 1;
      g.beginPath(); g.arc(p.x, p.y, p.r0 + 70 * Math.sqrt(k), 0, Math.PI * 2); g.stroke();
    } else {
      g.fillStyle = p.color; g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  g.globalAlpha = 1;
}

// ---------- Stage 1: PEEK — hit targets as they lean out from cover ----------
const COVERS = [
  { x: 230, y: 300, w: 150, h: 190 }, { x: 560, y: 460, w: 200, h: 140 },
  { x: 900, y: 250, w: 140, h: 220 }, { x: 1200, y: 420, w: 190, h: 170 },
  { x: 380, y: 640, w: 230, h: 110 }, { x: 1000, y: 640, w: 240, h: 110 },
];

export function createPeek(rng = Math.random, tune = STANDARD_TUNE) {
  const s = {
    kind: 'peek', title: 'PEEK', hint: 'Click targets the moment they lean out of cover',
    t: 0, score: 0, parts: [], target: null, nextAt: 700, hits: 0, misses: 0, escapes: 0, reactions: [], fx: [], covers: COVERS,
  };
  function spawn() {
    const c = COVERS[Math.floor(rng() * COVERS.length)];
    const side = Math.floor(rng() * 3); // 0 left, 1 right, 2 top
    const r = 34;
    let x, y;
    if (side === 0) { x = c.x - r * 0.55; y = c.y + rnd(rng, r, c.h - r); }
    else if (side === 1) { x = c.x + c.w + r * 0.55; y = c.y + rnd(rng, r, c.h - r); }
    else { x = c.x + rnd(rng, r, c.w - r); y = c.y - r * 0.55; }
    const windowMs = lerp(1150, 560, s.t / STAGE_MS) * tune.peekWindow;
    s.target = { x, y, r, born: s.t, windowMs, side };
  }
  s.update = (dt) => {
    s.t += dt;
    updateFx(s.fx, dt);
    updateParts(s.parts, dt);
    if (s.target && s.t - s.target.born > s.target.windowMs) {
      s.escapes++;
      fxText(s.fx, s.target.x, s.target.y, 'GONE', '#8a97b4');
      burst(s.parts, s.target.x, s.target.y, '#8a97b4', { n: 0 });
      s.target = null;
      s.nextAt = s.t + rnd(rng, 250, 550);
    }
    if (!s.target && s.t >= s.nextAt && s.t < STAGE_MS - 300) spawn();
  };
  s.click = (x, y) => {
    const tg = s.target;
    if (tg && dist(x, y, tg.x, tg.y) <= tg.r + 8) {
      const reaction = s.t - tg.born;
      const pts = peekPoints(reaction, tg.windowMs);
      s.score += pts; s.hits++; s.reactions.push(reaction);
      fxText(s.fx, tg.x, tg.y - 30, `+${pts}  ${Math.round(reaction)}ms`, P.good);
      burst(s.parts, tg.x, tg.y, pts >= 200 ? P.best : P.good, { n: 18, speed: 0.55 });
      s.target = null;
      s.nextAt = s.t + rnd(rng, 200, 480);
      return 'hit';
    }
    s.score = Math.max(0, s.score + PEEK_MISS); s.misses++;
    fxText(s.fx, x, y, `${PEEK_MISS}`, P.bad);
    burst(s.parts, x, y, P.bad, { n: 6, speed: 0.2, ring: false, size: 2 });
    return 'miss';
  };
  s.stats = () => ({
    score: s.score, hits: s.hits, misses: s.misses, escapes: s.escapes,
    avgReaction: s.reactions.length ? Math.round(s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length) : null,
  });
  s.draw = (g) => {
    const tg = s.target;
    if (tg) {
      const k = clamp((s.t - tg.born) / 90, 0, 1);
      const life = 1 - (s.t - tg.born) / tg.windowMs;
      drawDrone(g, tg.x, tg.y, tg.r * (0.4 + 0.6 * k), life);
    }
    for (const c of COVERS) drawCover(g, c);
  };
  return s;
}

// ---------- Stage 2: TRACK — keep your crosshair on a juking target ----------
export function createTrack(rng = Math.random, tune = STANDARD_TUNE) {
  const s = {
    kind: 'track', title: 'TRACK', hint: 'Keep your crosshair on the target. Stay on it to build a streak',
    t: 0, score: 0, parts: [], trail: [], sparkAt: 0, onMs: 0, streak: 0, bestStreak: 0, fx: [],
    pos: { x: W / 2, y: H / 2 + 60 }, vel: { x: 300, y: 0 }, nextJuke: 0, r: 48, on: false,
  };
  function juke() {
    const speed = lerp(240, 560, s.t / STAGE_MS) * tune.trackSpeed;
    const ang = rnd(rng, 0, Math.PI * 2);
    s.vel = { x: Math.cos(ang) * speed, y: Math.sin(ang) * speed * 0.7 };
    s.nextJuke = s.t + rnd(rng, lerp(1300, 500, s.t / STAGE_MS), lerp(1700, 900, s.t / STAGE_MS));
  }
  s.update = (dt, input) => {
    s.t += dt;
    updateFx(s.fx, dt);
    updateParts(s.parts, dt);
    if (s.t >= s.nextJuke) juke();
    const p = s.pos;
    p.x += s.vel.x * dt / 1000; p.y += s.vel.y * dt / 1000;
    const m = s.r + 20;
    if (p.x < ARENA.x + m || p.x > ARENA.x + ARENA.w - m) { s.vel.x *= -1; p.x = clamp(p.x, ARENA.x + m, ARENA.x + ARENA.w - m); }
    if (p.y < ARENA.y + m || p.y > ARENA.y + ARENA.h - m) { s.vel.y *= -1; p.y = clamp(p.y, ARENA.y + m, ARENA.y + ARENA.h - m); }
    s.r = lerp(48, 34, s.t / STAGE_MS);
    s.trail.push({ x: p.x, y: p.y }); if (s.trail.length > 16) s.trail.shift();
    s.on = !!input && dist(input.x, input.y, p.x, p.y) <= s.r;
    if (s.on) {
      s.streak += dt; s.onMs += dt;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      s.score += trackPoints(dt, s.streak);
      if (s.t >= s.sparkAt) { burst(s.parts, p.x, p.y, s.streak >= 3000 ? P.best : P.good, { n: 2, speed: 0.25, ring: false, size: 2.5 }); s.sparkAt = s.t + 60; }
    } else {
      if (s.streak > 1500) fxText(s.fx, p.x, p.y - s.r - 30, 'STREAK LOST', P.bad);
      s.streak = 0;
    }
  };
  s.click = () => null;
  s.stats = () => ({ score: s.score, accuracy: Math.round(100 * s.onMs / Math.max(1, s.t)), bestStreak: Math.round(s.bestStreak) });
  s.draw = (g) => {
    const { x, y } = s.pos;
    for (let i = 0; i < s.trail.length; i++) {
      const tp = s.trail[i], k = i / s.trail.length;
      g.globalAlpha = 0.25 * k; g.fillStyle = s.on ? P.good : '#3ab4f2';
      g.beginPath(); g.arc(tp.x, tp.y, s.r * (0.4 + 0.5 * k), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.save();
    g.translate(x, y); if (!motion.reduced) g.rotate(s.t / 600);
    // On target: thicker brackets as well as a colour change.
    g.strokeStyle = s.on ? P.good : '#3ab4f288'; g.lineWidth = s.on ? 7 : 3;
    for (let q = 0; q < 4; q++) { g.rotate(Math.PI / 2); g.beginPath(); g.arc(0, 0, s.r + 26, -0.35, 0.35); g.stroke(); }
    g.restore();
    g.save();
    g.strokeStyle = s.on ? P.good + '80' : 'rgba(58,180,242,0.25)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(x, y, s.r + 14, 0, Math.PI * 2); g.stroke();
    g.restore();
    drawDrone(g, x, y, s.r, 1, s.on);
    if (s.streak > 0) {
      g.fillStyle = P.good; g.font = '600 22px ui-monospace, Consolas, monospace'; g.textAlign = 'center';
      g.fillText(`x${trackMultiplier(s.streak).toFixed(2)}`, x, y - s.r - 24);
    }
  };
  return s;
}

// ---------- Stage 3: LAST HIT — strike as the health bar hits the red zone ----------
const LANES = [{ x: 380, y: 470 }, { x: 800, y: 420 }, { x: 1220, y: 470 }];

export function createLastHit(rng = Math.random, tune = STANDARD_TUNE) {
  const s = {
    kind: 'lasthit', title: 'LAST HIT', hint: 'Click each crystal when its health bar turns striped. Not before!',
    t: 0, score: 0, parts: [], perfect: 0, good: 0, early: 0, missed: 0, fx: [], zone: LAST_HIT_ZONE,
    units: LANES.map((l, i) => ({ ...l, hp: 0, alive: false, respawnAt: 300 + i * 450, rate: 0, nextChunk: 0, lockUntil: 0, flash: 0 })),
  };
  function spawn(u) {
    u.alive = true; u.hp = 1;
    u.rate = rnd(rng, lerp(0.22, 0.38, s.t / STAGE_MS), lerp(0.32, 0.55, s.t / STAGE_MS)) * tune.drain;
    u.nextChunk = s.t + rnd(rng, 300, 800); u.lockUntil = 0;
  }
  s.update = (dt) => {
    s.t += dt;
    updateFx(s.fx, dt);
    updateParts(s.parts, dt);
    for (const u of s.units) {
      u.flash = Math.max(0, u.flash - dt);
      if (!u.alive) { if (s.t >= u.respawnAt && s.t < STAGE_MS - 1200) spawn(u); continue; }
      u.hp -= u.rate * dt / 1000;
      // Chunks of damage keep it unpredictable, but never near the zone.
      if (s.t >= u.nextChunk && u.hp > s.zone + 0.18) { u.hp -= rnd(rng, 0.04, 0.1); u.nextChunk = s.t + rnd(rng, 300, 900); }
      if (u.hp <= 0) {
        u.alive = false; s.missed++; u.respawnAt = s.t + rnd(rng, 250, 650);
        fxText(s.fx, u.x, u.y - 70, 'MISSED', '#8a97b4');
        burst(s.parts, u.x, u.y, '#8a97b4', { n: 10, speed: 0.2, ring: false });
      }
    }
  };
  s.unitAt = (x, y) => s.units.find((u) => u.alive && Math.abs(x - u.x) <= 75 && y >= u.y - 110 && y <= u.y + 70);
  s.click = (x, y) => {
    const u = s.unitAt(x, y);
    if (!u) return null;
    if (s.t < u.lockUntil) return 'locked';
    const grade = lastHitGrade(u.hp, s.zone);
    const pts = lastHitPoints(grade);
    if (grade === 'early') {
      s.early++; s.score = Math.max(0, s.score + pts); u.lockUntil = s.t + 350; u.flash = 350;
      fxText(s.fx, u.x, u.y - 70, 'EARLY', P.bad);
      burst(s.parts, x, y, P.bad, { n: 5, speed: 0.2, ring: false, size: 2 });
      return 'early';
    }
    s[grade]++; s.score += pts; u.alive = false; u.respawnAt = s.t + rnd(rng, 250, 600);
    fxText(s.fx, u.x, u.y - 70, `${grade === 'perfect' ? 'PERFECT' : 'GOOD'} +${pts}`, grade === 'perfect' ? P.best : P.good);
    burst(s.parts, u.x, u.y - 10, grade === 'perfect' ? P.best : '#9fd8ff', { n: grade === 'perfect' ? 26 : 16, speed: 0.6, size: 4 });
    return grade;
  };
  s.stats = () => ({ score: s.score, perfect: s.perfect, good: s.good, early: s.early, missed: s.missed });
  s.draw = (g) => {
    for (const u of s.units) {
      if (!u.alive) continue;
      const inZone = u.hp <= s.zone;
      const bob = motion.reduced ? 0 : Math.sin((s.t + u.x) / 300) * 5;
      if (inZone) {
        g.save(); g.globalAlpha = motion.reduced ? 0.45 : 0.35 + 0.25 * Math.sin(s.t / 60);
        g.fillStyle = P.bad; g.beginPath(); g.arc(u.x, u.y - 8 + bob, 82, 0, Math.PI * 2); g.fill(); g.restore();
      }
      drawCrystal(g, u.x, u.y + bob, u.flash > 0, inZone);
      const bw = 180, bh = 20, bx = u.x - bw / 2, by = u.y - 110;
      g.fillStyle = '#1b2540'; g.fillRect(bx, by, bw, bh);
      g.fillStyle = P.bad + '59'; g.fillRect(bx, by, bw * s.zone, bh);
      g.fillStyle = inZone ? P.bad : '#3ab4f2'; g.fillRect(bx, by, bw * clamp(u.hp, 0, 1), bh);
      if (inZone) stripes(g, bx, by, bw * clamp(u.hp, 0, 1), bh); // a shape cue, not just colour
      g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.strokeRect(bx, by, bw, bh);
      g.strokeStyle = P.bad; g.lineWidth = 2;
      g.beginPath(); g.moveTo(bx + bw * s.zone, by - 4); g.lineTo(bx + bw * s.zone, by + bh + 4); g.stroke();
    }
  };
  return s;
}

export const STAGES = [createPeek, createTrack, createLastHit];

// ---------- Shared drawing ----------
export function drawDrone(g, x, y, r, life = 1, lit = false) {
  g.save();
  g.translate(x, y);
  g.fillStyle = lit ? P.goodDark : '#13304d';
  g.strokeStyle = lit ? P.good : '#3ab4f2';
  g.lineWidth = 4;
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.arc(0, 0, r * 0.55, 0, Math.PI * 2); g.stroke();
  g.fillStyle = lit ? P.good : '#ffffff';
  g.beginPath(); g.arc(0, 0, r * 0.18, 0, Math.PI * 2); g.fill();
  if (life < 1) {
    g.strokeStyle = P.best; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(life, 0, 1)); g.stroke();
  }
  g.restore();
}

function drawCover(g, c) {
  g.save();
  const grad = g.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
  grad.addColorStop(0, '#22304f'); grad.addColorStop(1, '#151e35');
  g.fillStyle = grad;
  roundRect(g, c.x, c.y, c.w, c.h, 10); g.fill();
  g.strokeStyle = '#33456e'; g.lineWidth = 2; g.stroke();
  g.restore();
}

function drawCrystal(g, x, y, flash, hot = false) {
  g.save();
  g.translate(x, y);
  g.fillStyle = flash ? P.badDark : '#1d2f52';
  g.strokeStyle = flash || hot ? P.bad : '#9fd8ff';
  g.lineWidth = hot ? 5 : 3;
  g.beginPath();
  g.moveTo(0, -70); g.lineTo(42, -20); g.lineTo(28, 50); g.lineTo(-28, 50); g.lineTo(-42, -20); g.closePath();
  g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -70); g.lineTo(0, 50); g.moveTo(-42, -20); g.lineTo(42, -20);
  g.strokeStyle = flash ? P.bad + '66' : '#9fd8ff55'; g.stroke();
  g.restore();
}

function stripes(g, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.strokeStyle = '#061223'; g.lineWidth = 4;
  for (let i = -h; i < w; i += 12) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); g.stroke(); }
  g.restore();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
