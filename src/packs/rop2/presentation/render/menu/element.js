// @ts-check
/* RoP2 menu — split module: element.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { rop2HfGetWidth } from '../text.js';
import { getRoP2Text, enabledKeywordIds } from '../../../domain/data/catalogs.js';
import { orderInGameKeywordIds } from '../../../application/collection.js';

import { ROP2_TEXT_BANK_TGM } from './geometry.js';
/** Text_getText(bank, id) over content.json banks (0x75c38 semantics). */
/**
 * @param {any} content
 * @param {number} bank
 * @param {number} id
 * @returns {any}
 */
export function rop2Text(content, bank, id) {
  return getRoP2Text(content, bank, id);
}

/** T_GM (bank 1) lookup — host-compatible shim (app.js notices use it). */
/**
 * @param {any} content
 * @param {number} id
 * @returns {any}
 */
export function rop2MenuText(content, id) {
  return rop2Text(content, ROP2_TEXT_BANK_TGM, id);
}

/* HF_GetWidth @0x524dc / HF_GetWidth2 @0x523cc anchor width over real glyph advances + initial 1 unit. */
/**
 * @param {string} text
 * @returns {number}
 */
export function hfWidth(text) {
  return rop2HfGetWidth(text);
}

/** HF_DrawTextAnchorH 0x55f00 anchor: 1 = CENTER (x - w/2), 2 = RIGHT
 *  (x - w), anything else = LEFT. */
/**
 * @param {number} x
 * @param {string} text
 * @param {number} anchor
 * @returns {number}
 */
export function hfAnchorX(x, text, anchor) {
  if (anchor === 1) return x - (hfWidth(text) >> 1);
  if (anchor === 2) return x - hfWidth(text);
  return x;
}

/**
 * MenuFrame element record (setSelMenu 0x61350 — 22 bytes: [0]sel [1]total
 * [2]rowsPerPage [3]cols [4]perPage [5]pageCount, [0xa]x [0xc]y [0xe]cellW
 * [0x10]cellH) + the paging math every paged leaf shares. `sel` is the GLOBAL
 * entry index.
 */
export function createMenuElement({ total = 0, rowsPerPage = 1, cols = 1, perPage = 0, x = 0, y = 0, cellW = 0, cellH = 0 } = {}) {
  const elem = { sel: 0, total, rowsPerPage, cols, perPage, pageCount: 1, x, y, cellW, cellH };
  setMenuPage(elem, perPage > 0 ? perPage : rowsPerPage * cols);
  return elem;
}
/** MenuFrame_setPage 0x61508: perPage = n, pageCount = floor((total-1)/n)+1. */
/**
 * @param {Record<string, any>} elem
 * @param {number} n
 * @returns {Record<string, any>}
 */
export function setMenuPage(elem, n) {
  elem.perPage = n;
  elem.pageCount = n > 0 && elem.total > 0 ? Math.floor((elem.total - 1) / n) + 1 : 1;
  return elem;
}
/** MenuFrame_getCurPage 0x6152c. */
/**
 * @param {Record<string, any>} elem
 * @returns {number}
 */
export function menuCurPage(elem) {
  return elem.perPage <= 1 ? 1 : Math.floor(elem.sel / elem.perPage) + 1;
}
/** MenuFrame_getStartIdxPage 0x6176c. */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuStartIdx(elem, page = menuCurPage(elem)) {
  return (page - 1) * elem.perPage;
}
/* Entries the page renders (getLinePerPage's n @0x61560..0x61584). */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuEntriesOnPage(elem, page = menuCurPage(elem)) {
  if (elem.total === 0) return 0;
  return elem.pageCount > page ? elem.perPage : ((elem.total - 1) % elem.perPage) + 1;
}
/** MenuFrame_getLinePerPage 0x6155c: rows on the current page. */
/**
 * @param {Record<string, any>} elem
 * @param {number} [page]
 * @returns {number}
 */
export function menuLinePerPage(elem, page = menuCurPage(elem)) {
  return Math.floor((elem.cols - 1 + menuEntriesOnPage(elem, page)) / elem.cols);
}
/** MenuFrame_getMaxLine 0x615ac. */
/**
 * @param {Record<string, any>} elem
 * @returns {number}
 */
export function menuMaxLine(elem) {
  return Math.floor((elem.total + elem.cols - 1) / elem.cols);
}
/** MenuFrame_shiftRow 0x615d0 (keyUpDown 0x616e0 maps UP->up, DOWN->down). */
/**
 * @param {Record<string, any>} elem
 * @param {string} dir
 * @returns {number}
 */
export function menuShiftRow(elem, dir) {
  const cols = elem.cols;
  const maxLine = menuMaxLine(elem);
  if (dir === 'up') {
    if (elem.sel >= cols) elem.sel -= cols;
    else {
      elem.sel += cols * (maxLine - 1);
      if (elem.sel >= elem.total) elem.sel = elem.total - 1;
    }
  } else {
    if (elem.total - cols > elem.sel) elem.sel += cols;
    else {
      elem.sel -= cols * (maxLine - 1);
      if (elem.sel < 0) elem.sel = elem.total - 1;
    }
  }
  if (elem.sel < 0) elem.sel = 0;
  if (elem.total > 0 && elem.sel >= elem.total) elem.sel = elem.total - 1;
  return elem.sel;
}
/** MenuFrame_shiftCurSel3 0x6126c / keyLeftRight 0x612f4. */
/**
 * @param {Record<string, any>} elem
 * @param {string} dir
 * @returns {number}
 */
export function menuShiftCurSel(elem, dir) {
  if (elem.total <= 0) return elem.sel;
  elem.sel = dir === 'left'
    ? (elem.sel - 1 + elem.total) % elem.total
    : (elem.sel + 1) % elem.total;
  return elem.sel;
}

/** In-game keyword list (KeywordMenu_init 0x5a4d8: `_bInGame != 0` totals
 *  `GameData_getCountEnableKeywordType`, `_bInGame == 0` totals
 *  `GameData_getCountAllKeywordType`). In-game REQUIRES the enabled predicate
 *  (nonzero switch per getKeywordType passes 1/2/3) — without one the list
 *  fails closed to empty, because an over-permissive gate IS the pack-2
 *  spoiler defect. Out-of-game lists all (extra.kwEnabled or null). Paging
 *  recomputes from this gated total via createMenuElement (setPage 0x61508). */
/**
 * @param {MenuExtra} [extra]
 * @returns {any}
 */
function keywordListPredicate(extra = {}) {
  const pred = typeof extra.kwEnabled === 'function' ? extra.kwEnabled : null;
  if (extra.inGame === true) return pred ?? (() => false);
  return pred;
}

/* The in-game keyword list in native `_enAbledKeywordIdx` order ([sw1
 *  desc][sw2 desc][sw3 desc] @0x41f8c/@0x41ed4) when exact per-entry switch
 *  states ride along (extra.kwSwitch function|Map); otherwise the catalog
 *  order (hub @0x41e44, and degraded hosts without state reads). The list
 *  and the detail page share this order so the cursor positions agree. */
/**
 * @param {any} content
 * @param {number} cat
 * @param {MenuExtra} [extra]
 * @returns {any[]}
 */
function keywordListIds(content, cat, extra = {}) {
  const ids = enabledKeywordIds(content, cat, keywordListPredicate(extra));
  if (extra.inGame === true && (typeof extra.kwSwitch === 'function' || extra.kwSwitch instanceof Map)) {
    return orderInGameKeywordIds(ids, switchResolver(extra.kwSwitch, null, 0));
  }
  return ids;
}

/** Resolve a per-entry native switch value (0 unseen / 1 heard / 2 new / 3
 *  read). extra.kwSwitch|profileSwitch may be a function or Map; else fall
 *  back to the host `seen` set; else 0. */
/**
 * @param {any} switchMap
 * @param {any} seen
 * @param {number} [fallback]
 * @returns {(id: number) => number}
 */
function switchResolver(switchMap, seen, fallback = 0) {
  if (typeof switchMap === 'function') return (id) => { const v = switchMap(id); return Number.isInteger(v) ? v : fallback; };
  if (switchMap instanceof Map) return (id) => { const v = switchMap.get(id); return Number.isInteger(v) ? v : fallback; };
  if (seen instanceof Set) return (id) => (seen.has(id) ? fallback : 0);
  return () => fallback;
}

/**
 * The bag is the u8 type table (Item_insertItem at 0x56ee0 `and #0xff`).
 * @param {any} t raw slot value
 * @returns {number} the item type, or -1 for the empty slot
 */
function itemSlotType(t) {
  return Number.isInteger(t) && t !== -1 ? t & 0xff : -1;
}

export { itemSlotType, switchResolver, keywordListIds };
