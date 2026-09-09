import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource } from './helpers/host-input-source.js';

// onHandleEvent 0x56994..0x5699c dispatches press; ElementPointXY 0x4df7c
// installs setTouchPoint 0x4df0c and a NULL release callback. The Render
// branch at ItemMenu_drawBg 0x4af80/0x4b09c consumes that stored point.
test('S11-R2-02: original ARM stores the press; touch consumer opens the popup before release', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.touchCallback.map(s => s.state), [0, 0, 1, 1]);
});

function fixture({ enabled = true, transfer = false } = {}) {
  const h = inventoryHost(), dom = menuDocument();
  const points = [], semantic = [];
  const handlers = {
    onPointDown: enabled ? point => { points.push(point); return true; } : undefined,
    onPoint: point => { points.push(point); return true; },
    onSlot: slot => semantic.push(['slot', slot]),
    onPopup: index => semantic.push(['popup', index]),
    onCancel: () => semantic.push(['cancel']),
    onNoticeOk: () => semantic.push(['notice']),
    onTransferRow: index => semantic.push(['row', index]),
    isTransfer: () => transfer,
    listRecipients: () => Array.from({ length: 7 }, (_, row) => ({ row, name: `row${row}` })),
  };
  const mount = () => mountNativeMenuLayer(dom.doc, dom.layer, h.menu.snapshot(), h.session.snapshot(), null, handlers);
  mount();
  const button = selector => dom.layer.querySelector(`button[data-menu-action="${selector}"]`);
  return { ...h, ...dom, points, semantic, mount, button };
}

const physical = { pointerType: 'touch', pointerId: 7, button: 0, clientX: 72, clientY: 133 };

test('S11-R2-02: press queues the actual point while held; compatibility click is spent once', () => {
  const h = fixture(), slot = h.button('slot');
  slot.fire('pointerdown', physical);
  assert.deepEqual(h.points, [{ x: 72, y: 133 }]);
  assert.deepEqual(h.semantic, []);
  slot.fire('pointerup', physical);
  assert.equal(h.points.length, 1);
  slot.fire('click', { ...physical, detail: 1 });
  assert.equal(h.points.length, 1);
  slot.fire('click');
  assert.deepEqual(h.semantic, [['slot', 0]], 'assistive/semantic activation remains independent');
  slot.fire('pointerdown', physical);
  slot.fire('click', { detail: 1, clientX: 72, clientY: 133 });
  assert.equal(h.points.length, 2, 'legacy MouseEvent compatibility click has no pointer id');
});

test('S11-R2-02: the trailing click stays suppressed across the Render remount', () => {
  const h = fixture();
  h.button('slot').fire('pointerdown', physical);
  assert.equal(h.points.length, 1);
  h.menu.confirm(); h.mount();
  h.button('popup').fire('click', { ...physical, detail: 1 });
  assert.equal(h.points.length, 1);
  assert.deepEqual(h.semantic, []);
});

test('S11-R2-02: production mount queues the press for the existing ItemMenu Render owner', () => {
  const h = inventoryHost(), { doc, layer } = menuDocument();
  Object.assign(h.c, { document: doc, nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {},
    mountNativeMenuLayer, menuRecipients: () => [], console,
  });
  vm.runInContext(fnSource('syncNativeMenuLayer'), h.c);
  h.c.syncNativeMenuLayer();
  layer.querySelector('button[data-menu-action="slot"]').fire('pointerdown', physical);
  assert.equal(h.c.pendingItemMenuPoint.x, 72);
  assert.equal(h.c.pendingItemMenuPoint.y, 133);
  assert.equal(h.menu.snapshot().popupOpen, false, 'the press still waits for the menu Render');
});

test('S11-R2-02: action, transfer row/scrollbar, notice and cancel share press delivery', () => {
  for (const action of ['popup', 'transfer-row', 'transfer-scroll-up', 'notice-ok', 'cancel']) {
    const h = fixture({ transfer: action.startsWith('transfer') });
    if (action === 'popup') h.menu.confirm();
    if (action === 'notice-ok') h.menu.showNotice('notice', 'leaf', 'general', 80);
    h.mount();
    h.button(action).fire('pointerdown', physical);
    assert.equal(h.points.length, 1, action);
    assert.deepEqual(h.semantic, []);
  }
});

test('S11-R2-02: other owners retain click delivery; right-click and canceled gestures do not duplicate', () => {
  const legacy = fixture({ enabled: false });
  legacy.button('slot').fire('pointerdown', physical);
  assert.equal(legacy.points.length, 0);
  legacy.button('slot').fire('click', { ...physical, detail: 1 });
  assert.equal(legacy.points.length, 1);
  const h = fixture();
  h.button('slot').fire('pointerdown', { ...physical, button: 2 });
  assert.equal(h.points.length, 0);
  h.button('slot').fire('pointerdown', physical);
  h.button('slot').fire('pointercancel', physical);
  h.button('slot').fire('pointerdown', physical);
  assert.equal(h.points.length, 2);
});
