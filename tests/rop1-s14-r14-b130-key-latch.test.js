/**
 * Approved ROP1-B130 (S14-01, round 14).
 * Native: MiniGame_KeyPressed 0x53ff0, MiniGame_KeyReleased 0x53f20, MiniGame_KeyProc 0x542ac.
 * APK:
 *   - MiniGame_KeyReleased 0x53f54..0x53f60 clears _iKeyCode=-9999 and _lMouseCTime=0
 *     for EVERY released key, regardless of which key was released.
 *   - MiniGame_KeyPressed 0x54010..0x54018 drops any key-down while _iKeyCode != -9999,
 *     so a latched ignored key swallows touch acknowledgement of popups (KeyPressed(-5) dropped).
 * Port improvement (Approved ROP1-B130):
 *   - A key release clears the latch only when the released key matches the latched key.
 *   - An unrelated key release does not cancel a held slate direction.
 *   - A latched key never swallows the touch acknowledgement of a popup.
 *   - A key press may take the latch when the latched key is no longer physically held.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { steamHitFromPoint } from '../src/minigames/steam.js';
import { wallHitFromPoint } from '../src/minigames/wall.js';

const key = (value, code = value) => ({ key: value, code });

function harness(id) {
  let time = 2000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session,
    controller,
    at(at) { time = 2000 + at; },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

test('Approved ROP1-B130 (S14-01): ID3 held slate direction continues through unrelated key release', () => {
  const h = harness(3);
  try {
    // Dismiss intro popup
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);

    const initialX = h.session.snapshot().positions[0].x; // 77
    assert.equal(initialX, 77);

    // Press and hold ArrowLeft
    h.controller.routeKeyEvent(key('ArrowLeft'));
    h.frame(); // moves left to 76
    h.frame(); // moves left to 75
    assert.equal(h.session.snapshot().positions[0].x, 75);

    // Tap and release an unrelated key ('*' or 'ArrowUp') while ArrowLeft is still held
    h.controller.routeKeyEvent(key('*', 'NumpadMultiply'));
    assert.equal(h.controller.routeKeyUp(key('*', 'NumpadMultiply')), true);

    // At base: releasing '*' clears the latch (_iKeyCode=-9999), stopping movement.
    // Under Approved ROP1-B130: releasing '*' does not clear the latch; held ArrowLeft continues moving.
    h.frame(); // moves to 74
    h.frame(); // moves to 73
    assert.equal(h.session.snapshot().positions[0].x, 73, 'slate continues moving after unrelated key release');

    // Only releasing the held ArrowLeft stops movement
    h.controller.routeKeyUp(key('ArrowLeft'));
    h.frame();
    assert.equal(h.session.snapshot().positions[0].x, 73, 'releasing the latched key stops movement');
  } finally {
    h.controller.destroy();
  }
});

for (const id of [0, 2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B130 (S14-01): ID${id} latched ignored key does not swallow popup touch acknowledgement`, () => {
    const h = harness(id);
    try {
      assert.equal(h.session.snapshot().popup, 0, 'starts with intro popup');

      // Press an ignored key on the popup (ArrowLeft)
      h.controller.routeKeyEvent(key('ArrowLeft'));
      h.frame();
      assert.equal(h.session.snapshot().popup, 0, 'ArrowLeft does not acknowledge popup');
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft', 'ArrowLeft is latched');

      // Touch the screen to acknowledge the popup
      if (id === 0) h.controller.queueNativeWallPoint({ x: 120, y: 150 });
      else if (id === 2) h.controller.queueNativePuzzlePoint({ x: 120, y: 150 });
      else if (id === 3) h.controller.queueNativeSlatePoint({ x: 120, y: 150 });
      else h.controller.queueNativeLockPoint({ x: 120, y: 150 });

      h.frame();
      // At base: KeyPressed(-5) from touch is dropped because _iKeyCode is ArrowLeft (popup stays 0).
      // Under Approved ROP1-B130: popup touch acknowledgement is never swallowed (popup becomes -1).
      assert.equal(h.session.snapshot().popup, -1, 'popup acknowledged despite latched key');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyProc 0x542f8..0x54310 and MiniGame_checkTouchPoint 0x53064..0x53094:
// a latched key drops KeyPressed(-5). Approved ROP1-B130 lets the Dry touch
// acknowledgement through on popups 0, 2 and 3. queueNativeDryerPoint is the
// production ID1 path (view.js onNativeDryerPoint -> steamHitFromPoint).
test('Approved ROP1-B130 (S14-01): ID1 Dry latched key does not swallow popup touch acknowledgement', () => {
  for (const popup of [0, 2, 3]) {
    let time = 2000, next = 0;
    const callbacks = new Map();
    const exits = [];
    const session = new MiniGameSession({ id: 1 });
    if (popup !== 0) session.openPopup(popup);
    const controller = createMiniGameController(session, {
      nativeDryerInput: true,
      now: () => time,
      onNativeDryerPoint: (point) => steamHitFromPoint(point.x, point.y),
      onExit(result) { exits.push(result); },
      scheduler: {
        requestFrame(fn) { callbacks.set(++next, fn); return next; },
        cancelFrame(token) { callbacks.delete(token); },
      },
    });
    try {
      assert.equal(session.snapshot().popup, popup);
      controller.routeKeyEvent(key('ArrowLeft'));
      const frame = () => {
        time += 55;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const fn of due) fn();
      };
      frame();
      assert.equal(session.snapshot().popup, popup, `ArrowLeft does not acknowledge popup ${popup}`);
      assert.equal(controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(controller.queueNativeDryerPoint({ x: 120, y: 150 }), true);
      frame();
      if (popup === 0) {
        assert.equal(session.snapshot().popup, -1, 'intro touch acknowledgement is not swallowed');
        assert.equal(exits.length, 0);
      } else {
        assert.equal(exits.length, 1);
        assert.equal(exits[0].outcome, popup === 2 ? 'success' : 'failure');
      }
    } finally {
      controller.destroy();
    }
  }
});

// MiniGame_KeyPressed 0x54010..0x5401c drops a press while the latch is occupied.
// Approved ROP1-B130 lets a press replace a key that was released before Render.
test('Approved ROP1-B130 (S14-01): a key released before Render can be replaced', () => {
  const wall = harness(0);
  const dry = (() => {
    let time = 2000, next = 0;
    const callbacks = new Map();
    const session = new MiniGameSession({ id: 1 });
    const controller = createMiniGameController(session, {
      nativeDryerInput: true,
      now: () => time,
      onNativeDryerPoint: (point) => steamHitFromPoint(point.x, point.y),
      onNativeWallPoint: (point) => wallHitFromPoint(point.x, point.y),
      scheduler: {
        requestFrame(fn) { callbacks.set(++next, fn); return next; },
        cancelFrame(token) { callbacks.delete(token); },
      },
    });
    return {
      session,
      controller,
      frame(dt = 55) {
        time += dt;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const fn of due) fn();
      },
    };
  })();
  try {
    for (const h of [wall, dry]) {
      h.controller.routeKeyEvent(key('ArrowLeft'));
      assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      assert.equal(h.controller._pendingNativeKeyReleased, true);
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.controller._pendingNativeKey?.key, 'Enter', 'released-before-Render Enter replaces ArrowLeft');
      h.frame();
      assert.equal(h.session.snapshot().popup, -1, `ID${h.session.id} replacement Enter acknowledges the intro`);
    }
  } finally {
    wall.controller.destroy();
    dry.controller.destroy();
  }
});
