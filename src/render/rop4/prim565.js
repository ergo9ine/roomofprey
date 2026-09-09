/** RoP4 software-graphics primitives, byte-exact in the RGB565 domain.
 *
 *  Pack 4 draws through `SDKGraphics` / `GrpMgr` onto a 16 bpp surface
 *  (`MC_grpCreateOffScreenFrameBuffer @0xd98f0` with the kernel depth cell
 *  `[kernel+0x4f4] == 16`). Every routine below is a transcription of the named
 *  native function and is replayed against the ORIGINAL ARM code under Unicorn
 *  on a real 400x240 565 surface by tests/rop4-parity-room-prims.test.js
 *  (tools/rop-audit/rop4-room-cpu.py prims -> tests/fixtures/rop4-parity-room/
 *  prims-vectors.json).
 *
 *  - `SDKGraphics::fillRect(x,y,w,h,argb) @0x68080` (via `GrpMgr::
 *    DrawFillRectAlphaRGB @0x9dc1c`): alpha 0 draws nothing, 0xff is the solid
 *    `MC_grpFillRect @0xd6c48` path, anything else blends per channel with the
 *    8-bit weights `a` / `255 - a` and the 565 re-pack of @0x681a0-0x681ac.
 *  - `SDKGraphics::fillRect(x,y,w,h) @0x68224` (+ `setColor`): solid fill in the
 *    last colour, negative sizes normalised by `MC_grpFillRect`.
 *  - `GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970`: the 18-mode blending table
 *    (`SDKGraphics::setBlendingTable @0x63140`) lerped by `a5 = alpha >> 3`.
 *  - `GrpMgr::ProcPixelBlending @0x9bd18` and `GrpMgr::MaskShape @0x9ddf0` (the
 *    zoom / flash-light spotlight with a four-ring feathered edge).
 *
 *  Surfaces are `{ w, h, px: Uint16Array }`. Translation/clip of SDKGraphics are
 *  the identity for the room draw (`[g+0x7c/0x80] == 0`, full-surface clip).
 */
import { rop3BlendTableValue } from '../rop3/prim565.js';

export function createSurface4(w = 400, h = 240) {
  return { w, h, px: new Uint16Array(w * h) };
}

/** 565 pack of 8-bit components (`MC_grpGetPixelFromRGB @0xd6b78`, 16 bpp arm). */
export function pack565v4(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
}

/** `SDKGraphics::fillRect(x,y,w,h,argb) @0x68080` (translate = 0). */
export function fillRectAlpha4(fb, x, y, w, h, argb) {
  const a = argb >>> 24;
  if (a === 0) return;
  const R = (argb >>> 16) & 0xff; const G = (argb >>> 8) & 0xff; const B = argb & 0xff;
  if (a === 0xff) { fillSolid4(fb, x, y, w, h, pack565v4(R, G, B)); return; }
  let x0 = x; let y0 = y; let ww = w; let hh = h;
  if (x0 < 0) { ww += x0; x0 = 0; }
  if (y0 < 0) { hh += y0; y0 = 0; }
  if (x0 + ww > fb.w) ww = fb.w - x0;
  if (y0 + hh > fb.h) hh = fb.h - y0;
  if (hh <= 0) return;
  const ia = 255 - a;
  const sr = R * a; const sg = G * a; const sb = B * a;
  for (let yy = 0; yy < hh; yy += 1) {
    let o = (y0 + yy) * fb.w + x0;
    for (let xx = 0; xx < ww; xx += 1, o += 1) {
      const v = fb.px[o];
      const r = (ia * ((v & 0xf800) >> 8) + sr) & 0xf800;
      const g = ((ia * ((v & 0x7e0) >> 3) + sg) >> 5) & 0x7e0;
      const b5 = ((ia * ((v << 3) & 0xff) + sb) >> 11) & 0x1f;
      fb.px[o] = r | g | b5;
    }
  }
}

/** `MC_grpFillRect @0xd6c48` with an opaque context: negative sizes flip, the
 *  rectangle is clipped to the surface. */
export function fillSolid4(fb, x, y, w, h, pixel) {
  let x0 = x; let y0 = y; let ww = w; let hh = h;
  if (ww < 0) { x0 += ww; ww = -ww; }
  if (hh < 0) { y0 += hh; hh = -hh; }
  if (x0 < 0) { ww += x0; x0 = 0; }
  if (y0 < 0) { hh += y0; y0 = 0; }
  const x1 = Math.min(x0 + ww, fb.w);
  const y1 = Math.min(y0 + hh, fb.h);
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) fb.px[yy * fb.w + xx] = pixel;
  }
}

/** `setColor(argb)` + `SDKGraphics::fillRect(x,y,w,h) @0x68224`. */
export function fillRectColor4(fb, x, y, w, h, argb) {
  fillSolid4(fb, x, y, w, h, pack565v4((argb >>> 16) & 0xff, (argb >>> 8) & 0xff, argb & 0xff));
}

let table4 = null;
function blendTable() {
  if (!table4) {
    table4 = new Uint8Array(18 * 1024);
    for (let m = 0; m < 18; m += 1) {
      for (let s = 0; s < 32; s += 1) {
        for (let d = 0; d < 32; d += 1) table4[m * 1024 + s * 32 + d] = rop3BlendTableValue(m, s, d) & 0xff;
      }
    }
  }
  return table4;
}

/** The 18 KB blending table `SDKGraphics::setBlendingTable @0x63140` builds. */
export function rop4BlendTable() { return blendTable(); }

/** `GrpMgr::ProcPixelBlending @0x9bd18` (mode <= 0x11): table blend of `src`
 *  over `dst`, lerped by `a5 = alpha >> 3` unless alpha is 0xff. */
export function procPixelBlending4(src, dst, mode, alpha) {
  if (mode > 0x11) throw new RangeError(`rop4 prim565: blend mode ${mode} past the 18-slot table`);
  const T = blendTable();
  const base = mode << 10;
  const tG = T[base + (((src & 0x7e0) >> 6) << 5) + ((dst & 0x7e0) >> 6)];
  const tB = T[base + ((src & 0x1f) << 5) + (dst & 0x1f)];
  const tR = T[base + ((src >> 11) << 5) + (dst >> 11)];
  let r = tR; let g = tG << 1; let b = tB;
  const a = alpha & 0xff;
  if (a !== 0xff) {
    const a6 = (a & 0xf8) >> 2; const a5 = a >> 3; const inv = 31 - a5;
    g = (a6 * g + (62 - a6) * (((dst & 0x7e0) >> 6) << 1)) >> 6;
    b = (a5 * tB + inv * (dst & 0x1f)) >> 5;
    r = (a5 * tR + inv * (dst >> 11)) >> 5;
  }
  return ((b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0)) & 0xffff;
}

/** `GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970` (absolute coordinates). */
export function fillRectBlend4(fb, x, y, w, h, mode, argb) {
  const alpha = argb >>> 24;
  if (alpha === 0) return;
  let x0 = x; let y0 = y; let ww = w; let hh = h;
  if (x0 < 0) { ww += x0; x0 = 0; }
  if (y0 < 0) { hh += y0; y0 = 0; }
  if (x0 + ww > fb.w) ww = fb.w - x0;
  if (y0 + hh > fb.h) hh = fb.h - y0;
  if (hh <= 0 || ww <= 0) return;
  const T = blendTable();
  const base = (mode & 0xff) << 10;
  const a5 = alpha >> 3; const a6 = (alpha & 0xf8) >> 2;
  const inv5 = 31 - a5; const inv6 = 62 - a6;
  const mix = alpha !== 0xff && a5 <= 30;
  const sR = base + (((argb >>> 16) & 0xff) >> 3) * 32;
  const sG = base + (((argb >>> 8) & 0xff) >> 3) * 32;
  const sB = base + ((argb & 0xff) >> 3) * 32;
  for (let yy = y0; yy < y0 + hh; yy += 1) {
    for (let xx = x0; xx < x0 + ww; xx += 1) {
      const o = yy * fb.w + xx;
      const p = fb.px[o];
      const dR = p >> 11; const dG = (p & 0x7e0) >> 6; const dB = p & 0x1f;
      let r = T[sR + dR]; let g = T[sG + dG] << 1; let b = T[sB + dB];
      if (mix) {
        r = (a5 * r + inv5 * dR) >> 5;
        g = (a6 * g + inv6 * (dG << 1)) >> 6;
        b = (a5 * b + inv5 * dB) >> 5;
      }
      fb.px[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
    }
  }
}

/** `GrpMgr::MaskShape(g, cx, cy, mode, radius) @0x9ddf0`, mode 0 (the spotlight):
 *  black outside the circle, the four outer rings feathered by blend alphas
 *  200 / 150 / 100 / 50. Returns false when the radius exceeds the surface
 *  diagonal (nothing drawn, native returns 0). */
export function maskShape4(fb, cx, cy, mode, radius) {
  const r = radius | 0;
  const r2 = Math.imul(r, r);
  if (r2 < 0) { fillRectAlpha4(fb, 0, 0, fb.w, fb.h, 0xff000000); return false; } // @0x9e1e4
  if (r2 > fb.w * fb.w + fb.h * fb.h) return false;
  const black = (x, y, w, h) => fillRectColor4(fb, x, y, w, h, 0xff000000);
  black(0, 0, fb.w, cy - r);
  const sl = r + cy;
  black(0, sl, fb.w, fb.h - sl);
  black(0, cy - r, cx - r, 2 * r);
  const fbx = r + cx;
  black(fbx, cy - r, fb.w - fbx, 2 * r);
  if ((mode & 0xff) !== 0) throw new RangeError('rop4 maskShape: mode 1 (ProcLcdShape-style) arm is not reached by any shipped caller');
  const yMin = Math.max(0, cy - r);
  const yMax = Math.min(sl, fb.h);
  const xMax = Math.min(fbx, fb.w);
  const xMin = Math.max(0, cx - r);
  const t1 = (r - 2) * (r - 2); const t2 = (r - 5) * (r - 5);
  const t3 = (r - 8) * (r - 8); const t4 = (r - 12) * (r - 12);
  for (let y = yMin; y < yMax; y += 1) {
    const dy = y - cy;
    for (let x = xMin; x < xMax; x += 1) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      const o = y * fb.w + x;
      if (r2 < d2) { fb.px[o] = 0; continue; }
      let a = 0;
      if (d2 > t1) a = 0xc8; else if (d2 > t2) a = 0x96; else if (d2 > t3) a = 0x64; else if (d2 > t4) a = 0x32;
      if (a !== 0) fb.px[o] = procPixelBlending4(0, fb.px[o], 0, a);
    }
  }
  return true;
}
