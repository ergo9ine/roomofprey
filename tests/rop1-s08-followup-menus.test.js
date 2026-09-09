import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { createNativeNetworkMenu, mountNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { createOptionsMenu, mountOptionsMenu, optionsTouch, buildCharacterRows,
  createCharacterList, createCharacterDetail, createKeywordMenu, createKeywordDetail,
  mountCharacterList, mountCharacterDetail, mountKeywordMenu, mountKeywordDetail,
  characterListTouch, keywordTouch } from '../src/ui/native-secondary-menu.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { followupBrowser, downWhenIdle } from './helpers/s08-followup-browser.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import { mountNativeMenuLayer } from '../src/ui/native-menu.js';

const env = { ...process.env }; delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s08-followup-native.py'],
  { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
const physical = (x, y) => ({ clientX: x, clientY: y, pointerId: 71,
  pointerType: 'touch', button: 0, detail: 1 });
function testDocument() {
  const value = menuDocument(), create = value.doc.createElement;
  value.doc.createElement = tag => {
    const el = create(tag);
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter(listener => listener !== fn);
    };
    return el;
  };
  return value;
}

// DEX FixedRenderGeometry.touchX/Y code_items 0x3c4f8/0x3c548.
// NetMenu_OnMsgOpen 0x58790 installs ElementPointXY 0x4df7c;
// NetMenu_checkTouchPoint 0x58338 uses base149+77 for the option row.
// The host projects DOWN before the guest's inclusive hit test.
test('S22-R3-01-net ranking DOWN preserves the APK point and waits for Render', () => {
  assert.deepEqual(native.projection.map(row => row.point), [[120, 135], [89, 225], [89, 226]]);
  // S22-01 review: 393x873 fused bridge drawY is 108 (DEX float 109), so the
  // shared origin projects physical (197,331) to (120,136).
  for (const row of native.projection) {
    const { doc, layer } = testDocument();
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    controller.pressKey('ok');
    const seen = [];
    const touch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return touch(x, y); };
    const geometry = rop1DisplayGeometry(row.width, row.height);
    const pointForEvent = event => rop1DisplayPoint(event, geometry,
      { left: 0, top: 0, width: row.width, height: row.height });
    const mounted = mountNativeNetworkMenu(doc, layer, controller, { pointForEvent });
    mounted.element.getBoundingClientRect = () => ({ left: 0, top: 108, width: 393, height: 655 });
    const button = mounted.element.children[0];
    // S22-01 review: 393x873 fused drawY is 108 (DEX 109), so shift the DOWN
    // by 1 to keep the shared-origin logical point on the DEX row.
    const event = physical(row.physical[0], row.physical[1] - 1);
    const point = { x: row.point[0], y: row.point[1] };
    mounted.element.fire('pointerdown', { ...event, target: button });
    assert.deepEqual(seen, [point], 'the adapter point arrives on DOWN, while held');
    assert.equal(controller.state.netState, 1, 'DOWN only latches');
    // NetMenu_KeyPressed0x594a8 -> Network_Rank_Use0x57648 ->
    // Network_Connect0x57478 enters progress state3, before retry state2.
    assert.equal(controller.paintState.netState, point.y === 226 ? 3 : 1);
    controller.commitPaint(controller.paintIdentity());
    assert.equal(controller.state.netState, point.y === 226 ? 3 : 1);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual(seen, [point], 'release and compatibility click do not redeliver');
    mounted.element.children[0].fire('click', { detail: 0 });
    assert.equal(seen.length, 2, 'assistive activation stays semantic');
    mounted.unmount();
    mounted.element.fire('pointerdown', event);
    assert.equal(seen.length, 2, 'detached owner stays inert');
  }
});

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
function notebookCases() {
  const charStates = new Array(25).fill(0);
  for (const row of [0, 2, 6, 8, 13, 15, 19]) charStates[row] = 1;
  const rows = buildCharacterRows(charStates, catalogs);
  const keywordStates = new Array(80).fill(0);
  for (const id of [0, 1, 2, 79]) keywordStates[id] = 2;
  return [
    { kind: 'char', mount: mountCharacterList, state: createCharacterList({ rows }),
      selectors: ['[data-action="char-confirm"]', '[data-action="cancel"]'] },
    { kind: 'char', mount: mountCharacterDetail, state: createCharacterDetail({ row: 0, catalogs }),
      selectors: ['[data-action="detail-any-touch"]'] },
    { kind: 'keyword', mount: mountKeywordMenu,
      state: createKeywordMenu({ keywordStates, catalogs, category: 2 }),
      selectors: ['[data-action="keyword-category"][data-category="2"]', '[data-action="keyword-confirm"]', '[data-action="cancel"]'] },
    { kind: 'keyword', mount: mountKeywordDetail,
      state: createKeywordDetail({ id: 0, keywordState: 2, catalogs, packId: 1 }),
      selectors: ['[data-action="detail-any-touch"]'] },
  ];
}

// CharMenu_OnMsgOpen 0x2f9b4 / KeywordMenu_OnMsgOpen 0x4cf4c
// install ElementPointXY. CharInfoMenu0x2f5a4/KeywordDscMenu0x4bdac
// install ElementAnyPointOK. onHandleEvent0x56994 dispatches DOWN
// immediately; PointXY retains it for Render, AnyPointOK emits -5 now.
test('S12-R3-05 character/keyword rows, categories, cancel and details deliver DOWN once', () => {
  assert.deepEqual(native.pressTrace, { down: [69, 121], secondDown: [69, 121], release: [69, 121],
    anyDown: [-5], anyRelease: [-5] });
  for (const row of notebookCases()) for (const selector of row.selectors) {
    const { doc, layer } = testDocument(), points = [];
    let semantic = 0;
    const mounted = row.mount(doc, layer, row.state, { nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(240, 400),
        { left: 0, top: 0, width: 240, height: 400 }),
      onTouch: (x, y) => points.push({ x, y }),
      onCancel: () => { semantic++; }, onClose: () => { semantic++; },
    });
    const button = layer.children[0].querySelector(selector);
    assert.ok(button, `${row.state.kind} ${selector}`);
    const x = parseFloat(button.style.left) * 2.4 + 0.75;
    const y = parseFloat(button.style.top) * 4 + 0.75;
    const point = { x: Math.trunc(x), y: Math.trunc(y) };
    const event = physical(x, y);
    button.fire('pointerdown', event);
    assert.deepEqual(points, [point], `${row.state.kind} ${selector} receives held DOWN`);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual(points, [point]);
    assert.equal(semantic, 0, 'compatibility click cannot enter the semantic callback');
    button.fire('click', { detail: 0 });
    assert.equal(points.length + semantic, 2, 'one accessible activation');
    mounted.unmount();
    button.fire('pointerdown', event);
    assert.equal(points.length + semantic, 2, 'retired controls are inert');
  }
});

test('S12-R3-05 secondary notebook wiring enables projected DOWN only in pack1', () => {
  for (const packId of [1, 2, 3, 4, 5, 6]) for (const row of notebookCases()) {
    const { doc, layer } = menuDocument();
    let actions;
    const mount = (_doc, _layer, _state, value) => { actions = value; return {}; };
    const detail = row.state.kind.endsWith('detail') ? row.state : null;
    const c = vm.createContext({ GAME_PACK: { id: packId }, document: doc,
      secondary: { kind: row.kind, leaf: row.state, detail, owner: {} },
      secondaryMount: null, secondaryMountSig: null, ensureSecondaryLayer: () => layer,
      secondarySignature: () => 'notebook', mountCharacterList: mount, mountCharacterDetail: mount,
      mountKeywordMenu: mount, mountKeywordDetail: mount,
      canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(), rop1DisplayPoint: () => ({ x: 69, y: 121 }) },
    });
    loadFunctions(c, ['syncSecondaryLayer', 'eventLogicalPoint']);
    c.syncSecondaryLayer();
    if (packId !== 1) { assert.equal(actions.nativePointerPress, false); assert.equal(actions.pointForEvent, undefined); continue; }
    assert.equal(actions.nativePointerPress, true);
    assert.deepEqual(actions.pointForEvent({}), { x: 69, y: 121 });
    const captured = { x: 1, y: 2 };
    assert.equal(actions.pointForEvent({ rop1GuestPoint: captured }), captured);
  }
});

test('S12-R3-05 notebook mounts without the pack1 flag retain click activation', () => {
  for (const row of notebookCases()) {
    const { doc, layer } = testDocument();
    let actions = 0;
    row.mount(doc, layer, row.state, { nativePointerPress: false,
      pointForEvent: () => assert.fail('other packs do not project a DOM DOWN'),
      onTouch: () => { actions++; }, onCancel: () => { actions++; }, onClose: () => { actions++; },
    });
    const button = layer.children[0].querySelector(row.selectors[0]);
    button.fire('pointerdown', physical(69, 121));
    assert.equal(actions, 0);
    button.fire('click', { detail: 1 });
    assert.equal(actions, 1);
  }
});

// GMenuFrame_SetElementFunc 0x3af98 also installs ElementPointXY.
// This overview path already exists at base and must stay press-latched.
test('S12-R3-05 ordinary production notebook overview already queues adapter DOWN', () => {
  const { c, session, menu } = inventoryHost();
  const { doc, layer } = testDocument();
  session.gamePack = { ...session.gamePack, id: 1 };
  menu.close(); menu.open(1);
  let handlers;
  Object.assign(c, { document: doc, nativeMenuLayer: layer, ensureNativeMenuLayer: () => layer,
    mountNativeMenuLayer: (...args) => { handlers = args[5]; }, syncFrameErrorOwnership() {},
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
      rop1DisplayPoint: () => ({ x: 80, y: 125 }) },
  });
  loadFunctions(c, ['syncNativeMenuLayer', 'eventLogicalPoint', 'overviewMenuOwnsPoint', 'queueOverviewMenuPoint']);
  c.syncNativeMenuLayer();
  assert.equal(handlers.pressOnPointerDown, true);
  mountNativeMenuLayer(doc, layer, menu.snapshot(), session.snapshot(), catalogs, handlers);
  const button = layer.querySelector('[data-menu-action="overview-confirm"]');
  assert.ok(button);
  button.fire('pointerdown', physical(80.75, 125.75));
  assert.deepEqual({ x: c.pendingOverviewMenuPoint.x, y: c.pendingOverviewMenuPoint.y }, { x: 80, y: 125 });
  assert.equal(menu.snapshot().leaf, false, 'DOWN waits for the overview Render');
  button.fire('pointerup', physical(80.75, 125.75));
  button.fire('click', physical(80.75, 125.75));
  assert.equal(menu.snapshot().leaf, false, 'compatibility click does not eagerly confirm');
});

test('S22-R3-01-net production ranking mount reads the current pack1 display adapter', () => {
  for (const packId of [1, 2, 3, 4, 5, 6]) {
    const { doc, layer } = menuDocument();
    let hooks;
    const c = vm.createContext({ GAME_PACK: { id: packId }, document: doc,
      screen: 'title', titleMenu: {}, rankingOverlay: null, request: 7,
      closeExitOverlay() {}, nativeRankReadPending: false, createNativeNetworkMenu,
      loadRank: () => null, localStorage: {}, ensureRankingLayer: () => layer,
      audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
      mountNativeNetworkMenu: (_doc, _layer, _controller, value) => { hooks = value; return {}; },
      lastPanelSig: null, syncChrome() {}, paintRankingOverlay() {}, notify: assert.fail,
      canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(),
        rop1DisplayPoint: () => ({ x: 120, y: 135 }) },
    });
    loadFunctions(c, ['openRankingOverlay', 'eventLogicalPoint']);
    assert.equal(c.openRankingOverlay(), true);
    if (packId !== 1) { assert.equal(hooks.pointForEvent, undefined); continue; }
    assert.deepEqual(hooks.pointForEvent({}), { x: 120, y: 135 });
    c.canvas.rop1DisplayPoint = () => ({ x: 89, y: 225 });
    assert.deepEqual(hooks.pointForEvent({}), { x: 89, y: 225 });
    const captured = { x: 120, y: 135 };
    assert.equal(hooks.pointForEvent({ rop1GuestPoint: captured }), captured);
  }
});

// MainFrame_checkPointCancel 0x4dc94..0x4dcf0 tests inclusive
// (188,368,50,30) before OptionMenu's rows (0x5a844).
test('S22-R3-03 options back already preserves the projected DOWN instead of a fixed point', () => {
  assert.deepEqual(native.optionsProjection, [[200, 367], [200, 368]]);
  assert.deepEqual(native.optionsKeys, [[], [-16]]);
  // S22-01 review: 393x873 fused drawY is 108 (DEX 109), so the cancel
  // y368 edge is at physical 710.6; 710 stays 367 and 711 is 368.
  for (const [i, y] of [710, 711].entries()) {
    const { doc, layer } = testDocument();
    const state = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame' });
    const seen = [];
    let semanticBacks = 0;
    const mounted = mountOptionsMenu(doc, layer, state, {
      nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(393, 873),
        { left: 0, top: 0, width: 393, height: 873 }),
      onTouch: (x, y) => seen.push({ x, y }), onBack: () => { semanticBacks++; },
    });
    const wrap = layer.children[0], button = wrap.querySelector('[data-action="options-back"]');
    const event = physical(328, y);
    wrap.fire('pointerdown', { ...event, target: button });
    assert.deepEqual(seen, [{ x: 200, y: 367 + i }]);
    const result = optionsTouch(state, seen[0].x, seen[0].y);
    assert.equal(result.effect?.type ?? null, i ? 'options-commit' : null);
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.equal(semanticBacks, 0, 'physical click never calls the fixed semantic back callback');
    button.fire('click', { detail: 0 });
    assert.equal(semanticBacks, 1, 'assistive back remains available');
    mounted.unmount();
  }
});

test('S22-R3-03 ordinary options stays open at CSS (328,710) in a 393x873 viewport', async () => {
  // S22-01 review: fused drawY is 108, so CSS y710 stays logical 367.
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'main' && !st.busy;
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.secondary === 'options' && !st.busy;
    });
    const button = page.locator('button[data-action="options-back"]');
    await button.waitFor({ state: 'visible' });
    await page.waitForLoadState('networkidle'); // wait for the first options art/Render
    assert.equal(await page.evaluate(() => globalThis.document.elementFromPoint(328, 710)?.getAttribute('data-action')), 'options-back');
    const pressed = await downWhenIdle(page, 328, 710);
    assert.deepEqual(pressed.point, { x: 200, y: 367 });
    assert.equal(pressed.action, 'options-back');
    assert.deepEqual(pressed.state.point, { x: 200, y: 367 });
    await page.waitForFunction(startFrame => {
      const st = globalThis.s08Menus.state();
      return st.point === null && st.frame !== startFrame && !st.busy;
    }, pressed.state.frame);
    assert.equal(await page.evaluate(() => globalThis.s08Menus.state().secondary), 'options');
    assert.deepEqual(await page.evaluate(async () => (await import('/src/app.js')).eventLogicalPoint({ clientX: 328, clientY: 710 })),
      { x: 200, y: 367 });
    const releaseFrame = await page.evaluate(() => {
      const frame = globalThis.s08Menus.state().frame;
      globalThis.s08Menus.release(328, 710, 71);
      return frame;
    });
    await page.waitForFunction(startFrame => {
      const st = globalThis.s08Menus.state();
      return st.frame !== startFrame && !st.busy;
    }, releaseFrame);
    assert.equal(await page.evaluate(() => globalThis.s08Menus.state().secondary), 'options');
    assert.deepEqual(errors, []);
  });
});

// EndMenu_Render 0x4c45c/0x4c470 supplies (65,120) to
// EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30.
// DEX touchY 0x3c566..0x3c580 yields 119 above that first row. S22-01: the
// port draws from the truncated margin 299, so the first click shifts to
// CSS y319 to keep logical 119 (the second click is unchanged).
test('S12-R3-04 ending-grid stage latches the APK DOWN point above the second cell', () => {
  assert.deepEqual(native.endingProjection, [[88, 119], [88, 120]]);
  assert.deepEqual(native.endingSelection, [0, 1]);
  for (const [i, y] of [319, 321].entries()) {
    const { doc, layer } = testDocument();
    const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000,
      endings: [], deferEndingMenuTouch: true });
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) controller.pressKey(key);
    assert.equal(controller.state.view, 'endings');
    const seen = [], touch = controller.touch;
    controller.touch = (x, y) => { seen.push({ x, y }); return touch(x, y); };
    const geometry = rop1DisplayGeometry(1082, 2402);
    const mounted = mountNativeTitleMenu(doc, layer, controller, {
      nativePointerCoordinates: true, nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, geometry,
        { left: 0, top: 0, width: 412, height: 915 }, 2.625),
    });
    mounted.element.getBoundingClientRect = () => ({ left: 0, top: geometry.drawY / 2.625,
      width: (geometry.vertices[2] - geometry.drawX) / 2.625,
      height: (geometry.vertices[5] - geometry.vertices[1]) / 2.625 });
    const event = physical(151.3082539683, y);
    mounted.element.fire('pointerdown', event);
    assert.deepEqual(seen, [{ x: 88, y: 119 + i }]);
    assert.equal(controller.state.endingSelected, 0, 'selection waits for Render');
    controller.commitPaint({ ...controller.paintIdentity(), view: 'endings' });
    assert.equal(controller.state.endingSelected, native.endingSelection[i]);
    mounted.element.fire('pointerup', event);
    mounted.element.fire('click', event);
    assert.equal(seen.length, 1, 'release never replaces or repeats the stored DOWN');
    mounted.unmount();
  }
});

test('S12-R3-04 production title/gallery mount supplies the live pack1 adapter', () => {
  for (const id of [1, 2, 3, 4, 5, 6]) {
    const { doc, layer } = menuDocument();
    let hooks;
    const c = vm.createContext({ GAME_PACK: { id }, document: doc, screen: 'title', titleMenu: {},
      titleMount: null, titleMountSig: null, rankingOverlay: null, exitOverlay: null,
      ensureTitleLayer: () => layer, mountNativeTitleMenu: (_doc, _layer, _menu, value) => { hooks = value; return {}; },
      canvas: { getBoundingClientRect: () => layer.getBoundingClientRect(), rop1DisplayPoint: () => ({ x: 88, y: 119 }) },
    });
    loadFunctions(c, ['syncTitleLayer', 'eventLogicalPoint']);
    c.syncTitleLayer();
    if (id !== 1) { assert.equal(hooks.pointForEvent, undefined); continue; }
    assert.deepEqual(hooks.pointForEvent({}), { x: 88, y: 119 });
    const captured = { x: 88, y: 120 };
    assert.equal(hooks.pointForEvent({ rop1GuestPoint: captured }), captured);
  }
});

test('S12-R3-04 ordinary ending gallery keeps selection0 above cell1 at DPR2.625', async () => {
  await followupBrowser(async (page, errors) => {
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'main' && !st.busy;
    });
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'new' && !st.busy;
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus.state();
      return st.title?.view === 'endings' && !st.busy;
    });
    await page.waitForLoadState('networkidle');
    for (const [i, y] of [319, 321].entries()) {
      const pressed = await downWhenIdle(page, 151.3082539683, y, 81 + i);
      assert.deepEqual(pressed.point, { x: 88, y: 119 + i });
      assert.equal(pressed.state.title.endingSelected, 0, 'DOWN is latched before Render');
      await page.waitForFunction(startFrame => {
        const st = globalThis.s08Menus.state();
        return st.frame !== startFrame && !st.busy;
      }, pressed.state.frame);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().title.endingSelected), native.endingSelection[i]);
      const releaseFrame = await page.evaluate(({ y, id }) => {
        const frame = globalThis.s08Menus.state().frame;
        globalThis.s08Menus.release(151.3082539683, y, id);
        return frame;
      }, { y, id: 81 + i });
      await page.waitForFunction(startFrame => {
        const st = globalThis.s08Menus.state();
        return st.frame !== startFrame && !st.busy;
      }, releaseFrame);
      assert.equal(await page.evaluate(() => globalThis.s08Menus.state().title.endingSelected), native.endingSelection[i]);
    }
    assert.deepEqual(errors, []);
  }, { width: 412, height: 915, dpr: 2.625 });
});

// MainFrame_checkScrollBar 0x4de90 checks inclusive upper y107..161
// BEFORE lower y161..215; 0x4dee4 sends -1. CharMenu_checkTouchPoint
// 0x2f67c calls it unconditionally; actual CharMenu_KeyPressed0x2fa00
// wraps a seven-entry selection0 to6 (native page2) on that shared edge.
// Approved ROP1-B136 (S08-01): the port uses strict upper bounds, so the
// shared y=161 edge is the first DOWN pixel (1, page 0) instead of UP.
test('S12-R3-06 character scrollbar sends the shared edge DOWN under Approved ROP1-B136', () => {
  assert.deepEqual(native.charScroll.map(({ point, keys, selected, page }) => ({ point, keys, selected, page })), [
    { point: [175, 160], keys: [-1], selected: 6, page: 2 },
    { point: [175, 161], keys: [-1], selected: 6, page: 2 },
    { point: [175, 162], keys: [-2], selected: 1, page: 1 },
  ]);
  for (const i of [1, 0, 2]) {
    const y = [160.5, 161.5, 162.5][i];
    const { doc, layer } = testDocument(), points = [];
    const state = notebookCases()[0].state;
    const mounted = mountCharacterList(doc, layer, state, { nativePointerPress: true,
      pointForEvent: event => rop1DisplayPoint(event, rop1DisplayGeometry(240, 400),
        { left: 0, top: 0, width: 240, height: 400 }),
      onTouch: (x, y) => points.push({ x, y }),
    });
    const button = layer.children[0].querySelector(`[data-action="char-scroll-${i === 0 ? 'up' : 'down'}"]`);
    const event = physical(175.5, y), point = { x: 175, y: Math.trunc(y) };
    button.fire('pointerdown', event);
    const held = [...points];
    button.fire('pointerup', event);
    button.fire('click', event);
    assert.deepEqual({ held, afterClick: points }, { held: [point], afterClick: [point] },
      'the lower CSS target must not invent a DOWN action point');
    const result = characterListTouch(state, points[0].x, points[0].y);
    const improved = i === 1 ? { selected: 1, page: 0 } : null;
    assert.equal(result.state.selectedIndex, improved ? improved.selected : native.charScroll[i].selected);
    assert.equal(result.state.page, improved ? improved.page : native.charScroll[i].page - 1);
    button.fire('click', { detail: 0 });
    assert.equal(points.length, 2, 'one semantic scrollbar activation stays available');
    mounted.unmount();
  }
});
