// Archived legacy Canvas2D reference renderer copied from src/render/renderer.js in M3 so src/render/renderer.js can be retired without losing historical parity checks.
/** Canvas2D renderer for the 240x400 logical framebuffer.
 *
 * Integration interface for the VM session (coordinate through Codex
 * before changing it):
 * - `const renderer = new Renderer(canvas)` owns a 240x400 backing store
 *   with nearest-neighbor scaling (`imageSmoothingEnabled = false`).
 * - `renderer.setEffectsHost(host)` installs
 *   `{ playBg(musicId), playEffect(id), notify(message) }`; all host calls
 *   are no-ops until installed. The renderer asks for BGM switches when
 *   `state.bgm` changes; the host owns Audio elements and mute state.
 * - `renderer.render(state)` draws one state. Every render takes a
 *   generation token first; all assets resolve BEFORE the shared context
 *   is touched, and a render whose generation went stale aborts without
 *   painting, so a slow map load can never overpaint a newer title.
 *   - `{ screen: 'title', bgm, background, backgroundAnchor, group,
 *     corner, ops }`: background is i/RTBP art drawn with its native
 *     anchor; `ops` is the ordered `titleDrawList` with sprite ops
 *     resolved to `{ images, parts, x, y, alpha }`, image ops indexing
 *     `group`, and the corner op using the standalone `corner` image.
  *   - `{ screen: 'map', bgm, background, mapW, mapH, camera, sprites,
  *     markers, cursor }`: background and sprites are drawn 1:1 through the exact
  *     viewport clip (0, 52, 240, 296) with the camera/centering transform
  *     from `src/platform/classic/viewport.js`; sprites use
  *     `{ images, parts, x, y }` in world coordinates, markers are
  *     exact-position outlines (developer aid, empty in normal play),
  *     and `cursor` is the original room cursor
  *     (`src/packs/rop1/presentation/render/native-cursor.js`: `{ kind: 'sprite', images, parts,
  *     x, y }` world origin for examine/foot art, or `{ kind: 'icon',
  *     image, x, y, anchor }` for the selected item icon) painted after
  *     ordinary sprites. Pack1's native cursor boundary uses the LCD clip;
  *     other callers retain the room's show clip.
 *   - `{ screen: 'scene', ... }`: authentic opening composition owned by
 *     `src/platform/classic/scene.js` geometry in native EventMgr_Render order
 *     (clear -> map unless skipped -> alpha overlay -> effect sprite ->
 *     effect image -> face + text frame + text). Returns
 *     `{ status: 'painted'|'stale', geometry }`; stale renders never touch
 *     the shared context AND never advance the session (the caller applies
 *     `didRender()` only on painted frames).
 *   - `{ screen: 'status', lines }`: product text on black.
 * - `renderer.setFont(font)` installs the recovered bitmap font
 *   (`src/platform/classic/font.js`, live font-api.md) used for EVERY title,
 *   dialogue, and name glyph. There is no system-font fallback for
 *   present glyphs: missing glyphs draw the font's explicit diagnostic
 *   box, never an invented letter.
 * - Game state never changes here: the renderer only reads state, and the
 *   caller separates frame rate from game-tick rate.
 */

import { applyAnchor } from '../../src/platform/primitives/anchors.js';
import { getActivePatchPolicy } from '../../src/platform/contracts/patch-policy.js';
import { native565SurfaceFor } from '../../src/packs/rop1/presentation/render/native-presentation.js';
import { applyPngColorkey, isPack1AssetUrl, restorePackedOpaqueBlack, rgb565Of, stripPngTrns } from '../../src/resources/assets.js';
import { deriveInvertedRgba, validateInvertCount } from '../../src/platform/classic/background.js';
import { drawLaidOutPage } from '../../src/platform/classic/text.js';
import { VIEWPORT, viewportGeometry, worldToScreen } from '../../src/platform/classic/viewport.js';
import { paintNativeMask } from './legacy-native-mask.js';
import {
  blendNativeAlphaRectInBuffer,
  blendNativeScreenImageClipInBuffer,
  paintNativeAlphaImage,
  paintNativeAlphaRect,
  paintNativeScreenImageClip,
} from '../../src/platform/classic/native-alpha.js';
import {
  colorNumber,
  createCanvasFb565,
  getBlendTable565,
  isFb565,
  pack565,
  procPixelBlending565,
  withFb565Batch,
} from '../../src/platform/primitives/rgb565.js';
import { fillAlphaPct565, fillRoundRect565 } from '../../src/platform/primitives/raster565.js';
import { KEYWORD_SUBJECTS, NAMEBOX_FILL_ALPHA, POPUP_HEADING } from '../../src/platform/classic/scene.js';
import {
  HUD_BACKING_ALPHA,
  HUD_CENTER_CLIP_H,
  HUD_CENTER_CLIP_Y,
  HUD_CENTER_CLIPS,
  HUD_CHILD_DECO,
  HUD_CHILD_LEFT_MAP,
  HUD_CHILD_RIGHT_MENU,
  HUD_CHILD_RULE,
  HUD_CHILD_SKIP,
  HUD_DECO_COUNT,
  HUD_DECO_DX,
  HUD_DECO_X0,
  HUD_DECO_Y,
  HUD_LEFT_LABEL,
  HUD_OUTER_BANDS,
  HUD_OUTER_LINES,
  HUD_OUTER_LINE_RGB,
  HUD_RIGHT_LABEL,
  HUD_RULE_POS,
  HUD_SKIP_LABEL,
  ROP1_HUD_DESCRIPTOR,
  ROP2_HUD_DESCRIPTOR,
  centerBackingRows,
  leftBackingRows,
  paintTimerReadout,
  rightBackingRows,
  validateHudAssets,
} from '../../src/platform/classic/native-hud.js';
import { MINIMAP_DIMMER_ALPHA, minimapAddress } from '../../src/platform/classic/minimap.js';

export const LOGICAL_WIDTH = 240;

function rendererBlend565(src, dst, mode, alpha) {
  return procPixelBlending565(src, dst, mode, alpha, { table: getBlendTable565(32), zeroAlphaNoop: false });
}
function dmFillRectAlphaRGB(target, x, y, w, h, pct, color) {
  const fb = isFb565(target) ? target : createCanvasFb565(target, { defaultW: 240, defaultH: 400 });
  return fillAlphaPct565(fb, (x | 0) + fb.ox, (y | 0) + fb.oy, w | 0, h | 0, pct, colorNumber(color));
}
function dmFillRoundRectRGB(target, x, y, w, h, r, pct, color) {
  const fb = isFb565(target) ? target : createCanvasFb565(target, { defaultW: 240, defaultH: 400 });
  const rgb = colorNumber(color);
  return fillRoundRect565(fb, x, y, w, h, r, pct, rgb, pack565(rgb), rendererBlend565);
}
export const LOGICAL_HEIGHT = 400;

/** Original minimap cancel art (MiniMap_Render 0x56598 calls
 *  GMenuFrame_drawCancel 0x3acc0): c/RPT1 child9, 20x20, drawn at
 *  (240,400) anchor 0x24 (right-bottom) so its top-left lands at
 *  (220,380). The inclusive touch zone x188..238/y368..398 is larger
 *  than the painted icon; never an HTML button or invented glyph. */
export const MINIMAP_CANCEL_ART = Object.freeze({
  record: 'c/RPT1',
  child: 9,
  x: 240,
  y: 400,
  anchor: 0x24,
  w: 20,
  h: 20,
});

/** Validate decoded cancel art shape before painting (pure). */
export function validateMinimapCancelArt(image) {
  if (!image || image.width !== MINIMAP_CANCEL_ART.w || image.height !== MINIMAP_CANCEL_ART.h) {
    throw new Error(
      `minimap cancel: c/RPT1[9] is ${image?.width}x${image?.height}, need ${MINIMAP_CANCEL_ART.w}x${MINIMAP_CANCEL_ART.h}`,
    );
  }
  return true;
}

/**
 * Focus-spotlight radius for a snapshot focus phase (drawMap spotlight:
 * DM_MaskShape 0x346d4 circular clip): persistent 'spot' holds radius 60
 * (0x4fbac..0x4fbe0); 'cancel' expands 60+30*(5-counter) over its 5-tick
 * state-11 run (0x4fc94..0x4fcd4); state-10 'hold' uses 60+20*counter
 * (0x4fcd8..0x4fd20). 'move' (camera still travelling, state 9) and unknown
 * phases draw no mask. Pure over the focus record for unit tests.
 */
export function focusRadiusFor(focus) {
  if (!focus || typeof focus !== 'object') return null;
  if (focus.phase === 'spot') return 60;
  if (focus.phase === 'cancel' && Number.isInteger(focus.counter)) {
    return 60 + 30 * (5 - focus.counter);
  }
  if (focus.phase === 'hold' && Number.isInteger(focus.counter)) {
    return 60 + 20 * focus.counter;
  }
  return null;
}

function resolvePaintPolicy(policy) {
  return policy ?? getActivePatchPolicy();
}

function b268DividerFades(policy, nativeRgb565) {
  return nativeRgb565 === true && policy.isEnabled('ROP1-B268');
}

function fireB268Divider(policy, scaled, alpha) {
  if (!scaled || alpha === 255) return;
  policy.patchFired({
    id: 'ROP1-B268',
    site: 'renderer.titleBannerPlan.dividerGray',
    detail: { alpha, gray: Math.round(163 * alpha / 255) },
  });
}

function bannerSlideFor(counter) {
  if (counter >= 22) return -4 * (23 - counter);
  return counter >= 3 ? -8 : -4 * (5 - counter);
}

function bannerBandAlpha(counter) {
  if (counter === 23 || counter === 1) return 50;
  return counter === 22 || counter === 2 ? 130 : 190;
}

function bannerDecorAlpha(counter) {
  if (counter === 3 || counter === 21) return 50;
  return counter === 4 || counter === 20 ? 150 : 255;
}

/**
 * Map-title banner plan (EvetMgr_drawMapTitle 0x35dd0): the 31px band slides
 * 4px/frame on counters 22-23 (offset -4*(23-c)) and 1-2 (-4*(5-c)), holds
 * -8 for 3..21; band alpha is 50 on 23/1, 130 on 22/2, 190 otherwise.
 * Decorations (icon slot, two lines, bitmap title) paint only for 3..21
 * with color intensity 50 on 21/3, 150 on 20/4, 255 otherwise. Pack1 uses
 * _lcdG half-screen fields: bandY=200-31+slide, icon right edge x60,
 * lines at x66/x77 and opaque RGB(a,a,a) name at (86, bandY+15). Native x66
 * left line is scaled to round(163*a/255) per Approved ROP1-B268 (S04-01).
 * Map_drawMapTitle(1,x,y,0): 1 selects map.name; final 0 means left aligned.
 * The floor image comes from loadRoomFloor's p/RMFL resource. The legacy
 * geometry policy remains the default for unverified callers/packs.
 * Counter 0/null draws nothing (the VM still acknowledges it).
 */
export function titleBannerPlan(counter, showW, showBottom, floor = null, nativeRgb565 = false, policy = null) {
  if (!Number.isInteger(counter) || counter < 1 || counter > 23) return null;
  if (!Number.isFinite(showW) || !Number.isFinite(showBottom)) {
    throw new TypeError('renderer: title banner needs finite showW/showBottom');
  }
  const effectivePolicy = resolvePaintPolicy(policy);
  const slide = bannerSlideFor(counter);
  // Pack1 _lcdG+0x4c/+0x50 are HALF framebuffer width/height, not
  // viewport width/bottom (DM_Initialize 0x34c2c/30). Keep other policies.
  const bandY = (nativeRgb565 ? LOGICAL_HEIGHT >> 1 : showBottom) - 31 + slide;
  const bandAlpha = bannerBandAlpha(counter);
  const half = Math.floor((nativeRgb565 ? LOGICAL_WIDTH >> 1 : showW) / 2);
  const plan = { counter, bandY, bandAlpha, half, decor: null };
  if (counter >= 3 && counter <= 21) {
    const a = bannerDecorAlpha(counter);
    // Approved ROP1-B268 (S04-01): APK keeps badge opaque alpha 0xff and divider grey 0xa3 while DM_SetAlpha(r8) fades; port scales native left-divider grey to round(163*a/255) (32/96) so the banner fades together, legacy keeps rgb(163,163,163).
    const dividerScaled = b268DividerFades(effectivePolicy, nativeRgb565);
    const grayLevel = dividerScaled ? Math.round(163 * a / 255) : 163;
    fireB268Divider(effectivePolicy, dividerScaled, a);
    plan.decor = {
      alpha: a,
      gray: `rgb(${grayLevel},${grayLevel},${grayLevel})`,
      fade: `rgb(${a},${a},${a})`,
      ...(floor !== null && floor !== undefined ? {
        icon: { art: `p/RMFL${floor}`, child: 0, x: half, y: bandY + 2, anchor: 0x21 },
      } : {}),
      line1: { x: half + 6, y0: bandY, y1: bandY + 22 },
      line2: { x: half + 17, y0: bandY + 11, y1: bandY + 30 },
      text: { x: half + 26, y: bandY + 15 },
    };
  }
  return plan;
}

/** Bounded derived-background cache (source URL + invert count -> canvas). */
export const MAX_DERIVED_BACKGROUNDS = 8;
/** Bounded decoded-image cache limits (LRU; protects hot sprites/UI/rooms). */
export const MAX_IMAGE_CACHE_ENTRIES = 256;
export const MAX_IMAGE_CACHE_BYTES = 32 * 1024 * 1024;

function requireContext2d(canvas, options, label = 'renderer') {
  const ctx = typeof canvas?.getContext === 'function'
    ? (options === undefined ? canvas.getContext('2d') : canvas.getContext('2d', options))
    : null;
  if (!ctx) {
    const err = new Error(`${label}: 2D canvas context unavailable`);
    err.code = 'CANVAS_2D_UNAVAILABLE';
    throw err;
  }
  return ctx;
}

function closeBitmapSafe(bitmap) {
  if (bitmap && typeof bitmap.close === 'function') {
    try { bitmap.close(); } catch { /* best-effort release */ }
  }
}

function surfaceByteWeight(surface) {
  const w = Number(surface?.width);
  const h = Number(surface?.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return 0;
  return Math.trunc(w) * Math.trunc(h) * 4;
}

/** DM_FillRectRGB 0x34674 packs each channel by truncation
 *  ((R>>3)<<11)|((G>>2)<<5)|(B>>3). Expanded back to the port raster that is
 *  (R5<<3, G6<<2, B5<<3): 160 stays 160, 120 stays 120, 255 becomes 248/252/248. */
function paintExactRgb565Fill(ctx, color) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  if (width <= 0 || height <= 0) return;
  const red = (color[0] >> 3) << 3;
  const green = (color[1] >> 2) << 2;
  const blue = (color[2] >> 3) << 3;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${red},${green},${blue})`;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
}

const hasDocument = () => typeof document !== 'undefined';

/** Decode one PNG byte response into a keyed canvas (Pack 1 tRNS policy). */
async function decodePngCanvas(url, { discardGamma, keepTrns, nativePng565, policy, signal }) {
  const response = await (signal ? fetch(url, { signal }) : fetch(url));
  if (signal?.aborted) throw signal.reason;
  if (!response.ok) throw new Error(`renderer: cannot fetch ${url}`);
  const raw = new Uint8Array(await response.arrayBuffer());
  if (signal?.aborted) throw signal.reason;
  // Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; for Pack 1 PNGs the port honours tRNS alpha while keeping the 0xF81F magenta key transparent.
  const stripped = stripPngTrns(raw, { discardGamma, keepTrns }).bytes;
  if (keepTrns) {
    policy.patchFired({
      id: 'ROP1-B143',
      site: 'renderer.loadImage.pngTrns',
      detail: { url, discardGamma },
    });
  }
  const bitmap = await createImageBitmap(new Blob([stripped], { type: 'image/png' }));
  try {
    if (signal?.aborted) throw signal.reason;
    return keyedCanvas(bitmap, { nativeRgb565: nativePng565, preserveAlpha: keepTrns, policy });
  } finally {
    closeBitmapSafe(bitmap);
  }
}

/** Restore genuine 0x0000 palette entries to opaque black (Approved ROP1-B142). */
async function decodePackedOpaqueCanvas(url, { policy, signal }) {
  const response = await (signal ? fetch(url, { signal }) : fetch(url));
  if (signal?.aborted) throw signal.reason;
  if (!response.ok) throw new Error(`renderer: cannot fetch ${url}`);
  const raw = new Uint8Array(await response.arrayBuffer());
  if (signal?.aborted) throw signal.reason;
  // Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; for Pack 1 packed images the port restores genuine 0x0000 entries to opaque black while keeping the first 0xF81F key transparent.
  const fixed = restorePackedOpaqueBlack(raw, { policy }).bytes;
  const bitmap = await createImageBitmap(new Blob([fixed], { type: 'image/png' }));
  try {
    if (signal?.aborted) throw signal.reason;
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    requireContext2d(canvas, { willReadFrequently: true }, 'renderer:loadImage').drawImage(bitmap, 0, 0);
    return canvas;
  } finally {
    closeBitmapSafe(bitmap);
  }
}

/** Plain `<img>` decode path for packed-origin art without the B142 rewrite. */
async function decodePlainCanvas(url, signal) {
  const bitmap = await (signal ? loadBitmap(url, signal) : loadBitmap(url));
  try {
    if (signal?.aborted) throw signal.reason;
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    requireContext2d(canvas, { willReadFrequently: true }, 'renderer:loadImage').drawImage(bitmap, 0, 0);
    return canvas;
  } finally {
    closeBitmapSafe(bitmap);
  }
}

/** Pick the decode path for one requested format/policy combination. */
async function decodeImageSource(url, format, options) {
  const { discardGamma, keepTrns, nativePng565, restoreBlack, policy, signal } = options;
  if (!hasDocument()) throw new Error('renderer: no document');
  if (format === 'png') {
    return decodePngCanvas(url, { discardGamma, keepTrns, nativePng565, policy, signal });
  }
  if (format === 'rgb565-indexed' && restoreBlack
    && typeof fetch === 'function' && typeof createImageBitmap === 'function') {
    return decodePackedOpaqueCanvas(url, { policy, signal });
  }
  return decodePlainCanvas(url, signal);
}

/** Apply the optional asset-load timeout around one decode task. */
function loadWithTimeout(load, { timeoutMs, url, controller }) {
  if (timeoutMs <= 0) return load;
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const settle = (finish, value) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      finish(value);
    };
    timer = setTimeout(() => {
      const error = new Error(`renderer: image load timed out after ${timeoutMs} ms: ${url}`);
      error.name = 'TimeoutError';
      try {
        controller.abort(error);
      } finally {
        settle(reject, error);
      }
    }, timeoutMs);
    load.then(value => settle(resolve, value), error => settle(reject, error));
  });
}

/** Cache key for one decoded image; the policy suffixes keep modes separate. */
function imageCacheKey(url, { discardGamma, nativePng565, packSuffix, policySuffix }) {
  const gamma = discardGamma ? '::native-png-gamma' : '';
  const native565 = nativePng565 ? '::native-png-565' : '';
  return `${url}${gamma}${native565}${packSuffix}${policySuffix}`;
}

/** Strict-mode cache suffix: only the disabled Pack 1 policy adds one. */
function imageStrictPolicySuffix({ usePack1, format, keepTrns, restoreBlack }) {
  if (!usePack1) return '';
  const strictTrns = format === 'png' && !keepTrns;
  const strictBlack = format === 'rgb565-indexed' && !restoreBlack;
  return `${strictTrns ? '::strict-b143' : ''}${strictBlack ? '::strict-b142' : ''}`;
}

/** Build a loadImage options bag from only the explicitly supplied fields;
 *  an empty bag collapses to undefined so the caller keeps its defaults. */
function imageLoadOptions({ discardGamma, policy } = {}) {
  const options = {};
  if (discardGamma !== undefined) options.discardGamma = discardGamma;
  if (policy !== undefined && policy !== null) options.policy = policy;
  return Object.keys(options).length > 0 ? options : undefined;
}

/** Load one optional manifest item, or null when the record is absent. */
function loadImageItem(renderer, item, options) {
  return item ? renderer.loadImage(item.url, item.format, options) : null;
}

/** Load every item of one optional manifest group in parallel. */
function loadImageGroup(renderer, items, options) {
  if (!items) return null;
  return Promise.all(items.map(item => renderer.loadImage(item.url, item.format, options)));
}

/** Placed-sprite image options: an explicit nativePngGamma plus map policy. */
function mapSpriteImageOptions(showMap) {
  if (!showMap) return undefined;
  const gamma = typeof showMap.nativePngGamma === 'boolean' ? showMap.nativePngGamma : undefined;
  return imageLoadOptions({ discardGamma: gamma, policy: showMap.patchPolicy });
}

/** The composed-scene map, unless this build skips the map layer. */
function sceneMapFor(state) {
  if (!state.map || state.skipMap) return null;
  return state.map;
}

/** Shaken show geometry for the composed-scene path (Pack 1 supplies it). */
function sceneMapGeometry(showMap) {
  if (!showMap) return null;
  const geometry = viewportGeometry(showMap.mapW, showMap.mapH, showMap.camera?.x, showMap.camera?.y);
  // Only the Pack1 host supplies nativeShake. Other packs/callers keep
  // their existing geometry; the still show-box clip is not displaced.
  if (showMap.nativeShake) {
    geometry.originX += Number.isInteger(showMap.nativeShake.dx) ? showMap.nativeShake.dx : 0;
    geometry.originY += Number.isInteger(showMap.nativeShake.dy) ? showMap.nativeShake.dy : 0;
  }
  return geometry;
}

/** Map-title badge: a URL decodes, an already-decoded canvas passes through. */
function titleBadgeAsset(renderer, titleBadge) {
  if (!titleBadge) return null;
  if (titleBadge.url) return renderer.loadImage(titleBadge.url, titleBadge.format, undefined);
  return typeof titleBadge.width === 'number' ? titleBadge : null;
}

/** Sprite image grids for one map, resolving every part image in parallel. */
function loadMapSpriteImages(renderer, showMap, options) {
  if (!showMap) return [];
  return Promise.all(showMap.sprites.map(sprite => Promise.all(
    sprite.images.map(item => renderer.loadImage(item.url, item.format, options)),
  )));
}

export class Renderer {
  constructor(canvas, {
    nativeRgb565Presentation = false,
    assetLoadTimeoutMs = 0,
    maxCacheEntries = MAX_IMAGE_CACHE_ENTRIES,
    maxCacheBytes = MAX_IMAGE_CACHE_BYTES,
  } = {}) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new TypeError('Renderer needs a canvas element');
    }
    this.canvas = canvas;
    this.canvas.width = LOGICAL_WIDTH;
    this.canvas.height = LOGICAL_HEIGHT;
    // willReadFrequently: the pack-2 effect blends (multiply / tone / invert), the
    // pack-4 QTE/battle/timer painters and the harness oracles read this context
    // back every frame (getImageData); without the hint Chromium warns and keeps
    // a GPU-backed canvas that makes every readback a slow sync copy.
    this.presentation = native565SurfaceFor(canvas, { enabled: nativeRgb565Presentation });
    this.rasterCanvas = this.presentation?.raster ?? canvas;
    this.ctx = this.presentation?.ctx ?? requireContext2d(canvas, { willReadFrequently: true }, 'renderer');
    this.ctx.imageSmoothingEnabled = false;
    this.cache = new Map();
    this.cacheMeta = new Map();
    this.cacheBytes = 0;
    this.maxCacheEntries = Number.isInteger(maxCacheEntries) && maxCacheEntries > 0
      ? maxCacheEntries : MAX_IMAGE_CACHE_ENTRIES;
    this.maxCacheBytes = Number.isFinite(maxCacheBytes) && maxCacheBytes > 0
      ? maxCacheBytes : MAX_IMAGE_CACHE_BYTES;
    this.assetLoadTimeoutMs = Number.isFinite(assetLoadTimeoutMs) && assetLoadTimeoutMs > 0
      ? assetLoadTimeoutMs : 0;
    this.nativeImagePixels = new WeakMap();
    this.host = null;
    this.font = null;
    this.lastBgm = null;
    this.generation = 0;
    this.paintPolicy = null;
    // Derived (inverted) backgrounds: immutable source cache entries are
    // never mutated; conversions are cached per source URL + op count.
    this.bgDerived = new Map();
  }

  /** Evict least-recently-used image cache entries once entry/byte limits are exceeded. */
  evictImageCache(protectKey = null) {
    while (this.cache.size > this.maxCacheEntries || this.cacheBytes > this.maxCacheBytes) {
      let victim = null;
      for (const candidate of this.cache.keys()) {
        if (candidate === protectKey) continue;
        const meta = this.cacheMeta.get(candidate);
        if (!meta || meta.settled) {
          victim = candidate;
          break;
        }
      }
      if (victim === null) {
        for (const candidate of this.cache.keys()) {
          if (candidate !== protectKey) {
            victim = candidate;
            break;
          }
        }
      }
      if (victim === null) break;
      const meta = this.cacheMeta.get(victim);
      this.cache.delete(victim);
      this.cacheMeta.delete(victim);
      if (meta) {
        if (meta.bytes > 0) this.cacheBytes = Math.max(0, this.cacheBytes - meta.bytes);
        closeBitmapSafe(meta.surface);
      }
    }
  }

  /** Drop cached decoded images cleanly, closing any cached ImageBitmaps. */
  clearImageCache() {
    for (const meta of this.cacheMeta.values()) {
      closeBitmapSafe(meta.surface);
    }
    this.cache.clear();
    this.cacheMeta.clear();
    this.cacheBytes = 0;
    for (const surface of this.bgDerived.values()) {
      closeBitmapSafe(surface);
    }
    this.bgDerived.clear();
  }

  /** Present only after the current owner has composed its final overlay. */
  present() {
    return this.presentation?.present() ?? false;
  }

  /** Install a physical presenter after its display layout exists (pack 2:
   *  attachRop2Display runs after the pack boot). The Canvas2D context keeps
   *  owning the 240x400 working raster and input. */
  installPresentation(presentation) {
    if (this.presentation || !presentation) return false;
    this.presentation = presentation;
    return true;
  }

  setEffectsHost(host) {
    this.host = host;
  }

  /**
   * Install the recovered bitmap font (live font-api.md). Required before
   * any text paint; missing glyphs get the font's diagnostic box.
   */
  setFont(font) {
    this.font = font || null;
  }

  /** Draw one run with the recovered font (align left/center/right).
   *  Centered/right pens use the native anchored width 1+Σadvances for a
   *  nonempty string (HF_GetWidth2 0x470f4 `mov r7,#1`;
   *  ItemData_DrawTextAnchor 0x4a638 anchor2 x-width / anchor1 x-(width>>1);
   *  HF_DrawTextAnchorH2 anchor1 0x48954..0x4896c): left = x-(w>>1) /
   *  x-w with w = 1+Σ, 0 for the empty string. */
  drawRunText(text, x, y, color, align = 'left') {
    if (!this.font) throw new Error('renderer: recovered font required for text');
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('renderer: drawRunText x/y must be finite');
    let left = x;
    if (align === 'center' || align === 'right') {
      const width = this.font.measureLine(text).width;
      const nativeWidth = width === 0 ? 0 : width + 1;
      left = align === 'center' ? x - (nativeWidth >> 1) : x - nativeWidth;
    }
    this.font.drawLine(this.ctx, text, left, y, { color: color || '#fff' });
  }

  /**
   * Load and cache an image. PNG-origin art is fetched as bytes, decoded
   * (stripping tRNS for Packs 2-6, preserving tRNS alpha for Pack 1 per
   * Approved ROP1-B143 (S20-02)), then given the native RGB565 magenta key.
   * Packed-origin art carries alpha from extraction; Pack 1 restores genuine
   * 0x0000 palette entries to opaque black per Approved ROP1-B142 (S20-01).
   * Both Pack 1 branches honour the active or explicit PatchPolicy. The
   * default `'patched'` keys stay byte-identical (`...::native-png-gamma`);
   * only the disabled policy adds `::strict-b143`/`::strict-b142`, so a policy
   * toggle can never return a canvas decoded under the other mode.
   */
  loadImage(url, format, { discardGamma = false, nativeRgb565 = false, pack1, policy = null } = {}) {
    const nativePng565 = format === 'png' && nativeRgb565;
    const defaultPack1 = isPack1AssetUrl(url);
    const usePack1 = typeof pack1 === 'boolean' ? pack1 : defaultPack1;
    const effectivePolicy = resolvePaintPolicy(policy);
    const keepTrns = usePack1 && format === 'png' && effectivePolicy.isEnabled('ROP1-B143');
    const restoreBlack = usePack1 && format === 'rgb565-indexed' && effectivePolicy.isEnabled('ROP1-B142');
    const packSuffix = usePack1 === defaultPack1 ? '' : (usePack1 ? '::pack1' : '::legacy-pack');
    const policySuffix = imageStrictPolicySuffix({ usePack1, format, keepTrns, restoreBlack });
    const key = imageCacheKey(url, { discardGamma, nativePng565, packSuffix, policySuffix });
    const cached = this.cache.get(key);
    if (cached) {
      // Refresh LRU position so hot sprites/UI/active-room art stay resident.
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }
    const timeoutMs = this.assetLoadTimeoutMs;
    const controller = timeoutMs > 0 ? new AbortController() : null;
    const load = decodeImageSource(url, format, {
      discardGamma, keepTrns, nativePng565, restoreBlack, policy: effectivePolicy, signal: controller?.signal,
    });
    const task = loadWithTimeout(load, { timeoutMs, url, controller });
    this.trackImageTask(key, task);
    return task;
  }

  /** LRU bookkeeping for one decode task: byte budget plus failed-load eviction. */
  trackImageTask(key, task) {
    const prevMeta = this.cacheMeta.get(key);
    if (prevMeta) {
      if (prevMeta.bytes > 0) this.cacheBytes = Math.max(0, this.cacheBytes - prevMeta.bytes);
      closeBitmapSafe(prevMeta.surface);
    }
    const meta = { task, surface: null, bytes: 0, settled: false };
    this.cache.set(key, task);
    this.cacheMeta.set(key, meta);
    this.evictImageCache(key);
    // Track resolved bytes for LRU budgeting and evict rejected loads so a
    // transient failure never poisons the cache.
    task.then((surface) => {
      if (this.cache.get(key) !== task) {
        closeBitmapSafe(surface);
        return;
      }
      const bytes = surfaceByteWeight(surface);
      meta.surface = surface;
      meta.bytes = bytes;
      meta.settled = true;
      this.cacheBytes += bytes;
      this.evictImageCache(key);
    }, () => {
      try {
        if (this.cache.get(key) === task) {
          this.cache.delete(key);
          this.cacheMeta.delete(key);
        }
      } catch { /* eviction is best-effort */ }
    });
  }

  /**
   * Normalized inversion op count from a scene/map background state.
   * Accepts the cumulative `invertCount`; falls back to the legacy
   * boolean `mapInverted` (true == 1 op) for old states. Never negative.
   */
  invertCountOf(state) {
    if (state === null || typeof state !== 'object') return 0;
    const raw = state.invertCount;
    if (raw !== undefined && raw !== null) return validateInvertCount(raw);
    return state.mapInverted === true ? 1 : 0;
  }

  /**
   * Derived background for the native cumulative inversion: a NEW canvas
   * converted `count` times through the RGB565 path, leaving the cached
   * source untouched (no cross-session contamination). Only the background
   * is converted; sprites/text/UI paint from their own art. Results are
   * cached per source URL + count (bounded; oldest evicted first).
   */
  derivedBackground(source, url, count) {
    validateInvertCount(count);
    if (count === 0) return source;
    if (!source || typeof source.width !== 'number' || typeof source.getContext !== 'function') {
      throw new TypeError('renderer: derivedBackground needs a source canvas');
    }
    const key = `${url}::${count}`;
    const hit = this.bgDerived.get(key);
    if (hit) return hit;
    if (!hasDocument()) throw new Error('renderer: no document');
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = requireContext2d(canvas, { willReadFrequently: true }, 'renderer:derivedBackground');
    ctx.drawImage(source, 0, 0);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    frame.data.set(deriveInvertedRgba(frame.data, count));
    ctx.putImageData(frame, 0, 0);
    this.bgDerived.set(key, canvas);
    while (this.bgDerived.size > MAX_DERIVED_BACKGROUNDS) {
      const oldest = this.bgDerived.keys().next();
      if (oldest.done) break;
      const evicted = this.bgDerived.get(oldest.value);
      this.bgDerived.delete(oldest.value);
      closeBitmapSafe(evicted);
    }
    return canvas;
  }

  getNativeImagePixels(source, label = 'renderer:getNativeImagePixels') {
    let raster = this.nativeImagePixels.get(source);
    if (!raster) {
      raster = {
        w: source.width,
        h: source.height,
        data: requireContext2d(source, { willReadFrequently: true }, label).getImageData(0, 0, source.width, source.height).data,
      };
      this.nativeImagePixels.set(source, raster);
    }
    return raster;
  }

  drawNativeAlphaImage(source, x, y, alpha) {
    const raster = this.getNativeImagePixels(source, 'renderer:drawNativeAlphaImage');
    paintNativeAlphaImage(this.ctx, raster, x, y, Math.round(alpha * 255));
  }

  drawNativeScreenImageClip(source, x, y, crop) {
    const raster = this.getNativeImagePixels(source, 'renderer:drawNativeScreenImageClip');
    paintNativeScreenImageClip(this.ctx, raster, x, y, crop);
  }

  drawAnchored(source, x, y, anchor, alpha = 1, nativeAlpha = false) {
    const [left, top] = applyAnchor(x, y, source.width, source.height, anchor);
    if (nativeAlpha && alpha !== 1) {
      this.drawNativeAlphaImage(source, Math.round(left), Math.round(top), alpha);
      return;
    }
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(source, Math.round(left), Math.round(top));
    this.ctx.globalAlpha = 1;
  }

  /** Draw sprite parts; part images resolve 0-based, offsets apply directly.
   * Per-part anchor flags are unproven, so top-left placement is used and
   * flagged provisional in the handoff notes. */
  drawSpriteParts(images, parts, originX, originY, alpha = 1, nativeAlpha = false, nativeGbm = false) {
    this.ctx.globalAlpha = alpha;
    for (const part of parts) {
      // Gbm_DrawGbmImg (0x3f0a4..c8) returns for a null bank or an
      // index >= its count. Ordinary sprite banks retain strict errors.
      if (nativeGbm && part.image >= images.length) continue;
      const source = images[part.image];
      if (!source) throw new Error(`renderer: sprite part images[${part.image}] missing`);
      if (nativeAlpha && alpha !== 1) this.drawNativeAlphaImage(source, Math.round(originX + part.x), Math.round(originY + part.y), alpha);
      else this.ctx.drawImage(source, Math.round(originX + part.x), Math.round(originY + part.y));
    }
    this.ctx.globalAlpha = 1;
  }

  drawText(op) {
    this.drawRunText(op.text, op.x, op.y, op.color || '#fff', 'center');
  }

  clear() {
    this.ctx.globalAlpha = 1;
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  async render(state) {
    if (!state || typeof state.screen !== 'string') throw new TypeError('renderer: state.screen required');
    const generation = ++this.generation;
    if (state.bgm !== undefined && state.bgm !== this.lastBgm) {
      this.lastBgm = state.bgm;
      if (this.host && state.bgm !== null) this.host.playBg(state.bgm);
    }
    if (state.screen === 'title') return this.renderTitle(state, generation);
    if (state.screen === 'map') return this.renderMap(state, generation);
    if (state.screen === 'scene') return this.renderScene(state, generation);
    if (state.screen === 'status') return this.renderStatus(state);
    throw new Error(`renderer: unknown screen ${state.screen}`);
  }

  /** A render that lost its generation aborts before touching context. */
  current(generation) {
    return generation === this.generation;
  }

  /**
   * Invalidate any pending overlay/scene work without painting. Modal
   * close/forceClose must call this so a deferred overlay resolving after
   * close goes stale even when no later scene repaint follows (e.g. a busy
   * paint skipped the repair, or forceClose owns no repaint).
   */
  invalidate() {
    this.generation += 1;
    return this.generation;
  }

  async renderTitle(state, generation) {
    // Resolve every asset first in parallel; painting below is fully synchronous.
    // Original title PNG decoding ignores gAMA; leave other screen/pack
    // image-cache entries untouched until their own decoder audit.
    const loadTitleImage = item => this.loadImage(item.url, item.format, { discardGamma: true });
    const [background, group, corner, spriteImages] = await Promise.all([
      loadTitleImage(state.background),
      Promise.all(state.group.map(loadTitleImage)),
      loadTitleImage(state.corner),
      Promise.all(state.ops.map((op) => (op.op === 'sprite' ? Promise.all(op.images.map(loadTitleImage)) : null))),
    ]);
    if (!this.current(generation)) return 'stale';
    this.clear();
    this.drawAnchored(background, state.backgroundAnchor.x, state.backgroundAnchor.y, state.backgroundAnchor.anchor);
    state.ops.forEach((op, index) => {
      if (op.op === 'sprite') {
        this.drawSpriteParts(spriteImages[index], op.parts, op.x, op.y, op.alpha, true);
      } else if (op.op === 'image') {
        this.drawAnchored(group[op.index], op.x, op.y, op.anchor, op.alpha, true);
      } else if (op.op === 'corner') {
        this.drawAnchored(corner, op.x, op.y, op.anchor, op.alpha);
      } else if (op.op === 'text') {
        this.drawText(op);
      } else {
        throw new Error(`renderer: unknown title op ${op.op}`);
      }
    });
    return 'painted';
  }

  async renderMap(state, generation) {
    const geometry = viewportGeometry(state.mapW, state.mapH, state.camera?.x, state.camera?.y);
    // Resolve every asset first in parallel; the clip scope below holds no awaits.
    // Keep the default gamma key unchanged and omit the bag entirely when
    // neither the native gamma nor a policy is requested.
    const imageOptions = imageLoadOptions({
      discardGamma: state.nativePngGamma === true ? true : undefined,
      policy: state.patchPolicy,
    });
    const [background, spriteImages, cursor] = await Promise.all([
      this.loadImage(state.background.url, state.background.format, imageOptions),
      Promise.all(state.sprites.map((sprite) => Promise.all(sprite.images.map((item) => this.loadImage(item.url, item.format, imageOptions))))),
      this.loadCursor(state.cursor, {
        nativeRgb565: state.nativeCursorBoundary === true && !this.presentation,
      }),
    ]);
    if (!this.current(generation)) return null;
    this.clear();
    const bgForPaint = this.derivedBackground(background, state.background.url, this.invertCountOf(state));
    this.paintMap(geometry, bgForPaint, spriteImages, state.sprites, state.markers, { cursor, covered: state.covered === true });
    return geometry;
  }

  /**
   * Resolve one original cursor descriptor to paint-ready canvases.
   * Returns null for absent/hidden/empty cursors (draw nothing, never a
   * placeholder). All loads happen BEFORE the shared context is touched,
   * so a failing cursor image aborts the whole frame via the caller's
   * stale/throw path instead of a partial scene paint.
   */
  async loadCursor(cursor, { nativeRgb565 = false } = {}) {
    if (!cursor || typeof cursor !== 'object') return null;
    if (cursor.kind === 'sprite') {
      if (!Array.isArray(cursor.images) || !Array.isArray(cursor.parts) || cursor.parts.length === 0) return null;
      if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return null;
      const images = await Promise.all(cursor.images.map((item) => this.loadImage(item.url, item.format, { nativeRgb565 })));
      return { kind: 'sprite', images, parts: cursor.parts, x: cursor.x, y: cursor.y };
    }
    if (cursor.kind === 'icon') {
      if (!cursor.image || typeof cursor.image.url !== 'string') return null;
      if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return null;
      const image = await this.loadImage(cursor.image.url, cursor.image.format, { nativeRgb565 });
      return { kind: 'icon', image, x: cursor.x, y: cursor.y, anchor: cursor.anchor ?? 8 };
    }
    return null;
  }

  /** Synchronous map paint inside the viewport clip (no awaits). */
  // Approved ROP1-B285 (S04-01): APK DM_MaskShape 0x3473c blackens (cx+r,cy)/(cx,cy+r) via the half-open [cx-r,cx+r) square; pack 1 paints the closed disc instead, other packs keep closedDisc=false.
  paintMask(x, y, radius, clip, closedDisc = false) {
    paintNativeMask(this.ctx, x, y, radius, clip, { closedDisc, policy: this.paintPolicy ?? null });
  }

  paintMap(geometry, background, spriteImages, sprites, markers, options = {}) {
    // Native drawMap 0x4f71c blacks the whole screen at 0x4f764, then returns
    // at 0x4fa9c while camera+0x4c (persistent cover) is set: no map, sprites,
    // cursor, or effects. The caller's clear() already owns the black frame.
    if (options.covered === true) return;
    const priorPolicy = this.paintPolicy;
    this.paintPolicy = resolvePaintPolicy(options.patchPolicy);
    this.ctx.save();
    try {
      const showX = geometry.mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - geometry.displayedW) >> 1);
      const showY = geometry.mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - geometry.displayedH) >> 1);
      const clipShow = () => {
        this.ctx.beginPath();
        this.ctx.rect(showX, showY, geometry.displayedW, geometry.displayedH);
        this.ctx.clip();
      };
      const withShowClip = paint => {
        this.ctx.save();
        try { clipShow(); paint(); } finally { this.ctx.restore(); }
      };
      const placedClip = resolvePlacedSpriteClip({
        effect: options.mapEffect,
        nativeShake: options.nativeShake, shakeActive: shakeActiveFor(options.nativeShake, options.nativeShakeActive === true),
        policy: this.paintPolicy,
        spriteCount: sprites.length,
        overhang: placedSpriteOverhangFor(options.nativeShake, options.nativeShakeActive === true, geometry, spriteImages, sprites,
          { x: showX, y: showY, w: geometry.displayedW, h: geometry.displayedH }),
      });
      const topLeft = worldToScreen(0, 0, geometry);
      // drawMap stores show-camera before applying +0x42/+0x43 shake;
      // DM_MaskShape uses that still origin (0x4fc48..60, 0x4fc9c..ccc).
      // Pack1 opts in; other callers retain their existing mask geometry.
      const maskGeometry = options.nativeShake ? { ...geometry,
        originX: geometry.originX - (Number.isInteger(options.nativeShake.dx) ? options.nativeShake.dx : 0),
        originY: geometry.originY - (Number.isInteger(options.nativeShake.dy) ? options.nativeShake.dy : 0),
      } : geometry;
      // Native initial-load mirror (loadMapImage): horizontal/vertical
      // flips apply to the background image only, never to sprites,
      // hit rects, or world coordinates.
      const flipH = options.flipH === true;
      const flipV = options.flipV === true;
      this.ctx.save();
      try {
        clipShow();
        if (flipH || flipV) {
          this.ctx.save();
          try {
            this.ctx.translate(Math.round(topLeft.x), Math.round(topLeft.y));
            this.ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
            this.ctx.drawImage(background, flipH ? -background.width : 0, flipV ? -background.height : 0);
          } finally { this.ctx.restore(); }
        } else {
          this.ctx.drawImage(background, Math.round(topLeft.x), Math.round(topLeft.y));
        }
      } finally { this.ctx.restore(); }
      sprites.forEach((sprite, index) => {
        const at = worldToScreen(sprite.x, sprite.y, geometry);
        // Native ordinary MI sprite parts may overhang a small room into
        // its black margin. Keep the clip for all other owners/packs.
        // Approved ROP1-B286 (S04-02): the APK draws placed sprites unclipped (drawMap 0x4f9e4..0x4fa0c) while the cover body (0x4fe00..0x50258) stays inside the show rect, so overhanging pixels stay lit beside the black cover; pack 1 clips placed sprites to the room rect while a coverIn/coverOut wipe runs so the wipe covers the whole room, normal play/shake/blind/flash keep the overhang.
        // Approved ROP1-B347 (S04-V03): the APK clips the shaken background to the show rect (drawMap 0x4f7b4..0x4f870) but draws shake-shifted sprites unclipped (0x4f9e4..0x4fa0c), so flush sprites protrude into the margins; the port clips placed sprites while shake is active, keeping the rest overhang native.
        // S04-V02: Approved ROP1-B99's symmetric shakeX (dx +1..+5) pushes M20 sp2 past the right edge; the same shake-active clip keeps the pillarbox black.
        // Approved ROP1-B380 (S03-01): APK paints placed sprites with only the LCD clip so 8 sprites overhang into the margin; pack 1 clips them to the room picture at rest too. Delta is exactly the 11 rest rows [91,91,24,24,32,45,124,124,15,15,45] at show (17,97,206,206) for maps 17/3, 20/1, 20/4, 20/6, 21/1, 114/1, 115/0 (see tests/rop-audit-fast-rop1-room-visibility.test.js B380_ROWS).
        this.ctx.save();
        try {
          if (placedClip.clip) clipShow();
          this.drawSpriteParts(spriteImages[index], sprite.parts, at.x, at.y, 1);
        } finally { this.ctx.restore(); }
      });
      // Native drawMap 0x4f71c map effects (procCamera states 3/5/6/7/8):
      // flash 0x4ff20..0x4ff9c, blind 0x4fd24..0x4fdfc,
      // cover 0x4fe00..0x50258. Driven by the VM transient mapFx
      // (snapshot().mapEffect); null draws nothing.
      const paintMapSuffix = (mapEffect, focusSpot) => withShowClip(() => {
        if (mapEffect) this.paintMapEffect(mapEffect, geometry, options.nativeCursorBoundary === true, this.paintPolicy);
        else if (options.nativeShake) {
          // drawMap state4 (0x4fe58, 0x50320..0x50460) covers the full
          // offset, not merely the source-image overflow. This runs after
          // sprites/cursor/target badge and before persistent focus.
          const dx = Number.isInteger(options.nativeShake.dx) ? options.nativeShake.dx : 0;
          const dy = Number.isInteger(options.nativeShake.dy) ? options.nativeShake.dy : 0;
          const cameraX = showX - maskGeometry.originX;
          const cameraY = showY - maskGeometry.originY;
          const maxX = Math.max(0, geometry.mapW - geometry.displayedW);
          const maxY = Math.max(0, geometry.mapH - geometry.displayedH);
          this.ctx.fillStyle = '#000';
          // Approved ROP1-B325 (S04-01): drawMap's state-4 strip is always |shakeX| wide (0x503c8..0x50460) even though the shifted blit (0x4f7cc..0x4f7fc) leaves fewer columns uncovered (map 101 camera 4: dx=-5 covers x 0..238 but blackens 235..239). Pack 1 blackens only the uncovered columns; other packs keep the native |dx| strip.
          const approvedB325 = options.nativeShake.approvedB325 === true;
          if (dx > 0 && cameraX - dx < 0) {
            const w = approvedB325 ? dx - cameraX : dx;
            if (w > 0) this.ctx.fillRect(showX, showY, w, geometry.displayedH);
          } else if (dx < 0 && cameraX - dx > maxX) {
            const w = approvedB325 ? cameraX - dx - maxX : -dx;
            if (w > 0) this.ctx.fillRect(showX + geometry.displayedW - w, showY, w, geometry.displayedH);
          }
          paintVerticalShakeStrip(this.ctx, geometry, { showX, showY, dy, cameraY, maxY }, options);
        }
        // Native DM_MaskShape uses four RGB565 darkening bands around an
        // integer circle. The steady 'spot' stays on the stored focus
        // point (drawMap 0x4fbac..0x4fbe0 loads [cam,#0x38/#0x3c]); stale
        // cursor aliases on the record are ignored. Pack1 applies this
        // after Cursor_drawCursor and map effects, before the HUD.
        if (focusSpot) {
          const radius = focusRadiusFor(focusSpot);
          if (radius !== null) {
            const at = worldToScreen(focusSpot.x, focusSpot.y, maskGeometry);
            // Pack1 DM_MaskShape covers the full LCD, including ordinary
            // sprite parts overhanging a small room. putImageData ignores
            // the Canvas clip, so its explicit bounds remain necessary.
            // Approved ROP1-B285 (S04-01): focus spot threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeFocusLcdClip it keeps the native half-open square.
            this.paintMask(at.x, at.y, radius,
              options.nativeFocusLcdClip === true
                ? { x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }
                : { x: showX, y: showY, w: geometry.displayedW, h: geometry.displayedH },
              options.nativeFocusLcdClip === true);
          }
        }
      });
      if (options.nativeCursorBoundary !== true) paintMapSuffix(options.mapEffect, options.focusSpot);
      withShowClip(() => {
        // Cursor-centered flashlight mask (opcode 5): black everything
        // except the circular opening at the cursor.
        // Native drawMap (0x4fbe4..0x4fb38) tests camera[0x4e] and applies
        // DM_MaskShape BEFORE Cursor_drawCursor, so cursor art paints ON TOP of the mask.
        if (options.flashlight) {
          const at = worldToScreen(options.flashlight.x, options.flashlight.y, maskGeometry);
          // Approved ROP1-B285 (S04-01): flashlight threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeCursorBoundary it keeps the native half-open square.
          this.paintMask(at.x, at.y, options.flashlight.radius,
            // DM_MaskShape 0x3473c..0x347c0 uses the full LCD bounds.
            options.nativeCursorBoundary === true
              ? { x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }
              : { x: showX, y: showY, w: geometry.displayedW, h: geometry.displayedH },
            options.nativeCursorBoundary === true);
        }
        // Original room cursor (native Map_draw paints it after ordinary
        // map objects and after the flashlight/spotlight mask): examine/foot
        // sprite parts use their encoded top-left offsets, the selected item
        // icon uses its anchor-8 origin; the world->screen transform applies exactly once.
        // Absent/empty cursors draw nothing.
        if (options.nativeCursorBoundary !== true) this.paintCursor(geometry, options.cursor ?? null);
      });
      if (options.nativeCursorBoundary === true) {
        // drawMap 0x4fb38 -> Cursor_drawCursor uses the LCD bounds, not the
        // small room's show rectangle. Foot confirmation frame6/7 can
        // overhang its bottom by two pixels (saved native row6948).
        this.paintCursor(geometry, options.cursor ?? null);
        // Pack1 drawMap: Cursor_drawCursor may synchronously install an
        // event owner. Only the remaining effect/focus stages see its new
        // state; do not rebuild the scene or run EventMgr_Render here.
        const suffix = options.nativeCursorPaint?.();
        // Map_drawImgSelPerson uses LCD coordinates, including the margin
        // above small rooms; it must not inherit the room's show clip.
        options.nativeBadgePaint?.();
        paintMapSuffix(suffix ? suffix.mapEffect : options.mapEffect,
          suffix ? suffix.focusSpot : options.focusSpot);
      }
      clipShow();
      this.ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      this.ctx.lineWidth = 1;
      for (const marker of markers || []) {
        const at = worldToScreen(marker.x, marker.y, geometry);
        this.ctx.strokeRect(at.x - 3.5, at.y - 3.5, 7, 7);
      }
    } finally {
      this.ctx.restore();
      this.paintPolicy = priorPolicy;
    }
  }

  /** Synchronous original-cursor paint; the caller owns its clip policy. */
  paintCursor(geometry, cursor) {
    if (!cursor || typeof cursor !== 'object') return;
    if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return;
    if (cursor.kind === 'sprite') {
      if (!Array.isArray(cursor.images) || !Array.isArray(cursor.parts) || cursor.parts.length === 0) return;
      const at = worldToScreen(cursor.x, cursor.y, geometry);
      this.drawSpriteParts(cursor.images, cursor.parts, at.x, at.y, 1);
      return;
    }
    if (cursor.kind === 'icon') {
      if (!cursor.image) return;
      const at = worldToScreen(cursor.x, cursor.y, geometry);
      this.drawAnchored(cursor.image, at.x, at.y, cursor.anchor ?? 8, 1);
    }
  }

  /**
   * Synchronous map-effect paint inside the viewport clip (no awaits).
   * Follows drawMap 0x4f71c over the VM transient mapFx
   * (snapshot().mapEffect { kind, type, mode, speed, counter, total }):
   * - flash (Map_SetEffFlash 0x4e97c, camera state 3): on even counter
   *   frames (0x4ff20..0x4ff9c) the map view fills black/white/red by mode
   *   0/1/2; odd frames draw nothing.
   * - blind (Map_setBlind 0x4e748, states 7/8): dph/20 horizontal black
   *   stripes (0x4fd24..0x4fdfc), each growing (20/type)*progress px from
   *   its band top, where progress = total-counter.
   * - coverIn/coverOut (Map_SetEffCoverIn 0x4e834 / CoverOut 0x4e8d4,
   *   states 6/5): directional black wipe (0x4fe00..0x50258) by the speed
   *   byte 1..4 = top/left/bottom/right (0 = plain rect: hard-edge top
   *   wipe, unproven), length = span*progress/total for coverOut (exit) and
   *   span*(1-progress/total) for coverIn (entry), with a 3-band soft edge
   *   (alpha 200/140/80 = bytes 0xc8,0x8c,0x50; band thickness unproven,
   *   3px each) past the frontier into the uncovered area.
  /**
   * Synchronous map-effect paint inside the viewport clip (no awaits).
   * Native drawMap 0x4f71c:
   * - flash (0x4ff20..0x4ff9c, camera state 3): DM_FillRectRGB on even
   *   counter values (including 0), filling (showX, showY, showW, showH)
   *   by mode (0 black, 1 white, 2 red).
   * - blind (0x4fd24..0x4fdfc, camera states 7/8): showH/20 horizontal
   *   black stripes of pitch 20, width showW, origin (showX, showY + i*20),
   *   height step*counter for mode 0 (reveal) or step*progress for mode 1 (cover).
   * - coverIn/coverOut (Map_SetEffCoverIn 0x4e834 / CoverOut 0x4e8d4,
   *   states 6/5): directional black wipe (0x4fe00..0x50258) by speed byte
   *   1..4: 1 top, 2 bottom, 3 left, 4 right (0 plain rect). Length =
   *   step*progress for coverOut and step*counter for coverIn, with a 3-band
   *   soft edge (alpha 200/140/80 = bytes 0xc8,0x8c,0x50; band thickness
   *   showH/15 from camera+0x45, loadResource 0x50918-0x50934) past the frontier
   *   into the uncovered area.
   */
  paintMapEffect(fx, geometry, nativeLcdClip = true, policy = null) {
    if (!fx || typeof fx !== 'object') return;
    const { showX, showY, showW, showH } = effectShowRect(fx, geometry);
    const total = Number.isInteger(fx.total) && fx.total > 0 ? fx.total : 1;
    const counter = Number.isInteger(fx.counter) ? fx.counter : 0;
    const progress = Math.max(0, total - counter);
    // Pack-1 OUT states (blind mode!=0 state 7 at drawMap 0x4fd3c, coverOut
    // state 5 at 0x4fe18) read cam[0x49], zeroed by Map_setBlind 0x4e790 /
    // Map_SetEffCoverOut 0x4e938 and incremented after each drawMap paint
    // (0x4fde8..0x4fdfc / 0x4ffd4..0x4fff8). IN states read cam[0x47].
    const outCount = Number.isInteger(fx.drawCount) ? Math.max(0, fx.drawCount) : progress;
    const effectivePolicy = resolvePaintPolicy(policy);
    if (fx.kind === 'flash') {
      if ((counter & 1) !== 0) return;
      const mode = fx.mode | 0;
      this.ctx.fillStyle = mode === 1 ? '#fff' : mode === 2 ? 'rgb(255,0,0)' : '#000';
      this.ctx.fillRect(showX, showY, showW, showH);
      return;
    }
    if (fx.kind === 'blind') {
      this.paintBlindEffect(fx, { showX, showY, showW, showH }, counter, outCount, effectivePolicy);
      return;
    }
    if (fx.kind === 'coverIn' || fx.kind === 'coverOut') {
      this.paintCoverEffect(fx, { showX, showY, showW, showH }, {
        counter, outCount, total, nativeLcdClip, policy: effectivePolicy,
      });
    }
  }

  paintBlindEffect(fx, geo, counter, outCount, policy) {
    const type = Number.isInteger(fx.type) ? fx.type : 0;
    const step = blindStepFor(fx, type);
    const h = fx.mode === 0
      ? Math.max(0, Math.min(20, counter * step))
      : Math.max(0, Math.min(20, outCount * step));
    if (h <= 0) return;
    this.ctx.fillStyle = '#000';
    // Approved ROP1-B13 (S04-02): the APK's drawMap 0x4fd40 divides showH by 20 without covering remainder rows; the port rounds stripes up to cover all rows.
    const patched = policy.isEnabled('ROP1-B13');
    const nativeStripes = Math.floor(geo.showH / 20);
    const stripes = patched ? Math.max(1, Math.ceil(geo.showH / 20)) : nativeStripes;
    if (patched && stripes !== nativeStripes) {
      policy.patchFired({
        id: 'ROP1-B13',
        site: 'renderer.paintMapEffect.blindStripes',
        detail: { showH: geo.showH, stripes, nativeStripes },
      });
    }
    for (let i = 0; i < stripes; i += 1) {
      this.ctx.fillRect(geo.showX, geo.showY + i * 20, geo.showW, Math.min(h, 20, geo.showH - i * 20));
    }
  }

  paintCoverEffect(fx, geo, { counter, outCount, total, nativeLcdClip, policy }) {
    const dir = Number.isInteger(fx.speed) ? fx.speed : 0;
    const horizontal = dir === 3 || dir === 4;
    const span = horizontal ? geo.showW : geo.showH;
    const type = Number.isInteger(fx.type) ? fx.type : 0;
    const step = Number.isInteger(fx.step) ? fx.step : (type > 0 ? Math.floor(span / type) : span);
    // Approved ROP1-B156 (S04-V02): Map_SetEffCoverIn 0x4e834 / Map_SetEffCoverOut
    // 0x4e8d4 store step = floor(span/type) in camera+0x46 (0x4e8a4..0x4e8c0 /
    // 0x4e950..0x4e968) and drawMap 0x4fe00..0x50258 paints step*k rows, so the
    // APK's last effect frame leaves a span%type sliver. The port spreads the
    // pack-1 body over the same span and timing (floor(span*k/type)); other
    // packs keep the native step*k.
    const progressed = fx.kind === 'coverIn' ? counter : outCount;
    const spread = nativeLcdClip && policy.isEnabled('ROP1-B156');
    const nativeCovered = step * progressed;
    const patchedCovered = Math.floor(span * progressed / total);
    if (spread && patchedCovered !== nativeCovered) {
      policy.patchFired({
        id: 'ROP1-B156',
        site: 'renderer.paintMapEffect.coverSpread',
        detail: { kind: fx.kind, span, type, progressed, nativeCovered, patchedCovered },
      });
    }
    const L = Math.min(span, Math.max(0, spread ? patchedCovered : nativeCovered));
    this.ctx.fillStyle = '#000';
    this.paintCoverBody(geo, dir, L);
    // 3-band soft edge past the frontier (uncovered side)
    // Native band thickness from camera+0x45 is showH / 15 (loadResource 0x50918-0x50934)
    const bandThickness = Math.max(nativeLcdClip ? 0 : 1, Math.floor(geo.showH / 15));
    // drawMap 0x50044..0x50088 still draws all three soft bands when
    // coverIn reaches counter 0; only the opaque body's length is zero.
    // DM_FillRectAlphaRGB uses RGB565 integer /256, not Canvas /255.
    // drawMap 0x50044/0x50174/0x500d4/0x50210 emits whole bands;
    // DM_FillRectAlphaRGB 0x32b50..0x32bb4 clips only to the LCD,
    // including sprites overhanging a small room. Other packs retain
    // their show-rectangle intersections.
    this.paintCoverBands({
      showX: geo.showX,
      showY: geo.showY,
      showW: geo.showW,
      showH: geo.showH,
      clipX: nativeLcdClip ? 0 : geo.showX,
      clipY: nativeLcdClip ? 0 : geo.showY,
      clipRight: nativeLcdClip ? this.ctx.canvas.width : geo.showX + geo.showW,
      clipBottom: nativeLcdClip ? this.ctx.canvas.height : geo.showY + geo.showH,
      thickness: bandThickness,
      L,
      dir,
    });
    this.ctx.globalAlpha = 1;
  }

  paintCoverBody(geo, dir, L) {
    if (L <= 0) return;
    if (dir === 2) this.ctx.fillRect(geo.showX, geo.showY + geo.showH - L, geo.showW, L);
    else if (dir === 3) this.ctx.fillRect(geo.showX, geo.showY, L, geo.showH);
    else if (dir === 4) this.ctx.fillRect(geo.showX + geo.showW - L, geo.showY, L, geo.showH);
    else this.ctx.fillRect(geo.showX, geo.showY, geo.showW, L); // dir 1 top wipe; dir 0 plain rect
  }

  paintCoverBands(band) {
    const bands = [200, 140, 80];
    const { showX, showY, showW, showH, clipX, clipY, clipRight, clipBottom, thickness, L, dir } = band;
    for (let b = 0; b < 3; b += 1) {
      if (dir === 2) {
        const by = showY + showH - L - (b + 1) * thickness;
        const bh = Math.max(0, Math.min(thickness, by + thickness - clipY));
        const clampedY = Math.max(clipY, by);
        if (bh > 0) paintNativeAlphaRect(this.ctx, { x: showX, y: clampedY, w: showW, h: bh }, bands[b]);
      } else if (dir === 3) {
        const bx = showX + L + b * thickness;
        const bw = Math.max(0, Math.min(thickness, clipRight - bx));
        if (bw > 0) paintNativeAlphaRect(this.ctx, { x: bx, y: showY, w: bw, h: showH }, bands[b]);
      } else if (dir === 4) {
        const bx = showX + showW - L - (b + 1) * thickness;
        const bw = Math.max(0, Math.min(thickness, bx + thickness - clipX));
        const clampedX = Math.max(clipX, bx);
        if (bw > 0) paintNativeAlphaRect(this.ctx, { x: clampedX, y: showY, w: bw, h: showH }, bands[b]);
      } else {
        const by = showY + L + b * thickness;
        const bh = Math.max(0, Math.min(thickness, clipBottom - by));
        if (bh > 0) paintNativeAlphaRect(this.ctx, { x: showX, y: by, w: showW, h: bh }, bands[b]);
      }
    }
  }

  /**
   * Finite native gameplay HUD paint (sync; no awaits — assets resolve
   * in renderScene's preflight BEFORE the shared context is touched).
   * `ui` holds the six decoded p/_IMG_G_UI children in manifest order,
   * `touch` the decoded 76x12 c/RPT_Touch strip (only for the full
   * bottom). Shapes are validated via `validateHudAssets` before any
   * paint; callers keep generation/cancellation receipts intact.
   */

  /** Outer bands + decorations (GameFrame_drawGameOutUI 0x3c4fc). RoP2
   *  (pack 2) has NO outer painter at all — its GameFrame_Render 0x45850
   *  never calls an OutUI counterpart; the letterbox bars belong to
   *  GameFrame_drawUI 0x42b0c (bottom 'full' only) — so the descriptor's
   *  outer branch paints nothing. */
  paintHudOuter(ui, hud = ROP1_HUD_DESCRIPTOR) {
    if (hud.id === 2) return;
    for (const band of HUD_OUTER_BANDS) {
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(band.x, band.y, band.w, band.h);
    }
    const gray = `rgb(${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB})`;
    this.ctx.fillStyle = gray;
    for (const line of HUD_OUTER_LINES) this.ctx.fillRect(line.x, line.y, line.w, line.h);
    const deco = ui[HUD_CHILD_DECO];
    for (let k = 0; k < HUD_DECO_COUNT; k += 1) {
      const x = HUD_DECO_X0 + HUD_DECO_DX * k;
      for (const y of HUD_DECO_Y) this.drawAnchored(deco, x, y, 9);
    }
    const rule = ui[HUD_CHILD_RULE];
    for (const pos of HUD_RULE_POS) this.drawAnchored(rule, pos.x, pos.y, 9);
  }

  /** Alpha150 rounded backing rows for one corner/center panel. */
  paintHudBacking(rows, { nativeRgb565 = false } = {}) {
    if (nativeRgb565) {
      // Pack1 LBack/RBack/Skip call DM_FillRectAlphaRGB with black150:
      // destination RGB565 channels multiply by105 and truncate /256.
      if (!rows || rows.length === 0) return;
      const cw = this.ctx.canvas.width;
      const ch = this.ctx.canvas.height;
      let minX = cw;
      let minY = ch;
      let maxX = 0;
      let maxY = 0;
      for (const row of rows) {
        const l = Math.max(0, Math.trunc(row.x));
        const t = Math.max(0, Math.trunc(row.y));
        const r = Math.min(cw, Math.trunc(row.x + row.w));
        const b = Math.min(ch, Math.trunc(row.y + row.h));
        if (l < r && t < b) {
          if (l < minX) minX = l;
          if (t < minY) minY = t;
          if (r > maxX) maxX = r;
          if (b > maxY) maxY = b;
        }
      }
      if (minX >= maxX || minY >= maxY) return;
      const bw = maxX - minX;
      const bh = maxY - minY;
      const image = this.ctx.getImageData(minX, minY, bw, bh);
      for (const row of rows) blendNativeAlphaRectInBuffer(image.data, minX, minY, bw, bh, row, 150);
      this.ctx.putImageData(image, minX, minY);
      return;
    }
    this.ctx.globalAlpha = HUD_BACKING_ALPHA;
    this.ctx.fillStyle = '#000';
    for (const row of rows) this.ctx.fillRect(row.x, row.y, row.w, row.h);
    this.ctx.globalAlpha = 1;
  }

  /** Full idle bottom (GameFrame LBack+RBack: labels + center strip).
   *  Pack 2: the RoP2 GameFrame bottom band instead (GameFrame_drawUI
   *  letterbox bars @0x42b34/0x42b64 — black, already the cleared frame —
   *  then GameFrame_drawGameBotUI kind2 band fill @0x444a0 + MENU label
   *  @0x444c4, plus the kind1 state-2 quick icon row @0x44624). */
  paintHudFullBottom(ui, touch, hud = ROP1_HUD_DESCRIPTOR, mapId = null) {
    if (hud.id === 2) {
      this.paintRoP2Band(ui, { icons: true, bars: true });
      return;
    }
    // Approved ROP1-B240 (S06-V01): the APK always paints child 1 '*MAP'
    // (GameFrame_drawGameLBack 0x3ccd8 MI_DrawImage at (2,398) anchor 0xc)
    // even though loadMiniMap 0x5bd34..0x5bd7c leaves _loadFloor=-1 for
    // maps >= 34, where MiniMap_OnMsgMiniMap 0x56518 returns at 0x56564.
    // Pack 1 hides the label while the current map has no minimap floor
    // (minimapAddress(mapId) === null); the bare strip background shows in
    // its place and every other bottom-HUD element is unchanged. Pack 1
    // maps 0..33, unknown ids and packs 2-6 keep the native label.
    const mapSoftkey = hud.id !== 1 || !Number.isInteger(mapId) || minimapAddress(mapId) !== null;
    const clipTop = HUD_CENTER_CLIP_Y - HUD_CENTER_CLIP_H;
    const canBatchStrip = hud.id === 1
      && typeof this.ctx?.getImageData === 'function'
      && typeof this.ctx?.putImageData === 'function'
      && this.paintHudBacking === Renderer.prototype.paintHudBacking
      && this.drawNativeScreenImageClip === Renderer.prototype.drawNativeScreenImageClip
      && touch && typeof touch.getContext === 'function';
    if (canBatchStrip) {
      const leftRows = leftBackingRows();
      const centerRows = centerBackingRows();
      const rightRows = rightBackingRows();
      const cw = this.ctx.canvas.width;
      const ch = this.ctx.canvas.height;
      let minX = cw;
      let minY = ch;
      let maxX = 0;
      let maxY = 0;
      const expand = (x, y, w, h) => {
        const l = Math.max(0, Math.trunc(x));
        const t = Math.max(0, Math.trunc(y));
        const r = Math.min(cw, Math.trunc(x + w));
        const b = Math.min(ch, Math.trunc(y + h));
        if (l < r && t < b) {
          if (l < minX) minX = l;
          if (t < minY) minY = t;
          if (r > maxX) maxX = r;
          if (b > maxY) maxY = b;
        }
      };
      for (const row of leftRows) expand(row.x, row.y, row.w, row.h);
      for (const row of centerRows) expand(row.x, row.y, row.w, row.h);
      for (const row of rightRows) expand(row.x, row.y, row.w, row.h);
      for (const clip of HUD_CENTER_CLIPS) expand(clip.dx, clipTop, clip.w, HUD_CENTER_CLIP_H);
      if (minX < maxX && minY < maxY) {
        const bw = maxX - minX;
        const bh = maxY - minY;
        const image = this.ctx.getImageData(minX, minY, bw, bh);
        const data = image.data;
        for (const row of leftRows) blendNativeAlphaRectInBuffer(data, minX, minY, bw, bh, row, 150);
        for (const row of centerRows) blendNativeAlphaRectInBuffer(data, minX, minY, bw, bh, row, 150);
        for (const row of rightRows) blendNativeAlphaRectInBuffer(data, minX, minY, bw, bh, row, 150);
        const touchRaster = this.getNativeImagePixels(touch, 'renderer:paintHudFullBottom');
        for (const clip of HUD_CENTER_CLIPS) {
          blendNativeScreenImageClipInBuffer(data, minX, minY, bw, bh, touchRaster, clip.dx, clipTop,
            { x: clip.sx, y: 0, w: clip.w, h: HUD_CENTER_CLIP_H });
        }
        this.ctx.putImageData(image, minX, minY);
      }
      if (mapSoftkey) this.drawAnchored(ui[HUD_CHILD_LEFT_MAP], HUD_LEFT_LABEL.x, HUD_LEFT_LABEL.y, HUD_LEFT_LABEL.anchor);
      this.drawAnchored(ui[HUD_CHILD_RIGHT_MENU], HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, HUD_RIGHT_LABEL.anchor);
      return;
    }
    this.paintHudBacking(leftBackingRows(), { nativeRgb565: hud.id === 1 });
    this.paintHudBacking(centerBackingRows(), { nativeRgb565: hud.id === 1 });
    this.paintHudBacking(rightBackingRows(), { nativeRgb565: hud.id === 1 });
    if (mapSoftkey) this.drawAnchored(ui[HUD_CHILD_LEFT_MAP], HUD_LEFT_LABEL.x, HUD_LEFT_LABEL.y, HUD_LEFT_LABEL.anchor);
    // Center strip clips (W<=240 branch): source (sx,0,w,12) of the
    // touch strip to (dx,398) anchor 0x0c (top = 398-12).
    for (const clip of HUD_CENTER_CLIPS) {
      // Pack1 GameFrame_drawGameLBack 0x3cde4..0x3cf50 supplies mode4,
      // alpha255: GM_DrawEffectClip takes its 5-bit screen-blend table,
      // not opaque drawImage or the separate DM /256 alpha primitive.
      if (hud.id === 1) {
        this.drawNativeScreenImageClip(touch, clip.dx, clipTop,
          { x: clip.sx, y: 0, w: clip.w, h: HUD_CENTER_CLIP_H });
      } else {
        this.ctx.drawImage(touch, clip.sx, 0, clip.w, HUD_CENTER_CLIP_H, clip.dx, clipTop, clip.w, HUD_CENTER_CLIP_H);
      }
    }
    this.drawAnchored(ui[HUD_CHILD_RIGHT_MENU], HUD_RIGHT_LABEL.x, HUD_RIGHT_LABEL.y, HUD_RIGHT_LABEL.anchor);
  }

  /**
   * RoP2 GameFrame_drawGameBotUI 0x44bb0 painting (disasm-proven geometry;
   * every value cited in src/render/native-hud.js above the descriptor):
   * band fill (0,391,240,9) rgb(14,17,12)@80 percent, optional five quick-icon
   * 30x30 rounded backings (r=4, alpha 100 percent = opaque, x0=52 pitch 30, y0=365) +
   * i/IMG_GUI children 0..4 at (x+2, y+2), and the right MENU child 12
   * drawn at (238,392) anchor 0x21 → box (202,392). `bars` marks the
   * GameFrame_Render owner (GameFrame_drawUI black 50px letterbox — a
   * no-op over the already-cleared black frame, kept for order parity).
   */
  paintRoP2Band(ui, { icons = false, bars = false } = {}, hud = ROP2_HUD_DESCRIPTOR) {
    void bars; // black-on-cleared letterbox parity (ROP2_HUD_LETTERBOX_BANDS)
    const fill = hud.bandFill;
    // Pack-2 565 primitives (src/render/rop2/prim565.js): the band is
    // DM_FillRectAlphaRGB @0x444a0, each backing DM_FillRoundRectRGB @0x44384.
    const fb = createCanvasFb565(this.ctx, { defaultW: 240, defaultH: 400 });
    if (icons) {
      const row = hud.quickRow;
      const b = row.backing;
      const backingPct = Math.round(b.alpha * 100);
      const ux0 = Math.min(fill.x, row.x0 + b.dx - 1);
      const uy0 = Math.min(fill.y, row.y + b.dy - 1);
      const ux1 = Math.max(fill.x + fill.w, row.x0 + row.pitch * (row.count - 1) + b.dx + b.size + 1);
      const uy1 = Math.max(fill.y + fill.h, row.y + b.dy + b.size + 1);
      withFb565Batch(fb, ux0 + fb.ox, uy0 + fb.oy, ux1 + fb.ox, uy1 + fb.oy, () => {
        dmFillRectAlphaRGB(fb, fill.x, fill.y, fill.w, fill.h, Math.round(fill.alpha * 100), fill.rgb);
        for (let k = 0; k < row.count; k += 1) {
          const x = row.x0 + row.pitch * k;
          dmFillRoundRectRGB(fb, x + b.dx, row.y + b.dy, b.size, b.size, b.radius, backingPct, b.rgb);
        }
      });
      for (let k = 0; k < row.count; k += 1) {
        const x = row.x0 + row.pitch * k;
        const image = ui[row.childFirst + k];
        const [ix, iy] = [x + row.icon.dx, row.y + row.icon.dy];
        this.ctx.globalAlpha = row.icon.alpha;
        this.ctx.drawImage(image, ix, iy);
        this.ctx.globalAlpha = 1;
      }
    } else {
      dmFillRectAlphaRGB(fb, fill.x, fill.y, fill.w, fill.h, Math.round(fill.alpha * 100), fill.rgb);
    }
    const label = hud.menuLabel;
    this.drawAnchored(ui[label.child], label.x, label.y, label.anchor);
  }

  /**
   * EventMgr framed-text right label (EventMgr_drawTextFrame):
   * 'menu' reuses the right rounded backing + child2 MENU CLR
   * (GameFrame_drawGameRBack), 'skip' the same backing + child5 SKIP
   * (GameFrame_drawGameSkip). No left/center controls here.
   * Pack 2 (EventMgr_drawTextFrame 0x3ca88..0x3cab4 / 0x3ca38): 'menu' =
   * GameFrame_drawGameBotUI tail (band fill + child 12 MENU, NO icon row
   * — kind1 is skipped while the select popup holds @0x44bd8); 'skip' =
   * child 16 at (211,392) anchor 9, nothing else.
   */
  paintHudTextRight(kind, ui, hud = ROP1_HUD_DESCRIPTOR) {
    if (hud.id === 2) {
      if (kind === 'menu') {
        this.paintRoP2Band(ui, { icons: false }, hud);
      } else {
        const label = hud.skipLabel;
        this.drawAnchored(ui[label.child], label.x, label.y, label.anchor);
      }
      return;
    }
    this.paintHudBacking(rightBackingRows(), { nativeRgb565: hud.id === 1 });
    const label = kind === 'menu' ? HUD_RIGHT_LABEL : HUD_SKIP_LABEL;
    const child = kind === 'menu' ? HUD_CHILD_RIGHT_MENU : HUD_CHILD_SKIP;
    this.drawAnchored(ui[child], label.x, label.y, label.anchor);
  }
  /**
   * EventMgr_drawAlpha 0x35844 overlay paint. Native 565 mode uses the exact
   * held-colour fill for stored alpha 0 (Approved ROP1-B161); when the policy
   * disables that ID the held colour is blended at alpha 255 like the APK.
   */
  paintSceneOverlay(overlay, policy = null) {
    if (!overlay || !(overlay.opacity > 0)) return;
    if (!overlay.nativeRgb565) {
      this.ctx.globalAlpha = Math.min(1, Math.max(0, overlay.opacity));
      // Other host policies retain their existing Canvas composition.
      this.ctx.fillStyle = overlay.color || '#000';
      this.ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      this.ctx.globalAlpha = 1;
      return;
    }
    const opacity = Math.min(1, Math.max(0, overlay.opacity));
    const effectivePolicy = resolvePaintPolicy(policy);
    const held = overlay.storedAlpha === 0 || opacity === 1;
    // Approved ROP1-B161 (S04-01): the APK's EventMgr_drawAlpha 0x35844 blends a held opaque colour (stored alpha 0) at alpha 255 over the exact DM_FillRectRGB, so a non-zero multiple of 8 lands one RGB565 step darker; the port fills that held colour at exact RGB565 truncation and keeps the /256 mix for stored alpha 1..254.
    if (!held) {
      paintNativeAlphaRect(this.ctx, { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
        Math.round(opacity * 255), overlay.nativeRgb565);
      return;
    }
    if (!effectivePolicy.isEnabled('ROP1-B161')) {
      paintNativeAlphaRect(this.ctx, { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT },
        255, overlay.nativeRgb565);
      return;
    }
    paintExactRgb565Fill(this.ctx, overlay.nativeRgb565);
    effectivePolicy.patchFired({
      id: 'ROP1-B161',
      site: 'renderer.paintSceneOverlay.exactFill',
      detail: { storedAlpha: overlay.storedAlpha, opacity },
    });
  }

  /**
   * Map-title banner (EvetMgr_drawMapTitle 0x35dd0) paint. The plan resolves
   * B268's divider grey; badge anchoring/alpha resolve B155/B268 here.
   */
  paintTitleBanner(title, floorBadgeImage, policy = null) {
    const effectivePolicy = resolvePaintPolicy(policy);
    const nativeTitle = title.nativeRgb565 === true;
    const plan = titleBannerPlan(title.counter, title.showW, title.showBottom,
      title.floor ?? null, nativeTitle, effectivePolicy);
    if (!plan) return;
    if (nativeTitle) {
      paintNativeAlphaRect(this.ctx, { x: 0, y: plan.bandY, w: LOGICAL_WIDTH, h: 31 }, plan.bandAlpha);
    } else {
      this.ctx.globalAlpha = Math.min(1, Math.max(0, plan.bandAlpha / 255));
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, Math.round(plan.bandY), LOGICAL_WIDTH, 31);
      this.ctx.globalAlpha = 1;
    }
    if (!plan.decor) return;
    this.ctx.globalAlpha = nativeTitle ? 1 : Math.min(1, Math.max(0, plan.decor.alpha / 255));
    if (floorBadgeImage) {
      // Approved ROP1-B155 (S04-V01): GM_CalcAnchorR 0x3fb44 subtracts
      // w>>1, then GM_DrawImageRotateClip's 0x12 blit (0x3fdfc/0x3fe00 ->
      // GM_CalcAnchor 0x3fabc) subtracts it again, so the APK's odd-width
      // badges land at 60 - 2*(w>>1), one pixel right of the right edge.
      // The port keeps every badge's right edge at x=60 (left = 60 - w).
      // Approved ROP1-B268 (S04-01): APK draws badge opaque alpha 0xff ignoring DM_SetAlpha(r8); port draws native badge at a/255 so the banner fades together.
      const badge = titleBadgePlan(plan, floorBadgeImage, nativeTitle, plan.decor.alpha, effectivePolicy);
      this.drawAnchored(floorBadgeImage, badge.x, plan.bandY + 2, 0x21, badge.alpha);
    }
    if (nativeTitle || title.text) {
      this.ctx.fillStyle = plan.decor.gray;
      this.ctx.fillRect(Math.round(plan.decor.line1.x), Math.round(plan.decor.line1.y0), 1, plan.decor.line1.y1 - plan.decor.line1.y0 + 1);
      this.ctx.fillStyle = plan.decor.fade;
      this.ctx.fillRect(Math.round(plan.decor.line2.x), Math.round(plan.decor.line2.y0), 1, plan.decor.line2.y1 - plan.decor.line2.y0 + 1);
      if (title.text) this.drawRunText(title.text, plan.decor.text.x, plan.decor.text.y, plan.decor.fade, nativeTitle ? 'left' : 'center');
    }
    this.ctx.globalAlpha = 1;
  }
  /**
   * Authentic opening composition in native EventMgr_Render order.
   * State shape (geometry from `src/platform/classic/scene.js`, text pages from
   * `src/platform/classic/text.js` laid out over the recovered font):
   * `{ screen: 'scene', bgm, skipMap?, map: null|{ background, mapW, mapH,
   *     camera, sprites, markers, cursor }, overlay: null|{ color, opacity },
   *   effectSprite: null|{ images, parts, x, y },
   *   effectImage: null|{ image, x, y, anchor },
   *   face: null|{ images, partsBase|partsStatic, partsExpr, x, y },
   *   frame: null|{ x, y, w, h, fillAlpha, border },
   *   name: null|{ text, x, y, align, color, box?, slants? },
   *   text: null|{ page, x, y },
   *   popup: null|{ keywordId, heading?, subject? },
   *   arrow: null|{ image, x, y, up },
   *   title: null|{ counter, text, showW, showBottom },
   *   badge: null|{ image, name },
   *   timer: null|{ remainingMs, paused },
   *   timerStrip: null|{ url, format },
   *   map: { ..., mapEffect: null|{ kind, type, mode, speed, counter, total },
   *     focusSpot: null|{ x, y, phase, counter } },
   *   icons: null|[{ url, format }] }` (c/RPT1 children for `a..i`).
   *   Optional `hud: null|{ outer, bottom, textRight, ui:[{url,format}]x6,
   *   touch:null|{url,format} }` paints the finite native gameplay HUD
   *   from `src/platform/classic/native-hud.js`: outer right after map/cursor,
   *   full bottom right after outer, framed-text right label after
   *   frame/name and before text.
   * Order: clear -> map (skipped when skipMap/mode 2) -> inverse-alpha
   * overlay -> effect sprite -> effect image -> face (app-supplied static
   * + expression parts at the given origin; no renderer motion) + text
   * frame -> namebox (white 180/255 + slants) + name -> text -> popup.
   * Text uses ONLY the recovered bitmap font via text.js `drawLaidOutPage`
   * (actual `drawX` pens; the native icon -3 offset already lives in
   * text.js and is never re-applied here); part draw flags are ignored
   * like native (no transform guessing). Popup is a plain readable
   * black/gray centered notice (heading '키워드 입수' + subject) drawn
   * with the native font above the game — original skin/rect unknown so
   * styling is explicitly NOT pixel-identical; unknown ids draw an
   * explicit diagnostic, never a silent blank. The host app owns the
   * visible 확인/dismiss button. Returns `{ status, geometry }`
   * (`painted` only after an actual successful paint; `stale` never
   * touches the shared context and never advances the session — the
   * caller applies `didRender()` only on painted frames).
   */
  /**
   * Resolve every scene asset without touching the visible context.
   * Pure preparation: image/cursor/HUD loads + geometry only. The caller keeps
   * the previous complete frame until it synchronously commits.
   */
  async resolveSceneAssets(state) {
    const showMap = sceneMapFor(state);
    const geometry = sceneMapGeometry(showMap);
    // Resolve every independent read-only asset in parallel; painting below is fully synchronous.
    const hud = state.hud ?? null;
    const hudGeo = hud?.descriptor ?? ROP1_HUD_DESCRIPTOR;
    const titleBadge = state.title?.badgeImage ?? state.title?.badge ?? null;
    const sceneOptions = imageLoadOptions({ policy: state.patchPolicy });
    const mapOptions = imageLoadOptions({ policy: showMap?.patchPolicy });
    const spriteOptions = mapSpriteImageOptions(showMap);
    const [
      background,
      mapImages,
      fxImages,
      fxImage,
      closeupImage,
      faceImages,
      iconImages,
      mapCursor,
      hudUi,
      hudTouch,
      timerStrip,
      arrowImage,
      badgeImage,
      floorBadgeImage,
    ] = await Promise.all([
      showMap ? this.loadImage(showMap.background.url, showMap.background.format, mapOptions) : null,
      loadMapSpriteImages(this, showMap, spriteOptions),
      loadImageGroup(this, state.effectSprite?.images, sceneOptions),
      loadImageItem(this, state.effectImage?.image, sceneOptions),
      loadImageItem(this, state.closeup?.image, sceneOptions),
      loadImageGroup(this, state.face?.images, sceneOptions),
      loadImageGroup(this, state.icons, sceneOptions),
      showMap
        ? this.loadCursor(showMap.cursor ?? null,
          { nativeRgb565: showMap.nativeCursorBoundary === true && !this.presentation })
        : null,
      loadImageGroup(this, hud?.ui, undefined),
      loadImageItem(this, hud?.touch, undefined),
      loadImageItem(this, state.timerStrip, undefined),
      loadImageItem(this, state.arrow?.image, undefined),
      loadImageItem(this, state.badge?.image, undefined),
      titleBadgeAsset(this, titleBadge),
    ]);
    if (hud) validateHudAssets(hudUi, hudTouch, { needTouch: hud.bottom === 'full', hud: hudGeo });
    return { state, showMap, geometry, background, mapImages, fxImages, fxImage, closeupImage, faceImages, iconImages, mapCursor, hud, hudUi, hudTouch, timerStrip, arrowImage, badgeImage, floorBadgeImage };
  }

  /**
   * Narrow synchronous composite-before-present seam: prepare the full
   * room composition off the visible canvas (no context writes), then
   * commit room + optional choice overlay atomically. Either the complete
   * current-owner frame commits with one synchronous present, or nothing
   * commits and the last complete frame stands. Never swaps a shared
   * context across awaits; no mutable test-only API.
   */
  async prepareScene(state) {
    const generation = ++this.generation;
    const resolved = await this.resolveSceneAssets(state);
    if (!this.current(generation)) return { status: 'stale', geometry: null, generation };
    return { status: 'ready', generation, geometry: resolved.geometry, resolved };
  }

  /**
   * Private offscreen composition frame (240x400, reused). Choice frames
   * compose the FULL room + native choice here; one drawImage presents the
   * frame only after all drawing and validation succeeds, so a failed
   * final paint can never corrupt the presented complete frame.
   */
  compositionFrame() {
    if (!hasDocument()) throw new Error('renderer: private composition needs a document canvas');
    if (!this.composeCanvas) {
      const canvas = document.createElement('canvas');
      canvas.width = LOGICAL_WIDTH;
      canvas.height = LOGICAL_HEIGHT;
      this.composeCanvas = canvas;
    }
    return this.composeCanvas;
  }

  /**
   * Paint target handed to the choice closure inside a private commit:
   * the offscreen context, the live recovered font, and anchored draws
   * bound to the offscreen context (same anchor math as drawAnchored).
   */
  compositionTarget(privateCtx) {
    return {
      ctx: privateCtx,
      font: this.font,
      drawAnchored: (source, x, y, anchor, alpha = 1) => {
        const [left, top] = applyAnchor(x, y, source.width, source.height, anchor);
        privateCtx.globalAlpha = alpha;
        privateCtx.drawImage(source, Math.round(left), Math.round(top));
        privateCtx.globalAlpha = 1;
      },
    };
  }

  commitPreparedScene(prepared, { choice, acquire } = {}) {
    if (!prepared || prepared.status !== 'ready' || !prepared.resolved) {
      return { status: 'stale', geometry: null };
    }
    if (!this.current(prepared.generation)) return { status: 'stale', geometry: null };
    if (typeof choice !== 'function' && typeof acquire !== 'function') return this.paintComposedScene(prepared.resolved);
    if (typeof choice !== 'function') return this.paintComposedScene(prepared.resolved, { acquire });
    // Genuine private composition: the full room + native choice paint
    // onto the offscreen frame under a synchronous context handoff (zero
    // awaits between swap and restore, so no shared-context race). The
    // closure receives the actual private frame target — never the visible
    // renderer. A draw exception restores the live context and propagates
    // with the presented frame untouched; exactly one drawImage presents
    // the frame after everything succeeds.
    const frame = this.compositionFrame();
    const privateCtx = requireContext2d(frame, { willReadFrequently: true }, 'renderer:commitPreparedScene');
    privateCtx.imageSmoothingEnabled = false;
    const liveCtx = this.ctx;
    this.ctx = privateCtx;
    try {
      const target = this.compositionTarget(privateCtx);
      this.paintComposedScene(prepared.resolved, {
        choice: () => choice(target),
        ...(typeof acquire === 'function' ? { acquire: () => acquire(target) } : {}),
      });
    } catch (error) {
      this.ctx = liveCtx;
      throw error;
    }
    this.ctx = liveCtx;
    liveCtx.save();
    try {
      liveCtx.globalAlpha = 1;
      liveCtx.drawImage(frame, 0, 0);
    } finally {
      try {
        liveCtx.restore();
      } catch { /* present is best-effort after successful composition */ }
    }
    return { status: 'painted', geometry: prepared.geometry };
  }

  /**
   * Fully synchronous composed paint on the live context: room base plus
   * the optional choice closure (which runs its own preflight/probe and
   * paints or throws) and the optional genuine-acquisition closure, which
   * paints after arrow/choice and before the map title (native
   * EventMgr_Render order). Zero awaits, so ownership cannot change
   * mid-commit. HUD order is the native owner order: outer immediately
   * after map/cursor, full idle bottom right after outer (before opacity/
   * effects), framed-text right label after frame/name and before text.
   */
  paintComposedScene(resolved, { choice, acquire } = {}) {
    const { state, showMap, geometry, background, mapImages, fxImages, fxImage, closeupImage, faceImages, iconImages, mapCursor, hud, hudUi, hudTouch, timerStrip, arrowImage, badgeImage, floorBadgeImage } = resolved;
    const hudGeo = hud?.descriptor ?? ROP1_HUD_DESCRIPTOR;
    const scenePolicy = resolvePaintPolicy(state.patchPolicy ?? showMap?.patchPolicy ?? null);
    this.clear();
    if (showMap) {
      this.paintComposedMap(showMap, { state, geometry, background, mapImages, mapCursor, badgeImage, policy: scenePolicy });
    }
    this.paintComposedStatus(state, { hud, hudUi, hudTouch, hudGeo, timerStrip, policy: scenePolicy });
    this.paintComposedEffects(state, { fxImages, fxImage, closeupImage });
    this.paintComposedDialogue(state, { faceImages, iconImages, hud, hudUi, hudGeo });
    if (state.popup) this.paintPopup(state.popup);
    // Dn-arrow (EventMgr_drawTextFrame 0x36f34..0x36f68 via
    // EventMgr_drawDnArrow 0x36114): p/RMGC child 4 (9x7) at
    // (frame.x+218, frame.y+frame.h-8) anchor 9 once the page is fully
    // revealed, 1px up when MainFrame%6==1. Painted after the text.
    if (state.arrow && arrowImage) {
      this.drawAnchored(arrowImage, state.arrow.x, state.arrow.up ? state.arrow.y - 1 : state.arrow.y, 9);
    }
    // Map-title banner (EvetMgr_drawMapTitle 0x35dd0) after text/select.
    // The floor GM_DrawEffect call explicitly passes alpha255/mode5,
    // ignoring DM_SetAlpha. Lines and font use their own opaque RGB colors.
    // Native EventMgr_Render order (0x39798->0x3979c->0x39724): the genuine
    // acquisition popup paints after arrow/choice and before the title.
    if (typeof choice === 'function') choice(this);
    if (typeof acquire === 'function') acquire(this);
    if (state.title) this.paintTitleBanner(state.title, floorBadgeImage, scenePolicy);
    return { status: 'painted', geometry };
  }

  /** Room base plus the transfer-target badge for one composed frame. */
  paintComposedMap(showMap, { state, geometry, background, mapImages, mapCursor, badgeImage, policy }) {
    const paintBadge = () => {
      if (state.badge && badgeImage) {
        this.drawAnchored(badgeImage, 4, 55, 9);
        this.drawRunText(state.badge.name, 17, 56, 'rgb(220,220,220)', 'left');
      }
    };
    // Background-only cumulative inversion (opcode 27): the derived
    // canvas is converted; sprite/effect/face/closeup art below paints
    // from unconverted sources.
    const bgForPaint = this.derivedBackground(background, showMap.background.url, this.invertCountOf(showMap));
    const paintOptions = mapPaintOptions(showMap, mapCursor, paintBadge);
    paintOptions.patchPolicy = policy;
    this.paintMap(geometry, bgForPaint, mapImages, showMap.sprites, showMap.markers, paintOptions);
    // Transfer-target badge (Map_drawImgSelPerson 0x4f5bc via drawMap
    // 0x4fb3c..0x4fb60: after Cursor_drawCursor, before the outer HUD):
    // p/_IMG_G_UI child 0 (10x12) at (DPX+4, DPY+3) = (4,55) anchor 9
    // plus the CharInfo_getName 0x4a8a4 recipient name (CSV bank 4 col 5)
    // in RGB(220,220,220) at (DPX+10+7, DPY+4) = (17,56), bitmap font.
    // drawMap's covered early return also precedes this badge branch
    // (0x4f7b0 -> 0x4fa9c); the separately composed outer HUD still runs.
    if (showMap.covered !== true && showMap.nativeCursorBoundary !== true) paintBadge();
  }

  /** Native owner order: outer → full idle bottom → timer → overlay. */
  paintComposedStatus(state, { hud, hudUi, hudTouch, hudGeo, timerStrip, policy }) {
    if (hud && hud.outer) this.paintHudOuter(hudUi, hudGeo);
    if (hud && hud.bottom === 'full') this.paintHudFullBottom(hudUi, hudTouch, hudGeo, hud.mapId ?? null);
    // Countdown readout (GameFrame_drawTimer 0x3d240) after the bottom HUD.
    if (state.timer && timerStrip) {
      const remainingMs = typeof state.timer.sample === 'function' ? state.timer.sample() : state.timer.remainingMs;
      if (remainingMs !== null) paintTimerReadout(this.ctx, timerStrip, remainingMs, policy);
    }
    this.paintSceneOverlay(state.overlay, policy);
  }

  /** Transient effect sprite/image plus the opcode-36 closeup clue. */
  paintComposedEffects(state, { fxImages, fxImage, closeupImage }) {
    if (state.effectSprite) this.drawSpriteParts(fxImages, state.effectSprite.parts, state.effectSprite.x, state.effectSprite.y,
      1, false, state.effectSprite.nativeGbm === true);
    if (state.effectImage) this.drawAnchored(fxImage, state.effectImage.x, state.effectImage.y, state.effectImage.anchor, 1);
    // Opcode-36 closeup clue (EventMgr_drawCloseUp): black200 full
    // screen, then the source image at its screen position, before
    // face/text. It clears with the native text/closeup state.
    if (state.closeup) {
      paintNativeAlphaRect(this.ctx, { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }, 200);
      this.ctx.drawImage(closeupImage, Math.round(state.closeup.x), Math.round(state.closeup.y));
    }
  }

  /** Face/frame/name, then the framed-text right label, then the text page. */
  paintComposedDialogue(state, { faceImages, iconImages, hud, hudUi, hudGeo }) {
    if (state.face) {
      const base = state.face.partsBase ?? state.face.partsStatic ?? [];
      const expr = state.face.partsExpr ?? [];
      if (base.length > 0) this.drawSpriteParts(faceImages, base, state.face.x, state.face.y, 1);
      if (expr.length > 0) this.drawSpriteParts(faceImages, expr, state.face.x, state.face.y, 1);
    }
    if (state.frame) {
      // GMenuFrame_drawDscBoxFrame 0x3ac70..0x3ac88: black alpha150.
      paintNativeAlphaRect(this.ctx, state.frame, Math.round(state.frame.fillAlpha * 255));
      this.ctx.strokeStyle = state.frame.border;
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(state.frame.x + 0.5, state.frame.y + 0.5, state.frame.w - 1, state.frame.h - 1);
    }
    if (state.name) {
      if (!Number.isFinite(state.name.x) || !Number.isFinite(state.name.y)) {
        throw new TypeError('renderer: name x/y must be finite');
      }
      // Exact native namebox first (white 180/255 + slant strips), then name.
      if (state.name.box) {
        const b = state.name.box;
        const alpha = Math.round(NAMEBOX_FILL_ALPHA * 255);
        paintNativeAlphaRect(this.ctx, b, alpha, [255, 255, 255]);
        for (const s of state.name.slants || []) paintNativeAlphaRect(this.ctx, s, alpha, [255, 255, 255]);
      }
      this.drawRunText(state.name.text, state.name.x, state.name.y,
        state.name.color || (state.name.box ? '#000' : '#fff'), state.name.align || 'left');
    }
    // Original frame/name→right-label→text order (EventMgr_drawTextFrame):
    // the framed-text right softkey paints after the namebox/name and
    // before the text/dn-arrow. Mode 2/3 never reaches this branch.
    if (hud && (hud.textRight === 'menu' || hud.textRight === 'skip')) {
      this.paintHudTextRight(hud.textRight, hudUi, hudGeo);
    }
    this.paintComposedText(state, iconImages);
  }

  /** Laid-out dialogue page with the native icon callback (no -3 twice). */
  paintComposedText(state, iconImages) {
    if (!state.text) return;
    if (!Number.isFinite(state.text.x) || !Number.isFinite(state.text.y)) {
      throw new TypeError('renderer: text x/y must be finite');
    }
    // Icon art draws at the text.js `drawX` pen (the native pixelPen - 3
    // offset already lives in text.js); never subtract 3 a second time.
    const drawIcon = iconImages ? ((ctx, index, x, y) => {
      const art = iconImages[index];
      if (art) ctx.drawImage(art, Math.round(x), Math.round(y));
    }) : null;
    drawLaidOutPage(this.ctx, this.font, state.text.page, state.text.x, state.text.y, { drawIcon });
  }

  async renderScene(state, generation) {
    // Resolve every asset first; painting below is fully synchronous.
    const resolved = await this.resolveSceneAssets(state);
    if (!this.current(generation)) return { status: 'stale', geometry: null };
    return this.paintComposedScene(resolved);
  }

  /**
   * Keyword-acquisition notice: plain readable black/gray box with the
   * native font (heading + subject), centered above the game. Original
   * popup skin/rect unknown — explicitly NOT pixel-identical. Unknown
   * ids draw an explicit diagnostic, never a silent blank. The host app
   * owns the visible 확인/dismiss button.
   */
  paintPopup(popup) {
    const heading = typeof popup.heading === 'string' && popup.heading.length > 0
      ? popup.heading : POPUP_HEADING;
    const known = popup.keywordId !== undefined && Object.hasOwn(KEYWORD_SUBJECTS, popup.keywordId)
      ? KEYWORD_SUBJECTS[popup.keywordId] : null;
    const subject = typeof popup.subject === 'string' && popup.subject.length > 0
      ? popup.subject : (known ?? `알 수 없는 키워드 ${String(popup.keywordId)}`);
    let w = 160;
    if (this.font) {
      try {
        w = Math.max(this.font.measureLine(heading).width, this.font.measureLine(subject).width) + 24;
      } catch { w = 160; }
      w = Math.max(80, Math.min(232, w));
    }
    const h = 44;
    const x = Math.round(120 - w / 2);
    const y = 140;
    this.ctx.globalAlpha = 1;
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(x, y, Math.round(w), h);
    this.ctx.strokeStyle = '#aaa';
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(x + 0.5, y + 0.5, Math.round(w) - 1, h - 1);
    if (this.font) {
      this.drawRunText(heading, 120, y + 8, '#fff', 'center');
      this.drawRunText(subject, 120, y + 24, '#fff', 'center');
    }
  }

  /**
   * Native minimap overlay (MiniMap_Render 0x56598..66b8), painted AFTER the
   * host's normal underlying room/UI paint. The plan is a frozen
   * `buildMinimapModel` result (`src/platform/classic/minimap.js`): full-screen black
   *  200/255 dimmer, note skin, every visited sequence (dir 1), current
   *  room (dir 2), then floor/name titles in black with RIGHT alignment
   *  (anchor 2 per `HF_DrawTextAnchorH` 0x48f68..88: subtract the full
   *  text width; floor line ends at (120,124), room line at (190,124)).
   * Assets resolve before the shared context is touched; a stale overlay
   * aborts without painting. Unavailable plans paint nothing and return
   * 'unavailable'. Never marks visited bits, never changes game state,
   * and never touches derived (inverted) backgrounds.
   */
  async renderMinimapOverlay(plan, options = {}) {
    if (!plan || typeof plan !== 'object' || plan.available !== true) return 'unavailable';
    const isValid = options && typeof options.isValid === 'function' ? options.isValid : null;
    // Ownership BEFORE starting: a close/forceClose/reopen that already
    // invalidated this opening must not even consume a generation (which
    // would itself invalidate the newer overlay).
    if (isValid && !isValid()) return 'stale';
    const generation = ++this.generation;
    const stillValid = () => (isValid ? isValid() : true) && this.current(generation);
    const entries = [plan.note, ...plan.drawList, plan.currentRoomDraw].filter(Boolean);
    const loaded = [];
    for (const entry of entries) {
      loaded.push(await Promise.all(entry.images.map((item) => this.loadImage(item.url, item.format))));
      // Ownership immediately BEFORE canvas paint (after each asset await):
      // deferred assets resolving after close must produce ZERO mutations.
      if (!stillValid()) return 'stale';
    }
    // Original cancel glyph resolves through the same asset pipeline
    // (existing conventions, no invented icon). Missing art fails loudly
    // with the previous complete frame preserved — never a silent black box.
    let cancelImage = null;
    if (options && options.cancel) {
      cancelImage = await this.loadImage(options.cancel.url, options.cancel.format);
      if (!stillValid()) return 'stale';
      validateMinimapCancelArt(cancelImage);
    }
    if (!stillValid()) return 'stale';
    if (this.presentation) {
      // Pack1 MiniMap_Render uses DM_FillRectAlphaRGB black200: integer
      // /256 over truncated RGB565 channels, including the gray HUD lines.
      paintNativeAlphaRect(this.ctx, { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }, 200);
    } else {
      this.ctx.globalAlpha = MINIMAP_DIMMER_ALPHA;
      this.ctx.fillStyle = '#000';
      this.ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      this.ctx.globalAlpha = 1;
    }
    entries.forEach((entry, index) => {
      this.drawSpriteParts(loaded[index], entry.parts, entry.x, entry.y, 1);
    });
    for (const title of plan.titles || []) {
      this.drawRunText(title.text, title.x, title.y, title.color || '#000', title.align || 'right');
    }
    if (cancelImage) {
      this.drawAnchored(cancelImage, MINIMAP_CANCEL_ART.x, MINIMAP_CANCEL_ART.y, MINIMAP_CANCEL_ART.anchor, 1);
    }
    this.present();
    return 'painted';
  }

  renderStatus(state) {
    this.clear();
    this.ctx.fillStyle = '#fff';
    this.ctx.textAlign = 'center';
    this.ctx.font = '14px sans-serif';
    (state.lines || []).forEach((line, i) => {
      this.ctx.fillText(line, LOGICAL_WIDTH / 2, 150 + i * 22);
    });
  }
}

function loadBitmap(url, signal) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'sync';
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      const reason = signal?.reason;
      cleanup();
      try {
        if (typeof image.removeAttribute === 'function') image.removeAttribute('src');
        else image.src = '';
      } catch { /* handler cleanup already detached a late load */ }
      reject(reason instanceof Error ? reason : new Error(`renderer: image load aborted: ${url}`));
    };
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error(`renderer: cannot load ${url}`));
    };
    try {
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
        if (signal.aborted) {
          onAbort();
          return;
        }
      }
      image.src = url;
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

/** Native PNG rule: RGB565-quantized magenta is transparent; Pack 1 also honours tRNS alpha (ROP1-B143). */
export function keyedCanvas(source, { nativeRgb565 = false, preserveAlpha, policy = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = requireContext2d(canvas, { willReadFrequently: true }, 'renderer:keyedCanvas');
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyPngColorkey(data.data, { preserveAlpha, policy });
  if (nativeRgb565) {
    // RoP1 MC_grpGetPixelFromRGB (0x60408..0x60418) truncates PNG RGB
    // into 565. Texture2D (0x69be4..0x69bf8) presents those words as
    // GL_RGB/GL_UNSIGNED_SHORT_5_6_5 unsigned normalized channels.
    // Keep this opt-in at the cursor asset boundary; alpha primitives
    // still consume their existing integer-565 intermediate colours.
    for (let i = 0; i < data.data.length; i += 4) {
      if (data.data[i + 3] === 0) continue;
      const word = rgb565Of(data.data[i], data.data[i + 1], data.data[i + 2]);
      data.data[i] = Math.round((word >>> 11) * 255 / 31);
      data.data[i + 1] = Math.round(((word >>> 5) & 63) * 255 / 63);
      data.data[i + 2] = Math.round((word & 31) * 255 / 31);
    }
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

// Approved ROP1-B410 (S04-R1-01): drawMap's state-4 vertical shake strip is always |dy| tall (0x50364..0x503c4) even when cameraY/maxY scroll absorbs part of the shift.
function paintVerticalShakeStrip(ctx, geometry, { showX, showY, dy, cameraY, maxY }, options) {
  const approvedB410 = options.approvedB410 === true;
  if (dy > 0 && cameraY - dy < 0) {
    const h = approvedB410 ? dy - cameraY : dy;
    if (approvedB410 && h < dy) {
      options.patchPolicy?.patchFired({
        id: 'ROP1-B410',
        site: 'renderer.paintMap.verticalShakeStrip',
        detail: { dy, cameraY, maxY, unclipped: dy, clipped: h },
      });
    }
    if (h > 0) ctx.fillRect(showX, showY, geometry.displayedW, h);
  } else if (dy < 0 && cameraY - dy > maxY) {
    const h = approvedB410 ? cameraY - dy - maxY : -dy;
    if (approvedB410 && h < -dy) {
      options.patchPolicy?.patchFired({
        id: 'ROP1-B410',
        site: 'renderer.paintMap.verticalShakeStrip',
        detail: { dy, cameraY, maxY, unclipped: -dy, clipped: h },
      });
    }
    if (h > 0) ctx.fillRect(showX, showY + geometry.displayedH - h, geometry.displayedW, h);
  }
}

/** Placed-sprite clip decision for one paintMap frame.
 *
 * Native drawMap paints placed sprites with the LCD clip only, so overhang
 * stays visible. Approved Pack 1 layers clip per context:
 * - ROP1-B286: clip while a coverIn/coverOut wipe runs
 * - ROP1-B347: clip while the native shake effect is active (explicit marker, or legacy nonzero offsets)
 * - ROP1-B380: clip at rest (including inert zero-offset shake metadata) and during the remaining effects
 * Each ID is honoured only while the effective policy enables it; with every
 * ID disabled the native (unclipped) overhang is drawn. ROP1-B347 reports
 * only frames whose overhang actually changes pixels under the clip.
 */
/** B155 badge anchor point + B268 badge alpha for the title banner.
 * The native right anchor subtracts `w>>1` twice for odd widths, landing one
 * pixel right of the patched right edge; the native badge ignores DM_SetAlpha.
 */
function titleBadgePlan(plan, image, nativeTitle, decorAlpha, policy) {
  const width = image.width;
  const anchored = policy.isEnabled('ROP1-B155');
  if (anchored && (width & 1) === 1) {
    policy.patchFired({
      id: 'ROP1-B155',
      site: 'renderer.paintTitleBanner.badgeAnchor',
      detail: { width, patchedX: plan.half, nativeX: plan.half + 1 },
    });
  }
  const faded = nativeTitle && policy.isEnabled('ROP1-B268');
  if (faded && decorAlpha !== 255) {
    policy.patchFired({
      id: 'ROP1-B268',
      site: 'renderer.paintTitleBanner.badgeAlpha',
      detail: { alpha: decorAlpha },
    });
  }
  return {
    x: anchored ? plan.half : plan.half + (width & 1),
    alpha: faded ? Math.min(1, Math.max(0, decorAlpha / 255)) : 1,
  };
}

function blindStepFor(fx, type) {
  if (Number.isInteger(fx.step)) return fx.step;
  if (type > 20) return 1;
  if (type > 0) return Math.floor(20 / type);
  return 20;
}

/** Map-effect show box: explicit fx overrides, else the map geometry. */
function effectOriginX(geometry) {
  if (geometry?.mapW == null) return geometry?.originX ?? VIEWPORT.x;
  if (geometry.mapW >= VIEWPORT.w) return VIEWPORT.x;
  const shown = geometry.displayedW ?? Math.min(geometry.mapW, VIEWPORT.w);
  return VIEWPORT.x + ((VIEWPORT.w - shown) >> 1);
}

function effectOriginY(geometry) {
  if (geometry?.mapH == null) return geometry?.originY ?? VIEWPORT.y;
  if (geometry.mapH >= VIEWPORT.h) return VIEWPORT.y;
  const shown = geometry.displayedH ?? Math.min(geometry.mapH, VIEWPORT.h);
  return VIEWPORT.y + ((VIEWPORT.h - shown) >> 1);
}

function effectShowW(geometry) {
  if (geometry?.displayedW != null) return geometry.displayedW;
  return geometry?.mapW != null ? Math.min(geometry.mapW, VIEWPORT.w) : VIEWPORT.w;
}

function effectShowH(geometry) {
  if (geometry?.displayedH != null) return geometry.displayedH;
  return geometry?.mapH != null ? Math.min(geometry.mapH, VIEWPORT.h) : VIEWPORT.h;
}

function effectShowRect(fx, geometry) {
  return {
    showX: fx.showX ?? effectOriginX(geometry),
    showY: fx.showY ?? effectOriginY(geometry),
    showW: fx.showW ?? effectShowW(geometry),
    showH: fx.showH ?? effectShowH(geometry),
  };
}

/** True when a native-shake payload denotes a live shake effect. An explicit
 * active marker wins, so zero-displacement shake ticks count; a legacy
 * payload with real offsets is active; zero offsets without a marker are
 * inert metadata (rest), never a shake. */
function shakeActiveFor(nativeShake, active) {
  if (!nativeShake) return false;
  if (active === true || nativeShake.active === true) return true;
  const dx = Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0;
  const dy = Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0;
  return dx !== 0 || dy !== 0;
}

function resolvePlacedSpriteClip({ effect, nativeShake, shakeActive, policy, spriteCount, overhang }) {
  const wiping = effect?.kind === 'coverIn' || effect?.kind === 'coverOut';
  if (wiping) {
    const enabled = policy.isEnabled('ROP1-B286');
    if (enabled && spriteCount > 0) {
      policy.patchFired({
        id: 'ROP1-B286',
        site: 'renderer.paintMap.placedSpriteClip',
        detail: { kind: effect.kind, sprites: spriteCount },
      });
    }
    return { clip: enabled };
  }
  if (shakeActive) {
    const enabled = policy.isEnabled('ROP1-B347');
    // Approved ROP1-B347 telemetry only when the clip actually alters pixels
    // this frame: a shake that leaves every placed sprite inside the show
    // rect must not report the clip as fired.
    if (enabled && spriteCount > 0 && overhang) {
      const dx = Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0;
      const dy = Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0;
      policy.patchFired({
        id: 'ROP1-B347',
        site: 'renderer.paintMap.placedSpriteClip',
        detail: { dx, dy, sprites: spriteCount },
      });
    }
    return { clip: enabled };
  }
  return { clip: policy.isEnabled('ROP1-B380') };
}

/** Overhang probe for one map frame; shake-free frames need no scan. */
function placedSpriteOverhangFor(nativeShake, nativeShakeActive, geometry, spriteImages, sprites, show) {
  if (!shakeActiveFor(nativeShake, nativeShakeActive)) return false;
  return placedSpriteOverhang(geometry, spriteImages, sprites, show);
}

/** True when any placed sprite part paints outside the room show rect. */
function placedSpriteOverhang(geometry, spriteImages, sprites, show) {
  const right = show.x + show.w;
  const bottom = show.y + show.h;
  for (let index = 0; index < sprites.length; index += 1) {
    const sprite = sprites[index];
    const images = spriteImages[index] ?? [];
    const at = worldToScreen(sprite.x, sprite.y, geometry);
    for (const part of sprite.parts ?? []) {
      const image = images[part.image];
      if (!image) continue;
      const x = Math.round(at.x + part.x);
      const y = Math.round(at.y + part.y);
      if (x < show.x || y < show.y || x + image.width > right || y + image.height > bottom) return true;
    }
  }
  return false;
}

function mapPaintOptions(showMap, cursor, nativeBadgePaint) {
  return {
    flipH: showMap.bgTransform?.flipH === true,
    flipV: showMap.bgTransform?.flipV === true,
    flashlight: showMap.flashlight ?? null,
    cursor,
    mapEffect: showMap.mapEffect ?? null,
    focusSpot: showMap.focusSpot ?? null,
    nativeFocusLcdClip: showMap.nativeFocusLcdClip === true,
    nativeCursorBoundary: showMap.nativeCursorBoundary === true,
    nativeCursorPaint: showMap.nativeCursorPaint,
    nativeBadgePaint,
    nativeShake: showMap.nativeShake ?? null,
    nativeShakeActive: showMap.nativeShakeActive === true,
    approvedB410: showMap.approvedB410 === true,
    patchPolicy: showMap.patchPolicy ?? null,
    covered: showMap.covered === true,
  };
}

export const FLASHLIGHT_RADII = Object.freeze([60, 59, 58, 59]);

/**
 * Native flashlight mask radius (drawMap 0x4fbe4..0x4fc88):
 * MainFrame frame counter % 4 ping-pong: 0->60, 1->59, 2->58, 3->59.
 */
export function flashlightRadiusFor(frame) {
  return FLASHLIGHT_RADII[Math.abs(frame | 0) % 4];
}

