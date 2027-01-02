// @ts-check
/** GameSession movement methods extracted as session helpers (called with the session as this). */
import { PackError } from '../../../../platform/primitives/errors.js';
import { PLAYER_CURSOR_MIN, PLAYER_CURSOR_MAX_MARGIN } from './constants.js';
import { applyCursorDelta, playerMoveStep, isMovePlayerAtEdge } from './cursor.js';

/** @this {any} */
export function setCursorPos(/** @type {any} */ x, /** @type {any} */ y) {
  this.throwIfBlocked();
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    throw new TypeError(`setCursorPos: expected integer coordinates, got ${x},${y}`);
  }
  let cx = x;
  let cy = y;
  if (this.viewport !== null) {
    const hiX = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
    const hiY = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
    cx = Math.max(PLAYER_CURSOR_MIN, Math.min(hiX, cx));
    cy = Math.max(PLAYER_CURSOR_MIN, Math.min(hiY, cy));
  }
  this.game.cursor = { x: cx, y: cy };
  this.refreshNativeCursorContact();
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'host', x: cx, y: cy });
  return this.snapshot();
}

/** Native tap-to-move (GameFrame_checkTouchPoint -> Cursor_forTouchMoveX/Y). */

/** @this {any} */
export function touchMoveTo(/** @type {any} */ worldX, /** @type {any} */ worldY, /** @type {any} */ { axis = null } = {}) {
  this.throwIfBlocked();
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    throw new TypeError(`touchMoveTo: expected finite coordinates, got ${worldX},${worldY}`);
  }
  if (axis !== null && axis !== 'x' && axis !== 'y') throw new TypeError('touchMoveTo: invalid axis');
  if (this.game.cursorVisible === false) return { moved: false };
  if (this.viewport === null) throw new PackError('ROP1_VM', 'touchMoveTo: no viewport loaded');
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP1_VM', `touchMoveTo: event busy (wait=${this.wait})`);
  }
  const view = {
    dims: { ...this.viewport.dims },
    displayed: { ...this.viewport.displayed },
    maxscroll: { ...this.viewport.maxscroll },
  };
  const dx = Math.round(worldX) - this.game.cursor.x;
  const dy = Math.round(worldY) - this.game.cursor.y;
  const next = this.gamePack.id === 1
    ? this.applyScriptedCursorDelta(view, dx, dy, axis === null ? ['y', 'x'] : [axis])
    : applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
  const moved = next.cursor.x !== this.game.cursor.x || next.cursor.y !== this.game.cursor.y
    || next.camera.x !== this.camera.x || next.camera.y !== this.camera.y;
  this.game.cursor = next.cursor;
  this.camera = next.camera;
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'touch', x: next.cursor.x, y: next.cursor.y });
  return { moved };
}

/** Native player direction step (Pack1 Cursor_MoveAndCheck option 1). */

/** @this {any} */
export function movePlayer(/** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ { fast = false, nativeKeyStep = null } = {}) {
  this.throwIfBlocked();
  const early = this._movePlayerGuard(dirX, dirY);
  if (early) return early;
  const step = this._resolveMovePlayerStep(fast, nativeKeyStep);
  const view = {
    dims: { ...this.viewport.dims },
    displayed: { ...this.viewport.displayed },
    maxscroll: { ...this.viewport.maxscroll },
  };
  const next = this._movePlayerNext(view, dirX, dirY, step);
  this.game.cursor = next.cursor;
  this.camera = next.camera;
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'player', x: next.cursor.x, y: next.cursor.y });
  return { snapshot: this.snapshot(), atEdge: isMovePlayerAtEdge(next, view, dirX, dirY) };
}

/** @this {any} */
export function _movePlayerGuard(/** @type {any} */ dirX, /** @type {any} */ dirY) {
  if (this.game.cursorVisible === false) {
    return { snapshot: this.snapshot(), atEdge: false };
  }
  if (this.wait !== null || this.funcQueue.length > 0) {
    throw new PackError('ROP1_VM', `movePlayer: event busy (wait=${this.wait})`);
  }
  if (this.gamePack.id === 1 && this.cursorCameraTarget !== null) {
    return { snapshot: this.snapshot(), atEdge: false };
  }
  if (this.wait === 'camera' || this.cameraEffOn || this.cameraPhase !== null) {
    throw new PackError('ROP1_VM', 'movePlayer: scripted camera owns movement');
  }
  this._validateMovePlayerDirections(dirX, dirY);
  if (this.viewport === null) throw new PackError('ROP1_VM', 'movePlayer: no viewport loaded');
  return null;
}

/** @this {any} */
export function _validateMovePlayerDirections(/** @type {any} */ dirX, /** @type {any} */ dirY) {
  for (const d of [dirX, dirY]) {
    if (!Number.isInteger(d) || d < -1 || d > 1) {
      throw new RangeError(`movePlayer: direction must be -1..1, got ${String(d)}`);
    }
  }
}

/** @this {any} */
export function _resolveMovePlayerStep(/** @type {any} */ fast, /** @type {any} */ nativeKeyStep) {
  if (this.gamePack.id === 1 && nativeKeyStep !== null && ![5, 6, 9, 40].includes(nativeKeyStep)) {
    throw new RangeError('movePlayer: invalid native direction step');
  }
  return this.gamePack.id === 1 && nativeKeyStep !== null
    ? nativeKeyStep : fast ? this.game.cursorFastSpd : this.game.cursorDefSpd;
}

/** @this {any} */
export function _movePlayerNext(/** @type {any} */ view, /** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ step) {
  return this.gamePack.id === 1
    ? this.applyScriptedCursorDelta(view, dirX * step, dirY * step,
      [dirX !== 0 ? 'x' : null, dirY !== 0 ? 'y' : null].filter(Boolean))
    : playerMoveStep(this.game.cursor, this.camera, view, dirX, dirY, step);
}


/** Cursor inspect (0) vs item-use (1) mode. */

/** @this {any} */
export function setCursorType(/** @type {any} */ type) {
  this.throwIfBlocked();
  if (type !== 0 && type !== 1) {
    throw new RangeError(`setCursorType: expected 0 or 1, got ${type}`);
  }
  this.game.cursorType = type;
  this._applyCursorTypeToNativeInput(type);
  this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: type });
  return this.snapshot();
}

/** @this {any} */
export function _applyCursorTypeToNativeInput(/** @type {any} */ type) {
  if (this.gamePack.id !== 1 || !this.nativeCursorInput) return;
  const input = this.nativeCursorInput;
  if (this._isPassableDoorContact(input)) {
    if (type === 0) {
      if (input.visualMode !== 'foot') {
        input.syncMovementMode('examine');
        input.syncMovementMode('foot');
      }
    } else {
      input.changeType('item');
    }
    this.firePatch('ROP1-B282', 'vm.setCursorType', { mapId: this.mapId, type }, true);
  } else if (input.visualMode !== 'foot') {
    input.syncMovementMode(type === 1 ? 'item' : 'examine');
  }
}

/** @this {any} */
export function _isPassableDoorContact(/** @type {any} */ input) {
  // Approved ROP1-B282 (S02-07): on a passable (open) door the cursor shows the walk cursor whenever no item cursor is active.
  const doorIndex = input.contact?.doorIndex ?? input.contact?.hit?.index ?? null;
  const door = doorIndex != null ? this.game.doors?.[doorIndex] : null;
  return this.patchEnabled('ROP1-B282')
    && input.contact?.hit?.kind === 'door' && (door?.imageIndex ?? -1) === -1
    && (door?.state ?? 0) !== 0 && (input.contact?.edge ?? 0) === 0;
}

// ---- versioned serialization & checkpoints ----

/** Restore a serialize() payload. */
