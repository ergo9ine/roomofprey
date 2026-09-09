// S11-V02: item-popup refusals write no port-only text to #status.
// Native:
// - ItemPopupList_select 0x4b784 case 3 (전달) 0x4b7c4..0x4b7d8: when
//   _itemPopupEnable[3] == -2 (no character to give to) it pop/returns with
//   no popup message and no text anywhere (grey label only,
//   drawItemPopupList 0x4bb6c..0x4bc38); the popup stays open.
// - onMsgFailMerge 0x4b494: setPopupMsg(0, 0x10, 0x50) — RTGM16
//   '조합불가능' only.
// - processItemDisAsm 0x4b67c 0x4b72c..0x4b740: _itemPopupEnable[2] < 0 ->
//   setPopupMsg(0, 0x11, 0x50) — RTGM17 '분해불가능' only.
// Port (pack 1): the disabled 전달 does nothing silently (no notify); a
// failed combine/disassemble announces exactly the in-frame notice text and
// nothing more in #status.

import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { insertItem } from '../src/game/state.js';
import {
  armCombineSlot,
  combineItems,
  disassembleItem,
  savePopupArmedTuple,
  restorePopupArmedTuple,
} from '../src/game/player-actions.js';
import * as playerActions from '../src/game/player-actions.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

function makeHost(opts = {}) {
  const h = inventoryHost({ pack: 1, item: 39, ...(opts.recipients ? { recipients: opts.recipients } : {}) });
  Object.assign(h.c, {
    armCombineSlot,
    combineItems,
    disassembleItem,
    isPhoneKeyEvent,
    savePopupArmedTuple: playerActions.savePopupArmedTuple ?? savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple ?? restorePopupArmedTuple,
    syncPlacedBank: () => {},
  });
  for (const item of opts.items ?? []) insertItem(h.session.game, item);
  return h;
}

test('S11-V02 disabled 전달 is silent in #status; popup stays open', () => {
  // ItemPopupList_select 0x4b7c4 case 3 with _itemPopupEnable[3] == -2.
  const h = makeHost({ recipients: [] });
  h.send('Enter'); // open popup
  h.send('ArrowRight');
  h.send('ArrowRight');
  h.send('ArrowRight'); // 전달
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter'); // disabled-transfer gate: no text anywhere
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().popupOpen, true, 'popup stays open');
  assert.deepEqual(h.notices, [], 'no #status text for the disabled 전달');
});

test('S11-V02 failed combine announces exactly 조합불가능', () => {
  // onMsgFailMerge 0x4b494: setPopupMsg(0, 0x10, 0x50) only.
  const h = makeHost({ items: [1] });
  h.send('ArrowRight'); // bagSel 0->1
  h.send('Enter'); // popup slot 1 (item 1)
  h.send('ArrowRight'); // 조합
  h.send('Enter'); // combine-arm
  h.send('Enter'); // dismiss instruction
  h.send('Enter'); // partner slot 0 -> no native recipe -> 조합불가능
  assert.equal(h.menu.snapshot().notice, '조합불가능');
  assert.equal(h.notices.at(-1), '조합불가능');
  assert.ok(!h.notices.some((n) => String(n).includes(': combineItems')), 'no internal error in #status');
});

test('S11-V02 failed disassemble announces exactly 분해불가능', () => {
  // processItemDisAsm 0x4b72c: setPopupMsg(0, 0x11, 0x50) only.
  const h = makeHost();
  h.send('Enter'); // popup slot 0 (item 39)
  h.send('ArrowRight');
  h.send('ArrowRight'); // 분해
  assert.equal(h.menu.snapshot().popupSel, 2);
  h.send('Enter'); // no disassembly row -> 분해불가능
  assert.equal(h.menu.snapshot().notice, '분해불가능');
  assert.equal(h.notices.at(-1), '분해불가능');
  assert.ok(!h.notices.some((n) => String(n).includes(': disassembleItem')), 'no internal error in #status');
});
