// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — quicksave notice and native-menu room-paint compositions.
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { paintNativeChoice, validateNativeChoiceAssets } from '../../presentation/render/native-choice.js';
import {
  describeCommonNoticeDraw,
  paintCommonNotice,
} from '../../presentation/render/native-common-notice.js';
import { paintAcquisition } from '../../presentation/render/native-acquisition.js';
import {
  acquisitionToDrawList,
  choicePlanToDrawList,
  commonNoticeToDrawList,
} from '../../presentation/render/index.js';
import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_SAVING_TEXT_ID,
} from '../../presentation/ui/native-quick-save.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  hostState,
  hostOwner,
  seamFn,
  callLane,
  domOf,
  inspectOn,
  logHostError,
  notifyVia,
  paintOwnerOf,
  placedSpritesOf,
} from './shared.js';
import { pauseWithBoundary } from './frame-load.js';

/**
 * Install the scene's native cursor-paint receipt callback (map layer owns
 * Cursor_doingOkKey dispatch; the previous complete frame stands on a hold).
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
export function installCursorPaintCallback(c, ctx) {
  if (ctx.paintedSession?.gamePack?.id !== 1 || !ctx.cursorPaint || !ctx.sceneState.map) return;
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  ctx.sceneState.map.nativeCursorPaint = () => {
    if (!paintOwner.isOwner(token) || c.gate?.isCurrent?.(token) !== true
      || token !== state.session.request || state.session.session !== ctx.paintedSession
      || ctx.cursorDispatchedInMap) return null;
    const holdCompletion = callLane(c, 'roomCompletionHold', {
      // Approved ROP1-B137 (S15-01): the APK lets an owner-replacing Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before GameData_SaveGame runs; the port holds that completion (and any same-frame paused-zero timer tail) until the save write frame.
      // Approved ROP1-B273 (S21-V01): same hold for the notebook Quit-tab save (QuitMenu_ProcessSave 0x5b8d4): while pendingNativeQuitSave is in phase 3 or 2 the room completion is held until GameData_SaveGame writes.
      token,
      quickHolds: ctx.quickHolds,
      quickAtPaint: ctx.quickAtPaint,
      menuHolds: ctx.menuHolds,
    }) === true;
    const finish = seamFn(c, 'finishNativeCursorPaint');
    if (!finish || finish(ctx.cursorPaint, token, { deferMenuClose: ctx.menuHolds, holdCompletion }) !== true) {
      if (ctx.cursorPaint.held === true) {
        ctx.cursorDispatchedInMap = true;
        ctx.cursorHeldQuickSaveConfirm = true;
      }
      return null;
    }
    ctx.cursorDispatchedInMap = true;
    const live = ctx.paintedSession.snapshot();
    ctx.paintedMapEffect = live.mapEffect ?? null;
    const dispatched = ctx.cursorPaint.dispatched === true;
    if (ctx.menuHolds && dispatched) ctx.cursorMenuDispatchedEvent = true;
    // Cursor_doingOkKey may queue an empty event whose function installs
    // GameFrame_SetElementFunc in the same tick; close for any real dispatch.
    if (ctx.menuHolds && dispatched) ctx.cursorMenuCloseEpoch = hostOwner(c, 'nativeMenu').snapshot().epoch;
    if (ctx.quickHolds && dispatched) ctx.cursorDispatchedQuickSave = true;
    return { mapEffect: live.mapEffect ?? null,
      focusSpot: ['spot', 'hold', 'cancel'].includes(live.focus?.phase) ? { ...live.focus } : null };
  };
}

/**
 * Retire a quicksave owner through the save lane's canonical seam (B237/B255/
 * B261 gate + telemetry live there), then release this paint.
 * @param {any} c
 * @param {any} ctx
 * @param {boolean} [finishOwner]
 * @returns {void}
 */
export function abortQuickSave(c, ctx, finishOwner = true) {
  // Approved ROP1-B237 (S15-02): the APK leaves the QuikSave popup record armed when an OK-animation event takes the frame (the bag and Quit tab draw it and the title's first key starts the load); the port retires the notice with its owner.
  // Approved ROP1-B255 (S08-Y04): the same retirement is approved for an interruption after the write (저장완료) as well as before it; it goes beyond ROP1-B137's save hold, which only guarantees the checkpoint write, and keeps the bag/Quit/title screens free of a stale popup.
  // Approved ROP1-B261 (S08-V01): the APK keeps GameFrame+0x30 paused
  // through a room event that pre-empts a quick save (PlaytimePause(1)
  // 0x3d6d8; only the room GameFrame_Process 0x3ddd8 resumes it); the
  // port resumes and re-anchors the running clock at this retire handoff
  // exactly like Approved ROP1-B253 for the notebook.
  callLane(c, 'retireQuickSaveOnCursorEvent', {
    token: ctx.token,
    paintedSession: ctx.paintedSession,
    quickAtPaint: ctx.quickAtPaint,
    cursorDispatched: ctx.cursorDispatchedQuickSave,
  });
  if (finishOwner) paintOwnerOf(c).finish(ctx.token);
}

/**
 * RTGM29/30 popup fallback text under Approved ROP1-B381: the spaced
 * correction while the patch is enabled, the native unspaced text otherwise.
 * @param {boolean} done
 * @param {boolean} patched
 * @returns {string}
 */
export function quickSaveFallbackText(done, patched) {
  if (patched) return done ? '저장 완료' : '저장 중';
  return done ? '저장완료' : '저장중';
}

/**
 * @param {any} c
 * @param {any} quickAtPaint
 * @returns {any}
 */
export function quickSaveNotice(c, quickAtPaint) {
  try {
    // Approved ROP1-B381 (S08-02): the APK shows RTGM29 '저장중' / RTGM30 '저장완료' verbatim; the pack-1 status mirror publishes exactly the popup text ('저장 중' / '저장 완료') via getUiText and here in the fallback.
    const menuText = seamFn(c, 'menuUiText');
    const done = quickAtPaint.phase === QUICKSAVE_PHASE_DONE;
    const patched = rop1PatchEnabled(c, 'ROP1-B381');
    const fallback = quickSaveFallbackText(done, patched);
    // The catalog delegate fires B381 on its own; only the seam-less fallback
    // reports here, and never under strict-original.
    if (!menuText && patched) rop1FirePatch(c, 'ROP1-B381', 'quickSaveNotice:text');
    const text = menuText
      ? menuText(done ? QUICKSAVE_DONE_TEXT_ID : QUICKSAVE_SAVING_TEXT_ID, fallback)
      : fallback;
    const notice = describeCommonNoticeDraw({ text, width: /** @type {any} */ (QUICKSAVE_NOTICE_WIDTH) });
    if (!c.renderer?.font) throw new Error('native common notice: recovered bitmap font required');
    return notice;
  } catch {
    /* expected: missing notice art retires the save owner below */
    return null;
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<any | null>}
 */
export async function prepareQuickSaveFrame(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  let prepared = null;
  try {
    prepared = await c.renderer.prepareScene(ctx.sceneState);
  } catch {
    /* expected: a failed private composition keeps the previous frame */
    abortQuickSave(c, ctx);
    return null;
  }
  if (!paintOwner.isOwner(token)) {
    abortQuickSave(c, ctx, false);
    return null;
  }
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || !state.quicksave.quickSaveState || state.quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return null;
  }
  if (!prepared || prepared.status !== 'ready') {
    abortQuickSave(c, ctx);
    return null;
  }
  return prepared;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} notice
 * @returns {void}
 */
export function publishQuickSaveNotice(c, ctx, notice) {
  const state = hostState(c);
  if (!ctx.quickAtPaint.nativePack1) return;
  let already = false;
  try {
    const statusEl = domOf(c, 'status');
    if (statusEl) already = statusEl.textContent === notice.text;
    else if (state.quicksave.quickSaveState) already = state.quicksave.quickSaveState.publishedText === notice.text;
  } catch {
    /* expected: a detached status mirror never blocks the save notice */
    already = false;
  }
  if (already) return;
  try { notifyVia(c, notice.text); } catch { /* expected: notice mirroring is best-effort */ }
  try {
    if (state.quicksave.quickSaveState) state.quicksave.quickSaveState.publishedText = notice.text;
  } catch {
    /* expected: readback mirrors are best-effort on stub owners */
  }
}

/**
 * Drawable-probe parity with `paintNativeChoice`: probe the cursor art on
 * the target context before any draw-list op exists, so broken/pending
 * art still aborts with the clear unavailable-art error.
 * @param {any} target
 * @param {any} choiceAssets
 * @returns {void}
 */
export function probeChoiceCursorArt(target, choiceAssets) {
  const art = choiceAssets?.rmgm?.[1];
  if (art === null || art === undefined) return;
  const ctx = target?.ctx;
  if (!ctx || typeof ctx.createPattern !== 'function') {
    throw new Error('native choice art unavailable: p/RMGM[1] cannot be validated (target context has no drawable probe)');
  }
  let pattern = null;
  try {
    pattern = ctx.createPattern(art, 'no-repeat');
  } catch (err) {
    const name = /** @type {any} */ (err)?.name ?? 'Error';
    throw new Error(`native choice art unavailable: p/RMGM[1] not drawable on target context (${name})`, { cause: err });
  }
  if (pattern === null || pattern === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1] not drawable on target context (rejected source)');
  }
}

/**
 * Route one composed-scene choice callback: on fb565 targets return the
 * Draw-List IR envelope (executed once by `Rop1Renderer.paintComposedScene`
 * onto the stage framebuffer); elsewhere paint imperatively as before.
 * @param {any} target
 * @param {any} choicePlan
 * @param {any} choiceAssets
 * @returns {any}
 */
export function commitChoiceOverlay(target, choicePlan, choiceAssets) {
  if (choicePlan?.close === true) return undefined;
  if (target?.fb?.kind !== 'rop1-fb565') return paintNativeChoice(target, choicePlan, choiceAssets);
  validateNativeChoiceAssets(choicePlan, choiceAssets);
  probeChoiceCursorArt(target, choiceAssets);
  return choicePlanToDrawList(choicePlan, choiceAssets, target.font);
}

/**
 * Route one composed-scene acquisition callback (see `commitChoiceOverlay`).
 * @param {any} target
 * @param {any} model
 * @param {any} assets
 * @param {boolean} framePhase
 * @returns {any}
 */
export function commitAcquireOverlay(target, model, assets, framePhase) {
  if (target?.fb?.kind === 'rop1-fb565') return acquisitionToDrawList(model, assets, framePhase, target.font);
  return paintAcquisition(target, model, assets, framePhase);
}

/**
 * Route one composed-scene common-notice callback (see `commitChoiceOverlay`).
 * @param {any} target
 * @param {any} notice
 * @returns {any}
 */
export function commitNoticeOverlay(target, notice) {
  if (target?.fb?.kind === 'rop1-fb565') return commonNoticeToDrawList(notice, target.font);
  return paintCommonNotice(target, notice);
}

/**
 * Commit the visible room+notice frame and publish its receipt.
 * @param {any} c
 * @param {any} ctx
 * @param {any} prepared
 * @param {any} notice
 * @returns {boolean}
 */
export function commitQuickSaveFrame(c, ctx, prepared, notice) {
  const state = hostState(c);
  const token = ctx.token;
  let result = null;
  try {
    result = c.renderer.commitPreparedScene(prepared, {
      choice: (/** @type {any} */ target) => commitNoticeOverlay(target, notice),
    });
  } catch {
    /* expected: a failed notice stroke keeps the preceding complete frame */
    abortQuickSave(c, ctx);
    return false;
  }
  if (!result || result.status !== 'painted') {
    abortQuickSave(c, ctx);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || !state.quicksave.quickSaveState || state.quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return false;
  }
  c.renderer.present();
  if (!ctx.cursorHeldQuickSaveConfirm && ctx.roomTimerPaint
    && (ctx.roomTimerPaint.expiryRemainingMs ?? ctx.roomTimerPaint.remainingMs) <= 0) {
    callLane(c, 'finishNativeRoomTimerPaint', ctx.roomTimerPaint);
  }
  callLane(c, 'commitQuickSavePaint', { gen: ctx.quickAtPaint.gen, phase: ctx.quickAtPaint.phase });
  publishQuickSaveNotice(c, ctx, notice);
  if (ctx.quickAtPaint.nativePack1 && ctx.scheduledCursorRender) {
    // QuikSave calls GameFrame_Render, including drawAniObj and cursor draw
    // counters. It does not call EventMgr/didRender advancement.
    commitPlacementAdvances(c, ctx);
    state.session.lastSnap = ctx.paintedSession.snapshot();
  }
  abortQuickSave(c, ctx);
  if (c.gate?.isCurrent?.(token) && state.session.session === ctx.paintedSession && !state.session.halt) {
    callLane(c, 'syncChrome');
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
export async function paintQuickSaveRoomFrame(c, ctx) {
  // Exclusive QuikSave owner: touch -> shared ProcessSave -> GameFrame_Render
  // (room+HUD) -> drawPopupMsg LAST. The notice plan preflights before any
  // visible write, so the prior complete frame stands through pending/stale.
  const notice = quickSaveNotice(c, ctx.quickAtPaint);
  if (!notice) {
    abortQuickSave(c, ctx);
    return false;
  }
  if (c.gate?.isCurrent?.(ctx.token) !== true || hostState(c).session.session !== ctx.paintedSession
    || !hostState(c).quicksave.quickSaveState
    || hostState(c).quicksave.quickSaveState.gen !== ctx.quickAtPaint.gen) {
    abortQuickSave(c, ctx);
    return false;
  }
  const prepared = await prepareQuickSaveFrame(c, ctx);
  if (!prepared) return false;
  return commitQuickSaveFrame(c, ctx, prepared, notice);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
export function commitPlacementAdvances(c, ctx) {
  const placedSprites = placedSpritesOf(c);
  for (const advance of ctx.paintedAdvances) {
    placedSprites.commit(advance.resourceId, advance.rendered);
  }
  if (ctx.paintedMapEffect && ctx.sceneState.map && !ctx.sceneState.map.covered) {
    ctx.paintedSession.commitMapEffectDraw?.(ctx.paintedMapEffect);
  }
}

/**
 * Notebook frame render callback (room base under the complete composition).
 * @param {any} c
 * @param {any} ctx
 * @returns {(prepared: any) => Promise<boolean | 'halt'>}
 */
export function menuRoomRenderCallback(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const paintOwner = paintOwnerOf(c);
  return async (prepared) => {
    if (callLane(c, 'nativeTitleReturnOwnsInput') === true) return false;
    if (callLane(c, 'beginOverviewMenuRender', prepared, token, ctx.scheduledCursorRender) !== true) return false;
    const result = await c.renderer.render(ctx.sceneState);
    if (!paintOwner.isOwner(token)) return false; // superseded: commit nothing
    if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession) return false;
    if (!result || result.status !== 'painted') return false;
    if (result.geometry) state.screen.lastGeometry = result.geometry;
    state.session.lastSnap = ctx.paintedSession.snapshot();
    if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') return 'halt';
    callLane(c, 'syncChrome');
    if (inspectOn(c)) callLane(c, 'buildInspector');
    return true;
  };
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @returns {Promise<string>}
 */
export async function runMenuComposition(c, ctx, token) {
  const compose = seamFn(c, 'composeMenuFrame');
  if (!compose) return 'missing';
  // While the notebook owns the screen the ENTIRE menu composition runs
  // through the pending-first coordinator: preflight resolves every required
  // layer without touching visible pixels, then the synchronous commit lands
  // the full composition atomically.
  try {
    return await compose({
      preflight: () => callLane(c, 'preflightMenuComposition', token, hostOwner(c, 'nativeMenu')?.snapshot?.()),
      renderRoom: menuRoomRenderCallback(c, ctx),
      commit: (/** @type {any} */ prepared) => callLane(c, 'commitMenuComposition', prepared, token, ctx.scheduledCursorRender),
    });
  } catch (error) {
    /* expected: a rejected composition leaves the previous complete frame */
    logHostError(c, error);
    return 'stale';
  }
}

/**
 * GMenuFrame_drawMap 0x3b030 calls drawMap on every notebook paint;
 * drawAniObj 0x3a304..0x3a324 stores rendered+1 even for empty frames.
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @param {string} status
 * @returns {boolean}
 */
export function menuPlacementVisible(c, ctx, token, status) {
  if (status !== 'painted') return false;
  if (ctx.paintedSession?.gamePack?.id !== 1) return false;
  if (paintOwnerOf(c).isOwner(token) !== true) return false;
  if (c.gate?.isCurrent?.(token) !== true) return false;
  if (hostState(c).session.session !== ctx.paintedSession) return false;
  return Boolean(ctx.sceneState.map && !ctx.sceneState.map.covered);
}

/**
 * GMenuFrame_Render continues note/tab/cancel after its drawMap callback
 * installs EventMgr. Approved ROP1-B253 (S08-Y02) cadence/playtime handoff is
 * owned by the save lane's canonical retire seam.
 * @param {any} c
 * @param {any} ctx
 * @param {number} token
 * @returns {void}
 */
export function retireMenuOwnerAfterFrame(c, ctx, token) {
  if (ctx.cursorMenuCloseEpoch === null) return;
  // Approved ROP1-B253 (S08-Y02): Cursor_doingOkKey 0x309e4 dispatched an
  // event from this notebook draw (GMenuFrame_drawMap 0x3b030 ->
  // drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98). The APK leaves the
  // notebook's 20 fps (GMenuFrame_Initialize 0x3b208 -> 0x56760) and
  // PlaytimePause(1) (0x3d900) in force through the event; the port
  // instead runs the same event exactly like the no-notebook control:
  // the selected room cadence and play time running (EventMgr_OnMsgEvent
  // 0x377f0 does not touch either; only GameFrame_SetElementFunc 0x3dbbc
  // -> MyTimer_setFrameRateDefault 0x56740 restores them at event end).
  callLane(c, 'retireNotebookDispatchOwner', {
    token,
    paintedSession: ctx.paintedSession,
    closeEpoch: ctx.cursorMenuCloseEpoch,
    dispatched: ctx.cursorMenuDispatchedEvent,
  });
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function finishMenuHalt(c, token) {
  const state = hostState(c);
  paintOwnerOf(c).finish(token);
  pauseWithBoundary(state.session.lastSnap.error
    ? callLane(c, 'wrapHalt', state.session.lastSnap.error)
    : new Error('세션이 차단되었습니다.'), token, c);
}

/**
 * Non-ready preflight and stale owners commit nothing. A moved owner schedules
 * its bounded latest-selection retry here, on release.
 * @param {any} c
 * @param {string} status
 * @param {number} token
 * @returns {void}
 */
export function scheduleMenuRetry(c, status, token) {
  if (status !== 'stale' && status !== 'superseded') return;
  const nativeMenu = hostOwner(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() !== true || c.gate?.isCurrent?.(token) !== true) return;
  const live = nativeMenu.snapshot();
  hostState(c).menu.menuRepaintWanted = { epoch: live.epoch, rev: live.rev };
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
export async function paintMenuRoomFrame(c, ctx) {
  const state = hostState(c);
  const token = ctx.token;
  const status = await runMenuComposition(c, ctx, token);
  if (status === 'missing') {
    paintOwnerOf(c).finish(token);
    return false;
  }
  if (menuPlacementVisible(c, ctx, token, status)) commitPlacementAdvances(c, ctx);
  retireMenuOwnerAfterFrame(c, ctx, token);
  if (status === 'halt') {
    finishMenuHalt(c, token);
    return false;
  }
  scheduleMenuRetry(c, status, token);
  paintOwnerOf(c).finish(token);
  if (c.gate?.isCurrent?.(token) === true && state.session.session === ctx.paintedSession && !state.session.halt) {
    callLane(c, 'syncChrome');
  }
  return true;
}
