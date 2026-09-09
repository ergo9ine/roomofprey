// Controlled actual app build/paint ownership regression; no game replay.
// Native EventMgr_drawMap (0x37884) skips drawMap when _screenAlpha == 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const plain = value => JSON.parse(JSON.stringify(value));
const noop = () => {};

function fixture(pack = 1) {
  const { ctx: c, session } = makeRoomHost(extractRoomHost(source), modules, 176, 206);
  const snap = session.snapshot();
  c.maps.get(snap.mapId).sprites = [{ resourceId: 33, x: 132, y: 32, eventId: 7 }];
  Object.assign(c, { GAME_PACK: { id: pack }, quickSaveState: null, request: 1,
    lastSnap: { ...snap, status: 'waiting', alpha: 0, wait: 'fade', queue: [{ id: 17, pc: 17 }],
      cursor: { ...snap.cursor, visible: false }, spriteMotions: { 0: 1 },
      fade: { kind: 1, alpha: 0, step: 0, phase: 'settle' } },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    menuRepaintWanted: null, pendingActions: [], nativeCursorPaintReceipt: () => null,
    syncChoiceOwner: () => null, syncChrome: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: error => { throw error; }, portraits: { step: noop },
  });
  // The owner snapshot and final renderer receipt are explicit boundaries;
  // actual buildSceneState, placed planning, and renderGame commit execute.
  session.nativeCursorInput = null;
  session.gamePack = { id: pack };
  session.snapshot = () => c.lastSnap;
  session.didRender = noop;
  let busy = false;
  const paints = [];
  c.paintOwner = { busy: () => busy, begin: () => { busy = true; return true; },
    isOwner: token => busy && token === 1, finish: () => { busy = false; } };
  c.renderer = { async render(scene) { paints.push(scene); return { status: 'painted' }; }, present() {} };
  vm.runInContext(extractHostFunctions(source, ['createPlacedSpriteTracker', 'renderGame']).source, c);
  c.placedSprites = c.createPlacedSpriteTracker();
  return { c, paints, async paint(alpha) { c.lastSnap.alpha = alpha; await c.renderGame(1); return paints.at(-1); } };
}

test('actual Pack1 alpha-zero scene omits the entire map and all placed advances', async () => {
  const h = fixture();
  h.c.placedSprites.commit(33, 13);
  for (let i = 0; i < 16; i++) {
    const scene = await h.paint(0);
    assert.equal(scene.map, null);
    assert.deepEqual(plain(scene.placedAdvances), []);
    assert.equal(h.c.placedSprites.storedFor(33), 14, 'hidden paints cannot change phase');
    assert.equal(scene.overlay.opacity, 1, 'the event overlay still paints');
  }
  const first = await h.paint(1);
  assert.deepEqual(plain(first.placedAdvances), [{ resourceId: 33, rendered: 14 }]);
  assert.deepEqual(plain(first.map.sprites[0].parts), [], 'frame14 is a real empty native frame');
  assert.equal(h.c.placedSprites.storedFor(33), 15);
  const next = await h.paint(255);
  assert.deepEqual(plain(next.placedAdvances), [{ resourceId: 33, rendered: 0 }]);
  assert.equal(next.map.sprites[0].parts[0].image, 3);
});

test('actual Pack1 nonzero/sentinel alpha keeps ordinary placed draw-and-commit', async () => {
  const h = fixture();
  for (const [index, alpha] of [-1, 1, 13, 31, 58, 98, 158, 218, 255].entries()) {
    const scene = await h.paint(alpha);
    assert.ok(scene.map);
    assert.deepEqual(plain(scene.placedAdvances), [{ resourceId: 33, rendered: index }]);
    assert.equal(h.c.placedSprites.storedFor(33), index + 1);
  }
});

test('other packs retain their existing alpha-zero scene planning and phase', async () => {
  const h = fixture(2);
  const scene = await h.paint(0);
  assert.ok(scene.map);
  assert.deepEqual(plain(scene.placedAdvances), [{ resourceId: 33, rendered: 0 }]);
  assert.equal(h.c.placedSprites.storedFor(33), 1);
});

test('actual idle GameFrame, notebook and quicksave render owners retain their map plans', async () => {
  for (const owner of ['idle', 'menu', 'quicksave']) {
    const h = fixture();
    if (owner === 'idle') Object.assign(h.c.lastSnap, { status: 'done', wait: null, queue: [] });
    if (owner === 'menu') h.c.nativeMenu.isOpen = () => true;
    if (owner === 'quicksave') h.c.quickSaveState = { nativePack1: true };
    h.c.processNativeQuitSaveRender = () => true;
    h.c.processQuickSaveRender = () => true;
    // Stop after the actual render owner chooses its scene options, before
    // unrelated notebook/save composition. Never substitute the builder.
    const build = h.c.buildSceneState, stop = new Error('scene plan captured');
    let scene, options;
    h.c.buildSceneState = (snap, planOptions) => {
      options = planOptions;
      scene = build(snap, planOptions);
      throw stop;
    };
    await assert.rejects(h.c.renderGame(1, null, true), error => error === stop);
    assert.equal(options.nativeEventMap, false, owner);
    assert.ok(scene.map, owner);
    assert.equal(scene.placedAdvances.length, 1, owner);
  }
});

test('direct scene builds retain their existing default owner', () => {
  const h = fixture();
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.ok(scene.map, 'minimap/direct builds do not opt into EventMgr gating');
  assert.equal(scene.placedAdvances.length, 1);
});
