/** RoP2 host ADAPTER — native title + main/start/confirm menu surfaces.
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
  describeRoP2CashShopDraw, describeRoP2CashDetailDraw, describeRoP2CashConfirmDraw,
  describeRoP2CashOfflineDraw, describeRoP2CashSuccessDraw, describeRoP2QuitAppDraw,
  describeRoP2ResReqDraw, ROP2_RESREQ, resReqZoneAt, startMenuShiftRow,
  ROP2_BOOT_SPLASH, describeRoP2BootSplashDraw, rop2ConfirmInfoLines,
  titleRowAt, startMenuRowAt, confirmRowAt, roP2TapOutcome,
  netPopupZoneAt, cashShopRowAt, cashOfflineZoneAt, titleHelpPageAt,
  roP2TitleTap, stepRoP2Title, changeRoP2TitleMot,
} from '../../render/title.js';
import { makeFrameClock, DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, bankText } from '../../../../platform/shell/surface-contract.js';
import { getRoP2FrameSliceMs } from '../../core/cadence.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel } from './backdrop.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../render/menu.js';
import {
  secondaryCancelZoneAt, secondarySubtitleAt,
  helpTabAt, helpTabOutcome, helpKeyOutcome,
  quitConfirmTapOutcome, quitConfirmOkOutcome,
} from '../secondary.js';
import { ROP2_HELPMENU, ROP2_HELP_PRODUCT, ROP2_HELP_VERSION } from '../../render/secondary.js';
import { rop2HelpPageLines } from '../../render/menu.js';
import { rop2InitTouchPoint } from '../key-latch.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../core/patches/policy.js';

const CONFIRM_SUBTITLE = Object.freeze({
  newGame: ROP2_SUBTITLE.labels.indexOf('new-game'),
  continue: ROP2_SUBTITLE.labels.indexOf('continue'),
  restart: ROP2_SUBTITLE.labels.indexOf('new-game'), // the native NewGame frame serves restart
});

const TITLE_MOT_KEYS = Object.freeze(['intro', 'idle', 'exit', 'backdrop']);
/** The title-side GameMenu frames: each Render opens with GameMenu_drawBack
 *  @0x47fd4 (StartMenu @0x73f68, NewGame @0x75650, HelpMenu @0x485d8, NetMenu
 *  @0x6b9e0, the state-35 cash arm @0x6bd84, QuitApp @0x636c0). */
const SUB_MENU_PHASES = Object.freeze(new Set(['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit']));
const EMPTY_LCD_OPT = Object.freeze({});

function titlePolicy(ctx) {
  return resolveRoP2PatchPolicy(ctx?.policy);
}

function isSeamFailureResult(result) {
  return result === false || (Boolean(result) && typeof result === 'object' && result.ok === false);
}

function formatSeamFailureDetail(result, error) {
  if (error !== undefined) return ` — ${String(error?.message ?? error)}`;
  if (result && typeof result === 'object' && (result.message || result.reason)) {
    return ` (${result.message ?? result.reason})`;
  }
  return '';
}

function runNamedTitleSeam({ session, method, target, state, publish, policy, site, args = [] }) {
  if (typeof session?.[method] !== 'function') return { present: false, ok: true };
  try {
    const result = session[method](...args);
    if (isSeamFailureResult(result) && applyRoP2Patch(policy, 'ROP2-B19', site, { target, reason: result?.reason ?? 'failed' })) {
      state.seamBlocked = true;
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
    publish('rop2TitleError', '');
    return true;
  }
  const fallback = runNamedTitleSeam({
    session, method: 'titleDeleteSave', target: 'confirm:newGame:delete',
    state, publish, policy, site: 'NewGame_selectNewGame:delete-save-failure',
  });
  if (fallback.present) {
    if (fallback.ok) { state.seamBlocked = false; publish('rop2TitleError', ''); }
    return fallback.ok;
  }
  return seamConfirm('confirm:newGame:delete', 0);
}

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
  if (ok) { state.seamBlocked = false; publish('rop2TitleError', ''); }
  return true;
}

function executeCashPurchaseSeam(session, item) {
  try {
    const res = callSeam(session, 'titlePurchaseItem', item);
    return { refused: isSeamFailureResult(res), res };
  } catch (error) {
    return { refused: true, error };
  }
}

function applyCashPurchaseRefusal(opts) {
  const { state, cashOwned, cashSelectUnowned, publish, raise, policy, item, res, error } = opts;
  const reason = res?.reason ?? (error ? String(error?.message ?? error) : 'bag-full');
  if (!applyRoP2Patch(policy, 'ROP2-B19', 'NetMenu_buySuc:bag-full-refusal', { item, reason })) {
    return false;
  }
  const owned = cashOwned();
  state.seamBlocked = true;
  const msg = reason === 'bag-full'
    ? 'rop2 host title: cash purchase REFUSED "bag-full" — 가방이 가득 찼습니다.'
    : `rop2 host title: cash purchase REFUSED "${reason}"`;
  publish('rop2TitleError', msg);
  state.cash.pendingSuccess = null;
  state.cash.screen = 'shop';
  state.cash.shopSel = cashSelectUnowned(owned);
  state.cash.owned = owned;
  state.cash.cashBuy = 1;
  delete state.cash.successItem;
  raise(reason === 'bag-full' ? 'cash-bag-full' : 'cash-refused');
  return true;
}

function resolveTitleResReqInitPen(hfPen, policy) {
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_OnMsgOpen:init-font-pen', { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return hfPen.color;
}

function resolveTitleResReqDonePen(state, hfPen, policy) {
  const prev = state.resreq.penColor ?? hfPen.color;
  if (applyRoP2Patch(policy, 'ROP2-B21', 'ResReQ_Render:init-font-pen', { prevPen: prev })) {
    hfPen.color = '#ffffff';
    return '#ffffff';
  }
  return prev;
}

function resetTitleBoundaryPen(hfPen, policy, site) {
  if (hfPen.color === '#ffffff') return;
  if (applyRoP2Patch(policy, 'ROP2-B21', site, { prevPen: hfPen.color })) {
    hfPen.color = '#ffffff';
  }
}

function resolveTitleAdapterLcd(ctx) {
  const cw = (ctx.canvas && ctx.canvas.width) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.width);
  const ch = (ctx.canvas && ctx.canvas.height) || (ctx.ctx && ctx.ctx.canvas && ctx.ctx.canvas.height);
  if (!Number.isInteger(cw) || !Number.isInteger(ch) || cw <= 0 || ch <= 0) return null;
  if (cw === ROP2_TITLE_LCD.W && ch === ROP2_TITLE_LCD.H) return null;
  return { lcdW: cw, lcdH: ch };
}

function resetConfirmState(state) {
  state.confirmKind = null;
  state.confirmSel = null;
  state.deleteNotice = false;
}

function transitionBackToStartPhase(state, ctx, publish) {
  state.phase = 'start';
  callSeam(ctx.session, 'titleOnPhase', 'start');
  publish('rop2TitlePhase', 'start');
}

export function createRoP2TitleAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const nowMs = () => {
    try { const v = ctx.now?.(); return Number.isFinite(v) ? v : Date.now(); } catch { return Date.now(); }
  };
  const networkCadence = (on) => { try { ctx.networkCadence?.(on); } catch { /* host cadence best-effort */ } };
  const frames = makeFrameClock(ctx, { fixed: true });
  // GameMenu_drawSubMenuTitle @0x46e88/0x46eac shares ONE frame byte across
  // every title-chain owner (title submenus, OptMenu overlay, Collection hub).
  const subPhase = ctx.subTitlePhase ?? { cell: 0 };
  // Shared global HF pen (see state.hfPen). The production host passes one
  // object (ctx.hfPen) to every pack-2 owner; an adapter built without it
  // (unit tests) keeps the native seed locally.
  const hfPen = (ctx.hfPen && typeof ctx.hfPen === 'object') ? ctx.hfPen : { color: '#ffffff' };
  if (typeof hfPen.color !== 'string') hfPen.color = '#ffffff';
  let pendingPoint = null;
  let pendingTouch = null;
  const clearPendingTouchPoint = () => {
    pendingPoint = null;
    pendingTouch = null;
    if (ctx.keyLatch) rop2InitTouchPoint(ctx.keyLatch);
    try { ctx.onClearTouchPoint?.(); } catch { /* best effort */ }
  };
  const currentGlobalFrame = () => {
    if (typeof ctx.globalFrame === 'function') return ctx.globalFrame() | 0;
    if (typeof ctx.globalFrame === 'number') return ctx.globalFrame | 0;
    if (typeof ctx.session?.gameFrameCount === 'function') return ctx.session.gameFrameCount() | 0;
    if (typeof ctx.session?.gameFrameCount === 'number') return ctx.session.gameFrameCount | 0;
    if (typeof ctx.session?.gameoverFrameCount === 'function') return ctx.session.gameoverFrameCount() | 0;
    return frames.frames;
  };
  const state = {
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
  };

  /** A key/tap belongs to this frame's Process half: its state change is
   *  already in the live state and must be presented by the next paint, not
   *  hidden behind the previous tick's snapshot. */
  function invalidateDraw() {
    state.drawValid = false;
  }

  /** Live display words for the title/menu/drawBack painters, read per paint
   *  like the native (DM_Initialize @0x37de8 writes W/H/CX/CY from the live
   *  surface once; Title_Render @0x3863c, MenuFrame_Render @0x63e24 and
   *  MenuFrame_drawBack @0x639f8 re-read the words every frame and re-anchor
   *  - pure re-anchor, the art never scales). The canvas backing store IS
   *  this port's live display word (boot.paintTitle reads it the same way).
   *  Returns null at the 240x400 reference instance (and with no canvas, as
   *  in the headless plan mirror) so the describes take their canonical
   *  reference path there - numerically identical either way. */
  const liveLcd = () => resolveTitleAdapterLcd(ctx);
  const liveLcdOpt = () => resolveTitleAdapterLcd(ctx) || EMPTY_LCD_OPT;
  const liveLcdPolicyOpt = () => {
    const lcd = resolveTitleAdapterLcd(ctx);
    const policy = titlePolicy(ctx);
    return lcd ? { ...lcd, policy } : { policy };
  };

  function raise(event) {
    state.lastEvent = event;
    publish('rop2TitleEvent', event ?? '');
  }

  /** Row presentation model (MenuFrame_Process 0x61198 / MenuFrame_Render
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
  function stepMenuFrameProcess(frameIndex) {
    const M = ROP2_MAIN_MENU_MOTION;
    for (let i = 0; i < state.rows.length; i += 1) {
      const r = state.rows[i];
      if (i !== state.cursor) {
        if (r.mot !== M.unselectedStatic || r.cell > 0) { r.mot = M.unselectedStatic; r.cell = 0; r.pulseAt = null; }
        continue;
      }
      // MenuFrame_Process @0x611b4-0x611e4: countdown 30 -> motion 2 (cell
      // zeroed by MenuFrame_setMainSprMotion @0x61110) before the render.
      if (r.mot === M.selectedStatic && r.pulseAt !== null && frameIndex - r.pulseAt >= M.pulsePeriodFrames) {
        r.mot = M.pulse; r.cell = 0; r.pulseAt = null;
      }
    }
    state.drawRows = state.rows.map((r) => ({ ...r }));
  }

  function stepMenuFrameRender(frameIndex) {
    const M = ROP2_MAIN_MENU_MOTION;
    state.paintRows = state.rows.map((r) => ({ mot: r.mot, cell: r.cell }));
    state.paintPhase = 'menu';
    state.drawValid = true;
    // MenuFrame_Render @0x63eec draws this cell, then @0x63ef0 stores +1 and
    // @0x63f80-0x63f9c switches to static + zeroes the countdown on overrun.
    const cur = state.rows[state.cursor];
    if (cur.mot === M.selectIn) {
      cur.cell += 1;
      if (cur.cell >= M.selectInCells) { cur.mot = M.selectedStatic; cur.cell = 0; cur.pulseAt = frameIndex; }
    } else if (cur.mot === M.pulse) {
      cur.cell += 1;
      if (cur.cell >= M.pulseCells) { cur.mot = M.selectedStatic; cur.cell = 0; cur.pulseAt = frameIndex; }
    }
  }

  function selectRow(row) {
    if (row === state.cursor) return;
    // changeMenuMot: ALL six rows to base 3 synchronously, then the new row
    // to base 0 + counter -1 (sentinel = pulseAt null) — the old row never
    // paints one more animated frame.
    state.cursor = row;
    state.rows = ROP2_MAIN_MENU_ROWS.map((unused, i) => ({
      mot: i === row ? ROP2_MAIN_MENU_MOTION.selectIn : ROP2_MAIN_MENU_MOTION.unselectedStatic,
      cell: 0, pulseAt: null,
    }));
    state.drawRows = state.rows.map((r) => ({ ...r }));
  }

  /** The MenuFrame_OnMsgOpen motion walk (@0x63be0, shared by the arg-0 and
   *  arg-1 entries): cursor row -> base 1 (selectedStatic, NOT the select-in),
   *  every other row -> base 3, _iCurSelFrm = 0 (fresh counter = pulseAt now,
   *  first pulse 30 frames later). */
  function resetRowMotions() {
    state.rows = ROP2_MAIN_MENU_ROWS.map((unused, i) => ({
      mot: i === state.cursor ? ROP2_MAIN_MENU_MOTION.selectedStatic : ROP2_MAIN_MENU_MOTION.unselectedStatic,
      cell: 0, pulseAt: i === state.cursor ? frames.frames : null,
    }));
    state.drawRows = state.rows.map((r) => ({ ...r }));
  }

  /** Pull the shared M_SUB frame into the adapter snapshot. */
  function syncSubCell() {
    state.subCell = subPhase.cell | 0;
    state.drawSubCell = state.subCell;
  }

  /** Advance the ONE shared M_SUB frame byte (drawSubMenuTitle @0x46eac). */
  function stepSubCell() {
    state.drawSubCell = state.subCell;
    state.subCell = (state.subCell + 1) % ROP2_SUBTITLE.cells;
    subPhase.cell = state.subCell;
  }

  /** Item ownership for the state-30 shop: items 130/131 in the saved bag
   *  (Item_haveItem @0x57178 read by NetMenu_OnStateMsgOpen @0x6c9ac/0x6c9c4). */
  function cashOwned() {
    // Host seams: the live saved bag first, then the older ownership probe
    // some harnesses still pass.
    const item = callSeam(ctx.session, 'saveItemState');
    if (item && Array.isArray(item.itemSlots)) {
      return [
        item.itemSlots.some((v) => Number.isInteger(v) && (v & 0xff) === 130),
        item.itemSlots.some((v) => Number.isInteger(v) && (v & 0xff) === 131),
      ];
    }
    const probe = callSeam(ctx.session, 'titleCashOwned') ?? null;
    return [probe?.keywordKey === true, probe?.profileKey === true];
  }

  /** NetMenu_OnStateMsgOpen(1,30) @0x6c934: reload the stored item data and
   *  select the first UNOWNED row (0, or 1 when only row 0 is owned); with
   *  both owned store -1 (0x6c9ec `mvnne`). */
  function cashSelectUnowned(owned) {
    if (owned[0] && owned[1]) return -1;
    return owned[0] ? 1 : 0;
  }

  function toMenu() {
    syncSubCell();
    clearPendingTouchPoint();
    state.pendingToMenu = false;
    state.titleBgmLatched = true;
    state.menuBgmLatched = false;
    state.phase = 'menu';
    state.cursor = 0;
    state.drawSubCell = state.subCell;
    resetRowMotions();
    invalidateDraw();
    raise('to-menu');
    callSeam(ctx.session, 'titleOnPhase', 'menu');
  }

  function toStart() {
    syncSubCell();
    clearPendingTouchPoint();
    state.phase = 'start';
    state.startSel = callSeam(ctx.session, 'titleHasSave') ? ROP2_START_MENU.defaultCursorWithSave : 0;
    state.drawStartSel = state.startSel;
    state.drawSubCell = state.subCell;
    callSeam(ctx.session, 'titleOnPhase', 'start');
  }

  function toConfirm(kind) {
    syncSubCell();
    clearPendingTouchPoint();
    state.phase = 'confirm';
    state.confirmKind = kind;
    state.deleteNotice = false;
    state.drawSubCell = state.subCell;
    // setSelMenu curSel @0x74f7c/0x74e90/0x74d98: newGame 1, continue 0, restart 1.
    state.confirmSel = ROP2_CONFIRM_POPUP.defaultCursor[kind] ?? 0;
    // The three OnMsgOpen arms run GameData_LoadForMainMenu @0x40df4 while
    // _isMustRead stands (@0x75040/@0x74f4c/@0x74e60): the popup's info lines
    // print the stored run's floor/room and team/playtime globals.
    state.confirmInfo = callSeam(ctx.session, 'titleSaveInfo') ?? null;
    callSeam(ctx.session, 'titleOnPhase', 'confirm');
  }

  function toHelp() {
    syncSubCell();
    clearPendingTouchPoint();
    // HelpMenu_OnMsgOpen(1) @0x46148: subtitle 2, setMenu(8) + setText(0).
    state.phase = 'help';
    state.help = { section: 0, page: 0 };
    state.drawSubCell = state.subCell;
    callSeam(ctx.session, 'titleOnPhase', 'help');
  }

  function toNet() {
    syncSubCell();
    clearPendingTouchPoint();
    // NetMenu_OnMsgOpen(1,0) @0x6c818: Init + ChangeNetState(0) (consent
    // popup T_MAINM[23], _isAskConn reset to 0 = cursor on 아니오 @0x6aa30).
    // MainFrame_Process has been counting during the menu, so drawBack's
    // scanline phase starts from that global frame (S23-22).
    ROP2_DRAW_BACK.frame = frames.frames;
    state.phase = 'net';
    state.net = { netState: 0, askConn: 0, connElapsedMs: 0, connAccumMs: 0, connCell: 0, drawConnCell: 0, connStartMs: 0, dueFailure: false, paintConn: null };
    state.drawSubCell = state.subCell;
    callSeam(ctx.session, 'titleOnPhase', 'net');
  }

  function toCash() {
    syncSubCell();
    ROP2_DRAW_BACK.frame = frames.frames;
    clearPendingTouchPoint();
    if (state.cash?.pendingSuccess?.touchOrigin) {
      frames.tickMs = ROP2_HOST_TICK_MS;
      networkCadence(false);
    }
    // NetMenu_FreeRes @0x6c660 -> SP_releaseSpResS releases CONN when the
    // previous NetMenu owner closes (Gbm_ReleaseImage -> UM_knlFree clears
    // the image pointer @0x75f80..0x75f84). The root-to-cash entry runs
    // NetMenu_Init @0x6c7a8, which reloads the zero image pointer, and
    // SP_loadSprite @0x72a18..0x72a20 unconditionally stores frame byte 0 at
    // sprite+0x38 (= _cSprConn+0x40). Retries and the success-to-shop path
    // never FreeRes, so they keep the loaded cell.
    state.net.connCell = 0;
    state.net.drawConnCell = 0;
    state.net.paintConn = null;
    // NetMenu_OnMsgOpen cash arm lands on ChangeNetState(30): the two-item
    // T_CASH list. The saved bag is reloaded and the first unowned row is
    // selected (NetMenu_OnStateMsgOpen @0x6c988..0x6c9f4); only an unowned
    // row can be activated.
    state.phase = 'cash';
    callSeam(ctx.session, 'titleLoadItemData'); // NetMenu state 30 entry @0x6c988
    const owned = cashOwned();
    state.cash = { screen: 'shop', shopSel: cashSelectUnowned(owned), cashBuy: 1, owned, pendingSuccess: null };
    state.drawSubCell = state.subCell;
    callSeam(ctx.session, 'titleOnPhase', 'cash');
  }

  function toQuit() {
    syncSubCell();
    clearPendingTouchPoint();
    // QuitApp_OnMsgOpen @0x63350: _isQuitGame seeded 0 = cursor on 아니오.
    state.phase = 'quit';
    state.quit = { quitV: 0 };
    callSeam(ctx.session, 'titleOnPhase', 'quit');
  }

  /** Sub-surface close (the native MenuFrame_OnMsgOpen(0)): back to the menu
   *  WITHOUT touching the row cursor — unlike toMenu() (title->menu entry,
   *  which resets to row 0) — but re-running the motion walk (cursor row ->
   *  base 1, others -> base 3, counter 0). Every title sub-surface returns
   *  this way. */
  function backToMenu() {
    syncSubCell();
    clearPendingTouchPoint();
    state.menuBgmLatched = false;
    state.phase = 'menu';
    state.drawSubCell = state.subCell;
    resetRowMotions();
    callSeam(ctx.session, 'titleOnPhase', 'menu');
  }

  function menuActivate(row) {
    const target = ROP2_MAIN_MENU_ROWS[row].target;
    publish('rop2TitleTarget', target);
    if (target === 'start') { toStart(); return 'activate-start-menu'; }
    if (target === 'help') { toHelp(); return 'activate-help-menu'; }
    if (target === 'network') { toNet(); return 'activate-net-menu'; }
    if (target === 'cash-shop') { toCash(); return 'activate-cash-shop'; }
    if (target === 'quit') { toQuit(); return 'activate-quit-app'; }
    callSeam(ctx.session, 'titleActivate', target, row);
    return `activate:${target}`;
  }

  function startActivate(row) {
    const target = ROP2_START_MENU.targets[row];
    // ORIGINAL-BUG P2-S07-03: StartMenu_checkTouchPoint @0x73e54 scans 6 touch rows, accepting invisible rows 4 and 5
    // Phantom touch rows 4/5 (StartMenu_checkTouchPoint scans six zones
    // @0x73ebc): -5 reaches StartMenu_selectStartMenu @0x75070 whose
    // `cmp r0,#3 / addls` table falls to the default `bx lr` @0x750ac.
    if (target === undefined) { raise(`start-phantom:${row}`); return 'none'; }
    publish('rop2TitleTarget', target);
    // With no save file ALL THREE load arms skip their popup and go straight
    // to LoadFrame_setLoadWhat(3) with _iNewMenuState forced to 0 — the plain
    // new-game load (NewGame_OnMsgOpen @0x74fc4 -> @0x75030; Continue_OnMsgOpen
    // @0x74ed8 -> @0x74f34 strb 0 + setLoadWhat(3); Restart_OnMsgOpen @0x74de0
    // -> @0x74e48 strb 0 + setLoadWhat(3)). LoadFrame_Process lw3 @0x5b784
    // then runs LoadGame(1) + GameFrame_newGame @0x5b7d0 (no _mapToLoad, no
    // file). Reuse the already-wired new-game YES seam so the browser starts
    // the identical run without fabricating a popup.
    if ((target === 'new-game' || target === 'continue' || target === 'restart')
      && callSeam(ctx.session, 'titleHasSave') !== true) {
      clearPendingTouchPoint(); // LoadFrame lw3 -> GameFrame_SetElementFunc @0x432f4 -> MainFrame_ElementPointXY @0x5bec8
      state.phase = 'start';
      raise(`${target}-direct`);
      const served = seamConfirm('confirm:newGame:yes', 0);
      return served ? 'activate:new-game' : 'activate:new-game:seam-refused';
    }
    if (target === 'new-game' || target === 'continue' || target === 'restart') {
      toConfirm(target === 'new-game' ? 'newGame' : target);
      return `confirm:${target}`;
    }
    clearPendingTouchPoint(); // Collection_OnMsgOpen @0x742b8 -> Collection_SetElementFunc @0x72f98 -> MainFrame_ElementPointXY @0x5bec8
    callSeam(ctx.session, 'titleActivate', target, row);
    return `activate:${target}`;
  }

  /** The ONLY way a confirm answer reaches the host — an unservable seam is
   *  published on rop2TitleError ('seam REFUSED'), never swallowed silently. */
  function seamConfirm(target, row) {
    const session = ctx.session;
    if (typeof session?.titleActivate !== 'function') {
      state.seamBlocked = true;
      publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — session.titleActivate is missing`);
      return false;
    }
    let result;
    try {
      result = session.titleActivate(target, row);
    } catch (error) {
      state.seamBlocked = true;
      publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}" — ${String(error?.message ?? error)}`);
      return false;
    }
    if (isSeamFailureResult(result) && applyRoP2Patch(titlePolicy(ctx), 'ROP2-B19', 'NewGame:seam-write-failure', { target, reason: result?.reason ?? 'failed' })) {
      state.seamBlocked = true;
      publish('rop2TitleError', `rop2 host title: seam REFUSED "${target}"${formatSeamFailureDetail(result)}`);
      return false;
    }
    state.seamBlocked = false;
    publish('rop2TitleError', '');
    return true;
  }

  /** NetMenu KeyPressed(-5) @0x6d0c0 for states 0/1: cursor on 아니오 ->
   *  ChangeMainMenuFrame (back to the menu; the title path always takes the
   *  OnMsgOpen(0) arm — the from-flag @0xa3415 is bss-zero with no writer);
   *  cursor on 예 -> Network_Rank_Use (the attempt). The port has no radio,
   *  so the attempt resolves synchronously to the state-1 failure surface
   *  (native: Connect(3,0) -> state 2 -> netConnectCB -> Network_Error ->
   *  state 1, T_MAINM[26], _iNetworkType==3 arm @0x69404). */
  /** Approved ROP2-B04: the drawn cancel control on the ranking connecting
   *  screen (and the CLR key) cancel the attempt and land where the native
   *  offline timeout lands (state 1, the T_MAINM[26] retry popup). The port
   *  keeps the state-2 progress animation and the > 60000 ms (300 x 200 ms frames; Network_CheckConnTime 0x69808-0x69814) timeout native. */
  function netCancel() {
    networkCadence(false);
    state.net.netState = 1;
    state.net.connElapsedMs = 0;
    state.net.connAccumMs = 0;
    state.net.connStartMs = 0;
    state.net.connCell = 0;
    state.net.drawConnCell = 0;
    state.net.paintConn = null;
    frames.tickMs = ROP2_HOST_TICK_MS;
    networkCadence(false);
    raise('net-cancel');
    return 'net-cancel';
  }

  /** NetMenu consent resolve (states 0/1, -5 arm @0x6d0c0): cursor on
   *  아니오 -> NetMenu_ChangeMainMenuFrame (@0x6d160, the menu); cursor on
   *  예 -> Network_Rank_Use (@0x6d0dc), which tails to Network_Connect(3,0)
   *  (@0x6a314/@0x6a338) and enters the state-2 connecting screen — offline
   *  the tick timeout lands on the state-1 retry popup. */
  function netResolve() {
    if (state.net.askConn === 0) {
      backToMenu();
      raise('net-back');
      return 'net-back';
    }
    const first = state.net.netState === 0;
    state.net.netState = 2;
    // S18-17: Network_Connect(3,0) -> ChangeNetState(2) + setFrameRateNet(5)
    // (200 ms) + attempt start stamp (0x6a090/0x6a0d4). The retry keeps the
    // previous SPR_CONN cell: ChangeNetState never resets +0x40.
    state.net.connElapsedMs = 0;
    state.net.connAccumMs = 0;
    // Network_Connect @0x6a000 / Network_SMS_Con_Agree @0x6a1b8 stamp the
    // 64-bit _iNetConTime anchor (@0x6a090/@0x6a0d4); Network_CheckConnTime
    // @0x6978c samples MC_knlCurrentTime against it, not a frame count.
    state.net.connStartMs = nowMs();
    state.net.drawConnCell = state.net.connCell;
    state.net.dueFailure = false;
    state.net.paintConn = { cell: state.net.connCell };
    frames.tickMs = 200;
    networkCadence(true);
    raise(first ? 'net-attempt' : 'net-retry');
    return first ? 'net-attempt' : 'net-retry';
  }

  /** NetMenu_KeyPressed state 30 OK (@0x6ce58/@0x6ce98: cursor+0x1f):
   *  the shop row opens its purchase detail (state 31+sel), never the
   *  offline screen directly. */
  function cashAttempt() {
    // NetMenu_KeyPressed state 30 @0x6ce84: -1 (both owned) is refused;
    // ChangeNetState(31+sel) writes _isCashBuy=1 for 31/32/33 (@0x6aabc).
    if (state.cash.shopSel < 0 || state.cash.owned[state.cash.shopSel]) return 'none';
    state.cash.screen = 'detail';
    state.cash.cashBuy = 1;
    raise('cash-detail');
    return 'cash-detail';
  }

  /** NetMenu KeyPressed(-5) for states 31-35 (the shared @0x6cd98 arm):
   *  cursor on 아니오 (or CLR) -> ChangeNetState(30), the shop (@0x6d14c);
   *  cursor on 예 advances 31/32 -> 33 (@0x6d17c), 33 -> 34 (@0x6d188),
   *  and 34/35 runs Network_Cash_Use (offline -> state 35 again). */
  function cashResolve() {
    if (state.cash.cashBuy === 0) {
      state.cash.screen = 'shop';
      state.cash.pendingSuccess = null;
      raise('cash-shop');
      return 'cash-shop';
    }
    if (state.cash.screen === 'detail') {
      // ChangeNetState(31/32) writes _isCashBuy=1 (@0x6aabc).
      state.cash.screen = 'confirmA';
      state.cash.cashBuy = 1;
      raise('cash-confirm-a');
      return 'cash-confirm-a';
    }
    if (state.cash.screen === 'confirmA') {
      // ChangeNetState(33) writes _isCashBuy=1; 34 writes 0 (@0x6aa08).
      state.cash.screen = 'confirmB';
      state.cash.cashBuy = 0;
      raise('cash-confirm-b');
      return 'cash-confirm-b';
    }
    if (state.cash.screen === 'confirmB' || state.cash.screen === 'offline') {
      // S07-10: 34/35 예 -> Network_Cash_Use @0x6a2a4 -> Network_Connect(1,item)
      // @0x69fcc -> MyTimer_setFrameRateNet @0x6a000 (200 ms) + ChangeNetState(2)
      // @0x6a08c + requestMTX (@0x1b8680). NativeBridge_frame (@0x1a8870 ->
      // @0x1aa910) delivers MTX_Result_CB(0) @0x696f8 in the host-frame tail
      // immediately after timerLoop (@0x1aa978 -> @0x1aa988..0x1aaa40).
      state.cash.screen = 'pending';
      state.cash.pendingSuccess = { item: state.cash.shopSel | 0 };
      state.cash.pendingCell = state.net.connCell | 0;
      frames.tickMs = 200;
      networkCadence(true);
      raise('cash-attempt');
      return 'cash-attempt';
    }
    raise('cash-retry');
    return 'cash-retry';
  }

  /** MTX_Result_CB @0x696f8 (result 0/-9) -> NetMenu_buySuc @0x6ab28:
   *  insert key 130/131, set _switchColl bit 0/1, GameData_SaveItemData
   *  @0x40cfc, then ChangeNetState(37/38). */
  function cashSuccess() {
    const item = state.cash.pendingSuccess?.item;
    if (item !== 0 && item !== 1) return false;
    const { refused, res, error } = executeCashPurchaseSeam(ctx.session, item);
    if (refused && applyCashPurchaseRefusal({
      state, cashOwned, cashSelectUnowned, publish, raise, policy: titlePolicy(ctx), item, res, error,
    })) {
      return false;
    }
    state.seamBlocked = false;
    publish('rop2TitleError', '');
    state.cash.pendingSuccess = null;
    state.cash.screen = 'success';
    state.cash.successItem = item;
    state.cash.owned = cashOwned();
    state.cash.cashBuy = 1;
    raise('cash-success');
    return true;
  }

  /** S07-10: NativeBridge_frame (@0x1a8870 -> @0x1aa910) checks the pending MTX
   *  result flag (@0x1aa988..0x1aaa40) after guest timerLoop (@0x1aa978) in the
   *  same host-frame invocation, running MTX_Result_CB(0) (@0x696f8 ->
   *  NetMenu_buySuc @0x6ab28 -> Network_Close @0x693a4 -> MyTimer_setFrameRateMenu
   *  @0x693dc, 50 ms) while leaving any already-armed timer deadline intact. */
  function flushHostFrameTail() {
    if (!state.mounted || state.phase !== 'cash' || !state.cash.pendingSuccess) return false;
    const ok = cashSuccess();
    frames.tickMs = ROP2_HOST_TICK_MS;
    frames.carry = 0;
    networkCadence(false);
    invalidateDraw();
    return ok;
  }

  /** QuitApp KeyPressed(-5) @0x63cd0: cursor on 아니오 -> OnMsgOpen(0)
   *  (menu); cursor on 예 -> MC_knlExit(0x1b) @0x63ce8 (terminates the pack session). */
  function quitResolve() {
    const outcome = quitConfirmOkOutcome('quit-app', state.quit.quitV);
    if (outcome.action === 'title-menu') {
      backToMenu();
      raise('quit-back');
      return 'quit-back';
    }
    state.mounted = false;
    state.phase = 'exited';
    publish('rop2TitlePhase', 'exited');
    publish('rop2Exit', '1');
    callSeam(ctx.session, 'titleExit', 0x1b);
    callSeam(ctx.session, 'titleOnPhase', 'exited');
    raise('quit-exit');
    return 'quit-exit';
  }

  function helpMaxPage() {
    const content = ctx.content?.() ?? null;
    return rop2HelpPageLines(content, state.help.section, 0).maxPage;
  }

  /** Headless-readable cursor mirror, published on every paint next to the
   *  audit (`rop2TitleSel`): the phase plus the cursor the native -5 would
   *  resolve right now. */
  function selMirror() {
    switch (state.phase) {
      case 'menu': return `menu:${state.cursor}`;
      case 'start': return `start:${state.startSel}`;
      case 'confirm': return `confirm:${state.confirmSel ?? ROP2_CONFIRM_POPUP.defaultCursor[state.confirmKind] ?? 0}`;
      case 'help': return `help:${state.help.section},${state.help.page}`;
      case 'net': return `net:${state.net.netState},${state.net.askConn}`;
      case 'cash': {
        const st = state.cash.screen === 'shop' ? 30
          : state.cash.screen === 'detail' ? 31 + state.cash.shopSel
            : state.cash.screen === 'confirmA' ? 33
              : state.cash.screen === 'confirmB' ? 34
                : state.cash.screen === 'pending' ? 2
                  : state.cash.screen === 'success' ? 37 + (state.cash.successItem | 0) : 35;
        return `cash:${st},${state.cash.screen === 'shop' ? state.cash.shopSel : state.cash.cashBuy}`;
      }
      case 'quit': return `quit:${state.quit.quitV}`;
      case 'resreq': return `resreq:${state.resreq.resState},${state.resreq.isRestart}`;
      default: return `${state.phase}:-`;
    }
  }

  function confirmResolve(yes) {
    const kind = state.confirmKind;
    if (yes && kind === 'newGame' && !state.deleteNotice) {
      // NewGame_selectNewGame @0x753bc(0), subtitle 4 + _iNewMenuState 0:
      // MX_sdRemove("at") @0x75400, _isFileDelete = 1 / _isFileExist = 0 /
      // _isMustRead = 1 (@0x7542c-0x75434), setPopupMsg(4, 9, 0x50) @0x7543c —
      // the delete step answers BEFORE the '삭제되었습니다.' notice shows, and
      // only the notice's own -5 (NewGame_KeyPressed @0x754a8 -> @0x755e4
      // setLoadWhat(3)) starts the run (the host's new-game load performs
      // the "at" removal; nothing else can run between the two).
      raise('confirm-newGame-delete');
      const served = runTitleDeleteSeam(ctx, state, publish, seamConfirm);
      if (!served) {
        clearPendingTouchPoint();
        resetConfirmState(state);
        transitionBackToStartPhase(state, ctx, publish);
        return 'confirm-yes:seam-refused';
      }
      state.deleteNotice = true;
      return 'delete-notice';
    }
    if (yes && kind === 'restart') {
      // NewGame_selectNewGame @0x753bc(0), subtitle 4 + _iNewMenuState 2
      // (@0x753f4 bne) -> `b ResReQ_OnMsgOpen` @0x75468: the restart asks a
      // SECOND time (T_MAINM[7]) before anything loads.
      clearPendingTouchPoint(); // ResReQ_OnMsgOpen @0x73000 (@0x73064) -> MainFrame_ElementPointXY @0x5bec8
      state.phase = 'resreq';
      resetConfirmState(state);
      // ORIGINAL-BUG P2-S07-R3-V01: ResReQ_OnMsgOpen @0x73000 and ResReQ_KeyPressed @0x752d4 never call HF_SetColor, so fast keyboard restart inherits the last painted HF pen (#4c4c4c after Yes-selected NewGame_Render @0x759b0) into state-1 ResReQ_Render @0x74cf8.
      state.resreq = { resState: 0, isRestart: 0, frame: 0, penColor: resolveTitleResReqInitPen(hfPen, titlePolicy(ctx)) }; // @0x7303c / @0x73040
      raise('confirm-restart-resreq');
      callSeam(ctx.session, 'titleOnPhase', 'resreq');
      return 'resreq-open';
    }
    clearPendingTouchPoint();
    state.phase = 'start';
    resetConfirmState(state);
    raise(`confirm-${kind}-${yes ? 'yes' : 'no'}`);
    const served = seamConfirm(`confirm:${kind}:${yes ? 'yes' : 'no'}`, yes ? 0 : 1);
    if (!yes || !served) transitionBackToStartPhase(state, ctx, publish);
    return served ? `confirm-${yes ? 'yes' : 'no'}` : `confirm-${yes ? 'yes' : 'no'}:seam-refused`;
  }

  /** ResReQ_KeyPressed @0x752d4 -5 arm. State 0: _isRestart != 0 ->
   *  GameData_LoadGame(0) + _iResReQState = 1 (@0x75374/@0x7537c, the
   *  '저장했습니다.' frame); _isRestart == 0 -> StartMenu_OnMsgOpen(0)
   *  (@0x753a4, cursor kept). State 1: _mapToLoad = 0 + setLoadWhat(3)
   *  (@0x75340-0x75358) — the restart run starts through the restart seam. */
  function resReqOk() {
    if (state.resreq.resState === 1) {
      clearPendingTouchPoint();
      state.phase = 'start';
      raise('resreq-start');
      const served = seamConfirm('confirm:restart:yes', 0);
      if (!served) transitionBackToStartPhase(state, ctx, publish);
      return served ? 'confirm-yes' : 'confirm-yes:seam-refused';
    }
    if (state.resreq.isRestart !== 0) {
      // [round-2 item 7] `mov r0,r2(0); bl GameData_LoadGame` @0x75370-0x75374
      // runs HERE, on the second 예 — the Restart reset and its map-0
      // auto-save land on storage before '저장했습니다.' shows; the final OK
      // (state 1) only starts the load (LoadFrame lw3, LoadGame(0) again).
      if (!runResReqAutoSaveSeam(ctx, state, publish, seamConfirm)) {
        clearPendingTouchPoint();
        transitionBackToStartPhase(state, ctx, publish);
        raise('resreq-save-failed');
        return 'resreq-save:seam-refused';
      }
      state.resreq = { ...state.resreq, resState: 1, frame: 0, penColor: resolveTitleResReqDonePen(state, hfPen, titlePolicy(ctx)) };
      raise('resreq-saved');
      return 'resreq-saved';
    }
    clearPendingTouchPoint();
    transitionBackToStartPhase(state, ctx, publish);
    raise('resreq-no');
    return 'resreq-no';
  }

  function consumePendingTouch() {
    if (!pendingTouch) return null;
    const { x: lx, y: ly } = pendingTouch;
    pendingTouch = null;
    if (state.phase !== 'help') return null;
    if (secondaryCancelZoneAt(lx, ly) !== -1) { dismiss(); return 'dismiss'; }
    const pg = titleHelpPageAt(lx, ly, liveLcdPolicyOpt());
    if (pg !== -1) {
      const max = helpMaxPage();
      const cur = state.help.page;
      state.help.page = pg === 'up' ? (cur <= 0 ? max : cur - 1) : (cur >= max ? 0 : cur + 1);
      raise(`help-page:${state.help.page}`);
      return 'help-page';
    }
    if (secondarySubtitleAt(lx, ly)) { dismiss(); return 'dismiss'; }
    const tab = helpTabAt(lx, ly);
    const verdict = helpTabOutcome(tab, state.help.section);
    if (verdict.action === 'switch') {
      state.help.section = verdict.tab;
      state.help.page = 0;
      raise(`help-section:${verdict.tab}`);
      return 'help-section';
    }
    return 'none';
  }

  function handlePointerInner(lx, ly, deferred = false) {
    function handleNetPointer(px, py) {
      // States 0/1/60 arm @0x6a740: selectClear first (its -16 reaches
      // NetMenu_KeyPressed's CLR arm, the same close as the CLR key), then the
      // two zones two-tap on _isAskConn (tap cursor entry = -5). The state-2
      // arm (@0x6a868) runs selectClear only; the native -16 dies in the
      // state-2 key arm, but Approved ROP2-B04 makes that drawn cancel control
      // cancel the attempt the way the native timeout does.
      if (state.net.netState === 2) {
        if (secondaryCancelZoneAt(px, py) !== -1
          && applyRoP2Patch(ctx.policy, 'ROP2-B04', 'NetMenu_checkTouchPoint:state2-cancel-corner', { x: px, y: py })) {
          return netCancel();
        }
        return 'none';
      }
      if (secondaryCancelZoneAt(px, py) !== -1) { dismiss(); return 'dismiss'; }
      const zone = netPopupZoneAt(px, py, liveLcdOpt());
      if (zone === -1) return 'none';
      const cursorYes = state.net.askConn === 1;
      if ((zone === 'yes') !== cursorYes) {
        state.net.askConn = cursorYes ? 0 : 1;
        raise(`net-move:${state.net.askConn}`);
        return 'move';
      }
      return netResolve();
    }
    if (!state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
    // GameInfo/EAFrame register MainFrame_NullKey for every key AND point
    // handler (@0x380cc / @0x381a4): the boot splash eats all input.
    if (state.phase === 'gameinfo' || state.phase === 'logo') return 'swallow';
    if (state.phase === 'title') {
      // S07-V02: LoadFrame_setLoadWhat(5) @0x5b598 -> LoadFrame_SetElementFunc
      // @0x5b53c installs MainFrame_NullPoint until LoadFrame_Process @0x5b6f8.
      if (state.pendingToMenu) return 'swallow';
      const r = roP2TitleTap(state.title);
      state.title = r.state;
      state.drawTitle = { ...r.state };
      if (r.event === 'to-menu') {
        // Title_KeyPressed @0x385e4 (@0x3860c..0x38618) releases BGM 0 and
        // stages LoadFrame_setLoadWhat(5); MenuFrame opens on the next timerCB.
        state.pendingToMenu = true;
        callSeam(ctx.session, 'titleOnPhase', 'title-exit');
        return 'title-to-menu';
      }
      return `title-${TITLE_MOT_KEYS[state.title.mot]}`;
    }
    if (!deferred) {
      // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
      // changing point while pending signed X > 0.
      if (pendingPoint && pendingPoint.x > 0) {
        // Help reports the latched second tap as an inert 'none' (HelpMenu
        // ignores it until the scheduled draw tail); the other sub-menus keep
        // the explicit 'dropped' verdict.
        return state.phase === 'help' ? 'none' : 'dropped';
      }
      if (lx >= 0) {
        pendingPoint = { x: Math.round(lx), y: Math.round(ly) };
      }
      // NetMenu presses only PARK the point (MainFrame_setTouchPoint); the
      // element's checkTouchPoint runs after Render (@0x6bca0). OK/S23-19.
      if (state.phase === 'net' || state.phase === 'cash') return 'latched';
    }
    if (state.phase === 'menu') {
      const row = titleRowAt(lx, ly, liveLcdOpt());
      const verdict = roP2TapOutcome(row, state.cursor);
      if (verdict === 'move') { selectRow(row); raise(`move:${row}`); return 'move'; }
      if (verdict === 'activate') return menuActivate(row);
      return 'none';
    }
    if (state.phase === 'start') {
      // StartMenu_checkTouchPoint @0x73e54: MenuFrame_selectClear @0x73e5c
      // FIRST — a hit posts -16 through MainFrame_KeyPressed (@0x61cb8) and
      // StartMenu_KeyPressed @0x7510c answers MenuFrame_OnMsgOpen(0).
      if (secondaryCancelZoneAt(lx, ly) !== -1) { dismiss(); return 'dismiss'; }
      const row = startMenuRowAt(lx, ly, state.startSel, liveLcdPolicyOpt());
      const verdict = roP2TapOutcome(row, state.startSel);
      if (verdict === 'move') { state.startSel = row; raise(`start-move:${row}`); return 'move'; }
      if (verdict === 'activate') return startActivate(row);
      return 'none';
    }
    if (state.phase === 'resreq') {
      // ResReQ_checkTouchPoint @0x72b74: state 1 -> ANY tap is -5 (@0x72bb8).
      if (state.resreq.resState === 1) return resReqOk();
      // State 0: selectClear first (@0x72b98 -> -16 -> StartMenu_OnMsgOpen(0)),
      // then 예 / 아니오 two-tap on _isRestart (@0x72c24 / @0x72c84).
      if (secondaryCancelZoneAt(lx, ly) !== -1) { dismiss(); return 'dismiss'; }
      const zone = resReqZoneAt(lx, ly, liveLcdOpt());
      if (zone === -1) return 'none';
      const cursorYes = state.resreq.isRestart !== 0;
      if ((zone === 'yes') !== cursorYes) {
        state.resreq = { ...state.resreq, resState: 0, isRestart: zone === 'yes' ? 1 : 0 };
        raise(`resreq-move:${state.resreq.isRestart}`);
        return 'move';
      }
      return resReqOk();
    }
    if (state.phase === 'confirm') {
      // NewGame_checkTouchPoint @0x73ce8: selectClear FIRST (@0x73cf0). Its
      // -16 reaches NewGame_KeyPressed @0x75488, which ignores every key but
      // -5/'5' while the delete notice stands (_isFileDelete @0x754a0) and
      // otherwise closes to the start menu (@0x75600 StartMenu_OnMsgOpen(0)).
      if (secondaryCancelZoneAt(lx, ly) !== -1) {
        if (state.deleteNotice) return 'swallow';
        dismiss();
        return 'dismiss';
      }
      const hit = confirmRowAt(lx, ly, { deleteNotice: state.deleteNotice, ...liveLcdOpt() });
      if (state.deleteNotice) {
        // 0x754a8/0x755e4: the notice accepts ONLY its own OK zone and the
        // -5 it synthesises — acknowledging it resolves as YES (starts).
        if (hit === 'delete-ok') return confirmResolve(true);
        return 'swallow'; // the notice eats every other input
      }
      if (hit !== 0 && hit !== 1) return 'none';
      // MenuFrame_SelectTouchMenuList 0x61bfc two-tap rule: a tap on the
      // NON-cursor entry only moves the cursor; a tap on the cursor entry is
      // the native -5 and resolves. Entry 0 = '예' (yes), entry 1 = '아니오'
      // (no) — NewGame_Render 0x75650 t/T_SYS[0]/[1], not an assumption.
      if (hit !== state.confirmSel) {
        state.confirmSel = hit;
        raise(`confirm-move:${hit}`);
        return 'move';
      }
      return confirmResolve(hit === 0);
    }
    if (state.phase === 'help') {
      // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
      // overwriting any pending point whose X is positive.
      // Latch all screen points before hit testing (including misses).
      // HelpMenu_Render @0x485d8: draws before consuming at 0x4876c..88.
      if (pendingTouch && pendingTouch.x > 0) return 'none';
      pendingTouch = { x: Math.round(lx), y: Math.round(ly) };
      // HelpMenu_checkTouchPoint @0x45fc4 order: selectClear -> page text
      // (touchPageText @0x61e60) -> subtitle (KeyPressed(CLR) -> the menu)
      // -> 8 section tabs. The pressed point is only PARKED here: the native
      // HelpMenu_Render consumes it after drawing (0x4876c..88), so the
      // verdict below is returned for the host mirror but no state changes
      // until consumePendingTouch() (S08-10).
      if (secondaryCancelZoneAt(lx, ly) !== -1) return 'dismiss';
      if (titleHelpPageAt(lx, ly, liveLcdPolicyOpt()) !== -1) return 'help-page';
      if (secondarySubtitleAt(lx, ly)) return 'dismiss';
      const tab = helpTabAt(lx, ly);
      if (helpTabOutcome(tab, state.help.section).action === 'switch') return 'help-section';
      return 'none';
    }
    if (state.phase === 'net') return handleNetPointer(lx, ly);
    if (state.phase === 'cash') {
      if (state.cash.screen === 'pending' || state.cash.pendingSuccess?.touchOrigin) {
        // NetMenu state 2 @0x6a868 runs selectClear only, and its -16 dies in
        // the state-2 key arm @0x6cd78.
        return 'none';
      }
      if (state.cash.screen === 'success') {
        // NetMenu_checkTouchPoint @0x6a368 entries 37/38 (@0x6a424/@0x6a428)
        // branch directly to @0x6a654 (bypassing selectClear): every latched
        // point posts MainFrame_KeyPressed(-5), reopening the shop (@0x6d004).
        return handleKeyInner('OK');
      }
      // State 30 @0x6a778 / states 31-35 @0x6a574: selectClear first — its
      // -16 is the CLR key (state 35 -> 30, state 30 -> the menu).
      if (secondaryCancelZoneAt(lx, ly) !== -1) { dismiss(); return 'dismiss'; }
      if (state.cash.screen === 'shop') {
        // State 30 @0x6a778: the two 142x22 rows use the same two-tap rule
        // as the title lists. Owned rows cannot move the cursor
        // (NetMenu_KeyPressed @0x6ce90 guard mirrored on the touch arm).
        const live = liveLcd();
        const lcd = live
          ? { W: live.lcdW, H: live.lcdH, CX: live.lcdW >> 1, CY: live.lcdH >> 1 }
          : ROP2_TITLE_LCD;
        const row = cashShopRowAt(lx, ly, lcd);
        if (row >= 0 && state.cash.owned[row]) return 'none';
        const verdict = roP2TapOutcome(row, state.cash.shopSel);
        if (verdict === 'move') {
          state.cash.shopSel = row;
          raise(`cash-shop-move:${row}`);
          return 'move';
        }
        if (verdict === 'activate') return cashAttempt();
        return 'none';
      }
      // States 31-35 arm @0x6a574: two-tap on _isCashBuy.
      const zone = cashOfflineZoneAt(lx, ly, liveLcdPolicyOpt());
      if (zone === -1) return 'none';
      const cursorYes = state.cash.cashBuy === 1;
      if ((zone === 'yes') !== cursorYes) {
        state.cash.cashBuy = cursorYes ? 0 : 1;
        raise(`cash-move:${state.cash.cashBuy}`);
        return 'move';
      }
      return cashResolve();
    }
    if (state.phase === 'quit') {
      // QuitApp_checkTouchPoint @0x63138: selectClear first (@0x63140 — its
      // -16 reaches QuitApp_KeyPressed's CLR arm @0x63d08, the menu; NO
      // subtitle band — hasBackBand false), then the two zones two-tap on
      // _isQuitGame.
      if (secondaryCancelZoneAt(lx, ly) !== -1) { dismiss(); return 'dismiss'; }
      const tap = quitConfirmTapOutcome(lx, ly, state.quit.quitV);
      if (tap.action === 'select') {
        state.quit.quitV = tap.v;
        raise(`quit-move:${tap.v}`);
        return 'move';
      }
      if (tap.action === 'confirm') return quitResolve();
      return 'none';
    }
    return null;
  }

  function handleKeyInner(key) {
    function handleNetKey(netKey) {
      // Approved ROP2-B04: CLR cancels the ranking connect attempt (the native
      // state-2 key arm @0x6cd78 ignores it; the drawn cancel control is the
      // owner-approved exception) and lands on the native timeout screen.
      if (state.net.netState === 2) {
        if (netKey === 'CLR') {
          return applyRoP2Patch(ctx.policy, 'ROP2-B04', 'NetMenu_KeyPressed:state2-clr-cancel')
            ? netCancel()
            : 'none';
        }
        return 'none';
      }
      if (netKey === 'CLR') return dismiss() ? 'dismiss' : 'none';
      // NetMenu_KeyPressed states 0/1 (@0x6ceac): L/R toggle _isAskConn,
      // OK (-5) resolves, CLR leaves (via dismiss); up/down unmapped. The
      // state-2 arm (@0x6cd78) ignores every key code.
      if (netKey === 'left' || netKey === 'right') {
        state.net.askConn = state.net.askConn === 1 ? 0 : 1;
        raise(`net-move:${state.net.askConn}`);
        return 'move';
      }
      if (netKey === 'OK' || netKey === 'Enter') return netResolve();
      return 'none';
    }
    if (!state.mounted) return null;
    if (state.phase === 'gameinfo' || state.phase === 'logo') return 'none'; // MainFrame_NullKey
    if (state.phase === 'title' && state.pendingToMenu) return 'none'; // S07-V02: LoadFrame_SetElementFunc -> MainFrame_NullKey
    if (state.phase === 'net') return handleNetKey(key);
    if (key === 'CLR' && state.phase !== 'title') return dismiss() ? 'dismiss' : 'none'; // title CLR advances below (Title_KeyPressed ignores the code)
    if (state.phase === 'title' && key !== null && key !== undefined) {
      // Title_SetElementFunc @0x38548 installs Title_KeyPressed @0x385e4 as the
      // key handler for EVERY key; it never reads the code (arrows advance too).
      return handlePointer(120, 200);
    }
    if (state.phase === 'menu') {
      if (key === 'up' || key === 'down') {
        const n = ROP2_MAIN_MENU_ROWS.length;
        const next = (state.cursor + (key === 'up' ? -1 : 1) + n) % n;
        selectRow(next);
        raise(`move:${next}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') return menuActivate(state.cursor);
      return 'none';
    }
    if (state.phase === 'start') {
      if (key === 'up' || key === 'down') {
        // StartMenu_KeyPressed @0x750d8 -> MenuFrame_keyUpDown @0x616e0 ->
        // shiftRow @0x615d0 (no clamp: a phantom touch cursor 4/5 moves by
        // the same arithmetic as on the device).
        state.startSel = startMenuShiftRow(state.startSel, key);
        raise(`start-move:${state.startSel}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') return startActivate(state.startSel);
      return 'none';
    }
    if (state.phase === 'resreq') {
      // ResReQ_KeyPressed @0x752d4. State 1 answers ONLY -5/'5' (@0x75334).
      if (state.resreq.resState === 1) {
        return key === 'OK' || key === 'Enter' ? resReqOk() : 'none';
      }
      if (key === 'left' || key === 'right') {
        // -3/'4' and -4/'6' both toggle (@0x75384 rsbs -> _isRestart = !v).
        state.resreq = { ...state.resreq, resState: 0, isRestart: state.resreq.isRestart !== 0 ? 0 : 1 };
        raise(`resreq-move:${state.resreq.isRestart}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') return resReqOk();
      return 'none';
    }
    if (state.phase === 'confirm') {
      if (state.deleteNotice) {
        if (key === 'OK' || key === 'Enter') return confirmResolve(true); // 0x755e4: -5 starts the game
        return 'swallow';
      }
      if (key === 'left' || key === 'right') {
        // MenuFrame_keyLeftRight over the horizontal 2-entry list.
        state.confirmSel = state.confirmSel === 0 ? 1 : 0;
        raise(`confirm-move:${state.confirmSel}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') {
        // -5 -> selectNewGame(_newGameMenu[0]): cursor 0 = '예', cursor 1 = '아니오'.
        const sel = state.confirmSel ?? ROP2_CONFIRM_POPUP.defaultCursor[state.confirmKind] ?? 0;
        return confirmResolve(sel === 0);
      }
      return 'none';
    }
    if (state.phase === 'help') {
      // HelpMenu_KeyPressed @0x46370: L/R section, U/D page, CLR leave (CLR
      // is intercepted by dismiss() above — same target, the menu). The key
      // model takes native codes (menu.js owner translates the same way).
      const native = key === 'left' ? -3 : key === 'right' ? -4 : key === 'up' ? -1 : key === 'down' ? -2 : key;
      const out = helpKeyOutcome(native, state.help.section, state.help.page, helpMaxPage());
      if (out.action === 'cancel') { dismiss(); return 'dismiss'; }
      if (out.action === 'none') return 'none';
      if (out.action === 'section') { state.help.section = out.section; state.help.page = 0; }
      else state.help.page = out.page;
      raise(`help-${out.action}:${state.help.section},${state.help.page}`);
      return `help-${out.action}`;
    }
    if (state.phase === 'cash') {
      if (state.cash.screen === 'pending' || state.cash.pendingSuccess?.touchOrigin) return 'none'; // state 2 key arm @0x6cd78
      if (state.cash.screen === 'success') {
        // States 37/38 @0x6d004: -5/'5' -> NetMenu_OnStateMsgOpen(1,30)
        // (the shop, owned rows reloaded) -> NetMenu_SetElementFunc ->
        // MainFrame_ElementPointXY @0x5bec8 (clears pending point); CLR is ignored.
        if (key === 'OK' || key === 'Enter') {
          clearPendingTouchPoint();
          callSeam(ctx.session, 'titleLoadItemData'); // OnStateMsgOpen(1,30) @0x6c988
          const owned = cashOwned();
          state.cash = { screen: 'shop', shopSel: cashSelectUnowned(owned), cashBuy: 1, owned, pendingSuccess: null };
          raise('cash-shop');
          return 'cash-shop';
        }
        return 'none';
      }
      if (state.cash.screen === 'shop') {
        // NetMenu_KeyPressed state 30 @0x6ce58: vertical list, OK purchase;
        // up/down are refused while either ownership byte is set (0x6ce90).
        if (key === 'up' || key === 'down') {
          if (state.cash.owned[0] || state.cash.owned[1]) return 'none';
          state.cash.shopSel = state.cash.shopSel === 0 ? 1 : 0;
          raise(`cash-shop-move:${state.cash.shopSel}`);
          return 'move';
        }
        if (key === 'OK' || key === 'Enter') return cashAttempt();
        return 'none';
      }
      // NetMenu_KeyPressed states 31-35 (@0x6cd98): L/R toggle
      // _isCashBuy, OK (-5) resolves, CLR returns to the shop (dismiss).
      if (key === 'left' || key === 'right') {
        state.cash.cashBuy = state.cash.cashBuy === 1 ? 0 : 1;
        raise(`cash-move:${state.cash.cashBuy}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') return cashResolve();
      return 'none';
    }
    if (state.phase === 'quit') {
      // QuitApp_KeyPressed @0x63c9c: L/R toggle _isQuitGame, OK (-5)
      // resolves, CLR leaves (via dismiss); up/down unmapped.
      if (key === 'left' || key === 'right') {
        state.quit.quitV = state.quit.quitV === 1 ? 0 : 1;
        raise(`quit-move:${state.quit.quitV}`);
        return 'move';
      }
      if (key === 'OK' || key === 'Enter') return quitResolve();
      return 'none';
    }
    return null;
  }

  function dismissInner() {
    if (!state.mounted) return false;
    // The delete notice eats CLR: NewGame_KeyPressed @0x754a8 acts on -5/'5'
    // only while _isFileDelete stands.
    if (state.phase === 'confirm' && state.deleteNotice) return false;
    if (state.phase === 'confirm') {
      clearPendingTouchPoint();
      resetConfirmState(state);
      transitionBackToStartPhase(state, ctx, publish);
      raise('dismiss-confirm');
      return true;
    }
    if (state.phase === 'resreq') {
      // State 0 CLR -> StartMenu_OnMsgOpen(0) (@0x753a0); state 1 ignores it.
      if (state.resreq.resState !== 0) return false;
      clearPendingTouchPoint();
      transitionBackToStartPhase(state, ctx, publish);
      raise('dismiss-resreq');
      return true;
    }
    if (state.phase === 'start') {
      // StartMenu_KeyPressed CLR -> MenuFrame_OnMsgOpen(0): cursor kept AND
      // the motion walk re-runs (same as every other sub-surface close).
      backToMenu();
      raise('dismiss-start');
      return true;
    }
    if (state.phase === 'net' && state.net.netState === 2) return false; // state 2 swallows CLR (key arm @0x6cd78 ignores every code)
    if (state.phase === 'cash' && (state.cash.screen === 'pending' || state.cash.screen === 'success' || state.cash.pendingSuccess?.touchOrigin)) return false; // states 2/37/38 ignore CLR
    if (state.phase === 'cash' && state.cash.screen !== 'shop') {
      // States 31-35 CLR -> ChangeNetState(30) (@0x6d14c), staying in the NetMenu.
      state.cash.screen = 'shop';
      raise('dismiss-cash-confirm');
      return true;
    }
    if (state.phase === 'help' || state.phase === 'net' || state.phase === 'cash' || state.phase === 'quit') {
      // Native CLR on every title sub-surface -> MenuFrame_OnMsgOpen(0):
      // help (_bInGame==0 arm @0x464e4), net states 0/1 (ChangeMainMenuFrame
      // @0x6c694), quit (@0x63d08). Cash state 30 CLR closes to the menu;
      // states 31-35 were handled just above and return to state 30.
      if (state.phase === 'net') {
        frames.tickMs = ROP2_HOST_TICK_MS;
        networkCadence(false);
      }
      const from = state.phase;
      backToMenu();
      raise(`dismiss-${from}`);
      return true;
    }
    if (state.phase === 'menu') { return false; } // MenuFrame_KeyPressed @0x63980 swallows CLR (only -1/-2/-5/'2'/'5'/'8' act)
    if (state.phase === 'title') { return false; } // title keys (CLR included) advance via handleKey — nothing to dismiss
    return false;
  }

  function currentPlan() {
    const content = ctx.content?.() ?? null;
    const shownPhase = state.drawValid && state.paintPhase ? state.paintPhase : state.phase;
    if (shownPhase === 'gameinfo' || shownPhase === 'logo') {
      const logo = ctx.assets?.()?.banks?.[ROP2_BOOT_SPLASH.logo.bank]?.[ROP2_BOOT_SPLASH.logo.child];
      return describeRoP2BootSplashDraw({
        phase: shownPhase, ...(liveLcd() || {}),
        ...(logo && Number.isInteger(logo.height) ? { logoH: logo.height } : {}),
      });
    }
    if (shownPhase === 'title') {
      const title = state.drawValid && state.paintPhase === 'title' && state.paintTitle ? state.paintTitle : state.title;
      return describeRoP2TitleDraw(title, liveLcdPolicyOpt());
    }
    if (shownPhase === 'menu') {
      const rows = state.drawValid && state.paintPhase === 'menu' && state.paintRows ? state.paintRows : state.rows;
      return describeRoP2MainMenuDraw({
        backdropCell: 0, // drawBack 0x63a7c stores WITHOUT the +1 the title loop does
        rowMots: rows.map((r, i) => ROP2_MAIN_MENU_MOTION.actionFor(i, r.mot)),
        rowCells: rows.map((r) => r.cell),
      }, liveLcd() || {});
    }
    if (state.phase === 'start') {
      const texts = ROP2_START_MENU.labelIds.map((id) => bankText(content, 't/T_MAINM', id) ?? ROP2_START_MENU.targets[id]);
      // StartMenu_Render @0x73fa8 compares each row against the CURRENT
      // _iStartSel (input writes it), so a phantom cursor 4/5 leaves no row
      // highlighted on the very next frame.
      return describeRoP2StartMenuDraw({ sel: state.startSel, texts, subTitle: 0, subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt() });
    }
    if (state.phase === 'confirm') {
      const bodyId = ROP2_CONFIRM_POPUP.bodyIds[state.confirmKind];
      const bodyText = bankText(content, 't/T_MAINM', state.deleteNotice ? ROP2_CONFIRM_POPUP.deleteNoticeId : bodyId) ?? '';
      // Row labels (native Text(0,0)/(0,1); notice Text(0,16)); the fallback
      // strings are the decoded catalog values when content is not loaded.
      const rowLabels = state.deleteNotice
        ? [bankText(content, 't/T_SYS', ROP2_CONFIRM_POPUP.noticeLabel.id) ?? 'OK']
        : ROP2_CONFIRM_POPUP.rowLabels.ids.map((id, i) => bankText(content, 't/T_SYS', id) ?? (i === 0 ? '예' : '아니오'));
      return describeRoP2ConfirmDraw({
        sel: state.confirmSel ?? ROP2_CONFIRM_POPUP.defaultCursor[state.confirmKind],
        bodyText,
        deleteNotice: state.deleteNotice,
        subTitle: CONFIRM_SUBTITLE[state.confirmKind] ?? null,
        subCell: state.drawSubCell ?? state.subCell,
        rowLabels,
        infoLines: rop2ConfirmInfoLines(state.confirmInfo, content, { policy: titlePolicy(ctx) }), ...liveLcdOpt(), // NewGame_Render @0x7575c/@0x75830
      });
    }
    if (state.phase === 'help') {
      const laid = rop2HelpPageLines(content, state.help.section, state.help.page);
      return describeRoP2TitleHelpDraw({
        section: state.help.section,
        page: state.help.page,
        header: bankText(content, 't/T_HELP', 0) ?? '',
        lines: laid.lines,
        geom: ROP2_HELPMENU,
        special: { product: ROP2_HELP_PRODUCT, version: ROP2_HELP_VERSION },
        maxPage: laid.maxPage,
        subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt(),
      });
    }
    if (state.phase === 'net') {
      // State 0 consent T_MAINM[23] / state 1 retry T_MAINM[26] (setPopupMsg
      // bank 4 @0x6aa30/@0x6aa54); state 2 is the connecting screen
      // (Render @0x6c2a4: popup frame + SPR_CONN action-0 cell, no zones,
      // no subtitle). Row labels Text(0,0)/(0,1) with the decoded catalog
      // fallbacks when content is not loaded.
      if (state.net.netState === 2 || state.net.paintConn) {
        return describeRoP2NetConnectingDraw({ connCell: state.net.paintConn?.cell ?? state.net.connCell, ...liveLcdOpt() });
      }
      const bodyId = state.net.netState === 1 ? 26 : 23;
      return describeRoP2NetPopupDraw({
        netState: state.net.netState,
        askConn: state.net.askConn,
        bodyText: bankText(content, 't/T_MAINM', bodyId) ?? '',
        labels: [bankText(content, 't/T_SYS', 0) ?? '예', bankText(content, 't/T_SYS', 1) ?? '아니오'],
        subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt(),
      });
    }
    if (state.phase === 'cash') {
      if (state.cash.screen === 'pending') {
        // NetMenu Render state 2 @0x6c2a4: the shared connecting frame with
        // the cancel corner; enters from the final confirmation until the
        // shipped bridge's next-frame result (37/38).
        return describeRoP2NetConnectingDraw({ connCell: state.cash.pendingCell | 0, ...liveLcdOpt() });
      }
      if (state.cash.screen === 'success') {
        const item = state.cash.successItem === 1 ? 1 : 0;
        return describeRoP2CashSuccessDraw({
          item,
          name: bankText(content, 't/T_CASH', item) ?? '',
          lineText: bankText(content, 't/T_CASH', 9) ?? '',
          noteText: bankText(content, 't/T_CASH', 10) ?? '',
          subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt(),
        });
      }
      if (state.cash.screen === 'shop') {
        return describeRoP2CashShopDraw({
          sel: state.cash.shopSel,
          labels: [bankText(content, 't/T_CASH', 0) ?? '', bankText(content, 't/T_CASH', 1) ?? ''],
          price: bankText(content, 't/T_CASH', 2) ?? '',
          ownedLabel: bankText(content, 't/T_CASH', 3) ?? '',
          descriptions: [bankText(content, 't/T_CASH', 4) ?? '', bankText(content, 't/T_CASH', 5) ?? ''],
          owned: state.cash.owned ?? [false, false],
          subCell: state.drawSubCell ?? state.subCell,
          ...(liveLcd() || {}),
        });
      }
      // States 31/32 detail: row header + shared msg T_CASH[6] with
      // 예/아니오 (@0x6b4fc/@0x6b604). Confirms 33/34: msg T_CASH[7]/[8]
      // (@0x6b6a8/@0x6b730) with 확인/취소 (T_CASH[12]/[13]) on 33 and
      // *확인/취소 (T_CASH[28]/[13]) on 34. State-35 offline T_CASH[11]
      // with 예/아니오 (@0x6b788). Decoded catalog fallbacks when
      // content is not loaded.
      const yesNo = [bankText(content, 't/T_SYS', 0) ?? '예', bankText(content, 't/T_SYS', 1) ?? '아니오'];
      if (state.cash.screen === 'detail') {
        return describeRoP2CashDetailDraw({
          item: state.cash.shopSel,
          name: bankText(content, 't/T_CASH', state.cash.shopSel) ?? '',
          price: bankText(content, 't/T_CASH', 2) ?? '',
          msgText: bankText(content, 't/T_CASH', 6) ?? '',
          labels: yesNo,
          cashBuy: state.cash.cashBuy,
          subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt(),
        });
      }
      if (state.cash.screen === 'confirmA' || state.cash.screen === 'confirmB') {
        const variant = state.cash.screen === 'confirmA' ? 33 : 34;
        return describeRoP2CashConfirmDraw({
          variant,
          msgText: bankText(content, 't/T_CASH', variant === 33 ? 7 : 8) ?? '',
          labels: [
            bankText(content, 't/T_CASH', variant === 33 ? 12 : 28) ?? (variant === 33 ? '확인' : '*확인'),
            bankText(content, 't/T_CASH', 13) ?? '취소',
          ],
          cashBuy: state.cash.cashBuy,
          subCell: state.drawSubCell ?? state.subCell, ...liveLcdOpt(),
        });
      }
      return describeRoP2CashOfflineDraw({
        cashBuy: state.cash.cashBuy,
        bodyText: bankText(content, 't/T_CASH', 11) ?? '',
        labels: yesNo,
        subCell: state.drawSubCell ?? state.subCell,
        ...(liveLcd() || {}),
      });
    }
    if (state.phase === 'resreq') {
      // ResReQ_Render @0x74a34: T_MAINM[7] + 예/아니오 (state 0) or
      // T_MAINM[36] + 'OK' (state 1, Text(0,16) @0x74d48).
      const done = state.resreq.resState === 1;
      const frame = state.resreq.frame ?? 0;
      return describeRoP2ResReqDraw({
        resState: state.resreq.resState,
        isRestart: state.resreq.isRestart,
        bodyText: bankText(content, ROP2_RESREQ.bodyBank, done ? ROP2_RESREQ.bodyIds.done : ROP2_RESREQ.bodyIds.ask) ?? '',
        labels: done
          ? [bankText(content, 't/T_SYS', ROP2_RESREQ.okLabel.id) ?? 'OK']
          : [bankText(content, 't/T_SYS', 0) ?? '예', bankText(content, 't/T_SYS', 1) ?? '아니오'],
        subCell: state.drawSubCell ?? state.subCell,
        frame,
        penColor: state.resreq.penColor ?? '#ffffff',
        ...liveLcdPolicyOpt(),
      });
    }
    if (state.phase === 'quit') {
      // QuitApp question T_MAINM[37] (Text_getText(4,0x25) @0x6371c).
      return describeRoP2QuitAppDraw({
        quitV: state.quit.quitV,
        bodyText: bankText(content, 't/T_MAINM', 37) ?? '',
        labels: [bankText(content, 't/T_SYS', 0) ?? '예', bankText(content, 't/T_SYS', 1) ?? '아니오'], ...liveLcdOpt(),
      });
    }
    return null;
  }

  /** Consume a parked NetMenu point after the frame's draw (NetMenu_Render
   *  @0x6bca0 calls checkTouchPoint after all drawing). */
  function dispatchPendingPoint() {
    if (!pendingPoint || state.phase !== 'net' && state.phase !== 'cash') return null;
    const p = pendingPoint;
    pendingPoint = null;
    pendingTouch = null;
    const verdict = handlePointer(p.x, p.y, true);
    if (verdict && verdict !== 'none' && verdict !== 'latched') raise(`tap:${verdict}`);
    return verdict;
  }

  /** Stage the pre-input state the CURRENT frame must paint.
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
  function stageInputFramePlan() {
    if (!state.mounted || state.stagedInput) return false;
    state.stagedInput = {
      phase: state.phase,
      cursor: state.cursor,
      startSel: state.startSel,
      confirmSel: state.confirmSel,
      confirmKind: state.confirmKind,
      confirmInfo: state.confirmInfo,
      deleteNotice: state.deleteNotice,
      help: { ...state.help },
      quit: { ...state.quit },
      resreq: { ...state.resreq },
    };
    return true;
  }

  /** Drop a head-staged input snapshot: a root-menu cursor MOVE is applied by
   *  MenuFrame_checkTouchPoint at the render head and the same call then
   *  draws its rows (@0x63e50..@0x63f00), so the moved cursor IS this
   *  frame's picture (only an owner change keeps the old six-row frame). */
  function discardStagedFramePlan() {
    state.stagedInput = false;
  }

  /** NetMenu_HideNotify @0x6aae8 (installed by NetMenu_SetElementFunc
   *  @0x6c71c): while a request is outstanding (_bNetConnecting != 0) hiding
   *  the app runs Network_Error immediately. Ranking type 3 -> state 1;
   *  purchase / SMS type -> 35 / 23. The queued bridge result still lands on
   *  its next host frame (the native callback is not cancelled). */
  function netMenuHideNotify() {
    if (state.phase === 'net' && state.net.netState === 2) {
      state.net.dueFailure = false;
      state.net.netState = 1;
      state.net.paintConn = null;
      frames.tickMs = ROP2_HOST_TICK_MS;
      networkCadence(false);
      raise('net-hide');
      return 'net-fail';
    }
    if (state.phase === 'cash' && state.cash.screen === 'pending') {
      state.cash.screen = 'offline';
      state.cash.cashBuy = 0;
      frames.tickMs = ROP2_HOST_TICK_MS;
      networkCadence(false);
      raise('cash-hide');
      return 'cash-fail';
    }
    return null;
  }

  function resolveFramePlan({ includeStagedPlan = true } = {}) {
    // A head-staged input snapshot paints this frame with the PRE-input
    // owner/selection but the LIVE Process animation cells (drawRows /
    // drawSubCell), like the native Process-then-Render pair.
    const staged = state.stagedInput || null;
    if (staged) {
      if ('startSel' in staged) {
        const live = {
          phase: state.phase, cursor: state.cursor, startSel: state.startSel,
          confirmSel: state.confirmSel, confirmKind: state.confirmKind,
          confirmInfo: state.confirmInfo, deleteNotice: state.deleteNotice,
          help: state.help, quit: state.quit, resreq: state.resreq,
          drawValid: state.drawValid,
        };
        Object.assign(state, {
          phase: staged.phase, cursor: staged.cursor, startSel: staged.startSel,
          confirmSel: staged.confirmSel, confirmKind: staged.confirmKind,
          confirmInfo: staged.confirmInfo, deleteNotice: staged.deleteNotice,
          help: staged.help, quit: staged.quit, resreq: staged.resreq,
          drawValid: state.drawValid && state.paintPhase === staged.phase,
        });
        try { return { plan: currentPlan(), planPhase: staged.phase }; } finally { Object.assign(state, live); }
      }
      const livePhase = state.phase;
      const liveCursor = state.cursor;
      const liveDrawValid = state.drawValid;
      state.phase = staged.phase;
      state.cursor = staged.cursor;
      state.drawValid = Boolean(staged.usePaintRows && state.paintPhase === staged.phase);
      try { return { plan: currentPlan(), planPhase: staged.phase }; } finally {
        state.phase = livePhase;
        state.cursor = liveCursor;
        state.drawValid = liveDrawValid;
      }
    }
    return {
      plan: (includeStagedPlan ? state.stagedPlan : null) ?? currentPlan(),
      planPhase: includeStagedPlan ? (state.stagedPhase ?? null) : null,
    };
  }

  function paint({ scheduled = true } = {}) {
    if ((!state.mounted && !state.stagedInput) || !ctx.ctx) return null;
    const { plan, planPhase } = resolveFramePlan();
    if (scheduled) {
      state.stagedPlan = null;
      state.stagedPhase = null;
      state.stagedInput = false;
      if (ctx && typeof ctx === 'object') ctx.collectionActivationPending = false;
    }
    if (!plan) return null;
    const assets = ctx.assets?.() ?? null;
    if (!assets) { publish('rop2TitleArt', 'pending'); return null; }
    try {
      // Start/confirm/help/net/cash/quit are native submenu frames: drawBack
      // + rows + cancel repaint EVERY frame (StartMenu_Render @0x73f68 /
      // NewGame_Render @0x75650 / HelpMenu_Render @0x485d8 / NetMenu_Render
      // @0x6b9e0 / QuitApp_Render @0x636c0) so no depth ghosts. Title/menu
      // phases are self-complete (clear + sprites) and paint alone.
      const shownPhase = planPhase ?? (state.drawValid && state.paintPhase ? state.paintPhase : state.phase);
      const subMenu = SUB_MENU_PHASES.has(shownPhase);
      // GameMenu_drawBack @0x47fd4 opens with MenuFrame_drawBack (@0x48378,
      // _bInGame == 0): the black clear + the s/SPR_TITLE action-3 backdrop
      // repaint under the blend EVERY frame — a sub-menu never blends over
      // its own previous frame (the pump paints at display rate: without
      // this base the 50 % blend and the 10 % scanline passes accumulated to
      // a flat green with white lines within a second).
      if (subMenu) paintRoP2TitlePlan(ctx.ctx, describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, liveLcd() || {}), assets);
      const backdrop = subMenu ? paintRoP2HostBackdrop(ctx.ctx, assets) : null;
      if (backdrop) publish('rop2TitleBack', `${backdrop.sweepY}/${backdrop.lineFrm}`); // the drawBack globals as painted (headless watches the sweep move)
      const audit = paintRoP2TitlePlan(ctx.ctx, plan, assets);
      let paintedPen = null;
      if (shownPhase === 'confirm' && plan.kind === 'rop2-confirm') {
        paintedPen = plan.deleteNotice ? '#ffffff' : (plan.sel === 0 ? '#4c4c4c' : '#ffffff');
      } else if (shownPhase === 'resreq' && plan.kind === 'rop2-resreq') {
        if (plan.resState === 0) {
          paintedPen = plan.isRestart === 1 ? '#4c4c4c' : '#ffffff';
        } else if (plan.resState === 1) {
          paintedPen = '#ffffff';
          if (state.phase === 'resreq' && state.resreq.resState === 1) {
            state.resreq.frame = (state.resreq.frame ?? 0) + 1;
          }
        }
      } else {
        for (let i = (plan.draws?.length ?? 0) - 1; i >= 0; i -= 1) {
          const d = plan.draws[i];
          if (d?.kind === 'text' && typeof d.color === 'string') {
            paintedPen = d.color;
            break;
          }
        }
      }
      if (paintedPen !== null) {
        hfPen.color = paintedPen;
        if (state.phase === 'resreq') state.resreq.penColor = paintedPen;
      }
      resetTitleBoundaryPen(hfPen, titlePolicy(ctx), 'TitleAdapter_paint:reset-font-pen');
      // GameMenu_drawCancel closes every sub-menu frame EXCEPT the two
      // notice arms that branch past it: NewGame_Render's delete-notice arm
      // (@0x75a0c..0x75a88 rejoins at @0x759f4, after the @0x759f0 call) and
      // ResReQ_Render state 1 (@0x74c54..0x74d6c, the call sits @0x74c3c).
      const noCancel = (shownPhase === 'confirm' && Boolean(plan.deleteNotice))
        || (shownPhase === 'resreq' && plan.resState === 1)
        || (shownPhase === 'cash' && plan.kind === 'rop2-cash-success'); // 0x6b304 tail has no drawCancel
      const cancel = subMenu && !noCancel ? paintRoP2HostCancel(ctx.ctx, assets) : null;
      const composed = { ...audit, notes: plan.notes ?? [], backdrop, cancel };
      dispatchPendingPoint(); // touch dispatch is the LAST step of the native Render
      if (scheduled && shownPhase === 'help') consumePendingTouch();
      // MainFrame_setTouchPoint's pending point is cleared on the frame advance
      // (MainFrame_initTouchPoint @0x5be94 via ElementPointXY @0x5becc); the
      // scheduled owner draw is that frame boundary for the title adapter.
      if (scheduled) pendingPoint = null;
      publish('rop2TitleArt', 'ready'); // the only success path: without this the boot-time 'pending' sticks forever
      publish('rop2TitlePaint', jsonCap(composed, 4000));
      state.net.paintConn = null; // draw-then-increment: the connecting frame is consumed
      publish('rop2TitleMot', TITLE_MOT_KEYS[state.title.mot] ?? '');
      publish('rop2TitleSel', selMirror());
      if (!state.seamBlocked) publish('rop2TitleError', ''); // never wipe a latched refusal
      return composed;
    } catch (error) {
      publish('rop2TitleError', String(error?.message ?? error));
      return null;
    }
  }

  /** Input-visible state the draw snapshot represents. MenuFrame_KeyPressed
   *  @0x63980 returns immediately for an inert code ('#' 0x23) and Title's
   *  point handler only stores a point, so an input that changes no state
   *  must not drop the draw-before-advance snapshot (mid-pulse cell 5 would
   *  otherwise be replaced by the next Process state one slice early). */
  function inputDrawToken() {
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

  function handlePointer(lx, ly, deferred = false) {
    const before = inputDrawToken();
    const verdict = handlePointerInner(lx, ly, deferred);
    if (verdict !== null && inputDrawToken() !== before) {
      if (!deferred) {
        state.stagedPlan = null;
        state.stagedPhase = null;
      }
      invalidateDraw();
    }
    return verdict;
  }

  /** Sub-menu Render tail touch consumer (StartMenu_Render @0x74078..@0x74080,
   *  NewGame_Render @0x759f4..@0x75a00, ResReQ_Render @0x74d6c..@0x74d80,
   *  HelpMenu_Render @0x4876c..@0x48788, NetMenu_Render @0x6bca0,
   *  QuitApp_Render @0x63880..@0x63888): runs AFTER the owner's scheduled
   *  drawBack + drawSubMenuTitle + body/cancel paint, so the newly installed
   *  owner starts on the next timerCB without stealing or freezing the
   *  rendered owner's clocks. */
  function consumeRenderTailTouch(lx, ly) {
    if (!state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
    const before = inputDrawToken();
    let verdict;
    if (state.phase === 'help') {
      pendingTouch = { x: Math.round(lx), y: Math.round(ly) };
      verdict = consumePendingTouch();
    } else if (state.phase === 'net' || state.phase === 'cash') {
      verdict = handlePointerInner(lx, ly, true);
      if (verdict && verdict !== 'none' && verdict !== 'latched') raise(`tap:${verdict}`);
    } else {
      verdict = handlePointerInner(lx, ly, true);
    }
    if (verdict !== null && inputDrawToken() !== before) {
      state.stagedPlan = null;
      state.stagedPhase = null;
      invalidateDraw();
      if (state.mounted) publish('rop2TitleSel', selMirror());
    }
    return verdict;
  }

  function handleKey(key) {
    const before = inputDrawToken();
    const verdict = handleKeyInner(key);
    if (verdict !== null && inputDrawToken() !== before) {
      state.stagedPlan = null;
      state.stagedPhase = null;
      invalidateDraw();
    }
    return verdict;
  }

  function dismiss() {
    const before = inputDrawToken();
    const verdict = dismissInner();
    if (inputDrawToken() !== before) {
      state.stagedPlan = null;
      state.stagedPhase = null;
      invalidateDraw();
      if (state.mounted) publish('rop2TitleSel', selMirror());
    }
    return verdict;
  }

  return Object.freeze({
    surface: 'title',
    /** `{ splash: true }` = the APP-START mount (onStartApp @0x2e6f4 ->
     *  GameInfo_Initialize): the rating notice and the publisher logo run
     *  before the title. Every later (re)mount — quit-to-title, a refused
     *  run start — is a MenuFrame/Title re-entry and never replays them. */
    mount(opts = {}) {
      if (opts && opts.splash === true) {
        state.phase = 'gameinfo';
        state.splashFrame = 0;
      }
      if (opts && opts.resetCursor === true) {
        // NetMenu_clearKey @0x6c918: MenuFrame_OnMsgOpen(1) initializes cursor 0.
        state.cursor = 0;
      }
      if (state.phase === 'exited') {
        state.phase = 'title';
        state.title = changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.idle);
      }
      state.mounted = true;
      state.drawTitle = { ...state.title };
      state.pendingToMenu = false;
      state.titleBgmLatched = true;
      if (state.phase === 'menu') state.menuBgmLatched = false;
      pendingPoint = null;
    pendingTouch = null;
      state.stagedPlan = null;
      state.stagedPhase = null;
      state.stagedInput = false;
      if (ctx && typeof ctx === 'object') ctx.collectionActivationPending = false;
      state.drawStartSel = state.startSel;
      syncSubCell();
      resetRowMotions(); // a (re)mount is MenuFrame_OnMsgOpen: the walk runs (boot: harmless, rows unused in phase 'title')
      invalidateDraw();
      publish('rop2TitlePhase', state.phase);
      publish('rop2TitleSel', selMirror());
      if (opts && opts.skipPhaseAudio === true) {
        callSeam(ctx.session, 'titleOnPhase', state.phase, { skipPhaseAudio: true });
      } else {
        callSeam(ctx.session, 'titleOnPhase', state.phase); // the TRUE phase (boot 'title' latches the BGM; overlay/quit remounts say 'menu'/'start', never a stale 'title')
      }
      return true;
    },
    tick(dtMs, _globalFrame, opts = null) {
      if (!state.mounted && !(state.stagedInput && state.stagedInput.phase === 'menu')) return 0;
      // S07-11: Collection_SetElementFunc @0x72f98 replaces the MainFrame
      // render/process callbacks (StartMenu_Render/Process stop running)
      // while the hub owns the screen. The host keeps the adapter mounted
      // under the hub, so freeze its frame clock and Process walk here; the
      // hub is the single owner that advances the shared drawBack/subtitle
      // state (one step per admitted slice).
      if (ctx.collectionMounted === true && !state.stagedInput) return 0;
      // S23-20: ONE _cSprMSubTitle+0x40 byte per process. Another owner (the
      // Collection hub / OptMenu overlay) may have advanced it while this
      // adapter was unmounted; pick that value up before this frame's step
      // WITHOUT disturbing the draw-before-advance snapshot of the frame.
      state.subCell = subPhase.cell | 0;
      // S18-17: Network_Connect @0x6a000 selects the 5 FPS (200 ms) net
      // cadence while connecting; Network_Close/Error @0x693dc restores the 50 ms menu cadence.
      // S07-10: Cash purchase pending (NetMenu state 2 via Network_Cash_Use @0x6a2a4) also runs at 200 ms.
      const netConnecting = (state.phase === 'net' && state.net.netState === 2)
        || (state.phase === 'cash' && state.cash.screen === 'pending');
      const livePeriod = netConnecting ? 200 : (typeof ctx.gameplayCadence === 'function'
        ? ctx.gameplayCadence()
        : (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0 && ctx.gameTickMs !== 50
          ? ctx.gameTickMs
          : getRoP2FrameSliceMs()));
      const customCadence = livePeriod !== 50;
      const prevTickMs = frames.tickMs;
      if (customCadence) frames.tickMs = livePeriod;
      const collectionOwns = !!(ctx && ctx.collectionMounted) && !state.stagedInput;
      let ran = 0;
      try {
        ran = frames.advance(dtMs, (frameIndex) => {
        state.stagedPlan = null;
        state.stagedPhase = null;
        if (state.phase !== 'net' && state.phase !== 'cash') pendingPoint = null;
        // GameMenu_drawBack runs once per frame under every sub-menu phase
        // and steps its globals (the _iSlowLineY sweep, the _iLineFrm wave,
        // the flicker frame word) — cash and quit included (their Renders
        // call drawBack; quit skips the subtitle strip, cash draws it).
        if (SUB_MENU_PHASES.has(state.phase) && !collectionOwns) rop2DrawBackStep(ROP2_DRAW_BACK, undefined, currentGlobalFrame());
        if (state.phase === 'gameinfo' || state.phase === 'logo') {
          // The native timer starts only after GameInfo_Initialize loaded its
          // art, so frame 1 is always drawn: the splash clock waits while the
          // host art is still pending (never burns undrawn frames).
          if (ctx.assets && !ctx.assets()) return;
          state.splashFrame += 1;
          const s = ROP2_BOOT_SPLASH;
          if (state.splashFrame <= s.gameInfoFrames) return; // GameInfo counter 1..71
          if (state.splashFrame <= s.gameInfoFrames + s.logoFrames) {
            if (state.phase !== 'logo') {
              state.phase = 'logo'; // LoadFrame lw1 -> EAFrame_SetElementFunc (counter 0)
              publish('rop2TitlePhase', 'logo');
              callSeam(ctx.session, 'titleOnPhase', 'logo');
            } else if (state.splashFrame === s.gameInfoFrames + s.logoFrames) {
              // EAFrame_Render paints the logo frame and only then tails to
              // EAFrame_Finalize @0x38d8c, which stores 0 to MainFrame[0]
              // (@0x38c98-@0x38ca0) during THIS render frame. The next
              // timerCB's MainFrame_Process steps 0 -> 1 before
              // Title_Render, so the first title paint reads counter 1.
              callSeam(ctx.session, 'resetMainFrame');
            }
            return;
          }
          // EAFrame_Finalize -> setLoadWhat(2) -> Title_SetElementFunc: the
          // MainFrame counter restarts (0 @0x38ca0), so the title's first
          // frame is counter 1 (odd: no cell advance, @0x38718) and
          // Title_Render latches the title BGM on it (@0x387e0). The reset
          // already landed on the last logo render (above); this slice's
          // slice-head MainFrame_Process is the 0 -> 1 step.
          state.phase = 'title';
          state.title = changeRoP2TitleMot({}, ROP2_TITLE_MOTIONS.intro);
          state.drawTitle = { ...state.title };
          state.titleBase = frameIndex - 1;
          state.titleBgmLatched = true;
          publish('rop2TitlePhase', 'title');
          callSeam(ctx.session, 'titleOnPhase', 'title');
        }
        if (state.phase === 'title') {
          if (state.pendingToMenu) {
            state.pendingToMenu = false;
            // S07-V01: LoadFrame_Process @0x5b6f8 (loadWhat 5) runs
            // LoadFrame_Finalize @0x5b6d8 -> MenuFrame_OnMsgOpen(1) @0x63bb0,
            // and timerCB @0x68c84 immediately runs MenuFrame_Render @0x63e24
            // in this same callback (presenting the main menu, never a stale
            // title snapshot).
            toMenu();
            if (!state.menuBgmLatched) {
              state.menuBgmLatched = true;
              callSeam(ctx.session, 'titleOnPhase', 'menu-render');
            }
            state.paintRows = state.rows.map((r) => ({ mot: r.mot, cell: r.cell }));
            state.paintPhase = 'menu';
            state.drawValid = true;
            return;
          }
          if (!state.titleBgmLatched) {
            // S07-11: Title_ShowNotify @0x3808c clears MainFrame+0x58 = 0;
            // Title_Render @0x38648..@0x38658 -> @0x387dc..@0x387ec calls
            // SM_PlayBg(1) and sets MainFrame+0x58 = 1 on the next scheduled frame.
            state.titleBgmLatched = true;
            callSeam(ctx.session, 'titleOnPhase', 'title-render');
          }
          // Title_Render @0x386cc draws the CURRENT cell, @0x386d4 stores the
          // returned cell, and only then @0x38718-0x3873c applies the even
          // MainFrame increment / intro/exit handoff. Present the pre-step
          // state for this frame; the post-step state is next frame's draw.
          const presented = { ...state.title };
          const stepped = stepRoP2Title(state.title, frameIndex - state.titleBase);
          state.title = stepped.state;
          state.paintPhase = 'title';
          state.paintTitle = presented;
          state.drawValid = true;
          if (stepped.event === 'to-menu') {
            state.pendingToMenu = true; // S07-02: paint the exit frame first
            // S07-03: Title_Render @0x38758..0x38778 -> @0x389d8 calls
            // SM_ReleaseBgSnd @0x714cc in this same final exit Render before
            // LoadFrame_setLoadWhat(5) @0x389e0.
            callSeam(ctx.session, 'titleOnPhase', 'title-exit');
          }
        } else if (state.phase === 'menu') {
          // timerCB @0x68c80 MainFrame_Process -> MenuFrame_Process @0x61198
          // runs BEFORE MainFrame_Render @0x68c84 -> MenuFrame_Render @0x63e24.
          // MenuFrame_Render checks MainFrame+0x58 (@0x63e2c..0x63e40 ->
          // @0x63fac..0x63fbc SM_PlayBg(1)) FIRST, then _tPoint (@0x63e44/
          // @0x63fa4 -> MenuFrame_checkTouchPoint @0x63244), and still draws
          // MenuFrame_drawBack + all six MAIN rows (@0x63fa8 -> @0x63e50..@0x63f9c),
          // never running the newly installed sub-menu's drawBack or
          // drawSubMenuTitle on this callback.
          stepMenuFrameProcess(frameIndex);
          if (!state.menuBgmLatched) {
            state.menuBgmLatched = true;
            callSeam(ctx.session, 'titleOnPhase', 'menu-render');
          }
          const prevCursor = state.cursor;
          if (typeof ctx.onMenuFrameRenderHead === 'function') ctx.onMenuFrameRenderHead();
          if (!state.mounted || state.phase !== 'menu') {
            stepMenuFrameRender(frameIndex);
            state.drawValid = false;
            state.stagedInput = { phase: 'menu', cursor: prevCursor, usePaintRows: true };
            return;
          }
          stepMenuFrameRender(frameIndex);
        } else if (state.phase === 'start' || state.phase === 'confirm' || state.phase === 'resreq'
          || state.phase === 'help'
          || state.phase === 'net' || state.phase === 'cash') {
          // The phases whose Render calls drawSubMenuTitle step the strip
          // cell (+1 every frame @0x46eac; wrap matches the native
          // store-returned+1 cycle — overruns draw cell 0). Cash states
          // 30-35 draw subtitle 10 (drawCash @0x6b164 runs before the
          // state switch); quit draws no strip, and neither does the
          // state-2 connecting screen (Render @0x6c2a4 never calls
          // drawSubMenuTitle), so the cell freezes while it shows.
          if (!(state.phase === 'net' && state.net.netState === 2) && !(state.phase === 'cash' && state.cash.screen === 'pending') && !collectionOwns) {
            stepSubCell();
          }
        }
        // S18-17: NetMenu_Render state 2 (@0x6c2a4) draws the current
        // SPR_CONN cell and increments it after the draw (@0x6c31c), while
        // Network_CheckConnTime @0x6978c samples the wall clock and only
        // errors when elapsed > 60000 ms (strict, 0x69808-0x69814); the
        // timeout invocation still paints the connecting branch and the next
        // frame paints the retry popup (state 1). The retry attempt keeps the
        // sprite cell from the previous attempt.
        // ORIGINAL-BUG P2-S18-17: the shipped bridge returns -1 for the radio check but the connect callback ignores it, so the game sits on the connecting screen for 60 s before retrying
        if (state.phase === 'net' && state.net.netState === 2) {
          // Network_CheckConnTime @0x6978c runs at the state-2 Render head
          // (0x6c2a4) and Network_Error switches to state 1; the arm still
          // draws the CURRENT SPR_CONN cell and increments +0x40 afterwards
          // (0x6c2f0/0x6c31c). 5 FPS = 200 ms per advance (@0x68b58).
          const tickMs = frames.tickMs;
          // Network_CheckConnTime @0x6978c: elapsed = MC_knlCurrentTime -
          // _iNetConTime (@0x697ac-@0x697bc), strict > 60000 ms
          // (@0x69808-@0x69814). Wall time, never the rendered-frame count.
          state.net.connElapsedMs = Math.max(0, nowMs() - state.net.connStartMs);
          // The SPR_CONN cell still advances once per admitted 5 FPS render
          // (NetMenu_Render @0x6c2a4/@0x6c31c), not once per elapsed wall step.
          state.net.connAccumMs += tickMs;
          state.net.drawConnCell = state.net.connCell;
          state.net.paintConn = { cell: state.net.drawConnCell };
          while (state.net.connAccumMs >= ROP2_NET_CONNECTING.frameMs) {
            state.net.connAccumMs -= ROP2_NET_CONNECTING.frameMs;
            state.net.connCell = (state.net.connCell + 1) % ROP2_NET_CONNECTING.cells;
          }
          if (state.net.connElapsedMs > ROP2_NET_CONNECTING.offlineTimeoutMs) {
            state.net.netState = 1;
            frames.tickMs = ROP2_HOST_TICK_MS;
            networkCadence(false);
            raise('net-timeout');
          }
        }
        if (state.phase === 'cash' && state.cash.screen === 'pending') {
          // NetMenu_Render state 2 (@0x6c2a4 -> @0x6c2f0..0x6c320): draws the
          // current SPR_CONN cell and increments _cSprConn+0x40 afterwards.
          state.cash.pendingCell = state.net.connCell | 0;
          state.net.connCell = (state.net.connCell + 1) % ROP2_NET_CONNECTING.cells;
        }
        if (pendingPoint) {
          if (!state.stagedInput) {
            state.stagedPlan = currentPlan();
            state.stagedPhase = state.phase;
          }
          dispatchPendingPoint();
        }
      });
    } finally {
      const stillNetConnecting = (state.phase === 'net' && state.net.netState === 2)
        || (state.phase === 'cash' && state.cash.screen === 'pending');
      if (netConnecting && !stillNetConnecting) {
        frames.tickMs = ROP2_HOST_TICK_MS;
      } else if (!netConnecting && stillNetConnecting) {
        frames.tickMs = 200;
      } else if (customCadence) {
        frames.tickMs = prevTickMs;
      }
    }
      if (!opts?.deferBridgeTail) {
        if (ran > 0 && state.phase === 'cash' && state.cash.pendingSuccess && !state.stagedPlan) {
          state.stagedPlan = currentPlan();
          state.stagedPhase = state.phase;
        }
        flushHostFrameTail();
      }
      return ran;
    },
    flushHostFrameTail,
    paint,
    /** GameMenu_drawBack's title arm (@0x48378 -> MenuFrame_drawBack
     *  @0x639f8): the fresh backdrop a title sub-surface OWNED BY THE HOST
     *  (the OptMenu overlay, the Collection hub) paints under its chrome
     *  every frame. Deliberately not mounted-gated: those surfaces unmount
     *  this adapter while they own input. Returns false (paints nothing)
     *  while the title art is pending or the plan refuses. */
    paintMenuFrameBack() {
      if (!ctx.ctx) return false;
      const assets = ctx.assets?.() ?? null;
      if (!assets) return false;
      try {
        paintRoP2TitlePlan(ctx.ctx, describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, liveLcd() || {}), assets);
        return true;
      } catch (error) {
        publish('rop2TitleError', String(error?.message ?? error));
        return false;
      }
    },
    handlePointer,
    consumeRenderTailTouch,
    handleClientPointer: clientPointer(ctx, handlePointer),
    /** Host frame-head seam: capture the plan the point-consuming frame must
     *  paint before the point is dispatched (see stageInputFramePlan). */
    stageInputFramePlan,
    discardStagedFramePlan,
    hasStagedInput() { return Boolean(state.stagedInput); },
    /** Observation seam (same shape as the in-game menu): the MainFrame
     *  single pending point, or null once a Render tail consumed it. */
    getTouchPoint() { return pendingPoint ? { ...pendingPoint } : null; },
    handleKey,
    dismiss,
    /** S18-17: NetMenu_HideNotify @0x6aae8 — an outstanding attempt with no
     *  connected server goes straight to Network_Error on hide (state 1 for
     *  ranking, 23 for SMS); the 5 FPS net cadence returns to the menu rate. */
    networkHide() {
      if (state.phase === 'net' && state.net.netState === 2) state.net.paintConn = null;
      return netMenuHideNotify() !== null;
    },
    /** NetMenu_HideNotify @0x6aae8 (S23-11's name for the same owner):
     *  ranking type 3 -> state 1, purchase type 1 -> state 35 (Network_Error
     *  @0x6941c/0x69438), SMS type 0 -> state 23. */
    hideNotify() { return netMenuHideNotify(); },
    /** Title_ShowNotify @0x3808c: clears MainFrame+0x58 = 0 (@0x38098) without
     *  calling SM_PlayBg, so the next scheduled Title_Render @0x387dc replays BGM 0. */
    showNotify() {
      if (state.mounted && state.phase === 'title' && !state.pendingToMenu) {
        state.titleBgmLatched = false;
        return 'title-show';
      }
      return null;
    },
    unmount({ keepStaged = false } = {}) {
      clearPendingTouchPoint();
      if (state.phase === 'cash' && state.cash.screen === 'pending') {
        frames.tickMs = ROP2_HOST_TICK_MS;
        networkCadence(false);
      }
      state.mounted = false;
      if (!keepStaged) {
        state.stagedPlan = null;
        state.stagedPhase = null;
        state.stagedInput = false;
        if (ctx && typeof ctx === 'object') ctx.collectionActivationPending = false;
      }
      invalidateDraw();
      publish('rop2TitlePhase', 'unmounted');
      return true;
    },
    status() {
      return {
        mounted: state.mounted, phase: state.phase, splashFrame: state.splashFrame,
        mot: TITLE_MOT_KEYS[state.title.mot], cell: state.title.cell,
        cursor: state.cursor, startSel: state.startSel,
        subCell: subPhase.cell | 0, // the shared byte another owner may have advanced
        confirmKind: state.confirmKind, confirmSel: state.confirmSel,
        help: { ...state.help }, net: { ...state.net }, cash: { ...state.cash }, quit: { ...state.quit },
        resreq: { ...state.resreq },
        deleteNotice: state.deleteNotice, seamBlocked: state.seamBlocked,
        frames: frames.frames, lastEvent: state.lastEvent,
      };
    },
    // Pure-state mirror for a headless harness (no ctx needed):
    plan: () => resolveFramePlan({ includeStagedPlan: false }).plan,
    showDeleteNotice() { if (state.phase === 'confirm') { state.deleteNotice = true; invalidateDraw(); } return state.deleteNotice; },
  });
}
