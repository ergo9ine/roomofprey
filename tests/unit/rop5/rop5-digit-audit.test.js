/**
 * `compareDigitBlits` / `compareDigitFrames`
 * (`tools/diff-harness/rop5_digit_audit.mjs`): strictly ordered actual
 * digit blits for the `(setNo, baseImg)` number strips named by summary
 * `number` ops, checked on setNo/imgNo, dest x/y/w/h, and the full
 * srcRect. Synthetic ops only; no trace assets.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compareDigitBlits,
  compareDigitFrames,
} from '../../../tools/diff-harness/rop5_digit_audit.mjs';

const SET_NO = 32;
const BASE_IMG = 1;
const CELL_W = 12;
const CELL_H = 16;
const ORIGIN_Y = 50;

/**
 * Summary `number` op (`rop5-draw-trace-v1`) naming one digit strip.
 * @param {number} value
 * @param {number} digits
 * @param {number} [setNo]
 * @param {number} [baseImg]
 * @returns {Record<string, any>}
 */
function numberOp(value, digits, setNo = SET_NO, baseImg = BASE_IMG) {
  return {
    kind: 'number', formId: 1, setNo, baseImg, value, digits,
    align: 0, leadingZero: false,
    box: [100, ORIGIN_Y, digits * CELL_W, CELL_H],
    clip: [0, 0, 960, 640],
  };
}

/**
 * One actual digit blit drawn from the `(setNo, baseImg)` strip sheet:
 * every digit reuses `imgNo === baseImg` and picks its cell via srcRect.
 * @param {number} digit strip cell index
 * @param {number} x dest x
 * @param {number} [setNo]
 * @param {number} [baseImg]
 * @returns {Record<string, any>}
 */
function digitOp(digit, x, setNo = SET_NO, baseImg = BASE_IMG) {
  return {
    kind: 'image', formId: 1, setNo, imgNo: baseImg,
    x, y: ORIGIN_Y, w: CELL_W, h: CELL_H,
    dest: [x, ORIGIN_Y, CELL_W, CELL_H],
    srcRect: [digit * CELL_W, 0, CELL_W, CELL_H],
    alpha: 255, blend: 'source-over', flip: false,
    clip: [0, 0, 960, 640],
  };
}

/** @param {any[]} ops @returns {any[]} */
function cloneOps(ops) {
  return JSON.parse(JSON.stringify(ops));
}

/** @returns {any[]} summary ops for the value-42 strip at (32, 1) */
function summaryFixture() {
  return [numberOp(42, 2)];
}

/** @returns {any[]} native digit blits for value 42: '4' then '2' */
function digitFixture() {
  return [digitOp(4, 100), digitOp(2, 112)];
}

/** @returns {Record<string, any>} a non-numeric frame op */
function rectOp() {
  return { kind: 'rect', formId: 1, box: [0, 0, 10, 10], color: [0, 0, 0, 255] };
}

/**
 * @param {number} tick
 * @param {any[]} ops
 * @returns {{ tick: number, ops: any[] }}
 */
function frame(tick, ops) {
  return { tick, ops };
}

/**
 * Three matching frames: numeric (value 42), non-numeric, numeric (7).
 * @returns {{ summaryFrames: any[], nativeFrames: any[], webFrames: any[] }}
 */
function framesFixture() {
  const summaryFrames = [
    frame(10, summaryFixture()),
    frame(11, [rectOp()]),
    frame(12, [numberOp(7, 1, 507, 13)]),
  ];
  const nativeFrames = [
    frame(10, digitFixture()),
    frame(11, [rectOp()]),
    frame(12, [digitOp(7, 200, 507, 13)]),
  ];
  return { summaryFrames, nativeFrames, webFrames: cloneOps(nativeFrames) };
}

test('exact digit blits: counts match and no differences', () => {
  const result = compareDigitBlits(summaryFixture(), digitFixture(), cloneOps(digitFixture()));
  assert.equal(result.expected, 2);
  assert.equal(result.actual, 2);
  assert.deepEqual(result.differences, []);
});

test('unrelated images are ignored on both sides (no false positives)', () => {
  const native = [
    digitOp(1, 300, 999, 3),
    digitOp(4, 100),
    { kind: 'rect', formId: 1, box: [0, 0, 10, 10], color: [0, 0, 0, 255] },
    { ...digitOp(0, 320), imgNo: BASE_IMG + 25 },
    { ...digitOp(1, 380), imgNo: BASE_IMG + 1 },
    { ...digitOp(9, 400), imgNo: BASE_IMG + 10 },
    digitOp(2, 112),
  ];
  const web = [
    { ...digitOp(9, 460), imgNo: BASE_IMG + 10 },
    digitOp(4, 100),
    digitOp(2, 340, 82, 5),
    { ...digitOp(1, 440), imgNo: BASE_IMG + 1 },
    digitOp(2, 112),
    { ...digitOp(0, 360), imgNo: BASE_IMG + 30 },
  ];
  const result = compareDigitBlits(summaryFixture(), native, web);
  assert.equal(result.expected, 2);
  assert.equal(result.actual, 2);
  assert.deepEqual(result.differences, []);
});

test('fields outside the checked set do not count as drift', () => {
  const web = cloneOps(digitFixture());
  web[1].alpha = 128;
  web[1].flip = true;
  web[1].formId = 99;
  web[1].clip = [0, 0, 1, 1];
  const result = compareDigitBlits(summaryFixture(), digitFixture(), web);
  assert.equal(result.expected, 2);
  assert.equal(result.actual, 2);
  assert.deepEqual(result.differences, []);
});

test('strict order: swapped digit blits are a difference', () => {
  const web = cloneOps(digitFixture()).reverse();
  const result = compareDigitBlits(summaryFixture(), digitFixture(), web);
  assert.equal(result.expected, 2);
  assert.equal(result.actual, 2);
  assert.ok(result.differences.length >= 1, 'swapped digits must be reported');
});

test('missing glyph: short web blits report the absent digit', () => {
  const short = compareDigitBlits(summaryFixture(), digitFixture(), [digitOp(4, 100)]);
  assert.equal(short.expected, 2);
  assert.equal(short.actual, 1);
  assert.ok(short.differences.length >= 1);

  const empty = compareDigitBlits(summaryFixture(), digitFixture(), []);
  assert.equal(empty.expected, 2);
  assert.equal(empty.actual, 0);
  assert.ok(empty.differences.length >= 1);
});

test('extra glyph: surplus web blit is reported', () => {
  const web = [...digitFixture(), digitOp(7, 124)];
  const result = compareDigitBlits(summaryFixture(), digitFixture(), web);
  assert.equal(result.expected, 2);
  assert.equal(result.actual, 3);
  assert.ok(result.differences.length >= 1);
});

test('source drift: wrong srcRect cell/rect despite matching summary number', () => {
  // The summary `number` op (value 42) is identical for every case, so a
  // high-level number comparison passes; only the actual blit srcRect moves.
  const cases = [
    ['sx picks the wrong digit cell', [36, 0, CELL_W, CELL_H]],
    ['sy shifted', [24, 2, CELL_W, CELL_H]],
    ['sw narrowed', [24, 0, CELL_W - 2, CELL_H]],
    ['sh shrunk', [24, 0, CELL_W, CELL_H - 2]],
  ];
  for (const [label, srcRect] of cases) {
    const web = cloneOps(digitFixture());
    web[1].srcRect = srcRect;
    const result = compareDigitBlits(summaryFixture(), digitFixture(), web);
    assert.equal(result.expected, 2, label);
    assert.equal(result.actual, 2, label);
    assert.ok(result.differences.length >= 1, label);
  }
});

test('destination drift: any of dest x/y/w/h moving is reported', () => {
  const destIndex = { x: 0, y: 1, w: 2, h: 3 };
  for (const field of ['x', 'y', 'w', 'h']) {
    const web = cloneOps(digitFixture());
    web[1][field] += field === 'x' ? 1 : 2;
    web[1].dest[destIndex[field]] = web[1][field];
    const result = compareDigitBlits(summaryFixture(), digitFixture(), web);
    assert.equal(result.expected, 2, field);
    assert.equal(result.actual, 2, field);
    assert.ok(result.differences.length >= 1, field);
  }
});

test('identity drift: wrong setNo/imgNo on a web blit is reported', () => {
  const wrongSet = cloneOps(digitFixture());
  wrongSet[1].setNo = 999;
  assert.ok(compareDigitBlits(summaryFixture(), digitFixture(), wrongSet).differences.length >= 1);

  const wrongImg = cloneOps(digitFixture());
  wrongImg[1].imgNo = BASE_IMG + 9;
  assert.ok(compareDigitBlits(summaryFixture(), digitFixture(), wrongImg).differences.length >= 1);
});

test('all summary strips are compared; strips absent from summary are ignored', () => {
  const summary = [numberOp(42, 2), numberOp(7, 1, 507, 13)];
  const native = [...digitFixture(), digitOp(7, 200, 507, 13)];
  const web = [...cloneOps(native), digitOp(9, 300, 18, 15)];
  const result = compareDigitBlits(summary, native, web);
  assert.equal(result.expected, 3);
  assert.equal(result.actual, 3);
  assert.deepEqual(result.differences, []);
});

test('duplicate summary number ops for one strip do not double-count', () => {
  const summary = [numberOp(42, 2), numberOp(19, 2)];
  const native = [...digitFixture(), digitOp(1, 200), digitOp(9, 212)];
  const result = compareDigitBlits(summary, native, cloneOps(native));
  assert.equal(result.expected, 4);
  assert.equal(result.actual, 4);
  assert.deepEqual(result.differences, []);
});

test('throws when summary ops define no number strip', () => {
  assert.throws(() => compareDigitBlits([], digitFixture(), digitFixture()), Error);
  assert.throws(() => compareDigitBlits([digitOp(4, 100)], digitFixture(), digitFixture()), Error);
  assert.throws(
    () => compareDigitBlits([{ kind: 'number', setNo: SET_NO }], digitFixture(), digitFixture()),
    Error,
  );
});

test('throws when native ops cover no summary strip', () => {
  assert.throws(() => compareDigitBlits(summaryFixture(), [], digitFixture()), Error);
  assert.throws(
    () => compareDigitBlits(summaryFixture(), [digitOp(1, 300, 999, 3)], digitFixture()),
    Error,
  );
  // Same set but only the adjacent imgNo (BASE_IMG + 1): no strip blit.
  assert.throws(
    () => compareDigitBlits(summaryFixture(), [{ ...digitOp(1, 100), imgNo: BASE_IMG + 1 }], digitFixture()),
    Error,
  );
});

test('throws on unexpanded native number ops', () => {
  const native = [...digitFixture(), numberOp(42, 2)];
  assert.throws(() => compareDigitBlits(summaryFixture(), native, digitFixture()), Error);
});

test('throws on invalid input', () => {
  assert.throws(() => compareDigitBlits(null, digitFixture(), digitFixture()), Error);
  assert.throws(() => compareDigitBlits(summaryFixture(), undefined, digitFixture()), Error);
  assert.throws(() => compareDigitBlits(summaryFixture(), digitFixture(), 'ops'), Error);
  assert.throws(() => compareDigitBlits({}, digitFixture(), digitFixture()), Error);
});

test('compareDigitFrames aggregates totals and skips the non-numeric frame', () => {
  const { summaryFrames, nativeFrames, webFrames } = framesFixture();
  const result = compareDigitFrames(summaryFrames, nativeFrames, webFrames);
  assert.equal(result.frames, 2);
  assert.equal(result.expected, 3);
  assert.equal(result.actual, 3);
  assert.deepEqual(result.differences, []);
});

test('compareDigitFrames flags later-frame drift at its exact frame and tick', () => {
  const { summaryFrames, nativeFrames, webFrames } = framesFixture();
  webFrames[2].ops[0].srcRect = [8 * CELL_W, 0, CELL_W, CELL_H];
  const result = compareDigitFrames(summaryFrames, nativeFrames, webFrames);
  assert.equal(result.frames, 2);
  assert.equal(result.expected, 3);
  assert.equal(result.actual, 3);
  assert.ok(result.differences.length >= 1);
  assert.ok(result.differences.every((d) => d.frame === 2 && d.tick === 12));
});

test('compareDigitFrames throws on length or tick mismatch', () => {
  const { summaryFrames, nativeFrames, webFrames } = framesFixture();
  assert.throws(() => compareDigitFrames(summaryFrames, nativeFrames.slice(0, 2), webFrames), Error);
  assert.throws(() => compareDigitFrames(summaryFrames.slice(0, 2), nativeFrames, webFrames), Error);
  const wrongTick = cloneOps(webFrames);
  wrongTick[2].tick = 13;
  assert.throws(() => compareDigitFrames(summaryFrames, nativeFrames, wrongTick), Error);
  assert.throws(() => compareDigitFrames(null, nativeFrames, webFrames), Error);
});

test('compareDigitFrames throws with no numeric frames or unexpanded native numbers', () => {
  const { summaryFrames, nativeFrames, webFrames } = framesFixture();
  const noNumeric = cloneOps(summaryFrames);
  noNumeric[0].ops = [rectOp()];
  noNumeric[2].ops = [rectOp()];
  assert.throws(() => compareDigitFrames(noNumeric, nativeFrames, webFrames), Error);
  assert.throws(() => compareDigitFrames([], [], []), Error);
  const unexpanded = cloneOps(nativeFrames);
  unexpanded[2].ops = [...unexpanded[2].ops, numberOp(7, 1, 507, 13)];
  assert.throws(() => compareDigitFrames(summaryFrames, unexpanded, webFrames), Error);
});
