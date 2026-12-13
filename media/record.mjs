// Records the Sky Gauntlet demo by playing the real game in Edge.
// Prereqs: the game served on :5174 (PORT=5174 node serve.mjs), voice clips in
// media/audio (python media/tts.py). Output: media/raw/*.webm + media/scenes.json.
// The browser profile is temporary, so nothing touches your own browser's data.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
const { chromium } = require('playwright-core');
const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:5174/';
const PUBLIC = 'https://alafedoyinsola.github.io/sky-gauntlet/';
const dur = (k) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(DIR, 'audio', `${k}.mp3`)]).toString());
const need = (k) => dur(k) + 0.9; // footage each scene needs
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RAW = path.join(DIR, 'raw');
fs.rmSync(RAW, { recursive: true, force: true });
const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: RAW, size: { width: 1600, height: 900 } } });
const page = await ctx.newPage();
const T0 = Date.now();
const now = () => (Date.now() - T0) / 1000;
setTimeout(() => { console.error('watchdog: over 12 minutes'); process.exit(1); }, 720000).unref();
const scenes = [];
const scene = (key, segs) => { scenes.push({ key, segs }); console.log(key, segs.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)}`).join(' ')); };
const st = () => page.evaluate(() => ({ name: __game.state.name, index: __game.state.index }));
async function until(fn, ms = 60000) { const t = Date.now(); while (!(await fn())) { if (Date.now() - t > ms) throw new Error('timed out: ' + fn); await sleep(40); } return now(); }
async function clickLogical(x, y) {
  const r = await page.evaluate(() => { const b = document.getElementById('game').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
  const px = r.l + x / 1600 * r.w, py = r.t + y / 900 * r.h;
  await page.mouse.move(px, py, { steps: 12 }); await sleep(250); await page.mouse.click(px, py);
}
async function card(c, extra = '') { await page.goto(`${BASE}media/cards/card.html?c=${c}${extra}`); await page.waitForLoadState('networkidle'); return now(); }

// The demo player: the game's own bot, steered through real pointer events.
const DRIVE = async (skill) => {
  const { createBot } = await import('/js/bot.js');
  const bot = createBot(Math.random, skill), c = document.getElementById('game');
  let last = performance.now(), stage = null;
  window.__driving = true;
  const tick = (t) => {
    const dt = Math.min(50, t - last); last = t;
    const s = __game.state;
    if (s.name === 'play') {
      if (s.stage !== stage) { stage = s.stage; bot.reset(); }
      const a = bot.step(s.stage, dt), r = c.getBoundingClientRect();
      const o = { clientX: r.left + a.x / 1600 * r.width, clientY: r.top + a.y / 900 * r.height, bubbles: true, cancelable: true, pointerType: 'mouse' };
      c.dispatchEvent(new PointerEvent('pointermove', o));
      if (a.click) c.dispatchEvent(new PointerEvent('pointerdown', o));
    }
    if (window.__driving) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

// ---------- seed the booth: settings and a day of earlier players ----------
await page.goto(BASE);
await page.evaluate(async () => {
  const { createStore } = await import('/js/store.js');
  localStorage.setItem('skyg-settings:v1', JSON.stringify({ eventName: 'Sky Arena Demo Day', difficulty: 'standard', sound: true, idlePlaySec: 30, idleResultsSec: 60, cardQR: true, cardBase: '', colorSafe: false, motion: 'full' }));
  const s = createStore(localStorage, { key: 'skyg:v1' });
  const runs = [['KAI', 3900, 2400, 2900], ['ZOE', 3100, 2100, 2200], ['MAX', 2600, 1800, 1500], ['LEO', 4400, 3500, 3100], ['AVA', 2200, 1500, 1300],
    ['JIN', 4700, 4100, 3300], ['ROX', 2900, 1900, 2400], ['DEV', 1800, 1200, 1100], ['UMA', 3300, 2500, 2600], ['TEO', 2500, 2000, 1700],
    ['REN', 4300, 3900, 3400], ['IVY', 3700, 3000, 2800]];
  for (const [name, a, b, c] of runs) s.add({ name, score: a + b + c, parts: [a, b, c] });
});

// ---------- 1. title card ----------
let t = await card('title'); await sleep(need('title') * 1000 + 300); scene('title', [[t + 0.2, t + 0.2 + need('title')]]);

// ---------- 2. attract, then start a run ----------
await page.goto(BASE); await until(async () => (await st()).name === 'attract');
const tA = now();
await sleep(Math.max(0, need('attract') - 2.6 - 0.8) * 1000);
await page.mouse.click(800, 620);
await page.evaluate(DRIVE, 0.97);
const tPlay0 = await until(async () => (await st()).name === 'play');
scene('attract', [[tPlay0 - need('attract'), tPlay0]]);
scene('peek', [[tPlay0, tPlay0 + need('peek')]]);
const tPlay1 = await until(async () => { const s = await st(); return s.name === 'play' && s.index === 1; });
scene('track', [[tPlay1 - 1.2, tPlay1 - 1.2 + need('track')]]);
const tPlay2 = await until(async () => { const s = await st(); return s.name === 'play' && s.index === 2; });
scene('lasthit', [[tPlay2 - 1.2, tPlay2 - 1.2 + need('lasthit')]]);

// ---------- 3. results: type a tag, save ----------
const tRes = await until(async () => (await st()).name === 'results', 40000);
await page.evaluate(() => { window.__driving = false; });
await page.mouse.move(800, 450);
await sleep(3800);
for (const k of 'SKY') { await page.keyboard.press(k); await sleep(450); }
await sleep(Math.max(0, (tRes + need('results') - now()) * 1000));
await page.keyboard.press('Enter');
const tSaved = await until(async () => (await st()).name === 'saved');
scene('results', [[tRes, tSaved]]);
const link = await page.evaluate(() => __game.state.link);
await sleep(5800);
const local = link.replace(PUBLIC, BASE);
const tPhone = await card('phone', `&src=${encodeURIComponent(local)}`);
await sleep(1500);
const rest = need('saved') - 5.5;
await sleep(rest * 1000);
scene('saved', [[tSaved, tSaved + 5.5], [tPhone + 0.4, tPhone + 0.4 + rest]]);

// ---------- 4. second-screen leaderboard: a new score lands live ----------
await page.goto(BASE + 'board.html'); await page.waitForLoadState('networkidle');
const tBoard = now();
await sleep(3200);
const aux = await ctx.newPage();
await aux.goto(BASE + 'board.html');
await aux.evaluate(async () => {
  const { createStore } = await import('/js/store.js');
  const s = createStore(localStorage, { key: 'skyg:v1' });
  const r = s.add({ name: 'NIA', score: 12980, parts: [4800, 4200, 3980] });
  new BroadcastChannel('skyg-bus').postMessage({ type: 'score', key: 'skyg:v1', id: r.entry.id });
});
await aux.close();
await page.bringToFront();
await sleep((need('board') - 3.2) * 1000 + 200);
scene('board', [[tBoard + 0.2, tBoard + 0.2 + need('board')]]);

// ---------- 5. operator panel ----------
await page.goto(BASE); await until(async () => (await st()).name === 'attract');
await sleep(800);
const tOp = now();
await page.keyboard.press('Control+Shift+O');
await sleep(3000);
await page.evaluate(() => { const p = document.querySelector('.op-card'); p && p.scrollTo({ top: p.scrollHeight * 0.45, behavior: 'smooth' }); });
await sleep(3500);
await page.evaluate(() => { const p = document.querySelector('.op-card'); p && p.scrollTo({ top: p.scrollHeight, behavior: 'smooth' }); });
await sleep((need('operator') - 6.5) * 1000 + 300);
scene('operator', [[tOp, tOp + need('operator')]]);
await page.keyboard.press('Escape');

// ---------- 6. accessibility: switch both on, show colour-blind Track and Last Hit ----------
await page.goto(BASE); await until(async () => (await st()).name === 'attract');
await sleep(900);
const tAcc = now();
await page.mouse.move(1300, 300);
await sleep(700);
await clickLogical(1395, 49);   // colour-blind mode
await sleep(1000);
await clickLogical(1395, 111);  // reduce motion
await sleep(1600);
const cb = await page.evaluate(() => __game.settings.colorSafe);
if (!cb) throw new Error('colour-blind toggle did not switch on');
const accSeg1 = [tAcc, now()];
await page.mouse.click(800, 620);
await page.evaluate(DRIVE, 0.97);
await until(async () => { const s = await st(); return s.name === 'play' && s.index === 0; });
await sleep(1500);
await page.evaluate(() => { __game.state.stage.t = 20000; });
const tTr = await until(async () => { const s = await st(); return s.name === 'play' && s.index === 1; });
await sleep(4800);
await page.evaluate(() => { __game.state.stage.t = 20000; });
const tLh = await until(async () => { const s = await st(); return s.name === 'play' && s.index === 2; });
const left = need('access') - (accSeg1[1] - accSeg1[0]) - 4.2;
await sleep((left + 2.5) * 1000);
scene('access', [accSeg1, [tTr + 0.4, tTr + 4.6], [tLh + 2.0, tLh + 2.0 + left]]);
await page.evaluate(() => { window.__driving = false; });

// ---------- 7. cards ----------
const term = fs.readFileSync(path.join(DIR, 'test-summary.txt'), 'utf8').trim().replace(/\r/g, '');
t = await card('jetbrains', `&t=${encodeURIComponent('\n' + term)}`); await sleep(need('jetbrains') * 1000 + 300); scene('jetbrains', [[t + 0.2, t + 0.2 + need('jetbrains')]]);
t = await card('ai'); await sleep(need('ai') * 1000 + 300); scene('ai', [[t + 0.2, t + 0.2 + need('ai')]]);
t = await card('outro'); await sleep((need('outro') + 1.5) * 1000); scene('outro', [[t + 0.2, t + 0.2 + need('outro') + 1.2]]);

const video = await page.video().path();
await ctx.close(); await browser.close();
fs.writeFileSync(path.join(DIR, 'scenes.json'), JSON.stringify({ video: path.relative(DIR, video).replace(/\\/g, '/'), scenes }, null, 1));
console.log('done', video);
