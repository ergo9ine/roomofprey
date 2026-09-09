// GameFrame_KeyPressed 0x3dc44 stores at 0x3dc8c only when _iKeyCode is -9999
// (0x3dc70 ldr, 0x3dc74 cmp, 0x3dc78 beq). GameFrame_KeyReleased 0x3cfe4
// writes -9999 at 0x3d048 and 0x3d064 with no compare against the released key.
// Approved ROP1-B88 (S05-01): the port replaces a different key-down and
// clears the slot only when the released code is the one held.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { makeS05Host } from './helpers/s05-input-host.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor } from '../src/game/player-actions.js';

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode', 'requestQuickSave']);
  Object.assign(h.c, { movePlayerCursor, canSaveAt: () => ({ ok: true }),
    quickSaveState: null, quickSaveGen: 0 });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...event,
  });
  return { ...h, keyup };
}

test('ROP1-B88 a later direction replaces the held slot and only its keyup ends the hold', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false);
  assert.equal(h.session.nativeCursorInput.key.dx, 1);
  h.c.moveSessionCursor(0, -1, false, -1);
  const key = h.session.nativeCursorInput.key;
  assert.equal(key.nativeKey, -1);
  assert.equal(key.dy, -1);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, -1);
  h.keyup({ key: 'Enter', code: 'Enter' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: 'i', code: 'KeyI' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: '8', code: 'Digit8' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: 'ArrowUp', code: 'ArrowUp' });
  // Approved ROP1-B90 (S05-12): the unprocessed press stays latched; the next
  // Process performs it and ends the hold.
  assert.equal(h.session.nativeCursorInput.key, key);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
});

test('ROP1-B88 the same raw key does not restart the held slot', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  const key = h.session.nativeCursorInput.key;
  const down = h.session.nativeDirectionKeys.currentDownTime;
  h.c.moveSessionCursor(1, 0, false, -4);
  assert.equal(h.session.nativeCursorInput.key, key);
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, down);
});

test('ROP1-B88 menu and confirm replace a held direction and drop the displaced reservation', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  h.c.advanceInput(53);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 53);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  h.c.moveSessionCursor(-1, 0, false, -3);
  assert.equal(h.session.nativeCursorInput.key.kind, 'direction');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -3);
  assert.equal(h.c.pendingNativeMenuOpen, null);
});

// GameFrame_checkTouchPoint 0x3c938..0x3c948 emits 0x30 ('0') into
// GameFrame_KeyPressed 0x3dc44 just like the other HUD icons (0x3c8c0..0x3c960).
test('ROP1-B88 HUD quick-save replaces a pending menu or held direction like keyboard 0', async () => {
  const h = host();
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  await h.c.requestQuickSave({ keyboard: false });
  assert.equal(h.session.nativeCursorInput.key.kind, 'quicksave');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  const first = h.c.pendingNativeQuickSave;
  assert.equal(first.keyboard, false);
  await h.c.requestQuickSave({ keyboard: false });
  assert.equal(h.c.pendingNativeQuickSave, first, 'duplicate HUD 0 keeps the existing reservation');
});
