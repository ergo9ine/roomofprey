// @ts-check
/**
 * Boot document capture, location/search, inspect flag, and window resolution.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { isInspectMode } from '../state.js';
import { BOOT_DOM_IDS, packOf } from './shared.js';

/**
 * Owner document from the boot DOM handles, an injected runtime document, or
 * the page global. Headless hosts resolve to null.
 * @param {any} c
 * @returns {any}
 */
export function documentOf(c) {
  const dom = c?.dom ?? null;
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  const injected = c?.runtime?.document ?? c?.ports?.document ?? null;
  if (injected) return injected;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: restricted harness denies the document global */
    return null;
  }
}

/**
 * @param {any} doc
 * @param {string} id
 * @returns {any}
 */
export function domById(doc, id) {
  try {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    /* expected: detached stub document rejects element lookup */
    return null;
  }
}

/**
 * @param {any} doc
 * @param {string} selector
 * @returns {any}
 */
export function domBySelector(doc, selector) {
  try {
    return doc && typeof doc.querySelector === 'function' ? doc.querySelector(selector) : null;
  } catch {
    /* expected: detached stub document rejects selector lookup */
    return null;
  }
}

/**
 * Capture the former app.js top-level `getElementById` bank into `c.dom`,
 * preserving any handle the host injected first. Missing DOM stays null.
 * @param {any} c
 * @returns {any}
 */
export function captureBootDom(c) {
  const dom = c.dom;
  const doc = documentOf(c);
  if (!doc) return dom;
  for (const entry of BOOT_DOM_IDS) {
    const key = entry[0];
    if (!dom[key]) dom[key] = domById(doc, entry[1]);
  }
  if (!dom.frameWrap) dom.frameWrap = domBySelector(doc, '.frame-wrap');
  return dom;
}

/**
 * Page latitude for the boot fetches: the App's `location.href`, then the
 * injected runtime/location.
 * @param {any} c
 * @returns {string}
 */
export function locationHrefOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.href === 'string') return runtime.href;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.href === 'string') return loc.href;
  try {
    return typeof location !== 'undefined' ? String(location.href ?? '') : '';
  } catch {
    /* expected: restricted harness denies the location global */
    return '';
  }
}

/**
 * Page query string for the `?inspect=1` diagnostic mode.
 * @param {any} c
 * @returns {string}
 */
export function searchOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.search === 'string') return runtime.search;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.search === 'string') return loc.search;
  try {
    return typeof location !== 'undefined' ? String(location.search ?? '') : '';
  } catch {
    /* expected: restricted harness denies the location global */
    return '';
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function bootInspectMode(c) {
  if (c?.inspect === true || c?.runtime?.inspect === true) return true;
  return isInspectMode(searchOf(c));
}

/**
 * Stamp the frame boundary flags the App wrote synchronously before first
 * paint: `data-inspect` (normal play hides the external control/panel stack)
 * and the Pack-1/2 `data-pack` CSS scope. Best-effort, headless-safe.
 * @param {any} c
 * @returns {boolean}
 */
export function stampBootDocument(c) {
  const doc = documentOf(c);
  const root = doc && doc.documentElement ? doc.documentElement : null;
  if (!root || typeof root.setAttribute !== 'function') return false;
  try {
    root.setAttribute('data-inspect', bootInspectMode(c) ? '1' : '0');
    const packId = packOf(c)?.id;
    if (packId === 1 || packId === 2 || packId === 4) root.setAttribute('data-pack', String(packId));
  } catch {
    /* expected: read-only documentElement in a stub harness */
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function windowOf(c) {
  const injected = c?.runtime?.window ?? c?.ports?.window ?? null;
  if (injected) return injected;
  const doc = documentOf(c);
  if (doc && doc.defaultView) return doc.defaultView;
  try {
    return typeof window !== 'undefined' ? window : null;
  } catch {
    /* expected: restricted harness denies the window global */
    return null;
  }
}
