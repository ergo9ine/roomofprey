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

const hexToBytes = (h) => {
  const out = new Uint8Array(h.length >> 1);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
};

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

/** Blend of WHITE text at opacity level L (= a >> 4) over a 4-bit channel value d: BLEND_WHITE4[L][d] (the MX engine under unicorn, every
 *  (L, d) pair of tools/rop-audit/rop4-alpha-cpu.py; the three channels agree). */
const BLEND_WHITE4 = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [1, 2, 3, 4, 5, 6, 7, 8, 8, 9, 10, 11, 12, 13, 14, 15],
  [2, 3, 4, 5, 6, 6, 7, 8, 9, 10, 10, 11, 12, 13, 14, 15],
  [3, 4, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12, 13, 14, 15],
  [4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 12, 12, 13, 14, 15],
  [5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 12, 13, 13, 14, 15],
  [6, 7, 7, 8, 8, 9, 9, 10, 11, 11, 12, 12, 13, 13, 14, 15],
  [7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15],
  [8, 8, 9, 9, 10, 10, 11, 11, 11, 12, 12, 13, 13, 14, 14, 15],
  [9, 9, 10, 10, 10, 11, 11, 12, 12, 12, 13, 13, 13, 14, 14, 15],
  [10, 10, 10, 11, 11, 11, 12, 12, 12, 13, 13, 13, 14, 14, 14, 15],
  [11, 11, 11, 12, 12, 12, 12, 13, 13, 13, 13, 14, 14, 14, 14, 15],
  [12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 15],
  [13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 14, 14, 14, 15],
  [14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 15],
  [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15],
];

/**
 * One glyph pixel under EFont::SetAlpha(a) (MX_fntDrawString's pre-multiplied row module, run under unicorn over random RGB565
 * backgrounds: tests/fixtures/rop4-parity-text/alpha-blend-vectors.json): the opacity is L = a >> 4 (0..15; 0xff = opaque, the
 * colour written as is) and every channel is blended at 4 bits: the 5/6/5 values drop their low 1/2/1 bits (white becomes
 * 30/60/30), out4 = BLEND_WHITE4[L][dst4], shifted back up. Only white text (the alpha lines' colour) is covered by the table.
 */
export function blendTextPixel(dst, src, a) {
  if (a >= 0xff) return src;
  const L = a >> 4;
  const ch = (d, sh) => BLEND_WHITE4[L][d >> sh] << sh;
  return (ch(dst >> 11, 1) << 11) | (ch((dst >> 5) & 63, 2) << 5) | ch(dst & 31, 1);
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
  let rev = null;
  const build = () => {
    rev = new Map();
    let dec = null;
    try { dec = new TextDecoder('euc-kr'); } catch { dec = null; }
    if (!dec) return;
    for (const key of Object.keys(font.json.modes['0'])) {
      const code = parseInt(key, 16);
      if (code <= 0xff) continue;
      const s = dec.decode(Uint8Array.from([code >> 8, code & 255]));
      if (s.length === 1 && s !== '�' && !rev.has(s)) rev.set(s, code);
    }
  };
  return (str) => {
    if (rev === null) build();
    const out = [];
    for (const ch of String(str)) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) { out.push(cp); continue; }
      const code = rev.get(ch);
      if (code === undefined) out.push(0x3f); else out.push(code >> 8, code & 255);
    }
    return Uint8Array.from(out);
  };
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
