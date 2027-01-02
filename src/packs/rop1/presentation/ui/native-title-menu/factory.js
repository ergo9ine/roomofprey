// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { NEW_CYCLE_ENDING_ID, normalizeCheckpointPreview, normalizeEndingSource } from './shared.js';
import { freezeTitleInitialState, titleInputOpen, showTitleDeleteNotice, armTitleDeleteNotice, skipTitleGate } from './state.js';
import { completeTitleDismiss, pressTitleKey } from './press.js';
import { touchTitleMenu } from './touch.js';
import { beginTitleConfirmRender, endTitleConfirmRender, commitTitlePaint, isCurrentTitlePlan, titlePaintIdentity, invalidateTitleMenu, paintTitleState, titleNewCancelPending, consumeTitleBgmRequest, consumeTitlePaintIntent } from './paint.js';

/**
 * Pure ending-grid model over immutable inputs. `catalogReader` is an
 * optional `{ title(id), outline(id) }` pair; locked ids are NEVER
 * passed to it, so locked title/outline/details cannot leak through
 * this model. Navigation follows the exact native table rules
 * (`shiftTableUp/Down/Horizontal`); there is no detail pagination in
 * these handlers.
 */
export function createNativeTitleMenu(/** @type {any} */ options = {}) {
  const ctx = createTitleMenuContext(options);
  return {
    get state() { return ctx.current; },
    get isConfirmRenderActive() { return ctx.confirmRenderInputs !== null; },
    get newCancelPending() { return titleNewCancelPending(ctx); },
    get paintState() { return paintTitleState(ctx); },
    get owner() { return ctx.owner; },
    get policy() { return ctx.policy; },
    get checkpointPreview() { return ctx.checkpointPreview; },
    get endings() { return ctx.endings; },
    get lastPaintedPlan() { return ctx.lastPaintedPlan; },
    consumeTitleBgmRequest: () => consumeTitleBgmRequest(ctx),
    pressKey: (/** @type {any} */ key) => pressTitleKey(ctx, key),
    touch: (/** @type {any} */ x, /** @type {any} */ y) => touchTitleMenu(ctx, x, y),
    beginConfirmRender: () => beginTitleConfirmRender(ctx),
    endConfirmRender: () => endTitleConfirmRender(ctx),
    commitPaint: (/** @type {any} */ plan) => commitTitlePaint(ctx, plan),
    consumePaintIntent: () => consumeTitlePaintIntent(ctx),
    isCurrentPlan: (/** @type {any} */ plan) => isCurrentTitlePlan(ctx, plan),
    paintIdentity: () => titlePaintIdentity(ctx),
    invalidate: () => invalidateTitleMenu(ctx),
    showDeleteNotice: (/** @type {any} */ text, /** @type {any} */ noticeOptions) => showTitleDeleteNotice(ctx, text, noticeOptions),
    armDeleteNotice: () => armTitleDeleteNotice(ctx),
    skipTitleGate: () => skipTitleGate(ctx),
    completeTitleDismiss: () => completeTitleDismiss(ctx),
    /**
     * Gate probe for the host/test drivers. Pack 1 latches open the
     * first time this read observes a Process counter above 9
     * (Approved ROP1-B21 / S07-02); a later wrap to 0..9 stays open.
     * Legacy callers without a counter use the elapsed-time gate.
     * skipTitleGate bypasses the gate. Input still flows only through
     * pressKey and touch.
     */
    isTitleInputOpen: () => titleInputOpen(ctx),
  };
}

/** Validated core options for the title-menu controller context. */
function createTitleMenuCore(/** @type {any} */ options) {
  const hasCheckpoint = options.hasCheckpoint === true;
  const effectivePolicy = options.patchPolicy ?? options.policy ?? getActivePatchPolicy();
  // Approved touch corrections for this surface are Pack 1 only (owner
  // decision 2026-10-28 / 2026-11-12); the component's default surface is
  // Pack 1, packs 2-6 pass their own id and keep the native rectangles.
  const packId = options.packId === undefined ? 1 : options.packId;
  if (packId !== null && !Number.isInteger(packId)) throw new TypeError('native-title-menu: packId must be an integer or null');
  const endings = normalizeEndingSource(options.endings ?? []);
  if (options.canNewCycle !== undefined) {
    throw new TypeError('native-title-menu: canNewCycle override removed; the gate always derives from ending bit 1');
  }
  const canNewCycle = endings.isUnlocked(NEW_CYCLE_ENDING_ID) === true;
  const checkpointPreview = hasCheckpoint
    ? normalizeCheckpointPreview(options.checkpointPreview ?? null)
    : null;
  if (hasCheckpoint && checkpointPreview === null) {
    throw new TypeError('native-title-menu: hasCheckpoint requires checkpointPreview metadata');
  }
  return { hasCheckpoint, effectivePolicy, packId, endings, canNewCycle, checkpointPreview };
}

/** Mutable controller context shared by the module-level dispatch helpers. */
function createTitleMenuContext(/** @type {any} */ options) {
  const { hasCheckpoint, effectivePolicy, packId, endings, canNewCycle, checkpointPreview } =
    createTitleMenuCore(options);
  // Pack1 reads the actual MainFrame Process counter, not elapsed time or
  // the independently advancing title sprite. Legacy standalone/other-pack
  // callers retain their elapsed-time gate when no counter reader is supplied.
  const getProcessFrame = typeof options.getProcessFrame === 'function' ? options.getProcessFrame : null;
  const createdAt = typeof options.createdAt === 'number' && Number.isFinite(options.createdAt)
    ? options.createdAt
    : performance.now();
  const nowFn = typeof options.now === 'function' ? options.now : () => performance.now();
  const ctx = /** @type {any} */ ({
    canNewCycle,
    checkpointPreview,
    createdAt,
    deferConfirmTouch: options.deferConfirmTouch === true,
    deferEndingMenuTouch: options.deferEndingMenuTouch === true,
    deferMainMenuTouch: options.deferMainMenuTouch === true,
    deferNewMenuTouch: options.deferNewMenuTouch === true,
    deferTitleDismiss: options.deferTitleDismiss === true,
    endings,
    getProcessFrame,
    hasCheckpoint,
    nowFn,
    owner: Object.freeze({ kind: 'native-title-menu-owner' }),
    packId,
    policy: effectivePolicy,
    // Loader-5 synthetic entries (backToTitle({ mainMenu: true })) bypass
    // the gate: native installs MenuFrame directly via LoadFrame_Finalize
    // 0x4d674-0x4d688, never through the gated TitleFrame_KeyPressed.
    titleGateOpen: false,
    titleBgmRequested: false,
    revision: 0,
    generation: 0,
    // A key-created notice arms after its initiating task. A Render-created
    // notice arms after present; queued inputs then see the active popup.
    // Arming must not invalidate the frame that created the popup.
    noticeArmed: false,
    noticeArmPending: false,
    // MainFrame_setTouchPoint latches the full point until NewGameSub_Render.
    pendingConfirmTouch: null,
    confirmRenderInputs: null,
    noticeConfirmation: null,
    pendingNewTouch: null,
    pendingMainTouch: null,
    pendingEndingTouch: null,
    paintIntent: null,
    // Approved ROP1-B289 (S08-03): the last actually painted main/new plan.
    // The Options/Help/ranking pages freeze the retained frame, so the host
    // correction reads this plan's own backdrop alpha (never the post-commit
    // stored counter, which MenuFrame_Render 0x52170 already advanced past
    // the dim draw at 11/13).
    lastPaintedPlan: null,
    current: null,
  });
  ctx.current = freezeTitleInitialState(ctx);
  return ctx;
}
