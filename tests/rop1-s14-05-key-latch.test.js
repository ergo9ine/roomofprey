/**
 * Approved ROP1-B45 (S14-05).
 * GameFrame_IsDirectionKey 0x3c43c returns 1 for ASCII 0x32/0x34/0x36/0x38
 * ('2','4','6','8') as well as direction codes. ID3 KeyProc 0x54474 sends
 * those to Sla_Move, and 0x54b9c keeps moving while the key is held.
 * An ignored popup key whose key-up already happened is dropped at the
 * ignoring Render (MiniGame_KeyProc returns on the -9999 sentinel after
 * KeyReleased 0x53f5c). A key that is still down stays latched.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

function harness(id) {
  let time = 1000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session, controller,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

test('S14-05: ID3 digit 4 keeps moving while held, including the 3-step after 500ms', () => {
  const h = harness(3);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().positions[0].x, 77);
    h.controller.routeKeyEvent(key('4'));
    for (let i = 0; i < 14; i += 1) h.frame();
    // Press, then 14 frames of 55ms: nine 1-steps, then five 3-steps (77-9-15).
    assert.equal(h.session.snapshot().positions[0].x, 53);
    assert.equal(h.controller._pendingNativeKey?.key, '4');
    assert.equal(h.controller._nativeSlateKeyHeld, true);
  } finally {
    h.controller.destroy();
  }
});

function dryerHarness() {
  let time = 1000;
  const exits = [];
  const session = new MiniGameSession({ id: 1 });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onExit: (result) => exits.push(result),
  });
  return {
    session, controller, exits,
    frame(ms = 55) { time += ms; return controller.step(); },
  };
}

// MiniGame_KeyReleased 0x53f5c clears the shared latch and KeyProc 0x542d0
// returns before the popup. Approved ROP1-B45 keeps an unconsumed ID1
// instruction or result key for the next Render. Active heat still ends
// on the key-up callback and a popup ACK must not stamp a hold.
for (const ok of ['Enter', '5', ' ']) {
  test(`S14-05: ID1 instruction ${JSON.stringify(ok)} down/up before Render dismisses without a hold`, () => {
    const h = dryerHarness();
    const code = ok === '5' ? 'Digit5' : ok === ' ' ? 'Space' : 'Enter';
    try {
      h.controller.routeKeyEvent(key(ok, code));
      assert.equal(h.session.popup, 0);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller.routeKeyUp(key(ok, code)), true);
      assert.equal(h.session.popup, 0, 'key-up does not acknowledge by itself');
      // Space is the OK alias and is stored as Enter (normalizedNativeKey).
      assert.equal(h.controller._pendingNativeKey?.key, ok === '5' ? '5' : 'Enter');
      assert.equal(h.controller._pendingNativeKeyReleased, true);
      h.frame();
      assert.equal(h.session.popup, -1);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.deepEqual(h.session.heat, [0, 0, 0, 0, 0, 0]);
      assert.deepEqual(h.session.releasedAt, [null, null, null, null, null, null]);
      assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
      assert.equal(h.session.peekResult(), null);
      h.frame();
      assert.equal(h.session.popup, -1);
      assert.equal(h.session.holding, null);
    } finally {
      h.controller.destroy();
    }
  });
}

test('S14-05: ID1 released ignored popup key does not swallow the next OK', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('4', 'Digit4'));
    assert.equal(h.controller.routeKeyUp(key('4', 'Digit4')), true);
    h.frame();
    assert.equal(h.session.popup, 0);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.deepEqual(h.session.decayDelay, [0, 0, 0, 0, 0, 0]);
    h.controller.routeKeyEvent(key('Enter'));
    h.controller.routeKeyUp(key('Enter'));
    h.frame();
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, [null, null, null, null, null, null]);
  } finally {
    h.controller.destroy();
  }
});

test('S14-05: ID1 success popup Enter down/up before Render yields success without a new cooldown', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.popup, -1);
    for (const index of [0, 1, 2, 5]) {
      h.controller.press(index);
      for (let i = 0; i < 29; i += 1) h.frame();
      if (h.session.popup !== 2) h.controller.release({ keyRelease: true });
    }
    assert.equal(h.session.popup, 2);
    assert.equal(h.session.holding, null);
    assert.equal(h.controller._pendingNativeKey, null);
    const released = h.session.releasedAt.slice();
    h.controller.routeKeyEvent(key('Enter'));
    assert.equal(h.session.holding, null, 'the success ACK does not start a hold');
    assert.equal(h.controller.routeKeyUp(key('Enter')), true);
    assert.equal(h.controller.finished, false, 'key-up waits for Render');
    assert.equal(h.session.popup, 2);
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'success');
    assert.equal(h.exits[0].successFlag, 105);
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, released);
  } finally {
    h.controller.destroy();
  }
});

test('S14-05: ID1 active OK still cools on key-up without waiting for Render', () => {
  const h = dryerHarness();
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    h.controller.routeKeyEvent(key('5', 'Digit5'));
    assert.equal(h.session.holding?.index, 0);
    for (let i = 0; i < 12; i += 1) h.frame();
    const heat = h.session.heat[0];
    assert.ok(heat > 400);
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), true);
    assert.equal(h.session.holding, null);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.releasedAt[0], h.controller.nowMs);
    assert.equal(h.session.decayDelay[0], 3000);
    assert.equal(h.session.heat[0], heat);
  } finally {
    h.controller.destroy();
  }
});

for (const [id, ignored] of [[0, 'ArrowLeft'], [2, '3'], [3, 'ArrowLeft'], [4, 'ArrowLeft']]) {
  test(`S14-05: ID${id} released ignored popup ${ignored} does not swallow the next OK`, () => {
    const h = harness(id);
    try {
      h.controller.routeKeyEvent(key(ignored));
      assert.equal(h.controller.routeKeyUp(key(ignored)), true);
      h.frame();
      assert.equal(h.session.snapshot().popup, 0);
      assert.equal(h.controller._pendingNativeKey, null);
      h.controller.routeKeyEvent(key('Enter'));
      h.frame();
      assert.equal(h.session.snapshot().popup, -1);
    } finally {
      h.controller.destroy();
    }
  });
}
