// S05-01 (round 24): a room key pressed and released between two Process ticks
// while the cursor camera pans does nothing in the APK, whatever the tap speed.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode on BOTH exit paths
//   (0x3d038..0x3d048 and 0x3d054..0x3d064) with no test of the key or camera.
// - GameFrame_KeyProcess 0x3d784 returns at 0x3d7a4..0x3d7a8 when _iKeyCode is
//   -9999, before the camera gate 0x3d7ac..0x3d7b4; with the UP already stored,
//   no quick save/menu/minimap/reset/cycle/step can run when the pan ends.
// - Cursor_moveX 0x31324..0x31334 setSmoothCameraPixel arms the walking pan.
// Approved ROP1-B90 latches a sub-frame press until a Process has seen it;
// S05-01: that Process is the camera-gated one, so the latch and its
// quick-save/menu reservation die there, like the native slot the UP cleared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { movePlayerCursor } from '../src/game/player-actions.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);

/** Real map 7 room-idle host: real VM, app.js owners, quicksave/menu owners. */
function makeHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput']);
  h.c.movePlayerCursor = movePlayerCursor;
  const effects = { resets: 0, cycles: 0, opens: 0, writes: 0 };
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const realOpen = h.c.processQuickSaveOpen;
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.processQuickSaveOpen = (...args) => { effects.opens += 1; return realOpen(...args); };
  h.c.saveGame = () => { effects.writes += 1; };
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return { ...h, effects };
}

/** Walk the cursor into the right dead zone: the real VM arms a camera pan. */
function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

const CASES = {
  '0': {
    down: h => h.c.requestQuickSave({ keyboard: true }),
    acted: h => h.c.quickSaveState !== null || h.effects.opens > 0 || h.effects.writes > 0,
  },
  CLR: { down: h => h.c.openNativeMenu(0, { keyboard: true }), acted: h => h.menu.isOpen() },
  '7': { down: h => h.c.openReferenceShortcut('chars', { keyboard: true }), acted: h => h.menu.isOpen() },
  '9': { down: h => h.c.openReferenceShortcut('keywords', { keyboard: true }), acted: h => h.menu.isOpen() },
  '*': { down: h => h.c.toggleMinimap({ keyboard: true }), acted: h => h.minimapOpen.value === true },
  '1': { down: h => h.c.resetActorAction(), acted: h => h.effects.resets > 0 },
  '3': { down: h => h.c.cycleItemAction(), acted: h => h.effects.cycles > 0 },
  LEFT: {
    down: h => h.c.moveSessionCursor(-1, 0, false, -3),
    acted: (h, before) => h.session.snapshot().cursor.x !== before.x,
    direction: true,
  },
};

/** The key-up the browser delivers for each case's key-down. */
const RELEASE = {
  '0': { key: '0', code: 'Digit0' },
  CLR: { key: 'Escape', code: 'Escape' },
  '7': { key: '7', code: 'Digit7' },
  '9': { key: '9', code: 'Digit9' },
  '*': { key: '*', code: 'NumpadMultiply' },
  '1': { key: '1', code: 'Digit1' },
  '3': { key: '3', code: 'Digit3' },
  LEFT: { key: 'ArrowLeft', code: 'ArrowLeft' },
};

function release(h, name) {
  const action = h.c.keyActionFor(RELEASE[name], { release: true })?.action;
  h.c.releaseNativeRoomKey(action, RELEASE[name]);
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

for (const [name, c] of Object.entries(CASES)) {
  test(`S05-01 ${name} tapped during the camera pan is dropped even before its first Process`, () => {
    const h = makeHost();
    armPan(h);
    const before = h.session.snapshot().cursor;
    assert.notEqual(c.down(h), false, `${name} takes the native key slot`);
    release(h, name);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'no Process has seen the press yet, so ROP1-B90 latches the key-up');
    finishPan(h);
    assert.equal(c.acted(h, before), false, `the released ${name} tap does nothing after the pan`);
    if (c.direction) {
      assert.deepEqual(h.session.snapshot().cursor, before, 'the dropped direction never steps');
    }
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
  });

  test(`S05-01 ${name} held through the camera pan is processed when it ends`, () => {
    const h = makeHost();
    armPan(h);
    const before = h.session.snapshot().cursor;
    assert.notEqual(c.down(h), false, `${name} takes the native key slot`);
    finishPan(h);
    assert.equal(c.acted(h, before), true, `the held ${name} key acts after the pan`);
  });
}

test('ROP1-B90 a sub-frame tap outside a pan still acts once', () => {
  const h = makeHost();
  assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
  const before = h.session.snapshot().cursor;
  h.c.moveSessionCursor(-1, 0, false, -3);
  h.c.releaseNativeRoomKey('left', { key: 'ArrowLeft', code: 'ArrowLeft' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  h.step();
  assert.equal(h.session.snapshot().cursor.x, before.x - 6, 'the latched tap moves once');
  assert.equal(h.session.nativeCursorInput.key, null);
});
