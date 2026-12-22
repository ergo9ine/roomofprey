/**
 * Thin Pack-3 framebuffer wrapper: `Rop3Fb565` is the platform `Fb565`
 * pinned to `kind: 'rop3-fb565'` with bit-replication working expansion
 * (Pack-3 raster parity: R8 = r5<<3 | r5>>2, G8 = g6<<2 | g6>>4,
 * B8 = b5<<3 | b5>>2) and an optional `onMutate` dirty hook. Pack 3
 * presents with `nativeRgb565Presentation: false`, so the presenter
 * uploads the bit-replicated working RGBA (`useWorkingRgba: true`)
 * and `attachRop3Display`'s `layout.present()` uploads `#game` to the
 * WebGL GL_NEAREST surface.
 */
import {
  Fb565,
  createFb565ContextShim,
  createFb565Presenter,
} from '../../../platform/render565/index.js';

export const ROP3_FB_WIDTH = 240;
export const ROP3_FB_HEIGHT = 400;

export class Rop3Fb565 extends Fb565 {
  constructor(width = ROP3_FB_WIDTH, height = ROP3_FB_HEIGHT, { onMutate = null } = {}) {
    super(width, height, { kind: 'rop3-fb565', workingExpansion: 'replicate', onMutate });
  }

  clone() {
    const copy = new Rop3Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((entry) => ({ ...entry }));
    return copy;
  }
}

/** Pack-3 context shim: platform shim pinned to replicate working expansion. */
export function createRop3Fb565ContextShim(fb) {
  return createFb565ContextShim(fb, { workingExpansion: 'replicate' });
}

/**
 * Pack-3 presenter over an injected display layout: the platform
 * single-buffer presenter in working-RGBA mode (`useWorkingRgba: true`,
 * bit-replicated) with the Pack-3 `layout.present()` surface injected
 * as the nearest presenter. `present()` re-presents the caller's
 * framebuffer, or the last one successfully presented through
 * `presentFb(fb)`.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop3FbPresenter(canvas, layout = null) {
  const base = createFb565Presenter(canvas, {
    layout,
    useWorkingRgba: true,
    createNearest: (lay) => (typeof lay?.present === 'function'
      ? {
        present: (src) => {
          if (!src?.getContext?.('2d')?.__rop3PresentHooked) lay.present();
        },
        dispose: () => lay?.presenter?.dispose?.(),
      }
      : null),
  });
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
