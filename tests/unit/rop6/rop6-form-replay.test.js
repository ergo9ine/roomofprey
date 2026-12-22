// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs, validateReplayOps } from '../../headless/rop6-form-replay.mjs';

/**
 * Build one genuine sprite operation with optional field overrides.
 * @param {Record<string, any>} [patch] fields to override
 * @returns {Record<string, any>} one valid operation
 */
function op(patch = {}) {
  return {
    kind: 'sprite',
    formId: 1,
    setNo: 2,
    imgNo: 3,
    srcRect: [0, 0, 4, 3],
    alpha: 255,
    blend: 'source-over',
    flip: false,
    clip: [0, 0, 1280, 768],
    px: -10,
    py: 20,
    pct: 100,
    root: [100, 100],
    tags: [],
    ...patch,
  };
}

/**
 * Build a 56 form table holding the given first form operations.
 * @param {any[]} ops operations for form 1
 * @returns {any[]} 56 form arrays
 */
function table(ops) {
  const forms = Array.from({ length: 56 }, () => []);
  forms[0] = ops;
  return forms;
}

test('genuine scale and rotation operations validate and record assets', () => {
  const forms = table([
    op({ tags: [['0x100', 150, 50], ['0x4000002', -30, 0]] }),
    op({ blend: 'lighter', alpha: 128, pct: 50, px: 1300, py: -5 }),
  ]);
  const checked = validateReplayOps(forms);
  assert.equal(checked.forms.length, 56);
  assert.deepEqual(checked.assets.get('2-3.rgba'), { w: 4, h: 3 });
});

test('malformed form tables are rejected', () => {
  assert.throws(() => validateReplayOps([]), /56 forms/);
  assert.throws(() => validateReplayOps(Array.from({ length: 56 }, () => null)), /bounded array/);
  assert.throws(() => validateReplayOps(table([null])), /must be an object/);
});

test('malformed tags are rejected', () => {
  const badTags = [
    [['0x200', 100, 100]],
    [['0x100', 0, 100]],
    [['0x100', -100, 100]],
    [['0x4000002', 45, 1]],
    [['0x100', 100]],
    Array.from({ length: 33 }, () => ['0x100', 100, 100]),
  ];
  for (const tags of badTags) {
    assert.throws(() => validateReplayOps(table([op({ tags })])), /tag|scale|rotation/);
  }
});

test('unsupported operation fields are rejected', () => {
  const patches = [
    { kind: undefined },
    { kind: 'fill' },
    { formId: 2 },
    { formId: undefined },
    { flip: true },
    { flip: undefined },
    { blend: 'screen' },
    { alpha: 256 },
    { alpha: 1.5 },
    { pct: 101 },
    { srcRect: [1, 0, 4, 3] },
    { tint: '#ffffff' },
  ];
  for (const patch of patches) {
    assert.throws(() => validateReplayOps(table([op(patch)])), /form 1 op 0/);
  }
});

test('inconsistent asset dimensions are rejected', () => {
  const forms = table([op(), op({ srcRect: [0, 0, 5, 3] })]);
  assert.throws(() => validateReplayOps(forms), /dimensions differ/);
});

test('parseArgs accepts staged dir forms and rejects bad usage', () => {
  assert.deepEqual(parseArgs(['--dir', 'stage']), { dir: 'stage', help: false });
  assert.deepEqual(parseArgs(['--dir=stage']), { dir: 'stage', help: false });
  assert.equal(parseArgs(['--help']).help, true);
  assert.throws(() => parseArgs([]), /--dir is required/);
  assert.throws(() => parseArgs(['--bogus']), /unknown argument/);
  assert.throws(() => parseArgs(['--dir', 'a', '--dir', 'b']), /bad argument/);
});
