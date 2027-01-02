// @ts-check
import { CANCEL_TOUCH_RECT, pointInRect, retainedCancelConfirm, touchRowPaintState, endingIdAtPoint } from './shared.js';
import { bumpTitleRevision, editTitleState, armTitleDeleteNotice } from './state.js';
import { titleNewTouchRow, titleMainTouchRow, applyTitleConfirmTouch, consumeTitlePaintTouches } from './touch.js';

export function beginTitleConfirmRender(/** @type {any} */ ctx) {
  if (ctx.deferConfirmTouch !== true || !ctx.pendingConfirmTouch || ctx.pendingConfirmTouch.x < 0
    || (ctx.current.view !== 'confirm' && ctx.current.view !== 'delete-notice')) return null;
  const entered = ctx.current;
  const point = ctx.pendingConfirmTouch;
  ctx.pendingConfirmTouch = null;
  ctx.confirmRenderInputs = [];
  const result = applyTitleConfirmTouch(ctx, point.x, point.y);
  let state = ctx.current;
  if (entered.view === 'delete-notice' && result.intent) {
    // 0x59750..0x59768 closes the popup before the same Render's option draw.
    state = Object.freeze({ ...ctx.current, view: 'confirm', confirm: ctx.noticeConfirmation, afterDeleteNotice: true });
  } else if (ctx.current.view !== entered.view) {
    // Approved ROP1-B260 (S07-01): NewGame_SetElementFunc 0x59f28..0x59f30 stores _iMaxSel=1
    // during the cancel and the still-running NewGameSub_Render re-reads it at 0x59c60, so the
    // APK's retiring cancel frame collapses to the one-option layout 0x59c94..0x59cf8; the
    // pack-1 port keeps the entered confirmation layout for that frame and the submenu follows.
    const retiredConfirm = retainedCancelConfirm(entered, ctx.packId, ctx.policy);
    state = Object.freeze({ ...entered, ...titlePaintIdentity(ctx), generation: ctx.generation, confirm: retiredConfirm });
  }
  return { state, intent: result.intent };
}

export function endTitleConfirmRender(/** @type {any} */ ctx) {
  const inputs = ctx.confirmRenderInputs ?? [];
  ctx.confirmRenderInputs = null;
  return inputs;
}

/**
 * Commit one animation advance AFTER the actual current-owner paint.
 * `plan` is the painted plan `{ owner, revision, view }`. Only
 * original main/new label views advance the shared counter (the
 * native confirmation renderer never advances it, and neither do
 * ending/detail/title paints); all other current views preserve it.
 * Pack1 confirmation points are handled by beginConfirmRender before
 * building this frame; their loader intents run after its presentation.
 * Stale plans (newer revision, or a replaced owner) never advance.
 */
export function commitTitlePaint(/** @type {any} */ ctx, /** @type {any} */ plan) {
  if (!plan || plan.owner !== ctx.owner || plan.revision !== ctx.revision) return ctx.current;
  // Approved ROP1-B289 (S08-03): record the frame that is actually being
  // retained, for the Options/Help/ranking full-alpha correction. Only
  // real main/new plans (with ops) describe a retained frame; stale or
  // op-less plans never overwrite it.
  if ((plan.view === 'main' || plan.view === 'new') && plan.ops && plan.ops[1]) ctx.lastPaintedPlan = plan;
  // Retain a Render-created notice's pending arm across failed/stale web
  // preflights. Only its first successfully presented current plan arms it.
  if (plan.view === 'delete-notice' && ctx.noticeArmPending) armTitleDeleteNotice(ctx);
  consumeTitlePaintTouches(ctx, plan);
  if (plan.view !== 'main' && plan.view !== 'new') return ctx.current;
  bumpTitleRevision(ctx);
  return editTitleState(ctx, (/** @type {any} */ draft) => { draft.anim = nextAnimValue(draft.anim); });
}

/** True while `plan` is the current owner's current revision. */
export function isCurrentTitlePlan(/** @type {any} */ ctx, /** @type {any} */ plan) {
  return Boolean(plan) && plan.owner === ctx.owner && plan.revision === ctx.revision;
}

/** Current paint identity for guarded paints: opaque owner + revision. */
export function titlePaintIdentity(/** @type {any} */ ctx) {
  return { owner: ctx.owner, revision: ctx.revision };
}

/** Invalidate pending paints (close/reopen ownership change). */
export function invalidateTitleMenu(/** @type {any} */ ctx) {
  // Approved ROP1-B289 (S08-03): the previous owner's retained frame is
  // not a frame this owner drew; the next main/new commit re-records it.
  ctx.lastPaintedPlan = null;
  bumpTitleRevision(ctx);
  return editTitleState(ctx, () => {});
}

export function paintTitleState(/** @type {any} */ ctx) {
  const current = ctx.current;
  if ((current.view === 'endings' || current.view === 'ending-detail') && ctx.pendingEndingTouch) {
    const id = endingIdAtPoint(ctx.pendingEndingTouch.x, ctx.pendingEndingTouch.y, current.endingSelected, ctx.packId, ctx.policy);
    if (id !== null && id !== current.endingSelected) {
      return Object.freeze({ ...current, endingSelected: id });
    }
  }
  if (current.view === 'main' && ctx.pendingMainTouch) {
    const row = titleMainTouchRow(ctx, ctx.pendingMainTouch.x, ctx.pendingMainTouch.y);
    if (row >= 0 && row !== current.mainSelected) {
      // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
      // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
      return Object.freeze(touchRowPaintState(current, 'mainSelected', row, ctx.packId, ctx.policy));
    }
  }
  if (current.view === 'new' && ctx.pendingNewTouch) {
    // NewGame_Render consumes the point before drawing its own rows.
    // Project the changed selection, retaining the entered render view;
    // the corresponding owner transition commits with that exact paint.
    const row = titleNewTouchRow(ctx, ctx.pendingNewTouch.x, ctx.pendingNewTouch.y);
    if (row >= 0 && row !== current.newSelected) {
      // Approved ROP1-B243 (S07-02): pack 1 restarts the label counter on a touch row change,
      // so the consuming paint already draws the new row at frame 0 over the full-alpha backdrop.
      return Object.freeze(touchRowPaintState(current, 'newSelected', row, ctx.packId, ctx.policy));
    }
  }
  return current;
}

export function titleNewCancelPending(/** @type {any} */ ctx) {
  return ctx.current.view === 'new' && ctx.pendingNewTouch !== null
    && pointInRect(ctx.pendingNewTouch.x, ctx.pendingNewTouch.y, CANCEL_TOUCH_RECT);
}

export function consumeTitleBgmRequest(/** @type {any} */ ctx) {
  if (ctx.current.view !== 'title' || ctx.titleBgmRequested) return false;
  ctx.titleBgmRequested = true;
  return true;
}

export function consumeTitlePaintIntent(/** @type {any} */ ctx) {
  const intent = ctx.paintIntent;
  ctx.paintIntent = null;
  return intent;
}

/** Native stored-counter step: drawn frames 0..12 then 0; the stored
 * counter can read 13 immediately before the wrap. */

export function nextAnimValue(/** @type {any} */ stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  const drawn = stored > 12 ? 0 : stored;
  return drawn + 1;
}

/** Frame actually drawn for a stored counter (out-of-range draws 0). */
export function animDrawFrame(/** @type {any} */ stored) {
  if (!Number.isInteger(stored) || stored < 0 || stored > 13) {
    throw new RangeError(`native-title-menu: anim counter 0..13 required, got ${String(stored)}`);
  }
  return stored > 12 ? 0 : stored;
}
