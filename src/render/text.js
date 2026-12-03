/** Pure text layout: raw source -> pages of glyph positions.
 *
 * Preserves the raw dialogue source and every token rawIndex; Pack 1 approved
 * dialogue, tutorial-icon, and studio-romanised overrides are applied via the
 * declarative overlay layer (`src/packs/rop1/core/patches/`) under `PatchPolicy`.
 * Controls: `;` newline (line height 15); `&` white, `|` #e39c54,
 * `{` #ddc566, `}` #d6b082, `$` #4b4b4b, `\` #0d00ce zero-width;
 * `#` and `^` are ordinary glyphs. Letters `a`..`i` are embedded help
 * icons (c/RPT1 children 0..8) — never drawn as letters here; the
 * integrator supplies icon metrics/pixels.
 *
 * Native wrap (HF_DrawTextAnchorH3 0x47ccc ASCII / 0x47f30 Korean):
 * inclusive occupied extent, NOT advance — ASCII/icons `pen + 6`,
 * Korean `pen + 10` must fit `width`. Newline/wrap spacing is 15px in
 * every textbox mode (0x47cf8/0x47f58/0x47f98/0x48048/0x48328/0x48398).
 *
 * Icon asymmetry (@0x48480..0x484ec vs HF_GetByteLenPrintable): page
 * splits use the printable width 7 for icons (ordinary ASCII), while
 * in-page draw rewraps the raw page range with the real image width
 * and pixel offset -3 (icon drawn at pixelPen - 3, anchor 9; logical
 * pen += imageWidth). Only literal ';' forces a draw newline.
 * The two widths are never collapsed: pagination first with printable
 * metrics, then each page range is rewrapped with draw metrics.
 *
 * Standard dialogue: width 218, max 3 lines per page; fullscreen mode1
 * pages hold floor(385/17) = 22 printable lines rendered 15px apart;
 * centered mode2 uses width 218 with max 2 lines (scene geometry owned
 * separately). Overflow paginates, never dropped; the caller advances
 * pages on user input. No canvas, no I/O. Fully deterministic.
 */

import {
  STUDIO_ROMANISED_MAP_ID,
  STUDIO_ROMANISED_TEXT_IDS,
  lookupTutorialIconOverlay,
  lookupOpeningDialogueOverlay,
  lookupDialogueOverlay,
  isStudioRomanisedDialogue,
  isB164MenuIconDialogue,
} from '../packs/rop1/core/patches/index.js';

export { STUDIO_ROMANISED_MAP_ID, STUDIO_ROMANISED_TEXT_IDS };

export const TEXT_COLORS = Object.freeze({
  '&': '#ffffff',
  '|': '#e39c54',
  '{': '#ddc566',
  '}': '#d6b082',
  $: '#4b4b4b',
  '\\': '#0d00ce',
});

export const DEFAULT_COLOR = '#ffffff';
export const LINE_HEIGHT = 15;
export const DIALOGUE_WIDTH = 218;
export const DIALOGUE_MAX_LINES = 3;
/** Fullscreen textbox mode1: floor(385/17) printable lines, rendered 15px apart. */
export const MODE1_MAX_LINES = 22;
export const MODE1_PAGE_HEIGHT = 385;
export const MODE1_PAGE_DIVISOR = 17;
/** Centered textbox mode2 geometry (scene owner fixes placement). */
export const MODE2_WIDTH = 218;
export const MODE2_MAX_LINES = 2;
export const ICON_LETTERS = 'abcdefghi';
/** Draw-width fallback when exact c/RPT1 image widths are unknown (provisional). */
export const ICON_DEFAULT_ADVANCE = 11;
/** Native printable width for icons (HF_GetByteLenPrintable: ordinary ASCII). */
export const ICON_PRINTABLE_ADVANCE = 7;
/** Native icon draw offset: drawn at pixelPen - 3 (@0x4848c). */
export const ICON_PIXEL_OFFSET = 3;
/** Inclusive occupied extents for the native wrap rule. */
export const ASCII_EXTENT = 6;
export const KOREAN_EXTENT = 10;
export const KOREAN_FALLBACK_ADVANCE = 11;
export const ASCII_FALLBACK_ADVANCE = 7;

/** 'a'..'i' -> 0..8, else -1. */
export function iconIndexForLetter(ch) {
  if (typeof ch !== 'string' || ch.length !== 1) return -1;
  const code = ch.charCodeAt(0);
  return code >= 97 && code <= 105 ? code - 97 : -1;
}

function isIconLetter(ch) {
  return iconIndexForLetter(ch) >= 0;
}

/**
 * Approved Pack-1 tutorial icon-letter corrections (ROP1-B163/B164/B296).
 * Delegates to the declarative Pack 1 overlay index under `PatchPolicy`.
 */
export function approvedTutorialIconText(rawText, opts = {}) {
  return lookupTutorialIconOverlay(rawText, opts ?? {});
}

/**
 * Approved Pack-1 opening/dialogue text corrections (579 declarative records).
 * O(1) Map lookup preserving exact first-match precedence on duplicate sources.
 */
export function approvedOpeningText(rawText, opts = {}) {
  return lookupOpeningDialogueOverlay(rawText, opts ?? {});
}

/**
 * The text layout actually lays out: tutorial-icon corrections first, then
 * opening-text corrections (tokenizeRawText's source). The pack-1 typewriter
 * walks this served string, so layout results expose it (layoutText) and the
 * host reveal state tracks it (pagesForDialogue/tickDialogueReveal) instead
 * of the shipped rawText, whose length can differ by a glyph.
 */
export function servedDialogueText(rawText, opts = {}) {
  return lookupDialogueOverlay(rawText, opts ?? {});
}

/** Whether embedded a..i help-icon mapping stays active for a dialogue box. */
export function isDialogueIconsEnabled(opts = {}) {
  return !isStudioRomanisedDialogue(opts ?? {});
}

function tokenizeServedText(sourceText, allowIcons) {
  const tokens = [];
  let i = 0;
  for (const ch of sourceText) {
    if (ch === ';') tokens.push({ type: 'newline', raw: ';', rawIndex: i });
    else if (ch === '&' || ch === '|' || ch === '{' || ch === '}' || ch === '$' || ch === '\\') {
      tokens.push({ type: 'color', color: TEXT_COLORS[ch], raw: ch, rawIndex: i });
    } else if (allowIcons && isIconLetter(ch)) {
      tokens.push({ type: 'icon', index: iconIndexForLetter(ch), letter: ch, raw: ch, rawIndex: i });
    } else {
      tokens.push({ type: 'glyph', char: ch, raw: ch, rawIndex: i });
    }
    i += ch.length;
  }
  return Object.freeze(tokens.map((t) => Object.freeze(t)));
}

/** Tokenize raw text, preserving every rawIndex. Frozen output. */
export function tokenizeRawText(rawText, opts = {}) {
  if (typeof rawText !== 'string') throw new TypeError('text: rawText must be a string');
  const iconsOpt = opts?.icons ?? opts?.iconsEnabled;
  if (iconsOpt !== undefined && typeof iconsOpt !== 'boolean') {
    throw new TypeError('text: icons must be a boolean');
  }
  const allowIcons = iconsOpt ?? true;
  const sourceText = servedDialogueText(rawText, opts ?? {});
  return tokenizeServedText(sourceText, allowIcons);
}

/** Resolve one icon DRAW width (real c/RPT1 image width). */
export function getIconAdvance(index, provider) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new RangeError('text: icon index must be 0..8');
  }
  if (provider === undefined || provider === null) return ICON_DEFAULT_ADVANCE;
  return resolveWidthProvider(index, provider, 'text: iconWidths');
}

/** Resolve one icon PRINTABLE width (native pagination: ordinary ASCII 7). */
export function getIconPrintableAdvance(index, provider) {
  if (!Number.isInteger(index) || index < 0 || index > 8) {
    throw new RangeError('text: icon index must be 0..8');
  }
  if (provider === undefined || provider === null) return ICON_PRINTABLE_ADVANCE;
  return resolveWidthProvider(index, provider, 'text: iconPrintableWidths');
}

function resolveWidthProvider(index, provider, what) {
  if (typeof provider === 'number') {
    if (!Number.isFinite(provider) || provider < 0) throw new RangeError(`${what} must be >= 0`);
    return Math.trunc(provider);
  }
  if (typeof provider === 'function') {
    const v = provider(index);
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} provider must return >= 0`);
    return Math.trunc(v);
  }
  if (Array.isArray(provider)) {
    const v = provider[index];
    if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} array values must be >= 0`);
    return Math.trunc(v);
  }
  if (typeof provider === 'object') {
    if (typeof provider.get === 'function') {
      const v = provider.get(index);
      if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
      if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} map values must be >= 0`);
      return Math.trunc(v);
    }
    const v = provider[index];
    if (v === undefined) return what.includes('Printable') ? ICON_PRINTABLE_ADVANCE : ICON_DEFAULT_ADVANCE;
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${what} values must be >= 0`);
    return Math.trunc(v);
  }
  throw new TypeError(`${what} must be a number, array, map, or function`);
}

function glyphAdvanceOf(ch, font) {
  if (font && typeof font.advanceForChar === 'function') {
    try {
      return font.advanceForChar(ch);
    } catch {
      return KOREAN_FALLBACK_ADVANCE;
    }
  }
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return ASCII_FALLBACK_ADVANCE;
  return KOREAN_FALLBACK_ADVANCE;
}

function glyphExtentOf(ch, font) {
  if (font && typeof font.extentForChar === 'function') {
    try {
      return font.extentForChar(ch);
    } catch {
      return KOREAN_EXTENT;
    }
  }
  const code = ch.codePointAt(0);
  if (code >= 32 && code <= 126) return ASCII_EXTENT;
  return KOREAN_EXTENT;
}

/** Printable advance (pagination domain): icons count as ASCII 7. */
function printableAdvanceOf(token, font, printableProvider) {
  if (token.type === 'icon') return getIconPrintableAdvance(token.index, printableProvider);
  return glyphAdvanceOf(token.char, font);
}

/** Draw advance (pixel domain): icons use real image widths. */
function drawAdvanceOf(token, font, drawProvider) {
  if (token.type === 'icon') return getIconAdvance(token.index, drawProvider);
  return glyphAdvanceOf(token.char, font);
}

/** Inclusive occupied extent for the native wrap rule (icons: ASCII 6). */
function extentOfToken(token, font) {
  if (token.type === 'icon') return ASCII_EXTENT;
  return glyphExtentOf(token.char, font);
}

/** Chunk flat lines into pages of maxLines (never drops overflow). */
export function paginateLines(lines, maxLines) {
  if (!Array.isArray(lines)) throw new TypeError('text: lines must be an array');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('text: maxLines must be >= 1');
  const pages = [];
  for (let i = 0; i < lines.length; i += maxLines) {
    pages.push(Object.freeze(lines.slice(i, i + maxLines).map((l) => Object.freeze(l))));
  }
  if (pages.length === 0) pages.push(Object.freeze([]));
  return Object.freeze(pages.map((linesOf, pageIndex) => {
    const placed = linesOf.map((line, li) => Object.freeze({
      ...line,
      items: Object.freeze(line.items.map((it) => Object.freeze({ ...it, y: li * LINE_HEIGHT }))),
      lineIndex: li,
      pageIndex,
      globalIndex: pageIndex * maxLines + li,
    }));
    return Object.freeze({ pageIndex, lines: placed });
  }));
}

/** Center offset for a line inside a box (native HF_DrawTextAnchorH3 0x47f10-0x47f2c). */
export function centerLineOffset(lineWidth, boxWidth) {
  if (!Number.isFinite(lineWidth) || !Number.isFinite(boxWidth)) {
    throw new TypeError('text: widths must be numbers');
  }
  return (boxWidth - lineWidth) >> 1;
}

/**
 * Lay out raw text into pages of positioned glyph/icon items.
 *
 * Two domains (never collapsed):
 * - pagination cuts the source into page token ranges with printable
 *   advances (icons 7);
 * - each page range is then rewrapped from its raw tokens with real
 *   icon image widths and the -3 pixel offset. Only literal ';'
 *   forces a newline in either domain; implicit printable wraps never
 *   leak into draw. `advance` is the draw/logical advance, `drawX` the
 *   pixel pen, `printableAdvance` the pagination width. Without icons
 *   both domains agree.
 */
export function layoutText(rawText, opts = {}) {
  if (typeof rawText !== 'string') throw new TypeError('text: rawText must be a string');
  const {
    font = null,
    width = DIALOGUE_WIDTH,
    maxLines = DIALOGUE_MAX_LINES,
    lineHeight = LINE_HEIGHT,
    defaultColor = DEFAULT_COLOR,
    align = 'left',
    iconAdvance = null,
    iconWidths = null,
    iconPrintableWidth = null,
    iconPrintableWidths = null,
    iconDrawWidth = null,
    iconDrawWidths = null,
    icons = undefined,
    iconsEnabled = undefined,
    packId = 1,
    mapId = null,
    textId = null,
    mode = 0,
    profileId = undefined,
    face = null,
    closeup = null,
    policy = null,
  } = opts;
  if (!Number.isInteger(width) || width < 1) throw new RangeError('text: width must be >= 1');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('text: maxLines must be >= 1');
  if (!Number.isInteger(lineHeight) || lineHeight < 1) throw new RangeError('text: lineHeight must be >= 1');
  if (align !== 'left' && align !== 'center') throw new RangeError("text: align must be 'left' or 'center'");
  const explicitIcons = icons ?? iconsEnabled;
  if (explicitIcons !== undefined && typeof explicitIcons !== 'boolean') {
    throw new TypeError('text: icons must be a boolean');
  }
  const allowIcons = explicitIcons ?? isDialogueIconsEnabled({
    packId, mapId, textId, mode, profileId, face, closeup, policy,
  });
  const drawProvider = iconAdvance ?? iconWidths ?? iconDrawWidth ?? iconDrawWidths ?? null;
  const printableProvider = iconPrintableWidth ?? iconPrintableWidths ?? null;
  // S09-V02: the B164-substituted MENU icon (pack 1 map 106 text 36, c/RPT1[1] 30x9)
  // uses its real advance in the draw wrap test when patched mode is active.
  const isB164MenuIconLayout = isB164MenuIconDialogue(rawText, { packId, mapId, textId, policy });

  // Resolve dialogue overlay once so token offsets, servedText, and patchFired stay 1:1.
  const servedText = servedDialogueText(rawText, { packId, mapId, textId, policy });
  const tokens = tokenizeServedText(servedText, allowIcons);

  // Phase 1: printable pagination — token-index cuts per page.
  const cuts = printableCuts(tokens, {
    font, width, maxLines,
    advanceOf: (t) => printableAdvanceOf(t, font, printableProvider),
  });
  const ranges = [];
  for (let i = 0; i + 1 < cuts.length; i++) ranges.push([cuts[i], cuts[i + 1]]);
  if (ranges.length === 0) ranges.push([0, 0]);

  // Phase 2: rewrapped draw layout per page range with real icon
  // metrics + dual pen. Only literal ';' forces a newline here.
  // Carry active text color forward in O(T) across page boundaries (PERF-11).
  let runningColor = defaultColor;
  let colorCursor = 0;
  const pages = ranges.map(([start, end], pageIndex) => {
    while (colorCursor < start) {
      const tk = tokens[colorCursor];
      if (tk.type === 'color') runningColor = tk.color;
      colorCursor += 1;
    }
    const drawn = layoutDrawSlice(tokens, start, end, {
      font,
      width,
      defaultColor: runningColor,
      drawProvider,
      isLastPage: pageIndex === ranges.length - 1,
      isB164MenuIconLayout,
    });
    if (align === 'center') {
      for (const line of drawn) {
        const off = centerLineOffset(line.width, width);
        if (off !== 0) {
          for (const it of line.items) {
            it.x += off;
            it.drawX += off;
          }
        }
      }
    }
    const placed = drawn.map((line, li) => Object.freeze({
      width: line.width,
      occupied: line.occupied,
      hardBreak: line.hardBreak === true,
      separator: typeof line.separator === 'string' ? line.separator : '',
      items: Object.freeze(line.items.map((it) => Object.freeze({ ...it, y: li * lineHeight }))),
      lineIndex: li,
      pageIndex,
    }));
    return Object.freeze({
      pageIndex,
      lines: Object.freeze(placed),
      // Source-string offsets, in the same UTF-16 units as token.rawIndex.
      // Include invisible controls/newlines; item counts cannot represent
      // the native textbox's remaining raw-input range.
      rawStart: tokens[start]?.rawIndex ?? servedText.length,
      rawEnd: tokens[end]?.rawIndex ?? servedText.length,
    });
  });

  return Object.freeze({ rawText, sourceText: servedText, width, maxLines, lineHeight, pages: Object.freeze(pages) });
}

// Printable pagination: token-index cuts, one per page start plus the
// end. Only literal ';' forces a newline; wraps use the extent rule.
// A trailing empty line from a final ';' (or empty input) opens its own
// trailing empty range so no explicit line is ever lost.
function printableCuts(tokens, { font, width, maxLines, advanceOf }) {
  const cuts = [0];
  let pen = 0;
  let hasDrawable = false;
  let lineCount = 0;

  // Cuts are recorded AFTER consuming the newline / skipped spaces so a
  // page break never bleeds a ';' into the next page's range.
  function noteCommit() {
    lineCount += 1;
    pen = 0;
    hasDrawable = false;
    if (lineCount >= maxLines) {
      cuts.push(t);
      lineCount = 0;
    }
  }

  let t = 0;
  while (t < tokens.length) {
    const tok = tokens[t];
    if (tok.type === 'color') {
      t += 1;
      continue;
    }
    if (tok.type === 'newline') {
      t += 1;
      while (t < tokens.length && tokens[t].type === 'glyph' && tokens[t].char === ' ') t += 1;
      noteCommit();
      continue;
    }
    if (!hasDrawable && tok.type === 'glyph' && tok.char === ' ') {
      t += 1;
      continue;
    }
    const adv = advanceOf(tok);
    const ext = extentOfToken(tok, font);
    if (pen + ext > width && hasDrawable) {
      noteCommit();
      while (t < tokens.length && tokens[t].type === 'glyph' && tokens[t].char === ' ') t += 1;
      continue;
    }
    pen += adv;
    hasDrawable = true;
    t += 1;
  }
  if (hasDrawable) noteCommit();
  if (cuts[cuts.length - 1] !== tokens.length) {
    cuts.push(tokens.length);
  }
  return cuts;
}

// Draw layout of one page token slice [start, end).
// Dual pen: L logical, P pixel; icons draw at P-3, L += W, P = drawX + W.
// Only literal ';' forces a newline; implicit printable wraps stay behind.
function layoutDrawSlice(tokens, start, end, { font, width, defaultColor, drawProvider, isLastPage, isB164MenuIconLayout }) {
  void isLastPage;
  const lines = [];
  let items = [];
  let L = 0;
  let P = 0;
  let color = defaultColor;

  // S06-02 (r36 S06): record whether the break after this line was a
  // literal ';' (hard) or an implicit wrap (soft), so the pack-1
  // #dialogue-live mirror can join soft wraps with no added space
  // (EventMgr_drawText 0x370fc -> HF_DrawTextAnchorH3 draws raw bytes
  // with no added characters) while a hard break becomes one space.
  // Packs 2-6 ignore the flag and keep the port's ' ' join.
  //
  // S06-02 (r35 S07 round 3): also retain the source-boundary text between
  // lines (`separator` on each line after the first). HF_DrawTextAnchorH3
  // consumes a literal 0x20 at a line start without ink (0x47df8..) and a
  // width wrap (0x47e14 -> 0x48318) inserts no character, while ';' is a
  // hard break and a-i draw pictures; the mirror must still show each
  // revealed source space, omit icons/controls, and map each revealed ';'
  // to one space. `pending` accumulates exactly that mirror text for
  // skipped tokens since the last placed item; the next line's first
  // placed item adopts it as its `separator`. Empty `;;` lines merge
  // into the next non-empty line so the revealed total stays exact.
  let pending = '';
  let currentSeparator = '';
  function commit(hardBreak = false) {
    lines.push({ items, width: L, occupied: items.length === 0 ? 0 : L - 1, hardBreak, separator: currentSeparator });
    items = [];
    L = 0;
    P = 0;
    currentSeparator = '';
  }

  const hasDrawable = () => items.length > 0;

  let t = start;
  while (t < end) {
    const tok = tokens[t];
    if (tok.type === 'color') {
      color = tok.color;
      t += 1;
      continue;
    }
    if (tok.type === 'newline') {
      pending += ' ';
      commit(true);
      t += 1;
      while (t < end && tokens[t].type === 'glyph' && tokens[t].char === ' ') { pending += ' '; t += 1; }
      continue;
    }
    if (tok.type === 'glyph' && tok.char === ' ' && !hasDrawable()) {
      pending += ' ';
      t += 1;
      continue;
    }
    const drawAdv = drawAdvanceOf(tok, font, drawProvider);
    // S09-V02: the substituted MENU icon uses its real 30px advance in the wrap test so it wraps to the next line instead of overhanging x 229..233; every other icon keeps the native 6px extent.
    const ext = (isB164MenuIconLayout === true && tok.type === 'icon' && tok.index === 1) ? drawAdv : extentOfToken(tok, font);
    const printableAdv = printableAdvanceOf(tok, font, null);
    if (L + ext > width && hasDrawable()) {
      commit();
      if (tok.type === 'glyph' && tok.char === ' ') {
        pending += ' ';
        t += 1;
        continue;
      }
    }
    if (items.length === 0) {
      // First placed item of this line adopts the skipped source text
      // since the previous line. The page's first line discards page
      // leading skips so its mirror still starts at its first glyph.
      currentSeparator = lines.length === 0 ? '' : pending;
      pending = '';
    }
    if (tok.type === 'icon') {
      const drawX = P - ICON_PIXEL_OFFSET;
      items.push({
        kind: 'icon', iconIndex: tok.index, letter: tok.letter,
        x: L, drawX, advance: drawAdv, printableAdvance: printableAdv,
        extent: ext, color, rawIndex: tok.rawIndex,
      });
      L += drawAdv;
      P = drawX + drawAdv;
    } else {
      items.push({
        kind: 'glyph', char: tok.char,
        x: L, drawX: P, advance: drawAdv, printableAdvance: printableAdv,
        extent: ext, color, rawIndex: tok.rawIndex,
      });
      L += drawAdv;
      P += drawAdv;
    }
    t += 1;
  }
  if (hasDrawable()) {
    commit();
  }
  return lines;
}

/** Draw one laid-out page via font + optional icon callback. */
export function drawLaidOutPage(ctx, font, page, originX, originY, opts = {}) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('text: ctx must be a Canvas2D context');
  if (!page || !Array.isArray(page.lines)) throw new TypeError('text: page.lines required');
  if (!Number.isInteger(originX) || !Number.isInteger(originY)) throw new TypeError('text: origin must be integers');
  const { defaultColor = DEFAULT_COLOR, colorOverride = null, lineHeight = LINE_HEIGHT, drawIcon = null } = opts;
  let drawn = 0;
  let icons = 0;
  for (const line of page.lines) {
    for (const it of line.items) {
      const color = colorOverride ?? it.color ?? defaultColor;
      const px = it.drawX ?? it.x;
      const py = originY + (it.y ?? 0);
      if (it.kind === 'icon') {
        icons += 1;
        if (typeof drawIcon === 'function') {
          drawIcon(ctx, it.iconIndex, originX + px, py, color);
        } else if (font && typeof font.drawFallbackBox === 'function') {
          font.drawFallbackBox(ctx, originX + px, py, it.advance, 11, color);
        }
        continue;
      }
      if (font && typeof font.drawGlyph === 'function') {
        font.drawGlyph(ctx, it.char, originX + px, py, color);
      }
      drawn += 1;
    }
  }
  void lineHeight;
  return Object.freeze({ drawn, icons });
}

/**
 * Bounded FIFO memo for pure text-layout results (PH-08 perf: dialogue is
 * re-laid-out every frame while its inputs never change). Keys are caller
 * built strings over (text, width, font state); values are opaque layout
 * results. Re-setting a key refreshes its recency; when full the oldest key
 * is evicted (eviction only recomputes, never wrong). Not shared across font states:
 * the caller includes its font revision in the key and calls clear() (or
 * drops the cache) when the face changes.
 */
export function createLayoutCache(maxEntries = 16) {
  if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new RangeError('text: maxEntries must be >= 1');
  const map = new Map();
  return {
    get(key) {
      return map.has(key) ? map.get(key) : undefined;
    },
    set(key, value) {
      if (map.has(key)) {
        map.delete(key);
      } else if (map.size >= maxEntries) {
        const oldest = map.keys().next();
        if (!oldest.done) map.delete(oldest.value);
      }
      map.set(key, value);
      return value;
    },
    clear() {
      map.clear();
    },
    get size() {
      return map.size;
    },
  };
}
