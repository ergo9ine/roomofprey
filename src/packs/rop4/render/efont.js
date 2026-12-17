import {
  EFONT_COLOR_CHARS, EFONT_COLOR_WHITE, EFONT_HAN_WIDTH, EFONT_MX_HEIGHT, EFONT_OUT_COLOR_TYPES,
  getWidth, isLookChar, isOutLineChar, isSpeedChar, lookLen, realEngWidth,
} from '../core/efont-metrics.js';

/** RoP4 EFont draw path: the pure metrics/layout live in `core/efont-metrics.js`;
 *  this module keeps the colour-char lookup and the DrawSDKString transliteration. */

const sext8 = (v) => (v << 24) >> 24;
const sext16 = (v) => (v << 16) >> 16;

/** EFont::GetColorByColorChar @0x7bd34 (-1 when `c` is not a colour code). */
export function colorByColorChar(c) {
  const v = EFONT_COLOR_CHARS[c];
  return v === undefined ? -1 : v;
}

/**
 * EFont::DrawSDKString(x, y, width, str, start, count, end, mode, fcolor, bcolor, sb, fp, b3) @0x7c6d8
 * for an encoding-1 (CP949 byte) string, `count` == 0 (every shipped caller: the `b`/`[sp+0x10]` arm is the
 * pre-skip loop @0x7c9c4 that no caller drives). Pure: the guest's MX/EventMgr side effects come back as
 * `ops` (SDKUtils::drawSubString @0x78704 calls: [index, byteCount, x, y]), `events`
 * (EventMgr::SetTextSpeed @0x7e6f4 / SetTalkerMotion @0x7ddfc / PauseText @0x7f150 / SetOutColorType) and
 * the final MX state. `mx` is the in/out font state {mode (MX property 0), fore, bold, ink, outInk}.
 *
 * sb != 0 -> property 0 = 3 (outline, @0x7cc58); else fp != 0 -> 1 (bold, @0x7c75c); else 0 (@0x7cbd8).
 * mode: 0 left, 1 centre (x - GetWidth/2), 2 right (x - GetWidth).
 */
export function drawSDKString(bytes, o) {
  const {
    x, y, width, start, end, mode = 0, fcolor = -1, bcolor = -1, sb = 0, fp = 0, b3 = 1,
    pauseCount = 0, ctl = true, mx = { mode: 0, fore: 0xffffff, bold: 0 }, count = 0, wide16 = false,
  } = o;
  if (count !== 0) throw new RangeError('drawSDKString: count != 0 (pre-skip loop) is not driven by any caller');
  const ops = [];
  const events = [];
  const out = { ops, events, paused: null, mx };
  const setFore = (c) => { mx.fore = c; };
  const setBold = (c) => { mx.bold = c; };
  const setOutColorType = (n) => {
    if ((n & 0xff) > 6) { setFore(0x00ffffff); setBold(0); mx.ink = 0x00ffffff; mx.outInk = 0; } else {
      const [f, ob] = EFONT_OUT_COLOR_TYPES[n & 0xff];
      setFore(f); setBold(ob); mx.ink = f; mx.outInk = ob;
    }
    events.push({ t: 'outcolor', n: sext8(n) });
  };
  if (sb) mx.mode = 3; else if (fp) mx.mode = 1; else mx.mode = 0;
  if (fcolor !== -1) setFore(fcolor);
  if (bcolor !== -1) setBold(bcolor);
  let ox = x;
  if (mode === 1) ox = x - (sext16(getWidth(bytes, end, start, width, b3)) >> 1);
  else if (mode === 2) ox = x - sext16(getWidth(bytes, end, start, width, b3));
  if (ctl && start > 0) { // prefix pass over [0, start): colour / outline state of the earlier pages (@0x7c858)
    for (let r4 = 0; r4 < start; r4 += 1) {
      const c = bytes[r4] ?? 0;
      if (c & 0x80) continue;
      const col = colorByColorChar(c);
      if (col !== -1) {
        if (col === EFONT_COLOR_WHITE) mx.mode = 0;
        setFore(col);
      }
      if (isOutLineChar(c)) { setOutColorType((bytes[start + 1] ?? 0) - 0x30); mx.mode = 3; } // reads b[start+1] (@0x7c81c)
    }
  }
  let r4 = start;
  let r6 = 0;
  let r7 = ox;
  let yy = y;
  let pc = 0;
  const end2 = end + start;
  if (r4 >= end || r4 >= end2) return out;
  const nl = () => { // after a newline / wrap: re-centre
    if (mode === 1) { r7 = x - (sext16(getWidth(bytes, end, r4, width, b3)) >> 1); r6 = 0; } else if (mode === 2) { r7 = x - sext16(getWidth(bytes, end, r4, width, b3)); r6 = 0; } else { r6 = 0; r7 = mode === 0 ? x : r7; }
  };
  for (let guard = 0; ; guard += 1) {
    if (guard > 400000) throw new RangeError('drawSDKString: runaway');
    const fb = bytes[r4] ?? 0;
    const wide = (fb >> 7) & 1;
    let advanced = false; // true when the iteration already moved r4 (goes to the loop check)
    if (r6 > 0) r7 += 1; // @0x7c908
    if (fb === 0) return out;
    if (!wide && fb === 0x20 && r6 === 0) { r4 += 1; r6 = 0; advanced = true; }
    if (!advanced && b3) {
      if (fb === 0x60) { // pause @0x7c950
        pc = (pc + 1) & 0xff;
        if (sext8(pc) - 1 === sext8(pauseCount)) { events.push({ t: 'pause', idx: r4 }); out.paused = r4; return out; }
        r4 += 1; advanced = true;
      } else if (isLookChar(fb)) { // @0x7ce60
        if ((bytes[r4 + 1] ?? 0) === 0x31) events.push({ t: 'look', n: (bytes[r4 + 2] ?? 0) - 0x30, at: r4 });
        else events.push({ t: 'look', n: (bytes[r4 + 3] ?? 0) - 0x26, at: r4 });
      } else if (isSpeedChar(fb)) events.push({ t: 'speed', n: (bytes[r4 + 1] ?? 0) - 0x30, at: r4 }); // @0x7cce4
    }
    if (!advanced && !wide) {
      if (fb === 0x3b) { // newline @0x7d048
        yy += 5 + EFONT_MX_HEIGHT; r4 += 1; nl(); advanced = true;
      } else if (ctl) {
        const col = colorByColorChar(fb);
        if (col === -1) {
          if (isOutLineChar(fb)) { setOutColorType((bytes[r4 + 1] ?? 0) - 0x30); r4 += 2; mx.mode = 3; advanced = true; }
        } else {
          if (col === EFONT_COLOR_WHITE) mx.mode = 0;
          setFore(col); r4 += 1; advanced = true;
        }
      }
    }
    if (!advanced && b3) { // @0x7cd08
      if (fb === 0x60) { r4 += 1; advanced = true; } else if (fb === 0x3e) { r4 += 2; advanced = true; } else if (isLookChar(fb)) { r4 += lookLen(bytes, r4); advanced = true; }
    }
    if (!advanced) { // glyph @0x7cdcc
      if (r6 > 0) r6 += 1;
      const cnt = wide ? 2 : 1;
      // wide16 = the encoding-0 (UTF-16 text-bank) arm (`rsbs sl,sl,#1` @0x7c7a4): a wide unit is GetRealHanWidth + 1 = 11
      // (@0x7d150-0x7d194, and the same 11 added to r6/r7 at @0x7cf04-0x7cf0c), the ASCII unit jumps to @0x7ce08 skipping the
      // `add r3,r3,fp` @0x7ce04 so its wrap test has no +1.
      const w = wide ? EFONT_HAN_WIDTH + (wide16 ? 1 : 0) : realEngWidth(bytes, r4);
      // ascii (byte path): width >= engW + 1 + r6 (@0x7ce04-0x7ce14); wide jumps in at @0x7d044 -> 0x7ce08, skipping the +1: width >= w + r6
      if (!(width >= w + (wide || wide16 ? 0 : 1) + r6)) { // does not fit: wrap (@0x7ce18)
        if (fb === 0x3b) { yy += 5 + EFONT_MX_HEIGHT; r4 += 1; nl(); } else { yy += 5 + EFONT_MX_HEIGHT; nl(); }
      } else {
        ops.push({ i: r4, n: cnt, x: r7, y: yy, mode: mx.mode, fore: mx.fore, bold: mx.bold, r6 });
        r4 += cnt; r6 += w; r7 += w;
      }
    }
    if (end <= r4 || r4 >= end2) return out; // @0x7c980
  }
}
