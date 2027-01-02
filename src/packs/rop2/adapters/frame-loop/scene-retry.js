// @ts-check
import { paintRoP2WorldSavePopup } from '../../presentation/render/world-save.js';
import {
  ROP2_SCENE_RETRY_NOTICE, syncRop2ScenePaintRetry,
} from '../state.js';

/**
 * @param {any} c
 * @returns {any}
 */
export function resolveRop2SceneRetryCtx(c) {
  const ctx = c.renderer?.ctx ?? null;
  if (!ctx || typeof ctx.fillRect !== 'function' || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') {
    return null;
  }
  return ctx;
}

/**
 * @param {any} ctx
 * @param {any} c
 * @returns {{lcdW: any, lcdH: any}}
 */
export function resolveRop2SceneRetryCanvasSize(ctx, c) {
  return {
    lcdW: ctx.canvas?.width ?? c.canvas?.width ?? 240,
    lcdH: ctx.canvas?.height ?? c.canvas?.height ?? 400,
  };
}

/**
 * @param {any} ctx
 * @param {any} c
 * @param {any} snap
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {void}
 */
export function paintRop2SceneRetryBackdrop(ctx, c, snap, lcdW, lcdH) {
  if (c.rop2?.hasPaintedScene?.(snap?.mapId ?? c.rop2?.session?.mapId) !== true) {
    ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, lcdW, lcdH); ctx.restore();
  }
}

/** Retry notice via the existing popup painter. @param {any} c @param {{snap?: any}} [opts] @returns {boolean} */
export function paintRop2SceneRetryPopup(c, { snap = null } = {}) {
  if (!syncRop2ScenePaintRetry(c, snap)) return false;
  const ctx = resolveRop2SceneRetryCtx(c);
  if (!ctx) return false;
  const { lcdW, lcdH } = resolveRop2SceneRetryCanvasSize(ctx, c);
  try {
    paintRop2SceneRetryBackdrop(ctx, c, snap, lcdW, lcdH);
    paintRoP2WorldSavePopup(ctx, /** @type {any} */ ({ text: ROP2_SCENE_RETRY_NOTICE }),
      { font: c.state?.art?.hostArt?.font ?? c.rop2?.textFont ?? null }, lcdW, lcdH);
    return true;
  } catch { return false; }
}
