// Bot balance check for the tier thresholds: a simulation, not player data.
// Plays seeded bot runs at a range of skill levels on each difficulty and
// prints the score spread and tier mix. Run: node media/balance.mjs
import { STAGES } from '../js/stages.js';
import { STAGE_MS, summarise, tierFor, TIERS } from '../js/score.js';
import { createBot } from '../js/bot.js';
import { tuneFor } from '../js/settings.js';

const RUNS = Number(process.argv[2]) || 200;
const SKILLS = [0.4, 0.55, 0.7, 0.85, 1.0, 1.15, 1.3];
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

function playRun(rng, skill, tune) {
  const stats = STAGES.map((make) => {
    const s = make(rng, tune), bot = createBot(rng, skill);
    while (s.t < STAGE_MS) { const a = bot.step(s, 16); s.update(16, a); if (a.click) s.click(a.x, a.y); }
    return s.stats();
  });
  return summarise(stats);
}
const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const names = TIERS.map((t) => t.name).reverse();

for (const difficulty of ['casual', 'standard', 'pro']) {
  console.log(`\n${difficulty.toUpperCase()}  (${RUNS} runs per skill level)`);
  console.log(['skill', 'p10', 'median', 'p90', ...names].map((h) => h.padStart(9)).join(''));
  let seed = 1;
  for (const skill of SKILLS) {
    const totals = [], count = Object.fromEntries(names.map((n) => [n, 0]));
    for (let i = 0; i < RUNS; i++) { const { total } = playRun(seeded(seed++), skill, tuneFor(difficulty)); totals.push(total); count[tierFor(total).name]++; }
    totals.sort((a, b) => a - b);
    console.log([skill.toFixed(2), pct(totals, 0.1), pct(totals, 0.5), pct(totals, 0.9), ...names.map((n) => `${Math.round(100 * count[n] / RUNS)}%`)].map((c) => String(c).padStart(9)).join(''));
  }
}
