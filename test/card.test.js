import test from 'node:test';
import assert from 'node:assert/strict';
import { betterThan, skillProfile } from '../js/score.js';
import { encodeCard, decodeCard, cardLink } from '../js/card.js';
import { reedSolomon, formatBits, versionBits, encodeQR } from '../js/qr.js';
import { cleanSettings } from '../js/settings.js';

test('skill profile compares each stage with today\'s other players', () => {
  assert.equal(betterThan(500, [100, 200]), null, 'needs at least 3 players');
  assert.equal(betterThan(500, [100, 200, 600, 700]), 50);
  assert.equal(betterThan(9, [9, 9, 9]), 0, 'a tie is not a win');
  const today = [{ parts: [100, 900, 50] }, { parts: [200, 800, 60] }, { parts: [300, 700, 70] }, { parts: [400, 600, 80] }];
  assert.deepEqual(skillProfile([350, 650, 90], today), [75, 25, 100]);
});

const sample = { tag: 'ace', total: 9123, parts: [3200, 3100, 2823], reactionMs: 312, trackPct: 74, perfect: 6, pct: [82, null, 91], difficulty: 'casual', at: new Date(2026, 11, 13, 15).getTime(), eventName: 'Cloud9 Fan Fest~Day 2' };

test('score card links round-trip and stay short enough for a quick QR scan', () => {
  const c = decodeCard('#' + encodeCard(sample));
  assert.deepEqual(c, { tag: 'ACE', total: 9123, parts: [3200, 3100, 2823], reactionMs: 312, trackPct: 74, perfect: 6, pct: [82, null, 91], difficulty: 'casual', date: '2026-12-13', eventName: 'Cloud9 Fan Fest~Day 2' });
  const link = cardLink('https://example.github.io/sky-gauntlet/index.html', sample);
  assert.ok(link.startsWith('https://example.github.io/sky-gauntlet/card.html#1~ACE~9123~'));
  assert.ok(encodeQR(link).length <= 49, 'version 8 or smaller');
  const longest = cardLink('https://alafedoyinsola.github.io/sky-gauntlet/', { ...sample, total: 99999, parts: [99999, 99999, 99999], reactionMs: 1234, perfect: 999, pct: [100, 100, 100], eventName: 'Worlds Viewing Party Day 2 Hall B Stand 4' });
  assert.ok(encodeQR(longest).length <= 57, 'a 40-character event name still fits');
});

test('tampered or broken card links are rejected or cleaned, never trusted', () => {
  for (const bad of ['', '#', '#2~ACE~1~1.2.3~~~0~~s~20261213~', '#1~ACE~lots~1.2.3~~~0~~s~20261213~', '#1~ACE~5~1.2~~~0~~s~20261213~']) assert.equal(decodeCard(bad), null, bad);
  const c = decodeCard('#1~f%20ck~999999~1.2.3~-5~400~0~200..~z~nope~%E0%A4%A');
  assert.equal(c.total, 99999);
  assert.equal(c.tag, 'F20');
  assert.equal(c.reactionMs, 0);
  assert.equal(c.trackPct, 100);
  assert.deepEqual(c.pct, [100, null, null]);
  assert.equal(c.difficulty, 'standard');
  assert.equal(c.date, '');
  assert.equal(c.eventName, '', 'a malformed escape is dropped');
  const html = decodeCard('#1~ACE~5~1.2.3~~~0~~s~20261213~' + encodeURIComponent('<img src=x onerror=alert(1)>'));
  assert.equal(html.eventName, '<img src=x onerror=alert(1)>', 'kept as plain text; the card only ever draws it on a canvas');
});

test('QR encoder matches published reference values', () => {
  // ISO 18004 worked example: "HELLO WORLD" at 1-M.
  assert.deepEqual(reedSolomon([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(formatBits(0).toString(2).padStart(15, '0'), '101010000010010');
  assert.equal(formatBits(5).toString(2).padStart(15, '0'), '100000011001110');
  assert.equal(versionBits(7).toString(2).padStart(18, '0'), '000111110010010100');
  const m = encodeQR('HELLO');
  assert.equal(m.length, 21);
  assert.equal(encodeQR('https://example.com/').length, 25, '20 bytes needs version 2 at level M');
  for (const [r, c] of [[0, 0], [0, 20], [20, 0]]) assert.equal(m[r][c], true, 'finder corners are dark');
  assert.equal(m[13][8], true, 'dark module');
  assert.throws(() => encodeQR('x'.repeat(300)), /too long/);
});

test('card site setting only keeps plain web addresses', () => {
  assert.equal(cleanSettings({ cardBase: 'https://booth.example/sg/' }).cardBase, 'https://booth.example/sg/');
  for (const bad of ['javascript:alert(1)', 'ftp://x', 'https://a b', '"><script>']) assert.equal(cleanSettings({ cardBase: bad }).cardBase, '');
});
