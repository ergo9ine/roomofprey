// @ts-check
/**
 * Notebook menu effect executor (item/combine/transfer).
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  getProfileName,
} from '../../../../resources/catalogs.js';
import {
  armCombineSlot,
  clearMenuTuple,
  combineItems,
  discardPopupArmedTuple,
  disassembleItem,
  inspectItem,
  openTransferSlot,
  savePopupArmedTuple,
  transferItemTo,
} from '../../application/player-actions.js';
import {
  resolveMenuAction,
} from '../../presentation/ui/native-menu.js';
import {
  overviewKeyboardTabChange,
} from '../../presentation/render/native-menu-overview.js';
import {
  requestOf,
  menuBucket,
  packIdOf,
  secondaryBucket,
  stateOf,
  syncChromeLane,
  requestMenuPaintLane,
  patchOn,
  sessionOf,
  firePatch,
  nativeMenuOf,
  notifyLane,
  catalogsOf,
  menusSecondaryInternal,
} from './shared.js';
import {
  menuUiText,
} from './snapshot.js';
import {
  openSecondary,
  resetOverviewPresentation,
} from './leaf-lifecycle.js';
import {
  closeNativeMenu,
  restoreArmedTuple,
  runItemMenuEffectAction,
  applyMenuUseSlot,
  setMenuAcquireQueue,
  runCharSelTransferAction,
} from './notebook-close.js';

// ---------------------------------------------------------------------------
// Notebook menu effect executor
// ---------------------------------------------------------------------------

/**
 * Route one menu intent through the validated facades.
 * @param {any} c
 * @param {any} result
 * @param {any} [renderContext]
 * @returns {void}
 */
export function handleMenuEffect(c, result, renderContext = null) {
  if (!result || result.effect === 'none') return;
  const token = requestOf(c);
  const plan = resolveMenuAction(result, { combineFirst: menuBucket(c).armedCombineSlot });
  if (plan.op === 'none') return;
  if (plan.op === 'sync') {
    syncMenuEffect(c, result, token);
    return;
  }
  if (plan.op === 'notify-transfer-empty') {
    notifyTransferEmptyEffect(c);
    return;
  }
  if (plan.op === 'option-info') {
    // Original OptionMenu leaf (tab 3): selection, live effects and
    // keyboard-save/cancel-commit through the single owners.
    openSecondary(c, 'options', { phase: 'ingame', returnTo: { type: 'overview' } });
    return;
  }
  if (plan.op === 'fallback-panel') {
    const kind = plan.panel === 'chars' ? 'char' : plan.panel === 'keywords' ? 'keyword' : 'quit';
    openSecondary(c, kind, { phase: 'ingame', returnTo: { type: 'overview' } });
    return;
  }
  if (plan.op === 'retain') {
    retainMenuEffect(c, token);
    return;
  }
  if (plan.op === 'notice-exit-merge') {
    noticeExitMergeEffect(c, plan);
    return;
  }
  if (plan.op !== 'facade') return;
  facadeMenuEffect(c, plan, renderContext);
}

/**
 * @param {any} c
 * @param {any} result
 * @param {number} token
 * @returns {void}
 */
function syncMenuEffect(c, result, token) {
  if (result.effect === 'close-menu') {
    closeNativeMenu(c);
    return;
  }
  if ((result.effect === 'switch-tab' || (result.effect === 'select-tab' && result.choiceRef === true))
    && packIdOf(c) === 1) {
    resetOverviewPresentation(c);
  }
  if (result.effect === 'enter-bag' || result.effect === 'switch-tab' || result.effect === 'select-tab') {
    clearMenuPoints(c);
    restoreTabSwitchArming(c);
  }
  if (result.effect === 'close-popup' && packIdOf(c) === 1) {
    // ItemPopupList_keyPressed 0x4b898..0x4b8a0 calls CharMenu_init(1,0)
    // on popup CLR, resetting _charMenu selection/page without KeywordMenu.
    const bucket = secondaryBucket(c);
    bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
  }
  if (result.effect === 'to-overview') {
    menuBucket(c).pendingItemMenuPoint = null;
    menuBucket(c).pendingCharSelPoint = null;
  }
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearMenuPoints(c) {
  const menu = menuBucket(c);
  menu.pendingOverviewMenuPoint = null; // ElementPointXY or replacement overview
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
}

/**
 * Restore the pre-tab item tuple and clear the combine arming.
 * @param {any} c
 * @returns {void}
 */
function restoreTabSwitchArming(c) {
  const menu = menuBucket(c);
  // Approved ROP1-B166 (S12-02): a notebook tab icon leaves the
  // CharSelMenu picker without a recipient (CharMenu_checkTouchPoint
  // 0x2f660), so the pre-전달 item state is restored before the tab.
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'handleMenuEffect.tabTransfer', null);
  }
  // Approved ROP1-B226 (S11-V01): the APK drops the room's armed item when a notebook tab icon leaves the armed 조합 picker; the port restores it.
  // GMenuFrame_checkPointGameMenuIcon 0x3b2c8 -> GMenuFrame_OnMsgGameMenu
  // 0x3b2b8 leaves the ingredient picker without combining anything,
  // so the item armed before 조합 is restored like the 조합 취소!
  // exit (ROP1-B148) instead of disappearing with the picker.
  if (patchOn(c, 'ROP1-B226') && menu.armedCombineSlot !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B226', 'handleMenuEffect.tabCombine', null);
  }
  menu.transferDraft = null;
  // ItemMenu_OnMsgOpen(1) initializes the bag. Approved ROP1-B32 (S11-R3-02):
  // the APK retains the armed combine ingredient across pointer tab changes;
  // the port clears it for enter-bag, switch-tab and select-tab.
  if (patchOn(c, 'ROP1-B32')) {
    if (menu.armedCombineSlot !== null) firePatch(c, 'ROP1-B32', 'handleMenuEffect.tabClearCombine', null);
    menu.armedCombineSlot = null;
  }
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
}

/**
 * @param {any} c
 * @returns {void}
 */
function notifyTransferEmptyEffect(c) {
  const menu = menuBucket(c);
  // ItemPopupList_select clears use data before its disabled-transfer
  // gate (0x4b79c), even when the popup keeps the same owner.
  if (sessionOf(c)?.gamePack?.id === 1) savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({ armedUseSlot: menu.armedUseSlot, useCursorArmed: menu.useCursorArmed }));
  if (sessionOf(c)?.gamePack?.id === 1) clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): the refused 전달 changed no item, so the
  // port restores the tuple the popup action found instead of dropping it.
  if (patchOn(c, 'ROP1-B148') && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.refusedTransfer', null);
  }
  // S11-V02: ItemPopupList_select 0x4b7c4 returns silently for the disabled 전달; no #status text.
  if (packIdOf(c) !== 1) notifyLane(c, '전달할 인물이 없습니다.');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function retainMenuEffect(c, token) {
  const menu = menuBucket(c);
  menu.pendingCharSelPoint = null; // ItemMenu_OnMsgOpen -> ElementPointXY
  // Transfer cancel (CharSelMenu 0x2fbb8..d4): the APK runs no new
  // initUseData and keeps the [type,slot,-1] tuple from transfer-open;
  // Approved ROP1-B166 (S12-02) instead restores the pre-전달 state.
  // 0x2fbc0 calls CharMenu_init(1,0) resetting _charMenu to 0.
  if (packIdOf(c) === 1) {
    const bucket = secondaryBucket(c);
    bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
  }
  // Approved ROP1-B166 (S12-02): CLR in CharSelMenu_KeyPressed
  // 0x2fbb8..0x2fbd4 leaves the picker without a recipient, so the port
  // restores the item state from before 전달 instead of the APK's stale
  // [type,slot,-1] / dropped armed item.
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null
    && sessionOf(c)?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'handleMenuEffect.pickerCancel', null);
  }
  menu.transferDraft = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
  // S11-V02 follow-up (round 27): CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4
  // (CharMenu_init(1,0) + ItemMenu_setState(0) + ItemMenu_OnMsgOpen) shows
  // no text on cancel, so pack 1 writes no port-only sentence into the
  // status line; packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, '전달을 취소했습니다.');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @returns {void}
 */
function noticeExitMergeEffect(c, plan) {
  const menu = menuBucket(c);
  menu.armedCombineSlot = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: menu.transferDraft !== null });
  // Approved ROP1-B148 (S11-01): the APK cleared the armed tuple at
  // ItemPopupList_select 0x4b79c even though 조합 취소 changed no item;
  // the port restores the item that was armed before the popup action.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.mergeExit', null);
  }
  // General item notice (RTGM15): caller-proven save-family frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.noticeId, '조합 취소!'), 'leaf', 'general', 80);
  notifyLane(c, menuUiText(c, plan.noticeId, '조합 취소!'), 'notebook');
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function facadeMenuEffect(c, plan, renderContext) {
  if (plan.facade === 'pickUseSlot') {
    const [slot] = plan.args;
    runItemMenuEffectAction(c, 'use-select', () => applyMenuUseSlot(c, slot), renderContext);
    return;
  }
  if (plan.facade === 'armCombineSlot') {
    applyArmCombineEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'combineItems') {
    applyCombineEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'disassembleItem') {
    applyDisassembleEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'openTransferSlot') {
    applyOpenTransferEffect(c, plan, renderContext);
    return;
  }
  if (plan.facade === 'transferItemTo') applyTransferToEffect(c, plan, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyArmCombineEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'combine', (actionToken) => {
    // Approved ROP1-B148 (S11-01): the APK clears the armed tuple here
    // (ItemPopupList_select 0x4b79c -> GameData_initUseData 0x3c298) and
    // never restores it after 조합 취소/조합불가능; the port saves it so
    // those two no-change exits can put the item back.
    if (patchOn(c, 'ROP1-B148')) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }));
    }
    armCombineSlot(sessionOf(c), slot);
    const menu = menuBucket(c);
    menu.armedCombineSlot = slot;
    menu.armedUseSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = false;
    nativeMenuOf(c)?.setBagSel?.(0);
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: slot, transferOpen: false });
    // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3): a confirming input (OK or current-cell tap) only closes it; other taps continue (tab/other cell) or cancel.
    const text = menuUiText(c, plan.noticeId, '조합템을 선택하세요.');
    nativeMenuOf(c)?.showNotice?.(text, 'leaf', 'combine-instruction', 116);
    notifyLane(c, text, 'notebook');
    stateOf(c).chrome.lastPanelSig = null;
    syncChromeLane(c);
    requestMenuPaintLane(c, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyCombineEffect(c, plan, renderContext) {
  const [first, second] = plan.args;
  runItemMenuEffectAction(c, 'combine', (actionToken) => {
    let out;
    try {
      out = combineItems(sessionOf(c), catalogsOf(c), first, second);
    } catch (error) {
      combineFailureEffect(c, plan, error, actionToken);
      return;
    }
    // Native keyPressed_SelectMerger @0x4b61c: same/empty-slot confirm
    // is a silent no-op — the merge stays armed, no notice, no disarm.
    if (out && out.noop === true) {
      nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menuBucket(c).armedCombineSlot, transferOpen: menuBucket(c).transferDraft !== null });
      stateOf(c).session.lastSnap = sessionOf(c).snapshot();
      stateOf(c).chrome.lastPanelSig = null;
      syncChromeLane(c);
      requestMenuPaintLane(c, actionToken);
      return;
    }
    combineSuccessEffect(c, plan, out, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function combineFailureEffect(c, plan, error, token) {
  // Failure clears the tuple and exits merge (RTGM16, state 0).
  clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): 조합불가능 consumed no item, so the
  // APK's entry clear at ItemPopupList_select 0x4b79c is rolled back.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.combineFailure', null);
  }
  menuBucket(c).armedCombineSlot = null;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: menuBucket(c).transferDraft !== null });
  // General item notice (RTGM16): caller-proven frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.failNoticeId, '조합불가능'), 'leaf', 'general', 80);
  // S11-V02: onMsgFailMerge 0x4b494 shows only '조합불가능'; no error detail in #status.
  if (packIdOf(c) === 1) notifyLane(c, menuUiText(c, plan.failNoticeId, '조합불가능'), 'notebook');
  else notifyLane(c, `${menuUiText(c, plan.failNoticeId, '조합불가능')}: ${error.message}`);
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} out
 * @param {number} token
 * @returns {void}
 */
function combineSuccessEffect(c, plan, out, token) {
  // Success clears again on return and selects the result slot.
  clearMenuTuple(sessionOf(c));
  const menu = menuBucket(c);
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const snap = sessionOf(c).snapshot();
  stateOf(c).session.lastSnap = snap;
  c?.api?.syncPlacedBank?.(snap);
  nativeMenuOf(c)?.setBagSel?.(Math.max(0, snap.inventory.length - 1));
  // One original acquisition frame per output (type0: icon/name/
  // RTGM26, OK-only), keeping the success heading as a text notice.
  const heading = out.heading || menuUiText(c, plan.okHeadingId, '조합 성공!');
  setMenuAcquireQueue(c, [{ itemId: out.result }]);
  // S11-R30-01: processItemMerge 0x4b4b0 (0x4b580..0x4b5c4 -> ItemMenu_setNotifyItem -> EventMgr_setEvtPopup) shows only the '아이템 입수' box; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, `${heading}: ${out.resultName}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyDisassembleEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'disassemble', (actionToken) => {
    // Approved ROP1-B148 (S11-01): the APK clears the armed tuple at
    // ItemPopupList_select 0x4b79c before processItemDisAsm 0x4b67c; the
    // port saves it so 분해불가능 can put the unchanged item back.
    if (patchOn(c, 'ROP1-B148')) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }));
    }
    clearMenuTuple(sessionOf(c));
    let out;
    try {
      out = disassembleItem(sessionOf(c), catalogsOf(c), slot);
    } catch (error) {
      disassembleFailureEffect(c, plan, error, actionToken);
      return;
    }
    disassembleSuccessEffect(c, plan, out, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} error
 * @param {number} token
 * @returns {void}
 */
function disassembleFailureEffect(c, plan, error, token) {
  clearMenuTuple(sessionOf(c));
  // Approved ROP1-B148 (S11-01): 분해불가능 consumed no item, so the
  // APK's entry clear at ItemPopupList_select 0x4b79c is rolled back.
  if (patchOn(c, 'ROP1-B148')) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B148', 'handleMenuEffect.disassembleFailure', null);
  }
  // General item notice (RTGM17): caller-proven frame 80.
  nativeMenuOf(c)?.showNotice?.(menuUiText(c, plan.failNoticeId, '분해불가능'), 'leaf', 'general', 80);
  // S11-V02: processItemDisAsm 0x4b72c shows only '분해불가능'; no error detail in #status.
  if (packIdOf(c) === 1) notifyLane(c, menuUiText(c, plan.failNoticeId, '분해불가능'), 'notebook');
  else notifyLane(c, `${menuUiText(c, plan.failNoticeId, '분해불가능')}: ${error.message}`);
  stateOf(c).session.lastSnap = sessionOf(c).snapshot();
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} out
 * @param {number} token
 * @returns {void}
 */
function disassembleSuccessEffect(c, plan, out, token) {
  clearMenuTuple(sessionOf(c));
  const menu = menuBucket(c);
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const snap = sessionOf(c).snapshot();
  stateOf(c).session.lastSnap = snap;
  c?.api?.syncPlacedBank?.(snap);
  nativeMenuOf(c)?.setBagSel?.(Math.max(0, snap.inventory.length - 1));
  // One original acquisition frame per output in RDI3 order
  // (type0: icon/name/RTGM26, one OK each, no VM effects).
  const heading = out.heading || menuUiText(c, plan.okHeadingId, '분해 성공!');
  setMenuAcquireQueue(c, out.outputs.map(/** @param {any} entry @returns {any} */ (entry) => ({ itemId: entry.type })));
  // S11-R30-01: processItemDisAsm 0x4b67c (0x4b6a8..0x4b728 -> ItemMenu_setNotifyItem -> one output per OK via ItemMenu_checkGetItemList 0x4aca4) shows only the '아이템 입수' boxes; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyLane(c, `${heading}: ${out.outputs.map(/** @param {any} entry @returns {any} */ (entry) => entry.name).join(', ')}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, token);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyOpenTransferEffect(c, plan, renderContext) {
  const [slot] = plan.args;
  runItemMenuEffectAction(c, 'transfer', (actionToken) => {
    // Approved ROP1-B166 (S12-02): ItemPopupList_select 0x4b79c clears the
    // tuple and 0x4b808 writes [type,slot,-1] while CharSelMenu is open.
    // Snapshot the pre-전달 tuple (armed or cleared) plus the host room
    // flags so an exit without a recipient can put them back exactly.
    if (patchOn(c, 'ROP1-B166') && sessionOf(c)?.gamePack?.id === 1) {
      savePopupArmedTuple(sessionOf(c), /** @type {any} */ ({
        armedUseSlot: menuBucket(c).armedUseSlot,
        useCursorArmed: menuBucket(c).useCursorArmed,
      }), { includeCleared: true });
    }
    try {
      openTransferSlot(sessionOf(c), slot);
    } catch (error) {
      if (patchOn(c, 'ROP1-B166') && sessionOf(c)?.gamePack?.id === 1) restoreArmedTuple(c);
      throw error;
    }
    const menu = menuBucket(c);
    // S12-01: ItemPopupList_select clears the VM cursor to examine type
    // (0x4b79c -> setUseCursorIdx(-1) 0x2fecc) while CharSelMenu is open;
    // the host room flags must describe that tuple too, or the next room OK
    // takes the useTransferredItemOn branch and announces an item use for
    // an ordinary examine.
    if (sessionOf(c)?.gamePack?.id === 1) {
      menu.armedUseSlot = null;
      menu.useCursorArmed = false;
    }
    menu.transferDraft = { slot };
    menu.pendingCharSelPoint = null; // CharSel_OnMsgOpen -> ElementPointXY
    // ItemPopupList_select 0x4b80c..0x4b814 calls CharMenu_init(0,0),
    // resetting the shared _charMenu selection/page to 0.
    if (packIdOf(c) === 1) {
      const bucket = secondaryBucket(c);
      bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, 1);
    }
    // ItemPopupList_select@4b808 -> CharSel_OnMsgOpen@2faec does
    // not close the old ItemMenu popup; this entered Render retains it.
    if (renderContext) renderContext.openedTransfer = true;
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: true });
    // S12-02: CharSelMenu_OnMsgOpen 0x2faec installs the picker with no
    // message text, so pack 1 writes no port-only sentence into #status;
    // packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyLane(c, `${menuUiText(c, 10, '전달')}: 전달할 인물을 고르세요.`);
    stateOf(c).chrome.lastPanelSig = null;
    syncChromeLane(c);
    requestMenuPaintLane(c, actionToken);
  }, renderContext);
}

/**
 * @param {any} c
 * @param {any} plan
 * @param {any} renderContext
 * @returns {void}
 */
function applyTransferToEffect(c, plan, renderContext) {
  const draft = menuBucket(c).transferDraft;
  if (!draft) return;
  const { row } = plan;
  const applyTransfer = () => {
    if (sessionOf(c)?.gamePack?.id === 1 && menuBucket(c).transferDraft !== draft) return;
    const applied = transferItemTo(sessionOf(c), sessionOf(c).snapshot(), catalogsOf(c), draft.slot, row);
    // Approved ROP1-B166 (S12-02): a chosen recipient keeps the native
    // [type,slot,profile] result; drop the picker snapshot without rollback.
    if (patchOn(c, 'ROP1-B166')) discardPopupArmedTuple(sessionOf(c));
    const menu = menuBucket(c);
    menu.armedUseSlot = applied.slot;
    menu.armedCombineSlot = null;
    menu.transferDraft = null;
    menu.useCursorArmed = true;
    nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
    const detail = inspectItem(sessionOf(c), applied.slot, catalogsOf(c));
    const recipient = getProfileName(catalogsOf(c), applied.profile);
    // S12-02: CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 and CharSelMenu_Render
    // 0x2fb68 show no text on confirm, so pack 1 writes no port-only
    // sentence into #status; packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyLane(c, `선택: ${detail.name} + ${recipient} — 조사 지점을 터치하세요.`);
    closeNativeMenu(c);
  };
  if (renderContext != null && renderContext === menuBucket(c).admittedCharSelRender) {
    runCharSelTransferAction(c, applyTransfer, renderContext);
  } else {
    runItemMenuEffectAction(c, 'transfer', applyTransfer, renderContext);
  }
}

// Late-bound hub registrations (see shared.js).
menusSecondaryInternal.handleMenuEffect = handleMenuEffect;

