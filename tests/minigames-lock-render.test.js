/** ID4/5/6 lock draw-list oracle (native MiniGame_Render 0x54e70..0x54f70). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLockDrawList,
  lockArrowRects,
  lockDigitRect,
  lockGlyphOrigin,
  lockHitFromPoint,
  lockIndicatorOrigins,
  lockShouldRepeat,
  LOCK_CONFIRM,
} from '../src/minigames/lock.js';

describe('minigames lock render: native draw list', () => {
  it('base child0 at (60,127); glyphs digit+3 at (100/116/132,178)', () => {
    const dl = buildLockDrawList({ digits: [9, 3, 1], selectedDigit: 0 });
    assert.deepEqual([dl.base.asset, dl.base.child, dl.base.x, dl.base.y],
      ['i/_IMG_M_4', 0, 60, 127]);
    assert.deepEqual(dl.glyphs.map((g) => [g.asset, g.child, g.x, g.y]), [
      ['i/_IMG_M_4', 12, 100, 178],
      ['i/_IMG_M_4', 6, 116, 178],
      ['i/_IMG_M_4', 4, 132, 178],
    ]);
    assert.deepEqual(lockGlyphOrigin(2), { x: 132, y: 178 });
  });

  it('indicators child1/child2 follow the selection (up 167 / down 203)', () => {
    const dl = buildLockDrawList({ digits: [0, 0, 0], selectedDigit: 1 });
    assert.deepEqual([dl.up.asset, dl.up.child, dl.up.x, dl.up.y], ['i/_IMG_M_4', 1, 116, 167]);
    assert.deepEqual([dl.down.asset, dl.down.child, dl.down.x, dl.down.y], ['i/_IMG_M_4', 2, 116, 203]);
    assert.deepEqual(lockIndicatorOrigins(2), {
      up: { x: 132, y: 167 },
      down: { x: 132, y: 203 },
    });
  });

  it('native zones: digits 12x21, arrows 12x15, confirm 33x14 (touch map)', () => {
    // Approved ROP1-B47 (S14-07): lockDigitRect uses LOCK_X (100, 116, 132)
    assert.deepEqual(lockDigitRect(0), { x: 100, y: 178, w: 12, h: 21 });
    assert.deepEqual(lockDigitRect(2), { x: 132, y: 178, w: 12, h: 21 });
    // Approved ROP1-B101 (S14-01, round 9): lockArrowRects aligns with LOCK_X and painted down y=203
    assert.deepEqual(lockArrowRects(0), {
      up: { x: 100, y: 167, w: 12, h: 15 },
      down: { x: 100, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual(lockArrowRects(1), {
      up: { x: 116, y: 167, w: 12, h: 15 },
      down: { x: 116, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual(lockArrowRects(2), {
      up: { x: 132, y: 167, w: 12, h: 15 },
      down: { x: 132, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual({ ...LOCK_CONFIRM }, { x: 106, y: 243, w: 33, h: 14 });
    assert.deepEqual(lockHitFromPoint(107, 174, 0), { kind: 'up', index: 0, dir: 'up' });
    assert.deepEqual(lockHitFromPoint(107, 210, 0), { kind: 'down', index: 0, dir: 'down' });
    assert.deepEqual(lockHitFromPoint(137, 188, 0), { kind: 'digit', index: 2 });
    assert.deepEqual(lockHitFromPoint(122, 250, 2), { kind: 'confirm' });
    assert.equal(lockHitFromPoint(60, 127, 0), null);
  });

  it('hold-repeat only after 1000ms, every 4th paint (0x52b38)', () => {
    assert.equal(lockShouldRepeat({ heldMs: 1000, paints: 4 }), false);
    assert.equal(lockShouldRepeat({ heldMs: 1001, paints: 4 }), true);
    assert.equal(lockShouldRepeat({ heldMs: 5000, paints: 5 }), false);
    assert.equal(lockShouldRepeat({ heldMs: 5000, paints: 8 }), true);
    assert.equal(lockShouldRepeat({ heldMs: 500, paints: 4 }), false);
  });

  it('digit columns win the inclusive overlap with the selected up arrow (ID4/5/6)', () => {
    // Shared native branch 0x530ec/0x530f0/0x530f4 -> 0x530f8:
    // column checks 0x53150/0x53470/0x53520 return before up at 0x53610.
    // The native rectangle helper 0x4db3c includes both upper edges.
    // Approved ROP1-B47 (S14-07): uses lockDigitRect(selected) aligned to LOCK_X.
    // Approved ROP1-B131 (S14-02): lock hit tests match drawn art with strict upper bounds.
    for (let selected = 0; selected < 3; selected += 1) {
      const r = lockDigitRect(selected);
      for (let x = r.x; x < r.x + r.w; x += 1) {
        for (let y = 178; y <= 182; y += 1) {
          assert.deepEqual(lockHitFromPoint(x, y, selected),
            { kind: 'digit', index: selected }, `selected=${selected}, point=${x},${y}`);
        }
      }
      const arrows = lockArrowRects(selected);
      assert.deepEqual(lockHitFromPoint(arrows.up.x, 177, selected),
        { kind: 'up', index: selected, dir: 'up' });
      assert.deepEqual(lockHitFromPoint(r.x + r.w - 1, 183, selected),
        { kind: 'digit', index: selected });
      assert.equal(lockHitFromPoint(r.x + r.w, 183, selected), null);
      assert.deepEqual(lockHitFromPoint(arrows.down.x, 204, selected),
        { kind: 'down', index: selected, dir: 'down' });
      assert.equal(lockHitFromPoint(Math.min(r.x, arrows.up.x) - 1, 180, selected), null);
      assert.equal(lockHitFromPoint(Math.max(r.x + r.w, arrows.up.x + arrows.up.w), 180, selected), null);
    }
  });
});
