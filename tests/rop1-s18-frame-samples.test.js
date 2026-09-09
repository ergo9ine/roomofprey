import test from 'node:test';
import assert from 'node:assert/strict';
import { frameHost } from './helpers/s18-host.js';
import { nativeS18 } from './helpers/s18-native.js';

// currentTime 0x690b8 uses ftime; the APK bridge 0x1bc080 resolves to
// system_clock::now. timerLoop 0x69110/0x69220..24 tests wallNow+10>deadline.
test('ROP1-B66: monotonic reservations keep advancing across wall corrections', () => {
  assert.deepEqual(nativeS18('pump'), [
    { wall: 100525, scheduled: 1 }, { wall: 99500, scheduled: 0 },
    { wall: 100040, scheduled: 0 }, { wall: 100041, scheduled: 1 },
  ]);
  for (const [raf, wall, count] of [[100025, 100525, 0], [100060, 99500, 1], [100500, 100040, 1], [99900, 100041, 0]]) {
    const h = frameHost(); h.poll(raf, wall); assert.equal(h.paints.length, count, `${raf}/${wall}`);
  }
});

test('ROP1-B66: Show reserves in the monotonic epoch and other packs still use RAF cadence', () => {
  const h = frameHost(); h.time.wall = 99500; h.time.raf = 100060;
  h.c.appHidden = true; h.c.onAppVisible();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100090);
  const other = frameHost(2); other.poll(100049, 999999); assert.equal(other.paints.length, 0);
  other.poll(100050, 1); assert.equal(other.paints.length, 1);
});

// MyTimer_setTimerAfterPaint 0x56780/0x567d0 and MC_knlSetTimer
// 0x62104/0x62128: armNow + max(30, period - (afterPaint - callbackStart)).
test('S18-03: timer arm takes its own sample after calculating the relative delay', () => {
  const native = nativeS18('reservation');
  assert.deepEqual(native, { reads: [100005,100006], deadline: 100072 });
  const h = frameHost(); h.c.frameLoop.nativeTimer.deadline = 100000;
  h.poll(50, 100000, [100000,100000,100005,100006]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
  // Approved ROP1-B111 (S18-02): non-20fps game period (71ms) waits until deadline.
  h.poll(100071,100071); assert.equal(h.paints.length,1, 'before deadline still waits');
  h.poll(100072,100072); assert.equal(h.paints.length,2);
});

// timerCB 0x5687c reads after timerLoop's poll, then stores _mTimer at
// 0x56890. AfterPaint subtracts that callback-start sample at 0x56794..9c.
test('S18-V01: callback-start has its own clock read after the timer poll', () => {
  const native = nativeS18('callback_start');
  assert.deepEqual(native, { reads: [100051,100055,100055], start: 100051, deadline: 100122 });
  const h = frameHost();
  h.c.drawTitle = () => { h.paints.push(h.time.wall); h.time.samples = [100055,100055]; };
  h.poll(123,100050,[100050,100051]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline,native.deadline);
  h.poll(100112,100112); assert.equal(h.paints.length,1);
});
