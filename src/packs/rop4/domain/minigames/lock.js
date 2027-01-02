// @ts-check
/**
 * MiniGame body 10: the combination lock (MiniGame_Lock* 0xaccfc-0xafdb4, touch arm 0xb1d9c).
 * State: +0x198 phase (0 boot, 1 play, 2 won, 3 dead), +0x199 ones wheel 0..9, +0x19a spin sprite (-1 none, 0 up,
 * 1 down), +0x19b turn sprite (-1 none, 0 L, 1 R), +0x19c step counter, +0x19d decode flag, +0x19e started flag,
 * +0x19f group index, +0x1a0 group count, +0x1a1+3i the groups {letter, tens, ones}, +0x1b0 / +0x1f8 spin
 * sprites (defs 0x881 / 0x882) and +0x240 / +0x288 turn sprites (defs 0x886 / 0x887) (stride 0x48, frame byte at
 * res + 0x40), +0x2d0 turning flag, +0x2d1 wheel at the turn start, +0x2d2 turn frame, +0x2d3 direction ok.
 */
import { s8 } from './memory.js';
import { applyRoP4Patch } from '../patches/policy.js';

const SPIN = 0x1b0; // + 0x48 * k, frame at +0x40
const TURN = 0x240;

/**
 * @param {any} v
 * @returns {any}
 */
const tdiv10 = (v) => Math.trunc(v / 10);

/** MiniGame_LockSetPassword 0xae1f4. */
/**
 * @param {any} mg
 * @param {any} str
 * @returns {any}
 */
export function setPassword(mg, str) {
  const m = mg.m;
  const bytes = typeof str === 'string' ? Array.from(str, (c) => c.charCodeAt(0) & 0xff) : Array.from(str ?? []);
  const len = s8(bytes.length);
  const count = Math.trunc(len / 3);
  m.w8(0x1a0, count);
  const buf = new Array(12).fill(0xff);
  for (let i = 0; i < len && i < 12; i += 1) buf[i] = bytes[i];
  for (let i = 0, o = 0x1a1; i < count; i += 1, o += 3) {
    m.w8(o, buf[3 * i]);
    m.w8(o + 1, buf[3 * i + 1] - 0x30);
    m.w8(o + 2, buf[3 * i + 2] - 0x30);
  }
}

/** MiniGame_LockInitialize 0xae2a8. */
/**
 * @param {any} mg
 * @param {any} str
 * @returns {any}
 */
export function initialize(mg, str) {
  const m = mg.m;
  m.w8(0x19b, 0xff); m.w8(0x199, 0); m.w8(0x19a, 0xff); m.w8(0x19c, 0); m.w8(0x19f, 0); m.w8(0x198, 0);
  m.w8(0x2d1, 0); m.w8(0x2d2, 0); m.w8(0x2d3, 0); m.w8(0x19d, 0); m.w8(0x19e, 0); m.w8(0x2d0, 0);
  mg.spLoad(SPIN, 0x881, 0x87c);
  mg.spLoad(TURN, 0x886, 0x87c);
  mg.spLoad(SPIN + 0x48, 0x882, 0x87c);
  mg.spLoad(TURN + 0x48, 0x887, 0x87c);
  setPassword(mg, str);
}

/** MiniGame_LockFinalize 0xadff4. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function finalize(mg) {
  mg.spFreeAll(SPIN);
  mg.spFreeAll(TURN);
  mg.spFreeAll(SPIN + 0x48);
  mg.spFreeAll(TURN + 0x48);
}

/** MiniGame_LockDecoding 0xaccfc. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function decoding(mg) {
  const m = mg.m;
  m.w8(0x19e, 1);
  if (m.u8(0x19d) === 0) return;
  const r1 = m.u8(0x19f);
  const g3 = 3 * s8(r1);
  const letter = m.u8(0x1a1 + g3);
  const d1 = m.s8(0x1a2 + g3);
  const d2 = m.s8(0x1a3 + g3);
  const fail = () => { m.w8(0x19d, 0); };
  const reset = () => { m.w8(0x19e, 0); m.w8(0x19c, 0); m.w8(0x19f, 0); m.w8(0x19d, 0); };
  /**
   * @param {any} want
   * @returns {any}
   */
  const check = (want) => {
    if (want === 'L') { if (m.s8(0x19a) !== 0) return reset(); } else if (m.u8(0x19a) !== 1) return reset();
    const cnt = m.s8(0x19c);
    if (d1 !== s8(tdiv10(cnt))) return fail();
    const ones = m.s8(0x199);
    if (d2 !== s8(ones - 10 * tdiv10(ones))) return fail();
    const next = (r1 + 1) & 0xff;
    const count = m.u8(0x1a0);
    m.w8(0x19a, 0xff);
    m.w8(0x19c, 0);
    m.w8(0x19f, next);
    if (s8(count) > s8(next)) return fail();
    m.w8(0x198, 2);
    return fail();
  };
  if (letter === 0x4c) check('L');
  else if (letter === 0x52) check('R');
  else fail();
}

/** MiniGame_LockKeyProc 0xad0a4. */
/**
 * @param {any} mg
 * @param {any} key
 * @returns {any}
 */
export function keyProc(mg, key) {
  const m = mg.m;
  const env = mg.env;
  if (env.inGame && key === 0x40000) return;
  if (key === 0x2000) { // digit down
    if (m.u8(0x2d0) !== 0) return;
    env.playSound(0x66a, 1, 0);
    let r3 = m.u8(0x199);
    const r2 = m.u8(0x19e);
    r3 = s8(r3) > 0 ? r3 - 1 : 9;
    m.w8(0x199, r3);
    m.w8(0x19a, 1);
    if (r2 === 0) return;
    m.w8(0x19d, 1);
    m.w8(0x19c, m.u8(0x19c) + 1);
  } else if (key === 0x4000) { // turn left
    if (m.u8(0x2d0) !== 0) return;
    env.playSound(0x67d, 1, 0);
    const r3 = m.u8(0x19f);
    m.w8(0x2d1, m.u8(0x199));
    m.w8(0x19b, 0);
    m.w8(0x2d0, 1);
    m.w8(0x2d2, 0);
    if (m.u8(0x1a1 + 3 * s8(r3)) === 0x4c) m.w8(0x2d3, 1);
  } else if (key === 0x10000) { // turn right
    if (m.u8(0x2d0) !== 0) return;
    env.playSound(0x67d, 1, 0);
    const r2 = m.u8(0x19f);
    m.w8(0x2d1, m.u8(0x199));
    m.w8(0x2d2, 0);
    m.w8(0x2d0, 1);
    m.w8(0x19b, 1);
    if (m.u8(0x1a1 + 3 * s8(r2)) === 0x52) m.w8(0x2d3, 1);
  } else if (key === 0x800) { // digit up
    if (m.u8(0x2d0) !== 0) return;
    env.playSound(0x66a, 1, 0);
    let r3 = m.u8(0x19e);
    let r2;
    if (r3 !== 0) r2 = m.u8(0x199);
    else {
      r2 = m.u8(0x199);
      if (r2 === 0) { r3 = 1; m.w8(0x19e, 1); }
    }
    r2 = s8(r2) <= 8 ? r2 + 1 : 0;
    m.w8(0x199, r2);
    m.w8(0x19a, 0);
    if (r3 === 0) return;
    m.w8(0x19d, 1);
    m.w8(0x19c, m.u8(0x19c) + 1);
  }
}

/** MiniGame_LockProcess 0xafc54. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function process(mg) {
  const m = mg.m;
  switch (m.s8(0x198)) {
    case 0: m.w8(0x198, 1); m.w8(0xd, 0); break;
    case 1:
      if (m.u8(0x2d0) === 0) { decoding(mg); break; }
      if (m.u8(0x2d2) !== 0xa) break;
      {
        const dirOk = m.u8(0x2d3);
        m.w8(0x2d0, 0);
        const cnt = m.u8(0x19c);
        const reset = () => { m.w8(0x19e, 0); m.w8(0x19a, 0xff); m.w8(0x2d2, 0); m.w8(0x19c, 0); m.w8(0x19f, 0); };
        if (dirOk === 0) { reset(); break; }
        const g3 = 3 * s8(m.u8(0x19f));
        const d1 = m.u8(0x1a2 + g3);
        if (s8(tdiv10(s8(cnt))) >= s8(d1)) { reset(); break; }
        m.w8(0x2d3, 0);
        m.w8(0x19c, cnt + 10);
      }
      break;
    case 2:
      mg.env.playSound(0x66d, 1, 0);
      m.w8(0xd, 1);
      mg.result(mg.idx, true);
      break;
    case 3:
      m.w8(0xd, 1);
      mg.result(mg.idx, false);
      break;
    default: break;
  }
}

/** The checkTouchPoint arm 0xb1d9c: arrows (zones A / B) and turn buttons (zones C / D) around the GameFrame centre. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  const m = mg.m;
  const t = env.touch;
  if (t.dragFlag !== 0 && env.touchIsMoveState()) {
    t.dragFlag = 0;
    if (applyRoP4Patch(env?.patchPolicy, 'ROP4-B33', 'lock.swipeDragArm', {})) m.w8(0x2ec, 1);
    return;
  }
  if (!env.touchIsReleaseState()) return;
  const c = mg.centre32();
  const px = t.press.x;
  const py = t.press.y;
  if (m.u8(0x2ec) !== 0) { // drag mode 0xb1ddc
    const d = t.drag.x - t.dragStart.x;
    if (d < 0) keyProc(mg, 0x800);
    else if (d > 0) keyProc(mg, 0x2000);
    m.w8(0x2ec, 0);
    env.touchInitAll();
    return;
  }
  if (!(c.x - 0x44 > px) && !(c.y + 0x27 >= py) && px < c.x - 0x20 && py <= c.y + 0x48) keyProc(mg, 0x800);
  else if (px > c.x + 0x20 && !(c.y + 0x27 >= py) && !(px > c.x + 0x44) && py <= c.y + 0x48) keyProc(mg, 0x2000);
  else if (!(px < c.x - 0x72) && !(c.y + 0x50 >= py) && px < c.x - 0x4b && py <= c.y + 0x73) keyProc(mg, 0x4000);
  else if (px > c.x + 0x4d && !(c.y + 0x50 >= py) && !(px > c.x + 0x74) && !(py > c.y + 0x73)) keyProc(mg, 0x10000);
  env.touchInitAll();
}

/** MiniGame_LockRender 0xae45c. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
export function render(mg, g) {
  const m = mg.m;
  const c = mg.centre();
  const bg = mg.gbm(0xa);
  if (bg) g.drawEffectClip(bg, c.x, c.y, bg.w, bg.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12);
  if (m.u8(0x2d0) === 0) {
    const img = mg.gbm(m.s8(0x199));
    if (img) g.drawEffectClip(img, c.x - 0x42, c.y - 0x27, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
  } else {
    const n = m.s8(0x2d1) + m.s8(0x2d2);
    const img = mg.gbm((n - 10 * tdiv10(n)) << 16 >> 16);
    if (img) g.drawEffectClip(img, c.x - 0x42, c.y - 0x27, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
    const f = m.u8(0x2d2);
    if (s8(f) <= 9) m.w8(0x2d2, f + 1);
  }
  const a = m.s8(0x19a);
  if (a !== -1) {
    const res = SPIN + 0x48 * a;
    m.w8(res + 0x40, m.u8(res + 0x40) + 1);
    mg.spDraw(g, res, 0, 0, res + 0x40, c.x, c.y, 0x12, 2, -1);
    const max = mg.spMaxFrame(res, 0, 0);
    if ((max << 24) <= (m.u8(res + 0x40) << 24)) m.w8(0x19a, 0xff);
  }
  const b = m.s8(0x19b);
  if (b !== -1) {
    const res = TURN + 0x48 * b;
    m.w8(res + 0x40, m.u8(res + 0x40) + 1);
    mg.spDraw(g, res, 0, 0, res + 0x40, c.x, c.y + 0x32, 0x12, 2, -1);
    const max = mg.spMaxFrame(res, 0, 0);
    if ((max << 24) <= (m.u8(res + 0x40) << 24)) m.w8(0x19b, 0xff);
  }
}
