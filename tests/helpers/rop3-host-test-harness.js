/**
 * Test harness over the real modular RoP3 host lanes.
 *
 * `createRop3HostContext` builds a genuine headless Pack-3 host context from
 * `createRop3HostState` + `installRop3HostStack` (the same state schema and
 * lane order production boots with) and exposes the legacy flat host names
 * the module suites read directly on the context (`rop3Shell`, `rop3Mini`,
 * `rop3DialoguePaging`, the frame-clock words, ...) as accessors backed by
 * `c.state.*`.
 *
 * There is no source scraping here: every method on the returned context is
 * the real lane implementation installed by `src/packs/rop3/adapters/stack.js`.
 */

import { ROP3_PACK } from '../../src/game/registry.js';
import { createRoP3TitleBannerCellState } from '../../src/packs/rop3/presentation/render/hud.js';
import { createRop3HostState } from '../../src/packs/rop3/adapters/state.js';
import { disposeRop3HostStack, installRop3HostStack } from '../../src/packs/rop3/adapters/stack.js';

/**
 * @param {any} [partial]
 * @returns {any}
 */
export function makeStubCtx(partial = {}) {
  const noop = () => {};
  return {
    save: noop, restore: noop, drawImage: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, stroke: noop,
    fill: noop, fillText: noop, measureText: () => ({ width: 10 }), clearRect: noop,
    setTransform: noop, translate: noop, scale: noop, rotate: noop, rect: noop,
    roundRect: noop, clip: noop, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '',
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
    ...partial,
  };
}

/**
 * @param {any} [partial]
 * @returns {any}
 */
export function makeStubCanvas(partial = {}) {
  const ctx = makeStubCtx(partial.ctx ?? {});
  return {
    width: 240,
    height: 400,
    dataset: {},
    getContext: () => ctx,
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
    ...partial,
    ctx,
  };
}

/**
 * @param {any} [partial]
 * @returns {any}
 */
export function makeStubRenderer(partial = {}) {
  return {
    ctx: makeStubCtx(),
    presentation: null,
    loadImage: async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) }),
    clearCache() {},
    clearImageCache() {},
    ...partial,
  };
}

/**
 * A minimal boot-facade session for callers that only need the installed
 * host stack (the real suites pass a live `RoP3GameSession`).
 * @returns {any}
 */
function makeDefaultRop3() {
  return {
    session: {
      world3Hooks: {},
      game: {},
      wait: null,
      mapId: 0,
      funcQueue: [],
      effects: [],
      snapshot: () => ({
        mapId: 0, wait: null, error: null, queue: [], inventory: [], dialogue: null,
      }),
      situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
    },
  };
}

/**
 * Define one legacy flat name as an accessor over a `c.state` leaf.
 * @param {any} target
 * @param {string} name
 * @param {() => any} get
 * @param {(value: any) => void} set
 * @returns {void}
 */
function defineStateAlias(target, name, get, set) {
  Object.defineProperty(target, name, {
    configurable: true,
    enumerable: true,
    get,
    set,
  });
}

/**
 * Install the legacy `rop3*` flat aliases every committed Pack-3 host test
 * reads on the shared context. Each alias is live over `c.state`; none is a
 * copied snapshot, so lane writes and test writes see the same cell.
 * @param {any} c
 * @returns {void}
 */
function installLegacyStateAliases(c) {
  const state = c.state;
  const session = state.session;
  const art = state.art;
  const shell = state.shell;
  const qm = state.qm;
  const nb = state.nb;
  const frame = state.frame;
  const world = state.world;
  const dialogue = state.dialogue;
  const input = state.input;
  const alias = (name, get, set) => defineStateAlias(c, name, get, set);

  // session
  alias('rop3GameStarted', () => session.gameStarted, (v) => { session.gameStarted = v; });
  alias('rop3LoadingRes', () => session.loadingRes, (v) => { session.loadingRes = v; });
  alias('rop3LoadAccruedMs', () => session.loadAccruedMs, (v) => { session.loadAccruedMs = v; });
  alias('rop3PendingLoadWhat5', () => session.pendingLoadWhat5, (v) => { session.pendingLoadWhat5 = v; });
  alias('rop3TitleRead', () => session.titleRead, (v) => { session.titleRead = v; });
  alias('rop3TitleObserved', () => session.titleObserved, (v) => { session.titleObserved = v; });
  alias('rop3PendingMainMenuAudio', () => session.pendingMainMenuAudio, (v) => { session.pendingMainMenuAudio = v; });
  alias('rop3MnMap', () => session.mnMap, (v) => { session.mnMap = v; });
  alias('rop3StartInFlight', () => session.startInFlight, (v) => { session.startInFlight = v; });
  alias('rop3PendingOpening', () => session.pendingOpening, (v) => { session.pendingOpening = v; });
  alias('rop3Host', () => session.host, (v) => { session.host = v; });
  alias('rop3HostCtx', () => session.hostCtx, (v) => { session.hostCtx = v; });
  alias('rop3Session', () => session.sessionObj, (v) => { session.sessionObj = v; });
  alias('rop3RunDriver', () => session.runDriver, (v) => { session.runDriver = v; });
  alias('rop3Display', () => session.display, (v) => { session.display = v; });
  alias('rop3PendingMainMenuHandoff', () => session.pendingMainMenuHandoff, (v) => { session.pendingMainMenuHandoff = v; });
  alias('rop3Fx', () => session.fx, (v) => { session.fx = v; });
  alias('rop3LeaveFxSeen', () => session.leaveFxSeen, (v) => { session.leaveFxSeen = v; });
  alias('rop3NativeFaulted', () => session.nativeFaulted, (v) => { session.nativeFaulted = v; });
  alias('rop3CollResLoaded', () => session.collResLoaded, (v) => { session.collResLoaded = v; });

  // art
  alias('rop3TouchLayouts', () => art.touchLayouts, (v) => { art.touchLayouts = v; });
  alias('rop3Content', () => art.content, (v) => { art.content = v; });
  alias('rop3Catalogs', () => art.catalogs, (v) => { art.catalogs = v; });
  alias('rop3ItemData', () => art.itemData, (v) => { art.itemData = v; });
  alias('rop3HostArt', () => art.hostArt, (v) => { art.hostArt = v; });
  alias('rop3HostArtPromise', () => art.hostArtPromise, (v) => { art.hostArtPromise = v; });
  alias('rop3StimerArt', () => art.stimerArt, (v) => { art.stimerArt = v; });
  alias('rop3StimerArtLoading', () => art.stimerArtLoading, (v) => { art.stimerArtLoading = v; });
  alias('rop3MiniTexts', () => art.miniTexts, (v) => { art.miniTexts = v; });
  alias('rop3WorldObjCache', () => art.worldObjCache, (v) => { art.worldObjCache = v; });
  alias('rop3SpriteDefCache', () => art.spriteDefCache, (v) => { art.spriteDefCache = v; });

  // shell
  alias('rop3Shell', () => shell.shell, (v) => { shell.shell = v; });
  alias('rop3GameMenu', () => shell.gameMenu, (v) => { shell.gameMenu = v; });
  alias('rop3GameMenuBusy', () => shell.gameMenuBusy, (v) => { shell.gameMenuBusy = v; });
  alias('rop3ShellPendingTap', () => shell.shellPendingTap, (v) => { shell.shellPendingTap = v; });
  alias('rop3OptCells', () => shell.optCells, (v) => { shell.optCells = v; });
  alias('rop3OptSms', () => shell.optSms, (v) => { shell.optSms = v; });
  alias('rop3TitleLeafPendingTap', () => shell.titleLeafPendingTap, (v) => { shell.titleLeafPendingTap = v; });
  alias('rop3TitleLeafBusy', () => shell.titleLeafBusy, (v) => { shell.titleLeafBusy = v; });
  alias('rop3TitleLeafPending', () => shell.titleLeafPending, (v) => { shell.titleLeafPending = v; });
  alias('rop3PreGameTimeLineBusy', () => shell.preGameTimeLineBusy, (v) => { shell.preGameTimeLineBusy = v; });
  alias('rop3PreGameSysBusy', () => shell.preGameSysBusy, (v) => { shell.preGameSysBusy = v; });
  alias('rop3FrontPending', () => shell.frontPending, (v) => { shell.frontPending = v; });
  alias('rop3CollGlobals', () => shell.collGlobals, (v) => { shell.collGlobals = v; });
  alias('rop3CollTapPending', () => shell.collTapPending, (v) => { shell.collTapPending = v; });
  alias('rop3CollHold', () => shell.collHold, (v) => { shell.collHold = v; });
  alias('rop3CollPending', () => shell.collPending, (v) => { shell.collPending = v; });

  // quick menu / notebook
  alias('rop3QmItemEventOccur', () => qm.itemEventOccur, (v) => { qm.itemEventOccur = v; });
  alias('rop3QmBusy', () => qm.busy, (v) => { qm.busy = v; });
  alias('rop3QmPendingTap', () => qm.pendingTap, (v) => { qm.pendingTap = v; });
  alias('rop3NotebookBusy', () => nb.busy, (v) => { nb.busy = v; });
  alias('rop3NbPendingTap', () => nb.pendingTap, (v) => { nb.pendingTap = v; });
  alias('rop3NbHold', () => nb.hold, (v) => { nb.hold = v; });

  // mini
  alias('rop3Mini', () => state.mini.active, (v) => { state.mini.active = v; });

  // frame
  alias('rop3PumpLastTs', () => frame.pumpLastTs, (v) => { frame.pumpLastTs = v; });
  alias('rop3PumpRaf', () => frame.pumpRaf, (v) => { frame.pumpRaf = v; });
  alias('rop3PaintFrameDue', () => frame.paintFrameDue, (v) => { frame.paintFrameDue = v; });
  alias('rop3PumpWallLastMs', () => frame.pumpWallLastMs, (v) => { frame.pumpWallLastMs = v; });
  alias('rop3PumpPerfLastMs', () => frame.pumpPerfLastMs, (v) => { frame.pumpPerfLastMs = v; });
  alias('rop3HiddenWallMs', () => frame.hiddenWallMs, (v) => { frame.hiddenWallMs = v; });
  alias('rop3FramePeriodMs', () => frame.periodMs, (v) => { frame.periodMs = v; });
  alias('rop3SliceBusy', () => frame.sliceBusy, (v) => { frame.sliceBusy = v; });
  alias('rop3AppHidden', () => frame.appHidden, (v) => { frame.appHidden = v; });
  alias('rop3HiddenEventOwner', () => frame.hiddenEventOwner, (v) => { frame.hiddenEventOwner = v; });
  alias('rop3HiddenLoadPlayPaused', () => frame.hiddenLoadPlayPaused, (v) => { frame.hiddenLoadPlayPaused = v; });
  alias('rop3HiddenEventPlayPaused', () => frame.hiddenEventPlayPaused, (v) => { frame.hiddenEventPlayPaused = v; });
  alias('rop3HiddenSelectPaused', () => frame.hiddenSelectPaused, (v) => { frame.hiddenSelectPaused = v; });
  alias('rop3SelectFrameNo', () => frame.selectFrameNo, (v) => { frame.selectFrameNo = v; });
  alias('rop3DialogueBlinkFrame', () => frame.dialogueBlinkFrame, (v) => { frame.dialogueBlinkFrame = v; });
  alias('rop3TitleBanner', () => frame.titleBanner, (v) => { frame.titleBanner = v; });
  alias('rop3PlayClock', () => frame.playClock, (v) => { frame.playClock = v; });
  alias('rop3MissionPop', () => frame.missionPop, (v) => { frame.missionPop = v; });
  alias('rop3WaitFrameRepainted', () => frame.waitFrameRepainted, (v) => { frame.waitFrameRepainted = v; });
  alias('rop3WaitOverlayPop', () => frame.waitOverlayPop, (v) => { frame.waitOverlayPop = v; });
  alias('rop3WaitOverlayLaid', () => frame.waitOverlayLaid, (v) => { frame.waitOverlayLaid = v; });
  alias('rop3MissionPopBusy', () => frame.missionPopBusy, (v) => { frame.missionPopBusy = v; });
  alias('rop3MissionPopShown', () => frame.missionPopShown, (v) => { frame.missionPopShown = v; });
  alias('rop3MissionPopOps', () => frame.missionPopOps, (v) => { frame.missionPopOps = v; });
  alias('rop3MissionPopOwnerPaints', () => frame.missionPopOwnerPaints, (v) => { frame.missionPopOwnerPaints = v; });
  alias('rop3QuickSaveBusy', () => frame.quickSaveBusy, (v) => { frame.quickSaveBusy = v; });
  alias('rop3QuickSaveShown', () => frame.quickSaveShown, (v) => { frame.quickSaveShown = v; });
  alias('rop3PlayWallCreditMs', () => frame.playWallCreditMs, (v) => { frame.playWallCreditMs = v; });
  alias('rop3RoomWallFracMs', () => frame.roomWallFracMs, (v) => { frame.roomWallFracMs = v; });
  alias('rop3RoomWallPendingMs', () => frame.roomWallPendingMs, (v) => { frame.roomWallPendingMs = v; });
  alias('rop3PlayWallPendingMs', () => frame.playWallPendingMs, (v) => { frame.playWallPendingMs = v; });
  alias('rop3ShowRoomAnchorMs', () => frame.showRoomAnchorMs, (v) => { frame.showRoomAnchorMs = v; });
  alias('rop3BannerRenderBusy', () => frame.bannerRenderBusy, (v) => { frame.bannerRenderBusy = v; });
  alias('rop3BannerPaintTail', () => frame.bannerPaintTail, (v) => { frame.bannerPaintTail = v; });
  alias('rop3SelectTouchPending', () => frame.selectTouchPending, (v) => { frame.selectTouchPending = v; });
  alias('rop3DialogueTouchPending', () => frame.dialogueTouchPending, (v) => { frame.dialogueTouchPending = v; });
  alias('rop3EventTouchPending', () => frame.eventTouchPending, (v) => { frame.eventTouchPending = v; });

  // world / dialogue / input
  alias('rop3WorldNav', () => world.nav, (v) => { world.nav = v; });
  alias('rop3PendingDispatch', () => world.pendingDispatch, (v) => { world.pendingDispatch = v; });
  alias('rop3DialoguePaging', () => dialogue, (v) => {
    dialogue.key = v?.key ?? null;
    dialogue.pageIndex = v?.pageIndex ?? 0;
    dialogue.pageCount = v?.pageCount ?? 0;
    dialogue.hasMore = v?.hasMore ?? false;
  });
  alias('rop3Gesture', () => input.gesture, (v) => { input.gesture = v; });
  alias('rop3HostBoundary', () => input.hostBoundary, (v) => { input.hostBoundary = v; });
  alias('rop3ResumePending', () => input.resumePending, (v) => { input.resumePending = v; });
  alias('rop3SkipTaps', () => input.skipTaps, (v) => { input.skipTaps = v; });
  alias('rop3SoftkeyTapBusy', () => input.softkeyTapBusy, (v) => { input.softkeyTapBusy = v; });
}

/**
 * Build a complete headless Pack-3 host context `c` and install the real
 * modular host stack on it.
 *
 * @param {any} [overrides]
 * @param {any} [overrides.patchPolicy]
 * @param {any} [overrides.createTitleBannerState]
 * @param {any} [overrides.state] explicit `createRop3HostState` result
 * @param {any} [overrides.rop3] boot facade (defaults to a minimal session bag)
 * @param {any} [overrides.canvas]
 * @param {any} [overrides.renderer]
 * @param {any} [overrides.doc]
 * @param {any} [overrides.win]
 * @param {any} [overrides.ports]
 * @param {any} [overrides.gate]
 * @param {number} [overrides.token]
 * @param {any} [overrides.sessionAbort]
 * @param {any} [overrides.fetchJson]
 * @param {() => string} [overrides.locationHref]
 * @param {() => string} [overrides.locationSearch]
 * @param {() => void} [overrides.setMarginTapHandler]
 * @param {() => void} [overrides.restoreActivePolicy]
 * @param {(error: any, token: any) => void} [overrides.reportError]
 * @param {() => number} [overrides.nowMs]
 * @param {() => number} [overrides.perfNowMs]
 * @param {() => number} [overrides.rop3WallNow]
 * @param {() => number} [overrides.rop3MonotonicNow]
 * @param {boolean} [overrides.install] false skips `installRop3HostStack`
 * @param {any} [overrides.hostAdapters] restored on `c.state.session.host` AFTER install
 * @param {any} [overrides.cOverrides] assigned onto `c` AFTER install
 * @returns {any} `{ c, state, canvas, renderer, dispose }`
 */
export function createRop3HostContext(overrides = {}) {
  const {
    patchPolicy = null,
    createTitleBannerState = createRoP3TitleBannerCellState,
    state: explicitState = null,
    rop3: explicitRop3 = null,
    canvas: explicitCanvas = null,
    renderer: explicitRenderer = null,
    doc = null,
    win = null,
    ports = null,
    gate = { isCurrent: () => true },
    token = 1,
    sessionAbort = new AbortController(),
    fetchJson = async () => null,
    locationHref = () => 'http://localhost/?game=3',
    locationSearch = () => '',
    setMarginTapHandler = () => {},
    restoreActivePolicy = () => {},
    reportError = () => {},
    nowMs = null,
    perfNowMs = null,
    rop3WallNow = null,
    rop3MonotonicNow = null,
    install = true,
    hostAdapters = null,
    cOverrides = null,
  } = overrides;

  const rop3 = explicitRop3 ?? makeDefaultRop3();
  if (!rop3.session) rop3.session = makeDefaultRop3().session;

  const canvas = explicitCanvas ?? makeStubCanvas();
  const renderer = explicitRenderer ?? makeStubRenderer({ ctx: canvas.getContext?.() });
  const sessionSignal = sessionAbort?.signal ?? null;
  const state = explicitState ?? createRop3HostState({ patchPolicy, createTitleBannerState });

  const c = {
    GAME_PACK: ROP3_PACK,
    ROP3_PACK,
    INSPECT: false,
    canvas,
    doc,
    win,
    ports,
    gate,
    token,
    sessionAbort,
    sessionSignal,
    listenerOpts: { signal: sessionSignal },
    captureOpts: { capture: true, signal: sessionSignal },
    eventLogicalPoint: () => null,
    fetchJson,
    locationHref,
    locationSearch,
    setMarginTapHandler,
    restoreActivePolicy,
    reportError,
    notify: () => {},
    mkButton: () => null,
    isPrimaryPointerButton: () => true,
    clampTouchToFrame: (x, y) => ({ x, y }),
    patchPolicy,
    renderer,
    rop3,
    state,
    startBtn: null,
    newcycleBtn: null,
    booted: false,
    disposed: false,
  };
  if (typeof nowMs === 'function') c.nowMs = nowMs;
  if (typeof perfNowMs === 'function') c.perfNowMs = perfNowMs;

  installLegacyStateAliases(c);
  if (install) installRop3HostStack(c);
  if (typeof rop3WallNow === 'function') {
    c.nowMs = rop3WallNow;
    c.rop3WallNow = rop3WallNow;
  }
  if (typeof rop3MonotonicNow === 'function') {
    c.perfNowMs = rop3MonotonicNow;
    c.rop3MonotonicNow = rop3MonotonicNow;
  }
  // session-bridge.js sets `c.state.session.host` during install; callers that
  // need their own adapter stub restore it here (the committed harness
  // contract).
  if (hostAdapters) c.state.session.host = hostAdapters;
  if (cOverrides) Object.assign(c, cOverrides);

  let disposed = false;
  return {
    c,
    state: c.state,
    canvas: c.canvas,
    renderer: c.renderer,
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeRop3HostStack(c);
    },
  };
}
