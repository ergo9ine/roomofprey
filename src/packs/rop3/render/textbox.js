// @ts-check
/* GAME-PACK 3 (RoP3) NATIVE TEXTBOX MACHINE — pure, browser-safe, no DOM.
 *
 * The EventMgr textbox and HF_* text walkers of guest3.arm32 reproduced over
 * a BYTE-CELL view of the decoded string: every CP949 two-byte (Hangul)
 * character occupies TWO cells (the lead cell carries the character, the
 * trail cell is ROP3_TRAIL) so every native byte offset — spans, cursors, page
 * starts, the GetLineWidth absolute-index quirk — is the same number here.
 *
 *   _eventManager (@0xbc3e0) fields modelled:
 *   +0x84 mode   +0x86 text id   +0x90 page start   +0x94 total (size-1)
 *   +0x98 cursor +0x9c page len  +0xa4 line count   +0xb0 wrap width
 *   +0xb8 lines per page  +0x8a speed mode  +0x8b speed counter
 *   +0x8c "page measured"  +0x7c OK-box flag  +0x80 dwell  +0xd4 page no.
 *   +0xc0/+0xc1 talker motion   _iPauseState @0xbce5f  _iPauseSkipCnt @0xbce9c
 *
 * Routines (each cited to its instructions):
 *   rop3EngWidth          HF_getRealEngWidth @0x62d40 (_iWidthEng @0xa808c for
 *                         0x20..0x7d, WIDTH_ENG 7 otherwise) — ASCII is
 *                         PROPORTIONAL: advance = width + 1
 *   rop3SpanPanic         HF_GetByteLenPrintableForPanicR @0x6350c (page span)
 *   rop3SpanPlain         HF_GetByteLenPrintable @0x63138 (line count / right anchor)
 *   rop3NativeLineCount   HF_GetLineCount @0x63250
 *   rop3NextLen           HF_GetNextLenForPanicR @0x6343c with flag 1: ONE glyph
 *   rop3NextWord          HF_GetNextWordForPanicR @0x632b4 ('1 speed = word mode)
 *   rop3GetWidth2         HF_GetWidth2 @0x62e3c   rop3GetLineWidth HF_GetLineWidth @0x6367c
 *   rop3DrawWalk          HF_DrawTextAnchorH2ForPanicR @0x6631c
 *   rop3OpenTextBox       EventMgr_setTextScript @0x4a548 + setTextBox @0x41c70
 *   rop3TextBoxTick       EventMgr_tickMovie @0x49d48 (talk + dwell arms) +
 *                         tickTextBox @0x48384 / setCurLineLength @0x4823c +
 *                         the frame's draw (pause / speed / motion side effects)
 *   rop3TextBoxKey        EventMgr_keyPressedInTextBox @0x48c0c
 *   rop3TextBoxDrawPlan   EventMgr_drawText @0x48874 -> drawTextFrame @0x47444
 *
 * In-text controls (HF_IsLookChar @0x62da4 '#', HF_IsSpeedChar @0x62db4 "'"):
 * each takes the NEXT byte as a digit and is never drawn. The drawer calls
 * EventMgr_setTalkerMotion(d) (@0x669cc) / EventMgr_setTextSpeed(d) (@0x669b4)
 * every frame it walks over one. Speed 0 types one glyph per frame, 1 types a
 * word per frame, n >= 2 one glyph every TALK_SPEED[n]+1 frames
 * (TALK_SPEED @0xa805c = 1,1,4,0).
 */
import { applyRoP3Patch, isRoP3PatchEnabled, fireRoP3Patch } from '../core/patches/policy.js';

/* _iWidthEng @0xa808c — the per-character ASCII widths for 0x20..0x7d
 *  (read from the shipped .data; pinned word-for-word by the parity test). */
export const /** @type {any} */ ROP3_ENG_WIDTHS = Object.freeze([
  3, 2, 4, 8, 6, 6, 8, 3, 4, 4, 5, 7, 3, 8, 2, 6, 6, 4, 5, 5, 5, 5, 5, 5, 5, 5, 2, 2, 6, 6, 6, 6,
  8, 7, 6, 6, 6, 6, 6, 6, 6, 2, 5, 6, 6, 7, 6, 7, 6, 7, 6, 6, 7, 6, 7, 7, 7, 7, 6, 4, 6, 4, 6, 7,
  4, 6, 5, 5, 5, 5, 5, 5, 5, 2, 4, 5, 2, 7, 5, 5, 5, 5, 4, 5, 4, 5, 5, 5, 5, 6, 5, 4, 2, 4,
]);
/* HF_Initialize @0x84ec0 arguments: WIDTH_ENG 7 (the fallback width),
 *  REAL_WIDTH_HAN 10 (Hangul extent; advance 11), HEIGHT_HAN 11 (row pitch 16). */
export const /** @type {any} */ ROP3_HF = Object.freeze({ engFallback: 7, hanExtent: 10, hanAdvance: 11, lineAdvance: 16 });
/* TALK_SPEED @0xa805c (3 bytes: the speed-mode frame divisors the +0x8b
 *  counter compares, `ldrb r3,[r1,r3] @0x48294`). The index is the unsigned
 *  +0x8a byte, so a speed digit outside '0'..'2' (only debug strings such as
 *  "'S" / "'." carry one) reads the NEIGHBOURING .data — BATTLE_BOX_X/Y,
 *  _lRankTime, _iOptionMaxSel ... _iWidthEng — taken here as the shipped
 *  static image (256 bytes from 0xa805c). */
export const /** @type {any} */ ROP3_TALK_SPEED = Object.freeze([1, 1, 4, 0, 221, 255, 240, 255, 5, 0, 25, 0, 96, 255, 179, 255, 6, 0, 89, 0, 24, 38, 117, 21, 0, 0, 0, 0, 6, 2, 2, 2, 2, 2, 5, 2, 2, 2, 0, 0, 0, 2, 4, 9, 1, 0, 0, 0, 3, 2, 4, 8, 6, 6, 8, 3, 4, 4, 5, 7, 3, 8, 2, 6, 6, 4, 5, 5, 5, 5, 5, 5, 5, 5, 2, 2, 6, 6, 6, 6, 8, 7, 6, 6, 6, 6, 6, 6, 6, 2, 5, 6, 6, 7, 6, 7, 6, 7, 6, 6, 7, 6, 7, 7, 7, 7, 6, 4, 6, 4, 6, 7, 4, 6, 5, 5, 5, 5, 5, 5, 5, 2, 4, 5, 2, 7, 5, 5, 5, 5, 4, 5, 4, 5, 5, 5, 5, 6, 5, 4, 2, 4, 8, 255, 255, 0, 255, 255, 1, 0, 0, 0, 255, 255, 255, 255, 7, 10, 13, 16, 19, 0, 0, 0, 6, 10, 14, 18, 22, 0, 0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 255, 0, 0, 0, 51, 255, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 255, 69, 71, 73, 255, 255, 255, 255, 55, 57, 59, 61, 63, 65, 255, 255, 255, 70, 72, 74, 255, 255, 255, 255, 2, 4, 6, 9, 7, 6, 2, 5, 2, 5, 4, 7, 218, 255, 14, 0, 184, 255, 64, 0, 228, 255, 0, 0, 49, 0, 79, 0, 109, 0, 139, 0, 168, 0, 203, 0]);
/* t/CTT escapes (the colour chars) and their RGB; the base text colour is
 *  HF_SetColor(0xc7c1b8) @0x47530 (equal to '&'). */
export const /** @type {any} */ ROP3_CTT = Object.freeze({
  '&': '#c7c1b8', $: '#a32d24', '{': '#d78330', '}': '#c69f59', '|': '#ab5636', '\\': '#3b352c',
});
export const ROP3_TEXT_BASE_COLOR = '#c7c1b8';

const PAUSE = '`';
/** The trail-byte cell of a two-byte character: a >= 0x80 byte to every
 *  native class test (a control that swallows a lead byte leaves the trail
 *  to be read as a lead, exactly as the guest does). */
export const ROP3_TRAIL = '\uffff';
const LOOK = '#';
const SPEED = "'";

const EUC_KR_DECODER = new TextDecoder('euc-kr');
let /** @type {any} */ cp949RevMap = null;
function getCp949RevMap() {
  if (cp949RevMap) return cp949RevMap;
  const rev = new Map();
  const pair = new Uint8Array(2);
  for (let b1 = 0x81; b1 <= 0xfe; b1 += 1) {
    pair[0] = b1;
    for (let b2 = 0x41; b2 <= 0xfe; b2 += 1) {
      pair[1] = b2;
      const s = EUC_KR_DECODER.decode(pair);
      if (s.length === 1 && s !== '\ufffd' && !rev.has(s)) {
        rev.set(s, (b1 << 8) | b2);
      }
    }
  }
  rev.set('쫒', (0xa6 << 8) | 0x69);
  cp949RevMap = rev;
  return rev;
}

/** Build the byte-cell view of a decoded string. */
export function rop3Cells(/** @type {any} */ raw) {
  const rev = getCp949RevMap();
  const /** @type {any} */ cells = [];
  const /** @type {any} */ bytes = [];
  for (const ch of String(raw ?? '')) {
    const cp = ch.charCodeAt(0);
    if (cp > 0x7f) {
      const pair = rev.get(ch);
      const lead = pair !== undefined ? (pair >> 8) : 0xb0;
      const trail = pair !== undefined ? (pair & 0xff) : 0xa1;
      cells.push(ch, ROP3_TRAIL);
      bytes.push(lead, trail);
    } else {
      cells.push(ch);
      bytes.push(cp);
    }
  }
  cells.bytes = new Uint8Array(bytes);
  return cells;
}

function isWideCell(/** @type {any} */ c) { return c !== undefined && c !== '' && c.charCodeAt(0) > 0x7f; } // `tst rX,#0x80`
function isEscape(/** @type {any} */ c) { return c === ';' || Object.prototype.hasOwnProperty.call(ROP3_CTT, c); } // HF_IsEscape @0x62dc4
function code(/** @type {any} */ c) { return c === undefined || c === '' ? 0 : c.charCodeAt(0); }

/* HF_getRealEngWidth @0x62d40: `sub r2,r0,#0x20; cmp r2,#0x5d; bls` table,
 *  else WIDTH_ENG. */
export function rop3EngWidth(/** @type {any} */ ch) {
  const k = code(ch) - 0x20;
  return k >= 0 && k <= 0x5d ? ROP3_ENG_WIDTHS[k] : ROP3_HF.engFallback;
}

function requireWidth(/** @type {any} */ width) {
  if (!Number.isInteger(width) || width < ROP3_HF.hanExtent) {
    throw new RangeError(`rop3 textbox: wrap width ${String(width)} cannot hold one glyph`);
  }
}

/* HF_GetByteLenPrintableForPanicR @0x6350c (str, end, start, width, maxLines):
 *  space at pen 0 skipped; Hangul fits iff pen+10 <= width (else the line
 *  breaks without consuming); escapes consumed ( ';' breaks); pause consumed;
 *  look/speed consume two bytes; NUL stops; ASCII fits iff pen+w <= width,
 *  advance w+1. Loop while pos < end && lines < maxLines. Returns the span. */
export function rop3SpanPanic(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ width, /** @type {any} */ maxLines, /** @type {any} */ end = cells.length) {
  requireWidth(width);
  const stop = Math.min(end, cells.length);
  let pos = start;
  let pen = 0;
  let lines = 0;
  while (pos < stop && lines < maxLines) {
    const c = cells[pos];
    if (c === ' ' && pen === 0) { pos += 1; continue; }
    if (isWideCell(c)) {
      if (pen + ROP3_HF.hanExtent <= width) { pen += ROP3_HF.hanAdvance; pos += 2; } else { lines += 1; pen = 0; }
      continue;
    }
    if (isEscape(c)) {
      if (c === ';') { lines += 1; pen = 0; }
      pos += 1;
      continue;
    }
    if (c === PAUSE) { pos += 1; continue; }
    if (c === LOOK || c === SPEED) { pos += 2; continue; }
    if (code(c) === 0) break;
    const w = rop3EngWidth(c);
    if (width < w + pen) { lines += 1; pen = 0; continue; }
    pen += w + 1;
    pos += 1;
  }
  return pos - start;
}

/* HF_GetByteLenPrintable @0x63138: the same walk WITHOUT the pause / look /
 *  speed arms — those bytes are measured as ASCII (used by HF_GetLineCount and
 *  HF_GetLineWidth). */
export function rop3SpanPlain(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ width, /** @type {any} */ maxLines, /** @type {any} */ end = cells.length) {
  requireWidth(width);
  const stop = Math.min(end, cells.length);
  let pos = start;
  let pen = 0;
  let lines = 0;
  while (pos < stop && lines < maxLines) {
    const c = cells[pos];
    if (c === ' ' && pen === 0) { pos += 1; continue; }
    if (isWideCell(c)) {
      if (pen + ROP3_HF.hanExtent <= width) { pen += ROP3_HF.hanAdvance; pos += 2; } else { lines += 1; pen = 0; }
      continue;
    }
    if (isEscape(c)) {
      if (c === ';') { lines += 1; pen = 0; }
      pos += 1;
      continue;
    }
    if (code(c) === 0) break;
    const w = rop3EngWidth(c);
    if (width < w + pen) { lines += 1; pen = 0; continue; }
    pen += w + 1;
    pos += 1;
  }
  return pos - start;
}

/* HF_GetLineCount @0x63250 (str, end, width): one-line plain spans until 0. */
export function rop3NativeLineCount(/** @type {any} */ cells, /** @type {any} */ width, /** @type {any} */ end = cells.length) {
  let pos = 0;
  let n = 0;
  for (;;) {
    const span = rop3SpanPlain(cells, pos, width, 1, end);
    if (span === 0) return n;
    n += 1;
    pos += span;
  }
}

/** PanicR line count: one-line Panic spans until 0 (ROP3-B31 mode-2 helper). */
export function rop3PanicLineCount(/** @type {any} */ cells, /** @type {any} */ width, /** @type {any} */ end = cells.length) {
  let pos = 0;
  let n = 0;
  for (;;) {
    const span = rop3SpanPanic(cells, pos, width, 1, end);
    if (span === 0) return n;
    n += 1;
    pos += span;
  }
}

/* HF_GetNextLenForPanicR @0x6343c (str, end, start, cur, flag=1): spaces,
 *  escapes and pauses walked over; look/speed skip two bytes; returns just
 *  past the first printable glyph (one per call); end-start at the end. */
export function rop3NextLen(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ cur, /** @type {any} */ end = cells.length) {
  let p = start + cur;
  while (p < end) {
    const c = cells[p];
    if (isWideCell(c)) return p + 2 - start;
    if (c === ' ' || isEscape(c) || c === PAUSE) { p += 1; continue; }
    if (c === LOOK || c === SPEED) { p += 2; continue; }
    return p + 1 - start;
  }
  return end - start;
}

const WORD_DELIMS = new Set(['\n', ' ', '!', ',', '.', '?']); // jump table @0x63340 (0x0a,0x20,0x21,0x2c,0x2e,0x3f)
/* HF_GetNextWordForPanicR @0x632b4: escapes/pauses walked; look/speed skip
 *  two; Hangul +2; a delimiter is revealed WITH the word; end+1-start at the
 *  end (clamped by the caller). */
export function rop3NextWord(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ cur, /** @type {any} */ end = cells.length) {
  let p = start + cur;
  while (p < end) {
    const c = cells[p];
    if (isEscape(c) || c === PAUSE) { p += 1; continue; }
    if (c === LOOK || c === SPEED) { p += 2; continue; }
    if (WORD_DELIMS.has(c)) return p + 1 - start;
    p += isWideCell(c) ? 2 : 1;
  }
  return end + 1 - start;
}

/** Resolve (policy, panicControls) from an opt that is a policy or {policy, panicControls}. */
function resolveWidthArgs(/** @type {any} */ opt, /** @type {any} */ panicArg) {
  let policy = opt ?? null;
  let panicControls = panicArg;
  if (opt && typeof opt === 'object' && !(typeof opt.isEnabled === 'function') && ('policy' in opt || 'panicControls' in opt)) {
    policy = opt.policy ?? null;
    if (panicControls === undefined) panicControls = opt.panicControls;
  }
  return { policy, panicControls };
}

/* HF_GetWidth2 @0x62e3c (str, end, pos, maxW): 1 + advances to `end`,
 *  stopping at ';' or NUL; escapes add nothing; every other byte (pause and
 *  controls included) adds its ASCII width+1; an add past maxW (>0) returns
 *  the width before it; a width of 1 reads 0. */
export function rop3GetWidth2(/** @type {any} */ cells, /** @type {any} */ end, /** @type {any} */ pos, /** @type {any} */ maxW, /** @type {any} */ opt = null, /** @type {any} */ panicArg = undefined) {
  const { policy, panicControls } = resolveWidthArgs(opt, panicArg);
  const skipFix = panicControls !== false && isRoP3PatchEnabled('ROP3-B31', policy);
  let w = 1;
  let p = pos;
  let fired = false;
  while (p < end) {
    const c = cells[p];
    let next;
    if (isWideCell(c)) { next = w + ROP3_HF.hanAdvance; p += 2; } else {
      if (c === ';' || code(c) === 0) break;
      if (skipFix && (c === PAUSE || c === LOOK || c === SPEED)) {
        if (!fired) { fired = true; fireRoP3Patch('ROP3-B31', 'textbox:getWidth2ControlSkip', { pos: p, char: c }, policy); }
        next = w; p += c === PAUSE ? 1 : 2;
      } else if (isEscape(c)) { next = w; p += 1; } else { next = w + 1 + rop3EngWidth(c); p += 1; }
    }
    if (maxW > 0 && maxW < next) return w; // @0x62ea4 -> @0x62f24 (no 1 -> 0 fold)
    w = next;
  }
  return w === 1 ? 0 : w;
}

/* HF_GetLineWidth @0x6367c (str, start, width, lineNo): two plain spans from
 *  `start` over a 1000-byte end, then GetWidth2(end = a+b, pos = a) with the
 *  SPANS used as absolute indices (the guest's own quirk, kept). */
export function rop3GetLineWidth(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ width, /** @type {any} */ lineNo, /** @type {any} */ opt = null, /** @type {any} */ panicArg = undefined) {
  const { policy, panicControls } = resolveWidthArgs(opt, panicArg);
  const end = Math.min(1000, cells.length);
  const a = rop3SpanPlain(cells, start, width, lineNo - 1, end);
  const b = rop3SpanPlain(cells, start, width, lineNo, end);
  if (start > 0 && isRoP3PatchEnabled('ROP3-B31', policy)) {
    fireRoP3Patch('ROP3-B31', 'textbox:getLineWidthOffset', { start, a, b, pos: start + a, end: start + b }, policy);
    return rop3GetWidth2(cells, start + b, start + a, width, { policy, panicControls });
  }
  return rop3GetWidth2(cells, a + b, a, width, { policy, panicControls });
}

/*
 * HF_DrawTextAnchorH2ForPanicR @0x6631c over [start, end) — the glyphs the
 * frame draws. Colour state: base colour, then every CTT escape in [0,start)
 * (the pre-pass @0x663d0). Per byte: pause -> stop at the (pauseSkip+1)-th
 * (@0x66654-0x66690, EventMgr_PauseText(1)); look/speed -> the control fires
 * (@0x665f4-0x66600) and the byte falls into the ASCII arm; Hangul -> pen+10 >
 * width breaks (@0x66798) else drawn, +11; space at pen 0 skipped; ASCII arm:
 * ';' or pen+w > width breaks (';' consumed) BEFORE the control/colour tests
 * (@0x667f8-0x66834), then look/speed skip two (@0x66838), colour escapes
 * recolour (@0x67040), else a glyph, +w+1. Line origin per anchor: 0 -> X,
 * 1 -> X - GetWidth2(end,pos)/2, 2 -> X - GetLineWidth(start,lineNo).
 */
function walkOrigin(/** @type {any} */ { anchor, X, cells, end, pos, start, width, lineNo, policy = null, panicControls = true }) {
  const /** @type {any} */ opts = { policy, panicControls };
  if (anchor === 1) return X - (rop3GetWidth2(cells, end, pos, width, opts) >> 1);
  if (anchor === 2) return X - rop3GetLineWidth(cells, start, width, lineNo, opts);
  return X;
}

function readPanicControl(/** @type {any} */ c, /** @type {any} */ cells, /** @type {any} */ pos) {
  // ORIGINAL-BUG P3-S09-R2-05: in-text speed/look controls consume one raw CP949 byte; a swallowed Hangul lead leaves its trail byte to be re-read
  // ORIGINAL-BUG P3-S02-R2-02: HF_DrawTextOutlineH2ForPanicR @0x64850 / HF_DrawTextAnchorH2ForPanicR @0x6631c read the raw CP949 operand byte after the control and index TALK_SPEED out-of-bounds
  const rawByte = cells.bytes ? cells.bytes[pos + 1] : code(cells[pos + 1]);
  const d = (((rawByte ?? 0) - 0x30) << 24) >> 24;
  return { kind: c === LOOK ? 'motion' : 'speed', value: d, pos };
}

function walkInitialColor(/** @type {any} */ cells, /** @type {any} */ start, /** @type {any} */ baseColor, /** @type {any} */ colorEscapes) {
  let color = baseColor;
  if (!colorEscapes) return color;
  const limit = Math.min(start, cells.length);
  for (let i = 0; i < limit; i += 1) color = ROP3_CTT[cells[i]] ?? color;
  return color;
}

function walkPanicEscape(/** @type {any} */ c, /** @type {any} */ cells, /** @type {any} */ pos, /** @type {any} */ pauseSkip, /** @type {any} */ state, /** @type {any} */ controls) {
  if (c === PAUSE) {
    state.pauses += 1;
    if (state.pauses - 1 === pauseSkip) { state.pauseHit = true; return 'break'; }
    state.pos += 1;
    return 'continue';
  }
  if (c === LOOK || c === SPEED) controls.push(readPanicControl(c, cells, pos));
  return null;
}

/** Fire ROP3-B31 once per walk when a zero-width control avoids a wrap. */
function maybeFireWrap(/** @type {any} */ wctx, /** @type {any} */ c) {
  if (!wctx.fixWrap || wctx.wrapFired) return;
  if (wctx.state.pen + rop3EngWidth(c) <= wctx.width) return;
  wctx.wrapFired = true;
  fireRoP3Patch('ROP3-B31', 'textbox:wrapControlBeforeWidth', { pos: wctx.state.pos, char: c }, wctx.policy);
}

function stepWalkCell(/** @type {any} */ c, /** @type {any} */ wctx) {
  const { state, width, Y, glyphs, panicControls, colorEscapes } = wctx;
  if (code(c) === 0) return 'break';
  if (panicControls) {
    const act = walkPanicEscape(c, wctx.cells, state.pos, wctx.pauseSkip, state, wctx.controls);
    if (act) return act;
  }
  if (isWideCell(c)) {
    if (state.pen + ROP3_HF.hanExtent > width) { wctx.newline(); return 'continue'; }
    glyphs.push({ char: c, x: state.x, y: Y + state.line * ROP3_HF.lineAdvance, color: state.color, pos: state.pos, line: state.line });
    state.x += ROP3_HF.hanAdvance;
    state.pen += ROP3_HF.hanAdvance;
    state.pos += 2;
    return 'continue';
  }
  if (c === ' ' && state.pen === 0) { state.pos += 1; return 'continue'; }
  const w = rop3EngWidth(c);
  if (wctx.fixWrap && panicControls && (c === LOOK || c === SPEED)) {
    maybeFireWrap(wctx, c);
    state.pos += 2;
    return 'continue';
  }
  if (wctx.fixWrap && colorEscapes) {
    const ccFix = ROP3_CTT[c];
    if (ccFix) {
      maybeFireWrap(wctx, c);
      state.color = ccFix;
      state.pos += 1;
      return 'continue';
    }
  }
  if (c === ';' || state.pen + w > width) {
    if (c === ';') state.pos += 1;
    wctx.newline();
    return 'continue';
  }
  if (panicControls && (c === LOOK || c === SPEED)) { state.pos += 2; return 'continue'; }
  // _applyColorChange (@0x67040 gate): HF_DrawItemTextOutlineH2 @0x6628c clears
  // it, so outline/item text draws the escape bytes as plain glyphs.
  const cc = colorEscapes ? ROP3_CTT[c] : null;
  if (cc) { state.color = cc; state.pos += 1; return 'continue'; }
  glyphs.push({ char: c, x: state.x, y: Y + state.line * ROP3_HF.lineAdvance, color: state.color, pos: state.pos, line: state.line });
  state.x += w + 1;
  state.pen += w + 1;
  state.pos += 1;
  return 'continue';
}

export function rop3DrawWalk(/** @type {any} */ cells, /** @type {any} */ { start = 0, end = cells.length, width, anchor = 0, x: X = 0, y: Y = 0, pauseSkip = 0, baseColor = ROP3_TEXT_BASE_COLOR, colorEscapes = true, panicControls = true, policy = null } = {}) {
  requireWidth(width);
  const stop = Math.min(end, cells.length);
  const fixWrap = isRoP3PatchEnabled('ROP3-B31', policy);
  const /** @type {any} */ glyphs = [];
  const /** @type {any} */ controls = [];
  const /** @type {any} */ state = {
    pos: start, pen: 0, line: 0, lineNo: 1, pauses: 0, pauseHit: false,
    color: walkInitialColor(cells, start, baseColor, colorEscapes),
    x: 0,
  };
  const syncX = () => { state.x = walkOrigin({ anchor, X, cells, end, pos: state.pos, start, width, lineNo: state.lineNo, policy, panicControls }); };
  syncX();
  const /** @type {any} */ wctx = {
    cells, width, Y, pauseSkip, panicControls, colorEscapes, glyphs, controls, state, fixWrap, policy, wrapFired: false,
    newline: () => { state.lineNo += 1; state.line += 1; state.pen = 0; syncX(); },
  };
  while (state.pos < stop) {
    if (stepWalkCell(cells[state.pos], wctx) === 'break') break;
  }
  return { glyphs, controls, pauseHit: state.pauseHit, lines: state.line + 1 };
}

/* ------------------------------------------------------------ the box --- */

/* tickMovie @0x49d48 opcode table: ops 44/45/48/54/55 take the dwell arm
 *  @0x49f18 (auto-close after +0x80 frames once the string is typed, unless
 *  +0x7c); 49/50/52/56/57/60 the plain talk arm @0x49fdc. */
export const /** @type {any} */ ROP3_DWELL_OPS = Object.freeze([44, 45, 48, 54, 55]);
const DWELL_OPS = new Set(ROP3_DWELL_OPS);

/* The setTextScript @0x4a548 per-op box words: mode (+0x84), lines per page
 *  (+0xb8; initTextBox @0x48b8c leaves 3), and the hold byte for 48/54/55
 *  (1 -> OK box: +0x7c=1, +0x80=0; else +0x7c=0, +0x80=hold). */
export function rop3TextOpBox(/** @type {any} */ op, /** @type {any} */ operands = [], /** @type {any} */ { lcdH = 400 } = {}) {
  const s8 = (/** @type {any} */ v) => ((v ?? 0) << 24) >> 24;
  const u8 = (/** @type {any} */ v) => (v ?? 0) & 0xff;
  switch (op) {
    case 48: case 54: return { mode: 2, maxLines: 5, textId: u8(operands[0]), hold: s8(operands[1]) };
    case 55: return { mode: s8(operands[0]) + 5, maxLines: 3, textId: u8(operands[1]), hold: s8(operands[2]) };
    case 60: return { mode: 1, maxLines: Math.trunc((lcdH - 0x13) / (11 + 7)), textId: u8(operands[0]), hold: null }; // @0x4a624-0x4a648
    case 57: return { mode: 4, maxLines: 3, textId: u8(operands[1]), titleId: u8(operands[0]), hold: null };
    default: return { mode: 0, maxLines: 3, textId: null, hold: null };
  }
}

/* EventMgr_setTextBox @0x41c70 wrap ladder (+0xb0) in native branch order. */
export function rop3TextBoxWidth(/** @type {any} */ { mode = 0, op = null, textAuto = false, battleFace = false } = {}, /** @type {any} */ lcdW = 240) {
  if (mode === 4) return lcdW - 0x32;
  if (op === 54 || op === 48 || textAuto) return lcdW - 0x28;
  if (mode === 9 && battleFace) return 0x74;
  if (mode === 9 || mode === 10) return lcdW - 0x3c;
  return lcdW - 0x14;
}

/** A fresh box: setTextScript + setTextBox (+0x8a speed 0, +0x80 -1, page 0,
 *  pause init). `hold` is the 48/54/55 s8 byte (null for the other ops). */
export function rop3OpenTextBox(/** @type {any} */ { raw = '', op = null, mode = 0, width, maxLines = 3, hold = null, textAuto = false, stalePageLen = 0, policy = null } = {}) {
  requireWidth(width);
  const cells = rop3Cells(raw);
  const keyFlag = hold === null ? 0 : (hold === 1 ? 1 : 0); // +0x7c
  const dwell = hold === null ? -1 : (hold === 1 ? 0 : hold); // +0x80
  // ORIGINAL-BUG S10-05: initTextBox @0x48b8c and setTextBox @0x41c70 retain
  // the previous box's line length at +0x9c until tickTextBox @0x48384 re-measures.
  let initialPageLen = Number.isInteger(stalePageLen) && stalePageLen > 0 ? stalePageLen : 0;
  if (initialPageLen > 0 && applyRoP3Patch(policy, 'ROP3-B31', 'textbox:openInitPageLen', { stalePageLen })) initialPageLen = 0;
  return {
    raw: String(raw ?? ''), cells, op, mode, width, maxLines, textAuto: textAuto === true,
    total: cells.length, // +0x94
    totalLines: rop3NativeLineCount(cells, width), // +0xa4
    pageStart: 0, cursor: 0, pageLen: initialPageLen, page: 0, measured: false,
    speed: 0, speedCount: 0,
    pauseState: 0, pauseSkip: 0,
    motion: null,
    keyFlag, dwell,
    dwellArm: DWELL_OPS.has(op) && hold !== null && keyFlag === 0, // hold null = the host owns the dwell (vm-rop3 tick)
    closed: false,
    policy,
  };
}

function setCurLineLength(/** @type {any} */ tb) {
  tb.pageLen = rop3SpanPanic(tb.cells, tb.pageStart, tb.width, tb.maxLines, tb.total); // @0x4826c
  let next = tb.cursor;
  if (tb.speed === 0) next = rop3NextLen(tb.cells, tb.pageStart, tb.cursor, tb.total); // @0x4830c
  else if (tb.speed === 1) next = rop3NextWord(tb.cells, tb.pageStart, tb.cursor, tb.total); // @0x48330
  else {
    // ORIGINAL-BUG P3-S01-13: TALK_SPEED is a 3-byte table (@0xa805c); a speed
    // control byte >= 3 (e.g. the shipped apostrophe-dot "'." -> 254) indexes
    // past it into the neighbouring .data without a range check (@0x48290).
    const div = ROP3_TALK_SPEED[tb.speed] ?? 0;
    if (tb.speedCount === div) { next = rop3NextLen(tb.cells, tb.pageStart, tb.cursor, tb.total); tb.speedCount = 0; } else tb.speedCount = (tb.speedCount + 1) & 0xff; // @0x48288-0x482a8 / @0x48344
  }
  tb.cursor = next > tb.pageLen ? tb.pageLen : next; // @0x482ac-0x482b4
  if (tb.op === 54 || tb.textAuto) tb.cursor = tb.pageLen; // @0x482c0-0x482dc
  tb.measured = true; // +0x8c
}

/** The frame's draw side effects (HF_DrawTextAnchorH2ForPanicR over
 *  [+0x90, +0x90+0x98)): the (skip+1)-th pause sets the pause state; every
 *  walked speed/look control writes +0x8a / the talker motion. */
function observeDraw(/** @type {any} */ tb) {
  const walk = rop3DrawWalk(tb.cells, { start: tb.pageStart, end: tb.pageStart + tb.cursor, width: tb.width, pauseSkip: tb.pauseSkip, policy: tb.policy ?? null });
  for (const k of walk.controls) {
    if (k.kind === 'speed') tb.speed = k.value & 0xff; // strb @0x41828
    else if (tb.motion !== k.value) tb.motion = k.value; // @0x417fc-0x41808
  }
  if (walk.pauseHit) tb.pauseState = 1; // EventMgr_PauseText(1) @0x66edc
  return walk;
}

/*
 * One game frame: tickMovie's arm for the op (dwell @0x49f18 / talk @0x49fdc)
 * -> tickTextBox @0x48384 (re-measure + step while the pause state is not 1,
 * or whenever +0x9c is 0), the dwell countdown once the WHOLE string is typed
 * (+0x80 <= 0 closes via initTextBox @0x49f6c), then the frame's draw.
 */
export function rop3TextBoxTick(/** @type {any} */ tb, /** @type {any} */ { beforeDraw = null } = {}) {
  if (tb.closed) return { moved: false, close: false };
  const before = tb.cursor;
  if (tb.pageLen === 0 || tb.pauseState !== 1) setCurLineLength(tb);
  if (tb.dwellArm) {
    if (tb.pageStart + tb.cursor >= tb.total) tb.dwell -= 1; // subge @0x49f5c
    if (tb.dwell <= 0) { tb.closed = true; return { moved: tb.cursor !== before, close: true }; }
  }
  // drawText @0x48874 runs EventMgr_drawNormalFace (@0x48a60) BEFORE
  // drawTextFrame's walk: the face sees the walk results of the previous frame.
  if (typeof beforeDraw === 'function') beforeDraw(tb);
  const walk = observeDraw(tb);
  return {
    moved: tb.cursor !== before, close: false, paused: tb.pauseState === 1,
    looks: walk.controls.filter((/** @type {any} */ k) => k.kind !== 'speed').map((/** @type {any} */ k) => k.value), pauseHit: walk.pauseHit === true,
  };
}

/*
 * EventMgr_keyPressedInTextBox @0x48c0c for one OK: 'ignored' while +0x80 > 0;
 * 'unpause' (PauseText(0): skip+1, state 2); 'reveal' (cursor := +0x9c while
 * typing); 'page' (+0x90 += cursor, page+1, re-measure, cursor 0 — only once
 * the page was measured, +0x8c); 'close' at the end (initTextBox; a +0xbc
 * textAuto box stays: 'hold').
 */
export function rop3TextBoxKey(/** @type {any} */ tb) {
  if (tb.closed) return 'close';
  if (tb.dwell > 0) return 'ignored'; // @0x48c20-0x48c28
  if (tb.pauseState === 1) { tb.pauseSkip += 1; tb.pauseState = 2; return 'unpause'; } // PauseText(0) @0x41ac4: the NEXT frame's draw re-walks
  if (!tb.measured && applyRoP3Patch(tb.policy ?? null, 'ROP3-B31', 'textbox:keyMeasureFirst', { op: tb.op })) setCurLineLength(tb);
  if (tb.cursor < tb.pageLen) { tb.cursor = tb.pageLen; return 'reveal'; } // @0x48c88
  const next = tb.pageStart + tb.cursor;
  if (next < tb.total) {
    if (!tb.measured) return 'ignored'; // @0x48c94-0x48c9c
    tb.pageStart = next;
    tb.page += 1;
    setCurLineLength(tb);
    tb.cursor = 0;
    return 'page';
  }
  if (tb.textAuto) return 'hold'; // @0x48c74-0x48c7c
  tb.closed = true;
  return 'close';
}

/** Page spans of a whole string (the +0x90 walk). */
export function rop3TextBoxPages(/** @type {any} */ raw, /** @type {any} */ width, /** @type {any} */ maxLines) {
  const cells = rop3Cells(raw);
  const /** @type {any} */ spans = [];
  let start = 0;
  while (start < cells.length && spans.length < 200) {
    const s = rop3SpanPanic(cells, start, width, maxLines);
    spans.push(s);
    if (s <= 0) break;
    start += s;
  }
  return spans;
}

function resolveTextBoxMode2Total(/** @type {any} */ tb, /** @type {any} */ selectBarLines, /** @type {any} */ lcdW, /** @type {any} */ drawPolicy) {
  // EventMgr_getSelectBarLine @0x41c34: HF_GetLineCount(str, size, lcdW - 0x1d)
  if (Number.isInteger(selectBarLines)) return selectBarLines;
  if (isRoP3PatchEnabled('ROP3-B31', drawPolicy)) {
    const total = rop3PanicLineCount(tb.cells, tb.width);
    fireRoP3Patch('ROP3-B31', 'textbox:drawPlanMode2Panic', { panic: total, width: tb.width }, drawPolicy);
    return total;
  }
  return rop3NativeLineCount(tb.cells, lcdW - 0x1d);
}

function resolveTextBoxBoxY(/** @type {any} */ mode, /** @type {any} */ box, /** @type {any} */ CY, /** @type {any} */ lcdH, /** @type {any} */ tb, /** @type {any} */ total) {
  let boxY;
  switch (mode) {
    case 1: boxY = 2; break;
    case 2: {
      let n = ((total - 5 * tb.page) << 16) >> 16;
      if (n >= 5) n = 5;
      boxY = CY - ((((n - 1) * 5 + n * 11) << 16) >> 17);
      break;
    }
    case 4: boxY = CY - 0x4a; break;
    case 5: case 6: case 7: boxY = box.y + box.h - 0x4d; break;
    case 8: boxY = box.y + box.h - 16 * tb.totalLines - 0x13; break;
    case 9: boxY = CY - 0x5d; break;
    default: boxY = lcdH - 0x4b;
  }
  return (boxY << 16) >> 16;
}

function resolveTextBoxAnchor(/** @type {any} */ mode, /** @type {any} */ box, /** @type {any} */ CX, /** @type {any} */ lcdW, /** @type {any} */ boxY) {
  let x = 10;
  let y = boxY + 5;
  let anchor = 0;
  if (mode === 2 || mode === 4 || mode === 6) {
    x = CX;
    anchor = 1;
    if (mode === 4) y += 10;
  } else if (mode === 3 || mode === 7 || mode === 8) {
    x = (lcdW <= box.w ? lcdW : box.x + box.w) - 10;
    anchor = 2;
  }
  return { x, y, anchor };
}

function resolveTextBoxMarker(/** @type {any} */ tb, /** @type {any} */ flag, /** @type {any} */ mode, /** @type {any} */ lcdW, /** @type {any} */ lcdH, /** @type {any} */ CY) {
  const proceeding = tb.cursor < tb.pageLen; // EventMgr_isProceedTalk @0x417bc
  if (flag) {
    if (proceeding) {
      if (tb.pauseState === 1) return { kind: 'continue', x: lcdW - 0x13, y: lcdH - 0x19 };
      return null;
    }
    return { kind: 'arrow', x: lcdW - 0x13, y: lcdH - 0x19 };
  }
  if (mode === 4 && !proceeding) return { kind: 'arrow', x: lcdW - 0x13, y: CY - 0x20 };
  return null;
}

/*
 * The frame's text layer as EventMgr_drawText @0x48874 / drawTextFrame
 * @0x47444 lay it out (live LCD, `show` = the Map_getShow* rect):
 *   box Y (jump table @0x488a8): 0/3/default -> lcdH-0x4b; 1 -> 2;
 *   2 -> CY - ((n-1)*5 + n*11 >> 1), n = min(lines@(lcdW-0x1d, getSelectBarLine) -
 *        5*page, 5) (@0x48958-0x489b4); 4 -> CY-0x4a (popup @0x489d8);
 *   5..7 -> showY+showH-0x4d; 8 -> showY+showH - 16*(+0xa4) - 0x13
 *        (@0x48a1c-0x48a54); 9 -> CY-0x5d.
 *   pen: y = boxY+5 (mode 4: +10 more @0x47714); x = 10 left, CX centre
 *   (2/4/6), right edge (lcdW <= showW ? lcdW : showX+showW) - 10 (3/7/8).
 *   flag = mode <= 1: the #4b4a4a blend-3 sheet, then the corner marker:
 *   typing & paused -> drawContinue, fully typed -> drawDnArrow — on EVERY
 *   page, the last included (@0x475d4-0x478b4) — at (lcdW-0x13, lcdH-0x19);
 *   mode 4 fully typed -> drawDnArrow at (lcdW-0x13, CY-0x20).
 */
export function rop3TextBoxDrawPlan(/** @type {any} */ tb, /** @type {any} */ { lcdW, lcdH, show = null, selectBarLines = null, selectPopup = false, policy = null } = {}) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) throw new RangeError('rop3 textbox draw: live LCD required');
  const drawPolicy = policy ?? tb.policy ?? null;
  const box = show ?? { x: 0, y: 0, w: lcdW, h: lcdH };
  const CX = lcdW >> 1;
  const CY = lcdH >> 1;
  const mode = Number.isInteger(tb.mode) ? tb.mode : 0;
  const flag = mode <= 1;
  const total = mode === 2 ? resolveTextBoxMode2Total(tb, selectBarLines, lcdW, drawPolicy) : 0;
  const boxY = resolveTextBoxBoxY(mode, box, CY, lcdH, tb, total);
  const textAnchor = resolveTextBoxAnchor(mode, box, CX, lcdW, boxY);
  const walk = rop3DrawWalk(tb.cells, {
    start: tb.pageStart, end: tb.pageStart + tb.cursor, width: tb.width, anchor: textAnchor.anchor, x: textAnchor.x, y: textAnchor.y, pauseSkip: tb.pauseSkip, policy: drawPolicy,
  });
  const proceeding = tb.cursor < tb.pageLen; // EventMgr_isProceedTalk @0x417bc
  const marker = resolveTextBoxMarker(tb, flag, mode, lcdW, lcdH, CY);
  // the touch-phone SKIP art: Gbm_DrawGbmImg(_cGUIImage, 0x1b, 0, lcdH - h, 9)
  // on flag boxes (_isTouchPhone @0x476b8-0x4770c) — but only when no select popup is up:
  // S10-09 / S19-03: EventMgr_drawTextFrame @0x476ac calls EventMgr_isSelectPopup @0x41a30
  // ([em+0x18] == 4 and the select timer halfword [em+0x1a] == -1 or > 0) and @0x476b0-@0x476b4
  // branches to 0x4746c over the SKIP draw (@0x476cc-@0x4770c) whenever a selection is open.
  const skip = (flag && !selectPopup) ? { child: 0x1b, x: 0, yFromBottom: true, anchor: 9 } : null;
  return {
    mode, flag, boxY, skip,
    sheet: flag ? { x: 0, y: boxY, w: lcdW, h: lcdH - boxY, rgb: '#4b4a4a', level: 3 } : null,
    text: textAnchor,
    glyphs: walk.glyphs, pauseHit: walk.pauseHit, proceeding, marker,
  };
}

/* The HF glyph blit of the PanicR drawer: Hangul 16x11 cells at (x, y)
 *  (@0x669d4-0x66ed4); ASCII 8x11 t/HFE rows at (x, y+1) (the 8-wide arm
 *  @0x66f74 — RoP3 drops the ASCII cell ONE row, not the RoP1 two). Draws
 *  through the shared bitmap font's glyph tables (fillRect per lit pixel). */
export const ROP3_ASCII_ROW_SHIFT = 1;
/* ORIGINAL-BUG P3-S09-08: the shipped text pair a6 69 (Unicode 쫒) is outside
 *  the CP949 table. HF_DrawTextAnchorH2ForPanicR @0x669d4-0x66a0c computes
 *  idx=(lead-0xb0)*94+trail-0xa1 unchecked; for a6 69 that is -996, so the
 *  glyph word is read at _aabHanInfo(0xbcf44)-1992 = 0xbc77c instead of t/HIT.
 *  That address is the face-10 sprite holder: 0x0000 before SP_loadSprite
 *  loads s/SPR_CH_04, 0x1600 after its action-count byte 0x16 lands there.
 *  The two normalized 16x11 cells below are the native composition of those
 *  words (t/HFK+t/HCT+t/T10115): 6 ink pixels and 21 ink pixels.
 */
export const /** @type {any} */ ROP3_OOB_GLYPH = Object.freeze({
  char: '쫒',
  word0000: Object.freeze([0x60, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  word1600: Object.freeze([0xfc, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0x80, 0x00, 0xfe, 0x00, 0x00, 0x00]),
});

function rop3BlitHangulCell(/** @type {any} */ ctx, /** @type {any} */ cell, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color) {
  ctx.fillStyle = color;
  for (let row = 0; row < 11; row += 1) {
    const word = (cell[2 * row] << 8) | cell[2 * row + 1];
    for (let col = 0; col < 16; col += 1) if (word & (0x8000 >> col)) ctx.fillRect(x + col, y + row, 1, 1);
  }
}

/**
 * @param {any} ctx
 * @param {any} font
 * @param {any} ch
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} oobWord
 */
export function rop3DrawGlyph(ctx, font, ch, x, y, color, oobWord = 0) {
  if (ch === ROP3_OOB_GLYPH.char) {
    // ORIGINAL-BUG P3-S09-08: reproduce the original out-of-bounds glyph,
    // never the shared font's 41-pixel missing-glyph diagnostic box.
    rop3BlitHangulCell(ctx, oobWord === 0x1600 ? ROP3_OOB_GLYPH.word1600 : ROP3_OOB_GLYPH.word0000, x, y, color);
    return;
  }
  const g = font.glyphForChar(ch);
  if (g.kind === 'ascii') {
    ctx.fillStyle = color;
    for (let row = 0; row < g.rowBytes.length; row += 1) {
      const byte = g.rowBytes[row];
      for (let col = 0; col < 8; col += 1) if (byte & (0x80 >> col)) ctx.fillRect(x + col, y + ROP3_ASCII_ROW_SHIFT + row, 1, 1);
    }
    return;
  }
  font.drawGlyph(ctx, ch, x, y, color);
}

/* HF_DrawTextOutlineH2 @0x6522c (ItemData_DrawOutlineText* @0x6a200/@0x6a2bc):
 *  per glyph, the cell is first stamped at the nine offsets dx,dy in -1..1 in
 *  the OUTLINE colour (HF_DrawOutlinePixel @0x637a0), then drawn once in its
 *  own colour — glyph by glyph, so a following glyph's outline overwrites the
 *  previous glyph's edge pixels (proven pixel-final by
 *  tests/rop3-parity-acquire.test.js). */
export function rop3DrawOutlineGlyphs(/** @type {any} */ ctx, /** @type {any} */ font, /** @type {any} */ glyphs, /** @type {any} */ outlineCss, /** @type {any} */ css = (/** @type {any} */ c) => c, /** @type {any} */ oobWord = 0) {
  for (const g of glyphs) {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) rop3DrawGlyph(ctx, font, g.char, g.x + dx, g.y + dy, outlineCss, oobWord);
    rop3DrawGlyph(ctx, font, g.char, g.x, g.y, css(g.color), oobWord);
  }
}
