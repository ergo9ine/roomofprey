// S11-V01: CLR with the combine instruction showing cancels in the same press.
// Native:
// - ItemMenu_KeyPressed 0x4b228 first calls keyPressPopupMsg 0x51734 with the
//   key (CLR -16 returns 1 without closing, 0x51760); then in _itemMenuState
//   2 (0x4b24c..0x4b25c, entered by setStateSelectMergedItem 0x4b44c with
//   RTGM14 '조합템을 선택하세요.') it calls keyPressPopupMsg(-5) and FALLS
//   THROUGH to the state dispatch 0x4b284..0x4b2a8 ->
//   keyPressed_SelectMerger 0x4b5d8 with the SAME key.
// - keyPressed_SelectMerger 0x4b5f8 (cmn r0,#0x10; beq 0x4b620): CLR ->
//   setPopupMsg(0, 15, 0x50) (RTGM15 '조합 취소!') and closeItemPopupList ->
//   ItemMenu_setState(0).
// Port (pack 1): itemNoticeKeyDecision('combine-instruction','cancel') must be
// 'ack-cancel' and the document key path must run
// handleMenuEffect(nativeMenu.confirm()) then
// handleMenuEffect(nativeMenu.cancel()) for it, taking the existing
// 'combine-cancel' -> 'notice-exit-merge' path. Escape and the phone BACK CLR
// (dispatchBackGestureClr dispatches Escape keydown for pack 1) share this
// route. OK/'5' and touch keep Approved ROP1-B128 (ack-once, stays armed).

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { fnSource } from './helpers/host-input-source.js';
import { insertItem } from '../src/game/state.js';
import { armCombineSlot, combineItems } from '../src/game/player-actions.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

test('S11-V01 decision: cancel under combine-instruction is ack-cancel', () => {
  const itemNoticeKeyDecision = vm.runInContext(
    `(${fnSource('itemNoticeKeyDecision')})`,
    vm.createContext({}),
  );
  // ItemMenu_KeyPressed 0x4b228..0x4b2a8: CLR continues to
  // keyPressed_SelectMerger 0x4b5d8 cancel, not ack-once.
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  // Unchanged by S11-V01 (B128 + navigation):
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'left'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'right'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'up'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'down'), 'ack-move');
});

function armCombineInstruction(h) {
  h.menu.move('right');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().bagSel, 2);
  const openResult = h.menu.confirm();
  assert.equal(openResult.effect, 'open-popup');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().popupSel, 1);
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);
}

test('S11-V01 production keydown: one Escape with the instruction showing leaves merge mode', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  const evt = h.send('Escape');
  assert.equal(evt.defaultPrevented, true);
  // RTGM15 '조합 취소!' shown, merge highlight gone, bag browsing.
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.snapshot().noticeKind, 'general');
  assert.equal(h.menu.snapshot().mergeFirst, null);
  assert.equal(h.menu.inMerge(), false);
  assert.equal(h.effects.filter((e) => e?.effect === 'dismiss-notice').length, 1);
  assert.equal(h.effects.filter((e) => e?.effect === 'combine-cancel').length, 1);
  assert.equal(h.c.armedCombineSlot, null);
});

test('S11-V01 phone CLR: the phone key event takes the same cancel continuation', () => {
  // MainActivity.toWipiKey maps KEYCODE_BACK 4 -> CLR -16; pack-1
  // dispatchBackGestureClr dispatches Escape keydown, an isPhoneKeyEvent.
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  const probe = h.send('Escape', false, { key: 'Escape', code: 'Escape' });
  assert.equal(isPhoneKeyEvent(probe), true);
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.inMerge(), false);
  assert.equal(h.effects.filter((e) => e?.effect === 'combine-cancel').length, 1);
});

test('S11-V01 regression: CLR in merge mode without the instruction is unchanged', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);
  armCombineInstruction(h);

  h.send('Enter'); // dismiss the instruction only (B128)
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.inMerge(), true);

  h.send('Escape'); // keyPressed_SelectMerger -16 -> 조합 취소!
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.menu.inMerge(), false);
});
