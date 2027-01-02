// @ts-check
/**
 * Pack-2 host world input — Room-timer poll after input, deferred alarm capture and render-delta reading.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { readRop2WallMs } from '../state.js';
import { applyRop2WorldPatchFlag, clampRop2WorldWallDelta, readRop2WorldClockAnchor } from './shared.js';

/**
 * S05-14: GameFrame_drawTimer @ 0x457b4..0x457b8 invokes GameFrame_KeyReleased(-5)
 * immediately after dispatching the warning event, clearing any held direction
 * latch and resetting held cursor motion to standby.
 * @param {any} c
 * @param {any} session
 * @param {{ min: number, evt: number }} snapAlarm
 * @param {boolean} isTail
 * @param {any} firedKind
 * @param {number} fxBefore
 * @returns {boolean}
 */
export function captureRop2DeferredAlarmResult(c, session, snapAlarm, isTail, firedKind, fxBefore) {
  if (!isTail || firedKind === null || snapAlarm.min < 0 || snapAlarm.evt < 0 || session._lastTimerPollDispatched === true) {
    return false;
  }
  const fxArr = Array.isArray(session.effects) ? session.effects : null;
  const rejectedAlarm = firedKind === 'alarm' || firedKind === 'alarm+expiry'
    || (fxArr ? fxArr.slice(fxBefore).some(/** @param {any} e */ (e) => e?.type === 'timerAlarm') : false);
  if (!rejectedAlarm || !applyRop2WorldPatchFlag(c, 'ROP2-B17', 'GameFrame_drawTimer:defer-render-tail-alarm', { alarmMinutes: snapAlarm.min, eventId: snapAlarm.evt, fired: firedKind })) {
    return false;
  }
  const t2 = session.game?.timer2;
  if (t2) {
    t2.tickAlarmMinutes = snapAlarm.min;
    t2.tickAlarmEventId = snapAlarm.evt;
  }
  if (fxArr) {
    for (let i = fxArr.length - 1; i >= fxBefore; i -= 1) {
      if (fxArr[i]?.type === 'timerAlarm') fxArr.splice(i, 1);
    }
  }
  return firedKind === 'alarm';
}

/**
 * @param {any} c
 * @param {any} session
 * @returns {void}
 */
export function applyRop2RenderTailTimerEffects(c, session) {
  c.state.world.renderOwnedEventPending = true;
  if (session.wait === null && (session.funcQueue?.length ?? 0) === 0 && (session.pendingMinigame ?? null) === null) {
    c.state.world.firstDrawPending = true;
    installRoP2DefaultFrameRate();
    try { c.state.session.host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    try { c.rop2?.noteGameFrameSetElement?.(); } catch { /* expected: badge */ }
  }
  try { c.rop2?.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  try { c.rop2?.noteDialogueArt?.(session.snapshot?.()); } catch { /* expected: art bookkeeping */ }
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} pollCtx
 * @returns {{ result: boolean, nextAnchor: number }}
 */
export function handleRop2RoomTimerPollResult(c, session, pollCtx) {
  const { expiryWallAt, isTail, fired, alarmDeferred } = pollCtx;
  const result = fired !== null && !alarmDeferred;
  if (result) {
    if (Number.isFinite(session._lastTimerPollRemainMs)) c.rop2.heldTimerRemainMs = session._lastTimerPollRemainMs;
    const timerDispatched = session._lastTimerPollDispatched === true
      || session.wait !== null
      || (session.funcQueue?.length ?? 0) > 0
      || (session.pendingMinigame ?? null) !== null;
    if (!isTail && timerDispatched) applyRop2RenderTailTimerEffects(c, session);
    else if (!isTail) c.rop2?.clearPreRenderDispatch?.();
  } else if (!isTail) {
    c.rop2?.clearPreRenderDispatch?.();
  }
  const postTimer2 = session.game?.timer2;
  const keepAnchor = Boolean(postTimer2 && postTimer2.loaded && postTimer2.limitMs > 0 && !postTimer2.paused);
  return { result, nextAnchor: keepAnchor ? expiryWallAt : 0 };
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} timer2
 * @param {number} wallAt
 * @param {number} renderDeltaMs
 * @param {boolean} isTail
 * @returns {{ result: boolean, nextAnchor: number }}
 */
export function runRop2PolledRoomTimer(c, s, timer2, wallAt, renderDeltaMs, isTail) {
  const snapMin = timer2 && Number.isInteger(timer2.tickAlarmMinutes) ? timer2.tickAlarmMinutes : -1;
  const snapEvt = timer2 && Number.isInteger(timer2.tickAlarmEventId) ? timer2.tickAlarmEventId : -1;
  const fxBefore = Array.isArray(s.effects) ? s.effects.length : 0;
  let expiryWallAt = wallAt;
  const fired = s.pollRoomTimer(() => {
    const sample2 = readRop2WallMs(c);
    const rawExpiry = sample2 - wallAt;
    const clampedExpiry = clampRop2WorldWallDelta(c, rawExpiry, 'GameFrame_drawTimer:clamp-expiry-sample');
    expiryWallAt = clampedExpiry === 0 && rawExpiry < 0 ? wallAt : sample2;
    return clampedExpiry;
  }, renderDeltaMs, {
    renderTail: isTail,
    allowPaused: Boolean(timer2 && timer2.loaded && timer2.limitMs > 0),
  });
  const alarmDeferred = captureRop2DeferredAlarmResult(c, s, { min: snapMin, evt: snapEvt }, isTail, fired, fxBefore);
  return handleRop2RoomTimerPollResult(c, s, { expiryWallAt, isTail, fired, alarmDeferred });
}

/**
 * S18-06: the room Render's drawTimer poll. GameFrame_Process @ 0x458b4 runs
 * KeyProc at 0x458e4 BEFORE MainFrame_Render reaches GameFrame_Render @ 0x45850
 * and its drawTimer call @ 0x45880, so the latched menu/key decision of this
 * frame must be final before the deadline is polled.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function rop2PollRoomTimerAfterInput(c, snap) {
  const s = c.rop2.session;
  const renderTailDispatch = c.state.world.renderOwnedEventPending === true;
  if (rop2RoomTimerPollBlocked(c, s, snap, renderTailDispatch)) return false;
  const wallInjected = typeof c?.nowMs === 'function';
  const prevWallFn = s._hostWallNowFn ?? null;
  if (wallInjected) s.setWallClockNow?.(() => readRop2WallMs(c));
  try {
    const wallAt = readRop2WallMs(c);
    const pollCtx = readRop2RoomTimerRenderDelta(c, s, wallAt);
    c.rop2?.capturePreRenderDispatch?.('timer');
    const outcome = runRop2PolledRoomTimer(c, s, pollCtx.timer2, wallAt, pollCtx.renderDeltaMs, renderTailDispatch);
    if (outcome.nextAnchor > 0) {
      if (pollCtx.pumpWallAnchored && pollCtx.hasSyncedChapAnchor) c.rop2.chapterClockSampleAt = outcome.nextAnchor;
    } else {
      c.rop2.chapterClockSampleAt = 0;
    }
    return outcome.result;
  } catch {
    if (!renderTailDispatch) c.rop2?.clearPreRenderDispatch?.();
    return false;
  } finally {
    if (wallInjected) s.setWallClockNow?.(prevWallFn);
  }
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @param {boolean} renderTailDispatch
 * @returns {boolean}
 */
export function rop2RoomTimerPollBlocked(c, s, snap, renderTailDispatch) {
  if (!s || s.error || c.state.menu.active?.isOpen?.() || c.state.qm.active?.open
    || c.state.save.worldSaveStep !== 0 || c.state.mini.active) return true;
  if (c.rop2.menuLoading) return true;
  if (renderTailDispatch) return false;
  // ORIGINAL-BUG P2-S21-R3-V03: the old GameFrame render's timer tail consumes
  // a warning crossed by its own render-tail world dispatch; the busy EventMgr
  // token makes checkAndDoEvent reject it, so the warning is lost.
  if (!snap || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return true;
  return (s.funcQueue?.length ?? 0) > 0;
}

/**
 * @param {any} c
 * @param {any} s
 * @param {number} wallAt
 * @returns {{ timer2: any, pumpWallAnchored: boolean, hasSyncedChapAnchor: boolean, renderDeltaMs: number }}
 */
export function readRop2RoomTimerRenderDelta(c, s, wallAt) {
  const chapAnchor = readRop2WorldClockAnchor(c);
  const timer2 = s.game?.timer2;
  const timerLoadedPositive = (s.gamePack?.id ?? 2) === 2 && !!(timer2 && timer2.loaded && timer2.limitMs > 0);
  const timerRunning = timerLoadedPositive && !timer2.paused;
  const pumpWallAnchored = c.rop2.frameSampleAt > 0;
  const hasSyncedChapAnchor = chapAnchor > 0 && !(chapAnchor > 1e11 && wallAt < 1e9);
  // ORIGINAL-BUG P2-S02-R5-V01: GameFrame_drawTimer @ 0x4511c/@ 0x457f8..0x45834
  // compares signed second CLOCK_REALTIME sample against duration without
  // clamping negative deltas.
  const renderDeltaMs = pumpWallAnchored && timerRunning && hasSyncedChapAnchor
    ? clampRop2WorldWallDelta(c, wallAt - chapAnchor, 'GameFrame_drawTimer:clamp-render-delta') : 0;
  return { timer2, pumpWallAnchored, hasSyncedChapAnchor, renderDeltaMs };
}
