// @ts-check
/**
 * Thin Pack-4 framebuffer wrapper: `Rop4Fb565` is the Classic
 * `ClassicFb565` pinned to `kind: 'rop4-fb565'` with bit-replication
 * working expansion (Pack-4 parity: `surface565ToRgba4` / `op-painter.js`
 * expand RGB565 with `(r<<3)|(r>>2)`, `(g<<2)|(g>>4)`, `(b<<3)|(b>>2)`),
 * so the presenter uploads the bit-replicated working RGBA
 * (`useWorkingRgba: true`) for exact 0-diff parity. Zero-copy views
 * (`w`/`h`/`px`/`data`, `asSurface4()`, `asUiFb565()`) share `words`.
 */
import {
  ClassicFb565,
  createClassicFb565ContextShimFor,
  createClassicLatchedFbPresenter,
  createClassicPresentHookedNearest,
} from '../../../../platform/classic/fb565-factory.js';
import { Fb565 as UiFb565 } from './ui565.js';

/** Pack-4 framebuffer width (400). */
export const ROP4_FB_WIDTH = 400;

/** Pack-4 framebuffer height (240). */
export const ROP4_FB_HEIGHT = 240;

/** Pack-4 transparent key word. */
export const ROP4_TRANSPARENT_KEY = 0xf81f;

/**
 * Pack-4 framebuffer: `ClassicFb565` pinned to `kind: 'rop4-fb565'`
 * with bit-replication working expansion and the Pack-4 default size.
 */
export class Rop4Fb565 extends ClassicFb565 {
  /** @type {any} */
  _surface4 = null;

  /** @type {any} */
  _uiFb565 = null;

  /**
   * @param {number} [width]
   * @param {number} [height]
   * @param {{ onMutate?: (() => void) | null }} [options]
   */
  constructor(width = ROP4_FB_WIDTH, height = ROP4_FB_HEIGHT, { onMutate = null } = {}) {
    super(width, height, { kind: 'rop4-fb565', workingExpansion: 'replicate', onMutate });
  }

  /** @returns {number} */
  get w() { return this.width; }

  /** @returns {number} */
  get h() { return this.height; }

  /** @returns {any} */
  get px() { return this.words; }

  /** @returns {any} */
  get data() { return this.words; }

  /**
   * Zero-copy `{ w, h, px }` surface view sharing `words`.
   *
   * @returns {any}
   */
  asSurface4() {
    if (!this._surface4) this._surface4 = { w: this.width, h: this.height, px: this.words };
    return this._surface4;
  }

  /**
   * Zero-copy `ui565.js` `Fb565` view sharing `words`.
   *
   * @returns {any}
   */
  asUiFb565() {
    if (!this._uiFb565) this._uiFb565 = new UiFb565(this.width, this.height, this.words);
    return this._uiFb565;
  }

  /**
   * @returns {any}
   */
  snapshotWords() { return this.words.slice(); }

  /**
   * @param {any} snap
   * @returns {boolean}
   */
  restoreWords(snap) {
    if (!(snap instanceof Uint16Array) || snap.length !== this.words.length) {
      throw new RangeError('rop4-fb565: snapshot must be a Uint16Array matching the framebuffer length');
    }
    this.words.set(snap);
    this.markDirty();
    return true;
  }

  /**
   * Independent copy of this framebuffer's words, clip, and clip
   * stack, as a new `Rop4Fb565`.
   *
   * @returns {Rop4Fb565}
   */
  clone() {
    const copy = new Rop4Fb565(this.width, this.height);
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((/** @type {any} */ entry) => ({ ...entry }));
    return copy;
  }
}

/**
 * Pack-4 context shim: the Classic shim pinned to replicate working
 * expansion.
 *
 * @param {any} fb
 * @returns {any}
 */
export function createRop4Fb565ContextShim(fb) {
  return createClassicFb565ContextShimFor(fb, 'replicate');
}

/**
 * Pack-4 presenter over an injected display layout: the Classic
 * latched single-buffer presenter in working-RGBA mode
 * (`useWorkingRgba: true`, bit-replicated) with the Pack-4
 * `layout.present()` surface injected as the nearest presenter.
 * `present()` re-presents the caller's framebuffer, or the last one
 * successfully presented through `presentFb(fb)`.
 *
 * @param {any} canvas
 * @param {any} [layout]
 * @returns {any}
 */
export function createRop4FbPresenter(canvas, layout = null) {
  return createClassicLatchedFbPresenter(canvas, {
    layout,
    useWorkingRgba: true,
    createNearest: createClassicPresentHookedNearest('__rop4PresentHooked'),
    ownsNearest: true,
  });
}
