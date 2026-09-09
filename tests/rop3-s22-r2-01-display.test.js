import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, extname, join, resolve } from 'node:path';
import {
  rop3DisplayGeometry,
  attachRop3Display,
} from '../src/render/rop1-display.js';

// libmidas_bridge.so display init 0x1a9e34: fdiv 0x1a9e64/0x1a9e74,
// fcsel min, fmadd spare 0x1a9e88/0x1a9e98, fmul 0.5 at 0x1a9ea0/0x1a9ea4,
// fcvtzu origin 0x1a9eb8/0x1a9ec0. Texture2D::Texture2D 0x9af5c writes the
// quad from that integer origin (0x9b088..0x9b0f0).

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function stageCanvas(width, height) {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px',
          paddingRight: '0px',
          paddingTop: '0px',
          paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };
  return { stage, wrap, canvas };
}

test('S22-01: rop3DisplayGeometry reproduces the truncated GL quad', () => {
  const g320 = rop3DisplayGeometry(320, 480);
  assert.equal(g320.scale, 1.2000000476837158);
  assert.equal(g320.marginX, 15.999994277954102);
  assert.equal(g320.marginY, -0.0000095367431640625);
  // FCVTZU drops the near-integer half-spare; CSS centering would use 16.
  assert.equal(g320.drawX, 15);
  assert.equal(g320.drawY, 0);
  assert.equal(g320.scaledW, 288);
  assert.equal(g320.scaledH, 480.0000305175781);
  assert.deepEqual([...g320.vertices], [15, -0.000030517578125, 303, -0.000030517578125, 15, 480, 303, 480]);

  const g393 = rop3DisplayGeometry(393, 851);
  assert.equal(g393.scale, 1.6375000476837158);
  assert.equal(g393.drawX, 0);
  assert.equal(g393.drawY, 97);
  assert.equal(g393.scaledW, 393);
  assert.equal(g393.scaledH, 655);
  assert.equal(g393.marginY, 97.99999237060547);
  assert.deepEqual([...g393.vertices], [0, 99, 393, 99, 0, 754, 393, 754]);

  const g1001 = rop3DisplayGeometry(1001, 800);
  assert.equal(g1001.scale, 2);
  assert.equal(g1001.marginX, 260.5);
  assert.equal(g1001.drawX, 260);
  assert.equal(g1001.drawY, 0);
  assert.equal(g1001.scaledW, 480);
  assert.equal(g1001.scaledH, 800);
  assert.deepEqual([...g1001.vertices], [260, 0, 740, 0, 260, 800, 740, 800]);

  const g481 = rop3DisplayGeometry(481, 801);
  assert.equal(g481.scale, 2.002500057220459);
  assert.equal(g481.scaledW, 480.6000061035156);
  assert.equal(g481.scaledH, 801);
  assert.equal(g481.drawX, 0);
  assert.equal(g481.drawY, 0);
  assert.equal(g481.marginX, 0.19999313354492188);
});

test('S22-01: attachRop3Display places the frame at the truncated origin', () => {
  const phone = stageCanvas(320, 480);
  const layout = attachRop3Display(phone.canvas);
  assert.ok(layout);
  assert.equal(phone.wrap.style.position, 'absolute');
  assert.equal(phone.wrap.style.left, '15px');
  assert.equal(phone.wrap.style.top, '0px');
  assert.equal(phone.wrap.style.width, '288px');
  assert.equal(phone.wrap.style.height, '480.0000305175781px');
  assert.equal(phone.wrap.style.margin, '0');

  const tall = stageCanvas(393, 851);
  assert.ok(attachRop3Display(tall.canvas));
  assert.equal(tall.wrap.style.left, '0px');
  assert.equal(tall.wrap.style.top, '97px');
  assert.equal(tall.wrap.style.width, '393px');
  assert.equal(tall.wrap.style.height, '655px');

  const wide = stageCanvas(1001, 800);
  assert.ok(attachRop3Display(wide.canvas));
  assert.equal(wide.wrap.style.left, '260px');
  assert.equal(wide.wrap.style.top, '0px');
  assert.equal(wide.wrap.style.width, '480px');
  assert.equal(wide.wrap.style.height, '800px');
});

test('S22-01: startRoP3 is the only boot that installs the pack-3 presenter', () => {
  const app = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const start3 = app.indexOf('async function startRoP3()');
  const start4 = app.indexOf('async function startRoP4()');
  const start2 = app.indexOf('async function startRoP2()');
  assert.ok(start2 > 0 && start3 > start2 && start4 > start3);
  const pack3 = app.slice(start3, start4);
  const pack2 = app.slice(start2, start3);
  assert.equal(pack3.includes('attachRop3Display(canvas)'), true);
  assert.equal(pack2.includes('attachRop3Display'), false);
  assert.equal(app.slice(start4).includes('attachRop3Display'), false);
  assert.equal(app.split('attachRop3Display').length - 1, 2);
  const display = readFileSync(resolve(ROOT, 'src/render/rop1-display.js'), 'utf8');
  assert.equal(display.includes('ORIGINAL-BUG P3-S22-R2-01:'), true);
});

const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets3/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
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
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

function chromePath() {
  return [
    process.env.ROP_CHROME,
    process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].find((p) => p && existsSync(p));
}

// MIDASKernelManager::init2DScreen 0x9a5f4 (glViewport 0x9a610, glOrthof 0x9a65c,
// glDisable GL_DITHER 0x9a678), createTextures 0x9a468 (filter 0x46180000 = 9728
// GL_NEAREST), Texture2D::Texture2D 0x9af5c (256x512 storage, vertices +0x5c,
// UVs +0x7c), Texture2D::createTexture 0x9b740, Texture2D::update 0x9b55c.
test('S22-01: browser 481x801 fractional raster submits native vertices and avoids CSS layout quantization', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const manifest = JSON.parse(readFileSync(join(PUB, 'assets3/manifest.json'), 'utf8'));
    const rec = manifest.records.find((x) => x.name === 'mt/IMG_M_01');
    const im = manifest.images.find((x) => x.id === rec.imageIds[0]);
    const roomPngB64 = 'data:image/png;base64,' + readFileSync(join(PUB, im.src.slice(1))).toString('base64');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // 1. Shipped first-room mt/IMG_M_01 at 481x801: CSS layout quantizes 480.6000061035156
    // to 480.59375 (138 changed pixels), whereas the physical presenter matches the native
    // GL_NEAREST quad on both its WebGL backbuffer and the composited viewport screenshot.
    const roomPage = await browser.newPage({ viewport: { width: 481, height: 801 }, deviceScaleFactor: 1 });
    await roomPage.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    await roomPage.setContent('<html lang="ko"><body><main class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
    await roomPage.addStyleTag({ content: cssText });
    await roomPage.evaluate(async ({ url, png }) => {
      const mod = await import(url);
      const canvas = globalThis.document.getElementById('game');
      mod.attachRop3Display(canvas);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 240, 400);
      const img = new globalThis.Image();
      img.src = png;
      await img.decode();
      ctx.drawImage(img, 0, 60);
      await Promise.resolve();
    }, { url: `${baseUrl}/src/render/rop1-display.js`, png: roomPngB64 });

    const shotPng = (await roomPage.screenshot()).toString('base64');
    const roomCheck = await roomPage.evaluate(async ({ shotB64, quad }) => {
      const doc = globalThis.document;
      const canvas = doc.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const refCanvas = doc.createElement('canvas');
      refCanvas.width = 481;
      refCanvas.height = 801;
      const gl = refCanvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
      const compile = (type, text) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;uniform mat4 m;varying highp vec2 v;void main(){gl_Position=m*vec4(p,0.,1.);v=u;}'));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, new Float32Array([
        2 / 481, 0, 0, 0, 0, 2 / 801, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
      ]));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.disable(gl.DITHER);
      const setAttr = (name, vals) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vals), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      };
      setAttr('u', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
      const renderRef = (verts) => {
        setAttr('p', verts);
        gl.viewport(0, 0, 481, 801);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const out = new Uint8Array(481 * 801 * 4);
        gl.readPixels(0, 0, 481, 801, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return out;
      };
      const nativeRef = renderRef(quad);
      const cssQuad = [
        rect.left, 801 - rect.top - rect.height,
        rect.left + rect.width, 801 - rect.top - rect.height,
        rect.left, 801 - rect.top,
        rect.left + rect.width, 801 - rect.top,
      ];
      const cssRef = renderRef(cssQuad);
      let cssChangedPixels = 0;
      for (let i = 0; i < nativeRef.length; i += 4) {
        if (cssRef[i] !== nativeRef[i] || cssRef[i + 1] !== nativeRef[i + 1] || cssRef[i + 2] !== nativeRef[i + 2]) {
          cssChangedPixels += 1;
        }
      }

      const shotImg = new globalThis.Image();
      shotImg.src = 'data:image/png;base64,' + shotB64;
      await shotImg.decode();
      const shotCanvas = doc.createElement('canvas');
      shotCanvas.width = 481;
      shotCanvas.height = 801;
      const shotCtx = shotCanvas.getContext('2d');
      shotCtx.drawImage(shotImg, 0, 0);
      const shotTopDown = shotCtx.getImageData(0, 0, 481, 801).data;
      let screenshotDiff = 0;
      for (let y = 0; y < 801; y += 1) {
        for (let x = 0; x < 481; x += 1) {
          const si = (y * 481 + x) * 4;
          const gi = ((800 - y) * 481 + x) * 4;
          if (shotTopDown[si] !== nativeRef[gi]
              || shotTopDown[si + 1] !== nativeRef[gi + 1]
              || shotTopDown[si + 2] !== nativeRef[gi + 2]) {
            screenshotDiff += 1;
          }
        }
      }
      const presenter = doc.querySelector('[data-rop3-presentation="nearest"]');
      return {
        hasPresenter: Boolean(presenter),
        presenterSize: presenter ? [presenter.width, presenter.height] : null,
        cssRectWidth: rect.width,
        cssChangedPixels,
        screenshotDiff,
      };
    }, {
      shotB64: shotPng,
      quad: [0, 0, 480.6000061035156, 0, 0, 801, 480.6000061035156, 801],
    });
    await roomPage.close();

    assert.equal(roomCheck.cssChangedPixels, 138, 'CSS-quantized width shifts 138 pixels on mt/IMG_M_01 at 481x801');
    assert.equal(roomCheck.screenshotDiff, 0, 'viewport raster matches native float32 quad with 0 pixel differences');
    assert.equal(roomCheck.hasPresenter, true);
    assert.deepEqual(roomCheck.presenterSize, [481, 801]);

    // 2. Live ?game=3 boot at 481x801: production startRoP3 installs the physical
    // GL_NEAREST presenter and submits the exact native vertices.
    const appPage = await browser.newPage({ viewport: { width: 481, height: 801 }, deviceScaleFactor: 1 });
    await appPage.addInitScript(() => {
      globalThis.__rop3Gl = { verts: null };
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const orig = proto.bufferSubData;
      proto.bufferSubData = function (target, offset, data) {
        if (this.canvas?.dataset?.rop3Presentation === 'nearest'
            && data instanceof Float32Array && data.length === 8) {
          globalThis.__rop3Gl.verts = Array.from(data);
        }
        return orig.call(this, target, offset, data);
      };
    });
    await appPage.goto(`${baseUrl}/?game=3`, { waitUntil: 'domcontentloaded' });
    await appPage.waitForFunction(() => {
      const c = globalThis.document.getElementById('game');
      const p = globalThis.document.querySelector('[data-rop3-presentation="nearest"]');
      return c?.dataset?.game === '3' && c?.dataset?.rop3State === 'title'
        && p?.width === 481 && p?.height === 801;
    }, null, { timeout: 60_000 });
    const bootInfo = await appPage.evaluate(() => {
      const p = globalThis.document.querySelector('[data-rop3-presentation="nearest"]');
      const gl = p.getContext('webgl');
      return {
        verts: globalThis.__rop3Gl.verts,
        min: gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER),
        mag: gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER),
      };
    });
    assert.deepEqual(bootInfo.verts, [0, 0, 480.6000061035156, 0, 0, 801, 480.6000061035156, 801]);
    assert.equal(bootInfo.min, 9728);
    assert.equal(bootInfo.mag, 9728);
    await appPage.close();
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});

// MIDASKernelManager::createTextures 0x9a468 (filter 0x46180000 = 9728
// GL_NEAREST), Texture2D::Texture2D 0x9af5c (256x512 storage), Texture2D::update
// 0x9b55c (GL_TRIANGLE_STRIP, 4 vertices). The APK samples the 240x400 frame
// once with GL_NEAREST onto the physical screen; the pack-3 presenter must use
// nearest/pixelated compositor sampling so fractional CSS dimensions at
// non-integer DPR do not filter the already-correct physical backbuffer.
test('S22-01: fractional-DPR presenter uses pixelated sampling and matches native raster', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const manifest = JSON.parse(readFileSync(join(PUB, 'assets3/manifest.json'), 'utf8'));
    const rec = manifest.records.find((x) => x.name === 'mt/IMG_M_01');
    const im = manifest.images.find((x) => x.id === rec.imageIds[0]);
    const roomPngB64 = 'data:image/png;base64,' + readFileSync(join(PUB, im.src.slice(1))).toString('base64');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    const cases = [
      {
        css: [393, 851], dpr: 1.3, phys: [511, 1106],
        quad: [0, 127.3333740234375, 511, 127.3333740234375, 0, 979, 511, 979],
      },
      {
        css: [481, 801], dpr: 1.25, phys: [601, 1001],
        quad: [0, 0, 600.6000366210938, 0, 0, 1001, 600.6000366210938, 1001],
      },
    ];
    for (const c of cases) {
      const label = `${c.css[0]}x${c.css[1]} DPR ${c.dpr}`;
      const page = await browser.newPage({
        viewport: { width: c.css[0], height: c.css[1] },
        deviceScaleFactor: c.dpr,
      });
      await page.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
      await page.setContent('<html lang="ko"><body><main class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
      await page.addStyleTag({ content: cssText });
      await page.evaluate(async ({ url, png }) => {
        const mod = await import(url);
        const canvas = globalThis.document.getElementById('game');
        mod.attachRop3Display(canvas);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 240, 400);
        const img = new globalThis.Image();
        img.src = png;
        await img.decode();
        ctx.drawImage(img, 0, 60);
        await new Promise((r) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(r)));
      }, { url: `${baseUrl}/src/render/rop1-display.js`, png: roomPngB64 });
      const shotB64 = (await page.screenshot()).toString('base64');
      const check = await page.evaluate(async ({ shot, quad, phys }) => {
        const doc = globalThis.document;
        const canvas = doc.getElementById('game');
        const presenter = doc.querySelector('[data-rop3-presentation="nearest"]');
        const ref = doc.createElement('canvas');
        ref.width = phys[0];
        ref.height = phys[1];
        const gl = ref.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
        const compile = (type, text) => {
          const s = gl.createShader(type);
          gl.shaderSource(s, text);
          gl.compileShader(s);
          return s;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;uniform mat4 m;varying highp vec2 v;void main(){gl_Position=m*vec4(p,0.,1.);v=u;}'));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
        gl.linkProgram(prog);
        gl.useProgram(prog);
        gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, new Float32Array([
          2 / phys[0], 0, 0, 0, 0, 2 / phys[1], 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
        ]));
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.disable(gl.DITHER);
        const setAttr = (name, vals) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vals), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, name);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        };
        setAttr('u', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
        setAttr('p', quad);
        gl.viewport(0, 0, phys[0], phys[1]);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const nativeRef = new Uint8Array(phys[0] * phys[1] * 4);
        gl.readPixels(0, 0, phys[0], phys[1], gl.RGBA, gl.UNSIGNED_BYTE, nativeRef);
        const shotImg = new globalThis.Image();
        shotImg.src = 'data:image/png;base64,' + shot;
        await shotImg.decode();
        const shotCanvas = doc.createElement('canvas');
        shotCanvas.width = shotImg.width;
        shotCanvas.height = shotImg.height;
        const shotCtx = shotCanvas.getContext('2d');
        shotCtx.drawImage(shotImg, 0, 0);
        const shotTopDown = shotCtx.getImageData(0, 0, shotCanvas.width, shotCanvas.height).data;
        let screenshotDiff = 0;
        for (let y = 0; y < phys[1]; y += 1) {
          for (let x = 0; x < phys[0]; x += 1) {
            const si = (y * shotCanvas.width + x) * 4;
            const gi = ((phys[1] - 1 - y) * phys[0] + x) * 4;
            if (shotTopDown[si] !== nativeRef[gi]
                || shotTopDown[si + 1] !== nativeRef[gi + 1]
                || shotTopDown[si + 2] !== nativeRef[gi + 2]) {
              screenshotDiff += 1;
            }
          }
        }
        const pg = presenter.getContext('webgl');
        const back = new Uint8Array(presenter.width * presenter.height * 4);
        pg.readPixels(0, 0, presenter.width, presenter.height, pg.RGBA, pg.UNSIGNED_BYTE, back);
        let backbufferDiff = 0;
        for (let i = 0; i < nativeRef.length; i += 4) {
          if (back[i] !== nativeRef[i] || back[i + 1] !== nativeRef[i + 1] || back[i + 2] !== nativeRef[i + 2]) {
            backbufferDiff += 1;
          }
        }
        return {
          screenshotSize: [shotCanvas.width, shotCanvas.height],
          presenterSize: [presenter.width, presenter.height],
          imageRendering: globalThis.getComputedStyle(presenter).imageRendering,
          screenshotDiff,
          backbufferDiff,
        };
      }, { shot: shotB64, quad: c.quad, phys: c.phys });
      assert.deepEqual(check.presenterSize, c.phys, `presenter covers physical pixels at ${label}`);
      assert.deepEqual(check.screenshotSize, c.phys, `screenshot covers physical pixels at ${label}`);
      assert.equal(check.backbufferDiff, 0, `presenter backbuffer matches native quad at ${label}`);
      assert.equal(check.screenshotDiff, 0, `composited raster matches native quad at ${label}`);
      assert.equal(check.imageRendering, 'pixelated', `presenter uses nearest sampling at ${label}`);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});
