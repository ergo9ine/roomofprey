// @ts-check
import {
  EFONT_COLOR_CHARS, EFONT_COLOR_WHITE, EFONT_HAN_WIDTH, EFONT_MX_HEIGHT, EFONT_OUT_COLOR_TYPES,
  getWidth, isLookChar, isOutLineChar, isSpeedChar, lookLen, realEngWidth,
} from '../../domain/efont-metrics.js';

/* RoP4 EFont draw path: the pure metrics/layout live in `core/efont-metrics.js`;
 *  this module keeps the colour-char lookup and the DrawSDKString transliteration. */

const sext8 = /** @param {any} v */ (v) => (v << 24) >> 24;
const sext16 = /** @param {any} v */ (v) => (v << 16) >> 16;

/* EFont::GetColorByColorChar 0x7bd34 (-1 when `c` is not a colour code). */
/**
 * @param {any} c
 */
export function colorByColorChar(c) {
  const v = (/** @type {any} */ (EFONT_COLOR_CHARS))[c];
  return v === undefined ? -1 : v;
}

/*
 * EFont::DrawSDKString(x, y, width, str, start, count, end, mode, fcolor, bcolor, sb, fp, b3) 0x7c6d8
 * for an encoding-1 (CP949 byte) string, `count` == 0 (every shipped caller: the `b`/`[sp+0x10]` arm is the
 * pre-skip loop 0x7c9c4 that no caller drives). Pure: the guest's MX/EventMgr side effects come back as
 * `ops` (SDKUtils::drawSubString 0x78704 calls: [index, byteCount, x, y]), `events`
 * (EventMgr::SetTextSpeed 0x7e6f4 / SetTalkerMotion 0x7ddfc / PauseText 0x7f150 / SetOutColorType) and
 * the final MX state. `mx` is the in/out font state {mode (MX property 0), fore, bold, ink, outInk}.
 *
 * sb != 0 -> property 0 = 3 (outline, 0x7cc58); else fp != 0 -> 1 (bold, 0x7c75c); else 0 (0x7cbd8).
 * mode: 0 left, 1 centre (x - GetWidth/2), 2 right (x - GetWidth).
 */
/**
 * @param {any} st
 * @param {any} index
 */
function sdkByteAt(st, index) {
  return st.bytes[index] ?? 0;
}

/**
 * @param {any} st
 * @param {any} n
 */
function sdkSetOutColorType(st, n) {
  if ((n & 0xff) > 6) {
    st.mx.fore = 0x00ffffff; st.mx.bold = 0; st.mx.ink = 0x00ffffff; st.mx.outInk = 0;
  } else {
    const [f, ob] = EFONT_OUT_COLOR_TYPES[n & 0xff];
    st.mx.fore = f; st.mx.bold = ob; st.mx.ink = f; st.mx.outInk = ob;
  }
  st.events.push({ t: 'outcolor', n: sext8(n) });
}

/**
 * @param {any} st
 */
function sdkOrigin(st) {
  if (st.mode === 1) return st.x - (sext16(getWidth(st.bytes, st.end, st.start, st.width, st.b3)) >> 1);
  if (st.mode === 2) return st.x - sext16(getWidth(st.bytes, st.end, st.start, st.width, st.b3));
  return st.x;
}

/**
 * @param {any} st
 */
function sdkPrefixPass(st) {
  if (!st.ctl || st.start <= 0) return;
  for (let r4 = 0; r4 < st.start; r4 += 1) {
    const c = sdkByteAt(st, r4);
    if (c & 0x80) continue;
    const col = colorByColorChar(c);
    if (col !== -1) {
      if (col === EFONT_COLOR_WHITE) st.mx.mode = 0;
      st.mx.fore = col;
    }
    if (isOutLineChar(c)) { sdkSetOutColorType(st, (sdkByteAt(st, st.start + 1)) - 0x30); st.mx.mode = 3; }
  }
}

/**
 * @param {any} bytes
 * @param {any} o
 */
function createSdkState(bytes, o) {
  const {
    x, y, width, start, end, mode = 0, fcolor = -1, bcolor = -1, sb = 0, fp = 0, b3 = 1,
    pauseCount = 0, ctl = true, mx = { mode: 0, fore: 0xffffff, bold: 0 }, count = 0, wide16 = false,
  } = o;
  if (count !== 0) throw new RangeError('drawSDKString: count != 0 (pre-skip loop) is not driven by any caller');
  const /** @type {any[]} */ ops = [];
  const /** @type {any[]} */ events = [];
  const st = {
    bytes, x, y, width, start, end, mode, fcolor, bcolor, sb, fp, b3, pauseCount, ctl, mx, wide16,
    ops, events, out: { ops, events, paused: null, mx },
    r4: start, r6: 0, r7: x, yy: y, pc: 0, end2: end + start, advanced: false,
  };
  if (sb) mx.mode = 3; else if (fp) mx.mode = 1; else mx.mode = 0;
  if (fcolor !== -1) mx.fore = fcolor;
  if (bcolor !== -1) mx.bold = bcolor;
  st.r7 = sdkOrigin(st);
  sdkPrefixPass(st);
  return st;
}

/**
 * @param {any} st
 */
function sdkNewline(st) {
  if (st.mode === 1) { st.r7 = st.x - (sext16(getWidth(st.bytes, st.end, st.r4, st.width, st.b3)) >> 1); st.r6 = 0; } else if (st.mode === 2) { st.r7 = st.x - sext16(getWidth(st.bytes, st.end, st.r4, st.width, st.b3)); st.r6 = 0; } else { st.r6 = 0; st.r7 = st.mode === 0 ? st.x : st.r7; }
}

/**
 * @param {any} st
 */
function sdkLineFeed(st) {
  st.yy += 5 + EFONT_MX_HEIGHT;
  sdkNewline(st);
}

/**
 * @param {any} st
 * @param {any} fb
 */
function sdkPauseOrEvent(st, fb) {
  if (fb === 0x60) {
    st.pc = (st.pc + 1) & 0xff;
    if (sext8(st.pc) - 1 === sext8(st.pauseCount)) {
      st.events.push({ t: 'pause', idx: st.r4 });
      st.out.paused = st.r4;
      return true;
    }
    st.r4 += 1;
    st.advanced = true;
    return false;
  }
  if (isLookChar(fb)) {
    const first = sdkByteAt(st, st.r4 + 1) === 0x31
      ? (sdkByteAt(st, st.r4 + 2)) - 0x30
      : (sdkByteAt(st, st.r4 + 3)) - 0x26;
    st.events.push({ t: 'look', n: first, at: st.r4 });
  } else if (isSpeedChar(fb)) {
    st.events.push({ t: 'speed', n: (sdkByteAt(st, st.r4 + 1)) - 0x30, at: st.r4 });
  }
  return false;
}

/**
 * @param {any} st
 * @param {any} fb
 * @param {any} wide
 */
function sdkNewlineOrCtl(st, fb, wide) {
  if (st.advanced || wide) return;
  if (fb === 0x3b) {
    st.r4 += 1;
    sdkLineFeed(st);
    st.advanced = true;
    return;
  }
  if (!st.ctl) return;
  const col = colorByColorChar(fb);
  if (col === -1) {
    if (isOutLineChar(fb)) { sdkSetOutColorType(st, (sdkByteAt(st, st.r4 + 1)) - 0x30); st.r4 += 2; st.mx.mode = 3; st.advanced = true; }
  } else {
    if (col === EFONT_COLOR_WHITE) st.mx.mode = 0;
    st.mx.fore = col;
    st.r4 += 1;
    st.advanced = true;
  }
}

/**
 * @param {any} st
 * @param {any} fb
 */
function sdkB3Advance(st, fb) {
  if (st.advanced || !st.b3) return;
  if (fb === 0x60) { st.r4 += 1; st.advanced = true; } else if (fb === 0x3e) { st.r4 += 2; st.advanced = true; } else if (isLookChar(fb)) { st.r4 += lookLen(st.bytes, st.r4); st.advanced = true; }
}

/**
 * @param {any} st
 * @param {any} wide
 */
function sdkGlyphWidth(st, wide) {
  return wide ? EFONT_HAN_WIDTH + (st.wide16 ? 1 : 0) : realEngWidth(st.bytes, st.r4);
}

/**
 * @param {any} st
 * @param {any} fb
 * @param {any} wide
 */
function sdkPaintGlyph(st, fb, wide) {
  if (st.advanced) return;
  if (st.r6 > 0) st.r6 += 1;
  const cnt = wide ? 2 : 1;
  const w = sdkGlyphWidth(st, wide);
  if (!(st.width >= w + (wide || st.wide16 ? 0 : 1) + st.r6)) {
    if (fb === 0x3b) st.r4 += 1;
    sdkLineFeed(st);
  } else {
    st.ops.push({ i: st.r4, n: cnt, x: st.r7, y: st.yy, mode: st.mx.mode, fore: st.mx.fore, bold: st.mx.bold, r6: st.r6 });
    st.r4 += cnt;
    st.r6 += w;
    st.r7 += w;
  }
}

/**
 * @param {any} st
 */
function sdkStep(st) {
  st.advanced = false;
  const fb = sdkByteAt(st, st.r4);
  const wide = (fb >> 7) & 1;
  if (st.r6 > 0) st.r7 += 1;
  if (fb === 0) return true;
  if (!wide && fb === 0x20 && st.r6 === 0) { st.r4 += 1; st.r6 = 0; st.advanced = true; }
  if (!st.advanced && st.b3 && sdkPauseOrEvent(st, fb)) return true;
  sdkNewlineOrCtl(st, fb, wide);
  sdkB3Advance(st, fb);
  sdkPaintGlyph(st, fb, wide);
  return st.end <= st.r4 || st.r4 >= st.end2;
}

/**
 * @param {any} bytes
 * @param {any} o
 */
export function drawSDKString(bytes, o) {
  const st = createSdkState(bytes, o);
  if (st.r4 >= st.end || st.r4 >= st.end2) return st.out;
  for (let guard = 0; ; guard += 1) {
    if (guard > 400000) throw new RangeError('drawSDKString: runaway');
    if (sdkStep(st)) return st.out;
  }
}
