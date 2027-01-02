// @ts-check
import {
  BoundedAssetCache, PACK_MEMORY_BUDGETS,
} from '../../../../platform/adapters/resource-scope.js';
import { objectImageName } from '../../domain/scenario.js';
import {
  layoutRoP2Text, drawRoP2Page,
} from '../../presentation/render/text.js';
import { KEY } from '../../application/minigames/index.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { createRoP2SituState } from '../../../../platform/classic/native-hud.js';
import {
  ROP2_TITLE_MOTIONS, changeRoP2TitleMot,
} from '../../presentation/render/title.js';
import { initialAudioState } from '../../application/audio.js';
import {
  createEvtSprResolver, createFocusLineResolver, paintMosaicOverlay, paintRoP2PTone,
} from '../../presentation/render/effects.js';
import { initialDialogueBox, clearDialogueDscLatchImpl, resetDialogueBoxImpl, stepDialogueDscImpl, liveTextOwnerImpl, textWordModeImpl, openTextBoxForImpl, syncDialogueBoxImpl, tickDialogueRevealImpl, completeDialogueRevealImpl, turnDialoguePageImpl, textBoxInitMainFrameImpl, selectCommitKeyImpl, keyRetainedSelectBoxImpl, dialogueRevealStateImpl } from './dialogue-box.js';
import { stepDialogueFacesImpl, paintDialogueCloseUpImpl, paintDialogueFaceImpl, dialogueSpeakerNameImpl, paintDialogueNameBoxImpl, paintTextMarkerImpl, observationBoxImpl, dialogueShowRectImpl, dialogueBoxForPaintImpl, paintDialogueImpl } from './dialogue-paint.js';
import { runToIdleImpl, enterSceneImpl, ensureTitleArtImpl, fireTitleAudioImpl, releaseTitleToMenuImpl, paintTitleImpl, titleTapImpl, titleStatusImpl, drainTitleAudioImpl, paintFirstRoomImpl, drainOpeningImpl, investigateImpl, skipDrainOpeningImpl, driveToMinigameImpl, stepMinigameImpl, autoPlayMinigameImpl, renderMiniGameFrameImpl, resolveMinigameImpl } from './flow.js';
import { paintRoomPlansImpl, roomCullWindowImpl, fgiLiveImpl, fgiShowRectImpl, stepFgiFrameImpl, buildRenderDispatchSnapshotImpl, capturePreRenderDispatchImpl, clearPreRenderDispatchImpl, makeHeldSessionImpl, renderRoomImpl, primeLoadedSceneImpl, roomFgiStateImpl } from './render-room.js';
import { renderRoomInnerImpl, cameraMoveSigImpl, objectMoveSigImpl, effectMoveSigImpl, setMenuOpenGateImpl, mapDrawEffectSigImpl, advanceRoomTickImpl } from './render-tick.js';
import { cursorBankImpl, cursorMaxFrameImpl, cursorDrawnCellImpl, roomObjectShownImpl, fgiOptionOnImpl, textMainFrameImpl, roomCursorLiveImpl, roomCursorShownImpl, syncCursorTypeImpl, setRoomCursorImpl, setRoomCursorGateImpl, roomCursorOkBusyImpl, toggleRoomCursorTypeImpl, setRoomCursorTypeImpl, setRoomCursorItemImpl, takeRoomCursorOkDoneImpl, cursorHandoffRescanImpl, advanceRoomCursorImpl, roomCursorPositionImpl, planRoomCursorImpl, roomCursorVisualImpl } from './room-cursor.js';
import { bankViewImpl, setRoutePicksImpl, pumpRouteImpl } from './route-pump.js';
import { endingLineImpl, routeFinishImpl, routeEnterImpl, routeDispatchImpl, routeDoorImpl, routeEdgeImpl, routeMixImpl, routeDisasmImpl, routeUseImpl, routeCharMenuImpl, routeCharRosterImpl, routeGameMenuCharRosterImpl, routeAdvanceClockImpl, routePlanRunImpl, routeCheckpointSaveImpl, routeCheckpointLoadImpl } from './route.js';
import { createMosaicTempFactory, childrenOfImpl, parseEvtDefinitionImpl, recordDimsImpl, mainFrameWordImpl, canvasImpl, advanceObservedImpl, trackedImageImpl, isScenePaintPendingImpl, hasPaintedSceneImpl, capturePaintScopeImpl, paintScopeIsCurrentImpl, primeFrameArtImpl, syncSceneFromVmImpl, ensureDialogueCloseUpArtImpl, ensureDialogueArtImpl, dialogueArtCachedImpl, noteDialogueArtImpl, dialogueInputBlockedImpl, ensureDialogueFaceArtImpl, clearImpl, loadRecordImageImpl, preloadTimerArtImpl, roomOriginImpl, liveCameraBlockImpl, setRoomCameraImpl } from './scene-art.js';
import { ensureHudArtImpl, ensureSpaceStripArtImpl, noteSpaceFlashImpl, settleSpaceFlashImpl, stepSpaceFlashImpl, noteEventReturnFrameImpl, paintDrawUIImpl, situMapBitImpl, tickGameFrameSituImpl, noteGameFrameSetElementImpl, paintGameSituationImpl, paintActorBadgeImpl, paintRoundedBackingImpl, paintSoftkeyBandImpl, paintTextFrameChromeImpl, softkeyBandImpl } from './situ-hud.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

// ---- notebook / item menu model (RoP2 content) ----
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function notebookModelImpl(S) {
  const { content } = S;
  if (!content) return null;
  return {
    itemCount: content.items.length,
    items: content.items.map(/** @type {(it: any) => any} */ ((it) => ({ id: it.id, name: it.name }))),
    keywordCount: content.keywords.length,
    keywords: content.keywords.slice(0, 24).map(/** @type {(k: any) => any} */ ((k) => ({ id: k.id, subject: k.subject, category: k.category }))),
    charCount: content.chars.length,
    chars: content.chars.map(/** @type {(c: any) => any} */ ((c) => ({ id: c.id, name: c.name, job: c.job }))),
    roomTitle: content.roomTitleByMap.get(S.currentRoom.id)?.name ?? null,
  };
}

/** @param {RoP2BootHostState} S @returns {number} */
export function frameArtPendingImpl(S) {
  return S.trackedArtLoads.size;
}

/** @param {RoP2BootHostState} S @returns {any} */
export function titleLastAuditImpl(S) {
  return S.titleAudit;
}

/** @param {RoP2BootHostState} S @returns {any} */
export function situStateImpl(S) {
  return { ...S.situ };
}

/** @param {RoP2BootHostState} S @returns {number} */
export function spaceFlashFramesImpl(S) {
  return S.spaceFrm;
}

/** @param {RoP2BootHostState} S @param {any} [targetCtx] @returns {any} */
export function paintPToneImpl(S, targetCtx = null) {
  const { session, canvas, makeTempCanvas } = S;
  const c = targetCtx || canvas();
  if (!c) return { overlay: 'none', alpha: 0 };
  const lcdW = c.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = c.canvas?.height ?? LOGICAL_HEIGHT;
  const skyGate = session.sky?.phase != null && (session.sky.phase & 0xff) <= 2;
  let ptoneAudit = { overlay: 'none', alpha: 0 };
  if (session.ptone.on !== 0 && !skyGate) {
    ptoneAudit = paintRoP2PTone(c, session.ptone, lcdW, lcdH);
  }
  let mosaicAudit = { overlay: 'none', level: 0 };
  const mosaicLevel = skyGate ? 0 : session.mosaic.level & 0xff;
  if (mosaicLevel !== 0) {
    const exactLcd = typeof c.getImageData === 'function' && typeof c.putImageData === 'function';
    mosaicAudit = typeof document === 'undefined' && !exactLcd
      ? { overlay: 'mosaic-skipped-no-canvas', level: mosaicLevel }
      : paintMosaicOverlay(c, mosaicLevel, lcdW, lcdH, makeTempCanvas, /** @type {(lo: any, hi: any) => any} */ ((lo, hi) => session.rng(lo, hi)));
  }
  return { ptone: ptoneAudit, mosaic: mosaicAudit };
}

/** @param {RoP2BootHostState} S */
export function disposeImpl(S) {
  S.dialogueCloseUpArt.clear();
  S.dialogueCloseUpLoads.clear();
  S.dialogueFaceArt.clear();
  S.dialogueFaceLoads.clear();
  S.parsedEvtDefs.clear();
  S.cursorArt.clear();
  S.containerChildren.clear();
  S.makeTempCanvas.dispose();
}

/**
 * Build the one mutable host-state object every extracted boot impl reads
 * through (`S`). Session-scoped consts (manifest/scenario/caches/session
 * once constructed) and the rebindable closure lets of the original
 * `createRoP2Boot` body live here as fields; the two sticky cursor words
 * pinned by the host tests stay literal `let` bindings behind accessors.
 * @param {any} deps
 * @returns {RoP2BootHostState}
 */
export function createBootState(deps) {
  const { renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content, glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord } = deps;
  let roomCursorLastDir = 0;
  let roomCursorHalfToggle = 0;
  const dialogueFaceArt = new BoundedAssetCache({
    byteBudget: Math.floor(PACK_MEMORY_BUDGETS[2] / 2),
    maxEntries: 16,
    autoReleaseDrawable: false,
    sizeOf: (art) => {
      const imgs = art?.images?.[0];
      if (!Array.isArray(imgs)) return 0;
      let total = 0;
      for (let i = 0; i < imgs.length; i += 1) {
        const im = imgs[i];
        if (im && typeof im.width === 'number' && typeof im.height === 'number') total += im.width * im.height * 4;
      }
      return total;
    },
  });
  const S = {
    renderer, setStatus, onTimerAlarm, policy, manifest, scenario, sprites, fontAudit, content,
    glyphFont, fontRenderable, definitionBytes, imageDimensions, firstScene, room, bgRecord,
    session: null, liveSession: null,
    containerChildren: new Map(),
    parsedEvtDefs: new BoundedAssetCache({ byteBudget: 4 * 1024 * 1024, maxEntries: 128, autoReleaseDrawable: false }),
    evtSprResolver: null, focusLineResolver: null,
    // per-room placed-sprite motion banks (fresh on every map load, native calloc)
    motionStates: new Map(),
    // The room painter's MainFrame counter fallback (see mainFrameWord).
    roomTick: 0,
    // drawnCell of the last ANIMATED plan per placement key
    roomDrawnCells: new Map(),
    currentRoom: room, currentBg: bgRecord, currentSceneId: firstScene.sceneId,
    currentCamFx: null, currentLoaderGen: null,
    // P2HL-1 loader paint gate (see isScenePaintPending).
    paintedSceneId: null,
    trackedArtLoads: new Set(),
    dialogueArtGate: null,
    timerArtPreload: null,
    // the world cursor (see setRoomCursor)
    roomCursor: null, roomCursorOkDone: false, roomCursorGate: () => true, lastSyncArmed: false,
    cursorArt: new BoundedAssetCache({ byteBudget: 2 * 1024 * 1024, maxEntries: 32, autoReleaseDrawable: false }),
    hudArt: null,
    spaceStripArt: null, spaceFrm: 0, roomFrameSerial: 0,
    spaceDrawnFrame: -1, spaceStepOwed: false, spaceReturnFrame: -1,
    situ: createRoP2SituState(),
    situFeed: { block: undefined, effects: null, seen: 0, idle: false },
    fgiState: null,
    preRenderDispatch: null,
    paintedCameraSig: null, paintedObjectSig: null, paintedEffectSig: null, paintedMapEffectSig: null,
    menuOpenGate: null,
    dialogueBox: initialDialogueBox(),
    faceView: { draws: [], cells: new Map(), enters: new Map(), owner: null },
    dialogueCloseUpArt: new BoundedAssetCache({ byteBudget: Math.floor(PACK_MEMORY_BUDGETS[2] / 4), maxEntries: 64, autoReleaseDrawable: false }),
    dialogueCloseUpLoads: new Map(),
    dialogueFaceArt,
    dialogueFaceLoads: new Map(),
    titleArt: null, titleAudit: null,
    titleCtl: {
      tick: 0, // MainFrame counter (MainFrame_Process @0x5bfb0)
      state: changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.intro),
      audio: initialAudioState(),
      shown: false, // +0x58 latch: title-enter fired once per show
      loadWhat: null, // 5 once the exit handoff fires (LoadFrame_setLoadWhat)
      intents: [], // unconsumed audio intents for the host audio executor
    },
    activeMini: null,
    endingById: content ? new Map((content.endings || []).map(/** @type {(row: any) => any} */ ((row) => [row.id, row]))) : null,
    routePicks: [], lastScriptDialogue: null, pumpSkip: false, pumpMetrics: null,
    makeTempCanvas: createMosaicTempFactory(renderer),
  };
  Object.defineProperties(S, {
    roomCursorLastDir: { enumerable: true, get: () => roomCursorLastDir, set: (v) => { roomCursorLastDir = v; } },
    roomCursorHalfToggle: { enumerable: true, get: () => roomCursorHalfToggle, set: (v) => { roomCursorHalfToggle = v; } },
  });
  // Event effect-layer record access (EventMgr_loadEvtSpr 0x3e7b4): parsed
  // s/SPR_EVT_%02d definitions (memoized) + the manifest record-name set back
  // the VM's resolver, so loads fail closed exactly when art is missing.
  S.evtSprResolver = createEvtSprResolver({
    containerNames: new Set(manifest.recordByName.keys()),
    parseDefinition: (name) => parseEvtDefinitionImpl(S, name),
  });
  // The op56 focus-line overlay over the fixed CCTR pair (EventMgr_loadFocusLine
  // @0x3bde8): the memoized definition parser is generic over definitionBytes.
  S.focusLineResolver = createFocusLineResolver({
    containerNames: new Set(manifest.recordByName.keys()),
    parseDefinition: (name) => parseEvtDefinitionImpl(S, name),
  });
  return S;
}

/** @type {Record<string, (host: RoP2BootHostState, ...args: any[]) => any>} */
export const BOOT_HOST_IMPLS = {
  advanceObserved: advanceObservedImpl,
  advanceRoomCursor: advanceRoomCursorImpl,
  advanceRoomTick: advanceRoomTickImpl,
  autoPlayMinigame: autoPlayMinigameImpl,
  bankView: bankViewImpl,
  buildRenderDispatchSnapshot: buildRenderDispatchSnapshotImpl,
  cameraMoveSig: cameraMoveSigImpl,
  canvas: canvasImpl,
  capturePaintScope: capturePaintScopeImpl,
  capturePreRenderDispatch: capturePreRenderDispatchImpl,
  childrenOf: childrenOfImpl,
  clear: clearImpl,
  clearDialogueDscLatch: clearDialogueDscLatchImpl,
  clearPreRenderDispatch: clearPreRenderDispatchImpl,
  completeDialogueReveal: completeDialogueRevealImpl,
  cursorBank: cursorBankImpl,
  cursorDrawnCell: cursorDrawnCellImpl,
  cursorHandoffRescan: cursorHandoffRescanImpl,
  cursorMaxFrame: cursorMaxFrameImpl,
  dialogueArtCached: dialogueArtCachedImpl,
  dialogueBoxForPaint: dialogueBoxForPaintImpl,
  dialogueInputBlocked: dialogueInputBlockedImpl,
  dialogueRevealState: dialogueRevealStateImpl,
  dialogueShowRect: dialogueShowRectImpl,
  dialogueSpeakerName: dialogueSpeakerNameImpl,
  dispose: disposeImpl,
  drainOpening: drainOpeningImpl,
  drainTitleAudio: drainTitleAudioImpl,
  driveToMinigame: driveToMinigameImpl,
  effectMoveSig: effectMoveSigImpl,
  endingLine: endingLineImpl,
  ensureDialogueArt: ensureDialogueArtImpl,
  ensureDialogueCloseUpArt: ensureDialogueCloseUpArtImpl,
  ensureDialogueFaceArt: ensureDialogueFaceArtImpl,
  ensureHudArt: ensureHudArtImpl,
  ensureSpaceStripArt: ensureSpaceStripArtImpl,
  ensureTitleArt: ensureTitleArtImpl,
  enterScene: enterSceneImpl,
  fgiLive: fgiLiveImpl,
  fgiOptionOn: fgiOptionOnImpl,
  fgiShowRect: fgiShowRectImpl,
  fireTitleAudio: fireTitleAudioImpl,
  frameArtPending: frameArtPendingImpl,
  hasPaintedScene: hasPaintedSceneImpl,
  investigate: investigateImpl,
  isScenePaintPending: isScenePaintPendingImpl,
  keyRetainedSelectBox: keyRetainedSelectBoxImpl,
  liveCameraBlock: liveCameraBlockImpl,
  liveTextOwner: liveTextOwnerImpl,
  loadRecordImage: loadRecordImageImpl,
  mainFrameWord: mainFrameWordImpl,
  makeHeldSession: makeHeldSessionImpl,
  mapDrawEffectSig: mapDrawEffectSigImpl,
  noteDialogueArt: noteDialogueArtImpl,
  noteEventReturnFrame: noteEventReturnFrameImpl,
  noteGameFrameSetElement: noteGameFrameSetElementImpl,
  noteSpaceFlash: noteSpaceFlashImpl,
  notebookModel: notebookModelImpl,
  objectMoveSig: objectMoveSigImpl,
  observationBox: observationBoxImpl,
  openTextBoxFor: openTextBoxForImpl,
  paintActorBadge: paintActorBadgeImpl,
  paintDialogue: paintDialogueImpl,
  paintDialogueCloseUp: paintDialogueCloseUpImpl,
  paintDialogueFace: paintDialogueFaceImpl,
  paintDialogueNameBox: paintDialogueNameBoxImpl,
  paintDrawUI: paintDrawUIImpl,
  paintFirstRoom: paintFirstRoomImpl,
  paintGameSituation: paintGameSituationImpl,
  paintPTone: paintPToneImpl,
  paintRoomPlans: paintRoomPlansImpl,
  paintRoundedBacking: paintRoundedBackingImpl,
  paintScopeIsCurrent: paintScopeIsCurrentImpl,
  paintSoftkeyBand: paintSoftkeyBandImpl,
  paintTextFrameChrome: paintTextFrameChromeImpl,
  paintTextMarker: paintTextMarkerImpl,
  paintTitle: paintTitleImpl,
  parseEvtDefinition: parseEvtDefinitionImpl,
  planRoomCursor: planRoomCursorImpl,
  preloadTimerArt: preloadTimerArtImpl,
  primeFrameArt: primeFrameArtImpl,
  primeLoadedScene: primeLoadedSceneImpl,
  pumpRoute: pumpRouteImpl,
  recordDims: recordDimsImpl,
  releaseTitleToMenu: releaseTitleToMenuImpl,
  renderMiniGameFrame: renderMiniGameFrameImpl,
  renderRoom: renderRoomImpl,
  renderRoomInner: renderRoomInnerImpl,
  resetDialogueBox: resetDialogueBoxImpl,
  resolveMinigame: resolveMinigameImpl,
  roomCullWindow: roomCullWindowImpl,
  roomCursorLive: roomCursorLiveImpl,
  roomCursorOkBusy: roomCursorOkBusyImpl,
  roomCursorPosition: roomCursorPositionImpl,
  roomCursorShown: roomCursorShownImpl,
  roomCursorVisual: roomCursorVisualImpl,
  roomFgiState: roomFgiStateImpl,
  roomObjectShown: roomObjectShownImpl,
  roomOrigin: roomOriginImpl,
  routeAdvanceClock: routeAdvanceClockImpl,
  routeCharMenu: routeCharMenuImpl,
  routeCharRoster: routeCharRosterImpl,
  routeCheckpointLoad: routeCheckpointLoadImpl,
  routeCheckpointSave: routeCheckpointSaveImpl,
  routeDisasm: routeDisasmImpl,
  routeDispatch: routeDispatchImpl,
  routeDoor: routeDoorImpl,
  routeEdge: routeEdgeImpl,
  routeEnter: routeEnterImpl,
  routeFinish: routeFinishImpl,
  routeGameMenuCharRoster: routeGameMenuCharRosterImpl,
  routeMix: routeMixImpl,
  routePlanRun: routePlanRunImpl,
  routeUse: routeUseImpl,
  runToIdle: runToIdleImpl,
  selectCommitKey: selectCommitKeyImpl,
  setMenuOpenGate: setMenuOpenGateImpl,
  setRoomCamera: setRoomCameraImpl,
  setRoomCursor: setRoomCursorImpl,
  setRoomCursorGate: setRoomCursorGateImpl,
  setRoomCursorItem: setRoomCursorItemImpl,
  setRoomCursorType: setRoomCursorTypeImpl,
  setRoutePicks: setRoutePicksImpl,
  settleSpaceFlash: settleSpaceFlashImpl,
  situMapBit: situMapBitImpl,
  situState: situStateImpl,
  skipDrainOpening: skipDrainOpeningImpl,
  softkeyBand: softkeyBandImpl,
  spaceFlashFrames: spaceFlashFramesImpl,
  stepDialogueDsc: stepDialogueDscImpl,
  stepDialogueFaces: stepDialogueFacesImpl,
  stepFgiFrame: stepFgiFrameImpl,
  stepMinigame: stepMinigameImpl,
  stepSpaceFlash: stepSpaceFlashImpl,
  syncCursorType: syncCursorTypeImpl,
  syncDialogueBox: syncDialogueBoxImpl,
  syncSceneFromVm: syncSceneFromVmImpl,
  takeRoomCursorOkDone: takeRoomCursorOkDoneImpl,
  textBoxInitMainFrame: textBoxInitMainFrameImpl,
  textMainFrame: textMainFrameImpl,
  textWordMode: textWordModeImpl,
  tickDialogueReveal: tickDialogueRevealImpl,
  tickGameFrameSitu: tickGameFrameSituImpl,
  titleLastAudit: titleLastAuditImpl,
  titleStatus: titleStatusImpl,
  titleTap: titleTapImpl,
  toggleRoomCursorType: toggleRoomCursorTypeImpl,
  trackedImage: trackedImageImpl,
  turnDialoguePage: turnDialoguePageImpl,
};

/** Bind every extracted impl onto the host state as its no-S public/internal
 *  form (`S.<fn>(...args)`), so impl bodies call each other by bare name
 *  through one destructure at entry.
 *  @param {RoP2BootHostState} S */
export function bindBootHost(S) {
  for (const [name, impl] of Object.entries(BOOT_HOST_IMPLS)) {
    S[name] = /** @type {(...args: any[]) => any} */ ((...args) => impl(S, ...args));
  }
}

/** The public boot API object (the createRoP2Boot return surface).
 *  @param {RoP2BootHostState} S @returns {any} */
export function buildBootApi(S) {
  const {
    session, content, scenario, sprites, fontAudit, manifest, imageDimensions, firstScene, room,
    glyphFont, fontRenderable,
    paintTitle, titleTap, titleStatus, titleLastAudit, drainTitleAudio, paintFirstRoom, renderRoom,
    capturePreRenderDispatch, clearPreRenderDispatch, primeLoadedScene, hasPaintedScene,
    frameArtPending, primeFrameArt, advanceRoomTick, setRoomCamera, setRoomCursor, setRoomCursorType,
    toggleRoomCursorType, setRoomCursorItem, roomCursorShown, roomCursorVisual, setRoomCursorGate,
    setMenuOpenGate, roomCursorOkBusy, takeRoomCursorOkDone, cursorHandoffRescan, roomFgiState,
    noteSpaceFlash, settleSpaceFlash, stepSpaceFlash, noteEventReturnFrame, tickGameFrameSitu,
    noteGameFrameSetElement, situState, spaceFlashFrames, paintSoftkeyBand, ensureDialogueArt,
    dialogueArtCached, noteDialogueArt, dialogueInputBlocked, preloadTimerArt, paintDialogue,
    paintPTone, tickDialogueReveal, turnDialoguePage, keyRetainedSelectBox, dialogueRevealState,
    resetDialogueBox, enterScene, drainOpening, skipDrainOpening, investigate, bankView, pumpRoute,
    routeEnter, routeDispatch, routeDoor, routeEdge, routeMix, routeDisasm, routeUse, routeCharMenu,
    routeCharRoster, routeGameMenuCharRoster, routePlanRun, routeCheckpointSave, routeCheckpointLoad,
    setRoutePicks, syncSceneFromVm, endingLine, runToIdle, driveToMinigame, stepMinigame,
    autoPlayMinigame, renderMiniGameFrame, resolveMinigame, notebookModel, dispose,
  } = S;
  function isScenePaintPending() { return S.isScenePaintPending(); }
  function completeDialogueReveal() { return S.completeDialogueReveal(); }
  return {
    ready: true,
    mapId: room.id,
    sceneId: firstScene.sceneId,
    roomName: room.name,
    pack2: { scenario, sprites, font: fontAudit, manifest, imageDimensions },
    objectImageName,
    fontRenderable,
    textFont: (fontRenderable && glyphFont) ? { font: glyphFont, layout: layoutRoP2Text, drawPage: drawRoP2Page } : null,
    paintTitle,
    titleTap,
    titleStatus,
    titleLastAudit,
    drainTitleAudio,
    paintFirstRoom,
    renderRoom,
    capturePreRenderDispatch,
    clearPreRenderDispatch,
    primeLoadedScene,
    isScenePaintPending,
    hasPaintedScene,
    frameArtPending,
    primeFrameArt,
    advanceRoomTick,
    setRoomCamera,
    setRoomCursor,
    setRoomCursorType,
    toggleRoomCursorType,
    setRoomCursorItem,
    roomCursorShown,
    roomCursorVisual,
    setRoomCursorGate,
    setMenuOpenGate,
    roomCursorOkBusy,
    takeRoomCursorOkDone,
    cursorHandoffRescan,
    roomFgiState,
    noteSpaceFlash,
    settleSpaceFlash,
    stepSpaceFlash,
    noteEventReturnFrame,
    tickGameFrameSitu,
    noteGameFrameSetElement,
    situState,
    spaceFlashFrames,
    paintSoftkeyBand,
    ensureDialogueArt,
    dialogueArtCached,
    noteDialogueArt,
    dialogueInputBlocked,
    preloadTimerArt,
    paintDialogue,
    paintPTone,
    tickDialogueReveal,
    completeDialogueReveal,
    turnDialoguePage,
    keyRetainedSelectBox,
    dialogueRevealState,
    resetDialogueBox,
    enterScene,
    session,
    drainOpening,
    skipDrainOpening,
    investigate,
    bankView,
    pumpRoute,
    routeEnter,
    routeDispatch,
    routeDoor,
    routeEdge,
    routeMix,
    routeDisasm,
    routeUse,
    routeCharMenu,
    routeCharRoster,
    routeGameMenuCharRoster,
    routePlanRun,
    routeCheckpointSave,
    routeCheckpointLoad,
    setRoutePicks,
    syncSceneFromVm,
    endingLine,
    runToIdle,
    driveToMinigame,
    stepMinigame,
    autoPlayMinigame,
    renderMiniGameFrame,
    resolveMinigame,
    notebookModel,
    content,
    KEY,
    dispose,
  };
}
