// @ts-check
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, resolvePatchPolicy, pointInRect, isCancelTouch } from './shared.js';
import { withRevision } from './owner.js';
import { KEYWORD_GRID_COLS, KEYWORD_PER_PAGE, keywordPageBarDirection, buildKeywordEnabledIds, keywordCellZone, keywordCellTouchZone, keywordCellExtensionFlags, keywordCategoryZone, keywordPageCount, KEYWORD_CATEGORY_ARROW_ZONES } from './keyword-state.js';
import { openKeywordDetailEffect } from './keyword-keys.js';

/** Pack-1 painted keyword page-bar touch (Approved ROP1-B214, S05-T07). */
function keywordPageBarTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  const active = resolvePatchPolicy(context.patchPolicy);
  if (context.packId !== 1 || !active.isEnabled('ROP1-B214') || state.pageCount <= 1) return null;
  const direction = keywordPageBarDirection(x, y);
  if (direction === 0) return null;
  active.patchFired({
    id: 'ROP1-B214',
    site: 'secondary-menu.keywordTouch.pageBar',
    detail: { x, y, direction, page: state.page },
  });
  const page = Math.min(state.pageCount - 1, Math.max(0, state.page + direction));
  if (page === state.page) return { state, effect: null };
  const within = state.selectedIndex - state.page * KEYWORD_PER_PAGE;
  const selectedIndex = Math.min(state.enabledIds.length - 1, page * KEYWORD_PER_PAGE + within);
  return {
    state: withRevision(Object.freeze({ ...state, selectedIndex, page }), state.ownerRevision ?? 0),
    effect: null,
  };
}

/**
 * Pack-1 painted category-arrow hit (Approved ROP1-B211, S05-T04).
 * `null` when no arrow was hit or the policy restores the native inert bar.
 */
function keywordArrowCategoryAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ state, /** @type {any} */ policy = null) {
  const active = resolvePatchPolicy(policy);
  if (!active.isEnabled('ROP1-B211')) return null;
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    if (!pointInRect(x, y, arrow)) continue;
    active.patchFired({
      id: 'ROP1-B211',
      site: 'secondary-menu.keywordTouch.categoryArrow',
      detail: { x, y, delta: arrow.delta },
    });
    return (state.category + arrow.delta + 3) % 3;
  }
  return null;
}

function keywordCategoryTouchState(/** @type {any} */ state, /** @type {any} */ category, /** @type {any} */ context) {
  // Every native category touch records the raw tab (0x4c1bc..0x4c1d4).
  // The next draw rebuilds through init(0) (0x4cdc4..0x4cdd0), even
  // for the current category: apply live read states and reset the
  // page/selection. Context-free callers delegate that rebuild.
  if (context.packId === 1) {
    return { state: withRevision(Object.freeze({
      ...state, category, pendingCategory: category, focus: 'category',
    }), state.ownerRevision ?? 0), effect: null };
  }
  if (context.keywordStates && context.catalogs) {
    const enabledIds = buildKeywordEnabledIds(context.keywordStates, category, context.catalogs);
    return {
      state: withRevision(Object.freeze({
        ...state, category, focus: 'category', enabledIds,
        enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ index) => enabledIds[index] ?? id)),
        selectedIndex: 0, page: 0,
        pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  return {
    state: withRevision(Object.freeze({
      ...state, category, focus: 'category', selectedIndex: 0, page: 0,
    }), state.ownerRevision ?? 0),
    effect: Object.freeze({ type: 'keyword-category', category }),
  };
}

/**
 * Number of live grid cells on this page (ROP1-B34). Native accepts the
 * whole final row (all 5 cells); the patched port stops at the enabled
 * item count. Packs 2-6 keep the existing page count unchanged.
 */

function keywordTouchCellsFor(/** @type {any} */ state, /** @type {any} */ context) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.max(0, Math.min(KEYWORD_PER_PAGE, state.enabledIds.length - pageStart));
  if (context.packId !== 1) return cellsOnPage;
  // Approved ROP1-B34 (S12-01): the APK accepted all 5 cells on the final row; the port limits touch cells to enabled items on page.
  const nativeCells = Math.min(KEYWORD_PER_PAGE, Math.ceil(cellsOnPage / KEYWORD_GRID_COLS) * KEYWORD_GRID_COLS);
  const active = resolvePatchPolicy(context.patchPolicy);
  if (!active.isEnabled('ROP1-B34')) return nativeCells;
  if (nativeCells !== cellsOnPage) {
    active.patchFired({
      id: 'ROP1-B34',
      site: 'secondary-menu.keywordTouch.touchCells',
      detail: { cellsOnPage, nativeCells },
    });
  }
  return cellsOnPage;
}

/** Selected cell first, then the remaining page cells in draw order. */
function keywordCellOrder(/** @type {any} */ touchCells, /** @type {any} */ selCell) {
  const order = [];
  if (selCell >= 0 && selCell < touchCells) order.push(selCell);
  for (let cell = 0; cell < touchCells; cell++) if (cell !== selCell) order.push(cell);
  return order;
}

/** Pack-1 state-aware cell zone or the native 12x14 zone. */
function keywordCellZoneForTouch(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ context) {
  if (context.packId !== 1) return keywordCellZone(cell);
  return keywordCellTouchZone(state, cell, context.keywordStates ?? null, context.patchPolicy);
}

/** Patched selection index (listIndex) or the native page-local cell index. */
function keywordTouchSelectionIndex(/** @type {any} */ cell, /** @type {any} */ listIndex, /** @type {any} */ context) {
  if (context.packId !== 1) return listIndex;
  const active = resolvePatchPolicy(context.patchPolicy);
      // Approved ROP1-B35 (S12-03): the APK stored the page-local cell index jumping to page 1; the port uses listIndex to select the item on page.
  if (!active.isEnabled('ROP1-B35')) return cell;
  if (listIndex !== cell) {
    active.patchFired({
      id: 'ROP1-B35',
      site: 'secondary-menu.keywordTouch.pageLocalCell',
      detail: { cell, listIndex },
    });
  }
  return listIndex;
}

function keywordSelectionState(/** @type {any} */ state, /** @type {any} */ selectedIndex) {
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.floor(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/** Emit the union telemetry only when the hit needed an extended cell area. */
function keywordCellExtensionTelemetry(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  if (context.packId !== 1 || pointInRect(x, y, keywordCellZone(cell))) return;
  const active = resolvePatchPolicy(context.patchPolicy);
  const flags = keywordCellExtensionFlags(state, cell, context.keywordStates ?? null);
  if (flags.mark && active.isEnabled('ROP1-B219')) {
    active.patchFired({
      id: 'ROP1-B219',
      site: 'secondary-menu.keywordTouch.selectedMark',
      detail: { cell, x, y },
    });
  }
  if (flags.badge && active.isEnabled('ROP1-B212')) {
    active.patchFired({
      id: 'ROP1-B212',
      site: 'secondary-menu.keywordTouch.newBadge',
      detail: { cell, x, y },
    });
  }
}

/** One grid touch: select, enter grid focus, or open the detail. */
function keywordGridCellHit(/** @type {any} */ state, /** @type {any} */ cell, /** @type {any} */ pageStart, /** @type {any} */ context) {
  const listIndex = pageStart + cell;
  const touchSelectionIndex = keywordTouchSelectionIndex(cell, listIndex, context);
  if (touchSelectionIndex !== state.selectedIndex) {
    return { state: keywordSelectionState(state, touchSelectionIndex), effect: null };
  }
  if (state.focus === 'category') {
    return { state: withRevision(Object.freeze({ ...state, focus: 'grid' }), state.ownerRevision ?? 0), effect: null };
  }
      // Approved ROP1-B98 (S12-V01, round 8): the APK indexed _enAbledKeywordIdx[sel & 0xff] without bounds; the port confirms only in-range enabledIds.
  if (keywordConfirmOutOfRange(state, context)) return { state, effect: null };
  const id = state.enabledIds[state.selectedIndex];
  if (context.packId === 1 && id === undefined) return { state, effect: null };
  return { state, effect: openKeywordDetailEffect(state, id, state.selectedIndex, context) };
}

/** Pack-1 B98 confirm guard: signed/unsigned out-of-range selections are ignored. */
function keywordConfirmOutOfRange(/** @type {any} */ state, /** @type {any} */ context) {
  if (context.packId !== 1) return false;
  return !Number.isInteger(state.selectedIndex)
    || state.selectedIndex < 0
    || state.selectedIndex >= state.enabledIds.length;
}

/** Grid-cell sweep after the category zones. */
function keywordGridTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const touchCells = keywordTouchCellsFor(state, context);
  // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): Pack 1 uses the
  // state-aware target (NEW badge and selected cursor mark) and tests the
  // selected cell before its neighbours.
  const selCell = state.selectedIndex - pageStart;
  for (const cell of keywordCellOrder(touchCells, selCell)) {
    const zone = keywordCellZoneForTouch(state, cell, context);
    if (!pointInRect(x, y, zone)) continue;
    keywordCellExtensionTelemetry(state, cell, x, y, context);
    return keywordGridCellHit(state, cell, pageStart, context);
  }
  return null;
}

/** Mounted Pack-1 grid buttons: native final-row cells or enabled items only. */
export function keywordMountCellCount(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ policy) {
  const pageStart = state.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.max(0, Math.min(KEYWORD_PER_PAGE, state.enabledIds.length - pageStart));
  if (actions.packId !== 1 || policy.isEnabled('ROP1-B34')) return cellsOnPage;
  return Math.min(KEYWORD_PER_PAGE, Math.ceil(cellsOnPage / KEYWORD_GRID_COLS) * KEYWORD_GRID_COLS);
}

/** Patched mount telemetry for the NEW badge / selected-mark unions. */
export function emitKeywordCellMountTelemetry(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ policy) {
  if (actions.packId !== 1) return;
  const counts = keywordMountExtensionCounts(state, actions, keywordMountCellCount(state, actions, policy));
  if (counts.badges > 0 && policy.isEnabled('ROP1-B212')) {
    policy.patchFired({
      id: 'ROP1-B212',
      site: 'native-secondary-menu.mountKeywordMenu.newBadge',
      detail: { cells: counts.badges },
    });
  }
  if (counts.marks > 0 && policy.isEnabled('ROP1-B219')) {
    policy.patchFired({
      id: 'ROP1-B219',
      site: 'native-secondary-menu.mountKeywordMenu.selectedMark',
      detail: { cells: counts.marks },
    });
  }
}

function keywordMountExtensionCounts(/** @type {any} */ state, /** @type {any} */ actions, /** @type {any} */ cells) {
  let badges = 0;
  let marks = 0;
  for (let cell = 0; cell < cells; cell++) {
    const flags = keywordCellExtensionFlags(state, cell, actions.keywordStates ?? null);
    if (flags.badge) badges += 1;
    if (flags.mark) marks += 1;
  }
  return { badges, marks };
}

/** Keyword-touch cancel arm: grid focus falls back to category, else close. */
function keywordTouchCancel(/** @type {any} */ ctx) {
  const { state, x, y, lcdW, lcdH } = ctx;
  if (!isCancelTouch(x, y, lcdW, lcdH)) return null;
  if (state.focus === 'grid') {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
}

/** Keyword-touch painted category arrows (Pack 1) and category tabs. */
function keywordTouchArrows(/** @type {any} */ ctx) {
  const { state, x, y, context } = ctx;
  // Approved ROP1-B211 (S05-T04): Pack 1 tests the painted category arrows
  // before the category/grid loops; packs 2-6 keep the APK's inert glyphs.
  if (context.packId === 1) {
    const arrowCategory = keywordArrowCategoryAt(x, y, state, context.patchPolicy);
    if (arrowCategory !== null) {
      return keywordCategoryTouchState(state, arrowCategory, context);
    }
  }
  for (let i = 0; i < 3; i++) {
    if (pointInRect(x, y, keywordCategoryZone(i))) {
      return keywordCategoryTouchState(state, i, context);
    }
  }
  return null;
}

/**
 * Keyword touch (native `KeywordMenu_checkTouchPoint@0x4c0f4` /
 * `Menu_ProcessTouchTable@0x51d30`): cancel + notebook tabs first
 * (tab routing itself is caller/outer-owner owned), then category
 * rectangles, then 12x14 grid cells (22x20 pitch, dimensions exact).
 * At category focus a touch on a DIFFERENT cell only selects it and
 * stays in category focus; touching the already-selected cell sends OK
 * which enters grid focus; a further confirmation from grid focus
 * opens the detail. In grid focus different cell selects, same cell
 * confirms. The patched Pack 1 uses the list index for every grid touch, in
 * either focus; strict-original stores the native page-local cell index.
 * Category focus uses a same-cell touch to enter the grid. Other packs keep
 * the global index. The normal owner never calls the scrollbar helper — the
 * rendered scrollbar is display-only with no dragging.
 */

export function keywordTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  const cancelTouch = keywordTouchCancel({ state, x, y, lcdW, lcdH });
  if (cancelTouch) return cancelTouch;
  const arrowTouch = keywordTouchArrows({ state, x, y, context });
  if (arrowTouch) return arrowTouch;
  const gridHit = keywordGridTouch(state, x, y, context);
  if (gridHit) return gridHit;
  // Approved ROP1-B214 (S05-T07): KeywordMenu_checkTouchPoint 0x4c0f4 has no
  // MainFrame_checkScrollBar call although KeywordMenu_drawBg 0x4ccd8..0x4cd08
  // paints drawScrollBar(175,138,totalPages,currentPage,42), so the whole
  // painted page bar was inert (up arrow x175..179 y135..141, track
  // 176,145,3,42, down arrow y191..197). Pack 1 wires exactly those painted
  // parts to one page per direction; the grid keeps its own pixels (tested
  // first), blank pixels around the art stay inert, and packs 2-6 keep the
  // native inert bar.
  const pageBar = keywordPageBarTouch(state, x, y, context);
  if (pageBar) return pageBar;
  return { state, effect: null };
}
