// @ts-check
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import {
  readRop2WallMs, syncRop2ScenePaintRetry,
} from '../state.js';
import { flushDeferredRetireIdlePublish } from './paint.js';
import { framePatchFlag, clampFrameWallDelta, rop2ResumeInputFrameDone } from './shared.js';
import { resumeRop2ShowOnFrame } from './show.js';

/**
 * S18-02: one admitted native frame = Process + Render + flush, then
 * MyTimer_setTimerAfterPaint @ 0x68b64 re-arms the one-shot timer.
 * @param {any} c
 * @param {number} nowMs
 * @returns {Promise<boolean>}
 */
export async function rop2FrameOwnerOnce(c, nowMs) {
  const rop2 = c.rop2;
  if (c.state.frame.busy || !c.gate.isCurrent(c.token)) return false;
  if (rop2?.runLandingInFlight === true) return false;
  const frameVisGen = typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen;
  let now = nowMs;
  try {
    now = resumeRop2ShowOnFrame(c, now);
    // MIDASKernelManager::timerLoop @ 0x80a98-@ 0x80aa4: unsigned now+10 >
    // deadline (strict) admits the timer up to 9 ms early.
    if (!(now + 10 > c.state.frame.due)) return false;
    c.state.frame.busy = true;
    if (c.state.frame.resumeInputHeld) {
      // S23-R4-02: keys arriving during the resumed frame task queue on
      // GLSurfaceView and reach the post-frame owner.
      c.state.frame.resumeInputHeld = false;
      c.state.frame.resumeFrameActive = true;
    }
    await runRop2AdmittedFrame(c, frameVisGen);
    return true;
  } finally {
    finishRop2FrameOwner(c, frameVisGen);
  }
}

/**
 * timerCB @ 0x68c60 Process/Render/flush/after-paint body for one admitted
 * frame.
 * @param {any} c
 * @param {number} frameVisGen
 * @returns {Promise<void>}
 */
export async function runRop2AdmittedFrame(c, frameVisGen) {
  const rop2 = c.rop2;
  // timerCB @ 0x68c60 calls MC_knlCurrentTime at 0x68c68 and stores that sample
  // in _mTimer[0] (@ 0x68c7c) instead of reusing the kernel admission sample.
  const frameStart = readRop2WallMs(c);
  c.state.frame.due = 0;
  let period = getRoP2FrameSliceMs();
  const elapsed = c.state.frame.lastSample > 0 ? Math.max(0, frameStart - c.state.frame.lastSample) : period;
  c.state.frame.lastSample = frameStart;
  if (rop2) rop2.frameSampleAt = frameStart;
  c.rop2GameSlice._deferTimerBgmCheck = true;
  let sliceRan = false;
  try {
    sliceRan = c.rop2GameSlice(elapsed) !== false;
  } finally {
    c.rop2GameSlice._deferTimerBgmCheck = false;
  }
  if (rop2) rop2.frameSampleAt = 0;
  await ensureRop2OptOverlayArt(c);
  c.rop2PaintFrame({ scheduled: true });
  // "flush": the room render chain must finish before the next timer is armed.
  await c.state.frame.repaintChain.catch(() => null);
  // P2-G02: the painted frame (schedule paint + room repaint) has now
  // committed, so a deferred S21-11 retire-tick 'idle' may publish.
  if (!syncRop2ScenePaintRetry(c)) flushDeferredRetireIdlePublish(c);
  await c.state.frame.menuTailPending;
  if (frameVisGen !== (typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen)) {
    if (c.state.frame.appHidden || !framePatchFlag(c, 'ROP2-B22', 'nativeResumeApp:present-on-vis-change', { frameVisGen })) {
      // ORIGINAL-BUG P2-S21-R4-09: the native mutex preserves the blank resume texture.
      return;
    }
  }
  // S22-01: the native flushes the completed screen texture every timerCB.
  c.renderer.present?.();
  if (c.state.frame.appHidden) {
    c.state.frame.due = 0;
    c.state.frame.lastSample = 0;
    return;
  }
  if (sliceRan) {
    try { c.state.session.host.audio.handle({ type: 'bgmCheck' }); } catch { /* expected: reducer */ }
  }
  period = getRoP2FrameSliceMs();
  // ORIGINAL-BUG P2-S18-R3-07: a system-clock rollback during a frame is kept.
  const after = readRop2WallMs(c);
  const delayMs = Math.max(10, period - clampFrameWallDelta(c, after - frameStart, 'MyTimer_setTimerAfterPaint:clamp-negative-wall-delta'));
  // CUSTOM_extSetTimer @ 0x23774 tail-calls MC_knlSetTimer, which reads
  // currentTime a SECOND time at 0x79bb4 and stores `second_sample + delay`.
  const armAt = readRop2WallMs(c);
  c.state.frame.due = armAt + delayMs;
  const afterClamped = Number.isFinite(after - frameStart) && Math.trunc(after - frameStart) < 0;
  if (Number.isFinite(armAt) && (afterClamped ? c.patchPolicy?.isEnabled?.('ROP2-B24')
    : (armAt < frameStart && framePatchFlag(c, 'ROP2-B24', 'MC_knlSetTimer:align-rollback-sample', { armAt, frameStart })))) {
    c.state.frame.lastSample = armAt;
  }
  drainRop2MiniPending(c, false);
}

/**
 * S21-24: bring the title OptMenu art resident after the first scheduled frame.
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function ensureRop2OptOverlayArt(c) {
  const overlay = c.state.menu.optOverlay;
  if (!overlay || overlay.activationFramePending || overlay.ready) return;
  try {
    await c.ensureRoP2MenuArt();
    if (c.state.menu.optOverlay) c.state.menu.optOverlay.ready = true;
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TitleError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {boolean} swallow
 * @returns {void}
 */
export function drainRop2MiniPending(c, swallow) {
  const drain = c.rop2.miniPendingDrain;
  if (!drain) return;
  c.rop2.miniPendingDrain = null;
  if (swallow) {
    try { drain(); } catch { /* expected: best effort */ }
    return;
  }
  drain();
}

/**
 * The frame-owner epilogue (busy latch, pending drain, title tail, resume gate).
 * @param {any} c
 * @param {number} frameVisGen
 * @returns {void}
 */
export function finishRop2FrameOwner(c, frameVisGen) {
  const rop2 = c.rop2;
  c.state.frame.busy = false;
  drainRop2MiniPending(c, true);
  if (rop2) rop2.frameSampleAt = 0;
  // S07-10: NativeBridge_frame dispatches pending MTX_Result_CB(0) after
  // guest timerLoop, preserving any armed rop2FrameDue.
  c.state.session.host?.title?.flushHostFrameTail?.();
  const finalVisGen = typeof rop2?.visibilityGen === 'number' ? rop2.visibilityGen : c.state.frame.visibilityGen;
  if (frameVisGen === finalVisGen && !c.state.frame.appHidden) {
    rop2ResumeInputFrameDone(c);
  }
}
