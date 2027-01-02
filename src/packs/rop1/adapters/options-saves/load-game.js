// @ts-check
/**
 * Checkpoint load from a slot.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  GameSession,
} from '../../application/vm.js';
import {
  trackNativeNotebookColor,
} from '../../domain/native-notebook-color.js';
import {
  loadGame,
} from '../../application/saves.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from '../state.js';
import {
  logStorageError,
} from '../storage-diagnostics.js';
import {
  packIdOf,
  notifyVia,
  storageOf,
  showFrameErrorVia,
  callLane,
  quickSaveOwnsInput,
  nativeMenuOf,
  wallNow,
  timerClockNow,
  hideFrameErrorVia,
  setHidden,
  domOf,
  hostState,
} from './shared.js';
import {
  currentProfile,
} from './profile-text.js';

// ===== Checkpoint load / game entry / title return (app.js L14347-14524, L18000-18240) =====

/**
 * @param {any} c
 * @returns {{ ok: boolean, profile: any }}
 */
function stageLoadProfile(c) {
  try {
    return { ok: true, profile: currentProfile(c) };
  } catch (error) {
    // S15-V02: fixed Korean for pack 1, raw error to console only.
    if (packIdOf(c) === 1) {
      notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    } else {
      notifyVia(c, `불러오기 실패: ${(/** @type {any} */ (error)).message}`);
    }
    return { ok: false, profile: null };
  }
}

/**
 * @param {any} c
 * @param {any} slot
 * @param {any} stagedProfile
 * @param {boolean} deferLoader
 * @returns {any | null}
 */
function restoreFromSlot(c, slot, stagedProfile, deferLoader) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  const options = {
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: stagedProfile,
    characterData: state.session.characterData,
    nativeUseData: nativeUseDataForSession(c),
  };
  try {
    return loadGame(storageOf(c), slot, options, (/** @type {any} */ ({
      fingerprint: state.assets.fingerprint,
      fallbackToNewGame: true,
      deferLoader: pack1 && deferLoader,
    })));
  } catch (error) {
    // Approved ROP1-B56 (S15-V02): The APK replaces progress with map105 after read failure; the port reports the failure and retains progress.
    if (pack1 && rop1PatchEnabled(c, 'ROP1-B56')) {
      rop1FirePatch(c, 'ROP1-B56', 'GameData_LoadGame:read-failure');
      // S15-V02: the B56 read reason is shown in the game frame (dismiss-only) so Continue stays retryable.
      // S15-V02: fixed Korean for pack 1, raw error to console only.
      logStorageError(c, error);
      notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
      showFrameErrorVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
      return null;
    }
    return buildFallbackRestore(c, stagedProfile, deferLoader);
  }
}

/**
 * Native read-failure arm (GameData_LoadGame 0x3bcdc -> 0x3be20).
 * @param {any} c
 * @param {any} stagedProfile
 * @param {boolean} deferLoader
 * @returns {any}
 */
function buildFallbackRestore(c, stagedProfile, deferLoader) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  // [audit-J1] Native GameData_LoadGame 0x3bcdc failure arm 0x3be20: _mapToLoad = 105
  const fallbackSession = trackNativeNotebookColor(new GameSession({
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: stagedProfile,
    characterData: state.session.characterData,
    clearCount: 0,
    nativeUseData: nativeUseDataForSession(c),
  }));
  fallbackSession.startNewGame({ deferLoader: pack1 && deferLoader });
  return {
    session: fallbackSession,
    timerRemainingMs: 0,
    playtimeMs: 0,
    mapTitle: null,
    routeFlag: 0,
    mapId: 105,
    fallback: true,
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
export function nativeUseDataForSession(c) {
  if (packIdOf(c) !== 1) return undefined;
  const live = c.state.session.session;
  return [...(live?.snapshot().useData ?? c.state.session.retainedNativeUseData)];
}

/**
 * Validated checkpoint load: stage everything before any live mutation.
 * @param {any} c
 * @param {any} slot
 * @param {{ deferLoader?: boolean, isCurrent?: (() => boolean) | null }} [options]
 * @returns {any}
 */
export function loadFromSlot(c, slot, { deferLoader = false, isCurrent = null } = {}) {
  const state = c.state;
  if (callLane(c, 'terminalBlocksSessionReplacement') === true) {
    notifyVia(c, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return;
  }
  if (state.screen.screen !== 'game' && state.screen.screen !== 'title') {
    notifyVia(c, '타이틀 또는 게임 화면에서 불러오세요.');
    return;
  }
  // The notebook/quicksave owns input exclusively: loads never run beneath it.
  if (quickSaveOwnsInput(c)) return;
  if (nativeMenuOf(c)?.isOpen?.()) {
    notifyVia(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  // Native LoadFrame_Process 0x4d79c calls PlaytimeStart 0x3da74 before
  // GameData_LoadGame 0x3bcdc (including checkpoint file read at 0x3bd00).
  const playtimeStartAnchor = packIdOf(c) === 1 ? wallNow(c) : 0;
  const staged = stageLoadProfile(c);
  if (!staged.ok) return;
  const restored = restoreFromSlot(c, slot, staged.profile, deferLoader);
  if (!restored) return;
  // Approved ROP1-B56 (S15-V02): The APK publishes the opening fallback; the port rejects it before swapping sessions.
  if (packIdOf(c) === 1 && restored.fallback && rop1PatchEnabled(c, 'ROP1-B56')) {
    rop1FirePatch(c, 'ROP1-B56', 'GameData_LoadGame:fallback-rejected');
    // S15-V02: the B56 fallback reason is shown in the game frame (dismiss-only) so Continue stays retryable.
    notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    showFrameErrorVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
    return;
  }
  const ctx = {
    restored,
    loadOwner: { session: state.session.session, request: state.session.request },
    isCurrent,
    playtimeStartAnchor,
    savedTimerMs: restored.timerRemainingMs,
    loadElapsedMs: 0,
    nativeLoader: packIdOf(c) === 1 && deferLoader,
  };
  if (packIdOf(c) === 1 && restored.timerRemainingMs > 0) return waitForNativeTimerStrip(c, ctx);
  return commitLoadFromSlot(c, ctx);
}

/**
 * TimerOn 0x3d15c anchors before loading i/_IMG_TN; TimerPause 0x3d110 banks
 * that duration into gas upon completion.
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function waitForNativeTimerStrip(c, ctx) {
  // Approved ROP1-B122 (S18-02): the APK charges ftime corrections inside this load interval; the port samples the same monotonic clock as the gas anchor.
  ctx.gasStarted = timerClockNow(c);
  const strip = callLane(c, 'minigameTimerStrip');
  const task = c.state.minigame.mgTimerStripTask;
  // Browser decoding is asynchronous; the native load/pause transaction
  // stays staged until it finishes, and the frame owner awaits this work.
  if (!strip && task) return task.then(() => pauseLoadedTimer(c, ctx), () => pauseLoadedTimer(c, ctx));
  return pauseLoadedTimer(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function pauseLoadedTimer(c, ctx) {
  ctx.loadElapsedMs = timerClockNow(c) - ctx.gasStarted;
  return commitLoadFromSlot(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function commitLoadFromSlot(c, ctx) {
  const state = c.state;
  if (state.session.session !== ctx.loadOwner.session || state.session.request !== ctx.loadOwner.request
    || (ctx.isCurrent && !ctx.isCurrent())) return 'stale';
  // S15-V02: a successful load retires a stale dismiss report so the game never loads beneath it.
  if (state.chrome.frameErrorRetryMode === 'dismiss') hideFrameErrorVia(c);
  if (state.screen.screen === 'title') switchLoadChrome(c);
  installLoadedPlaytime(c, ctx);
  installLoadedTimer(c, ctx);
  const nativeLoader = packIdOf(c) === 1 && ctx.nativeLoader === true;
  callLane(c, 'swapSession', ctx.restored.session, { keepTimer: true, deferPaint: nativeLoader });
  captureLiveRoute(c, ctx.restored.session);
  const committed = state.session.request;
  if (!c?.gate?.isCurrent?.(committed)) return;
  if (nativeLoader && !ctx.restored.fallback) clearInheritedPause(c);
  const paint = nativeLoader ? callLane(c, 'gameStep', committed) : undefined;
  publishLoadNotice(c, ctx.restored);
  return paint;
}

/**
 * @param {any} c
 * @returns {void}
 */
function switchLoadChrome(c) {
  const state = c.state;
  state.screen.screen = 'game';
  setHidden(domOf(c, 'titleBtn'), false);
  setHidden(domOf(c, 'startBtn'), true);
  setHidden(domOf(c, 'newcycleBtn'), true);
  if (domOf(c, 'pauseBtn') && packIdOf(c) !== 1) setHidden(domOf(c, 'pauseBtn'), false);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function installLoadedPlaytime(c, ctx) {
  const timers = c.state.timers;
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B55 (S15-V02): The APK can retain discarded playtime; the port installs the restored accumulator explicitly.
  if (!pack1 || rop1PatchEnabled(c, 'ROP1-B55')) {
    if (pack1) rop1FirePatch(c, 'ROP1-B55', 'GameData_LoadGame:restored-playtime');
    timers.playtimeMs = ctx.restored.playtimeMs;
  }
  // Native PlaytimeStart 0x3da74 sets the running anchor before the load
  // transaction. Restoring the accumulator at 0x3be14 does not replace the
  // anchor, even when paused.
  if (packIdOf(c) === 1 && ctx.playtimeStartAnchor > 0) {
    timers.lastPlaytimeTick = ctx.playtimeStartAnchor;
    timers.retainedNativePlaytimeAnchor = ctx.playtimeStartAnchor;
  } else {
    installDetachedLoadAnchor(c, ctx.restored.session);
  }
}

/**
 * @param {any} c
 * @param {any} restoredSession
 * @returns {void}
 */
function installDetachedLoadAnchor(c, restoredSession) {
  const timers = c.state.timers;
  const wall = restoredSession?.gamePack?.id === 1 ? wallNow(c) : rop1WallNow(c);
  timers.lastPlaytimeTick = wall;
  if (restoredSession?.gamePack?.id === 1) timers.retainedNativePlaytimeAnchor = wall;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function installLoadedTimer(c, ctx) {
  const state = c.state;
  // Loaded timers install paused; normal room resumption restarts them.
  // Pack1's minigame HUD and expiry owner use minutes as the armed marker.
  // TimerOn 0x3d15c anchors before loading i/_IMG_TN; TimerPause 0x3d110
  // banks that running interval. The saved limit stays armed even if spent.
  // Approved ROP1-B73 (S18-V02): APK saved negative remaining gas in QuitMenu after expiry, permanently disabling the timer on Continue; port refuses saving when the gas timer is expired while preserving unspent load recovery.
  const pack1 = packIdOf(c) === 1;
  const saved = ctx.savedTimerMs;
  state.timers.timerRun = {
    running: false,
    endsAt: 0,
    remainingMs: saved - ctx.loadElapsedMs,
    minutes: pack1 && saved > 0 ? Math.ceil(saved / 60000) : 0,
    ...(pack1 && saved > 0 ? { bankedElapsedMs: ctx.loadElapsedMs } : {}),
  };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @param {any} restoredSession
 * @returns {void}
 */
function captureLiveRoute(c, restoredSession) {
  if (hostState(c)?.session?.session?.gamePack?.id !== 1) return;
  if (typeof c.state.title.retainedLiveRoute === 'undefined') return;
  try {
    const snap = restoredSession.snapshot();
    if (typeof snap?.clearCount === 'number') c.state.title.retainedLiveRoute = snap.clearCount;
  } catch {
    /* expected: retained route capture is best-effort */
  }
}

/**
 * Approved ROP1-B124: clear the inherited pause state for every Continue.
 * @param {any} c
 * @returns {void}
 */
function clearInheritedPause(c) {
  if (!rop1PatchEnabled(c, 'ROP1-B124')) return;
  // Approved ROP1-B124 (S15-V01): the APK leaves GameFrame+0x30 paused across LoadFrame_Process (0x4d774..0x4d884) and GameFrame_PlaytimeStart (0x3da74) so a warm Continue omits its load+C0 opening interval; the port clears the inherited pause state so every Continue counts the opening like a cold Continue.
  rop1FirePatch(c, 'ROP1-B124', 'LoadFrame_Process:clear-inherited-pause');
  c.state.timers.retainedNativePlaytimePaused = false;
  c.state.timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {any} restored
 * @returns {void}
 */
function publishLoadNotice(c, restored) {
  if (restored.fallback) {
    // [audit-J1] The native read-failure arm shows no text; the host's load
    // notices are its own, so a fallback keeps the failure prefix only on
    // packs 2-6 (pack 1 native fallback is silent).
    if (packIdOf(c) !== 1) notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없어 처음부터 시작합니다.');
    return;
  }
  // S15-V01 (round 28): a successful pack-1 Continue shows and emits no
  // message; packs 2-6 keep the narration.
  if (packIdOf(c) !== 1) {
    notifyVia(c, `불러오기 완료.${restored.mapTitle ? ` ${restored.mapTitle}` : ''}`);
  }
}
