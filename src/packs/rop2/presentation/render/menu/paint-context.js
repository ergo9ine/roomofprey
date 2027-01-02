// @ts-check
/* RoP2 menu — split module: paint-context.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { drawSpriteCell, resolveDrawnCell } from '../sprite.js';
import { effectBlendTableValue, paintWidePartOp } from '../effects.js';
import {
  assertAlphaPct,
  assertAlpha255,
  alphaFraction,
} from '../../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB,
  dmFillRectAlphaRGB,
  dmFillRectBlendingRGB,
  dmFillRoundRectRGB,
  rop2Fb565,
  rop2MenuFrameEdgeDrawBox,
  rop2MenuFrameSelRectColor,
  rop2MenuFrameScrollBar,
} from '../prim565.js';
import { blitRop2Image, blitRop2SpritePart } from '../rop2-draw.js';

import { ROP2_LEAF_GEOMETRY } from './geometry.js';
/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function blit(ctx, image, x, y) {
  return blitRop2Image(ctx, image, x, y);
}

/** Plain sprite parts keep the byte-alpha guard the Canvas lane applied
 *  (`assertAlpha255`); the shared lane then applies the exact `alpha255`
 *  byte. Wide (`drawEffect`) and mirror parts had no such guard here. */
/**
 * @param {any} part
 * @param {string} site
 * @returns {void}
 */
function assertPlainSpritePartAlpha255(part, site) {
  if (part.op === 'drawEffect' || part.op === 'drawImageMirror') return;
  if (part.alpha255 !== undefined && part.alpha255 !== 255) assertAlpha255(part.alpha255, site);
}

/* One/multi-line HF draw through the RoP2 drawer at the native y.
 *  Native HF_DrawItemTextAnchorH2 @0x544b8 line advance (0x54a64-0x54a78) is
 *  HEIGHT_HAN (11) + 5 = 16px pitch. */
/**
 * @param {MenuAssets} assets
 * @param {any} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @returns {number}
 */
function drawHfText(assets, ctx, text, x, y, { color = '#ffffff', width = 240, maxLines = 1, lineHeight = 16 } = {}) {
  const font = assets?.font?.font;
  const layout = assets?.font?.layout;
  const drawPage = assets?.font?.drawPage;
  if (!font || !layout || !drawPage || !text) return 0;
  const laid = layout(String(text), { font, width, maxLines: Math.max(1, maxLines), lineHeight, defaultColor: color });
  let drawn = 0;
  let lineTop = y;
  for (const page of laid?.pages ?? []) {
    if (!page.lines?.length) continue;
    drawn += drawPage(ctx, font, page, x, lineTop, { lineHeight }) ?? 0;
    lineTop += page.lines.length * lineHeight;
  }
  return drawn;
}

/** Paint one 1px-edge box with inset fill (MenuFrame_drawEdgeDrawBox 0x62c28:
 *  align via returnAlignXY, left/top/bottom/right edges that stop short of
 *  the four corner pixels, then the inset fill — prim565.js, 565-exact). */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {void}
 */
function paintEdgeBox(ctx, d) {
  assertAlphaPct(d.alphaPct, d.kind);
  rop2MenuFrameEdgeDrawBox(ctx, d.x, d.y, d.w, d.h, d.anchor, d.alphaPct, d.edge, d.fill);
}

/** MenuFrame_drawSelRectColor 0x62d48 (drawn via drawMenuSelRect 0x62e60). */
/* MenuFrame_drawMenuSelRect @0x62e60 -> drawSelRectColor @0x62d48: body +
 *  4 edge bands (shared by the char pills, opt/sys/quit rows, and — via this
 *  export — the collection painter's 'sel-rect'). `d` = {x, y, w, h,
 *  anchor, selected, alphaPct?}. */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {any}
 */
export function paintRoP2MenuSelRect(ctx, d) {
  const pal = ROP2_LEAF_GEOMETRY.char.pill;
  const fill = d.selected ? pal.selFill : pal.normalFill;
  const edge = d.selected ? pal.selEdge : pal.normalEdge;
  const [x, y] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor ?? 0x11);
  const pct = d.alphaPct ?? pal.alphaPct;
  assertAlphaPct(pct, 'drawSelRectColor@0x62e94');
  rop2MenuFrameSelRectColor(ctx, x, y, d.w, d.h, 0, fill, edge, pct); // 565-exact DM_FillRectAlphaRGB bands
  return { x, y, w: d.w, h: d.h };
}

/** Draw a sprite cell anchored at (x, y) — the SP_drawSprite draws behind the
 *  portrait (0x2ef94) and floor-map (0x498d8) call sites, which pass a plain
 *  point with the SP flags word `mov ip,#0x12 / str ip,[sp,#0xc]`
 *  (0x2ef8c/0x498d0) and NO bounding-box math anywhere. Native centring is
 *  PER PART: SP_drawSprite hardcodes the GM/DM anchor 0x12 into every part
 *  path (0x72184/0x72194, 0x7228c/0x72290) so GM_CalcAnchor shifts each part
 *  by its OWN half size — so `drawSpriteCell` already emits the draw box as
 *  part.left/part.top and the painter blits those. The old port rule
 *  (centre the UNION BOX of the drawable parts once) has no native backing:
 *  the only whole-sprite half-shifts in the binary are the per-cell extent
 *  arrays behind the flag bits 0x01/0x04/0x08/0x20 (block+804/+1204), which
 *  `drawSpriteCell` models via `extents`. */
/**
 * @param {any} ctx
 * @param {MenuAssets} assets
 * @param {any} d
 * @param {any} audit
 * @returns {boolean}
 */
function paintAnchoredSprite(ctx, assets, d, audit) {
  const rec = assets.sprites?.[d.sprite];
  const surfaces = assets.spriteImages?.[d.sprite];
  if (!rec || !surfaces) return false;
  // S18-17: an explicit cell (NetMenu SPR_CONN) overrides the sub-title
  // frame tick; flags default to the SP_drawSprite 0x12 anchor otherwise.
  const cell = Number.isInteger(d.cell) ? d.cell : (assets.tick | 0);
  const drawn = resolveDrawnCell(rec, d.action, d.dir ?? 0, cell);
  const containers = [{ children: surfaces.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  const frame = drawSpriteCell(rec, containers, {
    action: d.action, dir: d.dir ?? 0, cell: drawn.drawnCell, x: d.x, y: d.y,
    ...(Number.isInteger(d.flags) ? { flags: d.flags } : {}),
  });
  const parts = (frame?.parts ?? []).filter((p) => surfaces[p.child]
    && Number.isInteger(p.left) && Number.isInteger(p.top));
  if (!parts.length) return false;
  let n = 0;
  for (const part of parts) {
    const surface = surfaces[part.child];
    assertPlainSpritePartAlpha255(part, 'sprite part alpha');
    // SPR_GM_T/SPR_M_SUB/SPR_MAIN carry 60/60/68 wide parts; mirror 4=V / 8=H.
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'menu' });
    n += 1;
  }
  audit.sprites.push({ sprite: d.sprite, action: d.action, parts: n, x: d.x, y: d.y });
  return true;
}

/** MenuFrame_drawScrollBar 0x62270 (NOT the RoP1 3px/white geometry). */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} audit
 * @returns {void}
 */
function paintScrollbar(ctx, d, audit) {
  const sc = ROP2_LEAF_GEOMETRY.scrollbar;
  const step = d.total === 0 ? 0 : Math.trunc(d.len / d.total); // __aeabi_idiv @0x62294, no clamp
  const thumbY = d.cur === d.total ? d.y + d.len - step : d.y + (d.cur - 1) * step;
  if (sc.arrow !== '#9c9a9c' || sc.track !== '#3c3c3c' || sc.thumb !== '#999999') throw new Error('rop2 menu: scrollbar palette drifted from @0x623d4/0x62350/0x623dc');
  rop2MenuFrameScrollBar(ctx, d.x, d.y, d.total, d.cur, d.len); // opaque DM_FillRect/FillRectRGB, 565-exact
  audit.bars.push({ x: d.x, y: d.y, len: d.len, total: d.total, cur: d.cur, step, thumbY });
}

/**
 * Replay a frozen plan. `assets` = { banks: {GMEM,CMENU,I,...}: surfaces by
 * child index, sprites: {GM_T,M_SUB,'CH_xx','MAP_k'}: parseSpriteRecord output,
 * spriteImages: same keys -> surfaces by child index, font: {font, layout,
 * drawPage}, tick } . Returns an audit of everything drawn; `audit.leaf`
 * carries the leaf state the browser harness asserts on
 * (dataset.rop2MenuPaint).
 */
/** Exact DM_FillRectBlendingRGB 565-table fill.  The native mode-3 table is
 * T(src,dst)=(src*dst)//31 for each top-five-bit channel; green is written as
 * T<<1 into RGB565, matching the shared wide-part rasterizer. */
/**
 * @param {any} ctx
 * @param {any} d
 * @returns {boolean}
 */
export function paintRoP2BackdropBlend565(ctx, d) {
  const fb = rop2Fb565(ctx);
  if (fb.exact && /^#[0-9a-f]{6}$/i.test(String(d.rgb)) && Number.isInteger(d.blendMode) && d.blendMode >= 0 && d.blendMode <= 17) {
    dmFillRectBlendingRGB(fb, d.x, d.y, d.w, d.h, d.blendMode, d.rgb); // prim565: the native clip + table leaf
    return true;
  }
  if (!ctx?.canvas || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') return false;
  let x0 = d.x | 0;
  let y0 = d.y | 0;
  let x1 = (d.x + d.w) | 0;
  let y1 = (d.y + d.h) | 0;
  if (typeof ctx.getTransform === 'function') {
    const t = ctx.getTransform();
    if (t && (t.a !== 1 || t.d !== 1 || t.e !== 0 || t.f !== 0)) {
      x0 = Math.floor(t.a * d.x + t.e);
      y0 = Math.floor(t.d * d.y + t.f);
      x1 = Math.ceil(t.a * (d.x + d.w) + t.e);
      y1 = Math.ceil(t.d * (d.y + d.h) + t.f);
    }
  }
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(ctx.canvas.width | 0, x1);
  y1 = Math.min(ctx.canvas.height | 0, y1);
  if (x1 <= x0 || y1 <= y0) return true;
  const m = /^#([0-9a-f]{6})$/i.exec(String(d.rgb));
  if (!m) return false;
  const rgb = Number.parseInt(m[1], 16);
  const sR = ((rgb >> 16) & 0xff) >> 3;
  const sG = (((rgb >> 8) & 0xff) >> 2) >> 1;
  const sB = (rgb & 0xff) >> 3;
  try {
    const image = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
    const p = image.data;
    /** @type {(v: number) => number} */ const expand5 = (v) => (v << 3) | (v >> 2);
    /** @type {(v: number) => number} */ const expand6 = (v) => (v << 2) | (v >> 4);
    for (let i = 0; i < p.length; i += 4) {
      const tR = effectBlendTableValue(d.blendMode, sR, p[i] >> 3);
      const tG = effectBlendTableValue(d.blendMode, sG, (p[i + 1] >> 2) >> 1);
      const tB = effectBlendTableValue(d.blendMode, sB, p[i + 2] >> 3);
      if (tR === null || tG === null || tB === null) return false;
      const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
      p[i] = expand5((word >> 11) & 0x1f);
      p[i + 1] = expand6((word >> 5) & 0x3f);
      p[i + 2] = expand5(word & 0x1f);
      p[i + 3] = 255;
    }
    ctx.putImageData(image, x0, y0);
    return true;
  } catch {
    return false;
  }
}

/** @type {(c: any) => boolean} */
export const canReadPixels = (c) => typeof c?.getImageData === 'function' && typeof c?.putImageData === 'function';

/**
 * @param {any} ctx
 * @param {MenuPlan} ops
 * @param {MenuAssets} assets
 * @returns {any}
 */
function createRoP2MenuPaintContext(ctx, ops, assets) {
  /** @type {any} */ const audit = { tab: ops.tab, tabKey: ops.tabKey, covers: [], tabs: [], cells: [], icons: [], text: [], sprites: [], pills: [], bars: [], art: [], rects: [], lines: [], cancel: null, title: null, subTitle: null, backdrop: null, scanlines: null, scanlines2: null, sweep: null, wave: null, leaf: null,
    // The global HF pen this painted frame leaves for the next owner (see
    // paintText). null = the frame draws no text and the pen stands.
    pen: null };
  /**
   * @param {string} bankName
   * @param {any} child
   * @returns {any}
   */
  const bankImage = (bankName, child) => assets.banks?.[bankName]?.[child] ?? null;
  /**
   * @param {any} d
   * @param {string} site
   * @returns {number}
   */
  const alphaFrac = (d, site) => (d.alphaPct !== undefined || d.alpha255 !== undefined) ? alphaFraction(d, site) : 1;
  // HF_SetColor @0x52c50 stores ONE global pen word and every HF_DrawText*
  // call paints with it. A Render that repaints the pen later does so right
  // before its own text (QuitGame_Render @0x483fc: HF_SetColor(sl) @0x48564
  // for the final 아니오 label @0x485a0 — sl is 0xffffff with 아니오 selected
  // via @0x4851c mvneq sl,#0xff000000, and the 0x5c6050 literal @0x485d4 with
  // 예 selected). So the LAST text colour the frame paints is the pen it
  // leaves (name-plate/notice are fixed white; the other cases pass
  // d.color ?? '#ffffff', exactly what this wrapper records).
  /**
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {any} [opts]
   * @returns {any}
   */
  const paintText = (text, x, y, opts = {}) => {
    const color = opts.color ?? '#ffffff';
    audit.pen = color;
    return drawHfText(assets, ctx, text, x, y, { ...opts, color });
  };
  // Every fill is a native DM primitive painted 565-exact (prim565.js): an
  // `alphaPct` op is DM_FillRectAlphaRGB @0x33d14, one without is the opaque
  // DM_FillRectRGB @0x36abc / DM_FillRect (pct 100 is NOT opaque natively).
  /**
   * @param {any} d
   * @returns {void}
   */
  const plainFill = (d) => {
    alphaFrac(d, d.kind);
    if (d.alphaPct !== undefined) dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb ?? d.color);
    else dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb ?? d.color);
  };
  // DM_FillRoundRectRGB @0x36fb8 (x, y, w, h, r, pct, rgb) — the integer arc
  // test + three bands, never a canvas roundRect.
  /**
   * @param {any} d
   * @returns {void}
   */
  const roundFill = (d) => {
    alphaFraction(d, d.kind);
    dmFillRoundRectRGB(ctx, d.x, d.y, d.size ?? d.w, d.size ?? d.h, d.radius ?? 4, d.alphaPct, d.rgb);
  };
  /**
   * @param {any} d
   * @param {any} record
   * @returns {boolean}
   */
  const anchoredBlit = (d, record) => {
    const img = bankImage(d.bank, d.child);
    if (!img) return false;
    const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? 9);
    ctx.globalAlpha = alphaFrac(d, d.kind);
    const ok = blit(ctx, img, x, y);
    ctx.globalAlpha = 1;
    if (ok && record) (record === 'icons' ? audit.icons : audit.art).push({ kind: d.kind, bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
    return ok;
  };
  return { ctx, ops, assets, audit, bankImage, alphaFrac, paintText, plainFill, roundFill, anchoredBlit };
}

export { blit, assertPlainSpritePartAlpha255, paintScrollbar, paintAnchoredSprite, paintEdgeBox, createRoP2MenuPaintContext };
