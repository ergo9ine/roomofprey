// @ts-check
/**
 * Pure viewport fit, pointer-to-logical projection, and map-camera geometry
 * (`E5` §2.3). Zero DOM/browser global accesses — all dimensions and bounds
 * arrive as explicit arguments.
 */

/**
 * @param {number} value
 * @param {string} label
 * @returns {void}
 */
function assertNonNegInt(value, label) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer`);
  }
}

/**
 * @typedef {Readonly<{
 *   width: number,
 *   height: number,
 *   marginX: number,
 *   marginY: number,
 *   bottom: number,
 *   scale: number,
 *   viewportW: number,
 *   viewportH: number,
 *   inspect: boolean,
 * }>} FitBox
 * @typedef {{ width: number, height: number, left?: number, top?: number }} ViewportRect
 * @typedef {{ mapW: number, mapH: number, camX: number, camY: number, originX: number, originY: number, displayedW: number, displayedH: number }} MapViewportGeometry
 */

/**
 * Compute an aspect-preserving fit box inside `(viewportW, viewportH)` for a
 * logical playfield `(logicalW, logicalH)`.
 * Returns `null` on invalid/non-positive dimensions.
 * @param {number} viewportW
 * @param {number} viewportH
 * @param {number} logicalW
 * @param {number} logicalH
 * @param {{ inspect?: boolean, padding?: number, maxWidth?: number, widthRatio?: number, visualH?: number }} [options]
 * @returns {FitBox | null}
 */
export function computeFitBox(viewportW, viewportH, logicalW, logicalH, options = {}) {
  const vw = Number(viewportW);
  const vh = Number(viewportH);
  const lw = Number(logicalW);
  const lh = Number(logicalH);
  if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0) return null;
  if (!Number.isFinite(lw) || !Number.isFinite(lh) || lw <= 0 || lh <= 0) return null;
  const aspect = lw / lh;
  if (options.inspect === true) {
    const padding = Number.isFinite(options.padding) ? Number(options.padding) : 24;
    const maxWidth = Number.isFinite(options.maxWidth) ? Number(options.maxWidth) : 360;
    const widthRatio = Number.isFinite(options.widthRatio) ? Number(options.widthRatio) : 0.92;
    const usableH = Math.max(0, vh - padding);
    const width = Math.min(vw * widthRatio, usableH * aspect, maxWidth);
    if (!(width > 0)) return null;
    const height = width / aspect;
    const marginY = padding / 2;
    return Object.freeze({
      width,
      height,
      marginX: (vw - width) / 2,
      marginY,
      bottom: marginY + height,
      scale: width / lw,
      viewportW: vw,
      viewportH: vh,
      inspect: true,
    });
  }
  const visualH = Number(options.visualH);
  const usableH = Number.isFinite(visualH) && visualH > 0 ? visualH : vh;
  const width = Math.min(vw, usableH * aspect);
  if (!(width > 0)) return null;
  const height = width / aspect;
  const marginX = (vw - width) / 2;
  const marginY = (usableH - height) / 2;
  return Object.freeze({
    width,
    height,
    marginX,
    marginY,
    bottom: marginY + height,
    scale: width / lw,
    viewportW: vw,
    viewportH: vh,
    inspect: false,
  });
}

/**
 * Project client pointer coordinates into logical playfield coordinates.
 * Fails closed to `null` when `rect` has zero or non-finite extent (`BUG-24`).
 * @param {number} clientX
 * @param {number} clientY
 * @param {ViewportRect | null | undefined} rect
 * @param {number} logicalW
 * @param {number} logicalH
 * @returns {{ x: number, y: number } | null}
 */
export function clientToLogical(clientX, clientY, rect, logicalW, logicalH) {
  if (!rect || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const rw = Number(rect.width);
  const rh = Number(rect.height);
  const left = Number(rect.left ?? 0);
  const top = Number(rect.top ?? 0);
  if (!Number.isFinite(rw) || !Number.isFinite(rh) || rw <= 0 || rh <= 0) return null;
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;
  const x = ((clientX - left) * logicalW) / rw;
  const y = ((clientY - top) * logicalH) / rh;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

/**
 * Create a reusable `{ toLogical(clientX, clientY) }` mapper over a rect reader.
 * @param {() => any} getRect
 * @param {number} logicalW
 * @param {number} logicalH
 * @returns {{ logicalWidth: number, logicalHeight: number, toLogical: (clientX: number, clientY: number) => { x: number, y: number } | null }}
 */
export function createViewportMapper(getRect, logicalW, logicalH) {
  return Object.freeze({
    logicalWidth: logicalW,
    logicalHeight: logicalH,
    /** @param {number} clientX @param {number} clientY @returns {{ x: number, y: number } | null} */
    toLogical(clientX, clientY) {
      const rect = typeof getRect === 'function' ? getRect() : null;
      return clientToLogical(clientX, clientY, rect, logicalW, logicalH);
    },
  });
}

/**
 * Clamp a camera axis offset into `[0, max(0, mapSize - viewSize)]`.
 * @param {number} requested
 * @param {number} mapSize
 * @param {number} viewSize
 * @returns {number}
 */
export function clampCamera(requested, mapSize, viewSize) {
  return Math.min(Math.max(requested, 0), Math.max(0, mapSize - viewSize));
}

/**
 * Compute centered/clamped map viewport geometry for an arbitrary view rect
 * `{ x, y, w, h }`.
 * @param {number} mapW
 * @param {number} mapH
 * @param {{ x: number, y: number, w: number, h: number }} viewRect
 * @param {{ camX?: number, camY?: number }} [camera]
 * @returns {MapViewportGeometry}
 */
export function computeMapViewport(mapW, mapH, viewRect, camera = {}) {
  assertNonNegInt(mapW, 'mapW');
  assertNonNegInt(mapH, 'mapH');
  const vx = viewRect.x | 0;
  const vy = viewRect.y | 0;
  const vw = viewRect.w | 0;
  const vh = viewRect.h | 0;
  const displayedW = Math.min(mapW, vw);
  const displayedH = Math.min(mapH, vh);
  const defaultX = mapW >= vw ? (mapW >> 1) - (vw >> 1) : 0;
  const defaultY = mapH >= vh ? (mapH >> 1) - (vh >> 1) : 0;
  const camX = clampCamera(camera.camX ?? defaultX, mapW, vw);
  const camY = clampCamera(camera.camY ?? defaultY, mapH, vh);
  const originX = mapW >= vw ? vx - camX : vx + ((vw - mapW) >> 1);
  const originY = mapH >= vh ? vy - camY : vy + ((vh - mapH) >> 1);
  return { mapW, mapH, camX, camY, originX, originY, displayedW, displayedH };
}

/**
 * @param {number} worldX
 * @param {number} worldY
 * @param {MapViewportGeometry} geometry
 * @returns {{ x: number, y: number }}
 */
export function worldToScreen(worldX, worldY, geometry) {
  return { x: worldX + geometry.originX, y: worldY + geometry.originY };
}

/**
 * @param {number} screenX
 * @param {number} screenY
 * @param {MapViewportGeometry} geometry
 * @returns {{ x: number, y: number }}
 */
export function screenToWorld(screenX, screenY, geometry) {
  return { x: screenX - geometry.originX, y: screenY - geometry.originY };
}
