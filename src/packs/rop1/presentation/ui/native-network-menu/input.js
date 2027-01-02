// @ts-check
import { NETWORK_RETURN_SELECTION, NETWORK_RETURN_BGM, NETWORK_RANK_USE_TYPE } from './shared.js';

const VALID_KEYS = Object.freeze(['left', 'right', 'ok', 'back']);

export function assertKey(/** @type {any} */ key) {
  if (!VALID_KEYS.includes(key)) throw new RangeError(`native-network-menu: unknown key ${String(key)}`);
  return key;
}

/** Normalize canonical keys and native/ASCII numeric codes. */
export function normalizeNetworkKey(/** @type {any} */ key) {
  if (typeof key === 'string') return assertKey(key);
  if (key === -5 || key === 5) return 'ok';
  if (key === -3 || key === 4) return 'left';
  if (key === -4 || key === 6) return 'right';
  if (key === -16) return 'back';
  if (key === -1 || key === 2 || key === -2 || key === 8) return null;
  return null;
}

/** @type {any} */
const KEY_TO_ACTION = Object.freeze({
  ArrowLeft: 'left', 4: 'left',
  ArrowRight: 'right', 6: 'right',
  Enter: 'ok', ' ': 'ok', 5: 'ok',
  Escape: 'back',
});

/**
 * Map a DOM key/legacy numeric key to a canonical menu key or null.
 *
 * Pack 1 (`pack1CodeKeys`, MainActivity.toWipiKey classes.dex code_item
 * 0x3d634) forwards KEYCODE_4/5/6 as the phone digits '4'/'5'/'6'
 * (0x34/0x35/0x36), KEYCODE_DPAD_LEFT/RIGHT as -3/-4 and KEYCODE_BACK as
 * -16. A numeric keypad digit with NumLock off arrives as Clear/End/Home/
 * PageUp (Numpad5 -> key 'Clear'), and a non-US layout can type a non-digit
 * key on the same physical key, so the physical event.code is normalized to
 * the phone digit when the typed key is not the native '*'/'#' wildcard.
 * NetMenu_KeyPressed 0x5939c accepts -3/0x34 and -4/0x36 to toggle
 * _iNetworkSel 0x8f960 and -5/0x35 to confirm (0x593f4..0x593fc,
 * 0x5946c..0x594a8). Packs 2-6 keep the event.key-only mapping.
 */

export function keyForEvent(/** @type {any} */ event, /** @type {any} */ pack1CodeKeys = false) {
  if (!event) return null;
  if (pack1CodeKeys === true && typeof event === 'object'
    && event.key !== '*' && event.key !== '#') {
    // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
    // key-down (Shift+8/Shift+3); the digit codes below keep their actions.
    const code = typeof event.code === 'string' ? event.code : '';
    const digit = /^(?:Digit|Numpad)([456])$/.exec(code);
    if (digit) return KEY_TO_ACTION[digit[1]];
    if (code === 'ArrowLeft') return 'left';
    if (code === 'ArrowRight') return 'right';
    if (code === 'Escape') return 'back';
  }
  if (Object.hasOwn(KEY_TO_ACTION, event.key)) return KEY_TO_ACTION[event.key];
  return null;
}

/** True when a keydown target natively activates on Enter/Space. */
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

export function returnMainIntent(/** @type {any} */ reason) {
  return Object.freeze({
    type: 'return-main',
    selection: NETWORK_RETURN_SELECTION,
    restoreBgm: NETWORK_RETURN_BGM,
    reason,
  });
}

export function offlineResultIntent(/** @type {any} */ from) {
  return Object.freeze({
    type: 'offline-result',
    from,
    networkType: NETWORK_RANK_USE_TYPE,
    sentRequest: false,
    charged: false,
  });
}

export const PAINT_STARTED_AT = Symbol('nativeNetworkMenuPaintStartedAt');

export const PACK1_CONNECT_TIMER_MS = 100;

export const PACK1_TIMER_EARLY_ADMIT_MS = 10;

export const PACK1_CONNECT_TIMEOUT_MS = 60000;

export const PACK1_CONNECT_RENDER_FALLBACK = 2;

/**
 * Approved ROP1-B09: connecting keeps the native key lock except Back, which
 * uses the ordinary ranking return. Strict-original restores the native lock
 * for every key (the offline bridge never reports failure).
 */

export function connectingKeyAllowed(/** @type {any} */ action, /** @type {any} */ policy) {
  if (action !== 'back') return false;
  if (!policy.isEnabled('ROP1-B09')) return false;
  policy.patchFired({
    id: 'ROP1-B09',
    site: 'nativeNetworkMenu.pressKey.connectingBack',
    detail: { netState: 3 },
  });
  return true;
}
