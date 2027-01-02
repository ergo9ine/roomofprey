// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { createRoP2NetManage } from '../net-manage.js';
import { saveFlowGate, saveFlowSelect } from '../secondary.js';
import { KW_ACCESS_NEW_RUN, menuPolicy, resolveNetManageOpenPen } from './shared.js';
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
export function confirmCharSubOrLeaf(m) {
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
export function confirmKeywordSubOrLeaf(m, opts) {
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
export function confirmOptOrSysLeaf(m, opts) {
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
