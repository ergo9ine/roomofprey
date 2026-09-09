import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');
const probe = `
window.s21App = {
  snapshot: () => ({ screen, appHidden, guestPaused: pack1FrameDelivery.guestPaused,
    busy: pack1FrameDelivery.busy, counter: splash?.counter ?? null,
    loadWhat: splash?.loadWhat ?? null, halt: !!halt }),
  visibility(hidden) {
    Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  },
  halt(value) { halt = value ? new Error('test readiness boundary') : null; },
  pump() {
    window.s21Time = Math.max(window.s21Time ?? 0, performance.now()) + 60;
    window.s21Wall += 60;
    const callbacks = window.s21Rafs.splice(0);
    for (const fn of callbacks) fn(window.s21Time);
  },
};`;

export async function appBrowser(t, { holdBoot = false, extraProbe = '' } = {}) {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
    .find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(() => {
    // currentTime 0x690b8 and Approved ROP1-B66's monotonic frame clock
    // advance together when tests pump synthetic 60ms frames.
    const rawPerfNow = globalThis.performance.now.bind(globalThis.performance);
    globalThis.s21Time = rawPerfNow();
    globalThis.performance.now = () => {
      globalThis.s21Time = Math.max(globalThis.s21Time, rawPerfNow());
      return globalThis.s21Time;
    };
    globalThis.s21Wall = Date.now();
    Date.now = () => globalThis.s21Wall;
    globalThis.s21Rafs = [];
    globalThis.requestAnimationFrame = fn => globalThis.s21Rafs.push(fn);
    globalThis.cancelAnimationFrame = () => {};
  });
  let releaseBoot;
  const boot = new Promise(resolveBoot => { releaseBoot = resolveBoot; });
  await page.route('http://s21-app.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (holdBoot && path === '/assets/manifest.json') await boot;
    const file = path === '/' ? resolve(root, 'public/index.html')
      : resolve(root, path.startsWith('/src/') ? `.${path}` : `public${path}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    let body = readFileSync(file);
    if (path === '/src/app.js') body = Buffer.from(body.toString('utf8') + probe + extraProbe);
    const contentType = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
      '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });
  await page.goto('http://s21-app.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.s21App, undefined, { polling: 10 });
  return { page, errors, releaseBoot, async pump(count = 8) {
    for (let i = 0; i < count; i++) {
      await page.evaluate(() => window.s21App.pump());
      await page.waitForFunction(() => !window.s21App.snapshot().busy, undefined, { polling: 10 });
    }
  } };
}
