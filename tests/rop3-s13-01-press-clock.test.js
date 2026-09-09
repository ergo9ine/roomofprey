/**
 * Test for S13-01: Keyboard-started Press deadline is anchored to the event wall time.
 *
 * Native references:
 * - MiniGame_KeyPressed @0x7d720 (slots 6/7 tail-call Press_KeyProc immediately)
 * - MiniGame_PopKeyProc @0x7d5d4 (intro OK calls MiniGame_TimerPause(0) @0x7d6b4)
 * - MiniGame_TimerPause @0x790f8 (0x79134 calls MC_knlCurrentTime and stores into ctx+0x58)
 * - MiniGame_Press_drawTimer @0x7bc9c (0x7c0c8-0x7c0ec: remaining = duration + start - accum - now)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/game/rop3/minigames/index.js';
import { hostContext, loadFunctions } from './helpers/host-input-source.js';

function createHostHarness(slot, initialWall = 1000) {
  let wallTime = initialWall;
  const context = hostContext(3, {
    rop3Mini: {
      slot,
      state: M.createMiniGame(slot, { nowMs: 0, rng: () => 0 }),
      art: {},
      clockMs: initialWall,
      wallPendingMs: 0,
      loading: false,
    },
    ROP3_MG_KEY: M.KEY,
    ROP3_MG_POPUP: M.POPUP,
    ROP3_MG_SUC_SWITCH: M.SUC_SWITCH,
    ROP3_MG_FAIL_SWITCH: M.FAIL_SWITCH,
    rop3MiniKeyPressed: M.miniKeyPressed,
    rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniTouch: M.miniTouch,
    rop3MiniFrame: M.miniFrame,
    rop3MiniTextFn: () => '',
    rop3WallNow: () => wallTime,
    rop3PumpWallLastMs: initialWall,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3Session: { minigameBankClock() {}, minigameAdvanceClock() {}, pauseRoP3Timers() {} },
    rop3Host: { audio: { handle() {} } },
    publishRoP3MiniState() {},
    publishRoP3VmState() {},
    resolveRoP3Minigame() {},
  });
  loadFunctions(context, ['rop3MiniStep']);

  return {
    context,
    get state() { return context.rop3Mini.state; },
    setWall(ms) { wallTime = ms; },
    getWall() { return wallTime; },
    stepKey(key, ms) {
      if (Number.isFinite(ms)) wallTime = ms;
      context.rop3MiniStep({ type: 'key', key });
    },
    pumpFrame(toMs) {
      const dt = toMs - wallTime;
      wallTime = toMs;
      context.rop3PumpWallLastMs = toMs;
      context.rop3Mini.clockMs += dt;
      context.rop3MiniStep({ type: 'tick', nowMs: context.rop3Mini.clockMs, frames: 1, wallMs: dt, roomMs: dt, roomWallMs: dt });
    },
  };
}

test('S13-01: slot 6 Press intro dismissed at wall 1012 retains 12ms remaining at wall 11000', () => {
  // Last pump was at wall 1000. Intro popup is active.
  const h = createHostHarness(6, 1000);
  assert.equal(h.state.popup, 'intro');

  // Key OK (Enter) is pressed at wall 1012, between pumps.
  // In native, MiniGame_KeyPressed -> Press_KeyProc -> PopKeyProc -> TimerPause(0)
  // samples MC_knlCurrentTime (1012) and sets startMs to 1012.
  h.stepKey(M.KEY.OK, 1012);
  assert.equal(h.state.popup, 'play');
  assert.equal(h.state.timer.startMs, 1012, 'timer startMs must anchor to key event wall time 1012');

  // At wall 11000 (duration is 10000ms):
  // Native remaining = duration (10000) + start (1012) - now (11000) = 12ms > 0.
  // The minigame must still be playing (not failed).
  h.pumpFrame(11000);
  assert.equal(h.state.popup, 'play', 'at wall 11000 with start 1012, 12ms remains and game is still playing');
});

test('S13-01: slot 7 Press intro dismissed at wall 1012 retains 12ms remaining at wall 9000', () => {
  // Slot 7 has duration 8000ms.
  const h = createHostHarness(7, 1000);
  assert.equal(h.state.popup, 'intro');

  // Dismiss intro at wall 1012:
  h.stepKey(M.KEY.OK, 1012);
  assert.equal(h.state.popup, 'play');
  assert.equal(h.state.timer.startMs, 1012, 'timer startMs must anchor to key event wall time 1012');

  // At wall 9000:
  // Native remaining = duration (8000) + start (1012) - now (9000) = 12ms > 0.
  h.pumpFrame(9000);
  assert.equal(h.state.popup, 'play', 'at wall 9000 with start 1012, 12ms remains and game is still playing');
});
