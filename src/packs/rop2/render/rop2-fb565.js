/**
 * Thin Pack-2 framebuffer wrapper: `Rop2Fb565` is the platform `Fb565`
 * pinned to `kind: 'rop2-fb565'` with bit-replication working expansion
 * (Pack-2 raster parity: R8 = r5<<3 | r5>>2, G8 = g6<<2 | g6>>4,
 * B8 = b5<<3 | b5>>2). Display presentation stays the platform UNORM
 * expansion (`toDisplayRgba`) through the Pack-2 nearest presenter.
 */
import { rop2NearestPresenterFor } from '../../../platform/adapters/nearest-presenter.js';
import {
  Fb565,
  createFb565ContextShim,
  createFb565Presenter,
} from '../../../platform/render565/index.js';

export const ROP2_FB_WIDTH = 240;
export const ROP2_FB_HEIGHT = 400;

export class Rop2Fb565 extends Fb565 {
  constructor(width = ROP2_FB_WIDTH, height = ROP2_FB_HEIGHT) {
    super(width, height, { kind: 'rop2-fb565', workingExpansion: 'replicate' });
  }

  clone() {
    const copy = new Rop2Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((entry) => ({ ...entry }));
    return copy;
  }
}

/** Pack-2 context shim: platform shim pinned to replicate working expansion. */
export function createRop2Fb565ContextShim(fb) {
  return createFb565ContextShim(fb, { workingExpansion: 'replicate' });
}

/**
 * Pack-2 presenter over an injected display layout: the platform
 * single-buffer presenter with the Pack-2 GL_NEAREST surface injected.
 * `present()` re-presents the caller's framebuffer, or the last one
 * successfully presented through `presentFb(fb)`.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop2FbPresenter(canvas, layout = null) {
  const base = createFb565Presenter(canvas, { layout, createNearest: rop2NearestPresenterFor });
  if (!base) return null;
  let lastFb = null;
  function presentFb(fb) {
    const presented = base.presentFb(fb);
    if (presented) lastFb = fb;
    return presented;
  }
  function present(fb = null) {
    return presentFb(fb ?? lastFb);
  }
  return {
    canvas: base.canvas,
    displayCtx: base.displayCtx,
    get layout() { return base.layout; },
    get nearest() { return base.nearest; },
    presentFb,
    present,
    invalidate() { return base.invalidate(); },
    dispose() {
      base.dispose();
      lastFb = null;
    },
  };
}
