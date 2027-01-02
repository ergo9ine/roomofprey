// @ts-check
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';

export const LOGICAL_WIDTH = 240;

export const LOGICAL_HEIGHT = 400;

/** Resolve an explicit policy or the process-wide Pack 1 policy. */
export function resolvePatchPolicy(/** @type {any} */ policy = null) {
  return policy ?? getActivePatchPolicy();
}

/** Display-aware cancel zone (native words: W - 52, H - 32, 50, 30). */
export function cancelZoneOf(/** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: lcdW - 52, y: lcdH - 32, w: 50, h: 30 });
}

/** Display-aware cancel glyph (native words: c/RPT1[9] at (W, H) anchor 0x24). */
export function cancelGlyphOf(/** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x: lcdW, y: lcdH, anchor: 0x24, image: 'c/RPT1', child: 9 });
}

/** Common native cancel zone + glyph (c/RPT1[9] at (240,400) anchor 0x24). */
export const CANCEL_ZONE = cancelZoneOf(LOGICAL_WIDTH, LOGICAL_HEIGHT);

export const CANCEL_GLYPH = cancelGlyphOf(LOGICAL_WIDTH, LOGICAL_HEIGHT);

/** Lower description frame shared by character/keyword leaves. */
export const DSCR_FRAME = Object.freeze({ x: 1, y: 323, w: 238, h: 57 });

export const DSCR_TEXT = Object.freeze({ x: 11, y: 332, w: 218 });

/** Shared keyword/ending detail overlay geometry (title grid reuses it). */
export const DETAIL_FRAME = Object.freeze({ x: 10, y: 10, w: 220, h: 304 });

export const DETAIL_BODY = Object.freeze({ x: 29, y: 29, w: 177 });

export const COLOR_CHAR_NORMAL = Object.freeze({ r: 65, g: 65, b: 65 });

export const COLOR_CHAR_STATE2 = Object.freeze({ r: 206, g: 52, b: 33 });

export const COLOR_SELECTED_VALUE = Object.freeze({ r: 214, g: 49, b: 25 });

export const COLOR_UNSELECTED = Object.freeze({ r: 74, g: 74, b: 74 });

export const COLOR_CATEGORY_RED = Object.freeze({ r: 255, g: 0, b: 0 });

export const COLOR_CATEGORY_DIM = Object.freeze({ r: 100, g: 100, b: 100 });

export const COLOR_FOOTER_HINT = Object.freeze({ r: 255, g: 77, b: 56 });

export const COLOR_SCROLLBAR_TRACK = Object.freeze({ r: 255, g: 255, b: 255 });

export const COLOR_SCROLLBAR_THUMB = Object.freeze({ r: 80, g: 80, b: 80 });

export const COLOR_ARROW_DIM = Object.freeze({ r: 75, g: 75, b: 75 });

export const COLOR_HELP_BODY = Object.freeze({ r: 75, g: 75, b: 75 });

export const COLOR_HELP_GREEN_BODY = Object.freeze({ r: 247, g: 244, b: 206 });

// ---------------------------------------------------------------------------
// Shared point + arrow/scrollbar primitives (section 6)
// ---------------------------------------------------------------------------

/**
 * Native MainFrame_isPointInZone 0x4db3c accepts start <= p <= start+length.
 * Approved ROP1-B136 (S08-01): the port uses strict upper bounds
 * (start <= p < start + length) so menu zones match their drawn art.
 */

export function pointInRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect) {
  if (!rect || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** True when (x,y) hits the common native cancel zone. */
export function isCancelTouch(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  return pointInRect(x, y, cancelZoneOf(lcdW, lcdH));
}

/**
 * Native drawArrow 0x3a978 inclusive line set. Fork k=0..2, j=0..2.
 * Returns 9 frozen {x1,y1,x2,y2} segments for directions 1..4.
 */

export function arrowLines(/** @type {any} */ direction, /** @type {any} */ x, /** @type {any} */ y) {
  if (![1, 2, 3, 4].includes(direction)) throw new RangeError(`secondary-menu: bad arrow ${String(direction)}`);
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new TypeError('secondary-menu: arrow x/y must be integers');
  const out = [];
  for (let k = 0; k <= 2; k++) {
    for (let j = 0; j <= 2; j++) {
      if (direction === 1) out.push(Object.freeze({ x1: x - k, y1: y + 2 * k + j, x2: x + k, y2: y + 2 * k + j }));
      else if (direction === 2) out.push(Object.freeze({ x1: x - k, y1: y - 2 * k + j, x2: x + k, y2: y - 2 * k + j }));
      else if (direction === 3) out.push(Object.freeze({ x1: x + 2 * k + j, y1: y - k, x2: x + 2 * k + j, y2: y + k }));
      else out.push(Object.freeze({ x1: x - 2 * k + j, y1: y - k, x2: x - 2 * k + j, y2: y + k }));
    }
  }
  return Object.freeze(out);
}

/**
 * Native drawScrollBar 0x3aab8 plan (one-based currentPage).
 * step = floor(length/totalPages); track white 3xlength at (x+1,y+7);
 * thumb RGB80 at (x+1,y+7+step*(page-1)) size 3xstep; arrows RGB75
 * up (1,x+2,y-3), down (2,x+2,y+15+length).
 */

export function scrollBarPlan(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ totalPages, /** @type {any} */ currentPage, /** @type {any} */ length) {
  if (![x, y, totalPages, currentPage, length].every(Number.isInteger)) {
    throw new TypeError('secondary-menu: scrollbar args must be integers');
  }
  if (totalPages < 1 || currentPage < 1 || currentPage > totalPages || length < 1) {
    throw new RangeError('secondary-menu: bad scrollbar page/length');
  }
  const step = Math.floor(length / totalPages);
  return Object.freeze({
    x, y, totalPages, currentPage, length, step,
    track: Object.freeze({ x: x + 1, y: y + 7, w: 3, h: length }),
    thumb: Object.freeze({ x: x + 1, y: y + 7 + step * (currentPage - 1), w: 3, h: step }),
    upArrow: Object.freeze({ direction: 1, x: x + 2, y: y - 3 }),
    downArrow: Object.freeze({ direction: 2, x: x + 2, y: y + 15 + length }),
  });
}

/**
 * Native MainFrame_checkScrollBar 0x4de3c halves: half=trunc(length/2);
 * top (x-10,y-10,35,half+10) -> 'up'; bottom (x-10,y+half,35,half+10)
 * -> 'down'. Approved ROP1-B136 (S08-01): strict upper bounds make the
 * shared boundary belong to the bottom half. Null otherwise.
 *
 * Approved ROP1-B210 (S05-T03): the APK's bottom half ends at y+half+half+10
 * but drawScrollBar 0x3aab8 paints its direction-2 arrow with drawArrow
 * 0x3aa30 as a 5x7 box from (x+2-2, drawY+length+11) to (x+2+2,
 * drawY+length+17); every painted pixel of the down arrow was inert. The
 * port extends the lower half down to that last painted row (the union of
 * the native half and the drawn arrow; the 35px width and the upper half are
 * unchanged). Help passes its hit origin one pixel above the drawing origin,
 * so drawY carries the drawn scrollbar y.
 */

export function scrollBarHit(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ length, /** @type {any} */ px, /** @type {any} */ ...rest) {
  const py = rest[0];
  const drawY = rest[1] === undefined ? null : rest[1];
  if (![x, y, length, px, py].every(Number.isFinite)) throw new TypeError('secondary-menu: scrollbar hit needs numbers');
  if (drawY !== null && !Number.isFinite(drawY)) throw new TypeError('secondary-menu: scrollbar draw origin needs a number');
  const half = Math.trunc(length / 2);
  if (pointInRect(px, py, { x: x - 10, y: y - 10, w: 35, h: half + 10 })) return 'up';
  // Approved ROP1-B210 (S05-T03) is Pack 1 only: a non-null drawY asks for the
  // drawn-arrow union; null keeps the native (x-10,y+half,35,half+10) half.
  const bottom = drawY === null ? y + half + (half + 10) : Math.max(y + half + (half + 10), drawY + length + 18);
  if (pointInRect(px, py, { x: x - 10, y: y + half, w: 35, h: bottom - (y + half) })) return 'down';
  return null;
}
