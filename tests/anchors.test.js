import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAnchor } from '../src/render/anchors.js';

test('center anchor subtracts half extents', () => {
  assert.deepEqual(applyAnchor(120, 255, 59, 69, 0x12), [120 - 29, 255 - 34]);
});

test('bottom-center anchor subtracts full height', () => {
  assert.deepEqual(applyAnchor(69, 84, 22, 14, 0x14), [69 - 11, 84 - 14]);
});

test('top-left anchor keeps the position', () => {
  assert.deepEqual(applyAnchor(10, 20, 30, 40, 9), [10, 20]);
});

test('right anchor subtracts full width', () => {
  assert.deepEqual(applyAnchor(100, 50, 30, 40, 0x20), [70, 50]);
});

test('invalid dimensions fail explicitly', () => {
  assert.throws(() => applyAnchor(0, 0, -1, 4, 9), RangeError);
  assert.throws(() => applyAnchor(0.5, 0, 4, 4, 9), TypeError);
});
