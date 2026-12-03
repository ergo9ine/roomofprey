/**
 * Draw-list painter of the pack-4 UI frames: blits a frame's normalized draw list (the `Gfx` ops of src/render/rop4/uigfx.js) over a
 * 400x240 RGB565 surface exactly as the native leaves do - UI sprites through `Fb565.drawRegion` / `drawRegionScaled` (the byte-exact
 * SDKGraphics::drawRegion port, src/render/rop4/ui565.js), fills through the 565 primitives (src/render/rop4/prim565.js: the three live
 * GrpMgr fills, proven against the shipped routines by tests/rop4-parity-primitives.test.js) and text through the baked MX bitmap glyphs
 * (EFont::DrawSDKString placement of src/render/rop4/efont.js, glyph blits of mxtext.js) - never a canvas `fillText`.
 *
 * Pure: no DOM. `paintOps(fb, ops)` mutates the 565 words of `fb` (an `Fb565`); `blitToRgba` expands them.
 */
import { Fb565, prepareImage } from './ui565.js';
import { drawSDKString } from './efont.js';
import { paintOps565, createCp949Encoder } from './mxtext.js';
import { fillRectAlpha4, fillRectColor4, fillRectBlend4 } from './prim565.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

const HEX_NIBBLE = new Int8Array(128).fill(-1);
for (let i = 0; i < 10; i += 1) HEX_NIBBLE[48 + i] = i;
for (let i = 0; i < 6; i += 1) { HEX_NIBBLE[65 + i] = 10 + i; HEX_NIBBLE[97 + i] = 10 + i; }

function hexToBytes(hex) {
  const n = hex.length >> 1;
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i += 1, p += 2) {
    const hi = hex.charCodeAt(p);
    const lo = hex.charCodeAt(p + 1);
    out[i] = ((hi < 128 ? HEX_NIBBLE[hi] : 0) << 4) | (lo < 128 ? HEX_NIBBLE[lo] : 0);
  }
  return out;
}

/** The UTF-16LE stored bytes of a text-bank SDKString (flag byte 0: 16-bit characters) as a JS string. */
function utf16le(hex) {
  let out = '';
  for (let i = 0; i + 3 < hex.length + 1; i += 4) {
    const b0 = (HEX_NIBBLE[hex.charCodeAt(i)] << 4) | HEX_NIBBLE[hex.charCodeAt(i + 1)];
    const b1 = (HEX_NIBBLE[hex.charCodeAt(i + 2)] << 4) | HEX_NIBBLE[hex.charCodeAt(i + 3)];
    out += String.fromCharCode(b0 | (b1 << 8));
  }
  return out;
}

const MAX_TEXT_CACHE = 512;

export function createOpPainter({ assets, font = null, w = 400, h = 240 }) {
  const encode = font ? createCp949Encoder(font) : null;
  const fb = new Fb565(w, h);
  const surf = { w, h, px: fb.data };
  const prepared = new Map();
  const rawHexCache = new Map();
  const enc0Cache = new Map();
  // a single image (GrpMgr::LoadGbm: SDKImage::initFromGlobalResource) is recorded with `child: null`; its container holds the one image as child 0
  const imageOf = (rec, child) => {
    const c = child === null || child === undefined ? 0 : child;
    const k = `${rec}:${c}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, c)));
    return prepared.get(k);
  };
  const decodeRawHex = (hex) => {
    let bytes = rawHexCache.get(hex);
    if (!bytes) {
      bytes = hexToBytes(hex);
      if (rawHexCache.size >= MAX_TEXT_CACHE) rawHexCache.clear();
      rawHexCache.set(hex, bytes);
    }
    return bytes;
  };
  const encodeWideOp = (hex, start, end) => {
    const key = `${hex}|${start}|${end}`;
    let hit = enc0Cache.get(key);
    if (!hit) {
      const units = utf16le(hex);
      hit = {
        bytes: encode(units),
        start: encode(units.slice(0, start)).length,
        end: encode(units.slice(0, end)).length,
      };
      if (enc0Cache.size >= MAX_TEXT_CACHE) enc0Cache.clear();
      enc0Cache.set(key, hit);
    }
    return hit;
  };
  const regionDrawers = {
    region: (img, op) => fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor),
    region2: (img, op) => fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor),
    rot: (img, op) => fb.drawRegionRotate(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor),
    rot2: (img, op) => fb.drawRegionRotateScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor),
  };
  const paintOps = (ops) => {
    for (const op of ops) {
      const drawRegionOp = regionDrawers[op.op];
      if (drawRegionOp) {
        fb.alpha = op.alpha; fb.blendMode = op.mode;
        drawRegionOp(imageOf(op.rec, op.child), op);
        fb.alpha = 0xff; fb.blendMode = 0;
      } else if (op.op === 'fill') {
        fillRectColor4(surf, op.x, op.y, op.w, op.h, op.rgb | 0xff000000);
      } else if (op.op === 'fillA') {
        fillRectAlpha4(surf, op.x, op.y, op.w, op.h, op.argb);
      } else if (op.op === 'fillBlend') {
        fillRectBlend4(surf, op.x, op.y, op.w, op.h, op.mode, op.argb);
      } else if (op.op === 'text' && font) {
        let [start, , end, mode, fcolor, bcolor, sb, fp, b3] = op.args;
        let bytes;
        if (op.enc === 0) {
          // a text-bank string stores 16-bit characters: the MX font draws them with the same glyph bitmaps as their CP949 codes
          // (SDKUtils::drawSubString @0x78704 sets MX property 4 for the wide encoding), at the EFont advance model of efont.js (wide16: the encoding-0 arm advances a Hangul 12 px and wraps ASCII without the +1)
          const encoded = encodeWideOp(op.hex, start, end);
          bytes = encoded.bytes;
          start = encoded.start;
          end = encoded.end;
        } else {
          bytes = decodeRawHex(op.hex);
        }
        const d = drawSDKString(bytes, { x: op.x, y: op.y, width: op.w, start, end, mode, fcolor, bcolor, sb, fp, b3, wide16: op.enc === 0, mx: { mode: 0, fore: fcolor, bold: bcolor } });
        paintOps565(fb.data, fb.width, fb.height, font, bytes, d.ops);
      }
    }
  };
  return {
    fb,
    /** One frame: the ops over a cleared screen (the native frame draws a full-screen fill first), then the RGBA expansion into `rgba`. */
    paint(rgba, ops) {
      fb.data.fill(0);
      paintOps(ops);
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = UP5[(v >> 11) & 31]; rgba[p + 1] = UP6[(v >> 5) & 63]; rgba[p + 2] = UP5[v & 31]; rgba[p + 3] = 255;
      }
    },
    paintOps,
    /** The HUD pass over a frame the page already painted (the room): `rgba` (w*h*4) -> RGB565 (565 sources round trip exactly), the ops
     *  composited over it by the same leaves (alpha / blend modes read the room pixels), then expanded back into `rgba`. */
    paintOver(rgba, ops) {
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
      paintOps(ops);
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = UP5[(v >> 11) & 31]; rgba[p + 1] = UP6[(v >> 5) & 63]; rgba[p + 2] = UP5[v & 31]; rgba[p + 3] = 255;
      }
    },
  };
}
