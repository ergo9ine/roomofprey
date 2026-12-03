/** [P6-C50] Pack-6 talk-text typing model (회색도시 2, THEATER guest).
 *
 *  One EFont singleton (`gClEFont` @0xa06a44) owns the reveal cursor shared by
 *  PrintTalk (talk), EventSelect (question), EventTalkMono (narration) and
 *  EventTalent. This module models that singleton plus the PrintTalk key
 *  handler. It is pure (no imports) and owns no runtime wiring: P6-B083 drives
 *  it from the play loop.
 *
 *  Provenance (THEATER guest `libmyst2.theater.5579f076.arm32`, sha256
 *  5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6; THUMB
 *  VAs; data file offset = VA − 0x1000):
 *  - SetTypingPixel @0x1e4ab4 (`str r1,[r0,#0x24]; cbnz; str r1,[r0,#0x20]`).
 *  - SetTyping @0x1e4ac0 (width [0x28], lines-per-page s8 [9] @0x1e4ac8,
 *    total [0xc] @0x1e4ae2, pageBase [0x10] @0x1e4ad6, curLine [0x14] @0x1e4adc,
 *    budget via SetTypingPixel @0x1e4ae4, 10 started bytes [0x30..0x39]
 *    @0x1e4ae8-@0x1e4af8, complete [0x3a] @0x1e4afa). Does NOT touch lineW
 *    [0x18] / revealed [0x1c].
 *  - EFont::DrawTypingString @0x1e5114 (reveal + draw; full path @0x1e5364 ->
 *    EFont::DrawString @0x1e4e24, which re-aligns the page-aligned y over the
 *    whole text: two GetYByAlign @0x1e5144 / @0x1e4e62, frame `preLines`).
 *  - SetTypingValue @0x1e50e8 (lineW [0x18] from flTextWidth vt+0x44; NULL
 *    line skips @0x1e50fa).
 *  - IsPrintTextTypingEnd @0x1e54bc, IsNextPageExist @0x1e54fc,
 *    NextPageTyping @0x1e5510, SetInputTypingSkip @0x1e54e8.
 *  - PrintTalk::KeyProcPrint @0x1b1c28, PrintTalk::Init @0x1b197c,
 *    PrintTalk::PrintTextStart @0x1b4e60 (SetTyping(w,2,text,10) @0x1b4f16-20;
 *    skip -> SetInputTypingSkip(1) @0x1b4f5e).
 *  - EventTalkMono::SetMono @0x1b4be2 (8-line pages), EventSelect::ShowSelect
 *    @0x1b5686 (SetTypingPixel(0)).
 *
 *  Census (device lines over the 29,929 shipped op64 sites): 25,886 unique
 *  strings; 24,866 one-line / 1,020 two-line; min device line width 12 px;
 *  Σ draws-to-end 1,506,796; max 208. Budget 10 px/frame at 30 fps = 300 px/s.
 *
 *  Refusals named here (not modelled):
 *  - `txt-typing-flag-alias` — the 10-byte started array aliases [0x3a]/[0x3b]
 *    at index 10/11; talk pages never index past pageBase+2 (shipped max 2).
 *  - `txt-typing-tag-lanes` — the 0x0c 's'/'w' letter-tag lanes and the
 *    [ts+0x51] hold byte; 0 shipped instances, mode is constant 1.
 *  - `txt-typing-end-sprite` — the end-of-text sprite (DrawText @0x1b1b32).
 *  - `txt-typing-frame-scale` — the budget is design px, never ×k.
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

/** [P6-C50] PrintTextStart @0x1b4f1a-@0x1b4f1c: SetTyping(.., pixel = 10). */
export const ROP6_TYPING_TALK_PIXEL = 10;
/** [P6-C50] PrintTextStart @0x1b4f16 `movs r2,#2`: two lines per page. */
export const ROP6_TYPING_TALK_LINES = 2;
/** [P6-C50] EventTalkMono::SetMono @0x1b4be8 `movs r2,#8` (mono owner; not wired by C50). */
export const ROP6_TYPING_MONO_LINES = 8;
/** [P6-C50] cflTagString::TagVarInit @0x23a87a/@0x23a88a: [ts+0x5c] = 1. */
export const ROP6_TYPING_DEFAULT_MODE = 1;
/** [P6-C50] DrawTypingString mode budgets: 0 -> 3 (@0x1e52e0), 2 -> 30 (@0x1e5352). */
export const ROP6_TYPING_MODE_BUDGET = Object.freeze({ 0: 3, 2: 30 });
/** [P6-C50] mode 1 with [EFont+0x20] == 0 -> 10 (`movs r3,#0xa` @0x1e535e). */
export const ROP6_TYPING_MODE1_FALLBACK = 10;
/** [P6-C50] PrintTalk::Init @0x1b198a: input type 1. */
export const ROP6_PRINT_INPUT_TYPE_INIT = 1;
/** [P6-C50] PrintTalk::DrawText pause form: BackLogMenu (form 29, `cmp r1,#0x1d` @0x1b1af6). */
export const ROP6_TYPING_PAUSE_FORM = 29;

function resolveOptionalRoP6Policy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

function advanceTypingEmptyLine(st, line, row, pol) {
  if (!applyRoP6Patch(pol, 'ROP6-B13', 'text-print.advanceEmptyLine', { line, lineW: st.lineW })) {
    return { line, row };
  }
  st.curLine += 1;
  const nextLine = line + 1;
  if (nextLine < st.total) st.lineW = st.widths[nextLine];
  return { line: nextLine, row: row + 1 };
}

/**
 * The EFont typing singleton (`gClEFont`, new(0x48) @0x1e4912). Every number
 * starts at 0; `started` dynamically tracks per-line started state without
 * aliasing `complete`/`pause` past index 10.
 */
function pushTypingRow(st, rows, k, line, row) {
  if (st.pageBase + k === st.curLine && st.revealed < st.lineW) { // @0x1e51c6-@0x1e51cc, @0x1e52a8-@0x1e52ae
    // [ts+0x51] hold is 0 for every shipped string (TagVarInit @0x23a884): no branch modelled (txt-typing-tag-lanes)
    if (st.mode === 1) st.budget = st.pixel !== 0 ? st.pixel : ROP6_TYPING_MODE1_FALLBACK; // @0x1e5358-@0x1e5360
    else if (st.mode === 2) st.budget = ROP6_TYPING_MODE_BUDGET[2]; // @0x1e5352
    else if (st.mode === 0) st.budget = ROP6_TYPING_MODE_BUDGET[0]; // @0x1e52e0
    if (!st.pause) st.revealed += st.budget; // @0x1e52c4-@0x1e52ce
    rows.push(Object.freeze({ line, row, reveal: st.revealed })); // box.w = [0x1c] @0x1e52da
  } else rows.push(Object.freeze({ line, row, reveal: null })); // box.w = [0x28] @0x1e51d2
}

function createRoP6TypingState() {
  return {
    width: 0,
    linesPerPage: 0,
    widths: [],
    total: 0,
    pageBase: 0,
    curLine: 0,
    lineW: 0,
    revealed: 0,
    pixel: 0,
    budget: 0,
    complete: false,
    pause: false,
    mode: ROP6_TYPING_DEFAULT_MODE,
    started: new Set(),
  };
}

function drawRoP6TypingString(st, drawOpts, pol) { // EFont::DrawTypingString @0x1e5114
  const { pause = false } = drawOpts;
  st.pause = pause === true; // [0x3b] written by DrawText @0x1b1b08 before the call
  // The page block and its GetYByAlign run BEFORE the budget test, so both paths are anchored by it:
  // sl = GetYByAlign(y, min(lpp, total - pageBase) * pitch, align) @0x1e5124-@0x1e5144.
  const blockLines = Math.min(st.linesPerPage, st.total - st.pageBase); // @0x1e5124-@0x1e513c
  if (st.budget === 0) { // @0x1e5148-@0x1e514e -> @0x1e5364
    const rows = [];
    for (let i = 0; i < st.total; i += 1) rows.push(Object.freeze({ line: i, row: i, reveal: null }));
    const fixAlign = applyRoP6Patch(pol, 'ROP6-B13', 'text-print.fullBudgetNoDoubleAlign', { blockLines, total: st.total });
    return Object.freeze({ path: 'full', pageBase: 0, preLines: fixAlign ? null : blockLines, blockLines: st.total, rows: Object.freeze(rows), ret: 0 });
  }
  const rows = [];
  const out = (ret) => Object.freeze({ path: 'typing', pageBase: st.pageBase, preLines: null, blockLines, rows: Object.freeze(rows), ret });
  let line = st.pageBase; // SkipLine x pageBase @0x1e515a-@0x1e516a
  let row = 0;
  if (!st.started.has(st.pageBase)) { // @0x1e516c-@0x1e5174 (@0x1e525c path)
    if (line >= 0 && line < st.total) st.lineW = st.widths[line]; // SetTypingValue @0x1e50e8 (cbz @0x1e50fa)
    st.revealed = 0; // @0x1e5268
    st.started.add(st.pageBase); // @0x1e526e
  }
  if (st.complete) { // @0x1e5182-@0x1e518a -> @0x1e527c
    st.complete = false; // @0x1e5284
    st.curLine = st.pageBase + st.linesPerPage; // @0x1e5288-@0x1e528a
  }
  for (let k = 0; k < st.linesPerPage; k += 1) { // @0x1e5190-@0x1e523a
    if (!st.started.has(st.curLine)) { st.revealed = 0; st.started.add(st.curLine); } // @0x1e5196-@0x1e51a4
    if (line >= st.total) return out(1); // NULL line object @0x1e51aa -> @0x1e5342
    pushTypingRow(st, rows, k, line, row);
    if (st.pageBase + k < st.curLine) { line += 1; row += 1; continue; } // @0x1e5200-@0x1e5230
    if (st.lineW <= 0) {
      const next = advanceTypingEmptyLine(st, line, row, pol);
      line = next.line;
      row = next.row;
      continue;
    }
    if (st.revealed < st.lineW) return out(0); // @0x1e5294-@0x1e5298
    st.curLine += 1; line += 1; row += 1; // @0x1e530e-@0x1e5324 (SkipLine returns 1 for a live line)
    if (line < st.total) st.lineW = st.widths[line]; // SetTypingValue @0x1e533a
  }
  return out(0); // @0x1e523c-@0x1e5258
}

function snapshotRoP6TypingState(st) {
  return Object.freeze({
    width: st.width,
    linesPerPage: st.linesPerPage,
    total: st.total,
    pageBase: st.pageBase,
    curLine: st.curLine,
    lineW: st.lineW,
    revealed: st.revealed,
    pixel: st.pixel,
    budget: st.budget,
    complete: st.complete,
    pause: st.pause,
    mode: st.mode,
    started: [...st.started].sort((a, b) => a - b),
  });
}

export function createRoP6TypingFont(opts = null) {
  const defaultPolicy = resolveOptionalRoP6Policy(opts);
  const st = createRoP6TypingState();

  function policyFor(callOpts) {
    return resolveOptionalRoP6Policy(callOpts) ?? defaultPolicy;
  }

  function setTypingPixel(v) { // SetTypingPixel @0x1e4ab4
    const u = v >>> 0;
    st.budget = u; // str r1,[r0,#0x24] @0x1e4ab4
    if (u !== 0) st.pixel = u; // cbnz r1; str r1,[r0,#0x20] @0x1e4ab6/@0x1e4aba
  }

  function setTyping({ widths, linesPerPage = ROP6_TYPING_TALK_LINES, pixel = ROP6_TYPING_TALK_PIXEL, width = 0 } = {}) { // SetTyping @0x1e4ac0
    st.width = width | 0; // [0x28] @0x1e4ac4
    st.linesPerPage = (linesPerPage << 24) >> 24; // strb [9] @0x1e4ac8 (s8)
    st.widths = Array.from(widths || [], (w) => w | 0); // GetLineCount per line @0x1e4ad2
    st.total = st.widths.length; // [0xc] @0x1e4ae2
    st.pageBase = 0; // [0x10] @0x1e4ad6
    st.curLine = 0; // [0x14] @0x1e4adc
    setTypingPixel(pixel & 0xff); // ldrb [sp,#0x10] @0x1e4ad8 -> bl @0x1e4ae4
    st.started.clear(); // [0x30..0x39] @0x1e4ae8-@0x1e4af8
    st.complete = false; // [0x3a] @0x1e4afa
    st.mode = ROP6_TYPING_DEFAULT_MODE; // new text -> new tag string -> TagVarInit @0x23a88a
    // lineW [0x18] / revealed [0x1c] stay stale until the first draw (device; §1.1).
  }

  function setTagMode(m) { st.mode = m | 0; } // the unshipped 0x0c 's' lane (mode pins only)

  function draw(drawOpts = {}) {
    return drawRoP6TypingString(st, drawOpts, policyFor(drawOpts));
  }

  function isTypingEnd() { // @0x1e54bc
    if (st.curLine >= st.total) return true; // bge @0x1e54c2
    if (st.curLine >= st.pageBase + st.linesPerPage) return true; // bge @0x1e54ce
    return !(st.revealed < st.lineW); // ite lt @0x1e54d6
  }

  function isNextPageExist() { return st.total > st.pageBase + st.linesPerPage ? 1 : 0; } // @0x1e54fc

  function nextPageTyping(b, callOpts = null) { // @0x1e5510
    if (!isTypingEnd()) { if (b) { st.complete = true; return 1; } return 0; } // @0x1e551c-@0x1e5526
    if (!isNextPageExist()) return 0; // @0x1e5532-@0x1e553a
    st.pageBase += st.linesPerPage; // @0x1e553c-@0x1e5546
    const nextW = st.pageBase < st.total ? st.widths[st.pageBase] : 0;
    const pol = policyFor(callOpts);
    if ((st.started.has(st.pageBase) || st.lineW !== nextW)
      && applyRoP6Patch(pol, 'ROP6-B13', 'text-print.clearStaleLineWOnPageAdvance', { pageBase: st.pageBase, staleLineW: st.lineW, nextW })) {
      st.started.delete(st.pageBase);
      st.lineW = nextW;
      st.revealed = 0;
    }
    return 1;
  }

  function setInputTypingSkip(b, callOpts = null) { // @0x1e54e8
    st.complete = !!b; // strb [0x3a] @0x1e54ea
    st.curLine = st.total; // [0x14] @0x1e54f4
    const nativeBase = (st.total - 1) & ~1;
    const lpp = st.linesPerPage > 0 ? st.linesPerPage : 1;
    const patchedBase = st.total > 0 ? Math.floor((st.total - 1) / lpp) * lpp : 0;
    const pol = policyFor(callOpts);
    if (patchedBase !== nativeBase && applyRoP6Patch(pol, 'ROP6-B13', 'text-print.skipPageBaseAlign', { total: st.total, lpp, nativeBase, patchedBase })) {
      st.pageBase = patchedBase;
    } else {
      st.pageBase = nativeBase; // [0x10] @0x1e54ee-@0x1e54f6 (page alignment hard-coded 2)
    }
  }

  function snapshot() {
    return snapshotRoP6TypingState(st);
  }

  return {
    setTyping,
    setTypingPixel,
    setTagMode,
    draw,
    isTypingEnd,
    isNextPageExist,
    nextPageTyping,
    setInputTypingSkip,
    snapshot,
  };
}

/**
 * PrintTalk::KeyProcPrint @0x1b1c28. `print` is the vm `ev.print` record
 * `{skip, active, inputType, autoCount}`; `font` = the typing singleton.
 * Gate @0x1b1c38-@0x1b1c4a: `(active && inputType == 1) || (inputType == 0 &&
 * autoCount <= 0)`. NextPageTyping(1) @0x1b1c58: held -> return 0 (@0x1b1c6e);
 * ack -> [PrintTalk+0x11] = 1, return 1 (@0x1b1c5e-@0x1b1c62).
 * @returns {{stopVoice:boolean, gated:boolean, held:boolean, ack:boolean}}
 */
export function roP6KeyProcPrint(print, font) {
  const p = print || {};
  const stopVoice = p.skip === true; // @0x1b1c34-@0x1b1c36 -> StopVoice @0x1b1c68
  const active = p.active === true; // [PrintTalk+0x10] @0x1b1c38
  const type = (p.inputType === undefined ? ROP6_PRINT_INPUT_TYPE_INIT : p.inputType) & 0xff; // [PrintTalk+0x13] @0x1b1c3a
  const count = ((p.autoCount || 0) << 16) >> 16; // s16 [PrintTalk+0x16] @0x1b1c44
  const asks = (active && type === 1) || (type === 0 && count <= 0); // @0x1b1c3c-@0x1b1c4a
  if (!asks) return Object.freeze({ stopVoice, gated: true, held: false, ack: false });
  const held = font.nextPageTyping(true) !== 0; // @0x1b1c50-@0x1b1c5c
  return Object.freeze({ stopVoice, gated: false, held, ack: !held }); // ack = [+0x11] = 1 @0x1b1c5e-@0x1b1c60
}
