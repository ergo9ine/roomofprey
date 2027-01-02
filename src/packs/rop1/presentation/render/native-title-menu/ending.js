// @ts-check

/** Delete-notice and ending grid/detail plans plus delete-popup paint. */

import { directionParts } from '../../../../../resources/sprites.js';
import { getRtcm } from '../../../../../resources/native-menu-text.js';
import { ENDING_GRID, endingCellOrigin } from '../../ui/native-title-menu.js';
import {
  NOTEBOOK_ENDING,
  HEADING_ENDING,
  COLORS,
  ENDING_DETAIL,
  ENDING_FOOTER,
  BACKDROP_DIM_ALPHA,
  CANCEL_GLYPH,
  DELETE_POPUP_FRAME,
  DELETE_POPUP_TEXT,
  DELETE_POPUP_FILL,
  requireSpriteEntry,
  titlePolicy,
  planHeader,
} from './shared.js';
import { confirmationPlan } from './plans.js';

/**
 * Title-owned common-notice frame painter (`drawPopupFrame` 0x51a08).
 * Title-local helper: root owns the generic/acquisition notice
 * rendering and may consolidate this with its common notice helper
 * during final merge. Uses the renderer's 2d context directly, in the
 * same pixel conventions as the `box` op in `paintMenuPlan` below.
 * @param {any} renderer
 * @param {any} op
 * @returns {string}
 */
export function paintTitleDeletePopup(renderer, op) {
  if (!renderer || !renderer.ctx || typeof renderer.ctx.fillRect !== 'function') {
    throw new TypeError('native-title-render: title-delete-popup needs a renderer with a 2d context');
  }
  const frame = op && typeof op === 'object'
    ? { x: op.x, y: op.y, w: op.w, h: op.h }
    : { ...DELETE_POPUP_FRAME };
  for (const [key, value] of Object.entries(frame)) {
    if (!Number.isFinite(value)) {
      throw new TypeError(`native-title-render: title-delete-popup frame ${key} must be finite`);
    }
  }
  const ctx = renderer.ctx;
  const [r, g, b] = DELETE_POPUP_FILL;
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(frame.x + 0.5, frame.y + 0.5, frame.w - 1, frame.h - 1);
  // Extra black bottom line (x+1,y+h)..(x+w-2,y+h).
  ctx.fillStyle = '#000';
  ctx.fillRect(frame.x + 1, frame.y + frame.h, frame.w - 2, 1);
  return 'painted';
}

/**
 * Pure deletion-acknowledgement plan. Renders the RETAINED fresh
 * confirmation background/content first (the existing `NewGameSub`
 * surface, including its frozen preview of the just-deleted record),
 * then the small native popup last (`drawPopupMsg` order): the exact
 * 80x27 frame plus the RTCM14 bitmap message. No invented visible
 * 확인 row, underline, replacement notebook heading, or separate modal
 * screen: acknowledgement is any next key or game-frame touch.
 * `adapters` is `{ loadText(id), preview }` with the retained frozen
 * preview of the deleted record.
 * @param {any} state
 * @param {any} sprites
 * @param {any} adapters
 * @returns {any}
 */
export function deleteNoticePlan(state, sprites, adapters = {}) {
  if (!state || state.view !== 'delete-notice' || !state.confirm || state.confirm.kind !== 'delete-notice') {
    throw new TypeError('native-title-render: deleteNoticePlan needs a delete-notice state');
  }
  const text = state.confirm.text;
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('native-title-render: delete-notice text must be a non-empty string');
  }
  requireSpriteEntry(sprites?.rcno, 's/RCNO');
  const { loadText = null, preview = null } = adapters;
  const retained = {
    ...state,
    view: 'confirm',
    confirm: { kind: 'fresh', maxSel: 1, sel: 0, hasFile: true },
  };
  const base = confirmationPlan(retained, sprites, {
    loadText, preview, patchPolicy: titlePolicy(state, adapters),
  });
  const ops = [
    ...base.ops,
    { op: 'title-delete-popup', ...DELETE_POPUP_FRAME },
    {
      op: 'text', textId: 'rtcm:14', text,
      x: DELETE_POPUP_TEXT.x, y: DELETE_POPUP_TEXT.y,
      width: DELETE_POPUP_TEXT.width, color: COLORS.black, align: 'center',
    },
  ];
  return Object.freeze({
    view: 'delete-notice',
    owner: base.owner,
    revision: base.revision,
    generation: base.generation,
    ops: Object.freeze(ops),
  });
}

/**
 * Pure ending-grid plan. `grid` is a `describeEndingGrid` model;
 * locked cells never carry title/outline/details in the plan.
 * @param {any} state
 * @param {any} sprites
 * @param {any} grid
 * @returns {any}
 */
export function endingGridPlan(state, sprites, grid) {
  if (!state || state.view !== 'endings') throw new TypeError('native-title-render: endingGridPlan needs an endings state');
  const header = planHeader(state);
  const ops = endingGridOps(sprites, grid);
  return Object.freeze({ view: 'endings', ...header, ops: Object.freeze(ops) });
}

/**
 * Pure ending-detail plan: the preserved grid beneath plus the single
 * upper overlay (frame (10,10,220,304), body at (29,29) width177).
 * `detail` is a `describeEndingDetail` model carrying the exact RDI1
 * description; opening it never writes a switch/read/unlock bit and
 * any-touch/OK/back returns to the same grid selection.
 * @param {any} state
 * @param {any} sprites
 * @param {any} grid
 * @param {any} detail
 * @returns {any}
 */
export function endingDetailPlan(state, sprites, grid, detail) {
  if (!state || state.view !== 'ending-detail') {
    throw new TypeError('native-title-render: endingDetailPlan needs an ending-detail state');
  }
  if (!detail || typeof detail.dsc !== 'string' || detail.dsc.length === 0) {
    throw new TypeError('native-title-render: endingDetailPlan needs exact detail description text');
  }
  const header = planHeader(state);
  const ops = endingGridOps(sprites, grid);
  ops.push({
    op: 'box', x: ENDING_DETAIL.frame.x, y: ENDING_DETAIL.frame.y,
    w: ENDING_DETAIL.frame.w, h: ENDING_DETAIL.frame.h,
    fillAlpha: BACKDROP_DIM_ALPHA, border: COLORS.footerOutline,
  });
  ops.push({
    op: 'text', textId: `ending:dsc:${detail.id}`, text: detail.dsc,
    x: ENDING_DETAIL.body.x, y: ENDING_DETAIL.body.y,
    width: ENDING_DETAIL.body.width, maxLines: 32, color: COLORS.white, align: 'left',
  });
  return Object.freeze({ view: 'ending-detail', ...header, ops: Object.freeze(ops) });
}

/**
 * @param {any} sprites
 * @param {any} grid
 * @returns {any[]}
 */
function endingGridOps(sprites, grid) {
  const rcno = requireSpriteEntry(sprites?.rcno, 's/RCNO');
  if (!grid || !Array.isArray(grid.cells) || grid.cells.length !== ENDING_GRID.count) {
    throw new TypeError('native-title-render: ending grid ops need a describeEndingGrid model');
  }
  /** @type {any[]} */
  const ops = [
    { op: 'fill' },
    {
      op: 'sprite', group: 'rmno', seq: NOTEBOOK_ENDING.seq, direction: NOTEBOOK_ENDING.direction,
      frame: NOTEBOOK_ENDING.frame,
      parts: directionParts(rcno, NOTEBOOK_ENDING.seq, NOTEBOOK_ENDING.frame, NOTEBOOK_ENDING.direction),
      x: NOTEBOOK_ENDING.x, y: NOTEBOOK_ENDING.y, alpha: 1,
    },
    { op: 'icon', group: 'rmmt', child: HEADING_ENDING.child, x: HEADING_ENDING.x, y: HEADING_ENDING.y, anchor: HEADING_ENDING.anchor },
  ];
  for (const cell of grid.cells) {
    const origin = endingCellOrigin(cell.id);
    const iconChild = !cell.unlocked
      ? ENDING_FOOTER.iconLockedChild
      : (cell.selected ? ENDING_FOOTER.iconUnlockedSelectedChild : ENDING_FOOTER.iconUnlockedChild);
    ops.push({ op: 'icon', group: 'rmkw', child: iconChild, x: origin.x, y: origin.y, anchor: 9 });
    if (cell.selected) {
      ops.push({ op: 'icon', group: 'rmgm', child: ENDING_FOOTER.markerChild, x: origin.x, y: origin.y, anchor: 0x12 });
    }
  }
  ops.push({
    op: 'box', x: ENDING_FOOTER.box.x, y: ENDING_FOOTER.box.y,
    w: ENDING_FOOTER.box.w, h: ENDING_FOOTER.box.h,
    fillAlpha: BACKDROP_DIM_ALPHA, border: COLORS.footerOutline,
  });
  if (grid.footer.kind === 'unlocked') {
    if (typeof grid.footer.title !== 'string' || typeof grid.footer.outline !== 'string') {
      throw new TypeError('native-title-render: unlocked footer needs title/outline strings');
    }
    ops.push({
      op: 'text', textId: `ending:title:${grid.selectedId}`, text: grid.footer.title,
      x: ENDING_FOOTER.title.x, y: ENDING_FOOTER.title.y, color: COLORS.endingTitle, align: 'center',
    });
    ops.push({
      op: 'text', textId: `ending:outline:${grid.selectedId}`, text: grid.footer.outline,
      x: ENDING_FOOTER.outline.x, y: ENDING_FOOTER.outline.y, color: COLORS.white, align: 'center',
    });
  } else if (grid.footer.kind === 'locked') {
    if (grid.footer.title !== getRtcm(10)) {
      throw new Error('native-title-render: locked footer must be exactly RTCM10');
    }
    ops.push({
      op: 'text', textId: 'rtcm:10', text: grid.footer.title,
      x: ENDING_FOOTER.title.x, y: ENDING_FOOTER.title.y, color: COLORS.white, align: 'center',
    });
  } else {
    throw new TypeError('native-title-render: ending footer kind must be locked or unlocked');
  }
  ops.push({ op: 'icon', ...CANCEL_GLYPH });
  return ops;
}
