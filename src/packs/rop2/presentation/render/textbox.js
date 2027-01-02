// @ts-check
/* GAME-PACK 2 (RoP2) NATIVE TEXTBOX MACHINE — pure, browser-safe, no DOM.
 *
 * The EventMgr textbox of libroomofprey2.arm32 reproduced field by field
 * over CP949 byte cells (each wide char > 0x7f expands to [char, ROP2_TRAIL],
 * so cell indices equal the guest's CP949 byte offsets and every native byte
 * class test `tst rX,#0x80` maps to `charCode > 0x7f`):
 *
 *   +0x80 pageStart   +0x84 total (strlen)   +0x88 cursor (typed length)
 *   +0x8c pageLen     +0xa0 wrap width       +0xa8 lines per page
 *   +0xbf page        +0x78 dwell            +0x74 key-box flag
 *   _iPauseSkipCnt @0xa18fc / pause state [GOT+0x5d4]
 *
 * Routines (each cited to its instructions below):
 *   - rop2ByteLenPrintable  = HF_GetByteLenPrintable @0x526f0 (page span)
 *   - rop2NativeLineCount   = HF_GetLineCount @0x5284c
 *   - rop2NextLen           = HF_GetNextLen @0x52648 (typing, TWO glyphs/tick)
 *   - rop2NextWord          = HF_GetNextWord @0x524e8 (option row 6 = 단어)
 *   - rop2TextBoxTick       = EventMgr_tickTextBox @0x3dc94 (+ the op37/41/42
 *                             dwell arm of EventMgr_tickMovie @0x3de58)
 *   - rop2TextBoxKey        = EventMgr_keyPressedInTextBox @0x3d1f8
 *   - rop2TextBoxDrawPlan   = EventMgr_drawText @0x3cb88 → EventMgr_drawTextFrame
 *                             @0x3c830 → HF_DrawTextAnchorH2 @0x55188
 *
 * The drawer and the page-span counter are DIFFERENT native routines and
 * they are kept separate here: the drawer checks the wrap width BEFORE a
 * colour escape (@0x5559c then @0x555d8) while the span counter consumes the
 * escape first (@0x527b4), and the drawer stops at the (skip+1)-th pause
 * char (@0x554a4-0x554dc → EventMgr_PauseText(1) @0x55de4) while the span
 * counter walks over every pause. Nothing here smooths those differences.
 */
import { ROPE2_COLOR, PAUSE_CHAR, DEFAULT_COLOR, LINE_HEIGHT } from './text.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

const CTT_CHARS = new Set(Object.keys(ROPE2_COLOR));

/* HF metric globals set by HF_Initialize from onStartApp (@0x2e6c8..):
 *  REAL_WIDTH_HAN 10 / WIDTH_ENG 5 (occupied extents; advance = extent+1),
 *  HEIGHT_HAN 11 → line advance 16 (@0x55360). */
export const ROP2_HF = Object.freeze({
  hanExtent: 10, hanAdvance: 11, engExtent: 5, engAdvance: 6, lineAdvance: LINE_HEIGHT,
});

/* HF_GetNextWord @0x5254c jump table: the delimiter bytes that END a typed
 *  word (the delimiter itself is revealed with it, @0x5263c `rsb r0,r4,#1`). */
export const ROP2_WORD_DELIMITERS = Object.freeze(['\n', ' ', '!', ',', '.', '?']);
const WORD_DELIMS = new Set(ROP2_WORD_DELIMITERS);

/* Trail-byte placeholder so cell indices match native CP949 byte offsets
 *  (0xffff > 0x7f, so `isWide(ROP2_TRAIL)` matches `tst rX,#0x80` on a
 *  CP949 trail byte if an odd byte offset ever lands mid-syllable). */
export const ROP2_TRAIL = '\uffff';

/**
 * @typedef {object} RoP2TextBox
 * @property {string[]} cells
 * @property {string} cellsSrc
 * @property {string} raw
 * @property {number} pageStart
 * @property {number} cursor
 * @property {number} pauseSkip
 * @property {number} pauseState
 * @property {number} pageLen
 * @property {number} page
 * @property {number | null} op
 * @property {number} mode
 * @property {number} width
 * @property {number} maxLines
 * @property {number} total
 * @property {number} totalLines
 * @property {number} dwell
 * @property {boolean} autoClose
 * @property {boolean} closed
 * @property {number} keyBox
 */

/**
 * @param {string | string[]} raw
 * @returns {string[]}
 */
export function rop2Cells(raw) {
  if (Array.isArray(raw)) return raw;
  const text = typeof raw === 'string' ? raw : '';
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    out.push(ch);
    if (ch.charCodeAt(0) > 0x7f) out.push(ROP2_TRAIL);
  }
  return out;
}

/** @param {RoP2TextBox} tb @returns {string[]} */
function boxCells(tb) {
  return tb.cells && tb.cellsSrc === tb.raw ? tb.cells : rop2Cells(tb.raw);
}

/** @param {string} ch @returns {boolean} */
function isWide(ch) { return ch !== undefined && ch !== '' && ch.charCodeAt(0) > 0x7f; } // `tst rX,#0x80` (CP949 lead/trail byte)
/** @param {string} ch @returns {boolean} */
function isEscape(ch) { return ch === ';' || CTT_CHARS.has(ch); } // HF_IsEscape @0x52344 (';' @0x52348 + CTT table)
/** @param {string} ch @returns {boolean} */
function isPause(ch) { return ch === PAUSE_CHAR; } // HF_IsPauseChar @0x523bc cmp #0x60

/** @param {number} width @returns {void} */
function requireWidth(width) {
  if (!Number.isInteger(width) || width < ROP2_HF.hanExtent) {
    throw new RangeError(`rop2 textbox: wrap width ${String(width)} cannot hold one glyph (the native span loop would never terminate)`);
  }
}

/**
 * HF_GetByteLenPrintable 0x526f0 (str, end, start, width, maxLines) — the
 * byte span from `start` that fills at most `maxLines` lines. Per byte:
 * space at pen 0 skipped (0x5274c/0x527ac); wide glyph fits iff
 * pen+10 <= width (0x52764) else the line breaks WITHOUT consuming it;
 * escapes consumed, ';' also breaks (0x527c4); pause consumed and counted
 * (0x527e8, stored to _iPauseTotalSkipCnt 0x527a0); ASCII fits iff
 * pen+5 <= width (0x5281c). Loop runs while pos < end && lines < maxLines
 * (0x52738-0x52740). Returns { span, pauses }.
 * @param {string | string[]} raw
 * @param {number} start
 * @param {number} width
 * @param {number} maxLines
 * @param {number} [end]
 * @returns {{span: number, pauses: number}}
 */
export function rop2ByteLenPrintable(raw, start, width, maxLines, end) {
  requireWidth(width);
  const cells = rop2Cells(raw);
  const stop = Math.min(end ?? cells.length, cells.length);
  let pos = start;
  let pen = 0;
  let lines = 0;
  let pauses = 0;
  while (pos < stop && lines < maxLines) {
    const ch = cells[pos];
    if (ch === '\0') break; // @0x52800 NUL
    if (ch === ' ' && pen === 0) { pos += 1; continue; }
    if (isWide(ch)) {
      if (pen + ROP2_HF.hanExtent <= width) { pen += ROP2_HF.hanAdvance; pos += 2; } else { lines += 1; pen = 0; }
      continue;
    }
    if (isEscape(ch)) {
      if (ch === ';') { lines += 1; pen = 0; }
      pos += 1;
      continue;
    }
    if (isPause(ch)) { pauses += 1; pos += 1; continue; }
    if (pen + ROP2_HF.engExtent > width) { lines += 1; pen = 0; continue; }
    pen += ROP2_HF.engAdvance;
    pos += 1;
  }
  return { span: pos - start, pauses };
}

/** HF_GetLineCount 0x5284c: count of one-line spans (maxLines 1 0x52890)
 *  until a zero span. The +0x94 total (EventMgr_setTextBox 0x3c618) and the
 *  mode-2 centring count (EventMgr_getSelectBarLine 0x39960, width lcdW-14).
 * @param {string | string[]} raw
 * @param {number} width
 * @returns {number}
 */
export function rop2NativeLineCount(raw, width) {
  const cells = rop2Cells(raw);
  let pos = 0;
  let n = 0;
  for (;;) {
    const { span } = rop2ByteLenPrintable(cells, pos, width, 1);
    if (span === 0) return n;
    n += 1;
    pos += span;
  }
}

/**
 * HF_GetNextLen 0x52648 (str, end, start, cur): the typing step. Spaces,
 * escapes and pauses are walked over (0x52674-0x5268c/0x526ac); the FIRST
 * printable glyph is taken (0x526b8/0x526cc `mov sl,#1`) and the call
 * returns just past the SECOND one (0x526b0/0x526c4 `cmp sl,#1` →
 * 0x526d8/0x526e4) — two glyphs per tick, never one. At the string end
 * it returns end-start (0x52698).
 * @param {string | string[]} raw
 * @param {number} start
 * @param {number} cur
 * @param {number} [end]
 * @returns {number}
 */
export function rop2NextLen(raw, start, cur, end) {
  const cells = rop2Cells(raw);
  const lim = end ?? cells.length;
  let p = start + cur;
  let took = false;
  while (p < lim) {
    const ch = cells[p];
    if (isWide(ch)) {
      if (took) return p + 2 - start;
      took = true;
      p += 2;
      continue;
    }
    if (ch === ' ' || isEscape(ch) || isPause(ch)) { p += 1; continue; }
    if (took) return p + 1 - start;
    took = true;
    p += 1;
  }
  return lim - start;
}

/** HF_GetNextWord 0x524e8: escapes/pauses walked over (0x52508/0x52534),
 *  every other byte advances until a delimiter, which is revealed WITH the
 *  word (0x5263c); no pre-skip of a leading delimiter. End: end+1-start
 *  (0x52524, later clamped by the +0x8c `strlt` 0x3d1b0).
 * @param {string | string[]} raw
 * @param {number} start
 * @param {number} cur
 * @param {number} [end]
 * @returns {number}
 */
export function rop2NextWord(raw, start, cur, end) {
  const cells = rop2Cells(raw);
  const lim = end ?? cells.length;
  let p = start + cur;
  while (p < lim) {
    const ch = cells[p];
    if (isEscape(ch) || isPause(ch)) { p += 1; continue; }
    if (WORD_DELIMS.has(ch)) return p + 1 - start;
    if (isWide(ch)) { p += 2; continue; }
    p += 1;
  }
  return lim + 1 - start;
}

/** HF_GetWidth2 0x523cc (str, end, pos, maxW): 1 + advances up to `end`,
 *  stopping at ';' (0x52408); an advance that would exceed maxW (>0)
 *  returns the width BEFORE it (0x5243c-0x52440 → 0x524c0); a width of 1
 *  (nothing measured) reads 0 (0x524a4). The HF_DrawTextAnchorH2 mode-1
 *  (centre) line origin.
 * @param {string | string[]} raw
 * @param {number} end
 * @param {number} pos
 * @param {number} maxW
 * @returns {number}
 */
export function rop2GetWidth2(raw, end, pos, maxW) {
  const cells = rop2Cells(raw);
  let w = 1;
  let p = pos;
  const stop = Math.min(end ?? cells.length, cells.length);
  while (p < stop) {
    const ch = cells[p];
    if (ch === ';' || ch === '\0') break;
    let add = 0;
    if (isWide(ch)) {
      add = ROP2_HF.hanAdvance;
      p += 2;
    } else {
      if (!isEscape(ch) && !isPause(ch)) add = ROP2_HF.engAdvance;
      p += 1;
    }
    const next = w + add;
    if (maxW > 0 && maxW < next) return w;
    w = next;
  }
  return w === 1 ? 0 : w;
}

/** HF_GetLineWidth 0x528d0 (str, start, width, lineNo): the anchor-2
 *  (right) line origin. Two spans from `start` over a 1000-byte end
 *  (0x528f0/0x5290c mov r1,#0x3e8), then GetWidth2(end = a+b, pos = a)
 *  with the byte SPANS used as absolute byte indices (0x5291c-0x5292c).
 * @param {string | string[]} raw
 * @param {number} start
 * @param {number} width
 * @param {number} lineNo
 * @param {{policy?: any} | null} [opts]
 * @returns {number}
 */
export function rop2GetLineWidth(raw, start, width, lineNo, opts = null) {
  const cells = rop2Cells(raw);
  const end = Math.min(1000, cells.length);
  const a = rop2ByteLenPrintable(cells, start, width, lineNo - 1, end).span;
  const b = rop2ByteLenPrintable(cells, start, width, lineNo, end).span;
  // Approved ROP2-B20 (S09-R7-01): measure [start + a, start + b) instead of [a, a + b).
  if (applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B20', 'HF_GetLineWidth:start-offset-bounds', { start, lineNo, a, b })) {
    return rop2GetWidth2(cells, start + b, start + a, width);
  }
  return rop2GetWidth2(cells, a + b, a, width);
}

/**
 * The HF_DrawTextAnchorH2 0x55188 draw loop over [start, end) with the
 * colour state of the page start (the CTT pre-pass 0x55248-0x55288 over
 * [0, start)). Per byte: pause → count, stop at the (pauseSkip+1)-th
 * (0x554a4-0x554dc); wide → width test (0x55784) then glyph; space at
 * pen 0 skipped (0x55450); ';' or pen+5 > width → new line (0x5559c,
 * the WIDTH test precedes the colour test); CTT colour (0x55cb0); else an
 * ASCII glyph. Line origin per anchor: 0 → X (0x557d0), 1 → X -
 * GetWidth2(end, pos)/2 (0x55504/0x55c84/0x55e48), 2 → X -
 * GetLineWidth(start, lineNo) (0x55c04/0x55c54/0x55e18).
 * Returns { glyphs:[{char,x,y,color,rawIndex,line}], lines, pauseHit }
 * (`lines` = rows up to the last break; a trailing break opens none).
 * @param {string | string[]} raw
 * @param {{start?: number, end?: number, width?: number, anchor?: number, x?: number, y?: number, pauseSkip?: number, policy?: any}} start
 * @returns {{glyphs: Array<Record<string, any>>, lines: number, pauseHit: boolean, color: string, penColor: string}}
 */
export function rop2DrawWalk(raw, { start = 0, end, width, anchor = 0, x: X = 0, y: Y = 0, pauseSkip = 0, policy = null } = {}) {
  requireWidth(/** @type {number} */ (width));
  const cells = rop2Cells(raw);
  const lim = end ?? cells.length;
  let color = DEFAULT_COLOR;
  for (let i = 0; i < start && i < cells.length; i += 1) {
    const c = (/** @type {Record<string, string>} */ (ROPE2_COLOR))[cells[i]];
    if (c) color = c;
  }
  const stop = Math.min(lim, cells.length);
  const glyphs = [];
  let pos = start;
  let pen = 0;
  let line = 0;
  let lineNo = 1;
  let pauses = 0;
  let pauseHit = false;
  const lineOrigin = () => {
    if (anchor === 1) return X - (rop2GetWidth2(cells, lim, pos, /** @type {number} */ (width)) >> 1);
    if (anchor === 2) return X - rop2GetLineWidth(cells, start, /** @type {number} */ (width), lineNo, { policy });
    return X;
  };
  let x = lineOrigin();
  let ink = false; // a glyph sits on the current line
  const newline = () => {
    lineNo += 1;
    line += 1;
    pen = 0;
    ink = false;
    x = lineOrigin();
  };
  while (pos < stop) {
    const ch = cells[pos];
    if (ch === '\0') break;
    if (isPause(ch)) {
      pauses += 1;
      if (pauses - 1 === pauseSkip) { pauseHit = true; break; }
      pos += 1;
      continue;
    }
    if (isWide(ch)) {
      if (pen + ROP2_HF.hanExtent > /** @type {number} */ (width)) { newline(); continue; }
      glyphs.push({ char: ch, x, y: Y + line * ROP2_HF.lineAdvance, color, rawIndex: pos, line });
      ink = true;
      x += ROP2_HF.hanAdvance;
      pen += ROP2_HF.hanAdvance;
      pos += 2;
      continue;
    }
    if (ch === ' ' && pen === 0) { pos += 1; continue; }
    if (ch === ';' || pen + ROP2_HF.engExtent > /** @type {number} */ (width)) {
      if (ch === ';') pos += 1;
      newline();
      continue;
    }
    const c = (/** @type {Record<string, string>} */ (ROPE2_COLOR))[ch];
    if (c) { color = c; pos += 1; continue; }
    glyphs.push({ char: ch, x, y: Y + line * ROP2_HF.lineAdvance, color, rawIndex: pos, line });
    ink = true;
    x += ROP2_HF.engAdvance;
    pen += ROP2_HF.engAdvance;
    pos += 1;
  }
  // Lines the walk spans: a break that ends the text opens no further line.
  return { glyphs, lines: ink ? line + 1 : Math.max(line, 1), pauseHit, color, penColor: color };
}

/* ------------------------------------------------------------ the box --- */

const DWELL_OPS = new Set([37, 41, 42]); // EventMgr_tickMovie cases 37/41/42 → @0x3de58

/**
 * EventMgr_setTextBox 0x3c5a4 + the setTextScript per-op arms: a fresh box.
 * `dwell` is the s8 scroll byte of op37/41 (op[1]) / op42 (op[2]): 1 makes
 * a key box (+0x74 = 1, +0x78 = 0 0x3e5bc-0x3e5c4); any other value arms
 * the auto-close (+0x74 = 0, +0x78 = dwell 0x3e4d8/0x3e4e4). Every other
 * op leaves +0x78 = -1 (setTextBox 0x3c62c). `maxLines` = +0xa8,
 * `width` = +0xa0 (resolved by the caller from the per-op ladders),
 * `stalePageLen` = the previous box's +0x8c (never cleared between boxes).
 * @param {{raw?: string, op?: number | null, mode?: number, width?: number, maxLines?: number, dwell?: number | null, stalePageLen?: number, policy?: any}} raw
 * @returns {RoP2TextBox}
 */
export function rop2OpenTextBox({ raw = '', op = null, mode = 0, width, maxLines, dwell = null, stalePageLen = 0, policy = null } = {}) {
  requireWidth(/** @type {number} */ (width));
  if (!Number.isInteger(maxLines) || /** @type {number} */ (maxLines) < 1) throw new RangeError(`rop2 textbox: +0xa8 lines ${String(maxLines)}`);
  const text = typeof raw === 'string' ? raw : '';
  const cells = rop2Cells(text);
  const dwellOp = DWELL_OPS.has(/** @type {number} */ (op)) && Number.isInteger(dwell);
  const keyBox = dwellOp ? (dwell === 1 ? 1 : 0) : 1;
  // ORIGINAL-BUG P2-S01-R2-V02 (gated under Approved ROP2-B20): EventMgr_initTextBox @0x3a3b8 and EventMgr_setTextBox @0x3c5a4 never clear +0x8c, so a new box inherits the previous box's CP949 byte pageLen until tickTextBox
  const initialPageLen = applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'EventMgr_setTextBox:fresh-page-len', {
    op, mode, stalePageLen,
  })
    ? rop2ByteLenPrintable(cells, 0, /** @type {number} */ (width), /** @type {number} */ (maxLines)).span
    : (Number.isInteger(stalePageLen) && stalePageLen > 0 ? stalePageLen : 0);
  return {
    raw: text,
    cells,
    cellsSrc: text,
    total: cells.length, // +0x84 = getStringSize-1 @0x3c5dc (CP949 byte length)
    op, mode, width: /** @type {number} */ (width), maxLines: /** @type {number} */ (maxLines),
    totalLines: rop2NativeLineCount(cells, /** @type {number} */ (width)), // +0x94 @0x3c618-0x3c630
    pageStart: 0, // +0x80 @0x3c638
    pageLen: initialPageLen,
    cursor: 0, // +0x88
    page: 0, // +0xbf @0x3c634
    pauseSkip: 0, // _iPauseSkipCnt (EventMgr_PauseInit @0x398b4 via @0x3c644)
    pauseState: 0,
    keyBox,
    dwell: dwellOp ? (dwell === 1 ? 0 : /** @type {number} */ (dwell)) : -1, // +0x78
    autoClose: dwellOp && keyBox === 0,
    closed: false,
  };
}

/** Does the frame's draw (HF_DrawTextAnchorH2 over [+0x80, +0x80+0x88))
 *  meet the (skip+1)-th pause char? The drawer then calls
 *  EventMgr_PauseText(1) (0x55de4 → 0x39844 state := 1).
 * @param {RoP2TextBox} tb
 * @returns {boolean}
 */
function observeDraw(tb) {
  const cells = boxCells(tb);
  const end = Math.min(tb.pageStart + tb.cursor, cells.length);
  let seen = 0;
  for (let i = tb.pageStart; i < end; i += 1) {
    if (cells[i] === '\0') break;
    if (isPause(cells[i])) {
      seen += 1;
      if (seen - 1 === tb.pauseSkip) { tb.pauseState = 1; return true; }
    }
  }
  return false;
}

/** EventMgr_setCurLineLength 0x3d140.
 * @param {RoP2TextBox} tb
 * @param {boolean} wordMode
 * @returns {void}
 */
function setCurLineLength(tb, wordMode) {
  const cells = boxCells(tb);
  tb.pageLen = rop2ByteLenPrintable(cells, tb.pageStart, tb.width, tb.maxLines).span; // @0x3d170/@0x3d178
  const next = wordMode // [_iOptionSel+6] @0x3d180-0x3d188
    ? rop2NextWord(cells, tb.pageStart, tb.cursor)
    : rop2NextLen(cells, tb.pageStart, tb.cursor);
  tb.cursor = tb.pageLen < next ? tb.pageLen : next; // `strlt` clamp @0x3d1ac-0x3d1b0
  if (tb.op === 41) tb.cursor = tb.pageLen; // `cmp #0x29` @0x3d1bc-0x3d1c4
}

/**
 * One game frame of the box: EventMgr_tickTextBox 0x3dc94 (the cursor
 * steps only while the pause state is not 1, 0x3dcc0) and, for op37/41/42
 * dwell boxes, the tickMovie arm 0x3de80-0x3deac (+0x78 counts down once
 * the WHOLE string is typed; <= 0 closes via initTextBox). Then the frame's
 * draw observes the pause chars. Returns { moved, close, paused }.
 * @param {RoP2TextBox} tb
 * @param {{wordMode?: boolean, policy?: any}} wordMode
 * @returns {{moved: boolean, close: boolean, paused: boolean, pauseBeforeDraw?: number}}
 */
export function rop2TextBoxTick(tb, { wordMode = false, policy = null } = {}) {
  if (tb.closed) {
    // ORIGINAL-BUG P2-S10-R4-V01 (gated under Approved ROP2-B20): EventMgr_tickTextBox @0x3dc94 on closed textId=-1 setCurLineLength @0x3d140 sets +0x8c and +0x88 to 0
    if (!applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'EventMgr_tickTextBox:skip-closed-box', {
      pageLen: tb.pageLen,
      cursor: tb.cursor,
    })) {
      tb.pageLen = 0;
      tb.cursor = 0;
    }
    return { moved: false, close: false, paused: false };
  }
  const before = tb.cursor;
  const stateBefore = tb.pauseState;
  if (tb.pageLen === 0 || tb.pauseState !== 1) setCurLineLength(tb, wordMode);
  let close = false;
  if (tb.autoClose) {
    let d = tb.dwell;
    if (tb.pageStart + tb.cursor >= tb.total) { d -= 1; tb.dwell = d; }
    if (d <= 0) close = true;
  }
  if (close) {
    tb.closed = true;
    return { moved: tb.cursor !== before, close: true, paused: false, pauseBeforeDraw: tb.pauseState };
  }
  // The face block of EventMgr_drawText (@0x3d0d8) reads the pause state
  // BEFORE this frame's text draw can set it (the faces are drawn first).
  const pauseBeforeDraw = tb.pauseState;
  observeDraw(tb);
  return {
    moved: tb.cursor !== before || tb.pauseState !== stateBefore, close: false,
    paused: tb.pauseState === 1, pauseBeforeDraw,
  };
}

/**
 * EventMgr_keyPressedInTextBox 0x3d1f8 for one OK: 'ignored' while the
 * dwell counts (+0x78 > 0, 0x3d20c-0x3d218); 'unpause' releases a pause
 * (EventMgr_PauseText(0) 0x3d27c: skip+1, state 2); 'reveal' completes the
 * typing (0x3d270); 'page' advances +0x80 by the typed length and
 * re-measures (0x3d23c-0x3d268, cursor reset to 0); 'close' at the string
 * end (0x3d250 → initTextBox 0x3d28c).
 * @param {RoP2TextBox} tb
 * @param {{wordMode?: boolean}} wordMode
 * @returns {string}
 */
export function rop2TextBoxKey(tb, { wordMode = false } = {}) {
  if (tb.closed) return 'close';
  if (tb.dwell > 0) return 'ignored';
  if (tb.pauseState === 1) {
    tb.pauseSkip += 1;
    tb.pauseState = 2;
    return 'unpause';
  }
  if (tb.cursor < tb.pageLen) {
    tb.cursor = tb.pageLen;
    return 'reveal';
  }
  const next = tb.pageStart + tb.cursor;
  if (next >= tb.total) { tb.closed = true; return 'close'; }
  tb.pageStart = next;
  tb.page += 1;
  setCurLineLength(tb, wordMode);
  tb.cursor = 0;
  return 'page';
}

/** Page spans of a whole string (the +0x80 walk of successive fully-typed
 *  pages): count ≥ 1. Observation only (datasets / tests).
 * @param {string | string[]} raw
 * @param {number} width
 * @param {number} maxLines
 * @returns {number}
 */
export function rop2TextBoxPageCount(raw, width, maxLines) {
  const cells = rop2Cells(raw);
  let start = 0;
  let n = 0;
  while (start < cells.length) {
    const { span } = rop2ByteLenPrintable(cells, start, width, maxLines);
    if (span <= 0) break;
    n += 1;
    start += span;
  }
  return Math.max(1, n);
}

/*
 * The frame's text layer as EventMgr_drawText @0x3cb88 / drawTextFrame
 * @0x3c830 lay it out. Frame Y (`y0`) per mode (jump table @0x3cbb8):
 *   0 / out of range → lcdH-74 (@0x3cc80); 1 → 2 (@0x3cca0);
 *   2 → CY - ((16n-5)>>1), n = min(lines@(lcdW-14) - 5*page, 5)
 *       (@0x3ccc0-0x3cd08, EventMgr_getSelectBarLine @0x39960);
 *   3 → lcdH-74 (@0x3cd24); 4 → CY-48 + the 50px style-1 popup
 *       (@0x3cd30-0x3cd64); 5..7 → showY+showH-77 (@0x3cd70-0x3cd8c);
 *   8 → showY+showH-19-16*(+0x94) (@0x3cbe8-0x3cc24).
 * Text origin (drawTextFrame): y0+9 (@0x3c870); X/anchor: modes 2/4 → CX
 * centre (mode 4 y+4, @0x3c90c-0x3c928), 6 → CX centre (@0x3cabc), 3/7/8 →
 * right at (lcdW > showW ? showX+showW : lcdW) - 10 (@0x3c8d8-0x3c904),
 * else left at 10 (@0x3c8c8). `flag` = mode <= 1 (@0x3cc58) gates the DSC
 * sheet / name tag / SKIP-or-bottom-UI chrome and the corner marker.
 * Marker (after the text): flag boxes → typing & paused → 'continue'
 * (EventMgr_drawContinue @0x3ca80), fully typed → 'arrow'
 * (EventMgr_drawDnArrow @0x3cb20), both at (lcdW-14, lcdH-15); mode 4 fully
 * typed → 'arrow' at (lcdW-17, textY+20) (@0x3cad8-0x3caf8).
 */
/**
 * @param {RoP2TextBox} tb
 * @param {number} lcdW
 * @param {any} policy
 * @returns {number}
 */
function resolveMode2LineCountWidth(tb, lcdW, policy) {
  // Approved ROP2-B20 (S09-R7-01): measure mode-2 vertical line count at tb.width (lcdW - 40) instead of lcdW - 14.
  if (applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B20', 'EventMgr_drawText:mode2-wrap-width', {
    tbWidth: tb.width,
    lcdW,
  })) {
    return tb.width;
  }
  return lcdW - 14;
}

/**
 * @param {number} mode
 * @param {string[]} cells
 * @param {RoP2TextBox} tb
 * @param {{lcdW?: number, lcdH?: number, box?: {x: number, y: number, w: number, h: number}, policy?: any}} lcdW
 * @returns {{y0: number, popup: {x: number, y: number, w: number, h: number, style: number, alphaPct: number} | null, X: number, Y: number, anchor: number}}
 */
function computeTextBoxLayout(mode, cells, tb, { lcdW, lcdH, box, policy }) {
  const CX = /** @type {number} */ (lcdW) >> 1;
  const CY = /** @type {number} */ (lcdH) >> 1;
  let y0;
  let popup = null;
  switch (mode) {
    case 1: y0 = 2; break;
    case 2: {
      let n = rop2NativeLineCount(cells, resolveMode2LineCountWidth(tb, /** @type {number} */ (lcdW), policy)) - 5 * tb.page;
      n = ((n << 16) >> 16);
      if (n >= 5) n = 5;
      const span = (((16 * n - 5) << 16) >> 16);
      y0 = CY - (span >> 1);
      break;
    }
    case 3: y0 = /** @type {number} */ (lcdH) - 74; break;
    case 4:
      y0 = CY - 48;
      popup = { x: 0, y: y0, w: /** @type {number} */ (lcdW), h: 50, style: 1, alphaPct: 60 };
      break;
    case 5: case 6: case 7: y0 = /** @type {{x: number, y: number, w: number, h: number}} */ (box).y + /** @type {{x: number, y: number, w: number, h: number}} */ (box).h - 77; break;
    case 8: y0 = /** @type {{x: number, y: number, w: number, h: number}} */ (box).y + /** @type {{x: number, y: number, w: number, h: number}} */ (box).h - 19 - ROP2_HF.lineAdvance * tb.totalLines; break;
    default: y0 = /** @type {number} */ (lcdH) - 74;
  }
  let X = 10;
  let Y = y0 + 9;
  let anchor = 0;
  if (mode === 4 || mode === 2) {
    X = CX;
    anchor = 1;
    if (mode === 4) Y += 4;
  } else if (mode === 6) {
    X = CX;
    anchor = 1;
  } else if (mode === 3 || mode === 7 || mode === 8) {
    X = (/** @type {number} */ (lcdW) > /** @type {{x: number, y: number, w: number, h: number}} */ (box).w ? /** @type {{x: number, y: number, w: number, h: number}} */ (box).x + /** @type {{x: number, y: number, w: number, h: number}} */ (box).w : /** @type {number} */ (lcdW)) - 10;
    anchor = 2;
  }
  return { y0, popup, X, Y, anchor };
}

/**
 * @param {boolean} flag
 * @param {number} mode
 * @param {boolean} proceeding
 * @param {boolean} paused
 * @param {{lcdW?: number, lcdH?: number, y?: number}} lcdW
 * @returns {{kind: string, x: number, y: number} | null}
 */
function computeTextBoxMarker(flag, mode, proceeding, paused, { lcdW, lcdH, y }) {
  if (flag) {
    if (proceeding) return paused ? { kind: 'continue', x: /** @type {number} */ (lcdW) - 14, y: /** @type {number} */ (lcdH) - 15 } : null;
    return { kind: 'arrow', x: /** @type {number} */ (lcdW) - 14, y: /** @type {number} */ (lcdH) - 15 };
  }
  if (mode === 4 && !proceeding) return { kind: 'arrow', x: /** @type {number} */ (lcdW) - 17, y: /** @type {number} */ (y) + 20 };
  return null;
}

/**
 * @param {RoP2TextBox} tb
 * @param {{lcdW?: number, lcdH?: number, show?: {x: number, y: number, w: number, h: number} | null, policy?: any}} lcdW
 * @returns {Record<string, any>}
 */
export function rop2TextBoxDrawPlan(tb, { lcdW, lcdH, show = null, policy = null } = {}) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || /** @type {number} */ (lcdW) <= 0 || /** @type {number} */ (lcdH) <= 0) {
    throw new RangeError(`rop2 textbox draw: live LCD required, got ${String(lcdW)}x${String(lcdH)}`);
  }
  const cells = boxCells(tb);
  const box = /** @type {{x: number, y: number, w: number, h: number}} */ (show ?? { x: 0, y: 50, w: lcdW, h: /** @type {number} */ (lcdH) - 100 }); // Map_initVar DP rect (Map_getShowX/Y/W/H @0x5cfec..)
  const mode = Number.isInteger(tb.mode) ? tb.mode : 0;
  const flag = mode <= 1;
  const { y0, popup, X, Y, anchor } = computeTextBoxLayout(mode, cells, tb, { lcdW, lcdH, box, policy });
  const walk = rop2DrawWalk(cells, {
    start: tb.pageStart, end: tb.pageStart + tb.cursor, width: tb.width, anchor, x: X, y: Y, pauseSkip: tb.pauseSkip, policy,
  });
  const proceeding = tb.cursor < tb.pageLen; // EventMgr_isProceedTalk @0x39598
  const paused = tb.pauseState === 1 || walk.pauseHit;
  const marker = computeTextBoxMarker(flag, mode, proceeding, paused, { lcdW, lcdH, y: Y });
  return {
    mode, flag, frameY: y0, popup,
    text: { x: X, y: Y, anchor },
    glyphs: walk.glyphs, lines: walk.lines, pauseHit: walk.pauseHit,
    proceeding, marker,
    color: walk.color, penColor: walk.penColor ?? walk.color,
  };
}

/** Glyph count of [start, end) as the drawer would lay it (pauses walked
 *  over) — the observation counters (cursor/glyphs) of the reveal state.
 * @param {string | string[]} raw
 * @param {number} start
 * @param {number} end
 * @param {number} width
 * @returns {number}
 */
export function rop2GlyphCount(raw, start, end, width) {
  return rop2DrawWalk(raw, { start, end, width, pauseSkip: Infinity }).glyphs.length;
}
