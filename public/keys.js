// The key name the game reads for a browser key, as Unity's input does on Windows (measured on the
// original game with an AZERTY layout): letters follow the layout, the number row is a digit whatever
// it types (& is 1), keypad keys are never digits, and Ctrl+letter still counts as the letter.
export function gameKey(event) {
  const digit = /^Digit([0-9])$/.exec(event.code);
  if (digit) return digit[1];
  if (event.code.startsWith("Numpad")) return "keypad";
  return event.key;
}
