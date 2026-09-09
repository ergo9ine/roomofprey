/**
 * S13-R4-01 — Chapter expiry replaces the minigame picture one frame too early.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Render @0x68620:
 *    0x68690-0x68734 paints black/backdrop/wash/HUD/optional imb. The dispatcher
 *    at 0x68748 calls the selected family (Balance-6 at 0x687c0, returning through
 *    0x687c4 to 0x6877c); only after the family draw does 0x6879c-0x687a8 tail-call
 *    GameFrame_drawTimer(1) for popup -1. The complete current minigame frame has
 *    already been painted before the chapter-expiry test.
 *  - GameFrame_drawTimer @0x45108:
 *    The eight timer clips are issued through 0x4573c before 0x457c0 tests expiry.
 *    0x457d4-0x457f4 sets event bit 44, stops the chapter timer and tail-dispatches
 *    condition chunk 13. This call returns out of the minigame renderer; it does
 *    not run a second room/EventMgr Render.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

test('S13-R4-01: chapter expiry presents the complete minigame frame before retiring context', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599950,
    paused: false,
  };

  let roomRepaintQueued = false;
  let minigamePaints = [];

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    extraFunctions: ['abortRoP2Minigame', 'syncRoP2SurfaceTransitions'],
    extraScope: {
      rop2PrevWait: null,
      rop2RepaintAfterTap: async () => { roomRepaintQueued = true; },
      validateRoP2MinigameArt: () => {},
    },
  });
  const actualPaint = h.sandbox.paintRoP2Minigame;
  h.sandbox.paintRoP2Minigame = (...args) => {
    const audit = actualPaint(...args);
    minigamePaints.push({ plan: args[1], audit });
    return audit;
  };

  const mgState = stepMiniGame(createMiniGame(6, { rng: () => 0, nowMs: 10000 }), KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'balance',
    state: mgState,
    art: { images: { 'i/IMG_TIMER': [{ width: 99, height: 13 }] }, sprites: {}, texts: {} },
    clockMs: 10000,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Run the slice where the chapter timer expires
  h.sandbox.rop2GameSlice(50);

  // Process accrues the interval. The Render-owned expiry has not run yet.
  assert.equal(s.game.timer2.loaded, true, 'timer2 remains loaded until its eight clips finish');
  assert.equal(s.wait, 'minigame');

  // Native rule (MiniGame_Render @0x68620 + GameFrame_drawTimer @0x45108):
  // The minigame context must NOT be cleared before the expiry frame paint,
  // and no room repaint should be queued yet.
  assert.ok(h.sandbox.rop2Mini, 'rop2Mini must be retained right after expiry slice to paint frame');
  assert.equal(h.sandbox.rop2Mini.pendingAbort, undefined);
  assert.equal(roomRepaintQueued, false, 'room repaint must not precede the expiring minigame frame paint');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniOutcome, undefined, 'outcome not finalized before paint');

  // Now paint the scheduled frame
  h.sandbox.rop2PaintFrame({ scheduled: true });

  // Minigame frame was painted with expiry timer overlay (remainMs = 0)
  assert.equal(minigamePaints.length, 1, 'minigame frame must be painted');
  assert.equal(minigamePaints[0].audit.text.find(t => t.kind === 'roomTimer').cells, 8,
    'the actual painter emits all eight chapter cells');
  assert.equal(s.game.timer2.loaded, false, 'timer2 stopped by the post-digit expiry dispatch');
  assert.notEqual(s.wait, 'minigame');
  assert.equal(s.takeTimerExpiryPaint(), null,
    'the completed minigame paint consumes its expiry overlay; the next owner must not draw it again');

  // Context is torn down only AFTER painting
  assert.equal(h.sandbox.rop2Mini, null, 'rop2Mini disposed after expiry frame paint');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniOutcome, 'aborted');
  assert.equal(h.sandbox.canvas.dataset.rop2MiniAbort, 'timerExpiry');
});
