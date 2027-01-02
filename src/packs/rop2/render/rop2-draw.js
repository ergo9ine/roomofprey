// @ts-check
/**
 * Pack-2 draw helpers over a duck-typed context: either an RGB565
 * framebuffer shim (`ctx.fb.blitImage`, the fast path) or a plain
 * Canvas2D-like context / recorder (`ctx.drawImage`, the fallback).
 * No DOM globals and no canvas implementation are touched here; the
 * caller supplies the context, so these helpers stay headless-safe.
 */
import { dmFillRectRGB } from './prim565.js';

/**
 * @typedef {object} Rop2BlitView
 * @property {number} sx
 * @property {number} sy
 * @property {number | null} sw
 * @property {number | null} sh
 * @property {number | null} dw
 * @property {number | null} dh
 * @property {boolean} flipH
 * @property {boolean} flipV
 * @property {number} alpha255
 */

/** True when `ctx` carries an fb565 framebuffer with a blit method.
 * @param {Record<string, any>} ctx
 * @returns {boolean}
 */
export function hasFbBlit(ctx) {
  return Boolean(ctx?.fb && typeof ctx.fb.blitImage === 'function');
}

/** True when `ctx` can apply a flip transform during a fallback draw.
 * @param {Record<string, any>} ctx
 * @returns {boolean}
 */
function canTransform(ctx) {
  return typeof ctx.translate === 'function'
    && typeof ctx.scale === 'function'
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function';
}

/** One `drawImage` call: 9-arg sub-rect, 5-arg scaled, or 3-arg whole.
 * @param {Record<string, any>} ctx
 * @param {{width?: number, height?: number}} image
 * @param {number} dx
 * @param {number} dy
 * @param {Rop2BlitView} view
 * @returns {void}
 */
function drawImageVariant(ctx, image, dx, dy, view) {
  if (view.sw !== null && view.sh !== null) {
    ctx.drawImage(image, view.sx, view.sy, view.sw, view.sh, dx, dy, view.dw ?? view.sw, view.dh ?? view.sh);
  } else if (view.dw !== null && view.dh !== null) {
    ctx.drawImage(image, dx, dy, view.dw, view.dh);
  } else {
    ctx.drawImage(image, dx, dy);
  }
}

/** Fallback draw, applying a translate/scale flip when the ctx allows it.
 * @param {Record<string, any>} ctx
 * @param {{width?: number, height?: number}} image
 * @param {number} x
 * @param {number} y
 * @param {Rop2BlitView} view
 * @returns {void}
 */
function drawFallbackImage(ctx, image, x, y, view) {
  if (!view.flipH && !view.flipV) {
    drawImageVariant(ctx, image, Math.round(x), Math.round(y), view);
    return;
  }
  if (!canTransform(ctx)) {
    drawImageVariant(ctx, image, Math.round(x), Math.round(y), view);
    return;
  }
  const drawW = view.dw ?? view.sw ?? image.width ?? 0;
  const drawH = view.dh ?? view.sh ?? image.height ?? 0;
  const tx = Math.round(x) + (view.flipH ? drawW : 0);
  const ty = Math.round(y) + (view.flipV ? drawH : 0);
  ctx.save();
  try {
    ctx.translate(tx, ty);
    ctx.scale(view.flipH ? -1 : 1, view.flipV ? -1 : 1);
    drawImageVariant(ctx, image, 0, 0, view);
  } finally {
    ctx.restore();
  }
}

/** Fallback draw with the byte alpha folded into `globalAlpha`.
 * @param {Record<string, any>} ctx
 * @param {{width?: number, height?: number}} image
 * @param {number} x
 * @param {number} y
 * @param {Rop2BlitView} view
 * @returns {void}
 */
function drawFallbackWithAlpha(ctx, image, x, y, view) {
  const { alpha255 } = view;
  const hasAlpha = alpha255 !== undefined && alpha255 !== null;
  const clamped = hasAlpha ? Math.max(0, Math.min(255, alpha255)) : 255;
  const useAlpha = hasAlpha && clamped !== 255;
  if (!useAlpha) {
    drawFallbackImage(ctx, image, x, y, view);
    return;
  }
  const prevAlpha = ctx.globalAlpha;
  try {
    ctx.globalAlpha = (typeof prevAlpha === 'number' ? prevAlpha : 1) * (clamped / 255);
    drawFallbackImage(ctx, image, x, y, view);
  } finally {
    ctx.globalAlpha = prevAlpha;
  }
}

/**
 * Blit `image` at (`x`, `y`). The fb fast path calls
 * `ctx.fb.blitImage` directly (no save/translate/scale/alpha/restore
 * traffic); other contexts fall back to `drawImage` with optional
 * flip and alpha handling. Returns whether anything was drawn.
 * @param {Record<string, any>} ctx
 * @param {{width?: number, height?: number} | null} image
 * @param {number} x
 * @param {number} y
 * @param {{sx?: number, sy?: number, sw?: number | null, sh?: number | null, dw?: number | null, dh?: number | null, flipH?: boolean, flipV?: boolean, alpha255?: number} | null} [opts]
 * @returns {boolean}
 */
export function blitRop2Image(ctx, image, x, y, opts = {}) {
  const {
    sx = 0, sy = 0, sw = null, sh = null, dw = null, dh = null,
    flipH = false, flipV = false, alpha255 = 255,
  } = opts ?? {};
  if (!ctx || !image) return false;
  if (hasFbBlit(ctx)) {
    ctx.fb.blitImage(image, Math.round(x), Math.round(y), {
      sx, sy, sw, sh, dw, dh,
      flipH: Boolean(flipH),
      flipV: Boolean(flipV),
      alpha: alpha255 & 0xff,
    });
    return true;
  }
  if (typeof ctx.drawImage !== 'function') return false;
  drawFallbackWithAlpha(ctx, image, x, y, {
    sx, sy, sw, sh, dw, dh, flipH, flipV, alpha255,
  });
  return true;
}

/**
 * Blit one sprite part: effect parts delegate to the injected wide
 * painter, mirror parts flip, plain parts blit straight. Returns the
 * lane used (`'wide'` / `'mirror'` / `'blit'`), or `null` when the
 * part or surface is missing.
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} part
 * @param {{width?: number, height?: number}} surface
 * @param {{paintWidePartOp?: ((ctx: any, part: any, surface: any, value: any, tag: string) => any) | null, tag?: string} | null} [opts]
 * @returns {string | null}
 */
export function blitRop2SpritePart(ctx, part, surface, opts = {}) {
  if (!part || !surface) return null;
  const { paintWidePartOp = null, tag = '' } = opts ?? {};
  if (part.op === 'drawEffect') {
    if (typeof paintWidePartOp === 'function') {
      paintWidePartOp(ctx, part, surface, undefined, tag);
    }
    return 'wide';
  }
  if (part.op === 'drawImageMirror') {
    blitRop2Image(ctx, surface, part.left, part.top, {
      flipH: part.mode !== 4,
      flipV: part.mode === 4,
      alpha255: part.alpha255 ?? 255,
    });
    return 'mirror';
  }
  blitRop2Image(ctx, surface, part.left, part.top, {
    alpha255: part.alpha255 ?? 255,
  });
  return 'blit';
}

/**
 * Fill a rectangle: exact RGB565 words through `dmFillRectRGB` when
 * the context is backed by `Uint16Array` fb words, else a plain
 * `fillRect` with a CSS colour. Returns whether anything was filled.
 * @param {Record<string, any>} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | string} color
 * @returns {boolean}
 */
export function fillRop2Rect(ctx, x, y, w, h, color) {
  if (ctx?.fb?.words instanceof Uint16Array) {
    dmFillRectRGB(ctx, x, y, w, h, color);
    return true;
  }
  if (ctx && typeof ctx.fillRect === 'function') {
    ctx.fillStyle = typeof color === 'number'
      ? `#${(color & 0xffffff).toString(16).padStart(6, '0')}`
      : String(color);
    ctx.fillRect(x, y, w, h);
    return true;
  }
  return false;
}
