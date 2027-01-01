/**
 * Native secondary-menu render plans + painter (240x400 logical pixels).
 *
 * Pure plan builders over the states in `src/ui/native-secondary-menu.js`.
 * Plans use ONLY original resources/native semantics: bitmap font text,
 * PNG-magenta / packed zero-key art (`p/RMGC`, `p/RMGM`, `p/RMKW`,
 * `p/RMPF`, `c/RPT1`), exact arrow/scrollbar line geometry, one-based
 * pages, and inclusive touch zones. There are no CSS/system-font ops,
 * no fallback art rectangles, and no swallowed missing-asset errors:
 * unavailable native portraits surface as an explicit
 * `{ op: 'missing-portrait' }` diagnostic, and the painter throws when
 * a required child is absent.
 *
 * Stale guard: every plan carries `ownerId` + `ownerRevision`;
 * `paintPlan` paints only for the live owner token (or, for ownerless
 * legacy plans, the matching numeric revision), so late rendering can
 * never repaint a replaced owner.
 *
 * Every structured op is drawable: `lr-select` expands to the fixed
 * left/right/slash text pens, `step-bars` to bar fills, and
 * `body-lines` carries the reflowed page items which the painter draws
 * through `text`/`drawIcon`. Non-drawing metadata (`touch-zone`,
 * `scrollbar`, `scrollbar-display-only`) never affects the painted
 * result. The painter throws when a required pen or art child is
 * absent — a missing body is never a successful paint.
 *
 * Browser-safe: no DOM/canvas at import; the adapter supplies pens.
 */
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
  COLOR_HELP_BODY,
  COLOR_HELP_GREEN_BODY,
  COLOR_SCROLLBAR_THUMB,
  COLOR_SCROLLBAR_TRACK,
  COLOR_SELECTED_VALUE,
  COLOR_UNSELECTED,
  DETAIL_BODY,
  DETAIL_FRAME,
  DSCR_FRAME,
  DSCR_TEXT,
  ENDING_GRID_ORIGIN,
  ENDING_GRID_PITCH,
  helpGeometryOf,
  HELP_LINE_HEIGHT,
  HELP_WIDTH,
  KEYWORD_CATEGORY_ARROW_ZONES,
  KEYWORD_PAGE_BAR,
  KEYWORD_PER_PAGE,
  KEYWORD_SCROLLBAR,
  KEYWORD_TAB_ORIGIN,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  arrowLines,
  cancelGlyphOf,
  cancelZoneOf,
  characterVisibleRows,
  helpDefaultColor,
  helpPageLines,
  helpTitleBar,
  isHelpGreenTopic,
  isLiveFor,
  keywordCellOrigin,
  keywordCellTouchZone,
  keywordCellZone,
  keywordRenderState,
  nativeTextWidth,
  optionGeometryOf,
  optionLabelPair,
  optionRowZone,
  optionSelectedLeft,
  QUIT_ROW_PITCH,
  scrollBarPlan,
} from '../ui/native-secondary-menu.js';
import { getKeywordSubject } from '../resources/catalogs.js';
import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';

const COLOR_DESCRIPTION_NATIVE_GRAY = Object.freeze({ r: 74, g: 74, b: 74 });

function planPolicy(context) {
  return context?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * ROP1-B36 native scan: HF_DrawTextAnchorH3 0x47b9c..0x47c38 starts the
 * colour pre-scan at body index 1 only while the event flag 0x829d1 is set,
 * so row18's length byte 0x24 executes HF_GetColorBy 0x476e8 as gray 0x4a49.
 * The approved port scans from the text start and renders every description
 * white; strict-original restores the native gray row18 frame.
 */
function characterDescriptionColor(detail, context, policy) {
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

function keywordCategoryArrowsEnabled(context, policy) {
  if (context?.packId !== 1 || !policy.isEnabled('ROP1-B211')) return false;
  policy.patchFired({ id: 'ROP1-B211', site: 'secondaryMenu.keyword.categoryArrows' });
  return true;
}

function keywordCellUnionZone(state, cell, keywordStates, badge, mark) {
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

/** ROP1-B212 (NEW badge union) and ROP1-B219 (selected mark union) stay independent. */
function keywordCellTarget(state, cell, keywordStates, context, policy) {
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

function keywordPageBarEnabled(context, policy) {
  if (context?.packId !== 1 || !policy.isEnabled('ROP1-B214')) return false;
  policy.patchFired({ id: 'ROP1-B214', site: 'secondaryMenu.keyword.pageBar' });
  return true;
}

/** ROP1-B274 masks a state-1 keyword subject; B338 keeps the shared subject source. */
function keywordDescriptionText(state, context, keywordStates, catalogs, policy) {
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

function freezePlan(kind, state, ops, extra = {}) {
  return Object.freeze({
    kind,
    ownerId: state?.ownerId ?? null,
    ownerRevision: state?.ownerRevision ?? 0,
    ops: Object.freeze(ops.map((op) => Object.freeze(op))),
    ...extra,
  });
}

function cancelOps(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  const glyph = cancelGlyphOf(lcdW, lcdH);
  const zone = cancelZoneOf(lcdW, lcdH);
  return [
    { op: 'image', art: glyph.image, child: glyph.child, x: glyph.x, y: glyph.y, anchor: glyph.anchor },
    { op: 'touch-zone', ...zone, action: 'cancel' },
  ];
}

function dscrFrameOps() {
  return [
    {
      op: 'fill', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h,
      color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255,
    },
    { op: 'border', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h, color: { r: 170, g: 170, b: 170 } },
  ];
}

function scrollBarOps(x, y, totalPages, currentPage, length) {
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

// ---------------------------------------------------------------------------
// Character list / detail plans
// ---------------------------------------------------------------------------

/** Leaf rows: name/skill/sex/underline + scrollbar + cancel. */
export function characterListPlan(state, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT, context = {}) {
  if (!state || state.kind !== 'char-list') throw new TypeError('native-secondary-render: char-list required');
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

/** Profile detail: portrait + right-aligned fields + row description. */
export function characterDetailPlan(detail, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT, context = {}) {
  if (!detail || detail.kind !== 'char-detail') throw new TypeError('native-secondary-render: char-detail required');
  const effectivePolicy = planPolicy(context);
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

// ---------------------------------------------------------------------------
// Keyword plans
// ---------------------------------------------------------------------------

function pushCategoryTabs(ops, state) {
  for (let i = 0; i < 3; i++) {
    ops.push({
      op: 'image', art: 'p/RMKW', child: state.category === i ? 6 + i : 3 + i,
      x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, anchor: 9,
    });
    ops.push({ op: 'touch-zone', x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, w: 13, h: 13, action: 'category', category: i });
  }
}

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
 */
export function keywordMenuPlan(state, context, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('native-secondary-render: keyword-menu required');
  if (!context || !context.keywordStates || !context.catalogs) throw new TypeError('native-secondary-render: keyword context required');
  state = keywordRenderState(state, context);
  const effectivePolicy = planPolicy(context);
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

/** Detail overlay: upper text frame over the grid + any-touch zone. */
export function keywordDetailPlan(detail, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('native-secondary-render: keyword-detail required');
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
 */
export function keywordDetailComposedPlan(leaf, detail, context, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!leaf || leaf.kind !== 'keyword-menu') throw new TypeError('native-secondary-render: keyword-menu required');
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('native-secondary-render: keyword-detail required');
  if (!context || !context.keywordStates || !context.catalogs) throw new TypeError('native-secondary-render: keyword context required');
  const bg = keywordMenuPlan(leaf, context, w, h);
  const bgDrawing = bg.ops.filter((op) => {
    if (op.op === 'touch-zone') return false;
    if (op.op === 'image' && op.art === CANCEL_GLYPH.image && op.child === CANCEL_GLYPH.child
      && op.x === CANCEL_GLYPH.x && op.y === CANCEL_GLYPH.y) return false;
    return true;
  });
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
 */
export function endingDetailPlan(detail, rtcmTexts, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('native-secondary-render: ending-detail required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 11) throw new TypeError('native-secondary-render: rtcmTexts required');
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
// Options plans
// ---------------------------------------------------------------------------

/**
 * Five rows at phase geometry. `rtcmTexts` supplies exact labels;
 * `measure(text)` overrides the default verified native widths
 * (ASCII 7 / Korean 11) for the drawLRSelect placement. Native
 * `drawLRSelect@0x5a9a8`: the fixed left label ends at
 * `separatorX-5`, the `/` literal (0x6e228) sits at separatorX, and
 * the fixed right label starts at `separatorX+5+width('/')`.
 * Labels are FIXED (left always ON/기본, right always OFF/단어);
 * only the selected side follows the value.
 */
export function optionsPlan(state, rtcmTexts, measure = null, { lcdW = null, lcdH = null, packId = null } = {}) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('native-secondary-render: options-menu required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 15) throw new TypeError('native-secondary-render: rtcmTexts required');
  const widthOf = typeof measure === 'function' ? measure : nativeTextWidth;
  const w = lcdW ?? state.lcdW ?? LOGICAL_WIDTH;
  const h = lcdH ?? state.lcdH ?? LOGICAL_HEIGHT;
  const g = optionGeometryOf(state.phase, w, h);
  const ops = [];
  const labelIds = [0, 1, 2, 3, 5];
  for (let row = 0; row < 5; row++) {
    const rowY = g.baseY + 24 * row;
    ops.push({
      op: 'text', text: rtcmTexts[labelIds[row]], x: g.labelX, y: rowY,
      color: { r: 0, g: 0, b: 0 }, align: 'left',
    });
    if (row <= 2 || row === 4) {
      const pair = optionLabelPair(row, rtcmTexts);
      const selectedIsLeft = optionSelectedLeft(row, state.values[row]);
      ops.push({
        op: 'lr-select',
        row,
        left: { text: pair.left, x: g.separatorX - 5 - widthOf(pair.left), selected: selectedIsLeft },
        slash: { text: '/', x: g.separatorX },
        right: { text: pair.right, x: g.separatorX + 5 + widthOf('/'), selected: !selectedIsLeft },
        y: rowY,
        selectedColor: { ...COLOR_SELECTED_VALUE },
        dimColor: { ...COLOR_UNSELECTED },
      });
    } else {
      const bars = [];
      for (let i = 0; i < 5; i++) {
        bars.push(Object.freeze({
          x: g.barStartX + 9 * i, y: rowY + 5 - i, w: 4, h: 3 + i,
          filled: i < state.values[row] + 1,
        }));
      }
      ops.push({ op: 'step-bars', row, y: rowY, bars: Object.freeze(bars) });
    }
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
 */
export function quitMenuPlan(state, rtcmTexts, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'quit-menu') throw new TypeError('native-secondary-render: quit-menu required');
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 4) throw new TypeError('native-secondary-render: rtcmTexts required');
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

/** Full help composition at 240x400 for the phase (title/bar/body/scroll). */
export function helpPlan(state, w = LOGICAL_WIDTH, h = LOGICAL_HEIGHT) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('native-secondary-render: help-menu required');
  const geo = helpGeometryOf(state.phase, w, h);
  if (!geo) throw new RangeError('native-secondary-render: bad help phase');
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
  const lines = helpPageLines(state.bodyText, state.page - 1, {
    iconsEnabled: state.topic === 1,
    defaultColor: helpDefaultColor(state.topic),
  });
  ops.push({
    op: 'body-lines', x: geo.body.x, y: geo.body.y, width: HELP_WIDTH, lineHeight: HELP_LINE_HEIGHT,
    page: state.page, pageCount: state.pageCount,
    color: isHelpGreenTopic(state.topic) ? { ...COLOR_HELP_GREEN_BODY } : { ...COLOR_HELP_BODY },
    lineCount: lines.length,
    lines: Object.freeze(lines.map((line) => Object.freeze({
      ...line,
      items: Object.freeze(line.items.map((it) => Object.freeze({ ...it }))),
    }))),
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

// ---------------------------------------------------------------------------
// Painter: adapter-owned pens, stale-revision guard, no silent fallbacks
// ---------------------------------------------------------------------------

/**
 * Paint one frozen plan through `adapter`:
 * `{ image(art, child, x, y, anchor), fill(x,y,w,h,color,alpha),
 *    border(x,y,w,h,color), text(text,x,y,color,align,width),
 *    lines(segments,color), line(x1,y1,x2,y2,color),
 *    drawIcon(index,x,y,color) }`.
 * `live` is the live owner token/`{ id, revision }` snapshot, or a
 * legacy revision number valid only for ownerless plans. Returns
 * 'painted' or 'stale' (stale never touches the adapter). Structured
 * ops always expand to required pens: `lr-select` draws its three
 * labels, `step-bars` fills its bars, `body-lines` draws every page
 * item. Missing pens, missing art, or a body without drawable items
 * throws — a missing body is never a successful paint. Portraits
 * surface only via the explicit `missing-portrait` op (never
 * fabricated). Non-drawing metadata (`touch-zone`, `scrollbar`,
 * `scrollbar-display-only`) is intentionally skipped.
 */
export function paintPlan(adapter, plan, live) {
  if (!plan || typeof plan !== 'object' || !Array.isArray(plan.ops)) {
    throw new TypeError('native-secondary-render: plan required');
  }
  if (!adapter || typeof adapter !== 'object') throw new TypeError('native-secondary-render: adapter required');
  if (!isLiveFor(plan, live)) return 'stale';
  const needText = () => {
    if (typeof adapter.text !== 'function') throw new TypeError('native-secondary-render: adapter.text required');
  };
  const needFill = () => {
    if (typeof adapter.fill !== 'function') throw new TypeError('native-secondary-render: adapter.fill required');
  };
  for (const op of plan.ops) {
    switch (op.op) {
      case 'image': {
        if (typeof adapter.image !== 'function') throw new TypeError('native-secondary-render: adapter.image required');
        const ok = adapter.image(op.art, op.child, op.x, op.y, op.anchor);
        if (ok === false) throw new Error(`native-secondary-render: missing art ${op.art}[${op.child}]`);
        break;
      }
      case 'missing-portrait': {
        if (typeof adapter.missingPortrait !== 'function') {
          throw new Error(`native-secondary-render: unsupported portrait ${op.art}[${op.child}]`);
        }
        adapter.missingPortrait(op);
        break;
      }
      case 'fill': {
        needFill();
        adapter.fill(op.x, op.y, op.w, op.h, op.color, op.alpha);
        break;
      }
      case 'border': {
        if (typeof adapter.border !== 'function') throw new TypeError('native-secondary-render: adapter.border required');
        adapter.border(op.x, op.y, op.w, op.h, op.color);
        break;
      }
      case 'text': {
        needText();
        adapter.text(op.text, op.x, op.y, op.color, op.align, op.width);
        break;
      }
      case 'lines': {
        if (typeof adapter.lines !== 'function') throw new TypeError('native-secondary-render: adapter.lines required');
        adapter.lines(op.segments, op.color);
        break;
      }
      case 'line': {
        if (typeof adapter.line !== 'function') throw new TypeError('native-secondary-render: adapter.line required');
        adapter.line(op.x1, op.y1, op.x2, op.y2, op.color);
        break;
      }
      case 'lr-select': {
        // Fixed native labels with per-side selected coloring.
        needText();
        adapter.text(op.left.text, op.left.x, op.y,
          op.left.selected ? op.selectedColor : op.dimColor, 'left');
        adapter.text(op.slash.text, op.slash.x, op.y, op.dimColor, 'left');
        adapter.text(op.right.text, op.right.x, op.y,
          op.right.selected ? op.selectedColor : op.dimColor, 'left');
        break;
      }
      case 'step-bars': {
        needFill();
        for (const bar of op.bars) {
          adapter.fill(bar.x, bar.y, bar.w, bar.h,
            bar.filled ? op.selectedColor ?? { r: 214, g: 49, b: 25 } : op.dimColor ?? { r: 74, g: 74, b: 74 }, 1);
        }
        break;
      }
      case 'body-lines': {
        if (!Array.isArray(op.lines) || op.lines.length === 0) {
          throw new Error('native-secondary-render: body-lines without drawable items');
        }
        needText();
        let drawn = 0;
        for (const line of op.lines) {
          for (const it of line.items ?? []) {
            if (it.kind === 'icon') {
              if (typeof adapter.drawIcon !== 'function') {
                throw new TypeError('native-secondary-render: adapter.drawIcon required for icon items');
              }
              adapter.drawIcon(it.iconIndex, op.x + (it.drawX ?? it.x), op.y + (it.y ?? 0), it.color);
              drawn += 1;
            } else if (it.kind === 'glyph') {
              adapter.text(it.char, op.x + (it.drawX ?? it.x), op.y + (it.y ?? 0), it.color ?? op.color, 'left');
              drawn += 1;
            } else {
              throw new Error(`native-secondary-render: unknown body item ${String(it.kind)}`);
            }
          }
        }
        if (drawn === 0) throw new Error('native-secondary-render: body-lines without drawable items');
        break;
      }
      case 'scrollbar':
      case 'scrollbar-display-only':
      case 'touch-zone': {
        // Non-drawing metadata: geometry already painted (scrollbar) or
        // owned by the input mounts (touch zones). Never a paint.
        break;
      }
      default:
        throw new Error(`native-secondary-render: unknown op ${String(op.op)}`);
    }
  }
  return 'painted';
}

/** Recording adapter for tests (captures every pen call). */
export function createRecordingAdapter({ hasArt = null } = {}) {
  const calls = [];
  const has = typeof hasArt === 'function' ? hasArt : () => true;
  return {
    calls,
    image(art, child, x, y, anchor) {
      calls.push({ pen: 'image', art, child, x, y, anchor });
      return has(art, child) ? true : false;
    },
    missingPortrait(op) {
      calls.push({ pen: 'missing-portrait', ...op });
    },
    fill(x, y, w, h, color, alpha) {
      calls.push({ pen: 'fill', x, y, w, h, color, alpha });
    },
    border(x, y, w, h, color) {
      calls.push({ pen: 'border', x, y, w, h, color });
    },
    text(text, x, y, color, align, width) {
      calls.push({ pen: 'text', text, x, y, color, align, width });
    },
    drawIcon(index, x, y, color) {
      calls.push({ pen: 'drawIcon', index, x, y, color });
    },
    lines(segments, color) {
      calls.push({ pen: 'lines', segments, color });
    },
    line(x1, y1, x2, y2, color) {
      calls.push({ pen: 'line', x1, y1, x2, y2, color });
    },
  };
}
