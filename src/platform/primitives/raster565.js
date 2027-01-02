// @ts-check
/**
 * Canonical RGB565 surface rasterization & wide-part effect blitting primitives
 * (Packs 2–4, `E10` §2.2 / Phase 2B `DUP-13`).
 *
 * Pure, browser-global-free primitive backed by `rgb565.js`. Explicitly
 * parameterizes every `FF-08` blend/alpha divergence (`mode5Divisor`,
 * `zeroAlphaNoop`, `alphaRevision`, `table`) with zero pack-name branching.
 */

import {
  blendTableValue565,
  canvasFillRectFallback,
  clipRect565,
  css565,
  fbClipBounds565,
  getBlendTable565,
  pack565Rgb,
  pctToAlphaByte,
  withFb565Batch,
  wordToCss565,
} from './rgb565.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

/** @param {number} v @returns {number} */
const upscale5 = (v) => UP5[v & 0x1f];
/** @param {number} v @returns {number} */
const upscale6 = (v) => UP6[v & 0x3f];

/** @type {Readonly<Record<number, string>>} */
const FALLBACK_COMPOSITE = Object.freeze({
  1: 'darken',
  2: 'lighten',
  3: 'multiply',
  4: 'screen',
  14: 'difference',
});

/* ----------------------------------------------------- wide-part constants */

/** @type {Readonly<Record<number, string>>} */
export const EFFECT_WIDE_BLEND_NAMES = Object.freeze({
  0: 'copy',
  1: 'darken',
  2: 'lighten',
  3: 'multiply',
  4: 'screen',
  5: 'blend5',
  6: 'blend6',
  7: 'add',
  8: 'blend8',
  9: 'blend9',
  10: 'blend10',
  11: 'blend11',
  12: 'blend12',
  13: 'blend13',
  14: 'difference',
  15: 'blend15',
  16: 'gray',
  17: 'invert',
});

/** @type {Readonly<Record<number, readonly [boolean, boolean]>>} */
const WIDE_FLIP_MIRROR = Object.freeze({
  0x10: Object.freeze(/** @type {[boolean, boolean]} */ ([false, false])),
  8: Object.freeze(/** @type {[boolean, boolean]} */ ([true, false])),
  4: Object.freeze(/** @type {[boolean, boolean]} */ ([false, true])),
  0x0c: Object.freeze(/** @type {[boolean, boolean]} */ ([true, true])),
});

/** @type {Readonly<Record<number, readonly [boolean, boolean]>>} */
const WIDE_TRANSPOSE_MIRROR = Object.freeze({
  0x10: Object.freeze(/** @type {[boolean, boolean]} */ ([false, true])),
  8: Object.freeze(/** @type {[boolean, boolean]} */ ([true, true])),
  4: Object.freeze(/** @type {[boolean, boolean]} */ ([false, false])),
  0x0c: Object.freeze(/** @type {[boolean, boolean]} */ ([true, false])),
});

/** @type {Readonly<Record<number, number>>} */
const WIDE_FOLD_180 = Object.freeze({ 0x10: 0x0c, 8: 4, 4: 8, 0x0c: 0x10 });

/**
 * @typedef {object} RasterCanvasContext
 * @property {number} globalAlpha
 * @property {string} fillStyle
 * @property {(x: number, y: number, w: number, h: number) => void} fillRect
 * @property {() => void} save
 * @property {() => void} restore
 * @property {(x: number, y: number) => void} translate
 * @property {(x: number, y: number) => void} scale
 * @property {(...args: any[]) => void} drawImage
 * @property {(x: number, y: number, w: number, h: number) => { data: Uint8ClampedArray }} getImageData
 * @property {(img: { data: Uint8ClampedArray }, x: number, y: number) => void} putImageData
 * @property {{ width: number, height: number, ownerDocument?: Document }} canvas
 * @property {{ words?: unknown, width?: number, height?: number, markDirty?: () => void, clip?: unknown }} [fb]
 * @typedef {object} WideBox
 * @property {number} left
 * @property {number} top
 * @property {number} width
 * @property {number} height
 * @typedef {object} WideTempCanvas
 * @property {HTMLCanvasElement} canvas
 * @property {RasterCanvasContext} ctx
 * @typedef {object} WideSrcPixels
 * @property {number} width
 * @property {number} height
 * @property {Uint8ClampedArray} px
 * @typedef {{ a5: number, a5inv: number, a6: number, a6inv: number, opaque: boolean }} AlphaWeights
 * @typedef {object} WideLeafParams
 * @property {Uint8Array | null} flatTable
 * @property {(blend: number, s: number, d: number) => number | null} tableValue
 * @property {AlphaWeights} weights
 * @typedef {object} WideSample
 * @property {number} left
 * @property {number} top
 * @property {number} sw
 * @property {number} sh
 * @property {boolean} mirrorU
 * @property {boolean} mirrorV
 * @property {boolean} transpose
 * @property {number} stepU
 * @property {number} stepV
 * @typedef {object} WideLeaf565Like
 * @property {((blend: number, s: number, d: number) => number | null)} [tableValue]
 * @property {Uint8Array} [table]
 * @property {number} [mode5Divisor]
 * @property {unknown} [alphaRevision]
 * @typedef {object} FbWordsLike
 * @property {Uint16Array} words
 * @property {number} width
 * @property {number} height
 * @property {() => void} [markDirty]
 * @typedef {object} Fb565Like
 * @property {number} width
 * @property {number} height
 * @property {number} ox
 * @property {number} oy
 * @property {boolean} exact
 * @property {RasterCanvasContext} ctx
 * @property {Uint16Array} [data]
 * @property {(x0: number, y0: number, x1: number, y1: number) => boolean} lock
 * @property {(x: number, y: number) => number} get
 * @property {(x: number, y: number, v: number) => void} set
 * @property {() => void} commit
 * @property {(x0: number, y0: number, x1: number, y1: number, word: number) => void} fillOpaque
 * @property {(() => boolean)} [isBatchLocked]
 * @property {((x0: number, y0: number, x1: number, y1: number) => boolean)} [beginBatch]
 * @property {(() => void)} [endBatch]
 * @typedef {object} WidePartInput
 * @property {string} [op]
 * @property {unknown} [child]
 * @property {unknown} [key]
 * @property {number} [left]
 * @property {number} [top]
 * @property {number} [x]
 * @property {number} [y]
 * @property {number} [boxW]
 * @property {number} [boxH]
 * @property {number} [anchorWidth]
 * @property {number} [anchorHeight]
 * @property {number} [mode]
 * @property {number} [scale]
 * @property {number} [alpha255]
 * @property {number} [angle]
 * @property {{ arg4?: number, arg5?: number, arg6?: number, arg7?: number }} [effectParams]
 * @property {[number, number, number, number] | null} [clip]
 * @property {WideLeaf565Like | null} [leaf565]
 * @typedef {object} WideAudit
 * @property {string} slot
 * @property {unknown} id
 * @property {unknown} child
 * @property {number | undefined} blend
 * @property {string | null} blendName
 * @property {number | undefined} alpha255
 * @property {number | undefined} flip
 * @property {number | undefined} angle
 * @property {boolean | null} mirrorX
 * @property {boolean | null} mirrorY
 * @property {number[]} box
 * @property {string | null} fallback
 * @typedef {object} WidePartInfo
 * @property {number | undefined} blend
 * @property {number | undefined} alpha255
 * @property {number | undefined} angle
 * @property {number | undefined} flip
 * @property {boolean} transpose
 * @property {number} scaleX
 * @property {number} scaleY
 * @property {WideBox} box
 * @property {WideAudit} audit
 */

/**
 * Evaluate one 5-bit blend-table cell (defaults to Pack 2 `mode5Divisor: 32`).
 * @param {number} blend
 * @param {number} s
 * @param {number} d
 * @param {31 | 32} [mode5Divisor]
 * @returns {number | null}
 */
export function effectBlendTableValue(blend, s, d, mode5Divisor = 32) {
  return blendTableValue565(blend, s, d, { mode5Divisor });
}

/**
 * Fold `(flip, angle)` to source-part mirrors `[mirrorU, mirrorV]`, or `null`.
 * @param {number} flip
 * @param {number} angle
 * @returns {readonly [boolean, boolean] | null}
 */
export function resolveWidePartMirror(flip, angle) {
  if (angle === 0) return WIDE_FLIP_MIRROR[flip] ?? null;
  if (angle === 180) {
    const base = WIDE_FLIP_MIRROR[flip];
    return base ? /** @type {readonly [boolean, boolean]} */ ([!base[0], !base[1]]) : null;
  }
  if (angle === 90) return WIDE_TRANSPOSE_MIRROR[flip] ?? null;
  if (angle === 270) {
    const folded = WIDE_FOLD_180[flip];
    return folded === undefined ? null : (WIDE_TRANSPOSE_MIRROR[folded] ?? null);
  }
  return null;
}

/**
 * Promote or override a sprite part with `SP_drawSpriteEff` blend & byte alpha.
 * Shared verbatim by Pack 2 (`render/rop2/room.js`) and Pack 3 (`render/rop3/room.js`).
 * @param {Record<string, any>} part
 * @param {{ blend: number, alpha255: number }} options
 */
export function applyObjectEffect(part, { blend, alpha255 }) {
  const b = blend & 0xff;
  const a = alpha255 & 0xff;
  if (part.op === 'drawEffect') {
    return {
      ...part,
      scale: b,
      alpha255: a,
      effectParams: { ...(part.effectParams ?? {}), arg7: a },
    };
  }
  const w = part.width ?? null;
  const h = part.height ?? null;
  return {
    ...part,
    op: 'drawEffect',
    mode: part.mode,
    scale: b,
    alpha255: a,
    angle: 0,
    transposed: false,
    boxW: w,
    boxH: h,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: a, p8: null },
  };
}

/* ----------------------------------------------------- wide-part rasterizer */

/** @type {WeakMap<object, WideSrcPixels>} */
const wideSrcCache = new WeakMap();

/**
 * @param {{ canvas?: { ownerDocument?: Document } } | null | undefined} ctx
 * @param {number} w
 * @param {number} h
 * @returns {WideTempCanvas}
 */
function createTempFromOwner(ctx, w, h) {
  const owner = ctx?.canvas?.ownerDocument;
  if (!owner || typeof owner.createElement !== 'function') {
    throw new Error('raster565: wide-part raster needs image.px or a makeTemp(w, h) factory');
  }
  const canvas = owner.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: /** @type {RasterCanvasContext} */ (/** @type {unknown} */ (canvas.getContext('2d', { willReadFrequently: true }))) };
}

/** @param {{ width: number, height: number, words: Uint16Array, alpha: Uint8Array }} image @returns {Uint8ClampedArray} */
function expandImage565Pixels(image) {
  const count = image.width * image.height;
  const px = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i += 1) {
    const word = image.words[i] & 0xffff;
    const o = i * 4;
    px[o] = UP5[(word >> 11) & 0x1f];
    px[o + 1] = UP6[(word >> 5) & 0x3f];
    px[o + 2] = UP5[word & 0x1f];
    px[o + 3] = image.alpha[i];
  }
  return px;
}

/** @param {any} ctx @param {any} image @param {((w: number, h: number) => WideTempCanvas) | null | undefined} makeTemp @returns {WideSrcPixels} */
function wideSrcPixels(ctx, image, makeTemp) {
  if (image?.words instanceof Uint16Array && image?.alpha instanceof Uint8Array) {
    let hit = wideSrcCache.get(image);
    if (!hit) {
      hit = { width: image.width, height: image.height, px: expandImage565Pixels(image) };
      wideSrcCache.set(image, hit);
    }
    return hit;
  }
  if (image && image.px) return { width: image.width, height: image.height, px: image.px };
  let hit = wideSrcCache.get(image);
  if (!hit) {
    const temp = typeof makeTemp === 'function'
      ? makeTemp(image.width, image.height)
      : createTempFromOwner(ctx, image.width, image.height);
    temp.ctx.drawImage(image, 0, 0);
    const data = temp.ctx.getImageData(0, 0, image.width, image.height);
    hit = { width: image.width, height: image.height, px: data.data };
    wideSrcCache.set(image, hit);
  }
  return hit;
}

/** @param {number} sr @param {number} sg @param {number} sb @returns {number} */
function grayWordFromRgb(sr, sg, sb) {
  const sum = 3 * ((sr >> 3) << 3) + 16 * (sg >> 2) + ((sb >> 3) << 3);
  const gray8 = sum >> 3;
  if (gray8 & 0x300) return 0xffff;
  return (((gray8 >> 3) << 11) | ((gray8 >> 2) << 5) | (sum >> 6)) & 0xffff;
}

/** @param {{ sr: number, sg: number, sb: number, dr: number, dg: number, db: number, blend: number, tableValue: (blend: number, s: number, d: number) => number | null, weights: AlphaWeights }} opts @returns {number} */
function blendPixelWord({ sr, sg, sb, dr, dg, db, blend, tableValue, weights }) {
  const dR = dr >> 3;
  const dB = db >> 3;
  const dG5 = (dg >> 2) >> 1;
  const tR = /** @type {number} */ (tableValue(blend, sr >> 3, dR));
  const tB = /** @type {number} */ (tableValue(blend, sb >> 3, dB));
  const tG = /** @type {number} */ (tableValue(blend, (sg >> 2) >> 1, dG5));
  if (weights.opaque) {
    return ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  }
  const oR = (tR * weights.a5 + dR * weights.a5inv) >> 5;
  const oB = (tB * weights.a5 + dB * weights.a5inv) >> 5;
  const oG6 = (((tG << 1) * weights.a6 + ((dG5 << 1) * weights.a6inv)) >> 6) << 5;
  return ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
}

/** @param {number} alpha255 @param {boolean} rev @returns {AlphaWeights} */
function computeAlphaWeights(alpha255, rev) {
  const a5 = (alpha255 >> 3) + (rev ? 1 : 0);
  const a6 = ((alpha255 & 0xf8) >> 2) + (rev ? 2 : 0);
  return {
    a5,
    a5inv: (rev ? 32 : 31) - a5,
    a6,
    a6inv: (rev ? 64 : 62) - a6,
    opaque: rev ? a5 > 31 : a5 === 31,
  };
}

/** @param {number} canvasW @param {number} canvasH @param {WideBox} box @param {[number, number, number, number] | null | undefined} clip @returns {{ x0: number, y0: number, x1: number, y1: number }} */
function resolveClippedBounds(canvasW, canvasH, box, clip) {
  const cx0 = clip ? Math.max(0, clip[0]) : 0;
  const cy0 = clip ? Math.max(0, clip[1]) : 0;
  const cx1 = clip ? Math.min(canvasW, clip[0] + clip[2]) : canvasW;
  const cy1 = clip ? Math.min(canvasH, clip[1] + clip[3]) : canvasH;
  const x0 = Math.max(cx0, box.left);
  const y0 = Math.max(cy0, box.top);
  const x1 = Math.min(cx1, box.left + box.width);
  const y1 = Math.min(cy1, box.top + box.height);
  return { x0, y0, x1, y1 };
}

/** @param {WideLeaf565Like | null | undefined} leaf565 @param {number} alpha255 @returns {WideLeafParams} */
function resolveWideLeafParams(leaf565, alpha255) {
  const rev = Boolean(leaf565?.alphaRevision);
  const customTableValue = typeof leaf565?.tableValue === 'function' ? leaf565.tableValue : null;
  /** @type {Uint8Array | null} */
  let flatTable = null;
  if (leaf565?.table instanceof Uint8Array) {
    flatTable = leaf565.table;
  } else if (!customTableValue || customTableValue === effectBlendTableValue) {
    flatTable = getBlendTable565(32);
  } else if (leaf565?.mode5Divisor === 31 || leaf565?.mode5Divisor === 32) {
    flatTable = getBlendTable565(leaf565.mode5Divisor);
  }
  return {
    flatTable,
    tableValue: customTableValue ?? effectBlendTableValue,
    weights: computeAlphaWeights(alpha255, rev),
  };
}

/** @param {number} sw @param {number} sh @param {WideBox} box @param {boolean} mirrorU @param {boolean} mirrorV @param {boolean} transpose @returns {WideSample} */
function wideSampleContext(sw, sh, box, mirrorU, mirrorV, transpose) {
  const du = transpose ? box.height : box.width;
  const dv = transpose ? box.width : box.height;
  return {
    left: box.left,
    top: box.top,
    sw,
    sh,
    mirrorU,
    mirrorV,
    transpose,
    stepU: Math.trunc((sw * 1024) / du) + 1,
    stepV: Math.trunc((sh * 1024) / dv) + 1,
  };
}

/** @param {number} x @param {number} y @param {WideSample} sample @returns {number} */
function wideSampleIndex(x, y, sample) {
  const iu = sample.transpose ? y - sample.top : x - sample.left;
  const iv = sample.transpose ? x - sample.left : y - sample.top;
  const u = (iu * sample.stepU) >> 10;
  const v = (iv * sample.stepV) >> 10;
  const uu = sample.mirrorU ? sample.sw - 1 - u : u;
  const vv = sample.mirrorV ? sample.sh - 1 - v : v;
  if (uu < 0 || uu >= sample.sw || vv < 0 || vv >= sample.sh) return -1;
  return vv * sample.sw + uu;
}

/** @param {Uint8ClampedArray} sp @param {WideSample} sample @param {number} x @param {number} y @returns {[number, number, number] | null} */
function wideSrcPixelAt(sp, sample, x, y) {
  const srcIdx = wideSampleIndex(x, y, sample);
  if (srcIdx < 0) return null;
  const si = srcIdx * 4;
  if (sp[si + 3] === 0) return null;
  const sr = sp[si];
  const sg = sp[si + 1];
  const sb = sp[si + 2];
  if (pack565Rgb(sr, sg, sb) === 0) return null;
  return [sr, sg, sb];
}

/**
 * Blended destination word for one wide-part pixel. Word-domain form of
 * the Canvas2D byte math (`dR = r8 >> 3`, `dG5 = g8 >> 3` since the
 * packed 6-bit green is `g8 >> 2`, `dB = b8 >> 3`), so results are
 * 0-diff against the `getImageData` branch for every blend/alpha leaf.
 */
/** @param {number} sr @param {number} sg @param {number} sb @param {number} dstWord @param {number} blend @param {WideLeafParams} params @returns {number} */
function wideBlendedWord(sr, sg, sb, dstWord, blend, params) {
  if (blend === 16) return grayWordFromRgb(sr, sg, sb);
  const { flatTable, tableValue, weights } = params;
  if (!flatTable) {
    return blendPixelWord({
      sr, sg, sb,
      dr: upscale5(dstWord >> 11),
      dg: upscale6((dstWord >> 5) & 0x3f),
      db: upscale5(dstWord & 0x1f),
      blend, tableValue, weights,
    });
  }
  const base = blend << 10;
  const dR = dstWord >> 11;
  const dG5 = ((dstWord >> 5) & 0x3f) >> 1;
  const dB = dstWord & 0x1f;
  const tR = flatTable[base + ((sr >> 3) << 5) + dR];
  const tG = flatTable[base + ((sg >> 3) << 5) + dG5];
  const tB = flatTable[base + ((sb >> 3) << 5) + dB];
  if (weights.opaque) {
    return (((tR & 0x1f) << 11) | (((tG << 1) & 0x3f) << 5) | (tB & 0x1f)) & 0xffff;
  }
  const { a5, a5inv, a6, a6inv } = weights;
  const r5 = ((tR * a5 + dR * a5inv) >> 5) & 0x1f;
  const g6 = ((((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f);
  const b5 = ((tB * a5 + dB * a5inv) >> 5) & 0x1f;
  return ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
}

/**
 * Direct-word form of the wide-part rasterizer for Fb565 context shims
 * (`ctx.fb.words`): zero `getImageData`/`putImageData`, zero temp
 * canvases for `Image565` sources, `fb.clip` honoured.
 */
/** @param {any} ctx @param {FbWordsLike} fb @param {any} image @param {{ box: WideBox, blend: number, alpha255: number, mirrorU: boolean, mirrorV: boolean, transpose: boolean, makeTemp: ((w: number, h: number) => WideTempCanvas) | null | undefined, clip: [number, number, number, number] | null | undefined, leaf565: WideLeaf565Like | null | undefined }} args @returns {number} */
function paintWidePartWords(ctx, fb, image, args) {
  const { box, blend, alpha255, mirrorU, mirrorV, transpose, makeTemp, clip, leaf565 } = args;
  const src = wideSrcPixels(ctx, image, makeTemp);
  const { width: sw, height: sh, px: sp } = src;
  const canvasW = Math.min(fb.width, ctx?.canvas?.width ?? fb.width);
  const canvasH = Math.min(fb.height, ctx?.canvas?.height ?? fb.height);
  const bounds = resolveClippedBounds(canvasW, canvasH, box, clip);
  const [clipX0, clipY0, clipX1, clipY1] = fbClipBounds565(fb);
  const x0 = Math.max(bounds.x0, clipX0);
  const y0 = Math.max(bounds.y0, clipY0);
  const x1 = Math.min(bounds.x1, clipX1);
  const y1 = Math.min(bounds.y1, clipY1);
  if (x1 <= x0 || y1 <= y0 || sw <= 0 || sh <= 0) return 0;
  const sample = wideSampleContext(sw, sh, box, mirrorU, mirrorV, transpose);
  const params = resolveWideLeafParams(leaf565, alpha255);
  const words = fb.words;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const rgb = wideSrcPixelAt(sp, sample, x, y);
      if (!rgb) continue;
      const di = y * fb.width + x;
      words[di] = wideBlendedWord(rgb[0], rgb[1], rgb[2], words[di], blend, params);
      written += 1;
    }
  }
  if (written > 0) fb.markDirty?.();
  return written;
}

/** @param {RasterCanvasContext} ctx @param {any} image @param {{ box: WideBox, blend: number, alpha255: number, mirrorU: boolean, mirrorV: boolean, transpose: boolean, makeTemp: ((w: number, h: number) => WideTempCanvas) | null | undefined, clip: [number, number, number, number] | null | undefined, leaf565: WideLeaf565Like | null | undefined }} args @returns {number} */
function paintWidePartCanvas(ctx, image, args) {
  const { box, blend, alpha255, mirrorU, mirrorV, transpose, makeTemp, clip, leaf565 } = args;
  const src = wideSrcPixels(ctx, image, makeTemp);
  const { width: sw, height: sh, px: sp } = src;
  const { x0, y0, x1, y1 } = resolveClippedBounds(ctx.canvas.width, ctx.canvas.height, box, clip);
  if (x1 <= x0 || y1 <= y0 || sw <= 0 || sh <= 0) return 0;
  const sample = wideSampleContext(sw, sh, box, mirrorU, mirrorV, transpose);
  const outW = x1 - x0;
  const dst = ctx.getImageData(x0, y0, outW, y1 - y0);
  const dp = dst.data;
  const params = resolveWideLeafParams(leaf565, alpha255);
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const rgb = wideSrcPixelAt(sp, sample, x, y);
      if (!rgb) continue;
      const di = ((y - y0) * outW + (x - x0)) * 4;
      const dstWord = pack565Rgb(dp[di], dp[di + 1], dp[di + 2]);
      const word = wideBlendedWord(rgb[0], rgb[1], rgb[2], dstWord, blend, params);
      dp[di] = upscale5(word >> 11);
      dp[di + 1] = upscale6((word >> 5) & 0x3f);
      dp[di + 2] = upscale5(word & 0x1f);
      dp[di + 3] = 255;
      written += 1;
    }
  }
  ctx.putImageData(dst, x0, y0);
  return written;
}

/**
 * Exact RGB565 per-pixel rasterizer for one wide sprite part (`RotateEx` /
 * blending / gray leaves). Accepts optional `leaf565 = { tableValue, alphaRevision }`
 * for Pack 3's `GM_RevisionAlpha565` (`FF-08`).
 * @param {RasterCanvasContext} ctx
 * @param {any} image
 * @param {WideBox} box
 * @param {number} blend
 * @param {number} alpha255
 * @param {...any} rest
 * @returns {number}
 */
export function paintWidePart565(ctx, image, box, blend, alpha255, ...rest) {
  const [mirrorU, mirrorV, transpose, makeTemp = null, clip = null, leaf565 = null] = rest;
  if (ctx?.fb?.words instanceof Uint16Array) {
    return paintWidePartWords(ctx, /** @type {FbWordsLike} */ (ctx.fb), image, {
      box, blend, alpha255, mirrorU, mirrorV, transpose, makeTemp, clip, leaf565,
    });
  }
  return paintWidePartCanvas(ctx, image, {
    box, blend, alpha255, mirrorU, mirrorV, transpose, makeTemp, clip, leaf565,
  });
}

/** @param {RasterCanvasContext} ctx @param {any} image @param {WideBox} box @param {number} alpha255 @param {boolean} mirrorX @param {boolean} mirrorY @returns {void} */
function paintWidePartFallback(ctx, image, box, alpha255, mirrorX, mirrorY) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, alpha255 / 255));
  ctx.translate(box.left + (mirrorX ? box.width : 0), box.top + (mirrorY ? box.height : 0));
  ctx.scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1);
  ctx.drawImage(image, 0, 0, image.width, image.height, 0, 0, box.width, box.height);
  ctx.restore();
}

/** @param {{ slot: string, id: unknown }} plan @param {WidePartInput} part @returns {WidePartInfo} */
function buildWidePartContext(plan, part) {
  const params = part.effectParams || {};
  const blend = part.scale;
  const alpha255 = part.alpha255 ?? params.arg7;
  const angle = part.angle ?? params.arg6;
  const flip = part.mode;
  /** @type {WideBox} */
  const box = /** @type {WideBox} */ ({
    left: part.left ?? part.x,
    top: part.top ?? part.y,
    width: part.boxW ?? part.anchorWidth,
    height: part.boxH ?? part.anchorHeight,
  });
  /** @type {WideAudit} */
  const audit = {
    slot: plan.slot,
    id: plan.id,
    child: part.child,
    blend,
    blendName: EFFECT_WIDE_BLEND_NAMES[/** @type {number} */ (blend)] ?? null,
    alpha255,
    flip,
    angle,
    mirrorX: null,
    mirrorY: null,
    box: [box.left, box.top, box.width, box.height],
    fallback: null,
  };
  return {
    blend,
    alpha255,
    angle,
    flip,
    transpose: angle === 90 || angle === 270,
    scaleX: params.arg4 ?? 100,
    scaleY: params.arg5 ?? 100,
    box,
    audit,
  };
}

/** @param {{ slot: string, id: unknown }} plan @param {WidePartInput} part @param {WidePartInfo} info @returns {{ audit: WideAudit, skipped: string } | { audit: WideAudit, pixels: number } | null} */
function validateWidePartSkip(plan, part, info) {
  const { box, alpha255, blend, audit } = info;
  const boxOk = Number.isInteger(box.left) && Number.isInteger(box.top)
    && Number.isInteger(box.width) && Number.isInteger(box.height);
  if (!boxOk) return { audit, skipped: `${plan.slot}:unresolved-wide-box-${part.child}` };
  if (box.width <= 0 || box.height <= 0) return { audit, skipped: `${plan.slot}:empty-wide-box-${part.child}` };
  if (!Number.isInteger(alpha255) || (/** @type {number} */ (alpha255)) < 0 || (/** @type {number} */ (alpha255)) > 255) {
    return { audit, skipped: `${plan.slot}:bad-wide-alpha-${part.child}` };
  }
  if (alpha255 === 0 && blend !== 16) return { audit, pixels: 0 };
  return null;
}

/**
 * Paint one `drawEffect` wide part with audit/skip/fallback classification.
 * @param {RasterCanvasContext} ctx
 * @param {{ slot: string, id: unknown }} plan
 * @param {WidePartInput} part
 * @param {any} image
 * @param {((w: number, h: number) => WideTempCanvas) | null} [makeTemp]
 * @returns {{ audit: WideAudit, pixels?: number, skipped?: string, fallback?: string }}
 */
export function paintOneWidePart(ctx, plan, part, image, makeTemp = null) {
  const info = buildWidePartContext(plan, part);
  const early = validateWidePartSkip(plan, part, info);
  if (early) return early;

  const { blend, alpha255, angle, flip, transpose, box, audit } = info;
  const mirror = resolveWidePartMirror(/** @type {number} */ (flip), /** @type {number} */ (angle));
  const tableHit = blend === 16 || effectBlendTableValue(/** @type {number} */ (blend), 0, 0) !== null;
  if (!mirror || !tableHit) {
    const reason = !mirror ? `angle-${angle}-flip-${flip}` : `blend-${blend}`;
    const rough = WIDE_FLIP_MIRROR[/** @type {number} */ (flip)] || [false, false];
    audit.mirrorX = rough[0];
    audit.mirrorY = rough[1];
    audit.fallback = reason;
    paintWidePartFallback(ctx, image, box, /** @type {number} */ (alpha255), rough[0], rough[1]);
    return { audit, fallback: `${plan.slot}:wide-${part.child}-fallback-${reason}` };
  }
  audit.mirrorX = mirror[0];
  audit.mirrorY = mirror[1];
  const pixels = paintWidePart565(
    ctx,
    image,
    box,
    /** @type {number} */ (blend),
    /** @type {number} */ (alpha255),
    mirror[0],
    mirror[1],
    transpose,
    makeTemp,
    part.clip ?? null,
    part.leaf565 ?? null,
  );
  return { audit, pixels };
}

/**
 * Paint a single standalone wide part (`SP_drawSprite` / `DM_DrawEffect` path).
 * @param {RasterCanvasContext} ctx
 * @param {WidePartInput} part
 * @param {any} image
 * @param {((w: number, h: number) => WideTempCanvas) | null} [makeTemp]
 * @param {string} [label]
 */
export function paintWidePartOp(ctx, part, image, makeTemp = null, label = 'room') {
  return paintOneWidePart(ctx, { slot: label, id: part.key ?? label }, part, image, makeTemp);
}

/**
 * Clipped map background blit (plain `drawImage` or exact 565 blended path).
 * @param {RasterCanvasContext} ctx
 * @param {any} image
 * @param {{ left: number, top: number, clip?: [number, number, number, number] | null, blend?: number | null, alpha255?: number, whiteFill?: boolean, flip?: number, makeTemp?: ((w: number, h: number) => WideTempCanvas) | null, leaf565?: WideLeaf565Like | null }} [options]
 */
export function paintRoomBackground(ctx, image, {
  left,
  top,
  clip,
  blend = null,
  alpha255 = 0xff,
  whiteFill = false,
  flip = 0x10,
  makeTemp = null,
  leaf565 = null,
} = (/** @type {any} */ ({}))) {
  const iw = image.width;
  const ih = image.height;
  const [cx, cy, cw, ch] = clip ?? [left, top, iw, ih];
  if (whiteFill) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx, cy, cw, ch);
    ctx.restore();
  }
  if (blend === null) {
    const x0 = Math.max(left, cx);
    const y0 = Math.max(top, cy);
    const x1 = Math.min(left + iw, cx + cw);
    const y1 = Math.min(top + ih, cy + ch);
    if (x1 <= x0 || y1 <= y0) return { background: 'clipped-out' };
    if (x0 === left && y0 === top && x1 === left + iw && y1 === top + ih) {
      ctx.drawImage(image, left, top);
    } else {
      ctx.drawImage(image, x0 - left, y0 - top, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    return { background: 'plain', box: [x0, y0, x1 - x0, y1 - y0] };
  }
  const part = {
    op: 'drawEffect',
    child: 'bg',
    left,
    top,
    boxW: iw,
    boxH: ih,
    mode: flip & 0xff,
    scale: (/** @type {number} */ (blend)) & 0xff,
    alpha255: alpha255 & 0xff,
    angle: 0,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: alpha255 & 0xff },
    clip: /** @type {[number, number, number, number]} */ ([cx, cy, cw, ch]),
    leaf565,
  };
  const res = paintOneWidePart(ctx, { slot: 'room-bg', id: 'bg' }, part, image, makeTemp);
  return {
    background: 'effect',
    blend: (/** @type {number} */ (blend)) & 0xff,
    alpha255: alpha255 & 0xff,
    pixels: res.pixels ?? 0,
    skipped: res.skipped ?? null,
  };
}

/** @param {number} d2 @param {number} r2 @param {Array<[number, number]>} rings @returns {number} */
function maskFeatherAlpha(d2, r2, rings) {
  if (d2 > r2) return 255;
  for (const [edge, a] of rings) {
    if (d2 > edge) return a;
  }
  return 0;
}

/** @param {number} word @param {number} alpha @returns {number} */
function maskFeatherWord(word, alpha) {
  const a5inv = 31 - (alpha >> 3);
  const a6inv = 62 - ((alpha & 0xf8) >> 2);
  const r5 = (((word >> 11) * a5inv) >> 5) & 0x1f;
  const g6 = ((((((word >> 5) & 0x3f) >> 1) << 1) * a6inv) >> 6) & 0x3f;
  const b5 = (((word & 0x1f) * a5inv) >> 5) & 0x1f;
  return ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
}

/**
 * Direct-word feather pass for `paintMaskShape` on Fb565 shims: same
 * ring/black math as the `getImageData` branch (`dR = r8 >> 3`,
 * green `(g8 >> 3) << 1` = `((g6 >> 1) << 1)`), zero image-data traffic,
 * `fb.clip` honoured.
 */
/** @param {FbWordsLike} fb @param {number} cx @param {number} cy @param {number} r @param {Array<[number, number]>} rings @param {{ x0: number, y0: number, x1: number, y1: number }} region @returns {void} */
function paintMaskShapeWords(fb, cx, cy, r, rings, region) {
  const [clipX0, clipY0, clipX1, clipY1] = fbClipBounds565(fb);
  const x0 = Math.max(region.x0, clipX0);
  const y0 = Math.max(region.y0, clipY0);
  const x1 = Math.min(region.x1, clipX1, fb.width);
  const y1 = Math.min(region.y1, clipY1, fb.height);
  if (x1 <= x0 || y1 <= y0) return;
  const words = fb.words;
  const r2 = r * r;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    const dy = y - cy;
    for (let x = x0; x < x1; x += 1) {
      const dx = x - cx;
      const alpha = maskFeatherAlpha(dx * dx + dy * dy, r2, rings);
      if (alpha === 0) continue;
      const di = y * fb.width + x;
      words[di] = alpha === 255 ? 0 : maskFeatherWord(words[di], alpha);
      written += 1;
    }
  }
  if (written > 0) fb.markDirty?.();
}

/**
 * `DM_MaskShape`: feathered (`shape=0`) or hard (`shape=1`) black spotlight mask.
 * @param {RasterCanvasContext} ctx
 * @param {{ cx: number, cy: number, shape?: number, radius: number, full?: boolean }} options
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 */
export function paintMaskShape(ctx, { cx, cy, shape = 0, radius, full = false }, lcdW, lcdH) {
  const W = lcdW ?? ctx.canvas.width;
  const H = lcdH ?? ctx.canvas.height;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  const r = radius | 0;
  const r2 = r * r;
  if (full || r2 < 0 || !Number.isFinite(r2)) {
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return { mask: 'full' };
  }
  if (r2 > W * W + H * H) {
    ctx.restore();
    return { mask: 'none' };
  }
  ctx.fillRect(0, 0, W, cy - r);
  ctx.fillRect(0, cy + r, W, H - (cy + r));
  ctx.fillRect(0, cy - r, cx - r, 2 * r);
  ctx.fillRect(cx + r, cy - r, W - (cx + r), 2 * r);
  ctx.restore();
  const y0 = Math.max(cy - r, 0);
  const y1 = Math.min(cy + r, H);
  const x0 = Math.max(cx - r, 0);
  const x1 = Math.min(cx + r, W);
  if (x1 <= x0 || y1 <= y0) return { mask: 'bands' };
  /** @type {Array<[number, number]>} */
  const rings = shape === 0
    ? [[(r - 2) * (r - 2), 0xc8], [(r - 5) * (r - 5), 0x96], [(r - 8) * (r - 8), 0x64], [(r - 12) * (r - 12), 0x32]]
    : [];
  if (ctx?.fb?.words instanceof Uint16Array) {
    paintMaskShapeWords(/** @type {FbWordsLike} */ (ctx.fb), cx, cy, r, rings, { x0, y0, x1, y1 });
    return { mask: 'circle', radius: r };
  }
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = img.data;
  const outW = x1 - x0;
  for (let y = y0; y < y1; y += 1) {
    const dy = y - cy;
    for (let x = x0; x < x1; x += 1) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      const i = ((y - y0) * outW + (x - x0)) * 4;
      if (d2 > r2) {
        dp[i] = 0;
        dp[i + 1] = 0;
        dp[i + 2] = 0;
        dp[i + 3] = 255;
        continue;
      }
      let alpha = 0;
      for (const [edge, a] of rings) {
        if (d2 > edge) { alpha = a; break; }
      }
      if (alpha === 0) continue;
      const a5inv = 31 - (alpha >> 3);
      const a6inv = 62 - ((alpha & 0xf8) >> 2);
      dp[i] = upscale5((((dp[i] >> 3) * a5inv) >> 5) & 0x1f);
      dp[i + 1] = upscale6(((((dp[i + 1] >> 3) << 1) * a6inv) >> 6) & 0x3f);
      dp[i + 2] = upscale5((((dp[i + 2] >> 3) * a5inv) >> 5) & 0x1f);
      dp[i + 3] = 255;
    }
  }
  ctx.putImageData(img, x0, y0);
  return { mask: 'circle', radius: r };
}

/* ------------------------------------------- shared 565 surface primitives */

/**
 * Reduce an array of primitive statuses (`'fallback'` > `'exact'` > `'none'`).
 * @param {string[]} statuses
 * @returns {string}
 */
export function worstStatus(statuses) {
  if (statuses.includes('fallback')) return 'fallback';
  if (statuses.includes('exact')) return 'exact';
  return 'none';
}

/** @param {number} pct @returns {number} */
function fallbackPctAlpha(pct) {
  return (pct & 0xff) <= 100 ? (pct & 0xff) / 100 : pctToAlphaByte(pct) / 255;
}

/**
 * Opaque RGB565 rectangle fill (`MC_grpFillRect` negative-extent normalization).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} word
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function fillOpaque565(fb, x, y, w, h, word) {
  let cx = x;
  let cy = y;
  let cw = w;
  let ch = h;
  if (cw < 0) { cx += cw; cw = -cw; }
  if (ch < 0) { cy += ch; ch = -ch; }
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { ch += cy; cy = 0; }
  const x1 = Math.min(cx + cw, fb.width);
  const y1 = Math.min(cy + ch, fb.height);
  if (x1 <= cx || y1 <= cy) return 'none';
  const directFb = fb.ctx?.fb?.words instanceof Uint16Array && fb.data === fb.ctx.fb.words;
  if (fb.ctx && !directFb && !fb.isBatchLocked?.()) {
    canvasFillRectFallback(fb.ctx, { x: x - fb.ox, y: y - fb.oy, w, h }, wordToCss565(word), 1);
  } else {
    fb.fillOpaque(cx, cy, x1, y1, word);
  }
  return fb.exact ? 'exact' : 'fallback';
}

/** @param {Fb565Like} fb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} alphaByte @param {number} rgb @returns {void} */
function blendAlphaWords(fb, x0, y0, x1, y1, alphaByte, rgb) {
  const inv = 255 - alphaByte;
  const sR = alphaByte * ((rgb >>> 16) & 0xff);
  const sG = alphaByte * ((rgb >>> 8) & 0xff);
  const sB = alphaByte * (rgb & 0xff);
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const p = fb.get(xx, yy);
      const r = (inv * ((p & 0xf800) >> 8) + sR) & 0xf800;
      const g = ((inv * ((p & 0x7e0) >> 3) + sG) >> 5) & 0x7e0;
      const b = ((inv * ((p << 3) & 0xff) + sB) >> 11) & 0x1f;
      fb.set(xx, yy, r | g | b);
    }
  }
}

/**
 * Percent-domain (`0..100` wrapping) alpha rectangle fill (`DM_FillRectAlphaRGB`).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} pct
 * @param {number} rgb
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function fillAlphaPct565(fb, x, y, w, h, pct, rgb) {
  if ((pct & 0xff) === 0) return 'none';
  const rect = clipRect565(fb.width, fb.height, x, y, w, h);
  if (!rect) {
    if (!fb.exact && fb.ctx && w > 0 && h > 0) {
      canvasFillRectFallback(fb.ctx, { x: x - fb.ox, y: y - fb.oy, w, h }, css565(rgb), fallbackPctAlpha(pct));
    }
    return 'none';
  }
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    canvasFillRectFallback(fb.ctx, { x: x - fb.ox, y: y - fb.oy, w, h }, css565(rgb), fallbackPctAlpha(pct));
    return 'fallback';
  }
  blendAlphaWords(fb, x0, y0, x1, y1, pctToAlphaByte(pct), rgb);
  fb.commit();
  return 'exact';
}

/**
 * Byte-domain (`0..255`) alpha rectangle fill (Pack 4 `DrawFillRectAlphaRGB`).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} alphaByte
 * @param {number} rgb
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function fillAlphaByte565(fb, x, y, w, h, alphaByte, rgb) {
  const a = alphaByte & 0xff;
  if (a === 0) return 'none';
  const rect = clipRect565(fb.width, fb.height, x, y, w, h);
  if (!rect) return 'none';
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    canvasFillRectFallback(fb.ctx, { x: x - fb.ox, y: y - fb.oy, w, h }, css565(rgb), a / 255);
    return 'fallback';
  }
  blendAlphaWords(fb, x0, y0, x1, y1, a, rgb);
  fb.commit();
  return 'exact';
}

/**
 * Parameterized 18-mode table-blended rectangle fill (`FF-08`):
 * - Pack 2 passes `{ mode5Divisor: 32, zeroAlphaNoop: false }`
 * - Packs 3 & 4 pass `{ mode5Divisor: 31, zeroAlphaNoop: true }`
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @param {number} alpha
 * @param {number} rgb
 * @param {{ lerp?: boolean, table?: Uint8Array | null, zeroAlphaNoop?: boolean, mode5Divisor?: number, emitFallbackOnClipMiss?: boolean, label?: string }} [options]
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function fillBlend565(fb, x, y, w, h, mode, alpha, rgb, {
  lerp = true,
  table = null,
  zeroAlphaNoop = false,
  mode5Divisor = 31,
  emitFallbackOnClipMiss = true,
  label = 'raster565',
} = {}) {
  const m = mode & 0xff;
  if (m > 17) throw new RangeError(`${label}: blend mode ${mode} outside 0..17`);
  if (lerp && zeroAlphaNoop && (alpha & 0xff) === 0) return 'none';
  const rect = clipRect565(fb.width, fb.height, x, y, w, h);
  const fbAlpha = lerp ? (alpha & 0xff) : 0xff;
  if (!rect) {
    if (emitFallbackOnClipMiss && !fb.exact && fb.ctx && w > 0 && h > 0) {
      canvasFillRectFallback(
        fb.ctx,
        { x: x - fb.ox, y: y - fb.oy, w, h },
        css565(rgb),
        fbAlpha / 255,
        FALLBACK_COMPOSITE[m] ?? 'source-over',
      );
    }
    return 'none';
  }
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    if (fb.ctx) {
      canvasFillRectFallback(
        fb.ctx,
        { x: x - fb.ox, y: y - fb.oy, w, h },
        css565(rgb),
        fbAlpha / 255,
        FALLBACK_COMPOSITE[m] ?? 'source-over',
      );
    }
    return 'fallback';
  }
  const T = table ?? getBlendTable565(mode5Divisor);
  const base = m << 10;
  const a5 = (alpha & 0xff) >> 3;
  const a6 = (alpha & 0xf8) >> 2;
  const inv5 = 31 - a5;
  const inv6 = 62 - a6;
  const mix = lerp && a5 <= 30;
  const sR = base + (((rgb >>> 16) & 0xff) >> 3) * 32;
  const sG = base + (((rgb >>> 8) & 0xff) >> 3) * 32;
  const sB = base + ((rgb & 0xff) >> 3) * 32;
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const p = fb.get(xx, yy);
      const dR = p >> 11;
      const dG = (p & 0x7e0) >> 6;
      const dB = p & 0x1f;
      let r = T[sR + dR];
      let g = T[sG + dG] << 1;
      let b = T[sB + dB];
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

/** @param {number} x1 @param {number} y1 @param {number} dx @param {number} dy @param {(x: number, y: number) => void} put @returns {void} */
function bresenhamMajorY(x1, y1, dx, dy, put) {
  let x = x1;
  let y = y1;
  const fp = Math.abs(2 * dx);
  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const end = y + dy;
  const sb = fp - Math.abs(2 * dy);
  let err = dy >= 0 ? fp - dy : fp + dy;
  put(x, y);
  while (y !== end) {
    if (err >= 0) { x += stepX; err += sb; }
    else err += fp;
    y += stepY;
    put(x, y);
  }
}

/** @param {number} x1 @param {number} y1 @param {number} dx @param {number} dy @param {(x: number, y: number) => void} put @returns {void} */
function bresenhamMajorX(x1, y1, dx, dy, put) {
  let x = x1;
  let y = y1;
  const fp = Math.abs(2 * dy);
  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const end = x + dx;
  const sb = fp - Math.abs(2 * dx);
  let err = dx >= 0 ? fp - dx : fp + dx;
  put(x, y);
  while (x !== end) {
    if (err >= 0) { y += stepY; err += sb; }
    else err += fp;
    x += stepX;
    put(x, y);
  }
}

/**
 * `MC_grpDrawLine` (Bresenham inclusive endpoints in device space).
 * @param {Fb565Like} fb
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @param {number} word
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function drawLine565(fb, x1, y1, x2, y2, word) {
  const bx0 = Math.max(0, Math.min(x1, x2));
  const bx1 = Math.min(fb.width, Math.max(x1, x2) + 1);
  const by0 = Math.max(0, Math.min(y1, y2));
  const by1 = Math.min(fb.height, Math.max(y1, y2) + 1);
  if (bx1 <= bx0 || by1 <= by0) return 'none';
  /** @type {number[]} */
  const pixels = [];
  /** @param {number} x @param {number} y @returns {void} */
  const put = (x, y) => {
    if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) pixels.push(x, y);
  };
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dy) > Math.abs(dx)) bresenhamMajorY(x1, y1, dx, dy, put);
  else bresenhamMajorX(x1, y1, dx, dy, put);
  if (fb.exact && fb.lock(bx0, by0, bx1, by1)) {
    for (let i = 0; i < pixels.length; i += 2) fb.set(pixels[i], pixels[i + 1], word);
    fb.commit();
    return 'exact';
  }
  const css = wordToCss565(word);
  for (let i = 0; i < pixels.length; i += 2) {
    canvasFillRectFallback(/** @type {RasterCanvasContext} */ (fb.ctx), { x: pixels[i] - fb.ox, y: pixels[i + 1] - fb.oy, w: 1, h: 1 }, css, 1);
  }
  return 'fallback';
}

/**
 * `DM_DrawRectRGB` -> 4 inclusive Bresenham edges with negative-extent flip.
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} word
 * @returns {string}
 */
export function drawRect565(fb, x, y, w, h, word) {
  let ew = (w | 0) - 1;
  let eh = (h | 0) - 1;
  let x0 = (x | 0) + fb.ox;
  let y0 = (y | 0) + fb.oy;
  if (ew < 0) { x0 += ew; ew = -ew; }
  if (eh < 0) { y0 += eh; eh = -eh; }
  const x2 = x0 + ew;
  const y2 = y0 + eh;
  return withFb565Batch(fb, x0, y0, x2 + 1, y2 + 1, () => worstStatus([
    drawLine565(fb, x0, y0, x0, y2, word),
    drawLine565(fb, x2, y0, x2, y2, word),
    drawLine565(fb, x0, y0, x2, y0, word),
    drawLine565(fb, x0, y2, x2, y2, word),
  ]));
}

/** @param {Fb565Like} fb @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r @returns {number[]} */
function collectRoundArcPoints(fb, x, y, w, h, r) {
  const r2 = r * r;
  const pts = [];
  const leftEnd = x + r - 1;
  const topEnd = y + r - 1;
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
  return pts;
}

/**
 * `DM_FillRoundRectRGB` (arc pixels + 3 rectangular bands, percent alpha).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @param {number} pct
 * @param {number} rgb
 * @param {number} word
 * @param {(src: number, dst: number, mode: number, alpha: number) => number} procPixelBlending
 * @returns {string}
 */
export function fillRoundRect565(fb, x, y, w, h, r, pct, rgb, word, procPixelBlending) {
  const p = pct & 0xff;
  if (p === 0) return 'none';
  const dx = (x | 0) + fb.ox;
  const dy = (y | 0) + fb.oy;
  const iw = w | 0;
  const ih = h | 0;
  const ir = r | 0;
  const a = pctToAlphaByte(p);
  const run = () => {
    const statuses = [];
    if (ir > 0) {
      const pts = collectRoundArcPoints(fb, dx, dy, iw, ih, ir);
      if (pts.length > 0) {
        let bx0 = Infinity;
        let by0 = Infinity;
        let bx1 = -Infinity;
        let by1 = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          bx0 = Math.min(bx0, pts[i]);
          bx1 = Math.max(bx1, pts[i] + 1);
          by0 = Math.min(by0, pts[i + 1]);
          by1 = Math.max(by1, pts[i + 1] + 1);
        }
        if (fb.exact && fb.lock(bx0, by0, bx1, by1)) {
          for (let i = 0; i < pts.length; i += 2) {
            const px = pts[i];
            const py = pts[i + 1];
            fb.set(px, py, p === 0xff ? word : procPixelBlending(word, fb.get(px, py), 0, a));
          }
          fb.commit();
          statuses.push('exact');
        } else {
          const css = css565(rgb);
          const alpha01 = p === 0xff ? 1 : fallbackPctAlpha(p);
          for (let i = 0; i < pts.length; i += 2) {
            canvasFillRectFallback(fb.ctx, { x: pts[i] - fb.ox, y: pts[i + 1] - fb.oy, w: 1, h: 1 }, css, alpha01);
          }
          statuses.push('fallback');
        }
      }
    }
    const bandW = iw + 1 - 2 * ir;
    const bandH = ih + 1 - 2 * ir;
    const bands = [[dx + ir, dy, bandW, ir], [dx, dy + ir, iw, bandH], [dx + ir, dy + ih + 1 - ir, bandW, ir - 1]];
    for (const [bx, by, bw, bh] of bands) {
      statuses.push(p === 0xff ? fillOpaque565(fb, bx, by, bw, bh, word) : fillAlphaPct565(fb, bx, by, bw, bh, p, rgb));
    }
    return worstStatus(statuses);
  };
  if (fb.exact && (p !== 0xff || ir > 0)) {
    const ux0 = Math.min(dx - 1, dx + ir);
    const uy0 = Math.min(dy - 1, dy + ir);
    const ux1 = Math.max(dx + iw + 1, dx + 2 * ir);
    const uy1 = Math.max(dy + ih + 1, dy + 2 * ir);
    return withFb565Batch(fb, ux0, uy0, ux1, uy1, run);
  }
  return run();
}

/**
 * `MenuFrame_drawRoundLineRect` (4 border edges + interior, corners untouched).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} lineRgb
 * @param {number} bodyRgb
 * @param {number} pct
 * @returns {string}
 */
export function drawRoundLineRect565(fb, x, y, w, h, lineRgb, bodyRgb, pct) {
  const ox = fb.ox;
  const oy = fb.oy;
  const ix = x | 0;
  const iy = y | 0;
  const iw = w | 0;
  const ih = h | 0;
  return withFb565Batch(fb, ix + ox, iy + oy, ix + iw + ox, iy + ih + oy, () => worstStatus([
    fillAlphaPct565(fb, ((ix + 1) | 0) + ox, iy + oy, (iw - 2) | 0, 1, pct, lineRgb),
    fillAlphaPct565(fb, ix + ox, ((iy + 1) | 0) + oy, 1, (ih - 2) | 0, pct, lineRgb),
    fillAlphaPct565(fb, ((ix - 1 + iw) | 0) + ox, ((iy + 1) | 0) + oy, 1, (ih - 2) | 0, pct, lineRgb),
    fillAlphaPct565(fb, ((ix + 1) | 0) + ox, ((iy - 1 + ih) | 0) + oy, (iw - 2) | 0, 1, pct, lineRgb),
    fillAlphaPct565(fb, ((ix + 1) | 0) + ox, ((iy + 1) | 0) + oy, (iw - 2) | 0, (ih - 2) | 0, pct, bodyRgb),
  ]));
}

/**
 * `DM_ProdLcdMosaic` (565 block sampler driven by caller's `rand(lo, hi)`).
 * @param {Fb565Like} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} block
 * @param {(lo: number, hi: number) => number} rand
 * @param {string} [label]
 * @returns {'exact' | 'none'}
 */
export function prodLcdMosaic565(fb, x, y, w, h, block, rand, label = 'raster565') {
  if (!(block > 0)) return 'none';
  const ix = x | 0;
  const iy = y | 0;
  const iw = w | 0;
  const ih = h | 0;
  const ib = block | 0;
  const rw = iw % ib;
  const rh = ih % ib;
  if (typeof rand !== 'function') throw new TypeError(`${label}: mosaic needs the UM_Rand stream`);
  const sx = rand(0, rw > 0 ? rw - 1 : ib >> 2);
  const sy = rand(0, rh > 0 ? rh - 1 : ib >> 2);
  const cols = Math.trunc(iw / ib) + (rw !== 0 ? 1 : 0);
  const rows = Math.trunc(ih / ib) + (rh !== 0 ? 1 : 0);
  const dx = ix + fb.ox;
  const dy = iy + fb.oy;
  const clip = (rw | rh) !== 0 ? [dx, dy, dx + iw, dy + ih] : [0, 0, fb.width, fb.height];
  const cx0 = Math.max(0, clip[0]);
  const cy0 = Math.max(0, clip[1]);
  const cx1 = Math.min(fb.width, clip[2]);
  const cy1 = Math.min(fb.height, clip[3]);
  if (cx1 <= cx0 || cy1 <= cy0 || rows <= 0 || cols <= 0) return 'none';
  if (!fb.exact || !fb.lock(cx0, cy0, cx1, cy1)) return 'none';
  for (let i = 0; i < rows; i += 1) {
    const by = dy + i * ib;
    for (let j = 0; j < cols; j += 1) {
      const bx = dx + j * ib;
      const spx = bx + sx;
      const spy = by + sy;
      if (spx < cx0 || spx >= cx1 || spy < cy0 || spy >= cy1) continue;
      const word = fb.get(spx, spy);
      const yEnd = Math.min(by + ib, cy1);
      const xEnd = Math.min(bx + ib, cx1);
      for (let yy = Math.max(by, cy0); yy < yEnd; yy += 1) {
        for (let xx = Math.max(bx, cx0); xx < xEnd; xx += 1) fb.set(xx, yy, word);
      }
    }
  }
  fb.commit();
  return 'exact';
}
