// @ts-check
import { getKeywordCategory } from '../../../../../resources/catalogs.js';
import { resolvePatchPolicy, pointInRect } from './shared.js';
import { withRevision, withOwner } from './owner.js';

// ---------------------------------------------------------------------------
// 2. Keyword categories / ordered list / detail (+ read-only ending mode)
// ---------------------------------------------------------------------------

export const KEYWORD_CATEGORY_COUNT = 3;

export const KEYWORD_GRID_COLS = 5;

export const KEYWORD_GRID_ROWS = 5;

export const KEYWORD_PER_PAGE = 25;

export const KEYWORD_GRID_ORIGIN = Object.freeze({ x: 66, y: 138 });

export const KEYWORD_GRID_PITCH = Object.freeze({ x: 22, y: 20 });

export const KEYWORD_TAB_ORIGIN = Object.freeze({ x: 98, y: 116 });

export const KEYWORD_SCROLLBAR = Object.freeze({ x: 175, y: 138, length: 42 });

/**
 * Approved ROP1-B214 (S05-T07): the painted keyword page-bar rectangles.
 * KeywordMenu_drawBg 0x4ccd8..0x4cd08 calls drawScrollBar(175,138,pages,
 * page,42). drawScrollBar 0x3aab8 paints drawArrow 0x3a978 direction 1 at
 * (177,135): direction 1's triangle spans x175..179 y135..141; the 3-wide
 * track starts at (176,145) and is 42 rows high; direction 2 at (177,195)
 * spans x175..179 y191..197. The APK tests none of them
 * (KeywordMenu_checkTouchPoint 0x4c0f4 has no MainFrame_checkScrollBar
 * call), so the approved Pack-1 correction wires exactly these painted
 * rectangles and invents no padding. Half-open.
 */

export const KEYWORD_PAGE_BAR = Object.freeze({
  up: Object.freeze({ x: 175, y: 135, w: 5, h: 7 }),
  track: Object.freeze({ x: 176, y: 145, w: 3, h: 42 }),
  down: Object.freeze({ x: 175, y: 191, w: 5, h: 7 }),
});

/**
 * Approved ROP1-B214 (S05-T07): which page one painted keyword bar pixel
 * asks for: -1 up, +1 down, 0 outside the painted art. The two arrows lie
 * wholly inside their MainFrame_checkScrollBar 0x4de3c half; the track
 * crosses the half boundary at y+trunc(length/2) (159), so its upper rows
 * page up and its lower rows page down.
 */

export function keywordPageBarDirection(/** @type {any} */ x, /** @type {any} */ y) {
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.up)) return -1;
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.down)) return 1;
  if (pointInRect(x, y, KEYWORD_PAGE_BAR.track)) {
    return y < KEYWORD_SCROLLBAR.y + Math.trunc(KEYWORD_SCROLLBAR.length / 2) ? -1 : 1;
  }
  return 0;
}

export const ENDING_GRID_ORIGIN = Object.freeze({ x: 65, y: 120 });

export const ENDING_GRID_PITCH = Object.freeze({ x: 22, y: 20 });

export const ENDING_IDS = Object.freeze(Array.from({ length: 18 }, (/** @type {any} */ _, /** @type {any} */ i) => i));

export function requireKeywordStates(/** @type {any} */ keywordStates) {
  if (!Array.isArray(keywordStates) || (keywordStates.length !== 80 && keywordStates.length !== 81)) {
    throw new TypeError('secondary-menu: keywordStates must hold 80 or 81 ids');
  }
  keywordStates.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v) || v < 0 || v > 3) throw new RangeError(`secondary-menu: keywordStates[${i}] must be 0..3`);
  });
  return keywordStates;
}

/**
 * Enabled-ID snapshot (getCountEnableKeywordType): passes for states
 * 1, then 2, then 3; each pass scans IDs descending (keywordStates.length - 1..0) and keeps
 * rows of the requested category. Frozen; rebuilt only on category /
 * reinitialization — never re-sorted on read.
 */

export function buildKeywordEnabledIds(/** @type {any} */ keywordStates, /** @type {any} */ category, /** @type {any} */ catalogs) {
  requireKeywordStates(keywordStates);
  if (!Number.isInteger(category) || category < 0 || category > 2) throw new RangeError('secondary-menu: bad category');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const out = [];
  for (const want of [1, 2, 3]) {
    for (let id = keywordStates.length - 1; id >= 0; id--) {
      if (keywordStates[id] !== want) continue;
      if (getKeywordCategory(catalogs, id) !== category) continue;
      out.push(id);
    }
  }
  return Object.freeze(out);
}

/** Grid cell origin for page-cell index (col = i % 5). */
export function keywordCellOrigin(/** @type {any} */ cellIndex) {
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= KEYWORD_PER_PAGE) {
    throw new RangeError('secondary-menu: bad keyword cell');
  }
  const col = cellIndex % KEYWORD_GRID_COLS;
  const row = Math.floor(cellIndex / KEYWORD_GRID_COLS);
  return Object.freeze({
    x: KEYWORD_GRID_ORIGIN.x + KEYWORD_GRID_PITCH.x * col,
    y: KEYWORD_GRID_ORIGIN.y + KEYWORD_GRID_PITCH.y * row,
    col, row,
  });
}

/** Native 12x14 grid hit zone at a page-cell origin. */
export function keywordCellZone(/** @type {any} */ cellIndex) {
  const o = keywordCellOrigin(cellIndex);
  return Object.freeze({ x: o.x, y: o.y, w: 12, h: 14 });
}

/**
 * Approved ROP1-B212 (S05-T05) and ROP1-B219 (S05-T12): the state-aware
 * Pack-1 cell target. The native 12x14 cell ignores the NEW badge drawn by
 * KeywordMenu_drawIcon 0x4c390..0x4c3b0 (p/RMGC 17x7 at cellX-2,cellY+8)
 * and the selected cursor mark drawn at 0x4c368..0x4c38c (p/RMGM[1] 9x9 at
 * the cell origin, anchor 0x12 -> cellsX-4..+4 / cellY-4..+4). The approved
 * port unions those drawn parts into the cell target without shrinking the
 * native 12x14 zone. The mark only exists while grid focus is active
 * (KeywordMenu_drawIcon paints it only then); the badge paints in both
 * focuses for a state-2 cell. Same union for the selected ending cell.
 */

export function keywordCellTouchZone(/** @type {any} */ state, /** @type {any} */ cellIndex, /** @type {any} */ keywordStates = null, /** @type {any} */ policy = null) {
  const base = keywordCellZone(cellIndex);
  const active = resolvePatchPolicy(policy);
  const flags = keywordCellExtensionFlags(state, cellIndex, keywordStates);
  const mark = flags.mark && active.isEnabled('ROP1-B219');
  const badge = flags.badge && active.isEnabled('ROP1-B212');
  if (!mark && !badge) return base;
  return keywordCellUnionZone(base, mark, badge);
}

/** The 9x9 selected mark / 17x15 badge extensions that apply to one cell. */
export function keywordCellExtensionFlags(/** @type {any} */ state, /** @type {any} */ cellIndex, /** @type {any} */ keywordStates) {
  const pageStart = (state?.page ?? 0) * KEYWORD_PER_PAGE;
  const listIndex = pageStart + cellIndex;
  const mark = Boolean(state && listIndex === state.selectedIndex && state.focus === 'grid');
  const id = state?.enabledIds?.[listIndex];
  const badge = Boolean(keywordStates && keywordStates[id] === 2);
  return { mark, badge };
}

/** Union the native cell with the selected-mark and NEW-badge drawn parts. */
function keywordCellUnionZone(/** @type {any} */ base, /** @type {any} */ mark, /** @type {any} */ badge) {
  let left = base.x;
  let top = base.y;
  let right = base.x + base.w;
  let bottom = base.y + base.h;
  if (mark) {
    left = Math.min(left, base.x - 4);
    top = Math.min(top, base.y - 4);
    right = Math.max(right, base.x + 5);
    bottom = Math.max(bottom, base.y + 5);
  }
  if (badge) {
    left = Math.min(left, base.x - 2);
    right = Math.max(right, base.x + 15);
    bottom = Math.max(bottom, base.y + 15);
  }
  return Object.freeze({ x: left, y: top, w: right - left, h: bottom - top });
}

/** Native category rectangle for category i. */
export function keywordCategoryZone(/** @type {any} */ i) {
  if (!Number.isInteger(i) || i < 0 || i > 2) throw new RangeError('secondary-menu: bad category');
  return Object.freeze({ x: KEYWORD_TAB_ORIGIN.x + 20 * i, y: KEYWORD_TAB_ORIGIN.y, w: 13, h: 13 });
}

/**
 * Keyword menu state. `focus` is 'category' | 'grid'. The enabled-ID
 * array is a snapshot: read transitions never reorder it in place.
 */

export function createKeywordMenu(/** @type {any} */ {
  keywordStates, catalogs, category = 0, focus = 'category',
  selectedIndex = 0, enabledIds = null, enabledSlots = null, revision = 0, owner = null,
  pendingCategory,
} = {}) {
  requireKeywordStates(keywordStates);
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  if (!Number.isInteger(category) || category < 0 || category > 2) throw new RangeError('secondary-menu: bad category');
  if (focus !== 'category' && focus !== 'grid') throw new RangeError('secondary-menu: bad focus');
  const ids = enabledIds ?? buildKeywordEnabledIds(keywordStates, category, catalogs);
  if (!Array.isArray(ids)) throw new TypeError('secondary-menu: enabledIds must be an array');
  const clamped = ids.length === 0 ? 0 : Math.min(Math.max(0, selectedIndex), ids.length - 1);
  // Approved ROP1-B41 (S12-R4-V01): the APK left raw category 0 unnormalized resetting selection on first drawBg; the port initializes normalized pendingCategory null.
  const resolvedPending = pendingCategory !== undefined ? pendingCategory : null;
  const base = Object.freeze({
    kind: 'keyword-menu',
    category,
    pendingCategory: resolvedPending,
    focus,
    selectedIndex: clamped,
    enabledIds: Object.freeze([...ids]),
    enabledSlots: Object.freeze(Array.from({ length: 81 }, (/** @type {any} */ _, /** @type {any} */ i) => ids[i] ?? enabledSlots?.[i] ?? 0)),
    pageCount: Math.max(1, Math.ceil(ids.length / KEYWORD_PER_PAGE)),
    page: ids.length === 0 ? 0 : Math.floor(clamped / KEYWORD_PER_PAGE),
    count: ids.length,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

export function keywordPageCount(/** @type {any} */ enabledIds) {
  if (!Array.isArray(enabledIds)) throw new TypeError('secondary-menu: enabledIds required');
  return Math.max(1, Math.ceil(enabledIds.length / KEYWORD_PER_PAGE));
}

/** KeywordMenu_drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0 rebuilds a raw category. */
export function keywordRenderState(/** @type {any} */ state, /** @type {any} */ context) {
  if (context.packId !== 1 || state.pendingCategory == null) return state;
  const enabledIds = buildKeywordEnabledIds(context.keywordStates, state.pendingCategory, context.catalogs);
  return withRevision(Object.freeze({
    ...state, category: state.pendingCategory, pendingCategory: null, enabledIds,
    enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
    selectedIndex: 0, page: 0, pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
  }), state.ownerRevision ?? 0);
}

/**
 * Native grid step (shiftRow@0x51850 via key_UpDownRow@0x51910).
 * Columns C=5, rows R=ceil(N/C). Horizontal +/-1 wraps modulo N.
 * Vertical down: s+C while s<N-C, else t=s-C*(R-1), selecting N-1
 * when t<0 (partial last row maps back into content, never out of
 * range). Vertical up: s-C normally; the whole-list first row
 * (indices 0..4) instead enters category focus (handled by the caller),
 * and a wrapped s+C*(R-1) clamps to N-1.
 */

export function keywordGridStep(/** @type {any} */ n, /** @type {any} */ selectedIndex, /** @type {any} */ delta) {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('secondary-menu: bad keyword count');
  if (n === 0) return 0;
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0) {
    throw new RangeError('secondary-menu: bad keyword selection');
  }
  const C = KEYWORD_GRID_COLS;
  const R = Math.ceil(n / C);
  if (delta === -1 || delta === 1) return (selectedIndex + delta + n) % n;
  if (delta === -C || delta === C) {
    return keywordGridStepVertical({ selectedIndex, delta, n, C, R });
  }
  throw new RangeError('secondary-menu: bad keyword grid delta');
}

/** Vertical native grid step (shiftRow via key_UpDownRow). */
function keywordGridStepVertical(/** @type {any} */ ctx) {
  const { selectedIndex, delta, n, C, R } = ctx;
  if (R <= 1) return selectedIndex;
  if (delta > 0) {
    if (selectedIndex < n - C) return selectedIndex + C;
    const t = selectedIndex - C * (R - 1);
    return t < 0 ? n - 1 : t;
  }
  if (selectedIndex >= C) return selectedIndex - C;
  const t = selectedIndex + C * (R - 1);
  return t >= n ? n - 1 : t;
}

export function keywordMoveGrid(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ packId = null, /** @type {any} */ policy = null) {
  const n = state.enabledIds.length;
  // Approved ROP1-B39 (S12-R7-01): the APK moved selection in empty category by remainder of divide-by-zero; the port keeps state unchanged.
  if (n === 0) return keywordEmptyGridMove(state, delta, packId, policy);
  const selectedIndex = keywordGridStep(n, state.selectedIndex, delta);
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.floor(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/**
 * Native empty-category grid step (ROP1-B39): shiftCurSel 0x51570 divides by
 * the zero count through __divsi3 0x6a30c (quotient 0), so the idivmod
 * remainder at 0x6a3e8 is `(sel + delta) - 0 * 0` = `sel + delta`.
 */

function keywordEmptyGridMove(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ packId, /** @type {any} */ policy) {
  const active = resolvePatchPolicy(policy);
  if (packId !== 1) return state;
  if (active.isEnabled('ROP1-B39')) {
    active.patchFired({
      id: 'ROP1-B39',
      site: 'secondary-menu.keywordMoveGrid.emptyCategory',
      detail: { delta, selectedIndex: state.selectedIndex },
    });
    return state;
  }
  const selectedIndex = state.selectedIndex + delta;
  return withRevision(Object.freeze({
    ...state, selectedIndex, page: Math.trunc(selectedIndex / KEYWORD_PER_PAGE),
  }), state.ownerRevision ?? 0);
}

/**
 * Pack-1 keyboard category switch (Approved ROP1-B125, S12-01 round 14).
 * Patched rebuilds enabledIds/count/pageCount/selection/page immediately;
 * strict-original records the raw category and lets the next drawBg rebuild,
 * exactly like KeyPressedInTab 0x4c820..0x4c8a4.
 */

/**
 * Approved ROP1-B211 (S05-T04): the two painted category arrows.
 * KeywordMenu_drawTab 0x4c29c..0x4c2c0 draws drawArrow(3, 83, 121) and
 * drawArrow(4, 161, 121); drawArrow 0x3a978 paints a 7x5 box from
 * (cx-2, cy-3) to (cx+2, cy+3) for directions 3/4. The APK's
 * KeywordMenu_checkTouchPoint 0x4c0f4 never tests them; the Pack-1 port
 * accepts the complete painted arrow (union; nothing shrinks) and routes it
 * to the same category rebuild as the three category icons.
 */
export const KEYWORD_CATEGORY_ARROW_ZONES = Object.freeze([
  Object.freeze({ x: 83, y: 119, w: 7, h: 5, delta: -1 }),
  Object.freeze({ x: 157, y: 119, w: 7, h: 5, delta: 1 }),
]);
