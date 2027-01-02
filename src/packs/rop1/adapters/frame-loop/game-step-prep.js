// @ts-check
/**
 * Pack-1 (`검은방`) frame-loop lane — one Process tick: step state, pending-owner validation and room-input service.
 *
 * Extracted from `../frame-loop.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { GameHaltError } from '../../application/vm.js';
import { rop1WallNow } from '../state.js';
import {
  patchOn,
  firePatch,
  hostState,
  laneApi,
  callLane,
  screenBucket,
  timersBucket,
  menuBucket,
  quicksaveBucket,
  sessionOf,
  requestOf,
  screenOf,
  pausedOf,
  haltOf,
  nativeMenuIsOpen,
  minimapOf,
  minimapIsOpen,
  paintBusy,
  monotonicNow,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * GameStep: one Process + composed Render
 * ------------------------------------------------------------------ */

/**
 * Reset the shared portrait tracker (created by the dialogue lane).
 * @param {any} c
 * @returns {void}
 */
export function resetPortraits(c) {
  const portraits = c?.runtime?.portraits ?? c?.ports?.portraits ?? null;
  if (portraits && typeof portraits.reset === 'function') {
    try {
      portraits.reset();
    } catch {
      /* expected: a detached portrait tracker may reject a reset */
    }
  }
}

/**
 * @param {any} errorDetail
 * @returns {any}
 */
export function wrapHaltError(errorDetail) {
  return new GameHaltError({ ...(errorDetail ?? {}), message: errorDetail?.message });
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
export function pauseGameStep(c, error, token) {
  callLane(c, 'pauseWithBoundary', error, token);
}

/**
 * @param {any} c
 * @param {any} token
 * @returns {any}
 */
export function createStepState(c, token) {
  return {
    c,
    token,
    session: sessionOf(c),
    tickSession: sessionOf(c),
    snap: null,
    miniLoaderAtTickStart: null,
    effects: [],
    loaderBoundary: null,
    loaderRetired: false,
    nativeDialogueServiced: false,
    dialogueAtTickStart: null,
    eventAtTickStart: null,
    dialogueServiceAtTickStart: 0,
    choiceResume: null,
    replacedEvent: false,
    choiceOwner: hostState(c)?.choice?.choiceOwner ?? null,
    choiceMenuOpen: null,
  };
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {boolean}
 */
export function ensureMiniLoaderOwns(c, token, snap) {
  const session = sessionOf(c);
  const mini = hostState(c)?.minigame;
  // snapshot() clones pendingLoader, so identity checks must use the live session.
  const miniLoader = session?.gamePack?.id === 1 && session.pendingLoader?.kind === 8
    ? session.pendingLoader : null;
  if (!miniLoader) return true;
  const owner = mini?.miniLoaderOwner;
  if (owner?.session === session && owner.request === token && owner.mapId === snap.mapId
    && owner.mapId === miniLoader.originMapId && owner.miniId === miniLoader.miniId
    && owner.loader === miniLoader) return true;
  pauseGameStep(c, new GameHaltError({ message: '미니게임 로더의 세션/요청 소유권이 만료되었습니다.' }), token);
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function roomControlIdle(c) {
  return !pausedOf(c) && !haltOf(c) && !hostState(c)?.minigame?.mg
    && hostState(c)?.secondary?.secondary === null
    && !nativeMenuIsOpen(c) && !minimapIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @param {any} snap
 * @returns {boolean}
 */
export function menuOpenOwnerCurrent(c, owner, token, snap) {
  const session = sessionOf(c);
  return owner?.session === session && owner.request === token
    && owner.timer === timersBucket(c).timerRun && owner.mapId === snap.mapId
    && session?.gamePack?.id === 1 && screenOf(c) === 'game' && isRoomIdle(snap)
    && snap.cursorCameraTarget == null && roomControlIdle(c);
}

/**
 * GameFrame_Process resumes before key/player/event processing
 * (0x3dde4..0x3dde8 -> 0x3dd74). An edge input can already have reserved a
 * loader before this tick; its same-owner receipt survives.
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {{ quickOpenOwner: any, quickOpenPending: boolean, menuOpenOwner: any, menuOpenPending: boolean }}
 */
export function validatePendingOwners(c, token, snap) {
  const quickOpenOwner = hostState(c)?.quicksave?.pendingNativeQuickSave ?? null;
  const quickCurrent = laneApi(c, 'pendingQuickSaveIsCurrent')
    ? callLane(c, 'pendingQuickSaveIsCurrent', quickOpenOwner, token) === true
    : false;
  const quickCameraMotion = laneApi(c, 'pendingQuickSaveIsCurrent')
    && callLane(c, 'pendingQuickSaveIsCurrent', quickOpenOwner, token, true) === true;
  quicksaveBucket(c).pendingNativeQuickSave = quickOpenOwner != null && !quickCurrent
    && snap.cursorCameraTarget != null && quickCameraMotion ? quickOpenOwner : null;
  const menu = hostState(c)?.menu ?? {};
  const menuOpenOwner = menu.pendingNativeMenuOpen ?? null;
  const menuOpenPending = menuOpenOwnerCurrent(c, menuOpenOwner, token, snap);
  menu.pendingNativeMenuOpen = menuOpenOwner != null && !menuOpenPending
    && menuOpenOwner.session === sessionOf(c) && menuOpenOwner.request === token
    && menuOpenOwner.timer === timersBucket(c).timerRun && menuOpenOwner.mapId === snap.mapId
    && isRoomIdle(snap) && snap.cursorCameraTarget != null ? menuOpenOwner : null;
  return { quickOpenOwner, quickOpenPending: quickCurrent, menuOpenOwner, menuOpenPending };
}

/**
 * Only GameFrame_Process0x3dde4 resumes gas. EventMgr_OnMsgEvent0x37810
 * installs Null Process; its Render ticks must retain a hotspot's pause.
 * @param {any} c
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
export function resumeRoomGasTimer(c, snap, pending) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  const idleRoom = session?.gamePack?.id === 1 && isRoomIdle(snap) && !timers.timerRun.running
    && (timers.timerRun.remainingMs > 0 || timers.timerRun.minutes > 0)
    && !pausedOf(c) && !hostState(c)?.minigame?.mg && !nativeMenuIsOpen(c)
    && callLane(c, 'quickSaveOwnsInput') !== true
    && callLane(c, 'frameErrorOwnsGameplay') !== true
    && snap.wait !== 'loader' && snap.pendingMapId == null;
  if (!idleRoom) return;
  callLane(c, 'resumeTimer');
  if (menuBucket(c).pendingNativeMenuOpen === pending.menuOpenOwner && pending.menuOpenOwner != null) {
    menuBucket(c).pendingNativeMenuOpen = { ...pending.menuOpenOwner, timer: timers.timerRun };
  }
  if (quicksaveBucket(c).pendingNativeQuickSave === pending.quickOpenOwner && pending.quickOpenOwner != null) {
    quicksaveBucket(c).pendingNativeQuickSave = { ...pending.quickOpenOwner, timer: timers.timerRun };
  }
  if (timers.timerRun.running) timers.pendingRoomTimerResume = null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {{ pending: boolean, playtime: boolean }} menuResume
 * @returns {void}
 */
export function resumeRoomPlaytime(c, snap, menuResume) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  const pack1 = session?.gamePack?.id === 1;
  if (menuResume.playtime && roomControlIdle(c)) {
    // Native GameFrame_Process 0x3ddd8 resumes playtime with ONE
    // MC_knlCurrentTime sample via PlaytimePause(0) at 0x3d708.
    if (!(pack1 && timers.retainedNativePlaytimePaused)) {
      timers.lastPlaytimeTick = pack1 ? Math.trunc(monotonicNow(c)) : rop1WallNow(c);
    }
    timers.pendingRoomTimerResume = null;
  }
  if (!pack1 || (!isRoomIdle(snap) && !menuResume.pending) || !roomControlIdle(c)) return;
  if (timers.retainedNativePlaytimePaused) {
    timers.retainedNativePlaytimeAnchor = Math.trunc(monotonicNow(c));
    timers.lastPlaytimeTick = timers.retainedNativePlaytimeAnchor;
  }
  timers.retainedNativePlaytimePaused = false;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} snap
 * @returns {void}
 */
export function resumeCheckpointPlaytime(c, token, snap) {
  const timers = timersBucket(c);
  const checkpointResume = timers.pendingCheckpointPlaytimeResume;
  if (checkpointResume?.session !== sessionOf(c) || checkpointResume.request !== token) return;
  if (sessionOf(c)?.gamePack?.id !== 1 || !isRoomIdle(snap) || !roomControlIdle(c)) return;
  // GameFrame_Process @0x3dd78..0x3dddc resumes on the NEXT Process
  // after C0's retiring Render, charging none of the paused interval.
  timers.lastPlaytimeTick = Math.trunc(monotonicNow(c));
  timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
export function resumeGameClocks(c, token, snap, pending) {
  const timers = timersBucket(c);
  const resumeOwner = timers.pendingRoomTimerResume;
  const menuReturnPending = resumeOwner?.session === sessionOf(c) && resumeOwner.request === token
    && resumeOwner.timer === timers.timerRun;
  if (resumeOwner && !menuReturnPending) timers.pendingRoomTimerResume = null;
  resumeRoomGasTimer(c, snap, pending);
  resumeRoomPlaytime(c, snap, {
    pending: menuReturnPending,
    playtime: menuReturnPending && resumeOwner.playtime === true,
  });
  resumeCheckpointPlaytime(c, token, snap);
}

/**
 * Approved ROP1-B132 (S18-01, round 14): the APK omitted
 * GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap
 * is open so minimap dwell is excluded. Strict-original keeps playtime
 * running through minimap dwell.
 * @param {any} c
 * @param {boolean} opened
 * @returns {void}
 */
export function noteMinimapPlaytimeOpen(c, opened) {
  if (!opened || sessionOf(c)?.gamePack?.id !== 1) return;
  // Approved ROP1-B132 (S18-01, round 14): the APK omitted GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap is open so minimap dwell is excluded.
  if (!patchOn(c, 'ROP1-B132')) return;
  const timers = timersBucket(c);
  const wall = Math.trunc(monotonicNow(c));
  if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true;
  firePatch(c, 'ROP1-B132', 'gameStep:minimap-playtime-pause', { wall });
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @param {any} pending
 * @returns {void}
 */
export function openPendingOwners(c, token, snap, pending) {
  const session = sessionOf(c);
  const timers = timersBucket(c);
  if (pending.quickOpenPending) {
    // This same Process admitted the old timer identity before its own
    // resume. Preserve native timer -> playtime -> key/open ordering.
    session?.nativeCursorInput?.takeKey();
    callLane(c, 'processQuickSaveOpen', token, { ...pending.quickOpenOwner, timer: timers.timerRun });
  }
  if (!pending.menuOpenPending) return;
  // Native Process continues Cursor_procCursor/procCamera after KeyProcess.
  session?.nativeCursorInput?.takeKey();
  if (pending.menuOpenOwner.kind === 'minimap') {
    const opened = minimapOf(c)?.open?.({ paint: false });
    noteMinimapPlaytimeOpen(c, opened);
    return;
  }
  callLane(c, 'commitNativeMenuOpen', pending.menuOpenOwner.tab, false, false);
}

/**
 * EventMgr_Render checks its stored point before tickEvent/tickTextBox
 * (0x39744 -> 0x396a8). renderGame below is already after that service.
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {void}
 */
export function handleNativeEventPoint(c, token, snap) {
  const session = sessionOf(c);
  const point = session?.nativeEventPoint;
  if (!point) return;
  const current = point.request === token && point.mapId === snap.mapId && point.run === session.game
    && !isRoomIdle(snap) && !['loader', 'select', 'minigame', 'gameover', 'credits', 'blocked'].includes(snap.wait);
  if (!current) {
    session.nativeEventPoint = null;
    return;
  }
  if (paintBusy(c)) return;
  // MainFrame_setTouchPoint 0x4df20/0x4df24 latches before hit testing;
  // EventMgr_checkTouchPoint 0x357b4/0x357b8 clears it after one dispatch.
  session.nativeEventPoint = null;
  // S06-01 follow-up: the opcode-20 yield frame follows the painter —
  // drawn only for the pending, non-retired kept choice textbox.
  const zoneSnap = session.snapshot();
  const pendingYieldTextbox = session?.gamePack?.id === 1 && zoneSnap.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && zoneSnap.dialogue != null;
  const pagesCache = screenBucket(c).pagesCache;
  const retiredYieldTextbox = pendingYieldTextbox && pagesCache != null
    && pagesCache.textbox === session.dialogue && pagesCache.nativeTextboxRetired === true;
  const verdict = callLane(c, 'eventZoneTapDecision', point, zoneSnap, 1, {
    yieldSkipDrawn: Boolean(pendingYieldTextbox && !retiredYieldTextbox),
  });
  if (verdict === 'dismiss-popup') callLane(c, 'dismissPopupOfType', snap.popup?.type ?? 2);
  else if (verdict === 'start-skip') session.setSkipEvent(true);
  else if (verdict !== 'consume') callLane(c, 'advanceInput');
}

/**
 * @param {any} c
 * @param {any} token
 * @param {any} snap
 * @returns {void}
 */
export function serviceRoomInputs(c, token, snap) {
  // The cursor lane reports whether a queued key actually reached room
  // direction/command processing in this call; only that delivery can
  // have opened an event (an immediate investigation) and changed the
  // session state since the pre-tick snapshot.
  const cursorDelivered = callLane(c, 'processNativeCursorInput') === true;
  const session = sessionOf(c);
  // Native room-BGM eligibility is the live state after that delivery:
  // opening an event postpones the same-index reload reserve until a
  // genuinely idle room Process, instead of consuming it behind the new
  // dialogue. Pay for the fresh snapshot only on a delivered Pack-1 idle
  // room (the one case whose eligibility can drop); every other tick —
  // no input queued, event-owned, or another pack — keeps the pre-tick
  // snapshot, so idle ticks never snapshot redundantly.
  let liveSnap = snap;
  if (cursorDelivered && session?.gamePack?.id === 1 && isRoomIdle(snap)
    && typeof session.snapshot === 'function') {
    const fresh = session.snapshot();
    if (fresh && typeof fresh === 'object') liveSnap = fresh;
  }
  if (session?.gamePack?.id === 1 && liveSnap?.wait !== 'loader') {
    const roomProcess = isRoomIdle(liveSnap);
    callLane(c, 'serviceNativeMapBgm', token, roomProcess);
    // A room input can install EventMgr before this frame's Render.
    if (roomProcess && session.wait !== null && session.wait !== 'loader') {
      callLane(c, 'serviceNativeMapBgm', token);
    }
  }
  if (session?.gamePack?.id === 1) handleNativeEventPoint(c, token, snap);
  if (session?.gamePack?.id === 1) callLane(c, 'consumeNativeChoicePoint');
}

/**
 * GMenuFrame_OnMsgGameMenu(1) 0x3b2b8 -> GMenuFrame_SetElementFunc 0x3af28
 * only installs GMenuFrame_Render 0x3b484 for the next 50 ms tick; state side
 * effects stay on the tap tick; only the first composition moves.
 * @param {any} c
 * @param {any} token
 * @param {any} tickSession
 * @param {any} choiceMenuOpen
 * @returns {(() => void) | null}
 */
export function makeChoiceMenuCommit(c, token, tickSession, choiceMenuOpen) {
  if (choiceMenuOpen === null) return null;
  return () => {
    const owner = hostState(c)?.choice?.choiceOwner;
    if (choiceMenuOpen.request !== token || token !== requestOf(c)
      || c?.gate?.isCurrent?.(token) !== true || sessionOf(c) !== tickSession || haltOf(c)
      || screenOf(c) !== 'game' || nativeMenuIsOpen(c)
      || owner?.session !== sessionOf(c) || owner?.id !== choiceMenuOpen.ownerId) return;
    let phase = null;
    try {
      phase = owner.controller.snapshot().phase;
    } catch {
      phase = null;
    }
    if (phase !== 9) return;
    callLane(c, 'commitNativeMenuOpen', choiceMenuOpen.tab, choiceMenuOpen.refMode, false);
  };
}
