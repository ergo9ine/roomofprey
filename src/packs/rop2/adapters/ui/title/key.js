// @ts-check
/* Rop2 title adapter — key module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_MAIN_MENU_ROWS, ROP2_CONFIRM_POPUP, startMenuShiftRow } from '../../../presentation/render/title.js';
import { helpKeyOutcome } from '../../../presentation/ui/secondary.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { selMirror, computeInputDrawToken } from './shared.js';
import { clearStagedFrameState, invalidateDraw, raiseTitleEvent, selectTitleMenuRow } from './runtime.js';
import { activateMainMenuRow, activateStartMenuRow, cancelNetConnect, resolveNetConsent, attemptCashPurchase, resolveCashAction, resolveQuitAction, getHelpMaxPage, resolveConfirmPopup, resolveResReqAction, handleTitleKeyCashSuccess } from './transitions.js';
import { consumeTitlePendingTouch, settleTitleNoticeAfterInput, dismissTitleOverlay } from './overlay.js';
import { handleTitlePointerInner, handleTitlePointer } from './pointer.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyNet(t, key) {
  // Approved ROP2-B04: CLR cancels the ranking connect attempt (the native
  // t.state-2 key arm @0x6cd78 ignores it; the drawn cancel control is the
  // owner-approved exception) and lands on the native timeout screen.
  if (t.state.net.netState === 2) {
    if (key === 'CLR') {
      return applyRoP2Patch(t.ctx.policy, 'ROP2-B04', 'NetMenu_KeyPressed:state2-clr-cancel')
        ? cancelNetConnect(t)
        : 'none';
    }
    return 'none';
  }
  if (key === 'CLR') return dismissTitleOverlay(t) ? 'dismiss' : 'none';
  // NetMenu_KeyPressed states 0/1 (@0x6ceac): L/R toggle _isAskConn,
  // OK (-5) resolves, CLR leaves (via dismiss); up/down unmapped. The
  // t.state-2 arm (@0x6cd78) ignores every key code.
  if (key === 'left' || key === 'right') {
    t.state.net.askConn = t.state.net.askConn === 1 ? 0 : 1;
    raiseTitleEvent(t, `net-move:${t.state.net.askConn}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return resolveNetConsent(t);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyMenu(t, key) {
  if (key === 'up' || key === 'down') {
    const n = ROP2_MAIN_MENU_ROWS.length;
    const next = (t.state.cursor + (key === 'up' ? -1 : 1) + n) % n;
    selectTitleMenuRow(t, next);
    raiseTitleEvent(t, `move:${next}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return activateMainMenuRow(t, t.state.cursor);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyStart(t, key) {
  if (key === 'up' || key === 'down') {
    // StartMenu_KeyPressed @0x750d8 -> MenuFrame_keyUpDown @0x616e0 ->
    // shiftRow @0x615d0 (no clamp: a phantom touch cursor 4/5 moves by
    // the same arithmetic as on the device).
    t.state.startSel = startMenuShiftRow(t.state.startSel, key);
    raiseTitleEvent(t, `start-move:${t.state.startSel}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return activateStartMenuRow(t, t.state.startSel);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyResReq(t, key) {
  // ResReQ_KeyPressed @0x752d4. State 1 answers ONLY -5/'5' (@0x75334).
  if (t.state.resreq.resState === 1) {
    return key === 'OK' || key === 'Enter' ? resolveResReqAction(t) : 'none';
  }
  if (key === 'left' || key === 'right') {
    // -3/'4' and -4/'6' both toggle (@0x75384 rsbs -> _isRestart = !v).
    t.state.resreq = { ...t.state.resreq, resState: 0, isRestart: t.state.resreq.isRestart !== 0 ? 0 : 1 };
    raiseTitleEvent(t, `resreq-move:${t.state.resreq.isRestart}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return resolveResReqAction(t);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyConfirm(t, key) {
  if (t.state.deleteNotice) {
    if (key === 'OK' || key === 'Enter') return resolveConfirmPopup(t, true); // 0x755e4: -5 starts the game
    return 'swallow';
  }
  if (key === 'left' || key === 'right') {
    // MenuFrame_keyLeftRight over the horizontal 2-entry list.
    t.state.confirmSel = t.state.confirmSel === 0 ? 1 : 0;
    raiseTitleEvent(t, `confirm-move:${t.state.confirmSel}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') {
    // -5 -> selectNewGame(_newGameMenu[0]): cursor 0 = '예', cursor 1 = '아니오'.
    const sel = t.state.confirmSel ?? (/** @type {any} */ (ROP2_CONFIRM_POPUP.defaultCursor))[t.state.confirmKind] ?? 0;
    return resolveConfirmPopup(t, sel === 0);
  }
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyHelp(t, key) {
  // HelpMenu_KeyPressed @0x46370: L/R section, U/D page, CLR leave (CLR
  // is intercepted by dismissTitleOverlay(t) above — same target, the menu). The key
  // model takes native codes (menu.js owner translates the same way).
  const native = Object.hasOwn(NATIVE_HELP_KEY_MAP, key) ? (/** @type {any} */ (NATIVE_HELP_KEY_MAP))[key] : key;
  const out = helpKeyOutcome(native, t.state.help.section, t.state.help.page, getHelpMaxPage(t));
  if (out.action === 'cancel') { dismissTitleOverlay(t); return 'dismiss'; }
  if (out.action === 'none') return 'none';
  if (out.action === 'section') { t.state.help.section = out.section; t.state.help.page = 0; }
  else t.state.help.page = out.page;
  raiseTitleEvent(t, `help-${out.action}:${t.state.help.section},${t.state.help.page}`);
  return `help-${out.action}`;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyCashShop(t, key) {
  // NetMenu_KeyPressed t.state 30 @0x6ce58: vertical list, OK purchase;
  // up/down are refused while either ownership byte is set (0x6ce90).
  if (key === 'up' || key === 'down') {
    if (t.state.cash.owned[0] || t.state.cash.owned[1]) return 'none';
    t.state.cash.shopSel = t.state.cash.shopSel === 0 ? 1 : 0;
    raiseTitleEvent(t, `cash-shop-move:${t.state.cash.shopSel}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return attemptCashPurchase(t);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyCash(t, key) {
  if (t.state.cash.screen === 'pending' || t.state.cash.pendingSuccess?.touchOrigin) return 'none'; // t.state 2 key arm @0x6cd78
  if (t.state.cash.screen === 'success') return handleTitleKeyCashSuccess(t, key);
  if (t.state.cash.screen === 'shop') return handleTitleKeyCashShop(t, key);
  // NetMenu_KeyPressed states 31-35 (@0x6cd98): L/R toggle
  // _isCashBuy, OK (-5) resolves, CLR returns to the shop (dismiss).
  if (key === 'left' || key === 'right') {
    t.state.cash.cashBuy = t.state.cash.cashBuy === 1 ? 0 : 1;
    raiseTitleEvent(t, `cash-move:${t.state.cash.cashBuy}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return resolveCashAction(t);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyQuit(t, key) {
  // QuitApp_KeyPressed @0x63c9c: L/R toggle _isQuitGame, OK (-5)
  // resolves, CLR leaves (via dismiss); up/down unmapped.
  if (key === 'left' || key === 'right') {
    t.state.quit.quitV = t.state.quit.quitV === 1 ? 0 : 1;
    raiseTitleEvent(t, `quit-move:${t.state.quit.quitV}`);
    return 'move';
  }
  if (key === 'OK' || key === 'Enter') return resolveQuitAction(t);
  return 'none';
}

export const NATIVE_HELP_KEY_MAP = Object.freeze({ left: -3, right: -4, up: -1, down: -2 });

export const ROP2_TITLE_KEY_HANDLERS = Object.freeze({
  menu: handleTitleKeyMenu,
  start: handleTitleKeyStart,
  resreq: handleTitleKeyResReq,
  confirm: handleTitleKeyConfirm,
  help: handleTitleKeyHelp,
  net: handleTitleKeyNet,
  cash: handleTitleKeyCash,
  quit: handleTitleKeyQuit,
});

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {any}
 */
export function handleTitleKeyInner(t, key) {
  if (!t.state.mounted) return null;
  if (t.state.phase === 'gameinfo' || t.state.phase === 'logo') return 'none'; // MainFrame_NullKey
  if (t.state.phase === 'title' && t.state.pendingToMenu) return 'none'; // S07-V02: LoadFrame_SetElementFunc -> MainFrame_NullKey
  if (t.state.phase === 'net') return handleTitleKeyNet(t, key);
  if (key === 'CLR' && t.state.phase !== 'title') return dismissTitleOverlay(t) ? 'dismiss' : 'none'; // title CLR advances below (Title_KeyPressed ignores the code)
  if (t.state.phase === 'title' && key !== null && key !== undefined) {
    // Title_SetElementFunc @0x38548 installs Title_KeyPressed @0x385e4 as the
    // key handler for EVERY key; it never reads the code (arrows advance too).
    return handleTitlePointer(t, 120, 200);
  }
  const handler = (/** @type {any} */ (ROP2_TITLE_KEY_HANDLERS))[t.state.phase];
  return handler ? handler(t, key) : null;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {any}
 */
export function handleTitleKey(t, key) {
  const before = computeInputDrawToken(t.state);
  const beforeNotice = t.state.titleNotice;
  const verdict = handleTitleKeyInner(t, key);
  settleTitleNoticeAfterInput(t, beforeNotice, before);
  if (verdict !== null && computeInputDrawToken(t.state) !== before) {
    clearStagedFrameState(t);
    invalidateDraw(t);
  }
  return verdict;
}

/* Sub-menu Render tail touch consumer (StartMenu_Render @0x74078..@0x74080,
 *  NewGame_Render @0x759f4..@0x75a00, ResReQ_Render @0x74d6c..@0x74d80,
 *  HelpMenu_Render @0x4876c..@0x48788, NetMenu_Render @0x6bca0,
 *  QuitApp_Render @0x63880..@0x63888): runs AFTER the owner's scheduled
 *  drawBack + drawSubMenuTitle + body/cancel paint, so the newly installed
 *  owner starts on the next timerCB without stealing or freezing the
 *  rendered owner's clocks. */
/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
export function consumeTitleRenderTailTouch(t, lx, ly) {
  if (!t.state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
  const before = computeInputDrawToken(t.state);
  const beforeNotice = t.state.titleNotice;
  let verdict;
  if (t.state.phase === 'help') {
    t.pendingTouch = { x: Math.round(lx), y: Math.round(ly) };
    verdict = consumeTitlePendingTouch(t);
  } else if (t.state.phase === 'net' || t.state.phase === 'cash') {
    verdict = handleTitlePointerInner(t, lx, ly, true);
    if (verdict && verdict !== 'none' && verdict !== 'latched') raiseTitleEvent(t, `tap:${verdict}`);
  } else {
    verdict = handleTitlePointerInner(t, lx, ly, true);
  }
  settleTitleNoticeAfterInput(t, beforeNotice, before);
  if (verdict !== null && computeInputDrawToken(t.state) !== before) {
    t.state.stagedPlan = null;
    t.state.stagedSelSnapshot = null;
    t.state.stagedPhase = null;
    invalidateDraw(t);
    if (t.state.mounted) t.publish('rop2TitleSel', selMirror(t.state));
  }
  return verdict;
}
