import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSprites, resolveFrame, directionParts, safeDirectionParts } from '../src/resources/sprites.js';

const entry = {
  name: 's/TEST',
  status: 'parsed-exact-eof',
  parsed: {
    variant: 'plain',
    sequenceCount: 2,
    sequences: [
      {
        index: 0, offset: 0, frameCount: 2,
        frames: [
          { index: 0, directions: [{ offset: 0, parts: [{ image: 1, x: -80, y: -110 }] }, { offset: 1, parts: [] }, { offset: 2, parts: [] }, { offset: 3, parts: [] }] },
          { index: 1, directions: [{ offset: 4, parts: [] }, { offset: 5, parts: [] }, { offset: 6, parts: [] }, { offset: 7, parts: [] }] },
        ],
      },
      { index: 1, offset: 8, frameCount: 0, frames: [] },
    ],
  },
};

test('sprite audit entries load and validate format', () => {
  const byName = loadSprites({ format: 'roomofprey-sprite-audit-v2', sprites: [entry] });
  assert.equal(byName.get('s/TEST').parsed.sequenceCount, 2);
  assert.throws(() => loadSprites({ format: 'v1', sprites: [] }), /format/);
  assert.throws(() => loadSprites({
    format: 'roomofprey-sprite-audit-v2',
    sprites: [{ ...entry, status: 'needs-further-analysis', parsed: null }],
  }), /exact parse/);
});

test('negative and out-of-range frames reset to zero', () => {
  assert.equal(resolveFrame(entry, 0, 1), 1);
  assert.equal(resolveFrame(entry, 0, 41), 0);
  assert.equal(resolveFrame(entry, 0, -1), 0);
  assert.equal(resolveFrame(entry, 1, 7), 0);
  assert.throws(() => resolveFrame(entry, 5, 0), RangeError);
});

test('directions are 1-based with exact part offsets', () => {
  assert.deepEqual(directionParts(entry, 0, 0, 1), [{ image: 1, x: -80, y: -110 }]);
  assert.throws(() => directionParts(entry, 0, 0, 0), RangeError);
  assert.throws(() => directionParts(entry, 0, 0, 5), RangeError);
});

test('empty sequences return null through the safe selector', () => {
  const empty = {
    name: 'os/EMPTY',
    status: 'parsed-exact-eof',
    parsed: { variant: 'collision', sequenceCount: 1, sequences: [{ index: 0, offset: 0, frameCount: 0, frames: [] }] },
  };
  assert.equal(safeDirectionParts(empty, 0, 0, 1), null);
  assert.equal(safeDirectionParts(empty, 9, 0, 1), null);
  assert.deepEqual(safeDirectionParts(entry, 0, 0, 1), [{ image: 1, x: -80, y: -110 }]);
});
