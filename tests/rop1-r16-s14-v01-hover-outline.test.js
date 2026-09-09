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

import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { appBrowser } from './helpers/s21-app-browser.js';

const root = fileURLToPath(new URL('../', import.meta.url));

const shellHtml = `<!doctype html><html lang="ko" data-pack="1"><head><meta charset="utf-8">
<link rel="stylesheet" href="/styles.css"></head>
<body><main class="stage"><div class="frame-wrap" style="width:240px;height:400px">
<canvas id="game" width="240" height="400" hidden></canvas>
<section id="panel-minigame" class="panel"></section>
</div></main>
<script type="module">
import { mountMiniGame } from '/src/minigames/view.js';
import { MiniGameSession } from '/src/minigames/session.js';
import { loadManifest, groupChildren } from '/src/resources/assets.js';
import { createBitmapFont } from '/src/render/font.js';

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

test('S14-V01: production app.js Pack-1 minigame mount paints no hover outline on cells or ghost controls', async t => {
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
