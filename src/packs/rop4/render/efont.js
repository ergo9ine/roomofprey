import { applyRoP4Patch } from '../core/patches/policy.js';

/** RoP4 EFont text metrics + layout (native-exact transliteration).
 *
 *  Native: libroomofprey4.arm32. Every routine below is the instruction-level
 *  transliteration of the named symbol and is replayed against the guest's own
 *  code under unicorn by tests/rop4-parity-text.test.js
 *  (tools/rop-audit/rop4-text-cpu.py -> tests/fixtures/rop4-parity-text/*.json).
 *
 *  Strings are CP949 byte arrays (SDKString(char*) @0x76a44 -> encoding 1, the
 *  byte path of every EFont routine; `charCodeBufferAt(i)` is the raw byte).
 *
 *  - EFont::IsEscape @0x7bcac: ; & | $ { }      IsPauseChar @0x7bcec: `
 *  - IsLookChar @0x7bcfc: #   IsSpeedChar @0x7bd0c: >   IsOutLineChar @0x7bd1c: _
 *  - GetRealHanWidth @0x7bd2c: constant 10
 *  - GetRealEngWidth @0x7bf9c: 0x20 -> 3; outside 0x21..0x7e -> 7; else
 *    SDKUtils::getSubStringSize @0x7833c -> MX_fntGetStringWidth @0x3fd60 of the
 *    one byte with the MXFont set up by EFont::LoadFont @0x7dbc4 (property 3 = 1:
 *    proportional ASCII, `MX_fntSetProperty` case 3 @0x37dfc). The 94 widths are
 *    the table below (from the unicorn run of the real MX engine).
 */

export const EFONT_HAN_WIDTH = 10;
/** MX_fntGetStringWidth(0x21..0x7e), property 3 = 1 (index 0 = '!'). */
export const EFONT_ENG_WIDTHS = Object.freeze([
  3, 5, 7, 7, 7, 8, 3, 5, 5, 6, 7, 5, 7, 4, 7, 5, 2, 5, 5, 6, 5, 5, 5, 5, 5, 1, 2, 5, 5, 5, 5,
  9, 7, 7, 7, 7, 7, 7, 7, 7, 3, 6, 6, 7, 7, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 3, 5, 3, 5,
  7, 2, 7, 6, 6, 6, 6, 7, 6, 6, 1, 5, 6, 1, 7, 5, 6, 6, 6, 5, 6, 5, 6, 5, 7, 5, 6, 6, 4, 1, 4, 7,
]);

export const isEscape = (c) => c === 0x3b || c === 0x26 || c === 0x7c || c === 0x24 || c === 0x7b || c === 0x7d;
export const isPauseChar = (c) => c === 0x60;
export const isLookChar = (c) => c === 0x23;
export const isSpeedChar = (c) => c === 0x3e;
export const isOutLineChar = (c) => c === 0x5f;

/** EFont::GetRealEngWidth @0x7bf9c (result is a signed byte). */
export function realEngWidth(bytes, i) {
  const c = bytes[i] ?? 0;
  if (c === 0x20) return 3;
  if (c < 0x21 || c > 0x7e) return 7;
  return EFONT_ENG_WIDTHS[c - 0x21];
}

/** `#` look control length: next byte '1' -> 3 bytes, else 4 (@0x7c40c-0x7c420). */
const lookLen = (bytes, i) => ((bytes[i + 1] ?? 0) === 0x31 ? 3 : 4);

/** EFont::GetByteLenPrintable(SDKString*, end, start, width, maxLines) @0x7c22c, encoding != 0 path.
 *  Returns the byte length of the next page (lines <= maxLines within `width`). */
export function getByteLenPrintable(bytes, end, start, width, maxLines) {
  let r5 = start;
  let sl = 0;
  let lines = 0;
  let guard = 0;
  while (r5 < end && lines < maxLines) {
    if (++guard > 200000) throw new RangeError('getByteLenPrintable: runaway');
    const fb = bytes[r5] ?? 0;
    if (fb === 0x20 && sl === 0) { r5 += 1; sl = 0; continue; } // @0x7c29c leading space
    if (!(fb & 0x80)) { // @0x7c2c4
      if (isEscape(fb)) { // @0x7c2dc
        if (fb === 0x3b) { lines += 1; sl = 0; }
        r5 += 1;
        continue;
      }
      if (isPauseChar(fb)) { r5 += 1; continue; }
      if (isSpeedChar(fb) || isOutLineChar(fb)) { r5 += 2; continue; }
      if (isLookChar(fb)) { r5 += lookLen(bytes, r5); continue; }
      if (fb !== 0) { // @0x7c428 ascii
        const w = realEngWidth(bytes, r5);
        sl = sl + 1 + w;
        if (sl > width) { lines += 1; sl = 0; continue; } // retry the same byte on the next line
        r5 += 1;
        continue;
      }
      throw new RangeError('getByteLenPrintable: NUL inside the span (native spins forever)');
    }
    // wide (@0x7c318): GetRealHanWidth = 10
    sl += 1;
    if (width < sl + EFONT_HAN_WIDTH) { lines += 1; sl = 0; continue; }
    sl += EFONT_HAN_WIDTH;
    r5 += 2;
  }
  return r5 - start;
}

/** EFont::GetLineCount(SDKString*, end, width) via the char* wrapper @0x7d698:
 *  pages of GetByteLenPrintable(maxLines=1) until it returns 0 (@0x7c464-0x7c4bc). */
export function getLineCount(bytes, end, width) {
  let pages = 0;
  let start = 0;
  let guard = 0;
  for (;;) {
    if (++guard > 100000) throw new RangeError('getLineCount: runaway');
    const n = getByteLenPrintable(bytes, end, start, width, 1);
    if (n === 0) break;
    pages += 1;
    start += n;
  }
  return pages;
}

/** EFont::GetColorByColorChar @0x7bd34: the 5-word table at 0xe6ae8 (& | $ { }). */
export const EFONT_COLOR_CHARS = Object.freeze({ 0x26: 0xffffff, 0x7c: 0xab5636, 0x24: 0xa32d24, 0x7b: 0xd78330, 0x7d: 0xc69f59 });
export const EFONT_COLOR_WHITE = 0xffffff; // the `cmp #0x00ffffff` reset arm (@0x7cda4): '&' also resets MX property 0
/** EFont::SetColorType @0x7c018: 7 colours at 0xe6afc (index > 6 -> 0x00ffffff). */
export const EFONT_COLOR_TYPES = Object.freeze([0x3b352c, 0x260b00, 0x645a4e, 0x948b7f, 0xcbc4ba, 0x891313, 0x222222]);
/** EFont::SetOutColorType @0x7c068: [fore @0xe6b18, outline @0xe6b34] per type 0..6. */
export const EFONT_OUT_COLOR_TYPES = Object.freeze([
  [0x260b00, 0x645a4e], [0x222222, 0x948b7f], [0x222222, 0xcbc4ba], [0x948b7f, 0x222222],
  [0x645a4e, 0x222222], [0x891313, 0x222222], [0xc69f59, 0x222222],
]);
export const EFONT_LINE_PITCH = 16; // DrawSDKString @0x7ce2c/0x7d058: y += MXFontHeight(11) + 5
export const EFONT_MX_HEIGHT = 11;  // MX_fntGetStringHeight via SDKUtils::getMXFontHeight @0x775e0

/** EFont::GetWidth(SDKString*, end, start, width, b3) @0x7c4d0 (encoding != 0 byte path): the pen width of
 *  the line that begins at `start` (DrawSDKString centres / right-aligns with it, @0x7ca78 ...).
 *  r8 is the running pen (starts at 1); a candidate pen above `width` (width > 0) returns the PREVIOUS pen
 *  (@0x7c55c -> 0x7c5d4); every consumed unit then does `pen = cand + (cand > 1 ? 1 : 0)` (@0x7c570-0x7c578). */
export function getWidth(bytes, end, start, width, b3) {
  if (!(start < end)) return 0;
  let pen = 1;
  let i = start;
  const s16 = (v) => (v << 16) >> 16;
  for (let guard = 0; ; guard += 1) {
    if (guard > 200000) throw new RangeError('getWidth: runaway');
    const fb = bytes[i] ?? 0;
    let cand;
    if (fb & 0x80) { // @0x7c634: getSubStringSize(str,i,2) (wide = 10)
      cand = EFONT_HAN_WIDTH + pen;
      i += 2;
    } else if (fb === 0x3b || fb === 0) { // @0x7c538 -> 0x7c650: the line ends here
      return pen !== 1 ? s16(pen) : 0;
    } else if (isEscape(fb)) { // @0x7c5f8 -> 0x7c554
      i += 1;
      cand = pen;
    } else if (b3 && isPauseChar(fb)) { // @0x7c674 -> 0x7c554
      i += 1;
      cand = pen;
    } else if (b3 && isSpeedChar(fb)) { // @0x7c690: +2, pen unchanged
      i += 2;
      cand = pen;
    } else if (b3 && isLookChar(fb)) { // @0x7c6a4: +3/+4, pen unchanged
      i += lookLen(bytes, i);
      cand = pen;
    } else { // @0x7c610 ascii
      cand = pen + realEngWidth(bytes, i);
      i += 1;
    }
    if (cand > width && width > 0) return s16(pen); // @0x7c55c -> 0x7c5d4: the previous pen
    if (i >= end) return cand !== 1 ? s16(cand) : 0; // @0x7c568 -> 0x7c654
    pen = cand > 1 ? cand + 1 : cand; // @0x7c570-0x7c578
  }
}

function resolveLookEscapeStep(bytes, start, pos, opts) {
  const nativeDigit = bytes[start + 1] ?? 0;
  const actualDigit = bytes[pos + 1] ?? 0;
  const digit = actualDigit !== nativeDigit
    && applyRoP4Patch(opts?.patchPolicy, 'ROP4-B10', 'efont.lookEscapeLen', { start, pos, nativeDigit, actualDigit })
    ? actualDigit
    : nativeDigit;
  return digit === 0x31 ? 3 : 4;
}

/** EFont::GetNextLenEvent(SDKString*, end, start, cur, flag) @0x7c0c0 (encoding 1 path): byte length from
 *  `start` that includes the next VISIBLE byte at or after start+cur (spaces/escapes/pause/speed/outline/look
 *  controls are skipped); with `flag` already set the first visible byte ends the search (@0x7c10c/0x7c21c). */
export function getNextLenEvent(bytes, end, start, cur, flag, opts = {}) {
  let r5 = cur + start;
  let sb = flag ? 1 : 0;
  for (let guard = 0; r5 < end; guard += 1) {
    if (guard > 200000) throw new RangeError('getNextLenEvent: runaway');
    const fb = bytes[r5] ?? 0;
    if (fb === 0x20 || isEscape(fb) || isPauseChar(fb)) { r5 += 1; continue; } // @0x7c144/0x7c164
    if (isSpeedChar(fb) || isOutLineChar(fb)) { r5 += 2; sb = 1; continue; } // @0x7c1a8
    // @0x7c1f4: the look length digit is read at b[start + 1] (`ldr r1,[sp,#4]` = start+1), NOT b[r5 + 1]
    if (isLookChar(fb)) { r5 += resolveLookEscapeStep(bytes, start, r5, opts); sb = 1; continue; }
    if (sb) return r5 - start + 1; // @0x7c21c
    r5 += 1;
    sb = 1;
  }
  return end - start;
}

/** word delimiters of EFont::GetNextWordEvent @0x7bdbc (jump table @0x7be88: \n space ! , . ?). */
const WORD_END = new Set([0x0a, 0x20, 0x21, 0x2c, 0x2e, 0x3f]);

/** EFont::GetNextWordEvent(SDKString*, end, start, cur) @0x7bdbc. */
export function getNextWordEvent(bytes, end, start, cur) {
  let r5 = cur + start;
  for (let guard = 0; r5 < end; guard += 1) {
    if (guard > 200000) throw new RangeError('getNextWordEvent: runaway');
    const fb = bytes[r5] ?? 0;
    if (isEscape(fb) || isPauseChar(fb)) { r5 += 1; continue; }
    if (isSpeedChar(fb) || isOutLineChar(fb)) { r5 += 2; continue; }
    if (isLookChar(fb)) { r5 += lookLen(bytes, r5); continue; }
    if (WORD_END.has(fb)) return r5 - start + 1; // @0x7bf90
    r5 += (fb & 0x80) ? 2 : 1; // @0x7bf60
  }
  return end + 1 - start; // @0x7be14
}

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
