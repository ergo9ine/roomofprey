/**
 * Pack-4 (검은방 4) UI blit: `SDKGraphics::drawRegion @0x682a4` on the 400x240
 * RGB565 screen framebuffer, plus the 565 framebuffer every UI frame paints
 * into. Pinned against Unicorn runs of the shipped routine
 * (tools/rop-audit/rop4-ui-blit-cpu.py -> tests/fixtures/rop4-parity-ui/
 * blit-vectors.json, replayed by tests/rop4-parity-ui-blit.test.js).
 *
 * Native contract (all from the entry @0x682a4..0x68410):
 *  - position = (x, y) + the graphics translation ([g+0x7c], [g+0x80])
 *    @0x682ac/0x682bc/0x682c8/0x682d8;
 *  - anchor bits: RIGHT 4 -> x -= w, BOTTOM 0x20 -> y -= h, HCENTER 2 ->
 *    x -= w >> 1, VCENTER 0x10 -> y -= h >> 1 (@0x68330-0x68368; 18 =
 *    both centres, the anchor every sprite draw passes);
 *  - transform t: `sub r3,t,#1 / cmp r3,#2 / movhi t,#0` @0x68370 - only 1..3
 *    survive, anything else is 0;
 *  - clip: SDKGraphics::setClipLCD @0x62758 against the SCREEN only (the
 *    setClip rectangle is never read by this blit - pinned by the vectors);
 *  - a pixel whose palette entry equals the image key 0xF81F is skipped
 *    (@0x69150 `cmp r7,r8`); black is opaque.
 *
 * Pure: no DOM. The staged child -> {w,h,words,opaque} expansion mirrors
 * `expandStagedChild` (images.js) but stays in the 565 domain.
 */

import { getBlendTable565 } from '../../../platform/primitives/rgb565.js';
import { paletteKeyFlags, TRANSPARENT_KEY_565 } from './image-codec.js';

function table() {
  return getBlendTable565(31);
}

export const ROP4_SCREEN = Object.freeze({ w: 400, h: 240 });

/** Anchor bits (SDKGraphics::drawRegion @0x68330-0x68368). */
export const ANCHOR = Object.freeze({ HCENTER: 2, RIGHT: 4, VCENTER: 0x10, BOTTOM: 0x20, CENTER: 18 });

const B64_LUT = new Uint8Array(128);
{
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i += 1) B64_LUT[alphabet.charCodeAt(i)] = i;
}

function b64ToBytes(b64) {
  const NodeBuffer = globalThis.Buffer;
  if (NodeBuffer) return new Uint8Array(NodeBuffer.from(b64, 'base64'));
  const len = b64.length;
  let padding = 0;
  if (len >= 2 && b64.charCodeAt(len - 1) === 61) {
    padding = b64.charCodeAt(len - 2) === 61 ? 2 : 1;
  }
  const outLen = ((len * 3) >> 2) - padding;
  const out = new Uint8Array(outLen);
  let o = 0;
  const full = len - (padding ? 4 : 0);
  for (let i = 0; i < full; i += 4) {
    const triple = (B64_LUT[b64.charCodeAt(i)] << 18)
      | (B64_LUT[b64.charCodeAt(i + 1)] << 12)
      | (B64_LUT[b64.charCodeAt(i + 2)] << 6)
      | B64_LUT[b64.charCodeAt(i + 3)];
    out[o++] = (triple >> 16) & 0xff;
    out[o++] = (triple >> 8) & 0xff;
    out[o++] = triple & 0xff;
  }
  if (padding) {
    const triple = (B64_LUT[b64.charCodeAt(full)] << 18)
      | (B64_LUT[b64.charCodeAt(full + 1)] << 12)
      | (B64_LUT[b64.charCodeAt(full + 2)] << 6)
      | B64_LUT[b64.charCodeAt(full + 3)];
    if (o < outLen) out[o++] = (triple >> 16) & 0xff;
    if (o < outLen) out[o++] = (triple >> 8) & 0xff;
    if (o < outLen) out[o++] = triple & 0xff;
  }
  return out;
}

/** Staged child (images/*.json schema) -> blit-ready 565 image. */
export function prepareImage(child, { key = TRANSPARENT_KEY_565 } = {}) {
  const { w, h, bpp, stride, palette } = child;
  if (bpp !== 8 && bpp !== 4) throw new RangeError(`rop4 ui565: ${bpp}bpp staged child unobserved`);
  const flags = paletteKeyFlags(palette, key);
  const bytes = b64ToBytes(child.pixelsB64);
  const words = new Uint16Array(w * h);
  const opaque = new Uint8Array(w * h);
  if (bpp === 8) {
    for (let y = 0; y < h; y += 1) {
      const rowOff = y * stride;
      const dstOff = y * w;
      for (let x = 0; x < w; x += 1) {
        const idx = bytes[rowOff + x];
        if (flags[idx] === 1) continue;
        words[dstOff + x] = palette[idx];
        opaque[dstOff + x] = 1;
      }
    }
  } else {
    const pairs = w >> 1;
    const odd = w & 1;
    for (let y = 0; y < h; y += 1) {
      const rowOff = y * stride;
      let dst = y * w;
      for (let bx = 0; bx < pairs; bx += 1) {
        const b = bytes[rowOff + bx];
        const hi = (b >> 4) & 0x0f;
        if (flags[hi] !== 1) {
          words[dst] = palette[hi];
          opaque[dst] = 1;
        }
        dst += 1;
        const lo = b & 0x0f;
        if (flags[lo] !== 1) {
          words[dst] = palette[lo];
          opaque[dst] = 1;
        }
        dst += 1;
      }
      if (odd) {
        const hi = (bytes[rowOff + pairs] >> 4) & 0x0f;
        if (flags[hi] !== 1) {
          words[dst] = palette[hi];
          opaque[dst] = 1;
        }
      }
    }
  }
  return Object.freeze({ w, h, words, opaque, bpp });
}


/**
 * SDKGraphics::setClipLCD @0x62758: the clip every drawRegion / drawRegionRoatate
 * entry runs on its (x, y, w, h, sx, sy) before blitting. `st` = { x, y, w, h,
 * sx, sy } is updated in place; returns true when nothing is left to draw.
 * Four arms by the transform (mode): 0 @0x62784, 1 @0x629a0, 2 @0x628b0, 3
 * @0x62854 - the flipped arms crop the SOURCE origin on the opposite side
 * (and overwrite sx / sy with the cropped excess, never adding to them).
 * iw/ih are the source extents handed in by the caller, sw/sh the screen.
 */
export function setClipLCD(st, iw, ih, sw, sh, mode) {
  const m = mode;
  const left = () => { // x < 0
    if (st.x < 0) {
      if (m === 0 || m === 1) st.sx -= st.x;
      st.w += st.x; st.x = 0;
    }
  };
  const top = () => { // y < 0
    if (st.y < 0) {
      if (m === 0 || m === 2) st.sy -= st.y;
      st.h += st.y; st.y = 0;
    }
  };
  left(); top();
  // far edges
  if (st.x + st.w > sw) {
    if (m === 2 || m === 3) { st.sx = st.x + st.w - sw; }
    st.w = sw - st.x;
  }
  if (st.y + st.h > sh) {
    if (m === 1 || m === 3) { st.sy = st.y + st.h - sh; }
    st.h = sh - st.y;
  }
  if (st.sx + st.w > iw) st.w = iw - st.sx;
  if (st.sy + st.h > ih) st.h = ih - st.sy;
  return !(st.w > 0 && st.h > 0 && sw > st.x && sh > st.y);
}

/** A 400x240 565 framebuffer with the graphics state the blit reads. */
export class Fb565 {
  constructor(w = ROP4_SCREEN.w, h = ROP4_SCREEN.h, data = new Uint16Array(w * h)) {
    this.width = w; this.height = h; this.data = data;
    this.clip = { x: 0, y: 0, w, h };
    this.tx = 0; this.ty = 0;
    this.alpha = 0xff; // [g+0x19]: set by GrpMgr::DrawImageAlpha & co
    this.blendMode = 0; // [g+0x1a]: the blend-table slot (0 = plain copy); 16 = gray (unobserved in the UI)
  }

  /** The table blend of @0x696e0-0x69790: T[mode] over the destination, lerped
   *  by a5' = (alpha >> 3) + 1 (R/B, /32) and a6' = ((alpha & 0xf8) >> 2) + 2
   *  (G, /64); a5' > 31 (alpha >= 0xf8) skips the lerp. */
  blend(src, dst) {
    if (this.blendMode === 16) throw new RangeError('rop4 ui565: gray blend mode 16 is unobserved in the UI paths');
    const T = table(); const base = this.blendMode << 10;
    const a5 = (this.alpha >> 3) + 1; const a6 = ((this.alpha & 0xf8) >> 2) + 2;
    const dR = dst >> 11; const dG = (dst & 0x7e0) >> 6; const dB = dst & 0x1f;
    let r = T[base + (src >> 11) * 32 + dR]; let g = T[base + ((src & 0x7e0) >> 6) * 32 + dG] << 1; let b = T[base + (src & 0x1f) * 32 + dB];
    if (a5 <= 0x1f) {
      r = (a5 * r + (32 - a5) * dR) >> 5;
      g = (a6 * g + (64 - a6) * (dG << 1)) >> 6;
      b = (a5 * b + (32 - a5) * dB) >> 5;
    }
    return (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
  }

  /** SDKGraphics::setClip @0x626f4: the rectangle is shifted by the current
   *  translation, clipped to the screen (x/y < 0 shrink w/h, x+w past the
   *  edge shrinks w) and stored in device space ([g+0x38..0x44]). */
  setClip(x, y, w, h) {
    let cx = x + this.tx; let cy = y + this.ty; let cw = w; let ch = h;
    if (cx < 0) { cw += cx; cx = 0; }
    if (cy < 0) { ch += cy; cy = 0; }
    if (cx + cw > this.width) cw = this.width - cx;
    if (cy + ch > this.height) ch = this.height - cy;
    this.clip = { x: cx, y: cy, w: cw, h: ch };
  }

  translate(dx, dy) { this.tx += dx; this.ty += dy; }

  /**
   * SDKGraphics::drawRegion(img, sx, sy, w, h, transform, x, y, anchor).
   * Out-of-range source rectangles are not drawn (@0x682f0/@0x682fc compare the
   * source origin against the image extent).
   */
  drawRegion(img, sx, sy, w, h, transform, x, y, anchor) {
    if (sx >= img.w || sy >= img.h) return;
    // @0x6830c-0x6831c (the transparent-image path every GBM child takes): a zero alpha
    // byte [g+0x19] (`cmp r6,#0` / `cmpne w,#0` / `ble return`) draws nothing
    if (this.alpha === 0) return;
    if (w <= 0 || h <= 0) return;
    let dx = x + this.tx;
    let dy = y + this.ty;
    if (anchor & ANCHOR.RIGHT) dx -= w;
    if (anchor & ANCHOR.BOTTOM) dy -= h;
    if (anchor & ANCHOR.HCENTER) dx -= w >> 1;
    if (anchor & ANCHOR.VCENTER) dy -= h >> 1;
    const t = (transform - 1) >>> 0 > 2 ? 0 : transform;
    // SDKGraphics::setClipLCD @0x62758 receives only the SCREEN extent ([g+0x20]/
    // [g+0x24], @0x68374/0x68380): the clip rectangle stored by setClip
    // ([g+0x38..0x44]) is not consulted by drawRegion (vectors with a clip rect
    // draw unclipped).
    const st = { x: dx, y: dy, w, h, sx, sy };
    if (setClipLCD(st, img.w, img.h, this.width, this.height, t)) return;
    const data = this.data;
    const fbW = this.width;
    const imgW = img.w;
    const imgWords = img.words;
    const imgOpaque = img.opaque;
    const stX = st.x;
    const stY = st.y;
    const stW = st.w;
    const stH = st.h;
    const stSx = st.sx;
    const stSy = st.sy;
    const flipY = (t & 1) !== 0;
    const flipX = (t & 2) !== 0;

    if (this.alpha === 0xff && this.blendMode === 0) { // @0x697dc cmp #0xff00
      for (let j = 0; j < stH; j += 1) {
        const dstRow = (stY + j) * fbW + stX;
        const srcRow = (flipY ? stSy + stH - 1 - j : stSy + j) * imgW;
        if (!flipX) {
          let si = srcRow + stSx;
          for (let i = 0; i < stW; i += 1, si += 1) {
            if (imgOpaque[si]) data[dstRow + i] = imgWords[si];
          }
        } else {
          let si = srcRow + stSx + stW - 1;
          for (let i = 0; i < stW; i += 1, si -= 1) {
            if (imgOpaque[si]) data[dstRow + i] = imgWords[si];
          }
        }
      }
      return;
    }

    if (this.blendMode === 16) throw new RangeError('rop4 ui565: gray blend mode 16 is unobserved in the UI paths');
    const T = table();
    const base = this.blendMode << 10;
    const a5 = (this.alpha >> 3) + 1;
    const a6 = ((this.alpha & 0xf8) >> 2) + 2;
    const inv5 = 32 - a5;
    const inv6 = 64 - a6;
    const needLerp = a5 <= 0x1f;
    for (let j = 0; j < stH; j += 1) {
      const dstRow = (stY + j) * fbW + stX;
      const srcRow = (flipY ? stSy + stH - 1 - j : stSy + j) * imgW;
      for (let i = 0; i < stW; i += 1) {
        const si = srcRow + (flipX ? stSx + stW - 1 - i : stSx + i);
        if (!imgOpaque[si]) continue;
        const o = dstRow + i;
        const sw = imgWords[si];
        const dst = data[o];
        const dR = dst >> 11;
        const dG = (dst & 0x7e0) >> 6;
        const dB = dst & 0x1f;
        let r = T[base + ((sw >> 11) << 5) + dR];
        let g = T[base + (((sw & 0x7e0) >> 6) << 5) + dG] << 1;
        let b = T[base + ((sw & 0x1f) << 5) + dB];
        if (needLerp) {
          r = (a5 * r + inv5 * dR) >> 5;
          g = (a6 * g + inv6 * (dG << 1)) >> 6;
          b = (a5 * b + inv5 * dB) >> 5;
        }
        data[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
      }
    }
  }

  /**
   * SDKGraphics::drawRegionRoatate(img, sx, sy, w, h, transform, x, y, anchor) @0x64b74 (the 90 / 270 degree leaf of GrpMgr::DrawImageRotateClip
   * @0x9e49c): a TRANSPOSED blit - the destination rectangle is h wide and w high (the anchor shifts use h for x and w for y), dest column
   * i walks source row (sy + i) and dest row j walks source column (sx + j); the clip is the generic setClipLCD @0x62758 over the transposed
   * source (width = image height, @0x64c60-0x64c8c: sx / sy and the extents swapped), the transform picks the walks (probed against 222 native vectors: t = 0 -> row reversed, 1 -> as is, 2 -> both reversed, 3 -> column reversed).
   */
  drawRegionRotate(img, sx, sy, w, h, transform, x, y, anchor) {
    if (sx >= img.w || sy >= img.h) return;
    if (this.alpha === 0) return;
    if (w <= 0 || h <= 0) return;
    let dx = x + this.tx;
    let dy = y + this.ty;
    if (anchor & ANCHOR.RIGHT) dx -= h;
    if (anchor & ANCHOR.BOTTOM) dy -= w;
    if (anchor & ANCHOR.HCENTER) dx -= h >> 1;
    if (anchor & ANCHOR.VCENTER) dy -= w >> 1;
    const t = (transform - 1) >>> 0 > 2 ? 0 : transform;
    const st = { x: dx, y: dy, w: h, h: w, sx: sy, sy: sx };
    if (setClipLCD(st, img.h, img.w, this.width, this.height, t)) return;
    const data = this.data;
    const fbW = this.width;
    const imgW = img.w;
    const imgWords = img.words;
    const imgOpaque = img.opaque;
    const stX = st.x;
    const stY = st.y;
    const stW = st.w;
    const stH = st.h;
    const stSx = st.sx;
    const stSy = st.sy;
    const revV = (t & 2) !== 0;
    const fwdU = (t & 1) !== 0;

    if (this.alpha === 0xff && this.blendMode === 0) {
      for (let j = 0; j < stH; j += 1) {
        const dstRow = (stY + j) * fbW + stX;
        const v = revV ? stSy + stH - 1 - j : stSy + j;
        for (let i = 0; i < stW; i += 1) {
          const u = fwdU ? stSx + i : stSx + stW - 1 - i;
          const si = u * imgW + v;
          if (imgOpaque[si]) data[dstRow + i] = imgWords[si];
        }
      }
      return;
    }

    if (this.blendMode === 16) throw new RangeError('rop4 ui565: gray blend mode 16 is unobserved in the UI paths');
    const T = table();
    const base = this.blendMode << 10;
    const a5 = (this.alpha >> 3) + 1;
    const a6 = ((this.alpha & 0xf8) >> 2) + 2;
    const inv5 = 32 - a5;
    const inv6 = 64 - a6;
    const needLerp = a5 <= 0x1f;
    for (let j = 0; j < stH; j += 1) {
      const dstRow = (stY + j) * fbW + stX;
      const v = revV ? stSy + stH - 1 - j : stSy + j; // source column (walks down the destination unless t has bit 2)
      for (let i = 0; i < stW; i += 1) {
        const u = fwdU ? stSx + i : stSx + stW - 1 - i; // source row (walks AGAINST the destination column unless t has bit 0: the 90 degree turn)
        const si = u * imgW + v;
        if (!imgOpaque[si]) continue;
        const o = dstRow + i;
        const sw = imgWords[si];
        const dst = data[o];
        const dR = dst >> 11;
        const dG = (dst & 0x7e0) >> 6;
        const dB = dst & 0x1f;
        let r = T[base + ((sw >> 11) << 5) + dR];
        let g = T[base + (((sw & 0x7e0) >> 6) << 5) + dG] << 1;
        let b = T[base + ((sw & 0x1f) << 5) + dB];
        if (needLerp) {
          r = (a5 * r + inv5 * dR) >> 5;
          g = (a6 * g + inv6 * (dG << 1)) >> 6;
          b = (a5 * b + inv5 * dB) >> 5;
        }
        data[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
      }
    }
  }

  /**
   * SDKGraphics::drawRegion(img, sx, sy, w, h, transform, x, y, pctW, pctH,
   * anchor) @0x64150: the nearest-neighbour stretch GrpMgr::DrawImageRotateExClip
   * reaches for a sprite part whose scale bytes are not (100, 100). Destination
   * size = trunc(w * pctW / 100) x trunc(h * pctH / 100) (@0x641d0-0x641e4,
   * smull by 0x51eb851f); the source step is (w << 10) / dw (@0x64200-0x64214,
   * __divsi3 on a signed quotient).
   */
  drawRegionScaled(img, sx, sy, w, h, transform, x, y, pctW, pctH, anchor) {
    if (sx >= img.w || sy >= img.h) return;
    if (this.alpha === 0 || pctW === 0 || pctH === 0) return;
    const dw = Math.trunc((w * pctW) / 100);
    const dh = Math.trunc((h * pctH) / 100);
    if (dw <= 0 || dh <= 0) return;
    // The native sampling is u = (i * stepU) >> 10 with stepU = trunc((w << 10) / dw) + 1
    // (an exact division still gets the +1: vector df1889_0[1] 62x160 at 160% height; probed on synthetic 8bpp images, w/h 7..24, scale 28..164%: u = floor(i * w / dw)).
    const stepU = Math.trunc((w << 10) / dw) + 1;
    const stepV = Math.trunc((h << 10) / dh) + 1;
    let dx = x + this.tx; let dy = y + this.ty;
    if (anchor & ANCHOR.RIGHT) dx -= dw;
    if (anchor & ANCHOR.BOTTOM) dy -= dh;
    if (anchor & ANCHOR.HCENTER) dx -= dw >> 1;
    if (anchor & ANCHOR.VCENTER) dy -= dh >> 1;
    const t = (transform - 1) >>> 0 > 2 ? 0 : transform;
    const cw = Math.min(w, img.w - sx); const ch = Math.min(h, img.h - sy);
    const fbW = this.width;
    const fbH = this.height;
    const j0 = dy < 0 ? -dy : 0;
    const j1 = dy + dh > fbH ? fbH - dy : dh;
    const i0 = dx < 0 ? -dx : 0;
    const i1 = dx + dw > fbW ? fbW - dx : dw;
    if (j0 >= j1 || i0 >= i1) return;
    if (this.blendMode === 16) throw new RangeError('rop4 ui565: gray blend mode 16 is unobserved in the UI paths');
    // Strictly keep the table-blend pass (no 0xff00 plain-copy shortcut on this leaf: green loses its low bit).
    const T = table();
    const base = this.blendMode << 10;
    const a5 = (this.alpha >> 3) + 1;
    const a6 = ((this.alpha & 0xf8) >> 2) + 2;
    const inv5 = 32 - a5;
    const inv6 = 64 - a6;
    const needLerp = a5 <= 0x1f;
    const data = this.data;
    const imgW = img.w;
    const imgWords = img.words;
    const imgOpaque = img.opaque;
    const flipY = (t & 1) !== 0;
    const flipX = (t & 2) !== 0;
    for (let j = j0; j < j1; j += 1) {
      let v = (j * stepV) >> 10;
      if (flipY) v = h - 1 - v;
      if (v < 0 || v >= ch) continue;
      const srcRow = (sy + v) * imgW + sx;
      const dstRow = (dy + j) * fbW + dx;
      for (let i = i0; i < i1; i += 1) {
        let u = (i * stepU) >> 10;
        if (flipX) u = w - 1 - u;
        if (u < 0 || u >= cw) continue;
        const si = srcRow + u;
        if (!imgOpaque[si]) continue;
        const o = dstRow + i;
        const sw = imgWords[si];
        const dst = data[o];
        const dR = dst >> 11;
        const dG = (dst & 0x7e0) >> 6;
        const dB = dst & 0x1f;
        let r = T[base + ((sw >> 11) << 5) + dR];
        let g = T[base + (((sw & 0x7e0) >> 6) << 5) + dG] << 1;
        let b = T[base + ((sw & 0x1f) << 5) + dB];
        if (needLerp) {
          r = (a5 * r + inv5 * dR) >> 5;
          g = (a6 * g + inv6 * (dG << 1)) >> 6;
          b = (a5 * b + inv5 * dB) >> 5;
        }
        data[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
      }
    }
  }

  /**
   * SDKGraphics::drawRegionRoatate(img, sx, sy, w, h, transform, x, y, pctW, pctH,
   * anchor) @0x6368c (11 ints): the scaled 90 / 270 degree leaf GrpMgr::DrawEffectClip
   * reaches for a rotated part whose scale is not 100 / 100 (uigfx.js `rot2`). The
   * destination rectangle is dh wide and dw high, dw = trunc(w * pctW / 100) and
   * dh = trunc(h * pctH / 100) (smull by 0x51eb851f @0x636f4-0x63708); the anchor
   * shifts use dh for x and dw for y (@0x63810-0x63860). Source steps are
   * trunc((w << 10) / dw) + 1 and trunc((h << 10) / dh) + 1 (@0x63724 / @0x63748,
   * the +1 at @0x63868 / @0x638b0); destination row j walks the source columns and
   * destination column i walks the source rows, flipped by the transform as in
   * drawRegionRotate. Screen clipping is per pixel (@0x63950-0x63980), the blend is
   * the table blend with no plain-copy shortcut (@0x63984-0x63a68).
   */
  drawRegionRotateScaled(img, sx, sy, w, h, transform, x, y, pctW, pctH, anchor) {
    if (sx >= img.w || sy >= img.h) return;
    if (this.alpha === 0 || pctW === 0 || pctH === 0) return;
    const dw = Math.trunc((w * pctW) / 100);
    const dh = Math.trunc((h * pctH) / 100);
    if (dw <= 0 || dh <= 0) return;
    const stepU = Math.trunc((w << 10) / dw) + 1;
    const stepV = Math.trunc((h << 10) / dh) + 1;
    let dx = x + this.tx; let dy = y + this.ty;
    if (anchor & ANCHOR.RIGHT) dx -= dh;
    if (anchor & ANCHOR.BOTTOM) dy -= dw;
    if (anchor & ANCHOR.HCENTER) dx -= dh >> 1;
    if (anchor & ANCHOR.VCENTER) dy -= dw >> 1;
    const t = (transform - 1) >>> 0 > 2 ? 0 : transform;
    const fbW = this.width;
    const fbH = this.height;
    const j0 = dy < 0 ? -dy : 0;
    const j1 = dy + dw > fbH ? fbH - dy : dw;
    const i0 = dx < 0 ? -dx : 0;
    const i1 = dx + dh > fbW ? fbW - dx : dh;
    if (j0 >= j1 || i0 >= i1) return;
    if (this.blendMode === 16) throw new RangeError('rop4 ui565: gray blend mode 16 is unobserved in the UI paths');
    // The 4bpp arm (@0x64124) addresses the source by BYTES from (sx >> 1): an odd sx
    // samples from the even column (pinned by the df2131_0 vector: sx 99 draws sx 98).
    const sx0 = img.bpp === 4 ? sx & ~1 : sx;
    // Strictly keep the table-blend pass (no plain-copy shortcut @0x63984-0x63a68).
    const T = table();
    const base = this.blendMode << 10;
    const a5 = (this.alpha >> 3) + 1;
    const a6 = ((this.alpha & 0xf8) >> 2) + 2;
    const inv5 = 32 - a5;
    const inv6 = 64 - a6;
    const needLerp = a5 <= 0x1f;
    const data = this.data;
    const imgW = img.w;
    const imgWords = img.words;
    const imgOpaque = img.opaque;
    const imgLen = imgWords.length;
    const flipU = (t & 2) !== 0;
    const revV = (t & 1) === 0;
    for (let j = j0; j < j1; j += 1) {
      let u = (j * stepU) >> 10; // source column offset (walks down the destination)
      if (flipU) u = w - 1 - u;
      const sxU = sx0 + u;
      const dstRow = (dy + j) * fbW + dx;
      for (let i = i0; i < i1; i += 1) {
        let v = (i * stepV) >> 10; // source row offset (walks across the destination)
        if (revV) v = h - 1 - v;
        // No source-rectangle clip: the sample address is the linear buffer offset
        // (sy * imgW + sx, @0x637fc) plus the walks, so a step landing one past the
        // rectangle reads the next row (pinned by the df1922_0 vector at 270% scale).
        const si = (sy + v) * imgW + sxU;
        if (si < 0 || si >= imgLen) continue;
        if (!imgOpaque[si]) continue;
        const o = dstRow + i;
        const sw = imgWords[si];
        const dst = data[o];
        const dR = dst >> 11;
        const dG = (dst & 0x7e0) >> 6;
        const dB = dst & 0x1f;
        let r = T[base + ((sw >> 11) << 5) + dR];
        let g = T[base + (((sw & 0x7e0) >> 6) << 5) + dG] << 1;
        let b = T[base + ((sw & 0x1f) << 5) + dB];
        if (needLerp) {
          r = (a5 * r + inv5 * dR) >> 5;
          g = (a6 * g + inv6 * (dG << 1)) >> 6;
          b = (a5 * b + inv5 * dB) >> 5;
        }
        data[o] = (b & 0x1f) | (r << 11) | ((g << 5) & 0x7e0);
      }
    }
  }
}
