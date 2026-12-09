import assert from "node:assert/strict";
import test from "node:test";
import { gameKey } from "../public/keys.js";

test("keys reach the game as in the original on AZERTY and QWERTY", () => {
  const cases = [
    [{ code: "KeyQ", key: "a" }, "a"],            // AZERTY: the key labelled A is A
    [{ code: "KeyW", key: "z" }, "z"],
    [{ code: "KeyA", key: "Q" }, "Q"],            // with Shift
    [{ code: "Digit1", key: "&" }, "1"],          // AZERTY number row without Shift
    [{ code: "Digit0", key: "à" }, "0"],
    [{ code: "Digit1", key: "!" }, "1"],          // QWERTY with Shift
    [{ code: "Numpad1", key: "1" }, "keypad"],    // the keypad is not the number row
    [{ code: "ArrowRight", key: "ArrowRight" }, "ArrowRight"],
    [{ code: "ShiftLeft", key: "Shift" }, "Shift"],
  ];
  for (const [event, expected] of cases) assert.equal(gameKey(event), expected, JSON.stringify(event));
});
