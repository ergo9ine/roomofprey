// @ts-check
/** RoP4 scripted cursor moves: `Cursor::SetNextMove 0x5fc90` (mode 1) and `Cursor::ProcEvtCursor 0x5fb14`,
 *  the machine behind the function ops 11 (move to an s16 pair) and 12 (move to an event object) —
 *  `EventMgr::SetMovePos 0x88a74` slot 0x88bd4 `bl SetNextMove(cursor, 1, x, y, s8 dur)` 0x88c00 —
 *  and the `[cursor+0x23]` busy byte `Cursor::IsCursorMoving 0x5e3e8` (`ldrb [+0x23]; == 1`) the
 *  `EventMgr::TickMovie` hold arm 0x87120 and `MovieSkip` slot 0x869ac read.
 *
 *  Cells (cursor block, cursormove4.js `CUR4`): +0xc/+0xe the cursor, +0x10/+0x12 the target, +0x23 the busy
 *  byte, +0x27 the per-frame step (SetNextMove REPLACES the duration argument with the pixel step:
 *  `max(|dx|/dur, |dy|/dur)` where an axis already within `dur` px keeps its own distance).
 *
 *  Replayed bit-for-bit against the guest's own routines by tools/rop-audit/rop4-vm-cpu.py `curs`
 *  (tests/fixtures/rop4-parity-vm/curs-vectors.json, tests/rop4-parity-vm.test.js). Pure: no DOM.
 */
import { CUR4, cu8, cs16, cu16, cw8, cw16, moveX4, moveY4 } from './cursor-move.js';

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

/** Native cells the machine owns. */
export const CURS4 = Object.freeze({ targetX: 0x10, targetY: 0x12, busy: 0x23, step: 0x27 });

/** `Cursor::IsCursorMoving 0x5e3e8`. */
/**
 * @param {any} c
 * @returns {any}
 */
export function isCursorMoving4(c) { return cu8(c, CURS4.busy) === 1; }

/** `__aeabi_idiv` (truncating); a zero divisor is routed through `__aeabi_idiv0` (returns 0). */
/**
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
const idiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));

/**
 * `Cursor::SetNextMove(this, mode = 1, x, y, step) 0x5fc90` (the only mode the script ops use; `r1`
 * is the constant 1 at 0x88bf4). `map` = { imgW, imgH } (the Map object `[map+6]` / `[map+8]`),
 * `fx` the camera cells (SetEffOn = `strb [cam,#0xc1]`), `skip` = `[evmgr+#0x7c5]`.
 */
/**
 * @param {any[]} args
 * @returns {any}
 */
export function setNextMove4(...args) {
  const [c, fx, map, env, x, y, step, skip] = args;
  cw8(c, CURS4.busy, 1); // 0x5fc98
  const st = S8(step);
  let tx = S16(x);
  let ty = S16(y);
  // 0x5fd20-0x5fd68: x = -999 keeps the value, x <= 7 -> 8, x >= imgW - 9 -> imgW - 10
  if (tx !== -999) {
    if (tx <= 7) tx = 8;
    else if (S16(map.imgW) - 9 <= tx) tx = S16(U16(map.imgW) - 10);
  }
  // 0x5fd6c-0x5fda8: y = -999 keeps the value, y <= 11 -> 12, y >= imgH - 9 -> imgH - 10
  if (ty !== -999) {
    if (ty <= 11) ty = 12;
    else if (S16(map.imgH) - 9 <= ty) ty = S16(U16(map.imgH) - 10);
  }
  cw16(c, CURS4.targetX, tx); // 0x5fdb4
  cw16(c, CURS4.targetY, ty); // 0x5fdb8
  cw8(c, CURS4.step, st); // 0x5fdc0 (replaced below)
  // 0x5fdc4-0x5fe68: the frame step
  const adx = Math.abs(tx - cs16(c, 0xc));
  const ady = Math.abs(ty - cs16(c, 0xe));
  let sx = U16(adx);
  if (S16(sx) > st) sx = U16(idiv(Math.abs(tx - cs16(c, 0xc)), st)); // 0x5fe6c
  let sy = U16(ady);
  if (S16(sy) > st) sy = U16(idiv(Math.abs(ty - cs16(c, 0xe)), st)); // 0x5fe44
  const frames = S16(sx) > S16(sy) ? sx & 0xff : sy & 0xff; // 0x5fe0c-0x5fe20
  cw8(c, CURS4.step, frames);
  fx.effOn = 1; // Camera::SetEffOn(true) 0x5fe2c
  if (!skip) return; // 0x5fcbc: only a skipping run jumps
  // 0x5fccc-0x5fd1c: skip -> straight to the target
  moveX4(c, fx, map, env, S16(cu16(c, CURS4.targetX) - cu16(c, 0xc)), 0);
  moveY4(c, fx, map, env, S16(cu16(c, CURS4.targetY) - cu16(c, 0xe)), 0);
  cw8(c, CURS4.busy, 0);
  fx.effOn = 0; // SetEffOn(false) 0x5fd1c
}

/** `Cursor::ProcEvtCursor(this) 0x5fb14`: one frame of the glide (a skip jumps to the target). */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} map
 * @param {any} env
 * @param {any} skip
 * @returns {any}
 */
export function procEvtCursor4(c, fx, map, env, skip) {
  if (cu8(c, CURS4.busy) !== 1) return; // 0x5fb24
  const dx = U16(cu16(c, CURS4.targetX) - cu16(c, 0xc));
  const dy = U16(cu16(c, CURS4.targetY) - cu16(c, 0xe));
  if (skip) { // 0x5fc0c-0x5fc40
    moveX4(c, fx, map, env, S16(dx), 0);
    moveY4(c, fx, map, env, S16(dy), 0);
    cw8(c, CURS4.busy, 0);
    fx.effOn = 0;
    return;
  }
  let xMoved = false;
  if (dx !== 0) { // 0x5fbd4
    const sx = S16(dx);
    const st = S8(cu8(c, CURS4.step));
    if (Math.abs(sx) < st) moveX4(c, fx, map, env, sx, 0); // 0x5fc70
    else moveX4(c, fx, map, env, sx <= 0 ? -st : st, 0); // 0x5fbf4-0x5fc00
    xMoved = true;
  }
  if (dy !== 0) { // 0x5fba0 (tail call: the frame ends here)
    const sy = S16(dy);
    const st = S8(cu8(c, CURS4.step));
    if (Math.abs(sy) < st) moveY4(c, fx, map, env, sy, 0); // 0x5fc5c
    else moveY4(c, fx, map, env, sy <= 0 ? -st : st, 0); // 0x5fc48 / 0x5fbc4
    return;
  }
  if (xMoved) return; // 0x5fb84 `tst r3,#1` with r3 := the skip flag (0) -> 0x5fc44
  cw8(c, CURS4.busy, 0); // arrival (a frame with nothing left to move): 0x5fb90
  fx.effOn = 0; // 0x5fb98
}

export { CUR4 };
