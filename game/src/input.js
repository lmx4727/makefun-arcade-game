// Keyboard and mouse input. Held keys give a thrust vector; the mouse aims
// and fires; one-shot presses (dash, confirm, pause, restart) are queued as
// bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DASH = 4;
export const ACTION_RESTART = 8;

const THRUST_KEYS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};
const CONFIRM_KEYS = new Set(['Enter']);
const DASH_KEYS = new Set(['Space']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const RESTART_KEYS = new Set(['KeyR']);

export function createInput(target) {
  const held = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let firing = false;
  let actions = 0;

  function isHandled(event) {
    return (
      event.code in THRUST_KEYS ||
      CONFIRM_KEYS.has(event.code) ||
      DASH_KEYS.has(event.code) ||
      PAUSE_KEYS.has(event.code) ||
      RESTART_KEYS.has(event.code)
    );
  }

  window.addEventListener('keydown', (event) => {
    if (!isHandled(event)) return;
    event.preventDefault();
    if (event.code in THRUST_KEYS) held.add(event.code);
    else if (event.repeat) return;
    else if (CONFIRM_KEYS.has(event.code)) actions |= ACTION_CONFIRM;
    else if (DASH_KEYS.has(event.code)) actions |= ACTION_DASH;
    else if (PAUSE_KEYS.has(event.code)) actions |= ACTION_PAUSE;
    else if (RESTART_KEYS.has(event.code)) actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    firing = false;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    firing = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    firing = false;
  });

  return {
    /** Normalised thrust vector {x, y}, each in [-1, 1]. */
    thrust() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const [dx, dy] = THRUST_KEYS[code];
        x += dx;
        y += dy;
      }
      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }
      return { x, y };
    },
    /** Mouse position in canvas CSS pixels, relative to the canvas top-left. */
    aim() {
      return { x: mouseX, y: mouseY };
    },
    /** Whether the fire button is held down. */
    firing() {
      return firing;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
