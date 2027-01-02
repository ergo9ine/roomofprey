// @ts-check
/**
 * Policy-seam normalisation and live runtime tracker accessors.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import { createPortraitTracker, createPlacedSpriteTracker } from './trackers.js';

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` deps
 * bag, a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
export function lanePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
}

/**
 * True when the canonical Pack-1 patch is enabled for this seam argument.
 * @param {any} source
 * @param {string} id
 * @returns {boolean}
 */
export function lanePatchEnabled(source, id) {
  return rop1PatchEnabled(lanePolicyContext(source), id);
}

/**
 * Emit Pack-1 `patchFired` telemetry for an enabled patch.
 * @param {any} source
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
export function laneFirePatch(source, id, site, detail = null, visual = false) {
  return rop1FirePatch(lanePolicyContext(source), id, site, detail, visual);
}

/**
 * Resolve the live reveal mode from a mode string, host context, or deps bag.
 * @param {any} source
 * @returns {'basic' | 'word' | string}
 */
export function resolveTextRevealMode(source) {
  if (typeof source === 'string') return source;
  const fromState = source?.state?.options?.textRevealMode;
  if (typeof fromState === 'string') return fromState;
  const direct = source?.textRevealMode;
  return typeof direct === 'string' ? direct : 'basic';
}

/** Live portrait tracker kept beside the lane's state (former app.js const).
 * @param {any} c
 * @returns {any}
 */
export function portraitsTrackerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.portraits ??= createPortraitTracker({ nativePack1: true });
  return runtime.portraits;
}

/** Live placed-sprite bank kept beside the lane's state (former app.js const).
 * @param {any} c
 * @returns {any}
 */
export function placedTrackerOf(c) {
  const runtime = c.runtime ?? (c.runtime = {});
  runtime.placedSprites ??= createPlacedSpriteTracker();
  return runtime.placedSprites;
}
