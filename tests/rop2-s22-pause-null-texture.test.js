/** S22-05: pack 2 reproduces the original pause/resume LCD texture lifecycle.
 *
 * Native (`libroomofprey2.arm32`):
 *  - Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58 calls
 *    MIDASKernelManager deleteTextures at 0x7cf84 and deinitializes GL.
 *  - nativeResumeApp @0x7cfa4 reinitializes projection at 0x7cfc8 and calls
 *    createTextures @0x806f0 at 0x7cfd0; Texture2D::createTexture @0x819c8
 *    passes NULL data to glTexImage2D at 0x81a84..0x81a8c. No
 *    glTexSubImage2D restores the pre-hide LCD.
 *  - MainFrame_ShowNotify @0x5c048 arms the first callback with a 10 ms delay
 *    (MyTimer_setTimer @0x68c04 -> 0x68c34); onDrawFrame can draw the freshly
 *    allocated texture before that callback uploads the game frame.
 *
 * WebGL defines NULL texture storage as zeroes, so pack 2 must show that
 * zero-filled allocation (black) across resume and must not prime the texture
 * from the retained Canvas2D frame. Pack 1's approved ROP1-B106 behaviour is
 * unchanged.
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

test('S22-05 pack 2 resume presents the newly allocated NULL texture, not the pre-hide LCD', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 384, height: 642 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      globalThis.__s22p = { draws: 0, allocs: 0, uploads: 0, deletes: 0, hidden: false };
      Object.defineProperty(globalThis.document, 'hidden', {
        configurable: true,
        get: () => globalThis.__s22p.hidden,
      });
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const isRop2 = (gl) => gl?.canvas?.dataset?.rop2Presentation === 'nearest';
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        if (isRop2(this)) globalThis.__s22p.draws += 1;
        return draw.apply(this, args);
      };
      const texImage = proto.texImage2D;
      proto.texImage2D = function (...args) {
        if (isRop2(this) && args.length === 9 && args[8] === null) globalThis.__s22p.allocs += 1;
        return texImage.apply(this, args);
      };
      const texSub = proto.texSubImage2D;
      proto.texSubImage2D = function (...args) {
        if (isRop2(this)) globalThis.__s22p.uploads += 1;
        return texSub.apply(this, args);
      };
      const del = proto.deleteTexture;
      proto.deleteTexture = function (...args) {
        if (isRop2(this)) globalThis.__s22p.deletes += 1;
        return del.apply(this, args);
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?game=2`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 384 && canvas?.height === 642 && globalThis.__s22p.draws > 0;
    }, null, { timeout: 60000 });
    // A real drawn frame must be on the physical surface before pausing.
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      if (lit > 8) {
        // Freeze the pump in the same task that observed the lit frame so the
        // retained lastFrame is this frame, not a later transition.
        globalThis.requestAnimationFrame = () => 0;
        return true;
      }
      return false;
    }, null, { timeout: 60000 });

    const restoreProbe = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const before = { ...globalThis.__s22p };
      const ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
      await new Promise((resolve) => setTimeout(resolve, 50));
      ext.restoreContext();
      await new Promise((resolve) => setTimeout(resolve, 250));
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      return { lit, before, after: { ...globalThis.__s22p } };
    });
    assert.equal(restoreProbe.lit, 0,
      'context restoration draws the recreated NULL texture instead of priming lastFrame');
    assert.equal(restoreProbe.after.uploads, restoreProbe.before.uploads,
      'context restoration performs no glTexSubImage2D upload for pack 2');
    assert.ok(restoreProbe.after.allocs > restoreProbe.before.allocs,
      'context restoration allocates the NULL texture (createTexture 0x819c8)');

    await page.evaluate(() => { globalThis.requestAnimationFrame = () => 0; });
    const pauseProbe = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const before = { ...globalThis.__s22p };
      globalThis.__s22p.hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      globalThis.__s22p.hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      return { lit, before, after: { ...globalThis.__s22p } };
    });
    assert.equal(pauseProbe.lit, 0,
      'resume shows the zero-filled recreated texture until the next game-frame upload');
    assert.equal(pauseProbe.after.uploads, pauseProbe.before.uploads,
      'pause/resume never re-uploads the retained Canvas2D frame');
    assert.ok(pauseProbe.after.deletes > pauseProbe.before.deletes,
      'pause deletes the LCD texture (nativePauseApp 0x7cf84)');
    assert.ok(pauseProbe.after.allocs >= pauseProbe.before.allocs + 2,
      'hide and show each allocate NULL texture storage (createTextures 0x806f0)');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
