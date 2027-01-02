// @ts-check
import { resolvePatchPolicy } from './shared.js';
import { withRevision } from './owner.js';
import { KEYWORD_GRID_COLS, buildKeywordEnabledIds, keywordPageCount, keywordMoveGrid } from './keyword-state.js';

function keywordCategoryKeyState(/** @type {any} */ state, /** @type {any} */ category, /** @type {any} */ context) {
  const active = resolvePatchPolicy(context.patchPolicy);
  if (!active.isEnabled('ROP1-B125')) {
    return {
      state: withRevision(Object.freeze({
        ...state, category, pendingCategory: category,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  const keywordStates = context.keywordStates ?? null;
  const enabledIds = (keywordStates && context.catalogs)
    ? buildKeywordEnabledIds(keywordStates, category, context.catalogs)
    : state.enabledIds;
  active.patchFired({
    id: 'ROP1-B125',
    site: 'secondary-menu.keywordKey.categoryChange',
    detail: { category, count: enabledIds.length },
  });
  return {
    state: withRevision(Object.freeze({
      ...state,
      category,
      pendingCategory: null,
      enabledIds,
      enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
      selectedIndex: 0,
      page: 0,
      pageCount: keywordPageCount(enabledIds),
      count: enabledIds.length,
    }), state.ownerRevision ?? 0),
    effect: null,
  };
}

/**
 * Keyword keys. Category focus: left/right/4/6 cycle mod 3; OK/5 or
 * down/8 enters grid only if count > 0; up ignored; cancel -> overview.
 * Grid focus: arrows navigate; up from whole-list indices 0..4 enters
 * category focus; cancel enters category focus; OK opens detail
 * (including state1 placeholders).
 */

export function keywordKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'keyword-menu') throw new TypeError('secondary-menu: keyword-menu required');
  if (state.focus === 'category') return keywordCategoryKey(state, key, context);
  return keywordGridKey(state, key, context);
}

function keywordCategoryKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  if (key === -3 || key === 4 || key === -4 || key === 6) return keywordCategoryCycleKey(state, key, context);
  if (key === -5 || key === 5 || key === -2 || key === 8) return keywordCategoryEnterKey(state);
  if (key === -16) return { state, effect: Object.freeze({ type: 'close', reason: 'notebook-overview' }) };
  return { state, effect: null };
}

function keywordCategoryEnterKey(/** @type {any} */ state) {
  if (state.enabledIds.length === 0) return { state, effect: null };
  return {
    state: withRevision(Object.freeze({ ...state, focus: 'grid' }), state.ownerRevision ?? 0),
    effect: null,
  };
}

function keywordCategoryCycleKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  const delta = (key === -3 || key === 4) ? -1 : 1;
  const category = (state.category + delta + 3) % 3;
  const keywordStates = context.keywordStates ?? null;
  if (context.packId === 1) {
    // Approved ROP1-B125 (S12-01, round 14): the APK KeyPressedInTab 0x4c820..0x4c8a4 left count and selection intact until drawBg; the port rebuilds category enabledIds, count and selection immediately.
    return keywordCategoryKeyState(state, category, context);
  }
  if (keywordStates && context.catalogs) {
    const enabledIds = buildKeywordEnabledIds(keywordStates, category, context.catalogs);
    return {
      state: withRevision(Object.freeze({
        ...state, category, enabledIds, selectedIndex: 0, page: 0,
        enabledSlots: Object.freeze((state.enabledSlots ?? Array(81).fill(0)).map((/** @type {any} */ id, /** @type {any} */ i) => enabledIds[i] ?? id)),
        pageCount: keywordPageCount(enabledIds), count: enabledIds.length,
      }), state.ownerRevision ?? 0),
      effect: null,
    };
  }
  return {
    state: withRevision(Object.freeze({ ...state, category }), state.ownerRevision ?? 0),
    effect: Object.freeze({ type: 'keyword-category', category }),
  };
}

function keywordGridKey(/** @type {any} */ state, /** @type {any} */ key, /** @type {any} */ context) {
  if (key === -1 || key === 2) return keywordGridUpKey(state, context);
  if (key === -2 || key === 8) return keywordGridMove(state, KEYWORD_GRID_COLS, context);
  if (key === -3 || key === 4) return keywordGridMove(state, -1, context);
  if (key === -4 || key === 6) return keywordGridMove(state, 1, context);
  if (key === -16) {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  if (key === -5 || key === 5) return keywordGridOkKey(state, context);
  return { state, effect: null };
}

function keywordGridMove(/** @type {any} */ state, /** @type {any} */ delta, /** @type {any} */ context) {
  return { state: keywordMoveGrid(state, delta, context.packId, context.patchPolicy), effect: null };
}

function keywordGridUpKey(/** @type {any} */ state, /** @type {any} */ context) {
  // Native KeywordMenu_KeyPressed 0x4c970..0x4c988: ldrsb r3, [r3, #3]; cmp r3, #4; bgt.
  // Signed byte comparison: values <= 4 (including negative values) switch to category focus.
  const toCategory = context.packId === 1
    ? ((state.selectedIndex << 24) >> 24) <= 4
    : (state.selectedIndex >= 0 && state.selectedIndex <= 4);
  if (toCategory) {
    return { state: withRevision(Object.freeze({ ...state, focus: 'category' }), state.ownerRevision ?? 0), effect: null };
  }
  return { state: keywordMoveGrid(state, -KEYWORD_GRID_COLS, context.packId, context.patchPolicy), effect: null };
}

function keywordGridOkKey(/** @type {any} */ state, /** @type {any} */ context) {
  // Approved ROP1-B98 (S12-V01, round 8): the APK indexed _enAbledKeywordIdx[sel & 0xff] out of bounds on OK; the port ignores out-of-range selections.
  if (!Number.isInteger(state.selectedIndex) || state.selectedIndex < 0 || state.selectedIndex >= state.enabledIds.length) {
    return { state, effect: null };
  }
  const id = state.enabledIds[state.selectedIndex];
  if (id === undefined) return { state, effect: null };
  return { state, effect: openKeywordDetailEffect(state, id, state.selectedIndex, context) };
}

/**
 * Detail-open intent. Native entry (`0x4bdd4..0x4bde4`) calls
 * `setSwitchKeywordRead@0x3b7dc` when OPENING a state2 detail (2->3);
 * state1 stays missing and state3 needs no mutation. The host applies
 * the read through the existing keyword owner synchronously on open;
 * dismissal always closes with snapshot/selection unchanged. Pure:
 * no live VM write happens here.
 */

export function openKeywordDetailEffect(/** @type {any} */ state, /** @type {any} */ id, /** @type {any} */ listIndex, /** @type {any} */ context = {}) {
  if (!Number.isInteger(id) || id < 0 || id > 80) throw new RangeError('secondary-menu: bad keyword id');
  const keywordStates = context.keywordStates ?? null;
  const markRead = keywordStates ? keywordStates[id] === 2 : null;
  return Object.freeze({ type: 'open-keyword-detail', id, listIndex, markRead });
}
