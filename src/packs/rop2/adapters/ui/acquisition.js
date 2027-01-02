// @ts-check
/* RoP2 host ADAPTER — ACQUISITION popups (EventMgr_setEvtPopup types 0..3).
 *
 * Paints the blocking item/character/keyword/profile popup from the VM's
 * popup record via src/render/rop2/acquisition.js (plan + painter imported,
 * never re-derived) and enforces the input gate: while the popup owns input
 * every tap/key dismisses it (base dismissPopup == closeEvtPopup 0x39780;
 * the arrow blink reads the MainFrame counter the adapter ticks itself).
 *
 * ctx.session SEAM (all optional, guarded):
 *  popupState()  -> null | { type:0..3, itemId|characterRow|keywordId|profileId }
 *  popupDismiss()-> dismiss the popup and resume the script (dismissPopup)
 *
 * Dataset keys: rop2Acq (open/closed), rop2AcqType, rop2AcqPaint,
 * rop2AcqTap, rop2AcqArt, rop2AcqError.
 */
import {
  ROP2_ACQ_TYPES, describeRoP2AcquisitionDraw, paintRoP2Acquisition,
} from '../../presentation/render/acquisition.js';
import { makeFrameClock } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap } from '../../../../platform/shell/surface-contract.js';

/**
 * @typedef {any} RoP2AcquisitionCtx
 * @typedef {any} RoP2AcquisitionState
 * @typedef {(key: string, value: any) => void} RoP2AcquisitionPublish
 */

/**
 * @param {any} p
 * @param {any} plan
 * @param {number} w
 * @param {number} h
 * @returns {string | null}
 */
function planKeyOf(p, plan, w, h) {
  if (!p || !plan) return null;
  return `${p.type}:${p.itemId ?? p.characterRow ?? p.keywordId ?? p.profileId ?? ''}:${plan.arrowVisible ? 1 : 0}:${plan.draws.length}:${w}x${h}`;
}

/**
 * @param {RoP2AcquisitionState} state
 * @returns {void}
 */
function resetPaintCache(state) {
  state.lastPlanKey = null;
  state.lastAudit = null;
  state.savedBase = null;
  state.dirty = true;
}

/**
 * @param {RoP2AcquisitionCtx} ctx
 * @param {any} penColor
 * @returns {void}
 */
function syncHfPen(ctx, penColor) {
  if (ctx.hfPen && typeof ctx.hfPen === 'object' && penColor) {
    // ORIGINAL-BUG P2-S21-R4-08: EventMgr_drawEvtPopup @0x39f58 sets white @0x3a068-0x3a06c before message via HF_SetColor @0x52c50.
    ctx.hfPen.color = penColor;
  }
}

/* True when the ctx is the Rop2Fb565 shim: snapshots clone/copyFrom words. */
/**
 * @param {any} c2d
 * @returns {boolean}
 */
function fbCloneableOf(c2d) {
  const fb = c2d?.fb;
  return fb?.kind === 'rop2-fb565' && typeof fb.clone === 'function' && typeof fb.copyFrom === 'function';
}

/* Snapshot capability: fb565 clone/copyFrom fast path, else ImageData legacy. */
/**
 * @param {any} c2d
 * @returns {boolean}
 */
function canSnapOf(c2d) {
  return fbCloneableOf(c2d)
    || (typeof c2d.getImageData === 'function' && typeof c2d.putImageData === 'function');
}

/**
 * @param {RoP2AcquisitionState} state
 * @param {any} c2d
 * @param {number} w
 * @param {number} h
 * @returns {void}
 */
function captureOrRestoreBase(state, c2d, w, h) {
  const fbFast = fbCloneableOf(c2d);
  if (state.dirty) {
    if (fbFast) {
      try {
        state.savedBase = c2d.fb.clone();
      } catch {
        state.savedBase = null;
      }
      return;
    }
    try {
      state.savedBase = c2d.getImageData(0, 0, w, h);
    } catch {
      state.savedBase = null;
    }
    return;
  }
  if (fbFast && state.savedBase?.kind === 'rop2-fb565') {
    try {
      c2d.fb.copyFrom(state.savedBase);
    } catch { /* expected: ignore framebuffer restore failure */ }
    return;
  }
  if (state.savedBase) {
    try {
      c2d.putImageData(state.savedBase, 0, 0);
    } catch { /* expected: ignore readback restore failure */ }
  }
}

/**
 * @param {RoP2AcquisitionCtx} ctx
 * @returns {any}
 */
function popupOf(ctx) {
  const p = callSeam(ctx.session, 'popupState');
  return p && Number.isInteger(p.type) && p.type >= 0 && p.type <= 3 ? p : null;
}

/* The render plan accepts *ById as functions or plain id-keyed objects;
 *  loadRoP2Content ships them as real Maps (`itemById?.[id]` never hits —
 *  even the valid item id 0, the coin, threw `item 0 has no name` on every
 *  paint). Wrap the Map lookups into the function shape. */
/**
 * @param {RoP2AcquisitionCtx} ctx
 * @returns {any}
 */
function contentForDrawOf(ctx) {
  const c = ctx.content?.() ?? {};
  const asFn = /** @type {(v: any) => any} */ ((v) => (v && typeof v === 'object' && typeof v.get === 'function' ? (/** @param {any} id */ (id) => v.get(id) ?? null) : v));
  return {
    ...c,
    itemById: asFn(c.itemById),
    charById: asFn(c.charById),
    keywordById: asFn(c.keywordById),
    profileById: asFn(c.profileById),
  };
}

/**
 * @param {RoP2AcquisitionState} state
 * @param {RoP2AcquisitionCtx} ctx
 * @param {any} frames
 * @param {any} [prePopup]
 * @returns {any}
 */
function buildPlanOf(state, ctx, frames, prePopup) {
  const p = prePopup === undefined ? popupOf(ctx) : prePopup;
  if (!p) { state.plan = null; return null; }
  state.plan = describeRoP2AcquisitionDraw(p, contentForDrawOf(ctx), ctx.session?.gameFrameCount ?? frames.frames);
  return state.plan;
}

/**
 * @param {RoP2AcquisitionCtx} ctx
 * @param {RoP2AcquisitionState} state
 * @param {RoP2AcquisitionPublish} publish
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
function handlePointerOf(ctx, state, publish, lx, ly) {
  if (!state.mounted) return null;
  if (!popupOf(ctx)) return null;
  state.lastTap = `${lx},${ly}:dismiss`;
  publish('rop2AcqTap', state.lastTap);
  callSeam(ctx.session, 'popupDismiss');
  return 'dismiss';
}

/**
 * @param {RoP2AcquisitionCtx} ctx
 * @param {RoP2AcquisitionState} state
 * @param {RoP2AcquisitionPublish} publish
 * @param {string} key
 * @returns {any}
 */
function handleKeyOf(ctx, state, publish, key) {
  if (!state.mounted) return null;
  if (!popupOf(ctx)) return null;
  // EventMgr_KeyPressed over an event popup (isNtPopup @0x397ac): OK/'5'
  // (isOkKey @0x3d36c → @0x3d3ec → closeEvtPopup @0x3d470) and '#'
  // (@0x3d378 → @0x3d380) close it; CLR and the arrows fall out of the
  // table (@0x3d37c `cmp #0x23; bne return`) — consumed, popup stays.
  if (key !== 'OK' && key !== 'Enter' && key !== '#') {
    state.lastTap = `key:${key}:consume`;
    publish('rop2AcqTap', state.lastTap);
    return 'consume';
  }
  state.lastTap = `key:${key}:dismiss`;
  publish('rop2AcqTap', state.lastTap);
  callSeam(ctx.session, 'popupDismiss');
  return 'dismiss';
}

/**
 * @param {RoP2AcquisitionCtx} [ctx]
 * @returns {any}
 */
export function createRoP2AcquisitionAdapter(ctx = {}) {
  const publish = /** @type {RoP2AcquisitionPublish} */ (makePublisher(ctx));
  const frames = /** @type {any} */ (makeFrameClock(ctx)); // MainFrame[0] mirror: the arrow blink gate
  /** @type {RoP2AcquisitionState} */
  const state = {
    mounted: false,
    lastTap: null,
    plan: null,
    lastPlanKey: null,
    lastAudit: null,
    dirty: true,
    savedBase: null,
  };
  const handlePointer = /** @type {(lx: number, ly: number) => any} */ ((lx, ly) => handlePointerOf(ctx, state, publish, lx, ly));
  const handleKey = /** @type {(key: string) => any} */ ((key) => handleKeyOf(ctx, state, publish, key));

  return Object.freeze({
    surface: 'acquisition',
    /** @returns {boolean} */
    mount() { state.mounted = true; return true; },
    /** @returns {number} */
    stepFrame() {
      if (!state.mounted) return 0;
      return frames.step(null);
    },
    /** @returns {number} */
    tick() {
      if (!state.mounted) return 0;
      // MainFrame_Process @0x5bfa4..0x5bfb4 increments once per gameplay frame;
      // EventMgr_drawEvtPopup @0x3a0d8 -> drawDnArrow @0x39ed4..0x39f04 draws only when MainFrame[0] % 10 <= 4.
      return frames.step(null);
    },
    /** @returns {any} */
    paint() {
      if (!state.mounted || !ctx.ctx) return null;
      try {
        // buildPlan is inside the guard too: a bad content lookup must
        // publish rop2AcqError, never escape into the rAF pump and kill the
        // frame (the old code took the whole pump down every popup frame).
        const p = popupOf(ctx);
        const plan = buildPlanOf(state, ctx, frames, p);
        publish('rop2Acq', plan ? 'open' : 'closed');
        if (!plan) {
          resetPaintCache(state);
          return null;
        }
        publish('rop2AcqType', String(plan.typeKey ?? (/** @type {any} */ (ROP2_ACQ_TYPES))[plan.type]));
        const assets = ctx.assets?.() ?? null;
        if (!assets) { publish('rop2AcqArt', 'pending'); return null; }
        const c2d = ctx.ctx;
        const canSnap = canSnapOf(c2d);
        const w = ctx.canvas?.width ?? 240;
        const h = ctx.canvas?.height ?? 400;
        const planKey = planKeyOf(p, plan, w, h);
        if (canSnap && !state.dirty && state.lastPlanKey === planKey) {
          syncHfPen(ctx, state.lastAudit?.penColor);
          return state.lastAudit;
        }
        if (canSnap) captureOrRestoreBase(state, c2d, w, h);
        const audit = /** @type {any} */ (paintRoP2Acquisition(c2d, plan, assets));
        state.dirty = false;
        state.lastPlanKey = planKey;
        state.lastAudit = audit;
        syncHfPen(ctx, audit?.penColor);
        publish('rop2AcqPaint', jsonCap(audit, 2000));
        publish('rop2AcqError', '');
        return audit;
      } catch (error) {
        publish('rop2AcqError', String((/** @type {any} */ (error))?.message ?? error));
        return null;
      }
    },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    /** @returns {boolean} */
    dismiss() {
      if (!state.mounted || !popupOf(ctx)) return false;
      publish('rop2AcqTap', 'dismiss');
      callSeam(ctx.session, 'popupDismiss');
      return true;
    },
    /** @returns {boolean} */
    invalidate() {
      state.dirty = true;
      state.savedBase = null;
      return true;
    },
    /** @returns {boolean} */
    unmount() {
      state.mounted = false;
      resetPaintCache(state);
      publish('rop2Acq', 'closed');
      return true;
    },
    /** @returns {any} */
    status() {
      const p = popupOf(ctx);
      return {
        mounted: state.mounted,
        open: !!p,
        type: p ? (/** @type {any} */ (ROP2_ACQ_TYPES))[p.type] : null,
        frames: frames.frames,
        arrowVisible: state.plan ? state.plan.arrowVisible : null,
        lastTap: state.lastTap,
      };
    },
    // Pure mirrors for the headless harness:
    plan: /** @type {(prePopup?: any) => any} */ ((prePopup) => buildPlanOf(state, ctx, frames, prePopup)),
  });
}
