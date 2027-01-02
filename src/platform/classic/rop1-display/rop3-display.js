// @ts-check
/** Pack-3 display geometry, WebGL nearest presenter and attach. */
import { PackError } from '../../primitives/errors.js';
import { f } from './float32.js';
import { attachDisplay } from './display-layout.js';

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
    throw new PackError('ROP3_PRESENTATION_ERROR', 'rop3 presentation shader unavailable');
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
    throw new PackError('ROP3_PRESENTATION_ERROR', 'rop3 presentation program unavailable');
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
