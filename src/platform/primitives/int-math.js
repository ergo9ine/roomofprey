// @ts-check
/**
 * Pure integer narrowing and clamping helpers.
 *
 * Zero-dependency, browser-safe scalar primitives shared by the platform
 * layers. Every helper is a total pure function of its numeric inputs:
 * narrowing uses the native bitwise conversions and clamping preserves
 * the plain comparison semantics (a `NaN` bound/input simply falls
 * through the comparisons, exactly as the operators dictate).
 */

/**
 * Narrow to a signed 32-bit integer.
 * @param {number} v
 * @returns {number}
 */
export function i32(v) {
  return v | 0;
}

/**
 * Narrow to an unsigned 32-bit integer.
 * @param {number} v
 * @returns {number}
 */
export function u32(v) {
  return v >>> 0;
}

/**
 * Narrow to a signed 16-bit integer (sign-extended).
 * @param {number} v
 * @returns {number}
 */
export function s16(v) {
  return (v << 16) >> 16;
}

/**
 * Narrow to an unsigned 16-bit integer.
 * @param {number} v
 * @returns {number}
 */
export function u16(v) {
  return v & 0xffff;
}

/**
 * Narrow to a signed 8-bit integer (sign-extended).
 * @param {number} v
 * @returns {number}
 */
export function s8(v) {
  return (v << 24) >> 24;
}

/**
 * Narrow to an unsigned 8-bit integer.
 * @param {number} v
 * @returns {number}
 */
export function u8(v) {
  return v & 0xff;
}

/**
 * Clamp `v` into the inclusive range `[min, max]`.
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Clamp a finite number into `[0, 1]`; non-finite input reads as `0`.
 * @param {number} v
 * @returns {number}
 */
export function clamp01(v) {
  return Number.isFinite(v) ? clamp(v, 0, 1) : 0;
}

/**
 * Coerce `v` through `Number`, truncate toward zero, then clamp.
 * Non-numeric input (`NaN` after coercion) truncates from `0`.
 * @param {unknown} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clampInt(v, min, max) {
  return clamp(Math.trunc(Number(v) || 0), min, max);
}
