// @ts-check
/**
 * MiniGame body 2 / 3: the microscope (MiniGame_MicroScope* 0xaceb0-0xae1ec, touch arm 0xb219c).
 * State: +0x2dc focus step, +0x2dd..+0x2e1 pattern cells (3, 4, ., ., 9), +0x2df cell code (5 + variant), +0x2e2
 * view state, +0x2e3 sprite action, +0x2e4 pattern cursor, +0x2e5 variant (switch 800 / 801 / 802), +0x2e8 scroll
 * x, +0x2ec drag marker, +0x2ed..+0x2f0 the 4 pattern bytes, +0x2f2..+0x300 the two pan button boxes, +0x304 the
 * sprite resource (def 0x883, images 0x87d), +0x344 its frame byte.
 */
import { s8, s16 } from './memory.js';
import { ROD } from './rodata.js';
import { applyRoP4Patch } from '../patches/policy.js';

export const RES = 0x304;
export const FRAME = 0x344;

/** MiniGame_MicroScopeInitialize 0xae06c. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function initialize(mg) {
  const m = mg.m;
  const env = mg.env;
  m.w8(0x2dc, 0); m.w8(0x2e3, 0); m.w8(0x2e4, 0); m.w8(0x2e5, 0);
  if (env.getSwitchEvent(0x320) !== 0) m.w8(0x2e5, 0);
  else if (env.getSwitchEvent(0x321) !== 0) m.w8(0x2e5, 1);
  else if (env.getSwitchEvent(0x322) !== 0) m.w8(0x2e5, 2);
  const variant = m.u8(0x2e5);
  m.w8(0x2df, variant + 5);
  m.w8(0x2e0, 8);
  m.w8(0x2dd, 3); m.w8(0x2de, 4); m.w8(0x2e1, 9);
  m.w32(0x2e8, 0);
  m.copy(0x2ed, ROD.microPatterns[s8(variant)] ?? [0, 0, 0, 0]);
  m.w8(0x2e2, 0);
  m.w8(0x2ec, 0);
  mg.spInitAll(RES);
  mg.spLoad(RES, 0x883, 0x87d);
  m.w16(0x300, 0x1e); m.w16(0x2f6, 0x1e);
  m.w16(0x2f2, -100); m.w16(0x2f4, -14);
  m.w16(0x2f8, 0x1e); m.w16(0x2fa, 0x56);
  m.w16(0x2fc, -14); m.w16(0x2fe, 0x1e);
}

/** MiniGame_MicroScopeProcess 0xaceb0 (`bx lr`). */
/**
 * @param {any[]} _args
 * @returns {any}
 */
export function process(..._args) {}

/** MiniGame_MicroScopeFinalize 0xadfd0. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function finalize(mg) { mg.spFreeAll(RES); }

/** MiniGame_MicroScopeKeyProc 0xaceb4. */
/**
 * @param {any} mg
 * @param {any} key
 * @returns {any}
 */
export function keyProc(mg, key) {
  const m = mg.m;
  const env = mg.env;
  if (env.inGame && key === 0x40000) return;
  if (key === 0x1000) { // 0xacfc0: advance
    const idx = mg.idx;
    const limit = idx === 2 ? 2 : idx === 3 ? 3 : 0;
    const focus = m.u8(0x2dc);
    if (limit > s8(focus)) {
      m.w8(0x2dc, focus + 1);
      m.w8(0x2e3, m.u8(0x2e3) + 1);
      m.w8(0x2e2, m.u8(0x2e2) + 1);
      env.playSound(0x673, 1, 0);
    } else {
      m.w8(0x2e2, 0); m.w8(0x2dc, 0); m.w8(0x2e3, 0);
    }
  } else if (key === 0x2000 || key === 0x800) {
    const right = key === 0x2000;
    const state = m.s8(0x2e2);
    if (state === 2) {
      m.w32(0x2e8, m.s32(0x2e8) + (right ? 0x28 : -0x28));
      env.playSound(0x68c, 1, 0);
    } else if (state === 3) {
      if (m.u8(0x2dc) !== 3) return;
      let idx = m.u8(0x2e4);
      if (right) {
        if (s8(idx) > 3) { m.w8(0x2e4, 4); m.w8(0x2e3, m.u8(0x2e1)); env.playSound(0x68c, 1, 0); return; }
        idx = (idx + 1) & 0xff;
      } else if (s8(idx) > 0) {
        idx -= 1;
      } else {
        m.w8(0x2e4, 0);
        m.w8(0x2e3, m.u8(0x2dd));
        env.playSound(0x68c, 1, 0);
        return;
      }
      m.w8(0x2e4, idx);
      m.w8(0x2e3, m.u8(0x2dd + s8(idx)));
      env.playSound(0x68c, 1, 0);
    }
  }
}

/** The checkTouchPoint arm 0xb219c (touch pan buttons while the view state is 2 / 3). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  const m = mg.m;
  const t = env.touch;
  const c = mg.centre32();
  if (t.dragFlag !== 0) {
    if (env.touchIsMoveState()) {
      t.dragFlag = 0;
      if (!applyRoP4Patch(env?.patchPolicy, 'ROP4-B33', 'microscope.dropDeadDragFlag', {})) m.w8(0x2ec, 1);
      return;
    }
  }
  if (!env.touchIsReleaseState()) return;
  const state = m.u8(0x2e2);
  if (state - 2 >= 0 && state - 2 <= 1) {
    const cx = s16(c.x);
    const cy = s16(c.y);
    const rx = t.release.x;
    const ry = t.release.y;
    let x0 = cx + m.s16(0x2f2);
    let leftHit = false;
    if (!(rx < x0)) {
      x0 += m.s16(0x2f6);
      if (!(rx > x0)) {
        const y0 = cy + m.s16(0x2f4);
        if (!(ry < y0)) leftHit = ry <= y0 + m.s16(0x2f8);
      }
    }
    if (leftHit) { keyProc(mg, 0x800); env.touchInitAll(); return; }
    let x1 = cx + m.s16(0x2fa);
    let rightHit = false;
    if (!(rx < x1)) {
      x1 += m.s16(0x2fe);
      if (!(rx > x1)) {
        const y1 = cy + m.s16(0x2fc);
        if (!(ry < y1) && !(ry > y1 + m.s16(0x300))) rightHit = true;
      }
    }
    if (rightHit) { keyProc(mg, 0x2000); env.touchInitAll(); return; }
  }
  keyProc(mg, 0x1000);
  env.touchInitAll();
}

/** MiniGame_MicroScopeRender 0xadea8. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
export function render(mg, g) {
  const m = mg.m;
  const c = mg.centre();
  const img = mg.gbm(0);
  let scroll = m.s32(0x2e8);
  const max = img.w - 0xc8;
  if (scroll > max) { m.w32(0x2e8, max); scroll = max; } else if (scroll < 0) { m.w32(0x2e8, 0); scroll = 0; }
  g.drawEffectClip(img, c.x - 0x64, c.y - 0x64, 0xc8, img.h, scroll, 0, 100, 100, 0, 0xff, 0, 0, 9);
  m.w8(FRAME, m.u8(FRAME) + 1);
  mg.spDraw(g, RES, m.s8(0x2e3), 0, FRAME, c.x, c.y, 0x12, -1, -1);
}
