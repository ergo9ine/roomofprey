// @ts-check
/**
 * Faithful native opcode-27 background inversion (pure; no DOM, no canvas).
 *
 * Native evidence: `.analysis/opencode/linked-text-color-native-contract.md`
 * (mode 0x13 via `Map_setMapInvertColor` 0x4efa4 ->
 * `DM_ConvertImageRGB(currentBackground, 0x13, 255,255,255,255)` ->
 * `DM_ProcMixRGB` 0x31e5c branch 0x31ef0..0x31f00: `M = C XOR T` with
 * `T = (255,255,255)`), applied per RGB565 pixel on the CURRENT background
 * framebuffer only, accumulating in place. Fresh map load and
 * `Map_changeMapImg` (condition 4 / opcode 26) supply a newly loaded
 * background and reset the history.
 *
 * Exact packed operation per call:
 *   invert565(p) = p            if p in {0xF81F, 0xFFF7, 0xF901}
 *                  p XOR 0xFFFF otherwise
 *
 * Channel expansion/packing (bit-aligned, NOT normalized to 255):
 *   C_R = (p >> 8) & 0xF8;  C_G = (p >> 3) & 0xFC;  C_B = (p << 3) & 0xF8
 *   pack(R,G,B) = ((R & 0xF8) << 8) | ((G & 0xFC) << 3) | ((B & 0xF8) >> 3)
 *
 * Expand the current quantized pixel for EVERY operation and quantize back
 * after that operation (sequential RGB565 quantization). A persistent
 * boolean toggle is NOT faithful: 0008->FFF7->FFF7, 06FE->F901->F901,
 * 07E0->F81F->F81F (second inversion does not restore).
 *
 * Browser-safe: integers and typed arrays only.
 */

/** Protected current-pixel colors preserved by the native 2-byte path. */
export const PROTECTED_565 = Object.freeze([0xf81f, 0xfff7, 0xf901]);

const PROTECTED_SET = new Set(PROTECTED_565);

/**
 * Validate an inversion operation count (exact ops sufficient to replay).
 * @param {number} count
 * @returns {number}
 */
export function validateInvertCount(count) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`background: invertCount must be an integer >= 0, got ${count}`);
  }
  return count;
}

/**
 * One native inversion of a single RGB565 pixel.
 * @param {number} p
 * @returns {number}
 */
export function invert565(p) {
  if (!Number.isInteger(p) || p < 0 || p > 0xffff) {
    throw new RangeError(`background: pixel must be u16, got ${p}`);
  }
  const v = p & 0xffff;
  if (PROTECTED_SET.has(v)) return v;
  return (v ^ 0xffff) & 0xffff;
}

/**
 * Sequential native inversion applied `count` times (quantized each op).
 * @param {number} p
 * @param {number} count
 * @returns {number}
 */
export function applyInvertCount(p, count) {
  validateInvertCount(count);
  if (!Number.isInteger(p) || p < 0 || p > 0xffff) {
    throw new RangeError(`background: pixel must be u16, got ${p}`);
  }
  let v = p & 0xffff;
  for (let i = 0; i < count; i++) {
    if (PROTECTED_SET.has(v)) return v;
    v = (v ^ 0xffff) & 0xffff;
  }
  return v;
}

/**
 * Native RGB565 pack from 8-bit channels (masks only; no normalization).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function pack565(r, g, b) {
  for (const [v, label] of /** @type {any[]} */ ([[r, 'r'], [g, 'g'], [b, 'b']])) {
    if (!Number.isInteger(v) || v < 0 || v > 255) {
      throw new RangeError(`background: channel ${label} must be u8, got ${v}`);
    }
  }
  return (((r & 0xf8) << 8) | ((g & 0xfc) << 3) | ((b & 0xf8) >> 3)) & 0xffff;
}

/**
 * Native expansion of an RGB565 pixel to bit-aligned 8-bit channels.
 * @param {number} p
 * @returns {{r:number,g:number,b:number}}
 */
export function expand565(p) {
  if (!Number.isInteger(p) || p < 0 || p > 0xffff) {
    throw new RangeError(`background: pixel must be u16, got ${p}`);
  }
  const v = p & 0xffff;
  return { r: (v >> 8) & 0xf8, g: (v >> 3) & 0xfc, b: (v << 3) & 0xf8 };
}

/**
 * Quantize 8-bit RGB to its current RGB565 pixel (source -> native buffer).
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function rgbaTo565(r, g, b) {
  return pack565(r, g, b);
}

/**
 * Derive inverted RGBA bytes from a source RGBA array WITHOUT mutating the
 * input. `src` is a Uint8ClampedArray (or array-like) of 4*N bytes; returns
 * a new Uint8ClampedArray. Each operation quantizes through RGB565, so
 * `count` operations run sequentially per pixel (protected emergence is
 * preserved). Alpha bytes are copied unchanged; backgrounds carry no
 * transparency semantics here.
 * @param {any} src
 * @param {number} count
 * @returns {Uint8ClampedArray}
 */
export function deriveInvertedRgba(src, count) {
  validateInvertCount(count);
  if (src === null || typeof src !== 'object' || typeof src.length !== 'number') {
    throw new TypeError('background: src must be an RGBA array-like');
  }
  if (src.length % 4 !== 0) {
    throw new RangeError('background: src length must be a multiple of 4');
  }
  const out = new Uint8ClampedArray(src.length);
  if (count === 0) {
    out.set(src);
    return out;
  }
  for (let i = 0; i < src.length; i += 4) {
    let p = pack565(src[i], src[i + 1], src[i + 2]);
    for (let k = 0; k < count; k++) {
      if (PROTECTED_SET.has(p)) break;
      p = (p ^ 0xffff) & 0xffff;
    }
    const e = expand565(p);
    out[i] = e.r;
    out[i + 1] = e.g;
    out[i + 2] = e.b;
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Snapshot -> scene background inversion fields (shared by the host app and
 * tests so the plumbing stays single-sourced). Reads the exact cumulative
 * count; falls back to the legacy boolean for old snapshots (true == 1 op).
 * @param {any} snap
 * @returns {number}
 */
export function invertCountForSnapshot(snap) {
  if (snap === null || typeof snap !== 'object') return 0;
  const raw = snap.bgInvertCount;
  if (raw !== undefined && raw !== null) {
    validateInvertCount(raw);
    return raw;
  }
  return snap.mapInverted === true ? 1 : 0;
}
