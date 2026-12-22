import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROP6_TUTORIAL_RELEASE_AGE, rop6TutorialFrame } from '../../../src/packs/rop6/core/tutorial-clock.js';

const SUPPORTED_IDS = [15, 16, 22, 23, 45];

function frame(done, data, cut, tagData, tagCut) {
  return { done, data, cut, tagData, tagCut };
}

test('tutorial clock covers intro hold and tag loop boundaries without release', () => {
  for (const id of SUPPORTED_IDS) {
    assert.deepEqual(rop6TutorialFrame(id, 0), frame(false, 0, 0, -1, -1));
    assert.deepEqual(rop6TutorialFrame(id, 8), frame(false, 0, 8, -1, -1));
    assert.deepEqual(rop6TutorialFrame(id, 9), frame(false, 1, 0, -1, -1));
    assert.deepEqual(rop6TutorialFrame(id, 27), frame(false, 1, 0, -1, -1));
    assert.deepEqual(rop6TutorialFrame(id, 28), frame(false, 1, 0, 1, 0));
  }
  assert.deepEqual(rop6TutorialFrame(23, 29), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(23, 48), frame(false, 1, 0, 0, 19));
  assert.deepEqual(rop6TutorialFrame(23, 49), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(23, 100), frame(false, 1, 0, 0, 11));
});

test('tutorial clock ignores an early release through the hold loop', () => {
  assert.deepEqual(rop6TutorialFrame(15, 4, 4), frame(false, 0, 4, -1, -1));
  assert.deepEqual(rop6TutorialFrame(15, 28, 4), frame(false, 1, 0, 1, 0));
  assert.deepEqual(rop6TutorialFrame(15, 29, 4), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(15, 30, 4), frame(false, 1, 0, 0, 1));
  assert.deepEqual(rop6TutorialFrame(15, 79, 4), frame(false, 1, 0, 0, 10));
});

test('tutorial clock ignores age 28 and accepts age 29', () => {
  assert.equal(ROP6_TUTORIAL_RELEASE_AGE, 29);
  assert.deepEqual(rop6TutorialFrame(15, 28, 28), frame(false, 1, 0, 1, 0));
  assert.deepEqual(rop6TutorialFrame(15, 28, 29), frame(false, 1, 0, 1, 0));
  assert.deepEqual(rop6TutorialFrame(15, 29, 28), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(15, 29, 29), frame(false, 2, 0, 2, 1));
  assert.deepEqual(rop6TutorialFrame(15, 32, 29), frame(false, 2, 3, -1, -1));
  assert.deepEqual(rop6TutorialFrame(15, 33, 29), frame(true, -1, -1, -1, -1));
});

test('tutorial clock exits at the tap released at age 48', () => {
  assert.deepEqual(rop6TutorialFrame(23, 47, 48), frame(false, 1, 0, 0, 18));
  assert.deepEqual(rop6TutorialFrame(23, 48, 48), frame(false, 2, 0, 2, 1));
  assert.deepEqual(rop6TutorialFrame(23, 49, 48), frame(false, 2, 1, 2, 2));
  assert.deepEqual(rop6TutorialFrame(23, 50, 48), frame(false, 2, 2, -1, -1));
  assert.deepEqual(rop6TutorialFrame(23, 51, 48), frame(false, 2, 3, -1, -1));
  assert.deepEqual(rop6TutorialFrame(23, 52, 48), frame(true, -1, -1, -1, -1));
});

test('tutorial clock keeps looping before a late release and exits id 45 over nine ticks', () => {
  assert.deepEqual(rop6TutorialFrame(45, 48, 54), frame(false, 1, 0, 0, 19));
  assert.deepEqual(rop6TutorialFrame(45, 49, 54), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(45, 53, 54), frame(false, 1, 0, 0, 4));
  assert.deepEqual(rop6TutorialFrame(45, 54, 54), frame(false, 2, 0, 2, 1));
  assert.deepEqual(rop6TutorialFrame(45, 55, 54), frame(false, 2, 1, 2, 2));
  assert.deepEqual(rop6TutorialFrame(45, 56, 54), frame(false, 2, 2, -1, -1));
  assert.deepEqual(rop6TutorialFrame(45, 62, 54), frame(false, 2, 8, -1, -1));
  assert.deepEqual(rop6TutorialFrame(45, 63, 54), frame(true, -1, -1, -1, -1));
});

test('tutorial clock exit durations cover every supported id', () => {
  const durations = [[15, 4], [16, 4], [22, 4], [23, 4], [45, 9]];
  for (const [id, duration] of durations) {
    assert.deepEqual(rop6TutorialFrame(id, 28, 29), frame(false, 1, 0, 1, 0));
    assert.deepEqual(rop6TutorialFrame(id, 29, 29), frame(false, 2, 0, 2, 1));
    assert.deepEqual(rop6TutorialFrame(id, 28 + duration, 29), frame(false, 2, duration - 1, -1, -1));
    assert.deepEqual(rop6TutorialFrame(id, 29 + duration, 29), frame(true, -1, -1, -1, -1));
  }
});

test('tutorial clock covers cash help row 38 intro tag and nine tick exit', () => {
  assert.deepEqual(rop6TutorialFrame(38, 0), frame(false, 0, 0, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 8), frame(false, 0, 8, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 9), frame(false, 1, 0, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 27), frame(false, 1, 0, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 28), frame(false, 1, 0, 1, 0));
  assert.deepEqual(rop6TutorialFrame(38, 29), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(38, 79), frame(false, 1, 0, 0, 10));
  assert.deepEqual(rop6TutorialFrame(38, 28, 8), frame(false, 1, 0, 1, 0));
  assert.deepEqual(rop6TutorialFrame(38, 29, 8), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(38, 79, 8), frame(false, 1, 0, 0, 10));
  assert.deepEqual(rop6TutorialFrame(38, 29, 29), frame(false, 2, 0, 2, 1));
  assert.deepEqual(rop6TutorialFrame(38, 37, 29), frame(false, 2, 8, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 38, 29), frame(true, -1, -1, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 53, 54), frame(false, 1, 0, 0, 4));
  assert.deepEqual(rop6TutorialFrame(38, 54, 54), frame(false, 2, 0, 2, 1));
  assert.deepEqual(rop6TutorialFrame(38, 62, 54), frame(false, 2, 8, -1, -1));
  assert.deepEqual(rop6TutorialFrame(38, 63, 54), frame(true, -1, -1, -1, -1));
});

test('tutorial clock ignores a future release until its age', () => {
  assert.deepEqual(rop6TutorialFrame(16, 29, 100), frame(false, 1, 0, 0, 0));
  assert.deepEqual(rop6TutorialFrame(16, 99, 100), frame(false, 1, 0, 0, 10));
  assert.deepEqual(rop6TutorialFrame(16, 100, 100), frame(false, 2, 0, 2, 1));
});

test('tutorial clock rejects unsupported ids and invalid ages and releases', () => {
  for (const id of [14, 17, 44, 46, 0, -15, 15.5, Number.NaN, '15']) {
    assert.equal(rop6TutorialFrame(id, 0), null);
  }
  for (const age of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '8']) {
    assert.equal(rop6TutorialFrame(23, age), null);
  }
  for (const releasedAt of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '48']) {
    assert.equal(rop6TutorialFrame(23, 30, releasedAt), null);
  }
});

test('tutorial review payload pins the measured id 23 release at 48', async () => {
  const { buildTutorialReview, rop6TutorialReleasedAt } = await import('../../../tools/diff-harness/rop6_tutorial_review.mjs');
  assert.equal(typeof buildTutorialReview, 'function');
  const payload = await buildTutorialReview();
  assert.equal(payload.format, 'rop6-tutorial-traces-v1');
  assert.equal(payload.sites, 131);
  assert.equal(payload.runs.length, 35);
  for (const run of payload.runs) assert.equal(run.frames.length, 80);
  let paintCount = 0;
  for (const run of payload.runs) {
    assert.equal(run.paints.length, 80);
    for (let age = 0; age < 80; age += 1) {
      assert.equal(run.paints[age].length, run.frames[age].length);
      paintCount += run.paints[age].length;
    }
  }
  assert.equal(paintCount, 3270);
  assert.equal(rop6TutorialReleasedAt(79, 4), null);
  assert.equal(rop6TutorialReleasedAt(28, 28), null);
  assert.equal(rop6TutorialReleasedAt(28, 29), null);
  assert.equal(rop6TutorialReleasedAt(29, 29), 29);
  const run = payload.runs.find((candidate) => candidate.id === 23 && candidate.release === 48);
  assert.ok(run, 'id 23 release 48 run present');
  assert.equal(run.down, 45);
  assert.deepEqual(run.frames[28], [[503, 1, 0], [478, 1, 0]]);
  assert.deepEqual(run.frames[48], [[503, 2, 0], [478, 2, 1]]);
  assert.deepEqual(run.frames[52], []);
  assert.deepEqual(run.paints[0], [[-2, -2, 1284, 772, 26, 'source-over']]);
  assert.deepEqual(run.paints[48], [
    [-2, -2, 1284, 772, 204, 'source-over'],
    [1036, 0, 244, 47, 26, 'source-over'],
  ]);
  assert.deepEqual(run.paints[52], []);
  const run45 = payload.runs.find((candidate) => candidate.id === 45 && candidate.release === 63);
  assert.ok(run45, 'id 45 release 63 run present');
  assert.deepEqual(run45.paints[63], [
    [-2, -2, 1284, 772, 230, 'source-over'],
    [1036, 721, 244, 47, 26, 'source-over'],
  ]);
  assert.deepEqual(run45.paints[71], [[-2, -2, 1284, 772, 26, 'source-over']]);
  assert.deepEqual(run45.paints[72], []);
  const early = payload.runs.find((candidate) => candidate.id === 23 && candidate.release === 4);
  assert.ok(early, 'id 23 early release run present');
  assert.deepEqual(early.frames[29], [[503, 1, 0], [478, 0, 0]]);
  assert.deepEqual(early.frames[79], [[503, 1, 0], [478, 0, 10]]);
  assert.equal(early.paints[79].length, 2);
});

test('cash help review payload pins row 38 body cuts paints and fade timing', async () => {
  const { buildCashHelpReview } = await import('../../../tools/diff-harness/rop6_cashhelp_review.mjs');
  assert.equal(typeof buildCashHelpReview, 'function');
  const payload = await buildCashHelpReview();
  assert.equal(payload.format, 'rop6-cashhelp-traces-v1');
  assert.deepEqual(payload.row, { id: 38, formId: 36, switchId: 33, steps: [562, 3] });
  assert.equal(payload.runs.length, 3);
  let paintCount = 0;
  for (const run of payload.runs) {
    assert.equal(run.id, 38);
    assert.equal(run.frames.length, 80);
    assert.equal(run.paints.length, 80);
    for (let age = 0; age < 80; age += 1) {
      assert.equal(run.paints[age].length, run.frames[age].length);
      paintCount += run.paints[age].length;
    }
  }
  assert.equal(paintCount, 355);
  assert.deepEqual(payload.runs.map((run) => run.paints.flat().length), [132, 132, 91]);
  const open = payload.runs.find((candidate) => candidate.down === null && candidate.release === null);
  assert.ok(open, 'cash help open run present');
  assert.deepEqual(open.frames[0], [[562, 0, 0]]);
  assert.deepEqual(open.frames[9], [[562, 1, 0]]);
  assert.deepEqual(open.frames[28], [[562, 1, 0], [478, 1, 0]]);
  assert.deepEqual(open.frames[29], [[562, 1, 0], [478, 0, 0]]);
  assert.deepEqual(open.frames[79], [[562, 1, 0], [478, 0, 10]]);
  assert.deepEqual(open.paints[0], [[-2, -2, 1284, 772, 26, 'source-over']]);
  assert.deepEqual(open.paints[9], [[-2, -2, 1284, 772, 255, 'source-over']]);
  assert.deepEqual(open.paints[28], [
    [-2, -2, 1284, 772, 255, 'source-over'],
    [1036, 721, 244, 47, 26, 'source-over'],
  ]);
  assert.deepEqual(open.paints[29], [
    [-2, -2, 1284, 772, 255, 'source-over'],
    [1036, 721, 244, 47, 51, 'source-over'],
  ]);
  const early = payload.runs.find((candidate) => candidate.down === 5 && candidate.release === 8);
  assert.ok(early, 'cash help early release run present');
  assert.deepEqual(early.frames[28], [[562, 1, 0], [478, 1, 0]]);
  assert.deepEqual(early.frames[29], [[562, 1, 0], [478, 0, 0]]);
  assert.deepEqual(early.frames[37], [[562, 1, 0], [478, 0, 8]]);
  assert.deepEqual(early.frames[79], [[562, 1, 0], [478, 0, 10]]);
  assert.deepEqual(early.paints[29], [
    [-2, -2, 1284, 772, 255, 'source-over'],
    [1036, 721, 244, 47, 51, 'source-over'],
  ]);
  assert.equal(early.paints[37].length, 2);
  assert.equal(early.paints[79].length, 2);
  const late = payload.runs.find((candidate) => candidate.down === 51 && candidate.release === 54);
  assert.ok(late, 'cash help late release run present');
  assert.deepEqual(late.frames[53], [[562, 1, 0], [478, 0, 4]]);
  assert.deepEqual(late.frames[54], [[562, 2, 0], [478, 2, 1]]);
  assert.deepEqual(late.frames[62], [[562, 2, 8]]);
  assert.deepEqual(late.frames[63], []);
  assert.deepEqual(late.paints[54], [
    [-2, -2, 1284, 772, 230, 'source-over'],
    [1036, 721, 244, 47, 26, 'source-over'],
  ]);
  assert.deepEqual(late.paints[62], [[-2, -2, 1284, 772, 26, 'source-over']]);
  assert.deepEqual(late.paints[63], []);
  assert.deepEqual(await buildCashHelpReview(), payload);
});
