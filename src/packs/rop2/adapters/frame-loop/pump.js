// @ts-check
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { readRop2WallMs } from '../state.js';
import { rop2FrameOwnerOnce } from './admitted.js';
import { framePatchFlag } from './shared.js';

/**
 * S18-02 one-shot timer pump (the rAF callback).
 * @param {any} c
 * @returns {void}
 */
export function rop2Pump(c) {
  c.state.frame.pumpRaf = 0;
  if (!c.gate.isCurrent(c.token)) return; // a stale boot's pump dies with its token
  if (c.state.frame.appHidden) {
    // [p2-F1] GameFrame_TimerPause/PlaytimePause(1): a backgrounded app
    // advances NOTHING; rop2OnAppShow restarts the pump and re-anchors.
    return;
  }
  try {
    // S18-18 / ORIGINAL-BUG P2-S18-18: a backward system-clock correction
    // freezes the native frame timer until wall time reaches the deadline.
    const now = readRop2WallMs(c);
    if (c.state.frame.lastSample > 0 && now < c.state.frame.lastSample && c.state.frame.due > 0) {
      if (framePatchFlag(c, 'ROP2-B24', 'MIDASKernelManager_timerLoop:reset-negative-deadline', {
        now, due: c.state.frame.due, lastSample: c.state.frame.lastSample,
      })) {
        c.state.frame.due = now + Math.min(getRoP2FrameSliceMs(), Math.max(10, c.state.frame.due - c.state.frame.lastSample));
        c.state.frame.lastSample = now;
      }
    }
    if (!c.state.frame.busy) {
      const resumePending = c.state.frame.resumeShowPending || Boolean(c.rop2?.resumeShowPending);
      if (!resumePending && c.state.frame.due === 0) {
        // S07-01: MyTimer_setTimer @ 0x68c04 arms an unset timer for +10 ms.
        c.state.frame.due = now + 10;
        c.state.frame.lastSample = now;
      }
      void rop2FrameOwnerOnce(c, now).catch((error) => {
        c.canvas.dataset.rop2HostError = String(error?.message ?? error);
      });
    }
  } catch (/** @type {any} */ error) {
    // A seam MISSING throw must never kill the frame loop: publish it.
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  if (!c.state.frame.appHidden && c.gate.isCurrent(c.token)
    && typeof requestAnimationFrame === 'function') {
    c.state.frame.pumpRaf = requestAnimationFrame(() => rop2Pump(c)) || 0;
  }
}
