// @ts-check
/**
 * Pure Draw-List IR converters for Pack 1 UI surfaces.
 *
 * Each converter wraps an existing pure plan builder / painter contract
 * from `src/render/native-*.js` (those modules are unchanged) and emits
 * plain frozen `rop1-draw-list/1` ops in the exact painter call order,
 * with the painter's coordinates, alphas, colors, anchors and sprite
 * part offsets preserved 1:1. No DOM/Canvas globals are used; the
 * sibling draw-list executor owns rasterisation. `strokeRect` ops use
 * inclusive integer `(x, y, w, h)` rects.
 */

import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  buildStartupSplashPlan,
  splashChildTopLeft,
  validateStartupSplashDecoded,
} from './native-startup-splash.js';
import { validateNativeChoiceAssets } from './native-choice.js';
import { commonNoticePenX } from './native-common-notice.js';
import { validateAcquisitionAssets } from './native-acquisition.js';
import { arrowLines, validateNativeMenuAssets } from './native-menu.js';
import { layoutText } from '../../../../platform/classic/text.js';
import { layoutCreditsPlainText } from './native-credits.js';
import { splitAndWrapH2 } from './native-network-menu.js';

const SCHEMA = 'rop1-draw-list/1';
const OWNER = 'rop1-ui';
const LINE_HEIGHT = 15;
const FULL_FRAME = Object.freeze({ x: 0, y: 0, w: 240, h: 400 });

/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

/**
 * Frozen draw-list envelope; every op inside is frozen by its pusher.
 * @param {string} tag
 * @param {any[]} ops
 * @returns {UiDrawList}
 */
function frozenList(tag, ops) {
  return Object.freeze({
    schema: SCHEMA,
    owner: OWNER,
    tag,
    ops: Object.freeze(ops),
  });
}

/**
 * One canonical `blit` op (full-image draw at a resolved top-left; `alpha` is an integer byte 0..255).
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @param {boolean} nativeAlpha
 * @returns {object}
 */
function blitOp(image, x, y, alpha, nativeAlpha) {
  return Object.freeze({
    op: 'blit',
    image,
    x,
    y,
    sx: 0,
    sy: 0,
    sw: null,
    sh: null,
    dw: null,
    dh: null,
    flipH: false,
    flipV: false,
    alpha,
    nativeAlpha,
  });
}

/**
 * @param {any[]} out
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 * @param {boolean} nativeAlpha
 * @returns {void}
 */
function pushBlit(out, image, x, y, alpha = 255, nativeAlpha = false) {
  out.push(blitOp(image, x, y, alpha, nativeAlpha));
}

/**
 * Anchored blit (mirrors `Renderer.drawAnchored`): the anchor is resolved
 * here with `applyAnchor` against the image size (or an explicit size,
 * for plan children whose proven dims differ from a decode stub).
 */
/**
 * @param {any[]} out
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {number} anchor
 * @param {any} opts
 * @returns {void}
 */
function pushAnchored(out, image, x, y, anchor, opts = {}) {
  if (!image) throw new Error('ui-plans: anchored image missing');
  const { alpha = 255, nativeAlpha = false, size = null } = opts;
  const width = size ? size.w : image.width;
  const height = size ? size.h : image.height;
  const [left, top] = applyAnchor(x, y, width, height, anchor);
  pushBlit(out, image, left, top, alpha, nativeAlpha);
}

/** Sprite parts (mirrors `Renderer.drawSpriteParts`): origin + signed part offsets. */
/**
 * @param {any[]} out
 * @param {any} images
 * @param {any} parts
 * @param {number} x
 * @param {number} y
 * @param {any} opts
 * @returns {void}
 */
function pushSpriteParts(out, images, parts, x, y, opts = {}) {
  const { alpha = 255, nativeAlpha = false, label = 'ui-plans' } = opts;
  if (!Array.isArray(images)) throw new Error(`${label}: image group missing`);
  for (const part of parts || []) {
    const source = images[part.image];
    if (!source) throw new Error(`${label}: sprite part images[${part.image}] missing`);
    pushBlit(out, source, x + part.x, y + part.y, alpha, nativeAlpha);
  }
}

/**
 * @param {any[]} out
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 * @returns {void}
 */
function pushFillRect(out, x, y, w, h, color) {
  out.push(Object.freeze({ op: 'fillRect', x, y, w, h, color }));
}

/**
 * @param {any[]} out
 * @param {any} rect
 * @param {number} alpha
 * @param {any} color
 * @returns {void}
 */
function pushFillAlphaRect(out, rect, alpha, color) {
  out.push(Object.freeze({
    op: 'fillAlphaRect', x: rect.x, y: rect.y, w: rect.w, h: rect.h, alpha, color: Object.freeze([...color]),
  }));
}

/**
 * @param {any[]} out
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 * @returns {void}
 */
function pushStrokeRect(out, x, y, w, h, color) {
  out.push(Object.freeze({ op: 'strokeRect', x, y, w, h, color }));
}

/**
 * @param {any[]} out
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {any} color
 * @returns {void}
 */
function pushDrawLine(out, x0, y0, x1, y1, color) {
  out.push(Object.freeze({ op: 'drawLine', x0, y0, x1, y1, color }));
}

/**
 * `Renderer.clear()` is an opaque black fill: RGB565 word 0.
 * @param {any[]} out
 * @returns {void}
 */
function pushClear(out) {
  out.push(Object.freeze({ op: 'clear', word: 0 }));
}

/**
 * @param {any[]} out
 * @param {any} text
 * @param {number} x
 * @param {number} y
 * @param {any} color
 * @param {any} opts
 * @returns {void}
 */
function pushTextLine(out, text, x, y, color, opts = {}) {
  const { align = 'left', boxWidth = null } = opts;
  out.push(Object.freeze({
    op: 'textLine', text, x, y, color, align, boxWidth,
  }));
}

/**
 * @param {any[]} out
 * @param {any} page
 * @param {number} x
 * @param {number} y
 * @param {any} defaultColor
 * @param {any} icons
 * @returns {void}
 */
function pushTextPage(out, page, x, y, defaultColor, icons) {
  out.push(Object.freeze({
    op: 'textPage',
    page,
    x,
    y,
    defaultColor,
    colorOverride: null,
    lineHeight: LINE_HEIGHT,
    icons: Object.freeze([...(Array.isArray(icons) ? icons : [])]),
  }));
}

/**
 * @param {any} rgb
 * @returns {string}
 */
function cssRgb([r, g, b]) {
  return `rgb(${r},${g},${b})`;
}

/**
 * Float alpha 0..1 -> integer byte alpha (native alpha-rect domain).
 * @param {any} alpha
 * @returns {number}
 */
function alphaByte(alpha) {
  if (typeof alpha !== 'number' || !(alpha >= 0 && alpha <= 1)) {
    throw new RangeError(`ui-plans: alpha 0..1 required, got ${String(alpha)}`);
  }
  return Math.round(alpha * 255);
}

/**
 * Resolve a text catalog entry the way the painters consume them:
 * functions are called with the id/type, strings stand alone (bag name /
 * empty-slot labels), plain objects/arrays are keyed lookups.
 */
/**
 * @param {any} source
 * @param {any} key
 * @returns {any}
 */
function catalogText(source, key) {
  if (source === null || source === undefined) return undefined;
  if (typeof source === 'function') return source(key);
  if (typeof source === 'string') return source;
  if (typeof source === 'object') return source[key];
  return source;
}

/**
 * 1. Startup splash: white 240x400 fill + EA/mobile children, anchor 0x11.
 * @param {any} ea
 * @param {any} mobile
 * @returns {UiDrawList}
 */
export function startupSplashToDrawList(ea, mobile) {
  validateStartupSplashDecoded(ea, mobile);
  const plan = buildStartupSplashPlan();
  /** @type {any[]} */ const ops = [];
  pushFillRect(ops, 0, 0, plan.w, plan.h, plan.background);
  const images = [ea, mobile];
  plan.children.forEach((/** @type {any} */ child, /** @type {any} */ index) => {
    const [left, top] = splashChildTopLeft(child);
    pushBlit(ops, images[index], Math.round(left), Math.round(top));
  });
  return frozenList('startup-splash', ops);
}

/** Choice bar line: the painter rasterises each inclusive line as a 1px alpha rect. */
/**
 * @param {any[]} out
 * @param {any} line
 * @param {number} alpha
 * @param {any} color
 * @returns {void}
 */
function pushChoiceLine(out, line, alpha, color) {
  if (line.x0 === line.x1) {
    pushFillAlphaRect(
      out,
      { x: line.x0, y: Math.min(line.y0, line.y1), w: 1, h: Math.abs(line.y1 - line.y0) + 1 },
      alpha, color,
    );
    return;
  }
  pushFillAlphaRect(
    out,
    { x: Math.min(line.x0, line.x1), y: line.y0, w: Math.abs(line.x1 - line.x0) + 1, h: 1 },
    alpha, color,
  );
}

/**
 * @param {any[]} out
 * @param {any} row
 * @param {any} plan
 * @param {any} assets
 * @returns {void}
 */
function pushChoiceRow(out, row, plan, assets) {
  const shade = row.fill.color;
  const color = [shade, shade, shade];
  pushFillAlphaRect(out, row.fill, plan.alpha, color);
  const lines = [row.outerLeft, row.outerRight, row.innerLeft, row.innerRight];
  for (const line of lines) pushChoiceLine(out, line, plan.alpha, color);
  const ink = row.text.color === 255 ? '#ffffff' : `rgb(${row.text.color},${row.text.color},${row.text.color})`;
  row.text.lines.forEach((/** @type {any} */ lineText, /** @type {number} */ li) => {
    pushTextLine(out, lineText, row.text.x, row.text.y + li * LINE_HEIGHT, ink, { boxWidth: row.text.width ?? null });
  });
  if (row.cursor) {
    pushAnchored(out, assets.rmgm[row.cursor.child], row.cursor.x, row.cursor.y, row.cursor.anchor);
  }
}

/**
 * 2. Blocking choice: exact `paintNativeChoice` order; a close plan paints nothing.
 * @param {any} plan
 * @param {any} assets
 * @param {any} font
 * @returns {UiDrawList}
 */
export function choicePlanToDrawList(plan, assets, font = null) {
  if (!plan) throw new TypeError('native-choice paint: plan required');
  if (plan.close === true) return frozenList('choice', []);
  const effectiveAssets = font ? { ...assets, font } : assets;
  validateNativeChoiceAssets(plan, effectiveAssets);
  /** @type {any[]} */ const ops = [];
  for (const row of plan.rows) pushChoiceRow(ops, row, plan, effectiveAssets);
  return frozenList('choice', ops);
}

/**
 * 3. Common notice: opaque fill + black border + extra shadow row + black text.
 * @param {any} ops
 * @param {any} font
 * @returns {UiDrawList}
 */
export function commonNoticeToDrawList(ops, font = null) {
  void font;
  if (!ops || ops.kind !== 'native-common-notice') {
    throw new TypeError('native common notice: ops required');
  }
  const { x, y, w, h } = ops.frame;
  const fill = Array.isArray(ops.fill) ? ops.fill : [221, 223, 218];
  /** @type {any[]} */ const out = [];
  pushFillRect(out, x, y, w, h, cssRgb(fill));
  pushStrokeRect(out, x, y, w, h, '#000');
  pushFillRect(out, ops.shadow.x0, ops.shadow.y, ops.shadow.x1 - ops.shadow.x0 + 1, 1, '#000');
  pushTextLine(out, ops.text, commonNoticePenX(ops.text), ops.textPos.y, '#000');
  return frozenList('common-notice', out);
}

/**
 * @param {any} ops
 * @param {any} assets
 * @returns {any}
 */
function acquisitionIcon(ops, assets) {
  if (ops.type === 1) return assets.gameUi[0];
  if (ops.type === 2) return assets.rmkw[0];
  return assets.rmi[ops.itemId];
}

/**
 * 4. Acquisition popup: alpha-140 fill, RGB100 border, icon, texts, arrow.
 * @param {any} ops
 * @param {any} assets
 * @param {boolean} framePhase
 * @param {any} font
 * @returns {UiDrawList}
 */
export function acquisitionToDrawList(ops, assets, framePhase = false, font = null) {
  void font;
  validateAcquisitionAssets(ops, assets);
  /** @type {any[]} */ const out = [];
  pushFillAlphaRect(out, ops.frame, 140, [0, 0, 0]);
  pushStrokeRect(out, ops.frame.x, ops.frame.y, ops.frame.w, ops.frame.h, 'rgb(100,100,100)');
  pushAnchored(out, acquisitionIcon(ops, assets), ops.icon.x, ops.icon.y, ops.icon.anchor);
  if (ops.name) {
    pushTextLine(out, ops.name, ops.namePos.x, ops.namePos.y, cssRgb(ops.namePos.color));
  }
  if (ops.common) {
    pushTextLine(out, ops.common, ops.commonPos.x, ops.commonPos.y, cssRgb(ops.commonPos.color));
  }
  const arrowY = ops.arrow.y - (framePhase === true ? 1 : 0);
  pushAnchored(out, assets.rmgc[ops.arrow.child], ops.arrow.x, arrowY, ops.arrow.anchor);
  return frozenList('acquisition', out);
}

/**
 * @param {any} assets
 * @param {string} name
 * @returns {any}
 */
function requireTitleGroup(assets, name) {
  if (name === 'background') {
    if (!assets.background) throw new Error('native-title-render: background asset missing');
    return assets.background;
  }
  const group = assets[name];
  if (!group) throw new Error(`native-title-render: image group ${name} missing`);
  return group;
}

/**
 * @param {any[]} out
 * @param {any} op
 * @returns {void}
 */
function pushTitleBox(out, op) {
  pushFillAlphaRect(out, op, alphaByte(op.fillAlpha), [0, 0, 0]);
  pushStrokeRect(out, op.x, op.y, op.w, op.h, op.border);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @returns {void}
 */
function pushTitleDeletePopup(out, op) {
  for (const key of ['x', 'y', 'w', 'h']) {
    if (!Number.isFinite(op[key])) {
      throw new TypeError(`native-title-render: title-delete-popup frame ${key} must be finite`);
    }
  }
  pushFillRect(out, op.x, op.y, op.w, op.h, 'rgb(221,223,218)');
  pushStrokeRect(out, op.x, op.y, op.w, op.h, '#000');
  pushFillRect(out, op.x + 1, op.y + op.h, op.w - 2, 1, '#000');
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @param {any} font
 * @returns {void}
 */
function pushWrappedTitleText(out, op, assets, font) {
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError(`native-title-render: text width must be >= 1, got ${String(op.width)}`);
  }
  const align = op.align || 'center';
  if (align !== 'left' && align !== 'center') {
    throw new RangeError(`native-title-render: wrapped text align must be left or center, got ${String(align)}`);
  }
  const laid = layoutText(op.text, {
    font,
    width: op.width,
    maxLines: op.maxLines ?? 32,
    align,
    defaultColor: op.color || '#fff',
  });
  if (laid.pages.length !== 1) {
    throw new Error(`native-title-render: text op ${String(op.textId)} overflows its frame; refusing to truncate`);
  }
  const originX = align === 'center' ? op.x - (op.width >> 1) : op.x;
  pushTextPage(out, laid.pages[0], originX, op.y, op.color || '#fff', assets.rpt1);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @param {any} font
 * @param {boolean} nativeAlpha
 * @returns {void}
 */
function pushTitleText(out, op, assets, font, nativeAlpha = false) {
  if (typeof op.text !== 'string') throw new TypeError('native-title-render: text op needs a string');
  if (op.width === undefined || op.width === null) {
    const align = (nativeAlpha && op.nativeAlign) || op.align || 'center';
    pushTextLine(out, op.text, op.x, op.y, op.color || '#fff', { align });
    return;
  }
  pushWrappedTitleText(out, op, assets, font);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @returns {void}
 */
function pushTitleSprite(out, op, assets) {
  const images = requireTitleGroup(assets, op.group);
  pushSpriteParts(out, images, op.parts, op.x, op.y, { alpha: alphaByte(op.alpha ?? 1), label: 'native-title-render' });
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @returns {void}
 */
function pushTitleIcon(out, op, assets) {
  const images = requireTitleGroup(assets, op.group);
  const source = images[op.child];
  if (!source) throw new Error(`native-title-render: image ${op.group}[${op.child}] missing`);
  pushAnchored(out, source, op.x, op.y, op.anchor);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @param {any} font
 * @param {boolean} nativeAlpha
 * @returns {void}
 */
function pushTitleOp(out, op, assets, font, nativeAlpha = false) {
  switch (op.op) {
    case 'fill':
      pushClear(out);
      break;
    case 'image':
      pushAnchored(out, requireTitleGroup(assets, 'background'), op.x, op.y, op.anchor, { alpha: alphaByte(op.alpha ?? 1) });
      break;
    case 'sprite':
      pushTitleSprite(out, op, assets);
      break;
    case 'icon':
      pushTitleIcon(out, op, assets);
      break;
    case 'box':
      pushTitleBox(out, op);
      break;
    case 'title-delete-popup':
      pushTitleDeletePopup(out, op);
      break;
    case 'text':
      pushTitleText(out, op, assets, font, nativeAlpha);
      break;
    default:
      throw new Error(`native-title-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * 5. Title menu plan (`main`/`new`/`confirm`/`endings`/`ending-detail`/`delete-notice`).
 * @param {any} plan
 * @param {any} assets
 * @param {any} font
 * @param {any} opts
 * @returns {UiDrawList}
 */
export function menuPlanToDrawList(plan, assets, font = null, opts = {}) {
  if (!assets || typeof assets !== 'object') throw new TypeError('native-title-render: assets required');
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-title-render: plan with ops required');
  const nativeAlpha = opts?.nativeAlpha === true;
  /** @type {any[]} */ const out = [];
  for (const op of plan.ops) pushTitleOp(out, op, assets, font, nativeAlpha);
  return frozenList('menu-plan', out);
}

/**
 * @param {any} bag
 * @param {string} group
 * @param {number} child
 * @param {number} x
 * @param {number} y
 * @param {number} anchor
 * @returns {void}
 */
function notebookIcon(bag, group, child, x, y, anchor) {
  pushAnchored(bag.out, bag.assets[group][child], x, y, anchor);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookName(bag, d) {
  if (d.empty || d.preview === true) return;
  const text = catalogText(bag.texts.itemName, d.itemType);
  if (text) pushTextLine(bag.out, String(text), d.cx, d.y, '#fff', { align: 'center' });
}

/**
 * @param {any} bag
 * @param {any} d
 * @param {string} raw
 * @returns {void}
 */
function notebookDescPage(bag, d, raw) {
  const widths = (bag.assets.rpt1 || []).map((/** @type {any} */ art) => art.width ?? art.w);
  const laid = layoutText(raw, {
    font: bag.font, width: d.w, maxLines: raw.length + 1, iconDrawWidths: widths,
  });
  pushTextPage(bag.out, laid.pages[0], d.x, d.y, '#fff', bag.assets.rpt1);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookDescText(bag, d) {
  let text;
  if (d.overview) text = catalogText(bag.texts.bagName, undefined);
  else if (d.itemType === null || d.itemType === undefined) text = catalogText(bag.texts.emptySlot, undefined);
  else text = catalogText(bag.texts.itemDsc, d.itemType);
  if (!text) return;
  if (!bag.nativeAlpha) {
    pushTextLine(bag.out, String(text).slice(0, 64), d.x, d.y, '#fff');
    return;
  }
  notebookDescPage(bag, d, String(text));
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookDescFrame(bag, d) {
  pushFillAlphaRect(bag.out, d, 150, [0, 0, 0]);
  pushStrokeRect(bag.out, d.x, d.y, d.w, d.h, 'rgb(170,170,170)');
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookPopupFrame(bag, d) {
  pushFillRect(bag.out, d.x, d.y, d.w, d.h, 'rgb(221,223,218)');
  pushStrokeRect(bag.out, d.x, d.y, d.w, d.h, '#000');
  const from = d.shadowFrom ?? 77;
  const to = d.shadowTo ?? 162;
  pushFillRect(bag.out, from, d.shadowY ?? 223, to - from + 1, 1, '#000');
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookPopupLabel(bag, d) {
  const label = catalogText(bag.texts.uiText, d.textId);
  const color = d.disabled ? 'rgb(117,117,117)' : '#000';
  if (label) pushTextLine(bag.out, String(label), d.cx, d.top, color, { align: 'center' });
  if (d.selected) notebookIcon(bag, 'rmgm', 3, d.cx, d.top + 11, 0x11);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookTransferRow(bag, d) {
  const entry = bag.assets.transferEntries?.[d.index] ?? null;
  const name = entry?.name ?? catalogText(bag.texts.profileName, d.profile) ?? '';
  const skill = entry?.skill ?? '';
  const color = bag.nativeAlpha && entry?.state === 2 ? 'rgb(206,52,33)' : 'rgb(65,65,65)';
  if (name) pushTextLine(bag.out, String(name), d.nameX, d.rowY, color);
  if (skill) pushTextLine(bag.out, String(skill), d.skillX, d.rowY, color);
  if (entry?.sexArt) pushAnchored(bag.out, entry.sexArt, 108, d.rowY + 5, 0x24);
  if (d.selected) notebookIcon(bag, 'rmgm', 3, 86, d.rowY + 10, 0x11);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookScrollbar(bag, d) {
  const total = Math.max(1, d.totalPages);
  const page = Math.min(total, Math.max(1, d.currentPage));
  const step = Math.floor(d.len / total);
  for (const [x0, y0, x1, y1] of arrowLines(null, 1, d.x + 2, d.y - 3)) {
    pushDrawLine(bag.out, x0, y0, x1, y1, 'rgb(75,75,75)');
  }
  for (const [x0, y0, x1, y1] of arrowLines(null, 2, d.x + 2, d.y + 15 + d.len)) {
    pushDrawLine(bag.out, x0, y0, x1, y1, 'rgb(75,75,75)');
  }
  pushFillRect(bag.out, d.x + 1, d.y + 7, 3, d.len, '#fff');
  pushFillRect(bag.out, d.x + 1, d.y + 7 + step * (page - 1), 3, step, 'rgb(80,80,80)');
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function notebookQuitRow(bag, d) {
  const label = catalogText(bag.texts.uiText, d.textId);
  if (label) pushTextLine(bag.out, String(label), d.x, d.y, '#000');
  if (d.selected) notebookIcon(bag, 'rmgm', 3, d.x, d.y + 10, 9);
}

/** @type {Readonly<Record<string, (bag: any, d: any) => void>>} */
const NOTEBOOK_HANDLERS = Object.freeze({
  'tab-icon': (bag, d) => notebookIcon(bag, 'rmni', d.child, d.x, d.y, d.anchor),
  'tab-marker': (bag, d) => notebookIcon(bag, 'rmgm', d.child, d.x, d.y, d.anchor),
  'tab-title': (bag, d) => notebookIcon(bag, 'rmnt', d.child, d.x, d.y, d.anchor),
  cancel: (bag, d) => notebookIcon(bag, 'rpt1', d.child, d.x, d.y, d.anchor),
  slot: (bag, d) => notebookIcon(bag, 'rmgm', d.child, d.x, d.y, d.anchor),
  'slot-icon': (bag, d) => pushAnchored(bag.out, bag.assets.rmi[d.itemType], d.cx, d.cy, d.anchor),
  'slot-marker': (bag, d) => notebookIcon(bag, 'rmgm', d.child, d.x, d.y, d.anchor),
  nameplate: (bag, d) => notebookIcon(bag, 'rmgm', d.child, d.x, d.y, d.anchor),
  name: notebookName,
  'desc-frame': notebookDescFrame,
  'desc-text': notebookDescText,
  'popup-frame': notebookPopupFrame,
  'popup-label': notebookPopupLabel,
  'transfer-row': notebookTransferRow,
  scrollbar: notebookScrollbar,
  'quit-row': notebookQuitRow,
});

/**
 * @param {any} bag
 * @returns {void}
 */
function pushNotebookBack(bag) {
  pushFillAlphaRect(bag.out, FULL_FRAME, 200, [0, 0, 0]);
  pushSpriteParts(bag.out, bag.assets.noteImages, bag.assets.noteParts, 82, 166, { label: 'native-menu paint' });
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function pushNotebookDraw(bag, d) {
  if (d.op === 'dimmer' || d.op === 'notebook') return;
  const back = d.op === 'tab-icon' || d.op === 'tab-marker' || d.op === 'tab-title';
  if (bag.part === 'back' && !back) return;
  if (bag.part === 'item' && back) return;
  const handler = NOTEBOOK_HANDLERS[d.op];
  if (handler) handler(bag, d);
}

/**
 * 6. Notebook menu (`paintNativeMenu` mirror). `catalogs` is the painter's
 * texts object (`itemName`/`itemDsc`/`bagName`/`emptySlot`/`uiText`/
 * `profileName`, functions or keyed maps); `extra` carries the painter
 * options `{ nativeAlpha, part }`. The shared `common-notice` draw is
 * skipped here exactly like the base painter: the host paints it last
 * via `commonNoticeToDrawList`.
 */
/**
 * @param {any} ops
 * @param {any} assets
 * @param {any} catalogs
 * @param {any} extra
 * @param {any} font
 * @returns {UiDrawList}
 */
export function notebookPlanToDrawList(ops, assets, catalogs, extra = {}, font = null) {
  if (!ops || !Array.isArray(ops.draws)) throw new TypeError('native-menu paint: ops required');
  validateNativeMenuAssets(ops, assets);
  const options = extra || {};
  const part = options.part ?? 'all';
  if (!['all', 'back', 'item'].includes(part)) throw new RangeError('native-menu paint: unknown part');
  const bag = {
    out: /** @type {any[]} */ ([]),
    assets,
    texts: catalogs ?? {},
    font,
    nativeAlpha: options.nativeAlpha === true,
    part,
  };
  if (part !== 'item') pushNotebookBack(bag);
  for (const d of ops.draws) pushNotebookDraw(bag, d);
  return frozenList('notebook', bag.out);
}

/**
 * @param {any} assets
 * @param {string} group
 * @param {number} child
 * @returns {any}
 */
function requireGameOverImage(assets, group, child) {
  const list = assets[group];
  if (!Array.isArray(list)) throw new Error(`native-gameover-render: image group ${group} missing`);
  const source = list[child];
  if (!source) throw new Error(`native-gameover-render: image ${group}[${child}] missing`);
  return source;
}

/**
 * @param {any[]} out
 * @param {any} op
 * @returns {void}
 */
function pushGameOverBars(out, op) {
  if (op.mode === 0) {
    const alpha = alphaByte(op.alpha ?? 1);
    pushFillAlphaRect(out, { x: 0, y: 0, w: 240, h: op.height }, alpha, [0, 0, 0]);
    pushFillAlphaRect(out, { x: 0, y: 400 - op.height, w: 240, h: op.height }, alpha, [0, 0, 0]);
    return;
  }
  pushFillRect(out, 0, 0, 240, op.height, '#000');
  pushFillRect(out, 0, 400 - op.height, 240, op.height, '#000');
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @returns {void}
 */
function pushGameOverOp(out, op, assets) {
  switch (op.op) {
    case 'reset-alpha':
      break;
    case 'fill':
      pushClear(out);
      break;
    case 'image':
      pushAnchored(
        out, requireGameOverImage(assets, op.group, op.child),
        op.x, op.y, op.anchor, { alpha: alphaByte(op.alpha ?? 1), nativeAlpha: op.nativeAlpha === true },
      );
      break;
    case 'sprite': {
      const list = assets[op.group];
      if (!Array.isArray(list)) throw new Error(`native-gameover-render: image group ${op.group} missing`);
      pushSpriteParts(out, list, op.parts, op.x, op.y, { alpha: alphaByte(op.alpha ?? 1), label: 'native-gameover-render' });
      break;
    }
    case 'fill-white':
      pushFillAlphaRect(out, FULL_FRAME, alphaByte(op.alpha), [255, 255, 255]);
      break;
    case 'fill-rgb':
      pushFillAlphaRect(out, FULL_FRAME, alphaByte(op.alpha), [op.r, op.g, op.b]);
      break;
    case 'cover':
      pushFillRect(out, op.x, op.y, op.w, op.h, '#000');
      break;
    case 'bars':
      pushGameOverBars(out, op);
      break;
    default:
      throw new Error(`native-gameover-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * 7. Game-over plan. Text/font is not used on this path (as in the painter).
 * @param {any} plan
 * @param {any} assets
 * @param {any} font
 * @returns {UiDrawList}
 */
export function gameOverPlanToDrawList(plan, assets, font = null) {
  void font;
  if (!assets || typeof assets !== 'object') throw new TypeError('native-gameover-render: assets required');
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-gameover-render: plan with ops required');
  /** @type {any[]} */ const out = [];
  for (const op of plan.ops) pushGameOverOp(out, op, assets);
  return frozenList('game-over', out);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} font
 * @returns {void}
 */
function pushCreditsText(out, op, font) {
  if (typeof op.text !== 'string') throw new TypeError('native-credits-render: text op needs a string');
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError('native-credits-render: text width must be >= 1');
  }
  const laid = layoutCreditsPlainText(op.text, { font, width: op.width });
  if (laid.lines.length > (op.maxLines ?? 1000)) {
    throw new Error('native-credits-render: credits text overflows its frame; refusing to truncate');
  }
  const originX = op.x - (op.width >> 1);
  laid.lines.forEach((/** @type {any} */ line, /** @type {any} */ li) => {
    if (line.items.length === 0) return;
    const off = line.width >= op.width ? 0 : ((op.width - line.width) >> 1);
    out.push(Object.freeze({
      op: 'glyphs',
      items: line.items,
      x: originX + off,
      y: op.y + li * LINE_HEIGHT,
      color: op.color || '#fff',
    }));
  });
}

/**
 * @param {any[]} out
 * @param {any} op
 * @returns {void}
 */
function pushCreditsBand(out, op) {
  if (!Number.isInteger(op.x) || !Number.isInteger(op.y)
    || !Number.isInteger(op.w) || !Number.isInteger(op.h)) {
    throw new TypeError('native-credits-render: band rect must be integers');
  }
  pushFillAlphaRect(out, op, alphaByte(op.alpha), [0, 0, 0]);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} font
 * @returns {void}
 */
function pushCreditsOp(out, op, font) {
  switch (op.op) {
    case 'fill':
      pushClear(out);
      break;
    case 'text':
      pushCreditsText(out, op, font);
      break;
    case 'band':
      pushCreditsBand(out, op);
      break;
    case 'fade-black':
      pushFillAlphaRect(out, FULL_FRAME, alphaByte(op.alpha), [0, 0, 0]);
      break;
    default:
      throw new Error(`native-credits-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * 8. Credits plan: clear, plain-H2 glyph lines, 8 bands in plan order, phase-2 fade.
 * @param {any} plan
 * @param {any} font
 * @returns {UiDrawList}
 */
export function creditsPlanToDrawList(plan, font = null) {
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-credits-render: plan with ops required');
  const textOp = plan.ops.find((/** @type {any} */ op) => op.op === 'text');
  if (!textOp) throw new TypeError('native-credits-render: credits plan needs a text op');
  /** @type {any[]} */ const out = [];
  for (const op of plan.ops) pushCreditsOp(out, op, font);
  return frozenList('credits', out);
}

/**
 * @param {string} ch
 * @returns {number}
 */
function h2Advance(ch) {
  const code = ch.codePointAt(0) ?? -1;
  return Number.isInteger(code) && code >= 32 && code <= 126 ? 7 : 11;
}

/** HF_GetWidth2 measured row width: starts at 1, full advances, stops at width. */
/**
 * @param {string[]} raw
 * @param {number} start
 * @param {number} width
 * @returns {number}
 */
function measuredH2Width(raw, start, width) {
  let measured = 1;
  for (let i = start; i < raw.length && raw[i] !== ';'; i += 1) {
    const next = measured + h2Advance(raw[i]);
    if (next > width) return measured;
    measured = next;
  }
  return measured === 1 ? 0 : measured;
}

/**
 * Replica of the network painter's unexported centered-H2 row splitter:
 * `;` breaks, leading spaces skipped for drawing, occupied-extent wrap
 * (ASCII extent 6 / Korean extent 10), HF measured width per row.
 */
/**
 * @param {any} text
 * @param {number} width
 * @returns {Array<{ text: string, width: number }>}
 */
function centeredH2Rows(text, width) {
  const raw = [...String(text)];
  /** @type {Array<{ text: string, width: number }>} */ const rows = [];
  let start = 0;
  let line = '';
  let pen = 0;
  const finish = () => rows.push({ text: line, width: measuredH2Width(raw, start, width) });
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === ';') {
      finish();
      start = i + 1;
      line = '';
      pen = 0;
      continue;
    }
    const advance = h2Advance(ch);
    const extent = advance === 7 ? 6 : 10;
    if (pen === 0 && ch === ' ') continue;
    if (pen > 0 && pen + extent > width) {
      finish();
      start = i;
      line = '';
      pen = 0;
      if (ch === ' ') continue;
    }
    line += ch;
    pen += advance;
  }
  finish();
  return rows;
}

/**
 * @param {any} assets
 * @returns {any}
 */
function requireNetworkImages(assets) {
  const rcnoImages = assets.rcnoImages ?? assets.rcno;
  if (!rcnoImages) throw new Error('native-network-render: image group rcno missing');
  if (!Array.isArray(assets.rmmt)) throw new Error('native-network-render: image group rmmt missing');
  if (!Array.isArray(assets.rmgm)) throw new Error('native-network-render: image group rmgm missing');
  return rcnoImages;
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} plan
 * @returns {void}
 */
function pushNetworkText(out, op, plan) {
  if (typeof op.text !== 'string' || op.text.length === 0) {
    throw new TypeError('native-network-render: text op needs a string');
  }
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError('native-network-render: text width must be >= 1');
  }
  if (op.align !== 'center' && op.align !== 'left') {
    throw new RangeError('native-network-render: text align must be left or center');
  }
  if (plan.rawCursorH2 && op.align === 'center') {
    centeredH2Rows(op.text, op.width).forEach((line, row) => {
      pushTextLine(out, line.text, op.x - (line.width >> 1), op.y + LINE_HEIGHT * row, op.color || '#fff');
    });
    return;
  }
  splitAndWrapH2(op.text, op.width).forEach((/** @type {any} */ line, /** @type {any} */ row) => {
    pushTextLine(out, line, op.x, op.y + LINE_HEIGHT * row, op.color || '#fff', { align: op.align || 'center' });
  });
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @returns {void}
 */
function pushNetworkIcon(out, op, assets) {
  let list;
  if (op.group === 'rmmt') list = assets.rmmt;
  else if (op.group === 'rmgm') list = assets.rmgm;
  else throw new Error(`native-network-render: unknown icon group ${String(op.group)}`);
  const source = list[op.child];
  if (!source) throw new Error(`native-network-render: image ${op.group}[${op.child}] missing`);
  pushAnchored(out, source, op.x, op.y, op.anchor);
}

/**
 * @param {any[]} out
 * @param {any} op
 * @param {any} assets
 * @param {any} plan
 * @param {any} rcnoImages
 * @returns {void}
 */
function pushNetworkOp(out, op, assets, plan, rcnoImages) {
  switch (op.op) {
    case 'fill':
      pushClear(out);
      break;
    case 'fill-rect':
      pushFillRect(out, op.x, op.y, op.w, op.h, op.color);
      break;
    case 'sprite':
      if (!Array.isArray(op.parts) || op.parts.length === 0) {
        throw new Error('native-network-render: sprite op without resolved parts');
      }
      pushSpriteParts(out, rcnoImages, op.parts, op.x, op.y, { alpha: alphaByte(op.alpha ?? 1), label: 'native-network-render' });
      break;
    case 'icon':
      pushNetworkIcon(out, op, assets);
      break;
    case 'text':
    case 'adapter-note':
      pushNetworkText(out, op, plan);
      break;
    case 'touch-zone':
      break;
    default:
      throw new Error(`native-network-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * 9. Network menu plan; `touch-zone` ops are non-drawing metadata and emit nothing.
 * @param {any} plan
 * @param {any} assets
 * @param {any} font
 * @returns {UiDrawList}
 */
export function networkPlanToDrawList(plan, assets, font = null) {
  void font;
  if (!assets || typeof assets !== 'object') throw new TypeError('native-network-render: assets required');
  if (!plan || plan.kind !== 'network-menu' || !Array.isArray(plan.ops)) {
    throw new TypeError('native-network-render: network-menu plan required');
  }
  const rcnoImages = requireNetworkImages(assets);
  /** @type {any[]} */ const out = [];
  for (const op of plan.ops) pushNetworkOp(out, op, assets, plan, rcnoImages);
  return frozenList('network-menu', out);
}
