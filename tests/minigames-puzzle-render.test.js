/** ID2 puzzle draw-list oracle (native MiniGame_Render 0x55284..0x55358). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPuzzleDrawList,
  puzzleCellRect,
  puzzleHitFromPoint,
  puzzleTileOrigin,
  PUZZLE_CONFIRM,
} from '../src/minigames/puzzle.js';
import { PUZ_INITIAL } from '../src/minigames/constants.js';

describe('minigames puzzle render: native draw list', () => {
  it('base child0 at (60,127); tiles child v+1 at (60+PUZ_X[col],126+PUZ_X[row])', () => {
    const dl = buildPuzzleDrawList({ board: [...PUZ_INITIAL] });
    assert.deepEqual([dl.base.asset, dl.base.child, dl.base.x, dl.base.y],
      ['i/_IMG_M_2', 0, 60, 127]);
    // PUZ_INITIAL = [6,0,5,1,4,2,3,7,99]: cell->(tile child, x, y).
    const expect = [
      [0, 7, 81, 147], [1, 1, 107, 147], [2, 6, 133, 147],
      [3, 2, 81, 173], [4, 5, 107, 173], [5, 3, 133, 173],
      [6, 4, 81, 199], [7, 8, 107, 199],
    ];
    assert.equal(dl.tiles.length, 8); // empty cell draws nothing
    for (const [cell, child, x, y] of expect) {
      const t = dl.tiles.find((e) => e.cell === cell);
      assert.ok(t, `tile at cell ${cell}`);
      assert.deepEqual([t.asset, t.child, t.x, t.y], ['i/_IMG_M_2', child, x, y]);
    }
    assert.deepEqual(puzzleTileOrigin(8), { x: 133, y: 199 });
  });

  it('goal board draws children 1..8 in order; empty cell still skipped', () => {
    const dl = buildPuzzleDrawList({ board: [0, 1, 2, 3, 4, 5, 6, 7, 99] });
    assert.deepEqual(dl.tiles.map((t) => t.child), [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('nine 26x26 cells aligned to drawn (81+26c,147+26r); confirm 33x14 at (104,239)', () => {
    // Approved ROP1-B102 (S14-02, round 9): touch grid origin aligns with drawn tile grid (81, 147)
    assert.deepEqual(puzzleCellRect(0), { x: 81, y: 147, w: 26, h: 26 });
    assert.deepEqual(puzzleCellRect(8), { x: 133, y: 199, w: 26, h: 26 });
    // Approved ROP1-B179 (S14-F01): the drawn 1px OK frame (i/_IMG_M_2 child 0
    // local 44..76 x 112..125) is screen (104,239,33,14); the APK tests (105,240).
    assert.deepEqual({ ...PUZZLE_CONFIRM }, { x: 104, y: 239, w: 33, h: 14 });
    assert.deepEqual(puzzleHitFromPoint(81, 147), { kind: 'cell', cell: 0 });
    assert.deepEqual(puzzleHitFromPoint(95, 161), { kind: 'cell', cell: 0 });
    assert.deepEqual(puzzleHitFromPoint(107, 210), { kind: 'cell', cell: 7 });
    assert.deepEqual(puzzleHitFromPoint(147, 213), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(121, 247), { kind: 'confirm' });
    assert.equal(puzzleHitFromPoint(60, 127), null); // picture corner outside cells
    assert.equal(puzzleHitFromPoint(10, 10), null);
  });

  it('boundary touch mapping: approved ROP1-B05 (y=226 produces out-of-bounds 9..12 including cell 12 at (160,226), returns null) and ROP1-B179 right edge', () => {
    // MiniGame_checkTouchPoint at 0x53244..0x53268 accepts outer right/bottom up to (160, 226).
    // With ROP1-B102 grid origin (81, 147), row 2 spans y=199..224; y=225..226 yields row 3 (cell >= 9 -> null per ROP1-B05).
    assert.equal(puzzleHitFromPoint(81, 226), null);
    assert.equal(puzzleHitFromPoint(82, 226), null); // native cell 9 -> null
    assert.equal(puzzleHitFromPoint(108, 226), null); // native cell 10 -> null
    assert.equal(puzzleHitFromPoint(134, 226), null); // native cell 11 -> null
    assert.equal(puzzleHitFromPoint(160, 226), null); // native cell 12 (bottom-right corner) -> null
    assert.equal(puzzleHitFromPoint(160, 225), null); // row 3 below 26px row-2 tile (199..224) -> null

    // Approved ROP1-B179 (S14-F01): the drawn grid's last column spans 133..158,
    // so the APK's outer right columns x=159..160 (the 2px band right of the
    // drawn tiles) are outside
    // the cell zone in the port; the last drawn pixel x=158 still selects cell 8.
    assert.deepEqual(puzzleHitFromPoint(158, 199), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(158, 200), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(158, 224), { kind: 'cell', cell: 8 });
    assert.equal(puzzleHitFromPoint(159, 199), null);
    assert.equal(puzzleHitFromPoint(160, 199), null);
    assert.equal(puzzleHitFromPoint(160, 200), null);
    assert.equal(puzzleHitFromPoint(160, 224), null);
  });
});
