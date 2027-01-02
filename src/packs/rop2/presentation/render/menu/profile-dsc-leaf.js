// @ts-check
/* RoP2 menu — split module: profile-dsc-leaf.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { layoutRoP2Text } from '../text.js';
import { enabledProfileIds } from '../../../domain/data/catalogs.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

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
import { ROP2_LEAF_GEOMETRY, ROP2_TEXT_BANK_TMAINM } from './geometry.js';
/** CharMenu_drawBg 0x2f874: 1 col x 9 rows per page, pills ALWAYS visible. */
/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function charLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const ch = ROP2_LEAF_GEOMETRY.char;
  const roster = menu?.transferMode && Array.isArray(menu.charRoster)
    ? menu.charRoster
    : (Array.isArray(extra.rosterIds) ? extra.rosterIds : []);
  const elem = createMenuElement({ total: roster.length, rowsPerPage: ch.perPage, cols: 1, perPage: ch.perPage });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.sel | 0));
  elem.sel = sel;
  const page = menuCurPage(elem);
  const start = menuStartIdx(elem, page);
  const rows = Math.min(menuEntriesOnPage(elem, page), ch.perPage); // index cap 8 (0x2f8fc)
  for (let r = 0; r < rows; r += 1) {
    const global = start + r;
    const charId = roster[global];
    const y = g.charRows.y0 + g.charRows.step * r; // 150 + 19r
    const selected = global === sel;
    draws.push({ kind: 'char-row', x: 120, y, w: selected ? g.charRows.wSelected : g.charRows.wNormal, h: g.charRows.h, anchor: 0x11, selected }); // 0x2f950 drawMenuSelRect
    const row = content?.charById?.get(charId);
    if (row) {
      const isDead = extra.inGame === true && typeof extra.charSwitch === 'function' && extra.charSwitch(charId) === 2; // CharMenu_drawChar @0x2ee08..0x2ee18: HF_SetColor(0xff0000) iff dead && inGame
      const color = isDead
        ? '#ff0000'
        : (selected ? ch.text.sel : ch.text.normal);
      draws.push({ kind: 'char-name', x: g.charRows.nameX, y: y + ch.text.dy, text: row.name ?? '', anchor: ch.text.anchor, color }); // 0x2ee44 anchor 1, y+2
      draws.push({ kind: 'char-job', x: g.charRows.jobX, y: y + ch.text.dy, text: row.job ?? '', anchor: ch.text.anchor, color }); // 0x2ee64
    }
  }
  if (elem.pageCount > 1) draws.push({ kind: 'scrollbar', x: ch.scrollbar.x, y: ch.scrollbar.y, len: ch.scrollbar.len, total: elem.pageCount, cur: page }); // 0x2fa90
  return draws;
}

/**
 * The profiled character: an explicit menu.charId wins, else the roster
 * entry under the char cursor.
 * @param {MenuState} menu
 * @param {MenuExtra} extra
 * @returns {number}
 */
function resolveProfileCharId(menu, extra) {
  if (Number.isInteger(menu.charId)) return menu.charId;
  return extra.rosterIds?.[menu.sel | 0] ?? 0;
}

/**
 * Band, portrait, label strips/separators and the char fields
 * (CharInfoMenu_drawBg 0x2ee84).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushProfileHeader(draws, ctx) {
  const { content, g, pf, row, charId, extra } = ctx;
  draws.push({ kind: 'ci-band', ...pf.band, rgb: '#000000' }); // 0x2ef28
  const action = Number.isInteger(extra.charAction) ? extra.charAction : pf.portrait.actionNormal; // 22 normal / 23 known / 24 hidden hero
  draws.push({ kind: 'ci-portrait', sprite: `CH_${String(charId).padStart(2, '0')}`, action, dir: 0, x: pf.portrait.x, y: pf.portrait.y, anchor: pf.portrait.anchor }); // 0x2ef94 (CharInfoMenu_Init loads s/SPR_CH_%02d + i/IMG_CH_%02d)
  for (let k = 0; k < pf.labels.count; k += 1) {
    draws.push({ kind: 'ci-label', bank: pf.labels.bank, child: pf.labels.child0 + k, x: pf.labels.x, y: pf.labels.y0 + pf.labels.step * k, anchor: 9 }); // 0x2efc8..0x2f02c
    draws.push({ kind: 'ci-sep', ...pf.separators, y: pf.separators.y0 + pf.separators.step * k });
  }
  if (row) {
    draws.push({ kind: 'ci-icon', bank: 'CMENU', child: pf.fields.sexChild0 + (row.sex | 0), x: pf.fields.x, y: pf.fields.iconY, anchor: 9 }); // 7/8 (5x9)
    draws.push({ kind: 'ci-field', text: row.name ?? '', x: pf.fields.x, y: pf.fields.nameY, anchor: pf.fields.anchor, color: pf.fields.color });
    draws.push({ kind: 'ci-field', text: `${row.age ?? 0}${rop2MenuText(content, g.tgm.ageUnit)}`, x: pf.fields.x, y: pf.fields.ageY, anchor: pf.fields.anchor, color: pf.fields.color }); // '%d%s' + T_GM[30] '세'
    draws.push({ kind: 'ci-field', text: `${row.height ?? 0}${rop2MenuText(content, g.tgm.heightUnit)}`, x: pf.fields.x, y: pf.fields.heightY, anchor: pf.fields.anchor, color: pf.fields.color }); // '%d%s' + T_GM[31] 'cm'
    draws.push({ kind: 'ci-field', text: row.job ?? '', x: pf.fields.x, y: pf.fields.jobY, anchor: pf.fields.anchor, color: pf.fields.color });
  }
}

/**
 * The 5x2 profile grid (0x2f1f4): char's profiles in catalog order
 * (UNKNOWN: the native _enAbledProfileIdx build order — assume catalog id
 * order). Returns the grid state the footer title reads.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {Record<string, any>}
 */
function pushProfileGridCells(draws, ctx) {
  const { content, menu, pf, charId, extra } = ctx;
  const ids = enabledProfileIds(content, charId, typeof extra.profileEnabled === 'function' ? extra.profileEnabled : null);
  const elem = createMenuElement({ total: ids.length, rowsPerPage: pf.grid.rowsPerPage, cols: pf.grid.cols, perPage: pf.grid.perPage });
  const sel = Math.max(0, Math.min(Math.max(0, elem.total - 1), menu.subSel | 0));
  elem.sel = sel;
  const onPage = menuEntriesOnPage(elem);
  const rows = menuLinePerPage(elem);
  const getSwitch = switchResolver(extra.profileSwitch, null, 1); // unlocked => 1 (icon shown)
  const pageStart = menuStartIdx(elem);
  for (let i = 0; i < onPage; i += 1) {
    const c = i % pf.grid.cols;
    const r = Math.floor(i / pf.grid.cols);
    if (r >= rows) break;
    const x = pf.grid.x0 + c * pf.grid.pitchX; // 21, 45, 69, 93, 117
    const y = pf.grid.y0 + r * pf.grid.pitchY; // 248, 271
    const selected = (pageStart + i) === sel;
    const id = ids[pageStart + i];
    draws.push({ kind: 'ci-cell', x, y, size: pf.grid.cell, radius: pf.grid.radius, alphaPct: pf.grid.alphaPct, rgb: selected ? pf.grid.selFill : pf.grid.normalFill }); // drawIcon 0x2eca4
    const sw = id === undefined ? 0 : getSwitch(id);
    if (sw >= 1 && sw <= 3) draws.push({ kind: 'ci-grid-icon', bank: 'CMENU', child: selected ? pf.grid.childSelected : pf.grid.childNormal, x: x + pf.grid.iconDx, y: y + pf.grid.iconDy, anchor: 9 }); // 0x2ed10/0x2ed18 children 19/18
    if (sw === 2) draws.push({ kind: 'ci-grid-badge', bank: 'CMENU', child: selected ? pf.grid.badgeSel : pf.grid.badgeNormal, x: x + pf.grid.badgeDx, y: y + pf.grid.badgeDy, anchor: 9 }); // 0x2eda8
    if (selected) draws.push({ kind: 'ci-cursor', bank: 'CMENU', child: pf.grid.cursorChild, x, y: y + pf.grid.cursorDy, anchor: 9 }); // 0x2ed94
  }
  return { ids, sel, total: elem.total, getSwitch };
}

/**
 * Footer edge box + numbered title (drawBg 0x2f338 is edge-box + title
 * only; no dsc band on this page).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushProfileFooter(draws, ctx) {
  const { content, g, pf, gridInfo } = ctx;
  const { ids, sel, total, getSwitch } = gridInfo;
  draws.push({ kind: 'edge-box', ...pf.footer.box }); // (21,336,117,18) anchor 9
  if (total > 0) {
    const prof = content?.profileById?.get(ids[sel]);
    const known = prof ? getSwitch(prof.id) >= 1 : false;
    draws.push({ kind: 'num-title', number: sel, text: known ? (prof?.subject ?? '') : rop2MenuText(content, g.tgm.unknownKeyword), cx: pf.footer.titleX, y: pf.footer.titleY, color: pf.fields.color, catalog: known }); // 0x2f3f0 KeywordMenu_drawTitle(79, 340, sel, subject, 1)
  }
}

/** CharInfoMenu_drawBg 0x2ee84 — the profile page (NEW leaf).
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function profileLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const pf = ROP2_LEAF_GEOMETRY.profile;
  const charId = resolveProfileCharId(menu, extra);
  const row = content?.charById?.get(charId);
  pushProfileHeader(draws, { content, g, pf, row, charId, extra });
  const gridInfo = pushProfileGridCells(draws, { content, menu, pf, charId, extra });
  pushProfileFooter(draws, { content, g, pf, gridInfo });
  return draws;
}

/* KeywordDscMenu (detail page) — the fully-pinned furniture:
 *  drawPopupFrame_XYWH(0, 200-0x3f=137, 240, 196, mode 1, a0x3c) @0x59044;
 *  arrows CMENU child 21 (0x15) @0x590a8 when page>1 and child 22 (0x16) @
 *  0x591e0 when page<total, at (25,155)/(180,155) anchor 9; page dots
 *  0x59104..0x591a4 (8x GMEM child 0 at x = 91/103/115/127 | 155/167/179/191
 *  y 159 + the CMENU child 16 (0x10) group separator at (143,152)); divider
 *  FillRectRGB(15, 155+50=205, 210, 1) 0x4C4C4C @0x59218; numbered title at
 *  (120, 200-9=191) + second line (120, 200+25=225… see below); body pages
 *  x=60 y=219 w=188 6 lines (MenuFrame_initPageText 0x58f94 register args
 *  r0=60, r1=219, r2=0xbc, r3=0x5e, [sp]=6). */
/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function keywordDscLeafDraws(menu, snap, content, g, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const cat = Math.max(0, Math.min(g.keyword.cats.count - 1, menu.cat | 0));
  const ids = Array.isArray(menu?.kwList) ? menu.kwList : (Array.isArray(extra?.kwList) ? extra.kwList : keywordListIds(content, cat, extra));
  const kwIdx = Number.isInteger(menu.dscIdx) ? menu.dscIdx : (ids[Math.max(0, Math.min(Math.max(0, ids.length - 1), menu.sel | 0))] ?? null);
  const row = kwIdx === null ? null : content?.keywordById?.get(kwIdx) ?? null;
  const getSwitch = switchResolver(extra.kwSwitch, extra.seen, 1);
  const sw = row ? getSwitch(row.id) : 0;
  draws.push(...rop2DscFurniture('keyword', ids.length)); // _keyWordMenu[1] = the in-game enabled list
  const pages = dscPages(row);
  const sel = Math.max(0, Math.min(Math.max(0, pages.length - 1), menu.dscSel | 0));
  // The title number is the LIST CURSOR (KeywordDscMenu_drawText passes
  // ldrb [_keyWordMenu] @0x59698/@0x5973c; drawTitle adds 1 @0x59504), NOT
  // the catalog id; the subject/body lookup keeps the catalog id.
  const cursor = Math.max(0, menu.sel | 0);
  if (row && sw >= 2) {
    draws.push({ kind: 'num-title', number: cursor, text: row.subject ?? '', cx: 120, y: 191, color: '#ffffff', catalog: true }); // KeywordDscMenu_drawText 0x59710 (number = list position + 1)
    if (pages[sel]) draws.push({ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, color: '#ffffff', text: pageRaw(row, sel) }); // initPageText(CX-0x5e, CY+0x19, 0xbc, 0x5e, 6 lines) @0x58f4c/@0x58f48 = (26, 225, 188, 94) — the hub detail's words
  } else if (row && sw === 1) {
    draws.push({ kind: 'text', text: rop2MenuText(content, g.tgm.lockedKeyword), x: 120, y: 191, anchor: 1, color: '#ffffff' }); // 0x59788: T_GM[32] centred (CY-9)
    draws.push({ kind: 'text', text: rop2MenuText(content, 29), x: 120, y: 225, anchor: 1, color: '#ffffff' }); // 0x597e4: T_GM[29] at CY+0x19 (200+25=225)
  } else if (row) {
    // ORIGINAL-BUG P2-S10-V01: in-game text bank 4 is unloaded, so Text_getText(4, 19) returns empty text
    const label = extra.inGame === true ? '' : rop2Text(content, ROP2_TEXT_BANK_TMAINM, g.tmainm.unacquiredKeyword);
    draws.push({ kind: 'num-title', number: cursor, text: label, cx: 120, y: 191, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', text: label, x: 120, y: 225, anchor: 1, color: '#ffffff' }); // 0x596c0 (CY+25=225)
  }
  if (pages.length > 1) draws.push({ kind: 'scrollbar', x: 216, y: 224, len: 89, total: pages.length, cur: sel + 1 }); // initPageText stack args scroll (CX+0x60, CY+0x18, 0x59) @0x58f44/@0x58f3c = (216, 224, 89)
  if (Number.isInteger(menu.kwImg) && menu.kwImg >= 0) {
    // KeywordDscMenu_Render @0x59984 (_isKeyImgShow): a PERCENT-80 black
    // screen wash, ic/IMG_CU_%02d top-left at (CX-w/2, CY-h/2) (GM_DrawEffect
    // anchor 9, alpha 0xff), then a 3px 0x262e21 frame 0x77 square at -3.
    draws.push({ kind: 'kw-img', img: menu.kwImg, cx: 120, cy: 200, frameRgb: '#262e21' });
  }
  return draws;
}

/* The dsc page furniture, Unicorn-proven (tools/rop-audit/rop2-dsc-cpu.py):
 *  KeywordDscMenu_drawBg @0x58ff8 (KeywordDsc AND EndDsc, EndDscMenu_Render
 *  @0x733f8 passes _endMenu) and CharDscMenu_drawBg @0x2e988 differ only in
 *  the dot row. Popup frame (0,137,240,196, style 1, pct 0x3c); the ENTRY
 *  arrows CMENU 21 at (CX-0x5f, CY-0x2d) = (25,155) and 22 at (CX+0x60,155)
 *  = (216,155), both only while the LIST element holds more than one entry
 *  (`ldrsb [elem,#1]; cmp #1; ble` @0x590ac/@0x591b4); eight GMEM-0 dots at
 *  y 159 around a CMENU separator — keyword: x0 CX-0x34=68 pitch 12, sep 16
 *  at (116,152), resume +16; profile: x0 CX-0x42=54 pitch 15, sep 20 at
 *  (114,155), resume +23; the divider FillRectRGB(15,205,210,1,0x4c4c4c). */
/**
 * @param {string} kind
 * @param {number} listTotal
 * @returns {MenuDrawOp[]}
 */
export function rop2DscFurniture(kind, listTotal) {
  /** @type {MenuDrawOp[]} */ const draws = [{ kind: 'popup-frame', x: 0, y: 137, w: 240, h: 196, mode: 1, alphaPct: 0x3c }];
  const multi = (listTotal | 0) > 1;
  draws.push({ kind: 'dsc-arrow', bank: 'CMENU', child: 21, x: 25, y: 155, anchor: 9, visible: multi });
  const prof = kind === 'profile';
  const x0 = prof ? 54 : 68;
  const pitch = prof ? 15 : 12;
  const resume = prof ? 23 : 16;
  let x = x0;
  for (let i = 0; i < 9; i += 1) {
    if (i === 4) {
      draws.push({ kind: 'dsc-dot-sep', bank: 'CMENU', child: prof ? 20 : 16, x, y: prof ? 155 : 152, anchor: 9 });
      x += resume;
      continue;
    }
    draws.push({ kind: 'dsc-dot', bank: 'GMEM', child: 0, x, y: 159, anchor: 9 });
    x += pitch;
  }
  draws.push({ kind: 'dsc-arrow', bank: 'CMENU', child: 22, x: 216, y: 155, anchor: 9, visible: multi });
  draws.push({ kind: 'rect', x: 15, y: 205, w: 210, h: 1, rgb: '#4c4c4c' });
  return draws;
}

/* CharDscMenu_Render @0x2ebd8 — the profile DETAIL page: the dsc furniture
 *  (CharDscMenu_drawBg @0x2e988, the KeywordDsc frame/arrows/dots/divider
 *  words), KeywordMenu_drawTitle(CX, CY-9, _charInfoMenu[0], subject)
 *  @0x2e960 — the NUMBER is the grid cursor, not the catalog id — then
 *  MenuFrame_drawPageText over initPageText(26, 225, 188, 94, 6; scroll
 *  216, 224, 89) from CharDscMenu_selectInfo @0x2e838. */
/**
 * @param {MenuState} menu
 * @param {any} content
 * @param {MenuExtra} [extra]
 * @returns {MenuDrawOp[]}
 */
function charDscLeafDraws(menu, content, extra = {}) {
  /** @type {MenuDrawOp[]} */ const draws = [];
  const row = Number.isInteger(menu.dscIdx) ? content?.profileById?.get(menu.dscIdx) ?? null : null;
  const pages = dscPages(row);
  const sel = Math.max(0, Math.min(Math.max(0, pages.length - 1), menu.dscSel | 0));
  const listTotal = enabledProfileIds(content, row?.char ?? menu.charId, typeof extra.profileEnabled === 'function' ? extra.profileEnabled : null).length;
  draws.push(...rop2DscFurniture('profile', listTotal)); // _charInfoMenu[1]
  if (row) {
    // ORIGINAL-BUG P2-S10-R4-04: CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before HF_SetColor(0xffffff) @0x2e964, inheriting active HF pen
    const inheritedTitle = menu.pen ?? extra.activePen ?? extra.hfPen?.color ?? extra.pen ?? '#ffffff';
    const titleColor = inheritedTitle !== '#ffffff'
      && applyRoP2Patch(resolveRoP2PatchPolicy(extra?.policy ?? menu?.policy), 'ROP2-B21', 'CharDscMenu_drawText:explicit-white-title-pen', { inheritedTitle })
      ? '#ffffff'
      : inheritedTitle;
    draws.push({ kind: 'num-title', number: menu.subSel | 0, text: row.subject ?? '', cx: 120, y: 191, color: titleColor, catalog: true });
    if (pages[sel]) draws.push({ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, color: '#ffffff', text: pageRaw(row, sel) });
  }
  if (pages.length > 1) draws.push({ kind: 'scrollbar', x: 216, y: 224, len: 89, total: pages.length, cur: sel + 1 });
  return draws;
}

/* KeywordDscMenu_Render @0x5985c/@0x59904 (after drawCancel): the '0'-key
 *  hint — CMENU 11 at (17, H-2), 12 (closed) / 13 (open) at (0, H-2), 11
 *  again, anchor 0xc — only for an entry with an illustration whose switch
 *  is set (or while it stands). */
/**
 * @param {MenuState} menu
 * @param {MenuContent} content
 * @param {MenuExtra} extra
 * @returns {MenuDrawOp[]}
 */
function keywordDscImgHint(menu, content, extra) {
  const row = Number.isInteger(menu.dscIdx) ? content?.keywordById?.get(menu.dscIdx) ?? null : null;
  const shown = Number.isInteger(menu.kwImg) && menu.kwImg >= 0;
  if (!shown) {
    if (!row || !Number.isInteger(row.imgIdx) || row.imgIdx === -1) return [];
    const sw = switchResolver(extra.kwSwitch, extra.seen, 1)(row.id);
    if (!(sw & 0xff)) return [];
  }
  const mid = shown ? 13 : 12;
  return [
    { kind: 'kw-img-hint', bank: 'CMENU', child: 11, x: 17, y: 398, anchor: 0xc },
    { kind: 'kw-img-hint', bank: 'CMENU', child: mid, x: 0, y: 398, anchor: 0xc },
    { kind: 'kw-img-hint', bank: 'CMENU', child: 11, x: 17, y: 398, anchor: 0xc },
  ];
}

/* Native dsc page layout: MenuFrame_initPageText wraps the whole catalog
 *  string (HF_GetLineCount @0x5284c, width 188) then chunks 6 lines/page
 *  (pageCount = floor((lines-1)/6)+1 @0x6201c..0x62044). layoutRoP2Text with
 *  maxLines 6 reproduces both the wrap and the pagination exactly. */
/**
 * @param {any} row
 * @returns {any}
 */
function dscLayout(row) {
  if (!row?.dsc) return { pages: [] };
  // HF_DrawItemTextAnchorH2 @0x544b8 line advance (0x54628 add #5) is HEIGHT_HAN (11) + 5 = 16
  return layoutRoP2Text(String(row.dsc), { width: 188, maxLines: 6, lineHeight: 16 });
}
/**
 * @param {any} row
 * @returns {any[]}
 */
export function dscPages(row) {
  const laid = dscLayout(row);
  return (laid.pages ?? []).filter((/** @type {any} */ p) => (p.lines ?? []).some((/** @type {any} */ line) => line.items.length > 0));
}
/** Re-extract the raw text of one laid-out page (for the wrap-stable op). */
/**
 * @param {any} row
 * @param {number} pageIndex
 * @returns {string}
 */
function pageRaw(row, pageIndex) {
  const laid = dscLayout(row);
  const pages = (laid.pages ?? []).filter((/** @type {any} */ p) => (p.lines ?? []).some((/** @type {any} */ line) => line.items.length > 0));
  const page = pages[pageIndex];
  if (!page) return '';
  const first = page.lines.find((/** @type {any} */ line) => line.items.length)?.items[0];
  const lastLine = [...page.lines].reverse().find((line) => line.items.length);
  const last = lastLine?.items[lastLine.items.length - 1];
  if (!first || !last) return '';
  // MenuFrame_drawPageText @0x624d0 passes the page byte start directly; preserve leading color controls for page 0
  const start = pageIndex === 0 ? 0 : first.rawIndex;
  return String(row.dsc).slice(start, last.rawIndex + last.char.length);
}

export { charDscLeafDraws, keywordDscImgHint, profileLeafDraws, keywordDscLeafDraws, charLeafDraws };
