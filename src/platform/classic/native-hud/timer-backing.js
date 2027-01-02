// @ts-check
/** Timer readout painting and rounded backing rows. */
import { PackError } from '../../primitives/errors.js';
import { getActivePatchPolicy } from '../../contracts/patch-policy.js';
import { HUD_CENTER_BACKING, HUD_CORNER_BACKING_H, HUD_CORNER_BACKING_W, HUD_CORNER_BACKING_Y, HUD_LOGICAL_W, HUD_ROUNDING, HUD_ROUND_TOP_Y, TIMER_CLIP_X, TIMER_COLON_SRCX, TIMER_DIGIT_H, TIMER_DIGIT_W, TIMER_DOT_SRCX, TIMER_STRIP_DIMS, TIMER_STRIP_RECORD, TIMER_Y } from './constants.js';

/**
 * Pure GameFrame_drawTimer 0x3d240 digit split: remaining ms into
 * minutes/seconds/hundredths (divisors 60000/1000/10 at 0x3d2ac..0x3d384;
 * minutes wrap at the native 3600000 branch), returned as the eight
 * (x, srcX) clip pairs in draw order (minute tens/ones, colon, second
 * tens/ones, dot, hundredth tens/ones). Pure over the input for unit tests
 * and the minigame painter seam.
 *
 * `policy` gates the patched overdue clamp: when disabled the native signed
 * decomposition is returned, leaving negative digit crops for the painter to
 * skip (`srcX < 0`).
 * @param {number} remainingMs
 * @param {any} [policy]
 */
export function timerDigitDraws(remainingMs, policy = null) {
  const effectivePolicy = policy ?? getActivePatchPolicy();
  const raw = Number.isFinite(remainingMs) ? Math.trunc(remainingMs) : 0;
  // Approved ROP1-B26 (S09-V01): the APK decomposes signed overdue time before clamping only the fraction, omitting negative digit crops; the port clamps remainingMs to 0 so the final screen displays 00:00.00.
  if (effectivePolicy.isEnabled('ROP1-B26')) {
    if (raw < 0) {
      effectivePolicy.patchFired({
        id: 'ROP1-B26',
        site: 'nativeHud.timerDigitDraws.overdueClamp',
        detail: { remainingMs: raw },
      });
    }
    return timerCells(Math.max(0, raw));
  }
  return timerCells(raw);
}

/**
 * @param {number} ms
 */
function timerCells(ms) {
  const minutes = Math.trunc((ms % 3600000) / 60000);
  const seconds = Math.trunc((ms % 60000) / 1000);
  const hundredths = Math.trunc(Math.max(0, ms % 1000) / 10);
  const cells = [
    Math.trunc(minutes / 10), minutes % 10, 'colon',
    Math.trunc(seconds / 10), seconds % 10, 'dot',
    Math.floor(hundredths / 10), hundredths % 10,
  ];
  return cells.map((/** @type {any} */ cell, /** @type {number} */ index) => ({
    x: TIMER_CLIP_X[index],
    srcX: cell === 'colon' ? TIMER_COLON_SRCX : cell === 'dot' ? TIMER_DOT_SRCX : (cell * TIMER_DIGIT_W) || 0,
  }));
}

/**
 * Paint the GameFrame_drawTimer 0x3d240 countdown (exported seam: PKG-F
 * calls it for minigames). `strip` is the decoded i/_IMG_TN canvas;
 * remainingMs splits per timerDigitDraws. Drawn after the bottom HUD in
 * the native GameFrame map->outer->bottom->timer order, including while
 * paused (0x3d268..0x3d278 draws the frozen limit-elapsed value, which the
 * caller passes in). Synchronous; no asset loads.
 * @param {any} ctx
 * @param {any} strip
 * @param {number} remainingMs
 * @param {any} [policy]
 */
export function paintTimerReadout(ctx, strip, remainingMs, policy = null) {
  if (!ctx || typeof ctx.drawImage !== 'function') throw new TypeError('hud: timer ctx must be a Canvas2D context');
  if (!strip || strip.width !== TIMER_STRIP_DIMS.w || strip.height !== TIMER_STRIP_DIMS.h) {
    throw new PackError('HUD_ERROR', 
      `hud: ${TIMER_STRIP_RECORD} is ${strip?.width}x${strip?.height}, need ${TIMER_STRIP_DIMS.w}x${TIMER_STRIP_DIMS.h}`,
    );
  }
  for (const draw of timerDigitDraws(remainingMs, policy)) {
    // internalGrpCopyFrameBuffer 0x5f144..0x5f15c/0x5f1e8: a negative
    // whole-digit source crop has no intersection with the strip.
    if (draw.srcX < 0) continue;
    ctx.drawImage(strip, draw.srcX, 0, TIMER_DIGIT_W, TIMER_DIGIT_H, draw.x, TIMER_Y, TIMER_DIGIT_W, TIMER_DIGIT_H);
  }
}

/**
 * Rounded-top backing rows for one corner panel. `edge` selects which
 * side the native shave applies to: 'right' (left corner panel: shave
 * the right edge), 'left' (right corner panel: shave the left edge).
 * Returns the five y385..389 rows plus the full y390 rect, in paint
 * order. The center panel does NOT go through here: its exact native
 * bilateral form lives in `centerBackingRows`.
 * @param {any} input
 */
export function backingRows(input) {
  const { x, w, edge } = input;
  if (!Number.isInteger(x) || !Number.isInteger(w) || w <= 0) {
    throw new TypeError('hud: backing x/w must be positive integers');
  }
  if (edge !== 'left' && edge !== 'right') {
    throw new TypeError('hud: backing edge must be left|right');
  }
  const rows = HUD_ROUNDING.map((shave, i) => {
    const width = w - shave;
    const left = edge === 'left' ? x + shave : x;
    return { x: left, y: HUD_ROUND_TOP_Y + i, w: width, h: 1 };
  });
  rows.push({ x, y: HUD_CORNER_BACKING_Y, w, h: HUD_CORNER_BACKING_H });
  return rows;
}

/** Left corner backing: x0..56, shaved at its right edge. */
export function leftBackingRows() {
  return backingRows({ x: 0, w: HUD_CORNER_BACKING_W, edge: 'right' });
}

/** Right corner backing: x183..239, shaved at its left edge (mirror). */
export function rightBackingRows() {
  return backingRows({
    x: HUD_LOGICAL_W - HUD_CORNER_BACKING_W,
    w: HUD_CORNER_BACKING_W,
    edge: 'left',
  });
}

/**
 * Exact native center backing (`GameFrame_drawGameLBack` 0x3cce4..3d08):
 * sb=-2 scales the shave bilaterally, x = 120+shave-26 (= 94+shave),
 * width = 52-2*shave. Rows (99,385,42), (97,386,46), (96,387,48),
 * (95,388,50), (95,389,50), then the full (94,390,52,10) rect.
 */
export function centerBackingRows() {
  const { x, w } = HUD_CENTER_BACKING;
  const rows = HUD_ROUNDING.map((shave, i) => ({
    x: x + shave,
    y: HUD_ROUND_TOP_Y + i,
    w: w - 2 * shave,
    h: 1,
  }));
  rows.push({ x, y: HUD_CORNER_BACKING_Y, w, h: HUD_CORNER_BACKING_H });
  return rows;
}
