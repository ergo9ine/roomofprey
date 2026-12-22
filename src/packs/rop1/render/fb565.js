/**
 * Thin Pack-1 framebuffer wrapper: `Rop1Fb565` is the platform `Fb565`
 * pinned to `kind: 'rop1-fb565'` with truncate working expansion and the
 * active Pack-1 patch policy injected into `maskShape`.
 */
import {
  FB565_HEIGHT,
  FB565_WIDTH,
  Fb565,
  createFb565ContextShim as createPlatformFb565ContextShim,
} from '../../../platform/render565/fb565.js';
import { getActivePatchPolicy } from '../core/patches/policy.js';

export {
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
} from '../../../platform/render565/fb565.js';

export const ROP1_FB_WIDTH = FB565_WIDTH;
export const ROP1_FB_HEIGHT = FB565_HEIGHT;

export class Rop1Fb565 extends Fb565 {
  constructor(width = ROP1_FB_WIDTH, height = ROP1_FB_HEIGHT) {
    super(width, height, { kind: 'rop1-fb565', workingExpansion: 'truncate' });
  }

  maskShape(cx, cy, radius, clip = null, opts = {}) {
    const baseOpts = opts === true ? { closedDisc: true } : (opts ?? {});
    super.maskShape(cx, cy, radius, clip, {
      ...baseOpts,
      policy: baseOpts.policy ?? getActivePatchPolicy(),
    });
  }
}

/** Pack-1 context shim: platform shim pinned to truncate working expansion. */
export function createFb565ContextShim(fb, options = {}) {
  return createPlatformFb565ContextShim(fb, { ...(options ?? {}), workingExpansion: 'truncate' });
}
