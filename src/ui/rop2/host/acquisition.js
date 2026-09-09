/** RoP2 host ADAPTER — ACQUISITION popups (EventMgr_setEvtPopup types 0..3).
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
} from '../../../render/rop2/acquisition.js';
import { makeFrameClock, makePublisher, callSeam, clientPointer, jsonCap } from './contract.js';

export function createRoP2AcquisitionAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const frames = makeFrameClock(ctx); // MainFrame[0] mirror: the arrow blink gate
  const state = { mounted: false, lastTap: null, plan: null };

  function popup() {
    const p = callSeam(ctx.session, 'popupState');
    return p && Number.isInteger(p.type) && p.type >= 0 && p.type <= 3 ? p : null;
  }

  /** The render plan accepts *ById as functions or plain id-keyed objects;
   *  loadRoP2Content ships them as real Maps (`itemById?.[id]` never hits —
   *  even the valid item id 0, the coin, threw `item 0 has no name` on every
   *  paint). Wrap the Map lookups into the function shape. */
  function contentForDraw() {
    const c = ctx.content?.() ?? {};
    const asFn = (v) => (v && typeof v === 'object' && typeof v.get === 'function' ? (id) => v.get(id) ?? null : v);
    return {
      ...c,
      itemById: asFn(c.itemById),
      charById: asFn(c.charById),
      keywordById: asFn(c.keywordById),
      profileById: asFn(c.profileById),
    };
  }

  function buildPlan() {
    const p = popup();
    if (!p) { state.plan = null; return null; }
    state.plan = describeRoP2AcquisitionDraw(p, contentForDraw(), ctx.session?.gameFrameCount ?? frames.frames);
    return state.plan;
  }

  function handlePointer(lx, ly) {
    if (!state.mounted) return null;
    if (!popup()) return null;
    state.lastTap = `${lx},${ly}:dismiss`;
    publish('rop2AcqTap', state.lastTap);
    callSeam(ctx.session, 'popupDismiss');
    return 'dismiss';
  }

  function handleKey(key) {
    if (!state.mounted) return null;
    if (!popup()) return null;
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

  return Object.freeze({
    surface: 'acquisition',
    mount() { state.mounted = true; return true; },
    stepFrame() {
      if (!state.mounted) return 0;
      return frames.step(null);
    },
    tick() {
      if (!state.mounted) return 0;
      // MainFrame_Process @0x5bfa4..0x5bfb4 increments once per gameplay frame;
      // EventMgr_drawEvtPopup @0x3a0d8 -> drawDnArrow @0x39ed4..0x39f04 draws only when MainFrame[0] % 10 <= 4.
      return frames.step(null);
    },
    paint() {
      if (!state.mounted || !ctx.ctx) return null;
      try {
        // buildPlan is inside the guard too: a bad content lookup must
        // publish rop2AcqError, never escape into the rAF pump and kill the
        // frame (the old code took the whole pump down every popup frame).
        const plan = buildPlan();
        publish('rop2Acq', plan ? 'open' : 'closed');
        if (!plan) return null;
        publish('rop2AcqType', String(plan.typeKey ?? ROP2_ACQ_TYPES[plan.type]));
        const assets = ctx.assets?.() ?? null;
        if (!assets) { publish('rop2AcqArt', 'pending'); return null; }
        const audit = paintRoP2Acquisition(ctx.ctx, plan, assets);
        if (ctx.hfPen && typeof ctx.hfPen === 'object' && audit?.penColor) {
          // ORIGINAL-BUG P2-S21-R4-08: EventMgr_drawEvtPopup @0x39f58 sets white @0x3a068-0x3a06c before message via HF_SetColor @0x52c50.
          ctx.hfPen.color = audit.penColor;
        }
        publish('rop2AcqPaint', jsonCap(audit, 2000));
        publish('rop2AcqError', '');
        return audit;
      } catch (error) {
        publish('rop2AcqError', String(error?.message ?? error));
        return null;
      }
    },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    dismiss() {
      if (!state.mounted || !popup()) return false;
      publish('rop2AcqTap', 'dismiss');
      callSeam(ctx.session, 'popupDismiss');
      return true;
    },
    unmount() { state.mounted = false; publish('rop2Acq', 'closed'); return true; },
    status() {
      const p = popup();
      return {
        mounted: state.mounted,
        open: !!p,
        type: p ? ROP2_ACQ_TYPES[p.type] : null,
        frames: frames.frames,
        arrowVisible: state.plan ? state.plan.arrowVisible : null,
        lastTap: state.lastTap,
      };
    },
    // Pure mirrors for the headless harness:
    plan: buildPlan,
  });
}
