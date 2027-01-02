// @ts-check
/**
 * Wave 3 Stage 3B-2 Pack 2 `RW-1` host-stack tests: the eleven-lane install /
 * teardown contract, the headless runtime lifecycle, the live `bootPack2`
 * cutover, and the repaired host helpers.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ROP2_DESCRIPTOR, ROP2_PLUGIN, bootPack2 } from '../../../src/packs/rop2/index.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { disposeRop2HostStack, installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { rop2PaintFrame } from '../../../src/packs/rop2/adapters/frame-loop.js';
import {
  activateRop2TitleConfirm,
  clampRop2NegativeWallDelta,
  createRop2HostState,
  hostKeyDeliveryAllowed,
  purchaseRop2TitleItem,
  releaseRop2MenuSndCue,
} from '../../../src/packs/rop2/adapters/state.js';
import {
  cleanupRop2DomArtifacts,
  closeRoP2Notebook,
  openRoP2Notebook,
} from '../../../src/packs/rop2/adapters/inspect-console.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createLocalStoragePort } from '../../../src/platform/adapters/storage-local.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import {
  RUN_SAVE_BYTES,
  decodeItemSave,
  decodeOptionSave,
  decodeRunSave,
  encodeItemSave,
  encodeRunSave,
} from '../../../src/packs/rop2/domain/saves.js';
import {
  DEFAULT_ROP2_PATCH_POLICY,
  STRICT_ORIGINAL_ROP2_POLICY,
  getActiveRoP2PatchPolicy,
  setActiveRoP2PatchPolicy,
} from '../../../src/packs/rop2/domain/patches/policy.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import {
  FakeAudio,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from '../../helpers/dom-canvas-stub.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS2 = path.join(ROOT, 'public', 'assets2');

/** @type {Record<string, any> | null} */
let cachedJsonMap = null;

/** @returns {Record<string, any>} */
function diskJsonMap() {
  if (cachedJsonMap) return cachedJsonMap;
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS2, rel), 'utf8'));
  cachedJsonMap = {
    'manifest.json': read('manifest.json'),
    'maps.json': read('maps.json'),
    'sprites.json': read('sprites.json'),
    'font.json': read('font.json'),
    'content.json': read('content.json'),
    'font-glyphs.json': read('font-glyphs.json'),
  };
  return cachedJsonMap;
}

/** @param {Record<string, any>} input @returns {any} */
function keyEvent(input) {
  return {
    target: null,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {},
    ...input,
  };
}

test('installRop2HostStack installs every lane, wires onTimerAlarm, and disposes caches/timers', () => {
  const mock = createMockPorts();
  const canvas = mock.ports.surface.canvas;
  const patchPolicy = STRICT_ORIGINAL_ROP2_POLICY;
  let restored = 0;
  let marginDetached = 0;
  const c = {
    canvas,
    doc: mock.doc,
    win: mock.win,
    ports: mock.ports,
    shell: null,
    INSPECT: false,
    token: 1,
    gate: { isCurrent: () => true },
    patchPolicy,
    renderer: {
      ctx: canvas.getContext('2d'),
      presentation: null,
      cleared: false,
      clearImageCache() { this.cleared = true; },
    },
    rop2Hud: { id: 'rop2-hud' },
    rop2: {
      session: { onTimerAlarm: null },
      roomCursorVisual: () => null,
    },
    rop2Status() {},
    mkButton: () => null,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '?game=2',
    fetchJson: async () => ({}),
    sessionAbort: new AbortController(),
    restoreActivePolicy: () => { restored += 1; },
    setMarginTapHandler: (fn) => { if (fn === null) marginDetached += 1; },
    state: createRop2HostState({ patchPolicy }),
  };

  const installed = installRop2HostStack(c);
  assert.equal(installed, c);
  for (const key of [
    'ensureRop2HostArt', 'rop2PublishWaitState', 'handleRop2WorldTap', 'startRop2Run',
    'mountRop2Minigame', 'rop2QmPublish', 'rop2Pump', 'openRoP2NativeMenu',
    'handleRop2MenuKeydown', 'applyRoP2OptionIntents', 'persistRoP2Profile',
    'handleRop2Keydown', 'handleRop2Keyup', 'mountRoP2InspectHarness',
  ]) {
    assert.equal(typeof c[key], 'function', `${key} must be installed`);
  }
  assert.equal('persistRop2Profile' in c, false, 'the duplicate legacy spelling must stay removed');
  assert.ok(c.state.menu.active, 'the native menu instance is created during install');
  assert.equal(typeof c.rop2.session.onTimerAlarm, 'function');
  c.rop2.session.onTimerAlarm();

  c.state.art.hubKwImages.set('kw', null);
  c.state.art.spriteDefCache.set('spr', null);
  c.state.frame.pumpRaf = 123;

  disposeRop2HostStack(c);
  assert.equal(c.state.frame.pumpRaf, 0);
  assert.equal(c.state.art.hubKwImages.size, 0);
  assert.equal(c.state.art.spriteDefCache.size, 0);
  assert.equal(c.renderer.cleared, true);
  assert.equal(restored, 1);
  assert.equal(marginDetached, 1);
});

test('ROP2_PLUGIN boots headlessly over mock ports and rolls back a failed boot', async () => {
  const mock = createMockPorts({ descriptor: ROP2_DESCRIPTOR, jsonMap: diskJsonMap() });
  const runtime = createPackRuntime({
    plugin: ROP2_PLUGIN,
    ports: mock.ports,
    win: mock.win,
    doc: mock.doc,
    options: { patchMode: 'strict-original' },
  });
  await runtime.boot();
  const snapshot = runtime.getSnapshot();
  assert.equal(snapshot.pack, 2);
  assert.equal(snapshot.state, 'title');
  assert.equal(snapshot.ports, true);

  runtime.step();
  runtime.paint();
  assert.equal(runtime.handleInput({ kind: 'keydown', ...keyEvent({ key: 'Enter' }) }), true);
  assert.equal(runtime.handleInput({ kind: 'keyup', ...keyEvent({ key: 'Enter' }) }), true);
  runtime.instance.onLifecycle('hidden');
  runtime.instance.onLifecycle('visible');
  runtime.dispose();
  runtime.dispose();
  assert.equal(runtime.getSnapshot().state, 'disposed');

  const failing = createMockPorts({ descriptor: ROP2_DESCRIPTOR });
  const failed = createPackRuntime({
    plugin: ROP2_PLUGIN,
    ports: failing.ports,
    win: failing.win,
    doc: failing.doc,
  });
  await assert.rejects(() => failed.boot(), (error) => {
    assert.equal(error?.code, 'BOOT_INIT_FAILED');
    return true;
  });
  assert.equal(failed.getSnapshot().state, 'disposed');
});

test('bootPack2 runs the live browser path with a partial window and keeps the active policy', { timeout: 180000 }, async () => {
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    location: globalThis.location,
    localStorage: globalThis.localStorage,
    fetch: globalThis.fetch,
    Image: globalThis.Image,
    Audio: globalThis.Audio,
    createImageBitmap: globalThis.createImageBitmap,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    policy: getActiveRoP2PatchPolicy(),
  };
  const rafCallbacks = [];
  const { doc, canvas } = createFakeDocument({ width: 240, height: 400, recordCalls: false });
  const { localStorage } = createMemoryStorage();
  try {
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.localStorage = localStorage;
    globalThis.fetch = createLocalFetch(path.join(ROOT, 'public'));
    globalThis.Image = createFakeImageClass();
    globalThis.Audio = FakeAudio;
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.cancelAnimationFrame = () => {};
    setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);

    const handle = await bootPack2();
    assert.equal(handle.pack, 2);
    assert.equal(handle.state, 'title');
    assert.equal(canvas.dataset.rop2PatchMode, 'strict-original');
    assert.equal(handle.runtime.getSnapshot().state, 'title');
    for (let i = 0; i < 5 && canvas.dataset.rop2State !== 'title'; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      for (const cb of pending) cb(1000 + i * 50);
      await new Promise((resolve) => { setTimeout(resolve, 0); });
    }
    assert.equal(canvas.dataset.rop2State, 'title');
    assert.equal(handle.runtime.handleInput({ kind: 'keydown', ...keyEvent({ key: 'Enter' }) }), true);
    handle.dispose();
    handle.dispose();
    assert.equal(handle.runtime.getSnapshot().state, 'disposed');
  } finally {
    setActiveRoP2PatchPolicy(previous.policy);
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.location = previous.location;
    globalThis.localStorage = previous.localStorage;
    globalThis.fetch = previous.fetch;
    globalThis.Image = previous.Image;
    globalThis.Audio = previous.Audio;
    globalThis.createImageBitmap = previous.createImageBitmap;
    globalThis.requestAnimationFrame = previous.requestAnimationFrame;
    globalThis.cancelAnimationFrame = previous.cancelAnimationFrame;
  }
});

test('state helpers and inspect-console DOM safety hold their documented contracts', () => {
  assert.equal(hostKeyDeliveryAllowed(false, true), true);
  assert.equal(hostKeyDeliveryAllowed(true, true), false);
  assert.equal(hostKeyDeliveryAllowed(false, false), false);
  assert.equal(clampRop2NegativeWallDelta(-12.7, DEFAULT_ROP2_PATCH_POLICY, 'test'), 0);
  assert.equal(clampRop2NegativeWallDelta(-12.7, STRICT_ORIGINAL_ROP2_POLICY, 'test'), -13);

  const events = [];
  const saves = {
    loadForMainMenu() { events.push('menu'); },
    removeRunRecord() { events.push('remove'); return true; },
    loadRun() { events.push('load'); return true; },
    saveRun() { events.push('save'); return true; },
    saveItemRecord() { events.push('item'); return true; },
  };
  assert.equal(activateRop2TitleConfirm('confirm:newGame:delete', saves, DEFAULT_ROP2_PATCH_POLICY), true);
  assert.deepEqual(events, ['menu', 'remove']);
  events.length = 0;
  assert.equal(activateRop2TitleConfirm('confirm:restart:save', saves, DEFAULT_ROP2_PATCH_POLICY), true);
  assert.deepEqual(events, ['menu', 'load', 'save']);
  // Strict-original: the loader owns the (native) save, so the synthetic
  // seam sees no second explicit saveRun at this boundary.
  events.length = 0;
  assert.equal(activateRop2TitleConfirm('confirm:restart:save', saves, STRICT_ORIGINAL_ROP2_POLICY), true);
  assert.deepEqual(events, ['menu', 'load']);

  const game = { itemSlots: /** @type {number[]} */ ([]), collSwitch: 0 };
  assert.equal(purchaseRop2TitleItem(game, saves, 0, DEFAULT_ROP2_PATCH_POLICY), true);
  assert.deepEqual(game.itemSlots, [130]);
  assert.equal(game.collSwitch, 1);
  assert.equal(purchaseRop2TitleItem(game, saves, 2, DEFAULT_ROP2_PATCH_POLICY), false);

  const cueCalls = [];
  const audioHost = {
    audio: {
      releaseMenuSnd() { cueCalls.push('release'); },
      stopSfx() { cueCalls.push('stop'); },
      handle() { cueCalls.push('handle'); },
    },
  };
  const cueCanvas = { dataset: {} };
  const guard = { released: false };
  releaseRop2MenuSndCue(audioHost, cueCanvas, guard);
  releaseRop2MenuSndCue(audioHost, cueCanvas, guard);
  assert.deepEqual(cueCalls, ['release', 'stop', 'handle']);
  assert.equal(cueCanvas.dataset.rop2MenuSndReleased, '1');
  releaseRop2MenuSndCue(audioHost, cueCanvas);
  releaseRop2MenuSndCue(audioHost, cueCanvas);
  assert.equal(cueCalls.length, 9);

  const savedDoc = globalThis.document;
  delete globalThis.document;
  try {
    assert.equal(openRoP2Notebook(null, { dataset: {} }), null);
    closeRoP2Notebook({ dataset: {} });
  } finally {
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }

  const artifactCanvas = {
    dataset: { game: '2', rop2Menu: 'open', other: 'keep' },
    style: {},
    removeAttribute() {},
    replaceChildren() {},
  };
  cleanupRop2DomArtifacts(artifactCanvas);
  assert.equal(artifactCanvas.dataset.game, undefined);
  assert.equal(artifactCanvas.dataset.rop2Menu, undefined);
  assert.equal(artifactCanvas.dataset.other, 'keep');
});

/* =========================================================================
 * Shared Pack 2 storage test helpers (hex, mock stores, save game/session)
 * ========================================================================= */

const toHex = (/** @type {Uint8Array} */ bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
const fromHex = (/** @type {string} */ hex) => Uint8Array.from(
  Array.from({ length: hex.length / 2 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)),
);

function makeRop2WriteFailStorage() {
  const map = new Map();
  const ctl = { fail: false, writes: 0 };
  const storage = {
    getItem: (/** @type {string} */ k) => (map.has(k) ? map.get(k) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => {
      if (ctl.fail) throw new Error('rop2 test storage: write denied');
      ctl.writes += 1;
      map.set(k, String(v));
    },
    removeItem: (/** @type {string} */ k) => { map.delete(k); },
  };
  return { map, ctl, storage };
}

/** @param {Record<string, any>} [overrides] @returns {any} */
function makeRop2SaveGame(overrides = {}) {
  return {
    itemSlots: /** @type {number[]} */ ([]),
    collSwitch: 0,
    playTimeMs: 0,
    rankTimeMs: 0,
    clearCount: 0,
    heroChar: 2,
    teamIdx: 1,
    digitKey0: [-1, -1, -1],
    analogKey0: [-1, -1, -1, -1],
    listUpCharBytes: [0, 0, 0],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
    ...overrides,
  };
}

const runRecordFrom = (/** @type {any} */ game, /** @type {number} */ mapId, /** @type {number} */ miniMapIdx) => ({
  mapId, mapTitleIdx: mapId, miniMapIdx,
  heroChar: game.heroChar, teamIdx: game.teamIdx, clearCount: game.clearCount,
  playTimeMs: game.playTimeMs, rankTimeMs: game.rankTimeMs,
});

const probeSaveKeys = (/** @type {any} */ storage, /** @type {any} */ session) => (
  createRoP2SavesAdapter({ storage, publish: () => {}, session }).status().keys
);

/* =========================================================================
 * ROP2-B19: title-restart confirm autosave (real saves adapter)
 * ========================================================================= */

/** Seeded scene-125 run (time 236942, bag [16, 26]) over counting/failing
 *  storage, plus fresh sessions whose run-record projection still archives
 *  scene 125 — the exact lanes the old unstamped second saveRun wrote. */
function makeRop2RestartRig() {
  const { map, ctl, storage } = makeRop2WriteFailStorage();
  /** @returns {any} */
  function session() {
    const game = makeRop2SaveGame();
    return {
      game,
      mapId: 125,
      rop2RoomId: 125,
      saveGameState: () => game,
      // Title-archived projection: map lanes still point at scene 125, so an
      // unstamped saveRun at the confirm boundary would re-write scene 125.
      saveRunRecord: () => runRecordFrom(game, 125, 7),
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
    };
  }
  const runKey = probeSaveKeys(storage, session()).runKey;
  const originalRaw = JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    savedAtMs: 1,
    at: toHex(encodeRunSave(
      { mapId: 125, mapTitleIdx: 125, miniMapIdx: 7, playTimeMs: 236942, rankTimeMs: 236942, clearCount: 0 },
      { policy: DEFAULT_ROP2_PATCH_POLICY },
    )),
    ia: toHex(encodeItemSave({ itemSlots: [16, 26], collSwitch: 0 })),
  });
  return {
    storage,
    session,
    get writes() { return ctl.writes; },
    setFail(/** @type {boolean} */ v) { ctl.fail = v; },
    runKey,
    rawRun: () => map.get(runKey),
    seed() { map.set(runKey, originalRaw); ctl.writes = 0; ctl.fail = false; },
    stored() {
      const env = JSON.parse(map.get(runKey) ?? 'null');
      return {
        run: decodeRunSave(fromHex(env.at), { policy: DEFAULT_ROP2_PATCH_POLICY }),
        item: decodeItemSave(fromHex(env.ia)),
      };
    },
  };
}

test('ROP2-B19 restart confirm: ONE stamped autosave from scene 125, close + continue lands at the first room', () => {
  const rig = makeRop2RestartRig();
  rig.seed();
  const saves = createRoP2SavesAdapter({ storage: rig.storage, publish: () => {}, session: rig.session() });
  assert.equal(activateRop2TitleConfirm('confirm:restart:save', saves, DEFAULT_ROP2_PATCH_POLICY), true);
  assert.equal(rig.writes, 1, 'exactly one autosave write at the title-confirmation boundary');
  const stored = rig.stored();
  assert.equal(stored.run.mapId, 0, 'autosave is stamped at map 0, not the archived scene 125');
  assert.equal(stored.run.mapTitleIdx, 0);
  assert.equal(stored.run.miniMapIdx, 0);
  assert.deepEqual(stored.item.itemSlots, [], 'restart filters the old bag (16/26 dropped) at the stamped map');
  assert.equal(stored.run.playTimeMs, 236942, 'playtime carries over the restart');
  assert.equal(stored.run.rankTimeMs, 236942, 'rank time carries over the restart');

  // The user closes the app right here (before the final LoadFrame loader)
  // and later Continues: a fresh session/adapter over the same storage must
  // open map 0 with the empty restart bag, never scene 125 with that bag.
  const session2 = rig.session();
  const saves2 = createRoP2SavesAdapter({ storage: rig.storage, publish: () => {}, session: session2 });
  saves2.loadForMainMenu();
  const decoded = saves2.loadRun({ full: true, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.ok(decoded, 'continue load succeeds after close');
  assert.equal(decoded?.run.mapId, 0, 'continue opens map 0, not stale scene 125');
  assert.equal(decoded?.run.mapTitleIdx, 0);
  assert.deepEqual(decoded?.item.itemSlots, []);
  assert.deepEqual(session2.game.itemSlots, []);
  assert.equal(session2.game.playTimeMs, 236942, 'continue restores the carried playtime');
});

test('ROP2-B19 restart confirm: a denied autosave write refuses the confirm and retains the old scene-125 save', () => {
  const rig = makeRop2RestartRig();
  rig.seed();
  const before = rig.rawRun();
  rig.setFail(true);
  const saves = createRoP2SavesAdapter({ storage: rig.storage, publish: () => {}, session: rig.session() });
  assert.equal(
    activateRop2TitleConfirm('confirm:restart:save', saves, DEFAULT_ROP2_PATCH_POLICY),
    false,
    'denied write must not report false success',
  );
  assert.equal(rig.rawRun(), before, 'the stored envelope is byte-identical: the old save survives');
  const stored = rig.stored();
  assert.equal(stored.run.mapId, 125, 'old scene-125 save retained after the denied write');
  assert.deepEqual(stored.item.itemSlots, [16, 26], 'old bag retained after the denied write');
  assert.equal(stored.run.playTimeMs, 236942);
});

test('strict-original restart confirm and the regular loader keep the native single stamped save', () => {
  const rig = makeRop2RestartRig();
  rig.seed();
  const strictSaves = createRoP2SavesAdapter({ storage: rig.storage, publish: () => {}, session: rig.session() });
  assert.equal(activateRop2TitleConfirm('confirm:restart:save', strictSaves, STRICT_ORIGINAL_ROP2_POLICY), true);
  assert.equal(rig.writes, 1, 'strict: the loader-owned save is the only write at this boundary');
  let stored = rig.stored();
  assert.equal(stored.run.mapId, 0, 'strict loader save is stamped at map 0');
  assert.equal(stored.run.mapTitleIdx, 0);
  assert.equal(stored.run.miniMapIdx, 0);
  assert.deepEqual(stored.item.itemSlots, []);
  assert.equal(stored.run.playTimeMs, 236942, 'strict restart keeps the carried playtime');

  // Regular loader semantics (the separate final LoadFrame call @0x5b7ec):
  // loadRun({full:false}) without the deferral still owns its stamped save.
  rig.seed();
  const session = rig.session();
  const saves = createRoP2SavesAdapter({ storage: rig.storage, publish: () => {}, session });
  saves.loadForMainMenu();
  const decoded = saves.loadRun({ full: false, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.ok(decoded, 'regular restart loader still returns the decoded record');
  assert.equal(decoded?.run.mapId, 125, 'the decoded record is the stored scene-125 run');
  assert.equal(rig.writes, 1, 'regular loader performs its one stamped autosave');
  stored = rig.stored();
  assert.equal(stored.run.mapId, 0);
  assert.equal(stored.run.mapTitleIdx, 0);
  assert.equal(stored.run.miniMapIdx, 0);
  assert.deepEqual(stored.item.itemSlots, []);
  assert.equal(stored.run.playTimeMs, 236942, 'regular loader keeps the time carryover');
  assert.equal(session.game.playTimeMs, 236942);
});

/* =========================================================================
 * ROP2-B19: initial New Game separates "at" deletion from "ia" preservation
 * ========================================================================= */

/** Real saves adapter over counting/failing storage plus a minimal
 *  run-lifecycle host context, for the first-run (ia-only) and previous-run
 *  (title-confirmed deletion) refused-auto-save variants. */
function makeRop2NewGameRig() {
  const { map, ctl, storage } = makeRop2WriteFailStorage();
  /** @returns {any} */
  function session() {
    const game = makeRop2SaveGame();
    return {
      game,
      profile: { options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0], smsAgreeCount: 0 },
      mapId: 1,
      rop2RoomId: 1,
      funcQueue: [],
      playTimePaused: false,
      saveGameState: () => game,
      saveRunRecord: () => runRecordFrom(game, 1, 0),
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      snapshot: () => ({ wait: null, queue: [], mapId: 0, op21HandoffFrame: false }),
    };
  }
  const runKey = probeSaveKeys(storage, session()).runKey;
  const fullRunRaw = JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    savedAtMs: 1,
    at: toHex(encodeRunSave({ mapId: 1, mapTitleIdx: 1, miniMapIdx: 0 }, { policy: DEFAULT_ROP2_PATCH_POLICY })),
    ia: toHex(encodeItemSave({ itemSlots: [4, 130], collSwitch: 1 })),
  });
  const iaOnlyRaw = JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    savedAtMs: 1,
    ia: toHex(encodeItemSave({ itemSlots: [130], collSwitch: 1 })),
  });
  return {
    storage,
    session,
    runKey,
    setFail(/** @type {boolean} */ v) { ctl.fail = v; },
    seedFullRun() { map.set(runKey, fullRunRaw); ctl.fail = false; },
    seedIaOnly() { map.set(runKey, iaOnlyRaw); ctl.fail = false; },
    env: () => (map.has(runKey) ? JSON.parse(map.get(runKey)) : null),
    itemOf: (/** @type {any} */ env) => decodeItemSave(fromHex(env.ia)),
    runOf: (/** @type {any} */ env) => decodeRunSave(fromHex(env.at), { policy: DEFAULT_ROP2_PATCH_POLICY }),
    adapter(/** @type {any} */ s, /** @type {any} */ policy) {
      return createRoP2SavesAdapter({ storage, publish: () => {}, session: s, policy });
    },
    lifecycle(/** @type {any} */ s, /** @type {any} */ saves, /** @type {any} */ policy) {
      const calls = { titleMounts: 0, titleUnmounts: 0, status: [], enterScene: [] };
      const c = /** @type {any} */ ({
        canvas: { dataset: {} },
        patchPolicy: policy,
        token: 1,
        gate: { isCurrent: () => false },
        reportError: () => {},
        rop2ReleaseRunInterpreter() {},
        rop2ResetWorldNav() {},
        rop2PublishWaitState() {},
        rop2RepaintAfterTap: () => s.snapshot(),
        rop2Status: (/** @type {string} */ msg) => { calls.status.push(msg); },
        state: {
          session: {
            host: {
              saves,
              audio: { handle() {} },
              title: {
                unmount() { calls.titleUnmounts += 1; },
                mount() { calls.titleMounts += 1; },
              },
            },
            gameStarted: false,
            startInFlight: false,
            fx: {},
          },
          menu: { active: { resetAnim() {}, isOpen: () => false }, lastResolvedCell: null },
          input: { softkeyStarted: false },
          frame: { prevWait: null },
        },
        rop2: {
          session: s,
          pack2: { scenario: { firstSceneId: 0 } },
          playtimePaused: false,
          frameSampleAt: 0,
          enterScene: (/** @type {number} */ id) => { calls.enterScene.push(id); },
        },
      });
      createRop2RunLifecycleHost(c);
      return { c, calls };
    },
  };
}

test('ROP2-B19 new game first run: refused room-0 autosave preserves the ia-only key and refuses the start', async () => {
  const rig = makeRop2NewGameRig();
  rig.seedIaOnly();
  const session = rig.session();
  const saves = rig.adapter(session, DEFAULT_ROP2_PATCH_POLICY);
  const { c, calls } = rig.lifecycle(session, saves, DEFAULT_ROP2_PATCH_POLICY);
  rig.setFail(true);
  await c.startRop2Run('new');
  assert.equal(c.state.session.gameStarted, false, 'a refused auto-save must not report false success by starting play');
  assert.deepEqual(calls.enterScene, [], 'the opening never runs after the refused auto-save');
  assert.equal(calls.titleMounts, 1, 'the title is remounted to surface the failure');
  assert.match(calls.status.at(-1) ?? '', /새 게임 저장에 실패/, 'localized failure status is shown');
  assert.match(c.canvas.dataset.rop2SaveError ?? '', /auto-save failed/);
  const env = rig.env();
  assert.ok(env, 'the envelope key survives the refused auto-save');
  assert.equal(env.at, undefined, 'no run record was written');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [130], collSwitch: 1 }, 'the earned key half is preserved on disk');
  assert.equal(saves.hasRunSave(), false);

  // Next boot (storage writable again): a fresh adapter/session reloads the
  // ia-only envelope and the collection key + latch are recoverable.
  rig.setFail(false);
  const session2 = rig.session();
  const saves2 = rig.adapter(session2, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves2.reloadTitleRun(session2), false, 'ia-only title reload takes the no-run arm');
  assert.deepEqual(session2.game.itemSlots, [130], 'key 130 recovered on next boot');
  assert.equal(session2.game.collSwitch, 1, 'collection latch recovered on next boot');
});

test('ROP2-B19 new game previous run: title-confirmed deletion stays deleted and the key survives a refused autosave', async () => {
  const rig = makeRop2NewGameRig();
  rig.seedFullRun();
  const session = rig.session();
  const saves = rig.adapter(session, DEFAULT_ROP2_PATCH_POLICY);
  saves.loadForMainMenu();
  assert.equal(saves.removeRunRecord(), true, 'approved deletion at confirmation succeeds');
  let env = rig.env();
  assert.equal(env.at, '', 'confirmation empties only the "at" half');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [4, 130], collSwitch: 1 }, 'confirmation keeps the "ia" half intact');

  const { c, calls } = rig.lifecycle(session, saves, DEFAULT_ROP2_PATCH_POLICY);
  rig.setFail(true);
  await c.startRop2Run('new');
  assert.equal(c.state.session.gameStarted, false, 'refused auto-save refuses the start');
  assert.deepEqual(calls.enterScene, []);
  assert.equal(calls.titleMounts, 1);
  assert.match(calls.status.at(-1) ?? '', /새 게임 저장에 실패/);
  assert.deepEqual(session.game.itemSlots, [130], 'live bag keeps only the collection key (normal carry filter)');
  env = rig.env();
  assert.ok(env, 'the envelope key survives the refused auto-save');
  assert.equal(env.at, '', 'the old run is NOT resurrected after the approved deletion');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [4, 130], collSwitch: 1 }, 'stored "ia" half preserved through the refusal');
  assert.equal(saves.hasRunSave(), false);

  rig.setFail(false);
  const session2 = rig.session();
  const saves2 = rig.adapter(session2, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves2.reloadTitleRun(session2), false, 'at-empty title reload takes the no-run arm');
  assert.ok(session2.game.itemSlots.includes(130), 'key 130 recovered on next boot');
  assert.equal(session2.game.collSwitch, 1, 'collection latch recovered on next boot');
  assert.equal(saves2.hasRunSave(), false, 'still no continuable run resurrected');
});

test('ROP2-B19 new game normal success: carry filter, map-0 record, and the opening runs', async () => {
  const rig = makeRop2NewGameRig();
  rig.seedFullRun();
  const session = rig.session();
  const saves = rig.adapter(session, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves.removeRunRecord(), true);
  const { c, calls } = rig.lifecycle(session, saves, DEFAULT_ROP2_PATCH_POLICY);
  await c.startRop2Run('new');
  assert.equal(c.state.session.gameStarted, true);
  assert.deepEqual(calls.enterScene, [0], 'the opening runs on the normal success path');
  assert.equal(calls.titleMounts, 0, 'title is not remounted on success');
  assert.equal(calls.status.some((m) => m.includes('실패')), false, 'no failure notice on success');
  const env = rig.env();
  const run = rig.runOf(env);
  assert.equal(run.mapId, 0, 'the auto-save writes the fresh map-0 record');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [130], collSwitch: 1 }, 'normal carry: non-collection items dropped, key kept');
});
test('strict-original new game: refused autosave keeps the native remove-key path and play begins', async () => {
  const rig = makeRop2NewGameRig();
  rig.seedIaOnly();
  const session = rig.session();
  const saves = rig.adapter(session, STRICT_ORIGINAL_ROP2_POLICY);
  const { c, calls } = rig.lifecycle(session, saves, STRICT_ORIGINAL_ROP2_POLICY);
  rig.setFail(true);
  await c.startRop2Run('new');
  assert.equal(rig.env(), null, 'strict-original keeps the native whole-key removal');
  assert.equal(c.state.session.gameStarted, true, 'strict-original ignores the failure and play begins');
  assert.deepEqual(calls.enterScene, [0]);
  assert.equal(calls.titleMounts, 0);
  assert.equal(calls.status.some((m) => m.includes('실패')), false);
});

/* =========================================================================
 * P2-G01: boot status / #boot-loading retirement and P2-G02 retire tick
 * ========================================================================= */

test('P2-G01: boot clears #status and retires #boot-loading once the title mounts', async () => {
  const mock = createMockPorts({ descriptor: ROP2_DESCRIPTOR, jsonMap: diskJsonMap() });
  const bootEl = mock.doc.createElement('p');
  bootEl.id = 'boot-loading';
  mock.doc.body.appendChild(bootEl);

  const runtime = createPackRuntime({
    plugin: ROP2_PLUGIN,
    ports: mock.ports,
    win: mock.win,
    doc: mock.doc,
    options: { patchMode: 'patched' },
  });
  await runtime.boot();
  try {
    const statuses = mock.getStatuses();
    assert.ok(statuses[0].includes('자료를 불러오는 중'), 'boot writes the loading sentence first');
    assert.equal(statuses.at(-1), '', 'boot completion clears #status instead of leaving it stuck');
    assert.equal(bootEl.parentNode, null, '#boot-loading is removed once the splash/title renders');
    assert.equal(mock.canvas.dataset.rop2OptionsApplied, '1,1,1,4,0,1,0', 'boot applies the default options mirror');
    assert.equal(runtime.getSnapshot().state, 'title');
  } finally {
    runtime.dispose();
  }

  const sessionSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2/adapters/session.js'), 'utf8');
  assert.ok(sessionSrc.includes("getElementById?.('boot-loading')"), 'session retires the shared boot node');
  assert.ok(sessionSrc.includes("c.notify('')"), 'session clears #status on the boot milestone');
});

test('P2-G02: S21-11 retire tick defers the idle publish until the painted frame commits', () => {
  const order = [];
  /** @type {any[]} */
  const published = [];
  const c = {
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset: {} },
    state: createRop2HostState({ patchPolicy: STRICT_ORIGINAL_ROP2_POLICY }),
    patchPolicy: STRICT_ORIGINAL_ROP2_POLICY,
    rop2: {
      menuLoading: null,
      paintingEnteredEventBeforeMenu: false,
      eventRetiredToIdleThisSlice: false,
      session: {
        wait: null,
        pendingLoader: null,
        pendingMinigame: null,
        skipping: false,
        op21HandoffFrame: false,
        snapshot: () => ({ wait: null, queue: [] }),
      },
    },
    paintRop2Overlays: () => { order.push('paint'); },
    rop2PublishWaitState: (/** @type {any} */ snap) => { order.push('publish'); published.push(snap); },
  };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    gameover: { status: () => ({ mounted: false, running: false }) },
    credits: { status: () => ({ mounted: false, running: false }) },
  };
  c.state.menu.active = { isOpen: () => false };
  c.state.frame.deferredRetireIdleSnap = { wait: null, queue: [] };

  // Retire tick: paintRop2StartedFrame returns early — nothing publishes.
  c.rop2.eventRetiredToIdleThisSlice = true;
  rop2PaintFrame(c);
  assert.deepEqual(order, [], 'retire tick publishes nothing before the HUD/cursor frame');
  assert.ok(c.state.frame.deferredRetireIdleSnap, 'idle publish stays deferred');

  // Next tick: overlays paint first, then the deferred idle publishes.
  c.rop2.eventRetiredToIdleThisSlice = false;
  rop2PaintFrame(c);
  assert.deepEqual(order, ['paint', 'publish']);
  assert.equal(published[0].wait, null);
  assert.equal(c.state.frame.deferredRetireIdleSnap, null);

  const frameSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop2/adapters/frame-loop.js'), 'utf8');
  assert.ok(frameSrc.includes('deferredRetireIdleSnap = snap'), 'retire branch stashes instead of publishing');
  assert.ok(frameSrc.includes('flushDeferredRetireIdlePublish(c)'), 'painted frame flushes the deferred publish');
});

/* =========================================================================
 * ROP2-B18: delayed-pickup queue across save / Continue / run resets
 * (the queue is web-only: native 508 B "at" + 25 B "ia" contracts hold)
 * ========================================================================= */

/** Full-bag fixture at map 41 (the observed B18 composition) with one queued
 *  op31 pickup (51, the event-174 item) and one queued op32 pickup (61). */
function makeRop2PendingRig() {
  const FULL_BAG = [16, 26, 36, 44, 46, 47, 48, 27, 38, 131, 130, 132];
  const QUEUE = [
    { itemId: 51, via: 'op31', mapId: 41 },
    { itemId: 61, via: 'op32', mapId: 41 },
  ];
  const { map, ctl, storage } = makeRop2WriteFailStorage();
  /** @returns {any} */
  function session() {
    const game = makeRop2SaveGame({
      itemSlots: [...FULL_BAG],
      collSwitch: 7,
      pendingBagPickups: QUEUE.map((e) => ({ ...e })),
      playTimeMs: 1234,
    });
    return {
      game,
      profile: { options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4], smsAgreeCount: 0 },
      mapId: 41,
      rop2RoomId: 41,
      saveGameState: () => game,
      saveRunRecord: () => runRecordFrom(game, 41, 26),
      saveItemState: () => ({
        itemSlots: game.itemSlots, collSwitch: game.collSwitch, pendingBagPickups: game.pendingBagPickups,
      }),
      installRunSave: () => {},
    };
  }
  const runKey = probeSaveKeys(storage, session()).runKey;
  const fullAt = toHex(encodeRunSave(
    { mapId: 41, mapTitleIdx: 41, miniMapIdx: 26, playTimeMs: 1234 },
    { policy: DEFAULT_ROP2_PATCH_POLICY },
  ));
  const fullIa = toHex(encodeItemSave({ itemSlots: FULL_BAG, collSwitch: 7 }));
  return {
    storage,
    session,
    FULL_BAG,
    QUEUE,
    runKey,
    setFail(/** @type {boolean} */ v) { ctl.fail = v; },
    raw: () => map.get(runKey),
    env: () => (map.has(runKey) ? JSON.parse(map.get(runKey)) : null),
    seedRaw(/** @type {any} */ env) { map.set(runKey, JSON.stringify(env)); ctl.fail = false; },
    fullEnv(/** @type {any} */ extra = {}) {
      return { format: 'roomofprey2-native-save-v1', savedAtMs: 1, at: fullAt, ia: fullIa, ...extra };
    },
    legacyEnv() {
      return {
        format: 'roomofprey2-native-save-v1', savedAtMs: 1,
        at: toHex(encodeRunSave({ mapId: 1, mapTitleIdx: 1, miniMapIdx: 0 }, { policy: DEFAULT_ROP2_PATCH_POLICY })),
        ia: toHex(encodeItemSave({ itemSlots: [16, 26], collSwitch: 0 })),
      };
    },
    adapter(/** @type {any} */ s, /** @type {any} */ policy) {
      return createRoP2SavesAdapter({ storage, publish: () => {}, session: s, policy });
    },
    itemOf(/** @type {any} */ env) { return decodeItemSave(fromHex(env.ia)); },
    /** A real VM session used only for its deliverPendingPickup machine. */
    bareVm() {
      return new Rop2GameSession({
        maps: [{ id: 0, width: 15, height: 15, imageId: 0, doors: [], sprites: [], objects: [], functions: { chunks: [] }, conditions: { chunks: [{ id: 0, hex: '' }] } }],
        sprites: [],
        imageDimensions: new Map(),
        gamePack: ROP2_PACK,
        clearCount: 0,
        patchPolicy: DEFAULT_ROP2_PATCH_POLICY,
      });
    },
  };
}

test('ROP2-B18 patched full save + cold Continue restores op31/op32 queue; freed slots deliver exactly once', () => {
  const rig = makeRop2PendingRig();
  const s1 = rig.session();
  const saves1 = rig.adapter(s1, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves1.saveRun(null, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'full save succeeds');
  const env = rig.env();
  assert.equal(env.at.length, 508 * 2, 'native "at" record stays 508 bytes');
  assert.equal(env.ia.length, 25 * 2, 'native "ia" record stays 25 bytes');
  assert.deepEqual(rig.itemOf(env), { itemSlots: rig.FULL_BAG, collSwitch: 7 });
  assert.deepEqual(env.pendingBagPickups, rig.QUEUE, 'validated queue persists in the envelope, order/via/mapId intact');

  // Cold Continue in a fresh session whose live state holds an UNSAVED queue:
  // the stored queue replaces it wholesale (no leak, no merge).
  const s2 = rig.session();
  s2.game.itemSlots = [];
  s2.game.pendingBagPickups = [{ itemId: 99, via: 'op32', mapId: 1 }];
  const saves2 = rig.adapter(s2, DEFAULT_ROP2_PATCH_POLICY);
  const decoded = saves2.loadRun({ full: true, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.ok(decoded, 'cold Continue loads');
  assert.deepEqual(s2.game.itemSlots, rig.FULL_BAG, 'Continue restores the full bag');
  assert.deepEqual(s2.game.pendingBagPickups, rig.QUEUE, 'Continue restores the stored queue exactly');

  // Space creation after reload, through the real VM delivery machine:
  // op31 (51) delivers first and stops (popup), op32 (61) needs the next slot.
  const vm = rig.bareVm();
  vm.game.itemSlots = [...s2.game.itemSlots];
  vm.game.pendingBagPickups = s2.game.pendingBagPickups;
  const count = (/** @type {number} */ id) => vm.game.itemSlots.filter((v) => v === id).length;
  assert.equal(vm.deliverPendingPickup(), false, 'a full bag delivers nothing');
  vm.game.itemSlots = vm.game.itemSlots.filter((v) => v !== 16); // use item 16: one slot frees
  assert.equal(vm.deliverPendingPickup(), true, 'the freed slot delivers the op31 pickup');
  assert.equal(count(51), 1, 'item 51 granted exactly once');
  assert.equal(count(61), 0, 'op32 pickup still queued behind the op31 popup stop');
  assert.deepEqual(vm.game.pendingBagPickups, [rig.QUEUE[1]]);
  assert.equal(vm.deliverPendingPickup(), false, 'bag is full again: no second delivery');
  assert.equal(count(51), 1, 'still exactly one 51 after a redundant delivery attempt');
  vm.game.itemSlots = vm.game.itemSlots.filter((v) => v !== 26);
  assert.equal(vm.deliverPendingPickup(), true, 'the next freed slot delivers the op32 pickup');
  assert.equal(count(61), 1, 'item 61 granted exactly once');
  assert.deepEqual(vm.game.pendingBagPickups, []);
  assert.equal(vm.deliverPendingPickup(), false, 'an empty queue delivers nothing');
  assert.equal(count(51) + count(61), 2, 'no duplicate grants after the queue drained');

  // A full save after delivery persists the delivered bag with no queue field.
  s2.game.itemSlots = [...vm.game.itemSlots];
  s2.game.pendingBagPickups = vm.game.pendingBagPickups;
  assert.equal(saves2.saveRun(null, { policy: DEFAULT_ROP2_PATCH_POLICY }), true);
  const env2 = rig.env();
  assert.equal(env2.pendingBagPickups, undefined, 'a drained queue leaves no stale envelope field');
  assert.ok(rig.itemOf(env2).itemSlots.includes(51) && rig.itemOf(env2).itemSlots.includes(61));
});

test('ROP2-B18 Restart (incl. the deferred confirm arm) and New Game discard the queue: coll keys only', () => {
  const rig = makeRop2PendingRig();
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));

  // Restart in the SAME live host: the queue is still in RAM when the loader
  // runs — it must die instead of delivering into the slots the coll-item
  // keep-filter frees (the no-pickup control carries just 131/130/132).
  const s1 = rig.session();
  const saves1 = rig.adapter(s1, DEFAULT_ROP2_PATCH_POLICY);
  assert.ok(saves1.loadRun({ full: false, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY }), 'Restart load succeeds');
  assert.deepEqual(s1.game.itemSlots, [131, 130, 132], 'Restart keeps only the collection keys, in bag order');
  assert.equal(s1.game.collSwitch, 7, 'collection latch carries over');
  assert.deepEqual(s1.game.pendingBagPickups, [], 'Restart discards the abandoned run queue');
  assert.equal(rig.env().pendingBagPickups, undefined, 'the loader auto-save writes no queue field');
  const vm1 = rig.bareVm();
  vm1.game.itemSlots = [...s1.game.itemSlots];
  vm1.game.pendingBagPickups = s1.game.pendingBagPickups;
  assert.equal(vm1.deliverPendingPickup(), false, 'nothing delivers into the freed Restart slots');
  assert.deepEqual(vm1.game.itemSlots, [131, 130, 132], 'no 51 joins the Restart carry-over');

  // The ROP2-B19 deferred title-confirm arm: reset runs, stamped save deferred.
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  const s2 = rig.session();
  const saves2 = rig.adapter(s2, DEFAULT_ROP2_PATCH_POLICY);
  assert.ok(saves2.loadRun({
    full: false, handoff: false, deferLoaderAutosave: true, policy: DEFAULT_ROP2_PATCH_POLICY,
  }));
  assert.deepEqual(s2.game.pendingBagPickups, [], 'deferred Restart reset also discards the queue');
  assert.deepEqual(s2.game.itemSlots, [131, 130, 132]);

  // New Game: stored queue + live queue both die; the stamped map-0 record
  // and the filtered carry bag are queue-free.
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  const s3 = rig.session();
  const saves3 = rig.adapter(s3, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves3.beginNewGame(s3.profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'new-game auto-save succeeds');
  assert.deepEqual(s3.game.itemSlots, [131, 130, 132], 'New Game keeps only the collection keys');
  assert.equal(s3.game.collSwitch, 7);
  assert.deepEqual(s3.game.pendingBagPickups, [], 'New Game discards the old run queue');
  assert.equal(rig.env().pendingBagPickups, undefined, 'the new-run envelope carries no queue field');
  const vm3 = rig.bareVm();
  vm3.game.itemSlots = [...s3.game.itemSlots];
  vm3.game.pendingBagPickups = s3.game.pendingBagPickups;
  assert.equal(vm3.deliverPendingPickup(), false, 'nothing delivers in the new run');
});

test('ROP2-B18 Continue never leaks an unsaved queue; legacy, strict-original and corrupt queues fabricate nothing', () => {
  const rig = makeRop2PendingRig();

  // Another (legacy) save on disk + an unsaved live queue: Continue from the
  // legacy record clears the live queue instead of delivering it later.
  rig.seedRaw(rig.legacyEnv());
  const s1 = rig.session();
  const saves1 = rig.adapter(s1, DEFAULT_ROP2_PATCH_POLICY);
  assert.ok(saves1.loadRun({ full: true, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY }));
  assert.deepEqual(s1.game.itemSlots, [16, 26], 'legacy Continue restores its own bag');
  assert.deepEqual(s1.game.pendingBagPickups, [], 'no unsaved queue leaks through a legacy Continue');

  // Strict-original: a patched artifact envelope restores no queue, and a
  // strict full save writes no queue field even with a live queue present.
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  const s2 = rig.session();
  const strict2 = rig.adapter(s2, STRICT_ORIGINAL_ROP2_POLICY);
  assert.ok(strict2.loadRun({ full: true, handoff: false, policy: STRICT_ORIGINAL_ROP2_POLICY }));
  assert.deepEqual(s2.game.itemSlots, rig.FULL_BAG, 'strict Continue still restores the native bag');
  assert.deepEqual(s2.game.pendingBagPickups, [], 'strict-original never restores the web-only queue');
  s2.game.pendingBagPickups = [{ itemId: 51, via: 'op31', mapId: 41 }];
  assert.equal(strict2.saveRun(null, { policy: STRICT_ORIGINAL_ROP2_POLICY }), true);
  assert.equal(rig.env().pendingBagPickups, undefined, 'strict-original never writes the queue field');

  // Corrupt queue entries (patched): only validated entries survive, in
  // order, with unknown keys stripped — the run itself still loads.
  rig.seedRaw(rig.fullEnv({
    pendingBagPickups: [
      { itemId: 999, via: 'op31', mapId: 41 },
      { itemId: 51, via: 'bogus', mapId: 41 },
      { itemId: 51, via: 'op31', mapId: 41 },
      'junk',
      { itemId: 52, via: 'op32', mapId: -1 },
      { itemId: 53, via: 'op32', mapId: 41, extra: 'drop-me' },
      null,
      { itemId: '54', via: 'op32', mapId: 41 },
    ],
  }));
  const s3 = rig.session();
  const saves3 = rig.adapter(s3, DEFAULT_ROP2_PATCH_POLICY);
  assert.ok(saves3.loadRun({ full: true, handoff: false, policy: DEFAULT_ROP2_PATCH_POLICY }), 'corrupt queue does not sink the run');
  assert.deepEqual(s3.game.pendingBagPickups, [
    { itemId: 51, via: 'op31', mapId: 41 },
    { itemId: 53, via: 'op32', mapId: 41 },
  ], 'only validated entries survive; no fabricated ids, unknown keys stripped');

  // A refused full save retains the prior disk contents byte-for-byte (the
  // queue included) and keeps the live queue for a later retry.
  const before = rig.raw();
  rig.setFail(true);
  const s4 = rig.session();
  const saves4 = rig.adapter(s4, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves4.saveRun(null, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'denied write reports failure');
  assert.equal(rig.raw(), before, 'stored envelope is untouched after the refused write');
  assert.deepEqual(s4.game.pendingBagPickups, rig.QUEUE, 'the live queue survives a refused save for retry');
  rig.setFail(false);
  assert.equal(saves4.saveRun(null, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'retry succeeds once storage recovers');
  assert.deepEqual(rig.env().pendingBagPickups, rig.QUEUE);
});

test('ROP2-B18 ia-only, end-switch and profile envelopes preserve the stored run (no revived deliveries)', () => {
  const rig = makeRop2PendingRig();
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  const s1 = rig.session();
  const saves1 = rig.adapter(s1, DEFAULT_ROP2_PATCH_POLICY);
  const atBefore = rig.env().at;

  // ia-only rewrite after a live delivery (used item 16, received 51): the
  // stored "at" is preserved verbatim and the envelope queue tracks the live
  // queue, so 51 cannot be delivered a second time after a Continue.
  s1.game.itemSlots = [...rig.FULL_BAG.filter((v) => v !== 16), 51];
  s1.game.pendingBagPickups = [rig.QUEUE[1]];
  assert.equal(saves1.saveItemRecord({ policy: DEFAULT_ROP2_PATCH_POLICY }), true);
  let env = rig.env();
  assert.equal(env.at, atBefore, 'ia-only save preserves the stored "at" verbatim');
  assert.deepEqual(rig.itemOf(env).itemSlots, [...rig.FULL_BAG.filter((v) => v !== 16), 51]);
  assert.deepEqual(env.pendingBagPickups, [rig.QUEUE[1]], 'ia-only save does not resurrect the delivered 51');

  // End-switch flush re-saves the STORED checkpoint: an unsaved live queue
  // (99) and bag edits are discarded in favour of the stored queue/bag.
  const storedBag = [...rig.FULL_BAG.filter((v) => v !== 16), 51];
  s1.game.itemSlots = [1, 2];
  s1.game.pendingBagPickups = [{ itemId: 99, via: 'op32', mapId: 41 }];
  assert.equal(saves1.flushCollectionSave(s1.profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), true);
  env = rig.env();
  assert.deepEqual(rig.itemOf(env).itemSlots, storedBag, 'end-switch flush re-saves the stored bag');
  assert.deepEqual(env.pendingBagPickups, [rig.QUEUE[1]], 'end-switch flush preserves the stored queue, drops the unsaved 99');
  assert.deepEqual(s1.game.pendingBagPickups, [rig.QUEUE[1]], 'live queue re-syncs to the stored checkpoint');
  assert.deepEqual(s1.game.itemSlots, storedBag, 'live bag re-syncs to the stored checkpoint');

  // Profile-only saves never rewrite the run envelope at all.
  const rawBefore = rig.raw();
  assert.equal(saves1.saveProfile(s1.profile), true);
  assert.equal(rig.raw(), rawBefore, 'profile save leaves the run envelope byte-identical');
});

test('ROP2-B18 removeRunRecord -> saveItemRecord -> loadItemRecord drops deleted queue on at:""; keeps 130/131/132 and valid runs', () => {
  const rig = makeRop2PendingRig(), policy = DEFAULT_ROP2_PATCH_POLICY;
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  const s = rig.session(), saves = rig.adapter(s, policy);
  assert.equal(saves.removeRunRecord(), true);
  s.game.itemSlots = [130, 131, 132]; assert.equal(saves.saveItemRecord({ policy }), true);
  assert.deepEqual([rig.env().at, rig.env().pendingBagPickups, rig.itemOf(rig.env()).itemSlots], ['', undefined, [130, 131, 132]]);
  s.game.itemSlots = []; assert.equal(saves.loadItemRecord(), true);
  assert.deepEqual([s.game.itemSlots, s.game.pendingBagPickups], [[130, 131, 132], []]);
  rig.seedRaw({ ...rig.fullEnv({ pendingBagPickups: rig.QUEUE }), at: '' });
  assert.equal(saves.loadItemRecord(), true); assert.deepEqual(s.game.pendingBagPickups, []);
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: rig.QUEUE }));
  s.game.itemSlots = [130, 131, 132]; s.game.pendingBagPickups = [rig.QUEUE[1]];
  assert.equal(saves.saveItemRecord({ policy }), true);
  s.game.pendingBagPickups = []; assert.equal(saves.loadItemRecord(), true);
  assert.deepEqual([rig.env().pendingBagPickups, s.game.itemSlots, s.game.pendingBagPickups], [[rig.QUEUE[1]], [130, 131, 132], [rig.QUEUE[1]]]);
});

test('ROP2-B18 valid 508-byte run pendingBagPickups drops 150/137, keeps 136/51 in order; native 199 preserved', () => {
  const rig = makeRop2PendingRig(), policy = DEFAULT_ROP2_PATCH_POLICY;
  const mixed = [150, 136, 137, 51].map((itemId, i) => ({ itemId, via: i < 2 ? 'op31' : 'op32', mapId: 41 }));
  rig.seedRaw(rig.fullEnv({ pendingBagPickups: mixed }));
  const s = rig.session(), saves = rig.adapter(s, policy);
  assert.ok(saves.loadRun({ full: true, handoff: false, policy }));
  assert.deepEqual(s.game.pendingBagPickups, [mixed[1], mixed[3]]);
  s.game.pendingBagPickups = mixed; assert.equal(saves.saveRun(null, { policy }), true);
  assert.deepEqual(rig.env().pendingBagPickups, [mixed[1], mixed[3]]);
  assert.deepEqual(decodeItemSave(encodeItemSave({ itemSlots: [136, 199], collSwitch: 0 })).itemSlots, [136, 199]);
});

/* =========================================================================
 * P2-10: one refused storage READ (getItem threw) before a successful write
 * must not overwrite/wipe the unread record (patched ROP2-B19); absence and
 * ia-only envelopes stay valid, strict-original keeps the native outcomes.
 * ========================================================================= */

/** Seeded map-1 `[4]` session shared by the P2-10 read-failure and real-port rigs. @returns {any} */
function makeRop2Map1ReadSession() {
  const game = makeRop2SaveGame({ itemSlots: [4], playTimeMs: 1000 });
  return {
    game,
    profile: { options: [0, 1, 1, 2, 1, 0, 1], endings: [31, 7, 7, 0], smsAgreeCount: 3 },
    mapId: 1,
    rop2RoomId: 1,
    saveGameState: () => game,
    saveRunRecord: () => runRecordFrom(game, 1, 0),
    saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
  };
}

/** @param {() => Error} makeError @param {(raw: any) => any} [wrapStorage] */
function makeRop2ReadThrowRig(makeError, wrapStorage = (raw) => raw) {
  const map = new Map();
  const ctl = { throwRunGets: 0, throwSobGets: 0 };
  /** @type {Array<[string, string]>} */
  const published = [];
  let runKey = null;
  let sobKey = null;
  const rawStorage = {
    getItem: (/** @type {string} */ k) => {
      if (k === runKey && ctl.throwRunGets > 0) { ctl.throwRunGets -= 1; throw makeError(); }
      if (k === sobKey && ctl.throwSobGets > 0) { ctl.throwSobGets -= 1; throw makeError(); }
      return map.has(k) ? map.get(k) : null;
    },
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => { map.set(String(k), String(v)); },
    removeItem: (/** @type {string} */ k) => { map.delete(String(k)); },
  };
  const store = wrapStorage(rawStorage);
  const keys = probeSaveKeys(store, makeRop2Map1ReadSession());
  runKey = keys.runKey;
  sobKey = keys.sobKey;
  const atHex = toHex(encodeRunSave(
    { mapId: 1, mapTitleIdx: 1, miniMapIdx: 0 },
    { policy: DEFAULT_ROP2_PATCH_POLICY },
  ));
  return {
    map,
    store,
    rig: {
      session: makeRop2Map1ReadSession,
      published,
      runKey,
      sobKey,
      profileKey: keys.profileKey,
      adapter(/** @type {any} */ s, /** @type {any} */ policy) {
        return createRoP2SavesAdapter({
          storage: store, publish: (/** @type {string} */ k, /** @type {string} */ v) => { published.push([k, v]); }, session: s, policy,
        });
      },
      armRunThrow(/** @type {number} */ n = 1) { ctl.throwRunGets = n; },
      armSobThrow(/** @type {number} */ n = 1) { ctl.throwSobGets = n; },
      clearPublished() { published.length = 0; },
      seedRun(/** @type {number[]} */ itemSlots = [4], /** @type {number} */ collSwitch = 0) {
        map.set(runKey, JSON.stringify({
          format: 'roomofprey2-native-save-v1', savedAtMs: 1, at: atHex,
          ia: toHex(encodeItemSave({ itemSlots, collSwitch })),
        }));
      },
      rawOf(/** @type {string} */ key) { return map.get(key); },
      envOf(/** @type {string} */ key) { return map.has(key) ? JSON.parse(map.get(key)) : null; },
      itemOf(/** @type {any} */ env) { return decodeItemSave(fromHex(env.ia)); },
    },
  };
}

/** Storage whose getItem can be armed to throw on the next run/"sob" reads,
 *  seeded with the map-1 [4] bag of the P2-10 reproduction. */
function makeRop2ReadFailRig() {
  const { map, store, rig } = makeRop2ReadThrowRig(() => new Error('rop2 test storage: read refused'));
  return {
    storage: store,
    ...rig,
    seedIaOnly(/** @type {number[]} */ itemSlots = [130], /** @type {number} */ collSwitch = 1) {
      map.set(rig.runKey, JSON.stringify({
        format: 'roomofprey2-native-save-v1', savedAtMs: 1,
        ia: toHex(encodeItemSave({ itemSlots, collSwitch })),
      }));
    },
    setRaw(/** @type {string} */ key, /** @type {string | undefined} */ v) {
      if (v === undefined) map.delete(key); else map.set(key, v);
    },
  };
}

test('P2-10 patched shop entry: a refused run read keeps the live [4] bag, then the purchase lands [4,130] with at intact', () => {
  const rig = makeRop2ReadFailRig();
  rig.seedRun([4], 0);
  const atBefore = rig.envOf(rig.runKey).at;
  const rawBefore = rig.rawOf(rig.runKey);
  const s = rig.session();
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  rig.armRunThrow();
  assert.deepEqual(saves.loadItemRecord(), { ok: false, reason: 'storage-read-failed' }, 'patched load refuses on the thrown read');
  assert.deepEqual(s.game.itemSlots, [4], 'live bag survives the refused shop-entry read (repro #1)');
  assert.equal(s.game.collSwitch, 0);
  assert.equal(rig.rawOf(rig.runKey), rawBefore, 'stored record untouched');
  assert.equal(purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY), true, 'retry purchase succeeds');
  assert.deepEqual(s.game.itemSlots, [4, 130], 'purchase adds 130 beside the preserved 4, never [130] alone');
  const env = rig.envOf(rig.runKey);
  assert.equal(env.at, atBefore, 'stored at preserved verbatim');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [4, 130], collSwitch: 1 });
});

test('P2-10 patched purchase: a refused read in saveItemRecord refuses storage-read-failed, rolls back, preserves bytes; retry succeeds', () => {
  const rig = makeRop2ReadFailRig();
  rig.seedRun([4], 0);
  const rawBefore = rig.rawOf(rig.runKey);
  const s = rig.session();
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  rig.armRunThrow();
  const res = purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY);
  assert.deepEqual(res, { ok: false, reason: 'storage-read-failed' }, 'read failure is separate from bag-full and save-failed (repro #2)');
  assert.deepEqual(s.game.itemSlots, [4], 'tentative key rolled back');
  assert.equal(s.game.collSwitch, 0, 'tentative coll bit rolled back');
  assert.equal(rig.rawOf(rig.runKey), rawBefore, 'prior bytes preserved byte-for-byte, at included');
  assert.equal(purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY), true, 'retry with reads restored succeeds');
  assert.deepEqual(rig.itemOf(rig.envOf(rig.runKey)), { itemSlots: [4, 130], collSwitch: 1 });
});

test('P2-10 patched absence and ia-only envelopes remain valid purchase states', () => {
  const rig = makeRop2ReadFailRig();
  const s = rig.session();
  s.game.itemSlots = [];
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(saves.loadItemRecord(), true, 'absent record loads as the native empty bag');
  assert.deepEqual(s.game.itemSlots, []);
  assert.equal(purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY), true, 'first-time purchase on absence succeeds');
  let env = rig.envOf(rig.runKey);
  assert.equal(env.at, undefined, 'no at invented for a first purchase');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [130], collSwitch: 1 });

  const rig2 = makeRop2ReadFailRig();
  rig2.seedIaOnly([130], 1);
  const s2 = rig2.session();
  s2.game.itemSlots = [130];
  s2.game.collSwitch = 1;
  const saves2 = rig2.adapter(s2, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(purchaseRop2TitleItem(s2.game, saves2, 1, DEFAULT_ROP2_PATCH_POLICY), true, 'ia-only record accepts the second key');
  env = rig2.envOf(rig2.runKey);
  assert.equal(env.at, undefined, 'ia-only envelope stays ia-only');
  assert.deepEqual(rig2.itemOf(env), { itemSlots: [130, 131], collSwitch: 3 });
});

test('P2-10 strict-original: refused reads keep the native outcomes (bag cleared at shop entry, at dropped on purchase overwrite)', () => {
  const rig = makeRop2ReadFailRig();
  rig.seedRun([4], 0);
  const s = rig.session();
  const strict = rig.adapter(s, STRICT_ORIGINAL_ROP2_POLICY);
  rig.armRunThrow();
  assert.equal(strict.loadItemRecord(), true, 'strict load keeps the native absent-arm result');
  assert.deepEqual(s.game.itemSlots, [], 'strict shop entry still wipes the live bag (native MX_sdLoadData<0 arm)');
  assert.equal(purchaseRop2TitleItem(s.game, strict, 0, STRICT_ORIGINAL_ROP2_POLICY), true, 'strict purchase still reports native success');
  assert.deepEqual(rig.itemOf(rig.envOf(rig.runKey)), { itemSlots: [130], collSwitch: 1 }, 'item 4 permanently lost under strict-original (retained native loss)');

  const rig2 = makeRop2ReadFailRig();
  rig2.seedRun([4], 0);
  const s2 = rig2.session();
  const strict2 = rig2.adapter(s2, STRICT_ORIGINAL_ROP2_POLICY);
  rig2.armRunThrow();
  assert.equal(purchaseRop2TitleItem(s2.game, strict2, 0, STRICT_ORIGINAL_ROP2_POLICY), true);
  const env = rig2.envOf(rig2.runKey);
  assert.equal(env.at, undefined, 'strict saveItemRecord still drops the unread at (native loss retained)');
  assert.deepEqual(rig2.itemOf(env), { itemSlots: [4, 130], collSwitch: 1 });
});

test('P2-10 patched saveEndSwitch: refused run/sob reads abort before any key is modified; retry preserves endings [31,7,7]', () => {
  const rig = makeRop2ReadFailRig();
  const s = rig.session();
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  const profile = { options: [0, 1, 1, 2, 1, 0, 1], endings: [31, 7, 7, 0], smsAgreeCount: 3, didAgreeSmsCnt: 3 };
  assert.equal(saves.saveProfile(profile), true, 'seed sob+profile (sound OFF)');
  rig.seedRun([16], 0);
  const sobBefore = rig.rawOf(rig.sobKey);
  const profileBefore = rig.rawOf(rig.profileKey);
  const runBefore = rig.rawOf(rig.runKey);

  s.game.itemSlots = [99];
  rig.armRunThrow();
  rig.clearPublished();
  assert.equal(saves.flushCollectionSave(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'refused run read refuses the flush');
  assert.equal(rig.rawOf(rig.sobKey), sobBefore, 'sob untouched (sound byte preserved)');
  assert.equal(rig.rawOf(rig.profileKey), profileBefore, 'profile untouched');
  assert.equal(rig.rawOf(rig.runKey), runBefore, 'run envelope untouched');
  assert.deepEqual(s.game.itemSlots, [99], 'live bag not re-synced from an unread checkpoint');
  assert.equal(rig.published.some(([k]) => k === 'rop2SaveProfile'), false, 'no false collection-saved publish');

  rig.armSobThrow();
  assert.equal(saves.flushCollectionSave(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'refused sob read refuses the flush');
  assert.equal(rig.rawOf(rig.sobKey), sobBefore, 'sob still untouched');
  assert.equal(rig.rawOf(rig.runKey), runBefore, 'run still untouched');

  assert.equal(saves.flushCollectionSave(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'valid retry succeeds');
  assert.deepEqual(saves.loadProfile().endings, [31, 7, 7, 0], 'ending flags preserved for the retry');
  assert.equal(saves.loadProfile().options[0], 0, 'sound OFF preserved');
  assert.deepEqual(s.game.itemSlots, [16], 'retry re-syncs the live bag to the stored checkpoint');
  assert.deepEqual(rig.itemOf(rig.envOf(rig.runKey)), { itemSlots: [16], collSwitch: 0 });
});

test('P2-10 patched saveProfile: a refused sob read aborts before any write; strict-original keeps the native overwrite', () => {
  const rig = makeRop2ReadFailRig();
  const s = rig.session();
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  const before = { options: [0, 1, 1, 2, 1, 0, 1], endings: [1, 0, 0, 0], smsAgreeCount: 7, didAgreeSmsCnt: 7 };
  const edited = { options: [1, 1, 1, 2, 1, 0, 1], endings: [1, 2, 0, 0], smsAgreeCount: 9, didAgreeSmsCnt: 9 };
  assert.equal(saves.saveProfile(before), true);
  const sobBefore = rig.rawOf(rig.sobKey);
  const profileBefore = rig.rawOf(rig.profileKey);
  rig.armSobThrow();
  rig.clearPublished();
  assert.equal(saves.saveProfile(edited), false, 'patched save refuses on the unread sob snapshot');
  assert.equal(rig.rawOf(rig.sobKey), sobBefore, 'stored sob (sound OFF) intact');
  assert.equal(rig.rawOf(rig.profileKey), profileBefore, 'profile store intact');
  assert.equal(rig.published.some(([k]) => k === 'rop2SaveProfile'), false, 'no false profile publish');
  assert.equal(saves.saveProfile(edited), true, 'retry succeeds');
  assert.deepEqual(saves.loadProfile().options, edited.options);
  assert.equal(saves.loadProfile().smsAgreeCount, 9);

  rig.setRaw(rig.sobKey, sobBefore);
  rig.setRaw(rig.profileKey, profileBefore);
  const strict = rig.adapter(s, STRICT_ORIGINAL_ROP2_POLICY);
  rig.armSobThrow();
  assert.equal(strict.saveProfile(edited), true, 'strict saveProfile keeps the native result');
  assert.deepEqual(strict.loadProfile().options, edited.options, 'strict overwrote the unread sob (native loss retained)');
});

test('P2-10 patched beginNewGame: refused run/sob reads abort before LoadForMainMenu or any write; retry succeeds', () => {
  const rig = makeRop2ReadFailRig();
  const s = rig.session();
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  const profile = { options: [0, 1, 1, 2, 1, 0, 1], endings: [1, 0, 0, 0], smsAgreeCount: 0 };
  assert.equal(saves.saveProfile(profile), true, 'seed sob (sound OFF)');
  rig.seedRun([130], 1);
  const sobBefore = rig.rawOf(rig.sobKey);
  const profileBefore = rig.rawOf(rig.profileKey);
  const runBefore = rig.rawOf(rig.runKey);

  s.game.itemSlots = [9];
  s.game.collSwitch = 5;
  rig.armRunThrow();
  assert.equal(saves.beginNewGame(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'refused run read refuses the new game');
  assert.deepEqual(s.game.itemSlots, [9], 'live game untouched before LoadForMainMenu');
  assert.equal(s.game.collSwitch, 5);
  assert.equal(rig.rawOf(rig.runKey), runBefore, 'stored run intact');
  assert.equal(rig.rawOf(rig.sobKey), sobBefore, 'stored sob intact');

  rig.armSobThrow();
  assert.equal(saves.beginNewGame(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'refused sob read refuses the new game');
  assert.deepEqual(s.game.itemSlots, [9], 'live game still untouched');
  assert.equal(rig.rawOf(rig.runKey), runBefore, 'stored run intact');
  assert.equal(rig.rawOf(rig.sobKey), sobBefore, 'stored sob intact');
  assert.equal(rig.rawOf(rig.profileKey), profileBefore, 'profile store intact');

  assert.equal(saves.beginNewGame(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'valid retry starts the new game');
  assert.deepEqual(s.game.itemSlots, [130], 'collection key carry survives the retry');
  assert.equal(saves.hasRunSave(), true);
  assert.deepEqual(saves.loadProfile().options, profile.options, 'sound byte survives the new-game sob rewrite');
});

/* =========================================================================
 * P2-10 follow-up: the REAL local-storage port (bootS08Host path). Its
 * default getItem degrades a refused read to null, which used to defeat
 * the adapter guards; the opt-in throwOnError rethrow reaches them.
 * ========================================================================= */

/** Real `createLocalStoragePort` over a backing store armed to throw
 *  SecurityError on chosen getItem calls, seeded with map-1 [4]. */
function makeRop2RealPortRig() {
  const { store, rig } = makeRop2ReadThrowRig(
    () => Object.assign(new Error('storage read refused'), { name: 'SecurityError' }),
    (raw) => createLocalStoragePort({ storage: raw }),
  );
  return { port: store, ...rig };
}

test('P2-10 real port: default getItem degrades to null; cold entry and purchase repros deny through throwOnError, retry lands [4,130]', () => {
  const rig = makeRop2RealPortRig();
  rig.seedRun([4], 0);
  const atBefore = rig.envOf(rig.runKey).at;
  const rawBefore = rig.rawOf(rig.runKey);
  assert.equal(rig.port.getItem.length, 1, 'port getItem arity preserved with the opt-in');
  rig.armRunThrow();
  assert.equal(rig.port.getItem(rig.runKey), null, 'default callers and other games still degrade to null');
  rig.armRunThrow();
  assert.throws(() => rig.port.getItem(rig.runKey, { throwOnError: true }), /storage read refused/, 'explicit opt-in rethrows');

  // Cold shop: EMPTY live game, [4] only on disk. Entry read #1 denied.
  const s = rig.session();
  s.game.itemSlots = [];
  const saves = rig.adapter(s, DEFAULT_ROP2_PATCH_POLICY);
  rig.armRunThrow();
  assert.deepEqual(saves.loadItemRecord(), { ok: false, reason: 'storage-read-failed' }, 'cold entry load denied through the real port (repro #1)');
  assert.deepEqual(s.game.itemSlots, [], 'empty live bag untouched by the refused load');
  assert.equal(rig.rawOf(rig.runKey), rawBefore, 'stored at/ia preserved byte-for-byte');
  assert.equal(saves.loadItemRecord(), true, 'explicit entry retry succeeds');
  assert.deepEqual(s.game.itemSlots, [4], 'retry loads the stored [4]');

  // Purchase read #2 denied through the same wrapper.
  rig.armRunThrow();
  assert.deepEqual(
    purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY),
    { ok: false, reason: 'storage-read-failed' },
    'purchase denied, never cash state 37 (repro #2)',
  );
  assert.deepEqual(s.game.itemSlots, [4], 'tentative key rolled back');
  assert.equal(s.game.collSwitch, 0);
  assert.equal(rig.rawOf(rig.runKey), rawBefore, 'at preserved through the denied purchase');
  assert.equal(purchaseRop2TitleItem(s.game, saves, 0, DEFAULT_ROP2_PATCH_POLICY), true, 'retry purchase succeeds');
  const env = rig.envOf(rig.runKey);
  assert.equal(env.at, atBefore, 'stored at preserved verbatim after retry');
  assert.deepEqual(rig.itemOf(env), { itemSlots: [4, 130], collSwitch: 1 });
});

test('P2-10 real port: strict-original keeps null handling; gameover flush denied through the wrapper preserves endings', () => {
  const rig = makeRop2RealPortRig();
  rig.seedRun([4], 0);
  const s = rig.session();
  const strict = rig.adapter(s, STRICT_ORIGINAL_ROP2_POLICY);
  rig.armRunThrow();
  assert.equal(strict.loadItemRecord(), true, 'strict load through the wrapper keeps the native result');
  assert.deepEqual(s.game.itemSlots, [], 'strict cold entry still wipes the live bag (native null handling retained)');

  const rig2 = makeRop2RealPortRig();
  const s2 = rig2.session();
  const saves2 = rig2.adapter(s2, DEFAULT_ROP2_PATCH_POLICY);
  const profile = { options: [0, 1, 1, 2, 1, 0, 1], endings: [31, 7, 7, 0], smsAgreeCount: 3, didAgreeSmsCnt: 3 };
  assert.equal(saves2.saveProfile(profile), true, 'seed sob+profile through the wrapper (sound OFF)');
  rig2.seedRun([16], 0);
  const sobBefore = rig2.rawOf(rig2.sobKey);
  const runBefore = rig2.rawOf(rig2.runKey);
  s2.game.itemSlots = [99];
  rig2.armRunThrow();
  rig2.clearPublished();
  assert.equal(saves2.flushCollectionSave(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false, 'gameover flush denied on the refused run read');
  assert.equal(rig2.rawOf(rig2.sobKey), sobBefore, 'sob untouched through the wrapper');
  assert.equal(rig2.rawOf(rig2.runKey), runBefore, 'run envelope untouched through the wrapper');
  assert.deepEqual(s2.game.itemSlots, [99], 'live bag not re-synced from an unread checkpoint');
  assert.equal(saves2.flushCollectionSave(profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), true, 'valid retry succeeds');
  assert.deepEqual(saves2.loadProfile().endings, [31, 7, 7, 0], 'ending flags preserved for the retry');
  assert.equal(saves2.loadProfile().options[0], 0, 'sound OFF preserved');
});

// ROP2-B19 adapter half-write & read/write failure regressions (F1-F3, F9)

/** Key-scoped read/write fault wrapper over `makeRop2ReadFailRig` (order-independent). */
function makeRop2B19HalfWriteRig() {
  const base = makeRop2ReadFailRig();
  const faultReadKeys = new Set();
  const ctl = { rejectProfileAfterSob: false, rejectMap0Run: false, sobWrites: 0, setItemReturn: 'undefined' };
  const storage = {
    getItem: (/** @type {string} */ k) => { if (faultReadKeys.has(k)) throw new Error('read failed'); return base.storage.getItem(k); },
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => {
      if (ctl.setItemReturn === 'false') return false;
      if (k === base.sobKey) ctl.sobWrites += 1;
      if (ctl.rejectProfileAfterSob && k === base.profileKey && ctl.sobWrites > 0) throw new Error('profile refused');
      if (ctl.rejectMap0Run && k === base.runKey) {
        const env = JSON.parse(String(v));
        if (typeof env?.at === 'string' && env.at.length === RUN_SAVE_BYTES * 2
          && decodeRunSave(fromHex(env.at), { policy: DEFAULT_ROP2_PATCH_POLICY }).mapId === 0) {
          throw new Error('map0 run refused');
        }
      }
      base.storage.setItem(k, v);
      return undefined;
    },
    removeItem: base.storage.removeItem,
  };
  const s = base.session();
  const profile = { options: [0, 1, 1, 2, 1, 0, 1], endings: [31, 7, 7, 0], smsAgreeCount: 3 };
  s.profile = { options: [...profile.options], endings: [...profile.endings], smsAgreeCount: 3 };
  const saves = createRoP2SavesAdapter({ storage, publish: () => {}, session: s, policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.equal(saves.saveProfile(s.profile), true);
  base.seedRun([4, 130], 1);
  ctl.sobWrites = 0;
  return { base, s, saves, profile, faultReadKeys, ctl, sobOf: () => decodeOptionSave(fromHex(base.envOf(base.sobKey).sob)) };
}

test('ROP2-B19 hasRunSave({reportReadFailure:true}) signals null on transient read failure while hasRunSave() stays boolean', () => {
  const { base, saves, faultReadKeys } = makeRop2B19HalfWriteRig();
  assert.equal(saves.hasRunSave(), true);
  assert.equal(saves.hasRunSave({ reportReadFailure: true }), true);
  faultReadKeys.add(base.runKey);
  assert.equal(saves.hasRunSave({ reportReadFailure: true }), null);
  assert.equal(saves.hasRunSave(), false);
  faultReadKeys.delete(base.runKey);
  assert.equal(saves.hasRunSave({ reportReadFailure: true }), true);
  assert.equal(saves.hasRunSave(), true);
});

test('ROP2-B19 beginNewGame refuses and preserves endings + key 130 on profile-after-sob or map0 run write failure', () => {
  for (const fault of /** @type {const} */ (['rejectProfileAfterSob', 'rejectMap0Run'])) {
    const rig = makeRop2B19HalfWriteRig();
    rig.ctl[fault] = true;
    assert.equal(rig.saves.beginNewGame(rig.s.profile, { policy: DEFAULT_ROP2_PATCH_POLICY }), false);
    assert.deepEqual(rig.sobOf().endings, [31, 7, 7, 0]);
    assert.deepEqual(rig.base.envOf(rig.base.profileKey).endings, [31, 7, 7, 0]);
    assert.deepEqual(rig.s.profile.endings, [31, 7, 7, 0]);
    const runEnv = rig.base.envOf(rig.base.runKey);
    assert.ok(runEnv && rig.base.itemOf(runEnv).itemSlots.includes(130));
  }
});

test('ROP2-B19 flushCollectionSave refuses and preserves old records on transient read or profile-after-sob write failure', () => {
  const next = { options: [0, 1, 1, 2, 1, 0, 1], endings: [31, 15, 7, 0], smsAgreeCount: 3, didAgreeSmsCnt: 3 };
  for (const mode of /** @type {const} */ (['runRead', 'sobRead', 'profileAfterSob'])) {
    const { base, saves, profile, faultReadKeys, ctl, sobOf } = makeRop2B19HalfWriteRig();
    const before = [base.rawOf(base.sobKey), base.rawOf(base.profileKey), base.rawOf(base.runKey)];
    if (mode === 'runRead') faultReadKeys.add(base.runKey);
    else if (mode === 'sobRead') faultReadKeys.add(base.sobKey);
    else ctl.rejectProfileAfterSob = true;
    assert.equal(saves.flushCollectionSave(next, { policy: DEFAULT_ROP2_PATCH_POLICY }), false);
    assert.deepEqual(sobOf(), profile);
    assert.deepEqual([base.rawOf(base.profileKey), base.rawOf(base.runKey)], before.slice(1));
    if (mode !== 'profileAfterSob') assert.equal(base.rawOf(base.sobKey), before[0]);
  }
});

test('ROP2-B19 storage setItem returning false reports failed writes while undefined succeeds', () => {
  const { base, saves, s, ctl, profile } = makeRop2B19HalfWriteRig();
  const policy = DEFAULT_ROP2_PATCH_POLICY;
  const next = { ...profile, endings: [31, 15, 7, 0] };
  assert.equal(saves.saveRun(null, { policy }), true);
  const before = [base.rawOf(base.sobKey), base.rawOf(base.profileKey), base.rawOf(base.runKey)];
  ctl.setItemReturn = 'false';
  for (const fn of [() => saves.saveRun(null, { policy }), () => saves.saveProfile(next),
    () => saves.saveItemRecord({ policy }), () => saves.flushCollectionSave(next, { policy }),
    () => saves.beginNewGame(s.profile, { policy })]) assert.equal(fn(), false);
  assert.deepEqual([base.rawOf(base.sobKey), base.rawOf(base.profileKey), base.rawOf(base.runKey)], before);
  const port = createLocalStoragePort({ storage: base.storage });
  const portSaves = createRoP2SavesAdapter({ storage: port, publish: () => {}, session: s, policy });
  port.close();
  assert.equal(portSaves.saveRun(null, { policy }), false);
  assert.equal(portSaves.saveProfile(next), false);
});

test('ROP2-B19 / S21-19: collection-save tap survives rop2WorldTouchFrameHead with idle VM and acknowledges (S22-11 kept)', async () => {
  for (const [mode, policy] of /** @type {const} */ ([['patched', DEFAULT_ROP2_PATCH_POLICY], ['strict', STRICT_ORIGINAL_ROP2_POLICY]])) {
    const mock = createMockPorts(), canvas = mock.ports.surface.canvas;
    let now = 1000, worldTouches = 0;
    const session = {
      wait: null, mapId: 120, funcQueue: [],
      effects: [{ type: 'quicksavePrompt', mapId: 120 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 }],
      game: { itemSlots: [], collSwitch: 0, timer2: null, doors: [], zones: [], edgeMap: [], titleBannerStep: -1 },
      snapshot: () => ({ wait: null, queue: [], error: null, mapId: 120 }),
      tick() {}, endEventToIdle() {},
      exportProfile: () => ({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 16, 0, 0], smsAgreeCount: 0 }),
    };
    const c = installRop2HostStack(/** @type {any} */ ({
      canvas, doc: mock.doc, win: mock.win, ports: mock.ports, shell: null, INSPECT: false, token: 1,
      gate: { isCurrent: () => true }, patchPolicy: policy, nowMs: () => now, rop2Status() {},
      renderer: { ctx: canvas.getContext('2d'), presentation: null, present() {}, clearImageCache() {} },
      rop2: {
        session, menuLoading: null, frameSampleAt: 0,
        content: { textBanks: { 't/T_SYS': { entries: Object.assign([], { 18: '콜렉션 저장중', 19: '콜렉션 저장완료' }) } } },
        pack2: { scenario: { byScene: new Map() }, imageDimensions: new Map(), sprites: { raw: { sprites: [] } } },
        advanceRoomTick: () => false, renderRoom: async () => null, paintDialogue: () => ({ drawn: 0 }),
      },
      state: createRop2HostState({ patchPolicy: policy }),
    }));
    c.state.session.gameStarted = true;
    c.state.session.host.saves.mount();
    const origWorldTouch = c.rop2WorldTouchFrame;
    c.rop2WorldTouchFrame = (/** @type {number} */ x, /** @type {number} */ y) => { worldTouches += 1; return origWorldTouch(x, y); };
    const stepFrame = () => c.rop2FrameOwnerOnce(now += 50);
    await stepFrame(); // op70 -> collSaveStep=3
    await stepFrame(); // 3 -> 2 (saving)
    assert.equal(c.state.save.collSaveStep, 2);
    await c.routeRoP2LogicalTap(120, 200);
    assert.equal(canvas.dataset.rop2SoftkeyTap, `120,200:quicksave:touch-${mode === 'patched' ? 'dropped' : 'pending'}`);
    await stepFrame(); // 2 -> 1 (done): strict S22-11 acks, patched B19 holds collSaveStep=1
    assert.equal(worldTouches, 0, `${mode}: saving tap must not reach world touch`);
    if (mode === 'strict') {
      assert.deepEqual([c.state.save.collSaveStep, canvas.dataset.rop2SoftkeyTap], [0, '120,200:quicksave-frame']);
      await stepFrame(); // wrapper hold ends -> op24 returns to title
    } else {
      assert.equal(c.state.save.collSaveStep, 1, 'B19 holds completion popup without early dismissal');
      await stepFrame(); // idle frame without input still holds
      assert.equal(c.state.save.collSaveStep, 1);
      await c.routeRoP2LogicalTap(120, 200);
      await stepFrame(); // acks via rop2SaveTouchFrameHead, then op24 returns to title
      assert.deepEqual([worldTouches, c.state.save.collSaveStep, canvas.dataset.rop2SoftkeyTap, canvas.dataset.rop2WorldSave], [0, 0, '120,200:quicksave-frame', 'idle']);
    }
    assert.deepEqual([canvas.dataset.rop2HostError, canvas.dataset.rop2WorldTap, c.state.session.gameStarted, canvas.dataset.rop2State], [undefined, undefined, false, 'title']);
  }
});
