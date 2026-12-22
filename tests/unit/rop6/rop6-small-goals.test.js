import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRop6SmallGoals } from '../../../src/packs/rop6/ui/small-goals.js';

/**
 * @param {number} idx goal index
 * @param {number} width measured text width in px
 * @param {boolean} complete true for a completed goal
 * @returns {{idx: number, text: string, width: number, complete: boolean}}
 */
function goal(idx, width, complete) {
  return { idx, text: `goal ${idx}`, width, complete };
}

/**
 * @param {number} idx goal index
 * @param {number} measuredWidth measured text width in px
 * @param {boolean} complete true for a completed goal
 * @param {number} left background left edge in px
 * @param {number} top background top edge in px
 * @param {number} alpha opacity percent
 * @param {number} [strike=0] strike width in px
 * @returns {object} full flat row with every renderer field
 */
function expectedRow(idx, measuredWidth, complete, left, top, alpha, strike = 0) {
  return {
    idx,
    text: `goal ${idx}`,
    complete,
    left,
    top,
    width: measuredWidth + 55,
    alpha,
    strike,
  };
}

/**
 * @param {ReturnType<typeof createRop6SmallGoals>} manager banner model
 * @param {number} lastFrame last zero-based frame to tick
 * @param {Map<number, Array<object>>} [plan] goals queued before a frame tick
 * @returns {Array<Array<object>>} rows returned on each frame
 */
function runFrames(manager, lastFrame, plan = new Map()) {
  const frames = [];
  for (let frame = 0; frame <= lastFrame; frame += 1) {
    for (const item of plan.get(frame) ?? []) manager.enqueue(item);
    frames.push(manager.tick());
  }
  return frames;
}

/**
 * @param {Array<{idx: number}>} rows rows from one frame
 * @returns {Array<number>} goal indexes in row order
 */
function idxs(rows) {
  return rows.map((row) => row.idx);
}

test('rounded widths 367 and 355 slide in with the row stagger', () => {
  const manager = createRop6SmallGoals();
  manager.enqueue(goal(1, 312, false));
  manager.enqueue(goal(2, 300, false));
  const frames = runFrames(manager, 97);

  assert.deepEqual(frames[0], [
    expectedRow(1, 312, false, -367, 120, 0),
    expectedRow(2, 300, false, -355, 154, 0),
  ]);
  assert.equal(frames[1][0].left, -331);
  assert.equal(frames[1][0].alpha, 10);
  assert.equal(frames[1][1].left, -355);
  assert.equal(frames[1][1].alpha, 0);
  assert.equal(frames[2][1].left, -355);
  assert.equal(frames[2][1].alpha, 0);
  assert.equal(frames[3][1].left, -320);
  assert.equal(frames[3][1].alpha, 10);
  assert.equal(frames[10][0].left, -7);
  assert.equal(frames[10][0].alpha, 100);
  assert.equal(frames[10][1].left, -75);
  assert.equal(frames[10][1].alpha, 80);
  assert.equal(frames[11][0].left, 0);
  assert.equal(frames[11][1].left, -40);
  assert.equal(frames[12][1].left, -5);
  assert.equal(frames[12][1].alpha, 100);
  assert.equal(frames[13][1].left, 0);
  assert.equal(frames[86][0].alpha, 100);
  assert.equal(frames[87][0].alpha, 90);
  assert.equal(frames[96].length, 2);
  assert.equal(frames[96][0].alpha, 0);
  assert.deepEqual(frames[97], []);
});

test('single complete goal draws strike then fades out', () => {
  const manager = createRop6SmallGoals();
  manager.enqueue(goal(3, 300, true));
  const frames = runFrames(manager, 75);

  assert.equal(frames[0][0].width, 355);
  assert.equal(frames[23][0].strike, 0);
  assert.equal(frames[24][0].strike, 15);
  assert.equal(frames[25][0].strike, 30);
  assert.equal(frames[32][0].strike, 135);
  assert.equal(frames[33][0].strike, 306);
  assert.equal(frames[64][0].alpha, 100);
  assert.equal(frames[65][0].alpha, 90);
  assert.equal(frames[74][0].strike, 306);
  assert.equal(frames[74][0].alpha, 0);
  assert.deepEqual(frames[75], []);
  assert.deepEqual(manager.tick(), []);
});

test('mixed pair transitions at frame 77 and ends at frame 173', () => {
  const manager = createRop6SmallGoals();
  const plan = new Map([
    [0, [goal(1, 312, false), goal(2, 300, true), goal(3, 300, false)]],
  ]);
  const frames = runFrames(manager, 173, plan);

  assert.deepEqual(idxs(frames[0]), [1, 2]);
  assert.equal(frames[25][1].strike, 0);
  assert.equal(frames[26][1].strike, 15);
  assert.equal(frames[34][1].strike, 135);
  assert.equal(frames[35][1].strike, 306);
  assert.equal(frames[35][0].strike, 0);
  assert.equal(frames[66][0].alpha, 100);
  assert.equal(frames[66][1].alpha, 100);
  assert.equal(frames[67][0].alpha, 90);
  assert.equal(frames[76][0].alpha, 0);
  assert.deepEqual(idxs(frames[76]), [1, 2]);
  assert.deepEqual(frames[77], [
    expectedRow(3, 300, false, -355, 120, 0),
  ]);
  assert.deepEqual(frames[78], frames[77]);
  assert.equal(frames[79][0].left, -320);
  assert.equal(frames[79][0].alpha, 10);
  assert.deepEqual(idxs(frames[172]), [3]);
  assert.deepEqual(frames[173], []);
});

test('late enqueues at frames 36 and 54 end at frame 153', () => {
  const manager = createRop6SmallGoals();
  const plan = new Map([
    [0, [goal(10, 300, true)]],
    [36, [goal(11, 312, false)]],
    [54, [goal(12, 300, true)]],
  ]);
  const frames = runFrames(manager, 153, plan);

  assert.deepEqual(idxs(frames[0]), [10]);
  assert.deepEqual(idxs(frames[35]), [10]);
  assert.deepEqual(idxs(frames[36]), [10]);
  assert.deepEqual(idxs(frames[54]), [10]);
  assert.equal(frames[33][0].strike, 306);
  assert.equal(frames[64][0].alpha, 100);
  assert.deepEqual(idxs(frames[74]), [10]);
  assert.equal(frames[74][0].alpha, 0);
  assert.deepEqual(frames[75], [
    expectedRow(11, 312, false, -367, 120, 0),
    expectedRow(12, 300, true, -355, 154, 0),
  ]);
  assert.deepEqual(frames[76], frames[75]);
  assert.equal(frames[77][0].left, -331);
  assert.equal(frames[77][0].alpha, 10);
  assert.equal(frames[77][1].left, -355);
  assert.equal(frames[77][1].alpha, 0);
  assert.deepEqual(idxs(frames[152]), [11, 12]);
  assert.equal(frames[152][0].alpha, 0);
  assert.deepEqual(frames[153], []);
});

test('clear resets the active batch and the pending queue', () => {
  const manager = createRop6SmallGoals();
  assert.deepEqual(manager.tick(), []);

  manager.enqueue(goal(1, 300, true));
  manager.enqueue(goal(2, 312, false));
  manager.enqueue(goal(3, 300, false));
  assert.deepEqual(idxs(manager.tick()), [1, 2]);
  assert.deepEqual(idxs(manager.tick()), [1, 2]);

  manager.clear();
  assert.deepEqual(manager.tick(), []);

  manager.enqueue(goal(9, 312, false));
  assert.deepEqual(manager.tick(), [
    expectedRow(9, 312, false, -367, 120, 0),
  ]);

  manager.clear();
  manager.enqueue(goal(10, 300, true));
  manager.clear();
  assert.deepEqual(manager.tick(), []);
});

test('duplicate goals queue independently in FIFO order', () => {
  const manager = createRop6SmallGoals();
  const plan = new Map([
    [0, [goal(7, 300, false), goal(7, 300, false)]],
    [1, [goal(7, 300, false)]],
  ]);
  const frames = runFrames(manager, 193, plan);

  assert.deepEqual(idxs(frames[0]), [7, 7]);
  assert.deepEqual(frames[0].map((row) => row.top), [120, 154]);
  assert.deepEqual(frames[0].map((row) => row.left), [-355, -355]);
  assert.deepEqual(idxs(frames[1]), [7, 7]);
  assert.deepEqual(idxs(frames[96]), [7, 7]);
  assert.deepEqual(frames[97], [
    expectedRow(7, 300, false, -355, 120, 0),
  ]);
  assert.deepEqual(frames[98], frames[97]);
  assert.equal(frames[99][0].left, -320);
  assert.equal(frames[99][0].alpha, 10);
  assert.deepEqual(idxs(frames[192]), [7]);
  assert.deepEqual(frames[193], []);
});

test('invalid enqueues are refused and valid input is copied', () => {
  const manager = createRop6SmallGoals();
  const invalid = [
    null,
    undefined,
    [],
    { idx: 1.5, text: 'goal 1', width: 300, complete: false },
    { idx: 1, width: 300, complete: false },
    { idx: 1, text: 'goal 1', width: 300.5, complete: false },
    { idx: 1, text: 'goal 1', width: -1, complete: false },
    { idx: 1, text: 'goal 1', width: 300, complete: 1 },
    { idx: 1, text: 'goal 1', width: 300, complete: 'yes' },
  ];
  for (const item of invalid) assert.equal(manager.enqueue(item), false);
  assert.deepEqual(manager.tick(), []);

  const input = goal(4, 300, false);
  assert.equal(manager.enqueue(input), true);
  input.width = 999;
  input.text = 'changed';
  input.complete = true;
  const first = manager.tick();
  assert.deepEqual(first, [expectedRow(4, 300, false, -355, 120, 0)]);
  first[0].left = 999;
  assert.equal(manager.tick()[0].left, -320);
});

test('omitted complete flag queues a normal goal', () => {
  const manager = createRop6SmallGoals();
  assert.equal(manager.enqueue({ idx: 5, text: 'goal 5', width: 312 }), true);
  assert.deepEqual(manager.tick(), [
    expectedRow(5, 312, false, -367, 120, 0),
  ]);
});
