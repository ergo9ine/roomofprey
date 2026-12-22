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
 */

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
 * True for a display layout (`sampleDpr` / `stage`, as attached by the
 * Pack-4 display lane) that carries no presenter of its own yet.
 */
function isDisplayLayout(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.presentFb === 'function') return false;
  return typeof value.sampleDpr === 'function' || value.stage !== undefined;
}

const RENDERERS_BY_CANVAS = new WeakMap();

/** Look up the live `Rop4Renderer` bound to `canvas`, or `null`. */
export function getRop4RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/** Pack-4 renderer host API over the RGB565 software framebuffer. */
export class Rop4Renderer {
  constructor(canvas = null, { width = ROP4_FB_WIDTH, height = ROP4_FB_HEIGHT, doc = null, font = null } = {}) {
    this.canvas = canvas;
    if (canvas && typeof canvas === 'object') RENDERERS_BY_CANVAS.set(canvas, this);
    this._disposed = false;
    this._presentScheduled = false;
    this._presentBatchDepth = 0;
    this._presentDirty = false;
    this.fb = new Rop4Fb565(width, height, {
      onMutate: canvas ? () => this.schedulePresent() : null,
    });
    this.ctx = createRop4Fb565ContextShim(this.fb);
    this.presentation = null;
    this._fallbackPresenter = null;
    this._snapshots = new Map();
    this.doc = doc;
    this.font = font ?? null;
    this.lastDrawList = null;
  }

  /** Context shim bound to a framebuffer (defaults to the live one). */
  createContextShim(fb = this.fb) {
    return createRop4Fb565ContextShim(fb);
  }

  /**
   * Install a physical presenter once. A bare display layout is wrapped
   * in the Pack-4 fb presenter bound to this renderer's canvas; any
   * lazily created fallback presenter is disposed. Returns `true` when
   * a presentation was installed, else `false`.
   */
  installPresentation(layoutOrPresenter) {
    if (this.presentation || !layoutOrPresenter) return false;
    const presenter = isDisplayLayout(layoutOrPresenter)
      ? createRop4FbPresenter(this.canvas, layoutOrPresenter)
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
   * `presentFb` / `present`, else through the reusable fallback
   * presenter. Returns `false` once disposed or without a canvas.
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
      this._fallbackPresenter = createRop4FbPresenter(this.canvas, null);
    }
    return this._fallbackPresenter ? this._fallbackPresenter.presentFb(this.fb) : false;
  }

  /** Idempotent teardown: dispose presenters, drop named snapshots. */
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
    this._snapshots.clear();
  }

  /** Capture the live framebuffer words under `key` (192 KB at 400x240). */
  captureSnapshot(key) {
    const snap = this.fb.snapshotWords();
    this._snapshots.set(key, snap);
    return snap;
  }

  /** Restore the snapshot stored under `key`; `false` when missing. */
  restoreSnapshot(key) {
    const snap = this._snapshots.get(key);
    if (!snap) return false;
    this.fb.restoreWords(snap);
    return true;
  }

  /** True when a snapshot is stored under `key`. */
  hasSnapshot(key) {
    return this._snapshots.has(key);
  }

  /** Drop the snapshot stored under `key`. */
  clearSnapshot(key) {
    return this._snapshots.delete(key);
  }

  /** Drop every named snapshot. */
  clearAllSnapshots() {
    this._snapshots.clear();
  }

  /** Install the font used by gfx/draw-list text ops (null clears it). */
  setFont(font) {
    this.font = font ?? null;
  }

  /** Paint Pack-4 gfx ops into the live framebuffer. */
  paintGfxOps(ops, opts = {}) {
    return paintRop4GfxOps565(this.fb, ops, { font: this.font, ...opts });
  }

  /**
   * Replay a draw list on `env.fb` (the live framebuffer by default)
   * with `font` (the installed font by default). Live-framebuffer runs
   * are remembered as `this.lastDrawList`.
   */
  executeDrawList(drawList, env = {}) {
    const e = env ?? {};
    const target = e.fb ?? this.fb;
    const receipt = executeRop4DrawList(target, drawList, { font: this.font, ...e });
    if (target === this.fb) this.lastDrawList = drawList;
    return receipt;
  }

  /** Execute a draw list, then present unless `env.present === false`. */
  renderDrawList(drawList, env = {}) {
    const e = env ?? {};
    const receipt = this.executeDrawList(drawList, e);
    if (e.present !== false) this.present();
    return receipt;
  }
}
