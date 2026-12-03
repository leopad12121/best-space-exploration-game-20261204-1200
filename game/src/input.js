// Keyboard and mouse input for VEYRA REACH. Keys are read as a held set; the
// game polls `read()` every step, and one-shot actions (confirm, pause, buy,
// mute, log) are taken with `takeActions()` so a press fires once.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_LOG = 8;
export const ACTION_BUY_1 = 16;
export const ACTION_BUY_2 = 32;
export const ACTION_BUY_3 = 64;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost',
  Space: 'brake',
  KeyE: 'scan',
  KeyH: 'harvest',
  Enter: 'confirm',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
  Tab: 'log',
  Digit1: 'buy1', Digit2: 'buy2', Digit3: 'buy3',
  Numpad1: 'buy1', Numpad2: 'buy2', Numpad3: 'buy3',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, clicked: false };

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (!name) return;
    if (name === 'log' || name === 'brake' || name === 'scan' || name === 'harvest') {
      // Keys the page must not scroll or tab away on.
      event.preventDefault();
    }
    if (event.repeat) return;
    held.add(name);
    if (name === 'confirm') actions |= ACTION_CONFIRM;
    else if (name === 'pause') actions |= ACTION_PAUSE;
    else if (name === 'mute') actions |= ACTION_MUTE;
    else if (name === 'log') actions |= ACTION_LOG;
    else if (name === 'buy1') actions |= ACTION_BUY_1;
    else if (name === 'buy2') actions |= ACTION_BUY_2;
    else if (name === 'buy3') actions |= ACTION_BUY_3;
  }
  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) held.delete(name);
  }
  function onMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, clicked: true };
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouse);

  return {
    /** Held-key state as the world's input shape. */
    read() {
      return {
        thrust: held.has('up') ? 1 : held.has('down') ? -1 : 0,
        turn: held.has('left') ? -1 : held.has('right') ? 1 : 0,
        boost: held.has('boost'),
        brake: held.has('brake'),
        scan: held.has('scan'),
        harvest: held.has('harvest'),
        buy: null,
      };
    },
    /** One-shot actions since the last call; also folds buy keys into input. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Mouse click since the last call (for buttons), in canvas pixels. */
    takeClick() {
      const c = mouse;
      mouse = { x: 0, y: 0, clicked: false };
      return c;
    },
    /** True while the named key is held (for menus that read keys directly). */
    isHeld(name) {
      return held.has(name);
    },
  };
}
