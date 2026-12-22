/**
 * Thin Pack-4 framebuffer wrapper: `Rop4Fb565` is the platform `Fb565`
 * pinned to `kind: 'rop4-fb565'` with bit-replication working expansion
 * (Pack-4 parity: `surface565ToRgba4` / `op-painter.js` expand RGB565
 * with `(r<<3)|(r>>2)`, `(g<<2)|(g>>4)`, `(b<<3)|(b>>2)`), so the
 * presenter uploads the bit-replicated working RGBA
 * (`useWorkingRgba: true`) for exact 0-diff parity. Zero-copy views
 * (`w`/`h`/`px`/`data`, `asSurface4()`, `asUiFb565()`) share `words`.
 */
import {
  Fb565,
  createFb565ContextShim,
  createFb565Presenter,
} from '../../../platform/render565/index.js';
import { Fb565 as UiFb565 } from './ui565.js';

export const ROP4_FB_WIDTH = 400;
export const ROP4_FB_HEIGHT = 240;
export const ROP4_TRANSPARENT_KEY = 0xf81f;

export class Rop4Fb565 extends Fb565 {
  constructor(width = ROP4_FB_WIDTH, height = ROP4_FB_HEIGHT, { onMutate = null } = {}) {
    super(width, height, { kind: 'rop4-fb565', workingExpansion: 'replicate', onMutate });
    this._surface4 = null;
    this._uiFb565 = null;
  }

  get w() { return this.width; }
  get h() { return this.height; }
  get px() { return this.words; }
  get data() { return this.words; }

  asSurface4() {
    if (!this._surface4) this._surface4 = { w: this.width, h: this.height, px: this.words };
    return this._surface4;
  }

  asUiFb565() {
    if (!this._uiFb565) this._uiFb565 = new UiFb565(this.width, this.height, this.words);
    return this._uiFb565;
  }

  snapshotWords() { return this.words.slice(); }

  restoreWords(snap) {
    if (!(snap instanceof Uint16Array) || snap.length !== this.words.length) {
      throw new RangeError('rop4-fb565: snapshot must be a Uint16Array matching the framebuffer length');
    }
    this.words.set(snap);
    this.markDirty();
    return true;
  }

  clone() {
    const copy = new Rop4Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((entry) => ({ ...entry }));
    return copy;
  }
}

/** Pack-4 context shim: platform shim pinned to replicate working expansion. */
export function createRop4Fb565ContextShim(fb) {
  return createFb565ContextShim(fb, { workingExpansion: 'replicate' });
}

/**
 * Pack-4 presenter over an injected display layout: the platform
 * single-buffer presenter in working-RGBA mode (`useWorkingRgba: true`,
 * bit-replicated) with the Pack-4 `layout.present()` surface injected
 * as the nearest presenter. `present()` re-presents the caller's
 * framebuffer, or the last one successfully presented through
 * `presentFb(fb)`.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop4FbPresenter(canvas, layout = null) {
  const base = createFb565Presenter(canvas, {
    layout,
    useWorkingRgba: true,
    createNearest: (lay) => (typeof lay?.present === 'function'
      ? {
        present: (src) => {
          if (!src?.getContext?.('2d')?.__rop4PresentHooked) lay.present();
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
