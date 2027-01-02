// @ts-check
/**
 * Timer tick, expiry and room-timer paint receipts.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  isRoomIdle,
} from '../../application/player-actions.js';
import {
  rop1WallNow,
} from '../state.js';
import {
  nativeMenuOf,
  quickSaveOwnsInput,
  callLane,
  packIdOf,
  timerClockNow,
  paintOwnerOf,
  minimapOf,
} from './shared.js';
import {
  stopTimer,
} from './timers.js';

/**
 * Raw acquisition-confirm key test (pure).
 * @param {any} event
 * @returns {boolean}
 */
export function isAcquisitionConfirmEvent(event) {
  if (!event) return false;
  const key = event.key ?? '';
  const code = event.code ?? '';
  return key === 'Enter' || key === ' ' || code === 'Enter' || code === 'Space';
}

// Pack-1 pause freezes the clock at the toggle, so this tick is a no-op
// there; other packs keep ticking through the frameLoop paused branch.
/**
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
export function tickTimer(c, token) {
  const state = c.state;
  if (!state.timers.timerRun.running || nativeMenuOf(c)?.isOpen?.() || quickSaveOwnsInput(c)
    || callLane(c, 'frameErrorOwnsGameplay') === true || !state.session.session || state.session.halt) return;
  try {
    const live = state.session.session.snapshot();
    if (live.wait === 'gameover' || live.wait === 'credits') return;
  } catch {
    /* expected: a transient snapshot failure retries on the next frame */
    return;
  }
  if (state.minigame.mg) {
    // MiniGame_Render owns drawTimer(1). A host tick cannot expire it
    // before the actual timer-strip paint, including an expired popup.
    callLane(c, 'checkMiniRoomExpiry');
    return;
  }
  // Approved ROP1-B122 (S18-02): GameFrame_drawTimer's expiry sample 0x3d688 reads ftime in the APK; the pack-1 port reads the same monotonic deadline it paints (packs 2-6 keep Date.now).
  const clockNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  const remaining = state.timers.timerRun.endsAt - clockNow;
  if (remaining > 0) return;
  if (state.session.session.gamePack?.id === 1) {
    // GameFrame_drawTimer(0) expires only AFTER the zero digits are drawn.
    state.timers.timerExpired = true;
    return;
  }
  expireDetachedTimer(c, token);
}

/**
 * Packs 2-6 native expiry path (ordinary room only).
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
function expireDetachedTimer(c, token) {
  const state = c.state;
  const live = state.session.session;
  const snap = live.snapshot();
  if (snap.wait !== null || (snap.queue?.length ?? 0) > 0) {
    state.timers.timerExpired = true;
    return;
  }
  try {
    live.fireTimerExpiry();
    state.timers.timerExpired = false;
    stopTimer(c);
    state.session.lastSnap = live.snapshot();
    callLane(c, 'syncPlacedBank', state.session.lastSnap);
    callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
    callLane(c, 'syncChrome');
    if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
  } catch {
    /* expected: a lock/transition retries the expiry on the next frame */
    state.timers.timerExpired = true;
  }
}

/**
 * Consume the zero timer drawn by one successful scheduled Pack1 room paint.
 * @param {any} c
 * @param {any} receipt
 * @returns {boolean}
 */
export function finishNativeRoomTimerPaint(c, receipt) {
  const state = c.state;
  const run = state.timers.timerRun;
  const enteredTail = receipt?.nativeFrameTail === true;
  if (!roomTimerReceiptIdentityCurrent(c, receipt)) return false;
  if (!roomTimerReceiptClockCurrent(c, receipt, run, enteredTail)) return false;
  const snap = state.session.session.snapshot();
  if (snap.mapId !== receipt.mapId || (!enteredTail && !isRoomIdle(snap))) return false;
  receipt.consumed = true;
  try {
    // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port holds event 11 pending in the session until the blocking event ends.
    state.session.session.fireTimerExpiry({ nativeFrameTail: enteredTail });
    stopTimer(c);
    if (enteredTail && state.quicksave.quickSaveState?.nativePack1) {
      state.quicksave.quickSaveState = null; // QuikSave_Render 0x5b94c installed EventMgr; no second save pass.
      state.quicksave.quickSaveGen += 1;
    }
    state.session.lastSnap = state.session.session.snapshot();
    callLane(c, 'syncPlacedBank', state.session.lastSnap);
    callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), receipt.request);
    callLane(c, 'syncChrome');
    return true; // Keep the just-painted room; the next Process owns the event.
  } catch {
    /* expected: an event transition retries the zero receipt next frame */
    state.timers.timerExpired = true;
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} receipt
 * @returns {boolean}
 */
function roomTimerReceiptIdentityCurrent(c, receipt) {
  const state = c.state;
  if (!receipt || receipt.consumed) return false;
  if (receipt.session !== state.session.session) return false;
  if (receipt.request !== state.session.request || !c?.gate?.isCurrent?.(receipt.request)) return false;
  if (state.session.session?.gamePack?.id !== 1) return false;
  const enteredTail = receipt.nativeFrameTail === true;
  const run = state.timers.timerRun;
  return receipt.timer === run || (enteredTail && receipt.timer?.nativeIdentity
    && receipt.timer.nativeIdentity === run.nativeIdentity);
}

/**
 * @param {any} c
 * @param {any} receipt
 * @param {any} run
 * @param {boolean} enteredTail
 * @returns {boolean}
 */
function roomTimerReceiptClockCurrent(c, receipt, run, enteredTail) {
  const state = c.state;
  const expiryRemainingMs = receipt.expiryRemainingMs ?? receipt.remainingMs;
  if (!run.running && run.expiredWhilePaused !== true) return false;
  if (state.session.halt || state.session.paused || state.minigame.mg) return false;
  if (!enteredTail && (nativeMenuOf(c)?.isOpen?.() || minimapOf(c)?.isOpen?.() || quickSaveOwnsInput(c))) return false;
  if (callLane(c, 'frameErrorOwnsGameplay') === true) return false;
  return Number.isFinite(expiryRemainingMs) && expiryRemainingMs <= 0;
}

// S18-01: this text must never be written into a live region (native countdown is picture digits only, GameFrame_drawTimer 0x3d240); syncChrome keeps the room line instead.
/**
 * @param {any} c
 * @returns {string | null}
 */
export function timerStatusText(c) {
  const state = c.state;
  const run = state.timers.timerRun;
  if (!run.running && run.remainingMs <= 0) return null;
  // Approved ROP1-B122 (S18-02): the pack-1 HUD draws the monotonic gas deadline, not an ftime-corrected one (packs 2-6 keep Date.now).
  const clockNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  const ms = run.running ? Math.max(0, run.endsAt - clockNow) : run.remainingMs;
  const total = Math.ceil(ms / 1000);
  return `남은 시간 ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
