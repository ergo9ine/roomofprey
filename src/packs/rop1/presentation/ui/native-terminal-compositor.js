// @ts-check
/** Local staged terminal compositor (GO/credits/network).
 *
 * The shared `src/render/renderer.js` stays protected (root choice lane
 * owns prepareScene/commitPreparedScene/paintComposedScene). This helper
 * stages a full terminal plan offscreen using the same image sources and
 * op semantics as the accepted render modules, then commits with a single
 * synchronous canvas blit only after the caller revalidates current
 * ownership. A late painter exception therefore leaves the previous
 * complete visible frame untouched (zero partial writes), publishes zero
 * receipts, and arms no completion. Callers freeze on 'failed' via a
 * bounded retained plan (exactly one retained op list) instead of
 * stepping to later frames.
 */

import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { paintNativeAlphaImage } from '../../../../platform/classic/native-alpha.js';

export const TERMINAL_STAGE_W = 240;
export const TERMINAL_STAGE_H = 400;

function requireStageDocument() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    throw new Error('native-terminal-compositor: document required for staging');
  }
}

/**
 * Build an offscreen 2d context with the same font. Images are the already
 * resolved canvases from the caller's assets (renderer.loadImage cache);
 * no new asset loads happen here.
 */
export function createTerminalStage(/** @type {any} */ renderer) {
  requireStageDocument();
  const stage = document.createElement('canvas');
  stage.width = TERMINAL_STAGE_W;
  stage.height = TERMINAL_STAGE_H;
  const ctx = stage.getContext('2d');
  if (!ctx) throw new Error('native-terminal-compositor: 2d context unavailable');
  try { ctx.imageSmoothingEnabled = false; } catch { /* expected: image smoothing is best-effort on stubbed contexts */ }
  return { stage, ctx, font: renderer?.font ?? null };
}

/** Facade mimicking the Renderer methods used by terminal painters. */
function stageFacade(/** @type {any} */ stage, /** @type {any} */ font) {
  return {
    ctx: stage.ctx,
    font,
    clear() {
      stage.ctx.globalAlpha = 1;
      stage.ctx.fillStyle = '#000';
      stage.ctx.fillRect(0, 0, TERMINAL_STAGE_W, TERMINAL_STAGE_H);
    },
    drawAnchored(/** @type {any} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ anchor, /** @type {any} */ alpha = 1, /** @type {any} */ nativeAlpha = false) {
      const [left, top] = applyAnchor(x, y, source.width, source.height, anchor);
      if (nativeAlpha && alpha !== 1) {
        // Honor the painter's blend on the private frame, never the visible
        // renderer. A failed raster read still aborts the whole staged paint.
        const raster = { w: source.width, h: source.height,
          data: source.getContext('2d').getImageData(0, 0, source.width, source.height).data };
        paintNativeAlphaImage(stage.ctx, raster, Math.round(left), Math.round(top), Math.round(alpha * 255));
        return;
      }
      stage.ctx.globalAlpha = alpha;
      stage.ctx.drawImage(source, Math.round(left), Math.round(top));
      stage.ctx.globalAlpha = 1;
    },
    drawSpriteParts(/** @type {any} */ images, /** @type {any} */ parts, /** @type {any} */ originX, /** @type {any} */ originY, /** @type {any} */ alpha = 1, /** @type {any} */ nativeAlpha = false) {
      stage.ctx.globalAlpha = alpha;
      for (const part of parts) {
        const source = images[part.image];
        if (!source) throw new Error(`native-terminal-compositor: sprite part images[${part.image}] missing`);
        const x = Math.round(originX + part.x), y = Math.round(originY + part.y);
        if (nativeAlpha && alpha !== 1) {
          const raster = { w: source.width, h: source.height,
            data: source.getContext('2d').getImageData(0, 0, source.width, source.height).data };
          paintNativeAlphaImage(stage.ctx, raster, x, y, Math.round(alpha * 255));
        } else stage.ctx.drawImage(source, x, y);
      }
      stage.ctx.globalAlpha = 1;
    },
    drawRunText(/** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color, /** @type {any} */ align = 'left') {
      if (!font) throw new Error('native-terminal-compositor: recovered font required for text');
      let left = x;
      if (align === 'center' || align === 'right') {
        const width = font.measureLine(text).width;
        left = align === 'center' ? x - (width >> 1) : x - width;
      }
      font.drawLine(stage.ctx, text, left, y, { color: color || '#fff' });
    },
  };
}

function isFb565Renderer(/** @type {any} */ renderer) { return renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.fb.clone === 'function' && typeof renderer.fb.copyFrom === 'function'; }

/**
 * Facade over a cloned fb565 stage. Painters see the same method shape as
 * the Canvas2D facade, but every draw blits straight into the pure
 * framebuffer stage: no canvas allocation and no raster reads on sources.
 */
function fbStageFacade(/** @type {any} */ stageFb, /** @type {any} */ stageCtx, /** @type {any} */ font, /** @type {any} */ renderer, /** @type {any} */ onDrawList) {
  return {
    ctx: stageCtx,
    fb: stageFb,
    font,
    executeUiDrawList(/** @type {any} */ drawList, /** @type {any} */ opts) {
      if (typeof renderer?.executeDrawListOn !== 'function') {
        throw new TypeError('native-terminal-compositor: renderer.executeDrawListOn required');
      }
      renderer.executeDrawListOn(stageFb, drawList, opts);
      if (typeof onDrawList === 'function') onDrawList(drawList);
      return 'painted';
    },
    clear() {
      stageFb.clear(0);
    },
    drawAnchored(/** @type {any} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ anchor, /** @type {any} */ alpha = 1, /** @type {any} */ nativeAlpha = false) {
      const [left, top] = applyAnchor(x, y, source.width, source.height, anchor);
      stageFb.blitImage(source, Math.round(left), Math.round(top), {
        alpha: Math.round(Math.max(0, Math.min(1, alpha)) * 255),
        nativeAlpha: nativeAlpha === true,
      });
    },
    drawSpriteParts(/** @type {any} */ images, /** @type {any} */ parts, /** @type {any} */ originX, /** @type {any} */ originY, /** @type {any} */ alpha = 1, /** @type {any} */ nativeAlpha = false) {
      for (const part of parts) {
        const source = images[part.image];
        if (!source) throw new Error(`native-terminal-compositor: sprite part images[${part.image}] missing`);
        stageFb.blitImage(source, Math.round(originX + part.x), Math.round(originY + part.y), {
          alpha: Math.round(Math.max(0, Math.min(1, alpha)) * 255),
          nativeAlpha: nativeAlpha === true,
        });
      }
    },
    drawRunText(/** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color, /** @type {any} */ align = 'left') {
      if (!font) throw new Error('native-terminal-compositor: recovered font required for text');
      let left = x;
      if (align === 'center' || align === 'right') {
        const width = font.measureLine(text).width;
        const nativeWidth = width === 0 ? 0 : width + 1;
        left = align === 'center' ? x - (nativeWidth >> 1) : x - nativeWidth;
      }
      font.drawLine(stageCtx, text, left, y, { color: color || '#fff' });
    },
  };
}

/**
 * Stage `paint(facade, assets, plan)` offscreen, then commit with one
 * synchronous blit after `isCurrent()` revalidates. Returns
 * 'painted' | 'stale' | 'failed'. 'failed' touches zero visible pixels.
 * `paint` must be synchronous (no awaits between final draw and commit).
 * fb565 renderers stage on a cloned framebuffer and commit atomically via
 * `copyFrom`; every other renderer keeps the legacy Canvas2D path.
 */
export function stageAndCommitTerminalPlan(/** @type {any} */ renderer, /** @type {any} */ assets, /** @type {any} */ plan, /** @type {any} */ paint, /** @type {any} */ isCurrent) {
  if (typeof paint !== 'function') throw new TypeError('native-terminal-compositor: paint function required');
  if (typeof isCurrent !== 'function') throw new TypeError('native-terminal-compositor: isCurrent function required');
  if (renderer?.fb?.kind === 'rop1-fb565') return stageAndCommitFb565(renderer, assets, plan, paint, isCurrent);
  return stageAndCommitLegacy(renderer, assets, plan, paint, isCurrent);
}

function stageAndCommitFb565(/** @type {any} */ renderer, /** @type {any} */ assets, /** @type {any} */ plan, /** @type {any} */ paint, /** @type {any} */ isCurrent) {
  if (!isFb565Renderer(renderer)) {
    throw new TypeError('native-terminal-compositor: visible renderer required');
  }
  if (isCurrent() !== true) return 'stale';
  let stageFb;
  let stageCtx;
  try {
    stageFb = renderer.fb.clone();
    stageCtx = typeof renderer.createContextShim === 'function' ? renderer.createContextShim(stageFb) : null;
  } catch {
    return 'failed';
  }
  if (!stageFb || !stageCtx) return 'failed';
  let stagedDrawList = null;
  const facade = fbStageFacade(stageFb, stageCtx, renderer.font ?? null, renderer, (/** @type {any} */ list) => { stagedDrawList = list; });
  try {
    const out = paint(facade, assets, plan);
    if (out !== 'painted' && out !== undefined) return out === 'stale' ? 'stale' : 'failed';
  } catch {
    return 'failed';
  }
  if (isCurrent() !== true) return 'stale';
  try {
    renderer.fb.copyFrom(stageFb);
    if (stagedDrawList !== null) renderer.lastDrawList = stagedDrawList;
    renderer.present?.();
  } catch {
    return 'failed';
  }
  return 'painted';
}

function stageAndCommitLegacy(/** @type {any} */ renderer, /** @type {any} */ assets, /** @type {any} */ plan, /** @type {any} */ paint, /** @type {any} */ isCurrent) {
  if (!renderer || !renderer.ctx || typeof renderer.ctx.drawImage !== 'function') {
    throw new TypeError('native-terminal-compositor: visible renderer required');
  }
  if (isCurrent() !== true) return 'stale';
  let stage;
  try {
    stage = createTerminalStage(renderer);
  } catch {
    return 'failed';
  }
  const facade = stageFacade(stage, stage.font);
  try {
    const out = paint(facade, assets, plan);
    if (out !== 'painted' && out !== undefined) return out === 'stale' ? 'stale' : 'failed';
  } catch {
    return 'failed';
  }
  if (isCurrent() !== true) return 'stale';
  try {
    const ctx = renderer.ctx;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = 1;
    ctx.drawImage(stage.stage, 0, 0);
    ctx.globalAlpha = prevAlpha;
    renderer.present?.();
  } catch {
    return 'failed';
  }
  return 'painted';
}
