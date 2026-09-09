import test from 'node:test';
import assert from 'node:assert/strict';
import { audioFrameHost } from './helpers/s18-audio-host.js';
import { nativeS18R3 } from './helpers/s18-r3-native.js';

// timerCB 0x568c4/0x568c8/0x568cc flushes, services BGM/effects, THEN
// MyTimer_setTimerAfterPaint 0x56780 samples completion. 0x56798..0x567e8
// subtracts the whole callback and clamps to 30; arm samples at 0x62104.
test('S18-V01: full ARM callback charges BGM and effect service before a separate arm sample', () => {
  assert.deepEqual(nativeS18R3('audio_frame', 100, 30, 7, 3, 2), {
    order: ['Process', 'Render', 'flush', 'BGM', 'effect'],
    reads: [1000, 1040, 1042], start: 1000, deadline: 1102,
  });
});

for (const owner of ['minigame', 'event', 'menu']) {
  test(`S18-V01: ${owner} charges successful retained-clip playback to the frame budget`, async () => {
    const native = nativeS18R3('audio_frame', 55, 0, 20);
    const h = audioFrameHost({ owner });
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'play']);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1055);
    assert.deepEqual(h.time.reads.slice(-2), [1020, 1020]);
  });
}

test('S18-V01: expensive audio obeys the 30ms floor, without catching up', async () => {
  const h = audioFrameHost({ paintMs: 10, bgmMs: 40 });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 55, 10, 40).deadline);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1080);
  assert.equal(h.paints.length, 1);
});

test('S18-V01: a title completion still includes its paint work and uses the shared 30ms floor', async () => {
  const h = audioFrameHost({ owner: 'title', period: 50, paintMs: 35 });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 50, 35, 0).deadline);
});

test('S18-V01: busy-frame notifications remain fenced through post-paint audio and rearming', async () => {
  const h = audioFrameHost({ owner: 'event', deferred: true });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  let delivered;
  h.busyFrame.notify(true, () => { delivered = {
    wall: h.time.wall, deadline: h.c.frameLoop.nativeTimer.deadline, calls: [...h.calls],
  }; });
  assert.equal(delivered, undefined);
  await h.complete(1010);
  assert.deepEqual(delivered, { wall: 1030, deadline: 1060, calls: ['Render', 'play'] });
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});

test('S18-V01: other packs keep RAF cadence without running the pack-1 audio tail', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = audioFrameHost({ owner: 'event', pack });
    h.c.frameLoop(1000); await Promise.resolve();
    assert.deepEqual(h.calls, ['Render']);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1000);
  }
});
