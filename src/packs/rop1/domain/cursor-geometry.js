// @ts-check
/**
 * Pure Pack-1 cursor collision geometry leaf (`E5` Cycle 1 resolution).
 *
 * Extracted from `src/packs/rop1/presentation/render/native-cursor.js` so `src/packs/rop1/application/player-actions.js`
 * never imports `src/render/` and the `player-actions.js <-> native-cursor.js`
 * circular dependency is eliminated permanently. Zero DOM.
 */

import { getActivePatchPolicy } from '../../../platform/contracts/patch-policy.js';

/** Resolve an explicit policy or the process-wide Pack 1 policy.
 * @param {any} policy @returns {any} */
function resolvePolicy(policy) {
  return policy ?? getActivePatchPolicy();
}

/** Collision-sprite bank for the ordinary examine cursor. */
export const CURSOR_SPRITE_EXAMINE = 'c/_SPR_C_0';
/** Collision-sprite bank for the foot cursor. */
export const CURSOR_SPRITE_FOOT = 'c/_SPR_C_1';

/**
 * Approved ROP1-B342 (S05-03): the APK's item icon is painted at (x,y) anchor 8
 * (Cursor_drawCursor 0x30c0c..0x30c30 -> MI_DrawImage) and measures 13..17 px
 * from p/RMI; the port's hit rect matches that painted rect.
 * p/RMI children [w,h] for item types 0..70, derived from public/assets/manifest.json.
 */
export const ITEM_ICON_SIZES = Object.freeze([
  [13, 13], [13, 13], [9, 15], [14, 12], [14, 14], [15, 15], [15, 15], [13, 16], [14, 14], [15, 15],
  [15, 14], [14, 16], [14, 15], [14, 14], [14, 11], [14, 11], [14, 13], [15, 15], [13, 13], [8, 8],
  [7, 9], [9, 12], [9, 12], [6, 15], [13, 13], [13, 13], [12, 10], [15, 14], [13, 13], [13, 13],
  [14, 14], [11, 14], [14, 14], [11, 14], [13, 13], [14, 14], [13, 14], [12, 14], [13, 13], [14, 14],
  [14, 14], [14, 14], [13, 14], [14, 14], [10, 14], [13, 14], [13, 13], [15, 15], [15, 12], [15, 17],
  [15, 15], [13, 13], [13, 13], [13, 13], [14, 11], [12, 14], [9, 14], [10, 13], [9, 9], [9, 7],
  [9, 14], [9, 14], [9, 14], [9, 8], [9, 8], [9, 8], [9, 8], [9, 14], [9, 14], [13, 13], [13, 13],
]);

/** Current-cursor collision rect offset/size (bytes `fcfc0d0d`). */
export const CURSOR_COLLISION = Object.freeze({ dx: -4, dy: -4, w: 14, h: 14 });

/**
 * `SS_LoadSpriteDataColl (0x5d604)` caches the last present direction-1 A
 * rectangle in each motion, not the currently painted frame or A/B union.
 * The four cached values are signed bytes, including width/height after +1.
 */
export function nativeSequenceCollisionRect(/** @type {any} */ def, /** @type {any} */ x = 0, /** @type {any} */ y = 0, /** @type {any} */ motion = 0) {
  let cached = { x: 0, y: 0, w: 0, h: 0 };
  const signedByte = (/** @type {any} */ value) => (value << 24) >> 24;
  for (const frame of def?.parsed?.sequences?.[motion]?.frames ?? []) {
    const a = frame?.directions?.[0]?.collisionA;
    if (a?.present !== true) continue;
    cached = {
      x: signedByte(a.x),
      y: signedByte(a.y),
      w: signedByte(a.width),
      h: signedByte(a.height),
    };
  }
  return { x: x + cached.x, y: y + cached.y, w: cached.w, h: cached.h };
}

/**
 * World-space collision rectangle. Omitted options retain the legacy path;
 * the ROP1 contact owner supplies the actual cursor bank and motion.
 */
export function cursorCollisionRect(/** @type {any} */ cursor, /** @type {any} */ options = null) {
  if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    throw new TypeError('native-cursor: integer cursor position required');
  }
  const effectivePolicy = resolvePolicy(options?.policy ?? options?.patchPolicy ?? null);
  // Approved ROP1-B342 (S05-03) & ROP1-B340 (S05-01): armed item uses the painted icon rect when iconIndex is valid.
  // Strict-original measures the armed item with the native hand-bank box below.
  if (options?.mode === 'item' && effectivePolicy.isEnabled('ROP1-B342')) {
    const iconIndex = options.iconIndex;
    if (Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length) {
      const size = ITEM_ICON_SIZES[iconIndex];
      return { x: cursor.x, y: cursor.y, w: size[0], h: size[1] };
    }
  }
  if (options) {
    const bank = options.mode === 'foot' ? CURSOR_SPRITE_FOOT : CURSOR_SPRITE_EXAMINE;
    const def = options.spriteDefs instanceof Map ? options.spriteDefs.get(bank) : options.spriteDefs?.[bank];
    return nativeSequenceCollisionRect(def, cursor.x, cursor.y, options.motion ?? 0);
  }
  return {
    x: cursor.x + CURSOR_COLLISION.dx,
    y: cursor.y + CURSOR_COLLISION.dy,
    w: CURSOR_COLLISION.w,
    h: CURSOR_COLLISION.h,
  };
}

/**
 * Native inclusive overlap (`checkCollision 0x2ff8c`). The native compare
 * rejects only an exact zero target extent; `'patched'` (Approved ROP1-B17)
 * also rejects negative widths/heights so a degenerate decoration cannot
 * hide a later examine zone. `strict-original` keeps the signed compare.
 */
/** @param {any} a @param {any} b @returns {any} */
function hasPositiveExtents(a, b) {
  return a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0;
}

/** @param {any} policy @param {any} b @param {any} nativeOverlap */
function fireNegativeExtentPatch(policy, b, nativeOverlap) {
  // A negative target extent only diverges when the native signed compare
  // would have accepted it.
  if (!(nativeOverlap && (b.w < 0 || b.h < 0))) return;
  policy.patchFired({
    id: 'ROP1-B17',
    site: 'cursor-geometry.rectsOverlapInclusive',
    detail: Object.freeze({ w: b.w, h: b.h }),
  });
}

export function rectsOverlapInclusive(/** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ policy = null) {
  if (!a || !b) return false;
  const effectivePolicy = resolvePolicy(policy);
  const nativeOverlap = b.y + b.h >= a.y && b.y <= a.y + a.h
    && b.x + b.w >= a.x && b.x <= a.x + a.w;
  if (effectivePolicy.isEnabled('ROP1-B17')) {
    if (!hasPositiveExtents(a, b)) {
      fireNegativeExtentPatch(effectivePolicy, b, nativeOverlap);
      return false;
    }
    return nativeOverlap;
  }
  if (b.w === 0 || b.h === 0) return false;
  return nativeOverlap;
}
