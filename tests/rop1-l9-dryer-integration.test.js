import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

// MiniGame_KeyProc 0x543ac/0x543dc/0x54408 samples gate/cap/write separately.
// MiniGame_Process 0x53ce8..0x53d38 tests the previous rendered stages before
// the popup guard and its own clock read at 0x53d54; 0x53ea4..0x53eb8 clears
// the pending key on every solved frame, including an ignored popup key.
test('INT-09: dryer clock samples preserve the previous-stage win and solved-key reset', () => {
  let wall = 100000, samples = [];
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const paints = [], exits = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    now: () => samples.length ? samples.shift() : wall,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: snapshot => paints.push(snapshot), onExit: result => exits.push(result),
  });
  try {
    controller.press(5);
    for (const index of [0, 1, 2]) {
      session.heat[index] = 1600;
      session.stages[index] = 2;
    }
    session.heat[5] = 1499;
    session.stages[5] = 1;
    session.heat[3] = 1000;
    session.releasedAt[3] = 1000;
    session.decayDelay[3] = 0;

    // Bookkeeping, KeyProc gate/cap/write, then a later Process sample.
    samples = [101499, 101499, 101499, 101500, 101600];
    controller.step();
    assert.equal(session.heat[5], 1500);
    assert.equal(session.stages[5], 2);
    assert.equal(session.heat[3], 400, 'cooling uses its separate Process sample');
    assert.equal(session.popup, -1, 'the newly painted winning stage waits until the next Process');
    assert.deepEqual(samples, []);

    // The previous picture is solved: KeyProc still samples, but Process
    // opens success and returns before its ordinary cooling clock read.
    samples = [101601, 101601, 101601, 101602];
    controller.step();
    assert.equal(session.heat[5], 1602);
    assert.equal(session.heat[3], 400);
    assert.equal(session.popup, 2);
    assert.deepEqual(samples, []);
    assert.equal(controller._pendingNativeKey, null);

    for (const key of ['ArrowUp', 'ArrowRight', '*']) {
      wall = 101700;
      controller.routeKeyEvent({ key, code: key === '*' ? 'NumpadMultiply' : key });
      assert.equal(controller._pendingNativeKey.key, key);
      controller.step();
      assert.equal(controller._pendingNativeKey, null);
      assert.equal(session.popup, 2);
    }
    const paintCount = paints.length;
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    controller.step();
    assert.equal(controller.finished, true);
    assert.equal(paints.length, paintCount, 'success ACK exits before Process and paint');
    assert.equal(exits.length, 1);
    assert.equal(exits[0].successFlag, 105);
  } finally {
    controller.destroy();
  }
});
