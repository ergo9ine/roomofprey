import test from 'node:test';
import assert from 'node:assert/strict';
import { audioFrameHost } from './helpers/s18-audio-host.js';
import { nativeS18R3 } from './helpers/s18-r3-native.js';

// CheckPlayBGM 0x5cabc -> CheckAndPlayBGM 0x5ca6c..88 can reload a
// reserved missing clip (LoadBGMSound 0x5c950 create / 0x5c98c read).
// timerCB 0x568c8 finishes that work before AfterPaint samples at 0x56780.
for (const bgmMs of [7, 25]) {
  test(`S21-V01: room transition charges ${bgmMs}ms of successful clip creation at its frame tail`, async () => {
    const h = audioFrameHost({ owner: 'room', phase: 'released', period: 50, paintMs: 10, bgmMs });
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
    const paint = h.c.gameStep;
    h.c.gameStep = token => {
      // The real room first-Process call reserves the retained selection;
      // the ordinary global tail, not the test, then reloads the player.
      h.c.serviceNativeMapBgm(token, true);
      assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
      assert.deepEqual(h.calls, []);
      return paint(token);
    };
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'load']);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
    const native = nativeS18R3('audio_frame', 50, 10, bgmMs);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, bgmMs === 7 ? 1050 : 1065);
    assert.deepEqual(h.time.reads.slice(-2), [1010 + bgmMs, 1010 + bgmMs]);
  });
}

test('S21-V01: disabled BGM keeps the ordinary room completion budget', async () => {
  const h = audioFrameHost({ owner: 'room', phase: 'requested', period: 50, paintMs: 10, bgmMs: 7 });
  h.c.bgmEnabled = false;
  await h.frame();
  assert.deepEqual(h.calls, ['Render']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 50, 10, 0).deadline);
});
