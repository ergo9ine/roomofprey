// @ts-check
/**
 * Pure UTF-8 / CJK typography layout helpers shared by Pack 5 (`libmyst`) and
 * Pack 6 (`libmyst2`).
 *
 * The byte-level rules mirror the native `EFont` math exactly:
 * - `utf8Step`: Pack 5/6 quirk — a lead byte with `& 0xe0 === 0xe0` is 3 bytes,
 *   every other lead is 1 (no 2-byte case). Standard UTF-8 widths are available
 *   with `cflQuirk: false`.
 * - `advanceCursor`: `x + 1 + letterSpace + charWidth`, wrapping to `x = 0`.
 * - `wrapUtf8Bytes`: greedy accumulate; break-with-carry on overflow; Pack 5
 *   also breaks cleanly on an exact fit, Pack 6 continues.
 * - `totalLineHeight`: `height * lines + lineHeight * (lines - 1)`.
 *
 * No DOM, canvas or pack imports. Game-specific wrapping rules stay in packs.
 */

/**
 * @typedef {{ x: number, maxX: number }} CursorState
 * @typedef {{ x: number, wrapped: boolean }} CursorAdvance
 * @typedef {{ bytes: number, lines: number }} ByteWrapResult
 * @typedef {(bytes: ArrayLike<number>, start: number, len: number) => number} ByteMeasure
 * @typedef {object} ByteWrapOptions
 * @property {number} maxWidth
 * @property {number} maxLines
 * @property {ByteMeasure} measure
 * @property {boolean} [breakOnExactFit]
 * @property {boolean} [cflQuirk]
 * @typedef {{ text: string, width: number }} TextLine
 * @typedef {(char: string) => number} CharMeasure
 * @typedef {object} TextWrapOptions
 * @property {number} [maxWidth]
 * @property {number} [maxLines]
 * @property {number} [letterSpace]
 * @property {CharMeasure | null} [measureChar]
 * @property {boolean} [breakOnExactFit]
 */

/**
 * One UTF-8 step. With `cflQuirk` (default) the native 1/3-byte rule applies:
 * `(lead & 0xe0) === 0xe0 -> 3`, else 1. Without it, standard UTF-8 widths:
 * 4 for `>= 0xf0`, 3 for `>= 0xe0`, 2 for `>= 0xc0`, else 1.
 * @param {ArrayLike<number>} bytes
 * @param {number} pos
 * @param {{ cflQuirk?: boolean }} [options]
 * @returns {number}
 */
export function utf8Step(bytes, pos, { cflQuirk = true } = {}) {
  const lead = bytes[pos];
  if (cflQuirk) return (lead & 0xe0) === 0xe0 ? 3 : 1;
  if (lead >= 0xf0) return 4;
  if (lead >= 0xe0) return 3;
  if (lead >= 0xc0) return 2;
  return 1;
}

/**
 * Advance the native text cursor. Wraps to `x = 0` when the new x exceeds
 * `maxX`; an exact landing on `maxX` does not wrap.
 * @param {CursorState} state
 * @param {number} charWidth
 * @param {number} [letterSpace]
 * @returns {CursorAdvance}
 */
export function advanceCursor(state, charWidth, letterSpace = 0) {
  const newX = state.x + 1 + letterSpace + charWidth;
  if (newX > state.maxX) return { x: 0, wrapped: true };
  return { x: newX, wrapped: false };
}

/**
 * Greedy byte wrap (`GetByteLenPrintable`).
 * @param {ArrayLike<number>} bytes
 * @param {number} start
 * @param {number} end
 * @param {ByteWrapOptions} options
 * @returns {ByteWrapResult}
 */
export function wrapUtf8Bytes(bytes, start, end, {
  maxWidth = Infinity, maxLines = Infinity, measure, breakOnExactFit = true, cflQuirk = true,
}) {
  let pos = start;
  let acc = 0;
  let lines = 0;
  while (lines < maxLines && pos < end) {
    const len = utf8Step(bytes, pos, { cflQuirk });
    const width = measure(bytes, pos, len);
    pos += len;
    acc += width;
    if (acc > maxWidth) {
      lines += 1;
      acc = width;
    } else if (breakOnExactFit && acc === maxWidth) {
      lines += 1;
      acc = 0;
    }
  }
  return { bytes: pos - start, lines };
}

/**
 * Block height (`GetTxtLineHeightPixel`).
 * @param {number} lineCount
 * @param {number} fontHeight
 * @param {number} [lineHeight]
 * @returns {number}
 */
export function totalLineHeight(lineCount, fontHeight, lineHeight = 0) {
  if (lineCount <= 0) return 0;
  return fontHeight * lineCount + lineHeight * (lineCount - 1);
}

/**
 * @param {string} char
 * @returns {number}
 */
function defaultMeasureChar(char) {
  const codePoint = char.codePointAt(0);
  return codePoint !== undefined && codePoint >= 0x80 ? 16 : 8;
}

/**
 * Wrap one paragraph (no explicit newlines). Each glyph is measured; a line
 * advances cleanly before an overflowing glyph and `letterSpace` is inserted
 * only between glyphs on the same line.
 * @param {string} paragraph
 * @param {CharMeasure} measure
 * @param {number} letterSpace
 * @param {number} maxWidth
 * @param {boolean} breakOnExactFit
 * @returns {TextLine[]}
 */
function wrapParagraph(paragraph, measure, letterSpace, maxWidth, breakOnExactFit) {
  /** @type {TextLine[]} */
  const lines = [];
  let text = '';
  let width = 0;
  let glyphs = 0;
  const flush = () => {
    lines.push({ text, width });
    text = '';
    width = 0;
    glyphs = 0;
  };
  for (const char of paragraph) {
    const charWidth = measure(char);
    const gap = glyphs > 0 ? letterSpace : 0;
    if (glyphs > 0 && width + gap + charWidth > maxWidth) flush();
    const nextGap = glyphs > 0 ? letterSpace : 0;
    width += nextGap + charWidth;
    text += char;
    glyphs += 1;
    if (breakOnExactFit && width === maxWidth) flush();
  }
  if (glyphs > 0 || lines.length === 0) lines.push({ text, width });
  return lines;
}

/**
 * Wrap a text paragraph/line set. `\r?\n` starts a new explicit paragraph;
 * empty input has no lines. Returns measured lines and whether non-empty text
 * was clipped by `maxLines`.
 * @param {string} text
 * @param {TextWrapOptions} [options]
 * @returns {{ lines: TextLine[], truncated: boolean }}
 */
export function wrapTextLines(text, {
  maxWidth, maxLines = Infinity, letterSpace = 0, measureChar = null, breakOnExactFit = false,
} = {}) {
  const source = String(text ?? '');
  if (source === '') return { lines: [], truncated: false };
  const measure = typeof measureChar === 'function' ? measureChar : defaultMeasureChar;
  const limit = maxWidth === undefined ? Infinity : maxWidth;
  /** @type {TextLine[]} */
  const wrapped = [];
  for (const paragraph of source.split(/\r?\n/)) {
    for (const line of wrapParagraph(paragraph, measure, letterSpace, limit, breakOnExactFit)) {
      wrapped.push(line);
    }
  }
  const cap = maxLines === Infinity
    ? Infinity
    : Math.max(0, Math.trunc(Number(maxLines) || 0));
  const lines = cap === Infinity ? wrapped : wrapped.slice(0, cap);
  const truncated = wrapped.length > lines.length
    && wrapped.slice(lines.length).some((line) => line.text.length > 0);
  return { lines, truncated };
}

/**
 * Split lines into fixed-size pages.
 * @template T
 * @param {readonly T[]} lines
 * @param {number} linesPerPage
 * @returns {{ pages: T[][], pageCount: number }}
 */
export function paginateLines(lines, linesPerPage) {
  if (!Number.isInteger(linesPerPage) || linesPerPage < 1) {
    throw new RangeError('paginateLines: linesPerPage must be an integer >= 1');
  }
  const source = Array.isArray(lines) ? lines : [];
  /** @type {T[][]} */
  const pages = [];
  for (let index = 0; index < source.length; index += linesPerPage) {
    pages.push(source.slice(index, index + linesPerPage));
  }
  return { pages, pageCount: pages.length };
}

/**
 * @param {Record<string, any>} defaults
 * @param {Record<string, any> | null | undefined} overrides
 * @returns {Record<string, any>}
 */
function mergeLayoutOptions(defaults, overrides) {
  const merged = { ...defaults };
  if (!overrides) return merged;
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/**
 * Bind typography defaults once and return the six layout helpers. Per-call
 * options override defaults; omitted options inherit the default value.
 * @param {Record<string, any>} [defaults]
 */
export function createTypographyLayout(defaults = {}) {
  return Object.freeze({
    /**
     * @param {ArrayLike<number>} bytes
     * @param {number} pos
     * @param {{ cflQuirk?: boolean }} [options]
     * @returns {number}
     */
    utf8Step(bytes, pos, options = {}) {
      const merged = mergeLayoutOptions(defaults, options);
      return utf8Step(bytes, pos, { cflQuirk: merged.cflQuirk !== false });
    },
    /**
     * @param {CursorState} state
     * @param {number} charWidth
     * @param {number} [letterSpace]
     * @returns {CursorAdvance}
     */
    advanceCursor(state, charWidth, letterSpace) {
      const merged = mergeLayoutOptions(defaults, { letterSpace });
      return advanceCursor(state, charWidth, merged.letterSpace === undefined ? 0 : merged.letterSpace);
    },
    /**
     * @param {ArrayLike<number>} bytes
     * @param {number} start
     * @param {number} end
     * @param {Partial<ByteWrapOptions>} [options]
     * @returns {ByteWrapResult}
     */
    wrapUtf8Bytes(bytes, start, end, options = {}) {
      const merged = mergeLayoutOptions(defaults, options);
      return wrapUtf8Bytes(bytes, start, end, /** @type {any} */ (merged));
    },
    /**
     * @param {number} lineCount
     * @param {number} fontHeight
     * @param {number} [lineHeight]
     * @returns {number}
     */
    totalLineHeight(lineCount, fontHeight, lineHeight) {
      const merged = mergeLayoutOptions(defaults, { lineHeight });
      return totalLineHeight(lineCount, fontHeight, merged.lineHeight === undefined ? 0 : merged.lineHeight);
    },
    /**
     * @param {string} text
     * @param {Partial<TextWrapOptions>} [options]
     * @returns {{ lines: TextLine[], truncated: boolean }}
     */
    wrapTextLines(text, options = {}) {
      const merged = mergeLayoutOptions(defaults, options);
      return wrapTextLines(text, /** @type {any} */ (merged));
    },
    paginateLines,
  });
}
