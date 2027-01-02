// @ts-check
/* Rop2 title adapter — paint module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_TITLE_LCD, paintRoP2TitlePlan, describeRoP2MenuFrameBackDraw, ROP2_CASH_SHOP, rop2CashShopGeom } from '../../../presentation/render/title.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../../platform/primitives/frame-clock.js';
import { jsonCap } from '../../../../../platform/shell/surface-contract.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel } from '.././backdrop.js';
import { ROP2_SAVE_POPUP } from '../../../presentation/render/secondary.js';
import { TITLE_MOT_KEYS, SUB_MENU_PHASES, TITLE_NOTICE_FRAME_H, TITLE_NOTICE_CASH_GAP, titlePolicy, resetTitleBoundaryPen, selMirror, selStateSnapshot } from './shared.js';
import { clearStagedFrameState, clearStagedInputFlags, liveLcd, raiseTitleEvent } from './runtime.js';
import { consumeTitlePendingTouch } from './overlay.js';
import { handleTitlePointer } from './pointer.js';
import { buildTitleCurrentPlan } from './plans.js';

/**
 * @typedef {any} Rop2TitleState
 * @typedef {any} Rop2TitleRuntime
 */

/* Consume a parked NetMenu point after the frame's draw (NetMenu_Render
 *  @0x6bca0 calls checkTouchPoint after all drawing). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function dispatchTitlePendingPoint(t) {
  if (!t.pendingPoint || t.state.phase !== 'net' && t.state.phase !== 'cash') return null;
  const p = t.pendingPoint;
  t.pendingPoint = null;
  t.pendingTouch = null;
  const verdict = handleTitlePointer(t, p.x, p.y, true);
  if (verdict && verdict !== 'none' && verdict !== 'latched') raiseTitleEvent(t, `tap:${verdict}`);
  return verdict;
}

/* NetMenu_HideNotify @0x6aae8 (installed by NetMenu_SetElementFunc
 *  @0x6c71c): while a request is outstanding (_bNetConnecting != 0) hiding
 *  the app runs Network_Error immediately. Ranking type 3 -> t.state 1;
 *  purchase / SMS type -> 35 / 23. The queued bridge result still lands on
 *  its next host frame (the native callback is not cancelled). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function hideNotifyNetMenu(t) {
  if (t.state.phase === 'net' && t.state.net.netState === 2) {
    t.state.net.dueFailure = false;
    t.state.net.netState = 1;
    t.state.net.paintConn = null;
    t.frames.tickMs = ROP2_HOST_TICK_MS;
    t.networkCadence(false);
    raiseTitleEvent(t, 'net-hide');
    return 'net-fail';
  }
  if (t.state.phase === 'cash' && t.state.cash.screen === 'pending') {
    t.state.cash.screen = 'offline';
    t.state.cash.cashBuy = 0;
    t.frames.tickMs = ROP2_HOST_TICK_MS;
    t.networkCadence(false);
    raiseTitleEvent(t, 'cash-hide');
    return 'cash-fail';
  }
  return null;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} [options]
 * @returns {any}
 */
export function resolveTitleFramePlan(t, { includeStagedPlan = true } = {}) {
  // A head-staged input snapshot paints this frame with the PRE-input
  // owner/selection but the LIVE Process animation cells (drawRows /
  // drawSubCell), like the native Process-then-Render pair. Every branch
  // also returns paintedSel: the selMirror of the exact frame resolved
  // here, sampled BEFORE paint()'s tail dispatch can move the live t.state,
  // so rop2TitleSel always describes the frame rop2TitlePaint shows.
  const staged = t.state.stagedInput || null;
  if (staged) {
    if ('startSel' in staged) {
      const live = {
        phase: t.state.phase, cursor: t.state.cursor, startSel: t.state.startSel,
        confirmSel: t.state.confirmSel, confirmKind: t.state.confirmKind,
        confirmInfo: t.state.confirmInfo, deleteNotice: t.state.deleteNotice,
        help: t.state.help, quit: t.state.quit, resreq: t.state.resreq,
        drawValid: t.state.drawValid,
      };
      Object.assign(t.state, {
        phase: staged.phase, cursor: staged.cursor, startSel: staged.startSel,
        confirmSel: staged.confirmSel, confirmKind: staged.confirmKind,
        confirmInfo: staged.confirmInfo, deleteNotice: staged.deleteNotice,
        help: staged.help, quit: staged.quit, resreq: staged.resreq,
        drawValid: t.state.drawValid && t.state.paintPhase === staged.phase,
      });
      try {
        const plan = buildTitleCurrentPlan(t);
        return { plan, planPhase: staged.phase, paintedSel: selMirror(t.state, selStateSnapshot(t.state)) };
      } finally { Object.assign(t.state, live); }
    }
    const livePhase = t.state.phase;
    const liveCursor = t.state.cursor;
    const liveDrawValid = t.state.drawValid;
    t.state.phase = staged.phase;
    t.state.cursor = staged.cursor;
    t.state.drawValid = Boolean(staged.usePaintRows && t.state.paintPhase === staged.phase);
    try {
      const plan = buildTitleCurrentPlan(t);
      return { plan, planPhase: staged.phase, paintedSel: selMirror(t.state, selStateSnapshot(t.state)) };
    } finally {
      t.state.phase = livePhase;
      t.state.cursor = liveCursor;
      t.state.drawValid = liveDrawValid;
    }
  }
  const planPhase = includeStagedPlan ? (t.state.stagedPhase ?? null) : null;
  const stagedPlan = includeStagedPlan ? t.state.stagedPlan : null;
  if (stagedPlan) {
    // The staged plan was resolved before its frame's dispatch (tick
    // captures the snapshot alongside it); mirror that capture, not the
    // post-dispatch live t.state.
    const snapshot = t.state.stagedSelSnapshot && typeof t.state.stagedSelSnapshot === 'object'
      ? t.state.stagedSelSnapshot
      : selStateSnapshot(t.state, planPhase ? { phase: planPhase } : null);
    return { plan: stagedPlan, planPhase, paintedSel: selMirror(t.state, snapshot) };
  }
  const plan = buildTitleCurrentPlan(t);
  const paintedPhase = t.state.drawValid && t.state.paintPhase ? t.state.paintPhase : t.state.phase;
  return {
    plan,
    planPhase,
    paintedSel: selMirror(t.state, selStateSnapshot(t.state, { phase: paintedPhase })),
  };
}

/**
 * @param {any} plan
 * @param {Rop2TitleState} state
 * @returns {any}
 */
export function resolveTitleResReqPaintedPen(plan, state) {
  if (plan.resState === 0) return plan.isRestart === 1 ? '#4c4c4c' : '#ffffff';
  if (plan.resState === 1) {
    if (state.phase === 'resreq' && state.resreq.resState === 1) {
      state.resreq.frame = (state.resreq.frame ?? 0) + 1;
    }
    return '#ffffff';
  }
  return null;
}

/**
 * @param {any} plan
 * @returns {any}
 */
export function lastTitleTextDrawColor(plan) {
  for (let i = (plan.draws?.length ?? 0) - 1; i >= 0; i -= 1) {
    const d = plan.draws[i];
    if (d?.kind === 'text' && typeof d.color === 'string') return d.color;
  }
  return null;
}

/**
 * @param {string} shownPhase
 * @param {any} plan
 * @param {Rop2TitleState} state
 * @returns {any}
 */
export function resolveTitlePaintedPen(shownPhase, plan, state) {
  if (shownPhase === 'confirm' && plan.kind === 'rop2-confirm') {
    return plan.deleteNotice ? '#ffffff' : (plan.sel === 0 ? '#4c4c4c' : '#ffffff');
  }
  if (shownPhase === 'resreq' && plan.kind === 'rop2-resreq') {
    return resolveTitleResReqPaintedPen(plan, state);
  }
  return lastTitleTextDrawColor(plan);
}

/**
 * @param {string} shownPhase
 * @param {any} plan
 * @returns {boolean}
 */
export function shouldSkipTitleCancel(shownPhase, plan) {
  // GameMenu_drawCancel closes every sub-menu frame EXCEPT the two
  // notice arms that branch past it: NewGame_Render's delete-notice arm
  // (@0x75a0c..0x75a88 rejoins at @0x759f4, after the @0x759f0 call) and
  // ResReQ_Render state 1 (@0x74c54..0x74d6c, the call sits @0x74c3c).
  return (shownPhase === 'confirm' && Boolean(plan.deleteNotice))
    || (shownPhase === 'resreq' && plan.resState === 1)
    || (shownPhase === 'cash' && plan.kind === 'rop2-cash-success'); // 0x6b304 tail has no drawCancel
}

/**
 * @param {any} planPhase
 * @param {Rop2TitleState} state
 * @returns {any}
 */
export function resolveTitleShownPhase(planPhase, state) {
  return planPhase ?? (state.drawValid && state.paintPhase ? state.paintPhase : state.phase);
}

/* ROP2-B19 failure strip: the native 1-line popup frame (style 1, 80 %)
 *  + centred white text, placed just above the cancel band so it covers
 *  no row/control on ordinary frames (start/menu rows end ~253,
 *  confirm/resreq rows ~305 at the reference LCD). On `rop2-cash-shop`,
 *  the dsc box occupies H-59..H-1, so sit 3 px above its top. */
/**
 * @param {string} text
 * @param {any} lcd
 * @param {any} [frameKind]
 * @returns {any}
 */
export function describeTitleNoticeDraw(text, lcd, frameKind = null) {
  const W = lcd?.lcdW ?? ROP2_TITLE_LCD.W;
  const H = lcd?.lcdH ?? ROP2_TITLE_LCD.H;
  const dscY = frameKind === 'rop2-cash-shop'
    ? (lcd ? rop2CashShopGeom(/** @type {any} */ ({ W, H, CX: W >> 1, CY: H >> 1 })) : ROP2_CASH_SHOP).dsc.y
    : null;
  const y = dscY !== null ? dscY - TITLE_NOTICE_FRAME_H - TITLE_NOTICE_CASH_GAP : H - 48;
  return {
    kind: 'rop2-title-notice',
    draws: [
      { kind: 'popup-frame', x: 0, y, w: W, h: TITLE_NOTICE_FRAME_H, style: 1, alphaPct: ROP2_SAVE_POPUP.frame.alphaPct },
      Object.freeze({ kind: 'text', x: W >> 1, y: y + 4, color: '#ffffff', mode: 'center', strWidth: 1000, text }),
    ],
  };
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {boolean} subMenu
 * @param {any} assets
 * @returns {any}
 */
export function paintTitleBackdropFrame(t, subMenu, assets) {
  // GameMenu_drawBack @0x47fd4 opens with MenuFrame_drawBack (@0x48378,
  // _bInGame == 0): the black clear + the s/SPR_TITLE action-3 backdrop
  // repaint under the blend EVERY frame.
  if (subMenu) paintRoP2TitlePlan(t.ctx.ctx, describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, liveLcd(t) || {}), assets);
  const backdrop = subMenu ? paintRoP2HostBackdrop(t.ctx.ctx, assets) : null;
  if (backdrop) t.publish('rop2TitleBack', `${backdrop.sweepY}/${backdrop.lineFrm}`);
  return backdrop;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {string} shownPhase
 * @param {any} plan
 * @returns {void}
 */
export function commitTitlePaintedPen(t, shownPhase, plan) {
  const paintedPen = resolveTitlePaintedPen(shownPhase, plan, t.state);
  if (paintedPen === null) return;
  t.hfPen.color = paintedPen;
  if (t.state.phase === 'resreq') t.state.resreq.penColor = paintedPen;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} auditKind
 * @param {any} assets
 * @returns {any}
 */
export function paintTitleNoticeStrip(t, auditKind, assets) {
  // ROP2-B19: painted after the tail dispatch (and off the staged plan)
  // so a refusal raised by this frame's own tap still shows on it.
  if (!t.state.titleNotice) return null;
  return paintRoP2TitlePlan(t.ctx.ctx, describeTitleNoticeDraw(t.state.titleNotice, liveLcd(t), auditKind), assets);
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} composed
 * @param {any} paintedSel
 * @param {boolean} scheduled
 * @returns {void}
 */
export function publishTitlePaintResult(t, composed, paintedSel, scheduled) {
  // MainFrame_setTouchPoint's pending point is cleared on the frame advance
  // (MainFrame_initTouchPoint @0x5be94 via ElementPointXY @0x5becc); the
  // scheduled owner draw is that frame boundary for the title adapter.
  if (scheduled) t.pendingPoint = null;
  t.publish('rop2TitleArt', 'ready'); // the only success path: without this the boot-time 'pending' sticks forever
  t.publish('rop2TitlePaint', jsonCap(composed, 4000));
  t.state.net.paintConn = null; // draw-then-increment: the connecting frame is consumed
  t.publish('rop2TitleMot', TITLE_MOT_KEYS[t.state.title.mot] ?? '');
  t.publish('rop2TitleSel', paintedSel);
  if (!t.state.seamBlocked) t.publish('rop2TitleError', ''); // never wipe a latched refusal
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} [options]
 * @returns {any}
 */
export function paintTitleFrame(t, { scheduled = true } = {}) {
  if ((!t.state.mounted && !t.state.stagedInput) || !t.ctx.ctx) return null;
  const { plan, planPhase, paintedSel } = resolveTitleFramePlan(t);
  if (scheduled) {
    clearStagedFrameState(t);
    clearStagedInputFlags(t);
  }
  if (!plan) return null;
  const assets = t.ctx.assets?.() ?? null;
  if (!assets) { t.publish('rop2TitleArt', 'pending'); return null; }
  try {
    // Start/confirm/help/net/cash/quit are native submenu frames: drawBack
    // + rows + cancel repaint EVERY frame (StartMenu_Render @0x73f68 /
    // NewGame_Render @0x75650 / HelpMenu_Render @0x485d8 / NetMenu_Render
    // @0x6b9e0 / QuitApp_Render @0x636c0) so no depth ghosts. Title/menu
    // phases are self-complete (clear + sprites) and paint alone.
    const shownPhase = resolveTitleShownPhase(planPhase, t.state);
    const subMenu = SUB_MENU_PHASES.has(shownPhase);
    const backdrop = paintTitleBackdropFrame(t, subMenu, assets);
    const audit = paintRoP2TitlePlan(t.ctx.ctx, plan, assets);
    commitTitlePaintedPen(t, shownPhase, plan);
    resetTitleBoundaryPen(t.hfPen, titlePolicy(t.ctx), 'TitleAdapter_paint:reset-font-pen');
    const cancel = subMenu && !shouldSkipTitleCancel(shownPhase, plan) ? paintRoP2HostCancel(t.ctx.ctx, assets) : null;
    dispatchTitlePendingPoint(t); // touch dispatch is the LAST step of the native Render
    if (scheduled && shownPhase === 'help') consumeTitlePendingTouch(t);
    const notice = paintTitleNoticeStrip(t, audit.kind, assets);
    /** @type {any} */ const composed = { ...audit, notes: plan.notes ?? [], backdrop, cancel };
    if (notice) composed.notice = notice;
    publishTitlePaintResult(t, composed, paintedSel, scheduled);
    return composed;
  } catch (error) {
    t.publish('rop2TitleError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}
