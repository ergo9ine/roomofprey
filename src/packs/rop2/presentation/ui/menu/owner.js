// @ts-check
/* Extracted from ../menu.js; see that facade for the native citations. Behaviour unchanged. */
import { itemLeafInit } from '../item-menu.js';
import { menuAdvanceNetManage, menuConsumeNetManagePaint, menuNetworkHide, menuNetManagePaintPen, applyRoP2NetManageResult, createMenuItemCtx, menuApplyItemResult, menuItemKey, menuItemLeafActive, menuSyncItemViews } from './bridges.js';
import { menuAdvanceSave, menuBeginRender, menuCancel, menuConfirm, menuConsumeTouchPoint, menuEndRender, menuGetTouchPoint, menuLeafTabKeyLive, menuMarkSaveFailed, menuMove, menuResetAnim, menuSetTouchPoint, menuShowNotice, menuStepAnim, menuSyncExternal, menuTabStep, menuTouchSysOverlay } from './actions.js';
import { menuBuildKwList, menuCharDscPageCount, menuCharRoster, menuCountEnableKeywords, menuDscPageCount, menuDscTouchPage, menuElemForTab, menuHasKwSwitchSource, menuInitKwList, menuKwEnterList, menuKwIds, menuKwImgIdx, menuKwImgKey, menuKwOn, menuKeywordTotal, menuProfileElem, menuProfileIds, menuTakeDscIntent } from './data.js';
import { charRowAt, dscArrowAt, inCancel, inSubtitle, keywordCatAt, keywordCellAt, popupRowAt, profileCellAt, slotAt, stripTabAt, topTabAt } from './hit-tests.js';
import { menuKey } from './input.js';
import { createInitialMenuState, menuBump, menuClearTouchPoint, menuClose, menuCursorMoveTab, menuExitSub, menuOpen, menuSelectTab, menuSelectToggle, menuSnapshot } from './lifecycle.js';
import { menuTouch, menuTouchActiveItemLeaf } from './touch.js';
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
 * @returns {void}
 */
function initMenuContext(m) {
  const { host, hfPen } = m;
  m.bump = () => menuBump(m);
  m.getActivePen = typeof host.getActivePen === 'function' ? host.getActivePen : () => hfPen.color;
  m.clearTouchPoint = () => menuClearTouchPoint(m);
  m.selectToggle = () => menuSelectToggle(m);
  m.exitSub = () => menuExitSub(m);
  m.cursorMoveTab = (/** @type {number} */ t) => menuCursorMoveTab(m, t);
  m.itemCtx = createMenuItemCtx(m);
  m.syncItemViews = () => menuSyncItemViews(m);
  m.itemLeafActive = () => menuItemLeafActive(m);
  m.applyItemResult = (/** @type {any} */ r, /** @type {any} */ opts = null) => menuApplyItemResult(m, r, opts);
  m.itemKey = (/** @type {any} */ code, /** @type {any} */ opts = null) => menuItemKey(m, code, opts);
  m.applyNetManageResult = (/** @type {any} */ r) => applyRoP2NetManageResult(m, r);
  m.netManagePaintPen = (scheduled = true) => menuNetManagePaintPen(m, scheduled);
  m.snapshot = () => menuSnapshot(m);
  m.kwOn = (/** @type {any} */ id) => menuKwOn(m, id);
  m.hasKwSwitchSource = () => menuHasKwSwitchSource(m);
  m.buildKwList = (/** @type {number} */ cat) => menuBuildKwList(m, cat);
  m.countEnableKeywords = (/** @type {number} */ cat) => menuCountEnableKeywords(m, cat);
  m.initKwList = (/** @type {number} */ cat) => menuInitKwList(m, cat);
  m.kwIds = (/** @type {number} */ cat) => menuKwIds(m, cat);
  m.kwEnterList = () => menuKwEnterList(m);
  m.keywordTotal = (/** @type {number} */ cat) => menuKeywordTotal(m, cat);
  m.charRoster = () => menuCharRoster(m);
  m.elemForTab = () => menuElemForTab(m);
  m.profileIds = (/** @type {any} */ charId) => menuProfileIds(m, charId);
  m.profileElem = () => menuProfileElem(m);
  m.kwImgIdx = () => menuKwImgIdx(m);
  m.kwImgKey = () => menuKwImgKey(m);
  m.dscTouchPage = (/** @type {number} */ x, /** @type {number} */ y) => menuDscTouchPage(m, x, y);
  m.takeDscIntent = () => menuTakeDscIntent(m);
  m.charDscPageCount = () => menuCharDscPageCount(m);
  m.dscPageCount = () => menuDscPageCount(m);
  m.open = (/** @type {number} */ tab = -1, /** @type {any} */ opts) => menuOpen(m, tab, opts);
  m.close = (/** @type {any} */ opts = null) => menuClose(m, opts);
  m.selectTab = (/** @type {number} */ tab, /** @type {any} */ opts = null) => menuSelectTab(m, tab, opts);
  m.move = (/** @type {string} */ dir, /** @type {any} */ opts = null) => menuMove(m, dir, opts);
  m.confirm = (/** @type {any} */ opts = null) => menuConfirm(m, opts);
  m.cancel = (/** @type {any} */ opts = null) => menuCancel(m, opts);
  m.touchSysOverlay = (/** @type {number} */ x, /** @type {number} */ y) => menuTouchSysOverlay(m, x, y);
  m.advanceSave = (collection = false) => menuAdvanceSave(m, collection);
  m.markSaveFailed = () => menuMarkSaveFailed(m);
  m.advanceNetManage = (nowMs = Date.now()) => menuAdvanceNetManage(m, nowMs);
  m.consumeNetManagePaint = () => menuConsumeNetManagePaint(m);
  m.networkHide = () => menuNetworkHide(m);
  m.touchActiveItemLeaf = (/** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ opts = null) => menuTouchActiveItemLeaf(m, x, y, opts);
  m.touch = (/** @type {number} */ x, /** @type {number} */ y, /** @type {any} */ opts = null) => menuTouch(m, x, y, opts);
  m.key = (/** @type {any} */ code, /** @type {any} */ opts = null) => menuKey(m, code, opts);
  m.leafTabKeyLive = (/** @type {any} */ opts = null) => menuLeafTabKeyLive(m, opts);
  m.tabStep = (/** @type {string} */ dir) => menuTabStep(m, dir);
  m.showNotice = (/** @type {string} */ text, /** @type {Record<string, any>} */ meta = {}) => menuShowNotice(m, text, meta);
  m.syncExternal = (/** @type {Record<string, any>} */ arg = {}) => menuSyncExternal(m, arg);
  m.resetAnim = () => menuResetAnim(m);
  m.stepAnim = (/** @type {number | undefined} */ resolvedCell) => menuStepAnim(m, resolvedCell);
  m.beginRender = (/** @type {Record<string, any>} */ arg = {}, /** @type {any} */ opts = null) => menuBeginRender(m, arg, opts);
  m.setTouchPoint = (/** @type {number} */ x, /** @type {number} */ y) => menuSetTouchPoint(m, x, y);
  m.getTouchPoint = () => menuGetTouchPoint(m);
  m.consumeTouchPoint = () => menuConsumeTouchPoint(m);
  m.endRender = () => menuEndRender(m);
}

/**
 * @param {RoP2MenuOwner} m
 * @returns {Record<string, any>}
 */
function buildMenuApi(m) {
  const { state, hfPen, getActivePen } = m;
  return {
    state, snapshot: m.snapshot, isOpen: () => state.open,
    hfPen,
    getActivePen,
    // True while the host still holds menu keys of the current interval in its
    // async queue; a scheduled frame painted then is not a native Render
    // boundary (native consumes every arrived key BEFORE timerCB renders).
    // The app keydown queue maintains it; the menu state machine never reads it.
    keyBatchOpen: false,
    netManagePaintPen: m.netManagePaintPen,
    open: m.open, close: m.close, selectTab: m.selectTab, move: m.move, confirm: m.confirm, cancel: m.cancel, touch: m.touch, key: m.key, tabStep: m.tabStep,
    showNotice: m.showNotice, syncExternal: m.syncExternal, stepAnim: m.stepAnim, resetAnim: m.resetAnim, bump: m.bump, advanceSave: m.advanceSave, beginRender: m.beginRender,
    advanceNetManage: m.advanceNetManage, consumeNetManagePaint: m.consumeNetManagePaint, networkHide: m.networkHide,
    endRender: m.endRender, setTouchPoint: m.setTouchPoint, getTouchPoint: m.getTouchPoint, consumeTouchPoint: m.consumeTouchPoint, markSaveFailed: m.markSaveFailed,
    resetResourcePhase: m.resetAnim,
    topTabAt, stripTabAt, slotAt, popupRowAt, inCancel, inSubtitle,
    keywordCatAt, keywordCellAt, charRowAt, profileCellAt, dscArrowAt,
  };
}

/**
 * @param {RoP2MenuHost} [host]
 * @returns {Record<string, any>}
 */
export function createRoP2NativeMenu(host = {}) {
  const state = createInitialMenuState();
  // The ONE global HF pen word (HF_SetColor @0x52c50 stores it; HF_Initialize
  // @0x53074..@0x53078 seeds 0xffffff). The production host shares this object
  // with the pack-2 title adapter (hostCtx.hfPen), so the pen a rendered
  // in-game frame leaves survives the quit-to-title handoff instead of a
  // title-only cache going stale across gameplay.
  const hfPen = (host.hfPen && typeof host.hfPen === 'object') ? host.hfPen : { color: '#ffffff' };
  if (typeof hfPen.color !== 'string') hfPen.color = '#ffffff';
  const m = {
    state, host, hfPen,
    pendingTouch: null, kwListCat: null, lastTransferMode: false,
  };
  initMenuContext(m);
  itemLeafInit(state, { fresh: true });
  return buildMenuApi(m);
}
