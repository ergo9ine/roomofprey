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

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const APP_EXTRACTED_FNS = [
  'frameErrorResaveDecision',
  'isFrameErrorVisible',
  'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership',
  'showFrameError',
  'hideFrameError',
  'openSecondary',
  'closeSecondary',
  'secondarySignature',
  'syncSecondaryLayer',
  'syncNativeMenuLayer',
  'closeNativeMenuSilent',
  'keyActionFor',
  'isEditableKeyTarget',
  'isAcquisitionConfirmEvent',
  'ackFocusedItemNoticeEnter',
  'ackFocusedCombineInstructionEnter',
  'combineInstructionHashKeyRoute',
  'itemNoticeKeyDecision',
].map((name) => fnSource(name)).join('\n');

const KEYDOWN_LISTENER_SOURCE = listenerSource('keydown', 'hasTypedTerminalPending()');

function buildHarnessModule() {
  return `
import { createNativeMenu, mountNativeMenuLayer } from '/src/ui/native-menu.js';
import * as secondaryModel from '/src/ui/native-secondary-menu.js';
import { frameErrorText } from '/src/ui/frame-shell.js';
import { isNativeActivatableTarget } from '/src/ui/native-title-menu.js';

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

  const GAME_PACK = { id: packId };
  let screen = 'game';
  let request = 1;
  let halt = null;
  let paused = false;
  let mg = null;
  let titleMenu = null;
  let titleMount = null;
  let secondary = null;
  let secondaryMount = null;
  let secondaryMountSig = null;
  let transferDraft = null;
  let lastPanelSig = null;
  let frameErrorRetryMode = 'reload';
  let frameErrorOwner = null;
  let pendingNativeTitleReturn = null;
  let pendingRoomTimerResume = null;
  let pendingNativeMenuOpen = null;
  let pendingNativeQuickSave = null;
  let pendingOverviewMenuPoint = null;
  let menuRepaintWanted = null;
  let bgmEnabled = false;
  let muted = true;
  let quickSaveCalls = 0;
  let retryClicks = 0;

  retry.onclick = null;
  const countClick = () => { retryClicks += 1; };
  retry.addEventListener('click', countClick);

  const session = {
    gamePack: { id: packId },
    snapshot: () => ({ wait: null, mapId: 0, inventory: [13] }),
  };
  let lastSnap = session.snapshot();
  const catalogs = {};
  const notify = () => {};
  const gate = { isCurrent: (token) => token === request };
  const paintOwner = { busy: () => false };
  const renderer = { invalidate() {} };
  const menuAcquireQueue = [];
  const minimapController = { isOpen: () => false };

  const nativeMenu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => lastSnap,
    getTransferRecipients: () => [],
    transferDraft: () => transferDraft,
    allowIngredientReselect: () => packId === 1,
  });

  const ensureNativeMenuLayer = () => nativeMenuLayer;
  const ensureSecondaryLayer = () => secondaryLayer;
  const ensureTitleLayer = () => null;
  const selectedControlId = () => null;
  const clearMenuDrafts = () => { transferDraft = null; };
  const menuTransferDisabled = () => true;
  const commonNoticeFrame = (w = 80) => ({ x: Math.floor((240 - w) / 2), y: 186, w, h: 27 });
  const listInventory = () => [{ slot: 0, type: 13, name: '커터칼' }];
  const menuRecipients = () => [];
  const overviewMenuOwnsPoint = () => false;
  const queueOverviewMenuPoint = () => false;
  const itemMenuOwnsPoint = () => false;
  const queueItemMenuPoint = () => false;
  const charSelOwnsPoint = () => false;
  const queueCharSelPoint = () => false;
  const eventLogicalPoint = () => ({ x: 120, y: 200 });
  const handleNativeMenuPointer = () => {};
  const ackMenuAcquire = () => {};
  const handleMenuEffect = () => {};
  const requestMenuPaint = () => {};
  const unlockAudio = () => {};
  const stopBgmPlayback = () => {};
  const requestTitlePaint = () => {};
  const secondaryTouchAt = () => {};
  const closeSecondaryDetail = () => {};
  const selectCharacterRow = () => {};
  const selectKeywordRow = () => {};
  const stepOptionRow = () => {};
  const selectHelpTopic = () => {};
  const stepHelpPage = () => {};
  const selectQuitRow = () => {};
  const secondaryCloseReason = () => null;
  // Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
  const quitRowLabels = () => ['게임 복귀', '저장하기', '도움말', '게임 종료'];
  const secondarySourceIngame = () => ({
    charStates: new Array(25).fill(0),
    keywordStates: new Array(80).fill(0),
    options: [5, 0, 0, 3, 0],
    endings: [0, 0, 0],
  });
  const secondarySourceNogame = () => secondarySourceIngame();
  const focusSecondaryLeaf = () => {};
  const requestQuickSave = () => { quickSaveCalls += 1; };
  const reportError = () => {};
  const renderGame = () => {};
  const toggleSoundMuted = () => {};
  const toggleFullscreen = () => {};
  const pack1InputLive = () => true;
  const hostKeyDeliveryAllowed = () => true;
  const nativeTitleReturnOwnsInput = () => pendingNativeTitleReturn !== null;
  const quickSaveOwnsInput = () => false;
  const terminalOwnsCanvas = () => false;
  const hasTypedTerminalPending = () => false;
  const isOrdinaryPopupAckEvent = () => false;
  const isRoomIdle = () => true;
  const keyContextAllows = () => true;
  const secondaryKey = () => true;
  const playerKeyInput = () => {};

  function syncChrome() {
    syncNativeMenuLayer();
    syncSecondaryLayer();
  }

  ${APP_EXTRACTED_FNS}
  const isEditingTarget = isEditableKeyTarget;
  const keydown = (${KEYDOWN_LISTENER_SOURCE});
  if (globalThis.__s21PrevKeydown) {
    window.removeEventListener('keydown', globalThis.__s21PrevKeydown);
  }
  globalThis.__s21PrevKeydown = keydown;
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
    cleanup: () => { retry.removeEventListener('click', countClick); },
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

  const rootDir = resolve(import.meta.dirname, '..');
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
