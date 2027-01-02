// @ts-check
/** Cursor shared constants, types and leaf helpers. */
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

/** EventMgr_OnEventMsgOkKey 0x3f9e8 — the RoP2 hotspot/OK trigger (RoP1 used 1). */
export const ROP2_TRIGGER_OK = 2;
/** EventMgr_checkAndDoEvent(-1, …): the printDir 0xFF trigger (edge moves,
 *  timer expiry/alarm, event-replace dispatches). */
export const ROP2_TRIGGER_ENTRY = 255;

/** Map_initVar 0x5c334-0x5c38c: DPX=0 (0x5c374 `strh r5,#0`), DPY=0x32=50
 *  (0x5c34c `mov ip,#0x32` / 0x5c35c `strh [r3,#2]` — literal), DPW=
 *  _lcdG[0x4c] (0x5c380 `ldrh r6,[r0,#0x4c]` / 0x5c38c `strh [r3,#4]` —
 *  LIVE), DPH=_lcdG[0x4e]-0x64 (0x5c360 `ldrh [r0,#0x4e]` / 0x5c36c
 *  `sub ip,ip,#0x64` / 0x5c37c `strh [r3,#6]` — LIVE). ROP2_DP is the
 *  240x400 REFERENCE instance; every non-240x400 surface resolves through
 *  rop2DpRect(lcdW, lcdH) (audit rop2-dp-viewport-device-baked — a pin that
 *  bakes 240/300 back re-asserts one device's words as if they were code). */
export const ROP2_DP = Object.freeze({ x: 0, y: 50, w: 240, h: 300 });

/** Cursor_getCursorColX/ColY/ColW/ColH 0x304bc/0x304ec/0x3051c/0x30524:
 *  rect = (x-9, y-8, 17, 16); overlap tests are INCLUSIVE, so the footprint
 *  spans 18x17 integer positions. (RoP1's -4,-4,14,14 must NOT be reused.) */
export const ROP2_CURSOR_COLLISION = Object.freeze({ dx: -9, dy: -8, w: 17, h: 16 });

/** Cursor_checkMapEdge 0x30c7c: 15px inclusive bands (cmp #0xf / sub #0xf). */
export const ROP2_EDGE_BAND = 15;

/** Native direction codes (cond-13 slot-direct, Cursor_checkMapEdge read
 *  order LEFT(2) → RIGHT(3) → UP(0) → DOWN(1)). */
export const ROP2_DIR = Object.freeze({ UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 });
export const ROP2_EDGE_PRIORITY = Object.freeze([2, 3, 0, 1]);

/** Cursor_checkObject miss sentinel (mvn r3,#0x3e4 / sub r3,r3,#2 0x3078c). */
export const ROP2_EVENT_NONE = -999;

/** Cursor_initValue 0x3130c: no edge held. */
export const ROP2_EDGE_NONE = 100;

/**
 * @param {number} v value to sign-extend
 * @returns {number} signed 8-bit view
 */
export const toSigned8 = (v) => (v > 127 ? v - 256 : v);

/** The LIVE Map camera ([camera+0x14]/[+0x16]): Map_initVar seeds it
 *  (0x5c3f0/0x5c468 camX, 0x5c414/0x5c48c camY) and Cursor_moveX/Y's
 *  Map_moveCameraX/Y (0x31774/0x31428) move it. `camera` omitted = the
 *  Map_initVar seed (view.camX/camY).
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} camera live camera override
 * @returns {Rop2CameraPos} live camera position
 */
export function liveCamera(view, camera) {
  return {
    x: typeof camera?.x === 'number' && Number.isFinite(camera.x) ? camera.x : view.camX,
    y: typeof camera?.y === 'number' && Number.isFinite(camera.y) ? camera.y : view.camY,
  };
}
