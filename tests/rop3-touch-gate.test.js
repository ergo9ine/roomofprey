/** Actual pack-3 host owners. v6 197/181/188/198; current-layout adaptation. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { observeHostLayout, installHostGestureBoundary } from '../src/ui/gesture-gate.js';
import * as mini from '../src/game/rop3/minigames/index.js';
import { pointTimePressKey, MINI_ACT_BASE } from '../src/game/rop3/minigames/touch.js';
import { hostContext, loadFunctions, invoke, fnSource, listenerSource, pointer, settle } from './helpers/host-input-source.js';

function fixture(values = {}) {
  const steps = [];
  const context = hostContext(3, {
    rop3Mini: { state: { family: 'Release' } }, ROP3_MG_KEY: { OK: 'OK' },
    rop3MiniStep: input => steps.push(input),
    rop3HudPendingClear: () => {}, // GameFrame_KeyReleased @0x511fc pending-shortcut clear (S06-03)
    ...values,
  });
  loadFunctions(context, ['rop3DeliverTouchUp', 'rop3ReleaseTrackedTouchHold']);
  return { context, steps, gesture: context.rop3Gesture };
}

test('pack-3 tracked release answers once per frame (first UP wins, mid 181/197)', () => {
  const { context, steps, gesture } = fixture();
  gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
  context.rop3ReleaseTrackedTouchHold();
  // MainFrame_setTouchReleaseTime @0x6e32c returns while signed _tReleaseX>0
  // (0x6e348-0x6e358), so a cancel flush's ascending UP entries deliver ONE
  // MiniGame_KeyReleased (the first, id 2) until MainFrame_initTouchPoint.
  assert.deepEqual(steps.map(input => [input.type, input.key, input.pointerId]), [['keyup', 'OK', 2]]);
  assert.deepEqual(gesture.trackedIds, [], 'both tracked entries are still consumed');
  context.rop3ReleaseTrackedTouchHold();
  assert.equal(steps.length, 1);
});

test('pack-3 Release: a bare pointerup releases nothing, the first tracked one releases once (mid 197)', () => {
  const { context, steps, gesture } = fixture();
  const source = listenerSource('pointerup', 'rop3ReleaseTrackedTouchHold');
  invoke(context, source, pointer(999));
  assert.equal(steps.length, 0, 'foreign UP cannot clear a keyboard hold');
  gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(8, 30, 40, false), 30, 40);
  invoke(context, source, pointer(7, 10, 20, true));
  assert.equal(gesture.accepting, true, 'primary-first lift is POINTER_UP, not final UP');
  invoke(context, source, pointer(8, 30, 40, false));
  invoke(context, source, pointer(8));
  // Only one MainFrame_PointRelease reaches MiniGame_KeyReleased before the
  // next frame: the first UP stores _tReleaseX>0, the second returns
  // (setTouchReleaseTime @0x6e32c, 0x6e348-0x6e358).
  assert.deepEqual(steps.map(input => input.pointerId), [7]);
  assert.equal(gesture.accepting, false);
});

test('pack-3 Release: pointercancel releases a tracked hold like a lift (mid 181)', () => {
  const { context, steps, gesture } = fixture();
  gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
  gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
  invoke(context, listenerSource('pointercancel', 'rop3ReleaseTrackedTouchHold'), pointer(999));
  assert.deepEqual(steps.map(input => input.pointerId), [2], 'one release per frame (_tReleaseX @0x6e32c)');
  invoke(context, listenerSource('pointercancel', 'rop3ReleaseTrackedTouchHold'), pointer(999));
  assert.equal(steps.length, 1);
});

test('pack-3 tap gate covers every owner, rejects third contacts and flushes stale DOWN first', async () => {
  const calls = [];
  const { context, gesture } = fixture({
    rop3SoftkeyTapBusy: false, isPrimaryPointerButton: () => true,
    eventLogicalPoint: event => ({ x: event.clientX, y: event.clientY }),
    handleRoP3SoftkeyTap: async event => { calls.push(['down', event.pointerId]); },
    rop3MiniStep: input => calls.push(['up', input.pointerId]),
  });
  loadFunctions(context, ['runRoP3SoftkeyTap']);
  for (const event of [pointer(9, 10, 20, true), pointer(2, 30, 40, false), pointer(3, 50, 60, false)]) {
    context.runRoP3SoftkeyTap(event); await settle();
  }
  assert.deepEqual(calls, [['down', 9], ['down', 2]]);
  assert.deepEqual(gesture.contactIds, [2, 3, 9]);
  context.runRoP3SoftkeyTap(pointer(10, 70, 80, true)); await settle();
  // The stale-gesture flush delivers every tracked UP to the host, but the
  // frame's setTouchReleaseTime @0x6e32c grants MiniGame_KeyReleased only to
  // the first one (id 2).
  assert.deepEqual(calls.slice(2), [['up', 2], ['down', 10]]);
});

test('pack-3 minigame handoff preserves the host gesture across owners', () => {
  const { context, gesture } = fixture({ rop3: { session: { pendingRequest: null } } });
  gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
  invoke(context, fnSource('mountRoP3Minigame'));
  assert.deepEqual(gesture.trackedIds, [7], 'an already-mounted owner must not erase host admission');
  context.rop3ReleaseTrackedTouchHold(pointer(7));
  assert.deepEqual(gesture.trackedIds, []);
});

test('pack-3 keydown while hidden is dropped before any gesture or dispatch (mid 188)', () => {
  const src = listenerSource('keydown', 'rop3Host.audio.noteGesture');
  for (const hidden of [true, false]) {
    let consulted = 0;
    const context = hostContext(3, {
      rop3AppHidden: hidden,
      isEditableKeyTarget: () => { consulted++; return true; },
      rop3Host: { audio: { noteGesture() {} } },
    });
    invoke(context, src, { key: '5', target: {} });
    assert.equal(consulted, hidden ? 0 : 1);
  }
});

test('pack-3 keyup while hidden is dropped; visible still releases (mid 188)', () => {
  const src = listenerSource('keyup', 'rop3MiniKeyForEvent');
  for (const hidden of [true, false]) {
    let releases = 0;
    const context = hostContext(3, {
      rop3AppHidden: hidden, rop3Mini: null, rop3NbKeyRelease: () => releases++,
      rop3HudPendingClear: () => {}, // GameFrame_KeyReleased @0x511fc pending-shortcut clear (S06-03)
      rop3: { session: { world3KeyUp: () => releases++ } },
    });
    invoke(context, src, { key: '5', target: {} });
    // S22-06: mapped keyup releases only the active owner (room idle here), not both
    assert.equal(releases, hidden ? 0 : 1);
  }
});

test('pack-3 hide flushes a tracked touch hold; a key-only hold survives (mid 181/188)', () => {
  for (const tracked of [true, false]) {
    const order = [];
    const { context, gesture } = fixture({
      rop3PumpLastTs: 9, rop3GameStarted: false,
      rop3Shell: { menu: null, leaf: null }, // the real closure always has it; the bag/minimap owner read
      rop3Host: { audio: { suspend: () => order.push('pauseBgm') } },
      rop3MiniStep: input => order.push(`up:${input.pointerId}`),
    });
    context.rop3HostBoundary = installHostGestureBoundary({
      gesture, isLive: context.rop3InputLive, point: () => null, release: context.rop3DeliverTouchUp,
    });
    if (tracked) {
      gesture.pointerDown(pointer(9, 10, 20, true), 10, 20);
      gesture.pointerDown(pointer(2, 30, 40, false), 30, 40);
    }
    invoke(context, fnSource('rop3OnAppHide'));
    // The hide flush cancels ascending (2 then 9); the guest's
    // setTouchReleaseTime @0x6e32c only lets the first UP release the hold.
    assert.deepEqual(order, tracked ? ['up:2', 'pauseBgm'] : ['pauseBgm']);
    assert.equal(context.rop3AppHidden, true);
    // The scheduling carry resets, but the wall-clock sample survives the
    // hide: MainFrame_HideNotify @0x6e5f4 only stops MyTimer deliveries, it
    // never re-stamps the clocks.
    assert.equal(context.rop3PumpLastTs, 9);
    context.rop3ReleaseTrackedTouchHold(pointer(9));
    assert.equal(order.length, tracked ? 2 : 1, 'late hidden lift never releases again');
  }
});

test('pack-3 actual layout changes flush; unchanged resize notifications preserve the hold (browser-adaptive)', () => {
  const { context, steps, gesture } = fixture();
  let rect = { left: 0, top: 0, width: 480, height: 800 };
  const layout = observeHostLayout({ getBoundingClientRect: () => rect }, context.rop3ReleaseTrackedTouchHold);
  try {
    gesture.pointerDown(pointer(7, 10, 20, true), 10, 20);
    layout.sample();
    assert.equal(steps.length, 0);
    rect = { ...rect, width: 320, height: 533 };
    layout.sample();
    assert.equal(steps.length, 1, 'synchronous initial sample catches change before any observer notification');
    layout.sample();
    assert.equal(steps.length, 1);
  } finally { layout.disconnect(); }
});

test('[P3-C40] while the art loads rop3MiniStep is MainFrame_NullKey: every key, touch, keyup and frame is dropped, nothing latches', () => {
  const context = hostContext(3, {
    rop3Mini: null, rop3MiniKeyPressed: mini.miniKeyPressed, rop3MiniKeyReleased: mini.miniKeyReleased,
    rop3MiniTouch: mini.miniTouch, rop3MiniFrame: mini.miniFrame, rop3MiniTextFn: () => '',
    rop3Session: { minigameBankClock() {}, pauseRoP3Timers() {} }, rop3Host: { audio: { handle() {} } },
    publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() { throw new Error('no resolve'); },
  });
  loadFunctions(context, ['rop3MiniStep']);
  const start = mini.createMiniGame(10, { nowMs: 0 }); // Grasp opens in PLAY (no intro card)
  context.rop3Mini = { slot: 10, state: start, art: null, clockMs: 0, loading: true };
  for (const input of [{ type: 'key', key: mini.KEY.RIGHT }, { type: 'touch', act: 15001 },
    { type: 'tick', nowMs: 50, frames: 1, wallMs: 50 }, { type: 'keyup', key: mini.KEY.RIGHT }]) {
    assert.equal(context.rop3MiniStep(input), 'loader', input.type);
  }
  assert.equal(context.rop3Mini.state, start, 'the state object is untouched');
  assert.equal(context.rop3Mini.pressedSinceFrame, undefined, 'nothing latched');
  assert.equal(context.canvas.dataset.rop3MiniInput, 'loader:keyup');
  context.rop3Mini.loading = false; // LoadFrame_Finalize -> MiniGame_SetElementFunc
  context.rop3MiniStep({ type: 'key', key: mini.KEY.RIGHT });
  context.rop3MiniStep({ type: 'tick', nowMs: 50, frames: 1, wallMs: 50 });
  assert.equal(context.rop3Mini.state.cursor, 1, 'the same key after Finalize moves the Grasp cursor on the next frame (DG-003: HEAD moved it pre-art)');
});

test('[P3-C39/A-01] Release (slots 8/9) host queue: touch down/up before render clears immediately (zero gauge); sustained hold gains and reaches success', () => {
  for (const slot of [8, 9]) {
    const context = hostContext(3, {
      rop3Mini: { slot, state: mini.createMiniGame(slot, { nowMs: 1000 }), art: {}, clockMs: 1000, loading: false },
      ROP3_MG_KEY: mini.KEY,
      rop3MiniKeyPressed: mini.miniKeyPressed, rop3MiniKeyReleased: mini.miniKeyReleased,
      rop3MiniTouch: mini.miniTouch, rop3MiniFrame: mini.miniFrame, rop3MiniTextFn: () => '',
      rop3Session: { minigameBankClock() {}, pauseRoP3Timers() {} }, rop3Host: { audio: { handle() {} } },
      publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
    });
    loadFunctions(context, ['rop3MiniStep', 'rop3DeliverTouchUp']);
    const touchDown = (act) => {
      const pressKey = pointTimePressKey(slot, act);
      if (pressKey !== null) context.rop3MiniStep({ type: 'key', key: pressKey });
      context.rop3MiniStep({ type: 'touch', act });
    };
    const tick = () => {
      context.rop3Mini.clockMs += 50;
      context.rop3MiniStep({ type: 'tick', nowMs: context.rop3Mini.clockMs, wallMs: 50 });
    };
    // Short tap on INTRO closes popup via checkTouchPoint preamble even when released before render
    touchDown(MINI_ACT_BASE);
    context.rop3DeliverTouchUp({ id: 1 });
    tick();
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.PLAY, `slot ${slot}: intro closes on tap`);
    assert.equal(context.rop3Mini.state.gauge, 0, `slot ${slot}: no gauge on intro close`);
    // 100 rapid down/up pairs before render: Unicorn releaseRapidTap stays PLAY / gauge 0
    for (let i = 0; i < 100; i += 1) {
      touchDown(MINI_ACT_BASE);
      context.rop3DeliverTouchUp({ id: 1 });
      tick();
    }
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.PLAY, `slot ${slot}: 100 pre-render taps stay PLAY`);
    assert.equal(context.rop3Mini.state.gauge, 0, `slot ${slot}: 100 pre-render taps grant 0 gauge`);
    assert.equal(context.rop3Mini.state.mouseCTime, 0, `slot ${slot}: _lMouseCTime remains 0`);
    // Sustained hold reaches SUCCESS / gauge 100
    touchDown(MINI_ACT_BASE);
    for (let i = 0; i < 100; i += 1) tick();
    assert.equal(context.rop3Mini.state.popup, mini.POPUP.SUCCESS, `slot ${slot}: sustained hold reaches SUCCESS`);
    assert.equal(context.rop3Mini.state.gauge, 100, `slot ${slot}: sustained hold reaches gauge 100`);
    context.rop3DeliverTouchUp({ id: 1 });
    assert.equal(context.rop3Mini.state.mouseCTime, 0, `slot ${slot}: release clears _lMouseCTime`);
  }
});
