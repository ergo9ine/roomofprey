// @ts-check
/** Physical presentation for the native screen Texture2D.
 *
 * Guest source (libroomofprey2.arm32, the pack-2 guest): createTextures
 * 0x806f0..0x80758 builds the screen texture, Texture2D ctor 0x811e4 derives
 * the quad from the target surface size and the float scale at +0x63c,
 * getWidth2n/getHeight2n (0x8119c/0x81148) round 240x400 up to 256x512
 * storage, and createTexture 0x819c8..0x81a58 applies the caller's filter
 * word to BOTH min and mag (0x2801/0x2800). createTextures picks filter 0
 * for the screen texture (0x80720 ldrne / 0x80724 moveq + 0x80734 add) =
 * 0x46180000 = 9728 GL_NEAREST (the 0x46180400 GL_LINEAR literal is the
 * non-zero arm). update 0x817e4 draws the single TRIANGLE_STRIP from the
 * quad+UV arrays.
 * The logical Canvas raster and input owner stay 240x400. Only this final
 * single-quad surface uses the physical render-buffer dimensions.
 *
 * A Pack-1 layout may supply one downscale callback,
 * `layout.smoothDownscale(geometry)`, owned by the Pack-1 display lane
 * where the patch policy is already resolved. This generic presenter only
 * reads that callback; pack 2 layouts never supply one and always sample
 * with native nearest.
 */

/**
 * @typedef {{width: number, height: number, drawX: number, drawY: number, vertices: Float32Array}} PresenterGeometry
 * @typedef {{left: number, top: number, width: number, height: number}} PresenterRect
 * @typedef {{width: number, height: number, data?: ImageData}} PresenterFrame
 * @typedef {{canvas: HTMLCanvasElement, present: (frame: PresenterFrame) => boolean, repaint: () => boolean, dispose: () => void}} Canvas2DFallback
 * @typedef {{present: (frame: PresenterFrame) => boolean, dispose: () => void, invalidate?: () => boolean}} NearestPresenter
 * @typedef {{stage: {ownerDocument: Document} & HTMLElement, geometry: PresenterGeometry | null, rect: PresenterRect, cssScaleX?: number | null, cssScaleY?: number | null, dpr: number, smoothDownscale?: (geometry: PresenterGeometry | null) => unknown, presenter?: NearestPresenter | null, onchange?: (() => unknown) | null}} NearestLayout
 * @typedef {{layout: NearestLayout, tag: string, canvas: HTMLCanvasElement, gl: WebGLRenderingContext, createFallback: () => Canvas2DFallback | null, texture: WebGLTexture | null, geometry: PresenterGeometry | null, lost: boolean, disposed: boolean, lastFrame: PresenterFrame | null, appliedSmoothDownscale: boolean, styleSmoothDownscale: boolean, resize: (() => void) | null}} GlPresenterState
 */

/** @param {NearestLayout} layout @param {string} tag @param {PresenterGeometry | null} geometry @returns {boolean} */
function smoothDownscaleFor(layout, tag, geometry) {
  return tag === 'rop1' && typeof layout.smoothDownscale === 'function'
    && layout.smoothDownscale(geometry) === true;
}

/** @param {NearestLayout} layout @param {string} tag @param {PresenterGeometry} current @returns {{width: string, height: string}} */
function overlayCssSize(layout, tag, current) {
  if (tag === 'rop2' && layout.rect && layout.rect.width > 0 && layout.rect.height > 0) {
    return { width: `${layout.rect.width}px`, height: `${layout.rect.height}px` };
  }
  return {
    width: `${current.width / (layout.cssScaleX ?? layout.dpr)}px`,
    height: `${current.height / (layout.cssScaleY ?? layout.dpr)}px`,
  };
}

// S24-05: pack-1 Canvas2D device-grid fallback, used when WebGL is
// unavailable or between webglcontextlost and webglcontextrestored. It
// blits the 240x400 frame into a buffer-sized 2D surface at the same
// integer quad origin (FCVTZU 0x1a9eb8/0x1a9ec0) with smoothing off, so
// each logical column/row gets the same integer device-pixel widths
// the GL_NEAREST quad gives it (smooth only when the Pack-1 layout
// callback requests a true downscale). Pack 2 keeps the previous null.
/** @param {NearestLayout} layout @param {string} tag @returns {Canvas2DFallback | null} */
function createCanvas2DFallback(layout, tag) {
  if (tag !== 'rop1' && tag !== 'rop2') return null;
  try {
    const surface = layout.stage.ownerDocument.createElement('canvas');
    const ctx = surface.getContext('2d');
    if (!ctx) return null;
    surface.dataset[`${tag}Presentation`] = 'nearest2d';
    surface.setAttribute('aria-hidden', 'true');
    Object.assign(surface.style, { position: 'absolute', pointerEvents: 'none', border: '0', margin: '0', imageRendering: 'pixelated' });
    // S24-05: the 2D device-grid surface must use pixelated sampling like
    // the GL canvas (src/render/rop1-nearest.js:157), otherwise the
    // compositor filters the 2560x1440 buffer over the 2560.25x1440.25
    // content box and blends colours at 1463x823 @1.75.
    layout.stage.append(surface);
    /** @type {PresenterGeometry | null} */ let fbGeometry = null;
    /** @type {PresenterFrame | null} */ let lastFrame = null;
    /** @type {HTMLCanvasElement | null} */ let scratchCanvas = null;
    /** @type {CanvasRenderingContext2D | null} */ let scratchCtx = null;
    let styleSmooth = false;
    /** @param {PresenterFrame} frame @returns {PresenterFrame | HTMLCanvasElement | null} */
    const resolveDrawable = (frame) => {
      if (!frame || !frame.data || typeof ctx.drawImage !== 'function') return frame;
      if (!scratchCanvas) {
        scratchCanvas = layout.stage.ownerDocument.createElement('canvas');
        scratchCtx = scratchCanvas.getContext('2d');
      }
      if (!scratchCanvas || !scratchCtx) return null;
      const fw = frame.width | 0;
      const fh = frame.height | 0;
      if (fw <= 0 || fh <= 0) return null;
      if (scratchCanvas.width !== fw) scratchCanvas.width = fw;
      if (scratchCanvas.height !== fh) scratchCanvas.height = fh;
      scratchCtx.putImageData(/** @type {ImageData} */ (/** @type {unknown} */ (frame)), 0, 0);
      return scratchCanvas;
    };
    const fbResize = () => {
      const current = layout.geometry;
      if (!current) return;
      if (surface.width !== current.width) surface.width = current.width;
      if (surface.height !== current.height) surface.height = current.height;
      const box = layout.stage.getBoundingClientRect();
      Object.assign(surface.style, {
        left: `${layout.rect.left - box.left}px`,
        top: `${layout.rect.top - box.top}px`,
        ...overlayCssSize(layout, tag, current),
      });
      const smooth = tag === 'rop1' && smoothDownscaleFor(layout, tag, current);
      if (styleSmooth !== smooth) {
        styleSmooth = smooth;
        surface.style.imageRendering = smooth ? 'auto' : 'pixelated';
      }
      fbGeometry = current;
    };
    /** @param {PresenterFrame} frame @returns {boolean} */
    const fbPresent = (frame) => {
      lastFrame = frame;
      if (fbGeometry !== layout.geometry) fbResize();
      const g = layout.geometry;
      if (!g) return false;
      // Same integer device grid as the GL_NEAREST quad: integer origin,
      // float32 extents, nearest at device-pixel centers.
      const x0 = Math.max(0, Math.trunc(g.drawX));
      const y0 = Math.max(0, Math.trunc(g.drawY));
      const w = g.vertices[2] - g.drawX;
      const h = g.vertices[5] - g.vertices[1];
      if (!(w > 0) || !(h > 0)) return false;
      const src = resolveDrawable(frame);
      if (!src) return false;
      // Set per draw: assigning surface width/height in fbResize resets
      // the context state (smoothing back on), so caching it across a
      // resize would silently smooth later nearest frames.
      ctx.imageSmoothingEnabled = smoothDownscaleFor(layout, tag, g);
      if (tag === 'rop1') {
        const smooth = ctx.imageSmoothingEnabled;
        if (styleSmooth !== smooth) {
          styleSmooth = smooth;
          surface.style.imageRendering = smooth ? 'auto' : 'pixelated';
        }
      }
      ctx.clearRect(0, 0, surface.width, surface.height);
      ctx.drawImage(/** @type {CanvasImageSource} */ (src), 0, 0, 240, 400, x0, y0, w, h);
      return true;
    };
    const fbRepaint = () => (lastFrame ? fbPresent(lastFrame) : false);
    const fbDispose = () => {
      lastFrame = null;
      fbGeometry = null;
      scratchCtx = null;
      try { if (scratchCanvas) { scratchCanvas.width = 0; scratchCanvas.height = 0; } } catch { /* expected: mock or detached scratch canvas during dispose */ }
      scratchCanvas = null;
      try { surface.width = 0; surface.height = 0; } catch { /* expected: mock surface resize during dispose */ }
      try { surface.remove?.(); } catch { /* expected: detached surface removal */ }
    };
    return { canvas: surface, present: fbPresent, repaint: fbRepaint, dispose: fbDispose };
  } catch { return null; }
}

/** @param {WebGLRenderingContext} gl @param {number} type @param {string} source @param {string} tag @returns {WebGLShader} */
function compilePresentationShader(gl, type, source, tag) {
  const shader = /** @type {WebGLShader} */ (gl.createShader(type));
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error(`${tag} presentation shader unavailable`);
  }
  return /** @type {WebGLShader} */ (shader);
}

// createTextures 0x68d5c/0x68d6c selects 9728 (GL_NEAREST);
// createTexture 0x69fd4..0x69ff4 applies it to BOTH filters. That native
// baseline is (re)installed here; a Pack-1 smooth downscale switches
// both filters only while the layout callback requests it (see
// applyPresentationFilter).
/** @param {WebGLRenderingContext} gl @param {string} tag @returns {{program: WebGLProgram | null, positions: WebGLBuffer | null, uvBuffer: WebGLBuffer | null, texture: WebGLTexture | null, matrix: WebGLUniformLocation | null}} */
function initializeGlPresenter(gl, tag) {
  const uv = new Float32Array([0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
  const program = gl.createProgram();
  const vertex = compilePresentationShader(gl, gl.VERTEX_SHADER, `attribute vec2 position;
    attribute vec2 texcoord; uniform mat4 projection; varying highp vec2 uv;
    void main() { gl_Position = projection * vec4(position, 0.0, 1.0); uv = texcoord; }`, tag);
  const fragment = compilePresentationShader(gl, gl.FRAGMENT_SHADER, `precision highp float;
    varying highp vec2 uv; uniform sampler2D frame;
    void main() { gl_FragColor = texture2D(frame, uv); }`, tag);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${tag} presentation program unavailable`);
  gl.useProgram(program);
  const positions = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  gl.bufferData(gl.ARRAY_BUFFER, 8 * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uvBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const texcoord = gl.getAttribLocation(program, 'texcoord');
  gl.enableVertexAttribArray(texcoord);
  gl.vertexAttribPointer(texcoord, 2, gl.FLOAT, false, 0, 0);
  const matrix = gl.getUniformLocation(program, 'projection');
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // native-presentation has already normalized the complete RGB565 frame.
  // Upload its expanded channels without another browser RGB565 conversion.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.disable(gl.DITHER);
  gl.clearColor(0, 0, 0, 1);
  return { program, positions, uvBuffer, texture, matrix };
}

// Both helpers write only on a smooth/nearest change and return the new
// cached state. applyPresentationFilter's texParameteri calls must run
// while the screen texture is bound (see present()).
/** @param {WebGLRenderingContext} gl @param {boolean} appliedSmooth @param {boolean} smooth @returns {boolean} */
function applyPresentationFilter(gl, appliedSmooth, smooth) {
  if (smooth === appliedSmooth) return appliedSmooth;
  const filter = smooth ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  return smooth;
}

/** @param {HTMLCanvasElement} canvas @param {boolean} appliedSmooth @param {boolean} smooth @returns {boolean} */
function applySmoothStyle(canvas, appliedSmooth, smooth) {
  if (smooth === appliedSmooth) return appliedSmooth;
  canvas.style.imageRendering = smooth ? 'auto' : 'pixelated';
  return smooth;
}

// S24-05: re-present the last frame on layout change so a resize
// re-frames at once, as the GL presenter does, instead of waiting for
// the next game frame.
/** @param {NearestLayout} layout @param {() => Canvas2DFallback | null} createFallback @returns {NearestPresenter | null} */
function fallbackPresenter(layout, createFallback) {
  const fb = createFallback();
  if (!fb) return (layout.presenter = null);
  layout.onchange = () => fb.repaint();
  const dispose = () => {
    fb.dispose();
    layout.onchange = null;
    layout.presenter = undefined;
  };
  return (layout.presenter = { present: (frame) => fb.present(frame), dispose });
}

/** @param {GlPresenterState} state @param {PresenterFrame} frame @returns {boolean} */
function presentGlFrame(state, frame) {
  if (state.disposed) return false;
  state.lastFrame = frame;
  if (state.lost) {
    // S24-05: between webglcontextlost and webglcontextrestored the 2D
    // device-grid surface shows the frame instead of the CSS-stretched
    // canvas underneath.
    const fb = state.createFallback();
    return fb ? fb.present(frame) : false;
  }
  if (state.geometry !== state.layout.geometry) (/** @type {() => void} */ (state.resize))();
  const gl = state.gl;
  gl.bindTexture(gl.TEXTURE_2D, state.texture);
  if (state.tag === 'rop1') {
    // Re-evaluated per frame so a runtime policy change (or a resize
    // crossing 1:1) switches filters without recreating the presenter.
    const smooth = smoothDownscaleFor(state.layout, state.tag, state.layout.geometry);
    state.appliedSmoothDownscale = applyPresentationFilter(gl, state.appliedSmoothDownscale, smooth);
    state.styleSmoothDownscale = applySmoothStyle(state.canvas, state.styleSmoothDownscale, smooth);
  }
  // Reuse the texture/storage. Only the 240x400 LCD subregion is uploaded.
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, /** @type {TexImageSource} */ (frame));
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return true;
}

// ORIGINAL-BUG P2-S22-R3-05: nativePauseApp 0x7cf58 deletes the screen texture and nativeResumeApp 0x7cfa4 recreates it with NULL data, so the first resumed draw samples fresh storage instead of the pre-hide LCD.
/** Pack-2 pause/resume recreation: Java nativePauseApp 0x7cf58 deletes the
 *  screen texture at 0x7cf84 and nativeResumeApp 0x7cfa4 recreates it at
 *  0x7cfd0; Texture2D::createTexture 0x819c8 passes NULL at 0x81a84..
 *  0x81a8c and no glTexSubImage2D restores the LCD. The recreated storage is
 *  undefined natively; WebGL defines a NULL allocation as zeroes, so the
 *  first resumed draw is black until the next game-frame upload. */
/** @param {GlPresenterState} state @returns {boolean} */
function invalidateGlFrame(state) {
  if (state.disposed || state.tag !== 'rop2') return false;
  state.lastFrame = null;
  if (state.lost) return false;
  if (state.geometry !== state.layout.geometry) (/** @type {() => void} */ (state.resize))();
  const gl = state.gl;
  if (state.texture) gl.deleteTexture(state.texture);
  state.texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, state.texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  state.appliedSmoothDownscale = false;
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return true;
}

/** @param {NearestLayout} layout @param {string} tag @returns {NearestPresenter | null} */
function nearestPresenterFor(layout, tag) {
  if (!layout) return null;
  if (layout.presenter !== undefined) return layout.presenter;
  const canvas = layout.stage.ownerDocument.createElement('canvas');
  /** @type {WebGLRenderingContext | null} */ let gl;
  try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }); }
  catch { gl = null; }
  /** @type {Canvas2DFallback | null} */ let fallback = null;
  /** @type {() => Canvas2DFallback | null} */ const createFallback = () => {
    fallback ??= createCanvas2DFallback(layout, tag);
    return fallback;
  };
  if (!gl) {
    if (tag !== 'rop1' && tag !== 'rop2') return (layout.presenter = null);
    return fallbackPresenter(layout, createFallback);
  }
  let /** @type {WebGLProgram | null} */ program, /** @type {WebGLBuffer | null} */ positions, /** @type {WebGLBuffer | null} */ uvBuffer, /** @type {WebGLUniformLocation | null} */ matrix;
  // Approved ROP1-B106 (S22-V01, round 9): the APK deletes the LCD GL texture on pause (0x65534 -> 0x69f10) and draws a NULL-allocated texture on resume (0x69f64 / 0x68e2c) before the 30ms Show timer uploads; pack 1 keeps texture and lastFrame live across hide/show and immediately re-uploads lastFrame on context restore.
  /** @type {GlPresenterState} */ const state = {
    layout, tag, canvas, gl, createFallback,
    texture: null, geometry: null, lost: false, disposed: false, lastFrame: null,
    appliedSmoothDownscale: false, styleSmoothDownscale: false, resize: null,
  };
  try {
    ({ program, positions, uvBuffer, texture: state.texture, matrix } = initializeGlPresenter(gl, tag));
  } catch {
    // S24-05: shader/link failure also falls back to the 2D device grid.
    if (tag === 'rop1' || tag === 'rop2') return fallbackPresenter(layout, createFallback);
    return (layout.presenter = null);
  }
  canvas.dataset[`${tag}Presentation`] = 'nearest';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'absolute', pointerEvents: 'none', border: '0', margin: '0' });
  // MIDASKernelManager::createTextures 0x68d28 picks the filter word at
  // 0x68d5c/0x68d6c (0x46180000 = 9728.0f = GL_NEAREST, mag filter type 0)
  // and Texture2D::createTexture 0x69f64 applies [this+0x74] to BOTH MIN
  // (0x69fd4) and MAG (0x69ff4); the APK view is the integer GL buffer, so
  // the compositor must sample that backbuffer with nearest as well instead
  // of re-filtering it through fractional CSS dimensions. A Pack-1 layout
  // callback may override this to `auto` for a smooth true downscale.
  if (tag === 'rop1' || tag === 'rop2') canvas.style.imageRendering = 'pixelated';
  layout.stage.append(canvas);

  function resize() {
    const current = /** @type {PresenterGeometry} */ (layout.geometry);
    if (canvas.width !== current.width) canvas.width = current.width;
    if (canvas.height !== current.height) canvas.height = current.height;
    // A full buffer anchored at the safe-area content origin. No CSS
    // enlargement of the logical framebuffer participates in sampling.
    const box = layout.stage.getBoundingClientRect();
    // S22-V01: pack 1 renders the rounded buffer over the measured content
    // box (cssScaleX/Y = buffer/content); pack 2 aligns the CSS overlay box
    // cleanly to layout.rect at fractional DPR without altering layout.dpr.
    Object.assign(canvas.style, {
      left: `${layout.rect.left - box.left}px`,
      top: `${layout.rect.top - box.top}px`,
      ...overlayCssSize(layout, tag, current),
    });
    if (tag === 'rop1') {
      state.styleSmoothDownscale = applySmoothStyle(canvas, state.styleSmoothDownscale,
        smoothDownscaleFor(layout, tag, current));
    }
    (/** @type {WebGLRenderingContext} */ (gl)).viewport(0, 0, current.width, current.height);
    (/** @type {WebGLRenderingContext} */ (gl)).uniformMatrix4fv(matrix, false, new Float32Array([
      2 / current.width, 0, 0, 0, 0, 2 / current.height, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
    ]));
    (/** @type {WebGLRenderingContext} */ (gl)).bindBuffer((/** @type {WebGLRenderingContext} */ (gl)).ARRAY_BUFFER, positions);
    (/** @type {WebGLRenderingContext} */ (gl)).bufferSubData((/** @type {WebGLRenderingContext} */ (gl)).ARRAY_BUFFER, 0, current.vertices);
    state.geometry = current;
  }
  state.resize = resize;
  /** @type {(frame: PresenterFrame) => boolean} */ const present = (frame) => presentGlFrame(state, frame);
  const invalidate = () => invalidateGlFrame(state);
  layout.onchange = () => { if (!state.disposed && state.lastFrame) present(state.lastFrame); };
  /** @param {Event} event */
  const onContextLost = event => {
    event.preventDefault();
    state.lost = true;
    canvas.style.display = 'none';
    // S24-05: show the 2D device-grid fallback surface until restore.
    if ((tag === 'rop1' || tag === 'rop2') && !state.disposed) {
      const fb = createFallback();
      if (fb) fb.canvas.style.display = '';
      if (fb && state.lastFrame) fb.present(state.lastFrame);
    }
  };
  const onContextRestored = () => {
    if (state.disposed) return;
    try {
      ({ program, positions, uvBuffer, texture: state.texture, matrix } = initializeGlPresenter(gl, tag));
      state.appliedSmoothDownscale = false;
      state.geometry = null;
      state.lost = false;
      if (tag === 'rop2') {
        // Same NULL allocation as resume: never prime pack 2 from the pre-hide
        // lastFrame before the game frame uploads (createTexture 0x819c8).
        state.lastFrame = null;
        resize();
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        // Approved ROP1-B106 (S22-V01, round 9): pack 1 uploads lastFrame before drawing.
        if (state.lastFrame) present(state.lastFrame);
      }
      canvas.style.display = '';
      // S24-05: the GL quad owns the frame again; hide the 2D surface.
      if (fallback) fallback.canvas.style.display = 'none';
    } catch { /* expected: keep the Canvas2D fallback visible */ }
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  // Explicit teardown ONLY (never called on pause/resume — preserves ROP1-B106).
  function dispose() {
    if (state.disposed) return;
    state.disposed = true;
    canvas.removeEventListener?.('webglcontextlost', onContextLost);
    canvas.removeEventListener?.('webglcontextrestored', onContextRestored);
    if (gl && !state.lost) {
      try { if (state.texture) gl.deleteTexture?.(state.texture); } catch { /* expected: best-effort GL teardown */ }
      try { if (positions) gl.deleteBuffer?.(positions); } catch { /* expected: best-effort GL teardown */ }
      try { if (uvBuffer) gl.deleteBuffer?.(uvBuffer); } catch { /* expected: best-effort GL teardown */ }
      try { if (program) gl.deleteProgram?.(program); } catch { /* expected: best-effort GL teardown */ }
    }
    state.texture = null;
    positions = null;
    uvBuffer = null;
    program = null;
    state.geometry = null;
    state.lastFrame = null;
    if (fallback) {
      fallback.dispose();
      fallback = null;
    }
    try { canvas.width = 0; canvas.height = 0; } catch { /* expected: best-effort canvas teardown */ }
    try { canvas.remove?.(); } catch { /* expected: best-effort canvas teardown */ }
    layout.onchange = null;
    layout.presenter = undefined;
  }
  if (tag === 'rop2') return (layout.presenter = { present, invalidate, dispose });
  return (layout.presenter = { present, dispose });
}

/** Pack-1 screen texture (host Texture2D 0x811e4 / update 0x817e4). @param {NearestLayout} layout @returns {NearestPresenter | null} */
export function rop1NearestPresenterFor(layout) {
  return nearestPresenterFor(layout, 'rop1');
}

/** Pack-2 screen texture: same host quad/filter rule, its own surface tag. @param {NearestLayout} layout @returns {NearestPresenter | null} */
export function rop2NearestPresenterFor(layout) {
  return nearestPresenterFor(layout, 'rop2');
}
