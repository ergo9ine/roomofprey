import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { inventoryHost } from './helpers/s11-inventory-host.js';

// onHandleEvent 0x5698c -> MainFrame_KeyPressed 0x4d924 dispatches every
// down. ItemMenu_KeyPressed 0x4b228 routes each to the CURRENT substate;
// ItemPopupList_select 0x4b7f4..0x4b804 commits Use without a release.
test('S11-R2-01: original ARM accepts two OK downs with a nonzero repeat count', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.repeat.map(s => s.state), [0, 1, 0]);
  assert.deepEqual(native.repeat.at(-1).useData, [0, 0, 0]);
  assert.equal(native.repeat.at(-1).room, true);
});

for (const key of ['5', 'Enter', ' ']) {
  test(`S11-R2-01: held ${JSON.stringify(key)} opens the popup then commits Use`, () => {
    const h = inventoryHost();
    h.send(key);
    assert.equal(h.menu.snapshot().popupOpen, true);
    h.send(key, true);
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [0, 0, 0]);
    assert.equal(h.session.snapshot().cursor.type, 1);
  });
}

test('S11-R2-01: held Cancel reaches each current inventory owner', () => {
  const h = inventoryHost();
  h.send('5');
  h.send('Escape');
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.menu.snapshot().leaf, true);
  h.send('Escape', true);
  assert.equal(h.menu.snapshot().leaf, false);
  h.send('Escape', true);
  assert.equal(h.menu.isOpen(), false);
});

// CharSelMenu_KeyPressed 0x2fb90..0x2fba0 accepts each OK/Cancel down.
test('S11-R2-01: transfer chooser accepts repeated confirm and cancel', () => {
  for (const key of ['5', 'Escape']) {
    const h = inventoryHost();
    h.send('5'); h.menu.touchPopup(3); h.send('5');
    assert.notEqual(h.c.transferDraft, null);
    h.send(key, true);
    assert.equal(h.c.transferDraft, null);
    assert.equal(h.menu.isOpen(), key === 'Escape');
  }
});

test('S11-R2-01: other packs, editor/modifier and paused input keep their guards', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = inventoryHost({ pack }); h.send('5'); h.send('5', true);
    assert.equal(h.menu.snapshot().popupOpen, true);
  }
  for (const extra of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const h = inventoryHost(); h.send('5', true, extra);
    assert.equal(h.menu.snapshot().popupOpen, false);
  }
  const h = inventoryHost(); h.c.pack1InputLive = () => false; h.send('5', true);
  assert.equal(h.menu.snapshot().popupOpen, false);
});
