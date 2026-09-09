import { logicalPointForEvent } from './native-overlay-scale.js';

/** Pack1 PointPress delivery. The document capture gate admits gestures first.
 * MainFrame_ElementPointXY 0x4df7c installs a press callback and NullPoint UP;
 * browser compatibility clicks must never deliver that same press again. */
export function createNativeMenuPress(stage, onPoint, { isSuspended = () => false, onActivate = null, pointForEvent = null } = {}) {
  let pointerId = null;
  return {
    down(event) {
      if (isSuspended() || event.button > 0) return;
      // Pack1 supplies the active host adapter (DEX touchX/Y0x3c4f8/0x3c548).
      const point = pointForEvent ? pointForEvent(event) : logicalPointForEvent(event, stage);
      if (!point) return;
      pointerId = event.pointerId ?? 1;
      onActivate?.(event);
      onPoint(point.x, point.y);
    },
    swallowClick(event) {
      if (!(event?.detail >= 1)) return false;
      if (event.pointerId === undefined || event.pointerId === pointerId) pointerId = null;
      event.preventDefault?.();
      event.stopPropagation?.();
      return true;
    },
  };
}
