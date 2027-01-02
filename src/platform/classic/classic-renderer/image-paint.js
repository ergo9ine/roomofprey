// @ts-check
/** Anchored/sprite/text painting and scene asset resolution helpers. */
import { applyAnchor } from '../../primitives/anchors.js';
import { PackError } from '../../primitives/errors.js';
import { viewportGeometry } from '../viewport.js';
import { alphaByte } from './shared.js';

/** Anchored blit with float-alpha conversion (mirrors `Renderer.drawAnchored`). */
/**
 * @param {any} fb
 * @param {any} source
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @returns {any}
 */
export function paintAnchored(fb, source, x, y, anchor, /** @type {any} */ { alpha = 1, nativeAlpha = false } = {}) {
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
export function paintSpriteParts(fb, images, parts, originX, originY, /** @type {any} */ { alpha = 1, nativeAlpha = false, nativeGbm = false } = {}) {
  const byteAlpha = alphaByte(alpha);
  for (const part of parts) {
    if (nativeGbm === true && part.image >= images.length) continue;
    const source = images[part.image];
    if (!source) throw new PackError('RENDERER_ERROR', `renderer: sprite part images[${part.image}] missing`);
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
export function paintRunText(target, text, x, y, color, align = 'left') {
  const { fb, ctx, font } = target ?? {};
  if (!font) throw new PackError('RENDERER_ERROR', 'renderer: recovered font required for text');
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
export function imageLoadOptions(/** @type {any} */ { discardGamma, policy } = {}) {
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
export function loadImageItem(renderer, item, options) {
  return item ? renderer.loadImage(item.url, item.format, options) : null;
}

/** Load every item of one optional manifest group in parallel. */
/**
 * @param {any} renderer
 * @param {any} items
 * @param {any} options
 * @returns {any}
 */
export function loadImageGroup(renderer, items, options) {
  if (!items) return null;
  return Promise.all(items.map((/** @type {any} */ item) => renderer.loadImage(item.url, item.format, options)));
}

/** Placed-sprite image options: an explicit nativePngGamma plus map policy. */
/**
 * @param {any} showMap
 * @returns {any}
 */
export function mapSpriteImageOptions(showMap) {
  if (!showMap) return undefined;
  const gamma = typeof showMap.nativePngGamma === 'boolean' ? showMap.nativePngGamma : undefined;
  return imageLoadOptions({ discardGamma: gamma, policy: showMap.patchPolicy });
}

/** The composed-scene map, unless this build skips the map layer. */
/**
 * @param {any} state
 * @returns {any}
 */
export function sceneMapFor(state) {
  if (!state.map || state.skipMap) return null;
  return state.map;
}

/** Show geometry for the composed-scene path, including the native shake. */
/**
 * @param {any} showMap
 * @returns {any}
 */
export function sceneMapGeometry(showMap) {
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
export function titleBadgeAsset(renderer, titleBadge) {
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
export function loadMapSpriteImages(renderer, showMap, options) {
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
export function mapPlanOptions(state, cursor, policy) {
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
