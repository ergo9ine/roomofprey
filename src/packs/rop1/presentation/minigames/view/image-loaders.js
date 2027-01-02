// @ts-check
/** Decoded-image loaders (PNG/colorkey/packed) for minigame art. */
import {
  stripPngTrns,
  applyPngColorkey,
  restorePackedOpaqueBlack,
} from '../../../../../resources/assets.js';
import { decodeClassicPngToImage565 as decodePngToImage565 } from '../../../../../platform/classic/fb565-factory.js';
import {
  resolveViewPolicy,
  notePatchFired,
  loadImage,
  rasterize,
} from './shared.js';

// ---- PNG path (renderer.js loadImage rule) ----
/**
 * @param {any} cache
 * @param {any} key
 * @param {any} create
 * @returns {any}
 */
export function cachedImageLoad(cache, key, create) {
  // Per-mount decoded-art cache keyed by URL + the active patch mode so a
  // strict-original decode never collides with a patched one. Each mount
  // owns its own Map (late art from a destroyed mount must not leak).
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const pending = create();
  cache.set(key, pending);
  pending.catch(() => { if (cache.get(key) === pending) cache.delete(key); });
  return pending;
}

/**
 * Decode one PNG-origin minigame image (wall hammer, dryer tool/steam and
 * lock art share this loader). Exported for regression tests, like
 * paintOuterBands above; production callers are the family art loaders.
 */
/**
 * @param {any} rt
 * @param {any} url
 * @returns {any}
 */
export function loadPngImage(rt, url) {
  const policy = resolveViewPolicy(rt.deps);
  const keepTrns = policy.isEnabled('ROP1-B143');
  const native565 = rt.deps.nativeRgb565Presentation === true;
  const cacheKey = `png|${native565 ? '565' : 'canvas'}|${policy.mode}|${keepTrns ? 'b143' : 'native'}|${url}`;
  return cachedImageLoad(rt.imageCache, cacheKey, () => (async () => {
    const canBitmap = typeof globalThis.createImageBitmap === 'function';
    if (typeof globalThis.fetch !== 'function' || (!native565 && !canBitmap)) {
      throw new Error('minigame art: fetch/createImageBitmap unavailable for PNG art');
    }
    const response = await globalThis.fetch(url);
    if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
    const raw = new Uint8Array(await response.arrayBuffer());
    if (native565) {
      try {
        return decodePngToImage565(raw, { format: 'png', url, policy, pack1: true });
      } catch { /* expected: unsupported PNG flavour falls through to browser decode */ }
    }
    if (!canBitmap) {
      throw new Error('minigame art: fetch/createImageBitmap unavailable for PNG art');
    }
    // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; the port honours PNG tRNS alpha while keeping the 0xF81F magenta key transparent.
    // When B143 is disabled the tRNS chunk must be stripped BEFORE the
    // browser decodes: a kept tRNS makes the decoder emit those pixels
    // transparent and premultiplication destroys their original RGB
    // (usually to black), after which the native magenta key below would
    // wrongly paint them opaque black. Stripping first retains the
    // original RGB for every valid PNG colour type; stripPngTrns copies
    // its input, so the fetched source bytes are never mutated.
    const stripped = stripPngTrns(raw, /** @type {any} */ ({ keepTrns })).bytes;
    const bitmap = await globalThis.createImageBitmap(new Blob([/** @type {any} */ (stripped)], { type: 'image/png' }));
    try {
      const out = rt.doc.createElement('canvas');
      out.width = bitmap.width;
      out.height = bitmap.height;
      const ctx = out.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      const fr = ctx.getImageData(0, 0, out.width, out.height);
      applyPngColorkey(fr.data, /** @type {any} */ ({ preserveAlpha: true }));
      if (!keepTrns) {
        // Native _knlGrpCreateImagePNG 0x633b8 discards tRNS; only 0xF81F stays transparent.
        applyPngColorkey(fr.data);
      } else {
        notePatchFired(policy, 'ROP1-B143', 'minigame.loadPngImage', Object.freeze({ url }));
      }
      ctx.putImageData(fr, 0, 0);
      return out;
    } finally {
      try { bitmap?.close?.(); } catch { /* expected: bitmap already closed */ }
    }
  })());
}

/** Packed/plain loader with the RGB565 magenta key (slate GBM etc). */
/**
 * @param {any} rt
 * @param {any} url
 * @returns {any}
 */
export function loadKeyedImage(rt, url) {
  return loadImage(url).then((/** @type {any} */ img) => {
    try {
      const r = rasterize(img);
      const out = rt.doc.createElement('canvas');
      out.width = r.w;
      out.height = r.h;
      const ctx = out.getContext('2d');
      const fr = ctx.createImageData(r.w, r.h);
      fr.data.set(r.data);
      ctx.putImageData(fr, 0, 0);
      return out;
    } catch {
      return img; // canvas-less test doubles: keep the drawable source
    }
  });
}

/** Pack-1 packed (GBM, rgb565-indexed) loader restoring genuine 0x0000 black. */
/**
 * @param {any} rt
 * @param {any} item
 * @returns {any}
 */
export function loadPackedImage(rt, item) {
  const policy = resolveViewPolicy(rt.deps);
  const restoreBlack = policy.isEnabled('ROP1-B142');
  const url = typeof item === 'string' ? item : (item?.url ?? item?.src ?? null);
  const format = typeof item === 'object' && item !== null ? item.format : null;
  if (format === 'rgb565-indexed'
    && typeof globalThis.fetch === 'function'
    && typeof globalThis.createImageBitmap === 'function') {
    const cacheKey = `packed565|${policy.mode}|${restoreBlack ? 'b142' : 'native'}|${url}`;
    return cachedImageLoad(rt.imageCache, cacheKey, () => (async () => {
      const response = await globalThis.fetch(url);
      if (!response.ok) throw new Error(`minigame view: art failed ${url}`);
      const raw = new Uint8Array(await response.arrayBuffer());
      // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port restores genuine 0x0000 entries to opaque black while keeping the first 0xF81F key transparent.
      const restored = restoreBlack ? restorePackedOpaqueBlack(raw, { policy }) : null;
      const fixed = restored ? restored.bytes : raw;
      const bitmap = await globalThis.createImageBitmap(new Blob([/** @type {any} */ (fixed)], { type: 'image/png' }));
      try {
        const out = rt.doc.createElement('canvas');
        out.width = bitmap.width;
        out.height = bitmap.height;
        const ctx = out.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0);
        return out;
      } finally {
        try { bitmap?.close?.(); } catch { /* expected: bitmap already closed */ }
      }
    })());
  }
  return loadKeyedImage(rt, url);
}

/** Working RGBA for one decoded art source (Image565 words+alpha, else canvas pixels). */
/**
 * @param {any} img
 * @returns {any}
 */
export function rasterDataOf(img) {
  if (img?.kind === 'rop1-image565' && img.words && img.alpha) {
    const data = new Uint8ClampedArray(img.width * img.height * 4);
    for (let i = 0; i < img.words.length; i += 1) {
      const word = img.words[i];
      const o = i * 4;
      data[o] = (word >>> 11) << 3;
      data[o + 1] = ((word >>> 5) & 0x3f) << 2;
      data[o + 2] = (word & 0x1f) << 3;
      data[o + 3] = img.alpha[i];
    }
    return { width: img.width, height: img.height, data };
  }
  const ctx = typeof img?.getContext === 'function'
    ? img.getContext('2d', { willReadFrequently: true }) : null;
  const image = ctx.getImageData(0, 0, img.width, img.height);
  return { width: img.width, height: img.height, data: image.data };
}

/** Opaque RGBA snapshots for native topmost-pixel hit tests (null when unreadable). */
/**
 * @param {any} canvases
 * @returns {any}
 */
export function buildHitImages(canvases) {
  if (!Array.isArray(canvases)) return null;
  const imgs = [];
  for (let i = 0; i < canvases.length; i += 1) {
    const c = canvases[i];
    const w = c?.width ?? c?.naturalWidth ?? 0;
    const h = c?.height ?? c?.naturalHeight ?? 0;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) { imgs.push(null); continue; }
    let rgba = null;
    try {
      rgba = rasterDataOf(c).data;
    } catch { /* expected: no alpha -> null entry, skipped by the hit test */ }
    if (rgba === null) { imgs.push(null); continue; }
    imgs.push({ width: w, height: h, rgba });
  }
  return imgs;
}
