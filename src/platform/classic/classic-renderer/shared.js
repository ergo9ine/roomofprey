// @ts-check
/** Classic-renderer scalar and factory helpers (leaf). */
import { AssetStore565 } from '../../render565/asset-store.js';

/** Clamp a float alpha to 0..1 (non-finite reads as 0), as in scene-plan. */
/**
 * @param {any} value
 * @returns {any}
 */
export function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer float alpha (0..1) -> framebuffer byte alpha (0..255). */
/**
 * @param {any} alpha
 * @returns {any}
 */
export function alphaByte(alpha) {
  return Math.round(clamp01(alpha) * 255);
}

/** Invoke an injected factory; class-shaped factories are constructed. */
/**
 * @param {any} factory
 * @param {...any} args
 * @returns {any}
 */
export function callFactory(factory, ...args) {
  const source = Function.prototype.toString.call(factory);
  if (/^\s*class[\s{]/.test(source)) return new factory(...args);
  return factory(...args);
}

/** Resolve an injected factory or fall back to the supplied default. */
/**
 * @param {any} factory
 * @param {any} fallback
 * @returns {any}
 */
export function resolveFactory(factory, fallback) {
  return typeof factory === 'function' ? factory : fallback;
}

/** Resolve the asset store: explicit instance, injected factory, or default. */
/**
 * @param {any} opts
 * @param {any} storeOptions
 * @returns {any}
 */
export function resolveAssetStore(opts, storeOptions) {
  if (opts.assetStore) return opts.assetStore;
  if (typeof opts.createAssetStore === 'function') return callFactory(opts.createAssetStore, storeOptions);
  return new AssetStore565(storeOptions);
}

/* ------------------------------------------------------------ draw helpers */
