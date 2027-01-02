// @ts-check
/* Rop2 title adapter — pointer module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_TITLE_LCD, resReqZoneAt, titleRowAt, startMenuRowAt, confirmRowAt, rop2TapOutcome, netPopupZoneAt, cashShopRowAt, cashOfflineZoneAt, titleHelpPageAt, rop2TitleTap } from '../../../presentation/render/title.js';
import { secondaryCancelZoneAt, secondarySubtitleAt, helpTabAt, helpTabOutcome, quitConfirmTapOutcome } from '../../../presentation/ui/secondary.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { titleCallSeam, TITLE_MOT_KEYS, computeInputDrawToken } from './shared.js';
import { clearStagedFrameState, invalidateDraw, liveLcd, liveLcdOpt, liveLcdPolicyOpt, raiseTitleEvent, selectTitleMenuRow } from './runtime.js';
import { activateMainMenuRow, activateStartMenuRow, cancelNetConnect, resolveNetConsent, attemptCashPurchase, resolveCashAction, resolveQuitAction, resolveConfirmPopup, resolveResReqAction, handleTitleKeyCashSuccess } from './transitions.js';
import { settleTitleNoticeAfterInput, dismissTitleOverlay } from './overlay.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} px
 * @param {number} py
 * @returns {string}
 */
export function handleTitlePointerNet(t, px, py) {
  // States 0/1/60 arm @0x6a740: selectClear first (its -16 reaches
  // NetMenu_KeyPressed's CLR arm, the same close as the CLR key), then the
  // two zones two-tap on _isAskConn (tap cursor entry = -5). The t.state-2
  // arm (@0x6a868) runs selectClear only; the native -16 dies in the
  // t.state-2 key arm, but Approved ROP2-B04 makes that drawn cancel control
  // cancel the attempt the way the native timeout does.
  if (t.state.net.netState === 2) {
    if (secondaryCancelZoneAt(px, py) !== -1
      && applyRoP2Patch(t.ctx.policy, 'ROP2-B04', 'NetMenu_checkTouchPoint:state2-cancel-corner', { x: px, y: py })) {
      return cancelNetConnect(t);
    }
    return 'none';
  }
  if (secondaryCancelZoneAt(px, py) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const zone = netPopupZoneAt(px, py, liveLcdOpt(t));
  if (zone === -1) return 'none';
  const cursorYes = t.state.net.askConn === 1;
  if ((zone === 'yes') !== cursorYes) {
    t.state.net.askConn = cursorYes ? 0 : 1;
    raiseTitleEvent(t, `net-move:${t.state.net.askConn}`);
    return 'move';
  }
  return resolveNetConsent(t);
}

/**
 * @returns {string}
 */
export function handleTitlePointerSplash() {
  return 'swallow';
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function handleTitlePointerIntro(t) {
  // S07-V02: LoadFrame_setLoadWhat(5) @0x5b598 -> LoadFrame_SetElementFunc
  // @0x5b53c installs MainFrame_NullPoint until LoadFrame_Process @0x5b6f8.
  if (t.state.pendingToMenu) return 'swallow';
  const r = rop2TitleTap(t.state.title);
  t.state.title = r.state;
  t.state.drawTitle = { ...r.state };
  if (r.event === 'to-menu') {
    // Title_KeyPressed @0x385e4 (@0x3860c..0x38618) releases BGM 0 and
    // stages LoadFrame_setLoadWhat(5); MenuFrame opens on the next timerCB.
    t.state.pendingToMenu = true;
    titleCallSeam(t.ctx.session, 'titleOnPhase', 'title-exit');
    return 'title-to-menu';
  }
  return `title-${TITLE_MOT_KEYS[t.state.title.mot]}`;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerMenu(t, lx, ly) {
  const row = titleRowAt(lx, ly, liveLcdOpt(t));
  const verdict = rop2TapOutcome(row, t.state.cursor);
  if (verdict === 'move') { selectTitleMenuRow(t, row); raiseTitleEvent(t, `move:${row}`); return 'move'; }
  if (verdict === 'activate') return activateMainMenuRow(t, row);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerStart(t, lx, ly) {
  // StartMenu_checkTouchPoint @0x73e54: MenuFrame_selectClear @0x73e5c
  // FIRST — a hit posts -16 through MainFrame_KeyPressed (@0x61cb8) and
  // StartMenu_KeyPressed @0x7510c answers MenuFrame_OnMsgOpen(0).
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const row = startMenuRowAt(lx, ly, t.state.startSel, liveLcdPolicyOpt(t));
  const verdict = rop2TapOutcome(row, t.state.startSel);
  if (verdict === 'move') { t.state.startSel = row; raiseTitleEvent(t, `start-move:${row}`); return 'move'; }
  if (verdict === 'activate') return activateStartMenuRow(t, row);
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerResReq(t, lx, ly) {
  // ResReQ_checkTouchPoint @0x72b74: t.state 1 -> ANY tap is -5 (@0x72bb8).
  if (t.state.resreq.resState === 1) return resolveResReqAction(t);
  // State 0: selectClear first (@0x72b98 -> -16 -> StartMenu_OnMsgOpen(0)),
  // then 예 / 아니오 two-tap on _isRestart (@0x72c24 / @0x72c84).
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const zone = resReqZoneAt(lx, ly, liveLcdOpt(t));
  if (zone === -1) return 'none';
  const cursorYes = t.state.resreq.isRestart !== 0;
  if ((zone === 'yes') !== cursorYes) {
    t.state.resreq = { ...t.state.resreq, resState: 0, isRestart: zone === 'yes' ? 1 : 0 };
    raiseTitleEvent(t, `resreq-move:${t.state.resreq.isRestart}`);
    return 'move';
  }
  return resolveResReqAction(t);
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerConfirm(t, lx, ly) {
  // NewGame_checkTouchPoint @0x73ce8: selectClear FIRST (@0x73cf0). Its
  // -16 reaches NewGame_KeyPressed @0x75488, which ignores every key but
  // -5/'5' while the delete notice stands (_isFileDelete @0x754a0) and
  // otherwise closes to the start menu (@0x75600 StartMenu_OnMsgOpen(0)).
  if (secondaryCancelZoneAt(lx, ly) !== -1) {
    if (t.state.deleteNotice) return 'swallow';
    dismissTitleOverlay(t);
    return 'dismiss';
  }
  const hit = confirmRowAt(lx, ly, { deleteNotice: t.state.deleteNotice, ...liveLcdOpt(t) });
  if (t.state.deleteNotice) {
    // 0x754a8/0x755e4: the notice accepts ONLY its own OK zone and the
    // -5 it synthesises — acknowledging it resolves as YES (starts).
    if (hit === 'delete-ok') return resolveConfirmPopup(t, true);
    return 'swallow'; // the notice eats every other input
  }
  if (hit !== 0 && hit !== 1) return 'none';
  // MenuFrame_SelectTouchMenuList 0x61bfc two-tap rule: a tap on the
  // NON-cursor entry only moves the cursor; a tap on the cursor entry is
  // the native -5 and resolves. Entry 0 = '예' (yes), entry 1 = '아니오'
  // (no) — NewGame_Render 0x75650 t/T_SYS[0]/[1], not an assumption.
  if (hit !== t.state.confirmSel) {
    t.state.confirmSel = hit;
    raiseTitleEvent(t, `confirm-move:${hit}`);
    return 'move';
  }
  return resolveConfirmPopup(t, hit === 0);
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerHelp(t, lx, ly) {
  // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
  // overwriting any pending point whose X is positive.
  // Latch all screen points before hit testing (including misses).
  // HelpMenu_Render @0x485d8: draws before consuming at 0x4876c..88.
  if (t.pendingTouch && t.pendingTouch.x > 0) return 'none';
  t.pendingTouch = { x: Math.round(lx), y: Math.round(ly) };
  // HelpMenu_checkTouchPoint @0x45fc4 order: selectClear -> page text
  // (touchPageText @0x61e60) -> subtitle (KeyPressed(CLR) -> the menu)
  // -> 8 section tabs. The pressed point is only PARKED here: the native
  // HelpMenu_Render consumes it after drawing (0x4876c..88), so the
  // verdict below is returned for the host mirror but no t.state changes
  // until consumeTitlePendingTouch(t) (S08-10).
  if (secondaryCancelZoneAt(lx, ly) !== -1) return 'dismiss';
  if (titleHelpPageAt(lx, ly, liveLcdPolicyOpt(t)) !== -1) return 'help-page';
  if (secondarySubtitleAt(lx, ly)) return 'dismiss';
  const tab = helpTabAt(lx, ly);
  if (helpTabOutcome(tab, t.state.help.section).action === 'switch') return 'help-section';
  return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerCashShop(t, lx, ly) {
    // State 30 @0x6a778: the two 142x22 rows use the same two-tap rule
    // as the title lists. Owned rows cannot move the cursor
    // (NetMenu_KeyPressed @0x6ce90 guard mirrored on the touch arm).
    const live = liveLcd(t);
    const lcd = live
      ? { W: live.lcdW, H: live.lcdH, CX: live.lcdW >> 1, CY: live.lcdH >> 1 }
      : ROP2_TITLE_LCD;
    const row = cashShopRowAt(lx, ly, /** @type {any} */ (lcd));
    if (row >= 0 && t.state.cash.owned[row]) return 'none';
    const verdict = rop2TapOutcome(row, t.state.cash.shopSel);
    if (verdict === 'move') {
      t.state.cash.shopSel = row;
      raiseTitleEvent(t, `cash-shop-move:${row}`);
      return 'move';
    }
    if (verdict === 'activate') return attemptCashPurchase(t);
    return 'none';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerCashZone(t, lx, ly) {
  // States 31-35 arm @0x6a574: two-tap on _isCashBuy.
  const zone = cashOfflineZoneAt(lx, ly, { ...liveLcdPolicyOpt(t), screen: t.state.cash.screen });
  if (zone === -1) return 'none';
  const cursorYes = t.state.cash.cashBuy === 1;
  if ((zone === 'yes') !== cursorYes) {
    t.state.cash.cashBuy = cursorYes ? 0 : 1;
    raiseTitleEvent(t, `cash-move:${t.state.cash.cashBuy}`);
    return 'move';
  }
  return resolveCashAction(t);
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerCash(t, lx, ly) {
  if (t.state.cash.screen === 'pending' || t.state.cash.pendingSuccess?.touchOrigin) {
    // NetMenu t.state 2 @0x6a868 runs selectClear only, and its -16 dies in
    // the t.state-2 key arm @0x6cd78.
    return 'none';
  }
  if (t.state.cash.screen === 'success') {
    // NetMenu_checkTouchPoint @0x6a368 entries 37/38 (@0x6a424/@0x6a428)
    // branch directly to @0x6a654 (bypassing selectClear): every latched
    // point posts MainFrame_KeyPressed(-5), reopening the shop (@0x6d004).
    return handleTitleKeyCashSuccess(t, 'OK'); // success screen OK (key-dispatch arm, direct: pointerInner already gated mount/phase)
  }
  // State 30 @0x6a778 / states 31-35 @0x6a574: selectClear first — its
  // -16 is the CLR key (t.state 35 -> 30, t.state 30 -> the menu).
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  if (t.state.cash.screen === 'shop') return handleTitlePointerCashShop(t, lx, ly);
  return handleTitlePointerCashZone(t, lx, ly);
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleTitlePointerQuit(t, lx, ly) {
  // QuitApp_checkTouchPoint @0x63138: selectClear first (@0x63140 — its
  // -16 reaches QuitApp_KeyPressed's CLR arm @0x63d08, the menu; NO
  // subtitle band — hasBackBand false), then the two zones two-tap on
  // _isQuitGame.
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const tap = quitConfirmTapOutcome(lx, ly, t.state.quit.quitV);
  if (tap.action === 'select') {
    t.state.quit.quitV = tap.v;
    raiseTitleEvent(t, `quit-move:${tap.v}`);
    return 'move';
  }
  if (tap.action === 'confirm') return resolveQuitAction(t);
  return 'none';
}

export const ROP2_TITLE_POINTER_HANDLERS = Object.freeze({
  menu: handleTitlePointerMenu,
  start: handleTitlePointerStart,
  resreq: handleTitlePointerResReq,
  confirm: handleTitlePointerConfirm,
  help: handleTitlePointerHelp,
  net: handleTitlePointerNet,
  cash: handleTitlePointerCash,
  quit: handleTitlePointerQuit,
});

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @param {boolean} [deferred]
 * @returns {any}
 */
export function handleTitlePointerInner(t, lx, ly, deferred = false) {
  if (!t.state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
  // GameInfo/EAFrame register MainFrame_NullKey for every key AND point
  // handler (@0x380cc / @0x381a4): the boot splash eats all input.
  if (t.state.phase === 'gameinfo' || t.state.phase === 'logo') return handleTitlePointerSplash();
  if (t.state.phase === 'title') return handleTitlePointerIntro(t);
  if (!deferred) {
    // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
    // changing point while pending signed X > 0.
    if (t.pendingPoint && t.pendingPoint.x > 0) {
      // Help reports the latched second tap as an inert 'none' (HelpMenu
      // ignores it until the scheduled draw tail); the other sub-menus keep
      // the explicit 'dropped' verdict.
      return t.state.phase === 'help' ? 'none' : 'dropped';
    }
    if (lx >= 0) {
      t.pendingPoint = { x: Math.round(lx), y: Math.round(ly) };
    }
    // NetMenu presses only PARK the point (MainFrame_setTouchPoint); the
    // element's checkTouchPoint runs after Render (@0x6bca0). OK/S23-19.
    if (t.state.phase === 'net' || t.state.phase === 'cash') return 'latched';
  }
  const handler = (/** @type {any} */ (ROP2_TITLE_POINTER_HANDLERS))[t.state.phase];
  return handler ? handler(t, lx, ly) : null;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @param {boolean} [deferred]
 * @returns {any}
 */
export function handleTitlePointer(t, lx, ly, deferred = false) {
  const before = computeInputDrawToken(t.state);
  const beforeNotice = t.state.titleNotice;
  const verdict = handleTitlePointerInner(t, lx, ly, deferred);
  settleTitleNoticeAfterInput(t, beforeNotice, before);
  if (verdict !== null && computeInputDrawToken(t.state) !== before) {
    if (!deferred) clearStagedFrameState(t);
    invalidateDraw(t);
  }
  return verdict;
}
