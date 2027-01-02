// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { netManageKey } from '../net-manage.js';
import { ROP2_TAB_COUNT } from '../../render/menu.js';
import { optMenuKeyVerdict, saveFlowGate, secondaryCursorShift } from '../secondary.js';
import { NETMANAGE_5_STATES, NETMANAGE_DIRECT_KEYS, NETMANAGE_LR_STATES, OPT_NATIVE_DIR_MAP, allowKeywordShortClose, menuPolicy } from './shared.js';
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
 * @param {string} code
 * @param {any} st
 * @returns {string | null}
 */
function mapNetManageKeyCode(code, st) {
  if (code in NETMANAGE_DIRECT_KEYS) return NETMANAGE_DIRECT_KEYS[code];
  if ((code === '4' || code === '6') && NETMANAGE_LR_STATES.has(st)) return code === '4' ? 'left' : 'right';
  if (code === '5' && NETMANAGE_5_STATES.has(st)) return 'OK';
  if (code === '1' && (st === 4 || st === 6)) return 'OK';
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuNetManage(m, code, opts) {
  const mapped = mapNetManageKeyCode(code, m.state.netmanage.netState);
  if (mapped === null) return { verdict: 'consume' };
  const netOpts = { inGame: m.state.inGame !== false, policy: opts?.policy ?? m.host.policy };
  return { verdict: 'netmanage', intent: m.applyNetManageResult(netManageKey(m.state.netmanage, mapped, netOpts)) };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {any}
 */
function keyMenuSaveOrSubLeaf(m, code, opts = null) {
  const { state, host, bump, itemLeafActive, itemKey, kwImgKey } = m;
  if (state.installed === 5 && !state.overview) {
    const gate = saveFlowGate(state.saveStep);
    if (gate.swallow) {
      if (!gate.ack) return { verdict: 'save-busy' };
      state.saveStep = 0;
      bump();
      host.onChange?.();
      return { verdict: 'save-ack', intent: { type: 'save-ack' } };
    }
  }
  if (itemLeafActive() && !state.notice) {
    const r = itemKey(code, opts);
    const cls = code === 'MENU' || code === 'CLR' ? 'clr' : (code === 'OK' ? 'ok' : 'move');
    const verdict = r.intent?.type === 'enter-tab' ? 'tab-key' : cls;
    return r.intent?.type === 'enter-tab'
      ? { verdict, intent: r.intent, tab: r.intent.tab }
      : { verdict, intent: r.intent };
  }
  if (state.sub === 'keyword-dsc' && ((state.kwImg !== null && state.kwImg !== undefined) || code === '0')) {
    return (code === '0' || code === 'MENU' || code === 'CLR')
      ? { verdict: 'kw-img', intent: kwImgKey() }
      : { verdict: 'consume' };
  }
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
function keyMenuNavOrTab(m, code, opts) {
  const { state, host, close, cancel, confirm, leafTabKeyLive, selectToggle, selectTab } = m;
  if (code === 'MENU' || code === 'CLR') return { verdict: 'clr', intent: cancel(opts) };
  if (code === '7') {
    if (state.quick && state.inGame === true && !state.overview && !state.sub && state.installed === 1) {
      close(opts);
      return { verdict: 'short-close', intent: { type: 'closed' } };
    }
    return { verdict: 'consume' };
  }
  if (code === '1' || code === '3') {
    if (!leafTabKeyLive(opts)) return { verdict: 'consume' };
    const t = state.selectPopup ? selectToggle() : state.tab + (code === '1' ? -1 : 1);
    return { verdict: 'tab-key', tab: selectTab(t, opts) };
  }
  if (code === '9') {
    if (allowKeywordShortClose(state, menuPolicy(host, opts))) {
      close(opts);
      return { verdict: 'short-close', intent: { type: 'closed' } };
    }
    return { verdict: 'consume' };
  }
  if (code === 'OK') return { verdict: 'ok', intent: confirm(opts) };
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuOptLeaf(m, code, opts) {
  const { state, bump, host, cancel } = m;
  const nativeCode = OPT_NATIVE_DIR_MAP[code];
  const v = optMenuKeyVerdict(nativeCode, state.sel, true);
  if (v.action === 'cycle') {
    return { verdict: 'opt-cycle', intent: { type: 'opt-cycle', row: state.sel, direction: v.direction } };
  }
  if (v.action === 'cursor') {
    state.sel = secondaryCursorShift(state.sel, nativeCode, 8);
    bump();
    host.onChange?.();
    return { verdict: 'move' };
  }
  if (v.action === 'clr') return { verdict: 'clr', intent: cancel(opts) };
  return { verdict: 'consume' };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} opts
 * @returns {Record<string, any>}
 */
function keyMenuDirection(m, code, opts) {
  const { state, bump, host, selectToggle, move, takeDscIntent } = m;
  if (state.overview && !state.sub) {
    if (code === 'up' || code === 'down') return { verdict: 'consume' };
    const t = state.selectPopup ? selectToggle()
      : (((state.tab + (code === 'left' ? -1 : 1)) % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
    state.tab = t;
    state.installed = t;
    bump();
    host.onChange?.();
    return { verdict: 'tab-wrap' };
  }
  if (state.installed === 4 && !state.overview) return keyMenuOptLeaf(m, code, opts);
  if (state.installed === 5 && !state.overview && (code === 'left' || code === 'right') && !state.help && state.quitV === null) {
    return { verdict: 'consume' };
  }
  move(code, opts);
  const intent = takeDscIntent();
  return { verdict: 'move', ...(intent ? { intent } : {}) };
}

/* Softkey/keyboard dispatch with native key codes (GameFrame_KeyProc,
 *  MenuFrame_isOkKey 0x6132c: OK=-5/'5', CANCEL=-16, UP/DOWN/LEFT/RIGHT). */
/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
export function menuKey(m, code, opts = null) {
  const { state } = m;
  if (!state.open) return { verdict: 'inert' };
  if (state.netmanage) return keyMenuNetManage(m, code, opts);
  const subLeafResult = keyMenuSaveOrSubLeaf(m, code, opts);
  if (subLeafResult) return subLeafResult;
  const navResult = keyMenuNavOrTab(m, code, opts);
  if (navResult) return navResult;
  if (code === 'up' || code === 'down' || code === 'left' || code === 'right') return keyMenuDirection(m, code, opts);
  return { verdict: 'consume' };
}
