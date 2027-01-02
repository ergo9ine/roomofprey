// @ts-check
/* RoP3 (game pack 3) KEYWORD LIST geometry + paint plan (pure; list surface).
 *
 *  Shape mirrors src/render/rop3/select.js (the pack-3 sibling): one frozen
 *  table, geometry builders over LIVE inputs, one two-tap outcome, one paint
 *  plan over the pinned rects, one fail-closed painter refusal.
 *
 *  Spec: tests/rop3-keyword-list-model.test.js (16 green) + prose
 *  .analysis/rop3/keyword-list-model.md + fixture
 *  tests/fixtures/rop3-keyword-list-model/table.json (210 catalog rows).
 *  No image is ever opened: instruction words, addresses, counts only.
 *
 *  Native sources (KeywordMenu @0x6bb3c..0x6c94c, all cites are file offsets
 *  in guest3.arm32):
 *  - Table: _enAbledKeywordIdx @0xb2d84, 420 B = 210x u16 LE keyword id,
 *    indexed table[globalIdx], byte offset globalIdx*2 (`add r8,r8,r6,asr#15`
 *    @0x6bfc4; `add r8,r8,#2` per cell @0x6c024). @0xb2d4c is the 53-byte
 *    2-bit SWITCH bank, NOT an id table.
 *  - Gate: byte = id>>2, shift = (3-(id&3))*2, 2-bit MSB-first
 *    (GameData_getSwitch @0x4c5e8). READER (effect-vs-state decided here):
 *    KeywordMenu_drawBg @0x6be3c `ldrsh r0,[r8]` (id) @0x6c054 ->
 *    `bl getSwitchKeyword @0x4cd48` @0x6c058, value passed as drawIcon arg0.
 *    KeywordMenu_drawIcon @0x6bb3c: `cmp r7,#0; bne 0x6bca0` — the 0 arm
 *    (@0x6bbd4) fills the unearned 4x4 #565149 dot; else art;
 *    `cmp r7,#2; bne 0x6bc1c` (@0x6bd64) adds the state-2 overlay.
 *    In-game the LIST is pre-filtered (init @0x6c564); out-of-game every
 *    cell is drawn (dots for switch==0).
 *  - List membership: KeywordMenu_init @0x6c564 — out-of-game stores the
 *    ENABLED count to _iKeyOpenCnt @0xbe230 then getCountAllKeywordType
 *    (table := ALL ids) + setMenu(_keyWordMenu, rows 3, cols 7,
 *    total=allCount&0xff) + setPage(21); in-game getCountEnableKeywordType
 *    only (table := enabled-only ids). Enumerator order
 *    (getCountEnableKeywordType @0x4f634): three accumulating passes
 *    getKeywordType(n, cat, 1/2/3) — tiers 1,2,3, ids ASCENDING in-tier
 *    (getKeywordType @0x4f57c scans 0..209; getCountAllKeywordType @0x4f4ec
 *    bound `cmp #0xd20000`, i.e. id < 210). Do NOT port pack-1 descending
 *    or pack-2's gates/layout — pack 3 is its own decode.
 *  - Detail-open side effect: KeywordDscMenu_selectKeyword @0x6ad4c marks
 *    state-2 notes READ on open (`cmp sw,#2; beq -> setSwitchKeywordRead(id)`
 *    = setSwitch(...,3) @0x6ae68).
 *
 *  LIVE-AT-PAINT discipline: CX/CY are DEVICE-DERIVED (`_lcdG @0xbc1d4`:
 *  CX=[+0x48], CY=[+0x4a]) and read LIVE everywhere — every function below
 *  takes CX/CY as EXPLICIT parameters, nothing is baked. (13,150) was the
 *  lesson: it is (CX-0x6b, CY-0x32), never a constant.
 *
 *  REFUSED (would be guessing — callers supply, module never invents):
 *  - (HISTORY) the KeywordDscMenu detail paint used to fail closed by name —
 *    SUPERSEDED: the words are decoded (tests/fixtures/rop3-detail-paints-words)
 *    and the detail is built in src/render/rop3/details.js (re-exported below).
 *  - Earned-art pixels: the gbm child art the earned arm draws is unlocated
 *    as pixels — art cells are COUNTED and ORIGINED (the paint proof), never
 *    rendered as guessed sprites. paintKeywordPlan draws origin markers only.
 *  - drawIcon callee arg order past the raw call map @0x6bbd4..0x6bbf8 is
 *    carry-verbatim (follows the pack-2 sw0-dot precedent).
 */

/** THE frozen keyword-list table — single source of truth for every consumer. */
export const ROP3_KEYWORD = Object.freeze({
  total: 210, // bound `cmp #0xd20000` @0x4f4ec (id < 210)
  cols: 7, // setMenu(_keyWordMenu, rows 3, cols 7, total) @0x6c5b8..0x6c5c8
  rows: 3,
  perPage: 21, // setPage(21) @0x6c5cc..0x6c5d8; menu[6] = perPage
  grid: Object.freeze({
    xSub: 0x5f, // x0 = CX-0x5f @0x6bfd0
    xPitch: 0x1b, // +27 @0x6c02c
    rowSentinelAdd: 0x43, // row-break sentinel x == CX+0x43 @0x6c008
    yAdd: 1, // y0 = (CY+1) + (0 in-game | -12 out-of-game) @0x6bf64..0x6bf83
    yOutShift: -12, // [sp,#0x44] = 0xFFF4 out-of-game
    yPitch: 0x1e, // +30 @0x6c0e8
  }),
  panel: Object.freeze({
    // FillRectBlendingRGB(x=CX-0x70, y=(CY+0x69)+(-12|0), w=0xe1, h=0x27,
    // #dfdfdf, lvl 3) @0x6bed0..0x6bee4
    xSub: 0x70, yAdd: 0x69, w: 0xe1, h: 0x27, rgb: '#dfdfdf', level: 3,
  }),
  tabs: Object.freeze({
    // drawTab @0x6b380: x = CX+{0x1a,0x3a,0x54} (IMMEDIATE array on stack),
    // y = (CY-0x20)+(-12 out | 0 in)
    xAdds: Object.freeze([0x1a, 0x3a, 0x54]),
    ySub: 0x20, yOutShift: -12,
  }),
  scrollbar: Object.freeze({
    // drawScrollBar(menu, y=(CY+7)+(-12|0), x=CX+0x69, len 0x4f) @0x6c12c..0x6c148
    // iff menu[7] (pageCount) > 1 @0x6c10c
    xAdd: 0x69, yAdd: 7, yOutShift: -12, len: 0x4f,
  }),
  percent: Object.freeze({
    // drawPercent(CX-0x6b, CY-0x32, _iKeyCnt, 210) @0x6c8d8..0x6c8dc
    // DEVICE-DERIVED — never (13,150).
    xSub: 0x6b, ySub: 0x32, denom: 210,
  }),
  dot: Object.freeze({
    // FillRoundRectRGB(canvas, x+6, y+8, 4, 4, #565149, alpha 100)
    // raw call map @0x6bbd4..0x6bbf8
    dx: 6, dy: 8, w: 4, h: 4, rgb: '#565149',
  }),
  overlay: Object.freeze({
    // sw==2 overlay child 0xf/0x10 at (x-3, y+10) @0x6bdf8..0x6be00
    dx: -3, dy: 10,
  }),
  footer: Object.freeze({
    // drawBg arg != 0: sw>=2 -> subject text line; sw==1/0 -> Text(1,0x15);
    // empty list -> Text(1,0x17) centred @0x6c224
    emptyText: Object.freeze({ bank: 1, id: 0x17 }),
    placeholderText: Object.freeze({ bank: 1, id: 0x15 }),
  }),
  twoTap: Object.freeze({
    rule: 'tap on a non-cursor cell moves the cursor ONLY; a tap on the cursor cell fires key -5 (confirm)',
    move: 'move',
    confirm: 'confirm',
  }),
});

function requireInt(/** @type {any} */ v, /** @type {any} */ what, /** @type {any} */ min = -Infinity, /** @type {any} */ max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop3 keyword: ${what} = ${v}`);
  return v;
}

/* Grid origin: x0 = CX-0x5f (@0x6bfd0); y0 = (CY+1)+(0 in | -12 out)
 *  (@0x6bf64..0x6bf83). CX/CY are DEVICE-DERIVED: pass them live. */
export function keywordGridOrigin(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ { inGame = false } = {}) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  const g = ROP3_KEYWORD.grid;
  return Object.freeze({
    x0: CX - g.xSub,
    y0: CY + g.yAdd + (inGame ? 0 : g.yOutShift),
  });
}

/* Cell draw position for a page-relative cellIdx 0..20:
 *  (x0 + col*27 + jx[cellIdx], y0 + row*30 + jy[cellIdx]).
 *  jx/jy are the static s8 tables _iRandomNoteX @0xa802c /
 *  _iRandomNoteY @0xa8044 (values 0..3, fixture-pinned); absent => 0. */
export function keywordCellXY(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ { inGame = false, cellIdx = 0, jx = null, jy = null } = {}) {
  requireInt(cellIdx, 'cellIdx', 0, ROP3_KEYWORD.perPage - 1);
  const { x0, y0 } = keywordGridOrigin(CX, CY, { inGame });
  const g = ROP3_KEYWORD.grid;
  const col = cellIdx % ROP3_KEYWORD.cols;
  const row = Math.floor(cellIdx / ROP3_KEYWORD.cols);
  const jxv = Array.isArray(jx) ? requireInt(jx[cellIdx] ?? 0, 'jx[cellIdx]') : 0;
  const jyv = Array.isArray(jy) ? requireInt(jy[cellIdx] ?? 0, 'jy[cellIdx]') : 0;
  return Object.freeze({ x: x0 + col * g.xPitch + jxv, y: y0 + row * g.yPitch + jyv, col, row });
}

/** Header tab x positions: CX+{0x1a,0x3a,0x54}; y = (CY-0x20)+(-12 out|0 in). */
export function keywordTabPositions(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ { inGame = false } = {}) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  const t = ROP3_KEYWORD.tabs;
  const y = CY - t.ySub + (inGame ? 0 : t.yOutShift);
  return Object.freeze(t.xAdds.map((/** @type {any} */ add) => Object.freeze({ x: CX + add, y })));
}

/** Bottom panel rect: (CX-0x70, (CY+0x69)+(-12|0), 225, 39). */
export function keywordPanelRect(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ { inGame = false } = {}) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  const p = ROP3_KEYWORD.panel;
  return Object.freeze({
    x: CX - p.xSub, y: CY + p.yAdd + (inGame ? 0 : -12), w: p.w, h: p.h,
  });
}

/** Percent origin: (CX-0x6b, CY-0x32) DEVICE-DERIVED — never (13,150). */
export function keywordPercentXY(/** @type {any} */ CX, /** @type {any} */ CY) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  return Object.freeze({ x: CX - ROP3_KEYWORD.percent.xSub, y: CY - ROP3_KEYWORD.percent.ySub });
}

/* Scrollbar: {x: CX+0x69, y: (CY+7)+(-12|0), len: 79} iff pages > 1,
 *  else null (menu[7] > 1 @0x6c10c). */
export function keywordScrollbar(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ { inGame = false, total = 0 } = {}) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  requireInt(total, 'total', 0);
  const pages = total <= 0 ? 1 : Math.floor((total - 1) / ROP3_KEYWORD.perPage) + 1;
  if (pages <= 1) return null;
  const s = ROP3_KEYWORD.scrollbar;
  return Object.freeze({ x: CX + s.xAdd, y: CY + s.yAdd + (inGame ? 0 : s.yOutShift), len: s.len, pages });
}

/* -------------------------------------------------------------- window */

/* Page window over the built id list: page is 1-based
 *  (getCurPage = curSel/21+1 @0x77614), start = (page-1)*21 (@0x779fc).
 *  Cells walk 7x3 row-major and BREAK at the total (partial tail). */
export function keywordWindow(/** @type {any} */ ids, /** @type {any} */ cursor) {
  const list = Array.isArray(ids) ? ids : [];
  const per = ROP3_KEYWORD.perPage;
  const cur = list.length === 0 ? 0 : Math.max(0, Math.min(list.length - 1, cursor | 0));
  const page = list.length === 0 ? 1 : Math.floor(cur / per) + 1;
  const pages = list.length === 0 ? 1 : Math.floor((list.length - 1) / per) + 1;
  const start = (page - 1) * per;
  /** @type {any[]} */ const cells = [];
  for (let j = 0; j < ROP3_KEYWORD.rows; j += 1) {
    for (let i = 0; i < ROP3_KEYWORD.cols; i += 1) {
      const global = start + j * ROP3_KEYWORD.cols + i;
      if (global >= list.length) break; // per-cell bounds check `globalIdx < total` @0x6c04c
      cells.push(Object.freeze({ global, cellIdx: global - start, col: i, row: j, id: list[global] }));
    }
  }
  return Object.freeze({ page, pages, start, cursor: cur, cells: Object.freeze(cells) });
}

/* ---------------------------------------------------------- draw plan */

/** Ordered paint plan over the PINNED geometry. Per cell the READER decides:
 *  getSwitch(id) == 0 -> unearned dot arm; != 0 -> art arm; == 2 -> extra
 *  overlay arm. getSwitch is the pack-3 switch access (2-bit MSB-first bank);
 *  a missing reader FAILS CLOSED (effect follows the switch bank, nothing
 *  else). Footer: empty list -> Text(1,0x17); selected sw>=2 -> subject text;
 *  else Text(1,0x15). */
export function describeKeywordDraw(/** @type {any} */ {
  CX, CY, inGame = false, ids = [], cursor = 0,
  getSwitch, subjectOf = null, jx = null, jy = null,
} = {}) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  if (typeof getSwitch !== 'function') {
    throw new RangeError('rop3 keyword plan: getSwitch(id)->0..3 required (the cell icon follows the switch bank, nothing else)');
  }
  const win = keywordWindow(ids, cursor);
  /** @type {any[]} */ const ops = [];
  const panel = keywordPanelRect(CX, CY, { inGame });
  ops.push(Object.freeze({ kind: 'fillBlend', ...panel, level: ROP3_KEYWORD.panel.level, rgb: ROP3_KEYWORD.panel.rgb }));
  const pct = keywordPercentXY(CX, CY);
  ops.push(Object.freeze({ kind: 'percent', x: pct.x, y: pct.y, value: 'openKeyword', denom: ROP3_KEYWORD.percent.denom, cite: 'CollMain_drawPercent(CX-0x6b, CY-0x32, _iKeyCnt, 210) @0x6c8d8' }));
  for (const t of keywordTabPositions(CX, CY, { inGame })) {
    ops.push(Object.freeze({ kind: 'tab', x: t.x, y: t.y }));
  }
  for (const cell of win.cells) {
    const sw = getSwitch(cell.id);
    if (!Number.isInteger(sw) || sw < 0 || sw > 3) {
      throw new RangeError(`rop3 keyword plan: switch ${cell.id} = ${sw} is not 0..3`);
    }
    const pos = keywordCellXY(CX, CY, { inGame, cellIdx: cell.cellIdx, jx, jy });
    if (sw === 0) {
      const d = ROP3_KEYWORD.dot;
      ops.push(Object.freeze({
        kind: 'dot', global: cell.global, id: cell.id,
        x: pos.x + d.dx, y: pos.y + d.dy, w: d.w, h: d.h, rgb: d.rgb,
      }));
    } else {
      ops.push(Object.freeze({
        kind: 'art', global: cell.global, id: cell.id, state: sw,
        x: pos.x, y: pos.y, cursor: cell.global === win.cursor,
      }));
      if (sw === 2) {
        const o = ROP3_KEYWORD.overlay;
        ops.push(Object.freeze({ kind: 'overlay', global: cell.global, id: cell.id, x: pos.x + o.dx, y: pos.y + o.dy }));
      }
    }
    if (cell.global === win.cursor) {
      ops.push(Object.freeze({ kind: 'cursor', global: cell.global, id: cell.id, x: pos.x, y: pos.y }));
    }
  }
  const bar = keywordScrollbar(CX, CY, { inGame, total: ids.length });
  if (bar) ops.push(Object.freeze({ kind: 'scrollbar', ...bar }));
  if (win.cells.length === 0) {
    ops.push(Object.freeze({ kind: 'text', text: ROP3_KEYWORD.footer.emptyText, cite: 'Text(1,0x17) centred @0x6c224' }));
  } else {
    const selId = ids[win.cursor];
    const selSw = getSwitch(selId);
    if (selSw >= 2 && typeof subjectOf === 'function') {
      ops.push(Object.freeze({ kind: 'subject', global: win.cursor, id: selId, text: subjectOf(selId) }));
    } else {
      ops.push(Object.freeze({ kind: 'text', text: ROP3_KEYWORD.footer.placeholderText, cite: 'Text(1,0x15) @0x6c224' }));
    }
  }
  return Object.freeze({ window: win, ops: Object.freeze(ops) });
}

/** Fail closed on a malformed plan binding — never paints silently. */
export function validateKeywordAssets(/** @type {any} */ plan) {
  /** @type {any[]} */ const missing = [];
  if (!plan || !Array.isArray(plan.ops)) missing.push('not a rop3-keyword plan');
  else {
    for (const d of plan.ops) {
      if (d.kind === 'subject' && (typeof d.text !== 'string' || d.text.length === 0)) {
        missing.push(`empty subject at global ${d.global}`);
      }
    }
  }
  if (missing.length) throw new Error(`rop3 keyword art unavailable: ${missing.join(', ')}`);
  return true;
}

/** Origin-marker execution over a plan: draws one marker rect per cell —
 *  dot cells at (x+6, y+8, 4, 4), art cells at the cell origin — plus one
 *  per overlay, so a harness can COUNT N art + (21-N) dots at the pinned
 *  origins for any live CX/CY. Takes any fillRect-shaped sink (a recording
 *  stub needs no canvas); a blank sink scores 0. Earned ART pixels are NOT
 *  painted (gbm child art unlocated as pixels) — markers only. */
export function paintKeywordPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 keyword paint: fillRect-shaped sink required');
  }
  validateKeywordAssets(plan);
  const audit = { art: 0, dots: 0, overlays: 0 };
  for (const d of plan.ops) {
    if (d.kind === 'dot') {
      sink.fillRect(d.x, d.y, d.w, d.h);
      audit.dots += 1;
    } else if (d.kind === 'art') {
      sink.fillRect(d.x, d.y, 1, 1); // origin marker — art pixels refused
      audit.art += 1;
    } else if (d.kind === 'overlay') {
      sink.fillRect(d.x, d.y, 1, 1);
      audit.overlays += 1;
    }
  }
  return Object.freeze(audit);
}

/* KeywordDscMenu detail paint — BUILT from tests/fixtures/rop3-detail-paints-words
 *  (KeywordDscMenu_drawBg @0x6b128 + drawText @0x6aec0): arrows/icon/cursor,
 *  title panel (CX-0x70, CY-2+OOG), the three reader arms, body through the
 *  shared MenuFrame_drawPageText helper (6 lines/page, spacing 2, scrollbar
 *  (CX+0x69, CY+0x29+OOG, len 79)) and the 225x186 close-up. Single engine
 *  owner: src/render/rop3/details.js — re-exported here, never a second path. */
export { describeKeywordDscDraw, paintKeywordDscPlan as paintKeywordDetailPlan, ROP3_KEYWORD_DSC_DETAIL } from './details.js';
