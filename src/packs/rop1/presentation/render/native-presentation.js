// @ts-check
/** Original RGB565 texture presentation, separate from working raster pixels. */
import { attachRop1Display } from '../../../../platform/classic/rop1-display.js';
import { rop1NearestPresenterFor, rop2NearestPresenterFor } from '../../../../platform/classic/fb565-factory.js';

const surfaces = new WeakMap();
const redBlue = Uint8Array.from({ length: 256 }, (_, value) => Math.round((value >> 3) * 255 / 31));
const green = Uint8Array.from({ length: 256 }, (_, value) => Math.round((value >> 2) * 255 / 63));

/**
 * Keep input/DOM ownership on the visible canvas and all drawing on its raster.
 * @param {any} canvas
 * @param {{ enabled?: boolean }} [options]
 * @returns {any}
 */
export function native565SurfaceFor(canvas, { enabled = false } = {}) {
  if (!enabled) return null;
  const existing = surfaces.get(canvas);
  if (existing) return existing;
  const raster = document.createElement('canvas');
  raster.width = canvas.width;
  raster.height = canvas.height;
  const ctx = /** @type {any} */ (raster.getContext('2d', { willReadFrequently: true }));
  ctx.imageSmoothingEnabled = false;
  const display = /** @type {any} */ (canvas.getContext('2d', { willReadFrequently: true }));
  display.imageSmoothingEnabled = false;
  let layout = attachRop1Display(canvas);
  let nearest = rop1NearestPresenterFor(layout);
  const surface = {
    raster, ctx,
    present() {
      // Minigame canvases may acquire their frame parent after construction.
      if (!layout) {
        layout = attachRop1Display(canvas);
        nearest = rop1NearestPresenterFor(layout);
      }
      layout?.sampleDpr();
      // Convert a copied complete frame. Writing this back to the raster
      // would alter later Canvas source-over arithmetic and cached overlays.
      const frame = ctx.getImageData(0, 0, raster.width, raster.height);
      const rgba = frame.data;
      for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] = redBlue[rgba[i]];
        rgba[i + 1] = green[rgba[i + 1]];
        rgba[i + 2] = redBlue[rgba[i + 2]];
        rgba[i + 3] = 255;
      }
      display.putImageData(frame, 0, 0);
      nearest?.present(canvas);
      return true;
    },
  };
  surfaces.set(canvas, surface);
  return surface;
}

/**
 * Read retained frames from working pixels, never from display-normalized RGB.
 * @param {any} canvas
 * @returns {any}
 */
export function native565RasterCanvas(canvas) {
  return surfaces.get(canvas)?.raster ?? canvas;
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function presentNative565Surface(canvas) {
  return surfaces.get(canvas)?.present() ?? false;
}

/** Pack-2 physical presentation (Texture2D 0x811e4 / createTextures 0x806f0 /
 *  update 0x817e4). Unlike the pack-1 RGB565 surface the 240x400 canvas stays
 *  the logical raster and input owner; present() normalizes a copied frame to
 *  the native GL_RGB / GL_UNSIGNED_SHORT_5_6_5 + 5/6/5 EGL target colours
 *  (0x81490..0x814a8, DEX 0x3ca58..0x3caae) before uploading to the GL_NEAREST
 *  quad/UV screen texture, leaving working raster pixels untouched. The caller
 *  attaches the pack-2 display layout first (rop2DisplayGeometry owns the
 *  truncated quad origin).
 * @param {any} canvas
 * @param {any} layout
 * @param {string} [tag]
 * @returns {any}
 */
export function nativeNearestSurfaceFor(canvas, layout, tag = 'rop2') {
  if (!layout) return null;
  const presenter = tag === 'rop1'
    ? rop1NearestPresenterFor(layout) : rop2NearestPresenterFor(layout);
  if (!presenter) return null;
  const ctx = tag === 'rop2' && typeof canvas?.getContext === 'function'
    ? canvas.getContext('2d', { willReadFrequently: true }) : null;
  return {
    present() {
      layout.sampleDpr();
      if (typeof ctx?.getImageData !== 'function') return presenter.present(canvas);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const rgba = frame.data;
      for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] = redBlue[rgba[i]];
        rgba[i + 1] = green[rgba[i + 1]];
        rgba[i + 2] = redBlue[rgba[i + 2]];
        rgba[i + 3] = 255;
      }
      return presenter.present(frame);
    },
    invalidate() {
      return presenter.invalidate?.() ?? false;
    },
  };
}
