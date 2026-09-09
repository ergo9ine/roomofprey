// S15-04: a failed Quit-tab save leaves the QuitMenu leaf open beneath the
// visible #frame-error recovery surface (Approved ROP1-B08). Native
// QuitMenu_ProcessSave 0x5b8d4 calls GameData_SaveGame 0x3be64 at 0x5b90c and
// ignores the UM_FileWrite result at 0x3bfb4 before installing the 저장완료
// popup at 0x5b910..0x5b91c; Approved ROP1-B08 reports the failure through a
// recovery panel instead. The panel is a web-host modal (the APK has no DOM),
// so its isolation is an adaptation: while it shows, nothing beneath it may
// take input. In a real browser the QuitMenu cancel zone (QuitMenu
// checkTouchPoint 0x5ba68 -> MainFrame_checkPointCancel; CANCEL_ZONE
// 188,368,50,30) reaches into the 8 px frame rim outside the panel, so the
// secondary layer must be inert and non-hit-testable, focus must leave it, and
// a touch that arrived while the error was up must never run on the frame
// '계속하기' repaints.
//
// Drives the production functions syncFrameErrorOwnership, showFrameError,
// hideFrameError and secondaryTouchAt with the real mountQuitMenu in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { fnSource } from './helpers/host-input-source.js';

const APP_EXTRACTED_FNS = [
  'frameErrorResaveDecision',
  'isFrameErrorVisible',
  'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership',
  'showFrameError',
  'hideFrameError',
  'secondaryTouchAt',
].map((name) => fnSource(name)).join('\n');

function buildHarnessModule() {
  return `
import { createNativeMenu } from '/src/ui/native-menu.js';
import * as secondaryModel from '/src/ui/native-secondary-menu.js';
import { frameErrorText } from '/src/ui/frame-shell.js';

const {
  createMenuOwner,
  restampState,
  advanceOwner,
  createQuitMenu,
  mountQuitMenu,
} = secondaryModel;

globalThis.createQuitErrorHost = function createQuitErrorHost() {
  const document = globalThis.document;
  const frameWrap = document.getElementById('frame-wrap');
  // Replace the panel so listeners bound by an earlier host cannot fire.
  const previous = document.getElementById('frame-error');
  const frameError = previous.cloneNode(true);
  frameError.hidden = true;
  previous.replaceWith(frameError);
  const retry = frameError.querySelector('[data-frame-error-retry]');
  const cont = frameError.querySelector('[data-frame-error-continue]');
  delete retry.dataset.bound;
  delete cont.dataset.bound;
  try { document.activeElement?.blur?.(); } catch { /* best-effort */ }

  const nativeMenuLayer = document.getElementById('native-menu-layer');
  const secondaryLayer = document.getElementById('secondary-menu-layer');
  nativeMenuLayer.hidden = true;
  nativeMenuLayer.inert = false;
  secondaryLayer.hidden = false;
  secondaryLayer.inert = false;
  while (secondaryLayer.firstChild) secondaryLayer.removeChild(secondaryLayer.firstChild);

  const GAME_PACK = { id: 1 };
  let screen = 'game';
  let request = 1;
  let halt = null;
  let secondary = null;
  let lastPanelSig = null;
  let frameErrorRetryMode = 'reload';
  let frameErrorOwner = null;
  let quitSaveCalls = 0;
  let renderCalls = 0;
  let cancelCalls = 0;

  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0 }) };
  const nativeMenu = createNativeMenu();
  nativeMenu.open(4);
  const gate = { isCurrent: token => token === request };
  const paintOwner = { busy: () => false };
  const notify = () => {};
  const reportError = () => {};
  const requestQuickSave = () => {};
  const quitMenuSave = () => { quitSaveCalls += 1; };
  const renderGame = () => { renderCalls += 1; };
  const requestMenuPaint = () => {};
  const requestTitlePaint = () => {};
  const syncChrome = () => {};
  const menuUiText = (_id, fallback) => fallback;

  const owner = createMenuOwner('quit');
  const leaf = restampState(createQuitMenu({}), owner);
  secondary = {
    kind: 'quit', owner, phase: 'ingame',
    returnTo: { type: 'overview' }, leaf, detail: null, rows: null, ids: null,
  };

  mountQuitMenu(document, secondaryLayer, secondary.leaf, {
    nativePointerPress: true,
    pointForEvent: () => ({ x: 0, y: 0 }),
    onNativePointerPress: () => {},
    onTouch: (x, y) => secondaryTouchAt(x, y),
    onCancel: () => { cancelCalls += 1; },
  // Approved ROP1-B381 (S08-02) retarget: production quitRowLabels() now serves spaced rows.
  }, owner, ['게임 복귀', '저장하기', '도움말', '게임 종료']);

  ${APP_EXTRACTED_FNS}

  const styleOf = (node) => ({
    pointerEvents: globalThis.getComputedStyle(node).pointerEvents,
    outlineStyle: globalThis.getComputedStyle(node).outlineStyle,
  });

  return {
    state: () => ({
      errorHidden: Boolean(frameError.hidden),
      secondaryInert: Boolean(secondaryLayer.inert),
      secondaryHidden: Boolean(secondaryLayer.hidden),
      activeId: document.activeElement?.id ?? '',
      activeRow: document.activeElement?.getAttribute?.('data-row') ?? null,
      retryStyle: styleOf(retry),
      continueStyle: styleOf(cont),
      layerStyle: styleOf(secondaryLayer),
      rowStyle: styleOf(secondaryLayer.querySelector('[data-row="0"]')),
      cancelStyle: styleOf(secondaryLayer.querySelector('[data-action="cancel"]')),
      selectedIndex: secondary?.leaf?.selectedIndex ?? null,
      renderPoint: secondary?.renderPoint ?? null,
      secondaryLive: Boolean(secondary && secondary.owner.isLive()),
      notice: nativeMenu.snapshot().notice,
      noticeKind: nativeMenu.snapshot().noticeKind,
      quitSaveCalls,
      renderCalls,
      cancelCalls,
    }),
    focusRow: (row) => {
      const button = secondaryLayer.querySelector('[data-row="' + row + '"]');
      button.focus();
      return document.activeElement === button;
    },
    showQuitFailure: () => {
      // The real failure sequence: QuitMenu_ProcessSave installs the 저장중
      // notice, the write fails, the notice is retired, and Approved ROP1-B08
      // opens the visible recovery surface.
      // Approved ROP1-B381 (S08-02) retarget: the fallback mirrors the spaced production text.
      nativeMenu.showNotice(menuUiText(29, '저장 중'), 'leaf', 'save-saving', 80);
      nativeMenu.ackNotice();
      showFrameError('저장 실패: quota', { retryAction: 'resave-quit', showContinue: true });
    },
  };
};
`;
}

async function withBrowser(t, fn) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find((path) => path && existsSync(path));
  assert.ok(executablePath, 'headless Chromium browser is required');

  const rootDir = resolve(import.meta.dirname, '..');
  const harnessBody = buildHarnessModule();
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 } });
  page.setDefaultTimeout(15000);

  await page.route('http://s15-04-modal.test/**', (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/') {
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html>
<html lang="ko" data-pack="1">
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
  await page.goto('http://s15-04-modal.test/');
  await page.waitForFunction(() => typeof globalThis.createQuitErrorHost === 'function');
  await fn(page);
  assert.deepEqual(pageErrors, []);
}

const LOGICAL = (box, x, y) => ({ x: box.x + x, y: box.y + y });

test('S15-04: #frame-error owns the frame over an open QuitMenu (inert layer, rim dead, focus moved)', async (t) => {
  await withBrowser(t, async (page) => {
    const shown = await page.evaluate(() => {
      const h = globalThis.createQuitErrorHost();
      globalThis.__h = h;
      const focusedRow = h.focusRow(1);
      h.showQuitFailure();
      return { focusedRow, ...h.state() };
    });

    assert.equal(shown.focusedRow, true, 'the QuitMenu row button can take browser focus while no error shows');
    assert.equal(shown.errorHidden, false, 'the failure panel is visible');
    assert.equal(shown.secondaryInert, true, 'S15-04: #secondary-menu-layer is inert while the error is visible');
    assert.equal(shown.secondaryLive, true, 'the QuitMenu leaf stays open beneath the recovery panel');
    assert.equal(shown.activeId, 'retry', 'focus moved from the covered QuitMenu button to the visible Retry control');
    assert.equal(shown.retryStyle.outlineStyle, 'none', 'Pack 1 draws no browser focus ring for the recovery control');
    assert.equal(shown.layerStyle.pointerEvents, 'none', 'the covered secondary layer takes no pointer hits');
    assert.equal(shown.rowStyle.pointerEvents, 'none', 'QuitMenu row buttons take no pointer hits');
    assert.equal(shown.cancelStyle.pointerEvents, 'none', 'the native cancel zone takes no pointer hits');
    assert.equal(shown.selectedIndex, 0, 'the Quit selection is untouched by opening the error');

    // A click in the uncovered 8 px frame rim on the old Quit CANCEL zone
    // (logical 233,370: inside CANCEL_ZONE 188,368,50,30 but outside the
    // inset-8 panel) must do nothing: not latch a render point and not close.
    const box = await page.locator('#frame-wrap').boundingBox();
    await page.mouse.click(LOGICAL(box, 233, 370).x, LOGICAL(box, 233, 370).y);
    const afterRim = await page.evaluate(() => globalThis.__h.state());
    assert.equal(afterRim.renderPoint, null, 'S15-04: a rim touch never latches into the covered QuitMenu');
    assert.equal(afterRim.cancelCalls, 0, 'the rim click never runs the QuitMenu cancel action');
    assert.equal(afterRim.selectedIndex, 0, 'the rim click leaves the Quit selection unchanged');
    assert.equal(afterRim.errorHidden, false, 'the recovery panel stays up');
    assert.equal(afterRim.secondaryLive, true, 'the QuitMenu stays open beneath the error');

    // Tab travels through the visible recovery controls only (the covered
    // QuitMenu rows are inert) and still draws no Pack-1 ring.
    await page.locator('#retry').focus();
    await page.keyboard.press('Tab');
    const afterTab = await page.evaluate(() => globalThis.__h.state());
    assert.equal(afterTab.activeId, 'continue', 'Tab reaches 계속하기, not a covered QuitMenu row');
    assert.equal(afterTab.continueStyle.outlineStyle, 'none', 'Pack 1 draws no Tab focus ring either');
    assert.equal(afterTab.selectedIndex, 0);
  });
});

test('S15-04: Enter on the previously focused QuitMenu button activates Retry, never the Quit row', async (t) => {
  await withBrowser(t, async (page) => {
    const shown = await page.evaluate(() => {
      const h = globalThis.createQuitErrorHost();
      globalThis.__h = h;
      h.focusRow(1); // 저장하기 row, focused before the save fails
      h.showQuitFailure();
      return h.state();
    });
    assert.equal(shown.activeId, 'retry', 'focus left the covered 저장하기 row');

    await page.keyboard.press('Enter');
    const afterEnter = await page.evaluate(() => globalThis.__h.state());
    assert.equal(afterEnter.quitSaveCalls, 1, 'S15-04: Enter starts the visible Retry action (quit save)');
    assert.equal(afterEnter.errorHidden, true, 'the retry surface retires when the new attempt starts');
    assert.equal(afterEnter.renderPoint, null, 'Enter never latched the covered Quit row');
    assert.equal(afterEnter.selectedIndex, 0, 'the Quit row action never ran');
    assert.equal(afterEnter.notice, null, 'no stale save notice is armed over the QuitMenu');
  });
});

test('S15-04: 계속하기 leaves the QuitMenu exactly as before the failed save and never replays a leaked touch', async (t) => {
  await withBrowser(t, async (page) => {
    const before = await page.evaluate(() => {
      const h = globalThis.createQuitErrorHost();
      globalThis.__h = h;
      h.focusRow(1);
      const preSave = h.state();
      h.showQuitFailure();
      return {
        selectedIndex: preSave.selectedIndex,
        notice: preSave.notice,
        noticeKind: preSave.noticeKind,
        errorHidden: preSave.errorHidden,
      };
    });
    assert.equal(before.errorHidden, true, 'control: no error before the failed save');
    assert.equal(before.notice, null, 'control: no save notice before the failed save');

    // Leak attempts while the error is up: the rim cancel zone and a row.
    const box = await page.locator('#frame-wrap').boundingBox();
    await page.mouse.click(LOGICAL(box, 233, 370).x, LOGICAL(box, 233, 370).y);
    await page.mouse.click(LOGICAL(box, 92, 149).x, LOGICAL(box, 92, 149).y);
    const during = await page.evaluate(() => globalThis.__h.state());
    assert.equal(during.renderPoint, null, 'touches during the error are dropped, not latched');

    await page.locator('#continue').click();
    const after = await page.evaluate(() => globalThis.__h.state());
    assert.equal(after.errorHidden, true, '계속하기 retires the recovery panel');
    assert.equal(after.renderCalls, 1, '계속하기 repaints the current frame through renderGame');
    assert.equal(after.secondaryInert, false, 'the live secondary layer takes hits again');
    assert.equal(after.secondaryLive, true, 'the QuitMenu is still open after 계속하기');
    assert.equal(after.selectedIndex, before.selectedIndex, 'the Quit selection is exactly as before the failed save');
    assert.equal(after.renderPoint, null, 'no leaked touch runs on the repainted frame');
    assert.equal(after.notice, null, 'no stale save notice is armed');
    assert.equal(after.quitSaveCalls, 0, '계속하기 never writes and never activates a Quit row');
  });
});
