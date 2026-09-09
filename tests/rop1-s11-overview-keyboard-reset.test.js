import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import { initOverviewPresentation, overviewKeyboardTabChange } from '../src/render/native-menu-overview.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { exprSource, loadFunctions } from './helpers/host-input-source.js';

const keys = new Map([[-1, 'up'], [-2, 'down'], [50, 'up'], [56, 'down'], [-3, 'left'], [-4, 'right']]);
const vertical = dir => dir === 'up' || dir === 'down';

// GMenuFrame_KeyPressed 0x3b184/0x3b188 initializes the OLD tab before
// key_UpDown 0x515f0 moves it. GMenuFrame_initTemp(0) 0x3b134 reaches
// ItemMenu_InitTemp 0x4ab1c: state0 makes isSelectedMergeItem 0x4b414
// false, so ItemMenu_drawBg 0x4afe8 draws child4 instead of child5.
test('S11-R3-02 original overview keys reset only the old item tab, and the model matches', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const rows = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--keyboard'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.equal(rows.length, 90);
  for (const row of rows) {
    const dir = keys.get(row.key), reset = row.oldTab === 0 && vertical(dir);
    const label = `slot${row.slot} tab${row.oldTab} key${row.key}`;
    const expectedTab = (row.oldTab + (dir === 'up' ? 4 : dir === 'down' ? 1 : 0)) % 5;
    assert.equal(row.before.state, 2, label);
    assert.equal(row.before.armed, 1, label);
    assert.equal(row.after.state, reset ? 0 : 2, label);
    assert.equal(row.after.ingredient, row.slot, 'InitTemp leaves the ingredient byte but disables its state');
    assert.equal(row.after.armed, reset ? 0 : 1, label);
    assert.equal(row.tab, expectedTab, label);
    assert.equal(row.child, reset ? 4 : 5, label);
    assert.deepEqual(row.initTempTabs, vertical(dir) ? [row.oldTab] : [], label);

    const inventory = Array(15).fill(-1); inventory[row.slot] = 13;
    const resets = [];
    const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory }),
      onItemInitTemp: () => resets.push(menu.snapshot()) });
    menu.open(0); menu.confirm();
    menu.touchTab(1);
    if (row.oldTab !== 1) menu.touchTab(row.oldTab);
    menu.syncExternal({ mergeFirst: row.slot });
    assert.equal(menu.snapshot().mergeFirst, row.slot);
    menu.move(dir);
    assert.equal(menu.snapshot().tab, row.tab, label);
    assert.equal(menu.snapshot().mergeFirst, row.after.armed ? row.slot : null, label);
    assert.deepEqual(resets.map(snap => [snap.tab, snap.mergeFirst]), reset ? [[0, null]] : [], label);
    const drawSnap = menu.snapshot().tab === 0 ? menu.snapshot() : { ...menu.snapshot(), tab: 0 };
    const draws = describeNativeMenuDraw(drawSnap, { inventory }, null,
      { mergeFirst: menu.snapshot().mergeFirst }).draws;
    assert.equal(draws.find(op => op.op === 'slot' && op.slot === row.slot)?.child, row.child, label);
  }
});

function host({ focused = false } = {}) {
  const h = inventoryHost({ item: 13, focused }), { c } = h;
  Object.assign(c, { overviewPresentation: initOverviewPresentation(), overviewKeyboardTabChange });
  loadFunctions(c, ['overviewPresentationOnKeyboardTabChange']);
  // Execute the production createNativeMenu options, including the host
  // draft-reset callback, rather than supplying a test implementation.
  const menu = vm.runInContext(exprSource('nativeMenu'), c);
  c.nativeMenu = menu;
  menu.open(0); menu.confirm();
  c.armedCombineSlot = 0; menu.syncExternal({ mergeFirst: 0 });
  c.handleMenuEffect(menu.touchTab(1));
  c.handleMenuEffect(menu.touchTab(0));
  return { ...h, menu };
}

function assertResetPreview(h) {
  assert.equal(h.menu.snapshot().mergeFirst, null);
  assert.equal(h.c.armedCombineSlot, null);
  h.c.handleMenuEffect(h.menu.touchTab(0));
  const draws = describeNativeMenuDraw(h.menu.snapshot(), h.session.snapshot(), h.c.catalogs,
    { mergeFirst: h.c.armedCombineSlot }).draws;
  assert.equal(draws.find(op => op.op === 'slot' && op.slot === 0)?.child, 4);
  assert.equal(h.roomKeys.length, 0, 'overview key stays with the menu');
}

test('S11-R3-02 actual keydown clears model and host drafts for arrows, keypad, focus and repeat', () => {
  // Numeric directions follow the existing PC keypad adaptation: 2 down, 8 up.
  for (const [key, code, tab] of [['ArrowUp', 'ArrowUp', 4], ['ArrowDown', 'ArrowDown', 1],
    ['2', 'Digit2', 1], ['8', 'Digit8', 4], ['2', 'Numpad2', 1], ['8', 'Numpad8', 4],
    ['2', '', 1], ['8', '', 4]]) {
    for (const focused of [false, true]) for (const repeat of [false, true]) {
      const h = host({ focused });
      h.send(key, repeat, { code });
      assert.equal(h.menu.snapshot().tab, tab, `${code || key} focused=${focused} repeat=${repeat}`);
      assertResetPreview(h);
    }
  }
});

test('S11-R3-02 mounted keyboard callbacks also clear both drafts before the next item preview', () => {
  for (const dir of ['up', 'down']) {
    const h = host(), { c } = h;
    let handlers;
    Object.assign(c, { ensureNativeMenuLayer: () => c.nativeMenuLayer,
      syncFrameErrorOwnership() {},
      mountNativeMenuLayer: (_doc, _layer, _menu, _snap, _catalogs, options) => { handlers = options; },
    });
    loadFunctions(c, ['syncNativeMenuLayer']);
    c.syncNativeMenuLayer();
    assert.equal(typeof handlers?.onKey, 'function');
    handlers.onKey(dir);
    assertResetPreview(h);
  }
});

test('S11-R3-02 (Approved ROP1-B32): pointer tab entry clears ingredient; leaf arrows retain active ingredient', () => {
  for (const [oldTab, key] of [[1, 'ArrowUp'], [4, 'ArrowDown']]) {
    const h = host();
    h.menu.touchTab(oldTab);
    h.send(key);
    assert.equal(h.menu.snapshot().tab, 0);
    // Approved ROP1-B32: pointer tab touch clears the armed merge
    assert.equal(h.menu.snapshot().mergeFirst, null);
    assert.equal(h.c.armedCombineSlot, null);
  }
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    const h = host();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 });
    h.send(key);
    assert.equal(h.menu.snapshot().mergeFirst, 0, key);
    assert.equal(h.c.armedCombineSlot, 0, key);
  }
});

test('S11-R3-02 packs2-6 preserve their existing overview movement and never run the pack1 reset callback', () => {
  for (let pack = 2; pack <= 6; pack++) for (let tab = 0; tab < 5; tab++) {
    for (const dir of ['up', 'down']) {
      const calls = [];
      const menu = createNativeMenu({ isPack1: () => pack === 1, onItemInitTemp: () => calls.push('reset') });
      menu.open(tab); menu.syncExternal({ mergeFirst: 0 }); menu.move(dir);
      assert.equal(menu.snapshot().mergeFirst, null);
      assert.equal(menu.snapshot().tab, (tab + (dir === 'up' ? 4 : 1)) % 5);
      assert.deepEqual(calls, []);
    }
  }
});
