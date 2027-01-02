// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-browser-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { hitTestHudBottom } from '../../../src/platform/classic/native-hud.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { logicalPointForEvent } from '../../../src/packs/rop1/presentation/ui/native-overlay-scale.js';
import { createOptionsMenu, mountCharacterList, mountKeywordMenu, mountOptionsMenu, mountQuitMenu, optionsTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createProductionDryGame } from '../../helpers/rop1-s13-prod-browser.js';
import { createS14Browser, listenS14Server } from '../../helpers/rop1-s14-browser.js';
import { inputBrowser, startGame } from '../../helpers/rop1-s22-browser.js';
import { settle } from '../../helpers/rop1-host-test-harness.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import { frameHost } from '../../helpers/s18-host.js';
import { nativeS18 } from '../../helpers/s18-native.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { frameBrowser } from '../../helpers/s21-frame-browser.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-display-geometry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-display-geometry", async () => {
// libmidas_bridge 0x1a9e88..0x1a9ed0: FMADD, FMUL, FCVTZU, integer initDisplay args.
// Texture2D::Texture2D 0x69a70..0x69ad8: integer offsets -> float quad coordinates.
test('S22-01 physical draw and touch share one truncated integer margin', () => {
  const g = rop1DisplayGeometry(391, 845);
  assert.equal(g.scale, 1.6291667222976685);
  // S22-01: the bridge FCVTZU truncates the float margin 96.666 to 96; the
  // margin fields keep the DEX float margin (touch reference value only).
  assert.equal(g.drawY, 96);
  assert.equal(g.marginY, 96.66665649414062);
  assert.deepEqual([...g.vertices], [0, 97.33331298828125, 391, 97.33331298828125, 0, 749, 391, 749]);
  // Approved ROP1-B85: the drawing plane starts at the same truncated
  // integer origin the touch inverse uses, so (98-96)/1.629 lands in row 1
  // and a point above the origin clamps to row zero.
  assert.equal(rop1DisplayPoint({ clientX: 0, clientY: 98 }, g,
    { left: 0, top: 0, width: 391, height: 845 }).y, 1);
  assert.equal(rop1DisplayPoint({ clientX: 0, clientY: 97 }, g,
    { left: 0, top: 0, width: 391, height: 845 }).y, 0);
  const wide = rop1DisplayGeometry(845, 391);
  assert.equal(wide.drawX, 305);
  assert.equal(wide.marginX, 305.20001220703125);
  assert.equal(rop1DisplayGeometry(288, 600).drawY, 59);
});

test('S22-01 execute original host and guest instructions from the repository APK', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  for (const row of JSON.parse(child.stdout)) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    assert.equal(geometry.scale, row.scale);
    // S22-01: the APK truncates the draw offset (row.drawX/drawY) while its
    // Java touch origin keeps the float (touchGeometry.marginX/Y); the port
    // uses that truncated integer margin for both (B85 shared margin).
    assert.equal(geometry.drawX, row.drawX);
    assert.equal(geometry.drawY, row.drawY);
    assert.equal(geometry.marginX, row.touchGeometry.marginX);
    assert.equal(geometry.marginY, row.touchGeometry.marginY);
    assert.deepEqual([...geometry.vertices], row.vertices);
  }
});

test('S22-01 Pack-1 host mounts the drawing plane at the truncated integer margin after ordinary browser resize', async () => {
  await inputBrowser(async (page, errors) => {
    for (const [width, height] of [[391, 845], [288, 600], [845, 391]]) {
      await page.setViewportSize({ width, height });
      const origin = await page.evaluate(async ({ width, height }) => {
        const { rop1DisplayGeometry } = await import('/src/platform/classic/rop1-display.js');
        const geometry = rop1DisplayGeometry(width, height);
        return { left: geometry.drawX, top: geometry.drawY };
      }, { width, height });
      await page.waitForFunction(({ left, top }) => {
        const r = document.getElementById('game').getBoundingClientRect();
        return Math.abs(r.left - left) < 0.02 && Math.abs(r.top - top) < 0.02;
      }, origin);
    }
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-display-nearest.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-display-nearest", async () => {
function nativeGeometry() {
  const result = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

// createTextures 0x68d48..0x68d90: flag0 -> 9728. Texture2D constructor
// 0x699fc yields 256x512 + these UVs; update 0x69e38..0x69e70 draws one strip.
// The oracle executes those constructor instructions; the comparison uses
// the SAME normally booted title frame through an independent GL replay.
test('S22-03 Pack-1 host presents the shipped title on the physical native nearest grid', async () => {
  const rows = nativeGeometry();
  await inputBrowser(async (page, errors) => {
    const cdp = await page.context().newCDPSession(page);
    for (const [width, height, dpr] of [[240, 400, 1], [390, 844, 1], [390, 844, 3], [391, 845, 1]]) {
      const native = rows.find(row => row.width === width * dpr && row.height === height * dpr);
      assert.equal(native.filterFlag, 0);
      assert.deepEqual(native.texture, [256, 512]);
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
      await page.waitForFunction(({ w, h }) => {
        const canvas = document.querySelector('[data-rop1-presentation="nearest"]');
        return canvas?.width === w && canvas?.height === h;
      }, { w: native.width, h: native.height }).catch(async error => {
        throw new Error(`${width}x${height} DPR${dpr}: ${JSON.stringify(await page.evaluate(() => ({
          inner: [innerWidth, innerHeight, devicePixelRatio],
          stage: document.querySelector('.stage').getBoundingClientRect().toJSON(),
          gl: [...document.querySelectorAll('[data-rop1-presentation]')].map(c => [c.width, c.height]),
        })))}; ${error.message}`);
      });
      const result = await page.evaluate(async native => {
        const visible = document.querySelector('[data-rop1-presentation="nearest"]');
        const source = globalThis.s22.fbImageData();
        const gl = visible.getContext('webgl');
        let allocations = 0, uploads = 0, draws = 0;
        const texImage = gl.texImage2D.bind(gl), texSubImage = gl.texSubImage2D.bind(gl), draw = gl.drawArrays.bind(gl);
        gl.texImage2D = (...args) => { allocations++; return texImage(...args); };
        gl.texSubImage2D = (...args) => { uploads++; return texSubImage(...args); };
        gl.drawArrays = (...args) => { draws++; return draw(...args); };
        const presented = globalThis.s22.present();
        gl.texImage2D = texImage;
        gl.texSubImage2D = texSubImage;
        gl.drawArrays = draw;
        const min = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER);
        const mag = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER);
        const actual = new Uint8Array(native.width * native.height * 4);
        gl.readPixels(0, 0, native.width, native.height, gl.RGBA, gl.UNSIGNED_BYTE, actual);
        const target = document.createElement('canvas');
        target.width = native.width;
        target.height = native.height;
        const reference = target.getContext('webgl', { alpha: false, antialias: false });
        const shader = (type, text) => {
          const value = reference.createShader(type);
          reference.shaderSource(value, text);
          reference.compileShader(value);
          if (!reference.getShaderParameter(value, reference.COMPILE_STATUS)) throw new Error(reference.getShaderInfoLog(value));
          return value;
        };
        const program = reference.createProgram();
        reference.attachShader(program, shader(reference.VERTEX_SHADER,
          'attribute vec2 p;attribute vec2 t;uniform mat4 m;varying highp vec2 uv;void main(){gl_Position=m*vec4(p,0.,1.);uv=t;}'));
        reference.attachShader(program, shader(reference.FRAGMENT_SHADER,
          'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
        reference.linkProgram(program);
        reference.useProgram(program);
        // S22-01: the port places the quad at the truncated integer margin
        // (row.drawX/drawY from the bridge FCVTZU), the same margin draw and
        // touch share. Build the oracle from native.vertices directly.
        const f = Math.fround, scale = Math.fround(native.scale);
        const drawX = f(native.drawX), drawY = f(native.drawY);
        const right = f(drawX + f(240 * scale)), top = f(native.height - drawY);
        const bottom = f(top - f(400 * scale));
        const vertices = [drawX, bottom, right, bottom, drawX, top, right, top];
        for (const [name, data] of [['p', vertices], ['t', native.uv]]) {
          reference.bindBuffer(reference.ARRAY_BUFFER, reference.createBuffer());
          reference.bufferData(reference.ARRAY_BUFFER, new Float32Array(data), reference.STATIC_DRAW);
          const attr = reference.getAttribLocation(program, name);
          reference.enableVertexAttribArray(attr);
          reference.vertexAttribPointer(attr, 2, reference.FLOAT, false, 0, 0);
        }
        reference.uniformMatrix4fv(reference.getUniformLocation(program, 'm'), false, new Float32Array([
          2 / native.width, 0, 0, 0, 0, 2 / native.height, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
        ]));
        reference.bindTexture(reference.TEXTURE_2D, reference.createTexture());
        reference.texParameteri(reference.TEXTURE_2D, reference.TEXTURE_MIN_FILTER, reference.NEAREST);
        reference.texParameteri(reference.TEXTURE_2D, reference.TEXTURE_MAG_FILTER, reference.NEAREST);
        reference.texParameteri(reference.TEXTURE_2D, reference.TEXTURE_WRAP_S, reference.CLAMP_TO_EDGE);
        reference.texParameteri(reference.TEXTURE_2D, reference.TEXTURE_WRAP_T, reference.CLAMP_TO_EDGE);
        reference.texImage2D(reference.TEXTURE_2D, 0, reference.RGBA, ...native.texture, 0, reference.RGBA, reference.UNSIGNED_BYTE, null);
        reference.texSubImage2D(reference.TEXTURE_2D, 0, 0, 0, reference.RGBA, reference.UNSIGNED_BYTE, source);
        reference.clearColor(0, 0, 0, 1);
        reference.clear(reference.COLOR_BUFFER_BIT);
        reference.drawArrays(reference.TRIANGLE_STRIP, 0, 4);
        const expected = new Uint8Array(actual.length);
        reference.readPixels(0, 0, native.width, native.height, reference.RGBA, reference.UNSIGNED_BYTE, expected);
        let differences = 0;
        for (let i = 0; i < actual.length; i += 4) {
          if (actual[i] !== expected[i] || actual[i + 1] !== expected[i + 1] || actual[i + 2] !== expected[i + 2]) differences++;
        }
        return { differences, presented, min, mag, allocations, uploads, draws, glError: gl.getError(), referenceError: reference.getError(),
          rect: visible.getBoundingClientRect().toJSON(), logical: [source.width, source.height] };
      }, native);
      assert.equal(result.presented, true, `${width}x${height} DPR${dpr}`);
      assert.equal(result.differences, 0, `${width}x${height} DPR${dpr}`);
      assert.equal(result.min, 9728);
      assert.equal(result.mag, 9728);
      assert.equal(result.allocations, 0, 'retain the existing 256x512 texture');
      assert.equal(result.uploads, 1, 'one LCD upload per presentation');
      assert.equal(result.draws, 1, 'one quad per presentation');
      assert.equal(result.glError, 0);
      assert.equal(result.referenceError, 0);
      assert.equal(result.rect.left, 0);
      assert.equal(result.rect.top, 0);
      assert.deepEqual(result.logical, [240, 400]);
    }
    assert.deepEqual(errors, []);
  });
});

test('S22-03 WebGL context loss exposes Canvas2D and restoration reuses the latest frame', async () => {
  await inputBrowser(async (page, errors) => {
    await page.evaluate(() => {
      const canvas = document.querySelector('[data-rop1-presentation="nearest"]');
      globalThis.s22LostExtension = canvas.getContext('webgl').getExtension('WEBGL_lose_context');
      globalThis.s22LostExtension.loseContext();
    });
    await page.waitForFunction(() => document.querySelector('[data-rop1-presentation="nearest"]').style.display === 'none');
    assert.equal(await page.evaluate(() => document.getElementById('game').getContext('2d') !== null), true);
    await page.evaluate(() => {
      globalThis.s22LostExtension.restoreContext();
    });
    await page.waitForFunction(() => document.querySelector('[data-rop1-presentation="nearest"]').style.display !== 'none');
    assert.deepEqual(errors, []);
  });
});

test('S22-03 the single physical presenter follows all seven minigame frame owners', async () => {
  await inputBrowser(async (page, errors) => {
    await startGame(page);
    await page.evaluate(() => {
      const gl = document.querySelector('[data-rop1-presentation="nearest"]').getContext('webgl');
      const upload = gl.texSubImage2D.bind(gl);
      globalThis.s22Uploads = 0;
      globalThis.s22LastUpload = null;
      gl.texSubImage2D = (...args) => {
        const arg = args.at(-1);
        globalThis.s22Uploads += 1;
        globalThis.s22LastUpload = {
          width: arg?.width ?? null,
          height: arg?.height ?? null,
          isConnected: arg instanceof HTMLCanvasElement
            ? arg.isConnected
            : (arg instanceof ImageData && arg.width === 240 && arg.height === 400),
        };
        return upload(...args);
      };
    });
    for (let id = 0; id < 7; id++) {
      await page.evaluate(id => { globalThis.s22PreviousUploads = globalThis.s22Uploads; globalThis.s22.mountMini(id); }, id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady
        && globalThis.s22.state().miniPresented
        && globalThis.s22Uploads > globalThis.s22PreviousUploads);
      const state = await page.evaluate(() => {
        const visible = document.querySelector('[data-rop1-presentation="nearest"]');
        return {
          count: document.querySelectorAll('[data-rop1-presentation="nearest"]').length,
          logical: [globalThis.s22LastUpload?.width, globalThis.s22LastUpload?.height],
          mounted: globalThis.s22.state().miniPresented === true
            && visible?.isConnected === true
            && globalThis.s22LastUpload?.isConnected === true,
        };
      });
      assert.deepEqual(state, { count: 1, logical: [240, 400], mounted: true }, `mini ${id}`);
    }
    assert.deepEqual(errors, []);
  });
});

test('S22-03 unavailable WebGL keeps the existing 240x400 Canvas2D path', async () => {
  await inputBrowser(async (page, errors) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl' ? null : get.call(this, kind, ...args);
      };
    });
    await page.reload();
    await page.waitForFunction(() => globalThis.s22?.state().screen === 'title');
    const state = await page.evaluate(() => {
      const source = document.getElementById('game');
      return { presented: globalThis.s22.present(), logical: [source.width, source.height],
        webgl: document.querySelector('[data-rop1-presentation="nearest"]') !== null };
    });
    assert.deepEqual(state, { presented: true, logical: [240, 400], webgl: false });
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-display-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-display-touch", async () => {
// FixedRenderGeometry.touchX DEX0x3c4f8: mul0x3c516, div0x3c522,
// sub0x3c528, div0x3c52e, float-to-int0x3c530, min/max clamps.
// touchY is the same sequence at0x3c548..0x3c594.
test('S22-V01 double-precision input keeps the exact HUD boundary', () => {
  const geometry = rop1DisplayGeometry(288, 600);
  const rect = { left: 0, top: 0, width: 288, height: 600 };
  const original = rop1DisplayPoint({ clientX: 132, clientY: 530 }, geometry, rect);
  // Approved ROP1-B87: the APK's float32 chain lands on 109 (APK HUD key 3);
  // the port's double input scale keeps the exact x=110 (HUD key 7).
  // S22-01: the shared margin is the truncated integer 59, so (530-59)/1.2
  // lands on y=392 (HUD key 7 spans it either way).
  // Approved ROP1-B145 (S19-01): strict upper bounds give HUD key 3 x89..108 and make x109 a consumed gap.
  assert.deepEqual(original, { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(original.x, original.y).key, '7');
  assert.deepEqual(hitTestHudBottom(109, 391), { consumed: true });
  assert.equal(hitTestHudBottom(108, 391).key, '3');
  assert.equal(rop1DisplayPoint({ clientX: 6, clientY: 530 }, geometry, rect).x, 5);
});

// A plain double scale/margin quotient lands one ulp under these integers.
// GameFrame_checkTouchPoint 0x3c894 maps x110 to ASCII '7' and x109 to '3'.
test('S22-V01 exact rational input keeps HUD boundaries that double truncation misses', () => {
  const wide = rop1DisplayGeometry(1920, 1080);
  const widePoint = rop1DisplayPoint({ clientX: 933, clientY: 1050 }, wide,
    { left: 0, top: 0, width: 1920, height: 1080 });
  assert.equal(widePoint.x, 110);
  assert.equal(hitTestHudBottom(widePoint.x, widePoint.y).key, '7');
  const hidpi = rop1DisplayGeometry(3840, 2160);
  const hidpiPoint = rop1DisplayPoint({ clientX: 933, clientY: 1050 }, hidpi,
    { left: 0, top: 0, width: 1920, height: 1080 }, 2);
  assert.equal(hidpiPoint.x, 110);
  assert.equal(hitTestHudBottom(hidpiPoint.x, hidpiPoint.y).key, '7');
  assert.equal(rop1DisplayPoint({ clientX: 1866, clientY: 2100 }, hidpi,
    { left: 0, top: 0, width: 3840, height: 2160 }).x, 110);
  const phone = rop1DisplayGeometry(391, 845);
  const rect = { left: 0, top: 0, width: 391, height: 845 };
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 227 }, phone, rect).y, 80);
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 618 }, phone, rect).y, 320);
  // 320x480 has no letterbox: the float32 marginY is -1.5e-5 and B85 clamps
  // the drawn origin to 0, so the exact y=5 boundary must not move.
  const box = rop1DisplayGeometry(320, 480);
  assert.equal(rop1DisplayPoint({ clientX: 200, clientY: 6 }, box,
    { left: 0, top: 0, width: 320, height: 480 }).y, 5);
});

// FixedRenderGeometry.touchX/touchY DEX0x3c516..0x3c580 receives the
// physical View point. Chromium reports devicePixelRatio 1.2999999523162842
// for an exact 1.3 display, while the measured 240x400 CSS plane holds the
// rounded 312x520 View: the plane's exact 312/240 ratio must drive the
// projection, not the float DPR. GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc
// tests [halfW-10,halfW+10]=[110,130] first; 0x3c8d8 dispatches key 55 ('7').
test('S22-V01 fractional DPR keeps the exact HUD character boundary', () => {
  const geometry = rop1DisplayGeometry(312, 520);
  const rect = { left: 0, top: 0, width: 240, height: 400 };
  const dpr = 1.2999999523162842;
  assert.deepEqual(rop1DisplayPoint({ clientX: 110, clientY: 392 }, geometry, rect, dpr), { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(110, 392).key, '7');
  assert.deepEqual(rop1DisplayPoint({ clientX: 109.5, clientY: 392 }, geometry, rect, dpr), { x: 109, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 130, clientY: 392 }, geometry, rect, dpr), { x: 130, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 130.5, clientY: 392 }, geometry, rect, dpr), { x: 130, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 131, clientY: 392 }, geometry, rect, dpr), { x: 131, y: 392 });
  assert.equal(hitTestHudBottom(131, 392).key, '9');
  // 360x640 stage: the 360x600 plane starts at CSS y=20 inside the 468x832 View.
  const phone = rop1DisplayGeometry(468, 832);
  const stage = { left: 0, top: 0, width: 360, height: 640 };
  assert.deepEqual(rop1DisplayPoint({ clientX: 165, clientY: 608 }, phone, stage, dpr), { x: 110, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 165.5, clientY: 608 }, phone, stage, dpr), { x: 110, y: 392 });
  assert.deepEqual(rop1DisplayPoint({ clientX: 164.5, clientY: 608 }, phone, stage, dpr), { x: 109, y: 392 });
});

// FixedRenderGeometry constructor DEX0x3c62c derives width/240 from the real
// 511x1170 View that a 393x900 CSS content box at Chromium DPR 1.2999999523162842
// produces. touchX 0x3c508..0x3c530 then maps the physical 234.2083282470703
// to 110; GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc gives the inclusive
// [110,130] interval to 0x3c8d8, key 55 ('7'), before the 89..109 item cycle.
// The width/rect.width factor belongs in the same quotient as the logical map.
test('S22-V01 393x900 fractional DPR carries the content factor through one rational', () => {
  const geometry = rop1DisplayGeometry(511, 1170);
  const rect = { left: 0, top: 0, width: 393, height: 900 };
  const dpr = 1.2999999523162842;
  const at = (clientX, clientY) => rop1DisplayPoint({ clientX, clientY }, geometry, rect, dpr);
  // CSS 180.125 = 393 * 110/240 is the visible character boundary; 765.26328125
  // is 900 * 392.5/400 and the DEX truncates the same y to 392.
  assert.deepEqual(at(180.125, 765.26328125), { x: 110, y: 392 });
  assert.equal(hitTestHudBottom(110, 392).key, '7');
  assert.deepEqual(at(179.30625, 765.26328125), { x: 109, y: 392 });
  // Approved ROP1-B145 (S19-01): strict upper bounds make x=109 a consumed gap after HUD key 3 (x89..108).
  assert.deepEqual(hitTestHudBottom(109, 392), { consumed: true });
  assert.equal(hitTestHudBottom(108, 392).key, '3');
  assert.deepEqual(at(180.141375, 765.26328125), { x: 110, y: 392 });
  // The right edge of the same interval: 130 at CSS 212.875, 131 at 214.5125.
  assert.deepEqual(at(212.87, 765.26328125), { x: 129, y: 392 });
  assert.deepEqual(at(212.875, 765.26328125), { x: 130, y: 392 });
  assert.deepEqual(at(214.5125, 765.26328125), { x: 131, y: 392 });
  assert.equal(hitTestHudBottom(131, 392).key, '9');
});

test('S22-V01 touch projection follows the DEX cases except the improved float boundaries and the S22-01 margin', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  // Approved ROP1-B87: these inputs sit on an exact HUD boundary where the
  // APK's per-operation float32 rounding moves the result by one pixel. The
  // port keeps the exact double result instead. S22-01: at 391x845 and
  // 288x600 the shared margin is the truncated integer (96 / 59), so y
  // moves one logical pixel up from the DEX float-margin result
  // (266 vs 265, 392 vs 391); sizes with integer margins still follow DEX.
  const corrected = new Map([
    ['288x600|6,530|288,600', { x: 5, y: 392 }],
    ['288x600|12,530|288,600', { x: 10, y: 392 }],
    ['288x600|24,530|288,600', { x: 20, y: 392 }],
    ['288x600|42,530|288,600', { x: 35, y: 392 }],
    ['288x600|48,530|288,600', { x: 40, y: 392 }],
    ['288x600|54,530|288,600', { x: 45, y: 392 }],
    ['288x600|78,530|288,600', { x: 65, y: 392 }],
    ['288x600|84,530|288,600', { x: 70, y: 392 }],
    ['288x600|132,530|288,600', { x: 110, y: 392 }],
    ['288x600|131.999999,530.00001|288,600', { x: 109, y: 392 }],
    ['288x600|66,265|144,300', { x: 110, y: 392 }],
    ['391x845|6,530|391,845', { x: 3, y: 266 }],
    ['391x845|12,530|391,845', { x: 7, y: 266 }],
    ['391x845|24,530|391,845', { x: 14, y: 266 }],
    ['391x845|42,530|391,845', { x: 25, y: 266 }],
    ['391x845|48,530|391,845', { x: 29, y: 266 }],
    ['391x845|54,530|391,845', { x: 33, y: 266 }],
    ['391x845|78,530|391,845', { x: 47, y: 266 }],
    ['391x845|84,530|391,845', { x: 51, y: 266 }],
    ['391x845|132,530|391,845', { x: 81, y: 266 }],
    ['391x845|131.999999,530.00001|391,845', { x: 81, y: 266 }],
    ['240x400|131.999999,530.00001|240,400', { x: 131, y: 399 }],
  ]);
  for (const row of JSON.parse(child.stdout)) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    for (const { point, view, expected } of row.touchCases) {
      const want = corrected.get(`${row.width}x${row.height}|${point}|${view}`) ?? { x: expected[0], y: expected[1] };
      for (const dpr of [1, 1.25, 2, 3]) {
        const rect = { left: 10, top: 20, width: view[0] / dpr, height: view[1] / dpr };
        const actual = rop1DisplayPoint({ clientX: 10 + point[0] / dpr, clientY: 20 + point[1] / dpr }, geometry, rect, dpr);
        assert.deepEqual(actual, want, `${row.width}x${row.height} ${point} DPR${dpr}`);
      }
    }
    // GameFrame_checkTouchPoint0x3c894..0x3c960 actually emits ASCII3/7;
    // MainFrame_isPointInLine0x4db1c uses inclusive endpoints.
    if (row.width === 288) assert.deepEqual(row.hudKeys, [[51], [55]]);
  }
});

test('S22-V01 Pack-1 host uses the adapter for ordinary real browser points', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    // S22-01: the frame is anchored at the truncated integer draw margin
    // (59 physical px), quantized to the browser layout grid.
    await page.waitForFunction(() => Math.abs(globalThis.document.getElementById('game').getBoundingClientRect().top
      - 59) < 0.02);
    const points = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const source = { ports: { gamePack: { id: 1 } }, dom: { canvas: globalThis.document.getElementById('game') } };
      return [eventLogicalPoint({ clientX: 132, clientY: 530 }, source), eventLogicalPoint({ clientX: 6, clientY: 530 }, source)];
    });
    assert.deepEqual(points, [{ x: 110, y: 392 }, { x: 5, y: 392 }]);
    assert.deepEqual(errors, []);
  });
});

test('S22-V01 wall and shared minigame pointer owners use the same physical adapter', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (let id = 0; id < 7; id++) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => {
        const st = globalThis.s22.state();
        return st.miniReady && st.miniPresented && !st.busy;
      });
      await page.evaluate(() => {
        const active = [...globalThis.document.querySelectorAll('canvas')].find(c => c.id !== 'game'
          && c.rop1DisplayPoint && c.isConnected && c.getBoundingClientRect().width > 0);
        if (!active) throw new Error('mounted physical minigame input owner missing');
        const point = active.rop1DisplayPoint;
        globalThis.s22TouchCalls = [];
        active.rop1DisplayPoint = event => {
          const p = point(event);
          globalThis.s22TouchCalls.push(p);
          return p;
        };
      });
      await page.mouse.click(6, 530);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      assert.deepEqual(await page.evaluate(() => globalThis.s22TouchCalls), [{ x: 5, y: 392 }], `mini ${id}`);
    }
    assert.deepEqual(errors, []);
  });
});

// GameSurface.onTouchEvent DEX0x3c992/0x3c9aa calls touchX/Y even in
// letterbox margins. GameFrame_checkTouchPoint 0x3c894..0x3c960 maps the
// APK float32 result (109,399) to ASCII51; the corrected double input is
// (110,399), which GameFrame_checkTouchPoint maps to ASCII55.
test('S22-V01 real room margin clicks use the corrected double projection before HUD dispatch', async () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const native = JSON.parse(child.stdout).find(row => row.width === 288);
  assert.deepEqual(native.marginCases.map(row => row.expected), [[109, 399], [109, 0]]);
  // Approved ROP1-B87: the same margin clicks project to the exact x=110.
  assert.deepEqual(native.marginHudKeys, [[51], [55]]);
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    const visited = new Set();
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => {
        const { mapId, status, wait } = globalThis.s22.room();
        return { mapId, status, wait };
      });
      visited.add(state.mapId);
      if (state.mapId === 0 && state.status === 'done' && state.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.ok(visited.has(105) && visited.has(106) && visited.has(0));
    assert.equal(await page.evaluate(() => globalThis.s22.room().wait), null);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    for (const { point: [x, y], expected } of native.marginCases) {
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      await page.mouse.click(x, y);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const { routed, routedFrame } = await page.evaluate(() => ({
        routed: globalThis.s22RoomPoints.splice(0),
        routedFrame: globalThis.s22.state().frame,
      }));
      assert.deepEqual(routed, [{ x: 110, y: expected[1] }]);
      await page.waitForFunction(before => {
        const st = globalThis.s22.state();
        const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
        return advanced >= 2 && !st.busy;
      }, routedFrame);
      // Approved ROP1-B87: x=110 is the exact character-tab boundary, so the
      // bottom margin now opens the notebook (the APK's x=109 hit HUD key 3).
      // The top margin lands on y=0, outside every HUD row.
      const opensNotebook = expected[1] === 399;
      assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), opensNotebook);
      if (opensNotebook) {
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
        const closeFrame = await page.evaluate(() => globalThis.s22.state().frame);
        await page.waitForFunction(before => {
          const st = globalThis.s22.state();
          const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
          return advanced >= 2 && !st.busy;
        }, closeFrame);
      }
    }
    assert.deepEqual(errors, []);
  });
});

test('S22-V01 both real margins reach each active mini with the DEX point', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (const [y, expectedY] of [[590, 399], [10, 0]]) {
      for (let id = 0; id < 7; id++) {
        await page.evaluate(id => globalThis.s22.mountMini(id), id);
        await page.waitForFunction(() => {
          const st = globalThis.s22.state();
          return st.miniReady && st.miniPresented && !st.busy;
        });
        await page.evaluate(() => globalThis.s22.observeMiniPoints());
        await page.mouse.click(132, y);
        await page.waitForFunction(() => !globalThis.s22.state().busy);
        assert.deepEqual(await page.evaluate(() => globalThis.s22MiniPoints), [{ x: 110, y: expectedY }], `mini ${id}, margin ${y}`);
      }
    }
    assert.deepEqual(errors, []);
  });
});

// FixedRenderGeometry.touchX/touchY DEX 0x3c4f8 and Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent 0x65380:
// onHandleEvent 0x56964 receives DEX-projected coordinates with float margins for every pointer event,
// including taps delivered before the first minigame frame presents.
test('S22-01 minigame frame canvas gets DEX adapter at mount and maps pre-present taps', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    await startGame(page);
    for (let id = 0; id < 7; id++) {
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const result = await page.evaluate(async (id) => {
        const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
        const paintPromise = globalThis.s22.mountMini(id);
        if (paintPromise) await paintPromise;
        await Promise.resolve();
        const canvas = globalThis.document.querySelector('#panel-minigame canvas');
        const hasAdapter = typeof canvas?.rop1DisplayPoint === 'function';
        const ev = new globalThis.PointerEvent('pointerdown', { clientX: 132, clientY: 590 });
        const surface = canvas ?? globalThis.document.getElementById('game');
        const logical = eventLogicalPoint(ev, { ports: { gamePack: { id: 1 } }, dom: { canvas: surface } });
        globalThis.s22.observeMiniPoints();
        return { id, hasAdapter, logical, guestPoint: ev.rop1GuestPoint };
      }, id);
      assert.equal(result.hasAdapter, true, `mini ${id} adapter at mount`);
      assert.deepEqual(result.logical, { x: 110, y: 399 }, `mini ${id} logical point`);
      assert.deepEqual(result.guestPoint, { x: 110, y: 399 }, `mini ${id} guest point`);
      await page.mouse.click(132, 590);
      await page.waitForFunction(() => !globalThis.s22.state().busy);
      const points = await page.evaluate(() => globalThis.s22MiniPoints ?? []);
      assert.deepEqual(points, [{ x: 110, y: 399 }], `mini ${id} real click before first present`);
    }
    assert.deepEqual(errors, []);
  });
});

// GameSurface.onTouchEvent (DEX code_item 0x3c878 pc 0x2e..0x32, 0x72..0x7c, 0x92..0xa4)
// and nativeTouchHandleEvent (0x65380) / MiniGame_checkTouchPoint (0x53064):
// while a pack-1 callback holds the busy frame (e.g. room BGM prepare on load),
// an untracked pointermove returns before touchX/touchY, the active minigame's
// physical adapter projects DOWN once per click, and a queued letterbox margin
// click still reaches mg.view.pointerDown when the busy frame drains.
test('FLK-02 busy-frame physical click calls active mini adapter once and delivers margin point', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 288, height: 600 });
    let releaseAudio;
    const audioGate = new Promise(resolve => { releaseAudio = resolve; });
    let heldAudio = 0;
    await page.route('http://s22.test/assets/audio/**', async route => {
      heldAudio++;
      await audioGate;
      await route.fallback();
    });
    let inFrameCalls;
    let marginCalls;
    try {
      await startGame(page, { waitIdle: false });
      await page.waitForFunction(() => globalThis.s22.state().screen === 'game' && globalThis.s22.state().busy);
      assert.ok(heldAudio > 0, 'room BGM prepare holds the real pack-1 frame callback busy');
      await page.evaluate(() => globalThis.s22.mountMini(0));
      await page.waitForFunction(() => {
        const st = globalThis.s22.state();
        return st.miniReady && st.miniPresented && st.busy;
      });
      await page.evaluate(() => {
        const active = [...globalThis.document.querySelectorAll('canvas')].find(c => c.id !== 'game'
          && c.rop1DisplayPoint && c.isConnected && c.getBoundingClientRect().width > 0);
        if (!active) throw new Error('mounted physical minigame input owner missing');
        const point = active.rop1DisplayPoint;
        globalThis.s22TouchCalls = [];
        active.rop1DisplayPoint = event => {
          const p = point(event);
          globalThis.s22TouchCalls.push(p);
          return p;
        };
        globalThis.s22.observeMiniPoints();
      });
      await page.mouse.click(6, 530);
      inFrameCalls = await page.evaluate(() => globalThis.s22TouchCalls.splice(0));
      await page.mouse.click(132, 590);
      marginCalls = await page.evaluate(() => globalThis.s22TouchCalls.splice(0));
    } finally {
      releaseAudio();
    }
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    const miniPoints = await page.evaluate(() => globalThis.s22MiniPoints);
    assert.deepEqual(
      { inFrameCalls, marginCalls, miniPoints },
      {
        inFrameCalls: [{ x: 5, y: 392 }],
        marginCalls: [{ x: 110, y: 399 }],
        miniPoints: [{ x: 110, y: 399 }],
      },
      'busy-frame clicks call active mini adapter once on DOWN and deliver margin point on drain',
    );
    assert.deepEqual(errors, []);
  });
});


// Real Chromium at deviceScaleFactor 1.3 reports devicePixelRatio
// 1.2999999523162842. The measured 240x400 CSS presentation holds the rounded
// 312x520 physical View, so GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc must
// receive the exact boundary (110,392) and 0x3c8d8 dispatches key 55 ('7').
// The 360x640 stage puts the same 360x600 plane at CSS y=20: (165,608).
test('S22-V01 fractional DPR real clicks keep the exact character HUD boundary', async () => {
  await inputBrowser(async (page, errors) => {
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const rect = globalThis.document.getElementById('game').getBoundingClientRect();
      const source = { ports: { gamePack: { id: 1 } }, dom: { canvas: globalThis.document.getElementById('game') } };
      return {
        dpr: globalThis.devicePixelRatio,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        points: [109.5, 110, 130, 130.5, 131].map(x => ({ at: x,
          point: eventLogicalPoint({ clientX: rect.left + x, clientY: rect.top + 392 }, source) })),
      };
    });
    assert.ok(Math.abs(measured.dpr - 1.3) < 0.001, `devicePixelRatio ${measured.dpr}`);
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 240, height: 400 });
    assert.deepEqual(measured.points, [
      { at: 109.5, point: { x: 109, y: 392 } },
      { at: 110, point: { x: 110, y: 392 } },
      { at: 130, point: { x: 130, y: 392 } },
      { at: 130.5, point: { x: 130, y: 392 } },
      { at: 131, point: { x: 131, y: 392 } },
    ]);
    await startGame(page);
    const visited = new Set();
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => {
        const { mapId, status, wait } = globalThis.s22.room();
        return { mapId, status, wait };
      });
      visited.add(state.mapId);
      if (state.mapId === 0 && state.status === 'done' && state.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.ok(visited.has(105) && visited.has(106) && visited.has(0));
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    await page.mouse.click(110, 392);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    const first = await page.evaluate(() => ({
      routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
    }));
    assert.ok(first.routed.length >= 1);
    assert.ok(first.routed.every(p => p.x === 110 && p.y === 392), JSON.stringify(first.routed));
    await page.waitForFunction(before => {
      const st = globalThis.s22.state();
      const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
      return advanced >= 2 && !st.busy;
    }, first.frame);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.waitForFunction(() => globalThis.innerWidth === 360 && globalThis.innerHeight === 640);
    await page.waitForFunction(() => {
      const rect = globalThis.document.getElementById('game').getBoundingClientRect();
      // S22-01 review: fused bridge drawY at 468x832 is 25 (DEX float 26), so
      // the 360x600 plane sits at 25/1.3 = 19.2307.
      return Math.abs(rect.left) < 0.02 && Math.abs(rect.top - 19.230769230769232) < 0.02
        && Math.abs(rect.width - 360) < 0.02 && Math.abs(rect.height - 600) < 0.02;
    });
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    await page.mouse.click(165, 608);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    const second = await page.evaluate(() => ({
      routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
    }));
    assert.ok(second.routed.length >= 1);
    assert.ok(second.routed.every(p => p.x === 110 && p.y === 392), JSON.stringify(second.routed));
    await page.waitForFunction(before => {
      const st = globalThis.s22.state();
      const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
      return advanced >= 2 && !st.busy;
    }, second.frame);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.3, viewport: { width: 240, height: 400 } });
});

// Same Chromium fractional-DPR rule at the real 393x900 phone viewport: the
// nearest presenter covers the 393x900 content box with a 511x1170 buffer, so
// FixedRenderGeometry.touchX 0x3c508..0x3c530 gets physical 234.2083282470703
// for CSS 180.125 and GameFrame_checkTouchPoint 0x3c7c8..0x3c7dc dispatches
// key 55 ('7'). The 109 neighbour stays in the item-cycle zone.
test('S22-V01 393x900 fractional DPR real room click keeps the exact character boundary', async () => {
  await inputBrowser(async (page, errors) => {
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const plane = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const rect = plane.getBoundingClientRect();
      // The visible 240x400 plane lives inside the 393x900 content box; the
      // DOWN-time point is projected from the content box the adapter stores.
      const game = globalThis.document.getElementById('game').getBoundingClientRect();
      const source = { ports: { gamePack: { id: 1 } }, dom: { canvas: globalThis.document.getElementById('game') } };
      const y = game.top + game.height * 392.5 / 400;
      return {
        dpr: globalThis.devicePixelRatio,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        buffer: [plane.width, plane.height],
        css: { boundary: game.left + game.width * 110 / 240, left: game.left + game.width * 109.5 / 240,
          inside: game.left + game.width * 110.01 / 240, y },
        points: [109.5, 110, 110.01].map(x =>
          eventLogicalPoint({ clientX: game.left + game.width * x / 240, clientY: y }, source)),
      };
    });
    assert.ok(Math.abs(measured.dpr - 1.3) < 0.001, `devicePixelRatio ${measured.dpr}`);
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 393, height: 900 });
    assert.deepEqual(measured.buffer, [511, 1170]);
    assert.deepEqual(measured.points, [{ x: 109, y: 392 }, { x: 110, y: 392 }, { x: 110, y: 392 }]);
    await startGame(page);
    const visited = new Set();
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => {
        const { mapId, status, wait } = globalThis.s22.room();
        return { mapId, status, wait };
      });
      visited.add(state.mapId);
      if (state.mapId === 0 && state.status === 'done' && state.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.ok(visited.has(105) && visited.has(106) && visited.has(0));
    await page.waitForFunction(() => !globalThis.s22.state().busy);
    await page.evaluate(() => globalThis.s22.observeRoomPoints());
    const clickAt = async (x, y) => {
      await page.mouse.click(x, y);
      await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
      const click = await page.evaluate(() => ({
        routed: globalThis.s22RoomPoints.splice(0), frame: globalThis.s22.state().frame,
      }));
      await page.waitForFunction(before => {
        const st = globalThis.s22.state();
        const advanced = st.frame >= before ? st.frame - before : (1002 - before) + st.frame;
        return advanced >= 2 && !st.busy;
      }, click.frame);
      return click.routed;
    };
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    // The exact boundary opens the character notebook.
    assert.deepEqual(await clickAt(measured.css.boundary, measured.css.y), [{ x: 110, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s22.notebookOpen() && !globalThis.s22.state().busy);
    // The left neighbour is the item cycle and leaves the notebook closed.
    assert.deepEqual(await clickAt(measured.css.left, measured.css.y), [{ x: 109, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), false);
    assert.deepEqual(await clickAt(measured.css.inside, measured.css.y), [{ x: 110, y: 392 }]);
    assert.equal(await page.evaluate(() => globalThis.s22.notebookOpen()), true);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.3, viewport: { width: 393, height: 900 } });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-l11-integration.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-l11-integration", async () => {
// nativeLoop 0x65354..0x65374 and nativeTouchHandleEvent 0x653a8..0x653c8
// share the mutex. MenuFrame/GMenuFrame/ItemMenu PointXY callbacks latch
// through MainFrame_setTouchPoint 0x4df1c..0x4df34, after that frame finishes.
test('INT-11: title, reference and inventory presses share the busy frame FIFO; shell input stays live', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => {
    window.deliveries = [];
    const canvas = document.getElementById('game');
    canvas.addEventListener('pointerdown', event => window.deliveries.push(['point', event.clientX]));
    document.addEventListener('keydown', event => window.deliveries.push(['key', event.key, event.repeat]));
    for (const id of ['title-layer', 'native-menu-layer', 'secondary-menu-layer']) {
      const layer = document.createElement('div'); layer.id = id;
      const button = document.createElement('button'); layer.append(button); document.body.append(layer);
      button.addEventListener('pointerdown', () => window.deliveries.push(['early', id]));
    }
    window.beginFrame();
    for (const [index, id] of ['title-layer', 'native-menu-layer', 'secondary-menu-layer'].entries()) {
      document.querySelector(`#${id} button`).dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: index + 2, button: 0, clientX: 10 + index,
      }));
      document.body.dispatchEvent(new KeyboardEvent('keydown', {
        bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', repeat: true,
      }));
    }
  });
  assert.deepEqual(await page.evaluate(() => window.deliveries), []);
  await page.locator('#sound').focus(); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.effects.filter(value => value === 'sound').length), 1);
  await page.evaluate(() => window.finishFrame());
  assert.deepEqual(await page.evaluate(() => window.deliveries), [
    ['key', 'Enter', false],
    ['point', 10], ['key', 'Enter', true], ['point', 11], ['key', 'Enter', true],
    ['point', 12], ['key', 'Enter', true],
  ]);
});

// onHandleEvent 0x5698c forwards repeated DOWNs; GameOver_StepKeyPress
// 0x3de80..0x3de88 ignores the key code. MainActivity.dispatchKeyEvent
// 0x3d574 queues only keys whose toWipiKey 0x3d634 is nonzero, so the
// phone keys (#, 1, Escape) still wait for the completed frame while an
// unmapped browser key (?) never reaches the owner.
test('INT-11: unmapped credits keys are dropped; mapped repeats wait for the same completed frame', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: `
    window.l11 = { delivered: [], begin() {
      screen = 'game'; paused = false; halt = null;
      session = { gamePack: GAME_PACK, wait: 'credits' };
      lastSnap = { wait: 'credits' };
      terminalCredits = { sessionRef: session, ready: true, failed: false, retainedPlan: null,
        controller: { pressKey: () => window.l11.delivered.push(window.l11.key) } };
      document.addEventListener('keydown', event => { window.l11.key = event.key; }, true);
      this.owner = pack1FrameDelivery.begin();
    }, finish() { pack1FrameDelivery.finish(this.owner); } };
  ` });
  t.after(() => h.releaseBoot());
  await h.page.evaluate(() => {
    window.l11.begin();
    for (const key of ['#', '?', '1', 'Escape']) document.body.dispatchEvent(new KeyboardEvent('keydown', {
      bubbles: true, cancelable: true, key, code: key === '1' ? 'Digit1' : key, repeat: true,
    }));
  });
  assert.deepEqual(await h.page.evaluate(() => window.l11.delivered), []);
  await h.page.evaluate(() => window.l11.finish());
  assert.deepEqual(await h.page.evaluate(() => window.l11.delivered), ['#', '1', 'Escape']);
  assert.deepEqual(h.errors, []);
});

// timerCB 0x5687c samples callback start separately from timerLoop's poll;
// AfterPaint 0x56780..0x567d0 computes the delay, SetTimer 0x62104/0x62128
// samples its arm time, and only then can the mutex admit queued input.
test('INT-11: deferred input observes the completed reservation with all S18 clock samples', async () => {
  const native = nativeS18('callback_start');
  const h = frameHost(), busy = createBusyFrame(), delivered = [];
  let finish;
  h.c.pack1FrameDelivery = busy;
  h.c.drawTitle = () => new Promise(resolve => { finish = resolve; });
  h.poll(123, 100050, [100050, 100051]);
  busy.input('key', () => delivered.push(h.c.frameLoop.nativeTimer.deadline));
  assert.deepEqual(delivered, []);
  h.time.samples = [100055, 100055];
  finish('painted'); await settle();
  assert.deepEqual(h.time.reads, [100050, ...native.reads]);
  assert.deepEqual(delivered, [native.deadline]);
  assert.equal(busy.busy, false);
});

// Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 freed BGM
// before resource IO and CheckPlayBGM 0x568c8/0x5ca88 restarted it from 0:00
// for IDs 0/2 in the APK; pack 1 preserves a live room clip uninterrupted
// through S21 resource loading and subsequent checker ticks.
for (const id of [0, 2]) test(`INT-11: mini${id} retains S16 music ownership through S21 resource loading`, async t => {
  const h = await miniHost(t, id), c = h.c, events = [], players = [];
  // `h.c` is the genuine modular Pack-1 host context: the installed audio lane
  // already owns createAudioOwner/createAudioGuard and the native effect
  // constants, so the extraction fixture is no longer needed here.
  c.bgmEnabled = true;
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: true, createPlayer(src) {
    events.push(['load', src]);
    const el = { src, readyState: 4, currentTime: 0,
      play() { events.push(['play', src]); return Promise.resolve(); },
      pause() { events.push(['stop', src]); }, removeAttribute() {}, load() {},
    };
    players.push(el);
    return el;
  } });
  // The minigame lane resolves the shared owner through the runtime handle
  // first (installed by the audio lane), so point that cell at the test owner.
  c.runtime.audioOwner = c.audioOwner;
  c.audioOwner.startBgm('bgm:3', 'retained.ogg'); await settle();
  players[0].currentTime = 18.5;
  c.ensureTrack = key => { if (key) c.audioOwner.startBgm(key, 'retained.ogg', { nativeRoom: true }); };
  const loading = c.mountMinigame(id);
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(events.filter(([kind]) => kind === 'stop').length, 0);
  assert.equal(events.filter(([kind]) => kind === 'load').length, 1);
  await h.release();
  await new Promise(resolve => setImmediate(resolve));
  const text = node => [node.textContent ?? '', ...(node.children ?? []).map(text)].join(' ');
  assert.equal(c.mg.controller.ready, true, text(h.container));
  await loading;
  assert.equal(c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(events.filter(([kind]) => kind === 'load').length, 1, 'live room clip is not reloaded');
  assert.equal(events.filter(([kind]) => kind === 'stop').length, 0, 'live room clip is not stopped');
  c.audioOwner.serviceNativeBgm();
  c.audioOwner.serviceNativeBgm(); await settle();
  assert.equal(events.filter(([kind]) => kind === 'play').length, 1);
  assert.equal(players.length, 1);
  assert.equal(players[0].currentTime, 18.5);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-l14-acquisition-busy.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-l14-acquisition-busy", async () => {
// nativeTouchHandleEvent0x653a8 locks the same mutex held by
// nativeLoop0x65354..0x65374, before onHandleEvent0x56964 dispatches
// DOWN19 to the PointXY owner. The acquisition frame's transparent DOM
// button must wait just like its canvas. DEX0x3c992/0x3c9aa/0x3c9d0
// captures the projected integer before waiting, including after resize.
test('INT-15: a busy acquisition DOWN queues the adapter point while shell clicks stay live', async t => {
  const page = await frameBrowser(t);
  await page.evaluate(() => {
    const layer = globalThis.document.createElement('section');
    layer.id = 'acquire-layer';
    const button = globalThis.document.createElement('button');
    button.textContent = 'acquisition';
    button.addEventListener('pointerdown', () => globalThis.effects.push('unqueued acquisition'));
    layer.append(button);
    globalThis.document.body.append(layer);
    const canvas = globalThis.document.querySelector('#game');
    globalThis.acquisitionPoints = [];
    globalThis.adapterCalls = 0;
    canvas.rop1DisplayPoint = () => { globalThis.adapterCalls++; return { x: 200, y: 367 }; };
    canvas.addEventListener('pointerdown', event => globalThis.acquisitionPoints.push(event.rop1GuestPoint));
    globalThis.beginFrame();
  });
  await page.locator('#acquire-layer button').dispatchEvent('pointerdown', {
    clientX: 328, clientY: 711, pointerId: 7, pointerType: 'touch', button: 0,
  });
  assert.deepEqual(await page.evaluate(() => globalThis.effects), []);
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), []);
  assert.equal(await page.evaluate(() => globalThis.adapterCalls), 1);
  await page.locator('#sound').click();
  assert.deepEqual(await page.evaluate(() => globalThis.effects), ['sound']);
  await page.evaluate(() => {
    globalThis.document.querySelector('#game').rop1DisplayPoint = () => { throw Error('must retain DOWN point'); };
    globalThis.finishFrame();
  });
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), [{ x: 200, y: 367 }]);
  assert.deepEqual(await page.evaluate(() => globalThis.effects), ['sound', 'pointerdown']);
  await page.locator('#acquire-layer button').dispatchEvent('click', { detail: 1, pointerId: 7 });
  assert.deepEqual(await page.evaluate(() => globalThis.acquisitionPoints), [{ x: 200, y: 367 }]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-menu-display-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-menu-display-projection", async () => {
// S08-R3-04: DEX constructor 0x3c62c and touchY 0x3c566..0x3c580
// retain marginY=295.5. ARM64 display-fit 0x1a9ec0 truncates drawY=295.
// OptionMenu_checkTouchPoint 0x5a86c subtracts 2 from baseY 120/154;
// MainFrame_checkPointSelectList 0x4dd74 tests inclusive row y118/152.
test('S08-R3-04: actual APK float projection leaves both first option rows untouched', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-menu-projection-native.py'], {
    cwd: new URL('..', __TESTS_URL), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const rows = JSON.parse(child.stdout);
  assert.deepEqual(rows.map(row => row.point), [[81, 117], [81, 151]]);
  for (const row of rows) {
    assert.equal(row.display.drawY, 295);
    assert.deepEqual(row.options, { keys: [], selection: 0 });
    assert.deepEqual(row.inside, { keys: [-4], selection: 0 });
    const geometry = rop1DisplayGeometry(...row.view);
    assert.equal(geometry.marginY, 295.5);
    const stage = { rop1DisplayPoint: event => rop1DisplayPoint(event, geometry,
      { left: 0, top: 0, width: 393, height: 852 }, 3) };
    const event = { clientX: row.physical[0] / 3, clientY: row.physical[1] / 3, pointerType: 'touch' };
    // S22-01: the port projects from the truncated integer margin 295, so
    // physical y875/1042 land on y118/152 (the APK float margin gives the
    // native y117/151 pinned in row.point above).
    const want = row.point[1] === 117 ? { x: 81, y: 118 } : { x: 81, y: 152 };
    assert.deepEqual(logicalPointForEvent(event, stage), want);
  }
});

test('S08-R3-04: every secondary hit button sends the projected point to its owner', () => {
  const states = [
    [mountCharacterList, { kind: 'char-list', rows: [{ row: 0, name: 'row 0' }], selectedIndex: 0, page: 0 }],
    [mountKeywordMenu, { kind: 'keyword-menu', enabledIds: [0], category: 0, page: 0, selectedIndex: 0 }],
    [mountOptionsMenu, createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0] })],
    [mountQuitMenu, { kind: 'quit-menu', rows: [{ index: 0, textId: 0, zone: { x: 60, y: 120, w: 50, h: 18 } }], selectedIndex: 0 }],
  ];
  for (const [mount, state] of states) {
    const { doc, layer } = menuDocument();
    const create = doc.createElement;
    const seen = [];
    const canvas = { rop1DisplayPoint() { assert.equal(this, canvas); return { x: 81, y: 117 }; } };
    const wrap = { querySelector: selector => selector === 'canvas' ? canvas : null };
    doc.createElement = tag => Object.assign(create(tag), { closest: () => wrap });
    mount(doc, layer, state, { nativePointerPress: true, onTouch: (x, y) => seen.push([x, y]),
      onCancel: () => assert.fail('physical cancel substituted a semantic point'),
      onBack: () => assert.fail('physical back substituted a semantic point') });
    const buttons = layer.children[0].children.filter(el => el.tagName === 'BUTTON');
    assert.ok(buttons.length >= 2);
    for (const button of buttons) {
      const target = mount === mountOptionsMenu || mount === mountQuitMenu ? layer.children[0] : button;
      const down = { detail: 1, pointerType: 'touch', clientX: 400 / 3, clientY: 875 / 3, target: button };
      const count = seen.length;
      target.fire('pointerdown', down);
      assert.deepEqual(seen.at(-1), [81, 117], button.attrs['data-action']);
      button.fire('click', down);
      assert.equal(seen.length, count + 1, 'compatibility click never projects again');
      // A queued point wins even if the adapter or DOM rectangle changed.
      target.fire('pointerdown', { detail: 1, pointerType: 'touch', clientX: 0, clientY: 0,
        rop1GuestPoint: { x: 81, y: 151 } });
      assert.deepEqual(seen.at(-1), [81, 151]);
    }
    assert.equal(seen.length, 2 * buttons.length);
  }
});

test('S08-R3-04: keyboard clicks and other packs without a pack-1 adapter keep existing actions', () => {
  for (const physical of [false, true]) {
    const { doc, layer } = menuDocument();
    let state = createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0] });
    mountOptionsMenu(doc, layer, state, { onTouch: (x, y) => { state = optionsTouch(state, x, y).state; } });
    layer.children[0].children[0].fire('click', physical
      ? { detail: 1, clientX: 0, clientY: 0 } : {});
    assert.equal(state.values[0], 0);
  }
});

test('S08-R3-04: real DPR3 option hit boxes use the canvas adapter, including no-game options', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'headless Chromium is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 });
    page.setDefaultTimeout(10000);
    const serve = route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><div class="frame-wrap" style="position:absolute"><canvas width="240" height="400" style="width:100%;height:100%"></canvas><div id="secondary-menu-layer" style="position:absolute;inset:0"></div></div>' });
      if (!/^\/src\/.*\.js$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(__TESTS_DIR, '..', `.${path}`), 'utf8') });
    };
    await page.route('http://projection.test/**', serve);
    await page.goto('http://projection.test/');
    // S22-01: outside clicks shift -3/-2 physical px to keep y117/151 with
    // the truncated margin; inside clicks are unchanged (still in-row).
    for (const [phase, outsideY, insideY, expectedY] of [['ingame', 872, 880, 117], ['nogame', 1040, 1048, 151]]) {
      await page.evaluate(async phase => {
        const d = await import('/src/platform/classic/rop1-display.js');
        const m = await import('/src/packs/rop1/presentation/ui/native-secondary-menu.js');
        const g = d.rop1DisplayGeometry(1179, 2556);
        Object.assign(globalThis.document.querySelector('.frame-wrap').style, { left: `${g.drawX / 3}px`, top: `${g.drawY / 3}px`,
          width: `${240 * g.scale / 3}px`, height: `${400 * g.scale / 3}px` });
        globalThis.points = [];
        globalThis.document.querySelector('canvas').rop1DisplayPoint = event => {
          const point = d.rop1DisplayPoint(event, g, { left: 0, top: 0, width: 393, height: 852 }, 3);
          globalThis.points.push(point); return point;
        };
        globalThis.options = m.createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0], phase });
        m.mountOptionsMenu(globalThis.document, globalThis.document.getElementById('secondary-menu-layer'), globalThis.options,
          { nativePointerPress: true, onTouch: (x, y) => { globalThis.options = m.optionsTouch(globalThis.options, x, y).state; } });
      }, phase);
      await page.mouse.click(400 / 3, outsideY / 3);
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 5, `${phase} outside row`);
      assert.deepEqual(await page.evaluate(() => globalThis.points[0]), { x: 81, y: expectedY });
      await page.mouse.click(400 / 3, insideY / 3);
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 0, `${phase} inside row`);
      await page.locator('[data-action="option-cycle"]').first().evaluate(button => button.click());
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 5, 'semantic click still activates the row');
    }
    // Title, Help and Network share the same helper but install their own
    // DOWN latches. Exercise the mounted handlers, not just the helper.
    const routes = await page.evaluate(async () => {
      const s = await import('/src/packs/rop1/presentation/ui/native-secondary-menu.js');
      const t = await import('/src/packs/rop1/presentation/ui/native-title-menu.js');
      const n = await import('/src/packs/rop1/presentation/ui/native-network-menu.js');
      const layer = globalThis.document.getElementById('secondary-menu-layer');
      const result = [];
      const down = () => layer.querySelector('button').dispatchEvent(new globalThis.PointerEvent('pointerdown', {
        pointerType: 'touch', pointerId: 1, button: 0, bubbles: true, clientX: 400 / 3, clientY: 872 / 3,
      }));
      globalThis.points = [];
      let helpPoint;
      const help = s.mountHelpMenu(globalThis.document, layer, s.createHelpMenu({ phase: 'nogame', renderCached: true }), {
        nativePointerPress: true, onTouch: (x, y) => { helpPoint = { x, y }; },
      });
      down(); result.push(['help', globalThis.points[0], helpPoint]); help.unmount();
      globalThis.points = [];
      const title = t.createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
      title.skipTitleGate();
      const titleMount = t.mountNativeTitleMenu(globalThis.document, layer, title, {
        nativePointerCoordinates: true, nativePointerPress: true,
      });
      down(); result.push(['title', globalThis.points[0]]); titleMount.unmount();
      globalThis.points = [];
      const network = n.mountNativeNetworkMenu(globalThis.document, layer, n.createNativeNetworkMenu());
      down(); result.push(['network', globalThis.points[0]]); network.unmount();
      return result;
    });
    assert.deepEqual(routes, [
      ['help', { x: 81, y: 117 }, { x: 81, y: 117 }],
      ['title', { x: 81, y: 117 }], ['network', { x: 81, y: 117 }],
    ]);
    // S10-R3-02: the visible recipient button begins at physical409.
    // S22-01: touch now aligns with the drawn edge 409, so a real click at
    // 409.25 projects to x68 (the x67 edge is pinned by direct dispatches in
    // rop1-s10-selection-press.test.js).
    const recipientPage = await browser.newPage({ viewport: { width: 1001, height: 700 }, deviceScaleFactor: 1 });
    await recipientPage.route('http://projection.test/**', serve);
    await recipientPage.goto('http://projection.test/');
    await recipientPage.evaluate(async () => {
      const d = await import('/src/platform/classic/rop1-display.js');
      const m = await import('/src/packs/rop1/presentation/ui/native-menu.js');
      const g = d.rop1DisplayGeometry(1001, 700);
      Object.assign(globalThis.document.querySelector('.frame-wrap').style,
        { left: '290px', top: '0px', width: '420px', height: '700px' });
      globalThis.document.querySelector('canvas').rop1DisplayPoint = event => d.rop1DisplayPoint(event, g,
        { left: 0, top: 0, width: 1001, height: 700 });
      globalThis.recipientPoints = [];
      m.mountNativeMenuLayer(globalThis.document, globalThis.document.getElementById('secondary-menu-layer'), {
        open: true, leaf: true, tab: 0, bagSel: 0, transferPage: 0, transferSel: 0,
      }, {}, null, { isTransfer: () => true, listRecipients: () => [{ row: 0, name: 'recipient' }],
        pressOnPointerDown: true, onPointDown: point => { globalThis.recipientPoints.push(point); return true; } });
    });
    await recipientPage.mouse.click(409.25, 218.75);
    await recipientPage.mouse.click(410, 218.75);
    assert.deepEqual(await recipientPage.evaluate(() => globalThis.recipientPoints), [{ x: 68, y: 125 }, { x: 68, y: 125 }]);
  } finally { await browser.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-resize-cancel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-resize-cancel", async () => {
// S13-V01: a real host view-size change must cancel an asset-backed Dry hold.
// DEX GameSurface.onSizeChanged (method 194, code_item 0x3d070) invokes
// cancelActiveTouches unconditionally after GLSurfaceView.onSizeChanged;
// cancelActiveTouches (method 181, code_item 0x3cad0) queues touch action
// UP(20) for every tracked id (const/16 #20 @0x3cb1a, invoke-direct queueTouch
// @0x3cb1e), clears the map (SparseArray.clear @0x3cb2a) and closes the
// gesture (iput-boolean acceptingGesture=false @0x3cb30). The guest UP runs
// MainFrame_setTouchReleaseTime 0x4e0c8 (bl MiniGame_checkTouchPoint @0x4e120)
// with r0=-5 -> MiniGame_KeyReleased 0x53f20: 0x53f5c clears the hold
// key/time, 0x53f94 stamps the current cell's release, 0x53fbc records the
// 3000ms warm grace, so the released cell cannot keep heating.

/** Minimal listen/address/close/on server with scripted bound addresses per attempt. */
function scriptedS14Server(addresses) {
  let i = -1;
  return {
    listens: 0,
    closes: 0,
    on() {},
    listen(port, host, cb) {
      i += 1;
      this.listens += 1;
      queueMicrotask(cb);
    },
    address() {
      const scripted = addresses[Math.min(i, addresses.length - 1)];
      if (scripted === null) return null;
      return typeof scripted === 'object' ? scripted : { port: scripted };
    },
    close(cb) {
      this.closes += 1;
      queueMicrotask(cb);
    },
  };
}

test('S14 port: listenS14Server retries restricted 1723 and keeps the allowed port', async () => {
  const server = scriptedS14Server([1723, 54321]);
  assert.equal(await listenS14Server(server), 'http://127.0.0.1:54321');
  assert.equal(server.listens, 2);
  assert.equal(server.closes, 1);
});

test('S14 port: listenS14Server fails closed and cleans up when every attempt is restricted', async () => {
  const server = scriptedS14Server([1723, 1723, 1723]);
  await assert.rejects(() => listenS14Server(server, { maxAttempts: 2 }), /Chrome-restricted port 1723 after 2 attempts; refusing to launch browser/);
  assert.equal(server.listens, 2);
  assert.equal(server.closes, 2, 'restricted retry close plus final fail-closed close');
});

test('S14 port: listenS14Server fails closed and cleans up on invalid binding', async () => {
  const server = scriptedS14Server([null]);
  await assert.rejects(() => listenS14Server(server), /Could not determine local server port/);
  assert.equal(server.closes, 1, 'undetermined binding is closed before the error propagates');
});

test('S14 port: listenS14Server fails closed and cleans up on a malformed bound port', async () => {
  const server = scriptedS14Server([undefined]);
  await assert.rejects(() => listenS14Server(server), /binding is invalid \(port undefined\); refusing to launch browser/);
  assert.equal(server.listens, 1);
  assert.equal(server.closes, 1, 'malformed bound port is closed before the error propagates');
});

test('S14 port: listenS14Server keeps the allowed default HTTP port 80', async () => {
  const server = scriptedS14Server([80]);
  assert.equal(await listenS14Server(server), 'http://127.0.0.1:80');
  assert.equal(server.listens, 1);
  assert.equal(server.closes, 0);
});

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const frameRect = page => page.evaluate(() => {
  const r = document.querySelector('.mg-frame').getBoundingClientRect();
  return { width: r.width, height: r.height };
});
const logicalPoint = (rect, x, y) => ({
  x: rect.width * (x / 240), y: rect.height * (y / 400),
});

test('S13-V01: asset-backed Dry drops a held finger when the surface size changes', async () => {
  // Real manifest/sprites/images through mountMiniGame: the loader keeps the
  // controller ready=false until every required asset decodes, so the view
  // must install the size observation before that point.
  const game = await browser.game(1);
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14?.handle?.controller?.ready === true);
    // The shipped Dry mount is asset-backed; the observation must already be
    // installed while the loader owned the controller.
    const initial = await frameRect(page);
    assert.ok(initial.width > 0 && initial.height > 0);
    // Make the mount responsive, then resize the real browser viewport:
    // a real GameSurface.onSizeChanged analogue, delivered by ResizeObserver
    // / window resize (no browser pointercancel).
    await page.addStyleTag({ content: '#host{width:80vw!important;height:80vh!important}' });
    await page.waitForTimeout(150);
    const scaled = await frameRect(page);
    assert.ok(scaled.width < initial.width && scaled.height < initial.height);
    // Enter interaction (popup 0 -> -1) and hold the picture's cell 3
    // (native region (120,175) of the 240x400 frame).
    await page.keyboard.down('Enter');
    await page.evaluate(() => window.s14.frame());
    await page.keyboard.up('Enter');
    const hold = logicalPoint(scaled, 120, 175);
    await page.mouse.move(hold.x, hold.y);
    await page.mouse.down();
    const held = await page.evaluate(() => window.s14.frame(window.s14.time + 550));
    assert.equal(held.holding?.index, 3);
    assert.equal(held.heat[3], 550);
    // A genuine viewport/view-size change without lifting the finger.
    await page.setViewportSize({ width: 300, height: 520 });
    await page.waitForFunction(() => {
      const r = document.querySelector('.mg-frame').getBoundingClientRect();
      return r.width > 200 && r.height > 400;
    });
    await page.waitForTimeout(150);
    // 0x3cad0 queues UP(20): the hold is released with grace (0x53fbc) and
    // the next 1000ms of Process cannot heat the released cell.
    const afterResize = await page.evaluate(() => window.s14.frame(window.s14.time + 1000));
    assert.equal(afterResize.holding, null, 'the resize UP released the held OK');
    assert.equal(afterResize.heat[3], 550, '3000ms warm grace freezes the released cell');
    // The gesture is closed until a fresh primary DOWN (onTouchEvent 197):
    // a continuing secondary finger cannot start a new hold.
    const wide = await frameRect(page);
    const secondary = logicalPoint(wide, 90, 151);
    await page.evaluate(({ x, y }) => {
      document.querySelector('.mg-frame').dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: false,
        clientX: x, clientY: y, button: 0, buttons: 1,
      }));
    }, secondary);
    const afterSecondary = await page.evaluate(() => window.s14.frame(window.s14.time + 500));
    assert.equal(afterSecondary.holding, null, 'a non-primary DOWN stays outside the closed gesture');
    assert.equal(afterSecondary.heat[0], 0, 'the dropped finger heats nothing');
    assert.equal(afterSecondary.heat[3], 550);
    // A fresh primary DOWN reopens the gesture, so the closure is not a lock.
    await page.mouse.up();
    await page.mouse.move(secondary.x, secondary.y);
    await page.mouse.down();
    const fresh = await page.evaluate(() => window.s14.frame(window.s14.time + 550));
    assert.equal(fresh.holding?.index, 0);
    assert.equal(fresh.heat[0], 550);
    await page.mouse.up();
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: asset-backed Break observes the visible wall canvas, not the hidden frame', async () => {
  // ID0 keeps the shared 240x400 frame detached; its visible owner is the
  // persistent .mg-wall stage. GameSurface.onSizeChanged (194 @0x3d070)
  // cancels touches on the surface the player actually touches.
  const game = await browser.game(0);
  try {
    const { page } = game;
    await page.waitForFunction(() => window.s14?.handle?.controller?.ready === true);
    await page.addStyleTag({ content: '#host{width:80vw!important;height:80vh!important}' });
    await page.waitForTimeout(150);
    const enter = async () => {
      await page.keyboard.down('Enter');
      await page.evaluate(() => window.s14.frame());
      await page.keyboard.up('Enter');
    };
    await enter();
    const wallRect = page => page.evaluate(() => {
      const r = document.querySelector('.mg-wall').getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    const scaled = await wallRect(page);
    const primary = logicalPoint(scaled, 90, 151);
    await page.mouse.move(primary.x, primary.y);
    await page.mouse.down();
    const hit = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(hit.counters[0], 1);
    assert.equal(hit.counters[1], 0);
    // The finger stays tracked while the host surface changes size.
    await page.setViewportSize({ width: 300, height: 520 });
    await page.waitForFunction(() => document.querySelector('.mg-wall').getBoundingClientRect().width > 200);
    await page.waitForTimeout(150);
    const wide = await wallRect(page);
    const second = logicalPoint(wide, 150, 151);
    await page.evaluate(({ x, y }) => {
      document.querySelector('.mg-wall').dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: false,
        clientX: x, clientY: y, button: 0, buttons: 1,
      }));
    }, second);
    const afterSecondary = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(afterSecondary.counters[0], 1);
    assert.equal(afterSecondary.counters[1], 0, 'a continuing secondary finger cannot hit after the resize');
    // A fresh primary DOWN opens a new gesture and hits normally.
    await page.mouse.up();
    await page.mouse.move(second.x, second.y);
    await page.mouse.down();
    const fresh = await page.evaluate(() => window.s14.frame(window.s14.time + 50));
    assert.equal(fresh.counters[1], 1);
    await page.mouse.up();
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: a same-task resize sampled on the DOWN must not strand the hold', async () => {
  // Production order: the Pack-1 host installs pack1HostBoundary on document
  // capture at boot, before any minigame mounts (installHostGestureBoundary
  // -> GameSurface.onTouchEvent 197 @0x3c878 admission). DEX 194 @0x3d070
  // runs cancelActiveTouches 181 @0x3cad0 from the layout callback, never
  // inside one onTouchEvent, so the view samples its visible surface at
  // window capture before that admission. The unsampled 200->180 resize
  // cancels the OLD gesture, then the fresh primary DOWN is admitted and
  // tracked. Admitting first and cancelling afterwards keeps the gate's
  // per-event admission cached: the cell still queues its point with no
  // tracked finger, the real UP is dropped as untracked, and Dry heats
  // unattended (the regression this production-order test pins).
  const game = await createProductionDryGame();
  try {
    const { page } = game;
    // Seed the controller's view size with an observed change; the first
    // note only records the size (no cancel).
    await page.evaluate(() => {
      document.querySelector('.frame-wrap').style.width = '200px';
    });
    await page.waitForTimeout(250);
    const seeded = await page.evaluate(() => globalThis.s13.frameRect());
    assert.ok(seeded.width > 0 && seeded.height > 0);
    // Same task: resize (ResizeObserver has not run) then a fresh primary
    // DOWN on the Dry picture, exactly like a layout change delivered just
    // ahead of the touch.
    const down = await page.evaluate(() => {
      const wrap = document.querySelector('.frame-wrap');
      wrap.style.width = '180px';
      const cell = document.querySelectorAll('.mg-cell')[3];
      const r = cell.getBoundingClientRect();
      cell.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
        button: 0, buttons: 1,
      }));
      return { tracked: globalThis.s13.trackedIds(), frame: globalThis.s13.frameRect() };
    });
    assert.ok(down.frame.width < seeded.width, 'the resize is first sampled on this DOWN');
    await page.waitForTimeout(650);
    const held = await page.evaluate(() => globalThis.s13.state().mini);
    const index = held.holding?.index;
    assert.ok(Number.isInteger(index) && index >= 0 && index <= 5,
      'the fresh DOWN heats its cell');
    assert.ok(held.heat[index] > 0);
    // The real pointerup must reach the guest: the finger is tracked. Sample
    // the heat in the SAME task as the lift, so the comparison measures the
    // 3000ms grace instead of the host delay between two evaluations.
    const heatAtRelease = await page.evaluate(index => {
      const before = globalThis.s13.state().mini.heat[index];
      const cell = document.querySelectorAll('.mg-cell')[3];
      cell.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: 0, clientY: 0, button: 0, buttons: 0,
      }));
      return before;
    }, index);
    await page.waitForTimeout(1200);
    const after = await page.evaluate(() => globalThis.s13.state().mini);
    // MiniGame_KeyReleased -5 (0x53f20) clears the hold (0x53f5c) and stamps
    // the cell's release (0x53f94); 0x53fbc freezes it for 3000ms.
    assert.equal(after.holding, null, 'the real UP releases the fresh hold');
    assert.equal(after.heat[index], heatAtRelease,
      '3000ms warm grace freezes the released cell');
    assert.deepEqual(down.tracked, [21], 'the fresh DOWN stays tracked after the resize flush');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});

test('S13-V01: a resize while the frame delivery is busy must release behind the queued DOWN', async () => {
  // Production order: when the GL frame delivery is busy (native frame lock
  // across an asynchronous barrier), a physical DOWN is queued in the
  // busy-frame touch FIFO (0x3d1f8 queueTouch -> 0x3d21c queueEvent).
  // A subsequent layout change invokes cancelActiveTouches (0x3d070 -> 0x3cad0):
  // it clears tracking immediately so subsequent physical inputs are dropped,
  // while its stored-coordinate UP(20) is queued into the SAME FIFO behind
  // the pending DOWN (0x3cb1e). When the frame finishes and drains, the
  // DOWN delivers first and the resize UP delivers second, releasing the
  // hold with native grace (0x4e120..0x4e12c -> 0x53f20 / 0x53f5c / 0x53fbc)
  // so Dry cannot remain stuck heating.
  const game = await createProductionDryGame();
  try {
    const { page } = game;
    // Seed the controller's view size with an observed change; the first
    // note only records the size (no cancel).
    await page.evaluate(() => {
      document.querySelector('.frame-wrap').style.width = '200px';
    });
    await page.waitForTimeout(250);
    const seeded = await page.evaluate(() => globalThis.s13.frameRect());
    assert.ok(seeded.width > 0 && seeded.height > 0);

    // Force the real pack1FrameDelivery busy, then dispatch DOWN,
    // a layout change, and physical UP before draining.
    const result = await page.evaluate(() => {
      const delivery = globalThis.s13.delivery();
      const lock = delivery.begin();

      const cell = document.querySelectorAll('.mg-cell')[3];
      const r = cell.getBoundingClientRect();
      const pt = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };

      cell.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: pt.clientX, clientY: pt.clientY,
        button: 0, buttons: 1,
      }));
      const trackedOnDown = globalThis.s13.trackedIds();

      // View size change
      const wrap = document.querySelector('.frame-wrap');
      wrap.style.width = '180px';

      // Physical UP
      cell.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
        clientX: pt.clientX, clientY: pt.clientY,
        button: 0, buttons: 0,
      }));
      const trackedOnUp = globalThis.s13.trackedIds();

      // Drain the busy frame FIFO
      delivery.finish(lock);
      const afterDrain = globalThis.s13.state().mini;
      return { trackedOnDown, trackedOnUp, afterDrain };
    });

    assert.deepEqual(result.trackedOnDown, [21], 'the pending DOWN was admitted and tracked');
    assert.deepEqual(result.trackedOnUp, [], 'the resize flush cleared tracking before physical UP');
    assert.equal(result.afterDrain.holding, null, 'the FIFO-queued resize UP released the hold on drain');

    // Wait 1 second: the cell must not heat
    await page.waitForTimeout(1000);
    const afterWait = await page.evaluate(() => globalThis.s13.state().mini);
    assert.equal(afterWait.holding, null);
    assert.equal(afterWait.heat[2], 0, 'the released cell remains at zero heat');
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
