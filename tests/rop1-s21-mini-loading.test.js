import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary } from '../src/ui/gesture-gate.js';
import { miniHost } from './helpers/s21-mini-host.js';
import { hostFunctions, settle } from './helpers/s07-host.js';
import { NativeCursorInput } from '../src/game/player-actions.js';

class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, { bubbles: true, cancelable: true });
    this.pointerId = init.pointerId ?? 1;
    this.clientX = init.clientX ?? 0;
    this.clientY = init.clientY ?? 0;
    this.button = init.button ?? 0;
    this.buttons = init.buttons ?? (type === 'pointerup' ? 0 : 1);
    this.isPrimary = init.isPrimary ?? true;
    this.pointerType = 'touch';
  }
}

// LoadFrame_Process 0x4d7ec calls synchronous MiniGame_LoadRes; Finalize
// 0x4d69c installs the mini before this frame's Render. Queued OK enters
// MiniGame_KeyPressed 0x54020..0x5403c after that Render and KeyProc
// 0x542f0..0x543a4 closes the instructions on the following mini Render.
test('S21-06: successful mini loading retains the frame and admits a held OK after first paint', async t => {
  const h = await miniHost(t), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(2), ctl = h.c.mg.controller;
  assert.equal(typeof loading?.then, 'function');
  loading.then(() => frame.finish(token));
  frame.input('key', () => ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }));
  assert.equal(ctl.ready, false); assert.equal(frame.busy, true);
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true); assert.equal(frame.busy, false);
  assert.equal(h.c.mg.session.snapshot().popup, 0, 'delivery is not an extra Render');
  ctl.step();
  assert.equal(h.c.mg.session.snapshot().popup, -1);
});

test('Approved ROP1-B45 (S14-05): a queued down then up does not drop the key before the first regular mini Render', async t => {
  const h = await miniHost(t), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(2), ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));
  frame.input('key', () => ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }));
  frame.input('key', () => ctl.routeKeyUp({ key: 'Enter', code: 'Enter' }));
  await h.release(); await loading; await settle(); ctl.step();
  assert.equal(h.c.mg.session.snapshot().popup, -1);
});

// DEX GameSurface.onTouchEvent 0x3c878 (activeTouches.put pc0xa1 before queueTouch pc0xa4)
// and onSizeChanged / cancelActiveTouches 0x3d070 / 0x3cad0 (queues UP20 behind DOWN19).
// Approved ROP1-B45 (S14-05): KeyReleased 0x53f5c used to clear that instruction
// tap. The queued UP still follows the DOWN, and the next Render acknowledges it.
test('S13-03: resizing during initial Dry load queues UP behind DOWN and the next Render acknowledges', async t => {
  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  assert.equal(ctl.ready, false); assert.equal(frame.busy, true);
  loading.then(() => frame.finish(token));

  const gesture = createGestureGate();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => {
      ctl.deliverTouchUp(entry.id);
    },
  });

  // Contact is captured and admitted through installBusyFrameInput during busy frame (0x3c878)
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  // Size change during load flushes gesture boundary (0x3d070 / 0x3cad0)
  boundary.flush();
  assert.deepEqual(gesture.trackedIds, []);

  // Complete art loading
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true); assert.equal(frame.busy, false);

  // Delivery ran DOWN then UP in FIFO order. The UP does not acknowledge
  // by itself, and it does not drop the unconsumed instruction key.
  const delivered = h.c.mg.session.snapshot();
  assert.equal(delivered.popup, 0);
  assert.equal(delivered.holding, null);
  assert.notEqual(ctl._pendingNativeKey, null);
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.deepEqual(delivered.heat, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(delivered.decayDelay, [0, 0, 0, 0, 0, 0]);
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1);
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
});

test('S13-03: installBusyFrameInput delivers held UP through busy frame, releasing hold', async t => {
  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();
  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));

  const gesture = createGestureGate();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // During busy frame, pointerdown on cell 0 followed by pointerup on cell 0
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  const up = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0 });
  globalThis.document.dispatchEvent(up);
  assert.deepEqual(gesture.trackedIds, []);

  // Complete loading and drain frame
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true);
  assert.equal(frame.busy, false);

  // Both DOWN and UP were delivered in FIFO order; holding must be null
  assert.equal(h.c.mg.session.snapshot().holding, null);
});

test('S13-03: installBusyFrameInput admits secondary DOWN without third-finger replay rejection', async t => {
  let clock = 100000;
  // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): the pack-1 dryer/native
  // controller samples performance.now, so the fixture clock drives both clocks.
  const origNow = Date.now;
  const origPerf = globalThis.performance.now;
  Date.now = () => clock;
  globalThis.performance.now = () => clock;
  t.after(() => { Date.now = origNow; globalThis.performance.now = origPerf; });

  const h = await miniHost(t, 1);
  const loading = h.c.mountMinigame(1);
  await h.release(); await loading; await settle();
  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  // Dismiss intro popup
  session.dispatch({ type: 'confirm' });
  assert.equal(session.snapshot().popup, -1);

  const gesture = ctl._gesture;
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame: null, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Primary DOWN on cell 0
  ctl.notePointerDown(1, { x: 90, y: 151, isPrimary: true });
  ctl.press(0);
  for (let i = 0; i < 30; i++) {
    clock += 55;
    ctl.step();
  }
  assert.equal(session.snapshot().heat[0], 1595);
  assert.deepEqual(gesture.trackedIds, [1]);

  // Now create a busy frame to queue a secondary touch
  const frame = createBusyFrame();
  const token = frame.begin();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture,
  });

  // Secondary DOWN on cell 1 (clientX: 150, clientY: 151) with pointerId: 2, isPrimary: false
  const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
  globalThis.document.dispatchEvent(down2);

  // Ingress admitted into two-entry gesture map
  assert.ok(gesture.trackedIds.includes(2));

  // Finish frame and drain
  frame.finish(token);
  await settle();

  // Next render/step processes the retargeted hold
  clock += 55;
  ctl.step();
  const snap = session.snapshot();
  assert.equal(snap.selected, 1, 'secondary touch switches selection to cell 1');
  assert.equal(snap.heat[0], 1595);
  // Approved ROP1-B43 (S13-V01): cell 1 heats independently (55ms <= 400ms threshold -> 0ms)
  assert.equal(snap.heat[1], 0);
  assert.notEqual(snap.releasedAt[0], null, 'Approved ROP1-B43 (S13-V01): cell 0 was released on transfer');
});

// DEX GameSurface.onTouchEvent 0x3c878 (method 197), queueTouch 0x3d21c (method 202)
// and NativeBridge.touch 0x3cf08..0x3cf22 (method 189):
// delivery checks pause/readiness and invokes touch once without re-evaluating admission.
test('S13-03: carried UP is delivered exactly once across capture boundary and controller target', async t => {
  let clock = 1000;
  // Approved ROP1-B70 (S18-08): the pack-1 dryer/native controller samples
  // the monotonic clock (defaultNow prefers performance.now), so the fixture
  // clock must drive that sample as well as the wall clock.
  const origNow = Date.now, origPerfNow = performance.now;
  Date.now = () => clock;
  performance.now = () => clock;
  t.after(() => { Date.now = origNow; performance.now = origPerfNow; });

  const h = await miniHost(t, 1), frame = createBusyFrame(), token = frame.begin();

  // One shared gate: wire pack1Gesture before mount so controller and host boundary share it
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;

  const loading = h.c.mountMinigame(1), ctl = h.c.mg.controller;
  assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
  loading.then(() => frame.finish(token));

  let releaseCount = 0;
  const origDeliverTouchUp = ctl.deliverTouchUp.bind(ctl);
  ctl.deliverTouchUp = function(id) {
    releaseCount++;
    return origDeliverTouchUp(id);
  };

  const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

  // Real capture/target propagation:
  // Busy frame input on document capture queues events while loading
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => canvas, gesture,
  });

  // Host boundary on document capture delivers carried UP on replay
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Controller target listener on canvas
  canvas.addEventListener('pointerup', e => {
    ctl.pointerUp(e.pointerId, { event: e });
  });

  // Dispatch DOWN on canvas (traverses document capture -> canvas target)
  const down = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151 });
  canvas.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);

  clock = 1001;

  // Dispatch UP on canvas
  const up = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0 });
  canvas.dispatchEvent(up);
  assert.deepEqual(gesture.trackedIds, []);

  // Complete art loading and replay queued events
  await h.release(); await loading; await settle();
  assert.equal(ctl.ready, true);
  assert.equal(frame.busy, false);

  // Exactly 1 release delivery on replay, not duplicated across capture and target
  assert.equal(releaseCount, 1, 'carried UP must be delivered once');
  const snap = h.c.mg.session.snapshot();
  // Approved ROP1-B42 (S13-R5-03): carried UP without active hold does not stamp releasedAt
  assert.equal(snap.releasedAt[0], null);
  assert.deepEqual(gesture.trackedIds, [], 'final map must be empty');
});

test('S13-03: held-primary and queued-secondary canvas routing consumes ingress admission without mutating map', async t => {
  const h = await miniHost(t, 1);

  // One shared gate installed before mount
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;

  const loading = h.c.mountMinigame(1);
  await h.release(); await loading; await settle();
  const ctl = h.c.mg.controller;
  assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
  const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

  // Wire production routeCanvasPointer dependencies
  Object.assign(h.c, {
    GAME_PACK: { id: 1 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    unlockAudio() {},
    screen: 'game',
    halt: false,
    paused: false,
    terminalOwnsCanvas: () => false,
    quickSaveOwnsInput: () => false,
    isFrameErrorVisible: () => false,
    lastSnap: null,
    isRoomIdle: () => false,
    eventZoneTapDecision: () => null,
  });
  vm.runInContext(hostFunctions(['routeCanvasPointer']), h.c);

  // Production boundary on document capture delivers carried UP
  installHostGestureBoundary({
    owner: globalThis.document, gesture, frame: null, isLive: () => true,
    point: e => ({ x: e.clientX, y: e.clientY }),
    release: entry => { ctl.deliverTouchUp(entry.id); },
  });

  // Canvas routes pointer events through production routeCanvasPointer
  canvas.addEventListener('pointerdown', e => {
    h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
  });
  canvas.addEventListener('pointerup', e => {
    ctl.pointerUp(e.pointerId, { event: e });
  });

  // 1. Primary finger is held down on canvas via production routeCanvasPointer
  const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
  canvas.dispatchEvent(down1);
  assert.deepEqual(gesture.trackedIds, [1]);

  // 2. Start busy frame
  const frame = createBusyFrame();
  const token = frame.begin();
  installBusyFrameInput({
    owner: globalThis.document, frame, isGuestKey: () => false,
    pointerTarget: () => canvas, gesture,
  });

  // 3. Secondary DOWN arrives during busy frame (ingress admission)
  const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
  canvas.dispatchEvent(down2);
  assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

  // 4. Secondary UP arrives during busy frame (ingress release)
  const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 151, button: 0, buttons: 0, isPrimary: false });
  canvas.dispatchEvent(up2);
  assert.deepEqual(gesture.trackedIds, [1], 'ingress untracks secondary');

  // Drain frame (replays queued DOWN2 and UP2 to canvas through production routeCanvasPointer)
  frame.finish(token);
  await settle();

  // On replay, production canvas routing must consume ingress admission without mutating map
  assert.deepEqual(gesture.trackedIds, [1], 'canvas routing did not re-mutate tracking map');

  // Complete queued contact: primary finger lifts
  const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
  canvas.dispatchEvent(up1);
  assert.deepEqual(gesture.trackedIds, [], 'final map cleans up completely to []');
});

// DEX 197@0x3c95a..0x3c9d0 (onTouchEvent ingress admission), 202@0x3d21c (queueTouch),
// 189@0x3cf08..0x3cf28 (NativeBridge.touch delivery without readmission checks),
// and GameFrame_checkTouchPoint 0x3c700 / MainFrame_setTouchPoint 0x4df20 (host canvas room continuation).
// MiniGame_KeyReleased 0x53f88..0x53f94 stores sampled timestamp exactly (no +1ms skew).
test('S13-03: still-held secondary DOWN through production canvas routing while [1, 2] tracked delivers to guest', async t => {
  // 1. Host canvas / room consumer whose delivery depends on routeCanvasPointer continuation without minigame view:
  // Carried secondary DOWN while [1, 2] is tracked routes through routeCanvasPointer; a mutant rejecting it fails.
  {
    const h = await miniHost(t, 1);
    const gesture = createGestureGate();
    h.c.pack1Gesture = gesture;
    const canvas = globalThis.document.createElement('canvas');
    h.container.append(canvas);

    const cursorInput = new NativeCursorInput();
    const roomSession = {
      gamePack: { id: 1 },
      mapId: 0,
      game: 1,
      nativeCursorInput: cursorInput,
      snapshot: () => ({ mapId: 0, wait: null }),
    };

    Object.assign(h.c, {
      GAME_PACK: { id: 1 },
      pack1InputLive: () => true,
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      unlockAudio() {},
      screen: 'game',
      halt: false,
      paused: false,
      terminalOwnsCanvas: () => false,
      quickSaveOwnsInput: () => false,
      isFrameErrorVisible: () => false,
      mg: null,
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      transferDraft: null,
      session: roomSession,
      lastSnap: roomSession.snapshot(),
      isRoomIdle: snap => snap.wait === null,
      eventZoneTapDecision: () => null,
      NativeCursorInput,
      nativeCursorOwner: null,
      request: 1,
      gate: { isCurrent: token => token === 1 },
    });

    vm.runInContext(hostFunctions(['currentNativeCursorOwner', 'queueNativeWorldPoint', 'routeCanvasPointer']), h.c);

    installHostGestureBoundary({
      owner: globalThis.document, gesture, frame: null, isLive: () => true,
      point: e => ({ x: e.clientX, y: e.clientY }),
      release: () => {},
    });

    canvas.addEventListener('pointerdown', e => {
      h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
    });

    // Primary finger is held down on canvas via production routeCanvasPointer
    const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
    canvas.dispatchEvent(down1);
    assert.deepEqual(gesture.trackedIds, [1]);
    assert.deepEqual(cursorInput.takePoint(), { x: 90, y: 151 }, 'primary contact reaches room consumer');

    // Start busy frame
    const frame = createBusyFrame();
    const token = frame.begin();
    installBusyFrameInput({
      owner: globalThis.document, frame, isGuestKey: () => false,
      pointerTarget: () => canvas, gesture,
    });

    // Secondary DOWN arrives during busy frame (ingress admits [1, 2])
    const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 200, isPrimary: false });
    canvas.dispatchEvent(down2);
    assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

    // Drain frame while secondary finger is STILL HELD (no UP2)
    frame.finish(token);
    await settle();

    // Replay secondary DOWN routes through production routeCanvasPointer continuation while [1, 2] is tracked
    assert.deepEqual(gesture.trackedIds, [1, 2], 'both contacts remain tracked in gesture gate');
    assert.deepEqual(cursorInput.takePoint(), { x: 150, y: 200 }, 'secondary touch delivered to room consumer through routeCanvasPointer');

    // Clean up contacts
    const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 200, button: 0, buttons: 0, isPrimary: false });
    canvas.dispatchEvent(up2);
    assert.deepEqual(gesture.trackedIds, [1]);

    const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
    canvas.dispatchEvent(up1);
    assert.deepEqual(gesture.trackedIds, [], 'tracking cleans up completely to []');
  }

  // 2. Dryer minigame: a forward fixture clock stamps normalized release times
  // with Approved ROP1-B43 (S13-V01) region 0 release on transfer and
  // Approved ROP1-B326 (S24-01) secondary release leaving holding intact (owner 1 remains).
  {
    let clock = 100000;
    // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): the dryer controller samples performance.now.
    const origNow = Date.now;
    const origPerf = globalThis.performance.now;
    Date.now = () => clock;
    globalThis.performance.now = () => clock;
    t.after(() => { Date.now = origNow; globalThis.performance.now = origPerf; });

    const h = await miniHost(t, 1);
    const gesture = createGestureGate();
    h.c.pack1Gesture = gesture;

    const loading = h.c.mountMinigame(1);
    await h.release(); await loading; await settle();
    const ctl = h.c.mg.controller;
    assert.equal(ctl._gesture, gesture, 'controller shares the gesture gate');
    const session = h.c.mg.session;
    const canvas = h.c.mg?.view?.currentCanvas?.() ?? h.container;

    // Dismiss intro popup
    session.dispatch({ type: 'confirm' });
    assert.equal(session.snapshot().popup, -1);

    // Wire production routeCanvasPointer dependencies
    Object.assign(h.c, {
      GAME_PACK: { id: 1 },
      pack1InputLive: () => true,
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      unlockAudio() {},
      screen: 'game',
      halt: false,
      paused: false,
      terminalOwnsCanvas: () => false,
      quickSaveOwnsInput: () => false,
      isFrameErrorVisible: () => false,
      lastSnap: null,
      isRoomIdle: () => false,
      eventZoneTapDecision: () => null,
    });
    vm.runInContext(hostFunctions(['routeCanvasPointer']), h.c);

    // Production boundary on document capture delivers carried UP
    installHostGestureBoundary({
      owner: globalThis.document, gesture, frame: null, isLive: () => true,
      point: e => ({ x: e.clientX, y: e.clientY }),
      release: entry => { ctl.deliverTouchUp(entry.id); },
    });

    // Canvas routes pointer events through production routeCanvasPointer
    canvas.addEventListener('pointerdown', e => {
      h.c.routeCanvasPointer({ x: e.clientX, y: e.clientY }, e);
    });
    canvas.addEventListener('pointerup', e => {
      ctl.pointerUp(e.pointerId, { event: e });
    });

    // 1. Primary finger is held down on cell 0 via production routeCanvasPointer
    const down1 = new SyntheticPointerEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151, isPrimary: true });
    canvas.dispatchEvent(down1);
    assert.deepEqual(gesture.trackedIds, [1]);

    for (let i = 0; i < 10; i++) {
      clock += 55;
      ctl.step();
    }
    assert.ok(session.snapshot().heat[0] > 0, 'primary contact heats cell 0');

    // 2. Start busy frame
    const frame = createBusyFrame();
    const token = frame.begin();
    installBusyFrameInput({
      owner: globalThis.document, frame, isGuestKey: () => false,
      pointerTarget: () => canvas, gesture,
    });

    // 3. Secondary DOWN arrives during busy frame on cell 1 (clientX: 150, clientY: 151)
    const down2 = new SyntheticPointerEvent('pointerdown', { pointerId: 2, clientX: 150, clientY: 151, isPrimary: false });
    canvas.dispatchEvent(down2);
    assert.deepEqual(gesture.trackedIds, [1, 2], 'ingress admits secondary into tracking');

    // 4. Drain frame while secondary finger is STILL HELD (no UP2)
    frame.finish(token);
    await settle();

    // On replay, secondary DOWN was routed while [1, 2] is tracked
    assert.deepEqual(gesture.trackedIds, [1, 2], 'both contacts remain tracked in gesture gate');

    // Step minigame clock and assert actual guest delivery (cell 1 selected and heating)
    clock += 55;
    ctl.step();
    const snapMid = session.snapshot();
    assert.equal(snapMid.selected, 1, 'secondary touch delivered to guest: switches selection to cell 1');
    assert.equal(snapMid.holding?.index, 1, 'secondary cell 1 is actively held');
    // Approved ROP1-B43 (S13-V01): cell 1 heats independently from 0ms, not inheriting cell 0 heat
    assert.equal(snapMid.heat[1], 0);

    // 5. Release both fingers on a forward clock. The normalized stamp is
    // clock - 100055 (one uncharged 55ms sample), so 101055 -> 1000 and
    // 101555 -> 1500. A jump back to 100500 used to read 445.
    // Approved ROP1-B326 (S24-01): MainFrame_setTouchReleaseTime 0x4e0c8 carries no finger but MiniGame_KeyPressed 0x54010..0x5401c latches so a second press never takes ownership; a lift by a finger that did not start the hold does not END the hold nor stamp. The secondary UP at 1000 is ignored, the owning primary UP at 1500 ends the transferred hold and stamps.
    clock = 101055;
    const up2 = new SyntheticPointerEvent('pointerup', { pointerId: 2, clientX: 150, clientY: 151, button: 0, buttons: 0, isPrimary: false });
    canvas.dispatchEvent(up2);
    assert.deepEqual(gesture.trackedIds, [1]);
    assert.equal(session.snapshot().holding?.index, 1, 'Approved ROP1-B326 (S24-01): secondary lift by non-owner does not end the transferred hold');
    assert.equal(session.snapshot().releasedAt[1], null, 'Approved ROP1-B326 (S24-01): secondary lift by non-owner does not stamp releasedAt');

    clock = 101555;
    const up1 = new SyntheticPointerEvent('pointerup', { pointerId: 1, clientX: 90, clientY: 151, button: 0, buttons: 0, isPrimary: true });
    canvas.dispatchEvent(up1);
    assert.deepEqual(gesture.trackedIds, [], 'final map cleans up completely to []');
    assert.equal(session.snapshot().holding, null, 'Approved ROP1-B326 (S24-01): owning lift ends the transferred hold');
    // Approved ROP1-B43 (S13-V01): region 0 is released when hold transfers to region 1.
    assert.equal(session.snapshot().releasedAt[0], 495, 'region 0 was stamped on release transfer');
    assert.equal(session.snapshot().releasedAt[1], 1500, 'Approved ROP1-B326 (S24-01): owning lift stamps at owner time 1500, not secondary 1000');
  }
});

// EventMgr_tickEvent 0x395d8..0x395f0 / LoadFrame_Process 0x4d7ec..0x4d69c:
// keep retiring room canvas visible during synchronous resource work;
// publish nothing until the first completely composed MiniGame frame.
test('S21-R4-01: retiring canvas stays visible during mini loader8 work and presents atomically on first paint', async t => {
  const h = await miniHost(t);
  const canvasNode = { hidden: false };
  const panelNode = h.container;
  panelNode.hidden = true;
  let presented = false;
  h.c.canvas = canvasNode;
  h.c.panelMinigame = panelNode;
  h.c.presentMini = env => {
    presented = true;
    env.gameCanvas.hidden = true;
    return { token: true };
  };
  const loading = h.c.mountMinigame(2);
  assert.equal(typeof loading?.then, 'function');
  // While assets are pending, room canvas stays visible; minigame panel stays hidden
  assert.equal(panelNode.hidden, true);
  assert.equal(canvasNode.hidden, false);
  assert.equal(presented, false);
  assert.equal(h.c.mg.presentation, undefined);
  // Release assets and settle first paint
  await h.release();
  await loading;
  await settle();
  // Atomically presented on completed first paint
  assert.equal(panelNode.hidden, false);
  assert.equal(canvasNode.hidden, true);
  assert.equal(presented, true);
  assert.ok(h.c.mg.presentation);
});

// Native ID0/2 initial-popup branches 0x5505c..0x55080 call drawTimer(1)
// in the first Render; 0x3d60c..0x3d6c8 expires at elapsed>=limit and
// calls GameOver_OnMsgOpen(0) at 0x3ded0. ARM execution confirms limit-1
// does not expire, limit and limit+1 do, and unarmed limit0 is silent.
// Shipped map17 functions 14/26/27 start 10/5/5-minute gas timers; function 7
// enters ID0. While hidden, the first completed timer receipt is buffered;
// at firstPaint presentation and surface retention commit atomically, and
// the first completed host callback enters GameOver0 and clears the timer.
for (const id of [0, 2]) {
  test(`S21-R4-01: cold ID${id} armed-zero countdown buffers while hidden and commits GameOver0 on first paint`, async t => {
    const h = await miniHost(t, id);
    const log = [];
    const strip = { width: 107, height: 11 };
    const origAssets = h.c.minigameAssets();
    origAssets.timerStrip = () => strip;
    origAssets.timerStripReady = Promise.resolve(strip);
    h.c.minigameTimerStrip = () => strip;

    const canvasNode = { width: 240, height: 400, hidden: false };
    const panelNode = h.container;
    panelNode.hidden = true;
    const mainBytes = new Uint8ClampedArray(240 * 400 * 4);
    const mainCtx = {
      getImageData: (_x, _y, w, hDim) => ({ width: w, height: hDim, data: new Uint8ClampedArray(mainBytes) }),
      putImageData: data => { log.push('main:copy'); mainBytes.set(data.data); },
    };
    h.c.canvas = canvasNode;
    h.c.panelMinigame = panelNode;
    h.c.renderer = { ctx: mainCtx, invalidate: () => log.push('renderer:invalidate'), present: () => log.push('renderer:present') };

    const session = {
      gamePack: { id: 1 },
      wait: 'minigame',
      pendingRequest: { type: 'minigame', id },
      snapshot: () => ({ wait: session.wait, pendingRequest: session.pendingRequest }),
      resolveMinigame(result) {
        log.push(`core:${result.outcome}`);
        session.wait = result.outcome === 'timeout' ? 'gameover' : 'idle';
        session.pendingRequest = { id: 0 };
      },
      game: { timer: { running: false } },
    };
    h.c.session = session;

    vm.runInContext(hostFunctions([
      'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint',
      'handleMiniTimerPaint', 'onMiniExit', 'destroyMinigame', 'stopTimer',
    ]), h.c);

    h.c.halt = false;
    h.c.screen = 'game';
    h.c.restoreMini = () => { log.push('mini:restore'); };
    h.c.consumeEntryEffects = () => {};
    h.c.renderGame = () => log.push('room:render');
    h.c.paintOwner = { busy: () => false };
    h.c.GAME_PACK = { id: 1 };
    h.c.timerRun = { running: true, minutes: 5, remainingMs: 0, endsAt: 1000 };
    h.c.timerRemainingMs = () => h.c.timerRun.remainingMs ?? 0;
    h.c.stopTimer = () => { h.c.timerRun.running = false; h.c.timerRun.minutes = 0; log.push('timer:stop'); };

    let presented = false;
    h.c.presentMini = env => {
      presented = true;
      env.gameCanvas.hidden = true;
      return { token: true };
    };

    const loading = h.c.mountMinigame(id);
    assert.equal(typeof loading?.then, 'function');

    // While assets are pending, room canvas stays visible; minigame panel stays hidden
    assert.equal(panelNode.hidden, true);
    assert.equal(canvasNode.hidden, false);
    assert.equal(presented, false);

    // Release assets and settle first paint
    await h.release();
    await loading;
    await settle();

    // The first completed host callback enters GameOver0 and clears the timer
    assert.equal(session.wait, 'gameover');
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.timerRun.minutes, 0);
    assert.equal(log.includes('main:copy'), true);
    assert.equal(log.includes('core:timeout'), true);
    assert.equal(log.includes('timer:stop'), true);

    // Canvas identity and complete surface bytes (native MiniGame_Render 0x5505c..0x55080 -> GameFrame_drawTimer 0x3d60c..0x3d6c8):
    // For ID0, the detached frame stays at default 300x150, while the owned wall stage is 240x400
    // and its complete pixel raster is copied to the main canvas.
    if (id === 0) {
      const detachedFrame = h.canvases.find(c => c.className === 'mg-frame');
      const wallCanvas = h.canvases.find(c => c.className === 'mg-wall');
      assert.ok(detachedFrame, 'detached mg-frame must exist');
      assert.ok(wallCanvas, 'owned mg-wall canvas must exist');
      assert.equal(detachedFrame.width, 300);
      assert.equal(detachedFrame.height, 150);
      assert.equal(wallCanvas.width, 240);
      assert.equal(wallCanvas.height, 400);
    }
    assert.equal(mainBytes.length, 240 * 400 * 4);
    assert.ok(mainBytes.every(b => b === (id === 0 ? 0x77 : 0x88)),
      'main canvas must retain the complete 240x400 family raster bytes');
  });
}

test('S21-R4-01: cold ID0 unarmed zero countdown is silent and enters minigame without timeout', async t => {
  const h = await miniHost(t, 0);
  const log = [];
  const strip = { width: 107, height: 11 };
  const origAssets = h.c.minigameAssets();
  origAssets.timerStrip = () => strip;
  origAssets.timerStripReady = Promise.resolve(strip);
  h.c.minigameTimerStrip = () => strip;

  const canvasNode = { width: 240, height: 400, hidden: false };
  const panelNode = h.container;
  panelNode.hidden = true;
  h.c.canvas = canvasNode;
  h.c.panelMinigame = panelNode;
  h.c.renderer = { ctx: { putImageData: () => {} }, invalidate: () => {}, present: () => {} };

  const session = {
    gamePack: { id: 1 },
    wait: 'minigame',
    pendingRequest: { type: 'minigame', id: 0 },
    snapshot: () => ({ wait: session.wait, pendingRequest: session.pendingRequest }),
    resolveMinigame(result) {
      log.push(`core:${result.outcome}`);
    },
    game: { timer: { running: false } },
  };
  h.c.session = session;

  vm.runInContext(hostFunctions([
    'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint',
    'handleMiniTimerPaint', 'onMiniExit', 'destroyMinigame', 'stopTimer',
  ]), h.c);

  h.c.halt = false;
  h.c.screen = 'game';
  h.c.restoreMini = () => {};
  h.c.consumeEntryEffects = () => {};
  h.c.renderGame = () => {};
  h.c.paintOwner = { busy: () => false };
  h.c.GAME_PACK = { id: 1 };
  h.c.timerRun = { running: false, minutes: 0, remainingMs: 0, endsAt: 0 };
  h.c.timerRemainingMs = () => 0;

  let presented = false;
  h.c.presentMini = env => {
    presented = true;
    env.gameCanvas.hidden = true;
    return { token: true };
  };

  const loading = h.c.mountMinigame(0);
  assert.equal(typeof loading?.then, 'function');

  await h.release();
  await loading;
  await settle();

  // Unarmed zero is silent: no timeout, wait remains minigame, presented is true
  assert.equal(session.wait, 'minigame');
  assert.equal(presented, true);
  assert.equal(log.includes('core:timeout'), false);
});

