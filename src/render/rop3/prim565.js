/**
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
  rop2Pack565, rop2Expand565, rop2Quantize888, rop2Css565, rop2ColorNumber, rop2PctToAlpha,
  rop2ArrayFb565, rop2Fb565,
  dmFillRectRGB, dmFillRectAlphaRGB, dmDrawRectAlphaRGB, dmDrawRectRGB, dmDrawLineRGB,
  dmFillRoundRectRGB, dmProdLcdMosaic,
} from '../rop2/prim565.js';
import { effectBlendTableValue } from '../rop2/effects.js';
import { rop3AlphaByte } from './alpha-domains.js';

export {
  rop2Pack565 as rop3Pack565, rop2Expand565 as rop3Expand565, rop2Quantize888 as rop3Quantize888,
  rop2Css565 as rop3Css565, rop2ColorNumber as rop3ColorNumber, rop2PctToAlpha as rop3PctToAlpha,
  rop2ArrayFb565 as rop3ArrayFb565, rop2Fb565 as rop3Fb565,
  dmFillRectRGB, dmFillRectAlphaRGB, dmDrawRectAlphaRGB, dmDrawRectRGB, dmDrawLineRGB,
  dmFillRoundRectRGB, dmProdLcdMosaic,
};

/* ------------------------------------------------------------ blend table */

/** DM_SetBlendingTable565 @0x3b6c4 entry (mode, s5, d5) for pack 3: the
 *  pack-2 formulas except mode 5 (@0x3b8d0). Returns null outside 0..17. */
export function rop3BlendTableValue(mode, s, d) {
  if (mode === 5) {
    const q = s === 31 ? 31 * d : Math.trunc((31 * d) / (31 - s));
    return q > 31 ? 31 : q;
  }
  return effectBlendTableValue(mode, s, d);
}

let table3 = null;
function table() {
  if (!table3) {
    table3 = new Uint8Array(18 * 1024);
    for (let m = 0; m < 18; m += 1) {
      for (let s = 0; s < 32; s += 1) {
        for (let d = 0; d < 32; d += 1) table3[m * 1024 + s * 32 + d] = rop3BlendTableValue(m, s, d) & 0xff;
      }
    }
  }
  return table3;
}

function checkMode(mode) {
  const m = mode & 0xff;
  if (m > 17) throw new RangeError(`rop3 prim565: blend mode ${mode} outside DM_SetBlendingTable565's 18 slots`);
  return m;
}

/** DM_ProcPixelBlending @0x386e4, 565 arm @0x38844 (same arithmetic as pack
 *  2's, over pack 3's table). */
export function rop3ProcPixelBlending(src, dst, mode, alpha) {
  const T = table();
  const base = checkMode(mode) << 10;
  const tG = T[base + (((src & 0x7e0) >> 6) << 5) + ((dst & 0x7e0) >> 6)];
  const tB = T[base + ((src & 0x1f) << 5) + (dst & 0x1f)];
  const tR = T[base + ((src >> 11) << 5) + (dst >> 11)];
  let r = tR; let g = tG << 1; let b = tB;
  if ((alpha & 0xff) !== 0xff) {
    const a = alpha & 0xff;
    const a6 = (a & 0xf8) >> 2; const a5 = a >> 3; const inv = 31 - a5;
    g = (a6 * g + (62 - a6) * (((dst & 0x7e0) >> 6) << 1)) >> 6;
    b = (a5 * tB + inv * (dst & 0x1f)) >> 5;
    r = (a5 * tR + inv * (dst >> 11)) >> 5;
  }
  return ((b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0)) & 0xffff;
}

/* ------------------------------------------------------------ targets */

const isFb = (t) => !!t && typeof t.lock === 'function' && typeof t.get === 'function'
  && typeof t.set === 'function' && typeof t.commit === 'function' && 'exact' in t;
const asFb = (target) => (isFb(target) ? target : rop2Fb565(target));
export const rop3AsFb565 = asFb;

/** The DM_Fill*Blending clip (@0x395c8..), device space — identical to the
 *  pack-2 dmClip (no negative-size normalisation). */
function dmClip(fb, x, y, w, h) {
  let cx = x; let cy = y; let cw = w; let ch = h;
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { ch += cy; cy = 0; }
  if (cx + cw > fb.width) cw = fb.width - cx;
  if (cy + ch > fb.height) ch = fb.height - cy;
  if (ch <= 0 || cw <= 0) return null;
  return [cx, cy, cx + cw, cy + ch];
}

const FALLBACK_COMPOSITE = Object.freeze({ 3: 'multiply', 4: 'screen', 1: 'darken', 2: 'lighten', 14: 'difference' });
/** Audited canvas fallback for a context without pixel access (never a pixel
 *  claim; same policy as pack 2's). */
function fallbackBlend(fb, x, y, w, h, mode, rgb, alpha) {
  const ctx = fb.ctx;
  if (!ctx) return;
  const prevC = ctx.globalCompositeOperation; const prevA = ctx.globalAlpha;
  if (prevC !== undefined) ctx.globalCompositeOperation = FALLBACK_COMPOSITE[mode] ?? 'source-over';
  ctx.globalAlpha = alpha / 255;
  ctx.fillStyle = rop2Css565(rgb);
  ctx.fillRect(x - fb.ox, y - fb.oy, w, h);
  ctx.globalAlpha = prevA === undefined ? 1 : prevA;
  if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
}

function fillBlendDev(fb, x, y, w, h, mode, alpha, rgb, lerp) {
  const m = checkMode(mode);
  if (lerp && (alpha & 0xff) === 0) return 'none'; // @0x395ac cmp r7,#0 / beq: no store
  const rect = dmClip(fb, x, y, w, h);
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

const worst = (statuses) => (statuses.includes('fallback') ? 'fallback' : statuses.includes('exact') ? 'exact' : 'none');

/** DM_FillRectBlendingRGB @0x38fb0: opaque table blend over pack 3's table. */
export function dmFillRectBlendingRGB3(target, x, y, w, h, mode, color) {
  const fb = asFb(target);
  return fillBlendDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, 0xff, rop2ColorNumber(color), false);
}

/** DM_FillRectBlendingAlphaRGB @0x39570: alpha byte 0 is a no-op; else the
 *  table blend lerped by a5 = alpha>>3 (opaque when a5 > 30). */
export function dmFillRectBlendingAlphaRGB3(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return fillBlendDev(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, alpha, rop2ColorNumber(color), true);
}

/** DM_DrawRectBlendingAlphaRGB @0x3991c: four edges (top, bottom, left,
 *  right) through DM_FillRectBlendingAlphaRGB. */
export function dmDrawRectBlendingAlphaRGB3(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return worst([
    dmFillRectBlendingAlphaRGB3(fb, x, y, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x, y - 1 + h, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x, y, 1, h, mode, alpha, color),
    dmFillRectBlendingAlphaRGB3(fb, x - 1 + w, y, 1, h, mode, alpha, color),
  ]);
}

/* ------------------------------------------------------------ Constant_* */

const s16 = (v) => ((v | 0) << 16) >> 16;

/** Constant_drawBorderRect @0x345bc (x, y, w, h, t s16, colour, pct byte):
 *  DM_FillRectAlphaRGB top (x, y, w, t), left (x, y+t, t, h-t), right
 *  (x+w-t, y+t, t, h-t), bottom (x+t, y+h-t, w-2t, t). */
export function rop3ConstantDrawBorderRect(target, x, y, w, h, t, color, pct) {
  const fb = asFb(target);
  const k = s16(t); const p = pct & 0xff;
  return worst([
    dmFillRectAlphaRGB(fb, x, y, w, k, p, color),
    dmFillRectAlphaRGB(fb, x, y + k, k, h - k, p, color),
    dmFillRectAlphaRGB(fb, x + w - k, y + k, k, h - k, p, color),
    dmFillRectAlphaRGB(fb, x + k, y + h - k, w - 2 * k, k, p, color),
  ]);
}

/** Constant_fillBorderRect @0x344a4 (x, y, w, h, t, colour, fill, pct): the
 *  four border bands, then the body (x+t, y+t, w-2t, h-2t) in `fill`. */
export function rop3ConstantFillBorderRect(target, x, y, w, h, t, color, fill, pct) {
  const fb = asFb(target);
  const k = s16(t); const p = pct & 0xff;
  return worst([
    rop3ConstantDrawBorderRect(fb, x, y, w, h, k, color, p),
    dmFillRectAlphaRGB(fb, x + k, y + k, w - 2 * k, h - 2 * k, p, fill),
  ]);
}

/** Constant_drawBorderRectBlending @0x34d1c (x, y, w, h, t, colour, mode
 *  byte): the same four bands through DM_FillRectBlendingRGB. */
export function rop3ConstantDrawBorderRectBlending(target, x, y, w, h, t, color, mode) {
  const fb = asFb(target);
  const k = s16(t); const m = mode & 0xff;
  return worst([
    dmFillRectBlendingRGB3(fb, x, y, w, k, m, color),
    dmFillRectBlendingRGB3(fb, x, y + k, k, h - k, m, color),
    dmFillRectBlendingRGB3(fb, x + w - k, y + k, k, h - k, m, color),
    dmFillRectBlendingRGB3(fb, x + k, y + h - k, w - 2 * k, k, m, color),
  ]);
}

/** Constant_drawRoundRect @0x34c58 (x, y, w, h, colour): DM_SetFgColor then
 *  four opaque DM_FillRect @0x3ebd0 (MC_grpFillRect with the fg word) — top
 *  (x+1, y, w-2, 1), left (x, y+1, 1, h-2), right (x+w-1, y+1, 1, h-2),
 *  bottom (x+1, y+h-1, w-2, 1); the four corner pixels are never touched. */
export function rop3ConstantDrawRoundRect(target, x, y, w, h, color) {
  const fb = asFb(target);
  return worst([
    dmFillRectRGB(fb, x + 1, y, w - 2, 1, color),
    dmFillRectRGB(fb, x, y + 1, 1, h - 2, color),
    dmFillRectRGB(fb, x + w - 1, y + 1, 1, h - 2, color),
    dmFillRectRGB(fb, x + 1, y + h - 1, w - 2, 1, color),
  ]);
}

/** MenuFrame_drawRoundLineRect @0x788cc — pack 3's is byte-identical to pack
 *  2's (vectors), re-exported under the pack-3 name. */
export { rop2MenuFrameRoundLineRect as rop3MenuFrameRoundLineRect } from '../rop2/prim565.js';

/* ------------------------------------------------------------ box blur */

/** DM_BoxBlurLCD @0x3c518 -> DM_BoxBlurLCD565 @0x3c29c (dst, n): n < 2 is
 *  raised to 2 (`movlt r2,#2` @0x3c2d8). Every output pixel (x, y) averages
 *  the n x n source window whose top-left is (x-1, y-1), clipped to the
 *  frame: R5, G6 and B5 are summed separately and each divided (__aeabi_idiv,
 *  truncation) by the in-bounds count (@0x3c400..0x3c488). Reads the
 *  untouched source (the result goes to the off-screen frame, memcpy'd back
 *  @0x3c504). Returns 'exact' | 'fallback' | 'none'. */
export function dmBoxBlurLCD(target, n) {
  const fb = asFb(target);
  const k = (n | 0) < 2 ? 2 : (n | 0);
  const W = fb.width; const H = fb.height;
  if (!(W > 0 && H > 0) || !Number.isFinite(W) || !Number.isFinite(H)) return 'none';
  if (!fb.exact || !fb.lock(0, 0, W, H)) return 'fallback'; // no audited canvas equivalent: frame left as is
  const src = new Uint16Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) src[y * W + x] = fb.get(x, y);
  for (let y = 0; y < H; y += 1) {
    const y0 = Math.max(0, y - 1); const y1 = Math.min(H, y - 1 + k);
    for (let x = 0; x < W; x += 1) {
      const x0 = Math.max(0, x - 1); const x1 = Math.min(W, x - 1 + k);
      let r = 0; let g = 0; let b = 0; let c = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        const row = yy * W;
        for (let xx = x0; xx < x1; xx += 1) {
          const p = src[row + xx];
          r += p >> 11; g += (p & 0x7e0) >> 5; b += p & 0x1f; c += 1;
        }
      }
      const q = (v) => (c ? Math.trunc(v / c) : 0);
      fb.set(x, y, ((q(r) << 11) | ((q(g) << 5) & 0x7e0) | (q(b) & 0x1f)) & 0xffff);
    }
  }
  fb.commit();
  return 'exact';
}

/* ------------------------------------------------------------ grey */

/** DM_GrayLcd565 @0x3a098 per 565 word (DM_GrayLcd @0x3a224, [lcd+0x86] == 1
 *  @0x3a234/@0x3a23c): ip = 3*((p & 0xf800) >> 8) + ((p & 0x7e0) >> 1) +
 *  ((p << 3) & 0xff) (@0x3a0e0-@0x3a0fc), Y = ip >> 3 = 3*R5 + 2*G6 + B5 (0..250;
 *  the Y & 0x300 white arm @0x3a104 is unreachable), out = R5 Y>>3, G6 Y>>2,
 *  B5 Y>>3 (@0x3a10c-@0x3a124). Unicorn: all 65536 words. */
export function rop3GrayWord565(p) {
  const y = 3 * ((p >> 11) & 0x1f) + 2 * ((p >> 5) & 0x3f) + (p & 0x1f);
  return (((y >> 3) << 11) | ((y >> 2) << 5) | (y >> 3)) & 0xffff;
}

/** DM_GrayLcd @0x3a224 -> DM_GrayLcd565 @0x3a098 over the whole surface, in
 *  place (DM_GET_FRAME_BUFFER_INFO @0x37ab0 w x h, no offscreen). Returns
 *  'exact' | 'fallback' (no pixel access: frame left as is) | 'none'. */
export function dmGrayLcd(target) {
  const fb = asFb(target);
  const W = fb.width; const H = fb.height;
  if (!(W > 0 && H > 0) || !Number.isFinite(W) || !Number.isFinite(H)) return 'none';
  if (!fb.exact || !fb.lock(0, 0, W, H)) return 'fallback';
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) fb.set(x, y, rop3GrayWord565(fb.get(x, y)));
  fb.commit();
  return 'exact';
}

/** [P3-C06] The one-shot post-process of the offscreen snapshot: kind 1 =
 *  EventMgr_setBlur's DM_BoxBlurLCD(lcd, 1) @0x4287c (n raised to 2 @0x3c2d8);
 *  kind 2 = EventMgr_setGrayScale's DM_GrayLcd @0x427c0. */
export function rop3OffscreenProcess(target, kind) {
  if (kind === 1) return dmBoxBlurLCD(target, 1);
  if (kind === 2) return dmGrayLcd(target);
  return 'none';
}

/** Pack-3 blending leaf descriptor for the shared wide-part rasterizer
 *  (src/render/rop2/effects.js paintWidePart565 `leaf565`): pack 3's
 *  GM_DrawImageBlendingClip565 @0x607b0 runs GM_RevisionAlpha565 @0x5c75c
 *  (a5+1, a6+2 over 32/64) and reads pack 3's own blend table — pinned by the
 *  `blendLeaf` Unicorn vectors. Every pack-3 painter tags its drawEffect parts
 *  with it (`part.leaf565 = ROP3_LEAF565`). */
export const ROP3_LEAF565 = Object.freeze({ tableValue: rop3BlendTableValue, alphaRevision: true });

/* ------------------------------------------------------------ text alpha blend */

/** HF_DrawPixel @0x640c4..0x64124: blends font color (R, G, B in 0..255)
 *  over destination RGB565 word against (255 - alpha).
 */
export function rop3HfBlendPixel565(dest, fontR, fontG, fontB, alpha) {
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

function extractGlyphInkPixels(fontObj, it, gx, gy, defaultColor) {
  const ch = it.char;
  const color = it.color ?? defaultColor ?? '#ffffff';
  const cNum = rop2ColorNumber(color);
  const r = (cNum >> 16) & 0xff;
  const g = (cNum >> 8) & 0xff;
  const b = cNum & 0xff;
  const pixels = [];

  if (ch === ' ') return pixels;

  if (ch === '쫒') {
    // ROP3_OOB_GLYPH: 16x11 hangul cell
    const cell = [0x60, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x20, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    for (let row = 0; row < 11; row += 1) {
      const word = (cell[2 * row] << 8) | cell[2 * row + 1];
      for (let col = 0; col < 16; col += 1) {
        if (word & (0x8000 >> col)) pixels.push({ x: gx + col, y: gy + row, r, g, b });
      }
    }
    return pixels;
  }

  const gly = fontObj.glyphForChar(ch);
  if (gly.kind === 'korean' && gly.bytes) {
    for (let row = 0; row < 11; row += 1) {
      const word = (gly.bytes[2 * row] << 8) | gly.bytes[2 * row + 1];
      for (let col = 0; col < 16; col += 1) {
        if (word & (0x8000 >> col)) pixels.push({ x: gx + col, y: gy + row, r, g, b });
      }
    }
  } else if (gly.kind === 'ascii' && gly.rowBytes) {
    const shift = Number.isInteger(fontObj?.asciiBaselineShift) ? fontObj.asciiBaselineShift : 1;
    for (let row = 0; row < gly.rowBytes.length; row += 1) {
      const byte = gly.rowBytes[row];
      for (let col = 0; col < 8; col += 1) {
        if (byte & (0x80 >> col)) pixels.push({ x: gx + col, y: gy + shift + row, r, g, b });
      }
    }
  } else if (gly.kind === 'missing') {
    const w = 11; const h = 11;
    for (let i = 0; i < w; i += 1) {
      pixels.push({ x: gx + i, y: gy, r, g, b });
      pixels.push({ x: gx + i, y: gy + h - 1, r, g, b });
    }
    for (let j = 0; j < h; j += 1) {
      pixels.push({ x: gx, y: gy + j, r, g, b });
      pixels.push({ x: gx + w - 1, y: gy + j, r, g, b });
    }
    if (w > 2 && h > 2) pixels.push({ x: gx + (w >> 1), y: gy + (h >> 1), r, g, b });
  }
  return pixels;
}

/**
 * Draw laid out text lines with exact native HF_DrawPixel @0x640c4..0x64124
 * RGB565 read/modify/write blending against (255 - alpha).
 */
export function rop3DrawBlendText565(target, fontAsset, page, originX, originY, defaultColor = '#ffffff', alpha255 = 255) {
  const fb = asFb(target);
  const fontObj = fontAsset?.font ?? fontAsset;
  const canExact = fb.exact && typeof fontObj?.glyphForChar === 'function';

  if (!canExact) {
    if (fb.ctx && typeof fontAsset?.drawPage === 'function') {
      const prevA = fb.ctx.globalAlpha;
      fb.ctx.globalAlpha = rop3AlphaByte(alpha255, 'rop3 blend text fallback');
      fontAsset.drawPage(fb.ctx, fontObj, page, originX, originY, {});
      fb.ctx.globalAlpha = prevA;
    }
    return;
  }

  const allPixels = [];
  const lines = page?.lines ?? [];
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const gy = originY + (line.lineIndex ?? li) * 16;
    for (let ii = 0; ii < line.items.length; ii += 1) {
      const it = line.items[ii];
      const gx = originX + (it.drawX ?? it.x ?? 0);
      const pxs = extractGlyphInkPixels(fontObj, it, gx, gy, defaultColor);
      for (let k = 0; k < pxs.length; k += 1) allPixels.push(pxs[k]);
    }
  }

  if (allPixels.length === 0) return;

  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (let k = 0; k < allPixels.length; k += 1) {
    const p = allPixels[k];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const x0 = Math.max(0, minX);
  const y0 = Math.max(0, minY);
  const x1 = Math.min(fb.width, maxX + 1);
  const y1 = Math.min(fb.height, maxY + 1);
  if (x1 <= x0 || y1 <= y0) return;

  if (!fb.lock(x0, y0, x1, y1)) {
    if (fb.ctx && typeof fontAsset?.drawPage === 'function') {
      const prevA = fb.ctx.globalAlpha;
      fb.ctx.globalAlpha = rop3AlphaByte(alpha255, 'rop3 blend text fallback');
      fontAsset.drawPage(fb.ctx, fontObj, page, originX, originY, {});
      fb.ctx.globalAlpha = prevA;
    }
    return;
  }

  const a = alpha255 & 0xff;
  for (let k = 0; k < allPixels.length; k += 1) {
    const p = allPixels[k];
    if (p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) {
      const oldWord = fb.get(p.x, p.y);
      const newWord = rop3HfBlendPixel565(oldWord, p.r, p.g, p.b, a);
      fb.set(p.x, p.y, newWord);
    }
  }
  fb.commit();
}
