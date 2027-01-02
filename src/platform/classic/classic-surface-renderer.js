// @ts-check
/**
 * Classic (Packs 2-4) RGB565 software-framebuffer surface renderer
 * (`ClassicSurfaceRenderer`): the `Renderer` host API surface backed by
 * the RGB565 framebuffer, the decoded-image asset store, and the
 * optional fb presenter, promoted from the Pack 2 renderer with no pack
 * imports. Framebuffer/context/presenter/PNG factories are injected so
 * each pack pins its own kind, working expansion, nearest presenter,
 * and decode policy; the Classic factory defaults apply otherwise. No
 * DOM and no canvas implementation is used: with `canvas === null`
 * every paint lands in `this.fb` (240x400), so painters run headlessly
 * under plain Node.
 */

import {
  AssetStore565,
  executeDrawList as platformExecuteDrawList,
  presentFbToCanvas,
} from '../render565/index.js';
import {
  ClassicFb565,
  FB565_HEIGHT,
  FB565_WIDTH,
  createClassicFb565ContextShim,
  createClassicLatchedFbPresenter,
  decodeClassicPngToImage565,
} from './fb565-factory.js';

/**
 * @typedef {object} ClassicSurfaceRendererOptions
 * @property {any} [createFb]
 * @property {any} [createContextShim]
 * @property {any} [createPresenter]
 * @property {any} [decodePng]
 * @property {any} [registry]
 * @property {number} [assetLoadTimeoutMs]
 * @property {number} [maxCacheBytes]
 * @property {any} [fetchBytes]
 * @property {any} [policy]
 * @property {any} [doc]
 */

/** Clamp a float alpha to 0..1 (non-finite reads as 0). */
/**
 * @param {any} value
 * @returns {number}
 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer float alpha (0..1) -> framebuffer byte alpha (0..255). */
/**
 * @param {any} alpha
 * @returns {number}
 */
function alphaByte(alpha) {
  return Math.round(clamp01(alpha) * 255);
}

/**
 * True for a display layout (`sampleDpr` / `stage`, as attached by a
 * display lane) that carries no presenter of its own yet.
 *
 * @param {any} value
 * @returns {boolean}
 */
function isDisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.presentFb || value.present) return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

/** Invoke an injected factory; class-shaped factories are constructed. */
/**
 * @param {any} factory
 * @param {...any} args
 * @returns {any}
 */
function callFactory(factory, ...args) {
  const source = Function.prototype.toString.call(factory);
  if (/^\s*class[\s{]/.test(source)) return new factory(...args);
  return factory(...args);
}

/** Resolve an injected factory or fall back to the supplied default. */
/**
 * @param {any} factory
 * @param {any} fallback
 * @returns {any}
 */
function resolveFactory(factory, fallback) {
  return typeof factory === 'function' ? factory : fallback;
}

/** Classic `Renderer` surface over the RGB565 software framebuffer. */
export class ClassicSurfaceRenderer {
  /**
   * @param {any} [canvas]
   * @param {ClassicSurfaceRendererOptions} [options]
   */
  constructor(canvas = null, {
    createFb = null,
    createContextShim = null,
    createPresenter = null,
    decodePng = null,
    registry = null,
    assetLoadTimeoutMs = 0,
    maxCacheBytes = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    const defaultCreatePresenter = (/** @type {any} */ presenterCanvas, /** @type {any} */ layout) =>
      createClassicLatchedFbPresenter(presenterCanvas, { layout, policy, doc });
    this._createFb = resolveFactory(createFb, (/** @type {any} */ w, /** @type {any} */ h) => new ClassicFb565(w, h));
    this._createContextShim = resolveFactory(createContextShim, createClassicFb565ContextShim);
    this._createPresenter = resolveFactory(createPresenter, defaultCreatePresenter);
    this._decodePng = resolveFactory(decodePng, decodeClassicPngToImage565);
    this.canvas = canvas;
    if (canvas && typeof canvas === 'object' && registry) registry.set(canvas, this);
    this.fb = callFactory(this._createFb, FB565_WIDTH, FB565_HEIGHT);
    this.ctx = this.createContextShim(this.fb);
    this.paintPolicy = policy ?? null;
    this.assetStore = new AssetStore565({
      fetchBytes,
      decodePng: this._decodePng,
      timeoutMs: assetLoadTimeoutMs,
      maxBytes: maxCacheBytes > 0 ? maxCacheBytes : undefined,
      resolvePolicy: () => this.paintPolicy,
    });
    this.cache = this.assetStore.cache;
    this.presentation = null;
    this.host = null;
    this.doc = doc;
    this.font = null;
    this.lastDrawList = null;
  }

  /**
   * Install the effects host (mirrors `Renderer.setEffectsHost`).
   *
   * @param {any} host
   * @returns {any}
   */
  setEffectsHost(host) {
    this.host = host;
  }

  /**
   * Drop every cached decoded image (mirrors `Renderer.clearImageCache`).
   *
   * @returns {any}
   */
  clearImageCache() {
    this.assetStore.clear();
  }

  /**
   * Load and cache one decoded Image565 through the asset store.
   *
   * @param {any} url
   * @param {any} format
   * @param {any} [opts]
   * @returns {any}
   */
  loadImage(url, format, opts) {
    return this.assetStore.loadImage(url, format, opts);
  }

  /**
   * Context shim bound to a framebuffer (defaults to the live one).
   *
   * @param {any} [fb]
   * @returns {any}
   */
  createContextShim(fb = this.fb) {
    return callFactory(this._createContextShim, fb);
  }

  /**
   * Install a physical presenter once (mirrors
   * `Renderer.installPresentation`). A bare display layout is wrapped
   * in the fb presenter bound to this renderer's canvas.
   *
   * @param {any} layoutOrPresenter
   * @returns {boolean}
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isDisplayLayout(layoutOrPresenter)
      ? callFactory(this._createPresenter, this.canvas, layoutOrPresenter)
      : layoutOrPresenter;
    if (!presenter) return false;
    this.presentation = presenter;
    return true;
  }

  /**
   * Present the live framebuffer: through the installed presenter's
   * `presentFb` / `present`, else as a one-shot blit to the canvas.
   *
   * @returns {any}
   */
  present() {
    const presentation = this.presentation;
    if (presentation && typeof presentation.presentFb === 'function') {
      return presentation.presentFb(this.fb);
    }
    if (presentation && typeof presentation.present === 'function') {
      return presentation.present() ?? false;
    }
    return this.canvas ? presentFbToCanvas(this.fb, this.canvas) : false;
  }

  /**
   * Install the font used by draw-list text ops (null clears it).
   *
   * @param {any} font
   * @returns {any}
   */
  setFont(font) {
    this.font = font ?? null;
  }

  /**
   * Replay a draw-list IR (ops array or `{ ops }` envelope) on `fb`
   * (the live framebuffer by default) with `font` (the installed font
   * by default). Live-framebuffer runs are remembered as
   * `this.lastDrawList`.
   *
   * @param {any} drawList
   * @param {{ font?: any, fb?: any }} [opts]
   * @returns {any}
   */
  executeDrawList(drawList, { font = this.font, fb = this.fb } = {}) {
    const res = platformExecuteDrawList(fb, drawList, { font });
    if (fb === this.fb) this.lastDrawList = drawList;
    return res;
  }

  /**
   * Execute a draw list, then present unless `opts.present === false`.
   *
   * @param {any} drawList
   * @param {any} [opts]
   * @returns {any}
   */
  renderDrawList(drawList, opts = {}) {
    const res = this.executeDrawList(drawList, opts);
    if (opts.present !== false) this.present();
    return res;
  }

  /**
   * Clear the live framebuffer to black (mirrors `Renderer.clear`).
   *
   * @returns {any}
   */
  clear() {
    this.fb.clear(0);
  }

  /**
   * Draw sprite parts with a float alpha (0..1); offsets apply directly.
   *
   * @param {any} images
   * @param {any} parts
   * @param {any} originX
   * @param {any} originY
   * @param {any} [alpha]
   * @returns {any}
   */
  drawSpriteParts(images, parts, originX, originY, alpha = 1) {
    const byteAlpha = alphaByte(alpha);
    for (const part of parts) {
      const source = images[part.image];
      if (!source) throw new Error(`renderer: sprite part images[${part.image}] missing`);
      this.fb.blitImage(source, Math.round(originX + part.x), Math.round(originY + part.y), {
        alpha: byteAlpha,
      });
    }
  }

  /**
   * Independent copy of the live framebuffer words/clip state.
   *
   * @returns {any}
   */
  snapshotFb() {
    return this.fb.clone();
  }

  /**
   * Overwrite the live framebuffer words from a same-size snapshot/stage.
   *
   * @param {any} snap
   * @returns {any}
   */
  restoreFb(snap) {
    this.fb.copyFrom(snap);
  }

  /**
   * Little-endian RGB565 bytes for the live framebuffer (or into `out`).
   *
   * @param {any} [out]
   * @returns {any}
   */
  toRgb565Bytes(out) {
    return this.fb.toRgb565LeBytes(out);
  }
}
