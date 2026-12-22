/**
 * Pure-Node Pack 3 renderer (`Rop3Renderer`): the `Renderer` host API
 * used by `src/packs/rop3/` backed by the RGB565 framebuffer, the
 * decoded-image asset store, and the optional fb presenter. No DOM
 * and no canvas implementation is used: with `canvas === null` every
 * paint lands in `this.fb` (240x400), so Pack-3 painters run headlessly
 * under plain Node.
 *
 * Asset decoding mirrors Pack 2 exactly: `rgb565-indexed` art keeps its
 * extracted tRNS alpha (`preserveAlpha`), while the rare plain-`png`
 * art is keyed opaque like the original decoder.
 *
 * Pack-3 presentation differs in two ways. First, the framebuffer
 * carries an `onMutate` hook that drives `schedulePresent()`: any
 * number of mutations within one turn coalesce into a single
 * microtask `present()`. Second, presents upload the bit-replicated
 * working RGBA (`useWorkingRgba: true`, Pack-3 raster parity) rather
 * than the display-truncated expansion Pack 2 uses.
 */

import {
  AssetStore565,
  decodePngToImage565,
  executeDrawList as platformExecuteDrawList,
} from '../../../platform/render565/index.js';
import {
  ROP3_FB_HEIGHT,
  ROP3_FB_WIDTH,
  Rop3Fb565,
  createRop3FbPresenter,
  createRop3Fb565ContextShim,
} from './rop3-fb565.js';

/** Pack-3 PNG decode policy (see the module header). */
function decodeRop3Png(bytes, { format, url }) {
  return decodePngToImage565(bytes, {
    format,
    url,
    preserveAlpha: format === 'rgb565-indexed',
    restoreOpaqueBlack: false,
    kind: 'image565',
  });
}

/** Clamp a float alpha to 0..1 (non-finite reads as 0). */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer float alpha (0..1) -> framebuffer byte alpha (0..255). */
function alphaByte(alpha) {
  return Math.round(clamp01(alpha) * 255);
}

/**
 * True for a display layout (`sampleDpr` / `stage`, as attached by the
 * Pack-3 display lane) that carries no presenter of its own yet.
 */
function isDisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.presentFb === 'function') return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

const RENDERERS_BY_CANVAS = new WeakMap();

/** Look up the live `Rop3Renderer` bound to `canvas`, or `null`. */
export function getRop3RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/** Pack-3 `Renderer` host API over the RGB565 software framebuffer. */
export class Rop3Renderer {
  constructor(canvas = null, {
    assetLoadTimeoutMs = 0,
    maxCacheBytes = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    this.canvas = canvas;
    if (canvas && typeof canvas === 'object') RENDERERS_BY_CANVAS.set(canvas, this);
    this._disposed = false;
    this._presentScheduled = false;
    this._presentBatchDepth = 0;
    this._presentDirty = false;
    this.fb = new Rop3Fb565(ROP3_FB_WIDTH, ROP3_FB_HEIGHT, {
      onMutate: canvas ? () => this.schedulePresent() : null,
    });
    this.ctx = createRop3Fb565ContextShim(this.fb);
    this.paintPolicy = policy ?? null;
    this.assetStore = new AssetStore565({
      fetchBytes,
      decodePng: decodeRop3Png,
      timeoutMs: assetLoadTimeoutMs,
      maxBytes: maxCacheBytes > 0 ? maxCacheBytes : undefined,
      resolvePolicy: () => this.paintPolicy,
    });
    this.cache = this.assetStore.cache;
    this.presentation = null;
    this._fallbackPresenter = null;
    this.host = null;
    this.doc = doc;
    this.font = null;
    this.lastDrawList = null;
  }

  /** Install the effects host (mirrors `Renderer.setEffectsHost`). */
  setEffectsHost(host) {
    this.host = host;
  }

  /** Drop every cached decoded image (mirrors `Renderer.clearImageCache`). */
  clearImageCache() {
    this.assetStore.clear();
  }

  /** Alias of `clearImageCache` (the Pack-3 host stack calls either). */
  clearCache() {
    this.assetStore.clear();
  }

  /** Load and cache one decoded Image565 through the asset store. */
  loadImage(url, format, opts) {
    return this.assetStore.loadImage(url, format, opts);
  }

  /** Context shim bound to a framebuffer (defaults to the live one). */
  createContextShim(fb = this.fb) {
    return createRop3Fb565ContextShim(fb);
  }

  /**
   * Install a physical presenter once (mirrors
   * `Renderer.installPresentation`). A bare display layout is wrapped
   * in the Pack-3 fb presenter bound to this renderer's canvas.
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isDisplayLayout(layoutOrPresenter)
      ? createRop3FbPresenter(this.canvas, layoutOrPresenter)
      : layoutOrPresenter;
    if (!presenter) return false;
    if (this._fallbackPresenter) {
      const fallback = this._fallbackPresenter;
      this._fallbackPresenter = null;
      if (typeof fallback.dispose === 'function') fallback.dispose();
    }
    this.presentation = presenter;
    return true;
  }

  /** Hold scheduled presents across async frame steps (re-entrant). */
  beginPresentBatch() {
    this._presentBatchDepth += 1;
  }

  /** Release one batch level; flush once when the outermost batch closes. */
  endPresentBatch() {
    if (this._presentBatchDepth > 0) this._presentBatchDepth -= 1;
    if (this._presentBatchDepth === 0 && this._presentDirty && !this._disposed) {
      this._presentDirty = false;
      this.schedulePresent();
    }
  }

  /**
   * Coalesce framebuffer mutations into one microtask present: repeat
   * `onMutate` calls before the microtask runs schedule nothing extra,
   * and a mutation after `dispose()` never presents.
   */
  schedulePresent() {
    if (!this.canvas || this._disposed) return;
    if (this._presentBatchDepth > 0) {
      this._presentDirty = true;
      return;
    }
    if (this._presentScheduled) return;
    this._presentScheduled = true;
    queueMicrotask(() => {
      this._presentScheduled = false;
      if (this._disposed) return;
      if (this._presentBatchDepth > 0) {
        this._presentDirty = true;
        return;
      }
      this.present();
    });
  }

  /**
   * Present the live framebuffer: through the installed presenter's
   * `presentFb` / `present`, else as a one-shot working-RGBA blit to
   * the canvas. Returns `false` once disposed.
   */
  present() {
    if (this._disposed) return false;
    const presentation = this.presentation;
    if (presentation && typeof presentation.presentFb === 'function') {
      return presentation.presentFb(this.fb);
    }
    if (presentation && typeof presentation.present === 'function') {
      return presentation.present() ?? false;
    }
    if (!this.canvas) return false;
    if (!this._fallbackPresenter) {
      this._fallbackPresenter = createRop3FbPresenter(this.canvas, null);
    }
    return this._fallbackPresenter ? this._fallbackPresenter.presentFb(this.fb) : false;
  }

  /** Idempotent teardown: dispose the presenter, drop the image cache. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._presentBatchDepth = 0;
    this._presentDirty = false;
    const presentation = this.presentation;
    this.presentation = null;
    if (presentation && typeof presentation.dispose === 'function') presentation.dispose();
    const fallback = this._fallbackPresenter;
    this._fallbackPresenter = null;
    if (fallback && typeof fallback.dispose === 'function') fallback.dispose();
    this.assetStore.clear();
  }

  /** Install the font used by draw-list text ops (null clears it). */
  setFont(font) {
    this.font = font ?? null;
  }

  /**
   * Replay a draw-list IR (ops array or `{ ops }` envelope) on `fb`
   * (the live framebuffer by default) with `font` (the installed font
   * by default). Live-framebuffer runs are remembered as
   * `this.lastDrawList`.
   */
  executeDrawList(drawList, { font = this.font, fb = this.fb } = {}) {
    const res = platformExecuteDrawList(fb, drawList, { font });
    if (fb === this.fb) this.lastDrawList = drawList;
    return res;
  }

  /** Execute a draw list, then present unless `opts.present === false`. */
  renderDrawList(drawList, opts = {}) {
    const res = this.executeDrawList(drawList, opts);
    if (opts.present !== false) this.present();
    return res;
  }

  /** Clear the live framebuffer to black (mirrors `Renderer.clear`). */
  clear() {
    this.fb.clear(0);
  }

  /** Draw sprite parts with a float alpha (0..1); offsets apply directly. */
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

  /** Independent copy of the live framebuffer words/clip state. */
  snapshotFb() {
    return this.fb.clone();
  }

  /** Overwrite the live framebuffer words from a same-size snapshot/stage. */
  restoreFb(snap) {
    this.fb.copyFrom(snap);
  }

  /** Little-endian RGB565 bytes for the live framebuffer (or into `out`). */
  toRgb565Bytes(out) {
    return this.fb.toRgb565LeBytes(out);
  }
}
