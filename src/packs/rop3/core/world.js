// @ts-check
/* GAME-PACK 3 (RoP3) — the native MAP CAMERA + WORLD CURSOR blocks, byte for
 *  byte (Map_* / Cursor_* of .analysis/rop3/native/guest3.arm32).
 *
 *  Pure: no DOM, no VM. The state is the native memory itself:
 *    world.cam  Uint8Array(0x104)  the `_iIDCamera` block (Map_loadMap @0x77104
 *                                  `MC_knlCalloc(0x104)` — fresh per map);
 *    world.cur  Uint8Array(0x26)   the `_iIDCursor` block (Cursor_loadRes
 *                                  @0x373b4 `MC_knlCalloc(0x26)`);
 *    world.mapW/mapH               `_iIDMap +0x12/+0x14`;
 *    world.cameraState             the s8 global `_iCameraState` (Map_setCameraState
 *                                  @0x71798) — NOT part of the camera block, so a
 *                                  map load never resets it;
 *    world.cameraMoveType          the s8 global `_iCameraMoveType` (Cursor_moveX/Y
 *                                  camera follow selector, 0 = dead band);
 *    world.sprFrame[0..1]          `_sprCursor[bank]+0x40` animation frames;
 *  plus the cursor-side globals (_isDoubleClick, _lMouseCTime, _isFastMotionSet,
 *  _iPlayMotCnt, _isCursorAllert, _bCursorCheckPoint).
 *
 *  Every function is a transliteration of the routine named in its comment
 *  (address = the guest's .symtab), verified frame by frame against the guest
 *  under Unicorn by tools/rop-audit/rop3-world-cpu.py →
 *  tests/rop3-parity-room-camera.test.js.
 *
 *  Native callees outside this module are reached through `world.env`:
 *    skip()                 _eventManager+0x17 (the movie-skip byte)
 *    rand(lo, hi)           UM_Rand @0x8f698 (inclusive)
 *    canMoveMap(dir)        EventMgr_canMoveMap @0x41bc0
 *    objects()              the Cursor_checkObject lists (doors/nors/zones)
 *    curScrCheck()          EventMgr_curScrCheck @0x49cd4
 *    okKey(id)              EventMgr_OnEventMsgOkKey @0x4beb8
 *    moveEdge(dir)          EventMgr_onMsgMoveEdge @0x4be64
 *    timerPause()           GameFrame_TimerPause(1) + GameFrame_RTimerPause(1)
 *    particle(x, y)         ParticleGenerate(_pSetIDCursor, x, y, ...) @0x35be8
 *    itemCount()            Item_getCountAll @0x69584 (s8)
 *    changeUseItem(id) / initUseChar()
 *    now()                  MC_knlCurrentTime (ms)
 *    scrollMaxFrame(action) SP_getMaxFrame(cam+0x90, action, 0)
 *    cursorMaxFrame(bank, action, dir)  SP_getMaxFrame(_sprCursor[bank]+8, ...)
 *    vibrate(ms), loadPinLight(), freePinLight(), loadSpr(slot), releaseSpr(slot)
 */

import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from './patches/policy.js';

/* ------------------------------------------------------------- bytes */

/** @param {any} v */
const s8v = (v) => ((v & 0xff) << 24) >> 24;
/** @param {any} v */
const s16v = (v) => ((v & 0xffff) << 16) >> 16;
/** @param {any} v */
const u16v = (v) => v & 0xffff;
/** @param {any} b @param {any} o */
const rd8 = (b, o) => b[o];
/** @param {any} b @param {any} o */
const rs8 = (b, o) => s8v(b[o]);
/** @param {any} b @param {any} o */
const rd16 = (b, o) => b[o] | (b[o + 1] << 8);
/** @param {any} b @param {any} o */
const rs16 = (b, o) => s16v(rd16(b, o));
/** @param {any} b @param {any} o */
const rd32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
/** @param {any} b @param {any} o @param {any} v */
const wr8 = (b, o, v) => { b[o] = v & 0xff; };
/** @param {any} b @param {any} o @param {any} v */
const wr16 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >>> 8) & 0xff; };
/** @param {any} b @param {any} o @param {any} v */
const wr32 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >>> 8) & 0xff; b[o + 2] = (v >>> 16) & 0xff; b[o + 3] = (v >>> 24) & 0xff; };

/* __aeabi_idiv @0x9bae8: truncating; a zero divisor returns 0 (Unicorn-run). */
/** @param {any} a @param {any} b */
export function idiv(a, b) {
  a |= 0; b |= 0;
  if (b === 0) return 0;
  return (a / b) | 0;
}

export { s8v as rop3S8, s16v as rop3S16 };

/** Camera block offsets (`_iIDCamera`), named from the readers/writers. */
export const CAM = Object.freeze({
  DPX: 0x00, DPY: 0x02, DPW: 0x04, DPH: 0x06,
  SHOW_X: 0x08, SHOW_Y: 0x0a, SHOW_W: 0x0c, SHOW_H: 0x0e,
  MAX_CAM_X: 0x10, MAX_CAM_Y: 0x12, CAM_X: 0x14, CAM_Y: 0x16,
  NEXT_X: 0x18, NEXT_Y: 0x1a, MOVE_X: 0x1c, MOVE_Y: 0x1e,
  ZOOM_X: 0x20, ZOOM_Y: 0x22, SCROLL_X: 0x24, SCROLL_Y: 0x25,
  SHAKE_X: 0x6c, SHAKE_Y: 0x6d, FLASH_MODE: 0x6e, STEP_6F: 0x6f,
  COUNT: 0x70, PHASE: 0x71, PROGRESS: 0x72, CIRCLE: 0x73, COVER_KIND: 0x74,
  EFF_ON: 0x75, COVERED: 0x76, ZOOM_HOLD: 0x77, FLASHLIGHT: 0x78, SMOOTH_SPEED: 0x79,
  CAM_MOVING: 0x7a, ZOOM_SPEED: 0x7b, ZOOM_OUT: 0x7c, RADIUS: 0x7e, REVERSE: 0x80,
  FL_RADIUS: 0x82, FL_STEP: 0x84, SCROLL_DIR: 0x85, SCROLL_PHASE: 0x86,
  SCROLL_FRAME: 0xc8, MAP_DELETE: 0xcc, TONE_ON: 0xcd, TONE_CE: 0xce, TONE_ALPHA: 0xcf,
  TONE_STEP: 0xd0, TONE_COLOR: 0xd4, TONE_TARGET: 0xd8, DELETE_COLOR: 0xdc,
  FADE_LEVEL: 0xe0, FADE_STEP: 0xe1, FADE_STOP: 0xe2, TONE_MODE: 0xe3, FADE_ON: 0xe4,
  SHAKE_AXIS: 0xe5, FIRE: 0x100,
});

/** Cursor block offsets (`_iIDCursor`). */
export const CUR = Object.freeze({
  STEP0: 0x00, STEP1: 0x01, MIN_X: 0x02, MAX_X: 0x04, MIN_Y: 0x06, MAX_Y: 0x08,
  X: 0x0a, Y: 0x0c, TX: 0x0e, TY: 0x10, TYPE: 0x12, MOT: 0x13, DIR: 0x14,
  ITEM: 0x16, SLOT: 0x18, SAVED_TYPE: 0x1a, SAVED_MOT: 0x1b, LAST_DIR: 0x1c,
  EVENT: 0x1e, EDGE: 0x20, MOVING: 0x21, SHOW: 0x22, ARMED: 0x23, MSTEP: 0x24,
});

/* Map block offsets (`_iIDMap`, Map_loadMap @0x770e4 `MC_knlCalloc(0xbc)` —
 *  fresh per map): the map image size, the foreground (fgi) and the
 *  background (bgi) image layers. */
export const MAP = Object.freeze({
  MAP_W: 0x12, MAP_H: 0x14,
  FGI_ID: 0x2a, FGI_TYPE: 0x2b, FGI_BLEND: 0x2c, FGI_ALPHA: 0x2d,
  FGI_IMG: 0x30, FGI_W: 0x32, FGI_H: 0x34, FGI_OFF: 0x48, FGI_FRAME: 0x8c,
  BGI_TYPE: 0x90, BGI_OFF: 0x92, BGI_RX: 0x94, BGI_IX: 0x96, BGI_RY: 0x98, BGI_IY: 0x9a,
  BGI_ID: 0x9c, BGI_COLOR: 0xa0, BGI_IMG: 0xa4, BGI_W: 0xa6, BGI_H: 0xa8,
});

export const ROP3_EVENT_NONE = -999;
export const ROP3_EDGE_NONE = 0x64;
/* MAP_SHAKE_PATTERN (12 s8 at the GOT slot procCamera @0x769dc reads). */
export const ROP3_MAP_SHAKE_PATTERN = Object.freeze([-3, -6, -14, -7, -3, 0, 3, 6, 14, 7, 3, 0]);

const noop = () => {};
const DEFAULT_ENV = Object.freeze({
  skip: () => false,
  /** @param {any} lo */
  rand: (lo) => lo,
  canMoveMap: () => false,
  objects: () => null,
  curScrCheck: noop,
  okKey: noop,
  moveEdge: noop,
  timerPause: noop,
  particle: noop,
  itemCount: () => 0,
  changeUseItem: noop,
  initUseChar: noop,
  now: () => 0,
  scrollMaxFrame: () => 0,
  cursorMaxFrame: () => 0,
  vibrate: noop,
  loadPinLight: noop,
  freePinLight: noop,
  loadSpr: noop,
  releaseSpr: noop,
  shakePattern: ROP3_MAP_SHAKE_PATTERN,
});

/** A fresh world: zeroed blocks (MC_knlCalloc), env merged over defaults. */
export function createRoP3World({ lcdW = 240, lcdH = 400, env = {} } = {}) {
  const map = new Uint8Array(0xbc);
  map[MAP.BGI_ID] = 0xff; // no layer before a Map_loadMap (Map_initVar @0x71630/@0x71634)
  map[MAP.FGI_ID] = 0xff;
  return {
    cam: new Uint8Array(0x104),
    map,
    cur: new Uint8Array(0x26),
    mapW: 0, mapH: 0,
    lcdW, lcdH,
    cameraState: 0,
    cameraMoveType: 0,
    sprFrame: [0, 0],
    isDoubleClick: 0,
    mouseCTime: 0,
    isFastMotionSet: 0,
    playMotCnt: 0,
    isCursorAllert: 0,
    bCursorCheckPoint: 0,
    env: { ...DEFAULT_ENV, ...env },
  };
}

/** @param {any} w */
const lcdHalfW = (w) => s16v(w.lcdW) >> 1; // _lcdG+0x48 (DM_Initialize @0x3f664)
/** @param {any} w */
const lcdHalfH = (w) => s16v(w.lcdH) >> 1; // _lcdG+0x4a (@0x3f65c)
/** @param {any} w */
const skip = (w) => !!w.env.skip();

/* ================================================================ Map */

/* Map_loadMap @0x770c0 camera half: a fresh zeroed `_iIDCamera` block, the
 *  map size, then Map_initVar. `_iCameraState` is a separate global and is
 *  NOT reset here. */
/** @param {any} w @param {any} mapW @param {any} mapH */
export function mapLoad(w, mapW, mapH) {
  w.cam.fill(0);
  w.map.fill(0);
  w.mapW = mapW & 0xffff;
  w.mapH = mapH & 0xffff;
  wr16(w.map, MAP.MAP_W, mapW);
  wr16(w.map, MAP.MAP_H, mapH);
  mapInitVar(w);
}

/* Map_initVar @0x71600. */
/** @param {any} w */
export function mapInitVar(w) {
  const c = w.cam;
  if (w.map) {
    wr8(w.map, MAP.BGI_ID, 0xff); // @0x71630: no bgi / no fgi until a cond 13/14
    wr8(w.map, MAP.FGI_ID, 0xff); // @0x71634
    wr16(w.map, 0, w.mapW); // @0x716a8 map +0 = +0x12
    wr16(w.map, 2, w.mapH); // @0x716a0 map +2 = +0x14
  }
  wr16(c, CAM.DPH, 0x118);
  const lcdH = s16v(w.lcdH);
  const dpy = lcdH > 0x118 ? (((lcdH - 0x136) << 15) >>> 16) : 0;
  wr16(c, CAM.DPY, dpy);
  wr16(c, CAM.DPX, 0);
  wr16(c, CAM.DPW, w.lcdW);
  const lcdW = s16v(w.lcdW);
  let r1 = w.mapW - lcdW;
  if (r1 < 0) r1 = 0;
  wr16(c, CAM.MAX_CAM_X, r1);
  let r0 = w.mapH - 0x118;
  if (r0 < 0) r0 = 0;
  wr16(c, CAM.MAX_CAM_Y, r0);
  const mapW = s16v(w.mapW);
  const mapH = s16v(w.mapH);
  if (lcdW < mapW) {
    wr8(c, CAM.SCROLL_X, 1);
    wr16(c, CAM.SHOW_W, w.lcdW);
    wr16(c, CAM.SHOW_X, 0);
    wr16(c, CAM.CAM_X, (mapW >> 1) - (lcdW >> 1));
  } else {
    wr16(c, CAM.SHOW_X, (lcdW - mapW) >> 1);
    wr16(c, CAM.SHOW_W, w.mapW);
    wr16(c, CAM.CAM_X, 0);
    wr8(c, CAM.SCROLL_X, 0);
  }
  if (mapH > 0x118) {
    wr16(c, CAM.CAM_Y, (mapH >> 1) - 0x8c);
    wr8(c, CAM.SCROLL_Y, 1);
    wr16(c, CAM.SHOW_H, 0x118);
    wr16(c, CAM.SHOW_Y, rd16(c, CAM.DPY));
  } else {
    const dph = rs16(c, CAM.DPH);
    wr16(c, CAM.SHOW_Y, rd16(c, CAM.DPY) + ((dph - mapH) >> 1));
    wr16(c, CAM.SHOW_H, w.mapH);
    wr16(c, CAM.CAM_Y, 0);
    wr8(c, CAM.SCROLL_Y, 0);
  }
  wr8(c, CAM.FIRE, 0);
  wr8(c, CAM.TONE_CE, 0xff);
  wr8(c, CAM.REVERSE, 0);
  wr8(c, CAM.MAP_DELETE, 0);
  wr8(c, CAM.COVERED, 0);
  wr8(c, CAM.FADE_LEVEL, 0xff);
  wr8(c, CAM.TONE_ON, 0);
  wr8(c, CAM.CAM_MOVING, 0);
}

/* Map_setCameraState @0x71798. */
/** @param {any} w @param {any} s */
export function mapSetCameraState(w, s) { w.cameraState = s8v(s); }

/* Map_setCameraEffOff @0x717b8. */
/** @param {any} w */
export function mapSetCameraEffOff(w) {
  wr8(w.cam, CAM.EFF_ON, 0);
  mapSetCameraState(w, 0);
}

/* Map_getCameraState @0x7254c (s8). */
/** @param {any} w */
export function mapGetCameraState(w) { return w.cameraState; }
/* Map_isEffOn @0x72330. */
/** @param {any} w */
export function mapIsEffOn(w) { return rd8(w.cam, CAM.EFF_ON); }
/* Map_isCameraMoving @0x7271c. */
/** @param {any} w */
export function mapIsCameraMoving(w) { return rd8(w.cam, CAM.CAM_MOVING); }
/* Map_setEffOn @0x7221c. */
/** @param {any} w @param {any} v */
export function mapSetEffOn(w, v) { wr8(w.cam, CAM.EFF_ON, v); }

/** @param {any} w @param {any} x @param {any} y @param {any} ox @param {any} oy */
function setNextXY(w, x, y, ox, oy) {
  const c = w.cam;
  if (rd8(c, CAM.SCROLL_X) !== 0) {
    if (x < 0) wr16(c, ox, 0);
    else if (x <= rs16(c, CAM.MAX_CAM_X)) wr16(c, ox, x);
    else wr16(c, ox, rd16(c, CAM.MAX_CAM_X));
  } else {
    wr16(c, ox, 0);
  }
  if (rd8(c, CAM.SCROLL_Y) !== 0) {
    if (y < 0) wr16(c, oy, 0);
    else if (y <= rs16(c, CAM.MAX_CAM_Y)) wr16(c, oy, y);
    else wr16(c, oy, rd16(c, CAM.MAX_CAM_Y));
  } else {
    wr16(c, oy, 0);
  }
}

/* Map_setNextCameraXY @0x717e4. */
/** @param {any} w @param {any} x @param {any} y */
export function mapSetNextCameraXY(w, x, y) { setNextXY(w, x, y, CAM.NEXT_X, CAM.NEXT_Y); }
/* Map_setNextMovingCameraXY @0x71870. */
/** @param {any} w @param {any} x @param {any} y */
export function mapSetNextMovingCameraXY(w, x, y) { setNextXY(w, x, y, CAM.MOVE_X, CAM.MOVE_Y); }

/* Map_moveCameraX @0x718fc. */
/** @param {any} w @param {any} d */
export function mapMoveCameraX(w, d) {
  const c = w.cam;
  if (rd8(c, CAM.SCROLL_X) === 0) return;
  const r1 = rd16(c, CAM.CAM_X);
  const r2 = d + s16v(r1);
  if (r2 <= 0) { wr16(c, CAM.CAM_X, 0); return; }
  const max = rd16(c, CAM.MAX_CAM_X);
  if (r2 < s16v(max)) wr16(c, CAM.CAM_X, d + r1);
  else wr16(c, CAM.CAM_X, max);
}

/* Map_moveCameraY @0x71964. */
/** @param {any} w @param {any} d */
export function mapMoveCameraY(w, d) {
  const c = w.cam;
  if (rd8(c, CAM.SCROLL_Y) === 0) return;
  const r1 = rd16(c, CAM.CAM_Y);
  const r2 = d + s16v(r1);
  if (r2 <= 0) { wr16(c, CAM.CAM_Y, 0); return; }
  const max = rd16(c, CAM.MAX_CAM_Y);
  if (r2 <= s16v(max)) wr16(c, CAM.CAM_Y, d + r1);
  else wr16(c, CAM.CAM_Y, max);
}

/* Map_setSmoothCamera @0x719cc. */
/** @param {any} w @param {any} x @param {any} y */
export function mapSetSmoothCamera(w, x, y) {
  mapSetCameraState(w, 1);
  mapSetNextCameraXY(w, x, y);
}

/* Map_setSmoothCameraPixel @0x719f0. */
/** @param {any} w @param {any} dx @param {any} dy */
export function mapSetSmoothCameraPixel(w, dx, dy) {
  mapSetCameraState(w, 1);
  const c = w.cam;
  mapSetNextCameraXY(w, s16v(dx + rd16(c, CAM.CAM_X)), s16v(dy + rd16(c, CAM.CAM_Y)));
}

/* Map_setDirectCamera @0x71a48. */
/** @param {any} w @param {any} x @param {any} y */
export function mapSetDirectCamera(w, x, y) {
  mapSetCameraState(w, 2);
  const c = w.cam;
  wr16(c, CAM.NEXT_Y, y - rd16(c, CAM.CAM_Y));
  wr16(c, CAM.NEXT_X, x - rd16(c, CAM.CAM_X));
}

/* Map_setDirectCameraPixel @0x71a94. */
/** @param {any} w @param {any} dx @param {any} dy */
export function mapSetDirectCameraPixel(w, dx, dy) {
  mapSetCameraState(w, 2);
  wr16(w.cam, CAM.NEXT_Y, dy);
  wr16(w.cam, CAM.NEXT_X, dx);
}

/* Map_setRadius @0x71ad0: 2→50, 5→25, 10→20, 20→10 (+0x7e), else unchanged. */
/** @param {any} w @param {any} n */
export function mapSetRadius(w, n) {
  const v = { 2: 0x32, 5: 0x19, 10: 0x14, 20: 0x0a }[n | 0];
  if (v !== undefined) wr16(w.cam, CAM.RADIUS, v);
}

/* Map_setZoomOut @0x71b9c. */
/** @param {any} w @param {any} n */
export function mapSetZoomOut(w, n) {
  const c = w.cam;
  if (skip(w)) { wr8(c, CAM.ZOOM_HOLD, 0); return; }
  mapSetRadius(w, n);
  wr8(c, CAM.COUNT, 0);
  wr8(c, CAM.ZOOM_OUT, n);
  wr8(c, CAM.ZOOM_HOLD, 0);
  mapSetCameraState(w, 12);
  wr8(c, CAM.EFF_ON, 1);
}

/* Map_setBlind @0x71c18. */
/** @param {any} w @param {any} on @param {any} pct */
export function mapSetBlind(w, on, pct) {
  const c = w.cam;
  if (on !== 0) {
    if (skip(w)) wr8(c, CAM.COVERED, 1);
    else { wr8(c, CAM.EFF_ON, 1); mapSetCameraState(w, 7); }
  } else {
    wr8(c, CAM.COVERED, 0);
    if (!skip(w)) { wr8(c, CAM.EFF_ON, 1); mapSetCameraState(w, 8); }
  }
  wr8(c, CAM.PROGRESS, 0);
  wr8(c, CAM.COUNT, pct);
  const p = pct >>> 0;
  wr8(c, CAM.STEP_6F, p > 0x14 ? 1 : idiv(0x14, pct) & 0xff);
}

/* Map_SetEffFlash @0x71d04. */
/** @param {any} w @param {any} count @param {any} mode */
export function mapSetEffFlash(w, count, mode) {
  if (skip(w)) return;
  mapSetCameraState(w, 3);
  const c = w.cam;
  wr8(c, CAM.FLASH_MODE, mode);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.COUNT, count);
}

/* Map_SetEffShakeMove @0x71d60. */
/** @param {any} w @param {any} axis @param {any} n */
export function mapSetEffShakeMove(w, axis, n) {
  if (skip(w)) return;
  mapSetCameraState(w, 20);
  const c = w.cam;
  wr8(c, CAM.PROGRESS, 0);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.SHAKE_AXIS, axis);
  wr8(c, CAM.COUNT, Math.imul(6, n));
}

/* Map_setCircleOnOff @0x71dc8. */
/** @param {any} w @param {any} on */
export function mapSetCircleOnOff(w, on) {
  const c = w.cam;
  if (on === 0) wr8(c, CAM.COVERED, 0);
  if (skip(w)) {
    if (on !== 0) wr8(c, CAM.COVERED, 1);
    return;
  }
  wr8(c, CAM.CIRCLE, 10);
  wr8(c, CAM.EFF_ON, 1);
  if (on !== 0) {
    mapSetCameraState(w, 14);
    wr8(c, CAM.PROGRESS, 0);
    wr8(c, CAM.COUNT, 10);
  } else {
    mapSetCameraState(w, 15);
    wr8(c, CAM.COUNT, 10);
  }
}

/* Map_setMapReverse @0x71e84. */
/** @param {any} w @param {any} v */
export function mapSetMapReverse(w, v) {
  if (rd8(w.cam, CAM.REVERSE) !== (v & 0xff)) wr8(w.cam, CAM.REVERSE, v);
}

/* Map_setMapDelete @0x71eb0. */
/** @param {any} w @param {any} on @param {any} color */
export function mapSetMapDelete(w, on, color) {
  const c = w.cam;
  if (rd8(c, CAM.MAP_DELETE) === (on & 0xff)) return;
  wr8(c, CAM.MAP_DELETE, on);
  wr32(c, CAM.DELETE_COLOR, on === 0 ? 0 : color);
}

/* Map_setFadeInOUt @0x71eec(on, colorFlag, count, stop). */
/** @param {any} w @param {any} on @param {any} colorFlag @param {any} count @param {any} stop */
export function mapSetFadeInOut(w, on, colorFlag, count, stop) {
  const c = w.cam;
  if (on === 0) wr8(c, CAM.MAP_DELETE, 0);
  wr8(c, CAM.FADE_ON, on);
  if (skip(w)) {
    wr8(c, CAM.MAP_DELETE, on !== 0 ? 1 : 0);
    return;
  }
  mapSetCameraState(w, 16);
  wr8(c, CAM.FADE_LEVEL, on !== 0 ? 0x64 : 1);
  wr32(c, CAM.DELETE_COLOR, colorFlag !== 0 ? 0x00ffffff : colorFlag);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.COUNT, count);
  const step = idiv(0x64, count) & 0xff;
  wr8(c, CAM.FADE_STEP, on !== 0 ? -step : step);
  wr8(c, CAM.FADE_STOP, stop);
}

/* Map_setToneAlpha @0x71fb8(on, color, alpha, steps, mode). */
/** @param {any} w @param {any} on @param {any} color @param {any} alpha @param {any} steps @param {any} mode */
export function mapSetToneAlpha(w, on, color, alpha, steps, mode) {
  const c = w.cam;
  if (skip(w)) {
    wr8(c, CAM.TONE_MODE, mode);
    wr8(c, CAM.TONE_ON, on);
    if (on !== 0) {
      wr8(c, CAM.TONE_ALPHA, alpha);
      if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapSetToneAlpha:skipColorTarget', { color, alpha })) {
        wr32(c, CAM.TONE_COLOR, color);
        wr8(c, CAM.TONE_TARGET, alpha);
      }
    } else { wr32(c, CAM.TONE_COLOR, 0); wr8(c, CAM.TONE_ALPHA, 0); }
    return;
  }
  wr8(c, CAM.TONE_ON, 1);
  wr8(c, CAM.COUNT, steps);
  wr8(c, CAM.EFF_ON, 1);
  mapSetCameraState(w, 18);
  if (alpha > 0x64) wr8(c, CAM.COUNT, 2);
  wr32(c, CAM.TONE_COLOR, color);
  wr8(c, CAM.TONE_MODE, mode);
  wr8(c, CAM.TONE_TARGET, alpha);
  if (on === 0) {
    wr8(c, CAM.TONE_ALPHA, alpha);
    wr8(c, CAM.TONE_STEP, -idiv(alpha, steps));
  } else {
    wr8(c, CAM.TONE_ALPHA, 0);
    wr8(c, CAM.TONE_STEP, idiv(alpha, steps));
  }
}

/* Map_changeToneAlpha @0x720a0(from, to, steps). */
/** @param {any} w @param {any} from @param {any} to @param {any} steps */
export function mapChangeToneAlpha(w, from, to, steps) {
  const c = w.cam;
  if (skip(w)) {
    wr8(c, CAM.TONE_ALPHA, to);
    wr8(c, CAM.TONE_ON, 1);
    return;
  }
  wr8(c, CAM.TONE_ON, 1);
  wr8(c, CAM.COUNT, steps);
  wr8(c, CAM.EFF_ON, 1);
  mapSetCameraState(w, 19);
  wr8(c, CAM.TONE_TARGET, to);
  wr8(c, CAM.TONE_ALPHA, from);
  wr8(c, CAM.TONE_STEP, idiv(to - from, steps));
}

/* Map_setFlashLight @0x72138. */
/** @param {any} w @param {any} on */
export function mapSetFlashLight(w, on) {
  wr8(w.cam, CAM.FLASHLIGHT, on);
  wr16(w.cam, CAM.FL_RADIUS, 0x3c);
}

/* Map_setFlashLightZoom @0x72164(on, n). */
/** @param {any} w @param {any} on @param {any} n */
export function mapSetFlashLightZoom(w, on, n) {
  const c = w.cam;
  wr8(c, CAM.FLASHLIGHT, 1);
  if (skip(w)) {
    wr16(c, CAM.FL_RADIUS, on !== 0 ? 0x28 : 0x3c);
    return;
  }
  wr8(c, CAM.COUNT, n);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.FL_STEP, on === 0 ? idiv(0x14, n) : idiv(-0x14, n));
  mapSetCameraState(w, 17);
}

/* Map_setFireEffect @0x721f8. */
/** @param {any} w @param {any} v */
export function mapSetFireEffect(w, v) { wr8(w.cam, CAM.FIRE, v); }

/* Map_reviseCameraX @0x72240(x, off) / Map_reviseCameraY @0x72280. */
/** @param {any} w @param {any} x @param {any} off */
export function mapReviseCameraX(w, x, off) {
  const r1 = (off + x) | 0;
  if (r1 < 0) return 0;
  const max = rs16(w.cam, CAM.MAX_CAM_X);
  return r1 <= max ? s16v(r1) : max;
}
/** @param {any} w @param {any} y @param {any} off */
export function mapReviseCameraY(w, y, off) {
  const r1 = (off + y) | 0;
  if (r1 < 0) return 0;
  const max = rs16(w.cam, CAM.MAX_CAM_Y);
  return r1 <= max ? s16v(r1) : max;
}

/** @param {any} w @param {any} pct @param {any} kind */
function coverRatio(w, pct, kind) {
  const c = w.cam;
  const span = (kind >>> 0) > 1 ? rs16(c, CAM.SHOW_W) : rs16(c, CAM.SHOW_H);
  wr8(c, CAM.STEP_6F, idiv(span, pct));
}

/* Map_SetEffCoverIn @0x7417c(pct, kind). */
/** @param {any} w @param {any} pct @param {any} kind */
export function mapSetEffCoverIn(w, pct, kind) {
  const c = w.cam;
  wr8(c, CAM.COVERED, 0);
  if (skip(w)) return;
  w.env.loadSpr(0x28);
  mapSetCameraState(w, 6);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.PROGRESS, 0);
  wr8(c, CAM.COUNT, pct);
  wr8(c, CAM.COVER_KIND, kind);
  coverRatio(w, pct, kind & 0xff);
}

/* Map_SetEffCoverOut @0x74238(pct, kind). */
/** @param {any} w @param {any} pct @param {any} kind */
export function mapSetEffCoverOut(w, pct, kind) {
  const c = w.cam;
  if (skip(w)) { wr8(c, CAM.COVERED, 1); return; }
  w.env.loadSpr(0x28);
  mapSetCameraState(w, 5);
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.PROGRESS, 0);
  wr8(c, CAM.COUNT, pct);
  wr8(c, CAM.COVER_KIND, kind);
  coverRatio(w, pct, kind & 0xff);
}

/** @param {any} w @param {any} x @param {any} y */
function reviseTarget(w, x, y) {
  const c = w.cam;
  const X = u16v(mapReviseCameraX(w, x, -(rs16(c, CAM.SHOW_W) >> 1)));
  const Y = u16v(mapReviseCameraY(w, y, -(rs16(c, CAM.SHOW_H) >> 1)));
  return { X, Y };
}

/** @param {any} w @param {any} X @param {any} Y */
function jumpTo(w, X, Y) {
  const c = w.cam;
  mapMoveCameraX(w, s16v(X - rd16(c, CAM.CAM_X)));
  mapMoveCameraY(w, s16v(Y - rd16(c, CAM.CAM_Y)));
}

/* Map_setEffScroll @0x74470(x, y, dir). */
/** @param {any} w @param {any} x @param {any} y @param {any} dir */
export function mapSetEffScroll(w, x, y, dir) {
  const c = w.cam;
  const yy = y === -1 ? rs16(c, CAM.CAM_Y) : y;
  const { X, Y } = reviseTarget(w, x, yy);
  if (skip(w)) {
    jumpTo(w, X, Y);
    cursorMoveCenter(w, 1);
    return;
  }
  wr8(c, CAM.EFF_ON, 1);
  if (rs16(c, CAM.SHOW_W) >= s16v(w.mapW)) {
    wr8(c, CAM.SCROLL_DIR, dir === 0 ? 2 : 3);
  } else {
    wr8(c, CAM.SCROLL_DIR, rs16(c, CAM.CAM_X) >= s16v(X) ? 2 : 3);
  }
  wr8(c, CAM.SCROLL_PHASE, 0);
  if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapSetEffScroll:resetFrame', { phase: 0 })) {
    wr8(c, CAM.SCROLL_FRAME, 0);
  }
  mapSetNextCameraXY(w, s16v(X), s16v(Y));
  w.env.loadSpr(0x88);
  mapSetCameraState(w, 22);
}

/* Map_setZoomIn @0x745c0(x, y, speed). */
/** @param {any} w @param {any} x @param {any} y @param {any} speed */
export function mapSetZoomIn(w, x, y, speed) {
  const c = w.cam;
  wr16(c, CAM.ZOOM_Y, y);
  wr16(c, CAM.ZOOM_X, x);
  const { X, Y } = reviseTarget(w, x, y);
  if (skip(w)) {
    jumpTo(w, X, Y);
    wr8(c, CAM.ZOOM_HOLD, 1);
    cursorMoveCenter(w, 1);
    return;
  }
  wr8(c, CAM.PHASE, 0);
  wr8(c, CAM.EFF_ON, 1);
  mapSetRadius(w, speed);
  wr8(c, CAM.COUNT, 2);
  wr16(c, CAM.NEXT_X, X - rd16(c, CAM.CAM_X));
  wr16(c, CAM.NEXT_Y, Y - rd16(c, CAM.CAM_Y));
  wr8(c, CAM.ZOOM_SPEED, speed);
  mapSetCameraState(w, 11);
}

/* Map_setEvtDirectCamera @0x746d4(x, y). */
/** @param {any} w @param {any} x @param {any} y */
export function mapSetEvtDirectCamera(w, x, y) {
  const c = w.cam;
  const { X, Y } = reviseTarget(w, x, y);
  if (skip(w)) {
    jumpTo(w, X, Y);
    cursorMoveCenter(w, 1);
    return;
  }
  mapSetCameraState(w, 2);
  wr8(c, CAM.EFF_ON, 1);
  wr16(c, CAM.NEXT_Y, Y - rd16(c, CAM.CAM_Y));
  wr16(c, CAM.NEXT_X, X - rd16(c, CAM.CAM_X));
}

/* Map_SetEffShake @0x747b4(n). */
/** @param {any} w @param {any} n */
export function mapSetEffShake(w, n) {
  if (skip(w)) return;
  mapSetCameraState(w, 4);
  w.env.vibrate(0x1f4);
  wr8(w.cam, CAM.COUNT, n);
  wr8(w.cam, CAM.EFF_ON, 1);
}

/* Map_setEvtSmoothCamera @0x74810(x, y, speed, flag). */
/** @param {any} w @param {any} x @param {any} y @param {any} speed @param {any} flag */
export function mapSetEvtSmoothCamera(w, x, y, speed, flag) {
  const c = w.cam;
  const { X, Y } = reviseTarget(w, x, y);
  if (skip(w)) {
    jumpTo(w, X, Y);
    if (rd8(c, CAM.CAM_MOVING) !== 0) {
      wr8(c, CAM.CAM_MOVING, 0);
      w.env.curScrCheck();
    }
    cursorMoveCenter(w, 1);
    return;
  }
  const sp = { 2: 0x14, 5: 0x0a, 10: 0x05, 20: 0x02 }[speed | 0]; // @0x74880 table (speed-2)
  if (sp !== undefined) wr8(c, CAM.SMOOTH_SPEED, sp);
  if ((flag & 0xff) === 0) {
    mapSetSmoothCamera(w, s16v(X), s16v(Y));
    wr8(c, CAM.EFF_ON, 1);
  } else {
    wr8(c, CAM.CAM_MOVING, flag);
    mapSetNextMovingCameraXY(w, s16v(X), s16v(Y));
  }
}

/* Map_setPinLight @0x72810. */
/** @param {any} w */
export function mapSetPinLight(w) {
  if (skip(w)) return;
  const c = w.cam;
  wr8(c, CAM.EFF_ON, 1);
  wr8(c, CAM.COUNT, 0x42);
  wr8(c, CAM.PROGRESS, 0);
  // Map_loadPinLight @0x727e0: GM_LoadImage(cam+0xe8, "i/IMG_PL").
  const img = w.env.loadImage ? w.env.loadImage('i/IMG_PL') : null;
  for (let i = 0; i < 0x18; i += 1) c[0xe8 + i] = 0;
  wr16(c, 0xea, img?.w ?? 0);
  wr16(c, 0xec, img?.h ?? 0);
  mapSetCameraState(w, 21);
}

/* Map_MoveGapXY @0x76538(dx, dy). */
/** @param {any} w @param {any} dx @param {any} dy */
export function mapMoveGapXY(w, dx, dy) {
  let r4 = rd8(w.cam, CAM.SMOOTH_SPEED);
  if (s8v(r4) <= 0) r4 = 5;
  const step = s8v(r4);
  if (dx !== 0) {
    if (Math.abs(dx) < step) mapMoveCameraX(w, dx);
    else mapMoveCameraX(w, dx > 0 ? step : -step);
  }
  if (dy === 0) return;
  if (Math.abs(dy) < step) mapMoveCameraY(w, dy);
  else mapMoveCameraY(w, dy > 0 ? step : -step);
}

/* Map_procMovingCamera @0x76604. */
/** @param {any} w */
export function mapProcMovingCamera(w) {
  const c = w.cam;
  if (rd8(c, CAM.CAM_MOVING) === 0) return;
  const dx = u16v(rd16(c, CAM.MOVE_X) - rd16(c, CAM.CAM_X));
  const dy = u16v(rd16(c, CAM.MOVE_Y) - rd16(c, CAM.CAM_Y));
  if (skip(w)) {
    mapMoveCameraX(w, s16v(dx));
    mapMoveCameraY(w, s16v(dy));
    cursorMoveCenter(w, 1);
    wr8(c, CAM.CAM_MOVING, 0);
    w.env.curScrCheck();
    if (rd8(c, CAM.CAM_MOVING) === 0) { w.env.curScrCheck(); return; }
  } else if ((dx | dy) !== 0) {
    mapMoveGapXY(w, s16v(dx), s16v(dy));
    return;
  }
  wr8(c, CAM.CAM_MOVING, 0);
  cursorMoveCenter(w, 1);
  w.env.curScrCheck();
}

/** @param {any} w @param {any} c @param {any} caseId */
function applyToneRampStepEnd(w, c, caseId) {
  let fin = false;
  if (skip(w)) {
    wr8(c, CAM.COUNT, 0);
    fin = true;
  } else {
    const r3 = rd8(c, CAM.COUNT);
    if (r3 === 0) fin = true;
    else wr8(c, CAM.COUNT, r3 - 1);
  }
  if (!fin) return false;
  if (caseId === 18) {
    if (rs8(c, CAM.TONE_STEP) >= 0) wr8(c, CAM.TONE_ALPHA, rd8(c, CAM.TONE_TARGET));
    else { wr8(c, CAM.TONE_ON, 0); wr8(c, CAM.TONE_ALPHA, 0); }
  } else {
    wr8(c, CAM.TONE_ALPHA, rd8(c, CAM.TONE_TARGET));
  }
  mapSetCameraEffOff(w);
  if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapProcCamera:toneTerminalReturn', { state: caseId })) return true;
  return false;
}

/** @param {any} w @param {any} c */
function stepScrollCameraCase(w, c) {
  if (skip(w)) {
    mapMoveCameraX(w, s16v(rd16(c, CAM.NEXT_X) - rd16(c, CAM.CAM_X)));
    mapMoveCameraY(w, s16v(rd16(c, CAM.NEXT_Y) - rd16(c, CAM.CAM_Y)));
    wr8(c, CAM.SCROLL_PHASE, 3);
    w.env.releaseSpr(0x88);
    cursorMoveCenter(w, 1);
    mapSetCameraEffOff(w);
    return;
  }
  const r1 = s8v(rd8(c, CAM.SCROLL_PHASE));
  if (r1 === 1) {
    wr8(c, CAM.SCROLL_PHASE, 2);
    if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapProcCamera:resetFrame', { from: 1, to: 2 })) wr8(c, CAM.SCROLL_FRAME, 0);
    scrollStep(w);
    return;
  }
  let r3 = rd8(c, CAM.SCROLL_PHASE);
  if (r1 === 0 || r1 === 2) {
    const maxF = s8v(w.env.scrollMaxFrame(r1 !== 0 ? 1 : 0));
    if (rs8(c, CAM.SCROLL_FRAME) > maxF) {
      r3 = (r3 + 1) & 0xff;
      wr8(c, CAM.SCROLL_PHASE, r3);
      if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapProcCamera:resetFrame', { from: r1, to: r3 })) wr8(c, CAM.SCROLL_FRAME, 0);
    }
  }
  const phase = s8v(r3);
  if (phase === 0 || phase === 2) { scrollStep(w); return; }
  if (phase === 1) {
    const dir = rs8(c, CAM.SCROLL_DIR);
    const add = dir === 2 ? 4 : 0xfffc;
    mapMoveCameraX(w, s16v(rd16(c, CAM.NEXT_X) - rd16(c, CAM.CAM_X) + add));
    mapMoveCameraY(w, s16v(rd16(c, CAM.NEXT_Y) - rd16(c, CAM.CAM_Y)));
    return;
  }
  if (phase === 3) {
    w.env.releaseSpr(0x88);
    cursorMoveCenter(w, 1);
    mapSetCameraEffOff(w);
  }
}

/* Map_procCamera @0x766f0 — the per-frame camera/effect state machine. */
/** @param {any} w @param {any} c @param {any} _state */
function procCameraState1(w, c, _state) {
  const dx = u16v(rd16(c, CAM.NEXT_X) - rd16(c, CAM.CAM_X));
  const dy = u16v(rd16(c, CAM.NEXT_Y) - rd16(c, CAM.CAM_Y));
  if (skip(w)) {
    mapMoveCameraX(w, s16v(dx));
    mapMoveCameraY(w, s16v(dy));
    cursorMoveCenter(w, 1);
    if (rd8(c, CAM.CAM_MOVING) !== 0) {
      wr8(c, CAM.CAM_MOVING, 0);
      w.env.curScrCheck();
    }
  } else if ((dy | dx) !== 0) {
    mapMoveGapXY(w, s16v(dx), s16v(dy));
    return;
  }
  if (rd8(c, CAM.EFF_ON) !== 0) {
    wr8(c, CAM.EFF_ON, 0);
    cursorMoveCenter(w, 1);
  }
  if (rd8(c, CAM.CAM_MOVING) !== 0) {
    wr8(c, CAM.CAM_MOVING, 0);
    w.env.curScrCheck();
  }
  mapSetCameraState(w, 0);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState2(w, c, _state) {
  mapMoveCameraX(w, rs16(c, CAM.NEXT_X));
  mapMoveCameraY(w, rs16(c, CAM.NEXT_Y));
  if (rd8(c, CAM.EFF_ON) !== 0) {
    wr8(c, CAM.EFF_ON, 0);
    cursorMoveCenter(w, 1);
  }
  mapSetCameraState(w, 0);
  return;
}

/** @param {any} w @param {any} c @param {any} state */
function procCameraState3(w, c, state) {
  if (skip(w)) {
    wr8(c, CAM.COUNT, 0xff);
  } else {
    const r3 = rd8(c, CAM.COUNT);
    wr8(c, CAM.COUNT, r3 - 1);
    if (r3 !== 0) return;
  }
  if (state === 6 || state === 8) wr8(c, CAM.COVERED, 0);
  if (state === 5 || state === 7) wr8(c, CAM.COVERED, 1);
  mapSetCameraEffOff(w);
  w.env.releaseSpr(0x28);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState4(w, c, _state) {
  if (skip(w)) wr8(c, CAM.COUNT, 0);
  wr8(c, CAM.SHAKE_X, w.env.rand(-5, 0));
  wr8(c, CAM.SHAKE_Y, w.env.rand(-5, 5));
  const r3 = rd8(c, CAM.COUNT);
  wr8(c, CAM.COUNT, r3 - 1);
  if (r3 !== 0) return;
  wr8(c, CAM.SHAKE_Y, 0);
  wr8(c, CAM.SHAKE_X, 0);
  mapSetCameraEffOff(w);
  return;
}

/** @param {any} _w @param {any} _c @param {any} _state */
function procCameraState9(_w, _c, _state) {
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState11(w, c, _state) {
  if (skip(w)) {
    mapMoveCameraX(w, rs16(c, CAM.NEXT_X));
    mapMoveCameraY(w, rs16(c, CAM.NEXT_Y));
    wr8(c, CAM.PHASE, 2);
  }
  let r5;
  const r3 = rd8(c, CAM.COUNT);
  if (r3 === 0) {
    r5 = rd8(c, CAM.PHASE);
  } else {
    const n = (r3 - 1) & 0xff;
    wr8(c, CAM.COUNT, n);
    if (n !== 0) {
      r5 = rd8(c, CAM.PHASE);
    } else {
      r5 = rd8(c, CAM.PHASE);
      wr8(c, CAM.COUNT, r5 === 0 ? rd8(c, CAM.ZOOM_SPEED) : 2);
      if (r5 <= 1) { r5 = (r5 + 1) & 0xff; wr8(c, CAM.PHASE, r5); }
    }
  }
  if (r5 === 0) {
    mapMoveCameraX(w, rs16(c, CAM.NEXT_X));
    mapMoveCameraY(w, rs16(c, CAM.NEXT_Y));
    wr16(c, CAM.NEXT_Y, 0);
    wr16(c, CAM.NEXT_X, 0);
    return;
  }
  if (r5 !== 2) return;
  if (rd8(c, CAM.EFF_ON) === 0) return;
  wr8(c, CAM.ZOOM_HOLD, 1);
  cursorMoveCenter(w, 1);
  mapSetCameraEffOff(w);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState12(w, c, _state) {
  const r2 = rs8(c, CAM.ZOOM_OUT);
  let r3;
  if (skip(w)) { r3 = rd8(c, CAM.ZOOM_OUT); wr8(c, CAM.COUNT, r3); } else r3 = rd8(c, CAM.COUNT);
  if (r3 < r2) { r3 = (r3 + 1) & 0xff; wr8(c, CAM.COUNT, r3); }
  if (r3 !== r2) return;
  wr8(c, CAM.ZOOM_HOLD, 0);
  mapSetCameraEffOff(w);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState14(w, c, _state) {
  let r2; let r3;
  if (skip(w)) { r3 = rd8(c, CAM.COUNT); r2 = r3; wr8(c, CAM.PROGRESS, r3); } else { r2 = rd8(c, CAM.PROGRESS); r3 = rd8(c, CAM.COUNT); }
  if (r3 <= r2) { wr8(c, CAM.COVERED, 1); mapSetCameraEffOff(w); return; }
  wr8(c, CAM.PROGRESS, r2 + 1);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState15(w, c, _state) {
  if (skip(w)) { wr8(c, CAM.COUNT, 0); mapSetCameraEffOff(w); return; }
  const r3 = rd8(c, CAM.COUNT);
  if (r3 === 0) { mapSetCameraEffOff(w); return; }
  wr8(c, CAM.COUNT, r3 - 1);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState16(w, c, _state) {
  let r3;
  if (skip(w)) {
    r3 = rs8(c, CAM.FADE_STEP) > 0 ? 0x64 : 0;
    wr8(c, CAM.FADE_LEVEL, r3);
  } else r3 = rd8(c, CAM.FADE_LEVEL);
  r3 = (r3 + rd8(c, CAM.FADE_STEP)) & 0xff;
  wr8(c, CAM.FADE_LEVEL, r3);
  const lvl = s8v(r3);
  if (lvl > 0x63) {
    wr8(c, CAM.FADE_LEVEL, 0x64);
    wr8(c, CAM.FADE_STEP, 0);
  } else if (rs8(c, CAM.FADE_STOP) > lvl) {
    wr8(c, CAM.FADE_STEP, 0);
    wr8(c, CAM.FADE_LEVEL, 0);
  } else if (rs8(c, CAM.FADE_STEP) !== 0) {
    return;
  }
  wr8(c, CAM.MAP_DELETE, rd8(c, CAM.FADE_ON) !== 0 ? 1 : 0);
  mapSetCameraEffOff(w);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState17(w, c, _state) {
  let fin = false;
  if (skip(w)) { wr8(c, CAM.COUNT, 0); fin = true; } else {
    const r3 = rd8(c, CAM.COUNT);
    if (r3 === 0) fin = true; else wr8(c, CAM.COUNT, r3 - 1);
  }
  if (fin) {
    wr16(c, CAM.FL_RADIUS, rs8(c, CAM.FL_STEP) < 0 ? 0x28 : 0x3c);
    mapSetCameraEffOff(w);
  }
  const r1 = rs8(c, CAM.FL_STEP);
  let r = u16v(r1 + rd16(c, CAM.FL_RADIUS));
  wr16(c, CAM.FL_RADIUS, r);
  if (r1 < 0) {
    if (s16v(r) < 0x28) r = 0x28;
    wr16(c, CAM.FL_RADIUS, r);
  } else {
    if (s16v(r) >= 0x3c) r = 0x3c;
    wr16(c, CAM.FL_RADIUS, r);
  }
  return;
}

/** @param {any} w @param {any} c @param {any} state */
function procCameraState18(w, c, state) {
  if (applyToneRampStepEnd(w, c, state)) return;
  toneStepUp(w);
  return;
}

/** @param {any} w @param {any} c @param {any} state */
function procCameraState19(w, c, state) {
  if (applyToneRampStepEnd(w, c, state)) return;
  const r3 = rd8(c, CAM.TONE_STEP);
  const r2 = (r3 + rd8(c, CAM.TONE_ALPHA)) & 0xff;
  wr8(c, CAM.TONE_ALPHA, r2);
  if (r3 & 0x80) {
    const t = rd8(c, CAM.TONE_TARGET);
    if (s8v(r2) >= s8v(t)) return;
    wr8(c, CAM.TONE_ALPHA, t);
    return;
  }
  toneClampUp(w, r3, r2);
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState20(w, c, _state) {
  if (skip(w)) wr8(c, CAM.COUNT, 0);
  const r2 = rd8(c, CAM.PROGRESS);
  const v = (w.env.shakePattern[r2] ?? 0) & 0xff;
  if (rs8(c, CAM.SHAKE_AXIS) !== 0) wr8(c, CAM.SHAKE_X, v);
  else wr8(c, CAM.SHAKE_Y, v);
  const n = (r2 + 1) & 0xff;
  wr8(c, CAM.PROGRESS, n);
  if (n > 0xb) wr8(c, CAM.PROGRESS, 0);
  const r3 = rd8(c, CAM.COUNT);
  wr8(c, CAM.COUNT, r3 - 1);
  if (r3 !== 0) return;
  wr8(c, CAM.SHAKE_Y, 0);
  wr8(c, CAM.SHAKE_X, 0);
  mapSetCameraEffOff(w);
  void n;
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState21(w, c, _state) {
  let fin = false;
  if (skip(w)) { wr8(c, CAM.COUNT, 0); fin = true; } else {
    const r3 = rd8(c, CAM.COUNT);
    if (r3 === 0) fin = true; else {
      const r2 = rd8(c, CAM.PROGRESS);
      wr8(c, CAM.COUNT, r3 - 1);
      wr8(c, CAM.PROGRESS, r2 + 1);
      return;
    }
  }
  if (fin) {
    w.env.freePinLight();
    mapSetCameraEffOff(w);
  }
  return;
}

/** @param {any} w @param {any} c @param {any} _state */
function procCameraState22(w, c, _state) {
  stepScrollCameraCase(w, c);
  return;
}

const MAP_PROC_CAMERA_HANDLERS = Object.freeze({
  1: procCameraState1,
  2: procCameraState2,
  3: procCameraState3,
  5: procCameraState3,
  6: procCameraState3,
  7: procCameraState3,
  8: procCameraState3,
  4: procCameraState4,
  9: procCameraState9,
  10: procCameraState9,
  13: procCameraState9,
  11: procCameraState11,
  12: procCameraState12,
  14: procCameraState14,
  15: procCameraState15,
  16: procCameraState16,
  17: procCameraState17,
  18: procCameraState18,
  19: procCameraState19,
  20: procCameraState20,
  21: procCameraState21,
  22: procCameraState22,
});
/* Map_procCamera @0x766f0 dispatcher: per-state handlers in MAP_PROC_CAMERA_HANDLERS. */
/** @param {any} w */
export function mapProcCamera(w) {
  const state = w.cameraState;
  if (state === 0) return;
  const idx = (state - 1) >>> 0;
  if (idx > 0x15) return;
  const handler = (/** @type {any} */ (MAP_PROC_CAMERA_HANDLERS))[state];
  if (handler) handler(w, w.cam, state);
}

/** @param {any} w */
function scrollStep(w) { // @0x76d7c
  mapMoveCameraX(w, rs8(w.cam, CAM.SCROLL_DIR) === 2 ? -1 : 1);
}

/** @param {any} w @param {any} step @param {any} value */
function toneClampUp(w, step, value) { // @0x768d8
  if (step === 0) return;
  const t = rd8(w.cam, CAM.TONE_TARGET);
  if (s8v(value) <= s8v(t)) return;
  wr8(w.cam, CAM.TONE_ALPHA, t);
}

/** @param {any} w */
function toneStepUp(w) { // @0x76b84
  const c = w.cam;
  const r3 = rd8(c, CAM.TONE_STEP);
  const r2 = (r3 + rd8(c, CAM.TONE_ALPHA)) & 0xff;
  wr8(c, CAM.TONE_ALPHA, r2);
  if ((r3 & 0x80) === 0) { toneClampUp(w, r3, r2); return; }
  if ((r2 & 0x80) === 0) return;
  wr8(c, CAM.TONE_ALPHA, 0);
}

/* ============================================================= Cursor */

/** @param {any} w */
const curType = (w) => rd8(w.cur, CUR.TYPE);
/** @param {any} w */
const curMot = (w) => rd8(w.cur, CUR.MOT);
/** @param {any} type */
const bankOf = (type) => (type === 2 ? 1 : type);

/* Cursor_setStandbyMot @0x34df4. */
/** @param {any} w */
export function cursorSetStandbyMot(w) {
  wr8(w.cur, CUR.DIR, 0);
  wr8(w.cur, CUR.MOT, 0);
}

/* Cursor_setCursorMot @0x34e20(type, mot, dir) — type 0x64 keeps the type. */
/** @param {any} w @param {any} type @param {any} mot @param {any} dir */
export function cursorSetCursorMot(w, type, mot, dir) {
  let t = type & 0xff;
  if (t === 0x64) t = curType(w);
  else wr8(w.cur, CUR.TYPE, t);
  wr8(w.cur, CUR.DIR, dir);
  const bank = bankOf(t);
  if (bank === 0 || bank === 1) w.sprFrame[bank] = 0;
  wr8(w.cur, CUR.MOT, mot);
}

/* Cursor_changeFootCursor @0x34e94. */
/** @param {any} w */
export function cursorChangeFootCursor(w) {
  const k = w.cur;
  if (rd8(k, CUR.SAVED_TYPE) !== 0x64) return;
  const type = curType(w);
  if (type === 2) return;
  const mot = curMot(w);
  wr8(k, CUR.SAVED_TYPE, type);
  if (((mot - 2) >>> 0) <= 1) wr8(k, CUR.SAVED_MOT, mot);
  cursorSetCursorMot(w, 2, 0, 0);
  w.playMotCnt = 0;
  if (w.isFastMotionSet !== 0) w.isFastMotionSet = 0;
}

/* Cursor_changeCursor @0x34f24(dir). */
/** @param {any} w @param {any} dir */
export function cursorChangeCursor(w, dir) {
  const k = w.cur;
  if (rd8(k, CUR.SHOW) === 0) return;
  const type = curType(w);
  if (type === 2) return;
  const item = rs16(k, CUR.ITEM);
  const n = item === -1 ? 1 : 2;
  let t;
  if (dir !== 0) t = (type + 1) % n;
  else t = (type - 1 + n) % n;
  wr8(k, CUR.TYPE, t);
  if (item === -1) return;
  cursorSetCursorMot(w, rd8(k, CUR.TYPE), 0, 0);
}

/* Cursor_isCursorMoving @0x34fb8. */
/** @param {any} w */
export function cursorIsCursorMoving(w) { return rd8(w.cur, CUR.MOVING) === 1 ? 1 : 0; }
/* Cursor_setShow @0x34fe8. */
/** @param {any} w @param {any} v */
export function cursorSetShow(w, v) { wr8(w.cur, CUR.SHOW, v); }
/* Cursor_defTypeBefCursor @0x3500c. */
/** @param {any} w */
export function cursorDefTypeBefCursor(w) { wr8(w.cur, CUR.SAVED_MOT, 0x64); wr8(w.cur, CUR.SAVED_TYPE, 0x64); }
/* Cursor_defMotBefCursor @0x35038. */
/** @param {any} w */
export function cursorDefMotBefCursor(w) { wr8(w.cur, CUR.SAVED_MOT, 0); }
/* Cursor_getCurCanMoveEdge @0x3514c. */
/** @param {any} w */
export function cursorGetCurCanMoveEdge(w) { return rd8(w.cur, CUR.EDGE) !== 0x64 ? 1 : 0; }

/* Cursor_setBeforeCursor @0x35178. */
/** @param {any} w */
export function cursorSetBeforeCursor(w) {
  if (cursorGetCurCanMoveEdge(w)) return;
  const k = w.cur;
  if (curType(w) === 1) {
    wr8(k, CUR.SAVED_MOT, 0x64);
    wr8(k, CUR.SAVED_TYPE, 0x64);
    return;
  }
  const saved = rd8(k, CUR.SAVED_TYPE);
  if (saved > 1) return;
  const smot = rd8(k, CUR.SAVED_MOT);
  if (((smot - 2) >>> 0) <= 1) cursorSetCursorMot(w, saved, smot, rd8(k, CUR.LAST_DIR));
  else cursorSetCursorMot(w, saved, 0, 0);
  wr8(k, CUR.SAVED_MOT, 0x64);
  wr8(k, CUR.SAVED_TYPE, 0x64);
}

/* Cursor_checkCollision @0x3507c(ax, ay, aw, ah, bx, by, bw, bh). */
/** @param {any} ax @param {any} ay @param {any} aw @param {any} ah @param {any} bx @param {any} by @param {any} bw @param {any} bh */
export function cursorCheckCollision(ax, ay, aw, ah, bx, by, bw, bh) {
  if (bw === 0 || bh === 0) return 0;
  if (bh + by < ay) return 0;
  if (by > ah + ay) return 0;
  if (bw + bx < ax) return 0;
  return aw + ax >= bx ? 1 : 0;
}

/* Cursor_checkCursorInsideMap @0x35388. */
/** @param {any} w */
export function cursorCheckCursorInsideMap(w) {
  const c = w.cam;
  const k = w.cur;
  const camX = rs16(c, CAM.CAM_X);
  const camY = rs16(c, CAM.CAM_Y);
  const lx = u16v(camX) !== 0 ? rs16(k, CUR.MIN_X) : 0;
  const hx = rs16(c, CAM.MAX_CAM_X) === camX ? rs16(c, CAM.SHOW_W) : rs16(k, CUR.MAX_X);
  const ly = u16v(camY) !== 0 ? rs16(k, CUR.MIN_Y) : 0;
  const hy = rs16(c, CAM.MAX_CAM_Y) === camY ? rs16(c, CAM.SHOW_H) : rs16(k, CUR.MAX_Y);
  const x = rs16(k, CUR.X);
  if (!(x <= hx + camX && x >= lx + camX)) return 0;
  const y = rs16(k, CUR.Y);
  return (y <= hy + camY && y >= ly + camY) ? 1 : 0;
}

/* Cursor_checkObject @0x354c8 over `env.objects()` = { doors, nors, zones }:
 *  door  { col:[x,y,w,h], exist (+0x1a), img (s16 +4), state (+0xa), event (+0x14) }
 *  nor   { col, show (+0xa), event (u16 +0x14) }
 *  zone  { col, show (+0xa), event (u16 +0x14) }
 *  `col` is Objects_getEvtObjCol(0..3, kind, i). A null list skips the scan
 *  (no map objects loaded). */
/** @param {any} w */
export function cursorCheckObject(w) {
  const k = w.cur;
  const ax = s16v(rd16(k, CUR.X) - 8);
  const ay = s16v(rd16(k, CUR.Y) - 7);
  const aw = 0x12;
  const ah = 0x10;
  if (rd8(k, CUR.EDGE) !== 0x64) { w.bCursorCheckPoint = 0; return; }
  const lists = w.env.objects() ?? { doors: [], nors: [], zones: [] };
  const doors = lists.doors ?? [];
  for (let i = 0; i < doors.length; i += 1) {
    const d = doors[i];
    const col = d.col.map(s16v);
    if ((d.exist & 0xff) !== 0 && (s16v(d.img) === -1 || (d.state & 0xff) !== 0)
      && cursorCheckCollision(ax, ay, aw, ah, col[0], col[1], col[2], col[3])) {
      if (s16v(d.img) === -1 && (d.state & 0xff) !== 0) cursorChangeFootCursor(w);
      wr16(k, CUR.EVENT, d.event & 0xff);
      w.bCursorCheckPoint = 1;
      return;
    }
    wr16(k, CUR.EVENT, ROP3_EVENT_NONE);
    cursorSetBeforeCursor(w);
  }
  for (const o of lists.nors ?? []) {
    const col = o.col.map(s16v);
    if ((o.show & 0xff) === 0) continue;
    if (!cursorCheckCollision(ax, ay, aw, ah, col[0], col[1], col[2], col[3])) continue;
    w.bCursorCheckPoint = 1;
    const ev = o.event & 0xffff;
    wr16(k, CUR.EVENT, ev);
    if (ev === 0xfc19) w.bCursorCheckPoint = 0;
    return;
  }
  for (const z of lists.zones ?? []) {
    const col = z.col.map(s16v);
    if ((z.show & 0xff) === 0) continue;
    if (!cursorCheckCollision(ax, ay, aw, ah, col[0], col[1], col[2], col[3])) continue;
    wr16(k, CUR.EVENT, z.event & 0xffff);
    w.bCursorCheckPoint = 1;
    return;
  }
  w.bCursorCheckPoint = 0;
  wr16(k, CUR.EVENT, ROP3_EVENT_NONE);
}

/* Cursor_setItemCursor @0x35a68(id, slot). */
/** @param {any} w @param {any} id @param {any} slot */
export function cursorSetItemCursor(w, id, slot) {
  const k = w.cur;
  wr16(k, CUR.ITEM, id);
  if (s8v(w.env.itemCount()) > 0 && s16v(id) !== -1) {
    wr16(k, CUR.SLOT, slot);
    wr8(k, CUR.TYPE, 1);
    return;
  }
  const t = curType(w);
  if (t === 1) wr8(k, CUR.TYPE, 0);
  else if (t === 2 && rd8(k, CUR.SAVED_TYPE) === 1) wr8(k, CUR.SAVED_TYPE, 0);
}

/* Cursor_pressOkKey @0x35afc. */
/** @param {any} w */
export function cursorPressOkKey(w) {
  const k = w.cur;
  if (rd8(k, CUR.ARMED) !== 0) return;
  cursorCheckObject(w);
  cursorSetCursorMot(w, 0x64, 1, 0);
  const type = curType(w);
  wr8(k, CUR.ARMED, 1);
  if (type !== 0) return;
  const c = w.cam;
  const x = s16v(rd16(k, CUR.X) + rs8(c, CAM.SHAKE_X) + rd16(c, CAM.SHOW_X) - rd16(c, CAM.CAM_X));
  const y = s16v(rd16(k, CUR.Y) + rs8(c, CAM.SHAKE_Y) + rd16(c, CAM.SHOW_Y) - rd16(c, CAM.CAM_Y));
  // ORIGINAL-BUG P3-S08-10: 기타효과 OFF does not gate ordinary cursor particles; Cursor_pressOkKey generates them unconditionally
  const allow = typeof w.env.miscFxEnabled === 'function' ? w.env.miscFxEnabled() : true;
  if (!allow && applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'cursorPressOkKey:miscFxGate', { x, y })) return;
  w.env.particle(x, y);
}

/* Cursor_checkMapEdge @0x35c04. */
/** @param {any} w */
export function cursorCheckMapEdge(w) {
  const k = w.cur;
  /** @param {any} d */
  const can = (d) => !!w.env.canMoveMap(d);
  const x = () => rs16(k, CUR.X);
  const y = () => rs16(k, CUR.Y);
  let dir = -1;
  if (can(2)) {
    if (x() <= 0xf) dir = 2;
    else if (can(3) && !(x() < s16v(w.mapW) - 0xf)) dir = 3;
  } else if (can(3) && !(x() < s16v(w.mapW) - 0xf)) dir = 3;
  if (dir < 0) {
    if (can(0) && y() <= 0xf) dir = 0;
    else if (can(1) && !(y() < s16v(w.mapH) - 0xf)) dir = 1;
  }
  if (dir >= 0) {
    wr8(k, CUR.EDGE, dir);
    cursorChangeFootCursor(w);
    return;
  }
  wr8(k, CUR.EDGE, 0x64);
  cursorSetBeforeCursor(w);
}

/* Cursor_changeMapCursorDir @0x35d30. */
/** @param {any} w */
export function cursorChangeMapCursorDir(w) {
  const d = rd8(w.cur, CUR.EDGE);
  if (d === 0x64) return;
  w.env.moveEdge(d);
}

/* Cursor_doingOkKey @0x35d5c. */
/** @param {any} w */
export function cursorDoingOkKey(w) {
  const k = w.cur;
  if (cursorGetCurCanMoveEdge(w)) {
    w.env.timerPause();
    cursorChangeMapCursorDir(w);
    cursorSetCursorMot(w, 0x64, 0, 0);
    wr8(k, CUR.ARMED, 0);
    return;
  }
  if (rs16(k, CUR.EVENT) !== ROP3_EVENT_NONE) {
    w.env.timerPause();
    w.env.okKey(rd8(k, CUR.EVENT));
  }
  cursorSetCursorMot(w, 0x64, 0, 0);
  wr8(k, CUR.ARMED, 0);
}

/* SP_drawSprite @0x8af58 frame clamp: a frame past SP_getMaxFrame (or
 *  negative) draws (and returns) 0. */
/** @param {any} w @param {any} bank @param {any} action @param {any} dir @param {any} frame */
function spriteFrame(w, bank, action, dir, frame) {
  const max = s8v(w.env.cursorMaxFrame(bank, action, dir));
  return (frame > max || frame < 0) ? 0 : frame;
}

/*
 * Cursor_drawCursor @0x35e10 — the per-frame cursor paint AND its motion
 * state (the OK-press dispatch fires here, when the press animation has drawn
 * its last frame). `draw(op)` receives each paint the guest makes:
 *   { kind:'sprite', bank, action, dir, frame, x, y }   SP_drawSprite
 *   { kind:'gbm', bank:'item', child, x, y, ... }        Item_drawCursorItem / Item_drawBullet
 */
/** @param {any} w @param {any} draw */
export function cursorDrawCursor(w, draw = noop) {
  const k = w.cur;
  if (rd8(k, CUR.SHOW) === 0) return;
  const c = w.cam;
  const x = s16v(rd16(k, CUR.X) + rs8(c, CAM.SHAKE_X) + s16v(rd16(c, CAM.SHOW_X)) - s16v(rd16(c, CAM.CAM_X)));
  const y = s16v(rd16(k, CUR.Y) + rs8(c, CAM.SHAKE_Y) + s16v(rd16(c, CAM.SHOW_Y)) - s16v(rd16(c, CAM.CAM_Y)));
  const type = rs8(k, CUR.TYPE);
  const mot = curMot(w);
  const dir = rs8(k, CUR.DIR);
  if (type === 1) {
    const alert = w.isCursorAllert !== 0 && w.bCursorCheckPoint !== 0;
    if (alert) {
      const f = spriteFrame(w, 0, 8, 0, s8v(w.sprFrame[0]));
      draw({ kind: 'sprite', bank: 0, action: 8, dir: 0, frame: f, x, y });
      w.sprFrame[0] = f & 0xff;
    }
    itemDrawCursorItem(w, draw, x, y, rs16(k, CUR.ITEM), 0x64); // @0x36034 mov r3,#0x64
    if (w.isCursorAllert !== 0 && w.bCursorCheckPoint !== 0) {
      const f = spriteFrame(w, 0, 9, 0, s8v(w.sprFrame[0]));
      draw({ kind: 'sprite', bank: 0, action: 9, dir: 0, frame: f, x, y });
      w.sprFrame[0] = (w.sprFrame[0] + 1) & 0xff;
    }
    if (curMot(w) === 1) cursorDoingOkKey(w);
    return;
  }
  let sl = type;
  if (type === 2) sl = s8v(type - 1);
  let action = mot;
  if (sl === 0 && w.isCursorAllert !== 0 && w.bCursorCheckPoint !== 0) action = (mot + 4) & 0xff;
  const bank = sl;
  const f = spriteFrame(w, bank, s8v(action), dir, s8v(w.sprFrame[bank]));
  draw({ kind: 'sprite', bank, action: s8v(action), dir, frame: f, x, y });
  w.sprFrame[bank] = f & 0xff;
  const m = curMot(w);
  if (m === 1) {
    if (s8v(w.sprFrame[bank]) >= s8v(w.env.cursorMaxFrame(bank, 1, rs8(k, CUR.DIR)))) cursorDoingOkKey(w);
  } else if (m === 3) {
    if (s8v(w.sprFrame[bank]) >= s8v(w.env.cursorMaxFrame(bank, 3, rs8(k, CUR.DIR)))) cursorSetCursorMot(w, 0x64, 0, 0);
  }
  if (curType(w) === 2 || (action & 0xff) === 2) {
    w.playMotCnt = (w.playMotCnt + 1) & 0xff;
    if (w.playMotCnt & 1) return;
  }
  w.sprFrame[bank] = (w.sprFrame[bank] + 1) & 0xff;
}

/* Item_drawCursorItem @0x699ec(x, y, item, pct): nothing for item < 0; the
 *  four bullet items 0x36/0x3b/0x3c/0x3d draw _cItemImage child 0xab (blend
 *  3) and child 0x47 (blend 4) at the cursor, then Item_drawBullet; every
 *  other item draws its own child at DM_change255Alpha(pct). All are
 *  GM_DrawEffect, flip 0x10, angle 0, scale 100/100, mode 5, anchor 0x12. */
/** @param {any} w @param {any} draw @param {any} x @param {any} y @param {any} item @param {any} pct */
export function itemDrawCursorItem(w, draw, x, y, item, pct) {
  if (item < 0) return;
  /** @param {any} child @param {any} blend @param {any} alpha */
  const gbm = (child, blend, alpha) => draw({
    kind: 'gbm', bank: 'item', child, x, y, flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend, alpha, mode: 5, anchor: 0x12,
  });
  if (item === 0x36 || item === 0x3b || item === 0x3c || item === 0x3d) {
    gbm(0xab, 3, 0xff);
    gbm(0x47, 4, 0xff);
    itemDrawBullet(w, draw, item);
    return;
  }
  gbm(item, 0, w.env.change255Alpha ? w.env.change255Alpha(pct) : pct);
}

/* Item_drawBullet @0x69860(item): the remaining-ammo pips — 4/3/2/1 for
 *  0x36/0x3b/0x3c/0x3d (jump table @0x69884) — _cGUIImage child 4 (GOT
 *  0x5a4 -> 0xbcba8 @0x698b8; Gbm_getGbm @0x69928) at showX+3+9i, showY+3
 *  (anchor 9), the last at 100 % and the others at 60 %. */
/** @param {any} w @param {any} draw @param {any} item */
export function itemDrawBullet(w, draw, item) {
  const n = (/** @type {any} */ ({ 0x36: 4, 0x3b: 3, 0x3c: 2, 0x3d: 1 }))[item] ?? 0;
  const c = w.cam;
  let x = u16v(rs16(c, CAM.SHOW_X) + 3);
  for (let i = 0; i < n; i += 1) {
    const pct = i === n - 1 ? 0x64 : 0x3c;
    draw({
      kind: 'gbm', bank: 'gui', child: 4, x: s16v(x), y: rs16(c, CAM.SHOW_Y) + 3, flip: 0x10, angle: 0, scaleX: 100, scaleY: 100,
      blend: 0, alpha: w.env.change255Alpha ? w.env.change255Alpha(pct) : pct, mode: 5, anchor: 9,
    });
    x = u16v(x + 9);
  }
}

/* Cursor_changeItem @0x36174. */
/** @param {any} w @param {any} id */
export function cursorChangeItem(w, id) {
  if (id === -1) return;
  w.env.changeUseItem(id);
  wr8(w.cur, CUR.TYPE, 1);
}

/* Cursor_changeHandCursor @0x361ac. */
/** @param {any} w */
export function cursorChangeHandCursor(w) {
  w.env.initUseChar();
  wr16(w.cur, CUR.ITEM, -1);
  cursorSetCursorMot(w, 0, 0, 0);
}

/* Cursor_moveCenter @0x361ec(force). */
/** @param {any} w @param {any} force */
export function cursorMoveCenter(w, force) {
  if (force !== 0 && cursorCheckCursorInsideMap(w)) return;
  const c = w.cam;
  const camX = rd16(c, CAM.CAM_X);
  const camY = rd16(c, CAM.CAM_Y);
  if (applyRoP3Patch(w.policy ?? null, 'ROP3-B26', 'cursorMoveCenter:omitDpy', { camX, camY })) {
    wr16(w.cur, CUR.X, camX + (rs16(c, CAM.SHOW_W) >> 1));
    wr16(w.cur, CUR.Y, camY + (rs16(c, CAM.SHOW_H) >> 1));
  } else {
    wr16(w.cur, CUR.X, rd16(c, CAM.DPX) + camX + (rs16(c, CAM.SHOW_W) >> 1));
    wr16(w.cur, CUR.Y, rd16(c, CAM.DPY) + camY + (rs16(c, CAM.SHOW_H) >> 1));
  }
  // ORIGINAL-BUG P3-S05-R2-04: Cursor_moveCenter @0x361ec omits checkMapEdge, retaining stale room edge at interior position
  if (isRoP3PatchEnabled('ROP3-B21', w.policy)) {
    fireRoP3Patch('ROP3-B21', 'cursorMoveCenter', { x: rd16(w.cur, CUR.X), y: rd16(w.cur, CUR.Y) }, w.policy);
    cursorCheckMapEdge(w);
  }
  cursorCheckObject(w);
}

/** @param {any} w */
function moveTail(w) {
  cursorCheckMapEdge(w);
  cursorCheckObject(w);
}

/* Cursor_moveY @0x36288(dy). */
/** @param {any} w @param {any} dy */
export function cursorMoveY(w, dy) {
  const k = w.cur;
  const c = w.cam;
  const clamp = () => {
    const y = rd16(k, CUR.Y);
    if (s16v(w.mapH) - 8 > dy + s16v(y)) wr16(k, CUR.Y, dy + y);
    else wr16(k, CUR.Y, s16v(w.mapH) - 9);
  };
  if (dy >= 0) {
    if (rd8(c, CAM.SCROLL_Y) === 0) { clamp(); moveTail(w); return; }
    const rel = rs16(k, CUR.Y) + dy - rs16(c, CAM.CAM_Y);
    if (rel <= rs16(k, CUR.MAX_Y)) {
      wr16(k, CUR.Y, rd16(k, CUR.Y) + dy);
      moveTail(w);
      return;
    }
    if (rd16(c, CAM.CAM_Y) !== rd16(c, CAM.MAX_CAM_Y)) {
      const mt = w.cameraMoveType;
      if (mt === 1) mapSetSmoothCameraPixel(w, 0, lcdHalfH(w));
      else if (mt === 2) { mapSetDirectCameraPixel(w, 0, lcdHalfH(w)); moveTail(w); return; }
      else if (mt === 0) mapMoveCameraY(w, dy);
      else { moveTail(w); return; }
    }
    clamp();
    moveTail(w);
    return;
  }
  const rel = rs16(k, CUR.Y) + dy - rs16(c, CAM.CAM_Y);
  if (rel < rs16(k, CUR.MIN_Y) && rs16(c, CAM.CAM_Y) !== 0) {
    const mt = w.cameraMoveType;
    if (mt === 1) mapSetSmoothCameraPixel(w, 0, s16v(-u16v(lcdHalfH(w))));
    else if (mt === 2) { mapSetDirectCameraPixel(w, 0, s16v(-u16v(lcdHalfH(w)))); moveTail(w); return; }
    else if (mt === 0) mapMoveCameraY(w, dy);
    else { moveTail(w); return; }
  }
  let ny = dy + rs16(k, CUR.Y);
  if (ny < 7) ny = 7;
  wr16(k, CUR.Y, ny);
  moveTail(w);
}

/* Cursor_moveX @0x365d4(dx). */
/** @param {any} w @param {any} dx */
export function cursorMoveX(w, dx) {
  const k = w.cur;
  const c = w.cam;
  const clamp = () => {
    const x = rd16(k, CUR.X);
    if (s16v(w.mapW) - 9 > dx + s16v(x)) wr16(k, CUR.X, dx + x);
    else wr16(k, CUR.X, s16v(w.mapW) - 0xa);
  };
  if (dx >= 0) {
    if (rd8(c, CAM.SCROLL_X) === 0) { clamp(); moveTail(w); return; }
    const rel = rs16(k, CUR.X) + dx - rs16(c, CAM.CAM_X);
    if (rel <= rs16(k, CUR.MAX_X)) {
      wr16(k, CUR.X, rd16(k, CUR.X) + dx);
      moveTail(w);
      return;
    }
    if (rd16(c, CAM.CAM_X) !== rd16(c, CAM.MAX_CAM_X)) {
      const mt = w.cameraMoveType;
      if (mt === 1) mapSetSmoothCameraPixel(w, lcdHalfW(w), 0);
      else if (mt === 2) { mapSetDirectCameraPixel(w, lcdHalfW(w), 0); moveTail(w); return; }
      else if (mt === 0) mapMoveCameraX(w, dx);
      else { moveTail(w); return; }
    }
    clamp();
    moveTail(w);
    return;
  }
  const rel = rs16(k, CUR.X) + dx - rs16(c, CAM.CAM_X);
  if (rel < rs16(k, CUR.MIN_X) && rs16(c, CAM.CAM_X) !== 0) {
    const mt = w.cameraMoveType;
    if (mt === 1) mapSetSmoothCameraPixel(w, s16v(-u16v(lcdHalfW(w))), 0);
    else if (mt === 2) { mapSetDirectCameraPixel(w, s16v(-u16v(lcdHalfW(w))), 0); moveTail(w); return; }
    else if (mt === 0) mapMoveCameraX(w, dx);
    else { moveTail(w); return; }
  }
  let nx = dx + rs16(k, CUR.X);
  if (nx < 8) nx = 8;
  wr16(k, CUR.X, nx);
  moveTail(w);
}

/* Cursor_moveDirectY @0x364f0 / Cursor_moveDirectX @0x3711c. */
/** @param {any} w @param {any} y */
export function cursorMoveDirectY(w, y) { cursorMoveY(w, s16v(y - rd16(w.cur, CUR.Y))); }
/** @param {any} w @param {any} x */
export function cursorMoveDirectX(w, x) { cursorMoveX(w, s16v(x - rd16(w.cur, CUR.X))); }

/** @param {any} w */
function touchArmGate(w) {
  const k = w.cur;
  if (rd8(k, CUR.ARMED) !== 0) {
    if (curMot(w) === 1) return false;
    wr8(k, CUR.ARMED, 0);
  }
  return true;
}

/* Cursor_forTouchMoveY @0x36520(ty) → 1 when the point is inside the show box. */
/** @param {any} w @param {any} ty */
export function cursorForTouchMoveY(w, ty) {
  if (!touchArmGate(w)) return 0;
  const c = w.cam;
  const sy = rs16(c, CAM.SHOW_Y);
  if (ty < sy) return 0;
  if (ty > sy + rs16(c, CAM.SHOW_H)) return 0;
  cursorMoveDirectY(w, s16v(ty + rd16(c, CAM.CAM_Y) - rd16(c, CAM.SHOW_Y)));
  return 1;
}

/* Cursor_forTouchMoveX @0x3714c(tx). */
/** @param {any} w @param {any} tx */
export function cursorForTouchMoveX(w, tx) {
  if (!touchArmGate(w)) return 0;
  const c = w.cam;
  const sx = rs16(c, CAM.SHOW_X);
  if (tx < sx) return 0;
  if (tx > sx + rs16(c, CAM.SHOW_W)) return 0;
  cursorMoveDirectX(w, s16v(tx + rd16(c, CAM.CAM_X) - rd16(c, CAM.SHOW_X)));
  return 1;
}

/* Cursor_procCursor @0x3683c. */
/** @param {any} w */
export function cursorProcCursor(w) {
  const k = w.cur;
  if (rd8(k, CUR.MOVING) !== 1) return;
  const dy = u16v(rd16(k, CUR.TY) - rd16(k, CUR.Y));
  const dx = u16v(rd16(k, CUR.TX) - rd16(k, CUR.X));
  if (skip(w)) {
    cursorMoveX(w, s16v(dx));
    cursorMoveY(w, s16v(dy));
    wr8(k, CUR.MOVING, 0);
    wr8(w.cam, CAM.EFF_ON, 0);
    return;
  }
  let r2 = 1;
  if (dx !== 0) {
    const sx = s16v(dx);
    const step = rs8(k, CUR.MSTEP);
    if (Math.abs(sx) < step) cursorMoveX(w, sx);
    else cursorMoveX(w, sx > 0 ? step : -step);
    r2 = 0;
  }
  if (dy !== 0) {
    const sy = s16v(dy);
    const step = rs8(k, CUR.MSTEP);
    if (Math.abs(sy) < step) cursorMoveY(w, sy);
    else cursorMoveY(w, sy > 0 ? step : -step);
    return;
  }
  if ((r2 & 1) === 0) return;
  wr8(k, CUR.MOVING, 0);
  wr8(w.cam, CAM.EFF_ON, 0);
}

/* Cursor_setNextMove @0x369cc(mode, x, y, speed). */
/** @param {any} w @param {any} mode @param {any} x @param {any} y @param {any} speed */
export function cursorSetNextMove(w, mode, x, y, speed) {
  const k = w.cur;
  wr8(k, CUR.MOVING, mode);
  if (mode === 1) {
    let r1 = x;
    let r8;
    if (x === ROP3_EVENT_NONE) r8 = x;
    else if (x <= 7) { r8 = 8; r1 = 8; } else if (s16v(w.mapW) - 9 > x) r8 = x;
    else { r1 = s16v(w.mapW) - 0xa; r8 = r1; }
    let r2 = y;
    if (y !== ROP3_EVENT_NONE) {
      if (y <= 6) r2 = 7;
      else if (!(s16v(w.mapH) - 8 > y)) r2 = s16v(w.mapH) - 9;
    }
    wr16(k, CUR.TX, r1);
    wr16(k, CUR.TY, r2);
    wr8(k, CUR.MSTEP, speed);
    const sp = s16v(speed);
    let sl = u16v(Math.abs(r8 - rs16(k, CUR.X)));
    let r8b = u16v(Math.abs(rs16(k, CUR.TY) - rs16(k, CUR.Y)));
    if (s16v(sl) > sp) sl = u16v(idiv(Math.abs(rs16(k, CUR.TX) - rs16(k, CUR.X)), speed));
    if (s16v(r8b) > sp) r8b = u16v(idiv(Math.abs(rs16(k, CUR.TY) - rs16(k, CUR.Y)), speed));
    const a = s16v(r8b);
    const b = s16v(sl);
    wr8(k, CUR.MSTEP, a >= b ? a : b);
    mapSetEffOn(w, 1);
  }
  if (!skip(w)) return;
  cursorMoveX(w, s16v(rd16(k, CUR.TX) - rd16(k, CUR.X)));
  cursorMoveY(w, s16v(rd16(k, CUR.TY) - rd16(k, CUR.Y)));
  wr8(k, CUR.MOVING, 0);
  mapSetEffOn(w, 0);
}

/* Cursor_moveAndCheck @0x36c3c(dir 0 up / 1 down / 2 left / 3 right). */
/** @param {any} w @param {any} dir */
export function cursorMoveAndCheck(w, dir) {
  const k = w.cur;
  if (rd8(k, CUR.SHOW) === 0) return;
  if (rd8(k, CUR.ARMED) !== 0) {
    if (curMot(w) === 1) return;
    wr8(k, CUR.ARMED, 0);
  }
  if (dir < 0 || dir > 3) return;
  const vertical = dir === 0 || dir === 1;
  const sign = dir === 1 || dir === 3 ? 1 : -1;
  /** @param {any} d */
  const move = (d) => (vertical ? cursorMoveY(w, d) : cursorMoveX(w, d));
  const lastDirPatched = applyRoP3Patch(w.policy ?? null, 'ROP3-B26', 'cursorMoveAndCheck:lastDirOrder', { dir });
  if (lastDirPatched) wr8(k, CUR.LAST_DIR, dir);
  if (w.isDoubleClick !== 0) {
    move(sign * 0x28);
    cursorSetCursorMot(w, 0x64, 3, dir);
    w.isDoubleClick = 0;
  } else if (w.mouseCTime === 0) {
    move(sign * 5);
  } else {
    const t = w.env.now() - w.mouseCTime;
    if (t > 0x1f4) {
      if (w.isFastMotionSet === 0) {
        cursorSetCursorMot(w, 0x64, 2, dir);
        w.isFastMotionSet = 1;
      }
      move(sign * 9);
    } else if (w.mouseCTime !== 0) {
      const t2 = w.env.now() - w.mouseCTime;
      if (!(t2 > 0x1f4)) move(sign * 6);
    }
    if (w.mouseCTime === 0) move(sign * 5);
  }
  if (!lastDirPatched) wr8(k, CUR.LAST_DIR, dir);
}

/* Cursor_initValue @0x37200 (Cursor_loadRes callocs the block first). */
/** @param {any} w @param {any} bannerByte @param {any} cashSwitch0 */
export function cursorInitValue(w, bannerByte, cashSwitch0 = 0) {
  const k = w.cur;
  wr8(k, CUR.STEP0, 5);
  wr16(k, CUR.MIN_X, 0x28);
  wr8(k, CUR.STEP1, 9);
  wr16(k, CUR.MAX_X, rd16(w.cam, CAM.SHOW_W) - 0x28);
  wr16(k, CUR.MIN_Y, 0x14);
  wr16(k, CUR.MAX_Y, rd16(w.cam, CAM.SHOW_H) - 0x14);
  cursorMoveCenter(w, 0);
  cursorSetCursorMot(w, 0, 0, 0);
  wr8(k, CUR.MOVING, 0);
  wr16(k, CUR.EVENT, ROP3_EVENT_NONE);
  wr8(k, CUR.EDGE, 0x64);
  wr8(k, CUR.SAVED_MOT, 0x64);
  wr8(k, CUR.SAVED_TYPE, 0x64);
  wr8(k, CUR.ARMED, 0);
  wr8(k, CUR.SHOW, (bannerByte & 0x80) !== 0 ? 1 : 0);
  wr8(k, CUR.MSTEP, 5);
  wr16(k, CUR.ITEM, -1);
  w.isCursorAllert = (cashSwitch0 & 0xff) === 1 ? 1 : 0;
  w.bCursorCheckPoint = 0;
}

/* ---------------------------------------------------------- readers */

/** A plain-number view of both blocks for the painter / host / snapshot.  @param {any} w */
export function rop3WorldView(w) {
  const c = w.cam;
  const k = w.cur;
  return {
    cameraState: w.cameraState,
    dpX: rs16(c, CAM.DPX), dpY: rs16(c, CAM.DPY), dpW: rs16(c, CAM.DPW), dpH: rs16(c, CAM.DPH),
    showX: rs16(c, CAM.SHOW_X), showY: rs16(c, CAM.SHOW_Y), showW: rs16(c, CAM.SHOW_W), showH: rs16(c, CAM.SHOW_H),
    maxCamX: rs16(c, CAM.MAX_CAM_X), maxCamY: rs16(c, CAM.MAX_CAM_Y),
    camX: rs16(c, CAM.CAM_X), camY: rs16(c, CAM.CAM_Y),
    scrollX: rd8(c, CAM.SCROLL_X), scrollY: rd8(c, CAM.SCROLL_Y),
    mapW: w.mapW, mapH: w.mapH,
    shakeX: rs8(c, CAM.SHAKE_X), shakeY: rs8(c, CAM.SHAKE_Y),
    effOn: rd8(c, CAM.EFF_ON), covered: rd8(c, CAM.COVERED), mapDelete: rd8(c, CAM.MAP_DELETE),
    deleteColor: rd32(c, CAM.DELETE_COLOR), reverse: rd8(c, CAM.REVERSE), fire: rd8(c, CAM.FIRE),
    count: rd8(c, CAM.COUNT), progress: rd8(c, CAM.PROGRESS), step6f: rd8(c, CAM.STEP_6F),
    coverKind: rd8(c, CAM.COVER_KIND), flashMode: rs8(c, CAM.FLASH_MODE),
    fadeLevel: rd8(c, CAM.FADE_LEVEL), toneOn: rd8(c, CAM.TONE_ON), toneAlpha: rs8(c, CAM.TONE_ALPHA),
    toneColor: rd32(c, CAM.TONE_COLOR), toneTarget: rs8(c, CAM.TONE_TARGET), toneMode: rd8(c, CAM.TONE_MODE),
    zoomHold: rd8(c, CAM.ZOOM_HOLD), zoomX: rs16(c, CAM.ZOOM_X), zoomY: rs16(c, CAM.ZOOM_Y),
    radius: rs16(c, CAM.RADIUS), phase: rd8(c, CAM.PHASE), flashLight: rd8(c, CAM.FLASHLIGHT),
    flRadius: rs16(c, CAM.FL_RADIUS), circle: rd8(c, CAM.CIRCLE), cameraMoving: rd8(c, CAM.CAM_MOVING),
    scrollPhase: rs8(c, CAM.SCROLL_PHASE), scrollDir: rs8(c, CAM.SCROLL_DIR), scrollFrame: rs8(c, CAM.SCROLL_FRAME),
    cursor: {
      x: rs16(k, CUR.X), y: rs16(k, CUR.Y), tx: rs16(k, CUR.TX), ty: rs16(k, CUR.TY),
      type: rs8(k, CUR.TYPE), mot: rd8(k, CUR.MOT), dir: rs8(k, CUR.DIR),
      item: rs16(k, CUR.ITEM), slot: rs16(k, CUR.SLOT),
      eventId: rs16(k, CUR.EVENT), edgeDir: rd8(k, CUR.EDGE), moving: rd8(k, CUR.MOVING),
      visible: rd8(k, CUR.SHOW), armed: rd8(k, CUR.ARMED), step: rs8(k, CUR.MSTEP),
      limits: { minX: rs16(k, CUR.MIN_X), maxX: rs16(k, CUR.MAX_X), minY: rs16(k, CUR.MIN_Y), maxY: rs16(k, CUR.MAX_Y) },
      frames: [...w.sprFrame], checkPoint: w.bCursorCheckPoint, alert: w.isCursorAllert,
    },
  };
}

export const __bytes = { rd8, rs8, rd16, rs16, rd32, wr8, wr16, wr32 };

/* ------------------------------------------------- tickMovie map classes */

/* EventMgr_tickMovie @0x49d48 jump table, the map/cursor classes only:
 *  'eff'    @0x49fc4  Map_isEffOn -> Map_procCamera, BUSY (ops 0,1,3,4,5,7,
 *                     63,65,68,70,72,73,79,82,84,85,86);
 *  'move2'  @0x49fb8  op 2: Map_isCameraMoving -> Map_procMovingCamera and NOT
 *                     busy, else the 'eff' arm;
 *  'cursor' @0x4a0c0  ops 8/9: Cursor_isCursorMoving -> Cursor_procCursor, BUSY.
 *  Any other opcode is not a map class (null). */
/** @param {any} op */
export function rop3MapWaitClass(op) {
  if (op === 2) return 'move2';
  if (op === 8 || op === 9) return 'cursor';
  if ([0, 1, 3, 4, 5, 7, 63, 65, 68, 70, 72, 73, 79, 82, 84, 85, 86].includes(op)) return 'eff';
  return null;
}

/* One tickMovie (or, while skipping, EventMgr_movieSkip @0x49964) poll of a
 *  map class. Returns true while the script stays parked (BUSY). Under skip
 *  movieSkip runs the same callee once (the setters' and procCamera's own
 *  skip arms land the terminal) and always releases. */
/** @param {any} w @param {any} op @param {any} skipping */
export function rop3MapWaitPoll(w, op, skipping) {
  const cls = rop3MapWaitClass(op);
  if (cls === null) return false;
  if (cls === 'cursor') {
    if (skipping) { // movieSkip idx 8/9 @0x49b84: Map_isEffOn -> Cursor_procCursor
      if (mapIsEffOn(w)) cursorProcCursor(w);
      return false;
    }
    if (!cursorIsCursorMoving(w)) return false;
    cursorProcCursor(w);
    return true;
  }
  if (cls === 'move2' && mapIsCameraMoving(w)) {
    mapProcMovingCamera(w);
    return false;
  }
  if (!mapIsEffOn(w)) return false;
  mapProcCamera(w);
  return !skipping;
}

/* ============================================================ Map_drawMap */

/** @param {any} w @param {any} ops @param {any} opts */
function emitMapParticles(w, ops, opts) {
  if (!opts.particles) return;
  const miscOff = opts.parObjects === 0 || opts.miscFx === 0;
  const hasMiscHook = typeof w.env.miscFxEnabled === 'function';
  const envAllow = hasMiscHook ? w.env.miscFxEnabled() : true;
  const gated = miscOff && (!hasMiscHook || !envAllow);
  if (!gated || !applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapDrawMap:miscFxGate', { miscFx: opts.miscFx, parObjects: opts.parObjects })) {
    if (w.env.particleIdle) w.env.particleIdle(/** @param {any} op */ (op) => ops.push(op));
    else ops.push({ op: 'particles' });
  }
}

/*
 * Map_drawMap @0x751f4(drawCursor) — the per-frame map paint as an ORDERED op
 * list, plus the draw-side state it mutates (cover sprite frame +0x68, the
 * blind/cover-out progress +0x72, the scroll sprite frame +0xc8, the cursor
 * motion via Cursor_drawCursor, the pin-light release at +0x72 == 0x42).
 *
 * `lists` = { def: [{kind, idx, x, y}], top: [{idx, x, y}], par: n,
 *             col(kind, idx) -> [c0, c1, c2, c3] (Objects_getEvtObjCol) }
 * `opts`  = { fgiOption (_iOptionSel+3), particles (_pSetIDCursor != 0) }
 * Ops: { op:'fill', x,y,w,h,color } DM_FillRectRGB
 *      { op:'fillAlpha', x,y,w,h,pct,color } DM_FillRectAlphaRGB
 *      { op:'fillBlend', x,y,w,h,mode,color } DM_FillRectBlendingRGB
 *      { op:'fillBlendAlpha', x,y,w,h,mode,alphaPct,color } DM_FillRectBlendingAlphaRGB(.., DM_change255Alpha(pct))
 *      { op:'bgi' } { op:'mapImg' } { op:'fgi' } { op:'fire' } { op:'tape' } { op:'particles' }
 *      { op:'object', kind, idx, x, y, effect, alpha }   Objects_drawObject
 *      { op:'mask', x, y, shape, radius }                DM_MaskShape
 *      { op:'lcdShape', cx, cy, mode, a, b }             DM_ProcLcdShape
 *      { op:'sprite', slot, action, dir, frame, x, y }   SP_drawSprite (cover 0x28 / scroll 0x88)
 *      { op:'cursor', ...Cursor_drawCursor paint }
 *      { op:'pinLight', progress }                       state-21 GM_DrawEffect block (not expanded)
 *      { op:'parParticle', idx, definition, container, frame, x, y, alpha, effect }  env.parObject (Objects_drawParticle)
 */

/** @param {any} w @param {any} ops @param {any} lists @param {any} ctx */
function drawMapDefList(w, ops, lists, ctx) {
  const { c, ox, oy, vr, vb, col } = ctx;
  const rev = () => rd8(c, CAM.REVERSE) !== 0;
  // def list @0x75340 (kinds 2/3/4 cull on their collision box; any other
  // kind reuses the previous node's box — the registers simply persist)
  let fp = 0; let sl = 0; let rgt = 0; let bot = 0;
  for (const n of lists.def ?? []) {
    const kind = s8v(n.kind);
    if (kind === 2 || kind === 3 || kind === 4) {
      const k = col(kind, n.idx);
      fp = u16v(k[0] + n.x);
      sl = u16v(k[1] + n.y);
      rgt = u16v(k[2] + fp);
      bot = u16v(k[3] + sl);
    }
    let draw;
    if (rs16(c, CAM.CAM_X) <= s16v(fp)) draw = true;
    else if (vr > s16v(rgt) && rs16(c, CAM.CAM_Y) <= s16v(sl)) draw = true;
    else draw = !(vb <= s16v(bot));
    if (!draw) continue;
    ops.push({
      op: 'object', kind, idx: s16v(n.idx),
      x: s16v(ox + rs8(c, CAM.SHAKE_X) + n.x), y: s16v(oy + rs8(c, CAM.SHAKE_Y) + n.y),
      effect: rev() ? 0x11 : -1, alpha: 0xff,
    });
  }
}

/** @param {any} w @param {any} ops @param {any} lists @param {any} opts @param {any} ctx */
function drawMapTopList(w, ops, lists, opts, ctx) {
  const { c, ox, oy, vr, vb, col } = ctx;
  const rev = () => rd8(c, CAM.REVERSE) !== 0;
  // top list @0x75604 (kind-1 overlays, culled on their kind-1 box).
  // [rop3-parity-title-menu] Objects_drawObject @0x83b04 returns before the
  // _cTObj draw while _iOptionSel[3] (전경효과) == 0 — `opts.topObjects === 0`.
  for (const n of (opts.topObjects === 0 ? [] : lists.top ?? [])) {
    const k = col(1, n.idx);
    const left = u16v(k[0] + n.x);
    const right = s16v(left + u16v(k[2]));
    const top = s16v(u16v(k[1]) + n.y);
    const bottom = s16v(top + u16v(k[3]));
    let draw;
    if (rs16(c, CAM.CAM_X) <= s16v(left)) draw = true;
    else if (vr > right && rs16(c, CAM.CAM_Y) <= top) draw = true;
    else draw = !(vb <= bottom);
    if (!draw) continue;
    ops.push({
      op: 'object', kind: 1, idx: s16v(n.idx),
      x: s16v(ox + n.x + rs8(c, CAM.SHAKE_X)), y: s16v(oy + rs8(c, CAM.SHAKE_Y) + n.y),
      effect: rev() ? 0x11 : -1, alpha: 0xff,
    });
  }
}

/** @param {any} w @param {any} ops @param {any} lists @param {any} opts @param {any} ctx */
function drawMapParList(w, ops, lists, opts, ctx) {
  const { c, ox, oy } = ctx;
  const rev = () => rd8(c, CAM.REVERSE) !== 0;
  // particle list @0x75800 (no cull, no shake)
  // [rop3-parity-title-menu] Objects_drawObject @0x83e18 returns before the
  // _cParObj draw while _iOptionSel[5] (기타효과) == 0 — `opts.parObjects === 0`.
  // [P3-C10] the rest of the kind-5 arm (show [rec+0xa], ParticleOnIdle, the
  // Objects_drawParticle draws, the regenerate) is VM state: env.parObject pushes
  // one { op:'parParticle' } per draw right after the node's op (absent in replays).
  for (let i = 0; i < (opts.parObjects === 0 ? 0 : lists.par ?? 0); i += 1) {
    const effect = rev() ? 0x11 : -1; // @0x75844 (+0x80 set) / @0x758a4: alpha 0xff, hold 0
    ops.push({ op: 'object', kind: 5, idx: i, x: ox, y: oy, effect, alpha: 0xff });
    if (w.env.parObject) w.env.parObject(i, ox, oy, effect, /** @param {any} o */ (o) => ops.push(o));
  }
}

/** @param {any} w @param {any} ops @param {any} lcdW @param {any} lcdH */
function drawMapToneTail(w, ops, lcdW, lcdH) {
  const c = w.cam;
  if (rd8(c, CAM.TONE_ON) === 0) return;
  const mode = rd8(c, CAM.TONE_MODE);
  if (mode === 0) {
    ops.push({ op: 'fillAlpha', x: 0, y: 0, w: lcdW, h: lcdH, pct: rd8(c, CAM.TONE_ALPHA), color: rd32(c, CAM.TONE_COLOR) });
  } else if (rs8(c, CAM.TONE_TARGET) > 0x64) {
    ops.push({ op: 'fillBlend', x: 0, y: 0, w: lcdW, h: lcdH, mode, color: rd32(c, CAM.TONE_COLOR) });
  } else {
    ops.push({ op: 'fillBlendAlpha', x: 0, y: 0, w: lcdW, h: lcdH, mode, alphaPct: rs8(c, CAM.TONE_ALPHA), color: rd32(c, CAM.TONE_COLOR) });
  }
}

/** @param {any} w @param {any} drawCursor @param {any} lists @param {any} opts */
export function mapDrawMap(w, drawCursor, lists = {}, opts = {}) {
  const c = w.cam;
  /** @type {any[]} */ const out = [];
  /** @type {any} */ const ops = { push: /** @param {any} o */ (o) => { out.push(o); if (opts.emit) opts.emit(o); } };
  const lcdW = s16v(w.lcdW);
  const lcdH = s16v(w.lcdH);
  const md = rd8(c, CAM.MAP_DELETE);
  ops.push({ op: 'fill', x: 0, y: 0, w: lcdW, h: lcdH, color: md !== 0 ? rd32(c, CAM.DELETE_COLOR) : 0 });
  if (rd8(c, CAM.COVERED) !== 0 || rd8(c, CAM.MAP_DELETE) !== 0) return out;
  const camX = rd16(c, CAM.CAM_X);
  const camY = rd16(c, CAM.CAM_Y);
  const ox = s16v(rd16(c, CAM.SHOW_X) - camX);
  const oy = s16v(rd16(c, CAM.SHOW_Y) - camY);
  const vr = s16v(camX + rd16(c, CAM.SHOW_W));
  const vb = s16v(camY + rd16(c, CAM.SHOW_H));
  const cx = s16v(camX);
  const cy = s16v(camY);
  mapDrawBgi(w, ops, opts);
  mapDrawMapImg(w, ops);
  const col = lists.col ?? (() => [0, 0, 0, 0]);
  drawMapDefList(w, ops, lists, { c, ox, oy, vr, vb, col });
  drawMapTopList(w, ops, lists, opts, { c, ox, oy, vr, vb, col });
  drawMapParList(w, ops, lists, opts, { c, ox, oy });
  if (opts.fgiOption) mapDrawFgi(w, ops, opts);
  if (rd8(c, CAM.FIRE) !== 0) mapDrawFireEffect(w, ops);
  if (rd8(c, CAM.FLASHLIGHT) !== 0) {
    ops.push({ op: 'mask', x: s16v(ox + rs16(w.cur, CUR.X)), y: s16v(oy + rs16(w.cur, CUR.Y)), shape: 0, radius: rs16(c, CAM.FL_RADIUS) });
  }
  if (drawCursor) cursorDrawCursor(w, /** @param {any} p */ (p) => ops.push({ op: 'cursor', ...p }));
  // ParticleOnIdle(_pSetIDCursor) @0x763cc: env.particleIdle runs the set and
  // pushes one { op:'particle' } per Cursor_drawParticle (particle3.js).
  emitMapParticles(w, ops, opts);
  mapDrawTape(w, ops);
  drawMapState(w, ops, ox, oy, cx, cy);
  if (rd8(c, CAM.ZOOM_HOLD) !== 0) {
    ops.push({ op: 'mask', x: s16v(rs16(c, CAM.ZOOM_X) + ox), y: s16v(rs16(c, CAM.ZOOM_Y) + oy), shape: 0, radius: 0x3c });
  }
  drawMapToneTail(w, ops, lcdW, lcdH);
  return out;
}

/** @param {any} w @param {any} ops @param {any} lists @param {any} opts @param {any} ctx */
function emitEffParObjects(w, ops, lists, opts, ctx) {
  const { ox, oy, e, a } = ctx;
  for (let i = 0; i < (opts.parObjects === 0 ? 0 : lists.par ?? 0); i += 1) {
    ops.push({ op: 'effObject', kind: 5, idx: i, x: ox, y: oy, effect: e, alpha: a });
    if (w.env.parObject) {
      if (applyRoP3Patch(w.policy ?? null, 'ROP3-B30', 'mapEffdrawMap:parHold', { par: i })) {
        w.env.parObject(i, ox, oy, e, /** @param {any} o */ (o) => ops.push(o), { hold: true });
      } else {
        w.env.parObject(i, ox, oy, e, /** @param {any} o */ (o) => ops.push(o));
      }
    }
  }
}

/*
 * [P3-C08] Map_EffdrawMap @0x74bb0(effect s8, alpha s16) — EventMgr_Render's redraw
 * (bl @0x4c2bc, only on the live-map branch right after Map_drawMap(0) @0x4c294,
 * while [em+0x452] != 0). Guards: covered +0x76 / deleted +0xcc return (@0x74c44 /
 * @0x74c50). Draws, in order:
 *   1. GM_DrawEffectClip(lcd, showX, showY, showW, showH, the map image, camX, camY,
 *      0x10, 0, 100, 100, effect & 0xff, alpha & 0xff, 5, 9) @0x74d38: the UNSHAKEN
 *      show window, blend = effect (17 = the 565 invert), no pre-fill;
 *   2. the def list (Map_drawMap's kind 2/3/4 box + cull), Objects_drawObject(kind, idx,
 *      ox+shakeX+x, oy+shakeY+y, effect, alpha, 1) @0x74e34;
 *   3. the top list (the kind-1 box + cull), Objects_drawObject(1, …, 1) @0x75134;
 *   4. the par list, Objects_drawObject(5, i, ox, oy, effect, alpha, 1) @0x751c0 — the
 *      kind-5 arm ignores hold: env.parObject re-runs the par sims (UM_Rand, frame bytes).
 * Hold 1 = kind-1/kind-3 cells draw but never step. No bgi/fgi/fire/mask/cursor/
 * cursor particles/tape/state/tone. Unicorn: 800 camera states (rop3-parity-room-camera).
 * Ops: { op:'effMapImg', x, y, w, h, sx, sy, blend, alpha }
 *      { op:'effObject', kind, idx, x, y, effect, alpha }  (+ env.parObject 'parParticle' ops)
 */

/** @param {any} w @param {any} effect @param {any} alpha @param {any} lists @param {any} opts */
export function mapEffdrawMap(w, effect, alpha, lists = {}, opts = {}) {
  const c = w.cam;
  /** @type {any[]} */ const out = [];
  /** @type {any} */ const ops = { push: /** @param {any} o */ (o) => { out.push(o); if (opts.emit) opts.emit(o); } };
  if (rd8(c, CAM.COVERED) !== 0 || rd8(c, CAM.MAP_DELETE) !== 0) return out;
  const e = s8v(effect);
  const a = s16v(alpha);
  const camX = rd16(c, CAM.CAM_X);
  const camY = rd16(c, CAM.CAM_Y);
  const ox = s16v(rd16(c, CAM.SHOW_X) - camX);
  const oy = s16v(rd16(c, CAM.SHOW_Y) - camY);
  const vr = s16v(camX + rd16(c, CAM.SHOW_W));
  const vb = s16v(camY + rd16(c, CAM.SHOW_H));
  ops.push({
    op: 'effMapImg', x: rs16(c, CAM.SHOW_X), y: rs16(c, CAM.SHOW_Y), w: rs16(c, CAM.SHOW_W), h: rs16(c, CAM.SHOW_H),
    sx: s16v(camX), sy: s16v(camY), blend: e & 0xff, alpha: a & 0xff,
  });
  const col = lists.col ?? (() => [0, 0, 0, 0]);
  let fp = 0; let sl = 0; let rgt = 0; let bot = 0;
  for (const n of lists.def ?? []) {
    const kind = s8v(n.kind);
    if (kind === 2 || kind === 3 || kind === 4) {
      const k = col(kind, n.idx);
      fp = u16v(k[0] + n.x);
      sl = u16v(k[1] + n.y);
      rgt = u16v(k[2] + fp);
      bot = u16v(k[3] + sl);
    }
    let draw;
    if (rs16(c, CAM.CAM_X) <= s16v(fp)) draw = true;
    else if (vr > s16v(rgt) && rs16(c, CAM.CAM_Y) <= s16v(sl)) draw = true;
    else draw = !(vb <= s16v(bot));
    if (!draw) continue;
    ops.push({
      op: 'effObject', kind, idx: s16v(n.idx),
      x: s16v(ox + rs8(c, CAM.SHAKE_X) + n.x), y: s16v(oy + rs8(c, CAM.SHAKE_Y) + n.y), effect: e, alpha: a,
    });
  }
  for (const n of (opts.topObjects === 0 ? [] : lists.top ?? [])) {
    const k = col(1, n.idx);
    const left = u16v(k[0] + n.x);
    const right = s16v(left + u16v(k[2]));
    const top = s16v(u16v(k[1]) + n.y);
    const bottom = s16v(top + u16v(k[3]));
    let draw;
    if (rs16(c, CAM.CAM_X) <= s16v(left)) draw = true;
    else if (vr > right && rs16(c, CAM.CAM_Y) <= top) draw = true;
    else draw = !(vb <= bottom);
    if (!draw) continue;
    ops.push({
      op: 'effObject', kind: 1, idx: s16v(n.idx),
      x: s16v(ox + n.x + rs8(c, CAM.SHAKE_X)), y: s16v(oy + rs8(c, CAM.SHAKE_Y) + n.y), effect: e, alpha: a,
    });
  }
  emitEffParObjects(w, ops, lists, opts, { ox, oy, e, a });
  return out;
}

/* ======================================================= bgi / fgi layers */

/** `%s%02d` of the bgi/fgi loaders (sprintf: a negative id keeps its sign).  @param {any} id */
function fmt02(id) {
  const v = id | 0;
  return v < 0 ? `-${String(-v).padStart(1, '0')}` : String(v).padStart(2, '0');
}

/* GM_LoadImage @0x5c6ec into a 0x18-byte GM image cell: the port keeps the
 *  size words (+2 width, +4 height); the rest of the cell is the image
 *  handle (zero here). `env.loadImage(name)` -> {w, h} | null. */
/** @param {any} w @param {any} off @param {any} name */
function loadImageCell(w, off, name) {
  const m = w.map;
  const img = w.env.loadImage ? w.env.loadImage(name) : null;
  for (let i = 0; i < 0x18; i += 1) m[off + i] = 0;
  wr16(m, off + 2, img?.w ?? 0);
  wr16(m, off + 4, img?.h ?? 0);
}

/* Map_setBgiType @0x73704(id, type, color): +0xa0 colour, +0x90 type, +0x9c
 *  id, then the tail call Map_loadBgi(id). */
/** @param {any} w @param {any} id @param {any} type @param {any} color */
export function mapSetBgiType(w, id, type, color) {
  const m = w.map;
  wr32(m, MAP.BGI_COLOR, color >>> 0);
  wr8(m, MAP.BGI_TYPE, type);
  wr8(m, MAP.BGI_ID, id);
  mapLoadBgi(w, id);
}

/* Map_loadBgi @0x735f8(id): "bgi/IMG_BGI_%02d" into +0xa4, then the scroll
 *  seed by type: 1 -> +0x92 = height, 3 -> +0x92 = width (both return at
 *  once); 0 -> the parallax ratios (+0x94/+0x96 x, +0x98/+0x9a y — zero when
 *  the image is shorter than the LCD) and +0x92 = 0; anything else +0x92 = 0. */
/** @param {any} w @param {any} id */
export function mapLoadBgi(w, id) {
  const m = w.map;
  const c = w.cam;
  loadImageCell(w, MAP.BGI_IMG, `bgi/IMG_BGI_${fmt02(id)}`);
  const t = rd8(m, MAP.BGI_TYPE);
  if (s8v(t) === 1) { wr16(m, MAP.BGI_OFF, rd16(m, MAP.BGI_H)); return; }
  if (s8v(t) === 3) { wr16(m, MAP.BGI_OFF, rd16(m, MAP.BGI_W)); return; }
  if (t === 0) {
    wr16(m, MAP.BGI_RX, rd16(m, MAP.MAP_W) - rs16(c, CAM.SHOW_W));
    wr16(m, MAP.BGI_IX, rd16(m, MAP.BGI_W) - rs16(c, CAM.SHOW_W));
    if (rd16(m, MAP.BGI_H) < s16v(w.lcdH)) {
      wr16(m, MAP.BGI_IY, 0);
      wr16(m, MAP.BGI_RY, 0);
    } else {
      wr16(m, MAP.BGI_RY, rd16(m, MAP.MAP_H) - rs16(c, CAM.SHOW_H));
      wr16(m, MAP.BGI_IY, rd16(m, MAP.BGI_H) - rs16(c, CAM.SHOW_H));
    }
  }
  wr16(m, MAP.BGI_OFF, 0);
}

/* Map_setFgiRgbType @0x74134(id, type, blend, pct): +0x2a..+0x2c, +0x2d =
 *  DM_change255Alpha(pct), then Map_loadFgi(s8 +0x2a). */
/** @param {any} w @param {any} id @param {any} type @param {any} blend @param {any} pct */
export function mapSetFgiRgbType(w, id, type, blend, pct) {
  const m = w.map;
  wr8(m, MAP.FGI_ID, id);
  wr8(m, MAP.FGI_TYPE, type);
  wr8(m, MAP.FGI_BLEND, blend);
  wr8(m, MAP.FGI_ALPHA, w.env.change255Alpha ? w.env.change255Alpha(pct | 0) : pct);
  mapLoadFgi(w, rs8(m, MAP.FGI_ID));
}

/* Map_loadFgi @0x74054(id): types 1/6 load the "s/SPR_FGI_%02d" sprite
 *  (SP_loadSpResS into +0x4c), every other type the "fgi/IMG_FGI_%02d" image
 *  into +0x30; then +0x48 = height (type 2) / width (type 4) / 0. */
/** @param {any} w @param {any} id */
export function mapLoadFgi(w, id) {
  const m = w.map;
  const name = `fgi/IMG_FGI_${fmt02(id)}`;
  const t = rs8(m, MAP.FGI_TYPE);
  if (t === 1 || t === 6) {
    if (w.env.loadFgiSprite) w.env.loadFgiSprite(`s/SPR_FGI_${fmt02(id)}`, name);
  } else {
    loadImageCell(w, MAP.FGI_IMG, name);
  }
  const t2 = rs8(m, MAP.FGI_TYPE);
  wr16(m, MAP.FGI_OFF, t2 === 2 ? rd16(m, MAP.FGI_H) : t2 === 4 ? rd16(m, MAP.FGI_W) : 0);
}

/** The constant GM_DrawEffect(Clip) tail every bgi/fgi blit passes:
 *  flip 0x10, angle 0, scale 100/100, mode 5, anchor 9. 
 * @param {any} ops
 * @param {any} layer
 * @param {any} img
 * @param {any} x
 * @param {any} y
 * @param {any} cw
 * @param {any} ch
 * @param {any} sx
 * @param {any} sy
 * @param {any} blend
 * @param {any} alpha
 */
function gmClip(ops, layer, img, x, y, cw, ch, sx, sy, blend, alpha) {
  ops.push({
    op: 'clip', layer, x, y, w: cw, h: ch, imgW: img[0], imgH: img[1], sx, sy,
    flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend, alpha, mode: 5, anchor: 9,
  });
}
/** @param {any} ops @param {any} layer @param {any} img @param {any} x @param {any} y @param {any} blend @param {any} alpha */
function gmEffect(ops, layer, img, x, y, blend, alpha) {
  ops.push({
    op: 'effect', layer, x, y, imgW: img[0], imgH: img[1],
    flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend, alpha, mode: 5, anchor: 9,
  });
}

/* The three-blit ribbon both layers share (Map_drawBgi types 1-4 @0x72de0 /
 *  @0x730a0, Map_drawFgi types 2-5 @0x73798 / @0x73b0c): the strip tail at
 *  the show origin, then the wrap copies. `vertical` walks y. `off` is the
 *  scroll word (s16 / u16 reads as the guest makes them); `h0` is the first
 *  blit's height operand (the bgi vertical arm subtracts the FGI word +0x48
 *  there — a native quirk, kept). */
/** @param {any} w @param {any} ops @param {any} layer @param {any} img @param {any} cfg */
function ribbon(w, ops, layer, img, cfg) {
  const { vertical, span, acrossCap, offOff, firstSub, blend, alpha } = cfg;
  const c = w.cam;
  const m = w.map;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  const along = vertical ? showH : showW;
  let across = acrossCap; // u16 image extent across the strip
  const showAcross = vertical ? showW : showH;
  if (across > showAcross) across = u16v(showAcross);
  const acrossS = s16v(across);
  const S = s16v(span);
  const off = rs16(m, offOff);
  if (vertical) gmClip(ops, layer, img, showX, showY, acrossS, S - firstSub, 0, off, blend, alpha);
  else gmClip(ops, layer, img, showX, showY, S - off, acrossS, off, 0, blend, alpha);
  const second = S < along ? true : (S - rs16(m, offOff)) < along;
  if (!second) return;
  const rem = s16v(u16v(along + (rd16(m, offOff) - span)));
  const len2 = rem < S ? rem : S;
  if (vertical) gmClip(ops, layer, img, showX, S - rs16(m, offOff) + showY, acrossS, len2, 0, 0, blend, alpha);
  else gmClip(ops, layer, img, S - rs16(m, offOff) + showX, showY, len2, acrossS, 0, 0, blend, alpha);
  if (!(S < rem)) return;
  const len3 = s16v(u16v(along + rd16(m, offOff) - 2 * span));
  if (vertical) gmClip(ops, layer, img, showX, 2 * S - rs16(m, offOff) + showY, acrossS, len3, 0, 0, blend, alpha);
  else gmClip(ops, layer, img, 2 * S - rs16(m, offOff) + showX, showY, len3, acrossS, 0, 0, blend, alpha);
}

/** The even-frame scroll walk (MainFrame counter bit 0 clear): `down` types
 *  count the word to 0 then reload `span`; the others count up to `span`
 *  then wrap to 0. 
 * @param {any} w
 * @param {any} offOff
 * @param {any} span
 * @param {any} down
 */
function ribbonWalk(w, offOff, span, down) {
  const m = w.map;
  if ((w.env.frameCount ? w.env.frameCount() : 0) & 1) return;
  if (down) {
    if (rs16(m, offOff) > 0) wr16(m, offOff, rd16(m, offOff) - 1);
    else wr16(m, offOff, span);
  } else if (s16v(span) > rs16(m, offOff)) wr16(m, offOff, rd16(m, offOff) + 1);
  else wr16(m, offOff, 0);
}

/* Map_drawBgi @0x72d14: the show box filled with the +0xa0 colour, then —
 *  while _iOptionSel[4] (`opts.bgiOption`) and an image id (+0x9c != -1) —
 *  the background image by type: 0 the camera parallax (+0x94..+0x9a ratios,
 *  minus the shake), 1/2 the vertical ribbon (1 walks down, 2 up), 3/4 the
 *  horizontal one (3 down, 4 up), 5 one GM_DrawEffect at the show origin. */
/** @param {any} w @param {any} ops @param {any} opts */
export function mapDrawBgi(w, ops, opts = {}) {
  const c = w.cam;
  const m = w.map;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  ops.push({ op: 'fill', x: showX, y: showY, w: showW, h: showH, color: rd32(m, MAP.BGI_COLOR) });
  if (!opts.bgiOption) return;
  if (rs8(m, MAP.BGI_ID) === -1) return;
  const type = rs8(m, MAP.BGI_TYPE);
  if (type < 0 || type > 5) return;
  const img = [rd16(m, MAP.BGI_W), rd16(m, MAP.BGI_H)];
  const layer = 'bgi';
  if (type === 0) {
    const px = u16v(idiv(Math.imul(s16v(rs16(c, CAM.CAM_X)), s16v(rd16(m, MAP.BGI_IX))), rs16(m, MAP.BGI_RX)));
    let py = rs16(m, MAP.BGI_RY);
    if (py !== 0) py = s16v(idiv(Math.imul(rs16(c, CAM.CAM_Y), s16v(rd16(m, MAP.BGI_IY))), rs16(m, MAP.BGI_RY)));
    gmClip(ops, layer, img, showX, showY, showW, showH, s16v(px) - rs8(c, CAM.SHAKE_X), py - rs8(c, CAM.SHAKE_Y), 0, 0xff);
    return;
  }
  if (type === 5) { gmEffect(ops, layer, img, showX, showY, 0, 0xff); return; }
  const vertical = type === 1 || type === 2;
  const span = vertical ? img[1] : img[0];
  ribbon(w, ops, layer, img, {
    vertical, span, acrossCap: vertical ? img[0] : img[1], offOff: MAP.BGI_OFF,
    firstSub: rs16(m, MAP.FGI_OFF), blend: 0, alpha: 0xff,
  });
  ribbonWalk(w, MAP.BGI_OFF, span, type === 1 || type === 3);
}

/* Map_drawFgi @0x73730 (Map_drawMap calls it only while _iOptionSel[3];
 *  it re-tests the byte): fgi id +0x2a != -1; type 0 one GM_DrawEffect at the
 *  show origin (blend +0x2c, alpha +0x2d), 2/3 the vertical ribbon (2 down),
 *  4/5 the horizontal one (4 down), 1 the "s/SPR_FGI" sprite at the LCD
 *  centre (anchor 0x12, frame +0x8c then +1), 6 the same sprite holding its
 *  last cell 5 frames (+0x48 counts them; the held frames draw nothing). */
/** @param {any} w @param {any} ops @param {any} opts */
export function mapDrawFgi(w, ops, opts = {}) {
  const c = w.cam;
  const m = w.map;
  if (!opts.fgiOption) return;
  if (rs8(m, MAP.FGI_ID) === -1) return;
  const type = rs8(m, MAP.FGI_TYPE);
  if (type < 0 || type > 6) return;
  const img = [rd16(m, MAP.FGI_W), rd16(m, MAP.FGI_H)];
  const blend = rd8(m, MAP.FGI_BLEND);
  const alpha = rd8(m, MAP.FGI_ALPHA);
  const layer = 'fgi';
  const sprite = () => {
    const frame = rs8(m, MAP.FGI_FRAME);
    const max = s8v(w.env.fgiMaxFrame ? w.env.fgiMaxFrame(0, 0) : 0);
    const drawn = frame > max || frame < 0 ? 0 : frame;
    ops.push({ op: 'sprite', slot: 'fgi', action: 0, dir: 0, frame: drawn, x: lcdHalfW(w), y: lcdHalfH(w), anchor: 0x12 });
    wr8(m, MAP.FGI_FRAME, rd8(m, MAP.FGI_FRAME) + 1);
  };
  if (type === 0) { gmEffect(ops, layer, img, rs16(c, CAM.SHOW_X), rs16(c, CAM.SHOW_Y), blend, alpha); return; }
  if (type === 1) { sprite(); return; }
  if (type === 6) {
    const max = w.env.fgiMaxFrame ? w.env.fgiMaxFrame(0, 0) : 0;
    if (rd8(m, MAP.FGI_FRAME) === (max & 0xff)) {
      if (rs16(m, MAP.FGI_OFF) > 4) { wr16(m, MAP.FGI_OFF, 0); sprite(); } else wr16(m, MAP.FGI_OFF, rd16(m, MAP.FGI_OFF) + 1);
      return;
    }
    sprite();
    return;
  }
  const vertical = type === 2 || type === 3;
  const span = vertical ? img[1] : img[0];
  ribbon(w, ops, layer, img, {
    vertical, span, acrossCap: vertical ? img[0] : img[1], offOff: MAP.FGI_OFF,
    firstSub: rs16(m, MAP.FGI_OFF), blend, alpha,
  });
  ribbonWalk(w, MAP.FGI_OFF, span, type === 2 || type === 4);
}

/* Map_drawTape @0x72870: the four black letterbox bars around the show box
 *  (DM_FillRectRGB colour 0): left of showX inside the DP rows, right of
 *  showX+showW to the LCD edge, below showY+showH (DP width), and the whole
 *  band above showY. All operands are s16 cells widened to int. */
/** @param {any} w @param {any} ops */
export function mapDrawTape(w, ops) {
  const c = w.cam;
  const dpX = rs16(c, CAM.DPX); const dpY = rs16(c, CAM.DPY);
  const dpW = rs16(c, CAM.DPW); const dpH = rs16(c, CAM.DPH);
  const sx = rs16(c, CAM.SHOW_X); const sy = rs16(c, CAM.SHOW_Y);
  const sw = rs16(c, CAM.SHOW_W); const sh = rs16(c, CAM.SHOW_H);
  const lcdW = s16v(w.lcdW); const lcdH = s16v(w.lcdH);
  ops.push({ op: 'fill', x: dpX, y: dpY, w: sx - dpX, h: dpH, color: 0 });
  ops.push({ op: 'fill', x: sw + sx, y: dpY, w: lcdW - (sw + sx), h: dpH, color: 0 });
  ops.push({ op: 'fill', x: dpX, y: sh + sy, w: dpW, h: lcdH - (sh + sy), color: 0 });
  ops.push({ op: 'fill', x: 0, y: 0, w: lcdW, h: sy, color: 0 });
}

/* Map_drawFireEffect @0x74300: five DM_FillRectBlendingRGB mode-5 bands
 *  stacked from showY + showH - 81 down to the show box bottom (heights
 *  0x1c/0xd/0xd/0x1b; literal colours @0x7445c-@0x7446c), the first band
 *  covering the box top to that line. y/h are s16-wrapped like the guest's
 *  lsl/asr pairs. */
export const ROP3_FIRE_BANDS = Object.freeze([
  [0x1c, 0xd1af37], [0xd, 0xe9ce3d], [0xd, 0xf0dd3e], [0x1b, 0xfffa4e],
]);
/** @param {any} w @param {any} ops */
export function mapDrawFireEffect(w, ops) {
  const c = w.cam;
  const sx = rs16(c, CAM.SHOW_X); const sy = rd16(c, CAM.SHOW_Y);
  const sw = rs16(c, CAM.SHOW_W); const sh = rd16(c, CAM.SHOW_H);
  const top = u16v(sh - 0x51);
  ops.push({ op: 'fillBlend', x: sx, y: s16v(sy), w: sw, h: s16v(top), mode: 5, color: 0xc89334 });
  let y = u16v(top + sy);
  for (const [h, color] of ROP3_FIRE_BANDS) {
    ops.push({ op: 'fillBlend', x: sx, y: s16v(y), w: sw, h, mode: 5, color });
    y = u16v(y + h);
  }
}

/* Map_drawMapImg @0x7295c(0, 0): the background blit from the SHAKEN camera
 *  window, clipped to the show rect (GM_DrawEffectClip @0x5bd60, scale 100);
 *  map reverse (+0x80) first fills the box white and blits with effect 0x11. */
/** @param {any} w @param {any} ops */
export function mapDrawMapImg(w, ops) {
  const c = w.cam;
  const shX = rs8(c, CAM.SHAKE_X); const shY = rs8(c, CAM.SHAKE_Y);
  const camX = rs16(c, CAM.CAM_X); const camY = rs16(c, CAM.CAM_Y);
  let dx = rs16(c, CAM.SHOW_X); let dy = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  let ww; let sx;
  if (shX === 0) { ww = showW; sx = camX; } else {
    sx = camX - shX;
    if (sx < 0) {
      dx = shX + dx - camX;
      ww = sx + showW;
      if (ww <= s16v(w.mapW)) ww = showW;
      if (showW < ww + dx) ww += sx;
      sx = 0;
    } else if (sx < rs16(c, CAM.MAX_CAM_X)) ww = showW;
    else ww = shX + showW + rs16(c, CAM.MAX_CAM_X) - camX;
  }
  let hh; let sy;
  if (shY === 0) { hh = showH; sy = camY; } else {
    sy = camY - shY;
    if (sy < 0) {
      dy = shY + dy - camY;
      hh = sy + showH;
      if (hh <= s16v(w.mapH)) hh = showH;
      if (showH < hh + dy) hh += sy;
      sy = 0;
    } else if (sy >= rs16(c, CAM.MAX_CAM_Y)) hh = shY + showH + rs16(c, CAM.MAX_CAM_Y) - camY;
    else hh = showH;
  }
  const reverse = rd8(c, CAM.REVERSE) !== 0;
  if (reverse) ops.push({ op: 'fill', x: dx, y: dy, w: ww, h: hh, color: 0x00ffffff });
  ops.push({ op: 'mapImg', x: dx, y: dy, w: ww, h: hh, sx, sy, effect: reverse ? 0x11 : 0 });
}

/** @param {any} w @param {any} ops @param {any} _state @param {any} _ox @param {any} _oy */
function drawMapStateCase3(w, ops, _state, _ox, _oy) {
  const c = w.cam;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  if (rd8(c, CAM.COUNT) & 1) return;
  const m = rd8(c, CAM.FLASH_MODE);
  const color = m === 0 ? 0 : m === 1 ? 0x00ffffff : 0xff0000;
  ops.push({ op: 'fill', x: showX, y: showY, w: showW, h: showH, color });
  return;
}

/** @param {any} w @param {any} ops */
function drawMapStateCase4(w, ops) {
  shakeBars(w, ops);
}

/** @param {any} w @param {any} ops @param {any} state @param {any} _ox @param {any} _oy */
function drawMapStateCase5(w, ops, state, _ox, _oy) {
  const c = w.cam;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  const n = state === 5 ? rd8(c, CAM.PROGRESS) : rd8(c, CAM.COUNT);
  const h = s16v(w.env.coverImgH ? w.env.coverImgH() : 0);
  const kind = rd8(c, CAM.COVER_KIND);
  const step = rd8(c, CAM.STEP_6F);
  const nn = Math.imul(step, n);
  let fx; let fy; let fw; let fh; let sx; let sy;
  if (kind === 3) {
    const r1 = s16v(h + s16v(u16v(rd16(c, CAM.SHOW_W) + rd16(c, CAM.SHOW_X)) - nn));
    fx = r1; fy = showY; fw = Math.max(0, s16v(nn) - h); fh = showH;
    sx = r1; sy = s16v(showY + (showH >> 1));
  } else if (kind === 2) {
    fx = showX; fy = showY; fw = Math.max(0, s16v(nn) - h); fh = showH;
    sx = s16v(nn - h); sy = s16v(showY + (showH >> 1));
  } else if (kind === 1) {
    const r2 = s16v(h + s16v(u16v(rd16(c, CAM.SHOW_H) + rd16(c, CAM.SHOW_Y)) - nn));
    fx = showX; fy = r2; fw = showW; fh = Math.max(0, s16v(nn) - h);
    sx = s16v(showX + (showW >> 1)); sy = r2;
  } else if (kind === 0) {
    const ip = Math.max(0, s16v(nn) - h);
    fx = showX; fy = showY; fw = showW; fh = ip;
    sx = s16v(showX + (showW >> 1)); sy = s16v(ip + showY);
  } else {
    fx = 0; fy = 0; fw = 0; fh = 0; sx = 0; sy = 0;
  }
  ops.push({ op: 'fill', x: fx, y: fy, w: fw, h: fh, color: 0 });
  const frame = rs8(c, 0x68);
  const drawn = w.env.coverDrawn ? w.env.coverDrawn(rs8(c, CAM.COVER_KIND), frame) : frame; // SP_drawSprite clamp
  ops.push({ op: 'sprite', slot: 0x28, action: rs8(c, CAM.COVER_KIND), dir: 0, frame: drawn, x: sx, y: sy });
  wr8(c, 0x68, drawn + 1);
  if (state === 5) wr8(c, CAM.PROGRESS, rd8(c, CAM.PROGRESS) + 1);
  return;
}

/** @param {any} w @param {any} ops @param {any} state @param {any} _ox @param {any} _oy */
function drawMapStateCase7(w, ops, state, _ox, _oy) {
  const c = w.cam;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  const stripes = idiv(showH, 20) & 0xff;
  const n = state === 7 ? rd8(c, CAM.PROGRESS) : rd8(c, CAM.COUNT);
  for (let i = 0; i < stripes; i += 1) {
    ops.push({ op: 'fill', x: showX, y: s16v(showY + 20 * i), w: showW, h: Math.imul(n, rd8(c, CAM.STEP_6F)), color: 0 });
  }
  if (state === 7) wr8(c, CAM.PROGRESS, rd8(c, CAM.PROGRESS) + 1);
  return;
}

/** @param {any} w @param {any} ops @param {any} state @param {any} ox @param {any} oy */
function drawMapStateCase11(w, ops, state, ox, oy) {
  const c = w.cam;
  if (state === 11 && rd8(c, CAM.PHASE) !== 1) return;
  ops.push({
    op: 'mask', x: s16v(rs16(c, CAM.ZOOM_X) + ox), y: s16v(rs16(c, CAM.ZOOM_Y) + oy), shape: 0,
    radius: Math.imul(rd8(c, CAM.COUNT), rs16(c, CAM.RADIUS)) + 0x3c,
  });
  return;
}

/** @param {any} w @param {any} ops @param {any} state @param {any} _ox @param {any} _oy */
function drawMapStateCase14(w, ops, state, _ox, _oy) {
  const c = w.cam;
  ops.push({ op: 'lcdShape', cx: s16v(w.lcdW) >> 1, cy: s16v(w.lcdH) >> 1, mode: 1, a: rd8(c, CAM.CIRCLE), b: state === 14 ? rd8(c, CAM.PROGRESS) : rd8(c, CAM.COUNT) });
  return;
}

/** @param {any} w @param {any} ops @param {any} _state @param {any} _ox @param {any} _oy */
function drawMapStateCase16(w, ops, _state, _ox, _oy) {
  const c = w.cam;
  const lvl = rd8(c, CAM.FADE_LEVEL);
  if (lvl > 0x64) return;
  ops.push({ op: 'fillAlpha', x: 0, y: 0, w: s16v(w.lcdW), h: s16v(w.lcdH), pct: (0x64 - lvl) & 0xff, color: rd32(c, CAM.DELETE_COLOR) });
  return;
}

/** @param {any} w @param {any} ops */
function drawMapStateCase21(w, ops) {
  drawPinLight(w, ops);
}

/** @param {any} w @param {any} ops @param {any} _state @param {any} _ox @param {any} _oy */
function drawMapStateCase22(w, ops, _state, _ox, _oy) {
  const c = w.cam;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  const ph = rs8(c, CAM.SCROLL_PHASE);
  if (ph === 1) { ops.push({ op: 'fill', x: showX, y: showY, w: showW, h: showH, color: 0 }); return; }
  if (ph !== 0 && ph !== 2) return;
  const action = (rs8(c, CAM.SCROLL_DIR) === 3 ? 0 : 2) + (rd8(c, CAM.SCROLL_PHASE) !== 0 ? 1 : 0);
  const frame = rs8(c, CAM.SCROLL_FRAME);
  const x = s16v(showX + (showW >> 1));
  const y = s16v(showY + (showH >> 1));
  const drawn = w.env.scrollDrawn ? w.env.scrollDrawn(action, frame) : frame;
  ops.push({ op: 'sprite', slot: 0x88, action, dir: 0, frame: drawn, x, y });
  wr8(c, CAM.SCROLL_FRAME, drawn + 1);
  return;
}

const DRAW_MAP_STATE_HANDLERS = Object.freeze({
  3: drawMapStateCase3,
  4: drawMapStateCase4,
  20: drawMapStateCase4,
  5: drawMapStateCase5,
  6: drawMapStateCase5,
  7: drawMapStateCase7,
  8: drawMapStateCase7,
  11: drawMapStateCase11,
  12: drawMapStateCase11,
  14: drawMapStateCase14,
  15: drawMapStateCase14,
  16: drawMapStateCase16,
  21: drawMapStateCase21,
  22: drawMapStateCase22,
});

/** @param {any} w @param {any} ops @param {any} ox @param {any} oy @param {any} _cx @param {any} _cy */
function drawMapState(w, ops, ox, oy, _cx, _cy) { // the state switch @0x75908
  const handler = (/** @type {any} */ (DRAW_MAP_STATE_HANDLERS))[w.cameraState];
  if (handler) handler(w, ops, w.cameraState, ox, oy);
}

/* The pin-light arms by +0x72 progress (jump table @0x75bd4): null = the
 *  black blend fill @0x76280, else [alpha %, x offset] (@0x762ac-@0x7631c,
 *  @0x76270, @0x76068). */
const PIN_LIGHT_ARMS = (() => {
  /** @type {any[]} */ const t = [];
  /** @param {any} lo @param {any} hi @param {any} v */
  const put = (lo, hi, v) => { for (let i = lo; i <= hi; i += 1) t[i] = v; };
  put(0, 2, null); put(3, 6, [0xff, -0x27]); put(7, 8, null); put(9, 0x13, [0xff, -0x27]);
  put(0x14, 0x16, [0xff, -0x22]); put(0x17, 0x18, null); put(0x19, 0x1a, [0xff, -0x22]); put(0x1b, 0x1c, null);
  put(0x1d, 0x22, [0xff, -0x22]); put(0x23, 0x28, [0xff, -0x1c]); put(0x29, 0x2d, [0xff, 7]);
  put(0x2e, 0x32, [0xff, 0xb]); put(0x33, 0x35, [0x14, 0xb]); put(0x36, 0x38, [0x28, 0xb]);
  put(0x39, 0x3b, [0x3c, 0xb]); put(0x3c, 0x3e, [0x50, 0xb]); put(0x3f, 0x41, [0x64, 0xb]);
  return Object.freeze(t);
})();
export const ROP3_PIN_LIGHT_TINT = 0xa37c66; // literal @0x76064 (DM_FillRectBlendingRGB mode 3)

/* Map_drawMap state 21 @0x75bb0: the "i/IMG_PL" pin light (cam+0xe8 cell)
 *  opening as two mirrored GM_DrawEffect halves (blend 3) around the LCD
 *  centre, black side bars, a mode-3 tint and a white fade-out; Map_freePinLight
 *  at progress 0x42. */
/** @param {any} w @param {any} ops */
function drawPinLight(w, ops) {
  const c = w.cam;
  const p = rd8(c, CAM.PROGRESS);
  const lcdW = s16v(w.lcdW); const lcdH = s16v(w.lcdH);
  if (p <= 0x41) {
    const arm = PIN_LIGHT_ARMS[p];
    if (arm === null) {
      ops.push({ op: 'fillBlend', x: 0, y: 0, w: lcdW, h: lcdH, mode: 0, color: 0 });
    } else {
      const [alpha, dx] = arm;
      const W = rd16(c, 0xea); const H = rd16(c, 0xec);
      const halfW = lcdHalfW(w);
      const y = (lcdH - H) >> 1;
      const x = dx + halfW;
      const gap = lcdW - W - x;
      const fx = { op: 'effect', layer: 'pin', y, imgW: W, imgH: H, angle: 0, scaleX: 100, scaleY: 100, blend: 3, alpha: 0xff, mode: 5 };
      ops.push({ ...fx, x, flip: 0x10, anchor: 9 });
      ops.push({ ...fx, x: halfW - dx, flip: 8, anchor: 0x21 });
      if (gap > 0) {
        ops.push({ op: 'fill', x: 0, y: 0, w: gap, h: lcdH, color: 0 });
        ops.push({ op: 'fill', x: lcdW - gap, y: 0, w: gap, h: lcdH, color: 0 });
      }
      ops.push({ op: 'fillBlend', x: 0, y: 0, w: lcdW, h: lcdH, mode: 3, color: ROP3_PIN_LIGHT_TINT });
      if (alpha !== 0xff) ops.push({ op: 'fillAlpha', x: 0, y: 0, w: lcdW, h: lcdH, pct: alpha, color: 0x00ffffff });
    }
  }
  if (rd8(c, CAM.PROGRESS) === 0x42) w.env.freePinLight();
}

/** @param {any} w @param {any} ops */
function shakeBars(w, ops) { // @0x7597c
  const c = w.cam;
  const showX = rs16(c, CAM.SHOW_X); const showY = rs16(c, CAM.SHOW_Y);
  const showW = rs16(c, CAM.SHOW_W); const showH = rs16(c, CAM.SHOW_H);
  const sx = rs8(c, CAM.SHAKE_X);
  let r0 = rs16(c, CAM.CAM_X) - sx;
  if (sx > 0 && r0 < 0) {
    let x = s8v(rd16(c, CAM.SHOW_X) - (sx & 0xff));
    if (x < showX) x = showX;
    ops.push({ op: 'fill', x, y: showY, w: sx, h: showH, color: 0 });
    r0 = rs16(c, CAM.CAM_X) - sx;
  }
  if (!(rs16(c, CAM.MAX_CAM_X) >= r0) && sx < 0) {
    ops.push({ op: 'fill', x: showW + showX + sx, y: showY, w: -sx, h: showH, color: 0 });
  }
  const sy = rs8(c, CAM.SHAKE_Y);
  let r1 = rs16(c, CAM.CAM_Y) - sy;
  if (sy > 0 && r1 < 0) {
    let y = s8v(rd16(c, CAM.SHOW_Y) - (sy & 0xff));
    if (y < showY) y = showY;
    ops.push({ op: 'fill', x: showX, y, w: showW, h: sy, color: 0 });
    r1 = rs16(c, CAM.CAM_Y) - sy;
  }
  if (!(rs16(c, CAM.MAX_CAM_Y) >= r1) && sy < 0) {
    ops.push({ op: 'fill', x: showX, y: showH + showY + sy, w: showW, h: -sy, color: 0 });
  }
}

/** A side-effect-free Map_drawMap plan (cloned blocks, no callee effects,
 *  no cursor dispatch) — for a paint before the VM has drawn any frame. 
 * @param {any} w
 * @param {any} drawCursor
 * @param {any} lists
 * @param {any} opts
 */
export function peekDrawMap(w, drawCursor = 1, lists = {}, opts = {}) {
  const clone = {
    ...w, cam: Uint8Array.from(w.cam), cur: Uint8Array.from(w.cur), sprFrame: [...w.sprFrame],
    map: Uint8Array.from(w.map),
    env: { ...w.env, okKey: noop, moveEdge: noop, timerPause: noop, freePinLight: noop, parObject: null }, // [P3-C10] a peek never runs the par sims
  };
  return mapDrawMap(clone, drawCursor, lists, opts);
}
