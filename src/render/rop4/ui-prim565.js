/**
 * Pack-4 (검은방 4) UI fill primitives with the SDKGraphics clip/translate contract,
 * byte-exact in the RGB565 domain, over the shared pack-2 framebuffer adapters
 * (array fb or canvas 2D context).
 *
 * (Another audit area keeps its own room-draw copy of the same fills in
 * src/render/rop4/prim565.js; tests/rop4-parity-primitives.test.js replays the
 * SAME native vectors through both, so they cannot drift apart.)
 *
 * Pack 4 is NOT the DM_* engine of packs 1-3: its UI draws through
 * SDKGraphics / GrpMgr. A symbol-table + caller census of
 * `.analysis/rop4/native/libroomofprey4.arm32` shows which fills anything
 * reaches (round rects, outlines, arcs, triangles and the line wrappers have
 * no caller outside their own wrapper, so they are dead code and are NOT
 * ported):
 *
 *   GrpMgr::DrawFillRectAlphaRGB        @0x9dc1c -> SDKGraphics::fillRect(x,y,w,h,argb) @0x68080   (46 callers)
 *   GrpMgr::DrawFillRect                @0x9af3c -> SDKGraphics::fillRect(x,y,w,h)      @0x68224   (18 callers)
 *   GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970 (blend-table fill)                               (19 callers)
 *   SDKGraphics::setBlendingTable       @0x63140 (18 x 1024 table at graphics+0x85)
 *
 * tools/rop-audit/rop4-primitives-cpu.py runs those routines under Unicorn on
 * a real 400x240 565 framebuffer (the screen SDKGraphics built by SDKCanvas::
 * paint @0x61d38) and writes tests/fixtures/rop4-parity-primitives/
 * native-vectors.json, replayed by tests/rop4-parity-primitives.test.js.
 *
 * Verdict against the earlier packs (same seeded method):
 *  - the 565 pack (MC_grpGetPixelFromRGB @0xd6b78) and the alpha-blend maths of
 *    fillRect(argb) @0x681a8 are pack 2/3's (R5 = (inv*(r5<<3) + a*R8) >> 11,
 *    G6 = (inv*(g6<<2) + a*G8) >> 10), but the alpha is the RAW 8-bit alpha in
 *    the colour's top byte (`lsrs r0,ip,#0x18` @0x68094), not pack 2's percent.
 *    alpha 0 draws nothing (@0x680a0 beq), alpha 0xff is an opaque
 *    MC_grpFillRect (@0x680cc beq -> @0x681dc).
 *  - the blend table is PACK 3's (mode 5 colour dodge divides by 31 - s), see
 *    src/render/rop3/prim565.js.
 *  - DrawFillRectBlendingAlphaRGB stores nothing for alpha byte 0 (@0x9c998
 *    beq @0x9cb94) and treats alpha >= 0xf8 as opaque (`cmp fp,#0x1e; bhi`
 *    @0x9cb08).
 *  - none of these leaves honours the graphics clip rectangle; they clip to the
 *    screen bounds [g+0x20, g+0x24] only. fillRect(argb) adds the graphics
 *    translation ([g+0x7c], [g+0x80]); the blending fill does not.
 */

import { rop2Pack565, rop2Expand565, rop2ArrayFb565, rop2Fb565 } from '../rop2/prim565.js';
import { rop3BlendTableValue } from '../rop3/prim565.js';

export {
  rop2Pack565 as rop4Pack565, rop2Expand565 as rop4Expand565,
  rop2ArrayFb565 as rop4ArrayFb565, rop2Fb565 as rop4Fb565,
  rop3BlendTableValue as rop4BlendTableValue,
};

let blendTable = null;
/** SDKGraphics::setBlendingTable @0x63140 as a flat byte table
 *  (mode*1024 + src5*32 + dst5). */
function table() {
  if (!blendTable) {
    blendTable = new Uint8Array(18 * 1024);
    for (let m = 0; m < 18; m += 1) {
      for (let s = 0; s < 32; s += 1) {
        for (let d = 0; d < 32; d += 1) blendTable[m * 1024 + s * 32 + d] = rop3BlendTableValue(m, s, d) & 0xff;
      }
    }
  }
  return blendTable;
}

const up5 = (v) => (v << 3) | (v >> 2);
const up6 = (v) => (v << 2) | (v >> 4);
const cssOf = (word) => {
  const w = word & 0xffff;
  return `#${((up5(w >> 11) << 16) | (up6((w >> 5) & 0x3f) << 8) | up5(w & 0x1f)).toString(16).padStart(6, '0')}`;
};

/** A canvas fill at an explicit opacity (the audited no-pixel-access fallback;
 *  never a pixel claim). */
function canvasFill(ctx, x, y, w, h, css, alpha01) {
  const prevA = ctx.globalAlpha; const prevC = ctx.globalCompositeOperation;
  ctx.globalAlpha = alpha01;
  if (prevC !== undefined) ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = css;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = prevA === undefined ? 1 : prevA;
  if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
}

const FB_KEYS = ['lock', 'get', 'set', 'commit', 'fillOpaque'];
const isFb = (t) => !!t && typeof t === 'object' && FB_KEYS.every((k) => typeof t[k] === 'function') && 'exact' in t;
const asFb = (target) => (isFb(target) ? target : rop2Fb565(target));

/** The fill clip of @0x680d0..0x68128 / @0x9c99c..0x9c9ec, device space:
 *  x<0 -> w+=x, x=0; y<0 -> h+=y, y=0; then w = W-x / h = H-y past the far
 *  edge. No negative-size normalisation: h<=0 returns, w<=0 skips every row. */
function clipRect(fb, x, y, w, h) {
  let cx = x; let cy = y; let cw = w; let ch = h;
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { ch += cy; cy = 0; }
  if (cx + cw > fb.width) cw = fb.width - cx;
  if (cy + ch > fb.height) ch = fb.height - cy;
  if (ch <= 0 || cw <= 0) return null;
  return [cx, cy, cx + cw, cy + ch];
}

/** MC_grpFillRect @0xd6c48 (the opaque arm): negative extents are folded
 *  (x += w, w = -w), then the rect is clipped to the screen. */
function fillOpaqueDev(fb, x, y, w, h, word) {
  let cx = x; let cy = y; let cw = w; let ch = h;
  if (cw < 0) { cx += cw; cw = -cw; }
  if (ch < 0) { cy += ch; ch = -ch; }
  if (cx < 0) { cw += cx; cx = 0; }
  if (cy < 0) { ch += cy; cy = 0; }
  const x1 = Math.min(cx + cw, fb.width); const y1 = Math.min(cy + ch, fb.height);
  if (x1 <= cx || y1 <= cy) return 'none';
  if (fb.ctx && !fb.exact) canvasFill(fb.ctx, x - fb.ox, y - fb.oy, w, h, cssOf(word), 1);
  else fb.fillOpaque(cx, cy, x1, y1, word);
  return fb.exact ? 'exact' : 'fallback';
}

/**
 * SDKGraphics::fillRect(x, y, w, h) @0x68224 (via GrpMgr::DrawFillRect
 * @0x9af3c): an opaque fill with the graphics colour ([g+0x1c], 0xRRGGBB)
 * packed by MC_grpGetPixelFromRGB.
 */
export function rop4FillRect(target, x, y, w, h, rgb, translate = [0, 0]) {
  const fb = asFb(target);
  return fillOpaqueDev(fb, (x | 0) + translate[0] + fb.ox, (y | 0) + translate[1] + fb.oy, w | 0, h | 0, rop2Pack565(rgb));
}

/**
 * SDKGraphics::fillRect(x, y, w, h, argb) @0x68080 (via
 * GrpMgr::DrawFillRectAlphaRGB @0x9dc1c): alpha = argb >>> 24. 0 draws
 * nothing; 0xff is the opaque MC_grpFillRect arm; otherwise per pixel
 * R5 = (inv*(r5<<3) + a*R8) >> 11, G6 = (inv*(g6<<2) + a*G8) >> 10,
 * B5 = (inv*(b5<<3) + a*B8) >> 11 with inv = 255 - a.
 */
export function rop4FillRectAlpha(target, x, y, w, h, argb, translate = [0, 0]) {
  const fb = asFb(target);
  const a = (argb >>> 24) & 0xff;
  if (a === 0) return 'none';
  const rgb = argb & 0xffffff;
  const dx = (x | 0) + translate[0] + fb.ox; const dy = (y | 0) + translate[1] + fb.oy;
  if (a === 0xff) return fillOpaqueDev(fb, dx, dy, w | 0, h | 0, rop2Pack565(rgb));
  const rect = clipRect(fb, dx, dy, w | 0, h | 0);
  if (!rect) return 'none';
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    canvasFill(fb.ctx, dx - fb.ox, dy - fb.oy, w | 0, h | 0, cssOf(rop2Pack565(rgb)), a / 255);
    return 'fallback';
  }
  const inv = 255 - a;
  const sR = a * ((rgb >>> 16) & 0xff); const sG = a * ((rgb >>> 8) & 0xff); const sB = a * (rgb & 0xff);
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const p = fb.get(xx, yy);
      const r = (inv * ((p & 0xf800) >> 8) + sR) & 0xf800;
      const g = ((inv * ((p & 0x7e0) >> 3) + sG) >> 5) & 0x7e0;
      const b = ((inv * ((p << 3) & 0xff) + sB) >> 11) & 0x1f;
      fb.set(xx, yy, r | g | b);
    }
  }
  fb.commit();
  return 'exact';
}

const FALLBACK_COMPOSITE = Object.freeze({ 3: 'multiply', 4: 'screen', 1: 'darken', 2: 'lighten', 14: 'difference' });

/**
 * GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970 (g, x, y, w, h, mode, argb):
 * the DM blend table (mode 0..17, pack 3's table) applied between the colour
 * and the destination, lerped by the BYTE alpha of the colour word. Alpha 0
 * stores nothing (@0x9c998); a5 = (alpha & 0xf8) >> 3, opaque (no lerp) when
 * a5 > 30 (@0x9cb08). R/B = (a5*T + (31-a5)*d) >> 5, G6 = (a6*2T +
 * (62-a6)*2dG5) >> 6 with a6 = (alpha & 0xf8) >> 2.
 */
export function rop4FillRectBlendingAlpha(target, x, y, w, h, mode, argb) {
  const fb = asFb(target);
  const alpha = (argb >>> 24) & 0xff;
  if (alpha === 0) return 'none';
  const m = mode & 0xff;
  if (m > 17) throw new RangeError(`rop4 prim565: blend mode ${mode} outside setBlendingTable's 18 slots`);
  const rgb = argb & 0xffffff;
  const dx = (x | 0) + fb.ox; const dy = (y | 0) + fb.oy; // no graphics translation on this leaf
  const rect = clipRect(fb, dx, dy, w | 0, h | 0);
  if (!rect) return 'none';
  const [x0, y0, x1, y1] = rect;
  if (!fb.exact || !fb.lock(x0, y0, x1, y1)) {
    const ctx = fb.ctx;
    const prevC = ctx.globalCompositeOperation;
    if (prevC !== undefined) ctx.globalCompositeOperation = FALLBACK_COMPOSITE[m] ?? 'source-over';
    canvasFill(ctx, dx - fb.ox, dy - fb.oy, w | 0, h | 0, cssOf(rop2Pack565(rgb)), alpha / 255);
    if (prevC !== undefined) ctx.globalCompositeOperation = prevC;
    return 'fallback';
  }
  const T = table(); const base = m << 10;
  const a5 = (alpha & 0xf8) >> 3; const a6 = (alpha & 0xf8) >> 2; const inv5 = 31 - a5; const inv6 = 62 - a6;
  const mix = alpha !== 0xff && a5 <= 30;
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
