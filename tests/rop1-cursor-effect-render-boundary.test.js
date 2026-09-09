// Synthetic room fixtures exercise actual app/VM/Renderer code, not APK parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
// Reuse only the existing test's fixture factory; all exercised functions
// remain extracted from current product files, not copied implementations.
const fixture = readFileSync(resolve(root, 'tests/rop1-world-touch-paint.test.js'), 'utf8');
const dependencies = { hitTestHudBottom, source, modules, noop, plain, vm, GameSession, extractHostFunctions,
  extractRoomHost, makeRoomHost, makeRecordingRenderer };
const make = Function(...Object.keys(dependencies),
  `${extractHostFunctions(fixture, ['make']).source}\nreturn make;`)(...Object.values(dependencies));

function room(eventHex = '300a') {
  const h = make();
  // Explicit unit-room script substitution before a new real VM is created.
  const map = structuredClone(h.session.mapsById.get(900));
  map.functions.chunks.find(x => x.id === 1).hex = eventHex;
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: modules.spritesJson,
    imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900); session.drainEffects();
  h.session = h.c.session = session;
  h.c.maps = session.mapsById;
  vm.runInContext(extractHostFunctions(source, ['roomFloorForMap', 'mapTitleText']).source, h.c);
  let dispatches = 0;
  const inspect = session.inspect.bind(session);
  session.inspect = id => { dispatches++; return inspect(id); };
  h.dispatches = () => dispatches;
  session.game.flashlight = true;
  session.touchMoveTo(89, 110); h.c.lastSnap = session.snapshot();
  h.c.confirmAt(h.c.lastSnap.cursor);
  return h;
}

async function ready(h) {
  for (let i = 0; i < 3; i++) await h.step();
  assert.equal(h.session.nativeCursorInput.confirmation.frame, 3);
  assert.equal(h.dispatches(), 0);
  h.rec.ops.length = 0;
}

test('completed cursor dispatch paints new opaque Flash after flashlight/cursor in the same Render', async () => {
  const h = room(); await ready(h); await h.step();
  assert.equal(h.dispatches(), 1);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  assert.deepEqual(h.rec.ops.filter(x => ['mask', 'cursor', 'effect'].includes(x.op)).map(x => x.op),
    ['mask', 'cursor', 'effect']);
  assert.ok(h.rec.ops.some(x => x.op === 'fillRect' && x.color === '#000' && x.args[2] === 230 && x.args[3] === 206));
  assert.equal(h.session.wait, 'mapEffect');
});

for (const [name, hex, read, initial] of [
  ['effect sprite', '0f0000', h => h.session.snapshot().effectSprite.counter, 0],
  ['title', '1c', h => h.session.snapshot().titleCounter, 23],
]) test(`cursor-born ${name} is not rendered or advanced by a second EventMgr Render`, async () => {
  const h = room(hex); await ready(h); await h.step();
  assert.equal(h.dispatches(), 1); assert.equal(read(h), initial);
  await h.render(); assert.equal(read(h), name === 'title' ? initial - 1 : initial + 1);
});

test('decode rejection before the cursor preserves its receipt and performs no dispatch', async () => {
  const h = room(); await ready(h);
  const original = h.c.renderer.resolveSceneAssets;
  h.c.renderer.resolveSceneAssets = async () => { throw new Error('decode failed'); };
  await assert.rejects(h.render(), /decode failed/);
  assert.equal(h.dispatches(), 0);
  assert.equal(h.session.nativeCursorInput.confirmation.frame, 3);
  h.c.renderer.resolveSceneAssets = original;
});

for (const stale of ['renderer', 'request', 'session', 'map']) {
  test(`late ${stale} replacement before paint cannot dispatch the old cursor`, async () => {
    const h = room(); await ready(h);
    const original = h.c.renderer.resolveSceneAssets.bind(h.c.renderer);
    let release, entered;
    const started = new Promise(resolve => { entered = resolve; });
    h.c.renderer.resolveSceneAssets = async state => {
      const resolved = await original(state); entered();
      await new Promise(resolve => { release = resolve; }); return resolved;
    };
    const promise = h.render(); await started;
    if (stale === 'renderer') h.c.renderer.invalidate();
    if (stale === 'request') h.c.request++;
    if (stale === 'session') h.c.session = make().session;
    if (stale === 'map') h.session.loadMap(900);
    release(); await promise;
    assert.equal(h.dispatches(), 0);
  });
}

test('a post-cursor suffix paint failure cannot replay an already dispatched action', async () => {
  const h = room(); await ready(h);
  const original = h.c.renderer.paintMapEffect;
  h.c.renderer.paintMapEffect = () => { throw new Error('late suffix failed'); };
  await assert.rejects(h.render(), /late suffix failed/);
  await assert.rejects(h.flush(), /late suffix failed/); // clear the fixture's queued rejected paint
  assert.equal(h.dispatches(), 1);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  h.c.renderer.paintMapEffect = original;
  await h.render(); assert.equal(h.dispatches(), 1);
});

test('renderer default/other-pack ordering ignores the native callback option', async () => {
  const h = room(); await ready(h);
  const scene = h.c.buildSceneState(h.session.snapshot());
  scene.map.nativeCursorBoundary = false;
  scene.map.mapEffect = { kind: 'flash', counter: 10, mode: 0 };
  scene.map.nativeCursorPaint = () => { throw new Error('Pack1-only callback'); };
  await h.c.renderer.render(scene);
  assert.deepEqual(h.rec.ops.filter(x => ['mask', 'cursor', 'effect'].includes(x.op)).map(x => x.op),
    ['effect', 'mask', 'cursor']);
  assert.equal(h.dispatches(), 0);
});

for (const mode of ['painted', 'failed', 'reopened']) test(`menu continuation/cleanup preserves ${mode} owner`, async () => {
  const h = room(); await ready(h);
  let open = true, epoch = 1;
  const order = [];
  const prepared = { epoch, rev: 0, acquireGen: 0, acquireHead: null, secondary: null,
    ops: { draws: [] }, assets: {}, texts: {} };
  Object.assign(h.c, {
    nativeMenu: { isOpen: () => open, snapshot: () => ({ open, epoch, rev: 0 }),
      close: () => { order.push('close'); open = false; epoch++; } },
    pendingRoomTimerResume: null, menuAcquireGen: 0, menuAcquireQueue: [],
    menuPaintIdentity: { seq: 0 }, closeSecondary: noop, clearMenuDrafts: noop,
    ensureNativeMenuLayer: () => null, stampMenuPaintIdentity: noop,
    beginOverviewMenuRender: () => true,
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    commitSecondaryRenderPoint: noop,
    preflightMenuComposition: async () => ({ status: 'ready', prepared }),
    // Static menu art is a trace fixture; ownership validation and the
    // room/cursor renderer, coordinator, commit and close are real code.
    paintNativeMenu: () => { order.push('menu-overlay');
      if (mode === 'failed') throw new Error('overlay failed'); },
    notify: noop,
  });
  vm.runInContext(extractHostFunctions(source,
    ['composeMenuFrame', 'commitMenuComposition', 'closeNativeMenuSilent']).source, h.c);
  if (mode === 'reopened') {
    const coordinator = h.c.composeMenuFrame;
    h.c.composeMenuFrame = args => coordinator({ ...args, renderRoom: async () => {
      const result = await args.renderRoom(); epoch++; return result;
    } });
  }
  await h.render();
  assert.deepEqual(order, mode === 'reopened' ? [] : ['menu-overlay', 'close']);
  assert.equal(h.dispatches(), 1);
  assert.equal(open, mode === 'reopened');
  assert.equal(h.c.menuPaintIdentity.seq, mode === 'painted' ? 1 : 0);
  assert.equal(h.session.snapshot().mapEffect.counter, 10);
  await h.render(); assert.equal(h.dispatches(), 1);
});
