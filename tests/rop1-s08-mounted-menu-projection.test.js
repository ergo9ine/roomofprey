import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { loadFunctions } from './helpers/host-input-source.js';

// FixedRenderGeometry constructor/touchX/touchY code_items DEX
// 0x3c62c/0x3c4f8/0x3c548 round each float operation before float-to-int.
// CharMenu_drawBg 0x2f918 -> checkTouchPoint 0x2f604 ->
// Menu_ProcessTouchListPage 0x51b4c requires x>=68 for recipient0.
// ItemMenu_checkTouchPoint 0x4ac28 -> Menu_ProcessTouchTable 0x51d30
// requires x>=63 for slot0. Both selected controls emit -5 on a hit.
const cases = [
  { owner: 'recipient', physical: [194.3000064, 300.1], point: [67, 125], keys: [] },
  { owner: 'recipient', physical: [195.3000064, 300.1], point: [68, 125], keys: [-5] },
  { owner: 'slot', physical: [182.3000064, 310.1], point: [62, 129], keys: [] },
  { owner: 'slot', physical: [183.3000064, 310.1], point: [63, 129], keys: [-5] },
];

test('S08-R3-03 APK projection and ARM hit tests distinguish mounted recipient/slot boundaries', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const result = execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s08-mounted-menu-native.py'],
    { cwd: resolve(import.meta.dirname, '..'), env, encoding: 'utf8', timeout: 60000, windowsHide: true });
  assert.deepEqual(JSON.parse(result), cases);
});

test('S08-R3-03 production notebook mount supplies a live projector for all pack1 owners only', () => {
  const wiring = [];
  for (const pack of [1, 2, 3, 4, 5, 6]) for (const owner of ['overview', 'slot', 'recipient']) {
    const { c, session, menu } = inventoryHost({ pack });
    session.gamePack = { ...session.gamePack, id: pack };
    const { doc, layer } = menuDocument();
    if (owner === 'overview') { menu.close(); menu.open(0); }
    if (owner === 'recipient') { c.transferDraft = { slot: 0 }; menu.syncExternal({ transferOpen: true }); }
    let handlers, livePoint = { x: 67, y: 125 };
    Object.assign(c, { document: doc, nativeMenuLayer: layer, ensureNativeMenuLayer: () => layer,
      mountNativeMenuLayer: (...args) => { handlers = args[5]; }, syncFrameErrorOwnership() {},
      canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(), rop1DisplayPoint: () => livePoint },
    });
    loadFunctions(c, ['syncNativeMenuLayer', 'eventLogicalPoint']);
    c.syncNativeMenuLayer();
    wiring.push({ pack, owner, adapter: typeof handlers.pointForEvent === 'function' });
    if (!handlers.pointForEvent) continue;
    assert.equal(handlers.pointForEvent({}), livePoint);
    livePoint = { x: 68, y: 125 };
    assert.equal(handlers.pointForEvent({}), livePoint, 'read the current adapter on DOWN');
    const captured = { x: 62, y: 129 };
    assert.equal(handlers.pointForEvent({ rop1GuestPoint: captured }), captured);
  }
  assert.deepEqual(wiring, [1, 2, 3, 4, 5, 6].flatMap(pack =>
    ['overview', 'slot', 'recipient'].map(owner => ({ pack, owner, adapter: pack === 1 }))));
});

// Only controlled menu setup/readback is appended to the actual app module.
// syncNativeMenuLayer, its handlers, the installed display adapter and the
// scheduled menu Render are production code; this seam supplies no projector.
// S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so the
// shared-origin edges are at physical 31+68*2.4=194.2 and 31+63*2.4=182.2;
// the browser DOWN points bracket those edges (193.9000064 stays x67 inert,
// 181.9000064 stays x62 inert) while the APK cases above keep the DEX points.
const sharedCases = [
  { owner: 'recipient', physical: [193.9000064, 300.1], point: [67, 125], keys: [] },
  { owner: 'recipient', physical: [195.3000064, 300.1], point: [68, 125], keys: [-5] },
  { owner: 'slot', physical: [181.9000064, 310.1], point: [62, 129], keys: [] },
  { owner: 'slot', physical: [183.3000064, 310.1], point: [63, 129], keys: [-5] },
];
const probeSource = `
  globalThis.s08Notebook = {
    ready: () => screen === 'title',
    state: () => ({ menu: nativeMenu.snapshot(), useData: session?.snapshot().useData,
      pendingItem: pendingItemMenuPoint && { x: pendingItemMenuPoint.x, y: pendingItemMenuPoint.y },
      pendingRecipient: pendingCharSelPoint && { x: pendingCharSelPoint.x, y: pendingCharSelPoint.y },
      busy: paintOwner.busy(), paintSeq: menuPaintIdentity.seq, halt: halt?.message ?? null }),
    prepare: async owner => {
      const { insertItem, setSwitchChar } = await import('/src/game/state.js');
      session = trackNativeNotebookColor(new GameSession({ mapsJson: mapsJsonRaw,
        spritesJson: spritesJsonRaw, imageDimensions, characterData, gamePack: GAME_PACK }));
      session.loadMap(0);
      // Isolate the mounted menu on a loaded, idle room; no story event
      // needs to run to exercise either notebook owner.
      session.funcQueue.length = 0; session.wait = null; session.yieldTo = null;
      session.drainEffects();
      insertItem(session.game, 0);
      setSwitchChar(session.game, 0, 1);
      setSwitchChar(session.game, 2, 1);
      screen = 'game'; halt = null; paused = false; secondary = null;
      transferDraft = null; pendingItemMenuPoint = null; pendingCharSelPoint = null;
      nativeMenu.close(); commitNativeMenuOpen(0, false, false); nativeMenu.confirm();
      if (owner === 'recipient') {
        openTransferSlot(session, 0); transferDraft = { slot: 0 };
        nativeMenu.syncExternal({ transferOpen: true });
      }
      lastSnap = session.snapshot();
      syncChrome(); requestMenuPaint(request);
    },
    press: (owner, physical, pointerId) => {
      const selector = owner === 'recipient'
        ? 'button[data-menu-action="transfer-row"][data-index="0"]'
        : 'button[data-menu-action="slot"][data-slot="0"]';
      const button = document.querySelector('#native-menu-layer ' + selector);
      const target = document.elementFromPoint(...physical);
      if (target !== button) throw Error('physical point must hit the real mounted ' + owner + ' control');
      const event = { clientX: physical[0], clientY: physical[1], pointerId,
        pointerType: 'touch', isPrimary: true, button: 0, detail: 1, bubbles: true, cancelable: true };
      button.dispatchEvent(new PointerEvent('pointerdown', event));
      return { projected: canvas.rop1DisplayPoint(event), state: globalThis.s08Notebook.state() };
    },
  };
`;

test('S08-R3-03 real production ItemMenu/CharSel mounts queue adapter DOWN points and Render their native result', async () => {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    chromium.executablePath()].find(path => path && existsSync(path));
  assert.ok(executablePath, 'headless Chromium is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 960 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://s08.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html' : path === '/styles.css' ? 'public/styles.css'
        : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) return route.fulfill({ status: 404, body: '' });
      try {
        let body = readFileSync(resolve(import.meta.dirname, '..', local));
        if (local === 'src/app.js') body = Buffer.from(body.toString('utf8') + probeSource);
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://s08.test/?game=1');
    await page.waitForFunction(() => globalThis.s08Notebook?.ready());
    const rows = [];
    for (const [i, row] of sharedCases.entries()) {
      await page.evaluate(owner => globalThis.s08Notebook.prepare(owner), row.owner);
      const before = await page.evaluate(() => globalThis.s08Notebook.state());
      try {
        await page.waitForFunction(seq => !globalThis.s08Notebook.state().busy && globalThis.s08Notebook.state().paintSeq > seq, before.paintSeq);
      } catch (error) {
        assert.fail(`${error.message}: ${JSON.stringify({ errors, state: await page.evaluate(() => globalThis.s08Notebook.state()) })}`);
      }
      // Dispatch in an idle task to isolate mounted DOWN projection from
      // the independently owned busy-frame capture/replay path.
      await page.waitForFunction(({ row, i }) => {
        if (globalThis.s08Notebook.state().busy) return false;
        globalThis.s08Pressed = globalThis.s08Notebook.press(row.owner, row.physical, 81 + i);
        return true;
      }, { row, i });
      const pressed = await page.evaluate(() => globalThis.s08Pressed);
      await page.waitForFunction(() => !globalThis.s08Notebook.state().pendingItem && !globalThis.s08Notebook.state().pendingRecipient);
      rows.push({ ...row, pressed, rendered: await page.evaluate(() => globalThis.s08Notebook.state()) });
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(rows.map(row => ({ owner: row.owner, physical: row.physical,
      queued: row.owner === 'recipient' ? row.pressed.state.pendingRecipient : row.pressed.state.pendingItem,
      useData: row.owner === 'recipient' ? row.rendered.useData : null,
      popup: row.owner === 'slot' ? row.rendered.menu.popupOpen : null })),
    sharedCases.map(row => ({ owner: row.owner, physical: row.physical, queued: { x: row.point[0], y: row.point[1] },
      useData: row.owner === 'recipient' ? row.keys.length ? [0, 0, 1] : [0, 0, -1] : null,
      popup: row.owner === 'slot' ? row.keys.length > 0 : null })));
    for (const row of rows) {
      const point = { x: row.point[0], y: row.point[1] };
      assert.deepEqual(row.pressed.projected, point);
      assert.equal(row.pressed.state.halt, null);
      const queued = row.owner === 'recipient' ? row.pressed.state.pendingRecipient : row.pressed.state.pendingItem;
      assert.deepEqual(queued, point, `${row.owner} DOWN ${row.physical}`);
      assert.equal(row.rendered.halt, null);
      if (row.owner === 'recipient') {
        assert.deepEqual(row.pressed.state.useData, [0, 0, -1], 'DOWN itself only queues');
        assert.deepEqual(row.rendered.useData, row.keys.length ? [0, 0, 1] : [0, 0, -1]);
        assert.equal(row.rendered.menu.open, row.keys.length === 0);
      } else {
        assert.equal(row.pressed.state.menu.popupOpen, false, 'DOWN itself only queues');
        assert.equal(row.rendered.menu.popupOpen, row.keys.length > 0);
      }
    }
  } finally { await browser.close(); }
});
