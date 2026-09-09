import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appBrowser } from './helpers/s21-app-browser.js';

// MainFrame_setTouchPoint 0x4df0c..0x4df38 retains the first positive-X
// point, including across NullPoint UP (0x4d97c). Menu_ProcessTouchMenuList
// 0x51c64..0x51d20 selects rows 1 and 4 for these two distinct guest points.
const env = { ...process.env };
delete env.PYTHONPATH;
const original = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/l11-native.py'], {
  cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 30000,
});
assert.equal(original.status, 0, original.stderr || original.error?.message);
const native = JSON.parse(original.stdout);

test('L11: original PointXY keeps the first positive point across replacement and release', () => {
  assert.deepEqual(native.dex_calls, [
    { name: 'touchX', registers: [2, 15, 6] },
    { name: 'touchY', registers: [2, 13, 15] },
    { name: 'queueTouch', registers: [0, 8, 6, 13, 14] },
  ]);
  assert.deepEqual(native.points, [[120, 150], [239, 270]]);
  assert.deepEqual(native.rows, [1, 4]);
  assert.deepEqual(native.first, [120, 150]);
  assert.deepEqual(native.latched, native.first);
  assert.deepEqual(native.released, native.first);
});

const titleProbe = `
window.l11Geometry = {
  setup() {
    closeTitleMenuSilent();
    screen = 'title'; paused = false; halt = null;
    titleMenu = createNativeTitleMenu({ deferMainMenuTouch: true });
    titleMenu.skipTitleGate(); titleMenu.completeTitleDismiss();
    syncChrome(); syncTitleLayer();
    // Keep the production frame admission/finish path; only hold its paint.
    paintTitleMenuOverlay = () => new Promise(resolve => { this.releasePaint = resolve; });
    frameLoop.nativeTimer = { period: 50, deadline: 0, epoch: 0, busy: false };
  },
  begin() { frameLoop(performance.now() + 60); },
  state: () => ({ busy: pack1FrameDelivery.busy, selected: titleMenu.paintState.mainSelected }),
};`;

// GameSurface.onTouchEvent invokes FixedRenderGeometry.touchX at DEX
// 0x3c992 and touchY at 0x3c9aa, storing integer results in v6/v13 BEFORE
// queueTouch at 0x3c9d0 captures them. GL delivery cannot remap on resize.
test('INT-11: a physically hit-tested title DOWN keeps arrival guest XY while its frame awaits paint', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: titleProbe });
  t.after(() => h.releaseBoot());
  const page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.l11Geometry.setup());
  const box = await page.locator('#game').boundingBox();
  assert.ok(box?.width > 0);
  const point = { x: box.x + box.width * 120 / 240, y: box.y + box.height * 150 / 400 };
  const hit = await page.evaluate(p => {
    const target = document.elementFromPoint(p.x, p.y);
    return { title: !!target?.closest('#title-layer'), id: target?.id, className: target?.className,
      layer: document.getElementById('title-layer')?.getBoundingClientRect().toJSON() };
  }, point);
  assert.equal(hit.title, true, JSON.stringify({ point, hit }));
  await page.evaluate(() => window.l11Geometry.begin());
  assert.equal(await page.evaluate(() => window.l11Geometry.state().busy), true);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), 0);
  await page.setViewportSize({ width: 480, height: 500 });
  await page.evaluate(() => window.l11Geometry.releasePaint('painted'));
  await page.waitForFunction(() => !window.l11Geometry.state().busy, undefined, { polling: 10 });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), native.rows[0]);
  await page.mouse.up();
  assert.deepEqual(h.errors, []);
});

// The canvas transport shares DEX 0x3c992/0x3c9aa/0x3c9d0 with the DOM
// mirror above. PointXY's NullPoint UP (0x4d97c) cannot erase that DOWN.
test('L11-N01: queued canvas DOWN/UP retains its guest point through resize', async t => {
  const h = await appBrowser(t, { holdBoot: true, extraProbe: titleProbe });
  t.after(() => h.releaseBoot());
  const page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { window.l11Geometry.setup(); window.l11Geometry.begin(); });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().busy), true);
  await page.evaluate(() => {
    const canvas = document.getElementById('game'), rect = canvas.getBoundingClientRect();
    for (const type of ['pointerdown', 'pointerup']) canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', isPrimary: true,
      button: 0, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height * 150 / 400,
    }));
  });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), 0);
  await page.setViewportSize({ width: 480, height: 500 });
  await page.evaluate(() => window.l11Geometry.releasePaint('painted'));
  await page.waitForFunction(() => !window.l11Geometry.state().busy, undefined, { polling: 10 });
  assert.equal(await page.evaluate(() => window.l11Geometry.state().selected), native.rows[0]);
  assert.deepEqual(h.errors, []);
});

const miniProbe = `
window.l11Mini = {
  delivered: [],
  reserve(id) {
    closeTitleMenuSilent(); enterGameChrome();
    session = new GameSession({
      mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '13' + id.toString(16).padStart(2, '0') }] },
        strings: { entries: [] } }] },
      spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: GAME_PACK,
    });
    session.loadMap(0); session.drainEffects(); session.tick();
    lastSnap = session.snapshot(); processEffects(session.drainEffects(), request);
    frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
  },
  observe(id) {
    const name = id === 0 ? 'queueNativeWallPoint' : 'queueNativePuzzlePoint';
    const deliver = mg.controller[name].bind(mg.controller);
    mg.controller[name] = point => { this.delivered.push({ ...point }); return deliver(point); };
  },
  state: () => ({ busy: pack1FrameDelivery.busy, ready: mg?.controller.ready,
    popup: mg?.session.snapshot().popup, halt: !!halt }),
};`;

// Both native in-game canvas owners receive the same queueTouch integer
// parameters before MiniGame's first resource-dependent Render. Their
// MainFrame_setTouchPoint 0x4df0c latch must not see resized screen XY.
for (const id of [0, 2]) test(`L11-N01: mini${id} receives arrival guest XY after a resized loader8 paint`, async t => {
  const h = await appBrowser(t, { extraProbe: miniProbe }), page = h.page;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => window.s21App.snapshot().screen === 'splash', undefined, { polling: 10 }).catch(async error => {
    t.diagnostic(JSON.stringify({ state: await page.evaluate(() => window.s21App.snapshot()), errors: h.errors }));
    throw error;
  });
  for (let i = 0; i < 400 && await page.evaluate(() => window.s21App.snapshot().screen === 'splash'); i++) {
    await h.pump(1);
  }
  assert.equal(await page.evaluate(() => window.s21App.snapshot().screen), 'title');
  let release;
  const images = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  let held = 0;
  await page.route('**/assets/images/**', async route => {
    held++; await images; await route.fallback();
  });
  await page.evaluate(id => { window.l11Mini.reserve(id); window.s21App.pump(); }, id);
  await page.waitForFunction(() => window.l11Mini.state().busy && window.l11Mini.state().ready === false,
    undefined, { polling: 10 });
  await page.evaluate(id => window.l11Mini.observe(id), id);
  assert.equal(await page.locator('#panel-minigame').isHidden(), true);
  const canvas = page.locator('canvas#game');
  const box = await canvas.boundingBox();
  assert.ok(box?.width > 0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 150 / 400);
  await page.mouse.down();
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => window.l11Mini.delivered), []);
  await page.setViewportSize({ width: 480, height: 500 });
  release();
  await page.waitForFunction(() => !window.l11Mini.state().busy && window.l11Mini.state().ready,
    undefined, { polling: 10 });
  assert.equal(await page.locator('#panel-minigame').isHidden(), false);
  assert.ok(held > 0, 'the admitted loader8 frame awaited shipped art');
  assert.deepEqual(await page.evaluate(() => window.l11Mini.delivered), [{ x: 120, y: 150 }]);
  assert.equal(await page.evaluate(() => window.l11Mini.state().halt), false);
  assert.deepEqual(h.errors, []);
});
