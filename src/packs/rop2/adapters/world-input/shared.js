// @ts-check
/**
 * Pack-2 host world input — Fallback policy, patch-flag and wall-clock clamp leaf helpers.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { applyRoP2Patch } from '../../domain/patches/policy.js';

export const ROP2_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
export function applyRop2WorldPatchFlag(c, id, site, detail = null) {
  const policy = c.patchPolicy;
  if (!policy) return false;
  return applyRoP2Patch(policy, id, site, detail);
}

/**
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @returns {number}
 */
export function clampRop2WorldWallDelta(c, rawMs, site) {
  const floored = Math.floor(rawMs);
  return floored < 0 && applyRop2WorldPatchFlag(c, 'ROP2-B24', site, { rawDeltaMs: floored }) ? 0 : floored;
}

/**
 * @param {any} c
 * @returns {number}
 */
export function readRop2WorldClockAnchor(c) {
  if (c.rop2.chapterClockSampleAt > 0) return c.rop2.chapterClockSampleAt;
  if (c.rop2.gameplayResumeAt > 0) return c.rop2.gameplayResumeAt;
  return c.rop2.lastClockSampleAt > 0 ? c.rop2.lastClockSampleAt : 0;
}
