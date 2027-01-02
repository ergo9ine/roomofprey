// @ts-check
/* RoP2 collection — split module: describe-main.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { ROP2_LEAF_GEOMETRY } from '../menu.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';

import {
  ROP2_COLLECTION_POPUP,
  ROP2_COLLECTION_ENDMENU,
  ROP2_COLLECTION_HEADER,
  ROP2_TEXT_POPUP,
  ROP2_REWARD_POPUP,
  ROP2_COLLECTION_MAIN,
  ROP2_MAIN_MSG,
} from './geometry.js';
import { requirePlan, collectionHeaderText, collectionGridCellDraws } from './shared.js';
/*
 * Native draw plans. Views: 'main' (S=0..5 hub), 'endmenu' (S=9 icon grid),
 * 'keyword' (S=8 tabbed list), 'char' (S=7 pills — hub header + notebook
 * leaf rows), 'profile' (S=7b CharInfo page),
 * 'detail' (S=8d/9d/7c paged dsc, kind 'keyword'|'end'|'profile'), 'gallery'
 * (LEGACY — the invented text gallery, kept for sibling pins only).
 *
 * main: { heading, rows[3], sel, percent, popup, popupState, reward,
 *   popupText } — heading is the Text(4,13) label; rows are the 3 section
 *   labels (Text(4,15/16/17) order); popup is Text(4,14) with ';' line splits
 *   (may be ''); popupState 1/2/3 paints the reward popup (reward =
 *   { iconIdx, name, line }), 4/5 the text popup (popupText = Text(0,14/15)).
 * endmenu: { heading, cells[30], sel, openTotal } — cells are
 *   { open: bool, title: string, subject: string, sameRoom: bool } (open =
 *   getSwitchEnd bit @0x40208 feeds drawIcon's switch 3/0); sel is the cursor.
 * keyword: { cat, sel, gridFocus, content, kwSwitch, mapIndex, openTotal } —
 *   mirrors menu.js keywordLeafDraws (same consts/shapes) + the hub header
 *   (fill + count/165 text, no frame).
 * profile: { charId, sel, content, profileSwitch, charAction, tick } —
 *   mirrors menu.js profileLeafDraws (band + portrait + labels + fields +
 *   5x2 enabled-only grid + footer).
 * detail: { detail: { number, title, subject, body, sw }, dscKind, page,
 *   pages, labels } — labels resolves the locked lines per kind; sw is the
 *   native switch (keyword 0/1/2+, end 0/1, profile any — CharDsc is ungated).
 */
/** Room title line + category line shared by the keyword '?' and panel footer
 *  modes (mirrors menu.js pushKeywordFooterLines EXACTLY: room centred
 *  0xCEA35D/0x959595 at 355, then white T_GM[25+type] at 371). */
/**
 * @param {{draws:CollectionDrawOp[],content:any,footer:any,row:any,map:number,cat:number,bankText:(bank:string,id:number)=>(string|null),tgm:any}} o
 * @returns {void}
 */
function collectionKeywordFooterLines(o) {
  const { draws, content, footer, row, map, cat, bankText, tgm } = o;
  const roomTitle = content?.roomTitleByMap?.get(row.roomIdx)?.name ?? null;
  if (roomTitle) {
    draws.push({
      kind: 'text', text: roomTitle, x: 120, y: footer.roomY, anchor: 1, mode: 'center',
      color: row.roomIdx === map ? footer.colors.roomSame : footer.colors.roomOther,
    });
  }
  draws.push({
    kind: 'text', text: bankText('t/T_GM', tgm.catName + cat) ?? '???',
    x: 120, y: footer.catY, anchor: 1, mode: 'center', color: footer.colors.cat,
  });
}

/**
 * @param {{draws:CollectionDrawOp[],content:any,footer:any,row?:any,map:number,cat:number,bankText:(bank:string,id:number)=>(string|null),tgm:any,tmain:any,kwAccess:any,activePolicy:any,ids:number[],clamped:number,getSwitch:(id:number)=>number,gridFocus:boolean,dscY:number}} opts
 * @returns {void}
 */
function collectionKeywordFooterDraws(opts) {
  const {
    draws, content, footer, map, cat, bankText, tgm, tmain,
    kwAccess, activePolicy, ids, clamped, getSwitch, gridFocus, dscY,
  } = opts;
  let accessByte = cat === 3 ? 2 : 0;
  if (typeof kwAccess === 'function') accessByte = kwAccess(cat) ?? 0;
  else if (Array.isArray(kwAccess)) accessByte = kwAccess[cat] ?? 0;
  const zeroAccess = (accessByte | 0) === 0;
  const bypassZeroAccess = zeroAccess
    && applyRoP2Patch(activePolicy, 'ROP2-B20', 'Collection_KeywordMenu_drawBg:bypass-zero-access-byte', { cat });
  if (zeroAccess && !bypassZeroAccess) {
    draws.push({ kind: 'dsc-box', y: dscY });
    return;
  }
  if (!gridFocus) {
    const openCount = ids.reduce((acc, id) => acc + (getSwitch(id) !== 0 ? 1 : 0), 0);
    const text = openCount <= 0
      ? (bankText('t/T_GM', tgm.unknownKeyword) ?? '???')
      : (bankText('t/T_GM', tgm.catName + cat) ?? '???');
    draws.push({ kind: 'dsc-box', y: dscY });
    draws.push({ kind: 'text', text, x: 120, y: dscY + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, anchor: 1, mode: 'center', color: footer.colors.strip, width: 240 });
    return;
  }
  const id = ids[clamped];
  const row = id === undefined ? null : content.keywordById?.get(id) ?? null;
  const sw = row ? getSwitch(id) : 0;
  draws.push({ kind: 'dsc-box', y: dscY });
  if (!row) return;
  if (sw === 1) {
    draws.push({ kind: 'text', text: bankText('t/T_GM', tgm.lockedKeyword) ?? '?', x: 120, y: footer.roomY, anchor: 1, mode: 'center', color: footer.colors.unknown });
    collectionKeywordFooterLines({ draws, content, footer, row, map, cat, bankText, tgm });
    return;
  }
  draws.push({ kind: 'edge-box', ...footer.box });
  if (sw >= 2) draws.push({ kind: 'num-title', number: clamped, text: row.subject ?? '', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: true });
  else draws.push({ kind: 'num-title', number: clamped, text: bankText('t/T_MAINM', tmain.unacquiredKeyword) ?? '???', cx: 120, y: footer.titleY, color: footer.colors.text, catalog: false });
  collectionKeywordFooterLines({ draws, content, footer, row, map, cat, bankText, tgm });
}

/*
 * Reward popup S=1/2/3 / text popup S=4/5 for the hub main view; they paint
 * OVER the rows (the S-dispatch sits after the list loop @0x746f4). */
/**
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o popup fields
 * @returns {void}
 */
function pushCollectionMainPopup(draws, o) {
  const { popupState, reward, popupText, tick } = o;
  if (popupState === 1 || popupState === 2 || popupState === 3) {
    requirePlan(reward && Number.isInteger(reward.iconIdx) && typeof reward.name === 'string', 'reward popup needs its item icon + name');
    const p = ROP2_REWARD_POPUP;
    draws.push({ kind: 'popup-frame', ...p.frame });
    draws.push({ kind: 'slot-icon', bank: 'I', child: reward.iconIdx, x: p.icon.x, y: p.icon.y, anchor: p.icon.anchor });
    draws.push({ kind: 'text', x: p.name.x, y: p.name.y, text: reward.name, color: p.name.color, anchor: 9 });
    draws.push({ kind: 'text', x: p.line.x, y: p.line.y, text: String(reward.line ?? ''), color: '#ffffff', anchor: 9 });
    const blink = ((tick % 10) + 10) % 10;
    if (blink <= 4) {
      draws.push({ kind: 'reward-arrow', bank: 'GUI', child: 14, x: p.arrow.x + 4, y: p.arrow.y, anchor: 9, visible: true, tick });
      draws.push({ kind: 'reward-arrow', bank: 'GUI', child: 13, x: p.arrow.x, y: p.arrow.y, anchor: 9, visible: true, tick });
    }
  } else if (popupState === 4 || popupState === 5) {
    requirePlan(typeof popupText === 'string' && popupText.length > 0, 'text popup needs its bank-0 line');
    const p = ROP2_TEXT_POPUP;
    draws.push({ kind: 'popup-frame', ...p.frame });
    draws.push({ kind: 'text', x: p.text.x, y: p.text.y, text: popupText, color: '#ffffff', mode: 'center', anchor: 1 });
  }
}

/**
 * Hub main view (S=0): percent header, popup band/message, the 3 section
 * rows, then the reward/text popup state.
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionMainDraw(o) {
  const { view, heading, rows, sel, percent, popup, popupState, draws } = o;
  const H = ROP2_COLLECTION_HEADER;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'hub needs its header label (Text bank4 id 13)');
  requirePlan(Array.isArray(rows) && rows.length === ROP2_COLLECTION_MAIN.count, 'hub needs exactly its 3 section rows (never paged)');
  for (const label of rows) {
    requirePlan(typeof label === 'string' && label.length > 0, 'hub rows must be real section strings (empty label refused)');
  }
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < rows.length, `cursor ${sel} outside 3 rows`);
  // Header frame (38,137,164,20) + "%s %d%s" at y142, centred (mode 1).
  draws.push({ kind: 'frame', ...H.frame });
  draws.push({
    kind: 'text', x: 120, y: H.y, text: collectionHeaderText(heading, percent),
    color: H.color, mode: 'center',
  });
  // List-state popup band (0,171,240,53) + Text(4,14) message, ';'-split
  // into two centred lines at y184 (+15/line).
  draws.push({ kind: 'popup-frame', ...ROP2_COLLECTION_POPUP.band });
  if (typeof popup === 'string' && popup.length > 0) {
    const lines = popup.split(';').map((line) => line.trim()).filter((line) => line.length > 0);
    lines.forEach((line, i) => {
      draws.push({
        kind: 'text', x: ROP2_MAIN_MSG.x, y: ROP2_MAIN_MSG.y + ROP2_MAIN_MSG.step * i,
        text: line, color: ROP2_MAIN_MSG.color, mode: 'center', anchor: 1,
      });
    });
  }
  for (let i = 0; i < rows.length; i += 1) {
    const y = ROP2_COLLECTION_MAIN.rowYs[i];
    const s = i === sel;
    draws.push({
      kind: 'sel-rect', x: ROP2_COLLECTION_MAIN.rect.centreX, y,
      w: s ? ROP2_COLLECTION_MAIN.rect.wSelected : ROP2_COLLECTION_MAIN.rect.wUnselected,
      h: ROP2_COLLECTION_MAIN.rect.h, anchor: ROP2_COLLECTION_MAIN.rect.anchor, selected: s,
    });
    draws.push({
      kind: 'text', x: ROP2_COLLECTION_MAIN.text.x, y: y + ROP2_COLLECTION_MAIN.text.dy,
      text: rows[i],
      color: s ? ROP2_COLLECTION_MAIN.text.colorSelected : ROP2_COLLECTION_MAIN.text.colorUnselected,
      mode: 'center',
    });
  }
  pushCollectionMainPopup(draws, o);
  return { kind: 'rop2-collection', view, sel, popupState, draws };
}

/**
 * EndMenu view (S=9): header, the 30-cell icon grid on one page, the
 * selected-cell footer, and the scrollbar iff pages > 1 (never here).
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionEndmenuDraw(o) {
  const { view, heading, cells, sel, openTotal, lockedLabel, draws } = o;
  const g = ROP2_COLLECTION_ENDMENU;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'endmenu needs its header label');
  requirePlan(Array.isArray(cells) && cells.length === g.total, 'endmenu needs exactly its 30 cells on one page (never 32, never paged)');
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < cells.length, `cursor ${sel} outside 30 cells`);
  const open = cells.reduce((/** @type {number} */ n, /** @type {any} */ c) => n + (c && c.open ? 1 : 0), 0);
  const total = openTotal === null || openTotal === undefined ? open : openTotal;
  draws.push({ kind: 'frame', ...g.header.frame });
  draws.push({
    kind: 'text', x: 120, y: g.header.y, text: `${heading} ${total}/${g.header.total}`,
    color: g.header.color, mode: 'center',
  });
  for (let id = 0; id < cells.length; id += 1) {
    const col = id % g.cols;
    const row = Math.floor(id / g.cols);
    const x = g.x0 + col * g.pitchX;
    const y = g.y0 + row * g.pitchY;
    const isOpen = Boolean(cells[id] && cells[id].open);
    // Per-cell art: the getSwitchEnd bit (open/locked) feeds drawIcon's
    // switch value 3/0 (@0x7376c/@0x73770) — dot for locked, CMENU 15 +
    // cursor for open. sameRoom tints the cell bg (drawIcon @0x59b18 reads
    // the room table for the cell id, same routine as keywords).
    const sw = isOpen ? g.cellSwitch.open : g.cellSwitch.locked;
    const before = draws.length;
    collectionGridCellDraws({ x, y, sw, selected: id === sel, sameRoom: Boolean(cells[id] && cells[id].sameRoom), gridFocus: true, out: draws });
    for (let k = before; k < draws.length; k += 1) {
      draws[k].cell = id;
      draws[k].open = isOpen;
    }
  }
  // Selected-cell footer: dscBox(346) + edge box + num-title @281 + subject
  // @355. The locked arm rejoins the SAME furniture (@0x73844) with Text(4,20)
  // as the title — and the subject still draws for locked cells.
  {
    const f = g.footer;
    const cur = cells[sel];
    draws.push({ kind: 'dsc-box', y: f.dscY });
    draws.push({ kind: 'edge-box', ...ROP2_LEAF_GEOMETRY.keyword.footer.box });
    if (cur && !cur.open) {
      draws.push({
        kind: 'num-title', number: sel, text: String(lockedLabel ?? '???'),
        cx: 120, y: f.titleY, color: '#ffffff', catalog: false,
      });
    } else if (cur) {
      draws.push({
        kind: 'num-title', number: sel, text: String(cur.title ?? ''),
        cx: 120, y: f.titleY, color: '#ffffff', catalog: true,
      });
    }
    if (cur && cur.subject) {
      draws.push({
        kind: 'text', x: 120, y: f.subjectY, text: String(cur.subject),
        color: '#959595', mode: 'center', anchor: 1,
      });
    }
  }
  // Scrollbar iff pageCount > 1 (cmp #1 @0x737e4): the 30-cell single page
  // never draws one.
  if (Math.ceil(cells.length / g.pageSize) > 1) {
    draws.push({ kind: 'scrollbar', ...g.scrollbar, total: Math.ceil(cells.length / g.pageSize), cur: Math.floor(sel / g.pageSize) + 1 });
  }
  return { kind: 'rop2-collection', view, sel, draws };
}

export { collectionKeywordFooterDraws, describeCollectionEndmenuDraw, describeCollectionMainDraw };
