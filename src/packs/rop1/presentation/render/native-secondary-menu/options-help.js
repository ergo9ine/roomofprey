// @ts-check

/** Options, quit-menu, and help plans. */

import {
  COLOR_HELP_BODY,
  COLOR_HELP_GREEN_BODY,
  COLOR_SELECTED_VALUE,
  COLOR_UNSELECTED,
  helpGeometryOf,
  HELP_LINE_HEIGHT,
  HELP_WIDTH,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  arrowLines,
  helpDefaultColor,
  helpPageLines,
  helpTitleBar,
  isHelpGreenTopic,
  nativeTextWidth,
  optionGeometryOf,
  optionLabelPair,
  optionRowZone,
  optionSelectedLeft,
  QUIT_ROW_PITCH,
} from '../../ui/native-secondary-menu.js';
import { freezePlan, cancelOps, scrollBarOps } from './shared.js';

// ---------------------------------------------------------------------------
// Options plans
// ---------------------------------------------------------------------------

/**
 * One options row value op: lr-select for rows 0..2/4, step-bars for row 3.
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushOptionValueOp(ops, bag) {
  if (bag.row <= 2 || bag.row === 4) {
    const pair = optionLabelPair(bag.row, bag.rtcmTexts);
    const selectedIsLeft = optionSelectedLeft(bag.row, bag.valuesRow);
    ops.push({
      op: 'lr-select',
      row: bag.row,
      left: { text: pair.left, x: bag.g.separatorX - 5 - bag.widthOf(pair.left), selected: selectedIsLeft },
      slash: { text: '/', x: bag.g.separatorX },
      right: { text: pair.right, x: bag.g.separatorX + 5 + bag.widthOf('/'), selected: !selectedIsLeft },
      y: bag.rowY,
      selectedColor: { ...COLOR_SELECTED_VALUE },
      dimColor: { ...COLOR_UNSELECTED },
    });
    return;
  }
  const bars = [];
  for (let i = 0; i < 5; i++) {
    bars.push(Object.freeze({
      x: bag.g.barStartX + 9 * i, y: bag.rowY + 5 - i, w: 4, h: 3 + i,
      filled: i < bag.valuesRow + 1,
    }));
  }
  ops.push({ op: 'step-bars', row: bag.row, y: bag.rowY, bars: Object.freeze(bars) });
}

/**
 * Five rows at phase geometry. `rtcmTexts` supplies exact labels;
 * `measure(text)` overrides the default verified native widths
 * (ASCII 7 / Korean 11) for the drawLRSelect placement. Native
 * `drawLRSelect@0x5a9a8`: the fixed left label ends at
 * `separatorX-5`, the `/` literal (0x6e228) sits at separatorX, and
 * the fixed right label starts at `separatorX+5+width('/')`.
 * Labels are FIXED (left always ON/기본, right always OFF/단어);
 * only the selected side follows the value.
 * @param {any} state
 * @param {any} rtcmTexts
 * @param {any} measure
 * @param {any} input
 * @returns {any}
 */
export function optionsPlan(state, rtcmTexts, measure = null, { lcdW = null, lcdH = null, packId = null } = {}) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('native-secondary-render: options-menu required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 15) throw new TypeError('native-secondary-render: rtcmTexts required');
  const widthOf = typeof measure === 'function' ? measure : nativeTextWidth;
  const w = lcdW ?? state.lcdW ?? LOGICAL_WIDTH;
  const h = lcdH ?? state.lcdH ?? LOGICAL_HEIGHT;
  const g = optionGeometryOf(state.phase, w, h);
  /** @type {any[]} */
  const ops = [];
  const labelIds = [0, 1, 2, 3, 5];
  for (let row = 0; row < 5; row++) {
    const rowY = g.baseY + 24 * row;
    ops.push({
      op: 'text', text: rtcmTexts[labelIds[row]], x: g.labelX, y: rowY,
      color: { r: 0, g: 0, b: 0 }, align: 'left',
    });
    pushOptionValueOp(ops, { row, rowY, g, valuesRow: state.values[row], widthOf, rtcmTexts });
    if (row === state.selectedRow) {
      ops.push({ op: 'image', art: 'p/RMGM', child: 3, x: g.markerX, y: rowY + 10, anchor: 0x11 });
    }
    // Approved ROP1-B220 (S05-T13): Pack 1 declares the 18-row underline union.
    ops.push({ op: 'touch-zone', ...optionRowZone(state.phase, row, w, h, packId), action: row === state.selectedRow ? 'cycle-right' : 'select', row });
  }
  ops.push(...cancelOps(w, h));
  return freezePlan('options-menu', state, ops, { phase: state.phase, selectedRow: state.selectedRow });
}

// ---------------------------------------------------------------------------
// QuitMenu plans
// ---------------------------------------------------------------------------

/**
 * Four native rows at x67, y120+20i with the exact RTGM0..3 labels.
 * The selected row carries the p/RMGM[3] underline at (67, rowY+10)
 * anchor 9. `rtcmTexts` supplies the exact labels (injected so the
 * painter never fabricates them).
 * @param {any} state
 * @param {any} rtcmTexts
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function quitMenuPlan(state, rtcmTexts, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'quit-menu') throw new TypeError('native-secondary-render: quit-menu required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 4) throw new TypeError('native-secondary-render: rtcmTexts required');
  /** @type {any[]} */
  const ops = [];
  const baseRowY = (h >> 1) - 80;
  for (const entry of state.rows ?? []) {
    const rowY = baseRowY + entry.index * QUIT_ROW_PITCH;
    const selected = entry.index === state.selectedIndex;
    ops.push({
      op: 'text', text: rtcmTexts[entry.textId], x: entry.origin.x, y: rowY,
      color: { r: 0, g: 0, b: 0 }, align: 'left',
    });
    if (selected) {
      ops.push({
        op: 'image', art: 'p/RMGM', child: 3,
        x: entry.origin.x, y: rowY + 10, anchor: 9,
      });
    }
    ops.push({ op: 'touch-zone', x: entry.zone.x, y: rowY, w: entry.zone.w, h: entry.zone.h, action: selected ? 'confirm' : 'select', row: entry.index });
  }
  ops.push(...cancelOps(w, h));
  return freezePlan('quit-menu', state, ops, { selectedIndex: state.selectedIndex });
}

// ---------------------------------------------------------------------------
// Help plans
// ---------------------------------------------------------------------------

/**
 * Full help composition at 240x400 for the phase (title/bar/body/scroll).
 * @param {any} state
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function helpPlan(state, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('native-secondary-render: help-menu required');
  const geo = helpGeometryOf(state.phase, w, h);
  if (!geo) throw new RangeError('native-secondary-render: bad help phase');
  /** @type {any[]} */
  const ops = [];
  ops.push({
    op: 'text', text: state.title, x: geo.title.x, y: geo.title.y,
    color: { ...COLOR_HELP_BODY }, align: 'center',
  });
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  ops.push({ op: 'fill', x: bar.track.x, y: bar.track.y, w: bar.track.w, h: bar.track.h, color: { r: 255, g: 255, b: 255 }, alpha: 1 });
  for (const seg of bar.segments) {
    ops.push({
      op: 'fill', x: seg.x, y: seg.y, w: seg.w, h: seg.h,
      color: seg.topic === state.topic ? { r: 255, g: 0, b: 0 } : { r: 200, g: 200, b: 200 }, alpha: 1,
    });
  }
  ops.push({ op: 'lines', segments: arrowLines(bar.leftArrow.direction, bar.leftArrow.x, bar.leftArrow.y), color: { ...COLOR_HELP_BODY } });
  ops.push({ op: 'lines', segments: arrowLines(bar.rightArrow.direction, bar.rightArrow.x, bar.rightArrow.y), color: { ...COLOR_HELP_BODY } });
  ops.push({ op: 'touch-zone', ...bar.leftZone, action: 'topic-left' });
  ops.push({ op: 'touch-zone', ...bar.rightZone, action: 'topic-right' });
  if (isHelpGreenTopic(state.topic)) {
    const bx = geo.body.x;
    const baseY = geo.title.y;
    ops.push({
      op: 'fill', x: bx - 14, y: baseY + 24, w: 124, h: 96,
      color: { r: 0, g: 144, b: 0 }, alpha: 1,
    });
    ops.push({
      op: 'border', x: bx - 14, y: baseY + 24, w: 124, h: 96,
      color: { r: 255, g: 255, b: 255 },
    });
    ops.push({ op: 'border', x: bx - 7, y: baseY + 27, w: 104, h: 92, color: { r: 0, g: 0, b: 0 } });
    for (const dy of [41, 56, 71, 86, 101]) {
      ops.push({ op: 'line', x1: bx - 7, y1: baseY + dy, x2: bx + 96, y2: baseY + dy, color: { r: 0, g: 0, b: 0 } });
    }
  }
  // The selected raw printable span reflowed at page-local y0; the
  // painter draws every item through text/drawIcon (never a silent
  // lineCount). Ordinary topics parse no icons; topic 1 keeps image
  // parsing; ink defaults to the topic body color with inline controls.
  const lines = helpPageLines(state.bodyText, state.page - 1, /** @type {any} */ ({
    iconsEnabled: state.topic === 1,
    defaultColor: helpDefaultColor(state.topic),
  }));
  ops.push({
    op: 'body-lines', x: geo.body.x, y: geo.body.y, width: HELP_WIDTH, lineHeight: HELP_LINE_HEIGHT,
    page: state.page, pageCount: state.pageCount,
    color: isHelpGreenTopic(state.topic) ? { ...COLOR_HELP_GREEN_BODY } : { ...COLOR_HELP_BODY },
    lineCount: lines.length,
    lines: Object.freeze(lines.map(/** @type {(line: any) => any} */ ((line) => Object.freeze({
      ...line,
      items: Object.freeze(line.items.map(/** @type {(it: any) => any} */ ((it) => Object.freeze({ ...it })))),
    })))),
  });
  if (state.pageCount > 1) {
    ops.push(...scrollBarOps(geo.scrollbar.x, geo.scrollbar.y, state.pageCount, state.page, geo.scrollbar.length));
  }
  if (state.phase === 'nogame' && state.topic === 5 && state.page === state.pageCount) {
    ops.push({
      op: 'text', text: 'v.1.0.0', x: w >> 1, y: (h >> 1) + 50,
      color: { ...COLOR_HELP_BODY }, align: 'center',
    });
  }
  ops.push(...cancelOps(w, h));
  return freezePlan('help-menu', state, ops, {
    topic: state.topic, page: state.page, pageCount: state.pageCount, phase: state.phase,
  });
}
