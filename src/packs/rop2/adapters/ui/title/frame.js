// @ts-check
/* Rop2 title adapter — frame module (split from title.js; the title.js facade is the public entrypoint). */
import { ROP2_START_MENU, ROP2_TITLE_MOTIONS, paintRoP2TitlePlan, describeRoP2MenuFrameBackDraw, ROP2_NET_CONNECTING, ROP2_BOOT_SPLASH, stepRoP2Title, changeRoP2TitleMot } from '../../../presentation/render/title.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS } from '../../../../../platform/primitives/frame-clock.js';
import { getRoP2FrameSliceMs } from '../../../domain/cadence.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../../presentation/render/menu.js';
import { titleCallSeam, TITLE_MOT_KEYS, SUB_MENU_PHASES, resetConfirmState, selMirror, selStateSnapshot } from './shared.js';
import { clearStagedFrameState, clearPendingTouchPoint, currentGlobalFrame, invalidateDraw, liveLcd, raiseTitleEvent, stepMenuFrameProcess, stepMenuFrameRender, resetMenuRowMotions, syncSubCell, stepSubCell } from './runtime.js';
import { toTitleMenu, flushTitleHostFrameTail } from './transitions.js';
import { buildTitleCurrentPlan } from './plans.js';
import { dispatchTitlePendingPoint } from './paint.js';

/**
 * @typedef {any} Rop2TitleRuntime
 */

/**
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function isTitleNetConnecting(t) {
  return (t.state.phase === 'net' && t.state.net.netState === 2)
    || (t.state.phase === 'cash' && t.state.cash.screen === 'pending');
}

/**
 * @param {Rop2TitleRuntime} t
 * @returns {number}
 */
export function resolveTitleTickPeriod(t) {
  // S18-17: Network_Connect @0x6a000 selects the 5 FPS (200 ms) net
  // cadence while connecting; Network_Close/Error @0x693dc restores the 50 ms menu cadence.
  // S07-10: Cash purchase pending (NetMenu state 2 via Network_Cash_Use @0x6a2a4) also runs at 200 ms.
  if (isTitleNetConnecting(t)) return 200;
  if (typeof t.ctx.gameplayCadence === 'function') return t.ctx.gameplayCadence();
  if (Number.isFinite(t.ctx.gameTickMs) && t.ctx.gameTickMs > 0 && t.ctx.gameTickMs !== 50) return t.ctx.gameTickMs;
  return getRoP2FrameSliceMs();
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
export function stepTitleSplashFrame(t, frameIndex) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
export function stepTitleIntroFrame(t, frameIndex) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @returns {boolean}
 */
export function stepTitleMenuAdvanceFrame(t, frameIndex) {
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
 * @param {Rop2TitleRuntime} t
 * @param {boolean} collectionOwns
 * @returns {void}
 */
export function stepTitleSubMenuCell(t, collectionOwns) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function stepTitleNetConnectFrame(t) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function stepTitleCashPendingFrame(t) {
  if (t.state.phase !== 'cash' || t.state.cash.screen !== 'pending') return;
  // NetMenu_Render state 2 (@0x6c2a4 -> @0x6c2f0..0x6c320): draws the
  // current SPR_CONN cell and increments _cSprConn+0x40 afterwards.
  t.state.cash.pendingCell = t.state.net.connCell | 0;
  t.state.net.connCell = (t.state.net.connCell + 1) % ROP2_NET_CONNECTING.cells;
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {number} frameIndex
 * @param {boolean} collectionOwns
 * @returns {void}
 */
export function stepTitleAdvanceFrame(t, frameIndex, collectionOwns) {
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
 * @param {Rop2TitleRuntime} t
 * @param {boolean} netConnecting
 * @param {boolean} customCadence
 * @param {number} prevTickMs
 * @returns {void}
 */
export function syncPostTickCadence(t, netConnecting, customCadence, prevTickMs) {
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
 * @param {Rop2TitleRuntime} t
 * @param {number} dtMs
 * @param {any} [opts]
 * @returns {number}
 */
export function tickTitleAdapter(t, dtMs, opts = null) {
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
 * @param {Rop2TitleRuntime} t
 * @param {any} opts
 * @returns {void}
 */
export function applyTitleMountEntryOpts(t, opts) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {void}
 */
export function resetTitleAdapterForStartRemount(t) {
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
 * @param {Rop2TitleRuntime} t
 * @param {any} opts
 * @returns {void}
 */
export function publishTitleMountPhase(t, opts) {
  t.publish('rop2TitlePhase', t.state.phase);
  t.publish('rop2TitleSel', selMirror(t.state));
  if (opts && opts.skipPhaseAudio === true) {
    titleCallSeam(t.ctx.session, 'titleOnPhase', t.state.phase, { skipPhaseAudio: true });
  } else {
    titleCallSeam(t.ctx.session, 'titleOnPhase', t.state.phase); // the TRUE phase (boot 'title' latches the BGM; overlay/quit remounts say 'menu'/'start', never a stale 'title')
  }
}

/**
 * @param {Rop2TitleRuntime} t
 * @param {any} [opts]
 * @returns {boolean}
 */
export function mountTitleAdapter(t, opts = {}) {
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
 * @param {Rop2TitleRuntime} t
 * @param {any} [options]
 * @returns {boolean}
 */
export function unmountTitleAdapter(t, { keepStaged = false } = {}) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {any}
 */
export function getTitleAdapterStatus(t) {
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
 * @param {Rop2TitleRuntime} t
 * @returns {boolean}
 */
export function paintTitleMenuFrameBack(t) {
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
