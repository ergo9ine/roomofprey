// @ts-check
/** Cursor geometry: DP rect, view rect, start point, collision and edge gates. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';
import { ROP2_DP, ROP2_CURSOR_COLLISION, ROP2_EDGE_BAND, ROP2_DIR, ROP2_EDGE_PRIORITY, ROP2_EDGE_NONE, ROP2_EVENT_NONE, toSigned8, liveCamera } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2Rect
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2DpRect
 * @typedef {{ dp: Rop2DpRect, mapW: number, mapH: number, showX: number, showY: number, showW: number, showH: number, camX: number, camY: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number }} Rop2ViewRect
 * @typedef {{ x: number, y: number, step: number, limits: { minX: number, maxX: number, minY: number, maxY: number }, eventId: number, edgeDir: number, lastDir: number, type: number, itemType: number, itemSlot: number, armed: number, visible: number, [key: string]: any }} Rop2CursorState
 * @typedef {{ x: number, y: number }} Rop2CameraPos
 * @typedef {{ x: number, y: number, w?: number, h?: number, eventId?: number, state?: number, [key: string]: any }} Rop2DoorHit
 * @typedef {{ x: number, y: number, eventId?: number, enabled?: boolean, rect?: Rop2Rect | null, colX?: number, [key: string]: any }} Rop2AniObject
 * @typedef {{ x: number, y: number, w: number, h: number, eventId: number, enabled?: boolean, [key: string]: any }} Rop2Zone
 * @typedef {{ latched: boolean, eventId: number, kind: string | null, index: number, footCursor: boolean }} Rop2HitResult
 * @typedef {{ doors?: Rop2DoorHit[], objects?: Rop2AniObject[], zones?: Rop2Zone[], edgeMap?: number[], policy?: Rop2Policy | null, [key: string]: any }} Rop2World
 * @typedef {{ policy?: Rop2Policy | null }} Rop2WorldOpts
 * @typedef {{ cursor: Rop2CursorState, camera: Rop2CameraPos, edgeDir: number, hover: Rop2HitResult }} Rop2RefreshResult
 * @typedef {{ type: number, motion: number, dir: number, cells: number[], hover: number, savedType: number, savedMotion: number, lastDir: number, halfToggle: number, okLatch: number, [key: string]: any }} Rop2VisualState
 * @typedef {{ fastMotion: boolean, [key: string]: any }} Rop2KeyLatch
 * @typedef {{ type: string, [key: string]: any }} Rop2TapVerdict
 */

/** The DP box from the LIVE display words: {x:0, y:50, w:lcdW, h:lcdH-100}
 *  (Map_initVar 0x5c374/0x5c35c/0x5c38c/0x5c36c). Throws unless both
 *  words are integers and the height can carry the 0x64 sub.
 * @param {number} lcdW live lcd width word
 * @param {number} lcdH live lcd height word
 * @returns {Rop2DpRect} DP box {x:0, y:50, w:lcdW, h:lcdH-100}
 */
export function rop2DpRect(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 100) {
    throw new RangeError(`rop2 dp: live lcd words required (lcdH>100 for the 0x64 DPH sub), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ x: 0, y: 50, w: lcdW, h: lcdH - 100 });
}

/**
 * Map_initVar 0x5c334-0x5c494 per-axis derivation (arithmetic >>1 = floor,
 * NEVER Math.round):
 *  X: DPW >= mapW → showX=(DPW-mapW)>>1, showW=mapW, camX=0, scrollX=0;
 *     else showX=0, showW=DPW, camX=(mapW>>1)-(DPW>>1), scrollX=1.
 *  Y: mapH > DPH → showY=DPY, showH=DPH, camY=(mapH>>1)-(DPH>>1), scrollY=1;
 *     else showY=DPY+((DPH-mapH)>>1), showH=mapH, camY=0, scrollY=0.
 * maxCam = max(0, map-DP) (0x5c39c `rsb`/`bic asr#31` clamps negatives to 0).
 * @param {number} mapW map width in pixels
 * @param {number} mapH map height in pixels
 * @param {Rop2DpRect} [dp] DP box (defaults to the 240x400 reference)
 * @returns {Rop2ViewRect} frozen per-map view rect
 */
export function rop2MapViewRect(mapW, mapH, dp = ROP2_DP) {
  if (!Number.isInteger(mapW) || !Number.isInteger(mapH) || mapW <= 0 || mapH <= 0) {
    throw new RangeError(`rop2 view rect: bad map size ${mapW}x${mapH}`);
  }
  const maxCamX = Math.max(0, mapW - dp.w);
  const maxCamY = Math.max(0, mapH - dp.h);
  let showX; let showW; let camX; let scrollX;
  if (dp.w >= mapW) {
    showX = (dp.w - mapW) >> 1;
    showW = mapW;
    camX = 0;
    scrollX = 0;
  } else {
    showX = 0;
    showW = dp.w;
    camX = (mapW >> 1) - (dp.w >> 1);
    scrollX = 1;
  }
  let showY; let showH; let camY; let scrollY;
  if (mapH > dp.h) {
    showY = dp.y;
    showH = dp.h;
    camY = (mapH >> 1) - (dp.h >> 1);
    scrollY = 1;
  } else {
    showY = dp.y + ((dp.h - mapH) >> 1);
    showH = mapH;
    camY = 0;
    scrollY = 0;
  }
  return Object.freeze({
    dp, mapW, mapH,
    showX, showY, showW, showH,
    camX, camY, maxCamX, maxCamY,
    scrollX, scrollY,
  });
}

/** Cursor_moveCenter 0x311fc: fresh-entry cursor position —
 *  x = camX + DPX + (showW>>1), y = camY + DPY + (showH>>1) (uses DPX/DPY,
 *  NOT showX/showY), then checkMapEdge + checkObject.
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {{ x: number, y: number }} fresh-entry cursor position
 */
export function cursorStartPointRoP2(view, opts = null) {
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  // ORIGINAL-BUG P2-S05-R3-04 (gated under Approved ROP2-B17): Cursor_moveCenter @0x311d0 stores camY + DPY(50) + (showH>>1) as world Y, and Cursor_drawCursor @0x30f6c adds showY again, placing the cursor 50px below room center.
  const omitDpY = applyRoP2Patch(policy, 'ROP2-B17', 'Cursor_startPoint:omit-dpy', {
    camY: view.camY,
    dpY: view.dp?.y ?? 0,
    showH: view.showH,
  });
  return {
    x: view.camX + view.dp.x + (view.showW >> 1),
    y: view.camY + (omitDpY ? 0 : view.dp.y) + (view.showH >> 1),
  };
}

/** Cursor_initValue 0x3126c per-map cursor reset (visible derived from the
 *  banner gate; latched id -999; edge 100; step 5; item slot -1).
 * @param {Rop2ViewRect} view per-map view rect
 * @param {number} [titleBannerStep] signed banner counter (-1 = no banner)
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2CursorState} fresh cursor state
 */
export function cursorInitRoP2(view, titleBannerStep = -1, opts = null) {
  const start = cursorStartPointRoP2(view, opts);
  return {
    x: start.x,
    y: start.y,
    step: 5, // Cursor_initValue @0x31338 strb #5
    limits: { minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20 }, // @0x31278..0x312d0
    eventId: ROP2_EVENT_NONE,
    edgeDir: ROP2_EDGE_NONE,
    lastDir: -1, // cursor[+0x1b]
    type: 0, // cursorType @0x31344 domain: 0 inspect, 1 item-use, 2 give
    itemType: -1, itemSlot: -1, // @0x31344 / +0x18
    armed: 0, // [0x21] OK-latch byte
    visible: (titleBannerStep | 0) < 0 ? 1 : 0, // @0x31318: bit 0x80 set → visible
  };
}

/** Cursor_getCursorCol* — the world-space collision rect of the cursor.
 * @param {Rop2CursorState} cursor cursor state
 * @returns {Rop2Rect} world-space collision rect
 */
export function cursorCollisionRectRoP2(cursor) {
  return {
    x: cursor.x + ROP2_CURSOR_COLLISION.dx,
    y: cursor.y + ROP2_CURSOR_COLLISION.dy,
    w: ROP2_CURSOR_COLLISION.w,
    h: ROP2_CURSOR_COLLISION.h,
  };
}

/**
 * Cursor_checkCollision 0x30328 (byte-identical shape to RoP1's): signed,
 * BOTH bounds inclusive, zero-size rejected —
 *   b.w!==0 && b.h!==0 && b.y+b.h>=a.y && b.y<=a.y+a.h
 *   && b.x+b.w>=a.x && a.x+a.w>=b.x
 * A declared width W spans W+1 integer columns; do NOT convert to half-open.
 * @param {Rop2Rect} a first rect
 * @param {Rop2Rect} b second rect
 * @returns {boolean} true on inclusive overlap (zero-size b rejected)
 */
export function rectsOverlapInclusiveRoP2(a, b) {
  if (b.w === 0 || b.h === 0) return false;
  if (b.y + b.h < a.y) return false;
  if (b.y > a.y + a.h) return false;
  if (b.x + b.w < a.x) return false;
  return a.x + a.w >= b.x;
}

/** EventMgr_canMoveMap 0x398e8: dir<0 → false; else s8(edgeMap[dir]) > 0
 *  (0 and 128..255 disable, 1..127 enable). edgeMap is SLOT-DIRECT: index =
 *  native direction code (0=UP,1=DOWN,2=LEFT,3=RIGHT; cond 13 0x3f4ac
 *  writes 0x36c+slot with no shift).
 * @param {ReadonlyArray<number> | null | undefined} edgeMap slot-direct edge map bytes
 * @param {number} dir native direction code (0..3)
 * @returns {boolean} true when the edge gate is open
 */
export function edgeGateOpenRoP2(edgeMap, dir) {
  if (!Number.isInteger(dir) || dir < 0 || dir > 3) return false;
  const raw = edgeMap?.[dir];
  if (raw === undefined || raw === null) return false;
  return toSigned8(raw & 0xff) > 0;
}

/**
 * Cursor_checkMapEdge 0x30c7c — GATE-FIRST per edge (an ungated band does
 * not consume the walk: 0x30c80 tests the LEFT gate BEFORE comparing the
 * LEFT band, then RIGHT, UP, DOWN), first eligible wins.
 * Returns the direction code 0..3, or 100 (no edge).
 * @param {Rop2CursorState} cursor cursor state
 * @param {number} mapW map width in pixels
 * @param {number} mapH map height in pixels
 * @param {ReadonlyArray<number> | null | undefined} edgeMap slot-direct edge map bytes
 * @returns {number} direction code 0..3, or 100 (no edge)
 */
export function checkMapEdgeRoP2(cursor, mapW, mapH, edgeMap) {
  for (const dir of ROP2_EDGE_PRIORITY) {
    if (!edgeGateOpenRoP2(edgeMap, dir)) continue;
    if (dir === ROP2_DIR.LEFT && cursor.x <= ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.RIGHT && cursor.x >= mapW - ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.UP && cursor.y <= ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.DOWN && cursor.y >= mapH - ROP2_EDGE_BAND) return dir;
  }
  return ROP2_EDGE_NONE;
}

/**
 * GameFrame_checkTouchPoint 0x42e5c world stage + Cursor_forTouchMoveY
 * 0x315fc / forTouchMoveX 0x321a4: LOGICAL (240x400) tap → world point.
 * Y is tested FIRST against [showY, showY+showH] INCLUSIVE and a Y miss
 * ABORTS before X is even looked at; then X against [showX, showX+showW].
 * Conversion reads the LIVE camera (Map_getCameraY 0x31684 / Map_getCameraX
 * 0x3222c, re-read at every touch): worldY = ty - showY + camY, worldX =
 * tx - showX + camX. `camera` defaults to the Map_initVar seed.
 * Returns null for an outside-the-map tap (no OK press).
 * @param {number} logicalX logical tap X
 * @param {number} logicalY logical tap Y
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @returns {{ x: number, y: number } | null} world point, or null outside the map
 */
export function screenToWorldRoP2(logicalX, logicalY, view, camera) {
  if (logicalY < view.showY || logicalY > view.showY + view.showH) return null;
  if (logicalX < view.showX || logicalX > view.showX + view.showW) return null;
  const cam = liveCamera(view, camera);
  return {
    x: logicalX - view.showX + cam.x,
    y: logicalY - view.showY + cam.y,
  };
}

/** The inverse of screenToWorldRoP2 under the same transform (renderer and
 *  hit test share it): screen = world - cam + show (Cursor_drawCursor
 *  0x30f58/0x30f64, Map_drawMap object origin 0x5f194/0x5f198 — the
 *  LIVE camera). `camera` defaults to the Map_initVar seed.
 * @param {number} worldX world X
 * @param {number} worldY world Y
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @returns {{ x: number, y: number }} screen point
 */
export function worldToScreenRoP2(worldX, worldY, view, camera) {
  const cam = liveCamera(view, camera);
  return {
    x: worldX - cam.x + view.showX,
    y: worldY - cam.y + view.showY,
  };
}

/** Cursor_drawCursor 0x30ee8-0x30f78 screen origin: world + s8 shake +
 *  (showX - camX, showY - camY), anchor 0x12 (0x30fcc).
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @param {{ x?: number, y?: number }} [shake] s8 shake offsets
 * @returns {{ x: number, y: number }} screen origin
 */
export function cursorScreenOriginRoP2(cursor, view, camera, shake = {}) {
  const cam = liveCamera(view, camera);
  /**
   * @param {any} v shake component
   * @returns {number} signed 8-bit shake offset
   */
  const s = (v) => (((v ?? 0) & 0xff) << 24) >> 24;
  // ORIGINAL-BUG P2-S05-R3-04: Cursor_drawCursor @0x30f6c-0x30f78 adds showY - camY onto world Y that already contains DPY(50) from Cursor_moveCenter @0x3124c-0x31254.
  return {
    x: cursor.x + s(shake.x) + view.showX - cam.x,
    y: cursor.y + s(shake.y) + view.showY - cam.y,
  };
}
