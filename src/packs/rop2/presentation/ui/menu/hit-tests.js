// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { ROP2_LEAF_GEOMETRY as L, ROP2_MENU_GEOMETRY as G } from '../../render/menu.js';
/**
 * @typedef {any} RoP2MenuHost
 * @typedef {any} RoP2MenuState
 * @typedef {any} RoP2MenuOwner
 * @typedef {Record<string, any>} RoP2MenuIntent
 * @typedef {Record<string, any>} RoP2MenuActionPlan
 * @typedef {any} RoP2MenuCtx
 * @typedef {any} RoP2MenuOpts
 * @typedef {{ x?: number, x0?: number, y: number, w: number, h: number }} RoP2MenuZone
 * @typedef {{ x0: number, y0: number, pitchX: number, pitchY: number, cellW: number, cellH: number }} RoP2MenuTouchZone
 */

/* Inclusive native zone test (MainFrame_isPointInZone 0x5ba4c semantics:
 *  x0 <= x <= x0+w and y0 <= y <= y0+h). */
/**
 * @param {RoP2MenuZone} zone
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inZone(zone, x, y) {
  const x0 = zone.x ?? zone.x0 ?? 0;
  return x >= x0 && x <= x0 + zone.w && y >= zone.y && y <= zone.y + zone.h;
}

/**
 * @param {RoP2MenuZone} zone
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function zoneHit(zone, x, y) {
  return inZone(zone, x, y);
}

/* MenuFrame_ProcessTouchTable 0x618d8: outer isPointInZone over the whole
 *  table, then per-row/col isPointInLine with the elem[0xe]/[0x10] cell
 *  extents (inclusive both edges). Returns the visible cell index or -1. */
/**
 * @param {RoP2MenuTouchZone} zone
 * @param {number} x
 * @param {number} y
 * @param {number} cols
 * @param {number} rows
 * @returns {number}
 */
export function processTouchCell(zone, x, y, cols, rows) {
  const { x0, y0, pitchX, pitchY, cellW, cellH } = zone;
  if (x < x0 || x > x0 + cols * pitchX) return -1;
  if (y < y0 || y > y0 + rows * pitchY) return -1;
  const col = Math.floor((x - x0) / pitchX);
  const row = Math.floor((y - y0) / pitchY);
  if (col >= cols || row >= rows) return -1;
  if (x - (x0 + col * pitchX) > cellW) return -1;
  if (y - (y0 + row * pitchY) > cellH) return -1;
  return row * cols + col;
}

/* Top pill tab row (selectUpSel 0x4716c): zone i = (41+27i, 0, 23, 24). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function topTabAt(x, y) {
  const z = G.zones.topTabs;
  if (y < z.y || y > z.y + z.h) return -1;
  for (let i = 0; i < z.count; i += 1) {
    if (x >= z.x0 + z.step * i && x <= z.x0 + z.step * i + z.w) return i;
  }
  return -1;
}

/* Main-page strip tab row (GameMenu_checkTouchPoint 0x47208/0x4723c): the
 *  counter r5 = 0..5 runs straight into MenuFrame_SelectTouchMenuList(elem,
 *  r5) at 0x472e8 — the `sub r3,r5,#1` at 0x472b4 is ONLY the select-popup
 *  filter (popup up: r5 in {1,2} pass via `cmp r3,#1; bls`), never an index
 *  shift. Zone i therefore selects LEAF i (icon i, drawn at 43+27i): all six
 *  icons are alive (root keys L/R @0x47784 move elem[0] ±1 mod 6 over 0..5
 *  and the mark frames icon elem[0]) — the old "zone 0 dead / one leaf left
 *  of the finger" reading was the shifted counter (sweep-menu-leaves S8).
 *  Installing is TWO-STEP: unequal tap = cursor move only, equal tap = key
 *  -5 (MenuFrame_SelectTouchMenuList 0x61bfc equal branch injects OK). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function stripTabAt(x, y) {
  const z = G.zones.stripTabs;
  if (y < z.y || y > z.y + z.h) return -1;
  for (let i = 0; i < z.count; i += 1) {
    if (x >= z.x0 + z.step * i && x <= z.x0 + z.step * i + z.w) return i;
  }
  return -1;
}

/* Subtitle row (GameMenu_selectSubTitle 0x45d88: zone (0,106,240,16)). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inSubtitle(x, y) {
  return zoneHit(G.zones.subtitle, x, y);
}

/* Cancel band (KeywordMenu_checkTouchPoint 0x5a5a0: (0,391,240,9)). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inCancel(x, y) {
  return zoneHit(G.zones.cancel, x, y);
}

/* Page arrows (drawLeftRight 0x460d8 anchors). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inArrowLeft(x, y) {
  return zoneHit({ x: G.zones.arrows.left.x, y: G.zones.arrows.left.y, w: G.zones.arrows.left.w, h: G.zones.arrows.left.h }, x, y);
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inArrowRight(x, y) {
  return zoneHit({ x: G.zones.arrows.right.x, y: G.zones.arrows.right.y, w: G.zones.arrows.right.w, h: G.zones.arrows.right.h }, x, y);
}

/* Item grid slot — ProcessTouchTable(53,129, pitch 24/24, cell 21x21) with
 *  the cited inclusive gaps; returns the GLOBAL slot 0..11 (no paging,
 *  ItemMenu_init 0x58850) or -1. */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function slotAt(x, y) {
  const g = G.grid;
  const idx = processTouchCell({ x0: g.x0, y0: g.y0, pitchX: g.step, pitchY: g.step, cellW: g.cell, cellH: g.cell }, x, y, g.cols, g.rows);
  return idx < 0 ? -1 : idx;
}

/* ItemPop action popup (drawItemPopup @0x574c0 + ItemPop_checkTouchPoint
 *  0x57b34..0x57b6c): the four verbs are HORIZONTAL COLUMNS — the loop of 4
 *  tests (elem.x + 29i, elem.y + 3, 0x1a, 0x10) = (63+29i, 260, 26, 16)
 *  inclusive. The old stacked-reading painted/hit-tested the verbs DOWN the
 *  box with rowH 29 as a row pitch (sweep-menu-leaves S4 — the geometry
 *  table already moved to columns; this is the owner's hit-table). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function popupRowAt(x, y) {
  const p = G.popup;
  if (y < p.y + 3 || y > p.y + 3 + p.boxH) return -1;
  for (let i = 0; i < 4; i += 1) {
    const x0 = p.x + p.colW * i; // 63 + 29i
    if (x >= x0 && x <= x0 + p.boxW) return i;
  }
  return -1;
}

/* Keyword category icons (KeywordMenu_checkTouchPoint 0x5a6dc..0x5a774): the
 *  4 zones are HORIZONTAL — (84+20i, 129, curType===i ? 16 : 14, 15),
 *  inclusive (the old port treated them as stacked rows — wrong). Order
 *  matters: tabs are hit before the grid (0x5a6dc precedes 0x5a7dc..0x5a80c). */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} [curCat]
 * @returns {number}
 */
export function keywordCatAt(x, y, curCat = 0) {
  const c = G.keyword.cats;
  for (let i = 0; i < c.count; i += 1) {
    const w = i === curCat ? c.wSelected : c.wNormal;
    const x0 = c.x + c.step * i;
    if (x >= x0 && x <= x0 + w && y >= c.y0 && y <= c.y0 + c.h) return i;
  }
  return -1;
}

/* Keyword grid cell (ProcessTouchTable 0x5a7dc: x0=26, y0=167, pitch 24/23,
 *  cell 21x21, 8 cols) returning the on-page index 0..onPage-1 or -1. */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} onPage
 * @returns {number}
 */
export function keywordCellAt(x, y, onPage) {
  const g = G.keyword.cells;
  const cols = L.keyword.cols;
  const rows = L.keyword.rows;
  const idx = processTouchCell({ x0: g.x0, y0: g.y0, pitchX: g.pitchX, pitchY: g.pitchY, cellW: g.cellW, cellH: g.cellH }, x, y, cols, rows);
  if (idx < 0 || idx >= onPage) return -1;
  return idx;
}

/* Keyword page scrollbar hit (MenuFrame_touchScrollBar @0x61820 & KeywordMenu_checkTouchPoint @0x5a580).
 *  Inclusive zones: x-4..x+6, upper arrow y-9..y+11, lower arrow y+len-11..y+len+9.
 *  Returns 'up'/'down' or -1. Track is inert. */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number | string}
 */
export function keywordScrollAt(x, y) {
  const sb = G.keyword.scrollbar;
  if (x < sb.x - 4 || x > sb.x + 6) return -1;
  if (y >= sb.y - 9 && y <= sb.y + 11) return 'up';
  if (y >= sb.y + sb.len - 11 && y <= sb.y + sb.len + 9) return 'down';
  return -1;
}

/* Character rows (CharMenu_checkTouchPoint 0x2f664: rows at y0 + 19i, the
 *  current row uses the wide pill (x=43, w=154), others the normal one
 *  (x=50, w=141), h=15, inclusive). Returns row index 0..rows-1. */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} rows
 * @param {number} [selectedRow]
 * @returns {number}
 */
export function charRowAt(x, y, rows, selectedRow = -1) {
  const c = G.charRows;
  for (let i = 0; i < rows; i += 1) {
    const y0 = c.y0 + c.step * i;
    if (y < y0 || y > y0 + c.h) continue;
    const sel = i === selectedRow;
    const x0 = sel ? c.xSelected : c.xNormal;
    const w = sel ? c.wSelected : c.wNormal;
    if (x >= x0 && x <= x0 + w) return i;
  }
  return -1;
}

/* Profile-icon grid (CharInfoMenu_drawIcon 0x2eca4 grid 0x2f1f4): cell at
 *  (21,248), pitch 24/23, cell 21x21, 5 cols x 2 rows = 10 per page. */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} onPage
 * @returns {number}
 */
export function profileCellAt(x, y, onPage) {
  const g = L.profile.grid;
  const idx = processTouchCell({ x0: g.x0, y0: g.y0, pitchX: g.pitchX, pitchY: g.pitchY, cellW: g.cell, cellH: g.cell }, x, y, g.cols, g.rowsPerPage);
  if (idx < 0 || idx >= onPage) return -1;
  return idx;
}

/* Sys rows (SysMenu_checkTouchPoint @0x49a74): the cursor row uses the wide
 *  pill (x = 120-77 = 43, w 154: moveq #0x4d @0x49b4c / moveq #0x9a @0x49b60),
 *  every other row the normal one (x = 120-70 = 50, w 140: movne #0x46
 *  @0x49b50 / movne #0x8c @0x49b64), h 16 on the y0+20r ladder (y0 170 =
 *  200-0x1e @0x49c28), inclusive edges, scan 0..count-1. `cursor` is the live
 *  sel (SysMenu_OnMsgOpen opens on row 0). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} count
 * @param {number} [cursor]
 * @returns {number}
 */
export function optRowAt(x, y, count, cursor = 0) {
  const c = G.optRows;
  for (let i = 0; i < count; i += 1) {
    const y0 = c.y0 + c.step * i;
    if (y < y0 || y > y0 + c.h) continue;
    const sel = i === cursor;
    const x0 = sel ? 120 - 0x4d : 120 - 0x46; // 43 / 50
    const w = sel ? 0x9a : 0x8c; // 154 / 140
    if (x >= x0 && x <= x0 + w) return i;
  }
  return -1;
}

/* Keyword detail arrows (KeywordDscMenu 0x590a8 left child 21 at (25,155);
 *  0x591e0 right child 22 at (180,155)), each 8x13 (CMENU 21/22). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number | string}
 */
export function dscArrowAt(x, y) {
  const left = { x: 25, y: 155, w: 8, h: 13 };
  const right = { x: 180, y: 155, w: 8, h: 13 };
  if (inZone(left, x, y)) return 'left';
  if (inZone(right, x, y)) return 'right';
  return -1;
}
