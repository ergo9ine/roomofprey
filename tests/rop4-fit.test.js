/** Pack-4 native frame fit (RoP4): the landscape game in its landscape box.
 *
 *  V4 native evidence (v6 host fit pending W3/W5 — see
 *  .analysis/rop4/spec-fit/DERIVATION.md with an address per step):
 *  classes4.dex MainActivity$GameSurface.onSurfaceChanged (code_off 248280)
 *  computes touchScale = min(w/400, h/240) with centered letterbox margins
 *  (touchMarginX/Y), and onTouchEvent (code_off 246968) projects taps as
 *  (raw-margin)/scale clamped to 0..399 x 0..239. The RoP1 wrapper
 *  (classes1.dex, same method, same shape) carries the transposed constants
 *  min(w/240, h/400) / clamps 0..239 x 0..399 — the shared 240:400 CSS rule
 *  is correct for packs 1-3 and WRONG for pack 4. So: aspect 400:240,
 *  letterbox (uniform scale + page-background bars), no crop, no stretch,
 *  no rotation anywhere in the surface path.
 *
 *  Proof shape (deliberate): the two browser tests below assert the
 *  MEASURED canvas rect (getBoundingClientRect + computed style) in the
 *  phone profile (390x844) and the desktop context (1280x800) — box aspect
 *  equals the native 400:240, scaleX equals scaleY (uniform, named), sizes
 *  pinned. A CSS-string assertion is NOT the proof here; the static
 *  supplements at the end only pin the pack-4 scoping (packs 1-3 keep the
 *  shared 240:400 rule byte-for-byte, and ?game=1 still renders it live).
 *
 *  Needs real Chromium headless (same discovery as scripts/qa-headless.mjs);
 *  fails loudly without one — never a silent skip. No image is ever
 *  opened: geometry numbers only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(fileURLToPath(import.meta.url), '..', '..'));
const PUB = join(ROOT, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/manifest.webmanifest') return join(PUB, 'manifest.webmanifest');
  if (urlPath === '/favicon.ico') return null;
  if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/assets4/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return undefined;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405); res.end(); return;
      }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204); res.end(); return;
      }
      const file = mapUrl(urlPath);
      if (!file) {
        res.writeHead(404); res.end('nf'); return;
      }
      const buf = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      if (req.method === 'GET') res.end(buf);
      else res.end();
    } catch {
      res.writeHead(404); res.end('nf');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

async function findChrome() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const info = await stat(c);
      if (info.isFile()) return c;
    } catch { /* try next */ }
  }
  return null;
}

async function bootPack4ToGame(page) {
  await page.waitForFunction(() => {
    const c = document.getElementById('game');
    return c && c.dataset.game === '4' && c.dataset.rop4State === 'title';
  }, null, { timeout: 45000 });
  // the front-end frames take input only in their idle states (logo / slide-in on the real clock): tap each mirror zone until the
  // next screen is up
  for (const [label, next] of [['터치하여 시작', '시작'], ['시작', '새 게임'], ['새 게임', '슬롯 1'], ['슬롯 1', null]]) {
    const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
    await page.waitForSelector(sel, { timeout: 30000 });
    for (let i = 0; i < 100; i += 1) {
      if (next && await page.$(`#rop4-shell >> button[data-rop4-control="${next}"]`)) break;
      if (!next && await page.evaluate(() => document.getElementById('game')?.dataset.rop4Phase === 'game')) break;
      await page.click(sel, { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(250);
    }
  }
  await page.waitForFunction(() => {
    const c = document.getElementById('game');
    return c && c.width === 400 && c.height === 240 && c.dataset.rop4Phase === 'game';
  }, null, { timeout: 60000 });
}

async function measuredFit(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const cs = getComputedStyle(canvas);
    const wrap = canvas.closest('.frame-wrap');
    const wrapRect = wrap.getBoundingClientRect();
    const wrapStyle = getComputedStyle(wrap);
    const scroller = document.scrollingElement;
    return {
      htmlPack: document.documentElement.getAttribute('data-pack'),
      bitmap: { w: canvas.width, h: canvas.height },
      box: { w: +rect.width.toFixed(2), h: +rect.height.toFixed(2) },
      canvasAspect: cs.aspectRatio,
      wrapBox: { w: +wrapRect.width.toFixed(2), h: +wrapRect.height.toFixed(2) },
      wrapAspect: wrapStyle.aspectRatio,
      scrollH: scroller ? scroller.scrollHeight : null,
      viewportH: window.innerHeight,
    };
  });
}

function assertNativeFit(fit, expectedW, expectedH, label) {
  assert.equal(fit.htmlPack, '4', `${label}: the pack-4 frame flag is set`);
  assert.deepEqual(fit.bitmap, { w: 400, h: 240 }, `${label}: bitmap is the registry 400x240`);
  assert.equal(fit.canvasAspect, '400 / 240', `${label}: canvas presents 400/240`);
  assert.equal(fit.wrapAspect, '400 / 240', `${label}: wrap presents 400/240`);
  const boxAspect = fit.box.w / fit.box.h;
  assert.ok(Math.abs(boxAspect - 400 / 240) < 0.02,
    `${label}: rendered rect aspect equals the native 400:240 (got ${fit.box.w}x${fit.box.h})`);
  const scaleX = fit.box.w / 400;
  const scaleY = fit.box.h / 240;
  assert.ok(Math.abs(scaleX - scaleY) < 0.02,
    `${label}: uniform scale, no stretch (scaleX ${scaleX.toFixed(4)} vs scaleY ${scaleY.toFixed(4)})`);
  assert.ok(Math.abs(fit.box.w - expectedW) < 1.5 && Math.abs(fit.box.h - expectedH) < 1.5,
    `${label}: box pins the native fit (got ${fit.box.w}x${fit.box.h}, want ${expectedW}x${expectedH})`);
  assert.deepEqual([fit.wrapBox.w, fit.wrapBox.h], [fit.box.w, fit.box.h],
    `${label}: canvas fills its wrap exactly (native bars live in the page margins)`);
  assert.ok((fit.scrollH ?? 1e9) <= fit.viewportH + 1,
    `${label}: no page scroll (${fit.scrollH} <= ${fit.viewportH})`);
  return { scaleX, scaleY };
}

let server = null;
let chromePath = null;
let chromiumMod = null;

test.after(async () => {
  if (server) {
    await new Promise((r) => server.close(r));
    server = null;
  }
});

test('rop4 fit harness: local server + real Chromium', async () => {
  server = await startServer();
  chromePath = await findChrome();
  assert.ok(chromePath, 'real Chromium required for the measured-rect proof (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  chromiumMod = await import('playwright-core');
  assert.ok(chromiumMod && chromiumMod.chromium, 'playwright-core loads');
});

test('phone profile (390x844): rendered rect is the native 400:240 letterbox fit', { timeout: 180_000 }, async () => {
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    await bootPack4ToGame(page);
    // ?inspect=1 diagnostic bound: min(92vw, (100vh-24px)*400/240, 480px).
    const fit = await measuredFit(page);
    const { scaleX, scaleY } = assertNativeFit(fit, 358.8, 215.28, 'phone');
    assert.ok(Math.abs(scaleX - 0.897) < 0.03 && Math.abs(scaleY - 0.897) < 0.03,
      `phone: uniform scale pins ~0.897 (got ${scaleX.toFixed(4)}/${scaleY.toFixed(4)})`);
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('desktop context (1280x800): rendered rect is the native 400:240 letterbox fit', { timeout: 180_000 }, async () => {
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
    await bootPack4ToGame(page);
    // ?inspect=1 diagnostic bound: min(92vw, (100vh-24px)*400/240, 480px).
    const fit = await measuredFit(page);
    const { scaleX, scaleY } = assertNativeFit(fit, 480, 288, 'desktop');
    assert.ok(Math.abs(scaleX - 1.2) < 0.03 && Math.abs(scaleY - 1.2) < 0.03,
      `desktop: uniform scale pins 1.2 (got ${scaleX.toFixed(4)}/${scaleY.toFixed(4)})`);
    await ctx.close();
  } finally {
    await browser.close();
  }
});

test('packs 1-3 keep the shared portrait frame, live and in source', { timeout: 120_000 }, async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(join(PUB, 'styles.css'), 'utf8');
  // The shared rules still carry the verified portrait ratio verbatim.
  assert.ok(css.includes('.frame-wrap {') && css.includes('aspect-ratio: 240 / 400'),
    'shared wrap keeps 240/400');
  // Every landscape override is gated behind the pack-4 flag — nothing leaks.
  // (Checked per rule block: the declaration lines carry no selector.)
  let selector = '';
  for (const line of css.split('\n')) {
    const t = line.trim();
    if (t.startsWith('@')) continue; // at-rule wrapper: inner rules checked separately
    if (line.includes('{')) selector = line;
    if (line.includes('400 / 240')) {
      assert.ok(selector.includes('[data-pack="4"]'),
        `landscape rule stays pack-4-scoped (under "${selector.trim().slice(0, 80)}")`);
    }
  }
  // The flag itself is pack-4-only in source ...
  const app = readFileSync(join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(app.includes("GAME_PACK.id === 4") && app.includes("setAttribute('data-pack', '4')"),
    'data-pack is set only for pack id 4');
  // ... and live: ?game=1 boots with NO flag and the portrait box intact.
  assert.ok(server && chromePath, 'harness ready');
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromiumMod.chromium.launch({ executablePath: chromePath, args: ['--no-sandbox'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await page.goto(`${base}/?game=1&inspect=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const c = document.getElementById('game');
      return c && (c.dataset.game === '1' || (document.getElementById('status')?.textContent ?? '').length > 0);
    }, null, { timeout: 45000 });
    const live = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return {
        pack: document.documentElement.getAttribute('data-pack'),
        aspect: getComputedStyle(canvas).aspectRatio,
        box: { w: +r.width.toFixed(1), h: +r.height.toFixed(1) },
      };
    });
    assert.equal(live.pack, null, 'pack 1 carries no data-pack flag');
    assert.equal(live.aspect, '240 / 400', 'pack 1 keeps the portrait box live');
    assert.ok(Math.abs(live.box.w / live.box.h - 240 / 400) < 0.02,
      `pack 1 box stays portrait (got ${live.box.w}x${live.box.h})`);
  } finally {
    await browser.close();
  }
});
