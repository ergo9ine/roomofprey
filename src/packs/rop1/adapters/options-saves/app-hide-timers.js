// @ts-check
/**
 * App-hide/show timer ownership and resume reconciliation.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  isRoomIdle,
} from '../../application/player-actions.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from '../state.js';
import {
  nativeMenuOf,
  minimapOf,
  quickSaveOwnsInput,
  wallNow,
  packIdOf,
  frameLoopOf,
  gameTouchClockOf,
} from './shared.js';
import {
  pauseTimer,
  resumeTimer,
} from './timers.js';

/**
 * @param {any} miniSessionObj
 * @returns {number | undefined}
 */
function miniPopupOf(miniSessionObj) {
  const snap = typeof miniSessionObj?.snapshot === 'function' ? miniSessionObj.snapshot() : null;
  if (typeof snap?.popup === 'number') return snap.popup;
  if (typeof miniSessionObj?.popup === 'number') return miniSessionObj.popup;
  return undefined;
}

/**
 * Mini owner snapshot shared by Hide/Show.
 * @param {any} c
 * @returns {any}
 */
function appHideMiniContext(c) {
  const mg = c.state.minigame.mg;
  const miniCtl = mg?.controller ?? (mg?.nativeAppTimer === true ? mg : null);
  const miniSession = mg?.session ?? miniCtl?.session ?? null;
  const miniPopup = miniPopupOf(miniSession);
  const mini = miniCtl?.nativeAppTimer === true && !miniCtl.destroyed && !miniCtl.finished ? mg : null;
  const miniActivePhase = !miniCtl?.destroyed && !miniCtl?.finished && miniCtl?.ready !== false
    && mg?.miniPaused !== true && (miniPopup === undefined || miniPopup === -1);
  return { mg, miniCtl, miniSession, miniPopup, mini, miniActivePhase };
}

/**
 * Room / terminal / loader ownership flags for the Hide boundary.
 * @param {any} c
 * @param {any} miniCtx
 * @returns {any}
 */
function appHideOwnership(c, miniCtx) {
  const state = c.state;
  const snap = state.session.session?.snapshot?.();
  const roomOwner = appHideRoomOwner(c, snap, miniCtx.mg);
  const terminalClock = appHideTerminalClock(state, snap);
  const loaderClock = appHideLoaderClock(c, snap);
  const nonModalGameOwner = appHideNonModalOwner(c, snap, { roomOwner, terminalClock, loaderClock });
  const eventGasOwner = appHideEventGasOwner(c, snap, miniCtx.mg, nonModalGameOwner);
  const miniGasOwner = appHideMiniGasOwner(c, snap, miniCtx, nonModalGameOwner);
  return { snap, roomOwner, terminalClock, loaderClock, nonModalGameOwner, eventGasOwner, miniGasOwner };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} mg
 * @returns {boolean}
 */
function appHideRoomOwner(c, snap, mg) {
  if (c.state.screen.screen !== 'game' || mg) return false;
  if (nativeMenuOf(c)?.isOpen?.() || minimapOf(c)?.isOpen?.() || quickSaveOwnsInput(c)) return false;
  if (!snap) return false;
  return typeof isRoomIdle === 'function' ? isRoomIdle(snap) : snap.wait == null;
}

/**
 * @param {any} state
 * @param {any} snap
 * @returns {boolean}
 */
function appHideTerminalClock(state, snap) {
  return state.screen.screen === 'game' && (snap?.wait === 'gameover' || snap?.wait === 'credits');
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function appHideLoaderClock(c, snap) {
  const live = c.state.session.session;
  return snap?.wait === 'loader' || live?.wait === 'loader'
    || snap?.pendingLoader != null || live?.pendingLoader != null
    || c.state.title.pendingNativeTitleReturn !== null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} flags
 * @returns {boolean}
 */
function appHideNonModalOwner(c, snap, flags) {
  const state = c.state;
  const live = state.session.session;
  if (state.screen.screen !== 'game' || !live || !snap) return false;
  if (flags.roomOwner || flags.terminalClock || flags.loaderClock) return false;
  if (snap.wait === 'blocked' || live.wait === 'blocked') return false;
  if (state.session.halt || state.secondary.secondary !== null) return false;
  return !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.() && !quickSaveOwnsInput(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} mg
 * @param {boolean} nonModalGameOwner
 * @returns {boolean}
 */
function appHideEventGasOwner(c, snap, mg, nonModalGameOwner) {
  if (!nonModalGameOwner || mg) return false;
  return snap.wait !== 'minigame' && c.state.session.session.wait !== 'minigame';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} miniCtx
 * @param {boolean} nonModalGameOwner
 * @returns {boolean}
 */
function appHideMiniGasOwner(c, snap, miniCtx, nonModalGameOwner) {
  if (!nonModalGameOwner) return false;
  const isMini = Boolean(miniCtx.mg) || snap.wait === 'minigame' || c.state.session.session.wait === 'minigame';
  return isMini && (!miniCtx.mg || miniCtx.miniActivePhase);
}

/**
 * Playtime pause policy for this Hide, gated per approved patch.
 * @param {any} c
 * @param {any} own
 * @returns {boolean}
 */
function appHidePlaytimeWanted(c, own) {
  // Approved ROP1-B65 (S17-V02): APK terminal Null callbacks count hidden time when playtime is running; pause running terminal playtime on hide while preserving Network_AfterHappyEnd's pause (S17-01, 0x573e8 / 0x3d6d8).
  // Approved ROP1-B77 (S19-10): the APK only paused playtime for roomOwner, counting hidden time in events/mini; the port pauses playtime for all game owners.
  // Approved ROP1-B80 (S21-03): APK pauses only the room; pause every live in-game owner (including pending LoadFrame) on hide, and leave pre-game splash, boot-loading screen and title untouched.
  // Approved ROP1-B112 (S01-V01, round 10): LoadFrame_SetElementFunc (0x4d4ec->0x4d528) installs MainFrame_Null (0x4d974) for Hide/Show so the APK counts hidden time while an in-game LoadFrame is pending; the port pauses a running playtime clock on Hide while keeping LoadFrame's gas timer running and already-paused happy-end playtime paused.
  if (own.roomOwner) return true;
  if (own.terminalClock && rop1PatchEnabled(c, 'ROP1-B65')) return true;
  if (own.loaderClock && (rop1PatchEnabled(c, 'ROP1-B112') || rop1PatchEnabled(c, 'ROP1-B80'))) return true;
  if (own.nonModalGameOwner && (rop1PatchEnabled(c, 'ROP1-B77') || rop1PatchEnabled(c, 'ROP1-B80'))) return true;
  // Patched mode pauses every running in-game clock, including blocked/owner
  // transitions; strict-original leaves only the native roomOwner pause.
  return rop1PatchEnabled(c, 'ROP1-B77') || rop1PatchEnabled(c, 'ROP1-B80');
}

/**
 * Resolve the complete Hide flags bag.
 * @param {any} c
 * @returns {any}
 */
function appHideFlags(c) {
  const state = c.state;
  const miniCtx = appHideMiniContext(c);
  const own = appHideOwnership(c, miniCtx);
  const wasRunning = state.timers.timerRun.running;
  const playtimeWasPaused = !(state.screen.screen === 'game' && state.session.session)
    || typeof state.timers.retainedNativePlaytimePaused !== 'boolean'
    || state.timers.retainedNativePlaytimePaused;
  const pausedPlaytime = !playtimeWasPaused && appHidePlaytimeWanted(c, own);
  if (pausedPlaytime) fireHidePlaytimePatches(c, own);
  // Approved ROP1-B108 (S21-01, round 9): EventMgr_OnMsgEvent (0x377f0) installs MainFrame_HideNotifySM (0x4e230) without GameFrame_TimerPause(1), charging hidden time; the port pauses a running EventMgr gas timer on Hide while preserving LoadFrame MainFrame_Null (0x4d4ec->0x4d528, 0x4d974).
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_HideNotify (0x53b50) omits GameFrame_TimerPause(1) (0x3d0cc) and charges hidden wall-clock time during popup -1; the port pauses an armed active-phase minigame gas timer on Hide while keeping LoadFrame MainFrame_Null and popup phases unchanged.
  const pausedGas = wasRunning && ((own.eventGasOwner && rop1PatchEnabled(c, 'ROP1-B108'))
    || (own.miniGasOwner && rop1PatchEnabled(c, 'ROP1-B121')));
  if (pausedGas && own.eventGasOwner && rop1PatchEnabled(c, 'ROP1-B108')) {
    rop1FirePatch(c, 'ROP1-B108', 'GameFrame_HideNotify:event-gas');
  }
  if (pausedGas && own.miniGasOwner && rop1PatchEnabled(c, 'ROP1-B121')) {
    rop1FirePatch(c, 'ROP1-B121', 'GameFrame_HideNotify:minigame-gas');
  }
  return {
    ...own,
    miniCtx,
    wasRunning,
    playtimeWasPaused,
    pausedPlaytime,
    pausedGas,
  };
}

/**
 * Telemetry for the Hide pause actually applied to each owner class.
 * @param {any} c
 * @param {any} own
 * @returns {void}
 */
function fireHidePlaytimePatches(c, own) {
  if (own.roomOwner) return;
  if (own.terminalClock) rop1FirePatch(c, 'ROP1-B65', 'GameFrame_HideNotify:terminal-playtime');
  if (own.loaderClock) rop1FirePatch(c, 'ROP1-B112', 'GameFrame_HideNotify:loader-playtime');
  rop1FirePatch(c, 'ROP1-B77', 'GameFrame_HideNotify:all-game-owners');
  rop1FirePatch(c, 'ROP1-B80', 'GameFrame_HideNotify:every-owner');
}

/**
 * Approved ROP1-B81: release only a held direction on hide so admitted
 * one-shot room keys survive Hide+Show.
 * @param {any} c
 * @returns {void}
 */
function clearHeldDirectionOnHide(c) {
  const input = c.state.session.session?.nativeCursorInput;
  const heldRawKey = input?.directionKeys?.currentRawKey;
  if (heldRawKey === -1 || heldRawKey === -2 || heldRawKey === -3 || heldRawKey === -4
    || heldRawKey === 50 || heldRawKey === 52 || heldRawKey === 54 || heldRawKey === 56) {
    input.releaseKey(heldRawKey, { force: true });
  }
}

/**
 * @param {any} c
 * @param {boolean} accumulate
 * @returns {void}
 */
function markPlaytimePausedForHide(c, accumulate) {
  const timers = c.state.timers;
  const wall = wallNow(c);
  if (accumulate && !timers.retainedNativePlaytimePaused && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true; // GameFrame_HideNotify 0x3d774
}

/**
 * @param {any} c
 * @returns {void}
 */
export function pauseTimerForAppHide(c) {
  if (packIdOf(c) !== 1) {
    pauseTimer(c);
    return;
  }
  if (c.state.timers.pendingAppTimerResume) {
    reconcileAppHideResume(c);
    return;
  }
  // Approved ROP1-B81 (S21-04): APK drops hidden key-up and retains direction; release only a held direction on hide so admitted one-shot room keys survive Hide+Show (GameFrame_HideNotify 0x3d768 / IsDirectionKey 0x3c43c).
  if (rop1PatchEnabled(c, 'ROP1-B81')) {
    rop1FirePatch(c, 'ROP1-B81', 'GameFrame_HideNotify:held-direction');
    clearHeldDirectionOnHide(c);
  }
  const flags = appHideFlags(c);
  if (flags.pausedPlaytime || flags.roomOwner) markPlaytimePausedForHide(c, true);
  if (flags.roomOwner || flags.pausedGas) pauseTimer(c, { preserveKeys: true });
  c.state.timers.pendingAppTimerResume = buildAppHideResume(c, flags);
}

/**
 * Reconcile a post-await owner transition delivered at HideNotify.
 * @param {any} c
 * @returns {void}
 */
function reconcileAppHideResume(c) {
  // S21-02: a busy-frame post-await owner transition (minimap / quicksave /
  // notebook OK) unpauses playtime after the early Hide-request bank.
  const frameDelivery = c?.runtime?.pack1FrameDelivery ?? c?.pack1FrameDelivery ?? null;
  const deliveringHide = frameDelivery?.delivering === 'hide';
  if (!deliveringHide) return;
  const flags = appHideFlags(c);
  if (flags.pausedPlaytime || flags.roomOwner) markPlaytimePausedForHide(c, false);
  if (flags.roomOwner || flags.pausedGas) pauseTimer(c, { preserveKeys: true });
  const prev = c.state.timers.pendingAppTimerResume;
  c.state.timers.pendingAppTimerResume = {
    ...prev,
    timer: c.state.timers.timerRun,
    wasRunning: prev.wasRunning || flags.wasRunning,
    roomOwner: flags.roomOwner,
    pausedGas: Boolean(prev.pausedGas || flags.pausedGas),
    terminalClock: prev.terminalClock,
    playtimeWasPaused: Boolean(prev.playtimeWasPaused && flags.playtimeWasPaused),
    pausedPlaytime: Boolean(prev.pausedPlaytime || flags.pausedPlaytime),
  };
}

/**
 * @param {any} c
 * @param {any} flags
 * @returns {any}
 */
function buildAppHideResume(c, flags) {
  const state = c.state;
  return {
    session: state.session.session,
    request: state.session.request,
    timer: state.timers.timerRun,
    wasRunning: flags.wasRunning,
    roomOwner: flags.roomOwner,
    pausedGas: flags.pausedGas,
    terminalClock: flags.terminalClock,
    playtimeWasPaused: flags.playtimeWasPaused,
    pausedPlaytime: flags.pausedPlaytime,
    mini: flags.miniCtx.mini,
    miniOwner: flags.miniCtx.mg ?? null,
    controller: flags.miniCtx.miniCtl,
    miniSession: flags.miniCtx.miniSession,
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resumeTimerAfterAppShow(c) {
  if (packIdOf(c) !== 1) {
    resumeTimer(c);
    return;
  }
  const owner = c.state.timers.pendingAppTimerResume;
  c.state.timers.pendingAppTimerResume = null;
  if (!owner || owner.session !== c.state.session.session
    || owner.request !== c.state.session.request || c.state.screen.screen !== 'game') return;
  resumeShowPlaytime(c, owner);
  const miniCtx = appHideMiniContext(c);
  if (owner.timer !== c.state.timers.timerRun && !owner.mini) return;
  if (!showMiniIdentityCurrent(c, owner, miniCtx)) return;
  if (owner.roomOwner || owner.pausedGas) resumeShowGas(c, owner, miniCtx);
  reserveShowCadence(c);
}

/**
 * Approved ROP1-B65 / B77 / B80 / B112 playtime resume.
 * @param {any} c
 * @param {any} owner
 * @returns {void}
 */
function resumeShowPlaytime(c, owner) {
  const timers = c.state.timers;
  // Approved ROP1-B112 (S01-V01, round 10): LoadFrame MainFrame_Null (0x4d974) omits GameFrame_PlaytimePause(0) (0x3d6d8); the port resumes a pending in-game LoadFrame's playtime clock on Show only when this Hide paused it.
  // Approved ROP1-B65 / ROP1-B77 (S19-10) / ROP1-B80 (S17-01): room Show
  // unpauses playtime (0x3d758), while terminal, pending LoadFrame and other
  // non-room owners (MainFrame_Null 0x4d974) resume only when this hide paused
  // them, keeping Network_AfterHappyEnd (0x573e8) paused across sky and credits.
  if (!(owner.roomOwner || owner.pausedPlaytime)) return;
  if (typeof timers.retainedNativePlaytimePaused !== 'boolean') return;
  const wall = wallNow(c);
  if (timers.retainedNativePlaytimePaused) timers.retainedNativePlaytimeAnchor = wall;
  timers.retainedNativePlaytimePaused = false;
  timers.lastPlaytimeTick = wall;
  timers.pendingCheckpointPlaytimeResume = null; // GameFrame_ShowNotify 0x3d758
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {boolean}
 */
function showMiniIdentityCurrent(c, owner, miniCtx) {
  if (owner.mini && (owner.mini !== miniCtx.mg || owner.controller !== miniCtx.miniCtl
    || owner.miniSession !== miniCtx.miniSession || Boolean(miniCtx.miniCtl?.destroyed))) return false;
  if (owner.miniOwner === miniCtx.mg && miniCtx.mg && typeof miniCtx.mg.miniPaused === 'boolean'
    && miniCtx.miniPopup !== undefined && miniCtx.miniPopup !== -1) {
    miniCtx.mg.miniPaused = true;
  }
  return !owner.miniOwner || (
    owner.miniOwner === miniCtx.mg
    && owner.controller === miniCtx.miniCtl
    && !miniCtx.miniCtl?.destroyed && !miniCtx.miniCtl?.finished && miniCtx.miniCtl?.ready !== false
    && miniCtx.mg?.miniPaused !== true
    && (miniCtx.miniPopup === undefined || miniCtx.miniPopup === -1)
  );
}

/**
 * Approved ROP1-B108 / B121 gas resume on Show.
 * @param {any} c
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {void}
 */
function resumeShowGas(c, owner, miniCtx) {
  const state = c.state;
  // Approved ROP1-B108 (S21-01, round 9): MainFrame_ShowNotifySM (0x4e228) omits GameFrame_TimerPause(0); the port resumes an EventMgr gas timer on Show only when this Hide paused it.
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_ShowNotify (0x53b08) omits GameFrame_TimerPause(0) until MiniGame_Render (0x55094); the port resumes an active-phase minigame gas timer on Show when this Hide paused it.
  const canResumeMiniGas = miniGasCanResume(owner, miniCtx);
  if (!(owner.roomOwner || (owner.pausedGas && owner.timer === state.timers.timerRun && canResumeMiniGas))) return;
  if (owner.pausedGas && !owner.roomOwner) {
    if (owner.miniOwner) rop1FirePatch(c, 'ROP1-B121', 'GameFrame_ShowNotify:resume-minigame-gas');
    else rop1FirePatch(c, 'ROP1-B108', 'MainFrame_ShowNotifySM:resume-event-gas');
  }
  const beforeResume = state.timers.timerRun;
  if (owner.miniOwner && miniCtx.mg?.miniPaused === undefined) resumeTimer(c, { allowActiveMini: true });
  else resumeTimer(c);
  carryResumedShowKeys(c, beforeResume);
}

/**
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {boolean}
 */
function miniGasCanResume(owner, miniCtx) {
  if (!owner.miniOwner) return true;
  return owner.miniOwner === miniCtx.mg
    && owner.controller === miniCtx.miniCtl
    && !miniCtx.miniCtl?.destroyed && !miniCtx.miniCtl?.finished && miniCtx.miniCtl?.ready !== false
    && miniCtx.mg?.miniPaused !== true
    && (miniCtx.miniPopup === undefined || miniCtx.miniPopup === -1);
}

/**
 * ShowNotify 0x3d748, like HideNotify, preserves the admitted raw key.
 * @param {any} c
 * @param {any} beforeResume
 * @returns {void}
 */
function carryResumedShowKeys(c, beforeResume) {
  const state = c.state;
  if (state.menu.pendingNativeMenuOpen?.timer === beforeResume) {
    state.menu.pendingNativeMenuOpen = { ...state.menu.pendingNativeMenuOpen, timer: state.timers.timerRun };
  }
  if (state.quicksave.pendingNativeQuickSave?.timer === beforeResume) {
    state.quicksave.pendingNativeQuickSave = { ...state.quicksave.pendingNativeQuickSave, timer: state.timers.timerRun };
  }
}

/**
 * MyTimer_setTimer 0x56818 re-arms 30 ms; approved B19/B68/B76/B79 keep the
 * returning owner's selected period instead of forcing the menu 20 fps.
 * @param {any} c
 * @returns {void}
 */
function reserveShowCadence(c) {
  const state = c.state;
  const timer = packIdOf(c) === 1 && frameLoopOf(c) ? (frameLoopOf(c).nativeTimer ??= { epoch: 0, busy: false }) : null;
  if (!timer) return;
  const hasReservation = timer.scheduledShowTick !== undefined
    || (timer.showAdmission === true && typeof timer.deadline === 'number');
  if (hasReservation) return;
  const schedNow = packIdOf(c) === 1 && gameTouchClockOf(c) ? (/** @type {any} */ (gameTouchClockOf(c)))() : rop1WallNow(c);
  const selectedPeriod = typeof state.options.gameTickMs === 'number' ? state.options.gameTickMs : 50;
  state.timers.lastTick = schedNow + 30 - selectedPeriod;
  timer.epoch += 1;
  timer.deadline = schedNow + 30;
  timer.showAdmission = true;
  applyShowCadencePeriod(c, timer, selectedPeriod, schedNow);
}

/**
 * Approved ROP1-B19/B68/B76/B79: preserve the hidden owner's cadence.
 * @param {any} c
 * @param {any} timer
 * @param {number} selectedPeriod
 * @param {number} schedNow
 * @returns {void}
 */
function applyShowCadencePeriod(c, timer, selectedPeriod, schedNow) {
  // Approved ROP1-B19 (S06-06): MyTimer_setTimer 0x56864 forces 20fps on every owner; keep the hidden owner's cadence.
  // Approved ROP1-B68 (S18-03, S21-02, S06-06, S19-09): MyTimer_setTimer 0x56848
  // tails into MyTimer_setFrameRateMenu 0x56760 (r0=0x14) and overwrites every
  // owner with 20fps. Keep the period the owner already runs; only a timer this
  // Show had to create is armed from the selected owner state.
  // Approved ROP1-B76 (S19-09): the APK overwrites the active rate with 50ms on resume; the port preserves the returning owner's selected period.
  // Approved ROP1-B79 (S21-02): APK Show forces 50ms; retain the current owner's selected period.
  const preserve = ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79']
    .some((id) => rop1PatchEnabled(c, id));
  if (!preserve) {
    // Native MyTimer_setTimer 0x56848 tails into MyTimer_setFrameRateMenu
    // 0x56760 (r0=0x14) and overwrites every owner with 20 fps.
    timer.period = 50;
    timer.scheduledShowTick = schedNow;
    return;
  }
  for (const id of ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79']) {
    if (rop1PatchEnabled(c, id)) rop1FirePatch(c, id, 'MainFrame_ShowNotify:preserve-cadence');
  }
  if (typeof timer.period !== 'number') {
    const menuCadence = c.state.screen.screen !== 'game' || nativeMenuOf(c)?.isOpen?.() === true
      || (c.state.session.session?.pendingLoader?.kind === 6
        && (c.state.session.session.pendingLoader.reason === 'new-game'
          || c.state.session.session.pendingLoader.reason === 'checkpoint-load'));
    timer.period = menuCadence ? 50 : selectedPeriod;
  }
  timer.scheduledShowTick = schedNow;
}
