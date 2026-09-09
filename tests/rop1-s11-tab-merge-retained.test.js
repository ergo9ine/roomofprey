import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

// Approved ROP1-B32 (S11-R3-02): GMenuFrame_checkPointGameMenuIcon 0x3b34c
// -> Initialize 0x3b208 resets the other leafs but retains ItemMenu state2
// and _itemPopupEnable[0]. ItemMenu_drawBg 0x4afd8..0x4b004 draws child5;
// the entered Render 0x4b0dc..0x4b138 still draws armed cursor child2.
test('S11-R3-02 original tab touch retains the ingredient, retiring frame and overview preview', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const armed = { state: 2, ingredient: 0, selected: 0, armed: 1 };
  for (const key of ['before', 'pressed', 'afterTab', 'released']) assert.deepEqual(native[key], armed);
  assert.deepEqual(native.oldFrame, { slot: 5, marker: 2 });
  assert.deepEqual(native.preview, { state: armed, slot: 5 });
  for (const key of ['reentered', 'cancelled', 'reset']) {
    assert.equal(native[key].state, 0, key);
    assert.equal(native[key].armed, 0, key);
  }
});

test('S11-R3-02 (ROP1-B32) pack1 model clears merge across tab selection', () => {
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory: [13] }) });
  menu.open(0); menu.confirm(); menu.syncExternal({ mergeFirst: 0 });
  menu.touchTab(1);
  // Approved ROP1-B32 (S11-R3-02): touch tab switch clears mergeFirst. Failed at base (was 0).
  assert.equal(menu.snapshot().mergeFirst, null);
  menu.touchTab(0);
  assert.equal(menu.snapshot().leaf, false);
  assert.equal(menu.snapshot().mergeFirst, null);
  menu.confirm();
  assert.equal(menu.snapshot().mergeFirst, null, 'ItemMenu_OnMsgOpen(1) calls ItemMenu_init 0x4b2e4');
  menu.syncExternal({ mergeFirst: 0 });
  assert.equal(menu.cancel().effect, 'combine-cancel', 'the owner delegates merge cancel to the host');
});

test('S11-R3-02 other packs keep clearing their merge draft on a tab switch', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const menu = createNativeMenu({ isPack1: () => pack === 1, getSnapshot: () => ({ inventory: [13] }) });
    menu.open(0); menu.confirm(); menu.syncExternal({ mergeFirst: 0 }); menu.touchTab(1);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack}`);
  }
});

function host() {
  const h = inventoryHost({ item: 13 }), { c, menu } = h;
  const draws = [];
  Object.assign(c, { describeNativeMenuDraw, nativeTitleReturnOwnsInput: () => false,
    pendingNativeQuitSave: null, stampMenuPaintIdentity() {},
    charSelRenderPoint: () => null, commitSecondaryRenderPoint: () => {},
    renderer: { present() {}, invalidate() {} },
    paintNativeMenu: (_renderer, plan, _assets, _texts, opts) => draws.push({ plan, part: opts.part }),
  });
  loadFunctions(c, ['handleNativeMenuPointer', 'itemMenuRenderPoint', 'commitMenuComposition', 'itemMenuAcquireAfterPoint']);
  c.armedCombineSlot = 0; menu.syncExternal({ mergeFirst: 0 });
  const renderTab = tab => {
    const snap = menu.snapshot();
    const prepared = { ...snap, acquireGen: 0, acquireHead: null, acquire: null,
      secondary: null, notice: null, assets: {}, texts: {},
      ops: describeNativeMenuDraw(snap, h.session.snapshot(), c.catalogs, { mergeFirst: c.armedCombineSlot }) };
    c.queueItemMenuPoint({ x: 20, y: 100 + 22 * tab });
    assert.equal(c.paintOwner.begin(c.request), true);
    try { assert.equal(c.commitMenuComposition(prepared, c.request, true), 'painted'); }
    finally { c.paintOwner.finish(c.request); }
  };
  return { ...h, draws, renderTab };
}

test('S11-R3-02 (ROP1-B32) actual host retiring ItemMenu frame clears armed slot after owner changes', () => {
  const h = host(); h.renderTab(1);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);
  // Approved ROP1-B32 (S11-R3-02): touch tab switch clears armed combine slot. Failed at base (was 0).
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
  h.c.handleMenuEffect(h.menu.touchTab(0));
  const preview = describeNativeMenuDraw(h.menu.snapshot(), h.session.snapshot(), h.c.catalogs,
    { mergeFirst: h.c.armedCombineSlot }).draws;
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 0).child, 4);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
  h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 });
  h.c.handleMenuEffect(h.menu.cancel());
  assert.equal(h.c.armedCombineSlot, null, 'actual native cancel boundary clears the retained ingredient');
  assert.equal(h.menu.snapshot().mergeFirst, null);
});

test('S11-R3-02 (ROP1-B32) returning through another secondary leaf clears the item preview ingredient', () => {
  const h = host(); h.renderTab(1);
  Object.assign(h.c, {
    secondary: { owner: { isLive: () => true }, kind: 'char', phase: 'ingame', detail: null },
    secondaryTabIconDecision: () => 'switch', resetOverviewPresentation() {},
  });
  loadFunctions(h.c, ['secondaryTabIconTo']);
  h.c.secondaryTabIconTo(0);
  // Approved ROP1-B32 (S11-R3-02): secondary tab switch clears armed combine slot. Failed at base (was 0).
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
});

// Approved ROP1-B33 (S11-R4-01): GMenuFrame_Finalize 0x3b140 and GMenuFrame_Initialize 0x3b208
// retain _itemMenuState and _itemPopupEnable[0] across notebook close and reopen.
// isSelectedMergeItem 0x4b400 returns true and ItemMenu_drawBg 0x4afd8 draws child5
// on the armed slot in the reopened overview; ItemMenu_init 0x4b2e4 clears it on bag entry.
test('S11-R4-01 original merge highlight survives notebook close and reopen until bag entry', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--reopen'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const armed = { state: 2, ingredient: 0, selected: 0, armed: 1 };
  assert.deepEqual(native.armed, armed);
  assert.deepEqual(native.tab1, armed);
  assert.deepEqual(native.closed, armed, 'GMenuFrame_Finalize 0x3b140 retains armed merge state');
  assert.deepEqual(native.reopened, armed, 'GMenuFrame_Initialize 0x3b208 retains armed merge state');
  assert.deepEqual(native.overviewDraw, { slot0: 5, slot1: 4 }, 'ItemMenu_drawBg 0x4afd8 draws child5 for slot 0');
  assert.deepEqual(native.reentered, { state: 0, ingredient: 0, selected: 0, armed: 0 },
    'ItemMenu_OnMsgOpen 0x4b320 calls ItemMenu_init 0x4b2e4 and resets state to 0');
});

test('S11-R4-01 (ROP1-B33) pack1 model clears merge highlight across notebook close and reopen', () => {
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory: [13] }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: 0 });
  menu.close(true);
  // Approved ROP1-B33 (S11-R4-01): close clears mergeFirst. Failed at base (was 0).
  assert.equal(menu.snapshot().mergeFirst, null, 'GMenuFrame_Finalize clears mergeFirst per Approved ROP1-B33');
  menu.open(0);
  assert.equal(menu.snapshot().mergeFirst, null, 'GMenuFrame_Initialize clears mergeFirst per Approved ROP1-B33');
  assert.equal(menu.snapshot().leaf, false);
  const preview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, { mergeFirst: menu.snapshot().mergeFirst }).draws;
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 0).child, 4);
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 1).child, 4);
  menu.confirm();
  assert.equal(menu.snapshot().mergeFirst, null, 'ItemMenu_init 0x4b2e4 clears mergeFirst upon entering bag');
  assert.equal(menu.snapshot().leaf, true);
});

test('S11-R4-01 packs2-6 clear merge draft across notebook close and reopen', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const menu = createNativeMenu({ isPack1: () => pack === 1, getSnapshot: () => ({ inventory: [13] }) });
    menu.open(0);
    menu.confirm();
    menu.syncExternal({ mergeFirst: 0 });
    menu.close(true);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack} close`);
    menu.open(0);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack} reopen`);
  }
});

test('S11-R4-01 (ROP1-B33) host clears armed highlight across close and reopen', () => {
  for (const pack of [1, 2]) {
    const h = inventoryHost({ pack, item: 13 }), { c, menu } = h;
    if (pack !== 1) h.session.gamePack = { ...h.session.gamePack, id: pack };
    c.pauseTimer = () => {};
    c.retainedNativePlaytimePaused = false;
    c.lastPlaytimeTick = 0;
    c.playtimeMs = 0;
    c.choiceOwner = null;
    c.resetOverviewPresentation = () => {};
    c.renderGame = () => {};
    loadFunctions(c, ['handleMenuEffect', 'closeNativeMenu', 'clearMenuDrafts', 'commitNativeMenuOpen']);

    c.armedCombineSlot = 0;
    menu.syncExternal({ mergeFirst: 0 });

    assert.equal(c.closeNativeMenu(), true);
    assert.equal(menu.isOpen(), false);
    // Approved ROP1-B33 (S11-R4-01): closing menu clears armedCombineSlot and mergeFirst. Failed at base (was 0 for pack 1).
    assert.equal(c.armedCombineSlot, null);
    assert.equal(menu.snapshot().mergeFirst, null);

    assert.equal(c.commitNativeMenuOpen(0), true);
    assert.equal(menu.isOpen(), true);

    const draws = describeNativeMenuDraw(menu.snapshot(), h.session.snapshot(), c.catalogs, { mergeFirst: c.armedCombineSlot }).draws;
    const slot0 = draws.find(op => op.op === 'slot' && op.slot === 0);

    assert.equal(c.armedCombineSlot, null);
    assert.equal(menu.snapshot().mergeFirst, null);
    assert.equal(slot0.child, 4, 'reopened overview draws child 4 for unhighlighted slot 0');
  }
});
