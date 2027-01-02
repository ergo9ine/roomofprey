// @ts-check

/** Title-menu plan converter. */
/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

import { layoutText } from '../../../../../platform/classic/text.js';
import {
  frozenList,
  pushClear,
  pushAnchored,
  pushSpriteParts,
  pushFillAlphaRect,
  pushFillRect,
  pushStrokeRect,
  pushTextLine,
  pushTextPage,
  alphaByte,
} from './shared.js';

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
