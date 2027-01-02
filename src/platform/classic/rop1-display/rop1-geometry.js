// @ts-check
/** Pack-1 display geometry, smooth-downscale policy and touch projection. */
import { getActivePatchPolicy } from '../../contracts/patch-policy.js';
import { f, floatBits, floatWords } from './float32.js';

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
export function rop1DisplayPolicy(options) {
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
