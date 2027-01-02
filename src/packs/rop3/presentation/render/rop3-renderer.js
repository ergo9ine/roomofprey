// @ts-check
/**
 * Pure-Node Pack 3 renderer (`Rop3Renderer`): the `Renderer` host API
 * used by `src/packs/rop3/` backed by the RGB565 framebuffer, the
 * decoded-image asset store, and the optional fb presenter. No DOM
 * and no canvas implementation is used: with `canvas === null` every
 * paint lands in `this.fb` (240x400), so Pack-3 painters run headlessly
 * under plain Node.
 *
 * Implementation lives in the Classic platform core
 * (`../../../platform/classic/classic-surface-renderer.js`); this
 * subclass only injects the Pack-3 factories (framebuffer, context
 * shim, presenter, PNG decoder, canvas registry), forwards the
 * asset/policy options, and enables microtask present coalescing, so
 * the Pack-3 behaviour stays identical. Asset decoding mirrors Pack 2
 * exactly: `rgb565-indexed` art keeps its extracted tRNS alpha
 * (`preserveAlpha`), while the rare plain-`png` art is keyed opaque
 * like the original decoder. Pack-3 presentation differs in two ways:
 * the framebuffer carries an `onMutate` hook that drives
 * `schedulePresent()` (any number of mutations within one turn
 * coalesce into a single microtask `present()`), and presents upload
 * the bit-replicated working RGBA (`useWorkingRgba: true`, Pack-3
 * raster parity) rather than the display-truncated expansion Pack 2
 * uses.
 */
import { ClassicSurfaceRenderer } from '../../../../platform/classic/classic-surface-renderer.js';
import { decodePngToImage565 } from '../../../../platform/render565/index.js';
import {
  ROP3_FB_HEIGHT,
  ROP3_FB_WIDTH,
  Rop3Fb565,
  createRop3FbPresenter,
  createRop3Fb565ContextShim,
} from './rop3-fb565.js';

/**
 * Pack-3 PNG decode policy (see the module header).
 *
 * @param {any} bytes
 * @param {{ format?: string, url?: string }} options
 * @returns {any}
 */
function decodeRop3Png(bytes, { format, url }) {
  return decodePngToImage565(bytes, {
    format,
    url,
    preserveAlpha: format === 'rgb565-indexed',
    restoreOpaqueBlack: false,
    kind: 'image565',
  });
}

/**
 * Live `Rop3Renderer` per canvas object.
 *
 * @type {WeakMap<any, any>}
 */
const RENDERERS_BY_CANVAS = new WeakMap();

/**
 * Look up the live `Rop3Renderer` bound to `canvas`, or `null`.
 *
 * @param {any} canvas
 * @returns {any}
 */
export function getRop3RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/**
 * True for a display layout (`sampleDpr` / `stage`, as attached by the
 * Pack-3 display lane) that carries no presenter of its own yet. This
 * is the original Pack-3 test (only a `presentFb` function marks a
 * presenter): an `attachRop3Display`-shaped layout carries `present`
 * but must still be wrapped in the Pack-3 fb presenter.
 *
 * @param {any} value
 * @returns {boolean}
 */
function isRop3DisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.presentFb === 'function') return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

/**
 * Pack-3 `Renderer` host API over the RGB565 software framebuffer, on
 * the Classic surface-renderer core with Pack-3 factories injected.
 * `clearCache`, `beginPresentBatch`, `endPresentBatch`, and
 * `schedulePresent` (including the exact microtask coalescing
 * semantics) are inherited from `ClassicSurfaceRenderer` here with
 * `coalescePresents: true`; `present`, `installPresentation`, and
 * `dispose` are overridden only to preserve the Pack-3 fallback
 * presenter (`_fallbackPresenter`, created lazily by `present()` and
 * disposed by `installPresentation`/`dispose`) and the Pack-3
 * display-layout wrapping rule above.
 */
export class Rop3Renderer extends ClassicSurfaceRenderer {
  /**
   * @param {any} [canvas]
   * @param {{ assetLoadTimeoutMs?: number, maxCacheBytes?: number, fetchBytes?: any, policy?: any, doc?: any }} [options]
   */
  constructor(canvas = null, {
    assetLoadTimeoutMs = 0,
    maxCacheBytes = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    super(canvas, {
      width: ROP3_FB_WIDTH,
      height: ROP3_FB_HEIGHT,
      createFb: Rop3Fb565,
      createContextShim: createRop3Fb565ContextShim,
      createPresenter: createRop3FbPresenter,
      decodePng: decodeRop3Png,
      registry: RENDERERS_BY_CANVAS,
      assetLoadTimeoutMs,
      maxCacheBytes,
      fetchBytes,
      policy,
      doc,
      coalescePresents: true,
    });
  }

  /** @type {any} */
  _fallbackPresenter = null;

  /** @type {boolean} */
  _rop3Disposed = false;

  /**
   * Install a physical presenter once (mirrors
   * `Renderer.installPresentation`). A bare Pack-3 display layout is
   * wrapped in the Pack-3 fb presenter bound to this renderer's
   * canvas; installing disposes the lazy fallback presenter.
   *
   * @param {any} layoutOrPresenter
   * @returns {boolean}
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isRop3DisplayLayout(layoutOrPresenter)
      ? createRop3FbPresenter(this.canvas, layoutOrPresenter)
      : layoutOrPresenter;
    if (!presenter) return false;
    if (this._fallbackPresenter) {
      const fallback = this._fallbackPresenter;
      this._fallbackPresenter = null;
      if (typeof fallback.dispose === 'function') fallback.dispose();
    }
    return super.installPresentation(presenter);
  }

  /**
   * Present the live framebuffer: through the installed presenter's
   * `presentFb` / `present`, else through the lazily created reusable
   * fallback presenter. Returns `false` once disposed.
   *
   * @returns {any}
   */
  present() {
    if (this._rop3Disposed) return false;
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

  /**
   * Idempotent teardown: dispose the presenter and the fallback
   * presenter, drop the image cache (via the Classic core).
   *
   * @returns {any}
   */
  dispose() {
    if (this._rop3Disposed) return;
    this._rop3Disposed = true;
    const fallback = this._fallbackPresenter;
    this._fallbackPresenter = null;
    super.dispose();
    if (fallback && typeof fallback.dispose === 'function') fallback.dispose();
  }
}
