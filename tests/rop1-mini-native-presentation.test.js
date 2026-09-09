// Actual mounted mini views and software Canvas pixels. This checks product
// presentation ownership, not an Android/browser or original-game certificate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { native565RasterCanvas } from '../src/render/native-presentation.js';

const root = resolve(import.meta.dirname, '..');
const modules = await loadMiniExitModules(root);
const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, 240, 400).data;

function assertNativeDisplay(visible) {
  const raster = native565RasterCanvas(visible);
  assert.notEqual(raster, visible, 'input canvas keeps a separate raw raster');
  const raw = pixels(raster), displayed = pixels(visible);
  let changed = 0;
  for (let i = 0; i < raw.length; i += 4) {
    const word = ((raw[i] >> 3) << 11) | ((raw[i + 1] >> 2) << 5) | (raw[i + 2] >> 3);
    const expected = [Math.round((word >>> 11) * 255 / 31),
      Math.round(((word >>> 5) & 63) * 255 / 63), Math.round((word & 31) * 255 / 31), 255];
    for (let c = 0; c < 4; c++) assert.equal(displayed[i + c], expected[c], `pixel${i / 4} channel${c}`);
    if (raw.subarray(i, i + 3).some((v, c) => v !== displayed[i + c])) changed++;
  }
  return changed;
}

async function fixture(t, { id, enabled = true, timer = null, ready, observer } = {}) {
  const env = createRasterMiniEnvironment(root), container = new env.support.El('div');
  const pending = new Map(); let sequence = 0, armed = false, handle;
  const stripRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');
  const loader = new modules.renderer.Renderer(env.raster.createCanvas(240, 400));
  const strip = await loader.loadImage(stripRecord.src, stripRecord.format);
  const session = new modules.mini.MiniGameSession({ id });
  const assets = {
    font: modules.bitmapFont,
    frame: () => 1,
    groupChildren: name => modules.assets.groupChildren(modules.manifest, name).map(x => ({ url: x.src, format: x.format })),
    sprite: name => modules.sprites.get(name),
    timerStrip: strip,
    timerStripReady: ready,
  };
  handle = modules.miniView.mountMiniGame(container, {
    session, assets, nativeRgb565Presentation: enabled,
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1,
    now: () => 566125,
    scheduler: { requestFrame: fn => { const n = ++sequence; pending.set(n, fn); return n; }, cancelFrame: n => pending.delete(n) },
    timerRemainingMs: () => timer,
    onTimerPaint: receipt => armed ? observer?.(receipt, handle) : undefined,
  });
  t.after(() => { handle.destroy(); assert.equal(pending.size, 0); env.restore(); });
  return { env, handle, session, container, strip, arm() { armed = true; } };
}

test('all seven mounted families present every pixel with no timer and retain raw input surfaces', async t => {
  for (let id = 0; id <= 6; id++) await t.test(`ID${id}`, async t => {
    const f = await fixture(t, { id });
    await f.env.raster.settle();
    const visible = f.handle.currentCanvas(), state = f.session.snapshot();
    assert.equal(visible.width, 240); assert.equal(visible.height, 400);
    assert.ok(assertNativeDisplay(visible) > 0, 'the actual picture has nontrivial565 display colors');
    const rawBefore = Buffer.from(pixels(native565RasterCanvas(visible)));
    f.handle.controller.sync();
    assert.equal(f.handle.currentCanvas(), visible, 'DOM/input/exit identity stays visible');
    assert.deepEqual(f.session.snapshot(), state, 'presentation does not process game input');
    assert.ok(assertNativeDisplay(visible) > 0);
    assert.equal(Buffer.compare(rawBefore, Buffer.from(pixels(native565RasterCanvas(visible)))), 0,
      'display conversion never feeds back into working pixels');
  });
});

test('timer receipt sees the completed visible frame before synchronous owner teardown', async t => {
  for (const id of [0, 6]) await t.test(`ID${id}`, async t => {
    let receipts = 0;
    const f = await fixture(t, { id, timer: 0, observer(receipt, handle) {
      receipts++;
      assert.equal(receipt.canvas, handle.currentCanvas());
      assert.equal(receipt.stripReady, true);
      assertNativeDisplay(receipt.canvas);
      handle.destroy();
      return true;
    } });
    await f.env.raster.settle();
    const visible = f.handle.currentCanvas(), ctx = visible.getContext('2d'), events = [];
    const put = ctx.putImageData.bind(ctx);
    ctx.putImageData = (...args) => { events.push('present'); return put(...args); };
    f.arm(); f.handle.controller.sync();
    assert.equal(receipts, 1);
    assert.deepEqual(events, ['present'], 'one final present precedes callback destruction');
    const retained = Buffer.from(pixels(visible));
    f.handle.controller.sync(); await f.env.raster.settle();
    assert.equal(Buffer.compare(retained, Buffer.from(pixels(visible))), 0);
    assert.deepEqual(events, ['present'], 'destroyed owner cannot present again');
  });
});

test('destroy before family art resolves suppresses late display and timer receipt', async t => {
  let release; const ready = new Promise(resolve => { release = resolve; });
  let receipts = 0;
  const f = await fixture(t, { id: 0, timer: 0, ready, observer() { receipts++; } });
  f.arm(); await f.env.raster.settle();
  const visible = f.handle.currentCanvas(), before = Buffer.from(pixels(visible));
  f.handle.destroy(); release(); await f.env.raster.settle();
  assert.equal(receipts, 0);
  assert.equal(Buffer.compare(before, Buffer.from(pixels(visible))), 0);
});

test('explicitly disabled presentation keeps the prior family canvas and pixels', async t => {
  const f = await fixture(t, { id: 3, enabled: false });
  await f.env.raster.settle();
  const visible = f.handle.currentCanvas();
  assert.equal(native565RasterCanvas(visible), visible);
  const before = Buffer.from(pixels(visible));
  f.handle.controller.sync();
  assert.equal(Buffer.compare(before, Buffer.from(pixels(visible))), 0);
});
