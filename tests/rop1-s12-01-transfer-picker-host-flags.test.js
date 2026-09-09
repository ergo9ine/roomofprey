// S12-01: the port keeps host room item flags (armedUseSlot/useCursorArmed)
// in step with the VM use tuple at every exit of the 전달 recipient picker.
//
// Native: ItemPopupList_select 0x4b784 clears the tuple at 0x4b79c
// (GameData_initUseData 0x3c298) and row 3 writes [type,slot,-1] at 0x4b808
// before CharSelMenu_OnMsgOpen 0x2faec. While CharSelMenu owns input
// Cursor_getCursorType() returns 0, so EventMgr_onConditions condition 14
// (0x38fdc) is false and the next OK is an ordinary examine. The host flags
// must not take the useTransferredItemOn branch (src/app.js:17358) and
// announce "아이템을 사용했습니다." for that examine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import * as playerActions from '../src/game/player-actions.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { insertItem } from '../src/game/state.js';

const { NativeCursorInput } = playerActions;

function makeHost({ items = [13], recipients } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0], ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  loadFunctions(h.c, ['closeNativeMenu']);
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function armUse(h) {
  h.send('Enter'); // open the bag item popup
  h.send('Enter'); // confirm 사용 (always clears, then actor 0)
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
}

function reopenBag(h) {
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
}

/** Open 전달 from the item popup on `bagIndex` (ItemPopupList row 3). */
function openTransferOn(h, bagIndex) {
  for (let i = 0; i < bagIndex; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, bagIndex);
  h.send('Enter');
  assert.equal(h.menu.snapshot().popupOpen, true);
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
}

// S12-01: drive the real finishNativeCursorPaint room-OK path (the site that
// branches on armedUseSlot/useCursorArmed at src/app.js:17358) with the native
// cursor input. The stubs only supply the hit/use callees; the route choice,
// the status message and the VM state are the production ones.
function okDriver(h) {
  const used = [];
  Object.assign(h.c, {
    maps: h.session.mapsById,
    sprites: h.session.nativeCursorSpriteDefs ?? new Map(),
    nativeCursorOwner: null,
    hitTest: () => ({ kind: 'sprite', index: 0, eventId: 13 }),
    inspectAt: () => ({ hit: { kind: 'sprite', index: 0, eventId: 13 }, dispatched: true }),
    eligibleRoomEdge: () => 0,
    shouldPauseTimerOnConfirm: () => false,
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => null,
    closeNativeMenuSilent: () => {},
    useTransferredItemOn: (session, eventId) => {
      const useData = [...session.game.useData];
      used.push({ eventId, cursorType: session.game.cursorType, useData });
      return { slot: useData[1], type: useData[0], profile: useData[2], eventId, dispatched: true };
    },
  });
  loadFunctions(h.c, ['currentNativeCursorOwner', 'finishNativeCursorPaint', 'tapUsesItem']);
  return {
    used,
    press() {
      const input = h.session.nativeCursorInput;
      assert.ok(input, 'native cursor input exists');
      const mode = input.visualMode ?? 'examine';
      assert.equal(input.pressOk(mode, 1), true);
      const receipt = { owner: h.c.currentNativeCursorOwner(true), motion: { ...input.confirmation } };
      return h.c.finishNativeCursorPaint(receipt, h.c.request);
    },
  };
}

test('S12-01: after a picker cancel the host flags and the room OK agree with the restored VM item', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  h.send('Escape');

  // Host flags must describe the VM tuple at the exit.
  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1,
    'the room item-use flag follows the VM cursor type');
  assert.equal(h.c.armedUseSlot, h.session.game.useData[1]);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  assert.equal(driver.used.length, 1, 'the restored armed item takes the item-use route');
  assert.equal(driver.used[0].cursorType, 1, 'item use only while the VM cursor is type 1');
  assert.equal(driver.used[0].useData[2], 0, 'a real armed tuple drives the use');
  assert.deepEqual(h.session.game.useData, [13, 0, 0]);
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)),
    'S06-V01: the item use dispatches but announces nothing in pack 1');
});

test('S12-01: after a completed transfer the room OK uses the transferred item and announces it', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  h.c.handleMenuEffect(h.menu.touchTransfer(0));
  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1);
  assert.equal(h.c.armedUseSlot, h.session.game.useData[1]);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  assert.equal(driver.used.length, 1);
  assert.equal(driver.used[0].cursorType, 1);
  assert.ok(driver.used[0].useData[2] >= 1, 'the chosen recipient profile survives');
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)),
    'S06-V01: the item use dispatches but announces nothing in pack 1');
});

test('S12-01: while the transfer picker is open the host flags describe the disarmed VM tuple', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  // openTransferSlot clears the VM tuple (GameData_initUseData 0x3c298 ->
  // setUseCursorIdx(-1) 0x2fecc + [type,slot,-1]); the host flags must not
  // keep claiming the item that was armed before 전달.
  assert.equal(h.session.game.cursorType, 0);
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);
  assert.equal(h.c.useCursorArmed, false,
    'the room item-use flag follows the VM examine cursor while the picker is open');
  assert.equal(h.c.armedUseSlot, null);

  // The picker still exits cleanly to the same restored state.
  h.send('Escape');
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(h.c.armedUseSlot, 0);
});

test('S12-01: cancelling with nothing armed never announces an item use on the next OK', () => {
  const h = makeHost({ items: [13, 14] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  openTransferOn(h, 0);
  h.send('Escape');
  h.c.closeNativeMenu();

  assert.equal(h.c.useCursorArmed, h.session.game.cursorType === 1);
  assert.equal(h.c.armedUseSlot, null);

  const driver = okDriver(h);
  assert.equal(driver.press(), true);
  assert.equal(driver.used.length, 0, 'the ordinary examine never takes the item-use route');
  assert.ok(!h.notices.some((note) => /아이템을 사용했습니다/.test(note)));
});
