// @ts-check
/**
 * Pack-2 host input router — Shared HUD/policy/touch-latch leaf helpers.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ROP2_HUD_DESCRIPTOR } from '../../../../platform/classic/native-hud.js';
import { rop2SetTouchPoint } from '../../presentation/ui/key-latch.js';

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
export function readRop2InputPolicy(c) {
  return c.patchPolicy ?? { isEnabled: () => false, patchFired: () => {} };
}

/**
 * MainFrame_setTouchPoint @ 0x5be18 through the DI seam: a host may replace
 * `c.setTouchPoint` (drop/observe presses); otherwise the production latch.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {any} opts
 * @returns {boolean}
 */
export function latchRop2TouchPoint(c, lx, ly, opts) {
  return (c.setTouchPoint ?? rop2SetTouchPoint)(c.state.input.keyLatch, lx, ly, opts);
}
