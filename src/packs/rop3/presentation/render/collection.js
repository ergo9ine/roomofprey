// @ts-check
/* GAME-PACK 3 (RoP3) collection hub — CollMain @0x8e05c + the
 *  EndingMenu 3x7x30 gallery @0x8c754 + EndDscMenu @0x8c338.
 *
 *  FORKED from the ending-gallery half of src/render/rop2/secondary.js as
 *  STRUCTURE ONLY: RoP3's hit rects come from the decoded `td/T_D_MM` pages
 *  (CollMain page 9 — the seven zones decoded below; EndingMenu page 0xd —
 *  26 zones; EndDscMenu page 0xe — 5 zones), never from RoP2's hardcoded
 *  constants. All three pages resolve against T_D_MM because the collection
 *  is only reachable out-of-game (`_bInGame == 0` ⇔ active resource is
 *  td/T_D_MM — `_unk-touch-pages.md` §0), so the act base is 15000 for the
 *  whole hub (no +4 — that offset belongs to T_D_GM leaf pages only).
 *
 *  MenuFrame math (EndingMenu_Init @0x8c714): setMenu(_endMenu, 3 rows,
 *  7 cols, total 0x1e=30) + setPage(0x15=21) -> TWO pages (21 + 9). Cells
 *  read GameData_getSwitchEnd(i) (the unlock bit) and ItemData_getEndTitle(i)
 *  (d/DI_05 col3 skip0). Ending section 0..4 labels t/T_MAINM 0x14..0x18
 *  (배드엔딩/노멀엔딩/트루엔딩/특전엔딩/히든엔딩), and the ending -> mission
 *  cascade lives in catalogs3.setSwitchEndOn (section 0->m4, 1->m5, 2->m14
 *  +clearCnt) — the hub reflects it, it does not re-implement it.
 */

import { ACT_BASE } from '../../domain/data/touch-layout.js';

export const ROP3_LCD = Object.freeze({ W: 240, H: 400, CX: 120, CY: 200 });

/** The hub is out-of-game only: bank + act base are constants here. */
export const ROP3_COLLECTION_BANK = 'td/T_D_MM';
export const ROP3_COLLECTION_ACT_BASE = ACT_BASE; // 15000 (T_D_MM leaf acts)

/* ================================ CollMain ================================ */

/* CollMain_OnMsgOpen @0x8e05c -> stuSetPage(9). Decoded T_D_MM page 9:
 *  close 15000 x3 (button + top/bottom bands) + FOUR rows 15001..15004 at
 *  abs (73,201)-(168,224) / (73,225)-(168,248) / (75,249)-(166,272) /
 *  (75,274)-(166,297). Sub-view titles are t/T_MAINM 0xd..0x11 — FIVE
 *  labels for FOUR rows: 캐릭터 프로필 / 키워드 파일 / 엔딩 리스트 /
 *  도전 과제 are the rows (proven CollMain_select callees) and 달성도
 *  (0x11) is the achievement header, not a row. */
export const ROP3_COLLMAIN = Object.freeze({
  page: 9,
  closeAct: 15000,
  row0Act: 15001,
  rows: 4,
  titles: Object.freeze({ bank: 5, firstId: 0xd }), // t/T_MAINM 0xd..0x10
  achievementHeader: Object.freeze({ bank: 5, id: 0x11 }), // 달성도 — drawn, not a row
  percent: Object.freeze({ cite: 'CollMain_drawPercent @0x8ccc0' }),
});

/* Row -> sub-view. PROVEN byte-for-byte (collchildren-faithful test 1):
 *  CollMain_select @0x8cc68 (`cmp r0,#3 @0x8cc6c`, `addls pc,pc,r0,lsl#2
 *  @0x8cc70`, table base 0x8cc78 = PC+8): 0x8cc78 -> CharMenu_OnMsgOpen
 *  (bl @0x8ccb8), 0x8cc7c -> KeywordMenu_OnMsgOpen (@0x8ccac), 0x8cc80 ->
 *  EndingMenu_OnMsgOpen (@0x8cca0), 0x8cc84 -> MissionMenu_OnMsgOpen
 *  (@0x8cc8c, backward branch). Row order == t/T_MAINM label order 0xd..0x10. */
export const ROP3_COLLMAIN_ROUTES = Object.freeze([
  Object.freeze({ row: 0, leaf: 'CharMenu', titleId: 0xd, native: 'CollMain_select -> CharMenu_OnMsgOpen(1) @0x8ccb8 (T_D_MM 0x10/0x11)' }),
  Object.freeze({ row: 1, leaf: 'KeywordMenu', titleId: 0xe, native: '-> KeywordMenu_OnMsgOpen(1) @0x8ccac (T_D_MM 0xa)' }),
  Object.freeze({ row: 2, leaf: 'EndingMenu', titleId: 0xf, native: '-> EndingMenu_OnMsgOpen(1) @0x8cca0 (T_D_MM 0xd)' }),
  Object.freeze({ row: 3, leaf: 'MissionMenu', titleId: 0x10, native: '-> MissionMenu_OnMsgOpen(1) @0x8cc8c (T_D_MM 0xf)' }),
]);

export function collMainTapOutcome(/** @type {any} */ act, /** @type {any} */ { cursor = 0 } = {}) {
  if (act === 15000) return Object.freeze({ kind: 'key', key: -16, to: 'StartMenu_OnMsgOpen' });
  if (act >= 15001 && act <= 15004) {
    const row = act - 15001;
    if (row !== cursor) return Object.freeze({ kind: 'move-cursor', to: row });
    return Object.freeze({ kind: 'key', key: -5, route: ROP3_COLLMAIN_ROUTES[row] ?? null });
  }
  return Object.freeze({ kind: 'none' });
}

/* ============================== EndingMenu =============================== */

/* EndingMenu_Init @0x8c714: 3 rows x 7 cols, 30 endings, 21 per page.
 *  Grid origin: (CX-0x61, CY-0x12) @0x8cec0/0x8ce7c, pitch (27, 30) @0x8cedc/0x8cfa8,
 *  row-break sentinel CX+0x41 @0x8cebc.
 *  Locked: 4x4 #565149 dot at (+6,+8) @0x8c8f0..0x8c930.
 *  Unlocked: gbm art child 0xb / 0xd-on-cursor from _cGMImage @0x8c8d0/4.
 *  Footer: panel (CX-0x70, CY+0x56, 225, 39) #dfdfdf blend 3 @0x8d05c..0x8d068;
 *  title at (CX-0x68, CY+0x5b) @0x8d080/4/0x8d0b0; locked -> Text(5,0x12) @0x8d16c.
 *  Percent: CollMain_drawPercent(CX-0x6b, CY-0x32, _iEndingCnt, 30) @0x8ce38..0x8ce68.
 *  Scrollbar: (CX+0x69, CY-0xc, 81) @0x8cfe0..0x8d004 iff pageCount > 1.
 */
export const ROP3_ENDING_MENU = Object.freeze({
  page: 0xd,
  rows: 3, cols: 7, total: 30, perPage: 21, pages: 2,
  closeAct: 15000, arrowUpAct: 15001, arrowDownAct: 15002, cell0Act: 15003,
  sectionLabels: Object.freeze({ bank: 5, firstId: 0x14 }), // t/T_MAINM 0x14..0x18
  grid: Object.freeze({
    xSub: 0x61, // x0 = CX-0x61 @0x8cec0
    ySub: 0x12, // y0 = CY-0x12 @0x8ce7c
    xPitch: 27, // @0x8cedc
    yPitch: 30, // @0x8cfa8
    rowSentinelAdd: 0x41, // sentinel CX+0x41 @0x8cebc
  }),
  dot: Object.freeze({
    dx: 6, dy: 8, w: 4, h: 4, rgb: '#565149', alpha: 100, // @0x8c8f0..0x8c930, 0x565149 @0x8cb38
  }),
  art: Object.freeze({
    record: '_cGMImage', // GOT+0x274 = 0xbcc14
    childNorm: 0xb, // moveq r1,#0xb @0x8c8d4
    childSel: 0xd, // movne r1,#0xd @0x8c8d0
    anchor: 9,
  }),
  plate: Object.freeze({
    record: '_cMMImage', // 0xbe320
    child: 2,
    xSub: 0x6e, // CX-0x6e @0x8d1e8
    ySub: 0x50, // CY-0x50 @0x8d1f0
    anchor: 9,
  }),
  subtitle: Object.freeze({
    bank: 5, id: 0xa, // Text(5,0xa) @0x8d1f8
    xSub: 0x11, // CX-0x11 @0x8d208
    ySub: 0x44, // CY-0x44 @0x6eb98 (MainMenu_drawSubTitle)
  }),
  percent: Object.freeze({
    xSub: 0x6b, // CX-0x6b @0x8ce38
    ySub: 0x32, // CY-0x32 @0x8ce40
    denom: 30, // mov r2,#0x1e @0x8ce60
    cite: 'CollMain_drawPercent(CX-0x6b, CY-0x32, _iEndingCnt, 30) @0x8ccc0',
  }),
  scrollbar: Object.freeze({
    xAdd: 0x69, // CX+0x69 @0x8cfe0
    ySub: 0xc, // CY-0xc @0x8cfe4
    len: 81, // 0x51 @0x8cff8
  }),
  panel: Object.freeze({
    xSub: 0x70, // CX-0x70 @0x8d05c
    yAdd: 0x56, // CY+0x56 @0x8d060
    w: 225, // 0xe1 @0x8d038
    h: 39, // 0x27 @0x8d034
    rgb: '#dfdfdf', // 0xdfdfdf @0x8d18c
    level: 3, // blend 3 @0x8d068
  }),
  footer: Object.freeze({
    titleXSub: 0x68, // CX-0x68 @0x8d080
    titleYAdd: 0x5b, // CY+0x5b @0x8d084
    lockedTitle: Object.freeze({ bank: 5, id: 0x12 }), // Text(5,0x12) @0x8d168/0x8d16c
    summaryXAdd: 0x68, // CX+0x68 @0x8d13c
    summaryYAdd: 0x6d, // CY+0x6d @0x8d138
  }),
});

function requireInt(/** @type {any} */ v, /** @type {any} */ what, /** @type {any} */ min = -Infinity, /** @type {any} */ max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop3 collection: ${what} = ${v}`);
  return v;
}

/* Grid origin: x0 = CX-0x61 (@0x8cec0); y0 = CY-0x12 (@0x8ce7c). Live CX/CY. */
export function endingGridOrigin(/** @type {any} */ CX, /** @type {any} */ CY) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  const g = ROP3_ENDING_MENU.grid;
  return Object.freeze({ x0: CX - g.xSub, y0: CY - g.ySub });
}

/** Cell draw position for a page-relative cellIdx 0..20:
 *  (x0 + col*27 + jx[cellIdx], y0 + row*30 + jy[cellIdx]). */
export function endingCellXY(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ cellIdx = 0, /** @type {any} */ { jx = null, jy = null } = {}) {
  requireInt(cellIdx, 'cellIdx', 0, ROP3_ENDING_MENU.perPage - 1);
  const { x0, y0 } = endingGridOrigin(CX, CY);
  const g = ROP3_ENDING_MENU.grid;
  const col = cellIdx % ROP3_ENDING_MENU.cols;
  const row = Math.floor(cellIdx / ROP3_ENDING_MENU.cols);
  const jxv = Array.isArray(jx) ? requireInt(jx[cellIdx] ?? 0, 'jx[cellIdx]') : 0;
  const jyv = Array.isArray(jy) ? requireInt(jy[cellIdx] ?? 0, 'jy[cellIdx]') : 0;
  return Object.freeze({ x: x0 + col * g.xPitch + jxv, y: y0 + row * g.yPitch + jyv, col, row });
}

/** Percent origin: (CX-0x6b, CY-0x32) DEVICE-DERIVED. */
export function endingPercentXY(/** @type {any} */ CX, /** @type {any} */ CY) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  return Object.freeze({ x: CX - ROP3_ENDING_MENU.percent.xSub, y: CY - ROP3_ENDING_MENU.percent.ySub });
}

/** Bottom panel rect: (CX-0x70, CY+0x56, 225, 39). */
export function endingPanelRect(/** @type {any} */ CX, /** @type {any} */ CY) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  const p = ROP3_ENDING_MENU.panel;
  return Object.freeze({ x: CX - p.xSub, y: CY + p.yAdd, w: p.w, h: p.h });
}

/** Scrollbar: (CX+0x69, CY-0xc, 81) iff pages > 1. */
export function endingScrollbar(/** @type {any} */ CX, /** @type {any} */ CY, /** @type {any} */ total = 30) {
  requireInt(CX, 'CX');
  requireInt(CY, 'CY');
  requireInt(total, 'total', 0);
  const pages = total <= 0 ? 1 : Math.floor((total - 1) / ROP3_ENDING_MENU.perPage) + 1;
  if (pages <= 1) return null;
  const s = ROP3_ENDING_MENU.scrollbar;
  return Object.freeze({ x: CX + s.xAdd, y: CY - s.ySub, len: s.len, pages });
}

/** Touch hit-test over the native draw grid (CX-0x61, CY-0x12), pitch (27,30).
 *  Returns 15003..15023 if inside a cell, else -1. */
export function endingHitAct(/** @type {any} */ lx, /** @type {any} */ ly, /** @type {any} */ CX, /** @type {any} */ CY) {
  if (!Number.isInteger(lx) || !Number.isInteger(ly)) return -1;
  const actualCX = CX !== undefined ? CX : ROP3_LCD.CX;
  const actualCY = CY !== undefined ? CY : ROP3_LCD.CY;
  const g = ROP3_ENDING_MENU.grid;
  const x0 = actualCX - g.xSub;
  const y0 = actualCY - g.ySub;
  for (let cellIdx = 0; cellIdx < ROP3_ENDING_MENU.perPage; cellIdx += 1) {
    const col = cellIdx % ROP3_ENDING_MENU.cols;
    const row = Math.floor(cellIdx / ROP3_ENDING_MENU.cols);
    const cx = x0 + col * g.xPitch;
    const cy = y0 + row * g.yPitch;
    if (lx >= cx && lx < cx + g.xPitch && ly >= cy && ly < cy + g.yPitch) {
      return ROP3_ENDING_MENU.cell0Act + cellIdx;
    }
  }
  return -1;
}

/** Ending-window cells for the cursor's page (row-major walk over the
 *  7x3 grid; page 2 carries only the first 9 ids). */
export function endingWindow(/** @type {any} */ cursor) {
  const per = ROP3_ENDING_MENU.perPage;
  const page = Math.floor(cursor / per) + 1;
  const start = (page - 1) * per;
  /** @type {any[]} */ const cells = [];
  for (let j = 0; j < ROP3_ENDING_MENU.rows; j += 1) {
    for (let i = 0; i < ROP3_ENDING_MENU.cols; i += 1) {
      const idx = start + j * ROP3_ENDING_MENU.cols + i;
      if (idx >= ROP3_ENDING_MENU.total) break;
      cells.push(Object.freeze({ idx, cellIdx: idx - start, col: i, row: j }));
    }
  }
  return Object.freeze({ page, pages: ROP3_ENDING_MENU.pages, start, cells: Object.freeze(cells) });
}

export function endingTapOutcome(/** @type {any} */ act, /** @type {any} */ { cursor } = {}) {
  if (act === 15000) return Object.freeze({ kind: 'key', key: -16, to: 'CollMain_OnMsgOpen' });
  if (act === 15001) return Object.freeze({ kind: 'key', key: -1 });
  if (act === 15002) return Object.freeze({ kind: 'key', key: -2 });
  const per = ROP3_ENDING_MENU.perPage;
  if (act >= 15003 && act <= 15023) {
    const cellIdx = act - 15003;
    const pageStart = cursor < per ? 0 : per;
    const newIdx = cellIdx + pageStart;
    if (newIdx >= ROP3_ENDING_MENU.total) return Object.freeze({ kind: 'ignore' });
    if (newIdx !== cursor) return Object.freeze({ kind: 'move-cursor', to: newIdx });
    return Object.freeze({ kind: 'key', key: -5, to: 'EndDscMenu_OnMsgOpen @0x8e1d8' });
  }
  return Object.freeze({ kind: 'none' });
}

/* Native ending gallery draw plan.
 *  - Per unlocked cell: gbm art child 0xb / 0xd from _cGMImage @0x8c8d0/4.
 *  - Per locked cell: 4x4 #565149 dot at (+6,+8) @0x8c8f0..0x8c930.
 *  - Draw grid: (CX-0x61, CY-0x12) pitch (27,30) @0x8ce7c..0x8cfa8.
 *  - Chrome: plate _cMMImage child 2 @0x8d1e8, subtitle Text(5,0xa) @0x8d1f8,
 *    percent @0x8ce68, scrollbar @0x8d004, footer panel @0x8d05c.
 *  - Footer title for cursor cell: unlocked -> getEndTitle @0x8d024; locked -> Text(5,0x12) @0x8d16c.
 */
/* Plate + subtitle + percent header ops of describeEndingGalleryDraw. */
function endingHeaderOps(/** @type {any} */ actualCX, /** @type {any} */ actualCY, /** @type {any} */ texts) {
  /** @type {any[]} */ const ops = [];
  // Plate: _cMMImage child 2 at (CX-0x6e, CY-0x50) @0x8d1e8/0x8d1f0
  ops.push(Object.freeze({
    kind: 'gbm',
    record: ROP3_ENDING_MENU.plate.record,
    child: ROP3_ENDING_MENU.plate.child,
    x: actualCX - ROP3_ENDING_MENU.plate.xSub,
    y: actualCY - ROP3_ENDING_MENU.plate.ySub,
    anchor: ROP3_ENDING_MENU.plate.anchor,
    cite: '_cMMImage child 2 at (CX-0x6e, CY-0x50) @0x8d1e8/0x8d1f0',
  }));
  // Subtitle: Text(5,0xa) @0x8d1f8 at (CX-0x11 @0x8d208, CY-0x44 @0x6eb98)
  ops.push(Object.freeze({
    kind: 'text',
    x: actualCX - ROP3_ENDING_MENU.subtitle.xSub,
    y: actualCY - ROP3_ENDING_MENU.subtitle.ySub,
    text: typeof texts === 'function' ? texts(ROP3_ENDING_MENU.subtitle.bank, ROP3_ENDING_MENU.subtitle.id) : ROP3_ENDING_MENU.subtitle,
    cite: 'Text(5,0xa) @0x8d1f8 at (CX-0x11, CY-0x44 @0x6eb98)',
  }));
  // Percent: CollMain_drawPercent(CX-0x6b, CY-0x32, _iEndingCnt, 30) @0x8ce38..0x8ce68
  const pct = endingPercentXY(actualCX, actualCY);
  ops.push(Object.freeze({
    kind: 'percent',
    x: pct.x,
    y: pct.y,
    denom: ROP3_ENDING_MENU.percent.denom,
    value: 'openEnding',
    cite: ROP3_ENDING_MENU.percent.cite,
  }));
  return ops;
}

/* One gallery cell's ops (unlocked art or locked dot, plus the cursor). */
function endingCellOps(/** @type {any} */ { cell, cursor, getEndSwitch, actualCX, actualCY, jx, jy }) {
  /** @type {any[]} */ const ops = [];
  const sw = getEndSwitch(cell.idx);
  const pos = endingCellXY(actualCX, actualCY, cell.cellIdx, { jx, jy });
  const isCursor = cell.idx === cursor;
  if (sw) {
    // Unlocked: gbm art child 0xb / 0xd-on-cursor
    const child = isCursor ? ROP3_ENDING_MENU.art.childSel : ROP3_ENDING_MENU.art.childNorm;
    ops.push(Object.freeze({
      kind: 'gbm',
      record: ROP3_ENDING_MENU.art.record,
      child,
      x: pos.x,
      y: pos.y,
      anchor: ROP3_ENDING_MENU.art.anchor,
      idx: cell.idx,
      unlocked: true,
      cite: 'Gbm_getGbm(_cGMImage, child 0xb/0xd) @0x8c8d0/4',
    }));
  } else {
    // Locked: 4x4 #565149 dot at (x+6, y+8)
    const d = ROP3_ENDING_MENU.dot;
    ops.push(Object.freeze({
      kind: 'dot',
      idx: cell.idx,
      x: pos.x + d.dx,
      y: pos.y + d.dy,
      w: d.w,
      h: d.h,
      rgb: d.rgb,
      alpha: d.alpha,
      unlocked: false,
      cite: 'DM_FillRoundRectRGB 4x4 dot @0x8c900',
    }));
  }
  if (isCursor) {
    ops.push(Object.freeze({
      kind: 'cursor',
      idx: cell.idx,
      x: pos.x,
      y: pos.y,
      cite: 'drawCMEff (_SprCMEff @0xbe370)',
    }));
  }
  return ops;
}

/* Footer title (+ optional summary) ops of describeEndingGalleryDraw. */
function endingFooterOps(/** @type {any} */ { actualCX, actualCY, cursor, getEndSwitch, getEndTitle, getEndSection, getEndSummary, texts }) {
  /** @type {any[]} */ const ops = [];
  // Footer text (selected cell only — @0x8d178 locked arm rejoins @0x8d030 so summary renders for BOTH):
  const selUnlocked = !!getEndSwitch(cursor);
  if (selUnlocked) {
    const titleText = typeof getEndTitle === 'function' ? getEndTitle(cursor) : '';
    ops.push(Object.freeze({
      kind: 'title',
      x: actualCX - ROP3_ENDING_MENU.footer.titleXSub,
      y: actualCY + ROP3_ENDING_MENU.footer.titleYAdd,
      text: titleText,
      cite: 'ItemData_getEndTitle @0x6a618 drawn CharInfoMenu_drawTitle @0x8d0b0',
    }));
  } else {
    ops.push(Object.freeze({
      kind: 'title',
      x: actualCX - ROP3_ENDING_MENU.footer.titleXSub,
      y: actualCY + ROP3_ENDING_MENU.footer.titleYAdd,
      text: typeof texts === 'function' ? texts(ROP3_ENDING_MENU.footer.lockedTitle.bank, ROP3_ENDING_MENU.footer.lockedTitle.id) : ROP3_ENDING_MENU.footer.lockedTitle,
      locked: true,
      cite: 'Text(5,0x12) @0x8d168/0x8d16c',
    }));
  }
  if (typeof getEndSection === 'function' && typeof getEndSummary === 'function') {
    const sec = getEndSection(cursor);
    const summary = getEndSummary(cursor);
    ops.push(Object.freeze({
      kind: 'summary',
      x: actualCX + ROP3_ENDING_MENU.footer.summaryXAdd,
      y: actualCY + ROP3_ENDING_MENU.footer.summaryYAdd,
      section: sec,
      text: summary,
      cite: 'Text(5,0x14+sec)+ItemData_getEndSummary @0x8d100..13c',
    }));
  }
  return ops;
}

export function describeEndingGalleryDraw(/** @type {any} */ {
  CX = ROP3_LCD.CX, CY = ROP3_LCD.CY, cursor = 0,
  getEndSwitch, getEndTitle, getEndSummary = null, getEndSection = null,
  texts = null, jx = null, jy = null, decodedMM: _decodedMM = null,
} = {}) {
  const actualCX = CX !== undefined ? requireInt(CX, 'CX') : ROP3_LCD.CX;
  const actualCY = CY !== undefined ? requireInt(CY, 'CY') : ROP3_LCD.CY;
  if (typeof getEndSwitch !== 'function') {
    throw new RangeError('rop3 collection: getEndSwitch(idx)->0..1 required (the cell icon follows the switch bank, nothing else)');
  }
  const win = endingWindow(cursor);
  /** @type {any[]} */ const ops = [];

  ops.push(...endingHeaderOps(actualCX, actualCY, texts));

  // Cells in window
  for (const cell of win.cells) {
    ops.push(...endingCellOps({ cell, cursor, getEndSwitch, actualCX, actualCY, jx, jy }));
  }

  // Scrollbar: iff pageCount > 1
  const bar = endingScrollbar(actualCX, actualCY, ROP3_ENDING_MENU.total);
  if (bar) {
    ops.push(Object.freeze({
      kind: 'scrollbar',
      ...bar,
      cur: win.page,
      cite: 'MenuFrame_drawScrollBar @0x8d004',
    }));
  }

  // Footer panel: (CX-0x70, CY+0x56, 225, 39) #dfdfdf blend 3 @0x8d05c..0x8d068
  const panel = endingPanelRect(actualCX, actualCY);
  ops.push(Object.freeze({
    kind: 'fillBlend',
    ...panel,
    rgb: ROP3_ENDING_MENU.panel.rgb,
    level: ROP3_ENDING_MENU.panel.level,
    cite: 'DM_FillRectBlendingRGB @0x8d05c',
  }));

  ops.push(...endingFooterOps({ actualCX, actualCY, cursor, getEndSwitch, getEndTitle, getEndSection, getEndSummary, texts }));

  return Object.freeze({ window: win, ops: Object.freeze(ops) });
}

/** Origin-marker execution over an ending plan:
 *  counts N art children + (cells - N) dots at the pinned origins.
 *  A blank sink scores 0. */
export function paintEndingPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 ending paint: fillRect-shaped sink required');
  }
  const audit = { art: 0, dots: 0 };
  if (!plan || !Array.isArray(plan.ops)) return Object.freeze(audit);
  for (const d of plan.ops) {
    if (d.kind === 'dot') {
      sink.fillRect(d.x, d.y, d.w, d.h);
      audit.dots += 1;
    } else if (d.kind === 'gbm' && (d.child === 0xb || d.child === 0xd)) {
      sink.fillRect(d.x, d.y, 1, 1);
      audit.art += 1;
    } else if (d.kind === 'art') {
      sink.fillRect(d.x, d.y, 1, 1);
      audit.art += 1;
    }
  }
  return Object.freeze(audit);
}

/* EndDscMenu detail paint — BUILT from tests/fixtures/rop3-detail-paints-words
 *  (EndDscMenu_drawText @0x8bd08; body through the shared MenuFrame
 *  drawPageText helper in src/render/rop3/details.js — 4 lines/page,
 *  spacing 2, scrollbar (CX+0x64, CY+0x1a, len 47)). details.js is the
 *  single engine owner; this module re-exports so the collection keeps one path. */
export { describeEndDscDraw, paintEndDscPlan as paintEndDscDetailPlan, ROP3_ENDDSC_DETAIL } from './details.js';

/* ============================== EndDscMenu =============================== */

/* EndDscMenu @0x8c338 -> stuSetPage(0xe). Decoded T_D_MM page 0xe: close
 *  15000 x3 + two buttons 15001 (62,151)-(109,186) / 15002 (142,151)-(186,186).
 *  Native touch EndDscMenu_checkTouchPoint @0x8bbec:
 *  - act 15001 -> key -3 @0x8bc4c (left-pages detail text)
 *  - act 15002 -> key -4 @0x8bc40 (right-pages detail text)
 *  - act 15000 -> key -16 @0x8bc34 (back to EndingMenu_OnMsgOpen @0x8c754)
 */
export const ROP3_ENDDSC = Object.freeze({
  page: 0xe,
  closeAct: 15000,
  buttonActs: Object.freeze([15001, 15002]),
  strings: Object.freeze({ titleSkip: 0, summarySkip: 1, dscSkip: 2, hintSkip: 3 }), // d/DI_05 col3
  backTo: 'EndingMenu_OnMsgOpen(0) @0x8c754',
});

export function endDscTapOutcome(/** @type {any} */ act, /** @type {any} */ { buttonRoutes = {} } = {}) {
  if (act === 15000) return Object.freeze({ kind: 'key', key: -16, to: ROP3_ENDDSC.backTo });
  const route = buttonRoutes[act] ?? null;
  if (act === 15001) return Object.freeze({ kind: 'key', key: -3, route, cite: 'EndDscMenu_checkTouchPoint @0x8bc4c (left-page detail text)' });
  if (act === 15002) return Object.freeze({ kind: 'key', key: -4, route, cite: 'EndDscMenu_checkTouchPoint @0x8bc40 (right-page detail text)' });
  return Object.freeze({ kind: 'none' });
}

/** Award side-effects of an ending unlock are NOT re-implemented here:
 *  `catalogs3.setSwitchEndOn` owns the section->mission cascade (0->m4,
 *  1->m5, 2->m14+clearCnt) and the gallery only RENDERS the resulting bits. */
export { setSwitchEndOn, getEndSwitch, getOpenEndCnt } from '../../domain/data/catalogs.js';

