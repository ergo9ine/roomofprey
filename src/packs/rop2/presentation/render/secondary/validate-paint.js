// @ts-check
/** secondary validate-paint — split module (see facade for the full native-source header). */
import { placeRoP2TitlePart } from '../title.js';
import { drawSpriteCell, resolveDrawnCell } from '../sprite.js';
import { paintWidePartOp } from '../effects.js';
import { blitRop2Image, blitRop2SpritePart } from '../rop2-draw.js';
import { dmFillRectRGB, dmFillRectAlphaRGB, rop2MenuFramePopupXYWH, rop2MenuFrameSelRectColor } from '../prim565.js';
import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { rop2HfGetWidth } from '../text.js';
import { requirePlan, ROP2_SECONDARY_ART_SIZES } from './shared.js';

/**
 * @typedef {Record<string, any>} SecondaryPlan - a describeRoP2*Draw result.
 * @typedef {Record<string, any>} SecondaryAssets - banks/sprites/spriteImages/font for the painters.
 * @typedef {Record<string, any>} SecondaryDrawOp - one frozen draw-plan op.
 */


/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryImageOp(d, assets, missing) {
  const bank = assets.banks?.[d.bank];
  const img = Array.isArray(bank) ? bank[d.child] : null;
  if (!img) { missing.push(`bank ${d.bank}[${d.child}]`); return; }
  const expect = /** @type {any} */ (ROP2_SECONDARY_ART_SIZES)[d.bank]?.[d.child];
  if (!expect) missing.push(`no pinned manifest size for ${d.bank}[${d.child}]`);
  else if (img.width !== expect[0] || img.height !== expect[1]) missing.push(`${d.bank}[${d.child}] ${img.width}x${img.height} != ${expect[0]}x${expect[1]}`);
}


/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryPopupFrameOp(d, missing) {
  if (!(d.h >= 7) || !(d.w > 0)) missing.push(`popup-frame ${d.w}x${d.h} under the 7-band minimum`);
  if (!Number.isInteger(d.alphaPct) || d.alphaPct < 0 || d.alphaPct > 100) {
    missing.push(`popup-frame alpha ${d.alphaPct} is not an integer PERCENT 0..100 — DM_FillRectAlphaRGB 0x33d14 takes a percent (0x50 = 80, NOT 0x50/0xff)`);
  }
}


/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function validateSecondaryRectOp(d, missing) {
  if (d.alphaPct !== undefined && (!Number.isInteger(d.alphaPct) || d.alphaPct < 0 || d.alphaPct > 100)) missing.push(`rect alpha ${d.alphaPct} is not an integer PERCENT 0..100`);
}


/** Missing-art messages for one `sprite` op (validateRoP2SecondaryAssets). */
/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondarySpriteMissing(d, assets, missing) {
  const rec = assets.sprites?.[d.sprite];
  const images = assets.spriteImages?.[d.sprite];
  if (!rec || !Array.isArray(images) || images.length === 0) missing.push(`sprite ${d.sprite}`);
}


/** Missing-art messages for one `sel-rect` op (validateRoP2SecondaryAssets). */
/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondarySelRectMissing(d, missing) {
  if (d.alphaPct !== 100) missing.push(`sel-rect alpha ${d.alphaPct} != 100 (drawMenuSelRect 0x62e94 PERCENT 0x64)`);
}


/** Per-op asset checks for validateRoP2SecondaryAssets (messages verbatim). */
/**
 * @param {any} d
 * @param {any} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectSecondaryAssetMissing(d, assets, missing) {
  switch (d.kind) {
    case 'image': validateSecondaryImageOp(d, assets, missing); break;
    case 'text':
      if (typeof d.text !== 'string' || d.text.length === 0) missing.push(`empty text op at (${d.x},${d.y})`);
      break;
    case 'popup-frame': validateSecondaryPopupFrameOp(d, missing); break;
    case 'sprite': collectSecondarySpriteMissing(d, assets, missing); break;
    case 'sel-rect': collectSecondarySelRectMissing(d, missing); break;
    case 'scrollbar':
      if (!(d.len > 0)) missing.push('scrollbar length must be positive');
      break;
    case 'rect': validateSecondaryRectOp(d, missing); break;
    case 'menu-backdrop':
    case 'leaf-head':
    case 'leaf-strip':
    case 'cancel-band':
    case 'underlay':
      break; // host-composited placeholders — resolved by the menu painter, never drawn blind here
    default:
      missing.push(`unknown op ${d.kind}`);
  }
}


/** Fail closed: every art binding a plan references must exist with the
 *  EXACT manifest size, every text binding must be non-empty, popup frames
 *  must be at least band-tall, and alphas are PERCENT in 0..100 (spec step
 *  23a). A malformed binding THROWS — it never paints nothing silently.
 *  `assets` = { banks: { CMENU: [ {width,height} × 25, ... ], ... } }. */
/**
 * @param {any} ops
 * @param {SecondaryAssets} assets
 * @returns {boolean}
 */
export function validateRoP2SecondaryAssets(ops, assets = {}) {
  /** @type {string[]} */ const missing = [];
  requirePlan(ops && Array.isArray(ops.draws), 'plan with a draws list required');
  for (const d of ops.draws) collectSecondaryAssetMissing(d, assets, missing);
  if (missing.length) throw new Error(`rop2 secondary art unavailable: ${missing.join(', ')}`);
  return true;
}


/* ------------------------------------------------------------------ paint */

/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondarySpriteOp(ctx, d, assets, audit) {
  const rec = assets.sprites?.[d.sprite];
  const images = assets.spriteImages?.[d.sprite];
  const frame = drawSpriteCell(rec, [{ children: (images ?? []).map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }],
    { action: d.action, dir: d.dir, cell: resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell, x: d.x, y: d.y, flags: d.flags });
  let n = 0;
  for (const rawPart of frame.parts) {
    const part = placeRoP2TitlePart(rawPart);
    const surface = images[part.child];
    if (!surface) throw new Error(`rop2 secondary paint: ${d.sprite} child ${part.child} missing`);
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 secondary paint: ${d.sprite} child ${part.child} part box unresolved`);
    }
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'secondary' });
    n += 1;
  }
  audit.push({ kind: 'sprite', sprite: d.sprite, cell: d.cell, parts: n });
}


/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryImageOp(ctx, d, assets, audit) {
  const img = assets.banks[d.bank][d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor); // 0x11 = centre-X/top; 9 = top-left
  ctx.globalAlpha = 1;
  blitRop2Image(ctx, img, Math.round(x), Math.round(y), {
    alpha255: d.alpha ?? 255,
    flipH: Boolean(d.flipH),
    flipV: Boolean(d.flipV),
  });
  audit.push({ kind: 'image', bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}


/**
 * @param {any} ctx
 * @param {any} d
 * @param {any} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryTextOp(ctx, d, assets, audit) {
  const font = assets.font;
  // HF_DrawTextAnchorH2 @0x55188 mode 1: the centre measure can be the
  // native capped HF_GetWidth2 value (centreWidth), not the printed
  // line's full advance (S08-09).
  const centreWidth = Number.isFinite(d.centreWidth) ? d.centreWidth : rop2HfGetWidth(d.text);
  const drawX = d.mode === 'center' ? d.x - (centreWidth >> 1) : d.x; // HF_DrawTextAnchorH mode 1 @0x55f78
  if (font?.layout && font?.drawPage) {
    const laid = font.layout(d.text, { font: font.font, width: d.strWidth ?? 1000, maxLines: 1, lineHeight: 15, defaultColor: d.color });
    const page = laid?.pages?.[0];
    if (page) font.drawPage(ctx, font.font, page, drawX, d.y, { lineHeight: 15 });
  } else {
    ctx.globalAlpha = 1;
    ctx.fillStyle = d.color;
    ctx.textBaseline = 'top';
    ctx.fillText(d.text, drawX, d.y);
  }
  audit.push({ kind: 'text', x: drawX, y: d.y, text: d.text });
}


/** One `rect` draw op (paintRoP2SecondaryPlan): OptMenu level-bar segment. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryRectOp(ctx, d, audit) {
  // OptMenu_drawLevel's DM_SetFgColor + DM_FillRect is OPAQUE (a pct-100
  // DM_FillRectAlphaRGB would requantise the colour) — 565-exact.
  if (d.alphaPct === undefined) dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color);
  else dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color);
  audit.push({ kind: 'rect', x: d.x, y: d.y, w: d.w, h: d.h });
}


/** One `sel-rect` draw op (paintRoP2SecondaryPlan): drawSelRectColor. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondarySelRectOp(ctx, d, audit) {
  const c = d.selected ? d.colors.selected : d.colors.unselected;
  const [x] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor); // 0x11 centres the body on x
  // drawSelRectColor body 0x62da8 + edge bands 0x62dcc..0x62e38, 565-exact
  rop2MenuFrameSelRectColor(ctx, x, d.y, d.w, d.h, 0, c.body, c.edges, d.alphaPct);
  audit.push({ kind: 'sel-rect', x, y: d.y, w: d.w, h: d.h, selected: !!d.selected });
}


/** One `popup-frame` draw op (paintRoP2SecondaryPlan): style-1 frame. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintSecondaryPopupFrameOp(ctx, d, audit) {
  // MenuFrame_drawPopupFrame_XYWH style 1 (0x62618 seven bands) at the
  // PERCENT alpha, 565-exact.
  rop2MenuFramePopupXYWH(ctx, d.x, d.y, d.w, d.h, 1, d.alphaPct);
  audit.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
}


/** Execute a secondary plan on a 2D context (240x400 logical). 'image' ops
 *  blit the pinned CMENU child; 'rect' ops are the level-bar segments
 *  (opaque DM_FillRect); sel-rects reuse the proven title.js palette via
 *  THE PERCENT rule (alphaPct/100, NOT /0xff — spec step 23a, title.js's own
 *  painter still divides by 0xff so this module does not delegate alpha to
 *  it). Host placeholders are skipped — the host paints them underneath
 *  before calling this. Returns {kind, audit}. */
/**
 * @param {any} ctx
 * @param {any} ops
 * @param {SecondaryAssets} assets
 * @returns {any}
 */
export function paintRoP2SecondaryPlan(ctx, ops, assets = {}) {
  validateRoP2SecondaryAssets(ops, assets);
  ctx.save();
  const audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'sprite':
        paintSecondarySpriteOp(ctx, d, assets, audit);
        break;
      case 'rect':
        paintSecondaryRectOp(ctx, d, audit);
        break;
      case 'image':
        paintSecondaryImageOp(ctx, d, assets, audit);
        break;
      case 'text':
        paintSecondaryTextOp(ctx, d, assets, audit);
        break;
      case 'sel-rect':
        paintSecondarySelRectOp(ctx, d, audit);
        break;
      case 'popup-frame':
        paintSecondaryPopupFrameOp(ctx, d, audit);
        break;
      case 'menu-backdrop':
      case 'leaf-head':
      case 'leaf-strip':
      case 'cancel-band':
      case 'underlay':
      case 'scrollbar':
        audit.push({ kind: d.kind }); // host-owned composite (validator already whitelisted)
        break;
      default:
        throw new Error(`rop2 secondary paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return { kind: ops.kind, audit };
}
