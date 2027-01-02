// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — key action mapping, context filters and combine/hash routing.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  isEditingTarget,
  isNativeActivatableTarget,
} from '../../presentation/ui/native-title-menu.js';
import {
  screenOf,
  pausedOf,
  haltedOf,
  packIdOf,
  activePackId,
  ownerOf,
  laneFn,
  firePatchFor,
  isEditableKeyTarget,
  MINIMAP_CONSUMED_ACTIONS,
  IME_ACTIONS,
  LETTER_ACTIONS,
} from './shared.js';

/** @param {string} action @param {boolean} [allowRepeat] @returns {any} */
export function actionResult(action, allowRepeat = false) {
  return { action, allowRepeat };
}

/** @param {any} event @returns {boolean} */
export function isEnterOrSpace(event) {
  const key = event.key ?? '';
  const code = event.code ?? '';
  return key === 'Enter' || key === ' ' || code === 'Enter' || code === 'Space';
}

/** @param {string} action @returns {boolean} */
export function isDirectionAction(action) {
  return action === 'left' || action === 'right' || action === 'up' || action === 'down';
}

/**
 * Native numeric keypad (GMenuFrame 0x3b26c + EventMgr_KeyPressed 0x37a04):
 * host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
 * 2/4/6/8 move (2 down, 8 up, 4 left, 6 right, held repeat), 5 confirm, 7 character file, 9 keyword file,
 * 0 quick save, 1 cursor/actor reset, 3 item-cursor cycle. Both Digit and
 * Numpad codes map; event.key digits are the fallback. Reference keys 7/9
 * stay available while a choice pends (see keyContextAllows).
 *
 * Browser aliases (explicit host additions, NOT native evidence): arrows
 * move, Enter/Space confirm, I inventory, T transfer, C characters,
 * M sound, F fullscreen. Physical event.code is checked first so Korean
 * IME (event.key=ㅡ/ㄹ/ㅑ/ㅅ/ㅊ) still triggers letter aliases.
 * `*` minimap keeps its host capability; `#` is the native EventMgr
 * skip key (EventMgr_KeyPressed 0x379ac..0x379c4 sets _bSkipEvent unless
 * a popup shows): it maps here by event.key only and must never fall
 * through to Digit3 item-cycle. Pack 1 also accepts the NumpadSubtract
 * physical code as the same '#' phone key (one KEYCODE_POUND -> 35).
 * Returns { action, allowRepeat } or null when the key must be ignored.
 * `release: true` is the physical UP route (see keyup below): the native
 * bridge maps UP with toWipiKey only and never applies the DOWN guards.
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
export function keyActionFor(event, options = {}) {
  return keyActionForHost(null, event, options);
}

/**
 * Lane-bound key mapping (reads the active pack for the #/* and Numpad
 * aliases); the exported form passes a null host.
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
export function keyActionForHost(c, event, options = {}) {
  if (!event) return null;
  const opts = options ?? {};
  const release = opts.release === true;
  if (!release && !keyDownAdmitted(c, event, opts.nativeMenuConfirm === true)) return null;
  return keyActionForKey(c, event);
}

/**
 * DOWN-phase native guards: modifier/IME/editing/focused-button activation.
 * @param {any} c
 * @param {any} event
 * @param {boolean} nativeMenuConfirm
 * @returns {boolean}
 */
export function keyDownAdmitted(c, event, nativeMenuConfirm) {
  // S05-02: MainActivity.dispatchKeyEvent (DEX 0x3d574) never reads the
  // meta state and toWipiKey (0x3d634) maps KEYCODE_POUND 18 -> 35, so an
  // AltGr/Option '#'/'*' produced through AltGr (Ctrl+Alt) or Option (Alt) is
  // the phone #/* key. Pack 1 accepts that chord (Alt set, Meta clear).
  if (altChordHashStar(c, event)) return true;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return false;
  if (isEditableKeyTarget(event.target)) return false;
  return !enterSpaceActivatesFocusedControl(event, nativeMenuConfirm);
}

/** @param {any} c @param {any} event @returns {boolean} */
export function altChordHashStar(c, event) {
  return packIdOf(c) === 1 && (event.key === '#' || event.key === '*')
    && event.altKey === true && event.metaKey !== true && event.isComposing !== true;
}

/**
 * Enter/Space on a focused button/link keeps native activation.
 * @param {any} event
 * @param {boolean} nativeMenuConfirm
 * @returns {boolean}
 */
export function enterSpaceActivatesFocusedControl(event, nativeMenuConfirm) {
  if (nativeMenuConfirm) return false;
  if (!isEnterOrSpace(event)) return false;
  const active = event.activeElement ?? (typeof document !== 'undefined' ? document.activeElement : null);
  const activeTag = String(active?.tagName ?? '').toUpperCase();
  return activeTag === 'BUTTON' || activeTag === 'A' || active?.role === 'button';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
export function keyActionForKey(c, event) {
  const key = event.key ?? '';
  const code = event.code ?? '';
  if (isEnterOrSpace(event)) return actionResult('confirm');
  // Literal '*' (native minimap toggle) wins over Digit8 mapping: Shift+8
  // reports key '*' on code Digit8. Literal '#' (Shift+3) is the native
  // EventMgr skip key (0x379ac..0x379c4): it maps by event.key only and
  // must never fall through to Digit3 item-cycle.
  if (key === '*' || code === 'NumpadMultiply') return actionResult('minimap');
  if (key === '#' || (packIdOf(c) === 1 && code === 'NumpadSubtract')) return actionResult('skip');
  const digit = digitKeyOf(key, code);
  if (digit !== null) return digitAction(digit);
  const letter = actionForLetterKey(code, key);
  return letter !== null ? letter : actionForNavigationKey(key, code);
}

/** @param {string} key @param {string} code @returns {string | null} */
export function digitKeyOf(key, code) {
  const match = /^Digit([0-9])$/.exec(code) ?? /^Numpad([0-9])$/.exec(code);
  if (match) return match[1];
  return /^[0-9]$/.test(key) ? key : null;
}

/** @param {string} digit @returns {any} */
export function digitAction(digit) {
  switch (digit) {
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    case '2': return actionResult('down', true);
    case '4': return actionResult('left', true);
    case '6': return actionResult('right', true);
    case '8': return actionResult('up', true);
    case '5': return actionResult('confirm');
    case '7': return actionResult('chars');
    case '9': return actionResult('keywords');
    case '0': return actionResult('quicksave');
    case '1': return actionResult('cursor-reset');
    case '3': return actionResult('cycle-item');
    default: return null;
  }
}

/** @param {string} code @param {string} key @returns {any} */
export function actionForLetterKey(code, key) {
  const codeLetter = /^Key([A-Z])$/.exec(code ?? '');
  if (codeLetter) {
    const byCode = LETTER_ACTIONS.get(codeLetter[1]);
    if (byCode) return actionResult(byCode);
  }
  const byKey = LETTER_ACTIONS.get(typeof key === 'string' ? key.toUpperCase() : '');
  if (byKey) return actionResult(byKey);
  const byIme = IME_ACTIONS.get(key);
  return byIme ? actionResult(byIme) : null;
}

/** @param {string} key @param {string} code @returns {any} */
export function actionForNavigationKey(key, code) {
  if (key === 'Escape' || code === 'Escape') return actionResult('cancel');
  if (key === 'ArrowLeft' || code === 'ArrowLeft') return actionResult('left', true);
  if (key === 'ArrowRight' || code === 'ArrowRight') return actionResult('right', true);
  if (key === 'ArrowUp' || code === 'ArrowUp') return actionResult('up', true);
  if (key === 'ArrowDown' || code === 'ArrowDown') return actionResult('down', true);
  return null;
}

/**
 * Context gate for a mapped key action. The 전달 chooser is modal: only
 * cancel escapes it, so arrows/confirm/menu keys never operate gameplay
 * beneath it. Reference keys 7/9 (chars/keywords) stay usable while a
 * blocking choice pends (native RDI6 row49) without answering it; cancel
 * is always allowed through (it no-ops unless a draft/arming exists, or
 * the Pack-1 room opens the notebook).
 * @param {string} action
 * @param {any} [options]
 * @returns {boolean}
 */
export function keyContextAllows(action, { transferOpen = false, selecting = false, minimapOpen = false } = {}) {
  if (minimapOpen) {
    // Modal owns input: toggle/close plus chrome keys only; every
    // underlying pointer/keyboard target stays blocked.
    return action === 'minimap' || action === 'cancel' || action === 'sound' || action === 'fullscreen';
  }
  if (transferOpen) return action === 'cancel';
  if (selecting) return action === 'chars' || action === 'keywords' || action === 'cancel';
  return true;
}

/**
 * While the minimap modal owns input, consume the browser defaults of the
 * modal-owned keys so blocked arrows/Space never scroll the page. Close keys
 * (Escape, `*`) and blocked keys (arrows, confirm) are consumed; chrome keys
 * (sound/fullscreen) keep their defaults. Editable/modifier guards already
 * live in `keyActionFor` (null mapping never reaches here). Pure.
 * @param {string} action
 * @returns {boolean}
 */
export function minimapModalPreventDefault(action) {
  return MINIMAP_CONSUMED_ACTIONS.includes(action);
}

/**
 * Native item-menu notice key decision (pure).
 *
 * Original basis `.analysis/opencode/native-common-notice-contract.md`:
 * - Item general notice: common primitive `keyPressPopupMsg`
 *   0x51734..51778 consumes every delivered key but only native OK
 *   (-5/ASCII 5) closes; `ItemMenu_KeyPressed` 0x4b228..4b2a8 calls it
 *   first. Keyboard cancel is therefore consumed, never acknowledgment.
 * - Armed combine instruction (item state2 wrapper 0x4b228..4b2a8):
 *   after common handling the wrapper forces OK a second time, then
 *   continues to `keyPressed_SelectMerger` with the SAME original key.
 *   Every other delivered native key (numeric 7/9/0/1/3, I/T/C tab keys,
 *   minimap, arrows) therefore closes the instruction; the merge selector
 *   then ignores non-navigation keys (no-op) without leaking to
 *   character/keyword/save/gameplay owners.
 *
 * Guard discipline: `keyActionFor` null (editable/modifier/IME/chrome,
 * focused-button native Enter/Space activation) never reaches here, so
 * this helper only classifies delivered mapped actions. Returns:
 * - null: no pending notice-kind decision (normal menu handling).
 * - 'consume': consume without acknowledgment (save-saving every key;
 *   general cancel/other keys).
 * - 'ack-once': acknowledge exactly once via `nativeMenu.confirm()`
 *   (general confirm; completed save any key; combine other native keys).
 * - 'ack-confirm' / 'ack-cancel' / 'ack-move': combine same-input
 *   confirm/cancel/arrow continuations after the single acknowledgment.
 * @param {string | null} noticeKind
 * @param {string} mappedAction
 * @param {any} [host] lane context or PatchPolicy for B128 gating
 * @returns {string | null}
 */
export function itemNoticeKeyDecision(noticeKind, mappedAction, host = null) {
  if (noticeKind === 'save-saving') return 'consume';
  if (noticeKind === 'save-done') return 'ack-once';
  if (noticeKind === 'general') return mappedAction === 'confirm' ? 'ack-once' : 'consume';
  if (noticeKind !== 'combine-instruction') return null;
  return combineInstructionDecision(host, mappedAction);
}

/**
 * Combine-instruction key continuation classification.
 * @param {any} host
 * @param {string} action
 * @returns {string}
 */
export function combineInstructionDecision(host, action) {
  // S11-V01: CLR (cancel) falls through to keyPressed_SelectMerger 0x4b5d8 0x4b5f8 (setPopupMsg 0,15 + closeItemPopupList); other keys keep B128 ack-once.
  if (action === 'cancel') {
    const pack1 = host ? packIdOf(host) === 1 : activePackId() === 1;
    firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.cancel', { action, pack1 });
    return pack1 ? 'ack-cancel' : 'ack-once';
  }
  // Approved ROP1-B128 (S11-01, round 14): dismissing the combine instruction only closes it (ack-once); direction keys keep native cursor move.
  if (isDirectionAction(action)) {
    firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.ackMove', { action });
    return 'ack-move';
  }
  firePatchFor(host, 'ROP1-B128', 'itemNoticeKeyDecision.ackOnce', { action });
  return 'ack-once';
}

/**
 * Guarded raw `#` (ASCII35) route for the armed combine instruction.
 *
 * `keyActionFor` deliberately leaves `#` unmapped (no verified collision
 * overlay may claim it, and it must never fall through to Digit3
 * item-cycle), so the document adapter calls this BEFORE the mapping
 * null-return while the genuine open item combine-instruction owns input.
 * Original basis: the state2 wrapper 0x4b228..4b2a8 closes the instruction
 * for every delivered native keypad key before continuing to
 * `keyPressed_SelectMerger` with the same key; ASCII35 is such a native
 * key, and the merge selector then ignores it (no-op). Pure decision;
 * the adapter performs the single `nativeMenu.confirm()`.
 *
 * Narrow: `'ack'` only for `event.key === '#'` (pack 1 also accepts the
 * NumpadSubtract physical code as that phone key), only while
 * `noticeKind === 'combine-instruction'`, never while the acquisition
 * queue (OK-only) or the minimap modal owns input. Guards mirror the
 * title deletion-notice body route: defaultPrevented/modifier/composing/
 * editable events stay untouched, repeats follow the owner policy, and
 * focused Enter/Space keeps single native activation. Any other view
 * (general/save/none) returns null so normal mappings stay untouched.
 * S22-K01 rule (1): the literal '#' character is the phone # key on
 * key-down (Shift+3); the plain Digit3 keeps its digit identity.
 * @param {any} event
 * @param {any} [options]
 * @returns {string | null}
 */
export function combineInstructionHashKeyRoute(event, options = {}) {
  return combineInstructionHashKeyRouteHost(null, event, options);
}

/**
 * Lane-bound raw-# route (pack identity comes from the host).
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {string | null}
 */
export function combineInstructionHashKeyRouteHost(c, event, options = {}) {
  const opts = options ?? {};
  if (opts.noticeKind !== 'combine-instruction') return null;
  if (opts.acquireQueued === true) return null;
  if (opts.minimapOpen === true) return null;
  if (!event || typeof event !== 'object') return null;
  if (!isHashPhoneKey(c, event)) return null;
  if (event.defaultPrevented) return null;
  // S05-02: dispatchKeyEvent (0x3d574) never reads meta state, so an
  // AltGr/Option '#' is the phone # key; Ctrl-only or Meta chords stay
  // host-owned.
  if (!hashModifierAllowed(c, event)) return null;
  if (event.isComposing) return null;
  if (isEnterOrSpace(event) && isNativeActivatableTarget(event.target)) return null;
  if (isEditingTarget(event.target)) return null;
  if (event.repeat && opts.allowRepeat !== true) return null;
  return 'ack';
}

/** @param {any} c @param {any} event @returns {boolean} */
export function isHashPhoneKey(c, event) {
  if (event.key === '#') return true;
  return packIdOf(c) === 1 && event.code === 'NumpadSubtract';
}

/** @param {any} c @param {any} event @returns {boolean} */
export function hashModifierAllowed(c, event) {
  const altChordHash = packIdOf(c) === 1 && event.key === '#'
    && event.altKey === true && event.metaKey !== true;
  if (altChordHash) return true;
  return !(event.ctrlKey === true || event.altKey === true || event.metaKey === true);
}

/* ------------------------------------------------------------------ *
 * BACK gesture -> native CLR sentinel
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
export function pack1InputLiveFor(c) {
  const provided = laneFn(c, 'pack1InputLive');
  if (provided) return Boolean(provided());
  const frame = ownerOf(c, 'pack1FrameDelivery');
  const live = !pausedOf(c) && !haltedOf(c) && screenOf(c) !== 'loading';
  if (frame?.delivering === 'touch') return live && frame.guestPaused !== true;
  return live;
}
