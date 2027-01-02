// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { shiftCurSel3 } from '../item-menu.js';
import { ROP2_LEAF_GEOMETRY as L, ROP2_MENU_GEOMETRY as G, menuShiftCurSel, menuShiftRow, rop2HelpPageLines } from '../../render/menu.js';
import { helpKeyOutcome, quitConfirmToggle, saveFlowGate } from '../secondary.js';
import { OPT_NATIVE_DIR_MAP } from './shared.js';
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
 * @param {RoP2MenuOwner} m
 * @param {boolean} upDown
 * @param {number} profileTotal
 * @param {RoP2MenuOpts} opts
 * @returns {void}
 */
export function applyMenuCharInfoUpDownBug(m, upDown, profileTotal, opts) {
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
export function moveMenuCharDscSub(m, dir, leftRight, upDown) {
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
export function moveMenuKeywordDscSub(m, dir, leftRight, upDown) {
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
export function moveMenuKeywordTab(m, dir, leftRight) {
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
export function moveMenuSysTab(m, dir, leftRight) {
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
