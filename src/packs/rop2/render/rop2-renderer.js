/**
 * Pure-Node Pack 2 renderer (`Rop2Renderer`): the `Renderer` host API
 * used by `src/packs/rop2/` (see `src/render/renderer.js`) backed by the
 * RGB565 framebuffer, the decoded-image asset store, and the optional fb
 * presenter. No DOM and no canvas implementation is used: with
 * `canvas === null` every paint lands in `this.fb` (240x400), so Pack-2
 * painters run headlessly under plain Node.
 *
 * Asset decoding mirrors Pack 2 exactly: `rgb565-indexed` art keeps its
 * extracted tRNS alpha (`preserveAlpha`), while the rare plain-`png`
 * art is keyed opaque like the original decoder. Load failures keep the
 * `renderer: ...` message prefixes recognised by
 * `isRop2RendererImageError` in the Pack-2 host.
 */

import {
  AssetStore565,
  decodePngToImage565,
  executeDrawList as platformExecuteDrawList,
  presentFbToCanvas,
} from '../../../platform/render565/index.js';
import {
  ROP2_FB_HEIGHT,
  ROP2_FB_WIDTH,
  Rop2Fb565,
  createRop2FbPresenter,
  createRop2Fb565ContextShim,
} from './rop2-fb565.js';

/** Pack-2 PNG decode policy (see the module header). */
function decodeRop2Png(bytes, { format, url }) {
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
 * Pack-2 display lane) that carries no presenter of its own yet.
 */
function isDisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (value.presentFb || value.present) return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

const RENDERERS_BY_CANVAS = new WeakMap();

/** Look up the live `Rop2Renderer` bound to `canvas`, or `null`. */
export function getRop2RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/** Pack-2 `Renderer` host API over the RGB565 software framebuffer. */
export class Rop2Renderer {
  constructor(canvas = null, {
    assetLoadTimeoutMs = 0,
    maxCacheBytes = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    this.canvas = canvas;
    if (canvas && typeof canvas === 'object') RENDERERS_BY_CANVAS.set(canvas, this);
    this.fb = new Rop2Fb565(ROP2_FB_WIDTH, ROP2_FB_HEIGHT);
    this.ctx = createRop2Fb565ContextShim(this.fb);
    this.paintPolicy = policy ?? null;
    this.assetStore = new AssetStore565({
      fetchBytes,
      decodePng: decodeRop2Png,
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

  /** Install the effects host (mirrors `Renderer.setEffectsHost`). */
  setEffectsHost(host) {
    this.host = host;
  }

  /** Drop every cached decoded image (mirrors `Renderer.clearImageCache`). */
  clearImageCache() {
    this.assetStore.clear();
  }

  /** Load and cache one decoded Image565 through the asset store. */
  loadImage(url, format, opts) {
    return this.assetStore.loadImage(url, format, opts);
  }

  /** Context shim bound to a framebuffer (defaults to the live one). */
  createContextShim(fb = this.fb) {
    return createRop2Fb565ContextShim(fb);
  }

  /**
   * Install a physical presenter once (mirrors
   * `Renderer.installPresentation`). A bare display layout is wrapped
   * in the Pack-2 fb presenter bound to this renderer's canvas.
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isDisplayLayout(layoutOrPresenter)
      ? createRop2FbPresenter(this.canvas, layoutOrPresenter)
      : layoutOrPresenter;
    if (!presenter) return false;
    this.presentation = presenter;
    return true;
  }

  /**
   * Present the live framebuffer: through the installed presenter's
   * `presentFb` / `present`, else as a one-shot blit to the canvas.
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
