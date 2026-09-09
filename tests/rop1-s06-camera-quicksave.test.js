import test from 'node:test';
import assert from 'node:assert/strict';
import * as quick from '../src/ui/native-quicksave.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

function host() {
  const h = makeS05Host();
  Object.assign(h.c, quick, {
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    playtimeMs: 100, canSaveAt: () => ({ ok: true }),
    hideFrameError() {}, stampQuickSavePaint() {}, timerRemainingMs: () => 10000,
  });
  loadFunctions(h.c, ['requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen',
    'quickSaveOwnsInput']);
  return h;
}

// GameFrame_KeyPressed 0x3dc70..0x3dc8c admits raw48 without checking
// camera state. KeyProcess 0x3d7ac..0x3d7b4 retains it while moving;
// 0x3da18..0x3da28 pauses and opens QuikSave after camera state becomes0.
// QuikSave_OnMsgOpen 0x5b780..0x5b7a0 installs state3 and notice29/width80.
for (const keyboard of [false, true]) {
  test(`S06-V01 ${keyboard ? 'keyboard' : 'HUD'} quicksave survives a real camera pan`, () => {
    const h = host(); h.reserve();
    h.c.requestQuickSave({ keyboard });
    assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
    assert.ok(h.c.pendingNativeQuickSave);
    assert.equal(h.c.quickSaveState, null);
    // Exercise GameFrame_Process's own timer identity replacement too.
    h.c.timerRun = h.c.pendingNativeQuickSave.timer = { running: false, remainingMs: 10000 };
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100);
      h.step();
      assert.equal(h.c.quickSaveState, null);
      assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
      assert.ok(h.c.pendingNativeQuickSave, 'same-owner reservation survives the blocked Process');
      assert.equal(h.c.pendingNativeQuickSave.timer, h.c.timerRun);
    }
    h.step();
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_OPEN);
    assert.equal(h.c.quickSaveState.nativePack1, true);
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.pendingNativeQuickSave, null);
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

test('S06-V01 stale session/request/map/timer cannot open a deferred save', () => {
  for (const invalidate of [
    h => { h.c.request++; },
    h => { h.c.timerRun = { ...h.c.timerRun }; },
    h => { h.c.pendingNativeQuickSave.mapId++; },
    h => { h.c.pendingNativeQuickSave.session = {}; },
  ]) {
    const h = host(); h.reserve(); h.c.requestQuickSave({ keyboard: true });
    invalidate(h);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) { assert.ok(++ticks < 100); h.step(); }
    h.step();
    assert.equal(h.c.quickSaveState, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
  }
});

// S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
// a save key released before the first camera-gated Process is gone when that
// Process (0x3d7ac..0x3d7b4) runs; the deferred save never opens.
test('S05-01 a keyup before the camera gate drops a HUD-generated save key', () => {
  const h = host(); h.reserve(); h.c.requestQuickSave({ keyboard: false });
  const key = h.session.nativeCursorInput.key, owner = h.c.pendingNativeQuickSave;
  h.c.releaseNativeRoomKey('confirm');
  assert.equal(h.session.nativeCursorInput.key, key);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false);
  assert.equal(h.c.pendingNativeQuickSave, owner);
  h.c.releaseNativeRoomKey('quicksave');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48, 'the unprocessed save key is latched');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  assert.ok(h.c.pendingNativeQuickSave);
  h.step();
  assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process dropped the latch');
  assert.equal(h.c.pendingNativeQuickSave, null);
  let ticks = 0;
  while (h.session.cursorCameraTarget !== null) { assert.ok(++ticks < 100); h.step(); }
  h.step();
  assert.equal(h.c.quickSaveState, null, 'nothing opens after the pan');
});
