// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — paint settlement, frame-loop entrypoints and the lane installer.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { createRop1HostState, registerRop1LaneApi, rop1RequestFrame } from '../state.js';
import {
  NATIVE_TITLE_FRAME_LOAD_OWNER,
  FRAME_LANES,
  FRAME_LOOP_SINGLETON,
  laneApi,
  callLane,
  screenBucket,
  timersBucket,
  titleBucket,
  menuBucket,
  terminalBucket,
  packIdOf,
  sessionOf,
  requestOf,
  screenOf,
  appHiddenOf,
  audioOwnerOf,
  frameDeliveryOf,
  gestureOf,
  frameLoopOf,
  monotonicNow,
  frameEntryClock,
  nextTickAnchor,
} from './shared.js';
import {
  hostKeyDeliveryAllowed,
  shouldSkipVisibleBlurForFocusLoss,
  shouldSkipKeyReleaseOnBlur,
  pack1InputLive,
  installPack1FrameInput,
  ensurePack1Gates,
  releasePack1KeysOnVisibleBlur,
  bindPackHostInput,
} from './input-gates.js';
import { onAppHidden, onAppVisible, isAppHidden } from './visibility.js';
import {
  ensureNativeTimer,
  samplePlaytime,
  pollTimerLattice,
  createFrameContext,
  admitFrame,
} from './timer-poll.js';
import {
  dispatchDeferredRanking,
  clearFrameLoadUnlessTitleBanner,
  finishFrameTransaction,
  currentFrameBgmOwner,
  splashFrame,
  titleFrame,
} from './frame-dispatch.js';
import { terminalFrame, quicksaveFrame, minimapFrame, modalFrame, roomFrame } from './frame-terminal.js';
import { gameStepFor } from './game-step-run.js';

/* ------------------------------------------------------------------ *
 * Paint settlement and frame entry
 * ------------------------------------------------------------------ */

/**
 * @param {any} c
 * @param {any} resumeBgm
 * @returns {boolean}
 */
export function creditsReceiptCurrent(c, resumeBgm) {
  const receipts = terminalBucket(c).lastTerminalReceipts;
  const last = typeof receipts !== 'undefined' && Array.isArray(receipts) && receipts.length > 0
    ? receipts[receipts.length - 1]
    : null;
  return Boolean((sessionOf(c)?.gamePack?.id === 1)
    && last && last.family === 'credits'
    && last.request === requestOf(c)
    && (!resumeBgm?.owner || (last.sessionToken === resumeBgm.owner.sessionToken
      && last.occurrence === resumeBgm.owner.occurrenceBound))
    && resumeBgm && last.paintSerial > resumeBgm.paintSeq
    && resumeBgm.key);
}

/**
 * timerCB 0x568c8 checks BGM after Process/Render for every owner.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function serviceTailMapBgm(c, f) {
  if (!f.bgmOwner || sessionOf(c) !== f.bgmOwner.session || screenOf(c) !== 'game') return;
  if (!laneApi(c, 'serviceNativeMapBgm') || callLane(c, 'isOptionsAudioHeld') === true) return;
  if (appHiddenOf(c)) return;
  callLane(c, 'serviceNativeMapBgm', f.bgmOwner.token);
}

/**
 * Null notebook/credits ShowNotify only resumes a retained clip.
 * @param {any} c
 * @returns {void}
 */
export function resumeTailBgm(c) {
  const loop = frameLoopOf(c);
  const resumeBgm = typeof loop === 'function' ? loop.nativeBgmResume : null;
  if (!resumeBgm || screenOf(c) !== 'game' || appHiddenOf(c)
    || resumeBgm.session !== sessionOf(c) || resumeBgm.request !== requestOf(c)
    || c?.gate?.isCurrent?.(requestOf(c)) !== true) return;
  const credits = terminalBucket(c).terminalCredits;
  const creditsCurrent = resumeBgm.wait === 'credits'
    ? ((credits && (!resumeBgm.owner || credits === resumeBgm.owner)
        && credits.sessionRef === sessionOf(c) && credits.paintSerial > resumeBgm.paintSeq)
      || creditsReceiptCurrent(c, resumeBgm))
    : resumeBgm.wait !== 'loader'
      && (menuBucket(c).menuPaintIdentity?.seq ?? 0) > resumeBgm.paintSeq;
  if (!creditsCurrent) return;
  if (typeof loop === 'function') loop.nativeBgmResume = null;
  const owner = audioOwnerOf(c);
  if (owner?.finishBgmRender?.(resumeBgm.intent)) {
    callLane(c, 'ensureTrack', resumeBgm.key, requestOf(c), { retry: true });
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {any}
 */
export function tailLoadOwner(c, f) {
  // S07-02: the title banner paints at the native cadence without waiting
  // on the handoff bgm:8 preparation, so banner frames skip the tail
  // barrier too and keep it for the next main/later title view.
  const title = titleBucket(c);
  const bannerTailSkip = f.nativePack1 && screenOf(c) === 'title' && title?.titleMenu?.state?.view === 'title';
  return bannerTailSkip ? null : currentFrameBgmOwner(c);
}

/**
 * timerCB 0x568c4 flushes, then 0x568c8 CheckPlayBGM restarts its retained
 * clip; the timer tail's own clip start prepares before the re-arm.
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function settleFrameTail(c, f) {
  let tailLoad = null;
  try {
    serviceTailMapBgm(c, f);
    resumeTailBgm(c);
    const owner = tailLoadOwner(c, f);
    tailLoad = owner && laneApi(c, 'awaitNativeFrameLoad')
      ? callLane(c, 'awaitNativeFrameLoad', owner.session, owner.token) : null;
  } finally {
    const finish = () => finishFrameTransaction(c, f);
    if (tailLoad && typeof tailLoad.then === 'function') tailLoad.then(finish, finish);
    else finish();
  }
}

/**
 * @param {any} c
 * @param {any} f
 * @param {any} status
 * @returns {void}
 */
export function completeAfterPaint(c, f, status) {
  if (f.timer.epoch !== f.epoch) {
    finishFrameTransaction(c, f);
    return;
  }
  if (status === 'stale') {
    try {
      f.timer.busy = false;
      screenBucket(c).nativeFramePrepareAtStart = null;
      clearFrameLoadUnlessTitleBanner(c);
      dispatchDeferredRanking(c, f);
    } finally {
      frameDeliveryOf(c)?.finish(f.busyFrame);
    }
    return;
  }
  settleFrameTail(c, f);
}

/**
 * S07-02: the title banner (view 'title') paints at the native cadence
 * without waiting on the handoff bgm:8 preparation; banner frames settle
 * immediately and leave the unconsumed barrier in place for the next view.
 * @param {any} c
 * @param {any} f
 * @param {any} status
 * @returns {void}
 */
export function afterPaint(c, f, status) {
  const title = titleBucket(c);
  const bannerPaintsWithoutWait = f.nativePack1 && screenOf(c) === 'title'
    && title?.titleMenu?.state?.view === 'title';
  if (bannerPaintsWithoutWait) {
    const preserved = currentFrameBgmOwner(c);
    const preservedLoad = preserved && laneApi(c, 'nativeFrameLoadBarrier')
      ? callLane(c, 'nativeFrameLoadBarrier', preserved.session, preserved.token) : null;
    if (preservedLoad) {
      const keepSettled = () => {
        const current = laneApi(c, 'nativeFrameLoadBarrier')
          ? callLane(c, 'nativeFrameLoadBarrier', preserved.session, preserved.token) : null;
        if (current === preservedLoad) callLane(c, 'clearNativeFrameLoad', preserved.session, preserved.token);
      };
      preservedLoad.then(keepSettled, keepSettled);
    }
    completeAfterPaint(c, f, status);
    return;
  }
  const owner = currentFrameBgmOwner(c);
  const nativeLoad = owner && laneApi(c, 'nativeFrameLoadBarrier')
    ? callLane(c, 'nativeFrameLoadBarrier', owner.session, owner.token) : null;
  if (!nativeLoad) {
    completeAfterPaint(c, f, status);
    return;
  }
  const finish = () => {
    callLane(c, 'clearNativeFrameLoad', owner.session, owner.token);
    completeAfterPaint(c, f, status);
  };
  nativeLoad.then(finish, finish);
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function settlePaint(c, f) {
  if (f.paintWork && typeof f.paintWork.then === 'function') {
    f.paintWork.then(
      /** @param {any} status */ (status) => afterPaint(c, f, status),
      /** @param {any} status */ (status) => afterPaint(c, f, status),
    );
    return;
  }
  afterPaint(c, f, f.paintWork);
}

/**
 * @param {any} c
 * @param {any} f
 * @returns {void}
 */
export function runFrameBody(c, f) {
  const timers = timersBucket(c);
  // [audit-J2] blur-pauses-clocks-but-not-the-frame-loop: native MainFrame_HideNotify
  // 0x4e294 unsets timer; ticks freeze while hidden/blurred.
  if (appHiddenOf(c)) {
    timers.lastTick = f.now;
    if (!f.nativePack1) timers.lastPlaytimeTick = f.now;
    return;
  }
  // rAF polls the guest timer once. A late poll admits at most one frame;
  // its actual start and completed work determine the next reservation.
  const admit = /** @param {any} anchor @param {any} period @returns {boolean} */ (anchor, period) => admitFrame(c, f, anchor, period);
  if (screenOf(c) === 'splash') {
    splashFrame(c, f, admit);
    return;
  }
  if (screenOf(c) === 'title') {
    titleFrame(c, f);
    return;
  }
  if (screenOf(c) !== 'game') return;
  const returnAdmit = f.timer ? admit : null;
  const returnWork = /** @param {any} work @returns {void} */ (work) => { f.paintWork = work; };
  if (callLane(c, 'processNativeTitleReturn', f.now, returnAdmit, returnWork)) return;
  if (terminalFrame(c, f)) return;
  if (quicksaveFrame(c, f)) return;
  if (minimapFrame(c, f)) return;
  if (modalFrame(c, f)) return;
  roomFrame(c, f);
}

/**
 * @param {any} c
 * @param {any} loop
 * @param {number} [now]
 * @returns {void}
 */
export function frameLoopBody(c, loop, now) {
  rop1RequestFrame(c, loop);
  // timerCB0x56874 owns one Process/Render/flush/audio transaction. The
  // deadline belongs to that transaction, even when Render changes owners.
  const nativePack1 = packIdOf(c) === 1;
  // GameSurface.onDrawFrame (DEX 0x3cfac..0x3cfb2) retries pending resume
  // before the guest frame, including after loading or halt rejects Show.
  if (nativePack1) frameDeliveryOf(c)?.retry();
  let frameNowValue = typeof now === 'number' ? now : monotonicNow(c);
  // Approved ROP1-B66 (S18-02): APK ftime deadlines stall after clock corrections; use one monotonic clock for every frame reservation.
  if (nativePack1) frameNowValue = frameEntryClock(c);
  const timer = nativePack1 ? ensureNativeTimer(c) : null;
  if (nativePack1 && screenOf(c) === 'game' && sessionOf(c)) samplePlaytime(c);
  const f = createFrameContext(timer, frameNowValue);
  f.nativePack1 = nativePack1;
  f.bgmOwner = currentFrameBgmOwner(c);
  if (timer) pollTimerLattice(c, timer, frameNowValue, f.epoch);
  if (timer?.busy) return;
  // S16-V01: an input/resource callback that started a new clip holds the
  // guest frame while PlayBgmSound 0x5c6c4 prepares it. Native input holds
  // midas_mutex (nativeKeyHandleEvent 0x653f8), so this polling frame waits.
  if (nativePack1 && frameDeliveryOf(c)?.busy) return;
  try {
    runFrameBody(c, f);
  } finally {
    if (f.started) settlePaint(c, f);
  }
}

/**
 * Module-level frame pump (the former app.js singleton). Standalone tests may
 * set `frameLoop.nativeTimer` / `.miniFrame` directly; an installed lane uses
 * `c.api.frameLoop` with the same property contract.
 * @param {number} [now]
 * @returns {void}
 */
export function frameLoop(now) {
  const c = FRAME_LANES.current()?.c ?? null;
  const loop = FRAME_LANES.current()?.loop ?? frameLoop;
  frameLoopBody(c, loop, now);
}

/**
 * Module-level game tick (the former app.js singleton) for standalone
 * harnesses; installed hosts use `c.api.gameStep`.
 * @param {number} token
 * @returns {any}
 */
export function gameStep(token) {
  return gameStepFor(FRAME_LANES.current()?.c ?? null, token);
}

/**
 * Build the per-host frame pump. Every host owns its own function object so
 * sibling lanes' `.nativeTimer`/`.miniFrame` writes never cross hosts.
 * @param {any} c
 * @returns {(now?: number) => void}
 */
export function createFrameLoopFor(c) {
  const loop = /** @param {number} [now] @returns {void} */ (now) => frameLoopBody(c, loop, now);
  return loop;
}

/* ------------------------------------------------------------------ *
 * Lane installer
 * ------------------------------------------------------------------ */

/**
 * Install the Pack-1 frame-loop lane on the shared host context. Idempotent:
 * a second install reuses the same callable (and its live properties).
 * @param {any} c
 * @returns {any}
 */
export function installRop1FrameLoopLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy });
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  ensurePack1Gates(c);
  const loop = c.runtime.frameLoop && typeof c.runtime.frameLoop === 'function'
    ? c.runtime.frameLoop : createFrameLoopFor(c);
  c.runtime.frameLoop = loop;
  c.ports.frameLoop = loop;
  c.ports.gameStep = /** @param {any} token */ (token) => gameStepFor(c, token);
  FRAME_LANES.set(c, { c, loop });
  registerRop1LaneApi(c, {
    nextTickAnchor,
    shouldSkipVisibleBlurForFocusLoss: () => shouldSkipVisibleBlurForFocusLoss(c),
    shouldSkipKeyReleaseOnBlur: () => shouldSkipKeyReleaseOnBlur(c),
    hostKeyDeliveryAllowed,
    pack1InputLive: () => pack1InputLive(c),
    bindPackHostInput: /** @param {any} gesture @param {any} isLive @param {any} point @param {any} release */ (gesture, isLive, point, release) => bindPackHostInput(gesture, isLive, point, release, c),
    releasePack1KeysOnVisibleBlur: /** @param {any} event */ (event) => releasePack1KeysOnVisibleBlur(event, c),
    onAppHidden: /** @param {any} onHideDelivered */ (onHideDelivered) => onAppHidden(onHideDelivered, c),
    onAppVisible: /** @param {any} onShowDelivered */ (onShowDelivered) => onAppVisible(onShowDelivered, c),
    isAppHidden: () => isAppHidden(c),
    frameLoop: loop,
    gameStep: /** @param {any} token */ (token) => gameStepFor(c, token),
    nativeTitleFrameLoadOwner: () => NATIVE_TITLE_FRAME_LOAD_OWNER,
    installBusyFrameInput: () => installPack1FrameInput(c),
  });
  // Object handles are not functions, so bind them explicitly for the
  // sibling lanes that read `c.api.pack1Gesture` / `c.api.pack1FrameDelivery`.
  c.api.pack1Gesture = gestureOf(c);
  c.api.pack1FrameDelivery = frameDeliveryOf(c);
  return c;
}

// Register the standalone singleton for `frameLoopOf` (see `shared.js`).
FRAME_LOOP_SINGLETON.loop = frameLoop;

