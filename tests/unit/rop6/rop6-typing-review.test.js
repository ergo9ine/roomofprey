// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTypingReview, simulateTypingRun } from '../../../tools/diff-harness/rop6_typing_review.mjs';

const autoRun = simulateTypingRun(40, 10, 153, []);
const tappedRun = simulateTypingRun(40, 10, 153, Object.freeze([7, 11, 25]));

/** @param {number[][]} frames @param {number} phase @returns {number} */
function firstPhase(frames, phase) {
  return frames.findIndex((frame) => frame[0] === phase);
}

test('typing review exports are importable functions', () => {
  assert.equal(typeof buildTypingReview, 'function');
  assert.equal(typeof simulateTypingRun, 'function');
});

test('automatic typed narration reaches hold outro and hidden at the contracted ticks', () => {
  assert.deepEqual([autoRun.hold, autoRun.out, autoRun.width, autoRun.taps], [40, 10, 153, []]);
  assert.deepEqual(autoRun.frames[0], [0, 100, 0, 10, 0]);
  assert.equal(firstPhase(autoRun.frames, 2), 16);
  assert.equal(firstPhase(autoRun.frames, 1), 57);
  assert.equal(autoRun.frames[57]?.[1], 90);
  assert.equal(firstPhase(autoRun.frames, -1), 68);
  assert.equal(autoRun.frames.length, 69);
  for (const frame of autoRun.frames) {
    assert.equal(frame.length, 5);
    assert.ok(frame.every((value) => Number.isInteger(value)));
    assert.ok(frame[4] === 0 || frame[4] === 1);
    assert.equal(frame[1] === -1, frame[0] === -1);
  }
  const last = autoRun.frames[autoRun.frames.length - 1];
  const previous = autoRun.frames[autoRun.frames.length - 2];
  assert.deepEqual(last?.slice(0, 2), [-1, -1]);
  assert.deepEqual(last?.slice(2), previous?.slice(2));
});

test('tapped typed narration reaches hold outro and hidden at the contracted ticks', () => {
  assert.deepEqual([tappedRun.hold, tappedRun.out, tappedRun.width, tappedRun.taps], [40, 10, 153, [7, 11, 25]]);
  assert.deepEqual(tappedRun.frames[0], [0, 100, 0, 10, 0]);
  assert.equal(firstPhase(tappedRun.frames, 2), 8);
  assert.equal(firstPhase(tappedRun.frames, 1), 49);
  assert.equal(firstPhase(tappedRun.frames, -1), 60);
  assert.equal(tappedRun.frames.length, 61);
  const last = tappedRun.frames[tappedRun.frames.length - 1];
  const previous = tappedRun.frames[tappedRun.frames.length - 2];
  assert.deepEqual(last?.slice(0, 2), [-1, -1]);
  assert.deepEqual(last?.slice(2), previous?.slice(2));
});

test('simulateTypingRun rejects bad input', () => {
  const badRuns = [
    [() => simulateTypingRun(0, 10, 153, []), /hold/],
    [() => simulateTypingRun(40.5, 10, 153, []), /hold/],
    [() => simulateTypingRun(40, 0, 153, []), /out/],
    [() => simulateTypingRun(40, 10, 0, []), /width/],
    [() => simulateTypingRun(40, 10, 153.5, []), /width/],
    [() => simulateTypingRun(40, 10, 153, [0]), /taps/],
    [() => simulateTypingRun(40, 10, 153, [3, 3]), /taps/],
    [() => simulateTypingRun(40, 10, 153, [7, 3]), /taps/],
    // @ts-ignore bad runtime input is the point of this case
    [() => simulateTypingRun(40, 10, 153, null), /taps/],
  ];
  for (const [run, pattern] of badRuns) assert.throws(run, pattern);
});
