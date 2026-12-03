// Consolidated unit suite (2 source files): tests/unit/rop1/rop1-resources-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { buildMinimapModel, minimapAddress, readMinimapBit } from '../../../src/game/minimap.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { GameSession } from '../../../src/game/vm.js';
import { roomBackRecord } from '../../../src/packs/rop2/core/minigames/contract.js';
import { backgroundName as backgroundName2 } from '../../../src/packs/rop2/core/scenario.js';
import { overlayResourceNames, spriteResourceNames } from '../../../src/packs/rop2/render/room.js';
import { overlayNamesForPlacement, spritePair as spritePair2 } from '../../../src/packs/rop2/resources/sprites.js';
import { backgroundName as backgroundName3 } from '../../../src/packs/rop3/core/scenario.js';
import { bgiRecordName, overlayNamesForPlacement3, particleTriple, spritePair } from '../../../src/packs/rop3/resources/sprites.js';
import { colAniAssets, ncolAniAssets } from '../../../src/packs/rop4/core/map-file.js';
import { ROP4_SCENE_BG_BASE, sceneBgAsset } from '../../../src/packs/rop4/render/scene.js';
import { ROP4_BGM_ASSET_BASE, ROP4_SFX_ASSET_BASE } from '../../../src/packs/rop4/resources/audio.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { backgroundName as backgroundName1, loadMaps, spriteName as spriteName1 } from '../../../src/resources/maps.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/minimap-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minimap-host", async () => {
/** Minimap host integration: auto-visitation lifecycle + modal ownership. */

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifestJson.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifestJson.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function freshSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
}

function driveIdle(session, maxSteps = 60000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error(`drive budget (wait=${snap.wait})`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function ensureAppDomStub() {
  const stubElement = () => ({
    hidden: false, disabled: false, textContent: '', innerHTML: '',
    setAttribute() {}, append() {}, click() {}, addEventListener() {},
    querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  });
  const stubCanvas = () => ({ width: 0, height: 0, addEventListener() {}, getContext: () => ({ imageSmoothingEnabled: false }) });
  if (typeof globalThis.location === 'undefined') globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  if (typeof globalThis.document === 'undefined' || typeof globalThis.document.addEventListener !== 'function') {
    const canvas = stubCanvas();
    globalThis.document = {
      getElementById: (id) => (id === 'game' ? canvas : stubElement()),
      addEventListener() {}, createElement: (tag) => tag === 'canvas' ? stubCanvas() : stubElement(),
      exitFullscreen: () => Promise.resolve(), fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      activeElement: null,
    };
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
}

const tick = () => new Promise((done) => setTimeout(done, 0));

test('auto-visit: map0 sets bit50, map1 adds bit51 and keeps bit50', () => {
  const session = freshSession();
  driveIdle(session);
  assert.equal(session.snapshot().mapId, 0);
  let bytes = session.snapshot().switches.minimap;
  assert.equal(readMinimapBit(bytes, 50), 1);
  assert.equal(readMinimapBit(bytes, 51), 0);
  assert.equal(bytes[6], 4); // LSB-first: bit50 -> byte6 mask 4
  session.loadMap(1);
  driveIdle(session);
  assert.equal(session.snapshot().mapId, 1);
  bytes = session.snapshot().switches.minimap;
  assert.equal(readMinimapBit(bytes, 50), 1); // prior visits preserved
  assert.equal(readMinimapBit(bytes, 51), 1);
  assert.equal(bytes[6], 12); // masks 4|8
});

test('unsupported maps set no bits; address gate is the single chokepoint', () => {
  assert.equal(minimapAddress(34), null);
  assert.equal(minimapAddress(105), null);
  assert.equal(minimapAddress(106), null);
  assert.equal(minimapAddress(-1), null);
  assert.deepEqual(minimapAddress(0), { floor: 5, room: 0, bit: 50 });
  assert.deepEqual(minimapAddress(1), { floor: 5, room: 1, bit: 51 });
  // Fresh boot sits on opening 105: the run bank starts empty.
  const session = freshSession();
  assert.deepEqual(session.snapshot().switches.minimap, []);
});

test('live plan follows visits: map0 sees only seq0, map1 adds seq1', () => {
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const manifest = loadManifest(manifestJson, { base: 'http://127.0.0.1/' });
  const session = freshSession();
  driveIdle(session);
  const at0 = buildMinimapModel({
    mapId: 0, mapsById: maps, minimapBytes: session.snapshot().switches.minimap,
    spriteDefinitions: sprites, manifest,
  });
  assert.equal(at0.available, true);
  assert.deepEqual(at0.visitedSequenceIds, [0]);
  assert.equal(at0.currentRoomDraw.sequence, 0);
  assert.equal(at0.title.floorText, '5층');
  session.loadMap(1);
  driveIdle(session);
  const at1 = buildMinimapModel({
    mapId: 1, mapsById: maps, minimapBytes: session.snapshot().switches.minimap,
    spriteDefinitions: sprites, manifest,
  });
  assert.deepEqual(at1.visitedSequenceIds, [0, 1]);
  assert.equal(at1.currentRoomDraw.sequence, 1);
  assert.equal(at1.currentRoomDraw.direction, 2);
});

test('checkpoint export/import retains the visitation bank', () => {
  const session = freshSession();
  driveIdle(session);
  session.loadMap(1);
  driveIdle(session);
  const data = session.exportCheckpoint({});
  assert.equal(readMinimapBit(data.minimapBytes, 50), 1);
  assert.equal(readMinimapBit(data.minimapBytes, 51), 1);
  const restored = GameSession.importCheckpoint(data, { mapsJson, spritesJson, imageDimensions });
  const bytes = restored.snapshot().switches.minimap;
  assert.equal(readMinimapBit(bytes, 50), 1);
  assert.equal(readMinimapBit(bytes, 51), 1);
});

function fakeControllerWorld({ snap, plan, paintImpl, timerWas = true, busy = false }) {
  const calls = {
    pause: 0, resume: 0, repaints: 0, syncs: 0, focusClose: 0, focusGame: 0,
    notices: [], paints: [], invalidations: 0,
  };
  let live = { snapshot: () => snap };
  let controller = null;
  const world = {
    ctrl: () => controller,
    calls,
    setSession: (next) => { live = next; },
    setBusy: (next) => { busy = next; },
  };
  world.create = (app) => {
    controller = app.createMinimapController({
      getSession: () => live,
      getSnapshot: (s) => s.snapshot(),
      buildPlan: () => {
        if (plan instanceof Error) throw plan;
        return plan;
      },
      getToken: () => 7,
      isCurrent: (token) => token === 7,
      timerRunning: () => timerWas,
      onPauseTimer: () => { calls.pause += 1; },
      onResumeTimer: () => { calls.resume += 1; },
      notify: (message) => calls.notices.push(message),
      syncChrome: () => { calls.syncs += 1; },
      focusClose: () => { calls.focusClose += 1; },
      focusGame: () => { calls.focusGame += 1; },
      paint: (p, options) => {
        calls.paints.push(p);
        return paintImpl(p, options);
      },
      repaintScene: () => { calls.repaints += 1; },
      isSceneBusy: () => busy,
      invalidateOverlay: () => { calls.invalidations += 1; },
    });
    return controller;
  };
  return world;
}

const liveSnap = () => ({
  error: null, mapId: 0, wait: null, queue: [],
  useData: [-1, -1, -1], inventory: [], switches: { minimap: [] },
});
const availablePlan = { available: true, title: { floorText: '5층', roomText: '시작의 관' } };

test('modal open pauses + paints plan; close restores timer/focus/scene', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const before = JSON.stringify(liveSnap());
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan, paintImpl: async (p) => { assert.equal(p, availablePlan); return 'painted'; },
  });
  const ctrl = world.create(app);
  assert.equal(ctrl.isOpen(), false);
  assert.equal(ctrl.open(), true);
  assert.equal(ctrl.isOpen(), true);
  assert.equal(world.calls.pause, 1);
  assert.equal(world.calls.focusClose, 1);
  await tick();
  // Viewing wrote nothing to the underlying run state.
  assert.equal(JSON.stringify(liveSnap()), before);
  assert.equal(ctrl.close(), true);
  assert.equal(ctrl.isOpen(), false);
  assert.equal(world.calls.resume, 1); // prior running timer restored
  assert.equal(world.calls.focusGame, 1);
  assert.equal(world.calls.repaints, 1); // overlay erased
  assert.equal(ctrl.close(), false); // idempotent
});

test('scheduled minimap paint waits for its tick and coalesces in-flight redraws', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const completions = [];
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan,
    paintImpl: (_plan, { isValid }) => new Promise((resolve) => {
      completions.push(() => resolve(isValid() ? 'painted' : 'stale'));
    }),
  });
  const ctrl = world.create(app);
  assert.equal(ctrl.open({ paint: false }), true);
  await tick();
  assert.equal(world.calls.paints.length, 0);
  const firstPaint = ctrl.repaint();
  assert.equal(typeof firstPaint?.then, 'function');
  assert.equal(ctrl.repaint(), false);
  await tick();
  assert.equal(world.calls.paints.length, 1);
  completions.shift()();
  assert.equal(await firstPaint, 'painted');
  await tick();
  const secondPaint = ctrl.repaint();
  assert.equal(typeof secondPaint?.then, 'function');
  await tick();
  assert.equal(world.calls.paints.length, 2);
  ctrl.close();
  completions.shift()();
  assert.equal(await secondPaint, 'stale');
  await tick();
  assert.equal(ctrl.isPainting(), false);
  assert.equal(ctrl.repaint(), false);
  assert.equal(world.calls.paints.length, 2);
  assert.equal(world.calls.repaints, 1);
  assert.deepEqual(world.calls.notices, []);
});

test('modal close without a prior running timer never resumes it', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan, timerWas: false, paintImpl: async () => 'painted',
  });
  const ctrl = world.create(app);
  ctrl.open();
  await tick();
  ctrl.close();
  assert.equal(world.calls.pause, 1);
  assert.equal(world.calls.resume, 0);
});

test('unsupported floor opens no modal and freezes no timer', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: { available: false }, paintImpl: async () => { throw new Error('must not paint'); },
  });
  const ctrl = world.create(app);
  assert.equal(ctrl.open(), false);
  assert.equal(ctrl.isOpen(), false);
  assert.equal(world.calls.pause, 0);
  const failing = fakeControllerWorld({
    snap: liveSnap(), plan: new Error('no art'), paintImpl: async () => 'painted',
  });
  const ctrl2 = failing.create(app);
  assert.equal(ctrl2.open(), false);
  assert.match(failing.calls.notices.join(' '), /볼 수 없습니다/);
  assert.equal(failing.calls.pause, 0);
});

test('late overlay after close paints nothing and repairs nothing', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const world = fakeControllerWorld({
    snap: liveSnap(),
    plan: availablePlan,
    paintImpl: (p, options) => gate.then(() => {
      // Ownership gate inside paint: a stale opening must see isValid false.
      assert.equal(typeof options?.isValid, 'function', 'paint receives a validity callback');
      assert.equal(options.isValid(), false);
      return 'painted';
    }),
  });
  const ctrl = world.create(app);
  ctrl.open();
  await tick(); // let the scheduled paint start and block on assets
  assert.equal(world.calls.paints.length, 1);
  assert.equal(world.calls.paints[0], availablePlan);
  ctrl.close(); // close BEFORE the asset load resolves
  assert.equal(world.calls.repaints, 1); // close's own scene repaint
  assert.equal(world.calls.invalidations, 1); // generation cancelled, no reliance on later repaint
  release();
  await tick();
  await tick();
  assert.equal(world.calls.repaints, 1); // stale completion repairs nothing
  assert.equal(ctrl.isOpen(), false);
});

test('session swap under a pending paint invalidates it the same way', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan, paintImpl: () => gate.then(() => 'painted'),
  });
  const ctrl = world.create(app);
  ctrl.open();
  await tick();
  world.setSession({ snapshot: () => liveSnap() }); // foreign session
  release();
  await tick();
  await tick();
  assert.equal(world.calls.repaints, 0); // stale completion repairs nothing
  assert.equal(ctrl.isOpen(), true); // swap alone never closes the modal
});

test('close before scheduled paint never invokes paint(null)', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  let paintCalls = 0;
  const world = fakeControllerWorld({
    snap: liveSnap(),
    plan: availablePlan,
    paintImpl: async (p) => {
      paintCalls += 1;
      assert.notEqual(p, null);
      assert.equal(p, availablePlan);
      return 'painted';
    },
  });
  const ctrl = world.create(app);
  assert.equal(ctrl.open(), true);
  assert.equal(ctrl.close(), true); // synchronous open-close, before the microtask runs
  await tick();
  await tick();
  assert.equal(paintCalls, 0); // ownership BEFORE starting: paint never invoked
  assert.equal(world.calls.paints.length, 0);
  assert.equal(world.calls.invalidations, 1);
  assert.equal(world.calls.repaints, 1);
  assert.equal(ctrl.isOpen(), false);
});

test('close-reopen: old resolution cannot overwrite the new overlay', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  let releaseOld;
  const oldGate = new Promise((resolve) => { releaseOld = resolve; });
  const planA = { available: true, title: { floorText: '5층', roomText: 'A' } };
  const planB = { available: true, title: { floorText: '5층', roomText: 'B' } };
  const calls = { paints: [], invalidations: 0, repaints: 0 };
  let live = { snapshot: () => liveSnap() };
  let buildCount = 0;
  const ctrl = app.createMinimapController({
    getSession: () => live,
    getSnapshot: (s) => s.snapshot(),
    buildPlan: () => (buildCount++ === 0 ? planA : planB),
    getToken: () => 7,
    isCurrent: (token) => token === 7,
    timerRunning: () => true,
    onPauseTimer: () => {},
    onResumeTimer: () => {},
    notify: () => {},
    syncChrome: () => {},
    focusClose: () => {},
    focusGame: () => {},
    paint: (p, options) => {
      calls.paints.push(p);
      if (p === planA) return oldGate.then(() => {
        assert.equal(options.isValid(), false); // old epoch is stale under the new opening
        return 'painted';
      });
      return Promise.resolve('painted');
    },
    repaintScene: () => { calls.repaints += 1; },
    isSceneBusy: () => false,
    invalidateOverlay: () => { calls.invalidations += 1; },
  });
  assert.equal(ctrl.open(), true); // epoch 1, paints planA (deferred)
  await tick();
  assert.equal(calls.paints.length, 1);
  assert.equal(ctrl.close(), true); // invalidate epoch 1
  assert.equal(ctrl.open(), true); // epoch 2, paints planB immediately
  await tick();
  await tick();
  assert.equal(calls.paints.length, 2);
  assert.equal(calls.paints[1], planB);
  assert.equal(ctrl.isOpen(), true);
  assert.deepEqual(ctrl.getPlan(), planB);
  releaseOld(); // stale old-open resolves late
  await tick();
  await tick();
  assert.equal(ctrl.isOpen(), true); // not repaired, not closed, not overwritten
  assert.deepEqual(ctrl.getPlan(), planB);
  assert.equal(calls.repaints, 1); // only close's own repaint
});

test('close-reopen: old rejection cannot close the new opening', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  let rejectOld;
  const oldGate = new Promise((_, reject) => { rejectOld = reject; });
  const planA = { available: true, title: { floorText: '5층', roomText: 'A' } };
  const planB = { available: true, title: { floorText: '5층', roomText: 'B' } };
  const notices = [];
  let live = { snapshot: () => liveSnap() };
  let buildCount = 0;
  const ctrl = app.createMinimapController({
    getSession: () => live,
    getSnapshot: (s) => s.snapshot(),
    buildPlan: () => (buildCount++ === 0 ? planA : planB),
    getToken: () => 7,
    isCurrent: (token) => token === 7,
    timerRunning: () => false,
    onPauseTimer: () => {},
    onResumeTimer: () => {},
    notify: (message) => notices.push(message),
    syncChrome: () => {},
    focusClose: () => {},
    focusGame: () => {},
    paint: (p) => (p === planA ? oldGate : Promise.resolve('painted')),
    repaintScene: () => {},
    isSceneBusy: () => false,
    invalidateOverlay: () => {},
  });
  ctrl.open();
  await tick();
  ctrl.close();
  ctrl.open();
  await tick();
  await tick();
  rejectOld(new Error('old assets failed'));
  await tick();
  await tick();
  assert.equal(ctrl.isOpen(), true); // stale error closes nothing
  assert.deepEqual(ctrl.getPlan(), planB);
  assert.deepEqual(notices, []); // no bogus failure notice for the live opening
});

test('busy underlying paint refuses open; forceClose still invalidates', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan, busy: true, paintImpl: async () => 'painted',
  });
  const ctrl = world.create(app);
  assert.equal(ctrl.open(), false); // stable-scene gate, not a dialogue/choice restriction
  assert.equal(ctrl.isOpen(), false);
  assert.equal(world.calls.pause, 0);
  assert.equal(world.calls.paints.length, 0);
  world.setBusy(false);
  assert.equal(ctrl.open(), true); // retry once the scene is stable
  await tick();
  assert.equal(world.calls.paints.length, 1);
  assert.equal(ctrl.forceClose(), true);
  assert.equal(world.calls.invalidations, 1);
  assert.equal(world.calls.resume, 0); // lifecycle path owns timer/scene churn
  assert.equal(world.calls.repaints, 0);
});

test('forceClose drops the modal for lifecycle paths without timer/scene churn', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  const world = fakeControllerWorld({
    snap: liveSnap(), plan: availablePlan, paintImpl: async () => 'painted',
  });
  const ctrl = world.create(app);
  ctrl.open();
  await tick();
  assert.equal(ctrl.forceClose(), true);
  assert.equal(ctrl.isOpen(), false);
  assert.equal(world.calls.resume, 0);
  assert.equal(world.calls.repaints, 0);
  assert.equal(ctrl.forceClose(), false);
});

test('literal * toggles before Digit8; # never cycles items; modal context', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  // Shift+8 reports key '*' on code Digit8: minimap wins over direction-down.
  assert.deepEqual(app.keyActionFor({ key: '*', code: 'Digit8', target: null }), { action: 'minimap', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ key: '*', code: 'NumpadMultiply', target: null }), { action: 'minimap', allowRepeat: false });
  // Shift+3 reports key '#' on code Digit3: the native EventMgr skip key
  // (EventMgr_KeyPressed 0x379ac..0x379c4 sets _bSkipEvent) — never
  // Digit3 item-cycle, never an overlay.
  assert.deepEqual(app.keyActionFor({ key: '#', code: 'Digit3', target: null }), { action: 'skip', allowRepeat: false });
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Plain Digit8 without shift moves up (held repeat); Digit2 moves down.
  assert.deepEqual(app.keyActionFor({ key: '8', code: 'Digit8', target: null }), { action: 'up', allowRepeat: true });
  assert.deepEqual(app.keyActionFor({ key: '2', code: 'Digit2', target: null }), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyContextAllows('minimap', { minimapOpen: true }), true);
  assert.deepEqual(app.keyContextAllows('cancel', { minimapOpen: true }), true);
  assert.deepEqual(app.keyContextAllows('sound', { minimapOpen: true }), true);
  assert.deepEqual(app.keyContextAllows('fullscreen', { minimapOpen: true }), true);
  assert.deepEqual(app.keyContextAllows('confirm', { minimapOpen: true }), false);
  assert.deepEqual(app.keyContextAllows('left', { minimapOpen: true }), false);
  assert.deepEqual(app.keyContextAllows('chars', { minimapOpen: true }), false);
  assert.deepEqual(app.keyContextAllows('quicksave', { minimapOpen: true }), false);
  assert.deepEqual(app.keyContextAllows('minimap', {}), true);
});

test('toggle decision parity: button and key share one gate (transfer/choice blocked, close always, open needs room idle)', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  // Key path verdicts via the existing gate; button path must match them.
  const keyVerdict = ({ transferOpen = false, selecting = false } = {}) =>
    app.keyContextAllows('minimap', { transferOpen, selecting });
  const buttonVerdict = ({ inGame = true, hasMg = false, minimapOpen = false, transferOpen = false, selecting = false, idle = true } = {}) =>
    app.minimapToggleDecision({ inGame, hasMg, minimapOpen, transferOpen, selecting, idle });
  // Blocked over the 전달 chooser and over a blocking choice selection.
  assert.equal(keyVerdict({ transferOpen: true }), false);
  assert.equal(buttonVerdict({ transferOpen: true }), false);
  assert.equal(keyVerdict({ selecting: true }), false);
  assert.equal(buttonVerdict({ selecting: true }), false);
  // Same verdict through both trigger paths in every context.
  for (const ctx of [
    {}, { transferOpen: true }, { selecting: true },
    { transferOpen: true, selecting: true },
  ]) {
    assert.equal(buttonVerdict(ctx), keyVerdict(ctx), `parity for ${JSON.stringify(ctx)}`);
  }
  // Close always allowed even over those modals; non-game/minigame never opens.
  assert.equal(buttonVerdict({ minimapOpen: true, transferOpen: true, selecting: true }), true);
  assert.equal(buttonVerdict({ inGame: false }), false);
  assert.equal(buttonVerdict({ hasMg: true }), false);
  // Room-idle owner only (native '*' lives in the GameFrame_KeyProcess
  // table 0x3d8b4 -> 0x3da00; EventMgr_KeyPressed 0x378fc never matches
  // 0x2a): event waits stay unopenable, matching the idle-gated touch
  // *MAP path. Ordinary room-idle context opens through the shared entry.
  assert.equal(buttonVerdict({}), true);
  assert.equal(buttonVerdict({ idle: false }), false);
  assert.equal(buttonVerdict({ transferOpen: false, selecting: false, idle: false }), false);
  // Close stays always allowed, even without idle (MiniMap_KeyPressed 0x566d4).
  assert.equal(buttonVerdict({ minimapOpen: true, idle: false }), true);
  // Structural parity: the shared button entry enforces the shared decision.
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const toggleBody = source.slice(source.indexOf('function toggleMinimap'));
  assert.ok(toggleBody.includes('minimapToggleDecision'), 'button entry uses the shared decision');
  assert.ok(toggleBody.includes('transferDraft'), 'transfer context read live');
  assert.ok(toggleBody.includes('snapshot()'), 'selecting derived from the current session snapshot');
});

test('modal-owned keys consume browser defaults (arrows/Space cannot scroll)', async () => {
  ensureAppDomStub();
  const app = await import("../../../src/app.js?__m=0");
  // Close keys and blocked keys are consumed.
  assert.equal(app.minimapModalPreventDefault('minimap'), true); // `*`
  assert.equal(app.minimapModalPreventDefault('cancel'), true); // Escape
  assert.equal(app.minimapModalPreventDefault('confirm'), true); // Enter/Space
  assert.equal(app.minimapModalPreventDefault('left'), true);
  assert.equal(app.minimapModalPreventDefault('right'), true);
  assert.equal(app.minimapModalPreventDefault('up'), true);
  assert.equal(app.minimapModalPreventDefault('down'), true);
  // Chrome keys keep their defaults; unknown actions are untouched.
  assert.equal(app.minimapModalPreventDefault('sound'), false);
  assert.equal(app.minimapModalPreventDefault('fullscreen'), false);
  assert.equal(app.minimapModalPreventDefault('chars'), false);
  assert.equal(app.minimapModalPreventDefault('quicksave'), false);
  // Editable/modifier guards still live in keyActionFor (never reach the modal branch).
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: { tagName: 'INPUT' } }), null);
  assert.equal(app.keyActionFor({ key: ' ', code: 'Space', target: { tagName: 'TEXTAREA' } }), null);
  assert.equal(app.keyActionFor({ key: 'Escape', code: 'Escape', target: null, ctrlKey: true }), null);
  // Structural: the modal-owns-input branch prevents defaults before dispatch.
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  const branch = source.slice(source.indexOf('if (minimapController.isOpen())'));
  assert.ok(branch.includes('minimapModalPreventDefault'), 'modal branch consumes owned defaults');
  assert.ok(branch.indexOf('preventDefault') < branch.indexOf('switch (mapped.action)'), 'consumed before dispatch');
});

test('shell exposes minimap selectors for headless', () => {
  const html = fs.readFileSync(new URL('../public/index.html', __TESTS_URL), 'utf8');
  assert.ok(html.includes('id="panel-minimap"'));
  assert.ok(html.includes('id="btn-minimap"'));
  const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
  assert.ok(source.includes("'data-action', 'minimap-close'"));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/resource-readers.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("resource-readers", async () => {
/** Byte-to-resource reader sweep: index-vs-absolute inventory pins.
 *
 *  Owns ONLY this file + tests/fixtures/resource-readers/. Reads (never
 *  writes): public/assets maps.json files, frozen routes under
 *  tests/fixtures/rop2|3-routes/, and the shapes fixture. No browser, no
 *  sweep, no src/ edits. Never opens/views an image: evidence is ids, byte
 *  offsets, indices, hashes and counts only.
 *
  *  THE DEFECT THAT PROMPTED THIS (fixed in both packs; counts stay as history):
  *  src/packs/rop2/render/room.js overlayResourceNames READ the room-object
  *  placement byte as a POOL INDEX (imageResources[object.resourceIndex]);
  *  pack 3 had no overlay call site at all until src/packs/rop3/render/room.js
  *  wired overlayNamesForPlacement3.
 *  Native is ABSOLUTE (verified in-disasm this job):
 *    pool store `sub r4,ip,#1` @0x6dc7c + `strh r4,[sb,ip]` @0x6dcb8,
 *    desc store `sub r2,r2,#1` @0x6de30 + `strh r2,[r5,#4]` @0x6de34,
 *    draw-path VALUE SCAN `ldrsh r3,[r7]` @0x6d8cc / `cmp r3,lr` @0x6d8d4
 *    stepping 0x48 @0x6d8e8-0x6d90c (a scan never indexes).
 *  Pack 3 native mirrors it (`sub r4,ip,#1` @0x843fc + `strh` @0x84438,
 *  pool `sub r2,r2,#1` @0x845b0; scan @0x83bb4-0x83bb8 per committed code).
 *  The committed absolute readers are overlayNamesForPlacement (p2) and
 *  overlayNamesForPlacement3 (p3). Full inventory + verdicts:
 *  .analysis/readers/index-vs-absolute.md.
 *
  *  This test is ALL GREEN by design: the divergences are pinned as COUNTS
  *  (the defect is loud in the assertions, not in a red test). The sibling
  *  tests/rop23-overlays.test.js holds the wired 58/58 + 36/36 pins (its
  *  index-model history stays as history).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const SHAPES = readJson(path.join(ROOT, 'tests', 'fixtures', 'resource-readers', 'shapes.json'));

/** Native (absolute) model: byte must be PRESENT in pool; id = byte - 1. */
const nativeAO = (byte, pool) => {
  if (!Number.isInteger(byte) || byte <= 0) return null;
  if (!pool.includes(byte)) return null;
  return byte - 1;
};
/** Filed index model: byte is a pool INDEX; id = pool[byte] - 1. */
const indexAO = (byte, pool) => {
  if (!Number.isInteger(byte) || byte < 0 || byte >= pool.length) return null;
  const id = pool[byte];
  return id === 0 ? null : id - 1;
};

function roomRows(mapsJson) {
  const out = [];
  for (const room of mapsJson.maps) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        out.push({ room: room.id, grp, offset: o.offset, byte: o.resourceIndex, pool: room.imageResources });
      }
    }
  }
  return out;
}

function routeVisitedRooms(pack, mapsJson) {
  const key = pack === 2 ? 'scene' : 'room';
  const byRoom = new Map(mapsJson.maps.map((m) => [m.id, m]));
  const sceneRoom = new Map(mapsJson.scenes.map((s) => [s.id, s.header[key]]));
  const visited = new Set();
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  for (const f of fs.readdirSync(dir).filter((x) => /^ending-\d+\.json$/.test(x))) {
    for (const st of readJson(path.join(dir, f)).steps || []) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return [...new Set([...visited].map((s) => sceneRoom.get(s)).filter((r) => r !== undefined))]
    .sort((a, b) => a - b).map((r) => byRoom.get(r));
}

/* ---------- 0. the three shapes, unit-level ---------- */
test('readers shapes: agree / null-diverge / wrong-asset reproduce from fixture', () => {
  assert.equal(SHAPES.shapes.length, 3);
  for (const s of SHAPES.shapes) {
    assert.equal(nativeAO(s.byte, s.pool), s.nativeAO, `${s.name}: native`);
    assert.equal(indexAO(s.byte, s.pool), s.indexAO, `${s.name}: index`);
  }
  // Committed absolute readers agree with the native model on all 3 shapes.
  assert.equal(overlayNamesForPlacement(1, [0, 1]).definition, 'sao/SPR_AO_00');
  assert.equal(overlayNamesForPlacement(44, [0, 1, 44, 45]).definition, 'sao/SPR_AO_43');
  assert.equal(overlayNamesForPlacement3(2, [0, 2, 3]).definition, 'sao/SPR_AO_01');
});

/* ---------- 1. pack 2 overlay: native 58/58, and the port now AGREES ---------- */
test('readers p2 overlay: port follows the native absolute byte on all 58 rows', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  assert.equal(mapsJson.maps.length, 47);
  const rows = roomRows(mapsJson);
  assert.equal(rows.length, 58, 'p2 object placement rows');
  let agree = 0; let nulled = 0; let wrong = 0; let nativeOk = 0; let indexOk = 0;
  for (const r of rows) {
    const n = nativeAO(r.byte, r.pool);
    const i = indexAO(r.byte, r.pool);
    if (overlayNamesForPlacement(r.byte, r.pool)) nativeOk += 1;
    assert.equal(n === null, false, `p2 room ${r.room}: native resolves every row`);
    if (i === null) { nulled += 1; } else { indexOk += 1; }
    if (n === i) agree += 1;
    else if (i !== null) wrong += 1;
    // The render path now follows the NATIVE absolute-byte reading. This used to
    // assert `portAO === i` (the index model) and was pinned-not-endorsed; the
    // fix landed, so it asserts the native instead. If it ever equals `i` again
    // on a diverging row, the pool is being subscripted once more.
    const port = overlayResourceNames({ resourceIndex: r.byte }, r.pool);
    const portAO = port ? Number(port.definition.slice(-2)) : null;
    assert.equal(portAO, n, `p2 room ${r.room}@${r.offset}: port == native absolute`);
  }
  assert.equal(nativeOk, 58, 'p2 native resolves 58/58');
  assert.equal(indexOk, 7, 'p2 index resolves 7/58');
  assert.equal(agree, 7, 'p2 coincidence 7/58');
  assert.equal(nulled, 51, 'p2 null-divergences 51');
  assert.equal(wrong, 0, 'p2 wrong-asset divergences 0');
});

/* ---------- 2. pack 3 overlay: native 36/36, index 2/36, 35 diverge (34 null + 1 wrong) ---------- */
test('readers p3 overlay: 1 agree / 35 diverge (34 null + 1 wrong-asset)', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  assert.equal(mapsJson.maps.length, 50);
  const rows = roomRows(mapsJson);
  assert.equal(rows.length, 36, 'p3 object placement rows');
  let agree = 0; let nulled = 0; let wrong = 0; let nativeOk = 0; let indexOk = 0;
  const wrongRows = [];
  for (const r of rows) {
    const n = nativeAO(r.byte, r.pool);
    const i = indexAO(r.byte, r.pool);
    if (overlayNamesForPlacement3(r.byte, r.pool)) nativeOk += 1;
    assert.equal(n === null, false, `p3 room ${r.room}: native resolves every row`);
    if (i === null) nulled += 1; else indexOk += 1;
    if (n === i) agree += 1;
    else if (i !== null) { wrong += 1; wrongRows.push(r); }
  }
  assert.equal(nativeOk, 36, 'p3 native resolves 36/36');
  assert.equal(indexOk, 2, 'p3 index resolves 2/36');
  assert.equal(agree, 1, 'p3 coincidence 1/36 (room 0 byte 1 pool [0,1])');
  assert.equal(nulled, 34, 'p3 null-divergences 34');
  assert.equal(wrong, 1, 'p3 wrong-asset divergences 1');
  assert.deepEqual(
    wrongRows.map((r) => [r.room, r.grp, r.offset, r.byte, r.pool, indexAO(r.byte, r.pool), nativeAO(r.byte, r.pool)]),
    [[1, 'top', 30, 2, [0, 2, 3], 2, 1]],
    'p3 sole wrong-asset row: room 1 top@30 paints AO_02 for native AO_01 (room 1 unvisited)',
  );
});

/* ---------- 3. doors carry no art anywhere: 69/69, 61/61, 69/69 byte 0 ---------- */
test('readers doors: all three packs 100% byte 0 (both readings coincide, no art)', () => {
  const specs = [[1, 'public/assets/maps.json', 71, 69], [2, 'public/assets2/maps.json', 47, 61], [3, 'public/assets3/maps.json', 50, 69]];
  for (const [pack, rel, mapCount, doorCount] of specs) {
    const j = readJson(path.join(ROOT, rel));
    assert.equal(j.maps.length, mapCount, `p${pack} map census`);
    const doors = j.maps.flatMap((m) => m.doors);
    assert.equal(doors.length, doorCount, `p${pack} door census`);
    assert.equal(doors.filter((d) => d.resourceIndex === 0).length, doorCount, `p${pack} doors all byte 0`);
  }
  // Pack 1 has no object placements at all in mf (0 rows: nothing to index or scan).
  const p1 = readJson(path.join(ROOT, 'public/assets/maps.json'));
  assert.equal(p1.maps.flatMap((m) => [...m.objects.default, ...m.objects.top, ...m.objects.bottom]).length, 0,
    'p1 object rows 0');
});

/* ---------- 4. frozen-route impact of the filed defect ---------- */
test('readers visited impact: p2 21 rooms/39 nulled of 46, p3 11 rooms/18 nulled of 18', () => {
  // [SB-17 A-01] p3 was 12 rooms / 19 of 19 before ending 11 was re-frozen
  // UNREACHED (scene 60 F0 hides its zone): room 6 (1 placement) left the union.
  const specs = [[2, 'public/assets2/maps.json', 21, 39, 46], [3, 'public/assets3/maps.json', 11, 18, 18]];
  for (const [pack, rel, roomsN, nulledN, totalN] of specs) {
    const mapsJson = readJson(path.join(ROOT, rel));
    const rooms = routeVisitedRooms(pack, mapsJson);
    let total = 0; let nulled = 0; const affected = new Set();
    for (const room of rooms) {
      for (const grp of ['default', 'top', 'bottom']) {
        for (const o of room.objects[grp]) {
          total += 1;
          if (nativeAO(o.resourceIndex, room.imageResources) !== null
            && indexAO(o.resourceIndex, room.imageResources) === null) {
            nulled += 1;
            affected.add(room.id);
          }
        }
      }
    }
    assert.equal(total, totalN, `p${pack} visited placements`);
    assert.equal(nulled, nulledN, `p${pack} visited placements nulled by the index reading`);
    assert.equal(affected.size, roomsN, `p${pack} visited rooms drawing no overlay`);
  }
  assert.deepEqual(
    routeVisitedRooms(2, readJson(path.join(ROOT, 'public/assets2/maps.json'))).flatMap((r) =>
      (nativeAO(0, []) === null ? [] : [r.id])),
    [],
    'sanity: byte 0 is none under both readings',
  );
});

/* ---------- 5. absolute readers: direct ids, no pool, no index shape ---------- */
test('readers absolute: sprite/bg/minigame/pack4/audio ids are direct, never pool indexes', () => {
  // Placed sprites: id -> paired names, direct (p2 + p3 incl. +230 second set).
  assert.deepEqual(spriteResourceNames(6), { definition: 'sno/SPR_NO_06', container: 'ino/IMG_NO_06' });
  assert.deepEqual(spritePair2(6), { image: 'ino/IMG_NO_06', definition: 'sno/SPR_NO_06' });
  assert.deepEqual(spritePair(6), { image: 'ino/MGR_NO_06', definition: 'sno/SPR_NO_06' });
  assert.deepEqual(spritePair(6, { secondSet: true }),
    { image: 'ino/MGR_NO_236', definition: 'sno/SPR_NO_236' });
  // Backgrounds: room imageId -> record name, direct (all three packs).
  assert.equal(backgroundName1({ imageId: 5 }), 'mt/_IMG_M_05');
  assert.equal(backgroundName2(5), 'mt/IMG_M_05');
  assert.equal(backgroundName3(5), 'mt/IMG_M_05');
  assert.equal(spriteName1(7), 'os/_SPR_ANI_07');
  // Pack 3 banks: bgi + particle trio, direct ids.
  assert.equal(bgiRecordName(1), 'bgi/IMG_BGI_01');
  assert.deepEqual(particleTriple(2),
    { definition: 'po/SPR_PO_02', container: 'po/MGR_PO_02', config: 'po/PAR_PO_02' });
  // Pack 2 minigame backdrop: ctx id -> record, direct.
  assert.equal(roomBackRecord(19), 'mt/IMG_M_19');
  // Pack 4: bg = 0x1E4 + s8; sprites = family base + id; audio = id + base.
  assert.equal(ROP4_SCENE_BG_BASE, 0x1e4);
  assert.equal(sceneBgAsset(0), `df${0x1e4}_0`);
  assert.deepEqual(colAniAssets(3), { def: 'df941_0', img: 'df617_0' });
  assert.deepEqual(ncolAniAssets(3), { def: 'df1364_0', img: 'df1265_0' });
  assert.equal(ROP4_BGM_ASSET_BASE, 0x63c);
  assert.equal(ROP4_SFX_ASSET_BASE, 0x652);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
