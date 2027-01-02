// @ts-check
/** ClassicRenderer class: internal state is #private behind preserved accessors. */
import { PackError } from '../../primitives/errors.js';
import { validateInvertCount } from '../background.js';
import { ROP1_HUD_DESCRIPTOR, validateHudAssets } from '../native-hud.js';
import { viewportGeometry } from '../viewport.js';
import { executeDrawList } from '../../render565/draw-list.js';
import { ClassicFb565, createClassicFb565ContextShim, createClassicFbPresenter, decodeClassicPngToImage565, deriveClassicInvertedImage565 } from '../fb565-factory.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, planMapDrawList, planMinimapDrawList, planPopupDrawList, planSceneDrawList, planStatusDrawList, planTitleDrawList, validateMinimapCancelArt } from '../scene-plan.js';
import { callFactory, resolveAssetStore, resolveFactory } from './shared.js';
import { imageLoadOptions, loadImageGroup, loadImageItem, loadMapSpriteImages, mapPlanOptions, mapSpriteImageOptions, paintAnchored, paintRunText, paintSpriteParts, sceneMapFor, sceneMapGeometry, titleBadgeAsset } from './image-paint.js';
import { compositionTarget, freezeDrawList, paintComposedWithCallbacks, trackCallbackPaint } from './callback-paint.js';

export class ClassicRenderer {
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
  /** @type {any} */ #_deriveInverted;
  /** @returns {any} */ get _deriveInverted() { return this.#_deriveInverted; }
  /** @param {any} value */ set _deriveInverted(value) { this.#_deriveInverted = value; }
  /** @type {any} */ #canvas;
  /** @returns {any} */ get canvas() { return this.#canvas; }
  /** @param {any} value */ set canvas(value) { this.#canvas = value; }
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
  /** @type {any} */ #bgDerived;
  /** @returns {any} */ get bgDerived() { return this.#bgDerived; }
  /** @param {any} value */ set bgDerived(value) { this.#bgDerived = value; }
  /** @type {any} */ #presentation;
  /** @returns {any} */ get presentation() { return this.#presentation; }
  /** @param {any} value */ set presentation(value) { this.#presentation = value; }
  /** @type {any} */ #nativeRgb565Presentation;
  /** @returns {any} */ get nativeRgb565Presentation() { return this.#nativeRgb565Presentation; }
  /** @param {any} value */ set nativeRgb565Presentation(value) { this.#nativeRgb565Presentation = value; }
  /** @type {any} */ #font;
  /** @returns {any} */ get font() { return this.#font; }
  /** @param {any} value */ set font(value) { this.#font = value; }
  /** @type {any} */ #host;
  /** @returns {any} */ get host() { return this.#host; }
  /** @param {any} value */ set host(value) { this.#host = value; }
  /** @type {any} */ #lastBgm;
  /** @returns {any} */ get lastBgm() { return this.#lastBgm; }
  /** @param {any} value */ set lastBgm(value) { this.#lastBgm = value; }
  /** @type {any} */ #generation;
  /** @returns {any} */ get generation() { return this.#generation; }
  /** @param {any} value */ set generation(value) { this.#generation = value; }
  /** @type {any} */ #lastDrawList;
  /** @returns {any} */ get lastDrawList() { return this.#lastDrawList; }
  /** @param {any} value */ set lastDrawList(value) { this.#lastDrawList = value; }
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
    this.#_createFb = resolveFactory(createFb, (/** @type {any} */ w, /** @type {any} */ h) => new ClassicFb565(w, h));
    this.#_createContextShim = resolveFactory(createContextShim, createClassicFb565ContextShim);
    this.#_createPresenter = resolveFactory(createPresenter, createClassicFbPresenter);
    this.#_decodePng = resolveFactory(decodePng, decodeClassicPngToImage565);
    this.#_deriveInverted = resolveFactory(deriveInverted, deriveClassicInvertedImage565);
    this.#canvas = canvas;
    this.#fb = callFactory(this.#_createFb, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    this.#ctx = this.createContextShim(this.#fb);
    this.#paintPolicy = policy ?? null;
    this.#assetStore = resolveAssetStore({ assetStore, createAssetStore }, {
      fetchBytes,
      decodePng: this.#_decodePng,
      deriveInverted: this.#_deriveInverted,
      timeoutMs: assetLoadTimeoutMs,
      resolvePolicy: () => this.#paintPolicy ?? policy ?? null,
    });
    this.#cache = this.#assetStore.cache;
    this.#bgDerived = this.#assetStore.bgDerived;
    this.#presentation = (canvas && nativeRgb565Presentation !== false)
      ? callFactory(this.#_createPresenter, canvas, { policy, doc })
      : null;
    this.#nativeRgb565Presentation = nativeRgb565Presentation !== false;
    this.#font = null;
    this.#host = null;
    this.#lastBgm = null;
    this.#generation = 0;
    this.#lastDrawList = null;
  }

  /** Drop cached decoded images and derived backgrounds (no bitmaps to close). */
  /**
   * @returns {any}
   */
  clearImageCache() {
    this.#assetStore.clear();
  }

  /** Present the current framebuffer through the installed fb presenter. */
  /**
   * @returns {any}
   */
  present() {
    if (!this.#presentation || typeof this.#presentation.presentFb !== 'function') return false;
    return this.#presentation.presentFb(this.#fb);
  }

  /** Install a physical presenter once (mirrors `Renderer.installPresentation`). */
  /**
   * @param {any} presentation
   * @returns {any}
   */
  installPresentation(presentation) {
    if (this.#presentation || !presentation) return false;
    this.#presentation = presentation;
    return true;
  }

  /**
   * @param {any} host
   * @returns {any}
   */
  setEffectsHost(host) {
    this.#host = host;
  }

  /** Install the recovered bitmap font required before any text paint. */
  /**
   * @param {any} font
   * @returns {any}
   */
  setFont(font) {
    this.#font = font || null;
  }

  /**
   * Context shim bound to a framebuffer (defaults to the live one), so
   * callers outside this pack never need to import the fb565 module.
   * @param {any} fb
   * @returns {any}
   */
  createContextShim(fb = this.#fb) {
    return callFactory(this.#_createContextShim, fb);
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
    paintRunText({ fb: this.#fb, ctx: this.#ctx, font: this.#font }, text, x, y, color, align);
  }

  /** Execute one draw list on an explicit framebuffer; returns the list. */
  /**
   * @param {any} fb
   * @param {any} drawList
   * @returns {any}
   */
  executeDrawListOn(fb, drawList, /** @type {any} */ { policy = null } = {}) {
    executeDrawList(fb, drawList, { font: this.#font, policy: policy ?? this.#paintPolicy });
    trackCallbackPaint(this, drawList);
    return drawList;
  }

  /** Execute one UI draw list on the live framebuffer and record it. */
  /**
   * @param {any} drawList
   * @returns {any}
   */
  executeUiDrawList(drawList, /** @type {any} */ { policy = null } = {}) {
    this.executeDrawListOn(this.#fb, drawList, { policy });
    this.#lastDrawList = drawList;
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
    return this.#assetStore.loadImage(url, format, opts);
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
    return this.#assetStore.getDerivedBackground(source, url, count);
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
    paintAnchored(this.#fb, source, x, y, anchor, { alpha, nativeAlpha });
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
    paintSpriteParts(this.#fb, images, parts, originX, originY, { alpha, nativeAlpha, nativeGbm });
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
    this.#fb.clear(0);
  }

  /**
   * @param {any} state
   * @returns {Promise<any>}
   */
  async render(state) {
    if (!state || typeof state.screen !== 'string') throw new TypeError('renderer: state.screen required');
    const generation = ++this.#generation;
    if (state.bgm !== undefined && state.bgm !== this.#lastBgm) {
      this.#lastBgm = state.bgm;
      if (this.#host && state.bgm !== null) this.#host.playBg(state.bgm);
    }
    if (state.screen === 'title') return this.renderTitle(state, generation);
    if (state.screen === 'map') return this.renderMap(state, generation);
    if (state.screen === 'scene') return this.renderScene(state, generation);
    if (state.screen === 'status') return this.renderStatus(state);
    throw new PackError('RENDERER_ERROR', `renderer: unknown screen ${state.screen}`);
  }

  /** A render that lost its generation aborts before touching the framebuffer. */
  /**
   * @param {any} generation
   * @returns {any}
   */
  current(generation) {
    return generation === this.#generation;
  }

  /** Invalidate any pending overlay/scene work without painting. */
  /**
   * @returns {any}
   */
  invalidate() {
    this.#generation += 1;
    return this.#generation;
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
    const list = planTitleDrawList(state, { background, group, corner, spriteImages }, this.#font);
    this.#lastDrawList = list;
    executeDrawList(this.#fb, list, { font: this.#font, policy: this.#paintPolicy });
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
        nativeRgb565: state.nativeCursorBoundary === true && !this.#presentation,
      }),
    ]);
    if (!this.current(generation)) return null;
    this.clear();
    const bgForPaint = this.derivedBackground(background, state.background.url, this.invertCountOf(state));
    const list = planMapDrawList(
      geometry, bgForPaint, spriteImages, state.sprites, state.markers,
      mapPlanOptions(state, cursor, this.#paintPolicy),
    );
    this.#lastDrawList = list;
    executeDrawList(this.#fb, list, { font: this.#font, policy: this.#paintPolicy });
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
    this.#fb.maskShape(x, y, radius, clip, { closedDisc, policy: this.#paintPolicy ?? null });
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
          { nativeRgb565: showMap.nativeCursorBoundary === true && !this.#presentation })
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
    const generation = ++this.#generation;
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
    const scenePolicy = resolved.state?.patchPolicy ?? resolved.showMap?.patchPolicy ?? this.#paintPolicy ?? null;
    const bgForPaint = resolved.showMap && resolved.background
      ? this.derivedBackground(resolved.background, resolved.showMap.background?.url ?? '', this.invertCountOf(resolved.showMap))
      : resolved.background;
    const view = { ...resolved, background: bgForPaint };
    const priorPolicy = this.#paintPolicy;
    this.#paintPolicy = scenePolicy;
    try {
      const hasCallback = typeof choice === 'function' || typeof acquire === 'function';
      if (!hasCallback) {
        const list = planSceneDrawList(view, { font: this.#font, policy: scenePolicy });
        this.#lastDrawList = list;
        executeDrawList(this.#fb, list, { font: this.#font, policy: scenePolicy });
        return { status: 'painted', geometry: resolved.geometry };
      }
      const ops = paintComposedWithCallbacks(this, view, scenePolicy, choice, acquire);
      this.#lastDrawList = freezeDrawList('paintComposedScene', ops);
      return { status: 'painted', geometry: resolved.geometry };
    } finally {
      this.#paintPolicy = priorPolicy;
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
    const stageFb = callFactory(this.#_createFb, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const stageCtx = this.createContextShim(stageFb);
    const liveFb = this.#fb;
    const liveCtx = this.#ctx;
    this.#fb = stageFb;
    this.#ctx = stageCtx;
    try {
      const target = compositionTarget(this, stageFb, stageCtx);
      this.paintComposedScene(prepared.resolved, {
        choice: () => choice(target),
        ...(typeof acquire === 'function' ? { acquire: () => acquire(target) } : {}),
      });
    } finally {
      this.#fb = liveFb;
      this.#ctx = liveCtx;
    }
    this.#fb.copyFrom(stageFb);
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
    const list = planPopupDrawList(popup, this.#font);
    this.#lastDrawList = list;
    executeDrawList(this.#fb, list, { font: this.#font, policy: this.#paintPolicy });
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
    const generation = ++this.#generation;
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
    const list = planMinimapDrawList(plan, loaded, cancelImage, { font: this.#font });
    this.#lastDrawList = list;
    executeDrawList(this.#fb, list, { font: this.#font, policy: this.#paintPolicy });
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
    const presentation = this.#presentation;
    this.#presentation = null;
    if (presentation && typeof presentation.dispose === 'function') {
      try { presentation.dispose(); } catch { /* expected: presenter teardown is best-effort */ }
    }
    if (this.#assetStore && typeof this.#assetStore.clear === 'function') this.#assetStore.clear();
  }

  /** Product status text on black (see `planStatusDrawList`). */
  /**
   * @param {any} state
   * @returns {any}
   */
  renderStatus(state) {
    const list = planStatusDrawList(state);
    this.#lastDrawList = list;
    executeDrawList(this.#fb, list, { font: this.#font, policy: this.#paintPolicy });
  }

  /** Independent copy of the live framebuffer words/clip state. */
  /**
   * @returns {any}
   */
  snapshotFb() {
    return this.#fb.clone();
  }

  /** Overwrite the live framebuffer words from a same-size snapshot/stage. */
  /**
   * @param {any} snap
   * @returns {any}
   */
  restoreFb(snap) {
    this.#fb.copyFrom(snap);
  }

  /** Little-endian RGB565 bytes for the live framebuffer (or into `out`). */
  /**
   * @param {any} out
   * @returns {any}
   */
  toRgb565Bytes(out) {
    return this.#fb.toRgb565LeBytes(out);
  }
}
