// @ts-check
/**
 * Quick-save open/render/write and detached save owners.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  canSaveAt,
  QUICK_SLOT,
  saveGame,
} from '../../application/saves.js';
import {
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_PHASE_SAVING_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE,
  isQuickSaveAckReady,
} from '../../presentation/ui/native-quick-save.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from '../state.js';
import {
  logStorageError,
} from '../storage-diagnostics.js';
import {
  SAVE_COMMIT_TIMEOUT_MS,
  SAVE_COMMIT_INTERVAL_MS,
  paintOwnerOf,
  callLane,
  hideFrameErrorVia,
  wallNow,
  domOf,
  frameLoopOf,
  nativeMenuOf,
  minimapOf,
  stampQuickSavePaint,
  notifyVia,
  showFrameErrorVia,
  PLAYTIME_SAVE_CAP_MS,
  storageOf,
  menuTextVia,
  SAVE_TEXT_DONE_ID,
  sessionSignalOf,
} from './shared.js';
import {
  sleepMs,
  gasTimerExpired,
  invalidateTitlePreview,
} from './quit-save.js';
import {
  mapTitleText,
} from './profile-text.js';
import {
  resumeTimer,
  pauseTimer,
  timerRemainingMs,
} from './timers.js';

/**
 * @param {() => boolean} isValid
 * @param {number} gen
 * @param {number} startSeq
 * @param {{ timeoutMs?: number, intervalMs?: number, host?: any, state?: any, signal?: any }} [options]
 * @returns {Promise<boolean>}
 */
async function ensureQuickSaveCommit(isValid, gen, startSeq, options = {}) {
  const timeoutMs = options.timeoutMs ?? SAVE_COMMIT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? SAVE_COMMIT_INTERVAL_MS;
  const signal = options.signal ?? sessionSignalOf(options.host);
  const state = options.state;
  const commitWallNow = () => rop1WallNow(options.host);
  const waitStep = typeof options.host?.api?.sleepMs === 'function' ? options.host.api.sleepMs
    : typeof options.host?.sleepMs === 'function' ? options.host.sleepMs : sleepMs;
  const deadline = commitWallNow() + timeoutMs;
  for (;;) {
    if (signal?.aborted) return false;
    if (!isValid()) return false;
    if (state.quicksave.quickSavePaint.gen === gen && state.quicksave.quickSavePaint.seq > startSeq
      && state.quicksave.quickSaveState && state.quicksave.quickSaveState.gen === gen
      && (state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_OPEN
        || state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_WRITE)) {
      return true;
    }
    if (commitWallNow() >= deadline) return false;
    await waitStep(intervalMs, signal);
  }
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function requestQuickSavePaint(c, token) {
  const owner = c.state.quicksave.quickSaveState;
  if (!owner) return;
  if (owner.nativePack1) return; // QuikSave_Render owns the next scheduled paint.
  if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function ackQuickSave(c) {
  const state = c.state;
  if (!state.quicksave.quickSaveState) return false;
  // Acknowledgement requires a successful CURRENT completed30 presentation
  // receipt; while the DONE frame is still pending/failed, consume inputs
  // without closing a never-shown popup or forwarding into the room.
  if (!isQuickSaveAckReady(state.quicksave.quickSavePaint, state.quicksave.quickSaveState)) return false;
  const nativePack1 = state.quicksave.quickSaveState.nativePack1 === true;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  hideFrameErrorVia(c);
  clearQuickSavePhase(c);
  state.timers.lastPlaytimeTick = nativePack1 ? wallNow(c) : rop1WallNow(c);
  if (nativePack1) acknowledgeNativeQuickSave(c);
  else if (state.timers.timerRun.remainingMs > 0 || state.timers.timerRun.running) resumeTimer(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  if (!nativePack1 && !paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', state.session.request);
  focusCanvas(c);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearQuickSavePhase(c) {
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function focusCanvas(c) {
  try {
    const canvas = domOf(c, 'canvas');
    if (typeof canvas?.focus === 'function') canvas.focus({ preventScroll: true });
  } catch {
    /* expected: focus is best-effort on stub canvases */
  }
}

/**
 * S06-01 pack-1 acknowledge: status mirror clears, both clocks resume at the
 * following GameFrame_Process, and the selected room speed stays active.
 * @param {any} c
 * @returns {void}
 */
function acknowledgeNativeQuickSave(c) {
  const state = c.state;
  // S06-01 (r36 S06 part b): the pack-1 quick-save frame shows only the
  // RTGM30 '저장완료' popup while it is up (QuikSave_Render 0x5b934 ->
  // QuitMenu_ProcessSave 0x5b8d4 installs setPopupMsg(0, 0x1e, 0x50) at
  // 0x5b910..0x5b91c; QuikSave_KeyPressed 0x5b724 retires it). The
  // #status mirror (notify at processQuickSaveRender) carries exactly
  // that text, so on acknowledge the status line clears with the frame.
  try {
    const statusEl = domOf(c, 'status');
    if (statusEl) statusEl.textContent = '';
  } catch {
    /* expected: the status mirror may be a detached stub */
  }
  // QuikSave_KeyPressed restores the owner only. Both clocks resume at
  // the following GameFrame_Process, including a room without a gas timer.
  state.timers.pendingRoomTimerResume = {
    session: state.session.session, request: state.session.request, timer: state.timers.timerRun, playtime: true,
  };
  if (state.session.session) state.session.session.nativeCursorNeedsCheck = true;
  state.menu.menuRepaintWanted = { returnToRoom: true, session: state.session.session, request: state.session.request };
  applyQuickSaveAckCadence(c);
}

/**
 * QuikSave_KeyPressed 0x5b73c..0x5b748 (state1) -> GameFrame_SetElementFunc
 * 0x3dbc4/0x3dbcc -> MyTimer_setFrameRateDefault 0x56740 loads the selected
 * default fps from _mTimer+0x10 and MyTimer_setFrameRate 0x566e8 stores the
 * active interval; the acknowledged popup must leave the game speed active.
 * @param {any} c
 * @returns {void}
 */
function applyQuickSaveAckCadence(c) {
  const frameLoop = frameLoopOf(c);
  if (frameLoop?.nativeTimer && typeof c.state.options.gameTickMs === 'number') {
    frameLoop.nativeTimer.period = c.state.options.gameTickMs;
  }
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {boolean}
 */
export function quickSaveIsCurrent(c, owner, token) {
  const state = c.state;
  return owner !== null && state.quicksave.quickSaveState === owner
    && owner.gen === state.quicksave.quickSaveGen
    && owner.session === state.session.session && owner.token === token && token === state.session.request
    && c?.gate?.isCurrent?.(token) === true && state.screen.screen === 'game'
    && !state.session.halt && !state.session.paused && !state.minigame.mg
    && !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.()
    && owner.timer === state.timers.timerRun && owner.mapId === state.session.session.snapshot().mapId;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @param {boolean} allowCameraMotion
 * @returns {boolean}
 */
export function pendingQuickSaveIsCurrent(c, owner, token, allowCameraMotion = false) {
  if (!pendingQuickSaveIdentityCurrent(c, owner, token)) return false;
  if (!pendingQuickSaveOwnerCurrent(c, owner)) return false;
  if (!pendingQuickSaveRoomCurrent(c, owner, allowCameraMotion)) return false;
  return canSaveAt(c.state.session.session.snapshot()).ok;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {boolean}
 */
function pendingQuickSaveIdentityCurrent(c, owner, token) {
  const state = c.state;
  const live = state.session.session;
  if (!owner || owner.session !== live || owner.token !== token) return false;
  return token === state.session.request && c?.gate?.isCurrent?.(token) === true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function pendingQuickSaveOwnerCurrent(c, owner) {
  const state = c.state;
  if (owner.timer !== state.timers.timerRun) return false;
  if (owner.gen !== state.quicksave.quickSaveGen) return false;
  if (state.quicksave.quickSaveState) return false;
  return !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.();
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {boolean} allowCameraMotion
 * @returns {boolean}
 */
function pendingQuickSaveRoomCurrent(c, owner, allowCameraMotion) {
  const state = c.state;
  const live = state.session.session;
  if (live?.gamePack?.id !== 1 || state.screen.screen !== 'game') return false;
  if (state.session.halt || state.session.paused || state.minigame.mg) return false;
  if (callLane(c, 'frameErrorOwnsGameplay') === true) return false;
  if (owner.mapId !== live.snapshot().mapId) return false;
  return allowCameraMotion || live.snapshot().cursorCameraTarget == null;
}

/**
 * GameFrame_KeyProcess opens QuikSave; the input callback merely reserves it.
 * @param {any} c
 * @param {number} token
 * @param {any} [admittedOwner]
 * @returns {boolean}
 */
export function processQuickSaveOpen(c, token, admittedOwner = c.state.quicksave.pendingNativeQuickSave) {
  const state = c.state;
  const owner = admittedOwner;
  state.quicksave.pendingNativeQuickSave = null;
  if (!pendingQuickSaveIsCurrent(c, owner, token)) return false;
  hideFrameErrorVia(c);
  // S15-V01: Approved ROP1-B73 extension — refuse expired-gas quick save at open before pause/bank (GameFrame_getTimerLimit 0x3d094 ≤0 disables timer on Continue via GameFrame_loadTimer 0x3d190), same in-frame dismiss as Quit-tab.
  if (refuseExpiredQuickSave(c, 'QuikSave_OnMsgOpen:expired-gas')) return false;
  // Native GameFrame_KeyProcess 0x3da18: TimerPause(1) first, then
  // PlaytimePause(1), then QuikSave_OnMsgOpen. Pause gas before capturing
  // remainingMs so the frozen HUD, saved checkpoint and resumed countdown
  // all use the same banked value (one MC_knlCurrentTime sample at 0x3d110).
  pauseTimer(c);
  const remainingMs = state.timers.timerRun.remainingMs;
  bankRunningPlaytime(c);
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = {
    ...owner, gen: state.quicksave.quickSaveGen, nativePack1: true, phase: QUICKSAVE_PHASE_SAVING_OPEN,
    timer: state.timers.timerRun, remainingMs, playtimeMs: state.timers.playtimeMs,
    openedAt: rop1WallNow(c), startSeq: state.quicksave.quickSavePaint.seq,
  };
  state.quicksave.quickSavePaint = {
    gen: state.quicksave.quickSaveState.gen,
    seq: state.quicksave.quickSavePaint.seq,
    phase: QUICKSAVE_PHASE_SAVING_OPEN,
  };
  stampQuickSavePaint(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function bankRunningPlaytime(c) {
  const timers = c.state.timers;
  const wall = wallNow(c);
  if (!timers.retainedNativePlaytimePaused && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.retainedNativePlaytimePaused = true;
  timers.lastPlaytimeTick = wall;
}

/**
 * Refuse an expired-gas quick save at open or write time.
 * @param {any} c
 * @param {string} site
 * @returns {boolean}
 */
function refuseExpiredQuickSave(c, site) {
  if (!gasTimerExpired(c)) return false;
  if (!rop1PatchEnabled(c, 'ROP1-B73')) {
    // strict-original: the APK keeps the expired save path; the browser
    // checkpoint schema rejects negative ms, so the clamped zero remains.
    return false;
  }
  rop1FirePatch(c, 'ROP1-B73', site);
  const message = '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.';
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'dismiss', showContinue: true });
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {string} message
 * @returns {void}
 */
export function failQuickSave(c, owner, message) {
  const state = c.state;
  if (!quickSaveIsCurrent(c, owner, owner.token)) return;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'resave', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * One scheduled QuikSave_Render, before GameFrame_Render and its popup.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
export function processQuickSaveRender(c, token) {
  const state = c.state;
  const owner = state.quicksave.quickSaveState;
  if (!owner?.nativePack1) return true;
  if (!quickSaveIsCurrent(c, owner, token)) return false;
  // QuikSave_checkTouchPoint consumes a pre-open point without sending it
  // through the ordinary room cursor when the modal is later dismissed.
  if (state.session.session?.nativeCursorInput) state.session.session.nativeCursorInput.point = null;
  if (owner.pendingTouch && consumeQuickSaveTouch(c)) return true;
  if (owner.phase === QUICKSAVE_PHASE_SAVING_OPEN) {
    owner.phase = QUICKSAVE_PHASE_SAVING_WRITE;
    return true; // first Render: SAVING only, never a storage write
  }
  if (owner.phase !== QUICKSAVE_PHASE_SAVING_WRITE) return true;
  if (!quickSaveReceiptReady(c, owner)) {
    if (rop1WallNow(c) - owner.openedAt >= SAVE_COMMIT_TIMEOUT_MS) {
      failQuickSave(c, owner, '저장 화면을 표시하지 못했습니다.');
      return false;
    }
    return true;
  }
  // S15-V01: Approved ROP1-B73 extension — refuse expired-gas quick save before SAVING_WRITE so no timerRemainingMs:0 checkpoint is written across B137 cursor-confirm hold (QuikSave_Render 0x5b934 ProcessSave→GameFrame_Render prevents post-expiry zero in APK).
  if (owner.session?.gamePack?.id === 1 && owner.timer?.minutes > 0 && owner.remainingMs <= 0
    && rop1PatchEnabled(c, 'ROP1-B73')) {
    rop1FirePatch(c, 'ROP1-B73', 'QuikSave_Render:expired-gas-write');
    refuseQuickSaveAtWrite(c);
    return false;
  }
  if (!writeQuickSaveCheckpoint(c, owner)) return false;
  if (!quickSaveIsCurrent(c, owner, token)) return false;
  owner.phase = QUICKSAVE_PHASE_DONE;
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function consumeQuickSaveTouch(c) {
  const state = c.state;
  const owner = state.quicksave.quickSaveState;
  if (!owner?.pendingTouch) return false;
  owner.pendingTouch = false;
  // Unlike a key callback, QuikSave_checkTouchPoint runs in Render.
  // Its restored GameFrame owner resumes the clocks next Process.
  return ackQuickSave(c);
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function quickSaveReceiptReady(c, owner) {
  const paint = c.state.quicksave.quickSavePaint;
  return paint.gen === owner.gen && paint.seq > owner.startSeq
    && paint.phase === QUICKSAVE_PHASE_SAVING_WRITE;
}

/**
 * @param {any} c
 * @returns {void}
 */
function refuseQuickSaveAtWrite(c) {
  const state = c.state;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
  notifyVia(c, '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.');
  showFrameErrorVia(c, '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.', { retryAction: 'dismiss', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function writeQuickSaveCheckpoint(c, owner) {
  const state = c.state;
  try {
    // Native @0x3bf84..0x3bf90 writes the capped value back before file I/O.
    // At 0x3bfb4 UM_FileWrite runs and at 0x3bfc4 _isMustRead=1 is set unconditionally.
    state.timers.playtimeMs = owner.playtimeMs = Math.min(owner.playtimeMs, PLAYTIME_SAVE_CAP_MS);
    try {
      saveGame(storageOf(c), QUICK_SLOT, owner.session, (/** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: owner.remainingMs,
        playtimeMs: owner.playtimeMs,
        mapTitle: (/** @type {any} */ (mapTitleText(c, owner.mapId))),
      })));
    } finally {
      invalidateTitlePreview(c);
    }
  } catch (error) {
    // S24-04: fixed Korean sentence in the panel; exception to console only.
    logStorageError(c, error);
    failQuickSave(c, owner, '저장을 실패했습니다.');
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {Promise<void>}
 */
export async function requestQuickSave(c, { keyboard = false } = {}, keyEvent = null) {
  const state = c.state;
  const live = state.session.session;
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (state.screen.screen !== 'game' || !live || state.session.halt || state.minigame.mg) {
    notifyVia(c, '지금은 저장할 수 없습니다.');
    return;
  }
  if (nativeMenuOf(c)?.isOpen?.()) {
    notifyVia(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  if (minimapOf(c)?.isOpen?.()) {
    // S06-sweep: no frame text for an ignored input while the minimap owns it; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (live?.gamePack?.id !== 1) notifyVia(c, '미니맵을 먼저 닫으세요.');
    return;
  }
  if (state.session.paused) {
    notifyVia(c, '일시정지 중입니다.');
    return;
  }
  const gateSave = canSaveAt(live.snapshot());
  if (!gateSave.ok) {
    notifyVia(c, `지금은 저장할 수 없습니다: ${gateSave.reason}`);
    return;
  }
  if (state.quicksave.quickSaveState) return;
  if (live.gamePack?.id === 1) {
    requestNativeQuickSave(c, keyboard, keyEvent, keyIdentity);
    return;
  }
  await requestDetachedQuickSave(c);
}

/**
 * Pack-1 quicksave routes via processQuickSaveRender; the input callback only
 * reserves the owner.
 * @param {any} c
 * @param {boolean} keyboard
 * @param {any} keyEvent
 * @param {any} keyIdentity
 * @returns {void}
 */
function requestNativeQuickSave(c, keyboard, keyEvent, keyIdentity) {
  const state = c.state;
  const live = state.session.session;
  const input = callLane(c, 'currentNativeCursorOwner', true)?.input;
  if (!input?.queueKey) return;
  const patchedKey = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patchedKey && replaced) return;
  if (!input.queueKey({ kind: 'quicksave', nativeKey: 48, startedAt: rop1WallNow(c), ...keyIdentity })) return;
  if (patchedKey && replaced) rop1FirePatch(c, 'ROP1-B88', 'GameFrame_KeyPressed:quicksave-key');
  if (state.menu.pendingNativeMenuOpen) state.menu.pendingNativeMenuOpen = null;
  if (state.quicksave.pendingNativeQuickSave) state.quicksave.pendingNativeQuickSave = null;
  state.quicksave.pendingNativeQuickSave = {
    session: live, token: state.session.request, timer: state.timers.timerRun,
    mapId: live.snapshot().mapId, gen: state.quicksave.quickSaveGen, keyboard,
  };
}

/**
 * Packs 2-6 keep their asynchronous quick-save path.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function requestDetachedQuickSave(c) {
  const state = c.state;
  // A new legitimate attempt clears the prior error view (storage retry
  // included): the failure surface never lingers over fresh progress.
  hideFrameErrorVia(c);
  const saveSession = state.session.session;
  const saveToken = state.session.request;
  state.quicksave.quickSaveGen += 1;
  const saveGen = state.quicksave.quickSaveGen;
  const pausedRemaining = timerRemainingMs(c);
  const pausedPlaytime = state.timers.playtimeMs;
  pauseTimer(c);
  state.timers.lastPlaytimeTick = rop1WallNow(c);
  state.quicksave.quickSaveState = {
    gen: saveGen, phase: QUICKSAVE_PHASE_SAVING_OPEN,
    session: saveSession, token: saveToken, remainingMs: pausedRemaining, playtimeMs: pausedPlaytime,
  };
  state.quicksave.quickSavePaint = {
    gen: saveGen, seq: state.quicksave.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_OPEN,
  };
  stampQuickSavePaint(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  requestQuickSavePaint(c, state.session.request);
  const startSeq = state.quicksave.quickSavePaint.seq;
  const savingValid = () => detachedQuickSaveValid(c, saveSession, saveToken, saveGen);
  if (!(await ensureQuickSaveCommit(savingValid, saveGen, startSeq, { state, host: c }))) {
    if (!savingValid()) return;
    state.quicksave.quickSaveGen += 1;
    state.quicksave.quickSaveState = null;
    try {
      domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
    } catch {
      /* expected: readback stamping is best-effort */
    }
    notifyVia(c, '지금은 저장할 수 없습니다: 저장 화면을 표시하지 못했습니다.');
    showFrameErrorVia(c, '저장 화면을 표시하지 못했습니다.', { retryAction: 'resave', showContinue: true });
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    return;
  }
  if (!savingValid()) return;
  state.quicksave.quickSaveState.phase = QUICKSAVE_PHASE_SAVING_WRITE;
  const saved = writeDetachedQuickSave(c, saveSession, saveToken, saveGen);
  if (saved === null) return;
  if (!savingValid()) return;
  state.quicksave.quickSaveState.phase = QUICKSAVE_PHASE_DONE;
  notifyVia(c, `${menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료')} (${QUICK_SLOT})`);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  requestQuickSavePaint(c, state.session.request);
}

/**
 * @param {any} c
 * @param {any} saveSession
 * @param {number} saveToken
 * @param {number} saveGen
 * @returns {boolean}
 */
function detachedQuickSaveValid(c, saveSession, saveToken, saveGen) {
  const state = c.state;
  return c?.gate?.isCurrent?.(saveToken) === true
    && state.session.session === saveSession && !state.session.halt
    && state.quicksave.quickSaveState !== null
    && state.quicksave.quickSaveState.gen === saveGen
    && saveGen === state.quicksave.quickSaveGen
    && state.screen.screen === 'game'
    && !nativeMenuOf(c)?.isOpen?.()
    && (state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_OPEN
      || state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_WRITE);
}

/**
 * @param {any} c
 * @param {any} saveSession
 * @param {number} saveToken
 * @param {number} saveGen
 * @returns {any | null}
 */
function writeDetachedQuickSave(c, saveSession, saveToken, saveGen) {
  const state = c.state;
  try {
    const owner = state.quicksave.quickSaveState;
    const saved = saveGame(storageOf(c), QUICK_SLOT, saveSession, (/** @type {any} */ ({
      fingerprint: state.assets.fingerprint,
      timerRemainingMs: owner.remainingMs,
      playtimeMs: owner.playtimeMs,
      mapTitle: (/** @type {any} */ (mapTitleText(c, saveSession.snapshot().mapId))),
    })));
    invalidateTitlePreview(c);
    return saved;
  } catch (error) {
    if (!detachedQuickSaveValid(c, saveSession, saveToken, saveGen)) return null;
    state.quicksave.quickSaveGen += 1;
    state.quicksave.quickSaveState = null;
    try {
      domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
    } catch {
      /* expected: readback stamping is best-effort */
    }
    logStorageError(c, error);
    notifyVia(c, `저장 실패: ${(/** @type {any} */ (error)).message}`);
    showFrameErrorVia(c, `저장 실패: ${(/** @type {any} */ (error)).message}`, { retryAction: 'resave', showContinue: true });
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', state.session.request);
    return null;
  }
}
