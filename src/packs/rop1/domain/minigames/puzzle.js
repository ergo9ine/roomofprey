// @ts-check
/**
 * Bounded native ID2 sliding-puzzle visual model (pure, browser-safe, no DOM).
 *
 * Native contract (minigame1-native-visual-disassembly.txt):
 * - MiniGame_Render ID2 path 0x55284..0x55358: MI_DrawImage(i/_IMG_M_2
 *   child0 120x146) at base (60,127); for i=0..8 with board[i]!=99 draws
 *   child board[i]+1 (26x26) at x=60+PUZ_X[i%3], y=126+PUZ_X[i/3],
 *   PUZ_X=[21,47,73] (VA 0x6e660).
 * - MiniGame_checkTouchPoint ID2 branch 0x531f8..0x5326c: touch inside
 *   (baseX+22..+100, baseY+21..+99) selects cell
 *   ((y-baseY-21)/26)*3+((x-baseX-22)/26); otherwise the zone
 *   (baseX+45, baseY+113, 33x14) is the on-picture confirm (0x5326c..0x532a0).
 *   The drawn OK button is (baseX+44, baseY+112, 33x14); the port tests that
 *   rectangle (see PUZZLE_CONFIRM).
 *
 * Rules (board, moves, answer check) stay in session.js.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Logical picture base (native centered 120x146 at (60,127)). */
export const PUZZLE_BASE_X = 60;
export const PUZZLE_BASE_Y = 127;
export const PUZZLE_BASE_W = 120;
export const PUZZLE_BASE_H = 146;

/** Native tile offsets PUZ_X=[21,47,73] (VA 0x6e660); tiles are 26x26. */
export const PUZZLE_OFFSETS = Object.freeze([21, 47, 73]);
export const PUZZLE_TILE = 26;
export const PUZZLE_EMPTY = 99;

/** Native touch-cell origin inside the picture (APK baseX+22, baseY+21; drawn grid starts at baseX+21, baseY+20). */
// Approved ROP1-B102 (S14-02, round 9): the APK shifts puzzle touch origin to (baseX+22, baseY+21) = (82, 148); the port aligns the touch grid origin with the drawn tile grid (81, 147).
export const PUZZLE_CELL_X = PUZZLE_BASE_X + 21;
export const PUZZLE_CELL_Y = PUZZLE_BASE_Y + 20;
// Approved ROP1-B179 (S14-F01): the drawn tile grid ends at x=158 (the last
// 26px column spans 133..158); the APK's cell gate still reaches baseX+100 and
// keeps the 2px band x 159..160 right of the drawn tiles (native column 2 at
// x=159, column 3 at x=160). The port ends the cell zone at the drawn edge.
// The bottom bound keeps the native baseY+99 and the ROP1-B05 out-of-board row
// check.
const PUZZLE_TOUCH_RIGHT = PUZZLE_CELL_X + 3 * PUZZLE_TILE - 1;
const PUZZLE_TOUCH_BOTTOM = PUZZLE_BASE_Y + 21 + 3 * PUZZLE_TILE;

/**
 * Approved ROP1-B179 (S14-F01): the APK OK zone (baseX+45, baseY+113, 33x14)
 * sits one pixel right/down of the drawn OK button, so its left column and top
 * row are dead. The 1px i/_IMG_M_2 child 0 frame (VFS record 26, local
 * 44..76 x 112..125) is screen (104,239,33,14); the port tests that rectangle.
 */
export const PUZZLE_CONFIRM = Object.freeze({ x: 104, y: 239, w: 33, h: 14 });

/**
 * Approved ROP1-B179 (S14-F01): the one declaration of what this approval
 * changes, for audits that must tell the declared correction apart from a
 * regression.
 *
 * Native MiniGame_checkTouchPoint ID2 (@0x53220..0x53268) accepts the cell
 * gate x 82..160, y 148..226 inclusive and the OK zone (baseX+45, baseY+113,
 * 33x14) passed to MainFrame_isPointInZone (@0x4db3c), whose compares are
 * inclusive: confirm x 105..138, y 240..254. The port ends the cell zone at
 * the drawn grid right edge x=158 and confirms on the drawn button frame
 * PUZZLE_CONFIRM (strict upper bounds). All bounds below are inclusive.
 */
export const PUZZLE_APPROVED_ROP1_B179 = Object.freeze({
  id: 'ROP1-B179',
  native_cell_right: PUZZLE_BASE_X + 100,
  port_cell_right: PUZZLE_TOUCH_RIGHT,
  // Port cell grid: x 81..158, y 147..224. Rows 3 (y 225..226) are rejected by
  // the pre-existing ROP1-B05 out-of-board guard, and the native bottom row
  // y=225 maps into them through the older ROP1-B102 origin shift.
  port_cell_left: PUZZLE_CELL_X,
  port_cell_top: PUZZLE_CELL_Y,
  port_cell_bottom: PUZZLE_CELL_Y + 3 * PUZZLE_TILE - 1,
  native_confirm: Object.freeze({
    left: PUZZLE_BASE_X + 45,
    top: PUZZLE_BASE_Y + 113,
    right: PUZZLE_BASE_X + 45 + 33,
    bottom: PUZZLE_BASE_Y + 113 + 14,
  }),
  port_confirm: Object.freeze({
    left: PUZZLE_CONFIRM.x,
    top: PUZZLE_CONFIRM.y,
    right: PUZZLE_CONFIRM.x + PUZZLE_CONFIRM.w - 1,
    bottom: PUZZLE_CONFIRM.y + PUZZLE_CONFIRM.h - 1,
  }),
});

// Native touch geometry behind the approved corrections above. PatchPolicy
// ('strict-original' or per-ID overrides) replays these values; the default
// 'patched' mode keeps the drawn corrections.
const PUZZLE_NATIVE_CELL_X = PUZZLE_BASE_X + 22;
const PUZZLE_NATIVE_CELL_Y = PUZZLE_BASE_Y + 21;
const PUZZLE_NATIVE_CELL_RIGHT = PUZZLE_BASE_X + 100;
const PUZZLE_NATIVE_CONFIRM = Object.freeze({
  x: PUZZLE_BASE_X + 45,
  y: PUZZLE_BASE_Y + 113,
  w: 33,
  h: 14,
});

export const PUZZLE_RECORD = 'i/_IMG_M_2';
export const PUZZLE_BASE_CHILD = 0;

/** Tile top-left for board cell i (col=i%3, row=i/3). @param {number} cell */
export function puzzleTileOrigin(cell) {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) {
    throw new RangeError(`puzzle visual: cell must be 0..8, got ${cell}`);
  }
  return {
    x: PUZZLE_BASE_X + PUZZLE_OFFSETS[cell % 3],
    y: PUZZLE_BASE_Y - 1 + PUZZLE_OFFSETS[(cell / 3) | 0],
  };
}

/** Logical bounding rect of one native 26x26 touch cell. @param {number} cell @param {any} [policy] */
export function puzzleCellRect(cell, policy = null) {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) {
    throw new RangeError(`puzzle visual: cell must be 0..8, got ${cell}`);
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  const originX = effectivePolicy.isEnabled('ROP1-B102') ? PUZZLE_CELL_X : PUZZLE_NATIVE_CELL_X;
  const originY = effectivePolicy.isEnabled('ROP1-B102') ? PUZZLE_CELL_Y : PUZZLE_NATIVE_CELL_Y;
  const col = cell % 3;
  const row = (cell / 3) | 0;
  return {
    x: originX + col * PUZZLE_TILE,
    y: originY + row * PUZZLE_TILE,
    w: PUZZLE_TILE,
    h: PUZZLE_TILE,
  };
}

/** @param {number} x @param {number} y @param {any} r @param {boolean} inclusive */
function puzzleInRect(x, y, r, inclusive) {
  if (inclusive) return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** @param {any} policy @returns {any} */
function puzzleHitFlags(policy) {
  return {
    b02: policy.isEnabled('ROP1-B02'),
    b05: policy.isEnabled('ROP1-B05'),
    b102: policy.isEnabled('ROP1-B102'),
    b131: policy.isEnabled('ROP1-B131'),
    b179: policy.isEnabled('ROP1-B179'),
  };
}

/** @param {number} x @param {number} y @param {any} flags */
function computePuzzleHit(x, y, flags) {
  const originX = flags.b102 ? PUZZLE_CELL_X : PUZZLE_NATIVE_CELL_X;
  const originY = flags.b102 ? PUZZLE_CELL_Y : PUZZLE_NATIVE_CELL_Y;
  const right = flags.b179 ? PUZZLE_TOUCH_RIGHT : PUZZLE_NATIVE_CELL_RIGHT;
  // Approved ROP1-B102 (S14-02, round 9): the APK divides puzzle touch offsets from (82, 148); the port divides from drawn (81, 147). Approved ROP1-B179 ends the zone at the drawn right edge (158); the ROP1-B02 last-column clamp stays as the guard for the division.
  if (x >= originX && x <= right
    && y >= originY && y <= PUZZLE_TOUCH_BOTTOM) {
    // Approved ROP1-B02: the APK's inclusive right edge selects the next row's first cell; the port stays in the last column. Approved ROP1-B179 ends the cell zone at x=158 (drawn grid edge), so this clamp now only guards the division inside the drawn grid.
    const colRaw = ((x - originX) / PUZZLE_TILE) | 0;
    const col = flags.b02 ? Math.min(2, colRaw) : colRaw;
    const row = ((y - originY) / PUZZLE_TILE) | 0;
    const cell = row * 3 + col;
    // Approved ROP1-B05: the APK accepts y=226 as out-of-bounds cells 9..12, explicitly including cell 12 at (160,226); the port ignores non-0..8 cells.
    if (flags.b05 && (cell < 0 || cell > 8)) return null;
    return { kind: 'cell', cell };
  }
  // Approved ROP1-B131 (S14-02, round 14): the APK uses inclusive upper bounds (MainFrame_isPointInZone 0x4db3c); the port compares with strict upper bounds so confirm matches drawn art.
  const confirm = flags.b179 ? PUZZLE_CONFIRM : PUZZLE_NATIVE_CONFIRM;
  if (puzzleInRect(x, y, confirm, !flags.b131)) {
    return { kind: 'confirm' };
  }
  return null;
}

/** @param {any} hit */
function puzzleHitKey(hit) {
  if (hit === null) return '';
  return hit.kind === 'cell' ? `cell:${hit.cell}` : hit.kind;
}

const PUZZLE_HIT_SITES = Object.freeze([
  Object.freeze(['ROP1-B02', 'b02', 'minigames.puzzle.cellRightClamp']),
  Object.freeze(['ROP1-B05', 'b05', 'minigames.puzzle.cellOutOfBoard']),
  Object.freeze(['ROP1-B102', 'b102', 'minigames.puzzle.cellOrigin']),
  Object.freeze(['ROP1-B131', 'b131', 'minigames.puzzle.confirmBounds']),
  Object.freeze(['ROP1-B179', 'b179', 'minigames.puzzle.cellRightEdge']),
]);

/**
 * Map one logical-screen point to a puzzle action (native 0x531f8..0x532a0):
 * inside the 26px cell area -> { kind:'cell', cell }; inside the 33x14
 * confirm zone -> { kind:'confirm' }; otherwise null. Optional PatchPolicy
 * replays the native geometry for disabled approved IDs.
 */
/** @param {number} x @param {number} y @param {any} [policy] */
export function puzzleHitFromPoint(x, y, policy = null) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  const flags = puzzleHitFlags(effectivePolicy);
  const hit = computePuzzleHit(x, y, flags);
  const key = puzzleHitKey(hit);
  for (const [id, flag, site] of PUZZLE_HIT_SITES) {
    if (!flags[flag]) continue;
    const nativeKey = puzzleHitKey(computePuzzleHit(x, y, { ...flags, [flag]: false }));
    if (nativeKey !== key) effectivePolicy.patchFired({ id, site, detail: { x, y, hit } });
  }
  return hit;
}

/**
 * Ordered pure draw list for one ID2 frame (native 0x55284..0x55358):
 * base child0, then tiles child board[i]+1 for every non-empty cell at
 * (60+PUZ_X[col], 126+PUZ_X[row]). Tile art is the caller's decoded
 * child images in manifest order (index = child id).
 */
/** @param {any} args */
export function buildPuzzleDrawList({ board }) {
  if (!Array.isArray(board) || board.length !== 9
    || !board.every((v) => Number.isInteger(v) && ((v >= 0 && v <= 7) || v === PUZZLE_EMPTY))) {
    throw new TypeError('puzzle visual: board must be 9x 0..7|99');
  }
  const tiles = [];
  for (let i = 0; i < 9; i += 1) {
    const v = board[i];
    if (v === PUZZLE_EMPTY) continue;
    const origin = puzzleTileOrigin(i);
    tiles.push({
      cell: i,
      value: v,
      asset: PUZZLE_RECORD,
      child: v + 1,
      x: origin.x,
      y: origin.y,
    });
  }
  return {
    base: { asset: PUZZLE_RECORD, child: PUZZLE_BASE_CHILD, x: PUZZLE_BASE_X, y: PUZZLE_BASE_Y },
    tiles,
  };
}
