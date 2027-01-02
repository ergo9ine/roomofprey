// @ts-check
/**
 * Thin Pack-2 framebuffer wrapper over the Classic factory
 * (`../../../platform/classic/fb565-factory.js`): `Rop2Fb565` is the
 * platform `ClassicFb565` pinned to `kind: 'rop2-fb565'` with
 * bit-replication working expansion (Pack-2 raster parity:
 * R8 = r5<<3 | r5>>2, G8 = g6<<2 | g6>>4, B8 = b5<<3 | b5>>2).
 * Display presentation stays the platform UNORM expansion
 * (`toDisplayRgba`) through the Pack-2 nearest presenter. Export
 * names and signatures are preserved exactly.
 */
import { rop2NearestPresenterFor } from '../../../platform/adapters/nearest-presenter.js';
import {
  ClassicFb565,
  createClassicFb565ContextShimFor,
  createClassicLatchedFbPresenter,
} from '../../../platform/classic/fb565-factory.js';

/** Pack-2 framebuffer width (240). */
export const ROP2_FB_WIDTH = 240;

/** Pack-2 framebuffer height (400). */
export const ROP2_FB_HEIGHT = 400;

/**
 * Pack-2 framebuffer: `ClassicFb565` pinned to `kind: 'rop2-fb565'`
 * with bit-replication working expansion and the Pack-2 default size.
 */
export class Rop2Fb565 extends ClassicFb565 {
  /**
   * @param {number} [width]
   * @param {number} [height]
   */
  constructor(width = ROP2_FB_WIDTH, height = ROP2_FB_HEIGHT) {
    super(width, height, { kind: 'rop2-fb565', workingExpansion: 'replicate' });
  }

  /**
   * Independent copy of this framebuffer's words, clip, and clip
   * stack, as a new `Rop2Fb565`.
   *
   * @returns {Rop2Fb565}
   */
  clone() {
    const copy = new Rop2Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((/** @type {any} */ entry) => ({ ...entry }));
    return copy;
  }
}

/**
 * Pack-2 context shim: the Classic shim pinned to replicate working
 * expansion.
 *
 * @param {any} fb
 * @returns {any}
 */
export function createRop2Fb565ContextShim(fb) {
  return createClassicFb565ContextShimFor(fb, 'replicate');
}

/**
 * Pack-2 presenter over an injected display layout: the Classic
 * latched single-buffer presenter with the Pack-2 GL_NEAREST surface
 * injected. `present()` re-presents the caller's framebuffer, or the
 * last one successfully presented through `presentFb(fb)`.
 * `ownsNearest: true` keeps the platform default this wrapper always
 * had (the latched factory defaults to false), so `dispose()` still
 * tears down the nearest surface.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop2FbPresenter(canvas, layout = null) {
  return createClassicLatchedFbPresenter(canvas, { layout, createNearest: rop2NearestPresenterFor, ownsNearest: true });
}
