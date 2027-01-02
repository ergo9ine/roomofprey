// @ts-check
/* RoP2 menu — split module: keyword-leaf.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import {
  menuStartIdx,
  menuCurPage,
  rop2MenuText,
  switchResolver,
  rop2Text,
  menuEntriesOnPage,
  createMenuElement,
  menuLinePerPage,
  keywordListIds,
} from './element.js';
import { ROP2_MENU_GEOMETRY, ROP2_LEAF_GEOMETRY, ROP2_TEXT_BANK_TMAINM } from './geometry.js';
/**
 * Keyword cell background colour (0x59b4c..0x59bc0 colour table).
 * @param {any} kw ROP2_LEAF_GEOMETRY.keyword
 * @param {boolean} selected
 * @param {boolean} sameRoom
 * @param {boolean} gridFocus
 * @returns {string}
 */
function keywordCellRgb(kw, selected, sameRoom, gridFocus) {
  if (!gridFocus) {
    if (sameRoom) return kw.colors.stripSame;
    return kw.colors.stripNormal;
  }
  if (sameRoom) {
    if (selected) return kw.colors.gridSelSame;
    return kw.colors.gridSame;
  }
  if (selected) return kw.colors.gridSel;
  return kw.colors.gridNormal;
}

/**
 * KeywordMenu_drawIcon 0x59b18 per-cell art (icons only, NEVER text).
 * @param {{x:number,y:number,sw:number,selected:boolean,sameRoom:boolean,gridFocus:boolean,out:MenuDrawOp[]}} o
 * @returns {void}
 */
function keywordCellArt(o) {
  const { x, y, sw, selected, sameRoom, gridFocus, out } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const rgb = keywordCellRgb(kw, selected, sameRoom, gridFocus);
  out.push({ kind: 'kw-rect', x: x + kw.rect.dx, y: y + kw.rect.dy, size: kw.rect.size, radius: kw.rect.radius, alphaPct: kw.rect.alphaPct, rgb });
  if (sw === 0) {
    out.push({ kind: 'kw-icon', bank: kw.icons.unacquired.bank, child: kw.icons.unacquired.child, x: x + kw.icons.unacquired.dx, y: y + kw.icons.unacquired.dy, anchor: 9 }); // 0x59bd4
  } else {
    // KeywordMenu_drawIcon @0x59bc4: when gridFocus == 0, every nonzero switch uses CMENU 14
    // 0x59c9c jump table + selected override
    /** @type {number} */ let child = kw.icons.childOther;
    if (!gridFocus) child = 14;
    else if (selected) child = kw.icons.childSelected;
    else if (sw === 1) child = kw.icons.childSw1;
    out.push({ kind: 'kw-icon', bank: 'CMENU', child, x, y, anchor: 9 });
  }
  if (sw === 2) {
    // 0x59c04..0x59c2c: badge 9 if selected & gridFocus, else badge 10
    const badge = (gridFocus && selected) ? kw.icons.badgeSel : kw.icons.badgeNormal;
    out.push({ kind: 'kw-badge', bank: 'CMENU', child: badge, x: x + kw.icons.badgeDx, y: y + kw.icons.badgeDy, anchor: 9 });
  }
  if (selected && gridFocus) out.push({ kind: 'kw-cursor', bank: 'CMENU', child: kw.icons.cursor, x: x + kw.icons.cursorDx, y: y + kw.icons.cursorDy, anchor: 9 }); // 0x59cf4
}

/**
 * The keyword ids the leaf lists: an explicit menu/extra list wins, else
 * the gated catalog list for the category.
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {number} cat
 * @param {MenuExtra} extra
 * @returns {any[]}
 */
function resolveKeywordLeafIds(menu, content, cat, extra) {
  if (Array.isArray(menu?.kwList)) return menu.kwList;
  if (Array.isArray(extra?.kwList)) return extra.kwList;
  return keywordListIds(content, cat, extra);
}

/**
 * The caller's map index: extra.mapIndex, else snap.mapId, else menu.mapId.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @returns {number}
 */
function resolveKeywordMapIndex(menu, snap, extra) {
  if (Number.isInteger(extra.mapIndex)) return extra.mapIndex;
  if (Number.isInteger(snap?.mapId)) return snap.mapId;
  if (Number.isInteger(menu.mapId)) return menu.mapId;
  return 0;
}

/**
 * KeywordMenu_drawBg at 0x59de8-0x59e18: in-game, a tab whose
 * _iKeywordAccessStatus byte is 0 draws NO cells and no scroll bar (the
 * `beq 0x5a048` skips the whole list walk).
 * @param {MenuExtra} extra
 * @param {number} cat
 * @returns {boolean}
 */
function keywordTabClosed(extra, cat) {
  return extra.inGame === true && Array.isArray(extra.kwAccess) && extra.kwAccess[cat] === 0;
}

/**
 * Shared context for the keyword-leaf section builders.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} extra
 * @returns {Record<string, any>}
 */
function createKeywordLeafContext(menu, snap, content, g, extra) {
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const cat = Math.max(0, Math.min(g.keyword.cats.count - 1, menu.cat | 0));
  const getSwitch = switchResolver(extra.kwSwitch, extra.seen, 1); // seen => heard (1)
  const ids = resolveKeywordLeafIds(menu, content, cat, extra);
  const elem = createMenuElement({ total: ids.length, rowsPerPage: kw.rows, cols: kw.cols, perPage: kw.perPage, x: g.keyword.cells.x0, y: g.keyword.cells.y0, cellW: g.keyword.cells.cellW, cellH: g.keyword.cells.cellH });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.sel | 0));
  elem.sel = sel;
  const page = menuCurPage(elem);
  return {
    menu, content, g, extra, kw, cat, getSwitch, ids, elem, sel, page,
    start: menuStartIdx(elem, page),
    onPage: menuEntriesOnPage(elem, page),
    rows: menuLinePerPage(elem, page),
    mapIndex: resolveKeywordMapIndex(menu, snap, extra),
    gridFocus: !(menu.kwTab | 0),
    tabClosed: keywordTabClosed(extra, cat),
    footer: kw.footer,
    dscY: g.dscBox.y,
  };
}

/**
 * The paged keyword grid cells (nothing when the tab is closed in-game).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordGridCells(draws, ctx) {
  const { content, g, kw, ids, start, onPage, rows, sel, mapIndex, gridFocus, getSwitch, tabClosed } = ctx;
  if (tabClosed) return;
  for (let i = 0; i < onPage; i += 1) {
    const c = i % kw.cols;
    const r = Math.floor(i / kw.cols);
    if (r >= rows) break;
    const x = g.keyword.cells.x0 + c * g.keyword.cells.pitchX; // <= 26+24*7 = 194
    const y = g.keyword.cells.y0 + r * g.keyword.cells.pitchY; // 167, 190, 213, 236
    const id = ids[start + i];
    const row = content?.keywordById?.get(id);
    if (!row) continue; // absence guard: never draw stale art for a missing entry
    keywordCellArt({ x, y, sw: getSwitch(id), selected: gridFocus && (start + i) === sel, sameRoom: row.roomIdx === mapIndex, gridFocus, out: draws });
  }
}

/**
 * Category strip (KeywordMenu_drawTab 0x59238): fill + 4 ICONS only. The
 * category NAME is not drawn on the strip — it appears in the footer
 * (T_GM[25+type] at 0x5a350); the old port's 160x15 fill + name was invented.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordStrip(draws, ctx) {
  const { g, kw, cat, gridFocus } = ctx;
  draws.push({ kind: 'kw-strip-fill', ...kw.strip.fill });
  for (let i = 0; i < g.keyword.cats.count; i += 1) {
    const x = kw.strip.x0 + i * kw.strip.step;
    const current = i === cat;
    draws.push({ kind: 'kw-tab', bank: 'CMENU', child: current ? kw.strip.childCurrent : kw.strip.childNormal, x: current ? x - 1 : x, y: kw.strip.y, anchor: kw.strip.anchor });
  }
  if (!gridFocus) draws.push({ kind: 'kw-tab-cursor', bank: 'CMENU', child: kw.icons.cursor, x: kw.strip.x0 + cat * kw.strip.step + kw.strip.cursorDx, y: kw.strip.cursorY, anchor: 9 });
}

/**
 * Strip-focus footer (KeywordMenu_drawBg at 0x5a140-0x5a14c): the caption
 * appears only out of game with an open keyword, or in game past an open
 * access byte.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordTabFooter(draws, ctx) {
  const { content, g, extra, cat, ids, getSwitch, footer, dscY } = ctx;
  draws.push({ kind: 'dsc-box', y: dscY });
  if (keywordTabClosed(extra, cat)) return;
  // KeywordMenu_drawBg strip caption (@0x5a05c-0x5a0e4 / @0x5a250):
  // in-game -> access byte > 0 ? T_GM[0x19+type];
  // out of game -> _iKeyOpenCnt <= 0 ? T_GM[33] : T_GM[0x19+type].
  let unknown = false;
  if (extra.inGame !== true) unknown = ids.reduce((/** @type {number} */ acc, /** @type {any} */ id) => acc + (getSwitch(id) !== 0 ? 1 : 0), 0) <= 0;
  const text = unknown ? rop2MenuText(content, g.tgm.unknownKeyword) : rop2MenuText(content, g.tgm.catName + cat);
  draws.push({ kind: 'text', text, x: 120, y: dscY + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, anchor: 1, color: footer.colors.strip, width: 240 }); // 0x5a138 colour 0x00CEA35D
}

/**
 * Grid-focus panel footer (KeywordMenu_drawBg 0x5a2cc family).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushKeywordPanelFooter(draws, ctx) {
  const { content, g, ids, sel, mapIndex, cat, getSwitch, footer, dscY } = ctx;
  const id = ids[sel];
  const row = id === undefined ? null : content?.keywordById?.get(id) ?? null;
  const sw = row ? getSwitch(id) : 0;
  if (row && sw === 1) {
    draws.push({ kind: 'dsc-box', y: dscY });
    draws.push({ kind: 'text', text: rop2MenuText(content, g.tgm.lockedKeyword), x: 120, y: footer.roomY, anchor: 1, color: footer.colors.unknown }); // '?' mode 0x5a28c
    pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat);
    return;
  }
  if (!row) {
    draws.push({ kind: 'dsc-box', y: dscY });
    return;
  }
  draws.push({ kind: 'dsc-box', y: dscY }); // 0x5a3e4
  draws.push({ kind: 'edge-box', ...footer.box }); // panel box (52,277) 136x18
  if (sw >= 2) draws.push({ kind: 'num-title', number: sel, text: row.subject ?? '', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: true }); // 0x5a398
  else draws.push({ kind: 'num-title', number: sel, text: rop2Text(content, ROP2_TEXT_BANK_TMAINM, g.tmainm.unacquiredKeyword), cx: 120, y: footer.titleY, color: footer.colors.text, catalog: false }); // 0x5a220 Text_getText(4, 19)
  pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat);
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function keywordLeafDraws(menu, snap, content, g, extra = {}) {
  const ctx = createKeywordLeafContext(menu, snap, content, g, extra);
  /** @type {MenuDrawOp[]} */ const draws = [];
  pushKeywordGridCells(draws, ctx);
  pushKeywordStrip(draws, ctx);
  if (!ctx.tabClosed && ctx.elem.pageCount > 1) draws.push({ kind: 'scrollbar', x: ctx.g.keyword.scrollbar.x, y: ctx.g.keyword.scrollbar.y, len: ctx.g.keyword.scrollbar.len, total: ctx.elem.pageCount, cur: ctx.page }); // drawBg 0x5a014
  if (!ctx.gridFocus) {
    pushKeywordTabFooter(draws, ctx);
    return draws;
  }
  if (ctx.tabClosed) {
    // KeywordMenu_drawBg @0x5a114 -> @0x5a140-0x5a14c: MenuFrame_drawItemDscBox
    // draws the empty description box, then _iKeywordAccessStatus[cat] == 0
    // returns @0x5a0b0 before any title frame, subject or room/category footer.
    draws.push({ kind: 'dsc-box', y: ctx.dscY });
    return draws;
  }
  pushKeywordPanelFooter(draws, ctx);
  return draws;
}

/** Room title line + category line shared by the '?' and panel footer modes
 *  (KeywordMenu_drawBg 0x5a2cc: room centred 0xCEA35D/0x959595 at 355, then
 *  white T_GM[25+type] at 355 + HEIGHT_HAN(11) + 5). */
/**
 * @param {MenuDrawOp[]} draws
 * @param {MenuContent} content
 * @param {any} footer
 * @param {any} row
 * @param {number} mapIndex
 * @param {number} cat
 * @returns {void}
 */
function pushKeywordFooterLines(draws, content, footer, row, mapIndex, cat) {
  const roomTitle = content?.roomTitleByMap?.get(row.roomIdx)?.name ?? null;
  if (roomTitle) draws.push({ kind: 'text', text: roomTitle, x: 120, y: footer.roomY, anchor: 1, color: row.roomIdx === mapIndex ? footer.colors.roomSame : footer.colors.roomOther });
  draws.push({ kind: 'text', text: rop2MenuText(content, g2cat(cat)), x: 120, y: footer.catY, anchor: 1, color: footer.colors.cat });
}
/**
 * @param {number} cat
 * @returns {number}
 */
function g2cat(cat) { return ROP2_MENU_GEOMETRY.tgm.catName + cat; }

export { keywordLeafDraws };
