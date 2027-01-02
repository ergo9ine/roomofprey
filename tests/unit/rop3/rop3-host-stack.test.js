// @ts-check
/**
 * Wave 3 Stage 3C-2 Pack 3 host-stack tests: the twelve-lane install /
 * teardown contract, the headless runtime lifecycle, the live `bootPack3`
 * cutover, and the Pack-3 host state helper contracts.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ROP3_DESCRIPTOR, ROP3_PLUGIN, bootPack3 } from '../../../src/packs/rop3/index.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { disposeRop3HostStack, installRop3HostStack } from '../../../src/packs/rop3/adapters/stack.js';
import {
  clampRoP3ClockDelta,
  hostKeyDeliveryAllowed,
  isRoP3SkipPoint,
  rop3SkipEntryAllows,
  rop3SkipZone,
} from '../../../src/packs/rop3/adapters/state.js';
import {
  DEFAULT_ROP3_PATCH_POLICY,
  STRICT_ROP3_PATCH_POLICY,
  getActiveRoP3PatchPolicy,
  setActiveRoP3PatchPolicy,
} from '../../../src/packs/rop3/domain/patches/policy.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import {
  FakeAudio,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from '../../helpers/dom-canvas-stub.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS3 = path.join(ROOT, 'public', 'assets3');

/** @type {Record<string, any> | null} */
let cachedJsonMap = null;

/** @returns {Record<string, any>} */
function diskJsonMap() {
  if (cachedJsonMap) return cachedJsonMap;
  /** @param {string} rel @returns {any} */
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS3, rel), 'utf8'));
  cachedJsonMap = {
    'manifest.json': read('manifest.json'),
    'maps.json': read('maps.json'),
    'sprites.json': read('sprites.json'),
    'font.json': read('font.json'),
    'content.json': read('content.json'),
    'particles.json': read('particles.json'),
    'shell-records.json': read('shell-records.json'),
    'catalogs.json': read('catalogs.json'),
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

test('installRop3HostStack installs every lane and disposes caches/policy/margin taps idempotently', () => {
  const mock = createMockPorts({ descriptor: ROP3_DESCRIPTOR });
  const canvas = mock.ports.surface.canvas;
  const patchPolicy = STRICT_ROP3_PATCH_POLICY;
  let restored = 0;
  let marginDetached = 0;
  const c = {
    canvas,
    doc: mock.doc,
    win: mock.win,
    ports: mock.ports,
    shell: null,
    token: 1,
    gate: { isCurrent: () => true },
    patchPolicy,
    renderer: {
      ctx: canvas.getContext('2d'),
      clearedImageCache: false,
      clearImageCache() { this.clearedImageCache = true; },
    },
    rop3: { session: { world3Hooks: {} } },
    locationHref: () => 'http://127.0.0.1/?game=3',
    locationSearch: () => '?game=3',
    fetchJson: async () => ({}),
    sessionAbort: new AbortController(),
    restoreActivePolicy: () => { restored += 1; },
    setMarginTapHandler: (fn) => { if (fn === null) marginDetached += 1; },
  };

  const installed = installRop3HostStack(c);
  assert.equal(installed, c);
  for (const key of [
    // art-saves
    'ensureRoP3HostArt', 'buildRop3ItemData', 'loadRoP3RecordImage', 'rop3StimerImage',
    // menus-shell
    'rop3ShellText', 'rop3OptionCells', 'rop3OpenGameMenu', 'rop3OpenLeaf',
    // quick-menu
    'rop3QmKeyNative', 'rop3SituationKey', 'rop3DeferQmTap',
    // notebook
    'rop3NotebookKeyNative', 'rop3NbKey', 'rop3LeafTap',
    // collection-front
    'rop3OpenCollection', 'rop3OpenFront', 'rop3CollectionSlice',
    // room-paint
    'rop3PaintRoomAndDialogue', 'rop3RenderRoomWithBand',
    // minigames
    'mountRoP3Minigame', 'rop3InputLive', 'rop3MiniStep',
    // run-lifecycle
    'startRoP3Run', 'rop3ReturnToMainMenu', 'ensureRoP3GameOverMount',
    // frame-loop
    'rop3GameSlice', 'rop3Pump', 'rop3PaintFrame', 'rop3WallNow', 'attachRop3LifecycleListeners',
    // world-input
    'handleRoP3WorldTap', 'rop3RoomKeyGateOpen', 'rop3ResetWorldNav',
    // input-router
    'routeRoP3LogicalTap', 'handleRoP3Keydown', 'handleRoP3Keyup', 'attachRop3InputListeners',
    // session-bridge
    'requestRoP3QuickSave',
  ]) {
    assert.equal(typeof c[key], 'function', `${key} must be installed`);
  }
  assert.ok(c.state, 'the shared host state is created during install');
  assert.ok(c.state.session.host, 'the adapter set is created during install');
  assert.ok(c.state.session.sessionObj, 'the session seam is created during install');
  assert.ok(c.state.session.runDriver, 'the run driver is created during install');
  assert.ok(c.rop3.session.world3Hooks.cashSwitch0, 'the cash-switch hook is wired');

  c.state.art.spriteDefCache.set('spr', null);
  c.state.art.worldObjCache = { key: 'cached' };
  c.state.art.hostArt = { font: null };
  c.state.art.hostArtPromise = Promise.resolve(null);
  c.state.art.stimerArt = { width: 1 };
  c.state.frame.pumpRaf = 123;

  disposeRop3HostStack(c);
  assert.equal(c.state.frame.pumpRaf, 0);
  assert.equal(c.state.art.spriteDefCache.size, 0);
  assert.equal(c.state.art.worldObjCache, null);
  assert.equal(c.state.art.hostArt, null);
  assert.equal(c.state.art.hostArtPromise, null);
  assert.equal(c.state.art.stimerArt, null);
  assert.equal(c.renderer.clearedImageCache, true);
  assert.equal(restored, 1);
  assert.equal(marginDetached, 1);

  disposeRop3HostStack(c);
  assert.equal(restored, 1, 'teardown is idempotent');
  assert.equal(marginDetached, 1, 'the margin handler is detached once');
});

test('ROP3_PLUGIN boots headlessly over mock ports and rolls back a failed boot', async () => {
  const previousPolicy = getActiveRoP3PatchPolicy();
  const previousDocument = globalThis.document;
  const previousImage = globalThis.Image;
  const previousFetch = globalThis.fetch;
  try {
    const mock = createMockPorts({ descriptor: ROP3_DESCRIPTOR, jsonMap: diskJsonMap() });
    // The shared Renderer decodes the pack art through the process document +
    // Image constructor; the mock host supplies both deterministically.
    globalThis.document = mock.doc;
    globalThis.Image = createFakeImageClass();
    globalThis.fetch = createLocalFetch(path.join(ROOT, 'public'));
    const runtime = createPackRuntime({
      plugin: ROP3_PLUGIN,
      ports: mock.ports,
      win: mock.win,
      doc: mock.doc,
      options: { patchMode: 'strict-original' },
    });
    await runtime.boot();
    const snapshot = runtime.getSnapshot();
    assert.equal(snapshot.pack, 3);
    assert.equal(snapshot.state, 'title');
    assert.equal(snapshot.ports, true);
    assert.equal(mock.canvas.dataset.rop3PatchMode, 'strict-original');

    runtime.step();
    runtime.paint();
    assert.equal(runtime.handleInput({ kind: 'keydown', ...keyEvent({ key: 'Enter' }) }), true);
    assert.equal(runtime.handleInput({ kind: 'keyup', ...keyEvent({ key: 'Enter' }) }), true);
    runtime.instance.onLifecycle('hidden');
    runtime.instance.onLifecycle('visible');
    runtime.dispose();
    runtime.dispose();
    assert.equal(runtime.getSnapshot().state, 'disposed');

    const failing = createMockPorts({ descriptor: ROP3_DESCRIPTOR });
    const failed = createPackRuntime({
      plugin: ROP3_PLUGIN,
      ports: failing.ports,
      win: failing.win,
      doc: failing.doc,
    });
    await assert.rejects(() => failed.boot(), (error) => {
      assert.equal(error?.code, 'BOOT_INIT_FAILED');
      return true;
    });
    assert.equal(failed.getSnapshot().state, 'disposed');
  } finally {
    setActiveRoP3PatchPolicy(previousPolicy);
    globalThis.document = previousDocument;
    globalThis.Image = previousImage;
    globalThis.fetch = previousFetch;
  }
});

test('bootPack3 runs the live browser path without html[data-pack] and keeps the active policy', { timeout: 180000 }, async () => {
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
    policy: getActiveRoP3PatchPolicy(),
  };
  const rafCallbacks = [];
  const { doc, canvas } = createFakeDocument({ width: 240, height: 400, recordCalls: false });
  /** @type {Record<string, string>} */
  const documentAttributes = {};
  doc.documentElement = {
    dataset: { inspect: '0' },
    setAttribute(/** @type {string} */ name, /** @type {string} */ value) {
      documentAttributes[name] = String(value);
    },
  };
  const { localStorage } = createMemoryStorage();
  try {
    globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.localStorage = localStorage;
    globalThis.fetch = createLocalFetch(path.join(ROOT, 'public'));
    globalThis.Image = createFakeImageClass();
    globalThis.Audio = FakeAudio;
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.cancelAnimationFrame = () => {};
    setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);

    const handle = await bootPack3();
    assert.equal(handle.pack, 3);
    assert.equal(handle.state, 'title');
    assert.equal(canvas.dataset.rop3PatchMode, 'strict-original');
    assert.equal(documentAttributes['data-pack'], undefined, 'Pack 3 omits html[data-pack]');
    assert.equal(documentAttributes['data-inspect'], '0');
    for (let i = 0; i < 8 && canvas.dataset.rop3State !== 'title'; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      for (const cb of pending) cb(1000 + i * 50);
      await new Promise((resolve) => { setTimeout(resolve, 0); });
    }
    const pending = rafCallbacks.splice(0, rafCallbacks.length);
    for (const cb of pending) cb(1000);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    assert.equal(canvas.dataset.rop3State, 'title');
    assert.equal(canvas.dataset.rop3TitlePhase, 'title', 'the title adapter mounted on the boot tick');
    assert.equal(handle.runtime.getSnapshot().state, 'title');
    assert.equal(handle.runtime.handleInput({ kind: 'keydown', ...keyEvent({ key: 'Enter' }) }), true);
    handle.dispose();
    handle.dispose();
    assert.equal(handle.runtime.getSnapshot().state, 'disposed');
  } finally {
    setActiveRoP3PatchPolicy(previous.policy);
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

test('Pack-3 host state helpers hold their documented contracts', () => {
  assert.equal(hostKeyDeliveryAllowed(false, true), true);
  assert.equal(hostKeyDeliveryAllowed(true, true), false);
  assert.equal(hostKeyDeliveryAllowed(false, false), false);

  assert.equal(clampRoP3ClockDelta(-12.7, DEFAULT_ROP3_PATCH_POLICY), 0);
  assert.equal(clampRoP3ClockDelta(-12.7, STRICT_ROP3_PATCH_POLICY), -12.7);
  assert.equal(clampRoP3ClockDelta(5.5, DEFAULT_ROP3_PATCH_POLICY), 5.5);

  const skipZone = rop3SkipZone(240, 400);
  assert.deepEqual({ ...skipZone }, { x0: 0, x1: 51, y0: 380, y1: 398 });
  const tallZone = rop3SkipZone(320, 480);
  assert.deepEqual({ ...tallZone }, { x0: 0, x1: 51, y0: 460, y1: 478 });
  assert.equal(isRoP3SkipPoint(10, 390), true);
  assert.equal(isRoP3SkipPoint(60, 390), false);
  assert.equal(isRoP3SkipPoint(10, 370), false);
  assert.equal(isRoP3SkipPoint(Number.NaN, 390), false);

  assert.equal(rop3SkipEntryAllows({ wait: 'textbox' }), true);
  assert.equal(rop3SkipEntryAllows({ wait: 'select' }), false);
  assert.equal(rop3SkipEntryAllows({ wait: 'minigame' }), false);
  assert.equal(rop3SkipEntryAllows({ wait: null }), false);
  assert.equal(rop3SkipEntryAllows({ wait: 'textbox', skipping: true }), false);
  assert.equal(rop3SkipEntryAllows({ wait: 'textbox', error: 'halted' }), false);
  assert.equal(rop3SkipEntryAllows(null), false);
});
