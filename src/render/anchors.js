/** Native anchor arithmetic (GM_CalcAnchor 0x3faa4 / DM_CalcAnchor 0x31df8).
 *
 * The anchor is a bitmask applied to an (x, y) position for a w-by-h image:
 * - horizontal: bit 0x10 subtracts width>>1 (center); otherwise bit 0x20
 *   subtracts the full width (right edge). Neither bit means left edge.
 * - vertical: bit 0x02 subtracts height>>1 (middle); otherwise bit 0x04
 *   subtracts the full height (bottom edge). Neither bit means top edge.
 *
 * Known native anchors: 9 top-left, 0x12 center/center (title background
 * s/RPA via TitleFrame_drawTitleBack 0x5ddc0), 0x14 center-X/bottom-Y
 * (map objects and doors via DM_DrawImage).
 */

export const ANCHOR_TOP_LEFT = 9;
export const ANCHOR_CENTER = 0x12;
export const ANCHOR_BOTTOM_CENTER = 0x14;

/** Apply the native anchor rule; returns [left, top] for the image box. */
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
