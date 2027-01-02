// @ts-check
/** Canvas/framebuffer presentation helpers shared by the minigame family painters. */
import {
  WALL_BORDER_RECTS,
  WALL_BORDER_RGB,
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../../domain/minigames/wall.js';
import { paintNativeAlphaRect } from '../../../../../platform/classic/native-alpha.js';
import {
  native565SurfaceFor,
  presentNative565Surface,
} from '../../render/native-presentation.js';
import { executeDrawList } from '../../../../../platform/render565/draw-list.js';
import {
  miniSurfaceFbOf,
  miniLastDrawLists,
  miniFbSurfaceFor,
  miniFbSurfaces,
} from './fb-surface.js';
import { resolveViewPolicy } from './shared.js';
import { paintOuterBands } from './outer-bands.js';

/**
 * Execute one planned Pack-1 minigame draw list directly on the active
 * RGB565 framebuffer for `canvas`, recording it as that surface's last
 * list. Returns false (painting nothing) when RGB565 presentation is
 * off or no surface is active, so callers keep their legacy paint.
 */
/**
 * @param {any} rt
 * @param {any} canvas
 * @param {any} list
 * @param {any} font
 * @returns {any}
 */
export function paintMiniListViaFb565(rt, canvas, list, { font = null } = {}) {
  if (!list || rt.deps.nativeRgb565Presentation !== true) return false;
  const fb = miniSurfaceFbOf(canvas);
  if (!fb) return false;
  executeDrawList(fb, list, { font, policy: resolveViewPolicy(rt.deps) });
  miniLastDrawLists.set(canvas, list);
  return true;
}

// DOM/input/receipts keep the visible family canvas. Only drawing moves
// to a persistent raw raster; normalized display bytes never feed alpha.
/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
export function drawingContext(rt, canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const enabled = rt.deps.nativeRgb565Presentation === true
    && (rt.session.id !== 0 || canvas !== rt.frame);
  if (enabled) {
    const surface = miniFbSurfaceFor(rt, canvas);
    if (surface?.ctx) return surface.ctx;
  }
  return native565SurfaceFor(canvas, { enabled })?.ctx ?? canvas.getContext('2d');
}

/**
 * @param {any} rt
 * @param {any} canvas
 * @returns {any}
 */
export function presentCanvas(rt, canvas) {
  if (rt.deps.nativeRgb565Presentation !== true || !canvas
    || rt.signal.aborted || rt.ctl.destroyed || !rt.ctl.active || rt.nativeAckRetained) return false;
  const surface = miniFbSurfaces.get(canvas);
  if (surface) return surface.present();
  return presentNative565Surface(canvas);
}

/**
 * @param {any} rt
 * @param {any} ctx
 * @returns {any}
 */
export function visibleTimerCanvas(rt, ctx) {
  const familyCanvas = rt.session.id === 0 ? rt.wall?.canvas : rt.frame;
  if (familyCanvas && ctx === drawingContext(rt, familyCanvas)) return familyCanvas;
  if (rt.session.id === 0 && (ctx === readFrameContext(rt) || ctx?.canvas === rt.frame)) return null;
  return ctx?.canvas ?? null;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function paintBorder(ctx) {
  if (!ctx || typeof ctx.fillRect !== 'function') return;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = `rgb(${WALL_BORDER_RGB[0]},${WALL_BORDER_RGB[1]},${WALL_BORDER_RGB[2]})`;
    for (const r of WALL_BORDER_RECTS) ctx.fillRect(r.x, r.y, r.w, r.h);
  } catch { /* expected: border paint is best-effort */ }
  try { ctx.fillStyle = prev; } catch { /* expected: fillStyle restore is best-effort */ }
}

/** IDs 1..6 cache: black + centered raw origin map + alpha-150 full dim
 * (0x56024..0x56130) + outer UI + border. */
/**
 * @param {any} rt
 * @param {any} ctx
 * @param {any} bg
 * @returns {any}
 */
export function paintViewBackground(rt, ctx, bg) {
  if (!ctx) return;
  try {
    if (typeof ctx.fillRect === 'function') {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H);
    }
    if (bg && typeof ctx.drawImage === 'function') {
      const w = bg.width ?? bg.naturalWidth ?? 0;
      const h = bg.height ?? bg.naturalHeight ?? 0;
      if (w > 0 && h > 0) {
        ctx.drawImage(bg, ((WALL_LOGICAL_W - w) >> 1), ((WALL_LOGICAL_H - h) >> 1));
      }
    }
    // Native 0x56128 dims the already-packed RGB565 framebuffer at alpha150;
    // Canvas source-over uses different channel precision and /255 weights.
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: WALL_LOGICAL_W, h: WALL_LOGICAL_H }, 150);
  } catch { /* expected: background paint is best-effort */ }
  paintOuterBands(ctx, rt.hudUi);
  paintBorder(ctx);
}

/**
 * @param {any} rt
 * @returns {any}
 */
export function readFrameContext(rt) {
  try {
    const ctx = drawingContext(rt, rt.frame);
    if (ctx && typeof ctx === 'object' && 'imageSmoothingEnabled' in ctx) {
      try { ctx.imageSmoothingEnabled = false; } catch { /* expected: smoothing is optional */ }
    }
    return ctx ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
export function publishTimerPause(rt, p) {
  // S18-R32-03: the pack-1 APK shows no countdown-state sentence
  // (MiniGame_Render 0x54d88 draws cache/picture/sprites/popup/timer only,
  // with no text call), so pack 1 writes nothing here. Packs 2-6 keep it.
  if (rt.deps.nativeKeyRender !== true && rt.deps.nativeDryerInput !== true) {
    rt.statusState.textContent = p ? '일시정지 (카운트다운 정지)' : '진행 중 (카운트다운 동작)';
  }
  if (typeof rt.deps.onTimerPause === 'function') rt.deps.onTimerPause(p);
}

/**
 * @param {any} rt
 * @param {any} p
 * @returns {any}
 */
export function onTimerPause(rt, p) {
  // SetPop(-1) 0x538b4 leaves the clock paused. IDs0/1/2 resume only
  // after family/popup drawing, at Render's tail 0x55070..0x55094.
  if (p === false && ((rt.deps.nativeKeyRender === true && [0, 2].includes(rt.session.id))
    || (rt.deps.nativeDryerInput === true && rt.session.id === 1))) {
    rt.nativeTimerResumePending = true;
    return;
  }
  rt.nativeTimerResumePending = false;
  publishTimerPause(rt, p);
}
