// @ts-check
/** RGB565 framebuffer surface cache for the persistent 240x400 minigame canvas. */
import {
  ClassicFb565 as Rop1Fb565,
  createClassicFb565ContextShim as createFb565ContextShim,
  createClassicFbPresenter as createRop1FbPresenter,
} from '../../../../../platform/classic/fb565-factory.js';
import { createMiniFb565Surface } from '../../render/minigame-fb565.js';
import { resolveViewPolicy } from './shared.js';

/** Retained Pack-1 RGB565 surfaces by visible minigame canvas. */
export const miniFbSurfaces = new WeakMap();

/** Last IR draw list executed per visible canvas (kept off the surface). */
export const miniLastDrawLists = new WeakMap();

/** Retained RGB565 framebuffer for one visible canvas (null when none). */
/**
 * @param {any} canvas
 * @returns {any}
 */
export function miniSurfaceFbOf(canvas) {
  return miniFbSurfaces.get(canvas)?.fb ?? null;
}

/** Last RGB565 draw list executed for one visible canvas (null when none). */
/**
 * @param {any} canvas
 * @returns {any}
 */
export function miniSurfaceLastDrawListOf(canvas) {
  return miniLastDrawLists.get(canvas) ?? null;
}

/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
export function miniFbSurfaceFor(rt, canvas) {
  const existing = miniFbSurfaces.get(canvas);
  if (existing) return existing;
  let surface = null;
  try {
    surface = createMiniFb565Surface(canvas, {
      enabled: true,
      policy: resolveViewPolicy(rt.deps),
      doc: rt.doc,
      Fb565: Rop1Fb565,
      createContextShim: createFb565ContextShim,
      // Minigame overlays borrow the host's shared physical layout.presenter;
      // closing/switching a minigame must not tear down the shared WebGL surface.
      createPresenter: (/** @type {any} */ target, /** @type {any} */ options) => createRop1FbPresenter(target, { ...options, ownsNearest: false }),
    });
  } catch { return null; }
  if (surface) miniFbSurfaces.set(canvas, surface);
  return surface;
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function disposeMiniFbSurface(canvas) {
  if (!canvas) return;
  miniLastDrawLists.delete(canvas);
  const surface = miniFbSurfaces.get(canvas);
  if (!surface) return;
  miniFbSurfaces.delete(canvas);
  try { surface.dispose?.(); } catch { /* expected: fb teardown is best-effort */ }
}
