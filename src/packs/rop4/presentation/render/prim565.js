// @ts-check
/** RoP4 software-graphics primitives, byte-exact in the RGB565 domain.
 *
 *  Canonical unified Pack-4 RGB565 primitive module (`DUP-08` + `DUP-14`),
 *  merging the former `src/render/rop4/ui-prim565.js` into `prim565.js` over
 *  the shared platform `src/platform/primitives/rgb565.js` with a single
 *  18 KiB Pack-4 blend table (mode 5 colour dodge over `31 - s`, `FF-08`).
 *
 *  Pack 4 draws through `SDKGraphics` / `GrpMgr` onto a 16 bpp surface
 *  (`MC_grpCreateOffScreenFrameBuffer 0xd98f0` with `[kernel+0x4f4] == 16`).
 *  - `SDKGraphics::fillRect(x,y,w,h,argb) 0x68080` (via `GrpMgr::DrawFillRectAlphaRGB 0x9dc1c`)
 *  - `SDKGraphics::fillRect(x,y,w,h) 0x68224` (via `GrpMgr::DrawFillRect 0x9af3c`)
 *  - `GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970`
 *  - `GrpMgr::ProcPixelBlending 0x9bd18` and `GrpMgr::MaskShape 0x9ddf0`
 *  - `SDKGraphics::setBlendingTable 0x63140`
 */

import {
  blendTableValue565,
  clipRect565,
  createArrayFb565,
  createBlendTable565,
  createCanvasFb565,
  isFb565,
  pack565,
  pack565Rgb,
  procPixelBlending565,
} from '../../../../platform/primitives/rgb565.js';
import {
  fillAlphaByte565,
  fillBlend565,
  fillOpaque565,
} from '../../../../platform/primitives/raster565.js';

/** @type {Map<string, any>} */
const TABLE4_CACHE = new Map();
function blendTable() {
  let table = TABLE4_CACHE.get('default');
  if (!table) {
    table = createBlendTable565({ mode5Divisor: 31 });
    TABLE4_CACHE.set('default', table);
  }
  return table;
}

/** SDKGraphics::setBlendingTable 0x63140 (mode 5 divides by 31 - s). */
/**
* @param {any} mode
* @param {any} s
* @param {any} d
* @returns {any}
*/
export function rop4BlendTableValue(mode, s, d) {
  return blendTableValue565(mode, s, d, { mode5Divisor: 31 });
}

/** MC_grpGetPixelFromRGB 0xd6b78 (0xRRGGBB -> 565). */
/**
* @param {any} rgb
* @returns {any}
*/
export function rop4Pack565(rgb) {
  return pack565(rgb);
}

/** Array-backed 565 framebuffer adapter (`{ width, height, data }`). */
/**
* @param {any} width
* @param {any} height
* @param {any} data
* @returns {any}
*/
export function rop4ArrayFb565(width, height, data) {
  return createArrayFb565(width, height, data);
}

/**
* @param {any} w
* @param {any} h
* @returns {any}
*/
export function createSurface4(w = 400, h = 240) {
  return { w, h, px: new Uint16Array(w * h) };
}

/** 565 pack of 8-bit components (`MC_grpGetPixelFromRGB 0xd6b78`, 16 bpp arm). */
/**
* @param {any} r
* @param {any} g
* @param {any} b
* @returns {any}
*/
export function pack565v4(r, g, b) {
  return pack565Rgb(r, g, b);
}

/** `SDKGraphics::fillRect(x,y,w,h,argb) 0x68080` (translate = 0, room surface). */
/**
* @param {any} fb
* @param {any} x
* @param {any} y
* @param {any} w
* @param {any} h
* @param {any} argb
* @returns {any}
*/
export function fillRectAlpha4(fb, x, y, w, h, argb) {
  const a = argb >>> 24;
  if (a === 0) return;
  const R = (argb >>> 16) & 0xff;
  const G = (argb >>> 8) & 0xff;
  const B = argb & 0xff;
  if (a === 0xff) {
    fillSolid4(fb, x, y, w, h, pack565v4(R, G, B));
    return;
  }
  let x0 = x;
  let y0 = y;
  let ww = w;
  let hh = h;
  if (x0 < 0) { ww += x0; x0 = 0; }
  if (y0 < 0) { hh += y0; y0 = 0; }
  if (x0 + ww > fb.w) ww = fb.w - x0;
  if (y0 + hh > fb.h) hh = fb.h - y0;
  if (hh <= 0) return;
  const ia = 255 - a;
  const sr = R * a;
  const sg = G * a;
  const sb = B * a;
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

/** `MC_grpFillRect 0xd6c48` with an opaque context: negative sizes flip. */
/**
* @param {any} fb
* @param {any} x
* @param {any} y
* @param {any} w
* @param {any} h
* @param {any} pixel
* @returns {any}
*/
export function fillSolid4(fb, x, y, w, h, pixel) {
  let x0 = x;
  let y0 = y;
  let ww = w;
  let hh = h;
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

/** `setColor(argb)` + `SDKGraphics::fillRect(x,y,w,h) 0x68224`. */
/**
* @param {any} fb
* @param {any} x
* @param {any} y
* @param {any} w
* @param {any} h
* @param {any} argb
* @returns {any}
*/
export function fillRectColor4(fb, x, y, w, h, argb) {
  fillSolid4(fb, x, y, w, h, pack565v4((argb >>> 16) & 0xff, (argb >>> 8) & 0xff, argb & 0xff));
}

/** `GrpMgr::ProcPixelBlending 0x9bd18` (mode <= 0x11). */
/**
* @param {any} src
* @param {any} dst
* @param {any} mode
* @param {any} alpha
* @returns {any}
*/
export function procPixelBlending4(src, dst, mode, alpha) {
  if (mode > 0x11) throw new RangeError(`rop4 prim565: blend mode ${mode} past the 18-slot table`);
  return procPixelBlending565(src, dst, mode, alpha, { table: blendTable() });
}

/** `GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970` (room surface, absolute coords). */
/**
 * Positional args: (fb, x, y, w, h, mode, argb) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function fillRectBlend4(...args) {
  const [fb, x, y, w, h, mode, argb] = args;
  const alpha = argb >>> 24;
  if (alpha === 0) return;
  const rect = clipRect565(fb.w, fb.h, x, y, w, h);
  if (!rect) return;
  const [x0, y0, x1, y1] = rect;
  const T = blendTable();
  const base = (mode & 0xff) << 10;
  const a5 = alpha >> 3;
  const a6 = (alpha & 0xf8) >> 2;
  const inv5 = 31 - a5;
  const inv6 = 62 - a6;
  const mix = alpha !== 0xff && a5 <= 30;
  const sR = base + (((argb >>> 16) & 0xff) >> 3) * 32;
  const sG = base + (((argb >>> 8) & 0xff) >> 3) * 32;
  const sB = base + ((argb & 0xff) >> 3) * 32;
  for (let yy = y0; yy < y1; yy += 1) {
    for (let xx = x0; xx < x1; xx += 1) {
      const o = yy * fb.w + xx;
      const p = fb.px[o];
      const dR = p >> 11;
      const dG = (p & 0x7e0) >> 6;
      const dB = p & 0x1f;
      let r = T[sR + dR];
      let g = T[sG + dG] << 1;
      let b = T[sB + dB];
      if (mix) {
        r = (a5 * r + inv5 * dR) >> 5;
        g = (a6 * g + inv6 * (dG << 1)) >> 6;
        b = (a5 * b + inv5 * dB) >> 5;
      }
      fb.px[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
    }
  }
}

/** `GrpMgr::MaskShape(g, cx, cy, mode, radius) 0x9ddf0`, mode 0 (spotlight). */
/**
* @param {any} fb
* @param {any} cx
* @param {any} cy
* @param {any} mode
* @param {any} radius
* @returns {any}
*/
export function maskShape4(fb, cx, cy, mode, radius) {
  const r = radius | 0;
  const r2 = Math.imul(r, r);
  if (r2 < 0) { fillRectAlpha4(fb, 0, 0, fb.w, fb.h, 0xff000000); return false; } // @0x9e1e4
  if (r2 > fb.w * fb.w + fb.h * fb.h) return false;
  const black = /** @param {any} x @param {any} y @param {any} w @param {any} h @returns {any} */ (x, y, w, h) => fillRectColor4(fb, x, y, w, h, 0xff000000);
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
  const t1 = (r - 2) * (r - 2);
  const t2 = (r - 5) * (r - 5);
  const t3 = (r - 8) * (r - 8);
  const t4 = (r - 12) * (r - 12);
  for (let y = yMin; y < yMax; y += 1) {
    const dy = y - cy;
    for (let x = xMin; x < xMax; x += 1) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      const o = y * fb.w + x;
      if (r2 < d2) { fb.px[o] = 0; continue; }
      let a = 0;
      if (d2 > t1) a = 0xc8;
      else if (d2 > t2) a = 0x96;
      else if (d2 > t3) a = 0x64;
      else if (d2 > t4) a = 0x32;
      if (a !== 0) fb.px[o] = procPixelBlending4(0, fb.px[o], 0, a);
    }
  }
  return true;
}

/* --------------------- UI fill primitives (merged from ui-prim565.js) ---- */

const asFb = /** @param {any} target @returns {any} */ (target) => (isFb565(target) ? target : createCanvasFb565(target, { defaultW: 400, defaultH: 240 }));

/** SDKGraphics::fillRect(x, y, w, h) 0x68224 (via GrpMgr::DrawFillRect 0x9af3c). */
/**
 * Positional args: (target, x, y, w, h, rgb, translate = [0, 0]) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function rop4FillRect(...args) {
  const [target, x, y, w, h, rgb, translate = [0, 0]] = args;
  const fb = asFb(target);
  return fillOpaque565(
    fb,
    (x | 0) + translate[0] + fb.ox,
    (y | 0) + translate[1] + fb.oy,
    w | 0,
    h | 0,
    pack565(rgb),
  );
}

/** SDKGraphics::fillRect(x, y, w, h, argb) 0x68080 (via GrpMgr::DrawFillRectAlphaRGB 0x9dc1c). */
/**
 * Positional args: (target, x, y, w, h, argb, translate = [0, 0]) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function rop4FillRectAlpha(...args) {
  const [target, x, y, w, h, argb, translate = [0, 0]] = args;
  const fb = asFb(target);
  const a = (argb >>> 24) & 0xff;
  if (a === 0) return 'none';
  const rgb = argb & 0xffffff;
  const dx = (x | 0) + translate[0] + fb.ox;
  const dy = (y | 0) + translate[1] + fb.oy;
  if (a === 0xff) return fillOpaque565(fb, dx, dy, w | 0, h | 0, pack565(rgb));
  return fillAlphaByte565(fb, dx, dy, w | 0, h | 0, a, rgb);
}

/** GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970 (UI target adapter). */
/**
 * Positional args: (target, x, y, w, h, mode, argb) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function rop4FillRectBlendingAlpha(...args) {
  const [target, x, y, w, h, mode, argb] = args;
  const fb = asFb(target);
  const alpha = (argb >>> 24) & 0xff;
  if (alpha === 0) return 'none';
  return fillBlend565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, alpha, argb & 0xffffff, {
    lerp: true,
    table: blendTable(),
    zeroAlphaNoop: true,
    mode5Divisor: 31,
    emitFallbackOnClipMiss: false,
    label: 'rop4 prim565',
  });
}
