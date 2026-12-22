import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildScratchReview } from '../../../tools/diff-harness/rop6_scratch_review.mjs';

// Both native variants share NATIVE_DIGEST in the pack6_scratch_review.py scratch.json report.
// Regenerate that report with python3 tools/diff-harness/pack6_scratch_review.py --out-dir <new-or-empty-dir>.
const NATIVE_DIGEST = 'd0b2b82872be59081e5450f0b3ff0f4ebd897f89f55ae24b771210ac247b4779';
const EMPTY_TILE_SHA256 = createHash('sha256').update(new Uint8Array(100 * 300)).digest('hex');
const review = buildScratchReview();

test('buildScratchReview pins the web scratch result', () => {
  assert.deepEqual(review.origin, [362, 235]);
  assert.deepEqual(review.tiles, [[0, 0, 100, 300], [448, 0, 100, 300]]);
  assert.equal(review.isolated.length, 36);
  assert.equal(review.continuous.length, 178);
  const first = review.isolated[0];
  assert.deepEqual(first?.path, [84, 293, 76, 192]);
  assert.equal(first?.dabs, 6);
  assert.deepEqual(first?.hashes, [
    '5c63980ced8e2b62f07eb7e90ec720a4204aef6df9133ddc593aefe0ed8e2cc7', EMPTY_TILE_SHA256,
  ]);
  assert.equal(review.isolated.reduce((total, entry) => total + entry.dabs, 0), 333);
  assert.equal(review.continuous.reduce((total, entry) => total + entry.dabs, 0), 534);
  for (const entry of [...review.isolated, ...review.continuous]) {
    assert.equal(entry.hashes.length, 2);
    for (const hash of entry.hashes) assert.match(hash, /^[0-9a-f]{64}$/);
  }
  assert.deepEqual([review.continuous[0]?.stroke, review.continuous[0]?.move], [1, 1]);
  for (let index = 1; index < review.continuous.length; index += 1) {
    const previous = review.continuous[index - 1];
    const entry = review.continuous[index];
    if (previous?.move === 12) {
      assert.deepEqual([entry?.stroke, entry?.move], [previous.stroke + 1, 1]);
    } else {
      assert.deepEqual([entry?.stroke, entry?.move], [previous.stroke, previous.move + 1]);
      assert.deepEqual(entry?.from, previous.to);
    }
    assert.equal(entry?.complete, index === review.continuous.length - 1);
  }
  const last = review.continuous[review.continuous.length - 1];
  assert.deepEqual([last?.stroke, last?.move, last?.complete], [15, 10, true]);
  assert.equal(review.continuous.filter((entry) => entry.complete).length, 1);
  const hasher = createHash('sha256');
  for (const entry of [...review.isolated, ...review.continuous]) {
    for (const hash of entry.hashes) hasher.update(hash, 'ascii');
  }
  assert.equal(hasher.digest('hex'), NATIVE_DIGEST);
});
