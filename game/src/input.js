// input.js — keyboard and optional mouse steering, translated into the
// control axes the flight model understands. Also one-shot keys (pause etc).

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered, consumed by main each frame
  let mouseSteer = false;
  let mouseX = 0, mouseY = 0;

  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    if (!mouseSteer) return;
    const r = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  canvas.addEventListener('pointerdown', () => { mouseSteer = true; });

  const held = (...names) => names.some((n) => keys.has(n));

  return {
    /** Current control axes for stepFlight. */
    controls() {
      let pitchIn = (held('w', 'arrowup') ? 1 : 0) - (held('s', 'arrowdown') ? 1 : 0);
      let bankIn = (held('d', 'arrowright') ? 1 : 0) - (held('a', 'arrowleft') ? 1 : 0);
      if (mouseSteer && !pitchIn && !bankIn) {
        bankIn = Math.max(-1, Math.min(1, mouseX * 1.6));
        pitchIn = Math.max(-1, Math.min(1, -mouseY * 1.4));
      }
      return {
        pitchIn, bankIn,
        throttleIn: (held('shift') ? 1 : 0) - (held('control') ? 1 : 0),
        brake: held(' '),
      };
    },
    /** True once per physical press of the named key. */
    wasPressed(key) {
      if (pressed.has(key)) { pressed.delete(key); return true; }
      return false;
    },
    endFrame() { pressed.clear(); },
  };
}
