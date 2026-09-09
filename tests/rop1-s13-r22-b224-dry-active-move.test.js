/**
 * Approved ROP1-B224 (S13-01, round 22): an active Dry direction tap that is
 * pressed and released between two renders is lost by the APK but is kept by
 * the port for exactly one Render.
 *
 * Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
 * - MiniGame_KeyReleased 0x53f20 clears the single key latch to -9999 at
 *   0x53f54..0x53f60 before any per-ID work; an ID1 direction release returns
 *   at 0x53f74 without preserving the move.
 * - MiniGame_KeyProc 0x542ac returns at 0x542cc..0x542d4 when the latch is
 *   -9999, so the ID1 direction handlers 0x54a68 (up), 0x549ec (down),
 *   0x54a34 (left), 0x54a10 (right) never run for a tap released first.
 * - MiniGame_KeyPressed 0x54010..0x5402c latches the first key; its only
 *   per-ID callback side effect is the ID1 OK clock at 0x54040..0x54090, so
 *   active OK heat stays on the key callback clock (Approved ROP1-B45).
 *
 * The owner rule of 2026-11-07 improves this original bug: the unconsumed
 * active Dry move survives its key-up until one Render consumes it, like the
 * room sub-frame taps (ROP1-B90/B123) and the minigame popups (ROP1-B45).
 * Everything else (OK heat, popup taps, key ownership, blur/hide) is pinned
 * unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { hostContext } from './helpers/s07-host.js';

const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness({ intro = false } = {}) {
  const session = new MiniGameSession({ id: 1 });
  if (!intro) session.dispatch({ type: 'confirm' });
  let time = 100105;
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return {
    session,
    controller,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

test('Approved ROP1-B224 (S13-01): a Right tap released before Render moves once at that Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    assert.equal(h.session.selected, 0, 'key callback alone does not move');
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'the unconsumed move survives its key-up');
    assert.equal(h.controller._pendingNativeKeyReleased, true);
    assert.equal(h.session.selected, 0, 'no move before Render');
    h.frame();
    assert.equal(h.session.selected, 1, 'the next Render applies the released move exactly once');
    assert.equal(h.controller._pendingNativeKey, null);
    h.frame();
    assert.equal(h.session.selected, 1, 'a second Render does not repeat it');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): every active direction and its digit alias survives its key-up', () => {
  const moves = [
    ['ArrowRight', 0, 1], ['6', 0, 1], ['ArrowLeft', 1, 0], ['4', 1, 0],
    ['ArrowDown', 2, 4], ['2', 2, 4], ['ArrowUp', 2, 0], ['8', 2, 0],
  ];
  for (const [value, start, expected] of moves) {
    const h = harness();
    try {
      if (start !== 0) h.session.dispatch({ type: 'select', index: start });
      h.controller.routeKeyEvent(key(value, value.startsWith('Arrow') ? value : `Digit${value}`));
      h.controller.routeKeyUp(key(value, value.startsWith('Arrow') ? value : `Digit${value}`));
      h.frame();
      assert.equal(h.session.selected, expected, `${value} from ${start}`);
      h.frame();
      assert.equal(h.session.selected, expected, `${value} moves only once`);
    } finally { h.controller.destroy(); }
  }
});

test('Approved ROP1-B224 (S13-01): a clamped released move is consumed without effect', () => {
  const h = harness();
  try {
    h.session.dispatch({ type: 'select', index: 1 });
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    h.frame();
    assert.equal(h.session.selected, 1, 'the grid clamp keeps column 1');
    assert.equal(h.controller._pendingNativeKey, null, 'the clamped move still consumed the latch');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): a held direction still moves once at Render and repeats only on a new down', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.frame();
    assert.equal(h.session.selected, 1);
    h.frame();
    assert.equal(h.session.selected, 1, 'a held key does not repeat without a native repeat down');
    h.controller.routeKeyUp(key('ArrowRight'));
    h.frame();
    assert.equal(h.session.selected, 1, 'the matching key-up adds no move');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): press+release+press+release inside one frame follows the existing queue rule', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    h.controller.routeKeyEvent(key('ArrowDown'));
    h.controller.routeKeyUp(key('ArrowDown'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'first released tap keeps the latch');
    assert.equal(h.controller._queuedNativeKeys.length, 1, 'second tap waits behind the released latch (ROP1-B130 queue)');
    assert.equal(h.controller._queuedNativeKeys[0].event.key, 'ArrowDown');
    assert.equal(h.controller._queuedNativeKeys[0].released, true);
    h.frame();
    assert.equal(h.session.selected, 1, 'first Render applies only the first tap');
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowDown', 'the queued tap is promoted with its release');
    h.frame();
    assert.equal(h.session.selected, 3, 'the following Render applies the second tap');
    assert.equal(h.controller._pendingNativeKey, null);
    h.frame();
    assert.equal(h.session.selected, 3);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): active OK tap and OK hold keep their callback-clock heat timing', () => {
  const tap = harness();
  try {
    tap.controller.routeKeyEvent(enter);
    assert.notEqual(tap.session.holding, null, 'OK down starts the hold at the callback clock');
    tap.controller.routeKeyUp(enter);
    assert.equal(tap.session.holding, null, 'OK up ends the hold immediately, even before Render');
    assert.equal(tap.session.releasedAt[0], tap.controller.nowMs);
    assert.equal(tap.session.decayDelay[0], 3000, 'OK up stamps the native grace');
    assert.equal(tap.controller._pendingNativeKey, null, 'no OK hold is retained');
    tap.frame(500);
    assert.equal(tap.session.heat[0], 0, 'the tap never heats through a Render');
  } finally { tap.controller.destroy(); }

  const hold = harness();
  try {
    hold.controller.routeKeyEvent(enter);
    hold.frame(500);
    assert.equal(hold.session.heat[0], 500, 'a held OK heats on the callback clock');
    assert.notEqual(hold.session.holding, null);
    hold.controller.routeKeyUp(enter);
    assert.equal(hold.session.holding, null);
    assert.equal(hold.session.releasedAt[0], hold.controller.nowMs);
    hold.frame(500);
    assert.equal(hold.session.heat[0], 500, 'the released OK stops heating');
  } finally { hold.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): the ROP1-B45 popup tap retention is unchanged', () => {
  const h = harness({ intro: true });
  try {
    h.controller.routeKeyEvent(enter);
    h.controller.routeKeyUp(enter);
    assert.equal(h.controller._pendingNativeKey?.key, 'Enter', 'B45 keeps the popup tap');
    assert.equal(h.controller._pendingNativeKeyReleased, true);
    h.frame();
    assert.equal(h.session.popup, -1, 'the next Render acknowledges the instruction popup');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): app Hide between the tap and Render drops the retained move', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey, null, 'Hide clears the released ID1 move');
    h.controller.setActive(true, { appNotification: true });
    h.frame();
    assert.equal(h.session.selected, 0, 'the resumed Render does not move');
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): app Hide still keeps a direction that is physically held', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.setActive(false, { appNotification: true });
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight', 'a hidden key-up never reaches the guest (B113)');
    h.controller.setActive(true, { appNotification: true });
    h.frame();
    assert.equal(h.session.selected, 1, 'the retained held direction applies after Show');
  } finally { h.controller.destroy(); }
});

function blurHost(controller) {
  return hostContext(
    ['hostKeyDeliveryAllowed', 'pack1InputLive', 'releasePack1KeysOnVisibleBlur'],
    {
      GAME_PACK: { id: 1 },
      document: { hidden: false },
      appHidden: false,
      paused: false,
      halt: null,
      screen: 'game',
      mg: { controller },
    },
  );
}

test('Approved ROP1-B224 (S13-01): a visible window blur drops a released tap before its Render', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    h.controller.routeKeyUp(key('ArrowRight'));
    assert.equal(h.controller._pendingNativeKey?.key, 'ArrowRight');
    const host = blurHost(h.controller);
    host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
    assert.equal(h.controller._pendingNativeKey, null, 'the focus-loss cancel drops the retained move');
    h.frame();
    assert.equal(h.session.selected, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): a visible window blur still cancels a held direction', () => {
  const h = harness();
  try {
    h.controller.routeKeyEvent(key('ArrowRight'));
    const host = blurHost(h.controller);
    host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
    assert.equal(h.controller._pendingNativeKey, null, 'the held direction is released and dropped');
    h.frame();
    assert.equal(h.session.selected, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B224 (S13-01): visible blur retires the queued Dry taps behind the canceled move', () => {
  // InputDispatcher cancels every physically held key on window-focus loss
  // (ACTION_UP | FLAG_CANCELED), and MiniGame_KeyReleased 0x53f54..0x53f60
  // clears the single latch. A second ROP1-B130 press waits behind the
  // retained first slot, so the focus-loss cancel must retire that queue as
  // well: KeyProc 0x542d0 returns while the latch is -9999, and KeyPressed
  // 0x54010..0x5402c only admits a new key once the latch is cleared.
  for (const tailReleased of [true, false]) {
    const h = harness();
    try {
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.controller.routeKeyUp(key('ArrowRight'));
      h.controller.routeKeyEvent(key('ArrowDown'));
      if (tailReleased) h.controller.routeKeyUp(key('ArrowDown'));
      assert.equal(h.controller._queuedNativeKeys.length, 1,
        'the second Dry tap waits behind the retained first slot');
      const host = blurHost(h.controller);
      host.releasePack1KeysOnVisibleBlur({ type: 'blur' });
      assert.equal(h.controller._pendingNativeKey, null, 'the canceled move is dropped');
      assert.equal(h.controller._queuedNativeKeys.length, 0,
        `visible blur retires the queued tail (released=${tailReleased})`);
      h.frame();
      h.frame();
      assert.equal(h.session.selected, 0, 'nothing from before the blur applies');
      assert.equal(h.session.holding, null);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.frame();
      assert.equal(h.session.selected, 1, 'a fresh held Right works after focus returns');
      h.controller.routeKeyUp(key('ArrowRight'));
      h.frame();
      h.controller.routeKeyEvent(enter);
      assert.notEqual(h.session.holding, null, 'a fresh OK starts heating at key-down after focus returns');
    } finally { h.controller.destroy(); }
  }
});
