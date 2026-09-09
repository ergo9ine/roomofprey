import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3HostAdapters } from '../src/ui/rop3/index.js';
import { createRoP3QuickSaveMachine } from '../src/ui/rop3/quicksave3.js';

// Native QuickSave_KeyPressed @ 0x53020 (0x530a8-0x530ac) & EventMgr_drawGameOver @ 0x442a8:
// ORIGINAL-BUG P3-S17-R2-03: On dismissing a completed scripted save notice (step 1),
// QuickSave_KeyPressed unconditionally writes 4 to _eventManager+0x503 and calls EventMgr_OnMsgEvent(4).
// Even on a non-death save (e.g. op95 ending collection save), this triggers EventMgr_drawGameOver
// to render one full black cleanup frame (state 4, phase 'dismiss') before freeGameOver @ 0x44544
// restores em+0x503 to 0xFF.

test('S17-03: acknowledging non-death scripted save reproduces APK gameover state 4 black cleanup frame', () => {
  const events = [];
  const fakeSession = {
    onMsgEvent(type) {
      events.push({ type: 'onMsgEvent', arg: type });
      if (type === 4) {
        // ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed @0x530a8 unconditionally writes 4 to em+0x503 on step 1 dismissal
        adapters.gameover.mountCleanup();
      }
    },
  };

  const fakeCtx = {
    ctx: {
      save() {},
      restore() {},
      fillRect() {},
      set fillStyle(_v) {},
      set globalAlpha(_v) {},
    },
    assets() {
      return {
        banks: { 'i/IMG_GO_GRA': { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      };
    },
    session: fakeSession,
  };

  const adapters = createRoP3HostAdapters(fakeCtx, { only: ['gameover'] });

  // Create a scripted quicksave machine (op95 mode 1)
  const qs = createRoP3QuickSaveMachine({
    saves: { saveRun: () => true },
    session: fakeSession,
    textFor: () => '저장 완료',
  });
  qs.requestQuickSave({ mode: 1, msg: 0x12 });
  // Step into DONE (step 1)
  qs.tick(50); // BUSY
  qs.tick(50); // DONE

  assert.equal(qs.saveStep, 1, 'quicksave must be in step 1 (DONE)');

  // Dismissing step 1 of scripted save triggers onMsgEvent(4)
  const dismissResult = qs.handleKey('OK');
  assert.equal(dismissResult.closed, true, 'quicksave must close');
  assert.deepEqual(events, [{ type: 'onMsgEvent', arg: 4 }], 'onMsgEvent(4) must be called');

  // Verify that gameover adapter was mounted for state 4 cleanup:
  assert.equal(adapters.gameover.status().mounted, true, 'gameover adapter must be mounted for cleanup');
  assert.equal(adapters.gameover.status().state, 4, 'gameover state must be 4 (FREE/dismiss)');
  assert.equal(adapters.gameover.status().freed, false, 'freed must be false during cleanup frame');

  // The cleanup frame must paint as black (phase 'dismiss'):
  const audit = adapters.gameover.paint();
  assert.ok(audit, 'cleanup audit must exist');
  assert.equal(audit.phase, 'dismiss', 'cleanup plan phase must be dismiss');
  assert.equal(audit.ops.length, 1, 'cleanup plan draws only black fill');
  assert.equal(audit.ops[0].kind, 'fill');

  // First tick enters teardown and stages release:
  adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, false, 'cleanup frame is rendered under wait');

  // Second tick completes release and unmounts:
  adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, true, 'cleanup must be freed on following tick');
});
