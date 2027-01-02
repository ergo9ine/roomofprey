// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — choice/acquisition overlay preflight and committed room-paint composition.
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { GameHaltError } from '../../application/vm.js';
import {
  buildNativeChoicePlan,
  validateNativeChoiceAssets,
} from '../../presentation/render/native-choice.js';
import {
  acquisitionFramePhase,
  validateAcquisitionAssets,
} from '../../presentation/render/native-acquisition.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../../presentation/ui/native-acquisition.js';
import {
  hostState,
  seamFn,
  callLane,
  inspectOn,
  logHostError,
  notifyVia,
  paintOwnerOf,
  portraitsOf,
  childItemsFor,
} from './shared.js';
import { pauseWithBoundary } from './frame-load.js';
import {
  commitChoiceOverlay,
  commitAcquireOverlay,
  commitPlacementAdvances,
} from './quicksave-menu-paint.js';

/**
 * @param {any} ctx
 * @param {string} prefix
 * @param {any} error
 * @returns {void}
 */
export function abortChoicePaint(ctx, prefix, error) {
  const c = ctx.c;
  const state = hostState(c);
  paintOwnerOf(c).finish(ctx.token);
  if (c.gate?.isCurrent?.(ctx.token) === true && state.session.session === ctx.paintedSession) {
    notifyVia(c, `${prefix}: ${error.message}`);
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
  }
}

/**
 * @param {number} packId
 * @param {any} ctrlSnap
 * @returns {boolean}
 */
export function isPaintableChoiceSnap(packId, ctrlSnap) {
  if (!ctrlSnap || ctrlSnap.detached === true || ctrlSnap.closed === true) return false;
  // Pack1 phase0 is serviced by the next gameStep before this paint.
  if (packId !== 1 && ctrlSnap.phase === 0) return true;
  return Number.isInteger(ctrlSnap.phase) && ctrlSnap.phase >= 1 && ctrlSnap.phase <= 9;
}

/**
 * @param {any} ctx
 * @param {any} maybeOwner
 * @param {any} ctrlSnap
 * @returns {boolean}
 */
export function revalidateChoiceOwner(ctx, maybeOwner, ctrlSnap) {
  const c = ctx.c;
  const state = hostState(c);
  if (paintOwnerOf(c).isOwner(ctx.token) !== true || c.gate?.isCurrent?.(ctx.token) !== true
    || state.session.session !== ctx.paintedSession) return false;
  let fresh = null;
  try { fresh = state.session.session.snapshot(); } catch { fresh = null; }
  if (!fresh || fresh.wait !== 'select' || !fresh.select || fresh.select.id !== maybeOwner.id) return false;
  let freshCtrl = null;
  try { freshCtrl = maybeOwner.controller.snapshot(); } catch { freshCtrl = null; }
  return Boolean(freshCtrl && freshCtrl.id === maybeOwner.id && freshCtrl.phase === ctrlSnap.phase
    && freshCtrl.selection === ctrlSnap.selection && freshCtrl.detached !== true);
}

/**
 * @param {any} ctx
 * @returns {Promise<any>}
 */
export async function preflightChoiceForRender(ctx) {
  const c = ctx.c;
  const maybeOwner = callLane(c, 'syncChoiceOwner');
  if (!maybeOwner || maybeOwner.session !== ctx.paintedSession) return { status: 'none' };
  let ctrlSnap = null;
  try { ctrlSnap = maybeOwner.controller.snapshot(); } catch { ctrlSnap = null; }
  if (!isPaintableChoiceSnap(ctx.paintedSession?.gamePack?.id, ctrlSnap)) return { status: 'none' };
  let plan = null;
  try {
    plan = buildNativeChoicePlan(ctrlSnap);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    notifyVia(c, `선택지 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'abort' };
  }
  let assets = null;
  if (/** @type {any} */ (plan)?.close === true) {
    // Close plans need no art (validate returns true without assets).
    try {
      validateNativeChoiceAssets(plan, undefined);
    } catch (error) {
      paintOwnerOf(c).finish(ctx.token);
      notifyVia(c, `선택지 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
      return { status: 'abort' };
    }
  } else {
    try {
      assets = await callLane(c, 'resolveChoiceArt');
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return { status: 'abort' };
    }
  }
  if (!revalidateChoiceOwner(ctx, maybeOwner, ctrlSnap)) {
    paintOwnerOf(c).finish(ctx.token);
    return { status: 'abort' };
  }
  if (/** @type {any} */ (plan)?.close !== true) {
    try {
      validateNativeChoiceAssets(plan, assets);
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return { status: 'abort' };
    }
  }
  return {
    status: 'ready',
    choicePlan: plan,
    choiceAssets: assets,
    choiceOwnerAtPaint: maybeOwner,
    choicePhaseAtPaint: ctrlSnap.phase,
    choiceSelectionAtPaint: ctrlSnap.selection,
  };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function acquireSeamAvailable(c) {
  return typeof seamFn(c, 'sessionAcquireModel') === 'function'
    && typeof hostState(c).session.sessionPopupSeq === 'number';
}

/**
 * Resolve the two original acquisition art pieces (per-type icon + RMGC[4]).
 * @param {any} c
 * @param {any} model
 * @returns {Promise<any>}
 */
export async function resolveAcquisitionArtFor(c, model) {
  if (!model || model.kind !== 'native-acquisition') {
    throw new Error('획득 알림 원본 자료가 없습니다: 모델이 없습니다.');
  }
  const need = model.type === 1
    ? { group: 'p/_IMG_G_UI', child: 0, label: 'p/_IMG_G_UI' }
    : model.type === 2
      ? { group: 'p/RMKW', child: 0, label: 'p/RMKW' }
      : { group: 'p/RMI', child: model.itemId, label: 'p/RMI' };
  let iconItems = null;
  let rmgcItems = null;
  try {
    iconItems = childItemsFor(c, need.group);
    rmgcItems = childItemsFor(c, 'p/RMGC');
  } catch {
    /* expected: a missing original group is reported below */
    iconItems = null;
    rmgcItems = null;
  }
  const iconItem = Array.isArray(iconItems) ? iconItems[need.child] ?? null : null;
  const arrowItem = Array.isArray(rmgcItems) ? rmgcItems[4] ?? null : null;
  if (!iconItem || !arrowItem) throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  const [icon, arrow] = await Promise.all([
    c.renderer.loadImage(iconItem.url, iconItem.format),
    c.renderer.loadImage(arrowItem.url, arrowItem.format),
  ]);
  if (icon === null || icon === undefined || arrow === null || arrow === undefined) {
    throw new Error(`${need.label}·p/RMGC 원본 자료가 없습니다.`);
  }
  const rmgc = [];
  rmgc[4] = arrow;
  if (model.type === 1) {
    const gameUi = [];
    gameUi[0] = icon;
    return { gameUi, rmgc };
  }
  if (model.type === 2) {
    const rmkw = [];
    rmkw[0] = icon;
    return { rmkw, rmgc };
  }
  const rmi = [];
  rmi[model.itemId] = icon;
  return { rmi, rmgc };
}

/**
 * @param {any} ctx
 * @param {boolean} seamAvailable
 * @returns {Promise<any>}
 */
export async function preflightAcquireForRender(ctx, seamAvailable) {
  const c = ctx.c;
  const state = hostState(c);
  if (ctx.paintedSession?.gamePack?.id !== 1 || !seamAvailable) return { status: 'ok', preflight: null };
  const model = callLane(c, 'sessionAcquireModel');
  if (!model) return { status: 'ok', preflight: null };
  const acquireSeq = state.session.sessionPopupSeq;
  const acquireIdentity = acquisitionIdentityOf(model);
  let preflight = null;
  try {
    const acquireAssets = await resolveAcquisitionArtFor(c, model);
    validateAcquisitionAssets(model, acquireAssets);
    if (paintOwnerOf(c).isOwner(ctx.token) && c.gate?.isCurrent?.(ctx.token)
      && state.session.session === ctx.paintedSession && acquireSeq === state.session.sessionPopupSeq) {
      const freshAcquire = callLane(c, 'sessionAcquireModel');
      if (freshAcquire && popupAckStillValid(acquireIdentity, acquisitionIdentityOf(freshAcquire),
        acquireSeq, state.session.sessionPopupSeq)) {
        preflight = { model, assets: acquireAssets, seq: acquireSeq, identity: acquireIdentity };
      }
    }
  } catch {
    /* expected: missing acquisition art keeps the legacy post-commit fallback */
    preflight = null;
  }
  if (paintOwnerOf(c).isOwner(ctx.token) !== true || c.gate?.isCurrent?.(ctx.token) !== true
    || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return { status: 'abort', preflight: null };
  }
  return { status: 'ok', preflight };
}

/**
 * @param {any} c
 * @param {boolean} seamAvailable
 * @param {any} preflight
 * @returns {boolean}
 */
export function acquireCommittable(c, seamAvailable, preflight) {
  if (!seamAvailable || !preflight) return false;
  const state = hostState(c);
  if (preflight.seq !== state.session.sessionPopupSeq) return false;
  const freshAcquire = callLane(c, 'sessionAcquireModel');
  return Boolean(freshAcquire) && popupAckStillValid(preflight.identity,
    acquisitionIdentityOf(freshAcquire), preflight.seq, state.session.sessionPopupSeq);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
export async function paintChoiceCommittedFrame(c, ctx, preflight, gate, outcome) {
  const state = hostState(c);
  const choicePlan = preflight.choicePlan;
  // Final pre-commit target-context probe (non-visible brand check).
  if (choicePlan.close !== true) {
    try {
      callLane(c, 'probeChoiceDrawable', c.renderer, preflight.choiceAssets);
    } catch (error) {
      abortChoicePaint(ctx, '선택지 자료가 부족합니다', error);
      return false;
    }
  }
  if (callLane(c, 'choiceReceiptCurrent', preflight.choiceOwnerAtPaint, preflight.choicePhaseAtPaint,
    preflight.choiceSelectionAtPaint, ctx.token) !== true) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  let prep = null;
  try {
    prep = await c.renderer.prepareScene(ctx.sceneState);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    if (c.gate?.isCurrent?.(ctx.token) !== true) return false;
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  if (callLane(c, 'choiceReceiptCurrent', preflight.choiceOwnerAtPaint, preflight.choicePhaseAtPaint,
    preflight.choiceSelectionAtPaint, ctx.token) !== true) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  // Revalidate the preflighted popup immediately before commit: a moved owner
  // commits room+choice only, and the legacy overlay re-decides itself.
  const capturedAcquire = acquireCommittable(c, gate.seamAvailable, gate.preflight) ? gate.preflight : null;
  let commitResult = null;
  try {
    commitResult = c.renderer.commitPreparedScene(prep, {
      choice: (/** @type {any} */ target) => commitChoiceOverlay(target, choicePlan, preflight.choiceAssets),
      ...(capturedAcquire ? {
        acquire: (/** @type {any} */ target) => commitAcquireOverlay(target, capturedAcquire.model, capturedAcquire.assets,
          acquisitionFramePhase(state.screen.gameFrame)),
      } : {}),
    });
  } catch (error) {
    abortChoicePaint(ctx, '선택지 형성에 실패했습니다', error);
    return false;
  }
  if (!commitResult || commitResult.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (commitResult.geometry) state.screen.lastGeometry = commitResult.geometry;
  outcome.choiceCommitted = true;
  if (capturedAcquire) outcome.acquireCommittedInCommit = true;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
export async function paintAcquireCommittedFrame(c, ctx, gate, outcome) {
  const state = hostState(c);
  let prep = null;
  try {
    prep = await c.renderer.prepareScene(ctx.sceneState);
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    if (c.gate?.isCurrent?.(ctx.token) !== true) return false;
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  if (paintOwnerOf(c).isOwner(ctx.token) !== true) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  const capturedRoomAcquire = acquireCommittable(c, gate.seamAvailable, gate.preflight) ? gate.preflight : null;
  let result = null;
  try {
    result = c.renderer.commitPreparedScene(prep, capturedRoomAcquire ? {
      acquire: (/** @type {any} */ target) => commitAcquireOverlay(target, capturedRoomAcquire.model, capturedRoomAcquire.assets,
        acquisitionFramePhase(state.screen.gameFrame)),
    } : {});
  } catch (error) {
    abortChoicePaint(ctx, '획득 팝업 형성에 실패했습니다', error);
    return false;
  }
  if (!result || result.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  if (capturedRoomAcquire) outcome.acquireCommittedInCommit = true;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
export async function paintPlainCommittedFrame(c, ctx) {
  const state = hostState(c);
  const result = await c.renderer.render(ctx.sceneState);
  if (paintOwnerOf(c).isOwner(ctx.token) !== true) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession) {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (!result || result.status !== 'painted') {
    paintOwnerOf(c).finish(ctx.token);
    return false;
  }
  if (result.geometry) state.screen.lastGeometry = result.geometry;
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} gate
 * @param {any} outcome
 * @returns {Promise<boolean>}
 */
export async function paintRoomBaseFrame(c, ctx, preflight, gate, outcome) {
  if (preflight.choiceOwnerAtPaint && preflight.choicePlan) {
    return paintChoiceCommittedFrame(c, ctx, preflight, gate, outcome);
  }
  if (acquireCommittable(c, gate.seamAvailable, gate.preflight)) {
    return paintAcquireCommittedFrame(c, ctx, gate, outcome);
  }
  return paintPlainCommittedFrame(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} outcome
 * @param {any} preflight
 * @returns {number | null}
 */
export function advanceChoicePaintPhase(c, ctx, outcome, preflight) {
  const state = hostState(c);
  const owner = preflight.choiceOwnerAtPaint;
  if (!owner || !outcome.choiceCommitted) return null;
  // Close plans report drawn 0 without painting rows.
  const drawn = preflight.choicePlan?.close === true ? 0 : preflight.choicePhaseAtPaint;
  const receipt = { id: owner.id, drawn, selection: preflight.choiceSelectionAtPaint };
  if (state.choice.choicePaintTracker.shouldAdvance(receipt) !== true) return null;
  let tick = null;
  try {
    const cur = owner.controller.snapshot();
    if (cur.id === owner.id && cur.phase === preflight.choicePhaseAtPaint
      && cur.selection === preflight.choiceSelectionAtPaint && cur.detached !== true && cur.closed !== true
      && owner.session === state.session.session && c.gate?.isCurrent?.(ctx.token)) {
      tick = owner.controller.onPaintSuccess();
    }
  } catch {
    /* expected: a detached controller cannot advance the paint clock */
    tick = null;
  }
  return callLane(c, 'choiceResumeDue', tick, preflight.choicePhaseAtPaint, owner.id,
    ctx.paintedSession?.gamePack?.id) === true ? tick.id : null;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} preflight
 * @param {any} outcome
 * @returns {boolean}
 */
export function postPaintRoomCommit(c, ctx, preflight, outcome) {
  const state = hostState(c);
  try {
    // A touch-closing QuikSave_Render draws GameFrame, not EventMgr.
    if (!ctx.nativeQuickSaveFrame && !ctx.cursorDispatchedInMap) ctx.paintedSession.didRender();
  } catch (error) {
    paintOwnerOf(c).finish(ctx.token);
    pauseWithBoundary(error, ctx.token, c);
    return false;
  }
  // Native portrait sprite: draw current, then spr+0xc++ only when
  // MainFrame%3==1 — stepped after an actual paint, never for stale frames.
  if (!ctx.nativeQuickSaveFrame && ctx.paintedFace && state.screen.gameFrame % 3 === 1) {
    portraitsOf(c).step();
  }
  commitPlacementAdvances(c, ctx);
  state.session.lastSnap = state.session.session.snapshot();
  if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') {
    paintOwnerOf(c).finish(ctx.token);
    pauseWithBoundary(state.session.lastSnap.error
      ? callLane(c, 'wrapHalt', state.session.lastSnap.error)
      : new Error('세션이 차단되었습니다.'), ctx.token, c);
    return false;
  }
  // Matching actual sync painted result advances the phase clock once for
  // that exact phase/selection; the close pumps after ownership releases.
  outcome.choiceCloseId = advanceChoicePaintPhase(c, ctx, outcome, preflight);
  callLane(c, 'syncChrome');
  if (inspectOn(c)) callLane(c, 'buildInspector');
  return true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} ctx
 * @param {any} outcome
 * @returns {Promise<void>}
 */
export async function paintRoomAcquisitionOverlay(c, token, ctx, outcome) {
  const state = hostState(c);
  if (c.gate?.isCurrent?.(token) !== true || state.session.session !== ctx.paintedSession
    || state.session.halt || outcome.acquireCommittedInCommit) return;
  const overlay = seamFn(c, 'paintSessionAcquisitionOverlay');
  if (!overlay) return;
  try {
    await overlay(token);
  } catch (error) {
    logHostError(c, error);
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
export function presentRoomFrame(c, ctx) {
  const state = hostState(c);
  if (paintOwnerOf(c).isOwner(ctx.token) && c.gate?.isCurrent?.(ctx.token) === true
    && state.session.session === ctx.paintedSession && !state.session.halt) {
    c.renderer.present();
  }
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {number | null} closeId
 * @returns {boolean}
 */
export function finishChoiceClose(c, ctx, closeId) {
  const state = hostState(c);
  if (closeId === null) return false;
  if (c.gate?.isCurrent?.(ctx.token) !== true || state.session.session !== ctx.paintedSession || state.session.halt) {
    return false;
  }
  try {
    const live = state.session.session.snapshot();
    if (live && live.wait === 'select' && live.select && live.select.id === closeId
      && live.select.confirmed === true) {
      state.session.session.finishSelectResume(closeId);
      // S06-sweep: EventMgr_KeyPressed select branch shows no post-answer
      // text for pack 1; packs 2-6 keep it.
      callLane(c, 'afterResume', ctx.token,
        ctx.paintedSession?.gamePack?.id === 1 ? null : '선택이 반영되었습니다.', { choiceClosed: true });
    }
  } catch (error) {
    if (/** @type {any} */ (error)?.isHaltBoundary === true || error instanceof GameHaltError) {
      pauseWithBoundary(error, ctx.token, c);
      return true;
    }
    notifyVia(c, `선택 확정 실패: ${/** @type {any} */ (error).message}`);
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} outcome
 * @returns {boolean}
 */
export function finishRoomPaint(c, ctx, outcome) {
  paintOwnerOf(c).finish(ctx.token);
  // Phase 0 finishes once, AFTER paint ownership releases; a halted close
  // stops the tail entirely.
  if (finishChoiceClose(c, ctx, outcome.choiceCloseId)) return false;
  if (ctx.roomTimerPaint && (ctx.roomTimerPaint.expiryRemainingMs ?? ctx.roomTimerPaint.remainingMs) <= 0) {
    callLane(c, 'finishNativeRoomTimerPaint', ctx.roomTimerPaint);
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
export async function paintRoomComposition(c, ctx) {
  const state = hostState(c);
  // Native blocking-choice preflight BEFORE the visible room base.
  const choicePreflight = await preflightChoiceForRender(ctx);
  if (choicePreflight.status === 'abort') return false;
  const seamAvailable = acquireSeamAvailable(c);
  const acquireRes = await preflightAcquireForRender(ctx, seamAvailable);
  if (acquireRes.status === 'abort') return false;
  const gate = { seamAvailable, preflight: acquireRes.preflight };
  const outcome = { choiceCommitted: false, acquireCommittedInCommit: false, choiceCloseId: null };
  if (!(await paintRoomBaseFrame(c, ctx, choicePreflight, gate, outcome))) return false;
  if (ctx.menuReturnPaint && state.menu.menuRepaintWanted === ctx.menuReturnPaint) state.menu.menuRepaintWanted = null;
  if (!postPaintRoomCommit(c, ctx, choicePreflight, outcome)) return false;
  await paintRoomAcquisitionOverlay(c, ctx.token, ctx, outcome);
  presentRoomFrame(c, ctx);
  return finishRoomPaint(c, ctx, outcome);
}
