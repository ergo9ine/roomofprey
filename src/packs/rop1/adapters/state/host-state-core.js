// @ts-check
/**
 * Core Pack-1 host state buckets (dom/assets/screen/session/choice/terminal/acquire/options/secondary).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { createChoicePaintTracker } from '../../domain/native-choice-state.js';
import { initOverviewPresentation } from '../../presentation/render/native-menu-overview.js';
import { GAME_TICK_MS } from './constants.js';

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
 * Boot-captured DOM handles. Missing entries stay null so headless harnesses
 * can construct the host without a document.
 * @param {any} [dom]
 * @returns {Rop1DomState}
 */
export function createRop1DomState(dom = null) {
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
export function createRop1AssetsState() {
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
export function createRop1ScreenState() {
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
export function createRop1SessionState(policy = null) {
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
export function createRop1ChoiceState(createTracker = createChoicePaintTracker) {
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
export function createRop1TerminalState() {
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
export function createRop1AcquireState() {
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
export function createRop1OptionsState() {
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
export function createRop1SecondaryState(initOverview = initOverviewPresentation) {
  return {
    secondary: null, // secondary: { kind, owner, phase, returnTo, leaf, detail }
    secondaryLayer: null, // secondary: #secondary-menu-layer handle
    secondaryMount: null, // secondary: live positioned mount
    secondaryMountSig: null, // secondary: mount signature
    overviewPresentation: initOverview(), // secondary: retained tab 1/2 snapshot
  };
}
