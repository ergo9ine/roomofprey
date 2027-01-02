// @ts-check
/**
 * Pure-Node Pack-4 renderer (`Rop4Renderer`): a 400x240 RGB565 software
 * framebuffer (`Rop4Fb565`) with a reusable fallback presenter,
 * microtask batch coalescing, named RGB565 snapshots, gfx-op painting
 * and draw-list execution. No DOM and no canvas implementation is used:
 * with `canvas === null` every paint lands in `this.fb`, so Pack-4
 * painters run headlessly under plain Node.
 *
 * Presentation mirrors the proven Pack-3 design: framebuffer mutations
 * schedule one coalesced microtask `present()`, `beginPresentBatch` /
 * `endPresentBatch` hold presents across async frame steps, and the
 * fallback presenter is created lazily once and reused (never allocated
 * per frame).
 *
 * Implementation lives in the Classic platform core
 * (`../../../platform/classic/classic-surface-renderer.js`); this
 * subclass only injects the Pack-4 factories (framebuffer, context
 * shim, presenter, canvas registry), disables the asset store, and
 * enables microtask present coalescing with named snapshots, so the
 * Pack-4 behaviour stays identical.
 */

import { ClassicSurfaceRenderer } from '../../../../platform/classic/classic-surface-renderer.js';
import { paintRop4GfxOps565 } from './rop4-draw.js';
import { executeRop4DrawList } from './rop4-draw-list.js';
import {
  ROP4_FB_WIDTH,
  ROP4_FB_HEIGHT,
  Rop4Fb565,
  createRop4FbPresenter,
  createRop4Fb565ContextShim,
} from './rop4-fb565.js';

/**
 * Live `Rop4Renderer` per canvas object.
 *
 * @type {WeakMap<any, any>}
 */
const RENDERERS_BY_CANVAS = new WeakMap();

/**
 * Look up the live `Rop4Renderer` bound to `canvas`, or `null`.
 *
 * @param {any} canvas
 * @returns {any}
 */
export function getRop4RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/**
 * True for a display layout (`sampleDpr` / `stage`, as attached by the
 * Pack-4 display lane) that carries no presenter of its own yet. This
 * is the original Pack-4 test (only a `presentFb` function marks a
 * presenter): an `attachRop4Display`-shaped layout carries `present`
 * but must still be wrapped in the Pack-4 fb presenter.
 *
 * @param {any} value
 * @returns {boolean}
 */
function isRop4DisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.presentFb === 'function') return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

/**
 * Pack-4 renderer host API over the RGB565 software framebuffer, on
 * the Classic surface-renderer core with Pack-4 factories injected.
 * `clearCache`, `beginPresentBatch`, `endPresentBatch`, and
 * `schedulePresent` (including the exact microtask coalescing
 * semantics) and the named-snapshot methods are inherited from
 * `ClassicSurfaceRenderer` here with `coalescePresents: true` and
 * `useNamedSnapshots: true`; `present`, `installPresentation`, and
 * `dispose` are overridden only to preserve the Pack-4 fallback
 * presenter (`_fallbackPresenter`, created lazily by `present()` and
 * disposed by `installPresentation`/`dispose`) and the Pack-4
 * display-layout wrapping rule above.
 */
export class Rop4Renderer extends ClassicSurfaceRenderer {
  /**
   * @param {any} [canvas]
   * @param {{ width?: number, height?: number, doc?: any, font?: any }} [options]
   */
  constructor(canvas = null, {
    width = ROP4_FB_WIDTH,
    height = ROP4_FB_HEIGHT,
    doc = null,
    font = null,
  } = {}) {
    super(canvas, {
      width,
      height,
      useAssetStore: false,
      coalescePresents: true,
      useNamedSnapshots: true,
      createFb: Rop4Fb565,
      createContextShim: createRop4Fb565ContextShim,
      createPresenter: createRop4FbPresenter,
      registry: RENDERERS_BY_CANVAS,
      doc,
    });
    if (font !== null && font !== undefined) this.setFont(font);
  }

  /** @type {any} */
  _fallbackPresenter = null;

  /** @type {boolean} */
  _rop4Disposed = false;

  /** @type {boolean} */
  _disposed = false;

  /**
   * Install a physical presenter once. A bare Pack-4 display layout is
   * wrapped in the Pack-4 fb presenter bound to this renderer's
   * canvas; installing disposes the lazy fallback presenter.
   *
   * @param {any} layoutOrPresenter
   * @returns {boolean}
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isRop4DisplayLayout(layoutOrPresenter)
      ? createRop4FbPresenter(this.canvas, layoutOrPresenter)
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
    if (this._rop4Disposed) return false;
    const presentation = this.presentation;
    if (presentation && typeof presentation.presentFb === 'function') {
      return presentation.presentFb(this.fb);
    }
    if (presentation && typeof presentation.present === 'function') {
      return presentation.present() ?? false;
    }
    if (!this.canvas) return false;
    if (!this._fallbackPresenter) {
      this._fallbackPresenter = createRop4FbPresenter(this.canvas, null);
    }
    return this._fallbackPresenter ? this._fallbackPresenter.presentFb(this.fb) : false;
  }

  /**
   * Idempotent teardown: dispose the presenter and the fallback
   * presenter, drop named snapshots (via the Classic core).
   *
   * @returns {any}
   */
  dispose() {
    if (this._rop4Disposed) return;
    this._rop4Disposed = true;
    this._disposed = true;
    const fallback = this._fallbackPresenter;
    this._fallbackPresenter = null;
    super.dispose();
    if (fallback && typeof fallback.dispose === 'function') fallback.dispose();
  }

  /**
   * Paint Pack-4 gfx ops into the live framebuffer.
   *
   * @param {any} ops
   * @param {any} [opts]
   * @returns {any}
   */
  paintGfxOps(ops, opts = {}) {
    return paintRop4GfxOps565(this.fb, ops, { font: this.font, ...opts });
  }

  /**
   * Replay a draw list on `env.fb` (the live framebuffer by default)
   * with `font` (the installed font by default). Live-framebuffer runs
   * are remembered as `this.lastDrawList`.
   *
   * @param {any} drawList
   * @param {any} [env]
   * @returns {any}
   */
  executeDrawList(drawList, env = {}) {
    const e = env ?? {};
    const target = e.fb ?? this.fb;
    const receipt = executeRop4DrawList(target, drawList, { font: this.font, ...e });
    if (target === this.fb) this.lastDrawList = drawList;
    return receipt;
  }

  /**
   * Execute a draw list, then present unless `env.present === false`.
   *
   * @param {any} drawList
   * @param {any} [env]
   * @returns {any}
   */
  renderDrawList(drawList, env = {}) {
    const e = env ?? {};
    const receipt = this.executeDrawList(drawList, e);
    if (e.present !== false) this.present();
    return receipt;
  }
}
