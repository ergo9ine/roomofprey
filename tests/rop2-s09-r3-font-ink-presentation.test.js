/**
 * S09-01 (Round 3): Pack-2 RGB565 font ink reaches the presented screen with
 * the native GL_RGB / GL_UNSIGNED_SHORT_5_6_5 texture conversion instead of
 * bit-replicated RGB888 channels, while keeping bit-replicated RGB565 working
 * raster pixels untouched for DM_* integer 565 compositing.
 *
 * Native ground truth (libroomofprey2.arm32 + libmidas_bridge.so):
 * - HF_SetColor @0x52c50 (@0x52c74..0x52c88, @0x52ca0) extracts R/G/B and calls
 *   MC_grpGetPixelFromRGB @0x77e68, storing the packed word in _fontColor.
 * - HF_GetColorBy @0x52a78 (@0x52b04..0x52b14) reads t/CTT RGB triples and
 *   tail-calls MC_grpGetPixelFromRGB @0x77e68.
 * - MC_grpGetPixelFromRGB @0x77e68 (16bpp arm @0x77eb8..0x77ecc) packs RGB with
 *   shifts 3/2/3: ((R >> 3) << 11) | ((G >> 2) << 5) | (B >> 3), yielding
 *   0x3186 for 0x333333, 0xc142 for '$' (0xc32811), 0xc4eb for '}' / hero name
 *   (0xc69f59), and 0x92f8 for "'" (0x955dc4).
 * - libmidas_bridge.so @0x1afd70..0x1afd80 resolves nativeInitDisplay and
 *   @0x1a9ed0 passes colourMode = 0; guest JNI @0x7d208 -> setWIPIDisplayInfo
 *   @0x80950 (@0x809f0..0x80a0c) selects 16bpp RGB565 (0xf800 / 0x7e0 / 0x1f).
 * - Texture2D::Texture2D @0x811e4 (@0x81488..0x814a8) selects GL_RGB (0x1907)
 *   and GL_UNSIGNED_SHORT_5_6_5 (0x8363); bindTextureFromDirect @0x81904
 *   (@0x81940..0x81968) and libmidas_bridge.so @0x1bc8ac..0x1bc8d0 upload the
 *   16-bit framebuffer unchanged; MIDASKernelManager::init2DScreen @0x8087c
 *   (@0x808fc..0x80900) disables GL_DITHER (0xbd0).
 * - Title_Render @0x3863c (motion-1 arm @0x38800..0x3894c) loads 0x333333
 *   (@0x3890c -> literal @0x38a08), calls HF_SetColor (@0x38910), sets y = 0x50
 *   (@0x38940), and calls HF_DrawTextAnchorH @0x55f00 (@0x3894c) for "v.1.0.1",
 *   presenting [49, 49, 49] rather than bit-replicated [49, 48, 49].
 * - Native words 0xc142, 0xc4eb, 0x92f8 similarly present as [197, 40, 16],
 *   [197, 158, 90], [148, 93, 197] rather than [198, 40, 16], [198, 158, 90],
 *   [148, 93, 198].
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { rop2ColorNumber, rop2Pack565, rop2Expand565 } from '../src/render/rop2/prim565.js';
import { ROPE2_COLOR, rop2GlyphInk } from '../src/render/rop2/text.js';
import { nativeNearestSurfaceFor } from '../src/render/native-presentation.js';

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

test('S09-01 native ELF words and packed RGB565 font-ink words (HF_SetColor @0x52c88, HF_GetColorBy @0x52b14, MC_grpGetPixelFromRGB @0x77eb8, Title_Render @0x3890c..0x3894c)', { skip: !P2BIN }, () => {
  // HF_SetColor @0x52c88 -> bl MC_grpGetPixelFromRGB (@0x77e68); HF_GetColorBy @0x52b14 -> b MC_grpGetPixelFromRGB.
  assert.equal(u32(0x52c88), 0xeb009476, 'HF_SetColor @0x52c88: bl 0x77e68 (MC_grpGetPixelFromRGB)');
  assert.equal(u32(0x52b14), 0xea0094d3, 'HF_GetColorBy @0x52b14: b 0x77e68 (MC_grpGetPixelFromRGB)');

  // MC_grpGetPixelFromRGB 16bpp arm @0x77e84..0x77ec8: shifts R>>3, G>>2, B>>3.
  assert.equal(u32(0x77e84), 0xe3530010, 'cmp r3, #0x10 (16bpp check)');
  assert.equal(u32(0x77eb8), 0xe1a04144, 'asr r4, r4, #2 (G >> 2)');
  assert.equal(u32(0x77ebc), 0xe1a051c5, 'asr r5, r5, #3 (B >> 3)');
  assert.equal(u32(0x77ec0), 0xe1a061c6, 'asr r6, r6, #3 (R >> 3)');
  assert.equal(u32(0x77ec4), 0xe1854284, 'orr r4, r5, r4, lsl #5');
  assert.equal(u32(0x77ec8), 0xe1840586, 'orr r0, r4, r6, lsl #11');

  // Title_Render @0x3890c..0x3894c: HF_SetColor(0x333333) then HF_DrawTextAnchorH at y = 0x50 (80).
  assert.equal(u32(0x3890c), 0xe59f00f4, 'ldr r0, [pc, #0xf4] -> 0x38a08');
  assert.equal(u32(0x38a08), 0x00333333, 'Title_Render version pen literal 0x333333');
  assert.equal(u32(0x38910), 0xeb0068ce, 'bl HF_SetColor (@0x52c50)');
  assert.equal(u32(0x38940), 0xe3a02050, 'mov r2, #0x50 (y = 80)');
  assert.equal(u32(0x3894c), 0xeb00756b, 'bl HF_DrawTextAnchorH (@0x55f00)');

  // setWIPIDisplayInfo @0x80950 / @0x809f0..0x80a0c: colourMode 0 -> RGB565 (0xf800/0x7e0/0x1f, 16bpp);
  // init2DScreen @0x808fc..0x80900: glDisable(GL_DITHER = 0xbd0).
  assert.equal(u32(0x80950), 0xe3530000, 'cmp r3, #0 (colourMode == 0)');
  assert.equal(u32(0x809f0), 0xe3a03b3e, 'mov r3, #0xf800');
  assert.equal(u32(0x809f8), 0xe3a03e7e, 'mov r3, #0x7e0');
  assert.equal(u32(0x809fc), 0xe3a0c010, 'mov ip, #0x10 (16bpp)');
  assert.equal(u32(0x80a04), 0xe3a0301f, 'mov r3, #0x1f');
  assert.equal(u32(0x808fc), 0xe3a00ebd, 'mov r0, #0xbd0 (GL_DITHER)');

  // Native RGB565 words for the four pens where normalized 5/6/5 differs from bit replication.
  assert.equal(rop2Pack565(0x333333), 0x3186, '0x333333 -> 0x3186');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR.$)), 0xc142, 'CTT $ (#c32811) -> 0xc142');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR['}'])), 0xc4eb, 'CTT } (#c69f59) -> 0xc4eb');
  assert.equal(rop2Pack565(rop2ColorNumber(ROPE2_COLOR["'"])), 0x92f8, "CTT ' (#955dc4) -> 0x92f8");

  // Working raster ink retains bit-replicated channels so integer 565 primitive blends stay exact.
  assert.deepEqual(rop2Expand565(0x3186), [49, 48, 49]);
  assert.equal(rop2GlyphInk('#333333'), '#313031');
  assert.equal(rop2GlyphInk(ROPE2_COLOR.$), '#c62810');
  assert.equal(rop2GlyphInk(ROPE2_COLOR['}']), '#c69e5a');
  assert.equal(rop2GlyphInk(ROPE2_COLOR["'"]), '#945dc6');
});

test('S09-01 font ink through drawRoP2Page and paintDialogue presents native normalized RGB565 colours (0x3186, 0xc142, 0xc4eb, 0x92f8)', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.route(`${origin}/__s09_ink.html`, (route) => route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!DOCTYPE html><html lang="ko" data-pack="2"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body style="margin:0;padding:0;background:#000"><main class="stage" style="padding:0"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>`,
    }));
    await page.goto(`${origin}/__s09_ink.html`, { waitUntil: 'domcontentloaded' });

    const out = await page.evaluate(async () => {
      const { createBitmapFont } = await import('/src/render/font.js');
      const { layoutRoP2Text, drawRoP2Page, ROPE2_COLOR: CTT } = await import('/src/render/rop2/text.js');
      const { Renderer } = await import('/src/render/renderer.js');
      const { attachRop2Display } = await import('/src/render/rop1-display.js');
      const { nativeNearestSurfaceFor: makeSurface } = await import('/src/render/native-presentation.js');
      const { createRoP2Boot } = await import('/src/game/rop2/boot.js');

      const canvas = globalThis.document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const renderer = new Renderer(canvas, { nativeRgb565Presentation: false });
      const fetchJson = async (name) => {
        const url = String(name).startsWith('/') ? name : `/assets2/${name}`;
        const r = await globalThis.fetch(url);
        if (!r.ok) throw new Error(`fetch failed: ${url}`);
        return r.json();
      };
      const glyphsJson = await fetchJson('font-glyphs.json');
      const font = createBitmapFont(glyphsJson);
      const rop2 = await createRoP2Boot({
        renderer,
        fetchJson,
        href: `${globalThis.location.origin}/?game=2`,
      });
      const display = attachRop2Display(canvas);
      renderer.installPresentation(makeSurface(canvas, display));

      // 1. Draw the shipped Title_Render version line ('v.1.0.1' at (120, 80) in #333333 -> 0x3186)
      //    and all 8 CTT pens via layoutRoP2Text + drawRoP2Page on the top half, plus
      //    paintDialogue("$가}나'다") through createRoP2Boot on the dialogue layer below.
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 240, 400);

      const verPage = layoutRoP2Text('v.1.0.1', {
        font, width: 1000, maxLines: 1, lineHeight: 16, defaultColor: '#333333',
      }).pages[0];
      // Title_Render @0x3894c HF_DrawTextAnchorH mode 1: x = 120 - (HF_GetWidth('v.1.0.1') >> 1) = 120 - (43 >> 1) = 99, y = 80.
      drawRoP2Page(ctx, font, verPage, 99, 80, { lineHeight: 16 });

      const cttLine = '&가|나$다{라}마\'바\\사"아';
      const cttPage = layoutRoP2Text(cttLine, {
        font, width: 1000, maxLines: 1, lineHeight: 16,
      }).pages[0];
      drawRoP2Page(ctx, font, cttPage, 10, 120, { lineHeight: 16 });

      const dlg = rop2.paintDialogue('$가}나\'다');
      const presentedOk = renderer.present();

      const working = ctx.getImageData(0, 0, 240, 400).data;
      const glCanvas = globalThis.document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = glCanvas.getContext('webgl');
      const actual = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, actual);

      // Reference WebGL GL_RGB / GL_UNSIGNED_SHORT_5_6_5 upload with GL_DITHER disabled.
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

      const sampleBox = (x0, y0, w, h) => {
        let count = 0;
        let firstWork = null;
        let firstPresented = null;
        let firstWord = null;
        for (let y = y0; y < y0 + h; y += 1) {
          for (let x = x0; x < x0 + w; x += 1) {
            const wk = workAt(x, y);
            // Skip black (#000000 -> 0x0000) and DSC sheet body (0x080808 @ 60% -> 0x0020 = [0,4,0]).
            if (wk[0] <= 8 && wk[1] <= 8 && wk[2] <= 8) continue;
            count += 1;
            if (!firstWork) {
              firstWork = wk;
              firstPresented = glAt(actual, x, y);
              firstWord = words[y * 240 + x];
            }
          }
        }
        return { count, word: firstWord, working: firstWork, presented: firstPresented };
      };

      // Sample dialogue glyph cells at dlg.origin (3 Korean glyphs: '$가', '}나', "'다", advance 11 each)
      // against non-DSC-body pixels (DSC body over black is [0,0,0] -> 0x080808*60% = 0x0000).
      const dlgSamples = [0, 1, 2].map((idx) => sampleBox(dlg.origin.x + idx * 11, dlg.origin.y, 11, 11));

      let glRefDiffs = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const a = glAt(actual, x, y);
          const e = glAt(expected, x, y);
          if (a[0] !== e[0] || a[1] !== e[1] || a[2] !== e[2] || a[3] !== e[3]) glRefDiffs += 1;
        }
      }

      return {
        presentedOk,
        glRefDiffs,
        cttCount: Object.keys(CTT).length,
        version: sampleBox(99, 80, 43, 13),
        cttRed: sampleBox(10 + 2 * 11, 120, 11, 11),
        cttGold: sampleBox(10 + 4 * 11, 120, 11, 11),
        cttViolet: sampleBox(10 + 5 * 11, 120, 11, 11),
        dlgRed: dlgSamples[0],
        dlgGold: dlgSamples[1],
        dlgViolet: dlgSamples[2],
      };
    });

    assert.equal(out.presentedOk, true);
    assert.equal(out.cttCount, 8);

    // Version 'v.1.0.1' pen 0x333333 -> 0x3186: working [49, 48, 49, 255], presented [49, 49, 49, 255]
    assert.equal(out.version.count, 54, 'HF_DrawTextAnchorH("v.1.0.1") paints 54 ink pixels');
    assert.equal(out.version.word, 0x3186);
    assert.deepEqual(out.version.working, [49, 48, 49, 255]);
    assert.deepEqual(out.version.presented, [49, 49, 49, 255]);

    // drawRoP2Page CTT pens: '$' (0xc142), '}' (0xc4eb), "'" (0x92f8)
    assert.equal(out.cttRed.word, 0xc142);
    assert.deepEqual(out.cttRed.working, [198, 40, 16, 255]);
    assert.deepEqual(out.cttRed.presented, [197, 40, 16, 255]);

    assert.equal(out.cttGold.word, 0xc4eb);
    assert.deepEqual(out.cttGold.working, [198, 158, 90, 255]);
    assert.deepEqual(out.cttGold.presented, [197, 158, 90, 255]);

    assert.equal(out.cttViolet.word, 0x92f8);
    assert.deepEqual(out.cttViolet.working, [148, 93, 198, 255]);
    assert.deepEqual(out.cttViolet.presented, [148, 93, 197, 255]);

    // createRoP2Boot.paintDialogue CTT pens: '$' (0xc142), '}' (0xc4eb), "'" (0x92f8)
    assert.ok(out.dlgRed.count > 0 && out.dlgGold.count > 0 && out.dlgViolet.count > 0);
    assert.equal(out.dlgRed.word, 0xc142);
    assert.deepEqual(out.dlgRed.working, [198, 40, 16, 255]);
    assert.deepEqual(out.dlgRed.presented, [197, 40, 16, 255]);

    assert.equal(out.dlgGold.word, 0xc4eb);
    assert.deepEqual(out.dlgGold.working, [198, 158, 90, 255]);
    assert.deepEqual(out.dlgGold.presented, [197, 158, 90, 255]);

    assert.equal(out.dlgViolet.word, 0x92f8);
    assert.deepEqual(out.dlgViolet.working, [148, 93, 198, 255]);
    assert.deepEqual(out.dlgViolet.presented, [148, 93, 197, 255]);

    assert.equal(out.glRefDiffs, 0, 'all 96,000 presented pixels match WebGL GL_RGB / UNSIGNED_SHORT_5_6_5 texture upload');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S09-01 live ?game=2 Title_Render motion-1 presents "v.1.0.1" (0x3186) at (120, 80) as RGB(49, 49, 49)', { timeout: 240_000 }, async () => {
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
      globalThis.__s09TitleCapture = null;
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const origDraw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const res = origDraw.apply(this, args);
        const c = this.canvas;
        if (!globalThis.__s09TitleCapture && c?.dataset?.rop2Presentation === 'nearest') {
          const game = globalThis.document.getElementById('game');
          if (game?.dataset?.rop2TitlePhase === 'title' && game?.dataset?.rop2TitlePaint?.includes('"v.1.0.1"')) {
            const working = Uint8Array.from(game.getContext('2d').getImageData(0, 0, 240, 400).data);
            const presented = new Uint8Array(c.width * c.height * 4);
            this.readPixels(0, 0, c.width, c.height, this.RGBA, this.UNSIGNED_BYTE, presented);
            globalThis.__s09TitleCapture = { working, presented };
            globalThis.requestAnimationFrame = () => 0;
          }
        }
        return res;
      };
    });

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => globalThis.__s09TitleCapture !== null, null, { timeout: 60_000 });

    const check = await page.evaluate(() => {
      const { working, presented } = globalThis.__s09TitleCapture;
      let versionGlyphPixels = 0;
      let badPresented = 0;
      let sampleWorking = null;
      let samplePresented = null;
      // Title_Render @0x38940..0x3894c draws "v.1.0.1" in 0x333333 (0x3186 ->
      // working [49, 48, 49]) across x = 100..139, y = 82..88.
      for (let y = 82; y <= 88; y += 1) {
        for (let x = 100; x <= 139; x += 1) {
          const wi = (y * 240 + x) * 4;
          if (working[wi] === 49 && working[wi + 1] === 48 && working[wi + 2] === 49) {
            versionGlyphPixels += 1;
            const gi = ((399 - y) * 240 + x) * 4;
            const pr = [presented[gi], presented[gi + 1], presented[gi + 2], presented[gi + 3]];
            if (!sampleWorking) {
              sampleWorking = [working[wi], working[wi + 1], working[wi + 2], working[wi + 3]];
              samplePresented = pr;
            }
            if (pr[0] !== 49 || pr[1] !== 49 || pr[2] !== 49 || pr[3] !== 255) badPresented += 1;
          }
        }
      }
      return { versionGlyphPixels, badPresented, sampleWorking, samplePresented };
    });

    assert.equal(check.versionGlyphPixels, 54, 'live Title_Render motion 1 paints 54 "v.1.0.1" glyph pixels at x=100..139, y=82..88');
    assert.deepEqual(check.sampleWorking, [49, 48, 49, 255], 'working #game raster holds bit-replicated 0x3186');
    assert.deepEqual(check.samplePresented, [49, 49, 49, 255], 'presented WebGL screen normalizes 0x3186 to RGB(49, 49, 49)');
    assert.equal(check.badPresented, 0, 'every live "v.1.0.1" glyph pixel presents as RGB(49, 49, 49)');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('S09-01 pack-2 gating: nativeNearestSurfaceFor only reads/normalizes 2D canvas frames for tag === "rop2"', () => {
  let getContextCalls = 0;
  const fakeCanvas = {
    width: 240,
    height: 400,
    getContext() {
      getContextCalls += 1;
      throw new Error('non-rop2 tag must not acquire a 2D readback context in nativeNearestSurfaceFor');
    },
  };
  let presentedArg = null;
  const fakeLayout = {
    sampleDpr() {},
    presenter: {
      present(arg) {
        presentedArg = arg;
        return true;
      },
    },
  };
  const rop1Surface = nativeNearestSurfaceFor(fakeCanvas, fakeLayout, 'rop1');
  assert.ok(rop1Surface);
  assert.equal(rop1Surface.present(), true);
  assert.equal(getContextCalls, 0);
  assert.equal(presentedArg, fakeCanvas);
});
