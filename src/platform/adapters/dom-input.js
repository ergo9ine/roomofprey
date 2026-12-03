// @ts-check
/**
 * DOM pointer/keyboard `InputPort` adapter (`E5` §2.3–2.4).
 *
 * Normalizes DOM pointer & keyboard events into `NormalizedInput`, projects
 * coordinates through `viewport.js` (guarding `0x0` rects against `NaN` per
 * `BUG-24`), integrates optional v6 `gestureGate` flushing, and binds all
 * listeners via an `AbortSignal` / `ResourceScope` for 1:1 teardown.
 */

import { clientToLogical } from '../primitives/viewport.js';
import { createInputPort } from '../contracts/ports.js';

function isIgnoredEvent(ignore, ev) {
  if (typeof ignore !== 'function') return false;
  try {
    return Boolean(ignore(ev));
  } catch {
    /* expected: ignore predicate error fails open to non-ignored */
    return false;
  }
}

/**
 * Create a DOM-backed frozen `InputPort` plus `dispose()`.
 * @param {{
 *   target?: any,
 *   keyTarget?: any,
 *   logicalWidth?: number,
 *   logicalHeight?: number,
 *   now?: () => number,
 *   gestureGate?: any,
 *   ignore?: ((ev: any) => boolean) | null,
 *   scope?: { addEventListener?: Function, addCleanup?: Function } | null,
 * }} [options]
 * @returns {Readonly<{ port: import('../contracts/ports.js').InputPort, dispose: () => void }>}
 */
export function createDomInputPort({
  target = null,
  keyTarget = null,
  logicalWidth,
  logicalHeight,
  now = () => Date.now(),
  gestureGate = null,
  ignore = null,
  scope = null,
} = {}) {
  const listeners = new Set();
  const controller = new AbortController();
  let modality = 'pointer';

  const emit = (normalized) => {
    for (const listener of [...listeners]) listener(normalized);
  };

  const toLogical = (clientX, clientY) => {
    const rect = typeof target?.getBoundingClientRect === 'function'
      ? target.getBoundingClientRect()
      : null;
    return clientToLogical(clientX, clientY, rect, logicalWidth, logicalHeight);
  };

  const emitFlushed = (flushed, nowMs) => {
    for (const item of flushed) {
      emit(Object.freeze({ kind: 'pointerup', id: item.id, lx: item.x, ly: item.y, nowMs }));
    }
  };

  const handlePointer = (kind) => (ev) => {
    if (isIgnoredEvent(ignore, ev)) return;
    modality = 'pointer';
    const nowMs = now();
    const pt = toLogical(ev.clientX, ev.clientY);
    if (!pt && kind !== 'pointercancel') return;
    if (gestureGate) {
      if (kind === 'pointerdown') {
        const res = gestureGate.pointerDown(ev, pt.x, pt.y);
        emitFlushed(res.flushed, nowMs);
        if (!res.admitted) return;
      } else if (kind === 'pointermove') {
        if (!gestureGate.pointerMove(ev, pt.x, pt.y).deliver) return;
      } else if (kind === 'pointerup') {
        const res = gestureGate.pointerUp(ev);
        if (!res.deliver) return;
      } else if (kind === 'pointercancel') {
        emitFlushed(gestureGate.cancel(), nowMs);
        return;
      }
    }
    emit(Object.freeze({
      kind,
      id: ev.pointerId ?? 1,
      lx: pt ? pt.x : 0,
      ly: pt ? pt.y : 0,
      nowMs,
    }));
  };

  const handleKey = (kind) => (ev) => {
    if (isIgnoredEvent(ignore, ev)) return;
    modality = ev.key === 'Tab' ? 'tab' : 'game';
    emit(Object.freeze({
      kind,
      code: ev.code ?? '',
      key: ev.key ?? '',
      repeat: Boolean(ev.repeat),
      shiftKey: Boolean(ev.shiftKey),
      nowMs: now(),
    }));
  };

  const listen = (el, type, fn) => {
    if (!el || typeof el.addEventListener !== 'function') return;
    if (scope && typeof scope.addEventListener === 'function') {
      scope.addEventListener(el, type, fn);
    } else {
      el.addEventListener(type, fn, { signal: controller.signal });
    }
  };

  listen(target, 'pointerdown', handlePointer('pointerdown'));
  listen(target, 'pointermove', handlePointer('pointermove'));
  listen(target, 'pointerup', handlePointer('pointerup'));
  listen(target, 'pointercancel', handlePointer('pointercancel'));

  const kbTarget = keyTarget ?? target;
  listen(kbTarget, 'keydown', handleKey('keydown'));
  listen(kbTarget, 'keyup', handleKey('keyup'));

  const flushGestures = () => {
    if (!gestureGate) return;
    emitFlushed(gestureGate.cancel(), now());
  };

  const dispose = () => {
    flushGestures();
    listeners.clear();
    controller.abort();
  };

  if (scope && typeof scope.addCleanup === 'function') {
    scope.addCleanup(dispose);
  }

  const port = createInputPort({
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    toLogical,
    flushGestures,
    getFocusModality: () => modality,
  });

  return Object.freeze({ port, dispose });
}
