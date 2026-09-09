import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

// MainFrame_isPointInZone 0x4db48..0x4db68 includes right/bottom edges in the APK;
// MainFrame_checkPointSelectTwo 0x4ddf0/0x4de14 gives shared x120 to Yes in the APK.
// NetMenu_checkTouchPoint 0x58320 checks cancel before those options.
// Approved ROP1-B136 (S08-01): strict upper bounds across Pack-1 menu/title/ranking
// zones give shared x120 to No, end Yes/No at x119/x174 and y250, end cancel at
// (237, 397), and make title ranking row3 end at y239 (y240 is rejected).
test('S23-04: real ranking/title pointer edges reach the controller at every scale', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
    await page.route('http://s23.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-pack="1"><head><link rel="stylesheet" href="/public/styles.css"></head><body style="margin:0"><div id="host" style="position:absolute;left:30px;top:30px;width:240px;height:400px"></div></body></html>' });
      if (!/^\/src\/.*\.js$|^\/public\/styles\.css$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(resolve(import.meta.dirname, '..', `.${path}`)) });
    });
    await page.goto('http://s23.test/');
    await page.evaluate(async () => {
      window.network = await import('/src/ui/native-network-menu.js');
      window.title = await import('/src/ui/native-title-menu.js');
      window.mount = id => {
        window.mounted?.unmount();
        const host = document.getElementById('host'); host.replaceChildren();
        const layer = document.createElement('div'); layer.id = id;
        Object.assign(layer.style, { position: 'absolute', inset: '0' }); host.append(layer); return layer;
      };
    });
    for (const width of [240, 348, 360]) {
      await page.locator('#host').evaluate((el, width) => { el.style.width = `${width}px`; el.style.height = `${width * 400 / 240}px`; }, width);
      const click = async (x, y) => {
        const b = await page.locator('#host').boundingBox();
        // Mouse click client coordinates are integer screen pixels. Pick
        // the first such pixel that projects into the requested PointXY.
        await page.mouse.click(Math.ceil(b.x + x * b.width / 240 - 1e-7), Math.ceil(b.y + y * b.height / 400 - 1e-7));
      };
      for (const netState of [1, 3]) {
        for (const [x, y, sel, intent] of [
          [119, 226, 0, null], [90, 250, 0, null],
          [120, 226, 1, null], [174, 226, 1, null], [174, 250, 1, null], [237, 397, 0, 'return-main'],
          [90, 251, 0, null], [175, 226, 0, null], [175, 251, 0, null], [238, 398, 0, null],
          [176, 226, 0, null], [90, 252, 0, null], [239, 398, 0, null],
        ]) {
          await page.evaluate(netState => {
            const c = window.ctrl = window.network.createNativeNetworkMenu({ packId: 1, deferTouch: true });
            c.pressKey('ok'); if (netState === 3) c.pressKey('ok');
            window.mounted = window.network.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), c);
          }, netState);
          await click(x, y);
          const result = await page.evaluate(() => {
            const c = window.ctrl;
            c.commitPaint(c.paintIdentity());
            return { sel: c.state.sel, intent: c.consumePaintIntent()?.type ?? null, netState: c.state.netState };
          });
          const nextState = netState === 1 && x >= 65 && x < 120 && y >= 226 && y < 251 ? 3 : netState;
          assert.deepEqual(result, { sel: netState === 3 ? 0 : sel, intent, netState: nextState }, `width${width} page${netState} (${x},${y})`);
        }
      }
      for (const [y, expected] of [[239, 'open-ranking'], [240, null]]) {
        await page.evaluate(() => {
          const c = window.ctrl = window.title.createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
          c.skipTitleGate(); c.pressKey('ok'); for (let i = 0; i < 3; i++) c.pressKey('down');
          window.intents = [];
          window.mounted = window.title.mountNativeTitleMenu(document, window.mount('title-layer'), c, {
            nativePointerCoordinates: true, onIntent: intent => window.intents.push(intent.type),
          });
        });
        await click(120, y);
        const intents = await page.evaluate(() => {
          const c = window.ctrl; c.commitPaint(c.paintIdentity());
          const intent = c.consumePaintIntent?.(); if (intent) window.intents.push(intent.type);
          return window.intents;
        });
        assert.deepEqual(intents, expected ? [expected] : [], `title ranking bottom ${y} at width${width}`);
      }
      // Accessibility activation keeps the focused option's semantic center.
      await page.evaluate(() => {
        const c = window.ctrl = window.network.createNativeNetworkMenu({ packId: 1, deferTouch: true }); c.pressKey('ok');
        window.mounted = window.network.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), c);
      });
      await page.locator('[data-control="network-opt-1"]').evaluate(el => el.click());
      assert.equal(await page.evaluate(() => { const c = window.ctrl; c.commitPaint(c.paintIdentity()); return c.state.sel; }), 1);
    }
  } finally { await browser.close(); }
});
