/** Native phone-key gate for host "any key" owners (Pack 1).
 *
 * MainActivity.toWipiKey (v6 classes.dex code_off 0x3d634) returns a
 * nonzero WIPI code only for these Android key codes:
 *   KEYCODE_BACK 4            -> -16 (CLR)
 *   KEYCODE_ENTER 66          -> -5  (OK)
 *   KEYCODE_0..9 7..16        -> '0'..'9'
 *   KEYCODE_STAR 17           -> '*'
 *   KEYCODE_POUND 18          -> '#'
 *   KEYCODE_DPAD_UP/DOWN/LEFT/RIGHT 19..22 -> -1..-4
 *   KEYCODE_DPAD_CENTER 23    -> -5
 * Every other key code returns 0. MainActivity.dispatchKeyEvent
 * (code_off 0x3d574) calls queueKey only when toWipiKey returns nonzero;
 * otherwise it falls through to Activity.dispatchKeyEvent (0x3d5b6), so
 * an unmapped hardware key never reaches any guest owner.
 *
 * The browser has no phone keypad; the host keyboard map stands in with
 * arrows (DPAD), Enter/Space (ENTER/CENTER), Escape (BACK), the digit
 * row/numpad 0-9, '*' and '#'. Q/F5/Backspace/Tab/Delete, letters and
 * browser chrome keys have no Android phone equivalent and stay home.
 */
export function isPhoneKeyEvent(event) {
  if (!event || typeof event !== 'object') return false;
  const key = typeof event.key === 'string' ? event.key : '';
  const code = typeof event.code === 'string' ? event.code : '';
  if (key === 'Enter' || code === 'Enter' || code === 'NumpadEnter') return true;
  if (key === 'Escape' || code === 'Escape') return true;
  if (key === ' ' || code === 'Space') return true;
  if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') return true;
  if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') return true;
  // S22-K01 rule (1): the literal '#'/'*' characters are the phone's #/* keys
  // on key-down (Shift+3/Shift+8); the plain 3/8 keys keep their digits.
  if (key === '*' || code === 'NumpadMultiply') return true;
  if (key === '#' || code === 'NumpadSubtract') return true;
  if (/^[0-9]$/.test(key)) return true;
  if (/^(?:Digit|Numpad)[0-9]$/.test(code)) return true;
  return false;
}

/**
 * Canonical phone digit of one key event (MainActivity.toWipiKey DEX 0x3d634
 * maps Android KEYCODE_0..9 to WIPI '0'..'9'). The physical Digit/Numpad code
 * wins over event.key, so a numpad digit that the browser reports as
 * ArrowDown/ArrowLeft/... because NumLock is off is still its phone digit, and
 * a digit row key whose .key changed with Shift is still its digit. Returns
 * null when the event is not a phone digit.
 *
 * The caller must classify the literal '#'/'*' characters as the phone symbol
 * keys first (S22-K01 rule (1)); this helper only resolves digits.
 */
export function phoneDigitOf(event) {
  if (!event || typeof event !== 'object') return null;
  const code = typeof event.code === 'string' ? event.code : '';
  const key = typeof event.key === 'string' ? event.key : '';
  const match = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (match) return match[1];
  if (/^[0-9]$/.test(key)) return key;
  return null;
}
