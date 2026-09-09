/** Overlay paint proof (packs 2/3): isolated browser cases, own harness.
 *
 *  Owns ONLY this file (plus tests/headless/overlay-paint.mjs and the
 *  fixture it loads). Runs each pack case individually by name against a
 *  local static server + real Chromium headless. Never opens/views an
 *  image: assertions are draw records, getImageData counts, geometry and
 *  session state. No screenshots.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OVERLAY_PAINT_TARGETS,
  assertOverlayPaintReport,
} from './headless/overlay-paint.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(join(here, '..'));
const PUB = join(ROOT, 'public');
const HEADLESS = join(ROOT, 'tests', 'headless');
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
  if (urlPath.startsWith('/assets/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets2/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets3/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/assets4/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  if (urlPath.startsWith('/__qa__/')) return join(HEADLESS, decodeURIComponent(urlPath.slice('/__qa__/'.length)));
  return undefined;
}

async function startServer() {
  const { readFile } = await import('node:fs/promises');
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

let paintServer = null;
let paintChromePath = null;
let paintChromium = null;

test.after(async () => {
  if (paintServer) {
    await new Promise((r) => paintServer.close(r));
    paintServer = null;
  }
});

test('overlay paint harness: local server + real Chromium', async () => {
  paintServer = await startServer();
  paintChromePath = await findChrome();
  assert.ok(paintChromePath, 'real Chromium required (install Chrome or set QA_HEADLESS_CHROME_PATH)');
  paintChromium = await import('playwright-core');
  assert.ok(paintChromium && paintChromium.chromium, 'playwright-core loads');
});

async function runPack(pack) {
  assert.ok(paintServer && paintChromePath, 'harness ready');
  const target = OVERLAY_PAINT_TARGETS[pack];
  const base = `http://127.0.0.1:${paintServer.address().port}`;
  const browser = await paintChromium.chromium.launch({ executablePath: paintChromePath, args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    try {
      await page.goto(`${base}/__qa__/overlay-paint-fixture.html?pack=${pack}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__qa && window.__qa.done === true, null, { timeout: 60000 });
      const report = await page.evaluate(() => window.__qa);
      assertOverlayPaintReport(pack, report);
      return report;
    } finally {
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}

test('pack 2 room 2 overlay paints non-black pixels (blank under the old index reading)', { timeout: 120_000 }, async () => {
  const report = await runPack(2);
  assert.equal(report.names.definition, 'sao/SPR_AO_43');
  assert.equal(report.names.container, 'iao/IMG_AO_43');
});

test('pack 3 room 2 overlay paints non-black pixels via its own MGR_AO_ resolver (blank before the wiring)', { timeout: 120_000 }, async () => {
  const report = await runPack(3);
  assert.equal(report.names.definition, 'sao/SPR_AO_03');
  assert.equal(report.names.container, 'iao/MGR_AO_03');
});
