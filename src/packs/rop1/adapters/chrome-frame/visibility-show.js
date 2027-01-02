// @ts-check
/**
 * Pack-1 app-visible lifecycle: show context capture, null-show ownership, audio resume routes, and listener installation.
 */

import { TITLE_CADENCE_MS } from '../../presentation/render/title.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
import {
  packIdOf,
  audioOwnerOf,
  audioSnapshot,
  frameLoopOf,
  frameDeliveryOf,
  docOf,
  winOf,
  nativeMenuIsOpen,
  gameTouchClock,
  NULL_SHOW_TITLE_VIEWS,
} from './shared.js';
import { onAppHidden } from './visibility-hide.js';

/** @param {any} c @returns {any} */
function prepareProgress(c) {
  const owner = audioOwnerOf(c);
  if (!owner) return null;
  try {
    if (typeof owner.nativeBgmPrepareLogicalProgress === 'function') return owner.nativeBgmPrepareLogicalProgress();
    if (typeof owner.nativeBgmPrepareProgress === 'function') return owner.nativeBgmPrepareProgress();
  } catch {
    return null;
  }
  return null;
}

/** @param {any} c @returns {any} */
function captureShowContext(c) {
  const state = c?.state ?? null;
  const pack1 = packIdOf(c) === 1;
  const mg = state?.minigame?.mg ?? null;
  const controller = mg?.controller ?? null;
  return {
    token: Number.isFinite(state?.session?.request) ? state.session.request : null,
    screen: state?.screen?.screen ?? null,
    session: state?.session?.session ?? null,
    mg,
    controller,
    miniSession: controller?.session ?? null,
    prepareAtStart: pack1 ? prepareProgress(c) : null,
  };
}

/** @param {any} c @returns {boolean} */
function shouldSkipVisibleBlurForFocusLoss(c) {
  try {
    if (typeof c?.api?.shouldSkipVisibleBlurForFocusLoss === 'function') {
      return c.api.shouldSkipVisibleBlurForFocusLoss() === true;
    }
  } catch {
    return false;
  }
  const pack = packIdOf(c);
  if (![1, 2, 3, 4, 5].includes(pack)) return false;
  const doc = docOf(c);
  return Boolean(doc && doc.hidden === false);
}

/** @param {any} c @returns {boolean} */
function bgmPrepareSuspended(c) {
  const owner = audioOwnerOf(c);
  try {
    return !!owner && typeof owner.nativeBgmPrepareSuspended === 'function'
      && owner.nativeBgmPrepareSuspended() === true;
  } catch {
    return false;
  }
}

/** Wake a Hide-suspended preparation (Options-owned or ordinary).
 * @param {any} c
 * @param {any} ownerSuspended
 * @param {any} snap
 */
function wakeShowPreparation(c, ownerSuspended, snap) {
  if (typeof c?.api?.ensureTrack !== 'function' || typeof c?.api?.desiredTrackKey !== 'function') return;
  const token = c?.state?.session?.request;
  if (!isOptionsAudioHeld(c)) {
    const key = snap?.bgmKey && snap.bgmKey !== 'stop' ? snap.bgmKey : c.api.desiredTrackKey();
    c.api.ensureTrack(key, token, { retry: true });
    return;
  }
  // S16-01: timerCB 0x568c8 runs CheckPlayBGM unconditionally, including
  // after OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound retained _pBgmClip.
  // Wake an already-suspended preparation even while Options owns audio.
  if ((ownerSuspended || snap?.pending === true) && snap?.bgmKey && snap.bgmKey !== 'stop') {
    c.api.ensureTrack(snap.bgmKey, token, { retry: true });
  }
}

/** @param {any} c */
function wakeSuspendedShowAudio(c) {
  // S21-01: wake a Hide-suspended preparation before queueing Show, as
  // media-only work. The original hold stays active until the
  // replacement settles; no queued guest input is delivered here.
  try {
    const ownerSuspended = bgmPrepareSuspended(c);
    const loop = frameLoopOf(c);
    const holdSuspended = !!loop && loop.nativeInputHold?.suspended === true;
    if (!ownerSuspended && !holdSuspended) return;
    wakeShowPreparation(c, ownerSuspended, audioSnapshot(c));
  } catch {
    /* expected: visibility wake is best-effort */
  }
}

/** @param {any} c @returns {boolean} */
function isOptionsAudioHeld(c) {
  return typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld() === true;
}

/** @param {any} c @returns {boolean} */
function charSelOwnsPoint(c) {
  return typeof c?.api?.charSelOwnsPoint === 'function' && c.api.charSelOwnsPoint() === true;
}

/** Session/minigame Null-Show owners (credits/loader/gameover/mini0/2).
 * @param {any} c
 */
function isNullShowSessionOwner(c) {
  if (isOptionsAudioHeld(c)) return true;
  const state = c?.state ?? null;
  const session = state?.session?.session ?? null;
  const mg = state?.minigame?.mg ?? null;
  if (session?.wait === 'credits' || session?.wait === 'loader' || session?.wait === 'gameover') return true;
  if (session?.wait === 'minigame' && (mg?.id === 0 || mg?.id === 2)) return true;
  return Number.isInteger(mg?.id) && (mg.id === 0 || mg.id === 2);
}

/** Notebook secondary leaves with a Null ShowNotify (char/keyword/help).
 * @param {any} c
 */
function isNullShowSecondaryOwner(c) {
  const secondary = c?.state?.secondary?.secondary ?? null;
  if (secondary?.phase !== 'ingame') return false;
  if (secondary.detail && (secondary.kind === 'char' || secondary.kind === 'keyword')) return true;
  return secondary.kind === 'help';
}

/** Title owner Null ShowNotify unless the ending gallery is open.
 * @param {any} c
 */
function isNullShowTitleOwner(c) {
  const state = c?.state ?? null;
  if (state?.screen?.screen !== 'title') return false;
  const titleMenu = state?.title?.titleMenu ?? null;
  return !titleMenu || titleMenu.state?.view !== 'endings';
}

/** Null-Show owners install no SM_PlayBg in Show (title/help/mini0/2/...).
 * @param {any} c
 */
function isNullShowOwner(c) {
  if (packIdOf(c) !== 1) return false;
  return isNullShowSessionOwner(c)
    || isNullShowSecondaryOwner(c)
    || charSelOwnsPoint(c)
    || isNullShowTitleOwner(c);
}

/** @param {any} c @returns {number} */
function resolveNullShowPeriod(c) {
  const state = c?.state ?? null;
  const session = state?.session?.session ?? null;
  const menuCadence = state?.screen?.screen !== 'game'
    || nativeMenuIsOpen(c)
    || (session?.pendingLoader?.kind === 6
      && (session.pendingLoader.reason === 'new-game' || session.pendingLoader.reason === 'checkpoint-load'));
  return !menuCadence && typeof state?.options?.gameTickMs === 'number' ? state.options.gameTickMs : 50;
}

/** Arm the T+30 main deadline for a Null-Show owner (MyTimer_setTimer 0x4e264).
 * @param {any} c
 * @param {any} nullShow
 */
function armNullShowNativeTimer(c, nullShow) {
  if (!nullShow) return;
  const loop = frameLoopOf(c);
  if (!loop) return;
  const timer = loop.nativeTimer ??= { epoch: 0, busy: false };
  if (timer.showAdmission && typeof timer.deadline === 'number') return;
  const state = c?.state ?? null;
  const schedNow = gameTouchClock(c);
  timer.epoch += 1;
  timer.deadline = schedNow + 30;
  timer.showAdmission = true;
  timer.scheduledShowTick = schedNow;
  if (typeof timer.period !== 'number') timer.period = resolveNullShowPeriod(c);
  const screenName = state?.screen?.screen ?? null;
  if (screenName === 'splash') {
    if (state.timers) state.timers.lastSplashTick = schedNow - 20;
  } else if (screenName === 'title') {
    if (state.timers) state.timers.lastTick = schedNow + 30 - TITLE_CADENCE_MS;
  } else if (screenName === 'game') {
    const period = typeof timer.period === 'number' ? timer.period : 50;
    if (state.timers) state.timers.lastTick = schedNow + 30 - period;
  } else if (state?.timers) {
    state.timers.lastTick = 0;
  }
}

/** Title menu views whose Show installs a Null ShowNotify (BGM stays held).
 * @param {any} c
 */
function titleShowDeferEligible(c) {
  const state = c?.state ?? null;
  if (packIdOf(c) !== 1 || state?.screen?.screen !== 'title') return false;
  const titleMenu = state?.title?.titleMenu ?? null;
  if (!titleMenu) return true;
  return NULL_SHOW_TITLE_VIEWS.includes(titleMenu.state?.view);
}

/** Show owners that must defer BGM to CheckPlayBGM after the resumed flush.
 * @param {any} c
 */
function menuShowRoute(c) {
  const state = c?.state ?? null;
  if (packIdOf(c) !== 1 || state?.screen?.screen !== 'game') return false;
  if (isNullShowSecondaryOwner(c) || charSelOwnsPoint(c)) return true;
  const session = state?.session?.session ?? null;
  return session?.wait === 'credits' || session?.wait === 'loader';
}

/** BGM key for this Show (held clip / minigame track / desired track).
 * @param {any} c
 * @param {any} route
 */
function showAudioKey(c, route) {
  if (route.heldAtShow && route.snap?.bgmKey) return route.snap.bgmKey;
  const mg = c?.state?.minigame?.mg ?? null;
  if (packIdOf(c) === 1 && Number.isInteger(mg?.id) && typeof c?.api?.pack1MinigameTrackKey === 'function') {
    return c.api.pack1MinigameTrackKey(mg.id);
  }
  return c?.api?.desiredTrackKey?.();
}

/** B95 held-clip resume inside Show (position preserved).
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 * @param {any} key
 */
function heldShowAudioRoute(c, ctx, nullShow, key) {
  // MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally tail-calls
  // ResumeSound 0x5c3c8. With Approved ROP1-B95 (Hide hold-pauses the
  // player), resume any retained player inside Show across every
  // owner (Null-Show panels, credits, pending loaders, and mini0/2).
  // For Null Show and mini0/2, owner Show does not call SM_PlayBg;
  // MyTimer_setTimer 0x4e264 arms the T+30 main deadline before
  // ResumeSound starts the retained player.
  // Exclude the ending gallery: KeywordMenu_OnMsgOpen 0x4cec4 installs
  // MainFrame_ShowNotifySM 0x4e228, which starts SM_PlayBg(1); its
  // timer arms at 0x4e264 only after that owner callback completes.
  armNullShowNativeTimer(c, nullShow);
  c?.api?.ensureTrack?.(key, ctx.token, { retry: true, nativeShow: true });
}

/** Deferred nativeBgmResume receipt for a menu-owner Show.
 * @param {any} c
 * @param {any} ctx
 * @param {any} session
 * @param {any} key
 * @param {any} intent
 */
function nativeBgmResumeRecord(c, ctx, session, key, intent) {
  const state = c?.state ?? null;
  if (session?.wait === 'loader') return { intent, key, session, request: ctx.token, wait: 'loader' };
  if (session?.wait === 'credits') {
    const credits = state?.terminal?.terminalCredits ?? null;
    const snap = audioSnapshot(c);
    return {
      intent,
      key: snap ? snap.bgmKey : key,
      session,
      request: ctx.token,
      wait: 'credits',
      owner: credits,
      paintSeq: credits?.paintSerial ?? 0,
    };
  }
  return { intent, key, session, request: ctx.token, paintSeq: state?.menu?.menuPaintIdentity?.seq };
}

/** Menu-owner Show: defer the track to CheckPlayBGM after the resumed flush.
 * @param {any} c
 * @param {any} ctx
 * @param {any} session
 * @param {any} key
 */
function menuShowAudioRoute(c, ctx, session, key) {
  // CharInfo/KeywordDsc/CharSel/Help install MainFrame_Null for Show.
  // A player actually released before Show waits for CheckPlayBGM
  // 0x568c8 after the resumed flush.
  const loop = frameLoopOf(c);
  if (!loop) return;
  const intent = audioOwnerOf(c)?.deferBgmToRender?.();
  loop.nativeBgmResume = nativeBgmResumeRecord(c, ctx, session, key, intent);
}

/** Game-owner ShowNotify BGM route (B95 hold resume / B146 Options / menu).
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 * @param {any} route
 */
function showAudioRoute(c, ctx, nullShow, route) {
  try {
    const key = showAudioKey(c, route);
    if (route.heldAtShow) {
      heldShowAudioRoute(c, ctx, nullShow, key);
      return;
    }
    if (titleShowDeferEligible(c)) {
      audioOwnerOf(c)?.deferBgmToRender?.();
      return;
    }
    const session = c?.state?.session?.session ?? null;
    if (menuShowRoute(c)) {
      menuShowAudioRoute(c, ctx, session, key);
      return;
    }
    c?.api?.ensureTrack?.(key, ctx.token, { retry: true, nativeShow: true });
  } catch {
    /* expected: Show audio routing is best-effort */
  }
}

/** Consume the retained hide audio and restart/resume the Show BGM owner.
 * @param {any} c
 * @param {any} lifecycle
 * @param {any} nullShow
 * @param {any} ctx
 */
function resumeShowAudio(c, lifecycle, nullShow, ctx) {
  lifecycle.bgmHiddenLive = false;
  lifecycle.bgmEarlySilent = false;
  lifecycle.bgmEarlyPending = false;
  // Gesture-safe restart (ShowNotify SM_PlayBg(1) / ResumeSound 0x5c3c8):
  // a rejection settles blocked with the touch-again notice; the next real
  // gesture retries. MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally
  // tail-calls ResumeSound 0x5c3c8 -> MC_mdaResume -> AudioBridge.resumeMusic
  // (classes.dex 0x3be9c: player != null && handle == playingMusicHandle ->
  // MediaPlayer.start 0x3bec2, else -1). With Approved ROP1-B95 (Hide
  // hold-pauses the player) and ROP1-B96 (OptionMenu retains _pBgmClip),
  // a held clip resumes inside Show across every Pack-1 title owner
  // (Options included) and in-game OptionMenu; only a player actually
  // released before Show waits for CheckPlayBGM 0x568c8 after flush.
  try {
    const snap = audioSnapshot(c);
    const heldAtShow = packIdOf(c) === 1 && snap?.held === true;
    // Approved ROP1-B146 (S16-01): ShowNotifySM 0x4e228 -> SM_PlayBg(1)
    // 0x5c76c -> PlayBgmSound 0x5c6c4 revives the clip that
    // OptionMenu_OnMsgOpen 0x5a930 freed. Keep the approved Options
    // silence while the notebook (GMenuFrame and its leaves) still owns
    // Show; GameFrame's own ShowNotify 0x3d748 path below is unchanged,
    // and CheckAndPlayBGM 0x5c9f0 restarts the track on the ordinary
    // notebook-close return.
    const optionsFreedAtShow = packIdOf(c) === 1
      && snap?.nativeRoomOptionsFreed === true
      && snap?.nativeRoomPhase === 'released'
      && snap?.bgmKey === 'stop'
      && nativeMenuIsOpen(c);
    if (packIdOf(c) === 1
      && typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld() === true
      && !heldAtShow) {
      // Released/freed clip inside OptionMenu: Null ShowNotify 0x5a908 +
      // ResumeSound -1 starts nothing inside Show; retained clips replay on
      // the next timerCB CheckPlayBGM, while freed clips stay silent.
      return;
    }
    if (optionsFreedAtShow && rop1PatchEnabled(c, 'ROP1-B146')) {
      // The freed clip stays silent; nothing is reserved inside Show.
      // Strict-original replays the ShowNotifySM restart instead.
      rop1FirePatch(c, 'ROP1-B146', 'chrome:show-options-freed');
      return;
    }
    showAudioRoute(c, ctx, nullShow, { heldAtShow, snap });
  } catch {
    /* expected: Show audio is best-effort */
  }
}

/** A deferred Show's owner changed while its audio settlement waited.
 * @param {any} c
 * @param {any} ctx
 */
function showContextStale(c, ctx) {
  const state = c?.state ?? null;
  if (state?.session?.halt) return true;
  if (ctx.token !== state?.session?.request) return true;
  if (typeof c?.gate?.isCurrent === 'function' && c.gate.isCurrent(ctx.token) !== true) return true;
  if (state?.screen?.screen !== ctx.screen) return true;
  return state?.session?.session !== ctx.session;
}

/** Resume the minigame controller after a Show (deferred ownership checked).
 * @param {any} c
 * @param {any} ctx
 * @param {any} deferred
 */
function resumeShowController(c, ctx, deferred) {
  const state = c?.state ?? null;
  const mg = state?.minigame?.mg ?? null;
  const target = deferred ? ctx.controller : mg?.controller;
  if (!target) return;
  const ownershipHeld = !deferred || (mg === ctx.mg
    && mg?.controller === ctx.controller
    && ctx.controller.session === ctx.miniSession
    && !ctx.controller.destroyed && !ctx.controller.finished);
  if (!ownershipHeld) return;
  if (state?.session?.paused === true || state?.screen?.screen !== 'game') return;
  target.setActive(true, { appNotification: true });
}

/** Finish the deferred Show clock/minigame resumption after ownership checks.
 * @param {any} c
 * @param {any} ctx
 * @param {any} deferred
 */
function finishShow(c, ctx, deferred) {
  const state = c?.state ?? null;
  if (deferred && showContextStale(c, ctx)) {
    if (state?.timers?.pendingAppTimerResume?.request === ctx.token) state.timers.pendingAppTimerResume = null;
    return;
  }
  if (state?.chrome && typeof c?.api?.onAppVisible !== 'function') state.chrome.appHidden = false;
  if (packIdOf(c) === 1) {
    // Restore only this hide's live gas intent. EventMgr's audio-only Show
    // must preserve a dialogue/choice clock that was already paused.
    try {
      c?.api?.resumeTimerAfterAppShow?.();
    } catch {
      /* expected: clock resume is best-effort */
    }
  }
  try {
    resumeShowController(c, ctx, deferred);
  } catch {
    /* expected: minigame resume is best-effort */
  }
}

/** Await this Show's own BGM prepare before releasing queued input/clocks.
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 */
function awaitShowPrepare(c, ctx, nullShow) {
  const prepare = prepareProgress(c);
  if (packIdOf(c) !== 1 || !prepare || prepare === ctx.prepareAtStart || nullShow) return undefined;
  // S21-01: Null-audio owners are exempt: their native Show installs no
  // SM_PlayBg, so a B95 held resume started above must not park Show.
  // This is the Show's own audio wait, not a later Process frame barrier.
  const loop = frameLoopOf(c);
  const timer = loop ? (loop.nativeTimer ??= { epoch: 0, busy: false }) : null;
  const heldTimerBusy = timer?.busy === true;
  if (timer && !heldTimerBusy) timer.busy = true;
  const releaseShowPrepare = () => {
    if (timer && !heldTimerBusy && frameLoopOf(c) === loop && loop.nativeTimer === timer) timer.busy = false;
    finishShow(c, ctx, true);
  };
  return typeof prepare.then === 'function' ? prepare.then(releaseShowPrepare, releaseShowPrepare) : releaseShowPrepare();
}

/**
 * Document/window Show path: wake a suspended preparation, restart/resume
 * the owner BGM, then run the native Show ordering (audio at 0x3d750 before
 * PlaytimePause(0) 0x3d758 and TimerPause(0) 0x3d764).
 * @param {any} c
 * @param {any} lifecycle
 */
function onAppVisible(c, lifecycle) {
  const delivery = frameDeliveryOf(c);
  if (delivery && typeof delivery.notify === 'function' && delivery.delivering !== 'show') {
    wakeSuspendedShowAudio(c);
    delivery.notify(false, () => onAppVisible(c, lifecycle));
    return;
  }
  const pack1 = packIdOf(c) === 1;
  // classes.dex onWindowFocusChanged 0x3dadc..0x3daec changes only chrome.
  if (pack1 && !lifecycle.delivered) return;
  lifecycle.delivered = false;
  lifecycle.bgmEarlySilent = false;
  lifecycle.bgmEarlyPending = false;
  const ctx = captureShowContext(c);
  const state = c?.state ?? null;
  if (!pack1) {
    try {
      if (state?.timers) state.timers.lastPlaytimeTick = 0;
    } catch {
      /* expected: playtime anchor reset is best-effort */
    }
    try {
      c?.api?.resumeTimerAfterAppShow?.();
    } catch {
      /* expected: clock resume is best-effort */
    }
  }
  const nullShow = isNullShowOwner(c);
  if (lifecycle.bgmHiddenLive) resumeShowAudio(c, lifecycle, nullShow, ctx);
  const deferred = awaitShowPrepare(c, ctx, nullShow);
  if (deferred) return deferred;
  finishShow(c, ctx, false);
  return undefined;
}

/** @param {any} c @param {string} type @param {any} fn @param {any} [opts] */
function addDocListener(c, type, fn, opts = false) {
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  doc.addEventListener(type, fn, opts);
  c?.addCleanup?.(() => {
    try {
      doc.removeEventListener(type, fn, opts);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/** @param {any} c @param {any} win @param {string} type @param {any} fn */
function addWinListener(c, win, type, fn) {
  if (!win || typeof win.addEventListener !== 'function') return;
  win.addEventListener(type, fn);
  c?.addCleanup?.(() => {
    try {
      win.removeEventListener(type, fn);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/**
 * Install the visibilitychange/pagehide/pageshow/blur/focus lifecycle.
 * Background lifecycle (R17): the gas timer, playtime and BGM follow the
 * native app pause/resume.
 * @param {any} c
 */
export function installAppVisibilityLifecycle(c) {
  const lifecycle = {
    delivered: false,
    bgmHiddenLive: false,
    bgmEarlySilent: false,
    bgmEarlyPending: false,
  };
  // Both owners enqueue their own delivered callback when a frame delivery is
  // mounted, chrome first: frame-loop's queued Hide/Show still owns the
  // chrome.appHidden flag and the timer re-arm, while chrome's queued body
  // keeps the early-silence and awaitShowPrepare sequencing.
  const onHidden = () => {
    onAppHidden(c, lifecycle);
    c?.api?.onAppHidden?.();
  };
  const onVisible = () => {
    onAppVisible(c, lifecycle);
    c?.api?.onAppVisible?.();
  };
  const onVisibility = () => {
    const doc = docOf(c);
    if (doc && doc.hidden) onHidden();
    else onVisible();
  };
  const win = winOf(c);
  /**
   * @param {any} event
   * @returns {any}
   */
  const onBlur = (event) => {
    if (shouldSkipVisibleBlurForFocusLoss(c)) {
      if (typeof c?.api?.releasePack1KeysOnVisibleBlur === 'function') c.api.releasePack1KeysOnVisibleBlur(event);
      return;
    }
    onHidden();
  };
  addDocListener(c, 'visibilitychange', onVisibility);
  // iOS Safari suspends without visibilitychange, and app-switch/screen-lock
  // may surface only as pagehide/blur (nativeFocusLost 0x654a8) and
  // pageshow/focus (nativeFocusGained 0x654dc): same owners either way.
  addDocListener(c, 'pagehide', onHidden);
  addDocListener(c, 'pageshow', onVisible);
  addWinListener(c, win, 'blur', onBlur);
  addWinListener(c, win, 'focus', onVisible);
  const pack = packIdOf(c);
  if (pack >= 1 && pack <= 4) {
    addWinListener(c, win, 'pagehide', onHidden);
    addWinListener(c, win, 'pageshow', onVisible);
  }
  if (c?.api) {
    c.api.appHidden = onHidden;
    c.api.appVisible = onVisible;
  }
}
