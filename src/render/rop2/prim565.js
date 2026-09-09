/**
 * Pack-2 (검은방 2) DM_* drawing primitives, byte-exact in the RGB565 domain.
 *
 * The native renders every UI rectangle, frame band, rounded box and 1-px
 * line straight into the 240x400 RGB565 framebuffer. Canvas fills in sRGB
 * bytes (globalAlpha, roundRect anti-aliasing, 8-bit colours) cannot match
 * those words, so the pack-2 painters route their primitive draws through
 * this module. Every function mirrors one guest routine of
 * libroomofprey2.arm32 and is pinned against Unicorn executions of that
 * routine (tools/rop-audit/rop2-primitives-cpu.py ->
 * tests/fixtures/rop2-parity-primitives/native-vectors.json).
 *
 * Colour words: MC_grpGetPixelFromRGB @0x77e68 (16-bit kernel arm @0x77eb8)
 * packs 0xRRGGBB as (R>>3)<<11 | (G>>2)<<5 | B>>3. The port expands a 565
 * word the way every pack-2 raster is expanded (scripts/extract_assets.py
 * palette decode, effects.js upscale5/6): bit replication
 * R8 = r5<<3 | r5>>2, G8 = g6<<2 | g6>>4, B8 = b5<<3 | b5>>2. Reading a
 * canvas pixel back is the exact inverse (R8>>3, G8>>2, B8>>3).
 *
 * Targets ("fb"): an array framebuffer ({ width, height, data: Uint16Array })
 * or a canvas 2D context through rop2Fb565(ctx). A context without pixel
 * access (headless recorders) degrades to canvas fills over the same native
 * coverage with the quantised colour; the returned status says which path
 * ran ('exact' | 'fallback').
 */

import { effectBlendTableValue } from './effects.js';

/* ------------------------------------------------------------ colour words */

/** MC_grpGetPixelFromRGB @0x77e68 (depth 16 @0x77eb8): 0xRRGGBB -> 565. */
export function rop2Pack565(rgb) {
  const v = rgb >>> 0;
  return ((((v >>> 16) & 0xff) >> 3) << 11) | ((((v >>> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3);
}

const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);

/** A 565 word expanded to the port's 8-bit channels (bit replication). */
export function rop2Expand565(word) {
  const w = word & 0xffff;
  return [up5(w >> 11), up6((w >> 5) & 0x3f), up5(w & 0x1f)];
}

/** 0xRRGGBB (number) or '#rrggbb' -> the 0xRRGGBB the native framebuffer
 *  shows for it (pack to 565, expand like every pack-2 raster). */
export function rop2Quantize888(color) {
  const [r, g, b] = rop2Expand565(rop2Pack565(rop2ColorNumber(color)));
  return (r << 16) | (g << 8) | b;
}

/** The CSS colour of a native fill colour after the 565 round trip. */
export function rop2Css565(color) {
  return `#${rop2Quantize888(color).toString(16).padStart(6, '0')}`;
}

/** '#rgb' / '#rrggbb' / 'rgb(r,g,b)' / 0xRRGGBB -> 0xRRGGBB. */
export function rop2ColorNumber(color) {
  if (typeof color === 'number' && Number.isFinite(color)) return (color >>> 0) & 0xffffff;
  if (typeof color === 'string') {
    let m = /^#([0-9a-f]{6})$/i.exec(color);
    if (m) return parseInt(m[1], 16);
    m = /^#([0-9a-f]{3})$/i.exec(color);
    if (m) return parseInt([...m[1]].map((c) => c + c).join(''), 16);
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/i.exec(color);
    if (m) return ((Number(m[1]) & 0xff) << 16) | ((Number(m[2]) & 0xff) << 8) | (Number(m[3]) & 0xff);
  }
  throw new TypeError(`rop2 prim565: unreviewed colour ${String(color)}`);
}

/** DM_FillRectAlphaRGB @0x33d64..0x33e00: a = (pct & 0xff) * 255 / 100 (the
 *  0x51eb851f magic, lsr #5), `and #0xff` — no clamp (0xff -> 138). */
export function rop2PctToAlpha(pct) {
  return Math.trunc(((pct & 0xff) * 255) / 100) & 0xff;
}

/* ------------------------------------------------------------ blend table */

let blendTable = null;
/** DM_SetBlendingTable565 @0x35094 as a flat byte table (mode*1024 +
 *  src5*32 + dst5, the index the 565 leaves build). */
function table() {
  if (!blendTable) {
    blendTable = new Uint8Array(18 * 1024);
    for (let m = 0; m < 18; m += 1) {
      for (let s = 0; s < 32; s += 1) {
        for (let d = 0; d < 32; d += 1) blendTable[m * 1024 + s * 32 + d] = effectBlendTableValue(m, s, d) & 0xff;
      }
    }
  }
  return blendTable;
}

function checkMode(mode) {
  const m = mode & 0xff;
  if (m > 17) throw new RangeError(`rop2 prim565: blend mode ${mode} outside DM_SetBlendingTable565's 18 slots`);
  return m;
}

/** DM_ProcPixelBlending @0x3319c, 565 arm @0x332fc (mode <= 0x11): the leaf
 *  DM_FillRoundRectRGB uses for its arc pixels. alpha 0xff -> the table word
 *  (green = T(top five bits) * 2, low green bit lost); else R/B lerp with
 *  a5 = alpha>>3 over 31 and green with a6 = (alpha & 0xf8)>>2 over 62. */
export function rop2ProcPixelBlending(src, dst, mode, alpha) {
  const T = table();
  const base = checkMode(mode) << 10;
  const tG = T[base + (((src & 0x7e0) >> 6) << 5) + ((dst & 0x7e0) >> 6)];
  const tB = T[base + ((src & 0x1f) << 5) + (dst & 0x1f)];
  const tR = T[base + ((src >> 11) << 5) + (dst >> 11)];
  let r = tR;
  let g = tG << 1;
  let b = tB;
  if ((alpha & 0xff) !== 0xff) {
    const a = alpha & 0xff;
    const a6 = (a & 0xf8) >> 2;
    const a5 = a >> 3;
    const inv = 31 - a5;
    g = (a6 * g + (62 - a6) * (((dst & 0x7e0) >> 6) << 1)) >> 6;
    b = (a5 * tB + inv * (dst & 0x1f)) >> 5;
    r = (a5 * tR + inv * (dst >> 11)) >> 5;
  }
  return ((b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0)) & 0xffff;
}

/* ------------------------------------------------------------ fb targets */

/** Brand of a 565 target (a plain property check would mistake a recording
 *  Proxy context — every property a function — for a target). */
const FB565 = Symbol('rop2.fb565');

/** Array framebuffer: data is a Uint16Array of width*height 565 words. */
export function rop2ArrayFb565(width, height, data = new Uint16Array(width * height)) {
  return {
    [FB565]: true, width, height, lcdW: width, lcdH: height, data, exact: true, ctx: null, ox: 0, oy: 0,
    lock() { return true; },
    get(x, y) { return data[y * width + x]; },
    set(x, y, v) { data[y * width + x] = v; },
    commit() {},
    fillOpaque(x0, y0, x1, y1, word) {
      for (let y = y0; y < y1; y += 1) data.fill(word, y * width + x0, y * width + x1);
    },
  };
}

const canReadPixels = (ctx) => typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';

/** Translation of the current canvas transform, or null when it is not a
 *  pure integer translation (putImageData ignores transforms). */
function canvasOffset(ctx) {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  if (!t) return [0, 0];
  if (t.a !== 1 || t.b !== 0 || t.c !== 0 || t.d !== 1 || !Number.isInteger(t.e) || !Number.isInteger(t.f)) return null;
  return [t.e, t.f];
}

/**
 * A canvas 2D context as a 565 target. Callers pass logical coordinates; a
 * pure integer translation is folded in (ox, oy) so every primitive clips in
 * DEVICE space against the canvas extent, like the native `_lcdG`
 * framebuffer. Without pixel access (or under a scaling transform) the
 * target is `exact: false`: primitives then paint the same native coverage
 * with canvas fills (quantised colour, globalAlpha = native alpha / 255) —
 * an audited fallback, never a pixel claim; a context without a `canvas`
 * is then unclipped (the canvas clips its own fills).
 */
export function rop2Fb565(ctx) {
  const offset = ctx ? canvasOffset(ctx) : null;
  const exact = !!ctx && canReadPixels(ctx) && offset !== null;
  const [ox, oy] = exact ? offset : [0, 0];
  const dim = (v, fallback) => (Number.isInteger(v) && v >= 0 ? v : fallback);
  const cw = dim(ctx?.canvas?.width, exact ? 240 : Infinity);
  const ch = dim(ctx?.canvas?.height, exact ? 400 : Infinity);
  let img = null; let rx = 0; let ry = 0; let rw = 0;
  return {
    // lcdW/lcdH: the _lcdG words the LCD-relative helpers read (the canvas,
    // or the 240x400 device when a recorder has no canvas).
    [FB565]: true, ctx, exact, width: cw, height: ch, lcdW: Number.isFinite(cw) ? cw : 240, lcdH: Number.isFinite(ch) ? ch : 400, ox, oy,
    /** Fetch the (clipped, device) region [x0,x1) x [y0,y1) for get/set;
     *  false when the context hands back no pixel buffer (the caller then
     *  takes the fallback for this call). */
    lock(x0, y0, x1, y1) {
      rx = x0; ry = y0; rw = x1 - x0;
      img = ctx.getImageData(x0, y0, rw, y1 - y0);
      if (!img || !img.data || img.data.length < rw * (y1 - y0) * 4) { img = null; return false; }
      return true;
    },
    get(x, y) {
      const d = img.data; const i = ((y - ry) * rw + (x - rx)) * 4;
      return ((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3);
    },
    set(x, y, v) {
      const d = img.data; const i = ((y - ry) * rw + (x - rx)) * 4;
      d[i] = up5((v >> 11) & 0x1f); d[i + 1] = up6((v >> 5) & 0x3f); d[i + 2] = up5(v & 0x1f); d[i + 3] = 255;
    },
    commit() { ctx.putImageData(img, rx, ry); img = null; },
    /** Opaque device-space fill: ctx.fillRect in logical space (exact on a
     *  1:1 canvas — no read-back needed, and recorders still see a fill). */
    fillOpaque(x0, y0, x1, y1, word) {
      canvasFill(ctx, x0 - ox, y0 - oy, x1 - x0, y1 - y0, wordCss(word), 1);
    },
  };
}

const wordCss = (word) => {
  const [r, g, b] = rop2Expand565(word);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
};

/** One canvas fill at an explicit opacity. The opacity/composite state is
 *  restored; fillStyle is left at the fill colour, like any canvas fill. */
function canvasFill(ctx, x, y, w, h, css, alpha01) {
  const prevA = ctx.globalAlpha; const prevC = ctx.globalCompositeOperation;
  ctx.globalAlpha = alpha01;
  if (prevC !== undefined) ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = css;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = prevA === undefined ? 1 : prevA;
  if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
}

const asFb = (target) => (target?.[FB565] === true ? target : rop2Fb565(target));

function worst(statuses) {
  if (statuses.includes('fallback')) return 'fallback';
  if (statuses.includes('exact')) return 'exact';
  return 'none';
}

/* ------------------------------------------------------------ clipping */

/** The DM_Fill*AlphaRGB / Blending clip (@0x33d70..0x33dd4), device space:
 *  x<0 -> w+=x, x=0; y<0 -> h+=y, y=0; then w = W-x / h = H-y when past the
 *  far edge. No negative-size normalisation (h<=0 returns, w<=0 skips every
 *  row). */
function dmClip(fb, x, y, w, h) {
  let cx = x; let cy = y; let cw = w; let chh = h;
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { chh += cy; cy = 0; }
  if (cx + cw > fb.width) cw = fb.width - cx;
  if (cy + chh > fb.height) chh = fb.height - cy;
  if (chh <= 0 || cw <= 0) return null;
  return [cx, cy, cx + cw, cy + chh];
}

/* ------------------------------------------------ device-space leaves */

/** Canvas opacity for the no-pixel-access fallback: the PERCENT itself for
 *  0..100 (the documented domain), the wrapped byte a/255 past it. */
const fallbackAlpha = (pct) => ((pct & 0xff) <= 100 ? (pct & 0xff) / 100 : rop2PctToAlpha(pct) / 255);

/** MC_grpFillRect @0x77f38 with the fg word (device space). */
function fillOpaqueDev(fb, x, y, w, h, word) {
  let cx = x; let cy = y; let cw = w; let chh = h;
  if (cw < 0) { cx += cw; cw = -cw; }
  if (chh < 0) { cy += chh; chh = -chh; }
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { chh += cy; cy = 0; }
  const x1 = Math.min(cx + cw, fb.width); const y1 = Math.min(cy + chh, fb.height);
  if (x1 <= cx || y1 <= cy) return 'none';
  // A canvas clips an opaque fill exactly like MC_grpFillRect (and
  // normalises a negative extent the same way): hand it the raw rect so a
  // recorder sees the native call.
  if (fb.ctx) canvasFill(fb.ctx, x - fb.ox, y - fb.oy, w, h, wordCss(word), 1);
  else fb.fillOpaque(cx, cy, x1, y1, word);
  return fb.exact ? 'exact' : 'fallback';
}

function fillAlphaDev(fb, x, y, w, h, pct, rgb) {
  if ((pct & 0xff) === 0) return 'none';
  const rect = dmClip(fb, x, y, w, h);
  if (!rect) {
    // Natively the clip returns without a store; a canvas fallback still
    // records the call (the canvas clips it to nothing just the same).
    if (!fb.exact && fb.ctx && w > 0 && h > 0) canvasFill(fb.ctx, x - fb.ox, y - fb.oy, w, h, rop2Css565(rgb), fallbackAlpha(pct));
    return 'none';
  }
  const a = rop2PctToAlpha(pct);
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    canvasFill(fb.ctx, x - fb.ox, y - fb.oy, w, h, rop2Css565(rgb), fallbackAlpha(pct)); // raw rect: the canvas clips the same pixels
    return 'fallback';
  }
  const inv = 255 - a;
  const sR = a * ((rgb >>> 16) & 0xff); const sG = a * ((rgb >>> 8) & 0xff); const sB = a * (rgb & 0xff);
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const p = fb.get(xx, yy);
      const r = (inv * ((p & 0xf800) >> 8) + sR) & 0xf800;
      const g = ((inv * ((p & 0x7e0) >> 3) + sG) >> 5) & 0x7e0;
      const b = ((inv * ((p << 3) & 0xff) + sB) >> 11) & 0x1f;
      fb.set(xx, yy, r | g | b);
    }
  }
  fb.commit();
  return 'exact';
}

const FALLBACK_COMPOSITE = Object.freeze({ 3: 'multiply', 4: 'screen', 1: 'darken', 2: 'lighten', 14: 'difference' });
function fallbackBlend(fb, x, y, w, h, mode, rgb, alpha) {
  const ctx = fb.ctx;
  const prevC = ctx.globalCompositeOperation;
  if (prevC !== undefined) ctx.globalCompositeOperation = FALLBACK_COMPOSITE[mode] ?? 'source-over';
  const prevA = ctx.globalAlpha;
  ctx.globalAlpha = alpha / 255;
  ctx.fillStyle = rop2Css565(rgb);
  ctx.fillRect(x - fb.ox, y - fb.oy, w, h); // raw rect: the canvas clips the same pixels
  ctx.globalAlpha = prevA === undefined ? 1 : prevA;
  if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
}

function fillBlendDev(fb, x, y, w, h, mode, alpha, rgb, lerp) {
  const rect = dmClip(fb, x, y, w, h);
  const m = checkMode(mode);
  if (!rect) {
    if (!fb.exact && fb.ctx && w > 0 && h > 0) fallbackBlend(fb, x, y, w, h, m, rgb, lerp ? alpha & 0xff : 0xff);
    return 'none';
  }
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    fallbackBlend(fb, x, y, w, h, m, rgb, lerp ? alpha & 0xff : 0xff);
    return 'fallback';
  }
  const T = table(); const base = m << 10;
  const a5 = (alpha & 0xff) >> 3; const a6 = (alpha & 0xf8) >> 2; const inv5 = 31 - a5; const inv6 = 62 - a6;
  const mix = lerp && a5 <= 30;
  const sR = base + (((rgb >>> 16) & 0xff) >> 3) * 32;
  const sG = base + (((rgb >>> 8) & 0xff) >> 3) * 32;
  const sB = base + ((rgb & 0xff) >> 3) * 32;
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const p = fb.get(xx, yy);
      const dR = p >> 11; const dG = (p & 0x7e0) >> 6; const dB = p & 0x1f;
      let r = T[sR + dR]; let g = T[sG + dG] << 1; let b = T[sB + dB];
      if (mix) {
        r = (a5 * r + inv5 * dR) >> 5;
        g = (a6 * g + inv6 * (dG << 1)) >> 6;
        b = (a5 * b + inv5 * dB) >> 5;
      }
      fb.set(xx, yy, (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0));
    }
  }
  fb.commit();
  return 'exact';
}

/* ------------------------------------------------------------ primitives */

/**
 * DM_FillRectRGB @0x36abc -> DM_SetFgColor + MC_grpFillRect @0x77f38: an
 * opaque fill of the packed colour. Negative w/h are normalised first
 * (x += w, w = -w @0x77f6c), then clipped to the framebuffer.
 */
export function dmFillRectRGB(target, x, y, w, h, color) {
  const fb = asFb(target);
  return fillOpaqueDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, rop2Pack565(rop2ColorNumber(color)));
}

/**
 * DM_FillRectAlphaRGB @0x33d14, 565 arm @0x33ecc: pct 0 draws nothing;
 * a = rop2PctToAlpha(pct); per pixel R5 = (inv*(r5<<3) + a*R8) >> 11,
 * G6 = (inv*(g6<<2) + a*G8) >> 10, B5 like R (inv = 255 - a, colour channels
 * are the raw 8-bit bytes of 0xRRGGBB).
 */
export function dmFillRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return fillAlphaDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pct, rop2ColorNumber(color));
}

/**
 * DM_FillRectBlendingRGB @0x33a68, 565 arm @0x33c48: opaque table blend,
 * R = T[s5][d5], G = T[sG5][dG6>>1] * 2, B = T[s5][d5]; same clip as the
 * alpha fill. `mode` is the DM table slot (byte).
 */
export function dmFillRectBlendingRGB(target, x, y, w, h, mode, color) {
  const fb = asFb(target);
  return fillBlendDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, 0xff, rop2ColorNumber(color), false);
}

/**
 * DM_FillRectBlendingAlphaRGB @0x34024, 565 arm @0x34270: the table blend
 * lerped by a BYTE alpha — a5 = alpha>>3 (opaque when a5 > 30, @0x34304),
 * a6 = (alpha & 0xf8)>>2; R/B = (a5*T + (31-a5)*d)>>5, G6 = (a6*2T +
 * (62-a6)*2dG5)>>6.
 */
export function dmFillRectBlendingAlphaRGB(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return fillBlendDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, alpha, rop2ColorNumber(color), true);
}

/** DM_DrawRectAlphaRGB @0x33f7c: four DM_FillRectAlphaRGB edges — top
 *  (x,y,w,1), bottom (x,y+h-1,w,1), left (x,y,1,h), right (x+w-1,y,1,h);
 *  the corners are blended twice. */
export function dmDrawRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return worst([
    dmFillRectAlphaRGB(fb, x, y, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y - 1 + h, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y, 1, h, pct, color),
    dmFillRectAlphaRGB(fb, x - 1 + w, y, 1, h, pct, color),
  ]);
}

/** DM_DrawRectBlendingAlphaRGB @0x343cc: the same four edges through
 *  DM_FillRectBlendingAlphaRGB. */
export function dmDrawRectBlendingAlphaRGB(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return worst([
    dmFillRectBlendingAlphaRGB(fb, x, y, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x, y - 1 + h, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x, y, 1, h, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x - 1 + w, y, 1, h, mode, alpha, color),
  ]);
}

/* ------------------------------------------------------------ lines */

/** __knl_line_Bresenham @0x7860c and its four octant walkers
 *  (@0x78538 X+, @0x78458 X-, @0x78384 Y+, @0x782a4 Y-): the first pixel,
 *  then one pixel per major-axis step; err starts at 2|dm| - |dM| (minus arms
 *  add instead of subtract the signed delta) and steps +2|dm| or
 *  +2|dm| - 2|dM|, moving the minor axis when err >= 0 BEFORE the step. */
function bresenham(x1, y1, x2, y2, put) {
  const dx = x2 - x1; const dy = y2 - y1;
  const adx = Math.abs(dx); const ady = Math.abs(dy);
  if (ady > adx) {
    let x = x1; let y = y1;
    const fp = Math.abs(2 * dx);
    put(x, y);
    if (dy >= 0) {
      const end = y + dy; const sb = fp - 2 * dy; let err = fp - dy;
      while (y < end) {
        if (err >= 0) { x += dx >= 0 ? 1 : -1; err += sb; } else err += fp;
        y += 1; put(x, y);
      }
    } else {
      const end = y + dy; const sb = fp - Math.abs(2 * dy); let err = fp + dy;
      while (y > end) {
        if (err >= 0) { x += dx >= 0 ? 1 : -1; err += sb; } else err += fp;
        y -= 1; put(x, y);
      }
    }
    return;
  }
  let x = x1; let y = y1;
  const fp = Math.abs(2 * dy);
  put(x, y);
  if (dx >= 0) {
    const end = x + dx; const sb = fp - 2 * dx; let err = fp - dx;
    while (x < end) {
      if (err >= 0) { y += dy >= 0 ? 1 : -1; err += sb; } else err += fp;
      x += 1; put(x, y);
    }
  } else {
    const end = x + dx; const sb = fp - Math.abs(2 * dx); let err = fp + dx;
    while (x > end) {
      if (err >= 0) { y += dy >= 0 ? 1 : -1; err += sb; } else err += fp;
      x -= 1; put(x, y);
    }
  }
}

/** MC_grpDrawLine @0x78688 in device space: MC_grpPutPixel @0x78158 drops
 *  every pixel outside the framebuffer. */
function lineDev(fb, x1, y1, x2, y2, word) {
  const bx0 = Math.max(0, Math.min(x1, x2)); const bx1 = Math.min(fb.width, Math.max(x1, x2) + 1);
  const by0 = Math.max(0, Math.min(y1, y2)); const by1 = Math.min(fb.height, Math.max(y1, y2) + 1);
  if (bx1 <= bx0 || by1 <= by0) return 'none';
  const pixels = [];
  const put = (x, y) => { if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) pixels.push(x, y); };
  bresenham(x1, y1, x2, y2, put);
  if (fb.exact && fb.lock(bx0, by0, bx1, by1)) {
    for (let i = 0; i < pixels.length; i += 2) fb.set(pixels[i], pixels[i + 1], word);
    fb.commit();
    return 'exact';
  }
  const css = wordCss(word);
  for (let i = 0; i < pixels.length; i += 2) canvasFill(fb.ctx, pixels[i] - fb.ox, pixels[i + 1] - fb.oy, 1, 1, css, 1);
  return 'fallback';
}

/** DM_DrawLineRGB @0x37d54 -> MC_grpDrawLine @0x78688 (inclusive ends). */
export function dmDrawLineRGB(target, x1, y1, x2, y2, color) {
  const fb = asFb(target);
  return lineDev(fb, (x1 | 0) + fb.ox, (y1 | 0) + fb.oy, (x2 | 0) + fb.ox, (y2 | 0) + fb.oy, rop2Pack565(rop2ColorNumber(color)));
}

/**
 * DM_DrawRectRGB @0x36a1c -> MC_grpDrawRect(x, y, w-1, h-1) @0x787a0: a
 * negative extent flips the origin (x += w-1, w = 1-w), then four inclusive
 * lines: left, right, top, bottom.
 */
export function dmDrawRectRGB(target, x, y, w, h, color) {
  const fb = asFb(target);
  const word = rop2Pack565(rop2ColorNumber(color));
  let ew = (w | 0) - 1; let eh = (h | 0) - 1; let x0 = (x | 0) + fb.ox; let y0 = (y | 0) + fb.oy;
  if (ew < 0) { x0 += ew; ew = -ew; }
  if (eh < 0) { y0 += eh; eh = -eh; }
  const x2 = x0 + ew; const y2 = y0 + eh;
  return worst([
    lineDev(fb, x0, y0, x0, y2, word),
    lineDev(fb, x2, y0, x2, y2, word),
    lineDev(fb, x0, y0, x2, y0, word),
    lineDev(fb, x0, y2, x2, y2, word),
  ]);
}

/* ------------------------------------------------------------ rounded */

/**
 * DM_FillRoundRectRGB @0x36fb8 (x, y, w, h, r, pct, colour). pct 0 draws
 * nothing. Arc pass (r > 0), row-major over j, i in [0, 2r) with
 * dx = i-r, dy = j-r and dx²+dy² < r²: column x-1+i while that is
 * <= x+r-1 (left arc incl. the centre column), else x+w-2r+i (right arc);
 * row y-1+j while <= y+r-1, else y+h-2r+j. Arc pixels are clipped to the LCD
 * and get the packed colour word — a memcpy when pct == 0xff (@0x37328),
 * else DM_ProcPixelBlending(word, dst, mode 0, a) (@0x37240), so even
 * pct 100 (a = 255) loses the low green bit there. Then three bands in the
 * ORIGINAL 0xRRGGBB: (x+r, y, w+1-2r, r), (x, y+r, w, h+1-2r),
 * (x+r, y+h+1-r, w+1-2r, r-1) via DM_FillRectRGB when pct == 0xff, else
 * DM_FillRectAlphaRGB.
 */
export function dmFillRoundRectRGB(target, x, y, w, h, r, pct, color) {
  const fb = asFb(target);
  const p = pct & 0xff;
  if (p === 0) return 'none';
  x = (x | 0) + fb.ox; y = (y | 0) + fb.oy; w |= 0; h |= 0; r |= 0;
  const a = rop2PctToAlpha(p);
  const rgb = rop2ColorNumber(color);
  const word = rop2Pack565(rgb);
  const statuses = [];
  const bandW = w + 1 - 2 * r; const bandH = h + 1 - 2 * r;
  if (r > 0) {
    const r2 = r * r;
    const pts = [];
    const leftEnd = x + r - 1; const topEnd = y + r - 1;
    for (let j = 0; j < 2 * r; j += 1) {
      const rowTop = y - 1 + j;
      const row = rowTop <= topEnd ? rowTop : y + h - 2 * r + j;
      const dy = j - r;
      for (let i = 0; i < 2 * r; i += 1) {
        const dx = i - r;
        if (dx * dx + dy * dy >= r2) continue;
        const colLeft = x - 1 + i;
        const col = colLeft <= leftEnd ? colLeft : x + w - 2 * r + i;
        if (row < 0 || col < 0 || col >= fb.width || row >= fb.height) continue;
        pts.push(col, row);
      }
    }
    if (pts.length) {
      let bx0 = Infinity; let by0 = Infinity; let bx1 = -Infinity; let by1 = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        bx0 = Math.min(bx0, pts[i]); bx1 = Math.max(bx1, pts[i] + 1);
        by0 = Math.min(by0, pts[i + 1]); by1 = Math.max(by1, pts[i + 1] + 1);
      }
      if (fb.exact && fb.lock(bx0, by0, bx1, by1)) {
        for (let i = 0; i < pts.length; i += 2) {
          const px = pts[i]; const py = pts[i + 1];
          fb.set(px, py, p === 0xff ? word : rop2ProcPixelBlending(word, fb.get(px, py), 0, a));
        }
        fb.commit();
        statuses.push('exact');
      } else {
        const css = rop2Css565(rgb);
        for (let i = 0; i < pts.length; i += 2) canvasFill(fb.ctx, pts[i] - fb.ox, pts[i + 1] - fb.oy, 1, 1, css, p === 0xff ? 1 : fallbackAlpha(p));
        statuses.push('fallback');
      }
    }
  }
  const bands = [[x + r, y, bandW, r], [x, y + r, w, bandH], [x + r, y + h + 1 - r, bandW, r - 1]];
  for (const [bx, by, bw, bh] of bands) {
    statuses.push(p === 0xff ? fillOpaqueDev(fb, bx, by, bw, bh, word) : fillAlphaDev(fb, bx, by, bw, bh, p, rgb));
  }
  return worst(statuses);
}

/* ------------------------------------------------------------ MenuFrame */

const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** MenuFrame_returnAlignXY @0x611f8 over halfword x/y: 4 -> y -= h, else
 *  2 -> y -= h>>1; then 0x10 -> x -= w>>1, else 0x20 -> x -= w. */
export function rop2MenuAlignXY(x, y, w, h, align) {
  let ax = x; let ay = y;
  if (align & 4) ay = y - h;
  else if (align & 2) ay = y - (h >> 1);
  if (align & 0x10) ax = x - (w >> 1);
  else if (align & 0x20) ax = x - w;
  return [s16(ax), s16(ay)];
}

/** The style-1 band colours of MenuFrame_drawPopupFrame_XYWH (literals
 *  @0x62778/0x6277c/0x62780 then black) and the style-2 edge (@0x62774). */
export const ROP2_POPUP_FRAME_BANDS = Object.freeze([0x898989, 0x575757, 0x292929, 0x000000, 0x292929, 0x575757, 0x898989]);
export const ROP2_POPUP_FRAME_EDGE = 0x383838;

/**
 * MenuFrame_drawPopupFrame_XYWH @0x62520 (x, y, w, h, style s8, pct):
 * style 0 -> one black DM_FillRectAlphaRGB (x, y, w, h); style 1 -> seven
 * bands y, y+1, y+2 (0x898989/0x575757/0x292929), black body (y+3, h-6),
 * then 0x292929/0x575757/0x898989 rows; any other style -> 0x383838 row,
 * black body (y+1, h-2), 0x383838 row. Every row y is s16-wrapped.
 */
export function rop2MenuFramePopupXYWH(target, x, y, w, h, style, pct) {
  const fb = asFb(target);
  const st = ((style & 0xff) << 24) >> 24;
  const f = (yy, hh, c) => dmFillRectAlphaRGB(fb, x, yy, w, hh, pct, c);
  if (st === 0) return f(y, h, 0);
  if (st === 1) {
    const body = s16(h - 6);
    const s = [f(y, 1, 0x898989), f(s16(y + 1), 1, 0x575757), f(s16(y + 2), 1, 0x292929), f(s16(y + 3), body, 0)];
    let yy = s16(y + 3 + body);
    s.push(f(yy, 1, 0x292929)); yy = s16(yy + 1);
    s.push(f(yy, 1, 0x575757)); yy = s16(yy + 1);
    s.push(f(yy, 1, 0x898989));
    return worst(s);
  }
  const body = s16(h - 2);
  return worst([f(y, 1, 0x383838), f(s16(y + 1), body, 0), f(s16(y + 1 + body), 1, 0x383838)]);
}

/** MenuFrame_drawRoundLineRect @0x627bc (x, y, w, h, line, body, pct):
 *  top (x+1, y, w-2, 1), left (x, y+1, 1, h-2), right (x+w-1, y+1, 1, h-2),
 *  bottom (x+1, y+h-1, w-2, 1) in `line`, then the body (x+1, y+1, w-2, h-2)
 *  in `body` — the four corner pixels are never touched. */
export function rop2MenuFrameRoundLineRect(target, x, y, w, h, line, body, pct) {
  const fb = asFb(target);
  return worst([
    dmFillRectAlphaRGB(fb, x + 1, y, w - 2, 1, pct, line),
    dmFillRectAlphaRGB(fb, x, y + 1, 1, h - 2, pct, line),
    dmFillRectAlphaRGB(fb, x - 1 + w, y + 1, 1, h - 2, pct, line),
    dmFillRectAlphaRGB(fb, x + 1, y - 1 + h, w - 2, 1, pct, line),
    dmFillRectAlphaRGB(fb, x + 1, y + 1, w - 2, h - 2, pct, body),
  ]);
}

/** MenuFrame_drawSelRectColor @0x62d48 (x, y, w, h, align, fill, edge, pct):
 *  after returnAlignXY — body (x+3, y, w-6, h) in `fill`, then (x, y+1, 1,
 *  h-2), (x+1, y, 2, h), (x+w-3, y, 2, h), (x+w-1, y+1, 1, h-2) in `edge`. */
export function rop2MenuFrameSelRectColor(target, x, y, w, h, align, fill, edge, pct) {
  const fb = asFb(target);
  const [ax, ay] = rop2MenuAlignXY(x, y, w, h, align);
  return worst([
    dmFillRectAlphaRGB(fb, ax + 3, ay, w - 6, h, pct, fill),
    dmFillRectAlphaRGB(fb, ax, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay, 2, h, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 3 + w, ay, 2, h, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 1 + w, ay + 1, 1, h - 2, pct, edge),
  ]);
}

/** MenuFrame_drawMenuSelRect @0x62e60 palette (literals @0x62eac..0x62eb8). */
export const ROP2_MENU_SEL_RECT = Object.freeze({
  selFill: 0x444738, selEdge: 0xe1bd76, normalFill: 0x1e2217, normalEdge: 0x505342, pct: 0x64,
});

/** MenuFrame_drawMenuSelRect @0x62e60 (x, y, w, h, align, selected byte):
 *  drawSelRectColor at PERCENT 100 with the selected/normal palette. */
export function rop2MenuFrameMenuSelRect(target, x, y, w, h, align, selected) {
  const p = ROP2_MENU_SEL_RECT;
  const sel = (selected & 0xff) !== 0;
  return rop2MenuFrameSelRectColor(target, x, y, w, h, align, sel ? p.selFill : p.normalFill, sel ? p.selEdge : p.normalEdge, p.pct);
}

/** MenuFrame_drawEdgeDrawBox @0x62c28 (x, y, w, h, align, pct, edge, fill):
 *  after returnAlignXY — (x, y+1, 1, h-2), (x+1, y, w-2, 1), (x+1, y+h-1,
 *  w-2, 1), (x+w-1, y+1, 1, h-2) in `edge`, then (x+1, y+1, w-2, h-2) in
 *  `fill`; corners untouched. */
export function rop2MenuFrameEdgeDrawBox(target, x, y, w, h, align, pct, edge, fill) {
  const fb = asFb(target);
  const [ax, ay] = rop2MenuAlignXY(x, y, w, h, align);
  return worst([
    dmFillRectAlphaRGB(fb, ax, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay, w - 2, 1, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay - 1 + h, w - 2, 1, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 1 + w, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay + 1, w - 2, h - 2, pct, fill),
  ]);
}

/** The DSC sheet shared by MenuFrame_drawItemDscBox @0x628cc (pct 0x3c) and
 *  EventMgr_drawDscBox @0x39c18 (the dialogue box): over the LCD (W, H) —
 *  sides (0, y+3, 1, H-y-3) / (W-1, ...), bottom (0, H-1, W, 1) in
 *  0x4b4d4b, rows y / y+1 / y+2 in 0x898989 / 0x575757 / 0x292929, then the
 *  body (0, y+3, W, H-y) in 0x080808 (it runs past the LCD bottom and
 *  re-blends the side and bottom edges). Rows are halfword-wrapped. */
export function rop2DscBox(target, y, pct) {
  const fb = asFb(target);
  const W = fb.lcdW; const H = fb.lcdH;
  const yy = y & 0xffff;
  const hh = s16(H - yy);
  const f = (x, ry, w, h, c) => dmFillRectAlphaRGB(fb, x, ry, w, h, pct, c);
  const s = [f(0, y + 3, 1, hh - 3, 0x4b4d4b), f(W - 1, y + 3, 1, hh - 3, 0x4b4d4b), f(0, H - 1, W, 1, 0x4b4d4b), f(0, y, W, 1, 0x898989)];
  let ry = s16(yy + 1);
  s.push(f(0, ry, W, 1, 0x575757)); ry = s16(ry + 1);
  s.push(f(0, ry, W, 1, 0x292929)); ry = s16(ry + 1);
  s.push(f(0, ry, W, hh, 0x080808));
  return worst(s);
}

/** MenuFrame_drawItemDscBox @0x628cc (y): the DSC sheet at PERCENT 0x3c. */
export function rop2MenuFrameItemDscBox(target, y) {
  return rop2DscBox(target, y, 0x3c);
}

/** EventMgr_drawDscBox @0x39c18 (y, fade): the dialogue DSC sheet at
 *  PERCENT (60 - min(fade, 60)) & 0xff (signed compare @0x39c48). */
export function rop2EventMgrDscBox(target, y, fade) {
  const f = fade | 0;
  return rop2DscBox(target, y, (0x3c - (f < 0x3c ? f : 0x3c)) & 0xff);
}

/** EventMgr_drawNameBox @0x3b674 (x, y, nameId, side, fade s8) — the tag
 *  rectangles only (the name text is the HF text layer): top = y-16; pct =
 *  (0x50 - min(fade, 0x50)) & 0xff; side != 0 -> box x = x, five rows
 *  (x, top+i, 0x34+i, 1); side 0 -> box x = W-0x39-x, rows start at x+5 and
 *  step left (right edge fixed); then the 0x39 x 0xb body at (box x, top+5),
 *  all 0x5e5f5c. Returns the box origin (the text sits at +13, +4). */
export function rop2EventMgrNameBox(target, x, y, side, fade) {
  const fb = asFb(target);
  const top = y - 16;
  const fd = ((fade & 0xff) << 24) >> 24;
  const pct = (0x50 - (fd < 0x50 ? fd : 0x50)) & 0xff;
  const bx = side ? x : fb.lcdW - 0x39 - x;
  let rx = side ? x : bx + 5;
  const s = [];
  for (let i = 0; i < 5; i += 1) {
    s.push(dmFillRectAlphaRGB(fb, rx, top + i, 0x34 + i, 1, pct, 0x5e5f5c));
    if (!side) rx -= 1;
  }
  s.push(dmFillRectAlphaRGB(fb, bx, top + 5, 0x39, 0xb, pct, 0x5e5f5c));
  return { x: bx, y: top, pct, status: worst(s) };
}

/** MenuFrame_drawSideGraBox @0x62a4c (x, y, w, h, align, pct): after
 *  returnAlignXY, columns 2/2/3 px of 0x777777/0x3f3f3f/0x0e0e0e, the w-14
 *  body in 0x080808, then 3/2/2 px of 0x0e0e0e/0x3f3f3f/0x777777 (x steps are
 *  halfword-wrapped). */
export function rop2MenuFrameSideGraBox(target, x, y, w, h, align, pct) {
  const fb = asFb(target);
  const [ax0, ay] = rop2MenuAlignXY(x, y, w, h, align);
  const cols = [[0, 2, 0x777777], [2, 2, 0x3f3f3f], [2, 3, 0x0e0e0e], [3, w - 14, 0x080808], [w - 14, 3, 0x0e0e0e], [3, 2, 0x3f3f3f], [2, 2, 0x777777]];
  let ax = ax0;
  const s = [];
  for (const [dx, cw, c] of cols) {
    ax = s16(ax + dx);
    s.push(dmFillRectAlphaRGB(fb, ax, ay, cw, h, pct, c));
  }
  return worst(s);
}

/** MenuFrame_drawScrollBar @0x62270 (x, y, count, index, h): step =
 *  idiv(h, count); thumb y = y+h-step when index == count, else
 *  y+(index-1)*step. Opaque: arrow heads in fg 0x9c9a9c ((x, y-6, 2, 1),
 *  (x-1, y-5, 4, 1), (x-2, y-4, 6, 2)), track (x, y, 2, h) 0x3c3c3c, thumb
 *  (x, ty, 2, step) 0x999999, tail heads (x-2, y+h+2, 6, 2), (x-1, y+h+4,
 *  4, 1), (x, y+h+5, 2, 1). */
export function rop2MenuFrameScrollBar(target, x, y, count, index, h) {
  const fb = asFb(target);
  const step = count === 0 ? 0 : Math.trunc(h / count);
  const end = h + y;
  const ty = index === count ? end - step : (index - 1) * step + y;
  return worst([
    dmFillRectRGB(fb, x, y - 6, 2, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x - 1, y - 5, 4, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x - 2, y - 4, 6, 2, 0x9c9a9c),
    dmFillRectRGB(fb, x, y, 2, h, 0x3c3c3c),
    dmFillRectRGB(fb, x, ty, 2, step, 0x999999),
    dmFillRectRGB(fb, x - 2, end + 2, 6, 2, 0x9c9a9c),
    dmFillRectRGB(fb, x - 1, end + 4, 4, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x, end + 5, 2, 1, 0x9c9a9c),
  ]);
}

/** MenuFrame_drawArrow @0x620a8 (x, y, dir) in fg 0x5c7949, opaque DM_FillRect
 *  rows: dir 0 / 3 -> four rows y..y+3 of width 7,5,3,1 (dir 0, x, x+1, ..)
 *  or 1,3,5,7 (dir 3, x+3, x+2, ..); dir 1 / other -> a seven-row wedge
 *  (widths 1..4 then 3..1) leaning left (dir 1, from x+3) or flush at x. */
export function rop2MenuFrameArrow(target, x, y, dir) {
  const fb = asFb(target);
  const c = 0x5c7949;
  const s = [];
  if (dir === 0 || dir === 3) {
    const baseX = dir === 3 ? s16(x + 3) : s16(x);
    const dw = dir === 3 ? 2 : -2; const dx = dir === 3 ? -1 : 1;
    let w = dir === 3 ? 1 : 7; let ox = 0;
    for (let i = 0; i < 4; i += 1) { s.push(dmFillRectRGB(fb, ox + baseX, i + y, w, 1, c)); ox += dx; w += dw; }
    return worst(s);
  }
  const x0 = dir === 1 ? s16(x + 3) : s16(x);
  const lean = dir === 1 ? -1 : 0;
  let ox = 0;
  for (let i = 0; i < 4; i += 1) { s.push(dmFillRectRGB(fb, ox + x0, i + y, i + 1, 1, c)); ox += lean; }
  const step = dir === 1 ? 1 : 0;
  let tx = dir === 1 ? s16(x + 1) : x0;
  for (let w = 3; w > 0; w -= 1) { s.push(dmFillRectRGB(fb, tx, y + 7 - w, w, 1, c)); tx += step; }
  return worst(s);
}

/** QuickMenu_drawSelRoundRect @0x6ee3c (x, y, w, h, pct s8): the round-line
 *  rect with line 0x151611 and body 0x9a9d8d (literals @0x6ee70/0x6ee74). */
export function rop2QuickMenuSelRoundRect(target, x, y, w, h, pct) {
  return rop2MenuFrameRoundLineRect(target, x, y, w, h, 0x151611, 0x9a9d8d, pct & 0xff);
}

/* ------------------------------------------------------------ mosaic */

/**
 * DM_ProdLcdMosaic @0x37920 (x, y, w, h, block) — the EventMgr_Render mosaic
 * (@0x3fd30). rw = w % block, rh = h % block; the sample offsets are
 * sx = UM_Rand(0, rw ? rw-1 : block>>2) then sy = UM_Rand(0, rh ? rh-1 :
 * block>>2) (UM_Rand @0x75ef0, inclusive — `rand(lo, hi)` is the caller's
 * stream, the session's). cols = w/block + (rw != 0), rows likewise. When a
 * remainder exists the context clip is (x, y, x+w, y+h) for the pass
 * (@0x37bc0), else the LCD. Row i, column j (565 arm @0x37bcc): the word at
 * (x+sx+j*block, y+sy+i*block) — read from the frame as it stands — fills the
 * opaque block (x+j*block, y+i*block, block, block) via DM_FillRect.
 */
export function dmProdLcdMosaic(target, x, y, w, h, block, rand) {
  const fb = asFb(target);
  if (!(block > 0)) return 'none';
  x |= 0; y |= 0; w |= 0; h |= 0; block |= 0;
  const rw = w % block; const rh = h % block;
  if (typeof rand !== 'function') throw new TypeError('rop2 prim565: mosaic needs the UM_Rand stream');
  const sx = rand(0, rw > 0 ? rw - 1 : block >> 2);
  const sy = rand(0, rh > 0 ? rh - 1 : block >> 2);
  const cols = Math.trunc(w / block) + (rw !== 0 ? 1 : 0);
  const rows = Math.trunc(h / block) + (rh !== 0 ? 1 : 0);
  const dx = x + fb.ox; const dy = y + fb.oy;
  const clip = (rw | rh) !== 0 ? [dx, dy, dx + w, dy + h] : [0, 0, fb.width, fb.height];
  const cx0 = Math.max(0, clip[0]); const cy0 = Math.max(0, clip[1]);
  const cx1 = Math.min(fb.width, clip[2]); const cy1 = Math.min(fb.height, clip[3]);
  if (cx1 <= cx0 || cy1 <= cy0 || rows <= 0 || cols <= 0) return 'none';
  if (!fb.exact || !fb.lock(cx0, cy0, cx1, cy1)) return 'none';
  // Every sample lies at or right of / below its block's origin and inside
  // the locked region (sx < block, sy < block), read before its block fills.
  const inside = (px, py) => px >= cx0 && px < cx1 && py >= cy0 && py < cy1;
  for (let i = 0; i < rows; i += 1) {
    const by = dy + i * block;
    for (let j = 0; j < cols; j += 1) {
      const bx = dx + j * block;
      const spx = bx + sx; const spy = by + sy;
      if (!inside(spx, spy)) continue; // outside the LCD/clip: the fill below is clipped away too
      const word = fb.get(spx, spy);
      for (let yy = Math.max(by, cy0); yy < Math.min(by + block, cy1); yy += 1) {
        for (let xx = Math.max(bx, cx0); xx < Math.min(bx + block, cx1); xx += 1) fb.set(xx, yy, word);
      }
    }
  }
  fb.commit();
  return 'exact';
}
