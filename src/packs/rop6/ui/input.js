/** RoP6 UI input reducer: touch session -> named handler + engine event.
 *
 * Faithful port of `cflUi::ProcessInputEvent_Touch` @0x1b3631 (touch codes
 * 6/7/10 via the `tbb` @0x1b364e with table bytes `5c 42 25 25 03 25` —
 * press->@0x1b370e, move->@0x1b36dc, release->@0x1b365e, 8/9/11 share the
 * @0x1b36a2 arm and are the pinch parser's), `cflUi::FireEvent` @0x1bb280
 * (modal gate @0x1bb28a), `cflUiElement::ProcTouchEvent` @0x1b8310 (bit15
 * skips the impl and bubbles to the parent @0x1b8320-0x1b8330; a nonzero
 * impl result stops @0x1b8342), `cflUiPanel::ProcTouchEventImpl` @0x1bc734
 * (bit16 swallows @0x1bc740; code 6 skips the re-test @0x1bc75a-0x1bc766,
 * other codes recompute `BeenHit(x,y,1)` through vtable+0x88 @0x1bc77a),
 * and `cflUiForm::CheckAreaTouchTypeState` @0x1be48d.
 *
 * PACK-6-SPECIFIC semantics that differ from pack 5's port (byte-proven,
 * NOT inherited):
 *  - the reducer's own move/release re-test uses `IsAreaInner` (vtable+0x8c
 *    @0x1b3660/@0x1b36f4) — NO bit15/bit16 skip — while the PANEL handler
 *    recomputes with `BeenHit` (vtable+0x88 @0x1bc77a);
 *  - a MOVE that leaves the captured control still FIRES the handler at the
 *    captured element (@0x1b3762 hover-transfer -> @0x1b3784 -> @0x1b36cc
 *    `bl FireEvent`). Pack 5's bytes do the same (@0x199cb8 -> @0x199d54 ->
 *    @0x199d5a -> `bl #0x19dcb4`); pack 5's PORT modelled it as a silent
 *    hover move. Here the engine behavior is the model.
 *
 * Activation is release-inside (touch type 3, @0x1be4b0-0x1be4bc); game
 * handlers gate on it (e.g. `TitleMenu::m_pnlTouch_AllOver__OnKeypress`
 * @0x17dd54 `cmp r0,#3; beq act`). Pure: no canvas, no DOM.
 *
 * Record: `.analysis/rop6/audit/J-ui.md`.
 * @module ui/rop6/input
 */
import { rop6UiError } from './errors.js';
import { beenHit, isAreaInner, formHitAt } from './hittest.js';
import { ROP6_ID_DRAG_MASK, ROP6_ID_MODAL_MASK } from './forms.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

// Event codes, `u8[ev+6]`, built by `cflTouchSession::ProcIncomingTouchImpl`:
export const ROP6_TOUCH_PRESS = 6; // @0x1e085a
export const ROP6_TOUCH_MOVE = 7; // @0x1e08dc
export const ROP6_TOUCH_RELEASE = 10; // @0x1e09c0
export const ROP6_KEY_DOWN = 4; // `ProcessInputEvent` 0x30>>code @0x1b2f40-0x1b2f50
export const ROP6_KEY_UP = 5; // consumed there; key delivery never reaches forms

// Touch types, `CheckAreaTouchTypeState` @0x1be48d:
//   code 6 -> 1 (@0x1be4be); code 7 -> hit?1:2 (@0x1be4a2-0x1be4aa, the
//   compare+remap read through its `ite eq`); code 10 -> hit==1?3:4
//   (@0x1be4b0-0x1be4b8); else 0 (@0x1be49c).
export const ROP6_TOUCHTYPE_OTHER = 0;
export const ROP6_TOUCHTYPE_PRESS = 1; // press, or move-inside
export const ROP6_TOUCHTYPE_MOVE_OUT = 2;
export const ROP6_TOUCHTYPE_RELEASE_IN = 3; // <- activation
export const ROP6_TOUCHTYPE_RELEASE_OUT = 4;

/** `CheckAreaTouchTypeState` @0x1be48d. */
export function touchType(touchCode, hit) {
  if (touchCode === ROP6_TOUCH_RELEASE) return hit ? ROP6_TOUCHTYPE_RELEASE_IN : ROP6_TOUCHTYPE_RELEASE_OUT;
  if (touchCode === ROP6_TOUCH_PRESS) return ROP6_TOUCHTYPE_PRESS;
  if (touchCode === ROP6_TOUCH_MOVE) return hit ? ROP6_TOUCHTYPE_PRESS : ROP6_TOUCHTYPE_MOVE_OUT;
  return ROP6_TOUCHTYPE_OTHER;
}

/** Clamp to the engine's u16 touch space (`uxth` @0x10eff8-0x10effc). */
export function clampTouch(value) {
  return value & 0xffff;
}

/**
 * One `Panel::ProcTouchEventImpl` step @0x1bc734 (pure classification).
 * `chain` = ancestors outermost-first (for the j=1 ancestor shift);
 * `ctx.wiring` maps control -> {handler, panel, event} (event 1 = keypress,
 * the slot Panel stores via `SetEventHandler(1, fn)` @0x1bb16a).
 *
 * @returns {status:'swallowed'} (bit16 @0x1bc740-0x1bc744 -> return 1),
 *   {status:'bubble'} (no handler @0x1bc746-0x1bc74a -> linked-sprite
 *   tail @0x1bc698 then the parent), else
 *   {status:'fire', handlerId, event:{sender, panel, event:1, hit,
 *   touchCode, touchType}}.
 */
export function formKeypress(form, control, chain, touch, ctx = {}) {
  const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
  const id = idOf(control);
  if ((id & 0x00010000) !== 0) return { status: 'swallowed', control }; // @0x1bc740
  const wiring = ctx.wiring ?? new Map();
  const entry = wiring.get(control);
  if (!entry || entry.event !== 1) return { status: 'bubble', control };
  // Code 6 forces hit=1 (@0x1bc75c-0x1bc764 str 1, branch skips the
  // re-test); other codes recompute BeenHit(x,y,1) from the event pos.
  let hit = true;
  if (touch.code !== ROP6_TOUCH_PRESS) {
    const ancestors = (chain ?? []).concat(ctx.formOrigin ? [ctx.formOrigin] : []);
    hit = beenHit(control, touch.x, touch.y, ancestors, { idWordOf: idOf });
  }
  return {
    status: 'fire',
    control,
    handlerId: entry.handler,
    event: {
      sender: control,
      panel: entry.panel ?? control,
      event: 1, // keypress slot, Panel::SetEventHandler @0x1bb168-0x1bb16a
      regIndex: ctx.registryIndex ? (ctx.registryIndex.get(control) ?? -1) : -1,
      touchCode: touch.code,
      hit,
      touchType: touchType(touch.code, hit),
    },
  };
}

/**
 * Invoke a classified keypress against the game registry. Fail closed:
 * an id with no implementation throws `unknown-handler`.
 */
export function dispatchKeypress(form, classified, handlers) {
  if (classified.status !== 'fire') return classified;
  const fn = handlers ? handlers.get(classified.handlerId) : undefined;
  if (typeof fn !== 'function') {
    const id = form.formId ?? form.formIndex;
    const at = classified.control ? `form ${id} @${classified.control.offset}` : `form ${id}`;
    throw rop6UiError('unknown-handler', `${at}: no implementation for '${classified.handlerId}'`);
  }
  return { ...classified, result: fn(form, classified.event) };
}

/**
 * Bubble a touch event from a control up to the form, mirroring
 * `ProcTouchEvent` @0x1b8310: impl nonzero stops (@0x1b8342), bit15 skips
 * this node's impl and goes straight to the parent (@0x1b8320-0x1b8324),
 * the walk ends when the parent chain does (@0x1b8326). Returns the first
 * `fire`/`swallowed` outcome, else `{status:'unhandled'}`.
 */
export function bubbleTouch(form, control, chain, touch, ctx = {}) {
  const nodes = (chain ?? []).concat([control]);
  const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    if ((idOf(nodes[i]) & 0x00008000) !== 0) continue; // bit15 skip-impl @0x1b8320
    const outcome = formKeypress(form, nodes[i], nodes.slice(0, i), touch, ctx);
    if (outcome.status === 'fire' || outcome.status === 'swallowed') return outcome;
  }
  return { status: 'unhandled' };
}

/**
 * Single-touch UI session: press/move/release with capture + hover, per
 * `ProcessInputEvent_Touch` @0x1b3631 (codes 6/7/10; 8/9/11 are the pinch
 * parser's and never occur for single touch).
 *
 * cflUi state slots mirrored: captured [cflUi+0x1c] (@0x1b3642), hover
 * [cflUi+0x20] (`SetHoverUiElement` @0x1b3511 writes @0x1b352c), down pos
 * [cflUi+0x24/0x26] (@0x1b3720/0x1b3730), current pos [cflUi+0x28/0x2a]
 * (@0x1b371e/0x1b372a), flag bit0x100 in [cflUi+8] (@0x1b374a/@0x1b37a6).
 *
 * @param {object} form parsed form.
 * @param {{originX?, originY?, runtimeW?, runtimeH?, formIdWord?, idWordOf?,
 *   wiring?, registryIndex?, drawPageOf?}} [ctx] runtime context.
 */
export function createUiSession(form, ctx = {}) {
  const hitOpts = {
    originX: ctx.originX ?? 0,
    originY: ctx.originY ?? 0,
    runtimeW: ctx.runtimeW,
    runtimeH: ctx.runtimeH,
    formIdWord: ctx.formIdWord,
    idWordOf: ctx.idWordOf,
    drawPageOf: ctx.drawPageOf,
  };
  const keyCtx = {
    idWordOf: ctx.idWordOf,
    wiring: ctx.wiring ?? new Map(),
    registryIndex: ctx.registryIndex ?? null,
    formOrigin: { x: hitOpts.originX, y: hitOpts.originY, runtimeX: hitOpts.originX, runtimeY: hitOpts.originY },
  };
  // Synthetic form node: on an empty-area self-hit the engine captures the
  // FORM itself (@0x1bb2c5 FireEvent reaches the form, whose own
  // ProcTouchEvent has no panel slot -> unhandled; capture still happens).
  const formIdWordOf = () => ((ctx.formIdWord ?? form.header.idWord) >>> 0);
  const formNode = {
    offset: -1,
    kind: -1,
    kindName: 'Form',
    idWord: formIdWordOf(),
    x: hitOpts.originX,
    y: hitOpts.originY,
    w: hitOpts.runtimeW ?? form.header.runtimeW ?? form.header.w,
    h: hitOpts.runtimeH ?? form.header.runtimeH ?? form.header.h,
    runtimeX: hitOpts.originX,
    runtimeY: hitOpts.originY,
    runtimeW: hitOpts.runtimeW ?? form.header.runtimeW ?? form.header.w,
    runtimeH: hitOpts.runtimeH ?? form.header.runtimeH ?? form.header.h,
  };
  const modal = () => (formIdWordOf() & ROP6_ID_MODAL_MASK) !== 0;
  const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
  const session = {
    form,
    capture: null, // [cflUi+0x1c]
    captureChain: [],
    hover: null, // [cflUi+0x20]
    downX: 0, // [cflUi+0x24/0x26]
    downY: 0,
    lastX: 0, // [cflUi+0x28/0x2a]
    lastY: 0,

    /** PRESS @0x1b370e: a second press while captured is dropped (@0x1b370a). */
    press(sx, sy) {
      if (session.capture) return { status: 'dropped', reason: 'captured' }; // @0x1b370a-0x1b370c
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.downX = x;
      session.downY = y;
      session.lastX = x;
      session.lastY = y;
      const hit = formHitAt(form, x, y, hitOpts);
      if (!hit) return { status: 'miss' }; // no capture, no fire (miss path ends @0x1b37a6 clearing 0x100)
      if (!hit.control) {
        session.capture = formNode;
        session.captureChain = [];
        session.hover = null;
        if (modal()) return { status: 'modal', control: formNode }; // FireEvent gate @0x1bb28a
        return { status: 'unhandled', control: formNode };
      }
      session.capture = hit.control; // @0x1b3748
      session.captureChain = hit.chain;
      session.hover = hit.control; // SetHover(hit,1) @0x1b3754
      if (modal()) return { status: 'modal', control: hit.control };
      // FireEvent(captured, ev) @0x1b375c with code 6 (panel forces hit=1).
      return bubbleTouch(form, hit.control, hit.chain, { code: ROP6_TOUCH_PRESS, x, y }, keyCtx);
    },

    /** MOVE @0x1b36dc. */
    move(sx, sy) {
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.lastX = x;
      session.lastY = y;
      if (!session.capture) return { status: 'ignored', reason: 'no-capture' }; // @0x1b36d8
      if ((idOf(session.capture) & ROP6_ID_DRAG_MASK) !== 0) {
        session.capture = null; // @0x1b36e8 -> @0x1b3786: hover clear, capture clear, NO fire
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end' };
      }
      const ancestors = session.captureChain.concat([keyCtx.formOrigin]);
      const inside = isAreaInner(session.capture, x, y, ancestors, ctx.idWordOf ? { idWordOf: ctx.idWordOf } : {}); // vtable+0x8c @0x1b36f4
      let outcome;
      if (inside) {
        session.hover = session.capture; // SetHover(captured,1) @0x1b3704
        if (modal()) outcome = { status: 'modal', control: session.capture };
        else if (session.capture === formNode) outcome = { status: 'unhandled', control: formNode };
        else outcome = bubbleTouch(form, session.capture, session.captureChain, { code: ROP6_TOUCH_MOVE, x, y }, keyCtx);
      } else {
        // Miss: hover transfer (@0x1b3762 re-HitTests the form, SetHover)
        // AND FireEvent at the captured control anyway (@0x1b3784 ->
        // @0x1b36cc) — the handler sees touch type 2 (move-out).
        const hit = formHitAt(form, x, y, hitOpts);
        session.hover = hit && hit.control ? hit.control : null;
        if (modal()) outcome = { status: 'modal', control: session.capture };
        else if (session.capture === formNode) outcome = { status: 'unhandled', control: formNode };
        else outcome = bubbleTouch(form, session.capture, session.captureChain, { code: ROP6_TOUCH_MOVE, x, y }, keyCtx);
      }
      return outcome;
    },

    /** RELEASE @0x1b365e. */
    release(sx, sy, opts = null) {
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.lastX = x;
      session.lastY = y;
      if (!session.capture) return { status: 'ignored', reason: 'no-capture' }; // @0x1b3658-0x1b365c
      const captured = session.capture;
      const chain = session.captureChain;
      const blocked = (idOf(captured) & ROP6_ID_DRAG_MASK) !== 0;
      if (blocked
          && applyRoP6Patch(policyOf(opts) ?? policyOf(ctx), 'ROP6-B15', 'ui/input.release', { idWord: idOf(captured) })) {
        session.capture = null;
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end', control: captured };
      }
      const ancestors = chain.concat([keyCtx.formOrigin]);
      const inside = isAreaInner(captured, x, y, ancestors, ctx.idWordOf ? { idWordOf: ctx.idWordOf } : {}); // vtable+0x8c @0x1b3668
      let outcome;
      if (inside && blocked) {
        session.capture = null; // @0x1b3676 drag-release swallow: NO fire
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end', control: captured };
      }
      if (inside) {
        session.hover = captured; // SetHover(captured,1) @0x1b36fe...0x1b3704
      } else {
        session.hover = null; // SetHover(0,1) @0x1b366e -> @0x1b3794-0x1b3798
      }
      if (modal()) {
        outcome = { status: 'modal', control: captured };
      } else if (captured === formNode) {
        outcome = { status: 'unhandled', control: formNode };
      } else {
        outcome = bubbleTouch(form, captured, chain, { code: ROP6_TOUCH_RELEASE, x, y }, keyCtx);
      }
      session.capture = null; // @0x1b368c
      session.captureChain = [];
      session.hover = null; // @0x1b368a-0x1b3692 clears hover too on the swallow tail
      return outcome;
    },
  };
  return session;
}
