import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';

const f = Math.fround;
const floatBits = new Float32Array(1);
const floatWords = new Uint32Array(floatBits.buffer);
const layouts = new WeakMap();

/** libmidas_bridge 0x1a9e34..0x1a9ed0 and Texture2D constructor 0x699fc. */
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
 */
function projectRop1NativeTouch(event, geometry, rect, dpr, originX, originY) {
  const viewW = Math.max(1, Math.round(rect.width * dpr));
  const viewH = Math.max(1, Math.round(rect.height * dpr));
  const px = f((event.clientX - rect.left) * dpr);
  const py = f((event.clientY - rect.top) * dpr);
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - originX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - originY) / geometry.scale));
  return { x, y };
}

/** Project one physical touch through the exact rational input map. */
function projectRop1ExactTouch(event, geometry, rect, dpr, originX, originY) {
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
  const projectContinuous = (delta, factorNum, factorDen, draw) =>
    Math.trunc((delta * factorNum * sn - draw * factorDen * sd) / (factorDen * sn));
  const physicalX = (event.clientX - rect.left) * (bufferGridX ? width / rect.width : dpr);
  const physicalY = (event.clientY - rect.top) * (bufferGridY ? height / rect.height : dpr);
  // S22-V01: the browser stores clientX/clientY as binary32 CSS pixels, so
  // the physical point can sit a few float32 ulps under the integer pixel the
  // APK host receives. Recover an integer pixel only when the candidate's own
  // CSS position lies inside that coordinate's float32 rounding interval; a
  // genuine subpixel pointer is outside it and stays on the exact rational.
  const f32Lo = (value) => {
    if (!Number.isFinite(value) || value === 0) return value === 0 ? -1.401298464324817e-45 : value;
    floatBits[0] = value;
    const bits = floatWords[0];
    floatWords[0] = value > 0 ? bits - 1 : bits + 1;
    return floatBits[0];
  };
  const f32Hi = (value) => {
    if (!Number.isFinite(value) || value === 0) return value === 0 ? 1.401298464324817e-45 : value;
    floatBits[0] = value;
    const bits = floatWords[0];
    floatWords[0] = value > 0 ? bits + 1 : bits - 1;
    return floatBits[0];
  };
  const inFloat32Interval = (client, real) => real >= (client + f32Lo(client)) / 2
    && real <= (client + f32Hi(client)) / 2;
  const recover = (client, origin, point, bufferGrid, extent, size) => {
    if (Math.fround(client) !== client) return null;
    const candidate = Math.round(point);
    const css = bufferGrid && extent > 0 && size > 0
      ? origin + (candidate * size) / extent
      : origin + candidate / dpr;
    return inFloat32Interval(client, css) ? candidate : null;
  };
  const snapX = recover(event.clientX, rect.left, physicalX, bufferGridX, width, rect.width);
  const snapY = recover(event.clientY, rect.top, physicalY, bufferGridY, height, rect.height);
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

function emitRop1TouchPatches({ event, geometry, rect, dpr, policy, b86, b87, point }) {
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
  const native = projectRop1NativeTouch(
    event, geometry, rect, dpr,
    b86 ? geometry.drawX : geometry.marginX,
    b86 ? geometry.drawY : geometry.marginY,
  );
  if (native.x !== point.x || native.y !== point.y) {
    policy.patchFired({
      id: 'ROP1-B87',
      site: 'display.rop1.touchProjection',
      detail: { exactX: point.x, exactY: point.y, floatX: native.x, floatY: native.y },
    });
  }
}

/** Project one physical touch through the active B86/B87 behavior. */
export function rop1DisplayPoint(event, geometry, rect, dpr = 1, options = null) {
  const effectivePolicy = rop1DisplayPolicy(options);
  const b86 = effectivePolicy.isEnabled('ROP1-B86');
  const b87 = effectivePolicy.isEnabled('ROP1-B87');
  const originX = b86 ? geometry.drawX : geometry.marginX;
  const originY = b86 ? geometry.drawY : geometry.marginY;
  const point = b87
    ? projectRop1ExactTouch(event, geometry, rect, dpr, originX, originY)
    : projectRop1NativeTouch(event, geometry, rect, dpr, originX, originY);
  const safe = { x: clampLogical(point.x, 239), y: clampLogical(point.y, 399) };
  emitRop1TouchPatches({ event, geometry, rect, dpr, policy: effectivePolicy, b86, b87, point: safe });
  return safe;
}

function attachDisplay(canvas, geometryFn, pointFn, pointProp, layoutsMap, exactScale = false) {
  if (canvas.width !== 240 || canvas.height !== 400 || !canvas.closest || !canvas.style) return null;
  const wrap = canvas.closest('.frame-wrap')
    ?? canvas.getRootNode?.().host?.closest?.('.frame-wrap')
    ?? canvas.ownerDocument?.querySelector?.('.frame-wrap');
  const stage = wrap?.closest('.stage');
  const win = canvas.ownerDocument?.defaultView;
  // Inspect mode deliberately keeps its bounded, scrollable diagnostic shell.
  if (!stage || !win || canvas.ownerDocument.documentElement.dataset.inspect === '1') return null;
  let layout = layoutsMap.get(wrap);
  if (!layout) {
    const savedStagePosition = stage.style?.position;
    const savedWrapStyles = {
      width: wrap.style?.width,
      height: wrap.style?.height,
      position: wrap.style?.position,
      margin: wrap.style?.margin,
      left: wrap.style?.left,
      top: wrap.style?.top,
    };
    const restoreStyleKeys = (targetStyle, saved) => {
      if (!targetStyle || typeof targetStyle !== 'object') return;
      for (const [k, val] of Object.entries(saved)) {
        if (val === undefined) delete targetStyle[k];
        else targetStyle[k] = val;
      }
    };
    const cleanupCanvases = new Map();
    layout = { geometry: null, rect: null, dpr: 1, onchange: null, stage, cleanupCanvases };
    const resize = () => {
      const box = stage.getBoundingClientRect(), style = win.getComputedStyle(stage);
      const left = parseFloat(style.paddingLeft) || 0, right = parseFloat(style.paddingRight) || 0;
      const top = parseFloat(style.paddingTop) || 0, bottom = parseFloat(style.paddingBottom) || 0;
      const rect = { left: box.left + left, top: box.top + top,
        width: box.width - left - right, height: box.height - top - bottom };
      const dpr = win.devicePixelRatio || 1;
      const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
      if (width <= 0 || height <= 0) return;
      const geometry = geometryFn(width, height);
      // S22-V01: pack 1 stretches the rounded physical buffer over the
      // measured content box, so its CSS/device ratio is width/rect.width,
      // not the browser's float devicePixelRatio. Drawing and input then
      // share one exact ratio at fractional DPR and at rounded buffers.
      const scaleX = exactScale && rect.width > 0 ? width / rect.width : dpr;
      const scaleY = exactScale && rect.height > 0 ? height / rect.height : dpr;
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
    };
    layoutsMap.set(wrap, layout);
    // Some hosts change DPR without a CSS resize or resolution event.
    // A number comparison at presentation/input time avoids layout reads per frame.
    layout.sampleDpr = () => { if ((win.devicePixelRatio || 1) !== layout.dpr) resize(); };
    win.addEventListener('resize', resize);
    win.visualViewport?.addEventListener('resize', resize);
    let resizeObserver = null;
    if (win.ResizeObserver) {
      resizeObserver = new win.ResizeObserver(resize);
      resizeObserver.observe(stage);
    }
    resize();
    let dprQuery = null;
    let dprHandler = null;
    let layoutDisposed = false;
    const watchDpr = () => {
      if (layoutDisposed) return;
      if (dprQuery && dprHandler) {
        try { dprQuery.removeEventListener?.('change', dprHandler); } catch { /* best-effort */ }
      }
      dprQuery = win.matchMedia?.(`(resolution: ${win.devicePixelRatio || 1}dppx)`) ?? null;
      dprHandler = () => {
        if (layoutDisposed) return;
        resize();
        watchDpr();
      };
      dprQuery?.addEventListener?.('change', dprHandler, { once: true });
    };
    watchDpr();
    layout.dispose = () => {
      if (layoutDisposed) return;
      layoutDisposed = true;
      try { win.removeEventListener?.('resize', resize); } catch { /* best-effort */ }
      try { win.visualViewport?.removeEventListener?.('resize', resize); } catch { /* best-effort */ }
      if (resizeObserver) {
        try { resizeObserver.disconnect?.(); } catch { /* best-effort */ }
        resizeObserver = null;
      }
      if (dprQuery && dprHandler) {
        try { dprQuery.removeEventListener?.('change', dprHandler); } catch { /* best-effort */ }
      }
      dprQuery = null;
      dprHandler = null;
      try { layout.presenter?.dispose?.(); } catch { /* best-effort */ }
      restoreStyleKeys(stage.style, { position: savedStagePosition });
      restoreStyleKeys(wrap.style, savedWrapStyles);
      for (const [attachedCanvas, saved] of cleanupCanvases.entries()) {
        restoreStyleKeys(attachedCanvas.style, saved.styles);
        try { delete attachedCanvas[saved.pointProp]; } catch { /* expected: read-only property fallback on non-configurable mock */ attachedCanvas[saved.pointProp] = undefined; }
      }
      cleanupCanvases.clear();
      layout.onchange = null;
      layout.presenter = undefined;
      layoutsMap.delete(wrap);
    };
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
  canvas[pointProp] = event => {
    layout.sampleDpr();
    return pointFn(event, layout.geometry, layout.rect, layout.dpr);
  };
  return layout;
}

/** Only real pack-1 game surfaces install this adapter; software/offscreen canvases do not. */
export function attachRop1Display(canvas, policy = null) {
  const pointFn = (event, geometry, rect, dpr) => rop1DisplayPoint(event, geometry, rect, dpr, policy);
  const layout = attachDisplay(canvas, rop1DisplayGeometry, pointFn, 'rop1DisplayPoint', layouts, true);
  if (layout) {
    // One downscale callback for the generic presenter, resolved here
    // where the Pack-1 policy already lives. An explicit attach policy
    // is retained on the layout, so reattaching without one cannot
    // silently drop strict-original; with no explicit policy ever
    // given, the callback re-reads the live active policy (entry URL
    // binding and session binding) on every present.
    if (policy != null) layout.rop1PatchPolicy = rop1DisplayPolicy(policy);
    const explicitPolicy = layout.rop1PatchPolicy ?? null;
    layout.smoothDownscale = (geometry) => rop1DisplaySmoothDownscale(geometry, explicitPolicy);
  }
  return layout;
}

const rop2Layouts = new WeakMap();

export function rop2DisplayGeometry(width, height) {
  const scale = Math.min(f(f(width) / 240), f(f(height) / 400));
  const scaledW = f(240 * scale), scaledH = f(400 * scale);
  // ORIGINAL-BUG P2-S22-03: NativeBridge 0x1a9eb8/0x1a9ec0 truncates draw offsets to integer pixels while Java retains float margins
  const drawX = Math.max(0, Math.trunc(f(f(f(width) - 240 * scale) * 0.5)));
  let drawY = Math.max(0, Math.trunc(f(f(f(height) - 400 * scale) * 0.5)));
  // Texture2D::Texture2D 0x811e4 @0x8125c..0x8130c: spareH =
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

export function rop2DisplayPoint(event, geometry, rect, dpr = 1) {
  const px = f((event.clientX - rect.left) * dpr), py = f((event.clientY - rect.top) * dpr);
  const viewW = Math.max(1, Math.round(rect.width * dpr)), viewH = Math.max(1, Math.round(rect.height * dpr));
  // ORIGINAL-BUG P2-S22-02: FixedRenderGeometry touchX/touchY DEX0x3c516..0x3c580 single-precision float32 rounding moves exact boundaries by one logical pixel
  const x = Math.trunc(f(f(f(f(px * f(geometry.width)) / f(viewW)) - geometry.marginX) / geometry.scale));
  const y = Math.trunc(f(f(f(f(py * f(geometry.height)) / f(viewH)) - geometry.marginY) / geometry.scale));
  return { x: Math.min(239, Math.max(0, x)), y: Math.min(399, Math.max(0, y)) };
}

export function attachRop2Display(canvas) {
  return attachDisplay(canvas, rop2DisplayGeometry, rop2DisplayPoint, 'rop2DisplayPoint', rop2Layouts);
}

const rop3Layouts = new WeakMap();

/** libmidas_bridge.so display init 0x1a9e34 and Texture2D::Texture2D 0x9af5c.
 *  Scale is float32 min(W/240, H/400). Spare extents are one FMADD
 *  (0x1a9e88/0x1a9e98) of scale * -240/-400 + size, then halved (0x1a9ea0);
 *  the quad origin is the unsigned trunc. FixedRenderGeometry.<init>
 *  (classes.dex 0x3c67e..0x3c690) computes separate float32 multiply and
 *  subtract touch margins f(f(size - f(logical * scale)) * 0.5). */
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
 *  multiply/subtract margin (0x3c67e..0x3c690). */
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
    layout.presenter = null;
    return null;
  }
  if (!gl) {
    layout.presenter = null;
    return null;
  }
  const uv = new Float32Array([0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
  let program = null;
  let positions = null;
  let uvBuffer = null;
  let texture = null;
  let matrix = null;
  let lost = false;
  let disposed = false;
  let geometry = null;

  function initialize() {
    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        throw new Error('rop3 presentation shader unavailable');
      }
      return shader;
    };
    program = gl.createProgram();
    const vertex = compile(gl.VERTEX_SHADER, `attribute vec2 position;
      attribute vec2 texcoord; uniform mat4 projection; varying highp vec2 uv;
      void main() { gl_Position = projection * vec4(position, 0.0, 1.0); uv = texcoord; }`);
    const fragment = compile(gl.FRAGMENT_SHADER, `precision highp float;
      varying highp vec2 uv; uniform sampler2D frame;
      void main() { gl_FragColor = texture2D(frame, uv); }`);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('rop3 presentation program unavailable');
    }
    gl.useProgram(program);
    positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferData(gl.ARRAY_BUFFER, 8 * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);
    const posLoc = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    uvBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const uvLoc = gl.getAttribLocation(program, 'texcoord');
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
    matrix = gl.getUniformLocation(program, 'projection');
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.disable(gl.DITHER);
    gl.clearColor(0, 0, 0, 1);
  }

  try {
    initialize();
  } catch {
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

  function resize() {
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
    gl.uniformMatrix4fv(matrix, false, new Float32Array([
      2 / current.width, 0, 0, 0, 0, 2 / current.height, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
    ]));
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, current.vertices);
    geometry = current;
  }

  function present() {
    if (disposed) return false;
    layout.sampleDpr?.();
    if (lost || !layout.geometry) return false;
    if (geometry !== layout.geometry) resize();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  let flushScheduled = false;
  const schedulePresent = () => {
    if (disposed || flushScheduled) return;
    flushScheduled = true;
    queueMicrotask(() => {
      flushScheduled = false;
      if (!disposed) present();
    });
  };

  if (typeof sourceCanvas?.getContext === 'function') {
    const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (ctx && !ctx.__rop3PresentHooked) {
      Object.defineProperty(ctx, '__rop3PresentHooked', { value: true });
      for (const method of ROP3_DRAW_MUTATORS) {
        const orig = ctx[method];
        if (typeof orig !== 'function') continue;
        ctx[method] = function (...args) {
          const out = orig.apply(this, args);
          schedulePresent();
          return out;
        };
      }
    }
  }

  layout.onchange = () => { present(); };
  layout.present = present;
  sourceCanvas.rop3Present = present;
  const onContextLost = (event) => {
    event.preventDefault();
    lost = true;
    surface.style.display = 'none';
  };
  const onContextRestored = () => {
    if (disposed) return;
    try {
      initialize();
      geometry = null;
      lost = false;
      present();
      surface.style.display = '';
    } catch { /* keep the Canvas2D fallback visible */ }
  };
  surface.addEventListener?.('webglcontextlost', onContextLost);
  surface.addEventListener?.('webglcontextrestored', onContextRestored);
  function dispose() {
    if (disposed) return;
    disposed = true;
    surface.removeEventListener?.('webglcontextlost', onContextLost);
    surface.removeEventListener?.('webglcontextrestored', onContextRestored);
    if (gl && !lost) {
      try { if (texture) gl.deleteTexture?.(texture); } catch { /* best-effort */ }
      try { if (positions) gl.deleteBuffer?.(positions); } catch { /* best-effort */ }
      try { if (uvBuffer) gl.deleteBuffer?.(uvBuffer); } catch { /* best-effort */ }
      try { if (program) gl.deleteProgram?.(program); } catch { /* best-effort */ }
    }
    texture = null;
    positions = null;
    uvBuffer = null;
    program = null;
    geometry = null;
    try { surface.width = 0; surface.height = 0; } catch { /* best-effort */ }
    try { surface.remove?.(); } catch { /* best-effort */ }
    if (layout.present === present) layout.present = null;
    if (sourceCanvas.rop3Present === present) delete sourceCanvas.rop3Present;
    layout.onchange = null;
    layout.presenter = undefined;
  }
  present();
  layout.presenter = { present, dispose, canvas: surface };
  return layout.presenter;
}

/** Pack-3 only. Positions `.frame-wrap` from the truncated GL origin and
 *  installs the physical GL_NEAREST quad presenter when WebGL is available. */
export function attachRop3Display(canvas) {
  const layout = attachDisplay(canvas, rop3DisplayGeometry, rop3DisplayPoint, 'rop3DisplayPoint', rop3Layouts, true);
  if (!layout) return null;
  attachRop3NearestPresenter(layout, canvas);
  return layout;
}
