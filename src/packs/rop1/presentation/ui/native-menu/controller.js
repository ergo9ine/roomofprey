// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { slotPos, slotAt, popupAt, transferRowAt, isEmptyType } from './shared.js';
import { assertNoticeKind, assertNoticeWidth } from './notices.js';

/**
 * Exclusive menu owner. Host supplies snapshot/catalog accessors plus
 * facade intents; the owner never touches the VM directly.
 *
 * State: closed | overview(tab) | bag(grid/popup/merge/transfer/notice).
 * Overview always comes first and persists across tab selection until OK.
 * select-then-confirm everywhere; wrap modulo; nested cancel chain:
 * notice -> prior leaf -> popup cancel -> grid -> overview -> room.
 * `rev` bumps on every selection-affecting mutation so a delayed paint
 * can stage the latest revision; `epoch` marks open/close generations.
 */
function createMenuState() {
  return {
    open: false,
    tab: 0,
    leaf: false,
    bagSel: 0,
    popupOpen: false,
    popupSel: 0,
    mergeFirst: null,
    transferPage: 0,
    transferSel: 0,
    choiceRef: false,
    notice: null,
    noticeQueue: [],
    noticeReturn: null,
    noticeKind: null,
    noticeWidth: null,
    timerWasRunning: false,
    epoch: 0,
    rev: 0,
  };
}

function menuSnapshot(/** @type {any} */ state) {
  return { ...state, noticeQueue: [...state.noticeQueue] };
}

function menuRecipients(/** @type {any} */ host) {
  try {
    return host.getTransferRecipients?.() ?? [];
  } catch { return []; }
}

function menuPack1(/** @type {any} */ host) {
  return host.isPack1?.() === true;
}

// Approved ROP1-B29 (S11-01): the APK latches transfer disabled on a
// zero-recipient popup open and has no arm that clears it; the port
// recomputes the latch on every popup open under the active policy.
function menuApplyTransferLatch(/** @type {any} */ ctx) {
  if (!menuPack1(ctx.host)) return;
  const count = menuRecipients(ctx.host).length;
  if (!ctx.patchPolicy.isEnabled('ROP1-B29')) {
    if (count === 0) ctx.transferLatch = true;
    return;
  }
  if (ctx.transferLatch && count > 0) {
    ctx.patchPolicy.patchFired({
      id: 'ROP1-B29',
      site: 'native-menu.confirm.itemPopupOpen',
      detail: { recipients: count, clearedLatch: true },
    });
  }
  ctx.transferLatch = count === 0;
}

function menuLatchActive(/** @type {any} */ ctx) {
  return ctx.transferLatch === true && menuPack1(ctx.host);
}

function menuTransferPageCount(/** @type {any} */ ctx) {
  return Math.max(1, Math.ceil(menuRecipients(ctx.host).length / 5));
}

// Approved ROP1-B221 (S12-V01, round 22): CharMenu_checkTouchPoint
// 0x2f654 -> Menu_ProcessTouchListPage 0x51b8c installs row zones only for
// getLinePerPage(menu, curPage) recipients; empty slots on the last page
// have no zone and the press falls through to MainFrame_checkScrollBar.
function menuTransferRowsOnPage(/** @type {any} */ ctx) {
  const start = ctx.state.transferPage * 5;
  return Math.max(0, Math.min(5, menuRecipients(ctx.host).length - start));
}

function menuInventorySlots(/** @type {any} */ host) {
  const snap = typeof host.getSnapshot === 'function' ? host.getSnapshot() : null;
  return Array.isArray(snap?.inventory) ? snap.inventory : [];
}

function menuOccupied(/** @type {any} */ host, /** @type {any} */ slot) {
  const slots = menuInventorySlots(host);
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) return false;
  // Trailing slots past the compact host array are native -1 empties.
  if (slot >= slots.length) return false;
  return !isEmptyType(slots[slot]);
}

function menuBump(/** @type {any} */ state) {
  state.rev += 1;
}

function menuOpen(/** @type {any} */ ctx, /** @type {any} */ tab = 0, /** @type {any} */ { timerRunning = false, choiceRef = false } = {}) {
  const state = ctx.state;
  if (state.open) return menuSnapshot(state);
  state.open = true;
  state.epoch += 1;
  state.choiceRef = choiceRef === true;
  if (state.choiceRef) {
    // Original choice reference entry: only character1/keyword2 exist.
    // CLR/7 arrive on tab 1, 9 on tab 2; anything else coerces to 1.
    state.tab = tab === 2 ? 2 : 1;
  } else {
    state.tab = Number.isInteger(tab) && tab >= 0 && tab < 5 ? tab : 0;
  }
  // Native GMenuFrame_OnMsgGameMenu installs the OVERVIEW callback;
  // no tab enters its leaf until OK confirms it.
  state.leaf = false;
  state.bagSel = 0;
  state.popupOpen = false;
  state.popupSel = 0;
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine ingredient on menu initialize; the port clears it.
  state.mergeFirst = null;
  state.transferPage = 0;
  state.transferSel = 0;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  state.timerWasRunning = timerRunning === true;
  menuBump(state);
  ctx.host.onOpen?.({ ...state });
  return menuSnapshot(state);
}

function menuClose(/** @type {any} */ ctx, /** @type {any} */ restore = true) {
  const state = ctx.state;
  if (!state.open) return menuSnapshot(state);
  state.open = false;
  state.choiceRef = false;
  state.leaf = false;
  state.popupOpen = false;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine ingredient on menu finalize; the port clears it.
  state.mergeFirst = null;
  state.epoch += 1;
  menuBump(state);
  if (restore) ctx.host.onClose?.({ ...state });
  return menuSnapshot(state);
}

/**
 * Side-effect-free tab-availability query for host pre-checks (final D
 * integration gate): in choice reference mode only icons 1/2 may open —
 * forbidden tabs 0/3/4 must be rejected BEFORE any secondary
 * teardown/reset. Outside an open reference menu everything is allowed.
 */

function menuTabAvailable(/** @type {any} */ ctx, /** @type {any} */ tab) {
  const state = ctx.state;
  if (state.open !== true || state.choiceRef !== true) return true;
  return tab === 1 || tab === 2;
}

function menuSelectTab(/** @type {any} */ ctx, /** @type {any} */ tab) {
  const state = ctx.state;
  if (state.choiceRef === true && tab !== 1 && tab !== 2) return menuSnapshot(state);
  state.tab = ((tab % 5) + 5) % 5;
  // Switching a tab returns to its overview; leaf detail for the old
  // tab is left behind, never double-activated with the new one.
  state.leaf = false;
  state.popupOpen = false;
  state.notice = null;
  state.noticeQueue = [];
  state.noticeReturn = null;
  state.noticeKind = null;
  state.noticeWidth = null;
  // Keyboard selectTab keeps pack 1's armed ingredient. Packs 2-6 clear it here.
  // Pointer tab changes clear pack 1 in touchTab (Approved ROP1-B32).
  if (!menuPack1(ctx.host)) state.mergeFirst = null;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveBag(/** @type {any} */ ctx, /** @type {any} */ delta) {
  const state = ctx.state;
  state.bagSel = (((state.bagSel + delta) % 15) + 15) % 15;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMovePopup(/** @type {any} */ ctx, /** @type {any} */ delta) {
  const state = ctx.state;
  state.popupSel = (((state.popupSel + delta) % 4) + 4) % 4;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveTransfer(/** @type {any} */ ctx, /** @type {any} */ delta) {
  const state = ctx.state;
  const list = menuRecipients(ctx.host);
  if (list.length === 0) return menuSnapshot(state);
  const abs = state.transferPage * 5 + state.transferSel + delta;
  const wrapped = ((abs % list.length) + list.length) % list.length;
  state.transferPage = Math.floor(wrapped / 5);
  state.transferSel = wrapped % 5;
  menuBump(state);
  return menuSnapshot(state);
}

function menuMoveOverview(/** @type {any} */ ctx, /** @type {any} */ dir) {
  const state = ctx.state;
  if (menuPack1(ctx.host) && state.tab === 0 && (dir === 'up' || dir === 'down')) {
    // GMenuFrame_KeyPressed 0x3b184..0x3b188 initializes the OLD
    // tab; ItemMenu_InitTemp 0x4ab1c clears its active merge state.
    state.mergeFirst = null;
    ctx.host.onItemInitTemp?.();
  }
  // Overview tab list is vertical: up/down move the tab selection.
  // Choice reference overview toggles only 1<->2 (EventMgr_isSelectPopup
  // gate in GMenuFrame_KeyPressed 0x3b18c..1a8); bag0/options3/quit4
  // are unreachable there.
  if (state.choiceRef === true) {
    if (dir === 'up' || dir === 'down') menuSelectTab(ctx, state.tab === 1 ? 2 : 1);
    return;
  }
  if (dir === 'up') menuSelectTab(ctx, state.tab - 1);
  else if (dir === 'down') menuSelectTab(ctx, state.tab + 1);
}

function menuMovePopupDir(/** @type {any} */ ctx, /** @type {any} */ dir) {
  if (dir === 'left') menuMovePopup(ctx, -1);
  else if (dir === 'right') menuMovePopup(ctx, 1);
  else if (dir === 'up') menuMovePopup(ctx, -2);
  else if (dir === 'down') menuMovePopup(ctx, 2);
}

function menuMoveTransferDir(/** @type {any} */ ctx, /** @type {any} */ dir) {
  if (dir === 'up') menuMoveTransfer(ctx, -1);
  else if (dir === 'down') menuMoveTransfer(ctx, 1);
}

function menuMoveBagDir(/** @type {any} */ ctx, /** @type {any} */ dir) {
  if (dir === 'left') menuMoveBag(ctx, -1);
  else if (dir === 'right') menuMoveBag(ctx, 1);
  else if (dir === 'up') menuMoveBag(ctx, -5);
  else if (dir === 'down') menuMoveBag(ctx, 5);
}

function menuMove(/** @type {any} */ ctx, /** @type {any} */ dir) {
  const state = ctx.state;
  if (!state.open) return menuSnapshot(state);
  if (state.notice) return menuSnapshot(state);
  if (!state.leaf) menuMoveOverview(ctx, dir);
  else if (state.popupOpen) menuMovePopupDir(ctx, dir);
  else if (menuIsTransfer(ctx)) menuMoveTransferDir(ctx, dir);
  else menuMoveBagDir(ctx, dir);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

function menuIsTransfer(/** @type {any} */ ctx) {
  const state = ctx.state;
  return state.tab === 0 && state.leaf && ctx.host.transferDraft?.() != null;
}

function menuInMerge(/** @type {any} */ ctx) {
  const state = ctx.state;
  return state.tab === 0 && state.leaf && state.mergeFirst !== null;
}

function menuConfirm(/** @type {any} */ ctx) {
  const state = ctx.state;
  if (!state.open) return { effect: 'none', ...menuSnapshot(state) };
  if (state.notice) return menuConfirmNotice(ctx);
  if (!state.leaf) return menuConfirmOverview(ctx);
  if (menuIsTransfer(ctx)) return menuConfirmTransfer(ctx);
  if (menuInMerge(ctx)) return menuConfirmMerge(ctx);
  if (state.popupOpen) return menuConfirmPopup(ctx);
  return menuConfirmSlot(ctx);
}

function menuConfirmNotice(/** @type {any} */ ctx) {
  const state = ctx.state;
  // Save states 3/2 consume every input: the real write must finish
  // (and replace this with the completed notice) before anything
  // can acknowledge.
  if (state.noticeKind === 'save-saving') return { effect: 'none', ...menuSnapshot(state) };
  menuAckNotice(ctx);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'dismiss-notice', ...menuSnapshot(state) };
}

function menuConfirmOverview(/** @type {any} */ ctx) {
  const state = ctx.state;
  // Overview: OK enters the selected tab's handler. Item tab enters
  // its leaf; other tabs use existing functional fallbacks until the
  // secondary native bundle replaces their visuals. Choice reference
  // overviews never confirm bag0/options3/quit4 (unreachable tabs).
  if (state.choiceRef === true && state.tab !== 1 && state.tab !== 2) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  if (state.tab === 0) {
    // GMenuFrame_select 0x3b0dc -> ItemMenu_OnMsgOpen(1) ->
    // ItemMenu_init 0x4b2e4: every bag entry re-initializes
    // (selection 0, substate 0, popup reset), never resumes a stale
    // cursor or action popup.
    state.leaf = true;
    state.bagSel = 0;
    state.popupOpen = false;
    state.popupSel = 0;
    if (menuPack1(ctx.host)) state.mergeFirst = null;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'enter-bag', ...menuSnapshot(state) };
  }
  if (state.tab === 1) return { effect: 'open-chars-fallback', tab: 1, ...menuSnapshot(state) };
  if (state.tab === 2) return { effect: 'open-keywords-fallback', tab: 2, ...menuSnapshot(state) };
  if (state.tab === 3) return { effect: 'tab-option-info', tab: 3, ...menuSnapshot(state) };
  return { effect: 'open-saves-fallback', tab: 4, ...menuSnapshot(state) };
}

function menuConfirmTransfer(/** @type {any} */ ctx) {
  const state = ctx.state;
  const list = menuRecipients(ctx.host);
  const abs = state.transferPage * 5 + state.transferSel;
  const entry = list[abs] ?? null;
  if (!entry) return { effect: 'none', ...menuSnapshot(state) };
  // Never pass row as profile: host maps row -> profile.
  return { effect: 'transfer-confirm', row: entry.row, ...menuSnapshot(state) };
}

function menuConfirmMerge(/** @type {any} */ ctx) {
  const state = ctx.state;
  // keyPressed_SelectMerger ignores the already selected ingredient.
  if (state.bagSel === state.mergeFirst) return { effect: 'none', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  return { effect: 'combine-confirm', secondSlot: state.bagSel, ...menuSnapshot(state) };
}

function menuPopupAction(/** @type {any} */ ctx, /** @type {any} */ effect) {
  const state = ctx.state;
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = false;
  menuBump(state);
  return { effect, slot: state.bagSel, ...menuSnapshot(state) };
}

function menuConfirmPopup(/** @type {any} */ ctx) {
  const state = ctx.state;
  if (state.popupSel === 0) return menuPopupAction(ctx, 'use');
  if (state.popupSel === 1) return menuPopupAction(ctx, 'combine-arm');
  if (state.popupSel === 2) return menuPopupAction(ctx, 'disassemble');
  const list = menuRecipients(ctx.host);
  if (menuLatchActive(ctx) || list.length === 0) return { effect: 'transfer-disabled', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = false;
  menuBump(state);
  return { effect: 'transfer-open', slot: state.bagSel, ...menuSnapshot(state) };
}

function menuConfirmSlot(/** @type {any} */ ctx) {
  const state = ctx.state;
  // Empty slot confirm does nothing (ItemMenu_existItem).
  if (!menuOccupied(ctx.host, state.bagSel)) return { effect: 'none', ...menuSnapshot(state) };
  state.popupOpen = true;
  state.popupSel = 0;
  // Native setSelectItemIndex runs on every popup open (initItemPopupList
  // r0=1): a zero recipient count latched transfer disabled in APK (INV-002),
  // improved to recompute latch dynamically per ROP1-B29.
  // Approved ROP1-B114 (S11-02, round 10): the APK overwrites the shared _enAbledCharIdx list with state-1 transfer rows on item-popup open without restoring mode-1 rows after combine/disassemble; the port keeps transfer recipients separate and rebuilds state-1/state-2 character rows cleanly.
  menuApplyTransferLatch(ctx);
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'open-popup', ...menuSnapshot(state) };
}

function menuCancel(/** @type {any} */ ctx) {
  const state = ctx.state;
  if (!state.open) return { effect: 'none', ...menuSnapshot(state) };
  if (state.notice) {
    if (state.noticeKind === 'save-saving') return { effect: 'none', ...menuSnapshot(state) };
    menuAckNotice(ctx);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'dismiss-notice', ...menuSnapshot(state) };
  }
  if (menuIsTransfer(ctx)) return { effect: 'transfer-cancel', ...menuSnapshot(state) };
  if (menuInMerge(ctx)) return { effect: 'combine-cancel', ...menuSnapshot(state) };
  if (state.popupOpen) {
    state.popupOpen = false;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'close-popup', ...menuSnapshot(state) };
  }
  if (state.leaf) {
    state.leaf = false;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'to-overview', ...menuSnapshot(state) };
  }
  return { effect: 'close-menu', ...menuSnapshot(state) };
}

function menuSelectSlot(/** @type {any} */ ctx, /** @type {any} */ slot) {
  const state = ctx.state;
  state.bagSel = slot;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return { effect: 'select-slot', slot, ...menuSnapshot(state) };
}

function menuTouchMergeSlot(/** @type {any} */ ctx, /** @type {any} */ slot) {
  const state = ctx.state;
  // Preserve other packs' existing rejection unless the host opts in
  // to Pack1's generic touch-table selection of the armed ingredient.
  if (slot === state.mergeFirst && ctx.host.allowIngredientReselect?.() !== true) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  if (slot !== state.bagSel) return menuSelectSlot(ctx, slot);
  if (slot === state.mergeFirst) return { effect: 'none', ...menuSnapshot(state) };
  if (!menuOccupied(ctx.host, slot)) return { effect: 'none', ...menuSnapshot(state) };
  return { effect: 'combine-confirm', secondSlot: slot, ...menuSnapshot(state) };
}

function menuTouchSlot(/** @type {any} */ ctx, /** @type {any} */ slot) {
  const state = ctx.state;
  if (!state.open || !state.leaf || menuIsTransfer(ctx) || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) return { effect: 'none', ...menuSnapshot(state) };
  if (state.popupOpen) return { effect: 'none', ...menuSnapshot(state) };
  if (menuInMerge(ctx)) return menuTouchMergeSlot(ctx, slot);
  if (slot !== state.bagSel) return menuSelectSlot(ctx, slot);
  return menuConfirm(ctx);
}

function menuTouchPopup(/** @type {any} */ ctx, /** @type {any} */ index) {
  const state = ctx.state;
  if (!state.open || !state.popupOpen || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(index) || index < 0 || index >= 4) return { effect: 'none', ...menuSnapshot(state) };
  if (index !== state.popupSel) {
    state.popupSel = index;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'select-popup', index, ...menuSnapshot(state) };
  }
  return menuConfirm(ctx);
}

function menuTouchTransfer(/** @type {any} */ ctx, /** @type {any} */ absIndex) {
  const state = ctx.state;
  if (!state.open || !menuIsTransfer(ctx) || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  const list = menuRecipients(ctx.host);
  if (!Number.isInteger(absIndex) || absIndex < 0 || absIndex >= list.length) {
    return { effect: 'none', ...menuSnapshot(state) };
  }
  const cur = state.transferPage * 5 + state.transferSel;
  if (absIndex !== cur) {
    state.transferPage = Math.floor(absIndex / 5);
    state.transferSel = absIndex % 5;
    menuBump(state);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'select-transfer', index: absIndex, ...menuSnapshot(state) };
  }
  return menuConfirm(ctx);
}

function menuTouchTab(/** @type {any} */ ctx, /** @type {any} */ tab) {
  const state = ctx.state;
  if (!state.open || state.notice) return { effect: 'none', ...menuSnapshot(state) };
  if (!Number.isInteger(tab) || tab < 0 || tab >= 5) return { effect: 'none', ...menuSnapshot(state) };
  // Choice reference gate (GMenuFrame_checkPointGameMenuIcon 0x3b324..338):
  // only icon 1/2 while a select popup exists; bag0/options3/quit4 inert.
  if (state.choiceRef === true && tab !== 1 && tab !== 2) return { effect: 'none', ...menuSnapshot(state) };
  // Approved ROP1-B32 (S11-R3-02): the APK retains the armed combine ingredient on pointer tab changes; the port clears it.
  if (tab !== state.tab) state.mergeFirst = null;
  if (!state.leaf) {
    if (tab !== state.tab) {
      menuSelectTab(ctx, tab);
      ctx.host.onChange?.(menuSnapshot(state));
      return { effect: 'select-tab', tab, ...menuSnapshot(state) };
    }
    return menuConfirm(ctx);
  }
  // In a leaf, tab-icon taps switch tabs back to overview — except
  // while the action popup owns input: ItemMenu_checkTouchPoint
  // 0x4ab74 routes substate 1 straight to
  // ItemPopupList_checkTouchPoint 0x4b93c (label zones only), so tab
  // icons are inert until the popup closes.
  if (state.popupOpen) return { effect: 'none', ...menuSnapshot(state) };
  if (tab !== state.tab) {
    menuSelectTab(ctx, tab);
    ctx.host.onChange?.(menuSnapshot(state));
    return { effect: 'switch-tab', tab, ...menuSnapshot(state) };
  }
  return { effect: 'none', ...menuSnapshot(state) };
}

/**
 * Current notice text with one acknowledgment per queued output.
 *
 * `kind` selects the native acknowledgment rule (see
 * native-common-notice-contract.md); it never changes the shared
 * painter, only input ownership:
 * - 'general': item general notice. Keyboard OK-only closes; any
 *   delivered game-frame touch closes (forced -5 before coordinates).
 * - 'save-saving': save states 3/2 while the real write runs. Every
 *   input is consumed; nothing acknowledges (completion replaces it
 *   only after actual storage success, never before the write).
 * - 'save-done': completed save state 1. The ONE subsequent native
 *   key or game-frame touch acknowledges (never two user acks).
 * - 'combine-instruction': Approved ROP1-B128 (S11-01, round 14,
 *   narrowed round 27 S11-V01 round 3): only a confirming input (OK /
 *   current-cell tap) dismisses it alone; tab-icon and other-cell taps
 *   continue to tab/cursor routing after the close, cancel cancels.
 */

function menuShowNotice(/** @type {any} */ ctx, /** @type {any} */ text, /** @type {any} */ ret = 'leaf', /** @type {any} */ kind = 'general', /** @type {any} */ width = null) {
  const state = ctx.state;
  assertNoticeKind(kind);
  assertNoticeWidth(width);
  state.noticeQueue = [];
  state.notice = String(text ?? '');
  state.noticeReturn = ret;
  state.noticeKind = kind;
  state.noticeWidth = width;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

/** Ordered output notices: each confirm/OK acknowledges exactly one. */
function menuShowNoticeQueue(/** @type {any} */ ctx, /** @type {any} */ texts, /** @type {any} */ ret = 'leaf', /** @type {any} */ kind = 'general', /** @type {any} */ width = null) {
  const state = ctx.state;
  assertNoticeKind(kind);
  assertNoticeWidth(width);
  const queue = (Array.isArray(texts) ? texts : []).map((/** @type {any} */ t) => String(t ?? ''));
  state.notice = queue.length > 0 ? queue[0] : null;
  state.noticeQueue = queue.slice(1);
  state.noticeReturn = ret;
  state.noticeKind = queue.length > 0 ? kind : null;
  state.noticeWidth = queue.length > 0 ? width : null;
  menuBump(state);
  ctx.host.onChange?.(menuSnapshot(state));
  return menuSnapshot(state);
}

function menuAckNotice(/** @type {any} */ ctx) {
  const state = ctx.state;
  if (state.noticeQueue.length > 0) {
    state.notice = state.noticeQueue[0];
    state.noticeQueue = state.noticeQueue.slice(1);
  } else {
    state.notice = null;
    state.noticeReturn = null;
    state.noticeKind = null;
    state.noticeWidth = null;
  }
  menuBump(state);
  return menuSnapshot(state);
}

function menuSetBagSel(/** @type {any} */ ctx, /** @type {any} */ slot) {
  const state = ctx.state;
  if (Number.isInteger(slot) && slot >= 0 && slot < 15) {
    state.bagSel = slot;
    menuBump(state);
  }
  return menuSnapshot(state);
}

function menuSyncExternal(/** @type {any} */ ctx, /** @type {any} */ { mergeFirst = null, transferOpen = false } = {}) {
  const state = ctx.state;
  const before = state.mergeFirst;
  state.mergeFirst = mergeFirst;
  if (before !== mergeFirst) menuBump(state);
  if (!transferOpen) {
    if (state.transferPage !== 0 || state.transferSel !== 0) menuBump(state);
    state.transferPage = 0;
    state.transferSel = 0;
  }
  return menuSnapshot(state);
}

function createMenuContext(/** @type {any} */ host) {
  return {
    state: createMenuState(),
    host,
    // Native _itemPopupEnable[3] (INV-002): setSelectItemIndex writes -2 on a
    // zero enable-char count with no else arm; cleared only at boot. Kept
    // outside `state` so snapshots are untouched; the single host instance
    // makes it process-lifetime. Pack 1 only: other packs never set/consult.
    // Approved ROP1-B29 (S11-01): the APK latches transfer disabled when opening popup with 0 recipients; the port recomputes latch on every popup open.
    transferLatch: false,
    patchPolicy: host.patchPolicy ?? getActivePatchPolicy(),
  };
}

export function createNativeMenu(/** @type {any} */ host = {}) {
  const ctx = createMenuContext(host);
  const state = ctx.state;
  return {
    state,
    snapshot: () => menuSnapshot(state),
    isOpen: () => state.open,
    open: (/** @type {any} */ tab = 0, /** @type {any} */ opts = {}) => menuOpen(ctx, tab, opts),
    close: (/** @type {any} */ restore = true) => menuClose(ctx, restore),
    selectTab: (/** @type {any} */ tab) => menuSelectTab(ctx, tab),
    move: (/** @type {any} */ dir) => menuMove(ctx, dir),
    moveBag: (/** @type {any} */ delta) => menuMoveBag(ctx, delta),
    movePopup: (/** @type {any} */ delta) => menuMovePopup(ctx, delta),
    moveTransfer: (/** @type {any} */ delta) => menuMoveTransfer(ctx, delta),
    confirm: () => menuConfirm(ctx),
    cancel: () => menuCancel(ctx),
    touchSlot: (/** @type {any} */ slot) => menuTouchSlot(ctx, slot),
    touchPopup: (/** @type {any} */ index) => menuTouchPopup(ctx, index),
    touchTransfer: (/** @type {any} */ absIndex) => menuTouchTransfer(ctx, absIndex),
    touchTab: (/** @type {any} */ tab) => menuTouchTab(ctx, tab),
    showNotice: (/** @type {any} */ text, /** @type {any} */ ret = 'leaf', /** @type {any} */ kind = 'general', /** @type {any} */ width = null) => menuShowNotice(ctx, text, ret, kind, width),
    showNoticeQueue: (/** @type {any} */ texts, /** @type {any} */ ret = 'leaf', /** @type {any} */ kind = 'general', /** @type {any} */ width = null) => menuShowNoticeQueue(ctx, texts, ret, kind, width),
    ackNotice: () => menuAckNotice(ctx),
    setBagSel: (/** @type {any} */ slot) => menuSetBagSel(ctx, slot),
    syncExternal: (/** @type {any} */ opts = {}) => menuSyncExternal(ctx, opts),
    isTransfer: () => menuIsTransfer(ctx),
    inMerge: () => menuInMerge(ctx),
    isTransferLatched: () => menuLatchActive(ctx),
    transferPageCount: () => menuTransferPageCount(ctx),
    transferRowsOnPage: () => menuTransferRowsOnPage(ctx),
    slotPos, slotAt, popupAt, transferRowAt,
    tabAvailable: (/** @type {any} */ tab) => menuTabAvailable(ctx, tab),
  };
}
