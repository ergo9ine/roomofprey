// @ts-check

/** Shared helpers for secondary-menu plans (policy, zones, frames, scrollbars). */

import {
  COLOR_SCROLLBAR_THUMB,
  COLOR_SCROLLBAR_TRACK,
  DSCR_FRAME,
  KEYWORD_PER_PAGE,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  arrowLines,
  cancelGlyphOf,
  cancelZoneOf,
  keywordCellTouchZone,
  keywordCellZone,
  scrollBarPlan,
} from '../../ui/native-secondary-menu.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { getKeywordSubject } from '../../../../../resources/catalogs.js';

const COLOR_DESCRIPTION_NATIVE_GRAY = Object.freeze({ r: 74, g: 74, b: 74 });

/**
 * @param {any} context
 * @returns {any}
 */
export function planPolicy(context) {
  return context?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * ROP1-B36 native scan: HF_DrawTextAnchorH3 0x47b9c..0x47c38 starts the
 * colour pre-scan at body index 1 only while the event flag 0x829d1 is set,
 * so row18's length byte 0x24 executes HF_GetColorBy 0x476e8 as gray 0x4a49.
 * The approved port scans from the text start and renders every description
 * white; strict-original restores the native gray row18 frame.
 * @param {any} detail
 * @param {any} context
 * @param {any} policy
 * @returns {any}
 */
export function characterDescriptionColor(detail, context, policy) {
  const nativeGray = (context?.packId ?? 1) === 1
    && detail.row === 18 && context?.checkColorPrv === true;
  if (!policy.isEnabled('ROP1-B36')) {
    return nativeGray ? { ...COLOR_DESCRIPTION_NATIVE_GRAY } : { r: 255, g: 255, b: 255 };
  }
  if (nativeGray) {
    policy.patchFired({
      id: 'ROP1-B36',
      site: 'secondaryMenu.charDetail.description',
      detail: { row: detail.row },
    });
  }
  return { r: 255, g: 255, b: 255 };
}

/**
 * @param {any} context
 * @param {any} policy
 * @returns {boolean}
 */
export function keywordCategoryArrowsEnabled(context, policy) {
  if (context?.packId !== 1 || !policy.isEnabled('ROP1-B211')) return false;
  policy.patchFired({ id: 'ROP1-B211', site: 'secondaryMenu.keyword.categoryArrows' });
  return true;
}

/**
 * @param {any} state
 * @param {any} cell
 * @param {any} keywordStates
 * @param {any} badge
 * @param {any} mark
 * @returns {any}
 */
export function keywordCellUnionZone(state, cell, keywordStates, badge, mark) {
  const base = keywordCellZone(cell);
  let left = base.x, top = base.y;
  let right = base.x + base.w, bottom = base.y + base.h;
  const listIndex = (state?.page ?? 0) * KEYWORD_PER_PAGE + cell;
  if (mark && listIndex === state?.selectedIndex && state?.focus === 'grid') {
    left = Math.min(left, base.x - 4);
    top = Math.min(top, base.y - 4);
    right = Math.max(right, base.x + 5);
    bottom = Math.max(bottom, base.y + 5);
  }
  const id = state?.enabledIds?.[listIndex];
  if (badge && keywordStates && keywordStates[id] === 2) {
    left = Math.min(left, base.x - 2);
    right = Math.max(right, base.x + 15);
    bottom = Math.max(bottom, base.y + 15);
  }
  return Object.freeze({ x: left, y: top, w: right - left, h: bottom - top });
}

/**
 * ROP1-B212 (NEW badge union) and ROP1-B219 (selected mark union) stay independent.
 * @param {any} state
 * @param {any} cell
 * @param {any} keywordStates
 * @param {any} context
 * @param {any} policy
 * @returns {any}
 */
export function keywordCellTarget(state, cell, keywordStates, context, policy) {
  if (context?.packId !== 1) return keywordCellZone(cell);
  const badge = policy.isEnabled('ROP1-B212');
  const mark = policy.isEnabled('ROP1-B219');
  const listIndex = (state?.page ?? 0) * KEYWORD_PER_PAGE + cell;
  const id = state?.enabledIds?.[listIndex];
  if (badge && keywordStates?.[id] === 2) {
    policy.patchFired({
      id: 'ROP1-B212',
      site: 'secondaryMenu.keyword.cellBadge',
      detail: { cell, id },
    });
  }
  if (mark && listIndex === state?.selectedIndex && state?.focus === 'grid') {
    policy.patchFired({
      id: 'ROP1-B219',
      site: 'secondaryMenu.keyword.cellMark',
      detail: { cell },
    });
  }
  if (badge && mark) return keywordCellTouchZone(state, cell, keywordStates);
  return keywordCellUnionZone(state, cell, keywordStates, badge, mark);
}

/**
 * @param {any} context
 * @param {any} policy
 * @returns {boolean}
 */
export function keywordPageBarEnabled(context, policy) {
  if (context?.packId !== 1 || !policy.isEnabled('ROP1-B214')) return false;
  policy.patchFired({ id: 'ROP1-B214', site: 'secondaryMenu.keyword.pageBar' });
  return true;
}

/**
 * ROP1-B274 masks a state-1 keyword subject; B338 keeps the shared subject source.
 * @param {any} state
 * @param {any} context
 * @param {any} keywordStates
 * @param {any} catalogs
 * @param {any} policy
 * @returns {string}
 */
export function keywordDescriptionText(state, context, keywordStates, catalogs, policy) {
  const id = state.enabledIds[state.selectedIndex];
  if (context?.packId !== 1) return catalogs.groups['6'].rows[id].subject;
  if (keywordStates[id] === 1 && policy.isEnabled('ROP1-B274')) {
    policy.patchFired({
      id: 'ROP1-B274',
      site: 'secondaryMenu.keyword.subjectMask',
      detail: { id },
    });
    return catalogs.rtgm.entries[20].text;
  }
  return getKeywordSubject(catalogs, id);
}

/**
 * @param {any} kind
 * @param {any} state
 * @param {any} ops
 * @param {any} extra
 * @returns {any}
 */
export function freezePlan(kind, state, ops, extra = {}) {
  return Object.freeze({
    kind,
    ownerId: state?.ownerId ?? null,
    ownerRevision: state?.ownerRevision ?? 0,
    ops: Object.freeze(ops.map(/** @type {(op: any) => any} */ ((op) => Object.freeze(op)))),
    ...extra,
  });
}

/**
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any[]}
 */
export function cancelOps(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  const glyph = cancelGlyphOf(lcdW, lcdH);
  const zone = cancelZoneOf(lcdW, lcdH);
  return [
    { op: 'image', art: glyph.image, child: glyph.child, x: glyph.x, y: glyph.y, anchor: glyph.anchor },
    { op: 'touch-zone', ...zone, action: 'cancel' },
  ];
}

/**
 * @returns {any[]}
 */
export function dscrFrameOps() {
  return [
    {
      op: 'fill', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h,
      color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255,
    },
    { op: 'border', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h, color: { r: 170, g: 170, b: 170 } },
  ];
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} totalPages
 * @param {any} currentPage
 * @param {any} length
 * @returns {any[]}
 */
export function scrollBarOps(x, y, totalPages, currentPage, length) {
  const plan = scrollBarPlan(x, y, totalPages, currentPage, length);
  return [
    { op: 'lines', segments: arrowLines(plan.upArrow.direction, plan.upArrow.x, plan.upArrow.y), color: { r: 75, g: 75, b: 75 } },
    { op: 'lines', segments: arrowLines(plan.downArrow.direction, plan.downArrow.x, plan.downArrow.y), color: { r: 75, g: 75, b: 75 } },
    {
      op: 'fill', x: plan.track.x, y: plan.track.y, w: plan.track.w, h: plan.track.h,
      color: { ...COLOR_SCROLLBAR_TRACK }, alpha: 1,
    },
    {
      op: 'fill', x: plan.thumb.x, y: plan.thumb.y, w: plan.thumb.w, h: plan.thumb.h,
      color: { ...COLOR_SCROLLBAR_THUMB }, alpha: 1,
    },
    { op: 'scrollbar', ...plan },
  ];
}
