import test from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { valueToKey } from '../src/game/rop2/minigames/timing.js';

// Timing_Render 0x665a4 draws the settled glyph before createNum 0x665d0.
// SetPop 0x65bf8/0x65c00 pauses chapter, then ctx (fresh read 0x64d18).
// The paused drawTimer 0x65db4..0x65dcc and 0x660a0 overwrite success
// with failure when the newly banked remaining time is under one second.
test('S14-R4-02: slot 8 final glyph uses the actual SetPop pause, then overwrites success', () => {
  let state = createMiniGame(8, { nowMs: 0, rng: () => 0 });
  state = stepMiniGame(state, { type: 'key', key: KEY.OK, nowMs: 50 }).state;
  let keys = 0;
  const transitions = [];
  for (let now = 100; now <= 39050; now += 50) {
    if (state.pos < state.seqLen && (keys < 39 || now === 38950)) {
      state = stepMiniGame(state, { type: 'key', key: valueToKey(state.command[state.pos]), nowMs: now }).state;
      keys += 1;
    }
    state = stepMiniGame(state, { type: 'tick', nowMs: now }, {
      sampleNow: () => now === 39050 ? 39052 : now,
      onPopup: (_s, popup) => transitions.push(popup),
    }).state;
  }
  assert.equal(keys, 40, 'all eight commands were entered through production KeyProc');
  assert.equal(state.timer.accumMs, 39002);
  assert.equal(state.frameOps.find(op => 'secs' in op).secs, 0);
  assert.equal(state.popup, 'failure');
  assert.equal(state.sfxCount, 2, 'both changed SetPop calls request S_EFF_00');
  assert.deepEqual(transitions, ['success', 'failure']);
});
