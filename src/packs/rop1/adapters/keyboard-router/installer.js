// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — document listener installation with AbortController teardown.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import { laneState, documentOf } from './shared.js';
import {
  handleDocumentKeyDown,
  handleDocumentKeyUp,
} from './gameplay-dispatch.js';

/**
 * @param {any} c
 * @param {any} doc
 * @param {string} type
 * @param {any} handler
 * @returns {void}
 */
export function listenDocument(c, doc, type, handler) {
  if (!doc || typeof doc.addEventListener !== 'function') return;
  // The AbortController signal tears this listener down on host cleanup;
  // removeEventListener stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  doc.addEventListener(type, handler, signal ? { signal } : undefined);
  if (typeof c?.addCleanup === 'function') {
    c.addCleanup(() => {
      try { controller?.abort(); } catch { /* expected: listener teardown is best-effort */ }
      try {
        doc.removeEventListener(type, handler);
      } catch {
        /* expected: a detached document drops its listeners with the realm */
      }
    });
  }
}

/**
 * Attach the document keydown/keyup adapters exactly once.
 * @param {any} c
 * @returns {any}
 */
export function installKeyboardRouterListeners(c) {
  if (!c || typeof c !== 'object') return null;
  const state = laneState(c);
  if (state?.input?.keyboardRouterListenersInstalled === true) return c.api ?? null;
  const doc = documentOf(c);
  listenDocument(c, doc, 'keydown', /** @param {any} event @returns {any} */ (event) => handleDocumentKeyDown(c, event));
  listenDocument(c, doc, 'keyup', /** @param {any} event @returns {any} */ (event) => handleDocumentKeyUp(c, event));
  if (state?.input) state.input.keyboardRouterListenersInstalled = true;
  return c.api ?? null;
}

/**
 * Install the Pack-1 keyboard router lane on the shared host context.
 * Attaches `document` `keydown`/`keyup` once, registers the public adapter
 * seams, and tears every listener down through `c.addCleanup`.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1KeyboardRouterLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { dom: c.dom, patchPolicy } : { dom: c.dom });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (c.state.input?.keyboardRouterInstalled === true) return c.api;
  registerRop1LaneApi(c, {
    handleDocumentKeyDown: /** @param {any} event @returns {any} */ (event) => handleDocumentKeyDown(c, event),
    handleDocumentKeyUp: /** @param {any} event @returns {any} */ (event) => handleDocumentKeyUp(c, event),
    installKeyboardRouterListeners: () => installKeyboardRouterListeners(c),
  });
  installKeyboardRouterListeners(c);
  if (c.state.input) c.state.input.keyboardRouterInstalled = true;
  return c.api;
}
