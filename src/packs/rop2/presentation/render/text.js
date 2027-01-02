// @ts-check
/* GAME-PACK 2 (RoP2) HF_* glyph text drawer — pack-scoped, browser-safe.
 *
 * RoP2's dialogue/keyword/item text uses the native `HF_*` subsystem over the
 * `HNF` font pack. The RoP2 glyph payloads are reconstructed by
 * `scripts/extract_rop2_font.mjs` into `public/assets2/font-glyphs.json`
 * (ASCII byte-identical to RoP1 `RFTE`, CP949 index table `HIT` == `RFTT`,
 * composition `HCT`+`T844` == `RFTC`, and the `HFK` component bitmaps fed
 * through `rop2NormalizeHfkRows` — RoP2 stores every 16-bit row as
 * (right,left) halves while RFTK/drawGlyph are MSB-first (left,right), see
 * rop2/font.js), so a `src/platform/classic/font.js` `BitmapFont` blits RoP2's REAL
 * glyphs; every CP949 syllable lands on the glyph the native fetch
 * (HF_DrawTextAnchorH2 @0x55844..0x55a0c, blit @0x55d2c..0x55da0) composes
 * from the RoP2 HFK bank. `rop2Cp949GlyphBytes`/`rop2NativeGlyphBytes` in
 * `rop2/font.js` are the browser-pixel-compare helpers for that mapping.
 *
 * Native markup (t/CTT loaded by HF_Initialize @0x52d58..0x52dd4; each byte
 * < 0x80 runs HF_IsEscape @0x52344 then HF_GetColorBy @0x52a78 before the
 * glyph path, and the byte is consumed — never drawn):
 *   - `;` = line break (hardcoded @0x55314; line advance @0x55360);
 *   - the eight CTT escape chars set the pen color (t/CTT RGB triples
 *     @0x8c73c, HF_GetColorBy): & #ffffff  | #7ea74a  $ #c32811  { #d78330
 *     } #c69f59  ' #955dc4  \ #7f7f7f  " #000000. A leading `}` is the
 *     narration tint; `&{`/`&}` open+close a keyword span; a trailing `&`
 *     resets to white — pure per-character color sets, no pairing state.
 *   - backtick 0x60 = PAUSE char (HF_IsPauseChar @0x523bc): consumed without
 *     drawing or advancing the pen (@0x554a4..0x554dc; reaching the pause
 *     limit calls EventMgr_PauseText @0x55de0) — it is NEVER a drawn glyph.
 * Unlike RoP1, RoP2 has NO embedded `a..i` help-icon glyphs in this path, so
 * letters `a..i` render as plain ASCII here (never icon boxes).
 *
 * Native pen geometry (HF_Initialize args from onStartApp @0x2e6e8:
 * t/HFE advance-1 = 5, rows = 11; t/HFK wrap width = 10, rows = 11):
 * Korean advance 11 / occupied extent 10 @0x55ab0/0x55778; ASCII advance 6
 * / extent 5 @0x55710/0x55320. The shared RoP1 `createBitmapFont` carries
 * RoP1's ASCII metrics (7/6), so layout here uses the native pack-2 values
 * and never trusts the font object for advance/extent.
 *
 * This module owns tokenizing + greedy wrap + draw. No DOM, no I/O, fully
 * deterministic; it never fabricates a glyph — a code the font lacks uses the
 * font's own missing-glyph diagnostic box.
 */
import { ROPE2_NATIVE_METRICS, HFK_CELL_BYTES } from './font.js';
import { LOGICAL_WIDTH as ROP2_LCD_WIDTH } from '../../../../resources/maps.js';
import { rop2Css565 } from './prim565.js';
import {
  pageGlyphCount,
  selectDialoguePage,
  slicePageForReveal,
  splitLayoutPages,
} from '../../../../platform/shell/dialogue-pager.js';

/* HF_SetColor @0x52c50 packs the pen colour to its RGB565 word
 *  (MC_grpGetPixelFromRGB @0x52c88) and HF_DrawPixel @0x53398 stores that
 *  word — every glyph pixel is the 565 colour, expanded like every pack-2
 *  raster. Memoised; an unparsable colour passes through untouched. */
/**
 * @typedef {{type: 'newline', raw: string, rawIndex: number} | {type: 'pause', raw: string, rawIndex: number} | {type: 'color', color: string, raw: string, rawIndex: number} | {type: 'glyph', char: string, raw: string, rawIndex: number}} RoP2TextToken
 * @typedef {object} RoP2GlyphItem
 * @property {string} kind
 * @property {string} char
 * @property {number} x
 * @property {number} drawX
 * @property {number} advance
 * @property {number} extent
 * @property {string} color
 * @property {number} rawIndex
 * @typedef {object} RoP2LayoutLine
 * @property {ReadonlyArray<RoP2GlyphItem>} items
 * @property {number} width
 * @property {number} lineIndex
 * @typedef {object} RoP2LayoutPage
 * @property {number} pageIndex
 * @property {ReadonlyArray<RoP2LayoutLine>} lines
 * @typedef {object} RoP2TextLayout
 * @property {string} rawText
 * @property {number} width
 * @property {number} maxLines
 * @property {number} lineHeight
 * @property {ReadonlyArray<RoP2LayoutPage>} pages
 */

const inkCache = new Map();
/**
 * @param {string | number} color
 * @returns {string}
 */
export function rop2GlyphInk(color) {
  if (typeof color !== 'string' && typeof color !== 'number') return color;
  let ink = inkCache.get(color);
  if (ink === undefined) {
    try { ink = rop2Css565(color); } catch { ink = color; }
    inkCache.set(color, ink);
  }
  return ink;
}

export const ROPE2_COLOR = Object.freeze({
  '&': '#ffffff',
  '|': '#7ea74a',
  $: '#c32811',
  '{': '#d78330',
  '}': '#c69f59',
  "'": '#955dc4',
  '\\': '#7f7f7f',
  '"': '#000000',
});
export const DEFAULT_COLOR = '#ffffff';
export const PAUSE_CHAR = '`';
/* Native HF line advance: `HEIGHT_HAN + 5 = 16` (@0x55348-0x55364 loads the
 *  GOT[0x6e0] HEIGHT_HAN byte, adds #5, and steps the pen y by it per row;
 *  HEIGHT_HAN := 11 from onStartApp @0x2e6cc `mov ip,#0xb` -> HF_Initialize
 *  @0x52e44 — the same 11 the select box's `rowH = 16*lines` already proves).
 *  15 is the RoP1 advance; RoP2 rows sit 1px further apart per line. */
export const LINE_HEIGHT = 16;
/* Native wrap ladder (`EventMgr_setTextBox @0x3c5a4`, three arms, `lcdW` =
 *  `_lcdG[0x4c]` LIVE — never bake 200, a baked value is correct on exactly
 *  one display):
 *  - mode 4 (op44) arm @0x3c5e4/0x3c66c: `sub r2,r2,#0x32 @0x3c678` →
 *    lcdW - 50;
 *  - current opcode ∈ {41, 37} arm @0x3c5ec-0x3c60c: `sub r2,r2,#0x28
 *    @0x3c608` → lcdW - 40 (the ONLY arm carrying 0x28 — the legacy
 *    `rop2StandardWrapWidth` name is kept for its op37/41 consumers);
 *  - default arm @0x3c648-0x3c664: `sub r2,r7,r2,asr #15 @0x3c660` with
 *    `MenuFrame_getDscBoxTextXMargin @0x61264` (10) → lcdW - 2*10 — the wrap
 *    of op38/39/43/42/45 and the select body text (the dominant corpus
 *    families). */
export const ROP2_STANDARD_WRAP_SUB = 0x28;
export const ROP2_MODE4_WRAP_SUB = 0x32;
export const ROP2_DEFAULT_WRAP_MARGIN = 10; // @0x61264 mov r0,#0xa (x2 @0x3c660)
/** @param {number} [lcdW] @returns {number} */
export function rop2StandardWrapWidth(lcdW = ROP2_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP2_STANDARD_WRAP_SUB) {
    throw new RangeError(`rop2 text: live lcdW ${String(lcdW)} cannot carry the 0x28 wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP2_STANDARD_WRAP_SUB;
}
/** @param {number} [lcdW] @returns {number} */
export function rop2Mode4WrapWidth(lcdW = ROP2_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP2_MODE4_WRAP_SUB) {
    throw new RangeError(`rop2 text: live lcdW ${String(lcdW)} cannot carry the 0x32 wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP2_MODE4_WRAP_SUB;
}
/** @param {number} [lcdW] @returns {number} */
export function rop2DefaultWrapWidth(lcdW = ROP2_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP2_DEFAULT_WRAP_MARGIN * 2) {
    throw new RangeError(`rop2 text: live lcdW ${String(lcdW)} cannot carry the 2*0xa default wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP2_DEFAULT_WRAP_MARGIN * 2;
}
/* The `+0xa0` wrap width `EventMgr_setTextBox` stores for one text op:
 *  mode 4 first (checked before the opcode), then op37/41, then the default.
 *  Pure ladder — hosts pass their LIVE device width. */
/**
 * @param {number | null} [op]
 * @param {{mode?: number | null, lcdW?: number}} mode
 * @returns {number}
 */
export function rop2TextBoxWrapWidth(op = null, { mode = null, lcdW = ROP2_LCD_WIDTH } = {}) {
  if (mode === 4) return rop2Mode4WrapWidth(lcdW);
  if (op === 37 || op === 41) return rop2StandardWrapWidth(lcdW);
  return rop2DefaultWrapWidth(lcdW);
}
export const DIALOGUE_WIDTH = rop2StandardWrapWidth();
export const DIALOGUE_MAX_LINES = 3;
export const ROPE2_ASCII_ADVANCE = ROPE2_NATIVE_METRICS.asciiAdvance;
export const ROPE2_ASCII_EXTENT = ROPE2_NATIVE_METRICS.asciiExtent;
export const ROPE2_KOREAN_ADVANCE = ROPE2_NATIVE_METRICS.koreanAdvance;
export const ROPE2_KOREAN_EXTENT = ROPE2_NATIVE_METRICS.koreanExtent;
const COLOR_CHARS = new Set(Object.keys(ROPE2_COLOR));

/** @param {string} ch @returns {boolean} */
function isAsciiCode(ch) {
  const code = /** @type {number} */ (ch.codePointAt(0));
  return code >= 32 && code <= 126;
}

/** Native RoP2 advance (HF_DrawTextAnchorH2 0x55710 / 0x55ab0).
 * @param {string} ch
 * @returns {number}
 */
export function rope2CharAdvance(ch) {
  return isAsciiCode(ch) ? ROPE2_ASCII_ADVANCE : ROPE2_KOREAN_ADVANCE;
}

/** Native RoP2 inclusive occupied extent (0x55320 / 0x55778).
 * @param {string} ch
 * @returns {number}
 */
export function rope2CharExtent(ch) {
  return isAsciiCode(ch) ? ROPE2_ASCII_EXTENT : ROPE2_KOREAN_EXTENT;
}

/** Tokenize RoP2 source: CTT color escapes, `;` newline, 0x60 pause, else glyph.
 * @param {string} rawText
 * @returns {RoP2TextToken[]}
 */
export function tokenizeRoP2(rawText) {
  if (typeof rawText !== 'string') throw new TypeError('rop2 text: rawText must be a string');
  const tokens = /** @type {RoP2TextToken[]} */ ([]);
  let i = 0;
  for (const ch of rawText) {
    if (ch === ';') tokens.push({ type: 'newline', raw: ch, rawIndex: i });
    else if (ch === PAUSE_CHAR) tokens.push({ type: 'pause', raw: ch, rawIndex: i });
    else if (COLOR_CHARS.has(ch)) tokens.push({ type: 'color', color: (/** @type {Record<string, string>} */ (ROPE2_COLOR))[ch], raw: ch, rawIndex: i });
    else tokens.push({ type: 'glyph', char: ch, raw: ch, rawIndex: i });
    i += ch.length;
  }
  return tokens;
}

/**
 * Lay out one dialogue/notice string into pages of positioned glyph items.
 * Greedy wrap by occupied extent (pen + extent <= width); only `;` forces a
 * line; pause tokens are consumed without drawing (native HF_IsPauseChar);
 * pages split at maxLines. Overflow never dropped.
 * @param {string} rawText
 * @param {{font?: any, width?: number, maxLines?: number, lineHeight?: number, defaultColor?: string}} _font
 * @returns {RoP2TextLayout}
 */
export function layoutRoP2Text(rawText, { font: _font = null, width = DIALOGUE_WIDTH, maxLines = DIALOGUE_MAX_LINES, lineHeight = LINE_HEIGHT, defaultColor = DEFAULT_COLOR } = {}) {
  if (!Number.isInteger(width) || width < 1) throw new RangeError('rop2 text: width >= 1');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('rop2 text: maxLines >= 1');
  const tokens = tokenizeRoP2(rawText);
  const pages = /** @type {RoP2LayoutPage[]} */ ([]);
  let lines = /** @type {RoP2LayoutLine[]} */ ([]);
  let items = /** @type {RoP2GlyphItem[]} */ ([]);
  let pen = 0;
  let color = defaultColor;
  let hasDrawable = false;

  const commitLine = () => {
    lines.push(Object.freeze({ items: Object.freeze(items), width: pen, lineIndex: lines.length }));
    items = [];
    pen = 0;
    hasDrawable = false;
    if (lines.length >= maxLines) {
      pages.push(Object.freeze({ pageIndex: pages.length, lines: Object.freeze(lines) }));
      lines = [];
    }
  };

  for (const tok of tokens) {
    if (tok.type === 'color') {
      // HF_DrawTextAnchorH2 @0x5559c..0x555e8 (Loop 2) checks pen + 5 > width
      // before consuming CTT color escapes.
      if (hasDrawable && pen + 5 > width) commitLine();
      color = tok.color;
      continue;
    }
    if (tok.type === 'pause') continue;
    if (tok.type === 'newline') { commitLine(); continue; }
    const adv = rope2CharAdvance(tok.char);
    const ext = rope2CharExtent(tok.char);
    if (!hasDrawable && tok.char === ' ') { continue; }
    if (pen + ext > width && hasDrawable) {
      commitLine();
      // The overflow break does NOT consume the byte: HF_GetByteLenPrintable
      // @0x52820 (`addlt sl / movlt sb,r0 / blt` back to the loop top) and the
      // drawer @0x557e0 re-read it at pen 0, where a space hits the pen==0
      // skip (@0x5274c/0x527ac, drawer @0x55450) — an overflowing space is
      // dropped, never drawn as the new line's first glyph.
      if (tok.char === ' ') continue;
    }
    items.push(Object.freeze({
      kind: 'glyph', char: tok.char, x: pen, drawX: pen, advance: adv, extent: ext, color, rawIndex: tok.rawIndex,
    }));
    pen += adv;
    hasDrawable = true;
  }
  if (hasDrawable) commitLine();
  if (lines.length > 0 || pages.length === 0) {
    pages.push(Object.freeze({ pageIndex: pages.length, lines: Object.freeze(lines) }));
  }
  return Object.freeze({ rawText, width, maxLines, lineHeight, pages: Object.freeze(pages) });
}

/** Draw one laid-out page (glyph runs) with the RoP2 bitmap font.
 * @param {Record<string, any>} ctx
 * @param {Record<string, any> | null} font
 * @param {RoP2LayoutPage} page
 * @param {number} originX
 * @param {number} originY
 * @param {{lineHeight?: number}} lineHeight
 * @returns {number}
 */
export function drawRoP2Page(ctx, font, page, originX, originY, { lineHeight = LINE_HEIGHT } = {}) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('rop2 text: ctx required');
  if (!page || !Array.isArray(page.lines)) throw new TypeError('rop2 text: page.lines required');
  let drawn = 0;
  for (const line of page.lines) {
    for (const it of line.items) {
      if (font && typeof font.drawGlyph === 'function') {
        font.drawGlyph(ctx, it.char, originX + it.drawX, originY + (line.lineIndex ?? 0) * lineHeight, rop2GlyphInk(it.color));
        drawn += 1;
      }
    }
  }
  return drawn;
}

/**
 * HF_GetWidth-style pen advance for one string (HF_DrawTextAnchorH mode 1
 * centres with exactly this sum: x -= width/2, 0x55f84-0x55f88). Escape
 * colors and the pause char consume no advance; `;` breaks lines and the
 * WIDEST line wins (a multi-line string centred on the first line).
 * @param {string} rawText
 * @returns {number}
 */
export function rope2TextWidth(rawText) {
  let pen = 0;
  let best = 0;
  for (const tok of tokenizeRoP2(rawText)) {
    if (tok.type === 'color' || tok.type === 'pause') continue;
    if (tok.type === 'newline') { if (pen > best) best = pen; pen = 0; continue; }
    pen += rope2CharAdvance(tok.char);
  }
  return Math.max(pen, best);
}

/**
 * Native HF_GetWidth 0x524dc / HF_GetWidth2 0x523cc:
 * Measures the first line (up to ';' or NUL).
 * For a nonempty first line, the native anchor width is 1 + the sum of
 * displayed glyph advances (Korean 11, ASCII 6).
 * Escapes (color chars) and pause char consume no width.
 * Returns 0 if there are no displayed glyphs.
 * @param {string | null | undefined} rawText
 * @returns {number}
 */
export function rop2HfGetWidth(rawText) {
  if (typeof rawText !== 'string' && rawText == null) return 0;
  let hasGlyph = false;
  let pen = 1;
  for (const tok of tokenizeRoP2(String(rawText))) {
    if (tok.type === 'color' || tok.type === 'pause') continue;
    if (tok.type === 'newline') break;
    pen += rope2CharAdvance(tok.char);
    hasGlyph = true;
  }
  return hasGlyph ? pen : 0;
}

/** HF_GetWidth2 0x523cc WITH a positive width cap (r3 != 0): the native
 *  measure starts at pen 1 (0x523fc) and adds each glyph advance; when the
 *  NEW pen would exceed the cap it returns the PREVIOUS pen
 *  (0x5242c..0x52440 `cmp cap,newPen / blt 0x524c0`). It stops at ';'/NUL
 *  (0x52408) and ignores escapes/pause (0x5241c/0x52488).
 *
 *  HF_DrawTextAnchorH2 0x55188 mode 1 (centred) uses exactly this value for
 *  the line origin: `x - (cappedWidth >> 1)` (0x55514..0x55520 first line,
 *  0x55c38 / 0x55c94 / 0x55e58 later lines). Its own wrap test at
 *  0x555a4..0x555d4 fits a glyph by the inclusive extent (pen+advance-1), so
 *  the last printed glyph can be one the capped measure stopped before: the
 *  printed line is wider than the width it is centred from (the original
 *  state-5 T_SKT[1] mismatch, S08-09).
 * @param {string | null | undefined} rawText
 * @param {number} cap
 * @returns {number}
 */
export function rop2HfGetWidthCapped(rawText, cap) {
  if (typeof rawText !== 'string' && rawText == null) return 0;
  const limit = Number.isInteger(cap) && cap > 0 ? cap : 0;
  let hasGlyph = false;
  let pen = 1;
  for (const tok of tokenizeRoP2(String(rawText))) {
    if (tok.type === 'color' || tok.type === 'pause') continue;
    if (tok.type === 'newline') break;
    const next = pen + rope2CharAdvance(tok.char);
    if (limit > 0 && limit < next) return pen;
    pen = next;
    hasGlyph = true;
  }
  return hasGlyph ? pen : 0;
}

/** HF_GetLineCount 0x5284c parity: number of wrapped lines at `width`
 *  using the pack-2 greedy-extent wrap (same engine as layoutRoP2Text).
 *  This is the select-row height source: rowH = 16 * rop2LineCount(text,147).
 * @param {string} rawText
 * @param {number} [width]
 * @returns {number}
 */
export function rope2LineCount(rawText, width = DIALOGUE_WIDTH) {
  return layoutRoP2Text(rawText, { width, maxLines: 999, lineHeight: 16 }).pages[0].lines.length;
}

/*
 * Split one laid-out RoP2 text into dialogue pages of `linesPerPage` lines,
 * preserving order and never dropping a glyph. This is the render-layer
 * counterpart of the native page advance (`EventMgr_keyPressedInTextBox
 * @0x3d23c`: one OK key walks the line cursor `+0x80` forward past the
 * current page's lines at `+0x8c`, and closes only when the whole string is
 * shown). `layoutRoP2Text` with the explicit `maxLines` produces the same
 * split — this helper exists so a host can page a prebuilt layout without
 * re-laying it out.
 *
 * NOTE (now pinned, see `rop2DialogueLinesPerPage` in src/game/rop2/boot.js):
 *  the native per-op budgets are op37/41 = 5 (`mov r2,#5 @0x3e4cc`), op42 =
 *  3, op44 = 2, op45 = (lcdH-19)/(rowStride+7), default 3 (`mov r3,#3
 *  @0x3a418`). Whatever the budget, the host MUST serve every page or the
 *  later pages are lost: this helper performs the split without asserting
 *  the number.
 */
/**
 * @param {any} layout
 * @param {number} linesPerPage
 */
export function splitRoP2Pages(layout, linesPerPage) {
  return splitLayoutPages(layout, linesPerPage, 'rop2 text');
}

/* The page a dialogue host should draw for a `pageIndex`, and whether more
 *  pages remain (backed by `src/platform/shell/dialogue-pager.js`). */
/**
 * @param {any} layout
 * @param {number} [pageIndex]
 */
export function rope2DialoguePage(layout, pageIndex = 0) {
  return selectDialoguePage(layout, pageIndex);
}

/* Reveal only the first `revealed` glyph items of a page (typewriter). */
/**
 * @param {any} page
 * @param {number} revealed
 */
export function sliceRoP2PageForReveal(page, revealed) {
  return slicePageForReveal(page, revealed);
}

/* Total drawable glyph items of a laid-out page. */
/**
 * @param {any} page
 */
export function rope2PageGlyphCount(page) {
  return pageGlyphCount(page);
}

/*
 * One typewriter tick over a laid-out page — the item-level image of the
 * native reveal cursor `_eventManager+0x88` advanced by EventMgr_tickTextBox
 * @0x3dc94 → EventMgr_setCurLineLength @0x3d140 → HF_GetNextLen @0x52648
 * (`str r0,[em+0x88]` @0x3d1a0, clamped by `strlt +0x8c` @0x3d1b0).
 * HF_GetNextLen walks over spaces/escapes/pauses, TAKES the first printable
 * glyph (@0x526b8/@0x526cc `mov sl,#1`) and returns just past the SECOND
 * one (@0x526b0/@0x526c4 `cmp sl,#1` → @0x526d8/@0x526e4): TWO glyphs per
 * tick (verified against the emulated guest on the corpus). `cursor` is the
 * items revealed so far; returns the next cursor (never past the page's
 * glyph count). The live host drives the byte-exact machine in
 * src/render/rop2/textbox.js; this helper is its layout-item projection.
 */
/**
 * @param {RoP2LayoutPage} page
 * @param {number} cursor
 * @returns {number}
 */
export function rope2RevealNextGlyph(page, cursor) {
  const items = page.lines.flatMap((line) => line.items);
  const total = items.length;
  let i = Math.max(0, Math.min(total, Number.isInteger(cursor) && cursor > 0 ? cursor : 0));
  let took = false;
  while (i < total) {
    i += 1; // consume the next item...
    if (items[i - 1].char === ' ') continue; // ...spaces ride along (@0x52674)
    if (took) break; // the SECOND printable glyph ends the tick (@0x526b0/@0x526c4)
    took = true;
  }
  return Math.min(total, i); // the strlt clamp @0x3d1b0
}

/*
 * The page "next" marker of a framed dialogue — the words behind the phone's
 * blinking ▼ in the box's bottom-right corner (`EventMgr_drawTextFrame`
 * flag!=0 arm @0x3ca40/0x3cb00 → `EventMgr_drawDnArrow @0x39ec4`, and the
 * auto-scroll "continue" twin `EventMgr_drawContinue @0x39e28`).
 * Art = children 13 (single chevron) + 14 (double chevron, +4 px right) of
 * `i/IMG_GUI` (`&_cGUIImage`, GOT 0x514), anchor 9 (top-left), at
 * (lcdW-14, lcdH-15) — `_lcdG[0x4c]-0xe` / `_lcdG[0x4e]-0xf` via
 * @0x3ca60-0x3ca7c/0x3cb04-0x3cb20 — the mode-4 (op44) twin at
 * (lcdW-17, textY+20) via @0x3caec-0x3caf8. Blink: child 14 joins child 13
 * only while `MainFrame % 10 <= 4` (0x39ee0 magic 0x66666667 = /10, 0x39efc
 * `cmp #4`), so the pair shows 5 frames, the lone 13 shows the other 5 in
 * the continue twin; the Dn-arrow twin draws NOTHING during the off 5
 * (blink off). It is shown while the page is fully revealed
 * (`EventMgr_isProceedTalk @0x39598` == 0 at @0x3ca48) and only for the
 * flag!=0 box modes (0/1 — op38/39/43/45; `EventMgr_drawText @0x3cc54`
 * passes the flag as `(mode <= 1)`, so op37/41/42/44 turn with no arrow).
 * Device-derived positions: resolve through the `at()` helper with the live
 * `_lcdG` W/H — never bake 226/385.
 */
export const ROP2_TEXTBOX_MARKER = Object.freeze({
  record: 'i/IMG_GUI', // _cGUIImage (GOT 0x514), children 13/14 (0xd/0xe)
  child: 13, blinkChild: 14, blinkDx: 4, anchor: 9,
  dxFromRight: -14, dyFromBottom: -15, // @0x3ca60 sub r0,#0xe / sub r1,#0xf
  mode4DxFromRight: -17, // @0x3cae4 sub r0,#0x11
  blinkPeriod: 10, blinkOnThrough: 4, // @0x39efc cmp #4 bgt-skip (5 on / 5 off)
  /** @param {number} lcdW @param {number} lcdH @returns {{x: number, y: number}} */
  at: (lcdW, lcdH) => ({ x: lcdW - 14, y: lcdH - 15 }),
});

/*
 * The framed standard box the phone actually paints (`EventMgr_drawTextFrame`
 * for every FLAG box — mode <= 1, `bne @0x3c85c` on `cmp r2,#0 @0x3c848` —
 * → `EventMgr_drawDscBox @0x39c18`, seven `DM_FillRectAlphaRGB @0x33d14`
 * fills (`fills()` below, guest order), Y = the raw drawText y = `lcdH-74`
 * for mode 0 (@0x3cc70 `ldrh _lcdG[0x4e]; sub #0x4a`), 2 for mode 1):
 *   col x=0 / x=lcdW-1 from Y+3, row lcdH-1   0x4b4d4b edges
 *   row Y / Y+1 / Y+2 full width              0x898989 / 0x575757 / 0x292929
 *   Y+3..bottom full width (drawn LAST)       0x080808 body
 * Every fill carries ONE alpha: `(60 - min(20*[+0xbe], 60)) & 0xff` PERCENT
 * (@0x39c48-0x39c64) — +0xbe only fades the sheet in: 2 (a face entering an
 * empty slot A @0x3e1f8) renders it at 20%, the per-call decay @0x3c9ac
 * brings it to 40% then the resting 60%. Text sits at
 * (xMargin + argX, argY + yMargin) = (10, lcdH - 65) for mode 0
 * (@0x61264 = 10, @0x6125c = 9) — NOT the RoP1 (11, 337)/238x57 black card.
 * The SKIP soft-label (i/IMG_GUI child 16, anchor 9, @0x3ca88:
 * (lcdW-29, lcdH-8)) and the name tag (`EventMgr_drawNameBox @0x3b674`,
 * 16 px above the text origin) hang on the SAME +0xbe gate.
 */
export const ROP2_TEXTBOX_SHEET = Object.freeze({
  heightFromBottom: 74, // @0x3cc80 sub r6,r6,#0x4a
  // EventMgr_drawDscBox @0x39c18 literal pool @0x39d94..0x39da4:
  // 0x4b4d4b (edges), 0x898989 / 0x575757 / 0x292929 (the three top rows),
  // 0x080808 (the body).
  rows: Object.freeze([
    Object.freeze({ dy: 0, color: '#898989' }), // @0x39cdc-0x39d00
    Object.freeze({ dy: 1, color: '#575757' }), // @0x39d08-0x39d30
    Object.freeze({ dy: 2, color: '#292929' }), // @0x39d34-0x39d5c
  ]),
  body: Object.freeze({ dy: 3, color: '#080808' }), // @0x39d60-0x39d80: (0, y+3, W, H-y) — past the bottom, clipped
  edges: Object.freeze({ color: '#4b4d4b', width: 1 }), // @0x39c3c: x 0 / x W-1 (from y+3) and the row H-1
  /* The seven DM_FillRectAlphaRGB calls in guest order (edges first, the
   *  body LAST — it is composited over the edge columns). */
  /** @param {number} lcdW @param {number} lcdH @param {number} y @returns {Array<Record<string, any>>} */
  fills: (lcdW, lcdH, y) => [
    { x: 0, y: y + 3, w: 1, h: lcdH - y - 3, color: '#4b4d4b' }, // @0x39c88
    { x: lcdW - 1, y: y + 3, w: 1, h: lcdH - y - 3, color: '#4b4d4b' }, // @0x39cac
    { x: 0, y: lcdH - 1, w: lcdW, h: 1, color: '#4b4d4b' }, // @0x39cd8
    { x: 0, y, w: lcdW, h: 1, color: '#898989' }, // @0x39d00
    { x: 0, y: y + 1, w: lcdW, h: 1, color: '#575757' }, // @0x39d30
    { x: 0, y: y + 2, w: lcdW, h: 1, color: '#292929' }, // @0x39d5c
    { x: 0, y: y + 3, w: lcdW, h: lcdH - y, color: '#080808' }, // @0x39d80
  ],
  /** @param {number} lcdW @param {number} lcdH @returns {{x: number, y: number}} */
  textOrigin: (lcdW, lcdH) => ({ x: 10, y: lcdH - 74 + 9 }),
  /** @param {number} dscCount @returns {number} */
  alphaPct: (dscCount) => (60 - Math.min(20 * Math.max(dscCount, 0), 60)) & 0xff,
  skipLabel: Object.freeze({ child: 16, dxFromRight: -29, dyFromBottom: -8, anchor: 9 }), // @0x3ca94-0x3cab4
  nameTagDy: -16, // drawNameBox r1 = textY - 0x10 @0x3b684
});

export { HFK_CELL_BYTES };
