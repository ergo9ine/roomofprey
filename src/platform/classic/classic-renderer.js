// @ts-check
/**
 * Pure-Node Classic renderer (`ClassicRenderer`): the `Renderer` public API
 * (see `src/render/renderer.js`) backed by the RGB565 framebuffer, the
 * decoded-image asset store, the draw-list planners/executor, and the
 * optional fb presenter. No DOM and no canvas implementation is used:
 * with `canvas === null` every paint lands in `this.fb` (240x400), so the
 * full title/map/scene composition runs headlessly under plain Node.
 *
 * Asset resolution mirrors `Renderer` exactly (parallel loads before any
 * paint, generation-token staleness, HUD validation before commit), while
 * painting is declarative: each surface is planned into a frozen
 * `rop1-draw-list/1` list (`plan*DrawList`), recorded in `lastDrawList`,
 * and replayed onto the framebuffer with `executeDrawList`. The legacy
 * imperative `choice`/`acquire` callbacks (which draw directly on a
 * renderer/target instead of returning ops) run between their native
 * Z-order slots; any ops they do return are executed as well.
 */

import { applyAnchor } from '../primitives/anchors.js';
import { validateInvertCount } from '../../render/background.js';
import { ROP1_HUD_DESCRIPTOR, validateHudAssets } from '../../render/native-hud.js';
import { viewportGeometry } from '../../render/viewport.js';
import { AssetStore565 } from '../render565/asset-store.js';
import { executeDrawList } from '../render565/draw-list.js';
import {
  ClassicFb565,
  createClassicFb565ContextShim,
  createClassicFbPresenter,
  decodeClassicPngToImage565,
  deriveClassicInvertedImage565,
} from './fb565-factory.js';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  planMapDrawList,
  planMinimapDrawList,
  planPopupDrawList,
  planSceneDrawList,
  planStatusDrawList,
  planTitleBannerDrawList,
  planTitleDrawList,
  validateMinimapCancelArt,
} from './scene-plan.js';

/* ------------------------------------------------------------- scalar helpers */

/** Clamp a float alpha to 0..1 (non-finite reads as 0), as in scene-plan. */
/**
 * @param {any} value
 * @returns {any}
 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer float alpha (0..1) -> framebuffer byte alpha (0..255). */
/**
 * @param {any} alpha
 * @returns {any}
 */
function alphaByte(alpha) {
  return Math.round(clamp01(alpha) * 255);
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

/** Resolve the asset store: explicit instance, injected factory, or default. */
/**
 * @param {any} opts
 * @param {any} storeOptions
 * @returns {any}
 */
function resolveAssetStore(opts, storeOptions) {
  if (opts.assetStore) return opts.assetStore;
  if (typeof opts.createAssetStore === 'function') return callFactory(opts.createAssetStore, storeOptions);
  return new AssetStore565(storeOptions);
}

/* ------------------------------------------------------------ draw helpers */

/** Anchored blit with float-alpha conversion (mirrors `Renderer.drawAnchored`). */
/**
 * @param {any} fb
 * @param {any} source
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @returns {any}
 */
function paintAnchored(fb, source, x, y, anchor, /** @type {any} */ { alpha = 1, nativeAlpha = false } = {}) {
  const [left, top] = applyAnchor(x, y, source.width, source.height, anchor);
  fb.blitImage(source, Math.round(left), Math.round(top), {
    alpha: alphaByte(alpha),
    nativeAlpha: nativeAlpha === true,
  });
}

/**
 * Sprite-part blits (mirrors `Renderer.drawSpriteParts`): part `image`
 * indexes resolve 0-based, offsets apply directly, and with `nativeGbm`
 * an out-of-range index is skipped instead of throwing.
 * @param {any} fb
 * @param {any} images
 * @param {any} parts
 * @param {any} originX
 * @param {any} originY
 * @returns {any}
 */
function paintSpriteParts(fb, images, parts, originX, originY, /** @type {any} */ { alpha = 1, nativeAlpha = false, nativeGbm = false } = {}) {
  const byteAlpha = alphaByte(alpha);
  for (const part of parts) {
    if (nativeGbm === true && part.image >= images.length) continue;
    const source = images[part.image];
    if (!source) throw new Error(`renderer: sprite part images[${part.image}] missing`);
    fb.blitImage(source, Math.round(originX + part.x), Math.round(originY + part.y), {
      alpha: byteAlpha,
      nativeAlpha: nativeAlpha === true,
    });
  }
}

/**
 * One bitmap-font run (mirrors `Renderer.drawRunText`): centered/right
 * pens use the native anchored width `1 + Σadvances` for a nonempty
 * string, 0 for the empty string. The framebuffer path is preferred;
 * fonts without `glyphForChar` fall back to `font.drawLine(ctx, ...)`.
 * `target` carries the active `{ fb, ctx, font }` triple.
 * @param {any} target
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} align
 * @returns {any}
 */
function paintRunText(target, text, x, y, color, align = 'left') {
  const { fb, ctx, font } = target ?? {};
  if (!font) throw new Error('renderer: recovered font required for text');
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('renderer: drawRunText x/y must be finite');
  let left = x;
  if (align === 'center' || align === 'right') {
    const width = font.measureLine(text).width;
    const nativeWidth = width === 0 ? 0 : width + 1;
    left = align === 'center' ? x - (nativeWidth >> 1) : x - nativeWidth;
  }
  if (typeof font.glyphForChar === 'function' && typeof fb.drawTextLine === 'function') {
    fb.drawTextLine(font, text, Math.trunc(left), Math.trunc(y), { color: color || '#fff', align: 'left' });
    return;
  }
  font.drawLine(ctx, text, left, y, { color: color || '#fff' });
}

/* -------------------------------------------------------- resolution helpers */

/** Build a loadImage options bag from only the explicitly supplied fields. */
/**
 * @returns {any}
 */
function imageLoadOptions(/** @type {any} */ { discardGamma, policy } = {}) {
  const options = {};
  if (discardGamma !== undefined) options.discardGamma = discardGamma;
  if (policy !== undefined && policy !== null) options.policy = policy;
  return Object.keys(options).length > 0 ? options : undefined;
}

/** Load one optional manifest item, or null when the record is absent. */
/**
 * @param {any} renderer
 * @param {any} item
 * @param {any} options
 * @returns {any}
 */
function loadImageItem(renderer, item, options) {
  return item ? renderer.loadImage(item.url, item.format, options) : null;
}

/** Load every item of one optional manifest group in parallel. */
/**
 * @param {any} renderer
 * @param {any} items
 * @param {any} options
 * @returns {any}
 */
function loadImageGroup(renderer, items, options) {
  if (!items) return null;
  return Promise.all(items.map((/** @type {any} */ item) => renderer.loadImage(item.url, item.format, options)));
}

/** Placed-sprite image options: an explicit nativePngGamma plus map policy. */
/**
 * @param {any} showMap
 * @returns {any}
 */
function mapSpriteImageOptions(showMap) {
  if (!showMap) return undefined;
  const gamma = typeof showMap.nativePngGamma === 'boolean' ? showMap.nativePngGamma : undefined;
  return imageLoadOptions({ discardGamma: gamma, policy: showMap.patchPolicy });
}

/** The composed-scene map, unless this build skips the map layer. */
/**
 * @param {any} state
 * @returns {any}
 */
function sceneMapFor(state) {
  if (!state.map || state.skipMap) return null;
  return state.map;
}

/** Show geometry for the composed-scene path, including the native shake. */
/**
 * @param {any} showMap
 * @returns {any}
 */
function sceneMapGeometry(showMap) {
  if (!showMap) return null;
  const geometry = viewportGeometry(showMap.mapW, showMap.mapH, showMap.camera?.x, showMap.camera?.y);
  if (showMap.nativeShake) {
    geometry.originX += Number.isInteger(showMap.nativeShake.dx) ? showMap.nativeShake.dx : 0;
    geometry.originY += Number.isInteger(showMap.nativeShake.dy) ? showMap.nativeShake.dy : 0;
  }
  return geometry;
}

/** Map-title badge: a URL decodes, an already-decoded image passes through. */
/**
 * @param {any} renderer
 * @param {any} titleBadge
 * @returns {any}
 */
function titleBadgeAsset(renderer, titleBadge) {
  if (!titleBadge) return null;
  if (titleBadge.url) return renderer.loadImage(titleBadge.url, titleBadge.format, undefined);
  return typeof titleBadge.width === 'number' ? titleBadge : null;
}

/** Sprite image grids for one map, resolving every part image in parallel. */
/**
 * @param {any} renderer
 * @param {any} showMap
 * @param {any} options
 * @returns {any}
 */
function loadMapSpriteImages(renderer, showMap, options) {
  if (!showMap) return [];
  return Promise.all(showMap.sprites.map((/** @type {any} */ sprite) => Promise.all(
    sprite.images.map((/** @type {any} */ item) => renderer.loadImage(item.url, item.format, options)),
  )));
}

/** `planMapDrawList` options for one `renderMap` state (1:1 paintMap fields). */
/**
 * @param {any} state
 * @param {any} cursor
 * @param {any} policy
 * @returns {any}
 */
function mapPlanOptions(state, cursor, policy) {
  return {
    cursor,
    covered: state.covered === true,
    flipH: state.bgTransform?.flipH === true,
    flipV: state.bgTransform?.flipV === true,
    flashlight: state.flashlight ?? null,
    mapEffect: state.mapEffect ?? null,
    focusSpot: state.focusSpot ?? null,
    nativeCursorBoundary: state.nativeCursorBoundary === true,
    nativeCursorPaint: state.nativeCursorPaint,
    nativeShake: state.nativeShake ?? null,
    nativeShakeActive: state.nativeShakeActive === true,
    nativeFocusLcdClip: state.nativeFocusLcdClip === true,
    approvedB410: state.approvedB410 === true,
    patchPolicy: state.patchPolicy ?? policy ?? null,
  };
}

/* ---------------------------------------------------------- composed helpers */

/** Frozen draw-list envelope with the shared schema/owner shape. */
/**
 * @param {any} tag
 * @param {any} ops
 * @returns {any}
 */
function freezeDrawList(tag, ops) {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner: 'rop1',
    tag,
    ops: Object.freeze([...ops]),
  });
}

/** Ops a legacy callback returned instead of painting imperatively. */
/**
 * @param {any} value
 * @returns {any}
 */
function callbackReturnedOps(value) {
  if (Array.isArray(value)) return [...value];
  if (value && Array.isArray(value.ops)) return [...value.ops];
  return [];
}

/**
 * Ops painted through `executeDrawListOn` while a legacy callback runs,
 * keyed by renderer. A callback that paints via `executeUiDrawList`
 * (which returns `'painted'`) has already executed its list once, so
 * `executeCallback` adopts those ops for the recorded draw list instead
 * of replaying a returned envelope/array a second time.
 */
const callbackPaintedOps = new WeakMap();

/** Record one `executeDrawListOn` paint against the running callback. */
/**
 * @param {any} renderer
 * @param {any} drawList
 * @returns {any}
 */
function trackCallbackPaint(renderer, drawList) {
  const tracker = callbackPaintedOps.get(renderer);
  if (!tracker) return;
  tracker.ops.push(...callbackReturnedOps(drawList));
  tracker.lists.add(drawList);
}

/** Returned ops not already painted through `executeDrawListOn`. */
/**
 * @param {any} value
 * @param {any} returned
 * @param {any} tracker
 * @returns {any}
 */
function freshCallbackOps(value, returned, tracker) {
  if (!value || typeof value !== 'object' || tracker.lists.has(value)) return [];
  if (tracker.ops.length === 0) return returned;
  const remaining = new Map();
  for (const op of tracker.ops) remaining.set(op, (remaining.get(op) ?? 0) + 1);
  const fresh = [];
  for (const op of returned) {
    const count = remaining.get(op) ?? 0;
    if (count > 0) remaining.set(op, count - 1);
    else fresh.push(op);
  }
  return fresh;
}

/** Run one legacy callback against the renderer and replay any returned ops. */
/**
 * @param {any} renderer
 * @param {any} fn
 * @param {any} execOpts
 * @returns {any}
 */
function executeCallback(renderer, fn, execOpts) {
  const prior = callbackPaintedOps.get(renderer) ?? null;
  const tracker = { ops: [], lists: new Set() };
  callbackPaintedOps.set(renderer, tracker);
  let value;
  try {
    value = fn(renderer);
  } finally {
    if (prior) callbackPaintedOps.set(renderer, prior);
    else callbackPaintedOps.delete(renderer);
  }
  const fresh = freshCallbackOps(value, callbackReturnedOps(value), tracker);
  if (fresh.length > 0) executeDrawList(renderer.fb, fresh, execOpts);
  return [...tracker.ops, ...fresh];
}

/**
 * Paints the scene prefix (everything before the map title), runs the
 * imperative choice/acquire callbacks at their native Z-order slot, then
 * paints the title banner. Returns every executed op for the envelope.
 * @param {any} renderer
 * @param {any} view
 * @param {any} scenePolicy
 * @param {any} choice
 * @param {any} acquire
 * @returns {any}
 */
function paintComposedWithCallbacks(renderer, view, scenePolicy, choice, acquire) {
  const execOpts = { font: renderer.font, policy: scenePolicy };
  const prefixView = { ...view, state: { ...view.state, title: null } };
  const prefixList = planSceneDrawList(prefixView, execOpts);
  executeDrawList(renderer.fb, prefixList, execOpts);
  const ops = [...prefixList.ops];
  if (typeof choice === 'function') ops.push(...executeCallback(renderer, choice, execOpts));
  if (typeof acquire === 'function') ops.push(...executeCallback(renderer, acquire, execOpts));
  if (view.state?.title) {
    const titleList = planTitleBannerDrawList(view.state.title, view.floorBadgeImage, scenePolicy, renderer.font);
    executeDrawList(renderer.fb, titleList, execOpts);
    ops.push(...titleList.ops);
  }
  return ops;
}

/**
 * Paint target handed to the choice closure inside a staged commit: the
 * private stage framebuffer/context, the live recovered font, and
 * anchored draws bound to the stage (never the visible framebuffer).
 * @param {any} renderer
 * @param {any} stageFb
 * @param {any} stageCtx
 * @returns {any}
 */
function compositionTarget(renderer, stageFb, stageCtx) {
  return {
    ctx: stageCtx,
    fb: stageFb,
    font: renderer.font,
    createContextShim: (fb = stageFb) => renderer.createContextShim(fb),
    clear: () => stageFb.clear(0),
    drawAnchored: (/** @type {any} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ anchor, alpha = 1, nativeAlpha = false) =>
      paintAnchored(stageFb, source, x, y, anchor, { alpha, nativeAlpha }),
    drawSpriteParts: (/** @type {any} */ images, /** @type {any} */ parts, /** @type {any} */ originX, /** @type {any} */ originY, alpha = 1, /** @type {any[]} */ ...flags) =>
      paintSpriteParts(stageFb, images, parts, originX, originY, {
        alpha, nativeAlpha: flags[0] === true, nativeGbm: flags[1] === true,
      }),
    drawRunText: (/** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color, align = 'left') =>
      paintRunText({ fb: stageFb, ctx: stageCtx, font: renderer.font }, text, x, y, color, align),
    executeUiDrawList: (/** @type {any} */ drawList, /** @type {any} */ opts) => { renderer.executeDrawListOn(stageFb, drawList, opts); return 'painted'; },
  };
}

/* ------------------------------------------------------------------ renderer */

export class ClassicRenderer {
  /**
   * @param {any} canvas
   */
  constructor(canvas = null, /** @type {any} */ {
    nativeRgb565Presentation = true,
    assetLoadTimeoutMs = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
    createFb = null,
    createContextShim = null,
    createPresenter = null,
    decodePng = null,
    deriveInverted = null,
    assetStore = null,
    createAssetStore = null,
  } = {}) {
    this._createFb = resolveFactory(createFb, (/** @type {any} */ w, /** @type {any} */ h) => new ClassicFb565(w, h));
    this._createContextShim = resolveFactory(createContextShim, createClassicFb565ContextShim);
    this._createPresenter = resolveFactory(createPresenter, createClassicFbPresenter);
    this._decodePng = resolveFactory(decodePng, decodeClassicPngToImage565);
    this._deriveInverted = resolveFactory(deriveInverted, deriveClassicInvertedImage565);
    this.canvas = canvas;
    this.fb = callFactory(this._createFb, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    this.ctx = this.createContextShim(this.fb);
    this.paintPolicy = policy ?? null;
    this.assetStore = resolveAssetStore({ assetStore, createAssetStore }, {
      fetchBytes,
      decodePng: this._decodePng,
      deriveInverted: this._deriveInverted,
      timeoutMs: assetLoadTimeoutMs,
      resolvePolicy: () => this.paintPolicy ?? policy ?? null,
    });
    this.cache = this.assetStore.cache;
    this.bgDerived = this.assetStore.bgDerived;
    this.presentation = (canvas && nativeRgb565Presentation !== false)
      ? callFactory(this._createPresenter, canvas, { policy, doc })
      : null;
    this.nativeRgb565Presentation = nativeRgb565Presentation !== false;
    this.font = null;
    this.host = null;
    this.lastBgm = null;
    this.generation = 0;
    this.lastDrawList = null;
  }

  /** Drop cached decoded images and derived backgrounds (no bitmaps to close). */
  /**
   * @returns {any}
   */
  clearImageCache() {
    this.assetStore.clear();
  }

  /** Present the current framebuffer through the installed fb presenter. */
  /**
   * @returns {any}
   */
  present() {
    if (!this.presentation || typeof this.presentation.presentFb !== 'function') return false;
    return this.presentation.presentFb(this.fb);
  }

  /** Install a physical presenter once (mirrors `Renderer.installPresentation`). */
  /**
   * @param {any} presentation
   * @returns {any}
   */
  installPresentation(presentation) {
    if (this.presentation || !presentation) return false;
    this.presentation = presentation;
    return true;
  }

  /**
   * @param {any} host
   * @returns {any}
   */
  setEffectsHost(host) {
    this.host = host;
  }

  /** Install the recovered bitmap font required before any text paint. */
  /**
   * @param {any} font
   * @returns {any}
   */
  setFont(font) {
    this.font = font || null;
  }

  /**
   * Context shim bound to a framebuffer (defaults to the live one), so
   * callers outside this pack never need to import the fb565 module.
   * @param {any} fb
   * @returns {any}
   */
  createContextShim(fb = this.fb) {
    return callFactory(this._createContextShim, fb);
  }

  /** Draw one run with the recovered font (align left/center/right). */
  /**
   * @param {any} text
   * @param {any} x
   * @param {any} y
   * @param {any} color
   * @param {any} align
   * @returns {any}
   */
  drawRunText(text, x, y, color, align = 'left') {
    paintRunText({ fb: this.fb, ctx: this.ctx, font: this.font }, text, x, y, color, align);
  }

  /** Execute one draw list on an explicit framebuffer; returns the list. */
  /**
   * @param {any} fb
   * @param {any} drawList
   * @returns {any}
   */
  executeDrawListOn(fb, drawList, /** @type {any} */ { policy = null } = {}) {
    executeDrawList(fb, drawList, { font: this.font, policy: policy ?? this.paintPolicy });
    trackCallbackPaint(this, drawList);
    return drawList;
  }

  /** Execute one UI draw list on the live framebuffer and record it. */
  /**
   * @param {any} drawList
   * @returns {any}
   */
  executeUiDrawList(drawList, /** @type {any} */ { policy = null } = {}) {
    this.executeDrawListOn(this.fb, drawList, { policy });
    this.lastDrawList = drawList;
    return 'painted';
  }

  /** Load and cache one decoded Image565 through the asset store. */
  /**
   * @param {any} url
   * @param {any} format
   * @param {any} [opts]
   * @returns {any}
   */
  loadImage(url, format, opts) {
    return this.assetStore.loadImage(url, format, opts);
  }

  /**
   * Normalized inversion op count from a scene/map background state.
   * Accepts the cumulative `invertCount`; falls back to the legacy
   * boolean `mapInverted` (true == 1 op) for old states. Never negative.
   * @param {any} state
   * @returns {any}
   */
  invertCountOf(state) {
    if (state === null || typeof state !== 'object') return 0;
    const raw = state.invertCount;
    if (raw !== undefined && raw !== null) return validateInvertCount(raw);
    return state.mapInverted === true ? 1 : 0;
  }

  /** Derived (inverted) background, cached per source URL + op count. */
  /**
   * @param {any} source
   * @param {any} url
   * @param {any} count
   * @returns {any}
   */
  derivedBackground(source, url, count) {
    return this.assetStore.getDerivedBackground(source, url, count);
  }

  /**
   * Resolve one original cursor descriptor to paint-ready images.
   * Returns null for absent/hidden/empty cursors (draw nothing).
   * @param {any} cursor
   * @returns {Promise<any>}
   */
  async loadCursor(cursor, /** @type {any} */ { nativeRgb565 = false } = {}) {
    if (!cursor || typeof cursor !== 'object') return null;
    if (cursor.kind === 'sprite') {
      if (!Array.isArray(cursor.images) || !Array.isArray(cursor.parts) || cursor.parts.length === 0) return null;
      if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return null;
      const images = await Promise.all(cursor.images.map((/** @type {any} */ item) => this.loadImage(item.url, item.format, { nativeRgb565 })));
      return { kind: 'sprite', images, parts: cursor.parts, x: cursor.x, y: cursor.y };
    }
    if (cursor.kind === 'icon') {
      if (!cursor.image || typeof cursor.image.url !== 'string') return null;
      if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return null;
      const image = await this.loadImage(cursor.image.url, cursor.image.format, { nativeRgb565 });
      return { kind: 'icon', image, x: cursor.x, y: cursor.y, anchor: cursor.anchor ?? 8 };
    }
    return null;
  }

  /** Draw one image at its native anchor with a float alpha (0..1). */
  /**
   * @param {any} source
   * @param {any} x
   * @param {any} y
   * @param {any} anchor
   * @param {any} alpha
   * @param {any} nativeAlpha
   * @returns {any}
   */
  drawAnchored(source, x, y, anchor, alpha = 1, nativeAlpha = false) {
    paintAnchored(this.fb, source, x, y, anchor, { alpha, nativeAlpha });
  }

  /** Draw sprite parts with a float alpha (0..1); see `paintSpriteParts`. */
  /**
   * @param {any} images
   * @param {any} parts
   * @param {any} originX
   * @param {any} originY
   * @param {any} alpha
   * @param {...any} flags
   * @returns {any}
   */
  drawSpriteParts(images, parts, originX, originY, alpha = 1, ...flags) {
    const nativeAlpha = flags[0] === true;
    const nativeGbm = flags[1] === true;
    paintSpriteParts(this.fb, images, parts, originX, originY, { alpha, nativeAlpha, nativeGbm });
  }

  /**
   * @param {any} op
   * @returns {any}
   */
  drawText(op) {
    this.drawRunText(op.text, op.x, op.y, op.color || '#fff', 'center');
  }

  /**
   * @returns {any}
   */
  clear() {
    this.fb.clear(0);
  }

  /**
   * @param {any} state
   * @returns {Promise<any>}
   */
  async render(state) {
    if (!state || typeof state.screen !== 'string') throw new TypeError('renderer: state.screen required');
    const generation = ++this.generation;
    if (state.bgm !== undefined && state.bgm !== this.lastBgm) {
      this.lastBgm = state.bgm;
      if (this.host && state.bgm !== null) this.host.playBg(state.bgm);
    }
    if (state.screen === 'title') return this.renderTitle(state, generation);
    if (state.screen === 'map') return this.renderMap(state, generation);
    if (state.screen === 'scene') return this.renderScene(state, generation);
    if (state.screen === 'status') return this.renderStatus(state);
    throw new Error(`renderer: unknown screen ${state.screen}`);
  }

  /** A render that lost its generation aborts before touching the framebuffer. */
  /**
   * @param {any} generation
   * @returns {any}
   */
  current(generation) {
    return generation === this.generation;
  }

  /** Invalidate any pending overlay/scene work without painting. */
  /**
   * @returns {any}
   */
  invalidate() {
    this.generation += 1;
    return this.generation;
  }

  /**
   * @param {any} state
   * @param {any} generation
   * @returns {Promise<any>}
   */
  async renderTitle(state, generation) {
    const loadTitleImage = (/** @type {any} */ item) => this.loadImage(item.url, item.format, { discardGamma: true });
    const [background, group, corner, spriteImages] = await Promise.all([
      loadTitleImage(state.background),
      Promise.all((state.group ?? []).map(loadTitleImage)),
      loadTitleImage(state.corner),
      Promise.all((state.ops ?? []).map((/** @type {any} */ op) => (op.op === 'sprite'
        ? Promise.all(op.images.map(loadTitleImage))
        : null))),
    ]);
    if (!this.current(generation)) return 'stale';
    const list = planTitleDrawList(state, { background, group, corner, spriteImages }, this.font);
    this.lastDrawList = list;
    executeDrawList(this.fb, list, { font: this.font, policy: this.paintPolicy });
    return 'painted';
  }

  /**
   * @param {any} state
   * @param {any} generation
   * @returns {Promise<any>}
   */
  async renderMap(state, generation) {
    const geometry = viewportGeometry(state.mapW, state.mapH, state.camera?.x, state.camera?.y);
    const imageOptions = imageLoadOptions({
      discardGamma: state.nativePngGamma === true ? true : undefined,
      policy: state.patchPolicy,
    });
    const [background, spriteImages, cursor] = await Promise.all([
      this.loadImage(state.background.url, state.background.format, imageOptions),
      Promise.all(state.sprites.map((/** @type {any} */ sprite) => Promise.all(
        sprite.images.map((/** @type {any} */ item) => this.loadImage(item.url, item.format, imageOptions)),
      ))),
      this.loadCursor(state.cursor, {
        nativeRgb565: state.nativeCursorBoundary === true && !this.presentation,
      }),
    ]);
    if (!this.current(generation)) return null;
    this.clear();
    const bgForPaint = this.derivedBackground(background, state.background.url, this.invertCountOf(state));
    const list = planMapDrawList(
      geometry, bgForPaint, spriteImages, state.sprites, state.markers,
      mapPlanOptions(state, cursor, this.paintPolicy),
    );
    this.lastDrawList = list;
    executeDrawList(this.fb, list, { font: this.font, policy: this.paintPolicy });
    return geometry;
  }

  /** Circular spotlight/flashlight mask over the framebuffer (no awaits). */
  /**
   * @param {any} x
   * @param {any} y
   * @param {any} radius
   * @param {any} clip
   * @param {any} closedDisc
   * @returns {any}
   */
  paintMask(x, y, radius, clip, closedDisc = false) {
    this.fb.maskShape(x, y, radius, clip, { closedDisc, policy: this.paintPolicy ?? null });
  }

  /**
   * Resolve every scene asset without touching the visible framebuffer.
   * Pure preparation: image/cursor/HUD loads + geometry only.
   * @param {any} state
   * @returns {Promise<any>}
   */
  async resolveSceneAssets(state) {
    const showMap = sceneMapFor(state);
    const geometry = sceneMapGeometry(showMap);
    const hud = state.hud ?? null;
    const hudGeo = hud?.descriptor ?? ROP1_HUD_DESCRIPTOR;
    const titleBadge = state.title?.badgeImage ?? state.title?.badge ?? null;
    const sceneOptions = imageLoadOptions({ policy: state.patchPolicy });
    const mapOptions = imageLoadOptions({ policy: showMap?.patchPolicy });
    const spriteOptions = mapSpriteImageOptions(showMap);
    const [
      background,
      mapImages,
      fxImages,
      fxImage,
      closeupImage,
      faceImages,
      iconImages,
      mapCursor,
      hudUi,
      hudTouch,
      timerStrip,
      arrowImage,
      badgeImage,
      floorBadgeImage,
    ] = await Promise.all([
      showMap ? this.loadImage(showMap.background.url, showMap.background.format, mapOptions) : null,
      loadMapSpriteImages(this, showMap, spriteOptions),
      loadImageGroup(this, state.effectSprite?.images, sceneOptions),
      loadImageItem(this, state.effectImage?.image, sceneOptions),
      loadImageItem(this, state.closeup?.image, sceneOptions),
      loadImageGroup(this, state.face?.images, sceneOptions),
      loadImageGroup(this, state.icons, sceneOptions),
      showMap
        ? this.loadCursor(showMap.cursor ?? null,
          { nativeRgb565: showMap.nativeCursorBoundary === true && !this.presentation })
        : null,
      loadImageGroup(this, hud?.ui, undefined),
      loadImageItem(this, hud?.touch, undefined),
      loadImageItem(this, state.timerStrip, undefined),
      loadImageItem(this, state.arrow?.image, undefined),
      loadImageItem(this, state.badge?.image, undefined),
      titleBadgeAsset(this, titleBadge),
    ]);
    if (hud) validateHudAssets(hudUi, hudTouch, { needTouch: hud.bottom === 'full', hud: hudGeo });
    return { state, showMap, geometry, background, mapImages, fxImages, fxImage, closeupImage, faceImages, iconImages, mapCursor, hud, hudUi, hudTouch, timerStrip, arrowImage, badgeImage, floorBadgeImage };
  }

  /** Prepare a composed scene offscreen; the caller commits it atomically. */
  /**
   * @param {any} state
   * @returns {Promise<any>}
   */
  async prepareScene(state) {
    const generation = ++this.generation;
    const resolved = await this.resolveSceneAssets(state);
    if (!this.current(generation)) return { status: 'stale', geometry: null, generation };
    return { status: 'ready', generation, geometry: resolved.geometry, resolved };
  }

  /**
   * Synchronous composed paint on the live framebuffer: room base plus
   * the optional imperative choice/acquire callbacks at their native
   * Z-order slot (before the map title), or one planned scene list when
   * neither callback is present. Zero awaits, so ownership cannot change
   * mid-commit; the scoped paint policy is always restored.
   * @param {any} resolved
   * @returns {any}
   */
  paintComposedScene(resolved, /** @type {any} */ { choice, acquire } = {}) {
    const scenePolicy = resolved.state?.patchPolicy ?? resolved.showMap?.patchPolicy ?? this.paintPolicy ?? null;
    const bgForPaint = resolved.showMap && resolved.background
      ? this.derivedBackground(resolved.background, resolved.showMap.background?.url ?? '', this.invertCountOf(resolved.showMap))
      : resolved.background;
    const view = { ...resolved, background: bgForPaint };
    const priorPolicy = this.paintPolicy;
    this.paintPolicy = scenePolicy;
    try {
      const hasCallback = typeof choice === 'function' || typeof acquire === 'function';
      if (!hasCallback) {
        const list = planSceneDrawList(view, { font: this.font, policy: scenePolicy });
        this.lastDrawList = list;
        executeDrawList(this.fb, list, { font: this.font, policy: scenePolicy });
        return { status: 'painted', geometry: resolved.geometry };
      }
      const ops = paintComposedWithCallbacks(this, view, scenePolicy, choice, acquire);
      this.lastDrawList = freezeDrawList('paintComposedScene', ops);
      return { status: 'painted', geometry: resolved.geometry };
    } finally {
      this.paintPolicy = priorPolicy;
    }
  }

  /**
   * Commit a prepared scene. Without a choice callback this paints
   * directly on the live framebuffer; with one, the full room + choice
   * compose on a private stage framebuffer and copy over the live words
   * only after every draw succeeds, so a throwing callback leaves the
   * presented frame 100% untouched.
   * @param {any} prepared
   * @returns {any}
   */
  commitPreparedScene(prepared, /** @type {any} */ { choice, acquire } = {}) {
    if (!prepared || prepared.status !== 'ready' || !prepared.resolved) {
      return { status: 'stale', geometry: null };
    }
    if (!this.current(prepared.generation)) return { status: 'stale', geometry: null };
    if (typeof choice !== 'function' && typeof acquire !== 'function') {
      return this.paintComposedScene(prepared.resolved);
    }
    if (typeof choice !== 'function') return this.paintComposedScene(prepared.resolved, { acquire });
    const stageFb = callFactory(this._createFb, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const stageCtx = this.createContextShim(stageFb);
    const liveFb = this.fb;
    const liveCtx = this.ctx;
    this.fb = stageFb;
    this.ctx = stageCtx;
    try {
      const target = compositionTarget(this, stageFb, stageCtx);
      this.paintComposedScene(prepared.resolved, {
        choice: () => choice(target),
        ...(typeof acquire === 'function' ? { acquire: () => acquire(target) } : {}),
      });
    } finally {
      this.fb = liveFb;
      this.ctx = liveCtx;
    }
    this.fb.copyFrom(stageFb);
    return { status: 'painted', geometry: prepared.geometry };
  }

  /**
   * @param {any} state
   * @param {any} generation
   * @returns {Promise<any>}
   */
  async renderScene(state, generation) {
    const resolved = await this.resolveSceneAssets(state);
    if (!this.current(generation)) return { status: 'stale', geometry: null };
    return this.paintComposedScene(resolved);
  }

  /** Keyword-acquisition notice painted above the game (see scene-plan). */
  /**
   * @param {any} popup
   * @returns {any}
   */
  paintPopup(popup) {
    const list = planPopupDrawList(popup, this.font);
    this.lastDrawList = list;
    executeDrawList(this.fb, list, { font: this.font, policy: this.paintPolicy });
  }

  /**
   * Native minimap overlay painted after the underlying frame: assets
   * resolve before the framebuffer is touched, a stale overlay aborts
   * without painting, and unavailable plans paint nothing.
   * @param {any} plan
   * @param {any} options
   * @returns {Promise<any>}
   */
  async renderMinimapOverlay(plan, options = {}) {
    if (!plan || typeof plan !== 'object' || plan.available !== true) return 'unavailable';
    const isValid = options && typeof options.isValid === 'function' ? options.isValid : null;
    if (isValid && !isValid()) return 'stale';
    const generation = ++this.generation;
    const stillValid = () => (isValid ? isValid() : true) && this.current(generation);
    const entries = [plan.note, ...(plan.drawList ?? []), plan.currentRoomDraw].filter(Boolean);
    const loaded = [];
    for (const entry of entries) {
      loaded.push(await Promise.all((entry.images ?? []).map((/** @type {any} */ item) => this.loadImage(item.url, item.format))));
      if (!stillValid()) return 'stale';
    }
    let cancelImage = null;
    if (options && options.cancel) {
      cancelImage = await this.loadImage(options.cancel.url, options.cancel.format);
      if (!stillValid()) return 'stale';
      validateMinimapCancelArt(cancelImage);
    }
    if (!stillValid()) return 'stale';
    const list = planMinimapDrawList(plan, loaded, cancelImage, { font: this.font });
    this.lastDrawList = list;
    executeDrawList(this.fb, list, { font: this.font, policy: this.paintPolicy });
    this.present();
    return 'painted';
  }

  /** Alias for `renderMinimapOverlay` (see `planMinimapDrawList`). */
  /**
   * @param {any} plan
   * @param {any} options
   * @returns {Promise<any>}
   */
  async renderMinimap(plan, options = {}) {
    return this.renderMinimapOverlay(plan, options);
  }

  /** Idempotent teardown: dispose the presenter, drop the image cache. */
  /**
   * @returns {any}
   */
  dispose() {
    const presentation = this.presentation;
    this.presentation = null;
    if (presentation && typeof presentation.dispose === 'function') {
      try { presentation.dispose(); } catch { /* expected: presenter teardown is best-effort */ }
    }
    if (this.assetStore && typeof this.assetStore.clear === 'function') this.assetStore.clear();
  }

  /** Product status text on black (see `planStatusDrawList`). */
  /**
   * @param {any} state
   * @returns {any}
   */
  renderStatus(state) {
    const list = planStatusDrawList(state);
    this.lastDrawList = list;
    executeDrawList(this.fb, list, { font: this.font, policy: this.paintPolicy });
  }

  /** Independent copy of the live framebuffer words/clip state. */
  /**
   * @returns {any}
   */
  snapshotFb() {
    return this.fb.clone();
  }

  /** Overwrite the live framebuffer words from a same-size snapshot/stage. */
  /**
   * @param {any} snap
   * @returns {any}
   */
  restoreFb(snap) {
    this.fb.copyFrom(snap);
  }

  /** Little-endian RGB565 bytes for the live framebuffer (or into `out`). */
  /**
   * @param {any} out
   * @returns {any}
   */
  toRgb565Bytes(out) {
    return this.fb.toRgb565LeBytes(out);
  }
}
