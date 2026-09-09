// Native ItemMenu combine instruction dismissal:
// ItemMenu_KeyPressed 0x4b228..0x4b260
// setStateSelectMergedItem 0x4b44c
// keyPressed_SelectMerger 0x4b5d8
// ItemMenu_checkTouchPoint 0x4ab74
// Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01 round 3):
// only a confirming input closes the combine instruction popup (RTGM14
// "조합템을 선택하세요.") alone — keyboard OK (ItemMenu_KeyPressed 0x4b228:
// 0x4b230 keyPressPopupMsg then state 2 at 0x4b260) and a tap on the
// already-selected cell slot 0 (Menu_ProcessTouchTable 0x51d30: current cell
// sends -5 at 0x51e88). The cursor stays on slot 0 and merge mode stays armed
// so the player chooses the partner with the next input; in the APK the same
// input fell through into keyPressed_SelectMerger 0x4b5d8 (0x4b5e0/0x4b5f0 OK
// -> 0x4b638 ItemMenu_existItem -> 0x4b650 isSelectedMergeItem -> 0x4b660
// processItemMerge 0x4b4b0) and combined slot 0 at once. Every other tap
// continues like the APK: the cancel soft key closes AND cancels in the same
// tap (ItemMenu_checkTouchPoint 0x4ab74: keyPressPopupMsg(-5) at 0x4abbc,
// state 2 at 0x4abd4 continues to MainFrame_checkPointCancel 0x4abfc -> -16 ->
// keyPressed_SelectMerger 0x4b5d8 -> RTGM15 조합 취소! + closeItemPopupList,
// exactly like one keyboard CLR), a tab icon switches the tab
// (GMenuFrame_checkPointGameMenuIcon 0x4ac1c), another bag cell moves the
// cursor there (Menu_ProcessTouchTable 0x51d30: other cell only 0x51e74).
// Direction keys already close and move.

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { fnSource } from './helpers/host-input-source.js';
import { insertItem } from '../src/game/state.js';
import { armCombineSlot, combineItems } from '../src/game/player-actions.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';

test('S11-01 decision: combine instruction confirm ack-once, cancel ack-cancel; direction keys move cursor', () => {
  const itemNoticeKeyDecision = vm.runInContext(`(${fnSource('itemNoticeKeyDecision')})`, vm.createContext({}));
  // Approved ROP1-B128: confirm is ack-once (only dismiss); S11-V01: cancel is
  // ack-cancel (CLR closes RTGM14 and cancels via keyPressed_SelectMerger 0x4b5d8).
  // Direction keys are ack-move.
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'up'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'down'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'left'), 'ack-move');
  assert.equal(itemNoticeKeyDecision('combine-instruction', 'right'), 'ack-move');
});

test('S11-01 production keydown: Enter/5 dismissing combine-instruction only closes popup and does not select', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems, isPhoneKeyEvent });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bag has slots: 0=39, 1=1, 2=40. Cursor is on slot 0.
  // Move cursor to slot 2 and open action popup:
  h.menu.move('right');
  h.menu.move('right');
  assert.equal(h.menu.snapshot().bagSel, 2);

  const openResult = h.menu.confirm();
  assert.equal(openResult.effect, 'open-popup');

  // Move popup selection to index 1 (조합)
  h.menu.move('right');
  assert.equal(h.menu.snapshot().popupSel, 1);

  // Confirm combine arming
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  // Instruction popup is now showing
  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Press Enter to dismiss the instruction
  const evt = h.send('Enter');
  assert.equal(evt.defaultPrevented, true);

  // Approved ROP1-B128: popup is dismissed, merge remains armed on slot 2, cursor is on slot 0, NO merge occurred
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().noticeKind, null);
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge remains armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor remains on slot 0');

  // Verify that no combine-confirm effect was dispatched
  const combineEffects = h.effects.filter(e => e?.effect === 'combine-confirm');
  assert.equal(combineEffects.length, 0, 'dismissing instruction does NOT select slot 0');

  // Next Enter selects slot 0 to combine with slot 2
  h.send('Enter');
  const combineAfter = h.effects.filter(e => e?.effect === 'combine-confirm');
  assert.equal(combineAfter.length, 1, 'next input chooses the partner');
});

test('S11-V01 pointer path: tap on the cancel soft key dismisses combine-instruction and cancels the combine in one tap', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bind handleNativeMenuPointer into context
  vm.runInContext(fnSource('handleNativeMenuPointer'), h.c);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap on the cancel soft key (x: 188, y: 368 — the nativeMenu cancelTouch
  // rect, i.e. MainFrame_checkPointCancel W-0x34, H-0x20, 50x30).
  // Native chain (0x4ab74): keyPressPopupMsg(-5) closes the instruction, state
  // 2 at 0x4abd4 continues to checkPointCancel -> -16 -> keyPressed_SelectMerger
  // 0x4b5d8 (RTGM15 조합 취소! + closeItemPopupList). Exactly one CLR's worth.
  const handled = h.c.handleNativeMenuPointer({ x: 188, y: 368 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().noticeKind, 'general', 'instruction dismissed and the RTGM15 조합 취소! notice is showing');
  assert.equal(h.menu.snapshot().mergeFirst, null, 'merge is disarmed by the cancel');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor stays on slot 0');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on cancel-key tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 1, 'combine-cancel dispatched exactly once');
  assert.equal(h.c.armedCombineSlot, null, 'host merge arm cleared like one CLR');
});

test('S11-V01 round 3 pointer path: tap on another bag cell closes the instruction and moves the cursor, merge kept', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bind handleNativeMenuPointer into context
  vm.runInContext(fnSource('handleNativeMenuPointer'), h.c);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap bag slot 1 (x: 90, y: 133 — NATIVE_MENU bag x0 63 + 22, y0 124,
  // 19px cell). Native Menu_ProcessTouchTable 0x51d30: another cell only
  // moves the selection (0x51e74 strbne), no -5.
  const handled = h.c.handleNativeMenuPointer({ x: 90, y: 133 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().notice, null, 'popup is dismissed');
  assert.equal(h.menu.snapshot().noticeKind, null, 'instruction closed');
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge stays armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 1, 'cursor moved to the tapped cell');
  assert.equal(h.effects.filter(e => e?.effect === 'select-slot').length, 1, 'cursor move dispatched once');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on cursor-move tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on cursor-move tap');
});

test('S11-V01 round 3 pointer path: tap on the selected cell (slot 0) only closes the instruction, no combine', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bind handleNativeMenuPointer into context
  vm.runInContext(fnSource('handleNativeMenuPointer'), h.c);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);

  // Tap bag slot 0 (x: 70, y: 133 — the already-selected cell). Native
  // Menu_ProcessTouchTable 0x51d30 would send -5 at 0x51e88 into
  // keyPressed_SelectMerger and combine at once; the approved correction
  // (the bug's own condition) only closes the instruction here.
  const handled = h.c.handleNativeMenuPointer({ x: 70, y: 133 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().notice, null, 'popup is dismissed');
  assert.equal(h.menu.snapshot().mergeFirst, 2, 'merge stays armed on slot 2');
  assert.equal(h.menu.snapshot().bagSel, 0, 'cursor stays on slot 0');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on current-cell tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on current-cell tap');
});

test('S11-V01 round 3 pointer path: tap on a tab icon closes the instruction and switches the tab', () => {
  const h = inventoryHost({ pack: 1, item: 39 });
  Object.assign(h.c, { armCombineSlot, combineItems });
  insertItem(h.session.game, 1);
  insertItem(h.session.game, 40);

  // Bind handleNativeMenuPointer into context
  vm.runInContext(fnSource('handleNativeMenuPointer'), h.c);

  // Move cursor to slot 2 and arm combine
  h.menu.move('right');
  h.menu.move('right');
  h.menu.confirm(); // open popup
  h.menu.move('right'); // popupSel = 1 (combine)
  const armResult = h.menu.confirm();
  assert.equal(armResult.effect, 'combine-arm');
  h.c.handleMenuEffect(armResult);

  assert.equal(h.menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(h.menu.snapshot().mergeFirst, 2);
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.menu.snapshot().tab, 0);

  // Tap the character tab icon (x: 20, y: 124 — leaf strip x 13, tab 1 at
  // y 117, 15x15). Native ItemMenu_checkTouchPoint 0x4ab74 continues past
  // the closed popup to GMenuFrame_checkPointGameMenuIcon 0x4ac1c, which
  // switches the tab.
  const handled = h.c.handleNativeMenuPointer({ x: 20, y: 124 });
  assert.equal(handled, true, 'tap is consumed');
  assert.equal(h.menu.snapshot().noticeKind, null, 'instruction closed');
  assert.equal(h.menu.snapshot().tab, 1, 'tab switched to character');
  assert.equal(h.menu.snapshot().leaf, false, 'leaf left behind for the overview');
  assert.equal(h.effects.filter(e => e?.effect === 'switch-tab').length, 1, 'tab switch dispatched once');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-confirm').length, 0, 'no combine dispatched on tab tap');
  assert.equal(h.effects.filter(e => e?.effect === 'combine-cancel').length, 0, 'no combine-cancel dispatched on tab tap');
});
