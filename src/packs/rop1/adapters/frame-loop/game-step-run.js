// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — one Process tick: session tick, effects drain, counters and room paint step.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { GameHaltError } from '../../application/vm.js';
import {
  INSPECT,
  hostState,
  laneApi,
  callLane,
  screenBucket,
  sessionBucket,
  timersBucket,
  titleBucket,
  minigameBucket,
  sessionOf,
  pausedOf,
  gameTickMsOf,
  audioOwnerOf,
  nativeMenuIsOpen,
  minimapOf,
  minimapIsOpen,
  frameLoopOf,
} from './shared.js';
import { trackKeyForSnap, advanceMainFrame, resetMainFrame } from './input-gates.js';
import {
  resetPortraits,
  wrapHaltError,
  pauseGameStep,
  createStepState,
  ensureMiniLoaderOwns,
  validatePendingOwners,
  resumeGameClocks,
  openPendingOwners,
  serviceRoomInputs,
  makeChoiceMenuCommit,
} from './game-step-prep.js';

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {void}
 */
export function captureChoiceTick(c, s, snap) {
  const session = s.session;
  const pack1 = session?.gamePack?.id === 1;
  s.dialogueAtTickStart = session.dialogue;
  s.eventAtTickStart = snap.status === 'waiting' ? snap.mapId : null;
  s.dialogueServiceAtTickStart = session.nativeDialogueServiceCount;
  s.choiceOwner = hostState(c)?.choice?.choiceOwner ?? null;
  s.choiceMenuOpen = pack1 && s.choiceOwner ? (s.choiceOwner.pendingMenuOpen ?? null) : null;
  if (s.choiceMenuOpen) s.choiceOwner.pendingMenuOpen = null;
}

/**
 * @param {any} s
 * @param {any} snap
 * @returns {any}
 */
export function closingChoiceState(s, snap) {
  const owner = s.session?.gamePack?.id === 1 && snap.wait === 'select' && snap.select?.confirmed === true
    ? s.choiceOwner : null;
  if (owner?.session !== s.session || owner.id !== snap.select?.id) return null;
  return { owner, state: owner.controller.snapshot() };
}

/**
 * EventMgr_tickMovie 0x37d44..0x37d60 retires op50/51 when phase0 makes
 * isSelectPopup false, before EventMgr_Render's skip paint gate (0x396a8).
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {boolean}
 */
export function runSessionTick(c, s, snap) {
  const session = s.session;
  const closing = closingChoiceState(s, snap);
  try {
    if (closing && closing.state?.id === closing.owner.id && closing.state.phase === 0
      && closing.state.closed === false && closing.state.detached === false) {
      session.finishSelectResume(closing.owner.id);
      // EventMgr_tickMovie 0x37d50..0x37d60 retains the textbox until
      // opcode20's next-frame endEvent (0x395b8).
      if (session.wait === 'yieldTo' && session.yieldTo?.op === 20) {
        session.dialogue = s.dialogueAtTickStart;
      }
      s.choiceResume = { selectId: closing.owner.id, textbox: s.dialogueAtTickStart };
    } else {
      session.tick();
    }
  } catch (error) {
    pauseGameStep(c, error, s.token);
    return false;
  }
  return s.session === s.tickSession && c?.gate?.isCurrent?.(s.token) === true;
}

/**
 * @param {any} c
 * @param {any} s
 * @param {any} snap
 * @returns {boolean}
 */
export function tickRoomSession(c, s, snap) {
  captureChoiceTick(c, s, snap);
  if (!runSessionTick(c, s, snap)) return false;
  const effects = s.session.drainEffects();
  callLane(c, 'processEffects', effects, s.token);
  if (s.session !== s.tickSession || c?.gate?.isCurrent?.(s.token) !== true) return false;
  s.effects = effects;
  return true;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {boolean}
 */
export function drainRoomEffects(c, s) {
  const session = s.session;
  const pack1 = session?.gamePack?.id === 1;
  const snap = session.snapshot();
  s.snap = snap;
  s.nativeDialogueServiced = pack1 && session.nativeDialogueServiceCount !== s.dialogueServiceAtTickStart;
  const loaderBoundaries = pack1
    ? s.effects.filter(/** @param {any} effect */ (effect) => effect?.type === 'frameBoundary' && effect.owner === 'loader') : [];
  s.loaderBoundary = loaderBoundaries.at(-1);
  s.loaderRetired = s.loaderBoundary?.phase === 'retired';
  const loop = frameLoopOf(c);
  if (pack1 && loop?.nativeTimer
    && loaderBoundaries.some(/** @param {any} boundary */ (boundary) => boundary.phase === 'initialized' && [6, 7].includes(boundary.kind))) {
    loop.nativeTimer.period = gameTickMsOf(c); // LoadFrame_Finalize0x4d694
  }
  sessionBucket(c).lastSnap = snap;
  if (snap.error || snap.wait === 'blocked') {
    pauseGameStep(c, snap.error ? wrapHaltError(snap.error) : new Error('세션이 차단되었습니다.'), s.token);
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {{ handled: boolean, result: any }}
 */
export function handleMinigameWait(c, s) {
  const snap = s.snap;
  if (snap.wait !== 'minigame' || hostState(c)?.minigame?.mg) return { handled: false, result: undefined };
  if (s.miniLoaderAtTickStart) {
    const boundary = s.loaderBoundary;
    if (boundary?.phase !== 'initialized' || boundary.kind !== 8
      || boundary.destinationRenderOwner !== 'minigame'
      || boundary.originMapId !== snap.mapId
      || boundary.miniId !== snap.pendingRequest?.id) {
      pauseGameStep(c, new GameHaltError({ message: '미니게임 로더 초기화 영수증이 일치하지 않습니다.' }), s.token);
      return { handled: true, result: undefined };
    }
    // MainFrame_Process advances before LoadFrame_Process installs the mini
    // renderer. Advance that EXISTING outer tick once, before the initial
    // view paint; never inject phase1 or run an extra mini tick.
    advanceMainFrame(c, 'frame-loop:minigame'); // Approved ROP1-B234 (S18-V03): advance with the counter.
    minigameBucket(c).miniLoaderOwner = null;
  }
  // Typed pending minigame: mount the real pack view (room frozen).
  const loading = callLane(c, 'mountMinigame', snap.pendingRequest?.id);
  if (INSPECT) callLane(c, 'buildInspector');
  return { handled: true, result: loading };
}

/**
 * EventMgr_endEvent -> initTemp -> initTextBox resets MainFrame, then
 * EventMgr_Render returns without painting (@0x396ac..0x396cc).
 * @param {any} c
 * @param {any} s
 * @returns {{ handled: boolean, result: any }}
 */
export function retireRoomFrame(c, s) {
  const session = s.session;
  const snap = s.snap;
  const eventRendered = s.loaderBoundary
    ? s.loaderBoundary.phase === 'initialized' && s.loaderBoundary.destinationRenderOwner === 'event'
    : s.eventAtTickStart !== null && s.eventAtTickStart === snap.mapId;
  const retiredEvent = eventRendered && snap.status === 'done' && isRoomIdle(snap);
  if (!retiredEvent && !s.loaderRetired) return { handled: false, result: undefined };
  const loop = frameLoopOf(c);
  if (retiredEvent && session.gamePack?.id === 1 && loop?.nativeTimer) {
    loop.nativeTimer.period = gameTickMsOf(c); // GameFrame_SetElementFunc0x3dbcc
  }
  if (retiredEvent && session.gamePack?.id === 1) audioOwnerOf(c)?.markNativeRoomReturn?.();
  resetMainFrame(c, 'frame-loop:room-return'); // Approved ROP1-B234 (S18-V03): reset with the counter.
  screenBucket(c).lastDialogueKey = null;
  resetPortraits(c);
  callLane(c, 'ensureTrack', trackKeyForSnap(snap), s.token);
  if (INSPECT) callLane(c, 'buildInspector');
  if (session.gamePack?.id === 1 && laneApi(c, 'nativeFrameLoadBarrier')) {
    const nativeLoad = callLane(c, 'nativeFrameLoadBarrier', session, s.token);
    if (nativeLoad) return { handled: true, result: nativeLoad };
  }
  return { handled: true, result: undefined };
}

/**
 * MainFrame_Process increments before the event owner. Only retiring an
 * existing textbox invokes initTextBox (@0x3746c/@0x37be8); the phase0 choice
 * arm only retires the opcode (0x37d50..0x37d60).
 * @param {any} c
 * @param {any} s
 * @returns {void}
 */
export function advanceRoomCounters(c, s) {
  const session = s.session;
  const snap = s.snap;
  const resumedChoice = s.choiceResume !== null
    && s.choiceResume.textbox === s.dialogueAtTickStart
    && s.effects.some(/** @param {any} effect */ (effect) => effect?.type === 'selectResume'
      && effect.selectId === s.choiceResume.selectId);
  const retiredTextbox = s.dialogueAtTickStart != null && session.dialogue !== s.dialogueAtTickStart
    && !resumedChoice;
  // All 31 recovered ROP1 choices continue through opcode 20. Its actual
  // next-tick event replacement calls endEvent -> initTemp -> initTextBox.
  const replacedEvent = session.gamePack?.id === 1
    && s.effects.some(/** @param {any} effect */ (effect) => effect?.type === 'eventReplace' && effect.pending !== true);
  if (replacedEvent) {
    screenBucket(c).pagesCache = { key: null, pages: [] };
    s.replacedEvent = true;
  }
  // MainFrame_Process wraps only after the prior value exceeds 1000.
  const loaderCount = session.gamePack?.id === 1
    ? s.effects.filter(/** @param {any} effect */ (effect) => effect?.type === 'frameBoundary' && effect.owner === 'loader').length : 0;
  if (loaderCount > 0 || retiredTextbox || replacedEvent) {
    resetMainFrame(c, 'frame-loop:room-reset'); // Approved ROP1-B234 (S18-V03): reset with the counter.
  } else {
    advanceMainFrame(c, 'frame-loop:room'); // Approved ROP1-B234 (S18-V03): advance with the counter.
  }
  const dialogueKey = callLane(c, 'dialogueKeyOf', snap);
  if (dialogueKey !== screenBucket(c).lastDialogueKey
    || (snap.dialogue && session.dialogue !== s.dialogueAtTickStart)) {
    screenBucket(c).lastDialogueKey = dialogueKey;
    resetPortraits(c);
  }
  // Portrait steps remain post-paint and only when MainFrame %3==1.
  callLane(c, 'syncPlacedBank', snap);
}

/**
 * S24-03: pack 1 names a room only with the drawn banner text; cutscene maps
 * 100..118 never run Map_drawMapTitle 0x4f65c (opcode 28).
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @param {any} s
 * @returns {void}
 */
export function syncRoomLabels(c, token, snap, s) {
  const session = s.session;
  const screen = screenBucket(c);
  if (snap.mapId !== sessionBucket(c).lastMapId && c?.gate?.isCurrent?.(token) === true) {
    sessionBucket(c).lastMapId = snap.mapId;
    if (!s.nativeDialogueServiced) {
      screen.pageIndex = 0;
      screen.revealShown = 0;
    }
    if (session.gamePack?.id !== 1) {
      const title = callLane(c, 'mapTitleText', snap.mapId);
      callLane(c, 'notify', title
        ? `탐색 중: ${title}. 핫스팟을 터치하거나 방향키로 조사하세요.`
        : '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
    }
  }
  if (session.gamePack?.id !== 1 || c?.gate?.isCurrent?.(token) !== true) return;
  const title = titleBucket(c);
  const isBanner = Number.isInteger(snap.titleCounter) && snap.titleCounter >= 1;
  if (isBanner) {
    const bannerName = callLane(c, 'mapTitleText', snap.mapId, { roomBanner: true });
    // S24-03: opcode 28 re-arming on the same map is a fresh banner.
    const prevBanner = Number.isInteger(title.lastTitleCounter) && title.lastTitleCounter >= 1
      && snap.titleCounter <= title.lastTitleCounter;
    if (bannerName && (title.lastTitleMapId !== snap.mapId || !prevBanner)) {
      callLane(c, 'notify', bannerName);
    }
  }
  title.lastTitleMapId = snap.mapId;
  title.lastTitleCounter = snap.titleCounter;
}

/**
 * isSelectPopup (0x35534) requires type 3 and phase > 0; a confirmed popup
 * still owns its textbox at phases 8..1.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function choiceTextboxActive(c, snap) {
  if (snap.wait !== 'select' || sessionOf(c)?.gamePack?.id !== 1) return false;
  const owner = callLane(c, 'syncChoiceOwner');
  if (!owner) return false;
  const phase = owner.controller.snapshot();
  return owner.session === sessionOf(c)
    && owner.id === snap.select?.id
    && phase?.id === snap.select?.id
    && phase.closed === false && phase.detached === false
    && Number.isInteger(phase.phase) && phase.phase > 0 && phase.phase <= 9;
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {boolean}
 */
export function serviceRoomReveal(c, s) {
  const snap = s.snap;
  if (s.nativeDialogueServiced) return true;
  if ((snap.wait !== 'dialogue' && !choiceTextboxActive(c, snap))
    || c?.gate?.isCurrent?.(s.token) !== true) return true;
  // Native typewriter: basic reveals one printable glyph per game tick
  // (spaces free); word mode reveals one word per tick.
  try {
    // Loader C0 ran in Process, before this frame's EventMgr Render. A
    // textbox already present there receives its first reveal now.
    const revealOwner = s.loaderBoundary?.phase === 'initialized'
      && s.loaderBoundary.dialogueReadyAtRenderStart === true
      ? s.session.dialogue : s.dialogueAtTickStart;
    if (callLane(c, 'tickDialogueReveal', snap, revealOwner)) {
      sessionBucket(c).lastSnap = s.session.snapshot();
      callLane(c, 'syncChrome');
    }
    return true;
  } catch (error) {
    pauseGameStep(c, error, s.token);
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} s
 * @param {(() => void) | null} commitChoiceMenu
 * @returns {any}
 */
export function paintRoomStep(c, s, commitChoiceMenu) {
  const session = s.session;
  const receipt = s.nativeDialogueServiced ? {
    session, request: s.token, service: session.nativeDialoguePaintReceipt,
  } : null;
  if (session.gamePack?.id === 1 && minimapIsOpen(c)) {
    return minimapOf(c)?.repaint?.();
  }
  if (session.gamePack?.id === 1 && laneApi(c, 'nativeFrameLoadBarrier')) {
    // GameFrame_TimerOn 0x3d184 and onMsgLoadMap 0x50c20 load inside this
    // guest callback; the browser decode is async, so hold the presentation
    // of the continuation until the owning frame's loads settle.
    const nativeLoad = callLane(c, 'nativeFrameLoadBarrier', session, s.token);
    if (nativeLoad) {
      const present = () => {
        if (session !== s.tickSession || c?.gate?.isCurrent?.(s.token) !== true) return undefined;
        return callLane(c, 'renderGame', s.token, receipt, true);
      };
      const painted = nativeLoad.then(present, present);
      if (commitChoiceMenu === null) return painted;
      return painted.then(/** @param {any} value */ (value) => { commitChoiceMenu(); return value; });
    }
  }
  const painted = callLane(c, 'renderGame', s.token, receipt, true);
  if (commitChoiceMenu === null) return painted;
  if (!painted || typeof painted.then !== 'function') {
    // Source-extracted audit hosts may replace renderGame with a synchronous
    // paint double; the production renderGame is async.
    commitChoiceMenu();
    return painted;
  }
  return painted.then(/** @param {any} value */ (value) => {
    commitChoiceMenu();
    return value;
  });
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
export function beginGameStep(c, token) {
  if (c?.gate?.isCurrent?.(token) !== true) return null;
  // A barrier from a replaced session/request must not delay this frame.
  if (laneApi(c, 'dropStaleNativeFrameLoad')) callLane(c, 'dropStaleNativeFrameLoad', sessionOf(c), token);
  const s = createStepState(c, token);
  if (!s.session) return null;
  const snap = s.session.snapshot();
  if (snap.wait === 'gameover' || snap.wait === 'credits') return null; // terminal owner drives
  if (snap.error || snap.wait === 'blocked') {
    pauseGameStep(c, snap.error ? wrapHaltError(snap.error) : new Error('세션이 차단되었습니다.'), token);
    return null;
  }
  s.miniLoaderAtTickStart = s.session.gamePack?.id === 1 && s.session.pendingLoader?.kind === 8
    ? s.session.pendingLoader : null;
  if (s.miniLoaderAtTickStart && !ensureMiniLoaderOwns(c, token, snap)) return null;
  s.snap = snap;
  return s;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function nonPack1ResumeIdle(c) {
  return !pausedOf(c) && !hostState(c)?.minigame?.mg
    && !nativeMenuIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true;
}

/**
 * One game-logic tick + one composed render for the current request.
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
export function gameStepFor(c, token) {
  const s = beginGameStep(c, token);
  if (!s) return undefined;
  const snap = s.snap;
  const pending = validatePendingOwners(c, token, snap);
  resumeGameClocks(c, token, snap, pending);
  openPendingOwners(c, token, snap, pending);
  serviceRoomInputs(c, token, snap);
  if (!tickRoomSession(c, s, snap)) return undefined;
  if (!drainRoomEffects(c, s)) return undefined;
  const mini = handleMinigameWait(c, s);
  if (mini.handled) return mini.result;
  const retired = retireRoomFrame(c, s);
  if (retired.handled) return retired.result;
  // Preserve other packs' existing post-tick checkpoint-resume contract.
  if (s.session.gamePack?.id !== 1 && isRoomIdle(s.snap) && !timersBucket(c).timerRun.running
    && timersBucket(c).timerRun.remainingMs > 0 && nonPack1ResumeIdle(c)) {
    callLane(c, 'resumeTimer');
  }
  advanceRoomCounters(c, s);
  syncRoomLabels(c, token, s.snap, s);
  if (!serviceRoomReveal(c, s)) return undefined;
  callLane(c, 'ensureTrack', trackKeyForSnap(s.snap), token);
  // Opcode20 returns zero from tickEvent after replacing the event; keep the
  // initialized new textbox, but hold the previous framebuffer.
  if (s.replacedEvent) return undefined;
  const commitChoiceMenu = makeChoiceMenuCommit(c, token, s.tickSession, s.choiceMenuOpen);
  return paintRoomStep(c, s, commitChoiceMenu);
}
