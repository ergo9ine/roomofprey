// S06-V02: Pack-1 transparent native layers (acquisition popup, title,
// secondary menu, native menu, native choice, ranking, exit) must not paint a
// browser focus rectangle over the game artwork in any focus modality (tab,
// game, pointer, or no flag).
//
// Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
// - EventMgr_setEvtPopup 0x35d3c: constructs a 117x51 popup at logical
//   (61, 131); has no browser focus state or outline.
// - EventMgr_drawEvtPopup 0x362e4: 0x36320..0x3633c fills black alpha 140;
//   0x36340..0x36360 draws the sole 1px border with RGB(100, 100, 100). The
//   original phone has no Tab key and draws no RGB(159, 208, 255) focus ring.
// - EventMgr_increaseItem 0x364e0: calls EventMgr_setEvtPopup(0, 0, item%100).
//
// Port rule:
// In Pack 1 (html[data-pack="1"]), no transparent native layer may draw a
// focus outline over the game image in any modality. Semantic focus and
// keyboard activation (Enter/Space) still work. Packs 2-6 keep their Tab-armed
// outline ring byte-for-byte. Host controls (.controls / .panel) are untouched.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('..', import.meta.url));
const executablePath = [process.env.ROP_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
  .find(path => path && existsSync(path));

test('S06-V02: pack-1 acquisition and native layers suppress focus outline in all modalities', async (t) => {
  assert.ok(executablePath, 'a Chromium executable is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(async () => { await browser.close(); });

  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  await page.route('http://s06-v02.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
<html lang="ko" data-pack="1">
<head>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
  <div class="frame-wrap">
    <div id="acquire-layer"></div>
    <div id="title-layer"><button id="btn-title" type="button">Title</button></div>
    <div id="secondary-menu-layer"><button id="btn-secondary" type="button">Secondary</button></div>
    <div id="native-menu-layer"><button id="btn-native-menu" type="button">Menu</button></div>
    <div id="native-choice-layer"><button id="btn-choice" type="button">Choice</button></div>
    <div id="native-ranking-layer"><button id="btn-ranking" type="button">Ranking</button></div>
    <div id="native-exit-layer"><button id="btn-exit" type="button">Exit</button></div>
  </div>
  <div class="controls"><button id="btn-ctrl" type="button">Control</button></div>
</body>
</html>`,
      });
    }
    const local = path.startsWith('/') ? path.slice(1) : path;
    try {
      const full = resolve(root, local);
      const mime = local.endsWith('.css') ? 'text/css' : 'text/javascript';
      return route.fulfill({ contentType: mime, body: readFileSync(full, 'utf8') });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });

  await page.goto('http://s06-v02.test/');

  // Mount production mountNativeAcquisitionLayer onto #acquire-layer
  await page.evaluate(async () => {
    const { mountNativeAcquisitionLayer } = await import('/src/ui/native-acquisition.js');
    const container = globalThis.document.getElementById('acquire-layer');
    globalThis.acked = false;
    mountNativeAcquisitionLayer(globalThis.document, container, {
      kind: 'native-acquisition',
      name: '핀',
      common: '아이템 입수',
      frame: [61, 131, 117, 51],
    }, {
      onAck: () => { globalThis.acked = true; },
    });
  });

  // 1. Tab focus lands on the acquisition acknowledge control in Pack 1
  await page.keyboard.press('Tab');
  const acquireFocus = await page.evaluate(() => {
    const el = globalThis.document.activeElement;
    const cs = globalThis.getComputedStyle(el);
    return {
      action: el?.getAttribute('data-menu-action'),
      matchesFocusVisible: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(acquireFocus.action, 'acquire-ok', 'Tab lands on acquisition OK control');
  assert.equal(acquireFocus.matchesFocusVisible, true, 'control receives semantic keyboard focus');
  assert.equal(acquireFocus.outlineStyle, 'none', 'Pack 1 acquisition control must draw no focus outline');

  // 2. Keyboard activation: Enter activates the focused button
  await page.keyboard.press('Enter');
  const acked = await page.evaluate(() => globalThis.acked);
  assert.equal(acked, true, 'Enter key activates focused native acquisition control');

  // 3. All transparent native layers in Pack 1 draw no outline across modalities
  const nativeLayerIds = [
    'btn-title',
    'btn-secondary',
    'btn-native-menu',
    'btn-choice',
    'btn-ranking',
    'btn-exit',
  ];

  for (const modality of ['tab', 'game', 'pointer', null]) {
    await page.evaluate((mod) => {
      if (mod) {
        globalThis.document.documentElement.dataset.focusModality = mod;
      } else {
        delete globalThis.document.documentElement.dataset.focusModality;
      }
    }, modality);

    for (const btnId of nativeLayerIds) {
      await page.focus(`#${btnId}`);
      const st = await page.evaluate((id) => {
        const el = globalThis.document.getElementById(id);
        const cs = globalThis.getComputedStyle(el);
        return {
          id,
          outlineStyle: cs.outlineStyle,
        };
      }, btnId);
      assert.equal(st.outlineStyle, 'none', `Pack 1 ${btnId} outlineStyle must be none in modality ${String(modality)}`);
    }
  }

  // 4. Pack 2 retains the Tab-armed focus ring byte-for-byte
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-pack', '2');
    globalThis.document.documentElement.dataset.focusModality = 'tab';
  });

  for (const btnId of nativeLayerIds) {
    await page.focus(`#${btnId}`);
    const st = await page.evaluate((id) => {
      const el = globalThis.document.getElementById(id);
      const cs = globalThis.getComputedStyle(el);
      return {
        id,
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
      };
    }, btnId);
    assert.equal(st.outlineStyle, 'solid', `Pack 2 ${btnId} must retain solid focus outline in Tab modality`);
    assert.equal(st.outlineWidth, '2px', `Pack 2 ${btnId} must retain 2px outline width in Tab modality`);
  }

  // 5. Host controls are untouched: keep visible accent ring on Tab focus in inspect mode
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-inspect', '1');
  });
  await page.focus('#btn-exit');
  await page.keyboard.press('Tab');
  const ctrlFocus = await page.evaluate(() => {
    const el = globalThis.document.activeElement;
    const cs = globalThis.getComputedStyle(el);
    return {
      id: el?.id,
      matches: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(ctrlFocus.id, 'btn-ctrl', 'Tab moves from native layers to host controls');
  assert.equal(ctrlFocus.matches, true, 'Host control matches :focus-visible on Tab');
  assert.equal(ctrlFocus.outlineStyle, 'solid', 'Host control keeps solid focus outline');
  assert.equal(ctrlFocus.outlineWidth, '2px', 'Host control keeps 2px focus outline');
});
