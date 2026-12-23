import test from "node:test";
import assert from "node:assert/strict";
import { inUse, readGamepads, textButtons } from "../public/gamepad.js";

const pad = (pressed, axes = [0, 0, 0, 0]) =>
  ({ connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })) });

test("the standard mapping becomes the engine's button bits", () => {
  assert.equal(readGamepads([null, null]), null);
  // cross, circle, square, triangle, L, R, start, select, up, down, left, right
  const order = [0, 1, 2, 3, 4, 5, 9, 8, 12, 13, 14, 15];
  order.forEach((index, bit) => assert.equal(readGamepads([pad([index])]).buttons, 1 << bit));
  assert.equal(readGamepads([pad([0]), null, pad([1])]).buttons, 3);
  assert.deepEqual(readGamepads([pad([], [.5, -1, 0, .25])]), { buttons: 0, left: [.5, -1], right: [0, .25] });
});

test("a drifting stick is not the player", () => {
  assert.equal(inUse(readGamepads([pad([], [.05, -.1, 0, 0])])), false);
  assert.equal(inUse(readGamepads([pad([], [0, 0, 0, .5])])), true);
});

test("cross and circle answer a text once, and the game sees nothing until they are released", () => {
  const read = textButtons();
  const step = (buttons, editing) => {
    const { state, answer } = read({ buttons, left: [0, 0], right: [0, 0] }, editing);
    return [state.buttons, answer];
  };
  assert.deepEqual(step(1, false), [1, undefined]); // opens the field
  assert.deepEqual(step(1, true), [0, undefined]); // still held: not an answer
  assert.deepEqual(step(0, true), [0, undefined]);
  assert.deepEqual(step(2, true), [0, false]);
  assert.deepEqual(step(2, false), [0, undefined]);
  assert.deepEqual(step(0, false), [0, undefined]);
  assert.deepEqual(step(1, false), [1, undefined]);
});
