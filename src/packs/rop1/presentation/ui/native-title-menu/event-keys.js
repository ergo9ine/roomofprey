// @ts-check

// host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
export const KEY_TO_ACTION = Object.freeze({
  up: 'up', ArrowUp: 'up', 8: 'up',
  down: 'down', ArrowDown: 'down', 2: 'down',
  left: 'left', ArrowLeft: 'left', 4: 'left',
  right: 'right', ArrowRight: 'right', 6: 'right',
  ok: 'ok', confirm: 'ok', Enter: 'ok', ' ': 'ok', 5: 'ok',
  back: 'back', cancel: 'back', Escape: 'back',
});

/** Map a DOM key/legacy numeric key to a canonical menu key, 'any', or null.
 *
 * TitleFrame_KeyPressed 0x5e1e8 never compares the key code, so after
 * the counter gate ANY key dismisses the splash. Unmapped non-modifier
 * keys therefore map to the 'any' wildcard here (pressKey treats 'any'
 * as 'ok' ONLY in view 'title', changed:false elsewhere, so every other
 * view keeps its exact mapping). Modifier keys stay null (the caller
 * guards chords/editing/composition before routing).
 *
 * Pack 1 (`pack1CodeKeys`, MainActivity.toWipiKey classes.dex code_item
 * 0x3d634) forwards KEYCODE_0..9 as the phone digits '0'..'9', KEYCODE_STAR
 * as '*' (0x2a) and KEYCODE_POUND as '#' (0x23). A numeric keypad digit with
 * NumLock off arrives as Clear/End/Home/PageUp/... (Numpad5 -> key 'Clear'),
 * so its physical code is normalized to the same canonical title key when
 * the typed key is not '*' or '#' (Shift+8 on Digit8 and Shift+3 on Digit3
 * keep their star/pound wildcard, matching keyActionFor):
 * MenuFrame_KeyPressed 0x51ff0 compares ASCII '5' (0x35) and confirms the
 * selected row. Packs 2-6 keep the event.key-only mapping.
 */

/** Pack-1 Shift+digit code-key mapping for keyForEvent, or null. */
function keyForEventPack1Code(/** @type {any} */ ctx) {
  const { event, rawKey } = ctx;
  if (typeof event !== 'object' || rawKey === '*' || rawKey === '#') return null;
  // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
  // key-down (Shift+8/Shift+3); every other shifted digit is its digit.
  const code = typeof event.code === 'string' ? event.code : '';
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (digit && Object.hasOwn(KEY_TO_ACTION, digit[1])) return /** @type {any} */ (KEY_TO_ACTION)[digit[1]];
  return null;
}

export function keyForEvent(/** @type {any} */ event, /** @type {any} */ pack1CodeKeys = false) {
  if (!event) return null;
  const rawKey = typeof event === 'string' ? event
    : typeof event === 'number' ? String(event)
      : event.key;
  if (pack1CodeKeys === true) {
    const codeKey = keyForEventPack1Code({ event, rawKey });
    if (codeKey !== null) return codeKey;
  }
  if (rawKey !== undefined && Object.hasOwn(KEY_TO_ACTION, rawKey)) return /** @type {any} */ (KEY_TO_ACTION)[rawKey];
  if (typeof rawKey !== 'string' || rawKey.length === 0) return null;
  if (rawKey === 'Shift' || rawKey === 'Control' || rawKey === 'Alt' || rawKey === 'Meta') return null;
  return 'any';
}

/**
 * Native DOM keys that reach the delete-popup adapter before ordinary
 * title routing. Pack 1 opts into every key accepted by keyForEvent; this
 * base set remains for Packs 2-6. Callers keep their input guards.
 */

export function isNativeDeleteNoticeKey(/** @type {any} */ event) {
  const key = event?.key;
  return key === '1' || key === '3' || key === '7' || key === '9' || key === '0' || key === '*' || key === '#';
}

/**
 * True when a keydown target natively activates on Enter/Space
 * (focused button/link). Such events must keep native activation and
 * must not ALSO route the owner's selected-row action.
 */

export function isNativeActivatableTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'BUTTON' || name === 'A') return true;
  if (typeof target.closest === 'function') {
    try {
      return target.closest('button, a[href]') !== null && target.closest('button, a[href]') !== undefined;
    } catch {
      return false;
    }
  }
  return false;
}

/** True for text-editing targets where menu keys must not intrude. */
export function isEditingTarget(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const rawName = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.tag === 'string' ? target.tag : '');
  const name = String(rawName).toUpperCase();
  if (name === 'INPUT' || name === 'TEXTAREA' || name === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  if (typeof target.getAttribute === 'function') {
    try {
      if (target.getAttribute('contenteditable') === 'true') return true;
    } catch {
      return false;
    }
  }
  return false;
}
