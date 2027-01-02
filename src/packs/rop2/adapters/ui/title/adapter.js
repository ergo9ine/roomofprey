// @ts-check
/* Rop2 title adapter — adapter module (split from title.js; the title.js facade is the public entrypoint). */
import { clientPointer } from '../../../../../platform/shell/surface-contract.js';
import { createTitleRuntime, invalidateDraw } from './runtime.js';
import { flushTitleHostFrameTail } from './transitions.js';
import { dismissTitleOverlay } from './overlay.js';
import { handleTitlePointer } from './pointer.js';
import { handleTitleKey, consumeTitleRenderTailTouch } from './key.js';
import { stageTitleInputFramePlan, discardTitleStagedFramePlan } from './plans.js';
import { hideNotifyNetMenu, resolveTitleFramePlan, paintTitleFrame } from './paint.js';
import { tickTitleAdapter, mountTitleAdapter, unmountTitleAdapter, getTitleAdapterStatus, paintTitleMenuFrameBack } from './frame.js';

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
