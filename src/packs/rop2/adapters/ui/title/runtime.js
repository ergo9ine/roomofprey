// @ts-check
/* Rop2 title adapter — runtime module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION, ROP2_SUBTITLE, ROP2_TITLE_MOTIONS, changeRoP2TitleMot } from '../../../presentation/render/title.js';
import { makeFrameClock } from '../../../../../platform/primitives/frame-clock.js';
import { makePublisher } from '../../../../../platform/shell/surface-contract.js';
import { rop2InitTouchPoint } from '../../../presentation/ui/key-latch.js';
import { titleCallSeam, EMPTY_LCD_OPT, titlePolicy, resolveTitleAdapterLcd } from './shared.js';

/**
 * @typedef {any} Rop2TitleCtx
 * @typedef {any} Rop2TitleRuntime
 * @typedef {{ cell: number }} Rop2SubTitlePhase
 */

/**
 * @param {Rop2SubTitlePhase} subPhase
 * @param {any} hfPen
 * @returns {any}
 */
export function createInitialTitleState(subPhase, hfPen) {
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
 * @param {Rop2TitleCtx} ctx
 * @returns {Rop2TitleRuntime}
 */
export function createTitleRuntime(ctx) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function clearStagedFrameState(t) {
  t.state.stagedPlan = null;
  t.state.stagedSelSnapshot = null;
  t.state.stagedPhase = null;
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function clearStagedInputFlags(t) {
  t.state.stagedInput = false;
  if (t.ctx && typeof t.ctx === 'object') t.ctx.collectionActivationPending = false;
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function clearPendingTouchPoint(t) {
  t.pendingPoint = null;
  t.pendingTouch = null;
  if (t.ctx.keyLatch) rop2InitTouchPoint(t.ctx.keyLatch);
  try { t.ctx.onClearTouchPoint?.(); } catch { /* expected: host touch-point clear is best-effort */ }
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {number}
 */
export function currentGlobalFrame(t) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function invalidateDraw(t) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function liveLcd(t) {
  return resolveTitleAdapterLcd(t.ctx);
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function liveLcdOpt(t) {
  return resolveTitleAdapterLcd(t.ctx) || EMPTY_LCD_OPT;
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function liveLcdPolicyOpt(t) {
  const lcd = resolveTitleAdapterLcd(t.ctx);
  const policy = titlePolicy(t.ctx);
  return lcd ? { ...lcd, policy } : { policy };
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} event
 * @returns {void}
 */
export function raiseTitleEvent(t, event) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {void}
 */
export function stepMenuFrameProcess(t, frameIndex) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {void}
 */
export function stepMenuFrameRender(t, frameIndex) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} row
 * @returns {void}
 */
export function selectTitleMenuRow(t, row) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function resetMenuRowMotions(t) {
  t.state.rows = ROP2_MAIN_MENU_ROWS.map((unused, i) => ({
    mot: i === t.state.cursor ? ROP2_MAIN_MENU_MOTION.selectedStatic : ROP2_MAIN_MENU_MOTION.unselectedStatic,
    cell: 0, pulseAt: i === t.state.cursor ? t.frames.frames : null,
  }));
  t.state.drawRows = t.state.rows.map((/** @type {any} */ r) => ({ ...r }));
}

/* Pull the shared M_SUB frame into the adapter snapshot. */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function syncSubCell(t) {
  t.state.subCell = t.subPhase.cell | 0;
  t.state.drawSubCell = t.state.subCell;
}

/* Advance the ONE shared M_SUB frame byte (drawSubMenuTitle @0x46eac). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function stepSubCell(t) {
  t.state.drawSubCell = t.state.subCell;
  t.state.subCell = (t.state.subCell + 1) % ROP2_SUBTITLE.cells;
  t.subPhase.cell = t.state.subCell;
}

/* Item ownership for the t.state-30 shop: items 130/131 in the saved bag
 *  (Item_haveItem @0x57178 read by NetMenu_OnStateMsgOpen @0x6c9ac/0x6c9c4). */
/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean[]}
 */
export function readCashOwned(t) {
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
