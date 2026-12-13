import test from 'node:test';
import assert from 'node:assert/strict';
import { P, motion, applyA11y, wantsReducedMotion, PALETTES } from '../js/a11y.js';
import { cleanSettings } from '../js/settings.js';
import { burst } from '../js/stages.js';

// WCAG relative luminance, and the contrast ratio between two colours.
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('colour-blind palette separates good from bad by brightness, not just hue', () => {
  const { SAFE, STANDARD } = PALETTES;
  assert.ok(contrast(SAFE.good, SAFE.bad) >= 1.8, `safe good/bad contrast ${contrast(SAFE.good, SAFE.bad).toFixed(2)}`);
  assert.ok(contrast(SAFE.good, SAFE.bad) > contrast(STANDARD.good, STANDARD.bad), 'safer than the standard pair');
  for (const c of [SAFE.good, SAFE.bad, SAFE.best]) assert.ok(contrast(c, '#0b1222') >= 4.5, `${c} readable on the background`);
});

test('the palette switches live and motion follows the setting', () => {
  applyA11y({ colorSafe: true, reduced: true });
  assert.equal(P.bad, PALETTES.SAFE.bad);
  assert.equal(motion.reduced, true);
  const parts = [];
  burst(parts, 0, 0, '#fff', { n: 18 });
  assert.equal(parts.length, 6, 'a third of the particles and no ring');
  applyA11y();
  assert.equal(P.bad, PALETTES.STANDARD.bad);
  assert.equal(motion.reduced, false);
  const all = []; burst(all, 0, 0, '#fff', { n: 18 });
  assert.equal(all.length, 19);
});

test('reduce motion: auto follows the device, explicit choices win', () => {
  assert.equal(wantsReducedMotion('auto', true), true);
  assert.equal(wantsReducedMotion('auto', false), false);
  assert.equal(wantsReducedMotion('full', true), false);
  assert.equal(wantsReducedMotion('reduced', false), true);
  assert.equal(cleanSettings({ motion: 'wobbly' }).motion, 'auto');
  assert.equal(cleanSettings({ colorSafe: 1 }).colorSafe, true);
});
