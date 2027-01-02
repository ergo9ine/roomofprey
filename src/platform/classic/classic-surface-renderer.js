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
import { clamp01 } from '../primitives/int-math.js';
import {
  ClassicFb565,
  FB565_HEIGHT,
  FB565_WIDTH,
  createClassicFb565ContextShim,
  createClassicLatchedFbPresenter,
  decodeClassicPngToImage565,
} from './fb565-factory.js';
import { PackError } from '../primitives/errors.js';

/**
 * @typedef {object} ClassicSurfaceRendererOptions
 * @property {number} [width]
 * @property {number} [height]
 * @property {boolean} [useAssetStore]
 * @property {boolean} [coalescePresents]
 * @property {boolean} [useNamedSnapshots]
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

/**
 * Create the live framebuffer through the renderer's injected factory.
 * Coalesce mode passes the `onMutate` present hook as a third argument;
 * the plain 2-arg call keeps Pack 2 factory signatures untouched.
 *
 * @param {any} renderer
 * @param {number} width
 * @param {number} height
 * @param {boolean} coalescePresents
 * @returns {any}
 */
function createSurfaceFb(renderer, width, height, coalescePresents) {
  if (coalescePresents !== true) return callFactory(renderer._createFb, width, height);
  const onMutate = renderer.canvas ? () => renderer.schedulePresent() : null;
  return callFactory(renderer._createFb, width, height, { onMutate });
}

/** Classic `Renderer` surface over the RGB565 software framebuffer. */
export class ClassicSurfaceRenderer {
  #disposed = false;

  #presentScheduled = false;

  #presentBatchDepth = 0;

  #presentDirty = false;

  /** @type {any} */
  #fallbackPresenter = null;

  #snapshots = new Map();

  #coalescePresents = false;

  /** @type {any} */ #_createFb;
  /** @returns {any} */ get _createFb() { return this.#_createFb; }
  /** @param {any} value */ set _createFb(value) { this.#_createFb = value; }
  /** @type {any} */ #_createContextShim;
  /** @returns {any} */ get _createContextShim() { return this.#_createContextShim; }
  /** @param {any} value */ set _createContextShim(value) { this.#_createContextShim = value; }
  /** @type {any} */ #_createPresenter;
  /** @returns {any} */ get _createPresenter() { return this.#_createPresenter; }
  /** @param {any} value */ set _createPresenter(value) { this.#_createPresenter = value; }
  /** @type {any} */ #_decodePng;
  /** @returns {any} */ get _decodePng() { return this.#_decodePng; }
  /** @param {any} value */ set _decodePng(value) { this.#_decodePng = value; }
  /** @type {any} */ #canvas;
  /** @returns {any} */ get canvas() { return this.#canvas; }
  /** @param {any} value */ set canvas(value) { this.#canvas = value; }
  /** @type {any} */ #useNamedSnapshots;
  /** @returns {any} */ get useNamedSnapshots() { return this.#useNamedSnapshots; }
  /** @param {any} value */ set useNamedSnapshots(value) { this.#useNamedSnapshots = value; }
  /** @type {any} */ #fb;
  /** @returns {any} */ get fb() { return this.#fb; }
  /** @param {any} value */ set fb(value) { this.#fb = value; }
  /** @type {any} */ #ctx;
  /** @returns {any} */ get ctx() { return this.#ctx; }
  /** @param {any} value */ set ctx(value) { this.#ctx = value; }
  /** @type {any} */ #paintPolicy;
  /** @returns {any} */ get paintPolicy() { return this.#paintPolicy; }
  /** @param {any} value */ set paintPolicy(value) { this.#paintPolicy = value; }
  /** @type {any} */ #assetStore;
  /** @returns {any} */ get assetStore() { return this.#assetStore; }
  /** @param {any} value */ set assetStore(value) { this.#assetStore = value; }
  /** @type {any} */ #cache;
  /** @returns {any} */ get cache() { return this.#cache; }
  /** @param {any} value */ set cache(value) { this.#cache = value; }
  /** @type {any} */ #presentation;
  /** @returns {any} */ get presentation() { return this.#presentation; }
  /** @param {any} value */ set presentation(value) { this.#presentation = value; }
  /** @type {any} */ #host;
  /** @returns {any} */ get host() { return this.#host; }
  /** @param {any} value */ set host(value) { this.#host = value; }
  /** @type {any} */ #doc;
  /** @returns {any} */ get doc() { return this.#doc; }
  /** @param {any} value */ set doc(value) { this.#doc = value; }
  /** @type {any} */ #font;
  /** @returns {any} */ get font() { return this.#font; }
  /** @param {any} value */ set font(value) { this.#font = value; }
  /** @type {any} */ #lastDrawList;
  /** @returns {any} */ get lastDrawList() { return this.#lastDrawList; }
  /** @param {any} value */ set lastDrawList(value) { this.#lastDrawList = value; }

  /**
   * @param {any} [canvas]
   * @param {ClassicSurfaceRendererOptions} [options]
   */
  constructor(canvas = null, {
    width = FB565_WIDTH,
    height = FB565_HEIGHT,
    useAssetStore = true,
    coalescePresents = false,
    useNamedSnapshots = false,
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
    this.#_createFb = resolveFactory(createFb, (/** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ opts) => new ClassicFb565(w, h, opts));
    this.#_createContextShim = resolveFactory(createContextShim, createClassicFb565ContextShim);
    this.#_createPresenter = resolveFactory(createPresenter, defaultCreatePresenter);
    this.#_decodePng = resolveFactory(decodePng, decodeClassicPngToImage565);
    this.#canvas = canvas;
    this.#coalescePresents = coalescePresents === true;
    this.#useNamedSnapshots = useNamedSnapshots === true;
    if (canvas && typeof canvas === 'object' && registry) registry.set(canvas, this);
    this.#fb = createSurfaceFb(this, width, height, coalescePresents);
    this.#ctx = this.createContextShim(this.#fb);
    this.#paintPolicy = policy ?? null;
    if (useAssetStore === false) {
      this.#assetStore = null;
      this.#cache = null;
    } else {
      this.#assetStore = new AssetStore565({
        fetchBytes,
        decodePng: this.#_decodePng,
        timeoutMs: assetLoadTimeoutMs,
        maxBytes: maxCacheBytes > 0 ? maxCacheBytes : undefined,
        resolvePolicy: () => this.#paintPolicy,
      });
      this.#cache = this.#assetStore.cache;
    }
    this.#presentation = null;
    this.#host = null;
    this.#doc = doc;
    this.#font = null;
    this.#lastDrawList = null;
  }

  /**
   * Install the effects host (mirrors `Renderer.setEffectsHost`).
   *
   * @param {any} host
   * @returns {any}
   */
  setEffectsHost(host) {
    this.#host = host;
  }

  /**
   * Drop every cached decoded image (mirrors `Renderer.clearImageCache`).
   *
   * @returns {any}
   */
  clearImageCache() {
    if (this.#assetStore && typeof this.#assetStore.clear === 'function') this.#assetStore.clear();
  }

  /** Alias of `clearImageCache` (host stacks call either name). */
  clearCache() {
    this.clearImageCache();
  }

  /**
   * Load and cache one decoded Image565 through the asset store.
   * Rejects when the renderer was built without an asset store
   * (`useAssetStore === false`) instead of dereferencing `null`.
   *
   * @param {any} url
   * @param {any} format
   * @param {any} [opts]
   * @returns {any}
   */
  loadImage(url, format, opts) {
    if (!this.#assetStore) return Promise.reject(new PackError('RENDERER_ERROR', 'renderer: asset store unavailable'));
    return this.#assetStore.loadImage(url, format, opts);
  }

  /**
   * Context shim bound to a framebuffer (defaults to the live one).
   *
   * @param {any} [fb]
   * @returns {any}
   */
  createContextShim(fb = this.#fb) {
    return callFactory(this.#_createContextShim, fb);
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
    if (this.#presentation || !layoutOrPresenter) return false;
    const presenter = isDisplayLayout(layoutOrPresenter)
      ? callFactory(this.#_createPresenter, this.#canvas, layoutOrPresenter)
      : layoutOrPresenter;
    if (!presenter) return false;
    if (this.#fallbackPresenter) {
      const fallback = this.#fallbackPresenter;
      this.#fallbackPresenter = null;
      if (typeof fallback.dispose === 'function') fallback.dispose();
    }
    this.#presentation = presenter;
    return true;
  }

  /** Hold scheduled presents across async frame steps (re-entrant). */
  beginPresentBatch() {
    this.#presentBatchDepth += 1;
  }

  /** Release one batch level; flush once when the outermost batch closes. */
  endPresentBatch() {
    if (this.#presentBatchDepth > 0) this.#presentBatchDepth -= 1;
    if (this.#presentBatchDepth === 0 && this.#presentDirty && !this.#disposed) {
      this.#presentDirty = false;
      this.schedulePresent();
    }
  }

  /**
   * Coalesce framebuffer mutations into one microtask present: repeat
   * `onMutate` calls before the microtask runs schedule nothing extra,
   * and a mutation after `dispose()` never presents.
   */
  schedulePresent() {
    if (!this.#canvas || this.#disposed) return;
    if (this.#presentBatchDepth > 0) {
      this.#presentDirty = true;
      return;
    }
    if (this.#presentScheduled) return;
    this.#presentScheduled = true;
    queueMicrotask(() => {
      this.#presentScheduled = false;
      if (this.#disposed) return;
      if (this.#presentBatchDepth > 0) {
        this.#presentDirty = true;
        return;
      }
      this.present();
    });
  }

  /**
   * Present the live framebuffer: through the installed presenter's
   * `presentFb` / `present`, else as a one-shot blit to the canvas.
   * In coalesce mode (`coalescePresents === true`) the fallback is a
   * reusable presenter created lazily once via
   * `this.#_createPresenter(this.#canvas, null)` instead of a one-shot
   * blit. Returns `false` once disposed.
   *
   * @returns {any}
   */
  present() {
    if (this.#disposed) return false;
    const presentation = this.#presentation;
    if (presentation && typeof presentation.presentFb === 'function') {
      return presentation.presentFb(this.#fb);
    }
    if (presentation && typeof presentation.present === 'function') {
      return presentation.present() ?? false;
    }
    if (!this.#canvas) return false;
    if (this.#coalescePresents) {
      if (!this.#fallbackPresenter) {
        this.#fallbackPresenter = callFactory(this.#_createPresenter, this.#canvas, null);
      }
      return this.#fallbackPresenter ? this.#fallbackPresenter.presentFb(this.#fb) : false;
    }
    return presentFbToCanvas(this.#fb, this.#canvas);
  }

  /** Idempotent teardown: dispose presenters, drop cache and snapshots. */
  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#presentBatchDepth = 0;
    this.#presentDirty = false;
    const presentation = this.#presentation;
    this.#presentation = null;
    if (presentation && typeof presentation.dispose === 'function') presentation.dispose();
    const fallback = this.#fallbackPresenter;
    this.#fallbackPresenter = null;
    if (fallback && typeof fallback.dispose === 'function') fallback.dispose();
    if (this.#assetStore && typeof this.#assetStore.clear === 'function') this.#assetStore.clear();
    this.#snapshots.clear();
  }

  /**
   * Capture the live framebuffer words under `key`, delegating to
   * `fb.snapshotWords()` when the framebuffer provides it and falling
   * back to a copy of `fb.words` otherwise.
   *
   * @param {any} key
   * @returns {any}
   */
  captureSnapshot(key) {
    let snap = null;
    if (typeof this.#fb?.snapshotWords === 'function') snap = this.#fb.snapshotWords();
    else if (this.#fb?.words && typeof this.#fb.words.slice === 'function') snap = this.#fb.words.slice();
    else return null;
    this.#snapshots.set(key, snap);
    return snap;
  }

  /**
   * Restore the snapshot stored under `key`; `false` when missing or
   * when the framebuffer cannot restore it. Delegates to
   * `fb.restoreWords(snap)` when available.
   *
   * @param {any} key
   * @returns {boolean}
   */
  restoreSnapshot(key) {
    const snap = this.#snapshots.get(key);
    if (!snap) return false;
    if (typeof this.#fb?.restoreWords === 'function') {
      this.#fb.restoreWords(snap);
      return true;
    }
    if (this.#fb?.words && typeof this.#fb.words.set === 'function') {
      this.#fb.words.set(snap);
      if (typeof this.#fb.markDirty === 'function') this.#fb.markDirty();
      return true;
    }
    return false;
  }

  /**
   * True when a snapshot is stored under `key`.
   *
   * @param {any} key
   * @returns {boolean}
   */
  hasSnapshot(key) {
    return this.#snapshots.has(key);
  }

  /**
   * Drop the snapshot stored under `key`.
   *
   * @param {any} key
   * @returns {boolean}
   */
  clearSnapshot(key) {
    return this.#snapshots.delete(key);
  }

  /** Drop every named snapshot. */
  clearAllSnapshots() {
    this.#snapshots.clear();
  }

  /**
   * Install the font used by draw-list text ops (null clears it).
   *
   * @param {any} font
   * @returns {any}
   */
  setFont(font) {
    this.#font = font ?? null;
  }

  /**
   * Replay a draw-list IR (ops array or `{ ops }` envelope) on `fb`
   * (the live framebuffer by default) with `font` (the installed font
   * by default). Live-framebuffer runs are remembered as
   * `this.#lastDrawList`.
   *
   * @param {any} drawList
   * @param {{ font?: any, fb?: any }} [opts]
   * @returns {any}
   */
  executeDrawList(drawList, { font = this.#font, fb = this.#fb } = {}) {
    const res = platformExecuteDrawList(fb, drawList, { font });
    if (fb === this.#fb) this.#lastDrawList = drawList;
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
    this.#fb.clear(0);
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
      if (!source) throw new PackError('RENDERER_ERROR', `renderer: sprite part images[${part.image}] missing`);
      this.#fb.blitImage(source, Math.round(originX + part.x), Math.round(originY + part.y), {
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
    return this.#fb.clone();
  }

  /**
   * Overwrite the live framebuffer words from a same-size snapshot/stage.
   *
   * @param {any} snap
   * @returns {any}
   */
  restoreFb(snap) {
    this.#fb.copyFrom(snap);
  }

  /**
   * Little-endian RGB565 bytes for the live framebuffer (or into `out`).
   *
   * @param {any} [out]
   * @returns {any}
   */
  toRgb565Bytes(out) {
    return this.#fb.toRgb565LeBytes(out);
  }
}
