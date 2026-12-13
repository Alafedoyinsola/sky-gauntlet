// Accessibility switches shared by the stages and the game screens.
//
// Colour-blind mode: the standard palette tells good from bad with mint and
// red-pink, the pair red-green colour blindness confuses most. The safe
// palette uses white and orange instead, which differ in brightness as well
// as hue, so they stay apart for every common type of colour blindness.
// Every colour signal in the game also has a shape or text cue, so colour is
// never the only way to tell.
//
// Reduced motion: no screen shake, fewer particles, no bobbing, spinning or
// pulsing. By default it follows the device's own "reduce motion" setting.

const STANDARD = { good: '#7cf2c4', goodDark: '#1f6f5a', bad: '#ff6b7a', badDark: '#5a2330', best: '#ffd166' };
const SAFE = { good: '#ffffff', goodDark: '#3a4a6e', bad: '#ff9500', badDark: '#5a3a10', best: '#ffe14d' };

/** The live palette. Read it at draw time; never copy its values. */
export const P = { ...STANDARD };
export const motion = { reduced: false };

export function applyA11y({ colorSafe = false, reduced = false } = {}) {
  Object.assign(P, colorSafe ? SAFE : STANDARD);
  motion.reduced = !!reduced;
}

// 'auto' follows the operating system's reduce-motion setting.
export function wantsReducedMotion(setting, prefersReduced) {
  return setting === 'reduced' || (setting === 'auto' && !!prefersReduced);
}

export const PALETTES = { STANDARD, SAFE };
