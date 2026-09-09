import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// MIDASKernelManager::createTextures 0x68d28 selects the screen Texture2D
// filter at 0x68d58..0x68d6c: with targetMagFilterType ([kernel+0x640]) zero
// it builds 0x46180000 = 9728.0f = GL_NEAREST; Texture2D::createTexture
// 0x69f64 applies [this+0x74] to both GL_TEXTURE_MIN_FILTER (0x69fd0/0x69fd4
// -> 0x2801) and GL_TEXTURE_MAG_FILTER (0x69ff0 -> 0x2800, argument loaded at
// 0x69fe8). The dex GameSurface.onMeasure 0x3cfec calls setFixedSize(w,h) on
// the first positive measure, so the GL buffer equals the view and the APK
// compositor shows that integer buffer 1:1; nothing filters the finished
// frame again. The port's pack-1 presenter canvas is displayed in a CSS box
// whose device-pixel size is fractional (round(rect*dpr) backing store versus
// rect*dpr CSS device pixels), so the WebGL canvas itself must request
// nearest compositor sampling: image-rendering: pixelated.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function fileFor(urlPath) {
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/') return join(PUB, 'index.html');
  if (urlPath.startsWith('/src/')) {
    const file = resolve(ROOT, urlPath.slice(1));
    return file.startsWith(join(ROOT, 'src') + sep) ? file : null;
  }
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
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

// CSS viewport x DPR. The first three give a device-pixel box that is a
// fraction (412*2.625 = 1081.5, 775*1.25 = 968.75, 1745*1.1 = 1919.5) while
// the presenter buffer is the rounded integer size; the last two are
// device-aligned and must stay binary either way.
const CASES = [
  { width: 412, height: 915, dpr: 2.625, fractional: true },
  { width: 1536, height: 775, dpr: 1.25, fractional: true },
  { width: 1745, height: 900, dpr: 1.1, fractional: true },
  { width: 360, height: 800, dpr: 3, fractional: false },
  { width: 1280, height: 720, dpr: 1, fractional: false },
];

test('S22-01 pack-1 presenter canvas samples the integer GL backbuffer with nearest', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    for (const c of CASES) {
      const label = `${c.width}x${c.height} DPR ${c.dpr}`;
      const page = await browser.newPage({
        viewport: { width: c.width, height: c.height },
        deviceScaleFactor: c.dpr,
      });
      await page.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
      await page.setContent('<html lang="ko" data-pack="1"><body><main class="stage"><div class="frame-wrap">'
        + '<canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
      await page.addStyleTag({ content: cssText });
      const before = await page.evaluate(async () => {
        const { attachRop1Display } = await import('/src/render/rop1-display.js');
        const { rop1NearestPresenterFor } = await import('/src/render/rop1-nearest.js');
        const canvas = globalThis.document.getElementById('game');
        const layout = attachRop1Display(canvas);
        if (!layout) throw new Error('pack-1 display layout unavailable');
        const presenter = rop1NearestPresenterFor(layout);
        if (!presenter) throw new Error('pack-1 nearest presenter unavailable');
        // A 1-texel black/white checkerboard: every visible texel after the
        // native GL_NEAREST magnify is exactly black or exactly white.
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(240, 400);
        for (let y = 0; y < 400; y += 1) {
          for (let x = 0; x < 240; x += 1) {
            const i = (y * 240 + x) * 4;
            const value = (x + y) & 1 ? 255 : 0;
            image.data[i] = value;
            image.data[i + 1] = value;
            image.data[i + 2] = value;
            image.data[i + 3] = 255;
          }
        }
        ctx.putImageData(image, 0, 0);
        presenter.present(canvas);
        await new Promise(r => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(r)));
        const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
        const rect = visible.getBoundingClientRect();
        const dpr = globalThis.devicePixelRatio;
        return {
          imageRendering: globalThis.getComputedStyle(visible).imageRendering,
          buffer: [visible.width, visible.height],
          box: [rect.left, rect.top, rect.width, rect.height],
          deviceBox: [rect.width * dpr, rect.height * dpr],
        };
      });
      const shotB64 = (await page.screenshot()).toString('base64');
      const counted = await page.evaluate(async ({ shot, box, dpr }) => {
        const img = new globalThis.Image();
        img.src = 'data:image/png;base64,' + shot;
        await img.decode();
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        // Interior of the presenter box: skip the fractional element edge
        // halo so the count only measures the composited frame itself.
        const inset = Math.ceil(3 * dpr);
        const x0 = Math.max(0, Math.floor(box[0] * dpr) + inset);
        const y0 = Math.max(0, Math.floor(box[1] * dpr) + inset);
        const x1 = Math.min(canvas.width, Math.ceil((box[0] + box[2]) * dpr) - inset);
        const y1 = Math.min(canvas.height, Math.ceil((box[1] + box[3]) * dpr) - inset);
        const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
        let nonBinary = 0, checked = 0;
        for (let i = 0; i < data.length; i += 4) {
          checked += 1;
          const binary = (data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0)
            || (data[i] === 255 && data[i + 1] === 255 && data[i + 2] === 255);
          if (!binary) nonBinary += 1;
        }
        return { nonBinary, checked, size: [canvas.width, canvas.height] };
      }, { shot: shotB64, box: before.box, dpr: c.dpr });
      assert.ok(counted.checked > 1000, `${label}: measured too few pixels`);
      assert.equal(counted.nonBinary, 0,
        `${label}: presenter frame is filtered by the compositor (${counted.nonBinary}/${counted.checked} non-binary,`
        + ` box ${before.deviceBox[0]}x${before.deviceBox[1]} device px vs buffer ${before.buffer[0]}x${before.buffer[1]})`);
      assert.equal(before.imageRendering, 'pixelated', `${label}: presenter computed image-rendering`);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
});
