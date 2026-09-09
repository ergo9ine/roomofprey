import test from 'node:test';
import assert from 'node:assert/strict';
import { frameHost } from './helpers/s18-host.js';

// APK currentTime 0x690b8..e0 reads ftime; timerLoop 0x69220..24 compares
// now+10 > deadline. ROP1-B66 changes the clock; ROP1-B111 (S18-02) waits for
// deadline on non-20fps game periods and schedules from the due boundary.
test('ROP1-B66: the production frame pump ignores backward and forward wall jumps', () => {
  const h = frameHost();
  h.poll(100049, 900000);
  assert.equal(h.paints.length, 0, 'a forward wall jump must not admit an early frame');
  h.poll(100050, 1);
  assert.equal(h.paints.length, 1, 'a backward wall jump must not stall a due frame');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100121);
});

// MyTimer_setTimerAfterPaint 0x56780 and MC_knlSetTimer 0x62104 sample
// independently; the relative delay has a 30ms minimum (0x567dc..ec).
test('ROP1-B66: callback start, completion and arm use independent monotonic samples', () => {
  const h = frameHost();
  h.poll(100050, 1, [100050, 100054, 100150, 100151]);
  assert.deepEqual(h.time.reads, [100050, 100054, 100150, 100151]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100181);
});

test('ROP1-B66: production ShowNotify reserves 30ms in the same monotonic epoch', () => {
  const h = frameHost();
  h.c.appHidden = true;
  h.time.raf = 100060;
  h.time.wall = 1;
  h.c.onAppVisible();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100090);
  h.poll(100080, 999999);
  assert.equal(h.paints.length, 0);
  h.poll(100081, 0);
  assert.equal(h.paints.length, 1);
});
