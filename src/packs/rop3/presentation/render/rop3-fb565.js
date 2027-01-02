// @ts-check
/**
 * Thin Pack-3 framebuffer wrapper: `Rop3Fb565` is the Classic
 * `ClassicFb565` pinned to `kind: 'rop3-fb565'` with bit-replication
 * working expansion (Pack-3 raster parity: R8 = r5<<3 | r5>>2,
 * G8 = g6<<2 | g6>>4, B8 = b5<<3 | b5>>2) and an optional `onMutate`
 * dirty hook. Pack 3 presents with `nativeRgb565Presentation: false`,
 * so the presenter uploads the bit-replicated working RGBA
 * (`useWorkingRgba: true`) and `attachRop3Display`'s `layout.present()`
 * uploads `#game` to the WebGL GL_NEAREST surface.
 */
import {
  ClassicFb565,
  createClassicFb565ContextShimFor,
  createClassicLatchedFbPresenter,
  createClassicPresentHookedNearest,
} from '../../../../platform/classic/fb565-factory.js';

/** Pack-3 framebuffer width (240). */
export const ROP3_FB_WIDTH = 240;

/** Pack-3 framebuffer height (400). */
export const ROP3_FB_HEIGHT = 400;

/**
 * Pack-3 framebuffer: `ClassicFb565` pinned to `kind: 'rop3-fb565'`
 * with bit-replication working expansion and the Pack-3 default size.
 */
export class Rop3Fb565 extends ClassicFb565 {
  /**
   * @param {number} [width]
   * @param {number} [height]
   * @param {{ onMutate?: (() => void) | null }} [options]
   */
  constructor(width = ROP3_FB_WIDTH, height = ROP3_FB_HEIGHT, { onMutate = null } = {}) {
    super(width, height, { kind: 'rop3-fb565', workingExpansion: 'replicate', onMutate });
  }

  /**
   * Independent copy of this framebuffer's words, clip, and clip
   * stack, as a new `Rop3Fb565`.
   *
   * @returns {Rop3Fb565}
   */
  clone() {
    const copy = new Rop3Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((/** @type {any} */ entry) => ({ ...entry }));
    return copy;
  }
}

/**
 * Pack-3 context shim: the Classic shim pinned to replicate working
 * expansion.
 *
 * @param {any} fb
 * @returns {any}
 */
export function createRop3Fb565ContextShim(fb) {
  return createClassicFb565ContextShimFor(fb, 'replicate');
}

/**
 * Pack-3 presenter over an injected display layout: the Classic
 * latched single-buffer presenter in working-RGBA mode
 * (`useWorkingRgba: true`, bit-replicated) with the Pack-3
 * `layout.present()` surface injected as the nearest presenter.
 * `present()` re-presents the caller's framebuffer, or the last one
 * successfully presented through `presentFb(fb)`.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop3FbPresenter(canvas, layout = null) {
  return createClassicLatchedFbPresenter(canvas, {
    layout,
    useWorkingRgba: true,
    createNearest: createClassicPresentHookedNearest('__rop3PresentHooked'),
    // `ownsNearest: true` keeps the platform default this wrapper always
    // had (the latched factory defaults to false), so `dispose()` still
    // tears down the nearest surface.
    ownsNearest: true,
  });
}
