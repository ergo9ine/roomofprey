// @ts-check
/**
 * Original HandsOn splash painter — pure plan + synchronous paint.
 *
 * Exact composition (HandsOnFrame_Render 0x490cc):
 * - full logical 240x400 fill RGB 255/255/255;
 * - p/RMH child4 (69x78) at (120,142) anchor 0x11 -> top-left (86,142);
 * - p/RMH child5 (79x17) at (120,220) anchor 0x11 -> top-left (81,220);
 * - no text, animation, menu controls, fade, or extra children.
 *
 * Odd-width anchor math is the native integer rule (width>>1): 69>>1=34
 * so 120-34=86; 79>>1=39 so 120-39=81. Logical art is never scaled.
 *
 * Transparency reuses the existing native PNG pipeline (strip-tRNS +
 * RGB565 magenta key via `renderer.loadImage`); this module never decodes
 * bytes itself and paints only already-keyed sources, so raw magenta can
 * never appear and black stays opaque. No `.analysis` imports.
 */

import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  SPLASH_ANCHOR,
  SPLASH_CHILD_EA,
  SPLASH_CHILD_MOBILE,
  SPLASH_EA_H,
  SPLASH_EA_SHA,
  SPLASH_EA_W,
  SPLASH_EA_X,
  SPLASH_EA_Y,
  SPLASH_GROUP,
  SPLASH_MOBILE_H,
  SPLASH_MOBILE_SHA,
  SPLASH_MOBILE_W,
  SPLASH_MOBILE_X,
  SPLASH_MOBILE_Y,
} from '../ui/native-startup-splash.js';

export const SPLASH_LOGICAL_W = 240;
export const SPLASH_LOGICAL_H = 400;
export const SPLASH_BACKGROUND = '#ffffff';

/**
 * Frozen draw plan for one splash frame (positions + anchor + sizes).
 * @returns {any}
 */
export function buildStartupSplashPlan() {
  return Object.freeze({
    group: SPLASH_GROUP,
    background: SPLASH_BACKGROUND,
    w: SPLASH_LOGICAL_W,
    h: SPLASH_LOGICAL_H,
    children: Object.freeze([
      Object.freeze({
        child: SPLASH_CHILD_EA,
        sha: SPLASH_EA_SHA,
        w: SPLASH_EA_W,
        h: SPLASH_EA_H,
        x: SPLASH_EA_X,
        y: SPLASH_EA_Y,
        anchor: SPLASH_ANCHOR,
      }),
      Object.freeze({
        child: SPLASH_CHILD_MOBILE,
        sha: SPLASH_MOBILE_SHA,
        w: SPLASH_MOBILE_W,
        h: SPLASH_MOBILE_H,
        x: SPLASH_MOBILE_X,
        y: SPLASH_MOBILE_Y,
        anchor: SPLASH_ANCHOR,
      }),
    ]),
  });
}

/**
 * Native top-left of a planned child (integer anchor math).
 * @param {any} child
 * @returns {any}
 */
export function splashChildTopLeft(child) {
  if (!child || typeof child !== 'object') throw new TypeError('startup-splash paint: child required');
  return applyAnchor(child.x, child.y, child.w, child.h, child.anchor);
}

/**
 * Validate the two original manifest children (records, not pixels):
 * exact group order indices 4/5, exact SHA identities, exact PNG dims,
 * PNG format. Throws a diagnosed error; callers keep the previous frame
 * and route through the existing boot error path (never a silent skip).
 * @param {any} items
 * @returns {boolean}
 */
export function validateStartupSplashItems(items) {
  if (!Array.isArray(items) || items.length !== 2) {
    throw new Error('startup-splash art unavailable: p/RMH[4..5]');
  }
  const [ea, mobile] = items;
  if (ea?.id !== SPLASH_EA_SHA) throw new Error('startup-splash art unavailable: p/RMH[4] identity');
  if (mobile?.id !== SPLASH_MOBILE_SHA) throw new Error('startup-splash art unavailable: p/RMH[5] identity');
  if (ea?.width !== SPLASH_EA_W || ea?.height !== SPLASH_EA_H) {
    throw new Error('startup-splash art unavailable: p/RMH[4] dimensions');
  }
  if (mobile?.width !== SPLASH_MOBILE_W || mobile?.height !== SPLASH_MOBILE_H) {
    throw new Error('startup-splash art unavailable: p/RMH[5] dimensions');
  }
  if (ea?.format !== 'png' || mobile?.format !== 'png') {
    throw new Error('startup-splash art unavailable: p/RMH PNG format');
  }
  return true;
}

/**
 * Validate decoded sources before any visible write: both must be present
 * with positive dimensions. Dimension-exactness is already proven on the
 * manifest records above (which carry the original widths); decoded
 * canvases only need to be drawable so a slow decode still yields its
 * visible frame instead of a false failure.
 * @param {any} ea
 * @param {any} mobile
 * @returns {boolean}
 */
export function validateStartupSplashDecoded(ea, mobile) {
  for (const [name, img] of [['p/RMH[4]', ea], ['p/RMH[5]', mobile]]) {
    if (!img || typeof img !== 'object') throw new Error(`startup-splash art unavailable: ${name}`);
    if (!Number.isFinite(img.width) || !Number.isFinite(img.height) || img.width <= 0 || img.height <= 0) {
      throw new Error(`startup-splash art unavailable: ${name}`);
    }
  }
  return true;
}

/**
 * Synchronous splash paint on any 2D context (visible or private staging):
 * full white fill, then the two keyed children at their native anchored
 * top-lefts, unscaled. All validation runs BEFORE the context is touched,
 * so a failure commits nothing. Returns 'painted'.
 * @param {any} ctx
 * @param {any} ea
 * @param {any} mobile
 * @returns {string}
 */
export function paintStartupSplashFrame(ctx, ea, mobile) {
  if (!ctx || typeof ctx !== 'object') throw new TypeError('startup-splash paint: context required');
  validateStartupSplashDecoded(ea, mobile);
  const plan = buildStartupSplashPlan();
  if (typeof ctx.fillRect !== 'function' || typeof ctx.drawImage !== 'function') {
    throw new TypeError('startup-splash paint: 2D context required');
  }
  const wasAlpha = ctx.globalAlpha;
  const wasFill = ctx.fillStyle;
  ctx.globalAlpha = 1;
  ctx.fillStyle = plan.background;
  ctx.fillRect(0, 0, plan.w, plan.h);
  const [eaLeft, eaTop] = splashChildTopLeft(plan.children[0]);
  const [mobileLeft, mobileTop] = splashChildTopLeft(plan.children[1]);
  ctx.drawImage(ea, Math.round(eaLeft), Math.round(eaTop));
  ctx.drawImage(mobile, Math.round(mobileLeft), Math.round(mobileTop));
  try {
    ctx.globalAlpha = wasAlpha;
    ctx.fillStyle = wasFill;
  } catch { /* expected: restore is best-effort */ }
  return 'painted';
}

/**
 * Compose the full splash frame on a private offscreen surface and return
 * it. The host presents it with exactly one drawImage only after every
 * async gate revalidates, so a stale or failed preflight can never clear
 * the visible framebuffer midway. Zero visible writes by construction.
 * @param {any} doc
 * @param {any} ea
 * @param {any} mobile
 * @returns {any}
 */
export function composeStartupSplashFrame(doc, ea, mobile) {
  if (!doc || typeof doc.createElement !== 'function') {
    throw new TypeError('startup-splash paint: document required for staging');
  }
  validateStartupSplashDecoded(ea, mobile);
  const canvas = doc.createElement('canvas');
  canvas.width = SPLASH_LOGICAL_W;
  canvas.height = SPLASH_LOGICAL_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('startup-splash art unavailable: staging context');
  try {
    ctx.imageSmoothingEnabled = false;
  } catch { /* expected: hint only */ }
  paintStartupSplashFrame(ctx, ea, mobile);
  return canvas;
}
