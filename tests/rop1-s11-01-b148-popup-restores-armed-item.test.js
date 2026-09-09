// Approved ROP1-B148 (S11-01): item-popup actions that change no item must
// not drop the item armed in the room.
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c BEFORE its action jump table, so the armed tuple is cleared before
// every popup action. The APK never restores it: keyPressed_SelectMerger
// 0x4b5d8 -16 (조합 취소!), onMsgFailMerge 0x4b494 (조합불가능),
// processItemDisAsm 0x4b67c 분해불가능 and the disabled-transfer arm all
// leave _useData = -1/-1/-1. The approved correction keeps the native clear
// for actions that change or re-arm an item (사용, successful 조합/분해 and
// a completed 전달) but restores the armed tuple when the popup action
// changed no item. These tests drive the production keydown listener,
// handleMenuEffect, native-menu owner and player-actions facades.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { insertItem } from '../src/game/state.js';
import {
  armCombineSlot, checkNativeCursorContact, combineItems, disassembleItem,
} from '../src/game/player-actions.js';
import * as playerActions from '../src/game/player-actions.js';
import { resolveCursorMode } from '../src/render/native-cursor.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

function startArmed({ items = [1], recipients, roomCursor = false, confirmation = null } = {}) {
  const h = inventoryHost({ pack: 1, item: 39, ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    armCombineSlot,
    combineItems,
    disassembleItem,
    isPhoneKeyEvent,
    // At the base these are undefined; the host's typeof guards then keep
    // the unimproved clear so the assertions below fail for the real reason.
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
  });
  for (const item of items) insertItem(h.session.game, item);
  if (roomCursor || confirmation !== null) {
    h.session.nativeCursorInput = new playerActions.NativeCursorInput(h.session.nativeDirectionKeys);
  }

  // Arm item 39 through the real 사용 popup: open popup on slot 0, confirm 使用.
  h.send('Enter');
  h.send('Enter');
  assert.deepEqual([...h.session.game.useData], [39, 0, 0]);
  assert.equal(h.session.game.useCursorIdx, 39);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.session.snapshot().cursor.type, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);

  // Production contact path (Cursor_CheckMapEdge/Cursor_ChangeFootCursor):
  // the armed item cursor moves onto the map's left exit edge.
  if (roomCursor) enterFoot(h);
  if (confirmation !== null) {
    h.session.nativeCursorInput.pressOk(confirmation.mode, confirmation.frameCount);
  }

  // Reopen the notebook, enter the bag and move to the other item.
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, 1);
  return h;
}

// The four item-popup actions that change no item: 조합 취소, 조합불가능,
// 분해불가능 and the disabled 전달 gate. The sequences are the production
// keydown/menu path used by the tests above.
const NO_CHANGE_EXITS = {
  'combine cancel': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('Enter');
    h.send('Enter');
    h.send('Escape');
  },
  'combine failure': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('Enter');
    h.send('Enter');
    h.send('Enter');
  },
  'disassemble failure': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('Enter');
  },
  'transfer disabled': (h) => {
    h.send('Enter');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('ArrowRight');
    h.send('Enter');
  },
};

// Deliver the room-edge contact exactly as the host's per-move check does:
// checkNativeCursorContact (Cursor_CheckMapEdge 0x306.. /
// Cursor_ChangeFootCursor 0x2fd04) selects foot on an eligible edge.
function enterFoot(h) {
  const input = h.session.nativeCursorInput;
  const room = {
    ...h.session.snapshot(),
    cursor: { x: 5, y: 100, type: h.session.game.cursorType, visible: true },
    viewport: { dims: { w: 206, h: 206 } },
    edgeMap: [-1, -1, 5, -1],
    doors: [],
    sprites: [],
    zones: [],
  };
  checkNativeCursorContact(input, room, { id: 1, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: true });
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
  assert.equal(input.contact?.mode, 'foot');
  assert.equal(input.contact?.edge, 3);
  return input;
}

function assertArmed(h, label) {
  assert.deepEqual([...h.session.game.useData], [39, 0, 0], `${label}: useData restored`);
  assert.equal(h.session.game.useCursorIdx, 39, `${label}: useCursorIdx restored`);
  assert.equal(h.session.game.cursorType, 1, `${label}: cursor type restored`);
  assert.equal(h.session.snapshot().cursor.type, 1, `${label}: room item cursor restored`);
  assert.equal(h.c.armedUseSlot, 0, `${label}: room armed slot restored`);
  assert.equal(h.c.useCursorArmed, true, `${label}: room item-use flag restored`);
}

test('ROP1-B148 combine cancel (CLR) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight'); // 조합
  assert.equal(h.menu.snapshot().popupSel, 1);
  h.send('Enter'); // combine-arm: native clear 0x4b79c
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');

  h.send('Enter'); // Approved ROP1-B128: dismiss the instruction only
  assert.equal(h.menu.snapshot().notice, null);
  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!

  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assertArmed(h, 'combine cancel');
});

test('ROP1-B148 failed combine (조합불가능) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm
  h.send('Enter'); // dismiss instruction (merge still armed)
  h.send('Enter'); // partner slot 0 -> onMsgFailMerge 0x4b494

  assert.equal(h.menu.snapshot().notice, '조합불가능');
  assertArmed(h, 'combine failure');
});

test('ROP1-B148 failed disassemble (분해불가능) restores the armed tuple', () => {
  const h = startArmed();
  h.send('Enter'); // open popup on slot 1
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  assert.equal(h.menu.snapshot().popupSel, 2);
  h.send('Enter'); // processItemDisAsm 0x4b67c rejects item 1

  assert.equal(h.menu.snapshot().notice, '분해불가능');
  assertArmed(h, 'disassemble failure');
});

test('ROP1-B148 disabled transfer keeps the popup but restores the armed tuple', () => {
  const h = startArmed({ recipients: [] });
  h.send('Enter'); // open popup on slot 1 (latches transfer disabled)
  h.send('ArrowRight');
  h.send('ArrowRight');
  h.send('ArrowRight'); // 전달
  assert.equal(h.menu.snapshot().popupSel, 3);
  const noticesBefore = h.notices.length;
  h.send('Enter'); // disabled-transfer gate keeps the popup open; S11-V02: ItemPopupList_select 0x4b7c4 returns silently

  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().popupOpen, true, 'popup stays open');
  assert.equal(h.notices.length, noticesBefore, 'S11-V02: no #status text for the disabled 전달');
  assert.ok(!h.notices.some((n) => String(n).includes('전달할 인물이 없습니다')), 'S11-V02: port-only refusal removed');
  assertArmed(h, 'transfer disabled');
});

test('ROP1-B148 successful combine still clears the tuple (native 0x4b79c stands)', () => {
  const h = startArmed({ items: [55, 52] });
  h.send('Enter'); // open popup on slot 1 (item 55)
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm slot 1
  h.send('Enter'); // dismiss instruction
  h.send('ArrowRight'); // merge cursor slot 1 (the armed ingredient)
  h.send('ArrowRight'); // merge cursor slot 2 (item 52)
  assert.equal(h.menu.snapshot().bagSel, 2);
  h.send('Enter'); // processItemMerge 0x4b4b0 -> 56

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
});

test('ROP1-B148 successful disassemble still clears the tuple (native 0x4b79c stands)', () => {
  const h = startArmed({ items: [54] });
  h.send('Enter'); // open popup on slot 1 (item 54)
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  h.send('Enter'); // processItemDisAsm 0x4b67c -> 56

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
});

test('ROP1-B148 no-change exits restore the foot (exit) cursor exactly', () => {
  for (const [name, run] of Object.entries(NO_CHANGE_EXITS)) {
    const h = startArmed({
      roomCursor: true,
      ...(name === 'transfer disabled' ? { recipients: [] } : {}),
    });
    const input = h.session.nativeCursorInput;
    assert.equal(input.visualMode, 'foot', `${name}: armed cursor sits on the exit edge`);

    run(h);

    assert.deepEqual([...h.session.game.useData], [39, 0, 0], `${name}: tuple restored`);
    assert.equal(input.visualMode, 'foot', `${name}: foot visual restored`);
    assert.equal(input.beforeFootMode, 'item', `${name}: saved before-type restored`);
    assert.equal(input.contact?.mode, 'foot', `${name}: contact visual restored`);
    // The next production draw (describeCursor -> resolveCursorMode) must
    // select the foot arrow, not the item icon on the exit edge.
    const view = resolveCursorMode(h.session.snapshot());
    assert.equal(view.mode, 'foot', `${name}: renderer keeps the foot cursor`);
    assert.equal(view.edge, 3, `${name}: still on the exit edge`);
  }
});

test('ROP1-B148 no-change exits restore an in-flight OK confirmation', () => {
  for (const [name, run] of Object.entries(NO_CHANGE_EXITS)) {
    const h = startArmed({
      confirmation: { mode: 'item', frameCount: 1 },
      ...(name === 'transfer disabled' ? { recipients: [] } : {}),
    });
    const input = h.session.nativeCursorInput;
    assert.equal(input.confirmation?.mode, 'item');
    assert.equal(input.confirmation?.frameCount, 1);

    run(h);

    assert.equal(input.confirmation?.mode, 'item', `${name}: confirmation mode restored`);
    assert.equal(input.confirmation?.frameCount, 1, `${name}: confirmation length restored`);
  }
});

test('ROP1-B148 unarmed popup exits do not arm the cursor', () => {
  for (const name of ['combine cancel', 'combine failure', 'disassemble failure']) {
    const h = inventoryHost({ pack: 1, item: 39 });
    Object.assign(h.c, {
      armCombineSlot,
      combineItems,
      disassembleItem,
      isPhoneKeyEvent,
      savePopupArmedTuple: playerActions.savePopupArmedTuple,
      restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    });
    const input = new playerActions.NativeCursorInput(h.session.nativeDirectionKeys);
    h.session.nativeCursorInput = input;
    input.syncMovementMode('examine');
    // Open and close the popup without confirming 사용: nothing is armed.
    h.send('Enter');
    h.send('Escape');
    assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);

    NO_CHANGE_EXITS[name](h);

    assert.deepEqual([...h.session.game.useData], [-1, -1, -1], `${name}: no spurious arm`);
    assert.equal(h.session.game.useCursorIdx, -1, `${name}: no cursor index stored`);
    assert.equal(h.session.game.cursorType, 0, `${name}: cursor stays examine type`);
    assert.equal(input.visualMode, 'examine', `${name}: room cursor untouched`);
    assert.equal(input.beforeFootMode, null, `${name}: no foot history invented`);
    assert.equal(input.confirmation, null, `${name}: no confirmation invented`);
  }
});

test('ROP1-B148 cursor capture stays inert outside pack 1', () => {
  const input = new playerActions.NativeCursorInput();
  input.syncMovementMode('item');
  input.syncMovementMode('foot');
  const session = {
    gamePack: { id: 2 },
    game: { useData: [39, 0, 0], useCursorIdx: 39, cursorType: 1 },
    nativeCursorInput: input,
    snapshot: () => ({}),
    setUseCursorIndex: () => { throw new Error('pack 2 must not touch the tuple'); },
    setCursorType: () => { throw new Error('pack 2 must not touch the cursor type'); },
  };

  assert.equal(playerActions.savePopupArmedTuple(session, { armedUseSlot: 0, useCursorArmed: true }), null);
  assert.equal(playerActions.restorePopupArmedTuple(session), null);
  assert.deepEqual(session.game.useData, [39, 0, 0]);
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
});
