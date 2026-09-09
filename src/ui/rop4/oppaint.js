/**
 * Draw-list painter of the pack-4 UI frames: blits a frame's normalized draw list (the `Gfx` ops of src/render/rop4/uigfx.js) over a
 * 400x240 RGB565 surface exactly as the native leaves do - UI sprites through `Fb565.drawRegion` / `drawRegionScaled` (the byte-exact
 * SDKGraphics::drawRegion port, src/render/rop4/ui565.js), fills through the 565 primitives (src/render/rop4/prim565.js: the three live
 * GrpMgr fills, proven against the shipped routines by tests/rop4-parity-primitives.test.js) and text through the baked MX bitmap glyphs
 * (EFont::DrawSDKString placement of src/render/rop4/efont.js, glyph blits of mxtext.js) - never a canvas `fillText`.
 *
 * Pure: no DOM. `paintOps(fb, ops)` mutates the 565 words of `fb` (an `Fb565`); `blitToRgba` expands them.
 */
import { Fb565, prepareImage } from '../../render/rop4/ui565.js';
import { drawSDKString } from '../../render/rop4/efont.js';
import { paintOps565, createCp949Encoder } from '../../render/rop4/mxtext.js';
import { fillRectAlpha4, fillRectColor4, fillRectBlend4 } from '../../render/rop4/prim565.js';

const E5 = (v) => (v << 3) | (v >> 2);
const E6 = (v) => (v << 2) | (v >> 4);

/** The UTF-16LE stored bytes of a text-bank SDKString (flag byte 0: 16-bit characters) as a JS string. */
function utf16le(hex) {
  let out = '';
  for (let i = 0; i + 3 < hex.length + 1; i += 4) out += String.fromCharCode(parseInt(hex.substr(i, 2), 16) | (parseInt(hex.substr(i + 2, 2), 16) << 8));
  return out;
}

export function createOpPainter({ assets, font = null, w = 400, h = 240 }) {
  const encode = font ? createCp949Encoder(font) : null;
  const fb = new Fb565(w, h);
  const surf = { w, h, px: fb.data };
  const prepared = new Map();
  // a single image (GrpMgr::LoadGbm: SDKImage::initFromGlobalResource) is recorded with `child: null`; its container holds the one image as child 0
  const imageOf = (rec, child) => {
    const c = child === null || child === undefined ? 0 : child;
    const k = `${rec}:${c}`;
    if (!prepared.has(k)) prepared.set(k, prepareImage(assets.childData(rec, c)));
    return prepared.get(k);
  };
  const paintOps = (ops) => {
    for (const op of ops) {
      if (op.op === 'region' || op.op === 'region2') {
        fb.alpha = op.alpha; fb.blendMode = op.mode;
        const img = imageOf(op.rec, op.child);
        if (op.op === 'region') fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
        else fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
        fb.alpha = 0xff; fb.blendMode = 0;
      } else if (op.op === 'fill') {
        fillRectColor4(surf, op.x, op.y, op.w, op.h, op.rgb | 0xff000000);
      } else if (op.op === 'fillA') {
        fillRectAlpha4(surf, op.x, op.y, op.w, op.h, op.argb);
      } else if (op.op === 'fillBlend') {
        fillRectBlend4(surf, op.x, op.y, op.w, op.h, op.mode, op.argb);
      } else if (op.op === 'text' && font) {
        let bytes = Uint8Array.from(op.hex.match(/../g) ?? [], (x) => parseInt(x, 16));
        let [start, , end, mode, fcolor, bcolor, sb, fp, b3] = op.args;
        if (op.enc === 0) {
          // a text-bank string stores 16-bit characters: the MX font draws them with the same glyph bitmaps as their CP949 codes
          // (SDKUtils::drawSubString @0x78704 sets MX property 4 for the wide encoding), at the EFont advance model of efont.js (wide16: the encoding-0 arm advances a Hangul 12 px and wraps ASCII without the +1)
          const units = utf16le(op.hex);
          bytes = encode(units);
          end = encode(units.slice(0, end)).length;
          start = encode(units.slice(0, start)).length;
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
        rgba[p] = E5((v >> 11) & 31); rgba[p + 1] = E6((v >> 5) & 63); rgba[p + 2] = E5(v & 31); rgba[p + 3] = 255;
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
        rgba[p] = E5((v >> 11) & 31); rgba[p + 1] = E6((v >> 5) & 63); rgba[p + 2] = E5(v & 31); rgba[p + 3] = 255;
      }
    },
  };
}
