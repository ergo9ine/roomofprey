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

import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));

const miniShell = `<!doctype html><html lang="ko" data-pack="1"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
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
