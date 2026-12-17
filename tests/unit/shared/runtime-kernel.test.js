/**
 * Shared runtime kernel contract tests (Rewrite Wave 1 Step 1A).
 *
 * Covers the six frozen runtime ports, the lifecycle/scheduler helpers, the
 * pack-neutral shell kernel, the browser port builders (audio unlock + iOS
 * gain routing, offline storage, ranged fetch, diagnostics), and the pack
 * runtime boot/rollback/dispose contract.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { PackError } from '../../../src/platform/primitives/errors.js';
import {
  RUNTIME_PORT_NAMES,
  createNoopDiagnosticPort,
  createRuntimePorts,
  createStoragePort,
  validateDiagnosticPort,
  validateInputPort,
  validateMediaPort,
  validateNetPort,
  validateRuntimePorts,
  validateSurfacePort,
} from '../../../src/runtime/ports.js';
import {
  applyPackDocumentAttributes,
  boundaryMessage,
  clampTouchToFrame,
  collectShellDomRefs,
  createFirstGestureImmersive,
  createFrameErrorController,
  createFullscreenController,
  createGate,
  createOrientationController,
  eventLogicalPoint,
  isEditableKeyTarget,
  isPlainEscapeKey,
  isPrimaryPointerButton,
  navigateToPackSelector,
  shouldSkipVisibleBlurForFocusLoss,
} from '../../../src/runtime/shell.js';
import {
  bindRuntimeLifecycle,
  createDeadlineRafLoop,
  createDynamicIntervalLoop,
} from '../../../src/runtime/lifecycle.js';
import {
  SILENT_WAV_DATA_URL,
  buildOfflineStoragePort,
  buildSurfacePort,
  createBrowserPorts,
} from '../../../src/runtime/browser-ports.js';
import { ResourceScope } from '../../../src/platform/adapters/resource-scope.js';
import { createPackRuntime, resolvePackSelection } from '../../../src/runtime/runtime.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';

const DESCRIPTOR = Object.freeze({
  id: 1,
  slug: 'rop1',
  logical: Object.freeze({ width: 240, height: 400 }),
  dataBase: 'assets/',
  storageNamespace: 'roomofprey.',
  orientation: 'portrait',
});

function fakeDocWithFrameError() {
  const textNode = { textContent: '' };
  const frameEl = {
    hidden: true,
    querySelector: (selector) => (selector === '[data-frame-error-text]' ? textNode : null),
  };
  const doc = {
    documentElement: { setAttribute() {} },
    getElementById: (id) => (id === 'frame-error' ? frameEl : null),
    querySelector: () => null,
  };
  return { doc, frameEl, textNode };
}

test('ports: six frozen runtime ports validate, freeze, and keep a dynamic storage length', () => {
  assert.deepEqual(RUNTIME_PORT_NAMES, ['media', 'input', 'surface', 'storage', 'net', 'diag']);
  const bundle = createMockPorts();
  const { ports } = bundle;
  assert.equal(validateRuntimePorts(ports), ports);
  assert.equal(Object.isFrozen(ports), true);
  for (const name of RUNTIME_PORT_NAMES) {
    assert.equal(Object.isFrozen(ports[name]), true, `${name} port is frozen`);
  }

  const descriptor = Object.getOwnPropertyDescriptor(ports.storage, 'length');
  assert.equal(typeof descriptor?.get, 'function', 'storage length stays a getter');
  ports.storage.setItem('a', '1');
  assert.equal(ports.storage.length, 1);
  ports.storage.setItem('b', '2');
  assert.equal(ports.storage.length, 2);
  assert.deepEqual(ports.storage.keys(), ['a', 'b']);
  assert.equal(ports.storage.key(1), 'b');
  ports.storage.removeItem('a');
  assert.equal(ports.storage.length, 1);

  assert.throws(() => validateMediaPort({ acquireChannel() {} }), (e) => e instanceof PackError && e.code === 'PORT_INVALID');
  assert.throws(() => validateInputPort({}), (e) => e instanceof PackError && e.code === 'PORT_INVALID');
  assert.throws(() => validateSurfacePort({ canvas: 3 }), (e) => e instanceof PackError && e.code === 'PORT_INVALID');
  assert.throws(() => validateNetPort({ dataBase: 7 }), (e) => e instanceof PackError && e.code === 'PORT_INVALID');
  assert.throws(() => validateDiagnosticPort({ inspect: 'yes' }), (e) => e instanceof PackError && e.code === 'PORT_INVALID');
  assert.throws(
    () => validateMediaPort({ ...bundle.ports.media, hooks: 4 }),
    (e) => e instanceof PackError && e.code === 'PORT_INVALID',
  );
  bundle.dispose();
});

test('ports: storage is offline-only and createNoopDiagnosticPort is a frozen no-op', () => {
  const offline = {
    ready: Promise.resolve({ mode: 'memory', ready: true }),
    length: 0,
    account: { getState() {}, subscribe() {}, retry() {} },
    getItem: () => null,
    setItem: () => true,
    removeItem() {},
    keys: () => [],
    key: () => null,
    flush: async () => {},
    close() {},
    status: () => ({}),
    isQuotaError: () => false,
  };
  assert.throws(
    () => createStoragePort(offline),
    (e) => e instanceof PackError && e.code === 'PORT_INVALID' && /offline-only/.test(e.message),
  );
  assert.throws(
    () => createStoragePort({ ...offline, account: null, ready: null }),
    (e) => e instanceof PackError && e.code === 'PORT_INVALID',
  );
  assert.throws(
    () => createStoragePort({ ...offline, account: null, length: 'many' }),
    (e) => e instanceof PackError && e.code === 'PORT_INVALID',
  );

  const noop = createNoopDiagnosticPort();
  assert.equal(validateDiagnosticPort(noop), noop);
  assert.equal(Object.isFrozen(noop), true);
  assert.equal(noop.inspect, false);
  assert.equal(noop.showFrameError('x'), false);
  assert.equal(noop.hideFrameError(), false);
  assert.equal(noop.clearStorageNotice('x'), false);
  noop.setStatus('ignored');
  noop.publish('k', 1);
  noop.emitTrace('t');

  const bundle = createMockPorts();
  const built = createRuntimePorts({
    media: bundle.ports.media,
    input: bundle.ports.input,
    surface: bundle.ports.surface,
    storage: bundle.ports.storage,
    net: bundle.ports.net,
    diag: bundle.ports.diag,
  });
  assert.equal(Object.isFrozen(built), true);
  assert.equal(validateRuntimePorts(built), built);
  bundle.dispose();
});

test('lifecycle: deduplicates hide/show, skips visible blur for packs 1-5, blocks focus while hidden', () => {
  const mock = createMockPorts();
  const events = [];
  const lifecycle = bindRuntimeLifecycle({
    win: mock.win,
    doc: mock.doc,
    packId: 5,
    onHidden: () => events.push('hidden'),
    onVisible: () => events.push('visible'),
    onResize: () => events.push('resize'),
    onPageHide: () => events.push('pagehide'),
    onPageShow: () => events.push('pageshow'),
    onOnline: () => events.push('online'),
    onOffline: () => events.push('offline'),
  });
  assert.equal(lifecycle.isHidden(), false);

  mock.doc.hidden = true;
  mock.doc.dispatch('visibilitychange');
  mock.doc.dispatch('visibilitychange');
  assert.deepEqual(events, ['hidden']);
  assert.equal(lifecycle.isHidden(), true);

  mock.doc.hidden = false;
  mock.doc.dispatch('visibilitychange');
  mock.doc.dispatch('visibilitychange');
  assert.deepEqual(events, ['hidden', 'visible']);

  mock.win.dispatch('blur');
  assert.deepEqual(events, ['hidden', 'visible'], 'pack 5 visible blur is silent');

  mock.win.dispatch('resize');
  mock.win.dispatch('online');
  mock.win.dispatch('offline');
  assert.deepEqual(events, ['hidden', 'visible', 'resize', 'online', 'offline']);

  mock.doc.hidden = true;
  mock.doc.dispatch('visibilitychange');
  events.length = 0;
  mock.win.dispatch('focus');
  assert.deepEqual(events, [], 'focus never resumes while the document reports hidden');

  mock.doc.hidden = false;
  mock.win.dispatch('focus');
  assert.deepEqual(events, ['visible']);

  mock.win.dispatch('pagehide');
  assert.deepEqual(events, ['visible', 'hidden', 'pagehide']);
  mock.win.dispatch('pageshow');
  assert.deepEqual(events, ['visible', 'hidden', 'pagehide', 'visible', 'pageshow']);
  events.length = 0;
  mock.doc.hidden = true;
  mock.win.dispatch('pageshow');
  assert.deepEqual(events, [], 'a pageshow while the document is still hidden never wakes the pack');

  lifecycle.dispose();
  lifecycle.dispose();
  mock.doc.dispatch('visibilitychange');
  mock.win.dispatch('resize');
  assert.equal(events.includes('resize'), false);
  mock.dispose();
});

test('lifecycle: document pagehide/pageshow route, dedupe a shared event, and stay hidden-suppressed', () => {
  const mock = createMockPorts();
  const events = [];
  const lifecycle = bindRuntimeLifecycle({
    win: mock.win,
    doc: mock.doc,
    packId: 5,
    onHidden: () => events.push('hidden'),
    onVisible: () => events.push('visible'),
    onPageHide: () => events.push('pagehide'),
    onPageShow: () => events.push('pageshow'),
  });
  assert.notEqual(mock.doc, mock.win);
  assert.equal(lifecycle.isHidden(), false);

  mock.doc.dispatch('pagehide');
  assert.deepEqual(events, ['hidden', 'pagehide'], 'a document pagehide pauses the pack');
  mock.doc.dispatch('pageshow');
  assert.deepEqual(events, ['hidden', 'pagehide', 'visible', 'pageshow'], 'a document pageshow wakes the pack');
  events.length = 0;

  const hideEvent = { type: 'pagehide' };
  mock.doc.dispatch('pagehide', hideEvent);
  mock.win.dispatch('pagehide', hideEvent);
  assert.deepEqual(events, ['hidden', 'pagehide'], 'one shared pagehide across doc and win fires once');
  events.length = 0;

  const showEvent = { type: 'pageshow' };
  mock.win.dispatch('pageshow', showEvent);
  mock.doc.dispatch('pageshow', showEvent);
  assert.deepEqual(events, ['visible', 'pageshow'], 'one shared pageshow across win and doc fires once');
  events.length = 0;

  mock.doc.hidden = true;
  mock.doc.dispatch('pageshow');
  assert.deepEqual(events, [], 'a pageshow on a hidden document stays suppressed');
  mock.doc.hidden = false;

  lifecycle.dispose();
  mock.dispose();
});

test('lifecycle: pack 6 pauses on visible blur; probeInitialVisibility fires for a hidden boot', () => {
  const mock = createMockPorts();
  const events = [];
  mock.doc.hidden = true;
  mock.doc.visibilityState = 'hidden';
  const lifecycle = bindRuntimeLifecycle({
    win: mock.win,
    doc: mock.doc,
    packId: 6,
    onHidden: () => events.push('hidden'),
    onVisible: () => events.push('visible'),
  });
  assert.equal(lifecycle.isHidden(), true);
  lifecycle.probeInitialVisibility();
  assert.deepEqual(events, ['hidden']);
  lifecycle.probeInitialVisibility();
  assert.deepEqual(events, ['hidden']);

  mock.doc.hidden = false;
  mock.doc.visibilityState = 'visible';
  mock.doc.dispatch('visibilitychange');
  assert.deepEqual(events, ['hidden', 'visible']);

  mock.win.dispatch('blur');
  assert.deepEqual(events, ['hidden', 'visible', 'hidden'], 'pack 6 pauses on visible blur');
  lifecycle.dispose();
  mock.dispose();
});

test('runtime: a hidden-tab boot emits exactly one hidden lifecycle callback', async () => {
  const mock = createMockPorts();
  mock.doc.hidden = true;
  mock.doc.visibilityState = 'hidden';
  const descriptor = {
    id: 5,
    slug: 'rop5',
    title: 'Pack 5',
    subtitle: 'test',
    playable: true,
    logical: { width: 960, height: 640 },
    orientation: 'landscape',
    dataBase: 'assets5/',
    audioBuses: ['bgm', 'sfx'],
    storageNamespace: 'roomofprey5.',
  };
  const events = [];
  const plugin = {
    descriptor,
    create() {
      return {
        async boot() { events.push('boot'); },
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle(kind) { events.push(`life:${kind}`); },
        getSnapshot() { return { state: 'booted' }; },
        dispose() {},
      };
    },
  };
  const runtime = createPackRuntime({ plugin, ports: mock.ports, win: mock.win, doc: mock.doc });
  assert.deepEqual(await runtime.boot(), { state: 'booted' });
  assert.deepEqual(events, ['boot', 'life:hidden'], 'the initial probe fires hidden once, after mount');
  runtime.dispose();
  runtime.dispose();
  assert.equal(events.filter((event) => event === 'life:hidden').length, 1);
  mock.dispose();
});

test('lifecycle: scope cleanup disposes the listeners', () => {
  const mock = createMockPorts();
  const scope = new ResourceScope();
  let hidden = 0;
  bindRuntimeLifecycle({
    win: mock.win,
    doc: mock.doc,
    packId: 6,
    scope,
    onHidden: () => { hidden += 1; },
  });
  mock.doc.hidden = true;
  mock.doc.dispatch('visibilitychange');
  assert.equal(hidden, 1);
  scope.dispose();
  mock.doc.hidden = false;
  mock.doc.dispatch('visibilitychange');
  mock.doc.hidden = true;
  mock.doc.dispatch('visibilitychange');
  assert.equal(hidden, 1);
  mock.dispose();
});

test('deadline loop: unpaced first step, sub-period gating, fixed 33 ms phase lock, and stall re-anchor', () => {
  const mock = createMockPorts();
  const clock = mock.clock;
  const steps = [];
  const loop = createDeadlineRafLoop({
    minPeriodMs: 33,
    now: clock.now,
    requestFrame: clock.requestFrame,
    cancelFrame: clock.cancelFrame,
    onStep: () => steps.push(clock.now()),
  });
  loop.start();
  assert.equal(clock.flushRaf(1000), 1);
  assert.equal(steps.length, 1);
  assert.equal(loop.lastAnchor(), 1000);

  clock.flushRaf(1010);
  assert.equal(steps.length, 1, 'sub-period frame does not step');
  clock.flushRaf(1033);
  assert.equal(steps.length, 2);
  assert.equal(loop.lastAnchor(), 1033);
  clock.flushRaf(1066);
  assert.equal(steps.length, 3);
  assert.equal(loop.lastAnchor(), 1066);

  clock.flushRaf(2000);
  assert.equal(steps.length, 4, 'a stall re-anchors without catch-up bursts');
  assert.equal(loop.lastAnchor(), 2000);
  clock.flushRaf(2010);
  assert.equal(steps.length, 4);

  loop.stop();
  assert.equal(loop.isRunning(), false);
  assert.equal(clock.flushRaf(3000), 0, 'stop cancels the pending frame');
  loop.resetAnchor();
  assert.equal(loop.lastAnchor(), 0);
  assert.equal(loop.stepNow(4000), true);
  assert.equal(steps.length, 5);
  assert.equal(loop.lastAnchor(), 4000);
  mock.dispose();
});

test('deadline loop: a 0 ms boot anchor is not a sentinel and resetAnchor unanchors', () => {
  const mock = createMockPorts();
  const clock = mock.clock;
  const steps = [];
  const loop = createDeadlineRafLoop({
    minPeriodMs: 33,
    now: clock.now,
    requestFrame: clock.requestFrame,
    cancelFrame: clock.cancelFrame,
    onStep: () => steps.push(clock.now()),
  });
  assert.equal(loop.stepNow(0), true, 'stepNow(0) anchors at the boot clock and steps');
  assert.equal(loop.lastAnchor(), 0, 'lastAnchor stays 0 while anchored at 0 ms');
  loop.start();
  assert.equal(clock.flushRaf(10), 1);
  assert.equal(steps.length, 1, 'a frame 10 ms after the 0 ms anchor is sub-period');
  assert.equal(clock.flushRaf(33), 1);
  assert.equal(steps.length, 2, 'a frame 33 ms after the 0 ms anchor steps');
  assert.equal(loop.lastAnchor(), 33);
  loop.resetAnchor();
  assert.equal(loop.lastAnchor(), 0);
  assert.equal(clock.flushRaf(34), 1);
  assert.equal(steps.length, 3, 'resetAnchor unanchors: the next frame steps unpaced');
  assert.equal(loop.lastAnchor(), 34);
  loop.stop();
  mock.dispose();
});

test('dynamic interval loop: start/stop/retime when the period changes', () => {
  const mock = createMockPorts();
  const clock = mock.clock;
  let period = 100;
  let ticks = 0;
  const loop = createDynamicIntervalLoop({
    getPeriodMs: () => period,
    setIntervalFn: clock.setIntervalFn,
    clearIntervalFn: clock.clearIntervalFn,
    onTick: () => { ticks += 1; },
  });
  assert.equal(loop.isRunning(), false);
  assert.equal(loop.start(), true);
  assert.equal(loop.start(), false);
  assert.equal(loop.currentPeriod, 100);
  clock.flushIntervals(2);
  assert.equal(ticks, 2);
  assert.equal(loop.retime(), false, 'unchanged period never re-arms');
  period = 50;
  assert.equal(loop.retime(), true);
  assert.equal(loop.currentPeriod, 50);
  assert.equal(clock.activeIntervalCount(), 1);
  assert.equal(loop.stop(), true);
  assert.equal(loop.currentPeriod, null);
  assert.equal(loop.retime(), false);
  assert.equal(clock.activeIntervalCount(), 0);
  mock.dispose();
});

test('shell: gate, document attributes, boundary text, clamping, and projection', () => {
  const gate = createGate();
  assert.equal(gate.current(), 0);
  const first = gate.issue();
  const second = gate.issue();
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);

  const attributes = new Map();
  const doc = {
    hidden: false,
    documentElement: { setAttribute: (key, value) => attributes.set(key, value) },
    getElementById: () => null,
    querySelector: () => null,
  };
  assert.equal(applyPackDocumentAttributes({ pack: { id: 4 }, inspect: true, doc }), true);
  assert.equal(attributes.get('data-inspect'), '1');
  assert.equal(attributes.get('data-pack'), '4');
  assert.equal(applyPackDocumentAttributes({ pack: { id: 3 }, inspect: false, setDataPack: false, doc }), true);
  assert.equal(attributes.get('data-inspect'), '0');
  assert.equal(attributes.get('data-pack'), '4');

  assert.equal(boundaryMessage({ name: 'OpeningHaltError' }), '미구현 구간에서 멈췄습니다');
  assert.equal(boundaryMessage({ isHaltBoundary: true }), '미구현 구간에서 멈췄습니다');
  assert.equal(boundaryMessage(new Error('boom')), '오류가 발생했습니다');

  assert.deepEqual(clampTouchToFrame({ x: -3, y: 999 }, 240, 400), { x: 0, y: 399 });
  assert.deepEqual(clampTouchToFrame(10.9, 20.2, 240, 400), { x: 10, y: 20 });
  assert.equal(clampTouchToFrame({ x: NaN, y: 1 }, 240, 400), null);

  const rect = { left: 10, top: 20, width: 120, height: 200 };
  const surface = { getBoundingClientRect: () => rect };
  assert.deepEqual(eventLogicalPoint({ clientX: 70, clientY: 120 }, 240, 400, { surface }), { x: 120, y: 200 });
  assert.deepEqual(
    eventLogicalPoint({ clientX: 70, clientY: 120 }, 240, 400, { surface, packId: 1 }),
    { x: 120, y: 200 },
  );
  assert.deepEqual(
    eventLogicalPoint({ clientX: -100, clientY: 9999 }, 240, 400, { surface, clamp: true }),
    { x: 0, y: 399 },
  );
  assert.equal(eventLogicalPoint({ clientX: 1, clientY: 1 }, 240, 400, { surface: { getBoundingClientRect: () => ({ width: 0, height: 0 }) } }), null);

  assert.equal(shouldSkipVisibleBlurForFocusLoss(1, { hidden: false }), true);
  assert.equal(shouldSkipVisibleBlurForFocusLoss(5, { hidden: false }), true);
  assert.equal(shouldSkipVisibleBlurForFocusLoss(6, { hidden: false }), false);
  assert.equal(shouldSkipVisibleBlurForFocusLoss(1, { hidden: true }), false);

  assert.equal(isPrimaryPointerButton({ button: 0 }), true);
  assert.equal(isPrimaryPointerButton({ button: 2 }), false);
  assert.equal(isEditableKeyTarget({ tagName: 'input' }), true);
  assert.equal(isEditableKeyTarget({ tagName: 'div', isContentEditable: true }), true);
  assert.equal(isEditableKeyTarget({ tagName: 'canvas' }), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape' }), true);
  assert.equal(isPlainEscapeKey({ key: 'Escape', repeat: true }), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', ctrlKey: true }), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape', target: { tagName: 'INPUT' } }), false);
  assert.equal(isPlainEscapeKey({ key: 'Escape' }, { activeElement: { tagName: 'TEXTAREA' } }), false);
  assert.equal(isPlainEscapeKey({ key: 'Enter' }), false);
});

test('shell: selector navigation and DOM ref collection', () => {
  const assigned = [];
  assert.equal(navigateToPackSelector({ locationObj: { pathname: '/roomofprey/', assign: (url) => assigned.push(url) } }), true);
  assert.deepEqual(assigned, ['/roomofprey/']);
  const hrefs = [];
  const hrefLocation = { pathname: '', href: '' };
  Object.defineProperty(hrefLocation, 'href', {
    get: () => '',
    set: (value) => hrefs.push(value),
    configurable: true,
  });
  assert.equal(navigateToPackSelector({ locationObj: hrefLocation }), true);
  assert.deepEqual(hrefs, ['?select=1']);
  assert.equal(navigateToPackSelector({ locationObj: null }), false);

  const elements = new Map([
    ['game', { id: 'game', getContext: () => ({ id: 'ctx' }) }],
    ['status', { id: 'status' }],
    ['dialogue-live', { id: 'dialogue-live' }],
    ['frame-error', { id: 'frame-error' }],
    ['btn-start', { id: 'btn-start' }],
    ['btn-newcycle', { id: 'btn-newcycle' }],
    ['inspector', { id: 'inspector' }],
  ]);
  const doc = {
    getElementById: (id) => elements.get(id) ?? null,
    querySelector: (selector) => (selector === '.frame-wrap' ? { id: 'frame' } : null),
  };
  const refs = collectShellDomRefs(doc);
  assert.equal(refs.canvas.id, 'game');
  assert.deepEqual(refs.ctx, { id: 'ctx' });
  assert.equal(refs.statusEl.id, 'status');
  assert.equal(refs.liveEl.id, 'dialogue-live');
  assert.equal(refs.frameWrap.id, 'frame');
  assert.equal(refs.frameErrorEl.id, 'frame-error');
  assert.equal(refs.startBtn.id, 'btn-start');
  assert.equal(refs.newcycleBtn.id, 'btn-newcycle');
  assert.equal(refs.inspectorEl.id, 'inspector');
  assert.equal(collectShellDomRefs(null).canvas, null);
});

test('shell: frame-error controller shows/hides/reports and honours stale gate tokens', () => {
  const { doc, frameEl, textNode } = fakeDocWithFrameError();
  const gate = createGate();
  const statuses = [];
  const errors = createFrameErrorController({ doc, win: {}, frameErrorEl: frameEl, gate, notify: (m) => statuses.push(m) });
  assert.equal(errors.showFrameError('저장 실패', 'disk full'), true);
  assert.equal(frameEl.hidden, false);
  assert.match(textNode.textContent, /저장 실패: disk full/);
  assert.equal(errors.hideFrameError(), true);
  assert.equal(frameEl.hidden, true);

  const stale = gate.issue();
  gate.issue();
  errors.reportError(new Error('stale'), stale);
  assert.deepEqual(statuses, []);
  errors.reportError(new Error('fresh'));
  assert.match(statuses[0], /오류가 발생했습니다: fresh/);
  assert.equal(frameEl.hidden, false);
});

test('shell: orientation, fullscreen, and first-gesture immersive controllers', async () => {
  const locks = [];
  const orientation = createOrientationController({
    pack: { orientation: 'landscape' },
    win: { screen: { orientation: { lock: async (value) => { locks.push(value); return true; } } } },
  });
  assert.equal(await orientation.lockActiveOrientation(), true);
  assert.deepEqual(locks, ['landscape']);
  assert.equal(orientation.isOrientationLockHeld(), true);

  const rejecting = createOrientationController({
    pack: { orientation: 'portrait' },
    win: { screen: { orientation: { lock: () => Promise.reject(new Error('denied')) } } },
  });
  assert.equal(await rejecting.lockActiveOrientation(), false);
  const unsupported = createOrientationController({ pack: {}, win: {} });
  assert.equal(await unsupported.lockActiveOrientation(), false);

  let requested = 0;
  let exited = 0;
  const root = { requestFullscreen: async () => { requested += 1; } };
  const fullscreenDoc = {
    documentElement: root,
    fullscreenEnabled: true,
    fullscreenElement: null,
    exitFullscreen: async () => { exited += 1; },
    addEventListener() {},
  };
  const notices = [];
  const toggle = createFullscreenController({
    pack: { id: 6 },
    doc: fullscreenDoc,
    win: { navigator: {} },
    notify: (message) => notices.push(message),
    lockActiveOrientation: async () => true,
  });
  await toggle();
  assert.equal(requested, 1);
  fullscreenDoc.fullscreenElement = root;
  await toggle();
  assert.equal(exited, 1);

  const denied = createFullscreenController({
    pack: { id: 6 },
    doc: { documentElement: {}, addEventListener() {} },
    win: {},
    notify: (message) => notices.push(message),
    lockActiveOrientation: async () => true,
  });
  assert.equal(denied(), null);
  assert.equal(notices.length, 1);
  assert.equal(denied({ silent: true }), null);
  assert.equal(notices.length, 1, 'silent fullscreen failures stay quiet');

  const listeners = new Map();
  let toggled = 0;
  const install = createFirstGestureImmersive({
    doc: { addEventListener: (type, fn) => listeners.set(type, fn) },
    win: { matchMedia: () => ({ matches: true }) },
    orientation: { isOrientationLockHeld: () => false, lockActiveOrientation: async () => true },
    toggleFullscreen: (options) => {
      toggled += 1;
      assert.deepEqual(options, { silent: true });
      return null;
    },
  });
  assert.equal(install(), true);
  assert.equal(install(), false);
  listeners.get('pointerup')({ isTrusted: false });
  assert.equal(toggled, 0);
  listeners.get('pointerup')({ isTrusted: true });
  assert.equal(toggled, 1);

  const noCoarse = createFirstGestureImmersive({
    doc: { addEventListener() {} },
    win: { matchMedia: () => ({ matches: false }) },
    orientation: { isOrientationLockHeld: () => false, lockActiveOrientation: async () => true },
    toggleFullscreen: () => null,
  });
  assert.equal(noCoarse(), false);
});

test('browser ports: media unlock, iOS gain routing, NotAllowedError retry, and channel factories', async () => {
  const mock = createMockPorts();
  const { win, doc } = mock;
  const created = { sources: 0, gains: 0, resume: 0, suspend: 0, close: 0 };
  win.Audio = function AudioProbe() { this.volume = 1; };
  Object.defineProperty(win.Audio.prototype, 'volume', {
    configurable: true,
    get: () => 1,
    set: () => {},
  });
  win.AudioContext = class AudioContextStub {
    constructor() {
      this.state = 'suspended';
      this.destination = { id: 'destination' };
    }
    createMediaElementSource() {
      created.sources += 1;
      return { connect() {}, disconnect() {} };
    }
    createGain() {
      created.gains += 1;
      return { gain: { value: 1 }, connect() {}, disconnect() {} };
    }
    resume() {
      created.resume += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    suspend() {
      created.suspend += 1;
      this.state = 'suspended';
    }
    close() {
      created.close += 1;
      return Promise.resolve();
    }
  };

  const baseCreate = doc.createElement;
  let rejectNext = false;
  doc.createElement = (tag) => {
    const element = baseCreate(tag);
    if (String(tag).toLowerCase() === 'audio') {
      const nativePlay = element.play;
      element.play = function play() {
        if (rejectNext) {
          rejectNext = false;
          const error = new Error('autoplay blocked');
          error.name = 'NotAllowedError';
          return Promise.reject(error);
        }
        return nativePlay.call(this);
      };
    }
    return element;
  };

  const bundle = createBrowserPorts({ descriptor: DESCRIPTOR, win, doc, storage: { storageMode: 'memory' } });
  const media = bundle.ports.media;
  assert.equal(media.isMuted(), false);
  const channel = media.acquireChannel('rop1-snd-bgm');
  assert.equal(channel.id, 'rop1-snd-bgm');
  assert.equal(doc.getElementById('rop1-audio').hidden, true);

  media.unlock();
  assert.equal(channel.getAttribute('src'), SILENT_WAV_DATA_URL, 'silent WAV probe starts inside the unlock');
  assert.equal(channel.muted, true);
  assert.equal(created.sources, 1, 'iOS read-only volume routes through a GainNode');
  assert.equal(created.gains, 1);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(channel.getAttribute('src'), null, 'probe source is removed after the unlock settles');
  assert.equal(channel.muted, false);

  channel.volume = 0.4;
  assert.equal(channel.volume, 0.4, 'volume proxy keeps the logical level');
  media.setMuted(true);
  assert.equal(media.isMuted(), true);
  channel.volume = 0.25;
  media.setMuted(false);

  const blockedChannel = media.acquireChannel('rop1-snd-sfx', { src: 'snd/hit.ogg' });
  rejectNext = true;
  await blockedChannel.play().catch(() => {});
  await Promise.resolve();
  assert.equal(media.snapshot().blocked, 1, 'NotAllowedError is tracked for retry');
  media.resume();
  await Promise.resolve();
  assert.equal(media.snapshot().blocked, 0, 'the next resume clears the retry');
  assert.deepEqual(media.snapshot().channels, ['rop1-snd-bgm', 'rop1-snd-sfx']);

  const factory = media.createElement('snd/factory.ogg');
  assert.equal(factory.getAttribute('data-media-factory'), '1');
  assert.equal(factory.getAttribute('src'), 'snd/factory.ogg');
  media.vibrate(40);
  assert.deepEqual(mock.getVibrateLog(), [40]);
  media.suspend();
  assert.equal(created.suspend, 1);
  assert.equal(mock.getVibrateLog().at(-1), 0, 'suspend stops the vibrator');

  let hooksEnded = null;
  media.hooks.onEnded = (id) => { hooksEnded = id; };
  channel.dispatch('ended');
  assert.equal(hooksEnded, 'rop1-snd-bgm');

  bundle.dispose();
  bundle.dispose();
  assert.equal(bundle.scope.disposed, true);
  assert.equal(created.close, 1, 'AudioContext closes exactly once');
  mock.dispose();
});

test('browser ports: factory createElement prefers a DOM-compatible win.Audio and evicts removed voices', () => {
  const mock = createMockPorts();
  const { win, doc } = mock;
  const constructed = [];
  win.Audio = function DomAudio(src) {
    constructed.push(src);
    const el = doc.createElement('audio');
    if (src) el.setAttribute('src', String(src));
    el.play = () => Promise.resolve();
    return el;
  };
  const bundle = createBrowserPorts({ descriptor: DESCRIPTOR, win, doc, storage: { storageMode: 'memory' } });
  const media = bundle.ports.media;

  const factory = media.createElement('snd/factory.ogg');
  assert.equal(constructed.at(-1), 'snd/factory.ogg', 'win.Audio(src) constructed the voice');
  assert.equal(factory.getAttribute('data-media-factory'), '1');
  assert.equal(factory.getAttribute('src'), 'snd/factory.ogg');
  assert.equal(media.snapshot().channels.length, 1, 'the factory voice is wired into the live channels');
  assert.equal(factory.parentNode?.id, 'rop1-audio', 'the factory voice mounts under the audio box');

  factory.remove();
  assert.equal(media.snapshot().channels.length, 0, 'remove() evicts the factory voice from state.live');
  factory.remove();
  assert.equal(media.snapshot().channels.length, 0, 'a second remove() stays a native no-op');

  assert.doesNotThrow(() => media.dispose(), 'dispose() stays safe after a factory removal');
  assert.doesNotThrow(() => media.dispose(), 'dispose() stays idempotent');
  mock.dispose();
});

test('browser ports: offline storage modes, ranged fetch, diagnostics, and document attributes', async () => {
  const mock = createMockPorts();
  const { win, doc } = mock;

  // idb requested but unavailable and fallback disabled -> memory.
  const idbBundle = createBrowserPorts({
    descriptor: DESCRIPTOR,
    win,
    doc,
    storage: { storageMode: 'idb', fallbackStorage: null },
    net: {
      fetcher: async (url, init) => {
        if (url.endsWith('bad.json')) return { ok: false, status: 404, json: async () => ({}) };
        return {
          ok: true,
          status: 200,
          json: async () => ({ url, init }),
          arrayBuffer: async () => new Uint8Array([9, 8]).buffer,
        };
      },
    },
  });
  await idbBundle.ports.storage.ready;
  assert.equal(idbBundle.ports.storage.status().mode, 'memory');
  assert.equal(idbBundle.ports.net.resolveUrl('/maps/1.json'), 'https://mock.test/assets/maps/1.json');
  const bytes = await idbBundle.ports.net.fetchBytes('blob.bin', { range: [0, 1] });
  assert.deepEqual(bytes, new Uint8Array([9, 8]));
  await assert.rejects(
    () => idbBundle.ports.net.fetchJson('bad.json'),
    (e) => e instanceof PackError && e.code === 'HOST_FETCH_FAILED',
  );
  const red = await idbBundle.ports.net.fetchJson('ok.json', { range: [4, 9] });
  assert.deepEqual(red.init.headers, { Range: 'bytes=4-9' });

  // Diagnostics render into the shared DOM.
  idbBundle.ports.diag.setStatus('ready');
  assert.equal(doc.getElementById('status').textContent, 'ready');
  idbBundle.ports.diag.setLiveDialogue('line');
  assert.equal(doc.getElementById('dialogue-live').textContent, 'line');
  idbBundle.ports.diag.mountStorageNotice('storage-notice', 'offline');
  assert.equal(doc.getElementById('storage-notice').textContent, 'offline');
  assert.equal(idbBundle.ports.diag.clearStorageNotice('storage-notice'), true);
  assert.equal(doc.getElementById('storage-notice'), null);
  idbBundle.ports.diag.mountInspectShell('rop1-shell', 'data-rop1-shell');
  assert.equal(doc.getElementById('rop1-shell').getAttribute('data-rop1-shell'), '1');
  idbBundle.ports.diag.publish('state', 'live');
  assert.equal(doc.getElementById('game').dataset.state, 'live');
  idbBundle.ports.diag.reportError(new Error('boom'));
  assert.match(doc.getElementById('status').textContent, /오류가 발생했습니다: boom/);
  assert.equal(doc.getElementById('frame-error').hidden, false);
  assert.equal(doc.documentElement.getAttribute('data-pack'), '1');
  assert.equal(doc.documentElement.getAttribute('data-inspect'), '0');
  idbBundle.dispose();

  // local mode uses the real localStorage-shaped store.
  const localValues = new Map();
  win.localStorage = {
    getItem: (key) => localValues.get(String(key)) ?? null,
    setItem: (key, value) => { localValues.set(String(key), String(value)); },
    removeItem: (key) => { localValues.delete(String(key)); },
    key: (index) => [...localValues.keys()][Number(index)] ?? null,
    get length() { return localValues.size; },
  };
  const localBundle = createBrowserPorts({ descriptor: DESCRIPTOR, win, doc, storage: { storageMode: 'local' } });
  await localBundle.ports.storage.ready;
  assert.equal(localBundle.ports.storage.status().mode, 'local');
  localBundle.ports.storage.setItem('k', 'v');
  assert.equal(win.localStorage.getItem('k'), 'v');
  localBundle.dispose();

  const memoryBundle = createBrowserPorts({ descriptor: DESCRIPTOR, win, doc, storage: { storageMode: 'memory' } });
  await memoryBundle.ports.storage.ready;
  assert.equal(memoryBundle.ports.storage.status().mode, 'memory');
  memoryBundle.dispose();
  mock.dispose();
});

test('browser ports: font loading and external URL helpers', async () => {
  const mock = createMockPorts();
  mock.doc.fonts = { load: async (font) => `loaded:${font}` };
  mock.win.open = (url, target, features) => ({ url, target, features });
  const bundle = createBrowserPorts({
    descriptor: DESCRIPTOR,
    win: mock.win,
    doc: mock.doc,
    storage: { storageMode: 'memory' },
  });
  let probe = null;
  const loaded = await bundle.ports.net.loadFonts(['A', 'B'], (ok) => { probe = ok; });
  assert.deepEqual(loaded, ['loaded:A', 'loaded:B']);
  assert.equal(probe, true);
  const opened = bundle.ports.net.openExternalUrl('https://example.test', 'help');
  assert.equal(opened.opened.target, '_blank');
  assert.equal(opened.kind, 'help');
  mock.doc.fonts = { load: async () => { throw new Error('font 404'); } };
  await assert.rejects(
    () => bundle.ports.net.loadFonts('C', (ok) => { probe = ok; }),
    (e) => e instanceof PackError && e.code === 'HOST_FETCH_FAILED',
  );
  assert.equal(probe, false);
  bundle.dispose();
  mock.dispose();
});

test('browser ports: surface builder sets dataset, sizes the backing store, and creates drawables', () => {
  const mock = createMockPorts();
  const win = {
    ...mock.win,
    devicePixelRatio: 2,
    OffscreenCanvas: class OffscreenCanvasStub {
      constructor(width, height) {
        this.width = width;
        this.height = height;
      }
    },
  };
  const surface = buildSurfacePort({ descriptor: DESCRIPTOR, win, doc: mock.doc });
  assert.deepEqual(surface.getLogicalSize(), { width: 240, height: 400 });
  surface.setLogicalSize(400, 240);
  assert.deepEqual(surface.getLogicalSize(), { width: 400, height: 240 });
  assert.deepEqual(surface.syncBackingSize(), { width: 800, height: 480 });
  assert.equal(surface.getContext2d(), surface.getContext2d(), '2d context is memoized');
  assert.equal(surface.getBoundingRect().width, 240);
  const drawable = surface.createDrawable({ w: 3, h: 5 });
  assert.equal(drawable.width, 3);
  assert.equal(drawable.height, 5);
  const offscreen = surface.createOffscreenSurface(10, 20);
  assert.equal(offscreen.width, 10);
  assert.equal(offscreen.height, 20);
  surface.setDataset('page', 2);
  assert.equal(surface.getDataset('page'), '2');
  assert.equal(mock.canvas.dataset.page, '2');
  surface.deleteDataset('page');
  assert.equal(surface.getDataset('page'), undefined);
  let layoutCalls = 0;
  const observer = surface.observeLayout(() => { layoutCalls += 1; });
  assert.equal(layoutCalls, 0);
  mock.setRect(0, 0, 480, 800);
  observer.sample();
  assert.equal(layoutCalls, 1);
  observer.disconnect();
  surface.dispose();
  surface.dispose();
  mock.dispose();
});

test('browser ports: offline storage builder exposes the local port shape', async () => {
  const mock = createMockPorts();
  const win = {};
  const memory = buildOfflineStoragePort({ descriptor: DESCRIPTOR, win, options: { storageMode: 'memory' } });
  await memory.ready;
  assert.equal(memory.status().mode, 'memory');
  assert.equal(typeof memory.length, 'number');
  assert.deepEqual(memory.keys(), []);
  mock.dispose();
});

test('mock ports: emitPointer/emitKey/rect/hidden/storage error helpers are deterministic', async () => {
  const mock = createMockPorts();
  const seen = [];
  const unsubscribe = mock.ports.input.subscribe((event) => seen.push(event));
  mock.emitPointer('pointerdown', { clientX: 120, clientY: 200 });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].type, 'pointerdown');
  assert.deepEqual(mock.ports.input.projectClientPoint({ clientX: 120, clientY: 200 }), { x: 120, y: 200 });
  mock.setRect(0, 0, 480, 800);
  assert.deepEqual(mock.ports.input.projectClientPoint({ clientX: 240, clientY: 400 }), { x: 120, y: 200 });
  unsubscribe();
  mock.emitPointer('pointerdown');
  assert.equal(seen.length, 1);

  mock.emitKey('keydown', { key: 'Escape' });
  assert.equal(mock.ports.input.isPlainEscape({ key: 'Escape' }), true);
  assert.equal(mock.ports.input.isEditableTarget({ tagName: 'INPUT' }), true);

  mock.setHidden(true);
  assert.equal(mock.doc.hidden, true);
  mock.setHidden(false);
  assert.equal(mock.doc.visibilityState, 'visible');

  mock.ports.storage.setItem('k', 'v');
  assert.equal(mock.ports.storage.getItem('k'), 'v');
  mock.setQuotaOnWrite(true);
  assert.throws(() => mock.ports.storage.setItem('x', 'y'), (e) => mock.ports.storage.isQuotaError(e));
  mock.setQuotaOnWrite(false);
  mock.setStorageError('denied');
  assert.throws(() => mock.ports.storage.getItem('k'), /denied/);
  mock.setStorageError(null);
  assert.equal(mock.ports.storage.getItem('k'), 'v');
  await mock.ports.storage.flush();
  mock.dispose();
});

test('runtime: boot, lifecycle delegation, failed-boot rollback, and idempotent dispose', async () => {
  const descriptor = {
    id: 2,
    slug: 'rop2',
    title: 'Pack 2',
    subtitle: 'test',
    playable: true,
    logical: { width: 240, height: 400 },
    orientation: 'portrait',
    dataBase: 'assets2/',
    audioBuses: ['bgm', 'sfx'],
    storageNamespace: 'roomofprey2.',
  };
  const events = [];
  let disposed = 0;
  const plugin = {
    descriptor,
    create(ports, options) {
      assert.equal(validateRuntimePorts(ports), ports);
      assert.equal(options.inspect, true);
      assert.equal(options.patchMode, 'patched');
      return {
        async boot() { events.push('boot'); },
        step(value) { events.push(`step:${value}`); return value + 1; },
        paint(value) { events.push(`paint:${value}`); return value; },
        handleInput(value) { events.push(`input:${value}`); return value; },
        onLifecycle(kind) { events.push(`life:${kind}`); },
        getSnapshot() { return { ok: true }; },
        dispose() { disposed += 1; },
      };
    },
  };
  const mock = createMockPorts({ descriptor });
  const runtime = createPackRuntime({
    plugin,
    ports: mock.ports,
    options: { search: '?game=2&inspect=1' },
    win: mock.win,
    doc: mock.doc,
  });
  assert.equal(runtime.descriptor.id, 2);
  assert.equal(runtime.step(1), 2);
  assert.equal(runtime.paint(3), 3);
  assert.equal(runtime.handleInput(4), 4);
  assert.deepEqual(runtime.getSnapshot(), { ok: true });
  assert.deepEqual(await runtime.boot(), { ok: true });
  mock.doc.hidden = true;
  mock.doc.dispatch('visibilitychange');
  mock.doc.hidden = false;
  mock.doc.dispatch('visibilitychange');
  mock.win.dispatch('pageshow');
  assert.deepEqual(events, ['step:1', 'paint:3', 'input:4', 'boot', 'life:hidden', 'life:visible', 'life:pageshow']);
  runtime.dispose();
  runtime.dispose();
  assert.equal(disposed, 1);
  assert.equal(runtime.scope.disposed, true);

  let failedDisposed = 0;
  const failingPlugin = {
    descriptor,
    create() {
      return {
        async boot() { throw new Error('boom'); },
        step() {},
        paint() {},
        handleInput() {},
        onLifecycle() {},
        getSnapshot() { return {}; },
        dispose() { failedDisposed += 1; },
      };
    },
  };
  const failing = createPackRuntime({ plugin: failingPlugin, ports: createMockPorts({ descriptor }).ports });
  await assert.rejects(
    () => failing.boot(),
    (err) => err instanceof PackError && err.code === 'BOOT_INIT_FAILED' && err.cause?.message === 'boom',
  );
  assert.equal(failedDisposed, 1);
  await assert.rejects(() => failing.boot(), (err) => err instanceof PackError && err.code === 'BOOT_INIT_FAILED');
  mock.dispose();
});

test('runtime: resolvePackSelection parses game/select/inspect/patch', () => {
  const selected = resolvePackSelection('?game=4&inspect=1&patch=strict-original');
  assert.equal(selected.gameId, 4);
  assert.equal(selected.select, false);
  assert.equal(selected.inspect, true);
  assert.equal(selected.patchMode, 'strict-original');
  assert.equal(selected.searchParams.get('game'), '4');

  assert.equal(resolvePackSelection('?game=99').select, true);
  assert.equal(resolvePackSelection('?game=99').gameId, null);
  assert.equal(resolvePackSelection('?select=1').select, true);
  assert.equal(resolvePackSelection('?game=2').patchMode, 'patched');
  assert.equal(resolvePackSelection('').gameId, null);
});
