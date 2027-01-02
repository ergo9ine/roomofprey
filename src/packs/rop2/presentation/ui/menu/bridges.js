// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch, getActiveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { itemLeafKey, nativeBag } from '../item-menu.js';
import { ROP2_NETMANAGE_CONNECT_CELLS, netManageBodyPen, netManageConnectingTimeout } from '../net-manage.js';
import { resolveItemCtx } from './shared.js';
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
 * NetManage 'options' return: close the leaf back to the opt rows.
 * ROP2-B03 gating: the native state-4 CLR reopens OptMenu(1,7) and
 * OptMenu_synch 0x45a38 overwrites the before-snapshot with the live
 * values, so the later ifChangeThenSave skips the save. Patched mode
 * keeps the dirty snapshot so the ordinary Options close persists the
 * edit; strict-original re-synchs the host-owned snapshot via the resync
 * hook. Both modes synchronize livePen/hfPen to the NetMenu pen.
 * @param {any} m
 * @param {boolean} wasConnecting
 * @returns {{ type: string }}
 */
function applyNetManageOptionsReturn(m, wasConnecting) {
  const { state, host, hfPen, bump, clearTouchPoint } = m;
  const policy = host?.patchPolicy ?? host?.policy ?? getActiveRoP2PatchPolicy();
  state.livePen = state.netmanage?.pen ?? state.netmanage?.fontColor ?? state.livePen;
  if (state.livePen) hfPen.color = state.livePen;
  if (!applyRoP2Patch(policy, 'ROP2-B03', 'netmanage.keepDirtySnapshot')) {
    try { host.onNetManageOptionsResync?.(); } catch { /* expected: optional host hook */ }
  }
  state.netmanage = null;
  clearTouchPoint();
  if (wasConnecting) host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return { type: 'netmanage-options' };
}

/**
 * Apply a NetManage machine result: 'options' closes the leaf back to
 * the opt rows, 'exit-root' leaves the whole GameMenu (the native
 * FreeRes + MenuFrame_OnMsgOpen(1) 0x6c900/0x6ce44).
 * @param {any} m
 * @param {any} r
 * @returns {any}
 */
export function applyRoP2NetManageResult(m, r) {
  const { state, host, bump, close, clearTouchPoint } = m;
  const wasConnecting = state.netmanage?.netState === 24;
  const count = r.nextSmsCount ?? null;
  if (count !== null) host.onSmsCount?.(count);
  if (count !== null && r.ack) {
    try { host.onSmsAck?.(count); } catch { /* expected: storage best-effort */ }
  }
  if (r.effect === 'options') return applyNetManageOptionsReturn(m, wasConnecting);
  if (r.effect === 'exit-root') {
    state.netmanage = null;
    clearTouchPoint();
    if (wasConnecting) host.networkCadence?.(false);
    bump();
    close();
    return { type: 'exit-root' };
  }
  if (r.effect === 'state-20') {
    // NetMenu_select @0x6cac4: state 6 OK with SMS count <= 2 calls
    // MenuFrame_Initialize(1) -> sets _bInGame = 0, then NetMenu_OnStateMsgOpen(1, 20)
    // mounting state 20 on the main menu.
    state.netmanage = null;
    bump();
    close();
    return { type: 'netmanage-handoff', targetState: 20 };
  }
  state.netmanage = r.state;
  // S18-17: Network_SMS_Con_Agree selects 5 FPS (200 ms) with state 24;
  // Network_Error/Close restore the menu cadence.
  if (!wasConnecting && r.state?.netState === 24) host.networkCadence?.(true);
  else if (wasConnecting && r.state?.netState !== 24) host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return null;
}

/* ---- the ITEM leaf: the native ItemMenu/ItemPop/CharSelMenu machine in
 *  ./itemmenu.js (Unicorn-pinned, tests/rop2-parity-items-menus.test.js).
 *  popupOpen / mergeFirst / transferDisabled are the derived views the
 *  painter and the host read (itemState 1 / 2 / _itemPopupEnable[3]). */
/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
export function createMenuItemCtx(m) {
  const { state, host } = m;
  return {
    bag: () => nativeBag((host.getSnapshot?.() ?? {}).inventory),
    get content() { return host.getContent?.() ?? null; },
    get policy() { return host.policy ?? null; },
    enableChars: () => (host.getRoster?.() ?? []).length, // GameData_getCountEnableChar(0) = the passable roster
    roster: () => host.getRoster?.() ?? [], // _enAbledCharIdx (mode 0)
    gameTab: () => state.tab, // _gameMenu[0]
    quick: () => state.quick === true,
    inGame: () => state.inGame !== false,
  };
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuSyncItemViews(m) {
  const { state } = m;
  state.popupOpen = state.itemState === 1;
  state.mergeFirst = state.itemState === 2 ? state.popupSlot : null;
  state.transferDisabled = state.transferFlag === -2;
}

/* The item element (or its CharSelMenu picker) owns keys and taps. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
export function menuItemLeafActive(m) {
  const { state } = m;
  return state.open && ((!state.overview && state.installed === 0 && !state.sub) || state.transferMode === true);
}

/* Apply one itemmenu.js verdict: element swaps (GameMenu_SetElementFunc /
 *  GameMenu_select / GameMenu_Close / GameFrame) and the host intent. */
/**
 * @param {RoP2MenuOwner} m
 * @param {any} r
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
export function menuApplyItemResult(m, r, opts = null) {
  const { state, host, bump, clearTouchPoint, selectTab, syncItemViews } = m;
  syncItemViews();
  let intent = r.intent ?? null;
  if (state.transferMode !== m.lastTransferMode) {
    clearTouchPoint();
    m.lastTransferMode = state.transferMode;
  }
  if (state.transferMode) { state.installed = 1; } // CharMenu_Render draws the picker; _gameMenu[0] stays 0
  else if (!state.overview && !r.leave) state.installed = 0;
  if (r.leave === 'root') {
    state.overview = true; // GameMenu_SetElementFunc: elem[0] stands
    clearTouchPoint();
    intent = { type: 'to-overview' };
  } else if (r.leave && typeof r.leave === 'object') {
    const t = selectTab(r.leave.tab, opts); // GameMenu_select(elem[0])
    intent = { type: 'enter-tab', tab: t };
  }
  if (intent && r.initUseData) intent = { ...intent, initUseData: true };
  if (r.sfx) intent = { ...(intent ?? { type: 'item-notify' }), sfx: r.sfx };
  bump();
  host.onChange?.();
  return { verdict: r.verdict, intent };
}

/** @type {Record<string, number>} */
const ITEM_KEY_CODES = Object.freeze({ OK: -5, CLR: -16, MENU: -16, up: -1, down: -2, left: -3, right: -4 });

/**
 * @param {any} code
 * @returns {number | null}
 */
function itemKeyCode(code) {
  if (Number.isInteger(code)) return code;
  if (Object.hasOwn(ITEM_KEY_CODES, code)) return ITEM_KEY_CODES[code];
  if (typeof code === 'string' && /^[0-9*#]$/.test(code)) return code.charCodeAt(0);
  return null;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {string} code
 * @param {RoP2MenuOpts} [opts]
 * @returns {Record<string, any>}
 */
export function menuItemKey(m, code, opts = null) {
  const { state, host, itemCtx, applyItemResult } = m;
  const k = itemKeyCode(code);
  if (k === null) return { verdict: 'consume', intent: null };
  return applyItemResult(itemLeafKey(state, k, resolveItemCtx(itemCtx, host, opts)), opts);
}

/* Live HF pen for this NetMenu frame; only a scheduled Render advances it
 *  (presentation-only working paints never run the native draw call).
 *  A carried paintConn or state 24 frame draws no text and does not advance the pen. */
/**
 * @param {RoP2MenuOwner} m
 * @param {boolean} [scheduled]
 * @returns {string}
 */
export function menuNetManagePaintPen(m, scheduled = true) {
  const { state } = m;
  if (!state.netmanage) return '#ffffff';
  if (!scheduled || state.netmanage.paintConn || state.netmanage.netState === 24) {
    return state.netmanage.pen ?? state.netmanage.fontColor ?? '#ffffff';
  }
  return netManageBodyPen(state.netmanage);
}

/* S18-17: NetMenu_Render state 24 polls Network_CheckConnTime @0x6978c
 *  once per frame. The in-game GameMenu element draws its own Render, so
 *  the host calls this per pump frame; the cell itself advances on the
 *  paint (draw-then-increment, consumeNetManagePaint). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} [nowMs]
 * @returns {string}
 */
export function menuAdvanceNetManage(m, nowMs = Date.now()) {
  const { state, host, bump } = m;
  // ORIGINAL-BUG P2-S18-17: the shipped bridge reports no radio (-1) but the connect callback only handles -10, so the in-game SMS connecting screen also waits out the strict 60 s deadline
  if (!state.netmanage || state.netmanage.netState !== 24) return 'none';
  const r = netManageConnectingTimeout(state.netmanage, nowMs);
  if (r.effect !== 'none') {
    state.netmanage = r.state;
    host.networkCadence?.(false);
    bump();
    host.onChange?.();
  }
  return r.effect;
}

/* NetMenu_Render @0x6c31c/@0x6bd48: draw the current SPR_CONN cell, then
 *  increment it (wrapping at the sprite's 4 cells). The timeout frame
 *  keeps its pre-change cell through paintConn for exactly one paint. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuConsumeNetManagePaint(m) {
  const { state } = m;
  const nm = state.netmanage;
  if (!nm) return;
  if (nm.paintConn) { state.netmanage = { ...nm, paintConn: null }; return; }
  if (nm.netState === 24) {
    const cell = Number.isInteger(nm.connCell) ? nm.connCell : 0;
    state.netmanage = { ...nm, connCell: (cell + 1) % ROP2_NETMANAGE_CONNECT_CELLS };
  }
}

/* NetMenu_HideNotify @0x6aae8: an outstanding attempt with no connected
 *  server becomes a retry immediately (state 23 for SMS) and the 5 FPS
 *  cadence returns to the menu rate. */
/**
 * @param {RoP2MenuOwner} m
 * @returns {boolean}
 */
export function menuNetworkHide(m) {
  const { state, host, bump } = m;
  if (!state.netmanage || state.netmanage.netState !== 24) return false;
  state.netmanage = { ...state.netmanage, netState: 23, paintConn: null };
  host.networkCadence?.(false);
  bump();
  host.onChange?.();
  return true;
}
