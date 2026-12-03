// Keyboard and mouse input. Arrows or WASD drive; Space is the handbrake (a sharp drift);
// Enter or a click starts the race and restarts it; P pauses; R restarts after a finish.
// The canvas also takes a click anywhere as "confirm", so the title screen works by mouse.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'brake',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, brake: false };
  const pressed = new Set();
  const onKeyDown = (event) => {
    const action = KEYMAP[event.code];
    if (action) {
      held[action] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter') pressed.add(ACTION_CONFIRM);
    if (event.code === 'KeyP' || event.code === 'Escape') pressed.add(ACTION_PAUSE);
    if (event.code === 'KeyR') pressed.add(ACTION_RESTART);
  };
  const onKeyUp = (event) => {
    const action = KEYMAP[event.code];
    if (action) held[action] = false;
  };
  const onPointer = () => pressed.add(ACTION_CONFIRM);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointer);
  return {
    held,
    /** Actions pressed since the last read; reading clears them. */
    takePressed() {
      const out = [...pressed];
      pressed.clear();
      return out;
    },
  };
}
