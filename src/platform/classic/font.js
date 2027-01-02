// @ts-check
/** Exact recovered bitmap-font pipeline (HF_Initialize / HF_DrawTextAnchorH3).
 *
 * Raw sources (lengths enforced by the build):
 * - t/RFTC 199B composition tables, t/RFTE 1045B ASCII (95x11),
 *   t/RFTK 7920B components (360x22), t/RFTT 4700B Johab (2350x2).
 * Korean composition ORs three 22-byte components; 11 rows x 16 cols
 * (bit 15 left), advance 11. ASCII 32..126: 8 cols MSB-first, 11 rows,
 * advance 7, drawn at y+2 vs the Korean baseline.
 * Browser-safe: Uint8Array/TextDecoder only, never Buffer/process/fs.
 * Font data is immutable; missing glyphs give an explicit diagnostic
 * plus an outline fallback box (never a fabricated letter).
 */

export const RFTC_LENGTH = 199;
export const RFTE_LENGTH = 1045;
export const RFTK_LENGTH = 7920;
export const RFTT_LENGTH = 4700;

export const KOREAN_ADVANCE = 11;
export const ASCII_ADVANCE = 7;
/** Inclusive occupied extent (native wrap rule: pen + extent must fit width). */
export const KOREAN_EXTENT = 10;
export const ASCII_EXTENT = 6;
/** Inline help-icon draw geometry (HF_DrawTextAnchorH3 at 0x48480..0x484ec). */
export const ICON_PIXEL_OFFSET = 3;
export const ICON_PRINTABLE_ADVANCE = 7;
export const KOREAN_ROWS = 11;
export const KOREAN_COLS = 16;
export const ASCII_COLS = 8;
export const ASCII_ROWS = 11;
export const ASCII_BASELINE_SHIFT = 2;
export const LINE_HEIGHT = 15;
export const ROW_UNION = 0xffc0;

export const KS_LEAD_MIN = 0xb0;
export const KS_LEAD_MAX = 0xc8;
export const KS_TRAIL_MIN = 0xa1;
export const KS_TRAIL_MAX = 0xfe;
export const KS_COUNT = 2350;
export const ASCII_MIN = 32;
export const ASCII_MAX = 126;
export const ASCII_COUNT = 95;

/**
 * @param {any} value
 * @param {any} length
 * @param {any} what
 */
function checkByteArray(value, length, what) {
  if (!(value instanceof Uint8Array) || value.length !== length) {
    throw new RangeError(`${what} must be a Uint8Array of length ${length}`);
  }
}

/**
 * @param {any} idx
 */
function checkIndex(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= KS_COUNT) {
    throw new RangeError(`korean index must be an integer 0..${KS_COUNT - 1}`);
  }
}

/**
 * KS pair -> 0..2349; throws RangeError outside lead b0..c8 / trail a1..fe.
 * @param {any} lead
 * @param {any} trail
 */
export function ksIndexForPair(lead, trail) {
  if (!Number.isInteger(lead) || !Number.isInteger(trail)) {
    throw new TypeError('KS pair bytes must be integers');
  }
  if (lead < KS_LEAD_MIN || lead > KS_LEAD_MAX) {
    throw new RangeError(`KS lead must be 0xb0..0xc8, got 0x${lead.toString(16)}`);
  }
  if (trail < KS_TRAIL_MIN || trail > KS_TRAIL_MAX) {
    throw new RangeError(`KS trail must be 0xa1..0xfe, got 0x${trail.toString(16)}`);
  }
  return (lead - KS_LEAD_MIN) * 94 + (trail - KS_TRAIL_MIN);
}

/**
 * Exact native composition of one 22-byte Korean glyph. Pure.
 * @param {any} C
 * @param {any} K
 * @param {any} T
 * @param {any} idx
 */
export function composeKoreanGlyphBytes(C, K, T, idx) {
  checkByteArray(C, RFTC_LENGTH, 'RFTC');
  checkByteArray(K, RFTK_LENGTH, 'RFTK');
  checkByteArray(T, RFTT_LENGTH, 'RFTT');
  checkIndex(idx);
  const j = (T[2 * idx] << 8) | T[2 * idx + 1];
  const cho = C[(j >> 10) & 31];
  const vowel = C[31 + ((j >> 5) & 31)];
  const final = C[62 + (j & 31)];
  const hasFinal = final ? 1 : 0;
  const choIdx = C[93 + 22 * hasFinal + vowel];
  const vowelIdx = C[137 + 20 * hasFinal + cho];
  const finalIdx = C[177 + vowel];
  if (choIdx === undefined || vowelIdx === undefined || finalIdx === undefined) {
    throw new RangeError(`font: composition table out of range at idx ${idx}`);
  }
  const initialOffset = 22 * cho + 440 * choIdx;
  const vowelOffset = 3520 + 22 * vowel + 484 * vowelIdx;
  const finalOffset = 5456 + 22 * final + 616 * finalIdx;
  const offsetChecks = /** @type {[number, string][]} */ ([[initialOffset, 'initial'], [vowelOffset, 'vowel'], [finalOffset, 'final']]);
  for (const [off, what] of offsetChecks) {
    if (!Number.isInteger(off) || off < 0 || off + 22 > RFTK_LENGTH) {
      throw new RangeError(`font: ${what} offset out of range at idx ${idx}: ${off}`);
    }
  }
  const out = new Uint8Array(22);
  for (let b = 0; b < 22; b++) {
    let v = K[initialOffset + b];
    if (vowel !== 0) v |= K[vowelOffset + b];
    if (hasFinal) v |= K[finalOffset + b];
    out[b] = v;
  }
  return out;
}

/**
 * OR-union of every row word across flat koreanBytes (idx-major, 22 each).
 * @param {any} koreanBytes
 */
export function rowUnionOfAll(koreanBytes) {
  if (!(koreanBytes instanceof Uint8Array) || koreanBytes.length !== KS_COUNT * 22) {
    throw new RangeError('koreanBytes must be a Uint8Array of length 51700');
  }
  let union = 0;
  for (let y = 0; y < KOREAN_ROWS; y++) {
    for (let idx = 0; idx < KS_COUNT; idx++) {
      const base = idx * 22 + 2 * y;
      union |= (koreanBytes[base] << 8) | koreanBytes[base + 1];
    }
  }
  return union;
}

/**
 * @param {any} ch
 */
function isSingleChar(ch) {
  if (typeof ch !== 'string') return false;
  const len = ch.length;
  if (len === 1) return true;
  if (len === 2) {
    const hi = ch.charCodeAt(0);
    const lo = ch.charCodeAt(1);
    return hi >= 0xd800 && hi <= 0xdbff && lo >= 0xdc00 && lo <= 0xdfff;
  }
  return false;
}

/**
 * @param {any} value
 * @param {any} length
 */
function isByteList(value, length) {
  return (Array.isArray(value) || value instanceof Uint8Array) && value.length === length;
}

/**
 * @param {any} d
 */
function checkFontDataShape(d) {
  if (!d || typeof d !== 'object' || d.schemaVersion !== 1) {
    throw new TypeError('font: fontData.schemaVersion 1 required');
  }
  if (!isByteList(d.asciiBytes, RFTE_LENGTH)) {
    throw new TypeError(`font: asciiBytes must be an array of length ${RFTE_LENGTH}`);
  }
  if (!isByteList(d.koreanBytes, KS_COUNT * 22)) {
    throw new TypeError(`font: koreanBytes must be an array of length ${KS_COUNT * 22}`);
  }
  if (!(Array.isArray(d.unicodeKeys) && d.unicodeKeys.length === KS_COUNT)) {
    throw new TypeError(`font: unicodeKeys must be an array of length ${KS_COUNT}`);
  }
  checkByteValues(d.asciiBytes, 'asciiBytes');
  checkByteValues(d.koreanBytes, 'koreanBytes');
  checkUnicodeKeys(d.unicodeKeys);
}

/**
 * @param {any} values
 * @param {any} what
 */
function checkByteValues(values, what) {
  if (values instanceof Uint8Array) return;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError(`font: ${what}[${i}] out of range`);
  }
}

/**
 * @param {any} keys
 */
function checkUnicodeKeys(keys) {
  const seen = new Set();
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!isSingleChar(k)) throw new TypeError(`font: unicodeKeys[${i}] must be one char`);
    if (seen.has(k)) throw new RangeError(`font: duplicate unicode key at ${i}`);
    seen.add(k);
  }
}

/**
 * @param {any} value
 */
export function isFontData(value) {
  try {
    checkFontDataShape(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Inclusive occupied extent for one character (native wrap: pen + extent <= width).
 * @param {any} ch
 */
export function extentForChar(ch) {
  const g = glyphForCharShim(ch);
  if (g === 'ascii') return ASCII_EXTENT;
  return KOREAN_EXTENT;
}

// Shim so extentForChar works without a font instance: ASCII iff code 32..126.
/**
 * @param {any} ch
 */
function glyphForCharShim(ch) {
  if (!isSingleChar(ch)) throw new TypeError('font: ch must be a single character');
  const code = ch.charCodeAt(0);
  if (ch.length === 1 && code >= ASCII_MIN && code <= ASCII_MAX) return 'ascii';
  return 'korean';
}

/** @param {any} state @param {any} idx @returns {any} */
function bitmapGlyphForIndex(state, idx) {
  checkIndex(idx);
  return state.koreanGlyphs[idx];
}

/** @param {any} state @param {any} ch @returns {any} */
function lookupBitmapGlyph(state, ch) {
  if (!isSingleChar(ch)) {
    throw new TypeError('font: ch must be a single character');
  }
  const ko = state.byChar.get(ch);
  if (ko !== undefined) return ko;
  if (ch.length === 1) {
    const code = ch.charCodeAt(0);
    if (code >= ASCII_MIN && code <= ASCII_MAX) return state.asciiGlyphs[code - ASCII_MIN];
  }
  return null;
}

/** @param {any} state @param {any} ch @returns {any} */
function bitmapGlyphForChar(state, ch) {
  const g = lookupBitmapGlyph(state, ch);
  if (g !== null) return g;
  return Object.freeze({ kind: 'missing', char: ch, advance: KOREAN_ADVANCE });
}

/** @param {any} state @param {any} ch @returns {any} */
function bitmapMissingGlyph(state, ch) {
  const g = lookupBitmapGlyph(state, ch);
  if (g !== null) throw new RangeError(`font: glyph present for ${JSON.stringify(ch)}`);
  const cp = ch.codePointAt(0);
  return Object.freeze({
    char: ch,
    codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
    message: `font: missing glyph for ${JSON.stringify(ch)}`,
  });
}

/** @param {any} state @param {any} ch @returns {any} */
function bitmapAdvanceForChar(state, ch) {
  const g = lookupBitmapGlyph(state, ch);
  return g !== null ? g.advance : KOREAN_ADVANCE;
}

/** @param {any} state @param {any} ch @returns {any} */
function bitmapHasChar(state, ch) {
  return lookupBitmapGlyph(state, ch) !== null;
}

/** @param {any} state @param {any} ch @returns {any} */
function bitmapExtentForChar(state, ch) {
  const g = lookupBitmapGlyph(state, ch);
  if (g !== null && g.kind === 'ascii') return ASCII_EXTENT;
  return KOREAN_EXTENT;
}

/** @param {any} state @param {any} text @returns {any} */
function bitmapMeasureLine(state, text) {
  if (typeof text !== 'string') throw new TypeError('font: text must be a string');
  let width = 0;
  const items = [];
  for (const ch of text) {
    const g = lookupBitmapGlyph(state, ch);
    const kind = g !== null ? g.kind : 'missing';
    const advance = g !== null ? g.advance : KOREAN_ADVANCE;
    items.push(Object.freeze({ char: ch, kind, advance, x: width }));
    width += advance;
  }
  return Object.freeze({ width, items: Object.freeze(items) });
}

/** @param {any} canvas @param {any} x @param {any} y @returns {void} */
function assertFontCanvas(canvas, x, y) {
  if (!canvas || typeof canvas.fillRect !== 'function' || typeof canvas.fillStyle === 'undefined') {
    throw new TypeError('font: ctx must be a Canvas2D context');
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new TypeError('font: x/y must be integers');
}

/** @param {any} args @returns {void} */
function drawFontFallbackBox(args) {
  const { canvas, x, y, w, h, color } = args;
  canvas.fillStyle = color;
  for (let i = 0; i < w; i++) {
    canvas.fillRect(x + i, y, 1, 1);
    canvas.fillRect(x + i, y + h - 1, 1, 1);
  }
  for (let j = 0; j < h; j++) {
    canvas.fillRect(x, y + j, 1, 1);
    canvas.fillRect(x + w - 1, y + j, 1, 1);
  }
  if (w > 2 && h > 2) canvas.fillRect(x + (w >> 1), y + (h >> 1), 1, 1);
}

/** @param {any} state @param {any} draw @returns {any} */
function blitBitmapGlyph(state, draw) {
  const { canvas, g, x, y, color } = draw;
  canvas.fillStyle = color;
  if (g === null) {
    drawFontFallbackBox({ canvas, x, y, w: KOREAN_ADVANCE, h: KOREAN_ROWS, color });
    return KOREAN_ADVANCE;
  }
  if (g.kind === 'korean') {
    const bytes = g.bytes;
    for (let row = 0; row < KOREAN_ROWS; row++) {
      const word = (bytes[2 * row] << 8) | bytes[2 * row + 1];
      if (word === 0) continue;
      let col = 0;
      while (col < KOREAN_COLS) {
        if ((word & (0x8000 >> col)) === 0) { col += 1; continue; }
        const start = col;
        col += 1;
        while (col < KOREAN_COLS && (word & (0x8000 >> col)) !== 0) col += 1;
        canvas.fillRect(x + start, y + row, col - start, 1);
      }
    }
    return KOREAN_ADVANCE;
  }
  const rowBytes = g.rowBytes;
  const baseY = y + state.asciiShift;
  for (let row = 0; row < ASCII_ROWS; row++) {
    const byte = rowBytes[row];
    if (byte === 0) continue;
    let col = 0;
    while (col < ASCII_COLS) {
      if ((byte & (0x80 >> col)) === 0) { col += 1; continue; }
      const start = col;
      col += 1;
      while (col < ASCII_COLS && (byte & (0x80 >> col)) !== 0) col += 1;
      canvas.fillRect(x + start, baseY + row, col - start, 1);
    }
  }
  return ASCII_ADVANCE;
}

/** @param {any} state @param {any} draw @returns {any} */
function drawBitmapGlyph(state, draw) {
  const { canvas, ch, x, y, color } = draw;
  assertFontCanvas(canvas, x, y);
  return blitBitmapGlyph(state, { canvas, g: lookupBitmapGlyph(state, ch), x, y, color });
}

/** @param {any} state @param {any} args @returns {any} */
function drawBitmapLine(state, args) {
  const { canvas, text, x, y, opts } = args;
  if (typeof text !== 'string') throw new TypeError('font: text must be a string');
  assertFontCanvas(canvas, x, y);
  const { color = '#ffffff', align = 'left', boxWidth = null } = opts;
  if (align !== 'left' && align !== 'center') throw new RangeError("font: align must be 'left' or 'center'");
  if (align === 'center' && (!Number.isInteger(boxWidth) || boxWidth < 0)) {
    throw new TypeError('font: boxWidth integer required for center');
  }
  const glyphs = [];
  const xs = [];
  let width = 0;
  for (const ch of text) {
    const g = lookupBitmapGlyph(state, ch);
    glyphs.push(g);
    xs.push(width);
    width += g !== null ? g.advance : KOREAN_ADVANCE;
  }
  const pen = align === 'center' ? x + ((boxWidth - width) >> 1) : x;
  for (let i = 0; i < glyphs.length; i++) {
    blitBitmapGlyph(state, { canvas, g: glyphs[i], x: pen + xs[i], y, color });
  }
  return Object.freeze({ width, drawn: glyphs.length });
}

/** @param {any} state @param {any} args @returns {any} */
function drawBitmapTextPage(state, args) {
  const { canvas, lines, x, y, opts } = args;
  if (!Array.isArray(lines)) throw new TypeError('font: lines must be an array');
  const { defaultColor = '#ffffff', colorOverride = null, lineHeight = LINE_HEIGHT } = opts;
  let drawn = 0;
  let width = 0;
  lines.forEach((line, li) => {
    const items = line.items || line;
    for (const it of items) {
      if (it.kind === 'icon') continue;
      const color = colorOverride ?? it.color ?? defaultColor;
      drawBitmapGlyph(state, { canvas, ch: it.char, x: x + (it.drawX ?? it.x), y: y + li * lineHeight, color });
      drawn += 1;
      width = Math.max(width, it.x + it.advance);
    }
  });
  return Object.freeze({ drawn, width });
}

/** @param {any} ascii @param {any} korean @param {any} keys @returns {any} */
function buildBitmapGlyphTables(ascii, korean, keys) {
  const koreanGlyphs = new Array(KS_COUNT);
  const byChar = new Map();
  for (let i = 0; i < KS_COUNT; i++) {
    const ch = keys[i];
    const desc = Object.freeze({
      kind: 'korean',
      index: i,
      unicode: ch,
      bytes: korean.subarray(i * 22, i * 22 + 22),
      advance: KOREAN_ADVANCE,
    });
    koreanGlyphs[i] = desc;
    byChar.set(ch, desc);
  }
  const asciiGlyphs = new Array(ASCII_COUNT);
  for (let i = 0; i < ASCII_COUNT; i++) {
    const code = ASCII_MIN + i;
    const base = i * ASCII_ROWS;
    asciiGlyphs[i] = Object.freeze({
      kind: 'ascii',
      char: String.fromCharCode(code),
      code,
      rowBytes: ascii.subarray(base, base + ASCII_ROWS),
      advance: ASCII_ADVANCE,
    });
  }
  return { koreanGlyphs, byChar, asciiGlyphs };
}

/** Build the immutable BitmapFont from parsed font.json data. `options.
 *  asciiBaselineShift` selects the ASCII ink offset inside the line cell: the
 *  shared packs (1/2/4/5/6) keep the historical +2, while pack 3's
 *  HF_DrawTextAnchorH2 ASCII arm adds 1 to the line y (`add r8,r2,#1`
  * @param {any} fontData
 */
export function createBitmapFont(fontData, { asciiBaselineShift = ASCII_BASELINE_SHIFT } = {}) {
  checkFontDataShape(fontData);
  if (!Number.isInteger(asciiBaselineShift)) throw new TypeError('font: asciiBaselineShift must be an integer');
  const asciiShift = asciiBaselineShift;
  const ascii = fontData.asciiBytes instanceof Uint8Array
    ? fontData.asciiBytes.slice()
    : Uint8Array.from(fontData.asciiBytes);
  const korean = fontData.koreanBytes instanceof Uint8Array
    ? fontData.koreanBytes.slice()
    : Uint8Array.from(fontData.koreanBytes);
  const keys = Object.freeze([...fontData.unicodeKeys]);

  const { koreanGlyphs, byChar, asciiGlyphs } = buildBitmapGlyphTables(ascii, korean, keys);

  const state = { koreanGlyphs, byChar, asciiGlyphs, asciiShift };

  const font = {
    data: Object.freeze({
      schemaVersion: 1,
      metrics: Object.freeze({ ...(fontData.metrics || {}) }),
      asciiBytes: ascii,
      koreanBytes: korean,
      unicodeKeys: keys,
    }),
    glyphForChar: (/** @type {any} */ ch) => bitmapGlyphForChar(state, ch),
    glyphForIndex: (/** @type {any} */ idx) => bitmapGlyphForIndex(state, idx),
    advanceForChar: (/** @type {any} */ ch) => bitmapAdvanceForChar(state, ch),
    extentForChar: (/** @type {any} */ ch) => bitmapExtentForChar(state, ch),
    hasChar: (/** @type {any} */ ch) => bitmapHasChar(state, ch),
    missingGlyph: (/** @type {any} */ ch) => bitmapMissingGlyph(state, ch),
    measureLine: (/** @type {any} */ text) => bitmapMeasureLine(state, text),
    asciiBaselineShift: asciiShift,
    drawGlyph: (/** @type {any} */ canvas, /** @type {any} */ ch, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color = '#ffffff') => drawBitmapGlyph(state, { canvas, ch, x, y, color }),
    drawLine: (/** @type {any} */ canvas, /** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ opts = {}) => drawBitmapLine(state, { canvas, text, x, y, opts }),
    drawTextPage: (/** @type {any} */ canvas, /** @type {any} */ lines, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ opts = {}) => drawBitmapTextPage(state, { canvas, lines, x, y, opts }),
    drawFallbackBox: (/** @type {any} */ canvas, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color) => drawFontFallbackBox({ canvas, x, y, w, h, color }),
  };
  return Object.freeze(font);
}
