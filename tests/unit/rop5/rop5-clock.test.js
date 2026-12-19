/**
 * Pack-5 pure core clock (`src/packs/rop5/core/clock.js`): phase-locked
 * 33 ms cadence, boot `0 ms` anchor consumption, stall/backwards
 * re-anchor (exactly one step, no catch-up burst), pause/resume/reset,
 * option normalization, frozen snapshot, and `createTimer`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_FPS,
  ROP5_FRAME_MS,
  ROP5_STALL_RESET_MS,
  createRoP5Clock,
  createTimer,
} from '../../../src/packs/rop5/core/clock.js';

test('constants: canonical 30 fps / 33 ms frame / 250 ms stall reset', () => {
  assert.equal(ROP5_FPS, 30);
  assert.equal(ROP5_FRAME_MS, 33);
  assert.equal(ROP5_STALL_RESET_MS, 250);
});

test('initial poll at 1000 is unpaced and anchors; cadence stays phase-locked', () => {
  const clock = createRoP5Clock();
  const calls = [];
  const onTick = (tick, nowMs) => calls.push([tick, nowMs]);

  assert.deepEqual(clock.poll(1000, onTick), { stepped: true, tick: 1, reanchored: true });
  assert.equal(clock.tick, 1);
  assert.equal(clock.anchorMs, 1000);
  assert.equal(clock.paused, false);
  assert.equal(clock.frameMs, 33);

  assert.deepEqual(clock.poll(1010, onTick), { stepped: false, tick: 1, reanchored: false });
  assert.deepEqual(clock.poll(1033, onTick), { stepped: true, tick: 2, reanchored: false });
  assert.equal(clock.anchorMs, 1033);
  assert.deepEqual(clock.poll(1066, onTick), { stepped: true, tick: 3, reanchored: false });
  assert.equal(clock.anchorMs, 1066);

  // Phase-locked: a late poll advances the anchor by one frame (1066+33),
  // not to nowMs, so the next deadline is 1132 — not 1100+33.
  assert.deepEqual(clock.poll(1100, onTick), { stepped: true, tick: 4, reanchored: false });
  assert.equal(clock.anchorMs, 1099);
  assert.deepEqual(clock.poll(1131, onTick), { stepped: false, tick: 4, reanchored: false });
  assert.deepEqual(clock.poll(1132, onTick), { stepped: true, tick: 5, reanchored: false });

  assert.deepEqual(calls, [[1, 1000], [2, 1033], [3, 1066], [4, 1100], [5, 1132]]);
});

test('boot 0 ms anchor consumption: step(0) makes poll(10) skip and poll(33) step', () => {
  const clock = createRoP5Clock();
  const calls = [];
  const onTick = (tick, nowMs) => calls.push([tick, nowMs]);

  assert.deepEqual(clock.step(0, onTick), { stepped: true, tick: 1, reanchored: false });
  assert.equal(clock.anchorMs, 0);
  assert.deepEqual(clock.snapshot(), {
    tick: 1, anchorMs: 0, lastStepMs: 0, paused: false, frameMs: 33, stallResetMs: 250,
  });

  assert.deepEqual(clock.poll(10, onTick), { stepped: false, tick: 1, reanchored: false });
  assert.deepEqual(clock.poll(33, onTick), { stepped: true, tick: 2, reanchored: false });
  assert.deepEqual(calls, [[1, 0], [2, 33]]);
});

test('stall at 2000 re-anchors with exactly one step (no catch-up burst)', () => {
  const clock = createRoP5Clock();
  let steps = 0;
  const onTick = () => { steps += 1; };

  assert.deepEqual(clock.poll(1000, onTick), { stepped: true, tick: 1, reanchored: true });
  assert.deepEqual(clock.poll(1033, onTick), { stepped: true, tick: 2, reanchored: false });
  assert.deepEqual(clock.poll(1066, onTick), { stepped: true, tick: 3, reanchored: false });

  assert.deepEqual(clock.poll(2000, onTick), { stepped: true, tick: 4, reanchored: true });
  assert.equal(steps, 4, 'a stall runs exactly 1 step, zero catch-up');
  assert.equal(clock.anchorMs, 2000);

  assert.deepEqual(clock.poll(2010, onTick), { stepped: false, tick: 4, reanchored: false });
  assert.deepEqual(clock.poll(2033, onTick), { stepped: true, tick: 5, reanchored: false });
  assert.equal(steps, 5);
});

test('backwards clock jump re-anchors safely with one step', () => {
  const clock = createRoP5Clock();
  const calls = [];
  const onTick = (tick, nowMs) => calls.push([tick, nowMs]);

  assert.deepEqual(clock.poll(1000, onTick), { stepped: true, tick: 1, reanchored: true });
  assert.deepEqual(clock.poll(1033, onTick), { stepped: true, tick: 2, reanchored: false });
  // nowMs < anchorMs (1033): safe re-anchor, exactly one step.
  assert.deepEqual(clock.poll(500, onTick), { stepped: true, tick: 3, reanchored: true });
  assert.equal(clock.anchorMs, 500);
  assert.equal(clock.snapshot().lastStepMs, 500);

  assert.deepEqual(clock.poll(510, onTick), { stepped: false, tick: 3, reanchored: false });
  assert.deepEqual(clock.poll(533, onTick), { stepped: true, tick: 4, reanchored: false });
  assert.deepEqual(calls, [[1, 1000], [2, 1033], [3, 500], [4, 533]]);
});

test('pause() stops poll; resume() resets the anchor so the next poll is unpaced', () => {
  const clock = createRoP5Clock();
  let steps = 0;
  const onTick = () => { steps += 1; };

  assert.deepEqual(clock.poll(1000, onTick), { stepped: true, tick: 1, reanchored: true });
  clock.pause();
  assert.equal(clock.paused, true);
  assert.deepEqual(clock.poll(1033, onTick), { stepped: false, tick: 1, reanchored: false });
  assert.deepEqual(clock.poll(5000, onTick), { stepped: false, tick: 1, reanchored: false });
  assert.equal(steps, 1);

  clock.resume();
  assert.equal(clock.paused, false);
  assert.equal(clock.anchorMs, null);
  // Next poll fires immediately (unpaced), then the 33 ms gate applies again.
  assert.deepEqual(clock.poll(5010, onTick), { stepped: true, tick: 2, reanchored: true });
  assert.equal(clock.anchorMs, 5010);
  assert.deepEqual(clock.poll(5020, onTick), { stepped: false, tick: 2, reanchored: false });
  assert.deepEqual(clock.poll(5043, onTick), { stepped: true, tick: 3, reanchored: false });
  assert.equal(steps, 3);
});

test('resetAnchor() makes the very next poll fire unpaced', () => {
  const clock = createRoP5Clock();
  assert.deepEqual(clock.poll(1000), { stepped: true, tick: 1, reanchored: true });
  clock.resetAnchor();
  assert.equal(clock.anchorMs, null);
  assert.deepEqual(clock.poll(1010), { stepped: true, tick: 2, reanchored: true });
  assert.equal(clock.anchorMs, 1010);
  assert.deepEqual(clock.poll(1020), { stepped: false, tick: 2, reanchored: false });
  assert.deepEqual(clock.poll(1043), { stepped: true, tick: 3, reanchored: false });
});

test('reset() clears tick/anchor/lastStepMs/paused', () => {
  const clock = createRoP5Clock();
  clock.poll(1000);
  clock.poll(1033);
  clock.pause();
  assert.equal(clock.paused, true);

  clock.reset();
  assert.equal(clock.tick, 0);
  assert.equal(clock.paused, false);
  assert.equal(clock.anchorMs, null);
  assert.deepEqual(clock.snapshot(), {
    tick: 0, anchorMs: null, lastStepMs: null, paused: false, frameMs: 33, stallResetMs: 250,
  });
  // After reset the next poll is unpaced again.
  assert.deepEqual(clock.poll(5000), { stepped: true, tick: 1, reanchored: true });
});

test('option normalization: invalid frameMs/stallResetMs fall back to defaults', () => {
  const fallback = createRoP5Clock({ frameMs: 0, stallResetMs: NaN });
  assert.equal(fallback.frameMs, 33);
  assert.equal(fallback.snapshot().stallResetMs, 250);

  const negative = createRoP5Clock({ frameMs: -5, stallResetMs: Infinity });
  assert.equal(negative.frameMs, 33);
  assert.equal(negative.snapshot().stallResetMs, 250);

  const tooSmallStall = createRoP5Clock({ frameMs: 33, stallResetMs: 10 });
  assert.equal(tooSmallStall.snapshot().stallResetMs, 250);

  const custom = createRoP5Clock({ frameMs: 50, stallResetMs: 100 });
  assert.equal(custom.frameMs, 50);
  assert.equal(custom.snapshot().stallResetMs, 100);
  assert.deepEqual(custom.poll(0), { stepped: true, tick: 1, reanchored: true });
  assert.deepEqual(custom.poll(49), { stepped: false, tick: 1, reanchored: false });
  assert.deepEqual(custom.poll(50), { stepped: true, tick: 2, reanchored: false });
  // elapsed 100 >= stallResetMs (100) from anchor 50: one re-anchored step.
  assert.deepEqual(custom.poll(150), { stepped: true, tick: 3, reanchored: true });
});

test('non-finite poll skips without anchoring, stepping, or calling onTick', () => {
  const clock = createRoP5Clock();
  let calls = 0;
  const onTick = () => { calls += 1; };

  assert.deepEqual(clock.poll(NaN, onTick), { stepped: false, tick: 0, reanchored: false });
  assert.deepEqual(clock.poll(Infinity, onTick), { stepped: false, tick: 0, reanchored: false });
  assert.equal(clock.anchorMs, null);
  assert.equal(calls, 0);

  assert.deepEqual(clock.poll(1000, onTick), { stepped: true, tick: 1, reanchored: true });
  assert.equal(calls, 1);
  assert.deepEqual(clock.poll(NaN, onTick), { stepped: false, tick: 1, reanchored: false });
  assert.equal(calls, 1);
});

test('step() is unconditional: works while paused and reports lastStepMs', () => {
  const clock = createRoP5Clock();
  const calls = [];
  const onTick = (tick, nowMs) => calls.push([tick, nowMs]);

  clock.pause();
  assert.deepEqual(clock.step(2000, onTick), { stepped: true, tick: 1, reanchored: false });
  assert.equal(clock.anchorMs, 2000);
  assert.deepEqual(clock.poll(2033, onTick), { stepped: false, tick: 1, reanchored: false });

  // Non-finite step timestamp keeps the previous lastStepMs for the callback.
  assert.deepEqual(clock.step(NaN, onTick), { stepped: true, tick: 2, reanchored: false });
  assert.deepEqual(calls, [[1, 2000], [2, 2000]]);
  assert.equal(clock.snapshot().lastStepMs, 2000);
});

test('snapshot() returns a frozen copy without exposing mutable internals', () => {
  const clock = createRoP5Clock();
  clock.poll(1000);
  clock.poll(1033);

  const snap = clock.snapshot();
  assert.deepEqual(snap, {
    tick: 2, anchorMs: 1033, lastStepMs: 1033, paused: false, frameMs: 33, stallResetMs: 250,
  });
  assert.equal(Object.isFrozen(snap), true);
  // Frozen: a write cannot take effect (Reflect.set reports failure)...
  assert.equal(Reflect.set(snap, 'tick', 99), false);
  assert.equal(snap.tick, 2);
  // ...and never reaches the clock's internals either way.
  assert.equal(clock.tick, 2);
  assert.notEqual(clock.snapshot(), snap, 'each snapshot is a fresh object');
  assert.equal(clock.snapshot().tick, 2);
});

test('createTimer(0): immediately done with progress 1', () => {
  const timer = createTimer(0);
  assert.equal(timer.duration, 0);
  assert.equal(timer.elapsed, 0);
  assert.equal(timer.remaining, 0);
  assert.equal(timer.done, true);
  assert.equal(timer.progress, 1);

  assert.equal(timer.tick(), true);
  assert.equal(timer.elapsed, 0, 'a zero timer never overruns');
  timer.reset();
  assert.equal(timer.done, true);
  assert.equal(timer.progress, 1);
});

test('createTimer(1): done after exactly one tick, then reset re-arms', () => {
  const timer = createTimer(1);
  assert.equal(timer.duration, 1);
  assert.equal(timer.elapsed, 0);
  assert.equal(timer.remaining, 1);
  assert.equal(timer.progress, 0);
  assert.equal(timer.done, false);

  assert.equal(timer.tick(), true);
  assert.equal(timer.elapsed, 1);
  assert.equal(timer.remaining, 0);
  assert.equal(timer.progress, 1);
  assert.equal(timer.done, true);

  assert.equal(timer.tick(), true, 'extra ticks stay done');
  assert.equal(timer.elapsed, 1, 'elapsed never exceeds duration');

  timer.reset();
  assert.equal(timer.elapsed, 0);
  assert.equal(timer.remaining, 1);
  assert.equal(timer.progress, 0);
  assert.equal(timer.done, false);
});

test('createTimer(5): elapsed/remaining/progress/done across ticks and reset', () => {
  const timer = createTimer(5);
  assert.equal(timer.duration, 5);
  assert.equal(timer.done, false);

  const seen = [];
  for (let i = 0; i < 5; i += 1) {
    const done = timer.tick();
    seen.push([timer.elapsed, timer.remaining, timer.progress, done]);
  }
  assert.deepEqual(seen, [
    [1, 4, 0.2, false],
    [2, 3, 0.4, false],
    [3, 2, 0.6, false],
    [4, 1, 0.8, false],
    [5, 0, 1, true],
  ]);
  assert.equal(timer.done, true);

  assert.equal(timer.tick(), true);
  assert.equal(timer.elapsed, 5);

  timer.reset();
  assert.equal(timer.elapsed, 0);
  assert.equal(timer.remaining, 5);
  assert.equal(timer.progress, 0);
  assert.equal(timer.done, false);
  assert.equal(timer.tick(), false);
  assert.equal(timer.elapsed, 1);
});

test('createTimer normalization: negative/fractional/non-finite durations', () => {
  assert.equal(createTimer(-3).duration, 0);
  assert.equal(createTimer(-3).done, true);
  assert.equal(createTimer(2.9).duration, 2);
  assert.equal(createTimer(NaN).duration, 0);
  assert.equal(createTimer(Infinity).duration, 0);
  assert.equal(createTimer(undefined).duration, 0);
});
