// @ts-check
/**
 * Canonical RGB565 colour, framebuffer, 18-mode blending, and HSB565 primitives
 * (`E5` §2.3, `E10` §2.2 `DUP-08`).
 *
 * Explicitly parameterizes every verified native divergence (`FF-08`):
 * - Mode 5 colour dodge divisor: Pack 2 uses `32 - s`, Packs 3–4 use `31 - s`.
 * - Alpha-0 handling in blending fills: Pack 2 runs opaque table blend;
 *   Packs 3–4 treat alpha-0 as a no-op (`zeroAlphaNoop: true`).
 * - Alpha domain: Packs 2–3 percent (`0..100` wrapping via `pctToAlphaByte`)
 *   vs Pack 4 raw 8-bit ARGB alpha (`0..255`).
 */

const FB565_BRAND = Symbol('platform.fb565');

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/** @param {number} v @returns {number} */
const up5 = (v) => UP5[v & 0x1f];
/** @param {number} v @returns {number} */
const up6 = (v) => UP6[v & 0x3f];
/** @param {number} v @returns {number} */
const clamp31 = (v) => (v < 0 ? 0 : v > 31 ? 31 : v);
/** @param {number} a @param {number} b @returns {number} */
const idiv = (a, b) => Math.trunc(a / b);

/**
 * @typedef {object} CanvasTransformLike
 * @property {number} a
 * @property {number} b
 * @property {number} c
 * @property {number} d
 * @property {number} e
 * @property {number} f
 * @typedef {object} Canvas2dLike
 * @property {number} [globalAlpha]
 * @property {string} [globalCompositeOperation]
 * @property {unknown} [fillStyle]
 * @property {(x: number, y: number, w: number, h: number) => void} fillRect
 * @property {{ width: number, height: number }} [canvas]
 * @property {(x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray }} getImageData
 * @property {(img: { data: Uint8ClampedArray }, x: number, y: number) => void} putImageData
 * @property {() => CanvasTransformLike} [getTransform]
 * @property {{ words?: unknown, width?: number, height?: number, markDirty?: () => void, clip?: unknown }} [fb]
 */

/* ------------------------------------------------------------ colour words */

/**
 * Pack 8-bit `(r, g, b)` channels to RGB565 (`MC_grpGetPixelFromRGB`).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function pack565Rgb(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
}

/**
 * Pack `0xRRGGBB` integer to RGB565 (`MC_grpGetPixelFromRGB`).
 * @param {number} rgb
 * @returns {number}
 */
export function pack565(rgb) {
  const v = rgb >>> 0;
  return ((((v >>> 16) & 0xff) >> 3) << 11) | ((((v >>> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3);
}

/**
 * Expand a 565 word to `[r8, g8, b8]` via native bit replication.
 * @param {number} word
 * @returns {[number, number, number]}
 */
export function expand565(word) {
  const w = word & 0xffff;
  return [up5(w >> 11), up6((w >> 5) & 0x3f), up5(w & 0x1f)];
}

/**
 * Parse `#rgb`, `#rrggbb`, `rgb(r,g,b)`, or `0xRRGGBB` number -> `0xRRGGBB`.
 * @param {number | string} color
 * @returns {number}
 */
export function colorNumber(color) {
  if (typeof color === 'number' && Number.isFinite(color)) return (color >>> 0) & 0xffffff;
  if (typeof color === 'string') {
    let m = /^#([0-9a-f]{6})$/i.exec(color);
    if (m) return Number.parseInt(m[1], 16);
    m = /^#([0-9a-f]{3})$/i.exec(color);
    if (m) return Number.parseInt([...m[1]].map((c) => c + c).join(''), 16);
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/i.exec(color);
    if (m) return ((Number(m[1]) & 0xff) << 16) | ((Number(m[2]) & 0xff) << 8) | (Number(m[3]) & 0xff);
  }
  throw new TypeError(`rgb565: unreviewed colour ${String(color)}`);
}

/**
 * Quantize `0xRRGGBB` or CSS colour through RGB565 round-trip -> `0xRRGGBB`.
 * @param {number | string} color
 * @returns {number}
 */
export function quantize888(color) {
  const [r, g, b] = expand565(pack565(colorNumber(color)));
  return (r << 16) | (g << 8) | b;
}

/**
 * Expand a 565 word directly to `#rrggbb`.
 * @param {number} word
 * @returns {string}
 */
export function wordToCss565(word) {
  const [r, g, b] = expand565(word);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * Quantized `#rrggbb` CSS colour after RGB565 round-trip.
 * @param {number | string} color
 * @returns {string}
 */
export function css565(color) {
  return `#${quantize888(color).toString(16).padStart(6, '0')}`;
}

/**
 * Packs 2–3 percent-domain conversion (`DM_FillRectAlphaRGB`):
 * `trunc((pct & 0xff) * 255 / 100) & 0xff` (unclamped wrapping byte).
 */
/** @param {number} pct @returns {number} */
export function pctToAlphaByte(pct) {
  return Math.trunc(((pct & 0xff) * 255) / 100) & 0xff;
}

/* ----------------------------------------------------- 18-mode blend table */

/** @param {number} s @param {number} d @returns {number} */
function blendMode12(s, d) {
  if (2 * s - 31 > d) return (2 * s - 31) & 0xff;
  if (2 * s >= d) return d;
  return 2 * s > 31 ? 31 : 2 * s;
}

/** @type {ReadonlyArray<((s: number, d: number) => number) | null>} */
const BLEND_MODES_COMMON = Object.freeze([
  (s) => s,
  (s, d) => (s <= d ? s : d),
  (s, d) => (s >= d ? s : d),
  (s, d) => idiv(s * d, 31),
  (s, d) => 31 - idiv((31 - s) * (31 - d), 31),
  null, // mode 5 parameterized by mode5Divisor (FF-08)
  (s, d) => {
    const q = idiv(961 - 31 * d, -(s + 1)) + 31;
    return q < 0 ? 0 : q & 0xff;
  },
  (s, d) => Math.min(s + d, 31),
  (s, d) => Math.max(s + d - 31, 0),
  (s, d) => clamp31(2 * s - 31 + d),
  (s, d) => (d <= 16 ? ((s * d) >> 4) & 0xff : (31 - (((31 - s) * (31 - d)) >> 4)) & 0xff),
  (s, d) => (s <= 16 ? ((s * d) >> 4) & 0xff : (31 - (((31 - s) * (31 - d)) >> 4)) & 0xff),
  blendMode12,
  (s, d) => (s + d < 31 ? 0 : 31),
  (s, d) => Math.abs(s - d),
  (s, d) => clamp31(s + d - ((s * d) >> 4)),
  () => 0,
  (s) => 31 - s,
]);

/** @param {number} mode @param {number} s @param {number} d @param {number} mode5Divisor @returns {number} */
function evalBlendCell(mode, s, d, mode5Divisor) {
  if (mode === 5) {
    if (mode5Divisor === 32) return Math.min(idiv(31 * d, 32 - s), 31);
    const q = s === 31 ? 31 * d : idiv(31 * d, 31 - s);
    return q > 31 ? 31 : q;
  }
  return (/** @type {(s: number, d: number) => number} */ (BLEND_MODES_COMMON[mode]))(s, d);
}

/** @param {number} mode5Divisor @returns {Uint8Array} */
function buildBlendTable565(mode5Divisor) {
  const table = new Uint8Array(18 * 1024);
  for (let m = 0; m < 18; m += 1) {
    const base = m * 1024;
    for (let s = 0; s < 32; s += 1) {
      const row = base + s * 32;
      for (let d = 0; d < 32; d += 1) {
        table[row + d] = evalBlendCell(m, s, d, mode5Divisor) & 0xff;
      }
    }
  }
  return table;
}

const BLEND_TABLE_31 = buildBlendTable565(31);
const BLEND_TABLE_32 = buildBlendTable565(32);

/**
 * Return the precomputed static flat `18 * 1024` RGB565 blend LUT (`mode5Divisor` 31 or 32).
 * @param {number} [mode5Divisor]
 * @returns {Uint8Array}
 */
export function getBlendTable565(mode5Divisor = 31) {
  return mode5Divisor === 32 ? BLEND_TABLE_32 : BLEND_TABLE_31;
}

/**
 * Evaluate one 5-bit channel blend table cell `T(mode, s5, d5)`.
 * Returns `null` when `mode` is outside `0..17`.
 * @param {number} mode
 * @param {number} s
 * @param {number} d
 * @param {{ mode5Divisor?: 31 | 32 }} [options]
 * @returns {number | null}
 */
export function blendTableValue565(mode, s, d, options = {}) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 17) return null;
  const divisor = options.mode5Divisor ?? 31;
  if ((s & 0x1f) === s && (d & 0x1f) === d) {
    return (divisor === 32 ? BLEND_TABLE_32 : BLEND_TABLE_31)[(mode << 10) | (s << 5) | d];
  }
  return evalBlendCell(mode, s, d, divisor);
}

/**
 * Build a fresh flat `18 * 1024` RGB565 blend LUT (`mode * 1024 + s * 32 + d`).
 * @param {{ mode5Divisor?: 31 | 32 }} [options]
 * @returns {Uint8Array}
 */
export function createBlendTable565(options = {}) {
  return getBlendTable565(options.mode5Divisor ?? 31).slice();
}

/**
 * Blend two RGB565 pixels using a prebuilt 18x1024 blend LUT (`DM_ProcPixelBlending`
 * / `GrpMgr::ProcPixelBlending`).
 * @param {number} src
 * @param {number} dst
 * @param {number} mode
 * @param {number} alpha
 * @param {{ zeroAlphaNoop?: boolean, table?: Uint8Array, mode5Divisor?: 31 | 32 }} [options]
 * @returns {number}
 */
export function procPixelBlending565(src, dst, mode, alpha, options = {}) {
  const m = mode & 0xff;
  if (m > 17) throw new RangeError(`rgb565: blend mode ${mode} outside 0..17`);
  const a = alpha & 0xff;
  if (options.zeroAlphaNoop && a === 0) return dst & 0xffff;
  const table = options.table ?? getBlendTable565(options.mode5Divisor ?? 31);
  const base = m << 10;
  const tG = table[base + (((src & 0x7e0) >> 6) << 5) + ((dst & 0x7e0) >> 6)];
  const tB = table[base + ((src & 0x1f) << 5) + (dst & 0x1f)];
  const tR = table[base + ((src >> 11) << 5) + (dst >> 11)];
  let r = tR;
  let g = tG << 1;
  let b = tB;
  if (a !== 0xff) {
    const a6 = (a & 0xf8) >> 2;
    const a5 = a >> 3;
    const inv = 31 - a5;
    g = (a6 * g + (62 - a6) * (((dst & 0x7e0) >> 6) << 1)) >> 6;
    b = (a5 * tB + inv * (dst & 0x1f)) >> 5;
    r = (a5 * tR + inv * (dst >> 11)) >> 5;
  }
  return ((b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0)) & 0xffff;
}

/* ----------------------------------------------------- clipping & surfaces */

/**
 * Device-space rectangle clip (no negative-size normalization); returns `[x0, y0, x1, y1] | null`.
 * @param {number} width
 * @param {number} height
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {[number, number, number, number] | null}
 */
export function clipRect565(width, height, x, y, w, h) {
  let cx = x;
  let cy = y;
  let cw = w;
  let ch = h;
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { ch += cy; cy = 0; }
  if (cx + cw > width) cw = width - cx;
  if (cy + ch > height) ch = height - cy;
  if (ch <= 0 || cw <= 0) return null;
  return [cx, cy, cx + cw, cy + ch];
}

/**
 * Audited fallback fill on contexts without pixel readback.
 * @param {Canvas2dLike} ctx
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {string} css
 * @param {number} alpha01
 * @param {string} [composite]
 * @returns {void}
 */
export function canvasFillRectFallback(ctx, rect, css, alpha01, composite = 'source-over') {
  const prevA = ctx.globalAlpha;
  const prevC = ctx.globalCompositeOperation;
  ctx.globalAlpha = alpha01;
  if (prevC !== undefined) ctx.globalCompositeOperation = composite;
  ctx.fillStyle = css;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.globalAlpha = prevA === undefined ? 1 : prevA;
  if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
}

/** @param {unknown} target @returns {boolean} */
export function isFb565(target) {
  if (!target || typeof target !== 'object') return false;
  const t = /** @type {Record<string | symbol, any>} */ (target);
  if (t[FB565_BRAND] === true) return true;
  return typeof t.exact === 'boolean'
    && typeof t.lock === 'function'
    && typeof t.get === 'function'
    && typeof t.set === 'function'
    && typeof t.commit === 'function'
    && typeof t.fillOpaque === 'function';
}

/**
 * Array-backed RGB565 framebuffer (`Uint16Array`).
 * @param {number} width
 * @param {number} height
 * @param {Uint16Array} [data]
 */
export function createArrayFb565(width, height, data = new Uint16Array(width * height)) {
  return {
    [FB565_BRAND]: true,
    width,
    height,
    lcdW: width,
    lcdH: height,
    data,
    exact: true,
    ctx: null,
    ox: 0,
    oy: 0,
    lock() { return true; },
    /** @param {number} x @param {number} y @returns {number} */
    get(x, y) { return data[y * width + x]; },
    /** @param {number} x @param {number} y @param {number} v @returns {void} */
    set(x, y, v) { data[y * width + x] = v; },
    commit() {},
    /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} word @returns {void} */
    fillOpaque(x0, y0, x1, y1, word) {
      for (let y = y0; y < y1; y += 1) data.fill(word, y * width + x0, y * width + x1);
    },
  };
}

/**
 * Resolve `fb.clip` (`Fb565` `{x, y, w, h}`, `{x0, y0, x1, y1}`, or
 * `[x0, y0, x1, y1]`) to clamped device bounds `[x0, y0, x1, y1]`; a
 * missing or invalid clip resolves to `[0, 0, fb.width, fb.height]`.
 */
/**
 * @param {{ width: number, height: number, clip?: unknown }} fb
 * @returns {[number, number, number, number]}
 */
export function fbClipBounds565(fb) {
  const width = fb?.width;
  const height = fb?.height;
  /** @type {[number, number, number, number]} */
  const full = [0, 0, width, height];
  const clip = fb?.clip;
  if (!clip || !Number.isFinite(width) || !Number.isFinite(height)) return full;
  const clipObj = /** @type {{ x?: number, y?: number, w?: number, h?: number, x0?: number, y0?: number, x1?: number, y1?: number }} */ (clip);
  /** @type {number | undefined} */
  let x0;
  /** @type {number | undefined} */
  let y0;
  /** @type {number | undefined} */
  let x1;
  /** @type {number | undefined} */
  let y1;
  if (Array.isArray(clip)) {
    [x0, y0, x1, y1] = clip;
  } else if (clipObj.x1 !== undefined || clipObj.y1 !== undefined) {
    x0 = clipObj.x0 ?? clipObj.x;
    y0 = clipObj.y0 ?? clipObj.y;
    x1 = clipObj.x1;
    y1 = clipObj.y1;
  } else {
    x0 = clipObj.x;
    y0 = clipObj.y;
    x1 = (/** @type {number} */ (clipObj.x)) + (/** @type {number} */ (clipObj.w));
    y1 = (/** @type {number} */ (clipObj.y)) + (/** @type {number} */ (clipObj.h));
  }
  if (![x0, y0, x1, y1].every((v) => Number.isFinite(v))) return full;
  return [
    Math.max(0, Math.trunc(/** @type {number} */ (x0))),
    Math.max(0, Math.trunc(/** @type {number} */ (y0))),
    Math.min(width, Math.trunc(/** @type {number} */ (x1))),
    Math.min(height, Math.trunc(/** @type {number} */ (y1))),
  ];
}

/** @param {Canvas2dLike} ctx @returns {[number, number] | null} */
function readCanvasOffset(ctx) {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  if (!t) return [0, 0];
  if (t.a !== 1 || t.b !== 0 || t.c !== 0 || t.d !== 1 || !Number.isInteger(t.e) || !Number.isInteger(t.f)) {
    return null;
  }
  return [t.e, t.f];
}

/**
 * Direct-`Uint16Array` adapter over `ctx.fb.words` (Fb565 context shim):
 * reads/writes land straight on the framebuffer words with zero
 * `getImageData`/`putImageData` traffic. `set`/`fillOpaque` honour the
 * live `fb.clip`; out-of-clip and out-of-frame writes are skipped.
 */
/**
 * @param {Canvas2dLike} ctx
 * @param {{ words: Uint16Array, width: number, height: number, markDirty?: () => void, clip?: unknown }} fb
 * @param {[number, number]} offset
 */
function createDirectFb565Adapter(ctx, fb, offset) {
  const words = fb.words;
  const width = Number.isInteger(fb.width) && fb.width >= 0 ? fb.width : (ctx?.canvas?.width ?? 0);
  const height = Number.isInteger(fb.height) && fb.height >= 0 ? fb.height : (ctx?.canvas?.height ?? 0);
  return {
    [FB565_BRAND]: true,
    exact: true,
    ctx,
    ox: offset[0],
    oy: offset[1],
    width,
    height,
    lcdW: width,
    lcdH: height,
    data: words,
    lock() { return true; },
    /** @param {number} x @param {number} y @returns {number} */
    get(x, y) {
      if (x < 0 || y < 0 || x >= width || y >= height) return 0;
      return words[y * width + x];
    },
    /** @param {number} x @param {number} y @param {number} v @returns {void} */
    set(x, y, v) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
      if (x < cx0 || x >= cx1 || y < cy0 || y >= cy1) return;
      words[y * width + x] = v;
    },
    commit() { fb.markDirty?.(); },
    /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} word @returns {void} */
    fillOpaque(x0, y0, x1, y1, word) {
      const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
      const ix0 = Math.max(x0, cx0, 0);
      const iy0 = Math.max(y0, cy0, 0);
      const ix1 = Math.min(x1, cx1, width);
      const iy1 = Math.min(y1, cy1, height);
      if (ix1 <= ix0 || iy1 <= iy0) return;
      const value = word & 0xffff;
      for (let y = iy0; y < iy1; y += 1) words.fill(value, y * width + ix0, y * width + ix1);
      fb.markDirty?.();
    },
    beginBatch() { return true; },
    endBatch() {},
    isBatchLocked() { return false; },
  };
}

/** @param {Canvas2dLike} ctx */
function directFb565Adapter(ctx) {
  const fb = ctx?.fb;
  if (!(fb?.words instanceof Uint16Array)) return null;
  const offset = readCanvasOffset(ctx);
  if (offset === null) return null;
  return createDirectFb565Adapter(ctx, /** @type {{ words: Uint16Array, width: number, height: number, markDirty?: () => void, clip?: unknown }} */ (fb), offset);
}

/**
 * Canvas2D-backed RGB565 framebuffer adapter with single-lock batching and graceful fallback.
 * @param {Canvas2dLike} ctx
 * @param {{ defaultW?: number, defaultH?: number }} [options]
 */
export function createCanvasFb565(ctx, { defaultW = 240, defaultH = 400 } = {}) {
  const direct = directFb565Adapter(ctx); if (direct) return direct;
  const canRead = typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';
  const offset = ctx ? readCanvasOffset(ctx) : null;
  const exact = !!ctx && canRead && offset !== null;
  const [ox, oy] = exact ? /** @type {[number, number]} */ (offset) : [0, 0];
  /** @param {unknown} v @param {number} fallback @returns {number} */
  const dim = (v, fallback) => (Number.isInteger(v) && /** @type {number} */ (v) >= 0 ? /** @type {number} */ (v) : fallback);
  const cw = dim(ctx?.canvas?.width, exact ? defaultW : Infinity);
  const ch = dim(ctx?.canvas?.height, exact ? defaultH : Infinity);
  /** @type {{ data: Uint8ClampedArray } | null} */
  let img = null;
  let rx = 0, ry = 0, rw = 0, rh = 0;
  let batchDepth = 0;

  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @returns {boolean} */
  function acquire(x0, y0, x1, y1) {
    rx = x0;
    ry = y0;
    rw = x1 - x0;
    rh = y1 - y0;
    img = ctx.getImageData(x0, y0, rw, rh);
    if (!img || !img.data || img.data.length < rw * rh * 4) {
      img = null;
      return false;
    }
    return true;
  }

  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @returns {boolean} */
  function ensureBatchBounds(x0, y0, x1, y1) {
    if (img && x0 >= rx && y0 >= ry && x1 <= rx + rw && y1 <= ry + rh) return true;
    if (img) {
      ctx.putImageData(img, rx, ry);
      const ux0 = Math.min(rx, x0);
      const uy0 = Math.min(ry, y0);
      const ux1 = Math.max(rx + rw, x1);
      const uy1 = Math.max(ry + rh, y1);
      img = null;
      return acquire(ux0, uy0, ux1, uy1);
    }
    return acquire(x0, y0, x1, y1);
  }

  return {
    [FB565_BRAND]: true,
    ctx,
    exact,
    width: cw,
    height: ch,
    lcdW: Number.isFinite(cw) ? cw : defaultW,
    lcdH: Number.isFinite(ch) ? ch : defaultH,
    ox,
    oy,
    isBatchLocked() {
      return batchDepth > 0 && img !== null;
    },
    /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @returns {boolean} */
    beginBatch(x0, y0, x1, y1) {
      if (!exact) return false;
      const cx0 = Math.max(0, x0 | 0);
      const cy0 = Math.max(0, y0 | 0);
      const cx1 = Math.min(cw, x1 | 0);
      const cy1 = Math.min(ch, y1 | 0);
      if (cx1 <= cx0 || cy1 <= cy0) return false;
      if (!ensureBatchBounds(cx0, cy0, cx1, cy1)) return false;
      batchDepth += 1;
      return true;
    },
    endBatch() {
      if (batchDepth <= 0) return;
      batchDepth -= 1;
      if (batchDepth === 0 && img) {
        ctx.putImageData(img, rx, ry);
        img = null;
      }
    },
    /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @returns {boolean} */
    lock(x0, y0, x1, y1) {
      if (batchDepth > 0) return ensureBatchBounds(x0, y0, x1, y1);
      return acquire(x0, y0, x1, y1);
    },
    /** @param {number} x @param {number} y @returns {number} */
    get(x, y) {
      const d = (/** @type {{ data: Uint8ClampedArray }} */ (img)).data;
      const i = ((y - ry) * rw + (x - rx)) * 4;
      return ((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3);
    },
    /** @param {number} x @param {number} y @param {number} v @returns {void} */
    set(x, y, v) {
      const d = (/** @type {{ data: Uint8ClampedArray }} */ (img)).data;
      const i = ((y - ry) * rw + (x - rx)) * 4;
      d[i] = UP5[(v >> 11) & 0x1f];
      d[i + 1] = UP6[(v >> 5) & 0x3f];
      d[i + 2] = UP5[v & 0x1f];
      d[i + 3] = 255;
    },
    commit() {
      if (batchDepth > 0) return;
      ctx.putImageData(/** @type {{ data: Uint8ClampedArray }} */ (img), rx, ry);
      img = null;
    },
    /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} word @returns {void} */
    fillOpaque(x0, y0, x1, y1, word) {
      if (batchDepth > 0 && ensureBatchBounds(x0, y0, x1, y1)) {
        const d = (/** @type {{ data: Uint8ClampedArray }} */ (img)).data;
        const r = UP5[(word >> 11) & 0x1f];
        const g = UP6[(word >> 5) & 0x3f];
        const b = UP5[word & 0x1f];
        for (let y = y0; y < y1; y += 1) {
          let i = ((y - ry) * rw + (x0 - rx)) * 4;
          for (let x = x0; x < x1; x += 1) {
            d[i] = r;
            d[i + 1] = g;
            d[i + 2] = b;
            d[i + 3] = 255;
            i += 4;
          }
        }
        return;
      }
      canvasFillRectFallback(
        ctx,
        { x: x0 - ox, y: y0 - oy, w: x1 - x0, h: y1 - y0 },
        wordToCss565(word),
        1,
      );
    },
  };
}

/**
 * Run `fn(fb)` inside one shared `getImageData`/`putImageData` lock when `fb` supports batching.
 * @template T
 * @param {{ exact: boolean, beginBatch?: (x0: number, y0: number, x1: number, y1: number) => boolean, endBatch?: () => void } | null | undefined} fb
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {(fb: any) => T} fn
 * @returns {T}
 */
export function withFb565Batch(fb, x0, y0, x1, y1, fn) {
  if (!fb || !fb.exact || typeof fb.beginBatch !== 'function') return fn(fb);
  const locked = fb.beginBatch(x0, y0, x1, y1);
  if (!locked) return fn(fb);
  try {
    return fn(fb);
  } finally {
    (/** @type {() => void} */ (fb.endBatch))();
  }
}

/* ------------------------------------------------------------------ HSB565 */

/**
 * Native `DM_ConvertRGBtoHSB` / `ConvertRGBtoHSB` (integer C truncation).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {{ h: number, s: number, v: number }}
 */
export function rgbToHsb(r, g, b) {
  const R = idiv(r * 100, 255);
  const G = idiv(g * 100, 255);
  const B = idiv(b * 100, 255);
  let max = R >= G ? R : G;
  if (max < B) max = B;
  const out = { h: 0, s: 0, v: 0 };
  if (max <= 0) return out;
  let min = R < G ? R : G;
  if (min >= B) min = B;
  const d = max - min;
  if (R === max) {
    const base = d === 0 ? 0 : idiv((G - B) * 60, d);
    out.h = G < B ? base + 360 : base;
  } else if (G === max) {
    out.h = d === 0 ? 120 : idiv((B - R) * 60, d) + 120;
  } else {
    out.h = d === 0 ? 240 : idiv((R - G) * 60, d) + 240;
  }
  out.s = idiv(-100 * min, max) + 100;
  out.v = max;
  return out;
}

const HSB_SECTOR_BOUNDS = Object.freeze([15, 32, 49, 65, 82]);

/** @param {number} sec @returns {number} */
function hsbSectorIndex(sec) {
  for (let i = 0; i < HSB_SECTOR_BOUNDS.length; i += 1) {
    if (sec <= HSB_SECTOR_BOUNDS[i]) return i;
  }
  return 5;
}

/**
 * Native `DM_ConvertHSBtoRGB` / `ConvertHSBtoRGB` (integer C truncation).
 * @param {number} h
 * @param {number} s
 * @param {number} v
 * @returns {{ r: number, g: number, b: number }}
 */
export function hsbToRgb(h, s, v) {
  if (v === 0) return { r: 0, g: 0, b: 0 };
  if (s === 0) {
    const x = idiv(v * 255, 100);
    return { r: x, g: x, b: x };
  }
  const sec = idiv(h * 100, 360);
  const p = idiv(v * (100 - s), 100);
  const q = v - p;
  let r;
  let g;
  let b;
  switch (hsbSectorIndex(sec)) {
    case 0: r = v; g = p + idiv(q * 6 * sec, 100); b = p; break;
    case 1: r = v - idiv(q * 6 * (sec - 0x10), 100); g = v; b = p; break;
    case 2: r = p; g = v; b = p + idiv(q * 6 * (sec - 0x21), 100); break;
    case 3: r = p; g = v - idiv(q * 6 * (sec - 0x32), 100); b = v; break;
    case 4: r = p + idiv(q * 6 * (sec - 0x42), 100); g = p; b = v; break;
    default: r = v; g = p; b = v - idiv(q * 6 * (sec - 0x53), 100); break;
  }
  return { r: idiv(r * 255, 100), g: idiv(g * 255, 100), b: idiv(b * 255, 100) };
}

/**
 * Adjust HSB of one RGB565 palette word (`DM_ChangeHSB` / `GrpMgr::ChangeHSB`).
 * Preserves `transparentKey` (`0` for Pack 3, `0xf81f` for Pack 4) and maps
 * non-key collisions to `0x0821`.
 */
/** @param {number} word @param {number} dh @param {number} ds @param {number} db @param {number} [transparentKey] @returns {number} */
export function changeHsb565(word, dh, ds, db, transparentKey = 0) {
  if (word === transparentKey) return word;
  const R = (word >> 11) << 3;
  const G = (word >> 3) & 0xf8;
  const B = (word << 3) & 0xff;
  const hsb = rgbToHsb(R, G, B);
  let hue = hsb.h + dh;
  if (hue < 0) hue += 360;
  else if (hue > 360) hue -= 360;
  let sat = hsb.s;
  if (ds > 0) sat += idiv((100 - sat) * ds, 100);
  else if (ds < 0) sat += idiv(sat * ds, 100);
  let { r, g, b } = hsbToRgb(hue, sat, hsb.v);
  if (db > 0) {
    r += idiv((255 - r) * db, 100);
    g += idiv((255 - g) * db, 100);
    b += idiv((255 - b) * db, 100);
  } else if (db < 0) {
    r += idiv(r * db, 100);
    g += idiv(g * db, 100);
    b += idiv(b * db, 100);
  }
  const out = (((r >> 3) & 0x1f) << 11) | (((g >> 2) & 0x3f) << 5) | ((b >> 3) & 0x1f);
  return out === transparentKey ? 0x0821 : out;
}

/**
 * Adjust HSB across a palette (`Uint16Array` or array), returning a new copy
 * (fast-path clone when `dh === 0 && ds === 0 && db === 0`).
 */
/** @param {Uint16Array | number[]} palette @param {number} dh @param {number} ds @param {number} db @param {number} [transparentKey] @returns {Uint16Array | number[]} */
export function changeHsbPalette565(palette, dh, ds, db, transparentKey = 0) {
  if (dh === 0 && ds === 0 && db === 0) return palette.slice();
  return palette.map((word) => changeHsb565(word, dh, ds, db, transparentKey));
}
