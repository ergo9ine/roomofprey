// @ts-check
/*
 * Pack-2 (검은방 2) DM_* drawing primitives, byte-exact in the RGB565 domain.
 *
 * The native renders every UI rectangle, frame band, rounded box and 1-px
 * line straight into the 240x400 RGB565 framebuffer. Canvas fills in sRGB
 * bytes (globalAlpha, roundRect anti-aliasing, 8-bit colours) cannot match
 * those words, so the pack-2 painters route their primitive draws through
 * this module. Every function mirrors one guest routine of
 * libroomofprey2.arm32 and is pinned against Unicorn executions of that
 * routine (tools/rop-audit/rop2-primitives-cpu.py ->
 * tests/fixtures/rop2-parity-primitives/native-vectors.json).
 *
 * Colour words: MC_grpGetPixelFromRGB @0x77e68 (16-bit kernel arm @0x77eb8)
 * packs 0xRRGGBB as (R>>3)<<11 | (G>>2)<<5 | B>>3. The port expands a 565
 * word the way every pack-2 raster is expanded (scripts/extract_assets.py
 * palette decode, effects.js upscale5/6): bit replication
 * R8 = r5<<3 | r5>>2, G8 = g6<<2 | g6>>4, B8 = b5<<3 | b5>>2. Reading a
 * canvas pixel back is the exact inverse (R8>>3, G8>>2, B8>>3).
 *
 * Targets ("fb"): an array framebuffer ({ width, height, data: Uint16Array })
 * or a canvas 2D context through rop2Fb565(ctx). A context without pixel
 * access (headless recorders) degrades to canvas fills over the same native
 * coverage with the quantised colour; the returned status says which path
 * ran ('exact' | 'fallback').
 */

import {
  colorNumber,
  createArrayFb565,
  createCanvasFb565,
  css565,
  expand565,
  getBlendTable565,
  isFb565,
  pack565,
  pctToAlphaByte,
  procPixelBlending565,
  quantize888,
  withFb565Batch,
} from '../../../../platform/primitives/rgb565.js';
import {
  drawLine565,
  drawRect565,
  drawRoundLineRect565,
  fillAlphaPct565,
  fillBlend565,
  fillOpaque565,
  fillRoundRect565,
  prodLcdMosaic565,
  worstStatus,
} from '../../../../platform/primitives/raster565.js';

/* ------------------------------------------------------------ colour words */

/** MC_grpGetPixelFromRGB 0x77e68 (depth 16 0x77eb8): 0xRRGGBB -> 565.
 * @param {number} rgb
 * @returns {number}
 */
export function rop2Pack565(rgb) {
  return pack565(rgb);
}

/** A 565 word expanded to the port's 8-bit channels (bit replication).
 * @param {number} word
 * @returns {[number, number, number]}
 */
export function rop2Expand565(word) {
  return expand565(word);
}

/** 0xRRGGBB (number) or '#rrggbb' -> the 0xRRGGBB the native framebuffer
 *  shows for it (pack to 565, expand like every pack-2 raster).
 * @param {number | string} color
 * @returns {number}
 */
export function rop2Quantize888(color) {
  return quantize888(color);
}

/** The CSS colour of a native fill colour after the 565 round trip.
 * @param {number | string} color
 * @returns {string}
 */
export function rop2Css565(color) {
  return css565(color);
}

/** '#rgb' / '#rrggbb' / 'rgb(r,g,b)' / 0xRRGGBB -> 0xRRGGBB.
 * @param {number | string} color
 * @returns {number}
 */
export function rop2ColorNumber(color) {
  return colorNumber(color);
}

/** DM_FillRectAlphaRGB 0x33d64..0x33e00: a = (pct & 0xff) * 255 / 100 (the
 *  0x51eb851f magic, lsr #5), `and #0xff` — no clamp (0xff -> 138).
 * @param {number} pct
 * @returns {number}
 */
export function rop2PctToAlpha(pct) {
  return pctToAlphaByte(pct);
}

/* ------------------------------------------------------------ blend table */

/* DM_SetBlendingTable565 @0x35094 as a static flat byte table (mode*1024 +
 *  src5*32 + dst5, the index the 565 leaves build). Pack 2 FF-08: mode5Divisor 32. */
/** @returns {Uint8Array} */
function table() {
  return getBlendTable565(32);
}

/** DM_ProcPixelBlending 0x3319c, 565 arm 0x332fc (mode <= 0x11): the leaf
 *  DM_FillRoundRectRGB uses for its arc pixels.
 * @param {number} src
 * @param {number} dst
 * @param {number} mode
 * @param {number} alpha
 * @returns {number}
 */
export function rop2ProcPixelBlending(src, dst, mode, alpha) {
  return procPixelBlending565(src, dst, mode, alpha, { table: table(), zeroAlphaNoop: false });
}

/* ------------------------------------------------------------ fb targets */

/** Array framebuffer: data is a Uint16Array of width*height 565 words.
 * @param {number} width
 * @param {number} height
 * @param {Uint16Array} [data]
 */
export function rop2ArrayFb565(width, height, data = new Uint16Array(width * height)) {
  return createArrayFb565(width, height, data);
}

/** A canvas 2D context as a 565 target (240x400 default device).
 * @param {any} ctx
 */
export function rop2Fb565(ctx) {
  return createCanvasFb565(ctx, { defaultW: 240, defaultH: 400 });
}

/** @param {any} target */
const asFb = (target) => (isFb565(target) ? target : rop2Fb565(target));
const worst = worstStatus;

/** Run multiple Pack-2 565 draws inside one `getImageData`/`putImageData` lock.
 * @param {any} target
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {(fb: any) => any} fn
 */
export function rop2Batch565(target, x0, y0, x1, y1, fn) {
  const fb = asFb(target);
  return withFb565Batch(fb, (x0 | 0) + fb.ox, (y0 | 0) + fb.oy, (x1 | 0) + fb.ox, (y1 | 0) + fb.oy, () => fn(fb));
}

/* ------------------------------------------------------------ primitives */

/**
 * DM_FillRectRGB 0x36abc -> DM_SetFgColor + MC_grpFillRect 0x77f38: an
 * opaque fill of the packed colour. Negative w/h are normalised first
 * (x += w, w = -w 0x77f6c), then clipped to the framebuffer.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | string} color
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function dmFillRectRGB(target, x, y, w, h, color) {
  const fb = asFb(target);
  return fillOpaque565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pack565(colorNumber(color)));
}

/**
 * DM_FillRectAlphaRGB 0x33d14, 565 arm 0x33ecc: pct 0 draws nothing;
 * a = rop2PctToAlpha(pct).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} pct
 * @param {number | string} color
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function dmFillRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return fillAlphaPct565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pct, colorNumber(color));
}

/**
 * DM_FillRectBlendingRGB 0x33a68, 565 arm 0x33c48: opaque table blend.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @param {number | string} color
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function dmFillRectBlendingRGB(target, x, y, w, h, mode, color) {
  const fb = asFb(target);
  return fillBlend565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, 0xff, colorNumber(color), {
    lerp: false,
    table: table(),
    zeroAlphaNoop: false,
    mode5Divisor: 32,
    label: 'rop2 prim565',
  });
}

/**
 * DM_FillRectBlendingAlphaRGB 0x34024, 565 arm 0x34270: the table blend
 * lerped by a BYTE alpha (Pack 2 FF-08: alpha 0 still runs the table blend).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @param {number} alpha
 * @param {number | string} color
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function dmFillRectBlendingAlphaRGB(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return fillBlend565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, mode, alpha, colorNumber(color), {
    lerp: true,
    table: table(),
    zeroAlphaNoop: false,
    mode5Divisor: 32,
    label: 'rop2 prim565',
  });
}

/** DM_DrawRectAlphaRGB 0x33f7c: four DM_FillRectAlphaRGB edges.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} pct
 * @param {number | string} color
 * @returns {string}
 */
export function dmDrawRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = asFb(target);
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectAlphaRGB(fb, x, y, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y - 1 + h, w, 1, pct, color),
    dmFillRectAlphaRGB(fb, x, y, 1, h, pct, color),
    dmFillRectAlphaRGB(fb, x - 1 + w, y, 1, h, pct, color),
  ]));
}

/** DM_DrawRectBlendingAlphaRGB 0x343cc: four edges through DM_FillRectBlendingAlphaRGB.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} mode
 * @param {number} alpha
 * @param {number | string} color
 * @returns {string}
 */
export function dmDrawRectBlendingAlphaRGB(target, x, y, w, h, mode, alpha, color) {
  const fb = asFb(target);
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => worst([
    dmFillRectBlendingAlphaRGB(fb, x, y, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x, y - 1 + h, w, 1, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x, y, 1, h, mode, alpha, color),
    dmFillRectBlendingAlphaRGB(fb, x - 1 + w, y, 1, h, mode, alpha, color),
  ]));
}

/* ------------------------------------------------------------ lines */

/** DM_DrawLineRGB 0x37d54 -> MC_grpDrawLine 0x78688 (inclusive ends).
 * @param {any} target
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @param {number | string} color
 * @returns {'exact' | 'fallback' | 'none'}
 */
export function dmDrawLineRGB(target, x1, y1, x2, y2, color) {
  const fb = asFb(target);
  return drawLine565(fb, (x1 | 0) + fb.ox, (y1 | 0) + fb.oy, (x2 | 0) + fb.ox, (y2 | 0) + fb.oy, pack565(colorNumber(color)));
}

/** DM_DrawRectRGB 0x36a1c -> MC_grpDrawRect(x, y, w-1, h-1) 0x787a0.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | string} color
 * @returns {string}
 */
export function dmDrawRectRGB(target, x, y, w, h, color) {
  const fb = asFb(target);
  return drawRect565(fb, x, y, w, h, pack565(colorNumber(color)));
}

/* ------------------------------------------------------------ rounded */

/** DM_FillRoundRectRGB 0x36fb8 (x, y, w, h, r, pct, colour).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @param {number} pct
 * @param {number | string} color
 * @returns {string}
 */
export function dmFillRoundRectRGB(target, x, y, w, h, r, pct, color) {
  const fb = asFb(target);
  const rgb = colorNumber(color);
  return fillRoundRect565(fb, x, y, w, h, r, pct, rgb, pack565(rgb), rop2ProcPixelBlending);
}

/* ------------------------------------------------------------ MenuFrame */

/** @param {number} v @returns {number} */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** MenuFrame_returnAlignXY 0x611f8 over halfword x/y: 4 -> y -= h, else
 *  2 -> y -= h>>1; then 0x10 -> x -= w>>1, else 0x20 -> x -= w.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} align
 * @returns {number[]}
 */
export function rop2MenuAlignXY(x, y, w, h, align) {
  let ax = x; let ay = y;
  if (align & 4) ay = y - h;
  else if (align & 2) ay = y - (h >> 1);
  if (align & 0x10) ax = x - (w >> 1);
  else if (align & 0x20) ax = x - w;
  return [s16(ax), s16(ay)];
}

/* The style-1 band colours of MenuFrame_drawPopupFrame_XYWH (literals
 *  @0x62778/0x6277c/0x62780 then black) and the style-2 edge (@0x62774). */
export const ROP2_POPUP_FRAME_BANDS = Object.freeze([0x898989, 0x575757, 0x292929, 0x000000, 0x292929, 0x575757, 0x898989]);
export const ROP2_POPUP_FRAME_EDGE = 0x383838;

/**
 * MenuFrame_drawPopupFrame_XYWH 0x62520 (x, y, w, h, style s8, pct):
 * style 0 -> one black DM_FillRectAlphaRGB (x, y, w, h); style 1 -> seven
 * bands y, y+1, y+2 (0x898989/0x575757/0x292929), black body (y+3, h-6),
 * then 0x292929/0x575757/0x898989 rows; any other style -> 0x383838 row,
 * black body (y+1, h-2), 0x383838 row. Every row y is s16-wrapped.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {...number} opts
 * @returns {string}
 */
export function rop2MenuFramePopupXYWH(target, x, y, w, h, ...opts) {
  const [style, pct] = opts;
  const fb = asFb(target);
  const st = ((style & 0xff) << 24) >> 24;
  /** @param {number} yy @param {number} hh @param {number | string} c */
  const f = (yy, hh, c) => dmFillRectAlphaRGB(fb, x, yy, w, hh, pct, c);
  if (st === 0) return f(y, h, 0);
  return withFb565Batch(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, ((x + w) | 0) + fb.ox, ((y + h) | 0) + fb.oy, () => {
    if (st === 1) {
      const body = s16(h - 6);
      const s = [f(y, 1, 0x898989), f(s16(y + 1), 1, 0x575757), f(s16(y + 2), 1, 0x292929), f(s16(y + 3), body, 0)];
      let yy = s16(y + 3 + body);
      s.push(f(yy, 1, 0x292929)); yy = s16(yy + 1);
      s.push(f(yy, 1, 0x575757)); yy = s16(yy + 1);
      s.push(f(yy, 1, 0x898989));
      return worst(s);
    }
    const body = s16(h - 2);
    return worst([f(y, 1, 0x383838), f(s16(y + 1), body, 0), f(s16(y + 1 + body), 1, 0x383838)]);
  });
}

/** MenuFrame_drawRoundLineRect 0x627bc (x, y, w, h, line, body, pct):
 *  top (x+1, y, w-2, 1), left (x, y+1, 1, h-2), right (x+w-1, y+1, 1, h-2),
 *  bottom (x+1, y+h-1, w-2, 1) in `line`, then the body (x+1, y+1, w-2, h-2)
 *  in `body` — the four corner pixels are never touched.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | string} line
 * @param {number | string} body
 * @param {number} pct
 * @returns {string}
 */
export function rop2MenuFrameRoundLineRect(target, x, y, w, h, line, body, pct) {
  return drawRoundLineRect565(asFb(target), x, y, w, h, colorNumber(line), colorNumber(body), pct);
}

/** MenuFrame_drawSelRectColor 0x62d48 (x, y, w, h, align, fill, edge, pct):
 *  after returnAlignXY — body (x+3, y, w-6, h) in `fill`, then (x, y+1, 1,
 *  h-2), (x+1, y, 2, h), (x+w-3, y, 2, h), (x+w-1, y+1, 1, h-2) in `edge`.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} align
 * @param {number | string} fill
 * @param {number | string} edge
 * @param {number} pct
 * @returns {string}
 */
export function rop2MenuFrameSelRectColor(target, x, y, w, h, align, fill, edge, pct) {
  const fb = asFb(target);
  const [ax, ay] = rop2MenuAlignXY(x, y, w, h, align);
  return withFb565Batch(fb, ax + fb.ox, ay + fb.oy, ax + (w | 0) + fb.ox, ay + (h | 0) + fb.oy, () => worst([
    dmFillRectAlphaRGB(fb, ax + 3, ay, w - 6, h, pct, fill),
    dmFillRectAlphaRGB(fb, ax, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay, 2, h, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 3 + w, ay, 2, h, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 1 + w, ay + 1, 1, h - 2, pct, edge),
  ]));
}

/* MenuFrame_drawMenuSelRect @0x62e60 palette (literals @0x62eac..0x62eb8). */
export const ROP2_MENU_SEL_RECT = Object.freeze({
  selFill: 0x444738, selEdge: 0xe1bd76, normalFill: 0x1e2217, normalEdge: 0x505342, pct: 0x64,
});

/** MenuFrame_drawMenuSelRect 0x62e60 (x, y, w, h, align, selected byte):
 *  drawSelRectColor at PERCENT 100 with the selected/normal palette.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} align
 * @param {number} selected
 * @returns {string}
 */
export function rop2MenuFrameMenuSelRect(target, x, y, w, h, align, selected) {
  const p = ROP2_MENU_SEL_RECT;
  const sel = (selected & 0xff) !== 0;
  return rop2MenuFrameSelRectColor(target, x, y, w, h, align, sel ? p.selFill : p.normalFill, sel ? p.selEdge : p.normalEdge, p.pct);
}

/** MenuFrame_drawEdgeDrawBox 0x62c28 (x, y, w, h, align, pct, edge, fill):
 *  after returnAlignXY — (x, y+1, 1, h-2), (x+1, y, w-2, 1), (x+1, y+h-1,
 *  w-2, 1), (x+w-1, y+1, 1, h-2) in `edge`, then (x+1, y+1, w-2, h-2) in
 *  `fill`; corners untouched.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} align
 * @param {number} pct
 * @param {number | string} edge
 * @param {number | string} fill
 * @returns {string}
 */
export function rop2MenuFrameEdgeDrawBox(target, x, y, w, h, align, pct, edge, fill) {
  const fb = asFb(target);
  const [ax, ay] = rop2MenuAlignXY(x, y, w, h, align);
  return withFb565Batch(fb, ax + fb.ox, ay + fb.oy, ax + (w | 0) + fb.ox, ay + (h | 0) + fb.oy, () => worst([
    dmFillRectAlphaRGB(fb, ax, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay, w - 2, 1, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay - 1 + h, w - 2, 1, pct, edge),
    dmFillRectAlphaRGB(fb, ax - 1 + w, ay + 1, 1, h - 2, pct, edge),
    dmFillRectAlphaRGB(fb, ax + 1, ay + 1, w - 2, h - 2, pct, fill),
  ]));
}

/** The DSC sheet shared by MenuFrame_drawItemDscBox 0x628cc (pct 0x3c) and
 *  EventMgr_drawDscBox 0x39c18 (the dialogue box): over the LCD (W, H) —
 *  sides (0, y+3, 1, H-y-3) / (W-1, ...), bottom (0, H-1, W, 1) in
 *  0x4b4d4b, rows y / y+1 / y+2 in 0x898989 / 0x575757 / 0x292929, then the
 *  body (0, y+3, W, H-y) in 0x080808 (it runs past the LCD bottom and
 *  re-blends the side and bottom edges). Rows are halfword-wrapped.
 * @param {any} target
 * @param {number} y
 * @param {number} pct
 * @returns {string}
 */
export function rop2DscBox(target, y, pct) {
  const fb = asFb(target);
  const W = fb.lcdW; const H = fb.lcdH;
  const yy = y & 0xffff;
  const hh = s16(H - yy);
  /** @param {number} x @param {number} ry @param {number} w @param {number} h @param {number | string} c */
  const f = (x, ry, w, h, c) => dmFillRectAlphaRGB(fb, x, ry, w, h, pct, c);
  return withFb565Batch(fb, fb.ox, Math.min(y | 0, H) + fb.oy, W + fb.ox, H + fb.oy, () => {
    const s = [f(0, y + 3, 1, hh - 3, 0x4b4d4b), f(W - 1, y + 3, 1, hh - 3, 0x4b4d4b), f(0, H - 1, W, 1, 0x4b4d4b), f(0, y, W, 1, 0x898989)];
    let ry = s16(yy + 1);
    s.push(f(0, ry, W, 1, 0x575757)); ry = s16(ry + 1);
    s.push(f(0, ry, W, 1, 0x292929)); ry = s16(ry + 1);
    s.push(f(0, ry, W, hh, 0x080808));
    return worst(s);
  });
}

/** MenuFrame_drawItemDscBox 0x628cc (y): the DSC sheet at PERCENT 0x3c.
 * @param {any} target
 * @param {number} y
 * @returns {string}
 */
export function rop2MenuFrameItemDscBox(target, y) {
  return rop2DscBox(target, y, 0x3c);
}

/** EventMgr_drawDscBox 0x39c18 (y, fade): the dialogue DSC sheet at
 *  PERCENT (60 - min(fade, 60)) & 0xff (signed compare 0x39c48).
 * @param {any} target
 * @param {number} y
 * @param {number} fade
 * @returns {string}
 */
export function rop2EventMgrDscBox(target, y, fade) {
  const f = fade | 0;
  return rop2DscBox(target, y, (0x3c - (f < 0x3c ? f : 0x3c)) & 0xff);
}

/** EventMgr_drawNameBox 0x3b674 (x, y, nameId, side, fade s8) — the tag
 *  rectangles only (the name text is the HF text layer): top = y-16; pct =
 *  (0x50 - min(fade, 0x50)) & 0xff; side != 0 -> box x = x, five rows
 *  (x, top+i, 0x34+i, 1); side 0 -> box x = W-0x39-x, rows start at x+5 and
 *  step left (right edge fixed); then the 0x39 x 0xb body at (box x, top+5),
 *  all 0x5e5f5c. Returns the box origin (the text sits at +13, +4).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} side
 * @param {number} fade
 * @returns {{x: number, y: number, pct: number, status: string}}
 */
export function rop2EventMgrNameBox(target, x, y, side, fade) {
  const fb = asFb(target);
  const top = y - 16;
  const fd = ((fade & 0xff) << 24) >> 24;
  const pct = (0x50 - (fd < 0x50 ? fd : 0x50)) & 0xff;
  const bx = side ? x : fb.lcdW - 0x39 - x;
  let rx = side ? x : bx + 5;
  const status = withFb565Batch(fb, bx + fb.ox, top + fb.oy, bx + 0x39 + fb.ox, top + 16 + fb.oy, () => {
    const s = [];
    for (let i = 0; i < 5; i += 1) {
      s.push(dmFillRectAlphaRGB(fb, rx, top + i, 0x34 + i, 1, pct, 0x5e5f5c));
      if (!side) rx -= 1;
    }
    s.push(dmFillRectAlphaRGB(fb, bx, top + 5, 0x39, 0xb, pct, 0x5e5f5c));
    return worst(s);
  });
  return { x: bx, y: top, pct, status };
}

/** MenuFrame_drawSideGraBox 0x62a4c (x, y, w, h, align, pct): after
 *  returnAlignXY, columns 2/2/3 px of 0x777777/0x3f3f3f/0x0e0e0e, the w-14
 *  body in 0x080808, then 3/2/2 px of 0x0e0e0e/0x3f3f3f/0x777777 (x steps are
 *  halfword-wrapped).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} align
 * @param {number} pct
 * @returns {string}
 */
export function rop2MenuFrameSideGraBox(target, x, y, w, h, align, pct) {
  const fb = asFb(target);
  const [ax0, ay] = rop2MenuAlignXY(x, y, w, h, align);
  const cols = [[0, 2, 0x777777], [2, 2, 0x3f3f3f], [2, 3, 0x0e0e0e], [3, w - 14, 0x080808], [w - 14, 3, 0x0e0e0e], [3, 2, 0x3f3f3f], [2, 2, 0x777777]];
  return withFb565Batch(fb, ax0 + fb.ox, ay + fb.oy, ax0 + (w | 0) + fb.ox, ay + (h | 0) + fb.oy, () => {
    let ax = ax0;
    const s = [];
    for (const [dx, cw, c] of cols) {
      ax = s16(ax + dx);
      s.push(dmFillRectAlphaRGB(fb, ax, ay, cw, h, pct, c));
    }
    return worst(s);
  });
}

/** MenuFrame_drawScrollBar 0x62270 (x, y, count, index, h): step =
 *  idiv(h, count); thumb y = y+h-step when index == count, else
 *  y+(index-1)*step. Opaque: arrow heads in fg 0x9c9a9c ((x, y-6, 2, 1),
 *  (x-1, y-5, 4, 1), (x-2, y-4, 6, 2)), track (x, y, 2, h) 0x3c3c3c, thumb
 *  (x, ty, 2, step) 0x999999, tail heads (x-2, y+h+2, 6, 2), (x-1, y+h+4,
 *  4, 1), (x, y+h+5, 2, 1).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} count
 * @param {number} index
 * @param {number} h
 * @returns {string}
 */
export function rop2MenuFrameScrollBar(target, x, y, count, index, h) {
  const fb = asFb(target);
  const step = count === 0 ? 0 : Math.trunc(h / count);
  const end = h + y;
  const ty = index === count ? end - step : (index - 1) * step + y;
  return worst([
    dmFillRectRGB(fb, x, y - 6, 2, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x - 1, y - 5, 4, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x - 2, y - 4, 6, 2, 0x9c9a9c),
    dmFillRectRGB(fb, x, y, 2, h, 0x3c3c3c),
    dmFillRectRGB(fb, x, ty, 2, step, 0x999999),
    dmFillRectRGB(fb, x - 2, end + 2, 6, 2, 0x9c9a9c),
    dmFillRectRGB(fb, x - 1, end + 4, 4, 1, 0x9c9a9c),
    dmFillRectRGB(fb, x, end + 5, 2, 1, 0x9c9a9c),
  ]);
}

/** MenuFrame_drawArrow 0x620a8 (x, y, dir) in fg 0x5c7949, opaque DM_FillRect
 *  rows: dir 0 / 3 -> four rows y..y+3 of width 7,5,3,1 (dir 0, x, x+1, ..)
 *  or 1,3,5,7 (dir 3, x+3, x+2, ..); dir 1 / other -> a seven-row wedge
 *  (widths 1..4 then 3..1) leaning left (dir 1, from x+3) or flush at x.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} dir
 * @returns {string}
 */
export function rop2MenuFrameArrow(target, x, y, dir) {
  const fb = asFb(target);
  const c = 0x5c7949;
  const s = [];
  if (dir === 0 || dir === 3) {
    const baseX = dir === 3 ? s16(x + 3) : s16(x);
    const dw = dir === 3 ? 2 : -2; const dx = dir === 3 ? -1 : 1;
    let w = dir === 3 ? 1 : 7; let ox = 0;
    for (let i = 0; i < 4; i += 1) { s.push(dmFillRectRGB(fb, ox + baseX, i + y, w, 1, c)); ox += dx; w += dw; }
    return worst(s);
  }
  const x0 = dir === 1 ? s16(x + 3) : s16(x);
  const lean = dir === 1 ? -1 : 0;
  let ox = 0;
  for (let i = 0; i < 4; i += 1) { s.push(dmFillRectRGB(fb, ox + x0, i + y, i + 1, 1, c)); ox += lean; }
  const step = dir === 1 ? 1 : 0;
  let tx = dir === 1 ? s16(x + 1) : x0;
  for (let w = 3; w > 0; w -= 1) { s.push(dmFillRectRGB(fb, tx, y + 7 - w, w, 1, c)); tx += step; }
  return worst(s);
}

/** QuickMenu_drawSelRoundRect 0x6ee3c (x, y, w, h, pct s8): the round-line
 *  rect with line 0x151611 and body 0x9a9d8d (literals 0x6ee70/0x6ee74).
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} pct
 * @returns {string}
 */
export function rop2QuickMenuSelRoundRect(target, x, y, w, h, pct) {
  return rop2MenuFrameRoundLineRect(target, x, y, w, h, 0x151611, 0x9a9d8d, pct & 0xff);
}

/* ------------------------------------------------------------ mosaic */

/**
 * DM_ProdLcdMosaic 0x37920 (x, y, w, h, block) — the EventMgr_Render mosaic
 * (0x3fd30). rw = w % block, rh = h % block; the sample offsets are
 * sx = UM_Rand(0, rw ? rw-1 : block>>2) then sy = UM_Rand(0, rh ? rh-1 :
 * block>>2) (UM_Rand 0x75ef0, inclusive — `rand(lo, hi)` is the caller's
 * stream, the session's). cols = w/block + (rw != 0), rows likewise. When a
 * remainder exists the context clip is (x, y, x+w, y+h) for the pass
 * (0x37bc0), else the LCD. Row i, column j (565 arm 0x37bcc): the word at
 * (x+sx+j*block, y+sy+i*block) — read from the frame as it stands — fills the
 * opaque block (x+j*block, y+i*block, block, block) via DM_FillRect.
 * @param {any} target
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} block
 * @param {(lo: number, hi: number) => number} rand
 * @returns {'exact' | 'none'}
 */
export function dmProdLcdMosaic(target, x, y, w, h, block, rand) {
  return prodLcdMosaic565(asFb(target), x, y, w, h, block, rand, 'rop2 prim565');
}
