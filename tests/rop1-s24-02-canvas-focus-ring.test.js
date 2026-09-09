// S24-02: Pack 1 must never paint the browser focus ring around canvas#game —
// in the Canvas2D fallback and during a WebGL context loss too; packs 2-6 keep
// their current styles.
//
// Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
// - MainFrame_Initialize 0x4e444 only initializes display/sound/options
//   (bl 0x27af8 MX_desInit, bl 0x5c860 SM_soundMgrInit, bl 0x5c3c0
//   SM_loadMenuClip, bl 0x5b3f0 OptionMenu_ReadFile, bl 0x5e660
//   nFPS_SetMemCheck, tail-jump b 0x56f04 Network_SMS_Initialize). The
//   guest has no focus state or focus decoration.
// - classes.dex host: the picture is one GLSurfaceView
//   (setFocusable/setFocusableInTouchMode + dispatchKeyEvent; no
//   requestFocus, no focus-highlight call), so nothing frames the
//   240x400 picture.
//
// Port rule:
// In pack 1 (html[data-pack="1"]) a focused canvas#game draws no outline in
// any focus modality (tab, game, pointer, or no flag), in normal play and
// inspect mode. Semantic focus and keyboard input still reach the canvas.
// Packs 2-6 keep the UA :focus-visible ring.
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

test('S24-02: pack-1 focused canvas draws no focus outline in any modality; pack 2 unchanged', async (t) => {
  assert.ok(executablePath, 'a Chromium executable is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(async () => { await browser.close(); });

  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  await page.route('http://s24-02.test/**', (route) => {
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
  <main class="stage">
    <div class="frame-wrap">
      <canvas id="game" width="240" height="400" tabindex="0"></canvas>
    </div>
  </main>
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

  await page.goto('http://s24-02.test/');

  // Keyboard Tab onto the canvas: it is the only focusable element, so a
  // real Tab lands on it and it matches :focus-visible.
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return {
      activeId: globalThis.document.activeElement?.id,
      tabindex: el?.getAttribute('tabindex'),
      matchesFocusVisible: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(focused.activeId, 'game', 'Tab moves semantic focus onto canvas#game');
  assert.equal(focused.tabindex, '0', 'canvas keeps tabindex=0 (focusability retained)');
  assert.equal(focused.matchesFocusVisible, true, 'focused canvas matches :focus-visible on Tab');
  assert.equal(focused.outlineStyle, 'none', 'pack-1 focused canvas draws no focus outline');

  // Keyboard input still reaches the focused canvas (mapped keys work).
  await page.evaluate(() => {
    globalThis.__keys = [];
    globalThis.document.getElementById('game').addEventListener('keydown', (e) => {
      globalThis.__keys.push(e.key);
    });
  });
  await page.keyboard.press('ArrowDown');
  const keys = await page.evaluate(() => globalThis.__keys);
  assert.deepEqual(keys, ['ArrowDown'], 'keydown reaches the focused canvas in pack 1');

  // No ring in any focus modality (focus persists while the attribute changes).
  for (const modality of ['tab', 'game', 'pointer', null]) {
    await page.evaluate((mod) => {
      if (mod) {
        globalThis.document.documentElement.dataset.focusModality = mod;
      } else {
        delete globalThis.document.documentElement.dataset.focusModality;
      }
    }, modality);
    const st = await page.evaluate(() => {
      const el = globalThis.document.getElementById('game');
      const cs = globalThis.getComputedStyle(el);
      return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
    });
    assert.equal(st.matches, true, `canvas still matches :focus-visible in modality ${String(modality)}`);
    assert.equal(st.outlineStyle, 'none', `pack-1 canvas outlineStyle must be none in modality ${String(modality)}`);
  }

  // Inspect mode: same no-ring rule (the pack-1 overlay suppression is not
  // gated on inspect either).
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-inspect', '1');
  });
  const inspect = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
  });
  assert.equal(inspect.matches, true, 'canvas still matches :focus-visible in inspect mode');
  assert.equal(inspect.outlineStyle, 'none', 'pack-1 canvas outlineStyle must be none in inspect mode');

  // Pack 2 keeps the UA ring byte-for-byte (fix is pack-1 scoped only).
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-pack', '2');
    globalThis.document.documentElement.removeAttribute('data-inspect');
    globalThis.document.documentElement.dataset.focusModality = 'tab';
  });
  const pack2 = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
  });
  assert.equal(pack2.matches, true, 'pack-2 canvas matches :focus-visible on Tab');
  assert.notEqual(pack2.outlineStyle, 'none', 'pack 2 keeps its current canvas focus style');
});
