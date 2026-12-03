/** Native anchor arithmetic thin entry over `src/platform/primitives/anchors.js`.
 *  Kept only for off-limits `src/game/rop{2,3}/boot.js` until Phase 2C cutover. */
import {
  ANCHOR_BOTTOM_CENTER as PLATFORM_ANCHOR_BOTTOM_CENTER,
  ANCHOR_CENTER as PLATFORM_ANCHOR_CENTER,
  ANCHOR_TOP_LEFT as PLATFORM_ANCHOR_TOP_LEFT,
  applyAnchor as platformApplyAnchor,
} from '../platform/primitives/anchors.js';

export const ANCHOR_TOP_LEFT = PLATFORM_ANCHOR_TOP_LEFT;
export const ANCHOR_CENTER = PLATFORM_ANCHOR_CENTER;
export const ANCHOR_BOTTOM_CENTER = PLATFORM_ANCHOR_BOTTOM_CENTER;

export function applyAnchor(x, y, width, height, anchor) {
  return platformApplyAnchor(x, y, width, height, anchor);
}
