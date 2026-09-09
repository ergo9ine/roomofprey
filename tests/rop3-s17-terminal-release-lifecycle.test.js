import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3HostAdapters } from '../src/ui/rop3/index.js';

// Native EventMgr_Render @ 0x4bfe4, EventMgr_drawStaff @ 0x46150, EventMgr_drawGameOver @ 0x442a8:
// - 0x4c024 calls tickEvent BEFORE dispatching drawGameOver at 0x4c270 or drawStaff at 0x4c264.
// - EventMgr_drawStaff draws the threshold frame (899) and calls freeStaff @ 0x4633c at the END of drawing.
//   tickMovie 0x4a024 only resumes bytecode on the following tick (tick 900).
// - EventMgr_drawGameOver 0x442e4 draws full black for state 4 and calls freeGameOver @ 0x44544 at the END.
//   tickMovie 0x4a04c only resumes bytecode on the following tick.
// - In both cases, the final completion snapshot owns its entire frame, and the VM wait is released
//   on the subsequent scheduled tick.

test('S17-02: credits completion frame (899) is painted under wait, and released on following tick (900)', () => {
  const calls = [];
  let waitBusy = false;
  const fakeSession = {
    creditsWait() {
      return {
        busy() { return waitBusy; },
        arm() { waitBusy = true; },
        release() { waitBusy = false; calls.push('releaseWait'); },
      };
    },
    creditsResolve() {
      calls.push('creditsResolve');
    },
    creditsFinished() {
      calls.push('creditsFinished');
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
    content() {
      return {
        text: () => 'Credit Line',
      };
    },
    assets() {
      return {
        font: {
          font: {},
          layout: (str) => ({
            pages: [
              {
                lines: str.split(';').map((t, idx) => ({
                  text: t,
                  width: 60,
                  lineIndex: idx,
                })),
              },
            ],
          }),
          drawPage() {},
        },
      };
    },
    session: fakeSession,
  };

  const creditsText = new Array(144).fill('Credit Line').join(';');
  const adapters = createRoP3HostAdapters(fakeCtx, { only: ['credits'] });
  assert.equal(adapters.credits.mount({ text: creditsText }), true);
  fakeSession.creditsWait().arm();

  // Tick until frame 899 (credits threshold frame)
  for (let i = 0; i < 899; i += 1) {
    adapters.credits.tick(50);
  }

  // At frame 899, credits must be marked done, but NOT yet released:
  assert.equal(adapters.credits.status().frame, 899, 'frame must be 899');
  assert.equal(adapters.credits.status().done, true, 'credits must be done at threshold');
  assert.equal(calls.includes('creditsResolve'), false, 'creditsResolve must NOT be called on frame 899');
  assert.equal(adapters.credits.status().freed, false, 'credits must not be freed on frame 899');

  // Frame 899 must be paintable:
  const paintAudit = adapters.credits.paint();
  assert.ok(paintAudit, 'completion frame 899 must paint');
  assert.equal(paintAudit.frame, 899, 'painted frame must be 899');

  // Next scheduled tick (tick 900) releases the wait and resumes VM tail:
  adapters.credits.tick(50);
  assert.equal(calls.includes('creditsResolve'), true, 'creditsResolve must be called on tick 900');
  assert.equal(adapters.credits.status().freed, true, 'credits must be marked freed on tick 900');
});

test('S17-02: gameover teardown frame (state 4) is painted as black, and released on following tick', () => {
  const calls = [];
  let waitBusy = false;
  const fakeSession = {
    gameoverId() { return 13; },
    gameoverWait() {
      return {
        busy() { return waitBusy; },
        arm() { waitBusy = true; },
        release() { waitBusy = false; calls.push('releaseWait'); },
      };
    },
    gameoverFlushEndings() {
      calls.push('gameoverFlushEndings');
    },
    gameoverResolve() {
      calls.push('gameoverResolve');
    },
  };

  let paintedPhase = null;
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
  assert.equal(adapters.gameover.mount({ endingId: 13 }), true);
  fakeSession.gameoverWait().arm();

  // Run through states 0, 1, 2 into state 3 (SAVE_WAIT)
  for (let i = 0; i < 300 && adapters.gameover.status().state !== 3; i += 1) {
    adapters.gameover.tick(50);
  }
  assert.equal(adapters.gameover.status().state, 3, 'reached state 3');

  // Advance collection save to step 1
  for (let i = 0; i < 8 && adapters.gameover.status().saveDone !== true; i += 1) {
    adapters.gameover.tick(50);
  }
  assert.equal(adapters.gameover.status().saveDone, true, 'modal save done');

  // Player dismisses the modal: state transitions to 4 (FREE)
  assert.equal(adapters.gameover.handleKey('OK'), 'accepted');

  // Next tick advances into teardown (state 4 black frame):
  adapters.gameover.tick(50);
  assert.equal(calls.includes('gameoverResolve'), false, 'gameoverResolve must NOT be called on teardown frame');
  assert.equal(adapters.gameover.status().freed, false, 'gameover must not be marked freed on teardown frame');

  // The teardown frame must be painted:
  const plan = adapters.gameover.paint();
  assert.ok(plan, 'teardown frame must paint');
  assert.equal(plan.phase, 'dismiss', 'teardown frame phase must be dismiss (black frame)');

  // Next scheduled tick releases the wait and resolves the VM:
  adapters.gameover.tick(50);
  assert.equal(calls.includes('gameoverResolve'), true, 'gameoverResolve must be called on following tick');
  assert.equal(adapters.gameover.status().freed, true, 'gameover must be marked freed on following tick');
});
