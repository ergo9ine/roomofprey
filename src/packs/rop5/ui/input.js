/** RoP5 UI input reducer: touch session -> named handler + engine event.
 *
 * Faithful port of `cflUi::ProcessInputEvent_Touch` @0x199c05 (touch
 * codes 6/7/10), `FireEvent` @0x19dcb4, `ProcTouchEvent` @0x19b18a,
 * `Panel::ProcTouchEventImpl` @0x19b9fd and `CheckAreaTouchTypeState`
 * @0x1a067e. Pure: no canvas, no DOM. Game-logic invocation happens in
 * `dispatchKeypress` against a caller-supplied registry; an unregistered
 * handler name throws (fail closed, never a silent stub).
 *
 * Record: `.analysis/rop5/audit/F-ui.md` §§5-6,8,11.
 * @module ui/rop5/input
 */
import { rop5UiError } from '../core/errors.js';
import { beenHit, formHitAt } from './hittest.js';
import { ROP5_ID_HIDDEN, ROP5_ID_MODAL_MASK, ROP5_ID_SWALLOW } from './forms.js';
import { applyRoP5Patch } from '../core/patches/policy.js';

// Touch event codes: `u8[ev+6]` (`ProcIncomingTouchImpl` @0x1b9a80).
export const ROP5_TOUCH_PRESS = 6; // @0x1b9afa
export const ROP5_TOUCH_MOVE = 7; // @0x1b9b7c
export const ROP5_TOUCH_RELEASE = 10; // @0x1b9c60
export const ROP5_KEY_DOWN = 4; // `FireEvent` 0x30>>code test @0x19dce2
export const ROP5_KEY_UP = 5;

// Touch phases from `HandleTouchPress/Moved/Release` @0x100f94/0x100f20/0x100f5a.
export const ROP5_PHASE_PRESS = 1;
export const ROP5_PHASE_RELEASE = 2;
export const ROP5_PHASE_MOVE = 4;

// Touch types from `CheckAreaTouchTypeState` @0x1a067e.
export const ROP5_TOUCHTYPE_OTHER = 0;
export const ROP5_TOUCHTYPE_PRESS = 1; // press, or move-inside
export const ROP5_TOUCHTYPE_MOVE_OUT = 2;
export const ROP5_TOUCHTYPE_RELEASE_IN = 3; // <- activation (all 5 Intro key handlers)
export const ROP5_TOUCHTYPE_RELEASE_OUT = 4;

/** `CheckAreaTouchTypeState(arg)` @0x1a067e. */
export function touchType(touchCode, hit) {
  if (touchCode === ROP5_TOUCH_RELEASE) return hit ? ROP5_TOUCHTYPE_RELEASE_IN : ROP5_TOUCHTYPE_RELEASE_OUT;
  if (touchCode === ROP5_TOUCH_PRESS) return ROP5_TOUCHTYPE_PRESS;
  if (touchCode === ROP5_TOUCH_MOVE) return hit ? ROP5_TOUCHTYPE_PRESS : ROP5_TOUCHTYPE_MOVE_OUT;
  return ROP5_TOUCHTYPE_OTHER;
}

/** Clamp to the engine's u16 touch space (`uxth` @0x100f9a). */
export function clampTouch(value) {
  return value & 0xffff;
}

/**
 * One `Panel::ProcTouchEventImpl` step @0x19b9fd (pure classification).
 *
 * @returns `{status:'swallowed'}` (id bit16 @0x19ba04),
 *   `{status:'bubble'}` (no keypress handler @0x19ba52, or id bit15 skip
 *   @0x19b199), else `{status:'fire', handlerId, event}` where `event` is
 *   the `cflUiEventArg` the engine would post (sender/panel, event=1,
 *   touchCode, hit, touchType).
 */
export function formKeypress(form, control, chain, touch, ctx = {}) {
  const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
  const registryIndex = ctx.registryIndex ?? null;
  const id = idOf(control);
  if ((id & ROP5_ID_SWALLOW) !== 0) return { status: 'swallowed', control };
  if ((id & ROP5_ID_HIDDEN) !== 0) return { status: 'bubble', control };
  const wiring = ctx.wiring ?? new Map();
  const entry = wiring.get(control);
  if (!entry || entry.event !== 1) return { status: 'bubble', control };
  // Code 6 skips the re-test (hit forced 1 @0x19ba1e); other codes
  // recompute `BeenHit(x,y,1)` from the event pos (@0x19ba24).
  let hit = true;
  if (touch.code !== ROP5_TOUCH_PRESS) {
    const ancestors = (chain ?? []).concat(ctx.formOrigin ? [ctx.formOrigin] : []);
    hit = beenHit(control, touch.x, touch.y, ancestors, { adjust: true, idWordOf: idOf, layout: ctx.layout });
  }
  const type = touchType(touch.code, hit);
  return {
    status: 'fire',
    control,
    handlerId: entry.handler,
    event: {
      sender: control,
      panel: entry.panel,
      event: 1, // keypress, `SetEventHandler(1,...)` (F-ui.md §5)
      regIndex: registryIndex ? (registryIndex.get(control) ?? -1) : -1,
      touchCode: touch.code,
      hit,
      touchType: type,
    },
  };
}

/**
 * Invoke a classified keypress against the game registry.
 * @param {{status, handlerId, event}} classified `formKeypress` result.
 * @param {Map<string, function>} handlers `handlerId -> (form, event)`.
 * @throws {PackError} `unknown-handler` when the id has no implementation.
 */
export function dispatchKeypress(form, classified, handlers) {
  if (classified.status !== 'fire') return classified;
  const fn = handlers ? handlers.get(classified.handlerId) : undefined;
  if (typeof fn !== 'function') {
    const id = form.formId ?? form.formIndex;
    const at = classified.control ? `form ${id} @${classified.control.offset}` : `form ${id}`;
    throw rop5UiError('unknown-handler', `${at}: no implementation for '${classified.handlerId}'`);
  }
  return { ...classified, result: fn(form, classified.event) };
}

/**
 * Bubble a touch event from a control up to the form (`ProcTouchEvent`
 * @0x19b18a: nonzero stops, else the parent; the form's own impl is the
 * base stub returning 0). Returns the first `fire`/`swallowed` outcome,
 * else `{status:'unhandled'}`.
 */
export function bubbleTouch(form, control, chain, touch, ctx = {}) {
  const nodes = (chain ?? []).concat([control]);
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const outcome = formKeypress(form, nodes[i], nodes.slice(0, i), touch, ctx);
    if (outcome.status === 'fire' || outcome.status === 'swallowed') return outcome;
  }
  return { status: 'unhandled' };
}

/**
 * Single-touch UI session: press/move/release with capture + hover, per
 * `ProcessInputEvent_Touch` @0x199c05 (codes 6/7/10 only; 8/9/11 are the
 * pinch parser's and never occur for single touch).
 *
 * @param {object} form parsed form.
 * @param {{originX?, originY?, formIdWord?, idWordOf?, wiring?,
 *   registryIndex?}} [ctx] runtime context (origins from `coords.js`).
 */
export function createUiSession(form, ctx = {}) {
  const hitOpts = {
    originX: ctx.originX ?? form.header.x,
    originY: ctx.originY ?? form.header.y,
    formIdWord: ctx.formIdWord,
    idWordOf: ctx.idWordOf,
    layout: ctx.layout,
  };
  const keyCtx = {
    idWordOf: ctx.idWordOf,
    wiring: ctx.wiring ?? new Map(),
    registryIndex: ctx.registryIndex ?? null,
    formOrigin: { x: hitOpts.originX, y: hitOpts.originY },
    layout: ctx.layout,
  };
  // Synthetic form node: the engine captures the FORM itself on an
  // empty-area self-hit and re-tests it on move/release (`FireEvent`
  // reaches only the base stub, so it never fires a handler).
  const formNode = {
    offset: -1,
    kind: -1,
    kindName: 'Form',
    idWord: (ctx.formIdWord ?? form.header.idWord) >>> 0,
    x: hitOpts.originX,
    y: hitOpts.originY,
    w: form.header.w,
    h: form.header.h,
  };
  const modal = () => (((ctx.formIdWord ?? form.header.idWord) >>> 0) & ROP5_ID_MODAL_MASK) !== 0;
  const session = {
    form,
    capture: null, // [cflUi+0x1c]
    captureChain: [],
    hover: null,
    downX: 0, // [cflUi+0x24/0x26]
    downY: 0,
    lastX: 0, // [cflUi+0x28/0x2a]
    lastY: 0,

    /** Press @0x199c2e: second press while captured is dropped. */
    press(sx, sy) {
      if (session.capture) return { status: 'dropped', reason: 'captured' }; // @0x199c30
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.downX = x;
      session.downY = y;
      session.lastX = x;
      session.lastY = y;
      const hit = formHitAt(form, x, y, hitOpts);
      if (!hit) return { status: 'miss' }; // flag 0x100 cleared @0x199c64
      if (!hit.control) {
        session.capture = formNode;
        session.captureChain = [];
        session.hover = null;
        if (modal()) return { status: 'modal', control: formNode }; // `FireEvent` @0x19dcbc
        return { status: 'unhandled', control: formNode }; // base stub @0x19b1a2
      }
      session.capture = hit.control;
      session.captureChain = hit.chain;
      session.hover = hit.control;
      if (modal()) return { status: 'modal', control: hit.control };
      return bubbleTouch(form, hit.control, hit.chain, { code: ROP5_TOUCH_PRESS, x, y }, keyCtx);
    },

    /** Move @0x199c80. */
    move(sx, sy) {
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.lastX = x;
      session.lastY = y;
      if (!session.capture) return { status: 'ignored', reason: 'no-capture' }; // @0x199c82
      const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
      if ((idOf(session.capture) & 0x18000) !== 0) {
        session.capture = null; // drag-end @0x199ce2
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end' };
      }
      const ancestors = session.captureChain.concat([keyCtx.formOrigin]);
      const inside = beenHit(session.capture, x, y, ancestors, {
        adjust: true, idWordOf: ctx.idWordOf, layout: ctx.layout,
      });
      if (inside) {
        session.hover = session.capture; // SetHover @0x199d56
        if (modal()) return { status: 'modal', control: session.capture };
        if (session.capture === formNode) return { status: 'unhandled', control: formNode };
        return bubbleTouch(form, session.capture, session.captureChain, { code: ROP5_TOUCH_MOVE, x, y }, keyCtx);
      }
      // Miss: hover transfer WITHOUT firing (@0x199c9e).
      const hit = formHitAt(form, x, y, hitOpts);
      session.hover = hit && hit.control ? hit.control : null;
      return { status: 'hover', hover: session.hover };
    },

    /** Release @0x199cf0. */
    release(sx, sy, opts = null) {
      const x = clampTouch(sx);
      const y = clampTouch(sy);
      session.lastX = x;
      session.lastY = y;
      if (!session.capture) return { status: 'ignored', reason: 'no-capture' }; // @0x199cf0
      const captured = session.capture;
      const chain = session.captureChain;
      const idOf = ctx.idWordOf ?? ((node) => node.idWord >>> 0);
      const blocked = (idOf(captured) & 0x18000) !== 0;
      if (blocked && applyRoP5Patch(opts?.patchPolicy ?? ctx.patchPolicy, 'ROP5-B15', 'input.releaseVisibilityFirst', { idWord: idOf(captured) })) {
        session.capture = null;
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end', control: captured };
      }
      const ancestors = chain.concat([keyCtx.formOrigin]);
      const inside = beenHit(captured, x, y, ancestors, {
        adjust: true, idWordOf: ctx.idWordOf, layout: ctx.layout,
      });
      if (inside && blocked) {
        session.capture = null; // drag-release swallow @0x199d14
        session.captureChain = [];
        session.hover = null;
        return { status: 'drag-end', control: captured };
      }
      let outcome;
      if (modal()) {
        outcome = { status: 'modal', control: captured };
      } else if (captured === formNode) {
        outcome = { status: 'unhandled', control: formNode };
      } else {
        outcome = bubbleTouch(form, captured, chain, { code: ROP5_TOUCH_RELEASE, x, y }, keyCtx);
      }
      session.capture = null; // cleared @0x199d30
      session.captureChain = [];
      session.hover = null;
      return outcome;
    },

    cancel() {
      const had = Boolean(session.capture);
      session.capture = null;
      session.captureChain = [];
      session.hover = null;
      return { status: 'cancelled', hadCapture: had };
    },
  };
  return session;
}
