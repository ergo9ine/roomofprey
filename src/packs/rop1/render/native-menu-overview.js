// @ts-check
/**
 * Native notebook overview previews (tabs 1/2/3, in-game).
 *
 * Source basis (independent disassembly staged alongside the task):
 * - GMenuFrame_Render tab1 invokes CharMenu_drawBg(0), tab2
 *   KeywordMenu_drawBg(0,1), tab3 OptionMenu_drawBg(0). These draw actual
 *   previews WITHOUT granting leaf input ownership and without leaf
 *   side effects (no read marks, no option persistence/audio, no detail).
 * - Character drawBg(0): keeps name/skill/sex/state2 red/current
 *   page/scroll; 0x2f814..818 suppresses the selection underline only.
 * - Keyword drawBg(0,1): keeps current 3-category icons plus grey100
 *   left/right arrows; list cells use RMKW child2, acquired-state2 NEW
 *   uses RMGC child3, no marker; scrollbar remains; footer is white
 *   RTGM25 in the common description frame (never the active
 *   category-focus footer nor the acquired cell icon).
 * - Options drawBg(0): keeps all five labels and CURRENT live values;
 *   0x5ad2c..30 suppresses the current underline; touch processing
 *   never runs.
 *
 * Lifecycle basis (independent reviewer):
 * - First notebook GMenu_Initialize: Char_init(1,0), KW_init(0),
 *   Option_init, KW_initTemp -> char selection0/page0, keyword
 *   category0/focus-category, rebuilt list.
 * - Overview keyboard 2/8 invokes GMenu_initTemp on the OLD tab before
 *   changing: character selection0; keyword category0/focus1 (+rebuild).
 * - Overview pointer Menu_ProcessTouchMenuList changes the outer
 *   selected only, does NOT reset the old leaf.
 * - Active-leaf touch on another notebook icon calls
 *   GMenu_OnMsgGameMenu and full Initialize (reset all).
 * - Character leaf CLR returns GMenuFrame_SetElementFunc directly, so
 *   the overview retains the last page/selection (underline hidden);
 *   actual reentry Char_OnMsgOpen(1) calls closeMenu, resetting
 *   selected/page0 for the LEAF (the overview retention is untouched).
 * - Keyword category-focus CLR also returns directly: the overview
 *   retains the category/page/enabled-ID snapshot; actual reentry
 *   Keyword_OnMsgOpen(1) calls initTemp (cat0/focus1) then Keyword_init
 *   to first page/selection0 with a rebuilt list.
 * - closeMenu writes only the selected field (struct+3 = 0).
 *
 * All differences live in narrowly scoped PRESENTATION state here, never
 * as VM writes. Preview builders are pure over frozen inputs and emit
 * adapter-ready ops (image/text/fill/border/lines/lr-select/step-bars)
 * painted through the shared secondary canvas adapter shape. Input stays
 * with the notebook owner: preview ops carry NO touch zones and NO
 * detail intents.
 *
 * Browser-safe: no DOM/canvas at import.
 */
import {
  CHAR_ROW_ORIGIN,
  CHAR_ROW_PITCH,
  CHAR_SCROLLBAR,
  COLOR_CATEGORY_DIM,
  COLOR_CHAR_NORMAL,
  COLOR_CHAR_STATE2,
  COLOR_SCROLLBAR_THUMB,
  COLOR_SCROLLBAR_TRACK,
  COLOR_SELECTED_VALUE,
  COLOR_UNSELECTED,
  DSCR_FRAME,
  DSCR_TEXT,
  KEYWORD_PER_PAGE,
  KEYWORD_SCROLLBAR,
  KEYWORD_TAB_ORIGIN,
  OPTION_GEOMETRY,
  arrowLines,
  buildKeywordEnabledIds,
  keywordCellOrigin,
  keywordRenderState,
  nativeTextWidth,
  optionLabelPair,
  optionRowY,
  optionSelectedLeft,
  scrollBarPlan,
} from '../ui/native-secondary-menu.js';

/**
 * @param {any} ops
 * @returns {any}
 */
function freezeOps(ops) {
  return Object.freeze(ops.map(/** @type {(op: any) => any} */ ((op) => Object.freeze(op))));
}

// ---------------------------------------------------------------------------
// Presentation lifecycle (pure, frozen copies, no VM writes)
// ---------------------------------------------------------------------------

/**
 * Initial overview presentation (first GMenu_Initialize). Frozen.
 * @returns {any}
 */
export function initOverviewPresentation() {
  return Object.freeze({
    char: Object.freeze({ selectedIndex: 0, page: 0 }),
    keyword: Object.freeze({
      category: 0, selectedIndex: 0, page: 0, enabledIds: null,
    }),
  });
}

/**
 * Full Initialize reset (first open, active-leaf icon switch). Frozen.
 * @returns {any}
 */
export function overviewFullInitialize() {
  return initOverviewPresentation();
}

/**
 * Overview keyboard 2/8 tab change: GMenu_initTemp runs on the OLD tab
 * before the outer selected moves. Character selection0; keyword
 * category0/focus1 with a rebuild marker (enabledIds null). Pointer
 * changes retain: no call here. Frozen copy; input untouched.
 * @param {any} presentation
 * @param {any} oldTab
 * @returns {any}
 */
export function overviewKeyboardTabChange(presentation, oldTab) {
  if (!presentation || typeof presentation !== 'object') {
    throw new TypeError('native-menu-overview: presentation required');
  }
  if (oldTab === 1) {
    return Object.freeze({
      ...presentation,
      char: Object.freeze({ selectedIndex: 0, page: 0 }),
    });
  }
  if (oldTab === 2) {
    return Object.freeze({
      ...presentation,
      keyword: Object.freeze({
        category: 0, selectedIndex: 0, page: 0, enabledIds: null,
      }),
    });
  }
  return presentation;
}

/**
 * Handoff: leaf CLR back to overview retains the last page/selection.
 * Copies the closing LEAF state into presentation (char). Frozen copy.
 * @param {any} presentation
 * @param {any} leaf
 * @returns {any}
 */
export function captureCharLeafForOverview(presentation, leaf) {
  if (!presentation || typeof presentation !== 'object') {
    throw new TypeError('native-menu-overview: presentation required');
  }
  if (!leaf || typeof leaf.selectedIndex !== 'number' || typeof leaf.page !== 'number') {
    throw new TypeError('native-menu-overview: char leaf required');
  }
  return Object.freeze({
    ...presentation,
    char: Object.freeze({ selectedIndex: leaf.selectedIndex, page: leaf.page }),
  });
}

/**
 * Handoff: leaf CLR back to overview retains category/page/selection
 * plus the enabled-ID SNAPSHOT (never rebuilt here; read transitions
 * stay frozen until the next category/reentry transition). Frozen copy.
 * @param {any} presentation
 * @param {any} leaf
 * @returns {any}
 */
export function captureKeywordLeafForOverview(presentation, leaf) {
  if (!presentation || typeof presentation !== 'object') {
    throw new TypeError('native-menu-overview: presentation required');
  }
  if (!leaf || !Number.isInteger(leaf.category) || !Array.isArray(leaf.enabledIds)) {
    throw new TypeError('native-menu-overview: keyword leaf required');
  }
  return Object.freeze({
    ...presentation,
    keyword: Object.freeze({
      category: leaf.category,
      selectedIndex: leaf.selectedIndex ?? 0,
      page: leaf.page ?? 0,
      enabledIds: Object.freeze([...leaf.enabledIds]),
      // KeyPressedInTab 0x4c8d0 returns before drawBg normalizes a raw category.
      ...(leaf.pendingCategory != null ? {
        pendingCategory: leaf.pendingCategory,
        enabledSlots: Object.freeze([...(leaf.enabledSlots ?? leaf.enabledIds)]),
      } : {}),
    }),
  });
}

// ---------------------------------------------------------------------------
// Preview builders (pure, explicit overview behavior, no side effects)
// ---------------------------------------------------------------------------

/**
 * @param {any} selectedIndex
 * @param {any} count
 * @returns {number}
 */
function clampSelection(selectedIndex, count) {
  if (!Number.isInteger(count) || count < 0) return 0;
  if (count === 0) return 0;
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= count) return 0;
  return selectedIndex;
}

/**
 * Shared scrollbar preview ops (arrows + track + thumb), in draw order.
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushScrollbarPreviewOps(ops, bag) {
  const plan = scrollBarPlan(bag.x, bag.y, bag.totalPages, bag.currentPage, bag.length);
  ops.push({ op: 'lines', segments: arrowLines(plan.upArrow.direction, plan.upArrow.x, plan.upArrow.y), color: { r: 75, g: 75, b: 75 } });
  ops.push({ op: 'lines', segments: arrowLines(plan.downArrow.direction, plan.downArrow.x, plan.downArrow.y), color: { r: 75, g: 75, b: 75 } });
  ops.push({
    op: 'fill', x: plan.track.x, y: plan.track.y, w: plan.track.w, h: plan.track.h,
    color: { ...COLOR_SCROLLBAR_TRACK }, alpha: 1,
  });
  ops.push({
    op: 'fill', x: plan.thumb.x, y: plan.thumb.y, w: plan.thumb.w, h: plan.thumb.h,
    color: { ...COLOR_SCROLLBAR_THUMB }, alpha: 1,
  });
}

/**
 * Keyword overview category-tab icons (selected tab raised child).
 * @param {any} ops
 * @param {any} category
 * @returns {void}
 */
function pushKeywordOverviewTabs(ops, category) {
  for (let i = 0; i < 3; i++) {
    ops.push({
      op: 'image', art: 'p/RMKW', child: category === i ? 6 + i : 3 + i,
      x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, anchor: 9,
    });
  }
}

/**
 * Keyword overview grey100 category arrows.
 * @param {any} ops
 * @returns {void}
 */
function pushKeywordOverviewArrows(ops) {
  const grey = { ...COLOR_CATEGORY_DIM };
  ops.push({ op: 'lines', segments: arrowLines(3, 83, 121), color: grey });
  ops.push({ op: 'lines', segments: arrowLines(4, 161, 121), color: grey });
}

/**
 * Keyword overview cells on the current page (no marker, no touch zones).
 * @param {any} ops
 * @param {any} bag
 * @returns {void}
 */
function pushKeywordOverviewCells(ops, bag) {
  const pageStart = bag.page * KEYWORD_PER_PAGE;
  const cellsOnPage = Math.min(KEYWORD_PER_PAGE, bag.ids.length - pageStart);
  for (let cell = 0; cell < cellsOnPage; cell++) {
    const listIndex = pageStart + cell;
    const id = bag.ids[listIndex];
    const kwState = bag.keywordStates[id];
    const origin = keywordCellOrigin(cell);
    ops.push({
      op: 'image', art: 'p/RMKW', child: 2, x: origin.x, y: origin.y, anchor: 9,
    });
    if (kwState === 2) {
      ops.push({
        op: 'image', art: 'p/RMGC', child: 3,
        x: origin.x - 2, y: origin.y + 8, anchor: 9,
      });
    }
    // No selected marker in overview; no touch zones.
  }
}

/**
 * Keyword overview description frame + white RTGM25 footer text.
 * @param {any} ops
 * @param {any} catalogs
 * @returns {void}
 */
function pushKeywordOverviewFooter(ops, catalogs) {
  ops.push({
    op: 'fill', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h,
    color: { r: 0, g: 0, b: 0 }, alpha: 150 / 255,
  });
  ops.push({
    op: 'border', x: DSCR_FRAME.x, y: DSCR_FRAME.y, w: DSCR_FRAME.w, h: DSCR_FRAME.h,
    color: { r: 170, g: 170, b: 170 },
  });
  let footer = '';
  try {
    footer = catalogs.rtgm.entries[25].text;
  } catch {
    throw new Error('native-menu-overview: RTGM25 footer unavailable');
  }
  ops.push({
    op: 'text', text: footer, x: DSCR_TEXT.x, y: DSCR_TEXT.y,
    color: { r: 255, g: 255, b: 255 }, align: 'left', width: DSCR_TEXT.w,
  });
}

/**
 * Character overview ops (drawBg 0): ordered rows with native
 * state2 styling/sex/skill, current page + scrollbar, NO underline,
 * NO detail, NO touch zones. Pure; inputs untouched.
 * @param {any} input
 * @returns {any}
 */
export function buildCharacterOverviewOps({ rows, selectedIndex = 0 } = {}) {
  if (!Array.isArray(rows)) throw new TypeError('native-menu-overview: rows required');
  const sel = clampSelection(selectedIndex, rows.length);
  const pageCount = Math.max(1, Math.ceil(rows.length / 5));
  const page = rows.length === 0 ? 0 : Math.min(pageCount - 1, Math.floor(sel / 5));
  /** @type {any[]} */
  const ops = [];
  const start = page * 5;
  const visible = rows.slice(start, start + 5);
  visible.forEach(/** @type {(entry: any, r: any) => void} */ ((entry, r) => {
    const originY = CHAR_ROW_ORIGIN.y + CHAR_ROW_PITCH * r;
    const color = entry.state === 2 ? { ...COLOR_CHAR_STATE2 } : { ...COLOR_CHAR_NORMAL };
    ops.push({
      op: 'text', text: entry.name, x: CHAR_ROW_ORIGIN.x, y: originY, color, align: 'left',
    });
    ops.push({
      op: 'text', text: entry.skill, x: 128, y: originY, color, align: 'left',
    });
    ops.push({
      op: 'image', art: 'p/RMGC', child: entry.state === 2 ? entry.sex + 6 : entry.sex,
      x: 108, y: originY + 5, anchor: 0x24,
    });
    // Underline deliberately suppressed (drawBg 0x2f814..818); no touch zones.
  }));
  if (pageCount > 1) {
    pushScrollbarPreviewOps(ops, {
      x: CHAR_SCROLLBAR.x, y: CHAR_SCROLLBAR.y, totalPages: pageCount, currentPage: page + 1, length: CHAR_SCROLLBAR.length,
    });
  }
  return Object.freeze({
    kind: 'char-overview',
    ops: freezeOps(ops),
    page,
    pageCount,
    selectedIndex: sel,
    rowCount: rows.length,
  });
}

/**
 * Keyword overview ops (drawBg(0,1)): current 3-category icons, grey100
 * arrows, list cells RMKW child2, state2 NEW via RMGC child3, NO
 * marker, scrollbar when paged, white RTGM25 footer in the common
 * description frame. Pure; no read writes, no detail.
 * @param {any} input
 * @returns {any}
 */
export function buildKeywordOverviewOps({
  keywordStates, catalogs, category = 0, selectedIndex = 0, enabledIds = null,
  pendingCategory = null, enabledSlots = null,
} = {}) {
  if (!Array.isArray(keywordStates) || keywordStates.length !== 80) {
    throw new TypeError('native-menu-overview: keywordStates must hold 80 ids');
  }
  if (!catalogs) throw new TypeError('native-menu-overview: catalogs required');
  if (!Number.isInteger(category) || category < 0 || category > 2) {
    throw new RangeError('native-menu-overview: bad category');
  }
  // drawBg(0,1) 0x4cb0c -> 0x4cdc4..0x4cdd0 also runs init(0) in the overview.
  const renderState = pendingCategory == null ? null : keywordRenderState({
    category, pendingCategory, selectedIndex, enabledIds, enabledSlots,
  }, { keywordStates, catalogs, packId: 1 });
  const ids = renderState?.enabledIds ?? enabledIds ?? buildKeywordEnabledIds(keywordStates, category, catalogs);
  if (!Array.isArray(ids)) throw new TypeError('native-menu-overview: enabledIds must be an array');
  const sel = clampSelection(renderState?.selectedIndex ?? selectedIndex, ids.length);
  const pageCount = Math.max(1, Math.ceil(ids.length / KEYWORD_PER_PAGE));
  const page = ids.length === 0 ? 0 : Math.min(pageCount - 1, Math.floor(sel / KEYWORD_PER_PAGE));
  /** @type {any[]} */
  const ops = [];
  pushKeywordOverviewTabs(ops, category);
  pushKeywordOverviewArrows(ops);
  pushKeywordOverviewCells(ops, { keywordStates, ids, page });
  if (pageCount > 1) {
    pushScrollbarPreviewOps(ops, {
      x: KEYWORD_SCROLLBAR.x, y: KEYWORD_SCROLLBAR.y, totalPages: pageCount, currentPage: page + 1, length: KEYWORD_SCROLLBAR.length,
    });
  }
  pushKeywordOverviewFooter(ops, catalogs);
  return Object.freeze({
    kind: 'keyword-overview',
    ops: freezeOps(ops),
    category,
    page,
    pageCount,
    selectedIndex: sel,
    count: ids.length,
    enabledIds: Object.freeze([...ids]),
    ...(renderState ? { renderState } : {}),
  });
}

/**
 * Options overview ops (drawBg 0): all five labels + CURRENT live
 * values, NO active-row underline, NO touch processing, NO audio,
 * NO persistence, NO VM/profile writes. Pure over inputs.
 * @param {any} input
 * @returns {any}
 */
export function buildOptionsOverviewOps({ values, rtcmTexts, phase = 'ingame', measure = null } = {}) {
  if (!Array.isArray(values) || values.length !== 5) {
    throw new TypeError('native-menu-overview: options must hold 5 values');
  }
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 15) {
    throw new TypeError('native-menu-overview: rtcmTexts required');
  }
  const widthOf = typeof measure === 'function' ? measure : nativeTextWidth;
  const g = /** @type {any} */ (OPTION_GEOMETRY)[phase];
  if (!g) throw new RangeError('native-menu-overview: bad option phase');
  /** @type {any[]} */
  const ops = [];
  const labelIds = [0, 1, 2, 3, 5];
  for (let row = 0; row < 5; row++) {
    const rowY = optionRowY(phase, row);
    ops.push({
      op: 'text', text: rtcmTexts[labelIds[row]], x: g.labelX, y: rowY,
      color: { r: 0, g: 0, b: 0 }, align: 'left',
    });
    // Underline deliberately suppressed (drawBg 0x5ad2c..30).
    if (row <= 2 || row === 4) {
      const pair = optionLabelPair(row, rtcmTexts);
      const selectedIsLeft = optionSelectedLeft(row, values[row]);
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
          filled: i < values[row] + 1,
        }));
      }
      ops.push({ op: 'step-bars', row, y: rowY, bars: Object.freeze(bars) });
    }
    // No touch zones in preview: input stays with the notebook owner.
  }
  return Object.freeze({ kind: 'options-overview', ops: freezeOps(ops), phase });
}

// ---------------------------------------------------------------------------
// Active-leaf tab-icon routing decision (pure; host executes the verdict)
// ---------------------------------------------------------------------------

/**
 * Original `GMenuFrame_checkPointGameMenuIcon` routing for a tap on a
 * notebook icon while a secondary leaf owns input (ingame, no detail):
 * - SAME icon is entirely inert: the live leaf owner, its
 *   selection/page, all retained overview presentation, and
 *   options/audio/profile state survive with no callbacks and no paint
 *   claims. In particular a same-icon tap on the options leaf must NOT
 *   run the option commit executor nor reset BGM.
 * - DIFFERENT icon runs OnMsgGameMenu -> full Initialize: the old leaf
 *   is torn down with NO save/commit — `OptionMenu_checkTouchPoint`
 *   0x5a814 checks cancel, then rows, then bInGame ->
 *   `GMenu_checkPointGameMenuIcon` 0x5a8cc -> initTouchPoint, and row
 *   up/down/left/right actions have already saved values through the
 *   existing executors. Presentation resets, and the outer tab switches
 *   to the REQUESTED OVERVIEW (never the requested leaf: no old leaf
 *   controls or content may survive).
 *
 * Returns 'inert' | 'close-then-switch' | 'not-icon-path' (detail open,
 * wrong phase, or no leaf: the caller keeps its existing detail/leaf
 * routing) | 'ignore' (out-of-range icon). Pure over inputs; the host
 * performs the teardown.
 * @param {any} [input]
 * @returns {string}
 */
export function secondaryTabIconDecision({
  outerTab, tappedTab, hasSecondary = false, secondaryPhase = null,
  hasDetail = false, secondaryKind = null,
} = {}) {
  void secondaryKind;
  if (!hasSecondary || secondaryPhase !== 'ingame' || hasDetail) return 'not-icon-path';
  if (!Number.isInteger(tappedTab) || tappedTab < 0 || tappedTab > 4) return 'ignore';
  if (tappedTab === outerTab) return 'inert';
  return 'close-then-switch';
}

// ---------------------------------------------------------------------------
// Compositor guards (pure; async staleness + missing-art boundaries)
// ---------------------------------------------------------------------------

/**
 * Pure commit-validity for a prepared overview preview: tab, epoch and
 * revision must all still match the live notebook identity. The caller
 * additionally gates the request token, the null secondary owner and
 * the acquisition generation. Pure.
 * @param {any} prepared
 * @param {any} live
 * @returns {boolean}
 */
export function overviewCommitValid(prepared, live) {
  if (!prepared || typeof prepared !== 'object') return false;
  if (!live || typeof live !== 'object') return false;
  return prepared.tab === live.tab
    && prepared.epoch === live.epoch
    && prepared.rev === live.rev;
}

/**
 * Required-art preflight over preview ops (no canvas): every referenced
 * image child must resolve, and any text-bearing op requires the
 * recovered bitmap font. Throws a clear diagnostic; the caller preserves
 * the last complete frame and reports no receipt. Pure over inputs.
 * @param {any} preview
 * @param {any} groups
 * @param {any} input
 * @returns {boolean}
 */
/** Non-image preview ops that need no art resolution. */
const OVERVIEW_KNOWN_OPS = new Set(['text', 'lines', 'line', 'fill', 'border', 'lr-select', 'step-bars']);

/**
 * @param {any} groups
 * @param {any} op
 * @returns {void}
 */
function validateOverviewImageOp(groups, op) {
  const group = groups ? groups[op.art] : undefined;
  if (!Array.isArray(group) || group[op.child] === null || group[op.child] === undefined) {
    throw new Error(`native menu overview art unavailable: ${op.art}[${op.child}]`);
  }
}

/**
 * @param {any} preview
 * @param {any} groups
 * @param {any} [input]
 * @returns {boolean}
 */
export function validateOverviewArt(preview, groups, { hasFont = false } = {}) {
  if (!preview || !Array.isArray(preview.ops)) throw new TypeError('native-menu-overview: preview required');
  const needFont = preview.ops.some(/** @type {(op: any) => boolean} */ ((op) => op.op === 'text' || op.op === 'lr-select'));
  if (needFont && hasFont !== true) {
    throw new Error('native menu overview art unavailable: recovered bitmap font');
  }
  for (const op of preview.ops) {
    if (op.op === 'image') {
      validateOverviewImageOp(groups, op);
    } else if (!OVERVIEW_KNOWN_OPS.has(op.op)) {
      throw new Error(`native-menu-overview: unknown op ${String(op.op)}`);
    }
  }
  return true;
}

/**
 * Synchronous paint of validated preview ops through an adapter shaped
 * like the secondary canvas adapter (image/fill/border/text/lines/
 * drawIcon). Throws on missing art or missing pens; returns 'painted'.
 * Liveness/tab checks belong to the caller (overviewCommitValid).
 * @param {any} adapter
 * @param {any} preview
 * @returns {string}
 */
/**
 * @param {any} adapter
 * @returns {void}
 */
function requireOverviewText(adapter) {
  if (typeof adapter.text !== 'function') throw new TypeError('native-menu-overview: adapter.text required');
}

/**
 * @param {any} adapter
 * @returns {void}
 */
function requireOverviewFill(adapter) {
  if (typeof adapter.fill !== 'function') throw new TypeError('native-menu-overview: adapter.fill required');
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewImageOp(adapter, op) {
  if (typeof adapter.image !== 'function') throw new TypeError('native-menu-overview: adapter.image required');
  const ok = adapter.image(op.art, op.child, op.x, op.y, op.anchor);
  if (ok === false) throw new Error(`native menu overview art unavailable: ${op.art}[${op.child}]`);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewFillOp(adapter, op) {
  requireOverviewFill(adapter);
  adapter.fill(op.x, op.y, op.w, op.h, op.color, op.alpha);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewBorderOp(adapter, op) {
  if (typeof adapter.border !== 'function') throw new TypeError('native-menu-overview: adapter.border required');
  adapter.border(op.x, op.y, op.w, op.h, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewTextOp(adapter, op) {
  requireOverviewText(adapter);
  adapter.text(op.text, op.x, op.y, op.color, op.align, op.width);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewLinesOp(adapter, op) {
  if (typeof adapter.lines !== 'function') throw new TypeError('native-menu-overview: adapter.lines required');
  adapter.lines(op.segments, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewLineOp(adapter, op) {
  if (typeof adapter.line !== 'function') throw new TypeError('native-menu-overview: adapter.line required');
  adapter.line(op.x1, op.y1, op.x2, op.y2, op.color);
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewLrSelectOp(adapter, op) {
  requireOverviewText(adapter);
  adapter.text(op.left.text, op.left.x, op.y,
    op.left.selected ? op.selectedColor : op.dimColor, 'left');
  adapter.text(op.slash.text, op.slash.x, op.y, op.dimColor, 'left');
  adapter.text(op.right.text, op.right.x, op.y,
    op.right.selected ? op.selectedColor : op.dimColor, 'left');
}

/**
 * @param {any} adapter
 * @param {any} op
 * @returns {void}
 */
function paintOverviewStepBarsOp(adapter, op) {
  requireOverviewFill(adapter);
  for (const bar of op.bars) {
    adapter.fill(bar.x, bar.y, bar.w, bar.h,
      bar.filled ? { r: 214, g: 49, b: 25 } : { r: 74, g: 74, b: 74 }, 1);
  }
}

/** Overview preview op dispatch (unknown ops throw in the painter). */
const OVERVIEW_PAINT_OPS = Object.freeze({
  image: paintOverviewImageOp,
  fill: paintOverviewFillOp,
  border: paintOverviewBorderOp,
  text: paintOverviewTextOp,
  lines: paintOverviewLinesOp,
  line: paintOverviewLineOp,
  'lr-select': paintOverviewLrSelectOp,
  'step-bars': paintOverviewStepBarsOp,
});

/**
 * @param {any} adapter
 * @param {any} preview
 * @returns {string}
 */
export function paintOverviewPreview(adapter, preview) {
  if (!preview || !Array.isArray(preview.ops)) throw new TypeError('native-menu-overview: preview required');
  if (!adapter || typeof adapter !== 'object') throw new TypeError('native-menu-overview: adapter required');
  for (const op of preview.ops) {
    const handler = /** @type {any} */ (OVERVIEW_PAINT_OPS)[op.op];
    if (!handler) throw new Error(`native-menu-overview: unknown op ${String(op.op)}`);
    handler(adapter, op);
  }
  return 'painted';
}
