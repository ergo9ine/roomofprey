// @ts-check
/* RoP2 title — split module: validate-paint.js. See ../title.js facade for the full native-source notes. */

/**
 * @typedef {{ W: number, H: number, CX: number, CY: number }} TitleLcd - live _lcdG quad.
 * @typedef {Record<string, any>} TitleDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} TitlePlan - a describeRoP2*Draw result.
 * @typedef {Record<string, any>} TitleAssets - banks/sprites/spriteImages/font for the painters.
 * @typedef {Record<string, any>} TitleGeom - a frozen geometry table (ROP2_* consts / rop2*Geom results).
 * @typedef {{ lcdW?: number, lcdH?: number }} TitleLcdWords
 * @typedef {{ lcdW?: number, lcdH?: number, policy?: any }} TitleLcdPolicyWords
 */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { drawSpriteCell, getMaxFrame, resolveDrawnCell } from '../sprite.js';
import { paintWidePartOp } from '../effects.js';
import { rop2HfGetWidth } from '../text.js';
import { assertAlphaPct, alphaFraction } from '../../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB,
  dmFillRectAlphaRGB,
  rop2MenuFramePopupXYWH,
  rop2MenuFrameRoundLineRect,
  rop2MenuFrameSelRectColor,
  rop2MenuFrameItemDscBox,
  rop2MenuFrameScrollBar,
} from '../prim565.js';
import { blitRop2Image, blitRop2SpritePart } from '../rop2-draw.js';

import { ROP2_SUBTITLE } from './confirm-hit.js';
import { ROP2_POPUP_LINE_PITCH, ROP2_SEL_RECT_COLORS } from './geometry.js';
/** Missing-art messages for one `sprite` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleSpriteMissing(d, assets, missing) {
  const rec = assets.sprites?.[d.sprite];
  if (!rec) { missing.push(`sprite ${d.sprite}`); return; }
  if (getMaxFrame(rec, d.action, d.dir) < 0) missing.push(`${d.sprite}: action ${d.action} out of range`);
  const images = assets.spriteImages?.[d.sprite];
  if (!Array.isArray(images) || images.length === 0) { missing.push(`${d.sprite} container`); return; }
  let expected = null;
  if (d.sprite === 'MAIN') expected = 40;
  else if (d.sprite === 'TITLE') expected = 4;
  else if (d.sprite === 'M_SUB') expected = ROP2_SUBTITLE.actions;
  if (expected !== null && rec.actions.length !== expected) missing.push(`${d.sprite} action count ${rec.actions.length} != ${expected}`);
}

/** Missing-art messages for one `image` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleImageMissing(d, assets, missing) {
  const bank = assets.banks?.[d.bank];
  const img = Array.isArray(bank) ? bank[d.child] : null;
  if (!img) missing.push(`bank ${d.bank}[${d.child}]`);
  else if (!(img.width > 0 && img.height > 0)) missing.push(`bank ${d.bank}[${d.child}] zero-size`);
}

/** Missing-art messages for one `text` op (validateRoP2TitleAssets). */
/**
 * @param {any} d
 * @param {string[]} missing
 * @returns {void}
 */
function collectTitleTextMissing(d, missing) {
  if (typeof d.text !== 'string' || d.text.length === 0) missing.push(`text op with empty label at (${d.x},${d.y})`);
}

/** Fail closed: every sprite/image binding the plan references must exist
 *  and every action must be in range — a malformed art binding THROWS, it
 *  never paints nothing silently.
 *  `assets` = {banks:{PRESS:[c0], GRADE:[c0]}, sprites:{TITLE,MAIN,M_SUB}:
 *  parsed records, spriteImages:{TITLE:[child...], MAIN:[...], M_SUB:[...]}}. */
/**
 * @param {any} ops
 * @param {TitleAssets} assets
 * @returns {boolean}
 */
export function validateRoP2TitleAssets(ops, assets = {}) {
  /** @type {string[]} */ const missing = [];
  for (const d of ops.draws) {
    if (d.kind === 'sprite') collectTitleSpriteMissing(d, assets, missing);
    else if (d.kind === 'image') collectTitleImageMissing(d, assets, missing);
    else if (d.kind === 'text') collectTitleTextMissing(d, missing);
  }
  if (missing.length) throw new Error(`rop2 title art unavailable: ${missing.join(', ')}`);
  return true;
}

/* ------------------------------------------------------------------ paint */

/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @returns {void}
 */
function blit(ctx, image, x, y, alpha = 1) {
  // alpha === 1 delegates without an alpha255 override so a pre-set
  // ctx.globalAlpha (< 1) survives the fallback draw untouched; any other
  // alpha goes through blitRop2Image, which multiplies prevAlpha itself.
  if (alpha === 1) {
    blitRop2Image(ctx, image, x, y);
    return;
  }
  blitRop2Image(ctx, image, x, y, { alpha255: Math.round(Math.max(0, Math.min(1, alpha)) * 255) });
}

/**
 * Title-family SP_drawSprite placement pass-through.
 * Redundant now that the engine rule in drawSpriteCell uniformly centres every
 * wide part on its footprint (SP_drawSprite 0x71fc4 -> DM_DrawEffect 0x3662c
 * -> GM_DrawEffectClip 0x4bcc0 -> leaves 0x51b04/0x50010 anchor 0x12 ->
 * GM_CalcAnchor 0x4ad64: x -= w>>1, y -= h>>1). Kept for interface compatibility.
 */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleTextOp(ctx, d, assets, audit) {
  const w = rop2HfGetWidth(d.text);
  const drawX = d.mode === 'center' ? d.x - (w >> 1) : d.x;
  const font = assets.font;
  const alpha = (d.alpha ?? 0xff) / 0xff;
  const prevAlpha = ctx.globalAlpha;
  if (alpha !== 1) ctx.globalAlpha = prevAlpha * alpha;
  try {
    if (font?.layout && font?.drawPage) {
      const laid = font.layout(d.text, { font: font.font, width: 1000, maxLines: 1, lineHeight: ROP2_POPUP_LINE_PITCH, defaultColor: d.color });
      const page = laid?.pages?.[0];
      if (page) font.drawPage(ctx, font.font, page, drawX, d.y, { lineHeight: ROP2_POPUP_LINE_PITCH });
    } else {
      ctx.fillStyle = d.color;
      ctx.textBaseline = 'top';
      ctx.fillText(d.text, drawX, d.y);
    }
  } finally {
    ctx.globalAlpha = prevAlpha;
  }
  audit.push({ kind: 'text', x: drawX, y: d.y, text: d.text });
}

/**
 * @param {any} part
 * @returns {any}
 */
export function placeRoP2TitlePart(part) {
  return part;
}

/** One `sprite` draw op: resolve the cell, paint every part (wide parts via
 *  `paintWidePartOp`, mirror/plain via the rop2-draw blit), and append the
 *  audit entry. Extracted from paintRoP2TitlePlan to keep it within the
 *  qa-standards ceilings; validation order and audit shape are unchanged. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleSpriteOp(ctx, d, assets, audit) {
  const rec = assets.sprites[d.sprite];
  const images = assets.spriteImages[d.sprite];
  const frame = drawSpriteCell(rec, [{ children: images.map((/** @type {any} */ c) => ({ width: c.width, height: c.height })) }],
    { action: d.action, dir: d.dir, cell: resolveDrawnCell(rec, d.action, d.dir, d.cell).drawnCell, x: d.x, y: d.y, flags: d.flags });
  let n = 0;
  const boxes = [];
  for (const rawPart of frame.parts) {
    const part = placeRoP2TitlePart(rawPart);
    const surface = images[part.child];
    if (!surface) throw new Error(`rop2 title paint: ${d.sprite} child ${part.child} missing`);
    if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) {
      throw new Error(`rop2 title paint: ${d.sprite} child ${part.child} part box unresolved (no child w/h)`);
    }
    // All SP_drawSprite calls hardcode anchor 0x12 (@0x72184/@0x72194).
    // drawSpriteCell centres every wide part on its footprint natively.
    blitRop2SpritePart(ctx, part, surface, { paintWidePartOp, tag: 'title' });
    boxes.push({ child: part.child, left: part.left, top: part.top, w: part.boxW ?? part.width, h: part.boxH ?? part.height });
    n += 1;
  }
  audit.push({ kind: 'sprite', sprite: d.sprite, action: d.action, parts: n, boxes });
}

/** One `image` draw op (paintRoP2TitlePlan): anchor-place and blit. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {TitleAssets} assets
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleImageOp(ctx, d, assets, audit) {
  const img = assets.banks[d.bank][d.child];
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  blit(ctx, img, x, y, (d.alpha ?? 0xff) / 0xff);
  audit.push({ kind: 'image', bank: d.bank, child: d.child, x: Math.round(x), y: Math.round(y) });
}

/** One `sel-rect` draw op (paintRoP2TitlePlan): MenuFrame_drawMenuSelRect. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleSelRectOp(ctx, d, audit) {
  const c = d.selected ? ROP2_SEL_RECT_COLORS.selected : ROP2_SEL_RECT_COLORS.unselected;
  const [x] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor);
  assertAlphaPct(ROP2_SEL_RECT_COLORS.alphaPct, 'drawMenuSelRect @0x62e94 mov ip,#0x64'); // PERCENT 100 (never /0xff — 0x64 is not a byte)
  // drawSelRectColor body 0x62da8..0x62dbc + edge bands 0x62dcc..0x62e38, 565-exact
  rop2MenuFrameSelRectColor(ctx, x, d.y, d.w, d.h, 0, c.body, c.edges, ROP2_SEL_RECT_COLORS.alphaPct);
  audit.push({ kind: 'sel-rect', x, y: d.y, w: d.w, h: d.h, selected: !!d.selected });
}

/** One `scrollbar` draw op (paintRoP2TitlePlan): MenuFrame_drawScrollBar. */
/**
 * @param {any} ctx
 * @param {any} d
 * @param {any[]} audit
 * @returns {void}
 */
function paintTitleScrollbarOp(ctx, d, audit) {
  const total = Math.max(1, (d.maxPage | 0) + 1);
  const cur = Math.max(1, Math.min(total, (d.page | 0) + 1));
  const step = Math.trunc(d.len / total); // __aeabi_idiv @0x62294 — no clamp
  const thumbY = cur === total ? d.y + d.len - step : d.y + (cur - 1) * step;
  rop2MenuFrameScrollBar(ctx, d.x, d.y, total, cur, d.len); // MenuFrame_drawScrollBar @0x62270, 565-exact
  audit.push({ kind: 'scrollbar', x: d.x, y: d.y, len: d.len, total, cur, step, thumbY });
}

/** Execute a frozen title/menu plan on a 2D context (240x400 logical).
 *  Centre math mirrors HF_DrawTextAnchorH mode 1: x -= HF_GetWidth/2 via
 *  rope2TextWidth (native advance sum). */
/**
 * @param {any} ctx
 * @param {any} ops
 * @param {TitleAssets} assets
 * @returns {any}
 */
export function paintRoP2TitlePlan(ctx, ops, assets = {}) {
  validateRoP2TitleAssets(ops, assets);
  ctx.save();
  const audit = [];
  for (const d of ops.draws) {
    switch (d.kind) {
      case 'clear':
        dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB, 565-exact colour
        audit.push({ kind: 'clear' });
        break;
      case 'menu-backdrop':
        audit.push({ kind: 'menu-backdrop' }); // MARKER only — the host paints GameMenu_drawBack @0x47fd4 underneath (paintRoP2HostBackdrop); this painter never paints it
        break;
      case 'sprite': {
        paintTitleSpriteOp(ctx, d, assets, audit);
        break;
      }
      case 'image': {
        paintTitleImageOp(ctx, d, assets, audit);
        break;
      }
      case 'text': {
        paintTitleTextOp(ctx, d, assets, audit);
        break;
      }
      case 'sel-rect': {
        paintTitleSelRectOp(ctx, d, audit);
        break;
      }
      case 'popup-frame': {
        paintRoP2PopupFrameStyle1(ctx, d);
        audit.push({ kind: 'popup-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'round-frame': {
        paintRoP2RoundLineRect(ctx, d);
        audit.push({ kind: 'round-frame', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'alpha-rect': {
        alphaFraction({ alphaPct: d.alphaPct }, 'title alpha-rect');
        dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb);
        audit.push({ kind: 'alpha-rect', x: d.x, y: d.y, w: d.w, h: d.h, rgb: d.rgb });
        break;
      }
      case 'dsc-box': {
        // MenuFrame_drawItemDscBox @0x628cc (y): edges first (sides from
        // y+3 + the LCD bottom row, 0x4b4d4b), rows y..y+2, then the 0x080808
        // body (y+3, H-y) — all PERCENT 0x3c, 565-exact. The box always
        // spans the LCD width and runs to its bottom.
        if (d.x !== 0) throw new Error(`rop2 title paint: dsc-box x ${d.x} (drawItemDscBox has no x argument)`);
        rop2MenuFrameItemDscBox(ctx, d.y);
        audit.push({ kind: 'dsc-box', x: d.x, y: d.y, w: d.w, h: d.h });
        break;
      }
      case 'scrollbar': {
        paintTitleScrollbarOp(ctx, d, audit);
        break;
      }
      case 'line': {
        // DM_DrawLine @0x37db0 — the port only emits axis-aligned 1px
        // lines; endpoints inclusive (the help grid's far ends are the
        // native x2/y2 words, e.g. 214/315/256).
        dmFillRectRGB(ctx, Math.min(d.x1, d.x2), Math.min(d.y1, d.y2),
          Math.abs(d.x2 - d.x1) + 1, Math.abs(d.y2 - d.y1) + 1, d.color);
        audit.push({ kind: 'line', x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 });
        break;
      }
      default:
        throw new Error(`rop2 title paint: unknown op ${d.kind}`);
    }
  }
  ctx.restore();
  return { kind: ops.kind, audit };
}

/** MenuFrame_drawRoundLineRect 0x627bc: 1px outline in colourA + inset fill
 *  in colourB, BOTH at alpha percent 0x32 (ldrb [sp,#0x58] 0x627c4), over
 *  five DM_FillRectAlphaRGB calls (0x62804/0x62858/0x6287c/0x628c0 + the tail
 *  fill). Despite the name the code draws square corners — the port paints
 *  what the code does. Callers pass (x, y, w, h); colours are the decoded
 *  stack words (0x374430 + 0x7d846a 0x748f4/0x75a94, confirmed at the hub
 *  0x74504, confirm 0x75694, and char 0x2fda8 call sites). */
export const ROP2_ROUND_LINE_RECT = Object.freeze({
  edge: '#374430', fill: '#7d846a', alphaPct: 0x32,
});
/**
 * @param {any} ctx
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @returns {void}
 */
export function paintRoP2RoundLineRect(ctx, rect) {
  const { x, y, w, h } = rect;
  alphaFraction({ alphaPct: ROP2_ROUND_LINE_RECT.alphaPct }, 'drawRoundLineRect @0x627c4 ldrb alphaPct'); // PERCENT domain — divisor chosen from the field name
  // top / left / right / bottom edges then the inset tail fill (0x62804..0x628c0), 565-exact
  rop2MenuFrameRoundLineRect(ctx, x, y, w, h, ROP2_ROUND_LINE_RECT.edge, ROP2_ROUND_LINE_RECT.fill, ROP2_ROUND_LINE_RECT.alphaPct);
}

/** drawPopupFrame_XYWH 0x62618 style-1 bands (shared helper — acquisition.js
 *  uses the identical band table at a different rect). */
/**
 * @param {any} ctx
 * @param {{ x: number, y: number, w: number, h: number, alphaPct: number }} rect
 * @returns {void}
 */
export function paintRoP2PopupFrameStyle1(ctx, rect) {
  const { x, y, w, h, alphaPct } = rect;
  alphaFraction({ alphaPct }, 'drawPopupFrame @0x627a8 mov ip,#0x50'); // PERCENT domain — divisor chosen from the field name
  // y..y+2 #898989/#575757/#292929, body (y+3, h-6), then the mirrored rows —
  // MenuFrame_drawPopupFrame_XYWH style 1 (@0x62618), 565-exact.
  rop2MenuFramePopupXYWH(ctx, x, y, w, h, 1, alphaPct);
}

/* --------------------------------------- title rows 2/3/4/5 (help/net/cash) */
