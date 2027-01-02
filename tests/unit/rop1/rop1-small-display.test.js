// WEB-01 / P1-G04: Pack 1 top presentation layer at sub-1:1 physical sizes.
//
// The visible surface in ordinary play is not canvas#game: it is the
// physical-size presenter quad (WebGL, or the Canvas2D device-grid
// fallback) above it. This suite pins the single downscale policy both
// paths share: smooth sampling only for a true patched downscale of
// the 240x400 source (physical geometry scale < 1), native nearest at
// exact 1:1, at every upscale (including 800x360 at DPR 2, whose
// physical buffer is 1600x720), and in strict-original mode.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  rop1NearestPresenterFor,
  rop2NearestPresenterFor,
} from '../../../src/platform/adapters/nearest-presenter.js';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../src/packs/rop1/domain/patches/policy.js';
import {
  attachRop1Display,
  rop1DisplayGeometry,
  rop1DisplaySmoothDownscale,
  rop2DisplayGeometry,
} from '../../../src/platform/classic/rop1-display.js';

const FRAME = { width: 240, height: 400 };

function withActivePolicy(policy, fn) {
  const previous = getActivePatchPolicy();
  setActivePatchPolicy(policy);
  try {
    return fn();
  } finally {
    setActivePatchPolicy(previous);
  }
}

function fakeGl() {
  const texParams = [];
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, DYNAMIC_DRAW: 20, TEXTURE_2D: 7,
    TEXTURE_MIN_FILTER: 10241, TEXTURE_MAG_FILTER: 10240,
    TEXTURE_WRAP_S: 8, TEXTURE_WRAP_T: 9,
    NEAREST: 9728, LINEAR: 9729, CLAMP_TO_EDGE: 13, RGBA: 14, UNSIGNED_BYTE: 15,
    TRIANGLE_STRIP: 16, FLOAT: 17, COLOR_BUFFER_BIT: 19,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 21, NONE: 0, DITHER: 22,
    createShader: () => ({}),
    shaderSource() {},
    compileShader() {},
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader() {},
    linkProgram() {},
    getProgramParameter: () => true,
    deleteShader() {},
    useProgram() {},
    createBuffer: () => ({}),
    bindBuffer() {},
    bufferData() {},
    bufferSubData() {},
    getAttribLocation: () => 0,
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    getUniformLocation: () => ({}),
    createTexture: () => ({}),
    bindTexture() {},
    texParameteri(target, pname, param) { texParams.push([pname, param]); },
    pixelStorei() {},
    texImage2D() {},
    texSubImage2D() {},
    disable() {},
    viewport() {},
    uniformMatrix4fv() {},
    clearColor() {},
    clear() {},
    drawArrays() {},
    deleteTexture() {},
    deleteBuffer() {},
    deleteProgram() {},
  };
  const lastFilter = (pname) => {
    for (let i = texParams.length - 1; i >= 0; i -= 1) {
      if (texParams[i][0] === pname) return texParams[i][1];
    }
    return undefined;
  };
  return { gl, texParams, lastFilter };
}

function fakeStage({ gl = null } = {}) {
  const appended = [];
  const makeContext2d = () => ({
    imageSmoothingEnabled: true,
    calls: [],
    clearRect(...args) { this.calls.push(['clearRect', ...args]); },
    drawImage(...args) { this.calls.push(['drawImage', ...args]); },
    putImageData(...args) { this.calls.push(['putImageData', ...args]); },
  });
  const doc = {
    createElement() {
      const el = {
        style: {},
        dataset: {},
        attrs: {},
        listeners: {},
        removed: false,
        setAttribute(key, value) { this.attrs[key] = value; },
        _ctx2d: null,
        getContext(kind) {
          if (kind === 'webgl') return gl;
          if (kind === '2d') {
            if (!this._ctx2d) this._ctx2d = makeContext2d();
            return this._ctx2d;
          }
          return null;
        },
        addEventListener(type, fn) { this.listeners[type] = fn; },
        removeEventListener(type) { delete this.listeners[type]; },
        remove() { this.removed = true; },
      };
      // A real canvas resets its 2D context state when width/height is
      // assigned (imageSmoothingEnabled back to true). Mirror that here
      // so a presenter caching smoothing across a resize is caught.
      let storedWidth = 0;
      let storedHeight = 0;
      const resetContextState = () => {
        if (el._ctx2d) el._ctx2d.imageSmoothingEnabled = true;
      };
      Object.defineProperties(el, {
        width: {
          configurable: true, enumerable: true,
          get: () => storedWidth,
          set(value) { if (value !== storedWidth) { storedWidth = value; resetContextState(); } },
        },
        height: {
          configurable: true, enumerable: true,
          get: () => storedHeight,
          set(value) { if (value !== storedHeight) { storedHeight = value; resetContextState(); } },
        },
      });
      return el;
    },
  };
  return {
    ownerDocument: doc,
    appended,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 360 }),
    append(el) { appended.push(el); return el; },
  };
}

function fakeLayout(stage, width, height, { rectWidth = width, rectHeight = height, geometryFn = rop1DisplayGeometry } = {}) {
  return {
    stage,
    geometry: geometryFn(width, height),
    rect: { left: 0, top: 0, width: rectWidth, height: rectHeight },
    cssScaleX: rectWidth > 0 ? width / rectWidth : 1,
    cssScaleY: rectHeight > 0 ? height / rectHeight : 1,
    dpr: rectWidth > 0 ? width / rectWidth : 1,
    onchange: null,
  };
}

// The Pack-1 layout callback the generic presenter reads: the same
// callback attachRop1Display installs, bound here to an explicit policy.
function withDownscalePolicy(layout, policy) {
  layout.smoothDownscale = (geometry) => rop1DisplaySmoothDownscale(geometry, policy);
  return layout;
}

test('smooth-downscale policy: only a true physical sub-1:1 patched frame', () => {
  const smooth = (w, h, policy = DEFAULT_PATCH_POLICY) =>
    rop1DisplaySmoothDownscale(rop1DisplayGeometry(w, h), policy);
  assert.equal(smooth(800, 360), true, '800x360 @DPR1: scale 0.9 downscale');
  assert.equal(smooth(844, 390), true, '844x390 @DPR1: scale 0.975 downscale');
  assert.equal(smooth(800, 399), true, '399 physical height is below the 400 boundary');
  assert.equal(smooth(800, 400), false, '400 physical height is the exact 1:1 boundary');
  assert.equal(smooth(844, 400), false, '844x400: height-bound scale is exactly 1');
  assert.equal(smooth(240, 400), false, 'exact 1:1 keeps nearest');
  assert.equal(smooth(239, 400), true, '239 physical width is a true downscale');
  assert.equal(smooth(1600, 720), false, '800x360 CSS at DPR 2 is a 1.8x physical upscale');
  assert.equal(smooth(480, 800), false, '2x upscale keeps nearest');
  assert.equal(smooth(800, 360, STRICT_ORIGINAL_POLICY), false, 'strict-original keeps native nearest');
  assert.equal(smooth(800, 399, STRICT_ORIGINAL_POLICY), false, 'strict-original at the boundary too');
});

test('smooth-downscale policy follows the live runtime (active) policy', () => {
  const geometry = rop1DisplayGeometry(800, 360);
  withActivePolicy(STRICT_ORIGINAL_POLICY, () => {
    assert.equal(rop1DisplaySmoothDownscale(geometry), false,
      'active strict-original (bound from the URL at entry) keeps nearest');
  });
  withActivePolicy(DEFAULT_PATCH_POLICY, () => {
    assert.equal(rop1DisplaySmoothDownscale(geometry), true,
      'active patched policy smooths the same geometry');
  });
});

test('GL presenter: linear only for a patched true downscale, nearest restored on upsize', () => {
  const { gl, texParams, lastFilter } = fakeGl();
  const stage = fakeStage({ gl });
  const layout = withDownscalePolicy(fakeLayout(stage, 800, 360), DEFAULT_PATCH_POLICY);
  const presenter = rop1NearestPresenterFor(layout);
  assert.ok(presenter);
  const surface = stage.appended[0];
  let styleWrites = 0;
  let styleValue = surface.style.imageRendering;
  Object.defineProperty(surface.style, 'imageRendering', {
    configurable: true,
    get() { return styleValue; },
    set(value) { styleWrites += 1; styleValue = value; },
  });
  assert.equal(presenter.present(FRAME), true);
  assert.equal(styleWrites, 1, 'one style write for the downscale switch');
  assert.equal(surface.dataset.rop1Presentation, 'nearest');
  assert.equal(surface.width, 800);
  assert.equal(surface.height, 360);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR, 'downscale MIN filter is linear');
  assert.equal(lastFilter(gl.TEXTURE_MAG_FILTER), gl.LINEAR, 'downscale MAG filter is linear');
  assert.equal(surface.style.imageRendering, 'auto', 'downscale compositor sampling is smooth');
  assert.ok(texParams.some(([p, v]) => p === gl.TEXTURE_MIN_FILTER && v === gl.LINEAR));

  // Rotate/upsize to the DPR-2 physical buffer for the same CSS box:
  // the same presenter must return to native nearest without recreation.
  layout.geometry = rop1DisplayGeometry(1600, 720);
  layout.rect = { left: 0, top: 0, width: 800, height: 360 };
  layout.cssScaleX = 2;
  layout.cssScaleY = 2;
  layout.dpr = 2;
  assert.equal(presenter.present(FRAME), true);
  assert.equal(surface.width, 1600);
  assert.equal(surface.height, 720);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST, 'DPR-2 physical upscale returns to nearest');
  assert.equal(lastFilter(gl.TEXTURE_MAG_FILTER), gl.NEAREST);
  assert.equal(surface.style.imageRendering, 'pixelated');
  assert.equal(styleWrites, 2, 'one style write for the upscale switch');
  assert.equal(presenter.present(FRAME), true);
  assert.equal(styleWrites, 2, 'no repeated style write at an unchanged size');

  // And back down again (rotation to landscape) in the same lifecycle.
  layout.geometry = rop1DisplayGeometry(800, 360);
  layout.rect = { left: 0, top: 0, width: 800, height: 360 };
  layout.cssScaleX = 1;
  layout.cssScaleY = 1;
  layout.dpr = 1;
  assert.equal(presenter.present(FRAME), true);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR, 'downscale again re-applies linear');
  assert.equal(surface.style.imageRendering, 'auto');
  assert.equal(styleWrites, 3, 'one style write for the second downscale switch');
  presenter.dispose();
});

test('GL presenter: strict-original, 400 boundary and 1:1 all stay native nearest', () => {
  const cases = [
    [800, 360, STRICT_ORIGINAL_POLICY],
    [800, 400, DEFAULT_PATCH_POLICY],
    [240, 400, DEFAULT_PATCH_POLICY],
    [1600, 720, DEFAULT_PATCH_POLICY],
  ];
  for (const [width, height, policy] of cases) {
    const { gl, texParams, lastFilter } = fakeGl();
    const stage = fakeStage({ gl });
    const layout = withDownscalePolicy(fakeLayout(stage, width, height), policy);
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter, `${width}x${height}`);
    assert.equal(presenter.present(FRAME), true);
    assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST,
      `${width}x${height} mode=${policy.mode} keeps GL_NEAREST`);
    assert.equal(lastFilter(gl.TEXTURE_MAG_FILTER), gl.NEAREST);
    assert.equal(texParams.some(([, v]) => v === gl.LINEAR), false,
      `${width}x${height} mode=${policy.mode} never enables linear`);
    assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
    presenter.dispose();
  }
  // The other side of the boundary, same harness:
  const { gl, lastFilter } = fakeGl();
  const stage = fakeStage({ gl });
  const presenter = rop1NearestPresenterFor(
    withDownscalePolicy(fakeLayout(stage, 800, 399), DEFAULT_PATCH_POLICY));
  presenter.present(FRAME);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR, '399 physical height smooths');
  presenter.dispose();
});

test('GL context loss shows the smooth fallback; restore re-applies linear', () => {
  const { gl, lastFilter } = fakeGl();
  const stage = fakeStage({ gl });
  const layout = withDownscalePolicy(fakeLayout(stage, 800, 360), DEFAULT_PATCH_POLICY);
  const presenter = rop1NearestPresenterFor(layout);
  assert.ok(presenter);
  assert.equal(presenter.present(FRAME), true);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR);
  const surface = stage.appended[0];
  assert.equal(typeof surface.listeners.webglcontextlost, 'function');
  assert.equal(typeof surface.listeners.webglcontextrestored, 'function');

  surface.listeners.webglcontextlost({ preventDefault() {} });
  assert.equal(surface.style.display, 'none', 'GL surface hidden while lost');
  assert.equal(stage.appended.length, 2, 'fallback surface appended on loss');
  const fallbackSurface = stage.appended[1];
  assert.equal(fallbackSurface.style.display, '', 'fallback shown on loss');
  assert.equal(fallbackSurface._ctx2d.imageSmoothingEnabled, true,
    'fallback blits the lost frame with the same smooth downscale');
  assert.equal(presenter.present(FRAME), true, 'presents route to the fallback while lost');

  surface.listeners.webglcontextrestored();
  assert.equal(surface.style.display, '', 'GL surface shown again on restore');
  assert.equal(fallbackSurface.style.display, 'none', 'fallback hidden after restore');
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR,
    'restore re-initializes (nearest baseline) then re-applies linear for the downscale');
  assert.equal(surface.style.imageRendering, 'auto');
  presenter.dispose();
});

test('Canvas2D fallback: smoothing follows the same physical policy at the same origin', () => {
  const run = (width, height, policy) => {
    const stage = fakeStage({ gl: null });
    const layout = withDownscalePolicy(fakeLayout(stage, width, height), policy);
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter, 'fallback presenter exists without WebGL');
    assert.equal(presenter.present(FRAME), true);
    const surface = stage.appended[0];
    const draws = surface._ctx2d.calls.filter((c) => c[0] === 'drawImage');
    assert.equal(draws.length, 1);
    return { layout, surface, draw: draws[0] };
  };

  const down = run(800, 360, DEFAULT_PATCH_POLICY);
  assert.equal(down.surface.dataset.rop1Presentation, 'nearest2d');
  assert.equal(down.surface._ctx2d.imageSmoothingEnabled, true, 'patched downscale smooths in the fallback');
  assert.equal(down.surface.style.imageRendering, 'auto');
  const [, , sx, sy, sw, sh, dx, dy, dw, dh] = down.draw;
  assert.deepEqual([sx, sy, sw, sh], [0, 0, 240, 400], 'source rect is the full frame, never clamped');
  assert.equal(dx, down.layout.geometry.drawX, 'integer quad origin preserved');
  assert.equal(dy, down.layout.geometry.drawY);
  assert.equal(dw, down.layout.geometry.vertices[2] - down.layout.geometry.drawX,
    'float32 quad width preserved');
  assert.equal(dh, down.layout.geometry.vertices[5] - down.layout.geometry.vertices[1]);

  const upscaled = run(1600, 720, DEFAULT_PATCH_POLICY);
  assert.equal(upscaled.surface._ctx2d.imageSmoothingEnabled, false, 'DPR-2 physical upscale stays nearest');
  assert.equal(upscaled.surface.style.imageRendering, 'pixelated');

  const strict = run(800, 360, STRICT_ORIGINAL_POLICY);
  assert.equal(strict.surface._ctx2d.imageSmoothingEnabled, false, 'strict-original fallback stays nearest');
  assert.equal(strict.surface.style.imageRendering, 'pixelated');

  const boundary = run(800, 400, DEFAULT_PATCH_POLICY);
  assert.equal(boundary.surface._ctx2d.imageSmoothingEnabled, false, '400 boundary stays nearest');
});

test('Canvas2D fallback: smoothing re-applied per draw after a same-mode resize', () => {
  // Assigning canvas width/height in fbResize resets the real context
  // state (smoothing back to true in the mock above). A cached
  // smoothing flag would then leave nearest-mode frames smoothed.
  const runResize = (makePresenter, policy, [w1, h1], [w2, h2], geometryFn = rop1DisplayGeometry) => {
    const stage = fakeStage({ gl: null });
    const layout = withDownscalePolicy(fakeLayout(stage, w1, h1, { geometryFn }), policy);
    const presenter = makePresenter(layout);
    assert.ok(presenter);
    assert.equal(presenter.present(FRAME), true);
    const surface = stage.appended[0];
    const first = surface._ctx2d.imageSmoothingEnabled;
    layout.geometry = geometryFn(w2, h2);
    layout.rect = { left: 0, top: 0, width: w2, height: h2 };
    layout.cssScaleX = 1;
    layout.cssScaleY = 1;
    layout.dpr = 1;
    assert.equal(presenter.present(FRAME), true, 'second present after resize');
    assert.equal(surface.width, w2, 'surface resized to the new physical buffer');
    assert.equal(surface.height, h2);
    return { first, second: surface._ctx2d.imageSmoothingEnabled };
  };

  const strict = runResize(rop1NearestPresenterFor, STRICT_ORIGINAL_POLICY, [800, 360], [844, 390]);
  assert.deepEqual([strict.first, strict.second], [false, false],
    'strict nearest survives a nearest->nearest resize');

  const patchedDown = runResize(rop1NearestPresenterFor, DEFAULT_PATCH_POLICY, [800, 360], [844, 390]);
  assert.deepEqual([patchedDown.first, patchedDown.second], [true, true],
    'patched downscale stays smooth across a downscale->downscale resize');

  const patchedUp = runResize(rop1NearestPresenterFor, DEFAULT_PATCH_POLICY, [1600, 720], [1281, 800]);
  assert.deepEqual([patchedUp.first, patchedUp.second], [false, false],
    'high-DPR upscale stays nearest across an upscale->upscale resize');

  const pack2 = runResize(rop2NearestPresenterFor, DEFAULT_PATCH_POLICY, [800, 360], [1600, 720], rop2DisplayGeometry);
  assert.deepEqual([pack2.first, pack2.second], [false, false],
    'pack 2 stays nearest across a resize');
});

test('Pack 2 presenter is untouched by the Pack-1 downscale policy', () => {
  const { gl, texParams, lastFilter } = fakeGl();
  const stage = fakeStage({ gl });
  const layout = fakeLayout(stage, 800, 360, { geometryFn: rop2DisplayGeometry });
  let callbackCalls = 0;
  // Even a layout callback that requests smoothing must be ignored by
  // the pack-2 presenter: its signature and native nearest are intact.
  layout.smoothDownscale = () => { callbackCalls += 1; return true; };
  const presenter = rop2NearestPresenterFor(layout);
  assert.ok(presenter);
  assert.equal(presenter.present(FRAME), true);
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST, 'pack 2 keeps GL_NEAREST at 800x360');
  assert.equal(texParams.some(([, v]) => v === gl.LINEAR), false);
  assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
  assert.equal(callbackCalls, 0, 'pack 2 never consults the Pack-1 callback');
  assert.equal(presenter.invalidate(), true, 'pack-2 invalidate recreation still works');
  assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST, 'invalidate reallocates native nearest');
  assert.equal(texParams.some(([, v]) => v === gl.LINEAR), false);
  presenter.dispose();

  const fbStage = fakeStage({ gl: null });
  const fbLayout = fakeLayout(fbStage, 800, 360, { geometryFn: rop2DisplayGeometry });
  const fbPresenter = rop2NearestPresenterFor(fbLayout);
  assert.ok(fbPresenter);
  assert.equal(fbPresenter.present(FRAME), true);
  assert.equal(fbStage.appended[0]._ctx2d.imageSmoothingEnabled, false,
    'pack 2 fallback keeps smoothing off at a downscale size');
});

function makeAttachMocks(gl) {
  const winListeners = new Map();
  const win = {
    devicePixelRatio: 1,
    visualViewport: null,
    ResizeObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type, fn) { if (winListeners.get(type) === fn) winListeners.delete(type); },
  };
  const appended = [];
  let glCanvas = null;
  const doc = {
    defaultView: win,
    documentElement: { dataset: {} },
    createElement() {
      glCanvas = {
        width: 0, height: 0, style: {}, dataset: {}, attrs: {}, listeners: {},
        setAttribute(key, value) { this.attrs[key] = value; },
        getContext: (kind) => (kind === 'webgl' ? gl : {
          imageSmoothingEnabled: true,
          clearRect() {},
          drawImage() {},
          putImageData() {},
        }),
        addEventListener(type, fn) { this.listeners[type] = fn; },
        removeEventListener(type) { delete this.listeners[type]; },
        remove() {},
      };
      return glCanvas;
    },
  };
  const stage = {
    ownerDocument: doc,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 360 }),
    append(el) { appended.push(el); return el; },
  };
  const wrap = { closest: (sel) => (sel === '.stage' ? stage : null), style: {} };
  const canvas = {
    width: 240, height: 400, style: {}, dataset: {}, ownerDocument: doc,
    closest: (sel) => (sel === '.frame-wrap' ? wrap : null),
  };
  return { win, doc, stage, wrap, canvas, appended, glCanvas: () => glCanvas };
}

test('real attach: explicit attach policy wins over the active policy, input mapping intact', () => {
  withActivePolicy(DEFAULT_PATCH_POLICY, () => {
    const { gl, texParams, lastFilter } = fakeGl();
    const mocks = makeAttachMocks(gl);
    const layout = attachRop1Display(mocks.canvas, STRICT_ORIGINAL_POLICY);
    assert.ok(layout, 'real attach returns a layout at 800x360');
    assert.equal(layout.geometry.width, 800);
    assert.equal(layout.geometry.height, 360);
    assert.equal(layout.geometry.drawX, 292, 'letterbox origin for a 216-wide quad');
    assert.equal(layout.geometry.drawY, 0);
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    assert.equal(presenter.present(FRAME), true);
    assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST,
      'explicit strict attach policy keeps nearest despite the patched active policy');
    assert.equal(texParams.some(([, v]) => v === gl.LINEAR), false);
    assert.equal(mocks.appended[0].style.imageRendering, 'pixelated');
    // Input still projects through the unchanged geometry/origin.
    assert.deepEqual(mocks.canvas.rop1DisplayPoint({ clientX: 400, clientY: 180 }),
      { x: 120, y: 200 });
    layout.dispose();
  });
});

test('real attach: presenter follows a runtime policy switch after attach', () => {
  const previous = getActivePatchPolicy();
  try {
    setActivePatchPolicy(DEFAULT_PATCH_POLICY);
    const { gl, lastFilter } = fakeGl();
    const mocks = makeAttachMocks(gl);
    const layout = attachRop1Display(mocks.canvas);
    assert.ok(layout);
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    presenter.present(FRAME);
    assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.LINEAR,
      'patched active policy smooths the downscale');

    setActivePatchPolicy(STRICT_ORIGINAL_POLICY);
    presenter.present(FRAME);
    assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST,
      'switching the active runtime policy to strict restores nearest');
    assert.equal(mocks.appended[0].style.imageRendering, 'pixelated');
    layout.dispose();
  } finally {
    setActivePatchPolicy(previous);
  }
});

test('underlying CSS keeps the pre-existing sub-400 auto rule and pixelated base', () => {
  const css = readFileSync(fileURLToPath(new URL('../../../public/styles.css', import.meta.url)), 'utf8');
  assert.match(css, /@media \(max-height: 399px\)[^}]*image-rendering: auto;/,
    'viewport media header and auto rule unchanged');
  assert.match(css, /canvas#game \{[^}]*image-rendering: pixelated;/,
    'base pixelated rendering preserved at >= 400px height');
});

test('real attach: reattaching without an explicit policy keeps explicit strict', () => {
  withActivePolicy(DEFAULT_PATCH_POLICY, () => {
    const { gl, texParams, lastFilter } = fakeGl();
    const mocks = makeAttachMocks(gl);
    const layout = attachRop1Display(mocks.canvas, STRICT_ORIGINAL_POLICY);
    assert.ok(layout);
    const again = attachRop1Display(mocks.canvas);
    assert.equal(again, layout, 'same cached layout for the same wrap');
    assert.equal(
      rop1DisplaySmoothDownscale(rop1DisplayGeometry(800, 360), layout.rop1PatchPolicy),
      false, 'retained explicit strict policy still resolves for the callback');
    assert.equal(layout.smoothDownscale(rop1DisplayGeometry(800, 360)), false,
      'layout callback keeps strict after a policy-less reattach');
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    assert.equal(presenter.present(FRAME), true);
    assert.equal(lastFilter(gl.TEXTURE_MIN_FILTER), gl.NEAREST,
      'presenter stays native nearest after reattach');
    assert.equal(texParams.some(([, v]) => v === gl.LINEAR), false);
    layout.dispose();
  });
});
