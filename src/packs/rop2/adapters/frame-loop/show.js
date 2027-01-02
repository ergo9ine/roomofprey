// @ts-check
import {
  getRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs,
} from '../../domain/cadence.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { readRop2WallMs } from '../state.js';
import { ROP2_MG_POPUP_PLAY, clampFrameWallDelta } from './shared.js';

/**
 * S10-04: EventMgr_STimerPause @ 0x3a25c pause edge reads MC_knlCurrentTime at
 * the key/touch and stores accum - anchor + now.
 * @param {any} c
 * @param {{ touch?: boolean }} [via]
 * @returns {void}
 */
export function rop2FoldSelectTimerWall(c, via) {
  const touchHead = via?.touch === true && Number.isFinite(c.rop2?.touchHeadElapsedMs) && c.rop2.touchHeadElapsedMs > 0;
  try {
    const anchor = readRop2SelectWallAnchor(c);
    const now = readRop2WallMs(c);
    // ORIGINAL-BUG P2-S02-R5-01: banked signed accum + now - anchor without
    // zero-clamping; only a caller with no pump anchor keeps the slice delta.
    const sinceMs = anchor > 0
      ? Math.floor(now - anchor)
      : (touchHead ? Math.floor(c.rop2.touchHeadElapsedMs) : 0);
    if (sinceMs !== 0) c.rop2VmFn('foldSelectTimerWall').call(c.rop2.session, sinceMs);
    if (anchor > 0 || touchHead) {
      c.rop2?.session?.noteSelectMidFrameOffset?.(0);
      if (c.rop2.selectClockSampleAt > 0) c.rop2.selectClockSampleAt = 0;
    }
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}

/**
 * S18-R3-02: the countdown is accounted through its last Render sample
 * (selectClockSampleAt); fall back to the frame-head stamp plus the mid-frame
 * resume offset.
 * @param {any} c
 * @returns {number}
 */
export function readRop2SelectWallAnchor(c) {
  const midOff = c.rop2?.session?._selectMidFrameOffsetMs > 0 ? c.rop2.session._selectMidFrameOffsetMs : 0;
  const now = readRop2WallMs(c);
  const lastSample = c.state.frame.lastSample;
  const synced = c.rop2?.selectClockSampleAt > 0
    && !(lastSample > 0 && lastSample < 1e9 && now < 1e9 && c.rop2.selectClockSampleAt > 1e11);
  if (synced) return c.rop2.selectClockSampleAt;
  return lastSample > 0 ? lastSample + midOff : 0;
}

/**
 * The show-resume clock anchors (feature-flagged freeze paths included).
 * @param {any} c
 * @param {number} showAt
 * @param {boolean} playInheritedRunning
 * @param {boolean} goModalPaused
 * @param {boolean} loaderReturn
 * @returns {void}
 */
export function updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, goModalPaused, loaderReturn) {
  const rop2 = c.rop2;
  if (playInheritedRunning && !goModalPaused && !loaderReturn) rop2.lastClockSampleAt = showAt;
  const showSel = rop2.session?.wait === 'select' ? rop2.session.select : null;
  rop2.selectClockSampleAt = (showSel && Number.isInteger(showSel.timerTotalSec)
    && showSel.timerTotalSec > 0 && showSel.timerPaused !== true) ? showAt : 0;
  const showTimer2 = rop2.session?.game?.timer2;
  rop2.chapterClockSampleAt = (!rop2.session?.entrySettle && showTimer2?.loaded && showTimer2.limitMs > 0 && !showTimer2.paused)
    ? showAt : 0;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} whole
 * @param {boolean} accruePlay
 * @returns {void}
 */
export function accrueRop2HiddenEventWholeMs(c, snap, whole, accruePlay) {
  if (whole === 0) return;
  try {
    if (snap.wait === 'select') c.rop2.session.advanceSelectClock(whole, { commit: false });
    if (accruePlay) c.rop2VmFn('accruePlayTime').call(c.rop2.session, whole);
    if (!c.rop2.session?.entrySettle) c.rop2VmFn('accrueChapterTime').call(c.rop2.session, whole);
  } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} whole
 * @param {number} showAt
 * @param {boolean} playInheritedRunning
 * @returns {void}
 */
export function accrueRop2HiddenEventWaitAtShow(c, snap, whole, showAt, playInheritedRunning) {
  if (!snap || snap.error || snap.wait === 'minigame') return;
  const eventActive = c.rop2.collSaveBusy === true || snap.wait !== null
    || (snap.queue?.length ?? 0) > 0 || (c.rop2.session.funcQueue?.length ?? 0) > 0;
  if (!eventActive) return;
  const loaderReturn = snap.wait === 'loader'
    && (snap.pendingLoader?.kind ?? c.rop2.session?.pendingLoader?.kind) === 5;
  const goModalPaused = snap.wait === 'gameover'
    && c.state.session.host?.gameover?.status()?.playtimePaused === true;
  accrueRop2HiddenEventWholeMs(c, snap, whole, playInheritedRunning && !goModalPaused && !loaderReturn);
  updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, goModalPaused, loaderReturn);
}

/**
 * EventMgr_ShowNotify @ 0x43138 clock accrual core: the hidden interval and
 * whether the active owner inherited a running playtime clock. Exported for
 * the native-canvas audit harnesses; `rop2FrameOwnerOnce`'s show-resume path
 * keeps the exact behavior through `accrueRop2HiddenEventClockAtShow`.
 * @param {{ rop2: any, session: any, eventHiddenAt: number | null, miniHiddenAt: number | null, policy: any, nowMs?: number, gameStarted?: boolean }} deps
 * @returns {{ whole: number, playInheritedRunning: boolean } | null}
 */
export function accrueHiddenEventClockAtShow({
  rop2, session, eventHiddenAt, miniHiddenAt, policy, nowMs = Date.now(), gameStarted = rop2?.gameStarted,
}) {
  if (eventHiddenAt === null || !gameStarted || rop2?.worldSaveStep !== 0 || rop2?.mini) return null;
  void miniHiddenAt;
  const floored = Math.floor(nowMs - eventHiddenAt);
  const whole = floored < 0
    && applyRoP2Patch(policy ?? null, 'ROP2-B24', 'EventMgr_ShowNotify:clamp-negative-delta', { rawDeltaMs: floored })
    ? 0 : floored;
  const liveSession = session ?? rop2.session;
  const playInheritedRunning = !rop2.playtimePaused
    && !liveSession?.playTimePaused
    && !liveSession?.entrySettle
    && liveSession?._playtimePausedByModal !== true;
  return { whole, playInheritedRunning };
}

/**
 * @param {any} c
 * @param {number} showAt
 * @param {any} snapForShow
 * @returns {void}
 */
export function accrueRop2HiddenEventClockAtShow(c, showAt, snapForShow) {
  const rop2 = c.rop2;
  if (c.state.frame.eventHiddenAt === null || !c.state.session.gameStarted
    || c.state.save.worldSaveStep !== 0 || c.state.mini.active) return;
  const accrued = accrueHiddenEventClockAtShow({
    // The pre-extraction closure read rop2GameStarted / rop2WorldSaveStep /
    // rop2Mini; mirror them from the explicit host containers so the pure
    // clock core sees the same words.
    rop2: {
      gameStarted: c.state.session.gameStarted,
      worldSaveStep: c.state.save.worldSaveStep,
      mini: c.state.mini.active,
      playtimePaused: rop2.playtimePaused,
    },
    session: rop2.session,
    eventHiddenAt: c.state.frame.eventHiddenAt,
    miniHiddenAt: c.state.mini.hiddenAt,
    policy: c.patchPolicy,
    nowMs: showAt,
    gameStarted: c.state.session.gameStarted,
  });
  if (!accrued) return;
  const { whole, playInheritedRunning } = accrued;
  // Approved ROP2-B07: freeze active EventMgr/banner/QuickMenu/choice-notebook
  // clocks while the app is hidden.
  if (c.patchPolicy?.isEnabled('ROP2-B07')) {
    c.patchPolicy.patchFired({
      id: 'ROP2-B07',
      site: 'EventMgr_ShowNotify:freeze-hidden-clocks',
      detail: { hiddenMs: whole, wait: snapForShow?.wait ?? null },
    });
    updateRop2ShowClockAnchors(c, showAt, playInheritedRunning, false, false);
    return;
  }
  if (c.state.qm.active?.open) {
    if (!playInheritedRunning) return;
    if (whole !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, whole); } catch { /* expected: session not ready */ }
    }
    rop2.lastClockSampleAt = showAt;
    return;
  }
  if (c.state.menu.active.isOpen()) {
    if (!playInheritedRunning) return;
    if (whole !== 0) c.rop2AccrueInheritedMenuPlaytime(whole);
    if (c.rop2MenuInheritsPlaytime()) rop2.lastClockSampleAt = showAt;
    return;
  }
  if (rop2.menuLoading) {
    if (rop2.menuLoading.origin !== 'select' || !playInheritedRunning) return;
    if (whole !== 0) c.rop2AccrueInheritedMenuPlaytime(whole);
    rop2.lastClockSampleAt = showAt;
    return;
  }
  accrueRop2HiddenEventWaitAtShow(c, snapForShow, whole, showAt, playInheritedRunning);
}

/**
 * @param {any} c
 * @param {boolean} isIdleForShow
 * @returns {void}
 */
export function unpauseRop2GameFrameAtShow(c, isIdleForShow) {
  if (!c.state.session.gameStarted) return;
  const rop2 = c.rop2;
  const menuBusy = c.state.menu.active.isOpen() || Boolean(rop2.menuLoading);
  const saveBusy = c.state.save.worldSaveStep !== 0 || rop2.collSaveBusy === true;
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) {
    rop2.playtimePaused = false;
    rop2.gameplayResumeAt = readRop2WallMs(c);
    try { c.rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
    return;
  }
  if (mini || menuBusy || c.state.qm.active?.open || saveBusy || !isIdleForShow) return;
  // S05-02: GameFrame_ShowNotify @ 0x43138 calls GameFrame_PlaytimePause(0)
  // @ 0x43148, then GameFrame_TimerPause(0) @ 0x43154 in native order.
  const playtimeResumeNow = readRop2WallMs(c);
  rop2.playtimePaused = false;
  try { c.rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
  rop2.gameplayResumeAt = playtimeResumeNow;
  rop2.resumeShowArmed = true;
  const timerResumeNow = readRop2WallMs(c);
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
  const idleTimer2 = c.rop2.session?.game?.timer2;
  rop2.chapterClockSampleAt = (idleTimer2 && idleTimer2.loaded && idleTimer2.limitMs > 0 && !idleTimer2.paused)
    ? timerResumeNow : 0;
}

/**
 * [P2-TC-02] the active timed minigame ctx clock accrues across the hide.
 * @param {any} c
 * @param {number} showAt
 * @returns {void}
 */
export function accrueRop2HiddenMiniClockAtShow(c, showAt) {
  const mini = c.state.mini.active;
  if (c.state.mini.hiddenAt !== null && mini && mini.state && mini.state.timer) {
    const hiddenGapMs = clampFrameWallDelta(c, showAt - c.state.mini.hiddenAt, 'MiniGame_ShowNotify:clamp-negative-ctx-gap');
    // Approved ROP2-B08: freeze the timed minigame ctx countdown while hidden.
    if (c.patchPolicy?.isEnabled('ROP2-B08')) {
      c.patchPolicy.patchFired({
        id: 'ROP2-B08',
        site: 'MiniGame_ShowNotify:freeze-ctx-timer',
        detail: { hiddenGapMs },
      });
      c.rop2.miniCtxWallAt = showAt;
      c.state.mini.hiddenAt = null;
      return;
    }
    // ORIGINAL-BUG P2-S18-09 / P2-S18-R4-V01: the ctx deadline keeps running
    // while hidden and retains signed realtime corrections.
    if (Number.isFinite(showAt - c.state.mini.hiddenAt)) {
      mini.clockMs += hiddenGapMs;
      c.rop2.miniCtxWallAt = showAt;
    }
  }
  c.state.mini.hiddenAt = null;
}

/**
 * ORIGINAL-BUG P2-S13-R2-V01: a hide during the op20 loader leaves
 * PlaytimePause unset and the whole hidden interval is banked into _lPlayTime.
 * @param {any} c
 * @param {number} showAt
 * @returns {void}
 */
export function accrueRop2HiddenLoaderGapAtShow(c, showAt) {
  const rop2 = c.rop2;
  const mini = c.state.mini.active;
  if (c.state.frame.eventHiddenAt === null || !c.state.session.gameStarted
    || rop2.playtimePaused || rop2.session?.playTimePaused
    || rop2.session?.entrySettle || rop2.session.wait !== 'minigame'
    || (mini && mini.slices !== 0) || rop2.miniMounting) return;
  const loaderGapMs = clampFrameWallDelta(c, showAt - c.state.frame.eventHiddenAt, 'LoadFrame_ShowNotify:clamp-negative-delta');
  if (c.patchPolicy?.isEnabled('ROP2-B07')) {
    c.patchPolicy.patchFired({ id: 'ROP2-B07', site: 'LoadFrame_ShowNotify:freeze-op20-loader-playtime', detail: { loaderGapMs } });
  } else if (Number.isFinite(loaderGapMs) && loaderGapMs !== 0) {
    try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, loaderGapMs); } catch { /* expected: session not ready */ }
  }
  rop2.lastClockSampleAt = showAt;
}

/**
 * ORIGINAL-BUG P2-S06-18 / P2-S13-V01: resume forces 50 ms unless the user
 * FPS patch (ROP2-B15) keeps the configured default.
 * @param {any} c
 * @returns {void}
 */
export function applyRop2ResumeFrameRateAtShow(c) {
  const preserveUserFps = c.state.session.gameStarted && c.patchPolicy?.isEnabled('ROP2-B15');
  const defaultSliceMs = typeof getRoP2DefaultFrameSliceMs === 'function' ? getRoP2DefaultFrameSliceMs() : 50;
  let resumeSliceMs = 50;
  if (preserveUserFps && defaultSliceMs !== 50) {
    resumeSliceMs = defaultSliceMs;
    c.patchPolicy.patchFired({ id: 'ROP2-B15', site: 'MainFrame_ShowNotify:preserve-user-fps', detail: { resumeSliceMs } });
    try { setRoP2FrameSliceMs(resumeSliceMs); } catch { /* expected: cadence */ }
  } else {
    try { setRoP2FrameSliceMs(50); } catch { /* expected: cadence */ }
  }
  if (c.state.session.hostCtx) c.state.session.hostCtx.gameTickMs = resumeSliceMs;
  c.canvas.dataset.rop2FrameSliceMs = String(resumeSliceMs);
}

/**
 * ORIGINAL-BUG P2-S13-06: GameFrame_ShowNotify @ 0x4314c unconditionally
 * unpauses the chapter timer on resume.
 * @param {any} c
 * @returns {void}
 */
export function resumeRop2MiniChapterTimerAtShow(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const keepMiniPopupPaused = mini.state?.popup !== ROP2_MG_POPUP_PLAY
    && c.patchPolicy?.isEnabled('ROP2-B08');
  if (keepMiniPopupPaused) {
    c.patchPolicy.patchFired({ id: 'ROP2-B08', site: 'MiniGame_ShowNotify:keep-chapter-paused-behind-popup', detail: { popup: mini.state?.popup } });
    return;
  }
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
  c.rop2.chapterClockSampleAt = readRop2WallMs(c);
}

/**
 * The resume-show body of the first admitted frame after `rop2OnAppShow`.
 * @param {any} c
 * @param {number} nowMs
 * @returns {number}
 */
export function resumeRop2ShowOnFrame(c, nowMs) {
  const rop2 = c.rop2;
  const resumePending = c.state.frame.resumeShowPending || Boolean(rop2?.resumeShowPending);
  if (!resumePending) return nowMs;
  c.state.frame.resumeShowPending = false;
  if (rop2) rop2.resumeShowPending = false;
  c.state.frame.resumeAudioPending = false;
  if (rop2) rop2.resumeAudioPending = false;
  // S16 / P2L9-NAT-01: SM_PlayBg(1) on the GL thread at
  // NativeBridge.surfaceCreated -> nativeResumeApp -> MainFrame_ShowNotify.
  try { c.state.session.host.audio.resume(); } catch { /* expected: adapter best-effort */ }
  try { c.state.session.host.title.showNotify?.(); } catch { /* expected: adapter best-effort */ }
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = 0;
  rop2.selectClockSampleAt = 0;
  if (!c.state.session.gameStarted || (c.state.mini.active && c.state.mini.active.artPending)) {
    rop2.chapterClockSampleAt = 0;
  }
  let snapForShow = null;
  try { snapForShow = rop2.session.snapshot(); } catch { snapForShow = null; }
  const isIdleForShow = readRop2ShowIdle(c, snapForShow);
  const showAt = isIdleForShow ? 0 : readRop2WallMs(c);
  accrueRop2HiddenMiniClockAtShow(c, showAt);
  accrueRop2HiddenEventClockAtShow(c, showAt, snapForShow);
  accrueRop2HiddenLoaderGapAtShow(c, showAt);
  c.state.frame.eventHiddenAt = null;
  unpauseRop2GameFrameAtShow(c, isIdleForShow);
  applyRop2ResumeFrameRateAtShow(c);
  resumeRop2MiniChapterTimerAtShow(c);
  // MainFrame_ShowNotify @ 0x5c078 -> MyTimer_setTimer @ 0x68c34 (delay 10) ->
  // MC_knlSetTimer @ 0x79bb4. timerLoop @ 0x80a6c then reads currentTime again.
  const armNow = readRop2WallMs(c);
  c.state.frame.due = armNow + 10;
  c.state.frame.lastSample = armNow;
  return readRop2WallMs(c);
}

/**
 * @param {any} c
 * @param {any} snapForShow
 * @returns {boolean}
 */
export function readRop2ShowIdle(c, snapForShow) {
  if (c.state.mini.active || c.state.save.worldSaveStep !== 0) return false;
  if (c.state.qm.active?.open || c.state.menu.active.isOpen()) return false;
  if (c.rop2.menuLoading || !snapForShow || snapForShow.error) return false;
  if (snapForShow.wait !== null) return false;
  if ((snapForShow.queue?.length ?? 0) !== 0) return false;
  return (c.rop2.session?.funcQueue?.length ?? 0) === 0;
}
