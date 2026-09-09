/** S18 round 2: the pack-3 main timer is one serialized whole frame in the
 *  native integer wall-clock domain.
 *
 * Native: timerCB @0x7ea48 calls Process @0x7ea68 and Render @0x7ea6c, flushes
 * the LCD at 0x7ea98, polls audio at 0x7ea9c/0x7eaa0, and only then tail-calls
 * MyTimer_setTimerAfterPaint @0x7eaac. That callee samples the finish clock at
 * 0x7e954, computes period-(finish-start) at 0x7e96c-0x7e97c and clamps the
 * delay to >= 10 ms at 0x7e980-0x7e9c0 before arming.
 *
 * MIDASKernelManager::currentTime @0x9a78c returns ftime's signed
 * seconds*1000 + integer milliseconds (the shipped bridge resolves ftime to
 * CLOCK_REALTIME), and timerLoop @0x9a7c0 admits now+10 > due on that same
 * signed wall clock (@0x9a7e4, @0x9a810-@0x9a81c, @0x9a8e8-@0x9a8f8).
 *
 * The tests execute the REAL `rop3Pump` sliced from src/app.js; only the
 * painting owners and the audio reducer are inert stubs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

const noop = () => {};

function pumpHost({ initialDeadline = 1005 } = {}) {
  let wall = 1000;
  let raf = 1000;
  let sliceCalls = 0;
  let paintCalls = 0;
  let sliceFinish = null;
  let postSlice = null; // wall samples handed out after the slice finished
  let sliceDone = false;
  const session = {
    game: { titleBannerStep: -1 },
    _hostPumpDeadline: initialDeadline,
    _hostFrameSeq: 0,
  };
  const context = hostContext(vm, {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 1000, rop3PumpPerfLastMs: 1000, rop3FramePeriodMs: 50,
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => (sliceDone && postSlice && postSlice.length ? postSlice.shift() : wall), rop3MonotonicNow: () => raf,
    rop3PlaytimeSlice: noop, rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop,
    rop3NotebookSlice: noop, rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop,
    rop3GameSlice: async () => {
      sliceCalls += 1;
      await Promise.resolve();
      await Promise.resolve();
      if (sliceFinish !== null) { wall = sliceFinish; raf = sliceFinish; } // a 75 ms Process/Render/flush/audio callback
      sliceDone = true;
    },
    rop3PaintFrame: () => { paintCalls += 1; },
    rop3ActivePaintTail: Promise.resolve(),
    rop3RenderRoomWithBand: async () => {},
    rop3Host: { saves: {}, title: { paint: noop }, credits: { status: () => ({ mounted: false }) } },
    rop3: { session },
    requestAnimationFrame: noop, canvas: { dataset: {} }, rop3GameStarted: false,
  }, [functionSource('rop3Pump')]);
  return {
    context, session,
    get wall() { return wall; }, set wall(value) { wall = value; },
    get raf() { return raf; }, set raf(value) { raf = value; },
    set sliceFinish(value) { sliceFinish = value; },
    set postSlice(value) { postSlice = value; },
    get sliceCalls() { return sliceCalls; },
    get paintCalls() { return paintCalls; },
  };
}

test('S18-01: timerCB is one whole frame and re-arms from the paint finish clock', async () => {
  const h = pumpHost();
  h.sliceFinish = 1075;
  h.context.rop3Pump(1000); // now+10 > 1005 -> due
  assert.equal(h.sliceCalls, 1, 'timerCB starts exactly one Process/Render');
  assert.equal(h.paintCalls, 0, 'the callback has not finished yet');

  h.context.rop3Pump(1041); // a second rAF while the 75 ms callback still paints
  assert.equal(h.sliceCalls, 1, 'no second timerCB overlaps the unfinished paint');
  assert.equal(h.paintCalls, 0, 'the deferred poll starts no repaint either');

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.paintCalls, 1, 'the single callback painted its frame');
  // finish 1075, start 1000: delay = max(10, 50 - 75) = 10 -> due 1085.
  assert.equal(h.session._hostPumpDeadline, 1085,
    'MyTimer_setTimerAfterPaint @0x7e94c measures the real 75 ms cost and clamps to 10 ms');
});

test('S18-01: a completed costly frame does not leave the old start+period deadline armed', async () => {
  const h = pumpHost();
  h.sliceFinish = 1075;
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 1085, 'due at finish+10, never start+50');
  // Native timerLoop admits only when now+10 > due strictly; 1076+10 > 1085.
  h.wall = 1076; h.raf = 1076;
  h.context.rop3Pump(1076);
  assert.equal(h.sliceCalls, 2, 'the next callback starts after the serialized deadline');
  await new Promise((resolve) => setImmediate(resolve));
});

test('S18-02: the frame deadline lives in the wall domain, not the rAF origin', async () => {
  const h = pumpHost({ initialDeadline: 1050 });
  // A real wall 500 ms with the rAF/performance origin at 1041 must NOT
  // admit: timerLoop @0x9a7c0 compares currentTime()+10, not rAF+10.
  h.wall = 500; h.raf = 1041;
  h.context.rop3Pump(1041);
  assert.equal(h.sliceCalls, 0, 'rAF 1041+10 does not cross a wall deadline of 1050');
  await new Promise((resolve) => setImmediate(resolve));

  // A forward wall step admits immediately on the next host poll.
  h.wall = 6000; h.raf = 1042; h.sliceFinish = 6050;
  h.context.rop3Pump(1042);
  assert.equal(h.sliceCalls, 1, 'wall 6000+10 > 1050 delivers at once');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 6060,
    'rearm is finish(6050)+max(10,50-cost(50)) in the wall domain');
});

test('S18-02: a backward wall step stalls delivery until now+10 passes the deadline', async () => {
  const h = pumpHost({ initialDeadline: 1050 });
  h.wall = 500; h.raf = 1043;
  h.context.rop3Pump(1043);
  assert.equal(h.sliceCalls, 0, 'wall rollback leaves the pending wall deadline in the future');
  h.wall = 1041; // now+10 == 1051 > 1050: strictly due
  h.context.rop3Pump(1044);
  assert.equal(h.sliceCalls, 1, 'the frame is admitted only after the wall clock catches up');
  await new Promise((resolve) => setImmediate(resolve));
});

// MyTimer_setTimerAfterPaint @0x7e94c: finish = MC_knlCurrentTime @0x7e954;
// `subs/sbc` @0x7e96c-0x7e970 keeps finish-start SIGNED and only the final
// delay is clamped (@0x7e980-0x7e9c0: signed hi<0 -> 10, hi==0 && lo<10 -> 10).
// MC_knlSetTimer @0x938f4 then calls MIDASKernelManager::currentTime AGAIN
// (@0x9392c), adds it to the delay (@0x9393c adds/adc) and stores the
// deadline (@0x93950): a second, distinct clock sample.
test('S18-01/S18-02: an in-frame wall rollback keeps its signed cost (delay 550, due epoch+1050)', async () => {
  const h = pumpHost();
  h.sliceFinish = 500; // start 1000, finish 500: elapsed = -500
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  // delay = max(10, 50 - (500 - 1000)) = 550; deadline = armSample(500) + 550.
  assert.equal(h.session._hostPumpDeadline, 1050,
    'finish-start stays signed (0x7e96c) so the rollback lengthens the delay to 550');
});

test('S18-01: MC_knlSetTimer samples the clock again; the deadline uses the arm sample', async () => {
  const h = pumpHost();
  h.sliceFinish = 1020; // finish sample 1020 -> delay = 50 - 20 = 30
  h.postSlice = [1020, 1027]; // finish sample, then the distinct arm sample
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 1027 + 30,
    'deadline = second currentTime sample (0x9392c) + delay computed from the first');
});
