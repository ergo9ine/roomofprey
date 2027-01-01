// @ts-check
/** Thin single-buffer presenter for Fb565 frames over an injected display layout. */

/**
 * @param {any} fb
 * @param {boolean} [useWorkingRgba]
 * @returns {boolean}
 */
function isValidFb(fb, useWorkingRgba = false) {
  const hasMethod = useWorkingRgba === true
    ? typeof fb?.toWorkingRgba === 'function'
    : typeof fb?.toDisplayRgba === 'function';
  return Boolean(fb) && hasMethod
    && Number.isInteger(fb.width) && Number.isInteger(fb.height)
    && fb.width > 0 && fb.height > 0;
}

/**
 * @param {any} displayCtx
 * @returns {void}
 */
function disableSmoothing(displayCtx) {
  try {
    displayCtx.imageSmoothingEnabled = false;
  } catch { /* expected: smoothing flag may be read-only on a mock ctx */ }
}

/**
 * @param {any} img
 * @param {number} width
 * @param {number} height
 * @returns {boolean}
 */
function isValidImageData(img, width, height) {
  return Boolean(img) && img.width === width && img.height === height
    && img.data instanceof Uint8ClampedArray && img.data.length === width * height * 4;
}

/**
 * @param {any} displayCtx
 * @param {number} width
 * @param {number} height
 * @returns {any}
 */
function allocateImageData(displayCtx, width, height) {
  const Ctor = globalThis.ImageData;
  if (typeof Ctor === 'function') {
    try {
      const candidate = new Ctor(new Uint8ClampedArray(width * height * 4), width, height);
      if (isValidImageData(candidate, width, height)) return candidate;
    } catch { /* expected: fall through to 2-arg stub or createImageData */ }
    try {
      const candidate2 = new Ctor(width, height);
      if (isValidImageData(candidate2, width, height)) return candidate2;
    } catch { /* expected: fall through to createImageData */ }
  }
  if (displayCtx && typeof displayCtx.createImageData === 'function') {
    const created = displayCtx.createImageData(width, height);
    if (isValidImageData(created, width, height)) return created;
  }
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/**
 * Create a presenter that writes each framebuffer straight into one reusable
 * ImageData buffer and blits it once, then presents through the nearest
 * (physical) surface when a layout is attached.
 *
 * Layout resolution: a directly supplied `layout` attaches the nearest
 * presenter immediately (no `attachDisplay` needed); otherwise
 * `attachDisplay(canvas, policy)` is attempted at construction and retried
 * lazily on every `presentFb` until it yields a layout.
 *
 * @param {any} canvas
 * @param {{ policy?: any, doc?: any, attachDisplay?: Function | null, createNearest?: Function | null, layout?: any, useWorkingRgba?: boolean, ownsNearest?: boolean }} [options]
 * @returns {any}
 */
export function createFb565Presenter(
  canvas,
  { policy = null, doc = null, attachDisplay = null, createNearest = null, layout: initialLayout = null, useWorkingRgba = false, ownsNearest = true } = {},
) {
  void doc;
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const displayCtx = canvas.getContext('2d');
  if (!displayCtx) return null;
  disableSmoothing(displayCtx);
  let disposed = false;
  let layout = initialLayout;
  /** @type {any} */ let nearest = null;
  /** @type {any} */ let imageData = null;
  function ensureLayout() {
    if (!layout && typeof attachDisplay === 'function') {
      try {
        layout = attachDisplay(canvas, policy);
      } catch { /* expected: display may not be attached yet; retry next frame */
        layout = null;
      }
      if (!layout) return;
    }
    if (layout && !nearest && typeof createNearest === 'function') {
      try {
        nearest = createNearest(layout);
      } catch { /* expected: nearest presenter may be unavailable yet; retry next frame */
        nearest = null;
      }
    }
  }
  ensureLayout();
  /**
   * @param {any} fb
   * @returns {boolean}
   */
  function presentFb(fb) {
    if (disposed) return false;
    if (!isValidFb(fb, useWorkingRgba)) return false;
    if (typeof displayCtx.putImageData !== 'function') return false;
    ensureLayout();
    layout?.sampleDpr?.();
    if (!isValidImageData(imageData, fb.width, fb.height)) {
      imageData = allocateImageData(displayCtx, fb.width, fb.height);
    }
    if (!imageData || !imageData.data) return false;
    if (useWorkingRgba) fb.toWorkingRgba(imageData.data); else fb.toDisplayRgba(imageData.data);
    displayCtx.putImageData(imageData, 0, 0);
    nearest?.present?.(canvas);
    return true;
  }
  function invalidate() {
    return nearest?.invalidate?.() ?? false;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    imageData = null;
    const currentNearest = nearest;
    nearest = null;
    layout = null;
    if (ownsNearest !== false && currentNearest && typeof currentNearest.dispose === 'function') {
      try {
        currentNearest.dispose();
      } catch { /* expected: nearest teardown is best-effort */ }
    }
  }
  return {
    canvas,
    get layout() { return layout; },
    get nearest() { return nearest; },
    displayCtx,
    presentFb,
    invalidate,
    dispose,
  };
}

/**
 * One-shot helper: write a framebuffer to a canvas with a single blit.
 *
 * @param {any} fb
 * @param {any} canvas
 * @param {{ useWorkingRgba?: boolean }} [options]
 * @returns {boolean}
 */
export function presentFbToCanvas(fb, canvas, { useWorkingRgba = false } = {}) {
  if (!isValidFb(fb, useWorkingRgba)) return false;
  if (!canvas || typeof canvas.getContext !== 'function') return false;
  const displayCtx = canvas.getContext('2d');
  if (!displayCtx || typeof displayCtx.putImageData !== 'function') return false;
  disableSmoothing(displayCtx);
  const imageData = allocateImageData(displayCtx, fb.width, fb.height);
  if (!imageData || !imageData.data) return false;
  useWorkingRgba ? fb.toWorkingRgba(imageData.data) : fb.toDisplayRgba(imageData.data);
  displayCtx.putImageData(imageData, 0, 0);
  return true;
}

