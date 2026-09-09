import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { inputBrowser, startGame } from './helpers/rop1-s22-browser.js';

function nativeGeometry() {
  const result = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

// createTextures 0x68d48..0x68d90: flag0 -> 9728. Texture2D constructor
// 0x699fc yields 256x512 + these UVs; update 0x69e38..0x69e70 draws one strip.
// The oracle executes those constructor instructions; the comparison uses
// the SAME normally booted title frame through an independent GL replay.
test('S22-03 app.js presents the shipped title on the physical native nearest grid', async () => {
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
        const { presentNative565Surface } = await import('/src/render/native-presentation.js');
        const source = document.getElementById('game');
        const visible = document.querySelector('[data-rop1-presentation="nearest"]');
        const gl = visible.getContext('webgl');
        let allocations = 0, uploads = 0, draws = 0;
        const texImage = gl.texImage2D.bind(gl), texSubImage = gl.texSubImage2D.bind(gl), draw = gl.drawArrays.bind(gl);
        gl.texImage2D = (...args) => { allocations++; return texImage(...args); };
        gl.texSubImage2D = (...args) => { uploads++; return texSubImage(...args); };
        gl.drawArrays = (...args) => { draws++; return draw(...args); };
        presentNative565Surface(source);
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
        return { differences, min, mag, allocations, uploads, draws, glError: gl.getError(), referenceError: reference.getError(),
          rect: visible.getBoundingClientRect().toJSON(), logical: [source.width, source.height] };
      }, native);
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
      gl.texSubImage2D = (...args) => { globalThis.s22LastUpload = args.at(-1); return upload(...args); };
    });
    for (let id = 0; id < 7; id++) {
      await page.evaluate(id => { globalThis.s22PreviousUpload = globalThis.s22LastUpload; globalThis.s22.mountMini(id); }, id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady
        && globalThis.s22LastUpload && globalThis.s22LastUpload !== globalThis.s22PreviousUpload);
      const state = await page.evaluate(() => ({
        count: document.querySelectorAll('[data-rop1-presentation="nearest"]').length,
        logical: [globalThis.s22LastUpload.width, globalThis.s22LastUpload.height],
        mounted: globalThis.s22LastUpload.isConnected,
      }));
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
    const state = await page.evaluate(async () => {
      const { presentNative565Surface } = await import('/src/render/native-presentation.js');
      const source = document.getElementById('game');
      return { presented: presentNative565Surface(source), logical: [source.width, source.height],
        webgl: document.querySelector('[data-rop1-presentation="nearest"]') !== null };
    });
    assert.deepEqual(state, { presented: true, logical: [240, 400], webgl: false });
    assert.deepEqual(errors, []);
  });
});
