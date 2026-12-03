// Consolidated unit suite (2 source files): tests/unit/rop1/rop1-browser-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/game/native-notebook-color.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { canStartNewCycle, createProfile, setSwitchEndOn } from '../../../src/game/profile.js';
import { GameSession } from '../../../src/game/vm.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { fnSource } from '../../helpers/host-input-source.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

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

// --- tests/rop1-s15-04-quit-save-modal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-04-quit-save-modal", async () => {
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

  const rootDir = resolve(__TESTS_DIR, '..');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-01-newgame-opening-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-01-newgame-opening-playtime", async () => {
// Approved ROP1-B120 (S19-01, round 10): every Pack-1 new game starts with the
// playtime clock in the same running state as a fresh process so its opening
// sequence (maps 105 -> 106 -> 0) always counts in _lPlayTime.
//
// Native ARM (libroomofprey1.arm32):
// - GameFrame_KeyProcess 0x3d784 (room CLR/7/9 arm 0x3d8f4..0x3d924) calls
//   GameFrame_PlaytimePause(1) (0x3d6d8), setting [GameFrame+0x30] = 1 before
//   GMenuFrame_OnMsgGameMenu.
// - QuitMenu_Select 0x5b958 (row 3 at 0x5b9a0..0x5b9bc) installs loader5 via
//   LoadFrame_setLoadWhat(5) (0x4d548). LoadFrame_Process 0x4d6d4 (what=5 at
//   0x4d758..0x4d770) calls GameFrame_ReleaseRes (0x3d224), which never clears
//   [GameFrame+0x30].
// - NewGame_KeyPressed 0x5a34c / NewGameSub_KeyPressed 0x5a238..0x5a270 /
//   NewGameSub_keyPressDelete 0x59720 install loader6. LoadFrame_Process
//   0x4d774..0x4d884 calls GameFrame_PlaytimeStart (0x4d79c -> 0x3da74, which
//   stores MC_knlCurrentTime only to [GameFrame+0x28] at 0x3da84 without
//   clearing +0x30) and zeroes _lPlayTime (0x4d880 / 0x4d7e0). GameFrame_InitValue
//   0x3db18 also leaves +0x30 untouched.
// - EventMgr_OnMsgEvent 0x377f0 installs MainFrame_Null (0x4d974) as Process
//   throughout 105 -> 106 -> 0, so in the APK an inherited +0x30 == 1 excludes
//   the entire opening until the first idle room GameFrame_Process (0x3dd60,
//   0x3dd78..0x3dddc) calls GameFrame_PlaytimePause(0) (1000 ms vs 11000 ms).
// - Approved ROP1-B120 clears retainedNativePlaytimePaused (and any stale
//   pendingCheckpointPlaytimeResume) when loader6 (reason === 'new-game')
//   initializes, while keeping S17-01 happy-end pause, warm Continue, ROP1-B63,
//   ROP1-B65/B80/B108/B111, and Packs 2-6 unchanged.


const root = resolve(__TESTS_DIR, '..');

const BROWSER_PROBE = `
globalThis.s19Probe = (() => {
  const isBusy = () => Boolean(
    (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
    || frameLoop?.nativeTimer?.busy
    || paintOwner?.busy?.()
    || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
  );
  return {
    state: () => ({
      screen,
      request,
      busy: isBusy(),
      live: typeof pack1InputLive === 'function' ? pack1InputLive() : true,
      titleView: titleMenu?.state?.view ?? null,
      titleRow: titleMenu?.state?.mainSelected ?? null,
      newRow: titleMenu?.state?.newSelected ?? null,
      freshChoice: titleMenu?.state?.confirm?.sel ?? null,
      deleteNotice: titleMenu?.state?.view === 'delete-notice' ? (titleMenu?.state?.confirm?.text ?? null) : null,
      deleteNoticeArmed: Boolean(titleMenu?.isDeleteNoticeArmed?.() ?? (titleMenu?.state?.view === 'delete-notice')),
      titleGateOpen: Boolean(titleMenu?.isTitleInputOpen?.()),
      pendingLoader: session?.pendingLoader ? { ...session.pendingLoader } : null,
      room: session ? session.snapshot() : null,
      menuOpen: Boolean(nativeMenu?.isOpen?.()),
      menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
      noticeKind: nativeMenu?.snapshot?.()?.noticeKind ?? null,
      secondaryKind: secondary?.kind ?? null,
      selectedRow: secondary?.leaf?.selectedIndex ?? null,
      pendingTitleReturn: pendingNativeTitleReturn !== null,
      playtimeMs,
      lastPlaytimeTick,
      retainedNativePlaytimePaused,
      retainedNativePlaytimeAnchor,
      hasPendingCheckpointPlaytimeResume: pendingCheckpointPlaytimeResume !== null,
      now: globalThis.s19Time,
      halt: halt ? String(halt.message ?? halt) : null,
    }),
    async advanceIdle(deltaMs) {
      globalThis.s19Time += deltaMs;
      globalThis.s19Wall += deltaMs;
      const callbacks = globalThis.s19Rafs.splice(0);
      for (const fn of callbacks) fn(globalThis.s19Time);
      for (let guard = 0; guard < 5000 && isBusy(); guard += 1) {
        await new Promise(r => { globalThis.setTimeout(r, 0); });
      }
      return this.state();
    },
  };
})();
`;

async function launchS19Browser(t) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');

  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 393, height: 873 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));

  await page.addInitScript(() => {
    globalThis.s19Time = 100_000;
    globalThis.s19Wall = 1_791_000_100_000;
    globalThis.performance.now = () => globalThis.s19Time;
    globalThis.Date.now = () => globalThis.s19Wall;
    globalThis.s19Rafs = [];
    globalThis.requestAnimationFrame = fn => {
      globalThis.s19Rafs.push(fn);
      return globalThis.s19Rafs.length;
    };
    globalThis.cancelAnimationFrame = () => {};
  });

  await page.route('http://s19-app.test/**', async route => {
    const urlPath = new URL(route.request().url()).pathname;
    const file = urlPath === '/'
      ? resolve(root, 'public/index.html')
      : resolve(root, urlPath.startsWith('/src/') ? `.${urlPath}` : `public${urlPath}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    let body = readFileSync(file);
    if (urlPath === '/src/app.js') {
      body = Buffer.from(body.toString('utf8') + '\n' + BROWSER_PROBE);
    }
    const contentType = {
      '.js': 'text/javascript',
      '.html': 'text/html',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
    }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });

  await page.goto('http://s19-app.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => Boolean(globalThis.s19Probe) && globalThis.s19Probe.state().screen !== 'loading',
    undefined,
    { polling: 10 },
  );

  async function readState() {
    return page.evaluate(() => globalThis.s19Probe.state());
  }

  async function advance(deltaMs) {
    const st = await page.evaluate(ms => globalThis.s19Probe.advanceIdle(ms), deltaMs);
    assert.equal(st.busy, false, `frame settled at ${st.now}`);
    return st;
  }

  async function pumpUntil(predicate, { deltaMs = 60, maxSteps = 200, label = 'condition' } = {}) {
    let st = await readState();
    for (let i = 0; i < maxSteps && !predicate(st); i += 1) {
      st = await advance(deltaMs);
    }
    assert.ok(predicate(st), `timed out waiting for ${label}: ${JSON.stringify(st)}`);
    return st;
  }

  async function pressAndPump(key, predicate, opts = {}) {
    await page.keyboard.press(key);
    return pumpUntil(predicate, opts);
  }

  // Boot through splash -> TitleFrame with input gate open.
  await pumpUntil(
    st => st.screen === 'title' && st.titleGateOpen && st.live && !st.busy,
    { label: 'TitleFrame input gate open' },
  );

  return { page, errors, readState, advance, pumpUntil, pressAndPump };
}

/**
 * Drive a newly reserved loader6 (screen === 'game', pendingLoader.kind === 6,
 * reason === 'new-game') through:
 *  - loader6 initialization on the first due 50ms tick at T0,
 *  - the entire shipped 105 -> 106 -> 0 opening across an exact 10,000 ms span
 *    so the first idle room GameFrame_Process lands at T0 + 10,000 ms, and
 *  - 1,000 ms of idle room dwell in map 0 (ending at T0 + 11,000 ms).
 */
async function runShippedOpeningAndRoomSpan(h) {
  const preLoader = await h.readState();
  assert.equal(preLoader.screen, 'game');
  assert.equal(preLoader.pendingLoader?.kind, 6);
  assert.equal(preLoader.pendingLoader?.reason, 'new-game');

  // Initialize loader6 on its due 50ms callback -> map 105 C0.
  const init = await h.advance(60);
  assert.equal(init.pendingLoader, null, 'loader6 initialized on due Process');
  assert.equal(init.room?.mapId, 105, 'loader6 entered opening map 105');
  assert.equal(init.playtimeMs, 0, 'PlaytimeStart + _lPlayTime = 0 at loader6 initialization');
  const startAt = init.now;
  assert.equal(init.retainedNativePlaytimeAnchor, startAt);

  // Advance map 105 until its first dialogue wait, hold for human reading time,
  // then skip the remaining 105 -> 106 -> 0 opening events with native '#'
  // (EventMgr_movieSkip 0x37a5c) so map 0's retiring C0 Render finishes before
  // startAt + 10,000 and the first idle room GameFrame_Process runs at
  // startAt + 10,000.
  await h.pumpUntil(
    st => st.room?.mapId === 105 && st.room?.wait === 'dialogue',
    { deltaMs: 60, maxSteps: 60, label: 'map 105 first dialogue' },
  );
  // Hold 4,000 ms of reading time on map 105 dialogue (EventMgr_OnMsgEvent
  // MainFrame_Null Process).
  await h.advance(4000);

  let st = await h.readState();
  for (let i = 0; i < 120 && !(st.room?.mapId === 0 && st.room?.wait === null); i += 1) {
    await h.page.keyboard.press('Shift+Digit3');
    st = await h.advance(60);
  }
  assert.equal(st.room?.mapId, 0, 'shipped 105 -> 106 -> 0 opening reached map 0');
  assert.equal(st.room?.wait, null, 'map 0 C0 retired and installed idle GameFrame owner');
  const remainingOpeningMs = (startAt + 10_000) - st.now;
  assert.ok(
    remainingOpeningMs >= 60,
    `opening completed before 10s mark with ${remainingOpeningMs}ms remaining for first room Process`,
  );

  // Run the first idle room GameFrame_Process at exact startAt + 10,000 ms.
  const atFirstRoomProcess = await h.advance(remainingOpeningMs);
  assert.equal(atFirstRoomProcess.now, startAt + 10_000);
  assert.equal(atFirstRoomProcess.retainedNativePlaytimePaused, false);

  // Spend 1,000 ms in idle room 0 (15 * 60 ms + 100 ms = 1,000 ms).
  for (let i = 0; i < 15; i += 1) await h.advance(60);
  const afterRoom = await h.advance(100);
  assert.equal(afterRoom.now, startAt + 11_000);
  assert.equal(afterRoom.room?.mapId, 0);
  assert.equal(afterRoom.room?.wait, null);
  return { init, atFirstRoomProcess, afterRoom };
}

async function returnFromRoomToTitleViaQuitMenu(h, { saveFirst = false } = {}) {
  // CLR ('Escape') in idle room -> GameFrame_KeyProcess 0x3d8f4..0x3d900 ->
  // PlaytimePause(1) + GMenuFrame_OnMsgGameMenu.
  const menuOpened = await h.pressAndPump(
    'Escape',
    st => st.menuOpen && !st.busy,
    { label: 'notebook open via CLR' },
  );
  assert.equal(menuOpened.retainedNativePlaytimePaused, true, 'notebook open sets pause byte (+0x30 = 1)');

  // Wrap from tab 0 to tab 4 (Quit tab) and open QuitMenu.
  await h.pressAndPump('ArrowUp', st => st.menuTab === 4 && !st.busy, { label: 'Quit tab selected' });
  const quitOpened = await h.pressAndPump(
    'Enter',
    st => st.secondaryKind === 'quit' && !st.busy,
    { label: 'QuitMenu open' },
  );
  assert.equal(quitOpened.selectedRow, 0);

  if (saveFirst) {
    // Row 1 = 저장하기 -> save-done notice -> Enter ack returns to QuitMenu row 1.
    await h.pressAndPump('ArrowDown', st => st.selectedRow === 1 && !st.busy, { label: 'QuitMenu row 1' });
    await h.pressAndPump('Enter', st => st.noticeKind === 'save-done' && !st.busy, { label: 'QuitMenu save-done' });
    await h.pressAndPump('Enter', st => st.noticeKind === null && !st.busy, { label: 'QuitMenu save-done ack' });
    // Move from row 1 to row 3 (게임종료 / return to title).
    await h.pressAndPump('ArrowDown', st => st.selectedRow === 2 && !st.busy, { label: 'QuitMenu row 2' });
    await h.pressAndPump('ArrowDown', st => st.selectedRow === 3 && !st.busy, { label: 'QuitMenu row 3' });
  } else {
    // Wrap from row 0 to row 3 (게임종료 / return to title).
    await h.pressAndPump('ArrowUp', st => st.selectedRow === 3 && !st.busy, { label: 'QuitMenu row 3' });
  }

  // QuitMenu_Select(3) 0x5b9a0..0x5b9bc -> loader5 -> MenuFrame ('main').
  const returned = await h.pressAndPump(
    'Enter',
    st => st.screen === 'title' && st.titleView === 'main' && !st.busy,
    { label: 'loader5 return to MenuFrame' },
  );
  assert.equal(
    returned.retainedNativePlaytimePaused,
    true,
    'loader5 (GameFrame_ReleaseRes 0x3d224) preserves pause byte on MenuFrame',
  );
  return returned;
}

test('Approved ROP1-B120 (S19-01) browser: fresh start and room -> notebook -> QuitMenu_Select(3) -> loader5 -> NewGame restart both count the 10s opening (11000ms vs 11000ms)', async t => {
  const h = await launchS19Browser(t);

  // --- Path 1: Fresh process start (TitleFrame -> MenuFrame -> NewGame -> NewGameSub YES -> loader6) ---
  await h.pressAndPump('5', st => st.titleView === 'main' && !st.busy, { label: 'TitleFrame -> MenuFrame' });
  await h.pressAndPump('5', st => st.titleView === 'new' && !st.busy, { label: 'MenuFrame -> NewGame' });
  await h.pressAndPump('5', st => st.titleView !== 'new' && !st.busy, { label: 'NewGame -> NewGameSub fresh confirm' });
  await h.pressAndPump('5', st => st.screen === 'game' && !st.busy, { label: 'NewGameSub YES -> reserve loader6' });

  const freshRun = await runShippedOpeningAndRoomSpan(h);
  assert.equal(freshRun.init.retainedNativePlaytimePaused, false);
  assert.equal(freshRun.init.hasPendingCheckpointPlaytimeResume, false);
  assert.equal(freshRun.atFirstRoomProcess.playtimeMs, 10_000, 'fresh start counts full 10000ms opening');
  assert.equal(freshRun.afterRoom.playtimeMs, 11_000, 'fresh start 10s opening + 1s room = 11000ms');

  // --- Return to title via notebook -> QuitMenu_Select(3) -> loader5 ---
  await returnFromRoomToTitleViaQuitMenu(h, { saveFirst: false });

  // --- Path 2: In-game restart (MenuFrame -> NewGame -> NewGameSub YES -> loader6) ---
  await h.pressAndPump('5', st => st.titleView === 'new' && !st.busy, { label: 'restarted MenuFrame -> NewGame' });
  await h.pressAndPump('5', st => st.titleView !== 'new' && !st.busy, { label: 'restarted NewGame -> NewGameSub' });
  const reservedRestart = await h.pressAndPump(
    '5',
    st => st.screen === 'game' && !st.busy,
    { label: 'restarted NewGameSub YES -> reserve loader6' },
  );
  // Before loader6's due Process runs, early RAFs must still not accrue time.
  assert.equal(reservedRestart.pendingLoader?.kind, 6);
  assert.equal(reservedRestart.pendingLoader?.reason, 'new-game');

  const restartedRun = await runShippedOpeningAndRoomSpan(h);
  assert.equal(
    restartedRun.afterRoom.playtimeMs,
    11_000,
    'restarted new game matches fresh process: 10s opening + 1s room = 11000ms (base was 1000ms)',
  );
  assert.equal(
    restartedRun.atFirstRoomProcess.playtimeMs,
    10_000,
    'restarted new game counts full 10000ms opening instead of discarding it',
  );
  assert.equal(
    restartedRun.init.retainedNativePlaytimePaused,
    false,
    'Approved ROP1-B120 clears inherited pause byte when loader6 starts the new game',
  );
  assert.equal(
    restartedRun.init.hasPendingCheckpointPlaytimeResume,
    false,
    'Approved ROP1-B120 does not arm a paused-checkpoint resume receipt on new-game start',
  );
  assert.deepEqual(h.errors, []);
});

test('Approved ROP1-B120 (S19-01) browser: checkpoint-overwrite NewGame (delete notice -> commitPendingFreshCommit) counts opening while warm Continue unpauses under ROP1-B124', async t => {
  const h = await launchS19Browser(t);

  // Reach room 0, save a checkpoint in QuitMenu row 1, then QuitMenu_Select(3) -> loader5.
  await h.pressAndPump('5', st => st.titleView === 'main' && !st.busy, { label: 'TitleFrame -> MenuFrame' });
  await h.pressAndPump('5', st => st.titleView === 'new' && !st.busy, { label: 'MenuFrame -> NewGame' });
  await h.pressAndPump('5', st => st.titleView !== 'new' && !st.busy, { label: 'NewGame -> NewGameSub' });
  await h.pressAndPump('5', st => st.screen === 'game' && !st.busy, { label: 'NewGameSub YES' });
  await runShippedOpeningAndRoomSpan(h);

  await returnFromRoomToTitleViaQuitMenu(h, { saveFirst: true });

  // Warm Continue (row 1 = 불러오기, default when checkpoint exists)
  // Approved ROP1-B124 (S15-V01): warm Continue unpauses at load time and accrues opening C0
  const newView = await h.pressAndPump('5', st => st.titleView === 'new' && !st.busy, { label: 'MenuFrame -> NewGame with save' });
  assert.equal(newView.newRow, 1, 'NewGame_SetElementFunc(-1) defaults to row 1 (Continue) when checkpoint exists');
  await h.pressAndPump('5', st => st.titleView !== 'new' && !st.busy, { label: 'Continue preview' });
  await h.pressAndPump('5', st => st.screen === 'game' && !st.busy, { label: 'Continue YES' });
  const warmContinueC0 = await h.advance(60);
  assert.equal(warmContinueC0.room?.mapId, 0);
  assert.notEqual(warmContinueC0.room?.wait, null, 'destination map 0 starts in C0 fade/title');
  const savedPlaytime = warmContinueC0.playtimeMs;
  assert.equal(warmContinueC0.retainedNativePlaytimePaused, false, 'Approved ROP1-B124: warm Continue unpauses during C0');
  assert.equal(warmContinueC0.hasPendingCheckpointPlaytimeResume, false);
  const warmContinueC0Next = await h.advance(60);
  assert.equal(warmContinueC0Next.playtimeMs, savedPlaytime + 60, 'Approved ROP1-B124: warm Continue C0 accrues like cold Continue');

  // Finish map 0 C0 -> idle room, then return to title via notebook -> QuitMenu_Select(3) -> loader5 again.
  await h.pumpUntil(st => st.room?.mapId === 0 && st.room?.wait === null, { label: 'Continue C0 retire' });
  await h.advance(60); // first room Process resumes
  await returnFromRoomToTitleViaQuitMenu(h, { saveFirst: false });

  // Now select NewGame row 0 (처음부터) with existing checkpoint -> YES -> delete notice ack -> commitPendingFreshCommit.
  await h.pressAndPump('5', st => st.titleView === 'new' && !st.busy, { label: 'MenuFrame -> NewGame' });
  await h.pressAndPump('ArrowUp', st => st.newRow === 0 && !st.busy, { label: 'select row 0 (처음부터)' });
  const freshConfirm = await h.pressAndPump('5', st => st.titleView !== 'new' && !st.busy, { label: 'open fresh confirm' });
  assert.equal(freshConfirm.freshChoice, 1, 'fresh confirm defaults to NO (1) when checkpoint exists');
  await h.pressAndPump('ArrowLeft', st => st.freshChoice === 0 && !st.busy, { label: 'select YES (0)' });
  const noticeShown = await h.pressAndPump(
    '5',
    st => Boolean(st.deleteNotice) && st.deleteNoticeArmed && !st.busy,
    { label: 'RTCM 14 delete notice shown and armed' },
  );
  assert.equal(
    noticeShown.retainedNativePlaytimePaused,
    true,
    'unpublished delete notice on title keeps previous pause byte until loader6 initializes',
  );

  // Acknowledge delete notice -> commitPendingFreshCommit -> reserves loader6.
  await h.pressAndPump('5', st => st.screen === 'game' && !st.busy, { label: 'ack delete notice -> loader6' });
  const overwriteRun = await runShippedOpeningAndRoomSpan(h);
  assert.equal(overwriteRun.afterRoom.playtimeMs, 11_000, 'checkpoint-overwrite new game counts 10s opening + 1s room = 11000ms');
  assert.equal(overwriteRun.atFirstRoomProcess.playtimeMs, 10_000);
  assert.equal(overwriteRun.init.retainedNativePlaytimePaused, false);
  assert.equal(overwriteRun.init.hasPendingCheckpointPlaytimeResume, false);
  assert.deepEqual(h.errors, []);
});

test('Approved ROP1-B120 (S19-01) host: unlocked 2nd-cycle NewGameSub (route 1) clears inherited happy-end pause at loader6 while preserving S17-01, ROP1-B63, early-RAF hold, and Packs 2-6', async () => {
  const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  const noop = () => {};

  function makeHost(pack = 1) {
    const map105 = {
      id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e14' }] },
      strings: { entries: [] },
    };
    let monotonic = 50_000;
    let generation = 1;
    let raf = null;
    const profile = createProfile();
    setSwitchEndOn(profile, 1);
    assert.equal(canStartNewCycle(profile), true);

    const c = vm.createContext({
      Math,
      Number,
      Boolean,
      String,
      Array,
      Object,
      Map,
      Set,
      Promise,
      Error,
      RangeError,
      GameSession,
      trackNativeNotebookColor,
      isRoomIdle,
      canStartNewCycle,
      GAME_PACK: { id: pack },
      INSPECT: false,
      TITLE_CADENCE_MS: 50,
      SPLASH_CADENCE_MS: 50,
      manifest: {},
      session: null,
      screen: 'title',
      sprites: new Map([
        ['s/REC0', { parsed: {} }],
        ['s/REC1', { parsed: { sequences: [null, { frameCount: 36 }] } }],
      ]),
      maps: new Map([[105, map105]]),
      bitmapFont: {},
      catalogs: {},
      mapsJsonRaw: { maps: [map105] },
      spritesJsonRaw: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
      characterData: null,
      nativeUseDataForSession: () => [0, 0, 0],
      currentProfile: () => profile,
      currentProfileSafe: () => profile,
      request: 1,
      gate: { issue: () => ++generation, isCurrent: token => token === generation },
      Date: { now: () => 1_791_000_000_000 + monotonic },
      performance: { now: () => monotonic },
      monotonicNow: () => monotonic,
      gameTickMs: 55,
      lastTick: 50_000,
      lastPlaytimeTick: 50_000,
      lastMenuTick: 0,
      lastSplashTick: 0,
      lastQuickRetry: 0,
      gameFrame: 4,
      playtimeMs: 3200,
      timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
      timerExpired: false,
      retainedNativePlaytimePaused: false,
      retainedNativePlaytimeAnchor: 46_800,
      pendingCheckpointPlaytimeResume: null,
      pendingAppTimerResume: null,
      pendingRoomTimerResume: null,
      pendingNativeQuickSave: null,
      pendingNativeTitleReturn: null,
      pendingNativeMenuOpen: null,
      pendingScriptBgm: null,
      miniLoaderOwner: null,
      choiceOwner: null,
      secondary: null,
      appHidden: false,
      halt: null,
      paused: false,
      mg: null,
      mgTimerStripTask: null,
      quickSaveGen: 0,
      quickSaveState: null,
      terminalGo: null,
      terminalCredits: null,
      terminalOccurrence: 0,
      terminalSessionToken: 0,
      terminalSessionRef: null,
      nativeFramePrepareAtStart: null,
      PACK1_NATIVE_MAX_RANK_SECONDS: 359_999,
      localStorage: {},
      recordHappyEndClear: noop,
      createNativeGameOver,
      resolveGameOverAssets: () => Promise.resolve({}),
      lastSnap: null,
      lastMapId: null,
      lastPlacedMapId: null,
      lastDialogueKey: null,
      lastGeometry: null,
      lastPanelSig: null,
      pageIndex: 0,
      pagesCache: { key: null, pages: [] },
      revealShown: 0,
      armedUseSlot: null,
      armedCombineSlot: null,
      transferDraft: null,
      useCursorArmed: false,
      pendingActions: [],
      menuRepaintWanted: null,
      pendingFreshCommit: null,
      titleBtn: { hidden: true },
      startBtn: { hidden: false },
      newcycleBtn: { hidden: false },
      pauseBtn: { hidden: true },
      terminalBlocksSessionReplacement: () => false,
      minimapController: { forceClose: noop, isOpen: () => false },
      nativeMenu: { isOpen: () => false },
      paintOwner: { busy: () => false, reset: noop },
      audioOwner: {
        stopBgm: noop,
        pauseBgm: noop,
        markRoomTransition: noop,
        markNativeRoomReturn: noop,
        serviceNativeBgm: noop,
        finishBgmRender: noop,
        snapshot: () => ({ ok: true, pending: false, bgmKey: null }),
      },
      requestAnimationFrame: cb => { raf = cb; return 1; },
      detachChoiceOwner: noop,
      hideFrameError: noop,
      destroyMinigame: noop,
      closeNativeMenuSilent: noop,
      closeTitleMenuSilent: noop,
      destroyTerminalPresentations: noop,
      closeRankingOverlay: noop,
      closeExitOverlay: noop,
      placedSprites: { reset: noop },
      portraits: { reset: noop },
      quickSaveOwnsInput: () => false,
      frameErrorOwnsGameplay: () => false,
      processNativeTitleContinue: () => false,
      dialogueKeyOf: () => null,
      ensureTrack: noop,
      trackKeyFor: () => null,
      syncPlacedBank: noop,
      mapTitleText: () => null,
      tickDialogueReveal: () => false,
      queueEntryRecordLoad: noop,
      nativeMapBgmKey: () => null,
      serviceNativeMapBgm: noop,
      drawTitle: noop,
      titleMenu: null,
      syncChrome: noop,
      notify: noop,
      pauseWithBoundary: err => { throw err; },
      reportError: err => { throw err; },
      renderGame: async () => {},
      muted: false,
      bgmEnabled: true,
      bgmHiddenLive: false,
    });

    vm.runInContext(extractHostFunctions(source, [
      'enterGame', 'titleNewCycleFlow', 'frameLoop', 'gameStep', 'processEffects',
      'gameTouchClock', 'nextTickAnchor',
      'stopTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'tickTimer',
      'timerRemainingMs', 'pendingQuickSaveIsCurrent', 'processNativeTitleReturn',
      'nativeTitleReturnOwnsInput', 'ensureGameOverOwner', 'terminalNoteSessionRef',
      'destroyTerminalGo', 'destroyTerminalCredits', 'pauseTimerForAppHide',
      'resumeTimerAfterAppShow', 'isNewCycleGameoverResolve', 'handleGameoverResolveClock',
    ]).source, c);
    c.requestAnimationFrame(c.frameLoop);

    return {
      c,
      setTime(t) { monotonic = t; },
      async frame(t) {
        monotonic = t;
        const cb = raf;
        raf = null;
        cb(t);
        for (let i = 0; i < 8; i += 1) await Promise.resolve();
      },
    };
  }

  // 1. S17-01 guard: GO2 Network_AfterHappyEnd (0x573e8) still pauses playtime
  // and keeps that pause across Hide/Show.
  const h = makeHost(1);
  h.c.screen = 'game';
  h.c.session = new GameSession({
    mapsJson: h.c.mapsJsonRaw, spritesJson: h.c.spritesJsonRaw,
    imageDimensions: h.c.imageDimensions, gamePack: { id: 1 },
  });
  h.c.session.loadMap(105);
  h.c.session.drainEffects();
  h.c.lastSnap = { ...h.c.session.snapshot(), wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 } };
  h.setTime(51_000);
  const go2 = h.c.ensureGameOverOwner();
  assert.equal(go2.kind, 2);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'S17-01 GO2 sets pause byte');
  h.setTime(52_000);
  h.c.pauseTimerForAppHide();
  h.setTime(55_000);
  h.c.resumeTimerAfterAppShow();
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'S17-01 GO2 Hide/Show preserves happy-end pause');
  h.c.destroyTerminalGo('done');

  // 2. ROP1-B63 guard: automatic GO1 next-cycle preserves retainedNativePlaytimePaused = true.
  h.setTime(56_000);
  h.c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null });
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'ROP1-B63 keeps inherited pause byte');
  assert.equal(h.c.pendingCheckpointPlaytimeResume?.session, h.c.session);

  // 3. Title 2nd-cycle NewGameSub YES (titleNewCycleFlow -> enterGame(1)):
  //    - While loader6 is pending before its 50ms deadline, pause byte is not
  //      mutated early and early RAFs accrue 0ms.
  //    - On the due loader6 Process tick (t=60050), Approved ROP1-B120 clears
  //      retainedNativePlaytimePaused and pendingCheckpointPlaytimeResume, and
  //      subsequent opening RAFs count playtime on route 1.
  h.c.screen = 'title';
  h.c.frameLoop.nativeTimer = null;
  h.c.lastTick = 60_000;
  h.setTime(60_000);
  await h.c.titleNewCycleFlow();
  assert.equal(h.c.session.pendingLoader?.kind, 6);
  assert.equal(h.c.session.pendingLoader?.reason, 'new-game');
  assert.equal(h.c.session.pendingLoader?.route, 1);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'reservation before Process has not run loader6 yet');

  await h.frame(60_020);
  assert.equal(h.c.session.wait, 'loader', 'early RAF before 50ms menu deadline stays in loader6');
  assert.equal(h.c.playtimeMs, 0);
  assert.equal(h.c.retainedNativePlaytimePaused, true);

  await h.frame(60_050);
  assert.equal(h.c.session.mapId, 105);
  assert.equal(h.c.session.game.clearCount, 1, 'route 1 (2nd cycle) initialized');
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'Approved ROP1-B120 clears pause byte on route-1 loader6');
  assert.equal(h.c.pendingCheckpointPlaytimeResume, null);
  assert.equal(h.c.playtimeMs, 0);
  assert.equal(h.c.retainedNativePlaytimeAnchor, 60_050);

  await h.frame(60_105);
  assert.equal(h.c.playtimeMs, 55, '2nd-cycle opening accrues playtime immediately after loader6');

  // 4. Packs 2-6 guard: non-Pack1 new-game entry never touches Pack1's pause state.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = makeHost(pack);
    other.c.retainedNativePlaytimePaused = true;
    await other.c.enterGame(0);
    assert.equal(other.c.retainedNativePlaytimePaused, true, `pack ${pack} leaves Pack1 flag untouched`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
