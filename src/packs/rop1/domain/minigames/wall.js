// @ts-check
/**
 * Bounded native ID0 wall/hammer visual model (pure, browser-safe, no DOM).
 *
 * Native contract: `.analysis/opencode/minigame0-native-render-contract.md`
 * (complements `minigame0-live-contract.md`). This module owns ONLY the
 * visual layer: logical geometry, per-session visual state (debris / hammer
 * / shake frames), the ordered draw list, and the touch-cell mapping. Game
 * rules (counters, cap, win predicate, timer) stay in `session.js` and are
 * never duplicated here.
 *
 * Conventions (exact, one-based directions, zero-based parts):
 * - logical screen 240x400; broken-wall base 120x146 at (60,127).
 * - six wall sequences drawn in ORDER_DRAW [1,0,2,3,5,4] at origin (96,219)
 *   with the counter direction (thresholds 4/9/14; 15 draws nothing).
 * - part flags are ignored like native (no mirror/rotation); signed x/y
 *   offsets apply exactly once; source sprite JSON is never mutated.
 * - hammer sequence 0/1 direction 1 at the CURRENT selection cursor origin;
 *   every actual hit (including a capped 15 hit) restarts its 3 frames.
 * - debris sequence 6 direction 1 at the STRUCK cell recorded when the
 *   burst starts (native draws it at Break[1] read at draw time; Approved
 *   ROP1-B257 anchors pack 1 on the wall that was hit); hits 1..14 start it
 *   only when idle, and a hit on another wall during the burst moves only
 *   its anchor there, keeping its frame counter; the breaking 15th hit
 *   starts no new burst and does not move a running one.
 * - shake: a 14->15 hit stores 5 remaining passes; each process pass
 *   decrements first (0 clears x/y to zero, otherwise one inclusive
 *   [-5,5] sample per axis). Native PRNG state is NOT reproduced here;
 *   callers inject explicit samples (tests) or Math.random pairs (view).
 *
 * Frame ownership: the single controller paint loop owns cadence. Visual
 * frames advance ONLY after an actual successful canvas paint
 * (`wallVisualAdvanceAfterPaint`); asset loads, polls, and stale paints
 * never advance. There is no global millisecond cadence in this contract.
 */

import { BREAK_ORDER_DRAW, breakMotion } from './constants.js';
import { directionParts } from '../../../../resources/sprites.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Logical framebuffer (native 240x400). */
export const WALL_LOGICAL_W = 240;
export const WALL_LOGICAL_H = 400;

/** Recovered broken-wall base (child2 of _01): top-left on the logical screen. */
export const WALL_BASE_X = 60;
export const WALL_BASE_Y = 127;
export const WALL_BASE_W = 120;
export const WALL_BASE_H = 146;

/** Common six-wall draw origin (baseX-24+(120>>1), baseY+19+(146>>1)). */
export const WALL_ORIGIN_X = 96;
export const WALL_ORIGIN_Y = 219;

/** Raw map-19 crop: 120x146 center (43,30) of the 206x206 source. */
export const WALL_CROP = Object.freeze({ sx: 43, sy: 30, w: 120, h: 146 });

/** Cached-rectangle dimmer: black alpha 150 over the crop only. */
export const WALL_DIM_ALPHA = 150 / 255;

/** 1px border color + rects (x,y,w,h): top/left/right/bottom. */
export const WALL_BORDER_RGB = Object.freeze([70, 70, 70]);
export const WALL_BORDER_RECTS = Object.freeze([
  Object.freeze({ x: 59, y: 126, w: 122, h: 1 }),
  Object.freeze({ x: 59, y: 126, w: 1, h: 148 }),
  Object.freeze({ x: 180, y: 126, w: 1, h: 148 }),
  Object.freeze({ x: 59, y: 273, w: 122, h: 1 }),
]);

/** Native 12 background bands (MINI_BACK_IR/IG/IB); band 11 absorbs y396..399. */
export const WALL_BAND_R = Object.freeze([97, 93, 85, 80, 70, 61, 55, 49, 43, 35, 30, 27]);
export const WALL_BAND_G = Object.freeze([97, 93, 85, 80, 70, 61, 55, 49, 43, 35, 30, 27]);
export const WALL_BAND_B = Object.freeze([94, 91, 86, 82, 75, 69, 65, 61, 57, 52, 48, 46]);

/** Native cursor tables reused for ID0 (DRY_FIXED_X/Y). */
export const WALL_FIXED_X = Object.freeze([28, 92]);
export const WALL_FIXED_Y = Object.freeze([35, 80, 126]);

/** Native hit-cell geometry: width 60, integer row height 48 (last row runs to 273). */
export const WALL_HIT_X = 60;
export const WALL_HIT_Y = 127;
export const WALL_HIT_W = 60;
export const WALL_HIT_ROW_H = 48;
export const WALL_HIT_RIGHT = 180;
export const WALL_HIT_BOTTOM = 273;

/** Safe interior touch centers for regions 0..5 (live contract). */
export const WALL_TOUCH_CENTERS = Object.freeze([
  Object.freeze([90, 151]),
  Object.freeze([150, 151]),
  Object.freeze([90, 199]),
  Object.freeze([150, 199]),
  Object.freeze([90, 247]),
  Object.freeze([150, 247]),
]);

/** Hammer stored-frame counts per sequence (extracted _01: seq0 x1, seq1 x3). */
export const WALL_HAMMER_FRAMES = Object.freeze([1, 3]);
/** Debris sequence 6 direction-1 frame count. */
export const WALL_DEBRIS_FRAMES = 3;
/** Shake passes stored by a threshold break (decremented before each draw). */
export const WALL_SHAKE_PASSES = 5;
export const WALL_SHAKE_RANGE = 5;

/** Fresh per-session visual state (Break+ visual bytes, not game rules). */
export function createWallVisual() {
  return {
    debrisActive: false,
    debrisFrame: 0,
    // Approved ROP1-B257 (S13-Y02): the cell the running chip burst belongs to.
    debrisCell: null,
    hammerSeq: 0,
    hammerFrame: 0,
    shakeX: 0,
    shakeY: 0,
    shakeRemaining: 0,
  };
}

/** Cursor origin for a selected region plus the current shake offset. @param {number} selected @param {number} [shakeX] @param {number} [shakeY] */
export function wallCursorOrigin(selected, shakeX = 0, shakeY = 0) {
  if (!Number.isInteger(selected) || selected < 0 || selected > 5) {
    throw new RangeError(`wall visual: selected must be 0..5, got ${selected}`);
  }
  return {
    x: WALL_BASE_X + WALL_FIXED_X[selected % 2] - 5 + shakeX,
    y: WALL_BASE_Y + WALL_FIXED_Y[(selected / 2) | 0] - 5 + shakeY,
  };
}

/** Logical bounding rect of one native hit cell (for overlay positioning).
 * Rows are exactly 48px by native integer division (146/3); the bottom
 * 2px sliver (y 271..273) divides to row 3 and is dead in both the canvas
 * coordinate mapping and the overlay below. */
/** @param {number} index */
export function wallCellRect(index) {
  if (!Number.isInteger(index) || index < 0 || index > 5) {
    throw new RangeError(`wall visual: region must be 0..5, got ${index}`);
  }
  const col = index % 2;
  const row = (index / 2) | 0;
  return {
    x: WALL_HIT_X + col * WALL_HIT_W,
    y: WALL_HIT_Y + row * WALL_HIT_ROW_H,
    w: WALL_HIT_W,
    h: WALL_HIT_ROW_H,
  };
}

/**
 * Topmost drawn wall at (x,y) using the current draw list and decoded wall
 * image alphas. Draw list is BREAK_ORDER_DRAW order (bottom 1 .. top 4);
 * scan reverse so the last-drawn (topmost) wall wins where pieces overlap.
 * images[part.image] is {width,height,rgba|alpha}; an image without alpha
 * data (no rgba, alpha, or isOpaque) is skipped so the caller falls back
 * to the 60x48 grid. Overlapping piece rectangles are never treated as
 * opaque on their own.
 */
/**
 * @param {number} x
 * @param {number} y
 * @param {any} drawList
 * @param {any} images
 */
export function wallTopmostWallAt(x, y, drawList, images) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (!drawList || !Array.isArray(drawList.walls) || !Array.isArray(images)) {
    return null;
  }
  const tx = Math.trunc(x);
  const ty = Math.trunc(y);
  for (let i = drawList.walls.length - 1; i >= 0; i -= 1) {
    const seq = wallSeqAtPoint(drawList.walls[i], tx, ty, images);
    if (seq !== null) return seq;
  }
  return null;
}

/**
 * @param {any} w
 * @param {number} tx
 * @param {number} ty
 * @param {any} images
 * @returns {any}
 */
function wallSeqAtPoint(w, tx, ty, images) {
  if (!w || w.motion >= 4) return null;
  if (!Array.isArray(w.parts) || w.parts.length === 0) return null;
  for (const part of w.parts) {
    if (wallPartOpaqueAt(w, part, tx, ty, images)) return w.seq;
  }
  return null;
}

/**
 * @param {any} w
 * @param {any} part
 * @param {number} tx
 * @param {number} ty
 * @param {any} images
 */
function wallPartOpaqueAt(w, part, tx, ty, images) {
  const img = images[part.image];
  const dx = tx - (w.x + part.x);
  const dy = ty - (w.y + part.y);
  return wallImagePixelOpaque(img, dx, dy) === true;
}

/** Approved ROP1-B392 (S13-V01): Hammer's own cell derived from the painted, shake-adjusted hammer origin. @param {any} drawList */
function wallHammerCell(drawList) {
  const h = drawList?.hammer;
  if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return null;
  const sx = Number.isInteger(drawList?.shake?.x) ? drawList.shake.x : 0;
  const sy = Number.isInteger(drawList?.shake?.y) ? drawList.shake.y : 0;
  for (let i = 0; i < 6; i += 1) {
    const o = wallCursorOrigin(i, sx, sy);
    if (o.x === h.x && o.y === h.y) return i;
  }
  return null;
}

/** @param {any} bytes @param {number} idx */
function wallBytesOpaque(bytes, idx) {
  return idx >= 0 && idx < bytes.length ? (bytes[idx] > 0) : false;
}

/**
 * One decoded image pixel: true/false for painted/transparent, null when untestable.
 * @param {any} img
 * @param {number} dx
 * @param {number} dy
 */
function wallImagePixelOpaque(img, dx, dy) {
  if (!img) return null;
  if (!Number.isInteger(img.width) || !Number.isInteger(img.height) || img.width <= 0 || img.height <= 0) return null;
  if (dx < 0 || dx >= img.width || dy < 0 || dy >= img.height) return null;
  if (img.rgba) return wallBytesOpaque(img.rgba, (dy * img.width + dx) * 4 + 3);
  if (img.alpha) return wallBytesOpaque(img.alpha, dy * img.width + dx);
  if (typeof img.isOpaque === 'function') return img.isOpaque(dx, dy);
  return null;
}

/**
 * Painted-hammer touch test used by the ROP1-B392 branch: the hammer cell
 * wins only when the touch lands on an opaque pixel of the drawn hammer.
 * Returns the struck cell 0..5 or null when no painted pixel matches.
 */
/** @param {any} drawCtx @param {number} x @param {number} y */
function wallHammerHitAt(x, y, drawCtx) {
  const hammerImages = drawCtx.hammerImages ?? drawCtx.hamImages ?? drawCtx.hammerImgs;
  if (!Array.isArray(hammerImages) || !drawCtx.drawList.hammer) return null;
  try {
    const h = drawCtx.drawList.hammer;
    const selected = hammerSelectedCell(drawCtx);
    if (selected === null || !Array.isArray(h.parts) || h.parts.length === 0) return null;
    const tx = Math.trunc(x);
    const ty = Math.trunc(y);
    for (const part of h.parts) {
      const img = hammerImages[part.image];
      const opaque = img ? wallImagePixelOpaque(img, tx - (h.x + part.x), ty - (h.y + part.y)) : null;
      if (opaque) return selected;
    }
  } catch { /* expected: incomplete draw state falls through to the wall grid */ }
  return null;
}

/** @param {any} drawCtx */
function hammerSelectedCell(drawCtx) {
  if (Number.isInteger(drawCtx.selected) && drawCtx.selected >= 0 && drawCtx.selected <= 5) {
    return drawCtx.selected;
  }
  return drawCtx.selected === undefined ? wallHammerCell(drawCtx.drawList) : null;
}

/** Draw-context branches: ROP1-B392 hammer first, then ROP1-B290 topmost wall. @param {number} x @param {number} y @param {any} drawCtx @param {any} flags */
function wallDrawnHit(x, y, drawCtx, flags) {
  if (!drawCtx?.drawList) return null;
  // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST over the walls (seq Break[8], frame Break+0x34); port strikes the hammer's own selected cell on an opaque hammer pixel before the B290 wall test.
  if (flags.b392) {
    const hammer = wallHammerHitAt(x, y, drawCtx);
    if (hammer !== null) return hammer;
  }
  if (flags.b290) {
    // Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1]=row*2+col on a fixed 60x48 grid while MiniGame_Render 0x55140..0x551a4 draws six overlapping walls at (96,219) in ORDER_DRAW [1,0,2,3,5,4]; 1554 visible pixels (motions 1-2, 1652 motion 3) lie outside their own cell. Port strikes the topmost drawn wall on an opaque pixel, otherwise grid with B01/B131.
    try {
      const topmost = wallTopmostWallAt(x, y, drawCtx.drawList, drawCtx.images);
      if (topmost !== null && Number.isInteger(topmost) && topmost >= 0 && topmost <= 5) return topmost;
    } catch { /* expected: incomplete draw state falls through to the grid */ }
  }
  return null;
}

/** Native 60x48 grid with the ROP1-B131 gate and ROP1-B01 row clamp. @param {number} x @param {number} y @param {any} flags */
function wallGridHit(x, y, flags) {
  // Approved ROP1-B131 (S14-02, round 14): the APK accepts the extra right column and bottom row (MiniGame_checkTouchRegion 0x52cbc..0x52cf4, x<=origin+w and y<=origin+h on the 120x146 ID0 picture); the port rejects x>=180 and y>=273 so the gate matches the drawn art. B01 still clamps y=271..272.
  const inside = flags.b131
    ? x < WALL_HIT_RIGHT && y < WALL_HIT_BOTTOM
    : x <= WALL_HIT_RIGHT && y <= WALL_HIT_BOTTOM;
  if (x < WALL_HIT_X || y < WALL_HIT_Y || !inside) {
    return null;
  }
  const colRaw = ((x - WALL_HIT_X) / WALL_HIT_W) | 0;
  // Approved ROP1-B01: the APK accepts y=271..273 as out-of-bounds wall cells 6/7; the port clamps to the last row cells 4/5.
  const rowRaw = ((y - WALL_HIT_Y) / WALL_HIT_ROW_H) | 0;
  const col = flags.b131 ? Math.min(1, colRaw) : colRaw;
  const row = flags.b01 ? Math.min(2, rowRaw) : rowRaw;
  return row * 2 + col;
}

/** @param {any} policy @returns {any} */
function wallHitFlags(policy) {
  return {
    b01: policy.isEnabled('ROP1-B01'),
    b131: policy.isEnabled('ROP1-B131'),
    b290: policy.isEnabled('ROP1-B290'),
    b392: policy.isEnabled('ROP1-B392'),
  };
}

/** @param {number} x @param {number} y @param {any} drawCtx @param {any} flags */
function wallHitResult(x, y, drawCtx, flags) {
  const drawn = wallDrawnHit(x, y, drawCtx, flags);
  return drawn !== null ? drawn : wallGridHit(x, y, flags);
}

const WALL_HIT_SITES = Object.freeze([
  Object.freeze(['ROP1-B01', 'b01', 'minigames.wall.hitGridRow']),
  Object.freeze(['ROP1-B131', 'b131', 'minigames.wall.hitGridBounds']),
  Object.freeze(['ROP1-B290', 'b290', 'minigames.wall.hitTopmostWall']),
  Object.freeze(['ROP1-B392', 'b392', 'minigames.wall.hitHammer']),
]);

/**
 * Map one logical-screen point to a wall region. With no draw context this is
 * the native 60x48 grid (col = x/60, row = y/48, index = row*2+col, B01/B131
 * clamps); with a draw context the opaque hammer is tested first, then the
 * topmost opaque wall, then the grid. Optional PatchPolicy replays the native
 * geometry for disabled approved IDs.
 * @param {number} x
 * @param {number} y
 * @param {any} [drawCtx]
 * @param {any} [policy]
 */
export function wallHitFromPoint(x, y, drawCtx = null, policy = null) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const effectivePolicy = /** @type {any} */ (policy ?? drawCtx?.patchPolicy ?? getActivePatchPolicy());
  const flags = wallHitFlags(effectivePolicy);
  const hit = wallHitResult(x, y, drawCtx, flags);
  for (const [id, flag, site] of WALL_HIT_SITES) {
    if (!flags[flag]) continue;
    const nativeHit = wallHitResult(x, y, drawCtx, { ...flags, [flag]: false });
    if (nativeHit !== hit) effectivePolicy.patchFired({ id, site, detail: { x, y, hit } });
  }
  return hit;
}

/** @param {any} bag */
function applyWallDebrisOnHit(bag) {
  const { visual, next, cell, newMotion, anchorPatched, policy } = bag;
  if (newMotion > 3) return;
  if (!visual.debrisActive) {
    next.debrisActive = true;
    next.debrisFrame = 0;
    if (anchorPatched) next.debrisCell = cell;
    return;
  }
  if (!anchorPatched) return;
  if (visual.debrisCell !== cell) {
    policy.patchFired({
      id: 'ROP1-B257',
      site: 'minigames.wall.debrisRetarget',
      detail: { from: visual.debrisCell ?? null, cell },
    });
  }
  next.debrisCell = cell;
}

/**
 * Pure transition for ONE actual hit, including a capped extra hit.
 * `newMotion` is the wall direction AFTER the hit (1..4); `cell` is the
 * struck cell (0..5); `thresholdBreak` is true only for a genuine 14->15
 * transition. Hammer always restarts; debris starts when idle and the new
 * motion still shows a wall, and a hit on another wall during the burst
 * moves only its anchor to the struck cell, keeping its frame counter;
 * shake stores 5 passes only on the threshold break (offsets refresh on
 * the next process pass, never here). Immutable: returns a new object.
 */
/** @param {any} visual @param {any} [options] */
export function wallVisualOnHit(visual, { newMotion, thresholdBreak = false, cell, policy = null, patchPolicy = null } = {}) {
  if (!visual || typeof visual !== 'object') throw new TypeError('wall visual: visual state required');
  if (!Number.isInteger(newMotion) || newMotion < 1 || newMotion > 4) {
    throw new RangeError(`wall visual: newMotion must be 1..4, got ${newMotion}`);
  }
  if (!Number.isInteger(cell) || cell < 0 || cell > 5) {
    throw new RangeError(`wall visual: struck cell must be 0..5, got ${cell}`);
  }
  const effectivePolicy = /** @type {any} */ (policy ?? patchPolicy ?? getActivePatchPolicy());
  const anchorPatched = effectivePolicy.isEnabled('ROP1-B257');
  const next = { ...visual, hammerSeq: 1, hammerFrame: 0 };
  // Approved ROP1-B257 (S13-Y02): MiniGame_KeyProc 0x549d8 starts the chip
  // burst by setting Break[0] only; MiniGame_Render 0x55730 draws it at
  // Break[1] (the cursor cell read at draw time), so the APK moves the chips
  // when the cursor moves. Pack 1 anchors the burst on the wall that was hit
  // and re-anchors it when another wall is struck during the three frames.
  // S13-03: MiniGame_KeyProc 0x549c0..0x549d8 sets Break[0] only when none is active; a running burst keeps its frame counter (Break+0x18) and lasts exactly three Renders (MiniGame_Render 0x55730..0x557dc). A hit during a running burst moves only its anchor; a hit that fully breaks the wall (motion 4) does not move the burst.
  applyWallDebrisOnHit({
    visual, next, cell, newMotion, anchorPatched, policy: effectivePolicy,
  });
  if (thresholdBreak === true) {
    next.shakeRemaining = WALL_SHAKE_PASSES;
  }
  return next;
}

/** Explicit shake arm from a session `shake` effect (same 5-pass store). @param {any} visual */
export function wallVisualOnShake(visual) {
  if (!visual || typeof visual !== 'object') throw new TypeError('wall visual: visual state required');
  return { ...visual, shakeRemaining: WALL_SHAKE_PASSES };
}

/**
 * Native Process shake step BEFORE a draw: decrement remaining first; a
 * decremented 0 clears offsets to zero, otherwise one inclusive [-5,5]
 * sample per axis. `sample` is {x,y} or () => {x,y}; required whenever
 * the decremented value stays above 0 (purity: no hidden randomness).
 * Immutable: returns a new object.
 */
/** @param {any} pair */
function isValidWallShakeSample(pair) {
  if (!pair || !Number.isInteger(pair.x) || !Number.isInteger(pair.y)) return false;
  return pair.x >= -WALL_SHAKE_RANGE && pair.x <= WALL_SHAKE_RANGE
    && pair.y >= -WALL_SHAKE_RANGE && pair.y <= WALL_SHAKE_RANGE;
}

/** @param {any} visual @param {any} sample */
export function wallVisualProcessShake(visual, sample) {
  if (!visual || typeof visual !== 'object') throw new TypeError('wall visual: visual state required');
  if (!Number.isInteger(visual.shakeRemaining) || visual.shakeRemaining < 0) {
    throw new TypeError('wall visual: shakeRemaining must be a non-negative integer');
  }
  if (visual.shakeRemaining === 0) return { ...visual, shakeX: 0, shakeY: 0 };
  const remaining = visual.shakeRemaining - 1;
  if (remaining === 0) {
    return { ...visual, shakeRemaining: 0, shakeX: 0, shakeY: 0 };
  }
  const pair = typeof sample === 'function' ? sample() : sample;
  if (!isValidWallShakeSample(pair)) {
    throw new TypeError('wall visual: shake sample {x,y} integers in [-5,5] required');
  }
  return { ...visual, shakeRemaining: remaining, shakeX: pair.x, shakeY: pair.y };
}

/** Native frame normalization: negative or out-of-range stored draws frame 0. @param {number} stored @param {number} frameCount */
export function wallNormalizeFrame(stored, frameCount) {
  if (!Number.isInteger(frameCount) || frameCount <= 0) return null;
  if (!Number.isInteger(stored) || stored < 0 || stored >= frameCount) return 0;
  return stored;
}

/**
 * Advance debris + hammer AFTER one actual successful paint (native draw
 * order: walls, then debris frame, then hammer frame). Debris clears after
 * its third drawn frame; hammer resets to idle after its third drawn
 * frame; idle hammer stores rendered+1 (normalized to 0 on the next draw).
 * Walls always look up frame 0 and never touch the shared debris frame.
 * Immutable: returns a new object.
 */
/** @param {any} visual */
export function wallVisualAdvanceAfterPaint(visual) {
  if (!visual || typeof visual !== 'object') throw new TypeError('wall visual: visual state required');
  const next = { ...visual };
  if (visual.debrisActive) {
    const rendered = wallNormalizeFrame(visual.debrisFrame, WALL_DEBRIS_FRAMES);
    const stored = (rendered ?? 0) + 1;
    if (stored >= WALL_DEBRIS_FRAMES) {
      next.debrisActive = false;
      next.debrisFrame = 0;
    } else {
      next.debrisFrame = stored;
    }
  }
  const hammerCount = WALL_HAMMER_FRAMES[visual.hammerSeq] ?? 0;
  const rendered = wallNormalizeFrame(visual.hammerFrame, hammerCount);
  if (visual.hammerSeq === 1 && rendered === 2) {
    next.hammerSeq = 0;
    next.hammerFrame = 0;
  } else {
    next.hammerFrame = (rendered ?? 0) + 1;
  }
  return next;
}

/** Debris draw entry for the current frame, honouring the ROP1-B257 anchor. @param {any} bag */
function wallDebrisSprite({ visual, selected, shakeX, shakeY, wallEntry, policy, anchorPatched }) {
  if (!visual.debrisActive) return null;
  const frame = wallNormalizeFrame(visual.debrisFrame, WALL_DEBRIS_FRAMES) ?? 0;
  // Approved ROP1-B257 (S13-Y02): the burst stays on the struck wall; the
  // cursor fallback only covers callers that never reported a hit cell.
  const anchored = anchorPatched && Number.isInteger(visual.debrisCell) && visual.debrisCell >= 0
    && visual.debrisCell <= 5;
  const debrisCell = anchored ? visual.debrisCell : selected;
  if (anchored && debrisCell !== selected) {
    policy.patchFired({
      id: 'ROP1-B257',
      site: 'minigames.wall.debrisAnchor',
      detail: { selected, debrisCell },
    });
  }
  const origin = wallCursorOrigin(debrisCell, shakeX, shakeY);
  return { frame, parts: directionParts(wallEntry, 6, frame, 1), x: origin.x, y: origin.y };
}

/** @param {any} bag */
function validateWallDrawListArgs(bag) {
  const { counters, selected, visual, wallEntry, hammerEntry } = bag;
  if (!Array.isArray(counters) || counters.length !== 6
    || !counters.every((c) => Number.isInteger(c) && c >= 0 && c <= 15)) {
    throw new TypeError('wall visual: counters must be 6x 0..15');
  }
  if (!Number.isInteger(selected) || selected < 0 || selected > 5) {
    throw new RangeError(`wall visual: selected must be 0..5, got ${selected}`);
  }
  if (!visual || typeof visual !== 'object') throw new TypeError('wall visual: visual state required');
  if (!wallEntry || !hammerEntry) throw new TypeError('wall visual: wall + hammer sprite entries required');
}

/**
 * @param {any[]} counters
 * @param {any} wallEntry
 * @param {number} sx
 * @param {number} sy
 */
function buildWallEntries(counters, wallEntry, sx, sy) {
  const walls = [];
  for (const seq of BREAK_ORDER_DRAW) {
    const motion = breakMotion(counters[seq]);
    if (motion >= 4) {
      walls.push({ seq, motion, parts: [], x: WALL_ORIGIN_X + sx, y: WALL_ORIGIN_Y + sy });
      continue;
    }
    walls.push({
      seq,
      motion,
      parts: directionParts(wallEntry, seq, 0, motion),
      x: WALL_ORIGIN_X + sx,
      y: WALL_ORIGIN_Y + sy,
    });
  }
  return walls;
}

/**
 * Ordered pure draw list for one frame (native MiniGame_Render ID0 path):
 * base child2, six wall sequences in ORDER_DRAW (motion 4 draws nothing),
 * active debris (seq6 dir1) at the recorded struck cell, hammer (seq/dir1)
 * at the CURRENT selection cursor — all at shake-offset origins.
 * `wallEntry` is s/_SPR_M_0_00, `hammerEntry` is s/_SPR_M_0_01. Part
 * arrays are borrowed read-only (never copied, never mutated).
 */
/** @param {any} args */
export function buildWallDrawList({ counters, selected, visual, wallEntry, hammerEntry, policy = null, patchPolicy = null }) {
  validateWallDrawListArgs({ counters, selected, visual, wallEntry, hammerEntry });
  const effectivePolicy = /** @type {any} */ (policy ?? patchPolicy ?? getActivePatchPolicy());
  const anchorPatched = effectivePolicy.isEnabled('ROP1-B257');
  const sx = Number.isInteger(visual.shakeX) ? visual.shakeX : 0;
  const sy = Number.isInteger(visual.shakeY) ? visual.shakeY : 0;
  const walls = buildWallEntries(counters, wallEntry, sx, sy);
  const cursor = wallCursorOrigin(selected, sx, sy);
  const debris = wallDebrisSprite({
    visual,
    selected,
    shakeX: sx,
    shakeY: sy,
    wallEntry,
    policy: effectivePolicy,
    anchorPatched,
  });
  const hammerFrame = wallNormalizeFrame(visual.hammerFrame, WALL_HAMMER_FRAMES[visual.hammerSeq] ?? 0) ?? 0;
  const hammer = {
    seq: visual.hammerSeq,
    frame: hammerFrame,
    parts: directionParts(hammerEntry, visual.hammerSeq, visual.hammerFrame, 1),
    x: cursor.x,
    y: cursor.y,
  };
  return {
    base: { x: WALL_BASE_X + sx, y: WALL_BASE_Y + sy },
    walls,
    debris,
    hammer,
    shake: { x: sx, y: sy },
  };
}

/** Count every drawn wall part in a draw list (oracle helper). @param {any} drawList */
export function countWallParts(drawList) {
  if (!drawList || !Array.isArray(drawList.walls)) throw new TypeError('wall visual: draw list required');
  return drawList.walls.reduce(
    (/** @type {number} */ sum, /** @type {any} */ w) => sum + (Array.isArray(w.parts) ? w.parts.length : 0),
    0,
  );
}
