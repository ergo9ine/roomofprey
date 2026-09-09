import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

// GMenuFrame_SetElementFunc 0x3af98 installs PointXY 0x4df7c.
// Render 0x3b488/0x3b4f4 consumes DOWN through checkTouchPoint 0x3b368;
// the overview selects a different tab or confirms its current item tab
// / content before release. MainFrame_NullPoint 0x4d97c makes UP inert.
test('S11-V01 original ordinary overview tab and bag entry act during Render before release', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--overview'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const expected = [
    { tab: 1, owner: 'overview' }, { tab: 1, owner: 'overview' },
    { tab: 0, owner: 'overview' }, { tab: 0, owner: 'overview' },
    { tab: 0, owner: 'overview' }, { tab: 0, owner: 'item' }, { tab: 0, owner: 'item' },
  ];
  assert.deepEqual(native.content, expected);
  assert.deepEqual(native.sameTab, expected);
});

function host({ pack = 1, tab = 1 } = {}) {
  const h = inventoryHost({ pack, item: 13 }), { c, menu } = h, { doc, layer } = menuDocument();
  if (pack !== 1) h.session.gamePack = { ...h.session.gamePack, id: pack };
  menu.close(); menu.open(tab);
  Object.assign(c, { document: doc, nativeMenuLayer: layer, mountNativeMenuLayer,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {}, menuRecipients: () => [],
    describeNativeMenuDraw, validateNativeMenuAssets, stampMenuPaintIdentity() {}, renderGame() {}, console,
  });
  loadFunctions(c, ['syncNativeMenuLayer', 'overviewMenuOwnsPoint', 'queueOverviewMenuPoint',
    'overviewPointPaintTab', 'beginOverviewMenuRender', 'handleNativeMenuPointer', 'eventLogicalPoint']);
  const mount = () => c.syncNativeMenuLayer();
  const button = (action, tabId) => layer.children.find(el => el.attrs['data-menu-action'] === action
    && (tabId === undefined || Number(el.attrs['data-tab']) === tabId));
  const render = (scheduled = true) => {
    const snap = menu.snapshot(), point = c.pendingOverviewMenuPoint;
    const art = { w: 1, h: 1 };
    const prepared = { ...snap, secondary: null, overviewPoint: point,
      overviewPaintTab: c.overviewPointPaintTab(snap, point),
      assets: { noteImages: Array(19).fill(art), noteParts: Array(81).fill({}),
        rmni: Array(10).fill(art), rmnt: Array(5).fill(art), rmgm: Array(7).fill(art),
        rmi: Array(14).fill(art), rpt1: Array(10).fill(art) } };
    assert.equal(c.paintOwner.begin(c.request), true);
    try { assert.equal(c.beginOverviewMenuRender(prepared, c.request, scheduled), true); }
    finally { c.paintOwner.finish(c.request); }
    return prepared;
  };
  mount();
  return { ...h, doc, layer, mount, button, render };
}

const down = (x, y, extra = {}) => ({ pointerType: 'touch', pointerId: 7, button: 0,
  clientX: x, clientY: y, detail: 1, ...extra });

for (const pointerType of ['mouse', 'touch', 'pen']) test(`S11-V01 ordinary ${pointerType} overview tab and content DOWN reach the scheduled owner`, () => {
  const h = host(), tab = h.button('tab', 0);
  tab.fire('pointerdown', down(20, 100, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint?.x, 20);
  assert.equal(h.c.pendingOverviewMenuPoint?.y, 100);
  assert.equal(h.menu.snapshot().tab, 1, 'DOWN queues instead of eagerly selecting');
  h.render(false);
  assert.equal(h.menu.snapshot().tab, 1, 'incidental render cannot consume DOWN');
  h.render();
  assert.equal(h.menu.snapshot().tab, 0, 'scheduled Render acts while the contact is still down');
  tab.fire('pointerup', down(20, 100, { pointerType }));
  tab.fire('click', down(20, 100, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint, null, 'UP and click do not generate another point');
  h.mount();
  const content = h.button('overview-confirm');
  content.fire('pointerdown', down(100, 150, { pointerType }));
  assert.equal(h.menu.snapshot().leaf, false);
  content.fire('pointermove', down(230, 300, { pointerType }));
  content.fire('pointercancel', down(230, 300, { pointerType }));
  h.render();
  assert.equal(h.menu.snapshot().leaf, true, 'slide-off/cancel cannot erase the stored press');
  content.fire('click', down(100, 150, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
});

test('S11-V01 same item tab confirms on DOWN; accessible activation remains a native key', () => {
  const h = host({ tab: 0 });
  h.button('tab', 0).fire('pointerdown', down(20, 100));
  h.render(); assert.equal(h.menu.snapshot().leaf, true);
  const keyboard = host({ tab: 0 });
  keyboard.button('overview-confirm').fire('click', { detail: 0 });
  assert.equal(keyboard.menu.snapshot().leaf, true);
  assert.equal(keyboard.c.pendingOverviewMenuPoint, null);
});

test('S11-V01 the first raw point survives another contact and captures arrival geometry', () => {
  const h = host();
  h.layer.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
  h.button('tab', 0).fire('pointerdown', down(50, 220));
  h.button('overview-confirm').fire('pointerdown', down(210, 320, { pointerId: 8 }));
  assert.equal(h.c.pendingOverviewMenuPoint?.x, 20);
  assert.equal(h.c.pendingOverviewMenuPoint?.y, 100);
  h.layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  h.render();
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, false, 'first contact selects; later content cannot replace it');
});

// DEX touchX0x3c4f8/touchY0x3c548 project before GMenuFrame's
// PointXY callback0x3af98; CSS drawX31 differs from touch marginX32.
test('S08-R3-03 production overview DOWN uses the current full-view adapter', () => {
  const geometry = rop1DisplayGeometry(640, 960);
  const rect = { left: 0, top: 0, width: 640, height: 960 };
  // Approved ROP1-B216 (S05-T09): the character preview target now starts at
  // y116 (drawn sex-symbol top), so this adapter test uses y115 -- one row
  // above the approved target -- to keep exercising the inert point path.
  // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so the
  // x67 edge is at physical 191.8; 191.7 stays at x66 and 191.9000064 is x67.
  for (const [clientX, expected] of [[191.7, 66], [191.9000064, 67]]) {
    const h = host();
    h.c.canvas.rop1DisplayPoint = event => rop1DisplayPoint(event, geometry, rect);
    h.button('overview-confirm').fire('pointerdown', down(clientX, 276));
    assert.equal(h.c.pendingOverviewMenuPoint?.x, expected);
    assert.equal(h.c.pendingOverviewMenuPoint?.y, 115);
    h.render();
    assert.equal(h.menu.snapshot().tab, 1);
    assert.equal(h.menu.snapshot().leaf, false);
  }
});

test('S11-V01 stale controls and non-primary buttons cannot queue into the current overview', () => {
  const h = host(), old = h.button('tab', 0);
  old.fire('pointerdown', down(20, 100, { button: 2 }));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  h.c.request++;
  old.fire('pointerdown', down(20, 100));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  h.c.request--; h.menu.close(); h.menu.open(1);
  old.fire('pointerdown', down(20, 100));
  assert.equal(h.c.pendingOverviewMenuPoint, null, 'old epoch stays inert');
});

test('S11-V01 returning item-tab DOWN clears the armed preview under Approved ROP1-B32', () => {
  const h = host();
  h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 }); h.mount();
  h.button('tab', 0).fire('pointerdown', down(20, 100));
  const prepared = h.render();
  assert.equal(prepared.ops.draws.find(op => op.op === 'slot' && op.slot === 0)?.child, 4,
    'touch tab switch clears armed highlight child5 to normal slot child4 (Approved ROP1-B32)');
});

test('S11-V01 packs2-6 preserve their existing click-only overview wiring', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const h = host({ pack, tab: 0 });
    h.button('overview-confirm').fire('pointerdown', down(100, 150));
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.pendingOverviewMenuPoint, null);
    h.button('overview-confirm').fire('click', down(100, 150));
    assert.equal(h.menu.snapshot().leaf, true, `pack${pack}`);
  }
});
