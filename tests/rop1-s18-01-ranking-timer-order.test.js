// S18-01: MIDASKernelManager::timerLoop 0x69108..0x691ec walks the registered
// timer list in insertion order (MC_knlSetTimer appends at 0x62138..0x62150) and
// dispatches every due callback FIFO at 0x6919c..0x691ec. _midas_funcLibConnect
// 0x2377c arms its 100 ms connection timer at 0x237c0..0x237d0 as a separate
// timer, so an older due main reservation paints its connecting page 3 before
// the failed connection callback switches NetMenu to retry page 2.
// The production frameLoop owns both reservations; this test drives it with the
// real created network-menu controller and a monotonic host clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

test('S18-01: an older due main callback paints page 3 before the connect failure', async () => {
  let mono = 1000;
  let wall = 2_000_000_000_000;
  const paints = [];
  let refreshes = 0;
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  assert.equal(controller.pressKey('ok').next.netState, 1);
  mono = 1010;
  assert.equal(controller.pressKey('ok').next.netState, 3);

  const c = hostContext(['frameLoop'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() { refreshes += 1; } }, painted: true, token: 7 },
    requestAnimationFrame() {},
    // Two unrelated clocks: the wall clock receives a correction while the
    // production frame pointer/connection reservations stay monotonic.
    Date: { now: () => wall },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    paintRankingOverlay() {
      paints.push(controller.state.netState);
      return Promise.resolve('painted');
    },
    drawTitle: () => Promise.resolve('painted'),
    paintTitleMenuOverlay: () => Promise.resolve('painted'),
    syncChrome() {},
  });
  // Main reservation due at 1050 predates the connect reservation due at 1110.
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  mono = 1150;
  wall += 600000; // an automatic system-clock jump must not reorder the callbacks
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints, [3], 'the older due main callback still paints connecting page 3');
  assert.equal(controller.state.netState, 2, 'the connection callback then selects retry page 2');
  assert.equal(refreshes, 1, 'the failed callback refreshes the retry controls');

  mono = 1200;
  c.frameLoop(1200);
  await settle();
  assert.deepEqual(paints, [3, 2], 'the following main callback paints retry page 2');
});

// MC_knlSetTimer 0x62138..0x62150 appends the re-armed timer at the list tail.
// The 1050 main callback therefore re-registers after the 1010 connection arm,
// so timerLoop's due snapshot (0x69108..0x691ec) runs the connection callback
// first and the 1150 main callback paints retry page 2.
test('S18-01: a main timer re-armed after connect registration lets the older connection callback run first', async () => {
  let mono = 1000;
  let prepared = null;
  const paints = [];
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  assert.equal(controller.pressKey('ok').next.netState, 1);
  mono = 1010;
  assert.equal(controller.pressKey('ok').next.netState, 3);

  const c = hostContext(['frameLoop', 'paintRankingOverlay'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {} }, painted: true, token: 7 },
    requestAnimationFrame() {},
    Date: { now: () => 2_000_000_000_000 + mono },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    sprites: new Map(),
    networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
    renderer: { font: { drawGlyph() {} }, present() { paints.push({ at: mono, page: prepared.netState }); } },
    prepareAndPaintNetwork: async (_renderer, _resolveAssets, plan) => {
      prepared = plan;
      return 'painted';
    },
    notify(message) { throw Error(message); },
    createTerminalReceipt: value => value, pushTerminalReceipt() {}, syncChrome() {},
    lastPanelSig: null,
  });
  // Main reservation due 1050 t=1000; connect reservation due 1110 t=1010.
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  mono = 1050;
  c.frameLoop(1050);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3], 'the intervening 1050 main callback paints connecting page 3');
  assert.equal(c.frameLoop.nativeTimer.deadline, 1100, 'the 1050 callback re-arms the main timer at 1100');

  mono = 1150;
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3, 2],
    'the 1010 connection registration precedes the 1050 main re-registration');
  assert.deepEqual(paints[1], { at: 1150, page: 2 }, 'the 1150 main callback paints retry page 2');
  assert.equal(controller.state.netState, 2);
});

// MyTimer_setTimerAfterPaint 0x56778/0x56780 samples completion and re-arms
// the main timer when the main callback returns, before timerLoop 0x6919c
// reaches the next due callback. Connection refresh work is independent.
// Approved ROP1-B133 (S21-V01): period-50 late callback (1150, 100ms past 1050) rearms from the
// scheduled boundary (delay max(30,50-100)=30, due 1180), not from actual start (due 1200).
test('S18-01/B133: connection refresh work does not delay the main timer re-arm', async () => {
  let mono = 1000;
  let prepared = null;
  let refreshMs = 0;
  const paints = [];
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  controller.pressKey('ok');
  mono = 1010;
  controller.pressKey('ok');

  const c = hostContext(['frameLoop', 'paintRankingOverlay'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {
      if (controller.state.netState === 2) mono += refreshMs;
    } }, painted: true, token: 7 },
    requestAnimationFrame() {},
    Date: { now: () => 2_000_000_000_000 + mono },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    sprites: new Map(),
    networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
    renderer: { font: { drawGlyph() {} }, present() { paints.push({ at: mono, page: prepared.netState }); } },
    prepareAndPaintNetwork: async (_renderer, _resolveAssets, plan) => {
      prepared = plan;
      return 'painted';
    },
    notify(message) { throw Error(message); },
    createTerminalReceipt: value => value, pushTerminalReceipt() {}, syncChrome() {},
    lastPanelSig: null,
  });
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  refreshMs = 100;

  mono = 1150;
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3], 'the older main callback paints page 3 once');
  assert.equal(controller.state.netState, 2, 'the connection callback then selects retry page 2');
  assert.equal(c.frameLoop.nativeTimer.deadline, 1180,
    'MyTimer_setTimerAfterPaint re-arms at 1150 before the connection callback (B133: 1150+30 from boundary)');
  assert.equal(mono, 1250, 'the 100 ms connection refresh does not move the main deadline');

  mono = 1250;
  c.frameLoop(1250);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3, 2], 'the next main callback paints retry page 2');
});

// Native nativeLoop 0x6533c acquires midas_mutex at 0x65354, calls timerLoop
// at 0x65360, and releases only at 0x65374. nativeKeyHandleEvent takes that
// same lock at 0x653f8 before dispatching input. When both the main callback
// and connection callback are snapshotted in timerLoop, a confirm key queued
// during the main callback's execution remains held by the busy frame until
// both due callbacks have dispatched. It is delivered on retry page 2 and
// immediately initiates the next connection (page 3).
test('S18-01: queued confirm waits until the whole native due-timer snapshot finishes', async () => {
  let now = 1000;
  const controller = createNativeNetworkMenu({ packId: 1, now: () => now });
  controller.pressKey('ok');
  now = 1010;
  controller.pressKey('ok');
  const frame = createBusyFrame();
  const seen = [];
  const c = hostContext(['frameLoop'], {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, gate: { isCurrent: t => t === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50, titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {} }, painted: true, token: 7 },
    requestAnimationFrame() {}, Date: { now: () => 2e12 + now }, performance: { now: () => now }, gameTouchClock: () => now,
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    paintRankingOverlay: () => Promise.resolve('painted'), drawTitle: () => Promise.resolve('painted'),
    paintTitleMenuOverlay: () => Promise.resolve('painted'), syncChrome() {}, pack1FrameDelivery: frame,
  });
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  now = 1150;
  c.frameLoop(1150);
  assert.equal(frame.busy, true);
  frame.input('key', () => { seen.push(controller.state.netState); controller.pressKey('ok'); });
  await settle();
  assert.deepEqual(seen, [2], 'nativeLoop holds the shared lock until timerLoop has dispatched both due callbacks; queued confirm must observe retry page2');
  assert.equal(controller.state.netState, 3, 'queued confirm on retry page2 must start the next connection');
});
