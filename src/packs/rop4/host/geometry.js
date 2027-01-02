// @ts-check
/**
 * Pack 4 host geometry: the native `FixedRenderGeometry` projection and the
 * live logical-surface readers used by the pointer bridge.
 *
 * Native basis (shipped v6 `classes.dex` `FixedRenderGeometry` `<init>` codeOff
 * 247340, `touchX` codeOff 247032, `touchY` codeOff 247112 and
 * `MainActivity$GameSurface.{onMeasure,onSurfaceChanged,onTouchEvent}` codeOff
 * 249836, 250000, 247928; v4 `0x3c4b8`):
 *   `scale = min(viewW / logicalW, viewH / logicalH)`
 *   `marginX = (viewW - logicalW * scale) * 0.5`
 *   `marginY = (viewH - logicalH * scale) * 0.5`
 *   `x = clamp(trunc((rawX - marginX) / scale), 0, logicalW - 1)`
 *   `y = clamp(trunc((rawY - marginY) / scale), 0, logicalH - 1)`
 * Letterbox-bar touches clamp to the nearest frame edge pixel.
 */

import { rop4LogicalSize } from './boot.js';

/**
 * Project a viewport pointer point into Pack 4 logical coordinates (`400x240`).
 * @param {{
 *   clientX: any,
 *   clientY: any,
 *   rect: any,
 *   logicalWidth?: number,
 *   logicalHeight?: number,
 * }} point
 * @returns {{ x: number, y: number }}
 */
export function projectRoP4TouchPoint({
  clientX,
  clientY,
  rect,
  logicalWidth = 400,
  logicalHeight = 240,
}) {
  const lw = Math.max(1, Number(logicalWidth) || 400);
  const lh = Math.max(1, Number(logicalHeight) || 240);
  const viewW = Math.max(1, Number(rect?.width) || 0);
  const viewH = Math.max(1, Number(rect?.height) || 0);
  const scale = Math.min(viewW / lw, viewH / lh);
  const marginX = (viewW - lw * scale) * 0.5;
  const marginY = (viewH - lh * scale) * 0.5;
  const rawX = (Number(clientX) || 0) - (Number(rect?.left) || 0);
  const rawY = (Number(clientY) || 0) - (Number(rect?.top) || 0);
  const x = Math.max(0, Math.min(lw - 1, Math.trunc((rawX - marginX) / scale)));
  const y = Math.max(0, Math.min(lh - 1, Math.trunc((rawY - marginY) / scale)));
  return { x, y };
}

/**
 * Live logical halves: the canvas backing store when mounted, else the
 * registry's landscape playfield (`rop4LogicalSize()`, never a baked literal).
 * @param {any} canvas
 * @returns {{ width: number, height: number }}
 */
export function mountLogicalSize4(canvas) {
  const base = rop4LogicalSize();
  const width = Number(canvas?.width) > 0 ? Number(canvas.width) : base.width;
  const height = Number(canvas?.height) > 0 ? Number(canvas.height) : base.height;
  return { width, height };
}

/**
 * Project a DOM pointer event through the live canvas rect and live halves.
 * @param {any} canvas
 * @param {any} event
 * @returns {{ x: number, y: number }}
 */
export function canvasLogicalPoint4(canvas, event) {
  const rect = canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: 0, height: 0 };
  const live = mountLogicalSize4(canvas);
  return projectRoP4TouchPoint({
    clientX: event?.clientX,
    clientY: event?.clientY,
    rect,
    logicalWidth: live.width,
    logicalHeight: live.height,
  });
}
