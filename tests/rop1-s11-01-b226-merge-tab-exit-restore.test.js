// Approved ROP1-B226 (S11-V01): leaving the 조합 ingredient picker through a
// notebook tab icon changes no item, so the item armed in the room before
// 조합 must come back like it does for the 조합 취소! exit (ROP1-B148).
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c (clearing _useData/_cursorType/_iSelCursorIdx) before its action
// jump table; action 1 (조합) runs setStateSelectMergedItem 0x4b44c at
// 0x4b7e8 and GameData_initUseData again at 0x4b7f0. ItemMenu_checkTouchPoint
// 0x4ab74 (state 2) then reaches GMenuFrame_checkPointGameMenuIcon 0x3b2c8
// -> GMenuFrame_OnMsgGameMenu 0x3b2b8 -> GMenuFrame_Initialize 0x3b208 /
// SetElementFunc 0x3af28, which re-init CharMenu/KeywordMenu but never write
// _useData (GameData_initUseData has no xref on this path). The APK leaves
// the armed item dropped although nothing was combined; the approved
// correction restores the pre-조합 tuple and host room flags on that exit and
// on a notebook close (packs 2-6 unchanged).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import * as playerActions from '../src/game/player-actions.js';
import { insertItem } from '../src/game/state.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

function makeHost({ items = [1, 2, 14] } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0] });
  Object.assign(h.c, {
    armCombineSlot: playerActions.armCombineSlot,
    combineItems: playerActions.combineItems,
    disassembleItem: playerActions.disassembleItem,
    isPhoneKeyEvent,
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
  });
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function itemState(h) {
  return {
    useData: [...h.session.game.useData],
    useCursorIdx: h.session.game.useCursorIdx,
    cursorType: h.session.game.cursorType,
    armedUseSlot: h.c.armedUseSlot,
    useCursorArmed: h.c.useCursorArmed,
    armedCombineSlot: h.c.armedCombineSlot,
  };
}

const ARMED = {
  useData: [1, 0, 0],
  useCursorIdx: 1,
  cursorType: 1,
  armedUseSlot: 0,
  useCursorArmed: true,
  armedCombineSlot: null,
};

/** Arm the first item in the room through the real 사용 popup. */
function armUse(h, type = 1) {
  h.send('Enter'); // open the bag item popup on slot 0
  h.send('Enter'); // confirm 사용
  assert.deepEqual([...h.session.game.useData], [type, 0, 0]);
  assert.equal(h.session.game.useCursorIdx, type);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
}

/** Notebook > bag > slot 1 (초) > 조합: the native entry clears the tuple. */
function openMergeOnSecondItem(h) {
  if (!h.menu.snapshot().leaf) {
    h.menu.open(0);
    h.c.handleMenuEffect(h.menu.confirm()); // notebook > bag
  }
  h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, 1);
  h.send('Enter'); // item popup on slot 1
  assert.equal(h.menu.snapshot().popupOpen, true);
  h.send('ArrowRight'); // 조합
  assert.equal(h.menu.snapshot().popupSel, 1);
  h.send('Enter'); // ItemPopupList_select action 1 -> GameData_initUseData
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
  assert.equal(h.c.armedCombineSlot, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
}

/** Arm item 1, confirm 조합 on item 2, dismiss the instruction (ROP1-B128). */
function armedMerge() {
  const h = makeHost();
  armUse(h);
  openMergeOnSecondItem(h);
  h.send('Enter'); // dismiss the combine instruction only
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.c.armedCombineSlot, 1);
  return h;
}

test('Approved ROP1-B226 (S11-V01): a notebook tab icon out of the 조합 picker restores the armed item', () => {
  const h = armedMerge();
  const bagBefore = [...h.session.game.itemSlots];

  // GMenuFrame_checkPointGameMenuIcon 0x3b2c8 hit on the character tab icon
  // -> GMenuFrame_OnMsgGameMenu 0x3b2b8: no item changes, no tuple write.
  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), ARMED);
  assert.equal(h.session.snapshot().cursor.type, 1, 'room item cursor is armed again');
  assert.deepEqual([...h.session.game.itemSlots], bagBefore, 'bag unchanged');
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);
  // Approved ROP1-B32 keeps clearing the picker highlight on a tab switch.
  assert.equal(h.menu.snapshot().mergeFirst, null);

  // Closing the notebook keeps the restored item armed in the room.
  h.send('Escape');
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): each other tab icon restores the armed item', () => {
  for (const tab of [1, 2, 3, 4]) {
    const h = armedMerge();
    h.c.handleMenuEffect(h.menu.touchTab(tab));
    assert.deepEqual(itemState(h), ARMED, `tab ${tab}`);
    assert.equal(h.menu.snapshot().tab, tab);
  }
});

test('Approved ROP1-B226 (S11-V01): the notebook close while the picker is armed restores the armed item', () => {
  const h = armedMerge();
  const bagBefore = [...h.session.game.itemSlots];

  // The APK needs the CLR that exits the picker first (keyPressed_SelectMerger
  // 0x4b5d8 -16 -> 0x4b620); the web close shortcut performs the same
  // no-change exit, so its end state matches the APK's after that CLR.
  h.c.closeNativeMenu();

  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(itemState(h), ARMED);
  assert.deepEqual([...h.session.game.itemSlots], bagBefore, 'bag unchanged');
});

test('Approved ROP1-B226 (S11-V01): the same tab icon leaves the picker armed and changes nothing', () => {
  const h = armedMerge();
  // GMenuFrame_checkPointGameMenuIcon compares the hit with the current tab
  // (0x3b31c) and returns inert; the merge picker keeps its state.
  h.c.handleMenuEffect(h.menu.touchTab(0));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.c.armedCombineSlot, 1);
  assert.equal(h.menu.snapshot().mergeFirst, 1);
  assert.equal(h.menu.snapshot().leaf, true);

  // The subsequent 조합 취소! exit still restores through ROP1-B148.
  h.send('Escape');
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): the web alias keys take the same tab path', () => {
  const char = armedMerge();
  char.send('c'); // KeyC -> touchTab(1)
  assert.deepEqual(itemState(char), ARMED);
  assert.equal(char.menu.snapshot().tab, 1);

  const inventory = armedMerge();
  inventory.send('i'); // KeyI -> touchTab(0), the current tab: inert
  assert.deepEqual([...inventory.session.game.useData], [-1, -1, -1]);
  assert.equal(inventory.c.armedCombineSlot, 1);
  assert.equal(inventory.menu.snapshot().leaf, true);
});

test('Approved ROP1-B226 (S11-V01): 조합 취소! still restores the armed item', () => {
  const h = armedMerge();
  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.deepEqual(itemState(h), ARMED);
});

test('Approved ROP1-B226 (S11-V01): a completed combination still consumes the ingredients and arms nothing', () => {
  const h = makeHost({ items: [39, 55, 52] });
  armUse(h, 39);
  openMergeOnSecondItem(h); // popup on slot 1 (item 55)
  h.send('Enter'); // dismiss instruction
  h.send('ArrowRight'); // merge cursor to slot 1 (the armed ingredient)
  h.send('ArrowRight'); // merge cursor to slot 2 (item 52)
  assert.equal(h.menu.snapshot().bagSel, 2);
  h.send('Enter'); // processItemMerge 0x4b4b0

  assert.ok(h.session.game.itemSlots.includes(56));
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);
  assert.equal(h.c.armedCombineSlot, null);
});

test('Approved ROP1-B226 (S11-V01): a tab-icon exit with nothing armed restores nothing', () => {
  const h = makeHost();
  openMergeOnSecondItem(h); // nothing armed in the room beforehand
  h.send('Enter'); // dismiss instruction
  assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);

  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), {
    useData: [-1, -1, -1],
    useCursorIdx: -1,
    cursorType: 0,
    armedUseSlot: null,
    useCursorArmed: false,
    armedCombineSlot: null,
  });
  assert.equal(h.session.snapshot().cursor.type, 0, 'no item cursor invented');
});

test('Approved ROP1-B226 (S11-V01): the 전달 picker tab-icon exit keeps the ROP1-B166 restore', () => {
  const h = makeHost();
  armUse(h);
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  h.send('ArrowRight');
  h.send('Enter'); // popup on slot 1
  for (let i = 0; i < 3; i++) h.send('ArrowRight'); // 전달
  h.send('Enter');
  assert.deepEqual(JSON.parse(JSON.stringify(h.c.transferDraft)), { slot: 1 });
  assert.deepEqual([...h.session.game.useData], [2, 1, -1]);

  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), ARMED);
  assert.equal(h.c.transferDraft, null);
});
