// @ts-check

/** Network-menu plan converter (centered H2 rows). */
/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

import { splitAndWrapH2 } from '../native-network-menu.js';
import {
  frozenList,
  pushTextLine,
  pushAnchored,
  pushSpriteParts,
  pushFillRect,
  pushClear,
  alphaByte,
  LINE_HEIGHT,
} from './shared.js';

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
