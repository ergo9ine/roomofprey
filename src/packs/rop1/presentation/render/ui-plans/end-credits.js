// @ts-check

/** Game-over and credits plan converters. */
/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

import { layoutCreditsPlainText } from '../native-credits.js';
import {
  frozenList,
  pushClear,
  pushAnchored,
  pushSpriteParts,
  pushFillAlphaRect,
  pushFillRect,
  alphaByte,
  FULL_FRAME,
  LINE_HEIGHT,
} from './shared.js';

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
