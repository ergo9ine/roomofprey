/** S02-V01: Inert hotspot pauses the room timer and loses a frame of elapsed time
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_checkAndDoEvent @0x4be10: stores triggerType into [em+0x10],
 *     then calls checkEvent(eventId) @0x4bc80. If checkEvent returns 0
 *     (empty/missing condition, such as scene 122 C12), it returns 0 immediately
 *     at 0x4be38 without calling tickEvent or EventMgr_OnMsgEvent @0x4be50.
 *   - TimerPause(1) @0x41f68 and RTimerPause(1) @0x41f74 belong to EventMgr_OnMsgEvent
 *     and are therefore never executed on an event miss.
 *   - An inert hotspot touch continues the GameFrame; the running countdown
 *     keeps its running anchor and loses zero elapsed time.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';

function createInertSceneSession() {
  const map = {
    id: 122,
    imageId: 0,
    doors: [],
    conditions: {
      count: 13,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 12, position: 0, length: 0, hex: '' }, // empty condition chunk (inert hotspot)
      ],
    },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };

  const session = new RoP3GameSession({
    maps: [map],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  session.enterMap(122);
  // Start 10-second countdown timer
  session.game.timer2.limitMs = 10000;
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;

  return session;
}

test('S02-V01: direct dispatch of inert condition chunk returns false without pausing timers', () => {
  const session = createInertSceneSession();

  assert.equal(session.game.timer2.paused, false, 'timer is initially unpaused');

  const dispatched = session.dispatchEvent(2, 12);
  assert.equal(dispatched, false, 'inert event chunk dispatch returns false');
  assert.equal(session.game.eventKind, 2, 'eventKind is latched even on an inert miss (EventMgr_checkAndDoEvent @0x4be24)');
  assert.equal(session.game.timer2.paused, false, 'timer must NOT be paused after inert event dispatch');
});

test('S02-V01: touching inert hotspot during room tick does not pause timer or lose elapsed slice', () => {
  const session = createInertSceneSession();

  // Tick 1 normal frame (50 ms)
  session.tick(50);
  assert.equal(session.game.timer2.paused, false, 'timer running after initial tick');
  assert.equal(session.game.timer2.elapsedMs, 50, 'first tick accrued 50ms');

  // Trigger inert hotspot 12 via world3 pending event
  session._world3Pending = { kind: 'ok', id: 12 };

  // Tick 2 (with inert hotspot triggered)
  session.tick(50);
  assert.equal(session.world3LastDispatch?.dispatched, false, 'inert hotspot dispatch reported as false');
  assert.equal(session.game.timer2.paused, false, 'timer remains unpaused after inert touch frame');
  assert.equal(session.game.timer2.elapsedMs, 100, 'second tick accrued 50ms, total 100ms');

  // Tick 10 more frames (50 ms each): 12 frames total = 600 ms
  for (let i = 0; i < 10; i += 1) {
    session.tick(50);
  }
  assert.equal(session.game.timer2.elapsedMs, 600, '12 frames of 50ms must accrue exact 600ms (no lost frame)');
});
