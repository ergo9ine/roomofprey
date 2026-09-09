import test from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';

// MiniGame_Balance_drawTimer @0x66944 reads remaining at 0x66f30,
// expiry at 0x66f58. Timing_drawTimer @0x65d2c uses 0x660b8/0x660dc.
// The second elapsed sample can force zero despite a positive first second.
for (const [slot, first, second, popup] of [[6, 10000, 11000, 'success'], [4, 25000, 26000, 'failure']]) {
  test(`S18-R4-07: slot ${slot} uses independent remaining and expiry reads`, () => {
    const intro = createMiniGame(slot, { nowMs: 1000, rng: () => 0 });
    const play = stepMiniGame(intro, { type: 'key', key: KEY.OK, nowMs: 1000 }).state;
    const samples = [first, second];
    const calls = [];
    const result = stepMiniGame(play, { type: 'tick', nowMs: first }, {
      sampleNow: () => { const now = samples.shift() ?? second; calls.push(now); return now; },
    }).state;
    assert.equal(result.frameOps.find(op => 'secs' in op).secs, 0);
    assert.equal(result.popup, popup);
    assert.deepEqual(calls.slice(0, 2), [first, second]);
  });
}
