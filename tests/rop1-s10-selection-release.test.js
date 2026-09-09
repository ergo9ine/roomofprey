import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

// Appended to the served app module only: stage a live CharSel owner, then
// let the actual host's RAF, Render, input routing and DOM mounting run.
// No inspect mode, fake clicks, substituted callbacks or scratch fixtures.
const probe = `
globalThis.s10 = {
  ready: () => !!catalogs && !!spritesJsonRaw && !!manifest,
  stage: async () => {
    const { insertItem, setSwitchChar } = await import('./game/state.js');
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
  await page.route('http://s10.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const local = path === '/' ? 'public/index.html'
      : path === '/styles.css' ? 'public/styles.css'
        : path.startsWith('/assets/') ? `public${path}`
          : /^\/src\/.*\.js$/.test(path) ? path.slice(1) : null;
    if (!local || local.includes('..')) return route.abort();
    const file = resolve(import.meta.dirname, '..', local);
    if (!existsSync(file)) return route.abort();
    const contentType = path.endsWith('.js') ? 'text/javascript'
      : path.endsWith('.css') ? 'text/css' : path.endsWith('.json') ? 'application/json'
        : path.endsWith('.png') ? 'image/png' : path === '/' ? 'text/html' : 'application/octet-stream';
    const body = path === '/src/app.js' ? readFileSync(file, 'utf8') + probe : readFileSync(file);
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
