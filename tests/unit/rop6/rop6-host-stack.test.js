// Pack-6 host stack contracts: form-stack reconciliation, the async form
// prefetch gate, the save-archive transfer stores and the scratch pointer
// controller.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  createRop6HostState, createRop6CanvasHelpers, syncRop6FormStack,
  ROP6_FADE_FORM_ID, ROP6_FADE_CUTS, rop6FadeAge, rop6FadeSetFor, rop6FadeSlots, rop6NoteFadeOpen,
} from '../../../src/packs/rop6/host/state.js';
import { createRoP6GameSwitch, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { createRop6DcStores } from '../../../src/packs/rop6/host/tools-transfer.js';
import { createRop6ScratchController } from '../../../src/packs/rop6/host/minigames.js';
import {
  createRop6CanvasPoint,
  createRop6DsSet,
  createRop6SessionContext,
  wireRop6AudioEndedHook,
} from '../../../src/packs/rop6/host/session-boot.js';
import { installRop6HostStack } from '../../../src/packs/rop6/host/stack.js';
import { createRop6IngameMenusHost } from '../../../src/packs/rop6/host/ingame-menus.js';
import { createRop6FormTree } from '../../../src/packs/rop6/ui/form-tree.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';

function memStore() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    raw: map,
  };
}

test('hostState form stack: idempotent push, modal suppression, focus-trap tracking and closeFrom unwind', () => {
  const state = createRop6HostState({});
  const stack = state.formStack;

  syncRop6FormStack(stack, 'popup', true, { formId: 3, modal: true });
  const firstId = stack.top().id;
  syncRop6FormStack(stack, 'popup', true, { formId: 3, modal: true });
  assert.equal(stack.size(), 1, 'an already-active key is not pushed twice');
  assert.equal(stack.top().id, firstId, 'the idempotent push keeps the entry identity');

  syncRop6FormStack(stack, 'banner', true, { formId: 6, modal: false });
  assert.equal(stack.top().key, 'banner');
  assert.equal(stack.modalTopIndex(), 0, 'the popup below still owns the modal suppression');
  assert.equal(stack.isFocusTrapped(), false, 'a non-modal banner over a modal popup keeps focus free');

  syncRop6FormStack(stack, 'console', true, { modal: false, focusTrap: true });
  assert.equal(stack.isFocusTrapped(), true, 'a focus-trap entry traps focus');
  assert.equal(stack.modalTopIndex(), 0, 'modal suppression still resolves to the popup');

  syncRop6FormStack(stack, 'popup', false);
  assert.equal(stack.size(), 0, 'closing the popup unwinds it and every entry above it');
  assert.equal(stack.top(), null);
});

test('hostState form stack: closeFrom removes the matching entry and the entries above it, in stack order', () => {
  const state = createRop6HostState({});
  const stack = state.formStack;
  syncRop6FormStack(stack, 'popup', true, { formId: 3, modal: true });
  syncRop6FormStack(stack, 'banner', true, { formId: 6 });
  syncRop6FormStack(stack, 'console', true, { focusTrap: true });
  const removed = stack.closeFrom((entry) => entry.key === 'banner');
  assert.equal(removed.closed, true);
  assert.deepEqual(removed.removed.map((entry) => entry.key), ['banner', 'console'], 'closeFrom unwinds from the match upward');
  assert.equal(stack.size(), 1);
  assert.equal(stack.top().key, 'popup');
});

test('hostState prefetchGate coalesces concurrent requests per key, records failures and invalidates them', async () => {
  let loads = 0;
  const releases = new Map();
  const state = createRop6HostState({
    fetchFormBlob: async (key) => {
      loads += 1;
      if (key === 'bad') throw new Error('refused-by-test');
      await new Promise((resolve) => { releases.set(key, resolve); });
      return new Uint8Array([key.length]);
    },
  });
  const gate = state.prefetchGate;

  const first = gate.prefetchForm('3', ['a', 'b']);
  const second = gate.prefetchForm('3', ['a', 'b']);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(loads, 2, 'concurrent requests share one in-flight load per key');
  assert.equal(gate.isReady('3'), false);
  assert.deepEqual(gate.pendingOf('3').sort(), ['a', 'b']);
  releases.get('a')();
  releases.get('b')();
  const [r1, r2] = await Promise.all([first, second]);
  assert.deepEqual(r1, r2, 'every concurrent caller sees the same result');
  assert.equal(r1.ready, true);
  assert.deepEqual(r1.loaded.sort(), ['a', 'b']);
  assert.equal(gate.isReady('3'), true, 'readiness needs every registered key');
  assert.deepEqual(gate.pendingOf('3'), []);

  const failed = await gate.prefetchForm('4', ['bad']);
  assert.equal(failed.ready, false);
  assert.deepEqual(failed.failed, ['bad']);
  assert.deepEqual(gate.failuresOf('4').map((f) => f.key), ['bad']);
  assert.equal(gate.snapshot().failedKeys.includes('bad'), true, 'failures are published in the snapshot');

  gate.invalidate('bad');
  assert.deepEqual(gate.failuresOf('4'), [], 'invalidate clears the recorded failure');
  const retry = await gate.prefetchForm('4', ['bad']);
  assert.equal(retry.failed.length, 1, 'the retried key fails again until the loader succeeds');
  gate.invalidate();
  assert.equal(gate.isReady('3'), false, 'a full invalidate drops cached readiness');
});

test('createRop6DcStores: files/game/undo persist, collectLive reads the envelope and afterApply commits it', async () => {
  const store = memStore();
  const gs = createRoP6GameSwitch();
  gs.setCurEpisodeIdx(0);
  gs.netServer = 'LIVE';
  const env = serializeRoP6Save(gs, new Uint8Array([4, 5]), 1, { saveCase: 0, map: { id: 1, sub: -1 } });
  store.setItem('roomofprey6.save', JSON.stringify(env));
  const play = { doSave: () => ({ saved: true }) };
  const dc = createRop6DcStores({ storage: () => store, storageState: () => ({ memoryRefusal: null }), getPlay: () => play });

  const live = dc.collectLive();
  assert.ok(live && live.gameA instanceof Uint8Array, 'the live envelope game bytes are collected');
  assert.equal(live.gameDs.size, 1);
  assert.equal(live.files.has('moderncity_state_v1.dat'), true, 'the server dat mirrors into the archive files');
  assert.equal(live.files.has('roomofprey6.port.json'), true);

  dc.files.write('extra.bin', new Uint8Array([9, 9]));
  const snap = dc.files.snapshot();
  dc.files.write('extra.bin', new Uint8Array([7]));
  dc.files.restore(snap);
  assert.deepEqual([...dc.files.read('extra.bin')], [9, 9], 'restore rolls a failed archive write back to the snapshot bytes');
  assert.equal(dc.undo.has(), false);
  dc.undo.write(new Uint8Array([8]));
  assert.equal(dc.undo.has(), true);
  assert.deepEqual([...dc.undo.read()], [8]);
  dc.undo.clear();
  assert.equal(dc.undo.has(), false);

  dc.files.write('roomofprey6.port.json', new Uint8Array([123, 125]));
  await dc.afterApply();
  const committed = JSON.parse(store.getItem('roomofprey6.save'));
  assert.equal(committed.format, env.format, 'afterApply commits a complete envelope');
  assert.ok(committed.dFiles && Object.keys(committed.dFiles).length >= 1, 'the applied D records survive the commit');
  assert.equal(typeof committed.a, 'string', 'the applied game bytes survive the commit');
  assert.equal(committed.srv, 'LIVE', 'the server dat round-trips through the port file');

  const failing = memStore();
  const dcFail = createRop6DcStores({ storage: () => failing, storageState: () => ({ memoryRefusal: null }), getPlay: () => play });
  failing.setItem = () => { throw new Error('quota'); };
  assert.throws(() => dcFail.files.write('x.bin', new Uint8Array([1])), /quota/, 'a refused write is re-thrown for the archive rollback');
});

test('createRop6ScratchController: held moves queue, onFrame samples once, cancel defers and retires the pointer', () => {
  let raster = {};
  let allowed = true;
  const feeds = [];
  let paints = 0;
  const area = { x: 100, y: 50, w: 300, h: 200 };
  const cancelBtn = { x: 0, y: 0, w: 10, h: 10 };
  const ctrl = createRop6ScratchController({
    guestInputAllowed: () => allowed,
    snapshot: () => ({ game: 'scratch', done: false, refused: false }),
    getRaster: () => raster,
    mount: () => ({}),
    rectOf: (_mount, name) => (name === 'm_pnlScratchArea' ? area : name === 'm_pnlTouch_CancelBtn' ? cancelBtn : null),
    feed: (action, ...args) => { feeds.push([action, ...args]); },
    soundLinked() {},
    paint: () => { paints += 1; },
  });
  assert.equal(ctrl.onDown({ x: 120, y: 70 }, 1), true);
  assert.equal(ctrl.onDown({ x: 130, y: 80 }, 2), false, 'a second down while the finger is held is ignored');
  assert.equal(ctrl.onMove({ x: 150, y: 90 }, 1), true);
  assert.equal(ctrl.onMove({ x: 160, y: 100 }, 2), false, 'a foreign pointer never moves the tracked finger');
  assert.equal(ctrl.onFrame(), true);
  assert.deepEqual(feeds, [['scratchPress', 20, 20], ['scratchMove', 50, 40]], 'one frame samples the press and the latest move once');
  assert.equal(paints, 1);
  assert.equal(ctrl.onFrame(), true);
  assert.equal(feeds.length, 2, 'a second frame without new moves does not re-dab');
  assert.equal(paints, 2);

  assert.equal(ctrl.onMove({ x: 170, y: 110 }, 1), true);
  assert.equal(ctrl.cancel(1), true, 'cancel retires the tracked finger');
  assert.equal(ctrl.isActive(), true, 'the queued move keeps the controller alive until the next frame');
  assert.equal(ctrl.onMove({ x: 180, y: 120 }, 1), false, 'a retired pointer never moves');
  assert.equal(ctrl.onFrame(), true);
  assert.deepEqual(feeds.at(-1), ['scratchMove', 70, 60], 'the queued move is sampled by the next guest frame');
  assert.equal(ctrl.isActive(), false, 'the retired pointer is dropped after that frame');
  assert.equal(ctrl.onFrame(), false);

  raster = {};
  assert.equal(ctrl.onDown({ x: 100, y: 50 }, 3), true);
  assert.equal(ctrl.onTapRelease({}, { x: 100, y: 50 }, { x: 140, y: 50 }), 'minigame:scratch:moves:0');
  assert.equal(ctrl.getPointer().held, false, 'release retires the held flag');
  assert.equal(ctrl.onDown({ x: 100, y: 50 }, 4), true, 'a new down after the release is accepted');
  assert.equal(ctrl.getPointer().move, null);

  allowed = false;
  assert.equal(ctrl.onMove({ x: 1, y: 1 }, 4), false, 'guest input gating refuses every edge behind a modal/stop');
});

test('wireRop6AudioEndedHook: media end reaches title audio and the theater preview, even when one refuses', () => {
  const ended = [];
  const theater = [];
  const titleHosts = { audio: { channelEnded: (bus, slot) => { ended.push([bus, slot]); } } };
  const audioHost = { hooks: {} };
  wireRop6AudioEndedHook(audioHost, { getTitleHosts: () => titleHosts, onTheaterEnded: (bus, slot) => { theater.push([bus, slot]); } });
  assert.equal(typeof audioHost.hooks.onEnded, 'function', 'the host boot installs the media-end hook');
  audioHost.hooks.onEnded(3, 7);
  assert.deepEqual(ended, [[3, 7]], 'title/game audio sees the channel end');
  assert.deepEqual(theater, [[3, 7]], 'theater preview sees the same channel end');

  const throwing = { audio: { channelEnded: () => { throw new Error('refused-by-test'); } } };
  const routed = [];
  wireRop6AudioEndedHook(audioHost, { getTitleHosts: () => throwing, onTheaterEnded: (bus, slot) => { routed.push([bus, slot]); } });
  assert.doesNotThrow(() => audioHost.hooks.onEnded(5, 9), 'a refusing title channel never throws into the media event');
  assert.deepEqual(routed, [[5, 9]], 'the theater end still runs after a refused title end');
});

/** @returns {any} */
function createHostStackCanvas() {
  return {
    width: 1280,
    height: 768,
    dataset: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 768 }),
    addEventListener() {},
    removeEventListener() {},
  };
}

/** @returns {any} */
function createHostStackCtx() {
  const noop = () => {};
  return {
    save: noop,
    restore: noop,
    setTransform: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    drawImage: noop,
    putImageData: noop,
    measureText: () => ({ width: 7 }),
  };
}

/** @returns {any} */
function createHostStackBoot() {
  return {
    manifest: {},
    tables: { sheets: {} },
    surface: { width: 1280, height: 768 },
    assets: { loadImage: async () => null, prefetchSet: async () => {} },
    gameSwitch: { option: [0, 0, 0, 0, 0, 0, 0] },
    dispose() {},
    status: () => ({
      census: { fttContainers: 0, imageSets: 0, mp3: 0 },
      tables: { sets: 0, soundRows: 0 },
      script: { chunks: 0, blocks: 0, commands: 0 },
      entry: { bootBlock: 2009, target: 0, targetShips: false },
    }),
  };
}

/** @returns {any} */
function createHostStackRobustHost() {
  return {
    storage: { handle: () => null, state: () => ({ mode: 'memory' }) },
    net: { run: (_rel, fn) => fn(), failed() {}, ok() {}, may: () => true },
    frameFault() {},
    guestStop: { reason: () => null },
    guestStopped: () => false,
    stopGuest: () => false,
    attach: () => ({ detach() {} }),
    paint() {},
  };
}

/**
 * Build the live session context exactly as `startRoP6` does before the host
 * stack install: the context base + accessors, then the loop-owned extras.
 * @param {{ titleHosts?: any }} [options]
 * @returns {{ c: any, canvas: any, ctx2d: any }}
 */
function createHostStackFixture(options = {}) {
  const canvas = createHostStackCanvas();
  const ctx2d = createHostStackCtx();
  const boot = createHostStackBoot();
  const live = { play: null, mode: 'title', titleHosts: options.titleHosts ?? null, tkRun: 0 };
  const { rop6PpCss, rop6PpRect, rop6PpText } = createRop6CanvasHelpers({ getCanvas: () => canvas, getCtx: () => ctx2d });
  const accessors = {
    getPlay: () => live.play,
    setPlay: (value) => { live.play = value; },
    getMode: () => live.mode,
    setMode: (value) => { live.mode = value; },
    getTitleHosts: () => live.titleHosts,
    getTkRun: () => live.tkRun,
    setTkRun: (value) => { live.tkRun = value; },
  };
  const c = createRop6SessionContext({
    canvas,
    ctx2d,
    boot,
    surface: boot.surface,
    gate: { isCurrent: () => true },
    token: 1,
    notify: () => {},
    INSPECT: true,
    design: { w: 1280, h: 768 },
    rop6PatchCtx: null,
    patchPolicy: { mode: 'native' },
    refusalOf: (e) => String(e?.message || e),
    ROP6_MEM_BUDGET: 64 * 1024 * 1024,
    ROP6_TITLE_FONTS: [{ family: 'RoP6NanumGothic', file: 'fonts/NanumBarunGothic.ttf' }],
    ROP6_PLAY_FONT_SIZE: 14,
    canvasPoint: createRop6CanvasPoint(canvas),
    rop6DsSet: createRop6DsSet(canvas),
    rop6Ph2Landed: () => {},
    listenerOpts: undefined,
    captureOpts: true,
    sessionAbort: null,
    rop6DpCss: { w: 1280, h: 768 },
    rop6DpK: () => 1,
    rop6DpMount: () => 1,
    rop6DpRead: async (response) => new Uint8Array(await response.arrayBuffer()),
    rop6DpLoad: { active: false },
    rop6DpLoadingStop: () => {},
    fetchBytes6: async () => new Uint8Array([1, 2, 3, 4]),
    fetchJson6: async () => ({}),
    resumeBoot: { gs: null, block: 2009, fromSave: false, timer: null, cover: null, rsTail: null, rsForced: false },
    rop6Ph2Profile: null,
    shell: {},
    paintShell: () => {},
    rb: createHostStackRobustHost(),
    rop6TkStepper: {},
    rop6TkClock: {},
    measure: () => 0,
    rop6PpCss,
    rop6PpRect,
    rop6PpText,
    rop6AudioHost: { dispose() {} },
    audioDetach: () => {},
    rop6GuestStopped: () => false,
    rop6LatchGuestStop: () => false,
    rop6GuestInputAllowed: () => true,
    rop6DismissTutorialTap: () => false,
    roP6FullViewFrame: () => ({ x: 0, y: 0, w: 1280, h: 768, zoom: 1, mgr: 0 }),
    window: { addEventListener() {}, removeEventListener() {} },
  }, accessors);
  Object.assign(c, {
    formBytes: new Map(),
    parseMenuForms: () => ({}),
    paintCoverLayer: () => 0,
    recordPaintStats: () => {},
    getRbLife: () => null,
    getStorageNotice: () => null,
    dpLoadingStop: () => {},
    releasePatchPolicy: () => {},
    onDisposed: () => {},
    navigateToSelector: () => {},
    rop6ModalActive: () => false,
    rop6GestureCancelHook: null,
  });
  return { c, canvas, ctx2d };
}

/**
 * Run the host-stack install behind Node-safe DOM globals: the asset and tools
 * hosts attach `window`/`document` listeners during construction.
 * @param {() => void} fn
 * @returns {void}
 */
function withHostStackDom(fn) {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousRaf = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  const previousCaf = Object.getOwnPropertyDescriptor(globalThis, 'cancelAnimationFrame');
  const listeners = { window: [], document: [] };
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener(type) { listeners.window.push(type); },
    removeEventListener() {},
  };
  globalThis.document = {
    fonts: {},
    hidden: false,
    body: { appendChild() {} },
    head: { appendChild() {} },
    createElement: () => ({
      style: {},
      dataset: {},
      appendChild() {},
      addEventListener() {},
      remove() {},
      getContext: () => null,
    }),
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener(type) { listeners.document.push(type); },
    removeEventListener() {},
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  try {
    fn();
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
    if (previousRaf) Object.defineProperty(globalThis, 'requestAnimationFrame', previousRaf);
    else delete globalThis.requestAnimationFrame;
    if (previousCaf) Object.defineProperty(globalThis, 'cancelAnimationFrame', previousCaf);
    else delete globalThis.cancelAnimationFrame;
  }
}

const A6_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../public/assets6');
const GAMEUI_INFO_BYTES = readA6('blobs/gameui.png/0.bin');
const HUD_FORM_BYTES = readA6('blobs/gameui.png/1_0.bin');
const HUD_FORM = parseRoP6Form(HUD_FORM_BYTES, { formIndex: 0 });

/**
 * Read one staged Pack-6 blob byte-for-byte.
 * @param {string} rel
 * @returns {Uint8Array}
 */
function readA6(rel) {
  return new Uint8Array(readFileSync(join(A6_DIR, rel)));
}

/**
 * Yield to the microtask/macrotask queues until a condition holds.
 * @param {() => boolean} predicate
 * @param {string} label
 * @returns {Promise<void>}
 */
async function waitForHostStack(predicate, label) {
  for (let i = 0; i < 500; i += 1) {
    if (predicate()) return;
    await new Promise((resolveWait) => setImmediate(resolveWait));
  }
  assert.fail(`timed out waiting for ${label}`);
}

/**
 * Build a play-mode frame/input host fixture whose live play waits on the
 * caller's stub. The trail fingers install before the play-up closures now, so
 * every lift leg must take its trail through the live host object.
 * @param {any} play
 * @param {(c: any, canvas: any) => void} [setup]
 * @returns {{ c: any, canvas: any }}
 */
function createPlayLiftFixture(play, setup) {
  const { c, canvas } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  c.mode = 'play';
  c.play = play;
  c.rop6OverlayTap = () => false;
  if (setup) setup(c, canvas);
  return { c, canvas };
}

/**
 * Point a play release at the menu-up leg.
 * @param {any} c
 */
function armMenuRelease(c) {
  c.hostState.ingame.menu = {};
}

/**
 * Direct ingame-menus host over the real HUD form + a deterministic sprite
 * probe: cut 0 draws at dx 0, cut 1 at dx 40, so the painted x proves which
 * tick the HUD painter passed.
 * @returns {any}
 */
function createIngameHostProbe() {
  const canvas = createHostStackCanvas();
  const draws = [];
  const ctx2d = createHostStackCtx();
  ctx2d.drawImage = (...args) => { draws.push(args); };
  const parsed = {
    header: { imageSetNo: 9 },
    links: [],
    spriteDatas: [{ cuts: [
      { frame: 0, duration: 0, dx: 0, dy: 0, link: 0 },
      { frame: 1, duration: 0, dx: 0, dy: 0, link: 0 },
    ] }],
    frames: [
      { parts: [{ image: 0, dx: 0, dy: 0, link: 0 }] },
      { parts: [{ image: 0, dx: 40, dy: 0, link: 0 }] },
    ],
  };
  const images = new Map([['9/0', { st: 'ready', im: { w: 10, h: 10, rgba: new Uint8Array(400) } }]]);
  const artHost = {
    ctx2d,
    canvas,
    paintCtx: () => ctx2d,
    ensureSprite: () => ({ st: 'ready', parsed }),
    ensureImage: (imageSet, img) => images.get(`${imageSet}/${img}`) ?? { st: 'loading' },
    spriteSets: new Map(),
    images,
    spriteSetsToParsed: () => new Map([[2, parsed]]),
    imageSetOfSprite: (set) => (set === 2 ? 9 : set),
    // Record the settled surface tick as a 40px-per-tick x offset so the
    // HUD tick-progression test can read which tick the painter passed.
    blitSteady: (_slots, _state, origin, tick) => {
      draws.push([null, (origin?.x ?? 0) + (Number.isInteger(tick) ? tick : 0) * 40, origin?.y ?? 0]);
      return 'ready';
    },
    fetchForm: () => ({ st: 'ready', form: HUD_FORM, bytes: HUD_FORM_BYTES }),
    infoBytes: () => GAMEUI_INFO_BYTES,
    tables: () => ({ sheets: {} }),
    drawText: () => 0,
    fontReady: () => false,
    fallbackText() {},
    fallbackRect() {},
    cssOf: () => '#fff',
  };
  const hostState = createRop6HostState({});
  const live = { play: null, tkRun: 0 };
  const host = createRop6IngameMenusHost({
    canvas,
    ctx2d,
    assetsHost: { infoBytes: GAMEUI_INFO_BYTES },
    hostState,
    rop6HostState: hostState,
    rop6FetchForm: () => ({ st: 'ready', form: HUD_FORM, bytes: HUD_FORM_BYTES }),
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    rop6PpCss: () => '#fff',
    rop6PpRect() {},
    rop6PpText() {},
    rop6Txt: null,
    rop6TxtDraw() {},
    rop6TxtFontReady: () => false,
    rop6UiArtHost: () => artHost,
    rop6VpfSteadyBlit: () => 'ready',
    rop6VpfTickFor: (surface) => (surface === 'hud' ? live.tkRun : 0),
    rop6VpfTickNote() {},
    get play() { return live.play; },
    set play(value) { live.play = value; },
    get tkRun() { return live.tkRun; },
    get rop6TkRun() { return live.tkRun; },
  });
  return { host, canvas, draws, live, hostState };
}

test('host stack: a play frontier drag takes the trail through the late-installed finger (no TypeError)', () => {
  const pans = [];
  const { c, canvas } = createPlayLiftFixture({
    waits: () => [],
    status: 'done',
    fieldState: () => ({ loaded: true }),
    fieldPan: (dx, dy) => { pans.push([dx, dy]); return { cam: { x: 11, y: 22 } }; },
    fieldView: () => ({ objects: [] }),
    fieldScreenTap: () => ({ noEvent: true }),
    tutorialState: () => null,
    talentView: () => null,
  });
  c.hostState.ingame.fieldIdle = 30;
  c.rop6PpHudTapAt = () => null;
  const down = { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'touch', buttons: 1 };
  const move = { clientX: 164, clientY: 164, pointerId: 1, pointerType: 'touch', buttons: 1 };
  const up = { clientX: 164, clientY: 164, pointerId: 1, pointerType: 'touch', buttons: 0 };
  c.frameInputHost.onPointerDown(down);
  c.frameInputHost.rop6PpDown(down);
  c.frameInputHost.rop6PpMove(move);
  assert.doesNotThrow(() => c.frameInputHost.onPointerUp(up), 'the frontier pan must call the installed rop6PpTakeTrail');
  assert.equal(canvas.dataset.rop6Fire, 'pan:11,22');
  assert.equal(canvas.dataset.rop6FieldCam, '11,22');
  assert.equal(pans.length, 1);
});

test('host stack: menu, backlog and QTE releases take the trail cleanly through the live host', () => {
  const menu = createPlayLiftFixture({
    waits: () => [],
    status: 'done',
    fieldState: () => ({ loaded: false }),
    tutorialState: () => null,
    talentView: () => null,
  }, (c) => { armMenuRelease(c); });
  const down = { clientX: 300, clientY: 300, pointerId: 7, pointerType: 'touch', buttons: 1 };
  const up = { clientX: 300, clientY: 300, pointerId: 7, pointerType: 'touch', buttons: 0 };
  menu.c.frameInputHost.onPointerDown(down);
  menu.c.frameInputHost.rop6PpDown(down);
  assert.doesNotThrow(() => menu.c.frameInputHost.onPointerUp(up), 'the menu leg must call the installed rop6PpTakeTrail');
  assert.match(menu.canvas.dataset.rop6Fire, /^tap:menu:/);
  assert.match(menu.canvas.dataset.rop6MenuRow, /^miss:/, 'the live menu finger answers the empty menu object');

  const backlog = createPlayLiftFixture({
    waits: () => [],
    status: 'done',
    fieldState: () => ({ loaded: false }),
    tutorialState: () => null,
    talentView: () => null,
  }, (c) => { c.hostState.overlays.backlog.screen = { tap: () => ({ kind: 'none' }) }; });
  backlog.c.frameInputHost.onPointerDown(down);
  backlog.c.frameInputHost.rop6PpDown(down);
  assert.doesNotThrow(() => backlog.c.frameInputHost.onPointerUp(up), 'the backlog leg must call the installed rop6PpTakeTrail');

  const qte = createPlayLiftFixture({
    waits: () => ['qte'],
    status: 'running',
    fieldState: () => ({ loaded: false }),
    tutorialState: () => null,
    talentView: () => null,
  });
  qte.c.frameInputHost.onPointerDown(down);
  qte.c.frameInputHost.rop6PpDown(down);
  assert.doesNotThrow(() => qte.c.frameInputHost.onPointerUp(up), 'the QTE-up leg must call the installed rop6PpTakeTrail');
  assert.match(qte.canvas.dataset.rop6Fire, /^tap:qte/);
});

test('ingame menus host: HUD closes route to the late-installed menu and inventory openers', () => {
  const { host, canvas, live, hostState } = createIngameHostProbe();
  live.play = {
    hudInputs: () => ({ mot: 4 }),
    menuState: () => ({ mot: 4 }),
    closeIngameMenu: () => ({ state: 4 }),
  };
  const openMenu = [];
  const openInven = [];
  host.rop6PpMenuOpen = () => { openMenu.push(true); };
  host.rop6PpInvenOpen = (type) => { openInven.push(type); };
  assert.doesNotThrow(() => host.rop6PpHudMotClose(4));
  assert.match(canvas.dataset.rop6HudTap, /^mot4:state4/);
  assert.deepEqual(openMenu, [true], 'state 4 reopens the pause menu through c.rop6PpMenuOpen');
  live.play.closeIngameMenu = () => ({ state: 2 });
  assert.doesNotThrow(() => host.rop6PpHudMotClose(2));
  assert.match(canvas.dataset.rop6HudTap, /^mot2:state2/);
  assert.deepEqual(openInven, [1], 'state 2 reopens the inventory through c.rop6PpInvenOpen');

  hostState.ingame.menu = {};
  hostState.ingame.menuMode = { row: 1, driver: 'CollectionMenu', screen: { state: { artOpen: true } } };
  const modeCalls = [];
  host.rop6VpfModePaint = (sx, sy) => { modeCalls.push([sx, sy]); };
  assert.doesNotThrow(() => host.rop6PpMenuPaint());
  assert.deepEqual(modeCalls, [[1, 1]], 'the open mode paints through the late-installed c.rop6VpfModePaint');
  assert.doesNotMatch(String(host.menuArtSt), /^threw:/);
});

test('ingame menus host: the HUD painter passes the live tkRun into the art lane', () => {
  const { host, draws, live } = createIngameHostProbe();
  live.play = {
    hudInputs: () => ({ mot: -1 }),
    menuState: () => ({ mot: -1 }),
  };
  drawSet(host, live, draws, 0);
  const x0 = draws.at(-1)[1];
  draws.length = 0;
  live.tkRun = 1;
  drawSet(host, live, draws, 1);
  const x1 = draws.at(-1)[1];
  assert.equal(x1 - x0, 40, 'tick 1 selects the 40px cut, proving the HUD painter reads the HUD form age live');
});

test('host stack: Form 36 fade lanes open at entry, age per frame and close after the last cut', () => {
  const state = createRop6HostState({});
  assert.equal(ROP6_FADE_FORM_ID, 36);
  assert.equal(rop6FadeAge(state, 'mainmenu', 10), -1, 'closed before any entry');
  assert.equal(rop6FadeAge(state, 'ingame', 10), -1);
  assert.equal(rop6FadeSetFor('mainmenu'), 479, 'main-menu entry fade blits set 479');
  assert.equal(rop6FadeSetFor('ingame'), 481, 'in-game entry fade blits set 481');
  assert.deepEqual(rop6FadeSlots('ingame'), [{ set: 481, data: 0 }]);
  assert.equal(rop6NoteFadeOpen(state, 'mainmenu', 100), 100);
  assert.equal(rop6FadeAge(state, 'mainmenu', 100), 0, 'the opening frame is cut 0');
  assert.equal(rop6FadeAge(state, 'mainmenu', 103), 3);
  assert.equal(rop6FadeAge(state, 'mainmenu', 100 + ROP6_FADE_CUTS - 1), ROP6_FADE_CUTS - 1, 'the last cut still paints');
  assert.equal(rop6FadeAge(state, 'mainmenu', 100 + ROP6_FADE_CUTS), -1, 'closed after the sprite-end cut');
  assert.equal(rop6FadeAge(state, 'mainmenu', 99), -1, 'a clock before the open never paints');
  assert.equal(rop6FadeAge(state, 'ingame', 103), -1, 'lanes age independently');
  assert.equal(rop6NoteFadeOpen(state, 'ingame', 200), 200);
  assert.equal(rop6FadeAge(state, 'ingame', 201), 1);
});

test('host stack: device back on the pause lane sounds backbtn_common before closing', () => {
  const sounds = [];
  const { c } = createHostStackFixture({
    titleHosts: { audio: { playUISound: (name) => { sounds.push(name); } } },
  });
  withHostStackDom(() => installRop6HostStack(c));
  c.hostState.ingame.menu = { screen: { menu: { backKey: () => null } } };
  c.rop6CloseOverlayForEscape('pause-menu');
  assert.deepEqual(sounds, ['backbtn_common'], 'the JNI back sound fires once on the pause back lane');
  assert.equal(c.hostState.ingame.menu, null, 'the pause menu still closes');
  sounds.length = 0;
  c.hostState.ingame.inven = {};
  c.rop6CloseOverlayForEscape('inven');
  assert.deepEqual(sounds, ['backbtn_common'], 'the inventory back lane sounds too');
  assert.equal(c.hostState.ingame.inven, null);
});

test('host stack: title drawList settles appear->steady on the form age', async () => {
  const { createRoP6Boot, createRoP6TitleHosts } = await import('../../../src/packs/rop6/host/boot.js');
  const fetchBytes = async (rel) => readA6(rel);
  const fetchJson = async (rel) => JSON.parse(readFileSync(join(A6_DIR, rel), 'utf8'));
  const boot = await createRoP6Boot({ fetchBytes, fetchJson, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: boot.tables, manifest: boot.manifest, surface: { width: 1280, height: 768 },
  });
  hosts.formHost.enterForm(33);
  const at = (tick, reg) => hosts.formHost.drawList(tick).calls.find((call) => call.reg === reg);
  // Vignette @160 (reg 3): slot-0 appear data 7 (19 ticks), then steady
  // data 6 at the remaining tick — age 45 shows cut 26, never raw cut 5.
  assert.equal(at(45, 3).data, 6);
  assert.equal(at(45, 3).cutIdx, 26);
  assert.equal(at(45, 3).state, 1);
  assert.equal(at(10, 3).data, 7, 'still appearing before slot-0 finishes');
  assert.equal(at(10, 3).state, 0);
  // Logo @612 (reg 9): appear data 20 (62 ticks) precedes steady data 19.
  assert.equal(at(45, 9).data, 20);
  assert.equal(at(45, 9).cutIdx, 22);
  assert.equal(at(62, 9).data, 19);
  assert.equal(at(62, 9).tick, 0, 'the steady clock restarts at the remaining tick');
  // Driver visibility: touch prompt hidden until the logo shine moves past
  // its first steady cut; the account group never paints on idle title.
  assert.equal(at(45, 7), undefined, 'touch prompt is driver-hidden during the logo appear');
  assert.equal(at(45, 12), undefined, 'the account group stays hidden on the idle title');
  assert.ok(at(122, 7), 'the touch prompt appears once the logo shine advances');
  // Panel clips ride the calls (credit clips to its panel, not to itself).
  assert.deepEqual(at(45, 6).clip, { x: 494, y: 734, w: 292, h: 34 });
  assert.deepEqual(at(45, 3).clip, { x: 0, y: 0, w: 1280, h: 768 });
});

/**
 * Paint the HUD once and assert the probe's draw landed.
 * @param {any} host
 * @param {any} live
 * @param {any[]} draws
 * @param {number} tick
 */
function drawSet(host, live, draws, tick) {
  live.tkRun = tick;
  host.rop6PpHudPaint();
  assert.ok(draws.length > 0, `the HUD art lane draws at tick ${tick}`);
}

test('host stack: assetsHost.activate warms field 1, the touch set and the SLM records', async () => {
  const { c, canvas } = createHostStackFixture();
  const requests = [];
  c.fetchBytes6 = async (rel) => {
    requests.push(rel);
    return readA6(rel);
  };
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.activate();
  await waitForHostStack(() => c.assetsHost.getField1Bytes() instanceof Uint8Array, 'field-1 SLM record');
  await waitForHostStack(() => canvas.dataset.rop6Field === 'prefetched:1', 'rop6Field dataset');
  await waitForHostStack(() => canvas.dataset.rop6TouchSet === 'resident:135', 'rop6TouchSet dataset');
  assert.ok(requests.includes('blobs/slm.png/0.bin'), 'activate resolves the SLM index');
  assert.ok(requests.includes('blobs/slm.png/1_1.bin'), 'activate loads rop6SlmRecord(1)');
  assert.ok(requests.includes('blobs/sprite.png/1_135.bin'), 'activate loads the touch sprite set');
  assert.ok(c.assetsHost.rop6SpriteMap.get(0x87), 'the touch sprite set is parsed into the sprite map');
  assert.equal(requests.some((rel) => /^\d+$/.test(rel)), false, 'activate never requests a raw numeric key');
});

test('host stack: form art prefetches sprite sets through artPrefetchGate, never raw set keys', async () => {
  const { c } = createHostStackFixture();
  const requests = [];
  const pending = new Map();
  c.fetchBytes6 = async (rel) => {
    requests.push(rel);
    if (/^blobs\/sprite\.png\/1_\d+\.bin$/.test(rel)) {
      await new Promise((release) => { pending.set(rel, release); });
    }
    return readA6(rel);
  };
  withHostStackDom(() => installRop6HostStack(c));
  const rec = c.assetsHost.rop6FetchForm(27);
  await waitForHostStack(() => rec.st === 'ready', 'form 28 bytes');
  const tree = createRop6FormTree(rec.form, { formBytes: rec.bytes, infoBytes: c.assetsHost.infoBytes });
  const sets = tree.requiredSpriteSets();
  assert.ok(sets.length > 0, 'form 28 needs sprite art');
  await waitForHostStack(() => sets.every((s) => pending.has(`blobs/sprite.png/1_${s}.bin`)), 'art gate sprite loads');
  const expected = sets.map((s) => `blobs/sprite.png/1_${s}.bin`).sort();
  const spriteRequests = requests.filter((rel) => rel.startsWith('blobs/sprite.png/'));
  assert.deepEqual(spriteRequests.sort(), expected, 'every required set loads from blobs/sprite.png/1_<set>.bin');
  assert.equal(requests.some((rel) => /^\d+$/.test(rel)), false, 'the shared form gate never receives a raw sprite-set key');
  assert.ok(requests.includes('blobs/gameui.png/1_27.bin'));
  for (const setNo of sets) c.assetsHost.rop6VpfSpriteEnsure(setNo);
  assert.equal(requests.filter((rel) => rel.startsWith('blobs/sprite.png/')).length, sets.length, 'rop6VpfSpriteEnsure joins the gate in-flight loads');
  for (const release of pending.values()) release();
  await waitForHostStack(() => c.artPrefetchGate.isReady(String(rec.form.formId)), 'art gate ready');
  for (const setNo of sets) assert.equal(c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st, 'ready');
  assert.doesNotThrow(() => c.assetsHost.clearIdCaches());
  assert.equal(c.artPrefetchGate.isReady(String(rec.form.formId)), false, 'clearIdCaches invalidates the art gate');
});

test('host stack: a rejected form fetch settles rop6FormWait as refused with fetchFailed', async () => {
  const { c } = createHostStackFixture();
  c.fetchBytes6 = async (rel) => {
    if (rel === 'blobs/gameui.png/1_13.bin') throw new Error('refused-by-test-form');
    return readA6(rel);
  };
  withHostStackDom(() => installRop6HostStack(c));
  const rec = await c.assetsHost.rop6FormWait(13);
  assert.equal(rec.st, 'refused');
  assert.equal(rec.fetchFailed, true, 'the failed blob is classified for the online retry lane');
  assert.match(rec.why, /refused-by-test-form/);
});

test('host stack: finish starts the font/SLM prefetch and plugin dispose restores the previous-session cleanup', () => {
  const src = readFileSync(new URL('../../../src/packs/rop6/index.js', import.meta.url), 'utf8');
  assert.match(
    src,
    /c\.rop6TitleAccountLoadGate\(\);\n\s+c\.assetsHost\.rop6DpFontStart\(\);\n\s+x\.stopLoading\(\);\n\s+c\.assetsHost\.activate\(\);\n\s+publishRop6LandingStatus\(c\.notify, 'title'\);.*\n\s+c\.frameInputHost\.start\(\);/u,
    'font prefetch precedes the loading stop; field/touch prefetch precedes the frame loop; [P6-STATUS] the title landing clears the boot loading line before the loop starts',
  );
  assert.match(
    src,
    /dispose\(\) \{\n\s+if \(disposed\) return;\n\s+disposed = true;\n\s+rop6DisposePreviousSession\(\);\n\s+activeHost\?\.issueRequest\?\.\(\);\n\s+activeHost = null;\n\s+\},/u,
    'dispose tears the previous session down before invalidating the active host',
  );
});

test('host stack: every pointer handler is mounted as a live function on the frame/input host and session', () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  const frameHandlers = [
    'onPointerDown', 'onPointerUp', 'onPointerMove', 'onPointerCancel',
    'rop6PpDown', 'rop6PpMove', 'rop6PpCancel', 'rop6PpUpClear',
    'rop6EpDown', 'rop6EpMove', 'rop6EpCancel', 'rop6PpOnResize', 'rop6PpTakeTrail',
  ];
  for (const key of frameHandlers) {
    assert.equal(typeof c.frameInputHost[key], 'function', `frameInputHost.${key} must be wired`);
  }
  const sessionHandlers = [
    'rop6TlOnDown', 'rop6TlOnMove', 'rop6TlOnCancel',
    'rop6TqDown', 'rop6TqCancel', 'rop6QxDown', 'rop6QxMove', 'rop6QxUp',
  ];
  for (const key of sessionHandlers) {
    assert.equal(typeof c[key], 'function', `session.${key} must be wired`);
  }
});

test('host stack: the shell exposes the backlog, collection, transfer and theater handles', () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  for (const key of ['_rop6Backlog', '_rop6Collection', '_rop6Transfer', '_rop6Theater']) {
    assert.equal(typeof c.shell[key], 'object', `shell.${key} must be mounted`);
    assert.notEqual(c.shell[key], null, `shell.${key} must not be null`);
  }
  assert.equal(c.shell._rop6Backlog.isOpen(), false);
  assert.equal(c.shell._rop6Collection.state().mounted, false);
});

test('host stack: assetsHost.infoBytes is a live getter, not a snapshot', async () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  assert.equal(c.assetsHost.infoBytes, null, 'the info blob starts unloaded');
  const bytes = await c.assetsHost.rop6InfoEnsure();
  assert.ok(bytes instanceof Uint8Array, 'the info ensure resolves the fetched bytes');
  assert.equal(c.assetsHost.infoBytes, bytes, 'the getter reads the installed cache value live');
  assert.equal(c.assetsHost.menuForms, null, 'menu forms also stay a live null until fetched');
});

test('host stack: ingameMenusHost.rop6SyncForm pushes and closes the shared form stack', () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  const out = c.ingameMenusHost.rop6SyncForm('inven', true, { kind: 'Inven' });
  assert.equal(out, c.hostState.formStack, 'the reconciler returns the same form stack');
  assert.equal(c.hostState.formStack.top().key, 'inven', 'the active key is pushed');
  c.ingameMenusHost.rop6SyncForm('inven', false);
  assert.equal(c.hostState.formStack.top(), null, 'deactivating the key closes it');
});

test('host stack: the fixed tick body and session dispose run cleanly with zero throws', () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  assert.equal(c.frameInputHost.rop6TkTickBody(), true, 'the fixed tick body completes a title frame');
  assert.doesNotThrow(() => c.frameInputHost.rop6SessionDispose());
  assert.doesNotThrow(() => c.frameInputHost.rop6SessionDispose(), 'a repeated dispose is idempotent');
});

test('host stack: hub taps and CI shop intents route UI sounds through the overlays host', async () => {
  const sounds = [];
  const { c, canvas } = createHostStackFixture({
    titleHosts: { audio: { playUISound: (name) => { sounds.push(name); } } },
  });
  c.fetchBytes6 = async (rel) => readA6(rel);
  withHostStackDom(() => installRop6HostStack(c));
  await c.assetsHost.rop6InfoEnsure();
  const form2 = await c.assetsHost.rop6FormWait(2);
  assert.equal(form2.st, 'ready', 'form 3 (index 2) stages CommonPop');
  const form24 = await c.assetsHost.rop6FormWait(24);
  assert.equal(form24.st, 'ready', 'form 25 (index 24) stages the linked hub sounds');
  c.play = {};
  c.hostState.hub.current = {
    hub: {
      visible: [],
      tap: () => ({ hit: 'm_pnlTouch_ContinueBtn', intents: [] }),
    },
  };
  assert.doesNotThrow(() => c.hubMenusHost.hubTap(10, 10), 'hubTap calls c.uiSoundLinked, not the absent c.rop6UiSoundLinked');
  assert.equal(canvas.dataset.rop6MainmenuHit, 'm_pnlTouch_ContinueBtn');
  assert.deepEqual(sounds, ['main_menu_continue_btn'], 'the form-24 linked continue sound reaches title audio');
  assert.doesNotThrow(() => c.hubMenusHost.ciIntent({ type: 'shop-popup', slot: 0 }), 'shop-popup calls c.uiSound');
  assert.doesNotThrow(() => c.hubMenusHost.ciIntent({ type: 'shop-select', slot: 0, sound: 'shop_select' }), 'shop-select calls c.uiSound');
  assert.deepEqual(sounds, ['main_menu_continue_btn', 'popup_center_show', 'shop_select']);
  assert.doesNotThrow(() => c.overlaysHost.uiSoundLinked(24, 'm_pnlTouch_MistTheaterBtn'));
  assert.equal(sounds.at(-1), 'main_menu_theater_btn', 'overlaysHost.uiSoundLinked reads linked sounds from form 24');
});

const ROP6_SRC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/packs/rop6');

/**
 * @param {string} dir
 * @returns {string[]}
 */
function collectRop6JsSources(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectRop6JsSources(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('host stack: ScreenRate dataset publishes under rop6ScreenRate, never dataset.hostState', async () => {
  const { c, canvas } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  c.boot.lateReady = () => true;
  c.play = {
    netLogin: () => ({ ok: true, steps: [] }),
    screenRateGate: () => ({ chosen: 0, fullview: 0, serverFlag: 1 }),
  };
  c.hubMenusHost.titleStateCheck();
  assert.equal(c.mode, 'screenrate', 'a fresh chosen==0 with the T4 flag enters ScreenRate');
  assert.match(canvas.dataset.rop6ScreenRate, /^pending:31:/, 'the pending mount lands on the rop6ScreenRate key');
  assert.ok(c.hostState.hub.screenRate && typeof c.hostState.hub.screenRate === 'object', 'the host state owns the live mount');
  assert.deepEqual(c.hostState.hub.screenRate.gate, { chosen: 0, fullview: 0, serverFlag: 1 });
  assert.equal(c.hostState.hub.screenRate.route, null, 'the mount itself waits for the frame loop');
  assert.equal(Object.hasOwn(canvas.dataset, 'hostState'), false, 'dataset.hostState is never touched or created');

  c.hubMenusHost.screenRateFrame();
  assert.match(canvas.dataset.rop6ScreenRate, /^pending:31:/, 'a still-loading form keeps the pending line');
  assert.equal(Object.hasOwn(canvas.dataset, 'hostState'), false, 'the loading frame never writes dataset.hostState');

  await new Promise((done) => setImmediate(done));
  c.rb.net.may = () => false;
  c.hubMenusHost.screenRateFrame();
  assert.match(canvas.dataset.rop6ScreenRate, /^refused:rop6-screenrate-blobs:/, 'the refusal branch lands on the same key');
  assert.match(c.hostState.hub.screenRate.refusal, /^rop6-screenrate-blobs:/);
  assert.equal(Object.hasOwn(canvas.dataset, 'hostState'), false, 'the refusal branch never writes dataset.hostState');

  const offenders = collectRop6JsSources(ROP6_SRC_DIR)
    .filter((file) => /dataset\.hostState|DsSet\('hostState/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, [], 'no rop6 source writes host state into the dataset');
});
