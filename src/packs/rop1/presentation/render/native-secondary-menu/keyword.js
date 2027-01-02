// @ts-check

/** Keyword menu/detail and ending-cell/detail plans. */

import {
  CANCEL_GLYPH,
  CHAR_PAGE_SIZE,
  CHAR_ROW_ORIGIN,
  CHAR_ROW_PITCH,
  CHAR_SCROLLBAR,
  COLOR_CATEGORY_DIM,
  COLOR_CATEGORY_RED,
  COLOR_CHAR_NORMAL,
  COLOR_CHAR_STATE2,
  COLOR_FOOTER_HINT,
  DETAIL_BODY,
  DETAIL_FRAME,
  DSCR_TEXT,
  ENDING_GRID_ORIGIN,
  ENDING_GRID_PITCH,
  KEYWORD_CATEGORY_ARROW_ZONES,
  KEYWORD_PAGE_BAR,
  KEYWORD_PER_PAGE,
  KEYWORD_SCROLLBAR,
  KEYWORD_TAB_ORIGIN,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  arrowLines,
  characterVisibleRows,
  keywordCellOrigin,
  keywordRenderState,
} from '../../ui/native-secondary-menu.js';
import {
  freezePlan,
  cancelOps,
  dscrFrameOps,
  scrollBarOps,
  keywordCategoryArrowsEnabled,
  keywordCellTarget,
  keywordPageBarEnabled,
  keywordDescriptionText,
  characterDescriptionColor,
  planPolicy,
} from './shared.js';

// ---------------------------------------------------------------------------
// Keyword plans
// ---------------------------------------------------------------------------

/**
 * @param {any} ops
 * @param {any} state
 * @returns {void}
 */
function pushCategoryTabs(ops, state) {
  for (let i = 0; i < 3; i++) {
    ops.push({
      op: 'image', art: 'p/RMKW', child: state.category === i ? 6 + i : 3 + i,
      x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, anchor: 9,
    });
    ops.push({ op: 'touch-zone', x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, w: 13, h: 13, action: 'category', category: i });
  }
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} context
 * @param {any} policy
 * @returns {void}
 */
function pushCategoryArrows(ops, state, context, policy) {
  const arrowColor = state.focus === 'category' ? { ...COLOR_CATEGORY_RED } : { ...COLOR_CATEGORY_DIM };
  ops.push({ op: 'lines', segments: arrowLines(3, 83, 121), color: arrowColor });
  ops.push({ op: 'lines', segments: arrowLines(4, 161, 121), color: arrowColor });
  // Approved ROP1-B211 (S05-T04): Pack 1 makes both painted category arrows
  // actionable with the exact 7x5 drawArrow 0x3a978 extent.
  if (!keywordCategoryArrowsEnabled(context, policy)) return;
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    ops.push({
      op: 'touch-zone', x: arrow.x, y: arrow.y, w: arrow.w, h: arrow.h,
      action: arrow.delta < 0 ? 'category-prev' : 'category-next', delta: arrow.delta,
    });
  }
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} context
 * @param {any} policy
 * @returns {void}
 */
function pushKeywordGrid(ops, state, context, policy) {
  const keywordStates = context.keywordStates;
  const activeGrid = state.focus === 'grid';
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.min(KEYWORD_PER_PAGE, state.enabledIds.length - pageStart);
  for (let cell = 0; cell < cellsOnPage; cell++) {
    const listIndex = pageStart + cell;
    const id = state.enabledIds[listIndex];
    const kwState = keywordStates[id];
    const origin = keywordCellOrigin(cell);
    const selected = listIndex === state.selectedIndex;
    let child;
    if (!activeGrid) child = 2;
    else if (kwState === 1) child = 2;
    else child = selected ? 1 : 0;
    ops.push({ op: 'image', art: 'p/RMKW', child, x: origin.x, y: origin.y, anchor: 9 });
    if (kwState === 2) {
      ops.push({
        op: 'image', art: 'p/RMGC', child: activeGrid ? 2 : 3,
        x: origin.x - 2, y: origin.y + 8, anchor: 9,
      });
    }
    if (selected && activeGrid) {
      ops.push({ op: 'image', art: 'p/RMGM', child: 1, x: origin.x, y: origin.y, anchor: 0x12 });
    }
    // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): Pack 1 declares the
    // union of the cell, the NEW badge and the selected cursor mark; the plan
    // and the canvas/DOM hit tests share this geometry.
    const touchZone = keywordCellTarget(state, cell, keywordStates, context, policy);
    ops.push({ op: 'touch-zone', ...touchZone, action: selected ? 'confirm' : 'select', id, listIndex });
  }
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} context
 * @param {any} policy
 * @returns {void}
 */
function pushKeywordScroll(ops, state, context, policy) {
  if (!(state.pageCount > 1)) return;
  ops.push(...scrollBarOps(KEYWORD_SCROLLBAR.x, KEYWORD_SCROLLBAR.y, state.pageCount, state.page + 1, KEYWORD_SCROLLBAR.length));
  if (!keywordPageBarEnabled(context, policy)) {
    ops.push({ op: 'scrollbar-display-only', x: KEYWORD_SCROLLBAR.x, y: KEYWORD_SCROLLBAR.y, length: KEYWORD_SCROLLBAR.length });
    return;
  }
  // Approved ROP1-B214 (S05-T07): Pack 1 declares only the painted page
  // bar parts (drawArrow 0x3a978/drawScrollBar 0x3aab8 at 175,138,42):
  // up arrow x175..179 y135..141, track 176,145,3,42 (upper rows page up,
  // lower rows page down at the MainFrame_checkScrollBar 0x4de3c split
  // y159) and down arrow x175..179 y191..197. Packs 2-6 keep the native
  // display-only bar.
  ops.push({ op: 'touch-zone', ...KEYWORD_PAGE_BAR.up, action: 'page-up' });
  ops.push({ op: 'touch-zone', ...KEYWORD_PAGE_BAR.track, action: 'page-track' });
  ops.push({ op: 'touch-zone', ...KEYWORD_PAGE_BAR.down, action: 'page-down' });
}

/**
 * @param {any} ops
 * @param {any} state
 * @param {any} context
 * @param {any} policy
 * @returns {void}
 */
function pushKeywordFooter(ops, state, context, policy) {
  const { keywordStates, catalogs } = context;
  if (state.focus === 'category') {
    ops.push({
      op: 'text', text: catalogs.rtgm.entries[31 + state.category].text,
      x: DSCR_TEXT.x, y: DSCR_TEXT.y, color: { ...COLOR_FOOTER_HINT }, align: 'left', width: DSCR_TEXT.w,
    });
    return;
  }
  // Approved ROP1-B98 (S12-V01, round 8): the APK read _enAbledKeywordIdx[sel] unchecked in drawBg; the port shows RTGM25 when selection is out of range.
  const invalidSelection = !Number.isInteger(state.selectedIndex)
    || state.selectedIndex < 0 || state.selectedIndex >= state.enabledIds.length;
  if (state.enabledIds.length === 0 || (context.packId === 1 && invalidSelection)) {
    ops.push({
      op: 'text', text: catalogs.rtgm.entries[25].text,
      x: DSCR_TEXT.x, y: DSCR_TEXT.y, color: { r: 255, g: 255, b: 255 }, align: 'left', width: DSCR_TEXT.w,
    });
    return;
  }
  // Approved ROP1-B274 (S12-01): the APK draws KeywordData_getSubject for every state (KeywordMenu_drawBg 0x4ccb4 bl 0x4a854 with no state test), so the port shows the shipped '미입수 키워드' (RTGM 20) for a state-1 keyword instead of the real subject.
  // Approved ROP1-B338 (S12-02): the lower box is drawn by KeywordMenu_drawBg 0x4ccb4 bl KeywordData_getSubject 0x4a854; Pack 1 routes it through getKeywordSubject so list/popup/heading stay equal, packs 2-6 keep the raw row.
  ops.push({
    op: 'text', text: keywordDescriptionText(state, context, keywordStates, catalogs, policy),
    x: DSCR_TEXT.x, y: DSCR_TEXT.y, color: { r: 255, g: 255, b: 255 }, align: 'left', width: DSCR_TEXT.w,
  });
}

/**
 * Category tabs + 25-cell grid page + footer + scrollbar + cancel.
 * `context` supplies `{ keywordStates, catalogs }` for per-cell state.
 * @param {any} state
 * @param {any} context
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function keywordMenuPlan(state, context, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('native-secondary-render: keyword-menu required');
  if (!context || !context.keywordStates || !context.catalogs) throw new TypeError('native-secondary-render: keyword context required');
  state = keywordRenderState(state, context);
  const effectivePolicy = planPolicy(context);
  /** @type {any[]} */
  const ops = [];
  pushCategoryTabs(ops, state);
  pushCategoryArrows(ops, state, context, effectivePolicy);
  pushKeywordGrid(ops, state, context, effectivePolicy);
  pushKeywordScroll(ops, state, context, effectivePolicy);
  ops.push(...dscrFrameOps());
  pushKeywordFooter(ops, state, context, effectivePolicy);
  ops.push(...cancelOps(w, h));
  return freezePlan('keyword-menu', state, ops, {
    renderState: state,
    category: state.category, focus: state.focus, page: state.page, pageCount: state.pageCount,
  });
}

/**
 * Detail overlay: upper text frame over the grid + any-touch zone.
 * @param {any} detail
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function keywordDetailPlan(detail, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('native-secondary-render: keyword-detail required');
  /** @type {any[]} */
  const ops = [
    {
      op: 'fill', x: DETAIL_FRAME.x, y: DETAIL_FRAME.y, w: DETAIL_FRAME.w, h: DETAIL_FRAME.h,
      color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255,
    },
    {
      op: 'border', x: DETAIL_FRAME.x, y: DETAIL_FRAME.y, w: DETAIL_FRAME.w, h: DETAIL_FRAME.h,
      color: { r: 170, g: 170, b: 170 },
    },
    {
      // S09-V03: the APK drew this length-prefixed text from index 1 (ItemData_DrawText3 0x4a700) under flag 0x829d1; lengths 0x7d/0x7c/0x7b/0x7c change nothing visible and the port draws white.
      op: 'text', text: detail.text, x: DETAIL_BODY.x, y: DETAIL_BODY.y,
      color: { r: 255, g: 255, b: 255 }, align: 'left', width: DETAIL_BODY.w,
    },
  ];
  ops.push(...cancelOps(w, h));
  ops.push({ op: 'touch-zone', x: 0, y: 0, w: 240, h: 400, action: 'detail-any-touch' });
  return freezePlan('keyword-detail', detail, ops, { id: detail.id, missing: detail.missing });
}

/**
 * Native `KeywordDscMenu_Render` 0x4bf68..0x4bf70 composition:
 * retained `KeywordMenu_drawBg(1,1)` (active category/grid/scrollbar,
 * lower frame 1,323,238,57 + selected subject 11,332) behind the
 * alpha150 upper overlay 10,10,220,304, with one final common cancel.
 * `leaf` supplies the frozen enabled-ID order/selection; `context`
 * supplies the current live read bits + catalogs (the host applies
 * 2->3 once before drawing, never re-sorts here). Background touch
 * zones are excluded so only the current detail input owner stays
 * clickable; the plan carries the detail (current) owner revision so
 * a preceding leaf revision never reads stale.
 * @param {any} leaf
 * @param {any} detail
 * @param {any} context
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function keywordDetailComposedPlan(leaf, detail, context, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!leaf || leaf.kind !== 'keyword-menu') throw new TypeError('native-secondary-render: keyword-menu required');
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('native-secondary-render: keyword-detail required');
  if (!context || !context.keywordStates || !context.catalogs) throw new TypeError('native-secondary-render: keyword context required');
  const bg = keywordMenuPlan(leaf, context, w, h);
  const bgDrawing = bg.ops.filter(/** @type {(op: any) => boolean} */ ((op) => {
    if (op.op === 'touch-zone') return false;
    if (op.op === 'image' && op.art === CANCEL_GLYPH.image && op.child === CANCEL_GLYPH.child
      && op.x === CANCEL_GLYPH.x && op.y === CANCEL_GLYPH.y) return false;
    return true;
  }));
  const fg = keywordDetailPlan(detail, w, h);
  const ops = [...bgDrawing, ...fg.ops];
  return freezePlan('keyword-detail', detail, ops, {
    id: detail.id, missing: detail.missing, composed: true,
    category: leaf.category, focus: leaf.focus,
  });
}

/**
 * Shared ending-cell icon plan (title grid reuses this; display gating
 * by 18 content ids, locked child2 / unlocked child1-or-0, no NEW).
 * @param {any} id
 * @param {any} unlocked
 * @param {any} selected
 * @returns {any}
 */
export function endingCellPlan(id, unlocked, selected) {
  if (!Number.isInteger(id) || id < 0 || id > 17) throw new RangeError('native-secondary-render: ending id 0..17 required');
  const col = id % 5;
  const row = Math.floor(id / 5);
  const x = ENDING_GRID_ORIGIN.x + ENDING_GRID_PITCH.x * col;
  const y = ENDING_GRID_ORIGIN.y + ENDING_GRID_PITCH.y * row;
  const ops = [{ op: 'image', art: 'p/RMKW', child: unlocked ? (selected ? 1 : 0) : 2, x, y, anchor: 9 }];
  if (selected) ops.push({ op: 'image', art: 'p/RMGM', child: 1, x, y, anchor: 0x12 });
  return Object.freeze({ id, x, y, ops: Object.freeze(ops.map((op) => Object.freeze(op))) });
}

/**
 * Read-only ending detail overlay (same upper frame, no read writes).
 * Locked ids draw the exact `RTCM10 미확인 엔딩` centered at (120,339)
 * in white with no leaked title/outline; `rtcmTexts` (injected exact
 * RTCM bank) is required so the painter never fabricates the string.
 * @param {any} detail
 * @param {any} rtcmTexts
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
export function endingDetailPlan(detail, rtcmTexts, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('native-secondary-render: ending-detail required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 11) throw new TypeError('native-secondary-render: rtcmTexts required');
  /** @type {any[]} */
  const ops = [
    {
      op: 'fill', x: DETAIL_FRAME.x, y: DETAIL_FRAME.y, w: DETAIL_FRAME.w, h: DETAIL_FRAME.h,
      color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255,
    },
    {
      op: 'border', x: DETAIL_FRAME.x, y: DETAIL_FRAME.y, w: DETAIL_FRAME.w, h: DETAIL_FRAME.h,
      color: { r: 170, g: 170, b: 170 },
    },
  ];
  if (detail.unlocked) {
    ops.push({
      op: 'text', text: detail.text, x: DETAIL_BODY.x, y: DETAIL_BODY.y,
      color: { r: 255, g: 255, b: 255 }, align: 'left', width: DETAIL_BODY.w,
    });
  } else {
    ops.push({
      op: 'text', text: rtcmTexts[10], x: 120, y: 339,
      color: { r: 255, g: 255, b: 255 }, align: 'center',
    });
  }
  ops.push(...cancelOps(w, h));
  ops.push({ op: 'touch-zone', x: 0, y: 0, w: 240, h: 400, action: 'detail-any-touch' });
  return freezePlan('ending-detail', detail, ops, { id: detail.id, unlocked: detail.unlocked });
}

// ---------------------------------------------------------------------------
// Character list / detail plans
// ---------------------------------------------------------------------------

/**
 * Leaf rows: name/skill/sex/underline + scrollbar + cancel.
 * @param {any} state
 * @param {any} w
 * @param {any} h
 * @param {any} context
 * @returns {any}
 */
export function characterListPlan(state, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT, context = {}) {
  if (!state || state.kind !== 'char-list') throw new TypeError('native-secondary-render: char-list required');
  /** @type {any[]} */
  const ops = [];
  const baseRowY = (h >> 1) - 80;
  // Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): the plan declares the
  // Pack-1 composite row target used by characterListTouch and the mount.
  // The target follows the supplied height exactly like the row text:
  // CharMenu_drawBg 0x2f754..0x2f760 computes rowY from the display
  // half-height minus 80, so at 240x480 the Pack-1 union starts at y156.
  for (const entry of characterVisibleRows(state, context?.packId ?? null, h)) {
    const rowY = baseRowY + (entry.listIndex % CHAR_PAGE_SIZE) * CHAR_ROW_PITCH;
    const color = entry.state === 2 ? { ...COLOR_CHAR_STATE2 } : { ...COLOR_CHAR_NORMAL };
    ops.push({ op: 'text', text: entry.name, x: CHAR_ROW_ORIGIN.x, y: rowY, color, align: 'left' });
    ops.push({ op: 'text', text: entry.skill, x: 128, y: rowY, color, align: 'left' });
    ops.push({
      op: 'image', art: 'p/RMGC', child: entry.state === 2 ? entry.sex + 6 : entry.sex,
      x: 108, y: rowY + 5, anchor: 0x24,
    });
    if (entry.selected) {
      ops.push({ op: 'image', art: 'p/RMGM', child: 3, x: 86, y: rowY + 10, anchor: 0x11 });
    }
    ops.push({ op: 'touch-zone', x: entry.zone.x, y: entry.zone.y, w: entry.zone.w, h: entry.zone.h, action: entry.selected ? 'confirm' : 'select', row: entry.row });
  }
  if (state.pageCount > 1) {
    ops.push(...scrollBarOps(CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y, state.pageCount, state.page + 1, CHAR_SCROLLBAR.length));
  }
  ops.push(...cancelOps(w, h));
  return freezePlan('char-list', state, ops, {
    page: state.page, pageCount: state.pageCount, selectedIndex: state.selectedIndex,
  });
}

/**
 * Profile detail: portrait + right-aligned fields + row description.
 * @param {any} detail
 * @param {any} w
 * @param {any} h
 * @param {any} context
 * @returns {any}
 */
export function characterDetailPlan(detail, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT, context = {}) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('native-secondary-render: char-detail required');
  const effectivePolicy = planPolicy(context);
  /** @type {any[]} */
  const ops = [];
  if (detail.portraitAvailable) {
    ops.push({
      op: 'image', art: 'p/RMPF', child: detail.portraitIndex,
      x: 98, y: 153, anchor: 0x12, w: 52, h: 60,
    });
  } else {
    ops.push({ op: 'missing-portrait', art: 'p/RMPF', child: detail.portraitIndex, x: 72, y: 123, w: 52, h: 60 });
  }
  const black = { r: 0, g: 0, b: 0 };
  ops.push({ op: 'text', text: detail.name, x: 168, y: 133, color: black, align: 'right' });
  ops.push({ op: 'text', text: detail.sexText, x: 168, y: 152, color: black, align: 'right' });
  ops.push({ op: 'text', text: `${detail.weight} kg`, x: 168, y: 170, color: black, align: 'right' });
  ops.push({ op: 'text', text: `${detail.height} cm`, x: 168, y: 188, color: black, align: 'right' });
  ops.push({ op: 'text', text: detail.job, x: 168, y: 207, color: black, align: 'right' });
  ops.push(...dscrFrameOps());
  // Approved ROP1-B36 (S12-05): the APK scanned row18's length byte 0x24 as gray command; the port scans from text start and renders white.
  // S09-V03: the APK scans the length byte only while the event flag 0x829d1 is set; eight more strings (char rows 6/8/13/24 length 0x26, keyword 13/22/37/60 lengths 0x7d/0x7c/0x7b/0x7c) carry colour-code length bytes with no visible change.
  ops.push({
    op: 'text', text: detail.dsc, x: DSCR_TEXT.x, y: DSCR_TEXT.y,
    color: characterDescriptionColor(detail, context, effectivePolicy), align: 'left', width: DSCR_TEXT.w,
  });
  ops.push(...cancelOps(w, h));
  ops.push({ op: 'touch-zone', x: 0, y: 0, w: 240, h: 400, action: 'detail-any-touch' });
  return freezePlan('char-detail', detail, ops, { row: detail.row });
}
