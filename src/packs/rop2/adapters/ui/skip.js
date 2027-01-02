// @ts-check
/* RoP2 SKIP drive — one right-softkey '#' press over an event-owned frame.
 *
 * Native ground (all `libroomofprey2.arm32`):
 * - '#' entry: `EventMgr_checkTouchPoint @0x39b04` -> right zone
 *   `[198..238]x[383..398]` (`MainFrame_checkPointSoftKey2 @0x5ba88`) ->
 *   `KeyPressed(0x23)` sets `_bSkipEvent`; while held every key is ignored
 *   (`@0x37914..0x37920`).
 * - One press fast-forwards the WHOLE event chain (`movieSkip @0x37a5c` /
 *   `tickSkipping`: dialogue strings incl. all pages, delay, camera, fade
 *   entry, title, etc.) to the terminus; the flag clears at the event end
 *   (`EventMgr_initTemp @0x37fbc`).
 * - BOUNDARY (never over-skipped): select/popup stop it (`stopSkip
 *   @0x35570` — the host answers through the genuine owners); a fade
 *   already running keeps its native pace (`0x352dc` is not a fast-finish
 *   target, so one press steps it once and the pump continues with the
 *   flag held).
 *
 * Session interface (mirrors `drainSkipDrive` in src/game/rop2/boot.js,
 * which only enters from dialogue): setSkipEvent(bool), tick(),
 * snapshot() -> { wait }, the `busy` getter and the `skipping` flag the VM
 * owns. Pure drive: no DOM, no VM import — unit-covered in
 * tests/menu-skip-faithful.test.js against stub sessions (the VM's own
 * tickSkipping arms are sibling-covered).
 */

/**
 * @typedef {{ wait?: string | null, busy?: boolean }} RoP2SkipSnapshot
 * @typedef {{ setSkipEvent: (on: boolean) => void, tick: () => void, snapshot: () => RoP2SkipSnapshot, busy?: boolean, skipping?: boolean }} RoP2SkipSession
 * @typedef {{ limit?: number, stopOnPace?: boolean }} RoP2SkipOptions
 * @typedef {{ steps: number, wait: string | null, skipping: boolean, idle: boolean }} RoP2SkipResult
 */

/* Waits that stop the drive with the flag cleared (`stopSkip @0x35570`). */
/** @type {readonly string[]} */
export const ROP2_SKIP_STOP_WAITS = Object.freeze(['select', 'popup']);

/* Waits that keep native pace: one step, flag stands for the pump. */
/** @type {readonly string[]} */
export const ROP2_SKIP_PACE_WAITS = Object.freeze(['fade', 'fade44']);

/*
 * Drive one '#' press from any event-owned wait: arms skip and advances
 * at most one native event batch per scheduled frame (EventMgr_Render
 * 0x3fb08 -> tickEvent 0x3fb5c; EventMgr_KeyPressed 0x3d378 only sets
 * _bSkipEvent). Returns { steps, wait, skipping, idle }.
 */
/**
 * @param {RoP2SkipSession} session
 * @param {RoP2SkipOptions} [options]
 * @returns {RoP2SkipResult}
 */
export function driveRoP2MovieSkip(session, { limit = 1, stopOnPace = true } = {}) {
  if (!session || typeof session.setSkipEvent !== 'function'
    || typeof session.tick !== 'function' || typeof session.snapshot !== 'function') {
    throw new TypeError('rop2 skip: session needs setSkipEvent/tick/snapshot');
  }
  const entry = session.snapshot();
  if ((entry.wait === null || entry.wait === undefined) && !entry.busy) {
    return { steps: 0, wait: null, skipping: false, idle: true };
  }
  session.setSkipEvent(true);
  let steps = 0;
  while (session.skipping === true && steps < limit) {
    steps += 1;
    session.tick(); // movieSkip @0x37a5c policy inside tickSkipping
    const snap = session.snapshot();
    if (ROP2_SKIP_STOP_WAITS.includes(/** @type {any} */ (snap.wait))) {
      session.setSkipEvent(false); // stopSkip @0x35570 at the stop
      break;
    }
    if (stopOnPace && ROP2_SKIP_PACE_WAITS.includes(/** @type {any} */ (snap.wait))) break; // native pace; flag stands for the pump
    if (!session.busy && (snap.wait === null || snap.wait === undefined) && session.skipping !== true) break;
  }
  const end = session.snapshot();
  const wait = end.wait ?? null;
  const skipping = session.skipping === true;
  return { steps, wait, skipping, idle: wait === null && !skipping };
}
