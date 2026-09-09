/**
 * S22-K04: a key-up is matched to the held key by its physical code.
 *
 * Native:
 * - MainActivity.dispatchKeyEvent (classes.dex code_off 0x3d574) forwards the
 *   UP with toWipiKey (0x3d634) alone; the only KeyEvent accessors used are
 *   getKeyCode, getAction and getRepeatCount. Shift (getMetaState /
 *   getUnicodeChar) never changes the WIPI code, so the browser keyup
 *   { key: '*', code: 'Digit8' } (Shift pressed after the 8 went down) is the
 *   same KEYCODE_8 UP as an unshifted release.
 * - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode 0x8bdf0
 *   (0x3d03c..0x3d048, 0x3d058..0x3d064), so any UP ends the held direction.
 *
 * The test drives the real app.js keydown/keyup listeners and the real
 * GameSession cursor latch; it fails while the release path sees '*' (42)
 * instead of the physical Digit8 (50) and leaves the direction held.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { movePlayerCursor } from '../src/game/player-actions.js';
import { shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const helperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

function makeFixture() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let now = 1000;
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
  });
  helperScript.runInContext(c);
  const keydown = keydownScript.runInContext(c);
  const keyup = keyupScript.runInContext(c);
  return {
    ...h,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      keydown({
        type: 'keydown', key, code, repeat: false, shiftKey: false,
        target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
      });
    },
    up(key, code, extra = {}) {
      keyup({
        type: 'keyup', key, code, repeat: false, shiftKey: false,
        target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
      });
    },
  };
}

const held = h => h.session.nativeCursorInput?.key ?? null;
const cursorY = h => h.session.snapshot().cursor.y;

test('S22-K04 Shift-changed top-row 8 UP releases the held UP direction', () => {
  const h = makeFixture();
  const y0 = cursorY(h);
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  const y1 = cursorY(h);
  assert.ok(y1 < y0, 'the held 8 moved the cursor up');
  assert.equal(held(h).nativeKey, 50, 'the held slot is the physical Digit8 (WIPI 50)');
  // Shift went down after the key; the browser reports the UP as '*'.
  h.setNow(1020); h.up('*', 'Digit8', { shiftKey: true });
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'the physical Digit8 UP ends the hold');
  const y2 = cursorY(h);
  h.setNow(1200); h.c.processNativeCursorInput();
  h.setNow(1400); h.c.processNativeCursorInput();
  assert.equal(cursorY(h), y2, 'a released direction never keeps moving');
});

test('S22-K04 control: an unshifted 8 UP still releases', () => {
  const h = makeFixture();
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50);
  h.setNow(1020); h.up('8', 'Digit8');
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});

test('S22-K04 a different physical key UP still leaves the held direction', () => {
  const h = makeFixture();
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50);
  // Shift+3 is the browser '#' alias; it is not the physical Digit8 key.
  h.setNow(1020); h.up('#', 'Digit3', { shiftKey: true });
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50, 'the # key-up must not release Digit8');
  // NumpadSubtract is the other '#' form; it is not the held key either.
  h.setNow(1040); h.up('-', 'NumpadSubtract');
  h.setNow(1050); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50, 'the NumpadSubtract key-up must not release Digit8');
  h.setNow(1060); h.up('8', 'Digit8');
  h.setNow(1070); h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});
