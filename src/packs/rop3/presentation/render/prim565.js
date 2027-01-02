// @ts-check
/*
 * Pack-3 (검은방 3) DM_* drawing primitives, byte-exact in the RGB565 domain.
 *
 * Pack 3 ships its own guest (`.analysis/rop3/native/guest3.arm32`), so every
 * primitive is re-proven against THAT binary: tools/rop-audit/rop3-primitives-
 * cpu.py runs DM_Initialize @0x3f5e0 and each routine under Unicorn on a real
 * 240x400 565 framebuffer and writes tests/fixtures/rop3-parity-primitives/
 * native-vectors.json, replayed by tests/rop3-parity-primitives.test.js.
 *
 * Verdict of that run against pack 2's vectors (same seeded inputs):
 *  - IDENTICAL (re-exported from src/render/rop2/prim565.js, which stays
 *    untouched): MC_grpGetPixelFromRGB @0x91be0 (565 pack), DM_FillRectRGB
 *    @0x3e2b4, DM_FillRectAlphaRGB @0x39260, DM_DrawRectAlphaRGB @0x394c8,
 *    DM_DrawRectRGB @0x3de8c, DM_DrawLineRGB @0x3f54c, DM_FillRoundRectRGB
 *    @0x3e7b0, DM_ProdLcdMosaic @0x3f118, and DM_ProcPixelBlending @0x386e4
 *    for every mode except 5.
 *  - DIFFERENT (pack-3 variants below):
 *    1. DM_SetBlendingTable565 @0x3b6c4, mode 5 arm @0x3b8d0: pack 3's colour
 *       dodge divides by (31 - s) (`[sp,#0x3c]`), with s == 31 skipping the
 *       divide (`cmp r6,#0x1f / ldreq r0,[sp,#0x30]`), then clamps to 31
 *       (@0x3b8f0). Pack 2 divides by (32 - s). Every reader of the table
 *       (DM_ProcPixelBlending, DM_FillRectBlending*, GM_DrawImageBlending*565)
 *       inherits it.
 *    2. DM_FillRectBlendingAlphaRGB @0x39570: an alpha BYTE of 0 returns
 *       before any store (`ldrb r7,[sp,#0x78] / cmp r7,#0 / beq` @0x39588..
 *       0x395c4); pack 2 still runs the opaque table blend there. Hence also
 *       DM_DrawRectBlendingAlphaRGB @0x3991c (four edges through it).
 */

import {
  blendTableValue565,
  colorNumber,
  createArrayFb565,
  createCanvasFb565,
  css565,
  expand565,
  getBlendTable565,
  isFb565,
  pack565,
  pctToAlphaByte,
  procPixelBlending565,
  quantize888,
  withFb565Batch,
} from '../../../../platform/primitives/rgb565.js';
import {
  drawLine565,
  drawRect565,
  drawRoundLineRect565,
  fillAlphaPct565,
  fillBlend565,
  fillOpaque565,
  fillRoundRect565,
  paintOneWidePart as platformPaintOneWidePart,
  paintRoomBackground as platformPaintRoomBackground,
  paintWidePartOp as platformPaintWidePartOp,
  prodLcdMosaic565,
  worstStatus,
} from '../../../../platform/primitives/raster565.js';
import { assertAlpha255 } from '../../../../platform/primitives/alpha-domains.js';

export function rop3Pack565(/** @type {any} */ rgb) { return pack565(rgb); }
export function rop3Expand565(/** @type {any} */ word) { return expand565(word); }
export function rop3Quantize888(/** @type {any} */ color) { return quantize888(color); }
export function rop3Css565(/** @type {any} */ color) { return css565(color); }
export function rop3ColorNumber(/** @type {any} */ color) { return colorNumber(color); }
export function rop3PctToAlpha(/** @type {any} */ pct) { return pctToAlphaByte(pct); }
export function rop3ArrayFb565(/** @type {any} */ width, /** @type {any} */ height, /** @type {any} */ data = new Uint16Array(width * height)) {
  return createArrayFb565(width, height, data);
}
export function rop3Fb565(/** @type {any} */ ctx) {
  return createCanvasFb565(ctx, { defaultW: 240, defaultH: 400 });
}

/* ------------------------------------------------------------ blend table */

/* DM_SetBlendingTable565 @0x3b6c4 entry (mode, s5, d5) for pack 3: the
 *  pack-2 formulas except mode 5 (@0x3b8d0, divides by 31 - s). Returns null outside 0..17. */
export function rop3BlendTableValue(/** @type {any} */ mode, /** @type {any} */ s, /** @type {any} */ d) {
  return blendTableValue565(mode, s, d, { mode5Divisor: 31 });
}

function table() {
  return getBlendTable565(31);
}

/* DM_ProcPixelBlending @0x386e4, 565 arm @0x38844 (over pack 3's table). */
export function rop3ProcPixelBlending(/** @type {any} */ src, /** @type {any} */ dst, /** @type {any} */ mode, /** @type {any} */ alpha) {
  return procPixelBlending565(src, dst, mode, alpha, { table: table(), zeroAlphaNoop: false });
}

/* ------------------------------------------------------------ targets */

const asFb = (/** @type {any} */ target) => (isFb565(target) ? target : rop3Fb565(target));
export const rop3AsFb565 = asFb;
const worst = worstStatus;

export function dmFillRectRGB(/** @type {any} */ target, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color) {
  const fb = asFb(target);
  return fillOpaque565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pack565(colorNumber(color)));
}

/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} pct
 * @param {any} color
 */
export function dmFillRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return fillAlphaPct565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pct, colorNumber(color));
}

/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} pct
 * @param {any} color
 */
export function dmDrawRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectAlphaRGB(fb, x, y, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y - 1 + h, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y, 1, h, pct, color),
    dmFillRectAlphaRGB(fb, x - 1 + w, y, 1, h, pct, color),
  ]));
}

export function dmDrawLineRGB(/** @type {any} */ target, /** @type {any} */ x1, /** @type {any} */ y1, /** @type {any} */ x2, /** @type {any} */ y2, /** @type {any} */ color) {
  const fb = asFb(target);
  return drawLine565(fb, (x1 | 0) + fb.ox, (y1 | 0) + fb.oy, (x2 | 0) + fb.ox, (y2 | 0) + fb.oy, pack565(colorNumber(color)));
}

export function dmDrawRectRGB(/** @type {any} */ target, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color) {
  const fb = asFb(target);
  return drawRect565(fb, x, y, w, h, pack565(colorNumber(color)));
}

/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} r
 * @param {any} pct
 * @param {any} color
 */
export function dmFillRoundRectRGB(target, x, y, w, h, r, pct, color) {
  const fb = asFb(target);
  const rgb = colorNumber(color);
  return fillRoundRect565(fb, x, y, w, h, r, pct, rgb, pack565(rgb), rop3ProcPixelBlending);
}

/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} block
 * @param {any} rand
 */
export function dmProdLcdMosaic(target, x, y, w, h, block, rand) {
  return prodLcdMosaic565(asFb(target), x, y, w, h, block, rand, 'rop3 prim565');
}

/* DM_FillRectBlendingRGB @0x38fb0: opaque table blend over pack 3's table. */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} mode
 * @param {any} color
 */
export function dmFillRectBlendingRGB3(target, x, y, w, h, mode, color) {
  const fb = asFb(target);
  return fillBlend565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, 0xff, colorNumber(color), {
    lerp: false,
    table: table(),
    zeroAlphaNoop: false,
    mode5Divisor: 31,
    label: 'rop3 prim565',
  });
}

/* DM_FillRectBlendingAlphaRGB @0x39570: alpha byte 0 is a no-op; else the
 *  table blend lerped by a5 = alpha>>3 (opaque when a5 > 30). */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} mode
 * @param {any} alpha
 * @param {any} color
 */
export function dmFillRectBlendingAlphaRGB3(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return fillBlend565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, alpha, colorNumber(color), {
    lerp: true,
    table: table(),
    zeroAlphaNoop: true,
    mode5Divisor: 31,
    label: 'rop3 prim565',
  });
}

/* DM_DrawRectBlendingAlphaRGB @0x3991c: four edges (top, bottom, left,
 *  right) through DM_FillRectBlendingAlphaRGB. */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} mode
 * @param {any} alpha
 * @param {any} color
 */
export function dmDrawRectBlendingAlphaRGB3(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectBlendingAlphaRGB3(fb, x, y, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x, y - 1 + h, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x, y, 1, h, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x - 1 + w, y, 1, h, mode, alpha, color),
  ]));
}

/* ------------------------------------------------------------ Constant_* */

const s16 = (/** @type {any} */ v) => ((v | 0) << 16) >> 16;

/* Constant_drawBorderRect @0x345bc (x, y, w, h, t s16, colour, pct byte):
 *  DM_FillRectAlphaRGB top (x, y, w, t), left (x, y+t, t, h-t), right
 *  (x+w-t, y+t, t, h-t), bottom (x+t, y+h-t, w-2t, t). */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} t
 * @param {any} color
 * @param {any} pct
 */
export function rop3ConstantDrawBorderRect(target, x, y, w, h, t, color, pct) {
  const fb = asFb(target);
  const k = s16(t); const p = pct & 0xff;
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectAlphaRGB(fb, x, y, w, k, p, color),
    dmFillRectAlphaRGB(fb, x, y + k, k, h - k, p, color),
    dmFillRectAlphaRGB(fb, x + w - k, y + k, k, h - k, p, color),
    dmFillRectAlphaRGB(fb, x + k, y + h - k, w - 2 * k, k, p, color),
  ]));
}

/* Constant_fillBorderRect @0x344a4 (x, y, w, h, t, colour, fill, pct): the
 *  four border bands, then the body (x+t, y+t, w-2t, h-2t) in `fill`. */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} t
 * @param {any} color
 * @param {any} fill
 * @param {any} pct
 */
export function rop3ConstantFillBorderRect(target, x, y, w, h, t, color, fill, pct) {
  const fb = asFb(target);
  const k = s16(t); const p = pct & 0xff;
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    rop3ConstantDrawBorderRect(fb, x, y, w, h, k, color, p),
    dmFillRectAlphaRGB(fb, x + k, y + k, w - 2 * k, h - 2 * k, p, fill),
  ]));
}

/* Constant_drawBorderRectBlending @0x34d1c (x, y, w, h, t, colour, mode
 *  byte): the same four bands through DM_FillRectBlendingRGB. */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} t
 * @param {any} color
 * @param {any} mode
 */
export function rop3ConstantDrawBorderRectBlending(target, x, y, w, h, t, color, mode) {
  const fb = asFb(target);
  const k = s16(t); const m = mode & 0xff;
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectBlendingRGB3(fb, x, y, w, k, m, color),
    dmFillRectBlendingRGB3(fb, x, y + k, k, h - k, m, color),
    dmFillRectBlendingRGB3(fb, x + w - k, y + k, k, h - k, m, color),
    dmFillRectBlendingRGB3(fb, x + k, y + h - k, w - 2 * k, k, m, color),
  ]));
}

/* Constant_drawRoundRect @0x34c58 (x, y, w, h, colour): DM_SetFgColor then
 *  four opaque DM_FillRect @0x3ebd0 (MC_grpFillRect with the fg word) — top
 *  (x+1, y, w-2, 1), left (x, y+1, 1, h-2), right (x+w-1, y+1, 1, h-2),
 *  bottom (x+1, y+h-1, w-2, 1); the four corner pixels are never touched. */
export function rop3ConstantDrawRoundRect(/** @type {any} */ target, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color) {
  const fb = asFb(target);
  return worst([
    dmFillRectRGB(fb, x + 1, y, w - 2, 1, color),
    dmFillRectRGB(fb, x, y + 1, 1, h - 2, color),
    dmFillRectRGB(fb, x + w - 1, y + 1, 1, h - 2, color),
    dmFillRectRGB(fb, x + 1, y + h - 1, w - 2, 1, color),
  ]);
}

/* MenuFrame_drawRoundLineRect @0x788cc — backed by shared `drawRoundLineRect565`. */
/**
 * @param {any} target
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} line
 * @param {any} body
 * @param {any} pct
 */
export function rop3MenuFrameRoundLineRect(target, x, y, w, h, line, body, pct) {
  return drawRoundLineRect565(asFb(target), x, y, w, h, colorNumber(line), colorNumber(body), pct);
}

/* ------------------------------------------------------------ box blur */

/* DM_BoxBlurLCD @0x3c518 -> DM_BoxBlurLCD565 @0x3c29c (dst, n): n < 2 is
 *  raised to 2 (`movlt r2,#2` @0x3c2d8). Every output pixel (x, y) averages
 *  the n x n source window whose top-left is (x-1, y-1), clipped to the
 *  frame: R5, G6 and B5 are summed separately via O(W*H) 2D summed-area
 *  tables and each divided (__aeabi_idiv, truncation) by the in-bounds count
 *  (@0x3c400..0x3c488). Reads the untouched source (the result goes to the
 *  off-screen frame, memcpy'd back @0x3c504). Returns 'exact' | 'fallback' | 'none'. */
export function dmBoxBlurLCD(/** @type {any} */ target, /** @type {any} */ n) {
  const fb = asFb(target);
  const k = (n | 0) < 2 ? 2 : (n | 0);
  const W = fb.width; const H = fb.height;
  if (!(W > 0 && H > 0) || !Number.isFinite(W) || !Number.isFinite(H)) return 'none';
  if (!fb.exact || !fb.lock(0, 0, W, H)) return 'fallback'; // no audited canvas equivalent: frame left as is
  const W1 = W + 1;
  const satSize = W1 * (H + 1);
  const satR = new Int32Array(satSize);
  const satG = new Int32Array(satSize);
  const satB = new Int32Array(satSize);
  for (let y = 0; y < H; y += 1) {
    let runR = 0;
    let runG = 0;
    let runB = 0;
    const prevRow = y * W1;
    const curRow = (y + 1) * W1;
    for (let x = 0; x < W; x += 1) {
      const p = fb.get(x, y);
      runR += p >> 11;
      runG += (p >> 5) & 0x3f;
      runB += p & 0x1f;
      const c = curRow + x + 1;
      const u = prevRow + x + 1;
      satR[c] = satR[u] + runR;
      satG[c] = satG[u] + runG;
      satB[c] = satB[u] + runB;
    }
  }
  for (let y = 0; y < H; y += 1) {
    const y0 = y > 0 ? y - 1 : 0;
    const y1 = y - 1 + k < H ? y - 1 + k : H;
    const dy = y1 - y0;
    const r0 = y0 * W1;
    const r1 = y1 * W1;
    for (let x = 0; x < W; x += 1) {
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x - 1 + k < W ? x - 1 + k : W;
      const c = dy * (x1 - x0);
      const sumR = satR[r1 + x1] - satR[r0 + x1] - satR[r1 + x0] + satR[r0 + x0];
      const sumG = satG[r1 + x1] - satG[r0 + x1] - satG[r1 + x0] + satG[r0 + x0];
      const sumB = satB[r1 + x1] - satB[r0 + x1] - satB[r1 + x0] + satB[r0 + x0];
      const qr = Math.trunc(sumR / c);
      const qg = Math.trunc(sumG / c);
      const qb = Math.trunc(sumB / c);
      fb.set(x, y, ((qr << 11) | ((qg << 5) & 0x7e0) | (qb & 0x1f)) & 0xffff);
    }
  }
  fb.commit();
  return 'exact';
}

/* ------------------------------------------------------------ grey */

/* DM_GrayLcd565 @0x3a098 per 565 word (DM_GrayLcd @0x3a224, [lcd+0x86] == 1
 *  @0x3a234/@0x3a23c): ip = 3*((p & 0xf800) >> 8) + ((p & 0x7e0) >> 1) +
 *  ((p << 3) & 0xff) (@0x3a0e0-@0x3a0fc), Y = ip >> 3 = 3*R5 + 2*G6 + B5 (0..250;
 *  the Y & 0x300 white arm @0x3a104 is unreachable), out = R5 Y>>3, G6 Y>>2,
 *  B5 Y>>3 (@0x3a10c-@0x3a124). Unicorn: all 65536 words. */
export function rop3GrayWord565(/** @type {any} */ p) {
  const y = 3 * ((p >> 11) & 0x1f) + 2 * ((p >> 5) & 0x3f) + (p & 0x1f);
  return (((y >> 3) << 11) | ((y >> 2) << 5) | (y >> 3)) & 0xffff;
}

/* DM_GrayLcd @0x3a224 -> DM_GrayLcd565 @0x3a098 over the whole surface, in
 *  place (DM_GET_FRAME_BUFFER_INFO @0x37ab0 w x h, no offscreen). Returns
 *  'exact' | 'fallback' (no pixel access: frame left as is) | 'none'. */
export function dmGrayLcd(/** @type {any} */ target) {
  const fb = asFb(target);
  const W = fb.width; const H = fb.height;
  if (!(W > 0 && H > 0) || !Number.isFinite(W) || !Number.isFinite(H)) return 'none';
  if (!fb.exact || !fb.lock(0, 0, W, H)) return 'fallback';
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) fb.set(x, y, rop3GrayWord565(fb.get(x, y)));
  fb.commit();
  return 'exact';
}

/* [P3-C06] The one-shot post-process of the offscreen snapshot: kind 1 =
 *  EventMgr_setBlur's DM_BoxBlurLCD(lcd, 1) @0x4287c (n raised to 2 @0x3c2d8);
 *  kind 2 = EventMgr_setGrayScale's DM_GrayLcd @0x427c0. */
export function rop3OffscreenProcess(/** @type {any} */ target, /** @type {any} */ kind) {
  if (kind === 1) return dmBoxBlurLCD(target, 1);
  if (kind === 2) return dmGrayLcd(target);
  return 'none';
}

/* Pack-3 blending leaf descriptor for the shared wide-part rasterizer
 *  (`src/platform/primitives/raster565.js` `leaf565`): pack 3's
 *  GM_DrawImageBlendingClip565 @0x607b0 runs GM_RevisionAlpha565 @0x5c75c
 *  (a5+1, a6+2 over 32/64) and reads pack 3's own blend table — pinned by the
 *  `blendLeaf` Unicorn vectors. Every pack-3 painter tags its drawEffect parts
 *  with it (`part.leaf565 = ROP3_LEAF565`). */
export const /** @type {any} */ ROP3_LEAF565 = Object.freeze({
  table: getBlendTable565(31),
  tableValue: rop3BlendTableValue,
  alphaRevision: true,
});

function defaultRoP3TempFactory(/** @type {any} */ w, /** @type {any} */ h) {
  const doc = typeof document === 'undefined' ? null : document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('rop3 prim565: wide-part raster needs a temp canvas (pass makeTemp; no document in this lane)');
  }
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
}

/** Pack-3 wide-part paint wrappers with browser/DOM-stub temp canvas fallback. */
export function paintOneWidePart(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ part, /** @type {any} */ image, /** @type {any} */ makeTemp = defaultRoP3TempFactory) {
  return platformPaintOneWidePart(ctx, plan, part, image, makeTemp);
}

export function paintWidePartOp(/** @type {any} */ ctx, /** @type {any} */ part, /** @type {any} */ image, /** @type {any} */ makeTemp = defaultRoP3TempFactory, /** @type {any} */ label = 'room') {
  return platformPaintWidePartOp(ctx, part, image, makeTemp, label);
}

export function paintRoomBackground(/** @type {any} */ ctx, /** @type {any} */ image, /** @type {any} */ opts = {}) {
  return platformPaintRoomBackground(ctx, image, { makeTemp: defaultRoP3TempFactory, ...opts });
}

/* ------------------------------------------------------------ text alpha blend */

/* HF_DrawPixel @0x640c4..0x64124: blends font color (R, G, B in 0..255)
 *  over destination RGB565 word against (255 - alpha).
 */
export function rop3HfBlendPixel565(/** @type {any} */ dest, /** @type {any} */ fontR, /** @type {any} */ fontG, /** @type {any} */ fontB, /** @type {any} */ alpha) {
  if ((alpha & 0xff) === 0xff) {
    return (((fontR >> 3) << 11) | ((fontG >> 2) << 5) | (fontB >> 3)) & 0xffff;
  }
  const a = alpha & 0xff;
  const inv = 255 - a;
  const destR = (dest & 0xf800) >> 8;
  const destG = (dest & 0x07e0) >> 3;
  const destB = (dest << 3) & 0xff;

  const rFull = destR * inv + fontR * a;
  const gFull = destG * inv + fontG * a;
  const bFull = destB * inv + fontB * a;

  const r565 = rFull & 0xf800;
  const g565 = (gFull >> 5) & 0x07e0;
  const b565 = (bFull >> 11) & 0x001f;

  return (r565 | g565 | b565) & 0xffff;
}

const ROP3_OOB_CELL = new Uint8Array([
  0x60, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

/*
 * Draw laid out text lines with exact native HF_DrawPixel @0x640c4..0x64124
 * RGB565 read/modify/write blending against (255 - alpha).
 */
function scanMask16Bounds(/** @type {any} */ bytes, /** @type {any} */ gx, /** @type {any} */ gy, /** @type {any} */ bounds) {
  let hasInk = false;
  for (let row = 0; row < 11; row += 1) {
    const word = (bytes[2 * row] << 8) | bytes[2 * row + 1];
    if (word === 0) continue;
    hasInk = true;
    const py = gy + row;
    if (py < bounds.minY) bounds.minY = py;
    if (py > bounds.maxY) bounds.maxY = py;
    for (let col = 0; col < 16; col += 1) {
      if ((word & (0x8000 >> col)) === 0) continue;
      const px = gx + col;
      if (px < bounds.minX) bounds.minX = px;
      if (px > bounds.maxX) bounds.maxX = px;
    }
  }
  return hasInk;
}

function scanMask8Bounds(/** @type {any} */ rowBytes, /** @type {any} */ gx, /** @type {any} */ baseY, /** @type {any} */ bounds) {
  let hasInk = false;
  for (let row = 0; row < rowBytes.length; row += 1) {
    const byte = rowBytes[row];
    if (byte === 0) continue;
    hasInk = true;
    const py = baseY + row;
    if (py < bounds.minY) bounds.minY = py;
    if (py > bounds.maxY) bounds.maxY = py;
    for (let col = 0; col < 8; col += 1) {
      if ((byte & (0x80 >> col)) === 0) continue;
      const px = gx + col;
      if (px < bounds.minX) bounds.minX = px;
      if (px > bounds.maxX) bounds.maxX = px;
    }
  }
  return hasInk;
}

function blendMask16Run(/** @type {any} */ fb, /** @type {any} */ run, /** @type {any} */ a, /** @type {any} */ clip) {
  const { data, gx, gy, r, g, b } = run;
  const { x0, y0, x1, y1 } = clip;
  for (let row = 0; row < 11; row += 1) {
    const word = (data[2 * row] << 8) | data[2 * row + 1];
    if (word === 0) continue;
    const py = gy + row;
    if (py < y0 || py >= y1) continue;
    for (let col = 0; col < 16; col += 1) {
      if ((word & (0x8000 >> col)) === 0) continue;
      const px = gx + col;
      if (px >= x0 && px < x1) {
        fb.set(px, py, rop3HfBlendPixel565(fb.get(px, py), r, g, b, a));
      }
    }
  }
}

function blendMask8Run(/** @type {any} */ fb, /** @type {any} */ run, /** @type {any} */ a, /** @type {any} */ clip) {
  const { data, gx, gy, r, g, b } = run;
  const { x0, y0, x1, y1 } = clip;
  for (let row = 0; row < data.length; row += 1) {
    const byte = data[row];
    if (byte === 0) continue;
    const py = gy + row;
    if (py < y0 || py >= y1) continue;
    for (let col = 0; col < 8; col += 1) {
      if ((byte & (0x80 >> col)) === 0) continue;
      const px = gx + col;
      if (px >= x0 && px < x1) {
        fb.set(px, py, rop3HfBlendPixel565(fb.get(px, py), r, g, b, a));
      }
    }
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function rop3BlendTextFallback(arg) {
  const { fb, fontAsset, fontObj, page, originX, originY, alpha255 } = arg;
  if (fb.ctx && typeof fontAsset?.drawPage === 'function') {
    const prevA = fb.ctx.globalAlpha;
    fb.ctx.globalAlpha = assertAlpha255(alpha255, 'rop3 blend text fallback');
    fontAsset.drawPage(fb.ctx, fontObj, page, originX, originY, {});
    fb.ctx.globalAlpha = prevA;
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function collectBlendTextItem(arg) {
  const { state, fontObj, asciiShift, defaultColor, it, gx, gy } = arg;
  const ch = it.char;
  if (ch === ' ') return;
  const color = it.color ?? defaultColor ?? '#ffffff';
  if (color !== state.lastColorKey) {
    state.lastColorKey = color;
    const cNum = colorNumber(color);
    state.lastR = (cNum >> 16) & 0xff;
    state.lastG = (cNum >> 8) & 0xff;
    state.lastB = cNum & 0xff;
  }
  if (ch === '쫒') {
    scanMask16Bounds(ROP3_OOB_CELL, gx, gy, state.bounds);
    state.runs.push({ kind: 0, data: ROP3_OOB_CELL, gx, gy, r: state.lastR, g: state.lastG, b: state.lastB });
    return;
  }
  const gly = fontObj.glyphForChar(ch);
  if (gly.kind === 'korean' && gly.bytes) {
    if (scanMask16Bounds(gly.bytes, gx, gy, state.bounds)) {
      state.runs.push({ kind: 0, data: gly.bytes, gx, gy, r: state.lastR, g: state.lastG, b: state.lastB });
    }
  } else if (gly.kind === 'ascii' && gly.rowBytes) {
    const baseY = gy + asciiShift;
    if (scanMask8Bounds(gly.rowBytes, gx, baseY, state.bounds)) {
      state.runs.push({ kind: 1, data: gly.rowBytes, gx, gy: baseY, r: state.lastR, g: state.lastG, b: state.lastB });
    }
  } else if (gly.kind === 'missing') {
    if (gx < state.bounds.minX) state.bounds.minX = gx;
    if (gx + 10 > state.bounds.maxX) state.bounds.maxX = gx + 10;
    if (gy < state.bounds.minY) state.bounds.minY = gy;
    if (gy + 10 > state.bounds.maxY) state.bounds.maxY = gy + 10;
    state.runs.push({ kind: 2, data: null, gx, gy, r: state.lastR, g: state.lastG, b: state.lastB });
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function collectBlendTextRuns(arg) {
  const { fontObj, page, originX, originY, defaultColor, asciiShift } = arg;
  const /** @type {any} */ state = {
    runs: [],
    bounds: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    lastColorKey: null,
    lastR: 255,
    lastG: 255,
    lastB: 255,
  };
  const lines = page?.lines ?? [];
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const gy = originY + (line.lineIndex ?? li) * 16;
    const items = line.items;
    for (let ii = 0; ii < items.length; ii += 1) {
      const it = items[ii];
      const gx = originX + (it.drawX ?? it.x ?? 0);
      collectBlendTextItem({ state, fontObj, asciiShift, defaultColor, it, gx, gy });
    }
  }
  return state;
}

/**
 * @param {any} arg
 * @returns {any}
 */
function blendPixelAt(arg) {
  const { fb, clip, px, py, r, g, b, a } = arg;
  if (px >= clip.x0 && px < clip.x1 && py >= clip.y0 && py < clip.y1) {
    fb.set(px, py, rop3HfBlendPixel565(fb.get(px, py), r, g, b, a));
  }
}

/**
 * @param {any} arg
 * @returns {any}
 */
function drawMissingBlendRun(arg) {
  const { fb, run, a, clip } = arg;
  const { gx, gy, r, g, b } = run;
  for (let ii = 0; ii < 11; ii += 1) {
    blendPixelAt({ fb, clip, px: gx + ii, py: gy, r, g, b, a });
    blendPixelAt({ fb, clip, px: gx + ii, py: gy + 10, r, g, b, a });
  }
  for (let jj = 0; jj < 11; jj += 1) {
    blendPixelAt({ fb, clip, px: gx, py: gy + jj, r, g, b, a });
    blendPixelAt({ fb, clip, px: gx + 10, py: gy + jj, r, g, b, a });
  }
  blendPixelAt({ fb, clip, px: gx + 5, py: gy + 5, r, g, b, a });
}

/**
 * @param {any} arg
 * @returns {any}
 */
function drawBlendTextRuns(arg) {
  const { fb, runs, a, clip } = arg;
  for (let i = 0; i < runs.length; i += 1) {
    const run = runs[i];
    if (run.kind === 0) {
      blendMask16Run(fb, run, a, clip);
    } else if (run.kind === 1) {
      blendMask8Run(fb, run, a, clip);
    } else {
      drawMissingBlendRun({ fb, run, a, clip });
    }
  }
}

/**
 * Positional args: (target, fontAsset, page, originX, originY,
 * defaultColor = '#ffffff', alpha255 = 255) — rest form keeps the
 * public positional call shape while satisfying max-params.
 *
 * @param {any[]} args
 */
export function rop3DrawBlendText565(...args) {
  const [target, fontAsset, page, originX, originY, defaultColor = '#ffffff', alpha255 = 255] = args;
  const fb = asFb(target);
  const fontObj = fontAsset?.font ?? fontAsset;
  const canExact = fb.exact && typeof fontObj?.glyphForChar === 'function';

  if (!canExact) {
    rop3BlendTextFallback({ fb, fontAsset, fontObj, page, originX, originY, alpha255 });
    return;
  }

  const asciiShift = Number.isInteger(fontObj?.asciiBaselineShift) ? fontObj.asciiBaselineShift : 1;
  const collected = collectBlendTextRuns({ fontObj, page, originX, originY, defaultColor, asciiShift });
  const { runs, bounds } = collected;

  if (runs.length === 0 || bounds.minX > bounds.maxX || bounds.minY > bounds.maxY) return;

  const x0 = Math.max(0, bounds.minX);
  const y0 = Math.max(0, bounds.minY);
  const x1 = Math.min(fb.width, bounds.maxX + 1);
  const y1 = Math.min(fb.height, bounds.maxY + 1);
  if (x1 <= x0 || y1 <= y0) return;

  if (!fb.lock(x0, y0, x1, y1)) {
    rop3BlendTextFallback({ fb, fontAsset, fontObj, page, originX, originY, alpha255 });
    return;
  }

  const a = alpha255 & 0xff;
  const /** @type {any} */ clip = { x0, y0, x1, y1 };
  drawBlendTextRuns({ fb, runs, a, clip });
  fb.commit();
}
