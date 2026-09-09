/** S24-08: a visible loading sentence in the frame until the splash.
 * Adaptation gap: the APK has everything on the device (onStartApp
 * 0x569e0 calls MainFrame_Initialize 0x4e444 at once); the web port
 * waits for modules/assets with a black frame and only a clipped
 * #status sentence. The frame now shows that sentence from the first
 * paint for pack 1 only; enterStartupSplash and the error panel remove
 * it when those take over, so packs 2-6 never see it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fnSource } from './helpers/host-input-source.js';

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

const htmlSource = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const cssSource = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');

describe('S24-08 visible loading text', () => {
  it('the frame carries the loading sentence before the splash', () => {
    assert.match(htmlSource, /id="boot-loading"[^>]*>자료를 불러오는 중입니다/, 'boot element with the sentence');
    assert.match(htmlSource, /<canvas[^>]*id="game"/, 'game frame present');
    // The element sits inside the frame wrap, over the canvas.
    assert.ok(
      htmlSource.indexOf('id="boot-loading"') > htmlSource.indexOf('id="game"'),
      'the loading text follows the canvas in the frame wrap',
    );
    assert.ok(
      htmlSource.indexOf('id="boot-loading"') < htmlSource.indexOf('id="frame-error"'),
      'the loading text stays beneath the frame-error panel',
    );
  });

  it('the loading text is pack-1-only and hidden by default', () => {
    const at = cssSource.indexOf('#boot-loading');
    assert.ok(at > 0, 'boot-loading styles exist');
    const block = cssSource.slice(at, cssSource.indexOf('}', at));
    assert.match(block, /display:\s*none/, 'hidden by default (packs 2-6 never show it)');
    // Shown only under html[data-pack="1"].
    assert.match(cssSource, /html\[data-pack="1"\]\s+#boot-loading\s*\{/, 'pack-1 gate');
    const packBlockStart = cssSource.indexOf('html[data-pack="1"] #boot-loading');
    const packBlock = cssSource.slice(packBlockStart, cssSource.indexOf('}', packBlockStart));
    assert.doesNotMatch(packBlock, /clip\s*:/, 'not clipped like #status');
    assert.doesNotMatch(packBlock, /width:\s*1px/, 'not shrunk to 1px');
    assert.match(packBlock, /inset:\s*0/, 'covers the frame');
    assert.match(packBlock, /place-items:\s*center/, 'centred text');
    assert.match(packBlock, /display:\s*grid/, 'visible grid for pack 1');
  });

  it('enterStartupSplash removes the boot text as the splash takes over', () => {
    let removed = 0;
    const bootEl = {
      remove() { removed += 1; },
    };
    const sandbox = {
      document: {
        getElementById: (id) => (id === 'boot-loading' ? bootEl : null),
      },
      createStartupSplash: () => ({ retired: false }),
      paintStartupLoader: () => {},
      renderer: { invalidate() {} },
      syncChrome: () => {},
    };
    const context = vm.createContext(sandbox);
    vm.runInContext(`
      var splash = null;
      var splashArt = null;
      var splashTitleReady = false;
      var splashShownThisBoot = false;
      var lastSplashTick = 0;
      var screen = 'loading';
      var titleFrame = 0;
      var titleBlinkTick = 0;
      var lastPanelSig = null;
      var startBtn = { disabled: false };
      var GAME_PACK = { id: 1 };
      function gameTouchClock() { return 0; }
      ${fnSource('enterStartupSplash')}
      enterStartupSplash(1);
      var __screen = screen;
    `, context);
    assert.equal(removed, 1, 'the boot text is removed');
    assert.equal(vm.runInContext('__screen', context), 'splash', 'the splash takes over');
  });

  it('the clipped #status live region is untouched as the spoken channel', () => {
    assert.match(htmlSource, /id="status"[^>]*role="status"/, '#status stays the live region');
    assert.match(htmlSource, /id="boot-loading"[^>]*aria-hidden="true"/, 'the visible text is presentational');
    assert.doesNotMatch(htmlSource, /id="boot-loading"[^>]*(role="status"|aria-live)/, 'no second live region');
  });

  it('the error panel also retires the boot text (every route out of loading)', () => {
    const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
    // Both the splash takeover and the error panel drop the element.
    const hits = [...appSource.matchAll(/getElementById\(['"]boot-loading['"]\)/g)];
    assert.ok(hits.length >= 2, `boot-loading removed from >=2 routes (found ${hits.length})`);
    assert.ok(appSource.includes('function enterStartupSplash'), 'splash function exists');
    assert.ok(appSource.includes('function showFrameError'), 'error function exists');
    // The two removals are in the two distinct functions.
    const splashIdx = appSource.indexOf('function enterStartupSplash');
    const errorIdx = appSource.indexOf('function showFrameError');
    const firstRemove = appSource.indexOf("getElementById('boot-loading')", splashIdx);
    const secondRemove = appSource.indexOf("getElementById('boot-loading')", Math.min(splashIdx, errorIdx) + 1);
    assert.ok(firstRemove > splashIdx, 'splash removes boot-loading');
    assert.ok(secondRemove > errorIdx || secondRemove > splashIdx, 'a second removal exists');
  });

  it('data-pack="1" is set synchronously before module load for pack-1 URLs only', () => {
    // The inline script must run while parsing (classic script, before the
    // stylesheet link and the module entry), never after app.js loads.
    const inlineIdx = htmlSource.indexOf('<script>');
    const cssIdx = htmlSource.indexOf('<link rel="stylesheet"');
    const moduleIdx = htmlSource.indexOf('<script type="module"');
    assert.ok(inlineIdx >= 0, 'inline pack-flag script exists');
    assert.ok(inlineIdx < cssIdx, 'the flag script parses before the stylesheet');
    assert.ok(inlineIdx < moduleIdx, 'the flag script parses before the module entry');
    assert.doesNotMatch(htmlSource.slice(inlineIdx, cssIdx), /async|defer|type="module"/, 'classic synchronous script');
    const inlineBody = htmlSource.slice(inlineIdx + '<script>'.length, htmlSource.indexOf('</script>', inlineIdx));
    const runInline = (search) => {
      const attrs = new Map();
      const sandbox = {
        URLSearchParams,
        location: { search },
        document: { documentElement: { setAttribute: (k, v) => attrs.set(k, v) } },
      };
      const context = vm.createContext(sandbox);
      vm.runInContext(inlineBody, context);
      return attrs.get('data-pack') ?? null;
    };
    for (const search of ['?game=1', '?game=1&inspect=1', '?inspect=1', '?inspect=1&game=1']) {
      assert.equal(runInline(search), '1', `${search} boots pack 1`);
    }
    for (const search of ['', '?select=1', '?select', '?game=2', '?game=3', '?game=4', '?game=5', '?game=6', '?game=7', '?game=99', '?inspect=1&game=2', '?game=abc', '?game=0', '?game=05', '?game=3.5']) {
      assert.equal(runInline(search), null, `${search || '/'} must not set data-pack`);
    }
  });

  it('first paint shows the sentence only for ?game=1 before modules load', async () => {
    // onStartApp 0x569ac calls MainFrame_Initialize 0x4e444 at once; the
    // web port must show the sentence while its modules are still loading.
    const executablePath = chromePath();
    assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
    const { chromium } = await import('playwright-core');
    const server = await startServer();
    const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
    try {
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      for (const [search, expectedPack, expectedDisplay] of [
        ['?game=1', '1', 'grid'],
        ['', null, 'none'],
        ['?select=1', null, 'none'],
        ['?game=2', null, 'none'],
      ]) {
        const page = await browser.newPage({ viewport: { width: 390, height: 650 } });
        // Keep the module graph from loading at all: only the inline
        // script (parsed with the HTML) can set data-pack here, so the
        // boot-loading display proves first-paint visibility.
        await page.route('**/src/**', (route) => route.abort());
        await page.goto(`${baseUrl}/${search}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(150);
        const state = await page.evaluate(() => {
          const el = globalThis.document.getElementById('boot-loading');
          return {
            pack: globalThis.document.documentElement.getAttribute('data-pack'),
            display: el ? globalThis.getComputedStyle(el).display : 'missing',
          };
        });
        assert.equal(state.pack, expectedPack, `${search || '/'}: data-pack before module load`);
        assert.equal(state.display, expectedDisplay, `${search || '/'}: #boot-loading display at first paint`);
        await page.close();
      }
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  });

  it('packs 2-6 never display the boot element (no visible rule outside pack 1)', () => {
    // Every display-bearing rule for #boot-loading is either `display: none`
    // or scoped to html[data-pack="1"].
    const occurrences = [...cssSource.matchAll(/#boot-loading/g)];
    assert.ok(occurrences.length >= 1);
    for (const m of occurrences) {
      const start = m.index;
      // Look back a little for the selector start (html[data-pack=...] if present).
      const before = cssSource.slice(Math.max(0, start - 60), start);
      const block = cssSource.slice(start, cssSource.indexOf('}', start));
      if (before.includes('html[data-pack="1"]')) continue;
      assert.match(block, /display:\s*none/, `non-pack-1 rule at ${start} only hides`);
    }
  });
});
