// @ts-check
/** Exact map viewport geometry (loadResource 0x507a4..0x507d8).
 *
 * Viewport: DPX 0, DPY 52, DPW 240, DPH screenHeight-104 = 296. The top
 * 52px and bottom 52px of the 240x400 frame stay outside the map view.
 * - Larger map: camera defaults to (mapW>>1)-(DPW>>1),
 *   (mapH>>1)-(DPH>>1); displayed origin is DPX-camera, DPY-camera.
 * - Smaller map: camera is 0 and the displayed origin centers the map:
 *   DPX+((DPW-mapW)>>1), DPY+((DPH-mapH)>>1).
 * - Displayed dimensions are min(map, viewport); the camera clamps to
 *   0..max(0, mapSize-viewportSize).
 * - Object screen coordinates = world + displayedOrigin - camera
 *   (plus shake: the host adds the current snapshot shake dx/dy ONCE to
 *   geometry.originX/originY per build — Map_SetEffShake 0x4f560 writes
 *   UM_Rand(-5,0)/UM_Rand(-5,5) into map+0x42/+0x43 per procCamera state 4
 *   tick 0x50ee4..0x50f58, and drawMap 0x4f7b4/0x4f800/0x4f9ec/0x4faec plus
 *   Cursor_drawCursor 0x30ac8..0x30b28 add them to the draw origin — so
 *   worldToScreen below needs no shake term of its own; the VM session
 *   owns the shake state, the host owns the one-shot origin offset).
 * - Camera command coordinates target world center minus HALF DISPLAYED
 *   dimensions (see cameraForCenter).
 */

export const VIEWPORT = Object.freeze({ x: 0, y: 52, w: 240, h: 296 });

/**
 * @param {any} value
 * @param {string} what
 */
function checkSize(value, what) {
  if (!Number.isInteger(value) || value < 0) throw new RangeError(`${what} must be a non-negative integer`);
}

/**
 * @param {number} requested
 * @param {number} mapSize
 * @param {number} viewSize
 * @returns {number}
 */
function clampCamera(requested, mapSize, viewSize) {
  return Math.min(Math.max(requested, 0), Math.max(0, mapSize - viewSize));
}

/**
 * @param {number} mapW
 * @param {number} mapH
 * @param {number|null|undefined} cameraX
 * @param {number|null|undefined} cameraY
 */
export function viewportGeometry(mapW, mapH, cameraX, cameraY) {
  checkSize(mapW, 'mapW');
  checkSize(mapH, 'mapH');
  const displayedW = Math.min(mapW, VIEWPORT.w);
  const displayedH = Math.min(mapH, VIEWPORT.h);
  const defaultX = mapW >= VIEWPORT.w ? (mapW >> 1) - (VIEWPORT.w >> 1) : 0;
  const defaultY = mapH >= VIEWPORT.h ? (mapH >> 1) - (VIEWPORT.h >> 1) : 0;
  const camX = clampCamera(cameraX ?? defaultX, mapW, VIEWPORT.w);
  const camY = clampCamera(cameraY ?? defaultY, mapH, VIEWPORT.h);
  const originX = mapW >= VIEWPORT.w
    ? VIEWPORT.x - camX
    : VIEWPORT.x + ((VIEWPORT.w - mapW) >> 1);
  const originY = mapH >= VIEWPORT.h
    ? VIEWPORT.y - camY
    : VIEWPORT.y + ((VIEWPORT.h - mapH) >> 1);
  return { mapW, mapH, camX, camY, originX, originY, displayedW, displayedH };
}

/**
 * Camera that centers a world point using half DISPLAYED dimensions.
 * @param {number} worldX
 * @param {number} worldY
 * @param {number} mapW
 * @param {number} mapH
 */
export function cameraForCenter(worldX, worldY, mapW, mapH) {
  checkSize(mapW, 'mapW');
  checkSize(mapH, 'mapH');
  const displayedW = Math.min(mapW, VIEWPORT.w);
  const displayedH = Math.min(mapH, VIEWPORT.h);
  return {
    x: clampCamera(worldX - (displayedW >> 1), mapW, VIEWPORT.w),
    y: clampCamera(worldY - (displayedH >> 1), mapH, VIEWPORT.h),
  };
}

/**
 * @param {number} worldX
 * @param {number} worldY
 * @param {{originX:number,originY:number}} geometry
 */
export function worldToScreen(worldX, worldY, geometry) {
  return { x: worldX + geometry.originX, y: worldY + geometry.originY };
}

/**
 * @param {number} screenX
 * @param {number} screenY
 * @param {{originX:number,originY:number}} geometry
 */
export function screenToWorld(screenX, screenY, geometry) {
  return { x: screenX - geometry.originX, y: screenY - geometry.originY };
}

/* ---------------------------------------------------------------- pack 2 */
/* Everything below is ADDITIVE and pack-gated (RoP2). VIEWPORT and the four
 * functions above are RoP1's and are NOT touched — RoP1 behaviour stays
 * byte-identical (pinned by tests/rop2-render-viewport-pack2.test.js). */

/** RoP2 map DP rect — Map_initVar @ 0x5c334: DPX 0 (strh r5,[r3] @ 0x5c374),
 *  DPY 50 (mov ip,#0x32 @ 0x5c34c / strh [r3,#2] @ 0x5c35c), DPH = lcdH-0x64 =
 *  300 (ldrsh [ip,#0x4e] @ 0x5c360 / sub #0x64 @ 0x5c36c / strh [r3,#6]
 *  at 0x5c37c), DPW = lcdW = 240 (ldrsh [r0,#0x4c] @ 0x5c380 / strh [r3,#4]
 *  at 0x5c38c). NOT RoP1's (0,52,240,296): the RoP2 room is 2px higher and
 *  4px taller. */
export const ROP2_VIEWPORT = Object.freeze({ x: 0, y: 50, w: 240, h: 300 });

/** Map_initVar 0x5c334-0x5c494 per-axis derivation (arithmetic >>1 only,
 *  NEVER Math.round): the larger axis shows the DP rect with the camera at
 *  (map>>1)-(DP>>1) and scroll flag 1; the smaller axis centres show* with
 *  camera 0 / scroll 0. maxCam = max(0, map-DP) (bic r2,r2,r2 asr#31 at
 *  0x5c3a0). camX/camY default to the native init values; callers pass the
 *  live camera after scrolls.
 * @param {number} mapW
 * @param {number} mapH
 * @param {{camX?:number,camY?:number}} [camera]
 */
export function rop2MapView(mapW, mapH, camera = {}) {
  checkSize(mapW, 'mapW');
  checkSize(mapH, 'mapH');
  const DPX = ROP2_VIEWPORT.x;
  const DPY = ROP2_VIEWPORT.y;
  const DPW = ROP2_VIEWPORT.w;
  const DPH = ROP2_VIEWPORT.h;
  const maxCamX = Math.max(0, mapW - DPW); // 0x5c39c-0x5c3a4
  const maxCamY = Math.max(0, mapH - DPH);
  let showX;
  let showW;
  let camX;
  let scrollX;
  if (DPW >= mapW) {
    showX = (DPW - mapW) >> 1; // 0x5c3d4-0x5c3dc arithmetic >>1
    showW = mapW;
    camX = 0;
    scrollX = 0;
  } else {
    showX = 0;
    showW = DPW;
    camX = (mapW >> 1) - (DPW >> 1); // 0x5c40c family
    scrollX = 1;
  }
  let showY;
  let showH;
  let camY;
  let scrollY;
  if (mapH > DPH) {
    showY = DPY; // 0x5c484 stores DPY+0 for the larger axis
    showH = DPH;
    camY = (mapH >> 1) - (DPH >> 1);
    scrollY = 1;
  } else {
    showY = DPY + ((DPH - mapH) >> 1); // 0x5c480 add r0,ip,r0 asr #1
    showH = mapH;
    camY = 0;
    scrollY = 0;
  }
  camX = Math.min(Math.max(camera.camX ?? camX, 0), maxCamX);
  camY = Math.min(Math.max(camera.camY ?? camY, 0), maxCamY);
  // Draw/hit transform (Cursor_drawCursor 0x30f58/0x30f64; Map_initVar show
  // fields at +8/+0xa, camera at +0x14/+0x16): screen = world + show - cam.
  return {
    showX: DPX + showX, showY, showW, showH,
    camX, camY, maxCamX, maxCamY, scrollX, scrollY,
    originX: DPX + showX - camX,
    originY: showY - camY,
  };
}

/** Pack-2 world<->screen pair — SAME math as worldToScreen/screenToWorld
 *  once the pack-2 geometry supplies show/cam instead of centring. */
/**
 * @param {number} worldX
 * @param {number} worldY
 * @param {{originX:number,originY:number}} view
 */
export function rop2WorldToScreen(worldX, worldY, view) {
  return { x: worldX + view.originX, y: worldY + view.originY };
}

/**
 * @param {number} screenX
 * @param {number} screenY
 * @param {{originX:number,originY:number}} view
 */
export function rop2ScreenToWorld(screenX, screenY, view) {
  return { x: screenX - view.originX, y: screenY - view.originY };
}
