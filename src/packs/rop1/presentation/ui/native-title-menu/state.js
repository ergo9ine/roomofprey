// @ts-check
import { TITLE_INPUT_GATE_MS } from './shared.js';

export function freezeTitleInitialState(/** @type {any} */ ctx) {
  return Object.freeze({
    owner: ctx.owner,
    packId: ctx.packId,
    view: 'title',
    mainSelected: 0,
    anim: 0,
    newSelected: ctx.hasCheckpoint ? 1 : 0,
    confirm: null,
    endingSelected: 0,
    endingDetail: null,
    hasCheckpoint: ctx.hasCheckpoint,
    canNewCycle: ctx.canNewCycle,
    revision: ctx.revision,
    generation: ctx.generation,
  });
}

export function titleInputOpen(/** @type {any} */ ctx) {
  if (ctx.titleGateOpen) return true;
  if (!ctx.getProcessFrame) return ctx.nowFn() - ctx.createdAt >= TITLE_INPUT_GATE_MS;
  const frame = ctx.getProcessFrame();
  // Approved ROP1-B21 (S07-02): the APK recloses title input when gameFrame wraps past 1000 to 0..9; the port latches titleGateOpen once frame > 9.
  if (Number.isInteger(frame) && frame > 9) {
    ctx.titleGateOpen = true;
    return true;
  }
  return false;
}

export function bumpTitleRevision(/** @type {any} */ ctx) {
  ctx.revision += 1;
  ctx.generation += 1;
}

export function titleNoChange(/** @type {any} */ ctx) {
  return { next: ctx.current, intent: null, changed: false };
}

function snapshotTitleState(/** @type {any} */ ctx, /** @type {any} */ draft) {
  const next = Object.freeze({
    owner: ctx.owner,
    packId: ctx.packId,
    view: draft.view,
    mainSelected: draft.mainSelected,
    anim: draft.anim,
    newSelected: draft.newSelected,
    confirm: draft.confirm === null ? null : Object.freeze({ ...draft.confirm }),
    endingSelected: draft.endingSelected,
    endingDetail: draft.endingDetail === null ? null : Object.freeze({ ...draft.endingDetail }),
    hasCheckpoint: draft.hasCheckpoint,
    canNewCycle: draft.canNewCycle,
    revision: draft.revision,
    generation: draft.generation,
  });
  ctx.current = next;
  return next;
}

export function editTitleState(/** @type {any} */ ctx, /** @type {any} */ mutate) {
  const entered = ctx.current;
  const draft = {
    view: entered.view,
    mainSelected: entered.mainSelected,
    anim: entered.anim,
    newSelected: entered.newSelected,
    confirm: entered.confirm,
    endingSelected: entered.endingSelected,
    endingDetail: entered.endingDetail,
    hasCheckpoint: entered.hasCheckpoint,
    canNewCycle: entered.canNewCycle,
    revision: ctx.revision,
    generation: ctx.generation,
  };
  mutate(draft);
  // A key that opens the popup retains MainFrame's point. PointXY on
  // NewGame (or any other owner) clears it instead (0x595c0/0x59f6c).
  if (draft.view !== 'confirm' && draft.view !== 'delete-notice') ctx.pendingConfirmTouch = null;
  if (draft.view !== 'new') ctx.pendingNewTouch = null;
  if (draft.view !== 'main') ctx.pendingMainTouch = null;
  // Opening detail installs AnyPointOK without clearing the grid's point.
  // Returning to the grid installs PointXY and clears it instead.
  if ((draft.view !== 'endings' && draft.view !== 'ending-detail')
    || (entered.view === 'ending-detail' && draft.view !== 'ending-detail')) {
    ctx.pendingEndingTouch = null;
  }
  draft.revision = ctx.revision;
  draft.generation = ctx.generation;
  return snapshotTitleState(ctx, draft);
}

/** Fresh confirmation always offers exactly two options. */
export function openFreshTitleConfirm(/** @type {any} */ ctx) {
  // NewGameSub_SetElementFunc: initial 아니오(1) only when a
  // checkpoint exists AND this is fresh confirmation, else 예(0).
  const sel = ctx.hasCheckpoint ? 1 : 0;
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'confirm';
    draft.confirm = { kind: 'fresh', maxSel: 1, sel, hasFile: ctx.hasCheckpoint };
  });
  return { next, intent: null, changed: true };
}

export function openContinueTitleConfirm(/** @type {any} */ ctx) {
  const maxSel = ctx.canNewCycle ? 2 : 1;
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'confirm';
    draft.confirm = { kind: 'continue', maxSel, sel: 0, hasFile: ctx.hasCheckpoint };
  });
  return { next, intent: null, changed: true };
}

/**
 * Enter the title-owned deletion-acknowledgement notice
 * (`setPopupMsg(1,14,80)` stores linked RTCM14; `NewGameSub_Render`
 * draws the retained fresh confirmation, then the small popup last).
 * The notice starts UNARMED so the confirming input already in flight
 * can never acknowledge it; the host arms it via `armDeleteNotice()`
 * after the notice is mounted, painted, and focused. The next armed
 * key of any kind or game-frame touch acknowledges (native
 * `NewGameSub_keyPressDelete` semantics); there is no cancel path.
 */

export function showTitleDeleteNotice(/** @type {any} */ ctx, /** @type {any} */ text, /** @type {any} */ { deferArmUntilPaint = false } = {}) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('native-title-menu: delete notice text must be a non-empty string');
  }
  ctx.noticeArmed = false;
  ctx.noticeArmPending = deferArmUntilPaint;
  ctx.noticeConfirmation = ctx.current.view === 'confirm' ? ctx.current.confirm
    : { kind: 'fresh', maxSel: 1, sel: 0, hasFile: true };
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'delete-notice';
    draft.confirm = { kind: 'delete-notice', text };
  });
  return { next, intent: null, changed: true };
}

/** Arm the mounted deletion notice for explicit acknowledgement. */
export function armTitleDeleteNotice(/** @type {any} */ ctx) {
  ctx.noticeArmed = true;
  ctx.noticeArmPending = false;
  return ctx.current;
}

/**
 * Bypass the title input gate for a synthetic loader-5 entry.
 * LoadFrame_Finalize 0x4d674-0x4d688 installs MenuFrame_SetElementFunc
 * directly (never through TitleFrame_KeyPressed 0x5e1e8), so the
 * host's backToTitle({ mainMenu: true }) synthetic dismissal is not
 * player input and must not be gated. No state change and no revision
 * bump: in-flight paints stay valid, the counter stays frozen.
 */

export function skipTitleGate(/** @type {any} */ ctx) {
  ctx.titleGateOpen = true;
  return ctx.current;
}

export function backToTitleNew(/** @type {any} */ ctx, /** @type {any} */ row) {
  bumpTitleRevision(ctx);
  const next = editTitleState(ctx, (/** @type {any} */ draft) => {
    draft.view = 'new';
    draft.confirm = null;
    draft.newSelected = row;
  });
  return { next, intent: null, changed: true };
}
