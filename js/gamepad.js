// Controller support through the browser Gamepad API (Xbox, PlayStation and
// most USB pads use the "standard" button layout). Polled once per frame.
//   Left stick: move the crosshair   A / Cross or RT / R2: click
//   D-pad: pick tag letters           Start / Options: start a run, save a tag
//   B / Circle: skip / back

const DEAD = 0.18;
const MAX_SPEED = 1500; // logical px per second at full tilt

export const PAD = { A: 0, B: 1, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// Pure helper, tested: radial dead zone, then a squared curve for fine aim.
export function stickVelocity(ax, ay, dt) {
  const mag = Math.hypot(ax, ay);
  if (mag < DEAD) return { dx: 0, dy: 0 };
  const k = Math.min(1, (mag - DEAD) / (1 - DEAD));
  const v = k * k * MAX_SPEED * dt / 1000 / mag;
  return { dx: ax * v, dy: ay * v };
}

export function createGamepads() {
  let prev = [];
  let connected = false;
  const pressed = (pad, i) => { const b = pad.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };

  return {
    get connected() { return connected; },
    // Returns null with no pad, else { dx, dy, down: Set of buttons newly pressed this frame }.
    poll(dt) {
      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      connected = pads.length > 0;
      if (!connected) { prev = []; return null; }
      const down = new Set();
      let dx = 0, dy = 0;
      pads.forEach((pad, p) => {
        const was = prev[p] || [];
        const now = Object.values(PAD).filter((i) => pressed(pad, i));
        for (const i of now) if (!was.includes(i)) down.add(i);
        prev[p] = now;
        const v = stickVelocity(pad.axes[0] || 0, pad.axes[1] || 0, dt);
        dx += v.dx; dy += v.dy;
      });
      return { dx, dy, down };
    },
  };
}
