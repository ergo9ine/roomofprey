// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { itemLeafInit, itemGet, nativeBag } from '../item-menu.js';
import { rop2InitTouchPoint } from '../key-latch.js';
import { ROP2_TAB_COUNT } from '../../render/menu.js';
import { saveFlowGate } from '../secondary.js';
import { menuPolicy, resetMenuBoundaryPen } from './shared.js';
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
 * @returns {RoP2MenuState}
 */
export function createInitialMenuState() {
  return {
    open: false, tab: 0, installed: 0, overview: true, sel: 0, page: 0, cat: 0, kwTab: 0,
    sub: null, subSel: 0, charId: null, dscIdx: null, dscSel: 0, kwImg: null, lastDscIntent: null,
    kwList: null, keyOpenCnt: 0, kwSel: 0, popupOpen: false, popupSel: 0, mergeFirst: null,
    transferMode: false, transferDisabled: false,
    notice: null, anim: 0, epoch: 0, rev: 0,
    wasBusy: false,
    quitV: null, // QuitGame _isQuitGame (null = closed; 0 = 아니오 = native default @0x45bd8; 1 = 예)
    saveStep: 0, // SysMenu _saveStep (0 idle, 3 pending, 2 saving, 1 done — ROP2_SAVE_POPUP.steps)
    saveFailed: false, // Approved ROP2-B02: the just-finished write returned false; the done popup shows the failure word
    help: null, // HelpMenu { section, page } or null (HelpMenu_OnMsgOpen(1) @0x46168)
    netmanage: null, // NetMenu game-data { netState: 4|5|6|7|8|20|23|24, cursor, connCell } or null (OptMenu row 7 @0x476ac)
    renderedSel: null, // Last OptMenu row rendered with selection (pen color tracker)
    livePen: null, // Preserved HF pen across OptMenu/NetMenu transitions
    quick: false, // _isQuickIn @0xa1786 (GameMenu_SetQuick @0x4598c; '7'/'9' short menus)
    selectPopup: false, // EventMgr_isSelectPopup @0x397d8 while the menu stands over a select
  };
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuBump(m) {
  m.state.rev += 1;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {number}
 */
export function menuSelectToggle(m) {
  return m.state.tab === 1 ? 2 : 1;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuClearTouchPoint(m) {
  m.pendingTouch = null;
  const { host } = m;
  if (host.keyLatch) rop2InitTouchPoint(host.keyLatch);
  try { host.onClearTouchPoint?.(); } catch { /* expected: optional hook */ }
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {void}
 */
export function menuExitSub(m) {
  const { state, clearTouchPoint } = m;
  // MainFrame_ElementPointXY @0x5becc calls initTouchPoint on sub-menu exits.
  clearTouchPoint();
  state.sub = null;
  state.subSel = 0;
  state.charId = null;
  state.dscIdx = null;
  state.dscSel = 0;
  state.kwImg = null;
}

/* MenuFrame_SelectTouchMenuList @0x61bfc UNEQUAL branch: `elem[0] != r5 ->
 *  store elem[0] = r5` — the STRIP/PILL cursor moves and nothing else.
 *  While the root element is installed the strip mark + root title motion
 *  both follow elem[0], so the painted overview simply tracks the cursor;
 *  while a LEAF is installed the leaf body stays (state.installed) and only
 *  the pill marker (state.tab) moves. The EQUAL second tap runs selectTab
 *  (the injected key -5 -> GameMenu_select(elem[0])). */
/**
 * @param {RoP2MenuOwner} m
 * @param {number} t
 * @returns {number}
 */
export function menuCursorMoveTab(m, t) {
  const { state, host, bump } = m;
  const next = ((t % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
  state.tab = next;
  if (state.overview) state.installed = next; // root: mark + title motion read elem[0]
  bump();
  host.onChange?.();
  return next;
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
export function menuSnapshot(m) {
  const { state, host, getActivePen } = m;
  const inv = (host.getSnapshot?.() ?? {}).inventory;
  return {
    open: state.open, tab: state.tab, installed: state.installed, overview: state.overview, sel: state.sel, page: state.page, cat: state.cat, kwTab: state.kwTab,
    kwList: Array.isArray(state.kwList) ? [...state.kwList] : null,
    keyOpenCnt: state.keyOpenCnt,
    kwSel: state.kwSel,
    sub: state.sub, subSel: state.subSel, charId: state.charId, dscIdx: state.dscIdx, dscSel: state.dscSel, kwImg: state.kwImg ?? null,
    popupOpen: state.popupOpen, popupSel: state.popupSel, mergeFirst: state.mergeFirst,
    transferMode: state.transferMode, transferDisabled: state.transferDisabled,
    charRoster: Array.isArray(state.charRoster) ? [...state.charRoster] : null,
    itemState: state.itemState, popupSlot: state.popupSlot, warningText: state.warningText,
    notifyItem: state.notifyItem ?? null,
    // Item_getItem(_itemMenu[0]) — what the name plate / dsc box read
    // (slot 12 after a two-result merge reads the next global).
    curItemType: state.transferMode ? null : itemGet(state, nativeBag(inv), state.sel),
    notice: state.notice ? { ...state.notice } : null,
    anim: state.anim, epoch: state.epoch, rev: state.rev,
    quitConfirm: state.quitV === null ? null : { v: state.quitV },
    saveStep: state.saveStep,
    saveFailed: state.saveFailed,
    help: state.help ? { ...state.help } : null,
    netmanage: state.netmanage ? { ...state.netmanage } : null,
    renderedSel: state.renderedSel,
    quick: state.quick, selectPopup: state.selectPopup,
    pen: getActivePen(),
  };
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} [tab]
 * @param {{ choiceRef?: boolean, quick?: boolean, selectPopup?: boolean }} [options]
 * @returns {number}
 */
export function menuOpen(m, tab = -1, { choiceRef: _choiceRef = false, quick = false, selectPopup = false } = {}) {
  const { state, host, bump, clearTouchPoint, exitSub, initKwList, syncItemViews } = m;
  clearTouchPoint();
  // GameMenu_OnMsgOpen @0x49ff4: arg -1 (the native MENU-key arg — both
  // callers pass mvn r0,#0 @0x3d45c/@0x45048) → elem[0]=0 (@0x4a080),
  // elem[1]=6, SetElementFunc root (@0x45ce4) = the overview; n>=0 →
  // elem[0]=n + GameMenu_select(n) straight into the leaf (@0x4a058).
  // Over a select popup the root opens with elem[0]=1 (@0x4a044-0x4a08c
  // `mov r3,#1; strb`). The '7'/'9' short menus (GameMenu_OpenShortMenu
  // @0x4a0a8) set _isQuickIn = 1 (@0x4a0d4) and open leaf 1 / 2.
  state.open = true;
  state.selectPopup = selectPopup === true;
  state.quick = quick === true && (tab | 0) >= 0;
  if ((tab | 0) < 0) {
    state.overview = true;
    state.tab = state.selectPopup ? 1 : 0;
    state.installed = state.tab; // OnMsgOpen(-1) @0x4a080 / @0x4a088: elem[0], root element installed
  } else {
    state.overview = false;
    state.tab = Math.max(0, Math.min(ROP2_TAB_COUNT - 1, tab | 0));
    state.installed = state.tab; // n>=0 @0x4a058: elem[0]=n + GameMenu_select(n)
  }
  state.sel = 0;
  state.page = 0;
  state.cat = 0;
  state.kwTab = 0;
  state.kwList = null;
  if (state.installed === 2) initKwList(0);
  exitSub();
  state.popupOpen = false;
  state.popupSel = 0;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  state.netmanage = null;
  state.livePen = null;
  if (!state.overview && state.installed === 0) itemLeafInit(state); // GameMenu_select(0) → ItemMenu_OnMsgOpen(1) @0x47480 → ItemMenu_init
  else state.transferMode = false;
  syncItemViews();
  state.epoch += 1;
  bump();
  host.onOpen?.();
  return state.epoch;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {RoP2MenuOpts} [opts]
 * @returns {boolean}
 */
export function menuClose(m, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, hfPen } = m;
  // GameMenu_Close 0x49940: Cursor_setShow(1) + GameFrame element re-arm.
  // GameFrame_SetElementFunc 0x43378 -> MainFrame_ElementPointXY 0x5becc clears touch.
  clearTouchPoint();
  if (!state.open) return false;
  state.open = false;
  state.quick = false; // GameMenu_Close @0x49954-0x49960 clears _isQuickIn
  state.selectPopup = false;
  state.popupOpen = false;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  if (state.netmanage?.netState === 24) host.networkCadence?.(false); // S18-17: leaving state 24 restores the menu cadence
  state.netmanage = null;
  state.livePen = null;
  resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_Close:reset-font-pen');
  exitSub();
  state.epoch += 1;
  bump();
  host.onClose?.();
  return true;
}

/**
 * @param {RoP2MenuOwner} m
 * @param {number} tab
 * @param {RoP2MenuOpts} [opts]
 * @returns {number}
 */
export function menuSelectTab(m, tab, opts = null) {
  const { state, host, bump, clearTouchPoint, exitSub, initKwList, syncItemViews, hfPen } = m;
  // SysMenu_KeyPressForSave @0x49a28 runs before every tab change: the save
  // popup is modal (steps 3/2 swallow the change; step 1 acks it shut).
  const gate = saveFlowGate(state.saveStep);
  if (gate.swallow) {
    if (gate.ack) state.saveStep = 0;
    bump();
    host.onChange?.();
    return state.tab;
  }
  // GameMenu_select 0x47438: the tap installs the leaf (overview is NOT
  // a tab — the root element only returns via cancel/close).
  // MainFrame_ElementPointXY @0x5becc clears touch point on owner change.
  clearTouchPoint();
  const t = ((tab % ROP2_TAB_COUNT) + ROP2_TAB_COUNT) % ROP2_TAB_COUNT;
  state.tab = t;
  state.installed = t; // equal branch / GameMenu_select(n): this leaf is now the element
  if (t !== 4) {
    state.livePen = null;
    resetMenuBoundaryPen(hfPen, state, menuPolicy(host, opts), 'GameMenu_select:reset-font-pen');
  }
  state.overview = false;
  state.sel = 0;
  state.page = 0;
  state.cat = 0;
  state.kwTab = 0;
  state.kwList = null;
  if (state.installed === 2) initKwList(0);
  exitSub();
  state.popupOpen = false;
  state.mergeFirst = null;
  state.transferMode = false;
  state.notice = null;
  state.quitV = null;
  state.saveStep = 0;
  state.help = null;
  state.netmanage = null;
  if (t === 0) itemLeafInit(state); // ItemMenu_OnMsgOpen(1) @0x58b64 → ItemMenu_init @0x58850
  syncItemViews();
  bump();
  host.onChange?.();
  return t;
}
