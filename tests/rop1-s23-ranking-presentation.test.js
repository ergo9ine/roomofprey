import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { hostFunctions, hostContext } from './helpers/s07-host.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';

// app.js host, real bitmap font, original extracted art and RGB565 display.
// NetMenu_Render 0x587e8 draws pages 5/0/1/2 into the display buffer;
// timerCB 0x56898 calls MainFrame_Render, then 0x568c4 flushes the full LCD
// through CUSTOM_grpFlushLcd 0x2b808 -> MC_grpFlushLcd 0x64574.
test('S23-09: all ranking pages reach the visible canvas and browser screenshot', async t => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 }, deviceScaleFactor: 1 });
    await page.route('http://s23.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><canvas id="game" width="240" height="400"></canvas></body>' });
      if (!/^\/(src\/.*\.js|assets\/.*\.(json|png))$/.test(path) || path.includes('..')) return route.abort();
      const file = resolve(import.meta.dirname, '..', `.${path.startsWith('/assets/') ? '/public' : ''}${path}`);
      return route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : path.endsWith('.json') ? 'application/json' : 'image/png', body: readFileSync(file) });
    });
    await page.goto('http://s23.test/');
    await page.evaluate(async source => {
      const [{ Renderer }, { createBitmapFont }, network, render, { getNetworkText }, { getRtcm }] = await Promise.all([
        import('/src/render/renderer.js'), import('/src/render/font.js'), import('/src/ui/native-network-menu.js'),
        import('/src/render/native-network-menu.js'), import('/src/resources/native-network-text.js'), import('/src/resources/native-menu-text.js'),
      ]);
      const [manifest, spriteData, fontData] = await Promise.all(['manifest', 'sprites', 'font'].map(async name => (await fetch(`/assets/${name}.json`)).json()));
      const renderer = new Renderer(document.getElementById('game'), { nativeRgb565Presentation: true });
      renderer.setFont(createBitmapFont(fontData));
      renderer.ctx.fillStyle = '#294052'; renderer.ctx.fillRect(0, 0, 240, 400); renderer.present();
      const controller = network.createNativeNetworkMenu({ packId: 1, deferTouch: true, readLocalRank: () => 100 });
      const receipts = [];
      const state = {
        GAME_PACK: { id: 1 }, screen: 'title', request: 7, gate: { isCurrent: token => token === 7 }, renderer,
        rankingOverlay: { controller, token: 7, mount: { refresh() {} }, layer: {} },
        sprites: new Map(spriteData.sprites.map(entry => [entry.name, entry])),
        childItems: name => manifest.records.find(record => record.name === name).imageIds.map(id => {
          const image = manifest.images.find(image => image.id === id); return { url: image.src, format: 'png' };
        }),
        MENU_IMAGE_LOAD_CONCURRENCY: 4, networkMenuPlan: render.networkMenuPlan, prepareAndPaintNetwork: render.prepareAndPaintNetwork,
        getNetworkText, getRtcm, createTerminalReceipt: value => value, pushTerminalReceipt: value => receipts.push(value),
        notify: message => { throw Error(message); },
      };
      window.host = new Function('state', `with (state) { ${source}; return { paintRankingOverlay }; }`)(state);
      window.state = state; window.receipts = receipts;
      window.pixels = () => {
        const visible = renderer.canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
        const raster = renderer.ctx.getImageData(0, 0, 240, 400).data;
        let mismatches = 0;
        for (let i = 0; i < visible.length; i += 4) {
          const r = Math.round((raster[i] >> 3) * 255 / 31), g = Math.round((raster[i + 1] >> 2) * 255 / 63), b = Math.round((raster[i + 2] >> 3) * 255 / 31);
          if (visible[i] !== r || visible[i + 1] !== g || visible[i + 2] !== b || visible[i + 3] !== 255) mismatches++;
        }
        return mismatches;
      };
    }, hostFunctions(['paintRankingOverlay', 'loadMenuImagesBounded']));
    let previous = await page.locator('canvas').screenshot();
    const pages = [];
    for (const expected of [5, 0, 1, 3]) {
      const result = await page.evaluate(async expected => {
        const c = window.state.rankingOverlay.controller;
        if (expected === 1 || expected === 3) c.pressKey('ok');
        const status = await window.host.paintRankingOverlay(7);
        return { status, mismatches: window.pixels(), page: window.receipts.at(-1)?.pending.netState };
      }, expected);
      const screenshot = await page.locator('canvas').screenshot();
      pages.push({ expected, ...result, screenshot: createHash('sha256').update(screenshot).digest('hex') });
      assert.equal(result.status, 'painted');
      assert.equal(result.page, expected);
      assert.equal(result.mismatches, 0, `page ${expected}: visible pixels match the composed RGB565 frame`);
      assert.notDeepEqual(screenshot, previous, `page ${expected}: actual browser screenshot changes`);
      previous = screenshot;
    }
    t.diagnostic(JSON.stringify(pages));
  } finally { await browser.close(); }
});

test('S23-09: stale or failed ranking preparation never presents or accepts a frame', async () => {
  for (const status of ['stale', 'failed', 'painted']) {
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    let presents = 0, commits = 0;
    const host = hostContext(['paintRankingOverlay'], {
      GAME_PACK: { id: 1 }, screen: 'title', gate: { isCurrent: () => true },
      rankingOverlay: { controller, mount: { refresh() {} } }, sprites: new Map(),
      networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
      renderer: { font: { drawGlyph() {} }, present() { presents++; } },
      prepareAndPaintNetwork: async () => status, notify: assert.fail,
      createTerminalReceipt: value => value, pushTerminalReceipt() { commits++; },
    });
    assert.equal(await host.paintRankingOverlay(7), status);
    assert.equal(presents, status === 'painted' ? 1 : 0);
    assert.equal(commits, status === 'painted' ? 1 : 0);
  }
});
