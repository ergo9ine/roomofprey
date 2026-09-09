import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { nativeS18 } from './helpers/s18-native.js';

// MiniGame_KeyPressed 0x54020..3c records the press; Sla_Move 0x52e40
// samples afresh, with a strict >500ms threshold at 0x52eac..b4.
test('S18-V02: slate movement samples after frame bookkeeping, including the 500ms rollover', () => {
  const native = nativeS18('slate');
  assert.deepEqual(native, [{ reads: [100000,100500], y: 102 }, { reads: [100000,100501], y: 100 }]);
  for (const [at, expected] of [[100500,102],[100501,100]]) {
    let samples = [], now = 100000;
    const session = new MiniGameSession({ id: 3, slateLimits: [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }] });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true,
      now: () => samples.length ? samples.shift() : now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    try {
      controller.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
      samples = [100500,at]; now = at; controller.step();
      assert.equal(session.positions[0].y,expected); assert.deepEqual(samples,[]);
    } finally { controller.destroy(); }
  }
});
