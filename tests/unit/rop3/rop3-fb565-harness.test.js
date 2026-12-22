// Pure-Node audit harness for the Pack 3 RGB565 renderer: exercises
// `tools/rop-audit/rop3-fb565-harness.mjs` over the real
// `public/assets3/` data with zero DOM globals and zero canvas
// implementations. Only the small summary objects returned by
// `runRop3Smoke` / `runRop3AuditSurfaces` are asserted on (never
// `assert.deepEqual` on a TypedArray framebuffer, which can OOM the
// Node diff formatter).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  runRop3AuditSurfaces,
  runRop3Smoke,
} from '../../../tools/rop-audit/rop3-fb565-harness.mjs';

/** The harness must never install or touch DOM globals. */
function assertNoDomGlobals(label) {
  assert.equal(typeof document, 'undefined', `${label}: document`);
  assert.equal(typeof window, 'undefined', `${label}: window`);
  assert.equal(typeof HTMLCanvasElement, 'undefined', `${label}: HTMLCanvasElement`);
}

describe('runRop3Smoke', () => {
  it('passes over the real public/assets3 data', { timeout: 120000 }, async () => {
    assertNoDomGlobals('before runRop3Smoke');
    const summary = await runRop3Smoke();
    assert.equal(summary.ok, true);
    assert.equal(summary.indexedDiffs, 0);
    assert.equal(summary.pngDiffs, 0);
    assert.ok(summary.nonZeroPixels > 0, `nonZeroPixels ${summary.nonZeroPixels}`);
    assertNoDomGlobals('after runRop3Smoke');
  });
});

describe('runRop3AuditSurfaces', () => {
  it('passes every Pack-3 visual category with zero word diffs', { timeout: 120000 }, async () => {
    assertNoDomGlobals('before runRop3AuditSurfaces');
    const summary = await runRop3AuditSurfaces();
    assert.equal(summary.ok, true);
    assert.equal(summary.passed, summary.total);
    assert.ok(summary.total >= 8, `total ${summary.total}`);
    assert.equal(summary.categories.length, summary.total);
    for (const category of summary.categories) {
      assert.equal(category.ok, true, `${category.name}: ok`);
      assert.equal(category.diffCount, 0, `${category.name}: diffCount`);
      assert.equal(category.match, true, `${category.name}: match`);
      assert.ok(category.nonZeroPixels > 0, `${category.name}: nonZeroPixels ${category.nonZeroPixels}`);
    }
    assertNoDomGlobals('after runRop3AuditSurfaces');
  });
});

describe('zero DOM globals', () => {
  it('leaves document, window, and HTMLCanvasElement undefined', () => {
    assertNoDomGlobals('harness module loaded');
  });
});
