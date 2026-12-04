// Keyboard input for VEYRA REACH. One live set of pressed codes, plus a
// queue of keys pressed since the last frame (so a tap is never missed
// between frames). The page also blocks the browser's own handling of the
// game keys (space scrolling, tab focus) while playing.
export function createInput() {
  const keys = new Set();
  const pressed = [];
  const input = {
    keys,
    pressed,
    attach() {
      window.addEventListener('keydown', (e) => {
        if (GAME_KEYS.has(e.code)) e.preventDefault();
        if (!e.repeat) {
          keys.add(e.code);
          pressed.push(e.code);
        }
      });
      window.addEventListener('keyup', (e) => {
        keys.delete(e.code);
      });
      window.addEventListener('blur', () => {
        keys.clear();
      });
    },
    // Keys tapped since the last call, oldest first.
    takePressed() {
      const out = pressed.splice(0, pressed.length);
      return out;
    },
    clear() {
      keys.clear();
      pressed.length = 0;
    },
  };
  return input;
}

export const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
  'KeyE', 'KeyH', 'KeyP', 'KeyM', 'KeyR',
  'Digit1', 'Digit2', 'Digit3', 'Enter', 'Escape', 'Tab',
]);
