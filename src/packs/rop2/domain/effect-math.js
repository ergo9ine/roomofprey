// @ts-check
/** RoP2 effect frame + signed-alpha math (pure core rules).
 *  Moved verbatim out of `render/effects.js` so core consumers (vm.js)
 *  import frame/alpha rules without reaching into render.
 *  Native: SP_drawSprite 0x72008/0x72058, DM_change255Alpha 0x34b04.
 */
import { signedPctToAlpha255 } from '../../../platform/primitives/alpha-domains.js';

/**
 * Cell the draw uses (0x3bee4): mode 2 (hold) draws maxFrame, everything
 * else the live counter. Overrun clamps to cell 0 inside drawSpriteCell
 * (SP_drawSprite 0x72024-0x72058).
 * @param {{ mode: number, frame: number }} slot live effect-slot cells
 * @param {number} max maximum frame index (maxFrame)
 * @returns {number} drawn frame index
 */
export function resolveEffectDrawnFrame(slot, max) {
  if (slot.mode === 2) return max < 0 ? 0 : max;
  return slot.frame;
}

/**
 * What the draw stores back to the counter (SP_drawSprite's return,
 * 0x72008/0x72058): the requested cell, or 0 when it was out of range.
 * @param {number} drawn requested frame index
 * @param {number} max maximum frame index (maxFrame)
 * @returns {number} frame index stored back to the counter
 */
export function resolveEffectStoredFrame(drawn, max) {
  if (drawn < 0 || drawn > max) return 0;
  return drawn;
}

/**
 * DM_change255Alpha 0x34b04 signed percent -> byte (`alpha-domains.js`).
 * @param {number} pct signed percent
 * @returns {number} alpha byte 0..255
 */
export function rop2Change255Alpha(pct) {
  return signedPctToAlpha255(pct);
}
