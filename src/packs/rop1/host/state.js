// @ts-check
/**
 * Pack-1 (`검은방`) host state, policy seams, and top-level helpers.
 *
 * Wave 4 Stage 4A lifts the 148 module-level `let` containers of
 * `src/app.js` into explicit, named owners so the Option-A host cutover can
 * replace the singleton app closure lane by lane. Every field keeps its
 * original app.js name; the domain only says who owns it.
 *
 * Domain map (former app.js top-level `let`s):
 * - `dom`      — boot-captured DOM handles (originally module-level `const`s).
 * - `assets`   — manifest/sprites/maps/catalogs/font/linked text, preflight.
 * - `screen`   — screen machine, splash, title frame, counters, geometry.
 * - `session`  — live VM session, gate request, halt, snapshot, profile.
 * - `choice`   — native blocking-choice owner, layer, paint receipts.
 * - `terminal` — GO/credits/ranking/exit presentation owners and receipts.
 * - `acquire`  — menu-owned acquisition queue, layer, mount generation.
 * - `options`  — persisted option mirrors (BGM/SFX/speed/text reveal).
 * - `secondary`— notebook secondary menu owner, layer, overview presentation.
 * - `quicksave`— quick save and quit save generations, state, pending owners.
 * - `title`    — native title menu, checkpoints, previews, paint state.
 * - `timers`   — gas timer, playtime, menu cadence, splash/play clock anchors.
 * - `minigame` — live minigame mount, loader owner, countdown strip assets.
 * - `menu`     — native notebook menu layer, inventory arming, queued points.
 * - `input`    — cursor owner, serialized actions, gesture/touch seams.
 * - `chrome`   — notices, frame-error surface, panel signature, app visibility.
 * - `inspector`— lazy read-only inspector renderer/loader.
 * - `audio`    — mute mirror, retained BGM key/state, pending script BGM.
 * - `policy`   — explicit Pack-1 PatchPolicy override (`value`).
 *
 * The lane installers consume `createRop1HostContextBase(options)`, which
 * binds `c.state`, `c.dom`, `c.ports`, `c.runtime`, `c.renderer`, `c.gate`,
 * `c.cleanups`, and the shared `c.addCleanup(fn)` seam. Pure constants and
 * stateless helpers below keep the exact app.js signatures/behaviour.
 */

import { createChoicePaintTracker } from '../../../game/native-choice-host.js';
import { MINIMAP_CANCEL_RECT, isMinimapCancelPoint } from '../../../game/minimap.js';
import { ENDING_MAX_ID } from '../../../game/profile.js';
import { GAME_TICK_MS, createGate } from '../../../render/scene.js';
import { initOverviewPresentation } from '../../../render/native-menu-overview.js';
import {
  FRAME_STAGE_PADDING_PX,
  frameErrorText,
  frameSizeForViewport,
  isInspectMode,
} from '../../../ui/frame-shell.js';
import { getActivePatchPolicy } from '../core/patches/policy.js';

export {
  ENDING_MAX_ID,
  FRAME_STAGE_PADDING_PX,
  GAME_TICK_MS,
  MINIMAP_CANCEL_RECT,
  frameErrorText,
  frameSizeForViewport,
  isInspectMode,
  isMinimapCancelPoint,
};

/** Canonical Pack-1 behavioral patch ids (`ROP1-Bxx`). */
const ROP1_B_PATCH_RE = /^ROP1-B\d+$/;

/** Telemetry channel/path banks for state patches (mirrors src/game/vm.js). */
const PATCH_STATE_CHANNELS = Object.freeze(['state']);
const PATCH_STATE_PATHS = Object.freeze(['state']);
const PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
const PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

/** Bounded same-plan quicksave retry cadence (`src/app.js`). */
export const QUICKSAVE_RETRY_MS = 120;

/**
 * Pack-1 left-softkey zone on the 240x400 logical framebuffer
 * (MainFrame_checkPointSoftKey1 0x4dbcc, tightened per Approved ROP1-B145).
 */
export const LEFT_SOFTKEY_ZONE = Object.freeze({ x0: 0, x1: 39, y0: 383, y1: 397 });

/** Compatibility-click swallow window after a handled touch gesture. */
export const GHOST_CLICK_WINDOW_MS = 500;
/** Compatibility-click maximum distance from the recorded touch point. */
export const GHOST_CLICK_SLOP_PX = 24;

/** Browser focus-ring modality values (`data-focus-modality`). */
export const FOCUS_MODALITY_TAB = 'tab';
export const FOCUS_MODALITY_GAME = 'game';
export const FOCUS_MODALITY_POINTER = 'pointer';

/** Native shared effect-handle count (preloaded SFX ids 0..10). */
export const NATIVE_EFFECT_HANDLES = 11;
/** Bounded parallel menu-image loader width. */
export const MENU_IMAGE_LOAD_CONCURRENCY = 8;
/** Pack-1 effect playback honors the saved SM_SetPlayEff option. */
export const SFX_GATED_BY_SFX_OPTION = true;
/** Native word-reveal delimiters (HF_GetNextWord 0x47178). */
export const WORD_REVEAL_DELIMITERS = Object.freeze([' ', '!', ',', '.', '?', '\n']);
/** Keyword-acquisition heading (RTGM / native catalog heading). */
export const KEYWORD_HEADING = '키워드 입수';

/**
 * @typedef {object} Rop1DomState
 * @property {any} canvas
 * @property {any} status
 * @property {any} live
 * @property {any} panels
 * @property {any} frameWrap
 * @property {any} frameError
 * @property {any} inspector
 * @property {any} panelChoice
 * @property {any} panelPopup
 * @property {any} panelNotice
 * @property {any} panelMinigame
 * @property {any} panelProfile
 * @property {any} panelInventory
 * @property {any} panelMinimap
 * @property {any} panelChars
 * @property {any} panelTransfer
 * @property {any} panelKeywords
 * @property {any} panelSaves
 */

/**
 * @typedef {object} Rop1AssetsState
 * @property {any} manifest
 * @property {any} sprites
 * @property {any} maps
 * @property {any} mapsJsonRaw
 * @property {any} spritesJsonRaw
 * @property {any} catalogs
 * @property {any} catalogNames
 * @property {any} bitmapFont
 * @property {any} iconAdvances
 * @property {any} iconItems
 * @property {any} imageDimensions
 * @property {any} fingerprint
 * @property {any} linkedText
 * @property {any} lastPreflightFailure
 */

/**
 * @typedef {object} Rop1ScreenState
 * @property {any} screen
 * @property {any} titleFrame
 * @property {any} titleBlinkTick
 * @property {any} splash
 * @property {any} splashArt
 * @property {any} splashTitleReady
 * @property {any} splashShownThisBoot
 * @property {any} gameFrame
 * @property {any} flashlightPhase
 * @property {any} lastDialogueKey
 * @property {any} revealShown
 * @property {any} pageIndex
 * @property {any} pagesCache
 * @property {any} lastGeometry
 * @property {any} nativeFrameLoad
 * @property {any} nativeMinimapFloor
 * @property {any} nativeFramePrepareAtStart
 * @property {any} lastPlacedMapId
 */

/**
 * @typedef {object} Rop1SessionState
 * @property {any} request
 * @property {any} session
 * @property {any} retainedNativeUseData
 * @property {any} halt
 * @property {any} lastSnap
 * @property {any} lastMapId
 * @property {any} paused
 * @property {any} sessionPopupSeq
 * @property {any} profile
 * @property {any} characterData
 */

/**
 * @typedef {object} Rop1ChoiceState
 * @property {any} choiceOwner
 * @property {any} choicePaintTracker
 * @property {any} nativeChoiceLayer
 * @property {any} choiceLayerKey
 */

/**
 * @typedef {object} Rop1TerminalState
 * @property {any} terminalGo
 * @property {any} terminalCredits
 * @property {any} terminalOccurrence
 * @property {any} terminalSessionToken
 * @property {any} terminalSessionRef
 * @property {any} terminalInternalCompleting
 * @property {any} lastTerminalReceipts
 * @property {any} rankingOverlay
 * @property {any} nativeRankReadPending
 * @property {any} exitOverlay
 */

/**
 * @typedef {object} Rop1AcquireState
 * @property {any} menuAcquireQueue
 * @property {any} acquireLayer
 * @property {any} menuAcquireGen
 * @property {any} acquireMount
 * @property {any} acquireMountSig
 */

/**
 * @typedef {object} Rop1OptionsState
 * @property {any} bgmEnabled
 * @property {any} sfxEnabled
 * @property {any} gameTickMs
 * @property {any} textRevealMode
 */

/**
 * @typedef {object} Rop1SecondaryState
 * @property {any} secondary
 * @property {any} secondaryLayer
 * @property {any} secondaryMount
 * @property {any} secondaryMountSig
 * @property {any} overviewPresentation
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
 * Boot-captured DOM handles. Missing entries stay null so headless harnesses
 * can construct the host without a document.
 * @param {any} [dom]
 * @returns {Rop1DomState}
 */
function createRop1DomState(dom = null) {
  const source = dom && typeof dom === 'object' ? dom : {};
  return {
    canvas: source.canvas ?? null,
    status: source.status ?? null,
    live: source.live ?? null,
    panels: source.panels ?? null,
    frameWrap: source.frameWrap ?? null,
    frameError: source.frameError ?? null,
    inspector: source.inspector ?? null,
    panelChoice: source.panelChoice ?? null,
    panelPopup: source.panelPopup ?? null,
    panelNotice: source.panelNotice ?? null,
    panelMinigame: source.panelMinigame ?? null,
    panelProfile: source.panelProfile ?? null,
    panelInventory: source.panelInventory ?? null,
    panelMinimap: source.panelMinimap ?? null,
    panelChars: source.panelChars ?? null,
    panelTransfer: source.panelTransfer ?? null,
    panelKeywords: source.panelKeywords ?? null,
    panelSaves: source.panelSaves ?? null,
  };
}

/**
 * Loaded Pack-1 asset banks and preflight diagnostics.
 * @returns {Rop1AssetsState}
 */
function createRop1AssetsState() {
  return {
    manifest: null, // assets: manifest.json records / child groups
    sprites: null, // assets: sprites.json definitions
    maps: null, // assets: maps.json room table
    mapsJsonRaw: null, // assets: raw maps.json payload (preview/checkpoint)
    spritesJsonRaw: null, // assets: raw sprites.json payload
    catalogs: null, // assets: catalogs.json (items/chars/keywords/endings)
    catalogNames: new Set(), // assets: manifest record names for catalog lookup
    bitmapFont: null, // assets: decoded bitmap font
    iconAdvances: null, // assets: exact c/RPT1 child advances
    iconItems: null, // assets: icon item table
    imageDimensions: null, // assets: image size preflight table
    fingerprint: null, // assets: asset-bundle fingerprint
    linkedText: null, // assets: original linked-text banks
    lastPreflightFailure: null, // assets: deduplicated art-failure diagnostic
  };
}

/**
 * Screen machine, splash/title frame state, and room frame counters.
 * @returns {Rop1ScreenState}
 */
function createRop1ScreenState() {
  return {
    screen: 'loading', // screen: 'loading' | 'title' | 'game'
    titleFrame: 0, // screen: title presentation frame counter
    titleBlinkTick: 0, // screen: ROP1-B242 prompt blink tick
    splash: null, // screen: startup splash owner
    splashArt: null, // screen: { ea, mobile, items } decoded originals
    splashTitleReady: false, // screen: title preflight resolved
    splashShownThisBoot: false, // screen: once-per-boot splash guard
    gameFrame: 0, // screen: native MainFrame counter (1002-frame wrap)
    flashlightPhase: 0, // screen: ROP1-B234 0..3 flashlight phase
    lastDialogueKey: null, // screen: last painted dialogue identity
    revealShown: 0, // screen: typewriter revealed item count
    pageIndex: 0, // screen: dialogue page index
    pagesCache: { key: null, pages: [] }, // screen: laid-out page memo
    lastGeometry: null, // screen: last viewport geometry
    nativeFrameLoad: null, // screen: synchronous-load barrier promise
    nativeMinimapFloor: 0, // screen: loadMiniMap 0x5bd34 floor byte
    nativeFramePrepareAtStart: null, // screen: in-flight clip prep at callback start
    lastPlacedMapId: null, // screen: placed-sprite bank owning map id
  };
}

/**
 * Live VM session identity, gate request, snapshots, and profile caches.
 * @param {any} [policy] resolved Pack-1 PatchPolicy (null keeps the legacy
 *   reset-tuple cold marker for detached harnesses without a policy)
 * @returns {Rop1SessionState}
 */
function createRop1SessionState(policy = null) {
  // Cold process _useData: the native .bss {0,0,0} under strict-original
  // (ROP1-B129 off), the approved reset tuple {-1,-1,-1} when the
  // correction is on. A warm return to title overwrites this with the
  // live runtime tuple (including an explicit {-1,-1,-1}).
  const b129Enabled = policy && typeof policy.isEnabled === 'function'
    ? policy.isEnabled('ROP1-B129') === true
    : null;
  return {
    request: 0, // session: gate request token (0 is never current)
    session: null, // session: live GameSession
    retainedNativeUseData: b129Enabled === false ? [0, 0, 0] : [-1, -1, -1], // session: retained process _useData
    halt: null, // session: sticky halt/error boundary
    lastSnap: null, // session: last valid VM snapshot
    lastMapId: null, // session: last painted room id
    paused: false, // session: host pause flag
    sessionPopupSeq: 0, // session: acquisition dismissal generation
    profile: null, // session: stored profile envelope cache
    characterData: null, // session: catalog-backed character name/profile map
  };
}

/**
 * Native blocking-choice owner, layer, and exactly-once paint receipts.
 * @param {() => any} [createTracker]
 * @returns {Rop1ChoiceState}
 */
function createRop1ChoiceState(createTracker = createChoicePaintTracker) {
  return {
    choiceOwner: null, // choice: { session, id, controller, mount }
    choicePaintTracker: createTracker(), // choice: phase/selection receipt gate
    nativeChoiceLayer: null, // choice: #native-choice-layer handle
    choiceLayerKey: null, // choice: painted layer identity
  };
}

/**
 * GO/credits/ranking/exit terminal owners and paint evidence.
 * @returns {Rop1TerminalState}
 */
function createRop1TerminalState() {
  return {
    terminalGo: null, // terminal: gameover presentation owner
    terminalCredits: null, // terminal: credits presentation owner
    terminalOccurrence: 0, // terminal: occurrence generation
    terminalSessionToken: 0, // terminal: session identity token
    terminalSessionRef: null, // terminal: session object stamped on the token
    terminalInternalCompleting: false, // terminal: typed completion drain
    lastTerminalReceipts: [], // terminal: actual successful paint receipts
    rankingOverlay: null, // terminal: network ranking overlay owner
    nativeRankReadPending: true, // terminal: NetMenu _isMustRankRead
    exitOverlay: null, // terminal: exit adapter overlay owner
  };
}

/**
 * Menu-owned acquisition queue, layer, mount, and generation.
 * @returns {Rop1AcquireState}
 */
function createRop1AcquireState() {
  return {
    menuAcquireQueue: [], // acquire: [{ itemId }] awaiting OK
    acquireLayer: null, // acquire: #acquire-layer handle
    menuAcquireGen: 0, // acquire: queue identity generation
    acquireMount: null, // acquire: live OK control handle
    acquireMountSig: null, // acquire: mounted control signature
  };
}

/**
 * Persisted option mirrors used by the host loops.
 * @returns {Rop1OptionsState}
 */
function createRop1OptionsState() {
  return {
    bgmEnabled: true, // options: BGM option row (0=ON)
    sfxEnabled: true, // options: SFX option row (0=ON)
    gameTickMs: GAME_TICK_MS, // options: speed-derived tick period
    textRevealMode: 'basic', // options: 'basic' | 'word'
  };
}

/**
 * Notebook secondary menu owner, layer, and retained overview presentation.
 * @param {() => any} [initOverview]
 * @returns {Rop1SecondaryState}
 */
function createRop1SecondaryState(initOverview = initOverviewPresentation) {
  return {
    secondary: null, // secondary: { kind, owner, phase, returnTo, leaf, detail }
    secondaryLayer: null, // secondary: #secondary-menu-layer handle
    secondaryMount: null, // secondary: live positioned mount
    secondaryMountSig: null, // secondary: mount signature
    overviewPresentation: initOverview(), // secondary: retained tab 1/2 snapshot
  };
}

/**
 * Quick-save and quit-save ownership/generations.
 * @returns {Rop1QuicksaveState}
 */
function createRop1QuicksaveState() {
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
function createRop1TitleState() {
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
function createRop1TimersState() {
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
function createRop1MinigameState() {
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
function createRop1MenuState() {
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
function createRop1InputState() {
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
function createRop1ChromeState() {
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
function createRop1InspectorState() {
  return {
    renderInspectorImpl: null, // inspector: lazily imported renderer
    inspectorLoadPromise: null, // inspector: in-flight import promise
  };
}

/**
 * Audio mirrors kept beside the bounded audio owner.
 * @returns {Rop1AudioState}
 */
function createRop1AudioState() {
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
function createRop1PolicyState(policy = null) {
  return { value: policy };
}

/**
 * Create the explicit Pack-1 host state containers shared by every
 * `installRop1*Lane(c)` module. All 148 former app.js module-level `let`s
 * live in exactly one named domain here.
 *
 * Accepts an options bag `{ dom, patchPolicy, policy, createChoicePaintTracker,
 * initOverviewPresentation }`; a bare PatchPolicy object is also accepted for
 * parity with the older host factories.
 * @param {any} [options]
 * @returns {any}
 */
export function createRop1HostState(options = {}) {
  const barePolicy = options && typeof options.isEnabled === 'function'
    && typeof options.patchFired === 'function';
  const opts = barePolicy ? { patchPolicy: options } : (options && typeof options === 'object' ? options : {});
  const createTracker = typeof opts.createChoicePaintTracker === 'function'
    ? opts.createChoicePaintTracker
    : createChoicePaintTracker;
  const initOverview = typeof opts.initOverviewPresentation === 'function'
    ? opts.initOverviewPresentation
    : initOverviewPresentation;
  const dom = createRop1DomState(opts.dom);
  const policy = opts.patchPolicy ?? opts.policy ?? null;
  return {
    dom,
    assets: createRop1AssetsState(),
    screen: createRop1ScreenState(),
    session: createRop1SessionState(policy),
    choice: createRop1ChoiceState(createTracker),
    terminal: createRop1TerminalState(),
    acquire: createRop1AcquireState(),
    options: createRop1OptionsState(),
    secondary: createRop1SecondaryState(initOverview),
    quicksave: createRop1QuicksaveState(),
    title: createRop1TitleState(),
    timers: createRop1TimersState(),
    minigame: createRop1MinigameState(),
    menu: createRop1MenuState(),
    input: createRop1InputState(),
    chrome: createRop1ChromeState(),
    inspector: createRop1InspectorState(),
    audio: createRop1AudioState(),
    policy: createRop1PolicyState(policy),
  };
}

/**
 * Resolve the Pack-1 PatchPolicy in host order: explicit state override, then
 * the live session's effective policy, then the process-wide active policy.
 * @param {any} c
 * @returns {any}
 */
export function rop1PolicyOf(c) {
  const explicit = c?.state?.policy?.value;
  if (explicit) return explicit;
  const sessionPolicy = c?.state?.session?.session?.effectivePatchPolicy?.();
  if (sessionPolicy) return sessionPolicy;
  return getActivePatchPolicy();
}

/**
 * True when canonical Pack-1 patch `id` is enabled under the host policy.
 * Non-canonical ids (including compound strings) are rejected here so host
 * seams only ever gate the exact `/^ROP1-B\d+$/` contract.
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
export function rop1PatchEnabled(c, id) {
  if (typeof id !== 'string' || !ROP1_B_PATCH_RE.test(id)) return false;
  try {
    return rop1PolicyOf(c)?.isEnabled?.(id) === true;
  } catch {
    /* expected: a detached harness policy may reject an unapproved id */
    return false;
  }
}

/**
 * Emit structured `patchFired` telemetry for an enabled canonical Pack-1
 * patch. Emits only when enabled and never under `strict-original`; the
 * `visual` flag selects the state vs visual channel/path bank exactly like
 * `GameSession.firePatch(id, site, detail, visual)`.
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function rop1FirePatch(c, id, site, detail = null, visual = false) {
  if (typeof id !== 'string' || !ROP1_B_PATCH_RE.test(id)) return false;
  const policy = rop1PolicyOf(c);
  if (!policy || policy.mode === 'strict-original') return false;
  if (policy.isEnabled?.(id) !== true) return false;
  policy.patchFired?.({
    id,
    site: typeof site === 'string' ? site : '',
    detail,
    channels: visual ? PATCH_VISUAL_CHANNELS : PATCH_STATE_CHANNELS,
    paths: visual ? PATCH_VISUAL_PATHS : PATCH_STATE_PATHS,
  });
  return true;
}

/**
 * Bounded same-plan quicksave retry gate (pure, testable).
 * @param {number} nowMs
 * @param {number} lastRetryMs
 * @returns {boolean}
 */
export function quickSaveRetryDue(nowMs, lastRetryMs) {
  const now = Number(nowMs);
  const last = Number(lastRetryMs);
  if (!Number.isFinite(now)) return false;
  if (!Number.isFinite(last)) return true;
  return now - last >= QUICKSAVE_RETRY_MS;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isLeftSoftkeyPoint(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= LEFT_SOFTKEY_ZONE.x0 && x <= LEFT_SOFTKEY_ZONE.x1
    && y >= LEFT_SOFTKEY_ZONE.y0 && y <= LEFT_SOFTKEY_ZONE.y1;
}

/**
 * Wrapper margin clamp (MainActivity$GameSurface.onTouchEvent): every surface
 * touch outside the canvas is clamped into 0..239 / 0..399. Returns the
 * integer clamped point, or null when unprojectable. Pure.
 * @param {number} x
 * @param {number} y
 * @returns {{ x: number, y: number } | null}
 */
export function clampTouchToFrame(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.min(239, Math.max(0, Math.floor(x))),
    y: Math.min(399, Math.max(0, Math.floor(y))),
  };
}

/**
 * Native input has no mouse-button analogue: only primary (button 0) presses
 * are admitted. Pure.
 * @param {any} event
 * @returns {boolean}
 */
export function isPrimaryPointerButton(event) {
  return !!event && event.button === 0;
}

/**
 * @typedef {object} Rop1HostContext
 * @property {any} state
 * @property {Rop1DomState | any} dom
 * @property {any} ports
 * @property {any} runtime
 * @property {any} renderer
 * @property {any} gate
 * @property {Array<() => void>} cleanups
 * @property {(fn: () => void) => (() => void) | null} addCleanup
 * @property {Record<string, (...args: any[]) => any>} api
 */

/**
 * Create the shared host context `c` consumed by every
 * `installRop1*Lane(c)` installer. The factory never touches the document:
 * host modules pass their boot-captured `dom` handles (or a prebuilt `state`).
 * @param {any} [options]
 * @returns {Rop1HostContext}
 */
export function createRop1HostContextBase(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const state = opts.state ?? createRop1HostState(opts);
  const cleanups = [];
  return {
    state,
    dom: state.dom ?? opts.dom ?? {},
    ports: opts.ports ?? {},
    runtime: opts.runtime ?? {},
    renderer: opts.renderer ?? null,
    gate: opts.gate ?? createGate(),
    cleanups,
    /**
     * @param {() => void} fn
     * @returns {(() => void) | null}
     */
    addCleanup(fn) {
      if (typeof fn !== 'function') return null;
      cleanups.push(fn);
      return fn;
    },
    api: Object.create(null),
  };
}

/**
 * Bind a lane's methods onto `c.api` so installers can expose seams without
 * another shared singleton. Non-function entries are ignored.
 * @param {any} c
 * @param {Record<string, any>} methods
 * @returns {Record<string, (...args: any[]) => any> | null}
 */
export function registerRop1LaneApi(c, methods) {
  if (!c || typeof c !== 'object') return null;
  if (!methods || typeof methods !== 'object') return c.api ?? null;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  for (const [name, method] of Object.entries(methods)) {
    if (name.length > 0 && typeof method === 'function') c.api[name] = method;
  }
  return c.api;
}

/* ------------------------------------------------------------------ *
 * Host clock / rAF dependency-injection seams
 * ------------------------------------------------------------------ */

/**
 * Host wall-clock sample. Honors an injected `c.runtime.dateNow` /
 * `c.ports.dateNow` first, then an injected `c.Date` double's `now`, and
 * finally the real wall clock. Pure.
 * @param {any} c
 * @returns {number}
 */
export function rop1WallNow(c) {
  const nowFn = c?.runtime?.dateNow ?? c?.ports?.dateNow;
  if (typeof nowFn === 'function') return nowFn();
  if (typeof c?.Date?.now === 'function') return c.Date.now();
  return Date.now();
}

/**
 * Host performance-clock sample. Honors an injected `c.runtime.perfNow` /
 * `c.ports.perfNow`, then an injected `c.performance.now`, then the global
 * `performance.now`, and finally falls back to `rop1WallNow(c)`. Pure.
 * @param {any} c
 * @returns {number}
 */
export function rop1PerfNow(c) {
  const perfFn = c?.runtime?.perfNow ?? c?.ports?.perfNow;
  if (typeof perfFn === 'function') return perfFn();
  if (typeof c?.performance?.now === 'function') return c.performance.now();
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  return rop1WallNow(c);
}

/**
 * Host animation-frame request seam. Honors an injected
 * `c.runtime.requestAnimationFrame` / `c.ports.requestAnimationFrame`, then a
 * host-level/`c.win`/global `requestAnimationFrame`. Returns the scheduler
 * receipt, or `null` when the host has no frame clock. Pure.
 * @param {any} c
 * @param {(...args: any[]) => any} callback
 * @returns {any}
 */
export function rop1RequestFrame(c, callback) {
  const raf = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame
    ?? c?.requestAnimationFrame ?? c?.win?.requestAnimationFrame
    ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
  if (typeof raf === 'function') return raf(callback);
  return null;
}
