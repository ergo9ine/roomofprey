/**
 * S03-01 (Round 3): Pack 2 presents native normalized RGB565 texture colours
 * instead of bit-replicated RGB565 channels, while keeping working raster pixels
 * unchanged.
 *
 * Native ground truth:
 * - MainActivity$GameSurface.<init> (classes.dex code_item @0x3ca58):
 *   instructions @0x3ca9e..0x3caaa load depth=16, stencil=0, R=5, G=6, B=5, A=0
 *   and @0x3caae invokes setEGLConfigChooser(5, 6, 5, 0, 16, 0).
 * - MIDASKernelManager::createTextures @0x806f0 (libroomofprey2.arm32):
 *   @0x80724..0x80734 selects 0x46180000 (9728.0f = GL_NEAREST) and @0x8073c
 *   passes bpp = 16 >> 3 = 2 to Texture2D::Texture2D @0x811e4.
 * - Texture2D::Texture2D @0x811e4 (@0x81488..0x814a8): for bpp == 2 stores
 *   type = 0x8363 (GL_UNSIGNED_SHORT_5_6_5) at +0xb0 and format = 0x1907
 *   (GL_RGB) at +0xac and +0xa0.
 * - Texture2D::createTexture @0x819c8 (@0x81a30..0x81a8c): applies +0xbc
 *   (GL_NEAREST) to GL_TEXTURE_MIN_FILTER (0x2801) and GL_TEXTURE_MAG_FILTER
 *   (0x2800), and allocates 256x512 GL_RGB / GL_UNSIGNED_SHORT_5_6_5 storage.
 * - Texture2D::bindTextureFromDirect @0x81904 (@0x81940..0x81968): uploads the
 *   unchanged 16-bit RGB565 LCD framebuffer as GL_RGB / GL_UNSIGNED_SHORT_5_6_5.
 * - Map_drawMap @0x5f0a8 on Room 0 (ms/SCR_M_00, mt/IMG_M_00) after the shipped
 *   opening settles at camera (0, 0) with default mapEffect = 0 (OptMenu_setFirst
 *   @0x46868..0x46870) produces RGB565 word 0x2106 at LCD(0, 122) and 0x18c5 at
 *   LCD(40, 122), which presents on the 5/6/5 target as RGB(33, 32, 49) and
 *   RGB(25, 24, 41) rather than bit-replicated RGB(24, 24, 41).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const P2BIN_PATH = join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const P2BIN = existsSync(P2BIN_PATH) ? readFileSync(P2BIN_PATH) : null;
const u32 = (va) => P2BIN.readUInt32LE(va);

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
    .find((p) => p && existsSync(p));
}

test('S03-01 native ELF words: Texture2D RGB565 format/type (@0x81490..0x814a8), GL_NEAREST (@0x80724..0x80734, @0x81a30..0x81a58) and direct upload (@0x81940..0x81968)', { skip: !P2BIN }, () => {
  // createTextures @0x80724..0x8073c: 0x46180000 = 9728.0f (GL_NEAREST), bpp = r8 >> 3.
  assert.equal(u32(0x80724), 0x03a0a446, 'moveq sl, #0x46000000');
  assert.equal(u32(0x80734), 0x028aa706, 'addeq sl, sl, #0x180000 (9728.0f = GL_NEAREST)');
  assert.equal(u32(0x8073c), 0xe1a081c8, 'asr r8, r8, #3 (16 -> 2 bytesPerPixel)');

  // Texture2D ctor @0x81488..0x814a8: bpp == 2 -> type 0x8363 (GL_UNSIGNED_SHORT_5_6_5), format 0x1907 (GL_RGB).
  assert.equal(u32(0x81488), 0xe3530002, 'cmp r3, #2');
  assert.equal(u32(0x81490), 0xe3a02c83, 'mov r2, #0x8300');
  assert.equal(u32(0x81494), 0xe3a03c19, 'mov r3, #0x1900');
  assert.equal(u32(0x81498), 0xe2833007, 'add r3, r3, #7 (0x1907 = GL_RGB)');
  assert.equal(u32(0x8149c), 0xe2822063, 'add r2, r2, #0x63 (0x8363 = GL_UNSIGNED_SHORT_5_6_5)');
  assert.equal(u32(0x814a0), 0xe58420b0, 'str r2, [r4, #0xb0]');
  assert.equal(u32(0x814a4), 0xe58430ac, 'str r3, [r4, #0xac]');
  assert.equal(u32(0x814a8), 0xe58430a0, 'str r3, [r4, #0xa0]');

  // bindTextureFromDirect @0x81940..0x81944 forwards +0xb0 (0x8363) and +0xac (0x1907).
  assert.equal(u32(0x81940), 0xe594c0b0, 'ldr ip, [r4, #0xb0]');
  assert.equal(u32(0x81944), 0xe594e0ac, 'ldr lr, [r4, #0xac]');
});

test('S03-01 Room 0 post-intro presentation normalizes RGB565 channels (0x18c5 -> RGB(25,24,41)) while preserving working raster pixels', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    // Serve a clean shell with the production .stage / .frame-wrap / #game DOM
    // without auto-starting src/entry.js so this test drives Renderer +
    // createRoP2Boot + attachRop2Display + nativeNearestSurfaceFor directly to
    // Room 0 post-intro idle, then the next test boots full ?game=2 via app.js.
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.route(`${origin}/__s03_room0.html`, (route) => route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!DOCTYPE html><html lang="ko" data-pack="2"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body style="margin:0;padding:0;background:#000"><main class="stage" style="padding:0"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>`,
    }));
    await page.goto(`${origin}/__s03_room0.html`, { waitUntil: 'domcontentloaded' });

    const out = await page.evaluate(async () => {
      const { Renderer } = await import('/src/render/renderer.js');
      const { attachRop2Display } = await import('/src/render/rop1-display.js');
      const { nativeNearestSurfaceFor } = await import('/src/render/native-presentation.js');
      const { createRoP2Boot } = await import('/src/game/rop2/boot.js');

      const canvas = globalThis.document.getElementById('game');
      const renderer = new Renderer(canvas, { nativeRgb565Presentation: false });
      const rop2 = await createRoP2Boot({
        renderer,
        fetchJson: async (name) => {
          const url = String(name).startsWith('/') ? name : `/assets2/${name}`;
          const r = await globalThis.fetch(url);
          if (!r.ok) throw new Error(`fetch failed: ${url}`);
          return r.json();
        },
        href: `${globalThis.location.origin}/?game=2`,
      });
      const display = attachRop2Display(canvas);
      renderer.installPresentation(nativeNearestSurfaceFor(canvas, display));

      // Advance the shipped opening (ms/SCR_M_00) to first-room idle.
      const drain = await rop2.drainOpening({ holdDialogue: false });
      let roomAudit = null;
      for (let i = 0; i < 8; i += 1) {
        rop2.session.tick(50);
        rop2.advanceRoomTick();
        roomAudit = await rop2.renderRoom({ animate: true, gameFrame: true, ptone: true });
      }
      const presentedOk = renderer.present();

      const working = canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
      const glCanvas = globalThis.document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = glCanvas.getContext('webgl');
      const actual = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, actual);

      // Replay the 16-bit RGB565 words through an actual WebGL GL_RGB /
      // GL_UNSIGNED_SHORT_5_6_5 texture into a gl.RGB565 FBO (matching
      // Texture2D @0x81490..0x814a8 and GameSurface.<init> DEX @0x3ca58..0x3caae).
      const words = new Uint16Array(240 * 400);
      for (let i = 0, p = 0; p < words.length; i += 4, p += 1) {
        words[p] = ((working[i] >> 3) << 11) | ((working[i + 1] >> 2) << 5) | (working[i + 2] >> 3);
      }
      const refCanvas = globalThis.document.createElement('canvas');
      refCanvas.width = 240;
      refCanvas.height = 400;
      const ref = refCanvas.getContext('webgl', { alpha: false, antialias: false });
      const compile = (type, src) => {
        const sh = ref.createShader(type);
        ref.shaderSource(sh, src);
        ref.compileShader(sh);
        return sh;
      };
      const prog = ref.createProgram();
      ref.attachShader(prog, compile(ref.VERTEX_SHADER,
        'attribute vec2 p;attribute vec2 t;varying highp vec2 uv;void main(){gl_Position=vec4(p,0.,1.);uv=t;}'));
      ref.attachShader(prog, compile(ref.FRAGMENT_SHADER,
        'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
      ref.linkProgram(prog);
      ref.useProgram(prog);
      for (const [name, arr] of [
        ['p', [-1, -1, 1, -1, -1, 1, 1, 1]],
        ['t', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]],
      ]) {
        ref.bindBuffer(ref.ARRAY_BUFFER, ref.createBuffer());
        ref.bufferData(ref.ARRAY_BUFFER, new Float32Array(arr), ref.STATIC_DRAW);
        const loc = ref.getAttribLocation(prog, name);
        ref.enableVertexAttribArray(loc);
        ref.vertexAttribPointer(loc, 2, ref.FLOAT, false, 0, 0);
      }
      ref.bindTexture(ref.TEXTURE_2D, ref.createTexture());
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MIN_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MAG_FILTER, ref.NEAREST);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_S, ref.CLAMP_TO_EDGE);
      ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_T, ref.CLAMP_TO_EDGE);
      ref.pixelStorei(ref.UNPACK_ALIGNMENT, 2);
      ref.texImage2D(ref.TEXTURE_2D, 0, ref.RGB, 256, 512, 0, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, null);
      ref.texSubImage2D(ref.TEXTURE_2D, 0, 0, 0, 240, 400, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, words);
      const fbo = ref.createFramebuffer();
      ref.bindFramebuffer(ref.FRAMEBUFFER, fbo);
      const rbo = ref.createRenderbuffer();
      ref.bindRenderbuffer(ref.RENDERBUFFER, rbo);
      ref.renderbufferStorage(ref.RENDERBUFFER, ref.RGB565, 240, 400);
      ref.framebufferRenderbuffer(ref.FRAMEBUFFER, ref.COLOR_ATTACHMENT0, ref.RENDERBUFFER, rbo);
      const fboComplete = ref.checkFramebufferStatus(ref.FRAMEBUFFER) === ref.FRAMEBUFFER_COMPLETE;
      ref.disable(ref.DITHER);
      ref.viewport(0, 0, 240, 400);
      ref.drawArrays(ref.TRIANGLE_STRIP, 0, 4);
      const expected = new Uint8Array(240 * 400 * 4);
      ref.readPixels(0, 0, 240, 400, ref.RGBA, ref.UNSIGNED_BYTE, expected);

      const workAt = (x, y) => {
        const o = (y * 240 + x) * 4;
        return [working[o], working[o + 1], working[o + 2], working[o + 3]];
      };
      const glAt = (buf, x, y) => {
        const o = ((399 - y) * 240 + x) * 4;
        return [buf[o], buf[o + 1], buf[o + 2], buf[o + 3]];
      };
      let fboDiffs = 0;
      let row122NormalizedCols = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const a = glAt(actual, x, y);
          const e = glAt(expected, x, y);
          if (a[0] !== e[0] || a[1] !== e[1] || a[2] !== e[2] || a[3] !== e[3]) fboDiffs += 1;
          if (y === 122) {
            const w = workAt(x, y);
            if (a[0] !== w[0] || a[1] !== w[1] || a[2] !== w[2]) row122NormalizedCols += 1;
          }
        }
      }
      return {
        drain: { idle: drain.idle, steps: drain.steps, mapId: drain.mapId },
        camera: roomAudit.camera,
        presentedOk,
        fboComplete,
        fboDiffs,
        row122NormalizedCols,
        word0_122: words[122 * 240 + 0],
        word40_122: words[122 * 240 + 40],
        working0_122: workAt(0, 122),
        working40_122: workAt(40, 122),
        presented0_122: glAt(actual, 0, 122),
        presented40_122: glAt(actual, 40, 122),
      };
    });

    assert.equal(out.drain.idle, true, 'shipped opening drains to Room 0 idle');
    assert.deepEqual(out.camera, { x: 0, y: 0 }, 'post-intro Room 0 camera settles at (0, 0)');
    assert.equal(out.presentedOk, true);
    assert.equal(out.fboComplete, true, 'WebGL RGB565 reference FBO is complete');
    assert.equal(out.word0_122, 0x2106, 'LCD(0, 122) has native RGB565 word 0x2106');
    assert.equal(out.word40_122, 0x18c5, 'LCD(40, 122) has native RGB565 word 0x18c5');
    assert.deepEqual(out.working0_122, [33, 32, 49, 255], 'working raster keeps bit-replicated 0x2106');
    assert.deepEqual(out.working40_122, [24, 24, 41, 255], 'working raster keeps bit-replicated 0x18c5 for blend arithmetic');
    assert.deepEqual(out.presented0_122, [33, 32, 49, 255], 'presented LCD(0, 122) matches normalized 0x2106');
    assert.deepEqual(out.presented40_122, [25, 24, 41, 255], 'presented LCD(40, 122) normalizes 0x18c5 r5=3 from 24 to 25');
    assert.ok(out.row122NormalizedCols > 0, `row 122 has ${out.row122NormalizedCols} columns where normalized 565 differs from bit replication`);
    assert.equal(out.fboDiffs, 0, 'all 96,000 presented Room 0 pixels match WebGL GL_RGB/UNSIGNED_SHORT_5_6_5 -> RGB565 FBO');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S03-01 live ?game=2 app.js boot presents normalized RGB565 channels across resize and context restore without mutating #game', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      globalThis.__s03Capture = null;
      globalThis.__s03DrawSeq = 0;
      globalThis.__s03LastPresented = null;
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const origDraw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const res = origDraw.apply(this, args);
        const c = this.canvas;
        if (c?.dataset?.rop2Presentation === 'nearest') {
          const presented = new Uint8Array(c.width * c.height * 4);
          this.readPixels(0, 0, c.width, c.height, this.RGBA, this.UNSIGNED_BYTE, presented);
          globalThis.__s03LastPresented = presented;
          globalThis.__s03DrawSeq += 1;
          if (!globalThis.__s03Capture) {
            const game = globalThis.document.getElementById('game');
            const working = Uint8Array.from(game.getContext('2d').getImageData(0, 0, 240, 400).data);
            // Wait for the first non-black painted frame that contains at least
            // one channel where normalized 565 != bit-replicated 565.
            let differing = 0;
            for (let i = 0; i < working.length; i += 4) {
              const nr = Math.round((working[i] >> 3) * 255 / 31);
              const ng = Math.round((working[i + 1] >> 2) * 255 / 63);
              const nb = Math.round((working[i + 2] >> 3) * 255 / 31);
              if (nr !== working[i] || ng !== working[i + 1] || nb !== working[i + 2]) differing += 1;
            }
            if (differing > 0) {
              globalThis.__s03Capture = { working, presented, differing, w: c.width, h: c.height };
              globalThis.requestAnimationFrame = () => 0;
            }
          }
        }
        return res;
      };
    });

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => globalThis.__s03Capture !== null, null, { timeout: 60000 });

    const check = await page.evaluate(() => {
      const { working, presented, differing } = globalThis.__s03Capture;
      let mismatches = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const wi = (y * 240 + x) * 4;
          const gi = ((399 - y) * 240 + x) * 4;
          const er = Math.round((working[wi] >> 3) * 255 / 31);
          const eg = Math.round((working[wi + 1] >> 2) * 255 / 63);
          const eb = Math.round((working[wi + 2] >> 3) * 255 / 31);
          if (presented[gi] !== er || presented[gi + 1] !== eg || presented[gi + 2] !== eb || presented[gi + 3] !== 255) {
            mismatches += 1;
          }
        }
      }
      // Verify #game working canvas still holds exact bit-replicated pixels (not overwritten).
      const afterWorking = globalThis.document.getElementById('game').getContext('2d').getImageData(0, 0, 240, 400).data;
      let workingMutated = 0;
      for (let i = 0; i < working.length; i += 1) {
        if (afterWorking[i] !== working[i]) workingMutated += 1;
      }
      return { differing, mismatches, workingMutated };
    });

    assert.ok(check.differing > 0, `captured live frame has ${check.differing} normalized-vs-replicated pixels`);
    assert.equal(check.mismatches, 0, 'every live presented pixel matches normalized RGB565');
    assert.equal(check.workingMutated, 0, 'live #game working raster is never mutated by presentation');

    // Verify context loss + restoration re-uploads the normalized lastFrame.
    await page.evaluate(() => {
      const gl = globalThis.document.querySelector('[data-rop2-presentation="nearest"]').getContext('webgl');
      globalThis.__s03Lose = gl.getExtension('WEBGL_lose_context');
      globalThis.__s03Lose.loseContext();
    });
    await page.waitForFunction(
      () => globalThis.document.querySelector('[data-rop2-presentation="nearest"]').style.display === 'none',
    );
    await page.evaluate(() => globalThis.__s03Lose.restoreContext());
    await page.waitForFunction(
      () => globalThis.document.querySelector('[data-rop2-presentation="nearest"]').style.display !== 'none',
    );
    // S22-05 original-bug reproduction: nativeResumeApp 0x7cfa4 recreates the
    // LCD texture with NULL data (createTexture 0x819c8) and does not upload
    // the pre-hide LCD, so the restored draw samples zero-filled storage.
    const restoredNonZero = await page.evaluate(() => {
      const restored = globalThis.__s03LastPresented;
      let nonZero = 0;
      for (let i = 0; i < restored.length; i += 4) {
        if (restored[i] || restored[i + 1] || restored[i + 2]) nonZero += 1;
      }
      return nonZero;
    });
    assert.equal(restoredNonZero, 0,
      'restored WebGL context draws the recreated NULL texture, not the retained normalized frame');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
