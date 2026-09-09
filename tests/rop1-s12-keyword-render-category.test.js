import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createKeywordMenu, keywordKey, keywordTouch, keywordCategoryZone } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const context = { catalogs, keywordStates: Array(80).fill(2), packId: 1 };

test('Approved ROP1-B125 (S12-01) right/down/right switches to new category immediately and steps within new grid', () => {
  // Approved ROP1-B125 (S12-01, round 14): the APK KeyPressedInTab 0x4c870..0x4c8c8 only wrote raw type and
  // read the old count until drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0. The port rebuilds immediately.
  const initial = createKeywordMenu(context);
  assert.equal(initial.count, 26);
  let state = keywordKey(initial, -4, context).state;
  assert.equal(state.category, 1);
  assert.equal(state.pendingCategory, null);
  assert.equal(state.count, 43);
  assert.notEqual(state.enabledIds, initial.enabledIds);
  assert.equal(state.enabledIds[0], 74);
  assert.equal(state.selectedIndex, 0);
  state = keywordKey(state, -2, context).state;
  assert.equal(state.focus, 'grid');
  assert.equal(state.selectedIndex, 0);
  state = keywordKey(state, -4, context).state;
  assert.equal(state.selectedIndex, 1);
  assert.equal(state.enabledIds[state.selectedIndex], 73);
  const plan = keywordMenuPlan(state, context);
  assert.equal(plan.renderState.count, 43);
  assert.equal(plan.renderState.selectedIndex, 1);
  assert.equal(plan.renderState.enabledIds[0], 74);
  assert.equal(plan.renderState.pendingCategory, null);
  assert.equal(plan.renderState.focus, 'grid');
  assert.equal(plan.ops.find(op => op.op === 'text').text, catalogs.groups['6'].rows[73].subject);
  assert.equal(keywordKey(plan.renderState, -5, context).effect.id, 73);
});

test('Approved ROP1-B125 (S12-01) down tests the newly selected category count', () => {
  for (const sourceEmpty of [true, false]) {
    const keywordStates = Array(80).fill(0);
    keywordStates[sourceEmpty ? 4 : 5] = 2;
    const ctx = { ...context, keywordStates };
    const initial = createKeywordMenu(ctx);
    let state = keywordKey(initial, -4, ctx).state;
    state = keywordKey(state, -2, ctx).state;
    assert.equal(state.focus, sourceEmpty ? 'grid' : 'category');
    assert.equal(state.count, sourceEmpty ? 1 : 0);
    assert.equal(state.selectedIndex, 0);
  }
});

test('S12-04 category touches rebuild in drawBg after the old list handles input', () => {
  const initial = createKeywordMenu({ ...context, focus: 'grid', selectedIndex: 20 });
  const zone = keywordCategoryZone(1);
  const touched = keywordTouch(initial, zone.x, zone.y, context).state;
  assert.equal(touched.focus, 'category');
  assert.equal(touched.count, 26);
  assert.equal(touched.selectedIndex, 20);
  assert.equal(touched.pendingCategory, 1);
  const rendered = keywordMenuPlan(touched, context).renderState;
  assert.equal(rendered.count, 43);
  assert.equal(rendered.selectedIndex, 0);
});

test('other packs retain immediate category rebuilds', () => {
  const ctx = { ...context, packId: 2 };
  const initial = createKeywordMenu(ctx);
  let state = keywordKey(initial, -4, ctx).state;
  assert.equal(state.count, 43);
  state = keywordKey(state, -2, ctx).state;
  state = keywordKey(state, -4, ctx).state;
  assert.equal(state.enabledIds[state.selectedIndex], 73);
});
