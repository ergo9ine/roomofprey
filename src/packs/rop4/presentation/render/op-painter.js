// @ts-check
/**
 * Draw-list painter of the pack-4 UI frames: blits a frame's normalized draw list (the `Gfx` ops of src/render/rop4/uigfx.js) over a
 * 400x240 RGB565 surface exactly as the native leaves do - UI sprites through `Fb565.drawRegion` / `drawRegionScaled` (the byte-exact
 * SDKGraphics::drawRegion port, src/render/rop4/ui565.js), fills through the 565 primitives (src/render/rop4/prim565.js: the three live
 * GrpMgr fills, proven against the shipped routines by tests/rop4-parity-primitives.test.js) and text through the baked MX bitmap glyphs
 * (EFont::DrawSDKString placement of src/render/rop4/efont.js, glyph blits of mxtext.js) - never a canvas `fillText`.
 *
 * Pure: no DOM. Op execution delegates to `paintRop4GfxOps565` (`./rop4-draw.js`) over `fb` (an `Fb565`); `paint` / `paintOver`
 * expand to RGBA, while `paintFb` / `paintOverFb` draw into a caller's RGB565 target with no RGBA round-trip.
 */
import { Fb565, prepareImage } from './ui565.js';
import { createCp949Encoder } from './mx-text.js';
import { paintRop4GfxOps565 } from './rop4-draw.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

const HEX_NIBBLE = new Int8Array(128).fill(-1);
for (let i = 0; i < 10; i += 1) HEX_NIBBLE[48 + i] = i;
for (let i = 0; i < 6; i += 1) { HEX_NIBBLE[65 + i] = 10 + i; HEX_NIBBLE[97 + i] = 10 + i; }

/**
 * @param {any} hex
 * @returns {any}
 */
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
/**
 * @param {any} hex
 * @returns {any}
 */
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

/**
* @param {any} opts
* @returns {any}
*/
export function createOpPainter({ assets, font = null, w = 400, h = 240 }) {
  const encode = font ? createCp949Encoder(font) : null;
  const fb = new Fb565(w, h);
  const prepared = new Map();
  const rawHexCache = new Map();
  const enc0Cache = new Map();
  // a single image (GrpMgr::LoadGbm: SDKImage::initFromGlobalResource) is recorded with `child: null`; its container holds the one image as child 0
  const imageOf = /** @param {any} rec @param {any} child @returns {any} */ (rec, child) => {
    const c = child === null || child === undefined ? 0 : child;
    const k = `${rec}:${c}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, c)));
    return prepared.get(k);
  };
  const decodeRawHex = /** @param {any} hex @returns {any} */ (hex) => {
    let bytes = rawHexCache.get(hex);
    if (!bytes) {
      bytes = hexToBytes(hex);
      if (rawHexCache.size >= MAX_TEXT_CACHE) rawHexCache.clear();
      rawHexCache.set(hex, bytes);
    }
    return bytes;
  };
  const encodeWideOp = /** @param {any} hex @param {any} start @param {any} end @returns {any} */ (hex, start, end) => {
    const key = `${hex}|${start}|${end}`;
    let hit = enc0Cache.get(key);
    if (!hit) {
      const units = utf16le(hex);
      hit = {
        bytes: (/** @type {any} */ (encode))(units),
        start: (/** @type {any} */ (encode))(units.slice(0, start)).length,
        end: (/** @type {any} */ (encode))(units.slice(0, end)).length,
      };
      if (enc0Cache.size >= MAX_TEXT_CACHE) enc0Cache.clear();
      enc0Cache.set(key, hit);
    }
    return hit;
  };
  const paintOps = /** @param {any} ops @returns {any} */ (ops) => {
    paintRop4GfxOps565(fb, ops, { imageOf, font, decodeRawHex, encodeWideOp });
  };
  return {
    fb,
    /** One frame: the ops over a cleared screen (the native frame draws a full-screen fill first), then the RGBA expansion into `rgba`. */
    /** @param {any} rgba @param {any} ops @returns {any} */ paint(rgba, ops) {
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
    /** @param {any} rgba @param {any} ops @returns {any} */ paintOver(rgba, ops) {
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) fb.data[i] = ((rgba[p] >> 3) << 11) | ((rgba[p + 1] >> 2) << 5) | (rgba[p + 2] >> 3);
      paintOps(ops);
      for (let i = 0, p = 0; i < fb.data.length; i += 1, p += 4) {
        const v = fb.data[i];
        rgba[p] = UP5[(v >> 11) & 31]; rgba[p + 1] = UP6[(v >> 5) & 63]; rgba[p + 2] = UP5[v & 31]; rgba[p + 3] = 255;
      }
    },
    /** One frame directly into an RGB565 target over a cleared screen (zero RGBA round-trip). */
    /** @param {any} targetFb @param {any} ops @returns {any} */ paintFb(targetFb, ops) {
      const words = targetFb.words ?? targetFb.data ?? targetFb.px;
      words.fill(0);
      return paintRop4GfxOps565(targetFb, ops, { imageOf, font, decodeRawHex, encodeWideOp });
    },
    /** Composite ops over an RGB565 target that already holds a frame (zero RGBA round-trip). */
    /** @param {any} targetFb @param {any} ops @returns {any} */ paintOverFb(targetFb, ops) {
      return paintRop4GfxOps565(targetFb, ops, { imageOf, font, decodeRawHex, encodeWideOp });
    },
  };
}
