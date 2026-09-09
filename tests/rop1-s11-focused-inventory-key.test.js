import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource } from './helpers/host-input-source.js';

// ItemMenu_KeyPressed 0x4b294..0x4b29c -> SelectItem 0x4b20c..0x4b21c
// opens immediately. A following -2 reaches ItemPopupList_keyPressed
// 0x4b868..0x4b87c, moving popup action0 to action2 before any Render.
test('S11-R2-03: original ARM executes OK then Down before any menu Render', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.orderedKeys.map(s => [s.state, s.slot, s.popup]), [[0, 0, 0], [1, 0, 0], [1, 0, 2]]);
});

function mountedHost() {
  const h = inventoryHost(), { doc, layer } = menuDocument();
  Object.assign(h.c, { document: doc, nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {},
    mountNativeMenuLayer, menuRecipients: () => [], console,
  });
  vm.runInContext(['syncNativeMenuLayer', 'itemMenuRenderPoint', 'handleNativeMenuPointer'].map(name => fnSource(name)).join('\n'), h.c);
  h.c.syncNativeMenuLayer();
  return { ...h, doc, layer, activate(key, repeat = false) {
    const button = doc.activeElement;
    const event = h.send(key, repeat);
    // The real browser's default button activation, if keydown allowed it.
    if (!event.defaultPrevented) button.fire('click');
    return event;
  } };
}

for (const key of ['Enter', ' ']) {
  test(`S11-R2-03: focused ${JSON.stringify(key)} then Down opens popup action2 immediately`, () => {
    const h = mountedHost();
    assert.equal(h.doc.activeElement.getAttribute('data-slot'), '0');
    const event = h.activate(key);
    assert.equal(event.defaultPrevented, true, 'one key callback prevents compatibility activation');
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.c.pendingItemMenuPoint, null, 'keyboard is never converted to a queued point');
    h.send('ArrowDown');
    assert.equal(h.menu.snapshot().bagSel, 0);
    assert.equal(h.menu.snapshot().popupSel, 2);
    assert.equal(h.effects.length, 1);
  });

  test(`S11-R2-03: focused held ${JSON.stringify(key)} confirms the current popup exactly once`, () => {
    const h = mountedHost(); h.activate(key); h.activate(key, true);
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [0, 0, 0]);
    assert.equal(h.effects.filter(e => e.effect === 'use').length, 1);
  });
}

test('S11-R2-03: physical press stays Render-owned and focused editors/modifiers stay inert', () => {
  const h = mountedHost();
  h.doc.activeElement.fire('pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: 72, clientY: 133 });
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.c.pendingItemMenuPoint.x, 72);
  for (const extra of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const fresh = mountedHost(); fresh.send('Enter', false, extra);
    assert.equal(fresh.menu.snapshot().popupOpen, false);
  }
  const outside = mountedHost();
  outside.doc.activeElement = { tagName: 'BUTTON', isConnected: true };
  assert.notEqual(outside.send('Enter').defaultPrevented, true);
  assert.equal(outside.menu.snapshot().popupOpen, false);
});
