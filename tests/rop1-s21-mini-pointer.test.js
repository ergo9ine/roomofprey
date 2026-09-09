import test from 'node:test';
import assert from 'node:assert/strict';
import { appBrowser } from './helpers/s21-app-browser.js';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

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
    const { createBusyFrame, installBusyFrameInput } = await import('/src/ui/busy-frame.js');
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
