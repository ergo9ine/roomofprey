// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — native cursor owner and Process/Render pipeline.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  isRoomIdle,
  movePlayerCursor,
  NativeCursorInput,
  resolveSceneLayout,
} from '../../application/player-actions.js';
import { describeCursor } from '../../presentation/render/native-cursor.js';
import { hitTestHudBottom } from '../../../../platform/classic/native-hud.js';
import { viewportGeometry } from '../../../../platform/classic/viewport.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  stateOf,
  sessionOf,
  requestOf,
  menuOf,
  quicksaveOf,
  assetsOf,
  minigameOf,
  gateCurrent,
  tapInsideAxis,
  callLane,
  nativeMenuIsOpen,
  quickSaveOwnsInput,
  directionClock,
  clearPendingReservations,
  queueRoomKeyWithPatch,
} from './shared.js';

/**
 * Room input is transient, and cannot survive replacement/load/request changes.
 * @param {any} c
 * @param {boolean} [create]
 * @returns {any}
 */
export function currentNativeCursorOwner(c, create = false) {
  const inputState = stateOf(c)?.input;
  if (!inputState) return null;
  const live = sessionOf(c);
  let owner = inputState.nativeCursorOwner;
  if (owner && (owner.session !== live || owner.request !== requestOf(c)
    || owner.mapId !== live?.snapshot?.().mapId || live?.nativeCursorInput !== owner.input)) {
    if (owner.session?.nativeCursorInput === owner.input) owner.session.nativeCursorInput = null;
    inputState.nativeCursorOwner = null;
    owner = null;
  }
  if (!owner && create && live?.gamePack?.id === 1) {
    const input = live.nativeCursorInput ?? new NativeCursorInput(live.nativeDirectionKeys);
    live.nativeCursorInput = input;
    owner = { session: live, request: requestOf(c), mapId: live.snapshot().mapId, input };
    inputState.nativeCursorOwner = owner;
  }
  return owner;
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} point
 * @returns {boolean}
 */
export function queueNativeWorldPoint(c, point) {
  const state = stateOf(c);
  const live = sessionOf(c);
  if (!state || !live || live.gamePack?.id !== 1 || !gateCurrent(c, requestOf(c))
    || state.session.paused || state.session.halt || minigameOf(c)?.mg
    || nativeMenuIsOpen(c) || quickSaveOwnsInput(c)
    || !isRoomIdle(live.snapshot())) return false;
  return currentNativeCursorOwner(c, true).input.queuePoint(point);
}

/**
 * GameFrame_Render consumes Y before X; a rejected X does not undo Y.
 * @param {any} c
 * @returns {void}
 */
export function consumeNativeWorldPoint(c) {
  const live = sessionOf(c);
  const owner = currentNativeCursorOwner(c);
  if (!stateOf(c) || !live || !owner || nativeMenuIsOpen(c)) return;
  const point = owner.input.takePoint();
  if (!point || !isRoomIdle(live.snapshot())) return;
  // GameFrame_checkTouchPoint 0x3c700 interprets every HUD key here,
  // after Process. The resulting key belongs to the following Process.
  // Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c
  // includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper
  // bounds (y380..399, x < x0 + len).
  /** @type {any} */
  const hud = hitTestHudBottom(point.x, point.y);
  if (hud) {
    if (!hud.consumed) callLane(c, 'dispatchHudAction', hud.action);
    return;
  }
  if (owner.input.confirmation) return;
  applyNativeWorldPoint(c, live, owner, point);
}

/**
 * Bounds/move/OK half of the Render point consume.
 * @param {any} c
 * @param {any} live
 * @param {any} owner
 * @param {{ x: number, y: number }} point
 * @returns {void}
 */
export function applyNativeWorldPoint(c, live, owner, point) {
  const state = stateOf(c);
  let snap = live.snapshot();
  const dims = assetsOf(c)?.imageDimensions?.[state.assets.maps.get(snap.mapId)?.imageId];
  if (!dims) return;
  let geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
  const showY = geometry.originY + geometry.camY;
  let showX = geometry.originX + geometry.camX;
  // Approved ROP1-B89 (S05-06, round 8): the APK moves Y before testing X
  // (GameFrame_checkTouchPoint 0x3c844 then 0x3c854); the port rejects the
  // tap when either axis is outside, before either move.
  // Approved ROP1-B93 (S05-17, round 8): Cursor_forTouchMoveX 0x31b70/0x31b88
  // and Cursor_forTouchMoveY 0x310d0/0x310e8 accept the upper edge one pixel
  // past the picture (bgt); the port uses the exclusive bound the visible map
  // has.
  const patchB89 = rop1PatchEnabled(c, 'ROP1-B89');
  const patchB93 = rop1PatchEnabled(c, 'ROP1-B93');
  if (patchB93 && (point.y === showY + geometry.displayedH || point.x === showX + geometry.displayedW)) {
    rop1FirePatch(c, 'ROP1-B93', 'consumeNativeWorldPoint.exclusiveUpperBound', { x: point.x, y: point.y });
  }
  let yInside = tapInsideAxis(point.y, showY, geometry.displayedH, patchB93);
  let xInside = tapInsideAxis(point.x, showX, geometry.displayedW, patchB93);
  if (patchB89) {
    if (yInside && !xInside) rop1FirePatch(c, 'ROP1-B89', 'consumeNativeWorldPoint.axisOrder', { x: point.x, y: point.y });
    if (!yInside || !xInside) return;
  } else if (!yInside) {
    return;
  }
  live.touchMoveTo(snap.cursor.x, point.y - geometry.originY, { axis: 'y' });
  snap = live.snapshot();
  geometry = viewportGeometry(dims.w, dims.h, snap.camera.x, snap.camera.y);
  showX = geometry.originX + geometry.camX;
  yInside = tapInsideAxis(point.y, showY, geometry.displayedH, patchB93);
  xInside = tapInsideAxis(point.x, showX, geometry.displayedW, patchB93);
  if (!yInside || !xInside) return;
  live.touchMoveTo(point.x - geometry.originX, snap.cursor.y, { axis: 'x' });
  // currentKeyPressed(-5) only reserves the next Process, never this Render.
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key
  // (GameFrame_KeyPressed 0x3dc70..0x3dc80); this OK replaces it.
  if (queueRoomKeyWithPatch(c, owner.input, { kind: 'ok' }, 'consumeNativeWorldPoint.okKey')) {
    if (live.nativeCursorInput?.key?.kind !== 'menu') {
      const menu = menuOf(c);
      if (menu) menu.pendingNativeMenuOpen = null;
    }
    if (live.nativeCursorInput?.key?.kind !== 'quicksave') {
      const quicksave = quicksaveOf(c);
      if (quicksave) quicksave.pendingNativeQuickSave = null;
    }
  }
  state.session.lastSnap = live.snapshot();
}

// ------------------------------ key input --------------------------------

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} snap
 * @returns {void}
 */
export function processDirectionKey(c, owner, snap) {
  const live = sessionOf(c);
  const input = owner.input;
  const key = input.key;
  if (input.confirmation?.motion === 0) input.confirmation = null;
  if (input.confirmation || snap.cursor.visible === false) {
    input.finishDirectionProcess();
    return;
  }
  const beforeMode = syncNativeCursorMovementMode(c);
  const releasingAfterMove = input.pendingRelease;
  // Approved ROP1-B123 (S18-03): the APK's 500ms/199ms tests read ftime wall time and a negative correction shortens them; the port reads the same monotonic clock as its accepted DOWN stamps.
  // Only the queued key's explicit PC Shift+Arrow intent is forwarded;
  // the legacy `fast` flag on the key is not reinterpreted here.
  const move = input.directionMove(directionClock(c), { pcShiftFast: key.pcShiftFast === true });
  if (!move) return;
  if (move.step === 0) {
    input.finishDirectionProcess();
    return;
  }
  // Acceleration installs motion2 before collision/foot processing;
  // double-tap installs motion3 after that processing.
  if (move.beforeMotion) input.setMovement(move.beforeMotion, move.direction, beforeMode);
  // Approved ROP1-B14 (S05-01): APK restores saved motion using preceding
  // direction; port records new direction before cursor movement.
  const patchB14 = rop1PatchEnabled(c, 'ROP1-B14');
  if (patchB14) {
    input.lastDirection = move.direction;
    rop1FirePatch(c, 'ROP1-B14', 'processNativeCursorInput.directionOrder', { direction: move.direction });
  }
  movePlayerCursor(live, snap, key.dx, key.dy, { nativeKeyStep: move.step });
  const afterMode = syncNativeCursorMovementMode(c);
  if (move.afterMotion) input.setMovement(move.afterMotion, move.direction, afterMode);
  if (releasingAfterMove && rop1PatchEnabled(c, 'ROP1-B90')) {
    // Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased
    // 0x3cff8/0x3d034 clears motion 2 when the latched key-up takes effect
    // after this move.
    if (input.movement?.motion === 2) input.movement = null;
    if (input.beforeFootMovement?.motion === 2) input.beforeFootMovement = null;
    rop1FirePatch(c, 'ROP1-B90', 'processNativeCursorInput.releaseAfterMove', { step: move.step });
  }
  if (!patchB14) input.lastDirection = move.direction;
  stateOf(c).session.lastSnap = live.snapshot();
  // The native KeyProcess tail consumes a timestamp-zero pulse even if
  // Cursor_MoveAndCheck refused hidden/unfinished-OK movement. Camera
  // and temporary input owners returned before reaching this tail.
  input.finishDirectionProcess();
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} snap
 * @returns {void}
 */
export function processCommandKey(c, owner, snap) {
  const live = sessionOf(c);
  const state = stateOf(c);
  const input = owner.input;
  const key = input.key;
  input.takeKey();
  if (!key) return;
  if (key.kind === 'reset') {
    callLane(c, 'resetActorAction', true);
    return;
  }
  if (key.kind === 'cycle') {
    callLane(c, 'cycleItemAction', true);
    return;
  }
  if (key.kind !== 'ok' || input.confirmation) return;
  const plan = describeCursor(snap, {
    layout: /** @type {any} */ (resolveSceneLayout(state.assets.maps.get(snap.mapId), snap)),
    spriteDefs: state.assets.sprites,
  });
  if (!plan || plan.mode === 'hidden') return;
  const count = plan.mode === 'item' ? 1 : state.assets.sprites.get(plan.sprite)?.parsed.sequences[1]?.frameCount;
  input.pressOk(plan.mode, count);
  state.session.lastSnap = live.snapshot();
}

/**
 * KeyProcess starts motion; camera processing and the ordinary timer stay live.
 * @param {any} c
 * @returns {boolean} true when a queued cursor key was handed to room
 *   direction/command processing in this call — the only deliveries that
 *   can open an event and change room-BGM eligibility. Menu-owned,
 *   event-owned, camera-gated, and key-less calls return false.
 */
export function processNativeCursorInput(c) {
  const owner = currentNativeCursorOwner(c);
  if (!owner || nativeMenuIsOpen(c)) return false;
  const live = sessionOf(c);
  if (!live) return false;
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) {
    // EventMgr temporarily replaces the callbacks, not GameFrame's key
    // history. The real map loader resets it, including same-map reloads.
    return false;
  }
  if (snap.cursorCameraTarget != null) {
    // S15-03/S05-01: a camera-gated Process has seen the stored key; a
    // latched key-up and its menu/quicksave reservation drop here (B90).
    if (owner.input.noteCameraGateProcess()) {
      if (rop1PatchEnabled(c, 'ROP1-B90')) {
        clearPendingReservations(c);
        rop1FirePatch(c, 'ROP1-B90', 'processNativeCursorInput.cameraGateRelease', null);
      }
    }
    return false;
  }
  if (!owner.input.key) return false;
  if (owner.input.key.kind === 'direction') {
    processDirectionKey(c, owner, snap);
    return true;
  }
  processCommandKey(c, owner, snap);
  return true;
}

/**
 * @param {any} c
 * @returns {string | null}
 */
export function syncNativeCursorMovementMode(c) {
  const live = sessionOf(c);
  let owner = currentNativeCursorOwner(c);
  if (!owner && live?.nativeCursorInput && live?.gamePack?.id === 1) {
    owner = currentNativeCursorOwner(c, true);
  }
  if (!owner || !live) return null;
  const snap = live.snapshot();
  const mapRecord = live.mapsById?.get?.(snap.mapId) ?? assetsOf(c)?.maps?.get?.(snap.mapId);
  const mode = describeCursor(snap, {
    layout: /** @type {any} */ (resolveSceneLayout(mapRecord, snap)),
  })?.mode ?? 'hidden';
  // A saved contact is already the result of the real movement/CheckObject.
  // Painting must not run setBeforeCursor again after a direct type write.
  if (!owner.input.contact) owner.input.syncMovementMode(mode);
  return mode;
}

// ---------------------------- room key release ---------------------------
