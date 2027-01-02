// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { ROP2_MENU_GEOMETRY as G } from '../../render/menu.js';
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

/* `_iKeywordAccessStatus @0xa2c90` new-run bytes (GameData_initSwitch
 *  @0x4094c-0x40964 / initForRestart @0x42228-0x42244: [3] := 2, others 0) —
 *  the in-game gate before any op17 (KeywordMenu_changeListStaus @0x58cec,
 *  called only from EventMgr_onFunctions @0x3ed48) opens a tab. */
export const KW_ACCESS_NEW_RUN = Object.freeze([0, 0, 0, 2]);

export const ROP2_MENU_NOTICES = Object.freeze({
  pickUse: G.tgm.use,
  // The combine ARM band is ItemMenu state 2 (T_GM[9] '조합할 아이템을
  // 선택하세요', render @0x5881c) — the popup label T_GM[2] is not the
  // notice (sweep-menu-leaves S9.2). Failure text = T_GM[7] (state 3
  // @0x58828), applied at the host notice site in app.js.
  pickCombine: 9,
  pickTransfer: G.tgm.transfer,
  combined: G.tgm.combine + 4, disassembled: G.tgm.disassemble + 2,
});

/**
 * @param {any} entry
 * @param {any} session
 * @param {any} epoch
 * @param {any} rev
 * @returns {boolean}
 */
export function menuQueueEntryValid(entry, session, epoch, rev) {
  if (!entry || entry.menuOwned !== true) return true;
  return entry.session === session && entry.epoch === epoch && entry.rev === rev;
}

/*
 * Modal owner. host callbacks: getSnapshot(), getRoster(), getCharRoster?(inGame),
 * getContent(), getKeywordCountByCat?(cat), onOpen/onClose/onChange. Returned API mirrors
 * the RoP1 native menu owner. Leaf element records mirror the 22-byte
 * MenuFrame records (createMenuElement), sel is the GLOBAL entry index.
 */
/** @type {Record<string, number>} */
export const OPT_NATIVE_DIR_MAP = Object.freeze({ left: -3, right: -4, up: -1, down: -2 });

/** @type {Record<string, string>} */
export const NETMANAGE_DIRECT_KEYS = Object.freeze({ OK: 'OK', CLR: 'CLR', MENU: 'CLR', left: 'left', right: 'right' });

export const NETMANAGE_5_STATES = Object.freeze(new Set([4, 5, 6, 7, 20, 23]));

export const NETMANAGE_LR_STATES = Object.freeze(new Set([5, 7, 20]));

/**
 * @param {RoP2MenuHost} host
 * @param {RoP2MenuOpts} [opts]
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
export function menuPolicy(host, opts) {
  return resolveRoP2PatchPolicy(opts?.policy ?? host?.policy);
}

/**
 * @param {any} itemCtx
 * @param {RoP2MenuHost} host
 * @param {RoP2MenuOpts} opts
 * @returns {any}
 */
export function resolveItemCtx(itemCtx, host, opts) {
  return opts?.policy
    ? Object.create(itemCtx, { policy: { value: menuPolicy(host, opts), enumerable: true } })
    : itemCtx;
}

/**
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @returns {boolean}
 */
export function allowKeywordShortClose(state, policy) {
  if (!state.quick || state.inGame !== true || state.overview || state.sub || state.installed !== 2) return false;
  if (state.kwTab) return true;
  return applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_KeyPressed:short-menu-9-grid-close', { kwTab: state.kwTab | 0 });
}

/**
 * @param {RoP2MenuState} state
 * @returns {boolean}
 */
function strictLeafTabKeyLive(state) {
  if (!state.open || state.overview || state.sub) return false;
  if (state.notice || state.popupOpen || state.transferMode) return false;
  switch (state.installed) {
    case 0: return true; // ItemMenu_keyPressed_SelectItem @0x57db8
    case 1: return state.inGame === true && !state.quick; // CharMenu @0x2fc78-0x2fc94
    case 2: return state.inGame === true && (!state.kwTab || !state.quick); // grid @0x5ad84 / strip @0x5aaf4
    case 3: return true; // MiniMap_KeyPressed @0x47a90
    case 4: return state.inGame === true; // OptMenu_KeyPressed @0x47988
    case 5: return state.quitV === null && !state.help; // SysMenu_KeyPressed @0x49e28
    default: return false;
  }
}

/**
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @returns {boolean}
 */
export function resolveLeafTabKeyLive(state, policy) {
  if (!strictLeafTabKeyLive(state)) return false;
  if (state.quick && applyRoP2Patch(policy, 'ROP2-B20', 'GameMenu:quick-block-tab-keys', { installed: state.installed, kwTab: state.kwTab | 0 })) {
    return false;
  }
  return true;
}

/**
 * @param {{ state: RoP2MenuState, host: RoP2MenuHost, top: number, selectTab: any, opts: any }} args
 * @returns {Record<string, any>}
 */
export function handleTopTabTouch({ state, host, top, selectTab, opts }) {
  if (state.selectPopup && top !== 1 && top !== 2) return { verdict: 'consume' };
  if (top === state.installed) return { verdict: 'consume' };
  const policy = menuPolicy(host, opts);
  const leavingOpt = !state.overview && state.installed === 4;
  const releaseMenuSnd = leavingOpt
    && applyRoP2Patch(policy, 'ROP2-B25', 'OptMenu_checkTouchPoint:release-menu-snd', { from: 4, to: top });
  if (releaseMenuSnd) {
    try { host.releaseMenuSnd?.(); } catch { /* expected: optional hook */ }
  }
  const t = selectTab(top, opts);
  return releaseMenuSnd ? { verdict: 'tab', tab: t, releaseMenuSnd: true } : { verdict: 'tab', tab: t };
}

/**
 * @param {RoP2MenuState} state
 * @param {Record<string, any>} hfPen
 * @param {any} getActivePen
 * @param {any} policy
 * @returns {string}
 */
export function resolveNetManageOpenPen(state, hfPen, getActivePen, policy) {
  const livePen = state.livePen ?? getActivePen();
  if (applyRoP2Patch(policy, 'ROP2-B21', 'NetMenu_drawBox:init-font-pen', { prevPen: livePen })) {
    hfPen.color = '#ffffff';
    state.livePen = '#ffffff';
    return '#ffffff';
  }
  return livePen;
}

/**
 * @param {Record<string, any>} hfPen
 * @param {RoP2MenuState} state
 * @param {any} policy
 * @param {string} site
 * @returns {void}
 */
export function resetMenuBoundaryPen(hfPen, state, policy, site) {
  if (hfPen.color === '#ffffff' && (state.livePen === null || state.livePen === '#ffffff')) return;
  if (applyRoP2Patch(policy, 'ROP2-B21', site, { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
    state.livePen = null;
  }
}
