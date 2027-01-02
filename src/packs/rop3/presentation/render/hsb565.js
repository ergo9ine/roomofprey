// @ts-check
/* Pack-3 DM_ChangeHSB @0x3b0b8 thin entry over `src/platform/primitives/rgb565.js`.
 *  Preserves transparent key `0` (`FF-08`: Pack 3 key 0 vs Pack 4 key 0xf81f).
 *  Kept for off-limits `src/game/rop3/boot.js` until Phase 2C cutover. */
import {
  rgbToHsb as platformRgbToHsb,
  hsbToRgb as platformHsbToRgb,
  changeHsb565 as platformChangeHsb565,
} from '../../../../platform/primitives/rgb565.js';

export function rgbToHsb(/** @type {any} */ r, /** @type {any} */ g, /** @type {any} */ b) {
  return platformRgbToHsb(r, g, b);
}

export function hsbToRgb(/** @type {any} */ h, /** @type {any} */ s, /** @type {any} */ v) {
  return platformHsbToRgb(h, s, v);
}

export function changeHsb565(/** @type {any} */ word, /** @type {any} */ h, /** @type {any} */ s, /** @type {any} */ br) {
  return platformChangeHsb565(word, h, s, br, 0);
}
