/** Packs 1-3 fit guard: the shared stylesheet change for pack 4 must stay
 *  scoped behind `html[data-pack="4"]` and must never move the verified
 *  240:400 portrait geometry of packs 1-3.
 *
 *  Static contract test (no browser): every `400 / 240` declaration must live
 *  in a rule whose selector carries `html[data-pack="4"]`, and every shared
 *  frame rule must keep `240 / 400`. Browser-measured rects are recorded in
 *  `.analysis/fit/packs123.md`; this file locks the scoping so a future edit
 *  cannot silently un-scope it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
const app = readFileSync(join(here, '..', 'src', 'app.js'), 'utf8');

// Split on closing braces: each chunk is "selector(s) { declarations".
const chunks = css.split('}');

test('shared frame rules keep the verified 240:400 portrait ratio', () => {
  assert.ok(css.includes('.frame-wrap'), 'frame-wrap rule present');
  assert.ok(css.includes('canvas#game'), 'canvas rule present');
  const portraitChunks = chunks.filter((c) => c.includes('aspect-ratio: 240 / 400'));
  assert.ok(portraitChunks.length >= 4, `shared 240/400 rules present (got ${portraitChunks.length})`);
  for (const c of portraitChunks) {
    assert.ok(!c.includes('data-pack'), 'shared 240/400 rule is not pack-scoped');
  }
});

test('every 400/240 declaration is scoped behind html[data-pack="4"]', () => {
  const landscapeChunks = chunks.filter((c) => c.includes('400 / 240'));
  assert.ok(landscapeChunks.length > 0, 'pack-4 landscape declarations present');
  for (const c of landscapeChunks) {
    assert.ok(
      c.includes('html[data-pack="4"]'),
      `unscoped 400/240 declaration would leak to packs 1-3: ${c.slice(0, 160)}`,
    );
  }
});

// S22-10: host geometry 0x1a9e64..0x1a9ea4 requires the complete
// Pack-1 frame to fit its available surface, with a dedicated CSS scope.
test('stylesheet frame scopes are limited to packs 1, 4 and 5', () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const refs = [...rules.matchAll(/\[data-pack(="([^"]*)")?\]/g)].map((m) => m[2] ?? '');
  assert.ok(refs.length > 0, 'pack-4 selectors present');
  assert.deepEqual([...new Set(refs)].sort(), ['1', '2', '4', '5']);
});

test('normal-play frame width keeps the 0.6 portrait factor outside pack-4 scope', () => {
  assert.ok(css.includes('calc(100svh * 0.6)'), 'svh portrait fit present');
  assert.ok(css.includes('calc(100dvh * 0.6)'), 'dvh portrait fit present');
});

test('boot sets dedicated frame flags for packs 1, 4, 5 and 6', () => {
  assert.ok(app.includes("setAttribute('data-pack', '4')"), 'pack-4 flag set at boot');
  assert.ok(app.includes('GAME_PACK.id === 4'), 'flag guarded on pack id 4');
  const sets = [...app.matchAll(/setAttribute\('data-pack',\s*'([^']*)'\)/g)].map((m) => m[1]);
  assert.deepEqual(sets, ['4', '5', '6']);
  assert.match(app, /if \(GAME_PACK && \(GAME_PACK\.id === 1 \|\| GAME_PACK\.id === 2\)\) \{\s*document\.documentElement\.setAttribute\('data-pack', String\(GAME_PACK\.id\)\);/,
    'packs 1 and 2 share the portrait safe-area frame flag');
});

// ---------------------------------------------------------------------------
// Measured-rect proof (2026-09-17, recorded in .analysis/fit/packs123.md):
// behaviour cases assert state, never geometry, so a scoped-stylesheet leak
// that restretches packs 1-3 would pass every sweep unnoticed. This test
// boots each of packs 1-3 in the desktop context (1280x800) and the 390x844
// phone profile and asserts the COMPUTED ratio plus the measured rect —
// 240/400 with a uniform scale — and that no html[data-pack="4"] rule
// matches. Needs real Chromium headless; fails loudly without one.
// Geometry numbers only; no image is ever opened.
// ---------------------------------------------------------------------------
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

const ROOT = resolve(join(here, '..'));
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
  if (urlPath.startsWith('/assets/') || urlPath.startsWith('/assets2/')
      || urlPath.startsWith('/assets3/') || urlPath.startsWith('/assets4/')) {
    return join(PUB, urlPath.slice(1));
  }
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return undefined;
}

async function startServer() {
  const { readFile } = await import('node:fs/promises');
  const { extname } = await import('node:path');
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('nf'); return; }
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

let fitServer = null;
let fitChromePath = null;
let fitChromium = null;

test.after(async () => {
  if (fitServer) {
    await new Promise((r) => fitServer.close(r));
    fitServer = null;
  }
});

test('packs 1-3 fit harness: local server + real Chromium', async () => {
  fitServer = await startServer();
  fitChromePath = await findChrome();
  assert.ok(fitChromePath, 'real Chromium required for the measured-rect proof (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  fitChromium = await import('playwright-core');
  assert.ok(fitChromium && fitChromium.chromium, 'playwright-core loads');
});

test('packs 1-3 hold 240/400 uniform in desktop and phone contexts', { timeout: 240_000 }, async () => {
  assert.ok(fitServer && fitChromePath, 'harness ready');
  const base = `http://127.0.0.1:${fitServer.address().port}`;
  const browser = await fitChromium.chromium.launch({ executablePath: fitChromePath, args: ['--no-sandbox'] });
  try {
    for (const pack of [1, 2, 3]) {
      for (const ctxName of ['desktop', 'phone']) {
        const label = `pack ${pack} ${ctxName}`;
        const ctx = ctxName === 'phone'
          ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
          : await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        try {
          await page.goto(`${base}/?game=${pack}`, { waitUntil: 'domcontentloaded' });
          // libmidas_bridge 0x1a9e64..0x1a9ea4 / classes.dex onSurfaceChanged @248280:
          // uniform min(W/240, H/400) portrait fit. Wait for completed app boot
          // (src/entry.js dynamic import -> src/app.js:835-839 + per-pack title mount)
          // rather than index.html's static #status placeholder.
          await page.waitForFunction((p) => {
            const doc = globalThis.document;
            const w = doc.querySelector('.frame-wrap');
            const c = doc.getElementById('game');
            if (!w || !c) return false;
            if (doc.documentElement.getAttribute('data-inspect') !== '0') return false;
            const status = doc.getElementById('status')?.textContent ?? '';
            const frameError = doc.getElementById('frame-error');
            if ((frameError && !frameError.hidden) || status.startsWith('오류')) return true;
            if (p === 1) {
              // S06-V02/S15-01/S17-01: the splash handoff writes no #status
              // sentence in pack 1 (HandsOnFrame_Finalize 0x49098 is silent),
              // so boot-complete is the mounted title controls (non-announced
              // hook), not the status line.
              const stage = doc.querySelector('div[data-native-title-menu]');
              if (!stage) return false;
              return Array.from(stage.querySelectorAll('button[data-control]'))
                .some((b) => b.getAttribute('data-control') === 'title-any');
            }
            if (p === 2) {
              return c.dataset.game === '2' && c.dataset.rop2State === 'title' && Boolean(c.dataset.rop2TitlePhase);
            }
            return c.dataset.game === '3' && c.dataset.rop3State === 'title' && Boolean(c.dataset.rop3TitlePhase);
          }, pack, { timeout: 60000 });
          const m = await page.evaluate(() => {
            const doc = globalThis.document;
            const wrap = doc.querySelector('.frame-wrap');
            const canvas = doc.getElementById('game');
            const frameError = doc.getElementById('frame-error');
            const status = doc.getElementById('status')?.textContent ?? '';
            const rect = (el) => {
              const b = el.getBoundingClientRect();
              return { x: b.x, y: b.y, w: b.width, h: b.height };
            };
            return {
              bootError: (frameError && !frameError.hidden) || status.startsWith('오류') ? status : null,
              dataPack: doc.documentElement.getAttribute('data-pack'),
              pack4match: !!doc.querySelector('html[data-pack="4"] .frame-wrap'),
              wrap: rect(wrap),
              wrapAspect: globalThis.getComputedStyle(wrap).aspectRatio,
              canvas: rect(canvas),
              canvasAspect: globalThis.getComputedStyle(canvas).aspectRatio,
              bitmap: { w: canvas.width, h: canvas.height },
            };
          });
          assert.equal(m.bootError, null, `${label}: boot completed without error`);
          // Packs 1-2 set their portrait safe-area data-pack flag at boot (src/app.js:837-839);
          // pack 3 leaves data-pack unset. No pack-4 flag or rule match: the scope does not leak.
          const expectedPack = pack === 1 || pack === 2 ? String(pack) : null;
          assert.equal(m.dataPack, expectedPack, `${label}: expected data-pack flag`);
          assert.equal(m.pack4match, false, `${label}: no html[data-pack="4"] rule matches`);
          // Computed ratio is the verified portrait contract.
          assert.equal(m.wrapAspect, '240 / 400', `${label}: wrap presents 240/400`);
          assert.equal(m.canvasAspect, '240 / 400', `${label}: canvas presents 240/400`);
          // Backing store is the native 240x400.
          assert.deepEqual(m.bitmap, { w: 240, h: 400 }, `${label}: bitmap is 240x400`);
          // Measured box aspect equals 240/400 with a uniform (single-k) scale.
          const boxAspect = m.canvas.w / m.canvas.h;
          assert.ok(Math.abs(boxAspect - 240 / 400) < 0.02,
            `${label}: rendered rect aspect is 240:400 (got ${m.canvas.w.toFixed(1)}x${m.canvas.h.toFixed(1)})`);
          const kx = m.canvas.w / 240;
          const ky = m.canvas.h / 400;
          assert.ok(Math.abs(kx - ky) < 0.02,
            `${label}: uniform scale, no stretch (got ${kx.toFixed(4)}/${ky.toFixed(4)})`);
          // Pinned sizes: desktop 480x800 @ x400 (k=2.0), phone 390x650 @ y97 (k=1.625).
          const want = ctxName === 'phone' ? { w: 390, h: 650, k: 1.625 } : { w: 480, h: 800, k: 2.0 };
          assert.ok(Math.abs(m.canvas.w - want.w) < 1.5 && Math.abs(m.canvas.h - want.h) < 1.5,
            `${label}: box pins ${want.w}x${want.h} (got ${m.canvas.w.toFixed(1)}x${m.canvas.h.toFixed(1)})`);
          assert.ok(Math.abs(kx - want.k) < 0.03,
            `${label}: scale pins ${want.k} (got ${kx.toFixed(4)})`);
          assert.deepEqual(
            [Math.round(m.wrap.w), Math.round(m.wrap.h)],
            [Math.round(m.canvas.w), Math.round(m.canvas.h)],
            `${label}: canvas fills its wrap exactly`,
          );
        } finally {
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
});
