// Real busy-frame transport + real gesture gate. No VM call: the defect is
// in the host touch FIFO around an app pause, and the target records the
// synthetic UP the guest owner receives.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary } from '../src/ui/gesture-gate.js';
import { miniHost } from './helpers/s21-mini-host.js';
import { settle } from './helpers/s07-host.js';
import { hostContext, fnSource } from './helpers/host-input-source.js';

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

function surface(frame) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN';
  owner.defaultView = { PointerEvent: InputEvent };
  const target = new EventTarget();
  target.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  const gesture = createGestureGate();
  installBusyFrameInput({ owner, frame, isGuestKey: () => true, pointerTarget: () => target, gesture });
  return { owner, target, gesture };
}

// DEX GameSurface.pauseGuestForActivity 0x3d1a4 calls cancelActiveTouches
// 0x3cad0 BEFORE activityPauseRequested=1 (0x3d1bc) and queueEvent(pause)
// (0x3d1ca). cancelActiveTouches 0x3cb1e queues touch20 (UP) per tracked id
// with its stored [x,y] (0x3cb0c..0x3cb1e), then clears the SparseArray
// (0x3cb2a). lambda$queueTouch$3 0x3cef8..0x3cf22 tests started/failed and
// guestPaused only, so the queued UP is delivered before the pause lambda
// even though activityPauseRequested is set. onTouchEvent 0x3c894..0x3c8b2
// rejects every later MotionEvent, including ACTION_CANCEL, so an OS cancel
// or lift arriving during the load cannot erase that queued UP.
for (const late of ['pointercancel', 'pointerup']) {
  test(`S21-V01: a late ${late} cannot erase the pause's queued ID1 touch UP`, () => {
    const frame = createBusyFrame(), { owner, target, gesture } = surface(frame);
    const seen = [];
    target.addEventListener('pointerdown', event => seen.push(['down', event.clientX, event.clientY]));
    target.addEventListener('pointerup', event => seen.push(['up', event.clientX, event.clientY,
      event.rop1UpOutcome]));
    const token = frame.begin();
    owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 3, button: 0, clientX: 50, clientY: 60,
      pointerType: 'touch', isPrimary: true }));
    assert.deepEqual(gesture.trackedIds, [3]);
    // App hide ingress while the guest callback is still running.
    frame.notify(true, () => seen.push(['hide']));
    const trackedAtIngress = gesture.trackedIds;
    // The OS lifts/cancels the finger after the pause request: onTouchEvent
    // rejects it before the action switch, so nothing may remove the release.
    owner.dispatchEvent(new InputEvent(late, { pointerId: 3, clientX: 50, clientY: 60,
      pointerType: 'touch', isPrimary: true }));
    assert.equal(frame.pauseRequested, true);
    frame.finish(token);
    // cancelActiveTouches queued the stored UP before Hide; the DOWN and its
    // release are delivered in FIFO order and the late lift adds nothing.
    assert.deepEqual(seen, [['down', 50, 60],
      ['up', 50, 60, { deliver: true, x: 50, y: 60 }], ['hide']]);
    assert.deepEqual(trackedAtIngress, [], 'cancelActiveTouches clears tracking at ingress');
    assert.deepEqual(gesture.contactIds, []);
  });
}

// Same pause gate: a new contact after activityPauseRequested is rejected by
// onTouchEvent before activeTouches/queueTouch, so it can never add a second
// release or disturb the one already queued by cancelActiveTouches.
test('S21-V01: a contact after the pause request is rejected before admission', () => {
  const frame = createBusyFrame(), { owner, target, gesture } = surface(frame);
  const seen = [];
  target.addEventListener('pointerup', event => seen.push(['up', event.clientX]));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 1, button: 0, clientX: 10, clientY: 20,
    pointerType: 'touch', isPrimary: true }));
  frame.notify(true, () => seen.push(['hide']));
  const late = new InputEvent('pointerdown', { pointerId: 2, button: 0, clientX: 30, clientY: 40,
    pointerType: 'touch', isPrimary: true, cancelable: true });
  owner.dispatchEvent(late);
  frame.finish(token);
  assert.deepEqual(seen, [['up', 10], ['hide']]);
  assert.equal(late.defaultPrevented, true);
  assert.deepEqual(gesture.trackedIds, [], 'no new activeTouches entry after the pause request');
  assert.deepEqual(gesture.contactIds, []);
});

// End-to-end ID1 shape: MiniGame_HideNotify 0x53b50 does not clear the raw
// key, so the release must arrive before the pause. Approved ROP1-B45
// (S14-05): KeyReleased 0x53f5c used to drop that instruction tap. The
// queued UP keeps it, and the first resumed Render acknowledges it.
test('S21-V01: ID1 resume acknowledges an instruction tap released before pause', async t => {
  const h = await miniHost(t, 1);
  const frame = createBusyFrame();
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  const token = frame.begin();
  const loading = h.c.mountMinigame(1);
  const ctl = h.c.mg.controller;
  loading.then(() => frame.finish(token));
  installBusyFrameInput({ owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => h.c.mg?.view?.currentCanvas?.() ?? h.container, gesture });
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame, isLive: () => true,
    point: event => ({ x: event.clientX, y: event.clientY }),
    release: entry => ctl.deliverTouchUp(entry.id),
  });
  const down = new InputEvent('pointerdown', { pointerId: 1, clientX: 90, clientY: 151,
    button: 0, buttons: 1, isPrimary: true, pointerType: 'touch' });
  globalThis.document.dispatchEvent(down);
  assert.deepEqual(gesture.trackedIds, [1]);
  // App hide while MiniGame_LoadRes is still in flight. The queued UP is an
  // unconsumed popup key-up, so the instruction OK stays for the resumed Render.
  frame.notify(true, () => {
    boundary.flush();
    ctl.setActive(false, { appNotification: true });
  });
  const cancel = new InputEvent('pointercancel', { pointerId: 1, clientX: 90, clientY: 151,
    button: 0, buttons: 0, isPrimary: true, pointerType: 'touch' });
  globalThis.document.dispatchEvent(cancel);
  await h.release(); await loading; await settle();
  const waiting = h.c.mg.session.snapshot();
  assert.equal(waiting.popup, 0);
  assert.equal(waiting.holding, null);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.deepEqual(waiting.decayDelay, [0, 0, 0, 0, 0, 0]);
  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

// Activity hide/show (not the removed host pause button) is the pack-1 pause.
// DEX pauseGuestForActivity 0x3d1a4 queues cancelActiveTouches 0x3cad0's
// UP(20)s first (0x3d1b4), then sets activityPauseRequested (0x3d1bc) and
// queues the pause lambda (0x3d1ca). The production visibility listener in
// src/app.js is that path: notify() flushes the queued UP before HideNotify.
function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const marker = "document.addEventListener('visibilitychange'";
  const at = appSource.indexOf(marker);
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('lifecycle block unbalanced');
}

async function pauseButtonHost(t) {
  const h = await miniHost(t, 1);
  const frame = createBusyFrame();
  const gesture = createGestureGate();
  h.c.pack1Gesture = gesture;
  const loading = h.c.mountMinigame(1);
  const ctl = h.c.mg.controller;
  await h.release(); await loading; await settle();
  const target = h.c.mg?.view?.currentCanvas?.() ?? h.container;
  installBusyFrameInput({ owner: globalThis.document, frame, isGuestKey: () => true,
    pointerTarget: () => target, gesture });
  const vis = [];
  const doc = {
    hidden: false,
    addEventListener(type, fn) {
      if (type === 'visibilitychange') vis.push(fn);
    },
  };
  const ctx = hostContext(1, {
    pack1FrameDelivery: frame, pack1Gesture: gesture, pack1HostBoundary: null, document: doc,
    screen: 'game', paused: false, halt: null, appHidden: false, mg: h.c.mg,
    session: h.c.mg.session, request: 1, lastTick: 0, lastPanelSig: null, lastSnap: { wait: 'minigame' },
    // ROP1-B66 (S18-02): onAppVisible arms the pack-1 frame deadline from gameTouchClock.
    gameTouchClock: () => 1000, gameTickMs: 55,
    resumeTimerAfterAppShow() {},
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    notify() {}, syncChrome() {}, pauseTimerForAppHide() {},
    ensureTrack() {}, desiredTrackKey: () => 'bgm:3', isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:3',
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm() {}, deferBgmToRender() { return {}; }, nativeBgmPrepareProgress: () => null },
    frameLoop: Object.assign(() => {}, { nativeTimer: null }),
  });
  vm.runInContext(fnSource('onAppHidden'), ctx);
  vm.runInContext(fnSource('onAppVisible'), ctx);
  vm.runInContext(lifecycleBlockSource(), ctx);
  const released = [];
  const boundary = installHostGestureBoundary({
    owner: globalThis.document, gesture, frame,
    isLive: () => ctx.pack1InputLive(),
    point: event => ({ x: event.clientX, y: event.clientY }),
    release: entry => { released.push(entry.id); ctl.deliverTouchUp(entry.id); },
  });
  const press = id => globalThis.document.dispatchEvent(new InputEvent('pointerdown', {
    pointerId: id, clientX: 90, clientY: 151, button: 0, buttons: 1, isPrimary: true,
    pointerType: 'touch' }));
  const fire = (hidden) => {
    doc.hidden = hidden;
    for (const fn of vis) fn();
    if (hidden) ctx.onAppHidden();
    else ctx.onAppVisible();
  };
  return { h, frame, gesture, ctl, ctx, boundary, released, press, fire };
}

test('S21-V01: Activity hide releases a busy ID1 touch before HideNotify', async t => {
  const s = await pauseButtonHost(t);
  const { h, frame, gesture, ctl, ctx, released, press } = s;
  // The guest's own callback is still painting when the player pauses: the
  // DOWN(19) is already in the GL queue and its OK hold is latched.
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });

  // Second busy callback: the pause now runs mid-frame (real click body).
  const busy = frame.begin();
  s.fire(true);
  assert.equal(ctx.paused, false, 'pack 1 has no host pause flag');
  assert.equal(frame.pauseRequested, true, 'Activity hide is requested');
  assert.deepEqual(gesture.trackedIds, [], 'cancelActiveTouches clears tracking at ingress');
  assert.equal(ctl.active, true, 'MiniGame_HideNotify waits for the delivered pause');
  frame.finish(busy);
  await settle();
  // The queued UP(20) is delivered before the pause lambda's HideNotify.
  // Approved ROP1-B45 (S14-05): that UP keeps the unconsumed instruction OK.
  assert.deepEqual(released, [1], 'the reserved pause release reaches the guest');
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.equal(h.c.mg.session.snapshot().holding, null);
  assert.equal(frame.guestPaused, true);
  assert.equal(ctl.active, false);

  // Ordinary input while paused is still rejected (no admitted marker).
  const before = released.length;
  press(2);
  globalThis.document.dispatchEvent(new InputEvent('pointerup', { pointerId: 2, clientX: 90,
    clientY: 151, button: 0, buttons: 0, isPrimary: true, pointerType: 'touch' }));
  s.boundary.flush();
  await settle();
  assert.deepEqual(released.slice(before), []);

  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

test('S21-V01: Activity hide releases a touch when no frame is pending', async t => {
  const s = await pauseButtonHost(t);
  const { h, frame, gesture, ctl, ctx, released, press } = s;
  // The press was delivered by the guest callback that has already finished;
  // the pause itself arrives while no callback is in flight.
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  s.fire(true);
  await settle();
  assert.deepEqual(released, [1]);
  assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
  assert.equal(ctl._pendingNativeKeyReleased, true);
  assert.equal(h.c.mg.session.snapshot().popup, 0);
  assert.equal(h.c.mg.session.snapshot().holding, null);
  assert.equal(frame.guestPaused, true);
  assert.equal(ctl.active, false);
  ctl.setActive(true, { appNotification: true });
  ctl.step();
  const acked = h.c.mg.session.snapshot();
  assert.equal(acked.popup, -1, 'the resumed Render acknowledges the retained instruction OK');
  assert.equal(acked.holding, null);
  assert.equal(acked.result, null);
  assert.equal(ctl._pendingNativeKey, null);
  assert.deepEqual(acked.releasedAt, [null, null, null, null, null, null]);
  assert.deepEqual(acked.heat, [0, 0, 0, 0, 0, 0]);
});

test('R6-S21-V01: hide then show during one busy callback preserves controller activation', async t => {
  const s = await pauseButtonHost(t);
  const { frame, gesture, ctl, ctx, press } = s;
  const token = frame.begin();
  press(1);
  assert.deepEqual(gesture.trackedIds, [1]);
  frame.finish(token);
  await settle();

  // Rapid hide then show during the same busy callback.
  const busy = frame.begin();
  s.fire(true);
  assert.equal(frame.pauseRequested, true);
  s.fire(false);
  assert.equal(ctx.paused, false);
  frame.finish(busy);
  await settle();
  frame.retry();
  await settle();
  assert.equal(ctx.paused, false);
  assert.equal(ctx.appHidden, false);
  assert.equal(frame.guestPaused, false);
  assert.equal(ctl.active, true, 'ID1 controller is active after delivered Show');
});
