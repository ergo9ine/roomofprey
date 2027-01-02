// @ts-check
/* Rop2 title adapter — transitions module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_MAIN_MENU_ROWS, ROP2_START_MENU, ROP2_CONFIRM_POPUP } from '../../../presentation/render/title.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../../platform/primitives/frame-clock.js';
import { quitConfirmOkOutcome } from '../../../presentation/ui/secondary.js';
import { ROP2_DRAW_BACK, rop2HelpPageLines } from '../../../presentation/render/menu.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { titleCallSeam, TITLE_NOTICE_READ_FAILED, titlePolicy, showTitleNotice, clearTitleNotice, resolveTitleResReqInitPen, resolveTitleResReqDonePen, resetConfirmState, transitionBackToStartPhase, isCashLoadStorageRefusal, cashSelectUnowned } from './shared.js';
import { runTitleDeleteSeam, runResReqAutoSaveSeam, executeCashPurchaseSeam, applyCashPurchaseRefusal, surfaceCashLoadFailure, runTitleConfirmSeam } from './seams.js';
import { clearPendingTouchPoint, invalidateDraw, raiseTitleEvent, resetMenuRowMotions, syncSubCell, readCashOwned } from './runtime.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleMenu(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.pendingToMenu = false;
  t.state.titleBgmLatched = true;
  t.state.menuBgmLatched = false;
  t.state.phase = 'menu';
  t.state.cursor = 0;
  t.state.drawSubCell = t.state.subCell;
  resetMenuRowMotions(t);
  invalidateDraw(t);
  raiseTitleEvent(t, 'to-menu');
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'menu');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleStart(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.phase = 'start';
  t.state.startSel = titleCallSeam(t.ctx.session, 'titleHasSave') ? ROP2_START_MENU.defaultCursorWithSave : 0;
  t.state.drawStartSel = t.state.startSel;
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'start');
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} kind
 * @returns {void}
 */
export function toTitleConfirm(t, kind) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.phase = 'confirm';
  t.state.confirmKind = kind;
  t.state.deleteNotice = false;
  t.state.drawSubCell = t.state.subCell;
  // setSelMenu curSel @0x74f7c/0x74e90/0x74d98: newGame 1, continue 0, restart 1.
  t.state.confirmSel = (/** @type {any} */ (ROP2_CONFIRM_POPUP.defaultCursor))[kind] ?? 0;
  // The three OnMsgOpen arms run GameData_LoadForMainMenu @0x40df4 while
  // _isMustRead stands (@0x75040/@0x74f4c/@0x74e60): the popup's info lines
  // print the stored run's floor/room and team/playtime globals.
  t.state.confirmInfo = titleCallSeam(t.ctx.session, 'titleSaveInfo') ?? null;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'confirm');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleHelp(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  // HelpMenu_OnMsgOpen(1) @0x46148: subtitle 2, setMenu(8) + setText(0).
  t.state.phase = 'help';
  t.state.help = { section: 0, page: 0 };
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'help');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleNet(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  // NetMenu_OnMsgOpen(1,0) @0x6c818: Init + ChangeNetState(0) (consent
  // popup T_MAINM[23], _isAskConn reset to 0 = cursor on 아니오 @0x6aa30).
  // MainFrame_Process has been counting during the menu, so drawBack's
  // scanline phase starts from that global frame (S23-22).
  ROP2_DRAW_BACK.frame = t.frames.frames;
  t.state.phase = 'net';
  t.state.net = { netState: 0, askConn: 0, connElapsedMs: 0, connAccumMs: 0, connCell: 0, drawConnCell: 0, connStartMs: 0, dueFailure: false, paintConn: null };
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'net');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleCash(t) {
  syncSubCell(t);
  ROP2_DRAW_BACK.frame = t.frames.frames;
  clearPendingTouchPoint(t);
  if (t.state.cash?.pendingSuccess?.touchOrigin) {
    t.frames.tickMs = ROP2_HOST_TICK_MS;
    t.networkCadence(false);
  }
  // NetMenu_FreeRes @0x6c660 -> SP_releaseSpResS releases CONN when the
  // previous NetMenu owner closes (Gbm_ReleaseImage -> UM_knlFree clears
  // the image pointer @0x75f80..0x75f84). The root-to-cash entry runs
  // NetMenu_Init @0x6c7a8, which reloads the zero image pointer, and
  // SP_loadSprite @0x72a18..0x72a20 unconditionally stores frame byte 0 at
  // sprite+0x38 (= _cSprConn+0x40). Retries and the success-to-shop path
  // never FreeRes, so they keep the loaded cell.
  t.state.net.connCell = 0;
  t.state.net.drawConnCell = 0;
  t.state.net.paintConn = null;
  // NetMenu_OnMsgOpen cash arm lands on ChangeNetState(30): the two-item
  // T_CASH list. The saved bag is reloaded and the first unowned row is
  // selected (NetMenu_OnStateMsgOpen @0x6c988..0x6c9f4); only an unowned
  // row can be activated.
  const loadResult = titleCallSeam(t.ctx.session, 'titleLoadItemData'); // NetMenu t.state 30 entry @0x6c988
  if (isCashLoadStorageRefusal(loadResult)) {
    // P2-10: a refused bag reload (patched) must not open the shop on stale
    // owned info (a cold live bag would buy [130] over the unread [4]) —
    // stay on the menu, navigable, so re-entering retries the reload. No
    // writes and no purchase are reachable from this refused action.
    surfaceCashLoadFailure(t, loadResult);
    raiseTitleEvent(t, 'cash-load-refused');
    return;
  }
  t.state.phase = 'cash';
  surfaceCashLoadFailure(t, loadResult);
  const owned = readCashOwned(t);
  t.state.cash = { screen: 'shop', shopSel: cashSelectUnowned(owned), cashBuy: 1, owned, pendingSuccess: null };
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'cash');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function toTitleQuit(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  // QuitApp_OnMsgOpen @0x63350: _isQuitGame seeded 0 = cursor on 아니오.
  t.state.phase = 'quit';
  t.state.quit = { quitV: 0 };
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'quit');
}

/* Sub-surface close (the native MenuFrame_OnMsgOpen(0)): back to the menu
 *  WITHOUT touching the row cursor — unlike toTitleMenu(t) (title->menu entry,
 *  which resets to row 0) — but re-running the motion walk (cursor row ->
 *  base 1, others -> base 3, counter 0). Every title sub-surface returns
 *  this way. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function backToTitleMenu(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.menuBgmLatched = false;
  t.state.phase = 'menu';
  t.state.drawSubCell = t.state.subCell;
  resetMenuRowMotions(t);
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'menu');
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} row
 * @returns {string}
 */
export function activateMainMenuRow(t, row) {
  const target = ROP2_MAIN_MENU_ROWS[row].target;
  t.publish('rop2TitleTarget', target);
  if (target === 'start') { toTitleStart(t); return 'activate-start-menu'; }
  if (target === 'help') { toTitleHelp(t); return 'activate-help-menu'; }
  if (target === 'network') { toTitleNet(t); return 'activate-net-menu'; }
  if (target === 'cash-shop') { toTitleCash(t); return 'activate-cash-shop'; }
  if (target === 'quit') { toTitleQuit(t); return 'activate-quit-app'; }
  titleCallSeam(t.ctx.session, 'titleActivate', target, row);
  return `activate:${target}`;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} row
 * @returns {string}
 */
export function activateStartMenuRow(t, row) {
  const target = ROP2_START_MENU.targets[row];
  // ORIGINAL-BUG P2-S07-03: StartMenu_checkTouchPoint @0x73e54 scans 6 touch rows, accepting invisible rows 4 and 5
  // Phantom touch rows 4/5 (StartMenu_checkTouchPoint scans six zones
  // @0x73ebc): -5 reaches StartMenu_selectStartMenu @0x75070 whose
  // `cmp r0,#3 / addls` table falls to the default `bx lr` @0x750ac.
  if (target === undefined) { raiseTitleEvent(t, `start-phantom:${row}`); return 'none'; }
  t.publish('rop2TitleTarget', target);
  // With no save file ALL THREE load arms skip their popup and go straight
  // to LoadFrame_setLoadWhat(3) with _iNewMenuState forced to 0 — the plain
  // new-game load (NewGame_OnMsgOpen @0x74fc4 -> @0x75030; Continue_OnMsgOpen
  // @0x74ed8 -> @0x74f34 strb 0 + setLoadWhat(3); Restart_OnMsgOpen @0x74de0
  // -> @0x74e48 strb 0 + setLoadWhat(3)). LoadFrame_Process lw3 @0x5b784
  // then runs LoadGame(1) + GameFrame_newGame @0x5b7d0 (no _mapToLoad, no
  // file). Reuse the already-wired new-game YES seam so the browser starts
  // the identical run without fabricating a popup.
  if (target === 'new-game' || target === 'continue' || target === 'restart') {
    const hasSave = typeof t.ctx.session?.titleHasSave === 'function'
      ? titleCallSeam(t.ctx.session, 'titleHasSave')
      : undefined;
    if (hasSave === null && applyRoP2Patch(titlePolicy(t.ctx), 'ROP2-B19', 'StartMenu_selectStartMenu:read-save-failure', { target })) {
      clearPendingTouchPoint(t);
      t.state.phase = 'start';
      t.state.seamBlocked = true;
      showTitleNotice(t.state, TITLE_NOTICE_READ_FAILED);
      t.publish('rop2TitleError', `rop2 host title: seam REFUSED "titleHasSave" (${target}: storage-read-failed)`);
      raiseTitleEvent(t, `${target}-read-refused`);
      return `activate:${target}:read-refused`;
    }
    if (hasSave !== true) {
      clearPendingTouchPoint(t); // LoadFrame lw3 -> GameFrame_SetElementFunc @0x432f4 -> MainFrame_ElementPointXY @0x5bec8
      t.state.phase = 'start';
      raiseTitleEvent(t, `${target}-direct`);
      const served = runTitleConfirmSeam(t, 'confirm:newGame:yes', 0);
      return served ? 'activate:new-game' : 'activate:new-game:seam-refused';
    }
    t.state.seamBlocked = false;
    clearTitleNotice(t.state);
    t.publish('rop2TitleError', '');
    toTitleConfirm(t, target === 'new-game' ? 'newGame' : target);
    return `confirm:${target}`;
  }
  clearPendingTouchPoint(t); // Collection_OnMsgOpen @0x742b8 -> Collection_SetElementFunc @0x72f98 -> MainFrame_ElementPointXY @0x5bec8
  titleCallSeam(t.ctx.session, 'titleActivate', target, row);
  return `activate:${target}`;
}

/* NetMenu KeyPressed(-5) @0x6d0c0 for states 0/1: cursor on 아니오 ->
 *  ChangeMainMenuFrame (back to the menu; the title path always takes the
 *  OnMsgOpen(0) arm — the from-flag @0xa3415 is bss-zero with no writer);
 *  cursor on 예 -> Network_Rank_Use (the attempt). The port has no radio,
 *  so the attempt resolves synchronously to the t.state-1 failure surface
 *  (native: Connect(3,0) -> t.state 2 -> netConnectCB -> Network_Error ->
 *  t.state 1, T_MAINM[26], _iNetworkType==3 arm @0x69404). */
/* Approved ROP2-B04: the drawn cancel control on the ranking connecting
 *  screen (and the CLR key) cancel the attempt and land where the native
 *  offline timeout lands (t.state 1, the T_MAINM[26] retry popup). The port
 *  keeps the t.state-2 progress animation and the > 60000 ms (300 x 200 ms t.frames; Network_CheckConnTime 0x69808-0x69814) timeout native. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function cancelNetConnect(t) {
  t.networkCadence(false);
  t.state.net.netState = 1;
  t.state.net.connElapsedMs = 0;
  t.state.net.connAccumMs = 0;
  t.state.net.connStartMs = 0;
  t.state.net.connCell = 0;
  t.state.net.drawConnCell = 0;
  t.state.net.paintConn = null;
  t.frames.tickMs = ROP2_HOST_TICK_MS;
  t.networkCadence(false);
  raiseTitleEvent(t, 'net-cancel');
  return 'net-cancel';
}

/* NetMenu consent resolve (states 0/1, -5 arm @0x6d0c0): cursor on
 *  아니오 -> NetMenu_ChangeMainMenuFrame (@0x6d160, the menu); cursor on
 *  예 -> Network_Rank_Use (@0x6d0dc), which tails to Network_Connect(3,0)
 *  (@0x6a314/@0x6a338) and enters the t.state-2 connecting screen — offline
 *  the tick timeout lands on the t.state-1 retry popup. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function resolveNetConsent(t) {
  if (t.state.net.askConn === 0) {
    backToTitleMenu(t);
    raiseTitleEvent(t, 'net-back');
    return 'net-back';
  }
  const first = t.state.net.netState === 0;
  t.state.net.netState = 2;
  // S18-17: Network_Connect(3,0) -> ChangeNetState(2) + setFrameRateNet(5)
  // (200 ms) + attempt start stamp (0x6a090/0x6a0d4). The retry keeps the
  // previous SPR_CONN cell: ChangeNetState never resets +0x40.
  t.state.net.connElapsedMs = 0;
  t.state.net.connAccumMs = 0;
  // Network_Connect @0x6a000 / Network_SMS_Con_Agree @0x6a1b8 stamp the
  // 64-bit _iNetConTime anchor (@0x6a090/@0x6a0d4); Network_CheckConnTime
  // @0x6978c samples MC_knlCurrentTime against it, not a frame count.
  t.state.net.connStartMs = t.nowMs();
  t.state.net.drawConnCell = t.state.net.connCell;
  t.state.net.dueFailure = false;
  t.state.net.paintConn = { cell: t.state.net.connCell };
  t.frames.tickMs = 200;
  t.networkCadence(true);
  raiseTitleEvent(t, first ? 'net-attempt' : 'net-retry');
  return first ? 'net-attempt' : 'net-retry';
}

/* NetMenu_KeyPressed t.state 30 OK (@0x6ce58/@0x6ce98: cursor+0x1f):
 *  the shop row opens its purchase detail (t.state 31+sel), never the
 *  offline screen directly. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function attemptCashPurchase(t) {
  // NetMenu_KeyPressed t.state 30 @0x6ce84: -1 (both owned) is refused;
  // ChangeNetState(31+sel) writes _isCashBuy=1 for 31/32/33 (@0x6aabc).
  if (t.state.cash.shopSel < 0 || t.state.cash.owned[t.state.cash.shopSel]) return 'none';
  t.state.cash.screen = 'detail';
  t.state.cash.cashBuy = 1;
  raiseTitleEvent(t, 'cash-detail');
  return 'cash-detail';
}

/* NetMenu KeyPressed(-5) for states 31-35 (the shared @0x6cd98 arm):
 *  cursor on 아니오 (or CLR) -> ChangeNetState(30), the shop (@0x6d14c);
 *  cursor on 예 advances 31/32 -> 33 (@0x6d17c), 33 -> 34 (@0x6d188),
 *  and 34/35 runs Network_Cash_Use (offline -> t.state 35 again). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function resolveCashAction(t) {
  if (t.state.cash.cashBuy === 0) {
    t.state.cash.screen = 'shop';
    t.state.cash.pendingSuccess = null;
    raiseTitleEvent(t, 'cash-shop');
    return 'cash-shop';
  }
  if (t.state.cash.screen === 'detail') {
    // ChangeNetState(31/32) writes _isCashBuy=1 (@0x6aabc).
    t.state.cash.screen = 'confirmA';
    t.state.cash.cashBuy = 1;
    raiseTitleEvent(t, 'cash-confirm-a');
    return 'cash-confirm-a';
  }
  if (t.state.cash.screen === 'confirmA') {
    // ChangeNetState(33) writes _isCashBuy=1; 34 writes 0 (@0x6aa08).
    t.state.cash.screen = 'confirmB';
    t.state.cash.cashBuy = 0;
    raiseTitleEvent(t, 'cash-confirm-b');
    return 'cash-confirm-b';
  }
  if (t.state.cash.screen === 'confirmB' || t.state.cash.screen === 'offline') {
    // S07-10: 34/35 예 -> Network_Cash_Use @0x6a2a4 -> Network_Connect(1,item)
    // @0x69fcc -> MyTimer_setFrameRateNet @0x6a000 (200 ms) + ChangeNetState(2)
    // @0x6a08c + requestMTX (@0x1b8680). NativeBridge_frame (@0x1a8870 ->
    // @0x1aa910) delivers MTX_Result_CB(0) @0x696f8 in the host-frame tail
    // immediately after timerLoop (@0x1aa978 -> @0x1aa988..0x1aaa40).
    t.state.cash.screen = 'pending';
    t.state.cash.pendingSuccess = { item: t.state.cash.shopSel | 0 };
    t.state.cash.pendingCell = t.state.net.connCell | 0;
    t.frames.tickMs = 200;
    t.networkCadence(true);
    raiseTitleEvent(t, 'cash-attempt');
    return 'cash-attempt';
  }
  raiseTitleEvent(t, 'cash-retry');
  return 'cash-retry';
}

/* MTX_Result_CB @0x696f8 (result 0/-9) -> NetMenu_buySuc @0x6ab28:
 *  insert key 130/131, set _switchColl bit 0/1, GameData_SaveItemData
 *  @0x40cfc, then ChangeNetState(37/38). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function completeCashSuccess(t) {
  const item = t.state.cash.pendingSuccess?.item;
  if (item !== 0 && item !== 1) return false;
  const { refused, res, error } = executeCashPurchaseSeam(t.ctx.session, item);
  if (refused && applyCashPurchaseRefusal({
    state: t.state, cashOwned: () => readCashOwned(t), cashSelectUnowned, publish: t.publish, raise: (/** @type {any} */ event) => raiseTitleEvent(t, event), policy: titlePolicy(t.ctx), item, res, error,
  })) {
    return false;
  }
  t.state.seamBlocked = false;
  clearTitleNotice(t.state);
  t.publish('rop2TitleError', '');
  t.state.cash.pendingSuccess = null;
  t.state.cash.screen = 'success';
  t.state.cash.successItem = item;
  t.state.cash.owned = readCashOwned(t);
  t.state.cash.cashBuy = 1;
  raiseTitleEvent(t, 'cash-success');
  return true;
}

/* S07-10: NativeBridge_frame (@0x1a8870 -> @0x1aa910) checks the pending MTX
 *  result flag (@0x1aa988..0x1aaa40) after guest timerLoop (@0x1aa978) in the
 *  same host-frame invocation, running MTX_Result_CB(0) (@0x696f8 ->
 *  NetMenu_buySuc @0x6ab28 -> Network_Close @0x693a4 -> MyTimer_setFrameRateMenu
 *  @0x693dc, 50 ms) while leaving any already-armed timer deadline intact. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function flushTitleHostFrameTail(t) {
  if (!t.state.mounted || t.state.phase !== 'cash' || !t.state.cash.pendingSuccess) return false;
  const ok = completeCashSuccess(t);
  t.frames.tickMs = ROP2_HOST_TICK_MS;
  t.frames.carry = 0;
  t.networkCadence(false);
  invalidateDraw(t);
  return ok;
}

/* QuitApp KeyPressed(-5) @0x63cd0: cursor on 아니오 -> OnMsgOpen(0)
 *  (menu); cursor on 예 -> MC_knlExit(0x1b) @0x63ce8 (terminates the pack session). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function resolveQuitAction(t) {
  const outcome = quitConfirmOkOutcome('quit-app', t.state.quit.quitV);
  if (outcome.action === 'title-menu') {
    backToTitleMenu(t);
    raiseTitleEvent(t, 'quit-back');
    return 'quit-back';
  }
  t.state.mounted = false;
  t.state.phase = 'exited';
  t.publish('rop2TitlePhase', 'exited');
  t.publish('rop2Exit', '1');
  titleCallSeam(t.ctx.session, 'titleExit', 0x1b);
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'exited');
  raiseTitleEvent(t, 'quit-exit');
  return 'quit-exit';
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function getHelpMaxPage(t) {
  const content = t.ctx.content?.() ?? null;
  return rop2HelpPageLines(content, t.state.help.section, 0).maxPage;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {boolean} yes
 * @returns {string}
 */
export function resolveConfirmPopup(t, yes) {
  const kind = t.state.confirmKind;
  if (yes && kind === 'newGame' && !t.state.deleteNotice) {
    // NewGame_selectNewGame @0x753bc(0), subtitle 4 + _iNewMenuState 0:
    // MX_sdRemove("at") @0x75400, _isFileDelete = 1 / _isFileExist = 0 /
    // _isMustRead = 1 (@0x7542c-0x75434), setPopupMsg(4, 9, 0x50) @0x7543c —
    // the delete step answers BEFORE the '삭제되었습니다.' notice shows, and
    // only the notice's own -5 (NewGame_KeyPressed @0x754a8 -> @0x755e4
    // setLoadWhat(3)) starts the run (the host's new-game load performs
    // the "at" removal; nothing else can run between the two).
    raiseTitleEvent(t, 'confirm-newGame-delete');
    const served = runTitleDeleteSeam(t.ctx, t.state, t.publish, (target, row) => runTitleConfirmSeam(t, target, row));
    if (!served) {
      clearPendingTouchPoint(t);
      resetConfirmState(t.state);
      transitionBackToStartPhase(t.state, t.ctx, t.publish);
      return 'confirm-yes:seam-refused';
    }
    t.state.deleteNotice = true;
    return 'delete-notice';
  }
  if (yes && kind === 'restart') {
    // NewGame_selectNewGame @0x753bc(0), subtitle 4 + _iNewMenuState 2
    // (@0x753f4 bne) -> `b ResReQ_OnMsgOpen` @0x75468: the restart asks a
    // SECOND time (T_MAINM[7]) before anything loads.
    clearPendingTouchPoint(t); // ResReQ_OnMsgOpen @0x73000 (@0x73064) -> MainFrame_ElementPointXY @0x5bec8
    t.state.phase = 'resreq';
    resetConfirmState(t.state);
    // ORIGINAL-BUG P2-S07-R3-V01: ResReQ_OnMsgOpen @0x73000 and ResReQ_KeyPressed @0x752d4 never call HF_SetColor, so fast keyboard restart inherits the last painted HF pen (#4c4c4c after Yes-selected NewGame_Render @0x759b0) into t.state-1 ResReQ_Render @0x74cf8.
    t.state.resreq = { resState: 0, isRestart: 0, frame: 0, penColor: resolveTitleResReqInitPen(t.hfPen, titlePolicy(t.ctx)) }; // @0x7303c / @0x73040
    raiseTitleEvent(t, 'confirm-restart-resreq');
    titleCallSeam(t.ctx.session, 'titleOnPhase', 'resreq');
    return 'resreq-open';
  }
  clearPendingTouchPoint(t);
  t.state.phase = 'start';
  resetConfirmState(t.state);
  raiseTitleEvent(t, `confirm-${kind}-${yes ? 'yes' : 'no'}`);
  const served = runTitleConfirmSeam(t, `confirm:${kind}:${yes ? 'yes' : 'no'}`, yes ? 0 : 1);
  if (!yes || !served) transitionBackToStartPhase(t.state, t.ctx, t.publish);
  return served ? `confirm-${yes ? 'yes' : 'no'}` : `confirm-${yes ? 'yes' : 'no'}:seam-refused`;
}

/* ResReQ_KeyPressed @0x752d4 -5 arm. State 0: _isRestart != 0 ->
 *  GameData_LoadGame(0) + _iResReQState = 1 (@0x75374/@0x7537c, the
 *  '저장했습니다.' frame); _isRestart == 0 -> StartMenu_OnMsgOpen(0)
 *  (@0x753a4, cursor kept). State 1: _mapToLoad = 0 + setLoadWhat(3)
 *  (@0x75340-0x75358) — the restart run starts through the restart seam. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {string}
 */
export function resolveResReqAction(t) {
  if (t.state.resreq.resState === 1) {
    clearPendingTouchPoint(t);
    t.state.phase = 'start';
    raiseTitleEvent(t, 'resreq-start');
    const served = runTitleConfirmSeam(t, 'confirm:restart:yes', 0);
    if (!served) transitionBackToStartPhase(t.state, t.ctx, t.publish);
    return served ? 'confirm-yes' : 'confirm-yes:seam-refused';
  }
  if (t.state.resreq.isRestart !== 0) {
    // [round-2 item 7] `mov r0,r2(0); bl GameData_LoadGame` @0x75370-0x75374
    // runs HERE, on the second 예 — the Restart reset and its map-0
    // auto-save land on storage before '저장했습니다.' shows; the final OK
    // (t.state 1) only starts the load (LoadFrame lw3, LoadGame(0) again).
    if (!runResReqAutoSaveSeam(t.ctx, t.state, t.publish, (target, row) => runTitleConfirmSeam(t, target, row))) {
      clearPendingTouchPoint(t);
      transitionBackToStartPhase(t.state, t.ctx, t.publish);
      raiseTitleEvent(t, 'resreq-save-failed');
      return 'resreq-save:seam-refused';
    }
    t.state.resreq = { ...t.state.resreq, resState: 1, frame: 0, penColor: resolveTitleResReqDonePen(t.state, t.hfPen, titlePolicy(t.ctx)) };
    raiseTitleEvent(t, 'resreq-saved');
    return 'resreq-saved';
  }
  clearPendingTouchPoint(t);
  transitionBackToStartPhase(t.state, t.ctx, t.publish);
  raiseTitleEvent(t, 'resreq-no');
  return 'resreq-no';
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
export function handleTitleKeyCashSuccess(t, key) {
  // States 37/38 @0x6d004: -5/'5' -> NetMenu_OnStateMsgOpen(1,30)
  // (the shop, owned rows reloaded) -> NetMenu_SetElementFunc ->
  // MainFrame_ElementPointXY @0x5bec8 (clears pending point); CLR is ignored.
  if (key !== 'OK' && key !== 'Enter') return 'none';
  clearPendingTouchPoint(t);
  const loadResult = titleCallSeam(t.ctx.session, 'titleLoadItemData'); // OnStateMsgOpen(1,30) @0x6c988
  if (isCashLoadStorageRefusal(loadResult)) {
    // P2-10: same refusal as shop entry — stay on the success screen,
    // navigable, so OK retries the reload instead of shopping unread.
    surfaceCashLoadFailure(t, loadResult);
    raiseTitleEvent(t, 'cash-load-refused');
    return 'cash-load-refused';
  }
  surfaceCashLoadFailure(t, loadResult);
  const owned = readCashOwned(t);
  t.state.cash = { screen: 'shop', shopSel: cashSelectUnowned(owned), cashBuy: 1, owned, pendingSuccess: null };
  raiseTitleEvent(t, 'cash-shop');
  return 'cash-shop';
}
