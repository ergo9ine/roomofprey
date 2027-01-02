// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — serialized `renderGame` entry, effects host and the lane installer.
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { GameHaltError } from '../../application/vm.js';
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import {
  ROOM_PAINT_LANES,
  nativeTitleFrameLoadOwner,
  hostState,
  packIdOf,
  hostOwner,
  seamFn,
  callLane,
  notifyVia,
  paintOwnerOf,
  portraitsOf,
  placedSpritesOf,
  childItemsFor,
  fetchJsonFor,
  nativeUseDataForSession,
  cursorForSnapshot,
  popupForSnapshot,
  pack1InputLiveVia,
} from './shared.js';
import {
  pauseWithBoundary,
  queueNativeFrameLoadFor,
  nativeFrameLoadBarrierFor,
  clearNativeFrameLoadFor,
  awaitNativeFrameLoadFor,
  dropStaleNativeFrameLoadFor,
  preflightNativeTimerStripFor,
  preflightNativeMapLoadFor,
  preflightNativeCursorLoadFor,
  nativeFrameLoadOwnerFor,
} from './frame-load.js';
import {
  buildSceneState,
  roomPaintBarrierReady,
  buildSceneForPaint,
  resolveRoomPaintEntry,
  createRoomPaintContext,
} from './paint-entry.js';
import { processEffectsFor } from './effects.js';
import {
  installCursorPaintCallback,
  paintQuickSaveRoomFrame,
  paintMenuRoomFrame,
} from './quicksave-menu-paint.js';
import { paintRoomComposition } from './choice-paint.js';

/**
 * Run queued UI actions that arrived while the paint was in flight.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function drainPendingRoomActions(c, token) {
  const state = hostState(c);
  if (c.gate?.isCurrent?.(token) !== true || state.session.halt || state.input.pendingActions.length === 0) return;
  const queued = state.input.pendingActions;
  state.input.pendingActions = [];
  for (const action of queued) {
    if (c.gate?.isCurrent?.(token) !== true || state.session.halt) break;
    if (packIdOf(c) === 1 && pack1InputLiveVia(c) !== true) continue;
    const owned = callLane(c, 'takeOwnedAction', action);
    if (!owned) continue;
    try {
      owned.thunk(state.session.request);
    } catch (error) {
      if (/** @type {any} */ (error)?.isHaltBoundary === true || error instanceof GameHaltError) {
        pauseWithBoundary(error, state.session.request, c);
        break;
      }
      notifyVia(c, `${owned.label} 실패: ${/** @type {any} */ (error).message}`);
    }
  }
  state.chrome.lastPanelSig = null;
  if (c.gate?.isCurrent?.(token) && !state.session.halt) callLane(c, 'syncChrome');
}

/**
 * Latest-selection barrier for non-pack1 menu paints dropped as busy.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function maybeRetryMenuPaint(c, token) {
  const state = hostState(c);
  if (packIdOf(c) === 1) return;
  if (c.gate?.isCurrent?.(token) !== true || state.session.halt || !state.menu.menuRepaintWanted) return;
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true || paintOwnerOf(c).busy()) return;
  const want = state.menu.menuRepaintWanted;
  state.menu.menuRepaintWanted = null;
  if (nativeMenu.snapshot().epoch === want.epoch) renderGameFor(c, state.session.request, null, false);
}

/**
 * A prior frame is busy: remember the newest wanted menu revision.
 * @param {any} c
 * @returns {void}
 */
export function noteWantedMenuPaint(c) {
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true) return;
  const snap = nativeMenu.snapshot();
  hostState(c).menu.menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
}

/**
 * Serialize paint with input: only one paint owns the flag, released solely
 * by its own owner generation.
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} menuReturnPaint
 * @returns {any | null}
 */
export function beginOwnedRoomPaint(c, token, scheduledCursorRender, menuReturnPaint) {
  const paintOwner = paintOwnerOf(c);
  if (!paintOwner.begin(token)) {
    noteWantedMenuPaint(c);
    return null; // another paint owns the flag; queued input stays pending
  }
  if (packIdOf(c) === 1 && scheduledCursorRender && !menuReturnPaint) {
    hostState(c).menu.menuRepaintWanted = null;
  }
  return paintOwner;
}

/**
 * @param {any} c
 * @param {any} paintedSession
 * @param {any} sceneState
 * @param {boolean} scheduledCursorRender
 * @returns {any | null}
 */
export function cursorPaintForFrame(c, paintedSession, sceneState, scheduledCursorRender) {
  if (!paintedSession?.nativeCursorInput) return null;
  const receipt = seamFn(c, 'nativeCursorPaintReceipt');
  return receipt ? receipt(sceneState, scheduledCursorRender) ?? null : null;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {boolean} scheduledCursorRender
 * @param {any} entry
 * @param {any} sceneState
 * @param {boolean} menuHolds
 * @returns {any}
 */
export function buildFramePaintContext(c, token, scheduledCursorRender, entry, sceneState, menuHolds) {
  const state = hostState(c);
  const paintedSession = state.session.session;
  const roomTimerPaint = callLane(c, 'beginRoomTimerPaint', {
    session: paintedSession,
    token,
    sceneState,
    scheduledCursorRender,
    lastSnap: state.session.lastSnap,
  }) ?? null;
  const quickHolds = callLane(c, 'quickSaveOwnsInput') === true;
  const quickAtPaint = quickHolds && state.quicksave.quickSaveState ? { ...state.quicksave.quickSaveState } : null;
  const covered = sceneState.map && !sceneState.map.covered;
  return createRoomPaintContext(c, {
    token,
    scheduledCursorRender,
    menuHolds,
    menuReturnPaint: entry.menuReturnPaint,
    nativeQuickSaveFrame: entry.nativeQuickSaveFrame === true,
    paintedSession,
    sceneState,
    roomTimerPaint,
    quickHolds,
    quickAtPaint,
    cursorPaint: cursorPaintForFrame(c, paintedSession, sceneState, scheduledCursorRender),
    paintedFace: sceneState.face !== null,
    paintedAdvances: Array.isArray(sceneState.placedAdvances) ? sceneState.placedAdvances : [],
    paintedMapEffect: covered ? (sceneState.map.mapEffect ?? null) : null,
  });
}

/**
 * Serialized frame renderer (native GameFrame_Render / EventMgr_Render /
 * GMenuFrame_Render / QuikSave_Render host side).
 * @param {any} c
 * @param {number} token
 * @param {any} [textboxServiceReceipt]
 * @param {boolean} [scheduledCursorRender]
 * @returns {Promise<void>}
 */
export async function renderGameFor(c, token, textboxServiceReceipt = null, scheduledCursorRender = false) {
  if (!(await roomPaintBarrierReady(c, token))) return;
  const entry = resolveRoomPaintEntry(c, token, textboxServiceReceipt, scheduledCursorRender);
  if (!entry.proceed) return;
  let sceneState;
  try {
    sceneState = buildSceneForPaint(c, scheduledCursorRender, entry.nativeQuickSaveFrame === true);
  } catch (error) {
    pauseWithBoundary(error, token, c);
    return;
  }
  const paintOwner = beginOwnedRoomPaint(c, token, scheduledCursorRender, entry.menuReturnPaint);
  if (!paintOwner) return;
  const menuHolds = hostOwner(c, 'nativeMenu')?.isOpen?.() === true;
  if (menuHolds && callLane(c, 'nativeMenuArtAvailable') === false) {
    // Required original art must load or fail clearly: preserve the previous
    // frame and never claim an incomplete menu as painted.
    paintOwner.finish(token);
    pauseWithBoundary(new Error('원작 수첩 자료(p/RMGM·s/RCNO 등)가 없어 메뉴를 그릴 수 없습니다.'), token, c);
    return;
  }
  const ctx = buildFramePaintContext(c, token, scheduledCursorRender, entry, sceneState, menuHolds);
  installCursorPaintCallback(c, ctx);
  let tailAllowed = true;
  try {
    if (ctx.quickHolds && ctx.quickAtPaint) tailAllowed = await paintQuickSaveRoomFrame(c, ctx);
    else if (menuHolds) tailAllowed = await paintMenuRoomFrame(c, ctx);
    else tailAllowed = await paintRoomComposition(c, ctx);
  } catch (error) {
    paintOwner.finish(token);
    if (c.gate?.isCurrent?.(token) !== true) return;
    pauseWithBoundary(error, token, c);
    return;
  }
  if (!tailAllowed) return;
  drainPendingRoomActions(c, token);
  maybeRetryMenuPaint(c, token);
}

// ---------------------------------------------------------------------------
// Installer
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {any}
 */
export function effectsHostFor(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.effectsHost ??= {
    playBg() {},
    playEffect() {},
    notify: (/** @type {any} */ message) => notifyVia(c, message),
  };
  return runtime.effectsHost;
}

/**
 * Install the room-paint lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function installRop1RoomPaintLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy ?? c.policy ?? null });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  ROOM_PAINT_LANES.set(c, c);
  const paintOwner = paintOwnerOf(c);
  portraitsOf(c);
  placedSpritesOf(c);
  const effectsHost = effectsHostFor(c);
  try { c.renderer?.setEffectsHost?.(effectsHost); } catch { /* expected: detached renderers may reject the host seam */ }
  registerRop1LaneApi(c, {
    paintOwner: () => paintOwner,
    paintOwnerBusy: () => paintOwner.busy(),
    isPaintBusy: () => paintOwner.busy(),
    paintOwnerIsOwner: (/** @type {any} */ owner) => paintOwner.isOwner(owner),
    nativeUseDataForSession: () => nativeUseDataForSession(c),
    fetchJson: (/** @type {any} */ path) => fetchJsonFor(c, path),
    childItems: (/** @type {any} */ recordName) => childItemsFor(c, recordName),
    nativeTitleFrameLoadOwner: () => nativeTitleFrameLoadOwner,
    nativeFrameLoadOwner: () => nativeFrameLoadOwnerFor(c),
    effectsHost: () => effectsHost,
    cursorForSnapshot: (/** @type {any} */ snap, /** @type {any} */ sceneLayout) => cursorForSnapshot(snap, sceneLayout, c),
    buildSceneState: (/** @type {any} */ snap, /** @type {any} */ options) => buildSceneState(snap, options, c),
    popupForSnapshot: (/** @type {any} */ popup, /** @type {any} */ snap) => popupForSnapshot(popup, snap, c),
    pauseWithBoundary: (/** @type {any} */ error, /** @type {any} */ token) => pauseWithBoundary(error, token, c),
    queueNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token, /** @type {any} */ task, /** @type {any} */ opts) => queueNativeFrameLoadFor(c, sessionRef, token, task, opts),
    nativeFrameLoadBarrier: (/** @type {any} */ sessionRef, /** @type {any} */ token) => nativeFrameLoadBarrierFor(c, sessionRef, token),
    clearNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => clearNativeFrameLoadFor(c, sessionRef, token),
    awaitNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => awaitNativeFrameLoadFor(c, sessionRef, token),
    dropStaleNativeFrameLoad: (/** @type {any} */ sessionRef, /** @type {any} */ token) => dropStaleNativeFrameLoadFor(c, sessionRef, token),
    preflightNativeTimerStrip: () => preflightNativeTimerStripFor(c),
    preflightNativeMapLoad: (/** @type {any} */ mapId) => preflightNativeMapLoadFor(c, mapId),
    preflightNativeCursorLoad: () => preflightNativeCursorLoadFor(c),
    processEffects: (/** @type {any} */ effects, /** @type {any} */ token) => processEffectsFor(c, effects, token),
    renderGame: (/** @type {any} */ token, /** @type {any} */ receipt, /** @type {any} */ scheduled) => renderGameFor(c, token, receipt, scheduled),
  });
  c.ports.paintOwner = paintOwner;
  c.ports.paintOwnerBusy = () => paintOwner.busy();
  c.ports.isPaintBusy = () => paintOwner.busy();
  c.ports.paintOwnerIsOwner = (/** @type {any} */ owner) => paintOwner.isOwner(owner);
  c.runtime.paintOwner = paintOwner;
  return c;
}
