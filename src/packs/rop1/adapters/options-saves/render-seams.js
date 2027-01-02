// @ts-check
/**
 * renderGame save/checkpoint persistence seams.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  isRoomIdle,
} from '../../application/player-actions.js';
import {
  QUICKSAVE_PHASE_DONE,
} from '../../presentation/ui/native-quick-save.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
import {
  paintOwnerOf,
  domOf,
  wallNow,
  callLane,
  nativeMenuOf,
  frameLoopOf,
  stampQuickSavePaint,
} from './shared.js';
import {
  timerRemainingMs,
} from './timers.js';

// ===== renderGame save/checkpoint persistence seams (app.js L17280-17560) =====

/**
 * Build the scheduled room gas-timer paint receipt and install its sample
 * hook. Called by `room-paint.js` before `renderer.prepareScene`.
 * @param {any} c
 * @param {any} context
 * @returns {any | null}
 */
export function beginRoomTimerPaint(c, context = {}) {
  const state = c.state;
  const { session: paintedSession, token, sceneState, scheduledCursorRender, lastSnap } = context;
  const run = state.timers.timerRun;
  const roomTimerPaint = paintedSession?.gamePack?.id === 1 && scheduledCursorRender
    && (run.running || run.expiredWhilePaused === true)
    && Number.isFinite(sceneState?.timer?.remainingMs)
    ? {
      session: paintedSession, request: token, timer: run, mapId: lastSnap?.mapId,
      remainingMs: sceneState.timer.remainingMs, consumed: false, nativeFrameTail: true,
    } : null;
  if (!roomTimerPaint) return null;
  run.nativeIdentity ??= {};
  // GameFrame_drawTimer 0x3d660/0x3d688 samples AFTER map/cursor, before
  // drawing digits. A cursor pause preserves this timer's identity.
  sceneState.timer.sample = () => {
    if (run.nativeIdentity !== roomTimerPaint.timer.nativeIdentity || run.minutes <= 0) return null;
    roomTimerPaint.remainingMs = timerRemainingMs(c, true);
    (/** @type {any} */ (roomTimerPaint)).expiryRemainingMs = timerRemainingMs(c, true);
    sceneState.timer.remainingMs = roomTimerPaint.remainingMs;
    return roomTimerPaint.remainingMs;
  };
  return roomTimerPaint;
}

/**
 * Approved ROP1-B137/B273 room-completion hold: a cursor OK must not preempt a
 * save write frame. Straight gate for the renderGame map callback.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
export function roomCompletionHold(c, context = {}) {
  const state = c.state;
  const { token, quickHolds = false, quickAtPaint = null, menuHolds = false } = context;
  // Approved ROP1-B137 (S15-01): the APK lets an owner-replacing Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before GameData_SaveGame runs; the port holds that completion (and any same-frame paused-zero timer tail) until the save write frame.
  const holdQuickSaveConfirm = rop1PatchEnabled(c, 'ROP1-B137')
    && quickHolds && quickAtPaint?.nativePack1 === true
    && quickAtPaint.phase !== QUICKSAVE_PHASE_DONE;
  // Approved ROP1-B273 (S21-V01): same hold for the notebook Quit-tab save (QuitMenu_ProcessSave 0x5b8d4): while pendingNativeQuitSave is in phase 3 or 2 the room completion is held until GameData_SaveGame writes.
  const pendingQuit = state.quicksave.pendingNativeQuitSave;
  const holdQuitSaveConfirm = rop1PatchEnabled(c, 'ROP1-B273')
    && state.session.session?.gamePack?.id === 1 && menuHolds && pendingQuit != null
    && pendingQuit.token === token
    && (typeof pendingQuit.isCurrent !== 'function' || pendingQuit.isCurrent())
    && (pendingQuit.phase === 3 || pendingQuit.phase === 2);
  if (holdQuickSaveConfirm) rop1FirePatch(c, 'ROP1-B137', 'Cursor_doingOkKey:hold-completion');
  if (holdQuitSaveConfirm) rop1FirePatch(c, 'ROP1-B273', 'Cursor_doingOkKey:hold-quit-save');
  return holdQuickSaveConfirm || holdQuitSaveConfirm;
}

/**
 * Approved ROP1-B237/B255/B261: an OK-animation event that takes the frame
 * retires the QuikSave owner and popup with it, then resumes playtime.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
export function retireQuickSaveOnCursorEvent(c, context = {}) {
  if (!quickSaveRetireEligible(c, context)) return false;
  const retireOwner = rop1PatchEnabled(c, 'ROP1-B237') || rop1PatchEnabled(c, 'ROP1-B255');
  const resumeClock = rop1PatchEnabled(c, 'ROP1-B261');
  if (!retireOwner && !resumeClock) return false;
  if (retireOwner) retireQuickSaveOwner(c);
  if (resumeClock) resumeAfterQuickSaveRetire(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function quickSaveRetireEligible(c, context) {
  const state = c.state;
  const { token, paintedSession, quickAtPaint = null, cursorDispatched = false } = context;
  if (!cursorDispatched || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent?.(token)) return false;
  if (state.session.session !== paintedSession || !state.quicksave.quickSaveState) return false;
  return state.quicksave.quickSaveState.gen === quickAtPaint?.gen;
}

/**
 * QuikSave_Render 0x5b94c calls GameFrame_Render which completes
 * Cursor_doingOkKey 0x309e4 -> EventMgr_checkAndDoEvent 0x3943c ->
 * EventMgr_OnMsgEvent 0x377f0, installing EventMgr callbacks.
 * Approved ROP1-B237 (S15-02): the APK leaves the QuikSave popup record armed when an OK-animation event takes the frame (the bag and Quit tab draw it and the title's first key starts the load); the port retires the notice with its owner.
 * Approved ROP1-B255 (S08-Y04): the same retirement is approved for an interruption after the write (저장완료) as well as before it; it goes beyond ROP1-B137's save hold, which only guarantees the checkpoint write, and keeps the bag/Quit/title screens free of a stale popup.
 * @param {any} c
 * @returns {void}
 */
function retireQuickSaveOwner(c) {
  const state = c.state;
  if (rop1PatchEnabled(c, 'ROP1-B237')) rop1FirePatch(c, 'ROP1-B237', 'QuikSave_Render:retire-on-event');
  if (rop1PatchEnabled(c, 'ROP1-B255')) rop1FirePatch(c, 'ROP1-B255', 'QuikSave_Render:retire-done-on-event');
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function resumeAfterQuickSaveRetire(c) {
  const state = c.state;
  // Approved ROP1-B261 (S08-V01): the APK keeps GameFrame+0x30 paused
  // through a room event that pre-empts a quick save (PlaytimePause(1)
  // 0x3d6d8; only the room GameFrame_Process 0x3ddd8 resumes it); the
  // port resumes and re-anchors the running clock at this retire handoff
  // exactly like Approved ROP1-B253 for the notebook.
  // GameFrame_KeyProcess 0x3da18 paused play time before
  // QuikSave_OnMsgOpen 0x5b774; QuikSave_Render 0x5b934 completes the
  // pending cursor OK through Cursor_doingOkKey 0x309e4 ->
  // EventMgr_OnMsgEvent 0x377f0, which installs the event owner without
  // playtime resume, so the APK charges none of the event. The port ends
  // the pause here: GameFrame+0x30 returns to 0 and PlaytimePause(0)
  // 0x3d708 re-samples the anchor, so the event charges time as on the
  // ordinary OK path. The quick-save dwell stays banked out, the
  // already-written checkpoint keeps its play time, and a terminal
  // owner keeps its intentional pause.
  rop1FirePatch(c, 'ROP1-B261', 'QuikSave_Render:resume-playtime');
  const liveAfterRetire = state.session.session?.snapshot?.();
  const terminalAfterRetire = liveAfterRetire?.wait === 'gameover' || liveAfterRetire?.wait === 'credits';
  if (!liveAfterRetire || liveAfterRetire.error != null || terminalAfterRetire) return;
  if (isRoomIdle(liveAfterRetire) || state.timers.retainedNativePlaytimePaused !== true) return;
  const retireWall = wallNow(c);
  state.timers.retainedNativePlaytimeAnchor = retireWall;
  state.timers.lastPlaytimeTick = retireWall;
  state.timers.retainedNativePlaytimePaused = false;
}

/**
 * Approved ROP1-B253: a notebook-originated event runs at the selected room
 * cadence with playtime running, not the notebook's 20 fps paused owner.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
export function retireNotebookDispatchOwner(c, context = {}) {
  if (!notebookDispatchEligible(c, context)) return false;
  callLane(c, 'closeNativeMenuSilent');
  if (!context.dispatched || c.state.session.session?.gamePack?.id !== 1) return true;
  if (!rop1PatchEnabled(c, 'ROP1-B253')) return true;
  // Approved ROP1-B253 (S08-Y02): Cursor_doingOkKey 0x309e4 dispatched an
  // event from this notebook draw (GMenuFrame_drawMap 0x3b030 ->
  // drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98). The APK leaves the
  // notebook's 20 fps and PlaytimePause(1) (0x3d900) in force through the
  // event; the port instead runs it exactly like the no-notebook control.
  rop1FirePatch(c, 'ROP1-B253', 'GMenuFrame_drawMap:event-cadence');
  applyNotebookEventCadence(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function notebookDispatchEligible(c, context) {
  const state = c.state;
  const { token, paintedSession, closeEpoch = null } = context;
  if (closeEpoch === null || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent?.(token)) return false;
  if (state.session.session !== paintedSession || !nativeMenuOf(c)?.isOpen?.()) return false;
  return nativeMenuOf(c)?.snapshot?.().epoch === closeEpoch;
}

/**
 * Patched cadence/playtime after a notebook-originated event.
 * @param {any} c
 * @returns {void}
 */
function applyNotebookEventCadence(c) {
  const state = c.state;
  const frameLoop = frameLoopOf(c);
  if (frameLoop?.nativeTimer) frameLoop.nativeTimer.period = state.options.gameTickMs;
  const liveAfterClose = state.session.session.snapshot();
  if (isRoomIdle(liveAfterClose) || !state.timers.retainedNativePlaytimePaused) return;
  const wall = wallNow(c);
  state.timers.retainedNativePlaytimeAnchor = wall;
  state.timers.lastPlaytimeTick = wall;
  state.timers.retainedNativePlaytimePaused = false;
}

/**
 * Bump the presented quicksave paint receipt (after `renderer.present`).
 * @param {any} c
 * @param {{ gen?: number, phase?: number }} [context]
 * @returns {void}
 */
export function commitQuickSavePaint(c, context = {}) {
  const paint = c.state.quicksave.quickSavePaint;
  c.state.quicksave.quickSavePaint = {
    gen: context.gen ?? paint.gen,
    seq: paint.seq + 1,
    phase: context.phase ?? paint.phase,
  };
  stampQuickSavePaint(c);
}
