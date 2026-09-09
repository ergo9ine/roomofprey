/**
 * S12-02: the 전달 recipient picker writes no port-only sentence into the
 * aria-live status line on open, confirm or cancel.
 * Native evidence: CharSelMenu_OnMsgOpen 0x2faec (Menu_setTouchZone +
 * MainFrame_ElementAt install, no message text), CharSelMenu_KeyPressed
 * 0x2fb80 (-5/'5' 0x2fbd8..0x2fc04: GameData_setUseChar +
 * ItemPopupList_setUseItemMode; -16 0x2fbb8..0x2fbd4: CharMenu_init +
 * ItemMenu_setState + ItemMenu_OnMsgOpen; no text), CharSelMenu_Render
 * 0x2fb68 (back + bg + cancel, no instruction or result text).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import * as playerActions from '../src/game/player-actions.js';
import { loadFunctions } from './helpers/host-input-source.js';

function makeHost() {
  const h = inventoryHost({ pack: 1, item: 13 });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  loadFunctions(h.c, ['closeNativeMenu']);
  return h;
}

function openTransfer(h) {
  h.send('Enter');
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
}

test('S12-02: picker open writes nothing into the status line', () => {
  const h = makeHost();
  const before = h.notices.length;
  openTransfer(h);
  assert.equal(h.notices.length, before, 'open leaves #status unchanged');
});

test('S12-02: picker confirm writes nothing into the status line', () => {
  const h = makeHost();
  openTransfer(h);
  const before = h.notices.length;
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.notices.length, before, 'confirm leaves #status unchanged');
  assert.equal(h.c.transferDraft, null);
});

test('S12-02: picker cancel writes nothing into the status line', () => {
  const h = makeHost();
  openTransfer(h);
  const before = h.notices.length;
  h.send('Escape');
  assert.equal(h.notices.length, before, 'cancel leaves #status unchanged');
  assert.equal(h.c.transferDraft, null);
});

test('S12-02: packs 2-6 keep the picker sentences (only pack 1 is silent)', () => {
  const h = inventoryHost({ pack: 2, item: 13 });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  loadFunctions(h.c, ['closeNativeMenu']);
  const before = h.notices.length;
  openTransfer(h);
  assert.equal(h.notices.length, before + 1, 'pack 2 open still announces the picker sentence');
  const mid = h.notices.length;
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.notices.length, mid + 1, 'pack 2 confirm still announces the picker sentence');
});
