// Frame-rate check: plays the game's soak mode (attract plus full bot runs) in a
// real browser window and records every frame interval. Runs once at full
// speed and once with the CPU slowed 4x, standing in for a cheap booth laptop.
// Prereqs: the game served on :5174 (PORT=5174 node serve.mjs) and playwright-core
// (PLAYWRIGHT_FROM=<a folder with it installed>/package.json).
// Usage: node media/perf.mjs [seconds per run, default 90]
// Windows throttles a browser window it thinks is covered, so those flags are off.
// Speeds above x1 would skew frame times, so the soak runs at normal speed.
import { createRequire } from 'node:module';

const require = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url);
const { chromium } = require('playwright-core');
const SECONDS = Number(process.argv[2]) || 90;

const browser = await chromium.launch({ channel: 'msedge', headless: false, args: ['--window-size=1640,1000', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
const results = [];
for (const slow of [1, 4]) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  // Time the game's own frame callback (update + draw) before its script loads.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__work = [];
    window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); window.__work.push(performance.now() - a); });
  });
  await page.goto('http://localhost:5174/?soak');
  await page.bringToFront();
  await page.waitForTimeout(3000); // let fonts, audio and first layout settle
  const r = await page.evaluate((secs) => new Promise((done) => {
    window.__work.length = 0;
    const gaps = []; let last = performance.now(); const end = last + secs * 1000;
    const tick = (now) => {
      gaps.push(now - last); last = now;
      if (now < end) requestAnimationFrame(tick); else done({ gaps, work: window.__work.slice(), soak: window.__soak ?? null });
    };
    requestAnimationFrame(tick);
  }), SECONDS);
  const g = r.gaps.slice(1).sort((a, b) => a - b);
  const q = (p) => g[Math.min(g.length - 1, Math.floor(p * g.length))];
  const w = r.work.sort((a, b) => a - b), wq = (p) => w[Math.min(w.length - 1, Math.floor(p * w.length))];
  const total = r.gaps.slice(1).reduce((a, b) => a + b, 0);
  results.push({
    cpu: slow === 1 ? 'normal' : `${slow}x slower`,
    seconds: SECONDS,
    frames: g.length,
    avgFps: +(g.length / (total / 1000)).toFixed(1),
    medianMs: +q(0.5).toFixed(1), p95Ms: +q(0.95).toFixed(1), p99Ms: +q(0.99).toFixed(1), worstMs: +g[g.length - 1].toFixed(1),
    over50ms: g.filter((x) => x > 50).length,
    gameMedianMs: +wq(0.5).toFixed(2), gameP99Ms: +wq(0.99).toFixed(2), gameWorstMs: +w[w.length - 1].toFixed(1),
    rounds: r.soak?.rounds, heapMB: r.soak?.heapMB && +r.soak.heapMB.toFixed(1),
  });
  if (slow === 4) await page.screenshot({ path: 'docs/evidence/perf-soak-4x-cpu.png' });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results));
