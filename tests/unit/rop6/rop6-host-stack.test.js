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
import {
  clearRop6EntryModal, hasRop6EntryModal, openRop6EntryModal,
} from '../../../src/packs/rop6/host/entry-modal.js';
import { createRop6IngameMenusHost } from '../../../src/packs/rop6/host/ingame-menus.js';
import { createRop6FormTree } from '../../../src/packs/rop6/ui/form-tree.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRoP6SlmResolver, parseRoP6Field } from '../../../src/packs/rop6/render/field.js';
import { roP6CutAtTick, rop6CutPeriodTicks } from '../../../src/packs/rop6/render/spritestate.js';
import { rop6CachedFormArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { Rop6FrameImageCache } from '../../../src/packs/rop6/host/ui-image-cache.js';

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

test('host stack: Form 36 fade helpers are offline initial fade probes only', () => {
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

test('host stack: HUD form 0 warms INTRO and REST images only after sprite metadata lands', async () => {
  const { c } = createHostStackFixture();
  const imageCalls = [];
  const menuPairs = ['2/0', '2/2', '2/3', '2/4', '2/5', '2/6', '2/7', '2/8'];
  const backPairs = ['6/2', '6/0'];
  const pendingSprites = new Map();
  let holdSprites = true;
  c.fetchBytes6 = async (rel) => {
    if (holdSprites && /^blobs\/sprite\.png\/1_\d+\.bin$/.test(rel)) {
      await new Promise((release) => { pendingSprites.set(rel, release); });
    }
    return readA6(rel);
  };
  c.boot.assets.loadImage = async (imageSet, img) => {
    imageCalls.push(`${imageSet}/${img}`);
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  withHostStackDom(() => installRop6HostStack(c));
  imageCalls.length = 0;
  const rec = c.assetsHost.rop6FetchForm(0);
  await waitForHostStack(() => rec.st === 'ready', 'HUD form bytes');
  const tree = createRop6FormTree(rec.form, { formBytes: rec.bytes, infoBytes: c.assetsHost.infoBytes });
  const sets = tree.requiredSpriteSets();
  assert.ok(sets.length > 0, 'the HUD form needs sprite art');
  await waitForHostStack(
    () => sets.every((setNo) => pendingSprites.has(`blobs/sprite.png/1_${setNo}.bin`)),
    'HUD sprite loads',
  );
  assert.deepEqual(imageCalls, [], 'no HUD image warms before the sprite metadata lands');
  holdSprites = false;
  for (const release of pendingSprites.values()) release();
  await waitForHostStack(
    () => imageCalls.length >= 33
      && [...menuPairs, ...backPairs].every((pair) => c.assetsHost.rop6VpfImages.get(pair)?.st === 'ready'),
    'HUD images warmed',
  );
  const distinct = [...new Set(imageCalls)];
  assert.equal(imageCalls.length, 33, 'every warmed HUD image pair is requested exactly once');
  assert.equal(distinct.length, 33, 'the HUD warm covers 33 distinct image pairs');
  for (const pair of [...menuPairs, ...backPairs]) {
    assert.ok(distinct.includes(pair), `the HUD warm includes ${pair}`);
  }
  c.assetsHost.rop6FetchForm(0);
  const repeated = await c.assetsHost.rop6FormWait(0);
  assert.equal(repeated.st, 'ready', 'a repeated HUD load stays ready');
  // One macrotask turn lets any queued repeat warm run without a clock
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.equal(imageCalls.length, 33, 'repeat HUD loads request no duplicate images');
  assert.equal(new Set(imageCalls).size, 33, 'repeat HUD loads keep 33 distinct image pairs');
});

test('host stack: a refused HUD image warm leaves the HUD form ready without duplicates', async () => {
  const { c } = createHostStackFixture();
  const imageCalls = [];
  const unhandled = [];
  const onUnhandledRejection = (reason) => { unhandled.push(reason); };
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = async (imageSet, img) => {
    const pair = `${imageSet}/${img}`;
    imageCalls.push(pair);
    if (pair === '2/0') throw new Error('refused-by-test-image');
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  process.on('unhandledRejection', onUnhandledRejection);
  try {
    withHostStackDom(() => installRop6HostStack(c));
    imageCalls.length = 0;
    const rec = await c.assetsHost.rop6FormWait(0);
    assert.equal(rec.st, 'ready', 'the HUD form loads before its images warm');
    await waitForHostStack(
      () => imageCalls.length >= 33 && c.assetsHost.rop6VpfImages.get('2/0')?.st === 'refused',
      'HUD image warm refusal',
    );
    // One macrotask turn lets a stray rejection surface without a clock
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.equal(rec.st, 'ready', 'a refused HUD image does not poison the HUD form');
    assert.equal(c.assetsHost.rop6VpfImages.get('2/2')?.st, 'ready', 'the HUD warm continues past a refused image');
    assert.equal(imageCalls.length, 33, 'a refused HUD image is requested exactly once');
    assert.equal(new Set(imageCalls).size, 33, 'the refused HUD warm keeps 33 distinct image pairs');
    assert.ok(imageCalls.includes('2/0'), 'the refused image is the menu image under test');
    const repeated = await c.assetsHost.rop6FormWait(0);
    assert.equal(repeated.st, 'ready', 'the HUD form stays ready after the refused warm');
    // One macrotask turn lets any queued repeat warm run without a clock
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.equal(imageCalls.length, 33, 'repeating the HUD load after a refusal requests no duplicate images');
    assert.deepEqual(unhandled, [], 'the refused HUD image raises no unhandled rejection');
  } finally {
    process.off('unhandledRejection', onUnhandledRejection);
  }
});

/** Named leading slots warmed for the hidden mission banner at form index 5. */
const FORM5_WARM_CELLS = Object.freeze([
  Object.freeze({ name: '_sgMissionBack', slots: 3 }),
  Object.freeze({ name: '_sprMissionComp', slots: 1 }),
]);

/** Named leading slots warmed for the hidden item popup at form index 14. */
const FORM14_WARM_CELLS = Object.freeze([
  Object.freeze({ name: '_sgPopBack0', slots: 3 }),
  Object.freeze({ name: '_sgPopBack1', slots: 3 }),
  Object.freeze({ name: '_sgItemBack', slots: 3 }),
  Object.freeze({ name: '_sgUpStr', slots: 3 }),
  Object.freeze({ name: '_sgNew', slots: 3 }),
]);

/**
 * Scoped slots for one real form read through the corrected art tree.
 * @param {number} formIndex
 * @param {ReadonlyArray<{ name: string, slots: number }>} cells
 * @returns {Array<{ set: number, data: number }>}
 */
function scopedWarmSlots(formIndex, cells) {
  const bytes = readA6(`blobs/gameui.png/1_${formIndex}.bin`);
  const form = parseRoP6Form(bytes, { formIndex });
  const art = rop6CachedFormArt({ st: 'ready', form, bytes }, GAMEUI_INFO_BYTES);
  assert.ok(art?.slotsByName, `form ${formIndex} art tree resolves`);
  const slots = [];
  for (const cell of cells) {
    const named = art.slotsByName.get(cell.name)?.slice(0, cell.slots) ?? [];
    const scoped = named.filter((slot) => slot && Number.isInteger(slot.set)
      && slot.set >= 0 && slot.set < 0xffff);
    assert.ok(scoped.length > 0, `form ${formIndex} cell ${cell.name} names a valid slot`);
    slots.push(...scoped);
  }
  return slots;
}

/**
 * Distinct warmed image pairs expected from the scoped slots of one real form.
 * @param {number} formIndex
 * @param {ReadonlyArray<{ name: string, slots: number }>} cells
 * @returns {string[]}
 */
function expectedWarmPairs(formIndex, cells) {
  const pairs = new Set();
  const parsedBySet = new Map();
  for (const slot of scopedWarmSlots(formIndex, cells)) {
    if (!parsedBySet.has(slot.set)) {
      const spriteBytes = readA6(`blobs/sprite.png/1_${slot.set}.bin`);
      parsedBySet.set(slot.set, parseRoP6SpriteSet(spriteBytes, slot.set));
    }
    const parsed = parsedBySet.get(slot.set);
    const imageSetNo = parsed.header.imageSetNo;
    const cuts = parsed.spriteDatas?.[slot.data]?.cuts;
    if (!Array.isArray(cuts)) continue;
    for (const cut of cuts) {
      const parts = parsed.frames?.[cut?.frame]?.parts;
      if (!Array.isArray(parts)) continue;
      for (const part of parts) {
        if (Number.isInteger(part?.image) && part.image >= 0) {
          pairs.add(`${imageSetNo}/${part.image}`);
        }
      }
    }
  }
  return [...pairs];
}

/**
 * Fetch one form while its sprite metadata is held and not yet released.
 * @param {number} formIndex
 * @param {ReadonlyArray<{ name: string, slots: number }>} cells
 * @returns {Promise<{ c: any, rec: any, imageCalls: string[], expected: string[], releaseSprites: () => void }>}
 */
async function prepareHeldForm(formIndex, cells) {
  const { c } = createHostStackFixture();
  const imageCalls = [];
  const pendingSprites = new Map();
  let holdSprites = true;
  let released = false;
  const releaseSprites = () => {
    if (released) return;
    released = true;
    holdSprites = false;
    for (const release of pendingSprites.values()) release();
  };
  c.fetchBytes6 = async (rel) => {
    if (holdSprites && /^blobs\/sprite\.png\/1_\d+\.bin$/.test(rel)) {
      await new Promise((release) => { pendingSprites.set(rel, release); });
    }
    return readA6(rel);
  };
  c.boot.assets.loadImage = async (imageSet, img) => {
    imageCalls.push(`${imageSet}/${img}`);
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  withHostStackDom(() => installRop6HostStack(c));
  imageCalls.length = 0;
  const expected = expectedWarmPairs(formIndex, cells);
  assert.ok(expected.length > 0, `form ${formIndex} scoped slots name real image pairs`);
  const rec = c.assetsHost.rop6FetchForm(formIndex);
  await waitForHostStack(() => rec.st === 'ready', `form ${formIndex} bytes`);
  const tree = createRop6FormTree(rec.form, { formBytes: rec.bytes, infoBytes: c.assetsHost.infoBytes });
  const sets = tree.requiredSpriteSets();
  await waitForHostStack(
    () => sets.every((setNo) => pendingSprites.has(`blobs/sprite.png/1_${setNo}.bin`)),
    `form ${formIndex} sprite loads`,
  );
  assert.deepEqual(imageCalls, [], `no form ${formIndex} image warms before sprite metadata lands`);
  return { c, rec, imageCalls, expected, releaseSprites };
}

/**
 * Fetch one form while sprite metadata is held and release it afterwards.
 * @param {number} formIndex
 * @param {ReadonlyArray<{ name: string, slots: number }>} cells
 * @returns {Promise<{ c: any, rec: any, imageCalls: string[], expected: string[], releaseSprites: () => void }>}
 */
async function warmHeldForm(formIndex, cells) {
  const held = await prepareHeldForm(formIndex, cells);
  held.releaseSprites();
  await waitForHostStack(
    () => held.expected.every((pair) => held.c.assetsHost.rop6VpfImages.get(pair)?.st === 'ready'),
    `form ${formIndex} images warmed`,
  );
  return held;
}

test('host stack: forms 5 and 14 warm only scoped images after sprite metadata lands', async () => {
  const scenarios = [[5, FORM5_WARM_CELLS], [14, FORM14_WARM_CELLS]];
  for (const [formIndex, cells] of scenarios) {
    const { c, rec, imageCalls, expected } = await warmHeldForm(formIndex, cells);
    assert.equal(rec.st, 'ready', `form ${formIndex} blob loads before its images warm`);
    assert.deepEqual([...imageCalls].sort(), [...expected].sort(), `form ${formIndex} warms exactly the scoped pairs`);
    assert.equal(new Set(imageCalls).size, imageCalls.length, `every form ${formIndex} pair is requested once`);
    for (const pair of expected) {
      assert.equal(c.assetsHost.rop6VpfImages.get(pair)?.st, 'ready', `form ${formIndex} pair ${pair} lands ready`);
    }
    c.assetsHost.rop6FetchForm(formIndex);
    const repeated = await c.assetsHost.rop6FormWait(formIndex);
    assert.equal(repeated.st, 'ready', `a repeated form ${formIndex} load stays ready`);
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.deepEqual([...imageCalls].sort(), [...expected].sort(), `repeat form ${formIndex} loads warm no new pairs`);
  }
});

test('host stack: refused sprite metadata leaves forms 5 and 14 ready with no image warm', async () => {
  const { c } = createHostStackFixture();
  const imageCalls = [];
  const unhandled = [];
  const onUnhandledRejection = (reason) => { unhandled.push(reason); };
  c.fetchBytes6 = async (rel) => {
    if (/^blobs\/sprite\.png\/1_\d+\.bin$/.test(rel)) throw new Error('refused-by-test-sprite');
    return readA6(rel);
  };
  c.boot.assets.loadImage = async (imageSet, img) => {
    imageCalls.push(`${imageSet}/${img}`);
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  process.on('unhandledRejection', onUnhandledRejection);
  try {
    withHostStackDom(() => installRop6HostStack(c));
    imageCalls.length = 0;
    const scenarios = [[5, FORM5_WARM_CELLS], [14, FORM14_WARM_CELLS]];
    for (const [formIndex, cells] of scenarios) {
      const rec = await c.assetsHost.rop6FormWait(formIndex);
      assert.equal(rec.st, 'ready', `form ${formIndex} loads despite refused sprite metadata`);
      const scopedSets = [...new Set(scopedWarmSlots(formIndex, cells).map((slot) => slot.set))];
      await waitForHostStack(
        () => scopedSets.every((setNo) => c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'refused'),
        `form ${formIndex} sprite refusal`,
      );
      await new Promise((resolveFlush) => setImmediate(resolveFlush));
      assert.deepEqual(imageCalls, [], `form ${formIndex} warms no images without sprite metadata`);
    }
    assert.deepEqual(unhandled, [], 'refused sprite metadata raises no unhandled rejection');
  } finally {
    process.off('unhandledRejection', onUnhandledRejection);
  }
});

test('host stack: clearing ID caches while form 5 metadata loads prevents obsolete warms', async () => {
  const held = await prepareHeldForm(5, FORM5_WARM_CELLS);
  const { c, imageCalls, expected } = held;
  const scopedSets = [...new Set(scopedWarmSlots(5, FORM5_WARM_CELLS).map((slot) => slot.set))];
  await waitForHostStack(
    () => scopedSets.every((setNo) => c.assetsHost.rop6VpfSpriteSets.get(setNo)),
    'scoped sprite records',
  );
  const oldRecords = scopedSets.map((setNo) => c.assetsHost.rop6VpfSpriteSets.get(setNo));
  c.assetsHost.clearIdCaches();
  held.releaseSprites();
  await waitForHostStack(
    () => oldRecords.every((spriteRec) => spriteRec?.st === 'ready'),
    'held sprite records complete',
  );
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(imageCalls, [], 'no obsolete form 5 images warm after the clear');
  for (const setNo of scopedSets) {
    assert.equal(c.assetsHost.rop6VpfSpriteSets.get(setNo), undefined, `scoped set ${setNo} does not resurrect`);
  }
  for (const pair of expected) {
    assert.equal(c.assetsHost.rop6VpfImages.get(pair), undefined, `expected pair ${pair} stays unwarmed`);
  }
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

/**
 * Slot groups by control name for one real form blob.
 * @param {number} formIndex
 * @returns {Map<string, Array<{ set: number, data: number }>>}
 */
function realFormSlotsByName(formIndex) {
  const bytes = readA6(`blobs/gameui.png/1_${formIndex}.bin`);
  const form = parseRoP6Form(bytes, { formIndex });
  const art = rop6CachedFormArt({ st: 'ready', form, bytes }, GAMEUI_INFO_BYTES);
  assert.ok(art?.slotsByName, `form ${formIndex} art tree resolves`);
  return art.slotsByName;
}

/**
 * First tick in one sprite data period whose frame parts pass the test.
 * @param {any} parsed
 * @param {number} dataIdx
 * @param {(parts: any[]) => boolean} predicate
 * @returns {number}
 */
function firstTickWithParts(parsed, dataIdx, predicate) {
  const cuts = parsed?.spriteDatas?.[dataIdx]?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return -1;
  const period = rop6CutPeriodTicks(cuts);
  for (let tick = 0; tick < period; tick += 1) {
    const frame = parsed.frames[cuts[roP6CutAtTick(cuts, tick)].frame];
    if (frame && Array.isArray(frame.parts) && predicate(frame.parts)) return tick;
  }
  return -1;
}

test('host stack: an empty exit cut is ready and requests no image while unavailable work stays loading or refused', async () => {
  const { c, ctx2d } = createHostStackFixture();
  const draws = [];
  const imageCalls = [];
  let imageFails = false;
  ctx2d.drawImage = (...args) => { draws.push(args); };
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = async (imageSet, img) => {
    imageCalls.push(`${imageSet}/${img}`);
    if (imageFails) throw new Error('refused-by-test-image');
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  withHostStackDom(() => installRop6HostStack(c));

  const parsed11 = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_11.bin'), 11);
  const cuts11 = parsed11.spriteDatas[2].cuts;
  const emptyFrame = parsed11.frames[cuts11[roP6CutAtTick(cuts11, 10)].frame];
  assert.ok(emptyFrame && Array.isArray(emptyFrame.parts), 'sprite set 11 data 2 resolves at elapsed 10');
  assert.equal(emptyFrame.parts.length, 0, 'sprite set 11 data 2 at elapsed 10 is an empty exit cut');

  const popBack = [...realFormSlotsByName(14).entries()]
    .map(([name, slots]) => ({ name, slots }))
    .find(({ slots }) => slots?.[2]?.set === 11 && slots?.[2]?.data === 2);
  assert.ok(popBack, 'real form 14 names sprite set 11 data 2 in an exit slot');
  c.assetsHost.rop6VpfSpriteEnsure(11);
  await waitForHostStack(
    () => c.assetsHost.rop6VpfSpriteSets.get(11)?.st === 'ready',
    'sprite set 11 metadata',
  );
  draws.length = 0;
  imageCalls.length = 0;
  const emptyResult = c.assetsHost.rop6VpfSteadyBlit(popBack.slots, 2, { x: 0, y: 0 }, 10);
  assert.equal(emptyResult, 'ready', 'an empty exit cut is ready rather than loading');
  assert.deepEqual(draws, [], 'an empty exit cut blits no image');
  assert.deepEqual(imageCalls, [], 'an empty exit cut requests no image');

  // The comparable Form 6 mission back exit lane shares the empty cut shape
  const missionSlots = realFormSlotsByName(5).get('_sgMissionBack');
  const exitSlot = missionSlots?.[2];
  assert.ok(
    exitSlot && Number.isInteger(exitSlot.set) && exitSlot.set >= 0 && exitSlot.set < 0xffff
      && Number.isInteger(exitSlot.data) && exitSlot.data >= 0,
    'real form 6 mission back names a valid exit slot',
  );
  const bannerParsed = parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${exitSlot.set}.bin`), exitSlot.set);
  const bannerTick = firstTickWithParts(bannerParsed, exitSlot.data, (parts) => parts.length === 0);
  assert.ok(bannerTick >= 0, 'form 6 mission back exit data has an empty cut');
  c.assetsHost.rop6VpfSpriteEnsure(exitSlot.set);
  await waitForHostStack(
    () => c.assetsHost.rop6VpfSpriteSets.get(exitSlot.set)?.st === 'ready',
    'form 6 exit sprite metadata',
  );
  draws.length = 0;
  imageCalls.length = 0;
  const bannerResult = c.assetsHost.rop6VpfSteadyBlit(missionSlots, 2, { x: 0, y: 0 }, bannerTick);
  assert.equal(bannerResult, 'ready', 'the form 6 empty exit cut is ready');
  assert.deepEqual(draws, [], 'the form 6 empty exit cut blits no image');
  assert.deepEqual(imageCalls, [], 'the form 6 empty exit cut requests no image');

  // A genuinely live cut stays loading while its image loads and refused after it fails
  const liveTick = firstTickWithParts(parsed11, 2, (parts) => parts.length > 0);
  assert.ok(liveTick >= 0, 'sprite set 11 data 2 has a non-empty cut');
  const liveFrame = parsed11.frames[cuts11[roP6CutAtTick(cuts11, liveTick)].frame];
  const livePair = `${parsed11.header.imageSetNo}/${liveFrame.parts[0].image}`;
  const loadingResult = c.assetsHost.rop6VpfSteadyBlit(popBack.slots, 2, { x: 0, y: 0 }, liveTick);
  assert.equal(loadingResult, 'loading', 'a non-empty exit cut with a loading image stays loading');
  await waitForHostStack(
    () => c.assetsHost.rop6VpfImages.get(livePair)?.st === 'ready',
    'live exit image',
  );
  c.assetsHost.rop6VpfImages.clear();
  imageFails = true;
  const retryResult = c.assetsHost.rop6VpfSteadyBlit(popBack.slots, 2, { x: 0, y: 0 }, liveTick);
  assert.equal(retryResult, 'loading', 'a refused image attempt starts as loading');
  await waitForHostStack(
    () => c.assetsHost.rop6VpfImages.get(livePair)?.st === 'refused',
    'refused exit image',
  );
  const refusedResult = c.assetsHost.rop6VpfSteadyBlit(popBack.slots, 2, { x: 0, y: 0 }, liveTick);
  assert.match(refusedResult, /^refused:/, 'a cut whose image refused stays refused');
});

/**
 * Distinct image pairs across every cut of set 2 data 0 (real blob facts).
 * @param {any} parsed
 * @returns {string[]}
 */
function set2Data0ImagePairs(parsed) {
  const imageSetNo = parsed.header.imageSetNo;
  const pairs = new Set();
  for (const cut of parsed.spriteDatas[0].cuts) {
    const parts = parsed.frames[cut.frame]?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (Number.isInteger(part?.image) && part.image >= 0) pairs.add(`${imageSetNo}/${part.image}`);
    }
  }
  return [...pairs];
}

/**
 * First tick selecting one cut index of a sprite data.
 * @param {any} parsed
 * @param {number} dataIdx
 * @param {number} wantCut
 * @returns {number}
 */
function tickForCutIndex(parsed, dataIdx, wantCut) {
  const cuts = parsed.spriteDatas[dataIdx].cuts;
  const period = rop6CutPeriodTicks(cuts);
  for (let tick = 0; tick < period; tick += 1) {
    if (roP6CutAtTick(cuts, tick) === wantCut) return tick;
  }
  return -1;
}

test('host stack: steady blit prefetches every cut and falls back to the nearest earlier ready cut', async () => {
  const { c, ctx2d } = createHostStackFixture();
  const draws = [];
  const imageCalls = [];
  ctx2d.drawImage = (...args) => { draws.push(args); };
  ctx2d.translate = () => {};
  ctx2d.scale = () => {};
  ctx2d.rotate = () => {};
  const parsed2 = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_2.bin'), 2);
  const imageSet2 = parsed2.header.imageSetNo;
  const distinctPairs = set2Data0ImagePairs(parsed2);
  // Cut 4 is the first cut needing image 5; holding 5/6/7 loading leaves
  // cuts 0-3 ready while the active cut (and its later siblings) load.
  const heldPairs = new Set([`${imageSet2}/5`, `${imageSet2}/6`, `${imageSet2}/7`]);
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = async (imageSet, img) => {
    const pair = `${imageSet}/${img}`;
    imageCalls.push(pair);
    if (heldPairs.has(pair)) await new Promise(() => {});
    const size = 40 + img;
    return { w: size, h: size, rgba: new Uint8Array(4) };
  };
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.rop6VpfSpriteEnsure(2);
  await waitForHostStack(
    () => c.assetsHost.rop6VpfSpriteSets.get(2)?.st === 'ready',
    'sprite set 2 metadata',
  );
  const tick4 = tickForCutIndex(parsed2, 0, 4);
  assert.ok(tick4 >= 0, 'set 2 data 0 reaches cut 4');
  draws.length = 0;
  imageCalls.length = 0;
  const cold = c.assetsHost.rop6VpfSteadyBlit([{ set: 2, data: 0 }], 0, { x: 0, y: 0 }, tick4);
  assert.equal(cold, 'loading', 'a cold active cut stays loading while sibling cuts prefetch');
  for (const pair of distinctPairs) {
    assert.ok(imageCalls.includes(pair), `the first draw prefetches ${pair} from a sibling cut`);
  }
  await waitForHostStack(
    () => [`${imageSet2}/0`, `${imageSet2}/2`, `${imageSet2}/3`, `${imageSet2}/4`, `${imageSet2}/8`]
      .every((pair) => c.assetsHost.rop6VpfImages.peek(pair)?.st === 'ready'),
    'cuts 0-3 images ready',
  );
  draws.length = 0;
  const fellBack = c.assetsHost.rop6VpfSteadyBlit([{ set: 2, data: 0 }], 0, { x: 0, y: 0 }, tick4);
  assert.equal(fellBack, 'ready', 'the nearest ready cut draws instead of a blank frame');
  const widths = draws.map((args) => args[0]?.width);
  assert.ok(draws.length > 0, 'the fallback cut paints');
  assert.ok(widths.includes(44), `cut 3 paints image 4 (width 44), got widths ${JSON.stringify(widths)}`);
  assert.equal(widths.includes(43), false, `cut 0 image 3 (width 43) is not the fallback, got widths ${JSON.stringify(widths)}`);
});

test('host stack: an animating sprite stays pinned under frame-cache pressure and becomes evictable after it stops', async () => {
  const { c, ctx2d } = createHostStackFixture();
  ctx2d.drawImage = () => {};
  ctx2d.translate = () => {};
  ctx2d.scale = () => {};
  ctx2d.rotate = () => {};
  const parsed2 = parseRoP6SpriteSet(readA6('blobs/sprite.png/1_2.bin'), 2);
  const distinctPairs = set2Data0ImagePairs(parsed2);
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = async (imageSet, img) => {
    const size = 40 + img;
    return { w: size, h: size, rgba: new Uint8Array(4) };
  };
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.rop6VpfSpriteEnsure(2);
  await waitForHostStack(
    () => c.assetsHost.rop6VpfSpriteSets.get(2)?.st === 'ready',
    'sprite set 2 metadata',
  );
  const cache = c.assetsHost.rop6VpfImages;
  const slots = [{ set: 2, data: 0 }];
  cache.beginFrame();
  const coldTick = tickForCutIndex(parsed2, 0, 0);
  assert.equal(
    c.assetsHost.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, coldTick),
    'loading',
    'the first animated draw starts the sibling image loads',
  );
  await waitForHostStack(
    () => distinctPairs.every((pair) => cache.peek(pair)?.st === 'ready'),
    'every cut image ready',
  );
  for (const cut of [0, 1, 2, 3]) {
    cache.beginFrame();
    const tick = tickForCutIndex(parsed2, 0, cut);
    assert.ok(tick >= 0, `set 2 data 0 reaches cut ${cut}`);
    assert.equal(
      c.assetsHost.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, tick),
      'ready',
      `cut ${cut} draws while the animation runs`,
    );
    for (const pair of distinctPairs) {
      assert.ok(cache.has(pair), `${pair} stays resident while the sprite draws every frame`);
    }
  }
  const junk = { st: 'ready', im: { w: 1, h: 1, rgba: new Uint8Array(4) } };
  cache.set('junk/pressure', junk, cache.maxBytes + 1024);
  assert.ok(cache.bytes > cache.maxBytes, 'the pinned working set may exceed the nominal budget');
  for (const pair of distinctPairs) {
    assert.ok(cache.has(pair), `${pair} stays pinned under cache pressure`);
  }
  // Two frame boundaries without a draw expire the frame pins.
  cache.beginFrame();
  cache.beginFrame();
  cache.set('junk/after', junk, cache.maxBytes * 2);
  for (const pair of distinctPairs) {
    assert.equal(cache.has(pair), false, `${pair} is evictable once the sprite stops drawing`);
  }
});

/**
 * SET_08 tables holding the verified ingame entry row 1 for switch 1.
 * @returns {any}
 */
function entryGuideTables() {
  const stride = 20;
  const rows = new Uint8Array(stride * 41);
  const view = new DataView(rows.buffer);
  const base = stride;
  for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
  [481, 1, 483, 1].forEach((step, index) => {
    view.setInt16(base + index * 2, step, true);
  });
  view.setInt32(base + 0x10, 1, true);
  return { sheets: { SET_08: { count: 41, stride, rows } } };
}

test('host stack: the live entry guide pauses events through the central predicate', () => {
  const { c, canvas } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  const gs = createRoP6GameSwitch();
  const play = { gameSwitch: () => gs, tutorialState: () => null };
  c.play = play;
  c.mode = 'play';
  assert.equal(hasRop6EntryModal(c.hostState), false, 'no entry guide is active before the open');
  assert.equal(c.rop6EventPaused(), false, 'events run before the entry guide opens');
  const owner = {};
  c.hostState.ingame.entryGuideToken = owner;
  const opened = openRop6EntryModal(c.hostState, canvas, entryGuideTables(), play, 'ingame', owner);
  assert.equal(opened, true, 'the real ingame entry guide opens');
  assert.equal(hasRop6EntryModal(c.hostState), true, 'the entry guide is active');
  assert.equal(c.rop6EventPaused(), true, 'events pause while the entry guide is live');
  clearRop6EntryModal(c.hostState, canvas);
  assert.equal(hasRop6EntryModal(c.hostState), false, 'the entry guide clears');
  assert.equal(c.rop6EventPaused(), false, 'events resume after the entry guide clears');
});

/** Sprite sets fetched for ingame guide warming in sheet order. */
const INGAME_GUIDE_WARM_SETS = Object.freeze([481, 483, 478]);

/** Image pairs ensured for ingame guide warming in sheet order. */
const INGAME_GUIDE_WARM_PAIRS = Object.freeze(['615/0', '617/0', '612/0']);

/**
 * Build a host stack rig for guide warming over real sprite blobs.
 * @param {any} [options]
 * @returns {any}
 */
function createIngameGuideWarmRig(options = {}) {
  const { c } = createHostStackFixture();
  const imageCalls = [];
  const prefetchCalls = [];
  const requests = [];
  const pendingSprites = new Map();
  const spriteSets = options.spriteSets ?? INGAME_GUIDE_WARM_SETS;
  const spritePaths = spriteSets.map((setNo) => `blobs/sprite.png/1_${setNo}.bin`);
  let holdSprites = options.holdSprites === true;
  let released = false;
  const releaseSprites = () => {
    if (released) return;
    released = true;
    holdSprites = false;
    for (const release of pendingSprites.values()) release();
  };
  c.boot.tables = 'tables' in options ? options.tables : entryGuideTables();
  c.fetchBytes6 = async (rel) => {
    requests.push(rel);
    if (/^blobs\/sprite\.png\/1_\d+\.bin$/.test(rel)) {
      if (options.failSprites) throw new Error('refused-by-test-sprite');
      if (holdSprites) {
        await new Promise((release) => { pendingSprites.set(rel, release); });
      }
    }
    return readA6(rel);
  };
  c.boot.assets.loadImage = async (imageSet, img) => {
    imageCalls.push(`${imageSet}/${img}`);
    return { w: 1, h: 1, rgba: new Uint8Array(4) };
  };
  if (options.missingPrefetch) {
    delete c.boot.assets.prefetchSet;
  } else {
    c.boot.assets.prefetchSet = async (imageSetNo) => {
      prefetchCalls.push(imageSetNo);
      if (options.rejectPrefetch) throw new Error('refused-by-test-prefetch');
    };
  }
  withHostStackDom(() => installRop6HostStack(c));
  requests.length = 0;
  imageCalls.length = 0;
  prefetchCalls.length = 0;
  const gs = createRoP6GameSwitch();
  const switchId = options.switchId ?? 1;
  if (Number.isInteger(options.tutorialState)) gs.setSwitchTutorial(switchId, options.tutorialState);
  const play = { gameSwitch: () => gs };
  return { c, play, imageCalls, prefetchCalls, requests, pendingSprites, releaseSprites, spritePaths };
}

test('host stack: warmIngameGuide warms exact ingame guide images for unseen tutorial states', async () => {
  for (const tutorialState of [0, 1, 3]) {
    const rig = createIngameGuideWarmRig({ holdSprites: true, tutorialState });
    assert.equal(
      rig.play.gameSwitch().getSwitchTutorial(1),
      tutorialState,
      'the rig carries the tutorial state under test',
    );
    const warming = rig.c.assetsHost.warmIngameGuide(rig.play);
    await waitForHostStack(
      () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
      'ingame guide sprite loads',
    );
    assert.deepEqual(rig.imageCalls, [], 'no ingame guide image warms before sprite metadata lands');
    rig.releaseSprites();
    await warming;
    await waitForHostStack(
      () => INGAME_GUIDE_WARM_PAIRS.every(
        (pair) => rig.c.assetsHost.rop6VpfImages.get(pair)?.st === 'ready',
      ),
      'ingame guide images warmed',
    );
    assert.deepEqual(
      [...rig.imageCalls].sort(),
      [...INGAME_GUIDE_WARM_PAIRS].sort(),
      'the ingame guide warm requests exact image pairs',
    );
    assert.equal(
      new Set(rig.imageCalls).size,
      rig.imageCalls.length,
      'every ingame guide image is requested once',
    );
    const spriteRequests = rig.requests.filter((rel) => rel.startsWith('blobs/sprite.png/'));
    assert.deepEqual(
      [...spriteRequests].sort(),
      [...rig.spritePaths].sort(),
      'the ingame guide warm fetches exact sprite sets',
    );
    for (const [index, setNo] of INGAME_GUIDE_WARM_SETS.entries()) {
      const imageSetNo = Number(INGAME_GUIDE_WARM_PAIRS[index].split('/')[0]);
      const rec = rig.c.assetsHost.rop6VpfSpriteSets.get(setNo);
      assert.equal(rec?.st, 'ready', `sprite set ${setNo} lands ready`);
      assert.equal(rec?.parsed?.header?.imageSetNo, imageSetNo, `sprite set ${setNo} names its image set`);
    }
  }
});

test('host stack: warmIngameGuide drops stale image fills after clearIdCaches in flight', async () => {
  const rig = createIngameGuideWarmRig({ holdSprites: true });
  const warming = rig.c.assetsHost.warmIngameGuide(rig.play);
  await waitForHostStack(
    () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
    'ingame guide sprite loads',
  );
  const oldRecords = INGAME_GUIDE_WARM_SETS
    .map((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo));
  assert.ok(
    oldRecords.every((rec) => rec && rec.st === 'loading'),
    'ingame guide sprite records start in flight',
  );
  rig.c.assetsHost.clearIdCaches();
  rig.releaseSprites();
  await warming;
  await waitForHostStack(
    () => oldRecords.every((rec) => rec?.st === 'ready'),
    'held ingame guide sprite records complete',
  );
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(rig.imageCalls, [], 'no stale ingame guide image warms after the clear');
  for (const setNo of INGAME_GUIDE_WARM_SETS) {
    assert.equal(
      rig.c.assetsHost.rop6VpfSpriteSets.get(setNo),
      undefined,
      `sprite set ${setNo} does not resurrect`,
    );
  }
  for (const pair of INGAME_GUIDE_WARM_PAIRS) {
    assert.equal(rig.c.assetsHost.rop6VpfImages.get(pair), undefined, `image pair ${pair} stays unwarmed`);
  }
});

test('host stack: warmIngameGuide stays inert when seen and when tables are invalid', async () => {
  const spriteRequestsOf = (rig) => rig.requests.filter((rel) => rel.startsWith('blobs/sprite.png/'));
  const seen = createIngameGuideWarmRig({ tutorialState: 2 });
  assert.equal(seen.play.gameSwitch().getSwitchTutorial(1), 2, 'the rig carries the seen tutorial state');
  await seen.c.assetsHost.warmIngameGuide(seen.play);
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(spriteRequestsOf(seen), [], 'a seen ingame guide fetches no sprites');
  assert.deepEqual(seen.imageCalls, [], 'a seen ingame guide warms no images');

  const wrongSwitchTables = entryGuideTables();
  new DataView(wrongSwitchTables.sheets.SET_08.rows.buffer).setInt32(20 + 0x10, 9, true);
  const shortTables = {
    sheets: { SET_08: { count: 41, stride: 20, rows: new Uint8Array(20) } },
  };
  for (const tables of [{ sheets: {} }, wrongSwitchTables, shortTables]) {
    const rig = createIngameGuideWarmRig({ tables });
    await rig.c.assetsHost.warmIngameGuide(rig.play);
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.deepEqual(spriteRequestsOf(rig), [], 'invalid tables fetch no guide sprites');
    assert.deepEqual(rig.imageCalls, [], 'invalid tables warm no guide images');
  }
});

test('host stack: warmIngameGuide resolves without images when sprite fetching fails', async () => {
  const rig = createIngameGuideWarmRig({ failSprites: true });
  const unhandled = [];
  const onUnhandledRejection = (reason) => { unhandled.push(reason); };
  process.on('unhandledRejection', onUnhandledRejection);
  try {
    await assert.doesNotReject(rig.c.assetsHost.warmIngameGuide(rig.play));
    await waitForHostStack(
      () => INGAME_GUIDE_WARM_SETS.every(
        (setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'refused',
      ),
      'ingame guide sprite refusal',
    );
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.deepEqual(rig.imageCalls, [], 'refused ingame guide sprites warm no images');
    assert.deepEqual(unhandled, [], 'refused ingame guide sprites raise no unhandled rejection');
  } finally {
    process.off('unhandledRejection', onUnhandledRejection);
  }
});

/** Sprite sets warmed for the first cash help guide. */
const FIRST_CASH_WARM_SETS = Object.freeze([562, 478]);

/** Sprite to image set pairs named by the real cash help sprite metadata. */
const FIRST_CASH_WARM_PAIRS = Object.freeze([
  Object.freeze([562, 734]),
  Object.freeze([478, 612]),
]);

/**
 * SET_08 tables holding a valid row 38 for switch 33.
 * @returns {any}
 */
function firstCashHelpTables() {
  const stride = 20;
  const rows = new Uint8Array(stride * 39);
  const view = new DataView(rows.buffer);
  const base = 38 * stride;
  for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
  view.setInt16(base, 562, true);
  view.setInt16(base + 2, 3, true);
  view.setInt32(base + 0x10, 33, true);
  return { sheets: { SET_08: { count: 39, stride, rows } } };
}

/**
 * Build a warm rig for the first cash help guide on switch 33.
 * @param {any} [options]
 * @returns {any}
 */
function createFirstCashWarmRig(options = {}) {
  return createIngameGuideWarmRig({
    tables: firstCashHelpTables(),
    spriteSets: FIRST_CASH_WARM_SETS,
    switchId: 33,
    ...options,
  });
}

test('host stack warmFirstCashHelp prefetches ready cash images after sprite metadata lands', async () => {
  for (const tutorialState of [0, 1, 3]) {
    const rig = createFirstCashWarmRig({ holdSprites: true, tutorialState });
    assert.equal(rig.play.gameSwitch().getSwitchTutorial(33), tutorialState);
    const warming = rig.c.assetsHost.warmFirstCashHelp(rig.play);
    await waitForHostStack(
      () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
      'cash help sprite loads',
    );
    assert.deepEqual(rig.prefetchCalls, [], 'no cash image prefetches before sprite metadata lands');
    assert.deepEqual(rig.imageCalls, [], 'no cash image loads before sprite metadata lands');
    rig.releaseSprites();
    await warming;
    for (const [setNo, imageSetNo] of FIRST_CASH_WARM_PAIRS) {
      const rec = rig.c.assetsHost.rop6VpfSpriteSets.get(setNo);
      assert.equal(rec?.st, 'ready', `cash sprite set ${setNo} lands ready`);
      assert.equal(
        rec?.parsed?.header?.imageSetNo,
        imageSetNo,
        `cash sprite set ${setNo} names its real image set`,
      );
    }
    const spriteRequests = rig.requests.filter((rel) => rel.startsWith('blobs/sprite.png/'));
    assert.deepEqual(
      [...spriteRequests].sort(),
      [...rig.spritePaths].sort(),
      'the cash warm fetches its sprite metadata through the existing gate',
    );
    await waitForHostStack(() => rig.prefetchCalls.length >= 2, 'cash image prefetches');
    assert.deepEqual(
      [...rig.prefetchCalls].sort((a, b) => a - b),
      [612, 734],
      'the cash warm prefetches the ready image sets without regard to background order',
    );
    assert.deepEqual(rig.imageCalls, [], 'the cash warm makes no full RGBA loadImage call');
    assert.equal(
      rig.play.gameSwitch().getSwitchTutorial(33),
      tutorialState,
      'the cash warm leaves switch 33 unchanged',
    );
  }
});

test('host stack warmFirstCashHelp stays inert for the seen state and bad row 38 tables', async () => {
  const spriteRequestsOf = (rig) => rig.requests.filter((rel) => rel.startsWith('blobs/sprite.png/'));
  const seen = createFirstCashWarmRig({ tutorialState: 2 });
  assert.equal(seen.play.gameSwitch().getSwitchTutorial(33), 2);
  await seen.c.assetsHost.warmFirstCashHelp(seen.play);
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(spriteRequestsOf(seen), [], 'a seen cash help fetches no sprites');
  assert.deepEqual(seen.prefetchCalls, [], 'a seen cash help prefetches no image sets');
  assert.deepEqual(seen.imageCalls, [], 'a seen cash help loads no images');

  const wrongSwitchTables = firstCashHelpTables();
  const wrongBase = 38 * 20;
  new DataView(wrongSwitchTables.sheets.SET_08.rows.buffer).setInt32(wrongBase + 0x10, 32, true);
  for (const tables of [wrongSwitchTables, { sheets: {} }]) {
    const rig = createFirstCashWarmRig({ tables });
    await rig.c.assetsHost.warmFirstCashHelp(rig.play);
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assert.deepEqual(spriteRequestsOf(rig), [], 'bad cash tables fetch no sprites');
    assert.deepEqual(rig.prefetchCalls, [], 'bad cash tables prefetch no image sets');
    assert.deepEqual(rig.imageCalls, [], 'bad cash tables load no images');
    assert.equal(
      rig.play.gameSwitch().getSwitchTutorial(33),
      0,
      'bad cash tables leave switch 33 unchanged',
    );
  }
});

test('host stack warmFirstCashHelp drops stale metadata after caches clear in flight', async () => {
  const rig = createFirstCashWarmRig({ holdSprites: true });
  const warming = rig.c.assetsHost.warmFirstCashHelp(rig.play);
  await waitForHostStack(
    () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
    'cash help sprite loads',
  );
  const oldRecords = FIRST_CASH_WARM_SETS
    .map((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo));
  assert.ok(
    oldRecords.every((rec) => rec && rec.st === 'loading'),
    'cash sprite records start in flight',
  );
  rig.c.assetsHost.clearIdCaches();
  rig.releaseSprites();
  await warming;
  await waitForHostStack(
    () => oldRecords.every((rec) => rec?.st === 'ready'),
    'held cash sprite records complete',
  );
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(rig.prefetchCalls, [], 'no stale cash image prefetches after the clear');
  assert.deepEqual(rig.imageCalls, [], 'no stale cash image loads after the clear');
  for (const setNo of FIRST_CASH_WARM_SETS) {
    assert.equal(
      rig.c.assetsHost.rop6VpfSpriteSets.get(setNo),
      undefined,
      `cash sprite set ${setNo} does not resurrect`,
    );
  }
  assert.equal(
    rig.play.gameSwitch().getSwitchTutorial(33),
    0,
    'the stale cash warm leaves switch 33 unchanged',
  );
});

test('host stack warmFirstCashHelp tolerates a missing or rejecting background prefetch', async () => {
  for (const options of [{ missingPrefetch: true }, { rejectPrefetch: true }]) {
    const rig = createFirstCashWarmRig(options);
    const unhandled = [];
    const onUnhandledRejection = (reason) => { unhandled.push(reason); };
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      await assert.doesNotReject(rig.c.assetsHost.warmFirstCashHelp(rig.play));
      await waitForHostStack(
        () => FIRST_CASH_WARM_SETS.every(
          (setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'ready',
        ),
        'cash sprite metadata without background prefetch',
      );
      await new Promise((resolveFlush) => setImmediate(resolveFlush));
      if (options.rejectPrefetch) {
        await waitForHostStack(() => rig.prefetchCalls.length >= 2, 'cash image prefetch attempts');
        assert.deepEqual(
          [...rig.prefetchCalls].sort((a, b) => a - b),
          [612, 734],
          'a rejecting prefetch is still attempted for each ready image set',
        );
      }
      assert.deepEqual(rig.imageCalls, [], 'a refused background prefetch falls back to no RGBA load');
      assert.deepEqual(unhandled, [], 'a rejecting background prefetch raises no unhandled rejection');
      assert.equal(
        rig.play.gameSwitch().getSwitchTutorial(33),
        0,
        'the tolerated warm leaves switch 33 unchanged',
      );
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
  }
});

/** Sprite sets warmed for eligible hub entry guides. */
const HUB_ENTRY_WARM_SETS = Object.freeze([504, 508, 478]);

/** Sprite to image set pairs named by the real hub entry sprite metadata. */
const HUB_ENTRY_WARM_PAIRS = Object.freeze([
  Object.freeze([504, 638]), Object.freeze([508, 642]), Object.freeze([478, 612]),
]);

/** SET_08 tables holding verified hub rows 24 and 27. @returns {any} */
function hubEntryGuideTables() {
  const stride = 20;
  const rows = new Uint8Array(stride * 28);
  const view = new DataView(rows.buffer);
  const putRow = (rowId, switchId, steps) => {
    const base = rowId * stride;
    for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
    steps.forEach((step, index) => view.setInt16(base + index * 2, step, true));
    view.setInt32(base + 0x10, switchId, true);
  };
  putRow(24, 23, [504, 1]);
  putRow(27, 25, [508, 1]);
  return { sheets: { SET_08: { count: 28, stride, rows } } };
}

/** Build a warm rig for hub entry guides on switches 23 and 25. @param {any} [options] @returns {any} */
function createHubEntryWarmRig(options = {}) {
  const rig = createIngameGuideWarmRig({
    tables: hubEntryGuideTables(), spriteSets: HUB_ENTRY_WARM_SETS, ...options });
  const gameSwitch = rig.play.gameSwitch();
  if (Number.isInteger(options.episodeState)) gameSwitch.setSwitchTutorial(23, options.episodeState);
  if (Number.isInteger(options.collectionState)) gameSwitch.setSwitchTutorial(25, options.collectionState);
  return rig;
}

/** Assert fetched hub sets, prefetches, headers, unchanged switches and no decoded loads.
 * @param {any} rig @param {number[]} sets @param {number} episodeState @param {number} collectionState */
function assertHubWarmOutcome(rig, sets, episodeState, collectionState) {
  const gs = rig.play.gameSwitch();
  const imageSetOf = new Map(HUB_ENTRY_WARM_PAIRS);
  assert.equal(gs.getSwitchTutorial(23), episodeState, 'switch 23 stays unchanged');
  assert.equal(gs.getSwitchTutorial(25), collectionState, 'switch 25 stays unchanged');
  assert.deepEqual(rig.imageCalls, [], 'the hub warm makes no loadImage call');
  const requests = rig.requests.filter((rel) => rel.startsWith('blobs/sprite.png/')).sort();
  assert.deepEqual(requests, sets.map((setNo) => `blobs/sprite.png/1_${setNo}.bin`).sort());
  const prefetches = [...rig.prefetchCalls].sort((a, b) => a - b);
  assert.deepEqual(prefetches, sets.map((setNo) => imageSetOf.get(setNo)).sort((a, b) => a - b));
  for (const setNo of sets) {
    assert.equal(rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.parsed?.header?.imageSetNo, imageSetOf.get(setNo));
  }
}

test('host stack warmHubEntryGuides prefetches each eligible set independently', async () => {
  for (const tutorialState of [0, 1, 3]) {
    const rig = createHubEntryWarmRig({
      holdSprites: true, episodeState: tutorialState, collectionState: tutorialState,
    });
    const warming = rig.c.assetsHost.warmHubEntryGuides(rig.play);
    await waitForHostStack(
      () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
      'hub entry sprite loads');
    assert.deepEqual(rig.prefetchCalls, [], 'no hub image prefetches before sprite metadata lands');
    rig.pendingSprites.get('blobs/sprite.png/1_508.bin')();
    rig.pendingSprites.get('blobs/sprite.png/1_478.bin')();
    await waitForHostStack(() => rig.prefetchCalls.length >= 2, 'collection and tag prefetches');
    assert.deepEqual([...rig.prefetchCalls].sort((a, b) => a - b), [612, 642]);
    assert.equal(rig.c.assetsHost.rop6VpfSpriteSets.get(504)?.st, 'loading', 'episode metadata stays held');
    rig.releaseSprites();
    await warming;
    await waitForHostStack(
      () => HUB_ENTRY_WARM_SETS.every((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'ready'),
      'hub sprite metadata');
    assertHubWarmOutcome(rig, HUB_ENTRY_WARM_SETS, tutorialState, tutorialState);
  }
});

test('host stack warmHubEntryGuides skips a seen lane without blocking the other lane', async () => {
  const cases = [
    { episodeState: 2, collectionState: 0, sets: [508, 478] },
    { episodeState: 0, collectionState: 2, sets: [504, 478] },
    { episodeState: 2, collectionState: 2, sets: [] },
  ];
  for (const { episodeState, collectionState, sets } of cases) {
    const rig = createHubEntryWarmRig({ episodeState, collectionState });
    await rig.c.assetsHost.warmHubEntryGuides(rig.play);
    await waitForHostStack(
      () => sets.every((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'ready'),
      'eligible hub sprite metadata');
    await new Promise((resolveFlush) => setImmediate(resolveFlush));
    assertHubWarmOutcome(rig, sets, episodeState, collectionState);
  }
});

test('host stack warmHubEntryGuides drops stale prefetches after caches clear in flight', async () => {
  const rig = createHubEntryWarmRig({ holdSprites: true });
  const warming = rig.c.assetsHost.warmHubEntryGuides(rig.play);
  await waitForHostStack(
    () => rig.spritePaths.every((rel) => rig.pendingSprites.has(rel)),
    'hub entry sprite loads');
  const oldRecords = HUB_ENTRY_WARM_SETS.map((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo));
  assert.ok(oldRecords.every((rec) => rec && rec.st === 'loading'), 'hub sprite records start in flight');
  rig.c.assetsHost.clearIdCaches();
  rig.releaseSprites();
  await warming;
  await waitForHostStack(() => oldRecords.every((rec) => rec?.st === 'ready'), 'held hub sprite records complete');
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  await new Promise((resolveFlush) => setImmediate(resolveFlush));
  assert.deepEqual(rig.prefetchCalls, [], 'no stale hub image prefetches after the clear');
  assert.deepEqual(rig.imageCalls, [], 'no stale hub image loads after the clear');
  for (const setNo of HUB_ENTRY_WARM_SETS) {
    assert.equal(rig.c.assetsHost.rop6VpfSpriteSets.get(setNo), undefined);
  }
  assert.equal(rig.play.gameSwitch().getSwitchTutorial(23), 0, 'switch 23 stays unchanged');
  assert.equal(rig.play.gameSwitch().getSwitchTutorial(25), 0, 'switch 25 stays unchanged');
});

test('host stack warmHubEntryGuides tolerates a missing or rejecting background prefetch', async () => {
  for (const options of [{ missingPrefetch: true }, { rejectPrefetch: true }]) {
    const rig = createHubEntryWarmRig(options);
    const unhandled = [];
    const onUnhandledRejection = (reason) => { unhandled.push(reason); };
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      await assert.doesNotReject(rig.c.assetsHost.warmHubEntryGuides(rig.play));
      await waitForHostStack(
        () => HUB_ENTRY_WARM_SETS.every((setNo) => rig.c.assetsHost.rop6VpfSpriteSets.get(setNo)?.st === 'ready'),
        'hub sprite metadata without background prefetch');
      await new Promise((resolveFlush) => setImmediate(resolveFlush));
      if (options.rejectPrefetch) {
        await waitForHostStack(() => rig.prefetchCalls.length >= 3, 'hub image prefetch attempts');
        assert.deepEqual([...rig.prefetchCalls].sort((a, b) => a - b), [612, 638, 642]);
      }
      assert.equal(rig.play.gameSwitch().getSwitchTutorial(23), 0, 'switch 23 stays unchanged');
      assert.equal(rig.play.gameSwitch().getSwitchTutorial(25), 0, 'switch 25 stays unchanged');
      assert.deepEqual(rig.imageCalls, [], 'a refused background prefetch falls back to no RGBA load');
      assert.deepEqual(unhandled, [], 'a rejecting background prefetch raises no unhandled rejection');
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
  }
});

/**
 * Replace image loading with promises a test releases by queue index.
 * @param {any} c
 * @returns {any}
 */
function holdVpfImages(c) {
  const calls = [];
  const pending = [];
  c.boot.assets.loadImage = (imageSet, img) => {
    const entry = { key: `${imageSet}/${img}`, settled: false, resolve: null };
    const promise = new Promise((resolve) => { entry.resolve = resolve; });
    promise.then(() => { entry.settled = true; });
    calls.push(entry.key);
    pending.push(entry);
    return promise;
  };
  const release = (index, byteLength) => {
    pending[index].resolve({ w: 1, h: 1, rgba: new Uint8Array(byteLength) });
  };
  return { calls, pending, release };
}

test('host stack: VPF image bytes charge 64 then twice RGBA once', async () => {
  const { c } = createHostStackFixture();
  const held = holdVpfImages(c);
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.clearIdCaches();
  held.calls.length = 0;
  held.pending.length = 0;
  const images = c.assetsHost.rop6VpfImages;
  const first = c.assetsHost.rop6VpfImageEnsure(9, 3);
  assert.equal(c.assetsHost.rop6VpfImageEnsure(9, 3), first, 'a pending key coalesces');
  assert.deepEqual(held.calls, ['9/3'], 'a pending key loads once');
  assert.equal(images.bytes, 64, 'a loading placeholder charges 64 bytes');
  held.release(0, 20);
  await waitForHostStack(() => first.st === 'ready', 'held VPF image');
  assert.equal(images.bytes, 40, 'ready bytes are twice the RGBA length');
  assert.equal(c.assetsHost.rop6VpfImageEnsure(9, 3), first, 'a ready hit returns the record');
  assert.equal(images.bytes, 40, 'a ready hit charges nothing again');
  assert.deepEqual(held.calls, ['9/3'], 'a ready hit loads nothing again');
});

test('host stack: stale VPF images never return or charge after a clear', async () => {
  const { c } = createHostStackFixture();
  const held = holdVpfImages(c);
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.clearIdCaches();
  held.calls.length = 0;
  held.pending.length = 0;
  const images = c.assetsHost.rop6VpfImages;
  const oldMain = c.assetsHost.rop6VpfImageEnsure(9, 3);
  const oldStale = c.assetsHost.rop6VpfImageEnsure(9, 4);
  c.assetsHost.clearIdCaches();
  const current = c.assetsHost.rop6VpfImageEnsure(9, 3);
  assert.notEqual(current, oldMain, 'the same key gets a replacement record');
  held.release(0, 100);
  held.release(1, 50);
  await waitForHostStack(
    () => held.pending[0].settled && held.pending[1].settled,
    'stale VPF images',
  );
  assert.equal(images.peek('9/4'), undefined, 'a stale-only image does not return');
  assert.equal(images.peek('9/3'), current, 'the replacement survives old completion');
  assert.equal(current.st, 'loading', 'old completion does not settle the replacement');
  assert.equal(images.bytes, 64, 'only the current placeholder is charged');
  held.release(2, 12);
  await waitForHostStack(() => current.st === 'ready', 'current VPF image');
  assert.equal(images.bytes, 24, 'only current data is charged at twice RGBA');
  assert.notEqual(c.assetsHost.rop6VpfImageEnsure(9, 4), oldStale, 'a stale image never returns');
});

test('host stack: one guest tick runs exactly one real VPF beginFrame', () => {
  const { c } = createHostStackFixture();
  withHostStackDom(() => installRop6HostStack(c));
  const images = c.assetsHost.rop6VpfImages;
  const beginFrame = images.beginFrame;
  let frames = 0;
  images.beginFrame = () => { frames += 1; return beginFrame.call(images); };
  const faImages = c.assetsHost.rop6FaImg;
  const faBeginFrame = faImages.beginFrame;
  let faFrames = 0;
  faImages.beginFrame = () => { faFrames += 1; return faBeginFrame.call(faImages); };
  assert.equal(c.frameInputHost.rop6TkTickBody(), true, 'the guest tick completes');
  assert.equal(frames, 1, 'one tick runs one real VPF beginFrame');
  assert.equal(faFrames, 1, 'one tick runs one real field beginFrame');
});

/** @returns {Promise<void>} */
async function drainFaLoads() {
  await new Promise((done) => setImmediate(done));
}

/** Unique image keys named by every cut part of real sprite sets.
 * @param {number[]} sets @returns {string[]} */
function faImageKeysForSets(sets) {
  const keys = new Set();
  for (const setNo of sets) {
    const parsed = parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${setNo}.bin`), setNo);
    const cuts = (parsed.spriteDatas ?? []).flatMap((data) => data?.cuts ?? []);
    const parts = cuts.flatMap((cut) => parsed.frames?.[cut.frame]?.parts ?? []);
    for (const part of parts) keys.add(`${parsed.header.imageSetNo}:${part.image}`);
  }
  return [...keys];
}

/** Touch field art for fake guest frames and drain loads after each frame.
 * @param {any} c @param {any[]} fieldRequests @param {number} frames
 * @param {boolean} permanent @returns {Promise<void>} */
async function runFaFrames(c, fieldRequests, frames, permanent) {
  for (let frame = 0; frame < frames; frame += 1) {
    c.assetsHost.rop6FaImg.beginFrame();
    for (const req of fieldRequests) c.assetsHost.rop6FaArtReady(req);
    if (permanent) {
      c.assetsHost.rop6FaArtReady({ kind: 'cover' });
      c.assetsHost.rop6FaWantSet(135, null, true, true);
    }
    await drainFaLoads();
  }
}

test('host stack: field art stays resident over budget while live and trims when unused', async () => {
  const { c } = createHostStackFixture();
  const calls = [];
  c.ROP6_MEM_BUDGET = 96 * 1024 * 1024;
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = async (imageSetNo, img) => {
    calls.push(`${imageSetNo}/${img}`);
    return { rgba: { byteLength: 2 * 1024 * 1024 } };
  };
  withHostStackDom(() => installRop6HostStack(c));
  c.assetsHost.clearUiCaches();
  calls.length = 0;
  const faImg = c.assetsHost.rop6FaImg;
  assert.ok(faImg instanceof Rop6FrameImageCache, 'field art uses the frame image cache');
  const slmResolver = createRoP6SlmResolver(readA6('blobs/slm.png/0.bin'));
  const fieldRequests = [1, 169].map((map) => ({
    kind: 'field',
    map,
    bytes: readA6(`blobs/slm.png/${slmResolver.fileOf(map).file}`),
  }));
  const keysByMap = new Map();
  for (const req of fieldRequests) {
    const children = parseRoP6Field(req.bytes, req.map).children;
    const spriteChildren = children.filter((ch) => ch.type === 3 && Number.isInteger(ch.setNo));
    const sets = [...new Set(spriteChildren.map((ch) => ch.setNo))];
    keysByMap.set(req.map, faImageKeysForSets(sets));
  }
  const map1Keys = keysByMap.get(1);
  const map169Keys = keysByMap.get(169);
  const permanentKeys = faImageKeysForSets([51, 52, 53, 54, 135]);
  assert.deepEqual([map1Keys.length, map169Keys.length, permanentKeys.length], [21, 19, 10]);
  await runFaFrames(c, [fieldRequests[0]], 10, false);
  for (const key of map1Keys) assert.ok(faImg.peek(key), `map 1 key ${key} is ready`);
  assert.equal(calls.length, map1Keys.length, 'map 1 loads each image once');
  const map1Values = new Map(map1Keys.map((key) => [key, faImg.peek(key)]));
  await runFaFrames(c, fieldRequests, 10, true);
  assert.equal(c.assetsHost.rop6FaArtReady(fieldRequests[0]), true);
  assert.equal(c.assetsHost.rop6FaArtReady(fieldRequests[1]), true);
  const liveKeys = [...new Set([...map1Keys, ...map169Keys, ...permanentKeys])];
  for (const key of liveKeys) assert.ok(faImg.peek(key), `live key ${key} stays ready`);
  for (const [key, value] of map1Values) assert.equal(faImg.peek(key), value, `map 1 key ${key} is stable`);
  assert.deepEqual([...calls].sort(), liveKeys.map((key) => key.replace(':', '/')).sort());
  assert.equal(faImg.evictions, 0, 'no live field image evicts while its frame touches it');
  const permanentValues = new Map(permanentKeys.map((key) => [key, faImg.peek(key)]));
  const evictionsBefore = faImg.evictions;
  await runFaFrames(c, [], 4, false);
  assert.ok(faImg.bytes <= faImg.maxBytes, 'unused frames trim field art back to budget');
  assert.ok(faImg.evictions > evictionsBefore, 'unused field keys evict at frame boundaries');
  for (const [key, value] of permanentValues) assert.equal(faImg.peek(key), value, 'a permanent key stays pinned');
  assert.equal(faImg.stats().pinned, permanentKeys.length, 'only cover and ring keys stay pinned');
});

test('host stack: stale field image completions cannot replace or delete a reissue', async () => {
  const { c } = createHostStackFixture();
  const pending = [];
  c.ROP6_MEM_BUDGET = 96 * 1024 * 1024;
  c.fetchBytes6 = async (rel) => readA6(rel);
  c.boot.assets.loadImage = (imageSetNo, img) => {
    if (`${imageSetNo}:${img}` !== '75:1') return Promise.resolve({ rgba: { byteLength: 1024 } });
    return new Promise((resolve, reject) => {
      pending.push({ key: '75:1', resolve, reject });
    });
  };
  withHostStackDom(() => installRop6HostStack(c));
  pending.length = 0;
  c.assetsHost.clearUiCaches();
  const faImg = c.assetsHost.rop6FaImg;
  const issue = () => c.assetsHost.rop6FaImgReq('75:1', 75, 1, false);
  const stale = { rgba: { byteLength: 1024 } };
  const fresh = { rgba: { byteLength: 2048 } };
  const retry = { rgba: { byteLength: 4096 } };
  assert.equal(issue(), false);
  assert.equal(faImg.peek('75:1'), null, 'a pending request holds the null marker');
  c.assetsHost.clearUiCaches();
  assert.equal(issue(), false);
  pending[0].resolve(stale);
  await drainFaLoads();
  assert.equal(faImg.peek('75:1'), null, 'an old success leaves the reissue pending');
  pending[1].resolve(fresh);
  await drainFaLoads();
  assert.equal(faImg.peek('75:1'), fresh, 'the reissued request lands');
  c.assetsHost.clearUiCaches();
  assert.equal(issue(), false);
  c.assetsHost.clearUiCaches();
  assert.equal(issue(), false);
  pending[2].reject(new Error('stale-by-test'));
  await drainFaLoads();
  assert.equal(faImg.peek('75:1'), null, 'an old rejection leaves the reissue pending');
  pending[3].resolve(fresh);
  await drainFaLoads();
  assert.equal(faImg.peek('75:1'), fresh, 'the reissued request lands after a stale rejection');
  c.assetsHost.clearUiCaches();
  assert.equal(issue(), false);
  pending[4].reject(new Error('refused-by-test'));
  await drainFaLoads();
  assert.equal(faImg.has('75:1'), false, 'a current failure clears the pending marker');
  assert.equal(issue(), false);
  pending[5].resolve(retry);
  await drainFaLoads();
  assert.equal(faImg.peek('75:1'), retry, 'a legitimate failure can be retried');
});
