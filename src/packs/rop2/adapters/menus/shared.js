// @ts-check
/**
 * Pack-2 host menus — Fallback policy constants and HUD/policy readers.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ROP2_HUD_DESCRIPTOR } from '../../../../platform/classic/native-hud.js';

export const ROP2_MENU_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });
export const ROP2_MENU_BAG_FULL = 12;

/**
 * @param {any} c
 * @returns {any}
 */
export function readRop2Hud(c) {
  return c.rop2Hud ?? c.GAME_PACK?.hud ?? ROP2_HUD_DESCRIPTOR;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function readRop2MenuPolicy(c) {
  return c.patchPolicy ?? ROP2_MENU_FALLBACK_POLICY;
}
