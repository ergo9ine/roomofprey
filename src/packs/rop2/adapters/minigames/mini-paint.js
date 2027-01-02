// @ts-check
/**
 * Pack-2 host minigame lane — Minigame room-timer/space-frame plan building and frame paint.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { POPUP as ROP2_MG_POPUP } from '../../application/minigames/index.js';
import {
  describeRoP2MinigameDraw,
  paintRoP2Minigame,
  validateRoP2MinigameArt,
} from '../../presentation/render/minigame.js';
import { readRop2WallMs } from '../state.js';
import { publishRop2MiniState } from './mini-state.js';
import { drainRop2MiniSfxCues, rop2MiniStep, abortRop2Minigame } from './mini-step.js';

/**
 * [p2-F5] F3 HUNK A (host feed). MiniGame_Render play tail
 * at 0x68790..0x687a8: resume + tail-jump to GameFrame_drawTimer(1)
 * at 0x45108 — the chapter countdown rides the minigame canvas behind the
 * SAME guards paintRoP2RoomTimerHud uses (@ 0x45124 timer byte,
 * at 0x45140 image-loaded→timer2.loaded, @ 0x4514c limit≠0). Display words
 * are the LIVE _lcdG [+0x4c]/[+0x4e] (@ 0x6867c/0x686c8) = the logical
 * canvas size.
 * @param {any} c
 * @returns {any}
 */
export function readRop2MiniRoomTimer(c) {
  try {
    const t = c.rop2.session?.game?.timer2 ?? null;
    const showY = c.state.world.nav?.view?.showY;
    // ME-3: the expiring drawTimer(1) drew zeros BEFORE TimerOff — the one-shot
    // rides this feed exactly once (room/mini paint XOR).
    const one = c.rop2.session?.takeTimerExpiryPaint?.() ?? null;
    if (one && Number.isFinite(one.remainMs) && Number.isFinite(showY)) {
      return { remainMs: one.remainMs, showY };
    }
    if (t && t.loaded === true && t.limitMs > 0 && Number.isFinite(showY)) {
      return { remainMs: t.limitMs - t.elapsedMs, showY };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Native GameFrame_drawUI @ 0x42ba0-0x42c90: settle any decrement owed by the
 * preceding GameFrame_Render (@ 0x45858->@ 0x4585c), read pre-decrement
 * _iSpaceFrm for this MiniGame_Render (@ 0x686f0), then @ 0x42c8c-@ 0x42c90
 * decrements counter once per rendered slice when lcdH > 300.
 * @param {any} c
 * @returns {number}
 */
export function readRop2MiniSpaceFrame(c) {
  const mini = c.state.mini.active;
  const currentSlice = mini.slices ?? 0;
  let spaceFrm = mini.retainedSpaceFrm;
  if (spaceFrm === undefined || spaceFrm === null || mini.lastDrawnSlice !== currentSlice) {
    if (!(c.canvas.height <= 300)) c.rop2.settleSpaceFlash?.();
    spaceFrm = c.rop2.spaceFlashFrames?.() ?? 0;
    mini.retainedSpaceFrm = spaceFrm;
    mini.lastDrawnSlice = currentSlice;
    if (!(c.canvas.height <= 300)) c.rop2.stepSpaceFlash?.();
  }
  return spaceFrm;
}

/**
 * Resume a paused chapter for the minigame drawTimer and return the resume
 * anchor (0 when the timer was already running).
 * @param {any} c
 * @param {any} postT2
 * @param {number | undefined} headAt
 * @returns {number}
 */
export function resumeRop2MiniChapterDrawClock(c, postT2, headAt) {
  if (!postT2.paused) return 0;
  c.rop2.session?.setWallClockNow?.(() => readRop2WallMs(c));
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } finally {
    c.rop2.session?.setWallClockNow?.(null);
  }
  const resumeAt = c.rop2.session?.lastClockAnchors?.()?.chapterAt ?? 0;
  if (resumeAt > 0) {
    c.rop2.chapterClockSampleAt = resumeAt;
    c.rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(resumeAt - /** @type {any} */ (headAt))));
  }
  return resumeAt;
}

/**
 * GameFrame_drawTimer 0x43094 and 0x45800: save BOTH reads before the eight
 * clips, then apply expiry after the clips. Returns the expiry sample delta.
 * @param {any} c
 * @param {number | undefined} headAt
 * @param {number} resumeAt
 * @returns {number}
 */
export function sampleRop2MiniDrawClock(c, headAt, resumeAt) {
  const readAt = readRop2WallMs(c);
  const paintExtraMs = (typeof headAt === 'number' && headAt > 0)
    ? Math.max(0, Math.floor(readAt - (resumeAt || headAt)))
    : 0;
  const precharged = c.rop2.session?._roomTimerRenderPrechargedMs ?? 0;
  const unpolledMs = Math.max(0, paintExtraMs - precharged);
  c.rop2VmFn('advanceGameClock').call(c.rop2.session, 0, 1, null, { prePollMs: unpolledMs, deferPoll: true });
  return readRop2WallMs(c) - readAt;
}

/**
 * @param {any} c
 * @returns {{ onPreRoomTimer: () => number | null, onPostRoomTimer: () => void }}
 */
export function makeRop2MiniRoomTimerHooks(c) {
  const box = /** @type {any} */ ({ expirySample: null });
  function onPreRoomTimer() {
    const mini = c.state.mini.active;
    if (!mini || mini.state.popup !== ROP2_MG_POPUP.PLAY || mini.state.done) return null;
    const postT2 = c.rop2.session?.game?.timer2;
    if (!(postT2 && postT2.loaded && postT2.limitMs > 0)) return null;
    const headAt = c.rop2.session?._frameHeadAt;
    const resumeAt = resumeRop2MiniChapterDrawClock(c, postT2, headAt);
    box.expirySample = sampleRop2MiniDrawClock(c, headAt, resumeAt);
    return postT2.limitMs - postT2.elapsedMs;
  }
  function onPostRoomTimer() {
    if (box.expirySample === null) return;
    // GameFrame_drawTimer's expiry compare uses the saved SECOND read
    // (@ 0x45800) against the entry readout (@ 0x43094): the delta is signed, so
    // a backward wall step between the reads keeps the chapter. Pass it
    // through verbatim — the positive-only clamp would expire prematurely.
    const expiryExtraMs = box.expirySample;
    box.expirySample = null;
    const verdict = c.rop2VmFn('pollTimer').call(c.rop2.session, 1, expiryExtraMs, { allowSignedExtra: true });
    // This drawTimer already painted its eight entry-sampled cells. Do not
    // hand the VM's pending expiry overlay to the next owner.
    if (verdict === 'expiry') c.rop2.session?.takeTimerExpiryPaint?.();
    if (c.rop2.session?.snapshot()?.wait !== 'minigame' || !c.rop2.session?.game?.timer2?.loaded) {
      if (c.state.mini.active) abortRop2Minigame(c, 'timerExpiry');
    }
  }
  return { onPreRoomTimer, onPostRoomTimer };
}

/**
 * @param {any} c
 * @param {any} miniRoomTimer
 * @param {number} spaceFrm
 * @param {any} hooks
 * @returns {any}
 */
export function buildRop2MiniPlan(c, miniRoomTimer, spaceFrm, hooks) {
  const mini = c.state.mini.active;
  return (c.describeRoP2MinigameDraw ?? describeRoP2MinigameDraw)(mini.state, {
    ...mini.env,
    texts: mini.texts ?? undefined,
    lcdW: c.canvas.width,
    lcdH: c.canvas.height,
    roomTimer: miniRoomTimer,
    // MiniGame_Render @ 0x686f0 calls the SAME GameFrame_drawUI: the strip pair
    // rides the live shared _iSpaceFrm, not constant 255.
    spaceFrm: spaceFrm ?? 0,
    // ANA-01: the popup arrow blinks on the live MainFrame[0]
    // (EventMgr_drawDnArrow @ 0x39ec4), never a per-mount counter.
    gameFrameCount: c.rop2.session?.gameFrameCount ?? mini.state.frameCount,
    sampleNow: () => readRop2WallMs(c),
    onPreRoomTimer: hooks.onPreRoomTimer,
    onPostRoomTimer: hooks.onPostRoomTimer,
    renderFamily: mini.renderPending ? /** @param {any} draw */ (draw) => {
      const pending = mini.renderPending;
      mini.renderPending = null;
      rop2MiniStep(c, { ...pending, draw });
      return c.state.mini.active?.state ?? mini.state;
    } : null,
  });
}

/**
 * @param {any} c
 * @returns {void}
 */
export function paintRop2MiniFrame(c) {
  const d = c.canvas.dataset;
  const mini = c.state.mini.active;
  if (!mini) return;
  if (!mini.art) { d.rop2MiniArt = 'pending'; return; }
  try {
    const miniRoomTimer = readRop2MiniRoomTimer(c);
    const spaceFrm = readRop2MiniSpaceFrame(c);
    const plan = buildRop2MiniPlan(c, miniRoomTimer, spaceFrm, makeRop2MiniRoomTimerHooks(c));
    (c.validateRoP2MinigameArt ?? validateRoP2MinigameArt)(plan, mini.art);
    const audit = (c.paintRoP2Minigame ?? paintRoP2Minigame)(c.renderer.ctx, plan, mini.art);
    // The full audit rides the dataset UNTRUNCATED: the Timing audit's
    // `images` array alone overruns any small slice, and the QA reader
    // JSON.parses it to reach the timerStrip op's `remainingMs`.
    d.rop2MiniPaint = JSON.stringify(audit);
    d.rop2MiniArt = 'painted';
    mini.firstRenderDone = true;
    publishRop2MiniState(c);
    drainRop2MiniSfxCues(c);
    const pendingAbort = c.state.mini.active?.pendingAbort;
    if (pendingAbort) abortRop2Minigame(c, pendingAbort, { immediate: true });
  } catch (/** @type {any} */ error) {
    d.rop2MiniError = String(error?.message ?? error);
  }
}
