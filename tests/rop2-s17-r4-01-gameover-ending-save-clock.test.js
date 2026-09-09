/**
 * S17-R4-01: Game-over and ending collection saves omit the call-time playtime remainder.
 *
 * Native references:
 * - GameFrame_drawGameOver @0x437c8:
 *   Last fade draw (0x43b50) precedes state transition to 3 and QuikSave_OnMsgOpen(1) @0x43c48.
 * - QuikSave_OnMsgOpen(1) @0x45b08:
 *   Calls GameFrame_PlaytimePause(1) @0x45b48; samples MC_knlCurrentTime @0x42fd4
 *   and banks _lPlayTime + now - anchor @0x42fe8..0x42ff8. SaveEndSwitch @0x415e0
 *   serializes that folded word.
 * - EventMgr_setSwitch @0x3a840:
 *   Opcode 70 arm at 0x3a964..0x3a97c calls QuikSave_OnMsgOpen(1), which samples
 *   PlaytimePause(1) at the call time.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP2_PACK } from '../src/game/registry.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';

test('S17-R4-01 opcode 70 ending save: folds intra-frame playtime remainder before capturing _op70Clock', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  // Playtime running, frame-head at 450 ms
  session.game.playTimeMs = 450;
  session._frameHeadAt = 450;
  session._lastCallClockAnchors.playtimeAt = 450;
  session.playTimePaused = false;

  // Wall clock at opcode 70 execution is 457 ms (7 ms into the frame)
  session.setWallClockNow(() => 457);

  // Execute opcode 70 with endingId 25
  session.execute({ id: 0 }, { opcode: 70, operands: [25], offset: 0 });

  assert.equal(
    session.game.playTimeMs,
    457,
    'opcode 70 folds the 7ms intra-frame tail into playTimeMs (450 + 7 = 457)',
  );
  assert.equal(
    session.game._op70Clock?.playTimeMs,
    457,
    '_op70Clock captures the folded 457ms playtime snapshot',
  );
});

test('S17-R4-01 gameover adapter: modal-open samples call-time playtime and folds within-frame remainder', () => {
  let playTimeMs = 0;
  let savedPlayTime = null;
  const seams = {
    gameoverId: () => 0,
    gameoverPlayFrame: (ms) => { playTimeMs += ms; return playTimeMs; },
    gameoverChapterFrame: () => {},
    gameoverFlushEndings: () => {
      savedPlayTime = playTimeMs;
      return true;
    },
  };

  let clockTime = 0;
  let modalSampled = false;
  const now = () => {
    // When frame 57 reaches modal-open after draw, wall time has advanced 7ms to 2857ms
    if (clockTime === 2850 && modalSampled) return 2857;
    return clockTime;
  };

  const adapter = createRoP2GameOverAdapter({
    session: seams,
    tickMs: 50,
    now: () => {
      if (clockTime === 2850) {
        // First read at frame head is 2850; subsequent read at modal-open is 2857
        if (modalSampled) return 2857;
        modalSampled = true;
        return 2850;
      }
      return clockTime;
    },
  });

  adapter.mount({ endingId: 0 });

  // Advance 56 frames of 50ms (0 to 2800ms)
  for (let f = 0; f < 56; f += 1) {
    clockTime = f * 50;
    adapter.stepFrame(50);
  }
  assert.equal(playTimeMs, 2800, '56 frames charged 2800ms playtime');

  // Frame 57: frame head at 2850ms, modal-open transition occurs after 7ms fade draw (2857ms)
  clockTime = 2850;
  adapter.stepFrame(50);

  // Modal frames step until ending-bank-persist (persistsEndingBankAtModalFrame = 2)
  clockTime = 2900;
  adapter.stepFrame(50); // modalFrame 1
  clockTime = 2950;
  adapter.stepFrame(50); // modalFrame 2 -> ending-bank-persist -> gameoverFlushEndings

  assert.equal(
    savedPlayTime,
    2857,
    'saved playtime includes the 7ms fade draw remainder (2850 + 7 = 2857)',
  );
});
