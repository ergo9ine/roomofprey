/** S22-01: pack 2 presents its 240x400 LCD through the native physical quad.
 *
 * APK side: MIDASKernelManager::createTextures 0x806f0..0x80758 builds the
 * screen Texture2D with filter 0 (0x80720 ldrne literal vs 0x80724
 * moveq 0x46000000 + 0x80734 add 0x180000 = 0x46180000 = 9728 GL_NEAREST).
 * Texture2D ctor 0x811e4 builds the float32 quad from the target surface
 * (getWidth2n 0x8119c / getHeight2n 0x81148 size 240x400 to 256x512), and
 * createTexture 0x819c8..0x81a58 applies 9728 to BOTH GL_TEXTURE_MIN_FILTER
 * (0x2801) and GL_TEXTURE_MAG_FILTER (0x2800). update 0x817e4 draws the one
 * TRIANGLE_STRIP with UVs 240/256 and 400/512.
 *
 * The port must present through that same quad, not through CSS scaling of
 * the Canvas2D surface. This test boots the real ?game=2 app, captures the
 * production presenter's GL state and back buffer, and compares the pixels
 * with an independent GL replay of the very same logical frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function chromePath() {
  return [process.env.ROP_CHROME, process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe']
    .find((path) => path && existsSync(path));
}

// Native surface 1001x701: scale = min(1001/240, 701/400) = 1.752500057...
// drawX = trunc((1001 - f32(240*scale)) * 0.5) = 290, drawY = 0,
// right = f32(290 + 420.600006...) = 710.5999755859375, top = 701, bottom = 0.
const NATIVE_QUAD = [290, 0, 710.5999755859375, 0, 290, 701, 710.5999755859375, 701];
const NATIVE_UV = [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0];

test('S22-01 pack 2 presents the 240x400 LCD through the native GL_NEAREST quad', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1001, height: 701 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Capture the production presenter's first upload/draw from the page's
    // own WebGL calls (the presenter is created before any page-level hook
    // could run), keeping the exact logical frame it sampled.
    await page.addInitScript(() => {
      globalThis.__s22 = { verts: null, frame: null, pixels: null, W: 0, H: 0, seq: 0, arm: true };
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const bufferSub = proto.bufferSubData;
      proto.bufferSubData = function (target, offset, data) {
        if (data instanceof Float32Array && data.length === 8) {
          globalThis.__s22.verts = Array.from(data);
        }
        return bufferSub.call(this, target, offset, data);
      };
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const result = draw.apply(this, args);
        const canvas = this.canvas;
        if (canvas?.dataset?.rop2Presentation === 'nearest' && globalThis.__s22.arm) {
          const source = document.getElementById('game');
          // Skip the boot's cleared black surface: the sampling proof needs a
          // real drawn frame (the rating notice / title).
          const frameCtx = source.getContext('2d');
          const probe = frameCtx.getImageData(0, 0, 240, 400).data;
          let lit = false;
          for (let i = 0; i < probe.length; i += 4 * 31) {
            if (probe[i] || probe[i + 1] || probe[i + 2]) { lit = true; break; }
          }
          if (!lit) return result;
          const frame = document.createElement('canvas');
          frame.width = 240; frame.height = 400;
          frame.getContext('2d').drawImage(source, 0, 0);
          const pixels = new Uint8Array(canvas.width * canvas.height * 4);
          this.readPixels(0, 0, canvas.width, canvas.height, this.RGBA, this.UNSIGNED_BYTE, pixels);
          Object.assign(globalThis.__s22, {
            frame, pixels, W: canvas.width, H: canvas.height, seq: globalThis.__s22.seq + 1, arm: false,
          });
          // Freeze the app's frame pump: the compared physical frame and the
          // logical source are now a matched pair. Layout resizes still
          // re-present the retained frame through layout.onchange.
          globalThis.requestAnimationFrame = () => 0;
        }
        return result;
      };
      // Independent reference replay: same logical 240x400 frame, the native
      // 256x512 texture storage, the native UV extents and the native quad.
      globalThis.__s22Replay = ({ quad, uv }) => {
        const state = globalThis.__s22;
        const visible = document.querySelector('[data-rop2-presentation="nearest"]');
        const source = document.getElementById('game');
        const gl = visible.getContext('webgl');
        const W = state.W, H = state.H;
        const min = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER);
        const mag = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER);
        const target = document.createElement('canvas');
        target.width = W; target.height = H;
        const ref = target.getContext('webgl', { alpha: false, antialias: false });
        const shader = (type, text) => {
          const value = ref.createShader(type);
          ref.shaderSource(value, text);
          ref.compileShader(value);
          if (!ref.getShaderParameter(value, ref.COMPILE_STATUS)) throw new Error(ref.getShaderInfoLog(value));
          return value;
        };
        const program = ref.createProgram();
        ref.attachShader(program, shader(ref.VERTEX_SHADER,
          'attribute vec2 p;attribute vec2 t;uniform mat4 m;varying highp vec2 uv;void main(){gl_Position=m*vec4(p,0.,1.);uv=t;}'));
        ref.attachShader(program, shader(ref.FRAGMENT_SHADER,
          'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
        ref.linkProgram(program);
        ref.useProgram(program);
        for (const [name, data] of [['p', quad], ['t', uv]]) {
          ref.bindBuffer(ref.ARRAY_BUFFER, ref.createBuffer());
          ref.bufferData(ref.ARRAY_BUFFER, new Float32Array(data), ref.STATIC_DRAW);
          const attribute = ref.getAttribLocation(program, name);
          ref.enableVertexAttribArray(attribute);
          ref.vertexAttribPointer(attribute, 2, ref.FLOAT, false, 0, 0);
        }
        ref.uniformMatrix4fv(ref.getUniformLocation(program, 'm'), false, new Float32Array([
          2 / W, 0, 0, 0, 0, 2 / H, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
        ]));
        ref.bindTexture(ref.TEXTURE_2D, ref.createTexture());
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MIN_FILTER, ref.NEAREST);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MAG_FILTER, ref.NEAREST);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_S, ref.CLAMP_TO_EDGE);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_T, ref.CLAMP_TO_EDGE);
        const srcBytes = state.frame.getContext('2d').getImageData(0, 0, 240, 400).data;
        const words565 = new Uint16Array(240 * 400);
        for (let i = 0, p = 0; p < words565.length; i += 4, p += 1) {
          words565[p] = ((srcBytes[i] >> 3) << 11) | ((srcBytes[i + 1] >> 2) << 5) | (srcBytes[i + 2] >> 3);
        }
        ref.pixelStorei(ref.UNPACK_ALIGNMENT, 2);
        ref.texImage2D(ref.TEXTURE_2D, 0, ref.RGB, 256, 512, 0, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, null);
        ref.texSubImage2D(ref.TEXTURE_2D, 0, 0, 0, 240, 400, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, words565);
        // GameSurface.<init> DEX 0x3ca58..0x3caae requests a 5/6/5 EGL target.
        const fbo = ref.createFramebuffer();
        ref.bindFramebuffer(ref.FRAMEBUFFER, fbo);
        const rbo = ref.createRenderbuffer();
        ref.bindRenderbuffer(ref.RENDERBUFFER, rbo);
        ref.renderbufferStorage(ref.RENDERBUFFER, ref.RGB565, W, H);
        ref.framebufferRenderbuffer(ref.FRAMEBUFFER, ref.COLOR_ATTACHMENT0, ref.RENDERBUFFER, rbo);
        if (ref.checkFramebufferStatus(ref.FRAMEBUFFER) !== ref.FRAMEBUFFER_COMPLETE) {
          throw new Error('RGB565 FBO incomplete');
        }
        ref.disable(ref.DITHER);
        ref.viewport(0, 0, W, H);
        ref.clearColor(0, 0, 0, 1);
        ref.clear(ref.COLOR_BUFFER_BIT);
        ref.drawArrays(ref.TRIANGLE_STRIP, 0, 4);
        const expected = new Uint8Array(W * H * 4);
        ref.readPixels(0, 0, W, H, ref.RGBA, ref.UNSIGNED_BYTE, expected);
        let differences = 0, first = null, nonBlack = 0;
        const colors = new Set();
        for (let i = 0; i < expected.length; i += 4) {
          if (expected[i] || expected[i + 1] || expected[i + 2]) nonBlack += 1;
          if (i % (4 * 53) === 0) colors.add(`${expected[i]},${expected[i + 1]},${expected[i + 2]}`);
          if (state.pixels[i] !== expected[i] || state.pixels[i + 1] !== expected[i + 1]
              || state.pixels[i + 2] !== expected[i + 2]) {
            differences += 1;
            if (!first) first = [(i / 4) % W, Math.floor((i / 4) / W)];
          }
        }
        return { differences, first, nonBlack, colors: colors.size, min, mag, verts: state.verts,
          logical: [source.width, source.height], physical: [W, H] };
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?game=2`, { waitUntil: 'domcontentloaded' });
    // Screenshot-free proof that the physical presenter is installed with the
    // device-pixel surface size (midas_bridge 0x1a9e34 -> GL viewport).
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 1001 && canvas?.height === 701;
    }, null, { timeout: 60000 });
    await page.waitForFunction(() => globalThis.__s22?.pixels, null, { timeout: 30000 });

    const result = await page.evaluate(({ quad, uv }) => globalThis.__s22Replay({ quad, uv }),
      { quad: NATIVE_QUAD, uv: NATIVE_UV });

    assert.equal(result.min, 9728, 'GL_TEXTURE_MIN_FILTER is GL_NEAREST (0x2801 <- 9728)');
    assert.equal(result.mag, 9728, 'GL_TEXTURE_MAG_FILTER is GL_NEAREST (0x2800 <- 9728)');
    assert.deepEqual(result.logical, [240, 400], 'the Canvas2D raster/input owner stays 240x400');
    assert.deepEqual(result.physical, [1001, 701], 'the presentation surface is the device-pixel stage');
    assert.deepEqual(result.verts, NATIVE_QUAD,
      'the production presenter uploads the native float32 quad (ctor 0x811e4)');
    assert.ok(result.nonBlack > 500, `the captured frame is a real drawn frame (${result.nonBlack} lit pixels)`);
    assert.ok(result.colors > 8, `the captured frame carries real content (${result.colors} sampled colours)`);
    assert.equal(result.differences, 0,
      `physical sampling equals the GL_NEAREST replay of the native quad; first diff ${JSON.stringify(result.first)}`);

    // Second surface: 390x845 (DPR 1) has scale 1.625 and the native integer
    // draw origin drawY = trunc(97.5) = 97; the fractional-rule case above and
    // this truncated-origin case share the one quad rule.
    await page.evaluate(() => { globalThis.__s22.arm = true; });
    await page.setViewportSize({ width: 390, height: 845 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 390 && canvas?.height === 845 && globalThis.__s22.seq >= 2;
    }, null, { timeout: 30000 });
    const small = await page.evaluate(({ quad, uv }) => globalThis.__s22Replay({ quad, uv }),
      { quad: [0, 98, 390, 98, 0, 748, 390, 748], uv: NATIVE_UV });
    assert.deepEqual(small.physical, [390, 845]);
    assert.deepEqual(small.verts, [0, 98, 390, 98, 0, 748, 390, 748],
      'truncated draw offset 97 (0x1a9eb8 fcvtzu) still rides the native quad');
    assert.equal(small.differences, 0,
      `390x845 sampling equals the native GL_NEAREST replay; first diff ${JSON.stringify(small.first)}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
