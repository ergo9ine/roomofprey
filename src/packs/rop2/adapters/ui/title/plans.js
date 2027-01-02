// @ts-check
/* Rop2 title adapter — plans module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_MAIN_MENU_MOTION, ROP2_START_MENU, ROP2_CONFIRM_POPUP, describeRoP2TitleDraw, describeRoP2MainMenuDraw, describeRoP2StartMenuDraw, describeRoP2ConfirmDraw, describeRoP2TitleHelpDraw, describeRoP2NetPopupDraw, describeRoP2NetConnectingDraw, describeRoP2CashShopDraw, describeRoP2CashDetailDraw, describeRoP2CashConfirmDraw, describeRoP2CashOfflineDraw, describeRoP2CashSuccessDraw, describeRoP2QuitAppDraw, describeRoP2ResReqDraw, ROP2_RESREQ, ROP2_BOOT_SPLASH, describeRoP2BootSplashDraw, rop2ConfirmInfoLines } from '../../../presentation/render/title.js';
import { ROP2_HELPMENU, ROP2_HELP_PRODUCT, ROP2_HELP_VERSION } from '../../../presentation/render/secondary.js';
import { rop2HelpPageLines } from '../../../presentation/render/menu.js';
import { titleBankText, CONFIRM_SUBTITLE, titlePolicy } from './shared.js';
import { liveLcd, liveLcdOpt, liveLcdPolicyOpt } from './runtime.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @param {string} shownPhase
 * @returns {any}
 */
export function planTitleBootSplash(t, content, shownPhase) {
  const logo = t.ctx.assets?.()?.banks?.[ROP2_BOOT_SPLASH.logo.bank]?.[ROP2_BOOT_SPLASH.logo.child];
  return describeRoP2BootSplashDraw({
    phase: shownPhase, ...(liveLcd(t) || {}),
    ...(logo && Number.isInteger(logo.height) ? { logoH: logo.height } : {}),
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function planTitleScreen(t) {
  const title = t.state.drawValid && t.state.paintPhase === 'title' && t.state.paintTitle ? t.state.paintTitle : t.state.title;
  return describeRoP2TitleDraw(title, liveLcdPolicyOpt(t));
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function planTitleMainMenu(t) {
  const rows = t.state.drawValid && t.state.paintPhase === 'menu' && t.state.paintRows ? t.state.paintRows : t.state.rows;
  return describeRoP2MainMenuDraw({
    backdropCell: 0, // drawBack 0x63a7c stores WITHOUT the +1 the title loop does
    rowMots: rows.map((/** @type {any} */ r, /** @type {any} */ i) => ROP2_MAIN_MENU_MOTION.actionFor(i, r.mot)),
    rowCells: rows.map((/** @type {any} */ r) => r.cell),
  }, liveLcd(t) || {});
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleStartMenu(t, content) {
  const texts = ROP2_START_MENU.labelIds.map((id) => titleBankText(content, 't/T_MAINM', id) ?? ROP2_START_MENU.targets[id]);
  // StartMenu_Render @0x73fa8 compares each row against the CURRENT
  // _iStartSel (input writes it), so a phantom cursor 4/5 leaves no row
  // highlighted on the very next frame.
  return describeRoP2StartMenuDraw({ sel: t.state.startSel, texts, subTitle: 0, subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t) });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleConfirm(t, content) {
  const bodyId = (/** @type {any} */ (ROP2_CONFIRM_POPUP.bodyIds))[t.state.confirmKind];
  const bodyText = titleBankText(content, 't/T_MAINM', t.state.deleteNotice ? ROP2_CONFIRM_POPUP.deleteNoticeId : bodyId) ?? '';
  // Row labels (native Text(0,0)/(0,1); notice Text(0,16)); the fallback
  // strings are the decoded catalog values when content is not loaded.
  const rowLabels = t.state.deleteNotice
    ? [titleBankText(content, 't/T_SYS', ROP2_CONFIRM_POPUP.noticeLabel.id) ?? 'OK']
    : ROP2_CONFIRM_POPUP.rowLabels.ids.map((id, i) => titleBankText(content, 't/T_SYS', id) ?? (i === 0 ? '예' : '아니오'));
  return describeRoP2ConfirmDraw({
    sel: t.state.confirmSel ?? (/** @type {any} */ (ROP2_CONFIRM_POPUP.defaultCursor))[t.state.confirmKind],
    bodyText,
    deleteNotice: t.state.deleteNotice,
    subTitle: (/** @type {any} */ (CONFIRM_SUBTITLE))[t.state.confirmKind] ?? null,
    subCell: t.state.drawSubCell ?? t.state.subCell,
    rowLabels,
    infoLines: rop2ConfirmInfoLines(t.state.confirmInfo, content, { policy: titlePolicy(t.ctx) }), ...liveLcdOpt(t), // NewGame_Render @0x7575c/@0x75830
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleHelp(t, content) {
  const laid = rop2HelpPageLines(content, t.state.help.section, t.state.help.page);
  return describeRoP2TitleHelpDraw({
    section: t.state.help.section,
    page: t.state.help.page,
    header: titleBankText(content, 't/T_HELP', 0) ?? '',
    lines: laid.lines,
    geom: ROP2_HELPMENU,
    special: { product: ROP2_HELP_PRODUCT, version: ROP2_HELP_VERSION },
    maxPage: laid.maxPage,
    subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t),
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleNet(t, content) {
  // State 0 consent T_MAINM[23] / t.state 1 retry T_MAINM[26] (setPopupMsg
  // bank 4 @0x6aa30/@0x6aa54); t.state 2 is the connecting screen
  // (Render @0x6c2a4: popup frame + SPR_CONN action-0 cell, no zones,
  // no subtitle). Row labels Text(0,0)/(0,1) with the decoded catalog
  // fallbacks when content is not loaded.
  if (t.state.net.netState === 2 || t.state.net.paintConn) {
    return describeRoP2NetConnectingDraw({ connCell: t.state.net.paintConn?.cell ?? t.state.net.connCell, ...liveLcdOpt(t) });
  }
  const bodyId = t.state.net.netState === 1 ? 26 : 23;
  return describeRoP2NetPopupDraw({
    netState: t.state.net.netState,
    askConn: t.state.net.askConn,
    bodyText: titleBankText(content, 't/T_MAINM', bodyId) ?? '',
    labels: [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'],
    subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t),
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function planTitleCashPending(t) {
    // NetMenu Render t.state 2 @0x6c2a4: the shared connecting frame with
    // the cancel corner; enters from the final confirmation until the
    // shipped bridge's next-frame result (37/38).
    return describeRoP2NetConnectingDraw({ connCell: t.state.cash.pendingCell | 0, ...liveLcdOpt(t) });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCashSuccess(t, content) {
    const item = t.state.cash.successItem === 1 ? 1 : 0;
    return describeRoP2CashSuccessDraw({
      item,
      name: titleBankText(content, 't/T_CASH', item) ?? '',
      lineText: titleBankText(content, 't/T_CASH', 9) ?? '',
      noteText: titleBankText(content, 't/T_CASH', 10) ?? '',
      subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t),
    });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCashShop(t, content) {
    return describeRoP2CashShopDraw({
      sel: t.state.cash.shopSel,
      labels: [titleBankText(content, 't/T_CASH', 0) ?? '', titleBankText(content, 't/T_CASH', 1) ?? ''],
      price: titleBankText(content, 't/T_CASH', 2) ?? '',
      ownedLabel: titleBankText(content, 't/T_CASH', 3) ?? '',
      descriptions: [titleBankText(content, 't/T_CASH', 4) ?? '', titleBankText(content, 't/T_CASH', 5) ?? ''],
      owned: t.state.cash.owned ?? [false, false],
      subCell: t.state.drawSubCell ?? t.state.subCell,
      ...(liveLcd(t) || {}),
    });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCashDetail(t, content) {
  const yesNo = [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'];
    return describeRoP2CashDetailDraw({
      item: t.state.cash.shopSel,
      name: titleBankText(content, 't/T_CASH', t.state.cash.shopSel) ?? '',
      price: titleBankText(content, 't/T_CASH', 2) ?? '',
      msgText: titleBankText(content, 't/T_CASH', 6) ?? '',
      labels: yesNo,
      cashBuy: t.state.cash.cashBuy,
      subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t),
    });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCashConfirm(t, content) {
    const variant = t.state.cash.screen === 'confirmA' ? 33 : 34;
    return describeRoP2CashConfirmDraw({
      variant,
      msgText: titleBankText(content, 't/T_CASH', variant === 33 ? 7 : 8) ?? '',
      labels: [
        titleBankText(content, 't/T_CASH', variant === 33 ? 12 : 28) ?? (variant === 33 ? '확인' : '*확인'),
        titleBankText(content, 't/T_CASH', 13) ?? '취소',
      ],
      cashBuy: t.state.cash.cashBuy,
      subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t),
    });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCashOffline(t, content) {
  const yesNo = [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'];
  return describeRoP2CashOfflineDraw({
    cashBuy: t.state.cash.cashBuy,
    bodyText: titleBankText(content, 't/T_CASH', 11) ?? '',
    labels: yesNo,
    subCell: t.state.drawSubCell ?? t.state.subCell,
    ...(liveLcd(t) || {}),
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleCash(t, content) {
  switch (t.state.cash.screen) {
    case 'pending': return planTitleCashPending(t);
    case 'success': return planTitleCashSuccess(t, content);
    case 'shop': return planTitleCashShop(t, content);
    case 'detail': return planTitleCashDetail(t, content);
    case 'confirmA': return planTitleCashConfirm(t, content);
    case 'confirmB': return planTitleCashConfirm(t, content);
    default: return planTitleCashOffline(t, content);
  }
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleResReq(t, content) {
  // ResReQ_Render @0x74a34: T_MAINM[7] + 예/아니오 (t.state 0) or
  // T_MAINM[36] + 'OK' (t.state 1, Text(0,16) @0x74d48).
  const done = t.state.resreq.resState === 1;
  const frame = t.state.resreq.frame ?? 0;
  return describeRoP2ResReqDraw({
    resState: t.state.resreq.resState,
    isRestart: t.state.resreq.isRestart,
    bodyText: titleBankText(content, ROP2_RESREQ.bodyBank, done ? ROP2_RESREQ.bodyIds.done : ROP2_RESREQ.bodyIds.ask) ?? '',
    labels: done
      ? [titleBankText(content, 't/T_SYS', ROP2_RESREQ.okLabel.id) ?? 'OK']
      : [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'],
    subCell: t.state.drawSubCell ?? t.state.subCell,
    frame,
    penColor: t.state.resreq.penColor ?? '#ffffff',
    ...liveLcdPolicyOpt(t),
  });
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
export function planTitleQuit(t, content) {
  // QuitApp question T_MAINM[37] (Text_getText(4,0x25) @0x6371c).
  return describeRoP2QuitAppDraw({
    quitV: t.state.quit.quitV,
    bodyText: titleBankText(content, 't/T_MAINM', 37) ?? '',
    labels: [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'], ...liveLcdOpt(t),
  });
}

export const ROP2_TITLE_PHASE_PLANNERS = Object.freeze({
  start: planTitleStartMenu,
  confirm: planTitleConfirm,
  help: planTitleHelp,
  net: planTitleNet,
  cash: planTitleCash,
  resreq: planTitleResReq,
  quit: planTitleQuit,
});

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function buildTitleCurrentPlan(t) {
  const content = t.ctx.content?.() ?? null;
  const shownPhase = t.state.drawValid && t.state.paintPhase ? t.state.paintPhase : t.state.phase;
  if (shownPhase === 'gameinfo' || shownPhase === 'logo') return planTitleBootSplash(t, content, shownPhase);
  if (shownPhase === 'title') return planTitleScreen(t);
  if (shownPhase === 'menu') return planTitleMainMenu(t);
  const planner = (/** @type {any} */ (ROP2_TITLE_PHASE_PLANNERS))[t.state.phase];
  return planner ? planner(t, content) : null;
}

/* Stage the pre-input t.state the CURRENT frame must paint.
 *
 *  MenuFrame_Render @0x63e24 consumes the stored point at its HEAD
 *  (@0x63e44 MainFrame_isTouchState / @0x63fa4 MenuFrame_checkTouchPoint)
 *  but still runs its own drawBack + six MAIN row sprites (@0x63e60..
 *  @0x63f00) in that same call: a Help/Quit activation shows the six rows
 *  for one more frame, and the new owner first renders on the next
 *  timerCB. The sub-menu Renders draw first and consume at their tail
 *  (QuitApp_Render 0x63868..0x63888 -> QuitApp_checkTouchPoint 0x63138,
 *  ResReQ_Render 0x74d6c..0x74d80 -> ResReQ_checkTouchPoint 0x72b74,
 *  StartMenu_Render / NewGame_Render tails), so their tap-consuming frame
 *  also paints the PRE-tap selection.
 *
 *  Only the selection/owner fields are snapshotted: the animation fields
 *  (drawRows / drawSubCell and the Process snapshots) must stay live so the
 *  consuming frame paints this tick's cells, exactly like the native
 *  Process-before-Render pairs. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function stageTitleInputFramePlan(t) {
  if (!t.state.mounted || t.state.stagedInput) return false;
  t.state.stagedInput = {
    phase: t.state.phase,
    cursor: t.state.cursor,
    startSel: t.state.startSel,
    confirmSel: t.state.confirmSel,
    confirmKind: t.state.confirmKind,
    confirmInfo: t.state.confirmInfo,
    deleteNotice: t.state.deleteNotice,
    help: { ...t.state.help },
    quit: { ...t.state.quit },
    resreq: { ...t.state.resreq },
  };
  return true;
}

/* Drop a head-staged input snapshot: a root-menu cursor MOVE is applied by
 *  MenuFrame_checkTouchPoint at the render head and the same call then
 *  draws its rows (@0x63e50..@0x63f00), so the moved cursor IS this
 *  frame's picture (only an owner change keeps the old six-row frame). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function discardTitleStagedFramePlan(t) {
  t.state.stagedInput = false;
}
