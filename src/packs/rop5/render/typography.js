/** Pack-5 typography foundation (Gray City): canonical font slots, crisp CSS
 * font strings, baseline metrics, wrapping and native tag painting.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`.
 * - `cGameManager::CreateGraphics @0x109d88` registers ONLY two TrueType
 *   slots: slot 0 `yba.ttf` (윤바탕150 serif; big UI size 38 / height 50 /
 *   baselineOffset 40 / letterSpace 1; small UI size 28 / height 36 /
 *   baselineOffset 29 / letterSpace 1) and slot 1 `NanumGothic.ttf`
 *   (나눔고딕 Bold, SFNT usWeightClass 600 + macStyle 1; size 20 / height 24 /
 *   baselineOffset 19 / letterSpace 0 for both big and small UI;
 *   `cflFreeTypeFont::flCompleteInit 0x1d38de..ec`
 *   height=max(23,asc19+desc5), baseline=24-5, proven by 127 measured
 *   native slot-1 text ops).
 * - `DrawCharImpl @0x1d32ee` places the alphabetic baseline at
 *   `lineTopY + baselineOffset`.
 * - `cSmartCacheFont::flDrawText @0x1b5208` draws an 8-neighbor ±1px outline
 *   (`lineWidth: 2`, round join/cap, miterLimit 2); miter joins spike Hangul
 *   strokes (`ㅅ, ㅈ, ㅊ`) so the port uses round joins.
 * - `EFont::GetByteLenPrintable @0x181ccd` / `cflTagString::CalculateLine
 *   @0x198250` wraps greedily by character width, parses `\x07` + digit color
 *   runs (`ROP5_HIGHLIGHT_COLORS`) and `\x0b` pop, and never passes `maxW` as
 *   a 4th `fillText`/`strokeText` argument (no horizontal squashing).
 * - `EFont::SetFontBold` is never called with `true` in native
 *   (`PrintTextStart` always passes 0), so RoP5 faces must not receive
 *   synthetic CSS bold on top of their own weights.
 * @module render/rop5/typography
 */

const ROP5_DEFAULT_FONT_SIZE = 14;
const ROP5_DEFAULT_FONT_FAMILY = 'RoP5NanumGothic';
const ROP5_TEXT_OUTLINE_SLACK = 2;
const ROP5_TAG_COLOR_ON = 0x07;
const ROP5_TAG_STYLE_POP = 0x0b;
const ROP5_ASCII_ZERO = 0x30;
const ROP5_ASCII_NINE = 0x39;

/** Highlight colour table @0x27e4cc (10 ARGB u32), identical to
 * `ROP5_HIGHLIGHT_COLORS` in `ui/dialogue.js`. Kept as a local shared
 * constant so the render layer does not import the ui layer (avoids a
 * `text.js -> typography.js -> dialogue.js -> text.js` module cycle). */
const ROP5_TEXT_COLOR_HEX = Object.freeze([
  '#ffffff', '#000000', '#0f6edf', '#1043e8', '#14b5e3',
  '#4df0cf', '#f5a11d', '#bbbbbb', '#ff9d90', '#a8a8a8',
]);

const ROP5_GENERIC_FAMILIES = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy',
  'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded',
  'math', 'emoji', 'fangsong',
]);

const ROP5_FONT_FACE_SPECS = Object.freeze([
  Object.freeze({ family: 'RoP5Yba', file: 'fonts/yba.ttf', descriptors: null }),
  Object.freeze({ family: 'RoP5NanumGothic', file: 'fonts/NanumGothic.ttf', descriptors: Object.freeze({ weight: '400', style: 'normal' }) }),
  Object.freeze({ family: 'RoP5NanumGothic', file: 'fonts/NanumGothic.ttf', descriptors: Object.freeze({ weight: '700', style: 'normal' }) }),
]);

function rop5FreezeFontSpec(spec) {
  return Object.freeze({ ...spec });
}

const ROP5_SLOT0_BIG = rop5FreezeFontSpec({
  id: 0,
  family: 'RoP5Yba',
  cssFamily: '"RoP5Yba", serif',
  size: 38,
  height: 50,
  baselineOffset: 40,
  letterSpace: 1,
  lineHeight: 0,
});

const ROP5_SLOT0_SMALL = rop5FreezeFontSpec({
  id: 0,
  family: 'RoP5Yba',
  cssFamily: '"RoP5Yba", serif',
  size: 28,
  height: 36,
  baselineOffset: 29,
  letterSpace: 1,
  lineHeight: 0,
});

const ROP5_SLOT1 = rop5FreezeFontSpec({
  id: 1,
  family: 'RoP5NanumGothic',
  cssFamily: '"RoP5NanumGothic", sans-serif',
  size: 20,
  height: 24,
  baselineOffset: 19,
  letterSpace: 0,
  lineHeight: 0,
});

/** Canonical native font slot table (`CreateGraphics @0x109d88`), frozen. */
export const ROP5_FONT_SLOTS = Object.freeze({
  slot0: Object.freeze({ big: ROP5_SLOT0_BIG, small: ROP5_SLOT0_SMALL }),
  slot1: ROP5_SLOT1,
});

/** Resolve a native font slot (`0` or `1`); small UI selects `slot0.small`. */
export function rop5FontSlot(slotId, smallUi = false) {
  const id = typeof slotId === 'string' ? slotId.trim() : slotId;
  if (id === 1 || id === '1' || id === 'slot1' || id === 'slot-1') {
    return ROP5_FONT_SLOTS.slot1;
  }
  return smallUi === true ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
}

function rop5FamilyText(fontSpec) {
  if (!fontSpec || typeof fontSpec !== 'object') return '';
  const family = typeof fontSpec.family === 'string' ? fontSpec.family.trim() : '';
  if (family !== '') return family;
  return typeof fontSpec.cssFamily === 'string' ? fontSpec.cssFamily.trim() : '';
}

/** Alphabetic baseline offset: explicit metric first, then family ratio. */
export function rop5BaselineOffset(fontSpec) {
  if (!fontSpec || typeof fontSpec !== 'object') return 0;
  if (Number.isFinite(fontSpec.baselineOffset)) return fontSpec.baselineOffset;
  const size = Number(fontSpec.size);
  if (!Number.isFinite(size) || size <= 0) return 0;
  const family = rop5FamilyText(fontSpec);
  if (family.includes('RoP5Yba')) return Math.round(size * 1.0526);
  if (family.includes('RoP5NanumGothic')) {
    if (size === ROP5_SLOT1.size) return ROP5_SLOT1.baselineOffset;
    return Math.round(size * 0.90);
  }
  return 0;
}

function rop5QuoteSingleFamily(part) {
  const trimmed = part.trim();
  if (trimmed === '') return '';
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) return trimmed;
  if (ROP5_GENERIC_FAMILIES.has(trimmed.toLowerCase())) return trimmed;
  if (!/\s/.test(trimmed)) return trimmed;
  return `"${trimmed.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Quote/normalize a CSS font-family token list (canonical RoP5 families). */
export function rop5QuoteFontFamily(family) {
  if (typeof family !== 'string') return 'sans-serif';
  const text = family.trim();
  if (text === '') return 'sans-serif';
  if (text.startsWith('"') || text.startsWith("'")) return text;
  if (!text.includes(',')) return rop5QuoteSingleFamily(text);
  const parts = text.split(',').map(rop5QuoteSingleFamily).filter((part) => part !== '');
  return parts.length > 0 ? parts.join(', ') : 'sans-serif';
}

function rop5NormalizeFont(fontSpec) {
  const spec = fontSpec && typeof fontSpec === 'object' ? fontSpec : {};
  const rawSize = Number(spec.size);
  const size = Number.isFinite(rawSize) && rawSize > 0
    ? Math.max(1, Math.round(rawSize))
    : ROP5_DEFAULT_FONT_SIZE;
  return { spec, size };
}

function rop5LetterSpace(fontSpec) {
  const raw = Number(fontSpec?.letterSpace);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/** Active FreeType 2 metrics (`rop5-font-metrics-v1`); null = ctx fallback. */
let activeFontMetrics = null;

export function setRop5FontMetrics(metrics) {
  if (metrics === null || metrics === undefined) {
    activeFontMetrics = null;
    return null;
  }
  const valid = metrics && typeof metrics === 'object'
    && metrics.format === 'rop5-font-metrics-v1'
    && metrics.slots && typeof metrics.slots === 'object';
  if (!valid) {
    throw new TypeError('setRop5FontMetrics: expected rop5-font-metrics-v1 metrics object with slots object');
  }
  activeFontMetrics = metrics;
  return activeFontMetrics;
}

export function getRop5FontMetrics() {
  return activeFontMetrics;
}

export function resolveRop5MetricsSlot(fontSpec, metrics = getRop5FontMetrics()) {
  if (!metrics?.slots) return null;
  const { size } = rop5NormalizeFont(fontSpec);
  const slotKey = fontSpec?.id === 1 || fontSpec?.id === '1'
    || /RoP5NanumGothic|Nanum/i.test(rop5FamilyText(fontSpec))
    ? 'slot1'
    : size >= 34 ? 'slot0_big' : 'slot0_small';
  const slot = metrics.slots[slotKey];
  if (!slot) return null;
  return { slot, slotKey, scale: slot.size > 0 ? size / slot.size : 1 };
}

function rop5IsWideCodePoint(cp) {
  return (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x2e80 && cp <= 0xa4cf)
    || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0x20000 && cp <= 0x2fffd) || (cp >= 0x30000 && cp <= 0x3fffd);
}

export function measureRop5CharWidth(ch, fontSpec, metrics = getRop5FontMetrics()) {
  const resolved = resolveRop5MetricsSlot(fontSpec, metrics);
  if (!resolved) return null;
  const cp = String(ch).codePointAt(0);
  if (cp === undefined) return 0;
  const single = String.fromCodePoint(cp);
  const { slot, scale } = resolved;
  let adv;
  if (cp >= 0x20 && cp <= 0x7e && slot.ascii?.[cp - 0x20] != null) adv = slot.ascii[cp - 0x20];
  else if (slot.hangulOverrides?.[single] != null) adv = slot.hangulOverrides[single];
  else if (slot.extra?.[single] != null) adv = slot.extra[single];
  else if (rop5IsWideCodePoint(cp)) adv = slot.hangulDefault ?? slot.ascii?.[63 - 32] ?? 0;
  else adv = slot.ascii?.[63 - 32] ?? 0;
  return scale === 1 ? adv : Math.round(adv * scale);
}

function rop5MetricsLetterSpace(fontSpec, resolved) {
  if (fontSpec && typeof fontSpec === 'object'
    && fontSpec.letterSpace !== undefined && fontSpec.letterSpace !== null) {
    return rop5LetterSpace(fontSpec);
  }
  const slotSpace = Number(resolved.slot.letterSpace);
  return (Number.isFinite(slotSpace) ? slotSpace : 0) * resolved.scale;
}

/** Format a crisp CSS font string without faux-bold on native RoP5 faces. */
export function formatRop5CssFont(fontSpec) {
  const { spec, size } = rop5NormalizeFont(fontSpec);
  const family = rop5FamilyText(spec);
  const rawFamily = family !== '' ? family : ROP5_DEFAULT_FONT_FAMILY;
  const cssFamily = typeof spec.cssFamily === 'string' && spec.cssFamily.trim() !== ''
    ? spec.cssFamily.trim()
    : rop5QuoteFontFamily(rawFamily);
  const nativeBold = /RoP5NanumGothic|RoP5Yba/i.test(rawFamily);
  const bold = spec.bold === true && !nativeBold ? 'bold ' : '';
  return `${bold}${size}px ${cssFamily}`;
}

function rop5CodePointCount(str) {
  let count = 0;
  for (let i = 0; i < str.length; i += 1) {
    const cp = str.codePointAt(i);
    if (cp > 0xffff) i += 1;
    count += 1;
  }
  return count;
}

/** Measure text with the canonical CSS font + native letter spacing. */
export function measureRop5Text(ctx, text, fontSpec) {
  const str = text === undefined || text === null ? '' : String(text);
  const metrics = fontSpec?.metrics ?? getRop5FontMetrics();
  const resolved = metrics ? resolveRop5MetricsSlot(fontSpec, metrics) : null;
  if (resolved) {
    if (str === '') return 0;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < str.length; i += 1) {
      const cp = str.codePointAt(i);
      if (cp === undefined) break;
      if (cp > 0xffff) i += 1;
      count += 1;
      sum += measureRop5CharWidth(String.fromCodePoint(cp), fontSpec, metrics) ?? 0;
    }
    return sum + Math.max(0, count - 1) * rop5MetricsLetterSpace(fontSpec, resolved);
  }
  if (!ctx || typeof ctx.measureText !== 'function') return 0;
  const hasSpacing = 'letterSpacing' in ctx;
  const prevFont = ctx.font;
  const prevSpacing = hasSpacing ? ctx.letterSpacing : undefined;
  const letterSpace = rop5LetterSpace(fontSpec);
  try {
    ctx.font = formatRop5CssFont(fontSpec);
    if (hasSpacing) ctx.letterSpacing = `${letterSpace}px`;
    const raw = Number(ctx.measureText(str).width);
    const measured = Number.isFinite(raw) ? raw : 0;
    if (hasSpacing || letterSpace <= 0) return measured;
    const count = rop5CodePointCount(str);
    return measured + Math.max(0, count - 1) * letterSpace;
  } finally {
    if (prevFont === undefined) delete ctx.font;
    else ctx.font = prevFont;
    if (hasSpacing) ctx.letterSpacing = prevSpacing;
  }
}

function rop5DecodeText(text) {
  if (text instanceof Uint8Array) return new TextDecoder().decode(text).replace(/\r\n?/g, '\n');
  if (typeof text === 'string') return text.replace(/\r\n?/g, '\n');
  if (text === null || text === undefined) return '';
  return String(text).replace(/\r\n?/g, '\n');
}

function rop5ParseStyledChars(text, baseColor = null) {
  const str = rop5DecodeText(text);
  const out = [];
  const stack = [];
  let color = baseColor;
  let i = 0;
  while (i < str.length) {
    const cp = str.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    i += ch.length;
    if (cp === ROP5_TAG_COLOR_ON) {
      const next = str.charCodeAt(i);
      if (next >= ROP5_ASCII_ZERO && next <= ROP5_ASCII_NINE) {
        stack.push(color);
        color = ROP5_TEXT_COLOR_HEX[next - ROP5_ASCII_ZERO];
        i += 1;
      }
      continue;
    }
    if (cp === ROP5_TAG_STYLE_POP) {
      if (stack.length > 0) color = stack.pop();
      continue;
    }
    if (cp < 0x20 && cp !== 0x0a && cp !== 0x09) continue;
    out.push({ ch, color });
  }
  return out;
}

function rop5JoinStyled(chars) {
  let out = '';
  for (const item of chars) out += item.ch;
  return out;
}

function rop5SplitStyledParagraphs(chars) {
  const paragraphs = [];
  let current = [];
  for (const item of chars) {
    if (item.ch === '\n') {
      paragraphs.push(current);
      current = [];
    } else {
      current.push(item);
    }
  }
  paragraphs.push(current);
  return paragraphs;
}

function rop5MeasureChars(ctx, chars, fontSpec) {
  return measureRop5Text(ctx, rop5JoinStyled(chars), fontSpec);
}

// CalculateLine and the dialogue wait cursor share the same advances.
// EFont adds spacing after each printable glyph except a space.
export function measureRop5DialogueAdvance(ctx, text, fontSpec) {
  const metrics = getRop5FontMetrics();
  const spacing = rop5LetterSpace(fontSpec);
  let width = 0;
  for (const ch of text) {
    const advance = measureRop5CharWidth(ch, fontSpec, metrics);
    if (advance === null) return measureRop5Text(ctx, text, fontSpec);
    width += advance + (ch === ' ' ? 0 : spacing);
  }
  return width;
}

function rop5WrapStyledParagraph(ctx, chars, maxW, fontSpec, dialogue = false) {
  if (chars.length === 0) return [[]];
  const lines = [];
  let line = [];
  let advance = 0;
  for (const item of chars) {
    if (dialogue) {
      const w = measureRop5DialogueAdvance(ctx, item.ch, fontSpec);
      if (line.length && item.ch !== ' ' && item.ch !== '\t' && advance + w > maxW) {
        lines.push(line);
        line = [];
        advance = 0;
      }
      line.push(item);
      advance += w;
      continue;
    }
    if (line.length === 0) {
      line = [item];
      continue;
    }
    // ARM32 CalculateLine: space/tab accumulate unchecked, never trigger
    // the overflow check (@0x198368; layoutRoP5Dialogue in dialogue.js).
    if (item.ch === ' ' || item.ch === '\t') {
      line.push(item);
      continue;
    }
    if (rop5MeasureChars(ctx, line.concat([item]), fontSpec) <= maxW) {
      line.push(item);
    } else {
      lines.push(line);
      line = [item];
    }
  }
  if (line.length > 0 || lines.length === 0) lines.push(line);
  return lines;
}

function rop5LayoutStyledLines(ctx, text, opts, fontSpec) {
  const chars = rop5ParseStyledChars(text);
  const paragraphs = rop5SplitStyledParagraphs(chars);
  const rawMaxW = Number(opts.maxW);
  const canWrap = opts.wrap === true && Number.isFinite(rawMaxW) && rawMaxW > 0;
  const lines = [];
  for (const para of paragraphs) {
    const part = canWrap ? rop5WrapStyledParagraph(ctx, para, rawMaxW, fontSpec, opts.dialogue) : [para];
    for (const line of part) lines.push(line);
  }
  if (Number.isInteger(opts.firstLine) && opts.firstLine > 0) lines.splice(0, opts.firstLine);
  const rawMaxLines = Number(opts.maxLines);
  if (Number.isFinite(rawMaxLines) && rawMaxLines > 0) {
    return lines.slice(0, Math.floor(rawMaxLines));
  }
  return lines;
}

/** Wrap text to `maxW` lines, preserving spaces/newlines and stripping tags. */
export function wrapRop5TextLines(ctx, text, maxW, fontSpec, dialogue = false) {
  const lines = rop5LayoutStyledLines(ctx, text, { wrap: true, maxW, maxLines: 0, dialogue }, fontSpec);
  return lines.map(rop5JoinStyled);
}

function rop5StyledToRuns(chars) {
  const runs = [];
  for (const item of chars) {
    const last = runs[runs.length - 1];
    if (last && last.color === item.color) last.text += item.ch;
    else runs.push({ text: item.ch, color: item.color });
  }
  return runs;
}

function rop5ClipBlock(ctx, x, y, w, h) {
  if (typeof ctx.beginPath !== 'function' || typeof ctx.rect !== 'function' || typeof ctx.clip !== 'function') {
    return;
  }
  const pad = ROP5_TEXT_OUTLINE_SLACK;
  ctx.beginPath();
  ctx.rect(x - pad, y - pad, w + pad * 2, h + pad * 2);
  ctx.clip();
}

function rop5HorizontalStart(align, x, w, lineWidth) {
  const boxW = Number.isFinite(w) && w > 0 ? w : 0;
  if (align === 'center' || align === 'centre') return x + (boxW - lineWidth) / 2;
  if (align === 'right' || align === 'end') return x + boxW - lineWidth;
  return x;
}

function rop5VerticalStart(valign, y, h, totalH) {
  const boxH = Number.isFinite(h) && h > 0 ? h : 0;
  if (valign === 'middle' || valign === 'center') return y + (boxH - totalH) / 2;
  if (valign === 'bottom' || valign === 'end') return y + boxH - totalH;
  return y;
}

/** Resolved native glyph advances for opt-in painting; null without metrics. */
function rop5GlyphAdvanceContext(fontSpec) {
  const metrics = fontSpec?.metrics ?? getRop5FontMetrics();
  if (!metrics) return null;
  const resolved = resolveRop5MetricsSlot(fontSpec, metrics);
  if (!resolved) return null;
  return { metrics, letterSpace: rop5MetricsLetterSpace(fontSpec, resolved) };
}

/**
 * Paint styled runs code point by code point. Advances are measured once
 * into an unrounded pen; only the final x/y passed to canvas are rounded.
 * All strokes in a run precede its fills so outlines are not overpainted.
 */
function rop5DrawStyledGlyphLine(ctx, runs, lineX, drawY, style, glyphCtx) {
  const { fontSpec } = style;
  const roundedY = Math.round(drawY);
  let pen = lineX;
  for (const run of runs) {
    if (run.text === '') continue;
    const glyphs = [];
    for (const ch of run.text) {
      glyphs.push({ ch, x: Math.round(pen) });
      const advance = measureRop5CharWidth(ch, fontSpec, glyphCtx.metrics) ?? 0;
      pen += advance + glyphCtx.letterSpace;
    }
    ctx.fillStyle = run.color ?? style.fill;
    if (style.doStroke) {
      for (const glyph of glyphs) ctx.strokeText(glyph.ch, glyph.x, roundedY);
    }
    for (const glyph of glyphs) ctx.fillText(glyph.ch, glyph.x, roundedY);
  }
}

function rop5DrawStyledLine(ctx, chars, lineX, drawY, style) {
  const { fontSpec } = style;
  const runs = rop5StyledToRuns(chars);
  if (style.glyphAdvances === true) {
    const glyphCtx = rop5GlyphAdvanceContext(fontSpec);
    if (glyphCtx) {
      rop5DrawStyledGlyphLine(ctx, runs, lineX, drawY, style, glyphCtx);
      return;
    }
  }
  const letterSpace = rop5LetterSpace(fontSpec);
  let runX = lineX;
  for (let i = 0; i < runs.length; i += 1) {
    const run = runs[i];
    if (run.text === '') continue;
    ctx.fillStyle = run.color ?? style.fill;
    if (style.doStroke) ctx.strokeText(run.text, runX, drawY);
    ctx.fillText(run.text, runX, drawY);
    const trailing = i + 1 < runs.length ? letterSpace : 0;
    runX += measureRop5Text(ctx, run.text, fontSpec) + trailing;
  }
}

function rop5Number(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function rop5BlockGeometry(o, fontSpec) {
  const { size } = rop5NormalizeFont(fontSpec);
  const height = Number.isFinite(fontSpec.height) && fontSpec.height > 0 ? fontSpec.height : size;
  const lineHeightGap = Number.isFinite(fontSpec.lineHeight) && fontSpec.lineHeight > 0 ? fontSpec.lineHeight : 0;
  const rawLineGap = o.lineGap === undefined ? 0 : Number(o.lineGap);
  const lineGap = Number.isFinite(rawLineGap) ? rawLineGap : 0;
  return {
    height,
    pitch: height + lineHeightGap + lineGap,
    baselineOffset: rop5BaselineOffset(fontSpec),
  };
}

function rop5BlockBox(o) {
  return {
    x: rop5Number(o.x, 0),
    y: rop5Number(o.y, 0),
    w: rop5Number(o.w, 0),
    h: rop5Number(o.h, 0),
  };
}

function rop5BlockPaintStyle(o) {
  const fill = typeof o.fill === 'string' ? o.fill : '#ffffff';
  const outline = o.outline === undefined ? '#000000' : o.outline;
  const rawStrokeW = o.strokeWidth === undefined ? 2 : Number(o.strokeWidth);
  const strokeWidth = Number.isFinite(rawStrokeW) && rawStrokeW > 0 ? rawStrokeW : 0;
  const doStroke = outline !== null && outline !== '' && strokeWidth > 0;
  const rawAlpha = o.alpha === undefined ? 1 : Number(o.alpha);
  const alpha = Number.isFinite(rawAlpha) ? Math.max(0, Math.min(1, rawAlpha)) : 1;
  return { fill, outline, strokeWidth, doStroke, alpha };
}

function rop5ApplyBlockStyles(ctx, fontSpec, geom, style) {
  ctx.font = formatRop5CssFont(fontSpec);
  ctx.textBaseline = geom.baselineOffset > 0 ? 'alphabetic' : 'top';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.miterLimit = 2;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${rop5LetterSpace(fontSpec)}px`;
  ctx.globalAlpha = style.alpha;
  if (style.doStroke) {
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = style.strokeWidth;
  }
}

function rop5PaintStyledLines(ctx, lines, info) {
  for (let i = 0; i < lines.length; i += 1) {
    const chars = lines[i];
    const lineText = rop5JoinStyled(chars);
    const lineW = measureRop5Text(ctx, lineText, info.fontSpec);
    const lineX = rop5HorizontalStart(info.align, info.x, info.w, lineW);
    const lineTop = info.startY + i * info.pitch;
    const drawY = lineTop + (info.baselineOffset > 0 ? info.baselineOffset : 0);
    rop5DrawStyledLine(ctx, chars, lineX, drawY, info);
  }
}

/**
 * Paint a native-metric RoP5 text block with tag runs, wrapping and outline.
 * Opt-in `glyphAdvances: true` paints one Unicode code point at a time with
 * native per-glyph advances, since browser kerning/shaping in a whole-run
 * draw can drift from native EFont advances; without resolvable metrics the
 * default whole-run painting is used unchanged.
 */
export function paintRop5TextBlock(ctx, opts = {}) {
  if (!ctx || typeof ctx.fillText !== 'function') return 0;
  const o = opts && typeof opts === 'object' ? opts : {};
  if (o.text === null || o.text === undefined) return 0;
  const fontSpec = o.font && typeof o.font === 'object' ? o.font : ROP5_FONT_SLOTS.slot1;
  const geom = rop5BlockGeometry(o, fontSpec);
  const box = rop5BlockBox(o);
  const paint = rop5BlockPaintStyle(o);
  const lines = rop5LayoutStyledLines(ctx, o.text, {
    wrap: o.wrap === true,
    maxW: box.w,
    maxLines: o.maxLines,
    firstLine: o.firstLine,
    dialogue: o.dialogue,
  }, fontSpec);
  if (lines.length === 0) return 0;
  const totalH = geom.height + geom.pitch * (lines.length - 1);
  const startY = rop5VerticalStart(o.valign, box.y, box.h, totalH);
  const info = {
    ...box,
    fill: paint.fill,
    doStroke: paint.doStroke,
    align: o.align,
    startY,
    pitch: geom.pitch,
    baselineOffset: geom.baselineOffset,
    glyphAdvances: o.glyphAdvances === true,
    fontSpec,
  };
  const canSave = typeof ctx.save === 'function';
  if (canSave) ctx.save();
  try {
    if (o.clip !== false && box.w > 0 && box.h > 0) rop5ClipBlock(ctx, box.x, box.y, box.w, box.h);
    rop5ApplyBlockStyles(ctx, fontSpec, geom, paint);
    rop5PaintStyledLines(ctx, lines, info);
    return lines.length;
  } finally {
    if (canSave && typeof ctx.restore === 'function') ctx.restore();
  }
}

function rop5FontUrl(base, file) {
  const prefix = typeof base === 'string' && base.trim() !== ''
    ? `${base.trim().replace(/\/+$/, '')}/`
    : '';
  return `${prefix}${file}`;
}

/** Register Pack-5 FontFaces and await loading; safe no-op outside browsers. */
export async function ensureRop5FontsLoaded(assetBaseUrl, doc, win) {
  const targetDoc = doc ?? globalThis.document;
  const targetWin = win ?? globalThis.window;
  const FaceCtor = targetWin?.FontFace ?? globalThis.FontFace;
  const fonts = targetDoc?.fonts;
  if (!targetDoc || typeof FaceCtor !== 'function' || !fonts
    || typeof fonts.add !== 'function' || typeof fonts.load !== 'function') {
    return { ok: false };
  }
  let loaded = true;
  for (const spec of ROP5_FONT_FACE_SPECS) {
    const source = `url("${rop5FontUrl(assetBaseUrl, spec.file)}")`;
    try {
      const face = spec.descriptors
        ? new FaceCtor(spec.family, source, { ...spec.descriptors })
        : new FaceCtor(spec.family, source);
      fonts.add(face);
      await face.load();
    } catch {
      /* expected: an unavailable face leaves the family on browser fallback */
      loaded = false;
    }
  }
  try {
    await Promise.all([
      fonts.load('38px "RoP5Yba"', '회색도시'),
      fonts.load('20px "RoP5NanumGothic"', '회색도시'),
    ]);
  } catch {
    /* expected: FontFaceSet.load rejection leaves fallback fonts usable */
    loaded = false;
  }
  return loaded ? { ok: true } : { ok: false };
}
