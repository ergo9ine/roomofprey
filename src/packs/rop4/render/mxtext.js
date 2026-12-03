/** RoP4 MX bitmap font painter: the glyph cells baked from the guest's own MX engine
 *  (tools/rop-audit/rop4-font-cpu.py -> public/assets4/font-mx.json) blitted at the placements that
 *  EFont::DrawSDKString (./efont.js drawSDKString) computes.
 *
 *  Native chain: SDKUtils::drawSubString @0x78704 -> SDKGraphics::drawMXFont @0x67ed8 ->
 *  MX_fntDrawString @0x449dc -> FntGroup_RowModule @0x3f54c -> _midas_funcFntDrawPixelPreRGB
 *  @0x3ef58 (opacity 0xff: the colour word `Color888to565` @0x37148 = 565 truncation is written as is).
 *  Modes are MX property 0: 0 normal, 1 bold, 3 outline (fore pixels + bold-colour outline pixels).
 *
 *  A glyph is [dx, dy, w, h, foreHex, boldHex] (MSB-first, row-major w*h bitmaps) relative to the draw
 *  origin; codes are the CP949 byte (1 byte) or lead<<8|trail (2 bytes).
 */

import { hexToBytes } from '../../../platform/primitives/binary.js';
import { createCp949EncoderFromCodes } from '../../../platform/primitives/cp949.js';

/** Parse font-mx.json into a lookup {height, glyph(mode, code)}. */
export function createMxFont(json) {
  if (!json || json.format !== 'roomofprey4-font-mx-v2') throw new TypeError('mxtext: font-mx.json (roomofprey4-font-mx-v2) required');
  const cache = new Map();
  const get = (mode, code) => {
    const key = (mode << 24) | code;
    let g = cache.get(key);
    if (g !== undefined) return g;
    const raw = json.modes[String(mode)]?.[code.toString(16)];
    if (!raw) { cache.set(key, null); return null; }
    g = { dx: raw[0], dy: raw[1], w: raw[2], h: raw[3], fore: hexToBytes(raw[4]), bold: hexToBytes(raw[5]) };
    cache.set(key, g);
    return g;
  };
  return { height: json.height, advance: json.advance, glyph: get, json };
}

export const quantize565 = (rgb) => ((((rgb >> 16) & 0xff) >> 3) << 11) | ((((rgb >> 8) & 0xff) >> 2) << 5) | ((rgb & 0xff) >> 3);

/** code of a draw op {i, n} over the byte string */
export const opCode = (bytes, op) => (op.n === 2 ? (bytes[op.i] << 8) | bytes[op.i + 1] : bytes[op.i]);

function bitAt(bits, k) { return (bits[k >> 3] >> (7 - (k & 7))) & 1; }

/** Blit one op's glyph. `put(x, y, rgb565)` is called for every set pixel (clip applied by the caller's
 *  clip rect {x,y,w,h}, default none). */
export function blitGlyph(font, bytes, op, put, clip = null) {
  const g = font.glyph(op.mode, opCode(bytes, op));
  if (!g || g.w === 0) return 0;
  const fore = quantize565(op.fore);
  const bold = quantize565(op.bold);
  let n = 0;
  for (let yy = 0; yy < g.h; yy += 1) {
    for (let xx = 0; xx < g.w; xx += 1) {
      const k = yy * g.w + xx;
      let c = -1;
      if (bitAt(g.fore, k)) c = fore; else if (g.bold.length && bitAt(g.bold, k)) c = bold;
      if (c < 0) continue;
      const px = op.x + g.dx + xx;
      const py = op.y + g.dy + yy;
      if (clip && (px < clip.x || py < clip.y || px >= clip.x + clip.w || py >= clip.y + clip.h)) continue;
      put(px, py, c);
      n += 1;
    }
  }
  return n;
}

/**
 * One glyph pixel under EFont::SetAlpha(a) (`_midas_funcFntDrawPixelPreRGB @0x3ef58` / `MX_fntInit @0x41494`):
 * `a >= 0xff` writes `src` verbatim; otherwise `L = a >> 4` (0..15) blends each channel at 4 bits via
 * `out4 = (src4 * (L + 1) + dst4 * (15 - L)) >> 4`, shifted back up into RGB565 (low 1/2/1 bits cleared).
 */
export function blendTextPixel(dst, src, a) {
  if (a >= 0xff) return src;
  const L = a >> 4;
  const weight = L + 1;
  const inv = 15 - L;
  const ch = (s, d, sh) => (((((s >> sh) & 0xf) * weight) + (((d >> sh) & 0xf) * inv)) >> 4) << sh;
  return (ch(src >> 11, dst >> 11, 1) << 11)
    | (ch((src >> 5) & 63, (dst >> 5) & 63, 2) << 5)
    | ch(src & 31, dst & 31, 1);
}

/** Blit a whole draw list into an RGB565 buffer (Uint16Array, row stride w); `alpha` < 0xff blends (EFont::SetAlpha). */
export function paintOps565(buf, w, h, font, bytes, ops, clip = null, alpha = 0xff) {
  const c = clip ?? { x: 0, y: 0, w, h };
  let n = 0;
  const put = alpha >= 0xff
    ? (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = v; }
    : (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = blendTextPixel(buf[y * w + x], v, alpha); };
  for (const op of ops) n += blitGlyph(font, bytes, op, put, c);
  return n;
}

const E5 = (v) => (v << 3) | (v >> 2);
const E6 = (v) => (v << 2) | (v >> 4);

/** Blit a draw list into an RGBA ImageData-like buffer (Uint8ClampedArray, w*h*4), 565 -> 888 by
 *  high-bit replication (the port's staged-image expansion). */
export function paintOpsRgba(data, w, h, font, bytes, ops, clip = null) {
  const c = clip ?? { x: 0, y: 0, w, h };
  let n = 0;
  for (const op of ops) {
    n += blitGlyph(font, bytes, op, (x, y, v) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const o = (y * w + x) * 4;
      data[o] = E5((v >> 11) & 31);
      data[o + 1] = E6((v >> 5) & 63);
      data[o + 2] = E5(v & 31);
      data[o + 3] = 255;
    }, c);
  }
  return n;
}

/** CP949 bytes of a JS string for the glyph lookup: ASCII direct, other chars through the baked 2-byte codes
 *  (decoded with the platform `euc-kr` decoder; unmappable chars become '?'). */
export function createCp949Encoder(font) {
  const codes = Object.keys(font.json.modes['0']).map((key) => Number.parseInt(key, 16));
  return createCp949EncoderFromCodes(codes);
}

/** Blit a draw list through a Canvas2D-like context (fillStyle + fillRect), 565 -> 888 by bit replication. */
export function paintOpsCtx(ctx, font, bytes, ops, clip = null) {
  let n = 0;
  let last = -1;
  for (const op of ops) {
    n += blitGlyph(font, bytes, op, (x, y, v) => {
      if (v !== last) {
        last = v;
        ctx.fillStyle = `rgb(${E5((v >> 11) & 31)},${E6((v >> 5) & 63)},${E5(v & 31)})`;
      }
      ctx.fillRect(x, y, 1, 1);
    }, clip);
  }
  return n;
}
