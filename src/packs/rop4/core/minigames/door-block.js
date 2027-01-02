// @ts-check
/**
 * MiniGame body 4: the door shutters (MiniGame_DoorBlock* 0xaccd8-0xaff54, touch arm 0xb2080).
 * State: +0x130 phase (0 boot, 1 play, 2 check, 3 slide, 4 reject, 5 won, 6 dead), +0x131 cursor, +0x132 last
 * window index, +0x134 cursor-flash frame (-1 idle), +0x135 flash direction, +0x136 solved count, +0x137 marker
 * (-1 none), +0x138 the 3 windows {type, orient}, +0x13e the 3 answer pairs {type, orient}, +0x144 reject
 * animation flag, +0x148 the sprite resource (def 0x880, images 0x87b), +0x188 its frame byte.
 */
import { s8 } from './memory.js';
import { rodS8 } from './rodata.js';
import { getActiveRoP4PatchPolicy } from '../patches/policy.js';

export const RES = 0x148;
export const FRAME = 0x188;

/** MiniGame_DoorBlockCreateRanNum 0xae840: fills buf[start..end) with UM_Rand(lo, hi), re-rolling repeats. */
/**
 * @param {any} mg
 * @param {any} buf
 * @param {any} start
 * @param {any} end
 * @param {any} lo
 * @param {any} hi
 * @returns {any}
 */
/**
 * @param {any} st
 * @returns {any}
 */
function scanRanRepeats(st) {
  const { buf, r8, mg, lo, hi } = st;
  let flag = 1;
  let r5 = 1;
  for (;;) {
    if (s8(buf[r8]) === s8(buf[r8 - r5])) { buf[r8] = mg.env.rand(lo, hi) & 0xff; flag = 0; }
    r5 = (r5 + 1) & 0xff;
    if (r8 < s8(r5)) break;
  }
  return flag;
}

/**
 * @param {any} st
 * @returns {any}
 */
function rerollRanRepeats(st) {
  for (;;) {
    const flag = scanRanRepeats(st);
    if (flag !== 0) break;
  }
}

/**
 * @param {any} mg
 * @param {any} buf
 * @param {any} start
 * @param {any} end
 * @param {any} lo
 * @param {any} hi
 * @returns {any}
 */
export function createRanNum(mg, buf, start, end, lo, hi) {
  if (start >= end) return;
  buf[start] = mg.env.rand(lo, hi) & 0xff;
  let r8 = s8((start & 0xff) + 1);
  if (end <= r8) return;
  for (;;) {
    buf[r8] = mg.env.rand(lo, hi) & 0xff;
    if (!(start === r8) && r8 > 0) rerollRanRepeats({ buf, r8, mg, lo, hi }); // 0xae8f0: re-roll while a previous element repeats
    r8 = s8((r8 + 1) & 0xff);
    if (!(end > r8)) return;
  }
}

/** MiniGame_DoorBlockInitialize 0xae944. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function initialize(mg) {
  const m = mg.m;
  const env = mg.env;
  m.w8(0x137, 0xff); m.w8(0x134, 0xff); m.w8(0x131, 0); m.w8(0x132, 2); m.w8(0x135, 0); m.w8(0x130, 0); m.w8(0x136, 0);
  mg.spLoad(RES, 0x880, 0x87b);
  m.w8(0x13e, 0); m.w8(0x13f, 1); m.w8(0x140, 1); m.w8(0x141, 0); m.w8(0x142, 2); m.w8(0x143, 1);
  const buf = [0, 0, 0];
  createRanNum(mg, buf, 0, 3, 0, 2);
  m.w8(0x13a, buf[1]); m.w8(0x13c, buf[2]); m.w8(0x138, buf[0]);
  m.w8(0x139, env.rand(0, 1));
  m.w8(0x13b, env.rand(0, 1));
  m.w8(0x13d, env.rand(0, 1));
}

/** MiniGame_DoorBlockFinalize 0xae048. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function finalize(mg) { mg.spFreeAll(RES); }

/** MiniGame_DoorBlockChange 0xaccd8: flips the orient of the window under the cursor (1 - v, 0 when v > 1 unsigned). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function change(mg) {
  const m = mg.m;
  const at = 0x138 + 2 * s8(m.u8(0x131)) + 1;
  const v = m.s8(at);
  m.w8(at, (v >>> 0) > 1 ? 0 : 1 - v); // rsbs r3,r3,#1 / movlo r3,#0
}

/** MiniGame_SetBlockIdx 0xac7dc: the matched window leaves the list, the later windows shift down. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function setBlockIdx(mg) {
  const m = mg.m;
  const w = m.u8(0x131);
  m.w8(0x130, 3);
  if (w === 0) {
    const o1 = m.u8(0x13b);
    const t1 = m.u8(0x13a);
    m.w8(0x139, o1);
    const o2 = m.u8(0x13d);
    const t2 = m.u8(0x13c);
    m.w8(0x13b, o2);
    m.w8(0x138, t1);
    m.w8(0x13a, t2);
    m.w8(0x13c, 0xff);
    m.w8(0x13d, 0xff);
    const r2 = m.u8(0x132);
    m.w8(0x131, w);
    m.w8(0x132, r2 - 1);
  } else if (s8(w) === 1) {
    m.w8(0x13b, m.u8(0x13d));
    m.w8(0x13a, m.u8(0x13c));
    m.w8(0x13c, 0xff);
    m.w8(0x13d, 0xff);
    const r3 = m.u8(0x132);
    m.w8(0x131, 0);
    m.w8(0x132, r3 - 1);
  } else {
    m.w8(0x138 + 2 * s8(w), 0xff);
    m.w8(0x139 + 2 * s8(w), 0xff);
    const r3 = m.u8(0x132);
    m.w8(0x131, 0);
    m.w8(0x132, r3 - 1);
  }
}

/** The door arm of MiniGame_CheckResult 0xac9f8. */
/**
 * @param {any} mg
 * @param {any} opts
 * @returns {any}
 */
export function checkResult(mg, opts) {
  const m = mg.m;
  const g = m.s8(0x136);
  const policy = opts?.patchPolicy ?? mg?.env?.patchPolicy ?? mg?.patchPolicy ?? getActiveRoP4PatchPolicy();
  const validateGap1 = g === 1 && policy?.isEnabled?.('ROP4-B05') === true;
  if (g !== 1 || validateGap1) {
    const w = s8(m.u8(0x131));
    const want = m.u8(0x138 + 2 * g + 6);
    const have = m.u8(0x138 + 2 * w);
    const typeMatch = have === want;
    const orientMatch = m.s8(0x138 + 2 * g + 7) === m.s8(0x138 + 2 * w + 1);
    if (validateGap1) {
      policy.patchFired({
        id: 'ROP4-B05',
        site: 'door-block.checkResult',
        detail: { g, w, have, want, matched: typeMatch && orientMatch },
      });
    }
    if (!typeMatch) { m.w8(0x130, 4); return 0; }
    if (!orientMatch) { m.w8(0x130, 4); return 0; }
  }
  setBlockIdx(mg);
  return 0;
}

/** MiniGame_DoorBlockKeyProc 0xad2bc. */
/**
 * @param {any} mg
 * @param {any} key
 * @returns {any}
 */
export function keyProc(mg, key) {
  const m = mg.m;
  const env = mg.env;
  if (env.inGame && key === 0x40000) return;
  if (key === 0x800 || key === 4) {
    m.w8(0x134, m.u8(0x134) + 1);
    const cur = m.u8(0x131);
    m.w8(0x135, 1);
    m.w8(0x131, s8(m.u8(0x132)) > s8(cur) ? cur + 1 : 0);
    env.playSound(0x67d, 1, 0);
  } else if (key === 0x2000 || key === 8) {
    const cur = m.u8(0x131);
    m.w8(0x134, m.u8(0x134) + 1);
    m.w8(0x135, 2);
    m.w8(0x131, s8(cur) <= 0 ? m.u8(0x132) : cur - 1);
    env.playSound(0x67d, 1, 0);
  } else if (key === 0x8000) {
    env.playSound(0x68c, 1, 0);
    change(mg);
  } else if (key === 0x1000 || key === 0x10) {
    m.w8(0x130, 2);
  }
}

/** MiniGame_DoorBlockProcess 0xafdc0. */
/**
 * @param {any} mg
 * @param {any} [opts]
 * @returns {any}
 */
export function process(mg, opts) {
  const m = mg.m;
  const env = mg.env;
  switch (m.s8(0x130)) {
    case 0: m.w8(0x130, 1); m.w8(0xd, 0); break;
    case 1: {
      const r3 = m.u8(0x134);
      if (r3 > 4) { m.w8(0x135, 0); m.w8(0x134, 0xff); } else m.w8(0x134, r3 + 1);
      break;
    }
    case 2: checkResult(mg, opts); break;
    case 3: {
      let r3 = m.u8(0x136);
      if (!(s8(r3) > 2)) {
        m.w8(0x137, m.u8(0x137) + 1);
        r3 = (r3 + 1) & 0xff;
        m.w8(0x136, r3);
      }
      m.w8(0x130, s8(r3) === 3 ? 5 : 1);
      env.playSound(0x66a, 1, 0);
      break;
    }
    case 4:
      m.w8(0x130, 1);
      m.w8(0x144, 1);
      env.playSound(0x656, 1, 0);
      break;
    case 5:
      m.w8(0xd, 1);
      finalize(mg);
      mg.result(mg.idx, true);
      env.playSound(0x66d, 1, 0);
      break;
    case 6:
      m.w8(0xd, 1);
      finalize(mg);
      mg.result(mg.idx, false);
      break;
    default: break;
  }
}

/** The checkTouchPoint arm 0xb2080 (four zones around the pad centre; submit / prev / next / flip). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  const t = env.touch;
  if (!env.touchIsReleaseState()) return;
  const c = mg.padCentre();
  const px = t.press.x;
  const py = t.press.y;
  if (px < 0 || py < 0) { env.touchInitAll(); return; }
  if (px > c.x - 0x2a && py > c.y + 7 && px <= c.x + 0x1a && py <= c.y + 0x55) keyProc(mg, 0x1000);
  else if (px >= c.x - 0x50 && py > c.y + 0x34 && px < c.x - 0x3c && py <= c.y + 0x4b) keyProc(mg, 0x800);
  else if (px > c.x + 0x42 && py > c.y + 0x34 && px <= c.x + 0x56 && py <= c.y + 0x4b) keyProc(mg, 0x2000);
  else if (px > c.x + 0xc && py > c.y + 0x52 && px <= c.x + 0x1e && py <= c.y + 0x61) keyProc(mg, 0x8000);
  env.touchInitAll();
}

/** The draw of the overlay under the shutters: [image index, dx, dy] by window type / orient (0xaef54-0xaf45c). */
/**
 * @param {any} type
 * @param {any} orient
 * @returns {any}
 */
function overlay(type, orient) {
  if (type === 1) return [0x13, -0x2c, 4];
  if (type === 2) return orient !== 0 ? [0x15, -0x28, 0x13] : [0x14, -0x28, 0x13];
  if (type === 0) return orient !== 0 ? [0x12, -0x2e, 3] : [0x11, -0x2d, 3];
  return null;
}

/**
 * @param {any} g
 * @param {any} img
 * @param {any} x
 * @param {any} y
 * @param {any} mode
 * @param {any} [anchor]
 * @returns {any}
 */
function doorFx(g, img, x, y, mode, anchor = 9) {
  return g.drawEffectClip(img, x, y, img.w, img.h, 0, 0, 100, 100, 0, 0xff, mode, 0, anchor);
}

/**
 * @param {any} st
 * @returns {any}
 */
function drawDoorArrows(st) {
  const { mg, g, m, cx, cy } = st;
  const t = m.u8(0x134);
  const dir = m.u8(0x135);
  const flash = (t & 0x80) === 0 || dir !== 0;
  const right = () => { const img = mg.gbm(0x10); if (img) doorFx(g, img, cx + 0x41, cy + 0x34, 4); };
  const left = () => { const img = mg.gbm(0xb); if (img) doorFx(g, img, cx - 0x51, cy + 0x34, 4); };
  if (!flash) {
    left();
    right();
    return;
  }
  if (s8(dir) === 1) {
    const img = mg.gbm(0xa);
    if (img) doorFx(g, img, cx - 0x56, cy + 0x2e, 4);
    right();
  } else if (s8(dir) === 2) {
    left();
    const img = mg.gbm(0xf);
    if (img) doorFx(g, img, cx + 0x3b, cy + 0x2e, 4);
  }
}

/**
 * @param {any} st
 * @returns {any}
 */
function drawDoorReject(st) {
  const { mg, g, m, env, w, cx } = st;
  if (m.u8(0x144) === 0) return;
  m.w8(FRAME, m.u8(FRAME) + 1);
  const wt = s8(m.u8(0x138 + 2 * w));
  const half = env.screen.h >> 1;
  const c16 = (cx << 16) >> 16;
  let at = null;
  if (wt === 1) at = [c16 - 3, half + 0x30, 0];
  else if (wt === 2) at = [c16 - 3, half + 0x36, 0];
  else if (wt === 0) {
    const o = m.s8(0x138 + 2 * w + 1);
    at = o !== 0 ? [c16 - 8, half + 0x2e, 0] : [c16 - 5, half + 0x2e, o];
  }
  if (at) mg.spDrawPlain(g, RES, at[2], at[2], FRAME, at[0], at[1], 9);
  const max = mg.spMaxFrame(RES, 0, 0);
  if ((m.u8(FRAME) << 24) >= (max << 24)) { m.w8(0x144, 0); m.w8(FRAME, 0xff); }
}

/** MiniGame_DoorBlockRender 0xaecd0. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
export function render(mg, g) {
  const m = mg.m;
  const env = mg.env;
  const cx = env.inGame ? mg.centre().x : (env.screen.w >> 1);
  const cy = env.inGame ? mg.centre().y : (env.screen.h >> 1);
  let img = mg.gbm(0xc);
  if (img) doorFx(g, img, cx, cy, 0, 0x12);
  img = mg.gbm(0xd);
  if (img) doorFx(g, img, cx - 0x78, cy - 0x78, 3);
  img = mg.gbm(0xe);
  if (img) doorFx(g, img, cx + 0x66, cy - 0x78, 3);
  const w = s8(m.u8(0x131));
  const type = m.s8(0x138 + 2 * w);
  const orient = m.s8(0x138 + 2 * w + 1);
  img = mg.gbm(orient + 2 * type);
  if (img) doorFx(g, img, cx + rodS8(0xe6ce4 + type), cy + rodS8(0xe6ce8 + type), 0);
  const ov = overlay(type, orient);
  if (ov) {
    img = mg.gbm(ov[0]);
    if (img) doorFx(g, img, cx + ov[1], cy + ov[2], 3);
  }
  // 0xaef68: the solved marker
  const marker = m.s8(0x137);
  if (marker >= 0) {
    img = mg.gbm(marker + 7);
    if (img) doorFx(g, img, cx - 0xa, cy - 0x57, 0);
  }
  // 0xaeff0: the arrows (idle pair, or the pressed one for the flash direction)
  drawDoorArrows({ mg, g, m, cx, cy });
  img = mg.gbm(6);
  if (img) doorFx(g, img, cx + 0xc, cy + 0x52, 0);
  // 0xaf090: the reject animation sprite
  drawDoorReject({ mg, g, m, env, w, cx });
}
