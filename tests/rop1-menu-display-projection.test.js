import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { logicalPointForEvent } from '../src/ui/native-overlay-scale.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { mountCharacterList, mountKeywordMenu, mountOptionsMenu, mountQuitMenu,
  createOptionsMenu, optionsTouch } from '../src/ui/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';

// S08-R3-04: DEX constructor 0x3c62c and touchY 0x3c566..0x3c580
// retain marginY=295.5. ARM64 display-fit 0x1a9ec0 truncates drawY=295.
// OptionMenu_checkTouchPoint 0x5a86c subtracts 2 from baseY 120/154;
// MainFrame_checkPointSelectList 0x4dd74 tests inclusive row y118/152.
test('S08-R3-04: actual APK float projection leaves both first option rows untouched', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-menu-projection-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const rows = JSON.parse(child.stdout);
  assert.deepEqual(rows.map(row => row.point), [[81, 117], [81, 151]]);
  for (const row of rows) {
    assert.equal(row.display.drawY, 295);
    assert.deepEqual(row.options, { keys: [], selection: 0 });
    assert.deepEqual(row.inside, { keys: [-4], selection: 0 });
    const geometry = rop1DisplayGeometry(...row.view);
    assert.equal(geometry.marginY, 295.5);
    const stage = { rop1DisplayPoint: event => rop1DisplayPoint(event, geometry,
      { left: 0, top: 0, width: 393, height: 852 }, 3) };
    const event = { clientX: row.physical[0] / 3, clientY: row.physical[1] / 3, pointerType: 'touch' };
    // S22-01: the port projects from the truncated integer margin 295, so
    // physical y875/1042 land on y118/152 (the APK float margin gives the
    // native y117/151 pinned in row.point above).
    const want = row.point[1] === 117 ? { x: 81, y: 118 } : { x: 81, y: 152 };
    assert.deepEqual(logicalPointForEvent(event, stage), want);
  }
});

test('S08-R3-04: every secondary hit button sends the projected point to its owner', () => {
  const states = [
    [mountCharacterList, { kind: 'char-list', rows: [{ row: 0, name: 'row 0' }], selectedIndex: 0, page: 0 }],
    [mountKeywordMenu, { kind: 'keyword-menu', enabledIds: [0], category: 0, page: 0, selectedIndex: 0 }],
    [mountOptionsMenu, createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0] })],
    [mountQuitMenu, { kind: 'quit-menu', rows: [{ index: 0, textId: 0, zone: { x: 60, y: 120, w: 50, h: 18 } }], selectedIndex: 0 }],
  ];
  for (const [mount, state] of states) {
    const { doc, layer } = menuDocument();
    const create = doc.createElement;
    const seen = [];
    const canvas = { rop1DisplayPoint() { assert.equal(this, canvas); return { x: 81, y: 117 }; } };
    const wrap = { querySelector: selector => selector === 'canvas' ? canvas : null };
    doc.createElement = tag => Object.assign(create(tag), { closest: () => wrap });
    mount(doc, layer, state, { nativePointerPress: true, onTouch: (x, y) => seen.push([x, y]),
      onCancel: () => assert.fail('physical cancel substituted a semantic point'),
      onBack: () => assert.fail('physical back substituted a semantic point') });
    const buttons = layer.children[0].children.filter(el => el.tagName === 'BUTTON');
    assert.ok(buttons.length >= 2);
    for (const button of buttons) {
      const target = mount === mountOptionsMenu || mount === mountQuitMenu ? layer.children[0] : button;
      const down = { detail: 1, pointerType: 'touch', clientX: 400 / 3, clientY: 875 / 3, target: button };
      const count = seen.length;
      target.fire('pointerdown', down);
      assert.deepEqual(seen.at(-1), [81, 117], button.attrs['data-action']);
      button.fire('click', down);
      assert.equal(seen.length, count + 1, 'compatibility click never projects again');
      // A queued point wins even if the adapter or DOM rectangle changed.
      target.fire('pointerdown', { detail: 1, pointerType: 'touch', clientX: 0, clientY: 0,
        rop1GuestPoint: { x: 81, y: 151 } });
      assert.deepEqual(seen.at(-1), [81, 151]);
    }
    assert.equal(seen.length, 2 * buttons.length);
  }
});

test('S08-R3-04: keyboard clicks and other packs without a pack-1 adapter keep existing actions', () => {
  for (const physical of [false, true]) {
    const { doc, layer } = menuDocument();
    let state = createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0] });
    mountOptionsMenu(doc, layer, state, { onTouch: (x, y) => { state = optionsTouch(state, x, y).state; } });
    layer.children[0].children[0].fire('click', physical
      ? { detail: 1, clientX: 0, clientY: 0 } : {});
    assert.equal(state.values[0], 0);
  }
});

test('S08-R3-04: real DPR3 option hit boxes use the canvas adapter, including no-game options', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'headless Chromium is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 });
    page.setDefaultTimeout(10000);
    const serve = route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><div class="frame-wrap" style="position:absolute"><canvas width="240" height="400" style="width:100%;height:100%"></canvas><div id="secondary-menu-layer" style="position:absolute;inset:0"></div></div>' });
      if (!/^\/src\/.*\.js$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(import.meta.dirname, '..', `.${path}`), 'utf8') });
    };
    await page.route('http://projection.test/**', serve);
    await page.goto('http://projection.test/');
    // S22-01: outside clicks shift -3/-2 physical px to keep y117/151 with
    // the truncated margin; inside clicks are unchanged (still in-row).
    for (const [phase, outsideY, insideY, expectedY] of [['ingame', 872, 880, 117], ['nogame', 1040, 1048, 151]]) {
      await page.evaluate(async phase => {
        const d = await import('/src/render/rop1-display.js');
        const m = await import('/src/ui/native-secondary-menu.js');
        const g = d.rop1DisplayGeometry(1179, 2556);
        Object.assign(globalThis.document.querySelector('.frame-wrap').style, { left: `${g.drawX / 3}px`, top: `${g.drawY / 3}px`,
          width: `${240 * g.scale / 3}px`, height: `${400 * g.scale / 3}px` });
        globalThis.points = [];
        globalThis.document.querySelector('canvas').rop1DisplayPoint = event => {
          const point = d.rop1DisplayPoint(event, g, { left: 0, top: 0, width: 393, height: 852 }, 3);
          globalThis.points.push(point); return point;
        };
        globalThis.options = m.createOptionsMenu({ options: [5, 0, 0, 0, 0], endings: [0, 0, 0], phase });
        m.mountOptionsMenu(globalThis.document, globalThis.document.getElementById('secondary-menu-layer'), globalThis.options,
          { nativePointerPress: true, onTouch: (x, y) => { globalThis.options = m.optionsTouch(globalThis.options, x, y).state; } });
      }, phase);
      await page.mouse.click(400 / 3, outsideY / 3);
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 5, `${phase} outside row`);
      assert.deepEqual(await page.evaluate(() => globalThis.points[0]), { x: 81, y: expectedY });
      await page.mouse.click(400 / 3, insideY / 3);
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 0, `${phase} inside row`);
      await page.locator('[data-action="option-cycle"]').first().evaluate(button => button.click());
      assert.equal(await page.evaluate(() => globalThis.options.values[0]), 5, 'semantic click still activates the row');
    }
    // Title, Help and Network share the same helper but install their own
    // DOWN latches. Exercise the mounted handlers, not just the helper.
    const routes = await page.evaluate(async () => {
      const s = await import('/src/ui/native-secondary-menu.js');
      const t = await import('/src/ui/native-title-menu.js');
      const n = await import('/src/ui/native-network-menu.js');
      const layer = globalThis.document.getElementById('secondary-menu-layer');
      const result = [];
      const down = () => layer.querySelector('button').dispatchEvent(new globalThis.PointerEvent('pointerdown', {
        pointerType: 'touch', pointerId: 1, button: 0, bubbles: true, clientX: 400 / 3, clientY: 872 / 3,
      }));
      globalThis.points = [];
      let helpPoint;
      const help = s.mountHelpMenu(globalThis.document, layer, s.createHelpMenu({ phase: 'nogame', renderCached: true }), {
        nativePointerPress: true, onTouch: (x, y) => { helpPoint = { x, y }; },
      });
      down(); result.push(['help', globalThis.points[0], helpPoint]); help.unmount();
      globalThis.points = [];
      const title = t.createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
      title.skipTitleGate();
      const titleMount = t.mountNativeTitleMenu(globalThis.document, layer, title, {
        nativePointerCoordinates: true, nativePointerPress: true,
      });
      down(); result.push(['title', globalThis.points[0]]); titleMount.unmount();
      globalThis.points = [];
      const network = n.mountNativeNetworkMenu(globalThis.document, layer, n.createNativeNetworkMenu());
      down(); result.push(['network', globalThis.points[0]]); network.unmount();
      return result;
    });
    assert.deepEqual(routes, [
      ['help', { x: 81, y: 117 }, { x: 81, y: 117 }],
      ['title', { x: 81, y: 117 }], ['network', { x: 81, y: 117 }],
    ]);
    // S10-R3-02: the visible recipient button begins at physical409.
    // S22-01: touch now aligns with the drawn edge 409, so a real click at
    // 409.25 projects to x68 (the x67 edge is pinned by direct dispatches in
    // rop1-s10-selection-press.test.js).
    const recipientPage = await browser.newPage({ viewport: { width: 1001, height: 700 }, deviceScaleFactor: 1 });
    await recipientPage.route('http://projection.test/**', serve);
    await recipientPage.goto('http://projection.test/');
    await recipientPage.evaluate(async () => {
      const d = await import('/src/render/rop1-display.js');
      const m = await import('/src/ui/native-menu.js');
      const g = d.rop1DisplayGeometry(1001, 700);
      Object.assign(globalThis.document.querySelector('.frame-wrap').style,
        { left: '290px', top: '0px', width: '420px', height: '700px' });
      globalThis.document.querySelector('canvas').rop1DisplayPoint = event => d.rop1DisplayPoint(event, g,
        { left: 0, top: 0, width: 1001, height: 700 });
      globalThis.recipientPoints = [];
      m.mountNativeMenuLayer(globalThis.document, globalThis.document.getElementById('secondary-menu-layer'), {
        open: true, leaf: true, tab: 0, bagSel: 0, transferPage: 0, transferSel: 0,
      }, {}, null, { isTransfer: () => true, listRecipients: () => [{ row: 0, name: 'recipient' }],
        pressOnPointerDown: true, onPointDown: point => { globalThis.recipientPoints.push(point); return true; } });
    });
    await recipientPage.mouse.click(409.25, 218.75);
    await recipientPage.mouse.click(410, 218.75);
    assert.deepEqual(await recipientPage.evaluate(() => globalThis.recipientPoints), [{ x: 68, y: 125 }, { x: 68, y: 125 }]);
  } finally { await browser.close(); }
});
