// @ts-check
/** RoP4 world cursor: movement, edge scroll and touch mapping, transcribed from
 *  the shipped `Cursor::` code and replayed against the ORIGINAL ARM routines
 *  under Unicorn (tools/rop-audit/rop4-world-cpu.py cursor ->
 *  tests/fixtures/rop4-parity-world/cursor-vectors.json ->
 *  tests/rop4-parity-world.test.js).
 *
 *  The cursor is a world point (`[cursor+0xc]` X / `[cursor+0xe]` Y) in MAP
 *  coordinates; the screen position is `viewX + x - curX` (DrawMap offX,
 *  src/render/rop4/mapdraw.js). Touch maps the other way (`MoveTouchX
 *  0x6040c`: delta = x - viewX + curX - cursor.x, then `MoveX(delta, 1)`), so a
 *  tap/press WARPS the cursor to the finger (clamped), and a drag past the
 *  inner box scrolls the camera through the same `MoveX`/`MoveY` arms the d-pad
 *  uses (`MoveCameraX/Y 0xa7200/0xa724c` for the plain mode, the smooth/direct
 *  pixel setters for the scripted scroll modes).
 *
 *  Cells are kept in a 0x120-byte block (native storage widths); callers supply:
 *    fx    the camera cells (CAM4_CELLS names; moveCamera/setSmooth/setDirect
 *          mutate it exactly as the native callee does)
 *    map   { imgW, imgH }  ([map+6] / [map+8], u16 read through lsl/asr 16)
 *    env   { canMoveMap(dir) -> 0|1       EventMgr::CanMoveMap 0x7ddd8
 *            appTime() -> u32             GameImpl::getAppTime 0x97f68
 *            checkObject()                Cursor::CheckObject 0x5ea0c
 *            screen: { w, h }             GameImpl::getGraphics()+0x20/+0x24
 *            cvar: { jump, hold }         _cVar +0x28 (byte) / +0x2c (u32) }
 */
import {
  moveCameraX4, moveCameraY4, setSmoothCameraPixel4, setDirectCameraPixel4,
} from './camera.js';

/**
 * @param {any} v
 * @returns {any}
 */
const S8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
/**
 * @param {any} v
 * @returns {any}
 */
const S16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
/**
 * @param {any} v
 * @returns {any}
 */
const U16 = (v) => v & 0xffff;

export const CUR4_SIZE = 0x120;
/** Native cell offsets used by the movement code. */
export const CUR4 = Object.freeze({
  mode: 0x00, step: 0x01, band: 0x02, left: 0x04, right: 0x06, top: 0x08, bottom: 0x0a,
  x: 0x0c, y: 0x0e, type: 0x14, mot: 0x15, motB: 0x16, footPrev: 0x1c, bmot: 0x1d, dir: 0x1e,
  evt: 0x20, gate: 0x22, c23: 0x23, draw: 0x24, latch: 0x25, style: 0x26, c27: 0x27,
  art28: 0x28, accel: 0x10a,
});

export function createCursorBlock4() { return new Uint8Array(CUR4_SIZE); }

/**
 * @param {any} hex
 * @returns {any}
 */
export function cursor4FromHex(hex) {
  const b = createCursorBlock4();
  for (let i = 0; i < hex.length / 2; i += 1) b[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return b;
}
/**
 * @param {any} b
 * @param {any} bytes
 * @returns {any}
 */
export function cursor4ToHex(b, bytes = b.length) {
  let s = '';
  for (let i = 0; i < bytes; i += 1) s += b[i].toString(16).padStart(2, '0');
  return s;
}

/**
 * @param {any} b
 * @returns {any}
 */
const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
/**
 * @param {any} b
 * @param {any} o
 * @returns {any}
 */
export const cu8 = (b, o) => b[o];
/**
 * @param {any} b
 * @param {any} o
 * @returns {any}
 */
export const cs8 = (b, o) => S8(b[o]);
/**
 * @param {any} b
 * @param {any} o
 * @returns {any}
 */
export const cu16 = (b, o) => dv(b).getUint16(o, true);
/**
 * @param {any} b
 * @param {any} o
 * @returns {any}
 */
export const cs16 = (b, o) => dv(b).getInt16(o, true);
/**
 * @param {any} b
 * @param {any} o
 * @param {any} v
 * @returns {any}
 */
export const cw8 = (b, o, v) => { b[o] = v & 0xff; };
/**
 * @param {any} b
 * @param {any} o
 * @param {any} v
 * @returns {any}
 */
export const cw16 = (b, o, v) => { dv(b).setUint16(o, v & 0xffff, true); };

/** `Cursor::SetCursorMot(this, a1, a2, a3) 0x5e250`. */
/**
 * @param {any} c
 * @param {any} a1
 * @param {any} a2
 * @param {any} a3
 * @returns {any}
 */
export function setCursorMot4(c, a1, a2, a3) {
  let kind = a1 & 0xff;
  if (kind === 0x64) kind = cu8(c, CUR4.type); else cw8(c, CUR4.type, kind);
  if (kind === 2) kind = 1;
  cw8(c, CUR4.motB, a3);
  cw8(c, CUR4.mot, a2);
  const o = 0x68 + 0x48 * kind + 4;
  if (o < c.length) c[o] = 0;
}

/** `Cursor::ChangeFootCursor 0x5e2e8`. */
/**
 * @param {any} c
 * @returns {any}
 */
export function changeFootCursor4(c) {
  if (cu8(c, CUR4.footPrev) !== 0x64) return;
  const type = cs8(c, CUR4.type);
  if (type === 2) return;
  const mot = cu8(c, CUR4.mot);
  cw8(c, CUR4.footPrev, type);
  if (((mot - 2) >>> 0) <= 1) cw8(c, CUR4.bmot, mot);
  setCursorMot4(c, 2, 0, 0);
  const accel = cu8(c, CUR4.accel);
  cw8(c, CUR4.art28, 0);
  if (accel !== 0) cw8(c, CUR4.accel, 0);
}

/** `Cursor::SetBeforeCursor 0x5e5c8`. */
/**
 * @param {any} c
 * @returns {any}
 */
export function setBeforeCursor4(c) {
  if (cu8(c, CUR4.gate) !== 0x64) return; // GetCurCanMoveEdge != 0
  if (cs8(c, CUR4.type) === 1) {
    cw8(c, CUR4.bmot, 0x64); cw8(c, CUR4.footPrev, 0x64);
    return;
  }
  const foot = cu8(c, CUR4.footPrev);
  if (foot > 1) return;
  const bmot = cu8(c, CUR4.bmot);
  if (((bmot - 2) >>> 0) <= 1) setCursorMot4(c, foot, bmot, cu8(c, CUR4.dir));
  else setCursorMot4(c, foot, 0, 0);
  cw8(c, CUR4.bmot, 0x64); cw8(c, CUR4.footPrev, 0x64);
}

/** `Cursor::CheckMapEdge 0x5f254`: arms the edge-gate byte [+0x22]. */
/**
 * @param {any} c
 * @param {any} map
 * @param {any} env
 * @returns {any}
 */
export function checkMapEdge4(c, map, env) {
  const x = cs16(c, CUR4.x); const y = cs16(c, CUR4.y);
  if (env.canMoveMap(2) && x <= 0xf) { cw8(c, CUR4.gate, 2); changeFootCursor4(c); return; }
  if (env.canMoveMap(3) && x >= S16(map.imgW) - 0xf) { cw8(c, CUR4.gate, 3); changeFootCursor4(c); return; }
  if (env.canMoveMap(0) && y <= 0xf) { cw8(c, CUR4.gate, 0); changeFootCursor4(c); return; }
  if (env.canMoveMap(1) && y >= S16(map.imgH) - 0xf) { cw8(c, CUR4.gate, 1); changeFootCursor4(c); return; }
  cw8(c, CUR4.gate, 0x64);
  setBeforeCursor4(c);
}

// The two axes share one shape; `A` names the per-axis cells.
const AXIS_X = Object.freeze({
  pos: CUR4.x, lo: CUR4.left, hi: CUR4.right, floor: 8,
  scrollEn: 'scrollEnX', cur: 'curX', max: 'maxX', mapDim: 'imgW', screen: 'w',
  moveCam: moveCameraX4,
  /**
   * @param {any} fx
   * @param {any} v
   * @returns {any}
   */
  smooth: (fx, v) => setSmoothCameraPixel4(fx, v, 0),
  /**
   * @param {any} fx
   * @param {any} v
   * @returns {any}
   */
  direct: (fx, v) => setDirectCameraPixel4(fx, v, 0),
});
const AXIS_Y = Object.freeze({
  pos: CUR4.y, lo: CUR4.top, hi: CUR4.bottom, floor: 12,
  scrollEn: 'scrollEnY', cur: 'curY', max: 'maxY', mapDim: 'imgH', screen: 'h',
  moveCam: moveCameraY4,
  /**
   * @param {any} fx
   * @param {any} v
   * @returns {any}
   */
  smooth: (fx, v) => setSmoothCameraPixel4(fx, 0, v),
  /**
   * @param {any} fx
   * @param {any} v
   * @returns {any}
   */
  direct: (fx, v) => setDirectCameraPixel4(fx, 0, v),
});

/**
 * @param {any} st
 * @returns {any}
 */
function moveAxisPositiveOverflow(st) {
  const { c, fx, A, delta, pos, posRaw, mapDim, half, sum, flag } = st;
  let clampArm = S16(fx[A.max]) === S16(fx[A.cur]); // 0x5f944: nothing left to scroll
  let tail = false;
  if (!clampArm) {
    const mode = cs8(c, CUR4.mode);
    if (mode === 1) {
      A.smooth(fx, half); // 0x5fa48
      cw16(c, A.pos, mapDim - 9 > delta + pos ? posRaw + delta : mapDim - 10);
      tail = true;
    } else if (mode === 2) {
      A.direct(fx, half); // 0x5fa28
      tail = true; // cursor cell untouched
    } else if (mode === 0) {
      if (flag === 0) {
        A.moveCam(fx, delta); // 0x5fb00
        cw16(c, A.pos, mapDim - 9 > delta + pos ? posRaw + delta : mapDim - 10);
        tail = true;
      } else clampArm = true;
    } else tail = true; // other modes: straight to the tail 0x5f904
  }
  if (clampArm && !tail) cw16(c, A.pos, sum < mapDim - 9 ? posRaw + delta : mapDim - 10); // 0x5f974
}

/**
 * @param {any} st
 * @returns {any}
 */
function moveAxisPositive(st) {
  const { c, fx, A, delta, pos, posRaw, mapDim } = st;
  if (fx[A.scrollEn] === 0) {
    // 0x5f8c4: no scroll — clamp to the map edge
    cw16(c, A.pos, mapDim - 9 > pos + delta ? posRaw + delta : mapDim - 10);
    return;
  }
  const sum = pos + delta;
  const inner = sum - S16(fx[A.cur]);
  if (inner <= cs16(c, A.hi)) {
    cw16(c, A.pos, delta + posRaw); // 0x5f938: inside the inner box
    return;
  }
  moveAxisPositiveOverflow({ ...st, sum });
}

/**
 * @param {any} A
 * @param {any} v
 * @returns {any}
 */
function axisFloor(A, v) {
  return v < A.floor ? A.floor : v;
}

/**
 * @param {any} st
 * @returns {any}
 */
function moveAxisNegative(st) {
  const { c, fx, env, A, delta, pos, flag } = st;
  const sum = delta + pos;
  const curRaw = fx[A.cur] & 0xffff;
  const inner = sum - S16(curRaw);
  const lim = cs16(c, A.lo);
  if (inner >= lim || curRaw === 0) {
    cw16(c, A.pos, axisFloor(A, sum)); // 0x5fa18
    return;
  }
  const mode = cs8(c, CUR4.mode);
  if (mode === 1) {
    A.smooth(fx, -(env.screen[A.screen] >> 1)); // 0x5fac4
    cw16(c, A.pos, axisFloor(A, delta + pos));
  } else if (mode === 2) {
    A.direct(fx, -(env.screen[A.screen] >> 1)); // 0x5fa9c
  } else if (mode === 0) {
    if (flag !== 0) cw16(c, A.pos, axisFloor(A, sum));
    else {
      A.moveCam(fx, delta); // 0x5f9f8
      cw16(c, A.pos, axisFloor(A, delta + cs16(c, A.pos)));
    }
  }
}

/**
 * @param {any} st
 * @returns {any}
 */
function moveAxis(st) {
  const { c, map, env, A, delta } = st;
  if (delta === 0) return; // 0x5f8a4 beq: no scan, no edge check
  const posRaw = cu16(c, A.pos);
  const pos = S16(posRaw);
  const mapDim = S16(map[A.mapDim]);
  const half = (env.screen[A.screen] << 15) >> 16;
  const full = { ...st, posRaw, pos, mapDim, half };
  if (delta > 0) moveAxisPositive(full);
  else moveAxisNegative(full);
  checkMapEdge4(c, map, env); // 0x5f904
  env.checkObject();
}

/** `Cursor::MoveX(this, short delta, bool flag) 0x5f890`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} delta
 * @param {any} flag
 * @returns {any}
 */
export function moveX4(c, fx, map, env, delta, flag) { moveAxis({ c, fx, map, env, A: AXIS_X, delta: S16(delta), flag: flag ? 1 : 0 }); }
/** `Cursor::MoveY(this, short delta, bool flag) 0x5f558`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} delta
 * @param {any} flag
 * @returns {any}
 */
export function moveY4(c, fx, map, env, delta, flag) { moveAxis({ c, fx, map, env, A: AXIS_Y, delta: S16(delta), flag: flag ? 1 : 0 }); }

/**
 * @param {any} c
 * @returns {any}
 */
function clearLatch(c) { // 0x6041c-0x60430 (shared by MoveTouchX/Y/XY)
  if (cu8(c, CUR4.latch) !== 0 && cu8(c, CUR4.mot) !== 1) cw8(c, CUR4.latch, 0);
}

/** `Cursor::MoveTouchX(this, short x) 0x6040c`: 1 when the point is inside the
 *  room view's press band `[viewX, viewX + viewW - 9)`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} x
 * @returns {any}
 */
export function moveTouchX4(c, fx, map, env, x) {
  clearLatch(c);
  const vx = S16(fx.viewX);
  if (vx > x || vx + S16(fx.viewW) - 9 <= x) return 0;
  moveX4(c, fx, map, env, S16(x - cu16(c, CUR4.x) - U16(fx.viewX) + U16(fx.curX)), 1);
  return 1;
}

/** `Cursor::MoveTouchY(this, short y) 0x5f7dc`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} y
 * @returns {any}
 */
export function moveTouchY4(c, fx, map, env, y) {
  clearLatch(c);
  const vy = S16(fx.viewY);
  if (vy > y || vy + S16(fx.viewH) - 9 <= y) return 0;
  moveY4(c, fx, map, env, S16(y - cu16(c, CUR4.y) - U16(fx.viewY) + U16(fx.curY)), 1);
  return 1;
}

/** `Cursor::MoveTouchXY(this, x, y) 0x6030c`: the release step. The inclusive
 *  view rectangle gates each axis independently; 1 when either axis moved. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function moveTouchXY4(c, fx, map, env, x, y) {
  clearLatch(c);
  let ret = 0;
  const vx = S16(fx.viewX);
  if (!(vx > x) && x <= vx + S16(fx.viewW)) {
    moveX4(c, fx, map, env, S16(x - cu16(c, CUR4.x) - U16(fx.viewX) + U16(fx.curX)), 1);
    ret = 1;
  }
  const vy = S16(fx.viewY);
  if (vy > y || y > vy + S16(fx.viewH)) return ret;
  moveY4(c, fx, map, env, S16(y - cu16(c, CUR4.y) - U16(fx.viewY) + U16(fx.curY)), 1);
  return 1;
}

/** `Cursor::TouchCheckInsideGameFrame(x, y) 0x5e284`: the inclusive room view. */
/**
 * @param {any} fx
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function touchCheckInsideGameFrame4(fx, x, y) {
  const vx = S16(fx.viewX); const vy = S16(fx.viewY);
  return vx <= x && x <= vx + S16(fx.viewW) && vy <= y && y <= vy + S16(fx.viewH) ? 1 : 0;
}

/** `Cursor::MoveDirectX(this, x) 0x6004a8` / `MoveDirectY 0x5f878`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} x
 * @returns {any}
 */
export function moveDirectX4(c, fx, map, env, x) { moveX4(c, fx, map, env, S16(x - cu16(c, CUR4.x)), 0); }
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} y
 * @returns {any}
 */
export function moveDirectY4(c, fx, map, env, y) { moveY4(c, fx, map, env, S16(y - cu16(c, CUR4.y)), 0); }

/** `Cursor::CheckCursorInsideMap 0x5e4d0`: is the cursor inside the inner box
 *  (the box edge is the view edge where the camera cannot scroll further). */
/**
 * @param {any} c
 * @param {any} fx
 * @returns {any}
 */
export function checkCursorInsideMap4(c, fx) {
  const curX = S16(fx.curX); const curY = S16(fx.curY);
  const left = curX === 0 ? 0 : S16(cu16(c, CUR4.left));
  const right = S16(fx.maxX) !== curX ? S16(cu16(c, CUR4.right)) : S16(fx.viewW);
  const top = curY === 0 ? 0 : S16(cu16(c, CUR4.top));
  const bottom = (fx.curY & 0xffff) !== (fx.maxY & 0xffff) ? S16(cu16(c, CUR4.bottom)) : S16(fx.viewH);
  const x = cs16(c, CUR4.x); const y = cs16(c, CUR4.y);
  if (!(x <= right + curX && x >= left + curX)) return 0;
  return y <= bottom + curY && y >= top + curY ? 1 : 0;
}

/** `Cursor::MoveCenter(this, bool inside) 0x5efb4`: recentre on the camera view
 *  (flag 1 keeps the cursor when it is already inside the inner box). */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} env
 * @param {any} flag
 * @returns {any}
 */
export function moveCenter4(c, fx, env, flag) {
  if (flag && checkCursorInsideMap4(c, fx) !== 0) return;
  cw16(c, CUR4.x, U16(fx.frameX) + U16(fx.curX) + (S16(fx.viewW) >> 1));
  cw16(c, CUR4.y, U16(fx.frameY) + U16(fx.curY) + (S16(fx.viewH) >> 1));
  env.checkObject();
}

/** `Cursor::MoveAndCheck(this, signed char dir) 0x5feac`: one d-pad poll.
 *  dir 0 up / 1 down / 2 left / 3 right; a held key accelerates (6 px, then 9
 *  px after 500 ms with the accel mot), `_cVar+0x28` is the 40 px jump request. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} dir
 * @returns {any}
 */
export function moveAndCheck4(c, fx, map, env, dir) {
  if (cu8(c, CUR4.draw) === 0) return;
  if (cu8(c, CUR4.latch) !== 0) {
    if (cu8(c, CUR4.mot) === 1) return;
    cw8(c, CUR4.latch, 0);
  }
  if (dir < 0 || dir > 3) return;
  const horizontal = dir >= 2;
  const sign = dir === 0 || dir === 2 ? -1 : 1;
  /**
   * @param {any} d
   * @returns {any}
   */
  const move = (d) => (horizontal ? moveX4(c, fx, map, env, d, 0) : moveY4(c, fx, map, env, d, 0));
  const motB = dir;
  const cv = env.cvar;
  const finish = () => { cw8(c, CUR4.dir, dir); };
  if (cv.jump !== 0) { // 0x601d4 family
    move(sign * 0x28);
    // RIGHT passes (3,3); the others (3, dir) with LEFT's motB cell 2
    setCursorMot4(c, 0x64, 3, motB);
    cv.jump = 0;
    finish();
    return;
  }
  if (cv.hold === 0) { move(sign * 5); finish(); return; }
  /**
   * @param {any} t
   * @returns {any}
   */
  const over = (t) => ((t - cv.hold) >>> 0) > 0x1f4;
  if (over(env.appTime())) {
    if (cu8(c, CUR4.accel) === 0) {
      setCursorMot4(c, 0x64, 2, motB);
      cw8(c, CUR4.accel, 1);
    }
    move(sign * 9);
    finish();
    return;
  }
  if (over(env.appTime())) { finish(); return; } // second poll crossed 500 ms: no move (0x60168)
  move(sign * 6);
  finish();
}

/** `Cursor::InitValue(this) 0x5f02c`: the cursor constants, the inner scroll box
 *  derived from the LIVE room view, the centre, and the gate cells. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} env
 * @returns {any}
 */
export function cursorInitValue4(c, fx, env) {
  cw8(c, CUR4.band, 9);
  cw8(c, CUR4.step, 5);
  cw16(c, CUR4.left, 0x28);
  cw16(c, CUR4.top, 0x14);
  cw16(c, CUR4.right, U16(fx.viewW) - 0x28);
  cw16(c, CUR4.bottom, U16(fx.viewH) - 0x14);
  moveCenter4(c, fx, env, 0);
  setCursorMot4(c, 0, 0, 0);
  cw8(c, CUR4.gate, 0x64); cw8(c, CUR4.bmot, 0x64); cw8(c, CUR4.footPrev, 0x64);
  cw16(c, CUR4.evt, 0xffff);
  cw8(c, CUR4.c23, 0);
  cw8(c, CUR4.draw, 1); // SetShow(true) 0x5e3fc
  cw8(c, CUR4.style, 0);
  cw8(c, CUR4.c27, 5);
  cw16(c, 0x18, 0xffff);
  cw8(c, CUR4.latch, 0);
}
