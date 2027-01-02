// @ts-check
/**
 * Boot viewport/pointer listeners, binding, and lane teardown.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { frameSizeForViewport } from '../state.js';
import { BOOT_INSTALLED, BOOT_RUNTIME, bootRuntimeOf } from './shared.js';
import { documentOf, windowOf } from './dom.js';
import { cancelBootFrame } from './frame-pump.js';

/**
 * @param {any} runtime
 * @param {any} target
 * @param {string} type
 * @param {(event?: any) => void} handler
 * @param {any} [options]
 * @returns {boolean}
 */
function addBootListener(runtime, target, type, handler, options) {
  if (!target || typeof target.addEventListener !== 'function') return false;
  try {
    target.addEventListener(type, handler, options);
  } catch {
    /* expected: non-DOM harness rejects listener registration */
    return false;
  }
  runtime.listeners.push(() => {
    try {
      target.removeEventListener?.(type, handler, options);
    } catch {
      /* expected: detached target ignores listener removal */
    }
  });
  return true;
}

/**
 * Viewport seam (inert unless the integrator supplies
 * `c.ports.onViewportChange`); recomputes the native 240:400 frame rect.
 * @param {any} c
 * @returns {boolean}
 */
function notifyViewportChange(c) {
  const fn = c?.ports?.onViewportChange;
  if (typeof fn !== 'function') return false;
  const win = windowOf(c);
  const width = Number(win?.innerWidth);
  const height = Number(win?.innerHeight);
  const visual = win?.visualViewport ? Number(win.visualViewport.height) : undefined;
  const frame = Number.isFinite(width) && Number.isFinite(height)
    ? frameSizeForViewport(width, height, visual)
    : null;
  try {
    fn({ width, height, visualHeight: visual ?? null, frame });
  } catch {
    /* expected: injected viewport seam may reject a detached window */
    return false;
  }
  return true;
}

/**
 * Boot pointer seam (inert unless the integrator supplies
 * `c.ports.onBootPointer`). Input routing itself belongs to the input lanes.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function notifyBootPointer(c, event) {
  const fn = c?.ports?.onBootPointer;
  if (typeof fn !== 'function') return false;
  try {
    fn(event);
  } catch {
    /* expected: injected pointer seam may reject a synthetic event */
    return false;
  }
  return true;
}

/**
 * Bind the boot lane's resize viewport observer and the document-level
 * pointer observation seam. Listeners are installed once per host and every
 * removal is registered with `c.addCleanup`.
 * @param {any} c
 * @returns {number}
 */
export function bindBootListeners(c) {
  const runtime = bootRuntimeOf(c);
  const win = windowOf(c);
  const doc = documentOf(c);
  const onViewport = () => {
    notifyViewportChange(c);
  };
  addBootListener(runtime, win, 'resize', onViewport);
  addBootListener(runtime, win, 'orientationchange', onViewport);
  addBootListener(runtime, win?.visualViewport ?? null, 'resize', onViewport);
  addBootListener(runtime, doc, 'pointerdown', (event) => notifyBootPointer(c, event), { capture: true, passive: true });
  return runtime.listeners.length;
}

/**
 * Remove listeners, cancel the pending frame handle and stop pump re-entry.
 * @param {any} c
 * @returns {boolean}
 */
export function teardownBootLane(c) {
  const runtime = bootRuntimeOf(c);
  runtime.pumpStopped = true;
  cancelBootFrame(c, runtime);
  for (const remove of runtime.listeners.splice(0)) {
    try {
      remove();
    } catch {
      /* expected: one detached listener never blocks the remaining cleanup */
    }
  }
  runtime.pumpStarted = false;
  BOOT_INSTALLED.delete(c);
  BOOT_RUNTIME.delete(c);
  return true;
}
