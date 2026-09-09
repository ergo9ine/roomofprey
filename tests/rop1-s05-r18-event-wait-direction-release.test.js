// Native rule: while an event owns input, EventMgr_OnMsgEvent 0x377f0
// installs MainFrame_NullKey 0x4d978 (GOT slot 0x76a08; `bx lr`) as the
// key-up callback, so an UP delivered during a camera/delay/shake/fade/popup/
// effect wait is dropped. GameFrame_KeyProcess 0x3d7ac still returns early
// before the 0x3d950 clear while the camera is busy, leaving the direction in
// _iKeyCode; after GameFrame_SetElementFunc reinstalls the room callbacks the
// cursor keeps stepping. GameFrame_KeyReleased 0x3cfe4 clears the slot for ANY
// key (0x3cfe8 overwrites the argument with the getCursorMotion result, then
// 0x3d048/0x3d064 store -9999), which is the APK's only cure.
// Approved ROP1-B06 (S05-V01, round 18): the port ends a matching held
// direction when its key-up arrives during ANY event wait, so the room
// resumes with no movement. Keep B69 for the idle room (only the held key
// matches) and keep an active OK motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { makeS05Host } from './helpers/s05-input-host.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor } from '../src/game/player-actions.js';

const BODY = { tagName: 'BODY' };

// Event 11 = camera smooth pan to (116,61) (map 1's event-11 tail, op 2);
// event 12 = five blocking delay ticks (op 14).
function host() {
  const h = makeS05Host({ events: { 11: '0274003d00', 12: '0e05' } });
  h.c.audioOwner = { markNativeRoomReturn() {} };
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

function runWaitOut(h) {
  let guard = 0;
  while (h.session.wait !== null && guard < 200) { h.step(); guard += 1; }
  assert.equal(h.session.wait, null, `the scripted wait ended (${guard} frames)`);
}

for (const [label, eventId, wait] of [
  ['camera pan', 11, 'camera'],
  ['delay', 12, 'delay'],
]) {
  test(`S05-V01 a direction released during the ${label} wait does not run after the event`, () => {
    const h = host();
    h.press();
    const input = h.session.nativeCursorInput;
    assert.equal(input.key?.kind, 'direction');
    assert.equal(input.directionKeys.currentRawKey, -4);
    assert.equal(h.session.dispatchEvent(255, eventId), true);
    assert.equal(h.session.wait, wait);
    const x0 = h.session.snapshot().cursor.x;
    // Real browser key-up path: releaseNativeRoomKey via the app.js listener.
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
    // Approved ROP1-B06 (S05-V01): the dropped UP ends the hold immediately.
    assert.equal(input.key, null, 'the held direction ends on its key-up inside the event wait');
    assert.equal(input.directionKeys.currentRawKey, null);
    assert.equal(input.directionKeys.currentDownTime, 0);
    runWaitOut(h);
    const xs = [];
    for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
    assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not keep running after the event');
  });
}

test('S05-V01 a direction still physically held at the event end keeps moving', () => {
  const h = host();
  h.press();
  h.session.dispatchEvent(255, 11);
  assert.equal(h.session.wait, 'camera');
  const x0 = h.session.snapshot().cursor.x;
  runWaitOut(h);
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction', 'no key-up was delivered; the hold survives');
  assert.equal(input.directionKeys.currentRawKey, -4);
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.ok(xs.every((x, i) => x === x0 + (i + 1) * 6), `held direction keeps stepping: ${xs}`);
});

test('S05-V01 a different key-up during the camera wait leaves the held direction', () => {
  // Approved ROP1-B69: the idle room (and an event wait) still only clears the
  // matching held key; the APK's any-key cure is not ported.
  const h = host();
  h.press();
  h.session.dispatchEvent(255, 11);
  h.keyup({ key: 'Enter', code: 'Enter' });
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

test('S05-V01 the dialogue-wait direction release is unchanged', () => {
  const h = host();
  h.press();
  h.session.wait = 'dialogue';
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
});
