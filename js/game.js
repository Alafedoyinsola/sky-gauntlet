// Sky Gauntlet: the booth game. One run is three 20-second stages
// (Peek, Track, Last Hit), then a score screen and a 3-letter tag.

import { W, H, ARENA, STAGES, roundRect, drawParts } from './stages.js';
import { STAGE_MS, cleanTag, summarise, clamp, tierFor, skillProfile, compareChallenge } from './score.js';
import { cardLink, PUBLIC_BASE } from './card.js';
import { encodeQR, drawQR } from './qr.js';
import { createStore } from './store.js';
import { loadSettings, saveSettings, boardKey, tuneFor, DIFFICULTY, BUS } from './settings.js';
import { createOperatorPanel } from './operator.js';
import { createGamepads, PAD } from './gamepad.js';
import { P, motion, applyA11y, wantsReducedMotion } from './a11y.js';
import { createBot } from './bot.js';
import { unlockAudio, sfx, setMuted, isMuted } from './audio.js';
import { resultsLayout } from './results-layout.js';

const params = new URLSearchParams(location.search);
const SOAK = params.has('soak');
const SPEED = SOAK ? clamp(Number(params.get('speed')) || 1, 1, 20) : 1;
const COUNTDOWN_MS = 2600;
const SAVED_MS = 7000;
const SAVED_CARD_MS = 20000; // longer, so there is time to scan the code

// Colours. good/bad/best (mint/red/gold) follow the colour-blind setting; see a11y.js.
const C = { bg: '#0b1222', panel: '#111b31', line: '#22304f', sky: '#3ab4f2', mint: '#7cf2c4', gold: '#ffd166', red: '#ff6b7a', text: '#e8f1ff', dim: '#8a97b4' };
let settings = loadSettings(localStorage);
let store, tune;
function applySettings(s) {
  settings = s;
  store = createStore(localStorage, { key: boardKey(settings.difficulty, SOAK) });
  tune = tuneFor(settings.difficulty);
  setMuted(!settings.sound);
  applyA11y({ colorSafe: settings.colorSafe, reduced: wantsReducedMotion(settings.motion, prefersReduced.matches) });
  C.mint = P.good; C.red = P.bad; C.gold = P.best;
}
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)');
prefersReduced.addEventListener?.('change', () => applySettings(settings));
applySettings(settings);
const idlePlayMs = () => settings.idlePlaySec * 1000;
const idleResultsMs = () => settings.idleResultsSec * 1000;
let bc = null;
try { bc = new BroadcastChannel(BUS); } catch { /* old browser: the board falls back to the storage event */ }
const makeStage = (i) => STAGES[i](Math.random, tune);
// Screen readers hear what changes on the canvas.
const announcer = document.getElementById('announce');
const announce = (msg) => { if (announcer && !SOAK) announcer.textContent = msg; };

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
let scale = 1;

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = 'ui-monospace, Consolas, "Cascadia Mono", monospace';

// ---------------- state ----------------
const input = { x: W / 2, y: H / 2 };
let lastInput = performance.now();
let buttons = [];
let state = null;
// Phones and tablets: touch wording, and a "turn sideways" pause while held upright.
const coarse = matchMedia('(pointer: coarse)');
const portraitBlock = matchMedia('(orientation: portrait) and (pointer: coarse)');
const TAP = () => (coarse.matches ? 'TAP' : 'CLICK');
let touchedAt = 0; // last touch, so the crosshair hides on menus for finger play
let shake = 0;
let flash = null; // muzzle flash at the last real click
const DUST = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.8, v: 0.004 + Math.random() * 0.012 }));
let demo = null; // attract-screen bot run
const soakStats = { rounds: 0, startedAt: Date.now(), frames: 0, fps: 0, fpsAt: performance.now(), worstFrame: 0 };
const bootAt = performance.now();
const INFO = STAGES.map((f) => { const s = f(); return { title: s.title, hint: s.hint }; });

function toAttract() {
  state = { name: 'attract', t: 0 };
  demo = { bot: createBot(Math.random, 0.8), stageIndex: 0, stage: makeStage(0) };
}
function startRun() {
  state = { name: 'countdown', t: 0, index: 0, results: [], bot: SOAK ? createBot(Math.random, 0.85) : null, ticked: 0 };
  sfx.ui();
}
function startStage() {
  state.name = 'play';
  state.stage = makeStage(state.index);
  announce(`Stage ${state.index + 1} of 3: ${INFO[state.index].title}. ${INFO[state.index].hint.replace(/[.!]+$/, '')}.`);
  state.bot && state.bot.reset();
  sfx.go();
}
function finishStage() {
  state.results.push(state.stage.stats());
  if (state.index < STAGES.length - 1) {
    state.index++; state.name = 'countdown'; state.t = 0; state.ticked = 0;
  } else {
    const sum = summarise(state.results);
    const challenge = settings.proChallenge ? {
      name: settings.proName || 'Featured player',
      parts: [settings.proPeekScore, settings.proTrackScore, settings.proLastHitScore],
    } : null;
    if (challenge) {
      challenge.total = challenge.parts.reduce((a, score) => a + score, 0);
      challenge.outcomes = compareChallenge(sum.parts, sum.total, challenge.parts);
    }
    state = { name: 'results', t: 0, results: state.results, sum, challenge, tag: ['A', 'A', 'A'], cursor: 0, rankIfSaved: store.wouldRank(sum.total), profile: skillProfile(sum.parts, store.today(1000)) };
    sfx.end();
    const challengeText = challenge ? ` Pro challenge against ${challenge.name}: ${challenge.outcomes.map((outcome) => outcome === 'won' ? 'won' : outcome === 'tie' ? 'lost on a tie' : 'lost').join(', ')}.` : '';
    announce(`Run complete. ${sum.total} points, ${tierFor(sum.total).name}. Today you would place number ${state.rankIfSaved}.${challengeText} Enter a three-letter tag and save.`);
  }
}
function saveTag() {
  const name = cleanTag(state.tag.join(''));
  const res = store.add({ name, score: state.sum.total, parts: state.sum.parts });
  bc && bc.postMessage({ type: 'score', key: store.key, id: res.entry.id });
  const r = state.results;
  const card = { tag: name, total: state.sum.total, parts: state.sum.parts, reactionMs: r[0].avgReaction, trackPct: r[1].accuracy, perfect: r[2].perfect, pct: state.profile, difficulty: settings.difficulty, at: Date.now(), eventName: settings.eventName };
  const link = cardLink(cardBase(), card);
  let qr = null;
  if (settings.cardQR && !SOAK) { try { qr = encodeQR(link); } catch { /* too long: show the button only */ } }
  state = { name: 'saved', t: 0, res, sum: state.sum, top: store.today(8), link, qr };
  announce(`Saved as ${name}. Number ${res.dailyRank} today.${qr ? ' Scan the code on screen for your scorecard.' : ''}`);
  sfx.perfect();
}

// ---------------- input ----------------
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointermove', (e) => {
  if (SOAK) return;
  const p = toLogical(e); input.x = p.x; input.y = p.y; lastInput = performance.now();
});
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  if (SOAK) return;
  const p = toLogical(e); input.x = p.x; input.y = p.y; lastInput = performance.now();
  if (e.pointerType === 'touch') { touchedAt = lastInput; if (state.name === 'attract') goLandscape(); }
  press(p.x, p.y);
});
// On phones the first tap goes fullscreen and asks to stay sideways (Android Chrome
// supports both; iPhone Safari ignores them, and the rotate prompt covers it).
function goLandscape() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => { /* not allowed here: the game still works in the browser window */ });
}
function press(x, y) {
  for (const b of buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { sfx.ui(); b.on(); return; }
  }
  if (state.name === 'attract') { startRun(); return; }
  if (state.name === 'saved' && state.t > 1200) { startRun(); return; }
  if (state.name === 'play') {
    const r = state.stage.click(x, y);
    flash = { x, y, at: performance.now() };
    if (!motion.reduced) shake = Math.max(shake, { hit: 5, perfect: 7, good: 3, early: 2, miss: 1.5 }[r] || 0);
    const map = { hit: 'hit', miss: 'miss', perfect: 'perfect', good: 'good', early: 'early' };
    if (map[r]) sfx[map[r]]();
  }
}
addEventListener('keydown', (e) => {
  lastInput = performance.now();
  if (operator.isOpen) return;
  if (e.ctrlKey && e.shiftKey && (e.key === 'O' || e.key === 'o')) { e.preventDefault(); operator.open(); return; }
  if (e.key === 'Escape') { toAttract(); return; }
  if (e.key === 'm' || e.key === 'M') { if (state.name !== 'results') { toggleMute(); return; } }
  if ((e.key === 'f' || e.key === 'F') && state.name !== 'results') { toggleFullscreen(); return; }
  if (state.name === 'results') {
    if (/^[a-z0-9]$/i.test(e.key)) { state.tag[state.cursor] = e.key.toUpperCase(); state.cursor = Math.min(2, state.cursor + 1); sfx.ui(); }
    else if (e.key === 'Backspace') { state.cursor = Math.max(0, state.cursor - (state.tag[state.cursor] === 'A' ? 1 : 0)); state.tag[state.cursor] = 'A'; }
    else if (e.key === 'Enter') saveTag();
  } else if ((e.key === ' ' || e.key === 'Enter') && (state.name === 'attract' || (state.name === 'saved' && state.t > 1200))) startRun();
});
for (const ev of ['contextmenu', 'selectstart', 'dragstart']) addEventListener(ev, (e) => e.preventDefault());
// Card links point at the operator's chosen site, else this site when it is public, else the public one.
function cardBase() {
  if (settings.cardBase) return settings.cardBase;
  return location.protocol === 'https:' ? location.href.split(/[?#]/)[0] : PUBLIC_BASE;
}
// Player-facing accessibility toggles, top right of the title screen. They stick
// until changed, so the next player keeps a setting that suits everyone anyway.
function a11yButtons() {
  const big = coarse.matches, w = big ? 400 : 330, h = big ? 64 : 50, size = big ? 24 : 19, x = W - w - 40;
  button('cb', x, 24, w, h, `Colour-blind mode: ${settings.colorSafe ? 'On' : 'Off'}`, () => setA11y({ colorSafe: !settings.colorSafe }), { size });
  button('rm', x, 24 + h + 12, w, h, `Reduce motion: ${motion.reduced ? 'On' : 'Off'}`, () => setA11y({ motion: motion.reduced ? 'full' : 'reduced' }), { size });
}
function setA11y(change) {
  applySettings(saveSettings(localStorage, { ...settings, ...change }));
  announce(`Colour-blind mode ${settings.colorSafe ? 'on' : 'off'}. Reduce motion ${motion.reduced ? 'on' : 'off'}.`);
}
function toggleMute() {
  settings = saveSettings(localStorage, { ...settings, sound: !settings.sound });
  setMuted(!settings.sound);
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {});
}
const operator = createOperatorPanel({
  storage: localStorage,
  getSettings: () => settings,
  getStore: () => store,
  onApply: (s) => { applySettings(s); toAttract(); bc && bc.postMessage({ type: 'settings' }); },
  onOpen: () => { toAttract(); canvas.style.cursor = 'default'; },
  onClose: () => { canvas.style.cursor = ''; lastInput = performance.now(); },
});

// ---------------- gamepad ----------------
const pads = createGamepads();
function padInput(dt) {
  const p = pads.poll(dt);
  if (!p || operator.isOpen) return;
  if (p.dx || p.dy) {
    input.x = clamp(input.x + p.dx, 0, W); input.y = clamp(input.y + p.dy, 0, H);
    lastInput = performance.now();
  }
  if (!p.down.size) return;
  lastInput = performance.now();
  unlockAudio();
  const has = (b) => p.down.has(b);
  if (state.name === 'results') {
    if (has(PAD.UP)) { cycle(state.cursor, -1); sfx.ui(); }
    if (has(PAD.DOWN)) { cycle(state.cursor, 1); sfx.ui(); }
    if (has(PAD.LEFT)) state.cursor = Math.max(0, state.cursor - 1);
    if (has(PAD.RIGHT)) state.cursor = Math.min(2, state.cursor + 1);
    if (has(PAD.START)) { saveTag(); return; }
    if (has(PAD.B)) { toAttract(); return; }
  } else if (has(PAD.START) && (state.name === 'attract' || (state.name === 'saved' && state.t > 1200))) { startRun(); return; }
  if (has(PAD.A) || has(PAD.RT)) press(input.x, input.y);
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function cycle(i, d) {
  const k = GLYPHS.indexOf(state.tag[i]);
  state.tag[i] = GLYPHS[(k + d + GLYPHS.length) % GLYPHS.length];
  state.cursor = i;
}

// ---------------- update ----------------
function update(dt) {
  if (!SOAK) padInput(dt);
  state.t += dt;
  shake = Math.max(0, shake - dt * 0.03);
  const idle = performance.now() - lastInput;
  if (state.name === 'attract') {
    const d = demo;
    const act = d.bot.step(d.stage, dt);
    d.stage.update(dt, act);
    if (act.click) d.stage.click(act.x, act.y);
    if (d.stage.t >= STAGE_MS) { d.stageIndex = (d.stageIndex + 1) % STAGES.length; d.stage = makeStage(d.stageIndex); d.bot.reset(); }
    if (SOAK && state.t > 400) startRun();
  } else if (state.name === 'countdown') {
    const n = Math.ceil((COUNTDOWN_MS - state.t) / 800);
    if (n !== state.ticked && n > 0 && n <= 3) { state.ticked = n; sfx.tick(); }
    if (state.t >= COUNTDOWN_MS) startStage();
    if (!SOAK && idle > idlePlayMs() + COUNTDOWN_MS) toAttract();
  } else if (state.name === 'play') {
    const s = state.stage;
    let pointer = input;
    if (state.bot) {
      const act = state.bot.step(s, dt);
      input.x = act.x; input.y = act.y; pointer = input;
      if (act.click) { s.update(dt, pointer); s.click(act.x, act.y); pointer = null; }
    }
    if (pointer) s.update(dt, pointer);
    if (s.kind === 'peek' && s.escapes !== state.escapes) { state.escapes = s.escapes; if (s.escapes) sfx.gone(); }
    if (s.t >= STAGE_MS) finishStage();
    else if (!SOAK && idle > idlePlayMs()) toAttract(); // the player walked away
  } else if (state.name === 'results') {
    if (SOAK && state.t > 500) { state.tag = ['B', 'O', 'T']; saveTag(); }
    else if (!SOAK && idle > idleResultsMs()) toAttract();
  } else if (state.name === 'saved') {
    if (SOAK && state.t > 600) { soakStats.rounds++; toAttract(); }
    else if (state.t > (state.qr ? SAVED_CARD_MS : SAVED_MS)) toAttract();
  }
}

// ---------------- drawing ----------------
function text(str, x, y, { size = 28, weight = 600, color = C.text, align = 'left', font = FONT, base = 'alphabetic', maxWidth } = {}) {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = base;
  if (maxWidth == null) g.fillText(str, x, y); else g.fillText(str, x, y, maxWidth);
}
function button(id, x, y, w, h, label, on, { primary = false, size = 26 } = {}) {
  const hover = input.x >= x && input.x <= x + w && input.y >= y && input.y <= y + h;
  roundRect(g, x, y, w, h, 12);
  g.fillStyle = primary ? (hover ? '#5cc6ff' : C.sky) : (hover ? '#1d2b4b' : C.panel);
  g.fill();
  g.strokeStyle = primary ? C.sky : C.line; g.lineWidth = 2; g.stroke();
  text(label, x + w / 2, y + h / 2 + 1, { size, weight: 700, color: primary ? '#061223' : C.text, align: 'center', base: 'middle' });
  buttons.push({ id, x, y, w, h, on });
}
function background() {
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffffff08'; g.lineWidth = 1;
  for (let x = 0; x <= W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
}
function arena() {
  roundRect(g, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 18);
  g.fillStyle = '#0e1730'; g.fill();
  g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
  const now = motion.reduced ? 0 : performance.now() / 1000;
  g.fillStyle = '#9fd8ff';
  for (const d of DUST) {
    const x = ARENA.x + ((d.x + now * d.v) % 1) * ARENA.w;
    const y = ARENA.y + ((d.y + Math.sin(now * 0.3 + d.x * 9) * 0.01 + 1) % 1) * ARENA.h;
    g.globalAlpha = 0.08 + 0.1 * d.s / 2.3; g.fillRect(x, y, d.s, d.s);
  }
  g.globalAlpha = 1;
  g.strokeStyle = C.sky; g.lineWidth = 3;
  const L = 34, { x: ax, y: ay, w: aw, h: ah } = ARENA;
  for (const [cx, cy, sx, sy] of [[ax, ay, 1, 1], [ax + aw, ay, -1, 1], [ax, ay + ah, 1, -1], [ax + aw, ay + ah, -1, -1]]) {
    g.beginPath(); g.moveTo(cx + sx * 8, cy + sy * (8 + L)); g.lineTo(cx + sx * 8, cy + sy * 8); g.lineTo(cx + sx * (8 + L), cy + sy * 8); g.stroke();
  }
}
function fx(list) {
  for (const f of list) {
    g.globalAlpha = 1 - f.age / 700;
    text(f.text, f.x, f.y, { size: 26, weight: 800, color: f.color, align: 'center', font: MONO });
  }
  g.globalAlpha = 1;
}
function crosshair(x, y, color = C.text) {
  g.strokeStyle = '#000000aa'; g.lineWidth = 5; cross(x, y, color);
  g.strokeStyle = color; g.lineWidth = 2; cross(x, y, color);
}
function cross(x, y, color) {
  g.beginPath();
  g.moveTo(x - 16, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 16, y);
  g.moveTo(x, y - 16); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 16);
  g.stroke();
  g.fillStyle = color; g.fillRect(x - 1.5, y - 1.5, 3, 3);
}
function hud(index, stage, runningScore) {
  const names = STAGES.map((f, i) => ['PEEK', 'TRACK', 'LAST HIT'][i]);
  let x = 60;
  for (let i = 0; i < names.length; i++) {
    const active = i === index, done = i < index;
    const w = 170;
    roundRect(g, x, 40, w, 46, 23);
    g.fillStyle = active ? C.sky : done ? '#1d3a3a' : C.panel; g.fill();
    g.strokeStyle = active ? C.sky : C.line; g.lineWidth = 2; g.stroke();
    text(`${i + 1} ${names[i]}`, x + w / 2, 70, { size: 20, weight: 800, color: active ? '#061223' : done ? C.mint : C.dim, align: 'center' });
    x += w + 14;
  }
  text(`${Math.round(runningScore)}`, W - 60, 82, { size: 56, weight: 800, color: C.text, align: 'right', font: MONO });
  text('SCORE', W - 60, 32, { size: 16, weight: 700, color: C.dim, align: 'right' });
  if (stage) {
    const left = clamp(1 - stage.t / STAGE_MS, 0, 1);
    g.fillStyle = C.panel; g.fillRect(60, 104, W - 120, 10);
    g.fillStyle = left < 0.2 ? C.red : C.sky; g.fillRect(60, 104, (W - 120) * left, 10);
    text(`${Math.ceil(left * STAGE_MS / 1000)}s`, W / 2, 140, { size: 22, weight: 700, color: C.dim, align: 'center', font: MONO });
  }
}
const runScore = () => state.results.reduce((a, r) => a + r.score, 0) + (state.stage && state.name === 'play' ? state.stage.score : 0);

function draw() {
  buttons = [];
  g.setTransform(scale, 0, 0, scale, 0, 0);
  background();

  if (state.name === 'attract') {
    arena();
    demo.stage.draw(g); drawParts(g, demo.stage.parts); fx(demo.stage.fx); crosshair(demo.bot.x, demo.bot.y, C.mint);
    g.fillStyle = '#0b1222b8'; g.fillRect(0, 0, W, H);
    a11yButtons();
    if (settings.eventName) text(`LIVE AT ${settings.eventName.toUpperCase()}`, W / 2, 150, { size: 30, weight: 800, color: C.mint, align: 'center' });
    text('SKY GAUNTLET', W / 2, 250, { size: 110, weight: 900, color: C.text, align: 'center' });
    text('PEEK  ·  TRACK  ·  LAST HIT', W / 2, 315, { size: 34, weight: 700, color: C.sky, align: 'center' });
    text('Three reflex tests. 60 seconds. One score.', W / 2, 368, { size: 26, weight: 500, color: C.dim, align: 'center' });
    if (settings.proChallenge) {
      const name = settings.proName || 'Featured player';
      const total = settings.proPeekScore + settings.proTrackScore + settings.proLastHitScore;
      text(`Beat ${name}: ${total} pts`, W / 2, 416, { size: 28, weight: 800, color: P.best, align: 'center' });
    }
    g.globalAlpha = motion.reduced ? 1 : 0.6 + 0.4 * Math.sin(state.t / 260); // pulse
    text(pads.connected ? `PRESS START OR ${TAP()} TO PLAY` : `${TAP()} ANYWHERE TO PLAY`, W / 2, 470, { size: 48, weight: 900, color: C.gold, align: 'center' });
    g.globalAlpha = 1;
    leaderboardPanel(W / 2 - 300, 530, 600, store.today(5), "TODAY'S TOP 5");
    if (document.fullscreenEnabled) {
      if (coarse.matches) button('fs', W - 290, H - 96, 250, 72, 'Fullscreen', toggleFullscreen, { size: 28 });
      else button('fs', W - 230, H - 70, 190, 46, 'Fullscreen (F)', toggleFullscreen, { size: 18 });
    }
    if (!coarse.matches) button('board', 40, H - 70, 290, 46, 'Open booth leaderboard', () => window.open('board.html' + (SOAK ? '?soak=1' : ''), 'skyg-board'), { size: 18 });
    const modeLabel = settings.difficulty === 'standard' ? '' : `${DIFFICULTY[settings.difficulty].label} mode  ·  `;
    text(`${modeLabel}${isMuted() ? 'Sound off' : 'Sound on'}${coarse.matches ? '' : ' (M)'}${pads.connected ? '  ·  Controller connected' : ''}`, W / 2, H - 38, { size: coarse.matches ? 26 : 18, color: C.dim, align: 'center' });
  } else if (state.name === 'countdown') {
    hud(state.index, null, runScore());
    arena();
    const stage = INFO[state.index];
    if (state.index > 0) {
      const prev = state.results[state.index - 1];
      text(`${INFO[state.index - 1].title} CLEAR  +${Math.round(prev.score)}`, W / 2, 230, { size: 34, weight: 800, color: C.mint, align: 'center', font: MONO });
    }
    text(`STAGE ${state.index + 1} OF 3`, W / 2, 330, { size: 30, weight: 700, color: C.sky, align: 'center' });
    text(stage.title, W / 2, 440, { size: 120, weight: 900, color: C.text, align: 'center' });
    text(stage.hint, W / 2, 510, { size: 30, weight: 500, color: C.dim, align: 'center' });
    const n = Math.ceil((COUNTDOWN_MS - state.t) / 800);
    text(n > 3 ? '' : String(Math.max(1, n)), W / 2, 680, { size: 120, weight: 900, color: C.gold, align: 'center', font: MONO });
  } else if (state.name === 'play') {
    hud(state.index, state.stage, runScore());
    if (shake > 0) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    arena();
    state.stage.draw(g);
    drawParts(g, state.stage.parts);
    fx(state.stage.fx);
    if (flash && performance.now() - flash.at < 90) {
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.5; g.beginPath(); g.arc(flash.x, flash.y, 14, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);
  } else if (state.name === 'results') {
    drawResults();
  } else if (state.name === 'saved') {
    drawSaved();
  }

  const fingerOnMenu = state.name !== 'play' && performance.now() - touchedAt < 15000;
  if (fingerOnMenu) { /* a finger needs no crosshair on menus */ }
  else if (state.name !== 'attract') crosshair(input.x, input.y, state.name === 'play' && state.stage.kind === 'track' && state.stage.on ? C.mint : C.text);
  else crosshair(input.x, input.y);
  if (SOAK) soakOverlay();
}

function leaderboardPanel(x, y, w, list, title, highlightId) {
  roundRect(g, x, y, w, 40 + Math.max(1, list.length) * 40 + 20, 16);
  g.fillStyle = '#111b31ee'; g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
  text(title, x + 24, y + 34, { size: 20, weight: 800, color: C.sky });
  if (!list.length) text('No scores yet. Be the first!', x + 24, y + 78, { size: 22, color: C.dim });
  list.forEach((e, i) => {
    const yy = y + 78 + i * 40;
    const hi = e.id === highlightId;
    if (hi) { g.fillStyle = '#3ab4f233'; g.fillRect(x + 8, yy - 28, w - 16, 38); }
    text(`${i + 1}.`, x + 24, yy, { size: 24, weight: 700, color: i === 0 ? C.gold : C.dim, font: MONO });
    text(e.name, x + 90, yy, { size: 26, weight: 800, color: hi ? C.gold : C.text, font: MONO });
    text(String(e.score), x + w - 24, yy, { size: 26, weight: 800, color: hi ? C.gold : C.text, align: 'right', font: MONO });
  });
}

function drawResults() {
  const { sum, results, challenge } = state;
  const layout = resultsLayout(!!challenge);
  text('RUN COMPLETE', layout.leftX, layout.headingY, { size: 34, weight: 800, color: C.sky });
  const k = clamp(state.t / 1200, 0, 1), ease = 1 - Math.pow(1 - k, 3);
  text(String(Math.round(sum.total * ease)), layout.leftX, layout.scoreY, { size: 120, weight: 900, color: C.text, font: MONO });
  if (k >= 1) {
    const tier = tierFor(sum.total);
    if (!state.tierShown) { state.tierShown = true; sfx.perfect(); }
    const tw = 40 + tier.name.length * 26;
    roundRect(g, layout.badgeX, 160, tw, 56, 28); g.fillStyle = tier.color; g.fill();
    text(tier.name, layout.badgeX + tw / 2, 189, { size: 30, weight: 900, color: '#061223', align: 'center', base: 'middle' });
  }
  text(`Today you'd place #${state.rankIfSaved}`, layout.leftX, layout.rankY, { size: 28, weight: 600, color: C.gold });
  if (state.profile.every((p) => p == null)) text('Skill comparison starts once 3 people have played today', layout.leftX, layout.fieldNoteY, { size: 20, color: C.dim });
  if (challenge) {
    const outcome = challenge.outcomes[3];
    const label = outcome === 'won' ? 'WON' : outcome === 'tie' ? 'LOST (TIE)' : 'LOST';
    text(`You vs ${challenge.name}: ${sum.total} vs ${challenge.total} · ${label}`, layout.leftX, layout.totalChallengeY, { size: 20, weight: 800, color: outcome === 'won' ? P.good : P.bad, maxWidth: layout.columnWidth });
  }
  const rows = [
    ['PEEK', results[0].score, results[0].avgReaction ? `avg reaction ${results[0].avgReaction} ms · ${results[0].hits} hits` : 'no hits'],
    ['TRACK', results[1].score, `on target ${results[1].accuracy}% · best streak ${(results[1].bestStreak / 1000).toFixed(1)} s`],
    ['LAST HIT', results[2].score, `${results[2].perfect} perfect · ${results[2].good} good · ${results[2].missed} missed`],
  ];
  const max = Math.max(1, ...rows.map((r) => r[1]));
  rows.forEach(([name, score, detail], i) => {
    const y = layout.rowStartY + i * layout.rowStep;
    text(name, layout.leftX, y, { size: 26, weight: 800, color: C.dim });
    text(String(Math.round(score)), layout.columnRight, y, { size: 30, weight: 800, color: C.text, align: 'right', font: MONO });
    g.fillStyle = C.panel; g.fillRect(120, y + 16, 640, 14);
    g.fillStyle = C.sky; g.fillRect(120, y + 16, 640 * (score / max) * clamp((state.t - 300 * i) / 700, 0, 1), 14);
    text(detail, layout.leftX, y + layout.detailOffset, { size: 22, color: C.dim });
    const p = state.profile[i];
    if (p != null) text(`Better than ${p}% today`, layout.columnRight, y + layout.detailOffset, { size: 22, weight: 800, color: p >= 75 ? C.gold : p >= 40 ? C.mint : C.dim, align: 'right' });
    if (challenge) {
      const outcome = challenge.outcomes[i];
      const label = outcome === 'won' ? 'WON' : outcome === 'tie' ? 'LOST (TIE)' : 'LOST';
      text(`You vs ${challenge.name}: ${sum.parts[i]} vs ${challenge.parts[i]} · ${label}`, layout.leftX, y + layout.challengeOffset, { size: 18, weight: 800, color: outcome === 'won' ? P.good : P.bad, maxWidth: layout.columnWidth });
    }
  });

  const px = 920, py = 150, pw = 560;
  roundRect(g, px, py, pw, 600, 20); g.fillStyle = C.panel; g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
  text('ENTER YOUR TAG', px + pw / 2, py + 70, { size: 34, weight: 800, color: C.text, align: 'center' });
  text(pads.connected ? 'D-pad to pick letters, Start to save' : coarse.matches ? 'Tap a letter or the arrows' : 'Click the arrows, or type', px + pw / 2, py + 110, { size: 20, color: C.dim, align: 'center' });
  for (let i = 0; i < 3; i++) {
    const cx = px + 110 + i * 170, cy = py + 270;
    // Bigger arrows for fingers; tapping the letter itself also steps it forward.
    const aw = coarse.matches ? 140 : 110, ah = coarse.matches ? 72 : 56;
    button(`up${i}`, cx - aw / 2, cy - 86 - ah, aw, ah, '▲', () => cycle(i, -1), { size: 30 });
    buttons.push({ id: `tag${i}`, x: cx - 65, y: cy - 80, w: 130, h: 130, on: () => cycle(i, 1) });
    roundRect(g, cx - 65, cy - 80, 130, 130, 16);
    g.fillStyle = '#0b1222'; g.fill(); g.strokeStyle = i === state.cursor ? C.gold : C.line; g.lineWidth = 3; g.stroke();
    text(state.tag[i], cx, cy + 8, { size: 92, weight: 900, color: C.text, align: 'center', base: 'middle', font: MONO });
    button(`dn${i}`, cx - aw / 2, cy + 58, aw, ah, '▼', () => cycle(i, 1), { size: 30 });
  }
  button('save', px + 60, py + 440, pw - 120, 72, 'SAVE MY SCORE', saveTag, { primary: true, size: 30 });
  if (coarse.matches) button('skip', px + 150, py + 524, pw - 300, 62, 'Skip', toAttract, { size: 26 });
  else button('skip', px + 160, py + 528, pw - 320, 48, 'Skip', toAttract, { size: 20 });
}

function drawSaved() {
  const { res, sum } = state;
  const cx = W / 2 - 360, top = state.qr ? -50 : 0;
  text(`#${res.dailyRank}`, cx, 330 + top, { size: 200, weight: 900, color: C.gold, align: 'center', font: MONO });
  text('TODAY', cx, 400 + top, { size: 36, weight: 800, color: C.text, align: 'center' });
  text(`${res.entry.name} · ${sum.total}`, cx, 455 + top, { size: 34, weight: 700, color: C.dim, align: 'center', font: MONO });
  if (res.allRank && res.allRank <= 10) text(`#${res.allRank} all-time!`, cx, 500 + top, { size: 30, weight: 800, color: C.mint, align: 'center' });
  if (state.qr) {
    const s = 250, qx = cx - s / 2, qy = 520;
    roundRect(g, qx - 10, qy - 10, s + 20, s + 20, 14); g.fillStyle = '#ffffff'; g.fill();
    drawQR(g, state.qr, qx, qy, s);
    text('Scan to save your scorecard', cx, qy + s + 50, { size: 24, weight: 800, color: C.text, align: 'center' });
  }
  leaderboardPanel(W / 2 + 40, 150, 560, state.top, "TODAY'S LEADERBOARD", res.entry.id);
  button('card', W / 2 + 40, 600, 560, 64, 'Open my scorecard', () => window.open(state.link, '_blank', 'noopener'), { size: 24 });
  if (state.t > 1200) text(`Next player: ${TAP().toLowerCase()} to start`, W / 2 + 320, H - 60, { size: 28, weight: 800, color: C.sky, align: 'center' });
}

// Chrome-only heap stats; other browsers just leave the line out.
const heap = () => /** @type {{ memory?: { usedJSHeapSize: number } }} */ (/** @type {unknown} */ (performance)).memory;
function soakOverlay() {
  const up = Math.round((Date.now() - soakStats.startedAt) / 1000);
  const mem = heap() ? `${(heap().usedJSHeapSize / 1048576).toFixed(1)} MB heap` : '';
  const lines = [`SOAK TEST x${SPEED}`, `rounds ${soakStats.rounds}`, `uptime ${Math.floor(up / 60)}m ${up % 60}s`, `${soakStats.fps} fps · worst frame ${soakStats.worstFrame} ms`, `board ${store.size()} bytes`, mem];
  roundRect(g, W - 380, H - 40 - lines.length * 28, 360, lines.length * 28 + 20, 10);
  g.fillStyle = '#000000cc'; g.fill();
  lines.forEach((l, i) => text(l, W - 360, H - 30 - (lines.length - 1 - i) * 28 - 8, { size: 18, weight: 600, color: i ? C.mint : C.gold, font: MONO }));
  window.__soak = { ...soakStats, uptime: up, boardBytes: store.size(), heapMB: heap() ? heap().usedJSHeapSize / 1048576 : null };
}

// ---------------- loop ----------------
// Fit the 16:9 picture inside the visible area, minus any notch or rounded-corner insets.
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const cs = getComputedStyle(document.body), px = (k) => parseFloat(cs[k]) || 0;
  const vw = (visualViewport?.width ?? innerWidth) - px('paddingLeft') - px('paddingRight');
  const vh = (visualViewport?.height ?? innerHeight) - px('paddingTop') - px('paddingBottom');
  const s = Math.max(0.1, Math.min(vw / W, vh / H));
  canvas.style.width = `${W * s}px`; canvas.style.height = `${H * s}px`;
  canvas.width = Math.round(W * s * dpr); canvas.height = Math.round(H * s * dpr);
  scale = s * dpr;
}
addEventListener('resize', resize);
visualViewport?.addEventListener('resize', resize);
screen.orientation?.addEventListener?.('change', () => setTimeout(resize, 150));
resize();
toAttract();

let prev = performance.now();
function frame(now) {
  const raw = now - prev; prev = now;
  const dt = Math.min(raw, 50);
  // Held upright on a phone: freeze the run (and its idle timer) until it turns sideways.
  if (portraitBlock.matches && !SOAK) lastInput = performance.now();
  else for (let i = 0; i < SPEED; i++) update(dt);
  draw();
  soakStats.frames++;
  if (raw > soakStats.worstFrame && now - bootAt > 3000) soakStats.worstFrame = Math.round(raw);
  if (now - soakStats.fpsAt >= 1000) { soakStats.fps = soakStats.frames; soakStats.frames = 0; soakStats.fpsAt = now; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// Debug hook for the browser console and automated booth checks.
// noinspection JSUnusedGlobalSymbols
window.__game = { get state() { return state; }, get store() { return store; }, get settings() { return settings; }, operator };
