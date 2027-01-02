// @ts-check
import { getActivePatchPolicy } from '../contracts/patch-policy.js';

const f = Math.fround;
const floatBits = new Float32Array(1);
const floatWords = new Uint32Array(floatBits.buffer);
const layouts = new WeakMap();

/**
 * libmidas_bridge 0x1a9e34..0x1a9ed0 and Texture2D constructor 0x699fc.
 * @param {any} width
 * @param {any} height
 * @returns {any}
 */
export function rop1DisplayGeometry(width, height) {
  const scale = Math.min(f(f(width) / 240), f(f(height) / 400));
  const scaledW = f(240 * scale), scaledH = f(400 * scale);
  // DEX touch margin (classes.dex 0x3c67e..0x3c690): the logical*scale product
  // is rounded before the subtraction. Kept separate as a reference value.
  const marginX = f(f(f(width) - scaledW) * 0.5);
  const marginY = f(f(f(height) - scaledH) * 0.5);
  // libmidas_bridge 0x1a9e88/0x1a9e98 FMADD fuses the product and the
  // subtraction with one rounding; 0x1a9ea0/0x1a9ea4 halve and 0x1a9eb8/0x1a9ec0
  // FCVTZU truncate to unsigned integers passed to Texture2D 0x699fc.
  const spareW = f(scale * f(-240) + f(width));
  const spareH = f(scale * f(-400) + f(height));
  const bridgeMarginX = f(spareW * f(0.5));
  const bridgeMarginY = f(spareH * f(0.5));
  // S22-01: the bridge truncates the fused letterbox margin to an integer device pixel (FCVTZU 0x1a9eb8/0x1a9ec0) and Texture2D 0x699fc draws from it; the B85 shared margin is now that integer for both the quad and the touch map.
  const drawX = Math.max(0, Math.trunc(bridgeMarginX)), drawY = Math.max(0, Math.trunc(bridgeMarginY));
  const right = f(drawX + scaledW), top = f(f(height) - drawY);
  const bottom = f(top - scaledH);
  return { width, height, scale, drawX, drawY, marginX, marginY,
    vertices: new Float32Array([drawX, bottom, right, bottom, drawX, top, right, top]) };
}

/**
 * @param {any} options
 * @returns {any}
 */
function rop1DisplayPolicy(options) {
  if (options && typeof options.isEnabled === 'function') return options;
  const selected = options?.patchPolicy ?? options?.policy ?? null;
  return selected ?? getActivePatchPolicy();
}

/**
 * Pack-1 presentation sampling policy for one physical geometry: smooth
 * (linear) sampling only for a true sub-1:1 downscale of the 240x400
 * source (geometry scale < 1) in ordinary patched mode. Exact 1:1 and
 * every upscale (including a 800x360 viewport at DPR 2, whose physical
 * buffer is 1600x720) stay native nearest, as does strict-original.
 * `policy` follows rop1DisplayPolicy: an explicit policy wins, otherwise
 * the live active policy is re-read on each call. The generic presenter
 * receives only the resulting boolean via the layout callback installed
 * by attachRop1Display; raster, input and quad geometry never change.
 * @param {any} geometry
 * @param {any} [policy]
 * @returns {boolean}
 */
export function rop1DisplaySmoothDownscale(geometry, policy = null) {
  if (!geometry) return false;
  let scale = Number.isFinite(geometry.scale) && geometry.scale > 0 ? geometry.scale : NaN;
  if (!Number.isFinite(scale)) {
    const vertexW = geometry.vertices ? geometry.vertices[2] - (geometry.drawX || 0) : NaN;
    const vertexH = geometry.vertices ? geometry.vertices[5] - geometry.vertices[1] : NaN;
    if (vertexW > 0 && vertexH > 0) scale = Math.min(vertexW / 240, vertexH / 400);
    else if (geometry.width > 0 && geometry.height > 0) {
      scale = Math.min(geometry.width / 240, geometry.height / 400);
    }
  }
  if (!(scale < 1)) return false;
  const resolved = rop1DisplayPolicy(policy);
  return resolved.mode !== 'strict-original' && resolved.isStrictOriginal !== true;
}

/**
 * @param {number} value
 * @param {number} max
 * @returns {number}
 */
function clampLogical(value, max) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, value));
}

/**
 * Native FixedRenderGeometry.touchX/touchY DEX0x3c516..0x3c580 float32
 * chain: every multiply/divide/subtract rounds to binary32 before the
 * float-to-int truncation. `originX/originY` keep the B86 split visible:
 * native draw truncates its margin while the Java touch map retains the
 * float margin.
 * @param {any} ctx
 * @returns {{x:number,y:number}}
 */
function projectRop1NativeTouch(ctx) {
  const { event, geometry, rect, dpr, originX, originY } = ctx;
  const viewW = Math.max(1, Math.round(rect.width * dpr));
  const viewH = Math.max(1, Math.round(rect.height * dpr));
  const px = f((event.clientX - rect.left) * dpr);
  const py = f((event.clientY - rect.top) * dpr);
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - originX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - originY) / geometry.scale));
  return { x, y };
}

/**
 * @param {number} value
 * @returns {number}
 */
function f32Lo(value) {
  if (!Number.isFinite(value) || value === 0) return value === 0 ? -1.401298464324817e-45 : value;
  floatBits[0] = value;
  const bits = floatWords[0];
  floatWords[0] = value > 0 ? bits - 1 : bits + 1;
  return floatBits[0];
}

/**
 * @param {number} value
 * @returns {number}
 */
function f32Hi(value) {
  if (!Number.isFinite(value) || value === 0) return value === 0 ? 1.401298464324817e-45 : value;
  floatBits[0] = value;
  const bits = floatWords[0];
  floatWords[0] = value > 0 ? bits + 1 : bits - 1;
  return floatBits[0];
}

/**
 * Recover an integer physical pixel when the candidate's own CSS position
 * lies inside the client coordinate's float32 rounding interval.
 * @param {any} ctx
 * @returns {number|null}
 */
function recoverPixel(ctx) {
  if (Math.fround(ctx.client) !== ctx.client) return null;
  const candidate = Math.round(ctx.point);
  const css = ctx.bufferGrid && ctx.extent > 0 && ctx.size > 0
    ? ctx.origin + (candidate * ctx.size) / ctx.extent
    : ctx.origin + candidate / ctx.dpr;
  const lo = (ctx.client + f32Lo(ctx.client)) / 2;
  const hi = (ctx.client + f32Hi(ctx.client)) / 2;
  return css >= lo && css <= hi ? candidate : null;
}

/**
 * Project one physical touch through the exact rational input map.
 * @param {any} ctx
 */
function projectRop1ExactTouch(ctx) {
  const { event, geometry, rect, dpr, originX, originY } = ctx;
  // FixedRenderGeometry.touchX/Y DEX0x3c516..0x3c580: mul, div, sub, div, float-to-int.
  // Approved ROP1-B87 (S22-V01): the APK rounds every input operation to float32, moving an exact HUD boundary by one logical pixel; a plain double quotient can still land one ulp under that integer, so the port uses an exact rational.
  const width = geometry.width, height = geometry.height;
  const useW = width * 400 <= height * 240;
  const sn = useW ? width : height;
  const sd = useW ? 240 : 400;
  // Approved ROP1-B86 (S22-R3-01-net) as corrected by S22-01: the drawn quad
  // owns the touch origin, so both recovered and continuous input project
  // from geometry.drawX/drawY. The draw origin is max(0, trunc(fused margin));
  // a negative float32 margin is the zero-width letterbox (320x480 has
  // marginY = -1.5e-5), not an offset, so it must not move the exact boundary.
  // S22-V01: one grid per axis for the recovered and the continuous point.
  // MainActivity$GameSurface.onTouchEvent (classes.dex 0x3c982/0x3c99a) hands
  // MotionEvent.getX/getY to FixedRenderGeometry.touchX/touchY in physical
  // View pixels. The browser device grid (dpr) and the rounded GL buffer
  // (width/rect.width) differ only by the buffer's integer rounding; use the
  // finer one so the integer buffer never loses a physical pixel. At
  // 1463x823@1.75 the buffer (2560 for 2560.25 device px) is coarser, at the
  // 393 and 360 phone stages it is finer. Picking the grid only inside the
  // recovery branch made a larger clientX project backwards at 1463x823.
  const bufferGridX = rect.width > 0 && width / rect.width >= dpr;
  const bufferGridY = rect.height > 0 && height / rect.height >= dpr;
  // Carry the buffer map as one reduced numerator/denominator until the final
  // truncation: a rounded width/rect.width ratio (511/393) or a multiply/
  // divide round trip moves the exact 110 character edge one logical pixel
  // low. The device grid is delta*dpr directly.
  const xFactorNum = bufferGridX ? width * sd : dpr * sd;
  const xFactorDen = bufferGridX ? rect.width * sn : sn;
  const yFactorNum = bufferGridY ? height * sd : dpr * sd;
  const yFactorDen = bufferGridY ? rect.height * sn : sn;
  // S22-01 review: continuous input projects from the shared integer origin
  // in one reduced quotient ((delta*n*sn - draw*d*sd)/(d*sn), the same
  // reduced form the recovered branch uses) instead of subtracting two
  // rounded double quotients, so a genuine quarter pixel stays on its exact
  // boundary ((434.25-299)*240/1082 = 30). The double numerator keeps the
  // S22-V01 large-integer rounding that holds the decimal 110/131 edges.
  const projectContinuous = (/** @type {any} */ delta, /** @type {any} */ factorNum, /** @type {any} */ factorDen, /** @type {any} */ draw) =>
    Math.trunc((delta * factorNum * sn - draw * factorDen * sd) / (factorDen * sn));
  const physicalX = (event.clientX - rect.left) * (bufferGridX ? width / rect.width : dpr);
  const physicalY = (event.clientY - rect.top) * (bufferGridY ? height / rect.height : dpr);
  // S22-V01: the browser stores clientX/clientY as binary32 CSS pixels, so
  // the physical point can sit a few float32 ulps under the integer pixel the
  // APK host receives. Recover an integer pixel only when the candidate's own
  // CSS position lies inside that coordinate's float32 rounding interval; a
  // genuine subpixel pointer is outside it and stays on the exact rational.
  const snapX = recoverPixel({
    client: event.clientX, origin: rect.left, point: physicalX,
    bufferGrid: bufferGridX, extent: width, size: rect.width, dpr,
  });
  const snapY = recoverPixel({
    client: event.clientY, origin: rect.top, point: physicalY,
    bufferGrid: bufferGridY, extent: height, size: rect.height, dpr,
  });
  // touchX/touchY trunc((point - margin) / scale) with the B85 shared integer
  // origin and scale = sn/sd. Recovered pixels and continuous input project
  // from that origin in one exact reduced quotient, so a pixel at a column
  // edge truncates to its own column.
  const x = snapX === null
    ? projectContinuous(event.clientX - rect.left, xFactorNum, xFactorDen, originX)
    : Math.trunc((2 * sd * (snapX - originX)) / (2 * sn));
  const y = snapY === null
    ? projectContinuous(event.clientY - rect.top, yFactorNum, yFactorDen, originY)
    : Math.trunc((2 * sd * (snapY - originY)) / (2 * sn));
  return { x: Math.min(239, Math.max(0, x)), y: Math.min(399, Math.max(0, y)) };
}


/**
 * @param {any} input
 */
function emitRop1TouchPatches(input) {
  const { event, geometry, rect, dpr, policy, b86, b87, point } = input;
  if (b86 && (geometry.drawX !== geometry.marginX || geometry.drawY !== geometry.marginY)) {
    policy.patchFired({
      id: 'ROP1-B86',
      site: 'display.rop1.touchOrigin',
      detail: {
        drawX: geometry.drawX, drawY: geometry.drawY,
        marginX: geometry.marginX, marginY: geometry.marginY,
      },
    });
  }
  if (!b87) return;
  const native = projectRop1NativeTouch({
    event, geometry, rect, dpr,
    originX: b86 ? geometry.drawX : geometry.marginX,
    originY: b86 ? geometry.drawY : geometry.marginY,
  });
  if (native.x !== point.x || native.y !== point.y) {
    policy.patchFired({
      id: 'ROP1-B87',
      site: 'display.rop1.touchProjection',
      detail: { exactX: point.x, exactY: point.y, floatX: native.x, floatY: native.y },
    });
  }
}

/**
 * Project one physical touch through the active B86/B87 behavior.
 * @param {any} event
 * @param {any} geometry
 * @param {any} rect
 * @param {number} [dpr]
 * @param {any} [options]
 * @returns {{x:number,y:number}}
 */
export function rop1DisplayPoint(event, geometry, rect, dpr = 1, options = null) {
  const effectivePolicy = rop1DisplayPolicy(options);
  const b86 = effectivePolicy.isEnabled('ROP1-B86');
  const b87 = effectivePolicy.isEnabled('ROP1-B87');
  const originX = b86 ? geometry.drawX : geometry.marginX;
  const originY = b86 ? geometry.drawY : geometry.marginY;
  const touchCtx = { event, geometry, rect, dpr, originX, originY };
  const point = b87
    ? projectRop1ExactTouch(touchCtx)
    : projectRop1NativeTouch(touchCtx);
  const safe = { x: clampLogical(point.x, 239), y: clampLogical(point.y, 399) };
  emitRop1TouchPatches({ event, geometry, rect, dpr, policy: effectivePolicy, b86, b87, point: safe });
  return safe;
}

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
function attachDisplay(ctx) {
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

const rop2Layouts = new WeakMap();

/**
 * @param {any} width
 * @param {any} height
 * @returns {any}
 */
export function rop2DisplayGeometry(width, height) {
  const scale = Math.min(f(f(width) / 240), f(f(height) / 400));
  const scaledW = f(240 * scale), scaledH = f(400 * scale);
  // ORIGINAL-BUG P2-S22-03: NativeBridge 0x1a9eb8/0x1a9ec0 truncates draw offsets to integer pixels while Java retains float margins
  const drawX = Math.max(0, Math.trunc(f(f(f(width) - 240 * scale) * 0.5)));
  let drawY = Math.max(0, Math.trunc(f(f(f(height) - 400 * scale) * 0.5)));
  // Texture2D::Texture2D 0x811e4 @ 0x8125c..0x8130c: spareH =
  // f2iz(i2f(height) - scaledH); the supplied bridge Y disables the branch
  // when it is > 0, and spareH >= 2 substitutes spareH >> 1 as the vertical
  // origin (spareH == 1 keeps the supplied Y and only shifts the quad).
  const spareH = Math.trunc(f(f(height) - scaledH));
  if (drawY <= 0 && spareH >= 2) drawY = spareH >> 1;
  const marginX = f(f(f(width) - scaledW) * 0.5);
  const marginY = f(f(f(height) - scaledH) * 0.5);
  const right = f(drawX + scaledW), top = f(f(height) - drawY);
  const bottom = f(top - scaledH);
  return { width, height, scale, drawX, drawY, marginX, marginY,
    vertices: new Float32Array([drawX, bottom, right, bottom, drawX, top, right, top]) };
}

/**
 * @param {any} event
 * @param {any} geometry
 * @param {any} rect
 * @param {number} [dpr]
 * @returns {{x:number,y:number}}
 */
export function rop2DisplayPoint(event, geometry, rect, dpr = 1) {
  const px = f((event.clientX - rect.left) * dpr), py = f((event.clientY - rect.top) * dpr);
  const viewW = Math.max(1, Math.round(rect.width * dpr)), viewH = Math.max(1, Math.round(rect.height * dpr));
  // ORIGINAL-BUG P2-S22-02: FixedRenderGeometry touchX/touchY DEX0x3c516..0x3c580 single-precision float32 rounding moves exact boundaries by one logical pixel
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - geometry.marginX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - geometry.marginY) / geometry.scale));
  return { x: Math.min(239, Math.max(0, x)), y: Math.min(399, Math.max(0, y)) };
}

/**
 * @param {any} canvas
 * @returns {any}
 */
export function attachRop2Display(canvas) {
  return attachDisplay({
    canvas, geometryFn: rop2DisplayGeometry, pointFn: rop2DisplayPoint, pointProp: 'rop2DisplayPoint', layoutsMap: rop2Layouts,
  });
}

const rop3Layouts = new WeakMap();

/** libmidas_bridge.so display init 0x1a9e34 and Texture2D::Texture2D 0x9af5c.
 *  Scale is float32 min(W/240, H/400). Spare extents are one FMADD
 *  (0x1a9e88/0x1a9e98) of scale * -240/-400 + size, then halved (0x1a9ea0);
 *  the quad origin is the unsigned trunc. FixedRenderGeometry.<init>
 *  (classes.dex 0x3c67e..0x3c690) computes separate float32 multiply and
 *  subtract touch margins f(f(size - f(logical * scale)) * 0.5).
 * @param {any} width
 * @param {any} height
 * @returns {any}
 */
export function rop3DisplayGeometry(width, height) {
  const scale = Math.min(f(f(width) / f(240)), f(f(height) / f(400)));
  const scaledW = f(f(240) * scale);
  const scaledH = f(f(400) * scale);
  const spareW = f(scale * f(-240) + f(width));
  const spareH = f(scale * f(-400) + f(height));
  const marginX = f(spareW * f(0.5));
  const marginY = f(spareH * f(0.5));
  const touchMarginX = f(f(f(width) - scaledW) * f(0.5));
  const touchMarginY = f(f(f(height) - scaledH) * f(0.5));
  // ORIGINAL-BUG P3-S22-R2-01: FCVTZU at 0x1a9eb8/0x1a9ec0 drops a near-integer half-spare (320x480 margin 15.999994 -> origin 15)
  const drawX = marginX > 0 ? Math.trunc(marginX) : 0;
  let drawY = marginY > 0 ? Math.trunc(marginY) : 0;
  // Texture2D 0x9b008..0x9b018: supplied Y <= 0 and f2iz(height - scaledH) > 1
  // replaces the origin with spareH >> 1. The bridge's own trunc is already
  // > 0 whenever that spare is >= 2, so the cited quads do not move.
  const spareHi = Math.trunc(f(f(height) - scaledH));
  if (drawY <= 0 && spareHi > 1) drawY = spareHi >> 1;
  const right = f(drawX + scaledW);
  const top = f(f(height) - drawY);
  const bottom = f(top - scaledH);
  return {
    width, height, scale, drawX, drawY, marginX, marginY, touchMarginX, touchMarginY, scaledW, scaledH,
    vertices: new Float32Array([drawX, bottom, right, bottom, drawX, top, right, top]),
  };
}

/** FixedRenderGeometry.touchX/touchY DEX 0x3c516..0x3c580: float32 mul, div,
 *  sub, div, then float-to-int, clamped to 0..239 / 0..399. The physical
 *  point is over the full stage surface, and the margin is the DEX float32
 *  multiply/subtract margin (0x3c67e..0x3c690).
 * @param {any} event
 * @param {any} geometry
 * @param {any} rect
 * @param {number} [dpr]
 * @returns {{x:number,y:number}}
 */
export function rop3DisplayPoint(event, geometry, rect, dpr = 1) {
  const px = f((event.clientX - rect.left) * dpr);
  const py = f((event.clientY - rect.top) * dpr);
  const viewW = Math.max(1, Math.round(rect.width * dpr));
  const viewH = Math.max(1, Math.round(rect.height * dpr));
  const touchMarginX = geometry.touchMarginX ?? geometry.marginX;
  const touchMarginY = geometry.touchMarginY ?? geometry.marginY;
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - touchMarginX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - touchMarginY) / geometry.scale));
  return { x: Math.min(239, Math.max(0, x)), y: Math.min(399, Math.max(0, y)) };
}

const ROP3_DRAW_MUTATORS = [
  'drawImage', 'putImageData', 'fillRect', 'clearRect',
  'strokeRect', 'fill', 'stroke', 'fillText', 'strokeText',
];

/** Pack-3 physical screen presenter (MIDASKernelManager::init2DScreen 0x9a5f4,
 *  createTextures 0x9a468 filter 9728 GL_NEAREST, Texture2D::Texture2D 0x9af5c
 *  256x512 storage + float32 quad/UV, Texture2D::createTexture 0x9b740,
 *  Texture2D::update 0x9b55c GL_TRIANGLE_STRIP). Submits the native float32
 *  vertices to a physical-size WebGL surface so CSS layout cannot quantize
 *  fractional quad dimensions (e.g. 480.6000061035156 at 481x801). */

/**
 * Compile one presenter shader (throws when compilation fails).
 * @param {any} gl
 * @param {any} type
 * @param {any} src
 * @returns {any}
 */
function compileRop3Shader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error('rop3 presentation shader unavailable');
  }
  return shader;
}

/**
 * Build program/buffers/texture on the presenter env bag.
 * @param {any} env
 */
function initializeRop3Presenter(env) {
  const gl = env.gl;
  const uv = new Float32Array([0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
  env.program = gl.createProgram();
  const vertex = compileRop3Shader(gl, gl.VERTEX_SHADER, `attribute vec2 position;
      attribute vec2 texcoord; uniform mat4 projection; varying highp vec2 uv;
      void main() { gl_Position = projection * vec4(position, 0.0, 1.0); uv = texcoord; }`);
  const fragment = compileRop3Shader(gl, gl.FRAGMENT_SHADER, `precision highp float;
      varying highp vec2 uv; uniform sampler2D frame;
      void main() { gl_FragColor = texture2D(frame, uv); }`);
  gl.attachShader(env.program, vertex);
  gl.attachShader(env.program, fragment);
  gl.linkProgram(env.program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(env.program, gl.LINK_STATUS)) {
    throw new Error('rop3 presentation program unavailable');
  }
  gl.useProgram(env.program);
  env.positions = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, env.positions);
  gl.bufferData(gl.ARRAY_BUFFER, 8 * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);
  const posLoc = gl.getAttribLocation(env.program, 'position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  env.uvBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, env.uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const uvLoc = gl.getAttribLocation(env.program, 'texcoord');
  gl.enableVertexAttribArray(uvLoc);
  gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
  env.matrix = gl.getUniformLocation(env.program, 'projection');
  env.texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, env.texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.disable(gl.DITHER);
  gl.clearColor(0, 0, 0, 1);
}

/**
 * @param {any} env
 */
function resizeRop3Presenter(env) {
  const { layout, surface, gl } = env;
  const current = layout.geometry;
  if (surface.width !== current.width) surface.width = current.width;
  if (surface.height !== current.height) surface.height = current.height;
  const box = layout.stage.getBoundingClientRect();
  Object.assign(surface.style, {
    left: `${layout.rect.left - box.left}px`,
    top: `${layout.rect.top - box.top}px`,
    width: `${current.width / (layout.cssScaleX ?? layout.dpr)}px`,
    height: `${current.height / (layout.cssScaleY ?? layout.dpr)}px`,
  });
  gl.viewport(0, 0, current.width, current.height);
  gl.uniformMatrix4fv(env.matrix, false, new Float32Array([
    2 / current.width, 0, 0, 0, 0, 2 / current.height, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
  ]));
  gl.bindBuffer(gl.ARRAY_BUFFER, env.positions);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, current.vertices);
  env.geometry = current;
}

/**
 * @param {any} env
 * @returns {boolean}
 */
function presentRop3(env) {
  if (env.disposed) return false;
  env.layout.sampleDpr?.();
  if (env.lost || !env.layout.geometry) return false;
  if (env.geometry !== env.layout.geometry) resizeRop3Presenter(env);
  env.gl.bindTexture(env.gl.TEXTURE_2D, env.texture);
  env.gl.texSubImage2D(env.gl.TEXTURE_2D, 0, 0, 0, env.gl.RGBA, env.gl.UNSIGNED_BYTE, env.sourceCanvas);
  env.gl.clear(env.gl.COLOR_BUFFER_BIT);
  env.gl.drawArrays(env.gl.TRIANGLE_STRIP, 0, 4);
  return true;
}

/**
 * @param {any} env
 */
function scheduleRop3Present(env) {
  if (env.disposed || env.flushScheduled) return;
  env.flushScheduled = true;
  queueMicrotask(() => {
    env.flushScheduled = false;
    if (!env.disposed) presentRop3(env);
  });
}

/**
 * Wrap the source 2D context's draw mutators so presents follow draws.
 * @param {any} env
 */
function hookRop3DrawMutators(env) {
  if (typeof env.sourceCanvas?.getContext !== 'function') return;
  const ctx = env.sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || ctx.__rop3PresentHooked) return;
  Object.defineProperty(ctx, '__rop3PresentHooked', { value: true });
  for (const method of ROP3_DRAW_MUTATORS) {
    const orig = ctx[method];
    if (typeof orig !== 'function') continue;
    ctx[method] = function () {
      const out = orig.apply(this, arguments);
      scheduleRop3Present(env);
      return out;
    };
  }
}

/**
 * @param {any} env
 */
function deleteRop3GlResources(env) {
  try { if (env.texture) env.gl.deleteTexture?.(env.texture); } catch { /* expected: best-effort WebGL texture cleanup on dispose */ }
  try { if (env.positions) env.gl.deleteBuffer?.(env.positions); } catch { /* expected: best-effort WebGL buffer cleanup on dispose */ }
  try { if (env.uvBuffer) env.gl.deleteBuffer?.(env.uvBuffer); } catch { /* expected: best-effort WebGL buffer cleanup on dispose */ }
  try { if (env.program) env.gl.deleteProgram?.(env.program); } catch { /* expected: best-effort WebGL program cleanup on dispose */ }
}

/**
 * @param {any} env
 */
function disposeRop3Presenter(env) {
  if (env.disposed) return;
  env.disposed = true;
  env.surface.removeEventListener?.('webglcontextlost', env.onContextLost);
  env.surface.removeEventListener?.('webglcontextrestored', env.onContextRestored);
  if (env.gl && !env.lost) deleteRop3GlResources(env);
  env.texture = null;
  env.positions = null;
  env.uvBuffer = null;
  env.program = null;
  env.geometry = null;
  try { env.surface.width = 0; env.surface.height = 0; } catch { /* expected: best-effort surface teardown on dispose */ }
  try { env.surface.remove?.(); } catch { /* expected: best-effort surface teardown on dispose */ }
  if (env.layout.present === env.presentFn) env.layout.present = null;
  if (env.sourceCanvas.rop3Present === env.presentFn) delete env.sourceCanvas.rop3Present;
  env.layout.onchange = null;
  env.layout.presenter = undefined;
}

/**
 * @param {any} env
 * @param {any} event
 */
function rop3ContextLost(env, event) {
  event.preventDefault();
  env.lost = true;
  env.surface.style.display = 'none';
}

/**
 * @param {any} env
 */
function rop3ContextRestored(env) {
  if (env.disposed) return;
  try {
    initializeRop3Presenter(env);
    env.geometry = null;
    env.lost = false;
    presentRop3(env);
    env.surface.style.display = '';
  } catch { /* expected: keep the Canvas2D fallback visible when re-initialization fails */ }
}

/**
 * @param {any} layout
 * @param {any} sourceCanvas
 * @returns {any}
 */
function attachRop3NearestPresenter(layout, sourceCanvas) {
  if (!layout) return null;
  if (layout.presenter !== undefined) return layout.presenter;
  const doc = layout.stage?.ownerDocument;
  if (typeof doc?.createElement !== 'function' || typeof layout.stage?.append !== 'function') {
    layout.presenter = null;
    return null;
  }
  const surface = doc.createElement('canvas');
  let gl = null;
  try {
    gl = surface.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
  } catch {
    /* expected: WebGL unavailable; the Canvas2D fallback presenter is used instead */
    layout.presenter = null;
    return null;
  }
  if (!gl) {
    layout.presenter = null;
    return null;
  }
  /** @type {any} */
  const env = {
    layout, sourceCanvas, surface, gl,
    program: null, positions: null, uvBuffer: null, texture: null, matrix: null,
    lost: false, disposed: false, geometry: null, flushScheduled: false,
    presentFn: null, disposeFn: null, onContextLost: null, onContextRestored: null,
  };
  try {
    initializeRop3Presenter(env);
  } catch {
    /* expected: shader/program unavailable; the Canvas2D fallback presenter is used instead */
    layout.presenter = null;
    return null;
  }
  surface.dataset.rop3Presentation = 'nearest';
  surface.setAttribute('aria-hidden', 'true');
  // MIDASKernelManager::createTextures 0x9a468 selects GL_NEAREST (9728) and
  // Texture2D::update 0x9b55c submits the physical quad once; the compositor
  // must sample the physical backbuffer with nearest, not filter it again
  // through fractional CSS dimensions at non-integer DPR.
  Object.assign(surface.style, {
    position: 'absolute',
    pointerEvents: 'none',
    border: '0',
    margin: '0',
    imageRendering: 'pixelated',
  });
  layout.stage.append(surface);
  env.presentFn = () => presentRop3(env);
  env.disposeFn = () => disposeRop3Presenter(env);
  env.onContextLost = (/** @type {any} */ event) => rop3ContextLost(env, event);
  env.onContextRestored = () => rop3ContextRestored(env);
  hookRop3DrawMutators(env);
  layout.onchange = () => { presentRop3(env); };
  layout.present = env.presentFn;
  sourceCanvas.rop3Present = env.presentFn;
  surface.addEventListener?.('webglcontextlost', env.onContextLost);
  surface.addEventListener?.('webglcontextrestored', env.onContextRestored);
  presentRop3(env);
  layout.presenter = { present: env.presentFn, dispose: env.disposeFn, canvas: surface };
  return layout.presenter;
}


/** Pack-3 only. Positions `.frame-wrap` from the truncated GL origin and
 *  installs the physical GL_NEAREST quad presenter when WebGL is available. */
/**
 * @param {any} canvas
 * @returns {any}
 */
export function attachRop3Display(canvas) {
  const layout = attachDisplay({
    canvas, geometryFn: rop3DisplayGeometry, pointFn: rop3DisplayPoint, pointProp: 'rop3DisplayPoint', layoutsMap: rop3Layouts, exactScale: true,
  });
  if (!layout) return null;
  attachRop3NearestPresenter(layout, canvas);
  return layout;
}
