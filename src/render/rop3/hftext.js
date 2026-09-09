/** GAME-PACK 3 (RoP3) HF_* glyph rasterizer, byte-exact in the RGB565 domain.
 *
 *  Native rule (guest3.arm32):
 *   - HF_SetColor @0x63974 stores the RAW 8-bit R/G/B bytes of the colour at
 *     pen+0/+4/+8 and the packed RGB565 word (MC_grpGetPixelFromRGB @0x91be0)
 *     in the colour cell.
 *   - HF_SetAlpha @0x63f3c stores the BYTE verbatim (@0x63f60); the callers
 *     that mean "opaque" set 0xff (30/80/50 are the banner fade arms).
 *   - HF_DrawPixel @0x63f78: alpha 0xff takes the opaque pen-copy arm
 *     (@0x63fe4 -> @0x6412c, stores the packed word). Every other byte:
 *       dstR8 = (dst & 0xf800) >> 8, dstG8 = (dst & 0x7e0) >> 3,
 *       dstB8 = (dst << 3) & 0xff;
 *       v = raw * alpha + dst8 * (255 - alpha);
 *       word = (vR & 0xf800) | ((vG >> 5) & 0x7e0) | ((vB >> 11) & 0x1f)
 *     (@0x640c4-@0x64124). Note this is NOT a percent alpha and NOT a simple
 *     a/255 canvas opacity: the channel math truncates into 565 directly.
 *
 *  This module paints a laid-out text page through that rule. It needs pixel
 *  access (getImageData/putImageData); a context without it is refused by
 *  name so a caller can fall back explicitly instead of silently drifting.
 */
import {
  ASCII_BASELINE_SHIFT, ASCII_COLS, ASCII_ROWS, KOREAN_COLS, KOREAN_ROWS,
} from '../font.js';
import { rop3ColorNumber, rop3Pack565 } from './prim565.js';

const clampByte = (v) => Math.max(0, Math.min(255, v | 0));

/** The packed 565 word HF_SetColor stores for a colour. */
export function rop3HfPenWord(color) {
  return rop3Pack565(rop3ColorNumber(color)) & 0xffff;
}

/** One HF_DrawPixel store over an RGBA destination word (alpha bytes as
 *  HF_SetAlpha stores them). Exposed for tests/oracles: pure. */
export function rop3HfPixelWord(dstWord, rgb, alphaByte) {
  const a = alphaByte & 0xff;
  if (a === 0xff) return rop3Pack565(rgb) & 0xffff; // @0x63fe4 -> @0x6412c opaque pen copy
  const rgbN = rgb >>> 0;
  const rawR = (rgbN >>> 16) & 0xff;
  const rawG = (rgbN >>> 8) & 0xff;
  const rawB = rgbN & 0xff;
  const dst = dstWord & 0xffff;
  const dstR8 = (dst & 0xf800) >> 8;
  const dstG8 = (dst & 0x7e0) >> 3;
  const dstB8 = (dst << 3) & 0xff;
  const inv = 255 - a;
  const vR = rawR * a + dstR8 * inv;
  const vG = rawG * a + dstG8 * inv;
  const vB = rawB * a + dstB8 * inv;
  return ((vR & 0xf800) | ((vG >> 5) & 0x7e0) | ((vB >> 11) & 0x1f)) & 0xffff;
}

function requirePixelContext(ctx) {
  if (!ctx || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    throw new Error('rop3 hf text: the HF_DrawPixel rule needs pixel access (getImageData/putImageData)');
  }
  const canvas = ctx.canvas;
  if (!canvas || !Number.isInteger(canvas.width) || !Number.isInteger(canvas.height)) {
    throw new Error('rop3 hf text: the context carries no integer canvas size');
  }
}

/** Paint the glyph pixels of one laid-out page through HF_DrawPixel.
 *
 *  `fontApi` is the bundle font seam used across the renderers:
 *  { font: <BitmapFont>, layout, drawPage }. Only `font.glyphForChar` is used
 *  here. `page` is the layout page ({ lines: [{ items, lineIndex }] }); `x/y`
 *  are the pen origin, matching font.drawPage. `alphaByte` defaults to 255
 *  (the HF default). Returns { pixels, glyphs, missing } where `missing`
 *  counts glyphs the font reports as missing (drawn as the native fallback
 *  box, like BitmapFont.drawGlyph). */
export function paintRoP3HfPage565(ctx, fontApi, page, x, y, { alphaByte = 255, lineHeight = 16, defaultColor = '#ffffff' } = {}) {
  requirePixelContext(ctx);
  const font = fontApi?.font;
  if (!font || typeof font.glyphForChar !== 'function') {
    throw new Error('rop3 hf text: the bundle font exposes no glyphForChar');
  }
  const lines = Array.isArray(page?.lines) ? page.lines : [];
  if (lines.length === 0) return { pixels: 0, glyphs: 0, missing: 0 };
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  // One read-modify-write region covering the whole page: the glyph cells are
  // small and stay inside this box, so no pixel outside it can change.
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    for (const it of line.items ?? []) {
      if (it.kind === 'icon') continue;
      const gy = y + (line.lineIndex ?? li) * lineHeight;
      minX = Math.min(minX, x + (it.drawX ?? it.x ?? 0));
      minY = Math.min(minY, gy);
      maxX = Math.max(maxX, x + (it.drawX ?? it.x ?? 0) + KOREAN_COLS + 2);
      maxY = Math.max(maxY, gy + KOREAN_ROWS + ASCII_BASELINE_SHIFT + 2);
    }
  }
  if (!Number.isFinite(minX)) return { pixels: 0, glyphs: 0, missing: 0 };
  const rx = Math.max(0, Math.floor(minX));
  const ry = Math.max(0, Math.floor(minY));
  const rw = Math.min(W - rx, Math.ceil(maxX - rx));
  const rh = Math.min(H - ry, Math.ceil(maxY - ry));
  if (rw <= 0 || rh <= 0) return { pixels: 0, glyphs: 0, missing: 0 };
  const img = ctx.getImageData(rx, ry, rw, rh);
  const px = img.data;
  const store = (gx, gy, rgb) => {
    const dx = gx - rx; const dy = gy - ry;
    if (dx < 0 || dy < 0 || dx >= rw || dy >= rh) return false;
    const di = (dy * rw + dx) * 4;
    const dstWord = (((px[di] >> 3) << 11) | ((px[di + 1] >> 2) << 5) | (px[di + 2] >> 3)) & 0xffff;
    const word = rop3HfPixelWord(dstWord, rgb, alphaByte);
    px[di] = (word >> 11) << 3 | (word >> 13);
    px[di + 1] = (((word >> 5) & 0x3f) << 2) | (((word >> 5) & 0x3f) >> 4);
    px[di + 2] = (word & 0x1f) << 3 | ((word & 0x1f) >> 2);
    px[di + 3] = 255;
    return true;
  };
  let pixels = 0;
  let glyphs = 0;
  let missing = 0;
  for (let li = 0; li < lines.length; li += 1) {
    const line = lines[li];
    const gy = y + (line.lineIndex ?? li) * lineHeight;
    for (const it of line.items ?? []) {
      if (it.kind === 'icon') continue;
      const glyph = font.glyphForChar(it.char);
      const gx = x + (it.drawX ?? it.x ?? 0);
      const rgb = rop3ColorNumber(it.color ?? defaultColor);
      if (glyph.kind === 'korean') {
        for (let row = 0; row < KOREAN_ROWS; row += 1) {
          const word = (glyph.bytes[row * 2] << 8) | glyph.bytes[row * 2 + 1];
          for (let col = 0; col < KOREAN_COLS; col += 1) {
            if (word & (0x8000 >> col)) pixels += store(gx + col, gy + row, rgb) ? 1 : 0;
          }
        }
      } else if (glyph.kind === 'ascii') {
        for (let row = 0; row < ASCII_ROWS; row += 1) {
          const byte = glyph.rowBytes[row];
          for (let col = 0; col < ASCII_COLS; col += 1) {
            if (byte & (0x80 >> col)) pixels += store(gx + col, gy + ASCII_BASELINE_SHIFT + row, rgb) ? 1 : 0;
          }
        }
      } else {
        // BitmapFont.drawGlyph's missing-glyph diagnostic box (same geometry:
        // 11x11 outline at the pen origin, plus the centre dot).
        missing += 1;
        for (let i = 0; i < KOREAN_COLS; i += 1) {
          pixels += store(gx + i, gy, rgb) ? 1 : 0;
          pixels += store(gx + i, gy + KOREAN_ROWS - 1, rgb) ? 1 : 0;
        }
        for (let j = 0; j < KOREAN_ROWS; j += 1) {
          pixels += store(gx, gy + j, rgb) ? 1 : 0;
          pixels += store(gx + KOREAN_COLS - 1, gy + j, rgb) ? 1 : 0;
        }
        pixels += store(gx + (KOREAN_COLS >> 1), gy + (KOREAN_ROWS >> 1), rgb) ? 1 : 0;
      }
      glyphs += 1;
    }
  }
  ctx.putImageData(img, rx, ry);
  return { pixels, glyphs, missing };
}

/** Convenience: one line wrapped as a page at lineIndex 0. */
export function paintRoP3HfLine565(ctx, fontApi, line, x, y, opts = {}) {
  return paintRoP3HfPage565(ctx, fontApi, { lines: [{ ...line, lineIndex: 0 }] }, x, y, opts);
}

export { clampByte };
