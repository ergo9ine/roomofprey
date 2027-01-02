// @ts-check
/*
 * Pack-2 (RoP2) declarative draw-list IR translator — pure plan -> frozen
 * op-list translation over the platform render565 draw-list constructors.
 * Verified against src/platform/render565/draw-list.js: it exports no
 * generic createDrawList (only createDrawRecorder, hard-wired to the rop1
 * schema), so envelopes here are frozen { schema, ops, skipped } objects.
 * Colours cross through platform rgb565 (pack565 / colorNumber /
 * pctToAlphaByte); plan percent alphas become alpha255 bytes. Sprite
 * drawEffect (wide) parts have no plain opBlit equivalent:
 * spriteFrameToDrawList reports them in `wideParts`, the plan translators
 * report them in `skipped`. Draws with no IR equivalent (host markers,
 * rounded fills, LCD-sized sheets) land in `skipped` as frozen copies.
 */
import {
  opBlit, opFillAlphaRect, opFillRect565, opTextLine,
} from '../../../../platform/render565/draw-list.js';
import {
  colorNumber, pack565, pctToAlphaByte,
} from '../../../../platform/primitives/rgb565.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { ROP2_SELECT } from '../../domain/select-rules.js';
import { hfAnchorX, ROP2_MENU_GEOMETRY } from './menu.js';
import { ROP2_MENU_SEL_RECT, ROP2_POPUP_FRAME_BANDS } from './prim565.js';
import { ROP2_QM_BANKS } from './quick-menu.js';
import { drawSpriteCell, resolveDrawnCell } from './sprite.js';
import { ROP2_ROUND_LINE_RECT, ROP2_SEL_RECT_COLORS } from './title.js';

/* Envelope schema of every plan translator below. */
export const ROP2_DRAW_LIST_SCHEMA = 'rop2-draw-list/1';

/* ------------------------------------------------------------ shared bits */

/** @param {any} plan @returns {any[]} */
function drawsOf(plan) {
  if (Array.isArray(plan)) return plan;
  if (plan && Array.isArray(plan.draws)) return plan.draws;
  return [];
}

/** @param {any} value @returns {any} */
function freezeCopy(value) {
  if (Array.isArray(value)) return Object.freeze([...value]);
  if (value && typeof value === 'object') return Object.freeze({ ...value });
  return value;
}

/** @param {any[]} skipped @param {any} draw @returns {void} */
function skipDraw(skipped, draw) {
  skipped.push(freezeCopy(draw));
}

/** @param {number | string} color @returns {number[]} */
function rgbChannels(color) {
  const n = colorNumber(color);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** @param {number | string} color @returns {number} */
function wordOf(color) {
  return pack565(colorNumber(color));
}

/**
 * @param {any[]} ops
 * @param {any[]} skipped
 * @returns {{schema: string, ops: ReadonlyArray<any>, skipped: ReadonlyArray<any>}}
 */
function makeDrawList(ops, skipped) {
  return Object.freeze({
    schema: ROP2_DRAW_LIST_SCHEMA,
    ops: Object.freeze(ops),
    skipped: Object.freeze(skipped),
  });
}

/** Opaque rect -> fillRect565 word; percent-alpha rect -> fillAlphaRect.
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number | string} color
 * @param {number | null} alphaPct
 */
function fillOp(x, y, w, h, color, alphaPct) {
  if (alphaPct === undefined || alphaPct === null) {
    return opFillRect565(x, y, w, h, wordOf(color));
  }
  return opFillAlphaRect(x, y, w, h, pctToAlphaByte(alphaPct), rgbChannels(color));
}

/** @param {any[]} ops @param {Record<string, any>} d @returns {void} */
function pushRectFillOp(ops, d) {
  const color = d.color ?? d.rgb ?? '#000000';
  if (d.alphaPct !== undefined && d.alphaPct !== null) {
    ops.push(fillOp(d.x, d.y, d.w, d.h, color, d.alphaPct));
    return;
  }
  if (d.alpha !== undefined && d.alpha !== null) {
    ops.push(opFillAlphaRect(d.x, d.y, d.w, d.h, Math.trunc(d.alpha) & 0xff, rgbChannels(color)));
    return;
  }
  ops.push(fillOp(d.x, d.y, d.w, d.h, color, null));
}

/** @param {any} assets @param {any} bank @param {any} child @returns {any} */
function bankImage(assets, bank, child) {
  const entry = assets?.banks?.[bank];
  if (!entry || typeof entry !== 'object') return null;
  if (Array.isArray(entry)) return entry[child ?? 0] ?? null;
  const byChild = child !== undefined && child !== null ? entry[child] : undefined;
  if (byChild && typeof byChild === 'object') return byChild;
  return entry;
}

/**
 * @param {any} img
 * @param {number} x
 * @param {number} y
 * @param {number} anchor
 * @param {number} alpha
 */
function anchoredBlitOp(img, x, y, anchor, alpha) {
  const w = img?.width ?? img?.w;
  const h = img?.height ?? img?.h;
  if (!img || !Number.isInteger(w) || !Number.isInteger(h)) return null;
  const [ax, ay] = applyAnchor(Math.round(x), Math.round(y), w, h, anchor ?? 9);
  return opBlit(img, Math.round(ax), Math.round(ay), { alpha: alpha ?? 255 });
}

/** @param {any[]} ops @param {any[]} skipped @param {Record<string, any>} d @param {any} assets @returns {void} */
function pushAnchoredImage(ops, skipped, d, assets) {
  const img = d.image && typeof d.image === 'object'
    ? d.image
    : bankImage(assets, d.bank, d.child);
  const op = anchoredBlitOp(img, d.x, d.y, d.anchor ?? 9, d.alpha ?? 255);
  if (op) ops.push(op);
  else skipDraw(skipped, d);
}

/** @param {Record<string, any>} d */
function textLineOp(d) {
  return opTextLine(d.text, d.x, d.y, {
    color: d.color ?? '#ffffff',
    align: d.mode === 'center' || d.align === 'center' ? 'center' : 'left',
  });
}

/* ------------------------------------------ composite expansions (prim565) */

/** MenuFrame_drawPopupFrame_XYWH style 1: seven bands (prim565 geometry).
 * @param {any[]} ops
 * @param {Record<string, any>} d
 * @returns {void}
 */
function pushPopupFrame(ops, d) {
  const bands = ROP2_POPUP_FRAME_BANDS;
  const body = d.h - 6;
  ops.push(fillOp(d.x, d.y, d.w, 1, bands[0], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 1, d.w, 1, bands[1], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 2, d.w, 1, bands[2], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 3, d.w, body, bands[3], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 3 + body, d.w, 1, bands[4], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 4 + body, d.w, 1, bands[5], d.alphaPct));
  ops.push(fillOp(d.x, d.y + 5 + body, d.w, 1, bands[6], d.alphaPct));
}

/** MenuFrame_drawSelRectColor bars at the already-aligned top-left.
 * @param {any[]} ops
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {{fill: number | string, edge: number | string}} palette
 * @param {number} pct
 * @returns {void}
 */
function pushSelRect(ops, rect, palette, pct) {
  const { x, y, w, h } = rect;
  ops.push(fillOp(x + 3, y, w - 6, h, palette.fill, pct));
  ops.push(fillOp(x, y + 1, 1, h - 2, palette.edge, pct));
  ops.push(fillOp(x + 1, y, 2, h, palette.edge, pct));
  ops.push(fillOp(x + w - 3, y, 2, h, palette.edge, pct));
  ops.push(fillOp(x + w - 1, y + 1, 1, h - 2, palette.edge, pct));
}

/** MenuFrame_drawRoundLineRect: four 1px edges (corners untouched) + body.
 * @param {any[]} ops
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {number | string} line
 * @param {number | string} body
 * @param {number} pct
 * @returns {void}
 */
function pushRoundLine(ops, rect, line, body, pct) {
  const { x, y, w, h } = rect;
  ops.push(fillOp(x + 1, y, w - 2, 1, line, pct));
  ops.push(fillOp(x, y + 1, 1, h - 2, line, pct));
  ops.push(fillOp(x + w - 1, y + 1, 1, h - 2, line, pct));
  ops.push(fillOp(x + 1, y + h - 1, w - 2, 1, line, pct));
  ops.push(fillOp(x + 1, y + 1, w - 2, h - 2, body, pct));
}

/** MenuFrame_drawArrow 0x620a8 rows in opaque 0x5c7949 (prim565 geometry).
 * @param {any[]} ops
 * @param {number} x
 * @param {number} y
 * @param {number} dir
 * @returns {void}
 */
function pushArrow(ops, x, y, dir) {
  const color = 0x5c7949;
  if (dir === 0 || dir === 3) {
    const baseX = dir === 3 ? x + 3 : x;
    const dw = dir === 3 ? 2 : -2;
    const dx = dir === 3 ? -1 : 1;
    let w = dir === 3 ? 1 : 7;
    let ox = 0;
    for (let i = 0; i < 4; i += 1) {
      ops.push(fillOp(ox + baseX, i + y, w, 1, color, null));
      ox += dx;
      w += dw;
    }
    return;
  }
  const x0 = dir === 1 ? x + 3 : x;
  const lean = dir === 1 ? -1 : 0;
  let ox = 0;
  for (let i = 0; i < 4; i += 1) {
    ops.push(fillOp(ox + x0, i + y, i + 1, 1, color, null));
    ox += lean;
  }
  const step = dir === 1 ? 1 : 0;
  let tx = dir === 1 ? x + 1 : x0;
  for (let w = 3; w > 0; w -= 1) {
    ops.push(fillOp(tx, y + 7 - w, w, 1, color, null));
    tx += step;
  }
}

/** Generic object-draw kinds shared by the popup/select/quick translators.
 * @param {any} d
 * @param {any} assets
 * @param {any[]} ops
 * @param {any[]} skipped
 * @returns {boolean}
 */
function translateGenericObject(d, assets, ops, skipped) {
  switch (d?.kind) {
    case 'clear':
    case 'rect':
    case 'fill':
      pushRectFillOp(ops, d);
      return true;
    case 'image':
    case 'icon':
    case 'arrow':
      pushAnchoredImage(ops, skipped, d, assets);
      return true;
    case 'text':
      ops.push(textLineOp(d));
      return true;
    case 'popup-frame':
      pushPopupFrame(ops, d);
      return true;
    default:
      return false;
  }
}

/* ------------------------------------------------------------ sprite frame */

/** @param {Record<string, any>} part @param {any} images @returns {any} */
function surfaceFromImages(part, images) {
  if (!Array.isArray(images)) return null;
  const direct = images[part.child];
  if (direct && typeof direct === 'object') {
    if (Array.isArray(direct.children)) return direct.children[part.child] ?? null;
    return direct;
  }
  const slot = images[part.imageSlot ?? part.image];
  if (slot && typeof slot === 'object') {
    if (Array.isArray(slot.children)) return slot.children[part.child] ?? null;
    if (Array.isArray(slot)) return slot[part.child] ?? null;
  }
  return null;
}

/** @param {Record<string, any>} part @param {any} images @returns {any} */
function partSurface(part, images) {
  const fromImages = surfaceFromImages(part, images);
  if (fromImages) return fromImages;
  if (part.childRecord && typeof part.childRecord === 'object') return part.childRecord;
  const container = part.container;
  const kids = Array.isArray(container) ? container : container?.children;
  if (Array.isArray(kids) && kids[part.child]) return kids[part.child];
  if (part.surface && typeof part.surface === 'object') return part.surface;
  if (part.img && typeof part.img === 'object') return part.img;
  if (part.image && typeof part.image === 'object') return part.image;
  return null;
}

/** @param {Record<string, any>} part @param {any} images */
function spritePartToBlit(part, images) {
  const x = part.left ?? part.x;
  const y = part.top ?? part.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const img = partSurface(part, images);
  if (!img || typeof img !== 'object') return null;
  const mirror = part.op === 'drawImageMirror' || part.mirror === true;
  return opBlit(img, Math.round(x), Math.round(y), {
    flipV: mirror && part.mode === 4,
    flipH: mirror && part.mode !== 4,
    alpha: part.alpha255 ?? part.alpha ?? 255,
  });
}

/**
 * One drawSpriteCell frame -> plain opBlit ops. drawImageMirror mode 4 is
 * the vertical mirror (flipV), any other mirror mode is horizontal
 * (flipH); drawEffect parts need the wide rasterizer and are reported in
 * `wideParts` instead of ops. Unresolved parts (no surface or position)
 * emit nothing.
 * @param {any} frame
 * @param {any} images
 * @returns {{ops: ReadonlyArray<any>, wideParts: ReadonlyArray<any>}}
 */
export function spriteFrameToDrawList(frame, images) {
  const ops = [];
  const wideParts = [];
  const parts = Array.isArray(frame?.parts) ? frame.parts : [];
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    if (part.op === 'drawEffect' || part.wide === true) {
      wideParts.push(part);
      continue;
    }
    const op = spritePartToBlit(part, images);
    if (op) ops.push(op);
  }
  return Object.freeze({ ops: Object.freeze(ops), wideParts: Object.freeze(wideParts) });
}

/* -------------------------------------------------------------- timer HUD */

/** planTimerHud cells ({srcX,x,y,w,h,alpha255}) -> sub-rect blit ops.
 * @param {any} cells
 * @param {any} stripImage
 * @returns {ReadonlyArray<any>}
 */
export function timerHudToDrawList(cells, stripImage) {
  /** @type {any[]} */ const ops = [];
  if (!Array.isArray(cells)) return Object.freeze(ops);
  for (const cell of cells) {
    if (!cell || typeof cell !== 'object') continue;
    ops.push(opBlit(stripImage, Math.round(cell.x), Math.round(cell.y), {
      sx: cell.srcX,
      sy: 0,
      sw: cell.w,
      sh: cell.h,
      alpha: cell.alpha255 ?? 255,
    }));
  }
  return Object.freeze(ops);
}

/* ------------------------------------------------------------------ title */

/** @param {any[]} ops @param {any[]} skipped @param {Record<string, any>} d @param {any} assets @returns {void} */
function pushTitleSprite(ops, skipped, d, assets) {
  const rec = assets?.sprites?.[d.sprite];
  const images = /** @type {any[]} */ (assets?.spriteImages?.[d.sprite]);
  if (!rec || !Array.isArray(images) || images.length === 0) {
    skipDraw(skipped, d);
    return;
  }
  const action = d.action ?? 0;
  const dir = d.dir ?? 0;
  const drawnCell = resolveDrawnCell(rec, action, dir, d.cell ?? 0).drawnCell;
  const containers = [{
    children: images.map((c) => ({ width: c?.width ?? c?.w, height: c?.height ?? c?.h })),
  }];
  const frame = drawSpriteCell(rec, containers, {
    action, dir, cell: drawnCell, x: d.x ?? 0, y: d.y ?? 0, flags: d.flags,
  });
  const translated = spriteFrameToDrawList(frame, images);
  ops.push(...translated.ops);
  for (const wide of translated.wideParts) skipDraw(skipped, wide);
}

/** @param {any[]} ops @param {Record<string, any>} d @returns {void} */
function pushTitleSelRect(ops, d) {
  const palette = d.selected ? ROP2_SEL_RECT_COLORS.selected : ROP2_SEL_RECT_COLORS.unselected;
  const [ax, ay] = applyAnchor(Math.round(d.x), Math.round(d.y), d.w, d.h, d.anchor ?? 9);
  pushSelRect(ops, { x: ax, y: ay, w: d.w, h: d.h }, { fill: palette.body, edge: palette.edges }, 100);
}

/*
 * Frozen title plans (describeRoP2TitleDraw family, plan.draws kinds
 * clear / sprite / image / text, plus the painter's alpha-rect /
 * popup-frame / round-frame / sel-rect / line composites) -> draw-list.
 */
/**
 * @param {any} plan
 * @param {Record<string, any>} [assets]
 */
export function titlePlanToDrawList(plan, assets = {}) {
  const ops = [];
  /** @type {any[]} */ const skipped = [];
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    switch (d.kind) {
      case 'clear':
        ops.push(opFillRect565(d.x, d.y, d.w, d.h, wordOf(d.color)));
        break;
      case 'image':
        pushAnchoredImage(ops, skipped, d, assets);
        break;
      case 'sprite':
        pushTitleSprite(ops, skipped, d, assets);
        break;
      case 'text':
        ops.push(textLineOp(d));
        break;
      case 'alpha-rect':
        ops.push(fillOp(d.x, d.y, d.w, d.h, d.rgb ?? d.color, d.alphaPct));
        break;
      case 'popup-frame':
        pushPopupFrame(ops, d);
        break;
      case 'round-frame':
        pushRoundLine(ops, d, ROP2_ROUND_LINE_RECT.edge, ROP2_ROUND_LINE_RECT.fill, ROP2_ROUND_LINE_RECT.alphaPct);
        break;
      case 'sel-rect':
        pushTitleSelRect(ops, d);
        break;
      case 'line':
        ops.push(opFillRect565(
          Math.min(d.x1, d.x2), Math.min(d.y1, d.y2),
          Math.abs(d.x2 - d.x1) + 1, Math.abs(d.y2 - d.y1) + 1, wordOf(d.color),
        ));
        break;
      default:
        skipDraw(skipped, d);
    }
  }
  return makeDrawList(ops, skipped);
}

/* ------------------------------------------------------------- acquisition */

/*
 * Acquisition popup plans (describeRoP2AcquisitionDraw, plan.draws kinds
 * popup-frame / icon / text / arrow) -> draw-list.
 */
/**
 * @param {any} plan
 * @param {Record<string, any>} [assets]
 */
export function acquisitionPlanToDrawList(plan, assets = {}) {
  const ops = [];
  /** @type {any[]} */ const skipped = [];
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    switch (d.kind) {
      case 'popup-frame':
        pushPopupFrame(ops, d);
        break;
      case 'icon':
      case 'arrow':
        pushAnchoredImage(ops, skipped, d, assets);
        break;
      case 'text':
        ops.push(textLineOp(d));
        break;
      default:
        if (!translateGenericObject(d, assets, ops, skipped)) skipDraw(skipped, d);
    }
  }
  return makeDrawList(ops, skipped);
}

/* ----------------------------------------------------------------- select */

/** @param {any[]} ops @param {any[]} skipped @param {Record<string, any>} d @param {any} assets @returns {void} */
function pushStripCell(ops, skipped, d, assets) {
  const img = bankImage(assets, d.bank ?? 'STIMER', d.child ?? 0);
  if (!img) {
    skipDraw(skipped, d);
    return;
  }
  ops.push(opBlit(img, Math.round(d.x), Math.round(d.y), {
    sx: d.srcX ?? 0, sy: 0, sw: d.w, sh: d.h,
  }));
}

/** @param {any[]} ops @param {Record<string, any>} d @returns {void} */
function pushSelectFrame(ops, d) {
  const [ax, ay] = applyAnchor(Math.round(d.x), Math.round(d.y), d.w, d.h, 9);
  pushSelRect(ops, { x: ax, y: ay, w: d.w, h: d.h }, {
    fill: d.body ?? ROP2_SELECT.rowColors.selectedBody,
    edge: ROP2_SELECT.rowColors.selectedEdges,
  }, d.alphaPct);
}

/*
 * Select-box plans (describeRoP2SelectDraw, plan.draws kinds rect /
 * strip-cell / select-frame / text / image) -> draw-list.
 */
/**
 * @param {any} plan
 * @param {Record<string, any>} [assets]
 */
export function selectPlanToDrawList(plan, assets = {}) {
  const ops = [];
  /** @type {any[]} */ const skipped = [];
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    switch (d.kind) {
      case 'rect':
        ops.push(fillOp(d.x, d.y, d.w, d.h, d.color ?? d.rgb, d.alphaPct));
        break;
      case 'strip-cell':
        pushStripCell(ops, skipped, d, assets);
        break;
      case 'select-frame':
        pushSelectFrame(ops, d);
        break;
      case 'text':
        ops.push(textLineOp(d));
        break;
      case 'image':
        pushAnchoredImage(ops, skipped, d, assets);
        break;
      default:
        if (!translateGenericObject(d, assets, ops, skipped)) skipDraw(skipped, d);
    }
  }
  return makeDrawList(ops, skipped);
}

/* ------------------------------------------------------------ quick menu */

/** @param {number} rgb @returns {string} */
function cssColor(rgb) {
  return `#${(rgb & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** @param {any[]} ops @param {any[]} skipped @param {any[]} leaf @param {any} assets @returns {void} */
function pushQuickIcon(ops, skipped, leaf, assets) {
  const type = leaf[3];
  const child = type < 0 ? 0 : (assets?.iconOf?.(type) ?? type);
  const img = bankImage(assets, type < 0 ? 'GMEM' : 'I', child);
  const op = anchoredBlitOp(img, leaf[1], leaf[2], 0x12, pctToAlphaByte(leaf[4] ?? 100));
  if (op) ops.push(op);
  else skipDraw(skipped, leaf);
}

/** @param {any[]} ops @param {any[]} skipped @param {any[]} leaf @param {any} assets @returns {void} */
function pushQuickImg(ops, skipped, leaf, assets) {
  const bank = (/** @type {Record<string, any>} */ (ROP2_QM_BANKS))[leaf[1]] ?? leaf[1];
  const img = bankImage(assets, bank, leaf[2]);
  const op = anchoredBlitOp(img, leaf[3], leaf[4], leaf[5] ?? 9, 255);
  if (op) ops.push(op);
  else skipDraw(skipped, leaf);
}

/** @param {any[]} ops @param {any[]} leaf @param {any} assets @param {{pen: number}} state @returns {void} */
function pushQuickText(ops, leaf, assets, state) {
  const text = assets?.text?.(leaf[3]) ?? '';
  if (typeof text !== 'string' || text.length === 0) return;
  const anchor = leaf[0] === 'text' ? leaf[5] : leaf[4];
  const x = hfAnchorX(leaf[1], text, anchor);
  ops.push(opTextLine(text, x, leaf[2], { color: cssColor(state.pen), align: 'left' }));
}

/** @param {any[]} ops @param {any[]} skipped @param {any} assets @returns {void} */
function pushQuickCancel(ops, skipped, assets) {
  const { band, label } = ROP2_MENU_GEOMETRY.cancel;
  ops.push(fillOp(band.x, band.y, band.w, band.h, band.rgb, band.alphaPct));
  const img = bankImage(assets, 'CMENU', label.child);
  const op = anchoredBlitOp(img, label.x, label.y, label.anchor ?? 9, 255);
  if (op) ops.push(op);
  else skipDraw(skipped, { kind: 'cancel' });
}

/** @param {any[]} ops @param {any[]} leaf @returns {void} */
function pushQuickSelRect(ops, leaf) {
  const p = ROP2_MENU_SEL_RECT;
  const sel = (leaf[6] & 0xff) !== 0;
  const [ax, ay] = applyAnchor(Math.round(leaf[1]), Math.round(leaf[2]), leaf[3], leaf[4], leaf[5] ?? 9);
  pushSelRect(ops, { x: ax, y: ay, w: leaf[3], h: leaf[4] }, {
    fill: sel ? p.selFill : p.normalFill,
    edge: sel ? p.selEdge : p.normalEdge,
  }, p.pct);
}

/*
 * QuickMenu leaves (ui/quick-menu.js tuple draws: arect / rline / selrect /
 * arrow / icon2 / img / color / text / dtext / cancel; map / rrect /
 * effect / evt need the host or the wide/rounded rasterizers and land in
 * `skipped`) or a { draws } plan of object draws -> draw-list.
 */
/** @param {any[]} ops @param {any[]} skipped @param {any[]} leaf @param {any} assets @param {{pen: number}} state @returns {void} */
function pushQuickTuple(ops, skipped, leaf, assets, state) {
  switch (leaf[0]) {
    case 'color':
      state.pen = leaf[1];
      break;
    case 'arect':
      ops.push(fillOp(leaf[1], leaf[2], leaf[3], leaf[4], leaf[6], leaf[5]));
      break;
    case 'rline':
      pushRoundLine(ops, { x: leaf[1], y: leaf[2], w: leaf[3], h: leaf[4] }, leaf[5], leaf[6], leaf[7]);
      break;
    case 'selrect':
      pushQuickSelRect(ops, leaf);
      break;
    case 'arrow':
      pushArrow(ops, leaf[1], leaf[2], leaf[3]);
      break;
    case 'icon2':
      pushQuickIcon(ops, skipped, leaf, assets);
      break;
    case 'img':
      pushQuickImg(ops, skipped, leaf, assets);
      break;
    case 'text':
    case 'dtext':
      pushQuickText(ops, leaf, assets, state);
      break;
    case 'cancel':
      pushQuickCancel(ops, skipped, assets);
      break;
    default:
      skipDraw(skipped, leaf);
  }
}

/**
 * @param {any} plan
 * @param {Record<string, any>} [assets]
 */
export function quickMenuPlanToDrawList(plan, assets = {}) {
  /** @type {any[]} */ const ops = [];
  /** @type {any[]} */ const skipped = [];
  const state = { pen: 0xffffff };
  for (const d of drawsOf(plan)) {
    if (Array.isArray(d)) {
      pushQuickTuple(ops, skipped, d, assets, state);
      continue;
    }
    if (d && typeof d === 'object') {
      if (!translateGenericObject(d, assets, ops, skipped)) skipDraw(skipped, d);
      continue;
    }
    skipDraw(skipped, d);
  }
  return makeDrawList(ops, skipped);
}
