// All sounds are synthesized live with the Web Audio API: no audio files, no licensing.

let ac = null;
let muted = false;

export function unlockAudio() {
  if (!ac) { try { ac = new AudioContext(); } catch { return; } }
  if (ac.state === 'suspended') ac.resume().catch(() => { /* the next click tries again */ });
}
export const setMuted = (m) => { muted = m; };
export const isMuted = () => muted;

function tone(freq, dur, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  if (!ac || muted || ac.state !== 'running') return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  hit: () => tone(880, 0.08, 'square', 0.05, 500),
  miss: () => tone(170, 0.12, 'sawtooth', 0.04, -60),
  perfect: () => { tone(988, 0.07, 'square', 0.05); tone(1319, 0.11, 'square', 0.05, 0, 0.07); },
  good: () => tone(740, 0.09, 'triangle', 0.07, 200),
  early: () => tone(220, 0.11, 'triangle', 0.08, -90),
  gone: () => tone(300, 0.08, 'sine', 0.04, -120),
  tick: () => tone(660, 0.05, 'sine', 0.08),
  go: () => tone(1320, 0.16, 'sine', 0.09),
  end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, 'triangle', 0.07, 0, i * 0.09)),
  ui: () => tone(520, 0.04, 'sine', 0.05),
};
