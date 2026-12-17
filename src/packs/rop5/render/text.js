/** Pack-5 text layout (Gray City): UTF-8 stepping, wrap, align, line pitch.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`.
 * - size: `flSetSize` stores u16 px (`@0x1b3638`); `LoadFontFile` calls
 *   `FT_Set_Char_Size(face, size<<6, 0, 72, 0)` (`@0x1d3762`); size 0 means
 *   the default 14 (`@0x1d3830`). Size units are PIXELS (72 dpi => 1pt = 1px).
 * - metrics: `flCompleteInit @0x1d384a` floors FT 26.6 values x 1/64
 *   (literal `@0x1d3984`): ascender -> +8, descender -> +0xa, height =
 *   max(height, asc+desc) -> +6, max advance -> +4; letterspace +0xd reset 0.
 * - advance: `GetCharWidth @0x1d3175` = glyph.advance.x >> 6 (signed shift).
 * - layout step: `cSmartCacheFont::advance @0x1b3739`: cursor += charWidth +
 *   1 + letterSpace(u8); wrap to next line/page on overflow (returns 1).
 * - wrap: `EFont::GetByteLenPrintable @0x181ccd`: UTF-8 1-byte chars, or
 *   3-byte iff lead & 0xE0 == 0xE0 (NO 2-byte handling — quirk); greedy
 *   accumulate; break with carry when acc > max, clean break when acc == max;
 *   stops at end byte or max lines; returns bytes consumed.
 * - stepper: `EFont::GetNextLen @0x181c95` (quirk: after the first 3-byte
 *   char, 1-byte chars advance the cursor by 3 — replicated exactly).
 * - align: `GetXByAlign @0x181d95` / `GetYByAlign @0x181dab` (h: bit1 centre
 *   bit2 right; v: bit4 centre bit5 bottom; centre = base - (size>>1)).
 * - pitch: `DrawString @0x181dc1` advances Y by EFont+4 (render height) +
 *   EFont+0x28 (`SetLineHeight @0x181b61`); total =
 *   height*lines + lineHeight*(lines-1) (`GetTxtLineHeightPixel @0x181b65`).
 * - styles: fill `SetFontColor`, stroke `flSetFxParam_Stroke` (OutColor),
 *   bold 105/100 `flSetFxParam_Bold`, alpha% `flSetFxParam_Alpha`.
 * - legacy: `Euc2Ucs2 @0x1d3411` EUC-KR path (not implemented; P5-C owns
 *   string encodings — this module takes UTF-8 bytes / JS strings).
 *
 * Plan/paint split: layout is pure over a caller-supplied `measure` callback
 * (production: Canvas `measureText`; tests: stub tables). Paint is per-line
 * `fillText`/`strokeText` so Korean syllables keep browser shaping.
 */

import { alignCflX as alignRoP5X, alignCflY as alignRoP5Y } from '../../../platform/primitives/cfl-draw.js';
import {
  advanceCursor,
  totalLineHeight,
  utf8Step,
  wrapUtf8Bytes,
} from '../../../platform/ui-stack/text-layout.js';
import { rop5QuoteFontFamily } from './typography.js';

/** Default font size px when flSetSize(0) (`@0x1d3830`). */
export const ROP5_FONT_DEFAULT_SIZE = 14;

/** Normalize a set-size value to pixels (identity; 0 -> default 14). */
export function fontSizeRoP5(size) {
  return size === 0 ? ROP5_FONT_DEFAULT_SIZE : size;
}

/**
 * One UTF-8 step (`@0x181cf6`): lead & 0xE0 == 0xE0 -> 3 bytes, else 1.
 * There is no 2-byte case (U+0080..U+07FF decode as two 1-byte steps).
 */
export function utf8RoP5Step(bytes, pos) {
  return utf8Step(bytes, pos, { cflQuirk: true });
}

/**
 * Greedy wrap (`GetByteLenPrintable @0x181ccd`, byte-exact).
 * `measure(slice, start, len)` returns the pixel width of bytes
 * [start, start+len) as a 1-3 byte NUL-terminated unit.
 * @returns `{bytes, lines}` — bytes consumed from `start`, line breaks taken.
 */
export function wrapRoP5Bytes(bytes, start, end, maxWidth, maxLines, measure) {
  return wrapUtf8Bytes(bytes, start, end, {
    maxWidth,
    maxLines,
    measure,
    breakOnExactFit: true,
    cflQuirk: true,
  });
}

/**
 * Byte stepper (`GetNextLen @0x181c95`, quirk included): counts chars until
 * `count` is reached or `end` is hit; after the first 3-byte char, 1-byte
 * chars advance by 3. Returns bytes consumed from `start`.
 */
export function nextLenRoP5(bytes, start, end, count) {
  let pos = start;
  let n = 0;
  let seenWide = 0;
  for (;;) {
    if (pos >= end) break;
    if ((bytes[pos] & 0xe0) === 0xe0) {
      seenWide = 1;
      n = (n + 1) & 0xff;
      pos += 3;
    } else if (seenWide === 0) {
      pos += 1;
    } else {
      n = (n + 1) & 0xff;
      pos += 3;
    }
    const nS = n >= 0x80 ? n - 0x100 : n;
    if (nS === count) break;
  }
  return pos - start;
}

/**
 * Cursor advance (`advance @0x1b3739`): returns `{x, wrapped}` where x is
 * the new cursor and wrapped signals a line break (caller bumps Y).
 * `st` = {x, maxX}; pure (no page/line counters — the caller owns rows).
 */
export function advanceRoP5(st, charWidth, letterSpace) {
  return advanceCursor(st, charWidth, letterSpace);
}

/**
 * Block height (`GetTxtLineHeightPixel @0x181b65`):
 * lines <= 0 -> 0 else height*lines + lineHeight*(lines-1).
 */
export function lineHeightRoP5(height, lineHeight, lines) {
  return totalLineHeight(lines, height, lineHeight);
}

/** Line pitch inside `DrawString @0x181e7e`: height + lineHeight. */
export function linePitchRoP5(height, lineHeight) {
  return height + lineHeight;
}

/**
 * Unified glyph outline weight (px) for every RoP5 text pass. The native
 * `flSetFxParam_Stroke` width is unpinned; the port previously mixed `1px`
 * (this module) with `3px` (title panels), which made dialogue look thin and
 * title text fuzzy. One shared weight keeps both crisp and comparable.
 */
export const ROP5_TEXT_OUTLINE_WIDTH = 2;

/** Half-outline overhang in px; clip boxes grow by this so stroke edges stay whole. */
export function rop5TextOutlinePad(lineWidth = ROP5_TEXT_OUTLINE_WIDTH) {
  return Math.ceil(Math.max(0, lineWidth) / 2);
}

function fitSingleRowRoP5(bytes, start, end, maxWidth, measure) {
  let pos = start;
  let acc = 0;
  while (pos < end) {
    const len = utf8RoP5Step(bytes, pos);
    const stepEnd = Math.min(end, pos + len);
    const w = measure(bytes, pos, stepEnd - pos);
    if (pos > start && acc + w > maxWidth) break;
    pos = stepEnd;
    acc += w;
    if (acc >= maxWidth) break;
  }
  return pos - start;
}

/**
 * Lay out a UTF-8 byte string into aligned lines (pure; `DrawString` shape).
 * Explicit newlines (0x0A) force breaks; over-long lines wrap by `measure`
 * when `maxWidth` is finite. Widths exclude letterSpace (wrap quirk);
 * positions include the +1+letterSpace cursor step per char.
 * `font` = {height, lineHeight, letterSpace}.
 * @returns `{lines: [{bytes, start, len, x, y, w}], totalH}`.
 */
export function layoutRoP5Text(bytes, x, y, align, font, ...rest) {
  const [measure, maxWidth, maxLines] = rest;
  const rows = [];
  const hard = [];
  for (let i = 0; i <= bytes.length; i += 1) {
    if (i === bytes.length || bytes[i] === 0x0a) { hard.push(i); }
  }
  let segStart = 0;
  for (const segEnd of hard) {
    let p = segStart;
    if (p === segEnd) {
      rows.push({ start: p, len: 0 });
    }
    while (p < segEnd) {
      let len;
      if (maxWidth === undefined || maxWidth === null) {
        len = segEnd - p;
      } else {
        len = fitSingleRowRoP5(bytes, p, segEnd, maxWidth, measure);
        if (len === 0) len = utf8RoP5Step(bytes, p); // one char min (progress)
      }
      rows.push({ start: p, len });
      p += len;
      if (maxLines !== undefined && rows.length >= maxLines) break;
    }
    segStart = segEnd + 1;
    if (maxLines !== undefined && rows.length >= maxLines) break;
  }
  const totalH = lineHeightRoP5(font.height, font.lineHeight, rows.length);
  const y0 = alignRoP5Y(align, y, totalH);
  const pitch = linePitchRoP5(font.height, font.lineHeight);
  const lines = rows.map((r, i) => {
    let w = 0;
    let q = r.start;
    const qEnd = r.start + r.len;
    while (q < qEnd) {
      const l = utf8RoP5Step(bytes, q);
      w += measure(bytes, q, l);
      q += l;
    }
    // Rendered width walks the +1+letterSpace cursor (advance quirk).
    let adv = 0;
    q = r.start;
    while (q < qEnd) {
      const l = utf8RoP5Step(bytes, q);
      adv += measure(bytes, q, l) + 1 + font.letterSpace;
      q += l;
    }
    if (r.len > 0) adv -= 1 + font.letterSpace; // last step has no trailer
    return { bytes, start: r.start, len: r.len, x: alignRoP5X(align, x, w), y: y0 + i * pitch, w, advW: adv };
  });
  return { lines, totalH };
}

/**
 * Talk-box overflow rule (P5-Z §5, settled from the bytes — the phone lane's
 * "782 px box on a 358 px screen" question):
 *
 * 1. Width overflow never truncates: `cflTagLineString::CalculateLine`
 *    @0x198250 WRAPS at maxWidth — on overflow the cursor rewinds to the
 *    last break candidate r7 and the remainder starts the next line
 *    (`@0x198456 bls`, r7 audit in K-scene §2.4). There is no horizontal
 *    clip/ellipsis path anywhere in the tag renderer.
 * 2. Height overflow drops lines: `PrintTextStart` @0x1475c8 arms the
 *    typewriter with a line cap derived from the box (`EFont::SetTyping`
 *    @0x181c08, `round(H/fontH)` — K-scene §3), and
 *    `EFont::DrawTypingString` @0x182068 renders at most 10 lines
 *    (`[0x2c]` line flags, K-scene §3.1). Text beyond the cap is never
 *    painted — the native's own "truncation" mode, by LINES not pixels.
 * 3. The native never sees a narrower box than 782 px, because the design
 *    is the surface: Ux == Phy (@0x1b0ff8, no scale anywhere) and the only
 *    display-change entry `NotifyDisplayChanged` @0x10a150 is a two-byte
 *    stub. The talk box geometry is fixed per form (TalkS/TalkNa text
 *    width 832-50 = 782, TalkB 832-80 = 752 — K-scene §7); small UI swaps
 *    the PANEL rects (IsUseSmallUi @0x18135a), never the wrap width of a
 *    chosen panel.
 *
 * PORT RULE (this is a port-only decision, labelled as such): keep the
 * design-pixel layout EXACTLY (wrap at 782/752/910, drop lines past the
 * cap) and fit the 960x640 design onto a narrower surface with ONE uniform
 * ctx scale in the frame driver (the same transform the rest of the scene
 * already needs — a 960x640 scene cannot appear 1:1 on a 358 px canvas
 * either). Re-wrapping text to surface pixels would invent a layout the
 * binary has no code path for; scaling the finished design frame is the
 * only rule consistent with "no resize entry".
 */
export const ROP5_TALK_OVERFLOW_RULE = Object.freeze({
  horizontal: 'wrap', // CalculateLine @0x198250 / @0x198456
  vertical: 'drop-lines', // SetTyping cap @0x181c08 + 10-line flag @0x182068
  narrowSurface: 'uniform-scale', // port-only label; native has no resize @0x10a150
});

/** Line cap for a talk box: `round(H/fontH)` as fed to `EFont::SetTyping`
 * by `PrintTextStart` @0x1475c8 (K-scene §3), hard-clamped at the renderer's
 * 10-line limit (`DrawTypingString` @0x182068 `[0x2c]` flags — K-scene §3.1:
 * a taller box reveals at most 10 lines). */
export function talkLineCapRoP5(boxH, fontH) {
  if (!(fontH > 0)) throw new Error('rop5-text/bad-font-height');
  return Math.min(10, Math.round(boxH / fontH));
}

function resolveRoP5PaintStyle(style, plan) {
  const size = fontSizeRoP5(style.size || 0);
  const rawFamily = style.family ?? 'RoP5NanumGothic';
  const family = typeof rawFamily === 'string' && /[,\s]/.test(rawFamily)
    ? rop5QuoteFontFamily(rawFamily)
    : rawFamily;
  const nativeFace = typeof family === 'string'
    && (family.includes('RoP5Yba') || family.includes('RoP5NanumGothic'));
  const weight = (style.boldStrength || 100) > 100 && !nativeFace ? 'bold ' : '';
  const rawOffset = style.baselineOffset ?? plan.baselineOffset ?? 0;
  const baselineOffset = Number.isFinite(Number(rawOffset)) && Number(rawOffset) > 0
    ? Number(rawOffset)
    : 0;
  const rawLetterSpace = style.letterSpace ?? plan.letterSpace ?? 0;
  const letterSpace = Number.isFinite(Number(rawLetterSpace)) ? Number(rawLetterSpace) : 0;
  return {
    font: `${weight}${size}px ${family}`,
    baseline: baselineOffset > 0 ? 'alphabetic' : (style.baseline || 'top'),
    baselineOffset,
    letterSpace,
    alpha: (style.alpha === undefined ? 100 : style.alpha) / 100,
    doStroke: style.stroke !== null && style.stroke !== undefined,
    stroke: style.stroke,
    outlineWidth: style.outlineWidth ?? ROP5_TEXT_OUTLINE_WIDTH,
    fill: style.fill,
  };
}

/**
 * Paint a laid-out plan. `style` = {family, size, fill, stroke|null,
 * alpha (0-100), boldStrength (100|105), baseline, baselineOffset, letterSpace}.
 * stroke=null (or alpha 0) disables the outline pass; bold maps >100 to
 * font-weight bold only for non-RoP5 faces (native never enables SetFontBold).
 */
export function paintRoP5Text(ctx, plan, style) {
  const paint = resolveRoP5PaintStyle(style, plan);
  ctx.save();
  try {
    ctx.font = paint.font;
    ctx.textBaseline = paint.baseline;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    if (paint.letterSpace > 0 && 'letterSpacing' in ctx) ctx.letterSpacing = `${paint.letterSpace}px`;
    ctx.globalAlpha = paint.alpha;
    if (paint.doStroke) {
      ctx.strokeStyle = paint.stroke;
      ctx.lineWidth = paint.outlineWidth;
    }
    ctx.fillStyle = paint.fill;
    const dec = new TextDecoder();
    for (const ln of plan.lines) {
      const s = dec.decode(ln.bytes.subarray(ln.start, ln.start + ln.len));
      const drawY = ln.y + paint.baselineOffset;
      if (paint.doStroke) ctx.strokeText(s, ln.x, drawY);
      ctx.fillText(s, ln.x, drawY);
    }
  } finally {
    ctx.restore();
  }
  return plan.lines.length;
}
