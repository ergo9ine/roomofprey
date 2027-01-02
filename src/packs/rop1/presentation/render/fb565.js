// @ts-check
/**
 * Thin Pack-1 framebuffer wrapper over the Classic factory
 * (`../../../platform/classic/fb565-factory.js`): `Rop1Fb565` is the
 * platform `ClassicFb565` pinned to `kind: 'rop1-fb565'` with truncate
 * working expansion and the active Classic PatchPolicy injected into
 * `maskShape`. Export names and signatures are preserved exactly.
 */
import {
  ClassicFb565,
  FB565_HEIGHT,
  FB565_WIDTH,
  createClassicFb565ContextShim,
} from '../../../../platform/classic/fb565-factory.js';

export {
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
} from '../../../../platform/classic/fb565-factory.js';

/** Pack-1 framebuffer width (240), as in the platform factory. */
export const ROP1_FB_WIDTH = FB565_WIDTH;

/** Pack-1 framebuffer height (400), as in the platform factory. */
export const ROP1_FB_HEIGHT = FB565_HEIGHT;

/**
 * Pack-1 framebuffer: `ClassicFb565` (kind `rop1-fb565`, truncate
 * working expansion, active policy in `maskShape`) with the Pack-1
 * default size. All behaviour is inherited unchanged.
 */
export class Rop1Fb565 extends ClassicFb565 {}

/**
 * Pack-1 context shim: the Classic shim pinned to truncate working
 * expansion (any caller-supplied expansion is overridden, as before).
 *
 * @param {any} fb
 * @param {any} [options]
 * @returns {any}
 */
export function createFb565ContextShim(fb, options = {}) {
  return createClassicFb565ContextShim(fb, options);
}
