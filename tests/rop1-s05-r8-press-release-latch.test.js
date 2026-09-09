// GameFrame_KeyPressed 0x3dc44 stores at 0x3dc8c; GameFrame_KeyReleased 0x3cfe4
// writes -9999 at 0x3d038..0x3d048/0x3d054..0x3d064 without asking whether
// KeyProcess 0x3d784 ever saw the press, so a press+release delivered between
// two Process ticks does nothing.
// Approved ROP1-B90 (S05-12): the port latches that unprocessed press and ends
// the hold in the Process that consumes it (Cursor_MoveAndCheck 0x3162c).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { makeS05Host } from './helpers/s05-input-host.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor, EXAMINE_HOVER_PARTS } from '../src/render/native-cursor.js';

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...event,
  });
  return { ...h, keyup };
}

test('ROP1-B90 a direction released before Process still moves once, then the hold ends', () => {
  const h = host();
  const before = h.session.snapshot().cursor;
  h.c.moveSessionCursor(1, 0, false, -4);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -4, 'the unprocessed press stays latched');
  h.c.processNativeCursorInput();
  const after = h.session.snapshot().cursor;
  assert.equal(after.x, before.x + 6, 'Cursor_MoveAndCheck 0x3162c runs once for the latched press');
  assert.equal(after.y, before.y);
  assert.equal(h.session.nativeCursorInput.key, null, 'the Process end releases the latched key');
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, before.x + 6, 'no second move');
});

test('ROP1-B90 a notebook key released before Process still opens on the next Process', () => {
  const h = host();
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  h.keyup({ key: '7', code: 'Digit7' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55, 'the unprocessed menu key stays latched');
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1, 'the reservation survives the key-up');
  h.step();
  assert.equal(h.c.nativeMenu.isOpen(), true);
  assert.equal(h.session.nativeCursorInput.key, null);
});

test('ROP1-B90 a held direction still stops on its key-up after Process consumed it', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -4, 'a processed direction stays held');
  const held = h.session.snapshot().cursor.x;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key, null, 'KeyReleased clears a processed key immediately');
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, held);
});

// S15-03: GameFrame_KeyProcess 0x3d7ac..0x3d7b4 returns while getCameraState()
// 0x4e60c != 0, so a Process HAS seen the direction key; GameFrame_KeyReleased
// 0x3d038..0x3d048/0x3d054..0x3d064 then stores -9999, and the tap never moves.
test('S15-03 a short direction tap released after a camera-gated Process is dropped', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  now = 1055; h.step();
  now = 1110; h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null);

  now = 1150;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'KeyReleased clears a key the camera-gated Process has seen');
  assert.equal(h.session.nativeCursorInput.key, null);

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 60;
    h.step();
  }
  assert.equal(h.session.snapshot().cursor.x, before.x, 'no cursor move while camera glides');

  now += 60;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'the dropped tap never steps after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.movement, null);
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.c.maps.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  assert.deepEqual(plan.parts.map(({ image, x, y }) => ({ image, x, y })), EXAMINE_HOVER_PARTS);
});

test('S15-03 a >500ms direction hold released after a camera-gated Process is dropped', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  for (let i = 0; i < 10; i++) {
    now += 55;
    h.step();
  }
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null);

  now = 1600; // 600ms held before key-up
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the gated Process already saw the key, so KeyReleased drops it');
  assert.equal(h.session.nativeCursorInput.key, null);

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 55;
    h.step();
  }
  now += 55;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'no fast step after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.movement, null, 'no motion 2 is left behind');
  assert.equal(h.session.nativeCursorInput.beforeFootMovement, null);
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.c.maps.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  assert.deepEqual(plan.parts.map(({ image, x, y }) => ({ image, x, y })), EXAMINE_HOVER_PARTS);
});

// S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
// a direction released before any Process saw it is already gone when the
// first camera-gated Process 0x3d7ac..0x3d7b4 runs; the B90 latch cannot
// survive the pan.
test('S05-01 a direction tap released before any camera-gated Process is dropped by the pan', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  now = 1055;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'no Process has seen this press, so ROP1-B90 latches it for the next Process');

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 60;
    h.step();
  }
  now += 60;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'the dropped tap never moves after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false);
});
