// @ts-check
/**
 * Ordinary quicksave exclusive owner (QuikSave, not QuitMenu/notebook).
 *
 * Source: `.analysis/opencode/source/native-quicksave-independent-contract.md`
 * plus `native-common-notice-contract.md` (80x27 RTGM29/30, bitmap text).
 *
 * - Open sets saveStep 3 + RTGM29/width80; first ProcessSave 3->2 does no
 *   write (first saving frame must be presented); next 2 writes once then
 *   replaces 29 with 30/state1.
 * - Saving 3/2 consumes every delivered key/touch; completed 1 waits for a
 *   NEW delivered native key of ANY kind (including 7/9/Escape/#) or ANY
 *   logical game-frame touch; ack restores the ordinary owner and consumes
 *   that input, never forwarding it.
 * - Page margins outside the logical canvas and retired detached controls
 *   stay inert (canvas-only touches reach the owner).
 *
 * Pure decisions only; the host owns session/timer/paint/storage.
 */

/** Caller-proven save-family frame width (never guessed from text). */
export const QUICKSAVE_NOTICE_WIDTH = 80;
/** Native RTGM ids for the save family. */
export const QUICKSAVE_SAVING_TEXT_ID = 29;
export const QUICKSAVE_DONE_TEXT_ID = 30;
/** Exclusive owner phases (mirrors native _saveStep). */
export const QUICKSAVE_PHASE_SAVING_OPEN = 3;
export const QUICKSAVE_PHASE_SAVING_WRITE = 2;
export const QUICKSAVE_PHASE_DONE = 1;

function isSavingPhase(/** @type {any} */ phase) {
  return phase === QUICKSAVE_PHASE_SAVING_OPEN || phase === QUICKSAVE_PHASE_SAVING_WRITE;
}

/**
 * Mapped-key decision for a delivered native key while the quicksave owner
 * holds input. `mappedAction` is the `keyActionFor` result action (or null
 * when unmapped). Returns:
 * - 'consume': saving phases (nothing acknowledges).
 * - 'ack-once': completed phase with a delivered mapped key (exactly one ack).
 * - null: no quicksave decision (no owner, done without mapped key, etc).
 * Pure.
 */
export function quickSaveKeyDecision(/** @type {any} */ phase, /** @type {any} */ mappedAction) {
  if (phase == null) return null;
  if (isSavingPhase(phase)) {
    return mappedAction == null ? null : 'consume';
  }
  if (phase === QUICKSAVE_PHASE_DONE) {
    return mappedAction == null ? null : 'ack-once';
  }
  return null;
}

/**
 * Logical game-frame touch decision. Any delivered canvas touch reaches the
 * owner (no popup-rectangle hit test); page margins never reach this path.
 * Returns 'consume' while saving, 'ack-once' when completed, null otherwise.
 * Pure.
 */
export function quickSaveTouchDecision(/** @type {any} */ phase) {
  if (isSavingPhase(phase)) return 'consume';
  if (phase === QUICKSAVE_PHASE_DONE) return 'ack-once';
  return null;
}

/**
 * Narrow raw `#` (ASCII35) route for the quicksave owner.
 *
 * `keyActionFor` deliberately leaves `#` unmapped, so the document adapter
 * calls this BEFORE the mapping null-return while the genuine quicksave
 * owner holds input. Original QuikSave_KeyPressed ignores the supplied key
 * and only completed state1 restores; saving states do nothing.
 * Pure decision; the adapter performs the single ack/consume.
 *
 * Guards mirror the combine-instruction body route: defaultPrevented,
 * modifier, composing, editable, and focused Enter/Space native activation
 * stay untouched. Returns 'ack' (done), 'consume' (saving), or null.
 */
function hashChordBlocked(/** @type {any} */ ctx) {
  // S05-02: dispatchKeyEvent (0x3d574) never reads meta state, so an
  // AltGr/Option '#' is the phone # key; Ctrl-only or Meta chords stay
  // host-owned. Pack-1 only (pack1CodeKeys), mirroring isOrdinaryPopupAckEvent.
  const { event, pack1CodeKeys } = ctx;
  const altChordHash = pack1CodeKeys === true && event.key === '#' && event.altKey === true && event.metaKey !== true;
  if (altChordHash) return false;
  return event.ctrlKey === true || event.altKey === true || event.metaKey === true;
}

function hashGuardBlocked(/** @type {any} */ ctx) {
  const { event } = ctx;
  if (event.defaultPrevented) return true;
  if (hashChordBlocked(ctx)) return true;
  if (event.isComposing) return true;
  if (isEditableLike(event.target)) return true;
  return (event.key === 'Enter' || event.key === ' ') && isActivatableLike(event.target);
}

export function quickSaveHashKeyRoute(/** @type {any} */ event, /** @type {any} */ { phase = null, allowRepeat = false, pack1CodeKeys = false } = {}) {
  if (phase == null) return null;
  if (!isSavingPhase(phase) && phase !== QUICKSAVE_PHASE_DONE) return null;
  if (!event || typeof event !== 'object') return null;
  // The Android host forwards one KEYCODE_POUND (18) as ASCII35; pack 1's
  // NumpadSubtract physical code is the browser form of that same phone '#'.
  // The caller gates this alias to pack 1 before reaching the helper.
  // S22-K01 rule (1): the literal '#' character is the phone # key on
  // key-down (Shift+3); the plain Digit3 keeps its digit identity.
  if (event.key !== '#' && event.code !== 'NumpadSubtract') return null;
  if (hashGuardBlocked({ event, pack1CodeKeys })) return null;
  if (event.repeat && !allowRepeat) {
    // Other packs retain their held-key gate. Pack 1's completed-state
    // callback receives every delivered key-down (0x5b73c..0x5b754).
    return 'consume';
  }
  if (isSavingPhase(phase)) return 'consume';
  return 'ack';
}

/**
 * Acknowledgement readiness: a completed DONE ack is only valid after a
 * successful CURRENT completed30 presentation receipt. While the DONE frame
 * is still pending/failed (no matching gen/phase receipt), inputs are
 * consumed without closing a never-shown popup or forwarding into the room.
 * Pure; the host records quickSavePaint only after a successful commit.
 */
export function isQuickSaveAckReady(/** @type {any} */ paint, /** @type {any} */ state) {
  if (!paint || !state) return false;
  if (paint.gen !== state.gen) return false;
  if (paint.phase !== QUICKSAVE_PHASE_DONE) return false;
  if (state.phase !== QUICKSAVE_PHASE_DONE) return false;
  return true;
}

function isEditableLike(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const raw = typeof target.tagName === 'string' ? target.tagName : '';
  const name = String(raw).toUpperCase();
  if (name === 'INPUT' || name === 'TEXTAREA' || name === 'SELECT') return true;
  if (target.isContentEditable === true) return true;
  return false;
}

function isActivatableLike(/** @type {any} */ target) {
  if (!target || typeof target !== 'object') return false;
  const raw = typeof target.tagName === 'string' ? target.tagName : '';
  const name = String(raw).toUpperCase();
  return name === 'BUTTON' || name === 'A';
}
