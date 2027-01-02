// @ts-check
/**
 * Bounded native ID4/5/6 three-digit lock visual model (pure, browser-safe).
 *
 * Native contract (minigame1-native-visual-disassembly.txt):
 * - MiniGame_Render lock path 0x54e70..0x54f70: MI_DrawImage(i/_IMG_M_4
 *   child0 120x146) at (60,127); digits drawn as child digit+3 (12x21
 *   glyphs) at (60+LOCK_X[i], 127+51) with LOCK_X=[40,56,72] (VA 0x6e67c);
 *   arrow indicators child1 at (60+LOCK_X[sel],127+40) and child2 at
 *   (60+LOCK_X[sel],127+76).
 * - Touch (MiniGame_checkTouchPoint 0x530f8..0x53178, 0x5344c..0x5354c,
 *   0x535d4..0x53648, 0x5375c..0x53828): digit columns
 *   (baseX+41+15i, baseY+51, 12x21) select; (baseX+41+15*sel, baseY+40,
 *   12x15) = up (+1 mod 10) and (..., baseY+77, 12x15) = down (+9 mod 10);
 *   (baseX+46, baseY+116, 33x14) = confirm (KeyPressed -5).
 * - Hold-repeat: MiniGame_Render 0x54f74..0x54ffc — while the touch is
 *   held >1000ms (MC_knlCurrentTime) a counter runs and every 4th frame
 *   calls MiniGame_Lock_ReleaseTouch 0x52b38 which repeats the +1/+9
 *   mod 10 change.
 *
 * Rules (digits, selection, answer check) stay in session.js.
 */

import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/** Logical picture base (native centered 120x146 at (60,127)). */
export const LOCK_BASE_X = 60;
export const LOCK_BASE_Y = 127;

/** Native glyph column offsets LOCK_X=[40,56,72] (VA 0x6e67c). */
export const LOCK_X = Object.freeze([40, 56, 72]);
export const LOCK_GLYPH_Y = 51;
export const LOCK_GLYPH_W = 12;
export const LOCK_GLYPH_H = 21;

/** Native touch geometry (derived from the checkTouchPoint branch above). */
// Approved ROP1-B47 (S14-07): the APK starts digit touch at baseX+41 leaving the leftmost pixel unclickable; the port aligns digit touch with LOCK_X.
// Approved ROP1-B101 (S14-01, round 9): the APK offsets lock arrow touch rects to baseX+41+15*sel and down y=baseY+77; the port aligns up/down arrow touch rects with LOCK_X and painted down y=baseY+76.
export const LOCK_TOUCH_DX = 41;
export const LOCK_TOUCH_STEP = 15;
export const LOCK_TOUCH_UP_Y = 40;
export const LOCK_TOUCH_UP_H = 15;
export const LOCK_TOUCH_DOWN_Y = 76;
export const LOCK_TOUCH_DOWN_H = 15;

/** Native confirm zone (baseX+46, baseY+116, 33x14). */
export const LOCK_CONFIRM = Object.freeze({ x: 106, y: 243, w: 33, h: 14 });

// Native down-arrow touch row behind ROP1-B101 (baseY+77 vs the painted baseY+76).
const LOCK_NATIVE_DOWN_Y = LOCK_TOUCH_DOWN_Y + 1;

/** Hold-repeat: first repeat after 1000ms, then every 4th paint. */
export const LOCK_HOLD_MS = 1000;
export const LOCK_REPEAT_EVERY = 4;

export const LOCK_RECORD = 'i/_IMG_M_4';
export const LOCK_BASE_CHILD = 0;
export const LOCK_UP_CHILD = 1;
export const LOCK_DOWN_CHILD = 2;

/** Glyph top-left for digit column i (drawn at 60+LOCK_X[i], 127+51). @param {number} index */
export function lockGlyphOrigin(index) {
  if (!Number.isInteger(index) || index < 0 || index > 2) {
    throw new RangeError(`lock visual: index must be 0..2, got ${index}`);
  }
  return { x: LOCK_BASE_X + LOCK_X[index], y: LOCK_BASE_Y + LOCK_GLYPH_Y };
}

/** Indicator top-left for the current selection (child1 up / child2 down). @param {number} selected */
export function lockIndicatorOrigins(selected) {
  if (!Number.isInteger(selected) || selected < 0 || selected > 2) {
    throw new RangeError(`lock visual: selected must be 0..2, got ${selected}`);
  }
  return {
    up: { x: LOCK_BASE_X + LOCK_X[selected], y: LOCK_BASE_Y + 40 },
    down: { x: LOCK_BASE_X + LOCK_X[selected], y: LOCK_BASE_Y + 76 },
  };
}

/** Native digit touch rect (ROP1-B47 disabled): baseX+41+15i, baseY+51, 12x21. @param {number} index @param {boolean} nativeGeometry */
function lockDigitRectFor(index, nativeGeometry) {
  return {
    x: LOCK_BASE_X + (nativeGeometry ? LOCK_TOUCH_DX + LOCK_TOUCH_STEP * index : LOCK_X[index]),
    y: LOCK_BASE_Y + LOCK_GLYPH_Y,
    w: LOCK_GLYPH_W,
    h: LOCK_GLYPH_H,
  };
}

/** Touch rect of digit column i (12x21 at baseX+LOCK_X[i], baseY+51). @param {number} index @param {any} [policy] */
export function lockDigitRect(index, policy = null) {
  if (!Number.isInteger(index) || index < 0 || index > 2) {
    throw new RangeError(`lock visual: index must be 0..2, got ${index}`);
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  return lockDigitRectFor(index, !effectivePolicy.isEnabled('ROP1-B47'));
}

/** Native arrow touch rects (ROP1-B101 disabled): baseX+41+15*sel, up baseY+40, down baseY+77. @param {number} selected @param {boolean} nativeGeometry */
function lockArrowRectsFor(selected, nativeGeometry) {
  const x = LOCK_BASE_X + (nativeGeometry
    ? LOCK_TOUCH_DX + LOCK_TOUCH_STEP * selected
    : LOCK_X[selected]);
  return {
    up: { x, y: LOCK_BASE_Y + LOCK_TOUCH_UP_Y, w: LOCK_GLYPH_W, h: LOCK_TOUCH_UP_H },
    down: {
      x,
      y: LOCK_BASE_Y + (nativeGeometry ? LOCK_NATIVE_DOWN_Y : LOCK_TOUCH_DOWN_Y),
      w: LOCK_GLYPH_W,
      h: LOCK_TOUCH_DOWN_H,
    },
  };
}

/** Touch rect of the up/down arrows for the current selection. @param {number} selected @param {any} [policy] */
export function lockArrowRects(selected, policy = null) {
  if (!Number.isInteger(selected) || selected < 0 || selected > 2) {
    throw new RangeError(`lock visual: selected must be 0..2, got ${selected}`);
  }
  // Approved ROP1-B101 (S14-01, round 9): the APK offsets lock arrow touch rects to baseX+41+15*sel and down y=baseY+77; the port aligns up/down arrow touch rects with LOCK_X and painted down y=baseY+76.
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  return lockArrowRectsFor(selected, !effectivePolicy.isEnabled('ROP1-B101'));
}

/** @param {number} x @param {number} y @param {any} r @param {boolean} inclusive */
function inRect(x, y, r, inclusive) {
  // Approved ROP1-B131 (S14-02, round 14): the APK uses inclusive upper bounds (MainFrame_isPointInZone 0x4db3c); the port compares with strict upper bounds (x < r.x + r.w, y < r.y + r.h) so zones match their drawn art.
  if (inclusive) return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** @param {any} policy @returns {any} */
function lockHitFlags(policy) {
  return {
    b47: policy.isEnabled('ROP1-B47'),
    b101: policy.isEnabled('ROP1-B101'),
    b131: policy.isEnabled('ROP1-B131'),
  };
}

/** @param {number} x @param {number} y @param {number} selected @param {any} flags */
function computeLockHit(x, y, selected, flags) {
  const inclusive = !flags.b131;
  const digitNative = !flags.b47;
  // Shared ID4/5/6 native branch checks all digit columns before arrows
  // (0x53150/0x53470/0x53520 -> return; up is only later at 0x53610).
  // Inclusive digit/up rectangles overlap at y=178..182.
  for (let i = 0; i < 3; i += 1) {
    if (inRect(x, y, lockDigitRectFor(i, digitNative), inclusive)) return { kind: 'digit', index: i };
  }
  const arrows = lockArrowRectsFor(selected, !flags.b101);
  if (inRect(x, y, arrows.up, inclusive)) return { kind: 'up', index: selected, dir: 'up' };
  if (inRect(x, y, arrows.down, inclusive)) return { kind: 'down', index: selected, dir: 'down' };
  if (inRect(x, y, LOCK_CONFIRM, inclusive)) return { kind: 'confirm' };
  return null;
}

/** @param {any} hit */
function lockHitKey(hit) {
  if (hit === null) return '';
  return [hit.kind, hit.index ?? '', hit.dir ?? ''].join(':');
}

const LOCK_HIT_SITES = Object.freeze([
  Object.freeze(['ROP1-B47', 'b47', 'minigames.lock.digitTouch']),
  Object.freeze(['ROP1-B101', 'b101', 'minigames.lock.arrowTouch']),
  Object.freeze(['ROP1-B131', 'b131', 'minigames.lock.hitBounds']),
]);

/**
 * Map one logical-screen point to a lock action (native touch zones):
 * digit-column select, up/down arrows of the current selection, or the
 * 33x14 confirm zone. Returns null outside all zones. Optional PatchPolicy
 * replays the native touch geometry for disabled approved IDs.
 * @param {number} x
 * @param {number} y
 * @param {number} selected
 * @param {any} [policy]
 */
export function lockHitFromPoint(x, y, selected, policy = null) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (!Number.isInteger(selected) || selected < 0 || selected > 2) {
    throw new RangeError(`lock visual: selected must be 0..2, got ${selected}`);
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  const flags = lockHitFlags(effectivePolicy);
  const hit = computeLockHit(x, y, selected, flags);
  const key = lockHitKey(hit);
  for (const [id, flag, site] of LOCK_HIT_SITES) {
    if (!flags[flag]) continue;
    if (lockHitKey(computeLockHit(x, y, selected, { ...flags, [flag]: false })) !== key) {
      effectivePolicy.patchFired({ id, site, detail: { x, y, selected, hit } });
    }
  }
  return hit;
}

/**
 * Hold-repeat predicate (native 0x54f74..0x54ffc): while an arrow touch
 * is held longer than 1000ms, every 4th paint repeats the digit change.
 * `paints` counts paints since the hold started (1-based).
 * @param {any} args
 */
export function lockShouldRepeat({ heldMs, paints }) {
  if (typeof heldMs !== 'number' || !Number.isFinite(heldMs)) return false;
  if (!Number.isInteger(paints) || paints <= 0) return false;
  return heldMs > LOCK_HOLD_MS && paints % LOCK_REPEAT_EVERY === 0;
}

/**
 * Ordered pure draw list for one lock frame (native 0x54e70..0x54f70):
 * base child0, glyph children digit+3 at (100/116/132,178), indicators
 * child1/child2 at the selected column (up 167 / down 203).
 */
/** @param {any} args */
export function buildLockDrawList({ digits, selectedDigit }) {
  if (!Array.isArray(digits) || digits.length !== 3
    || !digits.every((d) => Number.isInteger(d) && d >= 0 && d <= 9)) {
    throw new TypeError('lock visual: digits must be 3x 0..9');
  }
  if (!Number.isInteger(selectedDigit) || selectedDigit < 0 || selectedDigit > 2) {
    throw new RangeError(`lock visual: selectedDigit must be 0..2, got ${selectedDigit}`);
  }
  const glyphs = digits.map((d, i) => {
    const origin = lockGlyphOrigin(i);
    return { index: i, digit: d, asset: LOCK_RECORD, child: d + 3, x: origin.x, y: origin.y };
  });
  const indicators = lockIndicatorOrigins(selectedDigit);
  return {
    base: { asset: LOCK_RECORD, child: LOCK_BASE_CHILD, x: LOCK_BASE_X, y: LOCK_BASE_Y },
    glyphs,
    up: { asset: LOCK_RECORD, child: LOCK_UP_CHILD, x: indicators.up.x, y: indicators.up.y },
    down: { asset: LOCK_RECORD, child: LOCK_DOWN_CHILD, x: indicators.down.x, y: indicators.down.y },
  };
}
