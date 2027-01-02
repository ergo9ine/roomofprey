// @ts-check
/** GAME-PACK 2 (RoP2) scripted CAMERA and CURSOR moves — pure, mutable-block
 * mirrors of the native routines in `libroomofprey2.arm32` (text VA == file
 * offset). Every routine works on one context:
 *
 *   ctx.cam  — the calloc'd camera block (`_iIDCamera`, Map_loadMap 0x60fa8
 *              `MC_knlCalloc(0x64)`), i.e. the VM's `camFx`:
 *                state   _iCameraState (Map_setCameraState 0x5c4a8 — a
 *                        separate global, GOT+0x7d4)
 *                camX/camY          [+0x14]/[+0x16] s16 live camera
 *                nextX/nextY        [+0x18]/[+0x1a] s16 smooth target (state 1)
 *                                   or pending delta (states 2/10/11)
 *                zoomX/zoomY        [+0x1c]/[+0x1e] s16 spotlight centre
 *                count              [+0x27] u8 (shared with every ramp)
 *                phase              [+0x28] u8 zoom phase
 *                effOn              [+0x2c] Map_isEffOn
 *                zoomHold           [+0x2e] the zoomed-in spotlight latch
 *                flashLight         [+0x2f] flashlight on (Map_setFlashLight)
 *                smoothSpeed        [+0x30] u8 px/frame for state 1 (calloc 0)
 *                zoomSpeed          [+0x31] u8 zoom-in hold frames
 *                zoomOutTarget      [+0x32] u8 (read s8)
 *                zoomRadius         [+0x34] s16 per-count spotlight radius
 *                flashRadius        [+0x38] s16 flashlight radius
 *                flashStep          [+0x3a] s8 flashlight ramp step
 *              and `cam.view`, the Map_initVar words [+0x0..+0x12, +0x20/+0x21]
 *              { dpX, dpY, showX, showY, showW, showH, maxCamX, maxCamY,
 *                scrollX, scrollY, mapW, mapH } (mapW/mapH = [_iIDMap]+0/+2).
 *   ctx.cur  — the cursor block (`_iIDCursor`, Cursor_loadRes 0x322c4
 *              `MC_knlCalloc(0x24)`): x/y [+0xa]/[+0xc], targetX/targetY
 *              [+0xe]/[+0x10], moving [+0x1f], step [+0x22] (s8), and the
 *              dead band minX/maxX/minY/maxY [+0x2]/[+0x4]/[+0x6]/[+0x8]
 *              (Cursor_initValue 0x31278-0x312d0).
 *   ctx.skip — `_eventManager+0x17` (the movie-skip byte every routine reads).
 *
 * Cursor_moveX/Y end with Cursor_checkMapEdge + Cursor_checkObject and
 * Cursor_moveCenter with Cursor_checkObject: those tails only re-derive the
 * edge / hover latches from the position, so they are left to the host (it
 * re-runs cursorRefreshRoP2 on the moved position). `_iCameraMoveType`
 * (GOT+0x7b4) is written only by Map_extern_init (0), so Cursor_moveX/Y's
 * mode-0 arm (Map_moveCameraX/Y) is the only reachable one.
 *
 * Verified frame by frame against the emulated guest (unicorn: the real
 * EventMgr_onFunctions case bodies + EventMgr_tickMovie arms) for every
 * corpus chunk that carries ops 1-8 — tests/rop2-parity-camera-moves.test.js.
 */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from './patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ dpX: number, dpY: number, showX: number, showY: number, showW: number, showH: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number, mapW: number, mapH: number }} Rop2CameraView
 * @typedef {{ camX: number, camY: number, dp?: { x?: number, y?: number } | null, showX: number, showY: number, showW: number, showH: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number, mapW: number, mapH: number, [key: string]: any }} Rop2CameraViewInput
 * @typedef {{ view: Rop2CameraView, camX: number, camY: number, nextX: number, nextY: number, zoomX: number, zoomY: number, phase: number, zoomHold: number, flashLight: number, smoothSpeed: number, zoomSpeed: number, zoomOutTarget: number, zoomRadius: number, flashRadius: number, flashStep: number, state?: number, count?: number, effOn?: number, [key: string]: any }} Rop2CamCells
 * @typedef {{ x: number, y: number, targetX: number, targetY: number, moving: number, step: number, recentered: boolean, minX: number, maxX: number, minY: number, maxY: number, [key: string]: any }} Rop2CursorBlock
 * @typedef {{ cam: Rop2CamCells, cur: Rop2CursorBlock, skip: boolean, policy?: Rop2Policy | null, [key: string]: any }} Rop2CameraCtx
 */

/**
 * @param {any} v value to sign-extend
 * @returns {number} signed 8-bit view of the low byte
 */
export const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {any} v value to sign-extend
 * @returns {number} signed 16-bit view of the low word
 */
export const s16 = (v) => ((v & 0xffff) << 16) >> 16;
/**
 * @param {any} v value to mask
 * @returns {number} low unsigned byte
 */
const u8 = (v) => v & 0xff;
/** __divsi3 (C truncation). The corpus never divides by zero (op6 n = 5,
 *  op8 speed 5/20); a zero divisor returns 0 by port convention.
 * @param {number} a dividend
 * @param {number} b divisor
 * @returns {number} truncating quotient (0 on a zero divisor)
 */
const idiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));

/** Map_initVar 0x5c334 words the camera routines read (a zero block when no
 *  map is loaded: every move is then clamped to 0).
 * @param {Rop2CameraViewInput | null} [view] Map_initVar words, or null for a zero block
 * @returns {Rop2CameraView} camera view words
 */
export function createCameraView(view = null) {
  if (!view) {
    return {
      dpX: 0, dpY: 0, showX: 0, showY: 0, showW: 0, showH: 0,
      maxCamX: 0, maxCamY: 0, scrollX: 0, scrollY: 0, mapW: 0, mapH: 0,
    };
  }
  return {
    dpX: view.dp?.x ?? 0,
    dpY: view.dp?.y ?? 50,
    showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
    maxCamX: view.maxCamX, maxCamY: view.maxCamY,
    scrollX: view.scrollX ? 1 : 0, scrollY: view.scrollY ? 1 : 0,
    mapW: view.mapW, mapH: view.mapH,
  };
}

/** The camera-move cells of a fresh calloc'd block (Map_loadMap 0x60fa8),
 *  camX/camY seeded by Map_initVar (0x5c3f0/0x5c468, 0x5c414/0x5c48c).
 * @param {Rop2CameraViewInput | null} [view] Map_initVar words, or null
 * @returns {Rop2CamCells} fresh camera-move cells
 */
export function createCameraMoveCells(view = null) {
  return {
    view: createCameraView(view),
    camX: view ? view.camX : 0,
    camY: view ? view.camY : 0,
    nextX: 0, nextY: 0,
    zoomX: 0, zoomY: 0,
    phase: 0,
    zoomHold: 0,
    flashLight: 0,
    smoothSpeed: 0,
    zoomSpeed: 0,
    zoomOutTarget: 0,
    zoomRadius: 0,
    flashRadius: 0,
    flashStep: 0,
  };
}

/** Cursor_initValue 0x3126c position half: the dead band
 *  (+2 = 40 0x31278, +4 = showW-40 0x312b0, +6 = 20 0x312b8, +8 =
 *  showH-20 0x312d0), Cursor_moveCenter(0) 0x312d4, [+0x1f] = 0 0x31308,
 *  [+0x22] = 5 0x31338.
 * @param {Rop2CamCells} cam camera-move cells
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {Rop2CursorBlock} fresh cursor block
 */
export function createCursorBlock(cam, policy = null) {
  const v = cam.view;
  const cur = {
    x: 0, y: 0, targetX: 0, targetY: 0, moving: 0, step: 5, recentered: false,
    minX: 40, maxX: s16(v.showW - 40), minY: 20, maxY: s16(v.showH - 20),
  };
  cursorMoveCenter({ cam, cur, skip: false, policy }, 0);
  cur.recentered = false; // Cursor_initValue @0x312ec resets cursor[+0x1e] = 100 after moveCenter(0)
  return cur;
}

/** Map_setCameraEffOff 0x5c4c8: [+0x2c] := 0, then Map_setCameraState(0).
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @returns {void}
 */
export function mapSetCameraEffOff(cam) {
  cam.effOn = 0;
  cam.state = 0;
}

/** Map_moveCameraX 0x5c580: only while [+0x20] scrolls; v = d + camX,
 *  v <= 0 → 0 (0x5c5b4), v < maxCamX → v (0x5c5d4), else maxCamX.
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @param {number} d camera delta in pixels
 * @returns {void}
 */
export function mapMoveCameraX(cam, d) {
  if (!cam.view.scrollX) return;
  const v = d + s16(cam.camX);
  if (v <= 0) cam.camX = 0;
  else if (v < s16(cam.view.maxCamX)) cam.camX = s16(v);
  else cam.camX = s16(cam.view.maxCamX);
}

/** Map_moveCameraY 0x5c5e8 ([+0x21] gate, 0x5c634 `addle`).
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @param {number} d camera delta in pixels
 * @returns {void}
 */
export function mapMoveCameraY(cam, d) {
  if (!cam.view.scrollY) return;
  const v = d + s16(cam.camY);
  if (v <= 0) cam.camY = 0;
  else if (v <= s16(cam.view.maxCamY)) cam.camY = s16(v);
  else cam.camY = s16(cam.view.maxCamY);
}

/** Map_setNextCameraXY 0x5c4f4: clamp the smooth target into
 *  [0, maxCam] per scrolling axis; a non-scrolling axis stores 0.
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @param {number} x smooth target X
 * @param {number} y smooth target Y
 * @returns {void}
 */
export function mapSetNextCameraXY(cam, x, y) {
  const v = cam.view;
  if (!v.scrollX) cam.nextX = 0;
  else if (x < 0) cam.nextX = 0;
  else if (x <= s16(v.maxCamX)) cam.nextX = s16(x);
  else cam.nextX = s16(v.maxCamX);
  if (!v.scrollY) cam.nextY = 0;
  else if (y < 0) cam.nextY = 0;
  else if (y <= s16(v.maxCamY)) cam.nextY = s16(y);
  else cam.nextY = s16(v.maxCamY);
}

/** Map_reviseCameraX/Y 0x5cf48/0x5cf88: clamp(v + off, 0, maxCam).
 * @param {number} v base value
 * @param {number} off offset
 * @param {number} max clamp maximum
 * @returns {number} clamped s16 value
 */
function mapReviseCamera(v, off, max) {
  const r = v + off;
  if (r < 0) return 0;
  return r <= s16(max) ? s16(r) : s16(max);
}

/** Map_setRadius 0x5c754: arg 2 → 50, 5 → 25, 10 → 20, 20 → 10 into
 *  [+0x34]; any other arg leaves it (the 0x5c7cc default arm).
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @param {number} n radius selector (2/5/10/20)
 * @returns {void}
 */
export function mapSetRadius(cam, n) {
  if (n === 2) cam.zoomRadius = 50;
  else if (n === 5) cam.zoomRadius = 25;
  else if (n === 10) cam.zoomRadius = 20;
  else if (n === 20) cam.zoomRadius = 10;
}

/** The focus point → camera origin shared by ops 1/2/3: Map_revise* of
 *  (x - (showW>>1), y - (showH>>1)) (0x5e3e4-0x5e410).
 * @param {Rop2CamCells} cam camera-move cells
 * @param {number} x focus X
 * @param {number} y focus Y
 * @returns {{ X: number, Y: number }} revised camera origin
 */
function focusOrigin(cam, x, y) {
  const v = cam.view;
  return {
    X: mapReviseCamera(x, -(s16(v.showW) >> 1), v.maxCamX),
    Y: mapReviseCamera(y, -(s16(v.showH) >> 1), v.maxCamY),
  };
}

/** Cursor_checkCursorInsideMap 0x305bc: the cursor sits inside the
 *  camera's dead band (an edge of the scroll range widens it to the show
 *  box), both bounds inclusive (Cursor_checkInside 0x3030c).
 * @param {Rop2CameraCtx} ctx camera/cursor context
 * @returns {boolean} true when the cursor sits inside the dead band
 */
export function cursorCheckInsideMap(ctx) {
  const { cam, cur } = ctx;
  const v = cam.view;
  const camX = s16(cam.camX);
  const camY = s16(cam.camY);
  const loX = camX !== 0 ? s16(cur.minX) : 0;
  const hiX = s16(v.maxCamX) === camX ? s16(v.showW) : s16(cur.maxX);
  const loY = camY !== 0 ? s16(cur.minY) : 0;
  const hiY = s16(v.maxCamY) === camY ? s16(v.showH) : s16(cur.maxY);
  const x = s16(cur.x);
  const y = s16(cur.y);
  if (x > hiX + camX || x < loX + camX) return false;
  return !(y > hiY + camY || y < loY + camY);
}

/** Cursor_moveCenter(check) 0x311d0: with check != 0 an inside cursor
 *  stays; else x = camX + DPX + (showW>>1), y = camY + DPY + (showH>>1)
 *  (0x31224/0x31254 — DP words, not the show origin).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number | boolean} check nonzero keeps an inside cursor
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {boolean} true when the cursor was re-centred
 */
export function cursorMoveCenter(ctx, check, opts = null) {
  const { cam, cur } = ctx;
  if (check && cursorCheckInsideMap(ctx)) return false;
  const v = cam.view;
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? ctx?.policy);
  cur.x = s16(cam.camX + v.dpX + (s16(v.showW) >> 1));
  // ORIGINAL-BUG P2-S05-R3-04 (gated under Approved ROP2-B17): Cursor_moveCenter @0x3124c-0x31254 adds screen-space DPY(50) into world cursor Y, placing the drawn cursor 50px below room center.
  const omitDpY = applyRoP2Patch(policy, 'ROP2-B17', 'Cursor_moveCenter:omit-dpy', {
    check: Boolean(check),
    camY: cam.camY,
    dpY: v.dpY,
    showH: v.showH,
  });
  cur.y = s16(cam.camY + (omitDpY ? 0 : v.dpY) + (s16(v.showH) >> 1));
  // ORIGINAL-BUG P2-S05-R3-01 (gated under Approved ROP2-B17): Cursor_moveCenter @0x311d0 tail-calls only Cursor_checkObject @0x306fc, preserving any prior cursor[+0x1e] edge across camera recentering.
  cur.recentered = !applyRoP2Patch(policy, 'ROP2-B17', 'Cursor_moveCenter:check-map-edge', {
    check: Boolean(check),
  });
  return true;
}

/** Cursor_moveX 0x316b0 (mode-0 camera arm): right of the dead band the
 *  camera scrolls first (0x31774), then x clamps to mapW-8 (0x3178c); in
 *  the band x += dx unclamped (0x316e8); leftwards the band test runs
 *  without the scroll gate and x clamps to >= 9 (0x31838).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} dx cursor delta X
 * @returns {void}
 */
export function cursorMoveX(ctx, dx) {
  const { cam, cur } = ctx;
  cur.recentered = false; // @0x316f4/0x316fc runs checkMapEdge + checkObject
  const v = cam.view;
  const clampRight = () => {
    if (s16(v.mapW) - 7 > dx + s16(cur.x)) cur.x = s16(cur.x + dx);
    else cur.x = s16(v.mapW - 8);
  };
  if (dx >= 0) {
    if (v.scrollX) {
      const rel = dx + s16(cur.x) - s16(cam.camX);
      if (rel > s16(cur.maxX)) {
        if ((cam.camX & 0xffff) !== (v.maxCamX & 0xffff)) mapMoveCameraX(cam, dx);
        clampRight();
      } else {
        cur.x = s16(cur.x + dx);
      }
    } else {
      clampRight();
    }
    return;
  }
  const rel = dx + s16(cur.x) - s16(cam.camX);
  if (rel < s16(cur.minX) && s16(cam.camX) !== 0) mapMoveCameraX(cam, dx);
  const x = s16(cur.x) + dx;
  cur.x = s16(x < 9 ? 9 : x);
}

/** Cursor_moveY 0x31364 — Cursor_moveX's Y twin: maxY [+8], minY [+6],
 *  clamp mapH-8 (0x31454) / >= 8 (0x314ec).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} dy cursor delta Y
 * @returns {void}
 */
export function cursorMoveY(ctx, dy) {
  const { cam, cur } = ctx;
  cur.recentered = false; // @0x313a8/0x313b0 runs checkMapEdge + checkObject
  const v = cam.view;
  const clampDown = () => {
    if (s16(v.mapH) - 7 > dy + s16(cur.y)) cur.y = s16(cur.y + dy);
    else cur.y = s16(v.mapH - 8);
  };
  if (dy >= 0) {
    if (v.scrollY) {
      const rel = dy + s16(cur.y) - s16(cam.camY);
      if (rel > s16(cur.maxY)) {
        if ((cam.camY & 0xffff) !== (v.maxCamY & 0xffff)) mapMoveCameraY(cam, dy);
        clampDown();
      } else {
        cur.y = s16(cur.y + dy);
      }
    } else {
      clampDown();
    }
    return;
  }
  const rel = dy + s16(cur.y) - s16(cam.camY);
  if (rel < s16(cur.minY) && s16(cam.camY) !== 0) mapMoveCameraY(cam, dy);
  const y = s16(cur.y) + dy;
  cur.y = s16(y < 8 ? 8 : y);
}

/** Cursor_moveDirectX/Y 0x32174/0x315cc: moveX/Y(s16(v - pos)).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} x target cursor X
 * @returns {void}
 */
export function cursorMoveDirectX(ctx, x) { cursorMoveX(ctx, s16(x - ctx.cur.x)); }
/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} y target cursor Y
 * @returns {void}
 */
export function cursorMoveDirectY(ctx, y) { cursorMoveY(ctx, s16(y - ctx.cur.y)); }

/** op1 — Map_setEvtDirectCamera 0x5e3c8 (via EventMgr_setMovePos 0x3b328):
 *  state 2 with the pending DELTA in [+0x18]/[+0x1a] and [+0x2c] = 1; under
 *  skip the move lands at once and the cursor re-centres (0x5e460).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} x focus X
 * @param {number} y focus Y
 * @returns {void}
 */
export function mapSetEvtDirectCamera(ctx, x, y) {
  const { cam } = ctx;
  const { X, Y } = focusOrigin(cam, x, y);
  if (!ctx.skip) {
    cam.state = 2; // @0x5e434
    cam.effOn = 1; // @0x5e448
    cam.nextY = s16(Y - cam.camY); // @0x5e454
    cam.nextX = s16(X - cam.camX); // @0x5e458
    return;
  }
  mapMoveCameraX(cam, s16(X - cam.camX));
  mapMoveCameraY(cam, s16(Y - cam.camY));
  cursorMoveCenter(ctx, 1);
}

/** op2 — Map_setEvtSmoothCamera 0x5e244: speed 2/5/10/20 → [+0x30] =
 *  20/10/5/2 px per frame (0x5e380/0x5e394/0x5e3a8/0x5e30c; any other
 *  speed keeps the stale byte), Map_setSmoothCamera → state 1 + the clamped
 *  target, [+0x2c] = 1. Skip: move at once + Cursor_moveCenter(1).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} x focus X
 * @param {number} y focus Y
 * @param {number} speed smooth speed selector
 * @returns {void}
 */
export function mapSetEvtSmoothCamera(ctx, x, y, speed) {
  const { cam } = ctx;
  const { X, Y } = focusOrigin(cam, x, y);
  if (!ctx.skip) {
    if (speed === 2) cam.smoothSpeed = 20;
    else if (speed === 5) cam.smoothSpeed = 10;
    else if (speed === 10) cam.smoothSpeed = 5;
    else if (speed === 20) cam.smoothSpeed = 2;
    cam.state = 1; // Map_setSmoothCamera @0x5c660
    mapSetNextCameraXY(cam, X, Y);
    cam.effOn = 1; // @0x5e33c
    return;
  }
  mapMoveCameraX(cam, s16(X - cam.camX));
  mapMoveCameraY(cam, s16(Y - cam.camY));
  cursorMoveCenter(ctx, 1);
}

/** op3 — Map_setZoomIn 0x5dfd8: spotlight centre [+0x1c]/[+0x1e] = (x, y)
 *  raw, camera delta to the revised origin, [+0x27] = 2, [+0x28] = 0,
 *  [+0x31] = speed, Map_setRadius(speed), state 11. Skip: move + [+0x2e] = 1
 *  + Cursor_moveCenter(1) (0x5e098-0x5e0dc).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} x spotlight centre X
 * @param {number} y spotlight centre Y
 * @param {number} speed zoom speed/radius selector
 * @returns {void}
 */
export function mapSetZoomIn(ctx, x, y, speed) {
  const { cam } = ctx;
  cam.zoomY = s16(y); // @0x5dffc
  cam.zoomX = s16(x); // @0x5e000
  const { X, Y } = focusOrigin(cam, x, y);
  if (!ctx.skip) {
    cam.phase = 0; // @0x5e054
    cam.effOn = 1; // @0x5e05c
    mapSetRadius(cam, speed); // @0x5e060
    cam.count = 2; // @0x5e078
    cam.nextX = s16(X - cam.camX); // @0x5e084
    cam.nextY = s16(Y - cam.camY); // @0x5e088
    cam.zoomSpeed = u8(speed); // @0x5e08c
    cam.state = 11; // @0x5e094
    return;
  }
  mapMoveCameraX(cam, s16(X - cam.camX));
  mapMoveCameraY(cam, s16(Y - cam.camY));
  cam.zoomHold = 1; // @0x5e0d4
  cursorMoveCenter(ctx, 1);
}

/** op4 — Map_setZoomOut 0x5c820: skip only drops the spotlight latch
 *  (0x5c854); else Map_setRadius(n), [+0x27] = 0, [+0x32] = n, [+0x2e] = 0,
 *  state 12, [+0x2c] = 1.
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} n zoom-out count/radius selector
 * @returns {void}
 */
export function mapSetZoomOut(ctx, n) {
  const { cam } = ctx;
  if (ctx.skip) { cam.zoomHold = 0; return; }
  mapSetRadius(cam, n);
  cam.count = 0; // @0x5c870
  cam.zoomOutTarget = u8(n); // @0x5c874
  cam.zoomHold = 0; // @0x5c878
  cam.state = 12; // @0x5c87c
  cam.effOn = 1; // @0x5c888
}

/** op5 — Map_setFlashLight 0x5ce64 (EventMgr_setParam1 case 5 0x3b14c,
 *  on = (byte == 1)): [+0x2f] = on, [+0x38] = 60.
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number | boolean} on flashlight on flag
 * @returns {void}
 */
export function mapSetFlashLight(ctx, on) {
  ctx.cam.flashLight = u8(on);
  ctx.cam.flashRadius = 60;
}

/** op6 — Map_setFlashLightZoom 0x5ce90: [+0x2f] = 1; skip snaps the radius
 *  (on ? 40 : 60); else [+0x27] = n, [+0x2c] = 1, [+0x3a] = (on ? -20 : 20)/n,
 *  state 17.
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number | boolean} on flashlight on flag
 * @param {number} n ramp frame count
 * @returns {void}
 */
export function mapSetFlashLightZoom(ctx, on, n) {
  const { cam } = ctx;
  cam.flashLight = 1; // @0x5ceb8
  if (ctx.skip) { cam.flashRadius = on ? 40 : 60; return; }
  cam.count = u8(n); // @0x5cee4
  cam.effOn = 1; // @0x5cee8
  cam.flashStep = s8(idiv(on ? -20 : 20, n)); // @0x5cef4/@0x5cf0c
  cam.state = 17; // @0x5cf04
}

/** op8 — Cursor_setNextMove(mode, x, y, speed) 0x31aa8: [+0x1f] = mode;
 *  mode 1 clamps the target into [9, mapW-8] x [8, mapH-8] (-999 passes),
 *  and the per-frame STEP [+0x22] = max(|dy|/speed, |dx|/speed) (speed is
 *  a frame count), then Map_setEffOn(1). Skip lands the move at once and
 *  clears both flags (0x31af4-0x31b48).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @param {number} mode cursor move mode
 * @param {number} x target X (-999 passes unclamped)
 * @param {number} y target Y (-999 passes unclamped)
 * @param {number} speed frame-count divisor for the step
 * @returns {void}
 */
export function cursorSetNextMove(ctx, mode, x, y, speed) {
  const { cam, cur } = ctx;
  const v = cam.view;
  cur.moving = u8(mode); // @0x31ad0
  if (mode === 1) {
    let sl;
    let tx = x;
    if (x === -999) sl = x;
    else if (x <= 8) { sl = 9; tx = 9; }
    else if (s16(v.mapW) - 7 > x) sl = x;
    else { tx = s16(v.mapW - 8); sl = tx; }
    let ty = y;
    if (y !== -999) {
      if (y <= 7) ty = 8;
      else if (!(s16(v.mapH) - 7 > y)) ty = s16(v.mapH - 8);
    }
    cur.targetX = s16(tx); // @0x31b98
    cur.targetY = s16(ty); // @0x31b9c
    cur.step = s8(speed); // @0x31ba0
    const adx = Math.abs(sl - s16(cur.x)); // UM_Abs @0x31ba8
    const ady = Math.abs(s16(cur.targetY) - s16(cur.y)); // @0x31bc0
    let a = idiv(s16(ady), speed);
    const b = idiv(s16(adx), speed);
    if (s16(a) < s16(b)) a = b; // @0x31bfc movlt
    cur.step = s8(a); // @0x31c04
    cam.effOn = 1; // Map_setEffOn(1) @0x31c0c
  }
  if (!ctx.skip) return;
  cursorMoveX(ctx, s16(cur.targetX - cur.x)); // @0x31b10
  cursorMoveY(ctx, s16(cur.targetY - cur.y)); // @0x31b2c
  cur.moving = 0; // @0x31b3c
  cam.effOn = 0; // Map_setEffOn(0) @0x31b48
}

/** Cursor_isCursorMoving 0x3022c: [+0x1f] == 1.
 * @param {Rop2CursorBlock} cur cursor block
 * @returns {boolean} true while a scripted cursor move is active
 */
export function cursorIsMoving(cur) { return cur.moving === 1; }

/** Cursor_procCursor 0x31918 — one scripted cursor frame (tickMovie cases
 *  7/8 0x3df90, movieSkip 0x3b5ec). X then Y step by min(|d|, [+0x22]);
 *  completion ([+0x1f] = 0, [camera+0x2c] = 0) only on a frame that STARTS
 *  on the target (0x3198c `tst r2,#1` — r2 is the skip byte after an X
 *  step). Skip lands the rest at once (0x31a24).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {boolean} true while the cursor move ran this frame
 */
export function cursorProcCursor(ctx) {
  const { cam, cur } = ctx;
  if (cur.moving !== 1) return false;
  const dx = s16(cur.targetX - cur.x);
  const dy = s16(cur.targetY - cur.y);
  if (ctx.skip) {
    cursorMoveX(ctx, dx);
    cursorMoveY(ctx, dy);
    cur.moving = 0;
    cam.effOn = 0;
    return true;
  }
  let flag = cur.moving;
  if (dx !== 0) {
    const step = s8(cur.step);
    if (Math.abs(dx) < step) cursorMoveX(ctx, dx);
    else cursorMoveX(ctx, dx > 0 ? step : -step);
    flag = 0; // r2 = r8 (the skip byte, 0 here) @0x31a1c
  }
  if (dy !== 0) {
    const step = s8(cur.step);
    if (Math.abs(dy) < step) cursorMoveY(ctx, dy);
    else cursorMoveY(ctx, dy > 0 ? step : -step);
    return true;
  }
  if (flag & 1) {
    cur.moving = 0; // @0x319a0
    cam.effOn = 0; // @0x319ac
  }
  return true;
}

/** Map_MoveGapXY 0x605d0: one smooth-camera step of [+0x30] px (a byte
 *  with bit 7 set means 5), the remainder when closer.
 * @param {Rop2CamCells} cam camera-move cells (mutated)
 * @param {number} dx camera delta X
 * @param {number} dy camera delta Y
 * @returns {void}
 */
export function mapMoveGapXY(cam, dx, dy) {
  let sp = u8(cam.smoothSpeed);
  if (sp & 0x80) sp = 5;
  sp = s8(sp);
  if (dx !== 0) {
    if (Math.abs(dx) < sp) mapMoveCameraX(cam, dx);
    else mapMoveCameraX(cam, dx > 0 ? sp : -sp);
  }
  if (dy !== 0) {
    if (Math.abs(dy) < sp) mapMoveCameraY(cam, dy);
    else mapMoveCameraY(cam, dy > 0 ? sp : -sp);
  }
}

/** The state-1/2 terminal 0x60bbc: a set [+0x2c] is cleared and the cursor
 *  re-centred when it left the dead band; then Map_setCameraState(0).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {void}
 */
function cameraMoveTerminal(ctx) {
  const { cam } = ctx;
  if (cam.effOn) {
    cam.effOn = 0; // @0x60bcc
    cursorMoveCenter(ctx, 1); // @0x60bd4
  }
  cam.state = 0; // @0x60be0
}

/**
 * The camera-MOVE arms of Map_procCamera 0x60698 (the switch 0x606c8):
 *   1  0x60be4 smooth — MoveGapXY toward [+0x18]/[+0x1a]; a frame that
 *      starts on the target runs the terminal (skip 0x60ec8: land + re-centre)
 *   2  0x60b98 direct — apply the delta, terminal (no skip arm)
 *   10/11 0x60a20 zoom-in — [+0x27] 2-frame lead-in whose first frame lands
 *      the camera (phase 0 0x60a90), a [+0x31]-frame spotlight squeeze
 *      (phase 1, drawn by Map_drawMap 0x5fcf8), then phase 2 latches
 *      [+0x2e] and ends (0x60d0c); skip 0x60ef0 jumps to phase 2
 *   12 0x609d0 zoom-out — [+0x27] counts up to s8 [+0x32]; reaching it
 *      drops [+0x2e] and ends (skip 0x60ea0 starts at the target)
 *   13 no-op (0x60700)
 *   17 0x60898 flashlight zoom — [+0x38] += s8 [+0x3a] clamped to
 *      [40, 60] while [+0x27] counts down; the 0-count frame snaps the end
 *      radius, ends, and still applies the step (0x608c4-0x60920)
 * Returns true when the state was one of these (the caller owns the rest).
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {boolean} true when the state was a handled move state
 */
/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {void}
 */
function procCameraMoveSmooth(ctx) {
  const { cam } = ctx;
  const dx = s16(cam.nextX - cam.camX);
  const dy = s16(cam.nextY - cam.camY);
  if (ctx.skip) {
    mapMoveCameraX(cam, dx);
    mapMoveCameraY(cam, dy);
    cursorMoveCenter(ctx, 1); // @0x60ee4
    cameraMoveTerminal(ctx);
    return;
  }
  if (((dx | dy) & 0xffff) === 0) cameraMoveTerminal(ctx); // @0x60c30
  else mapMoveGapXY(cam, dx, dy); // @0x60c48
}

/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {void}
 */
function procCameraMoveZoomIn(ctx) {
  const { cam } = ctx;
  if (ctx.skip) {
    mapMoveCameraX(cam, s16(cam.nextX)); // @0x60f00
    mapMoveCameraY(cam, s16(cam.nextY)); // @0x60f0c
    cam.phase = 2; // @0x60f18
  }
  let r6;
  const c = u8(cam.count);
  if (c === 0) {
    r6 = u8(cam.phase); // @0x60cf0
  } else {
    const n = u8(c - 1);
    cam.count = n; // @0x60a58
    r6 = u8(cam.phase);
    if (n === 0) {
      cam.count = r6 !== 0 ? 2 : u8(cam.zoomSpeed); // @0x60a6c-0x60a74
      if (r6 <= 1) { r6 += 1; cam.phase = r6; } // @0x60a7c-0x60a84
    }
  }
  if (r6 === 0) { // @0x60a90
    mapMoveCameraX(cam, s16(cam.nextX));
    mapMoveCameraY(cam, s16(cam.nextY));
    cam.nextY = 0; // @0x60aac
    cam.nextX = 0; // @0x60ab0
    return;
  }
  if (r6 === 2 && cam.effOn) { // @0x60cf8-0x60d08
    cam.zoomHold = 1; // @0x60d10
    cursorMoveCenter(ctx, 1); // @0x60d14
    mapSetCameraEffOff(cam); // @0x60d1c
  }
}

/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {void}
 */
function procCameraMoveZoomOut(ctx) {
  const { cam } = ctx;
  if (ctx.skip) cam.count = u8(cam.zoomOutTarget); // @0x60eb0
  let c = u8(cam.count);
  const t = s8(cam.zoomOutTarget);
  if (c < t) { c = u8(c + 1); cam.count = c; } // @0x609f8-0x60a04
  if (t === c) { // @0x60a08
    cam.zoomHold = 0; // @0x60a14
    mapSetCameraEffOff(cam); // @0x60a1c
  }
}

/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {void}
 */
function procCameraMoveFlash(ctx) {
  const { cam } = ctx;
  const c = ctx.skip ? 0 : u8(cam.count);
  if (ctx.skip) cam.count = 0; // @0x608bc
  if (c !== 0) {
    cam.count = u8(c - 1); // @0x60d5c
  } else {
    cam.flashRadius = s8(cam.flashStep) < 0 ? 40 : 60; // @0x608c4-0x608d8
    mapSetCameraEffOff(cam); // @0x608dc
  }
  const r = s16(s8(cam.flashStep) + (cam.flashRadius & 0xffff)); // @0x608f4
  if (s8(cam.flashStep) < 0) cam.flashRadius = r < 40 ? 40 : r; // @0x60f20
  else cam.flashRadius = r >= 60 ? 60 : r; // @0x60914
}

/**
 * @param {Rop2CameraCtx} ctx camera/cursor context (mutated)
 * @returns {boolean} true when the state was a handled move state
 */
export function procCameraMove(ctx) {
  const { cam } = ctx;
  switch (s8(cam.state)) {
    case 1:
      procCameraMoveSmooth(ctx);
      return true;
    case 2:
      mapMoveCameraX(cam, s16(cam.nextX)); // @0x60ba8
      mapMoveCameraY(cam, s16(cam.nextY)); // @0x60bb4
      cameraMoveTerminal(ctx);
      return true;
    case 10:
    case 11:
      procCameraMoveZoomIn(ctx);
      return true;
    case 12:
      procCameraMoveZoomOut(ctx);
      return true;
    case 13:
      return true;
    case 17:
      procCameraMoveFlash(ctx);
      return true;
    default:
      return false;
  }
}
