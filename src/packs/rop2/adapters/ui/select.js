// @ts-check
/* RoP2 host ADAPTER — op64/65 SELECT BOX popup (EventMgr owner).
 *
 * Renders + routes the VM-published select state. The VM owns the countdown
 * (session.select.timerElapsedMs via advanceGameClock) and the close
 * animation phase — this adapter NEVER re-clocks it: it paints whatever the
 * frozen src/render/rop2/select.js table describes and forwards input through
 * the seam. Paint execution: `paintRoP2SelectPlan` on top of the room layer
 * (host owns stacking).
 *
 * ctx.session SEAM (all optional, guarded):
 *  selectState() -> null | { options:[{labelText}], selected, closePhase,
 *                              timerTotalSec, timerElapsedMs, displaySeconds, id, opcode }
 *  selectMove(row)            move cursor to a row (MenuFrame
 *                             SelectTouchMenuList / pickSelectRow)
 *  selectShift(delta)         key up/down (moveSelectCursor ±1)
 *  selectShowY() -> int       the LIVE map origin, Map_getShowY @0x5d010
 *                             (0 when the seam is absent — a bare room)
 *  selectConfirm(row, id)     two-tap confirm (beginSelectConfirm; the id is
 *                             the occurrence guard)
 *  selectBack()               back zone / key -16 (open the game menu — the
 *                             native pauses the countdown host-side)
 *
 * Dataset keys: rop2Select (open/closed), rop2SelectSel, rop2SelectOp (64/65),
 * rop2SelectTimer (JSON), rop2SelectPaint, rop2SelectTap, rop2SelectError.
 */
import {
  rop2SelectGeometryFromTexts, selectRowAt, selectTapOutcome,
  selectBackZoneAt, describeRoP2SelectDraw,
  describeRoP2SelectClrMenu, paintRoP2SelectPlan,
} from '../../presentation/render/select.js';
import { ROP2_SELECT, rop2SelectTimerValue } from '../../domain/select-rules.js';
import { makePublisher, callSeam, clientPointer, jsonCap } from '../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {any} RoP2SelectCtx
 * @typedef {any} RoP2SelectState
 * @typedef {(key: string, value: any) => void} RoP2SelectPublish
 */

/**
 * @param {any} raw
 * @param {any} policy
 * @param {string} site
 * @returns {number}
 */
function resolveSelectElapsedMs(raw, policy, site) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  if (num < 0 && applyRoP2Patch(policy, 'ROP2-B24', site, { rawElapsedMs: num })) {
    return 0;
  }
  return num;
}

/**
 * @param {any} sel
 * @param {any} plan
 * @param {any} policy
 * @returns {string | null}
 */
function planKeyOfSel(sel, plan, policy) {
  if (!sel || !plan) return null;
  const timed = Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0;
  // ORIGINAL-BUG P2-S01-R5-01: pass signed negative timerElapsedMs through to rop2SelectTimerValue without zero-clamping
  const elapsedMs = resolveSelectElapsedMs(
    sel.timerElapsedMs,
    resolveRoP2PatchPolicy(policy),
    'EventMgr_drawSTimer:clamp-negative-elapsed-key',
  );
  const tVal = timed
    ? (Number.isInteger(sel.displaySeconds) && sel.displaySeconds >= 0
      ? sel.displaySeconds
      : rop2SelectTimerValue(sel.timerTotalSec, elapsedMs).displaySeconds)
    : '';
  return `${sel.id ?? ''}:${sel.selected ?? 0}:${plan.closePhase ?? 0}:${tVal}:${plan.boxX}:${plan.boxY}:${plan.draws.length}`;
}

/**
 * @param {RoP2SelectCtx} ctx
 * @returns {any}
 */
function selectOf(ctx) {
  const sel = callSeam(ctx.session, 'selectState');
  return sel && Array.isArray(sel.options) && sel.options.length >= 2 ? sel : null;
}

/* LIVE device words — the canvas IS _lcdG (DM_Initialize @0x37de8):
 *  W = canvas.width, H = canvas.height, CX = W>>1 (never baked). */
/**
 * @param {RoP2SelectCtx} ctx
 * @returns {{ lcdW: number | undefined, lcdH: number | undefined }}
 */
function deviceRectOf(ctx) {
  const canvas = ctx.canvas;
  const lcdW = Number.isInteger(canvas?.width) && canvas.width > 0 ? canvas.width : undefined;
  const lcdH = Number.isInteger(canvas?.height) && canvas.height > 0 ? canvas.height : undefined;
  return { lcdW, lcdH };
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {any} sel
 * @returns {any}
 */
function geometryForSel(ctx, sel) {
  const { lcdW, lcdH } = deviceRectOf(ctx);
  // EventMgr_setSelect hangs the box off the LIVE map origin (@0x3c7d4:
  // boxY = showY + ((H-74-showY)-contentH)>>1) — paint and hit zones share
  // this geometry, so both follow it.
  const rawShowY = callSeam(ctx.session, 'selectShowY');
  const showY = Number.isInteger(rawShowY) ? rawShowY : 0;
  return rop2SelectGeometryFromTexts(sel.options.map(/** @param {any} o */ (o) => String(o.labelText ?? '')), { lcdW, lcdH, showY });
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @param {any} sel
 * @returns {any}
 */
function buildPlanSel(ctx, state, publish, sel) {
  if (!sel) return null;
  const geometry = geometryForSel(ctx, sel);
  state.geometry = geometry;
  const timed = Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0;
  const timer = timed
    ? {
      totalSec: sel.timerTotalSec,
      // ORIGINAL-BUG P2-S01-R5-01: preserve signed negative timerElapsedMs for EventMgr_drawSTimer (@0x3d77c-@0x3d8dc)
      elapsedMs: resolveSelectElapsedMs(
        sel.timerElapsedMs,
        resolveRoP2PatchPolicy(ctx.policy),
        'EventMgr_drawSTimer:clamp-negative-elapsed',
      ),
      ...(Number.isInteger(sel.displaySeconds) && sel.displaySeconds >= 0 ? { displaySeconds: sel.displaySeconds } : {}),
    }
    : null;
  const plan = /** @type {any} */ (describeRoP2SelectDraw({
    geometry,
    texts: sel.options.map(/** @param {any} o @param {number} i */ (o, i) => String(o.labelText ?? `?${i}?`)),
    sel: Number.isInteger(sel.selected) ? Math.max(0, Math.min(geometry.rows.length - 1, sel.selected)) : 0,
    timer,
    // The frame's DRAWN phase: drawSelect reads +0x1c at its head
    // (@0x3d918-0x3d950 / @0x3dc38) — the expiry frame (drawSTimer commits
    // mid-frame @0x3d760) still paints open (seam `paintPhase` 0).
    closePhase: Number.isInteger(sel.paintPhase) ? sel.paintPhase
      : (Number.isInteger(sel.closePhase) ? sel.closePhase : 0),
  }));
  state.plan = plan;
  if (timer) {
    const t = rop2SelectTimerValue(timer.totalSec, timer.elapsedMs);
    const displaySeconds = Number.isInteger(timer.displaySeconds) && timer.displaySeconds >= 0
      ? timer.displaySeconds
      : t.displaySeconds;
    const expired = displaySeconds <= 0;
    publish('rop2SelectTimer', jsonCap({ ...timer, ...t, displaySeconds, expired }));
    publish('rop2SelectExpired', expired ? '1' : '0');
  } else {
    publish('rop2SelectTimer', '');
    publish('rop2SelectExpired', '0');
  }
  return plan;
}

/* SEL+0x1c != 0 (the answer is committed, the close fade runs): every
 *  owner arm returns first — EventMgr_checkTouchPoint @0x39b24-0x39b34
 *  (`ldr [sel,#0x1c]; cmp #0; beq`, else MainFrame_initTouchPoint: no back
 *  zone, no row move, no confirm) and EventMgr_KeyPressed's OK @0x3d3b0,
 *  UP/DOWN @0x3d428, CLR @0x3d448 and '7'/'9' @0x3d32c guards. */
/**
 * @param {any} sel
 * @returns {boolean}
 */
function answeredSel(sel) {
  return Number.isInteger(sel.closePhase) && sel.closePhase !== 0;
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

/**
 * @param {RoP2SelectState} state
 * @param {any} c2d
 * @param {number} w
 * @param {number} h
 * @returns {void}
 */
function captureOrRestoreSelectBase(state, c2d, w, h) {
  const fbFast = fbCloneableOf(c2d);
  if (state.dirty) {
    if (fbFast) {
      try { state.savedBase = c2d.fb.clone(); } catch { state.savedBase = null; }
    } else if (typeof c2d.getImageData === 'function') {
      try { state.savedBase = c2d.getImageData(0, 0, w, h); } catch { state.savedBase = null; }
    }
    return;
  }
  if (fbFast && state.savedBase?.kind === 'rop2-fb565') {
    try { c2d.fb.copyFrom(state.savedBase); } catch { /* expected: ignore framebuffer restore failure */ }
  } else if (state.savedBase && typeof c2d.putImageData === 'function') {
    try { c2d.putImageData(state.savedBase, 0, 0); } catch { /* expected: ignore readback restore failure */ }
  }
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @param {number} lx
 * @param {number} ly
 * @returns {any}
 */
function handlePointerSel(ctx, state, publish, lx, ly) {
  if (!state.mounted) return null;
  const sel = selectOf(ctx);
  if (!sel) return null;
  if (answeredSel(sel)) {
    state.lastTap = `${lx},${ly}:answered`;
    publish('rop2SelectTap', state.lastTap);
    return 'answered';
  }
  const geometry = geometryForSel(ctx, sel);
  // Back zones first (MenuFrame_selectClear 0x61c28 precedes the row scan).
  const { lcdW, lcdH } = deviceRectOf(ctx);
  if (selectBackZoneAt(lx, ly, { lcdW, lcdH }) >= 0) {
    state.lastTap = 'back';
    publish('rop2SelectTap', 'back');
    (/** @type {any} */ (callSeam))(ctx.session, 'selectBack', { touch: true });
    return 'back';
  }
  const selected = Number.isInteger(sel.selected) ? sel.selected : 0;
  const row = selectRowAt(lx, ly, geometry, {
    sel: selected,
    currentSel: selected,
    policy: resolveRoP2PatchPolicy(ctx.policy),
  });
  const verdict = selectTapOutcome(row, selected);
  state.lastTap = `${lx},${ly}:${verdict}`;
  publish('rop2SelectTap', state.lastTap);
  if (verdict === 'move') { (/** @type {any} */ (callSeam))(ctx.session, 'selectMove', row); return 'move'; }
  // The tap is serviced inside EventMgr_Render (EventMgr_checkTouchPoint @0x3fcb8), AFTER
  // this frame's MainFrame_Process @0x68c80/@0x5bf9c: `via.touch` lets the VM order the
  // initTextBox zero after that step.
  if (verdict === 'confirm') { (/** @type {any} */ (callSeam))(ctx.session, 'selectConfirm', row, sel.id, { touch: true }); return 'confirm'; }
  return 'none';
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {string} key
 * @returns {any}
 */
function handleKeySel(ctx, state, key) {
  if (!state.mounted) return null;
  const sel = selectOf(ctx);
  if (!sel) return null;
  if (answeredSel(sel)) return 'answered';
  if (key === 'up') { (/** @type {any} */ (callSeam))(ctx.session, 'selectShift', -1); return 'shift:-1'; }
  if (key === 'down') { (/** @type {any} */ (callSeam))(ctx.session, 'selectShift', 1); return 'shift:1'; }
  if (key === 'OK' || key === 'Enter') {
    callSeam(ctx.session, 'selectConfirm', Number.isInteger(sel.selected) ? sel.selected : 0, sel.id);
    return 'confirm';
  }
  if (key === 'CLR' || key === 'Escape' || key === 'Backspace') {
    callSeam(ctx.session, 'selectBack');
    return 'back';
  }
  return null;
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @returns {any}
 */
function paintClosedSelect(ctx, state, publish) {
  publish('rop2SelectSel', '');
  const retiring = callSeam(ctx.session, 'selectRetiring') === true;
  state.lastPlanKey = null;
  state.lastAudit = null;
  state.savedBase = null;
  state.dirty = true;
  if (!retiring) return null;
  const assets = ctx.assets?.() ?? null;
  if (!assets) { publish('rop2SelectArt', 'pending'); return null; }
  try {
    const clrPlan = describeRoP2SelectClrMenu(deviceRectOf(ctx));
    const audit = /** @type {any} */ (paintRoP2SelectPlan(ctx.ctx, clrPlan, assets));
    state.lastAudit = audit;
    publish('rop2SelectPaint', jsonCap(audit, 2000));
    publish('rop2SelectError', '');
    return audit;
  } catch (error) {
    publish('rop2SelectError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @param {any} sel
 * @returns {any}
 */
function paintOpenSelect(ctx, state, publish, sel) {
  const plan = buildPlanSel(ctx, state, publish, sel);
  publish('rop2SelectSel', String(sel.selected ?? 0));
  const inferred = sel.options.length === ROP2_SELECT.ops[64].rows ? 64 : 65;
  publish('rop2SelectOp', String(Number.isInteger(sel.opcode) ? sel.opcode : inferred));
  const assets = ctx.assets?.() ?? null;
  if (!assets) { publish('rop2SelectArt', 'pending'); return null; }

  const planKey = planKeyOfSel(sel, plan, ctx.policy);
  if (!state.dirty && state.lastPlanKey === planKey) {
    return state.lastAudit;
  }

  try {
    const c2d = ctx.ctx;
    const w = ctx.canvas?.width ?? 240;
    const h = ctx.canvas?.height ?? 400;
    captureOrRestoreSelectBase(state, c2d, w, h);

    const audit = /** @type {any} */ (paintRoP2SelectPlan(c2d, plan, assets));
    state.dirty = false;
    state.lastPlanKey = planKey;
    state.lastAudit = audit;
    publish('rop2SelectPaint', jsonCap(audit, 2000));
    publish('rop2SelectError', '');
    return audit;
  } catch (error) {
    publish('rop2SelectError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  }
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @returns {any}
 */
function paintSelectOf(ctx, state, publish) {
  if (!state.mounted || !ctx.ctx) return null;
  const sel = selectOf(ctx);
  publish('rop2Select', sel ? 'open' : 'closed');
  if (!sel) return paintClosedSelect(ctx, state, publish);
  return paintOpenSelect(ctx, state, publish, sel);
}

/**
 * @param {RoP2SelectCtx} ctx
 * @param {RoP2SelectState} state
 * @param {RoP2SelectPublish} publish
 * @returns {any}
 */
function planOfSel(ctx, state, publish) {
  const sel = selectOf(ctx);
  if (sel) return buildPlanSel(ctx, state, publish, sel);
  return callSeam(ctx.session, 'selectRetiring') === true ? describeRoP2SelectClrMenu(deviceRectOf(ctx)) : null;
}

/**
 * @param {RoP2SelectCtx} [ctx]
 * @returns {any}
 */
export function createRoP2SelectAdapter(ctx = {}) {
  const publish = /** @type {RoP2SelectPublish} */ (makePublisher(ctx));
  /** @type {RoP2SelectState} */
  const state = {
    mounted: false,
    lastTap: null,
    geometry: null,
    plan: null,
    lastPlanKey: null,
    lastAudit: null,
    dirty: true,
    savedBase: null,
  };
  const handlePointer = /** @type {(lx: number, ly: number) => any} */ ((lx, ly) => handlePointerSel(ctx, state, publish, lx, ly));
  const handleKey = /** @type {(key: string) => any} */ ((key) => handleKeySel(ctx, state, key));

  return Object.freeze({
    surface: 'select',
    /** @returns {boolean} */
    mount() { state.mounted = true; return true; },
    /** @returns {number} */
    tick() { return 0; }, // the countdown is VM-owned; nothing to accumulate here
    /** @returns {any} */
    paint() { return paintSelectOf(ctx, state, publish); },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    /** @returns {boolean} */
    dismiss() { // CLR semantics: the back zone / key -16 path
      if (!state.mounted || !selectOf(ctx) || answeredSel(selectOf(ctx))) return false;
      callSeam(ctx.session, 'selectBack');
      publish('rop2SelectTap', 'dismiss');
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
      state.dirty = true;
      state.savedBase = null;
      state.lastPlanKey = null;
      state.lastAudit = null;
      publish('rop2Select', 'closed');
      return true;
    },
    /** @returns {any} */
    status() {
      const sel = selectOf(ctx);
      return {
        mounted: state.mounted,
        open: !!sel,
        rows: sel ? sel.options.length : 0,
        selected: sel?.selected ?? null,
        opcode: sel?.opcode ?? null,
        lastTap: state.lastTap,
      };
    },
    // Pure-state mirrors for the headless harness (no ctx.ctx needed):
    /** @returns {any} */
    plan() { return planOfSel(ctx, state, publish); },
    /** @returns {any} */
    geometry() { const sel = selectOf(ctx); return sel ? geometryForSel(ctx, sel) : null; },
  });
}
