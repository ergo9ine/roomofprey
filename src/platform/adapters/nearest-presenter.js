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
 */
function nearestPresenterFor(layout, tag) {
  if (!layout) return null;
  if (layout.presenter !== undefined) return layout.presenter;
  const canvas = layout.stage.ownerDocument.createElement('canvas');
  let gl;
  try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }); }
  catch { gl = null; }
  // S24-05: pack-1 Canvas2D device-grid fallback, used when WebGL is
  // unavailable or between webglcontextlost and webglcontextrestored. It
  // blits the 240x400 frame into a buffer-sized 2D surface at the same
  // integer quad origin (FCVTZU 0x1a9eb8/0x1a9ec0) with smoothing off, so
  // each logical column/row gets the same integer device-pixel widths
  // the GL_NEAREST quad gives it. Pack 2 keeps the previous null.
  function overlayCssSize(current) {
    if (tag === 'rop2' && layout.rect && layout.rect.width > 0 && layout.rect.height > 0) {
      return { width: `${layout.rect.width}px`, height: `${layout.rect.height}px` };
    }
    return {
      width: `${current.width / (layout.cssScaleX ?? layout.dpr)}px`,
      height: `${current.height / (layout.cssScaleY ?? layout.dpr)}px`,
    };
  }
  let fallback = null;
  function createFallback() {
    if (fallback) return fallback;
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
      let fbGeometry = null;
      let lastFrame = null;
      let scratchCanvas = null;
      let scratchCtx = null;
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
        scratchCtx.putImageData(frame, 0, 0);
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
          ...overlayCssSize(current),
        });
        fbGeometry = current;
      };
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
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, surface.width, surface.height);
        ctx.drawImage(src, 0, 0, 240, 400, x0, y0, w, h);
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
      fallback = { canvas: surface, present: fbPresent, repaint: fbRepaint, dispose: fbDispose };
      return fallback;
    } catch { return null; }
  }
  if (!gl) {
    if (tag !== 'rop1' && tag !== 'rop2') return (layout.presenter = null);
    const fb = createFallback();
    if (!fb) return (layout.presenter = null);
    // S24-05: re-present the last frame on layout change so a resize
    // re-frames at once, as the GL presenter does, instead of waiting for
    // the next game frame.
    layout.onchange = () => fb.repaint();
    const disposeFb = () => {
      fb.dispose();
      layout.onchange = null;
      layout.presenter = undefined;
    };
    return (layout.presenter = { present: (frame) => fb.present(frame), dispose: disposeFb });
  }
  const uv = new Float32Array([0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
  let program, positions, uvBuffer, texture, matrix;
  // Approved ROP1-B106 (S22-V01, round 9): the APK deletes the LCD GL texture on pause (0x65534 -> 0x69f10) and draws a NULL-allocated texture on resume (0x69f64 / 0x68e2c) before the 30ms Show timer uploads; pack 1 keeps texture and lastFrame live across hide/show and immediately re-uploads lastFrame on context restore.
  let lost = false, disposed = false, lastFrame = null;
  function initialize() {
    const shader = (type, source) => {
      const value = gl.createShader(type);
      gl.shaderSource(value, source);
      gl.compileShader(value);
      if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) {
        gl.deleteShader(value);
        throw new Error(`${tag} presentation shader unavailable`);
      }
      return value;
    };
    program = gl.createProgram();
    const vertex = shader(gl.VERTEX_SHADER, `attribute vec2 position;
      attribute vec2 texcoord; uniform mat4 projection; varying highp vec2 uv;
      void main() { gl_Position = projection * vec4(position, 0.0, 1.0); uv = texcoord; }`);
    const fragment = shader(gl.FRAGMENT_SHADER, `precision highp float;
      varying highp vec2 uv; uniform sampler2D frame;
      void main() { gl_FragColor = texture2D(frame, uv); }`);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${tag} presentation program unavailable`);
    gl.useProgram(program);
    positions = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferData(gl.ARRAY_BUFFER, 8 * Float32Array.BYTES_PER_ELEMENT, gl.DYNAMIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uvBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const texcoord = gl.getAttribLocation(program, 'texcoord');
    gl.enableVertexAttribArray(texcoord);
    gl.vertexAttribPointer(texcoord, 2, gl.FLOAT, false, 0, 0);
    matrix = gl.getUniformLocation(program, 'projection');
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // createTextures 0x68d5c/0x68d6c selects 9728 (GL_NEAREST);
    // createTexture 0x69fd4..0x69ff4 applies it to BOTH filters.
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
  }
  try { initialize(); } catch {
    // S24-05: shader/link failure also falls back to the 2D device grid.
    if (tag === 'rop1' || tag === 'rop2') {
      const fb = createFallback();
      if (fb) {
        layout.onchange = () => fb.repaint();
        const disposeFb = () => {
          fb.dispose();
          layout.onchange = null;
          layout.presenter = undefined;
        };
        return (layout.presenter = { present: (frame) => fb.present(frame), dispose: disposeFb });
      }
    }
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
  // of re-filtering it through fractional CSS dimensions.
  if (tag === 'rop1' || tag === 'rop2') canvas.style.imageRendering = 'pixelated';
  layout.stage.append(canvas);

  let geometry = null;
  function resize() {
    const current = layout.geometry;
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
      ...overlayCssSize(current),
    });
    gl.viewport(0, 0, current.width, current.height);
    gl.uniformMatrix4fv(matrix, false, new Float32Array([
      2 / current.width, 0, 0, 0, 0, 2 / current.height, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
    ]));
    gl.bindBuffer(gl.ARRAY_BUFFER, positions);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, current.vertices);
    geometry = current;
  }
  function present(frame) {
    if (disposed) return false;
    lastFrame = frame;
    if (lost) {
      // S24-05: between webglcontextlost and webglcontextrestored the 2D
      // device-grid surface shows the frame instead of the CSS-stretched
      // canvas underneath.
      const fb = createFallback();
      return fb ? fb.present(frame) : false;
    }
    if (geometry !== layout.geometry) resize();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Reuse the texture/storage. Only the 240x400 LCD subregion is uploaded.
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, frame);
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
  function invalidate() {
    if (disposed || tag !== 'rop2') return false;
    lastFrame = null;
    if (lost) return false;
    if (geometry !== layout.geometry) resize();
    if (texture) gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  layout.onchange = () => { if (!disposed && lastFrame) present(lastFrame); };
  const onContextLost = event => {
    event.preventDefault();
    lost = true;
    canvas.style.display = 'none';
    // S24-05: show the 2D device-grid fallback surface until restore.
    if ((tag === 'rop1' || tag === 'rop2') && !disposed) {
      const fb = createFallback();
      if (fb) fb.canvas.style.display = '';
      if (fb && lastFrame) fb.present(lastFrame);
    }
  };
  const onContextRestored = () => {
    if (disposed) return;
    try {
      initialize();
      geometry = null;
      lost = false;
      if (tag === 'rop2') {
        // Same NULL allocation as resume: never prime pack 2 from the pre-hide
        // lastFrame before the game frame uploads (createTexture 0x819c8).
        lastFrame = null;
        resize();
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        // Approved ROP1-B106 (S22-V01, round 9): pack 1 uploads lastFrame before drawing.
        if (lastFrame) present(lastFrame);
      }
      canvas.style.display = '';
      // S24-05: the GL quad owns the frame again; hide the 2D surface.
      if (fallback) fallback.canvas.style.display = 'none';
    } catch { /* keep the Canvas2D fallback visible */ }
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  // Explicit teardown ONLY (never called on pause/resume — preserves ROP1-B106).
  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener?.('webglcontextlost', onContextLost);
    canvas.removeEventListener?.('webglcontextrestored', onContextRestored);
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
    lastFrame = null;
    if (fallback) {
      fallback.dispose();
      fallback = null;
    }
    try { canvas.width = 0; canvas.height = 0; } catch { /* best-effort */ }
    try { canvas.remove?.(); } catch { /* best-effort */ }
    layout.onchange = null;
    layout.presenter = undefined;
  }
  if (tag === 'rop2') return (layout.presenter = { present, invalidate, dispose });
  return (layout.presenter = { present, dispose });
}

/** Pack-1 screen texture (host Texture2D 0x811e4 / update 0x817e4). */
export function rop1NearestPresenterFor(layout) {
  return nearestPresenterFor(layout, 'rop1');
}

/** Pack-2 screen texture: same host quad/filter rule, its own surface tag. */
export function rop2NearestPresenterFor(layout) {
  return nearestPresenterFor(layout, 'rop2');
}
