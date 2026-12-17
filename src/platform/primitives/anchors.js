// @ts-check
/**
 * Canonical native anchor arithmetic (`GM_CalcAnchor` / `DM_CalcAnchor` &
 * wide-part centred footprint rules, Packs 1–4, Phase 2B `DUP-10`).
 *
 * Pure, browser-global-free primitive.
 */

export const ANCHOR_TOP_LEFT = 9;
export const ANCHOR_CENTER = 0x12;
export const ANCHOR_BOTTOM_CENTER = 0x14;

/**
 * Apply the native anchor bitmask to `(x, y)` for a `width x height` image:
 * - horizontal: `0x10` subtracts `width >> 1` (centre), else `0x20` subtracts `width` (right)
 * - vertical:   `0x02` subtracts `height >> 1` (middle), else `0x04` subtracts `height` (bottom)
 * Returns `[left, top]`.
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number} anchor
 * @returns {[number, number]}
 */
export function applyAnchor(x, y, width, height, anchor) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(anchor)) {
    throw new TypeError('anchor position and flags must be integers');
  }
  if (!Number.isInteger(width) || width < 0 || !Number.isInteger(height) || height < 0) {
    throw new RangeError('image dimensions must be non-negative integers');
  }
  let left = x;
  let top = y;
  if (anchor & 0x10) left -= width >> 1;
  else if (anchor & 0x20) left -= width;
  if (anchor & 0x02) top -= height >> 1;
  else if (anchor & 0x04) top -= height;
  return [left, top];
}

/** @param {any} v @param {string} what @param {string} label @returns {number} */
function needInt(v, what, label) {
  if (!Number.isInteger(v)) {
    throw new TypeError(`${label}: ${what} must be an integer, got ${String(v)}`);
  }
  return Number(v);
}

/**
 * Integer-truncated percentage scaling (`srcPx * scalePct / 100`).
 * @param {number} srcPx
 * @param {number} scalePct
 * @param {string} [label]
 * @returns {number}
 */
export function scaledExtent(srcPx, scalePct, label = 'anchors') {
  needInt(srcPx, 'source extent', label);
  needInt(scalePct, 'scale percent', label);
  if (srcPx < 0) throw new RangeError(`${label}: extent ${srcPx} negative`);
  if (scalePct <= 0) throw new RangeError(`${label}: scale ${scalePct} must be > 0`);
  return Math.trunc((srcPx * scalePct) / 100);
}

/**
 * Post-scale, post-transpose (90/270) wide-part footprint.
 * @param {{ w?: number, h?: number, angle?: number, scaleW?: number, scaleH?: number }} [dims]
 * @param {string} [label]
 * @returns {Readonly<{ footW: number, footH: number, transposed: boolean }>}
 */
export function wideFootprint({ w, h, angle = 0, scaleW = 100, scaleH = 100 } = {}, label = 'anchors') {
  const fitW = needInt(w, 'footprint w', label);
  const fitH = needInt(h, 'footprint h', label);
  needInt(angle, 'angle', label);
  if (fitW < 0 || fitH < 0) throw new RangeError(`${label}: footprint ${fitW}x${fitH} negative`);
  const footW = scaleW === 100 ? fitW : scaledExtent(fitW, scaleW, label);
  const footH = scaleH === 100 ? fitH : scaledExtent(fitH, scaleH, label);
  const transposed = angle === 90 || angle === 270;
  return Object.freeze({
    footW: transposed ? footH : footW,
    footH: transposed ? footW : footH,
    transposed,
  });
}

/**
 * Centred (`0x12`) drawn box `{ x, y, w, h, anchor }` for a wide sprite part.
 * @param {number} x
 * @param {number} y
 * @param {{ w?: number, h?: number, angle?: number, scaleW?: number, scaleH?: number }} [dims]
 * @param {string} [label]
 * @returns {Readonly<{ x: number, y: number, w: number, h: number, anchor: number }>}
 */
export function wideCenteredBox(x, y, dims = {}, label = 'anchors') {
  needInt(x, 'anchor x', label);
  needInt(y, 'anchor y', label);
  const foot = wideFootprint(dims, label);
  return Object.freeze({
    x: x - (foot.footW >> 1),
    y: y - (foot.footH >> 1),
    w: foot.footW,
    h: foot.footH,
    anchor: ANCHOR_CENTER,
  });
}
