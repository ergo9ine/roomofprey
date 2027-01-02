// @ts-check
/**
 * Bounded native ID0 keyboard helper (browser adapter, no DOM here).
 *
 * Native ID0 keypad table (live contract 0x54598..0x5469c):
 * - Up/-1 or 2, down/-2 or 8, left/-3 or 4, right/-4 or 6 move selection
 *   within 2 columns x 3 rows with no wrap. These are the ORIGINAL phone
 *   codes (0x32 = '2' = up, 0x38 = '8' = down); the browser adapter below
 *   deliberately flips the digit keys to the PC numpad (host convention,
 *   user 2026-09-20: browser '2' = down, '8' = up, commit 01479f0) while
 *   leaving every internal native code untouched.
 * - OK/-5 or ASCII 5 hits the selected region exactly once.
 * - CLR/-16 in popup -1 has no exit/return action (no-op); in popup
 *   0/2/3 it consumes/acknowledges like OK.
 *
 * Browser adapters: arrows, top-row + numpad digits, Enter/Space for OK,
 * Escape for CLR/cancel. Pure; the view owns focus/lifecycle/clock.
 */

/** @param {any} target */
export function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  return false;
}

// S22-01: a literal '#'/'*' produced through Option/AltGr (Alt set, Meta
// clear, no composition) is the phone #/* key, the same altChordHashStar
// rule the room path uses (src/app.js keyActionFor). Every other
// Ctrl/Alt/Meta chord stays guarded. Only the native key normalizer
// (controller.js normalizedNativeKey) and the raw Slate mapper
// (slateKeyAction below) admit this chord; the shared guard below stays
// scoped so legacy callers keep rejecting modifier-produced symbols.
/** @param {any} event */
export function isAltChordHashStar(event) {
  if (!event) return false;
  return (event.key === '#' || event.key === '*')
    && event.altKey === true && event.metaKey !== true && event.isComposing !== true;
}

/** @param {any} event */
export function isGuardedKeyEvent(event) {
  if (!event) return true;
  if (isEditableTarget(event.target)) return true;
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return true;
  if (event.isComposing === true) return true;
  return false;
}

/**
 * 2-col x 3-row bounded move with no wrap; index = row*2+col.
 * @param {number} selected
 * @param {string} direction
 */
export function wallMove(selected, direction) {
  const cur = Number.isInteger(selected) && selected >= 0 && selected <= 5 ? selected : 0;
  const row = (cur / 2) | 0;
  const col = cur % 2;
  let nextRow = row;
  let nextCol = col;
  if (direction === 'up') nextRow = Math.max(0, row - 1);
  else if (direction === 'down') nextRow = Math.min(2, row + 1);
  else if (direction === 'left') nextCol = Math.max(0, col - 1);
  else if (direction === 'right') nextCol = Math.min(1, col + 1);
  else throw new RangeError(`minigame input: direction must be up/down/left/right, got ${direction}`);
  return nextRow * 2 + nextCol;
}

/** @param {any} event @returns {string | null} */
export function digitOf(event) {
  const code = event?.code ?? '';
  const key = event?.key ?? '';
  const m = /^Digit([0-9])$/.exec(code) ?? /^Numpad([0-9])$/.exec(code);
  if (m) return m[1];
  if (/^[0-9]$/.test(key)) return key;
  return null;
}

/** @typedef {{ key: string, code: string }} KeyCodeOf */

/** @param {any} event @returns {KeyCodeOf} */
function keyCodeOf(event) {
  return { key: event?.key ?? '', code: event?.code ?? '' };
}

/** @param {KeyCodeOf} kc */
function isEscapeKey(kc) {
  return kc.key === 'Escape' || kc.code === 'Escape';
}

/** @param {KeyCodeOf} kc */
function isConfirmKey(kc) {
  return kc.key === 'Enter' || kc.key === ' ' || kc.key === 'Spacebar'
    || kc.code === 'Enter' || kc.code === 'Space';
}

const ARROW_NAMES = Object.freeze(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** @type {Readonly<Record<string, string>>} */
const ARROW_DIRECTION = Object.freeze({
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
});

/**
 * Arrow direction in the original alias order (Up, Down, Left, Right;
 * each step accepts either .key or .code), or null when neither matches.
 * @param {KeyCodeOf} kc
 * @returns {string | null}
 */
function arrowDirection(kc) {
  for (const name of ARROW_NAMES) {
    if (kc.key === name || kc.code === name) return ARROW_DIRECTION[name];
  }
  return null;
}

/** Host-convention digit moves: PC numpad 8/2/4/6 (never 5). */
/** @type {Readonly<Record<string, string>>} */
const DIGIT_MOVE_DIRECTION = Object.freeze({
  2: 'down', 8: 'up', 4: 'left', 6: 'right',
});

/** @param {string | null} digit @returns {string | null} */
function digitMoveDirection(digit) {
  if (digit === null) return null;
  return DIGIT_MOVE_DIRECTION[digit] ?? null;
}

/**
 * Map one key event to an ID0 intent. Returns null when unmapped.
 * { kind:'confirm', allowRepeat:false } for OK/5 aliases,
 * { kind:'cancel' } for Escape/CLR,
 * { kind:'move', direction, allowRepeat:true } for arrows/2/4/6/8.
 * Guards (editable/modifier/composition) return null: typing stays typing.
 * @param {any} event
 */
export function wallKeyAction(event) {
  if (isGuardedKeyEvent(event)) return null;
  const kc = keyCodeOf(event);
  if (isEscapeKey(kc)) return { kind: 'cancel' };
  if (isConfirmKey(kc)) return { kind: 'confirm', allowRepeat: false };
  const arrow = arrowDirection(kc);
  if (arrow !== null) return { kind: 'move', direction: arrow, allowRepeat: true };
  const digit = digitOf(event);
  if (digit === '5') return { kind: 'confirm', allowRepeat: false };
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const moveDir = digitMoveDirection(digit);
  if (moveDir !== null) return { kind: 'move', direction: moveDir, allowRepeat: true };
  return null;
}

/**
 * [audit-J1] Map key event to ID1 (Hair dryer / steam) intent.
 * 2/8/4/6 and arrows move mirror cell selection (0..5);
 * 5 / Enter / Space hold heat; Escape cancels.
 * @param {any} event
 */
export function steamKeyAction(event) {
  if (isGuardedKeyEvent(event)) return null;
  const kc = keyCodeOf(event);
  if (isEscapeKey(kc)) return { kind: 'cancel' };
  if (isConfirmKey(kc)) return { kind: 'hold', allowRepeat: false };
  const arrow = arrowDirection(kc);
  if (arrow !== null) return { kind: 'move', direction: arrow, allowRepeat: true };
  const digit = digitOf(event);
  if (digit === '5') return { kind: 'hold', allowRepeat: false };
  const moveDir = digitMoveDirection(digit);
  if (moveDir !== null) return { kind: 'move', direction: moveDir, allowRepeat: true };
  return null;
}

/**
 * [audit-J1] Map key event to ID2 (Puzzle / block slider) intent.
 * Native MiniGame_KeyProc at 0x548b0-0x548c4: keys '1'..'9' map to board cells 0..8;
 * '5' / Enter / Space confirm in popup.
 * @param {any} event
 */
export function puzzleKeyAction(event) {
  if (isGuardedKeyEvent(event)) return null;
  const kc = keyCodeOf(event);
  if (isEscapeKey(kc)) return { kind: 'cancel' };
  if (isConfirmKey(kc)) return { kind: 'confirm', allowRepeat: false };
  const digit = digitOf(event);
  if (digit !== null) {
    const num = Number(digit);
    if (num >= 1 && num <= 9) {
      // S24-06: address the board by PC-numpad position like every other
      // pack-1 digit key (host convention 2026-09-20): 7/8/9 top row, 4/5/6
      // middle, 1/2/3 bottom. Native '1'..'9' stay cells 0..8 in the guest.
      const row = Math.floor((num - 1) / 3);
      const col = (num - 1) % 3;
      return { kind: 'cell', cell: (2 - row) * 3 + col, digit: num, allowRepeat: false };
    }
  }
  return null;
}

/**
 * [audit-J1] Map key event to ID3 (Slate) intent.
 * Native MiniGame_KeyProc at 0x54474:
 * 2/8/4/6 and arrows move selected layer;
 * '*' (42) -> layer 0, '0' (48) -> layer 1, '#' (35) -> layer 2;
 * Escape -> exit.
 * @param {any} event
 */
export function slateKeyAction(event) {
  // S22-01: raw Slate is the explicitly admitted legacy route for the
  // AltGr/Option symbol chord (literal '#' -> phone 35 -> layer 2,
  // MiniGame_KeyProc 0x54540 -> 0x54c38; literal '*' -> phone 42 ->
  // layer 0, 0x5455c -> 0x54b88). Editable targets still stay typing.
  if (!isAltChordHashStar(event) && isGuardedKeyEvent(event)) return null;
  if (isEditableTarget(event?.target)) return null;
  const kc = keyCodeOf(event);
  // S22-K01 rule (1): literal '*'/'#' are the phone's * and # keys on
  // key-down (Shift+8/Shift+3); plain 2/4/6/8 keep their digit moves below.
  // Both literal symbols resolve immediately after the guards, before
  // every physical-code alias (Escape/Enter/Space, arrows, Numpad
  // aliases), so an AltGr '#' that reports code Space or ArrowLeft is
  // still '#' (35 -> layer 2), an AltGr '*' that reports Escape is still
  // '*' (42 -> layer 0), and an AltGr '#' that reports NumpadMultiply
  // is still '#'. MainActivity.toWipiKey DEX 0x3d634: Android 18 -> 35,
  // Android 17 -> 42.
  if (kc.key === '*') return { kind: 'layer', layer: 0, allowRepeat: false };
  if (kc.key === '#') return { kind: 'layer', layer: 2, allowRepeat: false };
  if (isEscapeKey(kc)) return { kind: 'exit' };
  if (isConfirmKey(kc)) return { kind: 'confirm', allowRepeat: false };
  const arrow = arrowDirection(kc);
  if (arrow !== null) return { kind: 'move', direction: arrow, allowRepeat: true };
  if (kc.code === 'NumpadMultiply') return { kind: 'layer', layer: 0, allowRepeat: false };
  if (kc.code === 'NumpadSubtract') return { kind: 'layer', layer: 2, allowRepeat: false };
  const digit = digitOf(event);
  if (digit === '0') return { kind: 'layer', layer: 1, allowRepeat: false };
  const moveDir = digitMoveDirection(digit);
  if (moveDir !== null) return { kind: 'move', direction: moveDir, allowRepeat: true };
  return null;
}

/** @param {any} currentSelectedDigit @returns {number} */
function clampLockDigit(currentSelectedDigit) {
  return Number.isInteger(currentSelectedDigit)
    && currentSelectedDigit >= 0 && currentSelectedDigit <= 2
    ? currentSelectedDigit
    : 0;
}

/**
 * @param {string | null} arrow
 * @param {number} cur
 */
function lockArrowAction(arrow, cur) {
  if (arrow === 'up') return { kind: 'digit', dir: 'up', allowRepeat: true };
  if (arrow === 'down') return { kind: 'digit', dir: 'down', allowRepeat: true };
  if (arrow === 'left') return { kind: 'selectDigit', index: Math.max(0, cur - 1), allowRepeat: true };
  if (arrow === 'right') return { kind: 'selectDigit', index: Math.min(2, cur + 1), allowRepeat: true };
  return null;
}

/** @param {string | null} digit @param {number} cur */
function lockDigitAction(digit, cur) {
  if (digit === '5') return { kind: 'confirm', allowRepeat: false };
  if (digit === '8') return { kind: 'digit', dir: 'up', allowRepeat: true };
  if (digit === '2') return { kind: 'digit', dir: 'down', allowRepeat: true };
  if (digit === '4') return { kind: 'selectDigit', index: Math.max(0, cur - 1), allowRepeat: true };
  if (digit === '6') return { kind: 'selectDigit', index: Math.min(2, cur + 1), allowRepeat: true };
  return null;
}

/**
 * [audit-J1] Map key event to ID 4, 5, 6 (Doorlock) intent.
 * Native MiniGame_KeyProc at 0x547b8:
 * Up/-1/'8' and Down/-2/'2' step digit;
 * Left/-3/'4' and Right/-4/'6' clamp column (0..2, NO WRAPPING!);
 * 5 / Enter / Space confirm.
 * @param {any} event
 * @param {number} [currentSelectedDigit]
 */
export function lockKeyAction(event, currentSelectedDigit = 0) {
  if (isGuardedKeyEvent(event)) return null;
  const kc = keyCodeOf(event);
  if (isEscapeKey(kc)) return { kind: 'cancel' };
  if (isConfirmKey(kc)) return { kind: 'confirm', allowRepeat: false };
  const cur = clampLockDigit(currentSelectedDigit);
  const arrowAction = lockArrowAction(arrowDirection(kc), cur);
  if (arrowAction !== null) return arrowAction;
  const digitAction = lockDigitAction(digitOf(event), cur);
  if (digitAction !== null) return digitAction;
  return null;
}

/**
 * [audit-J1] Unified minigame key action mapper by session ID (0..6).
 * @param {number} id
 * @param {any} event
 * @param {any} [curSnap]
 */
export function minigameKeyAction(id, event, curSnap = null) {
  // The native popup handles OK/CLR before the family's active key map.
  // In particular, 5 must acknowledge an intro before it can hold heat,
  // move a puzzle cell, or exit the slate viewer.
  if ([0, 2, 3].includes(curSnap?.popup)) {
    const popupAction = wallKeyAction(event);
    if (popupAction?.kind === 'confirm' || popupAction?.kind === 'cancel') return popupAction;
  }
  switch (id) {
    case 0:
      return wallKeyAction(event);
    case 1:
      return steamKeyAction(event);
    case 2:
      return puzzleKeyAction(event);
    case 3:
      return slateKeyAction(event);
    case 4:
    case 5:
    case 6:
      return lockKeyAction(event, curSnap?.selectedDigit ?? 0);
    default:
      return wallKeyAction(event);
  }
}

/** Enter/Space on a focused button uses native activation (no double hit). @param {any} event */
export function isButtonActivationKey(event) {
  const key = event?.key ?? '';
  const code = event?.code ?? '';
  const isEnter = key === 'Enter' || code === 'Enter';
  const isSpace = key === ' ' || key === 'Spacebar' || code === 'Space';
  if (!isEnter && !isSpace) return false;
  const tag = String(event?.target?.tagName ?? '').toUpperCase();
  return tag === 'BUTTON' || tag === 'A' || event?.target?.role === 'button';
}
