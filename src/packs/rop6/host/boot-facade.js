// Pack 6 play-loop facade: assembles the public loop object (state getters,
// player verbs, field/menu/save lanes and the scene surface) onto `rt`.

import { roP6FieldLiveObject } from '../render/field.js';

function rop6FacadeCore(rt, facade) {
  Object.defineProperties(facade, {
    status: { enumerable: true, get: () => rt.status },
    block: { enumerable: true, get: () => rt.block },
    frame: { enumerable: true, get: () => rt.frame },
    refusal: { enumerable: true, get: () => rt.refusal },
    published: { enumerable: true, get: () => rt.published },
    lastSave: { enumerable: true, get: () => rt.lastSave },
    lastChapterClear: { enumerable: true, get: () => rt.lastChapterClear },
  });
  Object.assign(facade, {
    waits: () => rt.session.waits(),
    // [p6-W] the route surface: the engine's own event stream for this frame —
    // the item-got lane (H8) rides it with a NAME, never silently.
    events: () => rt.lastEvents.map((e) => ({ ...e })),
    crossState: () => ({
      pending: rt.session.ingameArm(), chases: rt.chases, crosses: rt.crosses,
      exitArm: rt.lastExitArm,
      path: [...rt.crossLog],
      defOffset: rt.session.defOffsetState(),
      staleFires: rt.staleFires,
      unattended: rt.unattended,
      pathDropped: rt.crossDropped,
    }),
    lifecycleSave: rt.lifecycleSave, // [p6-RB] PH-14: the block-start save the host runs on hide/pagehide
    startBlock: rt.startBlock,
    tick: rt.tick,
    advanceText: rt.advanceText,
    clearIdlePrint: () => (typeof rt.session.clearIdlePrint === 'function' ? rt.session.clearIdlePrint() : false), // [P6-G21] stale-print hygiene for the host (not a player verb)
    answerChoice: rt.answerChoice,
    releaseChoiceRow: rt.releaseChoiceRow,
    choiceClose: rt.choiceClose,
    lastSelectClose: () => (rt.lastSelectClose ? { ...rt.lastSelectClose } : null),
    closePopup: rt.closePopup,
    resolvePrintPopup: rt.resolvePrintPopup,
    releaseSeamPark: rt.releaseSeamPark,
    setSkip: rt.setSkip,
    changeAutoMode: rt.changeAutoMode,
    openBacklog: rt.openBacklog,
    closeBacklog: rt.closeBacklog,
    setStaffWord: rt.setStaffWord,
    setStaff: rt.setStaff,
    resolveMono: rt.resolveMono,
    patchPolicy: rt.patchPolicy,
  });
}

function rop6FacadeVerdicts(rt, facade) {
  Object.assign(facade, {
    qteTouch: rt.qteTouch,
    talentPress: rt.talentPress,
    talentRetry: rt.talentRetry,
    talentShadow: () => (rt.talentUi ? rt.talentUi.state().state : rt.talentShadow),
    talentView: () => (rt.talentUi ? rt.talentUi.view() : null),
    talentUiOn: () => rt.talentUi !== null,
    talentGhost: () => ({ count: rt.talentGhost.count, first: rt.talentGhost.first ? { ...rt.talentGhost.first } : null, last: rt.talentGhost.last ? { ...rt.talentGhost.last } : null }),
    talentSwipe: (dx, dy) => (rt.talentUi ? rt.talentUi.swipe(dx, dy) : { status: 'ignored', why: 'no-talent-ui' }),
    talentSkip: () => {
      if (!rt.talentUi) return { status: 'ignored', why: 'no-talent-ui' };
      const r = rt.talentUi.skip();
      if (r && r.stopVoice) {
        try { rt.audio?.stopChannel?.(2, 0); } catch { /* expected: best-effort headless optional */ }
      }
      return r;
    },
    talentPauseTextAndVoice: rt.talentPauseTextAndVoice,
    talentPopClose: rt.talentPopClose,
    minigameInput: rt.minigameInput,
    fieldTap: rt.fieldTap,
    fieldScreenTap: rt.fieldScreenTap,
    fieldPan: rt.fieldPan,
    fieldView: () => rt.fieldView,
    fieldSwap: () => rt.lastSwap,
    holdField: () => (rt.fieldHold ? { ...rt.fieldHold } : null),
    swapNeed: () => rt.showFieldNeededMap(),
    fieldLoadState: (map) => rt.fieldLoadState(map),
    fieldLoadFailed: rt.fieldLoadFailed,
    retryFieldLoad: rt.retryFieldLoad,
    preloadFieldBytes: rt.preloadFieldBytes,
    mapFirstScript: rt.mapFirstScript,
    loadFieldBytes: rt.loadFieldBytes,
  });
}

function rop6FacadeMenu(rt, facade) {
  Object.assign(facade, {
    startEpisode: rt.startEpisode,
    epiGoalRow: rt.epiGoalRow,
    epiHubMap: rt.epiHubMap,
    bigGoalIdx: rt.bigGoalIdx,
    getClearGoalState: rt.getClearGoalState,
    getGoalState: rt.getGoalState,
    smallGoalSlots: rt.smallGoalSlots,
    hintSlots: rt.hintSlots,
    getHintStateByGetIdx: rt.getHintStateByGetIdx,
    getHintNewByGetIdx: rt.getHintNewByGetIdx,
    setHintReadByGetIdx: rt.setHintReadByGetIdx,
    epiNum: rt.epiNum,
    openIngameMenu: rt.openIngameMenu,
    closeIngameMenu: rt.closeIngameMenu,
    menuState: () => rt.session.menuState(),
    timerHudDraw: rt.timerHudDraw,
    completeTimerTutorial: rt.completeTimerTutorial,
    timerState: rt.timerState,
    timerLoad: rt.loadTimerCarry,
    invenUse: rt.invenUse,
    invenPass: rt.invenPass,
    invenMerge: rt.invenMerge,
    invenMergePopClose: rt.invenMergePopClose,
    invenClose: rt.invenClose,
    setItemUseFlag: rt.setItemUseFlag,
    useSpecificItem: (idx) => rt.session.useSpecificItem(idx),
    hudInputs: rt.hudInputs,
    itemState: () => rt.session.itemState(),
    audio: rt.audio,
  });
}

function rop6FacadeSave(rt, facade) {
  Object.assign(facade, {
    setSaveLock: rt.setSaveLock,
    saveLockState: () => rt.saveLocked,
    saveManual: rt.saveManual,
    loadManual: rt.loadManual,
    restoreInventory: rt.restoreInventory,
    restoreScriptVars: rt.restoreScriptVars,
    mapTail: rt.mapTail,
    continueSaved: rt.continueSaved,
    loadSavedD: rt.loadSavedD,
    loadCheckpoint: rt.loadCheckpoint,
    restoreCoverSnap: rt.restoreCoverSnap,
    executedBlocks: () => rt.session.executedBlocks(),
    menuCreateArg: rt.menuCreateArg,
    option9: rt.option9,
    summaryPool: rt.summaryPool,
    collectionSw: rt.collectionSw,
    challengeQueue: rt.challengeQueue,
    missionDeps: rt.missionDeps,
    surfaceDeps: rt.surfaceDeps,
    mainmenuFeeds: rt.mainmenuFeeds,
    continueSave: rt.continueSave,
  });
}

function rop6FacadeScene(rt, facade) {
  Object.defineProperties(facade, {
    qteWidgets: {
      enumerable: true,
      get: () => {
        const ps = [...rt.qteWidgetLoads.values()];
        return ps.length
          ? Promise.all(ps).then(() => ({ rush: rt.qteRadiusByKind.rush, release: rt.qteRadiusByKind.release }))
          : Promise.resolve(false);
      },
    },
  });
  Object.assign(facade, {
    qteWidgetsReady: () => Number.isInteger(rt.qteRadiusByKind.rush) && Number.isInteger(rt.qteRadiusByKind.release),
    setCostumeCatalog: rt.setCostumeCatalog,
    talkPortrait: rt.talkPortrait,
    talkPlacement: rt.talkPlacement,
    talkShakeOffset: rt.talkShakeOffset,
    objMotion: rt.objMotion,
    coverView: () => rt.coverLane.view(),
    artState: () => ({ holds: { ...rt.artHolds }, late: { ...rt.artLate }, coverWait: rt.coverArtWait, shownVia: rt.shownVia }),
    liveEventables: rt.liveEventables,
    fieldLiveObject: (o) => roP6FieldLiveObject(o, rt.liveOf),
    talentFinger: rt.talentFinger,
    costumeCatalogForPaint: () => rt.costumeCatalog,
    epiState: (id) => rt.session.getEpiState(id),
    ingameArm: () => rt.session.ingameArm(),
    verdictState: rt.verdictState,
    fieldState: () => rt.session.fieldState(),
    backlogLines: () => rt.session.vmPrintState().backlog,
    defOffsetState: () => rt.session.defOffsetState(),
    loadDefOffset: (offset, locked) => rt.session.loadDefOffset(offset, locked),
    readVar: (bank, idx) => rt.session.readVar(bank, idx),
    writeVar: (bank, idx, v) => rt.session.writeVar(bank, idx, v),
    doSave: rt.doSave,
    autosave: rt.autosave,
    saveOpt: rt.saveOpt,
    readPosition: rt.readPosition,
    sceneView: rt.sceneView,
    state: () => rt.session.state(),
    gameSwitch: () => rt.session.gameSwitch,
    net: rt.net,
    netPopup: () => (rt.net.sd.popup ? { ...rt.net.sd.popup } : null),
    netPopupChoice: (option) => rt.net.popupChoice(option),
    netLogin: () => rt.net.runLoginChain(),
    screenRateGate: rt.screenRateGate,
    dispose() {
      rt.fieldRecords.clear();
      rt.fieldLoadFailures.clear();
    },
  });
}

export function rop6BuildPlayFacade(rt) {
  const facade = {};
  rop6FacadeCore(rt, facade);
  rop6FacadeVerdicts(rt, facade);
  rop6FacadeMenu(rt, facade);
  rop6FacadeSave(rt, facade);
  rop6FacadeScene(rt, facade);
  return rt.rbWrapPlayerVerbs(rt.rop6AttachPlayFacade(facade, {
    sceneFx: rt.sceneFx, session: rt.session, surface: rt.surface, talentUi: rt.talentUi, opts: rt.opts,
    completeTimerTutorial: rt.completeTimerTutorial,
    getTimerTutorial: () => rt.timerTutorial,
    getFieldView: () => rt.fieldView,
    placedPortraits: rt.placedPortraits,
    sceneView: rt.sceneView,
    publishedOf: () => rt.published,
  }), () => { rt.unattended = 0; }); // [p6-RB] PH-01: every player verb ends the unattended chain
}
