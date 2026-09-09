/** S24-05: the Canvas2D fallback draws on the same device-pixel grid as
 * the GL_NEAREST quad (libmidas_bridge 0x1a9e34..0x1a9ed0: scale =
 * min(W/240, H/400), integer FCVTZU origin 0x1a9eb8/0x1a9ec0). With
 * WebGL unavailable the frame is blitted into a buffer-sized 2D surface
 * at that integer origin with smoothing off, so each logical column/row
 * gets the same integer device-pixel widths the quad gives it instead
 * of a CSS-stretched fractional box.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop1DisplayGeometry } from '../src/render/rop1-display.js';
import { rop1NearestPresenterFor } from '../src/render/rop1-nearest.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function fileFor(urlPath) {
  if (urlPath === '/__grid_test.html') return null;
  if (urlPath.startsWith('/src/')) {
    const file = resolve(ROOT, urlPath.slice(1));
    return file.startsWith(join(ROOT, 'src') + sep) ? file : null;
  }
  return null;
}

const GRID_PAGE = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#000;overflow:hidden;width:100vw;height:100vh}.stage{position:relative;width:100vw;height:100vh}</style><div class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></div><script type="module">'
  + 'import { attachRop1Display } from \'/src/render/rop1-display.js\';'
  + 'import { rop1NearestPresenterFor } from \'/src/render/rop1-nearest.js\';'
  + 'const game = document.getElementById(\'game\');'
  + 'const ctx = game.getContext(\'2d\');'
  + 'const img = ctx.createImageData(240, 400);'
  + 'for (let y = 0; y < 400; y++) { for (let x = 0; x < 240; x++) { const i = (y * 240 + x) * 4; img.data[i] = x; img.data[i + 1] = y & 255; img.data[i + 2] = ((y >> 8) * 128) | ((x ^ y) & 63); img.data[i + 3] = 255; } }'
  + 'ctx.putImageData(img, 0, 0);'
  + 'const layout = attachRop1Display(game);'
  + 'const presenter = rop1NearestPresenterFor(layout);'
  + 'presenter.present(game);'
  + 'window.__layout = layout;'
  + 'window.__ready = true;'
  + '</script>';

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (path === '/__grid_test.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(GRID_PAGE);
        return;
      }
      const file = fileFor(path);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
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
  ].find(path => path && existsSync(path));
}

function fakeContext(calls) {
  return {
    imageSmoothingEnabled: true,
    clearRect(...args) { calls.push(['clearRect', ...args]); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
  };
}

function fakeStage(calls, { webgl = null } = {}) {
  const appended = [];
  const doc = {
    createElement() {
      const canvas = {
        width: 0,
        height: 0,
        dataset: {},
        style: {},
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; },
        getContext(kind) {
          if (kind === 'webgl') return webgl;
          if (kind === '2d') return fakeContext(calls);
          return null;
        },
      };
      return canvas;
    },
  };
  return {
    ownerDocument: doc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1463, height: 823 }),
    append(el) { appended.push(el); },
    appended,
  };
}

// GL_NEAREST texel for device pixel p (fragment-center rule).
const texelAt = (p, origin, scale) => Math.min(239, Math.max(0, Math.floor((p + 0.5 - origin) / scale)));

describe('S24-05 Canvas2D fallback pixel grid', () => {
  it('without WebGL the fallback blits at the integer quad rect (1463x823 @1.75)', () => {
    const geometry = rop1DisplayGeometry(2560, 1440);
    assert.equal(geometry.drawX, 848);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry,
      rect: { left: 0, top: 0, width: 1463, height: 823 },
      cssScaleX: 2560 / 1463,
      cssScaleY: 1440 / 823,
      dpr: 1.75,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter, 'a 2D presenter exists without WebGL (base had none)');
    const frame = { width: 240, height: 400 };
    assert.equal(presenter.present(frame), true);
    const draws = calls.filter((c) => c[0] === 'drawImage');
    assert.equal(draws.length, 1, 'one blit per frame');
    const [, , , , , , dx, dy, dw, dh] = draws[0];
    // Same integer origin and float32 extents as the quad vertices.
    assert.equal(dx, geometry.drawX);
    assert.equal(dy, geometry.drawY);
    assert.equal(dw, geometry.vertices[2] - geometry.drawX);
    assert.equal(dh, geometry.vertices[5] - geometry.vertices[1]);
    assert.ok(Number.isInteger(dx) && Number.isInteger(dy), 'origin on whole device pixels');
    // Surface is the full device buffer.
    assert.equal(stage.appended.length, 1);
    assert.equal(stage.appended[0].width, 2560);
    assert.equal(stage.appended[0].height, 1440);
    assert.equal(stage.appended[0].dataset.rop1Presentation, 'nearest2d');
    // S24-05: the 2D surface needs pixelated sampling like the GL canvas,
    // otherwise the compositor filters the 2560x1440 buffer over the
    // 2560.25x1440.25 content box (56,963 blended pixels at 1463x823 @1.75).
    assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
    // The no-WebGL path re-presents the last frame from layout.onchange,
    // so a resize re-frames at once instead of waiting for the next frame.
    assert.equal(typeof layout.onchange, 'function');
    assert.notEqual(layout.onchange.toString(), '() => {}', 'fallback onchange is not an empty no-op');
    // Column widths under the GL_NEAREST model at this rect are integers 3/4.
    const scale = geometry.scale;
    const widths = [];
    let current = texelAt(dx, dx, scale);
    let n = 0;
    for (let p = dx; p < dx + dw; p += 1) {
      const t = texelAt(p, dx, scale);
      if (t === current) n += 1;
      else { widths.push(n); current = t; n = 1; }
    }
    widths.push(n);
    assert.equal(widths.reduce((a, b) => a + b, 0), Math.round(dw));
    assert.ok(widths.every((w) => w === 3 || w === 4), `widths are 3/4 at scale 3.6: ${widths.slice(0, 12)}`);
  });

  it('integer scales keep the exact integer rect (1281x800 @1)', () => {
    const geometry = rop1DisplayGeometry(1281, 800);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry,
      rect: { left: 0, top: 0, width: 1281, height: 800 },
      cssScaleX: 1,
      cssScaleY: 1,
      dpr: 1,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    assert.equal(presenter.present({ width: 240, height: 400 }), true);
    const draws = calls.filter((c) => c[0] === 'drawImage');
    const [, , , , , , dx, dy, dw, dh] = draws[0];
    assert.equal(dx, geometry.drawX);
    assert.equal(dw, geometry.vertices[2] - geometry.drawX);
    assert.equal(dw, 480);
    assert.equal(dh, 800);
    assert.equal(stage.appended[0].style.imageRendering, 'pixelated');
  });

  it('real Chromium without WebGL matches the GL_NEAREST quad at 1463x823 @1.75 (0 differing device pixels)', async () => {
    // libmidas_bridge 0x1a9e34..0x1a9ed0: the fallback must sample exactly
    // texel = floor((p + 0.5 - origin) / scale) across the presented quad.
    const executablePath = chromePath();
    assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
    const { chromium } = await import('playwright-core');
    const server = await startServer();
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    let browser = null;
    let browserNoGl = null;
    try {
      browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
      const ctxGl = await browser.newContext({ viewport: { width: 1463, height: 823 }, deviceScaleFactor: 1.75 });
      const pGl = await ctxGl.newPage();
      await pGl.goto(`${baseUrl}/__grid_test.html`, { waitUntil: 'load' });
      await pGl.waitForFunction(() => globalThis.window.__ready === true);
      await pGl.waitForTimeout(100);
      const glBuf = await pGl.screenshot();
      const glGeom = await pGl.evaluate(() => {
        const s = globalThis.document.querySelector('[data-rop1-presentation]');
        const g = globalThis.window.__layout?.geometry;
        return {
          kind: s?.dataset?.rop1Presentation, styleImg: s?.style?.imageRendering, w: s?.width, h: s?.height,
          drawX: g?.drawX, drawY: g?.drawY, scale: g?.scale, right: g?.vertices?.[2], bottom: g?.vertices?.[5],
        };
      });
      browserNoGl = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-3d-apis'] });
      const ctx2d = await browserNoGl.newContext({ viewport: { width: 1463, height: 823 }, deviceScaleFactor: 1.75 });
      const p2d = await ctx2d.newPage();
      await p2d.goto(`${baseUrl}/__grid_test.html`, { waitUntil: 'load' });
      await p2d.waitForFunction(() => globalThis.window.__ready === true);
      await p2d.waitForTimeout(100);
      const fbBuf = await p2d.screenshot();
      const fbGeom = await p2d.evaluate(() => {
        const s = globalThis.document.querySelector('[data-rop1-presentation]');
        const g = globalThis.window.__layout?.geometry;
        return {
          kind: s?.dataset?.rop1Presentation, styleImg: s?.style?.imageRendering, w: s?.width, h: s?.height,
          drawX: g?.drawX, drawY: g?.drawY, scale: g?.scale, right: g?.vertices?.[2], bottom: g?.vertices?.[5],
        };
      });
      await ctx2d.close();
      const pixelCompare = await pGl.evaluate(async ([glB64, fbB64, geom]) => {
        async function decode(b64) {
          const res = await globalThis.fetch(`data:image/png;base64,${b64}`);
          const bmp = await globalThis.createImageBitmap(await res.blob());
          const oc = new globalThis.OffscreenCanvas(bmp.width, bmp.height);
          const c = oc.getContext('2d');
          c.drawImage(bmp, 0, 0);
          return { w: bmp.width, h: bmp.height, data: c.getImageData(0, 0, bmp.width, bmp.height).data };
        }
        const a = await decode(glB64);
        const b = await decode(fbB64);
        let diffVsGl = 0;
        const n = Math.min(a.data.length, b.data.length);
        for (let i = 0; i < n; i += 4) {
          if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) diffVsGl += 1;
        }
        let diffVsFormula = 0;
        const { drawX, drawY, scale, right, bottom } = geom;
        for (let py = drawY; py < bottom; py += 1) {
          const ty = Math.min(399, Math.max(0, Math.floor((py + 0.5 - drawY) / scale)));
          for (let px = drawX; px < right; px += 1) {
            const tx = Math.min(239, Math.max(0, Math.floor((px + 0.5 - drawX) / scale)));
            const o = (py * b.w + px) * 4;
            const er = tx, eg = ty & 255, eb = ((ty >> 8) * 128) | ((tx ^ ty) & 63);
            if (b.data[o] !== er || b.data[o + 1] !== eg || b.data[o + 2] !== eb) diffVsFormula += 1;
          }
        }
        return { glSize: [a.w, a.h], fbSize: [b.w, b.h], diffVsGl, diffVsFormula };
      }, [glBuf.toString('base64'), fbBuf.toString('base64'), fbGeom]);
      assert.equal(fbGeom.kind, 'nearest2d', 'without WebGL the Canvas2D presenter is used');
      assert.equal(fbGeom.styleImg, 'pixelated', 'the 2D surface requests nearest compositor sampling');
      assert.equal(glGeom.kind, 'nearest', 'with WebGL the quad presenter is used');
      await ctxGl.close();
      assert.equal(pixelCompare.diffVsGl, 0, 'fallback matches the GL_NEAREST quad exactly');
      assert.equal(pixelCompare.diffVsFormula, 0, 'fallback matches texel = floor((p + 0.5 - origin) / scale)');
    } finally {
      await browserNoGl?.close().catch(() => {});
      await browser?.close().catch(() => {});
      await new Promise(r => server.close(r));
    }
  });

  it('layout.onchange re-presents the last frame at the new geometry', () => {
    const g1 = rop1DisplayGeometry(2560, 1440);
    const calls = [];
    const stage = fakeStage(calls);
    const layout = {
      stage,
      geometry: g1,
      rect: { left: 0, top: 0, width: 1463, height: 823 },
      cssScaleX: 2560 / 1463,
      cssScaleY: 1440 / 823,
      dpr: 1.75,
      onchange: null,
    };
    const presenter = rop1NearestPresenterFor(layout);
    assert.ok(presenter);
    const frame = { width: 240, height: 400 };
    assert.equal(presenter.present(frame), true);
    const before = calls.filter((c) => c[0] === 'drawImage').length;
    // Simulate a resize: layout.geometry changes, then onchange fires.
    const g2 = rop1DisplayGeometry(1281, 800);
    layout.geometry = g2;
    layout.rect = { left: 0, top: 0, width: 1281, height: 800 };
    layout.cssScaleX = 1;
    layout.cssScaleY = 1;
    layout.dpr = 1;
    layout.onchange();
    const after = calls.filter((c) => c[0] === 'drawImage');
    assert.ok(after.length > before, 'onchange re-presented the last frame without a new present() call');
    const [, , , , , , dx, , dw] = after.at(-1);
    assert.equal(dx, g2.drawX, 're-paint uses the new geometry');
    assert.equal(dw, g2.vertices[2] - g2.drawX);
  });
});
