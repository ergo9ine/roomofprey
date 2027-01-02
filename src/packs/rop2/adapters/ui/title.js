// @ts-check
/* RoP2 host ADAPTER — native title + main/start/confirm menu surfaces.
 *
 * Adapts src/render/rop2/title.js (pure plan) to the browser controller:
 * owns ONLY the presentation state machine (title motion, menu rows, start
 * cursor, confirm popup) and forwards host actions through the ctx.session
 * seam. No geometry, no fonts, no targets re-typed — everything imports from
 * title.js. Paint execution is the committed `paintRoP2TitlePlan`.
 *
 * Phase model (native frame chain):
 *  'title'   Title_Render 0x3863c     intro(0) -> idle(1) -> exit(2) -> menu
 *  'menu'    MenuFrame_Render 0x63e24 six s/SPR_MAIN rows, two-tap rule
 *  'start'   StartMenu_Render 0x73f68 4 rows (처음부터/불러오기/다시하기/컬렉션)
 *  'confirm' NewGame_* 0x73ce8        예/아니오 rows + delete notice
 *  'resreq'  ResReQ_* 0x73000         restart re-ask (T_MAINM[7]) -> '저장했습니다.' OK
 *  'help'    HelpMenu_* 0x46148       8 sections, 190-wide 6-line pages
 *  'net'     NetMenu_* 0x6c818       states 0/1 consent/retry popups
 *  'cash'    NetMenu drawCash 0x6b30c state-30 shop / state-35 offline
 *  'quit'    QuitApp_* 0x63350       예/아니오 (예 = knlExit on native)
 *
 * Confirm row semantics (native, NOT assumed):
 *  - NewGame_Render 0x75650 draws Text_getText(0,0)=t/T_SYS[0]='예' for the
 *    LEFT entry (rect/label x=CX-42, touch zone x=CX-0x4b=45..111) and
 *    Text_getText(0,1)=t/T_SYS[1]='아니오' for the RIGHT entry (x=CX+42,
 *    zone CX+9=129..195); selectNewGame(0) proceeds (MX_sdRemove -> notice
 *    -> start / LoadFrame_setLoadWhat(3) / ResReQ) and selectNewGame(1) ->
 *    StartMenu_OnMsgOpen(0) cancels. So entry 0 = YES, entry 1 = NO.
 *  - NewGame_checkTouchPoint 0x73ce8 forwards tapped entries to
 *    MenuFrame_SelectTouchMenuList 0x61bfc: a tap on the NON-cursor entry
 *    only moves the cursor (raises 'confirm-move:<row>', no seam call); a
 *    tap on the ALREADY-cursor entry is the native -5 and resolves. The
 *    cursor opens at ROP2_CONFIRM_POPUP.defaultCursor[kind] (setSelMenu
 *    curSel 0x74f7c/0x74e90/0x74d98: newGame 1, continue 0, restart 1).
 *  - 예 on the NEW-GAME popup is the delete step (MX_sdRemove "at" @0x75400 —
 *    seam 'confirm:newGame:delete'; the host performs the removal inside its
 *    new-game load, which must read the "ia" the native keeps) and raises the
 *    '삭제되었습니다.' notice; acknowledging the notice (0x755e4) STARTS the
 *    game: it resolves as YES through the same seam path. The notice eats CLR and the cancel
 *    zones (NewGame_KeyPressed @0x754a8 answers -5/'5' only).
 *  - 예 on the RESTART popup opens ResReQ (@0x75468), never the run itself;
 *    ResReQ's own 예 runs GameData_LoadGame(0) — the restart save —
 *    ('confirm:restart:save', @0x75374) and the run starts on ResReQ's
 *    state-1 OK ('confirm:restart:yes').
 *  - With NO save, rows 0/1/2 all start a new game directly (the three
 *    OnMsgOpen no-file arms @0x75030 / @0x74f34 / @0x74e48).
 *  - The cancel zones (MenuFrame_selectClear @0x61c28) are CLR on every
 *    sub-surface (the -16 it posts reaches the frame's own KeyPressed).
 *  - A confirm answer the host cannot serve (session.titleActivate missing
 *    or throwing) publishes 'rop2TitleError' with a greppable 'seam REFUSED'
 *    marker — never a silent swallow (paint only clears the key while no
 *    refusal is latched).
 *  - ROP2-B19 patched storage refusals (new-game delete, ResReQ save,
 *    shop read/purchase) also latch `state.titleNotice`, painted on canvas
 *    every frame (a bottom popup strip) until a navigating key/tap, a
 *    successful retry, or a remount clears it; it never blocks input.
 *
 * ctx.session SEAM (all optional, guarded via callSeam):
 *  titleActivate(target, row)   app-owned targets ('options', 'collection',
 *                               start targets ('new-game'|'continue'|'restart'
 *                               ...), and confirm results ('confirm:<kind>:yes'
 *                               |':no', kind newGame|continue|restart), plus
 *                               'confirm:newGame:delete' (the MX_sdRemove step
 *                               that raises the delete notice) and
 *                               'confirm:restart:save' (ResReQ's second 예:
 *                               GameData_LoadGame(0) @0x75374).
 *                               'start'|'help'|'network'|'cash-shop'|'quit'
 *                               are adapter-internal phases (never forwarded).
 *  titleHasSave() -> boolean    start-menu default cursor (0x75194)
 *  titleSaveInfo() -> record    the decoded stored "at" (or null) whose
 *                               globals the confirm popup's info lines print
 *  titleOnPhase(phase)          observer: 'title', 'title-exit', 'menu',
 *                               'start', 'confirm', 'help', 'net', 'cash',
 *                               'quit', 'title-idle' (audio wiring hooks
 *                               the title enter/exit events here)
 *
 * Dataset keys: rop2TitlePhase, rop2TitleMot, rop2TitleSel, rop2TitleTarget,
 * rop2TitlePaint (audit JSON), rop2TitleEvent, rop2TitleArt, rop2TitleError.
 */
import {
  ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION, ROP2_START_MENU,
  ROP2_CONFIRM_POPUP, ROP2_SUBTITLE, ROP2_TITLE_LCD, ROP2_TITLE_MOTIONS,
  describeRoP2TitleDraw, describeRoP2MainMenuDraw, describeRoP2StartMenuDraw,
  describeRoP2ConfirmDraw, paintRoP2TitlePlan, describeRoP2MenuFrameBackDraw,
  describeRoP2TitleHelpDraw, describeRoP2NetPopupDraw, describeRoP2NetConnectingDraw,
  ROP2_NET_CONNECTING,
  ROP2_CASH_SHOP, rop2CashShopGeom, describeRoP2CashShopDraw, describeRoP2CashDetailDraw, describeRoP2CashConfirmDraw,
  describeRoP2CashOfflineDraw, describeRoP2CashSuccessDraw, describeRoP2QuitAppDraw,
  describeRoP2ResReqDraw, ROP2_RESREQ, resReqZoneAt, startMenuShiftRow,
  ROP2_BOOT_SPLASH, describeRoP2BootSplashDraw, rop2ConfirmInfoLines,
  titleRowAt, startMenuRowAt, confirmRowAt, roP2TapOutcome,
  netPopupZoneAt, cashShopRowAt, cashOfflineZoneAt, titleHelpPageAt,
  roP2TitleTap, stepRoP2Title, changeRoP2TitleMot,
} from '../../presentation/render/title.js';
import { makeFrameClock, DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, bankText } from '../../../../platform/shell/surface-contract.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel } from './backdrop.js';
import {
  secondaryCancelZoneAt, secondarySubtitleAt,
  helpTabAt, helpTabOutcome, helpKeyOutcome,
  quitConfirmTapOutcome, quitConfirmOkOutcome,
} from '../../presentation/ui/secondary.js';
import { ROP2_HELPMENU, ROP2_HELP_PRODUCT, ROP2_HELP_VERSION, ROP2_SAVE_POPUP } from '../../presentation/render/secondary.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep, rop2HelpPageLines } from '../../presentation/render/menu.js';
import { rop2InitTouchPoint } from '../../presentation/ui/key-latch.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {any} RoP2TitleCtx
 * @typedef {any} RoP2TitleState
 * @typedef {any} RoP2TitleRuntime
 * @typedef {any} RoP2TitleSession
 * @typedef {{ color: string }} RoP2HfPen
 * @typedef {{ cell: number }} RoP2SubTitlePhase
 * @typedef {(key: string, value: any) => void} RoP2TitlePublish
 * @typedef {(target: string, row: number) => boolean} RoP2TitleSeamConfirm
 */

/**
 * Text-bank lookup accepting the numeric entry ids used by the native
 * catalogs; the shared helper's typed signature takes string ids, while
 * the runtime entries are keyed by id either way.
 * @param {any} content
 * @param {string} bankName
 * @param {any} id
 * @returns {string | null}
 */
function titleBankText(content, bankName, id) {
  return bankText(content, bankName, /** @type {any} */ (id));
}


/**
 * Guarded session-seam invocation forwarded to the shared helper; the
 * shared helper's typed rest signature is narrowed in its declaration,
 * so it is widened here -- the runtime forwarding is unchanged.
 * @param {any} session
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function titleCallSeam(session, name, ...args) {
  return (/** @type {(session: any, name: string, ...args: any[]) => any} */ (callSeam))(session, name, ...args);
}

const CONFIRM_SUBTITLE = Object.freeze({
  newGame: ROP2_SUBTITLE.labels.indexOf('new-game'),
  continue: ROP2_SUBTITLE.labels.indexOf('continue'),
  restart: ROP2_SUBTITLE.labels.indexOf('new-game'), // the native NewGame frame serves restart
});

const TITLE_MOT_KEYS = Object.freeze(['intro', 'idle', 'exit', 'backdrop']);
/* The title-side GameMenu frames: each Render opens with GameMenu_drawBack
 *  @0x47fd4 (StartMenu @0x73f68, NewGame @0x75650, HelpMenu @0x485d8, NetMenu
 *  @0x6b9e0, the state-35 cash arm @0x6bd84, QuitApp @0x636c0). */
const SUB_MENU_PHASES = Object.freeze(new Set(['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit']));
const EMPTY_LCD_OPT = Object.freeze({});
// ROP2-B19: patched storage refusals paint this one-line notice on canvas
// (the DOM status line is clipped and dataset keys are audit-only). It is
// non-blocking: navigation/retry clears it, a fresh refusal re-sets it.
const TITLE_NOTICE_SAVE_FAILED = ROP2_SAVE_POPUP.failTexts.normal; // '저장 실패'
const TITLE_NOTICE_READ_FAILED = '불러오기 실패';
const TITLE_NOTICE_BAG_FULL = '가방이 가득 찼습니다';
const TITLE_NOTICE_FRAME_H = 19; // rop2PopupMsgFrame 1-line height (11+4+4)
const TITLE_NOTICE_CASH_GAP = 3; // clear px above cash-shop dsc box

/**
 * @param {any} ctx
 * @returns {any}
 */
function titlePolicy(ctx) {
  return resolveRoP2PatchPolicy(ctx?.policy);
}

/**
 * @param {any} result
 * @returns {boolean}
 */
function isSeamFailureResult(result) {
  return result === false || (Boolean(result) && typeof result === 'object' && result.ok === false);
}

/**
 * @param {any} result
 * @param {any} [error]
 * @returns {string}
 */
function formatSeamFailureDetail(result, error) {
  if (error !== undefined) return ` — ${String((/** @type {any} */ (error))?.message ?? error)}`;
  if (result && typeof result === 'object' && (result.message || result.reason)) {
    return ` (${result.message ?? result.reason})`;
  }
  return '';
}

/**
 * @param {RoP2TitleState} state
 * @param {any} text
 * @returns {void}
 */
function showTitleNotice(state, text) { state.titleNotice = text; }

/**
 * @param {RoP2TitleState} state
 * @returns {void}
 */
function clearTitleNotice(state) { state.titleNotice = null; }

/**
 * @param {any} options
 * @returns {any}
 */
function runNamedTitleSeam({ session, method, target, state, publish, policy, site, args = [] }) {
  if (typeof session?.[method] !== 'function') return { present: false, ok: true };
  try {
    const result = session[method](...args);
    if (isSeamFailureResult(result) && applyRoP2Patch(policy, 'ROP2-B19', site, { target, reason: result?.reason ?? 'failed' })) {
      state.seamBlocked = true;
      showTitleNotice(state, TITLE_NOTICE_SAVE_FAILED);
      publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(result)}`);
      return { present: true, ok: false };
    }
    return { present: true, ok: true };
  } catch (error) {
    state.seamBlocked = true;
    publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(null, error)}`);
    return { present: true, ok: false };
  }
}

/**
 * @param {RoP2TitleCtx} ctx
 * @param {RoP2TitleState} state
 * @param {RoP2TitlePublish} publish
 * @param {RoP2TitleSeamConfirm} seamConfirm
 * @returns {boolean}
 */
function runTitleDeleteSeam(ctx, state, publish, seamConfirm) {
  const session = ctx.session;
  const policy = titlePolicy(ctx);
  if (typeof session?.titleActivate === 'function') {
    if (!seamConfirm('confirm:newGame:delete', 0)) return false;
    const extra = runNamedTitleSeam({
      session, method: 'titleDeleteSave', target: 'confirm:newGame:delete',
      state, publish, policy, site: 'NewGame_selectNewGame:delete-save-failure',
    });
    if (!extra.ok) return false;
    state.seamBlocked = false;
    clearTitleNotice(state);
    publish('rop2TitleError', '');
    return true;
  }
  const fallback = runNamedTitleSeam({
    session, method: 'titleDeleteSave', target: 'confirm:newGame:delete',
    state, publish, policy, site: 'NewGame_selectNewGame:delete-save-failure',
  });
  if (fallback.present) {
    if (fallback.ok) { state.seamBlocked = false; clearTitleNotice(state); publish('rop2TitleError', ''); }
    return fallback.ok;
  }
  return seamConfirm('confirm:newGame:delete', 0);
}

/**
 * @param {RoP2TitleCtx} ctx
 * @param {RoP2TitleState} state
 * @param {RoP2TitlePublish} publish
 * @param {RoP2TitleSeamConfirm} seamConfirm
 * @returns {boolean}
 */
function runResReqAutoSaveSeam(ctx, state, publish, seamConfirm) {
  const session = ctx.session;
  const policy = titlePolicy(ctx);
  const hasRestartMethod = typeof session?.resreqSave === 'function' || typeof session?.titleRestartSave === 'function';
  let ok = true;
  if (typeof session?.titleActivate === 'function' || !hasRestartMethod) {
    ok = seamConfirm('confirm:restart:save', 0);
  }
  if (ok && typeof session?.resreqSave === 'function') {
    ok = runNamedTitleSeam({
      session, method: 'resreqSave', target: 'confirm:restart:save',
      state, publish, policy, site: 'ResReQ_KeyPressed:restart-save-failure',
    }).ok;
  }
  if (ok && typeof session?.titleRestartSave === 'function') {
    ok = runNamedTitleSeam({
      session, method: 'titleRestartSave', target: 'confirm:restart:save',
      state, publish, policy, site: 'ResReQ_KeyPressed:restart-save-failure',
    }).ok;
  }
  if (!ok && applyRoP2Patch(policy, 'ROP2-B19', 'ResReQ_KeyPressed:restart-save-failure', { target: 'confirm:restart:save' })) {
    return false;
  }
  if (ok) { state.seamBlocked = false; clearTitleNotice(state); publish('rop2TitleError', ''); }
  return true;
}

/**
 * @param {any} session
 * @param {number} item
 * @returns {any}
 */
function executeCashPurchaseSeam(session, item) {
  try {
    const res = titleCallSeam(session, 'titlePurchaseItem', item);
    return { refused: isSeamFailureResult(res), res };
  } catch (error) {
    return { refused: true, error };
  }
}

/**
 * @param {any} opts
 * @returns {boolean}
 */
function applyCashPurchaseRefusal(opts) {
  const { state, cashOwned, cashSelectUnowned: selectUnowned, publish, raise, policy, item, res, error } = opts;
  const reason = res?.reason ?? (error ? String((/** @type {any} */ (error))?.message ?? error) : 'save-failed');
  if (!applyRoP2Patch(policy, 'ROP2-B19', 'NetMenu_buySuc:bag-full-refusal', { item, reason })) {
    return false;
  }
  const owned = cashOwned();
  state.seamBlocked = true;
  const notice = reason === 'bag-full'
    ? TITLE_NOTICE_BAG_FULL
    : (reason === 'storage-read-failed' ? TITLE_NOTICE_READ_FAILED : TITLE_NOTICE_SAVE_FAILED);
  showTitleNotice(state, notice);
  const msg = reason === 'bag-full'
    ? 'rop2 host title: cash purchase REFUSED "bag-full" — 가방이 가득 찼습니다.'
    : `rop2 host title: cash purchase REFUSED "${reason}"`;
  publish('rop2TitleError', msg);
  state.cash.pendingSuccess = null;
  state.cash.screen = 'shop';
  state.cash.shopSel = (item === 0 || item === 1) && !owned[item] ? item : selectUnowned(owned);
  state.cash.owned = owned;
  state.cash.cashBuy = 1;
  delete state.cash.successItem;
  raise(reason === 'bag-full' ? 'cash-bag-full' : 'cash-refused');
  return true;
}

/**
 * @param {RoP2HfPen} hfPen
 * @param {any} policy
 * @returns {string}
 */
function resolveTitleResReqInitPen(hfPen, policy) {
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_OnMsgOpen:init-font-pen', { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return hfPen.color;
}

/**
 * @param {RoP2TitleState} state
 * @param {RoP2HfPen} hfPen
 * @param {any} policy
 * @returns {string}
 */
function resolveTitleResReqDonePen(state, hfPen, policy) {
  const prev = state.resreq.penColor ?? hfPen.color;
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_Render:init-font-pen', { prevPen: prev })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return prev;
}

/**
 * @param {RoP2HfPen} hfPen
 * @param {any} policy
 * @param {string} site
 * @returns {void}
 */
function resetTitleBoundaryPen(hfPen, policy, site) {
  if (hfPen.color === '#ffffff') return;
  if (applyRoP2Patch(policy, 'ROP2-B21', site, { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
  }
}

/**
 * @param {RoP2TitleCtx} ctx
 * @returns {any}
 */
function resolveTitleAdapterLcd(ctx) {
  const cw = (ctx.canvas && ctx.canvas.width) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.width);
  const ch = (ctx.canvas && ctx.canvas.height) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.height);
  if (!Number.isInteger(cw) || !Number.isInteger(ch) || cw <= 0 || ch <= 0) return null;
  if (cw === ROP2_TITLE_LCD.W && ch === ROP2_TITLE_LCD.H) return null;
  return { lcdW: cw, lcdH: ch };
}

/**
 * @param {RoP2TitleState} state
 * @returns {void}
 */
function resetConfirmState(state) {
  state.confirmKind = null;
  state.confirmSel = null;
  state.deleteNotice = false;
}

/**
 * @param {RoP2TitleState} state
 * @param {RoP2TitleCtx} ctx
 * @param {RoP2TitlePublish} publish
 * @returns {void}
 */
function transitionBackToStartPhase(state, ctx, publish) {
  state.phase = 'start';
  titleCallSeam(ctx.session, 'titleOnPhase', 'start');
  publish('rop2TitlePhase', 'start');
}


/**
 * @param {RoP2SubTitlePhase} subPhase
 * @param {any} hfPen
 * @returns {any}
 */
function createInitialTitleState(subPhase, hfPen) {
  return {
    mounted: false,
    phase: 'title',
    splashFrame: 0, // drawn boot-splash frames (GameInfo 1..71, EAFrame 72..113)
    titleBase: 0, // MainFrame counter origin of the title (EAFrame_Finalize zeroes it)
    title: changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.intro), // {mot, frm, cell}
    cursor: 0, // main-menu selected row
    rows: ROP2_MAIN_MENU_ROWS.map(() => ({ mot: ROP2_MAIN_MENU_MOTION.unselectedStatic, cell: 0, pulseAt: null })),
    drawRows: null, // snapshot of rows for current render frame (MenuFrame_Render draws before advance)
    drawTitle: null, // snapshot of title for current render frame (Title_Render draws before advance)
    pendingToMenu: false,
    titleBgmLatched: true, // MainFrame+0x58 on Title: cleared by Title_ShowNotify @0x38098, set by Title_Render @0x387ec
    menuBgmLatched: false, // MainFrame+0x58: cleared by MenuFrame_OnMsgOpen @0x63bd0, set by MenuFrame_Render @0x63fbc
    drawStartSel: null,
    subCell: subPhase.cell | 0, // shared _cSprMSubTitle frame byte
    drawSubCell: subPhase.cell | 0, // snapshot of subtitle cell for current render frame (drawn before advance)
    startSel: 0,
    confirmKind: null, // 'newGame' | 'continue' | 'restart'
    confirmSel: null, // popup cursor (entry 0 = 예, 1 = 아니오), toConfirm seeds it
    confirmInfo: null, // the LoadForMainMenu globals NewGame_Render prints (decoded "at" at open)
    help: { section: 0, page: 0 }, // _helpMenu cursor + page (OnMsgOpen(1) -> setMenu(8) + setText(0))
    net: { netState: 0, askConn: 0, connElapsedMs: 0, connAccumMs: 0, connCell: 0, drawConnCell: 0, connStartMs: 0, dueFailure: false, paintConn: null }, // _iNetMenuState + _isAskConn; state 2 is wall-clocked (S18-17/S23-09)
    cash: { screen: 'shop', shopSel: 0, cashBuy: 1 }, // state-30 list -> 31/32 detail -> 33/34 confirms -> state-35 offline retry
    quit: { quitV: 0 }, // _isQuitGame cursor byte (QuitApp_OnMsgOpen seeds 0 = 아니오)
    // The ONE global HF pen (HF_SetColor @0x52c50 stores it; HF_Initialize
    // @0x53074..0x53078 seeds 0xffffff). The host SHARES this object with
    // every pack-2 owner that renders text (the in-game menu painter included),
    // so a quit-to-title handoff carries the pen the last rendered frame
    // actually left; a title-only cache would go stale across gameplay.
    hfPen,
    resreq: { resState: 0, isRestart: 0, frame: 0, penColor: '#ffffff' }, // _iResReQState + _isRestart (ResReQ_OnMsgOpen @0x7303c/@0x73040 seed 0/0)
    deleteNotice: false,
    seamBlocked: false, // latched until a seam call succeeds (holds the error visible)
    titleNotice: null, // ROP2-B19 on-canvas storage-failure line (painted per frame until retry/navigation)
    lastEvent: null,
    // S21-14/S21-16 draw-before-advance presentation snapshot: Title_Render
    // @0x386cc draws the current cell and only then stores the returned cell
    // and applies the even-counter increment @0x38718-0x3873c; MenuFrame_Render
    // @0x63eec/0x63ef0 does the same per row. The paint reads this snapshot
    // (drawValid) instead of the state tick() just advanced.
    paintPhase: null,
    paintTitle: null,
    paintRows: null,
    drawValid: false,
    // True once the frame HEAD staged the pre-input plan (MenuFrame_Render
    // @0x63e24 dispatches at its head and still draws its six rows that
    // frame); tick() must not re-stage the post-input state over it.
    stagedInput: false,
    // Selection snapshot captured with a stagedPlan (see selStateSnapshot):
    // the plan outlives the dispatch that staged it, so its mirror must.
    stagedSelSnapshot: null,
  };
}

/**
 * @param {RoP2TitleCtx} ctx
 * @returns {RoP2TitleRuntime}
 */
function createTitleRuntime(ctx) {
  const publish = makePublisher(ctx);
  /** @returns {number} */
  const nowMs = () => {
    try { const v = ctx.now?.(); return Number.isFinite(v) ? v : Date.now(); } catch { /* expected: host clock falls back to wall clock */ return Date.now(); }
  };
  /** @param {boolean} on @returns {void} */
  const networkCadence = (on) => { try { ctx.networkCadence?.(on); } catch { /* expected: host cadence is best-effort */ } };
  const frames = makeFrameClock(ctx, { fixed: true });
  // GameMenu_drawSubMenuTitle @0x46e88/0x46eac shares ONE frame byte across
  // every title-chain owner (title submenus, OptMenu overlay, Collection hub).
  const subPhase = ctx.subTitlePhase ?? { cell: 0 };
  // Shared global HF pen: the production host passes one object (ctx.hfPen)
  // to every pack-2 owner; an adapter built without it (unit tests) keeps
  // the native seed locally.
  const hfPen = (ctx.hfPen && typeof ctx.hfPen === 'object') ? ctx.hfPen : { color: '#ffffff' };
  if (typeof hfPen.color !== 'string') hfPen.color = '#ffffff';
  const state = createInitialTitleState(subPhase, hfPen);
  return { ctx, publish, nowMs, networkCadence, frames, subPhase, hfPen, pendingPoint: null, pendingTouch: null, state };
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function clearStagedFrameState(t) {
  t.state.stagedPlan = null;
  t.state.stagedSelSnapshot = null;
  t.state.stagedPhase = null;
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function clearStagedInputFlags(t) {
  t.state.stagedInput = false;
  if (t.ctx && typeof t.ctx === 'object') t.ctx.collectionActivationPending = false;
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function clearPendingTouchPoint(t) {
  t.pendingPoint = null;
  t.pendingTouch = null;
  if (t.ctx.keyLatch) rop2InitTouchPoint(t.ctx.keyLatch);
  try { t.ctx.onClearTouchPoint?.(); } catch { /* expected: host touch-point clear is best-effort */ }
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {number}
 */
function currentGlobalFrame(t) {
  if (typeof t.ctx.globalFrame === 'function') return t.ctx.globalFrame() | 0;
  if (typeof t.ctx.globalFrame === 'number') return t.ctx.globalFrame | 0;
  if (typeof t.ctx.session?.gameFrameCount === 'function') return t.ctx.session.gameFrameCount() | 0;
  if (typeof t.ctx.session?.gameFrameCount === 'number') return t.ctx.session.gameFrameCount | 0;
  if (typeof t.ctx.session?.gameoverFrameCount === 'function') return t.ctx.session.gameoverFrameCount() | 0;
  return t.frames.frames;
}

/* A key/tap belongs to this frame's Process half: its state change is
 *  already in the live state and must be presented by the next paint, not
 *  hidden behind the previous tick's snapshot. */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function invalidateDraw(t) {
  t.state.drawValid = false;
}

/* Live display words for the title/menu/drawBack painters, read per paint
 *  like the native (DM_Initialize @0x37de8 writes W/H/CX/CY from the live
 *  surface once; Title_Render @0x3863c, MenuFrame_Render @0x63e24 and
 *  MenuFrame_drawBack @0x639f8 re-read the words every frame and re-anchor
 *  - pure re-anchor, the art never scales). The canvas backing store IS
 *  this port's live display word (boot.paintTitle reads it the same way).
 *  Returns null at the 240x400 reference instance (and with no canvas, as
 *  in the headless plan mirror) so the describes take their canonical
 *  reference path there - numerically identical either way. */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function liveLcd(t) {
  return resolveTitleAdapterLcd(t.ctx);
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function liveLcdOpt(t) {
  return resolveTitleAdapterLcd(t.ctx) || EMPTY_LCD_OPT;
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function liveLcdPolicyOpt(t) {
  const lcd = resolveTitleAdapterLcd(t.ctx);
  const policy = titlePolicy(t.ctx);
  return lcd ? { ...lcd, policy } : { policy };
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} event
 * @returns {void}
 */
function raiseTitleEvent(t, event) {
  t.state.lastEvent = event;
  t.publish('rop2TitleEvent', event ?? '');
}

/* Row presentation model (MenuFrame_Process 0x61198 / MenuFrame_Render
 *  0x63e24): select-in runs to completion on the cursor row; while idle the
 *  cursor row pulses every pulsePeriodFrames (sentinel logic internal).
 *  Non-cursor rows are static.
 *  Split into the native Process and Render halves:
 *   - stepMenuFrameProcess runs BEFORE MenuFrame_Render's head touch check
 *     (@0x68c80 MainFrame_Process -> @0x61198 MenuFrame_Process before
 *     @0x68c84 MainFrame_Render -> @0x63e44/@0x63fa4 MenuFrame_checkTouchPoint),
 *     advancing the 30-frame countdown -> pulse motion 2 cell 0.
 *   - stepMenuFrameRender runs AFTER the head touch check (@0x63fa8 -> @0x63e50),
 *     snapshotting the drawn cells for this callback's paint and then
 *     incrementing the active row (@0x63eec/@0x63ef0; overrun wrap to
 *     selectedStatic + zero countdown @0x63f80-0x63f9c). */
/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {void}
 */
function stepMenuFrameProcess(t, frameIndex) {
  const M = ROP2_MAIN_MENU_MOTION;
  for (let i = 0; i < t.state.rows.length; i += 1) {
    const r = t.state.rows[i];
    if (i !== t.state.cursor) {
      if (r.mot !== M.unselectedStatic || r.cell > 0) { r.mot = M.unselectedStatic; r.cell = 0; r.pulseAt = null; }
      continue;
    }
    // MenuFrame_Process @0x611b4-0x611e4: countdown 30 -> motion 2 (cell
    // zeroed by MenuFrame_setMainSprMotion @0x61110) before the render.
    if (r.mot === M.selectedStatic && r.pulseAt !== null && frameIndex - r.pulseAt >= M.pulsePeriodFrames) {
      r.mot = M.pulse; r.cell = 0; r.pulseAt = null;
    }
  }
  t.state.drawRows = t.state.rows.map((/** @type {any} */ r) => ({ ...r }));
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {void}
 */
function stepMenuFrameRender(t, frameIndex) {
  const M = ROP2_MAIN_MENU_MOTION;
  t.state.paintRows = t.state.rows.map((/** @type {any} */ r) => ({ mot: r.mot, cell: r.cell }));
  t.state.paintPhase = 'menu';
  t.state.drawValid = true;
  // MenuFrame_Render @0x63eec draws this cell, then @0x63ef0 stores +1 and
  // @0x63f80-0x63f9c switches to static + zeroes the countdown on overrun.
  const cur = t.state.rows[t.state.cursor];
  if (cur.mot === M.selectIn) {
    cur.cell += 1;
    if (cur.cell >= M.selectInCells) { cur.mot = M.selectedStatic; cur.cell = 0; cur.pulseAt = frameIndex; }
  } else if (cur.mot === M.pulse) {
    cur.cell += 1;
    if (cur.cell >= M.pulseCells) { cur.mot = M.selectedStatic; cur.cell = 0; cur.pulseAt = frameIndex; }
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} row
 * @returns {void}
 */
function selectTitleMenuRow(t, row) {
  if (row === t.state.cursor) return;
  // changeMenuMot: ALL six rows to base 3 synchronously, then the new row
  // to base 0 + counter -1 (sentinel = pulseAt null) — the old row never
  // paints one more animated frame.
  t.state.cursor = row;
  t.state.rows = ROP2_MAIN_MENU_ROWS.map((unused, i) => ({
    mot: i === row ? ROP2_MAIN_MENU_MOTION.selectIn : ROP2_MAIN_MENU_MOTION.unselectedStatic,
    cell: 0, pulseAt: null,
  }));
  t.state.drawRows = t.state.rows.map((/** @type {any} */ r) => ({ ...r }));
}

/* The MenuFrame_OnMsgOpen motion walk (@0x63be0, shared by the arg-0 and
 *  arg-1 entries): cursor row -> base 1 (selectedStatic, NOT the select-in),
 *  every other row -> base 3, _iCurSelFrm = 0 (fresh counter = pulseAt now,
 *  first pulse 30 t.frames later). */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function resetMenuRowMotions(t) {
  t.state.rows = ROP2_MAIN_MENU_ROWS.map((unused, i) => ({
    mot: i === t.state.cursor ? ROP2_MAIN_MENU_MOTION.selectedStatic : ROP2_MAIN_MENU_MOTION.unselectedStatic,
    cell: 0, pulseAt: i === t.state.cursor ? t.frames.frames : null,
  }));
  t.state.drawRows = t.state.rows.map((/** @type {any} */ r) => ({ ...r }));
}

/* Pull the shared M_SUB frame into the adapter snapshot. */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function syncSubCell(t) {
  t.state.subCell = t.subPhase.cell | 0;
  t.state.drawSubCell = t.state.subCell;
}

/* Advance the ONE shared M_SUB frame byte (drawSubMenuTitle @0x46eac). */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function stepSubCell(t) {
  t.state.drawSubCell = t.state.subCell;
  t.state.subCell = (t.state.subCell + 1) % ROP2_SUBTITLE.cells;
  t.subPhase.cell = t.state.subCell;
}

/* Item ownership for the t.state-30 shop: items 130/131 in the saved bag
 *  (Item_haveItem @0x57178 read by NetMenu_OnStateMsgOpen @0x6c9ac/0x6c9c4). */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {boolean[]}
 */
function readCashOwned(t) {
  // Host seams: the live saved bag first, then the older ownership probe
  // some harnesses still pass.
  const item = titleCallSeam(t.ctx.session, 'saveItemState');
  if (item && Array.isArray(item.itemSlots)) {
    return [
      item.itemSlots.some((/** @type {any} */ v) => Number.isInteger(v) && (v & 0xff) === 130),
      item.itemSlots.some((/** @type {any} */ v) => Number.isInteger(v) && (v & 0xff) === 131),
    ];
  }
  const probe = titleCallSeam(t.ctx.session, 'titleCashOwned') ?? null;
  return [probe?.keywordKey === true, probe?.profileKey === true];
}

/* NetMenu_OnStateMsgOpen(1,30) load-refusal surface (P2-10): the saves
 *  adapter already published rop2SaveError and (patched) kept the live bag
 *  intact; latch the title error beside the preserved bag instead of
 *  silently proceeding on a wiped bag. The storage-read classification is
 *  what BLOCKS shop entry in the callers (the shop does not open on
 *  unreadable data); other failures keep the preexisting open behaviour. */
/**
 * @param {RoP2TitleRuntime} t
 * @param {any} result
 * @returns {void}
 */
function surfaceCashLoadFailure(t, result) {
  if (!isSeamFailureResult(result)) { clearTitleNotice(t.state); return; }
  t.state.seamBlocked = true;
  if (isCashLoadStorageRefusal(result)) showTitleNotice(t.state, TITLE_NOTICE_READ_FAILED);
  t.publish('rop2TitleError', `rop2 host title: seam REFUSED "titleLoadItemData"${formatSeamFailureDetail(result)}`);
}

/* P2-10: only the saves adapter's tagged storage-read refusal blocks shop
 *  entry — a missing seam (null), a generic false, or a strict-original
 *  result never classifies as a storage failure here. */
/**
 * @param {any} result
 * @returns {boolean}
 */
function isCashLoadStorageRefusal(result) {
  return Boolean(result) && typeof result === 'object' && result.ok === false && result.reason === 'storage-read-failed';
}

/* NetMenu_OnStateMsgOpen(1,30) @0x6c934: reload the stored item data and
 *  select the first UNOWNED row (0, or 1 when only row 0 is owned); with
 *  both owned store -1 (0x6c9ec `mvnne`). */
/**
 * @param {boolean[]} owned
 * @returns {number}
 */
function cashSelectUnowned(owned) {
  if (owned[0] && owned[1]) return -1;
  return owned[0] ? 1 : 0;
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleMenu(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleStart(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.phase = 'start';
  t.state.startSel = titleCallSeam(t.ctx.session, 'titleHasSave') ? ROP2_START_MENU.defaultCursorWithSave : 0;
  t.state.drawStartSel = t.state.startSel;
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'start');
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} kind
 * @returns {void}
 */
function toTitleConfirm(t, kind) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleHelp(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  // HelpMenu_OnMsgOpen(1) @0x46148: subtitle 2, setMenu(8) + setText(0).
  t.state.phase = 'help';
  t.state.help = { section: 0, page: 0 };
  t.state.drawSubCell = t.state.subCell;
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'help');
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleNet(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleCash(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function toTitleQuit(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function backToTitleMenu(t) {
  syncSubCell(t);
  clearPendingTouchPoint(t);
  t.state.menuBgmLatched = false;
  t.state.phase = 'menu';
  t.state.drawSubCell = t.state.subCell;
  resetMenuRowMotions(t);
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'menu');
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} row
 * @returns {string}
 */
function activateMainMenuRow(t, row) {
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
 * @param {RoP2TitleRuntime} t
 * @param {number} row
 * @returns {string}
 */
function activateStartMenuRow(t, row) {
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

/* The ONLY way a confirm answer reaches the host — an unservable seam is
 *  published on rop2TitleError ('seam REFUSED'), never swallowed silently. */
/**
 * @param {RoP2TitleRuntime} t
 * @param {string} target
 * @param {number} row
 * @returns {boolean}
 */
function runTitleConfirmSeam(t, target, row) {
  const session = t.ctx.session;
  if (typeof session?.titleActivate !== 'function') {
    t.state.seamBlocked = true;
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — session.titleActivate is missing`);
    return false;
  }
  let result;
  try {
    result = session.titleActivate(target, row);
  } catch (error) {
    t.state.seamBlocked = true;
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — ${String((/** @type {any} */ (error))?.message ?? error)}`);
    return false;
  }
  if (isSeamFailureResult(result) && applyRoP2Patch(titlePolicy(t.ctx), 'ROP2-B19', 'NewGame:seam-write-failure', { target, reason: result?.reason ?? 'failed' })) {
    t.state.seamBlocked = true;
    showTitleNotice(t.state, TITLE_NOTICE_SAVE_FAILED);
    t.publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(result)}`);
    return false;
  }
  t.state.seamBlocked = false;
  clearTitleNotice(t.state);
  t.publish('rop2TitleError', '');
  return true;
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function cancelNetConnect(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function resolveNetConsent(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function attemptCashPurchase(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function resolveCashAction(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function completeCashSuccess(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function flushTitleHostFrameTail(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function resolveQuitAction(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function getHelpMaxPage(t) {
  const content = t.ctx.content?.() ?? null;
  return rop2HelpPageLines(content, t.state.help.section, 0).maxPage;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {boolean} yes
 * @returns {string}
 */
function resolveConfirmPopup(t, yes) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function resolveResReqAction(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function consumeTitlePendingTouch(t) {
  if (!t.pendingTouch) return null;
  const { x: lx, y: ly } = t.pendingTouch;
  t.pendingTouch = null;
  if (t.state.phase !== 'help') return null;
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const pg = titleHelpPageAt(lx, ly, liveLcdPolicyOpt(t));
  if (pg !== -1) {
    const max = getHelpMaxPage(t);
    const cur = t.state.help.page;
    t.state.help.page = pg === 'up' ? (cur <= 0 ? max : cur - 1) : (cur >= max ? 0 : cur + 1);
    raiseTitleEvent(t, `help-page:${t.state.help.page}`);
    return 'help-page';
  }
  if (secondarySubtitleAt(lx, ly)) { dismissTitleOverlay(t); return 'dismiss'; }
  const tab = helpTabAt(lx, ly);
  const verdict = helpTabOutcome(tab, t.state.help.section);
  if (verdict.action === 'switch') {
    t.state.help.section = verdict.tab;
    t.state.help.page = 0;
    raiseTitleEvent(t, `help-section:${verdict.tab}`);
    return 'help-section';
  }
  return 'none';
}

/**
 * @param {any} cash
 * @returns {number}
 */
function cashScreenStateCode(cash) {
  switch (cash.screen) {
    case 'shop': return 30;
    case 'detail': return 31 + cash.shopSel;
    case 'confirmA': return 33;
    case 'confirmB': return 34;
    case 'pending': return 2;
    case 'success': return 37 + (cash.successItem | 0);
    default: return 35;
  }
}


/* Headless-readable cursor mirror, published on every paint next to the
 *  audit (`rop2TitleSel`): the phase plus the cursor the native -5 would
 *  resolve right now. An optional snapshot (see selStateSnapshot) mirrors
 *  the exact frame a staged plan painted instead of the live state, which
 *  the frame-head / Render-tail input dispatch may already have moved on;
 *  fields the snapshot omits fall back to the live state. */
const SEL_MIRROR_FORMATTERS = Object.freeze({
  menu: (/** @type {any} */ field) => `menu:${field('cursor')}`,
  start: (/** @type {any} */ field) => `start:${field('startSel')}`,
  confirm: (/** @type {any} */ field) => `confirm:${field('confirmSel') ?? (/** @type {any} */ (ROP2_CONFIRM_POPUP.defaultCursor))[field('confirmKind')] ?? 0}`,
  help: (/** @type {any} */ field) => {
    const help = field('help') ?? {};
    return `help:${help.section},${help.page}`;
  },
  net: (/** @type {any} */ field) => {
    const net = field('net') ?? {};
    return `net:${net.netState},${net.askConn}`;
  },
  cash: (/** @type {any} */ field) => {
    const cash = field('cash') ?? {};
    const st = cashScreenStateCode(cash);
    return `cash:${st},${cash.screen === 'shop' ? cash.shopSel : cash.cashBuy}`;
  },
  quit: (/** @type {any} */ field) => `quit:${field('quit')?.quitV}`,
  resreq: (/** @type {any} */ field) => {
    const resreq = field('resreq') ?? {};
    return `resreq:${resreq.resState},${resreq.isRestart}`;
  },
});

/**
 * @param {RoP2TitleState} state
 * @param {any} [snapshot]
 * @returns {string}
 */
function selMirror(state, snapshot = null) {
  const field = (/** @type {any} */ name) => (snapshot && name in snapshot ? snapshot[name] : state[name]);
  const phase = field('phase');
  const formatter = (/** @type {any} */ (SEL_MIRROR_FORMATTERS))[phase];
  return formatter ? formatter(field) : `${phase}:-`;
}

/* Materialized copy of every field selMirror reads, optionally with
 *  fields overridden (a staged phase/cursor, the drawn paintPhase). The
 *  nested owner objects are copied so a later in-place dispatch cannot
 *  drift a snapshot taken for the frame that is about to paint. */
/**
 * @param {RoP2TitleState} state
 * @param {any} [override]
 * @returns {any}
 */
function selStateSnapshot(state, override = null) {
  const pick = (/** @type {any} */ name) => (override && name in override ? override[name] : state[name]);
  return {
    phase: pick('phase'),
    cursor: pick('cursor'),
    startSel: pick('startSel'),
    confirmSel: pick('confirmSel'),
    confirmKind: pick('confirmKind'),
    help: { ...pick('help') },
    net: { ...pick('net') },
    cash: { ...pick('cash') },
    quit: { ...pick('quit') },
    resreq: { ...pick('resreq') },
  };
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function dismissTitleOverlayInner(t) {
  if (!t.state.mounted) return false;
  // The delete notice eats CLR: NewGame_KeyPressed @0x754a8 acts on -5/'5'
  // only while _isFileDelete stands.
  if (t.state.phase === 'confirm' && t.state.deleteNotice) return false;
  if (t.state.phase === 'confirm') {
    clearPendingTouchPoint(t);
    resetConfirmState(t.state);
    transitionBackToStartPhase(t.state, t.ctx, t.publish);
    raiseTitleEvent(t, 'dismiss-confirm');
    return true;
  }
  if (t.state.phase === 'resreq') {
    // State 0 CLR -> StartMenu_OnMsgOpen(0) (@0x753a0); t.state 1 ignores it.
    if (t.state.resreq.resState !== 0) return false;
    clearPendingTouchPoint(t);
    transitionBackToStartPhase(t.state, t.ctx, t.publish);
    raiseTitleEvent(t, 'dismiss-resreq');
    return true;
  }
  if (t.state.phase === 'start') {
    // StartMenu_KeyPressed CLR -> MenuFrame_OnMsgOpen(0): cursor kept AND
    // the motion walk re-runs (same as every other sub-surface close).
    backToTitleMenu(t);
    raiseTitleEvent(t, 'dismiss-start');
    return true;
  }
  if (t.state.phase === 'net' && t.state.net.netState === 2) return false; // t.state 2 swallows CLR (key arm @0x6cd78 ignores every code)
  if (t.state.phase === 'cash' && (t.state.cash.screen === 'pending' || t.state.cash.screen === 'success' || t.state.cash.pendingSuccess?.touchOrigin)) return false; // states 2/37/38 ignore CLR
  if (t.state.phase === 'cash' && t.state.cash.screen !== 'shop') {
    // States 31-35 CLR -> ChangeNetState(30) (@0x6d14c), staying in the NetMenu.
    t.state.cash.screen = 'shop';
    raiseTitleEvent(t, 'dismiss-cash-confirm');
    return true;
  }
  if (t.state.phase === 'help' || t.state.phase === 'net' || t.state.phase === 'cash' || t.state.phase === 'quit') {
    // Native CLR on every title sub-surface -> MenuFrame_OnMsgOpen(0):
    // help (_bInGame==0 arm @0x464e4), net states 0/1 (ChangeMainMenuFrame
    // @0x6c694), quit (@0x63d08). Cash t.state 30 CLR closes to the menu;
    // states 31-35 were handled just above and return to t.state 30.
    if (t.state.phase === 'net') {
      t.frames.tickMs = ROP2_HOST_TICK_MS;
      t.networkCadence(false);
    }
    const from = t.state.phase;
    backToTitleMenu(t);
    raiseTitleEvent(t, `dismiss-${from}`);
    return true;
  }
  if (t.state.phase === 'menu') { return false; } // MenuFrame_KeyPressed @0x63980 swallows CLR (only -1/-2/-5/'2'/'5'/'8' act)
  if (t.state.phase === 'title') { return false; } // title keys (CLR included) advance via handleKey — nothing to dismiss
  return false;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} px
 * @param {number} py
 * @returns {string}
 */
function handleTitlePointerNet(t, px, py) {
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
function handleTitlePointerSplash() {
  return 'swallow';
}


/**
 * @param {RoP2TitleRuntime} t
 * @returns {string}
 */
function handleTitlePointerIntro(t) {
  // S07-V02: LoadFrame_setLoadWhat(5) @0x5b598 -> LoadFrame_SetElementFunc
  // @0x5b53c installs MainFrame_NullPoint until LoadFrame_Process @0x5b6f8.
  if (t.state.pendingToMenu) return 'swallow';
  const r = roP2TitleTap(t.state.title);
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerMenu(t, lx, ly) {
  const row = titleRowAt(lx, ly, liveLcdOpt(t));
  const verdict = roP2TapOutcome(row, t.state.cursor);
  if (verdict === 'move') { selectTitleMenuRow(t, row); raiseTitleEvent(t, `move:${row}`); return 'move'; }
  if (verdict === 'activate') return activateMainMenuRow(t, row);
  return 'none';
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerStart(t, lx, ly) {
  // StartMenu_checkTouchPoint @0x73e54: MenuFrame_selectClear @0x73e5c
  // FIRST — a hit posts -16 through MainFrame_KeyPressed (@0x61cb8) and
  // StartMenu_KeyPressed @0x7510c answers MenuFrame_OnMsgOpen(0).
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  const row = startMenuRowAt(lx, ly, t.state.startSel, liveLcdPolicyOpt(t));
  const verdict = roP2TapOutcome(row, t.state.startSel);
  if (verdict === 'move') { t.state.startSel = row; raiseTitleEvent(t, `start-move:${row}`); return 'move'; }
  if (verdict === 'activate') return activateStartMenuRow(t, row);
  return 'none';
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerResReq(t, lx, ly) {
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerConfirm(t, lx, ly) {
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerHelp(t, lx, ly) {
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerCashShop(t, lx, ly) {
    // State 30 @0x6a778: the two 142x22 rows use the same two-tap rule
    // as the title lists. Owned rows cannot move the cursor
    // (NetMenu_KeyPressed @0x6ce90 guard mirrored on the touch arm).
    const live = liveLcd(t);
    const lcd = live
      ? { W: live.lcdW, H: live.lcdH, CX: live.lcdW >> 1, CY: live.lcdH >> 1 }
      : ROP2_TITLE_LCD;
    const row = cashShopRowAt(lx, ly, /** @type {any} */ (lcd));
    if (row >= 0 && t.state.cash.owned[row]) return 'none';
    const verdict = roP2TapOutcome(row, t.state.cash.shopSel);
    if (verdict === 'move') {
      t.state.cash.shopSel = row;
      raiseTitleEvent(t, `cash-shop-move:${row}`);
      return 'move';
    }
    if (verdict === 'activate') return attemptCashPurchase(t);
    return 'none';
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerCashZone(t, lx, ly) {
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerCash(t, lx, ly) {
  if (t.state.cash.screen === 'pending' || t.state.cash.pendingSuccess?.touchOrigin) {
    // NetMenu t.state 2 @0x6a868 runs selectClear only, and its -16 dies in
    // the t.state-2 key arm @0x6cd78.
    return 'none';
  }
  if (t.state.cash.screen === 'success') {
    // NetMenu_checkTouchPoint @0x6a368 entries 37/38 (@0x6a424/@0x6a428)
    // branch directly to @0x6a654 (bypassing selectClear): every latched
    // point posts MainFrame_KeyPressed(-5), reopening the shop (@0x6d004).
    return handleTitleKeyInner(t, 'OK');
  }
  // State 30 @0x6a778 / states 31-35 @0x6a574: selectClear first — its
  // -16 is the CLR key (t.state 35 -> 30, t.state 30 -> the menu).
  if (secondaryCancelZoneAt(lx, ly) !== -1) { dismissTitleOverlay(t); return 'dismiss'; }
  if (t.state.cash.screen === 'shop') return handleTitlePointerCashShop(t, lx, ly);
  return handleTitlePointerCashZone(t, lx, ly);
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleTitlePointerQuit(t, lx, ly) {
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

const ROP2_TITLE_POINTER_HANDLERS = Object.freeze({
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @param {boolean} [deferred]
 * @returns {any}
 */
function handleTitlePointerInner(t, lx, ly, deferred = false) {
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

/* ROP2-B19 notice lifetime: the line survives inert input, but any input
 *  that visibly navigates/retries (draw token moves) dismisses it — the
 *  tap/key itself is never swallowed, so it cannot activate the row under
 *  a dismiss tap beyond the native two-tap rule. A refusal raised BY that
 *  input replaced the notice value, which this leaves in place. */
/**
 * @param {RoP2TitleRuntime} t
 * @param {any} beforeNotice
 * @param {string} beforeToken
 * @returns {void}
 */
function settleTitleNoticeAfterInput(t, beforeNotice, beforeToken) {
  if (!beforeNotice || t.state.titleNotice !== beforeNotice) return;
  if (computeInputDrawToken(t.state) !== beforeToken) clearTitleNotice(t.state);
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @param {boolean} [deferred]
 * @returns {any}
 */
function handleTitlePointer(t, lx, ly, deferred = false) {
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

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyNet(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyMenu(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyStart(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyResReq(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyConfirm(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyHelp(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyCashSuccess(t, key) {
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

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyCashShop(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyCash(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {string}
 */
function handleTitleKeyQuit(t, key) {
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

const NATIVE_HELP_KEY_MAP = Object.freeze({ left: -3, right: -4, up: -1, down: -2 });

const ROP2_TITLE_KEY_HANDLERS = Object.freeze({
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {any}
 */
function handleTitleKeyInner(t, key) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} key
 * @returns {any}
 */
function handleTitleKey(t, key) {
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

/**
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function dismissTitleOverlay(t) {
  const before = computeInputDrawToken(t.state);
  const beforeNotice = t.state.titleNotice;
  const verdict = dismissTitleOverlayInner(t);
  settleTitleNoticeAfterInput(t, beforeNotice, before);
  if (computeInputDrawToken(t.state) !== before) {
    clearStagedFrameState(t);
    invalidateDraw(t);
    if (t.state.mounted) t.publish('rop2TitleSel', selMirror(t.state));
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
 * @param {RoP2TitleRuntime} t
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
function consumeTitleRenderTailTouch(t, lx, ly) {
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

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @param {string} shownPhase
 * @returns {any}
 */
function planTitleBootSplash(t, content, shownPhase) {
  const logo = t.ctx.assets?.()?.banks?.[ROP2_BOOT_SPLASH.logo.bank]?.[ROP2_BOOT_SPLASH.logo.child];
  return describeRoP2BootSplashDraw({
    phase: shownPhase, ...(liveLcd(t) || {}),
    ...(logo && Number.isInteger(logo.height) ? { logoH: logo.height } : {}),
  });
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function planTitleScreen(t) {
  const title = t.state.drawValid && t.state.paintPhase === 'title' && t.state.paintTitle ? t.state.paintTitle : t.state.title;
  return describeRoP2TitleDraw(title, liveLcdPolicyOpt(t));
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function planTitleMainMenu(t) {
  const rows = t.state.drawValid && t.state.paintPhase === 'menu' && t.state.paintRows ? t.state.paintRows : t.state.rows;
  return describeRoP2MainMenuDraw({
    backdropCell: 0, // drawBack 0x63a7c stores WITHOUT the +1 the title loop does
    rowMots: rows.map((/** @type {any} */ r, /** @type {any} */ i) => ROP2_MAIN_MENU_MOTION.actionFor(i, r.mot)),
    rowCells: rows.map((/** @type {any} */ r) => r.cell),
  }, liveLcd(t) || {});
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleStartMenu(t, content) {
  const texts = ROP2_START_MENU.labelIds.map((id) => titleBankText(content, 't/T_MAINM', id) ?? ROP2_START_MENU.targets[id]);
  // StartMenu_Render @0x73fa8 compares each row against the CURRENT
  // _iStartSel (input writes it), so a phantom cursor 4/5 leaves no row
  // highlighted on the very next frame.
  return describeRoP2StartMenuDraw({ sel: t.state.startSel, texts, subTitle: 0, subCell: t.state.drawSubCell ?? t.state.subCell, ...liveLcdOpt(t) });
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleConfirm(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleHelp(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleNet(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function planTitleCashPending(t) {
    // NetMenu Render t.state 2 @0x6c2a4: the shared connecting frame with
    // the cancel corner; enters from the final confirmation until the
    // shipped bridge's next-frame result (37/38).
    return describeRoP2NetConnectingDraw({ connCell: t.state.cash.pendingCell | 0, ...liveLcdOpt(t) });
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCashSuccess(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCashShop(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCashDetail(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCashConfirm(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCashOffline(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleCash(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleResReq(t, content) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} content
 * @returns {any}
 */
function planTitleQuit(t, content) {
  // QuitApp question T_MAINM[37] (Text_getText(4,0x25) @0x6371c).
  return describeRoP2QuitAppDraw({
    quitV: t.state.quit.quitV,
    bodyText: titleBankText(content, 't/T_MAINM', 37) ?? '',
    labels: [titleBankText(content, 't/T_SYS', 0) ?? '예', titleBankText(content, 't/T_SYS', 1) ?? '아니오'], ...liveLcdOpt(t),
  });
}

const ROP2_TITLE_PHASE_PLANNERS = Object.freeze({
  start: planTitleStartMenu,
  confirm: planTitleConfirm,
  help: planTitleHelp,
  net: planTitleNet,
  cash: planTitleCash,
  resreq: planTitleResReq,
  quit: planTitleQuit,
});

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function buildTitleCurrentPlan(t) {
  const content = t.ctx.content?.() ?? null;
  const shownPhase = t.state.drawValid && t.state.paintPhase ? t.state.paintPhase : t.state.phase;
  if (shownPhase === 'gameinfo' || shownPhase === 'logo') return planTitleBootSplash(t, content, shownPhase);
  if (shownPhase === 'title') return planTitleScreen(t);
  if (shownPhase === 'menu') return planTitleMainMenu(t);
  const planner = (/** @type {any} */ (ROP2_TITLE_PHASE_PLANNERS))[t.state.phase];
  return planner ? planner(t, content) : null;
}

/* Consume a parked NetMenu point after the frame's draw (NetMenu_Render
 *  @0x6bca0 calls checkTouchPoint after all drawing). */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function dispatchTitlePendingPoint(t) {
  if (!t.pendingPoint || t.state.phase !== 'net' && t.state.phase !== 'cash') return null;
  const p = t.pendingPoint;
  t.pendingPoint = null;
  t.pendingTouch = null;
  const verdict = handleTitlePointer(t, p.x, p.y, true);
  if (verdict && verdict !== 'none' && verdict !== 'latched') raiseTitleEvent(t, `tap:${verdict}`);
  return verdict;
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
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function stageTitleInputFramePlan(t) {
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
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function discardTitleStagedFramePlan(t) {
  t.state.stagedInput = false;
}

/* NetMenu_HideNotify @0x6aae8 (installed by NetMenu_SetElementFunc
 *  @0x6c71c): while a request is outstanding (_bNetConnecting != 0) hiding
 *  the app runs Network_Error immediately. Ranking type 3 -> t.state 1;
 *  purchase / SMS type -> 35 / 23. The queued bridge result still lands on
 *  its next host frame (the native callback is not cancelled). */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function hideNotifyNetMenu(t) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} [options]
 * @returns {any}
 */
function resolveTitleFramePlan(t, { includeStagedPlan = true } = {}) {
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

/* Input-visible state the draw snapshot represents. MenuFrame_KeyPressed
 *  @0x63980 returns immediately for an inert code ('#' 0x23) and Title's
 *  point handler only stores a point, so an input that changes no state
 *  must not drop the draw-before-advance snapshot (mid-pulse cell 5 would
 *  otherwise be replaced by the next Process state one slice early). */
/**
 * @param {RoP2TitleState} state
 * @returns {string}
 */
function computeInputDrawToken(state) {
  return JSON.stringify({
    phase: state.phase,
    cursor: state.cursor,
    startSel: state.startSel,
    confirmSel: state.confirmSel,
    confirmKind: state.confirmKind,
    deleteNotice: state.deleteNotice,
    help: state.help,
    net: state.net,
    cash: state.cash,
    quit: state.quit,
    resreq: state.resreq,
    title: state.title,
  });
}

/**
 * @param {any} plan
 * @param {RoP2TitleState} state
 * @returns {any}
 */
function resolveTitleResReqPaintedPen(plan, state) {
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
function lastTitleTextDrawColor(plan) {
  for (let i = (plan.draws?.length ?? 0) - 1; i >= 0; i -= 1) {
    const d = plan.draws[i];
    if (d?.kind === 'text' && typeof d.color === 'string') return d.color;
  }
  return null;
}

/**
 * @param {string} shownPhase
 * @param {any} plan
 * @param {RoP2TitleState} state
 * @returns {any}
 */
function resolveTitlePaintedPen(shownPhase, plan, state) {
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
function shouldSkipTitleCancel(shownPhase, plan) {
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
 * @param {RoP2TitleState} state
 * @returns {any}
 */
function resolveTitleShownPhase(planPhase, state) {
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
function describeTitleNoticeDraw(text, lcd, frameKind = null) {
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
 * @param {RoP2TitleRuntime} t
 * @param {boolean} subMenu
 * @param {any} assets
 * @returns {any}
 */
function paintTitleBackdropFrame(t, subMenu, assets) {
  // GameMenu_drawBack @0x47fd4 opens with MenuFrame_drawBack (@0x48378,
  // _bInGame == 0): the black clear + the s/SPR_TITLE action-3 backdrop
  // repaint under the blend EVERY frame.
  if (subMenu) paintRoP2TitlePlan(t.ctx.ctx, describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, liveLcd(t) || {}), assets);
  const backdrop = subMenu ? paintRoP2HostBackdrop(t.ctx.ctx, assets) : null;
  if (backdrop) t.publish('rop2TitleBack', `${backdrop.sweepY}/${backdrop.lineFrm}`);
  return backdrop;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {string} shownPhase
 * @param {any} plan
 * @returns {void}
 */
function commitTitlePaintedPen(t, shownPhase, plan) {
  const paintedPen = resolveTitlePaintedPen(shownPhase, plan, t.state);
  if (paintedPen === null) return;
  t.hfPen.color = paintedPen;
  if (t.state.phase === 'resreq') t.state.resreq.penColor = paintedPen;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} auditKind
 * @param {any} assets
 * @returns {any}
 */
function paintTitleNoticeStrip(t, auditKind, assets) {
  // ROP2-B19: painted after the tail dispatch (and off the staged plan)
  // so a refusal raised by this frame's own tap still shows on it.
  if (!t.state.titleNotice) return null;
  return paintRoP2TitlePlan(t.ctx.ctx, describeTitleNoticeDraw(t.state.titleNotice, liveLcd(t), auditKind), assets);
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} composed
 * @param {any} paintedSel
 * @param {boolean} scheduled
 * @returns {void}
 */
function publishTitlePaintResult(t, composed, paintedSel, scheduled) {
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
 * @param {RoP2TitleRuntime} t
 * @param {any} [options]
 * @returns {any}
 */
function paintTitleFrame(t, { scheduled = true } = {}) {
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

/**
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function isTitleNetConnecting(t) {
  return (t.state.phase === 'net' && t.state.net.netState === 2)
    || (t.state.phase === 'cash' && t.state.cash.screen === 'pending');
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {number}
 */
function resolveTitleTickPeriod(t) {
  // S18-17: Network_Connect @0x6a000 selects the 5 FPS (200 ms) net
  // cadence while connecting; Network_Close/Error @0x693dc restores the 50 ms menu cadence.
  // S07-10: Cash purchase pending (NetMenu state 2 via Network_Cash_Use @0x6a2a4) also runs at 200 ms.
  if (isTitleNetConnecting(t)) return 200;
  if (typeof t.ctx.gameplayCadence === 'function') return t.ctx.gameplayCadence();
  if (Number.isFinite(t.ctx.gameTickMs) && t.ctx.gameTickMs > 0 && t.ctx.gameTickMs !== 50) return t.ctx.gameTickMs;
  return getRoP2FrameSliceMs();
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
function stepTitleSplashFrame(t, frameIndex) {
  // The native timer starts only after GameInfo_Initialize loaded its
  // art, so frame 1 is always drawn: the splash clock waits while the
  // host art is still pending (never burns undrawn frames).
  if (t.ctx.assets && !t.ctx.assets()) return false;
  t.state.splashFrame += 1;
  const s = ROP2_BOOT_SPLASH;
  if (t.state.splashFrame <= s.gameInfoFrames) return false; // GameInfo counter 1..71
  if (t.state.splashFrame <= s.gameInfoFrames + s.logoFrames) {
    if (t.state.phase !== 'logo') {
      t.state.phase = 'logo'; // LoadFrame lw1 -> EAFrame_SetElementFunc (counter 0)
      t.publish('rop2TitlePhase', 'logo');
      titleCallSeam(t.ctx.session, 'titleOnPhase', 'logo');
    } else if (t.state.splashFrame === s.gameInfoFrames + s.logoFrames) {
      // EAFrame_Render paints the logo frame and only then tails to
      // EAFrame_Finalize @0x38d8c, which stores 0 to MainFrame[0]
      // (@0x38c98-@0x38ca0) during THIS render frame. The next
      // timerCB's MainFrame_Process steps 0 -> 1 before
      // Title_Render, so the first title paint reads counter 1.
      titleCallSeam(t.ctx.session, 'resetMainFrame');
    }
    return false;
  }
  // EAFrame_Finalize -> setLoadWhat(2) -> Title_SetElementFunc: the
  // MainFrame counter restarts (0 @0x38ca0), so the title's first
  // frame is counter 1 (odd: no cell advance, @0x38718) and
  // Title_Render latches the title BGM on it (@0x387e0).
  t.state.phase = 'title';
  t.state.title = changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.intro);
  t.state.drawTitle = { ...t.state.title };
  t.state.titleBase = frameIndex - 1;
  t.state.titleBgmLatched = true;
  t.publish('rop2TitlePhase', 'title');
  titleCallSeam(t.ctx.session, 'titleOnPhase', 'title');
  return true;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
function stepTitleIntroFrame(t, frameIndex) {
  if (t.state.pendingToMenu) {
    t.state.pendingToMenu = false;
    // S07-V01: LoadFrame_Process @0x5b6f8 (loadWhat 5) runs
    // LoadFrame_Finalize @0x5b6d8 -> MenuFrame_OnMsgOpen(1) @0x63bb0,
    // and timerCB @0x68c84 immediately runs MenuFrame_Render @0x63e24
    // in this same callback (presenting the main menu, never a stale
    // title snapshot).
    toTitleMenu(t);
    if (!t.state.menuBgmLatched) {
      t.state.menuBgmLatched = true;
      titleCallSeam(t.ctx.session, 'titleOnPhase', 'menu-render');
    }
    t.state.paintRows = t.state.rows.map((/** @type {any} */ r) => ({ mot: r.mot, cell: r.cell }));
    t.state.paintPhase = 'menu';
    t.state.drawValid = true;
    return true;
  }
  if (!t.state.titleBgmLatched) {
    // S07-11: Title_ShowNotify @0x3808c clears MainFrame+0x58 = 0;
    // Title_Render @0x38648..@0x38658 -> @0x387dc..@0x387ec calls
    // SM_PlayBg(1) and sets MainFrame+0x58 = 1 on the next scheduled frame.
    t.state.titleBgmLatched = true;
    titleCallSeam(t.ctx.session, 'titleOnPhase', 'title-render');
  }
  // Title_Render @0x386cc draws the CURRENT cell, @0x386d4 stores the
  // returned cell, and only then @0x38718-0x3873c applies the even
  // MainFrame increment / intro/exit handoff. Present the pre-step
  // state for this frame; the post-step state is next frame's draw.
  const presented = { ...t.state.title };
  const stepped = stepRoP2Title(t.state.title, frameIndex - t.state.titleBase);
  t.state.title = stepped.state;
  t.state.paintPhase = 'title';
  t.state.paintTitle = presented;
  t.state.drawValid = true;
  if (stepped.event === 'to-menu') {
    t.state.pendingToMenu = true; // S07-02: paint the exit frame first
    titleCallSeam(t.ctx.session, 'titleOnPhase', 'title-exit');
  }
  return false;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
function stepTitleMenuAdvanceFrame(t, frameIndex) {
  // timerCB @0x68c80 MainFrame_Process -> MenuFrame_Process @0x61198
  // runs BEFORE MainFrame_Render @0x68c84 -> MenuFrame_Render @0x63e24.
  stepMenuFrameProcess(t, frameIndex);
  if (!t.state.menuBgmLatched) {
    t.state.menuBgmLatched = true;
    titleCallSeam(t.ctx.session, 'titleOnPhase', 'menu-render');
  }
  const prevCursor = t.state.cursor;
  if (typeof t.ctx.onMenuFrameRenderHead === 'function') t.ctx.onMenuFrameRenderHead();
  if (!t.state.mounted || t.state.phase !== 'menu') {
    stepMenuFrameRender(t, frameIndex);
    t.state.drawValid = false;
    t.state.stagedInput = { phase: 'menu', cursor: prevCursor, usePaintRows: true };
    return true;
  }
  stepMenuFrameRender(t, frameIndex);
  return false;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {boolean} collectionOwns
 * @returns {void}
 */
function stepTitleSubMenuCell(t, collectionOwns) {
  // The phases whose Render calls drawSubMenuTitle step the strip
  // cell (+1 every frame @0x46eac); quit draws no strip, and neither
  // does the state-2 connecting screen, so the cell freezes there.
  const phase = t.state.phase;
  if (phase !== 'start' && phase !== 'confirm' && phase !== 'resreq' && phase !== 'help' && phase !== 'net' && phase !== 'cash') return;
  if (phase === 'net' && t.state.net.netState === 2) return;
  if (phase === 'cash' && t.state.cash.screen === 'pending') return;
  if (collectionOwns) return;
  stepSubCell(t);
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function stepTitleNetConnectFrame(t) {
  if (t.state.phase !== 'net' || t.state.net.netState !== 2) return;
  // Network_CheckConnTime @0x6978c runs at the state-2 Render head
  // (0x6c2a4) and Network_Error switches to state 1; the arm still
  // draws the CURRENT SPR_CONN cell and increments +0x40 afterwards.
  const tickMs = t.frames.tickMs;
  // Network_CheckConnTime @0x6978c: elapsed = MC_knlCurrentTime -
  // _iNetConTime (@0x697ac-@0x697bc), strict > 60000 ms
  // (@0x69808-@0x69814). Wall time, never the rendered-frame count.
  t.state.net.connElapsedMs = Math.max(0, t.nowMs() - t.state.net.connStartMs);
  // The SPR_CONN cell still advances once per admitted 5 FPS render
  // (NetMenu_Render @0x6c2a4/@0x6c31c), not once per elapsed wall step.
  t.state.net.connAccumMs += tickMs;
  t.state.net.drawConnCell = t.state.net.connCell;
  t.state.net.paintConn = { cell: t.state.net.drawConnCell };
  while (t.state.net.connAccumMs >= ROP2_NET_CONNECTING.frameMs) {
    t.state.net.connAccumMs -= ROP2_NET_CONNECTING.frameMs;
    t.state.net.connCell = (t.state.net.connCell + 1) % ROP2_NET_CONNECTING.cells;
  }
  if (t.state.net.connElapsedMs > ROP2_NET_CONNECTING.offlineTimeoutMs) {
    t.state.net.netState = 1;
    t.frames.tickMs = ROP2_HOST_TICK_MS;
    t.networkCadence(false);
    raiseTitleEvent(t, 'net-timeout');
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function stepTitleCashPendingFrame(t) {
  if (t.state.phase !== 'cash' || t.state.cash.screen !== 'pending') return;
  // NetMenu_Render state 2 (@0x6c2a4 -> @0x6c2f0..0x6c320): draws the
  // current SPR_CONN cell and increments _cSprConn+0x40 afterwards.
  t.state.cash.pendingCell = t.state.net.connCell | 0;
  t.state.net.connCell = (t.state.net.connCell + 1) % ROP2_NET_CONNECTING.cells;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} frameIndex
 * @param {boolean} collectionOwns
 * @returns {void}
 */
function stepTitleAdvanceFrame(t, frameIndex, collectionOwns) {
  clearStagedFrameState(t);
  if (t.state.phase !== 'net' && t.state.phase !== 'cash') t.pendingPoint = null;
  // GameMenu_drawBack runs once per frame under every sub-menu phase
  // and steps its globals (the _iSlowLineY sweep, the _iLineFrm wave,
  // the flicker frame word) — cash and quit included.
  if (SUB_MENU_PHASES.has(t.state.phase) && !collectionOwns) {
    rop2DrawBackStep(ROP2_DRAW_BACK, undefined, /** @type {any} */ (currentGlobalFrame(t)));
  }
  if (t.state.phase === 'gameinfo' || t.state.phase === 'logo') {
    if (!stepTitleSplashFrame(t, frameIndex)) return;
  }
  if (t.state.phase === 'title') {
    if (stepTitleIntroFrame(t, frameIndex)) return;
  } else if (t.state.phase === 'menu') {
    if (stepTitleMenuAdvanceFrame(t, frameIndex)) return;
  } else {
    stepTitleSubMenuCell(t, collectionOwns);
  }
  stepTitleNetConnectFrame(t);
  stepTitleCashPendingFrame(t);
  if (t.pendingPoint) {
    if (!t.state.stagedInput) {
      t.state.stagedPlan = buildTitleCurrentPlan(t);
      t.state.stagedSelSnapshot = selStateSnapshot(t.state);
      t.state.stagedPhase = t.state.phase;
    }
    dispatchTitlePendingPoint(t);
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {boolean} netConnecting
 * @param {boolean} customCadence
 * @param {number} prevTickMs
 * @returns {void}
 */
function syncPostTickCadence(t, netConnecting, customCadence, prevTickMs) {
  const stillNetConnecting = isTitleNetConnecting(t);
  if (netConnecting && !stillNetConnecting) {
    t.frames.tickMs = ROP2_HOST_TICK_MS;
  } else if (!netConnecting && stillNetConnecting) {
    t.frames.tickMs = 200;
  } else if (customCadence) {
    t.frames.tickMs = prevTickMs;
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {number} dtMs
 * @param {any} [opts]
 * @returns {number}
 */
function tickTitleAdapter(t, dtMs, opts = null) {
  if (!t.state.mounted && !(t.state.stagedInput && t.state.stagedInput.phase === 'menu')) return 0;
  // S07-11: Collection_SetElementFunc @0x72f98 replaces the MainFrame
  // render/process callbacks (StartMenu_Render/Process stop running)
  // while the hub owns the screen. The host keeps the adapter mounted
  // under the hub, so freeze its frame clock and Process walk here; the
  // hub is the single owner that advances the shared drawBack/subtitle
  // state (one step per admitted slice).
  if (t.ctx.collectionMounted === true && !t.state.stagedInput) return 0;
  // S23-20: ONE _cSprMSubTitle+0x40 byte per process. Another owner (the
  // Collection hub / OptMenu overlay) may have advanced it while this
  // adapter was unmounted; pick that value up before this frame's step
  // WITHOUT disturbing the draw-before-advance snapshot of the frame.
  t.state.subCell = t.subPhase.cell | 0;
  const netConnecting = isTitleNetConnecting(t);
  const livePeriod = resolveTitleTickPeriod(t);
  const customCadence = livePeriod !== 50;
  const prevTickMs = t.frames.tickMs;
  if (customCadence) t.frames.tickMs = livePeriod;
  const collectionOwns = !!(t.ctx && t.ctx.collectionMounted) && !t.state.stagedInput;
  let ran = 0;
  try {
    ran = t.frames.advance(dtMs, (/** @type {any} */ frameIndex) => stepTitleAdvanceFrame(t, frameIndex, collectionOwns));
  } finally {
    syncPostTickCadence(t, netConnecting, customCadence, prevTickMs);
  }
  if (!opts?.deferBridgeTail) {
    if (ran > 0 && t.state.phase === 'cash' && t.state.cash.pendingSuccess && !t.state.stagedPlan) {
      t.state.stagedPlan = buildTitleCurrentPlan(t);
      t.state.stagedSelSnapshot = selStateSnapshot(t.state);
      t.state.stagedPhase = t.state.phase;
    }
    flushTitleHostFrameTail(t);
  }
  return ran;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} opts
 * @returns {void}
 */
function applyTitleMountEntryOpts(t, opts) {
  if (opts && opts.splash === true) {
    t.state.phase = 'gameinfo';
    t.state.splashFrame = 0;
  }
  if (opts && opts.resetCursor === true) {
    // NetMenu_clearKey @0x6c918: MenuFrame_OnMsgOpen(1) initializes cursor 0.
    t.state.cursor = 0;
  }
  if (t.state.phase === 'exited') {
    t.state.phase = 'title';
    t.state.title = changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.idle);
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {void}
 */
function resetTitleAdapterForStartRemount(t) {
  // ROP2-B19 remount after a refused new-run auto-save or resume load:
  // land on the start menu with live navigation, never a trapped
  // confirm/delete-notice/resreq phase the failed run was unmounted from.
  resetConfirmState(t.state);
  t.state.resreq = { resState: 0, isRestart: 0, frame: 0, penColor: '#ffffff' };
  t.state.phase = 'start';
  t.state.startSel = titleCallSeam(t.ctx.session, 'titleHasSave') ? ROP2_START_MENU.defaultCursorWithSave : 0;
  t.state.drawStartSel = t.state.startSel;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} opts
 * @returns {void}
 */
function publishTitleMountPhase(t, opts) {
  t.publish('rop2TitlePhase', t.state.phase);
  t.publish('rop2TitleSel', selMirror(t.state));
  if (opts && opts.skipPhaseAudio === true) {
    titleCallSeam(t.ctx.session, 'titleOnPhase', t.state.phase, { skipPhaseAudio: true });
  } else {
    titleCallSeam(t.ctx.session, 'titleOnPhase', t.state.phase); // the TRUE phase (boot 'title' latches the BGM; overlay/quit remounts say 'menu'/'start', never a stale 'title')
  }
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} [opts]
 * @returns {boolean}
 */
function mountTitleAdapter(t, opts = {}) {
  applyTitleMountEntryOpts(t, opts);
  t.state.mounted = true;
  t.state.drawTitle = { ...t.state.title };
  t.state.pendingToMenu = false;
  t.state.titleBgmLatched = true;
  if (t.state.phase === 'menu') t.state.menuBgmLatched = false;
  t.pendingPoint = null;
  t.pendingTouch = null;
  t.state.stagedPlan = null;
  t.state.stagedSelSnapshot = null;
  t.state.stagedPhase = null;
  t.state.stagedInput = false;
  if (t.ctx && typeof t.ctx === 'object') t.ctx.collectionActivationPending = false;
  t.state.drawStartSel = t.state.startSel;
  if (opts && opts.resetToStart === true) resetTitleAdapterForStartRemount(t);
  t.state.titleNotice = (opts && typeof opts.titleNotice === 'string' && opts.titleNotice) ? opts.titleNotice : null;
  syncSubCell(t);
  resetMenuRowMotions(t); // a (re)mount is MenuFrame_OnMsgOpen: the walk runs (boot: harmless, rows unused in phase 'title')
  invalidateDraw(t);
  publishTitleMountPhase(t, opts);
  return true;
}

/**
 * @param {RoP2TitleRuntime} t
 * @param {any} [options]
 * @returns {boolean}
 */
function unmountTitleAdapter(t, { keepStaged = false } = {}) {
  clearPendingTouchPoint(t);
  if (t.state.phase === 'cash' && t.state.cash.screen === 'pending') {
    t.frames.tickMs = ROP2_HOST_TICK_MS;
    t.networkCadence(false);
  }
  t.state.mounted = false;
  if (!keepStaged) {
    t.state.stagedPlan = null;
    t.state.stagedSelSnapshot = null;
    t.state.stagedPhase = null;
    t.state.stagedInput = false;
    if (t.ctx && typeof t.ctx === 'object') t.ctx.collectionActivationPending = false;
  }
  invalidateDraw(t);
  t.publish('rop2TitlePhase', 'unmounted');
  return true;
}

/**
 * @param {RoP2TitleRuntime} t
 * @returns {any}
 */
function getTitleAdapterStatus(t) {
  return {
    mounted: t.state.mounted, phase: t.state.phase, splashFrame: t.state.splashFrame,
    mot: TITLE_MOT_KEYS[t.state.title.mot], cell: t.state.title.cell,
    cursor: t.state.cursor, startSel: t.state.startSel,
    subCell: t.subPhase.cell | 0, // the shared byte another owner may have advanced
    confirmKind: t.state.confirmKind, confirmSel: t.state.confirmSel,
    help: { ...t.state.help }, net: { ...t.state.net }, cash: { ...t.state.cash }, quit: { ...t.state.quit },
    resreq: { ...t.state.resreq },
    deleteNotice: t.state.deleteNotice, seamBlocked: t.state.seamBlocked, titleNotice: t.state.titleNotice,
    frames: t.frames.frames, lastEvent: t.state.lastEvent,
  };
}

/* GameMenu_drawBack's title arm (@0x48378 -> MenuFrame_drawBack
 *  @0x639f8): the fresh backdrop a title sub-surface OWNED BY THE HOST
 *  (the OptMenu overlay, the Collection hub) paints under its chrome
 *  every frame. Deliberately not mounted-gated: those surfaces unmount
 *  this adapter while they own input. Returns false (paints nothing)
 *  while the title art is pending or the plan refuses. */
/**
 * @param {RoP2TitleRuntime} t
 * @returns {boolean}
 */
function paintTitleMenuFrameBack(t) {
  if (!t.ctx.ctx) return false;
  const assets = t.ctx.assets?.() ?? null;
  if (!assets) return false;
  try {
    paintRoP2TitlePlan(t.ctx.ctx, describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, liveLcd(t) || {}), assets);
    return true;
  } catch (error) {
    t.publish('rop2TitleError', String((/** @type {any} */ (error))?.message ?? error));
    return false;
  }
}

/**
 * @param {any} [ctx]
 * @returns {any}
 */
export function createRoP2TitleAdapter(ctx = {}) {
  const t = createTitleRuntime(ctx);
  return Object.freeze({
    surface: 'title',
    /* `{ splash: true }` = the APP-START mount (onStartApp @0x2e6f4 ->
     *  GameInfo_Initialize): the rating notice and the publisher logo run
     *  before the title. Every later (re)mount — quit-to-title, a refused
     *  run start — is a MenuFrame/Title re-entry and never replays them. */
    /** @param {any} [opts] @returns {boolean} */
    mount(opts = {}) { return mountTitleAdapter(t, opts); },
    /** @param {number} dtMs @param {any} _globalFrame @param {any} [opts] @returns {number} */
    tick(dtMs, _globalFrame, opts = null) { return tickTitleAdapter(t, dtMs, opts); },
    /** @returns {boolean} */
    flushHostFrameTail: () => flushTitleHostFrameTail(t),
    /** @param {any} [opts] @returns {any} */
    paint: (opts) => paintTitleFrame(t, opts),
    /* GameMenu_drawBack's title arm (@0x48378 -> MenuFrame_drawBack
     *  @0x639f8): the fresh backdrop a title sub-surface OWNED BY THE HOST
     *  (the OptMenu overlay, the Collection hub) paints under its chrome
     *  every frame. Deliberately not mounted-gated: those surfaces unmount
     *  this adapter while they own input. Returns false (paints nothing)
     *  while the title art is pending or the plan refuses. */
    /** @returns {boolean} */
    paintMenuFrameBack: () => paintTitleMenuFrameBack(t),
    /** @param {number} lx @param {number} ly @param {boolean} [deferred] @returns {any} */
    handlePointer: (lx, ly, deferred = false) => handleTitlePointer(t, lx, ly, deferred),
    /** @param {number} lx @param {number} ly @returns {any} */
    consumeRenderTailTouch: (lx, ly) => consumeTitleRenderTailTouch(t, lx, ly),
    handleClientPointer: clientPointer(ctx, (lx, ly) => handleTitlePointer(t, lx, ly)),
    /* Host frame-head seam: capture the plan the point-consuming frame must
     *  paint before the point is dispatched (see stageTitleInputFramePlan). */
    /** @returns {boolean} */
    stageInputFramePlan: () => stageTitleInputFramePlan(t),
    /** @returns {void} */
    discardStagedFramePlan: () => discardTitleStagedFramePlan(t),
    /** @returns {boolean} */
    hasStagedInput() { return Boolean(t.state.stagedInput); },
    /* Observation seam (same shape as the in-game menu): the MainFrame
     *  single pending point, or null once a Render tail consumed it. */
    /** @returns {any} */
    getTouchPoint() { return t.pendingPoint ? { ...t.pendingPoint } : null; },
    /** @param {any} key @returns {any} */
    handleKey: (key) => handleTitleKey(t, key),
    /** @returns {boolean} */
    dismiss: () => dismissTitleOverlay(t),
    /* S18-17: NetMenu_HideNotify @0x6aae8 — an outstanding attempt with no
     *  connected server goes straight to Network_Error on hide (state 1 for
     *  ranking, 23 for SMS); the 5 FPS net cadence returns to the menu rate. */
    /** @returns {boolean} */
    networkHide() {
      if (t.state.phase === 'net' && t.state.net.netState === 2) t.state.net.paintConn = null;
      return hideNotifyNetMenu(t) !== null;
    },
    /* NetMenu_HideNotify @0x6aae8 (S23-11's name for the same owner):
     *  ranking type 3 -> state 1, purchase type 1 -> state 35 (Network_Error
     *  @0x6941c/0x69438), SMS type 0 -> state 23. */
    /** @returns {any} */
    hideNotify: () => hideNotifyNetMenu(t),
    /* Title_ShowNotify @0x3808c: clears MainFrame+0x58 = 0 (@0x38098) without
     *  calling SM_PlayBg, so the next scheduled Title_Render @0x387dc replays BGM 0. */
    /** @returns {any} */
    showNotify() {
      if (t.state.mounted && t.state.phase === 'title' && !t.state.pendingToMenu) {
        t.state.titleBgmLatched = false;
        return 'title-show';
      }
      return null;
    },
    /** @param {any} [opts] @returns {boolean} */
    unmount(opts = {}) { return unmountTitleAdapter(t, opts); },
    /** @returns {any} */
    status: () => getTitleAdapterStatus(t),
    // Pure-state mirror for a headless harness (no ctx needed):
    /** @returns {any} */
    plan: () => resolveTitleFramePlan(t, { includeStagedPlan: false }).plan,
    /** @returns {any} */
    showDeleteNotice() { if (t.state.phase === 'confirm') { t.state.deleteNotice = true; invalidateDraw(t); } return t.state.deleteNotice; },
  });
}
