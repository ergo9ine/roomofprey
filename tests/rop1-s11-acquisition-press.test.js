import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { describeAcquisitionDraw, mountNativeAcquisitionLayer } from '../src/ui/native-acquisition.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

// MainFrame_setTouchPoint 0x4df0c stores DOWN; NullPoint 0x4d97c is
// inert on UP. EventMgr_Render 0x39744 -> checkTouchPoint 0x35788 ->
// KeyPressed 0x379d0 closes at 0x354dc. ItemMenu_checkTouchPoint
// 0x4ab84..0x4aba8 forces the same -5 for menu acquisitions.
test('S11-R3-01 original event/menu acquisition closes at the touch consumer while still held', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-acquisition-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  for (const owner of ['event', 'item']) for (let type = 0; type < 3; type++) {
    assert.deepEqual(native[owner][type], [[type, 13, 0], [type, 13, 0], [-1, -1, -1], [-1, -1, -1]]);
  }
});

const down = (extra = {}) => ({ pointerId: 7, pointerType: 'touch', button: 0,
  clientX: 100, clientY: 150, detail: 1, ...extra });
const model = describeAcquisitionDraw({ type: 0, itemId: 13, name: 'cutter', common: 'item' });

for (const pointerType of ['mouse', 'touch', 'pen']) test(`S11-R3-01 ${pointerType} DOWN delivers the raw point; UP/cancel/click do not acknowledge`, () => {
  const { doc, layer } = menuDocument(), points = [];
  let acks = 0;
  const mount = () => mountNativeAcquisitionLayer(doc, layer, model, {
    onAck: () => { acks++; }, onPointDown: point => points.push(point),
  });
  const first = mount(), button = layer.children[0];
  button.fire('pointerdown', down({ pointerType }));
  assert.deepEqual(points, [{ x: 100, y: 150 }], 'delivered before release');
  assert.equal(acks, 0, 'the owner Render consumes the point');
  button.fire('pointermove', down({ clientX: 220, clientY: 300, pointerType }));
  button.fire('pointercancel', down({ pointerType }));
  button.fire('pointerup', down({ pointerType }));
  button.fire('click', down({ pointerType }));
  assert.equal(acks, 0);
  first.unmount(); mount();
  layer.children[0].fire('click', down({ pointerType }));
  assert.equal(acks, 0, 'replacement popup cannot receive the trailing click');
  layer.children[0].fire('click', { detail: 0 });
  assert.equal(acks, 1, 'assistive/keyboard activation is preserved');
  button.fire('pointerdown', down({ pointerType }));
  assert.equal(points.length, 1, 'retired button cannot deliver a point');
});

test('S11-R3-01 projection is captured on DOWN, non-primary buttons are inert, legacy mounts keep click', () => {
  const { doc, layer } = menuDocument(), points = [];
  layer.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
  let acks = 0;
  mountNativeAcquisitionLayer(doc, layer, model, { onPointDown: point => points.push(point), onAck: () => { acks++; } });
  const button = layer.children[0];
  button.fire('pointerdown', down({ button: 2 }));
  assert.deepEqual(points, []);
  button.fire('pointerdown', down({ clientX: 210, clientY: 320 }));
  assert.deepEqual(points, [{ x: 100, y: 150 }]);
  mountNativeAcquisitionLayer(doc, layer, model, { onAck: () => { acks++; } });
  layer.children[0].fire('pointerdown', down());
  layer.children[0].fire('click', down());
  assert.equal(acks, 1, 'non-pack1 callers keep their previous click behavior');
});

test('S11-R3-01 production acquisition mount feeds the ItemMenu latch with owner identity guards', () => {
  const h = inventoryHost(), { c, menu } = h, { doc, layer } = menuDocument();
  Object.assign(c, { document: doc, ensureAcquireLayer: () => layer, acquireMount: null,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    acquireMountSig: null, sessionPopupSeq: 0, mountNativeAcquisitionLayer,
    describeAcquisitionDraw, getItemName: () => 'cutter', getUiText: () => 'item',
    ackMenuAcquire: () => assert.fail('physical input must wait for Render'),
    routeCanvasPointer: point => c.queueItemMenuPoint(point),
  });
  loadFunctions(c, ['syncAcquireLayer', 'retireAcquireMount', 'eventLogicalPoint']);
  c.menuAcquireQueue = [{ itemId: 13 }]; c.menuAcquireGen = 2;
  c.syncAcquireLayer();
  const old = layer.children[0];
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint?.x, 100);
  assert.equal(c.pendingItemMenuPoint?.y, 150);
  assert.equal(c.menuAcquireQueue.length, 1, 'popup is retained until the scheduled Render');
  old.fire('pointerup', down());
  assert.equal(c.pendingItemMenuPoint.x, 100);
  c.pendingItemMenuPoint = null;
  c.request++;
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint, null, 'stale request drops the press');
  c.request--; menu.close(); menu.open(0); menu.confirm();
  c.menuAcquireGen++;
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint, null, 'old queue head cannot feed the replacement');
});

// DEX touchX0x3c4f8/touchY0x3c548 precedes MainFrame_setTouchPoint0x4df0c,
// also for EventMgr/ItemMenu acquisition consumers0x35788/0x4ab74.
test('S08-R3-03 production acquisition DOWN uses the current full-view adapter', () => {
  const { c } = inventoryHost(), { doc, layer } = menuDocument();
  const geometry = rop1DisplayGeometry(640, 960);
  const rect = { left: 0, top: 0, width: 640, height: 960 };
  Object.assign(c, { document: doc, ensureAcquireLayer: () => layer, acquireMount: null,
    acquireMountSig: null, sessionPopupSeq: 0, mountNativeAcquisitionLayer,
    canvas: { getBoundingClientRect: () => rect, rop1DisplayPoint: event => rop1DisplayPoint(event, geometry, rect) },
    describeAcquisitionDraw, getItemName: () => 'cutter', getUiText: () => 'item',
    routeCanvasPointer: point => c.queueItemMenuPoint(point),
  });
  loadFunctions(c, ['syncAcquireLayer', 'retireAcquireMount', 'eventLogicalPoint']);
  c.menuAcquireQueue = [{ itemId: 13 }]; c.menuAcquireGen = 2;
  c.syncAcquireLayer();
  // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so the
  // x67 edge is at physical 191.8; 191.7 stays at x66 and 191.9000064 is x67.
  for (const [clientX, expected] of [[191.7, 66], [191.9000064, 67]]) {
    c.pendingItemMenuPoint = null;
    layer.children[0].fire('pointerdown', down({ clientX, clientY: 283.3000113 }));
    assert.equal(c.pendingItemMenuPoint?.x, expected);
    assert.equal(c.pendingItemMenuPoint?.y, 118);
  }
});
