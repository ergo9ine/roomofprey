// @ts-check

/** Notebook-menu plan converter. */
/**
 * @typedef {object} UiDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

import { layoutText } from '../../../../../platform/classic/text.js';
import { arrowLines, validateNativeMenuAssets } from '../native-menu.js';
import {
  frozenList,
  pushAnchored,
  pushTextLine,
  pushTextPage,
  pushFillAlphaRect,
  pushFillRect,
  pushStrokeRect,
  pushDrawLine,
  pushSpriteParts,
  catalogText,
  FULL_FRAME,
} from './shared.js';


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
