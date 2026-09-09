import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const key = (value, code = value) => ({ key: value, code });

function harness(id) {
  let time = 2000, next = 0;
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
    frame(at) {
      time = 2000 + at;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

// APK MainActivity.toWipiKey code_item 0x3d634 maps only Android4,
// 7..23 and66; its default at pc0x0a returns0. dispatchKeyEvent
// code_item 0x3d574 pc0x15..0x19 skips queueKey for that zero mapping,
// for both DOWN and UP. These web keys have no phone-key equivalent.
const unmapped = [
  key('a', 'KeyA'), key('A', 'KeyA'), key('z', 'KeyZ'),
  key('Shift', 'ShiftLeft'), key('Control', 'ControlLeft'),
  key('Alt', 'AltLeft'), key('Meta', 'MetaLeft'), key('Tab'), key('F1'),
  key('Backspace'), key('+', 'NumpadAdd'), key('/', 'NumpadDivide'),
  key(''), null, undefined,
];

for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-08: ID${id} unmapped releases preserve an unconsumed instruction OK`, () => {
    const h = harness(id);
    try {
      h.frame(0);
      h.controller.routeKeyEvent(key('Enter'));
      for (const event of unmapped) {
        assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
      }
      h.frame(50);
      assert.equal(h.session.snapshot().popup, -1, 'the pending supported key still reaches KeyProc');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyProc 0x54b9c..0x54c9c retains the ID3 direction latch
// while its timestamp is positive; each Render can call Sla_Move0x52df8.
// MiniGame_KeyReleased 0x53f5c..0x53f60 clears that latch only after the
// host has delivered an actual mapped key release.
for (const event of unmapped.filter(Boolean)) {
  test(`S14-08: slate Up continues through unrelated ${JSON.stringify(event)} release`, () => {
    const h = harness(3);
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      assert.equal(h.session.snapshot().positions[0].y, 122);
      h.controller.routeKeyEvent(key('ArrowUp'));
      h.frame(50);
      assert.equal(h.session.snapshot().positions[0].y, 121);
      h.controller.routeKeyEvent(event);
      assert.equal(h.controller.routeKeyUp(event), false);
      h.frame(100);
      assert.equal(h.session.snapshot().positions[0].y, 120, 'held Up survives the unmapped UP');
      h.controller.routeKeyUp(key('ArrowUp'));
      h.frame(150);
      assert.equal(h.session.snapshot().positions[0].y, 120, 'mapped UP really releases the hold');
    } finally {
      h.controller.destroy();
    }
  });
}

// KeyReleased 0x53f5c..0x53f60 does not compare against the held key.
// Approved ROP1-B45 keeps an unconsumed key through any mapped release;
// Render applies it once. A consumed ID3 direction clears on that release.
// Focus/composition/modifier guards are key-DOWN guards; changing focus
// must not turn the physical release of a supported key into a lost UP.
const mapped = [
  key('Enter'), key(' '), key('Spacebar'), key('', 'Space'), key('', 'Enter'),
  key('Escape'), ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(value => key(value)),
  ...Array.from({ length: 10 }, (_, i) => key(String(i), `Digit${i}`)),
  key('', 'Numpad0'), key('', 'Numpad5'), key('', 'Numpad8'),
  key('*'), key('#'), key('', 'NumpadMultiply'), key('', 'NumpadSubtract'),
  { ...key('ArrowLeft'), target: { tagName: 'INPUT' }, ctrlKey: true, altKey: true,
    metaKey: true, isComposing: true },
];
for (const id of [2, 3, 4, 5, 6]) {
  test(`S14-05: ID${id} an unconsumed instruction OK survives every mapped release`, () => {
    for (const event of mapped) {
      const h = harness(id);
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(event), true, JSON.stringify(event));
        assert.equal(h.controller._pendingNativeKey?.key, 'Enter');
        h.frame(50);
        assert.equal(h.session.snapshot().popup, -1);
      } finally {
        h.controller.destroy();
      }
    }
  });
}

test('S14-05: ID3 held ArrowLeft stays pending after Render until a mapped keyup', () => {
  const h = harness(3);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    h.frame(0);
    h.controller.routeKeyUp(key('Enter'));
    assert.equal(h.session.snapshot().popup, -1);
    h.controller.routeKeyEvent(key('ArrowLeft'));
    h.frame(50);
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
    assert.equal(h.controller._nativeKeyConsumed, true);
    assert.equal(h.controller._nativeSlateKeyHeld, true);
    assert.equal(h.controller.routeKeyUp(key('ArrowRight')), true);
    // Approved ROP1-B130 (S14-01, round 14): an unrelated key release leaves the held slate direction intact.
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
    assert.equal(h.controller._nativeSlateKeyHeld, true);
    assert.equal(h.controller.routeKeyUp(key('ArrowLeft')), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.controller._nativeSlateKeyHeld, false);
  } finally {
    h.controller.destroy();
  }
});
