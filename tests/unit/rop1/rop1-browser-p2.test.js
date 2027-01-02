// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-browser-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { createS14Browser } from '../../helpers/rop1-s14-browser.js';
import { inputBrowser } from '../../helpers/rop1-s22-browser.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { createRop1FlatView, createRop1HostContext, disposeRop1HostContext } from '../../helpers/rop1-host-test-harness.js';
import { createHelpMenu, createMenuOwner, createOptionsMenu, createQuitMenu } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { extname, resolve } from 'node:path';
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

/**
 * Install the Pack-1 host observation seam through
 * `globalThis.__ROP1_ON_HOST_CONTEXT__` (called by
 * src/packs/rop1/adapters/session.js after `installRop1HostStack` + input binding,
 * before boot). The probe runs with a live flat view over `c.state` plus the
 * `c.api`/`c.ports`/`c.dom` seams the former app module exposed as free names.
 * @param {any} page Playwright page
 * @param {string} probe probe source executed with the host scope
 * @returns {Promise<void>}
 */
async function installRop1HostProbe(page, probe) {
  await page.addInitScript(({ flatViewSrc, probeSrc }) => {
    const createRop1FlatView = eval('(' + flatViewSrc + ')');
    globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
      const view = createRop1FlatView(c);
      const api = c.api ?? {};
      const overrides = {
        nativeMenu: () => api.nativeMenu?.() ?? null,
        paintOwner: () => api.paintOwner?.() ?? null,
        canvas: () => c.dom?.canvas ?? null,
        GAME_PACK: () => c.ports?.gamePack ?? c.runtime?.gamePack ?? null,
        gate: () => c.gate ?? null,
        syncChrome: () => () => api.syncChrome?.(),
        requestMenuPaint: () => token => api.requestMenuPaint?.(token),
        closeTitleMenuSilent: () => () => api.closeTitleMenuSilent?.(),
        closeNativeMenuSilent: () => () => api.closeNativeMenuSilent?.(),
        closeSecondary: () => () => api.closeSecondary?.(),
        hideFrameError: () => () => api.hideFrameError?.(),
        commitNativeMenuOpen: () => (...args) => api.commitNativeMenuOpen?.(...args),
        pack1FrameDelivery: () => api.pack1FrameDelivery ?? null,
        frameLoop: () => api.frameLoop ?? null,
      };
      const scope = new Proxy(Object.create(null), {
        has: () => true,
        get(_target, name) {
          if (typeof name !== 'string') return undefined;
          if (Object.prototype.hasOwnProperty.call(overrides, name)) return overrides[name]();
          if (name in view) return view[name];
          return globalThis[name];
        },
        set(_target, name, value) {
          if (typeof name !== 'string') return true;
          if (name in view) { view[name] = value; return true; }
          globalThis[name] = value;
          return true;
        },
      });
      new Function('__scope', 'with (__scope) {\n' + probeSrc + '\n}')(scope);
    };
  }, { flatViewSrc: createRop1FlatView.toString(), probeSrc: probe });
}

// --- tests/rop1-minigame-loading-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-minigame-loading-presentation", async () => {
let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

// Read the browser's COMPOSITED display, including CSS visibility. Reading
// just currentCanvas() would miss an incomplete canvas exposed by its host.
async function display(page) {
  const png = await page.screenshot();
  return page.evaluate(async bytes => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(240, 400), ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0); image.close();
    const data = ctx.getImageData(0, 0, 240, 400).data;
    const actual = window.s14.handle.currentCanvas()?.getContext('2d').getImageData(0, 0, 240, 400).data;
    let nonBlack = 0, canvasDifferences = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] || data[i + 1] || data[i + 2] || data[i + 3] !== 255) nonBlack++;
      if (actual && data.subarray(i, i + 4).some((v, j) => v !== actual[i + j])) canvasDifferences++;
    }
    return { nonBlack, canvasDifferences, ready: window.s14.handle.controller.ready,
      busy: document.querySelector('.mg-root')?.getAttribute('aria-busy'),
      frames: window.s14.frameCount, popup: window.s14.snapshot().popup };
  }, [...png]);
}

// LoadFrame_Process 0x4d7ec completes MiniGame_LoadRes -> Initialize
// (0x56270) before Finalize installs mini callbacks at0x4d69c. timerCB
// 0x56894/0x56898/0x568c4 flushes only after Process and Render return.
// If loading is displayed, LoadFrame_Render0x4d598..0x4d5d0 fills the
// entire display black for loader8: no mini border, backdrop or sprites.
for (const id of [0, 1]) {
  test(`S13-03: ID${id} displays loader black until family, outer, arrow and timer art are complete`, async t => {
    const game = await browser.game(id, { holdImages: true, holdTimer: true });
    try {
      const pending = await display(game.page);
      t.diagnostic(`pending images ${JSON.stringify(pending)}`);
      assert.equal(pending.ready, false);
      assert.equal(pending.busy, 'true');
      assert.equal(pending.nonBlack, 0, 'resource-incomplete mini pixels must not reach the display');
      await game.page.keyboard.down('Enter');
      await game.page.evaluate(() => window.s14.frame());
      await game.page.keyboard.up('Enter');
      assert.equal(await game.page.evaluate(() => window.s14.snapshot().popup), 0);

      game.release();
      await game.page.waitForLoadState('networkidle');
      const timerPending = await display(game.page);
      t.diagnostic(`pending timer ${JSON.stringify(timerPending)}`);
      assert.equal(timerPending.ready, false);
      assert.equal(timerPending.nonBlack, 0, 'loaded family art must stay behind the loader while the strip is pending');

      await game.page.evaluate(() => window.s14.releaseTimer());
      await game.page.waitForFunction(() => window.s14.handle.controller.ready
        && document.querySelector('.mg-root').getAttribute('aria-busy') === 'false');
      const complete = await display(game.page);
      t.diagnostic(`complete ${JSON.stringify(complete)}`);
      assert.ok(complete.nonBlack > 10000, 'first published frame includes real shipped family art');
      assert.equal(complete.canvasDifferences, 0, 'the complete composed canvas is published at once');
      assert.equal(complete.frames, 0, 'art publication does not execute a gameplay frame');
      assert.equal(complete.popup, 0);
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });

  test(`S13-03: ID${id} destroyed during LoadRes cannot publish from late resource promises`, async () => {
    const game = await browser.game(id, { holdImages: true });
    try {
      await game.page.evaluate(() => {
        window.s14.retiredRoot = document.querySelector('.mg-root');
        window.s14.handle.destroy();
      });
      game.release();
      await game.page.waitForLoadState('networkidle');
      assert.deepEqual(await game.page.evaluate(() => ({
        mounted: !!document.querySelector('.mg-root'),
        busy: window.s14.retiredRoot.getAttribute('aria-busy'),
        frames: window.s14.frameCount, destroyed: window.s14.handle.controller.destroyed,
      })), { mounted: false, busy: 'true', frames: 0, destroyed: true });
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}

test('S13-03: legacy standalone presentation keeps its existing immediate loading fallback', async () => {
  const game = await browser.game(0, { native: false, holdImages: true });
  try {
    const pending = await display(game.page);
    assert.equal(pending.ready, true);
    assert.equal(pending.busy, null);
    assert.ok(pending.nonBlack > 0);
    assert.deepEqual(game.errors, []);
  } finally { await game.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r16-s14-v01-hover-outline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r16-s14-v01-hover-outline", async () => {
// S14-V01 (round 16): Pack-1 minigame transparent controls (hit cells and
// ghost buttons across IDs 0..6) must never draw a browser hover/active/focus
// outline over the native game image, including sticky :hover after a touch tap.
//
// Native rule (libroomofprey1.arm32):
// - MiniGame_Render (0x54d88..0x55860): copies the cached background via
//   MC_grpCopyFrameBuffer (0x54e34 -> 0x5f49c), draws the family art (ID0 wall
//   0x5509c, ID1 steam 0x5535c, ID2 puzzle 0x55284, ID3 slate 0x55574, IDs 4..6
//   lock 0x54e70), optional MiniGame_DrawPopUp (0x55014 -> 0x5390c), and
//   GameFrame_drawTimer (0x55038 -> 0x3d240).
// - MainFrame_setTouchPointTime (0x4e140) only records _tPointX/_tPointY, and
//   MiniGame_checkTouchPoint (0x53040..0x53860) only hit-tests zones via
//   MainFrame_isPointInZone (0x4db3c) and mutates state or synthesizes OK/CLR
//   (-5/-16) with zero draw calls.
// - Owner decision 2026-11-02 (no focus ring parity): in pack 1 no browser
//   outline may be drawn over the native image in any modality.


const root = fileURLToPath(new URL('../', __TESTS_URL));

const shellHtml = `<!doctype html><html lang="ko" data-pack="1"><head><meta charset="utf-8">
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
const id = Number(params.get('id') ?? 2);
const nativeMode = params.get('native') !== 'false';
const manifest = loadManifest(await (await globalThis.fetch('/assets/manifest.json')).json());
const font = createBitmapFont(await (await globalThis.fetch('/assets/font.json')).json());
const sprites = id < 2 ? (await (await globalThis.fetch('/assets/sprites.json')).json()).sprites : [];
const jobs = new Map();
let next = 0;
const state = globalThis.s14 = { time: 2000 };
state.session = new MiniGameSession({ id });
state.assets = {
  groupChildren: name => groupChildren(manifest, name),
  sprite: name => sprites.find(entry => entry.name === name),
  font,
};
state.handle = mountMiniGame(globalThis.document.getElementById('panel-minigame'), {
  session: state.session,
  assets: state.assets,
  nativeKeyRender: nativeMode && id !== 1,
  nativeDryerInput: nativeMode && id === 1,
  nativeRgb565Presentation: nativeMode,
  now: () => state.time,
  scheduler: { requestFrame(fn) { jobs.set(++next, fn); return next; }, cancelFrame(n) { jobs.delete(n); } },
  timerRemainingMs: () => 60000,
});
state.frame = (dt = 60) => {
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
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(shellHtml);
        return;
      }
      const rel = url.pathname.startsWith('/src/') ? url.pathname.slice(1) : `public${url.pathname}`;
      const file = path.resolve(root, rel);
      if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const bytes = await readFile(file);
      const ext = path.extname(file);
      const ct = {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
      }[ext] ?? 'application/octet-stream';
      res.setHeader('Content-Type', ct);
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const executablePath = findBrowserExecutable();
  assert.ok(executablePath, 'a headless Chromium browser is required');
  browser = await chromium.launch({ executablePath, headless: true });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

async function dismissPopup(page) {
  await page.keyboard.down('Enter');
  await page.evaluate(() => globalThis.s14.frame());
  await page.keyboard.up('Enter');
  await page.waitForFunction(() => globalThis.s14.session.snapshot().popup === -1);
}

async function readButtonStyle(page, selector, index = 0) {
  return page.evaluate(({ sel, idx }) => {
    const el = globalThis.document.querySelectorAll(sel)[idx];
    if (!el) return null;
    const cs = globalThis.getComputedStyle(el);
    return {
      hover: el.matches(':hover'),
      active: el.matches(':active'),
      focusVisible: el.matches(':focus-visible'),
      isActiveElement: globalThis.document.activeElement === el,
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
      borderTopColor: cs.borderTopColor,
      backgroundColor: cs.backgroundColor,
    };
  }, { sel: selector, idx: index });
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S14-V01: ID${id} transparent controls draw no outline on mouse hover, active hold, sticky touch hover, or focus`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 480 }, hasTouch: true });
    try {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', err => errors.push(String(err)));
      await page.goto(`${baseUrl}/?id=${id}`);
      await page.waitForFunction(() => globalThis.s14?.ready === true);
      await dismissPopup(page);
      if (id === 0) {
        await page.waitForFunction(() => !!globalThis.document.querySelector('.mg-wall-grid.mg-wall-art'));
      }

      // Park pointer outside .frame-wrap and blur any active element for clean baseline.
      await page.mouse.move(310, 470);
      await page.evaluate(() => globalThis.document.activeElement?.blur?.());
      const frameLoc = page.locator('.frame-wrap');
      const baselinePng = await frameLoc.screenshot();

      // 1. Hover + active hold over every visible ghost button in the top band (enabled & disabled).
      const ghostCount = await page.locator('button.mg-ghost').count();
      assert.ok(ghostCount >= 2, `ID${id}: expected ghost buttons`);
      for (let gi = 0; gi < ghostCount; gi += 1) {
        const box = await page.locator('button.mg-ghost').nth(gi).boundingBox();
        assert.ok(box && box.width > 0 && box.height > 0);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const hovered = await readButtonStyle(page, 'button.mg-ghost', gi);
        assert.equal(hovered.hover, true, `ID${id} ghost[${gi}] should match :hover`);
        assert.equal(hovered.outlineStyle, 'none', `ID${id} ghost[${gi}] hover must not paint an outline`);
        assert.equal(hovered.borderTopColor, 'rgba(0, 0, 0, 0)');
        assert.equal(hovered.backgroundColor, 'rgba(0, 0, 0, 0)');
      }
      const ghostHoverPng = await frameLoc.screenshot();
      assert.equal(Buffer.compare(baselinePng, ghostHoverPng), 0,
        `ID${id}: hovering ghost button must not alter any rendered pixel`);

      // 2. Hover + active hold over family hit cells (including disabled empty puzzle tile).
      const cellSel = id === 0 ? '.mg-wall-grid > button' : 'button.mg-cell';
      const cellCount = await page.locator(cellSel).count();
      assert.ok(cellCount >= 1, `ID${id}: expected hit cells`);
      for (let ci = 0; ci < cellCount; ci += 1) {
        const box = await page.locator(cellSel).nth(ci).boundingBox();
        assert.ok(box && box.width > 0 && box.height > 0);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const hovered = await readButtonStyle(page, cellSel, ci);
        assert.equal(hovered.hover, true, `ID${id} cell[${ci}] should match :hover`);
        assert.equal(hovered.outlineStyle, 'none', `ID${id} cell[${ci}] hover must not paint an outline`);
        assert.equal(hovered.borderTopColor, 'rgba(0, 0, 0, 0)');
        assert.equal(hovered.backgroundColor, 'rgba(0, 0, 0, 0)');
      }
      const cellHoverPng = await frameLoc.screenshot();
      assert.equal(Buffer.compare(baselinePng, cellHoverPng), 0,
        `ID${id}: hovering hit cell must not alter any rendered pixel`);

      // Active press hold before scheduled Render runs: canvas has not changed,
      // so any :active outline/background would show in both style and pixels.
      const firstCellBox = await page.locator(cellSel).first().boundingBox();
      await page.mouse.move(firstCellBox.x + firstCellBox.width / 2, firstCellBox.y + firstCellBox.height / 2);
      await page.mouse.down();
      const activeStyle = await readButtonStyle(page, cellSel, 0);
      assert.equal(activeStyle.outlineStyle, 'none', `ID${id} cell[0] :active must not paint an outline`);
      assert.equal(activeStyle.borderTopColor, 'rgba(0, 0, 0, 0)');
      assert.equal(activeStyle.backgroundColor, 'rgba(0, 0, 0, 0)');
      const activePng = await frameLoc.screenshot();
      assert.equal(Buffer.compare(baselinePng, activePng), 0,
        `ID${id}: holding mouse button on cell[0] before Render must not paint browser chrome`);
      await page.mouse.up();
      // Flush any queued point and re-baseline if state moved.
      await page.evaluate(() => globalThis.s14.frame());
      await page.mouse.move(310, 470);
      await page.evaluate(() => globalThis.document.activeElement?.blur?.());
      const preTouchPng = await frameLoc.screenshot();

      // 3. Touch tap leaves sticky :hover in Chromium; before frame() runs,
      // neither computed style nor pixels may show an outline.
      const tapBox = await page.locator(cellSel).first().boundingBox();
      await page.touchscreen.tap(tapBox.x + tapBox.width / 2, tapBox.y + tapBox.height / 2);
      const afterTapStyle = await readButtonStyle(page, cellSel, 0);
      assert.equal(afterTapStyle.hover, true, `ID${id}: touch tap leaves sticky :hover on cell[0]`);
      assert.equal(afterTapStyle.outlineStyle, 'none',
        `ID${id}: sticky :hover after touch tap must not paint an outline`);
      const afterTapPng = await frameLoc.screenshot();
      assert.equal(Buffer.compare(preTouchPng, afterTapPng), 0,
        `ID${id}: sticky :hover after touch tap must not paint any pixel over the native frame`);

      // 4. Semantic focus (:focus-visible) stays intact while outline remains suppressed.
      const focusIdx = id === 2 ? 0 : 0;
      await page.evaluate(({ sel, idx }) => {
        globalThis.document.querySelectorAll(sel)[idx]?.focus();
      }, { sel: cellSel, idx: focusIdx });
      const focusedStyle = await readButtonStyle(page, cellSel, focusIdx);
      assert.equal(focusedStyle.isActiveElement, true, `ID${id}: cell retains semantic focus`);
      assert.equal(focusedStyle.focusVisible, true, `ID${id}: cell matches :focus-visible`);
      assert.equal(focusedStyle.outlineStyle, 'none', `ID${id}: :focus-visible outline stays suppressed`);

      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
}

test('S14-V01: production Pack-1 host minigame mount paints no hover outline on cells or ghost controls', async t => {
  const miniProbe = `
globalThis.s14AppProbe = {
  enterAndLaunch(id) {
    closeTitleMenuSilent();
    enterGameChrome();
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
  miniState: () => ({
    ready: !!mg?.controller?.ready,
    hidden: document.getElementById('panel-minigame')?.hidden !== false,
    popup: mg?.session?.snapshot()?.popup ?? null,
  }),
};`;
  const h = await appBrowser(t, { extraProbe: miniProbe });
  const { page } = h;
  await page.waitForFunction(() => globalThis.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s21App.snapshot());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');

  await page.evaluate(() => globalThis.s14AppProbe.enterAndLaunch(4));
  for (let i = 0; i < 20; i += 1) {
    await h.pump(1);
    const st = await page.evaluate(() => globalThis.s14AppProbe.miniState());
    if (st.ready && !st.hidden) break;
  }
  const readyState = await page.evaluate(() => globalThis.s14AppProbe.miniState());
  assert.equal(readyState.ready, true);
  assert.equal(readyState.hidden, false);

  // Dismiss instruction popup via Enter through the real host pump.
  await page.keyboard.down('Enter');
  await h.pump(2);
  await page.keyboard.up('Enter');
  await page.waitForFunction(() => globalThis.s14AppProbe.miniState().popup === -1, undefined, { polling: 10 });

  const cellBox = await page.locator('#panel-minigame button.mg-cell').first().boundingBox();
  assert.ok(cellBox && cellBox.width > 0);
  await page.mouse.move(cellBox.x + cellBox.width / 2, cellBox.y + cellBox.height / 2);
  const cellHover = await readButtonStyle(page, '#panel-minigame button.mg-cell', 0);
  assert.equal(cellHover.hover, true);
  assert.equal(cellHover.outlineStyle, 'none');

  const ghostBox = await page.locator('#panel-minigame button.mg-ghost').first().boundingBox();
  assert.ok(ghostBox && ghostBox.width > 0);
  await page.mouse.move(ghostBox.x + ghostBox.width / 2, ghostBox.y + ghostBox.height / 2);
  const ghostHover = await readButtonStyle(page, '#panel-minigame button.mg-ghost', 0);
  assert.equal(ghostHover.hover, true);
  assert.equal(ghostHover.outlineStyle, 'none');
  assert.deepEqual(h.errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r16-s14-v02-mouse-buttons.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r16-s14-v02-mouse-buttons", async () => {
// S14-V02 (round 16): Non-primary mouse buttons (right=2, middle=1) must be
// dropped at the minigame cell, shadow, and margin pointer handlers, and their
// matching pointerup events ignored, while touch, pen, and primary mouse (0)
// continue to operate normally.
//
// Native rule (libroomofprey1.arm32):
// - onHandleEvent (0x56964): dispatches only event codes 2 (MainFrame_KeyPressed
//   0x4d924), 3 (MainFrame_KeyReleased 0x4d94c), 0x13 (MainFrame_PointPress
//   0x4d980) and 0x14 (MainFrame_PointRelease 0x4d9a8); Android's
//   GameSurface.onTouchEvent forwards touch press/release only and has no
//   secondary mouse-button concept.
// - MainFrame_setTouchPointTime (0x4e140): stores _tPointX/_tPointY
//   (0x4e168..0x4e180) solely from touch press coordinates.
// - Mirrors isPrimaryPointerButton (FACT 4 in the Pack-1 host) across S14 surfaces.


let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

async function clickButton(page, x, y, button) {
  await page.mouse.move(x, y);
  await page.mouse.down({ button });
  await page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 60));
  await page.mouse.up({ button });
  return page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 60));
}

for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-V02: ID${id} popup ignores right and middle mouse buttons and accepts primary left button`, async () => {
    const game = await browser.game(id);
    try {
      const { page, errors } = game;
      assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().popup), 0);

      for (const button of ['right', 'middle']) {
        for (const [x, y] of [[120, 200], [50, 10]]) {
          const snap = await clickButton(page, x, y, button);
          assert.equal(snap.popup, 0, `ID${id}: ${button} press at (${x},${y}) must not acknowledge popup 0`);
        }
      }

      const afterLeft = await clickButton(page, 120, 200, 'left');
      assert.equal(afterLeft.popup, -1, `ID${id}: primary left press must acknowledge popup 0`);
      assert.deepEqual(errors, []);
    } finally {
      await game.close();
    }
  });
}

test('S14-V02: ID2 puzzle drops right/middle presses on tiles and OK zone while keeping left, touch, and pen', async () => {
  const game = await browser.game(2);
  try {
    const { page, errors } = game;
    await clickButton(page, 120, 200, 'left');
    const initialBoard = [6, 0, 5, 1, 4, 2, 3, 7, 99];
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), initialBoard);

    for (const button of ['right', 'middle']) {
      // Movable tile 7 at (120, 212) (cell pointerdown)
      let snap = await clickButton(page, 120, 212, button);
      assert.deepEqual(snap.board, initialBoard, `ID2: ${button} press on tile cell must not move tile`);
      assert.equal(snap.popup, -1);

      // OK confirm zone at (120, 246) (cell pointerdown)
      snap = await clickButton(page, 120, 246, button);
      assert.equal(snap.popup, -1, `ID2: ${button} press on OK zone must not open failure popup`);
    }

    // Primary mouse moves tile 7 -> [6, 0, 5, 1, 4, 2, 3, 99, 7]
    const movedOnce = [6, 0, 5, 1, 4, 2, 3, 99, 7];
    let snap = await clickButton(page, 120, 212, 'left');
    assert.deepEqual(snap.board, movedOnce);

    // Pen primary contact (pointerType: 'pen', button: 0) moves tile back -> initialBoard
    await page.evaluate(() => {
      const cell = globalThis.document.querySelectorAll('button.mg-cell')[8];
      const down = new globalThis.PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 11, pointerType: 'pen', isPrimary: true,
        button: 0, buttons: 1, clientX: 155, clientY: 212,
      });
      const up = new globalThis.PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 11, pointerType: 'pen', isPrimary: true,
        button: 0, buttons: 0, clientX: 155, clientY: 212,
      });
      cell.dispatchEvent(down);
      globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      cell.dispatchEvent(up);
    });
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), initialBoard,
      'pen primary contact must still move tile');

    // Touch primary contact (pointerType: 'touch', button: 0) moves tile again -> movedOnce
    await page.evaluate(() => {
      const cell = globalThis.document.querySelectorAll('button.mg-cell')[7];
      const down = new globalThis.PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 12, pointerType: 'touch', isPrimary: true,
        button: 0, buttons: 1, clientX: 120, clientY: 212,
      });
      const up = new globalThis.PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 12, pointerType: 'touch', isPrimary: true,
        button: 0, buttons: 0, clientX: 120, clientY: 212,
      });
      cell.dispatchEvent(down);
      globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      cell.dispatchEvent(up);
    });
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().board), movedOnce,
      'touch primary contact must still move tile');

    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

test('S14-V02: ID3 slate drops right/middle presses on picture, selector boxes, and cancel zone', async () => {
  const game = await browser.game(3);
  try {
    const { page, errors } = game;
    await clickButton(page, 120, 200, 'left');
    const initialPos = { x: 77, y: 122 };
    assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().positions[0]), initialPos);
    assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().selectedLayer), 0);

    for (const button of ['right', 'middle']) {
      // Picture body (shadow pointerdown)
      let snap = await clickButton(page, 120, 200, button);
      assert.deepEqual(snap.positions[0], initialPos, `ID3: ${button} press on picture must not move layer 0`);

      // Layer 2 selector box at (75, 265) (cell pointerdown)
      snap = await clickButton(page, 75, 265, button);
      assert.equal(snap.selectedLayer, 0, `ID3: ${button} press on selector box must not change layer`);

      // Cancel zone at (170, 265) (cell pointerdown)
      snap = await clickButton(page, 170, 265, button);
      assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), false,
        `ID3: ${button} press on cancel zone must not exit`);
    }

    // Primary left button still selects box 2 and moves layer 1
    let snap = await clickButton(page, 75, 265, 'left');
    assert.equal(snap.selectedLayer, 1);
    snap = await clickButton(page, 120, 180, 'left');
    assert.notDeepEqual(snap.positions[1], { x: 69, y: 65 });
    assert.deepEqual(errors, []);
  } finally {
    await game.close();
  }
});

for (const id of [4, 5, 6]) {
  test(`S14-V02: ID${id} lock drops right/middle presses and matching pointerup across cells and failure popup`, async () => {
    const game = await browser.game(id);
    try {
      const { page, errors } = game;
      await clickButton(page, 120, 200, 'left');
      assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().digits), [0, 0, 0]);
      assert.equal(await page.evaluate(() => globalThis.window.s14.snapshot().selectedDigit), 0);

      for (const button of ['right', 'middle']) {
        // Digit 2 column (120, 195)
        let snap = await clickButton(page, 120, 195, button);
        assert.equal(snap.selectedDigit, 0, `ID${id}: ${button} press on digit column must not select digit`);

        // UP arrow for column 0 (108, 172)
        snap = await clickButton(page, 108, 172, button);
        assert.deepEqual(snap.digits, [0, 0, 0], `ID${id}: ${button} press on UP arrow must not step digit`);

        // DOWN arrow for column 0 (108, 220)
        snap = await clickButton(page, 108, 220, button);
        assert.deepEqual(snap.digits, [0, 0, 0], `ID${id}: ${button} press on DOWN arrow must not step digit`);

        // OK confirm zone (120, 247)
        snap = await clickButton(page, 120, 247, button);
        assert.equal(snap.popup, -1, `ID${id}: ${button} press on OK zone must not open failure popup`);
      }

      // While a touch hold is active on UP arrow, a right/middle press+release must not cancel the hold!
      await page.evaluate(() => {
        const upBtn = [...globalThis.document.querySelectorAll('button.mg-cell')]
          .find(b => b.getAttribute('aria-label')?.includes('올리기'));
        upBtn.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
          bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: 1, clientX: 108, clientY: 172,
        }));
        globalThis.window.s14.frame(globalThis.window.s14.time + 60);
      });
      assert.deepEqual(await page.evaluate(() => globalThis.window.s14.snapshot().digits), [1, 0, 0]);

      // Non-primary mouse press + release on the same UP arrow during the touch hold
      await page.mouse.move(108, 172);
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
      await page.mouse.down({ button: 'middle' });
      await page.mouse.up({ button: 'middle' });

      // Advance past the 1000ms hold repeat threshold (MiniGame_Render 0x54fb0..0x54ffc):
      // touch hold must still be alive (_nativeLockReleased === false) and auto-step the digit!
      await page.evaluate(() => globalThis.window.s14.frame(globalThis.window.s14.time + 1100));
      const digitsDuringHold = await page.evaluate(() => globalThis.window.s14.snapshot().digits[0]);
      assert.ok(digitsDuringHold >= 2,
        `ID${id}: right/middle pointerdown+pointerup must not release an active touch hold (got ${digitsDuringHold})`);

      // Lift touch finger
      await page.evaluate(() => {
        const upBtn = [...globalThis.document.querySelectorAll('button.mg-cell')]
          .find(b => b.getAttribute('aria-label')?.includes('올리기'));
        upBtn.dispatchEvent(new globalThis.PointerEvent('pointerup', {
          bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: 0, clientX: 108, clientY: 172,
        }));
      });

      // Open failure popup via primary click on OK zone, then verify right/middle cannot dismiss popup 3
      const failSnap = await clickButton(page, 120, 247, 'left');
      assert.equal(failSnap.popup, 3);
      for (const button of ['right', 'middle']) {
        const after = await clickButton(page, 120, 200, button);
        assert.equal(after.resultTaken, false, `ID${id}: ${button} press must not acknowledge popup 3`);
        assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), false);
      }
      await clickButton(page, 120, 200, 'left');
      assert.equal(await page.evaluate(() => globalThis.window.s14.handle.controller.finished), true);
      assert.deepEqual(errors, []);
    } finally {
      await game.close();
    }
  });
}

test('S14-V02: production Pack-1 host minigame and letterbox bezel drop right/middle presses', async t => {
  const miniProbe = `
globalThis.s14V02App = {
  enterAndLaunch(id) {
    closeTitleMenuSilent();
    enterGameChrome();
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
  miniSnap: () => mg ? {
    ready: !!mg.controller?.ready,
    hidden: document.getElementById('panel-minigame')?.hidden !== false,
    ...mg.session.snapshot(),
  } : null,
};`;
  const h = await appBrowser(t, { extraProbe: miniProbe });
  const { page } = h;
  await page.setViewportSize({ width: 800, height: 600 });
  await page.waitForFunction(() => globalThis.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s21App.snapshot());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');

  await page.evaluate(() => globalThis.s14V02App.enterAndLaunch(2));
  for (let i = 0; i < 20; i += 1) {
    await h.pump(1);
    const st = await page.evaluate(() => globalThis.s14V02App.miniSnap());
    if (st?.ready && !st.hidden) break;
  }
  assert.equal((await page.evaluate(() => globalThis.s14V02App.miniSnap())).popup, 0);

  const frameBox = await page.locator('#panel-minigame').boundingBox();
  assert.ok(frameBox && frameBox.width > 0);
  const inFrameX = frameBox.x + frameBox.width * 0.5;
  const inFrameY = frameBox.y + frameBox.height * 0.5;
  const marginX = Math.max(5, frameBox.x - 30);
  const marginY = inFrameY;

  // Right and middle clicks both in-frame and in the letterbox margin must NOT dismiss popup 0
  for (const button of ['right', 'middle']) {
    for (const [x, y] of [[inFrameX, inFrameY], [marginX, marginY]]) {
      await page.mouse.move(x, y);
      await page.mouse.down({ button });
      await h.pump(2);
      await page.mouse.up({ button });
      await h.pump(1);
      assert.equal((await page.evaluate(() => globalThis.s14V02App.miniSnap())).popup, 0,
        `production host: ${button} press at (${Math.round(x)},${Math.round(y)}) must be dropped`);
    }
  }

  // Left click in-frame dismisses popup 0
  await page.mouse.move(inFrameX, inFrameY);
  await page.mouse.down({ button: 'left' });
  await h.pump(2);
  await page.mouse.up({ button: 'left' });
  await h.pump(1);
  const activeSnap = await page.evaluate(() => globalThis.s14V02App.miniSnap());
  assert.equal(activeSnap.popup, -1);

  // Right and middle clicks on movable puzzle tile cell (7) must NOT move tile
  const tile7Box = await page.locator('#panel-minigame button.mg-cell').nth(7).boundingBox();
  assert.ok(tile7Box && tile7Box.width > 0);
  const initialBoard = [6, 0, 5, 1, 4, 2, 3, 7, 99];
  for (const button of ['right', 'middle']) {
    await page.mouse.move(tile7Box.x + tile7Box.width / 2, tile7Box.y + tile7Box.height / 2);
    await page.mouse.down({ button });
    await h.pump(2);
    await page.mouse.up({ button });
    await h.pump(1);
    assert.deepEqual((await page.evaluate(() => globalThis.s14V02App.miniSnap())).board, initialBoard,
      `production host: ${button} press on puzzle tile must be dropped`);
  }

  // Left click moves tile 7
  await page.mouse.move(tile7Box.x + tile7Box.width / 2, tile7Box.y + tile7Box.height / 2);
  await page.mouse.down({ button: 'left' });
  await h.pump(2);
  await page.mouse.up({ button: 'left' });
  await h.pump(1);
  assert.deepEqual((await page.evaluate(() => globalThis.s14V02App.miniSnap())).board, [6, 0, 5, 1, 4, 2, 3, 99, 7]);
  assert.deepEqual(h.errors, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s06-v02-native-layer-focus.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s06-v02-native-layer-focus", async () => {
// S06-V02: Pack-1 transparent native layers (acquisition popup, title,
// secondary menu, native menu, native choice, ranking, exit) must not paint a
// browser focus rectangle over the game artwork in any focus modality (tab,
// game, pointer, or no flag).
//
// Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
// - EventMgr_setEvtPopup 0x35d3c: constructs a 117x51 popup at logical
//   (61, 131); has no browser focus state or outline.
// - EventMgr_drawEvtPopup 0x362e4: 0x36320..0x3633c fills black alpha 140;
//   0x36340..0x36360 draws the sole 1px border with RGB(100, 100, 100). The
//   original phone has no Tab key and draws no RGB(159, 208, 255) focus ring.
// - EventMgr_increaseItem 0x364e0: calls EventMgr_setEvtPopup(0, 0, item%100).
//
// Port rule:
// In Pack 1 (html[data-pack="1"]), no transparent native layer may draw a
// focus outline over the game image in any modality. Semantic focus and
// keyboard activation (Enter/Space) still work. Packs 2-6 keep their Tab-armed
// outline ring byte-for-byte. Host controls (.controls / .panel) are untouched.


const root = fileURLToPath(new URL('..', __TESTS_URL));
const executablePath = [process.env.ROP_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
  .find(path => path && existsSync(path));

test('S06-V02: pack-1 acquisition and native layers suppress focus outline in all modalities', async (t) => {
  assert.ok(executablePath, 'a Chromium executable is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(async () => { await browser.close(); });

  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  await page.route('http://s06-v02.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
<html lang="ko" data-pack="1">
<head>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
  <div class="frame-wrap">
    <div id="acquire-layer"></div>
    <div id="title-layer"><button id="btn-title" type="button">Title</button></div>
    <div id="secondary-menu-layer"><button id="btn-secondary" type="button">Secondary</button></div>
    <div id="native-menu-layer"><button id="btn-native-menu" type="button">Menu</button></div>
    <div id="native-choice-layer"><button id="btn-choice" type="button">Choice</button></div>
    <div id="native-ranking-layer"><button id="btn-ranking" type="button">Ranking</button></div>
    <div id="native-exit-layer"><button id="btn-exit" type="button">Exit</button></div>
  </div>
  <div class="controls"><button id="btn-ctrl" type="button">Control</button></div>
</body>
</html>`,
      });
    }
    const local = path.startsWith('/') ? path.slice(1) : path;
    try {
      const full = resolve(root, local);
      const mime = local.endsWith('.css') ? 'text/css' : 'text/javascript';
      return route.fulfill({ contentType: mime, body: readFileSync(full, 'utf8') });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });

  await page.goto('http://s06-v02.test/');

  // Mount production mountNativeAcquisitionLayer onto #acquire-layer
  await page.evaluate(async () => {
    const { mountNativeAcquisitionLayer } = await import('/src/packs/rop1/presentation/ui/native-acquisition.js');
    const container = globalThis.document.getElementById('acquire-layer');
    globalThis.acked = false;
    mountNativeAcquisitionLayer(globalThis.document, container, {
      kind: 'native-acquisition',
      name: '핀',
      common: '아이템 입수',
      frame: [61, 131, 117, 51],
    }, {
      onAck: () => { globalThis.acked = true; },
    });
  });

  // 1. Tab focus lands on the acquisition acknowledge control in Pack 1
  await page.keyboard.press('Tab');
  const acquireFocus = await page.evaluate(() => {
    const el = globalThis.document.activeElement;
    const cs = globalThis.getComputedStyle(el);
    return {
      action: el?.getAttribute('data-menu-action'),
      matchesFocusVisible: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(acquireFocus.action, 'acquire-ok', 'Tab lands on acquisition OK control');
  assert.equal(acquireFocus.matchesFocusVisible, true, 'control receives semantic keyboard focus');
  assert.equal(acquireFocus.outlineStyle, 'none', 'Pack 1 acquisition control must draw no focus outline');

  // 2. Keyboard activation: Enter activates the focused button
  await page.keyboard.press('Enter');
  const acked = await page.evaluate(() => globalThis.acked);
  assert.equal(acked, true, 'Enter key activates focused native acquisition control');

  // 3. All transparent native layers in Pack 1 draw no outline across modalities
  const nativeLayerIds = [
    'btn-title',
    'btn-secondary',
    'btn-native-menu',
    'btn-choice',
    'btn-ranking',
    'btn-exit',
  ];

  for (const modality of ['tab', 'game', 'pointer', null]) {
    await page.evaluate((mod) => {
      if (mod) {
        globalThis.document.documentElement.dataset.focusModality = mod;
      } else {
        delete globalThis.document.documentElement.dataset.focusModality;
      }
    }, modality);

    for (const btnId of nativeLayerIds) {
      await page.focus(`#${btnId}`);
      const st = await page.evaluate((id) => {
        const el = globalThis.document.getElementById(id);
        const cs = globalThis.getComputedStyle(el);
        return {
          id,
          outlineStyle: cs.outlineStyle,
        };
      }, btnId);
      assert.equal(st.outlineStyle, 'none', `Pack 1 ${btnId} outlineStyle must be none in modality ${String(modality)}`);
    }
  }

  // 4. Pack 2 retains the Tab-armed focus ring byte-for-byte
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-pack', '2');
    globalThis.document.documentElement.dataset.focusModality = 'tab';
  });

  for (const btnId of nativeLayerIds) {
    await page.focus(`#${btnId}`);
    const st = await page.evaluate((id) => {
      const el = globalThis.document.getElementById(id);
      const cs = globalThis.getComputedStyle(el);
      return {
        id,
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
      };
    }, btnId);
    assert.equal(st.outlineStyle, 'solid', `Pack 2 ${btnId} must retain solid focus outline in Tab modality`);
    assert.equal(st.outlineWidth, '2px', `Pack 2 ${btnId} must retain 2px outline width in Tab modality`);
  }

  // 5. Host controls are untouched: keep visible accent ring on Tab focus in inspect mode
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-inspect', '1');
  });
  await page.focus('#btn-exit');
  await page.keyboard.press('Tab');
  const ctrlFocus = await page.evaluate(() => {
    const el = globalThis.document.activeElement;
    const cs = globalThis.getComputedStyle(el);
    return {
      id: el?.id,
      matches: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(ctrlFocus.id, 'btn-ctrl', 'Tab moves from native layers to host controls');
  assert.equal(ctrlFocus.matches, true, 'Host control matches :focus-visible on Tab');
  assert.equal(ctrlFocus.outlineStyle, 'solid', 'Host control keeps solid focus outline');
  assert.equal(ctrlFocus.outlineWidth, '2px', 'Host control keeps 2px focus outline');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-display-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-display-projection", async () => {
// FixedRenderGeometry constructor DEX0x3c662..0x3c692 and touchX/Y
// 0x3c516..0x3c594 round each float operation, truncate, then clamp.
// OptionMenu_checkTouchPoint0x5a85c..0x5a8b0 uses the inclusive zone
// x67..177,y118..133 through MainFrame_isPointInZone0x4db3c.
test('S08-R3-03 APK float projection excludes x66 and accepts the adjacent x67 options point', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s08-menu-projection-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.cases.map(row => row.point),
    [[66, 118], [67, 118], [0, 0], [239, 399], [109, 391], [66, 118]]);
  assert.deepEqual(native.optionsKeys, [[], [-4]]);
  for (const row of native.cases) for (const dpr of [1, 1.25, 2]) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    const rect = { left: 17.25, top: 8.5, width: row.width / dpr, height: row.height / dpr };
    const event = { clientX: rect.left + row.physical[0] / dpr, clientY: rect.top + row.physical[1] / dpr };
    // Approved ROP1-B87: the APK's float32 chain lands on (109,391) at
    // 288x600; the port's double input keeps the exact x=110 boundary.
    // S22-01: the shared margin is the truncated integer 59, so y is 392.
    // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so
    // physical 191.9000064 projects to x67 from the shared origin.
    const shared = row.width === 640 && row.height === 960 && row.point[0] === 66
      ? { x: 67, y: row.point[1] } : null;
    const want = row.point[0] === 109 && row.point[1] === 391
      ? { x: 110, y: 392 } : shared ?? { x: row.point[0], y: row.point[1] };
    assert.deepEqual(rop1DisplayPoint(event, geometry, rect, dpr), want);
  }
});

test('S08-R3-03 production secondary mounts inject the live eventLogicalPoint adapter for pack1 only', () => {
  const previousDocument = globalThis.document;
  try {
    for (const pack of [1, 2]) for (const kind of ['options', 'quit', 'help']) {
      const { doc, layer } = menuDocument();
      globalThis.document = doc;
      const owner = createMenuOwner(`s08-${pack}-${kind}`);
      const leaf = kind === 'options'
        ? createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' })
        : kind === 'quit' ? createQuitMenu({})
          : createHelpMenu({ phase: 'ingame', renderCached: true });
      const canvas = {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 576, height: 960 }),
        rop1DisplayPoint: () => ({ x: 66, y: 118 }),
      };
      const c = createRop1HostContext({ GAME_PACK: { id: pack }, doc, dom: { canvas } });
      c.state.assets.catalogs = { rtgm: { entries: [0, 1, 2, 3].map(id => ({ id, text: `row ${id}` })) } };
      c.state.secondary.secondary = { kind, phase: 'ingame', leaf, owner, detail: null,
        renderPoint: null, returnTo: { type: 'overview' }, rows: null, ids: null };
      c.state.secondary.secondaryLayer = layer;
      c.state.secondary.secondaryMount = null;
      c.state.secondary.secondaryMountSig = null;
      const calls = [];
      const realPoint = c.api.eventLogicalPoint;
      c.api.eventLogicalPoint = event => { calls.push(event); return realPoint(event); };
      c.syncSecondaryLayer();
      const wrap = layer.children[0];
      assert.ok(wrap, `${kind}/${pack} production mount`);
      const down = (extra = {}) => {
        const event = { pointerType: 'touch', pointerId: 1, button: 0, clientX: 1, clientY: 1,
          detail: 1, preventDefault() {}, stopPropagation() {}, ...extra };
        wrap.fire('pointerdown', event);
        return event;
      };
      if (pack !== 1) {
        down();
        assert.equal(calls.length, 0, `${kind}/${pack} mount supplies no host adapter`);
        assert.equal(c.state.secondary.secondary.renderPoint, null, `${kind}/${pack} DOWN stays unprojected`);
        disposeRop1HostContext(c);
        continue;
      }
      down();
      assert.equal(calls.length, 1, `${kind} DOWN resolves the production adapter`);
      assert.deepEqual({ ...c.state.secondary.secondary.renderPoint }, { x: 66, y: 118 });
      canvas.rop1DisplayPoint = () => ({ x: 67, y: 118 });
      c.state.secondary.secondary.renderPoint = null;
      down();
      assert.deepEqual({ ...c.state.secondary.secondary.renderPoint }, { x: 67, y: 118 },
        'adapter is read on DOWN, not captured at mount');
      c.state.secondary.secondary.renderPoint = null;
      down({ rop1GuestPoint: { x: 62, y: 129 } });
      assert.deepEqual({ ...c.state.secondary.secondary.renderPoint }, { x: 62, y: 129 },
        'reuse the host capture projection');
      disposeRop1HostContext(c);
    }
  } finally {
    globalThis.document = previousDocument;
  }
});

test('S08-R3-03 real letterboxed DOM DOWN uses the canvas projection in all five mounts', async () => {
  await inputBrowser(async (page, errors) => {
    await page.setViewportSize({ width: 640, height: 960 });
    await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
    const rows = await page.evaluate(async () => {
      const menus = await import('/src/packs/rop1/presentation/ui/native-secondary-menu.js');
      const acquisition = await import('/src/packs/rop1/presentation/ui/native-acquisition.js');
      const notebook = await import('/src/packs/rop1/presentation/ui/native-menu.js');
      const { eventLogicalPoint } = await import('/src/packs/rop1/adapters/world-input.js');
      const canvas = globalThis.document.getElementById('game');
      const source = { ports: { gamePack: { id: 1 } }, dom: { canvas } };
      const result = [];
      for (const kind of ['options', 'quit', 'help', 'acquisition', 'overview']) {
        // S22-01 review: fused bridge drawX at 640x960 is 31, so the x67
        // edge is at clientX 191.8; 191.7 stays x66 and 191.9000064 is x67.
        for (const clientX of [191.7, 191.9000064]) {
          const el = globalThis.document.createElement('div');
          Object.assign(el.style, { position: 'absolute', inset: '0' });
          canvas.parentElement.append(el);
          const points = [], keys = [];
          let activations = 0;
          const options = menus.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' });
          const actions = { nativePointerPress: true, pressOnPointerDown: true,
            pointForEvent: event => eventLogicalPoint(event, source),
            onTouch: (x, y) => points.push({ x, y }),
            onPointDown: point => { points.push(point); return true; },
            onAck: () => { activations++; }, onKey: key => keys.push(key),
          };
          let mounted;
          if (kind === 'options') mounted = menus.mountOptionsMenu(globalThis.document, el, options, actions);
          else if (kind === 'quit') mounted = menus.mountQuitMenu(globalThis.document, el, menus.createQuitMenu({}), actions);
          else if (kind === 'help') mounted = menus.mountHelpMenu(globalThis.document, el,
            menus.createHelpMenu({ phase: 'ingame', renderCached: true }), actions);
          else if (kind === 'acquisition') mounted = acquisition.mountNativeAcquisitionLayer(globalThis.document, el,
            acquisition.describeAcquisitionDraw({ itemId: 13 }), actions);
          else {
            const menu = notebook.createNativeMenu(); menu.open(0);
            notebook.mountNativeMenuLayer(globalThis.document, el, menu.snapshot(), {}, null, actions);
          }
          const button = el.querySelector('button');
          const event = { clientX, clientY: 283.3000113, pointerId: 81, pointerType: 'touch',
            isPrimary: true, button: 0, detail: 1, bubbles: true, cancelable: true };
          button.dispatchEvent(new globalThis.PointerEvent('pointerdown', event));
          const pressed = points.map(point => ({ ...point }));
          button.dispatchEvent(new globalThis.PointerEvent('pointerup', event));
          button.dispatchEvent(new globalThis.MouseEvent('click', event));
          const afterClick = points.length;
          button.dispatchEvent(new globalThis.MouseEvent('click', { detail: 0, bubbles: true }));
          result.push({ kind, clientX, projected: canvas.rop1DisplayPoint(event), pressed, afterClick,
            volume: pressed.length ? menus.optionsTouch(options, pressed[0].x, pressed[0].y).state.values[0] : null,
            accessible: kind === 'acquisition' ? activations : kind === 'overview' ? keys.length : points.length - afterClick });
          mounted?.unmount();
          el.remove();
        }
      }
      return result;
    });
    for (const row of rows) {
      const point = { x: row.clientX < 191.8 ? 66 : 67, y: 118 };
      assert.deepEqual(row.projected, point);
      assert.deepEqual(row.pressed, [point], row.kind);
      assert.equal(row.volume, point.x === 66 ? 5 : 0, `${row.kind} Render hit result`);
      assert.equal(row.afterClick, 1, `${row.kind} compatibility click stays inert`);
      assert.equal(row.accessible, 1, `${row.kind} detail0 activation retained`);
    }
    assert.deepEqual(errors, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-mounted-menu-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-mounted-menu-projection", async () => {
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
    { cwd: resolve(__TESTS_DIR, '..'), env, encoding: 'utf8', timeout: 60000, windowsHide: true });
  assert.deepEqual(JSON.parse(result), cases);
});

test('S08-R3-03 production notebook mount supplies a live projector for all pack1 owners only', () => {
  const findButton = (node) => {
    for (const child of node.children ?? []) {
      if (child.tagName === 'BUTTON') return child;
      const nested = findButton(child);
      if (nested) return nested;
    }
    return null;
  };
  const previousDocument = globalThis.document;
  const wiring = [];
  try {
    for (const pack of [1, 2, 3, 4, 5, 6]) for (const owner of ['overview', 'slot', 'recipient']) {
      const { c, session, menu } = inventoryHost({ pack });
      session.gamePack = { ...session.gamePack, id: pack };
      const { doc, layer } = menuDocument();
      globalThis.document = doc;
      if (owner === 'overview') { menu.close(); menu.open(0); }
      if (owner === 'recipient') { c.transferDraft = { slot: 0 }; menu.syncExternal({ transferOpen: true }); }
      let livePoint = { x: 67, y: 125 };
      c.doc = doc;
      c.state.menu.nativeMenuLayer = layer;
      c.canvas = { getBoundingClientRect: () => layer.getBoundingClientRect(), rop1DisplayPoint: () => livePoint };
      const calls = [];
      const realPoint = c.api.eventLogicalPoint;
      c.api.eventLogicalPoint = event => { calls.push(event); return realPoint(event); };
      c.syncNativeMenuLayer();
      const button = findButton(layer);
      assert.ok(button, `${pack}/${owner} production mount`);
      const down = (extra = {}) => {
        const event = { pointerType: 'touch', pointerId: 81, button: 0, clientX: 194.3, clientY: 300.1,
          detail: 1, preventDefault() {}, stopPropagation() {}, ...extra };
        button.fire('pointerdown', event);
        return event;
      };
      const pending = () => owner === 'overview' ? c.state.menu.pendingOverviewMenuPoint
        : owner === 'slot' ? c.state.menu.pendingItemMenuPoint : c.state.menu.pendingCharSelPoint;
      const clearPending = () => {
        if (owner === 'overview') c.state.menu.pendingOverviewMenuPoint = null;
        else if (owner === 'slot') c.state.menu.pendingItemMenuPoint = null;
        else c.state.menu.pendingCharSelPoint = null;
      };
      if (pack !== 1) {
        down();
        assert.equal(calls.length, 0, `${pack}/${owner} mount supplies no host projector`);
        assert.equal(pending(), null, `${pack}/${owner} DOWN stays unprojected`);
        wiring.push({ pack, owner, adapter: false });
        disposeRop1HostContext(c);
        continue;
      }
      down();
      assert.equal(calls.length, 1, `${owner} DOWN resolves the production projector`);
      assert.deepEqual({ x: pending().x, y: pending().y }, livePoint);
      livePoint = { x: 68, y: 125 };
      clearPending();
      down();
      assert.deepEqual({ x: pending().x, y: pending().y }, livePoint, 'read the current adapter on DOWN');
      clearPending();
      const captured = { x: 62, y: 129 };
      down({ rop1GuestPoint: captured });
      assert.deepEqual({ x: pending().x, y: pending().y }, captured, 'reuse the host capture projection');
      wiring.push({ pack, owner, adapter: true });
      disposeRop1HostContext(c);
    }
  } finally {
    globalThis.document = previousDocument;
  }
  assert.deepEqual(wiring, [1, 2, 3, 4, 5, 6].flatMap(pack =>
    ['overview', 'slot', 'recipient'].map(owner => ({ pack, owner, adapter: pack === 1 }))));
});

// Only controlled menu setup/readback is installed through the Pack-1 host
// hook. syncNativeMenuLayer, its handlers, the installed display adapter and
// the scheduled menu Render are production code; this seam supplies no
// projector and no menu owner.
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
      const [{ GameSession }, { trackNativeNotebookColor }, { openTransferSlot }, { insertItem, setSwitchChar }]
        = await Promise.all([
          import('/src/packs/rop1/application/vm.js'),
          import('/src/packs/rop1/domain/native-notebook-color.js'),
          import('/src/packs/rop1/application/player-actions.js'),
          import('/src/platform/classic/state.js'),
        ]);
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
    await installRop1HostProbe(page, probeSource);
    await page.route('http://s08.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html' : path === '/styles.css' ? 'public/styles.css'
        : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) return route.fulfill({ status: 404, body: '' });
      try {
        const body = readFileSync(resolve(__TESTS_DIR, '..', local));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s10-selection-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s10-selection-release", async () => {
// Staged through the Pack-1 host hook only: a live CharSel owner, then the
// actual host's RAF, Render, input routing and DOM mounting run untouched.
// No inspect mode, fake clicks, substituted callbacks or scratch fixtures.
const probe = `
globalThis.s10 = {
  ready: () => !!catalogs && !!spritesJsonRaw && !!manifest,
  stage: async () => {
    const [{ insertItem, setSwitchChar }, { GameSession }, { openTransferSlot }] = await Promise.all([
      import('/src/platform/classic/state.js'), import('/src/packs/rop1/application/vm.js'), import('/src/packs/rop1/application/player-actions.js'),
    ]);
    request = gate.issue();
    closeTitleMenuSilent();
    closeNativeMenuSilent();
    closeSecondary();
    paintOwner.reset();
    halt = null; paused = false; screen = 'game'; hideFrameError();
    const room = mapsJsonRaw.maps[0];
    session = new GameSession({
      mapsJson: { maps: [{ ...room,
        conditions: { chunks: [{ id: 0, hex: '' }] },
        functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } }] },
      spritesJson: spritesJsonRaw, imageDimensions,
      characterData, gamePack: GAME_PACK,
    });
    session.enterMap(room.id); session.drainEffects();
    insertItem(session.game, 0);
    for (const row of [0, 2, 6, 9, 13, 15, 19, 23]) setSwitchChar(session.game, row, 1);
    lastSnap = session.snapshot();
    commitNativeMenuOpen(0, false, false);
    nativeMenu.confirm();
    openTransferSlot(session, 0); transferDraft = { slot: 0 };
    nativeMenu.syncExternal({ transferOpen: true });
    lastSnap = session.snapshot(); lastPanelSig = null;
    syncChrome(); requestMenuPaint(request);
  },
  state: () => ({ menu: nativeMenu.snapshot(), transfer: transferDraft,
    secondary: secondary?.kind ?? null, useData: [...session.game.useData],
    pending: pendingCharSelPoint,
    frameBusy: typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery.busy,
    error: halt?.message ?? null }),
  holdInputTurn() {
    const timer = frameLoop.nativeTimer;
    if (!timer || timer.busy || this.state().frameBusy) return false;
    this.heldTimer = timer; this.heldDeadline = timer.deadline;
    timer.deadline = Infinity;
    return true;
  },
  releaseInputTurn() {
    if (frameLoop.nativeTimer === this.heldTimer) this.heldTimer.deadline = this.heldDeadline;
    this.heldTimer = null;
  },
};
`;

async function openHost(browser) {
  const context = await browser.newContext({ viewport: { width: 480, height: 850 },
    hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await installRop1HostProbe(page, probe);
  await page.route('http://s10.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const local = path === '/' ? 'public/index.html'
      : path === '/styles.css' ? 'public/styles.css'
        : path.startsWith('/assets/') ? `public${path}`
          : /^\/src\/.*\.js$/.test(path) ? path.slice(1) : null;
    if (!local || local.includes('..')) return route.abort();
    const file = resolve(__TESTS_DIR, '..', local);
    if (!existsSync(file)) return route.abort();
    const contentType = path.endsWith('.js') ? 'text/javascript'
      : path.endsWith('.css') ? 'text/css' : path.endsWith('.json') ? 'application/json'
        : path.endsWith('.png') ? 'image/png' : path === '/' ? 'text/html' : 'application/octet-stream';
    const body = readFileSync(file);
    return route.fulfill({ contentType, body });
  });
  await page.goto('http://s10.test/?game=1');
  await page.waitForFunction(() => globalThis.s10?.ready());
  assert.equal(await page.locator('html').getAttribute('data-inspect'), '0');
  return { context, page, cdp: await context.newCDPSession(page) };
}

// CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 reopens ItemMenu(0), and
// CharMenu_checkTouchPoint 0x2f660 -> GMenuFrame_checkPointGameMenuIcon 0x3b2c8
// switches to the overview. Both successors install ElementPointXY 0x4df7c
// with NullPoint 0x4d97c on release: one gesture must never act twice.
test('S10-02 real held touch stays inert on remounted bag and overview successors', async t => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const [action, x, y] of [['cancel', 213, 383], ['tab', 20, 125]]) {
      await t.test(action, async () => {
        const { context, page, cdp } = await openHost(browser);
        try {
          await page.evaluate(() => globalThis.s10.stage());
          const selector = action === 'cancel' ? '[data-menu-action="cancel"]'
            : '[data-menu-action="tab"][data-tab="1"]';
          await page.locator(`#native-menu-layer ${selector}`).waitFor({ state: 'visible' });
          await page.evaluate(selector => {
            globalThis.oldControl = document.querySelector(`#native-menu-layer ${selector}`);
            globalThis.clicks = [];
            window.addEventListener('click', ev => globalThis.clicks.push({
              touch: ev.pointerType === 'touch', old: ev.target === globalThis.oldControl,
              action: ev.target.getAttribute('data-menu-action'),
            }), true);
          }, selector);
          const box = await page.locator('#native-menu-layer').boundingBox();
          const point = { x: box.x + x * box.width / 240, y: box.y + y * box.height / 400, id: 1 };
          // Choose an idle input turn atomically. Merely observing busy=false
          // races the next RAF while CDP transports the touch. Restore the
          // reservation immediately after the real press; all actual RAF,
          // Render, remount, click and release callbacks below still run.
          // Busy ingress is covered separately by the L11 FIFO test.
          await page.waitForFunction(() => globalThis.s10.holdInputTurn());
          try {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
          } finally {
            await page.evaluate(() => globalThis.s10.releaseInputTurn());
          }
          // Long enough to cross the old 500ms ghost-click window while
          // the scheduled real Render changes owner and remounts controls.
          await page.waitForTimeout(700);
          const during = await page.evaluate(() => globalThis.s10.state());
          assert.equal(during.transfer, null, 'press was consumed by scheduled Render before release');
          assert.equal(during.menu.leaf, action === 'cancel');
          assert.equal(during.menu.tab, action === 'cancel' ? 0 : 1);
          assert.equal(during.secondary, null);
          assert.deepEqual(during.useData, [0, 0, -1]);
          assert.equal(during.error, null);
          assert.equal(await page.evaluate(() => globalThis.oldControl.isConnected), false);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await page.waitForTimeout(150);
          const after = await page.evaluate(() => globalThis.s10.state());
          assert.equal(after.menu.leaf, action === 'cancel', 'release must preserve the successor owner');
          assert.equal(after.secondary, null, 'release must not confirm the new overview tab');
          assert.deepEqual(after.useData, during.useData);
          const clicks = await page.evaluate(() => globalThis.clicks);
          assert.ok(clicks.some(click => click.touch && !click.old && click.action === action),
            `Chromium delivered a compatibility click targeting the remounted successor: ${JSON.stringify(clicks)}`);
          // The next genuine gesture remains live (the swallowed click is
          // consumed once, with no duration-based lockout).
          await page.touchscreen.tap(point.x, point.y);
          await page.waitForTimeout(150);
          const next = await page.evaluate(() => globalThis.s10.state());
          if (action === 'cancel') assert.equal(next.menu.leaf, false);
          else assert.equal(next.secondary, 'char');
        } finally { await context.close(); }
      });
    }
  } finally { await browser.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
