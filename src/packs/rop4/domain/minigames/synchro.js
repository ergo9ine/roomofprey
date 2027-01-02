// @ts-check
/**
 * MiniGame body 5 / 6: the synchro memory game (MiniGame_Synchro* 0xaeb0c-0xb1c40, touch arm 0xb1f44).
 * State: +0x48 phase (0 intro, 1 show the digits, 2 input, 3 round won, 4 lost), +0x49 round, +0x4a show index,
 * +0x4b phase frame counter, +0x4c the answer digits (30, -1 filled), +0x6a input-phase flag, +0x6b the digit count,
 * +0x6c entered count, +0x6d entered digits (30, -1 filled), +0x8c last key (-9999 idle), +0x90 key flash frame,
 * +0x98 show-timer start, +0xa0 idle gauge phase, +0xa8 idle-timer start, +0xb0 its elapsed, +0xb8 lives,
 * +0xc0 / +0xc8 / +0xc9 the "light the next number" timer / state / frame, +0xca hint flag, +0xcb clock-running flag,
 * +0xd0 / +0xd8 / +0xe0 the elapsed / total / base play times (64-bit ms), +0x34c / +0x350 the record popup.
 * The GameData save block is read through `env.gameData` (the 0x1840-based record: +0x18 flag, +0x25 / +0x26
 * rounds, +0x28 / +0x30 best-time pairs).
 */
import { s8 } from './memory.js';
import { rodS8 } from './rodata.js';
import { applyRoP4Patch } from '../patches/policy.js';

const BASE = 0xe6c74;
/** The 0x15752618 sentinel `ldr r2,[pc,#0x1b8]` 0xb0654 (no best time yet). */
export const NO_RECORD = 0x15752618;
const IDLE_KEY = (~0x2700) - 0xe; // mvn r3,#0x2700 / sub r3,r3,#0xe 0xaec28

/**
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
const tdiv = (a, b) => Math.trunc(a / b);

/** MiniGame_SynchroCreateRanNumber 0xaeb0c: buf[start..end) of UM_Rand(lo, hi), each distinct from its predecessor. */
/**
 * @param {any} mg
 * @param {any} buf
 * @param {any} start
 * @param {any} end
 * @param {any} lo
 * @param {any} hi
 * @returns {any}
 */
export function createRanNumber(mg, buf, start, end, lo, hi) {
  /**
   * @param {any} a
   * @param {any} b
   * @returns {any}
   */
  const rand = (a, b) => mg.env.rand(a, b);
  if (start >= end) return;
  buf[start] = rand(lo, hi) & 0xff;
  let r6 = ((start & 0xff) + 1) & 0xff;
  let r7 = s8(r6);
  if (end <= r7) return;
  for (;;) {
    let r0 = rand(lo, hi) & 0xff;
    buf[r7] = r0;
    if (start !== r7) {
      while (r0 === (buf[r7 - 1] & 0xff)) { r0 = rand(lo, hi) & 0xff; buf[r7] = r0; }
    }
    r6 = (r6 + 1) & 0xff;
    r7 = s8(r6);
    if (!(end > r7)) return;
  }
}

/** MiniGame_SynchroCreateNumber 0xaebd0. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function createNumber(mg) {
  const m = mg.m;
  m.fill(0x4c, 0x1e, 0xff);
  const buf = new Array(0x1e).fill(0xff);
  createRanNumber(mg, buf, 0, m.s8(0x6b), 1, 9);
  for (let i = 0; i < buf.length; i += 1) m.w8(0x4c + i, buf[i]);
}

/** MiniGame_SynchroNewGame 0xaec28. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function newGame(mg) {
  const m = mg.m;
  m.w32(0x8c, IDLE_KEY);
  m.w8(0xb8, 5);
  m.w64(0xb0, 0);
  m.w8(0xa0, 0); m.w8(0x48, 0); m.w8(0x6a, 0); m.w8(0x4b, 0); m.w8(0x4a, 0); m.w8(0x6c, 0);
  m.fill(0x6d, 0x1e, 0xff);
  m.fill(0x4c, 0x1e, 0xff);
  createNumber(mg);
}

/** MiniGame_SynchroInitialize 0xaec98. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function initialize(mg) {
  const m = mg.m;
  m.w8(0x6b, 3); m.w8(0xcb, 0); m.w8(0x49, 0);
  newGame(mg);
  m.w64(0xe0, 0); m.w64(0xd0, 0); m.w64(0xd8, 0);
}

/** The synchro arm of MiniGame_CheckResult 0xac938: the entered digits so far equal the answer prefix. */
/**
 * @param {any} mg
 * @returns {any}
 */
export function checkResult(mg) {
  const m = mg.m;
  const n = m.s8(0x6c);
  if (n <= 0) return 0;
  for (let i = 0; i < n; i += 1) if (m.s8(0x4c + i) !== m.s8(0x6d + i)) return 0;
  return 1;
}

/** secs mod 60 of an elapsed millisecond count (__divdi3 by 1000, then the /60 remainder 0xaf9b8). */
/**
 * @param {any} elapsed
 * @returns {any}
 */
const secMod60 = (elapsed) => {
  const secs = Number(BigInt.asIntN(32, elapsed / 1000n));
  return secs - 60 * tdiv(secs, 60);
};

/** MiniGame_SynchroGageCheck 0xaf8dc (the idle-key penalty gauge). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function gageCheck(mg) {
  const m = mg.m;
  const env = mg.env;
  const now = () => env.now() >>> 0;
  let r3 = 0;
  const g0 = m.u8(0xa0);
  if (g0 <= 1) {
    const n = now();
    const el = BigInt(n) - m.s64(0xa8);
    m.w64(0xb0, el);
    r3 = secMod60(el);
  }
  const st = s8(m.u8(0xa0));
  if (!(m.u8(0xa0) <= 3)) return 0;
  switch (st) {
    case 0: if (r3 > 0) m.w8(0xa0, 1); break;
    case 1: if (r3 > 0) m.w8(0xa0, 2); break;
    case 2: {
      m.w32(0xa8, now()); m.w32(0xac, 0);
      const lives = m.u8(0xb8);
      if (s8(lives) > 0) { m.w8(0xb8, lives - 1); } else {
        m.w8(0x48, 4);
        m.w32(0xe0, now()); m.w32(0xe4, 0);
      }
      m.w32(0xa8, now()); m.w32(0xac, 0); // af950 (the first now() is re-read there)
      m.w8(0xa0, 0);
      break;
    }
    case 3:
      m.w8(0xa0, 0);
      m.w32(0xa8, now()); m.w32(0xac, 0);
      break;
    default: break;
  }
  return 0;
}

/** MiniGame_SynchroLightNextNum 0xaf9e8 (the hint light timer). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function lightNextNum(mg) {
  const m = mg.m;
  const now = () => mg.env.now() >>> 0;
  let r3 = 0;
  if (m.s8(0xc8) === 1) {
    r3 = secMod60(BigInt(now()) - m.s64(0xc0));
  }
  const restart = () => { m.w8(0xc9, 0); m.w32(0xc0, now()); m.w8(0xc8, 1); m.w32(0xc4, 0); };
  if (m.s8(0xa0) === 3) return restart();
  const c8 = m.u8(0xc8);
  if (c8 === 0) return restart();
  if (s8(c8) === 1) { if (r3 === 3) m.w8(0xc8, 2); return undefined; }
  if (s8(c8) === 2) {
    const c = (m.u8(0xc9) + 1) & 0xff;
    m.w8(0xc9, c);
    if (s8(c) > 0x14) { m.w8(0xc8, 0); m.w8(0xc9, 0); }
  }
  return undefined;
}

/**
 * @param {any} mg
 * @param {any} signed
 * @returns {any}
 */
const popupXY = (mg, signed) => {
  const w = mg.env.screen.w;
  const h = mg.env.screen.h;
  /**
   * @param {any} v
   * @returns {any}
   */
  const f = (v) => (signed ? ((v << 15) >> 16) : ((v << 15) >>> 16));
  return [f(w), f(h)];
};

/** Record arms of the non-game (MiniGamePage) mode: best round / best time save + popup (0xb0238-0xb07e0). */
/**
 * @param {any} mg
 * @param {any} sl
 * @returns {any}
 */
function recordWin(mg, sl) {
  const m = mg.m;
  const gd = mg.env.gameData;
  const env = mg.env;
  gd.w8(0x1866, sl);
  gd.w8(0x1865, sl);
  if (m.u8(0x350) !== 0) return;
  const [x, y] = popupXY(mg, false);
  const bestLo = gd.u32(0x1870);
  const bestHi = gd.s32(0x1874);
  const newLo = m.u32(0xd8);
  const newHi = m.s32(0xdc);
  /**
   * @param {any} id
   * @returns {any}
   */
  const pop = (id) => mg.popup.initPop((x << 16) >> 16, (y << 16) >> 16, 0, -30, id, 1, -1, 0);
  if (bestLo === NO_RECORD && bestHi === 0) pop(0x55);
  else if (newHi > bestHi || (newHi === bestHi && newLo > bestLo)) pop(0x56);
  else pop(0x55);
  gd.w32(0x1868, newLo);
  gd.w32(0x186c, newHi);
  const bLo = gd.u32(0x1870);
  const bHi = gd.s32(0x1874);
  let update = false;
  if (bLo === NO_RECORD && bHi === 0) update = true;
  else if (bHi > newHi) update = true;
  else if (bHi === newHi && bLo > newLo) update = true;
  if (update) { gd.w32(0x1870, newLo); gd.w32(0x1874, newHi); }
  m.w8(0x350, 1);
  env.saveMiniGame();
  env.playSound(0x67c, 1, 0);
}

/**
 * @param {any} mg
 * @returns {any}
 */
function recordLose(mg) {
  const m = mg.m;
  const gd = mg.env.gameData;
  const env = mg.env;
  if (m.u8(0x350) !== 0 && applyRoP4Patch(env?.patchPolicy, 'ROP4-B30', 'synchro.recordLoseOnce', { stage: m.u8(0x49) })) {
    return;
  }
  const [x, y] = popupXY(mg, true);
  if (gd.s8(0x1858) === 0) gd.w8(0x1858, 1);
  const r0 = (m.u8(0x49) + 1) & 0xff;
  if (gd.s8(0x1866) < s8(r0)) gd.w8(0x1866, r0);
  gd.w8(0x1865, r0);
  gd.w32(0x1868, NO_RECORD);
  gd.w32(0x186c, 0);
  env.saveMiniGame();
  if (m.u8(0x350) !== 0) return;
  mg.popup.initPop(x, y, 0, -30, 0x57, 1, -1, 0);
  m.w8(0x350, 1);
  env.playSound(0x674, 1, 0);
}

/** MiniGame_SynchroProcess 0xb01c8. */
/**
 * @param {any} mg
 * @returns {any}
 */
/**
 * @param {any} mg
 * @returns {any}
 */
function synchroProcessIntro(mg) {
  const m = mg.m;
  const env = mg.env;
  const now = () => env.now() >>> 0;
  m.w8(0xd, 0);
  const c = (m.u8(0x4b) + 1) & 0xff;
  m.w8(0x4b, c);
  if (!(s8(c) > 0x14)) return;
  m.w8(0x4b, 0);
  m.w8(0x48, m.u8(0x48) + 1);
  m.w32(0x98, now()); m.w32(0x9c, 0);
  env.playSound(0x673, 1, 0);
}

/**
 * @param {any} mg
 * @returns {any}
 */
function synchroProcessShow(mg) {
  const m = mg.m;
  const env = mg.env;
  const now = () => env.now() >>> 0;
  const limit = tdiv(0x1388, m.s8(0x6b));
  const el = BigInt(now()) - m.s64(0x98);
  if (!(el > BigInt(limit))) return;
  const r3 = (m.u8(0x4a) + 1) & 0xff;
  m.w32(0x98, now()); m.w32(0x9c, 0);
  m.w8(0x4a, r3);
  if (m.s8(0x6b) > s8(r3)) return;
  m.w8(0x48, 2);
  m.w8(0x90, 0xff);
  m.w8(0x6a, 1);
  m.w32(0xa8, now()); m.w32(0xac, 0);
  if (m.u8(0xcb) !== 0) { m.w32(0xd0, now()); m.w32(0xd4, 0); } else { m.w8(0xcb, 1); m.w32(0xd0, now()); m.w32(0xd4, 0); }
}

/**
 * @param {any} mg
 * @returns {any}
 */
function synchroProcessInput(mg) {
  const m = mg.m;
  const env = mg.env;
  const now = () => env.now() >>> 0;
  const f = m.u8(0x90);
  m.w8(0x90, f <= 4 ? f + 1 : 0xff);
  if (m.s8(0x6c) > 0 && m.s8(0x90) === -1) {
    if (checkResult(mg) === 0) m.w8(0x48, 4);
    else if (m.s8(0x6b) === m.s8(0x6c)) {
      const r3 = (m.u8(0x49) + 1) & 0xff;
      m.w8(0x49, r3);
      m.w8(0x6b, s8(r3) <= 10 ? m.u8(0x6b) + 1 : m.u8(0x6b) + 2);
      newGame(mg);
      const t = m.s64(0xd8);
      m.w8(0x48, 3);
      m.w64(0xe0, t);
    }
  }
  lightNextNum(mg);
  gageCheck(mg);
  if (m.u8(0xcb) === 0) return;
  const total = m.s64(0xe0) - m.s64(0xd0) + /** @type {any} */ (BigInt(now()));
  m.w64(0xd8, total);
}

/**
 * @param {any} mg
 * @returns {any}
 */
function synchroProcessRoundWon(mg) {
  const m = mg.m;
  const env = mg.env;
  m.w8(0xd, 1);
  const c = (m.u8(0x4b) + 1) & 0xff;
  m.w8(0x4b, c);
  if (!(s8(c) > 0x14)) return;
  const idx = mg.idx;
  if (env.inGame) {
    if (idx === 5) { if (m.s8(0x49) !== 3) { m.w8(0x4b, 0); m.w8(0x48, 0); return; } } else if (m.s8(0x49) !== 5) { m.w8(0x4b, 0); m.w8(0x48, 0); return; }
    mg.result(idx, true);
    return;
  }
  const sl = m.s8(0x49);
  if (sl === 0xf) { recordWin(mg, sl); return; }
  const gd = env.gameData;
  if (gd.s8(0x1858) === 0) gd.w8(0x1858, 1);
  m.w8(0x4b, 0);
  m.w8(0x48, 0);
}

/**
 * @param {any} mg
 * @returns {any}
 */
function synchroProcessLost(mg) {
  const m = mg.m;
  const env = mg.env;
  m.w8(0xd, 1);
  const c = (m.u8(0x4b) + 1) & 0xff;
  m.w8(0x4b, c);
  if (!(s8(c) > 0x14)) return;
  if (env.inGame) { mg.result(mg.idx, false); return; }
  recordLose(mg);
}

/**
 * @param {any} mg
 * @returns {any}
 */
export function process(mg) {
  switch (mg.m.s8(0x48)) {
    case 0: synchroProcessIntro(mg); break;
    case 1: synchroProcessShow(mg); break;
    case 2: synchroProcessInput(mg); break;
    case 3: synchroProcessRoundWon(mg); break;
    case 4: synchroProcessLost(mg); break;
    default: break;
  }
}

/** The checkTouchPoint arm 0xb1f44: the 3x3 digit pad (input phase only). */
/**
 * @param {any} mg
 * @returns {any}
 */
export function touch(mg) {
  const env = mg.env;
  const m = mg.m;
  const t = env.touch;
  if (!env.touchIsReleaseState()) {
    if (m.s8(0x48) !== 2) env.touchInitAll();
    return;
  }
  if (m.s8(0x48) !== 2) { env.touchInitAll(); return; }
  const c = mg.padCentre();
  const px = t.press.x;
  const py = t.press.y;
  const done = () => env.touchInitAll();
  if (px < 0) return done();
  if (px <= c.x - 0x32) return done();
  if (px > c.x + 0x57) return done();
  if (py < 0) return done();
  if (py <= c.y - 0x20) return done();
  if (py > c.y + 0x61) return done();
  const col = px > c.x + 0x30 ? 2 : px > c.x - 3 ? 1 : 0;
  const row = py > c.y + 0x3a ? 2 : (c.y + 0xd >= py ? 0 : 1);
  const entered = m.s8(0x6c);
  const targetLen = m.s8(0x6b);
  if ((entered >= targetLen || entered >= 30)
    && applyRoP4Patch(env?.patchPolicy, 'ROP4-B30', 'synchro.inputCap', { entered, len: targetLen })) {
    return done();
  }
  const digit = (col + 1 + 3 * row) & 0xff;
  m.w8(0x6d + entered, digit);
  m.w8(0x6c, m.u8(0x6c) + 1);
  m.w8(0xa0, 3);
  m.w8(0x90, 0);
  m.w32(0x8c, s8(digit));
  env.playSound(0x680 + s8(digit), 1, 0);
  return done();
}

/** MiniGame_SynchroRender 0xb09c8. */
/**
 * @param {any} mg
 * @param {any} g
 * @returns {any}
 */
/**
 * @param {any} g
 * @param {any} img
 * @param {any} x
 * @param {any} y
 * @param {any[]} rest
 * @returns {any}
 */
function synchroFx(g, img, x, y, ...rest) {
  const [a = 0xff, w = img.w, sx = 0, mode = 4] = rest;
  return g.drawEffectClip(img, x, y, w, img.h, sx, 0, 100, 100, 0, a, mode, 0, 9);
}

/**
 * @param {any} st
 * @returns {any}
 */
function synchroLives(st) {
  const { mg, g, cx, cy } = st;
  const m = mg.m;
  const lg = mg.gbm(2);
  for (let i = 0; i < m.s8(0xb8); i += 1) {
    if (lg) synchroFx(g, lg, cx - 0x56, cy - 5 + 0x14 * i);
  }
}

/**
 * @param {any} st
 * @param {any} key
 * @param {any} a
 * @returns {any}
 */
function synchroKeyPair(st, key, a) {
  const { mg, g, cx, cy } = st;
  const n = key - 1;
  const mod = n - 9 * tdiv(n, 9);
  const k = mg.gbm(key + 6);
  if (k) synchroFx(g, k, cx + rodS8(BASE + 0x80 + mod), cy + rodS8(BASE + 0x8c + n), a);
  const r = mg.gbm(0x10);
  if (r) synchroFx(g, r, cx + rodS8(BASE + 0x98 + mod), cy + rodS8(BASE + 0xa4 + n), a);
}

/**
 * @param {any} st
 * @param {any} alpha
 * @returns {any}
 */
function synchroIntro(st, alpha) {
  const { mg, g, cx, cy } = st;
  const im = mg.gbm(5);
  if (im) synchroFx(g, im, cx - 0x66, cy - 0x69, alpha);
  synchroLives(st);
}

/**
 * @param {any} st
 * @returns {any}
 */
function synchroRenderIntro(st) {
  const { mg, g, cx, cy } = st;
  const m = mg.m;
  const r3 = m.s8(0x4b);
  if (r3 <= 2) { synchroIntro(st, (~((0x14 * r3) & 0xffff)) & 0xff); return; }
  if (m.u8(0xca) === 0) {
    const hint = mg.gbm(0x1c);
    if (hint) synchroFx(g, hint, cx - 0x37, cy - 0x55);
    const nums = mg.gbm(3);
    if (nums) {
      const rd = m.s8(0x49);
      if (rd <= 8) {
        synchroFx(g, nums, cx + 0x1b, cy - 0x52, 0xff, 0x11, 0x99);
        synchroFx(g, nums, cx + 0x2c, cy - 0x52, 0xff, 0x11, 17 * rd);
      } else {
        synchroFx(g, nums, cx + 0x1b, cy - 0x52, 0xff, 0x11, 0);
        const v1 = rd + 1;
        const ones = (v1 - 10 * tdiv(v1, 10)) & 0xffff;
        const o = (ones << 16) >> 16;
        synchroFx(g, nums, cx + 0x2c, cy - 0x52, 0xff, 0x11, o === 0 ? 0x99 : (o - 1) * 17);
      }
    }
  } else {
    const hint = mg.gbm(0x1a);
    if (hint) synchroFx(g, hint, cx - 0x67, cy - 0x66);
  }
  for (let k = 0; k < 9; k += 1) {
    const a = mg.gbm(7 + k);
    if (a) synchroFx(g, a, cx + rodS8(BASE + 0x80 + k), cy + rodS8(BASE + 0x8c + k));
    const b = mg.gbm(0x10);
    if (b) synchroFx(g, b, cx + rodS8(BASE + 0x98 + k), cy + rodS8(BASE + 0xa4 + k));
  }
  synchroIntro(st, 0xff);
}

/**
 * @param {any} st
 * @returns {any}
 */
function synchroRenderShow(st) {
  const { mg } = st;
  const m = mg.m;
  const digit = m.s8(0x4c + m.s8(0x4a));
  synchroKeyPair(st, digit, 0xff);
  synchroLives(st);
}

/**
 * @param {any} st
 * @returns {any}
 */
function synchroRenderInput(st) {
  const { mg, g, cx, cy } = st;
  const m = mg.m;
  if (m.s32(0x8c) !== IDLE_KEY && m.s8(0x90) !== -1) synchroKeyPair(st, m.s32(0x8c), 0xff);
  const ent = mg.gbm(3);
  const cnt = m.s8(0x6c);
  let i = cnt > 9 ? ((cnt - 9) << 16) >>> 16 : 0;
  i = (i << 16) >> 16;
  if (!(i >= cnt)) {
    for (let k = 0; i < cnt; i += 1, k += 1) {
      if (ent) {
        const d = m.s8(0x6d + i);
        synchroFx(g, ent, cx + 0x39 + 17 * ((i + 1) - cnt), cy - 0x51, 0xff, 0x11, 17 * (d - 1));
      }
    }
  }
  synchroLives(st);
  if (m.s8(0xc9) > 0) {
    const key = m.s8(0x4c + m.s8(0x6c));
    const n = key - 1;
    const k = mg.gbm(key + 6);
    if (k) synchroFx(g, k, cx + rodS8(BASE + 0x80 + n), cy + rodS8(BASE + 0x8c + n), 0x9b);
    const r = mg.gbm(0x10);
    if (r) synchroFx(g, r, cx + rodS8(BASE + 0x98 + n), cy + rodS8(BASE + 0xa4 + n), 0x9b);
  }
}

/**
 * @param {any} st
 * @param {any} imgId
 * @returns {any}
 */
function synchroRenderEnd(st, imgId) {
  const { mg, g, cx, cy } = st;
  const im = mg.gbm(imgId);
  if (im) synchroFx(g, im, cx - 0x66, cy - 0x69);
  synchroLives(st);
}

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
  let img = mg.gbm(0x1b);
  if (img) g.drawEffectClip(img, cx, cy, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12);
  img = mg.gbm(m.u8(0x6a) !== 0 ? 4 : 6);
  if (img) synchroFx(g, img, cx - 0x5c, cy - 0x1e);
  const st = { mg, g, cx, cy };
  switch (m.s8(0x48)) {
    case 0: synchroRenderIntro(st); break;
    case 1: synchroRenderShow(st); break;
    case 2: synchroRenderInput(st); break;
    case 3: synchroRenderEnd(st, 0); break;
    case 4: synchroRenderEnd(st, 1); break;
    default: break;
  }
  if (m.u8(0x350) !== 0) {
    g.fillRectArgb(0, 0, env.screen.w, env.screen.h, (0x96 << 24) >>> 0);
    mg.drawPopup(g);
  }
}
