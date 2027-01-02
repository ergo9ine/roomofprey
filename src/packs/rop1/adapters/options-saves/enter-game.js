// @ts-check
/**
 * Game entry, title return and resume/error seams.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  GameSession,
  GameHaltError,
} from '../../application/vm.js';
import {
  trackNativeNotebookColor,
} from '../../domain/native-notebook-color.js';
import {
  canStartNewCycle,
} from '../../../../storage/profile.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
import {
  callLane,
  hideFrameErrorVia,
  packIdOf,
  portraitsOf,
  placedSpritesOf,
  forceCloseMinimap,
  setHidden,
  domOf,
  notifyVia,
  inspectOn,
  packDescriptorOf,
  frameLoopOf,
  paintOwnerOf,
  logHostError,
  showFrameErrorVia,
} from './shared.js';
import {
  currentProfile,
} from './profile-text.js';
import {
  stopTimer,
} from './timers.js';
import {
  nativeUseDataForSession,
} from './load-game.js';

/**
 * @param {any} c
 * @returns {boolean}
 */
function gameAssetsReady(c) {
  const assets = c.state.assets;
  return Boolean(assets.manifest && assets.sprites && assets.maps && assets.bitmapFont
    && assets.imageDimensions && assets.mapsJsonRaw && assets.spritesJsonRaw && assets.catalogs);
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {void}
 */
function resetEnterGameState(c, routeFlag) {
  const state = c.state;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callLane(c, 'detachChoiceOwner');
  state.session.halt = null;
  hideFrameErrorVia(c);
  state.session.lastSnap = null;
  state.session.lastMapId = null;
  state.title.lastTitleMapId = null;
  state.title.lastTitleCounter = null;
  state.screen.pageIndex = 0;
  state.screen.pagesCache = { key: null, pages: [] };
  state.screen.lastGeometry = null;
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  if (packIdOf(c) !== 1) state.screen.gameFrame = 0;
  state.screen.lastDialogueKey = null;
  portraitsOf(c)?.reset?.();
  placedSpritesOf(c)?.reset?.();
  state.screen.lastPlacedMapId = null;
  state.screen.revealShown = 0;
  state.session.paused = false;
  stopTimer(c);
  callLane(c, 'destroyMinigame');
  callLane(c, 'closeNativeMenuSilent');
  callLane(c, 'closeTitleMenuSilent');
  callLane(c, 'destroyTerminalPresentations', 'enter-game');
  callLane(c, 'closeRankingOverlay', 'enter-game');
  callLane(c, 'closeExitOverlay', 'enter-game');
  state.terminal.terminalOccurrence += 1;
  // Approved ROP1-B55 (S15-V02): The APK carries discarded playtime into no-data Continue; the port starts the new run at zero.
  if (packIdOf(c) !== 1 || rop1PatchEnabled(c, 'ROP1-B55')) {
    if (packIdOf(c) === 1) rop1FirePatch(c, 'ROP1-B55', 'NewGameSub:zero-playtime');
    state.timers.playtimeMs = 0;
  }
  if (packIdOf(c) === 1) state.title.retainedLiveRoute = routeFlag;
  state.timers.lastPlaytimeTick = 0;
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  forceCloseMinimap(c);
  state.chrome.lastPanelSig = null;
  state.screen.screen = 'game';
  setHidden(domOf(c, 'titleBtn'), false);
  setHidden(domOf(c, 'startBtn'), true);
  setHidden(domOf(c, 'newcycleBtn'), true);
  if (domOf(c, 'pauseBtn') && packIdOf(c) !== 1) setHidden(domOf(c, 'pauseBtn'), false);
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @param {number} token
 * @returns {void}
 */
function startEnterGameSession(c, routeFlag, token) {
  const state = c.state;
  try {
    sessionStart(c, routeFlag);
    const live = state.session.session;
    state.session.lastSnap = live.snapshot();
    state.screen.lastDialogueKey = dialogueKeyOf(state.session.lastSnap);
    state.session.lastMapId = state.session.lastSnap.mapId;
    state.screen.lastPlacedMapId = state.session.lastSnap.mapId;
    placedSpritesOf(c)?.reset?.();
    if (!c?.gate?.isCurrent?.(token)) return;
    if (packIdOf(c) !== 1) notifyVia(c, '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
    if (state.session.lastSnap.wait !== 'loader') {
      callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
    }
    if (packIdOf(c) !== 1) state.timers.lastTick = 0;
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    if (inspectOn(c)) callLane(c, 'buildInspector');
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, token);
  }
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {void}
 */
function sessionStart(c, routeFlag) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  state.session.session = trackNativeNotebookColor(new GameSession({
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: currentProfile(c),
    characterData: state.session.characterData,
    gamePack: packDescriptorOf(c),
    nativeUseData: nativeUseDataForSession(c),
  }));
  state.session.session.startNewGame({ route: routeFlag, deferLoader: pack1 });
}

/**
 * @param {any} snap
 * @returns {string | null}
 */
function dialogueKeyOf(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:`
    + (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {Promise<void>}
 */
export async function enterGame(c, routeFlag = 0) {
  const state = c.state;
  if (callLane(c, 'terminalBlocksSessionReplacement') === true) {
    notifyVia(c, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return;
  }
  if (state.screen.screen === 'splash') return;
  if (!gameAssetsReady(c)) {
    notifyVia(c, '자료를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
    return;
  }
  if (routeFlag === 1 && !canStartNewCycle(currentProfile(c))) {
    // S06-sweep: NewGameSub_KeyPressed 0x59fac/new-cycle bit gate shows no text.
    if (packIdOf(c) !== 1) notifyVia(c, '2주차 시작은 엔딩 1 해금이 필요합니다.');
    return;
  }
  state.session.request = c?.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  resetEnterGameState(c, routeFlag);
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a new game / second cycle; pack 1 writes no #status sentence.
  if (packIdOf(c) !== 1) {
    notifyVia(c, routeFlag === 1 ? '새로운 가능성으로 시작합니다 (2주차).' : '이야기를 시작합니다…');
  }
  startEnterGameSession(c, routeFlag, token);
}

/**
 * @param {any} c
 * @returns {void}
 */
function captureTitleReturnState(c) {
  const state = c.state;
  if (packIdOf(c) !== 1) return;
  // Approved ROP1-B67 (S18-02): APK title/menu installs inherit the game rate; restore their own 50ms period on entry.
  if (rop1PatchEnabled(c, 'ROP1-B67')) {
    rop1FirePatch(c, 'ROP1-B67', 'MenuFrame_SetElementFunc:menu-cadence');
    const frameLoop = frameLoopOf(c);
    if (frameLoop) {
      const timer = frameLoop.nativeTimer ??= { deadline: null, busy: false, epoch: 0 };
      timer.period = 50;
    }
  }
  const live = c.state.session.session;
  if (!live) return;
  try {
    const snap = live.snapshot();
    const liveRoute = snap?.pendingLoader?.route ?? snap?.clearCount;
    if (typeof liveRoute === 'number') state.title.retainedLiveRoute = liveRoute;
    if (snap?.useData) state.session.retainedNativeUseData = [...snap.useData];
  } catch {
    /* expected: snapshot capture is best-effort at the title handoff */
  }
}

/**
 * @param {any} c
 * @param {boolean} scheduledLoader
 * @returns {void}
 */
function resetTitleState(c, scheduledLoader) {
  const state = c.state;
  state.session.session = null;
  state.session.halt = null;
  hideFrameErrorVia(c);
  state.session.lastSnap = null;
  paintOwnerOf(c)?.reset?.();
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  portraitsOf(c)?.reset?.();
  placedSpritesOf(c)?.reset?.();
  state.screen.lastPlacedMapId = null;
  state.screen.lastDialogueKey = null;
  state.screen.revealShown = 0;
  if (!scheduledLoader) state.timers.lastTick = 0;
  state.session.paused = false;
  stopTimer(c);
  callLane(c, 'destroyMinigame');
  callLane(c, 'closeNativeMenuSilent');
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  forceCloseMinimap(c);
  state.chrome.lastPanelSig = null;
  setHidden(domOf(c, 'titleBtn'), true);
  setHidden(domOf(c, 'startBtn'), false);
  setHidden(domOf(c, 'nextBtn'), true);
  setHidden(domOf(c, 'pauseBtn'), true);
  const liveEl = domOf(c, 'live');
  if (liveEl) liveEl.textContent = '';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {{ mainMenu?: boolean, scheduledLoader?: boolean }} options
 * @returns {void}
 */
function finishTitleEntry(c, token, options) {
  const { mainMenu = false, scheduledLoader = false } = options;
  const state = c.state;
  // S06-V02/S15-01/S17-01: QuitMenu_Select 0x5b9a0 -> LoadFrame_setLoadWhat(5)
  // shows no text on pack 1.
  if (packIdOf(c) !== 1) notifyVia(c, '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.');
  // Native title BGM is clip 8 from the splash onward.
  if (packIdOf(c) !== 1 || !mainMenu) callLane(c, 'ensureTrack', 'bgm:8', token);
  callLane(c, 'syncChrome');
  // Loader5 installs MenuFrame directly, never an intervening TitleFrame.
  if (!scheduledLoader && (packIdOf(c) !== 1 || !mainMenu)) {
    const painted = callLane(c, 'drawTitle', token);
    if (painted && typeof painted.catch === 'function') {
      painted.catch((/** @type {(error: any) => any} */ ((error) => reportError(c, error, token))));
    }
  }
  callLane(c, 'buildTitleMenu');
  finishTitleMenuSelection(c, options);
  if (packIdOf(c) === 1 && mainMenu && !state.title.titleMenu) callLane(c, 'ensureTrack', 'bgm:8', token);
  if (inspectOn(c)) callLane(c, 'buildInspector');
}

/**
 * @param {any} c
 * @param {{ mainMenu?: boolean }} options
 * @returns {void}
 */
function finishTitleMenuSelection(c, { mainMenu = false } = {}) {
  const state = c.state;
  if (!mainMenu || !state.title.titleMenu || state.title.titleMenu.state.view !== 'title') return;
  if (packIdOf(c) === 1) {
    // Loader5 already installed MenuFrame; do not reserve another loader4.
    state.title.titleMenu.completeTitleDismiss();
    callLane(c, 'refreshTitleMount');
    callLane(c, 'syncChrome');
    callLane(c, 'syncTitleDestinationMusic', 'title', 'main', { nativeGuestInput: false });
    callLane(c, 'requestTitlePaint', state.session.request);
    return;
  }
  // Preserve other packs' existing synthetic title dismissal.
  try {
    if (typeof state.title.titleMenu.skipTitleGate === 'function') state.title.titleMenu.skipTitleGate();
  } catch {
    /* expected: the gate stays; the dispatch below still runs */
  }
  callLane(c, 'dispatchTitleKey', 'ok');
}

/**
 * Return to the title screen.
 * @param {any} c
 * @param {{ mainMenu?: boolean, scheduledLoader?: boolean }} [options]
 * @returns {void}
 */
export function backToTitle(c, { mainMenu = false, scheduledLoader = false } = {}) {
  const state = c.state;
  state.session.request = c?.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.pendingNativeQuitSave = null;
  state.quicksave.quitSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callLane(c, 'detachChoiceOwner');
  state.screen.screen = 'title';
  captureTitleReturnState(c);
  resetTitleState(c, scheduledLoader);
  finishTitleEntry(c, token, { mainMenu, scheduledLoader });
}

/**
 * @param {any} c
 * @param {any} token
 * @param {string} message
 * @param {{ choiceClosed?: boolean }} [options]
 * @returns {void}
 */
export function afterResume(c, token, message, { choiceClosed = false } = {}) {
  const state = c.state;
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.session.lastSnap = state.session.session.snapshot();
  if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') {
    const error = state.session.lastSnap.error ? wrapHalt(state.session.lastSnap.error) : new Error('세션이 차단되었습니다.');
    callLane(c, 'pauseWithBoundary', error, token);
    return;
  }
  // Consume a pending room entry (mapEnter) before painting.
  callLane(c, 'consumeEntryEffects', token);
  const choiceEventPending = choiceClosed && state.session.session.gamePack?.id === 1
    && state.session.lastSnap.wait === 'yieldTo' && state.session.session.yieldTo?.op === 20;
  if (choiceClosed) state.screen.pagesCache = { key: null, pages: [] };
  state.screen.lastDialogueKey = dialogueKeyOf(state.session.lastSnap);
  if (!choiceEventPending) {
    state.screen.gameFrame = 0;
    if (rop1PatchEnabled(c, 'ROP1-B234')) {
      rop1FirePatch(c, 'ROP1-B234', 'afterResume:flashlight-phase');
      if (typeof state.screen.flashlightPhase === 'number') state.screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    }
    portraitsOf(c)?.reset?.();
  }
  callLane(c, 'syncPlacedBank', state.session.lastSnap);
  callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
  if (message) notifyVia(c, message);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  if (!choiceEventPending && !paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @param {any} error
 * @param {any} token
 * @returns {void}
 */
export function reportError(c, error, token) {
  logHostError(c, error);
  if (token !== undefined && !c?.gate?.isCurrent?.(token)) return;
  const message = `오류: ${error.message}`;
  notifyVia(c, message);
  // Fatal/resource/runtime failures must be visible inside the frame with an
  // explicit recovery path: #status stays clipped in normal play.
  showFrameErrorVia(c, message);
}

/**
 * @param {any} errorDetail
 * @returns {any}
 */
export function wrapHalt(errorDetail) {
  return new GameHaltError({ ...(errorDetail ?? {}), message: errorDetail?.message });
}
