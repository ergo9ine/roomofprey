// @ts-check
import {
  rop2GameFrameKeyReleased, rop2TakeTouchPoint,
} from '../../presentation/ui/key-latch.js';
import { ROP2_NOKEY } from '../../presentation/ui/keys.js';
import { readRop2WallMs } from '../state.js';
import { framePatchFlag } from './shared.js';

/**
 * ORIGINAL-BUG P2-S21-V01: the Android bridge drops key UPs while paused and
 * GameFrame_HideNotify @ 0x43158 never clears _iKeyCode.
 * @param {any} c
 * @returns {void}
 */
export function releaseRop2HeldKeyAtHide(c) {
  if (!c.patchPolicy?.isEnabled('ROP2-B12')) return;
  try {
    const latch = c.state.input.keyLatch;
    if (!latch || latch.code === ROP2_NOKEY) return;
    c.patchPolicy.patchFired({ id: 'ROP2-B12', site: 'GameFrame_HideNotify:release-held-key', detail: { code: latch.code } });
    rop2GameFrameKeyReleased(latch, /** @type {any} */ ({ forceClear: true, policy: c.patchPolicy }));
  } catch { /* expected: isolated harness evaluates without a live latch */ }
}

/**
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @param {string} id
 * @returns {number}
 */
export function clampRop2HideDelta(c, rawMs, site, id = 'ROP2-B24') {
  const floored = Math.floor(rawMs);
  return floored < 0 && framePatchFlag(c, id, site, { rawDeltaMs: floored }) ? 0 : floored;
}

/**
 * @param {any} c
 * @param {number} startMs
 * @param {number} hideNow
 * @param {string} site
 * @returns {number}
 */
export function readRop2HideSpan(c, startMs, hideNow, site) {
  return startMs > 0 ? clampRop2HideDelta(c, hideNow - startMs, site) : 0;
}

/**
 * S14-02: the deferred hide body for a minigame still mounting.
 * @param {any} c
 * @returns {void}
 */
export function runRop2DeferredMiniHideExec(c) {
  const rop2 = c.rop2;
  c.state.frame.visibilityGen += 1;
  if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
  const execNow = readRop2WallMs(c);
  const deferredStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  const deferredFracMs = readRop2HideSpan(c, deferredStart, execNow, 'MiniGame_HideNotify:clamp-negative-deferred-delta');
  if (deferredFracMs !== 0) {
    if (!rop2.playtimePaused) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
    }
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
  }
  rop2.playtimePaused = true;
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = 0;
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
  c.state.mini.hiddenAt = execNow;
  c.state.frame.eventHiddenAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.state.frame.resumeAudioPending = false;
  if (rop2) rop2.resumeAudioPending = false;
  try { c.state.session.host.audio.suspend(); } catch { /* expected: adapter best-effort */ }
  if (!framePatchFlag(c, 'ROP2-B22', 'nativePauseApp:preserve-lcd-texture', { deferred: true })) {
    try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function queueRop2DeferredMiniHide(c) {
  const rop2 = c.rop2;
  const hideNow = readRop2WallMs(c);
  c.state.frame.eventHiddenAt = hideNow;
  rop2.miniMountHideAt = hideNow;
  (rop2.miniLoadInputs ??= []).push({
    kind: 'hide',
    requestedAt: hideNow,
    exec: () => runRop2DeferredMiniHideExec(c),
  });
  c.state.frame.appHidden = true;
  rop2.appHidden = true;
  c.state.mini.hiddenAt = null;
  c.state.frame.eventHiddenAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.canvas.dataset.rop2Hidden = '1';
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function enterRop2HideResumePending(c) {
  const rop2 = c.rop2;
  const resumePending = c.state.frame.resumeShowPending || Boolean(rop2?.resumeShowPending);
  if (!resumePending) return false;
  c.state.frame.visibilityGen += 1;
  if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
  c.rop2FlushDeferredInputs?.();
  try { rop2TakeTouchPoint(c.state.input.keyLatch); } catch { /* expected: best effort */ }
  c.state.frame.appHidden = true;
  if (rop2) rop2.appHidden = true;
  c.canvas.dataset.rop2Hidden = '1';
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function cancelRop2PumpAtHide(c) {
  if (!c.state.frame.pumpRaf) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.state.frame.pumpRaf);
  c.state.frame.pumpRaf = 0;
}

/**
 * MiniGame_HideNotify ctx-clock bank.
 * @param {any} c
 * @param {{ hideNow: number, activeFracMs: number }} clocks
 * @returns {void}
 */
export function bankRop2HiddenMiniOnHide(c, clocks) {
  const rop2 = c.rop2;
  const mini = c.state.mini.active;
  const hasTimer = Boolean(mini?.state?.timer);
  if (rop2?.miniCtxWallAt != null) {
    // P2L9-INT-01: consume the pending ctx wall anchor once.
    if (hasTimer) mini.clockMs += clampRop2HideDelta(c, clocks.hideNow - rop2.miniCtxWallAt, 'MiniGame_HideNotify:clamp-negative-ctx-wall');
    rop2.miniCtxWallAt = null;
  } else if (clocks.activeFracMs !== 0 && hasTimer && mini.slices > 0) {
    mini.clockMs += clocks.activeFracMs;
  }
  if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
    try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
  }
  rop2.playtimePaused = true;
  // GameFrame_HideNotify @ 0x43158 -> GameFrame_TimerPause(1) @ 0x43170
  // samples its own clock at 0x43104 independently from playtime at 0x42fd4.
  const miniChapFracMs = computeRop2MiniChapFracMs(c, readRop2WallMs(c), clocks.activeFracMs);
  try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: session not ready */ }
  if (miniChapFracMs !== 0) {
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, miniChapFracMs); } catch { /* expected: session not ready */ }
  }
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {number} timerPauseNow
 * @param {number} activeFracMs
 * @returns {number}
 */
export function computeRop2MiniChapFracMs(c, timerPauseNow, activeFracMs) {
  const session = c.rop2.session;
  const precharged = session?._roomTimerRenderPrechargedMs ?? 0;
  if (precharged > 0 && typeof session?._frameHeadAt === 'number' && session._frameHeadAt > 0) {
    return clampRop2HideDelta(c, timerPauseNow - session._frameHeadAt, 'MiniGame_HideNotify:clamp-negative-chapter-head') - precharged;
  }
  const start = c.rop2.chapterClockSampleAt > 0
    ? c.rop2.chapterClockSampleAt
    : (c.rop2.gameplayResumeAt > 0 ? c.rop2.gameplayResumeAt : Math.max(0, timerPauseNow - activeFracMs));
  let frac = start > 0 ? clampRop2HideDelta(c, timerPauseNow - start, 'MiniGame_HideNotify:clamp-negative-chapter') : 0;
  if (precharged > 0) frac -= precharged;
  return frac;
}

/**
 * S02-01: the EventMgr hide callbacks never pause STimer/_lPlayTime/chapter.
 * @param {any} c
 * @param {{ hideSnap: any, canAccruePlay: boolean, selFracMs: number, chapFracMs: number, activeFracMs: number }} ctx
 * @returns {void}
 */
export function accrueRop2HiddenEventFractions(c, ctx) {
  const { hideSnap, canAccruePlay, selFracMs, chapFracMs, activeFracMs } = ctx;
  const loaderReturn = hideSnap.wait === 'loader'
    && (hideSnap.pendingLoader?.kind ?? c.rop2.session?.pendingLoader?.kind) === 5;
  const goModalPaused = hideSnap.wait === 'gameover'
    && Boolean(c.state.session.host?.gameover?.status()?.playtimePaused);
  try {
    if (hideSnap.wait === 'select' && selFracMs !== 0) {
      c.rop2.session.advanceSelectClock(selFracMs, { commit: false });
    }
    if (canAccruePlay && !goModalPaused && !loaderReturn) {
      c.rop2VmFn('accruePlayTime').call(c.rop2.session, activeFracMs);
    }
    if (chapFracMs !== 0 && !c.rop2.session?.entrySettle) {
      c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapFracMs);
    }
  } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} hideSnap
 * @param {any} clocks
 * @returns {void}
 */
export function bankRop2HiddenMiniOrEventOnHide(c, hideSnap, clocks) {
  const rop2 = c.rop2;
  if (hideSnap.wait === 'minigame') {
    if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
    }
    return;
  }
  const eventActive = rop2.collSaveBusy === true || hideSnap.wait !== null
    || (hideSnap.queue?.length ?? 0) > 0 || (rop2.session?.funcQueue?.length ?? 0) > 0;
  if (!eventActive) return;
  const canAccruePlay = clocks.activeFracMs !== 0 && !rop2.playtimePaused
    && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
  accrueRop2HiddenEventFractions(c, {
    hideSnap, canAccruePlay, selFracMs: clocks.selFracMs, chapFracMs: clocks.chapFracMs,
    activeFracMs: clocks.activeFracMs,
  });
}

/**
 * @param {any} c
 * @param {{ activeFracMs: number, hideNow: number }} clocks
 * @returns {void}
 */
export function bankRop2IdleGameFrameOnHide(c, clocks) {
  const rop2 = c.rop2;
  if (!rop2.session?.entrySettle) {
    if (clocks.activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, clocks.activeFracMs); } catch { /* expected: session not ready */ }
    }
    const timerPauseNow = readRop2WallMs(c);
    const idleChapFracMs = c.rop2.chapterClockSampleAt > 0
      ? clampRop2HideDelta(c, timerPauseNow - c.rop2.chapterClockSampleAt, 'GameFrame_HideNotify:clamp-negative-idle-chapter') : 0;
    if (idleChapFracMs !== 0) {
      try { c.rop2VmFn('accrueChapterTime').call(rop2.session, idleChapFracMs); } catch { /* expected: session not ready */ }
    }
  }
  rop2.playtimePaused = true;
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} clocks
 * @returns {void}
 */
export function bankRop2HiddenGameFrameOnHide(c, clocks) {
  const rop2 = c.rop2;
  let hideSnap = null;
  try { hideSnap = rop2.session.snapshot(); } catch { hideSnap = null; }
  const gameFrameIdle = rop2.collSaveBusy !== true && !!hideSnap && !hideSnap.error && hideSnap.wait === null
    && (hideSnap.queue?.length ?? 0) === 0
    && (rop2.session?.funcQueue?.length ?? 0) === 0;
  if (gameFrameIdle) {
    bankRop2IdleGameFrameOnHide(c, clocks);
    return;
  }
  if (hideSnap && !hideSnap.error) bankRop2HiddenMiniOrEventOnHide(c, hideSnap, clocks);
}

/**
 * The game-started hide branch (mini / quick menu / menu / game frame).
 * @param {any} c
 * @param {{ activeStart: number, hideNow: number, selFracMs: number, chapFracMs: number }} clocks
 * @returns {void}
 */
export function bankRop2StartedHide(c, clocks) {
  const rop2 = c.rop2;
  const { activeStart, hideNow, selFracMs, chapFracMs } = clocks;
  const activeFracMs = readRop2HideSpan(c, activeStart, hideNow, 'GameFrame_HideNotify:clamp-negative-playtime');
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) {
    bankRop2HiddenMiniOnHide(c, { activeFracMs, hideNow });
    return;
  }
  if (mini || c.state.save.worldSaveStep !== 0) return;
  if (c.state.qm.active?.open) {
    accrueRop2HideActivePlaytime(c, activeFracMs);
    return;
  }
  if (c.state.menu.active.isOpen() || rop2.menuLoading) {
    bankRop2HiddenMenuPlaytime(c, activeFracMs);
    return;
  }
  bankRop2HiddenGameFrameOnHide(c, { activeFracMs, hideNow, selFracMs, chapFracMs });
}

/**
 * @param {any} c
 * @param {number} activeFracMs
 * @returns {void}
 */
export function accrueRop2HideActivePlaytime(c, activeFracMs) {
  const rop2 = c.rop2;
  if (activeFracMs === 0 || rop2.playtimePaused || rop2.session?.playTimePaused || rop2.session?.entrySettle) return;
  try { c.rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* expected: session not ready */ }
}

/**
 * A GameMenu opened by EventMgr over a live choice inherits the running
 * playtime clock; an idle-origin menu keeps its explicit PlaytimePause(1).
 * @param {any} c
 * @param {number} activeFracMs
 * @returns {void}
 */
export function bankRop2HiddenMenuPlaytime(c, activeFracMs) {
  const rop2 = c.rop2;
  let menuInherits = false;
  try { menuInherits = c.rop2MenuInheritsPlaytime(); } catch { menuInherits = false; }
  if (!menuInherits) return;
  if (activeFracMs === 0 || rop2.playtimePaused || rop2.session?.playTimePaused || rop2.session?.entrySettle) return;
  c.rop2AccrueInheritedMenuPlaytime(activeFracMs);
}

/**
 * S18-17 / S23-08: NetMenu_HideNotify @ 0x6aae8 -> Network_Error @ 0x693ec ->
 * state 23 immediately; the resume Render draws T_MAINM[35] (@ 0x6bd50).
 * @param {any} c
 * @returns {void}
 */
export function cancelRop2NetManageAtHide(c) {
  const overlay = c.state.menu.optOverlay;
  if (overlay?.netmanage?.netState !== 24) return;
  overlay.netmanage = {
    ...overlay.netmanage,
    netState: 23,
    cursor: 1,
    connElapsedMs: 0,
    connAccumMs: 0,
    paintConn: null,
  };
  c.rop2ApplyNetworkCadence(false);
}

/**
 * A GameMenu opened by EventMgr over a live choice inherits the running
 * playtime clock; the hide banks its frame-head precharges in that case only.
 * @param {any} c
 * @returns {boolean}
 */
export function readRop2MenuInheritsChoice(c) {
  try { return Boolean(c.state.session.gameStarted && c.rop2MenuInheritsPlaytime()); } catch { return false; }
}

/**
 * Clear the session's frame-head clock precharges unless a live minigame owns
 * them (a mounting minigame keeps its own clock until the deferred hide runs).
 * @param {any} c
 * @returns {void}
 */
export function clearRop2PrechargesIfMiniInactive(c) {
  const mini = c.state.mini.active;
  if (mini && !mini.artPending) return;
  try { c.rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {number} hideNow
 * @param {boolean} menuInheritsChoice
 * @returns {void}
 */
export function settleRop2ClockAnchorsAtHide(c, hideNow, menuInheritsChoice) {
  c.rop2.gameplayResumeAt = 0;
  c.rop2.resumeShowArmed = false;
  c.rop2.lastClockSampleAt = 0;
  c.rop2.selectClockSampleAt = 0;
  c.rop2.chapterClockSampleAt = 0;
  if (menuInheritsChoice) clearRop2PrechargesIfMiniInactive(c);
  try { c.rop2.session?.clearRoomTimerRenderPrecharge?.(); } catch { /* expected: session not ready */ }
  c.state.frame.appHidden = true;
  c.rop2.appHidden = true;
  c.state.mini.hiddenAt = hideNow; // [P2-TC-02] the ctx clock keeps accruing
  c.rop2.miniCtxWallAt = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
}

/**
 * The pack-2 lifecycle hide owner (MainFrame_HideNotify @ 0x5c0a8).
 * @param {any} c
 * @returns {void}
 */
export function rop2OnAppHide(c) {
  if (!c.gate.isCurrent(c.token) || c.state.frame.appHidden) return;
  if (beginRop2Hide(c)) return;
  c.state.frame.visibilityGen += 1;
  if (c.rop2) c.rop2.visibilityGen = (c.rop2.visibilityGen ?? 0) + 1;
  // S18-R4-08: GameFrame_HideNotify @ 0x43158 calls SM_StopSound @ 0x4315c
  // FIRST, before PlaytimePause(1) @ 0x43164 and TimerPause(1) @ 0x43170.
  try { c.state.session.host.audio.suspend(); } catch { /* expected: adapter best-effort */ }
  const hideNow = readRop2WallMs(c);
  c.state.frame.eventHiddenAt = hideNow;
  const fracts = readRop2HideFractions(c, hideNow);
  const menuInheritsChoice = readRop2MenuInheritsChoice(c);
  if (!menuInheritsChoice) clearRop2PrechargesIfMiniInactive(c);
  if (c.state.session.gameStarted) {
    bankRop2StartedHide(c, { activeStart: fracts.activeStart, hideNow, selFracMs: fracts.selFracMs, chapFracMs: fracts.chapFracMs });
  }
  settleRop2ClockAnchorsAtHide(c, hideNow, menuInheritsChoice);
  finalizeRop2Hide(c);
}

/**
 * @param {any} c
 * @returns {boolean} true when the hide was fully handled early
 */
export function beginRop2Hide(c) {
  cancelRop2PumpAtHide(c);
  releaseRop2HeldKeyAtHide(c);
  c.state.input.hostBoundary?.flush(); // 198 @ 0x3d1a4: touch UPs precede pause
  if (enterRop2HideResumePending(c)) return true;
  c.state.frame.resumeShowPending = false;
  if (c.rop2) c.rop2.resumeShowPending = false;
  // NetMenu_HideNotify @ 0x6aae8 (S23-11): an outstanding request errors now.
  try { c.state.session.host.title.hideNotify?.(); } catch { /* expected: adapter best-effort */ }
  const rop2 = c.rop2;
  if (!c.state.session.gameStarted || c.state.mini.active || !rop2.miniMounting) return false;
  queueRop2DeferredMiniHide(c);
  return true;
}

/**
 * @param {any} c
 * @param {number} hideNow
 * @returns {{ activeStart: number, selFracMs: number, chapFracMs: number }}
 */
export function readRop2HideFractions(c, hideNow) {
  const rop2 = c.rop2;
  const activeStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  const selStart = rop2.selectClockSampleAt > 0 ? rop2.selectClockSampleAt : activeStart;
  const selFracMs = readRop2HideSpan(c, selStart, hideNow, 'GameFrame_HideNotify:clamp-negative-select');
  const chapStart = rop2.chapterClockSampleAt > 0
    ? rop2.chapterClockSampleAt
    : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : activeStart);
  const chapFracMs = readRop2HideSpan(c, chapStart, hideNow, 'GameFrame_HideNotify:clamp-negative-chapter');
  return { activeStart, selFracMs, chapFracMs };
}

/**
 * @param {any} c
 * @returns {void}
 */
export function finalizeRop2Hide(c) {
  // S18-17 / S23-08 / S08-07 NetMenu_HideNotify.
  try { c.state.session.host.title.networkHide?.(); } catch { /* expected: adapter best-effort */ }
  try { c.state.menu.active.networkHide?.(); } catch { /* expected: menu not initialised yet */ }
  cancelRop2NetManageAtHide(c);
  c.state.frame.resumeAudioPending = false;
  if (c.rop2) c.rop2.resumeAudioPending = false;
  // ORIGINAL-BUG P2-S22-R3-05: mirrors nativePauseApp 0x7cf58 deleting the
  // LCD texture; the presenter drops its retained frame here.
  if (!framePatchFlag(c, 'ROP2-B22', 'nativePauseApp:preserve-lcd-texture')) {
    try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
  }
  c.canvas.dataset.rop2Hidden = '1';
}
