// The engine's button bits (`ngu_gamepad` in its docs/ENGINE-API.md), in the order of the browser's standard mapping.
const CROSS = 1, CIRCLE = 2;
const bits = { 0: CROSS, 1: CIRCLE, 2: 4, 3: 8, 4: 16, 5: 32, 8: 128, 9: 64, 12: 256, 13: 512, 14: 1024, 15: 2048 };

/** The state of every connected gamepad together: any of them plays, like in the PC window. Null without one. */
export function readGamepads(pads) {
  const state = { buttons: 0, left: [0, 0], right: [0, 0] };
  let found = false;
  for (const pad of pads) {
    if (!pad?.connected) continue;
    found = true;
    for (const [index, bit] of Object.entries(bits)) if (pad.buttons[index]?.pressed) state.buttons |= bit;
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
    if (lx || ly) state.left = [lx, ly];
    if (rx || ry) state.right = [rx, ry];
  }
  return found ? state : null;
}

/** Whether the player touches it: a stick at rest is never exactly at zero. */
export const inUse = ({ buttons, left, right }) => buttons !== 0 || [...left, ...right].some(v => Math.abs(v) > .22);

/**
 * While the page edits a text, cross applies it and circle cancels it, and the game sees released buttons until the player
 * lets go, so closing the text does not also click in the game.
 */
export function textButtons() {
  let previous = 0, waiting = false;
  return (state, editing) => {
    const edge = state.buttons & ~previous;
    previous = state.buttons;
    if (editing) waiting = true;
    else if (waiting && !state.buttons) waiting = false;
    const answer = editing && edge & CROSS ? true : editing && edge & CIRCLE ? false : undefined;
    return { state: waiting ? { buttons: 0, left: [0, 0], right: [0, 0] } : state, answer };
  };
}
