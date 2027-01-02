// @ts-check
/** Shared native overlay projection: logical 240x400 -> displayed canvas.
 *
 * Contract: `.analysis/opencode/native-title-main-menu-contract.md` and
 * `.analysis/opencode/native-menu-secondary-contract.md` (coordinates are
 * original 240x400 logical px). The displayed canvas scales (e.g. 348x580
 * at 1280x800, ~1.45x) while the CSS layers (`#title-layer`,
 * `#secondary-menu-layer`, `#acquire-layer`) already stretch with the
 * frame. Children must therefore use percentage placement over the same
 * 240x400 box -- exactly like the in-game notebook layer -- so hit
 * geometry tracks the canvas on resize/fullscreen/mobile without moving
 * native art or enlarging hitboxes.
 *
 * This module owns ONLY the coordinate projection. It never changes input
 * ownership, callbacks, gaps, layering, or keyboard semantics.
 */

export const NATIVE_LOGICAL_WIDTH = 240;
export const NATIVE_LOGICAL_HEIGHT = 400;

/** Active pack-1 display adapter reachable from an overlay element. */
function displaySurfaceFor(/** @type {any} */ event, /** @type {any} */ stage) {
  const anchors = [stage, event?.currentTarget, event?.target];
  for (const anchor of anchors) {
    if (typeof anchor?.rop1DisplayPoint === 'function') return anchor;
    const frame = anchor?.closest?.('.frame-wrap');
    const canvases = frame?.querySelectorAll?.('canvas') ?? [];
    for (const canvas of canvases) {
      if (typeof canvas?.rop1DisplayPoint === 'function') return canvas;
    }
    // A frame-wrap doubles as the display host: when it only exposes the
    // single-canvas query (plain element doubles, older mounts), its first
    // canvas is still the active DEX display surface.
    const firstCanvas = frame?.querySelector?.('canvas');
    if (typeof firstCanvas?.rop1DisplayPoint === 'function') return firstCanvas;
    const docCanvas = anchor?.ownerDocument?.querySelector?.('#game');
    if (typeof docCanvas?.rop1DisplayPoint === 'function') return docCanvas;
  }
  return null;
}

/** Guest point from the queued stamp or the active display adapter only. */
export function displayPointForEvent(/** @type {any} */ event, /** @type {any} */ stage = null) {
  // A busy-frame replay already carries the ingress guest point
  // (GameSurface.onTouchEvent DEX 0x3c992/0x3c9aa before queueTouch
  // 0x3c9d0); delivery must not reproject it from a later stage rect.
  const queued = event?.rop1GuestPoint;
  if (queued && Number.isFinite(queued.x) && Number.isFinite(queued.y)) {
    return { x: queued.x, y: queued.y };
  }
  if (!(event?.detail > 0 || event?.pointerType) || !Number.isFinite(event.clientX)
    || !Number.isFinite(event.clientY)) return null;
  // Approved ROP1-B85 (S08-R3-04): the APK keeps a float touch margin while the draw quad truncates it; overlays use the shared float point.
  const surface = displaySurfaceFor(event, stage);
  if (!surface) return null;
  try {
    const point = surface.rop1DisplayPoint(event);
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      return { x: point.x, y: point.y };
    }
  } catch { /* expected: display adapter may throw; rectangle fallback in logicalPointForEvent */ }
  return null;
}

/** Physical click in the stretched game plane; keyboard/programmatic click stays semantic. */
export function logicalPointForEvent(/** @type {any} */ event, /** @type {any} */ stage) {
  const projected = displayPointForEvent(event, stage);
  if (projected) return projected;
  if (!(event?.detail > 0 || event?.pointerType) || !Number.isFinite(event.clientX)
    || !Number.isFinite(event.clientY) || typeof stage?.getBoundingClientRect !== 'function') return null;
  const rect = stage.getBoundingClientRect();
  if (!(rect.width > 0 && rect.height > 0)) return null;
  // Native PointXY stores integer coordinates. Avoid floating projection
  // noise moving an exact scaled boundary to the preceding pixel.
  return {
    x: Math.floor((event.clientX - rect.left) * NATIVE_LOGICAL_WIDTH / rect.width + 1e-7),
    y: Math.floor((event.clientY - rect.top) * NATIVE_LOGICAL_HEIGHT / rect.height + 1e-7),
  };
}

/** Percentage string for one axis (same formula as the notebook layer). */
export function logicalPct(/** @type {any} */ value, /** @type {any} */ base) {
  if (!Number.isFinite(value) || !Number.isFinite(base) || base === 0) {
    throw new TypeError('native-overlay-scale: finite value and non-zero base required');
  }
  return `${(value / base) * 100}%`;
}

/** Normalize a rect in either `[x, y, w, h]` or `{x, y, w, h}` form. */
export function normalizeLogicalRect(/** @type {any} */ rect) {
  if (Array.isArray(rect)) {
    const [x, y, w, h] = rect;
    if (![x, y, w, h].every(Number.isFinite)) {
      throw new TypeError('native-overlay-scale: finite rect required');
    }
    return { x, y, w, h };
  }
  if (rect && typeof rect === 'object') {
    const { x, y, w, h } = rect;
    if (![x, y, w, h].every(Number.isFinite)) {
      throw new TypeError('native-overlay-scale: finite rect required');
    }
    return { x, y, w, h };
  }
  throw new TypeError('native-overlay-scale: rect must be [x,y,w,h] or {x,y,w,h}');
}

/** Percentage placement for a logical rect (exact extents, gaps kept). */
export function logicalRectToPercent(/** @type {any} */ rect) {
  const { x, y, w, h } = normalizeLogicalRect(rect);
  return Object.freeze({
    left: logicalPct(x, NATIVE_LOGICAL_WIDTH),
    top: logicalPct(y, NATIVE_LOGICAL_HEIGHT),
    width: logicalPct(w, NATIVE_LOGICAL_WIDTH),
    height: logicalPct(h, NATIVE_LOGICAL_HEIGHT),
  });
}

/** Position an element at a logical rect with percentage projection. */
export function applyLogicalRect(/** @type {any} */ el, /** @type {any} */ rect) {
  const placed = logicalRectToPercent(rect);
  if (el && el.style && typeof el.style === 'object') {
    el.style.position = 'absolute';
    el.style.left = placed.left;
    el.style.top = placed.top;
    el.style.width = placed.width;
    el.style.height = placed.height;
  }
  return el;
}

/** Fill the layer with a logical stage (tracks resize/fullscreen/mobile). */
export function styleLogicalStage(/** @type {any} */ el) {
  if (el && el.style && typeof el.style === 'object') {
    el.style.position = 'absolute';
    el.style.left = '0';
    el.style.top = '0';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.padding = '0';
    el.style.margin = '0';
  }
  return el;
}
