/** Field plan culling geometry (issue #07): cull by PAINTED footprint.
 *
 * The SLM record box (`elem.w/h`) is a placement box, not the painted
 * extent: almost every room-background sprite records 64x64 while its
 * frame parts paint the whole field (e.g. 1536x768). Culling by the
 * record box drops the background as soon as the camera origin passes
 * `elem.x + elem.w`. The painters never use the record box for sprites
 * (frame parts at cut/frame offsets + image sizes) or images (native
 * image size), so the cull rect here is the union of the record box and
 * the resolved painted footprint when art data is supplied through the
 * usual painter-assets shape (`{spriteSet, imageSize}` /
 * `{assets}` / a bare `spriteSet` lookup). With no resolvable footprint
 * (assetless caller, art still loading, empty frame) the rect falls
 * back to the record box, preserving the previous assetless behaviour.
 * The union guarantees nothing that was planned before is dropped: an
 * element is culled only when record box AND footprint are offscreen.
 */

import { describeRoP5Cut, describeRoP5Frame } from './sprite.js';

/** Normalize a footprint source (painter assets, a `{spriteSet, imageSize}`
 *  bag, or a bare sprite-set lookup) to `{spriteSet, imageSize, imageAt}`
 *  with absent lanes as null. Unresolvable input -> null. */
export function normalizeRoP5FieldFootprintSource(input) {
  if (!input) return null;
  const bag = input.assets && typeof input.assets === 'object' ? input.assets : input;
  if (typeof input === 'function') return { spriteSet: input, imageSize: null, imageAt: null };
  const spriteSet = bag.spriteSet ?? null;
  const imageSize = typeof bag.imageSize === 'function' ? bag.imageSize : null;
  const imageAt = typeof bag.imageAt === 'function' ? bag.imageAt : null;
  if (spriteSet == null && !imageSize && !imageAt) return null;
  return { spriteSet, imageSize, imageAt };
}

function lookupSpriteSet(source, setNo) {
  const spriteSet = source?.spriteSet;
  if (spriteSet == null || setNo == null || setNo < 0) return null;
  try {
    if (typeof spriteSet === 'function') return spriteSet(setNo) ?? null;
    if (typeof spriteSet.get === 'function') return spriteSet.get(setNo) ?? null;
    return spriteSet[setNo] ?? null;
  } catch {
    return null; // art not ready / resolver failure: caller falls back
  }
}

function imageSizeOf(source, setNo, imgNo, raw = false) {
  try {
    // imageSize resolves the sprite header's image set. Raw field images
    // name an image set directly, which may have a different number.
    const getSize = raw ? source.imageAt ?? source.imageSize : source.imageSize ?? source.imageAt;
    const sz = getSize?.(setNo, imgNo);
    if (!sz || !Number.isFinite(sz.w) || !Number.isFinite(sz.h) || sz.w <= 0 || sz.h <= 0) return null;
    return { w: sz.w, h: sz.h };
  } catch {
    return null;
  }
}

/** True when a frame part's FX would move its pixels (scale/rotate/flip
 *  transforms or non-identity fx scalars): the plain part rects then do
 *  not bound the paint, so no footprint is claimed. */
function partHasBlockingTransform(part) {
  const fx = part?.fx;
  if (fx && typeof fx === 'object') {
    if (Number.isFinite(fx.scaleX) && fx.scaleX !== 100) return true;
    if (Number.isFinite(fx.scaleY) && fx.scaleY !== 100) return true;
    if (Number.isFinite(fx.rot) && fx.rot !== 0) return true;
  }
  const transforms = fx?.transforms;
  if (!Array.isArray(transforms)) return false;
  return transforms.some((t) => {
    if (!t || typeof t !== 'object') return true;
    if (t.kind === 'rotate') return t.deg !== 0;
    if (t.kind === 'scale') return t.sx !== 100 || t.sy !== 100;
    return true;
  });
}

function partImages(source, setNo, frame) {
  if (!frame?.parts?.length) return null;
  const images = new Map();
  for (const { image } of frame.parts) {
    if (images.has(image)) continue;
    const size = imageSizeOf(source, setNo, image);
    if (!size) return null;
    images.set(image, size);
  }
  return images;
}

function frameFootprint(parts) {
  if (!parts?.length) return null;
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const part of parts) {
    if (partHasBlockingTransform(part)) return null;
    const { x, y, imgW, imgH } = part;
    if (![x, y, imgW, imgH].every(Number.isFinite)) return null;
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x + imgW);
    bounds.maxY = Math.max(bounds.maxY, y + imgH);
  }
  return bounds;
}

function spriteFootprint(source, setNo, dataIdx, cutIdx) {
  const parsed = lookupSpriteSet(source, setNo);
  const data = parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx];
  const cut = data?.cuts?.[cutIdx];
  if (!cut) return null;
  const plan = describeRoP5Cut(parsed, { x: 0, y: 0 }, cut, { set: setNo, dataUnknown1: data.unknown1 });
  if (!plan || plan.frameIdx < 0) return null;
  const images = partImages(source, setNo, parsed.frames?.[plan.frameIdx]);
  if (!images) return null;
  const frame = describeRoP5Frame(parsed, plan.frameIdx, {
    mode: 'fx', set: setNo, fx: plan.fx, flipXbit: plan.flipXbit, images, pt: plan.origin,
  });
  return frameFootprint(frame?.parts);
}

/**
 * Painted footprint of a type-4 sprite element relative to its origin
 * (`{minX, minY, maxX, maxY}`), resolved exactly like the painter
 * (`paintSpriteRecord`): cut offset -> frame parts at their dx/dy with
 * native image sizes. Null when any step is unresolvable (no set/data/
 * cut, a part image size is unknown, an empty frame, or a part carries
 * a moving transform) — the caller then falls back to the record box.
 */
export function resolveRoP5SpriteFootprint(elem, sourceInput, cache = null) {
  const source = normalizeRoP5FieldFootprintSource(sourceInput);
  if (!source || !elem || elem.setNo == null || elem.setNo < 0) return null;
  const dataIdx = elem.motion ?? elem.dataIdx ?? 0;
  const cutIdx = elem.cutIdx ?? 0;
  const key = `${elem.setNo}:${dataIdx}:${cutIdx}`;
  if (cache?.has(key)) return cache.get(key);
  let footprint;
  try {
    footprint = spriteFootprint(source, elem.setNo, dataIdx, cutIdx);
  } catch {
    footprint = null; // incomplete art falls back to the record bounds
  }
  if (cache) cache.set(key, footprint);
  return footprint;
}

/**
 * Painted footprint of a type-3/8 image element relative to its origin:
 * the native image size at the origin (the painter's `fieldImageBox`
 * size, including its 1px layer bleed for >=256px art). Null when the
 * image size is unknown.
 */
export function resolveRoP5ImageFootprint(elem, sourceInput) {
  const source = normalizeRoP5FieldFootprintSource(sourceInput);
  if (!source || !elem || elem.setNo == null || elem.setNo < 0) return null;
  const imgNo = elem.imgNo ?? elem.motion ?? 0;
  const sz = imageSizeOf(source, elem.setNo, imgNo, true);
  if (!sz) return null;
  if (sz.w >= 256 && sz.h >= 256) return { minX: -1, minY: -1, maxX: sz.w + 1, maxY: sz.h + 1 };
  return { minX: 0, minY: 0, maxX: sz.w, maxY: sz.h };
}

/**
 * Cull rect for one element at screen origin (vx, vy): the union of its
 * record box and, for sprites/images with a resolvable footprint, the
 * painted footprint. Triggers/rects paint their record box, so their
 * rect is the record box alone. Touching the viewport edge counts as
 * visible (the historical `vx + w < 0` / `vx > viewW` strictness).
 */
export function roP5FieldElementCullRect(elem, vx, vy, sourceInput = null, cache = null) {
  const minX = vx;
  const minY = vy;
  const rect = {
    minX, minY,
    maxX: vx + (Number.isFinite(elem?.w) ? elem.w : 0),
    maxY: vy + (Number.isFinite(elem?.h) ? elem.h : 0),
  };
  let footprint = null;
  if (elem?.type === 4) footprint = resolveRoP5SpriteFootprint(elem, sourceInput, cache);
  else if (elem?.type === 3 || elem?.type === 8) footprint = resolveRoP5ImageFootprint(elem, sourceInput);
  if (footprint) {
    rect.minX = Math.min(rect.minX, vx + footprint.minX);
    rect.minY = Math.min(rect.minY, vy + footprint.minY);
    rect.maxX = Math.max(rect.maxX, vx + footprint.maxX);
    rect.maxY = Math.max(rect.maxY, vy + footprint.maxY);
  }
  return rect;
}

/**
 * Whether a cull rect intersects the viewport, accounting for the plan
 * zoom applied after culling (`applyFieldPlanZoom` scales ops around
 * the viewport centre). For zoom < 100 the visible pre-zoom rect is
 * EXPANDED (elements offscreen at 100% zoom into view), so culling
 * tests against the expanded rect. For zoom >= 100 the plain viewport
 * rect is used: a shrunk test would drop elements that are visible at
 * 100% and planned consumers (door/observe/tutorial) key off, while
 * kept elements that zoom offscreen are clipped by the painter.
 */
export function roP5FieldRectVisibleInViewport(rect, viewW, viewH, zoomPct = 100) {
  if (!rect) return false;
  let minX = 0; let minY = 0; let maxX = viewW; let maxY = viewH;
  const zp = Number.isFinite(zoomPct) ? zoomPct : 100;
  if (zp > 0 && zp < 100) {
    const scale = zp / 100;
    const cx = viewW / 2;
    const cy = viewH / 2;
    minX = cx - cx / scale;
    minY = cy - cy / scale;
    maxX = cx + (viewW - cx) / scale;
    maxY = cy + (viewH - cy) / scale;
  }
  return !(rect.maxX < minX || rect.minX > maxX || rect.maxY < minY || rect.minY > maxY);
}
