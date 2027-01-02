// Serves the real pack-1 application (public/index.html + src/entry.js ->
// src/packs/rop1/index.js) in a headless browser and stops at the native title
// main menu with the last row (게임종료) selected. The only in-memory addition
// is an observation probe installed through the pack-1 host boot hook
// (globalThis.__ROP1_ON_HOST_CONTEXT__, called by
// src/packs/rop1/adapters/session.js before the boot lane starts); all input, host
// routing and rendering stay intact.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');

async function launch() {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
    .find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  return chromium.launch({ executablePath, headless: true });
}

export async function createS23Browser() {
  const browser = await launch();
  return {
    // Boot the shipped title screen, dismiss the splash and select row 4.
    async title() {
      const page = await browser.newPage({
        viewport: { width: 480, height: 860 }, serviceWorkers: 'block',
      });
      page.setDefaultTimeout(30000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.addInitScript(() => {
          globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
            globalThis.s23 = {
              state: () => {
                const overlay = c.state?.terminal?.exitOverlay ?? null;
                return {
                  screen: c.state?.screen?.screen ?? 'loading',
                  frame: c.state?.screen?.gameFrame ?? 0,
                  view: c.state?.title?.titleMenu?.state?.view ?? null,
                  mainSelected: c.state?.title?.titleMenu?.state?.mainSelected ?? null,
                  exit: overlay ? {
                    hidden: overlay.layer.hidden,
                    z: getComputedStyle(overlay.layer).zIndex,
                    instruction: overlay.layer.querySelector('p')?.textContent ?? null,
                    button: overlay.layer.querySelector('[data-control="exit-return"]')?.textContent ?? null,
                  } : null,
                  ranking: c.state?.terminal?.rankingOverlay != null,
                  busy: Boolean(c.api?.pack1FrameDelivery?.busy
                    || c.api?.frameLoop?.nativeTimer?.busy
                    || c.api?.paintOwner?.()?.busy?.()),
                };
              },
              frameRect: () => document.querySelector('.frame-wrap').getBoundingClientRect().toJSON(),
              exitStageCount: () => document.querySelectorAll('[data-native-exit-adapter]').length,
              presenter: () => {
                const main = document.querySelector('main.stage');
                const canvases = [...main.querySelectorAll('canvas')];
                return canvases.map(canvas => ({
                  id: canvas.id,
                  pointerEvents: getComputedStyle(canvas).pointerEvents,
                  zIndex: getComputedStyle(canvas).zIndex,
                }));
              },
            };
          };
        });
        await page.route('http://s23-exit.test/**', route => {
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
            return route.fulfill({
              contentType: mime[extname(local)] ?? 'application/octet-stream', body,
            });
          } catch { return route.fulfill({ status: 404, body: '' }); }
        });
        await page.goto('http://s23-exit.test/?game=1');
        // TitleFrame_KeyPressed 0x5e1e8..0x5e204 returns while the Process
        // counter is <= 9; wait for the real gate (host getProcessFrame:
        // () => c.state.screen.gameFrame).
        await page.waitForFunction(() => {
          const state = globalThis.s23?.state();
          return state?.screen === 'title' && state.frame > 9 && !state.busy;
        });
        // Splash -> main menu, then the last row (native index 4 = 게임종료).
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => globalThis.s23.state().view === 'main');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => globalThis.s23.state().mainSelected === 4);
        await page.waitForTimeout(120);
        return { page, errors };
      } catch (error) {
        await page.close().catch(() => {});
        throw error;
      }
    },
    async close() { await browser.close(); },
  };
}

/** Decode a frame screenshot into RGBA bytes through the page's own canvas. */
export async function framePixels(page) {
  const shot = await page.locator('.frame-wrap').screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return {
      width: image.width,
      height: image.height,
      data: [...context.getImageData(0, 0, image.width, image.height).data],
    };
  }, shot.toString('base64'));
}

/** Mean absolute luminance difference between two equal frame captures. */
export function frameDifference(before, after) {
  assert.equal(before.data.length, after.data.length, 'frame captures must match');
  const count = before.data.length / 4;
  let sum = 0;
  let changed = 0;
  for (let index = 0; index < before.data.length; index += 4) {
    const left = 0.2126 * before.data[index] + 0.7152 * before.data[index + 1] + 0.0722 * before.data[index + 2];
    const right = 0.2126 * after.data[index] + 0.7152 * after.data[index + 1] + 0.0722 * after.data[index + 2];
    const delta = Math.abs(left - right);
    sum += delta;
    if (delta > 25) changed += 1;
  }
  return { meanAbsolute: sum / count, changedFraction: changed / count };
}
