// @ts-check
/**
 * MiniGame body 7 / 8 / 9: the keypad (MiniGame_KeyPad* 0xacb44-0xb00b0, touch arm 0xb1e14).
 * State: +0xfb key flash frame (-1 idle), +0xfc key image cell, +0xfd pending key code (-1 none), +0xfe last wheel
 * key, +0xff mode (0 digit pad, 1 multi-tap wheel), +0x100 answer length, +0x101 answer (0x14, -1 filled),
 * +0x115 typed text (0x14, -1 filled), +0x129 tap count, +0x12a typed index, +0x12b phase (0 boot, 1 input,
 * 2 check, 3 won, 4 lost, 5 / 6 hold), +0x12c hold counter.
 */
import { s8 } from './memory.js';
import { ROD } from './rodata.js';
import { applyRoP4Patch } from '../patches/policy.js';

export const SWITCH_ANSWERS = ROD.keypadAnswers;
/**
 * @param {any} str
 * @returns {any}
 */
const bytesOf = (str) => (typeof str === 'string' ? Array.from(str, (c) => c.charCodeAt(0) & 0xff) : Array.from(str ?? []));

/** MiniGame_KeyPadSetting 0xae370. */
/**
 * @param {any} mg
 * @param {any} mode
 * @param {any} str
 * @returns {any}
 */
export function setting(mg, mode, str) {
  const m = mg.m;
  m.fill(0x101, 0x14, 0xff);
  m.fill(0x115, 0x14, 0xff);
  m.w8(0xff, mode);
  const b = bytesOf(str);
  m.w8(0x100, b.length);
  for (let i = 0; i < s8(b.length); i += 1) m.w8(0x101 + i, b[i]);
}

/** MiniGame_KeyPadInitialize 0xae3d8. */
/**
 * @param {any} mg
 * @param {any} str
 * @returns {any}
 */
export function initialize(mg, str) {
  const m = mg.m;
  m.w8(0x12a, 0); m.w8(0xfe, 0xff); m.w8(0xfb, 0xff); m.w8(0x129, 0); m.w8(0xfd, 0xff);
  const idx = mg.idx;
  setting(mg, idx === 9 || idx === 8 ? 0 : 1, str);
  m.w8(0x12b, 0);
}

/** The keypad arm of MiniGame_CheckResult 0xac970: the first [+0x100] typed chars equal the answer. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function checkResult(mg) {
  const m = mg.m;
  const len = m.s8(0x100);
  if (len <= 0) return 0;
  for (let i = 0; i < len; i += 1) if (m.u8(0x101 + i) !== m.u8(0x115 + i)) return 0;
  return 1;
}

/** MiniGame_KeyPadInputChar 0xacb44. */
/**
 * @param {any} mg
 * @param {any} ch
 * @returns {any}
 */
export function inputChar(mg, ch) {
  const m = mg.m;
  ch = s8(ch);
  if (m.s8(0xff) === 0) {
    const r3 = m.u8(0x12a);
    const at = 0x115 + s8(r3);
    if (ch === 0xb) m.w8(at, 0x2a);
    else if (ch === 0xc) m.w8(at, 0x23);
    else m.w8(at, ch + 0x30);
    m.w8(0x12a, r3 + 1);
    m.w8(0xfd, 0xff);
    return;
  }
  if (ch <= 1) return;
  if (ch > 9 && applyRoP4Patch(mg.env?.patchPolicy, 'ROP4-B31', 'keypad.mode1Bounds', { ch })) {
    m.w8(0xfd, 0xff);
    return;
  }
  const last = m.s8(0xfe);
  let r3; let r2; let ip;
  const advance = () => { r2 = (m.u8(0x12a) + 1) & 0xff; r3 = 0; ip = 0; m.w8(0x12a, r2); m.w8(0x129, 0); };
  if (last === -1) {
    r3 = m.u8(0x129); m.w8(0xfe, ch); r2 = m.u8(0x12a); ip = r3;
  } else if (ch === last) {
    r3 = m.u8(0x129);
    if ((ch === 7 || ch === 9) && s8(r3) > 3) advance();
    else if (!(ch === 7 || ch === 9) && s8(r3) > 2) advance();
    else { m.w8(0xfe, ch); r2 = m.u8(0x12a); ip = r3; }
  } else {
    r2 = (m.u8(0x12a) + 1) & 0xff;
    r3 = 0; ip = 0;
    m.w8(0xfe, ch); m.w8(0x12a, r2); m.w8(0x129, 0);
  }
  const base = ch <= 7 ? ch * 3 + 0x3b : ch * 3 + 0x3c;
  m.w8(0x115 + s8(r2), ip + base);
  m.w8(0x129, r3 + 1);
  m.w8(0xfd, 0xff);
}

const KEY_CELLS = new Map([
  [0x1000, [4, 5]], [0x8000, [7, 8]], [0x2000, [5, 6]], [0x4000, [6, 7]], [0x200, [1, 2]], [0x400, [2, 3]],
  [0x800, [3, 4]], [0x80, [0xa, 0]], [0x100, [0, 1]], [0x10000, [8, 9]], [0x20000, [9, 0xb]], [0x40000, [0xb, 0xc]],
]);

/** MiniGame_KeyPadKeyProc 0xad3ec. */
/**
 * @param {any} mg
 * @param {any} key
 * @returns {any}
 */
export function keyProc(mg, key) {
  const m = mg.m;
  const env = mg.env;
  if (m.s8(0xfb) !== -1) return;
  const cell = KEY_CELLS.get(key);
  if (cell) { m.w8(0xfc, cell[0]); m.w8(0xfd, cell[1]); }
  const r1 = m.s8(0xfd);
  m.w8(0xfb, 0);
  if (r1 <= 9) env.playSound(0x680 + r1, 1, 0);
  else if (r1 === 0xb) env.playSound(0x68b, 1, 0);
  else if (r1 === 0xc) env.playSound(0x68a, 1, 0);
  if (key === 0x80000) env.playSound(0x656, 1, 0);
}

/** MiniGame_KeyPadProcess 0xaff58. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function process(mg) {
  const m = mg.m;
  switch (m.s8(0x12b)) {
    case 0: m.w8(0x12b, 1); m.w8(0x12c, 0); m.w8(0xd, 0); break;
    case 1: {
      const r0 = checkResult(mg);
      const r1 = m.s8(0xfd);
      if (r0 !== 0) m.w8(0x12b, 5);
      if (r1 === -1) return;
      inputChar(mg, r1);
      break;
    }
    case 2:
      m.w8(0x12b, checkResult(mg) === 0 ? 4 : 3);
      break;
    case 3:
      m.w8(0xd, 1);
      mg.result(mg.idx, true);
      mg.env.playSound(0x673, 1, 0);
      break;
    case 4:
      m.w8(0xd, 1);
      mg.result(mg.idx, false);
      mg.env.playSound(0x67c, 1, 0);
      break;
    case 5: {
      const r3 = (m.u8(0x12c) + 1) & 0xff;
      m.w8(0x12c, r3);
      if (s8(r3) > 0xf) m.w8(0x12b, 3);
      break;
    }
    case 6: {
      const r3 = (m.u8(0x12c) + 1) & 0xff;
      m.w8(0x12c, r3);
      if (s8(r3) > 0xf) m.w8(0x12b, 4);
      break;
    }
    default: break;
  }
}

/** The checkTouchPoint arm 0xb1e14: the 3x4 pad around the centre (the centre is the GameFrame one in game, else the half screen). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  const m = mg.m;
  const t = env.touch;
  if (!env.touchIsReleaseState()) return;
  if (m.s8(0xfb) !== -1) return;
  const c = mg.padCentre();
  const px = t.press.x;
  const py = t.press.y;
  const done = () => env.touchInitAll();
  if (px < 0) return done();
  if (px <= c.x - 0x45) return done();
  if (px >= c.x + 0x47) return done();
  if (py < 0) return done();
  if (py <= c.y - 0x15) return done();
  if (py >= c.y + 0x5d) return done();
  const col = px > c.x + 0x1e ? 2 : px > c.x - 0x13 ? 1 : 0;
  let row;
  if (py > c.y + 0x43) row = 3; else if (py > c.y + 0x26) row = 2; else if (py > c.y + 8) row = 1; else row = 0;
  const n = 3 * row + col + 1;
  if (n < 0) return done();
  if (n <= 9) keyProc(mg, 1 << (n + 7));
  else if (n === 0xa) keyProc(mg, 0x20000);
  else if (n === 0xb) keyProc(mg, 0x80);
  else keyProc(mg, 0x40000);
  m.w8(0xfb, 0);
  return done();
}

/** MiniGame_KeyPadRender 0xaf688. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
export function render(mg, g) {
  const m = mg.m;
  const env = mg.env;
  const c = mg.padCentre();
  const bg = mg.gbm(0);
  if (bg) g.drawEffectClip(bg, c.x, c.y, bg.w, bg.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12);
  if (m.u8(0xfb) <= 4) {
    const fc = m.s8(0xfc);
    m.w8(0xfb, m.u8(0xfb) + 1);
    const img = mg.gbm(fc + 1);
    if (img) {
      const row = Math.trunc(fc / 3);
      const col = fc - 3 * row;
      g.drawEffectClip(img, c.x + ROD.keypadX[s8(col)], c.y + ROD.keypadY[s8(row)], img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
    }
  } else {
    const r3 = m.u8(0x100);
    const r2 = m.u8(0x12a);
    m.w8(0xfb, 0xff);
    if (r2 === r3 && m.u8(0x12b) === 1) m.w8(0x12b, 2);
  }
  const disp = mg.gbm(0xd);
  if (disp) g.drawEffectClip(disp, c.x - 0x56, c.y - 0x64, disp.w, disp.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
  const text = env.textFor(g);
  text.setColor(0);
  text.drawText(c.x - 0x50, c.y - 0x5a, mg.cString(0x115));
}
