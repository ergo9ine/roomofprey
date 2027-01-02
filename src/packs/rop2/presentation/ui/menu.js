// @ts-check
/* RoP2 (game pack 2) NATIVE game-menu owner — the modal state machine that
 *  mirrors the guest `GameMenu_*` element (`_gameMenu 0xa1738`, 22-byte
 *  MenuFrame record) and its leaves. Pure logic: hit tests return native
 *  verdicts, the host executes verbs through the existing RoP2 session API
 *  (`selectUseSlot` / `combineSlots` / `disassembleSlot` / `charMenuSelect`).
 *
 * Cited sources (libroomofprey2.arm32, symbols .analysis/rop2/native/guest-symbols2.json):
 *  - MenuFrame record (setSelMenu 0x61350: [0]sel [1]total [2]rows [3]cols
 *    [4]perPage [5]pageCount; setMenuXY 0x613a0: [0xa]x [0xc]y; touch cell
 *    size [0xe]/[0x10] via setTouchZone 0x61808 — item (21,21,24,24) from
 *    ItemMenu_OnMsgOpen 0x58b84, keyword (21,21) from KeywordMenu_OnMsgOpen
 *    0x5aea4; paging via getCurPage 0x6152c / getStartIdxPage 0x6176c /
 *    getLinePerPage 0x6155c / shiftRow 0x615d0 / shiftCurSel3 0x6126c).
 *  - Open: GameFrame_KeyProc 0x44ee0..0x4504c (key -17 → GameMenu_OnMsgOpen
 *    0x49ff4); touch right band (GameFrame_checkTouchPoint 0x42e5c zone
 *    [200..240]x[384..400] — ROP2_HUD_IDLE_ZONES) is routed by the host.
 *  - Tabs: GameMenu_selectUpSel 0x47110 zones (41+27i,0,23,24) returns i
 *    (0x471d4); GameMenu_checkTouchPoint 0x47208 strip zones (39+27i,188,
 *    23,24) call MenuFrame_SelectTouchMenuList(elem, r5) at 0x472e8 with the
 *    RAW counter (the `sub r3,r5,#1` at 0x472b4 is the select-popup filter
 *    only): zone i = leaf i, cursor-move first, install on the equal re-tap
 *    (0x61bfc equal branch injects key -5 → GameMenu_select(elem[0])).
 *    GameMenu_select 0x47438 dispatch (PC+8 = 0x4744c): -1→SetElementFunc
 *    root 0x45ce4 (the overview — NOT a tab), 0→ItemMenu_OnMsgOpen 0x58b4c,
 *    1→CharMenu_init+OnMsgOpen 0x2fe8c/0x2fabc, 2→KeywordMenu_OnMsgOpen
 *    0x5ae68, 3→MiniMap_OnMsgOpen 0x46fd0, 4→OptMenu_OnMsgOpen(1,0) 0x46d60,
 *    5→SysMenu_OnMsgOpen 0x46204. Open: GameMenu_OnMsgOpen 0x49ff4 writes
 *    elem[1]=6 (mov r3,#6 @0x4a03c, strb @0x4a040) in EVERY path; arg -1
 *    (both native callers: mvn r0,#0 @0x3d45c EventMgr, @0x45048 KeyProc)
 *    → elem[0]=0 (@0x4a080) + SetElementFunc root; n>=0 → elem[0]=n +
 *    GameMenu_select(n) straight into the leaf (@0x4a058/0x47438). The
 *    owner mirrors this: state.tab is the elem[0] leaf cursor 0..5,
 *    state.installed the leaf whose element is running (they differ only
 *    between a pill/strip cursor-move and its equal second tap),
 *    state.overview is the installed root element.
 *  - Keys (MenuFrame_isOkKey 0x6132c: OK = -5/'5'; isCancelKey 0x61340:
 *    CANCEL = -16; UP -1/'2', DOWN -2/'8', LEFT -3/'4', RIGHT -4/'6'):
 *    keyLeftRight 0x612f4 (LEFT→shiftCurSel(-1 mod total), RIGHT→(+1));
 *    keyUpDown 0x616e0 (UP→shiftRow(up), DOWN→shiftRow(down)).
 *    GameMenu_KeyPressed 0x49e50 table: '5'/-5 → GameMenu_select(elem[0]),
 *    '1'/'3' change tab, -16 → GameMenu_Close 0x49940.
 *  - Item leaf: ItemMenu_init 0x58850 setMenu(2,6,12) — 12 fixed slots, ONE
 *    page (no paging: drawBg 0x5861c stops at slot 12); keyPressed_SelectItem
 *    0x57c84 table: OK/-5/'5' → popup (state 1), LEFT/RIGHT (0x57dd4) →
 *    keyLeftRight over 12, UP/DOWN (0x57de8) → keyUpDown ±6 wrap, '1'/'3' →
 *    tab change. checkTouchPoint 0x57a64: tab strip GameMenu_selectUpSel,
 *    then ProcessTouchTable(53,129,24,24) with 21x21 cells (0x57c2c..0x57c4c
 *    — NOT (77,153), that was the stale pre-RE comment).
 *  - Actions: ItemPop_select 0x588d0 — 0 use (setUseItem 0x57284 →
 *    GameData_setUseChar 0x400c0 → ItemPop_setUseItemMode 0x5888c →
 *    GameMenu_Close 0x49940), 1 combine (ItemPop_setMergedItem 0x57300),
 *    2 disassemble (ItemPop_processItemDisAsm 0x57e4c), 3 transfer
 *    (CharSelMenu_OnMsgOpen 0x2fef8, blocked while _itemMergeIdx[6]==-2
 *    0x58910..0x58920).
 *  - Keyword leaf: KeywordMenu_KeyPressed 0x5ac30 table + 0x5ae18: UP while
 *    elem[0] <= 7 (first row of the 8-col grid) sets *_keyWordTab = 1 (focus
 *    to the category strip), otherwise keyUpDown; OK opens KeywordDscMenu
 *    (0x5ae64 → KeywordDscMenu_OnMsgOpen 0x59410) when !_bInGame or
 *    _iKeywordAccessStatus[type] == 2; CANCEL → KeywordMenu_KeyClear.
 *    checkTouchPoint 0x5a580 order: cancel band (0,391,240,9) @0x5a5a0,
 *    category zones (84+20i, 129, sel?16:14, 15) @0x5a6dc..0x5a774,
 *    touchScrollBar(222,160,89) @0x5a63c..0x5a668, ProcessTouchTable(26,167,
 *    24,23) @0x5a7dc..0x5a80c (21x21 cells inclusive; the touch window sits
 *    offset inside the drawn rect by design — do not 'fix' it).
 *  - Char list: CharMenu_KeyPressed 0x2fbf0 — OK (0x2fc54, count>0) tails
 *    CharInfoMenu_OnMsgOpen 0x2f53c with curSel; up/down 0x2fc24..0x2fc40 →
 *    keyUpDown; '1'/'3' quick/tab paths; -16 → GameMenu_Close path.
 *    checkTouchPoint 0x2f664 rows (43|50, 150+19i, 154|141, 15) inclusive,
 *    current row uses the wide box (0x2f7ec moveq #0x9a / movne #0x8d).
 *  - Profile sub-page (CharInfoMenu_KeyPressed 0x2fb48): 5-col x 2-row grid
 *    paging at 10 (Init 0x2f4f0..0x2f510); arrows/pages navigate via the
 *    shared element math; cancel returns to the char list.
 *  - Keyword detail sub-page (KeywordDscMenu): KeyPressed 0x5af10 +
 *    DscLeftRight 0x58fc4 (keyLeftRight over the page element then
 *    selectKeyword 0x58ebc re-reads); arrows at (25,155,8,13)/(180,155,8,13)
 *    (drawBg 0x590a8/0x591e0 children 21/22); selectKeyword marks switch 2
 *    → 3 read (0x58fa4 GameData_setSwitchKeywordRead) — the host hook.
 *  - Cancel: band zone (0,391,240,9) @KeywordMenu_checkTouchPoint 0x5a5a0;
 *    QuickMenu_close / GameMenu_Close 0x49940 restores Cursor_setShow(1)
 *    and re-arms the GameFrame element (0x4997c → 0x432f4).
 */

import { applyRoP2Patch, getActiveRoP2PatchPolicy, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import {
  ROP2_MENU_GEOMETRY as G,
  ROP2_LEAF_GEOMETRY as L,
  ROP2_TAB_COUNT,
  createMenuElement,
  menuCurPage,
  menuStartIdx,
  menuEntriesOnPage,
  menuShiftRow,
  menuShiftCurSel,
  dscPages,
  rop2HelpPageLines,
} from '../render/menu.js';
import { keywordSwitchEnabled } from '../../domain/data/catalogs.js';
import { orderInGameKeywordIds } from '../../application/collection.js';
import {
  saveFlowSelect,
  saveFlowTick,
  saveFlowGate,
  quitConfirmTapOutcome,
  quitConfirmToggle,
  helpTabAt,
  helpTabOutcome,
  helpKeyOutcome,
  optMenuTapOutcome,
  optMenuKeyVerdict,
  secondaryCursorShift,
  secondaryCancelZoneAt,
  helpBodyTouchAt,
} from './secondary.js';
import { itemLeafInit, itemLeafKey, itemLeafTouch, itemGet, nativeBag, shiftCurSel3 } from './item-menu.js';
import { createRoP2NetManage, netManageKey, netManageTap, netManageBodyPen, netManageConnectingTimeout, ROP2_NETMANAGE_CONNECT_CELLS } from './net-manage.js';
import { rop2InitTouchPoint } from './key-latch.js';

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

/* `_iKeywordAccessStatus @0xa2c90` new-run bytes (GameData_initSwitch
 *  @0x4094c-0x40964 / initForRestart @0x42228-0x42244: [3] := 2, others 0) —
 *  the in-game gate before any op17 (KeywordMenu_changeListStaus @0x58cec,
 *  called only from EventMgr_onFunctions @0x3ed48) opens a tab. */
export const KW_ACCESS_NEW_RUN = Object.freeze([0, 0, 0, 2]);

export const ROP2_MENU_NOTICES = Object.freeze({
  pickUse: G.tgm.use,
  // The combine ARM band is ItemMenu state 2 (T_GM[9] '조합할 아이템을
  // 선택하세요', render @0x5881c) — the popup label T_GM[2] is not the
  // notice (sweep-menu-leaves S9.2). Failure text = T_GM[7] (state 3
  // @0x58828), applied at the host notice site in app.js.
  pickCombine: 9,
  pickTransfer: G.tgm.transfer,
  combined: G.tgm.combine + 4, disassembled: G.tgm.disassemble + 2,
});

/**
 * @param {any} entry
 * @param {any} session
 * @param {any} epoch
 * @param {any} rev
 * @returns {boolean}
 */
export function menuQueueEntryValid(entry, session, epoch, rev) {
  if (!entry || entry.menuOwned !== true) return true;
  return entry.session === session && entry.epoch === epoch && entry.rev === rev;
}

/*
 * Modal owner. host callbacks: getSnapshot(), getRoster(), getCharRoster?(inGame),
 * getContent(), getKeywordCountByCat?(cat), onOpen/onClose/onChange. Returned API mirrors
 * the RoP1 native menu owner. Leaf element records mirror the 22-byte
 * MenuFrame records (createMenuElement), sel is the GLOBAL entry index.
 */
/** @type {Record<string, number>} */
const OPT_NATIVE_DIR_MAP = Object.freeze({ left: -3, right: -4, up: -1, down: -2 });
/** @type {Record<string, string>} */
const NETMANAGE_DIRECT_KEYS = Object.freeze({ OK: 'OK', CLR: 'CLR', MENU: 'CLR', left: 'left', right: 'right' });
const NETMANAGE_5_STATES = Object.freeze(new Set([4, 5, 6, 7, 20, 23]));
const NETMANAGE_LR_STATES = Object.freeze(new Set([5, 7, 20]));

/**
 * @param {RoP2MenuOwner} m
 * @param {boolean} upDown
 * @param {number} profileTotal
 * @param {RoP2MenuOpts} opts
 * @returns {void}
 */
function applyMenuCharInfoUpDownBug(m, upDown, profileTotal, opts) {
  if (!upDown || !(profileTotal > 0)) return;
  const { state, host, countEnableKeywords, initKwList } = m;
  if (applyRoP2Patch(opts?.policy ?? host.policy, 'ROP2-B16', 'CharInfoMenu_KeyPressed:skip-keyword-init', {
    charId: state.charId, cat: state.cat, inGame: state.inGame === true,
  })) {
    return;
  }
  if (state.inGame !== true) state.keyOpenCnt = countEnableKeywords(state.cat);
  state.kwSel = 0;
  initKwList(state.cat);
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} stepDir
 * @param {any[]} ids
 * @returns {boolean}
 */
function moveMenuEmptyKeywordDsc(m, stepDir, ids) {
  const { state, host } = m;
  if (applyRoP2Patch(host.policy, 'ROP2-B13', 'KeywordDscMenu_DscLeftRight:empty-category-guard', { dir: stepDir })) {
    return false;
  }
  const next = (state.sel + (stepDir === 'left' ? -1 : 1)) & 0xff;
  state.sel = next;
  state.dscIdx = ids[next] ?? null;
  state.dscSel = 0;
  state.lastDscIntent = { type: 'open-keyword-dsc', kwId: state.dscIdx, cat: state.cat };
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} stepDir
 * @returns {number}
 */
function moveMenuEmptyKeywordList(m, stepDir) {
  const { state, host, bump } = m;
  if ((stepDir === 'left' || stepDir === 'right')
    && applyRoP2Patch(host.policy, 'ROP2-B13', 'KeywordMenu_KeyPressed:empty-lr-guard', { dir: stepDir })) {
    return state.sel;
  }
  if (stepDir === 'left' || stepDir === 'right') {
    state.sel = (state.sel + (stepDir === 'left' ? -1 : 1)) & 0xff;
    bump();
    host.onChange?.();
  }
  return state.sel;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {boolean} leftRight
 * @param {boolean} upDown
 * @returns {number}
 */
function moveMenuCharDscSub(m, dir, leftRight, upDown) {
  const { state, host, bump, profileIds, charDscPageCount } = m;
  if (leftRight) {
    const ids = profileIds();
    if (ids.length > 0) {
      state.subSel = shiftCurSel3(state.subSel, ids.length, dir === 'left' ? -3 : -4);
      state.dscIdx = ids[state.subSel];
      state.dscSel = 0;
      state.lastDscIntent = { type: 'open-char-dsc', profileId: state.dscIdx, charId: state.charId };
    }
  } else if (upDown) {
    const last = charDscPageCount() - 1;
    state.dscSel = dir === 'up'
      ? (state.dscSel > 0 ? state.dscSel - 1 : last)
      : (last > state.dscSel ? state.dscSel + 1 : 0);
  }
  bump();
  host.onChange?.();
  return state.dscSel;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {boolean} leftRight
 * @param {boolean} upDown
 * @returns {number}
 */
function moveMenuKeywordDscSub(m, dir, leftRight, upDown) {
  const { state, host, bump, kwIds, keywordTotal, dscPageCount } = m;
  if (state.kwImg !== null && state.kwImg !== undefined) return state.dscSel;
  if (leftRight) {
    const ids = kwIds(state.cat);
    const total = keywordTotal();
    if (total > 0) {
      const next = shiftCurSel3(state.sel, total, dir === 'left' ? -3 : -4);
      const kwId = ids[next];
      if (kwId !== undefined) {
        state.sel = next;
        state.dscIdx = kwId;
        state.dscSel = 0;
        state.lastDscIntent = { type: 'open-keyword-dsc', kwId, cat: state.cat };
      }
    } else if (!moveMenuEmptyKeywordDsc(m, dir, ids)) {
      return state.dscSel;
    }
  } else if (upDown) {
    const last = dscPageCount() - 1;
    state.dscSel = dir === 'up'
      ? (state.dscSel > 0 ? state.dscSel - 1 : last)
      : (last > state.dscSel ? state.dscSel + 1 : 0);
  }
  bump();
  host.onChange?.();
  return state.dscSel;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {boolean} leftRight
 * @returns {number}
 */
function moveMenuKeywordTab(m, dir, leftRight) {
  const { state, host, bump, initKwList, kwEnterList, elemForTab } = m;
  if (state.kwTab) {
    if (leftRight) {
      const n = G.keyword.cats.count;
      state.cat = ((state.cat + (dir === 'left' ? -1 : 1)) % n + n) % n;
      initKwList(state.cat);
      state.sel = 0;
      state.kwSel = 0;
    } else if (dir === 'down') {
      kwEnterList();
    }
    bump();
    host.onChange?.();
    return state.cat;
  }
  const elem = elemForTab();
  elem.sel = (state.sel << 24) >> 24;
  if (dir === 'up' && elem.sel <= L.keyword.cols - 1) {
    state.kwTab = 1;
    bump();
    host.onChange?.();
    return state.sel;
  }
  if (elem.total <= 0) return moveMenuEmptyKeywordList(m, dir);
  elem.sel = Math.min(state.sel, elem.total - 1);
  if (leftRight) menuShiftCurSel(elem, dir);
  else menuShiftRow(elem, dir);
  state.sel = elem.sel;
  state.kwSel = state.sel;
  bump();
  host.onChange?.();
  return state.sel;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {boolean} leftRight
 * @returns {number}
 */
function moveMenuSysTab(m, dir, leftRight) {
  const { state, host, bump, elemForTab } = m;
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; bump(); host.onChange?.(); }
    return state.sel;
  }
  if (state.help) {
    const content = host.getContent?.() ?? null;
    const { maxPage } = rop2HelpPageLines(content, state.help.section, state.help.page);
    const code = OPT_NATIVE_DIR_MAP[dir];
    const next = helpKeyOutcome(code, state.help.section, state.help.page, maxPage);
    if (next.action === 'section') state.help = { section: next.section, page: 0 };
    else if (next.action === 'page') state.help = { section: state.help.section, page: next.page };
    bump();
    host.onChange?.();
    return state.sel;
  }
  if (state.quitV !== null) {
    if (leftRight) {
      state.quitV = quitConfirmToggle(state.quitV);
      bump();
      host.onChange?.();
    }
    return state.sel;
  }
  if (leftRight) return state.sel;
  const elem = elemForTab();
  elem.sel = Math.min(state.sel, elem.total - 1);
  menuShiftRow(elem, dir);
  state.sel = elem.sel;
  bump();
  host.onChange?.();
  return state.sel;
}

/**
 * @param {string} code
 * @param {any} st
 * @returns {string | null}
 */
function mapNetManageKeyCode(code, st) {
  if (code in NETMANAGE_DIRECT_KEYS) return NETMANAGE_DIRECT_KEYS[code];
  if ((code === '4' || code === '6') && NETMANAGE_LR_STATES.has(st)) return code === '4' ? 'left' : 'right';
  if (code === '5' && NETMANAGE_5_STATES.has(st)) return 'OK';
  if (code === '1' && (st === 4 || st === 6)) return 'OK';
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuNetManage(m, code, opts) {
  const mapped = mapNetManageKeyCode(code, m.state.netmanage.netState);
  if (mapped === null) return { verdict: 'consume' };
  const netOpts = { inGame: m.state.inGame !== false, policy: opts?.policy ?? m.host.policy };
  return { verdict: 'netmanage', intent: m.applyNetManageResult(netManageKey(m.state.netmanage, mapped, netOpts)) };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
function keyMenuSaveOrSubLeaf(m, code, opts = null) {
  const { state, host, bump, itemLeafActive, itemKey, kwImgKey } = m;
  if (state.installed === 5 && !state.overview) {
    const gate = saveFlowGate(state.saveStep);
    if (gate.swallow) {
      if (!gate.ack) return { verdict: 'save-busy' };
      state.saveStep = 0;
      bump();
      host.onChange?.();
      return { verdict: 'save-ack', intent: { type: 'save-ack' } };
    }
  }
  if (itemLeafActive() && !state.notice) {
    const r = itemKey(code, opts);
    const cls = code === 'MENU' || code === 'CLR' ? 'clr' : (code === 'OK' ? 'ok' : 'move');
    const verdict = r.intent?.type === 'enter-tab' ? 'tab-key' : cls;
    return r.intent?.type === 'enter-tab'
      ? { verdict, intent: r.intent, tab: r.intent.tab }
      : { verdict, intent: r.intent };
  }
  if (state.sub === 'keyword-dsc' && ((state.kwImg !== null && state.kwImg !== undefined) || code === '0')) {
    return (code === '0' || code === 'MENU' || code === 'CLR')
      ? { verdict: 'kw-img', intent: kwImgKey() }
      : { verdict: 'consume' };
  }
  return null;
}

/**
 * @param {RoP2MenuHost} host
 * @param {RoP2MenuOpts} [opts]
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
function menuPolicy(host, opts) {
  return resolveRoP2PatchPolicy(opts?.policy ?? host?.policy);
}

/**
 * @param {any} itemCtx
 * @param {RoP2MenuHost} host
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function resolveItemCtx(itemCtx, host, opts) {
  return opts?.policy
    ? Object.create(itemCtx, { policy: { value: menuPolicy(host, opts), enumerable: true } })
    : itemCtx;
}

/**
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @returns {boolean}
 */
function allowKeywordShortClose(state, policy) {
  if (!state.quick || state.inGame !== true || state.overview || state.sub || state.installed !== 2) return false;
  if (state.kwTab) return true;
  return applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_KeyPressed:short-menu-9-grid-close', { kwTab: state.kwTab | 0 });
}

/**
 * @param {RoP2MenuState} state
 * @returns {boolean}
 */
function strictLeafTabKeyLive(state) {
  if (!state.open || state.overview || state.sub) return false;
  if (state.notice || state.popupOpen || state.transferMode) return false;
  switch (state.installed) {
    case 0: return true; // ItemMenu_keyPressed_SelectItem @0x57db8
    case 1: return state.inGame === true && !state.quick; // CharMenu @0x2fc78-0x2fc94
    case 2: return state.inGame === true && (!state.kwTab || !state.quick); // grid @0x5ad84 / strip @0x5aaf4
    case 3: return true; // MiniMap_KeyPressed @0x47a90
    case 4: return state.inGame === true; // OptMenu_KeyPressed @0x47988
    case 5: return state.quitV === null && !state.help; // SysMenu_KeyPressed @0x49e28
    default: return false;
  }
}

/**
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @returns {boolean}
 */
function resolveLeafTabKeyLive(state, policy) {
  if (!strictLeafTabKeyLive(state)) return false;
  if (state.quick && applyRoP2Patch(policy, 'ROP2-B20', 'GameMenu:quick-block-tab-keys', { installed: state.installed, kwTab: state.kwTab | 0 })) {
    return false;
  }
  return true;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {boolean} keywordListOwns
 * @param {any} policy
 * @returns {boolean}
 */
function shouldCancelMenuTouch(x, y, keywordListOwns, policy) {
  if (inCancel(x, y)) return true;
  if (secondaryCancelZoneAt(x, y) !== 1) return false;
  if (!keywordListOwns) return true;
  return applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_checkTouchPoint:cancel-corner-zone', { x, y });
}

/**
 * @param {{ state: RoP2MenuState, host: RoP2MenuHost, top: number, selectTab: any, opts: any }} args
 * @returns {Record<string, any>}
 */
function handleTopTabTouch({ state, host, top, selectTab, opts }) {
  if (state.selectPopup && top !== 1 && top !== 2) return { verdict: 'consume' };
  if (top === state.installed) return { verdict: 'consume' };
  const policy = menuPolicy(host, opts);
  const leavingOpt = !state.overview && state.installed === 4;
  const releaseMenuSnd = leavingOpt
    && applyRoP2Patch(policy, 'ROP2-B25', 'OptMenu_checkTouchPoint:release-menu-snd', { from: 4, to: top });
  if (releaseMenuSnd) {
    try { host.releaseMenuSnd?.(); } catch { /* expected: optional hook */ }
  }
  const t = selectTab(top, opts);
  return releaseMenuSnd ? { verdict: 'tab', tab: t, releaseMenuSnd: true } : { verdict: 'tab', tab: t };
}

/**
 * @param {RoP2MenuState} state
 * @param {Record<string, any>} hfPen
 * @param {any} getActivePen
 * @param {any} policy
 * @returns {string}
 */
function resolveNetManageOpenPen(state, hfPen, getActivePen, policy) {
  const livePen = state.livePen ?? getActivePen();
  if (applyRoP2Patch(policy, 'ROP2-B21', 'NetMenu_drawBox:init-font-pen', { prevPen: livePen })) {
    hfPen.color = '#ffffff';
    state.livePen = '#ffffff';
    return '#ffffff';
  }
  return livePen;
}

/**
 * @param {Record<string, any>} hfPen
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @param {string} site
 * @returns {void}
 */
function resetMenuBoundaryPen(hfPen, state, policy, site) {
  if (hfPen.color === '#ffffff' && (state.livePen === null || state.livePen === '#ffffff')) return;
  if (applyRoP2Patch(policy, 'ROP2-B21', site, { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
    state.livePen = null;
  }
}

/**
 * @param {RoP2MenuOwner} m
 * @param {any[]} ids
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function resolveInGameKeywordConfirm(m, ids, opts) {
  const { state, host, hasKwSwitchSource, kwOn } = m;
  if (ids.length === 0) {
    if (!hasKwSwitchSource()) return undefined;
    // ORIGINAL-BUG P2-S10-V01: KeywordMenu_KeyPressed @0x5add0 allows OK when category access==2 even if total==0
    if (applyRoP2Patch(menuPolicy(host, opts), 'ROP2-B13', 'KeywordMenu_KeyPressed:empty-ok-guard', { cat: state.cat })) {
      return undefined;
    }
    return 0;
  }
  if (!Number.isInteger(state.sel) || state.sel < 0 || state.sel >= ids.length) return undefined;
  const kwId = ids[state.sel];
  return kwOn(kwId) ? kwId : undefined;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function confirmCharSubOrLeaf(m) {
  const { state, clearTouchPoint, bump, profileIds, charRoster } = m;
  if (state.sub === 'char-dsc') {
    state.sub = 'char-info';
    clearTouchPoint();
    state.dscIdx = null;
    state.dscSel = 0;
    bump();
    return { type: 'close-sub', sub: 'char-dsc' };
  }
  if (state.sub === 'char-info') {
    const ids = profileIds();
    if (ids.length === 0) return null;
    state.subSel = Math.max(0, Math.min(ids.length - 1, state.subSel | 0));
    state.sub = 'char-dsc';
    clearTouchPoint();
    state.dscIdx = ids[state.subSel];
    state.dscSel = 0;
    bump();
    return { type: 'open-char-dsc', profileId: state.dscIdx, charId: state.charId };
  }
  const roster = charRoster();
  const charId = roster[Math.max(0, Math.min(state.sel, roster.length - 1))];
  if (charId === undefined) return null;
  state.sub = 'char-info';
  clearTouchPoint();
  state.charId = charId;
  state.subSel = 0;
  bump();
  return { type: 'open-char-info', charId };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function confirmKeywordSubOrLeaf(m, opts) {
  const { state, host, bump, exitSub, kwEnterList, kwIds, clearTouchPoint } = m;
  if (state.sub === 'keyword-dsc') {
    if (state.kwImg !== null && state.kwImg !== undefined) return null;
    const from = state.sub;
    exitSub();
    bump();
    return { type: 'close-sub', sub: from };
  }
  if (state.kwTab) {
    if (kwEnterList()) { bump(); host.onChange?.(); return { type: 'kw-focus-grid' }; }
    return null;
  }
  const access = Array.isArray(state.kwAccess) ? state.kwAccess[state.cat] : KW_ACCESS_NEW_RUN[state.cat];
  const accessible = !state.inGame || access === 2;
  if (!accessible) return null;
  const ids = kwIds(state.cat);
  const kwId = state.inGame === true
    ? resolveInGameKeywordConfirm(m, ids, opts)
    : ids[Math.max(0, Math.min(state.sel, ids.length - 1))];
  if (kwId === undefined) return null;
  state.sub = 'keyword-dsc';
  clearTouchPoint();
  state.dscIdx = kwId;
  state.dscSel = 0;
  bump();
  return { type: 'open-keyword-dsc', kwId, cat: state.cat };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function confirmOptOrSysLeaf(m, opts) {
  const { state, host, hfPen, getActivePen, clearTouchPoint, bump } = m;
  if (state.installed === 4) {
    if (state.sel === 7 && !state.overview) {
      // ORIGINAL-BUG P2-S08-28 / P2-S19-R3-03 / P2-S23-R3-02
      const fontColor = resolveNetManageOpenPen(state, hfPen, getActivePen, menuPolicy(host, opts));
      clearTouchPoint();
      state.netmanage = createRoP2NetManage({
        hasRunSave: host.hasRunSave?.() ?? false,
        smsAgreeCount: host.smsAgreeCount?.() ?? 0,
        fontColor,
      });
      bump();
      host.onChange?.();
    }
    return null;
  }
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; clearTouchPoint(); bump(); return { type: 'save-ack' }; }
    return null;
  }
  if (state.help) return null;
  if (state.quitV !== null) {
    const yes = state.quitV === 1;
    state.quitV = null;
    clearTouchPoint();
    bump();
    return { type: 'quit-answer', answer: yes ? 'yes' : 'no' };
  }
  const actions = ['resume', 'save', 'help', 'quit'];
  const row = actions[state.sel] ?? 'resume';
  if (row === 'save') {
    const next = saveFlowSelect(state.saveStep);
    if (!next.ignored) { state.saveStep = next.step; clearTouchPoint(); bump(); }
  } else if (row === 'help') {
    clearTouchPoint();
    state.help = { section: 0, page: 0 };
    bump();
  } else if (row === 'quit') {
    clearTouchPoint();
    state.quitV = 0;
    bump();
  }
  return { type: 'opt-row', row };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function touchPreLeafGate(m, x, y, opts) {
  const { state, host, kwImgIdx, kwImgKey, applyNetManageResult, cancel, confirm, touchSysOverlay } = m;
  const keywordListOwns = !state.overview && state.installed === 2 && state.sub !== 'keyword-dsc'
    && !state.notice && state.saveStep === 0;
  if (state.sub === 'keyword-dsc' && !state.notice) {
    if (state.kwImg !== null && state.kwImg !== undefined) return { verdict: 'kw-img', intent: kwImgKey() };
    if (kwImgIdx() !== -1 && inZone({ x: 0, y: 386, w: 0x1b, h: 0xe }, x, y)) return { verdict: 'kw-img', intent: kwImgKey() };
  }
  if (state.netmanage) {
    return { verdict: 'netmanage', intent: applyNetManageResult(netManageTap(state.netmanage, x, y, { inGame: state.inGame !== false, policy: opts?.policy ?? host.policy })) };
  }
  if (shouldCancelMenuTouch(x, y, keywordListOwns, menuPolicy(host, opts))) {
    return { verdict: 'cancel', intent: cancel(opts) };
  }
  if (state.notice) return { verdict: 'notice', intent: confirm(opts) };
  if (state.installed === 5 && (state.saveStep !== 0 || state.quitV !== null || state.help)) {
    return touchSysOverlay(x, y);
  }
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function touchDscSub(m, x, y, opts) {
  const { state, charDscPageCount, dscTouchPage, move, takeDscIntent, cancel } = m;
  if (state.sub === 'char-dsc') {
    if (charDscPageCount() > 1) {
      if (inZone({ x: 26, y: 225, w: 188, h: 94 }, x, y) || inZone({ x: 212, y: 302, w: 10, h: 20 }, x, y)) { move('down'); return { verdict: 'dsc-page', page: state.dscSel }; }
      if (inZone({ x: 212, y: 215, w: 10, h: 20 }, x, y)) { move('up'); return { verdict: 'dsc-page', page: state.dscSel }; }
    }
    if (inZone({ x: 19, y: 151, w: 20, h: 20 }, x, y)) { move('left'); return { verdict: 'dsc-entry', intent: takeDscIntent() }; }
    if (inZone({ x: 210, y: 151, w: 20, h: 20 }, x, y)) { move('right'); return { verdict: 'dsc-entry', intent: takeDscIntent() }; }
    if (inSubtitle(x, y)) return { verdict: 'subtitle', intent: cancel(opts) };
    return { verdict: 'consume' };
  }
  const page = dscTouchPage(x, y);
  if (page) { move(page); return { verdict: 'dsc-page', page: state.dscSel }; }
  if (inZone({ x: 19, y: 151, w: 20, h: 20 }, x, y)) { move('left'); return { verdict: 'dsc-entry', kwId: state.dscIdx, intent: takeDscIntent() }; }
  if (inZone({ x: 210, y: 151, w: 20, h: 20 }, x, y)) { move('right'); return { verdict: 'dsc-entry', kwId: state.dscIdx, intent: takeDscIntent() }; }
  if (inSubtitle(x, y)) return { verdict: 'subtitle', intent: cancel(opts) };
  return { verdict: 'consume' };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function touchOverviewStrip(m, x, y, opts) {
  const { state, cursorMoveTab, selectTab } = m;
  if (inArrowLeft(x, y) || inArrowRight(x, y)) return { verdict: 'arrow', intent: { type: 'noop' } };
  const strip = stripTabAt(x, y);
  if (strip >= 0 && state.selectPopup && strip !== 1 && strip !== 2) return { verdict: 'consume' };
  if (strip >= 0) {
    if (strip !== state.tab) return { verdict: 'strip-tab-move', tab: cursorMoveTab(strip) };
    return { verdict: 'strip-tab', tab: selectTab(strip, opts) };
  }
  return { verdict: 'consume' };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function touchCharOrProfileLeaf(m, x, y, opts) {
  const { state, profileElem, elemForTab, bump, confirm } = m;
  if (state.sub === 'char-info') {
    const elem = profileElem();
    const page = menuCurPage({ ...elem, sel: state.subSel });
    const local = profileCellAt(x, y, menuEntriesOnPage(elem, page));
    if (local < 0) return { verdict: 'consume' };
    const global = menuStartIdx(elem, page) + local;
    const wasSel = global === state.subSel;
    state.subSel = global;
    bump();
    return { verdict: 'profile-cell', cell: global, intent: wasSel ? confirm(opts) : null };
  }
  const elem = elemForTab();
  if (elem.total <= 0) return { verdict: 'consume' };
  const page = menuCurPage({ ...elem, sel: state.sel });
  const rows = Math.min(menuEntriesOnPage(elem, page), L.char.perPage);
  const start = menuStartIdx(elem, page);
  const row = charRowAt(x, y, rows, state.sel - start);
  if (row < 0) return { verdict: 'consume' };
  const global = start + row;
  const wasSel = global === state.sel;
  state.sel = global;
  bump();
  return { verdict: 'char-row', row: global, intent: wasSel ? confirm(opts) : null };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function touchKeywordLeaf(m, x, y, opts) {
  const { state, initKwList, keywordTotal, elemForTab, bump, confirm } = m;
  const cat = keywordCatAt(x, y, state.cat);
  if (cat >= 0) {
    state.cat = cat;
    initKwList(cat);
    state.sel = 0;
    bump();
    return { verdict: 'kw-cat', cat };
  }
  const scrollDir = G.keyword.scrollbar && keywordTotal() > L.keyword.perPage ? keywordScrollAt(x, y) : -1;
  if (scrollDir === 'up' || scrollDir === 'down') {
    const elem = elemForTab();
    elem.sel = state.sel;
    const cur = menuCurPage(elem);
    if (elem.pageCount <= 1) return { verdict: 'consume' };
    const page = scrollDir === 'up' ? (cur === 1 ? elem.pageCount : cur - 1) : (cur % elem.pageCount) + 1;
    state.sel = (page - 1) * L.keyword.perPage;
    bump();
    return { verdict: 'kw-scroll', page };
  }
  const elem = elemForTab();
  const page = menuCurPage({ ...elem, sel: state.sel });
  const local = keywordCellAt(x, y, menuEntriesOnPage(elem, page));
  if (local < 0) return { verdict: 'consume' };
  const global = menuStartIdx(elem, page) + local;
  const wasSel = global === state.sel;
  state.sel = global;
  bump();
  return { verdict: 'kw-cell', cell: global, intent: wasSel ? confirm(opts) : null };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function touchOptOrSysLeaf(m, x, y, opts) {
  const { state, host, hfPen, getActivePen, bump, confirm } = m;
  if (state.installed === 4) {
    const out = optMenuTapOutcome(x, y, state.sel);
    if (out.action === 'move-cursor') {
      state.sel = out.row;
      bump();
      host.onChange?.();
      return { verdict: 'opt-move', row: out.row };
    }
    if (out.action === 'net-manage') {
      // ORIGINAL-BUG P2-S19-R3-03 / P2-S23-R3-02
      const fontColor = resolveNetManageOpenPen(state, hfPen, getActivePen, menuPolicy(host, opts));
      state.netmanage = createRoP2NetManage({
        hasRunSave: host.hasRunSave?.() ?? false,
        smsAgreeCount: host.smsAgreeCount?.() ?? 0,
        fontColor,
      });
      bump();
      host.onChange?.();
      return { verdict: 'netmanage' };
    }
    if (out.action === 'cycle-left' || out.action === 'cycle-right') {
      return { verdict: 'opt-tap', row: out.row, intent: { type: 'opt-cycle', row: out.row, direction: out.action === 'cycle-left' ? 'left' : 'right' } };
    }
    return { verdict: 'consume' };
  }
  const row = optRowAt(x, y, 4, state.sel);
  if (row < 0) return { verdict: 'consume' };
  const wasSel = row === state.sel;
  state.sel = row;
  bump();
  return { verdict: 'opt-row', row, intent: wasSel ? confirm(opts) : null };
}

/**
 * @returns {RoP2MenuState}
 */
function createInitialMenuState() {
  return {
    open: false, tab: 0, installed: 0, overview: true, sel: 0, page: 0, cat: 0, kwTab: 0,
    sub: null, subSel: 0, charId: null, dscIdx: null, dscSel: 0, kwImg: null, lastDscIntent: null,
    kwList: null, keyOpenCnt: 0, kwSel: 0, popupOpen: false, popupSel: 0, mergeFirst: null,
    transferMode: false, transferDisabled: false,
    notice: null, anim: 0, epoch: 0, rev: 0,
    wasBusy: false,
    quitV: null, // QuitGame _isQuitGame (null = closed; 0 = 아니오 = native default @0x45bd8; 1 = 예)
    saveStep: 0, // SysMenu _saveStep (0 idle, 3 pending, 2 saving, 1 done — ROP2_SAVE_POPUP.steps)
    saveFailed: false, // Approved ROP2-B02: the just-finished write returned false; the done popup shows the failure word
    help: null, // HelpMenu { section, page } or null (HelpMenu_OnMsgOpen(1) @0x46168)
    netmanage: null, // NetMenu game-data { netState: 4|5|6|7|8|20|23|24, cursor, connCell } or null (OptMenu row 7 @0x476ac)
    renderedSel: null, // Last OptMenu row rendered with selection (pen color tracker)
    livePen: null, // Preserved HF pen across OptMenu/NetMenu transitions
    quick: false, // _isQuickIn @0xa1786 (GameMenu_SetQuick @0x4598c; '7'/'9' short menus)
    selectPopup: false, // EventMgr_isSelectPopup @0x397d8 while the menu stands over a select
  };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function keyMenuNavOrTab(m, code, opts) {
  const { state, host, close, cancel, confirm, leafTabKeyLive, selectToggle, selectTab } = m;
  if (code === 'MENU' || code === 'CLR') return { verdict: 'clr', intent: cancel(opts) };
  if (code === '7') {
    if (state.quick && state.inGame === true && !state.overview && !state.sub && state.installed === 1) {
      close(opts);
      return { verdict: 'short-close', intent: { type: 'closed' } };
    }
    return { verdict: 'consume' };
  }
  if (code === '1' || code === '3') {
    if (!leafTabKeyLive(opts)) return { verdict: 'consume' };
    const t = state.selectPopup ? selectToggle() : state.tab + (code === '1' ? -1 : 1);
    return { verdict: 'tab-key', tab: selectTab(t, opts) };
  }
  if (code === '9') {
    if (allowKeywordShortClose(state, menuPolicy(host, opts))) {
      close(opts);
      return { verdict: 'short-close', intent: { type: 'closed' } };
    }
    return { verdict: 'consume' };
  }
  if (code === 'OK') return { verdict: 'ok', intent: confirm(opts) };
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuOptLeaf(m, code, opts) {
  const { state, bump, host, cancel } = m;
  const nativeCode = OPT_NATIVE_DIR_MAP[code];
  const v = optMenuKeyVerdict(nativeCode, state.sel, true);
  if (v.action === 'cycle') {
    return { verdict: 'opt-cycle', intent: { type: 'opt-cycle', row: state.sel, direction: v.direction } };
  }
  if (v.action === 'cursor') {
    state.sel = secondaryCursorShift(state.sel, nativeCode, 8);
    bump();
    host.onChange?.();
    return { verdict: 'move' };
  }
  if (v.action === 'clr') return { verdict: 'clr', intent: cancel(opts) };
  return { verdict: 'consume' };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuDirection(m, code, opts) {
  const { state, bump, host, selectToggle, move, takeDscIntent } = m;
  if (state.overview && !state.sub) {
    if (code === 'up' || code === 'down') return { verdict: 'consume' };
    const t = state.selectPopup ? selectToggle()
      : (((state.tab + (code === 'left' ? -1 : 1)) % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
    state.tab = t;
    state.installed = t;
    bump();
    host.onChange?.();
    return { verdict: 'tab-wrap' };
  }
  if (state.installed === 4 && !state.overview) return keyMenuOptLeaf(m, code, opts);
  if (state.installed === 5 && !state.overview && (code === 'left' || code === 'right') && !state.help && state.quitV === null) {
    return { verdict: 'consume' };
  }
  move(code, opts);
  const intent = takeDscIntent();
  return { verdict: 'move', ...(intent ? { intent } : {}) };
}

/**
 * NetManage 'options' return: close the leaf back to the opt rows.
 * ROP2-B03 gating: the native state-4 CLR reopens OptMenu(1,7) and
 * OptMenu_synch 0x45a38 overwrites the before-snapshot with the live
 * values, so the later ifChangeThenSave skips the save. Patched mode
 * keeps the dirty snapshot so the ordinary Options close persists the
 * edit; strict-original re-synchs the host-owned snapshot via the resync
 * hook. Both modes synchronize livePen/hfPen to the NetMenu pen.
 * @param {any} m
 * @param {boolean} wasConnecting
 * @returns {{ type: string }}
 */
function applyNetManageOptionsReturn(m, wasConnecting) {
  const { state, host, hfPen, bump, clearTouchPoint } = m;
  const policy = host?.patchPolicy ?? host?.policy ?? getActiveRoP2PatchPolicy();
  state.livePen = state.netmanage?.pen ?? state.netmanage?.fontColor ?? state.livePen;
  if (state.livePen) hfPen.color = state.livePen;
  if (!applyRoP2Patch(policy, 'ROP2-B03', 'netmanage.keepDirtySnapshot')) {
    try { host.onNetManageOptionsResync?.(); } catch { /* expected: optional host hook */ }
  }
  state.netmanage = null;
  clearTouchPoint();
  if (wasConnecting) host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return { type: 'netmanage-options' };
}

/**
 * Apply a NetManage machine result: 'options' closes the leaf back to
 * the opt rows, 'exit-root' leaves the whole GameMenu (the native
 * FreeRes + MenuFrame_OnMsgOpen(1) 0x6c900/0x6ce44).
 * @param {any} m
 * @param {any} r
 * @returns {any}
 */
function applyRoP2NetManageResult(m, r) {
  const { state, host, bump, close, clearTouchPoint } = m;
  const wasConnecting = state.netmanage?.netState === 24;
  const count = r.nextSmsCount ?? null;
  if (count !== null) host.onSmsCount?.(count);
  if (count !== null && r.ack) {
    try { host.onSmsAck?.(count); } catch { /* expected: storage best-effort */ }
  }
  if (r.effect === 'options') return applyNetManageOptionsReturn(m, wasConnecting);
  if (r.effect === 'exit-root') {
    state.netmanage = null;
    clearTouchPoint();
    if (wasConnecting) host.networkCadence?.(false);
    bump();
    close();
    return { type: 'exit-root' };
  }
  if (r.effect === 'state-20') {
    // NetMenu_select @0x6cac4: state 6 OK with SMS count <= 2 calls
    // MenuFrame_Initialize(1) -> sets _bInGame = 0, then NetMenu_OnStateMsgOpen(1, 20)
    // mounting state 20 on the main menu.
    state.netmanage = null;
    bump();
    close();
    return { type: 'netmanage-handoff', targetState: 20 };
  }
  state.netmanage = r.state;
  // S18-17: Network_SMS_Con_Agree selects 5 FPS (200 ms) with state 24;
  // Network_Error/Close restore the menu cadence.
  if (!wasConnecting && r.state?.netState === 24) host.networkCadence?.(true);
  else if (wasConnecting && r.state?.netState !== 24) host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuBump(m) {
  m.state.rev += 1;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
function menuSelectToggle(m) {
  return m.state.tab === 1 ? 2 : 1;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuClearTouchPoint(m) {
  m.pendingTouch = null;
  const { host } = m;
  if (host.keyLatch) rop2InitTouchPoint(host.keyLatch);
  try { host.onClearTouchPoint?.(); } catch { /* expected: optional hook */ }
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuExitSub(m) {
  const { state, clearTouchPoint } = m;
  // MainFrame_ElementPointXY @0x5becc calls initTouchPoint on sub-menu exits.
  clearTouchPoint();
  state.sub = null;
  state.subSel = 0;
  state.charId = null;
  state.dscIdx = null;
  state.dscSel = 0;
  state.kwImg = null;
}

/* MenuFrame_SelectTouchMenuList @0x61bfc UNEQUAL branch: `elem[0] != r5 ->
 *  store elem[0] = r5` — the STRIP/PILL cursor moves and nothing else.
 *  While the root element is installed the strip mark + root title motion
 *  both follow elem[0], so the painted overview simply tracks the cursor;
 *  while a LEAF is installed the leaf body stays (state.installed) and only
 *  the pill marker (state.tab) moves. The EQUAL second tap runs selectTab
 *  (the injected key -5 -> GameMenu_select(elem[0])). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} t
 * @returns {number}
 */
function menuCursorMoveTab(m, t) {
  const { state, host, bump } = m;
  const next = ((t % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
  state.tab = next;
  if (state.overview) state.installed = next; // root: mark + title motion read elem[0]
  bump();
  host.onChange?.();
  return next;
}

/* ---- the ITEM leaf: the native ItemMenu/ItemPop/CharSelMenu machine in
 *  ./itemmenu.js (Unicorn-pinned, tests/rop2-parity-items-menus.test.js).
 *  popupOpen / mergeFirst / transferDisabled are the derived views the
 *  painter and the host read (itemState 1 / 2 / _itemPopupEnable[3]). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
function createMenuItemCtx(m) {
  const { state, host } = m;
  return {
    bag: () => nativeBag((host.getSnapshot?.() ?? {}).inventory),
    get content() { return host.getContent?.() ?? null; },
    get policy() { return host.policy ?? null; },
    enableChars: () => (host.getRoster?.() ?? []).length, // GameData_getCountEnableChar(0) = the passable roster
    roster: () => host.getRoster?.() ?? [], // _enAbledCharIdx (mode 0)
    gameTab: () => state.tab, // _gameMenu[0]
    quick: () => state.quick === true,
    inGame: () => state.inGame !== false,
  };
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuSyncItemViews(m) {
  const { state } = m;
  state.popupOpen = state.itemState === 1;
  state.mergeFirst = state.itemState === 2 ? state.popupSlot : null;
  state.transferDisabled = state.transferFlag === -2;
}

/* The item element (or its CharSelMenu picker) owns keys and taps. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
function menuItemLeafActive(m) {
  const { state } = m;
  return state.open && ((!state.overview && state.installed === 0 && !state.sub) || state.transferMode === true);
}

/* Apply one itemmenu.js verdict: element swaps (GameMenu_SetElementFunc /
 *  GameMenu_select / GameMenu_Close / GameFrame) and the host intent. */
/**
 * @param {RoP2MenuOwner} m
 * @param {any} r
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
function menuApplyItemResult(m, r, opts = null) {
  const { state, host, bump, clearTouchPoint, selectTab, syncItemViews } = m;
  syncItemViews();
  let intent = r.intent ?? null;
  if (state.transferMode !== m.lastTransferMode) {
    clearTouchPoint();
    m.lastTransferMode = state.transferMode;
  }
  if (state.transferMode) { state.installed = 1; } // CharMenu_Render draws the picker; _gameMenu[0] stays 0
  else if (!state.overview && !r.leave) state.installed = 0;
  if (r.leave === 'root') {
    state.overview = true; // GameMenu_SetElementFunc: elem[0] stands
    clearTouchPoint();
    intent = { type: 'to-overview' };
  } else if (r.leave && typeof r.leave === 'object') {
    const t = selectTab(r.leave.tab, opts); // GameMenu_select(elem[0])
    intent = { type: 'enter-tab', tab: t };
  }
  if (intent && r.initUseData) intent = { ...intent, initUseData: true };
  if (r.sfx) intent = { ...(intent ?? { type: 'item-notify' }), sfx: r.sfx };
  bump();
  host.onChange?.();
  return { verdict: r.verdict, intent };
}

/** @type {Record<string, number>} */
const ITEM_KEY_CODES = Object.freeze({ OK: -5, CLR: -16, MENU: -16, up: -1, down: -2, left: -3, right: -4 });

/**
 * @param {any} code
 * @returns {number | null}
 */
function itemKeyCode(code) {
  if (Number.isInteger(code)) return code;
  if (Object.hasOwn(ITEM_KEY_CODES, code)) return ITEM_KEY_CODES[code];
  if (typeof code === 'string' && /^[0-9*#]$/.test(code)) return code.charCodeAt(0);
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
function menuItemKey(m, code, opts = null) {
  const { state, host, itemCtx, applyItemResult } = m;
  const k = itemKeyCode(code);
  if (k === null) return { verdict: 'consume', intent: null };
  return applyItemResult(itemLeafKey(state, k, resolveItemCtx(itemCtx, host, opts)), opts);
}

/* Live HF pen for this NetMenu frame; only a scheduled Render advances it
 *  (presentation-only working paints never run the native draw call).
 *  A carried paintConn or state 24 frame draws no text and does not advance the pen. */
/**
 * @param {RoP2MenuOwner} m
 * @param {boolean} [scheduled]
 * @returns {string}
 */
function menuNetManagePaintPen(m, scheduled = true) {
  const { state } = m;
  if (!state.netmanage) return '#ffffff';
  if (!scheduled || state.netmanage.paintConn || state.netmanage.netState === 24) {
    return state.netmanage.pen ?? state.netmanage.fontColor ?? '#ffffff';
  }
  return netManageBodyPen(state.netmanage);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
function menuSnapshot(m) {
  const { state, host, getActivePen } = m;
  const inv = (host.getSnapshot?.() ?? {}).inventory;
  return {
    open: state.open, tab: state.tab, installed: state.installed, overview: state.overview, sel: state.sel, page: state.page, cat: state.cat, kwTab: state.kwTab,
    kwList: Array.isArray(state.kwList) ? [...state.kwList] : null,
    keyOpenCnt: state.keyOpenCnt,
    kwSel: state.kwSel,
    sub: state.sub, subSel: state.subSel, charId: state.charId, dscIdx: state.dscIdx, dscSel: state.dscSel, kwImg: state.kwImg ?? null,
    popupOpen: state.popupOpen, popupSel: state.popupSel, mergeFirst: state.mergeFirst,
    transferMode: state.transferMode, transferDisabled: state.transferDisabled,
    charRoster: Array.isArray(state.charRoster) ? [...state.charRoster] : null,
    itemState: state.itemState, popupSlot: state.popupSlot, warningText: state.warningText,
    notifyItem: state.notifyItem ?? null,
    // Item_getItem(_itemMenu[0]) — what the name plate / dsc box read
    // (slot 12 after a two-result merge reads the next global).
    curItemType: state.transferMode ? null : itemGet(state, nativeBag(inv), state.sel),
    notice: state.notice ? { ...state.notice } : null,
    anim: state.anim, epoch: state.epoch, rev: state.rev,
    quitConfirm: state.quitV === null ? null : { v: state.quitV },
    saveStep: state.saveStep,
    saveFailed: state.saveFailed,
    help: state.help ? { ...state.help } : null,
    netmanage: state.netmanage ? { ...state.netmanage } : null,
    renderedSel: state.renderedSel,
    quick: state.quick, selectPopup: state.selectPopup,
    pen: getActivePen(),
  };
}

/* _itemMenu total is the FIXED 12 (ItemMenu_init 0x58870 mov r3,#0xc). */
/**
 * @returns {number}
 */
function menuItemTotal() {
  return L.item.slots;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {any} id
 * @returns {boolean}
 */
function menuKwOn(m, id) {
  const { host } = m;
  // Per-entry enabled rule (GameData_getKeywordType @0x41ed4 passes states
  // 1/2/3: nonzero switch). Fail closed: unknown state or a throwing host
  // predicate reads as NOT enabled — an over-permissive gate IS the pack-2
  // spoiler defect.
  try {
    if (typeof host.isKeywordEnabled === 'function') return host.isKeywordEnabled(id) === true;
    if (typeof host.getKeywordSwitch === 'function') return keywordSwitchEnabled(host.getKeywordSwitch(id));
  } catch { return false; }
  return false;
}

/* Does the host expose the per-keyword switch bank the native GameData
 *  always carries? The native has no "unknown" state: a keyword is earned
 *  (switch 1/2/3) or not (0). A host with neither read cannot represent
 *  either, so its empty in-game list must not be mistaken for the native
 *  total==0 state the OK verb below reproduces. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
function menuHasKwSwitchSource(m) {
  const { host } = m;
  return typeof host.getKeywordSwitch === 'function' || typeof host.isKeywordEnabled === 'function';
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
function menuBuildKwList(m, cat = m.state.cat) {
  const { state, host, kwOn } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.keywords ?? []).filter((/** @type {any} */ k) => k.category === cat).map((/** @type {any} */ k) => k.id);
  // KeywordMenu_init 0x5a4d8: in-game totals getCountEnableKeywordType
  // (enabled only), out-of-game totals getCountAllKeywordType (all).
  if (state.inGame !== true) return all;
  if (typeof host.getKeywordSwitch === 'function') {
    // The in-game list order is [sw1 desc][sw2 desc][sw3 desc]
    // (getCountEnableKeywordType @0x41f8c: three getKeywordType @0x41ed4
    // passes, each scanning 164..0). Hosts without per-state reads keep
    // the legacy ascending filter below.
    const getSwitch = host.getKeywordSwitch;
    return orderInGameKeywordIds(all, (id) => {
      try { return getSwitch(id); } catch { return 0; }
    });
  }
  return all.filter(kwOn);
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {number}
 */
function menuCountEnableKeywords(m, cat = m.state.cat) {
  const { host, hasKwSwitchSource, kwOn } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.keywords ?? []).filter((/** @type {any} */ k) => k.category === cat).map((/** @type {any} */ k) => k.id);
  return hasKwSwitchSource() ? all.filter(kwOn).length : 0;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
function menuInitKwList(m, cat = m.state.cat) {
  const { state, buildKwList, countEnableKeywords } = m;
  m.kwListCat = cat;
  state.kwList = buildKwList(cat);
  state.kwSel = 0;
  if (state.inGame !== true) state.keyOpenCnt = countEnableKeywords(cat);
  return state.kwList;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {any[]}
 */
function menuKwIds(m, cat = m.state.cat) {
  const { state, buildKwList, initKwList } = m;
  if (cat === state.cat) {
    if (!Array.isArray(state.kwList) || m.kwListCat !== cat) {
      return initKwList(cat);
    }
    return state.kwList;
  }
  return buildKwList(cat);
}

/* The strip's enter-list arm (KeywordMenu_KeyPressedInTab @0x5ab48,
 *  reached by OK/DOWN/'5'/'8'): out of game the list takes the focus when
 *  it holds an entry (keyWordMenu[1] > 0 @0x5ab64); IN-GAME the tab must
 *  also be open — `_iKeywordAccessStatus[type] > 1` (@0x5abd8-0x5abe0,
 *  `cmp #1; bls` returns) — before `_keyWordTab := 0` (@0x5ac04). The arm
 *  writes ONLY the focus byte (@0x5abf8-0x5ac04, then return): the grid
 *  cursor stands (a strip->grid hop keeps sel; strip L/R and category
 *  taps reset it through KeywordMenu_init instead). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
function menuKwEnterList(m) {
  const { state, keywordTotal } = m;
  if (state.inGame === true) {
    const access = Array.isArray(state.kwAccess) ? state.kwAccess[state.cat] : KW_ACCESS_NEW_RUN[state.cat];
    if (!(access > 1)) return false;
  }
  if (!(keywordTotal() > 0)) return false;
  state.kwTab = 0;
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [cat]
 * @returns {number}
 */
function menuKeywordTotal(m, cat = m.state.cat) {
  const { host, kwIds } = m;
  const viaHost = host.getKeywordCountByCat?.(cat);
  if (Number.isInteger(viaHost) && viaHost >= 0) return viaHost;
  return kwIds(cat).length;
}

/* The Character leaf roster: `CharMenu_init(1, 0)` mode 1 (`_enAbledCharIdx`
 *  over SwitchChar in game, ListUp out of game). Hosts that only serve the
 *  mode-0 pass roster fall back to it. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any[]}
 */
function menuCharRoster(m) {
  const { state, host } = m;
  const viaMode1 = typeof host.getCharRoster === 'function' ? host.getCharRoster(state.inGame !== false) : null;
  return viaMode1 ?? host.getRoster?.() ?? [];
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuElemForTab(m) {
  const { state, charRoster, keywordTotal } = m;
  if (state.installed === 0) return createMenuElement({ total: menuItemTotal(), rowsPerPage: G.grid.rows, cols: G.grid.cols, perPage: G.grid.cols * G.grid.rows });
  if (state.installed === 1) return createMenuElement({ total: charRoster().length, rowsPerPage: L.char.perPage, cols: 1, perPage: L.char.perPage });
  if (state.installed === 2) return createMenuElement({ total: keywordTotal(), rowsPerPage: L.keyword.rows, cols: L.keyword.cols, perPage: L.keyword.perPage });
  if (state.installed === 5) return createMenuElement({ total: 4, rowsPerPage: 4, cols: 1, perPage: 4 });
  return createMenuElement({ total: 1, rowsPerPage: 1, cols: 1, perPage: 1 });
}

/* GameData_getCountEnableProfile @0x40354: ids 10c..10c+9 whose switch
 *  is non-zero, in id order (_enAbledProfileIdx). */
/**
 * @param {RoP2MenuOwner} m
 * @param {any} [charId]
 * @returns {any[]}
 */
function menuProfileIds(m, charId = m.state.charId) {
  const { host } = m;
  const content = host.getContent?.() ?? null;
  const all = (content?.profiles ?? []).filter((/** @type {any} */ p) => p.char === charId).map((/** @type {any} */ p) => p.id);
  if (typeof host.getProfileSwitch !== 'function') return all;
  return all.filter((/** @type {any} */ id) => { try { return (host.getProfileSwitch(id) | 0) !== 0; } catch { return false; } });
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuProfileElem(m) {
  const { profileIds } = m;
  const total = profileIds().length;
  return createMenuElement({ total, rowsPerPage: L.profile.grid.rowsPerPage, cols: L.profile.grid.cols, perPage: L.profile.grid.perPage });
}

/* _keyDscIdx+1: the keyword's illustration index (-1 = none). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
function menuKwImgIdx(m) {
  const { state, host } = m;
  const row = (host.getContent?.() ?? null)?.keywordById?.get(state.dscIdx);
  return Number.isInteger(row?.imgIdx) ? row.imgIdx : -1;
}

/* KeywordDscMenu_KeyPressed '0' @0x5afa8: shows ic/IMG_CU_%02d when the
 *  entry has one and its switch is non-zero (@0x5afdc); '0'/CLR while
 *  shown releases it (@0x5af48). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuKwImgKey(m) {
  const { state, host, bump, kwImgIdx, kwOn } = m;
  if (state.kwImg !== null && state.kwImg !== undefined) { state.kwImg = null; bump(); host.onChange?.(); return { type: 'kw-img', img: null }; }
  const img = kwImgIdx();
  if (img === -1) return null;
  let sw = 0;
  try { sw = host.getKeywordSwitch?.(state.dscIdx) ?? (kwOn(state.dscIdx) ? 1 : 0); } catch { sw = 0; }
  if (!((sw ?? 0) & 0xff)) return null;
  state.kwImg = img;
  bump();
  host.onChange?.();
  return { type: 'kw-img', img };
}

/* MenuFrame_touchPageText @0x61e60 over the dsc page-text rect (body
 *  (26,225,188,94) → '8'; scroll bar (216,224,len 89): (212,215,10,20) → '2',
 *  (212,302,10,20) → '8'), only with more than one page ([0x14] > 0). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {string | null}
 */
function menuDscTouchPage(m, x, y) {
  const { dscPageCount } = m;
  if (dscPageCount() <= 1) return null;
  if (inZone({ x: 26, y: 225, w: 188, h: 94 }, x, y)) return 'down';
  if (inZone({ x: 212, y: 215, w: 10, h: 20 }, x, y)) return 'up';
  if (inZone({ x: 212, y: 302, w: 10, h: 20 }, x, y)) return 'down';
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuTakeDscIntent(m) {
  const { state } = m;
  const it = state.lastDscIntent ?? undefined;
  state.lastDscIntent = null;
  return it;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
function menuCharDscPageCount(m) {
  const { state, host } = m;
  const row = (host.getContent?.() ?? null)?.profileById?.get(state.dscIdx);
  return Math.max(1, dscPages(row).length);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
function menuDscPageCount(m) {
  const { state, host } = m;
  const content = host.getContent?.() ?? null;
  const row = content?.keywordById?.get(state.dscIdx);
  return Math.max(1, dscPages(row).length);
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [tab]
 * @param {{ choiceRef?: boolean, quick?: boolean, selectPopup?: boolean }} [options]
 * @returns {number}
 */
function menuOpen(m, tab = -1, { choiceRef: _choiceRef = false, quick = false, selectPopup = false } = {}) {
  const { state, host, bump, clearTouchPoint, exitSub, initKwList, syncItemViews } = m;
  clearTouchPoint();
  // GameMenu_OnMsgOpen @0x49ff4: arg -1 (the native MENU-key arg — both
  // callers pass mvn r0,#0 @0x3d45c/@0x45048) → elem[0]=0 (@0x4a080),
  // elem[1]=6, SetElementFunc root (@0x45ce4) = the overview; n>=0 →
  // elem[0]=n + GameMenu_select(n) straight into the leaf (@0x4a058).
  // Over a select popup the root opens with elem[0]=1 (@0x4a044-0x4a08c
  // `mov r3,#1; strb`). The '7'/'9' short menus (GameMenu_OpenShortMenu
  // @0x4a0a8) set _isQuickIn = 1 (@0x4a0d4) and open leaf 1 / 2.
  state.open = true;
  state.selectPopup = selectPopup === true;
  state.quick = quick === true && (tab | 0) >= 0;
  if ((tab | 0) < 0) {
    state.overview = true;
    state.tab = state.selectPopup ? 1 : 0;
    state.installed = state.tab; // OnMsgOpen(-1) @0x4a080 / @0x4a088: elem[0], root element installed
  } else {
    state.overview = false;
    state.tab = Math.max(0, Math.min(ROP2_TAB_COUNT - 1, tab | 0));
    state.installed = state.tab; // n>=0 @0x4a058: elem[0]=n + GameMenu_select(n)
  }
  state.sel = 0;
  state.page = 0;
  state.cat = 0;
  state.kwTab = 0;
  state.kwList = null;
  if (state.installed === 2) initKwList(0);
  exitSub();
  state.popupOpen = false;
  state.popupSel = 0;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  state.netmanage = null;
  state.livePen = null;
  if (!state.overview && state.installed === 0) itemLeafInit(state); // GameMenu_select(0) → ItemMenu_OnMsgOpen(1) @0x47480 → ItemMenu_init
  else state.transferMode = false;
  syncItemViews();
  state.epoch += 1;
  bump();
  host.onOpen?.();
  return state.epoch;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {boolean}
 */
function menuClose(m, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, hfPen } = m;
  // GameMenu_Close 0x49940: Cursor_setShow(1) + GameFrame element re-arm.
  // GameFrame_SetElementFunc 0x43378 -> MainFrame_ElementPointXY 0x5becc clears touch.
  clearTouchPoint();
  if (!state.open) return false;
  state.open = false;
  state.quick = false; // GameMenu_Close @0x49954-0x49960 clears _isQuickIn
  state.selectPopup = false;
  state.popupOpen = false;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  if (state.netmanage?.netState === 24) host.networkCadence?.(false); // S18-17: leaving state 24 restores the menu cadence
  state.netmanage = null;
  state.livePen = null;
  resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_Close:reset-font-pen');
  exitSub();
  state.epoch += 1;
  bump();
  host.onClose?.();
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} tab
 * @param {RoP2MenuOpts} [opts]
 * @returns {number}
 */
function menuSelectTab(m, tab, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, initKwList, syncItemViews, hfPen } = m;
  // SysMenu_KeyPressForSave @0x49a28 runs before every tab change: the save
  // popup is modal (steps 3/2 swallow the change; step 1 acks it shut).
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) state.saveStep = 0;
    bump();
    host.onChange?.();
    return state.tab;
  }
  // GameMenu_select 0x47438: the tap installs the leaf (overview is NOT
  // a tab — the root element only returns via cancel/close).
  // MainFrame_ElementPointXY @0x5becc clears touch point on owner change.
  clearTouchPoint();
  const t = ((tab % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
  state.tab = t;
  state.installed = t; // equal branch / GameMenu_select(n): this leaf is now the element
  if (t !== 4) {
    state.livePen = null;
    resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_select:reset-font-pen');
  }
  state.overview = false;
  state.sel = 0;
  state.page = 0;
  state.cat = 0;
  state.kwTab = 0;
  state.kwList = null;
  if (state.installed === 2) initKwList(0);
  exitSub();
  state.popupOpen = false;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  state.netmanage = null;
  if (t === 0) itemLeafInit(state); // ItemMenu_OnMsgOpen(1) @0x58b64 → ItemMenu_init @0x58850
  syncItemViews();
  bump();
  host.onChange?.();
  return t;
}

/* Move the leaf cursor with native shiftCurSel3/shiftRow wrap rules. */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @param {RoP2MenuOpts} [opts]
 * @returns {number}
 */
function menuMove(m, dir, opts = null) {
  const { state, host, bump, itemLeafActive, itemKey, profileElem, elemForTab } = m;
  const upDown = dir === 'up' || dir === 'down';
  const leftRight = dir === 'left' || dir === 'right';
  if (itemLeafActive()) {
    itemKey(dir, opts);
    return state.itemState === 1 ? state.popupSel : state.sel;
  }
  if (state.sub === 'char-dsc') return moveMenuCharDscSub(m, dir, leftRight, upDown);
  if (state.sub === 'char-info') {
    const elem = profileElem();
    elem.sel = state.subSel;
    if (leftRight) menuShiftCurSel(elem, dir);
    else menuShiftRow(elem, dir);
    state.subSel = elem.sel;
    applyMenuCharInfoUpDownBug(m, upDown, elem.total, opts);
    bump();
    host.onChange?.();
    return state.subSel;
  }
  if (state.sub === 'keyword-dsc') return moveMenuKeywordDscSub(m, dir, leftRight, upDown);
  if (state.installed === 1) {
    const elem = elemForTab();
    if (elem.total <= 1 || leftRight) return state.sel;
    elem.sel = Math.min(state.sel, elem.total - 1);
    menuShiftRow(elem, dir);
    state.sel = elem.sel;
    bump();
    host.onChange?.();
    return state.sel;
  }
  if (state.installed === 2) return moveMenuKeywordTab(m, dir, leftRight);
  if (state.installed === 5) return moveMenuSysTab(m, dir, leftRight);
  return state.sel;
}

/* OK key / second tap on a selected target. Returns a host intent or null. */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
function menuConfirm(m, opts = null) {
  const { state, bump, itemLeafActive, itemKey, selectTab } = m;
  bump();
  if (state.notice) {
    state.notice = null;
    m.pendingTouch = null;
    return { type: 'ack-notice' };
  }
  if (itemLeafActive()) return itemKey(-5, opts).intent;
  if (state.sub === 'char-dsc' || state.sub === 'char-info') return confirmCharSubOrLeaf(m);
  if (state.sub === 'keyword-dsc') return confirmKeywordSubOrLeaf(m, opts);
  if (state.overview) return { type: 'enter-tab', tab: selectTab(state.tab, opts) };
  if (state.installed === 1) return confirmCharSubOrLeaf(m);
  if (state.installed === 2) return confirmKeywordSubOrLeaf(m, opts);
  if (state.installed === 4 || state.installed === 5) return confirmOptOrSysLeaf(m, opts);
  return null;
}

/* Cancel/CLR chain (leaf sub-pages pop first: KeywordMenu_KeyClear-style,
 *  ItemPop -16 0x58a18 → setState(0); leaf → overview → close; GameMenu_Close
 *  0x49940). */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
function menuCancel(m, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, itemLeafActive, itemKey, close, applyNetManageResult, hfPen } = m;
  bump();
  // SysMenu_KeyPressForSave @0x49a28 runs first: the save popup is modal.
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; clearTouchPoint(); bump(); return { type: 'save-ack' }; }
    return null;
  }
  if (state.notice) { state.notice = null; m.pendingTouch = null; return { type: 'ack-notice' }; }
  if (state.quitV !== null) { state.quitV = null; clearTouchPoint(); bump(); return { type: 'quit-answer', answer: 'no' }; } // CLR == OK-with-아니오
  if (state.help) { state.help = null; clearTouchPoint(); bump(); return { type: 'close-sub', sub: 'help' }; } // CLR: freeRes + leave -> sys
  if (state.netmanage) return applyNetManageResult(netManageKey(state.netmanage, 'CLR', { inGame: state.inGame !== false, policy: opts?.policy ?? host.policy }));
  if (state.sub === 'char-dsc') {
    state.sub = 'char-info'; clearTouchPoint(); state.dscIdx = null; state.dscSel = 0; // CharDsc CLR → CharInfoMenu_OnMsgOpen(0) @0x2f648
    return { type: 'close-sub', sub: 'char-dsc' };
  }
  if (state.sub) {
    const from = state.sub;
    exitSub();
    return { type: 'close-sub', sub: from };
  }
  if (itemLeafActive()) {
    // ItemMenu_KeyPressed(-16): browse → GameMenu_isBackGameMenuTab
    // @0x47414 (root), ItemPop → setState(0) @0x58a18, merge pick →
    // ItemPop_close @0x5818c (cursor back on the held slot), bands close,
    // the notify ignores it; the picker returns to the item leaf @0x2ffbc.
    const r = itemKey(-16, opts);
    return r.intent ?? { type: 'item-cancel', verdict: r.verdict };
  }
  // The keyword strip focus has no CLR arm of its own: KeywordMenu_
  // KeyPressedInTab -16 (@0x5a9cc → @0x5ab40) is KeywordMenu_KeyClear, the
  // same leaf exit the grid takes (@0x5adc8).
  // A short-menu leaf (_isQuickIn) closes the whole menu on CLR:
  // KeywordMenu_KeyClear @0x594bc / CharMenu_KeyPressed -16 @0x2fcd8 →
  // GameMenu_Close (@0x49940).
  if (!state.overview && state.quick && state.inGame === true && (state.installed === 1 || state.installed === 2)) {
    close(opts);
    return { type: 'closed' };
  }
  // Leaf CLR re-installs the root element (GameMenu_SetElementFunc — the
  // native SysMenu/ItemMenu -16 path); elem[0] is NOT reset, so the leaf
  // cursor stands. Root CLR closes (GameMenu_Close 0x49940).
  if (!state.overview) {
    state.overview = true;
    clearTouchPoint();
    resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_Clear:reset-font-pen');
    bump();
    host.onChange?.();
    return { type: 'to-overview' };
  }
  close(opts);
  return { type: 'closed' };
}

/* Sys-leaf overlay taps (native modal order: save gate first, then the
 *  subTitle band, then the help tabs / quit zones; every other tap on the
 *  overlay is consumed — the sys rows underneath are unreachable). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {Record<string, any>}
 */
function menuTouchSysOverlay(m, x, y) {
  const { state, host, bump, clearTouchPoint } = m;
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) { state.saveStep = 0; bump(); host.onChange?.(); return { verdict: 'save-ack' }; }
    return { verdict: 'save-busy' };
  }
  if (inSubtitle(x, y)) {
    // QuitGame owns the subTitle band (QuitApp @0x63138 does not); both it
    // and the HelpMenu CLR route back to the sys leaf.
    state.quitV = null;
    state.help = null;
    clearTouchPoint();
    bump();
    host.onChange?.();
    return { verdict: 'overlay-back' };
  }
  if (state.help) {
    // HelpMenu_checkTouchPoint @0x45fc4 past cancel: the 8 tab zones
    // (74+12i,180,9,14) switch sections IMMEDIATELY (no confirm), then
    // MenuFrame_touchPageText @0x61e60 runs SECOND (after selectClear,
    // before the subtitle band): a tap inside the body rect
    // (initPageText (24,212,190,62) @0x45f60/0x45f64) sends key '8' = next
    // page (@0x61e6c pageCount guard), the scroll column TOP zone
    // (([0x28]-4, [0x2a]-9, 10, 20) = (218,213,10,20)) sends '2' = prev
    // (@0x61f74) and the BOTTOM zone ([0x2a]+[0x2c]-11 -> (218,291,10,20))
    // sends '8' again (sweep-menu-leaves S7).
    const tab = helpTabAt(x, y);
    const out = helpTabOutcome(tab, state.help.section);
    if (out.action === 'switch') {
      state.help = { section: out.tab, page: 0 };
      bump();
      host.onChange?.();
      return { verdict: 'help-tab', tab: out.tab };
    }
    const content = host.getContent?.() ?? null;
    const { maxPage } = rop2HelpPageLines(content, state.help.section, state.help.page);
    const turn = (/** @type {number} */ code) => {
      const next = helpKeyOutcome(code, state.help.section, state.help.page, maxPage);
      if (next.action === 'page') state.help = { section: state.help.section, page: next.page };
      bump();
      host.onChange?.();
      return { verdict: 'help-page', page: state.help.page };
    };
    if (x >= 218 && x <= 228 && y >= 213 && y <= 233) return turn(-1); // prev
    if (x >= 218 && x <= 228 && y >= 291 && y <= 311) return turn(-2); // next
    // ORIGINAL-BUG P2-S08-R2-05: HelpMenu_setText @0x45f9c..0x45fb0 stores the body
    // touch rect (24,212,190,62) while MenuFrame_drawPageText draws six 16px lines
    // (the sixth at y 292..302), so a tap on the visible last line is not a page turn.
    if (helpBodyTouchAt(x, y, { policy: menuPolicy(host) })) return turn(-2); // body = next
    return { verdict: 'consume' };
  }
  if (state.quitV !== null) {
    // QuitGame_checkTouchPoint @0x45dd0: 예 (40,251,66,16) / 아니오
    // (134,251,66,16) — a tap on the far side only selects; a tap on the
    // held side confirms (key -5).
    const out = quitConfirmTapOutcome(x, y, state.quitV);
    if (out.action === 'select') {
      state.quitV = out.v;
      bump();
      host.onChange?.();
      return { verdict: 'quit-select', v: out.v };
    }
    if (out.action === 'confirm') {
      const yes = state.quitV === 1;
      state.quitV = null;
      clearTouchPoint();
      bump();
      return { verdict: 'quit-answer', intent: { type: 'quit-answer', answer: yes ? 'yes' : 'no' } };
    }
    return { verdict: 'consume' };
  }
  return { verdict: 'consume' };
}

/* SysMenu_ProcessSave @0x46514 one frame step. The host calls this once
 *  per rendered frame while the save popup stands: pending -> saving (one
 *  frame with 저장중 visible, NO save yet), saving -> done + save effect
 *  + 저장완료 popup. Returns {step, effect, popup}. */
/**
 * @param {RoP2MenuOwner} m
 * @param {boolean} [collection]
 * @returns {any}
 */
function menuAdvanceSave(m, collection = false) {
  const { state, host, bump } = m;
  const out = saveFlowTick(state.saveStep, collection);
  state.saveStep = out.step;
  if (out.effect) state.saveFailed = false; // a fresh write starts; the host marks the result
  bump();
  host.onChange?.();
  return out;
}

/* Approved ROP2-B02: SysMenu_ProcessSave @0x46514 installs the 완료 word
 *  unconditionally; the owner approved showing the failure notice instead
 *  when the write returns false. The step/ack flow is untouched. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuMarkSaveFailed(m) {
  const { state, host, bump } = m;
  state.saveFailed = true;
  bump();
  host.onChange?.();
}

/* S18-17: NetMenu_Render state 24 polls Network_CheckConnTime @0x6978c
 *  once per frame. The in-game GameMenu element draws its own Render, so
 *  the host calls this per pump frame; the cell itself advances on the
 *  paint (draw-then-increment, consumeNetManagePaint). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} [nowMs]
 * @returns {string}
 */
function menuAdvanceNetManage(m, nowMs = Date.now()) {
  const { state, host, bump } = m;
  // ORIGINAL-BUG P2-S18-17: the shipped bridge reports no radio (-1) but the connect callback only handles -10, so the in-game SMS connecting screen also waits out the strict 60 s deadline
  if (!state.netmanage || state.netmanage.netState !== 24) return 'none';
  const r = netManageConnectingTimeout(state.netmanage, nowMs);
  if (r.effect !== 'none') {
    state.netmanage = r.state;
    host.networkCadence?.(false);
    bump();
    host.onChange?.();
  }
  return r.effect;
}

/* NetMenu_Render @0x6c31c/@0x6bd48: draw the current SPR_CONN cell, then
 *  increment it (wrapping at the sprite's 4 cells). The timeout frame
 *  keeps its pre-change cell through paintConn for exactly one paint. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuConsumeNetManagePaint(m) {
  const { state } = m;
  const nm = state.netmanage;
  if (!nm) return;
  if (nm.paintConn) { state.netmanage = { ...nm, paintConn: null }; return; }
  if (nm.netState === 24) {
    const cell = Number.isInteger(nm.connCell) ? nm.connCell : 0;
    state.netmanage = { ...nm, connCell: (cell + 1) % ROP2_NETMANAGE_CONNECT_CELLS };
  }
}

/* NetMenu_HideNotify @0x6aae8: an outstanding attempt with no connected
 *  server becomes a retry immediately (state 23 for SMS) and the 5 FPS
 *  cadence returns to the menu rate. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
function menuNetworkHide(m) {
  const { state, host, bump } = m;
  if (!state.netmanage || state.netmanage.netState !== 24) return false;
  state.netmanage = { ...state.netmanage, netState: 23, paintConn: null };
  host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
function menuTouchActiveItemLeaf(m, x, y, opts = null) {
  const { state, host, itemCtx, applyItemResult } = m;
  const r = itemLeafTouch(state, x, y, resolveItemCtx(itemCtx, host, opts));
  const out = applyItemResult(r, opts);
  const verdict = (/** @type {Record<string, string>} */ ({ cancel: 'cancel', subtitle: 'subtitle', grid: 'slot', popup: 'popup-row', band: 'band', notify: 'notify', rows: 'char-row' }))[r.touch]
    ?? (r.leave && typeof r.leave === 'object' ? 'tab' : 'consume');
  return { verdict, intent: out.intent, ...(r.slot !== undefined ? { slot: r.slot } : {}), ...(r.row !== undefined ? { row: r.row } : {}), ...(out.intent?.type === 'enter-tab' ? { tab: out.intent.tab } : {}) };
}

/* One pointer tap at logical (x,y). Returns a verdict + optional intent.
 *  Leaf hit order is the native checkTouchPoint order (see header cites). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
function menuTouch(m, x, y, opts = null) {
  const { state, host, itemLeafActive, touchActiveItemLeaf, cancel, selectTab } = m;
  if (!state.open) return { verdict: 'inert' };
  if (itemLeafActive() && !state.notice) return touchActiveItemLeaf(x, y, opts);
  const gated = touchPreLeafGate(m, x, y, opts);
  if (gated) return gated;
  if (state.sub === 'char-dsc' || state.sub === 'keyword-dsc') return touchDscSub(m, x, y, opts);
  if (!state.overview && inSubtitle(x, y)) return { verdict: 'subtitle', intent: cancel(opts) };
  if (state.overview) return touchOverviewStrip(m, x, y, opts);
  const top = (state.sub || state.quick) ? -1 : topTabAt(x, y);
  if (top >= 0) return handleTopTabTouch({ state, host, top, selectTab, opts });
  if (state.sub === 'char-info' || state.installed === 1) return touchCharOrProfileLeaf(m, x, y, opts);
  if (state.installed === 2) return touchKeywordLeaf(m, x, y, opts);
  if (state.installed === 4 || state.installed === 5) return touchOptOrSysLeaf(m, x, y, opts);
  return { verdict: 'consume' };
}

/* Softkey/keyboard dispatch with native key codes (GameFrame_KeyProc,
 *  MenuFrame_isOkKey 0x6132c: OK=-5/'5', CANCEL=-16, UP/DOWN/LEFT/RIGHT). */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
function menuKey(m, code, opts = null) {
  const { state } = m;
  if (!state.open) return { verdict: 'inert' };
  if (state.netmanage) return keyMenuNetManage(m, code, opts);
  const subLeafResult = keyMenuSaveOrSubLeaf(m, code, opts);
  if (subLeafResult) return subLeafResult;
  const navResult = keyMenuNavOrTab(m, code, opts);
  if (navResult) return navResult;
  if (code === 'up' || code === 'down' || code === 'left' || code === 'right') return keyMenuDirection(m, code, opts);
  return { verdict: 'consume' };
}

/* Does the installed element's key table route '1'/'3' to
 *  GameMenu_LeftRight? (see key()). ItemPop / popup messages / the
 *  CharSelMenu transfer list / QuitGame / HelpMenu own the keys with
 *  tables that have no such row. The SysMenu save popup is handled by
 *  selectTab's own KeyPressForSave gate. */
/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {boolean}
 */
function menuLeafTabKeyLive(m, opts = null) {
  const { state, host } = m;
  return resolveLeafTabKeyLive(state, menuPolicy(host, opts));
}

/* Tab-change keys from the leaf input tables ('1' LEFT tab, '3' RIGHT tab). */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} dir
 * @returns {number}
 */
function menuTabStep(m, dir) {
  const { state, selectTab } = m;
  selectTab(state.tab + (dir === 'left' ? -1 : 1));
  return state.tab;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} text
 * @param {Record<string, any>} [meta]
 * @returns {void}
 */
function menuShowNotice(m, text, meta = {}) {
  const { state, host, bump } = m;
  state.notice = { text, ...meta };
  m.pendingTouch = null;
  bump();
  host.onChange?.();
}

/**
 * @param {RoP2MenuOwner} m
 * @param {{ transferDisabled?: boolean, inGame?: boolean, kwAccess?: any[] }} [options]
 * @returns {void}
 */
function menuSyncExternal(m, { transferDisabled, inGame, kwAccess } = {}) {
  const { state, bump } = m;
  if (transferDisabled !== undefined) state.transferDisabled = Boolean(transferDisabled);
  if (inGame !== undefined && state.inGame !== Boolean(inGame)) {
    state.inGame = Boolean(inGame);
    state.kwList = null;
  }
  if (Array.isArray(kwAccess)) state.kwAccess = kwAccess.slice();
  bump();
}

/* GameFrame_ReleaseRes @0x44c70/@0x44c80 (LoadFrame lw5 @0x5b740) ->
 *  GameMenu_ReleaseRes @0x4a0e4, then GameFrame_loadRes @0x44cfc (lw3 @0x5b7e0
 *  -> GameFrame_changeLoadRes @0x44c2c) -> GameMenu_LoadRes @0x4a17c reloads
 *  s/SPR_GM_T through SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *  0x72a18-0x72a20 stores zero to the sprite frame byte (sprite+0x38 =
 *  _cSprGMenu+0x40). The in-game subtitle counter therefore restarts at frame
 *  0 when a run's resources load (new/continue); ordinary menu open/close and
 *  tab changes inside the same run never touch the loaded sprite (S11-04,
 *  S08-06). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function menuResetAnim(m) {
  const { state, bump } = m;
  state.anim = 0;
  bump();
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [resolvedCell]
 * @returns {void}
 */
function menuStepAnim(m, resolvedCell) {
  const { state } = m;
  if (resolvedCell !== undefined && resolvedCell !== null) {
    state.anim = (resolvedCell + 1) & 0xff;
  } else {
    // Native GameMenu_drawTitleIcon 0x47b18 / drawSubMenuTitle 0x46eac:
    // SP_drawSprite clamps request > maxFrame (15 for GM_T) to 0, caller stores return + 1.
    const resolved = (state.anim < 0 || state.anim > 15) ? 0 : state.anim;
    state.anim = (resolved + 1) & 0xff;
  }
}

/* The element Render prologue, run before every menu frame is drawn:
 *  KeywordMenu_Render @0x5a84c-0x5a858 (`ldrb; cmp #0; movne #0; strbne`)
 *  clears _keyWordTab before drawBg reads it — the strip focus a grid UP
 *  sets (@0x5ae34) never survives to a drawn frame.
 *  GameMenu_drawSubMenuTitle @0x46e28: sprite cell advances on each rendered frame. */
/**
 * @param {RoP2MenuOwner} m
 * @param {{ scheduled?: boolean }} [options]
 * @param {any} [opts]
 * @returns {void}
 */
function menuBeginRender(m, { scheduled = true } = {}, opts = null) {
  const { state, host, hfPen } = m;
  // ORIGINAL-BUG P2-S10-11: KeywordMenu_Render @0x5a84c clears _keyWordTab on every render, limiting category focus to the window between frames
  // ORIGINAL-BUG P2-S12-R2-02: KeywordMenu_Render @0x5a84c-0x5a858 unconditionally clears _keyWordTab before KeywordMenu_drawBg @0x5a87c on every render
  if (
    state.open && !state.overview && state.installed === 2 && !state.sub && state.kwTab
    && !applyRoP2Patch(menuPolicy(host, opts), 'ROP2-B20', 'KeywordMenu_Render:preserve-tab-focus', { tab: state.tab })
  ) {
    state.kwTab = 0;
  }
  if (state.open && !state.overview && state.installed === 4 && !state.netmanage && scheduled) {
    state.renderedSel = state.sel;
    const pen = state.sel === 7 ? '#ffffff' : '#4c4c4c';
    hfPen.color = pen;
    state.livePen = pen;
  }
}

/* MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
 *  overwriting any pending point whose X is positive. */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function menuSetTouchPoint(m, x, y) {
  if (m.pendingTouch && m.pendingTouch.x > 0) return false;
  m.pendingTouch = { x: Math.round(x), y: Math.round(y) };
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuGetTouchPoint(m) {
  return m.pendingTouch;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuConsumeTouchPoint(m) {
  const pt = m.pendingTouch;
  m.pendingTouch = null;
  return pt;
}

/* Render tail input phase (e.g. HelpMenu_Render @0x485d8: 0x4876c-0x48788
 *  tests pending touch and calls HelpMenu_checkTouchPoint after drawing). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {any}
 */
function menuEndRender(m) {
  const { state, consumeTouchPoint, touch } = m;
  if (!state.open) return null;
  const pt = consumeTouchPoint();
  if (!pt) return null;
  return touch(pt.x, pt.y);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
function initMenuContext(m) {
  const { host, hfPen } = m;
  m.bump = () => menuBump(m);
  m.getActivePen = typeof host.getActivePen === 'function' ? host.getActivePen : () => hfPen.color;
  m.clearTouchPoint = () => menuClearTouchPoint(m);
  m.selectToggle = () => menuSelectToggle(m);
  m.exitSub = () => menuExitSub(m);
  m.cursorMoveTab = (/** @type {number} */ t) => menuCursorMoveTab(m, t);
  m.itemCtx = createMenuItemCtx(m);
  m.syncItemViews = () => menuSyncItemViews(m);
  m.itemLeafActive = () => menuItemLeafActive(m);
  m.applyItemResult = (/** @type {any} */ r, /** @type {any} */ opts = null) => menuApplyItemResult(m, r, opts);
  m.itemKey = (/** @type {any} */ code, /** @type {any} */ opts = null) => menuItemKey(m, code, opts);
  m.applyNetManageResult = (/** @type {any} */ r) => applyRoP2NetManageResult(m, r);
  m.netManagePaintPen = (scheduled = true) => menuNetManagePaintPen(m, scheduled);
  m.snapshot = () => menuSnapshot(m);
  m.kwOn = (/** @type {any} */ id) => menuKwOn(m, id);
  m.hasKwSwitchSource = () => menuHasKwSwitchSource(m);
  m.buildKwList = (/** @type {number} */ cat) => menuBuildKwList(m, cat);
  m.countEnableKeywords = (/** @type {number} */ cat) => menuCountEnableKeywords(m, cat);
  m.initKwList = (/** @type {number} */ cat) => menuInitKwList(m, cat);
  m.kwIds = (/** @type {number} */ cat) => menuKwIds(m, cat);
  m.kwEnterList = () => menuKwEnterList(m);
  m.keywordTotal = (/** @type {number} */ cat) => menuKeywordTotal(m, cat);
  m.charRoster = () => menuCharRoster(m);
  m.elemForTab = () => menuElemForTab(m);
  m.profileIds = (/** @type {any} */ charId) => menuProfileIds(m, charId);
  m.profileElem = () => menuProfileElem(m);
  m.kwImgIdx = () => menuKwImgIdx(m);
  m.kwImgKey = () => menuKwImgKey(m);
  m.dscTouchPage = (/** @type {number} */ x, /** @type {number} */ y) => menuDscTouchPage(m, x, y);
  m.takeDscIntent = () => menuTakeDscIntent(m);
  m.charDscPageCount = () => menuCharDscPageCount(m);
  m.dscPageCount = () => menuDscPageCount(m);
  m.open = (/** @type {number} */ tab = -1, /** @type {any} */ opts) => menuOpen(m, tab, opts);
  m.close = (/** @type {any} */ opts = null) => menuClose(m, opts);
  m.selectTab = (/** @type {number} */ tab, /** @type {any} */ opts = null) => menuSelectTab(m, tab, opts);
  m.move = (/** @type {string} */ dir, /** @type {any} */ opts = null) => menuMove(m, dir, opts);
  m.confirm = (/** @type {any} */ opts = null) => menuConfirm(m, opts);
  m.cancel = (/** @type {any} */ opts = null) => menuCancel(m, opts);
  m.touchSysOverlay = (/** @type {number} */ x, /** @type {number} */ y) => menuTouchSysOverlay(m, x, y);
  m.advanceSave = (collection = false) => menuAdvanceSave(m, collection);
  m.markSaveFailed = () => menuMarkSaveFailed(m);
  m.advanceNetManage = (nowMs = Date.now()) => menuAdvanceNetManage(m, nowMs);
  m.consumeNetManagePaint = () => menuConsumeNetManagePaint(m);
  m.networkHide = () => menuNetworkHide(m);
  m.touchActiveItemLeaf = (/** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ opts = null) => menuTouchActiveItemLeaf(m, x, y, opts);
  m.touch = (/** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ opts = null) => menuTouch(m, x, y, opts);
  m.key = (/** @type {any} */ code, /** @type {any} */ opts = null) => menuKey(m, code, opts);
  m.leafTabKeyLive = (/** @type {any} */ opts = null) => menuLeafTabKeyLive(m, opts);
  m.tabStep = (/** @type {string} */ dir) => menuTabStep(m, dir);
  m.showNotice = (/** @type {string} */ text, /** @type {Record<string, any>} */ meta = {}) => menuShowNotice(m, text, meta);
  m.syncExternal = (/** @type {Record<string, any>} */ arg = {}) => menuSyncExternal(m, arg);
  m.resetAnim = () => menuResetAnim(m);
  m.stepAnim = (/** @type {number | undefined} */ resolvedCell) => menuStepAnim(m, resolvedCell);
  m.beginRender = (/** @type {Record<string, any>} */ arg = {}, /** @type {any} */ opts = null) => menuBeginRender(m, arg, opts);
  m.setTouchPoint = (/** @type {number} */ x, /** @type {number} */ y) => menuSetTouchPoint(m, x, y);
  m.getTouchPoint = () => menuGetTouchPoint(m);
  m.consumeTouchPoint = () => menuConsumeTouchPoint(m);
  m.endRender = () => menuEndRender(m);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
function buildMenuApi(m) {
  const { state, hfPen, getActivePen } = m;
  return {
    state, snapshot: m.snapshot, isOpen: () => state.open,
    hfPen,
    getActivePen,
    // True while the host still holds menu keys of the current interval in its
    // async queue; a scheduled frame painted then is not a native Render
    // boundary (native consumes every arrived key BEFORE timerCB renders).
    // The app keydown queue maintains it; the menu state machine never reads it.
    keyBatchOpen: false,
    netManagePaintPen: m.netManagePaintPen,
    open: m.open, close: m.close, selectTab: m.selectTab, move: m.move, confirm: m.confirm, cancel: m.cancel, touch: m.touch, key: m.key, tabStep: m.tabStep,
    showNotice: m.showNotice, syncExternal: m.syncExternal, stepAnim: m.stepAnim, resetAnim: m.resetAnim, bump: m.bump, advanceSave: m.advanceSave, beginRender: m.beginRender,
    advanceNetManage: m.advanceNetManage, consumeNetManagePaint: m.consumeNetManagePaint, networkHide: m.networkHide,
    endRender: m.endRender, setTouchPoint: m.setTouchPoint, getTouchPoint: m.getTouchPoint, consumeTouchPoint: m.consumeTouchPoint, markSaveFailed: m.markSaveFailed,
    resetResourcePhase: m.resetAnim,
    topTabAt, stripTabAt, slotAt, popupRowAt, inCancel, inSubtitle,
    keywordCatAt, keywordCellAt, charRowAt, profileCellAt, dscArrowAt,
  };
}

/**
 * @param {RoP2MenuHost} [host]
 * @returns {Record<string, any>}
 */
export function createRoP2NativeMenu(host = {}) {
  const state = createInitialMenuState();
  // The ONE global HF pen word (HF_SetColor @0x52c50 stores it; HF_Initialize
  // @0x53074..@0x53078 seeds 0xffffff). The production host shares this object
  // with the pack-2 title adapter (hostCtx.hfPen), so the pen a rendered
  // in-game frame leaves survives the quit-to-title handoff instead of a
  // title-only cache going stale across gameplay.
  const hfPen = (host.hfPen && typeof host.hfPen === 'object') ? host.hfPen : { color: '#ffffff' };
  if (typeof hfPen.color !== 'string') hfPen.color = '#ffffff';
  const m = {
    state, host, hfPen,
    pendingTouch: null, kwListCat: null, lastTransferMode: false,
  };
  initMenuContext(m);
  itemLeafInit(state, { fresh: true });
  return buildMenuApi(m);
}

/* CharInfoMenu_drawBg @0x2ee84 portrait action (the host computes it and
 *  passes extra.charAction; the painter defaults to 22 without one): 23 iff
 *  in-game and `getSwitchChar(charId) == 2` (@0x2eec4-0x2eecc), else 22
 *  (@0x2eed4); chars 0/4 with `getSwitchShowHero(charId) == 0` overwrite 24
 *  (@0x2eee8-0x2eeec → @0x2f3fc-0x2f404, so 24 wins over 23). `showHero` is
 *  the resolved getSwitchShowHero byte for the char (bank[id==4] @0x40c14);
 *  chars outside 0/4 never take the 24 arm. The hub is always 22 except the
 *  24 arm (no _bInGame gate on that path). */
/**
 * @param {{ inGame?: boolean, charId?: number, switchChar?: number, showHero?: number }} [action]
 * @returns {number}
 */
export function roP2ProfilePortraitAction({ inGame = false, charId = 0, switchChar = 0, showHero = 0 } = {}) {
  let action = 22;
  if (inGame === true && switchChar === 2) action = 23;
  if ((charId === 0 || charId === 4) && showHero === 0) action = 24;
  return action;
}

const ROP2_MENU_SYNC_ACTION_TYPES = new Set([
  'ack-notice', 'close-popup', 'close-sub', 'cancel-combine',
  'cancel-transfer', 'kw-focus-grid', 'to-overview', 'enter-tab',
]);

/**
 * @param {any} intent
 * @returns {any}
 */
function resolveRoP2MenuActionFacade(intent) {
  switch (intent.type) {
    case 'use':
      // ItemPop_select case 0 0x5896c tails GameMenu_Close 0x49940.
      return { op: 'facade', facade: 'selectUseSlot', args: [intent.slot], closeMenu: true };
    case 'combine':
      // ItemPop_setMergedItem @0x57300 emits NO notify tail (the VM matches:
      // no popup/sound on merge) — so the menu layer carries no merge
      // notice either (the old noticeText is dropped to complete U9).
      return { op: 'facade', facade: 'combineSlots', args: [intent.held, intent.partner] };
    case 'disassemble':
      return { op: 'facade', facade: 'disassembleSlot', args: [intent.slot] };
    case 'opt-cycle':
      // In-game OptMenu L/R + cursor-row tap (OptMenu_keyLR @0x46970): the
      // host runs cycleOption + setRoP2Options + the setValue reader
      // dispatch, then repaints (same reducer as the title overlay).
      return { op: 'facade', facade: 'cycleOption', args: [intent.row, intent.direction] };
    case 'transfer-char':
      // native GameData_initUseData 0x41fd0 arms _useData for the picked
      // slot before CharSelMenu; the host replays it as selectUseSlot +
      // charMenuSelect (useData actor divert), then closes the menu.
      return { op: 'facade', facade: 'transferItem', args: [intent.slot ?? null, intent.charId ?? null], closeMenu: true };
    case 'exit-root':
      // S06-26: NetMenu state 6 CLR / state 23 OK (NetMenu_clearKey @0x6c900-0x6c918
      // / NetMenu_KeyPressed @0x6ce48-0x6ce54) calls FreeRes + MenuFrame_OnMsgOpen(1),
      // returning from in-game GameFrame to the main menu without QuitGame side-effects.
      return { op: 'facade', facade: 'netmanageHandoff' };
    case 'netmanage-handoff':
      // NetMenu_select @0x6cac4: state 6 OK with SMS count <= 2 calls
      // MenuFrame_Initialize(1) -> sets _bInGame = 0, then NetMenu_OnStateMsgOpen(1, 20)
      // mounting state 20 on the main menu without QuitGame side-effects.
      return { op: 'facade', facade: 'netmanageHandoff', targetNetState: intent.targetState ?? 20 };
    case 'keyword-view':
      return { op: 'facade', facade: 'keywordView', args: [intent.cat, intent.index] };
    default:
      return null;
  }
}

/**
 * @param {any} intent
 * @returns {any}
 */
function resolveRoP2MenuActionSync(intent) {
  switch (intent.type) {
    case 'open-char-info':
      // The profile leaf is owned by the menu renderer (no facade verb); the
      // host only needs to repaint.
      return { op: 'sync' };
    case 'open-char-dsc':
      // CharDscMenu_selectInfo @0x2e848: setSwitchProfileRead (2 → 3).
      return { op: 'sync', markProfileRead: intent.profileId };
    case 'open-keyword-dsc':
      // Detail page renders from the catalog; the read-mark (switch 2 -> 3,
      // KeywordDscMenu_selectKeyword 0x58fa4) is a host hook via this intent.
      return { op: 'sync', markKeywordRead: intent.kwId };
    case 'transfer-blocked':
      return { op: 'sync' };
    case 'save-ack':
      // The 저장완료 popup acknowledged (SysMenu select(1) = close).
      return { op: 'sync' };
    default:
      return null;
  }
}

/**
 * @param {any} intent
 * @param {RoP2MenuCtx} ctx
 * @returns {any}
 */
function resolveRoP2MenuActionSpecial(intent, ctx) {
  switch (intent.type) {
    case 'combine-arm':
      return { op: 'notify', text: ctx.pickCombineText ?? null, mergeFirst: intent.slot };
    case 'enter-transfer-char':
      return { op: 'retain' };
    case 'opt-row':
      // SysMenu_select @0x49990: row 0 closes (resume), row 1 runs the
      // two-phase 저장중 popup (the host drives advanceSave frames), row 2
      // opens the HelpMenu surface (menu-owned), row 3 asks 예/아니오
      // (menu-owned confirm, default 아니오).
      if (intent.row === 'save') return { op: 'facade', facade: 'saveProfile' };
      if (intent.row === 'help') return { op: 'facade', facade: 'help' };
      if (intent.row === 'quit') return { op: 'facade', facade: 'quit' };
      return { op: 'facade', facade: 'resume', closeMenu: true };
    case 'quit-answer':
      // QuitGame OK: 아니오 stays on the sys leaf; 예 raises the MAIN MENU
      // handoff (_isMustRead + SM_ReleaseBgSnd + LoadFrame_setLoadWhat(5)
      // @0x46354 — the host executes it as quitToMenu).
      if (intent.answer === 'yes') return { op: 'facade', facade: 'quitToMenu', loadWhat: 5 };
      return { op: 'sync' };
    default:
      return null;
  }
}

/* Host intent → facade plan (pure; mirrors RoP1 resolveMenuAction). */
/**
 * @param {any} intent
 * @param {RoP2MenuCtx} [ctx]
 * @returns {RoP2MenuActionPlan}
 */
export function resolveRoP2MenuAction(intent, ctx = {}) {
  if (!intent) return { op: 'none' };
  const special = resolveRoP2MenuActionSpecial(intent, ctx);
  if (special) return special;
  const facade = resolveRoP2MenuActionFacade(intent);
  if (facade) return facade;
  const sync = resolveRoP2MenuActionSync(intent);
  if (sync) return sync;
  if (ROP2_MENU_SYNC_ACTION_TYPES.has(intent.type)) return { op: 'sync' };
  return { op: 'none' };
}
