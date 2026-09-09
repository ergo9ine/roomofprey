import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  createKeywordMenu,
  keywordKey,
  keywordTouch,
} from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(
  new URL('../public/assets/catalogs.json', import.meta.url), 'utf8',
)));

function pageTwoFixture() {
  const categoryIds = [];
  for (let id = 0; id < 80; id++) {
    if (getKeywordCategory(catalogs, id) === 1) categoryIds.push(id);
  }
  const keywordStates = new Array(80).fill(0);
  for (const id of categoryIds.slice(0, 30)) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId: 1 };
  let menu = createKeywordMenu({
    keywordStates, catalogs, category: 1, focus: 'grid', selectedIndex: 0,
  });
  for (let row = 0; row < 5; row++) menu = keywordKey(menu, -2, context).state;
  assert.equal(menu.selectedIndex, 25);
  assert.equal(menu.page, 1);
  const topLeft = keywordMenuPlan(menu, context).ops.find(
    (op) => op.op === 'touch-zone' && op.listIndex === 25,
  );
  assert.ok(topLeft, 'page 2 top-left cell has a touch zone');
  // Approved ROP1-B212 (S05-T05) / ROP1-B219 (S05-T12): the plan's Pack-1
  // zone is state-aware (selected mark + NEW badge), so its corner is not a
  // stable interior point for a different focus state. These tests exercise
  // B35 page-2 selection, not the art union: use the native cell interior.
  return { context, menu, x: 66 + 1 + 5, y: 138 + 1 + 5 };
}

test('ROP1-B35 (S12-03) Pack 1 page-2 keyboard selection stays on page 2 after touch', () => {
  // Native Menu_ProcessTouchTable 0x51d30 (0x51e68..0x51e74) stored only row*5+col;
  // approved ROP1-B35 adds pageStart to select the visible item on page 2.
  const { context, menu, x, y } = pageTwoFixture();
  const touched = keywordTouch(menu, x, y, context);
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: menu.enabledIds[25],
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state, menu);
});

test('ROP1-B35 (S12-03) Pack 1 category-focus page-2 touch enters grid directly when already on cell 25', () => {
  // Native Menu_ProcessTouchTable 0x51d30; approved ROP1-B35 keeps index 25.
  const { context, menu, x, y } = pageTwoFixture();
  const cancelled = keywordKey(menu, -16, context);
  assert.equal(cancelled.state.focus, 'category');
  assert.equal(cancelled.state.selectedIndex, 25);
  assert.equal(cancelled.state.page, 1);

  const first = keywordTouch(cancelled.state, x, y, context);
  assert.equal(first.effect, null);
  assert.equal(first.state.focus, 'grid');
  assert.equal(first.state.selectedIndex, 25);
  assert.equal(first.state.page, 1);
});

test('non-Pack-1 page-2 touch keeps the global selection behavior', () => {
  const { context, menu, x, y } = pageTwoFixture();
  const touched = keywordTouch(menu, x, y, { ...context, packId: 2 });
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: menu.enabledIds[25],
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state, menu);
});

test('ROP1-B35 (S12-03) the shipped 43-row story category stays on page2/ID42', () => {
  // Menu_ProcessTouchTable 0x51d54..0x51d64 uses the page for row count;
  // 0x51e68..0x51e74 stored only row*5+col; approved ROP1-B35 preserves page 2 index 25.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  const menu = createKeywordMenu({ ...context, category: 1, focus: 'grid', selectedIndex: 25 });
  assert.equal(menu.count, 43);
  assert.equal(menu.enabledIds[25], 42);
  assert.equal(menu.page, 1);
  const touched = keywordTouch(menu, 66, 138, context);
  assert.deepEqual(touched.effect, {
    type: 'open-keyword-detail',
    id: 42,
    listIndex: 25,
    markRead: true,
  });
  assert.equal(touched.state.selectedIndex, 25);
  assert.equal(touched.state.page, 1);
});
