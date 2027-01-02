// @ts-check
/* RoP2 menu — split module: paint-ops-a.js. See ../menu.js facade for the full native-source notes. */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { drawSpriteCell, resolveDrawnCell, computeCellExtents } from '../sprite.js';
import { paintWidePartOp } from '../effects.js';
import { rop2Change255Alpha } from '../../../domain/effect-math.js';
import {
  assertAlphaPct,
  assertAlpha255,
  alphaFraction,
} from '../../../../../platform/primitives/alpha-domains.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, dmFillRoundRectRGB } from '../prim565.js';
import { blitRop2SpritePart } from '../rop2-draw.js';
import { canReadPixels, blit, assertPlainSpritePartAlpha255, paintRoP2BackdropBlend565 } from './paint-context.js';
/**
 * @param {any} d
 * @returns {number}
 */
function menuAlpha255(d) {
  if (d.alpha255 !== undefined) return d.alpha255 & 0xff;
  if (d.alphaPct !== undefined) return rop2Change255Alpha(d.alphaPct);
  return 255;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropBlend(p, d) {
  // DM_FillRectBlendingRGB @0x33a68 (GameMenu_drawBack 0x4807c): FULL
  // coverage, blend-mode index 3 — there is NO native alpha argument.
  // DM_SetBlendingTable565 @0x35094 is decoded in effects.js; mode 3 is
  // multiplicative, not the former CSS 50/50 alpha approximation.
  const exact = paintRoP2BackdropBlend565(p.ctx, d);
  if (!exact) {
    // Test/fallback contexts without a readable framebuffer retain a
    // deterministic paint, but the audit makes the boundary explicit.
    p.ctx.globalAlpha = assertAlphaPct(d.blendPct, 'backdrop-blend.blendPct');
    p.ctx.fillStyle = d.rgb;
    p.ctx.fillRect(d.x, d.y, d.w, d.h);
    p.ctx.globalAlpha = 1;
  }
  p.audit.backdrop = { blendMode: d.blendMode, rgb: d.rgb, w: d.w, h: d.h, blendPct: d.blendPct, exact };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropScanlines(p, d) {
  // 0x480b8..0x480dc: DM_FillRectAlphaRGB(0, 3k, 240, 1, PERCENT 10,
  // white) for k = 0..floor(H/3)-1 = 133 lines (0..396 step 3).
  assertAlphaPct(d.alphaPct, 'backdrop-scanlines');
  for (let i = 0; i < d.count; i += 1) dmFillRectAlphaRGB(p.ctx, d.x, d.y + d.step * i, d.w, d.h, d.alphaPct, d.rgb);
  p.audit.scanlines = { count: d.count, step: d.step, rgb: d.rgb, alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuBackdropScanlines2(p, d) {
  // 0x48104..0x48180: the 2px-pitch white PERCENT-10 pass, first row 0
  // or 1 by the frame word (flicker); floor(H/2) = 200 lines.
  assertAlphaPct(d.alphaPct, 'backdrop-scanlines2');
  for (let i = 0; i < d.count; i += 1) dmFillRectAlphaRGB(p.ctx, d.x, d.y + d.offset + d.step * i, d.w, d.h, d.alphaPct, d.rgb);
  p.audit.scanlines2 = { count: d.count, step: d.step, offset: d.offset, rgb: d.rgb, alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSweep(p, d) {
  // 0x48184..0x4820c: three black PERCENT-20 bands riding _iSlowLineY
  // (2 / 16 / 9 px tall at y, y+55, y+101).
  assertAlphaPct(d.alphaPct, 'backdrop-sweep');
  for (const b of d.bands) dmFillRectAlphaRGB(p.ctx, d.x, d.y + b.dy, d.w, b.h, d.alphaPct, d.rgb);
  p.audit.sweep = { y: d.y, bands: d.bands.map((/** @type {any} */ b) => [d.y + b.dy, b.h]), alphaPct: d.alphaPct };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuWave(p, d) {
  // 0x48210..0x48374: three 1px 0x324130 PERCENT-100 lines at
  // CY + _iWaveLineYn[_iLineFrm % 10].
  assertAlphaPct(d.alphaPct, 'backdrop-wave');
  for (const y of d.ys) dmFillRectAlphaRGB(p.ctx, d.x, ((y & 0xffff) << 16) >> 16, d.w, d.h, d.alphaPct, d.rgb); // s16 @0x482ac
  p.audit.wave = { lineFrm: d.lineFrm, ys: [...d.ys], rgb: d.rgb };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCover(p, d) {
  if (!p.anchoredBlit(d, false)) return;
  const img = p.assets.banks.CMENU[d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  p.audit.covers.push({ child: d.child, x: Math.round(x), y: Math.round(y) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuStripEdge(p, d) {
  alphaFraction(d, 'strip-edge');
  dmFillRectAlphaRGB(p.ctx, 0, d.y, 240, 1, d.alphaPct, d.color);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTabIcon(p, d) {
  const img = p.assets.banks.GMEM[d.child];
  if (!img) return;
  if (d.alpha255 !== undefined && canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(d.x), top: Math.round(d.y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255: d.alpha255 & 0xff, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
    p.audit.tabs.push({ kind: d.kind, child: d.child, x: d.x, y: d.y, alpha255: d.alpha255 });
    return;
  }
  const prevAlpha = p.ctx.globalAlpha;
  if (d.alpha255 !== undefined) p.ctx.globalAlpha = prevAlpha * assertAlpha255(d.alpha255, 'select-popup dimmed menu icon'); // DM_DrawEffect byte alpha
  if (blit(p.ctx, img, d.x, d.y)) p.audit.tabs.push({ kind: d.kind, child: d.child, x: d.x, y: d.y, ...(d.alpha255 !== undefined ? { alpha255: d.alpha255 } : {}) });
  p.ctx.globalAlpha = prevAlpha;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTabMark(p, d) {
  blit(p.ctx, p.assets.banks.CMENU?.[d.child], d.x, d.y);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuArrow(p, d) {
  blit(p.ctx, p.assets.banks.GMEM?.[d.child], d.x, d.y);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuUpPill(p, d) {
  alphaFraction(d, 'up-pill');
  dmFillRoundRectRGB(p.ctx, d.x, d.y, d.w, d.h, d.radius, d.alphaPct, d.rgb); // drawUpSel 0x47e50
}

/**
 * @param {any} ctx
 * @param {any} part
 * @param {any} surface
 * @returns {number}
 */
function paintMenuTitleSpritePart(ctx, part, surface) {
  if (!surface) return 0;
  if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) return 0; // box unresolved
  assertPlainSpritePartAlpha255(part, 'GM_T effect part alpha');
  // Wide parts of GM_T/M_SUB: native DM_DrawEffect, not a blit; mirror 4=V / 8=H.
  blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'menu' });
  return 1;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuTitleMotion(p, d) {
  const rec = p.assets.sprites?.[d.sprite];
  const images = d.sprite === 'GM_T' ? p.assets.spriteImages?.GM_T : p.assets.spriteImages?.M_SUB;
  if (!rec || !images) return;
  const reqCell = Number.isInteger(d.cell) ? d.cell : (p.assets.tick | 0);
  const drawn = resolveDrawnCell(rec, d.action, 0, reqCell);
  const containers = [{ children: images.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
  const extents = computeCellExtents(rec, containers, d.action, 0, drawn.drawnCell);
  // GameMenu_drawTitleIcon 0x47b04 & GameMenu_drawSubMenuTitle 0x46ea0 pass flags 0x11
  const frame = drawSpriteCell(rec, containers, {
    action: d.action,
    dir: 0,
    cell: drawn.drawnCell,
    x: d.anchor.x,
    y: d.anchor.y,
    flags: 0x11,
    extents,
  });
  let n = 0;
  for (const part of frame?.parts ?? []) {
    n += paintMenuTitleSpritePart(p.ctx, part, images[part.child]);
  }
  if (d.kind === 'title-motion') p.audit.title = { sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n };
  else p.audit.subTitle = { sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n };
  p.audit.sprites.push({ sprite: d.sprite, action: d.action, cell: drawn.drawnCell, parts: n });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuStrip(p, d) {
  p.plainFill(d);
  if (d.kind === 'rect') p.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, rgb: d.rgb });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuRoundCell(p, d) {
  p.roundFill(d);
  if (d.kind === 'cell') p.audit.cells.push({ x: d.x, y: d.y, selected: false });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCiSep(p, d) {
  dmFillRectRGB(p.ctx, d.x, d.y, d.w, d.h, d.rgb); // CharInfoMenu_drawBg 0x2efec DM_FillRectRGB
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCellSelArt(p, d) {
  if (p.anchoredBlit(d, 'art')) p.audit.cells.push({ x: d.x, y: d.y, selected: true });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSlotIcon(p, d) {
  const img = p.bankImage(d.bank, d.child);
  if (!img) return;
  const [x, y] = applyAnchor(d.cx, d.cy, img.width, img.height, d.anchor);
  const alpha255 = menuAlpha255(d);
  if (canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(x), top: Math.round(y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
    p.audit.icons.push({ bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y), cx: d.cx, cy: d.cy });
    return;
  }
  p.ctx.globalAlpha = alphaFraction(d, 'slot-icon');
  if (blit(p.ctx, img, x, y)) p.audit.icons.push({ bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y), cx: d.cx, cy: d.cy });
  p.ctx.globalAlpha = 1;
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuMergeGlow(p, d) {
  // ItemMenu_drawBg @0x58588-0x585fc: GM_DrawEffect (image CMENU[2],
  // cell origin, anchor 9, scale 100%, angle 0, blend/mode 0, flip
  // 0x10, raw alpha 0xc8) -> GM_DrawEffectClip @0x4bcc0 -> the guest
  // RGB565 blend (channel truncation and 5-bit lerp), NOT a canvas
  // source-over at 200/255.
  const img = p.bankImage(d.bank, d.child);
  if (!img) return;
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor ?? 9);
  const alpha255 = menuAlpha255(d);
  if (canReadPixels(p.ctx) && (img.px || typeof document !== 'undefined')) {
    paintWidePartOp(p.ctx, {
      left: Math.round(x), top: Math.round(y), boxW: img.width, boxH: img.height,
      scale: 0, alpha255, angle: 0, mode: 0x10, effectParams: {}, child: d.child,
    }, img, undefined, 'menu');
  } else {
    p.ctx.globalAlpha = p.alphaFrac(d, d.kind);
    blit(p.ctx, img, x, y);
    p.ctx.globalAlpha = 1;
  }
  p.audit.art.push({ kind: d.kind, bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuKwImg(p, d) {
  const img = p.assets.kwImages?.[d.img] ?? null;
  dmFillRectAlphaRGB(p.ctx, 0, 0, 240, 400, 0x50, 0); // @0x599d8 (0,0,W,H) PERCENT 80 black
  if (!img) return;
  const x = d.cx - (img.width >> 1);
  const y = d.cy - (img.height >> 1);
  blit(p.ctx, img, x, y);
  for (const [rx, ry, rw, rh] of [[x - 3, y - 3, 0x77, 3], [x - 3, y - 3, 3, 0x77], [x - 3 + 0x74, y - 3, 3, 0x77], [x - 3, y - 3 + 0x74, 0x77, 3]]) dmFillRectRGB(p.ctx, rx, ry, rw, rh, d.frameRgb); // @0x59a98..0x59aec
  p.audit.art.push({ kind: 'kw-img', img: d.img, x, y });
}

export {
  paintMenuRoundCell,
  paintMenuWave,
  paintMenuMergeGlow,
  paintMenuBackdropScanlines2,
  paintMenuStrip,
  paintMenuSweep,
  paintMenuCover,
  paintMenuTabIcon,
  paintMenuSlotIcon,
  paintMenuCellSelArt,
  paintMenuTitleMotion,
  paintMenuBackdropBlend,
  paintMenuBackdropScanlines,
  paintMenuStripEdge,
  paintMenuUpPill,
  paintMenuKwImg,
  paintMenuTabMark,
  paintMenuArrow,
  paintMenuCiSep,
};
