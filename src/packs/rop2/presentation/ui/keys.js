// @ts-check
/* Pack-2 (RoP2) native phone key table + the browser keyboard mapping.
 *
 * NATIVE KEY CODES (libroomofprey2.arm32, the WIPI codes every *_KeyPressed
 * reads — GameFrame_KeyProc @0x44d3c `add r3,r0,#0x10` jump table over
 * -16..57, MenuFrame_isOkKey @0x6132c, MenuFrame_keyUpDown @0x616e0,
 * MenuFrame_keyLeftRight @0x612f4, MenuFrame_isCancelKey @0x61340):
 *   UP -1 / '2' 0x32   DOWN -2 / '8' 0x38   LEFT -3 / '4' 0x34
 *   RIGHT -4 / '6' 0x36   OK -5 / '5' 0x35   CLR -16
 *   '0'..'9' 0x30..0x39   '*' 0x2a   '#' 0x23
 *   NOKEY -9999 — the empty `_iKeyCode` latch (@0x640dc `mvn #0x2700; sub #0xe`).
 *
 * HOW A KEY REACHES THE GUEST (v4 APK host; v6 delivery/touch derivation pending W3/W5): MainActivity.dispatchKeyEvent
 * (classes.dex code_off 0x3ce2c) keeps VOLUME_UP/DOWN (24/25) for Android,
 * converts every other key with MainActivity.toWipiKey (code_off 0x3cef8,
 * table below; 0 = not a phone key → Activity.dispatchKeyEvent) and queues
 * NativeBridge.key(ACTION_DOWN ? 2 : 3, wipi, repeatCount) on the GL thread.
 * The guest's onHandleEvent @0x2e644 routes type 2 → MainFrame_KeyPressed
 * @0x5b834 (nBASE_KeyPressed) and type 3 → MainFrame_KeyReleased @0x5b85c
 * (nBASE_KeyReleased); auto-repeat downs arrive as further presses. Touch
 * (GameSurface.onTouchEvent code_off 0x3c4b8): DOWN/POINTER_DOWN → 0x13
 * PointPress, UP/POINTER_UP/CANCEL → 0x14 PointRelease, MOVE → 0x15 (ignored).
 *
 * KEY RELEASE (nBASE_KeyReleased, set per frame by MainFrame_ElementAt
 * @0x5b980 r3): only TWO frames install a release handler —
 * GameFrame_SetElementFunc @0x43368 → GameFrame_KeyReleased @0x45068 and
 * MiniGame_SetElementFunc @0x67d80 → MiniGame_KeyReleased @0x64104. Every
 * other frame (EventMgr dialogue/select/popup @0x39be8, GameMenu and all its
 * leaves, QuickMenu, QuikSave, title/menu frames, OptMenu, Collection, …)
 * installs MainFrame_NullKey @0x5b888 (`bx lr`). Touch release is inert
 * everywhere: every element's PointRelease is MainFrame_NullPoint @0x5b88c
 * (MainFrame_PointElementAt @0x5b910) or setTouchReleaseTime @0x5be90
 * (`bx lr`) — a touch never releases a latched key.
 *
 * BROWSER MAPPING (the browser has no phone keypad; this is the port's only
 * stand-in, documented here once):
 *   ArrowUp/Down/Left/Right → -1/-2/-3/-4   (KEYCODE_DPAD_* 19..22)
 *   Enter                   → -5            (KEYCODE_ENTER 66 / DPAD_CENTER 23)
 *   Escape, Backspace       → -16           (KEYCODE_BACK 4 — no browser back key)
 *   '0'..'9'                → 0x30..0x39    (KEYCODE_0..9 7..16)
 *   '*'                     → 0x2a          (KEYCODE_STAR 17)
 *   '#'                     → 0x23          (KEYCODE_POUND 18)
 *   anything else           → not a phone key (toWipiKey 0): never consumed.
 * Host convention (user 2026-09-20, PC numpad 789/456/123): where a digit
 * is READ AS A DIRECTION the browser '8' is UP and '2' is DOWN — the phone
 * keypad had them the other way ('2' = 0x32 = UP). `numpad: true` swaps
 * exactly those two digits; digit-reading owners (Digi/Timing pads, the
 * literal '0' quicksave) take the literal code (`numpad: false`).
 */

export const ROP2_NOKEY = -9999;

export const ROP2_KEY = Object.freeze({
  UP: -1, DOWN: -2, LEFT: -3, RIGHT: -4, OK: -5, CLR: -16,
  STAR: 0x2a, HASH: 0x23,
  NUM0: 0x30, NUM1: 0x31, NUM2: 0x32, NUM3: 0x33, NUM4: 0x34,
  NUM5: 0x35, NUM6: 0x36, NUM7: 0x37, NUM8: 0x38, NUM9: 0x39,
});

/* MainActivity.toWipiKey (v4 classes.dex code_off 0x3cef8; v6 site pending W3): `if key==4 → -16;
 *  if key==66 → -5; packed-switch 7..23` — [android KEYCODE, WIPI code]. */
export const ROP2_ANDROID_TO_WIPI = Object.freeze([
  [4, -16], // KEYCODE_BACK
  [66, -5], // KEYCODE_ENTER
  [7, 0x30], [8, 0x31], [9, 0x32], [10, 0x33], [11, 0x34],
  [12, 0x35], [13, 0x36], [14, 0x37], [15, 0x38], [16, 0x39], // KEYCODE_0..9
  [17, 0x2a], // KEYCODE_STAR
  [18, 0x23], // KEYCODE_POUND
  [19, -1], [20, -2], [21, -3], [22, -4], // KEYCODE_DPAD_UP/DOWN/LEFT/RIGHT
  [23, -5], // KEYCODE_DPAD_CENTER
].map((pair) => Object.freeze(pair)));

/* Native WIPI code for a browser KeyboardEvent.key, or null (not a phone
 *  key). `numpad`: swap browser '2'/'8' for a direction-reading owner. */
/**
 * @param {string} key
 * @param {{ numpad?: boolean }} [options]
 * @returns {number | null}
 */
export function rop2NativeKeyForBrowserKey(key, { numpad = false } = {}) {
  if (key === 'ArrowUp') return ROP2_KEY.UP;
  if (key === 'ArrowDown') return ROP2_KEY.DOWN;
  if (key === 'ArrowLeft') return ROP2_KEY.LEFT;
  if (key === 'ArrowRight') return ROP2_KEY.RIGHT;
  if (key === 'Enter') return ROP2_KEY.OK;
  if (key === 'Escape' || key === 'Backspace') return ROP2_KEY.CLR;
  if (key === '*') return ROP2_KEY.STAR;
  if (key === '#') return ROP2_KEY.HASH;
  if (typeof key === 'string' && key.length === 1 && key >= '0' && key <= '9') {
    if (numpad && key === '8') return ROP2_KEY.NUM2; // browser 8 = UP (phone '2')
    if (numpad && key === '2') return ROP2_KEY.NUM8; // browser 2 = DOWN (phone '8')
    return 0x30 + Number(key);
  }
  return null;
}

/* The named intent a direction/OK-reading owner (menus, title, select,
 *  GameFrame) derives from a native code: UP -1/'2', DOWN -2/'8', LEFT
 *  -3/'4', RIGHT -4/'6', OK -5/'5' (MenuFrame_isOkKey @0x6132c), CLR -16;
 *  every other phone key keeps its literal glyph ('0','1','3','7','9','*','#'). */
/**
 * @param {number} code
 * @returns {string | null}
 */
export function rop2KeyIntent(code) {
  switch (code) {
    case ROP2_KEY.UP: case ROP2_KEY.NUM2: return 'up';
    case ROP2_KEY.DOWN: case ROP2_KEY.NUM8: return 'down';
    case ROP2_KEY.LEFT: case ROP2_KEY.NUM4: return 'left';
    case ROP2_KEY.RIGHT: case ROP2_KEY.NUM6: return 'right';
    case ROP2_KEY.OK: case ROP2_KEY.NUM5: return 'OK';
    case ROP2_KEY.CLR: return 'CLR';
    case ROP2_KEY.STAR: return '*';
    case ROP2_KEY.HASH: return '#';
    default:
      if (Number.isInteger(code) && code >= 0x30 && code <= 0x39) return String.fromCharCode(code);
      return null;
  }
}

/* Browser key → named intent under the host numpad convention (browser
 *  '8' = up, '2' = down). null = not a phone key. */
/**
 * @param {string} key
 * @returns {string | null}
 */
export function rop2BrowserKeyIntent(key) {
  const code = rop2NativeKeyForBrowserKey(key, { numpad: true });
  return code === null ? null : rop2KeyIntent(code);
}

/* GameFrame_isDirectionKey @0x42a18: -1..-4 and '2','4','6','8'. */
/**
 * @param {number} code
 * @returns {boolean}
 */
export function rop2IsDirectionKey(code) {
  return code === -1 || code === -2 || code === -3 || code === -4
    || code === 0x32 || code === 0x34 || code === 0x36 || code === 0x38;
}
