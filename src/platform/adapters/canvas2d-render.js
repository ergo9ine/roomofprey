// @ts-check
/**
 * Canvas2D `RenderPort` adapter (`E5` §2.3–2.4, `BUG-16` null-ctx & bitmap
 * release discipline).
 *
 * Isolates all `HTMLCanvasElement`, `OffscreenCanvas`, `createImageBitmap`,
 * and `Blob` APIs behind the frozen `RenderPort` contract while tracking
 * offscreen drawables in `ResourceScope` for zero-leak teardown.
 */

import { PackError } from '../primitives/errors.js';
import { createRenderPort } from '../contracts/ports.js';
import { releaseDrawable } from './resource-scope.js';

function createSurfaceWrapper(canvas, width, height, scope) {
  let disposed = false;
  const surface = Object.freeze({
    width,
    height,
    getContext2D(opts) {
      if (disposed) return null;
      return typeof canvas.getContext === 'function' ? canvas.getContext('2d', opts) : null;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      releaseDrawable(canvas);
    },
  });
  if (scope && typeof scope.trackDrawable === 'function') {
    scope.trackDrawable(surface);
  }
  return surface;
}

/**
 * Create a Canvas2D-backed frozen `RenderPort`.
 * @param {{
 *   canvas?: any,
 *   logicalWidth?: number,
 *   logicalHeight?: number,
 *   doc?: Document | null,
 *   offscreenFactory?: ((width: number, height: number) => any) | null,
 *   decodeImageFn?: ((bytes: Uint8Array, mime: string) => Promise<any>) | null,
 *   scope?: { trackDrawable?: (drawable: any) => void } | null,
 *   onPresent?: ((meta: Record<string, any>) => void) | null,
 * }} [options]
 * @returns {import('../contracts/ports.js').RenderPort}
 */
export function createCanvas2DRenderPort({
  canvas,
  logicalWidth,
  logicalHeight,
  doc = null,
  offscreenFactory = null,
  decodeImageFn = null,
  scope = null,
  onPresent = null,
} = {}) {
  const resolvedDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  let primaryCtx = null;

  const getPrimaryContext = () => {
    if (primaryCtx) return primaryCtx;
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new PackError('RENDER_NO_CONTEXT', 'primary canvas lacks getContext("2d")');
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new PackError('RENDER_NO_CONTEXT', 'canvas.getContext("2d") returned null');
    }
    primaryCtx = ctx;
    return primaryCtx;
  };

  const createOffscreenSurface = (width, height) => {
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      throw new PackError('RENDER_BAD_SURFACE', `invalid offscreen surface size ${width}x${height}`);
    }
    let backing = null;
    if (typeof offscreenFactory === 'function') {
      backing = offscreenFactory(width, height);
    } else if (typeof OffscreenCanvas === 'function') {
      backing = new OffscreenCanvas(width, height);
    } else if (resolvedDoc && typeof resolvedDoc.createElement === 'function') {
      backing = resolvedDoc.createElement('canvas');
      backing.width = width;
      backing.height = height;
    } else {
      throw new PackError('RENDER_NO_OFFSCREEN', 'no OffscreenCanvas or document.createElement available');
    }
    return createSurfaceWrapper(backing, width, height, scope);
  };

  const decodeImage = async (bytes, mime = 'image/png') => {
    if (!(bytes instanceof Uint8Array)) {
      throw new PackError('RENDER_BAD_IMAGE', 'decodeImage requires Uint8Array bytes');
    }
    if (typeof decodeImageFn === 'function') {
      const drawable = await decodeImageFn(bytes, mime);
      if (scope && typeof scope.trackDrawable === 'function') scope.trackDrawable(drawable);
      return drawable;
    }
    if (typeof createImageBitmap === 'function' && typeof Blob === 'function') {
      const part = bytes.buffer instanceof ArrayBuffer
        ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        : new Uint8Array(bytes);
      const bitmap = await createImageBitmap(new Blob([part], { type: mime }));
      if (scope && typeof scope.trackDrawable === 'function') scope.trackDrawable(bitmap);
      return bitmap;
    }
    throw new PackError('RENDER_NO_DECODER', 'createImageBitmap unavailable in current environment');
  };

  return createRenderPort({
    logicalWidth,
    logicalHeight,
    getPrimaryContext,
    createOffscreenSurface,
    decodeImage,
    present(meta = {}) {
      if (typeof onPresent === 'function') onPresent(meta);
    },
  });
}
