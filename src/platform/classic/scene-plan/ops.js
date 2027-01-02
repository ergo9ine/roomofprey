// @ts-check
/** Scene-plan draw-list op builders (leaf over shared). */
import { applyAnchor } from '../../primitives/anchors.js';
import { resolveRunTextX, rgbTriple } from './shared.js';

/**
 * @param {any} word
 * @returns {any}
 */
export function opClear(word = 0) {
  return Object.freeze({ op: 'clear', word: word & 0xffff });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} word
 * @returns {any}
 */
export function opFillRect565(x, y, w, h, word) {
  return Object.freeze({ op: 'fillRect565', x, y, w, h, word: word & 0xffff });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} color
 * @returns {any}
 */
export function opFillRect(x, y, w, h, color) {
  const fillColor = Array.isArray(color) ? rgbTriple(color) : color;
  return Object.freeze({ op: 'fillRect', x, y, w, h, color: fillColor });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} alpha
 * @param {any} color
 * @returns {any}
 */
export function opFillAlphaRect(x, y, w, h, alpha, color = [0, 0, 0]) {
  return Object.freeze({ op: 'fillAlphaRect', x, y, w, h, alpha, color: rgbTriple(color) });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} color
 * @returns {any}
 */
export function opStrokeRect(x, y, w, h, color) {
  return Object.freeze({ op: 'strokeRect', x, y, w, h, color });
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} opts
 * @returns {any}
 */
export function opBlit(image, x, y, opts = {}) {
  return Object.freeze({
    op: 'blit',
    image,
    x,
    y,
    sx: opts.sx ?? 0,
    sy: opts.sy ?? 0,
    sw: opts.sw ?? null,
    sh: opts.sh ?? null,
    dw: opts.dw ?? null,
    dh: opts.dh ?? null,
    flipH: opts.flipH === true,
    flipV: opts.flipV === true,
    alpha: opts.alpha ?? 255,
    nativeAlpha: opts.nativeAlpha === true,
  });
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} crop
 * @returns {any}
 */
export function opBlitScreenClip(image, x, y, crop) {
  return Object.freeze({
    op: 'blitScreenClip',
    image,
    x,
    y,
    crop: Object.freeze({ x: crop.x, y: crop.y, w: crop.w, h: crop.h }),
  });
}

/**
 * @param {any} cx
 * @param {any} cy
 * @param {any} radius
 * @param {any} clip
 * @param {any} closedDisc
 * @returns {any}
 */
export function opMaskShape(cx, cy, radius, clip = null, closedDisc = false) {
  const frozenClip = clip
    ? Object.freeze({ x: clip.x, y: clip.y, w: clip.w, h: clip.h })
    : null;
  return Object.freeze({ op: 'maskShape', cx, cy, radius, clip: frozenClip, closedDisc: closedDisc === true });
}

/**
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} align
 * @param {any} boxWidth
 * @returns {any}
 */
export function opTextLineRaw(text, x, y, color, align, boxWidth) {
  return Object.freeze({ op: 'textLine', text: String(text), x, y, color, align, boxWidth });
}

/**
 * @param {any} page
 * @param {any} x
 * @param {any} y
 * @param {any} opts
 * @returns {any}
 */
export function opTextPage(page, x, y, opts = {}) {
  return Object.freeze({
    op: 'textPage',
    page,
    x,
    y,
    defaultColor: opts.defaultColor ?? '#ffffff',
    colorOverride: opts.colorOverride ?? null,
    lineHeight: opts.lineHeight ?? 15,
    icons: opts.icons ?? null,
  });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function opClipPush(x, y, w, h) {
  return Object.freeze({ op: 'clipPush', x, y, w, h });
}

/**
 * @returns {any}
 */
export function opClipPop() {
  return Object.freeze({ op: 'clipPop' });
}

/**
 * @param {any} owner
 * @param {any} tag
 * @param {any} ops
 * @returns {any}
 */
export function makeList(owner, tag, ops) {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner,
    tag,
    ops: Object.freeze([...ops]),
  });
}

/**
 * @param {any} value
 * @returns {any}
 */
export function opsFromValue(value) {
  if (Array.isArray(value)) return [...value];
  if (value && Array.isArray(value.ops)) return [...value.ops];
  return [];
}

/** Invoke a paint callback (renderer callbacks paint directly; in the IR
 *  they return ops / an envelope / nothing) and collect any returned ops. */
/**
 * @param {any} fn
 * @returns {any}
 */
export function callbackOps(fn) {
  if (typeof fn !== 'function') return opsFromValue(fn);
  return opsFromValue(fn());
}

/**
 * @param {any} show
 * @param {any} ops
 * @returns {any}
 */
export function withClip(show, ops) {
  if (!ops || ops.length === 0) return [];
  return [opClipPush(show.x, show.y, show.w, show.h), ...ops, opClipPop()];
}

/**
 * @param {any} value
 * @returns {any}
 */
export function isImageLike(value) {
  return Boolean(value) && typeof value === 'object'
    && Number.isFinite(value.width) && Number.isFinite(value.height);
}

/** Anchored top-left exactly as `drawAnchored` (applyAnchor, then round). */
/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} fallbackW
 * @param {any} fallbackH
 * @returns {any}
 */
export function anchoredTopLeft(image, x, y, anchor, fallbackW = 0, fallbackH = 0) {
  const w = image?.width ?? image?.w ?? fallbackW;
  const h = image?.height ?? image?.h ?? fallbackH;
  const [left, top] = applyAnchor(Math.round(x), Math.round(y), Math.round(w), Math.round(h), anchor);
  return [Math.round(left), Math.round(top)];
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} opts
 * @returns {any}
 */
export function anchoredBlitOp(image, x, y, anchor, opts = {}) {
  if (!image) return null;
  const [left, top] = anchoredTopLeft(image, x, y, anchor, opts.fallbackW ?? 0, opts.fallbackH ?? 0);
  return opBlit(image, left, top, opts);
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} opts
 * @returns {any}
 */
export function anchoredImageOps(image, x, y, anchor, opts = {}) {
  const op = anchoredBlitOp(image, x, y, anchor, opts);
  return op ? [op] : [];
}

/** Sprite parts at an origin, 1:1 top-left parts (renderer drawSpriteParts). */
/**
 * @param {any} images
 * @param {any} parts
 * @param {any} originX
 * @param {any} originY
 * @param {any} opts
 * @returns {any}
 */
export function spritePartOps(images, parts, originX, originY, opts = {}) {
  if (!Array.isArray(parts)) return [];
  const alpha = opts.alpha ?? 255;
  const nativeAlpha = opts.nativeAlpha === true;
  const skipOutOfRange = opts.skipOutOfRange === true;
  const ops = [];
  for (const part of parts) {
    if (skipOutOfRange && part.image >= (images?.length ?? 0)) continue;
    const image = images?.[part.image];
    if (!image) continue;
    ops.push(opBlit(image, Math.round(originX + part.x), Math.round(originY + part.y), { alpha, nativeAlpha }));
  }
  return ops;
}

/** One bitmap-font run. With a font, center/right pens resolve to the exact
 *  native left edge and emit align 'left'; without one the intended align
 *  is preserved so executors/tests see the intent. */
/**
 * @param {any} font
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} align
 * @returns {any}
 */
export function textLineOp(font, text, x, y, color, align = 'left') {
  const drawColor = color || '#fff';
  const canMeasure = Boolean(font) && typeof font.measureLine === 'function';
  if (canMeasure && (align === 'center' || align === 'right')) {
    return opTextLineRaw(text, resolveRunTextX(font, text, x, align), y, drawColor, 'left', null);
  }
  return opTextLineRaw(text, x, y, drawColor, align, null);
}

/* ------------------------------------------------------------------- title */
