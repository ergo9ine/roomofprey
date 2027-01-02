// @ts-check
/**
 * Remaining Pack-1 host state buckets (quicksave/title/timers/minigame/menu/input/chrome/inspector/audio/policy).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

/**
 * @typedef {object} Rop1QuicksaveState
 * @property {any} quitSaveGen
 * @property {any} pendingNativeQuitSave
 * @property {any} quickSaveGen
 * @property {any} quickSaveState
 * @property {any} pendingNativeQuickSave
 * @property {any} quickSavePaint
 * @property {any} lastQuickRetry
 */

/**
 * @typedef {object} Rop1TitleState
 * @property {any} titleMenu
 * @property {any} pendingNativeTitleDismiss
 * @property {any} pendingNativeTitleContinue
 * @property {any} titleMount
 * @property {any} titleLayer
 * @property {any} titleCheckpoint
 * @property {any} pendingFreshCommit
 * @property {any} deletedCheckpointPreview
 * @property {any} titlePreviewCacheDirty
 * @property {any} titlePreviewCache
 * @property {any} retainedLiveRoute
 * @property {any} titlePaintBusy
 * @property {any} titlePaintWanted
 * @property {any} titleMountSig
 * @property {any} lastTitleSuspended
 * @property {any} lastTitleMapId
 * @property {any} lastTitleCounter
 * @property {any} pendingNativeTitleReturn
 */

/**
 * @typedef {object} Rop1TimersState
 * @property {any} lastTick
 * @property {any} lastSplashTick
 * @property {any} timerRun
 * @property {any} pendingAppTimerResume
 * @property {any} pendingRoomTimerResume
 * @property {any} retainedNativePlaytimePaused
 * @property {any} retainedNativePlaytimeAnchor
 * @property {any} retainedNativeChoiceRefPlaytime
 * @property {any} pendingCheckpointPlaytimeResume
 * @property {any} timerExpired
 * @property {any} playtimeMs
 * @property {any} lastPlaytimeTick
 * @property {any} lastMenuTick
 * @property {any} menuTickCount
 */

/**
 * @typedef {object} Rop1MinigameState
 * @property {any} mg
 * @property {any} miniLoaderOwner
 * @property {any} mgTimerStripDecoded
 * @property {any} mgTimerStripTask
 */

/**
 * @typedef {object} Rop1MenuState
 * @property {any} nativeMenuLayer
 * @property {any} armedUseSlot
 * @property {any} armedCombineSlot
 * @property {any} transferDraft
 * @property {any} useCursorArmed
 * @property {any} pendingNativeMenuOpen
 * @property {any} pendingItemMenuPoint
 * @property {any} pendingOverviewMenuPoint
 * @property {any} admittedItemMenuRender
 * @property {any} pendingCharSelPoint
 * @property {any} admittedCharSelRender
 * @property {any} menuRepaintWanted
 * @property {any} menuPaintIdentity
 */

/**
 * @typedef {object} Rop1InputState
 * @property {any} nativeCursorOwner
 * @property {any} pendingActions
 * @property {any} pack1HostBoundary
 * @property {any} backGestureInstalled
 * @property {any} backGestureScreen
 * @property {any} marginTouchClampInstalled
 * @property {any} rop2MarginTapHandler
 * @property {any} ghostTouchRecord
 * @property {any} ghostClickFilterInstalled
 */

/**
 * @typedef {object} Rop1ChromeState
 * @property {any} orientationLockHeld
 * @property {any} noticeSeq
 * @property {any} notebookNoticeSeq
 * @property {any} frameErrorRetryMode
 * @property {any} frameErrorOwner
 * @property {any} lastPanelSig
 * @property {any} appHidden
 */

/**
 * @typedef {object} Rop1InspectorState
 * @property {any} renderInspectorImpl
 * @property {any} inspectorLoadPromise
 */

/**
 * @typedef {object} Rop1AudioState
 * @property {any} muted
 * @property {any} playingBgmKey
 * @property {any} bgmPlayOk
 * @property {any} pendingScriptBgm
 */

/**
 * @typedef {object} Rop1PolicyState
 * @property {any} value
 */

/**
 * Quick-save and quit-save ownership/generations.
 * @returns {Rop1QuicksaveState}
 */
export function createRop1QuicksaveState() {
  return {
    quitSaveGen: 0, // quicksave: deferred Quit-tab save generation
    pendingNativeQuitSave: null, // quicksave: deferred Quit-tab save owner
    quickSaveGen: 0, // quicksave: deferred quick-save generation
    quickSaveState: null, // quicksave: live quick-save state machine
    pendingNativeQuickSave: null, // quicksave: pending native quick-save owner
    quickSavePaint: { gen: 0, seq: 0, phase: 0 }, // quicksave: paint readback
    lastQuickRetry: 0, // quicksave: bounded same-plan retry anchor
  };
}

/**
 * Native title menu, checkpoints, previews, and paint bookkeeping.
 * @returns {Rop1TitleState}
 */
export function createRop1TitleState() {
  return {
    titleMenu: null, // title: live native title menu owner
    pendingNativeTitleDismiss: null, // title: loader4 null-input hold
    pendingNativeTitleContinue: null, // title: loader6 confirmation hold
    titleMount: null, // title: positioned accessible mount
    titleLayer: null, // title: #native-title-layer handle
    titleCheckpoint: null, // title: frozen { slot, savedAt, raw, preview }
    pendingFreshCommit: null, // title: { stagedSession } until delete ack
    deletedCheckpointPreview: null, // title: retained preview under delete popup
    titlePreviewCacheDirty: true, // title: NewGameSub preview cache dirty bit
    titlePreviewCache: null, // title: cached preview model
    retainedLiveRoute: 0, // title: ROP1-B54 retained saved route
    titlePaintBusy: false, // title: one title paint in flight
    titlePaintWanted: false, // title: repaint requested while busy
    titleMountSig: null, // title: mount signature
    lastTitleSuspended: false, // title: last synced nogame suspension
    lastTitleMapId: null, // title: last title background map id
    lastTitleCounter: null, // title: last title frame counter
    pendingNativeTitleReturn: null, // title: deferred return-to-title owner
  };
}

/**
 * Gas timer, playtime clock, menu cadence, and splash anchors.
 * @returns {Rop1TimersState}
 */
export function createRop1TimersState() {
  return {
    lastTick: 0, // timers: last game tick anchor
    lastSplashTick: 0, // timers: last startup splash tick
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, // timers: gas timer
    pendingAppTimerResume: null, // timers: app-hide timer resume receipt
    pendingRoomTimerResume: null, // timers: menu-return timer resume receipt
    retainedNativePlaytimePaused: false, // timers: GameFrame pause byte mirror
    retainedNativePlaytimeAnchor: 0, // timers: process-lifetime playtime anchor
    retainedNativeChoiceRefPlaytime: false, // timers: ROP1-B233 choice pause owner
    pendingCheckpointPlaytimeResume: null, // timers: paused Continue/GO1 receipt
    timerExpired: false, // timers: expired-gas latch
    playtimeMs: 0, // timers: accumulated run playtime
    lastPlaytimeTick: 0, // timers: last playtime sample
    lastMenuTick: 0, // timers: last 50 ms menu tick
    menuTickCount: 0, // timers: menu animation tick counter
  };
}

/**
 * Live minigame mount, loader owner, and countdown strip decode cache.
 * @returns {Rop1MinigameState}
 */
export function createRop1MinigameState() {
  return {
    mg: null, // minigame: { view, controller, session, id, miniPaused }
    miniLoaderOwner: null, // minigame: host request identity for the loader
    mgTimerStripDecoded: null, // minigame: decoded i/_IMG_TN strip
    mgTimerStripTask: null, // minigame: in-flight strip decode promise
  };
}

/**
 * Native notebook menu layer, inventory arming, and queued native points.
 * @returns {Rop1MenuState}
 */
export function createRop1MenuState() {
  return {
    nativeMenuLayer: null, // menu: #native-menu-layer handle
    armedUseSlot: null, // menu: selected inventory slot memory
    armedCombineSlot: null, // menu: first combine slot
    transferDraft: null, // menu: { slot } while the recipient menu is open
    useCursorArmed: false, // menu: next hotspot tap uses the armed item
    pendingNativeMenuOpen: null, // menu: deferred idle notebook open
    pendingItemMenuPoint: null, // menu: ItemMenu first-positive-X point
    pendingOverviewMenuPoint: null, // menu: GMenuFrame first-positive-X point
    admittedItemMenuRender: null, // menu: synchronous ItemMenu commit capability
    pendingCharSelPoint: null, // menu: CharSel first-positive-X point
    admittedCharSelRender: null, // menu: synchronous CharSel commit capability
    menuRepaintWanted: null, // menu: latest revision or return-to-room reservation
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, // menu: successful paint identity
  };
}

/**
 * Input ownership seams: cursor, action queue, gesture boundary, touch guards.
 * @returns {Rop1InputState}
 */
export function createRop1InputState() {
  return {
    nativeCursorOwner: null, // input: room/session/request cursor owner
    pendingActions: [], // input: serialized paint-gated UI thunks
    pack1HostBoundary: null, // input: installHostGestureBoundary handle
    backGestureInstalled: false, // input: phone BACK -> CLR sentinel installed
    backGestureScreen: null, // input: screen captured by the BACK sentinel
    marginTouchClampInstalled: false, // input: document margin clamp installed
    rop2MarginTapHandler: null, // input: RoP2 bezel-clamp tap seam
    ghostTouchRecord: null, // input: last handled touch { x, y, t }
    ghostClickFilterInstalled: false, // input: compatibility-click filter installed
  };
}

/**
 * Chrome/status surface: notices, frame-error recovery, panel signature.
 * @returns {Rop1ChromeState}
 */
export function createRop1ChromeState() {
  return {
    orientationLockHeld: false, // chrome: proven screen-orientation lock
    noticeSeq: 0, // chrome: #status notice generation
    notebookNoticeSeq: -1, // chrome: last notebook notice generation
    frameErrorRetryMode: 'reload', // chrome: 'reload' | 'resave' | 'resave-quit' | 'dismiss'
    frameErrorOwner: null, // chrome: { session, token } for resave failures
    lastPanelSig: null, // chrome: last synced panel signature
    appHidden: false, // chrome: app visibility (MainFrame_HideNotify)
  };
}

/**
 * Lazy read-only inspector renderer/loader.
 * @returns {Rop1InspectorState}
 */
export function createRop1InspectorState() {
  return {
    renderInspectorImpl: null, // inspector: lazily imported renderer
    inspectorLoadPromise: null, // inspector: in-flight import promise
  };
}

/**
 * Audio mirrors kept beside the bounded audio owner.
 * @returns {Rop1AudioState}
 */
export function createRop1AudioState() {
  return {
    muted: false, // audio: user mute override mirror
    playingBgmKey: null, // audio: owner BGM key mirror
    bgmPlayOk: true, // audio: owner BGM success mirror
    pendingScriptBgm: null, // audio: script _bgmIdx stashed until mapEnter
  };
}

/**
 * Explicit Pack-1 PatchPolicy override slot (null -> session/active policy).
 * @param {any} [policy]
 * @returns {Rop1PolicyState}
 */
export function createRop1PolicyState(policy = null) {
  return { value: policy };
}
