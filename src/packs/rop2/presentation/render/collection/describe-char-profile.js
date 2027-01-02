// @ts-check
/* RoP2 collection — split module: describe-char-profile.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { ROP2_LEAF_GEOMETRY, ROP2_MENU_GEOMETRY } from '../menu.js';

import { requirePlan, collectionGridCellDraws } from './shared.js';
import { ROP2_KW_HUB_HEADER, ROP2_COLLECTION_CHAR_HEADER } from './geometry.js';
import { collectionKeywordFooterDraws } from './describe-main.js';
/*
 * Char view (S=7): the notebook CharMenu leaf in hub chrome (CharMenu_Render
 * @0x2fd80 hub arm): hub header + 1x9 pills. `cells` are { name, job }
 * roster rows. */
/**
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionCharDraw(o) {
  const { view, heading, cells, sel, openTotal, draws } = o;
  const ch = ROP2_COLLECTION_CHAR_HEADER;
  requirePlan(typeof heading === 'string' && heading.length > 0, 'char needs its hub header text');
  requirePlan(Array.isArray(cells), 'char needs its enabled-only roster');
  // An empty roster is a VALID native state (zero bank: header + no pills,
  // all input dead) — not a refusal. The cursor must be 0 when empty.
  requirePlan(Number.isInteger(sel) && sel >= 0 && (cells.length === 0 ? sel === 0 : sel < cells.length), `cursor ${sel} outside ${cells.length} rows`);
  const g = ROP2_MENU_GEOMETRY.charRows;
  const per = ROP2_LEAF_GEOMETRY.char.perPage;
  const charPage = Math.floor(sel / per);
  const start = charPage * per;
  draws.push({ kind: 'frame', ...ch.frame });
  draws.push({ kind: 'text', x: 120, y: ch.y, text: `${heading} ${openTotal ?? 0}/${ch.total}`, color: ch.color, mode: 'center' });
  const onPage = Math.min(per, Math.max(0, cells.length - start));
  for (let r = 0; r < onPage; r += 1) {
    const global = start + r;
    const y = g.y0 + g.step * r;
    const s = global === sel;
    draws.push({
      kind: 'char-row', x: 120, y, w: s ? g.wSelected : g.wNormal,
      h: g.h, anchor: 0x11, selected: s,
    });
    const row = cells[global];
    if (row) {
      draws.push({ kind: 'char-name', x: g.nameX, y: y + 2, text: String(row.name ?? ''), anchor: 1, color: s ? '#ffffff' : '#888888' });
      draws.push({ kind: 'char-job', x: g.jobX, y: y + 2, text: String(row.job ?? ''), anchor: 1, color: s ? '#ffffff' : '#888888' });
    }
  }
  if (Math.ceil(cells.length / per) > 1) {
    const bar = ROP2_LEAF_GEOMETRY.char.scrollbar;
    draws.push({ kind: 'scrollbar', x: bar.x, y: bar.y, len: bar.len, total: Math.ceil(cells.length / per), cur: charPage + 1 });
  }
  return { kind: 'rop2-collection', view, sel, draws };
}

/*
 * Keyword view (S=8): mirrors menu.js keywordLeafDraws EXACTLY (same consts,
 * same op shapes; the hub lists countAll — the adapter passes isOn=null)
 * with the hub extras FIRST: the hub fill (80,140,84,20) paints before
 * drawBg (@0x5a954 → @0x5a878) and the count/165 header text paints after
 * it (@0x5a8b4, no frame). */
/**
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionKeywordDraw(o) {
  const {
    view, heading, sel, cat, gridFocus, content, kwSwitch, kwAccess, mapIndex,
    openTotal, activePolicy, draws,
  } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const g = ROP2_MENU_GEOMETRY.keyword;
  requirePlan(content && Number.isInteger(cat) && cat >= 0 && cat < 4, 'keyword needs its tab 0..3');
  requirePlan(typeof kwSwitch === 'function', 'keyword needs its live switch reader');
  /** @type {(id:number)=>number} */
  const getSwitch = (id) => {
    const v = kwSwitch(id);
    return Number.isInteger(v) ? v : 0;
  };
  const hh = ROP2_KW_HUB_HEADER;
  draws.push({ kind: 'rect', ...hh.fill });
  const ids = [];
  for (const row of content.keywords || []) {
    if (row.category === cat) ids.push(row.id);
  }
  const total = ids.length;
  const kwPages = Math.max(1, Math.ceil(total / kw.perPage));
  const clamped = Math.max(0, Math.min(Math.max(0, total - 1), sel | 0));
  const kwPage = Math.min(kwPages - 1, Math.floor(clamped / kw.perPage));
  const start = kwPage * kw.perPage;
  const onPage = Math.min(kw.perPage, Math.max(0, total - start));
  const map = Number.isInteger(mapIndex) ? mapIndex : 0;
  for (let i = 0; i < onPage; i += 1) {
    const c = i % kw.cols;
    const r = Math.floor(i / kw.cols);
    const x = g.cells.x0 + c * g.cells.pitchX;
    const y = g.cells.y0 + r * g.cells.pitchY;
    const id = ids[start + i];
    const row = content.keywordById?.get(id);
    if (row === undefined || row === null) continue;
    collectionGridCellDraws({ x, y, sw: getSwitch(id), selected: (start + i) === clamped, sameRoom: row.roomIdx === map, gridFocus, out: draws });
  }
  draws.push({ kind: 'kw-strip-fill', ...kw.strip.fill });
  for (let i = 0; i < g.cats.count; i += 1) {
    const x = kw.strip.x0 + i * kw.strip.step;
    const current = i === cat;
    draws.push({ kind: 'kw-tab', bank: 'CMENU', child: current ? kw.strip.childCurrent : kw.strip.childNormal, x: current ? x - 1 : x, y: kw.strip.y, anchor: kw.strip.anchor });
  }
  if (!gridFocus) {
    draws.push({ kind: 'kw-tab-cursor', bank: 'CMENU', child: kw.icons.cursor, x: kw.strip.x0 + cat * kw.strip.step + kw.strip.cursorDx, y: kw.strip.cursorY, anchor: 9 });
  }
  if (kwPages > 1) draws.push({ kind: 'scrollbar', x: g.scrollbar.x, y: g.scrollbar.y, len: g.scrollbar.len, total: kwPages, cur: kwPage + 1 });
  const footer = kw.footer;
  // KeywordMenu_drawBg @0x5a100..0x5a114: drawItemDscBox(H - 0x36) = 346 —
  // the leaf table carries no y (it read undefined and the box never drew).
  const dscY = ROP2_MENU_GEOMETRY.dscBox.y;
  const tgm = ROP2_MENU_GEOMETRY.tgm;
  const tmain = ROP2_MENU_GEOMETRY.tmainm;
  /** @type {(bank:string,id:number)=>(string|null)} */
  const bankText = (bank, id) => {
    const entries = content.textBanks?.[bank]?.entries;
    return (entries && typeof entries[id] === 'string') ? entries[id] : null;
  };
  // KeywordMenu_drawBg @0x5a118..0x5a14c reads _iKeywordAccessStatus[currentType]
  // even out of game and returns when zero after drawing the footer box.
  // No edge-box, numbered heading, room or route text is drawn.
  collectionKeywordFooterDraws({
    draws, content, footer, row: null, map, cat, bankText, tgm, tmain,
    kwAccess, activePolicy, ids, clamped, getSwitch, gridFocus, dscY,
  });
  requirePlan(typeof heading === 'string' && heading.length > 0, 'keyword needs its hub count header text');
  draws.push({ kind: 'text', x: 120, y: hh.textY, text: `${heading} ${openTotal ?? 0}/${hh.total}`, color: hh.color, mode: 'center', anchor: 1 });
  return { kind: 'rop2-collection', view, sel: clamped, cat, gridFocus, draws };
}

/**
 * Char fields for a known char row (nothing when the row is missing).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile fields
 * @returns {void}
 */
function pushCollectionProfileFields(draws, o) {
  const { pf, row, tgm, gmText } = o;
  if (!row) return;
  draws.push({ kind: 'ci-icon', bank: 'CMENU', child: pf.fields.sexChild0 + (row.sex | 0), x: pf.fields.x, y: pf.fields.iconY, anchor: 9 });
  draws.push({ kind: 'ci-field', text: row.name ?? '', x: pf.fields.x, y: pf.fields.nameY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: `${row.age ?? 0}${gmText(tgm.ageUnit)}`, x: pf.fields.x, y: pf.fields.ageY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: `${row.height ?? 0}${gmText(tgm.heightUnit)}`, x: pf.fields.x, y: pf.fields.heightY, anchor: pf.fields.anchor, color: pf.fields.color });
  draws.push({ kind: 'ci-field', text: row.job ?? '', x: pf.fields.x, y: pf.fields.jobY, anchor: pf.fields.anchor, color: pf.fields.color });
}

/**
 * One profile-grid cell + its icon/badge/cursor ops (drawIcon 0x2eca4).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o cell fields
 * @returns {void}
 */
function pushCollectionProfileCell(draws, o) {
  const { pf, x, y, selected, sw } = o;
  draws.push({ kind: 'ci-cell', x, y, size: pf.grid.cell, radius: pf.grid.radius, alphaPct: pf.grid.alphaPct, rgb: selected ? pf.grid.selFill : pf.grid.normalFill });
  if (sw >= 1 && sw <= 3) draws.push({ kind: 'ci-grid-icon', bank: 'CMENU', child: selected ? pf.grid.childSelected : pf.grid.childNormal, x: x + pf.grid.iconDx, y: y + pf.grid.iconDy, anchor: 9 });
  if (sw === 2) draws.push({ kind: 'ci-grid-badge', bank: 'CMENU', child: selected ? pf.grid.badgeSel : pf.grid.badgeNormal, x: x + pf.grid.badgeDx, y: y + pf.grid.badgeDy, anchor: 9 });
  if (selected) draws.push({ kind: 'ci-cursor', bank: 'CMENU', child: pf.grid.cursorChild, x, y: y + pf.grid.cursorDy, anchor: 9 });
}

/**
 * The enabled-only 5x2 profile grid. Returns the ids/cursor/total the
 * footer title reads.
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile grid fields
 * @returns {Record<string, any>}
 */
function pushCollectionProfileGrid(draws, o) {
  const { content, pf, sel, charId, getSwitch } = o;
  const ids = [];
  for (const p of content.profiles || []) {
    if (p.char === charId && getSwitch(p.id) !== 0) ids.push(p.id);
  }
  const elemTotal = ids.length;
  const per = pf.grid.perPage;
  const clamped = Math.max(0, Math.min(Math.max(0, elemTotal - 1), sel | 0));
  const pageStart = Math.floor(clamped / per) * per;
  const onPage = Math.min(per, Math.max(0, elemTotal - pageStart));
  for (let i = 0; i < onPage; i += 1) {
    const c = i % pf.grid.cols;
    const r = Math.floor(i / pf.grid.cols);
    const x = pf.grid.x0 + c * pf.grid.pitchX;
    const y = pf.grid.y0 + r * pf.grid.pitchY;
    const selected = (pageStart + i) === clamped;
    const id = ids[pageStart + i];
    const sw = id === undefined ? 0 : getSwitch(id);
    pushCollectionProfileCell(draws, { pf, x, y, selected, sw });
  }
  return { ids, clamped, elemTotal };
}

/**
 * Footer edge box + numbered title for the profile grid.
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o profile footer fields
 * @returns {void}
 */
function pushCollectionProfileFooter(draws, o) {
  const { content, pf, tgm, gmText, ids, clamped, elemTotal, getSwitch } = o;
  draws.push({ kind: 'edge-box', ...pf.footer.box });
  if (elemTotal > 0) {
    const prof = content.profileById?.get(ids[clamped]);
    const known = prof ? getSwitch(prof.id) >= 1 : false;
    draws.push({ kind: 'num-title', number: clamped, text: known ? (prof?.subject ?? '') : gmText(tgm.unknownKeyword), cx: pf.footer.titleX, y: pf.footer.titleY, color: pf.fields.color, catalog: known });
  }
}

/**
 * Profile view (S=7b): mirrors menu.js profileLeafDraws EXACTLY (same
 * consts, same op shapes): band + portrait + labels + fields + 5x2
 * enabled-only grid + edge-box footer. `sel` is the grid cursor.
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionProfileDraw(o) {
  const {
    view, sel, content, charId, profileSwitch, charAction, tick, draws,
  } = o;
  const pf = ROP2_LEAF_GEOMETRY.profile;
  requirePlan(content && Number.isInteger(charId), 'profile needs its char');
  requirePlan(typeof profileSwitch === 'function', 'profile needs its live switch reader');
  /** @type {(id:number)=>number} */
  const getSwitch = (id) => {
    const v = profileSwitch(id);
    return Number.isInteger(v) ? v : 0;
  };
  const row = content.charById?.get(charId);
  draws.push({ kind: 'ci-band', ...pf.band, rgb: '#000000' });
  const action = Number.isInteger(charAction) ? charAction : pf.portrait.actionNormal;
  draws.push({ kind: 'ci-portrait', sprite: `CH_${String(charId).padStart(2, '0')}`, action, dir: 0, x: pf.portrait.x, y: pf.portrait.y, anchor: pf.portrait.anchor, tick });
  for (let k = 0; k < pf.labels.count; k += 1) {
    draws.push({ kind: 'ci-label', bank: pf.labels.bank, child: pf.labels.child0 + k, x: pf.labels.x, y: pf.labels.y0 + pf.labels.step * k, anchor: 9 });
    draws.push({ kind: 'ci-sep', ...pf.separators, y: pf.separators.y0 + pf.separators.step * k });
  }
  const tgm = ROP2_MENU_GEOMETRY.tgm;
  /** @type {(id:number)=>string} */
  const gmText = (id) => content.textBanks?.['t/T_GM']?.entries?.[id] ?? '';
  pushCollectionProfileFields(draws, { pf, row, tgm, gmText });
  const grid = pushCollectionProfileGrid(draws, { content, pf, sel, charId, getSwitch });
  pushCollectionProfileFooter(draws, {
    content, pf, tgm, gmText, ids: grid.ids, clamped: grid.clamped, elemTotal: grid.elemTotal, getSwitch,
  });
  return { kind: 'rop2-collection', view, sel: grid.clamped, charId, draws };
}

export { describeCollectionProfileDraw, describeCollectionCharDraw, describeCollectionKeywordDraw };
