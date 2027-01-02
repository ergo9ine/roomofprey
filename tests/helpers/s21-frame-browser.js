import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

export async function frameBrowser(t) {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
    .find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('http://s21.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (['/src/packs/rop1/presentation/ui/busy-frame.js', '/src/packs/rop1/presentation/ui/native-overlay-scale.js'].includes(path)) {
      return route.fulfill({ contentType: 'text/javascript',
        body: readFileSync(new URL(`../..${path}`, import.meta.url), 'utf8') });
    }
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <body><main id="margin" style="padding:30px;width:300px">
        <canvas id="game" width="240" height="400"></canvas>
      </main><button id="sound"><span>sound</span></button>
      <button id="fullscreen"><span>fullscreen</span></button>
      <button id="pause"><span>pause</span></button>
      <a id="link" href="#shell">shell link</a><input id="input">
      <div role="dialog"><span id="dialog-text">dialog</span></div>` });
  });
  await page.goto('http://s21.test/');
  await page.evaluate(async () => {
    const { createBusyFrame, installBusyFrameInput } = await import('/src/packs/rop1/presentation/ui/busy-frame.js');
    const canvas = globalThis.document.querySelector('#game');
    globalThis.effects = [];
    globalThis.frame = createBusyFrame();
    installBusyFrameInput({ owner: globalThis.document, frame: globalThis.frame,
      isGuestKey: event => ['ArrowRight', 'Enter'].includes(event.key), pointerTarget: () => canvas });
    for (const id of ['sound', 'fullscreen', 'pause', 'link']) {
      globalThis.document.getElementById(id).addEventListener('click', () => globalThis.effects.push(id));
    }
    for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
      canvas.addEventListener(type, event => {
        if (type === 'pointerdown' && event.button !== 0) return;
        globalThis.effects.push(type);
      });
    }
    globalThis.beginFrame = () => { globalThis.owner = globalThis.frame.begin(); };
    globalThis.finishFrame = () => {
      canvas.getContext('2d').fillRect(0, 0, 240, 400);
      globalThis.frame.finish(globalThis.owner);
    };
  });
  return page;
}
