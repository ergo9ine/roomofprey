/**
 * Pack 4 host runtime on the shared kernel (Wave 1 Step 1C).
 *
 * Real staged assets through `ROP4_PLUGIN` + `createPackRuntime` +
 * `createMockPorts`: landscape boot/shell, geometry, interval pacing, the
 * lifecycle clock freeze, pointer/key admission, storage persistence, and
 * idempotent teardown.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP4_PLUGIN } from '../../../src/packs/rop4/index.js';
import { createRop4AudioBridge, mountRop4Audio } from '../../../src/packs/rop4/adapters/audio-bridge.js';
import { projectRoP4TouchPoint } from '../../../src/packs/rop4/adapters/geometry.js';
import { createRop4InputBridge } from '../../../src/packs/rop4/adapters/input-bridge.js';
import { createRop4StorageBridge } from '../../../src/packs/rop4/adapters/storage-bridge.js';
import { createRop4Surfaces } from '../../../src/packs/rop4/adapters/surfaces.js';
import { createDynamicIntervalLoop } from '../../../src/runtime/lifecycle.js';
import { createPackRuntime } from '../../../src/runtime/runtime.js';
import { createRuntimePorts } from '../../../src/runtime/ports.js';
import { bootRop4Host, createRop4HostPorts } from '../../helpers/rop4-host-fixture.js';

/** @param {any} mock @param {string} id @returns {any} */
function addButton(mock, id) {
  const btn = mock.doc.createElement('button');
  btn.id = id;
  mock.doc.body.appendChild(btn);
  return btn;
}

/** @param {any} mock @param {any} ports @returns {any} */
function runtimeOver(mock, ports) {
  return createPackRuntime({
    plugin: ROP4_PLUGIN,
    ports,
    win: mock.win,
    doc: mock.doc,
    options: { now: mock.clock.now, requestFrame: mock.clock.requestFrame, cancelFrame: mock.clock.cancelFrame },
  });
}

/** Boot a manual runtime and drain the voided title `show()` before returning. */
async function bootManual(mock, ports) {
  const priorDoc = globalThis.document;
  globalThis.document = mock.doc;
  const runtime = runtimeOver(mock, ports);
  try {
    await runtime.boot();
    const front = mock.doc.getElementById('rop4-shell')?._rop4Front;
    for (let i = 0; i < 100 && !front?.active; i += 1) {
      await new Promise((resolve) => { setTimeout(resolve, 5); });
    }
    return runtime;
  } finally {
    if (priorDoc === undefined) delete globalThis.document;
    else globalThis.document = priorDoc;
  }
}

test('landscape boot: 400x240 backing store, #rop4-shell handles, and the plugin snapshot', async () => {
  const { runtime, mock, handle } = await bootRop4Host();
  assert.equal(mock.canvas.width, 400);
  assert.equal(mock.canvas.height, 240);
  assert.equal(mock.canvas.dataset.game, '4');
  assert.equal(mock.canvas.dataset.rop4Phase, 'splash');
  const shell = mock.doc.getElementById('rop4-shell');
  assert.ok(shell, 'the pack-4 shell is mounted');
  assert.equal(shell._rop4Host, handle);
  assert.ok(shell._rop4Front, 'the front-end frame host is published');
  assert.equal(shell._rop4Boot ?? null, null, 'no scene boot exists before the funnel');
  assert.equal(typeof handle.surfaces, 'function');
  assert.equal(typeof handle.projectTouchPoint, 'function');
  runtime.dispose();
  mock.dispose();
});

test('geometry: uniform scale, centered margins, and letterbox clamping', () => {
  assert.deepEqual(projectRoP4TouchPoint({ clientX: 200.9, clientY: 120.7, rect: { left: 0, top: 0, width: 400, height: 240 } }), { x: 200, y: 120 });
  assert.deepEqual(projectRoP4TouchPoint({ clientX: 110, clientY: 70, rect: { left: 10, top: 20, width: 800, height: 480 } }), { x: 50, y: 25 });
  for (const [clientX, clientY] of [[0, 0], [20, 100], [980, 100], [500, 0], [500, 479], [-50, -50]]) {
    const p = projectRoP4TouchPoint({ clientX, clientY, rect: { left: 0, top: 0, width: 1000, height: 480 } });
    assert.ok(p.x >= 0 && p.x <= 399, `x clamped (${p.x})`);
    assert.ok(p.y >= 0 && p.y <= 239, `y clamped (${p.y})`);
  }
});

test('dynamic interval pump: retimes on period change and stops on a stale gate token', () => {
  let period = 33;
  let callback = null;
  const periods = [];
  const loop = createDynamicIntervalLoop({
    getPeriodMs: () => period,
    setIntervalFn: (fn, ms) => { periods.push(ms); callback = fn; return { unref() {} }; },
    clearIntervalFn: () => { callback = null; },
    onTick: () => {},
  });
  assert.equal(loop.start(), true);
  assert.deepEqual(periods, [33]);
  period = 50;
  assert.equal(loop.retime(), true);
  assert.deepEqual(periods, [33, 50]);
  assert.equal(loop.currentPeriod, 50);
  assert.equal(loop.stop(), true);
  assert.equal(loop.isRunning(), false);

  let gateCurrent = true;
  let surfaceCallback = null;
  const host = {
    gate: { isCurrent: () => gateCurrent },
    token: 1,
    pumpPeriodNow: () => 33,
    hudPeriod: 33,
    surfacePeriod: 33,
  };
  createRop4Surfaces(host);
  const nativeSet = globalThis.setInterval;
  const nativeClear = globalThis.clearInterval;
  globalThis.setInterval = (fn) => { surfaceCallback = fn; return { unref() {} }; };
  globalThis.clearInterval = () => {};
  try {
    host.surfaceLoop.start();
    assert.equal(host.surfaceLoop.isRunning(), true);
    gateCurrent = false;
    surfaceCallback();
    assert.equal(host.surfaceLoop.isRunning(), false, 'the loop stops when gate.isCurrent(token) is false');
  } finally {
    globalThis.setInterval = nativeSet;
    globalThis.clearInterval = nativeClear;
  }
});

test('lifecycle: hide freezes the monotonic clock, show excludes the hidden wall gap', async () => {
  const { runtime, mock, handle } = await bootRop4Host();
  handle.setClockSource(() => mock.clock.now());
  mock.clock.advance(100);
  assert.equal(handle.clock(), 100);
  handle.onHide();
  assert.equal(mock.canvas.dataset.rop4Hidden, '1');
  mock.clock.advance(500);
  assert.equal(handle.clock(), 100, 'hidden wall time is never charged to game time');
  handle.onShow();
  assert.equal(mock.canvas.dataset.rop4Hidden, '0');
  mock.clock.advance(50);
  assert.equal(handle.clock(), 150);
  runtime.dispose();
  mock.dispose();
});

test('pointer admission: hidden input is dropped; live press/move/cancel reach the gesture gate', () => {
  const events = [];
  const canvas = {
    dataset: { rop4Phase: 'game' }, width: 400, height: 240,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 240 }),
    addEventListener() {}, removeEventListener() {},
  };
  const host = {
    gate: { isCurrent: () => true }, token: 1, rop4Boot: { session: { wait: null, game: {} }, tapPhase: () => ({ kind: 'cursor-track' }) },
    rop4AppHidden: true, canvas, doc: { hidden: false, addEventListener() {}, removeEventListener() {} },
    win: null, rop4Frontend: { fe: {} }, scope: null,
    rop4Mini: { ready: true }, rop4Event: null, rop4Press: null, worldGesture: false, rop4Cursor: null,
    hudInput: () => false, hudTick() {}, hudLift: () => false,
    miniPointer: (...args) => events.push(args), eventPointer: () => false,
    audioPlayer: { retryBlocked() {} }, uiSfx: () => {}, paintPressHighlight() {},
    tapChainCommit: async () => {}, gestureFor: () => ({ owner: 'world', element: null, rect: null }),
    maybeReanchorCursor() {},
  };
  createRop4InputBridge(host);
  host.canvasPoint = (event) => ({ x: event.clientX, y: event.clientY });
  const pointer = (id, x, y, primary = false) => ({ pointerId: id, clientX: x, clientY: y, isPrimary: primary, buttons: 1, preventDefault() {}, stopPropagation() {} });
  host.canvasPress(pointer(7, 30, 50, true));
  assert.deepEqual(host.rop4Gesture.trackedIds, [], 'hidden input never occupies the gesture gate');
  host.rop4AppHidden = false;
  host.canvasPress(pointer(7, 30, 50, true));
  assert.deepEqual(host.rop4Gesture.lastPoint(7), { x: 30, y: 50 });
  host.canvasMove(pointer(7, 40, 60));
  assert.deepEqual(events.at(-1), ['drag', 40, 60]);
  host.canvasCancel(pointer(99, 1, 1));
  assert.deepEqual(host.rop4Gesture.trackedIds, []);
  assert.deepEqual(events.at(-1), ['release', 40, 60]);
});

test('press highlight: the synthetic #fff strokeRect paints only in ?inspect=1 debug mode (P4-G08)', () => {
  const strokes = [];
  const ctx = { strokeStyle: '', lineWidth: 1, strokeRect: (...a) => strokes.push(a) };
  const host = {
    gate: { isCurrent: () => true }, token: 1, canvas: { dataset: {}, width: 400, height: 240 }, doc: { hidden: false },
    rop4Boot: null, rop4Frontend: null, rop4AppHidden: false, scope: null, inspect: false,
    canvasCtx: () => ctx,
  };
  createRop4InputBridge(host);
  const gesture = { rect: { x: 10, y: 20, w: 30, h: 40 } };
  host.paintPressHighlight(gesture);
  assert.deepEqual(strokes, [], 'normal play: no synthetic strokeRect over native art');
  host.inspect = true;
  host.paintPressHighlight(gesture);
  assert.deepEqual(strokes, [[11.5, 21.5, 27, 37]], '?inspect=1: the debug highlight paints');
});

test('storage: the options row persists through ports.storage under roomofprey4.profile', async () => {
  const { mock, ports } = createRop4HostPorts();
  const host = { ports, canvas: mock.canvas, doc: mock.doc, rop4Boot: null, optionsBytes: null };
  createRop4StorageBridge(host);
  host.residentBoot = () => null;
  const bytes = [4, 1, 1, 2, 2, 2, 2, 2, 2, 0, 1];
  host.optionsWrite(bytes);
  assert.deepEqual(host.optionsRead(), bytes);
  const profile = JSON.parse(ports.storage.getItem('roomofprey4.profile'));
  assert.deepEqual(profile.options, bytes);
  mock.dispose();
});

test('dispose is idempotent: runtime scope aborts once and the handle stays callable', async () => {
  const { runtime, mock, handle } = await bootRop4Host();
  assert.equal(runtime.scope.signal.aborted, false);
  runtime.dispose();
  runtime.dispose();
  handle.dispose();
  assert.equal(runtime.scope.disposed, true);
  assert.equal(runtime.scope.signal.aborted, true);
  assert.equal(runtime.getSnapshot().state, 'disposed');
  mock.dispose();
});

test('boot buttons: #btn-start/#btn-newcycle hide on boot; a fatal boot disables #btn-start', async () => {
  const { mock, ports } = createRop4HostPorts();
  const start = addButton(mock, 'btn-start');
  const next = addButton(mock, 'btn-newcycle');
  const runtime = await bootManual(mock, ports);
  assert.equal(start.hidden, true, '#btn-start is hidden once the canvas is sized');
  assert.equal(next.hidden, true, '#btn-newcycle is hidden once the canvas is sized');
  runtime.dispose();
  mock.dispose();
});

test('boot buttons: a fatal boot failure disables #btn-start before rethrowing', async () => {
  const { mock, ports } = createRop4HostPorts();
  const start = addButton(mock, 'btn-start');
  addButton(mock, 'btn-newcycle');
  const net = {
    ...ports.net,
    fetchJson: async (rel) => {
      if (String(rel) === 'content.json') throw new Error('content unavailable');
      return ports.net.fetchJson(rel);
    },
  };
  const failing = createRuntimePorts({
    media: ports.media, input: ports.input, surface: ports.surface,
    storage: ports.storage, net, diag: ports.diag,
  });
  const runtime = runtimeOver(mock, failing);
  await assert.rejects(() => runtime.boot(), /BOOT_INIT_FAILED|boot failed/);
  assert.equal(start.disabled, true, 'the fatal boot disables the title control');
  assert.equal(start.hidden, false, 'the fatal fetch fails before the hide step');
  runtime.dispose();
  mock.dispose();
});

test('session lifecycle: doc.hidden blocks onShow; pageshow resumes it when visible', async () => {
  const { runtime, mock, handle } = await bootRop4Host();
  handle.onHide();
  assert.equal(mock.canvas.dataset.rop4Hidden, '1');
  mock.doc.hidden = true;
  runtime.instance.onLifecycle('visible');
  assert.equal(mock.canvas.dataset.rop4Hidden, '1', 'a hidden document never resumes the session');
  mock.doc.hidden = false;
  runtime.instance.onLifecycle('pageshow');
  assert.equal(mock.canvas.dataset.rop4Hidden, '0', 'pageshow resumes the session when visible');
  runtime.dispose();
  mock.dispose();
});

test('dispose: stops the front mount exactly once before teardown', async () => {
  const { runtime, mock } = await bootRop4Host();
  const front = mock.doc.getElementById('rop4-shell')._rop4Front;
  assert.ok(front, 'the front mount is published on the shell');
  let stops = 0;
  const nativeStop = front.stop;
  front.stop = () => { stops += 1; nativeStop?.(); };
  runtime.dispose();
  assert.equal(stops, 1, 'disposeSession stops the front mount once');
  mock.dispose();
});

test('audio bridge: createAudioElement routes through ports.media and mounts under #rop4-audio', () => {
  const { mock, ports } = createRop4HostPorts();
  const created = [];
  const media = {
    ...ports.media,
    createElement(src) { created.push(String(src)); return ports.media.createElement(src); },
  };
  const audioPorts = createRuntimePorts({
    media, input: ports.input, surface: ports.surface,
    storage: ports.storage, net: ports.net, diag: ports.diag,
  });
  const host = {
    ports: audioPorts, doc: mock.doc, win: mock.win, canvas: mock.canvas,
    gate: { isCurrent: () => true }, token: 1,
    rop4Boot: { session: { effects: [] }, audioHost: { bgmOption: 1, sfxOption: 1 } },
    rop4PatchPolicy: null,
  };
  createRop4AudioBridge(host);
  mountRop4Audio(host);
  host.audioPlayer.playSfx({ action: 'play', src: 'snd/hit.ogg', byte: 7 });
  assert.deepEqual(created, ['snd/hit.ogg'], 'createAudioElement calls ports.media.createElement(src) first');
  const els = mock.doc.getElementById('rop4-audio').children;
  assert.equal(els.length, 1, 'the factory voice attaches under the audio box');
  assert.equal(els[0].getAttribute('data-rop4'), 'sfx', 'the voice is tagged data-rop4');
  mock.dispose();
});

test('audio lifecycle: suspendable frames route through ports.media; playtime skips both', async () => {
  const { mock, ports } = createRop4HostPorts();
  const mediaCalls = { suspend: 0, resume: 0 };
  const media = {
    ...ports.media,
    suspend() { mediaCalls.suspend += 1; },
    resume() { mediaCalls.resume += 1; },
  };
  const spyPorts = createRuntimePorts({
    media, input: ports.input, surface: ports.surface,
    storage: ports.storage, net: ports.net, diag: ports.diag,
  });
  const runtime = await bootManual(mock, spyPorts);
  const front = mock.doc.getElementById('rop4-shell')._rop4Front;
  front.stop();
  mock.canvas.dataset.rop4Phase = 'game';
  delete mock.canvas.dataset.rop4Menu;
  runtime.instance.onLifecycle('hidden');
  assert.equal(mediaCalls.suspend, 1, 'the base pause class suspends the media voices');
  runtime.instance.onLifecycle('visible');
  assert.equal(mediaCalls.resume, 1, 'show resumes the media voices');
  mock.canvas.dataset.rop4Menu = '1';
  runtime.instance.onLifecycle('hidden');
  runtime.instance.onLifecycle('visible');
  assert.equal(mediaCalls.suspend, 1, 'playtime never suspends the media voices');
  assert.equal(mediaCalls.resume, 1, 'playtime never resumes the media voices');
  runtime.dispose();
  mock.dispose();
});

test('host boundary: paused capture keys stop propagation without cancelling the browser default', () => {
  const listeners = [];
  const doc = {
    hidden: false,
    addEventListener(type, fn) { listeners.push({ type, fn }); },
    removeEventListener(type, fn) {
      const at = listeners.findIndex((entry) => entry.type === type && entry.fn === fn);
      if (at >= 0) listeners.splice(at, 1);
    },
  };
  const canvas = {
    dataset: {}, width: 400, height: 240,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 240 }),
    addEventListener() {}, removeEventListener() {},
  };
  const host = {
    gate: { isCurrent: () => true }, token: 1, canvas, doc, win: null,
    rop4AppHidden: true, rop4Boot: null, rop4Frontend: null, scope: null,
    rop4Mini: null, rop4Event: null, rop4Press: null, worldGesture: false, rop4Cursor: null,
    hudInput: () => false, hudTick() {}, hudLift: () => false,
    miniPointer() {}, eventPointer: () => false,
    audioPlayer: { retryBlocked() {} }, uiSfx: () => {}, paintPressHighlight() {},
    gestureFor: () => ({ owner: 'world', element: null, rect: null }),
    maybeReanchorCursor() {}, isEditableKeyTarget: () => false,
  };
  createRop4InputBridge(host);
  const boundary = host.bindHostBoundary();
  const keydown = listeners.find((entry) => entry.type === 'keydown').fn;
  const paused = { prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
  keydown(paused);
  assert.equal(paused.stopped, true, 'paused input stops the capture key');
  assert.equal(paused.prevented, false, 'the browser default is never cancelled');
  host.rop4AppHidden = false;
  host.rop4Boot = { session: {} };
  const live = { prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
  keydown(live);
  assert.equal(live.stopped, false, 'live input passes through the capture boundary');
  assert.equal(live.prevented, false);
  boundary.dispose();
});

test('plugin contract: the canonical launch uses ROP4_PLUGIN and the runtime kernel', async () => {
  const { runtime, mock } = await bootRop4Host();
  assert.equal(runtime.descriptor.id, 4);
  assert.equal(mock.canvas.dataset.game, '4');
  runtime.dispose();
  mock.dispose();
});
