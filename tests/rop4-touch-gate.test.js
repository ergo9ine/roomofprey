/** Actual pack-4 guest boundaries: v6 197/181/188/198 and browser adaptation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { installHostGestureBoundary, observeHostLayout } from '../src/ui/gesture-gate.js';
import { hostContext, loadFunctions, loadExpressions, invoke, fnSource, exprSource, listenerSource, pointer } from './helpers/host-input-source.js';

function fixture(values = {}) {
  const events = [];
  const context = hostContext(4, {
    rop4Boot: {}, canvas: { dataset: { rop4Phase: 'game' } },
    rop4CanvasPx: event => ({ x: event.clientX, y: event.clientY }),
    rop4Mini: { ready: true }, rop4Event: null, rop4Press: null, rop4WorldGesture: false,
    rop4MiniPointer: (...args) => events.push(args), rop4AudioPlayer: { retryBlocked() {} },
    ...values,
  });
  loadExpressions(context, ['onRoP4CanvasPress', 'onRoP4CanvasMove', 'onRoP4CanvasRelease', 'onRoP4CanvasCancel']);
  return { context, events, gesture: context.rop4Gesture };
}

test('pack-4 press is tracked with its last XY however the guest answers (mid 197)', () => {
  const { context, gesture } = fixture({ rop4Mini: null, rop4HudInput: () => true, rop4Press: 'sentinel' });
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  assert.deepEqual(gesture.lastPoint(7), { x: 30, y: 50 });
  assert.equal(context.rop4Press, null, 'HUD-consumed press still occupies admission');
});

test('pack-4 bare MOVE is dropped; a tracked MOVE drags and re-stamps last XY (mid 197)', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasMove(pointer(7, 100, 100));
  assert.deepEqual(events, []);
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  context.onRoP4CanvasMove(pointer(999, 300, 200));
  context.onRoP4CanvasMove(pointer(7, 100, 100));
  assert.deepEqual(events, [['press', 30, 50], ['drag', 100, 100]]);
  assert.deepEqual(gesture.lastPoint(7), { x: 100, y: 100 });
});

test('pack-4 bare UP is dropped; a tracked UP releases at the lift point (mid 197)', async () => {
  const { context, events, gesture } = fixture();
  await context.onRoP4CanvasRelease(pointer(999, 200, 200));
  assert.deepEqual(events, []);
  context.onRoP4CanvasPress(pointer(7, 30, 50, true));
  context.onRoP4CanvasPress(pointer(8, 80, 90, false));
  await context.onRoP4CanvasRelease(pointer(7, 200, 200, true));
  assert.equal(gesture.accepting, true, 'browser primary can lift first');
  await context.onRoP4CanvasRelease(pointer(8, 180, 190, false));
  await context.onRoP4CanvasRelease(pointer(8, 0, 0));
  assert.deepEqual(events.slice(2), [['release', 200, 200], ['release', 180, 190]]);
  assert.equal(gesture.accepting, false);
});

test('pack-4 CANCEL releases at the last tracked XY; untracked cancels are silent (mid 181)', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.onRoP4CanvasMove(pointer(9, 35, 55));
  context.onRoP4CanvasCancel(pointer(999, 200, 200));
  assert.deepEqual(events.slice(3), [['release', 80, 90], ['release', 35, 55]]);
  assert.deepEqual(gesture.trackedIds, []);
  context.onRoP4CanvasCancel(pointer(999, 200, 200));
  assert.equal(events.length, 5);
});

test('pack-4 admission rejects third DOWN and flushes stale UPs before a new DOWN', () => {
  const { context, events, gesture } = fixture();
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.onRoP4CanvasPress(pointer(3, 100, 100, false));
  assert.equal(events.length, 2);
  assert.deepEqual(gesture.contactIds, [2, 3, 9]);
  context.onRoP4CanvasPress(pointer(10, 120, 130, true));
  assert.deepEqual(events.slice(2), [['release', 80, 90], ['release', 30, 50], ['press', 120, 130]]);
});

test('pack-4 hide sends every tracked UP before timer and BGM pause and drops late lifts', async () => {
  const { context, events, gesture } = fixture({
    rop4PauseFrameClass: () => 'base', rop4ClockMs: () => { events.push(['pauseTimer']); return 1000; },
    rop4SurfaceTimer: null, rop4HudTimer: null, rop4AudioPlayer: { retryBlocked() {}, suspend: () => events.push(['pauseBgm']) },
  });
  context.rop4HostBoundary = installHostGestureBoundary({
    gesture, isLive: context.rop4InputLive, point: context.rop4CanvasPx,
    release: entry => context.onRoP4CanvasRelease(null, entry),
  });
  context.onRoP4CanvasPress(pointer(9, 30, 50, true));
  context.onRoP4CanvasPress(pointer(2, 80, 90, false));
  context.document.hidden = true; // real visibility callback runs after this flag changes
  invoke(context, fnSource('rop4OnAppHide'));
  assert.deepEqual(events.slice(2), [['release', 80, 90], ['release', 30, 50], ['pauseTimer'], ['pauseBgm']]);
  await context.onRoP4CanvasRelease(pointer(9, 200, 200));
  assert.equal(events.length, 6);
  assert.equal(context.rop4AppHidden, true);
});

test('pack-4 resize flushes only actual layout changes at last XY (browser-adaptive)', () => {
  const { context, events } = fixture();
  let rect = { left: 0, top: 0, width: 800, height: 480 };
  const layout = observeHostLayout({ getBoundingClientRect: () => rect }, () => context.onRoP4CanvasCancel(pointer()));
  try {
    context.onRoP4CanvasPress(pointer(7, 30, 50, true));
    layout.sample();
    assert.equal(events.length, 1);
    rect = { ...rect, width: 400, height: 240 };
    layout.sample();
    assert.deepEqual(events, [['press', 30, 50], ['release', 30, 50]]);
  } finally { layout.disconnect(); }
});

test('pack-4 front-end keys while hidden are dropped; visible still dispatch (mid 188)', () => {
  for (const hidden of [true, false]) for (const name of ['onKeyDownRaw', 'onKeyUpRaw']) {
    const keys = [];
    const context = hostContext(4, {
      document: { hidden }, active: true, hooks: {}, rop4Boot: {}, episodeModal: null,
      fe: { key: (...args) => keys.push(args) }, dispatchRequests() {},
    });
    loadExpressions(context, ['keyMask', 'inputLive'], 'front');
    invoke(context, exprSource(name, 'front'), { key: 'Escape', preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(keys.length, hidden ? 0 : 1);
    if (!hidden) assert.equal(keys[0][0], name === 'onKeyDownRaw' ? 'press' : 'release');
  }
});

test('pack-4 episode modal consumes cancel and never forwards keys to the underlying frame', () => {
  const keys = [];
  const cancel = [];
  const context = hostContext(4, {
    document: { hidden: false }, active: true, hooks: {},
    episodeModal: { back: () => cancel.push('back') },
    fe: { key: (...args) => keys.push(args) }, dispatchRequests() {},
  });
  loadExpressions(context, ['keyMask', 'inputLive'], 'front');
  for (const name of ['onKeyDownRaw', 'onKeyUpRaw']) for (const key of ['Escape', 'Enter', 'ArrowDown']) {
    invoke(context, exprSource(name, 'front'), { key, preventDefault() {}, stopImmediatePropagation() {} });
  }
  assert.deepEqual(cancel, ['back']);
  assert.deepEqual(keys, []);
});

test('pack-4 hidden event, QTE and quicksave key owners all drop DOWN/UP', () => {
  const sources = [listenerSource('keydown', 'keyFromEvent4'), listenerSource('keyup', 'keyFromEvent4'),
    exprSource('rop4SurfaceKey'), exprSource('rop4QuickSaveKeyUp')];
  for (const blocked of [{ rop4AppHidden: true }, { document: { hidden: true } },
    { gate: { isCurrent: () => false } }, { rop4Boot: null }, {}]) {
    const calls = [];
    const context = hostContext(4, {
      rop4Boot: { session: { wait: 'qte' } }, canvas: { dataset: { rop4Phase: 'game' } },
      frontMount: { hud: { live: false } }, isEditableKeyTarget: () => false,
      rop4Event: { kind: 'route', presenter: { key: (...args) => calls.push(args) } },
      keyFromEvent4: () => ({ kind: 'ok', mask: 0x10 }), rop4QteKeyMask: () => 4, rop4PublishSurface() {},
      rop4QuickSave: {}, rop4QuickSaveRelease: kind => calls.push(['save', kind]), ...blocked,
    });
    for (const source of sources) invoke(context, source, { key: 'Enter', preventDefault() {}, stopPropagation() {} });
    assert.deepEqual(calls, Object.keys(blocked).length ? []
      : [['press', 0x10], ['release', 0x10], ['press', 4], ['save', 'key']], 'live controls exercise every guest boundary');
  }
});

test('pack-4 visible blur guard is registered in its actual lifecycle event array', () => {
  const context = hostContext(4, { rop4Boot: {}, calls: 0, rop4OnAppHide() { context.calls++; } });
  loadFunctions(context, ['shouldSkipVisibleBlurForFocusLoss']);
  const source = fnSource('startRoP4');
  assert.match(source, /'blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop4OnAppHide\(\);/);
  // Execute the registered arrow itself, not an invented focus-loss handler.
  const arrow = source.match(/'blur', (\(\) => \{[\s\S]*?\})\]/)[1];
  invoke(context, arrow);
  assert.equal(context.calls, 0);
  context.document.hidden = true;
  invoke(context, arrow);
  assert.equal(context.calls, 1);
});
