// @ts-check
/** Frame-to-logical coordinate adapter and Pack 1 pointer-click detection. */
import {
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../../domain/minigames/wall.js';

/**
 * Frame point adapter: Pack1 native coordinates truncate+clamp to the logical
 * 240x400 surface. The helper pair stays self-contained so the Pack1 slate
 * audit can extract and execute it in isolation.
 */
/**
 * @param {any} frame
 * @param {any} pack1NativeTouchCoordinates
 * @returns {any}
 */
export function createFramePointAdapter(frame, pack1NativeTouchCoordinates) {
  /**
   * @param {any} value
   * @param {any} extent
   * @returns {any}
   */
  function nativeLogicalCoordinate(value, extent) {
    if (!pack1NativeTouchCoordinates) return value;
    return Math.max(0, Math.min(extent - 1, Math.trunc(value)));
  }
  /**
   * @param {any} event
   * @returns {any}
   */
  function pointFromFrameEvent(event) {
    if (pack1NativeTouchCoordinates && event?.rop1GuestPoint) return event.rop1GuestPoint;
    const rect = (typeof frame.getBoundingClientRect === 'function')
      ? frame.getBoundingClientRect()
      : null;
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    if (typeof event?.clientX !== 'number' || typeof event?.clientY !== 'number') return null;
    const adapter = pack1NativeTouchCoordinates
      ? (frame.rop1DisplayPoint ?? frame.ownerDocument?.querySelector?.('#game')?.rop1DisplayPoint)
      : null;
    if (adapter) return adapter(event);
    const x = ((event.clientX - rect.left) * WALL_LOGICAL_W) / rect.width;
    const y = ((event.clientY - rect.top) * WALL_LOGICAL_H) / rect.height;
    return {
      x: nativeLogicalCoordinate(x, WALL_LOGICAL_W),
      y: nativeLogicalCoordinate(y, WALL_LOGICAL_H),
    };
  }
  return { pointFromFrameEvent, nativeLogicalCoordinate };
}

/** Pointer-generated click guard for the Pack 1 native modes. */
/**
 * @param {any} rt
 * @param {any} event
 * @returns {any}
 */
export function isPack1PointerClick(rt, event) {
  // Pointer-generated clicks have a non-zero click count or PointerEvent
  // type; keyboard and assistive activation clicks have detail 0.
  const pointerClick = rt.pack1NativeTouchCoordinates
    && (event?.detail > 0 || Boolean(event?.pointerType));
  if (!pointerClick) return false;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
  return true;
}
