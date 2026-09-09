/** Camera-interior vs clickable-canvas acceptance (no browser).
 *
 * Covers the pure predicates behind `ensureInteriorViewport` in
 * `tests/headless/fresh-ending6-route.mjs` and
 * `tests/headless/fresh-ending12-route.mjs`:
 * - a central point is interior (preferred path, clean central click);
 * - a max-scroll edge point (map 7 at full scroll: world (337.4,147.6) ->
 *   native (227.4,244.6)) is NOT interior but IS clickable, so the stall
 *   path must accept it instead of looping to "never reached the canvas
 *   interior";
 * - a truly off-canvas point (native x=250) is neither interior nor
 *   clickable, so the stall path must throw.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENDING6_CLICK_MARGIN,
  ending6NativeOf,
  isEnding6Clickable,
  isEnding6Interior,
  isEnding6ViewportStalled,
} from './headless/fresh-ending6-route.mjs';
import {
  ENDING12_CLICK_MARGIN,
  ending12NativeOf,
  isEnding12Clickable,
  isEnding12Interior,
  isEnding12ViewportStalled,
} from './headless/fresh-ending12-route.mjs';
import {
  isEnding14Clickable,
  isEnding14Interior,
  isEnding14ViewportStalled,
} from './headless/fresh-ending14-route.mjs';
import {
  isEnding15Clickable,
  isEnding15Interior,
  isEnding15ViewportStalled,
} from './headless/fresh-ending15-route.mjs';
import {
  isEnding16Clickable,
  isEnding16Interior,
  isEnding16ViewportStalled,
} from './headless/fresh-ending16-route.mjs';
import {
  isEnding17Clickable,
  isEnding17Interior,
  isEnding17ViewportStalled,
} from './headless/fresh-ending17-route.mjs';

test('interior margin unchanged at 15 for both endings', () => {
  assert.equal(ENDING6_CLICK_MARGIN, 15);
  assert.equal(ENDING12_CLICK_MARGIN, 15);
});

test('central point is interior and clickable (both endings)', () => {
  for (const isInterior of [isEnding6Interior, isEnding12Interior]) {
    assert.equal(isInterior({ x: 120, y: 200 }), true);
  }
  for (const isClickable of [isEnding6Clickable, isEnding12Clickable]) {
    assert.equal(isClickable({ x: 120, y: 200 }), true);
  }
});

test('max-scroll edge point is not interior but is clickable (both endings)', () => {
  // Map 7 is 350 wide, maxscroll.x=110: world (337.4,147.6) maps to native
  // (227.4,244.6) at full scroll — past the 226 interior edge yet inside
  // the clickable [0,240]x[52,348] canvas bound.
  const snap = { camera: { x: 110, y: 0 }, viewport: { origin: { x: 0, y: 97 } } };
  const world = { x: 337.4, y: 147.6 };
  const native6 = ending6NativeOf(snap, world);
  const native12 = ending12NativeOf(snap, world);
  for (const native of [native6, native12]) {
    assert.ok(Math.abs(native.x - 227.4) < 1e-9, `native x near 227.4 (got ${native.x})`);
    assert.ok(Math.abs(native.y - 244.6) < 1e-9, `native y near 244.6 (got ${native.y})`);
  }
  assert.equal(isEnding6Interior(native6), false);
  assert.equal(isEnding12Interior(native12), false);
  assert.equal(isEnding6Clickable(native6), true);
  assert.equal(isEnding12Clickable(native12), true);
});

test('truly off-canvas point is neither interior nor clickable (both endings)', () => {
  const off = { x: 250, y: 244.6 };
  assert.equal(isEnding6Interior(off), false);
  assert.equal(isEnding12Interior(off), false);
  assert.equal(isEnding6Clickable(off), false);
  assert.equal(isEnding12Clickable(off), false);
});

test('predicates reject non-points (both endings)', () => {
  for (const fn of [isEnding6Interior, isEnding12Interior, isEnding6Clickable, isEnding12Clickable]) {
    assert.equal(fn(null), false);
    assert.equal(fn({ x: NaN, y: 200 }), false);
  }
});

test('viewport stall needs BOTH camera and cursor pinned (all six endings)', () => {
  const triples = [
    [isEnding6ViewportStalled, isEnding6Clickable],
    [isEnding12ViewportStalled, isEnding12Clickable],
    [isEnding14ViewportStalled, isEnding14Clickable],
    [isEnding15ViewportStalled, isEnding15Clickable],
    [isEnding16ViewportStalled, isEnding16Clickable],
    [isEnding17ViewportStalled, isEnding17Clickable],
  ];
  for (const [isStalled, isClickable] of triples) {
    // First iteration (no previous snapshot) is never a stall.
    assert.equal(isStalled(null, { x: 55, y: 0 }, null, { x: 10, y: 20 }), false);
    // False stall: camera unchanged but cursor still moving => keep going.
    assert.equal(
      isStalled({ x: 55, y: 0 }, { x: 55, y: 0 }, { x: 10, y: 20 }, { x: 15, y: 20 }),
      false,
      'camera-unchanged-but-cursor-moved is NOT a stall',
    );
    // Camera still panning (cursor pinned or not) => keep going.
    assert.equal(isStalled({ x: 55, y: 0 }, { x: 50, y: 0 }, { x: 10, y: 20 }, { x: 10, y: 20 }), false);
    assert.equal(isStalled({ x: 55, y: 0 }, { x: 50, y: 0 }, { x: 10, y: 20 }, { x: 15, y: 20 }), false);
    // True stall: both camera and cursor unchanged => stall.
    assert.equal(
      isStalled({ x: 55, y: 0 }, { x: 55, y: 0 }, { x: 10, y: 20 }, { x: 10, y: 20 }),
      true,
      'camera-and-cursor-both-unchanged is a stall',
    );
    // Stall outcome: accept when clickable, throw when outside the canvas.
    assert.equal(isClickable({ x: 120, y: 200 }), true, 'stalled interior point is clickable: accept');
    assert.equal(isClickable({ x: 250, y: 200 }), false, 'stalled off-canvas point is not clickable: throw');
  }
});
