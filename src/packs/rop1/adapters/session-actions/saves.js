// @ts-check
/**
 * Manual save and shared session swap.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { QUICK_SLOT, canSaveAt, saveGame } from '../../application/saves.js';
import { trackNativeNotebookColor } from '../../domain/native-notebook-color.js';
import { PACK1_PLAYTIME_SAVE_CAP_MS, audioOwnerOf, buildInspectorLane, callApi, dialogueKeyFor, ensureTrackLane, hostHandleOf, minimapOf, notifyLane, paintOwnerOf, renderGameLane, resetFlashlightPhase, stateOf, syncChromeLane, trackKeyForLane } from './shared.js';
import { menuOrMinimapOpen, nativeMenuIsOpen } from './native-menu.js';

/* ===== Manual save + session swap ===== */

/**
 * Storage seam (browser localStorage in production).
 * @param {any} c
 */
function storageOf(c) {
  return c?.storage ?? c?.ports?.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
}

/** @param {any} c */
function terminalOwnsCanvasNow(c) {
  const fn = c?.api?.terminalOwnsCanvas;
  return typeof fn === 'function' && fn() === true;
}

/** @param {any} c */
function terminalBlocksReplacement(c) {
  const fn = c?.api?.terminalBlocksSessionReplacement;
  return typeof fn === 'function' && fn() === true;
}

/**
 * Manual/quick save of one run checkpoint (stable room idle only).
 * @param {any} h
 * @param {any} slot
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 */
export function saveToSlotAction(h, slot, options = {}, keyEvent = null) {
  const state = stateOf(h);
  const { keyboard = false } = options ?? {};
  if (terminalOwnsCanvasNow(h.c)) {
    notifyLane(h, '지금은 저장할 수 없습니다.');
    return;
  }
  if (slot === QUICK_SLOT) {
    const quickSave = h.c.api?.requestQuickSave;
    if (typeof quickSave !== 'function') return;
    const task = quickSave({ keyboard }, keyEvent);
    if (task && typeof task.catch === 'function') {
      task.catch(/** @param {any} error */ (error) => {
        h.c.api?.reportError?.(error, state.session.request);
      });
    }
    return;
  }
  const session = state.session.session;
  if (state.screen.screen !== 'game' || !session || state.session.halt || state.minigame.mg) {
    notifyLane(h, '지금은 저장할 수 없습니다.');
    return;
  }
  // Native save entry lives in ordinary room / the quit tab: never from
  // inside the open bag/popup/chooser (it pauses its own timer instead).
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  const saveGate = canSaveAt(session.snapshot());
  if (!saveGate.ok) {
    notifyLane(h, `지금은 저장할 수 없습니다: ${saveGate.reason}`);
    return;
  }
  // Native entry pauses timer and playtime before writing the checkpoint.
  callApi(h.c, 'pauseTimer');
  if (session.gamePack?.id === 1) {
    state.timers.playtimeMs = Math.min(state.timers.playtimeMs, PACK1_PLAYTIME_SAVE_CAP_MS);
  }
  const pausedPlaytime = state.timers.playtimeMs;
  try {
    try {
      saveGame(storageOf(h.c), slot, session, /** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: callApi(h.c, 'timerRemainingMs') ?? 0,
        playtimeMs: pausedPlaytime,
        mapTitle: callApi(h.c, 'mapTitleText', session.snapshot().mapId) ?? null,
      }));
    } finally {
      state.title.titlePreviewCacheDirty = true;
      state.title.titlePreviewCache = null;
    }
    notifyLane(h, '저장완료.');
  } catch (error) {
    notifyLane(h, `저장 실패: ${(/** @type {any} */ (error)).message}`);
  }
  // Post-save resume must not restart the clock inside an open menu.
  if (!menuOrMinimapOpen(h.c)) callApi(h.c, 'resumeTimer');
  state.chrome.lastPanelSig = null;
  syncChromeLane(h);
}

/**
 * Shared session swap: fresh generation plus full ownership reset.
 * @param {any} h
 * @param {any} next
 * @param {{ keepTimer?: boolean, deferPaint?: boolean }} [options]
 * @returns {any}
 */
export function swapSessionAction(h, next, options = {}) {
  const state = stateOf(h);
  const { keepTimer = false, deferPaint = false } = options ?? {};
  if (terminalBlocksReplacement(h.c)) {
    notifyLane(h, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return state.session.lastSnap;
  }
  state.session.request = h.c.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  state.timers.pendingCheckpointPlaytimeResume = null;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.pendingNativeQuitSave = null;
  state.quicksave.quitSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callApi(h.c, 'destroyMinigame');
  callApi(h.c, 'closeNativeMenuSilent');
  callApi(h.c, 'closeTitleMenuSilent');
  // releaseMap 0x50be0 calls the no-op SM_ReleaseEffSnd 0x5c3c4.
  audioOwnerOf(h.c)?.resetSession?.({ preserveSfx: next?.gamePack?.id === 1 });
  state.audio.playingBgmKey = null;
  state.audio.bgmPlayOk = true;
  paintOwnerOf(h.c)?.reset?.();
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  state.session.session = trackNativeNotebookColor(next);
  state.session.halt = null;
  state.session.paused = false;
  if (!keepTimer) callApi(h.c, 'stopTimer');
  const session = state.session.session;
  const snap = session.snapshot();
  state.session.lastSnap = snap;
  state.session.lastMapId = snap.mapId;
  // S24-03: a save load must not inherit a stale banner suppressor.
  state.title.lastTitleMapId = snap.mapId;
  state.title.lastTitleCounter = snap.titleCounter;
  state.screen.lastDialogueKey = dialogueKeyFor(h, snap);
  state.screen.pageIndex = 0;
  state.screen.pagesCache = { key: null, pages: [] };
  state.screen.revealShown = 0;
  state.screen.gameFrame = 0;
  resetFlashlightPhase(h, 'swapSession:flashlight-phase');
  hostHandleOf(h.c, 'portraits')?.reset?.();
  hostHandleOf(h.c, 'placedSprites')?.reset?.();
  state.screen.lastPlacedMapId = snap.mapId ?? null;
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  minimapOf(h.c)?.forceClose?.();
  state.screen.lastGeometry = null;
  state.chrome.lastPanelSig = null;
  ensureTrackLane(h, trackKeyForLane(h, snap), token);
  syncChromeLane(h);
  if (!deferPaint) renderGameLane(h, token);
  buildInspectorLane(h);
  return snap;
}
