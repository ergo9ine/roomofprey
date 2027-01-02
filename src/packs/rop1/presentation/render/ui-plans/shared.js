// @ts-check

/** Shared frozen draw-list envelope and op pushers for UI converters. */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';

const SCHEMA = 'rop1-draw-list/1';
const OWNER = 'rop1-ui';
export const LINE_HEIGHT = 15;
export const FULL_FRAME = Object.freeze({ x: 0, y: 0, w: 240, h: 400 });

/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

/**
 * Frozen draw-list envelope; every op inside is frozen by its pusher.
 * @param {string} tag
 * @param {any[]} ops
 * @returns {UiDrawList}
 */
export function frozenList(tag, ops) {
  return Object.freeze({
    schema: SCHEMA,
    owner: OWNER,
    tag,
    ops: Object.freeze(ops),
  });
}

/**
 * One canonical `blit` op (full-image draw at a resolved top-left; `alpha` is an integer byte 0..255).
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @param {boolean} nativeAlpha
 * @returns {object}
 */
function blitOp(image, x, y, alpha, nativeAlpha) {
  return Object.freeze({
    op: 'blit',
    image,
    x,
    y,
    sx: 0,
    sy: 0,
    sw: null,
    sh: null,
    dw: null,
    dh: null,
    flipH: false,
    flipV: false,
    alpha,
    nativeAlpha,
  });
}

/**
 * @param {any[]} out
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @param {boolean} nativeAlpha
 * @returns {void}
 */
export function pushBlit(out, image, x, y, alpha = 255, nativeAlpha = false) {
  out.push(blitOp(image, x, y, alpha, nativeAlpha));
}

/**
 * Anchored blit (mirrors `Renderer.drawAnchored`): the anchor is resolved
 * here with `applyAnchor` against the image size (or an explicit size,
 * for plan children whose proven dims differ from a decode stub).
 */
/**
 * @param {any[]} out
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} anchor
 * @param {any} opts
 * @returns {void}
 */
export function pushAnchored(out, image, x, y, anchor, opts = {}) {
  if (!image) throw new Error('ui-plans: anchored image missing');
  const { alpha = 255, nativeAlpha = false, size = null } = opts;
  const width = size ? size.w : image.width;
  const height = size ? size.h : image.height;
  const [left, top] = applyAnchor(x, y, width, height, anchor);
  pushBlit(out, image, left, top, alpha, nativeAlpha);
}

/** Sprite parts (mirrors `Renderer.drawSpriteParts`): origin + signed part offsets. */
/**
 * @param {any[]} out
 * @param {any} images
 * @param {any} parts
 * @param {number} x
 * @param {number} y
 * @param {any} opts
 * @returns {void}
 */
export function pushSpriteParts(out, images, parts, x, y, opts = {}) {
  const { alpha = 255, nativeAlpha = false, label = 'ui-plans' } = opts;
  if (!Array.isArray(images)) throw new Error(`${label}: image group missing`);
  for (const part of parts || []) {
    const source = images[part.image];
    if (!source) throw new Error(`${label}: sprite part images[${part.image}] missing`);
    pushBlit(out, source, x + part.x, y + part.y, alpha, nativeAlpha);
  }
}

/**
 * @param {any[]} out
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 * @returns {void}
 */
export function pushFillRect(out, x, y, w, h, color) {
  out.push(Object.freeze({ op: 'fillRect', x, y, w, h, color }));
}

/**
 * @param {any[]} out
 * @param {any} rect
 * @param {number} alpha
 * @param {any} color
 * @returns {void}
 */
export function pushFillAlphaRect(out, rect, alpha, color) {
  out.push(Object.freeze({
    op: 'fillAlphaRect', x: rect.x, y: rect.y, w: rect.w, h: rect.h, alpha, color: Object.freeze([...color]),
  }));
}

/**
 * @param {any[]} out
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 * @returns {void}
 */
export function pushStrokeRect(out, x, y, w, h, color) {
  out.push(Object.freeze({ op: 'strokeRect', x, y, w, h, color }));
}

/**
 * @param {any[]} out
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {any} color
 * @returns {void}
 */
export function pushDrawLine(out, x0, y0, x1, y1, color) {
  out.push(Object.freeze({ op: 'drawLine', x0, y0, x1, y1, color }));
}

/**
 * `Renderer.clear()` is an opaque black fill: RGB565 word 0.
 * @param {any[]} out
 * @returns {void}
 */
export function pushClear(out) {
  out.push(Object.freeze({ op: 'clear', word: 0 }));
}

/**
 * @param {any[]} out
 * @param {any} text
 * @param {number} x
 * @param {number} y
 * @param {any} color
 * @param {any} opts
 * @returns {void}
 */
export function pushTextLine(out, text, x, y, color, opts = {}) {
  const { align = 'left', boxWidth = null } = opts;
  out.push(Object.freeze({
    op: 'textLine', text, x, y, color, align, boxWidth,
  }));
}

/**
 * @param {any[]} out
 * @param {any} page
 * @param {number} x
 * @param {number} y
 * @param {any} defaultColor
 * @param {any} icons
 * @returns {void}
 */
export function pushTextPage(out, page, x, y, defaultColor, icons) {
  out.push(Object.freeze({
    op: 'textPage',
    page,
    x,
    y,
    defaultColor,
    colorOverride: null,
    lineHeight: LINE_HEIGHT,
    icons: Object.freeze([...(Array.isArray(icons) ? icons : [])]),
  }));
}

/**
 * @param {any} rgb
 * @returns {string}
 */
export function cssRgb([r, g, b]) {
  return `rgb(${r},${g},${b})`;
}

/**
 * Float alpha 0..1 -> integer byte alpha (native alpha-rect domain).
 * @param {any} alpha
 * @returns {number}
 */
export function alphaByte(alpha) {
  if (typeof alpha !== 'number' || !(alpha >= 0 && alpha <= 1)) {
    throw new RangeError(`ui-plans: alpha 0..1 required, got ${String(alpha)}`);
  }
  return Math.round(alpha * 255);
}

/**
 * Resolve a text catalog entry the way the painters consume them:
 * functions are called with the id/type, strings stand alone (bag name /
 * empty-slot labels), plain objects/arrays are keyed lookups.
 */
/**
 * @param {any} source
 * @param {any} key
 * @returns {any}
 */
export function catalogText(source, key) {
  if (source === null || source === undefined) return undefined;
  if (typeof source === 'function') return source(key);
  if (typeof source === 'string') return source;
  if (typeof source === 'object') return source[key];
  return source;
}
