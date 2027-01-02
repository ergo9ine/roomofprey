// @ts-check
/**
 * Pack-3 draw helpers over a duck-typed context: either an RGB565
 * framebuffer shim (`ctx.fb.blitImage`, the fast path) or a plain
 * Canvas2D-like context / recorder (`ctx.drawImage`, the fallback).
 * `drawEffect` parts delegate to the shared wide-part painter with
 * Pack 3's blending leaf (`ROP3_LEAF565`) injected. The `*Image565`
 * helpers are pure word/alpha transforms (zero DOM, zero canvas),
 * modelled on Pack 2's `rop2-draw.js` decomposition. No DOM globals
 * are touched here; the caller supplies the context, so these
 * helpers stay headless-safe.
 */
import { dmFillRectRGB, paintWidePartOp, ROP3_LEAF565 } from './prim565.js';
import { changeHsb565 } from '../../../../platform/primitives/rgb565.js';

/** True when `ctx` carries an fb565 framebuffer with a blit method. */
export function hasFbBlit(/** @type {any} */ ctx) {
  return Boolean(ctx?.fb && typeof ctx.fb.blitImage === 'function');
}

/** True when `ctx` can apply a flip transform during a fallback draw. */
function canTransform(/** @type {any} */ ctx) {
  return typeof ctx.translate === 'function'
    && typeof ctx.scale === 'function'
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function';
}

/** One `drawImage` call: 9-arg sub-rect, 5-arg scaled, or 3-arg whole. */
function drawImageVariant(/** @type {any} */ ctx, /** @type {any} */ image, /** @type {any} */ dx, /** @type {any} */ dy, /** @type {any} */ view) {
  if (view.sw !== null && view.sh !== null) {
    ctx.drawImage(image, view.sx, view.sy, view.sw, view.sh, dx, dy, view.dw ?? view.sw, view.dh ?? view.sh);
  } else if (view.dw !== null && view.dh !== null) {
    ctx.drawImage(image, dx, dy, view.dw, view.dh);
  } else {
    ctx.drawImage(image, dx, dy);
  }
}

/** Fallback draw, applying a translate/scale flip when the ctx allows it. */
function drawFallbackImage(/** @type {any} */ ctx, /** @type {any} */ image, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ view) {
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

/** Fallback draw with the byte alpha folded into `globalAlpha`. */
function drawFallbackWithAlpha(/** @type {any} */ ctx, /** @type {any} */ image, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ view) {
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
 */
export function blitRop3Image(/** @type {any} */ ctx, /** @type {any} */ image, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ opts = {}) {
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
 * Blit one sprite part: effect parts delegate to the wide painter
 * (an injected `opts.paintWidePartOp`, else the Pack-3 painter from
 * `prim565.js`) with `leaf565` defaulted to `ROP3_LEAF565`, mirror
 * parts flip, plain parts blit straight. Returns the lane used
 * (`'wide'` / `'mirror'` / `'blit'`), or `null` when the part or
 * surface is missing.
 */
export function blitRop3SpritePart(/** @type {any} */ ctx, /** @type {any} */ part, /** @type {any} */ surface, /** @type {any} */ opts = {}) {
  if (!part || !surface) return null;
  const { paintWidePartOp: paintOpt = null, tag = '' } = opts ?? {};
  if (part.op === 'drawEffect') {
    const painter = typeof paintOpt === 'function' ? paintOpt : paintWidePartOp;
    painter(ctx, { ...part, leaf565: part.leaf565 ?? ROP3_LEAF565 }, surface, undefined, tag);
    return 'wide';
  }
  if (part.op === 'drawImageMirror') {
    blitRop3Image(ctx, surface, part.left, part.top, {
      flipH: part.mode !== 4,
      flipV: part.mode === 4,
      alpha255: part.alpha255 ?? 255,
    });
    return 'mirror';
  }
  blitRop3Image(ctx, surface, part.left, part.top, {
    alpha255: part.alpha255 ?? 255,
  });
  return 'blit';
}

/**
 * Fill a rectangle: exact RGB565 words through `dmFillRectRGB` when
 * the context is backed by `Uint16Array` fb words, else a plain
 * `fillRect` with a CSS colour. Returns whether anything was filled.
 */
export function fillRop3Rect(/** @type {any} */ ctx, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color) {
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

/* ------------------------------------------------------- pure Image565 */

/** Platform `Image565` shape check (kind + typed word/alpha arrays). */
function isImage565(/** @type {any} */ value) {
  if (value === null || typeof value !== 'object') return false;
  if (value.kind !== 'image565' && value.kind !== 'rop1-image565') return false;
  if (!Number.isInteger(value.width) || !Number.isInteger(value.height)) return false;
  if (value.width < 0 || value.height < 0) return false;
  const pixels = value.width * value.height;
  return value.words instanceof Uint16Array && value.words.length === pixels
    && value.alpha instanceof Uint8Array && value.alpha.length === pixels;
}

/** Memoized HSB transforms: source image -> `"h,s,b"` -> derived image. */
const hsbTransformCache = new WeakMap();

/**
 * Pure `Image565` HSB shift: opaque pixels (`alpha !== 0`) go
 * through `changeHsb565(word, h, s, b, 0)` (Pack 3 transparent key
 * `0`); transparent pixels stay word `0` / alpha `0`. Memoized per
 * source image and shift. Returns `image` unchanged when the shift
 * is `(0, 0, 0)` or `image` is not an `Image565`.
 */
export function hsbTransformImage565(/** @type {any} */ image, /** @type {any} */ h, /** @type {any} */ s, /** @type {any} */ b) {
  if (h === 0 && s === 0 && b === 0) return image;
  if (!isImage565(image)) return image;
  const key = `${h},${s},${b}`;
  let byKey = hsbTransformCache.get(image);
  if (byKey) {
    const hit = byKey.get(key);
    if (hit) return hit;
  } else {
    byKey = new Map();
    hsbTransformCache.set(image, byKey);
  }
  const count = image.words.length;
  const words = new Uint16Array(count);
  const alpha = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    if (image.alpha[i] === 0) continue;
    alpha[i] = image.alpha[i];
    words[i] = changeHsb565(image.words[i], h, s, b, 0);
  }
  const /** @type {any} */ transformed = {
    kind: 'image565', width: image.width, height: image.height, words, alpha, format: image.format,
  };
  byKey.set(key, transformed);
  return transformed;
}

/**
 * Pure `Image565` horizontal mirror: `'mirror'` flips in place
 * (`outW = W`); `'double'` keeps the original as the left half and
 * appends its H-mirror (`outW = 2 * W`). Returns `image` unchanged
 * for a non-`Image565` input or an unknown mode.
 */
export function mirrorDoubleImage565(/** @type {any} */ image, /** @type {any} */ mode) {
  if (!isImage565(image)) return image;
  if (mode !== 'mirror' && mode !== 'double') return image;
  const W = image.width;
  const H = image.height;
  const outW = mode === 'double' ? 2 * W : W;
  const words = new Uint16Array(outW * H);
  const alpha = new Uint8Array(outW * H);
  for (let y = 0; y < H; y += 1) {
    const srcRow = y * W;
    const dstRow = y * outW;
    for (let x = 0; x < outW; x += 1) {
      const sx = mode === 'double' && x < W ? x : outW - 1 - x;
      words[dstRow + x] = image.words[srcRow + sx];
      alpha[dstRow + x] = image.alpha[srcRow + sx];
    }
  }
  return {
    kind: 'image565', width: outW, height: H, words, alpha, format: image.format,
  };
}

/**
 * Pure sub-rect extract of `image` at (`cx`, `cy`) sized `sw` x `sh`:
 * in-bounds pixels copy word + alpha; out-of-bounds pixels stay
 * word `0` / alpha `0`. Returns `image` unchanged for a
 * non-`Image565` input.
 */
export function cropImage565(/** @type {any} */ image, /** @type {any} */ cx, /** @type {any} */ cy, /** @type {any} */ sw, /** @type {any} */ sh) {
  if (!isImage565(image)) return image;
  const outW = Math.max(0, sw | 0);
  const outH = Math.max(0, sh | 0);
  const words = new Uint16Array(outW * outH);
  const alpha = new Uint8Array(outW * outH);
  const x0 = cx | 0;
  const y0 = cy | 0;
  for (let oy = 0; oy < outH; oy += 1) {
    const sy = y0 + oy;
    if (sy < 0 || sy >= image.height) continue;
    const srcRow = sy * image.width;
    const dstRow = oy * outW;
    for (let ox = 0; ox < outW; ox += 1) {
      const sx = x0 + ox;
      if (sx < 0 || sx >= image.width) continue;
      words[dstRow + ox] = image.words[srcRow + sx];
      alpha[dstRow + ox] = image.alpha[srcRow + sx];
    }
  }
  return {
    kind: 'image565', width: outW, height: outH, words, alpha, format: image.format,
  };
}
