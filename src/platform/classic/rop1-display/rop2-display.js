// @ts-check
/** Pack-2 display geometry, touch point and attach. */
import { f } from './float32.js';
import { attachDisplay } from './display-layout.js';

const rop2Layouts = new WeakMap();

/**
 * @param {any} width
 * @param {any} height
 * @returns {any}
 */
export function rop2DisplayGeometry(width, height) {
  const scale = Math.min(f(f(width) / 240), f(f(height) / 400));
  const scaledW = f(240 * scale), scaledH = f(400 * scale);
  // ORIGINAL-BUG P2-S22-03: NativeBridge 0x1a9eb8/0x1a9ec0 truncates draw offsets to integer pixels while Java retains float margins
  const drawX = Math.max(0, Math.trunc(f(f(f(width) - 240 * scale) * 0.5)));
  let drawY = Math.max(0, Math.trunc(f(f(f(height) - 400 * scale) * 0.5)));
  // Texture2D::Texture2D 0x811e4 @ 0x8125c..0x8130c: spareH =
  // f2iz(i2f(height) - scaledH); the supplied bridge Y disables the branch
  // when it is > 0, and spareH >= 2 substitutes spareH >> 1 as the vertical
  // origin (spareH == 1 keeps the supplied Y and only shifts the quad).
  const spareH = Math.trunc(f(f(height) - scaledH));
  if (drawY <= 0 && spareH >= 2) drawY = spareH >> 1;
  const marginX = f(f(f(width) - scaledW) * 0.5);
  const marginY = f(f(f(height) - scaledH) * 0.5);
  const right = f(drawX + scaledW), top = f(f(height) - drawY);
  const bottom = f(top - scaledH);
  return { width, height, scale, drawX, drawY, marginX, marginY,
    vertices: new Float32Array([drawX, bottom, right, bottom, drawX, top, right, top]) };
}

/**
 * @param {any} event
 * @param {any} geometry
 * @param {any} rect
 * @param {number} [dpr]
 * @returns {{x:number,y:number}}
 */
export function rop2DisplayPoint(event, geometry, rect, dpr = 1) {
  const px = f((event.clientX - rect.left) * dpr), py = f((event.clientY - rect.top) * dpr);
  const viewW = Math.max(1, Math.round(rect.width * dpr)), viewH = Math.max(1, Math.round(rect.height * dpr));
  // ORIGINAL-BUG P2-S22-02: FixedRenderGeometry touchX/touchY DEX0x3c516..0x3c580 single-precision float32 rounding moves exact boundaries by one logical pixel
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - geometry.marginX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - geometry.marginY) / geometry.scale));
  return { x: Math.min(239, Math.max(0, x)), y: Math.min(399, Math.max(0, y)) };
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function attachRop2Display(canvas) {
  return attachDisplay({
    canvas, geometryFn: rop2DisplayGeometry, pointFn: rop2DisplayPoint, pointProp: 'rop2DisplayPoint', layoutsMap: rop2Layouts,
  });
}
