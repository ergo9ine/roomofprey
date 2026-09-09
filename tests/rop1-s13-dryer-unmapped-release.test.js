import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness({ intro = false, native = true } = {}) {
  let time = 100000;
  const session = new MiniGameSession({ id: 1 });
  if (!intro) session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeDryerInput: native, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return { session, controller, frame(at) { time = 100000 + at; controller.step(); } };
}

// S13-02: MainActivity.toWipiKey, DEX method249 code_item 0x3d634,
// returns 0 for Android keys outside 4, 7..23 and 66 (default pc0x0a).
// dispatchKeyEvent, method222 code_item 0x3d574 pc0x19 -> pc0x34,
// drops that 0 BEFORE getAction at pc0x20, so neither DOWN nor UP can
// reach MiniGame_KeyReleased 0x53f20 and clear the dryer hold/key latch.
// These tests use the production modules directly and need no APK/runtime.
const unmapped = [
  key('a', 'KeyA'), key('A', 'KeyA'), key('z', 'KeyZ'),
  key('Shift', 'ShiftLeft'), key('Control', 'ControlLeft'),
  key('Alt', 'AltLeft'), key('Meta', 'MetaLeft'), key('Tab'), key('F1'),
  key('Backspace'), key('+', 'NumpadAdd'), key('/', 'NumpadDivide'),
  key(''), null, undefined,
];

test('S13-02: unmapped UP preserves the dryer instruction OK until Render', () => {
  const h = harness({ intro: true });
  try {
    h.controller.routeKeyEvent(enter);
    const pending = h.controller._pendingNativeKey;
    const before = h.session.snapshot();
    for (const event of unmapped) {
      assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.deepEqual(h.session.snapshot(), before);
    }
    h.frame(50);
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.holding, null);
  } finally { h.controller.destroy(); }
});

for (const ok of [enter, key(' ', 'Space'), key('5', 'Digit5')]) {
  test(`S13-02: ${JSON.stringify(ok)} steam hold keeps heating through unmapped DOWN/UP`, () => {
    const h = harness();
    try {
      h.controller.routeKeyEvent(ok);
      h.frame(1000);
      assert.equal(h.session.heat[0], 1000);
      const before = h.session.snapshot(), pending = h.controller._pendingNativeKey;
      for (const event of unmapped) {
        if (event) assert.equal(h.controller.routeKeyEvent(event).handled, false);
        assert.equal(h.controller.routeKeyUp(event), false, JSON.stringify(event));
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.deepEqual(h.session.snapshot(), before);
      }
      h.frame(1100);
      assert.equal(h.session.heat[0], 1100, 'the original hold clock continues through the ignored UP');
      assert.equal(h.controller.routeKeyUp(ok), true);
      assert.equal(h.session.holding, null);
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.session.releasedAt[0], 1100);
      assert.equal(h.session.decayDelay[0], 3000, 'the later real OK release still grants grace');
    } finally { h.controller.destroy(); }
  });
}

test('S13-02: unmapped UP also preserves a pointer-started dryer hold', () => {
  const h = harness();
  try {
    h.controller.press(3);
    h.frame(1000);
    const before = h.session.snapshot(), pending = h.controller._pendingNativeKey;
    assert.equal(h.controller.routeKeyUp(key('a', 'KeyA')), false);
    assert.equal(h.controller._pendingNativeKey, pending);
    assert.deepEqual(h.session.snapshot(), before);
    h.frame(1100);
    assert.equal(h.session.heat[3], 1100);
    h.controller.release();
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[3], 1100);
    assert.equal(h.session.decayDelay[3], 3000);
  } finally { h.controller.destroy(); }
});

test('S13-02: unmapped UP leaves a pending dryer direction available to Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    const pending = h.controller._pendingNativeKey;
    assert.equal(h.controller.routeKeyUp(key('Tab')), false);
    assert.equal(h.controller._pendingNativeKey, pending);
    h.frame(50);
    assert.equal(h.session.selected, 1);
  } finally { h.controller.destroy(); }
});

// Approved ROP1-B97 (S13-02): MiniGame_KeyReleased 0x53f5c..0x53fd8 clears
// time/key for ANY delivered mapped UP before GameFrame_IsOkKey 0x3c47c
// (0x53f6c) gates the release stamp. MiniGame_KeyPressed 0x54010..0x5402c
// stores the raw code from MainFrame_KeyPressed 0x4d924: MainActivity.toWipiKey
// (DEX 0x3d634) maps Enter(66)/DPAD_CENTER(23) -> -5 (matching touch
// MainFrame_setTouchPointTime 0x4e200 / MainFrame_setTouchReleaseTime 0x4e124)
// and KEYCODE_5(12) -> 53, with no 53 -> -5 folding. The improved port ignores
// any release while a different native key owns _pendingNativeKey.
const nonOkMapped = [
  key('Escape'), ...['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(value => key(value)),
  ...[0, 1, 2, 3, 4, 6, 7, 8, 9].map(value => key(String(value), `Digit${value}`)),
  key('*'), key('#'), key('*', 'NumpadMultiply'), key('-', 'NumpadSubtract'),
  { ...key('ArrowLeft'), target: { tagName: 'INPUT' }, ctrlKey: true, altKey: true,
    metaKey: true, isComposing: true },
];

test('ROP1-B97 S13-02: a mapped non-OK UP leaves the latched OK hold heating', () => {
  for (const event of nonOkMapped) {
    const h = harness();
    try {
      h.controller.routeKeyEvent(enter);
      h.frame(1000);
      const pending = h.controller._pendingNativeKey;
      const holding = h.session.holding;
      assert.equal(h.controller.routeKeyUp(event), true, JSON.stringify(event));
      assert.equal(h.controller._pendingNativeKey, pending);
      assert.equal(h.session.holding, holding);
      assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
      assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
      h.frame(1100);
      assert.equal(h.session.heat[0], 1100, 'heating continues until the latched OK key itself goes up');
    } finally { h.controller.destroy(); }
  }
});

test('ROP1-B97 S13-02: same-code OK aliases release, while -5 (Enter/Space/touch) and 53 (phone 5) stay distinct', () => {
  const neg5Aliases = [enter, key(' ', 'Space')];
  const key53Aliases = [key('5', 'Digit5'), key('5', 'Numpad5')];

  for (const group of [neg5Aliases, key53Aliases]) {
    for (const down of group) {
      for (const up of group) {
        const h = harness();
        try {
          h.controller.routeKeyEvent(down);
          h.frame(1000);
          assert.equal(h.session.heat[0], 1000);
          assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} / ${JSON.stringify(up)}`);
          assert.equal(h.controller._pendingNativeKey, null);
          assert.equal(h.session.holding, null);
          assert.equal(h.session.releasedAt[0], 1000);
          assert.equal(h.session.decayDelay[0], 3000);
          h.frame(1100);
          assert.equal(h.session.heat[0], 1000, 'the matching native OK release stops heating');
        } finally { h.controller.destroy(); }
      }
    }
  }

  for (const down of neg5Aliases) {
    for (const up of key53Aliases) {
      const h = harness();
      try {
        h.controller.routeKeyEvent(down);
        h.frame(1000);
        assert.equal(h.session.heat[0], 1000);
        const pending = h.controller._pendingNativeKey;
        const holding = h.session.holding;
        h.controller.routeKeyEvent(up);
        assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} ignores ${JSON.stringify(up)}`);
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.equal(h.session.holding, holding);
        assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
        assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
        h.frame(1100);
        assert.equal(h.session.heat[0], 1100, 'phone 5 UP does not end a latched -5 hold');
        assert.equal(h.controller.routeKeyUp(down), true);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.session.holding, null);
        assert.equal(h.session.releasedAt[0], 1100);
        assert.equal(h.session.decayDelay[0], 3000);
      } finally { h.controller.destroy(); }
    }
  }

  for (const down of key53Aliases) {
    for (const up of neg5Aliases) {
      const h = harness();
      try {
        h.controller.routeKeyEvent(down);
        h.frame(1000);
        assert.equal(h.session.heat[0], 1000);
        const pending = h.controller._pendingNativeKey;
        const holding = h.session.holding;
        h.controller.routeKeyEvent(up);
        assert.equal(h.controller.routeKeyUp(up), true, `${JSON.stringify(down)} ignores ${JSON.stringify(up)}`);
        assert.equal(h.controller._pendingNativeKey, pending);
        assert.equal(h.session.holding, holding);
        h.controller.deliverTouchUp(1);
        assert.equal(h.controller._pendingNativeKey, pending, 'touch UP (-5) does not end a latched phone 5 hold');
        assert.equal(h.session.holding, holding);
        assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
        assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
        h.frame(1100);
        assert.equal(h.session.heat[0], 1100, 'Enter/Space/touch UP does not end a latched 53 hold');
        assert.equal(h.controller.routeKeyUp(down), true);
        assert.equal(h.controller._pendingNativeKey, null);
        assert.equal(h.session.holding, null);
        assert.equal(h.session.releasedAt[0], 1100);
        assert.equal(h.session.decayDelay[0], 3000);
      } finally { h.controller.destroy(); }
    }
  }

  for (const [down, otherUp] of [[enter, key('5', 'Digit5')], [key('5', 'Digit5'), enter]]) {
    const h = harness({ intro: true });
    try {
      h.controller.routeKeyEvent(down);
      const pending = h.controller._pendingNativeKey;
      assert.equal(h.controller.routeKeyUp(otherUp), true);
      assert.equal(h.controller._pendingNativeKey, pending, 'mismatched OK UP preserves pending intro OK');
      h.frame(50);
      assert.equal(h.session.popup, -1);
    } finally { h.controller.destroy(); }
  }
});

test('ROP1-B97 S13-02 + ROP1-B113 S05-01: Hide releases a pre-Hide -5 hold, and post-Show phone 5 UP keeps a fresh press()-latched -5 hot hold until -5 UP', () => {
  // press(0) latches Enter/-5 (MainFrame_setTouchPointTime 0x4e200 ->
  // MiniGame_KeyPressed 0x5402c), while key('5') releases 53 (DEX 0x3d634).
  // Approved ROP1-B113 releases the pre-Hide hold at 1500ms so the hidden span
  // does not heat to 4000; a fresh post-Show press(0) backdates from 1500ms
  // and Approved ROP1-B97 keeps it active across phone 5 UP until Enter UP.
  const h = harness();
  try {
    h.controller.press(0);
    h.frame(1500);
    assert.equal(h.session.heat[0], 1500);
    assert.equal(h.session.stages[0], 2);
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 1500);
    assert.equal(h.session.decayDelay[0], 10000);
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), false);
    h.controller.setActive(true, { appNotification: true });
    h.frame(4855);
    assert.equal(h.session.heat[0], 1500);
    h.controller.press(0);
    const holding = h.session.holding;
    assert.deepEqual(holding, { index: 0, startMs: 3355 });
    assert.equal(h.controller.routeKeyUp(key('5', 'Digit5')), true);
    assert.deepEqual(h.controller._pendingNativeKey, { key: 'Enter', code: 'Enter' });
    assert.deepEqual(h.session.holding, holding, 'un-admitted 53 UP after Show leaves the -5 hold active');
    h.frame(5000);
    assert.equal(h.session.heat[0], 1645);
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 5000);
    assert.equal(h.session.decayDelay[0], 10000);
  } finally { h.controller.destroy(); }
});

test('ROP1-B97 S13-02: an OK release does not clear a latched non-OK key', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.controller._pendingNativeKey.key, 'ArrowRight');
    assert.equal(h.session.holding, null);
    assert.deepEqual(h.session.releasedAt, Array(6).fill(null));
    assert.deepEqual(h.session.decayDelay, Array(6).fill(0));
    h.frame(50);
    assert.equal(h.session.selected, 1, 'the latched direction still reaches the next Render');
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey, null);
  } finally { h.controller.destroy(); }
});

test('S13-02: mapped OK UP still stamps grace after focus/modifier changes', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(enter);
    h.frame(1000);
    assert.equal(h.controller.routeKeyUp({ ...enter, target: { tagName: 'INPUT' },
      ctrlKey: true, altKey: true, metaKey: true, isComposing: true }), true);
    assert.equal(h.controller._pendingNativeKey, null);
    assert.equal(h.session.holding, null);
    assert.equal(h.session.releasedAt[0], 1000);
    assert.equal(h.session.decayDelay[0], 3000);
  } finally { h.controller.destroy(); }
});

test('S13-02: legacy dryer UP behavior stays unchanged', () => {
  const h = harness({ native: false });
  try {
    h.controller.routeKeyEvent(enter);
    const before = h.session.snapshot();
    assert.equal(h.controller.routeKeyUp(key('a', 'KeyA')), false);
    assert.deepEqual(h.session.snapshot(), before);
    assert.equal(h.controller.routeKeyUp(enter), true);
    assert.equal(h.session.holding, null);
  } finally { h.controller.destroy(); }
});
