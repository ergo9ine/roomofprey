// @ts-check
/**
 * Lane installer binding every seam onto the host API.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  createRop1HostState,
  registerRop1LaneApi,
} from '../state.js';
import {
  quickSaveOwnsInput,
  quickSavePhase,
  stampQuickSavePaint,
} from './shared.js';
import {
  sanitizeOptionValues,
  applyOptionsLive,
  setGameFps,
  unionEndingBytes,
  commitOptionsTransaction,
  volumeLevelFromPercent,
  runOptionIntents,
  setBgmEnabled,
  stopBgmPlayback,
  isOptionsAudioHeld,
  liveVmEndingBytes,
  previewMenuSound,
  isNewCycleGameoverResolve,
  handleGameoverResolveClock,
} from './options-live.js';
import {
  quitMenuSave,
  processNativeQuitSaveRender,
  sleepMs,
} from './quit-save.js';
import {
  requestQuickSavePaint,
  ackQuickSave,
  quickSaveIsCurrent,
  pendingQuickSaveIsCurrent,
  processQuickSaveOpen,
  failQuickSave,
  processQuickSaveRender,
  requestQuickSave,
} from './quick-save.js';
import {
  mapTitleText,
  roomFloorForMap,
  currentProfile,
  currentProfileSafe,
  migrateLegacyEndings,
} from './profile-text.js';
import {
  timerRemainingMs,
  startTimer,
  stopTimer,
  pauseTimer,
  shouldResumeTimer,
  resumeTimer,
} from './timers.js';
import {
  pauseTimerForAppHide,
  resumeTimerAfterAppShow,
} from './app-hide-timers.js';
import {
  tickTimer,
  finishNativeRoomTimerPaint,
  timerStatusText,
  isAcquisitionConfirmEvent,
} from './tick-timers.js';
import {
  loadFromSlot,
} from './load-game.js';
import {
  enterGame,
  backToTitle,
  afterResume,
  reportError,
  wrapHalt,
} from './enter-game.js';
import {
  beginRoomTimerPaint,
  roomCompletionHold,
  retireQuickSaveOnCursorEvent,
  retireNotebookDispatchOwner,
  commitQuickSavePaint,
} from './render-seams.js';

// ===== Installer =====

/**
 * Install the options/save/checkpoint/timer lane on the shared host context.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1OptionsSavesLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { patchPolicy } : {});
  }
  const api = {
    sanitizeOptionValues,
    /** @param {any} values */
    applyOptionsLive: (values) => applyOptionsLive(c, values),
    /** @param {any} fps */
    setGameFps: (fps) => setGameFps(c, fps),
    unionEndingBytes,
    /** @param {any} nextValues @param {any} menuEndings */
    commitOptionsTransaction: (nextValues, menuEndings) => commitOptionsTransaction(c, nextValues, menuEndings),
    volumeLevelFromPercent,
    /** @param {any} leafState @param {any} intents */
    runOptionIntents: (leafState, intents) => runOptionIntents(c, leafState, intents),
    /** @param {any} on */
    setBgmEnabled: (on) => setBgmEnabled(c, on),
    /** @param {any} options */
    stopBgmPlayback: (options) => stopBgmPlayback(c, options),
    isOptionsAudioHeld: () => isOptionsAudioHeld(c),
    liveVmEndingBytes: () => liveVmEndingBytes(c),
    previewMenuSound: () => previewMenuSound(c),
    isNewCycleGameoverResolve,
    /** @param {any} effect */
    handleGameoverResolveClock: (effect) => handleGameoverResolveClock(c, effect),
    quitMenuSave: () => quitMenuSave(c),
    /** @param {any} token */
    processNativeQuitSaveRender: (token) => processNativeQuitSaveRender(c, token),
    sleepMs,
    quickSaveOwnsInput: () => quickSaveOwnsInput(c),
    quickSavePhase: () => quickSavePhase(c),
    stampQuickSavePaint: () => stampQuickSavePaint(c),
    /** @param {any} token */
    requestQuickSavePaint: (token) => requestQuickSavePaint(c, token),
    ackQuickSave: () => ackQuickSave(c),
    /** @param {any} owner @param {any} token */
    quickSaveIsCurrent: (owner, token) => quickSaveIsCurrent(c, owner, token),
    /** @param {any} owner @param {any} token @param {any} allowCameraMotion */
    pendingQuickSaveIsCurrent: (owner, token, allowCameraMotion) => pendingQuickSaveIsCurrent(c, owner, token, allowCameraMotion),
    /** @param {any} token @param {any} owner */
    processQuickSaveOpen: (token, owner) => processQuickSaveOpen(c, token, owner),
    /** @param {any} owner @param {any} message */
    failQuickSave: (owner, message) => failQuickSave(c, owner, message),
    /** @param {any} token */
    processQuickSaveRender: (token) => processQuickSaveRender(c, token),
    /** @param {any} options @param {any} keyEvent */
    requestQuickSave: (options, keyEvent) => requestQuickSave(c, options, keyEvent),
    /** @param {any} mapId @param {any} options */
    mapTitleText: (mapId, options) => mapTitleText(c, mapId, options),
    roomFloorForMap,
    currentProfile: () => currentProfile(c),
    currentProfileSafe: () => currentProfileSafe(c),
    migrateLegacyEndings: () => migrateLegacyEndings(c),
    /** @param {any} slot @param {any} options */
    loadFromSlot: (slot, options) => loadFromSlot(c, slot, options),
    /** @param {any} routeFlag */
    enterGame: (routeFlag) => enterGame(c, routeFlag),
    /** @param {any} options */
    backToTitle: (options) => backToTitle(c, options),
    /** @param {any} token @param {any} message @param {any} options */
    afterResume: (token, message, options) => afterResume(c, token, message, options),
    /** @param {any} error @param {any} token */
    reportError: (error, token) => reportError(c, error, token),
    wrapHalt,
    /** @param {any} forPaint */
    timerRemainingMs: (forPaint) => timerRemainingMs(c, forPaint),
    /** @param {any} minutes @param {any} token */
    startTimer: (minutes, token) => startTimer(c, minutes, token),
    stopTimer: () => stopTimer(c),
    /** @param {any} options */
    pauseTimer: (options) => pauseTimer(c, options),
    shouldResumeTimer,
    /** @param {any} options */
    resumeTimer: (options) => resumeTimer(c, options),
    pauseTimerForAppHide: () => pauseTimerForAppHide(c),
    resumeTimerAfterAppShow: () => resumeTimerAfterAppShow(c),
    /** @param {any} token */
    tickTimer: (token) => tickTimer(c, token),
    /** @param {any} receipt */
    finishNativeRoomTimerPaint: (receipt) => finishNativeRoomTimerPaint(c, receipt),
    timerStatusText: () => timerStatusText(c),
    /** @param {any} context */
    beginRoomTimerPaint: (context) => beginRoomTimerPaint(c, context),
    /** @param {any} context */
    roomCompletionHold: (context) => roomCompletionHold(c, context),
    /** @param {any} context */
    retireQuickSaveOnCursorEvent: (context) => retireQuickSaveOnCursorEvent(c, context),
    /** @param {any} context */
    retireNotebookDispatchOwner: (context) => retireNotebookDispatchOwner(c, context),
    /** @param {any} context */
    commitQuickSavePaint: (context) => commitQuickSavePaint(c, context),
    isAcquisitionConfirmEvent,
  };
  registerRop1LaneApi(c, api);
  return c.api;
}
