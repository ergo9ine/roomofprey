// Pure-Node audit harness for the Pack 2 RGB565 renderer: exercises
// `tools/rop-audit/rop2-fb565-harness.mjs` over the real
// `public/assets2/` data with zero DOM globals and zero canvas
// implementations. Word buffers are only ever compared through
// `compareFb565Words` (never `assert.deepEqual` on a TypedArray,
// which can OOM the Node diff formatter).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_ROOT,
  compareFb565Words,
  runRop2AuditSurfaces,
  runRop2Smoke,
} from '../../../tools/rop-audit/rop2-fb565-harness.mjs';

/** The harness must never install or touch DOM globals. */
function assertNoDomGlobals(label) {
  assert.equal(typeof document, 'undefined', `${label}: document`);
  assert.equal(typeof window, 'undefined', `${label}: window`);
  assert.equal(typeof HTMLCanvasElement, 'undefined', `${label}: HTMLCanvasElement`);
}

describe('compareFb565Words', () => {
  it('reports a match for identical word buffers', () => {
    const actual = new Uint16Array([0x0000, 0x1234, 0xffff, 0x8000, 0x07e0]);
    const expected = actual.slice();
    assert.deepEqual(compareFb565Words(actual, expected), {
      match: true,
      diffCount: 0,
      firstDiffs: [],
    });
    assert.deepEqual(compareFb565Words(new Uint16Array(0), new Uint16Array(0)), {
      match: true,
      diffCount: 0,
      firstDiffs: [],
    });
  });

  it('accepts fb-like { words } wrappers on both sides', () => {
    const words = new Uint16Array([0x1111, 0x2222, 0x3333]);
    assert.deepEqual(compareFb565Words({ words }, { words: words.slice() }), {
      match: true,
      diffCount: 0,
      firstDiffs: [],
    });
  });

  it('reports the exact diffCount and firstDiffs for differing buffers', () => {
    const actual = new Uint16Array([
      0x0000, 0x1111, 0x2222, 0x3333,
      0x4444, 0x5555, 0x6666, 0x7777,
      0x8888, 0x9999,
    ]);
    const expected = actual.slice();
    expected[5] = 0x5556;
    expected[9] = 0x9998;
    const result = compareFb565Words(actual, expected, 4);
    assert.equal(result.match, false);
    assert.equal(result.diffCount, 2);
    assert.deepEqual(result.firstDiffs, [
      { index: 5, x: 1, y: 1, actual: 0x5555, expected: 0x5556 },
      { index: 9, x: 1, y: 2, actual: 0x9999, expected: 0x9998 },
    ]);
  });

  it('bounds firstDiffs while diffCount stays exact', () => {
    const length = 64;
    const actual = new Uint16Array(length);
    for (let i = 0; i < length; i += 1) actual[i] = i;
    const expected = new Uint16Array(length).fill(0xffff);
    const result = compareFb565Words(actual, expected);
    assert.equal(result.match, false);
    assert.equal(result.diffCount, length);
    assert.equal(result.firstDiffs.length, 20);
    assert.deepEqual(result.firstDiffs[0], {
      index: 0, x: 0, y: 0, actual: 0, expected: 0xffff,
    });
    assert.deepEqual(result.firstDiffs[19], {
      index: 19, x: 19, y: 0, actual: 19, expected: 0xffff,
    });
  });

  it('counts an unpaired length tail as diffs', () => {
    const actual = new Uint16Array([0x1111, 0x2222, 0x3333, 0x4444]);
    const expected = new Uint16Array([0x1111, 0x2222]);
    const result = compareFb565Words(actual, expected);
    assert.equal(result.match, false);
    assert.equal(result.diffCount, 2);
    assert.equal(result.firstDiffs.length, 2);
    assert.equal(result.firstDiffs[0].index, 2);
    assert.equal(result.firstDiffs[0].actual, 0x3333);
    assert.equal(result.firstDiffs[0].expected, undefined);
    assert.equal(result.firstDiffs[1].index, 3);
    assert.equal(result.firstDiffs[1].actual, 0x4444);
    assert.equal(result.firstDiffs[1].expected, undefined);
  });
});

describe('runRop2Smoke', () => {
  it('passes over the real public/assets2 data', { timeout: 120000 }, async () => {
    assertNoDomGlobals('before runRop2Smoke');
    const summary = await runRop2Smoke(DEFAULT_ROOT);
    assert.equal(summary.ok, true);
    assert.ok(summary.nonZeroPixels > 0, `nonZeroPixels ${summary.nonZeroPixels}`);
    assert.equal(summary.indexedDiffs, 0);
    assert.equal(summary.pngDiffs, 0);
    assertNoDomGlobals('after runRop2Smoke');
  });
});

describe('runRop2AuditSurfaces', () => {
  it('passes 10/10 Pack-2 visual categories with zero word diffs', { timeout: 120000 }, async () => {
    assertNoDomGlobals('before runRop2AuditSurfaces');
    const summary = await runRop2AuditSurfaces(DEFAULT_ROOT);
    assert.equal(summary.ok, true);
    assert.equal(summary.passed, 10);
    assert.equal(summary.total, 10);
    assert.equal(summary.categories.length, 10);
    assert.deepEqual(summary.categories.map((category) => category.name), [
      'title',
      'room-timer-hud',
      'menu-backdrop',
      'collection',
      'secondary-optmenu',
      'gameover',
      'select',
      'acquisition',
      'quickmenu-credits',
      'minigame-effects',
    ]);
    for (const category of summary.categories) {
      assert.equal(category.ok, true, `${category.name}: ok`);
      assert.equal(category.match, true, `${category.name}: match`);
      assert.ok(category.nonZeroPixels > 0, `${category.name}: nonZeroPixels ${category.nonZeroPixels}`);
      assert.equal(category.diffCount, 0, `${category.name}: diffCount`);
    }
    assertNoDomGlobals('after runRop2AuditSurfaces');
  });
});

describe('zero DOM globals', () => {
  it('leaves document, window, and HTMLCanvasElement undefined', () => {
    assertNoDomGlobals('harness module loaded');
  });
});
