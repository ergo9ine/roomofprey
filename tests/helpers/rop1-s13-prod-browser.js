// Serves the real pack-1 application (public/index.html + src/entry.js ->
// src/packs/rop1/index.js) in a headless browser. The only in-memory addition
// is an observation probe installed through the pack-1 host boot hook
// (globalThis.__ROP1_ON_HOST_CONTEXT__, called by
// src/packs/rop1/adapters/session.js before the boot lane starts): the app boots
// through its normal title -> New Game flow, and the probe mounts minigame 1
// through the real mountMinigame() handoff. That keeps the production
// document-capture pack1HostBoundary and the shared pack1Gesture in place
// (the pack-1 host stack installs both before any view mounts), so tests can
// drive the genuine host ordering.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');

export async function createProductionDryGame() {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
    .find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 640 }, serviceWorkers: 'block',
    });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Install the probe before any page module runs. The host calls the hook
    // right after installing its lane stack and browser input bindings, so the
    // probe observes the canonical `c.state` / `c.api` seams.
    await page.addInitScript(() => {
      globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
        const mini = () => c.state?.minigame?.mg ?? null;
        globalThis.s13 = {
          state: () => ({
            screen: c.state?.screen?.screen ?? 'loading',
            mini: mini()?.session?.snapshot() ?? null,
            miniReady: mini()?.controller?.ready === true,
            presented: Boolean(mini()?.presentation),
          }),
          mountMini: id => c.api?.mountMinigame?.(id),
          trackedIds: () => c.api?.pack1Gesture?.trackedIds ?? null,
          accepting: () => c.api?.pack1Gesture?.accepting ?? null,
          frameRect: () => mini()?.view?.currentCanvas?.()?.getBoundingClientRect().toJSON() ?? null,
          delivery: () => c.api?.pack1FrameDelivery ?? null,
          ctl: () => mini()?.controller ?? null,
        };
      };
    });
    await page.route('http://s13-prod.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html'
        : path === '/styles.css' ? 'public/styles.css'
          : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) {
        return route.fulfill({ status: 404, body: '' });
      }
      try {
        const body = readFileSync(resolve(root, local));
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg',
          '.mp3': 'audio/mpeg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://s13-prod.test/?game=1');
    await page.waitForFunction(() => globalThis.s13?.state().screen === 'title');
    // Real title menu -> New Game (the flow the other pack-1 browser tests use).
    await page.keyboard.press('ArrowUp');
    for (let i = 0; i < 8
      && await page.evaluate(() => globalThis.s13.state().screen === 'title'); i++) {
      await page.keyboard.press('5');
      await page.waitForTimeout(200);
    }
    await page.waitForFunction(() => globalThis.s13.state().screen === 'game');
    await page.waitForTimeout(400);
    // The game session is live now; mount the real shipped Dry minigame.
    await page.evaluate(() => globalThis.s13.mountMini(1));
    await page.waitForFunction(() => globalThis.s13.state().miniReady === true);
    await page.waitForFunction(() => (globalThis.s13.frameRect()?.width ?? 0) > 0);
    assert.equal((await page.evaluate(() => globalThis.s13.state().mini)).popup, 0);
    // Popup 0 -> interaction through the native key latch: a keydown must
    // span a Process/Render frame, so hold it down across one paint.
    await page.keyboard.down('Enter');
    await page.waitForTimeout(200);
    await page.keyboard.up('Enter');
    await page.waitForFunction(() => globalThis.s13.state().mini?.popup === -1);
    await page.waitForTimeout(150);
    return { page, errors, async close() { await browser.close(); } };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
