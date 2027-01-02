// @ts-check
/**
 * RoP4 EFont text metrics + layout (native-exact transliteration).
 *
 * Native: libroomofprey4.arm32. Every routine below is the instruction-level
 * transliteration of the named symbol and is replayed against the guest's own
 * code under unicorn by tests/rop4-parity-text.test.js
 * (tools/rop-audit/rop4-text-cpu.py -> tests/fixtures/rop4-parity-text/*.json).
 *
 * Strings are CP949 byte arrays (SDKString(char*) 0x76a44 -> encoding 1, the
 * byte path of every EFont routine; `charCodeBufferAt(i)` is the raw byte).
 *
 *  - EFont::IsEscape 0x7bcac: ; & | $ { }      IsPauseChar 0x7bcec: `
 *  - IsLookChar 0x7bcfc: #   IsSpeedChar 0x7bd0c: >   IsOutLineChar 0x7bd1c: _
 *  - GetRealHanWidth 0x7bd2c: constant 10
 *  - GetRealEngWidth 0x7bf9c: 0x20 -> 3; outside 0x21..0x7e -> 7; else
 *    SDKUtils::getSubStringSize 0x7833c -> MX_fntGetStringWidth 0x3fd60 of the
 *    one byte with the MXFont set up by EFont::LoadFont 0x7dbc4 (property 3 = 1:
 *    proportional ASCII, `MX_fntSetProperty` case 3 0x37dfc). The 94 widths are
 *    the table below (from the unicorn run of the real MX engine).
 */

import { applyRoP4Patch } from './patches/policy.js';

export const EFONT_HAN_WIDTH = 10;
/** MX_fntGetStringWidth(0x21..0x7e), property 3 = 1 (index 0 = '!'). */
export const EFONT_ENG_WIDTHS = Object.freeze([
  3, 5, 7, 7, 7, 8, 3, 5, 5, 6, 7, 5, 7, 4, 7, 5, 2, 5, 5, 6, 5, 5, 5, 5, 5, 1, 2, 5, 5, 5, 5,
  9, 7, 7, 7, 7, 7, 7, 7, 7, 3, 6, 6, 7, 7, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 3, 5, 3, 5,
  7, 2, 7, 6, 6, 6, 6, 7, 6, 6, 1, 5, 6, 1, 7, 5, 6, 6, 6, 5, 6, 5, 6, 5, 7, 5, 6, 6, 4, 1, 4, 7,
]);

/**
 * @param {any} c
 * @returns {any}
 */
export const isEscape = (c) => c === 0x3b || c === 0x26 || c === 0x7c || c === 0x24 || c === 0x7b || c === 0x7d;
/**
 * @param {any} c
 * @returns {any}
 */
export const isPauseChar = (c) => c === 0x60;
/**
 * @param {any} c
 * @returns {any}
 */
export const isLookChar = (c) => c === 0x23;
/**
 * @param {any} c
 * @returns {any}
 */
export const isSpeedChar = (c) => c === 0x3e;
/**
 * @param {any} c
 * @returns {any}
 */
export const isOutLineChar = (c) => c === 0x5f;

/** EFont::GetRealEngWidth 0x7bf9c (result is a signed byte). */
/**
 * @param {any} bytes
 * @param {any} i
 * @returns {any}
 */
export function realEngWidth(bytes, i) {
  const c = bytes[i] ?? 0;
  if (c === 0x20) return 3;
  if (c < 0x21 || c > 0x7e) return 7;
  return EFONT_ENG_WIDTHS[c - 0x21];
}

/** `#` look control length: next byte '1' -> 3 bytes, else 4 (0x7c40c-0x7c420). */
/**
 * @param {any} bytes
 * @param {any} i
 * @returns {any}
 */
export function lookLen(bytes, i) {
  return (bytes[i + 1] ?? 0) === 0x31 ? 3 : 4;
}

/** EFont::GetByteLenPrintable(SDKString*, end, start, width, maxLines) 0x7c22c, encoding != 0 path.
 *  Returns the byte length of the next page (lines <= maxLines within `width`). */
/**
 * @param {any} bytes
 * @param {any} r5
 * @param {any} sl
 * @param {any} width
 * @param {any} lines
 * @returns {any}
 */
function asciiPrintableState(bytes, r5, sl, width, lines) {
  const fb = bytes[r5] ?? 0;
  if (isEscape(fb)) { // 0x7c2dc
    return fb === 0x3b
      ? { r5: r5 + 1, sl: 0, lines: lines + 1, pageBreak: true }
      : { r5: r5 + 1, sl, lines };
  }
  if (isPauseChar(fb)) return { r5: r5 + 1, sl, lines };
  if (isSpeedChar(fb) || isOutLineChar(fb)) return { r5: r5 + 2, sl, lines };
  if (isLookChar(fb)) return { r5: r5 + lookLen(bytes, r5), sl, lines };
  if (fb === 0) throw new RangeError('getByteLenPrintable: NUL inside the span (native spins forever)');
  const nextSl = sl + 1 + realEngWidth(bytes, r5); // 0x7c428 ascii
  return nextSl > width
    ? { r5, sl: 0, lines: lines + 1, pageBreak: true } // retry the same byte on the next line
    : { r5: r5 + 1, sl: nextSl, lines };
}

/**
 * @param {any} bytes
 * @param {any} end
 * @param {any} start
 * @param {any} width
 * @param {any} maxLines
 * @returns {any}
 */
export function getByteLenPrintable(bytes, end, start, width, maxLines) {
  let r5 = start;
  let sl = 0;
  let lines = 0;
  let guard = 0;
  while (r5 < end && lines < maxLines) {
    if (++guard > 200000) throw new RangeError('getByteLenPrintable: runaway');
    const fb = bytes[r5] ?? 0;
    if (fb === 0x20 && sl === 0) { r5 += 1; sl = 0; continue; } // 0x7c29c leading space
    if (!(fb & 0x80)) { // 0x7c2c4
      const next = asciiPrintableState(bytes, r5, sl, width, lines);
      r5 = next.r5;
      sl = next.sl;
      lines = next.lines;
      continue;
    }
    // wide (0x7c318): GetRealHanWidth = 10
    sl += 1;
    if (width < sl + EFONT_HAN_WIDTH) { lines += 1; sl = 0; continue; }
    sl += EFONT_HAN_WIDTH;
    r5 += 2;
  }
  return r5 - start;
}

/** EFont::GetLineCount(SDKString*, end, width) via the char* wrapper 0x7d698:
 *  pages of GetByteLenPrintable(maxLines=1) until it returns 0 (0x7c464-0x7c4bc). */
/**
 * @param {any} bytes
 * @param {any} end
 * @param {any} width
 * @returns {any}
 */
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

/** EFont::GetColorByColorChar 0x7bd34: the 5-word table at 0xe6ae8 (& | $ { }). */
export const EFONT_COLOR_CHARS = Object.freeze({ 0x26: 0xffffff, 0x7c: 0xab5636, 0x24: 0xa32d24, 0x7b: 0xd78330, 0x7d: 0xc69f59 });
export const EFONT_COLOR_WHITE = 0xffffff; // the `cmp #0x00ffffff` reset arm (0x7cda4): '&' also resets MX property 0
/** EFont::SetColorType 0x7c018: 7 colours at 0xe6afc (index > 6 -> 0x00ffffff). */
export const EFONT_COLOR_TYPES = Object.freeze([0x3b352c, 0x260b00, 0x645a4e, 0x948b7f, 0xcbc4ba, 0x891313, 0x222222]);
/** EFont::SetOutColorType 0x7c068: [fore 0xe6b18, outline 0xe6b34] per type 0..6. */
export const EFONT_OUT_COLOR_TYPES = Object.freeze([
  [0x260b00, 0x645a4e], [0x222222, 0x948b7f], [0x222222, 0xcbc4ba], [0x948b7f, 0x222222],
  [0x645a4e, 0x222222], [0x891313, 0x222222], [0xc69f59, 0x222222],
]);
export const EFONT_LINE_PITCH = 16; // DrawSDKString 0x7ce2c/0x7d058: y += MXFontHeight(11) + 5
export const EFONT_MX_HEIGHT = 11;  // MX_fntGetStringHeight via SDKUtils::getMXFontHeight 0x775e0

/** EFont::GetWidth(SDKString*, end, start, width, b3) 0x7c4d0 (encoding != 0 byte path): the pen width of
 *  the line that begins at `start` (DrawSDKString centres / right-aligns with it, 0x7ca78 ...).
 *  r8 is the running pen (starts at 1); a candidate pen above `width` (width > 0) returns the PREVIOUS pen
 *  (0x7c55c -> 0x7c5d4); every consumed unit then does `pen = cand + (cand > 1 ? 1 : 0)` (0x7c570-0x7c578). */
/**
 * @param {any} bytes
 * @param {any} i
 * @param {any} b3
 * @returns {any}
 */
function widthUnit(bytes, i, b3) {
  const fb = bytes[i] ?? 0;
  switch (true) {
    case Boolean(fb & 0x80): return { add: EFONT_HAN_WIDTH, next: i + 2 }; // 0x7c634: getSubStringSize(str,i,2) (wide = 10)
    case fb === 0x3b || fb === 0: return { lineEnd: true }; // 0x7c538 -> 0x7c650
    case isEscape(fb): return { add: 0, next: i + 1 }; // 0x7c5f8 -> 0x7c554
    case Boolean(b3 && isPauseChar(fb)): return { add: 0, next: i + 1 }; // 0x7c674 -> 0x7c554
    case Boolean(b3 && isSpeedChar(fb)): return { add: 0, next: i + 2 }; // 0x7c690: +2, pen unchanged
    case Boolean(b3 && isLookChar(fb)): return { add: 0, next: i + lookLen(bytes, i) }; // 0x7c6a4: +3/+4
    default: return { add: realEngWidth(bytes, i), next: i + 1 }; // 0x7c610 ascii
  }
}

/**
 * @param {any} bytes
 * @param {any} end
 * @param {any} start
 * @param {any} width
 * @param {any} b3
 * @returns {any}
 */
export function getWidth(bytes, end, start, width, b3) {
  if (!(start < end)) return 0;
  let pen = 1;
  let i = start;
  /**
   * @param {any} v
   * @returns {any}
   */
  const s16 = (v) => (v << 16) >> 16;
  for (let guard = 0; ; guard += 1) {
    if (guard > 200000) throw new RangeError('getWidth: runaway');
    const unit = widthUnit(bytes, i, b3);
    if (unit.lineEnd) return pen !== 1 ? s16(pen) : 0;
    const cand = pen + unit.add;
    i = unit.next;
    if (cand > width && width > 0) return s16(pen); // 0x7c55c -> 0x7c5d4: the previous pen
    if (i >= end) return cand !== 1 ? s16(cand) : 0; // 0x7c568 -> 0x7c654
    pen = cand > 1 ? cand + 1 : cand; // 0x7c570-0x7c578
  }
}

/**
 * @param {any} bytes
 * @param {any} start
 * @param {any} pos
 * @param {any} opts
 * @returns {any}
 */
export function resolveLookEscapeStep(bytes, start, pos, opts) {
  const nativeDigit = bytes[start + 1] ?? 0;
  const actualDigit = bytes[pos + 1] ?? 0;
  const digit = actualDigit !== nativeDigit
    && applyRoP4Patch(opts?.patchPolicy, 'ROP4-B10', 'efont.lookEscapeLen', { start, pos, nativeDigit, actualDigit })
    ? actualDigit
    : nativeDigit;
  return digit === 0x31 ? 3 : 4;
}

/** EFont::GetNextLenEvent(SDKString*, end, start, cur, flag) 0x7c0c0 (encoding 1 path): byte length from
 *  `start` that includes the next VISIBLE byte at or after start+cur (spaces/escapes/pause/speed/outline/look
 *  controls are skipped); with `flag` already set the first visible byte ends the search (0x7c10c/0x7c21c). */
/**
 * @param {any} bytes
 * @param {any} end
 * @param {any} start
 * @param {any} cur
 * @param {any} flag
 * @param {any} opts
 * @returns {any}
 */
export function getNextLenEvent(bytes, end, start, cur, flag, opts = {}) {
  let r5 = cur + start;
  let sb = flag ? 1 : 0;
  for (let guard = 0; r5 < end; guard += 1) {
    if (guard > 200000) throw new RangeError('getNextLenEvent: runaway');
    const fb = bytes[r5] ?? 0;
    if (fb === 0x20 || isEscape(fb) || isPauseChar(fb)) { r5 += 1; continue; } // 0x7c144/0x7c164
    if (isSpeedChar(fb) || isOutLineChar(fb)) { r5 += 2; sb = 1; continue; } // 0x7c1a8
    // 0x7c1f4: the look length digit is read at b[start + 1] (`ldr r1,[sp,#4]` = start+1), NOT b[r5 + 1]
    if (isLookChar(fb)) { r5 += resolveLookEscapeStep(bytes, start, r5, opts); sb = 1; continue; }
    if (sb) return r5 - start + 1; // 0x7c21c
    r5 += 1;
    sb = 1;
  }
  return end - start;
}

/** word delimiters of EFont::GetNextWordEvent 0x7bdbc (jump table 0x7be88: \n space ! , . ?). */
const WORD_END = new Set([0x0a, 0x20, 0x21, 0x2c, 0x2e, 0x3f]);

/** EFont::GetNextWordEvent(SDKString*, end, start, cur) 0x7bdbc. */
/**
 * @param {any} bytes
 * @param {any} end
 * @param {any} start
 * @param {any} cur
 * @returns {any}
 */
export function getNextWordEvent(bytes, end, start, cur) {
  let r5 = cur + start;
  for (let guard = 0; r5 < end; guard += 1) {
    if (guard > 200000) throw new RangeError('getNextWordEvent: runaway');
    const fb = bytes[r5] ?? 0;
    if (isEscape(fb) || isPauseChar(fb)) { r5 += 1; continue; }
    if (isSpeedChar(fb) || isOutLineChar(fb)) { r5 += 2; continue; }
    if (isLookChar(fb)) { r5 += lookLen(bytes, r5); continue; }
    if (WORD_END.has(fb)) return r5 - start + 1; // 0x7bf90
    r5 += (fb & 0x80) ? 2 : 1; // 0x7bf60
  }
  return end + 1 - start; // 0x7be14
}
