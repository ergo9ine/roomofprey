// @ts-check
/** Shared display-layout attach/resize/dispose machinery. */
import { rop1DisplayGeometry, rop1DisplayPoint, rop1DisplayPolicy, rop1DisplaySmoothDownscale } from './rop1-geometry.js';

const layouts = new WeakMap();

/**
 * @param {any} targetStyle
 * @param {any} saved
 */
function restoreStyleKeys(targetStyle, saved) {
  if (!targetStyle || typeof targetStyle !== 'object') return;
  for (const [k, val] of Object.entries(saved)) {
    if (val === undefined) delete targetStyle[k];
    else targetStyle[k] = val;
  }
}

/**
 * @param {any} canvas
 * @returns {any}
 */
function findFrameWrap(canvas) {
  return canvas.closest('.frame-wrap')
    ?? canvas.getRootNode?.().host?.closest?.('.frame-wrap')
    ?? canvas.ownerDocument?.querySelector?.('.frame-wrap');
}

/**
 * Measure the stage content box (null when it has no physical pixels).
 * @param {any} env
 * @returns {any}
 */
function displayMeasure(env) {
  const { stage, win } = env;
  const box = stage.getBoundingClientRect(), style = win.getComputedStyle(stage);
  const left = parseFloat(style.paddingLeft) || 0, right = parseFloat(style.paddingRight) || 0;
  const top = parseFloat(style.paddingTop) || 0, bottom = parseFloat(style.paddingBottom) || 0;
  const rect = { left: box.left + left, top: box.top + top,
    width: box.width - left - right, height: box.height - top - bottom };
  const dpr = win.devicePixelRatio || 1;
  const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
  if (width <= 0 || height <= 0) return null;
  return { rect, dpr, width, height, left, top };
}

/**
 * CSS/device scales for one measured box.
 * @param {any} env
 * @param {any} measure
 * @returns {{scaleX:number,scaleY:number}}
 */
function displayScales(env, measure) {
  const { exactScale } = env;
  const { rect, width, height, dpr } = measure;
  // S22-V01: pack 1 stretches the rounded physical buffer over the
  // measured content box, so its CSS/device ratio is width/rect.width,
  // not the browser's float devicePixelRatio. Drawing and input then
  // share one exact ratio at fractional DPR and at rounded buffers.
  return {
    scaleX: exactScale && rect.width > 0 ? width / rect.width : dpr,
    scaleY: exactScale && rect.height > 0 ? height / rect.height : dpr,
  };
}

/**
 * Size/position the frame wrap for one geometry and publish the layout.
 * @param {any} env
 * @param {any} frame
 */
function applyDisplayFrame(env, frame) {
  const { stage, wrap, layout } = env;
  const { geometry, rect, dpr, width, height, scaleX, scaleY, left, top } = frame;
  const frameW = (geometry.vertices[2] - geometry.drawX) / scaleX;
  const frameH = (geometry.vertices[5] - geometry.vertices[1]) / scaleY;
  wrap.style.width = `${frameW}px`;
  wrap.style.height = `${frameH}px`;
  // Position from the content origin: flex centering would round the
  // fractional frame size to CSS layout units before placing its top.
  stage.style.position = 'relative';
  wrap.style.position = 'absolute';
  wrap.style.margin = '0';
  wrap.style.left = `${left + geometry.drawX / scaleX}px`;
  wrap.style.top = `${top + geometry.drawY / scaleY}px`;
  const changed = !layout.geometry || width !== layout.geometry.width || height !== layout.geometry.height
    || dpr !== layout.dpr || rect.left !== layout.rect.left || rect.top !== layout.rect.top;
  layout.geometry = geometry;
  layout.rect = rect;
  layout.dpr = dpr;
  layout.cssScaleX = scaleX;
  layout.cssScaleY = scaleY;
  if (changed) layout.onchange?.();
}

/**
 * One layout resize pass over the shared display env bag.
 * @param {any} env
 */
function displayResize(env) {
  const measure = displayMeasure(env);
  if (!measure) return;
  const geometry = env.geometryFn(measure.width, measure.height);
  applyDisplayFrame(env, { geometry, ...measure, ...displayScales(env, measure) });
}

/**
 * (Re)watch the current DPR media query; a change resizes and re-watches.
 * @param {any} env
 */
function watchDisplayDpr(env) {
  if (env.disposed) return;
  if (env.dprQuery && env.dprHandler) {
    try { env.dprQuery.removeEventListener?.('change', env.dprHandler); } catch { /* expected: best-effort listener removal when rewatching DPR */ }
  }
  env.dprQuery = env.win.matchMedia?.(`(resolution: ${env.win.devicePixelRatio || 1}dppx)`) ?? null;
  env.dprHandler = () => {
    if (env.disposed) return;
    displayResize(env);
    watchDisplayDpr(env);
  };
  env.dprQuery?.addEventListener?.('change', env.dprHandler, { once: true });
}

/**
 * Dispose one display layout: listeners, presenter, saved styles, canvases.
 * @param {any} env
 */
function disposeDisplayLayout(env) {
  if (env.disposed) return;
  env.disposed = true;
  try { env.win.removeEventListener?.('resize', env.resize); } catch { /* expected: best-effort listener removal on dispose */ }
  try { env.win.visualViewport?.removeEventListener?.('resize', env.resize); } catch { /* expected: best-effort listener removal on dispose */ }
  if (env.resizeObserver) {
    try { env.resizeObserver.disconnect?.(); } catch { /* expected: best-effort observer disconnect on dispose */ }
    env.resizeObserver = null;
  }
  if (env.dprQuery && env.dprHandler) {
    try { env.dprQuery.removeEventListener?.('change', env.dprHandler); } catch { /* expected: best-effort listener removal on dispose */ }
  }
  env.dprQuery = null;
  env.dprHandler = null;
  try { env.layout.presenter?.dispose?.(); } catch { /* expected: best-effort presenter disposal on dispose */ }
  restoreStyleKeys(env.stage.style, { position: env.savedStagePosition });
  restoreStyleKeys(env.wrap.style, env.savedWrapStyles);
  for (const [attachedCanvas, saved] of env.cleanupCanvases.entries()) {
    restoreStyleKeys(attachedCanvas.style, saved.styles);
    try { delete attachedCanvas[saved.pointProp]; } catch { /* expected: read-only property fallback on non-configurable mock */ attachedCanvas[saved.pointProp] = undefined; }
  }
  env.cleanupCanvases.clear();
  env.layout.onchange = null;
  env.layout.presenter = undefined;
  env.layoutsMap.delete(env.wrap);
}

/**
 * First-time layout setup for a frame-wrap: state, resize wiring, DPR watch.
 * @param {any} env
 */
function setupDisplayLayout(env) {
  env.layout = { geometry: null, rect: null, dpr: 1, onchange: null, stage: env.stage, cleanupCanvases: env.cleanupCanvases };
  env.resize = () => displayResize(env);
  env.layoutsMap.set(env.wrap, env.layout);
  // Some hosts change DPR without a CSS resize or resolution event.
  // A number comparison at presentation/input time avoids layout reads per frame.
  env.layout.sampleDpr = () => { if ((env.win.devicePixelRatio || 1) !== env.layout.dpr) env.resize(); };
  env.win.addEventListener('resize', env.resize);
  env.win.visualViewport?.addEventListener('resize', env.resize);
  if (env.win.ResizeObserver) {
    env.resizeObserver = new env.win.ResizeObserver(env.resize);
    env.resizeObserver.observe(env.stage);
  }
  env.resize();
  watchDisplayDpr(env);
  env.layout.dispose = () => disposeDisplayLayout(env);
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function attachDisplay(ctx) {
  const { canvas, geometryFn, pointFn, pointProp, layoutsMap, exactScale = false } = ctx;
  if (canvas.width !== 240 || canvas.height !== 400 || !canvas.closest || !canvas.style) return null;
  const wrap = findFrameWrap(canvas);
  const stage = wrap?.closest('.stage');
  const win = canvas.ownerDocument?.defaultView;
  // Inspect mode deliberately keeps its bounded, scrollable diagnostic shell.
  if (!stage || !win || canvas.ownerDocument.documentElement.dataset.inspect === '1') return null;
  /** @type {any} */
  let layout = layoutsMap.get(wrap);
  if (!layout) {
    const env = {
      canvas, geometryFn, pointFn, pointProp, layoutsMap, exactScale,
      wrap, stage, win,
      layout: null,
      cleanupCanvases: new Map(),
      savedStagePosition: stage.style?.position,
      savedWrapStyles: {
        width: wrap.style?.width,
        height: wrap.style?.height,
        position: wrap.style?.position,
        margin: wrap.style?.margin,
        left: wrap.style?.left,
        top: wrap.style?.top,
      },
      resizeObserver: null, dprQuery: null, dprHandler: null, disposed: false, resize: null,
    };
    setupDisplayLayout(env);
    layout = env.layout;
  }
  if (!layout.geometry) return null;
  if (layout.cleanupCanvases && !layout.cleanupCanvases.has(canvas)) {
    layout.cleanupCanvases.set(canvas, {
      pointProp,
      styles: { width: canvas.style?.width, height: canvas.style?.height },
    });
  }
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas[pointProp] = (/** @type {any} */ event) => {
    layout.sampleDpr();
    return pointFn(event, layout.geometry, layout.rect, layout.dpr);
  };
  return layout;
}

/**
 * Only real pack-1 game surfaces install this adapter; software/offscreen canvases do not.
 * @param {any} canvas
 * @param {any} [policy]
 * @returns {any}
 */
export function attachRop1Display(canvas, policy = null) {
  const pointFn = (/** @type {any} */ event, /** @type {any} */ geometry, /** @type {any} */ rect, /** @type {any} */ dpr) => rop1DisplayPoint(event, geometry, rect, dpr, policy);
  const layout = attachDisplay({
    canvas, geometryFn: rop1DisplayGeometry, pointFn, pointProp: 'rop1DisplayPoint', layoutsMap: layouts, exactScale: true,
  });
  if (layout) {
    // One downscale callback for the generic presenter, resolved here
    // where the Pack-1 policy already lives. An explicit attach policy
    // is retained on the layout, so reattaching without one cannot
    // silently drop strict-original; with no explicit policy ever
    // given, the callback re-reads the live active policy (entry URL
    // binding and session binding) on every present.
    if (policy != null) layout.rop1PatchPolicy = rop1DisplayPolicy(policy);
    const explicitPolicy = layout.rop1PatchPolicy ?? null;
    layout.smoothDownscale = (/** @type {any} */ geometry) => rop1DisplaySmoothDownscale(geometry, explicitPolicy);
  }
  return layout;
}
