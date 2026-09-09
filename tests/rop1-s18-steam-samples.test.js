import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { nativeS18 } from './helpers/s18-native.js';

// MiniGame_KeyProc 0x543ac/0x543dc/0x54408 samples gate/cap/write separately;
// Render 0x55430 stores the stage used by KeyReleased 0x53f88..0x53fd4.
test('S18-01: a rollover inside KeyProc heats and paints the new stage before release', () => {
  const native = nativeS18('steam');
  assert.deepEqual(native, { reads: [100000, 101499, 101499, 101500], heat: 1500, stage: 2 });
  let current = 100000, samples = [];
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, now: () => samples.length ? samples.shift() : current,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  try {
    controller.press(0);
    // Bookkeeping, KeyProc gate, cap, heat-write, then Process.
    samples = [101499, 101499, 101499, 101500, 101500];
    controller.step();
    assert.equal(session.heat[0], native.heat);
    assert.equal(session.stages[0], native.stage);
    assert.deepEqual(samples, []);
    current = 101500; controller.release();
    assert.equal(session.decayDelay[0], 10000);
  } finally { controller.destroy(); }
});

test('S18-01: gate short-circuits, cap short-circuits, and Process samples after heating', () => {
  const s = new MiniGameSession({ id: 1 }); s.nativeWallClock = true;
  s.dispatch({ type: 'confirm' }); s.dispatch({ type: 'press', index: 0, atMs: 0 });
  s.heat[1] = 1000; s.releasedAt[1] = 1; s.decayDelay[1] = 0;
  // Approved ROP1-B107 (S13-R9-02, round 9): clamp the resampled write across a 4000->4001ms rollover to 4000ms.
  for (const [samples, heat] of [[[400, 410], 0], [[401, 4001, 410], 4000], [[401, 4000, 4001, 410], 4000]]) {
    const reads = [...samples]; s.heat[1] = 1000; s.releasedAt[1] = 1;
    s.tick(400, { nativeDryerNow: () => { assert.ok(reads.length); return reads.shift(); } });
    assert.equal(s.heat[0], heat);
    assert.equal(s.heat[1], 591, 'cooling uses the separate Process sample');
    assert.deepEqual(reads, []);
  }
});
