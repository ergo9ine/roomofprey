// @ts-check

/** Startup-splash, choice, common-notice, and acquisition converters. */
/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

import {
  buildStartupSplashPlan,
  splashChildTopLeft,
  validateStartupSplashDecoded,
} from '../native-startup-splash.js';
import { validateNativeChoiceAssets } from '../native-choice.js';
import { commonNoticePenX } from '../native-common-notice.js';
import { validateAcquisitionAssets } from '../native-acquisition.js';
import {
  frozenList,
  pushBlit,
  pushFillRect,
  pushFillAlphaRect,
  pushStrokeRect,
  pushTextLine,
  pushAnchored,
  cssRgb,
  LINE_HEIGHT,
} from './shared.js';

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
