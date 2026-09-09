import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

// MainFrame_isPointInZone 0x4db3c..0x4db68 includes both rectangle edges.
// Menu_ProcessTouchMenuList 0x51ca0..0x51ce4 scans rows from index 0;
// MainFrame_checkScrollBar 0x4de90..0x4de98 checks the upper half first;
// MainFrame_checkPointSelectTwo 0x4ddf0..0x4ddfc checks Yes before No.
// Approved ROP1-B136 (S08-01) makes Pack-1 menu/title/ranking zones strict, so
// ranking and title fresh confirmations' shared x=120 boundary belongs to option 1 (No).
test('S08-12: real scaled DOM clicks retain native priority at shared boundaries', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
    page.setDefaultTimeout(10000);
    await page.route('http://s08.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-pack="1"><head><link rel="stylesheet" href="/public/styles.css"></head><body style="margin:0"><div id="host" style="position:absolute;left:30px;top:30px;width:360px;height:600px"></div></body></html>' });
      if (!/^\/src\/.*\.js$|^\/public\/styles\.css$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(resolve(import.meta.dirname, '..', `.${path}`), 'utf8') });
    });
    await page.goto('http://s08.test/');
    await page.evaluate(async () => {
      window.mods = { menu: await import('/src/ui/native-menu.js'), secondary: await import('/src/ui/native-secondary-menu.js'),
        network: await import('/src/ui/native-network-menu.js'), title: await import('/src/ui/native-title-menu.js') };
      window.mount = (id) => { document.getElementById('host').replaceChildren(); const el = document.createElement('div');
        el.id = id; Object.assign(el.style, { position: 'absolute', inset: '0' }); document.getElementById('host').append(el); return el; };
    });
    const click = async (x, y) => { const b = await page.locator('#host').boundingBox(); await page.mouse.click(b.x + x * b.width / 240, b.y + y * b.height / 400); };
    const results = { tabs: [], help: [], network: null, title: null };
    // page.evaluate runs in the browser: qualify state shared by its callbacks.
    for (const y of [113, 135, 157, 179]) {
      await page.evaluate(() => {
        const m = window.mods.menu; window.ctrl = m.createNativeMenu(); window.ctrl.open(4);
        m.mountNativeMenuLayer(document, window.mount('native-menu-layer'), window.ctrl.snapshot(), {}, null, {
          onTab: t => window.ctrl.touchTab(t), onPoint: p => { const t = m.overviewTabAt(p.x, p.y); if (t >= 0) window.ctrl.touchTab(t); return true; },
        });
      });
      await click(10, y); results.tabs.push(await page.evaluate(() => window.ctrl.snapshot().tab));
    }
    for (const phase of ['nogame', 'ingame']) {
      await page.evaluate(phase => {
        const m = window.mods.secondary; window.helpState = m.createHelpMenu({ topic: 1, page: 2, phase, renderCached: true });
        m.mountHelpMenu(document, window.mount('secondary-menu-layer'), window.helpState, {
          onTouch: (x, y) => { window.helpState = m.helpRenderCached(m.helpTouch(window.helpState, x, y).state); },
        });
      }, phase);
      await click(180, phase === 'nogame' ? 213 : 179); results.help.push(await page.evaluate(() => window.helpState.page));
    }
    await page.evaluate(() => {
      const m = window.mods.network; window.ctrl = m.createNativeNetworkMenu(); window.ctrl.pressKey('ok');
      window.intents = []; m.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), window.ctrl, { onIntent: i => window.intents.push(i.type) });
    });
    await click(120, 230); results.network = await page.evaluate(() => ({ netState: window.ctrl.state.netState, sel: window.ctrl.state.sel, intents: window.intents }));
    await page.evaluate(() => {
      const m = window.mods.title; window.ctrl = m.createNativeTitleMenu({ hasCheckpoint: true,
        checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 }, createdAt: 0, now: () => 10000 });
      window.ctrl.skipTitleGate(); for (const key of ['ok', 'ok', 'up', 'ok', 'left']) window.ctrl.pressKey(key);
      m.mountNativeTitleMenu(document, window.mount('title-layer'), window.ctrl, { nativePointerCoordinates: true });
    });
    await click(120, 260); results.title = await page.evaluate(() => { window.ctrl.commitPaint(window.ctrl.paintIdentity()); return { view: window.ctrl.state.view, sel: window.ctrl.state.confirm?.sel }; });
    assert.deepEqual(results, { tabs: [0, 1, 2, 3], help: [1, 1], network: { netState: 1, sel: 1, intents: [] }, title: { view: 'confirm', sel: 1 } });
    // A programmatic/accessibility click has no physical point and keeps
    // the focused control's semantic action (Yes, even at clientX=0).
    await page.locator('[data-control="fresh-0"]').evaluate(el => el.click());
    assert.equal(await page.evaluate(() => window.ctrl.state.confirm.sel), 0);
    await page.evaluate(() => {
      const m = window.mods.title; window.ctrl = m.createNativeTitleMenu({ hasCheckpoint: true,
        checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 }, createdAt: 0, now: () => 10000 });
      window.ctrl.skipTitleGate(); for (const key of ['ok', 'ok', 'up', 'ok']) window.ctrl.pressKey(key);
      m.mountNativeTitleMenu(document, window.mount('title-layer'), window.ctrl); // other callers keep center activation
    });
    await click(120, 260);
    assert.equal(await page.evaluate(() => { window.ctrl.commitPaint(window.ctrl.paintIdentity()); return window.ctrl.state.view; }), 'new');
  } finally { await browser.close(); }
});
