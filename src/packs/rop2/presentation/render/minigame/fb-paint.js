// @ts-check
/** minigame fb-paint — split module (see facade for the full native-source header). */
import { paintWidePartOp, effectBlendTableValue } from '../effects.js';
import { dmFillRectBlendingRGB, dmDrawRectRGB, rop2Fb565 } from '../prim565.js';
import { fbClipBounds565 } from '../../../../../platform/primitives/rgb565.js';
import { rgbHex, canReadPixels } from './shared.js';

/**
 * @typedef {Record<string, any>} MiniDrawOp
 * @typedef {Record<string, any>} MiniPlan
 * @typedef {Record<string, any>} MiniAssets
 * @typedef {Record<string, any>} MiniEnv
 * @typedef {Record<string, any>} MiniRun
 *
 * @typedef {object} EffectBlitSpec
 * @property {number} sx
 * @property {number} sy
 * @property {number} w
 * @property {number} h
 * @property {number} left
 * @property {number} top
 * @property {number} blend
 * @property {number} alpha255
 * @property {number} mirror
 * @property {number} rot
 *
 * @typedef {object} EffectBlitOptions
 * @property {number} [sx]
 * @property {number} [sy]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} left
 * @property {number} top
 * @property {number} [blend]
 * @property {number} [alpha255]
 * @property {number} [mirror]
 * @property {number} [rot]
 */


/* ------------------------------------------------ native 565 blend paths -- */

/** @type {(v: number) => number} */
const upscale5 = (v) => (v << 3) | (v >> 2);

/** @type {(v: number) => number} */
const upscale6 = (v) => (v << 2) | (v >> 4);


/** Device rect for a `ctx.fb.words` fast path: the requested rect clipped
 *  to the frame and `fb.clip`. Null when the fb is not word-addressable.
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {Record<string, any>|null} */
function wordsRect(fb, x, y, w, h) {
  if (!(fb?.words instanceof Uint16Array)) return null;
  const width = Number.isInteger(fb.width) && fb.width > 0 ? fb.width : 0;
  const height = Number.isInteger(fb.height) && fb.height > 0 ? fb.height : 0;
  if (!width || !height) return null;
  const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
  return {
    words: fb.words,
    width,
    x0: Math.max(0, Math.trunc(x), cx0),
    y0: Math.max(0, Math.trunc(y), cy0),
    x1: Math.min(width, Math.trunc(x + w), cx1),
    y1: Math.min(height, Math.trunc(y + h), cy1),
  };
}


/**
 * @param {number} w
 * @param {number} h
 * @returns {{canvas:HTMLCanvasElement, ctx:any}|null}
 */
function defaultTemp(w, h) {
  const doc = typeof document === 'undefined' ? null : document;
  if (!doc) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}


/** A (sx,sy,w,h) sub-image as its own raster for the exact rasterizer: the
 *  decoded `.px` fast path (tests / node) or a temp canvas (browser). Cached
 *  per source image so the rasterizer's decoded-pixel cache keeps hitting. */
/** @type {WeakMap<object, Map<string, any>>} */
const subImageCache = new WeakMap();

/**
 * @param {any} img
 * @param {number} sx
 * @param {number} sy
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @returns {any}
 */
function subImage(img, sx, sy, w, h, makeTemp) {
  if (sx === 0 && sy === 0 && w === img.width && h === img.height) return img;
  let perImage = subImageCache.get(img);
  if (!perImage) { perImage = new Map(); subImageCache.set(img, perImage); }
  const k = `${sx},${sy},${w},${h}`;
  if (!perImage.has(k)) perImage.set(k, cutSubImage(img, sx, sy, w, h, makeTemp));
  return perImage.get(k);
}

/**
 * @param {any} img
 * @param {number} sx
 * @param {number} sy
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @returns {any}
 */
function cutSubImage(img, sx, sy, w, h, makeTemp) {
  // Image565 source: crop straight from the words (replicate expansion +
  // per-pixel alpha) - zero temp DOM canvas.
  if (img?.words instanceof Uint16Array && img?.alpha instanceof Uint8Array) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const si = (sy + y) * img.width + (sx + x);
        const word = img.words[si] & 0xffff;
        const di = (y * w + x) * 4;
        px[di] = upscale5(word >> 11);
        px[di + 1] = upscale6((word >> 5) & 0x3f);
        px[di + 2] = upscale5(word & 0x1f);
        px[di + 3] = img.alpha[si];
      }
    }
    return { width: w, height: h, px };
  }
  if (img.px) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const si = ((sy + y) * img.width + (sx + x)) * 4;
        const di = (y * w + x) * 4;
        px[di] = img.px[si]; px[di + 1] = img.px[si + 1]; px[di + 2] = img.px[si + 2]; px[di + 3] = img.px[si + 3];
      }
    }
    return { width: w, height: h, px };
  }
  const t = makeTemp(w, h);
  if (!t) return null;
  t.ctx.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  return t.canvas;
}


/** True when the plain drawImage lane applies: blend 0 at full alpha always,
 *  otherwise only when neither exact lane exists — readable Canvas2D pixels
 *  nor a word framebuffer (the wide rasterizer then runs on `fb.words` with
 *  zero readback).
 * @param {any} ctx
 * @param {number} blend
 * @param {number} alpha255
 * @returns {boolean} */
function isPlainEffectBlit(ctx, blend, alpha255) {
  return (blend === 0 && alpha255 === 0xff)
    || (!canReadPixels(ctx) && !(ctx?.fb?.words instanceof Uint16Array));
}


/** Rotated / H-mirrored sub-branch of the plain lane (ctx already saved,
 *  globalAlpha already set): centre-anchored translate/rotate/scale, then
 *  the source sub-rect drawn centred.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @returns {void} */
function effectBlitPlainTransformed(ctx, img, o) {
  const transpose = o.rot === 90 || o.rot === 270;
  const bw = transpose ? o.h : o.w;
  const bh = transpose ? o.w : o.h;
  ctx.translate(o.left + bw / 2, o.top + bh / 2);
  if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
  if (o.mirror === 0x08) ctx.scale(-1, 1);
  ctx.drawImage(img, o.sx, o.sy, o.w, o.h, -o.w / 2, -o.h / 2, o.w, o.h);
}


/** The plain lane: whole-image fast path, else save/alpha + transformed or
 *  straight sub-rect draw under save/restore. Returns 'plain' only for
 *  blend 0 at full alpha, else 'fallback'.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @returns {string} */
function effectBlitPlain(ctx, img, o) {
  const whole = o.sx === 0 && o.sy === 0 && o.w === img.width && o.h === img.height;
  if (whole && !o.rot && o.mirror !== 0x08 && o.alpha255 === 0xff) {
    ctx.drawImage(img, o.left, o.top);
    return o.blend === 0 ? 'plain' : 'fallback';
  }
  ctx.save();
  if (o.alpha255 !== 0xff) ctx.globalAlpha = o.alpha255 / 255;
  if (o.rot || o.mirror === 0x08) effectBlitPlainTransformed(ctx, img, o);
  else ctx.drawImage(img, o.sx, o.sy, o.w, o.h, o.left, o.top, o.w, o.h);
  ctx.restore();
  return o.blend === 0 && o.alpha255 === 0xff ? 'plain' : 'fallback';
}


/** The exact lane: the sub-image through the wide 565 rasterizer, falling
 *  back to a straight drawImage when no sub-image can be cut.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitSpec} o
 * @param {any} makeTemp
 * @returns {string} */
function effectBlitWide(ctx, img, o, makeTemp) {
  const src = subImage(img, o.sx, o.sy, o.w, o.h, makeTemp);
  if (!src) { ctx.drawImage(img, o.sx, o.sy, o.w, o.h, o.left, o.top, o.w, o.h); return 'fallback'; }
  const transpose = o.rot === 90 || o.rot === 270;
  paintWidePartOp(ctx, {
    left: o.left, top: o.top, boxW: transpose ? o.h : o.w, boxH: transpose ? o.w : o.h,
    scale: o.blend, alpha255: o.alpha255, angle: o.rot, mode: o.mirror, effectParams: {}, child: 0,
  }, src, makeTemp, 'minigame');
  return 'exact';
}


/** GM_DrawEffect/GM_DrawEffectClip 0x4bee8/0x4bcc0 with a NONZERO blend byte
 *  (or alpha < 255) take GM_DrawImageBlendingRotateClip → the 565 blending
 *  leaf (DM table mode·1024+src5·32+dst5, alpha lerp, colour-0 skip) — the
 *  same leaf the room's wide sprite parts use, so this reuses that exact
 *  rasterizer (effects.js paintWidePartOp). blend 0 + alpha 255 is the plain
 *  GM_DrawImageRotateClip copy (a drawImage). `box` is the anchored top-left.
 *  Returns 'exact' | 'plain' | 'fallback'.
 * @param {any} ctx
 * @param {any} img
 * @param {EffectBlitOptions} o
 * @param {any} [makeTemp]
 * @returns {string} */
export function effectBlit(ctx, img, { sx = 0, sy = 0, w = img.width, h = img.height, left, top, blend = 0, alpha255 = 0xff, mirror = 0x10, rot = 0 }, makeTemp = defaultTemp) {
  const o = { sx, sy, w, h, left, top, blend, alpha255, mirror, rot };
  if (isPlainEffectBlit(ctx, blend, alpha255)) return effectBlitPlain(ctx, img, o);
  return effectBlitWide(ctx, img, o, makeTemp);
}


/* DM_FillRectBlendingRGB @0x33a68 (565 arm 0x33c48..0x33d04): per pixel,
 *  T = DM table[mode·1024 + src5·32 + dst5] for R, B and the TOP five green
 *  bits (`and r5,r1,#0x7e0 / lsr #6`), stored R<<11 | (T_G<<6)&0x7e0 | T_B —
 *  opaque, no alpha slot. Clipped to the canvas like the native. */
/** `fillRectBlend` straight on `fb.words`: identical table math to the
 *  Canvas2D loop below (the dst fields are the exact inverse of its expanded
 *  byte reads), clipped to the frame and `fb.clip`. False when the fb is not
 *  word-addressable (the caller keeps its other lanes).
 * @param {any} fb
 * @param {{x:number, y:number, w:number, h:number}} rect
 * @param {number} mode
 * @param {number} rgb
 * @returns {boolean} */
function fillRectBlendWords(fb, rect, mode, rgb) {
  const r = wordsRect(fb, rect.x, rect.y, rect.w, rect.h);
  if (!r) return false;
  const sR = ((rgb >> 16) & 0xff) >> 3; const sG = ((rgb >> 8) & 0xff) >> 3; const sB = (rgb & 0xff) >> 3;
  for (let yy = r.y0; yy < r.y1; yy += 1) {
    let p = yy * r.width + r.x0;
    for (let xx = r.x0; xx < r.x1; xx += 1, p += 1) {
      const word = r.words[p];
      const tR = /** @type {number} */ (effectBlendTableValue(mode, sR, word >> 11));
      const tG = /** @type {number} */ (effectBlendTableValue(mode, sG, ((word >> 5) & 0x3f) >> 1));
      const tB = /** @type {number} */ (effectBlendTableValue(mode, sB, word & 0x1f));
      const g6 = ((tG << 6) & 0x7e0) >> 5;
      r.words[p] = (((tR & 0x1f) << 11) | (g6 << 5) | (tB & 0x1f)) & 0xffff;
    }
  }
  return true;
}


/**
 * @param {any} ctx
 * @param {{x:number, y:number, w:number, h:number}} rect
 * @param {number} mode
 * @param {number} rgb
 * @returns {string}
 */
export function fillRectBlend(ctx, rect, mode, rgb) {
  const { x, y, w, h } = rect;
  if (ctx?.fb?.words instanceof Uint16Array && mode >= 0 && mode <= 17
    && fillRectBlendWords(ctx.fb, rect, mode, rgb)) {
    return 'exact';
  }
  if (canReadPixels(ctx) && rop2Fb565(ctx).exact && mode >= 0 && mode <= 17) {
    dmFillRectBlendingRGB(ctx, x, y, w, h, mode, rgb >>> 0); // prim565: pinned to the Unicorn vectors
    return 'exact';
  }
  if (!canReadPixels(ctx)) {
    ctx.save();
    ctx.globalCompositeOperation = mode === 3 ? 'multiply' : mode === 4 ? 'screen' : 'source-over';
    ctx.fillStyle = rgbHex(rgb); ctx.fillRect(x, y, w, h);
    ctx.restore();
    return 'fallback';
  }
  const cw = ctx.canvas?.width ?? Infinity; const ch = ctx.canvas?.height ?? Infinity;
  const x0 = Math.max(0, x); const y0 = Math.max(0, y);
  const x1 = Math.min(cw, x + w); const y1 = Math.min(ch, y + h);
  if (x1 <= x0 || y1 <= y0) return 'exact';
  const sR = ((rgb >> 16) & 0xff) >> 3; const sG = ((rgb >> 8) & 0xff) >> 3; const sB = (rgb & 0xff) >> 3;
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const tR = /** @type {number} */ (effectBlendTableValue(mode, sR, d[i] >> 3));
    const tG = /** @type {number} */ (effectBlendTableValue(mode, sG, d[i + 1] >> 3));
    const tB = /** @type {number} */ (effectBlendTableValue(mode, sB, d[i + 2] >> 3));
    d[i] = upscale5(tR & 0x1f);
    d[i + 1] = upscale6(((tG << 6) & 0x7e0) >> 5);
    d[i + 2] = upscale5(tB & 0x1f);
    d[i + 3] = 255;
  }
  ctx.putImageData(img, x0, y0);
  return 'exact';
}


/** DM_DrawRectRGB 0x36a1c → MC_grpDrawRect(x, y, w−1, h−1) 0x787a0: four
 *  1-px Bresenham lines covering exactly the w×h box border (prim565).
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} rgb
 * @returns {void} */
export function strokeRectNative(ctx, x, y, w, h, rgb) {
  dmDrawRectRGB(ctx, x, y, w, h, rgb >>> 0);
}
