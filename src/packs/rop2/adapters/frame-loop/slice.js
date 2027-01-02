// @ts-check
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import {
  applyPointer, miniKeyProcClearsLatch,
} from '../../application/minigames/index.js';
import {
  ROP2_DRAW_BACK, rop2DrawBackStep,
} from '../../presentation/render/menu.js';
import {
  rop2MiniGameProcessFrame, rop2TakeTouchPoint,
} from '../../presentation/ui/key-latch.js';
import {
  readRop2ScenePaintRetryGate, readRop2WallMs,
} from '../state.js';
import { runRop2IdleClockTick } from './clock.js';
import { applyRop2IdleRenderVerdicts, runRop2IdleRenderVerdict, runRop2PendingLoadWhat3 } from './idle.js';
import { ROP2_MG_POPUP_PLAY, ROP2_FRAME_FALLBACK_POLICY, clampFrameWallDelta } from './shared.js';
import { runRop2MenuSweepSlice, tickRop2FrameSurfaces, finishRop2GameSliceTail } from './surfaces.js';

/**
 * S21-13 / S11-05 / S05-09: one admitted native timerCB frame.
 * @param {any} c
 * @param {number} [frameElapsedMs]
 * @returns {boolean}
 */
export function runRop2GameSlice(c, frameElapsedMs = getRoP2FrameSliceMs()) {
  const rop2 = c.rop2;
  const rop2Host = c.state.session.host;
  if (rop2?.runLandingInFlight || rop2.dialogueInputBlocked?.()) return false;
  c.state.world.renderOwnedEventPending = false;
  c.rop2FlushDeferredInputs?.();
  rop2.enteredEventRenderBeforeMenu = false;
  if (rop2.menuLoading) { c.rop2AccrueInheritedMenuPlaytime?.(frameElapsedMs); return false; }
  rop2.touchHeadElapsedMs = frameElapsedMs || getRoP2FrameSliceMs();
  c.rop2EventTouchFrameHead();
  rop2.touchHeadElapsedMs = 0;
  const head = beginRop2GameSliceFrame(c, frameElapsedMs);
  if (head.done) return head.result;
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead } = head;
  const enteredBefore = rop2.enteredEventRenderBeforeMenu === true;
  if (rop2Host.pendingLoadWhat5) { return returnRop2MenuAtLoadWhat5(c); }
  if (rop2Host.pendingLoadWhat3) return runRop2PendingLoadWhat3(c);
  if (c.state.session.collectionHub?.status?.()?.artPending === true) return false;
  resetRop2SliceFlags(c);
  stepRop2SliceMainFrame(c, snap);
  if (preGameHeadDue(c)) c.rop2PreGameTouchFrameHead({ loaderHead: true });
  const branch = dispatchRop2SliceOwner(c, {
    snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore,
    eventMgrBusyAtHead: head.eventMgrBusyAtHead, eventMgrOwnedAtHead: head.eventMgrOwnedAtHead,
  });
  if (branch.done) return branch.result;
  const globalFrame = stepRop2SliceSurfaces(c, { snap, sliceMs, enteredBefore });
  runRop2MenuSweepSlice(c, enteredBefore, globalFrame);
  finishRop2GameSliceTail(c, snap);
  c.rop2ConsumeMenuHandoff();
  try { rop2.session?.clearPreSteppedMainFrame?.(); } catch { /* expected: observation-only counter */ }
  return true;
}

/**
 * S08-V02: LoadFrame_Finalize @ 0x5b628 calls MenuFrame_OnMsgOpen(1) @ 0x63bb0
 * to mount the main menu as the new input/render owner.
 * @param {any} c
 * @returns {boolean}
 */
export function returnRop2MenuAtLoadWhat5(c) {
  const rop2Host = c.state.session.host;
  rop2Host.pendingLoadWhat5 = false;
  try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
  c.canvas.dataset.rop2State = 'title';
  rop2Host.title.mount();
  for (let guard = 0; guard < 2; guard += 1) {
    const phase = rop2Host.title.status().phase;
    if (phase !== 'confirm' && phase !== 'start') break;
    rop2Host.title.dismiss();
  }
  c.rop2Status?.('검은방 2 — 게임을 중단하고 메인메뉴로 돌아갑니다.');
  return true;
}

/**
 * Read the slice head snapshot and the frame's owner flags.
 * @param {any} c
 * @param {number} frameElapsedMs
 * @returns {any}
 */
export function beginRop2GameSliceFrame(c, frameElapsedMs) {
  const rop2 = c.rop2;
  const pumpWallAnchored = rop2.frameSampleAt > 0;
  const frameHeadAt = pumpWallAnchored ? rop2.frameSampleAt : readRop2WallMs(c);
  if (rop2?.session) rop2.session._frameHeadAt = frameHeadAt;
  let snap = null;
  try { snap = rop2.session.snapshot(); } catch { return { done: true, result: false }; }
  const sliceMs = Number.isFinite(frameElapsedMs) && frameElapsedMs > 0
    ? frameElapsedMs : getRoP2FrameSliceMs();
  rop2.lastSliceMs = sliceMs;
  const minigameExitLoaderAtHead = snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit';
  const eventMgrBusyAtHead = !minigameExitLoaderAtHead
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  const eventMgrOwnedAtHead = snap.wait !== 'loader'
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  return {
    done: false, snap, sliceMs, frameHeadAt, pumpWallAnchored,
    minigameExitLoaderAtHead, eventMgrBusyAtHead, eventMgrOwnedAtHead,
  };
}

/**
 * Per-slice observer resets (rop2 runtime scratch fields, not shared host state).
 * @param {any} c
 * @returns {void}
 */
export function resetRop2SliceFlags(c) {
  const rop2 = c.rop2;
  c.state.frame.sessionTickedThisSlice = false;
  c.state.world.eventReturnFrame = false;
  rop2.eventRetiredToIdleThisSlice = false;
  rop2.selectSliceRepainted = false;
  rop2.sliceRepainted = false;
  rop2.okDispatchRepainted = false;
  rop2.heldTimerRemainMs = null;
  rop2.clearPreRenderDispatch?.();
  rop2.paintingEnteredEventBeforeMenu = false;
  const mini = c.state.mini.active;
  if (mini?.pendingAbort) c.abortRop2Minigame(mini.pendingAbort, { immediate: true });
}

/**
 * MainFrame_Process count for the owners that replace the GameFrame, and the
 * pre-game loader touch head.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
export function stepRop2SliceMainFrame(c, snap) {
  const menuOpen = c.state.menu.active.isOpen();
  const qmOpen = Boolean(c.state.qm.active?.open);
  const mini = c.state.mini.active;
  if (!c.state.session.gameStarted || menuOpen || qmOpen || c.state.save.worldSaveStep !== 0
    || (mini && !mini.loaderCounted)
    || snap.wait === 'gameover' || snap.wait === 'credits') {
    if (!c.rop2.session?._mainFramePreStepped) {
      try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
    }
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function preGameHeadDue(c) {
  return !c.state.session.gameStarted && !c.state.menu.optOverlay
    && !c.state.session.collectionHub?.status?.()?.mounted
    && !c.state.session.host?.title?.status?.()?.mounted
    && typeof c.rop2PreGameTouchFrameHead === 'function';
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
export function dispatchRop2SliceOwner(c, ctx) {
  const rop2 = c.rop2;
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore } = ctx;
  const gameStarted = c.state.session.gameStarted;
  const menu = c.state.menu.active;
  if (!gameStarted || (menu.isOpen() && !enteredBefore)) {
    if (gameStarted) rop2.tickGameFrameSitu?.({ gameFrame: false });
    if (menu.isOpen()) runRop2MenuOwnerSlice(c, snap, sliceMs);
    return { done: false };
  }
  if (c.state.qm.active?.open) { runRop2QuickMenuSlice(c, frameHeadAt); return { done: false }; }
  if (c.state.save.worldSaveStep !== 0) { runRop2WorldSaveSlice(c); return { done: false }; }
  const mini = c.state.mini.active;
  if (mini) {
    if (mini.artPending) return { done: true, result: false };
    runRop2MiniSlice(c, mini, sliceMs, frameHeadAt, pumpWallAnchored);
    return { done: false };
  }
  if (snap.wait === 'minigame') {
    runRop2MinigameHandoffSlice(c, sliceMs);
    return { done: false };
  }
  if (dispatchRop2TerminalOwner(c, snap, frameHeadAt)) return { done: false };
  if (snap.error) {
    c.canvas.dataset.rop2State = 'blocked';
    return { done: false };
  }
  if (c.state.frame.routeBusy) return { done: false };
  const retryGate = readRop2ScenePaintRetryGate(c, snap);
  // minigameExitLoaderAtHead bypasses room paint gate: S21-06 LoadFrame_Render skips painting while minigame-exit awaits LoadFrame_Process arm 4 in runRop2IdleOwnerSlice.
  if ((rop2.isScenePaintPending?.() === true || retryGate.retry) && !minigameExitLoaderAtHead && !isRop2SkipHolding(snap, rop2)) {
    // P2HL-1: no VM frame until the freshly loaded room has a completed paint.
    if (!retryGate.wait && !c.state.frame.scenePaintInFlight) {
      c.state.frame.scenePaintInFlight = true;
      void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => {
        c.canvas.dataset.rop2HostError = String(error?.message ?? error);
      }).finally(() => { c.state.frame.scenePaintInFlight = false; });
    }
    return { done: false };
  }
  runRop2IdleOwnerSlice(c, {
    snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore,
    eventMgrBusyAtHead: ctx.eventMgrBusyAtHead, eventMgrOwnedAtHead: ctx.eventMgrOwnedAtHead,
  });
  return { done: false };
}

/**
 * @param {any} snap
 * @param {any} rop2
 * @returns {boolean}
 */
export function isRop2SkipHolding(snap, rop2) {
  if ((snap.pendingMinigame ?? rop2.session?.pendingMinigame) == null) return false;
  return snap.skipping === true || rop2.session?.skipping === true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} frameHeadAt
 * @returns {boolean} true when a terminal owner handled the slice
 */
export function dispatchRop2TerminalOwner(c, snap, frameHeadAt) {
  if (snap.wait === 'gameover') {
    c.ensureRop2GameOverMount();
    stampRop2TerminalClock(c, frameHeadAt);
    return true;
  }
  if (snap.wait === 'credits') {
    c.ensureRop2CreditsMount();
    stampRop2TerminalClock(c, frameHeadAt);
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} sliceMs
 * @returns {void}
 */
export function runRop2MenuOwnerSlice(c, snap, sliceMs) {
  const rop2 = c.rop2;
  // S18-10: a GameMenu opened over a live choice inherits the running
  // playtime clock (GameMenu_OnMsgOpen @ 0x49ff4 never pauses playtime).
  c.rop2AccrueInheritedMenuPlaytime(sliceMs);
  if (c.state.session.gameStarted) rop2.advanceRoomTick();
  // MenuFrame_Render consumes _tPoint every frame (isTouchState @ 0x63e44 ->
  // checkTouchPoint -> initTouchPoint @ 0x63324, even on a miss).
  if (typeof c.rop2RepaintScheduled !== 'function') rop2TakeTouchPoint(c.state.input.keyLatch);
  // S18-17: the menu Render's NetMenu state-24 poll runs before the paint.
  try { c.state.menu.active.advanceNetManage?.(readRop2WallMs(c)); } catch { /* expected: menu element best-effort */ }
}

/**
 * S22-V02: QuickMenu_Render @ 0x70bfc runs every frame with resident art.
 * @param {any} c
 * @param {number} frameHeadAt
 * @returns {void}
 */
export function runRop2QuickMenuSlice(c, frameHeadAt) {
  const rop2 = c.rop2;
  if (c.rop2QuickMenuArtBlocked()) {
    void c.ensureRoP2MenuArt().then(() => {
      if (c.state.qm.active?.open) void c.rop2RepaintAfterTap().catch(() => null);
    }).catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2MenuArtError = String(error?.message ?? error); });
  }
  rop2.tickGameFrameSitu?.({ gameFrame: false });
  c.rop2QmTick();
  // SP3: QuickMenu owns no PlaytimePause caller — _lPlayTime accrues while the
  // element owns the frame; the chapter stays TimerPause(1)'d.
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, c.rop2.lastSliceMs); } catch { /* expected: session not ready */ }
  rop2TakeTouchPoint(c.state.input.keyLatch);
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  const qmPlayRem = c.rop2.session?._playtimeMidFrameOffsetMs > 0 ? c.rop2.session._playtimeMidFrameOffsetMs : 0;
  rop2.lastClockSampleAt = frameHeadAt + qmPlayRem;
  rop2.selectClockSampleAt = 0;
  rop2.chapterClockSampleAt = 0;
  // QuickMenu_Render @ 0x70c50 tail-calls Map_drawMap: advance the room cells.
  const advanced = rop2.advanceRoomTick();
  if (advanced) {
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  }
}

/**
 * World QuikSave(0): QuikSave_Render @ 0x46674 draws GameFrame_Render only.
 * @param {any} c
 * @returns {void}
 */
export function runRop2WorldSaveSlice(c) {
  const rop2 = c.rop2;
  rop2.tickGameFrameSitu?.({ gameFrame: false });
  if (rop2.advanceRoomTick()) {
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  }
}

/**
 * S18-R3-02: MiniGame_Render samples MC_knlCurrentTime inside the renderer,
 * after Process/KeyProc; the slot clocks add this frame's real span.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @param {boolean} pumpWallAnchored
 * @returns {void}
 */
export function runRop2MiniSlice(c, mini, sliceMs, frameHeadAt, pumpWallAnchored) {
  const rop2 = c.rop2;
  beginRop2MiniSliceClocks(c, mini, sliceMs, frameHeadAt);
  stepRop2MiniFrameOwner(c, mini, sliceMs, frameHeadAt);
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  const miniPlayRem = c.rop2.session?._playtimeMidFrameOffsetMs > 0 ? c.rop2.session._playtimeMidFrameOffsetMs : 0;
  rop2.lastClockSampleAt = frameHeadAt + miniPlayRem;
  rop2.selectClockSampleAt = 0;
  stampRop2MiniChapterAnchor(c, mini, frameHeadAt, pumpWallAnchored);
  if (c.rop2.session) c.rop2.session._minigameResumedTimerThisCall = false;
}

/**
 * The per-slice ctx clock, counters and resume-gap banking.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
export function beginRop2MiniSliceClocks(c, mini, sliceMs, frameHeadAt) {
  const rop2 = c.rop2;
  mini.clockMs += sliceMs;
  if (rop2.miniCtxWallAt != null && mini.state?.timer) {
    const rawCtxDelta = Math.floor(frameHeadAt - rop2.miniCtxWallAt);
    const ctxWallDelta = clampFrameWallDelta(c, rawCtxDelta, 'MiniGame_Render:clamp-negative-ctx-wall');
    mini.clockMs += ctxWallDelta - sliceMs;
    rop2.miniCtxWallAt = null;
  }
  mini.chapterAccruedSlice = false;
  mini.loaderCounted = false;
  mini.lastSliceMs = sliceMs;
  mini.slices = (mini.slices ?? 0) + 1;
  mini.firstRenderDone = true;
  if (!(rop2.gameplayResumeAt > 0)) return;
  const resumeFrameStart = frameHeadAt - sliceMs;
  const resumePlaytimeExtraMs = Math.max(0, Math.floor(resumeFrameStart - rop2.gameplayResumeAt));
  if (resumePlaytimeExtraMs > 0 && !rop2.playtimePaused && !c.rop2.session?.playTimePaused) {
    try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, resumePlaytimeExtraMs); } catch { /* expected: session not ready */ }
  }
  const resumeChapterExtraMs = rop2.chapterClockSampleAt > 0
    ? Math.max(0, Math.floor(resumeFrameStart - rop2.chapterClockSampleAt)) : 0;
  if (resumeChapterExtraMs > 0) {
    try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, resumeChapterExtraMs); } catch { /* expected: session not ready */ }
  }
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
}

/**
 * One native frame: Process (touch walk -> at most one key) + KeyProc + the
 * per-slot renderer clock.
 * @param {any} c
 * @param {any} mini
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
export function stepRop2MiniFrameOwner(c, mini, sliceMs, frameHeadAt) {
  const sliceMiniPolicy = c.patchPolicy ?? ROP2_FRAME_FALLBACK_POLICY;
  const nowMs = mini.clockMs + Math.floor(readRop2WallMs(c) - frameHeadAt);
  const frame = rop2MiniGameProcessFrame(c.state.input.keyLatch, mini.state, {
    walk: /** @param {any} st @param {any} x @param {any} y */ (st, x, y) => (c.applyPointer ?? applyPointer)(st, x, y, null, { policy: sliceMiniPolicy }),
    clearsLatch: /** @param {any} st @param {any} key */ (st, key) => miniKeyProcClearsLatch(st, key, /** @type {any} */ ({ policy: sliceMiniPolicy })),
    policy: sliceMiniPolicy,
    step: /** @param {any} st @param {any} key */ (st, key) => {
      mini.state = st;
      c.rop2MiniStep({ type: 'key', key, nowMs });
      return c.state.mini.active ? c.state.mini.active.state : st;
    },
  });
  if (frame.key === null) mini.state = frame.state;
  if (frame.touched) c.canvas.dataset.rop2MiniTouch = `${frame.touched.x},${frame.touched.y}:${frame.touched.key === null ? 'walk' : `key:${frame.touched.key}`}`;
  if (frame.key !== null) c.canvas.dataset.rop2MiniKeyProc = `${frame.key}:${frame.kept ? 'kept' : 'cleared'}`;
  accrueRop2MiniFrameClocks(c, sliceMs, frameHeadAt);
}

/**
 * Process accrues clocks; only the post-family drawTimer owns resume/expiry.
 * @param {any} c
 * @param {number} sliceMs
 * @param {number} frameHeadAt
 * @returns {void}
 */
export function accrueRop2MiniFrameClocks(c, sliceMs, frameHeadAt) {
  const active = c.state.mini.active;
  if (!active) return;
  if (active.state.done) { accrueRop2MiniDwellClocks(c, sliceMs); return; }
  c.rop2MiniStep({ type: 'tick', nowMs: active.clockMs + Math.floor(readRop2WallMs(c) - frameHeadAt), frames: 1 });
  const post = c.state.mini.active;
  const playing = post && post.state.popup === ROP2_MG_POPUP_PLAY && !post.state.done;
  if (playing) {
    c.state.session.sessionObj.minigameAdvanceClock(sliceMs, null, { prePollMs: 0, deferPoll: true });
    post.chapterAccruedSlice = true;
    return;
  }
  accrueRop2MiniDwellClocks(c, sliceMs);
}

/**
 * SP3: intro/result/done dwell — playtime + chapter accrue, the ctx timer
 * keeps its own clock.
 * @param {any} c
 * @param {number} sliceMs
 * @returns {void}
 */
export function accrueRop2MiniDwellClocks(c, sliceMs) {
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, sliceMs); } catch { /* expected: session not ready */ }
  try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, sliceMs); } catch { /* expected: session not ready */ }
}

/**
 * @param {any} c
 * @param {any} mini
 * @param {number} frameHeadAt
 * @param {boolean} pumpWallAnchored
 * @returns {void}
 */
export function stampRop2MiniChapterAnchor(c, mini, frameHeadAt, pumpWallAnchored) {
  const postT2 = c.rop2.session?.game?.timer2;
  const anchors = c.rop2.session?.lastClockAnchors?.() ?? null;
  const resumeAt = anchors?.chapterAt > 0 ? anchors.chapterAt : 0;
  if (!(postT2 && postT2.loaded && postT2.limitMs > 0 && !postT2.paused)) {
    c.rop2.chapterClockSampleAt = 0;
  } else if (c.rop2.session?._minigameResumedTimerThisCall && resumeAt > 0) {
    if (pumpWallAnchored) {
      c.rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(resumeAt - frameHeadAt)));
    }
    c.rop2.chapterClockSampleAt = resumeAt;
  } else {
    const chapRem = c.rop2.session?._chapterMidFrameOffsetMs > 0 ? c.rop2.session._chapterMidFrameOffsetMs : 0;
    c.rop2.chapterClockSampleAt = frameHeadAt + chapRem;
  }
  void mini;
}

/**
 * P2HL-2 / S14-03: the single loadWhat-6 handoff callback mints the first
 * minigame frame (loaderCounted) and kicks the art mount.
 * @param {any} c
 * @param {number} sliceMs
 * @returns {void}
 */
export function runRop2MinigameHandoffSlice(c, sliceMs) {
  const rop2 = c.rop2;
  if (rop2.miniMounting === true && c.state.frame.busy === true) return;
  const miniDeltaMs = Number.isFinite(rop2.lastSliceMs) && rop2.lastSliceMs > 0
    ? rop2.lastSliceMs
    : (Number.isFinite(sliceMs) && sliceMs > 0 ? sliceMs : getRoP2FrameSliceMs());
  if (!rop2.miniMounting) {
    try { c.rop2VmFn('stepMainFrame').call(c.rop2.session); } catch { /* expected: observation-only counter */ }
  }
  try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, miniDeltaMs); } catch { /* expected: session not ready */ }
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt : readRop2WallMs(c);
  rop2.selectClockSampleAt = 0;
  const miniMountPromise = c.mountRop2Minigame();
  if (!rop2.miniMountInFlight) rop2.miniMountInFlight = miniMountPromise;
}

/**
 * @param {any} c
 * @param {number} frameHeadAt
 * @returns {void}
 */
export function stampRop2TerminalClock(c, frameHeadAt) {
  const rop2 = c.rop2;
  rop2.gameplayResumeAt = 0;
  rop2.resumeShowArmed = false;
  rop2.lastClockSampleAt = frameHeadAt;
  rop2.selectClockSampleAt = 0;
  rop2.chapterClockSampleAt = frameHeadAt;
}

/**
 * The idle GameFrame owner slice (its run tick, render verdicts and repaint).
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
export function runRop2IdleOwnerSlice(c, ctx) {
  const { snap, sliceMs, frameHeadAt, pumpWallAnchored, minigameExitLoaderAtHead, enteredBefore } = ctx;
  const rop2 = c.rop2;
  if (!minigameExitLoaderAtHead) rop2.playtimePaused = false;
  const audio = c.state.session.host.audio;
  headGuardedFrameAudio(c, audio, snap, minigameExitLoaderAtHead);
  try {
    runRop2IdleClockTick(c, { frameHeadAt, sliceMs, pumpWallAnchored });
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  // S21-24: start the images the entered phase needs; P2HL-1 holds the next
  // frame until they resolve.
  try { rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  let animSnap = null;
  try { animSnap = c.rop2.session.snapshot(); } catch { animSnap = null; }
  rop2.noteDialogueArt?.(animSnap);
  if (!animSnap) return;
  const head = {
    minigameExitLoaderAtHead,
    eventMgrBusyAtHead: ctx.eventMgrBusyAtHead,
    eventMgrOwnedAtHead: ctx.eventMgrOwnedAtHead,
  };
  const renderPending = applyRop2IdleRenderVerdicts(c, animSnap, head);
  c.state.frame.eventMgrRenderPending = renderPending;
  runRop2IdleRenderVerdict(c, animSnap, head, enteredBefore);
}

/**
 * GameFrame_Process @ 0x458f0 checks before any first-draw replay.
 * @param {any} c
 * @param {any} audio
 * @param {any} snap
 * @param {boolean} minigameExitLoaderAtHead
 * @returns {void}
 */
export function headGuardedFrameAudio(c, audio, snap, minigameExitLoaderAtHead) {
  const eventMgrBusyAtHead = !minigameExitLoaderAtHead
    && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
  if (eventMgrBusyAtHead || minigameExitLoaderAtHead) return;
  void c;
  try { audio.handle({ type: 'gameFrameProcess' }); } catch { /* expected: reducer */ }
}

/**
 * The admitted frame's surface tickers (title, select, terminals, hub, audio).
 * @param {any} c
 * @param {{ snap: any, sliceMs: number, enteredBefore: boolean }} ctx
 * @returns {number} the MainFrame frame word
 */
export function stepRop2SliceSurfaces(c, ctx) {
  const snap = ctx.snap;
  const globalFrame = c.rop2.session?.gameFrameCount;
  if (c.state.menu.optOverlay && !c.state.menu.optOverlay.activationFramePending) {
    rop2DrawBackStep(
      ROP2_DRAW_BACK,
      undefined,
      typeof c.rop2.session?.stepMainFrame === 'function' ? globalFrame : undefined,
    );
  }
  const eventMgrRenderPending = c.state.frame.eventMgrRenderPending
    || snap.wait !== null
    || snap.selectRetiredThisFrame === true
    || (snap.queue?.length ?? 0) > 0;
  const miniGameRenderPending = Boolean(c.state.mini.active) || snap.wait === 'minigame';
  tickRop2FrameSurfaces(c, snap, {
    eventMgrRenderPending, miniGameRenderPending, sliceMs: ctx.sliceMs, globalFrame,
  });
  void ctx.enteredBefore;
  return globalFrame;
}
