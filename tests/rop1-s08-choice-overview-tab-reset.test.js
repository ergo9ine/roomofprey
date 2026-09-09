import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu, inCancel, overviewTabAt, inOverviewContent,
  resolveMenuAction } from '../src/ui/native-menu.js';
import { buildCharacterRows, buildKeywordEnabledIds, createCharacterList,
  createKeywordMenu } from '../src/ui/native-secondary-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  initOverviewPresentation,
  overviewFullInitialize,
} from '../src/render/native-menu-overview.js';
import { loadFunctions } from './helpers/host-input-source.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function pack2(states) {
  const bank = new Array(Math.ceil(states.length / 4)).fill(0);
  states.forEach((state, id) => { bank[id >> 2] |= state << ((3 - (id & 3)) * 2); });
  return bank;
}
const charStates = Array(25).fill(1);
const keywordStates = Array(80).fill(0);
for (const id of [0, 1, 4, 5]) keywordStates[id] = 2;
const keywordContext = { keywordStates, catalogs, packId: 1 };

/**
 * Harness: the real canvas router (handleNativeMenuPointer), the real host
 * effect handler (handleMenuEffect) and the real overview preview builder
 * (currentOverviewPreview) run in a VM with the production menu owner.
 */
function makeHost({ choiceRef, tab }) {
  const snap = { inventory: [], switches: {
    char: pack2(charStates), keywords: pack2(keywordStates),
  } };
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => snap });
  menu.open(tab, { choiceRef });
  const c = vm.createContext({
    GAME_PACK: { id: 1 },
    session: { gamePack: { id: 1 }, snapshot: () => snap },
    request: 1, secondary: null, nativeMenu: menu,
    resolveMenuAction, inCancel, overviewTabAt, inOverviewContent,
    requestMenuPaint() {}, syncChrome() {}, notify() {},
    armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    admittedCharSelRender: null, menuAcquireQueue: [],
    overviewPresentation: initOverviewPresentation(),
    catalogs, buildCharacterRows, buildCharacterOverviewOps, buildKeywordOverviewOps,
    buildOptionsOverviewOps, overviewFullInitialize,
    keywordPlanContext: () => keywordContext,
    buildKeywordEnabledIds,
  });
  return { c, menu, snap };
}

function loadOwners(c) {
  loadFunctions(c, ['resetOverviewPresentation', 'decodePacked2', 'currentOverviewPreview',
    'handleMenuEffect', 'handleNativeMenuPointer']);
  return c;
}

function retainBoth(c, menu) {
  const rows = buildCharacterRows(charStates, catalogs);
  const charLeaf = createCharacterList({ rows, selectedIndex: 5 });
  const kwLeaf = createKeywordMenu({ ...keywordContext, category: 1, focus: 'grid', selectedIndex: 7 });
  c.overviewPresentation = captureKeywordLeafForOverview(
    captureCharLeafForOverview(initOverviewPresentation(), charLeaf), kwLeaf);
  menu.keywordEnabledSlots = kwLeaf.enabledSlots;
  menu.keywordCategory = 1;
}

// GMenuFrame_checkTouchPoint 0x3b434..0x3b450 compares the icon hit with
// _gameMenu.sel and calls GMenuFrame_OnMsgGameMenu 0x3b2b8 whenever it
// differs; 0x3b2bc calls GMenuFrame_Initialize 0x3b208, which runs
// CharMenu_init(1,0) 0x3b21c (closeMenu 0x51568 clears the selected index)
// and KeywordMenu_init(0)/KeywordMenu_initTemp 0x3b228..0x3b230 (category
// byte 0). The ordinary branch 0x3b3ec..0x3b400 only moves the menu
// selection through Menu_ProcessTouchMenuList 0x51c64.
test('S08-01 choice-reference pointer tab change reinitializes character pages and keyword categories', () => {
  const h = makeHost({ choiceRef: true, tab: 1 }), { c, menu, snap } = h;
  loadOwners(c);
  retainBoth(c, menu);
  assert.equal(c.overviewPresentation.char.selectedIndex, 5);
  assert.equal(c.overviewPresentation.char.page, 1);
  assert.equal(c.overviewPresentation.keyword.category, 1);

  // Leave the character leaf on selection5/page2, touch keyword (20,146),
  // then character (20,124).
  c.handleNativeMenuPointer({ x: 20, y: 146 });
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(menu.snapshot().tab, 1);
  assert.equal(c.overviewPresentation.char.selectedIndex, 0);
  assert.equal(c.overviewPresentation.char.page, 0);
  assert.equal(c.overviewPresentation.keyword.category, 0);
  assert.equal(menu.keywordCategory, 0);

  const rows = buildCharacterRows(charStates, catalogs);
  const charPreview = c.currentOverviewPreview(1, snap);
  assert.equal(charPreview.page, 0);
  assert.equal(charPreview.selectedIndex, 0);
  assert.equal(charPreview.ops[0].text, rows[0].name);
  assert.notEqual(charPreview.ops[0].text, rows[5].name);

  const kwPreview = c.currentOverviewPreview(2, snap);
  assert.equal(kwPreview.category, 0);
  assert.equal(kwPreview.selectedIndex, 0);
  assert.deepEqual(kwPreview.ops.slice(0, 3).map(op => op.child), [6, 4, 5]);
});

test('S08-01 choice-reference keyword round trip resets the retained category and rebuilds first-category art', () => {
  const h = makeHost({ choiceRef: true, tab: 2 }), { c, menu, snap } = h;
  loadOwners(c);
  retainBoth(c, menu);

  // Leave the keyword leaf on category1, touch character (20,124), then
  // keyword (20,146).
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  c.handleNativeMenuPointer({ x: 20, y: 146 });
  assert.equal(menu.snapshot().tab, 2);
  assert.equal(c.overviewPresentation.keyword.category, 0);
  assert.equal(c.overviewPresentation.keyword.selectedIndex, 0);
  assert.equal(menu.keywordCategory, 0);

  const kwPreview = c.currentOverviewPreview(2, snap);
  assert.equal(kwPreview.category, 0);
  assert.equal(kwPreview.selectedIndex, 0);
  assert.deepEqual(kwPreview.ops.slice(0, 3).map(op => op.child), [6, 4, 5]);
  assert.deepEqual(kwPreview.enabledIds, buildKeywordEnabledIds(keywordStates, 0, catalogs));
  assert.equal(c.overviewPresentation.char.selectedIndex, 0, 'full Initialize also resets character pages');
  assert.equal(c.overviewPresentation.char.page, 0);
});

test('S08-01 ordinary notebook pointer tabs keep their retained character page and keyword category', () => {
  const h = makeHost({ choiceRef: false, tab: 1 }), { c, menu, snap } = h;
  loadOwners(c);
  retainBoth(c, menu);

  c.handleNativeMenuPointer({ x: 20, y: 146 });
  c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(menu.snapshot().tab, 1);
  assert.equal(c.overviewPresentation.char.selectedIndex, 5);
  assert.equal(c.overviewPresentation.char.page, 1);
  assert.equal(c.overviewPresentation.keyword.category, 1);
  assert.equal(menu.keywordCategory, 1);
  assert.equal(c.currentOverviewPreview(1, snap).page, 1);
  assert.deepEqual(c.currentOverviewPreview(2, snap).ops.slice(0, 3).map(op => op.child), [3, 7, 5]);
});
