// @ts-check
/** Native cursor deadzone-follow geometry for the Pack 1 VM. */
import { PLAYER_DEADZONE_X, PLAYER_DEADZONE_Y, PLAYER_CURSOR_MIN, PLAYER_CURSOR_MAX_MARGIN } from './constants.js';

/**
 * Pure ordinary-follow step (Cursor_moveX 0x31178..264 / Cursor_moveY
 * 0x30e9c..f88, move option 0): clamp the candidate to world bounds, then
 * apply the same movement delta to the camera only past the deadzone edge
 * in the pushed direction and only while scroll has room.
 */
export function applyCursorDelta(/** @type {any} */ cursor, /** @type {any} */ camera, /** @type {any} */ view, /** @type {any} */ dxPx, /** @type {any} */ dyPx) {
  const lo = PLAYER_CURSOR_MIN;
  const hiX = Math.max(lo, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(lo, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  let x = cursor.x;
  let y = cursor.y;
  let camX = camera.x;
  let camY = camera.y;
  if (dxPx !== 0) {
    const cand = Math.max(lo, Math.min(hiX, x + dxPx));
    const applied = cand - x;
    if (applied > 0) {
      if (cand - camX > view.displayed.w - PLAYER_DEADZONE_X && camX < view.maxscroll.x) {
        camX = Math.min(view.maxscroll.x, camX + applied);
      }
    } else if (applied < 0) {
      if (cand - camX < PLAYER_DEADZONE_X && camX > 0) {
        camX = Math.max(0, camX + applied);
      }
    }
    x = cand;
  }
  if (dyPx !== 0) {
    const cand = Math.max(lo, Math.min(hiY, y + dyPx));
    const applied = cand - y;
    if (applied > 0) {
      if (cand - camY > view.displayed.h - PLAYER_DEADZONE_Y && camY < view.maxscroll.y) {
        camY = Math.min(view.maxscroll.y, camY + applied);
      }
    } else if (applied < 0) {
      if (cand - camY < PLAYER_DEADZONE_Y && camY > 0) {
        camY = Math.max(0, camY + applied);
      }
    }
    y = cand;
  }
  return { cursor: { x, y }, camera: { x: camX, y: camY } };
}

export function playerMoveStep(/** @type {any} */ cursor, /** @type {any} */ camera, /** @type {any} */ view, /** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ step) {
  return applyCursorDelta(cursor, camera, view, dirX * step, dirY * step);
}

/**
 * Native tap-rejection predicate for PKG-C (Cursor_forTouchMoveX 0x31b3c /
 * Cursor_forTouchMoveY 0x3109c range check): a world point is on-map iff it
 * lies inside the native cursor clamp window 4..mapSize-10 per axis.
 */
export function isWorldPointOnMap(/** @type {any} */ snapshot, /** @type {any} */ x, /** @type {any} */ y) {
  const dims = snapshot?.viewport?.dims;
  if (!dims || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (!Number.isFinite(dims.w) || !Number.isFinite(dims.h)) return false;
  const hiX = Math.max(PLAYER_CURSOR_MIN, dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(PLAYER_CURSOR_MIN, dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return x >= PLAYER_CURSOR_MIN && x <= hiX && y >= PLAYER_CURSOR_MIN && y <= hiY;
}

/**
 * Native tap-accept window for PKG-C (Cursor_forTouchMoveX range check
 * 0x31b6c..0x31b8c / forTouchMoveY 0x3109c): in world coords the window is
 * the displayed map strip camera..camera+displayed per axis.
 */
export function isWorldPointInDisplayedMap(/** @type {any} */ snapshot, /** @type {any} */ x, /** @type {any} */ y) {
  const viewport = snapshot?.viewport;
  const camera = snapshot?.camera;
  if (!viewport || !camera || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const { dims, displayed } = viewport;
  if (!dims || !displayed) return false;
  const finiteParts = [dims.w, dims.h, displayed.w, displayed.h, camera.x, camera.y];
  if (!finiteParts.every((/** @type {any} */ v) => Number.isFinite(v))) return false;
  return x >= camera.x && x <= camera.x + displayed.w
    && y >= camera.y && y <= camera.y + displayed.h;
}

/** @param {any} next @param {any} view @param {any} dirX @param {any} dirY @returns {any} */
export function isMovePlayerAtEdge(next, view, dirX, dirY) {
  const hiX = Math.max(PLAYER_CURSOR_MIN, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(PLAYER_CURSOR_MIN, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return (dirX > 0 && next.cursor.x >= hiX) || (dirX < 0 && next.cursor.x <= PLAYER_CURSOR_MIN)
    || (dirY > 0 && next.cursor.y >= hiY) || (dirY < 0 && next.cursor.y <= PLAYER_CURSOR_MIN);
}

/** @param {any} ctx @returns {any} */
export function scriptedCursorDirection(ctx) {
  const { delta, candidate, camera, maximum, displayedSize, deadzone } = ctx;
  if (delta >= 0 && candidate - camera > displayedSize - deadzone && camera < maximum) return 1;
  if (delta < 0 && candidate - camera < deadzone && camera > 0) return -1;
  return 0;
}
