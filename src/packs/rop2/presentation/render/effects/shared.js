// @ts-check
/** effects shared — split module (see facade for the full native-source header). */
import { fbClipBounds565, getBlendTable565 } from '../../../../../platform/primitives/rgb565.js';
import { EFFECT_WIDE_BLEND_NAMES as PLATFORM_EFFECT_WIDE_BLEND_NAMES, effectBlendTableValue as platformEffectBlendTableValue, paintOneWidePart as platformPaintOneWidePart, paintRoomBackground as platformPaintRoomBackground, paintWidePartOp as platformPaintWidePartOp } from '../../../../../platform/primitives/raster565.js';
import { pctToAlpha255 } from '../../../../../platform/primitives/alpha-domains.js';
import { rop2Css565, dmFillRectAlphaRGB } from '../prim565.js';

/**
 * @typedef {Record<string, any>} FxCamState - session camFx view (snapshot().camFx).
 * @typedef {Record<string, any>} FxOverlayOp - one planned overlay op.
 * @typedef {{ has: (name: string) => boolean }} FxContainerNames - manifest record-name set.
 * @typedef {(name: string) => any} FxParseDefinition
 * @typedef {{ containerNames: FxContainerNames, parseDefinition: FxParseDefinition }} FxResolverOpts
 * @typedef {(w: number, h: number) => any} FxMakeTemp
 */


/** Two EvtSpr slots (the `ev[0x458] > 1` guard at 0x3e7e8). */
export const EFFECT_SLOT_COUNT = 2;


/** SP_drawSprite anchor on this path (hardcoded 0x12 at 0x3bf08). */
export const EFFECT_ANCHOR = 0x12;


/**
 * @param {number} byte
 * @returns {number}
 */
export const toS8 = (byte) => (byte << 24) >> 24;


/**
 * @param {any} id
 * @returns {string}
 */
export const pad2 = (id) => String(id).padStart(2, '0');


/** The op56 focus-line overlay pair (EventMgr_loadFocusLine 0x3bde8 stages
 *  `s/SPR_CCTR` + `i/IMG_CCTR`, 0x86010/0x86020). */
export const FOCUS_LINE_SPRITE = 's/SPR_CCTR';

export const FOCUS_LINE_IMAGE = 'i/IMG_CCTR';


/** SP_drawSprite anchor on the focus-line path (hardcoded 0x12 at 0x3bbd4). */
export const FOCUS_LINE_ANCHOR = 0x12;


/* ------------------------------------------- wide parts: the DM_DrawEffect path
 *
 * A wide part's bytes map to DM_DrawEffect args at SP_drawSprite 0x72114-0x721a0
 * (verified against the disassembly, see intro-sprite-fix.md):
 *   flip   = EFFECT_MODE[p8 & 3]      -> part.mode (0x10 plain, 8 H, 4 V)
 *   angle  = p6 << 1                  -> effectParams.arg6 (rotation, degrees)
 *   scaleX = p4 << 2, scaleY = p5 << 2 -> effectParams.arg4/arg5 (percent)
 *   blend  = p8 >> 2                  -> part.scale (DM blend-mode slot)
 *   alpha  = p7                       -> effectParams.arg7 (ALPHA BYTE 0..255)
 *   mode 5 + anchor 0x12 are hardcoded (0x72180/0x72184).
 *
 * Three port traps, all of which the old painter fell into:
 * 1. `part.scale` is the blend slot, not a scale, and the alpha is the p7
 *    BYTE (part.alpha255; the p7 byte reaches GM_DrawEffectClip as the alpha
 *    arg, 0x72190). Read them here.
 * 2. Placement is uniformly CENTRED (GM_DrawEffectClip dispatch 0x4bcc0 ->
 *    leaves 0x51b04/0x50010 hardcoded anchor 0x12 -> GM_CalcAnchor 0x4ad64:
 *    x -= w>>1, y -= h>>1). Paint at drawSpriteCell's left/top/boxW/boxH —
 *    never re-derive it here.
 * 3. The blend runs in the 565 domain through the DM_SetBlendingTable565 table
 *    (identity slot order, built once by DM_Initialize 0x37fac) with the leaf
 *    alpha quantize (R/B alpha>>3, green (alpha&0xF8)>>2, dst-green LSB
 *    dropped) and the opaque-iff-alpha>=248 rule. Canvas composites
 *    ('multiply' etc.) work in sRGB bytes and miss by rounding, so exact
 *    parts are rasterized per-pixel below.
 */

/** DM blend slots (full 18-slot table; canonical definition in `raster565.js`). */
export const EFFECT_WIDE_BLEND_NAMES = PLATFORM_EFFECT_WIDE_BLEND_NAMES;


/** One blend-table entry T(blend, src5, dst5) for Pack 2 (`mode5Divisor: 32`, `FF-08`). */
/**
 * @param {number} blend
 * @param {number} s
 * @param {number} d
 * @returns {(number|null)}
 */
export function effectBlendTableValue(blend, s, d) {
  return platformEffectBlendTableValue(blend, s, d, 32);
}


export const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);

export const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);


/**
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function defaultEffectTempFactory(w, h) {
  const doc = typeof document === 'undefined' ? null : document;
  if (!doc) {
    throw new Error('rop2 effects: wide-part raster needs a temp canvas (pass makeTemp; no document in this lane)');
  }
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}


/**
 * @param {any} ctx
 * @param {any} plan
 * @param {any} part
 * @param {any} image
 * @param {any} makeTemp
 * @returns {any}
 */
export function paintOneWidePart(ctx, plan, part, image, makeTemp) {
  return platformPaintOneWidePart(ctx, plan, part, image, makeTemp);
}


/** Shared wide-part paint op (backed by `src/platform/primitives/raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} part
 * @param {any} image
 * @param {FxMakeTemp} makeTemp
 * @param {string} label
 * @returns {any}
 */
export function paintWidePartOp(ctx, part, image, makeTemp = defaultEffectTempFactory, label = 'room') {
  return platformPaintWidePartOp(ctx, part, image, makeTemp, label);
}


/** Map_drawMapImg / Map_EffdrawMap background blit (backed by `raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} image
 * @param {any} opts
 * @returns {any}
 */
export function paintRoomBackground(ctx, image, opts = {}) {
  return platformPaintRoomBackground(ctx, image, { makeTemp: defaultEffectTempFactory, ...opts });
}


/**
 * @param {number} color
 * @returns {string}
 */
export function color24ToCss(color) {
  // Every pack-2 fill stores the packed RGB565 pen (MC_grpGetPixelFromRGB
  // @0x77e68): the canvas colour is that word, replicated (prim565.js).
  return rop2Css565((color >>> 0) & 0x00ffffff);
}


/**
 * Device rect for a `ctx.fb.words` fast path: the requested rect clipped to
 * the framebuffer and `fb.clip` (`fbClipBounds565`). Null when the fb cannot
 * be addressed as words (the caller keeps its Canvas2D loop); an empty
 * intersection still returns a rect so the caller's loops no-op in place
 * instead of falling back to a full-frame `getImageData`.
 */
/**
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function fbWordsRect(fb, x, y, w, h) {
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


/** `paintFadeOverlay` modes 1..17 straight on `fb.words`: the same
 *  blend-table + quantised-alpha math as the Canvas2D loop below, read and
 *  written as 565 words (the dst fields are the exact inverse of the
 *  replicate-expanded bytes that loop reads). False when not word-addressable. */
/**
 * @param {any} fb
 * @param {number} color
 * @param {number} alpha01
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @returns {boolean}
 */
function paintFadeOverlayWords(fb, color, alpha01, w, h, mode) {
  const r = fbWordsRect(fb, 0, 0, w, h);
  if (!r) return false;
  const T = getBlendTable565(32);
  const base = mode << 10;
  const unsigned = color >>> 0; // validated native/mobile word is 0x00RRGGBB
  const sRBase = base + ((((unsigned >>> 16) & 0xff) >> 3) << 5);
  const sGBase = base + ((((unsigned >>> 8) & 0xff) >> 3) << 5);
  const sBBase = base + (((unsigned & 0xff) >> 3) << 5);
  const alpha255 = Math.min(255, Math.max(0, Math.trunc(alpha01 * 255)));
  const a5 = alpha255 >> 3;
  const a6 = (alpha255 & 0xf8) >> 2;
  if (a5 === 31) {
    for (let y = r.y0; y < r.y1; y += 1) {
      let p = y * r.width + r.x0;
      for (let x = r.x0; x < r.x1; x += 1, p += 1) {
        const word = r.words[p];
        const tR = T[sRBase + (word >> 11)];
        const tG = T[sGBase + (((word >> 5) & 0x3f) >> 1)];
        const tB = T[sBBase + (word & 0x1f)];
        r.words[p] = (((tR & 0x1f) << 11) | (((tG << 1) & 0x3f) << 5) | (tB & 0x1f)) & 0xffff;
      }
    }
  } else {
    const a5inv = 31 - a5;
    const a6inv = 62 - a6;
    for (let y = r.y0; y < r.y1; y += 1) {
      let p = y * r.width + r.x0;
      for (let x = r.x0; x < r.x1; x += 1, p += 1) {
        const word = r.words[p];
        const dR = word >> 11;
        const dG5 = ((word >> 5) & 0x3f) >> 1;
        const dB = word & 0x1f;
        const tR = T[sRBase + dR];
        const tG = T[sGBase + dG5];
        const tB = T[sBBase + dB];
        const oR = ((tR * a5 + dR * a5inv) >> 5) & 0x1f;
        const oG = (((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f;
        const oB = ((tB * a5 + dB * a5inv) >> 5) & 0x1f;
        r.words[p] = ((oR << 11) | (oG << 5) | oB) & 0xffff;
      }
    }
  }
  return true;
}


/** Fullscreen map-fade / PTone overlay.
 *
 * mode 0 is DM_FillRectAlphaRGB (ordinary source-over). PTone modes 8/10/11
 * are DM_FillRectBlendingAlphaRGB / DM_FillRectBlendingRGB: apply the same
 * 32x32 RGB565 lookup table and quantised alpha lerp as the exact wide-part
 * rasterizer above. In particular, mode 8 is subtractive; painting its
 * purple source as an opaque CSS rectangle used to replace the whole opening
 * frame with #6f19e8 instead of blending it with the picture underneath.
 */
/**
 * @param {any} ctx
 * @param {number} color
 * @param {number} alpha01
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @returns {any}
 */
export function paintFadeOverlay(ctx, color, alpha01, w, h, mode = 0) {
  if (!(alpha01 > 0)) return { overlay: 'none', alpha: 0 };
  if (mode !== 0 && Number.isInteger(mode) && mode > 0 && mode <= 17) {
    // Rop2Fb565 lane: same 565 math straight on the words, no readback.
    if (paintFadeOverlayWords(ctx?.fb, color, alpha01, w, h, mode)) {
      return { overlay: 'fade', color: color >>> 0, alpha: alpha01, mode, w, h };
    }
    const dst = ctx.getImageData(0, 0, w, h);
    const dp = dst.data;
    const T = getBlendTable565(32);
    const base = mode << 10;
    const unsigned = color >>> 0; // validated native/mobile word is 0x00RRGGBB
    const sRBase = base + ((((unsigned >>> 16) & 0xff) >> 3) << 5);
    const sGBase = base + ((((unsigned >>> 8) & 0xff) >> 3) << 5);
    const sBBase = base + (((unsigned & 0xff) >> 3) << 5);
    const alpha255 = Math.min(255, Math.max(0, Math.trunc(alpha01 * 255)));
    const a5 = alpha255 >> 3;
    const a5inv = 31 - a5;
    const a6 = (alpha255 & 0xf8) >> 2;
    const a6inv = 62 - a6;
    const opaque = a5 === 31;
    if (opaque) {
      for (let i = 0; i < dp.length; i += 4) {
        const tR = T[sRBase + (dp[i] >> 3)];
        const tG = T[sGBase + (dp[i + 1] >> 3)];
        const tB = T[sBBase + (dp[i + 2] >> 3)];
        dp[i] = UP5[tR & 0x1f];
        dp[i + 1] = UP6[(tG << 1) & 0x3f];
        dp[i + 2] = UP5[tB & 0x1f];
        dp[i + 3] = 255;
      }
    } else {
      for (let i = 0; i < dp.length; i += 4) {
        const dR = dp[i] >> 3;
        const dG5 = dp[i + 1] >> 3;
        const dB = dp[i + 2] >> 3;
        const tR = T[sRBase + dR];
        const tG = T[sGBase + dG5];
        const tB = T[sBBase + dB];
        dp[i] = UP5[((tR * a5 + dR * a5inv) >> 5) & 0x1f];
        dp[i + 1] = UP6[(((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f];
        dp[i + 2] = UP5[((tB * a5 + dB * a5inv) >> 5) & 0x1f];
        dp[i + 3] = 255;
      }
    }
    ctx.putImageData(dst, 0, 0);
    return { overlay: 'fade', color: unsigned, alpha: alpha01, mode, w, h };
  }
  // mode 0 = DM_FillRectAlphaRGB (EventMgr_Render @0x3fd64): the 565
  // read-modify-write at the PERCENT, never canvas source-over.
  const pct = Math.round(Math.min(1, Math.max(0, alpha01)) * 100);
  if (fbWordsRect(ctx?.fb, 0, 0, w, h)) {
    // Same PERCENT->byte + lerp math as dmFillRectAlphaRGB, on the words.
    fillRectAlphaRGB565(ctx, 0, 0, w, h, (color >>> 0) & 0xffffff, pct);
  } else {
    dmFillRectAlphaRGB(ctx, 0, 0, w, h, pct, (color >>> 0) & 0xffffff);
  }
  return { overlay: 'fade', color: color >>> 0, alpha: alpha01, mode, w, h };
}


/**
 * @param {number} v
 * @returns {number}
 */
export const s8 = (v) => ((v & 0xff) << 24) >> 24;

/**
 * @param {number} a
 * @param {number} b
 * @returns {number}
 */
export const cdiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));


/** DM_FillRectAlphaRGB 0x33d14 percent -> byte (`alpha-domains.js`). */
/**
 * @param {number} pct
 * @returns {number}
 */
export function rop2PercentToAlpha255(pct) {
  return pctToAlpha255(pct);
}


/**
 * @param {number} v
 * @returns {number}
 */
export const s16 = (v) => ((v & 0xffff) << 16) >> 16;


/** DM_FillRectAlphaRGB 0x33d14, 565 arm 0x33ecc-0x33f54: a = pct*255/100,
 *  out R5 = (inv*R8d + a*R8s)>>11, G6 = (inv*G8d + a*G8s)>>10, B5 likewise,
 *  with d8 = d5<<3 / g6<<2 and inv = 255-a. pct 0 draws nothing (0x33d28). */
/**
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {...number} tail
 * @returns {number}
 */
export function fillRectAlphaRGB565(ctx, x, y, w, h, ...tail) {
  const [color, pct] = tail;
  const a = rop2PercentToAlpha255(pct);
  if ((pct & 0xff) === 0) return 0;
  // Rop2Fb565 lane: identical percent lerp on the words (dst fields are the
  // exact inverse of the expanded bytes read below), `fb.clip` honoured.
  const rect = fbWordsRect(ctx?.fb, x, y, w, h);
  if (rect) {
    const inv = 255 - a;
    const unsigned = color >>> 0;
    const sR = (unsigned >>> 16) & 0xff;
    const sG = (unsigned >>> 8) & 0xff;
    const sB = unsigned & 0xff;
    for (let yy = rect.y0; yy < rect.y1; yy += 1) {
      let p = yy * rect.width + rect.x0;
      for (let xx = rect.x0; xx < rect.x1; xx += 1, p += 1) {
        const word = rect.words[p];
        const r5 = ((inv * (((word >> 11) & 0x1f) << 3) + a * sR) >> 11) & 0x1f;
        const g6 = ((inv * (((word >> 5) & 0x3f) << 2) + a * sG) >> 10) & 0x3f;
        const b5 = ((inv * ((word & 0x1f) << 3) + a * sB) >> 11) & 0x1f;
        rect.words[p] = ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
      }
    }
    return (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
  }
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(cw, x + w);
  const y1 = Math.min(ch, y + h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const inv = 255 - a;
  const unsigned = color >>> 0;
  const sR = (unsigned >>> 16) & 0xff;
  const sG = (unsigned >>> 8) & 0xff;
  const sB = unsigned & 0xff;
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const dp = img.data;
  for (let i = 0; i < dp.length; i += 4) {
    const r5 = ((inv * ((dp[i] >> 3) << 3) + a * sR) >> 11) & 0x1f;
    const g6 = ((inv * ((dp[i + 1] >> 2) << 2) + a * sG) >> 10) & 0x3f;
    const b5 = ((inv * ((dp[i + 2] >> 3) << 3) + a * sB) >> 11) & 0x1f;
    dp[i] = UP5[r5];
    dp[i + 1] = UP6[g6];
    dp[i + 2] = UP5[b5];
    dp[i + 3] = 255;
  }
  ctx.putImageData(img, x0, y0);
  return (x1 - x0) * (y1 - y0);
}
