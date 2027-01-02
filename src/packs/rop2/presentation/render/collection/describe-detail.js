// @ts-check
/* RoP2 collection — split module: describe-detail.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { rop2DscFurniture } from '../menu.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';

import { requirePlan } from './shared.js';
import {
  describeCollectionProfileDraw,
  describeCollectionCharDraw,
  describeCollectionKeywordDraw,
} from './describe-char-profile.js';
import { describeCollectionEndmenuDraw, describeCollectionMainDraw } from './describe-main.js';
import { ROP2_COLLECTION_GALLERY, ROP2_COLLECTION_DSC } from './geometry.js';
/*
 * The CharDsc title pen (ORIGINAL-BUG P2-S07-R4-V02 / P2-S12-R4-02):
 * CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before
 * HF_SetColor(0xffffff) @0x2e964, inheriting the active HF pen; the B21
 * patch then forces explicit white. */
/**
 * @param {Record<string, any>} o detail fields
 * @returns {string}
 */
function resolveCollectionDetailTitleColor(o) {
  if (o.dscKind !== 'profile') return '#ffffff';
  const inheritedTitle = o.headingColor ?? o.activePen ?? o.hfPen?.color ?? o.pen ?? '#ffffff';
  if (inheritedTitle !== '#ffffff' && applyRoP2Patch(o.activePolicy, 'ROP2-B21', 'CharDscMenu_drawText:explicit-white-title-pen', { inheritedTitle })) return '#ffffff';
  return inheritedTitle;
}

/**
 * The detail title/body lines per kind (heard/unacquired/locked/open).
 * @param {CollectionDrawOp[]} draws
 * @param {Record<string, any>} o detail line fields
 * @returns {void}
 */
function pushCollectionDetailLines(draws, o) {
  const { detail, dscKind, sw, number, label, labels, page, f } = o;
  const paintDesc = () => {
    const body = String(detail.body ?? '');
    if (body.length > 0) {
      draws.push({
        kind: 'desc', x: f.body.x, y: f.body.y, width: f.body.w,
        maxLines: f.body.lines, color: '#ffffff', text: body, page,
      });
    }
  };
  if (dscKind === 'keyword' && sw === 1) {
    // Heard (sw1): T_GM[32] @191 + T_GM[29] @225, no body (@0x59788/0x597e4).
    draws.push({ kind: 'text', x: 120, y: f.titleY, text: String(labels?.kwHeardTitle ?? label), color: '#ffffff', mode: 'center', anchor: 1 });
    draws.push({ kind: 'text', x: 120, y: 225, text: String(labels?.kwHeardLine ?? label), color: '#ffffff', mode: 'center', anchor: 1 });
  } else if (dscKind === 'keyword' && sw === 0) {
    // Unacquired: num-title Text(4,19) @191 + label @225, no body (@0x5966c, CY+25=225 @0x596c0).
    draws.push({ kind: 'num-title', number, text: label, cx: 120, y: f.titleY, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', x: 120, y: 225, text: label, color: '#ffffff', mode: 'center', anchor: 1 });
  } else if (dscKind === 'end' && sw === 0) {
    // Locked ending: num-title Text(4,20) @191 + Text(4,20) @225 (CY+25,
    // NOT the 216 open-subject row), no body (selectKeyword skips
    // initPageText @0x731e0; drawText @0x73294-0x7331c).
    draws.push({ kind: 'num-title', number, text: label, cx: 120, y: f.titleY, color: '#ffffff', catalog: false });
    draws.push({ kind: 'text', x: 120, y: 225, text: label, color: '#ffffff', mode: 'center', anchor: 1 });
  } else {
    const titleColor = resolveCollectionDetailTitleColor(o);
    draws.push({ kind: 'num-title', number, text: detail.title, cx: 120, y: f.titleY, color: titleColor, catalog: true });
    paintDesc();
    // (The ic/IMG_CU_%02d illustration is the hub adapter's '0'-key overlay,
    // KeywordDscMenu_KeyPressed @0x5afa8 / Render @0x59984 — not a plan op.)
  }
}

/**
 * Detail view (S=8d/9d/7c): the shared page-text furniture plus the locked
 * lines per kind; `sw` is the native switch (keyword 0/1/2+, end 0/1,
 * profile any — CharDsc is ungated).
 * @param {Record<string, any>} o describe inputs plus draws/activePolicy
 * @returns {CollectionPlan}
 */
function describeCollectionDetailDraw(o) {
  const {
    view, sel, detail, dscKind, lockedLabel, labels, page, pages,
    headingColor, activePen, hfPen, pen, listTotal, activePolicy, draws,
  } = o;
  const f = ROP2_COLLECTION_DSC;
  /** @type {any[]} */ const notes = [];
  requirePlan(detail && typeof detail.title === 'string' && detail.title.length > 0, 'detail needs its catalog title');
  requirePlan(dscKind === 'keyword' || dscKind === 'end' || dscKind === 'profile', `bad detail kind ${dscKind}`);
  const sw = Number.isInteger(detail.sw) ? detail.sw : 0;
  const number = Number.isInteger(detail.number) ? detail.number : 0;
  const label = String(lockedLabel ?? labels?.locked ?? '???');
  // The shared native furniture (KeywordDscMenu_drawBg @0x58ff8 for
  // keyword + EndDsc, CharDscMenu_drawBg @0x2e988 for profiles): the ENTRY
  // arrows show while the list holds > 1 entry, the dot row per routine.
  draws.push(...rop2DscFurniture(dscKind === 'profile' ? 'profile' : 'keyword', Number.isInteger(listTotal) ? listTotal : 0));
  pushCollectionDetailLines(draws, {
    detail, dscKind, sw, number, label, labels, page, f,
    headingColor, activePen, hfPen, pen, activePolicy,
  });
  if (pages > 1) draws.push({ kind: 'scrollbar', ...f.scrollbar, total: pages, cur: page + 1 });
  // Read marks (written by the ADAPTER on open — selectKeyword @0x58ef8 /
  // selectInfo @0x2e840): keyword + profile mark 2→3; EndDsc has NO mark.
  const readMark = dscKind === 'keyword' || dscKind === 'profile';
  return { kind: 'rop2-collection', view, sel, dscKind, page, pages, readMark, notes, draws };
}

/**
 * LEGACY gallery (INVENTED surface — sibling HOLE pin only, never painted
 * live): the catalog rows, the detail peek and the close line.
 * @param {Record<string, any>} o describe inputs plus draws
 * @returns {CollectionPlan}
 */
function describeCollectionGalleryDraw(o) {
  const { view, heading, rows, sel, detail, draws } = o;
  // LEGACY gallery (INVENTED surface — sibling HOLE pin only, never painted live).
  requirePlan(typeof heading === 'string' && heading.length > 0, 'hub needs its heading strip label');
  requirePlan(Array.isArray(rows) && rows.length > 0, 'gallery needs its catalog rows (fail closed, never an empty hub)');
  requirePlan(Number.isInteger(sel) && sel >= 0 && sel < rows.length, `cursor ${sel} outside ${rows.length} rows`);
  for (const label of rows) {
    requirePlan(typeof label === 'string' && label.length > 0, 'hub rows must be real catalog strings (empty label refused)');
  }
  {
    const geo = ROP2_COLLECTION_GALLERY;
    const y0 = ROP2_COLLECTION_GALLERY.y0;
    draws.push({ kind: 'text', x: 120, y: 106, text: heading, color: '#ffffff', mode: 'center' });
    for (let i = 0; i < rows.length; i += 1) {
      const y = y0 + i * geo.step;
      const s = i === sel;
      draws.push({
        kind: 'sel-rect', x: geo.rect.centreX, y, w: geo.rect.w, h: geo.rect.h,
        anchor: geo.rect.anchor, selected: s,
      });
      draws.push({
        kind: 'text', x: geo.text.x, y: y + geo.text.dy, text: rows[i],
        color: s ? '#ffffff' : '#6e6e6e', mode: 'center',
      });
    }
    if (view === 'detail' && detail) {
      requirePlan(typeof detail.title === 'string' && detail.title.length > 0, 'detail needs its catalog title');
      const body = String(detail.body ?? '');
      if (body.length > 0) {
        draws.push({ kind: 'text', x: 120, y: 340, text: body.slice(0, 48), color: '#ffffff', mode: 'center' });
      }
    }
    draws.push({ kind: 'text', x: 120, y: 392, text: '닫기', color: '#6e6e6e', mode: 'center' });
    return { kind: 'rop2-collection', view, sel, draws };
  }
}

/** Per-field defaults for describeRoP2CollectionDraw (applied only when
 *  the caller's field is undefined, exactly like parameter defaults). */
/** @type {Record<string, any>} */
const COLLECTION_DRAW_DEFAULTS = Object.freeze({
  view: 'main', heading: '', rows: [], sel: 0, detail: null,
  percent: null, popup: '', cells: null, openTotal: null, dscKind: 'keyword',
  page: 0, pages: 1, lockedLabel: null, popupState: 0, reward: null,
  popupText: '', cat: 0, gridFocus: true, content: null, kwSwitch: null,
  kwAccess: null, mapIndex: 0, charId: 0, profileSwitch: null, charAction: null,
  tick: 0, labels: null, listTotal: null, headingColor: null, activePen: null,
  hfPen: null, pen: null, policy: null,
});
const COLLECTION_DRAW_KEYS = Object.freeze(Object.keys(COLLECTION_DRAW_DEFAULTS));

/**
 * Merge caller fields over the defaults (undefined fields keep the
 * default, matching destructured-parameter semantics).
 * @param {Record<string, any>} input
 * @returns {Record<string, any>}
 */
function normalizeCollectionDrawInput(input) {
  const o = { ...COLLECTION_DRAW_DEFAULTS };
  for (const key of COLLECTION_DRAW_KEYS) {
    const value = input[key];
    if (value !== undefined) o[key] = value;
  }
  return o;
}

/**
 * @param {Record<string, any>} [input] the view inputs (see the native
 *   draw plans doc above)
 * @returns {CollectionPlan}
 */
export function describeRoP2CollectionDraw(input = {}) {
  const o = normalizeCollectionDrawInput(input);
  o.activePolicy = resolveRoP2PatchPolicy(o.policy);
  requirePlan(
    o.view === 'main' || o.view === 'endmenu' || o.view === 'keyword' || o.view === 'char' || o.view === 'profile' || o.view === 'gallery' || o.view === 'detail',
    `bad view ${o.view}`,
  );
  // NO clear: native Collection_Render opens straight into drawBack (push/
  // setup @0x744c0-0x744d0, then bl drawBack @0x744d4) — the hub sits on the
  // notebook backdrop, never on black. The host paints drawBack underneath.
  o.draws = [{ kind: 'menu-backdrop' }];
  if (o.view === 'main') return describeCollectionMainDraw(o);
  if (o.view === 'endmenu') return describeCollectionEndmenuDraw(o);
  if (o.view === 'char') return describeCollectionCharDraw(o);
  if (o.view === 'keyword') return describeCollectionKeywordDraw(o);
  if (o.view === 'profile') return describeCollectionProfileDraw(o);
  if (o.view === 'detail') return describeCollectionDetailDraw(o);
  return describeCollectionGalleryDraw(o);
}
