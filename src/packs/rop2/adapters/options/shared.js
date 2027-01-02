// @ts-check
/**
 * Pack-2 host options surfaces — Fallback policy and net-text table leaf.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

export const ROP2_OPTIONS_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });
export const ROP2_OPTIONS_NET_TEXT = Object.freeze({
  4: ['t/T_SKT', 0],
  5: ['t/T_SKT', 1],
  6: ['t/T_SKT', 2],
  7: ['t/T_SKT', 3],
  8: ['t/T_SKT', 4],
  20: ['t/T_MAINM', 32],
});

/**
 * @param {any} c
 * @returns {any}
 */
export function readRop2OptionsPolicy(c) {
  return c.patchPolicy ?? ROP2_OPTIONS_FALLBACK_POLICY;
}
