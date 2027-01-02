// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { itemLeafTouch } from '../item-menu.js';
import { createRoP2NetManage, netManageTap } from '../net-manage.js';
import { ROP2_LEAF_GEOMETRY as L, ROP2_MENU_GEOMETRY as G, menuCurPage, menuEntriesOnPage, menuStartIdx } from '../../render/menu.js';
import { optMenuTapOutcome, secondaryCancelZoneAt } from '../secondary.js';
import { charRowAt, inArrowLeft, inArrowRight, inCancel, inSubtitle, inZone, keywordCatAt, keywordCellAt, keywordScrollAt, optRowAt, profileCellAt, stripTabAt, topTabAt } from './hit-tests.js';
import { handleTopTabTouch, menuPolicy, resolveItemCtx, resolveNetManageOpenPen } from './shared.js';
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
 * @param {RoP2MenuOwner} m
 * @param {number} x
 * @param {number} y
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
export function menuTouchActiveItemLeaf(m, x, y, opts = null) {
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
export function menuTouch(m, x, y, opts = null) {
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
