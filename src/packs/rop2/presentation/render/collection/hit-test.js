// @ts-check
/* RoP2 collection — split module: hit-test.js. See ../collection.js facade for the full native-source notes. */

import { pointInZoneRoP2 } from '../title.js';
import { ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY } from '../menu.js';

import {
  ROP2_COLLECTION_ENDMENU,
  ROP2_COLLECTION_GALLERY,
  ROP2_SUBTITLE_ZONE,
  ROP2_COLLECTION_DSC,
  ROP2_COLLECTION_MAIN,
  ROP2_DETAIL_TOUCH,
} from './geometry.js';
/**
 * @param {number} x
 * @param {number} y
 * @param {number} count
 * @returns {number}
 */
export function collectionGalleryRowAt(x, y, count) {
  const n = Math.min(count, ROP2_COLLECTION_GALLERY.rowsPerPage);
  for (let i = 0; i < n; i += 1) {
    if (pointInZoneRoP2(x, y, {
      x: ROP2_COLLECTION_GALLERY.zone.x,
      y: ROP2_COLLECTION_GALLERY.y0 + i * ROP2_COLLECTION_GALLERY.step,
      w: ROP2_COLLECTION_GALLERY.zone.w,
      h: ROP2_COLLECTION_GALLERY.zone.h,
    })) return i;
  }
  return -1;
}

/** LEGACY page window (INVENTED — native EndMenu shows all 30 at once). */
/**
 * @param {number} cursor
 * @param {number} total
 * @returns {{page:number,pages:number,start:number,per:number}}
 */
export function collectionGalleryWindow(cursor, total) {
  const per = ROP2_COLLECTION_GALLERY.rowsPerPage;
  const page = Math.floor(cursor / per);
  const start = page * per;
  const pages = Math.max(1, Math.ceil(total / per));
  return Object.freeze({ page, pages, start, per });
}

/* ------------------------------------------------------------------ */
/* NATIVE hit tests                                                    */
/* ------------------------------------------------------------------ */

/* Hub row scan (@0x73c04): y=236+25i, x/w selection-dependent, h=16
 *  inclusive (@0x73c8c), scanned first-to-last with last-wins on overlap
 *  (b @0x73cb8 back into the loop); 25 pitch vs 16 height = 9px dead gaps.
 *  `sel` is the current cursor (its row uses the selected zone). */
/**
 * @param {number} x
 * @param {number} y
 * @param {number} [sel]
 * @returns {number}
 */
export function collectionMainRowAt(x, y, sel = 0) {
  let hit = -1;
  for (let i = 0; i < ROP2_COLLECTION_MAIN.count; i += 1) {
    const s = i === sel;
    if (pointInZoneRoP2(x, y, {
      x: s ? ROP2_COLLECTION_MAIN.zone.xSelected : ROP2_COLLECTION_MAIN.zone.xUnselected,
      y: ROP2_COLLECTION_MAIN.rowYs[i],
      w: s ? ROP2_COLLECTION_MAIN.zone.wSelected : ROP2_COLLECTION_MAIN.zone.wUnselected,
      h: ROP2_COLLECTION_MAIN.zone.h,
    })) hit = i;
  }
  return hit;
}

/* EndMenu cell hit via ProcessTouchTable(26,167,24,23) (@0x73474-94):
 *  21x21 cells at pitch 24/23, ids row-major, valid 0..29 (30 cells). */
/**
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
export function collectionEndCellAt(x, y) {
  const g = ROP2_COLLECTION_ENDMENU;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  const col = Math.floor((x - g.x0) / g.pitchX);
  const row = Math.floor((y - g.y0) / g.pitchY);
  if (col < 0 || col >= g.cols || row < 0 || row >= g.rows) return -1;
  const dx = (x - g.x0) - col * g.pitchX;
  const dy = (y - g.y0) - row * g.pitchY;
  if (dx > g.cell || dy > g.cell) return -1; // pitch gutters (pitch 24/23 vs cell 21)
  const id = row * g.cols + col;
  return id < g.total ? id : -1; // grid capacity 32, population 30
}

/* Subtitle tap (GameMenu_selectSubTitle @0x45d58): (0,106,240,16) → back.
 *  Tested by every child/detail touch handler; never by hub main. */
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function collectionSubtitleTap(x, y) {
  return pointInZoneRoP2(x, y, ROP2_SUBTITLE_ZONE);
}

/* Paged grid cell hit (ProcessTouchTable @0x618d8 shape): 21x21 icon cells
 *  at (x0,y0) pitch 24/23, `cols` columns, `perPage` entries per page, `total`
 *  entries overall. Taps on pitch gutters, past the page, or on empty
 *  last-page slots return -1 (the bounds arms @0x61a44-90); otherwise the
 *  GLOBAL entry index (pageStart + row*cols + col). Two-tap activate
 *  (same-cell re-tap synthesises OK @0x61ad8) is the adapter's job. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} grid
 * @param {number} grid.x0
 * @param {number} grid.y0
 * @param {number} grid.cols
 * @param {number} grid.perPage
 * @param {number} grid.total
 * @param {number} [grid.page]
 * @returns {number}
 */
function collectionGridCellAt(x, y, {
  x0, y0, cols, perPage, total, page = 0,
} = /** @type {any} */ ({})) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  if (!Number.isInteger(cols) || cols <= 0 || !Number.isInteger(perPage) || perPage <= 0) return -1;
  if (!Number.isInteger(total) || total < 0 || !Number.isInteger(page) || page < 0) return -1;
  const col = Math.floor((x - x0) / 24);
  const row = Math.floor((y - y0) / 23);
  if (col < 0 || col >= cols || row < 0) return -1;
  const dx = (x - x0) - col * 24;
  const dy = (y - y0) - row * 23;
  if (dx > 21 || dy > 21) return -1;
  const onPage = row * cols + col;
  if (onPage >= perPage) return -1;
  const global = page * perPage + onPage;
  return global < total ? global : -1;
}

/** Keyword-list cell: 8-col paged grid (26,167,32/page) over the type total. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} opts
 * @param {number} opts.total
 * @param {number} [opts.page]
 * @returns {number}
 */
export function collectionKeywordCellAt(x, y, { total, page = 0 } = /** @type {any} */ ({})) {
  const g = ROP2_MENU_GEOMETRY.keyword.cells;
  const leaf = ROP2_LEAF_GEOMETRY.keyword;
  return collectionGridCellAt(x, y, {
    x0: g.x0, y0: g.y0, cols: leaf.cols, perPage: leaf.perPage,
    total: Number.isInteger(total) ? total : 0, page,
  });
}

/** Profile-grid cell: 5-col paged grid (21,248,10/page) over the enabled ids. */
/**
 * @param {number} x
 * @param {number} y
 * @param {object} opts
 * @param {number} opts.total
 * @param {number} [opts.page]
 * @returns {number}
 */
export function collectionProfileCellAt(x, y, { total, page = 0 } = /** @type {any} */ ({})) {
  const g = ROP2_LEAF_GEOMETRY.profile.grid;
  return collectionGridCellAt(x, y, {
    x0: g.x0, y0: g.y0, cols: g.cols, perPage: g.perPage,
    total: Number.isInteger(total) ? total : 0, page,
  });
}

/* Detail tap routing (KeywordDsc_checkTouchPoint @0x58dd4 order, shared by
 *  EndDsc @0x73394 / CharDsc @0x2e738): when pages > 1 the body rect pages
 *  down, the scroll-up zone pages up and the scroll-down zone pages down
 *  (touchPageText @0x61e60, body first); then the 20x20 arrow zones step the
 *  ENTRY (selectLeftRight @0x58d0c, live even on one page); then the subtitle
 *  zone backs out. Returns 'page-down' | 'page-up' | 'prev-entry' |
 *  'next-entry' | 'back' | 'none'. */
/**
 * @param {number} x
 * @param {number} y
 * @param {{pages?:number}} [opts]
 * @returns {string}
 */
export function collectionDetailTouch(x, y, { pages = 1 } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 'none';
  const t = ROP2_DETAIL_TOUCH;
  const body = ROP2_COLLECTION_DSC.body;
  if (pages > 1) {
    if (pointInZoneRoP2(x, y, { x: body.x, y: body.y, w: body.w, h: body.h })) return 'page-down';
    if (pointInZoneRoP2(x, y, t.scrollUp)) return 'page-up';
    if (pointInZoneRoP2(x, y, t.scrollDown)) return 'page-down';
  }
  if (pointInZoneRoP2(x, y, t.arrowL)) return 'prev-entry';
  if (pointInZoneRoP2(x, y, t.arrowR)) return 'next-entry';
  if (collectionSubtitleTap(x, y)) return 'back';
  // MenuFrame_selectClear @0x61c28: bottom strip (0,391,240,9) or corner (190,370,50,30)
  if ((x >= 0 && x <= 240 && y >= 391 && y <= 400) || (x >= 190 && x <= 240 && y >= 370 && y <= 400)) return 'back';
  return 'none';
}

/* CharInfo portrait action (CharInfoMenu_drawBg @0x2ee84): 22 normally;
 *  23 when in-game AND getSwitchChar==2 (never in the hub: the mode byte is
 *  0 → 22 unconditionally @0x2eed4); 24 for char 0/4 while
 *  getSwitchShowHero==0 (@0x2f3fc). `showHero` is either the per-char byte (0 or 1)
 *  or the combined u16 game.showHero (GameData_getSwitchShowHero @0x40be8). */
/**
 * @param {number} charId
 * @param {{showHero?:number|boolean}} [opts]
 * @returns {number}
 */
export function collectionPortraitAction(charId, { showHero = 1 } = {}) {
  let val = showHero;
  if (typeof val === 'number' && val > 1) {
    val = charId === 0 ? (val & 0xff) : charId === 4 ? ((val >>> 8) & 0xff) : 1;
  }
  if ((charId === 0 || charId === 4) && (val === 0 || val === false)) return 24;
  return ROP2_LEAF_GEOMETRY.profile.portrait.actionNormal;
}
