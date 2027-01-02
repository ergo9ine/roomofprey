// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — frame transaction dispatch: deferred ranking, splash and title frames.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { TITLE_CADENCE_MS, TITLE_FRAME_COUNT } from '../../presentation/render/title.js';
import { SPLASH_CADENCE_MS, splashTickDue } from '../../presentation/ui/native-startup-splash.js';
import {
  TIMER_LOOKAHEAD_MS,
  NATIVE_TITLE_FRAME_LOAD_OWNER,
  patchOn,
  firePatch,
  anyPatchOn,
  hostState,
  laneApi,
  callLane,
  screenBucket,
  timersBucket,
  titleBucket,
  chromeBucket,
  terminalBucket,
  optionsBucket,
  packIdOf,
  sessionOf,
  requestOf,
  screenOf,
  appHiddenOf,
  audioOwnerOf,
  frameDeliveryOf,
  frameClock,
  nextTickAnchor,
} from './shared.js';
import { advanceMainFrame } from './input-gates.js';
import { admitFrame } from './timer-poll.js';
import { patchedRearm, nativeRearm, rearmAfterShow } from './timer-rearm.js';

/**
 * Native nativeLoop 0x6533c holds midas_mutex across the whole timerLoop and
 * dispatches the snapshotted connection callback while the mutex is held.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function dispatchDeferredRanking(c, f) {
  if (!f.deferredRankingConnect) return;
  const dispatch = f.deferredRankingConnect;
  f.deferredRankingConnect = null;
  dispatch();
}

/**
 * Clear the frame-load barrier unless the title banner is live: S07-02 keeps
 * an unconsumed nativeTitleFrameLoadOwner barrier for the next title view.
 * @param {any} c
 * @returns {void}
 */
export function clearFrameLoadUnlessTitleBanner(c) {
  const title = titleBucket(c);
  const titleBannerPreserve = packIdOf(c) === 1 && screenOf(c) === 'title'
    && title?.titleMenu?.state?.view === 'title';
  if (titleBannerPreserve) return;
  callLane(c, 'clearNativeFrameLoad');
}

/**
 * timerCB 0x568c8/cc finishes BGM/effects before the completion sample in
 * MyTimer_setTimerAfterPaint 0x56780 for every owner.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function finishFrameTransaction(c, f) {
  const timer = f.timer;
  try {
    timer.busy = false;
    screenBucket(c).nativeFramePrepareAtStart = null;
    if (timer.epoch !== f.epoch) {
      rearmAfterShow(c, f);
    } else {
      const completed = frameClock(c);
      if (anyPatchOn(c, ['ROP1-B111', 'ROP1-B133', 'ROP1-B266'])) patchedRearm(c, f, completed);
      else nativeRearm(c, f, completed);
    }
    clearFrameLoadUnlessTitleBanner(c);
    dispatchDeferredRanking(c, f);
  } finally {
    frameDeliveryOf(c)?.finish(f.busyFrame);
  }
}

/* ------------------------------------------------------------------ *
 * Frame bodies: splash, title, terminal, quicksave, minimap, menus, room
 * ------------------------------------------------------------------ */

/**
 * @param {any} error
 * @returns {void}
 */
export function logLaneError(error) {
  try {
    globalThis.console?.error?.(error);
  } catch {
    /* expected: diagnostics must never break the host */
  }
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
export function reportLaneError(c, error, token) {
  const report = laneApi(c, 'reportError');
  if (report) {
    report(error, token);
    return;
  }
  logLaneError(error);
}

/**
 * @param {any} c
 * @returns {any}
 */
export function currentFrameBgmOwner(c) {
  if (packIdOf(c) !== 1) return null;
  if (screenOf(c) === 'game' && sessionOf(c)) return { session: sessionOf(c), token: requestOf(c) };
  if (screenOf(c) === 'title') return { session: NATIVE_TITLE_FRAME_LOAD_OWNER, token: requestOf(c), title: true };
  return null;
}

/**
 * @param {any} c
 * @param {any} f
 * @param {(anchor: number, period: number) => boolean} admit
 * @returns {void}
 */
export function splashFrame(c, f, admit) {
  const screen = screenBucket(c);
  const timers = timersBucket(c);
  if (!screen.splash) {
    timers.lastSplashTick = f.now;
    return;
  }
  if (!timers.lastSplashTick && (packIdOf(c) !== 1 || (!screen.splash.presented && !screen.splash.loadWhat))) {
    timers.lastSplashTick = f.now;
  }
  const due = f.timer
    ? admit(timers.lastSplashTick, SPLASH_CADENCE_MS)
    : splashTickDue(timers.lastSplashTick, f.now, SPLASH_CADENCE_MS);
  if (!due) return;
  timers.lastSplashTick = f.timer
    ? f.now : nextTickAnchor(timers.lastSplashTick, f.now, SPLASH_CADENCE_MS);
  const token = requestOf(c);
  try {
    f.paintWork = callLane(c, 'splashOwnerTick', token);
  } catch (error) {
    reportLaneError(c, error, token);
  }
}

/**
 * Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in
 * _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits
 * forever; the port routes that failed connect through Network_Error to retry
 * page 2. The controller is created with the same policy branch
 * (`connectClock`) in the terminal lane; this timer dispatch keeps the native
 * registration order either way.
 * @param {any} c
 * @param {number} sample
 * @returns {boolean}
 */
export function dispatchRankingConnect(c, sample) {
  if (packIdOf(c) !== 1) return false;
  const overlay = terminalBucket(c).rankingOverlay;
  if (!overlay?.controller?.stepConnect) return false;
  // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
  if (!overlay.controller.stepConnect(sample)?.changed) return false;
  firePatch(c, 'ROP1-B118', 'frame-loop:ranking-connect', { sample });
  overlay.painted = false;
  overlay.mount?.refresh?.();
  chromeBucket(c).lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * timerLoop collects due timers in registration-list order and dispatches
 * them FIFO (0x6919c..0x691ec). Keep the main callback first only when its
 * registration precedes the connection registration; every main rearm
 * (MyTimer_setTimerAfterPaint) appends it at the tail.
 * @param {any} c
 * @param {number} now
 * @param {any} timer
 * @returns {boolean} true when the connection callback must wait for paint
 */
export function titleRankingGate(c, now, timer) {
  const overlay = terminalBucket(c).rankingOverlay;
  if (!overlay) return false;
  const controller = overlay.controller;
  const connectDueAt = controller?.connectDueAt ?? null;
  const mainDueAt = timer?.deadline ?? null;
  const order = controller?.timerOrder ?? null;
  if (order && timer && timer.orderSeq !== order) {
    // This main reservation was registered before the connection timer (or
    // belongs to an earlier overlay): MC_knlSetTimer would have appended it
    // first, so it precedes every later connection arm.
    timer.orderSeq = order;
    timer.order = 0;
  }
  const connectDue = connectDueAt !== null && now + TIMER_LOOKAHEAD_MS > connectDueAt;
  const mainDue = timer !== null && mainDueAt !== null && now + TIMER_LOOKAHEAD_MS > mainDueAt;
  const mainOrder = timer?.order;
  const connectOrder = controller?.connectOrder ?? null;
  const deferred = connectDue && mainDue
    && (order !== null && mainOrder !== undefined && connectOrder !== null
      ? mainOrder < connectOrder
      : mainDueAt <= connectDueAt);
  if (!deferred) dispatchRankingConnect(c, now);
  return deferred;
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} bgmOwner
 * @returns {any}
 */
export function titlePaintForFrame(c, token, bgmOwner) {
  const title = titleBucket(c);
  const owner = audioOwnerOf(c);
  const resumeTitleBgm = packIdOf(c) === 1 && owner
    ? owner.snapshot?.()?.nativeRenderIntent ?? null : null;
  const optionsAudioHeld = callLane(c, 'isOptionsAudioHeld') === true;
  const checkRetainedTitleBgm = packIdOf(c) === 1 && !resumeTitleBgm && !optionsAudioHeld
    && Boolean(owner?.snapshot?.()?.nativeRetainedKey);
  // Past the splash the original menu owns the frame (its own
  // backdrop + label animation); the splash keeps the title art.
  const paintTitleNow = () => {
    if (packIdOf(c) === 1 && terminalBucket(c).rankingOverlay) {
      // NetMenu_Render 0x5935c: the initial loading Render remains due until painted.
      return callLane(c, 'paintRankingOverlay', token);
    }
    if (title?.titleMenu && title.titleMenu.state.view !== 'title') {
      return callLane(c, 'paintTitleMenuOverlay', token);
    }
    return callLane(c, 'drawTitle', token);
  };
  // MenuFrame_SetElementFunc 0x51f24..0x51f30 loads clip 8 and plays it
  // synchronously inside loader4's Process (TitleFrame_KeyPressed 0x5e224
  // -> LoadFrame_setLoadWhat 0x4d548); its Render cannot precede the
  // MediaPlayer.prepare (classes.dex 0x3bc84) of that new clip.
  // S07-02: the title banner itself paints at the native cadence without
  // waiting on the handoff bgm:8 network preparation.
  const bannerPaintsWithoutWait = packIdOf(c) === 1 && title?.titleMenu?.state?.view === 'title';
  const titleLoad = bgmOwner && laneApi(c, 'awaitNativeFrameLoad') && !bannerPaintsWithoutWait
    ? callLane(c, 'awaitNativeFrameLoad', bgmOwner.session, token) : null;
  const titlePaint = titleLoad ? titleLoad.then(paintTitleNow) : paintTitleNow();
  if (!resumeTitleBgm && !checkRetainedTitleBgm) return titlePaint;
  return Promise.resolve(titlePaint).then((status) => {
    // timerCB0x568c4 flushes before CheckPlayBGM0x568c8. Null Show
    // callbacks cannot restart the released player before this boundary;
    // OptionMenu frees its clip when stopped (0x5a930 / S16-01), so an open
    // Options page never replays retained title music here.
    if (status === 'painted' && screenOf(c) === 'title' && c?.gate?.isCurrent?.(token) === true
      && !appHiddenOf(c)) {
      if (resumeTitleBgm && owner?.finishBgmRender?.(resumeTitleBgm)) {
        callLane(c, 'ensureTrack', callLane(c, 'desiredTrackKey'), token, { retry: true });
      } else if (optionsBucket(c).bgmEnabled === true
        && callLane(c, 'isOptionsAudioHeld') !== true
        && hostState(c)?.audio?.muted !== true
        && !terminalBucket(c).rankingOverlay
        && !terminalBucket(c).exitOverlay) {
        const retainedKey = owner?.snapshot?.()?.nativeRetainedKey;
        if (retainedKey) callLane(c, 'ensureTrack', retainedKey, token);
      }
    }
    return status;
  });
}

/**
 * S07-V01: release the loader4 input ownership only once the first main-menu
 * frame has been presented (or failed), mirroring the native atomic
 * LoadFrame_Process case4 + MenuFrame_Render flush.
 * @param {any} c
 * @param {any} titlePaint
 * @returns {void}
 */
export function releaseTitleDismissAfterPaint(c, titlePaint) {
  if (!titlePaint || typeof titlePaint.then !== 'function') return;
  const release = /** @param {any} status @returns {void} */ (status) => {
    if (status !== 'painted' && status !== 'failed') return;
    const title = titleBucket(c);
    if (!title.pendingNativeTitleDismiss || title.pendingNativeTitleDismiss.loading !== true) return;
    if (callLane(c, 'nativeTitleDismissOwnsInput') !== true) return;
    title.pendingNativeTitleDismiss = null;
    callLane(c, 'refreshTitleMount');
    callLane(c, 'syncChrome');
  };
  titlePaint.then(release, () => release('failed'));
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function titleFrame(c, f) {
  // The exit adapter represents HideNotify: no guest timer runs behind it.
  if (f.nativePack1 && terminalBucket(c).exitOverlay) return;
  const token = requestOf(c);
  if (f.nativePack1 && titleRankingGate(c, f.now, f.timer)) {
    f.deferredRankingConnect = () => {
      if (screenOf(c) !== 'title' || c?.gate?.isCurrent?.(token) !== true) return;
      dispatchRankingConnect(c, frameClock(c));
    };
  }
  const continueWork = /** @param {any} work @returns {void} */ (work) => { f.paintWork = work; };
  const continueAdmit = f.timer ? /** @param {any} anchor @param {any} period */ (anchor, period) => admitFrame(c, f, anchor, period) : null;
  if (callLane(c, 'processNativeTitleContinue', f.now, continueAdmit, continueWork)) return;
  const timers = timersBucket(c);
  if (!timers.lastTick) timers.lastTick = f.now;
  if (f.timer
    ? !admitFrame(c, f, timers.lastTick, f.timer.period)
    : f.now - timers.lastTick < TITLE_CADENCE_MS) return;
  // No runaway catchup: advance one phase-preserving period (native
  // MyTimer_setTimerAfterPaint 0x56778) instead of stepping repeatedly.
  timers.lastTick = f.timer ? f.now : nextTickAnchor(timers.lastTick, f.now, TITLE_CADENCE_MS);
  if (packIdOf(c) === 1) {
    // MainFrame_Process runs even if the subsequent paint is stale/failed.
    // Approved ROP1-B21 (S07-02): the APK's 1001 -> 0 wrap closes TitleFrame's >9 input gate again; the port keeps title input open once initial frames pass.
    advanceMainFrame(c, 'frame-loop:title'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    // Strict-original preserves the same 1001 -> 0 counter wrap here; the
    // title controller's >9 probe owns the input reclose, so this site only
    // reports the enabled patch and never fabricates a gate change.
    if (patchOn(c, 'ROP1-B21')) firePatch(c, 'ROP1-B21', 'frame-loop:title-frame', { frame: screenBucket(c).gameFrame });
    titleBucket(c).titleMount?.refreshGate?.();
    callLane(c, 'processNativeTitleDismiss');
  }
  if (packIdOf(c) !== 1) {
    const screen = screenBucket(c);
    screen.titleFrame = screen.titleFrame + 1 >= TITLE_FRAME_COUNT ? 0 : screen.titleFrame + 1;
  }
  f.paintWork = titlePaintForFrame(c, token, f.bgmOwner);
  releaseTitleDismissAfterPaint(c, f.paintWork);
  if (f.paintWork && typeof f.paintWork.catch === 'function') {
    f.paintWork.catch(/** @param {any} error */ (error) => reportLaneError(c, error, token));
  }
}
