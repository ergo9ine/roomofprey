// Consolidated unit suite (8 source files): tests/unit/rop1/rop1-browser-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { createS14Browser } from '../../helpers/rop1-s14-browser.js';
import { back, inputBrowser, repeatKey, startGame } from '../../helpers/rop1-s22-browser.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s21-frame-error-focus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-frame-error-focus", async () => {
// S21-V01 / S21-UNREL: Real-DOM recovery focus and inert ownership across
// mountNativeMenuLayer, syncNativeMenuLayer, showFrameError, and
// syncFrameErrorOwnership for Pack 1 and shared Packs 2-6.
//
// Native QuitMenu context (libroomofprey1.arm32):
// - QuitMenu_OnMsgMenu 0x5b80c -> MainFrame_ElementAt 0x4da70 at 0x5b884
//   installs QuitMenu_KeyPressed 0x5bc00 -> QuitMenu_Select 0x5b958 ->
//   LoadFrame_setLoadWhat(5) 0x4d548 at 0x5b9bc.
// Web-host boundary:
// - Covering the underlying notebook overview while QuitMenu is open must only
//   apply/retire covered-secondary inert in Pack 1; a visible #frame-error
//   recovery owner keeps its own inert on #native-menu-layer, suppresses
//   notebook auto-focus, retains focus on [data-frame-error-retry], and lets
//   Enter activate Retry across Packs 1-6.


// The recovery harness installs the genuine modular Pack-1 host stack on a
// context built from the page's real DOM, instead of extracting former app.js
// functions into the served module.


function buildHarnessModule() {
  return `
import { createNativeMenu, mountNativeMenuLayer } from '/src/packs/rop1/presentation/ui/native-menu.js';
import * as secondaryModel from '/src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { frameErrorText } from '/src/ui/frame-shell.js';
import { createRop1HostContextBase } from '/src/packs/rop1/adapters/state.js';
import { disposeRop1HostStack, installRop1HostStack } from '/src/packs/rop1/adapters/stack.js';
import { isNativeActivatableTarget } from '/src/packs/rop1/presentation/ui/native-title-menu.js';

const {
  createMenuOwner,
  restampState,
  advanceOwner,
  createQuitMenu,
  mountCharacterList,
  mountCharacterDetail,
  mountKeywordList,
  mountKeywordDetail,
  mountOptionMenu,
  mountHelpMenu,
  mountQuitMenu,
} = secondaryModel;

globalThis.createRecoveryHost = function createRecoveryHost(packId) {
  const document = globalThis.document;
  const window = globalThis.window;
  const frameWrap = document.getElementById('frame-wrap');
  const frameError = document.getElementById('frame-error');
  const nativeMenuLayer = document.getElementById('native-menu-layer');
  const secondaryLayer = document.getElementById('secondary-menu-layer');
  const retry = document.getElementById('retry');
  const cont = document.getElementById('continue');

  // Reset DOM nodes cleanly for this pack run.
  frameError.hidden = true;
  delete retry.dataset.bound;
  delete cont.dataset.bound;
  nativeMenuLayer.hidden = true;
  nativeMenuLayer.inert = false;
  while (nativeMenuLayer.firstChild) nativeMenuLayer.removeChild(nativeMenuLayer.firstChild);
  secondaryLayer.hidden = true;
  secondaryLayer.inert = false;
  while (secondaryLayer.firstChild) secondaryLayer.removeChild(secondaryLayer.firstChild);

  let quickSaveCalls = 0;
  let retryClicks = 0;

  retry.onclick = null;
  const countClick = () => { retryClicks += 1; };
  retry.addEventListener('click', countClick);

  const session = {
    gamePack: { id: packId },
    snapshot: () => ({ wait: null, mapId: 0, inventory: [13] }),
  };
  const lastSnap = session.snapshot();
  const catalogs = {};

  const nativeMenu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => lastSnap,
    getTransferRecipients: () => [],
    transferDraft: () => null,
    allowIngredientReselect: () => packId === 1,
  });

  const c = createRop1HostContextBase({
    dom: {
      canvas: document.getElementById('game'),
      frameWrap,
      frameError,
      nativeMenuLayer,
      secondaryLayer,
    },
    runtime: { document, window },
    ports: { gamePack: { id: packId }, nativeMenu },
    gate: {
      next: 2,
      issue() { this.next += 1; return this.next; },
      isCurrent: (token) => token === 1,
    },
  });
  c.doc = document;
  c.win = window;
  installRop1HostStack(c);
  c.state.screen.screen = 'game';
  c.state.session.request = 1;
  c.state.session.session = session;
  c.state.session.lastSnap = lastSnap;
  c.state.session.gamePackId = packId;
  c.state.assets.catalogs = catalogs;
  c.state.menu.nativeMenuLayer = nativeMenuLayer;
  c.state.secondary.secondaryLayer = secondaryLayer;

  c.api.nativeMenu = () => nativeMenu;
  c.api.requestQuickSave = () => { quickSaveCalls += 1; };
  c.api.renderGame = () => {};
  c.api.reportError = () => {};
  c.api.toggleSoundMuted = () => {};
  c.api.toggleFullscreen = () => {};
  c.api.pack1InputLive = () => true;
  c.api.hostKeyDeliveryAllowed = () => true;
  c.api.isRoomIdle = () => true;
  c.api.secondaryKey = () => true;
  c.api.playerKeyInput = () => {};
  c.api.quitRowLabels = () => ['게임 복귀', '저장하기', '도움말', '게임 종료'];
  c.api.menuUiText = (_id, fallback) => fallback;
  c.api.syncChrome = () => {
    c.api.syncNativeMenuLayer();
    c.api.syncSecondaryLayer();
  };

  const syncNativeMenuLayer = () => c.api.syncNativeMenuLayer();
  const syncSecondaryLayer = () => c.api.syncSecondaryLayer();
  const syncFrameErrorOwnership = () => c.api.syncFrameErrorOwnership();
  const showFrameError = (message, options) => c.api.showFrameError(message, options);
  const hideFrameError = () => c.api.hideFrameError();
  const openSecondary = (kind, options) => c.api.openSecondary(kind, options);
  const closeSecondary = () => c.api.closeSecondary();
  const closeNativeMenuSilent = () => c.api.closeNativeMenuSilent();

  function syncChrome() {
    syncNativeMenuLayer();
    syncSecondaryLayer();
  }

  const keydown = (event) => c.api.handleDocumentKeyDown(event);
  window.addEventListener('keydown', keydown);

  return {
    nativeMenu,
    mountDirect: (handlers = {}) => mountNativeMenuLayer(
      document,
      nativeMenuLayer,
      nativeMenu.snapshot(),
      lastSnap,
      catalogs,
      handlers,
    ),
    syncNativeMenuLayer,
    syncFrameErrorOwnership,
    syncChrome,
    showFrameError,
    hideFrameError,
    openSecondary,
    closeSecondary,
    closeNativeMenuSilent,
    focusRetry: () => retry.focus(),
    setFrameErrorHidden: (hidden) => { frameError.hidden = hidden; },
    cleanup: () => {
      retry.removeEventListener('click', countClick);
      window.removeEventListener('keydown', keydown);
      disposeRop1HostStack(c);
    },
    state: () => ({
      activeId: document.activeElement?.id ?? '',
      activeTag: document.activeElement?.tagName ?? '',
      activeMenuAction: document.activeElement?.getAttribute?.('data-menu-action') ?? null,
      activeTab: document.activeElement?.getAttribute?.('data-tab') ?? null,
      layerInert: Boolean(nativeMenuLayer.inert),
      layerHidden: Boolean(nativeMenuLayer.hidden),
      errorHidden: Boolean(frameError.hidden),
      retryClicks,
      quickSaveCalls,
    }),
  };
};
`;
}

async function withRecoveryBrowser(t, fn) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find((p) => p && existsSync(p));
  assert.ok(executablePath, 'headless Chromium browser is required');

  const rootDir = resolve(__TESTS_DIR, '..');
  const harnessBody = buildHarnessModule();
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 } });

  await page.route('http://s21-error-focus.test/**', (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html>
<html lang="ko">
<head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head>
<body>
  <div id="frame-wrap" class="frame-wrap" style="position:relative;width:240px;height:400px">
    <canvas id="game" width="240" height="400"></canvas>
    <div id="native-menu-layer" hidden></div>
    <div id="secondary-menu-layer" hidden></div>
    <div id="frame-error" hidden role="alert" aria-live="assertive">
      <p data-frame-error-text></p>
      <button id="retry" type="button" data-frame-error-retry>다시 불러오기</button>
      <button id="continue" type="button" data-frame-error-continue hidden>계속하기</button>
    </div>
  </div>
  <script type="module" src="/harness.js"></script>
</body>
</html>`,
      });
    }
    if (pathname === '/harness.js') {
      return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: harnessBody });
    }
    const rel = pathname === '/styles.css' ? 'public/styles.css' : pathname.slice(1);
    if (rel.includes('..') || !/^(src|public)\//.test(rel)) {
      return route.fulfill({ status: 404, body: '' });
    }
    try {
      const body = readFileSync(resolve(rootDir, rel));
      const mime = {
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
      };
      return route.fulfill({ contentType: mime[extname(rel)] ?? 'application/octet-stream', body });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });

  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await page.goto('http://s21-error-focus.test/');
  await page.waitForFunction(() => typeof globalThis.createRecoveryHost === 'function');
  await fn(page);
  assert.deepEqual(pageErrors, []);
}

test('S21-UNREL: shared mountNativeMenuLayer and syncNativeMenuLayer preserve error-owned inert and Retry Enter activation across packs 2-6', async (t) => {
  await withRecoveryBrowser(t, async (page) => {
    for (const packId of [2, 3, 4, 5, 6]) {
      // 1. Direct production mount + syncFrameErrorOwnership while resave recovery owns #frame-error.
      const beforeEnter = await page.evaluate((pack) => {
        const h = globalThis.createRecoveryHost(pack);
        globalThis.__host = h;
        h.showFrameError('저장 실패: quota', { retryAction: 'resave', showContinue: true });
        h.focusRetry();
        h.nativeMenu.open(4);
        h.mountDirect({});
        h.syncFrameErrorOwnership();
        return h.state();
      }, packId);

      assert.equal(beforeEnter.layerInert, true, `pack ${packId}: direct mount preserves error-owned inert`);
      assert.equal(beforeEnter.activeId, 'retry', `pack ${packId}: direct mount keeps focus on Retry button`);

      await page.keyboard.press('Enter');
      const afterDirectEnter = await page.evaluate(() => {
        const s = globalThis.__host.state();
        globalThis.__host.cleanup();
        return s;
      });
      assert.equal(afterDirectEnter.retryClicks, 1, `pack ${packId}: Enter activates focused Retry button`);

      // 2. Full syncNativeMenuLayer path (menu closed at resave failure -> retry triggers requestQuickSave).
      const beforeSyncEnter = await page.evaluate((pack) => {
        const h = globalThis.createRecoveryHost(pack);
        globalThis.__host = h;
        h.showFrameError('저장 실패: quota', { retryAction: 'resave', showContinue: true });
        h.focusRetry();
        h.nativeMenu.open(0);
        h.syncNativeMenuLayer();
        const mid = h.state();
        // Close menu again while error still owns, ensuring !menu.open also preserves error inert/focus.
        h.nativeMenu.close(false);
        h.syncNativeMenuLayer();
        return { mid, end: h.state() };
      }, packId);

      assert.equal(beforeSyncEnter.mid.layerInert, true, `pack ${packId}: syncNativeMenuLayer keeps layer inert`);
      assert.equal(beforeSyncEnter.mid.activeId, 'retry', `pack ${packId}: syncNativeMenuLayer keeps Retry focus`);
      assert.equal(beforeSyncEnter.end.layerInert, true, `pack ${packId}: closing menu keeps error-owned inert`);
      assert.equal(beforeSyncEnter.end.activeId, 'retry', `pack ${packId}: closing menu keeps Retry focus`);

      await page.keyboard.press('Enter');
      const afterSyncEnter = await page.evaluate(() => {
        const s = globalThis.__host.state();
        globalThis.__host.cleanup();
        return s;
      });
      assert.equal(afterSyncEnter.retryClicks, 1, `pack ${packId}: Enter activates Retry after syncNativeMenuLayer`);
      assert.equal(afterSyncEnter.quickSaveCalls, 1, `pack ${packId}: Retry resave handler triggers requestQuickSave`);
    }
  });
});

test('S21-V01: Pack 1 preserves error-owned inert, suppresses notebook auto-focus, and keeps Retry Enter activation across open-menu sync and covered QuitMenu retirement', async (t) => {
  await withRecoveryBrowser(t, async (page) => {
    // 1. Pack 1 open-menu sync and direct mount while resave recovery owns #frame-error.
    const pack1Open = await page.evaluate(() => {
      const h = globalThis.createRecoveryHost(1);
      globalThis.__host = h;
      h.showFrameError('저장 실패: quota', { retryAction: 'resave', showContinue: true });
      h.focusRetry();
      h.nativeMenu.open(4);
      const directRes = h.mountDirect({});
      const afterDirect = h.state();
      h.syncNativeMenuLayer();
      const afterSync = h.state();
      return { directFocused: directRes.focused, afterDirect, afterSync };
    });

    assert.equal(pack1Open.directFocused, null, 'pack 1: notebook auto-focus suppressed while frame-error is visible');
    assert.equal(pack1Open.afterDirect.layerInert, true, 'pack 1: direct mount preserves error-owned inert');
    assert.equal(pack1Open.afterDirect.activeId, 'retry', 'pack 1: direct mount keeps focus on Retry');
    assert.equal(pack1Open.afterSync.layerInert, true, 'pack 1: syncNativeMenuLayer preserves error-owned inert');
    assert.equal(pack1Open.afterSync.activeId, 'retry', 'pack 1: syncNativeMenuLayer keeps focus on Retry');

    await page.keyboard.press('Enter');
    const afterOpenEnter = await page.evaluate(() => {
      const s = globalThis.__host.state();
      globalThis.__host.cleanup();
      return s;
    });
    assert.equal(afterOpenEnter.retryClicks, 1, 'pack 1: Enter activates Retry under open notebook');
    assert.equal(afterOpenEnter.errorHidden, true, 'pack 1: stale resave error retires on Retry');
    assert.equal(afterOpenEnter.layerInert, false, 'pack 1: retiring frame-error restores uncovered notebook hit-testing');

    // 2. Pack 1 covered QuitMenu retirement while #frame-error is visible: must NOT clear error-owned inert or steal Retry focus.
    const retiredUnderError = await page.evaluate(() => {
      const h = globalThis.createRecoveryHost(1);
      globalThis.__host = h;
      h.nativeMenu.open(4);
      h.syncChrome();
      h.openSecondary('quit', { phase: 'ingame' });
      const whileCovered = h.state();

      h.showFrameError('저장 실패: quota', { retryAction: 'resave', showContinue: true });
      h.focusRetry();
      // Retire covered QuitMenu while #frame-error still owns recovery.
      h.closeSecondary();
      h.syncNativeMenuLayer();
      const afterQuitRetire = h.state();

      // Also verify #frame-error shown before syncFrameErrorOwnership ran (unhidden first, Retry focused, then syncNativeMenuLayer).
      h.hideFrameError();
      h.setFrameErrorHidden(false);
      h.focusRetry();
      h.syncNativeMenuLayer();
      const beforeExplicitOwnership = h.state();

      return { whileCovered, afterQuitRetire, beforeExplicitOwnership };
    });

    assert.equal(retiredUnderError.whileCovered.layerInert, true, 'pack 1: covered QuitMenu sets layer inert');
    assert.equal(retiredUnderError.afterQuitRetire.layerInert, true,
      'pack 1: retiring covered QuitMenu preserves error-owned inert while #frame-error is visible');
    assert.equal(retiredUnderError.afterQuitRetire.activeId, 'retry',
      'pack 1: retiring covered QuitMenu under visible #frame-error keeps focus on Retry');
    assert.equal(retiredUnderError.beforeExplicitOwnership.layerInert, true);
    assert.equal(retiredUnderError.beforeExplicitOwnership.activeId, 'retry',
      'pack 1: notebook auto-focus suppressed whenever #frame-error is visible');

    await page.keyboard.press('Enter');
    const afterRetireEnter = await page.evaluate(() => {
      const s = globalThis.__host.state();
      globalThis.__host.cleanup();
      return s;
    });
    assert.equal(afterRetireEnter.retryClicks, 1, 'pack 1: Enter activates Retry after covered QuitMenu retired');

    // 3. Control: retiring covered QuitMenu when #frame-error is hidden clears covered-secondary inert and focuses tab 4.
    const normalRetire = await page.evaluate(() => {
      const h = globalThis.createRecoveryHost(1);
      h.nativeMenu.open(4);
      h.syncChrome();
      h.openSecondary('quit', { phase: 'ingame' });
      const covered = h.state();
      h.closeSecondary();
      h.syncChrome();
      const uncovered = h.state();
      h.cleanup();
      return { covered, uncovered };
    });

    assert.equal(normalRetire.covered.layerInert, true);
    assert.equal(normalRetire.covered.layerHidden, true);
    assert.equal(normalRetire.uncovered.layerInert, false, 'pack 1: covered-secondary inert clears when QuitMenu retires without error');
    assert.equal(normalRetire.uncovered.layerHidden, false);
    assert.equal(normalRetire.uncovered.activeMenuAction, 'tab');
    assert.equal(normalRetire.uncovered.activeTab, '4', 'pack 1: uncovered overview restores tab 4 focus');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-mini-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-mini-pointer", async () => {
// Native nativeLoop 0x65354..0x65374 and nativeTouchHandleEvent
// 0x653a8..0x653c8 lock the same midas_mutex (GOT 0x76ea0 -> 0x82c00).
// DEX GameSurface.queueTouch 0x3d21c queues GL delivery. A view's transparent
// hit layers and cell buttons represent guest coordinates, like its canvas.
const miniProbe = `
window.s21Mini = {
  enterGame() {
    closeTitleMenuSilent();
    enterGameChrome();
  },
  reserve(id) {
    // A minimal op19 event reaches the production loader8/frame pump;
    // all views, images, sprites, font, input wiring and painting are real.
    session = new GameSession({
      mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '13' + id.toString(16).padStart(2, '0') }] },
        strings: { entries: [] } }] },
      spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: GAME_PACK,
    });
    session.loadMap(0); session.drainEffects(); session.tick();
    lastSnap = session.snapshot();
    processEffects(session.drainEffects(), request);
    frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
  },
  state: () => ({ ...window.s21App.snapshot(), wait: session?.wait,
    popup: mg?.session.snapshot().popup, ready: mg?.controller.ready }),
  step: () => mg.controller.step(),
};`;

test('S21-03: shipped loader firstPaint serializes a loading-root press to the completed mini hit layer', async t => {
  const h = await appBrowser(t, { extraProbe: miniProbe }), page = h.page;
  await page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  // Finish startup art and its owner before the mini's firstPaint barrier.
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => window.s21App.snapshot());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');
  assert.equal(boot.screen, 'title');
  await page.evaluate(() => window.s21Mini.enterGame());
  let release;
  const images = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  let held = 0;
  await page.route('**/assets/images/**', async route => {
    held++;
    await images;
    await route.fallback();
  });
  await page.evaluate(() => { window.s21Mini.reserve(2); window.s21App.pump(); });
  await page.waitForFunction(() => window.s21Mini.state().busy && window.s21Mini.state().ready === false,
    undefined, { polling: 10 });
  assert.equal(await page.locator('#panel-minigame').isHidden(), true);
  const canvas = page.locator('canvas#game');
  const box = await canvas.boundingBox();
  assert.ok(box?.width > 0);
  const point = { x: box.x + box.width / 2, y: box.y + box.height * 0.45 };
  // EventMgr_tickEvent 0x395d8..0x395f0 and LoadFrame_Process 0x4d7ec..0x4d69c:
  // keep retiring room canvas visible during synchronous resource work;
  // publish nothing until the first completely composed MiniGame frame.
  assert.equal(await page.evaluate(p => document.elementFromPoint(p.x, p.y)?.id, point), 'game');
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  assert.equal(await page.evaluate(() => window.s21Mini.state().popup), 0);
  release();
  await page.waitForFunction(() => !window.s21Mini.state().busy && window.s21Mini.state().ready,
    undefined, { polling: 10 });
  assert.ok(held > 0, 'the real firstPaint waited on shipped images');
  assert.equal(await page.locator('#panel-minigame').isHidden(), false);
  assert.equal(await page.evaluate(p => document.elementFromPoint(p.x, p.y)?.className, point), 'mg-hit');
  // MiniGame_checkTouchPoint 0x53064..0x53088 synthesizes OK for a popup;
  // MiniGame_Render consumes the retained point on the next mini Render.
  assert.equal(await page.evaluate(() => window.s21Mini.state().popup), 0);
  await page.evaluate(() => window.s21Mini.step());
  assert.equal(await page.evaluate(() => window.s21Mini.state().popup), -1);
  await page.mouse.up();
  assert.equal(await page.evaluate(() => window.s21Mini.state().halt), false);
  assert.deepEqual(h.errors, []);
});

// MiniGame_KeyPressed 0x54020 calls MC_knlCurrentTime, then stores
// that callback-delivery time at 0x5403c. Busy time cannot become hold time.
test('S21-03: a mounted ID1 mg-cell hold starts at frame completion', async t => {
  const browser = await createS14Browser();
  t.after(() => browser.close());
  const game = await browser.game(1);
  t.after(() => game.close());
  const page = game.page;
  await page.evaluate(async () => {
    const { createBusyFrame, installBusyFrameInput } = await import('/src/packs/rop1/presentation/ui/busy-frame.js');
    const s = window.s14;
    document.getElementById('host').id = 'panel-minigame';
    s.session.dispatch({ type: 'confirm' });
    s.frame(0);
    s.busy = createBusyFrame();
    installBusyFrameInput({ owner: document, frame: s.busy, isGuestKey: () => false,
      pointerTarget: () => s.handle.currentCanvas() });
    s.owner = s.busy.begin();
  });
  const cell = page.locator('.mg-cell').first(), box = await cell.boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const during = await page.evaluate(() => window.s14.snapshot().holding);
  await page.evaluate(() => { window.s14.time = 800; window.s14.busy.finish(window.s14.owner); });
  const after = await page.evaluate(() => window.s14.snapshot().holding);
  await page.mouse.up();
  assert.equal(during, null, 'the cell handler cannot run inside the busy frame');
  assert.deepEqual(after, { index: 0, startMs: 800 });
  assert.equal(await page.evaluate(() => window.s14.snapshot().holding), null);
  assert.deepEqual(game.errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-v01-wall-fractional-dpr.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-v01-wall-fractional-dpr", async () => {
// MiniGame_Render 0x54d88 (0x54dfc ID0 branch -> 0x54e0c..0x54e34) reads the
// same LCD height/width as room rendering and blits to the full 240x400 LCD
// context via MC_grpCopyFrameBuffer (0x5f49c). The wall minigame has one
// unified display/input transform without an independent aspect-ratio-fit canvas.
// MiniGame_checkTouchPoint 0x53040 (0x532a4..0x53338) divides (y-127) by 48
// at 0x53308, doubles the quotient at 0x53314, and stores the selected cell.
// Logical Y=175 is the top of row 1 (cell 2), and Y=223 is the top of row 2 (cell 4).
// FixedRenderGeometry.touchY (classes.dex:0x3c548) projects through the retained
// full-surface height/margin/scale. The wall stage and canvas must fill the same
// explicitly sized frame-wrap as other minigames at fractional DPR.

test('S21-V01: fractional DPR sizes the wall canvas to the full frame-wrap and keeps row boundaries', async () => {
  await inputBrowser(async (page, errors) => {
    await startGame(page);
    await page.evaluate(() => globalThis.s22.mountMini(0));
    await page.waitForFunction(() => {
      const st = globalThis.s22.state();
      return st.mini && st.miniReady && st.miniPresented && !st.busy;
    });

    // Dismiss instructions popup ('확인')
    await page.keyboard.press('5');
    await page.waitForFunction(() => {
      const st = globalThis.s22.state();
      return st.mini?.popup === -1 && !st.busy;
    });

    const geometry = await page.evaluate(() => {
      const fw = document.querySelector('.frame-wrap').getBoundingClientRect();
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      const stage = document.querySelector('#panel-minigame .mg-wall-stage').getBoundingClientRect();
      return {
        frameWrap: { width: fw.width, height: fw.height },
        wall: { width: wall.width, height: wall.height },
        stage: { width: stage.width, height: stage.height },
      };
    });

    // At DPR 1.3 and viewport 393x851, rounded buffer 511x1106 creates frame-wrap height 655.296875px.
    // The native wall canvas and stage must match frame-wrap height exactly (not 655px via aspect-ratio).
    assert.equal(geometry.wall.height, geometry.frameWrap.height,
      `wall canvas height (${geometry.wall.height}) must equal frame-wrap height (${geometry.frameWrap.height})`);
    assert.equal(geometry.stage.height, geometry.frameWrap.height,
      `wall stage height (${geometry.stage.height}) must equal frame-wrap height (${geometry.frameWrap.height})`);

    // A tap just below the native row 0/1 boundary (logical x=90, y=175.05 in the displayed wall image)
    // must hit row 1 cell 2, not fall into row 0 cell 0 due to an under-height canvas.
    const pointRow1 = await page.evaluate(() => {
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      return {
        x: wall.left + (90 / 240) * wall.width,
        y: wall.top + (175.05 / 400) * wall.height,
      };
    });
    await page.mouse.click(pointRow1.x, pointRow1.y);
    await page.waitForTimeout(200);

    const snapRow1 = await page.evaluate(() => globalThis.s22.state().mini);
    assert.equal(snapRow1.selected, 2, 'tap at visual y=175.05 must select cell 2 (row 1)');
    assert.deepEqual(snapRow1.counters, [0, 0, 1, 0, 0, 0], 'cell 2 counter increments');

    // A tap just below the native row 1/2 boundary (logical x=90, y=223.05 in the displayed wall image)
    // must hit row 2 cell 4, not fall into row 1 cell 2.
    const pointRow2 = await page.evaluate(() => {
      const wall = document.querySelector('#panel-minigame .mg-wall').getBoundingClientRect();
      return {
        x: wall.left + (90 / 240) * wall.width,
        y: wall.top + (223.05 / 400) * wall.height,
      };
    });
    await page.mouse.click(pointRow2.x, pointRow2.y);
    await page.waitForTimeout(200);

    const snapRow2 = await page.evaluate(() => globalThis.s22.state().mini);
    assert.equal(snapRow2.selected, 4, 'tap at visual y=223.05 must select cell 4 (row 2)');
    assert.deepEqual(snapRow2.counters, [0, 0, 1, 0, 1, 0], 'cell 4 counter increments');

    assert.deepEqual(errors, []);
  }, { viewport: { width: 393, height: 851 }, deviceScaleFactor: 1.3 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-host-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-host-input", async () => {
// TitleFrame_KeyPressed 0x5e1e8..0x5e230: any key, including -16,
// requests loader4 only when the Process counter is greater than nine.
test('S22-01 Back retains the interactive title counter gate', () => {
  let frame = 9;
  const menu = createNativeTitleMenu({ getProcessFrame: () => frame, deferTitleDismiss: true });
  assert.equal(menu.pressKey('back').intent, null);
  frame = 10;
  assert.equal(menu.pressKey('back').intent.type, 'title-dismissed');
});

// MainActivity.dispatchKeyEvent dex:0x3d5c4..0x3d5e2 forwards every
// ACTION_DOWN with getRepeatCount. onHandleEvent 0x56974..0x56990 has
// no repeat gate. OptionMenu_KeyPressed -5/53/-16 all enter 0x5b31c.
test('S22-04 repeated phone commands reach title and secondary owners', async () => {
  await inputBrowser(async (page, errors) => {
    await repeatKey(page, 'Escape', 'Escape');
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    for (const [key, code] of [['5', 'Digit5'], ['5', 'Numpad5'], ['Enter', 'Enter'], [' ', 'Space'], ['Escape', 'Escape']]) {
      await page.keyboard.press('5');
      await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
      await repeatKey(page, '5', 'Digit5', { ctrlKey: true });
      assert.equal(await page.evaluate(() => globalThis.s22.state().secondary), 'options');
      await repeatKey(page, key, code);
      await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    }
    await startGame(page);
    for (const key of ['5', 'Escape']) {
      await page.evaluate(() => globalThis.s22.openOptions());
      await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
      await repeatKey(page, key, key === '5' ? 'Digit5' : 'Escape');
      await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    }
    assert.deepEqual(errors, []);
  });
});

// MainActivity.toWipiKey dex:0x3d634 maps BACK to -16; onHandleEvent
// 0x5698c forwards it to the active owner. OptionMenu_KeyPressed
// 0x5b180 -> 0x5b31c saves/returns. MiniGame_KeyProc 0x54304/0x54384
// handles popup CLR; active slate CLR 0x54474 -> 0x54c20 exits.
test('S22-01 browser Back and Escape reach the same title and minigame owners', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    const before = await page.evaluate(() => globalThis.s22.state().title.mainSelected);
    await back(page);
    assert.equal(await page.evaluate(() => globalThis.s22.state().title.mainSelected), before);
    assert.equal(await page.evaluate(() => globalThis.s22.state().title.view), 'main');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.s22.state().secondary === 'options');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => globalThis.s22.state().secondary === null);
    await startGame(page);
    await page.evaluate(() => globalThis.s22.mountMini(3));
    await page.waitForFunction(() => globalThis.s22.state().miniReady && globalThis.s22.state().mini?.popup === 0);
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
    await back(page);
    // The mounted fixture has no story request to resolve. Observe the
    // real mini result before the host correctly rejects that stale handoff.
    await page.waitForFunction(() => globalThis.s22.state().mini?.result?.outcome === 'return');
    for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await back(page);
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
      if (id !== 3) {
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.result), null);
      }
    }
    for (const [popup, outcome] of [[2, 'success'], [3, 'failure']]) {
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.evaluate(value => globalThis.s22.popup(value), popup);
      await back(page);
      await page.waitForFunction(outcome => globalThis.s22.state().mini?.result?.outcome === outcome, outcome);
    }
    assert.deepEqual(errors, []);
  });
});

// onHandleEvent 0x56974..0x56990 delivers DOWN/UP to the current owner.
// MiniGame_KeyPressed 0x54010..0x5401c preserves the first key; every
// MiniGame_KeyReleased 0x53f54..0x53f60 clears it to -9999. KeyProc
// 0x542f8..0x543a4 consumes CLR during Render before its release.
// Approved ROP1-B130 (S14-01): the port correction releases the latch only
// when the released key is the latched key, so a Back UP of another key
// leaves ArrowRight held and latched; its DOWN is dropped and the popup
// stays open until ArrowRight itself is released. Mini 1 additionally
// follows Approved ROP1-B97 (S13-02), which keeps the Dryer latch across
// the same non-matching Back UP.
test('S22-01 completed Back releases a held direction before the next Back', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await startGame(page);
    for (const id of [0, 1, 2, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.keyboard.down('ArrowRight');
      let arrowHeld = true;
      try {
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), 0,
          `mini ${id}: the first Back DOWN preserves the held direction`);
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), 0,
          `mini ${id}: Approved ROP1-B130 keeps ArrowRight latched across the Back UP`);
        await page.keyboard.up('ArrowRight');
        arrowHeld = false;
        await back(page);
        assert.equal(await page.evaluate(() => globalThis.s22.state().mini.popup), -1,
          `mini ${id}: releasing the held direction lets the next Back dismiss`);
      } finally {
        if (arrowHeld) await page.keyboard.up('ArrowRight');
      }
    }
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-letterbox.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-letterbox", async () => {
// FixedRenderGeometry.touchX/Y dex:0x3c4f8/0x3c548 clamps every
// GameSurface touch to 0..239/0..399. MiniGame_checkTouchPoint
// 0x53064..0x53088 checks popup before coordinates and delivers -5.
test('S22-07 letterbox DOWN reaches every mini popup through its frame queue', async () => {
  await inputBrowser(async (page, errors) => {
    await back(page);
    await page.waitForFunction(() => globalThis.s22.state().title?.view === 'main');
    await page.keyboard.press('ArrowDown');
    await startGame(page);
    for (const id of [0, 1, 2, 3, 4, 5, 6]) {
      await page.evaluate(id => globalThis.s22.mountMini(id), id);
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      const geometry = await page.evaluate(() => ({ main: document.querySelector('#game').getBoundingClientRect().toJSON(), mini: globalThis.s22.miniFrame() }));
      assert.equal(geometry.main.width, 0, 'room canvas is hidden during a mini');
      assert.deepEqual([geometry.mini.x, geometry.mini.y, geometry.mini.width, geometry.mini.height], [0, 20, 360, 600]);
      const immediate = await page.evaluate(() => {
        document.body.dispatchEvent(new PointerEvent('pointerdown', {
          pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0,
          clientX: 180, clientY: 5, bubbles: true, cancelable: true,
        }));
        return globalThis.s22.state().mini.popup;
      });
      assert.equal(immediate, 0, 'DOWN queues input; the scheduled frame consumes it');
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
      await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerup', {
        pointerId: 71, pointerType: 'touch', isPrimary: true,
        clientX: 180, clientY: 5, bubbles: true,
      })));
      assert.equal(await page.evaluate(() => globalThis.s22.state().mini.result), null);
    }
    // Real pointer plumbing also admits a bottom margin and side margins
    // after a resize, using the new current frame instead of a cached rect.
    for (const [width, height, x, y] of [[360, 640, 180, 635], [720, 640, 5, 320], [720, 640, 715, 320]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.mouse.click(x, y);
      await page.waitForFunction(() => globalThis.s22.state().mini?.popup === -1);
    }
    for (const [popup, outcome] of [[2, 'success'], [3, 'failure']]) {
      await page.evaluate(() => globalThis.s22.mountMini(3));
      await page.waitForFunction(() => globalThis.s22.state().miniReady);
      await page.evaluate(value => globalThis.s22.popup(value), popup);
      await page.mouse.click(5, 320);
      await page.waitForFunction(outcome => globalThis.s22.state().mini?.result?.outcome === outcome, outcome);
    }
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-safe-area.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-safe-area", async () => {
// Host geometry helper 0x1a9e64..0x1a9ea4 fits the whole 240x400
// frame at min(W/240,H/400) and centers it. MainActivity.onCreate
// dex:0x3d9e0..0x3da0e supplies the full available surface. Browser
// safe-area padding must therefore be removed from available W/H first.
test('S22-10 the full frame and softkeys fit inside the safe-area content box', async () => {
  await inputBrowser(async (page, errors) => {
    const cdp = await page.context().newCDPSession(page);
    for (const [width, height, top, right, bottom, left] of [
      [240, 400, 44, 0, 34, 0], [400, 240, 0, 44, 0, 34],
      [360, 640, 44, 12, 34, 20], [800, 400, 30, 25, 18, 40],
      [360, 640, 0, 0, 0, 0], [240, 400, 0, 0, 0, 0],
    ]) {
      await page.setViewportSize({ width, height });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } });
      const rect = await page.evaluate(() => ({
        ...document.querySelector('.frame-wrap').getBoundingClientRect().toJSON(),
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      const scale = Math.min((width - left - right) / 240, (height - top - bottom) / 400);
      // S22-01: the APK's FCVTZU draw offset is an integer, and the port now
      // places the frame on that same truncated integer margin touch uses
      // (B85 shared margin), so center on the truncated spare.
      const cw = width - left - right, ch = height - top - bottom;
      const expected = { width: 240 * scale, height: 400 * scale,
        x: left + Math.trunc((cw - 240 * scale) / 2), y: top + Math.trunc((ch - 400 * scale) / 2) };
      for (const key of ['x', 'y', 'width', 'height']) {
        assert.ok(Math.abs(rect[key] - expected[key]) <= 1 / 32,
          `${width}x${height} ${key}: ${rect[key]} versus ${expected[key]} (CSS subpixel precision)`);
      }
      assert.ok(rect.y + (398 / 400) * rect.height <= height - bottom, 'bottom softkey row stays visible');
      assert.equal(rect.scrollHeight, height);
      assert.equal(rect.scrollWidth, width);
    }
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-touch-action-surface.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-touch-action-surface", async () => {
// S22-01 (round 24): the pack-1 game surface is ONE press-only fullscreen
// surface, exactly like the native GameSurface. A finger that lands on the
// 240x400 image, on the black letterbox bars or on a minigame stays one press
// until it physically lifts; finger drift is not a browser pan and must never
// cancel the pointer stream.
//
// Native rule (libroomofprey1.arm32):
// - onHandleEvent 0x56964 dispatches type 19 (DOWN) to MainFrame_PointPress
//   0x4d980 and type 20 (UP) to MainFrame_PointRelease 0x4d9a8. Type 21
//   (MOVE) has no case: the compare chain (cmp r0,#0x13 / #0x14 / #2 / #3)
//   returns through bx lr without calling anything.
// - MainFrame_PointPress runs the installed MainFrame_setTouchPointTime
//   0x4e140: stores _tPointPressTime and, for the minigame families, stores
//   the point and writes _tPointReleaseTime = -1 (mvn r0,#0 / mvn r4,#0,
//   strd r4,r5 at 0x4e1d0). MainFrame_PointRelease runs
//   MainFrame_setTouchReleaseTime 0x4e0c8, which writes the release point
//   only when the type-20 event arrives (strd r0,r1 at 0x4e118).
// - MiniGame_Render repeats a held lock digit only while the press time is
//   set and the release time is still -1: cmp r2,#0x3e8 at 0x557f8 (only
//   after 1000 ms), tst r3,#3 at 0x54ff4 (every 4th render) then
//   MiniGame_Lock_ReleaseTouch 0x52b38 at 0x54ffc. Nothing on the MOVE path
//   touches either time, so the repeat keeps stepping until the finger lifts.
// - The view is one fullscreen GLSurfaceView with no scrolling parent, so the
//   browser never legitimately owns the gesture as a pan.
//
// Browser rule: pointercancel instead of pointermove/pointerup is fired once
// a touch that started on a touch-action auto/manipulation element moves past
// the pan slop. The effective touch-action is the intersection along the
// ancestor chain, so public/styles.css gives the pack-1 normal-play stage
// (html[data-pack="1"]:not([data-inspect="1"]) .stage) touch-action: none.
// That mirrors the single native surface, covers the letterbox and every
// minigame cell, and leaves inspect mode and packs 2-6 on the default.
//
// The tests below drive the production app page and the production
// mountMiniGame view with the real stylesheet and real CDP touch input.


const root = fileURLToPath(new URL('../', __TESTS_URL));

const miniShell = `<!doctype html><html lang="ko" data-pack="1"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="stylesheet" href="/styles.css"></head>
<body><main class="stage"><div class="frame-wrap" style="width:240px;height:400px">
<canvas id="game" width="240" height="400" hidden></canvas>
<section id="panel-minigame" class="panel"></section>
</div></main>
<script type="module">
import { mountMiniGame } from '/src/packs/rop1/presentation/minigames/view.js';
import { MiniGameSession } from '/src/packs/rop1/domain/minigames/session.js';
import { loadManifest, groupChildren } from '/src/resources/assets.js';
import { createBitmapFont } from '/src/platform/classic/font.js';

const params = new URLSearchParams(globalThis.location.search);
const id = Number(params.get('id') ?? 4);
const manifest = loadManifest(await (await globalThis.fetch('/assets/manifest.json')).json());
const font = createBitmapFont(await (await globalThis.fetch('/assets/font.json')).json());
const sprites = id < 2 ? (await (await globalThis.fetch('/assets/sprites.json')).json()).sprites : [];
const jobs = new Map();
let next = 0;
const state = globalThis.s22 = { time: 2000 };
state.session = new MiniGameSession({ id });
state.assets = {
  groupChildren: name => groupChildren(manifest, name),
  sprite: name => sprites.find(entry => entry.name === name),
  font,
};
state.handle = mountMiniGame(globalThis.document.getElementById('panel-minigame'), {
  session: state.session,
  assets: state.assets,
  nativeKeyRender: id !== 1,
  nativeDryerInput: id === 1,
  nativeRgb565Presentation: true,
  now: () => state.time,
  scheduler: { requestFrame(fn) { jobs.set(++next, fn); return next; }, cancelFrame(n) { jobs.delete(n); } },
  timerRemainingMs: () => 60000,
});
state.frame = (dt = 50) => {
  state.time += dt;
  const due = [...jobs.values()];
  jobs.clear();
  for (const fn of due) fn(state.time);
  return state.session.snapshot();
};
if (state.handle.firstPaint) await state.handle.firstPaint;
state.ready = true;
</script></body></html>`;

function findBrowserExecutable() {
  return [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find(candidate => candidate && existsSync(candidate));
}

let server;
let browser;
let baseUrl;

before(async () => {
  server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(resolve(root, 'public/index.html')));
        return;
      }
      if (url.pathname === '/mini') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(miniShell);
        return;
      }
      const file = resolve(root, url.pathname.startsWith('/src/') ? `.${url.pathname}` : `public${url.pathname}`);
      if (!file.startsWith(root) || !existsSync(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const contentType = {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.html': 'text/html',
        '.webmanifest': 'application/manifest+json',
      }[extname(file)] ?? 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const executablePath = findBrowserExecutable();
  assert.ok(executablePath, 'a headless Chromium browser is required');
  browser = await chromium.launch({ executablePath, headless: true });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise(done => server.close(done));
});

async function openPage() {
  const context = await browser.newContext({
    viewport: { width: 393, height: 873 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  return { context, page };
}

function recordPointerEvents(page) {
  return page.evaluate(() => {
    globalThis.s22PointerLog = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      globalThis.addEventListener(type, event => {
        globalThis.s22PointerLog.push({
          type,
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        });
      }, true);
    }
  });
}

const point = (x, y, id) => ({ x, y, id, radiusX: 1, radiusY: 1, force: 1 });

test('S22-01: a drifting finger in the pack-1 letterbox stays one press until lift and admits a second finger', async () => {
  const { context, page } = await openPage();
  try {
    await page.goto(`${baseUrl}/?game=1`);
    await page.waitForFunction(() => globalThis.document.documentElement.getAttribute('data-pack') === '1',
      undefined, { polling: 50 });
    const geometry = await page.evaluate(() => {
      const stage = globalThis.document.querySelector('main.stage');
      const frame = globalThis.document.querySelector('.frame-wrap');
      const s = stage.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      return {
        stage: { x: s.x, y: s.y, width: s.width, height: s.height },
        frame: { x: f.x, y: f.y, width: f.width, height: f.height },
        touchAction: globalThis.getComputedStyle(stage).touchAction,
      };
    });
    // The chosen viewport leaves a black letterbox bar above the 240:400
    // frame; the APK projects touches from that margin through the same
    // GameSurface.onTouchEvent clamp.
    assert.ok(geometry.frame.y >= 40, `expected a top letterbox bar, got ${geometry.frame.y}`);
    await recordPointerEvents(page);
    const cdp = await context.newCDPSession(page);
    const start = point(geometry.stage.x + geometry.stage.width / 2, geometry.frame.y / 2, 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [point(start.x, start.y + step * 5, 1)],
      });
      await page.waitForTimeout(15);
    }
    const firstLift = point(start.x, start.y + 30, 1);
    const second = point(start.x + 30, start.y + 40, 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [firstLift, second] });
    await page.waitForTimeout(100);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
    const events = await page.evaluate(() => globalThis.s22PointerLog);

    // ACTION_MOVE (type 21) is ignored natively: the drift keeps the press.
    assert.deepEqual(events.filter(event => event.type === 'pointercancel'), [],
      'finger drift must not produce a browser pointercancel');
    // Two tracked pointers (GameSurface.onTouchEvent admits a second DOWN
    // while activeTouches.size() < 2), both released at their lift points.
    const downs = events.filter(event => event.type === 'pointerdown');
    assert.equal(downs.length, 2, `both fingers must be admitted: ${JSON.stringify(downs)}`);
    const ups = events.filter(event => event.type === 'pointerup');
    assert.equal(ups.length, 2, `both fingers must release at lift: ${JSON.stringify(ups)}`);
    const lifted = (x, y) => ups.some(event => Math.abs(event.x - x) <= 1 && Math.abs(event.y - y) <= 1);
    assert.ok(lifted(firstLift.x, firstLift.y), `first UP must use the lift point: ${JSON.stringify(ups)}`);
    assert.ok(lifted(second.x, second.y), `second UP must use the lift point: ${JSON.stringify(ups)}`);
    // Mechanism: the whole pack-1 normal-play surface is press-only.
    assert.equal(geometry.touchAction, 'none', 'pack-1 stage must be touch-action:none in normal play');
  } finally {
    await context.close();
  }
});

test('S22-01: an arrow held in a lock minigame keeps the native four-render repeat while the finger drifts', async () => {
  const { context, page } = await openPage();
  try {
    await page.goto(`${baseUrl}/mini?id=4`);
    await page.waitForFunction(() => globalThis.s22?.ready === true, undefined, { polling: 50 });
    // Same popup dismissal as the other mounted-minigame host tests.
    await page.keyboard.down('Enter');
    await page.evaluate(() => globalThis.s22.frame());
    await page.keyboard.up('Enter');
    await page.waitForFunction(() => globalThis.s22.session.snapshot().popup === -1);
    await recordPointerEvents(page);

    const cell = page.locator('[aria-label="자릿수 1 올리기"]');
    const box = await cell.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0, 'lock up-arrow cell must be visible');
    const cdp = await context.newCDPSession(page);
    const press = point(box.x + box.width / 2, box.y + box.height / 2, 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [press] });
    await page.evaluate(() => globalThis.s22.frame(50));
    const afterFirstRender = await page.evaluate(() => globalThis.s22.session.snapshot().digits[0]);
    assert.equal(afterFirstRender, 1, 'the press consumes the queued point once');
    // 30 renders = 1500 ms > the native 1000 ms gate at 0x557f8, with a
    // 1 px drift per render (30 px total) to cross the browser pan slop.
    for (let step = 1; step <= 30; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [point(press.x, press.y + step, 1)],
      });
      await page.evaluate(() => globalThis.s22.frame(50));
    }
    const held = await page.evaluate(() => globalThis.s22.session.snapshot().digits[0]);
    const events = await page.evaluate(() => globalThis.s22PointerLog);
    assert.deepEqual(events.filter(event => event.type === 'pointercancel'), [],
      'drifting on a lock arrow must not cancel the press');
    // MiniGame_Render 0x54ff4/tst r3,#3 + 0x54ffc -> 0x52b38: after the
    // 1000 ms gate the digit steps every 4th render. 30 renders after the
    // initial press is 4 total steps in the deterministic frame clock; any
    // value above the single press step proves the repeat survived.
    assert.ok(held >= 3, `lock repeat must keep stepping until lift, got digit ${held}`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
  } finally {
    await context.close();
  }
});

test('S22-01: canvas (room) touches keep their press-only stream, and inspect mode keeps the browser default', async () => {
  const { context, page } = await openPage();
  try {
    await page.goto(`${baseUrl}/?game=1`);
    await page.waitForFunction(() => globalThis.document.documentElement.getAttribute('data-pack') === '1',
      undefined, { polling: 50 });
    const canvas = await page.evaluate(() => {
      const rect = globalThis.document.querySelector('canvas#game').getBoundingClientRect();
      return {
        x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        touchAction: globalThis.getComputedStyle(globalThis.document.querySelector('canvas#game')).touchAction,
      };
    });
    assert.ok(canvas.width > 0 && canvas.height > 0, 'room canvas must be laid out');
    assert.equal(canvas.touchAction, 'none');
    await recordPointerEvents(page);
    const cdp = await context.newCDPSession(page);
    const start = point(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2, 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [point(start.x, start.y + step * 5, 1)],
      });
      await page.waitForTimeout(15);
    }
    const lift = point(start.x, start.y + 30, 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(100);
    const events = await page.evaluate(() => globalThis.s22PointerLog);
    assert.deepEqual(events.filter(event => event.type === 'pointercancel'), []);
    const ups = events.filter(event => event.type === 'pointerup');
    assert.equal(ups.length, 1);
    assert.ok(Math.abs(ups[0].x - lift.x) <= 1 && Math.abs(ups[0].y - lift.y) <= 1,
      'canvas UP must use the lift point');

    // ?inspect=1 is the diagnostic stack; it stays on the browser default
    // (scrollable panels below the frame) and is not part of the game surface.
    await page.goto(`${baseUrl}/?game=1&inspect=1`);
    await page.waitForFunction(() => globalThis.document.documentElement.getAttribute('data-inspect') === '1',
      undefined, { polling: 50 });
    const inspectTouch = await page.evaluate(() =>
      globalThis.getComputedStyle(globalThis.document.querySelector('main.stage')).touchAction);
    assert.equal(inspectTouch, 'auto', 'inspect mode must keep the browser default');
  } finally {
    await context.close();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-v01-float32-pointer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-v01-float32-pointer", async () => {
// FixedRenderGeometry.touchX/touchY (classes.dex code_items 0x3c4f8/0x3c548,
// insns 0x3c516..0x3c544 and 0x3c566..0x3c594):
//   trunc((x * width / max(1, viewW) - marginX) / scale), clamp 0..239 / 0..399.
// MainActivity$GameSurface.onTouchEvent (code_item 0x3c878) passes
// MotionEvent.getX/getY at 0x3c982/0x3c99a and getWidth/getHeight at
// 0x3c98a/0x3c9a2; onMeasure 0x3cfec builds FixedRenderGeometry(w,h,240,400)
// from the same specs and calls setFixedSize(w,h) at 0x3d03a, so viewW is
// geometry.width and a physical pixel p maps to trunc((p - draw)/scale),
// where S22-01 sets draw to the truncated integer margin (the APK keeps
// the float margin in Java touch).
// Chromium delivers the same physical pixel as binary32 CSS pixels
// (clientX = Math.fround(p / dpr)), which is a few ulps below p/dpr.

const FRACTIONAL_DPRS = [1.1, 1.25, 1.5, 1.75, 2.25, 2.5, 2.625];
const VIEWPORTS = [
  [1280, 720], [1920, 1080], [1366, 768], [1440, 900], [1536, 864],
  [2560, 1440], [1463, 823], [1024, 768], [800, 600], [360, 640],
  [390, 844], [393, 900], [412, 915], [240, 400], [288, 600], [391, 845],
];

function project(cssW, cssH, nominalDpr) {
  // window.devicePixelRatio is the browser's binary32 device scale
  // (deviceScaleFactor 1.1 reports 1.100000023841858).
  const dpr = Math.fround(nominalDpr);
  const width = Math.round(cssW * dpr), height = Math.round(cssH * dpr);
  const geometry = rop1DisplayGeometry(width, height);
  const rect = { left: 0, top: 0, width: cssW, height: cssH };
  const useW = width * 400 <= height * 240;
  const sn = useW ? width : height, sd = useW ? 240 : 400;
  const marginXNum = width * sd - 240 * sn, marginYNum = height * sd - 400 * sn;
  // S22-01: the port projects from the truncated integer origin, so logical
  // k starts at the physical pixel ceil(draw + k*scale) with scale = sn/sd
  // (the APK exact float-margin boundary ceil(margin + k*scale) is one
  // pixel later whenever the margin has a fraction).
  const firstPixel = (draw, k) => Math.ceil((2 * sd * draw + 2 * k * sn) / (2 * sd));
  return { dpr, width, height, geometry, rect, marginXNum, marginYNum, firstPixel };
}

test('S22-V01 binary32 pointer at every fractional-DPR physical boundary maps to the shared-margin logical pixel', () => {
  let checked = 0;
  for (const [cssW, cssH] of VIEWPORTS) {
    for (const nominalDpr of FRACTIONAL_DPRS) {
      const { dpr, width, height, geometry, rect, firstPixel }
        = project(cssW, cssH, nominalDpr);
      for (let k = 0; k < 240; k++) {
        const p = firstPixel(geometry.drawX, k);
        if (p < 0 || p >= width) continue;
        const point = rop1DisplayPoint({
          clientX: Math.fround(p / dpr), clientY: Math.fround(200.5 / dpr),
        }, geometry, rect, dpr);
        assert.equal(point.x, k, `${cssW}x${cssH}@${dpr} physical x ${p}`);
        checked++;
      }
      for (let k = 0; k < 400; k++) {
        const p = firstPixel(geometry.drawY, k);
        if (p < 0 || p >= height) continue;
        const point = rop1DisplayPoint({
          clientX: Math.fround(120.5 / dpr), clientY: Math.fround(p / dpr),
        }, geometry, rect, dpr);
        assert.equal(point.y, k, `${cssW}x${cssH}@${dpr} physical y ${p}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 60000, `checked ${checked} boundaries`);
});

test('S22-V01 cited viewports and integer DPRs keep the exact APK boundary', () => {
  // 1280x720 CSS at DPR 1.25: 1600x900 buffer, scale 2.25, marginX 530.
  // Logical 152 starts at physical 530 + 152*2.25 = 872, the quick-save icon.
  const wide = project(1280, 720, 1.25);
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(871 / wide.dpr), clientY: Math.fround(878 / wide.dpr),
  }, wide.geometry, wide.rect, wide.dpr), { x: 151, y: 390 });
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(872 / wide.dpr), clientY: Math.fround(878 / wide.dpr),
  }, wide.geometry, wide.rect, wide.dpr), { x: 152, y: 390 });
  // 1463x823 CSS at DPR 1.75: 2560x1440 buffer, scale 3.6, marginX 848.
  // Logical 110 starts at physical 1244.
  const tall = project(1463, 823, 1.75);
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(1244 / tall.dpr), clientY: Math.fround(1404 / tall.dpr),
  }, tall.geometry, tall.rect, tall.dpr), { x: 110, y: 390 });
  assert.deepEqual(rop1DisplayPoint({
    clientX: Math.fround(1243 / tall.dpr), clientY: Math.fround(1404 / tall.dpr),
  }, tall.geometry, tall.rect, tall.dpr), { x: 109, y: 390 });
  // Integer DPR reports exact CSS pixels; every boundary is unchanged.
  for (const dpr of [1, 2, 3]) {
    const { width, height, geometry, rect, firstPixel }
      = project(1280, 720, dpr);
    for (let k = 0; k < 240; k++) {
      const p = firstPixel(geometry.drawX, k);
      if (p < 0 || p >= width) continue;
      assert.equal(rop1DisplayPoint({ clientX: p / dpr, clientY: 0 }, geometry, rect, dpr).x,
        k, `integer DPR ${dpr} physical x ${p}`);
    }
    for (let k = 0; k < 400; k++) {
      const p = firstPixel(geometry.drawY, k);
      if (p < 0 || p >= height) continue;
      assert.equal(rop1DisplayPoint({ clientX: 0, clientY: p / dpr }, geometry, rect, dpr).y,
        k, `integer DPR ${dpr} physical y ${p}`);
    }
  }
});

test('S22-V01 genuine sub-pixel pointers keep the pre-existing rational map', () => {
  // Positions between physical pixels are not snapped; the values are the
  // base map measured before the recovery was added.
  const subPixel = (cssW, cssH, nominalDpr, physicalX, physicalY) => {
    const { dpr, geometry, rect } = project(cssW, cssH, nominalDpr);
    return rop1DisplayPoint({
      clientX: Math.fround(physicalX / dpr), clientY: Math.fround(physicalY / dpr),
    }, geometry, rect, dpr);
  };
  assert.deepEqual(subPixel(1280, 720, 1.25, 872.4, 878.4), { x: 152, y: 390 });
  assert.deepEqual(subPixel(1280, 720, 1.25, 871.6, 877.6), { x: 151, y: 390 });
  assert.deepEqual(subPixel(1463, 823, 1.75, 1244.5, 1404.5), { x: 110, y: 390 });
  assert.deepEqual(subPixel(1463, 823, 1.75, 1243.4, 1403.4), { x: 109, y: 389 });
  assert.deepEqual(subPixel(393, 900, 1.3, 300.4, 600.4), { x: 141, y: 207 });
  assert.deepEqual(subPixel(393, 900, 1.3, 300.6, 600.6), { x: 141, y: 207 });
});

// FixedRenderGeometry.touchX DEX0x3c516..0x3c544 and touchY 0x3c566..0x3c594
// truncate the transformed float; they never round to the nearest integer.
// Chromium stores the CSS point as binary32, so only a coordinate that is the
// float32 encoding of a physical pixel may be recovered. Genuine subpixel pen
// positions stay below the native truncation even when they are close to an
// integer. GameFrame_checkTouchPoint 0x3c700 uses the integer result directly.
test('S22-V01 near-integer genuine subpixels keep the native truncation on both axes', () => {
  const at = (geometry, rect, dpr, clientX, clientY) =>
    rop1DisplayPoint({ clientX, clientY }, geometry, rect, dpr);
  // 240x400 @ DPR1: client pixels are physical pixels, so both are genuinely
  // below the quick-save x152 and the HUD y380 boundaries.
  const square = project(240, 400, 1);
  assert.deepEqual(at(square.geometry, square.rect, square.dpr, 151.9990234375, 390),
    { x: 151, y: 390 });
  assert.deepEqual(at(square.geometry, square.rect, square.dpr, 160, 379.9990234375),
    { x: 160, y: 379 });
  // 1280x720 @ DPR1.25: 697.599609375 is six float32 steps below the encoding
  // of physical 872 (697.5999755859375); 854.9995 is physical y below the
  // y380 HUD edge at 855. Both stay in the previous logical column/row.
  const wide = project(1280, 720, 1.25);
  assert.deepEqual(at(wide.geometry, wide.rect, wide.dpr, 697.599609375, 702.4000244140625),
    { x: 151, y: 390 });
  assert.deepEqual(at(wide.geometry, wide.rect, wide.dpr, 697.5999755859375,
    Math.fround(854.9995 / wide.dpr)), { x: 152, y: 379 });
});

// The float32 encoding interval belongs to the candidate pixel's CSS position,
// so the measured content origin is part of the check (rect.left/top), not a
// viewport-wide radius.
test('S22-V01 float32 recovery includes the measured content origin', () => {
  const wide = project(1280, 720, 1.25);
  const rect = { left: 424, top: 10, width: 1280, height: 720 };
  const at = clientX => rop1DisplayPoint({
    clientX: Math.fround(424 + clientX / wide.dpr),
    clientY: Math.fround(10 + 878 / wide.dpr),
  }, wide.geometry, rect, wide.dpr);
  assert.equal(at(872).x, 152);
  assert.equal(at(871.9996).x, 151);
});

// 1463x823 @ DPR1.75 renders a rounded 2560x1440 buffer for 2560.25x1440.25
// device pixels. The same transform must drive the recovered point and the
// continuous point: clientX 710.8571166992188 (the float32 encoding of
// physical 1244) and the larger 710.8628540039062 both project to logical 110.
// The recovered 1244 is the start of GameFrame_checkTouchPoint's quick-save
// zone; a backwards step here made the zone edge depend on the server pixel.
test('S22-V01 rounded-buffer pointer projection never moves backwards', () => {
  const tall = project(1463, 823, 1.75);
  const at = clientX => rop1DisplayPoint({
    clientX, clientY: 802.2857055664062,
  }, tall.geometry, tall.rect, tall.dpr);
  assert.deepEqual(at(710.8571166992188), { x: 110, y: 390 });
  assert.deepEqual(at(710.8628540039062), { x: 110, y: 390 });
  let previous = -1;
  for (let step = 0; step <= 600; step++) {
    const clientX = Math.fround(710.85 + step * 0.00001);
    const point = at(clientX);
    assert.ok(point.x >= previous, `clientX ${clientX} moved ${previous} -> ${point.x}`);
    previous = point.x;
  }
});

// Real Chromium at deviceScaleFactor 1.25 reports devicePixelRatio 1.25 and
// delivers the pointer on physical column 872 as clientX 697.5999755859375.
// The real attachRop1Display adapter and app.js eventLogicalPoint must deliver
// logical (152,390), and GameFrame_checkTouchPoint 0x3c700 dispatches key
// 0x30 ('0' quick save) for x 152..171 inside the y 380..399 band, while the
// adjacent physical column 871 delivers logical (151,390), the consumed gap
// just left of that icon. Both outcomes are proven from real game state:
// map-0 idle readiness, the quick-save phase readback, and the persisted
// `roomofprey.save.quick:0` blob (QA-03).
test('S22-V01 real 1280x720 DPR 1.25 clicks on physical columns 871/872 at y 878 diverge: 872 persists a quick save', async () => {
  await inputBrowser(async (page, errors) => {
    page.setDefaultTimeout(90000);
    await page.waitForFunction(() => globalThis.innerWidth === 1280
      && globalThis.innerHeight === 720 && globalThis.devicePixelRatio === 1.25);
    const direct = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const canvas = globalThis.document.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      return {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        points: [871, 872].map(p => eventLogicalPoint({
          clientX: Math.fround(p / 1.25), clientY: Math.fround(878 / 1.25),
        })),
      };
    });
    // The 1600x900 buffer plane is 864 physical px wide (scale 2.25) and the
    // 530 px left margin puts its CSS origin at 424 inside the 1280 stage.
    assert.deepEqual(direct.rect, { left: 424, top: 0, width: 432, height: 720 });
    assert.deepEqual(direct.points, [{ x: 151, y: 390 }, { x: 152, y: 390 }]);
    await startGame(page);
    const visited = new Set();
    for (let i = 0; i < 400; i++) {
      const state = await page.evaluate(() => {
        const { mapId, status, wait } = globalThis.s22.room();
        return { mapId, status, wait };
      });
      visited.add(state.mapId);
      if (state.mapId === 0 && state.status === 'done' && state.wait === null) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(100);
    }
    assert.ok(visited.has(105) && visited.has(106) && visited.has(0));
    // QA-03: readiness is the real room state (map 0 idle), never the
    // transient #status mirror — chrome clears that mirror back to empty
    // at idle, so waiting for non-empty status text races the clear and
    // times out on a ready room. No fixed sleep either.
    const waitForMap0Idle = () => page.waitForFunction(() => {
      const room = globalThis.s22.room();
      const state = globalThis.s22.state();
      return room?.mapId === 0 && room?.status === 'done' && room?.wait === null
        && state?.screen === 'game' && !state?.busy && !state?.halt;
    });
    await waitForMap0Idle();
    const readQuickState = () => page.evaluate(() => {
      const room = globalThis.s22.room() ?? {};
      const state = globalThis.s22.state() ?? {};
      const saved = globalThis.localStorage.getItem('roomofprey.save.quick:0');
      return {
        mapId: room.mapId ?? null,
        roomStatus: room.status ?? null,
        wait: room.wait ?? null,
        screen: state.screen ?? null,
        busy: state.busy ?? null,
        halt: state.halt ?? null,
        phase: globalThis.document.getElementById('game')?.getAttribute('data-quicksave-phase') ?? null,
        saved,
        savedLength: saved?.length ?? 0,
        status: globalThis.document.getElementById('status')?.textContent ?? '',
        statusChanges: [...(globalThis.__s22StatusChanges ?? [])],
        frameErrorHidden: globalThis.document.getElementById('frame-error')?.hidden ?? null,
      };
    });
    // Observation only: the room-point recorder plus a #status mutation log
    // capture the transient saving/done texts even after the mirror clears.
    await page.evaluate(() => {
      globalThis.s22.observeRoomPoints();
      globalThis.__s22StatusChanges = [];
      const statusEl = globalThis.document.getElementById('status');
      new MutationObserver(() => {
        const text = statusEl?.textContent ?? '';
        if (globalThis.__s22StatusChanges.at(-1) !== text) globalThis.__s22StatusChanges.push(text);
      }).observe(statusEl, { subtree: true, childList: true, characterData: true });
    });
    const assertMap0Idle = (actual, label) => {
      assert.equal(actual.mapId, 0, `${label}: still on map 0`);
      assert.equal(actual.roomStatus, 'done', `${label}: room done`);
      assert.equal(actual.wait, null, `${label}: no wait`);
      assert.equal(actual.screen, 'game', `${label}: game screen`);
      assert.equal(actual.busy, false, `${label}: frame delivery idle`);
      assert.equal(actual.halt, null, `${label}: no halt`);
      assert.equal(actual.frameErrorHidden, true, `${label}: no frame error`);
    };
    // Advance through real MainFrame ticks (counter wraps 1001 -> 0, so
    // compare by change, not magnitude) until a queued tap is consumed.
    const waitForGameFrames = async (count) => {
      for (let i = 0; i < count; i += 1) {
        const before = await page.evaluate(() => globalThis.s22.state().frame);
        await page.waitForFunction((frame) => globalThis.s22.state().frame !== frame, before);
      }
    };
    const baseline = await readQuickState();
    assertMap0Idle(baseline, 'baseline');
    assert.equal(baseline.savedLength, 0, 'baseline: no persisted quick save yet');
    assert.equal(/저장 ?완료/.test(baseline.status), false,
      'negative oracle: no stale completion notice before the save gesture');

    // Physical column 871 -> logical (151,390): the consumed HUD gap left
    // of the quick-save icon must not save.
    await page.mouse.click(871 / 1.25, 878 / 1.25);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    assert.deepEqual(await page.evaluate(() => globalThis.s22RoomPoints.splice(0)), [{ x: 151, y: 390 }]);
    await waitForGameFrames(3);
    await waitForMap0Idle();
    const outside = await readQuickState();
    assertMap0Idle(outside, 'physical 871');
    assert.equal(outside.savedLength, 0, 'physical 871: nothing persisted');
    assert.ok(outside.phase === null || outside.phase === '0',
      `physical 871: no quick-save phase entered, got ${outside.phase}`);
    assert.deepEqual(outside.statusChanges.filter((text) => /저장/.test(text)), [],
      'physical 871: no saving/done status text');

    // Physical column 872 -> logical (152,390): CSS 872/1.25 = 697.6, the
    // first physical column of logical 152; Chromium reports clientX
    // 697.5999755859375 here. Completion is proven by the persisted blob
    // and the DONE phase readback, not by polling transient status text.
    await page.mouse.click(872 / 1.25, 878 / 1.25);
    await page.waitForFunction(() => globalThis.s22RoomPoints.length > 0);
    assert.deepEqual(await page.evaluate(() => globalThis.s22RoomPoints.splice(0)), [{ x: 152, y: 390 }]);
    await page.waitForFunction(() => (globalThis.localStorage.getItem('roomofprey.save.quick:0')?.length ?? 0) > 0
      && globalThis.document.getElementById('game')?.getAttribute('data-quicksave-phase') === '1');
    const savedState = await readQuickState();
    assertMap0Idle(savedState, 'physical 872 done');
    assert.equal(savedState.phase, '1', 'physical 872: quick-save DONE phase');
    assert.ok(savedState.savedLength > 0, 'physical 872: quick save persisted');
    const persisted = JSON.parse(savedState.saved);
    assert.ok(persisted && typeof persisted === 'object', 'physical 872: persisted quick save parses');
    const savingAt = savedState.statusChanges.indexOf('저장 중');
    const doneAt = savedState.statusChanges.indexOf('저장 완료');
    assert.ok(savingAt >= 0 && doneAt > savingAt,
      `physical 872: saving precedes done in the status mirror: ${JSON.stringify(savedState.statusChanges)}`);

    // Acknowledgement closes the popup owner: phase readback clears to 0
    // and the mirror empties, while the persisted blob remains.
    await page.keyboard.press('5');
    await page.waitForFunction(() => globalThis.document.getElementById('game')?.getAttribute('data-quicksave-phase') === '0'
      && (globalThis.document.getElementById('status')?.textContent ?? '') === '');
    const acked = await readQuickState();
    assertMap0Idle(acked, 'quick-save ack');
    assert.equal(acked.phase, '0', 'ack: quick-save phase cleared');
    assert.equal(acked.status, '', 'ack: status mirror cleared');
    assert.ok(acked.savedLength > 0, 'ack: persisted quick save remains');
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.25, viewport: { width: 1280, height: 720 } });
});

// Real Chromium at 1463x823 / deviceScaleFactor 1.75 reports the rounded
// 2560x1440 buffer for a 2560.25x1440.25 device viewport. The pointer adapter
// must use the same grid for the float32-recovered pixel and its neighbour, so
// increasing clientX cannot step from logical 110 back to 109. Real mouse
// input reproduces both clientX values; the recovered 1244 is the physical
// start of the quick-save zone in GameFrame_checkTouchPoint 0x3c804..0x3c818.
test('S22-V01 real 1463x823 DPR 1.75 rounded buffer never moves backwards', async () => {
  await inputBrowser(async (page, errors) => {
    await page.waitForFunction(() => globalThis.innerWidth === 1463
      && globalThis.innerHeight === 823 && globalThis.devicePixelRatio === 1.75);
    const measured = await page.evaluate(async () => {
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const plane = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const rect = plane.getBoundingClientRect();
      return {
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        buffer: [plane.width, plane.height],
        points: [1243.6, 1244, 1244.01].map(p => ({
          physical: p,
          point: eventLogicalPoint({
            clientX: Math.fround(p / 1.75), clientY: Math.fround(1404 / 1.75),
          }),
        })),
      };
    });
    assert.deepEqual(measured.rect, { left: 0, top: 0, width: 1463, height: 823 });
    assert.deepEqual(measured.buffer, [2560, 1440]);
    assert.deepEqual(measured.points.map(p => p.point), [
      { x: 109, y: 390 }, { x: 110, y: 390 }, { x: 110, y: 390 },
    ]);
    assert.deepEqual(errors, []);
  }, { deviceScaleFactor: 1.75, viewport: { width: 1463, height: 823 } });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
