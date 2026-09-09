// Synthetic controller/session regressions for the saved ID1 mixed-input
// callback mismatch. They do not replace the actual APK/app replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { createMiniExitDom } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
const enter = { key: 'Enter', code: 'Enter', repeat: false };
function fixture({ native = true, popup = false } = {}) {
  const session = new MiniGameSession({ id: 1 });
  if (!popup) session.dispatch({ type: 'confirm' });
  let time = 100105, serial = 0;
  const paints = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: native, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
    onPaint: (snapshot, options) => paints.push({ snapshot, options }),
  });
  return { session, controller, paints,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

test('Pack1 right key callback reserves selection until the next scheduled Render', () => {
  const h = fixture(), before = h.session.snapshot(), paints = h.paints.length;
  h.controller.routeKeyEvent(key(6));
  assert.deepEqual(h.session.snapshot(), before, 'native key54 callback leaves selected=0 and all dry data unchanged');
  assert.equal(h.paints.length, paints, 'callback must not draw');
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
});

test('the first direction owns the key slot when an opposed key arrives before Render', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyEvent(key(4));
  h.frame();
  assert.equal(h.session.selected, 1, 'original latch54 rejects later52, then applies right once');
  h.frame();
  assert.equal(h.session.selected, 1, 'non-OK direction is cleared after its Render');
});

test('a different key release leaves a reserved direction for the next Render', () => {
  // Approved ROP1-B97 (S13-02): MiniGame_KeyReleased 0x53f5c used to drop
  // key 6 when key 4 went up. Only the latched key's own UP clears it.
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyUp(key(4));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0], 'a mismatched release does not stamp OK grace');
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyUp(key(6));
  // Approved ROP1-B224 (S13-01): MiniGame_KeyReleased 0x53f60 cleared the
  // APK latch, but the improved port keeps this unconsumed active Dry move
  // until the next Render instead of dropping it before Render.
  assert.equal(h.controller._pendingNativeKey?.key, '6');
  assert.equal(h.controller._pendingNativeKeyReleased, true);
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.equal(h.controller._pendingNativeKey, null, 'the Render consumed the released move');
});

test('a later opposite direction gets its own following Render, not the callback', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6)); h.frame(); h.controller.routeKeyUp(key(6));
  assert.equal(h.session.selected, 1);
  h.controller.routeKeyEvent(key(4));
  assert.equal(h.session.selected, 1);
  h.frame();
  assert.equal(h.session.selected, 0);
});

test('pointer cell selection is immediate but cannot replace a pending first direction', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.press(2); // Native point119,175 immediately selects cell2.
  assert.equal(h.session.selected, 2);
  h.controller.press(3); // Native point120,175 immediately selects cell3.
  assert.equal(h.session.selected, 3);
  assert.equal(h.session.holding, null, 'pointer-synthesized OK cannot bypass the direction latch');
  h.controller.routeKeyEvent(key(4));
  h.frame();
  assert.equal(h.session.selected, 3, 'first right clamps at cell3; opposed left must not win');
  assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
});

test('a clamped direction releases the slot, so a subsequent opposite direction can move', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(4)); h.frame();
  assert.equal(h.session.selected, 0);
  assert.equal(h.controller._pendingNativeKey, null);
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.selected, 1);
});

test('first direction prevents later OK from creating a hold before its scheduled consumption', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(6));
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.session.holding, null);
  h.frame();
  assert.equal(h.session.selected, 1);
  assert.equal(h.session.holding, null);
  h.controller.routeKeyEvent(key(5));
  assert.deepEqual(h.session.holding, { index: 1, startMs: 55 });
});

test('an unused active phone digit occupies the first slot then is consumed by default KeyProc', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(0)); h.controller.routeKeyEvent(key(6));
  assert.equal(h.controller._pendingNativeKey.key, '0');
  h.frame();
  assert.equal(h.session.selected, 0);
  assert.equal(h.controller._pendingNativeKey, null);
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.selected, 1);
});

test('first OK retains its original callback clock while rejecting a later direction', () => {
  const h = fixture();
  h.controller.routeKeyEvent(key(5));
  h.controller.routeKeyEvent(key(6));
  h.frame();
  assert.equal(h.session.selected, 0);
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.equal(h.controller._pendingNativeKey.key, '5');
  h.controller.routeKeyUp(key(6));
  assert.equal(h.controller._pendingNativeKey.key, '5');
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
  h.controller.routeKeyUp(enter);
  assert.equal(h.controller._pendingNativeKey.key, '5');
  assert.deepEqual(h.session.holding, { index: 0, startMs: 0 });
  assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
  h.controller.routeKeyUp(key(5));
  assert.equal(h.controller._pendingNativeKey, null);
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[0], h.controller.nowMs);
  assert.equal(h.session.decayDelay[0], 3000);
});

test('heat-earned success clears held OK before the following popup Render', () => {
  const h = fixture();
  for (const index of [0, 1, 2]) {
    h.controller.press(index); h.frame(1500); h.controller.release();
  }
  h.controller.press(5); h.frame(1500);
  assert.equal(h.session.popup, -1, 'success uses the previous painted stage bytes');
  h.frame();
  assert.equal(h.session.popup, 2);
  assert.equal(h.session.holding, null);
  assert.equal(h.controller._pendingNativeKey, null, 'ID1 Process clears _iKeyCode after SetPop(2) at0x53ea4..0x53eb8');
  h.frame();
  assert.equal(h.controller.finished, false, 'held OK must not automatically acknowledge success next Render');
  h.controller.routeKeyEvent(key(5)); h.frame();
  assert.equal(h.controller.finished, true, 'a new post-success OK remains able to acknowledge');
});

for (const popup of [0, 2, 3]) test(`popup${popup} retains ignored direction until a real release`, () => {
  const h = fixture({ popup: true });
  if (popup !== 0) h.session.openPopup(popup); // Explicit synthetic popup fixture.
  h.controller.routeKeyEvent(key(6)); h.frame();
  assert.equal(h.session.popup, popup);
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyUp(key(4));
  assert.equal(h.controller._pendingNativeKey.key, '6');
  h.controller.routeKeyUp(key(6));
  assert.equal(h.controller._pendingNativeKey, null);
});

test('the instruction OK still waits for scheduled Render before opening the dryer', () => {
  const h = fixture({ popup: true });
  h.controller.routeKeyEvent(key(5));
  assert.equal(h.session.popup, 0);
  h.frame();
  assert.equal(h.session.popup, -1);
});

test('legacy dryer callers keep their existing immediate direction behavior', () => {
  const h = fixture({ native: false });
  h.controller.routeKeyEvent(key(6)); assert.equal(h.session.selected, 1);
  h.controller.routeKeyEvent(key(4)); assert.equal(h.session.selected, 0);
});

const root = resolve(import.meta.dirname, '..');
for (const releaseBeforeRender of [true, false]) test(`native intro canvas ${releaseBeforeRender ? 'released tap' : 'held DOWN'} acknowledges at the next Render`, () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const s = mounted.session, ctl = mounted.controller;
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const before = s.snapshot(), phase = ctl.nowMs;
    let paints = 0;
    const paint = ctl._paint.bind(ctl);
    ctl._paint = (...args) => { paints++; return paint(...args); };
    pointer('pointerdown');
    assert.equal(s.popup, 0, 'DOWN only reserves the shared native OK key');
    assert.notEqual(ctl._pendingNativeKey, null);
    assert.equal(ctl.nowMs, phase);
    assert.equal(paints, 0, 'the callback must not paint');
    if (releaseBeforeRender) {
      pointer('pointerup');
      // Approved ROP1-B45 (S14-05): KeyReleased 0x53f5c used to drop this tap.
      assert.notEqual(ctl._pendingNativeKey, null, 'unconsumed popup OK survives the UP');
      assert.equal(ctl._pendingNativeKeyReleased, true);
    }
    assert.equal(s.popup, 0);
    assert.equal(paints, 0, 'UP must not paint or acknowledge the popup');
    assert.deepEqual(s.heat, before.heat);
    assert.deepEqual(s.stages, before.stages);
    time += 55; ctl.step();
    assert.equal(s.popup, -1);
    assert.equal(ctl._pendingNativeKey, null);
    if (!releaseBeforeRender) pointer('pointerup');
    time += 55; ctl.step();
    assert.equal(s.popup, -1, 'ACK must not repeat as active input');
    assert.deepEqual(s.heat, before.heat);
    assert.equal(s.holding, null);
    assert.deepEqual(s.releasedAt, [null, null, null, null, null, null]);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    assert.equal(s.peekResult(), null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('legacy intro canvas DOWN still acknowledges immediately', () => {
  const env = createMiniExitDom(root);
  let mounted;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: false,
      now: () => 100050, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown');
    assert.equal(mounted.session.popup, -1);
    pointer('pointerup');
    assert.equal(mounted.session.popup, -1);
    assert.equal(mounted.session.holding, null);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`actual mounted ${cellButton ? 'cell' : 'canvas'} pointer release does not stamp grace when no cell was held`, async () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const s = mounted.session, ctl = mounted.controller;
    const frame = () => { time += 55; ctl.step(); };
    const dispatchKey = (digit, type) => container.children[0].dispatchEvent({
      type, ...key(digit), bubbles: true, preventDefault() {}, stopPropagation() {} });
    dispatchKey(5, 'keydown'); frame(); dispatchKey(5, 'keyup');
    dispatchKey(6, 'keydown');
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    assert.ok(target);
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown');
    assert.equal(s.selected, 3);
    assert.equal(s.holding, null);
    frame(); dispatchKey(4, 'keyup'); frame();
    const before = s.snapshot();
    pointer('pointerup');
    assert.equal(s.decayDelay[3], 0);
    assert.equal(s.releasedAt[3], null);
    assert.equal(s.holding, null);
    assert.deepEqual(s.heat, before.heat, 'pointer callback does not service heat');
    assert.deepEqual(s.stages, before.stages, 'pointer callback does not acknowledge another Render');
  } finally { mounted?.destroy(); env.restore(); }
});

test('legacy pointerup after a cancelled hold remains a no-op on both mounted targets', () => {
  for (const cellButton of [false, true]) {
    const env = createMiniExitDom(root);
    let mounted;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput: false,
        now: () => 100050, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      mounted.controller.confirm();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); mounted.controller.cancelPress();
      const before = mounted.session.snapshot();
      pointer('pointerup');
      assert.deepEqual(mounted.session.snapshot(), before);
    } finally { mounted?.destroy(); env.restore(); }
  }
});

for (const [nativeDryerInput, cellButton] of [[true, true], [true, false], [false, true]]) {
  test(`${nativeDryerInput ? 'native' : 'legacy'} ${cellButton ? 'cell' : 'canvas'} pointerup samples the release clock once per admitted event`, () => {
    const env = createMiniExitDom(root);
    let mounted, clock = 100050;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput,
        now: () => clock++, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      const ctl = mounted.controller, s = mounted.session;
      ctl.confirm(); clock += 55; ctl.step();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); ctl.cancelPress();
      assert.equal(s.holding, null);
      const samples = [], release = ctl.release.bind(ctl);
      ctl.release = (...args) => {
        const result = release(...args);
        samples.push({ clock, releasedAt: s.releasedAt[3] });
        return result;
      };
      pointer('pointerup');
      assert.equal(samples.length, nativeDryerInput ? 1 : 0,
        `one bubbling event must not overwrite its first release stamp: ${JSON.stringify(samples)}`);
      if (nativeDryerInput) assert.equal(s.releasedAt[3], samples[0].releasedAt);
    } finally { mounted?.destroy(); env.restore(); }
  });
}

for (const cellButton of [false, true]) test(`native app-hide ${cellButton ? 'cell' : 'canvas'} gesture releases with its pause stamp; the hidden UP is dropped`, () => {
  // v6 pauseGuestForActivity flushes UP(20) per tracked touch before the pause
  // lambda, and drops touch UPs while the pause stands: the release carries
  // the pause stamp (grace on resume), and the later hidden lift delivers
  // nothing - it must not re-stamp.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    ctl.setActive(false, { appNotification: true });
    assert.equal(releases, 1, 'app-hide flushes exactly one pause release');
    const before = s.snapshot(), phase = ctl.nowMs;
    assert.equal(s.releasedAt[3], phase);
    assert.equal(s.decayDelay[3], 3000);
    assert.equal(s.holding, null);
    assert.equal(ctl._pendingNativeKey, null);
    time += 20; pointer('pointerup');
    assert.equal(releases, 1, 'the hidden UP is untracked after the flush and delivers nothing');
    assert.equal(s.releasedAt[3], phase, 'no re-stamp');
    assert.equal(ctl.nowMs, phase, 'UP samples the clock without running Process');
    assert.deepEqual(s.heat, before.heat);
    assert.deepEqual(s.stages, before.stages);
    time += 2915; ctl.setActive(true, { appNotification: true }); time += 55; ctl.step();
    // Approved ROP1-B379 (S18-01): the 2915ms hidden span consumes no grace, so only the 55ms visible span counts.
    assert.equal(s.heat[3], 550); assert.equal(s.decayDelay[3], 3000);
    // 2945ms more of VISIBLE time burns the 3000ms grace (the expiry pass subtracts nothing).
    time += 2945; ctl.step();
    assert.equal(s.heat[3], 550); assert.equal(s.decayDelay[3], 0);
    time += 55; ctl.step();
    assert.equal(s.heat[3], 495);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} cancel releases with grace exactly like a lift`, () => {
  // v6 cancelActiveTouches delivers UP(20) per tracked touch - identical to a
  // finger lift - so a tracked cancel must stamp and cool, never vanish.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const idle = s.snapshot();
    pointer('pointercancel');
    assert.deepEqual(s.snapshot(), idle, 'an untracked cancel delivers nothing');
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    pointer('pointercancel');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[3], ctl.nowMs);
    assert.equal(s.decayDelay[3], 3000);
    time += 3055; ctl.step(); time += 55; ctl.step();
    assert.equal(s.heat[3], 495, 'grace expires and the cell cools like after a lift');
  } finally { mounted?.destroy(); env.restore(); }
});

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} bare UP is dropped; a tracked UP stamps once`, () => {
  // v6 consumes untracked UPs without an event: a lift with no tracked finger
  // must not stamp, and a second lift must not re-stamp the first release.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = cellButton
      ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
      : mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    const idle = s.snapshot();
    pointer('pointerup');
    assert.deepEqual(s.snapshot(), idle, 'a bare UP delivers nothing');
    pointer('pointerdown'); time += 550; ctl.step();
    pointer('pointerup');
    const stamp = s.releasedAt[3];
    assert.notEqual(stamp, null, 'the tracked UP stamps');
    time += 500; pointer('pointerup');
    assert.equal(s.releasedAt[3], stamp, 'the second lift is untracked after the first and re-stamps nothing');
  } finally { mounted?.destroy(); env.restore(); }
});

for (const [nativeDryerInput, appNotification] of [[true, false], [false, true]]) {
  for (const cellButton of [false, true]) test(`${nativeDryerInput ? 'native ordinary pause' : 'legacy app Hide'} ${cellButton ? 'cell' : 'canvas'} UP grants no grace`, () => {
    const env = createMiniExitDom(root);
    let mounted, time = 100050;
    try {
      const container = new env.support.El('div');
      mounted = mountMiniGame(container, { id: 1, nativeDryerInput,
        now: () => time, scheduler: { requestFrame: () => 1, cancelFrame() {} } });
      const ctl = mounted.controller, s = mounted.session;
      ctl.confirm(); time += 55; ctl.step();
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
        pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
      pointer('pointerdown'); ctl.setActive(false, { appNotification });
      const before = s.snapshot(); time += 3300; pointer('pointerup');
      assert.deepEqual(s.snapshot(), before);
      assert.equal(s.holding, null);
      assert.equal(ctl._pendingNativeKey, null);
    } finally { mounted?.destroy(); env.restore(); }
  });
}

for (const cellButton of [false, true]) test(`native ${cellButton ? 'cell' : 'canvas'} third finger DOWN is dropped; two fingers keep their cells`, () => {
  // v6 onTouchEvent admits DOWN only while fewer than two ids are tracked
  // (mid 197 @0x3c878 pc 0x67-0x71): the third simultaneous DOWN delivers
  // nothing - no press, no selection move, no tracking.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const down = (pointerId, clientX, clientY, isPrimary, cell) => {
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[cell]
        : mounted.currentCanvas();
      assert.ok(target);
      target.dispatchEvent({ type: 'pointerdown', clientX, clientY, pointerId,
        isPrimary, bubbles: true, preventDefault() {}, stopPropagation() {} });
    };
    const up = (pointerId, clientX, clientY, isPrimary) => {
      const target = cellButton
        ? env.support.walk(container, e => (e.className ?? '').split(' ').includes('mg-hold'))[3]
        : mounted.currentCanvas();
      target.dispatchEvent({ type: 'pointerup', clientX, clientY, pointerId,
        isPrimary, bubbles: true, preventDefault() {}, stopPropagation() {} });
    };
    down(7, 90, 175, true, 2);
    assert.equal(s.selected, 2);
    down(8, 150, 175, false, 3);
    assert.equal(s.selected, 3);
    const before = s.snapshot();
    down(9, 90, 223, false, 4);
    assert.equal(s.selected, 3, 'the third DOWN must not move selection');
    assert.deepEqual(s.snapshot(), before, 'the third DOWN delivers nothing at all');
    up(9, 90, 223, false);
    assert.deepEqual(s.snapshot(), before, 'the untracked third UP is dropped');
    up(8, 150, 175, false);
    assert.equal(s.releasedAt[3], null, 'a latched second finger UP does not stamp (owner 7 remains)');
    assert.notEqual(s.holding, null, 'hold continues after second UP');
    up(7, 90, 175, true);
    assert.notEqual(s.releasedAt[3], null, 'the tracked owning UP stamps');
    assert.equal(s.holding, null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native stale primary DOWN flushes the tracked UP before re-pressing', () => {
  // v6 197@0x26-0x2b: a primary DOWN always flushes the stale gesture
  // first - the lost lift is synthesized (release with grace), then the
  // DOWN delivers a fresh press. DOWN, UP, DOWN - never press, press.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = (type, pointerId, isPrimary) => target.dispatchEvent({ type,
      clientX: 120, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown', 7, true); time += 550; ctl.step();
    assert.equal(s.holding.index, 3);
    assert.equal(s.heat[3], 550);
    pointer('pointerdown', 7, true);
    assert.notEqual(s.releasedAt[3], null, 'the stale finger is released first');
    assert.equal(s.decayDelay[3], 3000);
    assert.equal(s.holding.index, 3, 'then the DOWN re-presses');
    assert.equal(s.heat[3], 550, 'earned heat survives the flush plus re-press');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native background DOWN occupies a tracking slot; its UP delivers a release', () => {
  // MainFrame_setTouchPointTime 0x4e158..0x4e180 also reserves raw XY:
  // an outside positive-X DOWN blocks even the second admitted finger
  // until MiniGame_Render 0x54d90/0x5503c consumes the point.
  // v6 admission is independent of the guest hit test (197@0x67-0xa4
  // tracks before the guest sees the point): a DOWN that misses every
  // cell still occupies one of the two tracking slots, so a later third
  // DOWN is dropped. Approved ROP1-B42: that UP does not stamp cooldown
  // when no cell was held.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = (type, clientX, clientY, pointerId, isPrimary) => target.dispatchEvent({ type,
      clientX, clientY, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown', 10, 10, 7, true);
    assert.equal(s.holding, null, 'a background DOWN starts no hold');
    assert.equal(s.selected, 0, 'and moves no selection');
    pointer('pointerdown', 90, 175, 8, false);
    assert.equal(s.selected, 0, 'the pending background XY rejects the second DOWN');
    assert.equal(s.holding, null, 'a rejected DOWN cannot start heating');
    pointer('pointerdown', 150, 175, 9, false);
    assert.equal(s.selected, 0, 'the background DOWN occupies a slot: the third DOWN is dropped');
    pointer('pointerup', 10, 10, 7, true);
    assert.equal(s.holding, null, 'the background UP releases the single hold');
    assert.equal(s.releasedAt[0], null, 'no hold existed, so the UP does not stamp cooldown');
    assert.equal(s.decayDelay[0], 0);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0], 'no frame ran, so no heat accrued');
    // MainFrame_setTouchReleaseTime 0x4e120 consumes the stored point,
    // then 0x4e12c releases OK; it is another touch-consumption boundary.
    assert.equal(ctl._pendingNativeDryerPoint, null, 'delivered UP consumes raw XY');
    time += 55; ctl.step();
    assert.equal(ctl._pendingNativeDryerPoint, null, 'the following Render leaves no pending outside point');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native cancel with two tracked fingers releases each in ascending id order', () => {
  // v6 cancelActiveTouches (mid 181 @0x3cad0 pc 0x0c-0x22) emits UP(20)
  // per tracked id in ascending-id order: two fingers mean two releases,
  // never one collapsed release. (Order itself is pinned by the shared
  // gate unit tests; here the controller must deliver per-id multiplicity.)
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const down = (pointerId, clientX, isPrimary) => target.dispatchEvent({ type: 'pointerdown',
      clientX, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    down(9, 90, true); down(2, 150, false);
    time += 550; ctl.step();
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    target.dispatchEvent({ type: 'pointercancel', clientX: 200, clientY: 200,
      pointerId: 9, bubbles: true, preventDefault() {}, stopPropagation() {} });
    assert.equal(releases, 2, 'one release per tracked finger');
    assert.equal(s.holding, null);
    assert.notEqual(s.releasedAt[3], null);
    assert.equal(s.decayDelay[3], 3000);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native app-hide with two tracked fingers releases each before deactivating', () => {
  // v6 pauseGuestForActivity (mid 198 @0x3d1a4 pc 0x00) runs the same
  // per-id UP flush before queueing the pause: two tracked fingers mean
  // two releases, then the controller goes inactive.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const down = (pointerId, clientX, isPrimary) => target.dispatchEvent({ type: 'pointerdown',
      clientX, clientY: 175, pointerId, isPrimary, bubbles: true,
      preventDefault() {}, stopPropagation() {} });
    down(9, 90, true); down(2, 150, false);
    time += 550; ctl.step();
    let releases = 0;
    const release = ctl.release.bind(ctl);
    ctl.release = (...args) => { releases++; return release(...args); };
    ctl.setActive(false, { appNotification: true });
    assert.equal(releases, 2, 'one pause release per tracked finger');
    assert.equal(ctl.active, false);
    assert.equal(s.holding, null);
    assert.notEqual(s.releasedAt[3], null);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native app-hide releases a keyboard hold with its pause stamp; the hidden keyboard UP is dropped (Approved ROP1-B113)', () => {
  // Approved ROP1-B113 (S05-01, round 10): Hide terminates a live ID1 keyboard
  // hold at the hide clock sample before v6 lambda$queueKey (mid 188 @0x3cea8
  // pc 0x00-0x10) drops hidden key DOWN/UP, so a release lost while hidden
  // cannot keep heating after Show.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const frame = () => { time += 55; ctl.step(); };
    const dispatchKey = (digit, type) => container.children[0].dispatchEvent({
      type, ...key(digit), bubbles: true, preventDefault() {}, stopPropagation() {} });
    dispatchKey(5, 'keydown'); frame();
    assert.deepEqual(s.holding, { index: 0, startMs: 55 });
    ctl.setActive(false, { appNotification: true });
    assert.equal(s.holding, null, 'Hide releases the keyboard hold');
    assert.equal(s.releasedAt[0], 110, 'at the hide clock sample');
    assert.deepEqual(s.decayDelay, [3000, 0, 0, 0, 0, 0]);
    assert.equal(ctl.routeKeyEvent(key(6)).handled, false, 'hidden key DOWN is dropped too');
    time += 5000;
    dispatchKey(5, 'keyup');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 110, 'dropped hidden UP does not re-stamp');
    ctl.setActive(true, { appNotification: true }); frame();
    assert.equal(s.heat[0], 0, 'hidden span does not heat after Show');
    dispatchKey(5, 'keyup');
    assert.equal(s.holding, null);
    assert.equal(s.releasedAt[0], 110, 'post-show UP with no hold preserves the Hide stamp');
    assert.equal(s.decayDelay[0], 3000);
  } finally { mounted?.destroy(); env.restore(); }
});

test('native view-size change flushes the tracked UP and clears tracking', () => {
  // v6 GameSurface.onSizeChanged (mid 194 @0x3d070) unconditionally runs
  // cancelActiveTouches after the size callback: when the actual host
  // view size changes, every tracked finger is released with grace and
  // the gesture is cleared, so the hold cannot keep heating and a later
  // lift delivers nothing.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.equal(s.heat[3], 550);
    ctl.noteViewSize(240, 400);
    assert.deepEqual(s.holding, { index: 3, startMs: 55 }, 'the first size freezes the buffer without flushing');
    ctl.noteViewSize(320, 533);
    assert.equal(s.holding, null, 'an actual size change releases the hold');
    assert.notEqual(s.releasedAt[3], null);
    assert.equal(s.decayDelay[3], 3000);
    ctl.noteViewSize(320, 533);
    const stamp = s.releasedAt[3];
    time += 550; ctl.step();
    assert.equal(s.heat[3], 550, 'the released cell cannot keep heating');
    pointer('pointerup');
    assert.equal(s.releasedAt[3], stamp, 'the later lift is untracked after the flush');
  } finally { mounted?.destroy(); env.restore(); }
});

test('native visible window blur keeps the hold and stays active', () => {
  // v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
  // returns on focus loss without any guest event: a blur that leaves
  // the document visible must not synthesize a release or pause.
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} } });
    const ctl = mounted.controller, s = mounted.session;
    ctl.confirm(); time += 55; ctl.step();
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 120, clientY: 175,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); time += 550; ctl.step();
    assert.deepEqual(s.holding, { index: 3, startMs: 55 });
    env.dom.document.hidden = false;
    env.dom.window.emit('blur', {});
    assert.equal(ctl.active, true, 'a visible blur pauses nothing');
    assert.deepEqual(s.holding, { index: 3, startMs: 55 }, 'and releases nothing');
    assert.equal(s.releasedAt[3], null);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
  } finally { mounted?.destroy(); env.restore(); }
});

for (const popup of [0, 2, 3]) test(`native popup${popup} hidden pointer UP keeps the unconsumed ACK for the resumed Render`, () => {
  const env = createMiniExitDom(root);
  let mounted, time = 100050, serial = 0;
  const exits = [];
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true,
      now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
      onExit: result => exits.push(result) });
    const ctl = mounted.controller, s = mounted.session;
    if (popup !== 0) { s.openPopup(popup); ctl.sync(); }
    const target = mounted.currentCanvas();
    const pointer = type => target.dispatchEvent({ type, clientX: 90, clientY: 151,
      pointerId: 7, bubbles: true, preventDefault() {}, stopPropagation() {} });
    pointer('pointerdown'); ctl.setActive(false, { appNotification: true });
    pointer('pointerup');
    // Approved ROP1-B45 (S14-05): the synthesized hide UP is still a key-up
    // of an unconsumed popup key, so the resumed Render acknowledges it.
    assert.notEqual(ctl._pendingNativeKey, null, 'hidden UP keeps the unconsumed popup ACK');
    assert.equal(ctl._pendingNativeKeyReleased, true);
    assert.equal(s.popup, popup); assert.equal(s.holding, null); assert.equal(exits.length, 0);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    time += 3300; ctl.setActive(true, { appNotification: true }); time += 55; ctl.step();
    assert.equal(s.holding, null);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0]);
    if (popup === 0) {
      assert.equal(s.popup, -1);
      assert.equal(exits.length, 0);
      assert.equal(ctl._pendingNativeKey, null);
      assert.deepEqual(s.releasedAt, [null, null, null, null, null, null]);
      time += 55; ctl.step();
      assert.equal(s.popup, -1);
      assert.equal(s.holding, null);
    } else {
      assert.equal(ctl.finished, true);
      assert.equal(exits.length, 1);
      assert.equal(exits[0].outcome, popup === 2 ? 'success' : 'failure');
      const before = s.snapshot(); pointer('pointerup');
      assert.deepEqual(s.snapshot(), before, 'retired controller rejects late pointer UP');
      assert.equal(exits.length, 1);
    }
  } finally { mounted?.destroy(); env.restore(); }
});
