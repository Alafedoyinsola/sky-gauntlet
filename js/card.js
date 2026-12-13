// Score cards. A run is packed into the #fragment of a card.html link, so the
// booth needs no server: the player scans a QR code, their phone opens the
// public card page, and the page draws the card from the link alone. A
// fragment is never sent to the web server, so nothing is logged anywhere.

import { cleanTag, tierFor, clamp } from './score.js';
import { DIFFICULTY } from './settings.js';

export const PUBLIC_BASE = 'https://alafedoyinsola.github.io/sky-gauntlet/';
const FIELDS = 11;

const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? clamp(n, lo, hi) : null; };
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

// card: { tag, total, parts[3], reactionMs, trackPct, perfect, pct[3] (null allowed), difficulty, at, eventName }
export function encodeCard(c) {
  const pct = (c.pct || []).map((p) => (p == null ? '' : p)).join('.');
  return ['1', cleanTag(c.tag), Math.round(c.total), c.parts.map(Math.round).join('.'), c.reactionMs ?? '', c.trackPct ?? '',
    c.perfect ?? 0, pct, (c.difficulty || 'standard')[0], ymd(c.at), encodeURIComponent((c.eventName || '').slice(0, 40)).replace(/~/g, '%7E')].join('~');
}

// Returns null for anything that is not a well-formed card link. Every value is re-validated.
export function decodeCard(hash) {
  const f = String(hash || '').replace(/^#/, '').split('~');
  if (f.length !== FIELDS || f[0] !== '1') return null;
  const parts = f[3].split('.').map((v) => int(v, 0, 99999));
  const total = int(f[2], 0, 99999);
  if (parts.length !== 3 || parts.includes(null) || total === null) return null;
  const pct = f[7] ? f[7].split('.').map((v) => (v === '' ? null : int(v, 0, 100))) : [null, null, null];
  const diff = Object.keys(DIFFICULTY).find((k) => k[0] === f[8]) || 'standard';
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(f[9]);
  let eventName = '';
  try { eventName = decodeURIComponent(f[10]).replace(/[\u0000-\u001f]/g, '').slice(0, 40); } catch { /* bad escape: drop it */ }
  return {
    tag: cleanTag(f[1]), total, parts,
    reactionMs: f[4] === '' ? null : int(f[4], 0, 5000),
    trackPct: f[5] === '' ? null : int(f[5], 0, 100),
    perfect: int(f[6], 0, 999) ?? 0,
    pct: pct.length === 3 ? pct : [null, null, null],
    difficulty: diff,
    date: m ? `${m[1]}-${m[2]}-${m[3]}` : '',
    eventName,
  };
}

export const cardLink = (base, card) => `${base.replace(/[^/]*$/, '')}card.html#${encodeCard(card)}`;

export const SKILLS = [
  { name: 'REACTION', stage: 'Peek', detail: (c) => (c.reactionMs ? `${c.reactionMs} ms average` : 'no hits') },
  { name: 'TRACKING', stage: 'Track', detail: (c) => (c.trackPct != null ? `${c.trackPct}% on target` : '') },
  { name: 'TIMING', stage: 'Last Hit', detail: (c) => `${c.perfect} perfect last hits` },
];

// Draws a 1200x630 card (the usual social-preview size) into a 2D context.
export function drawCard(g, c) {
  const W = 1200, H = 630, F = '"Segoe UI", system-ui, -apple-system, sans-serif', M = 'ui-monospace, Consolas, monospace';
  const t = (s, x, y, size, weight, color, align = 'left', font = F) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b1222'); bg.addColorStop(1, '#13264a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffffff0d'; g.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = '#3ab4f2'; g.lineWidth = 4;
  for (const [x, y, sx, sy] of [[24, 24, 1, 1], [W - 24, 24, -1, 1], [24, H - 24, 1, -1], [W - 24, H - 24, -1, -1]]) {
    g.beginPath(); g.moveTo(x, y + sy * 40); g.lineTo(x, y); g.lineTo(x + sx * 40, y); g.stroke();
  }

  t('SKY GAUNTLET', 64, 92, 44, 900, '#e8f1ff');
  const sub = [c.eventName ? c.eventName.toUpperCase() : '', c.difficulty !== 'standard' ? `${DIFFICULTY[c.difficulty].label.toUpperCase()} MODE` : '', c.date].filter(Boolean).join('  ·  ');
  t(sub, 64, 130, 22, 700, '#7cf2c4');

  t(c.tag, 64, 300, 150, 900, '#ffd166', 'left', M);
  t(String(c.total), 64, 400, 88, 900, '#e8f1ff', 'left', M);
  t('POINTS', 64, 436, 20, 800, '#8a97b4');
  const tier = tierFor(c.total);
  g.font = `900 30px ${F}`;
  const tw = g.measureText(tier.name).width + 48;
  g.fillStyle = tier.color; g.beginPath(); g.roundRect ? g.roundRect(64, 470, tw, 54, 27) : g.rect(64, 470, tw, 54); g.fill();
  t(tier.name, 64 + tw / 2, 507, 30, 900, '#061223', 'center');

  const px = 560, pw = 576;
  t('SKILL PROFILE', px, 200, 22, 800, '#3ab4f2');
  const hasField = c.pct.some((p) => p != null);
  SKILLS.forEach((s, i) => {
    const y = 262 + i * 108, p = c.pct[i];
    t(s.name, px, y, 28, 900, '#e8f1ff');
    t(s.detail(c), px + pw, y, 22, 600, '#8a97b4', 'right');
    g.fillStyle = '#1a2744'; g.fillRect(px, y + 18, pw, 16);
    const frac = p != null ? p / 100 : clamp(c.parts[i] / 4000, 0.04, 1);
    g.fillStyle = ['#3ab4f2', '#7cf2c4', '#ffd166'][i]; g.fillRect(px, y + 18, pw * frac, 16);
    t(p != null ? `Better than ${p}% of today's players` : `${s.stage}: ${c.parts[i]} pts`, px, y + 64, 20, 600, '#b9c6e0');
  });
  t(hasField ? 'Compared with everyone who played today' : 'Early bird: too few players today to compare yet', px, 590, 18, 600, '#8a97b4');
}
