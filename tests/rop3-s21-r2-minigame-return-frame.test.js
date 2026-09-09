/** [P3-S21-09] Minigame teardown keeps the flushed mini image; the origin room
 *  is painted by the NEXT LoadFrame frame, not during the exit.
 *
 *  Native: MiniGame_ExitMiniGame @0x7d538 pauses the clocks (@0x7d578/
 *  @0x7d580), copies the current room into _mapToLoad (@0x7d598/0x7d59c),
 *  installs LoadFrame (@0x7d5a0) and finalizes the mini; it performs no room
 *  load or paint. MiniGame_Render @0x7dd98 calls Process @0x7ddcc and then
 *  detects the freed mini-info at @0x7ddd0-@0x7ddd8 and returns without
 *  drawing; the next LoadFrame_Process @0x6d8cc frees/reloads the origin room
 *  (@0x6d974-@0x6d978) and that frame renders it.
 *
 *  The test drives the production resolveRoP3Minigame of src/app.js over the
 *  real scene-39 session (entry function 0 requests timed mini slot 7) with the
 *  ordinary failure result.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';
import { appFunctions } from './helpers/rop3-s21-r2-source.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../src/game/rop3/minigames/native.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';

test('S21-09: minigame exit does not repaint the old room while the return loader is pending', async () => {
  let roomPaints = 0;
  const h = await sliceHost({
    scene: 39,
    ctxExtra: {
      rop3Mini: { slot: 7 },
      disposeRoP3MiniGame: () => {},
      ROP3_MG_SUC_SWITCH: SUC_SWITCH,
      ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3,
      rop3RenderRoomWithBand: async () => { roomPaints += 1; },
      rop3ResetWorldNav: () => {},
      publishRoP3VmState: () => {},
      notify: () => {},
      drainRoP3Audio: () => {},
      rop3Session: { minigameResolve: (pack) => h.s.resolveMinigame(pack) },
    },
  });
  vm.runInContext(appFunctions(['resolveRoP3Minigame']), h.c);
  const s = h.s;
  driveSession(s, (x) => x.wait === 'minigame');
  assert.equal(s.pendingRequest?.slot, 7, 'shipped scene 39 requests mini slot 7');
  h.c.rop3Mini = { slot: 7 };
  await h.c.resolveRoP3Minigame({ success: false });
  assert.equal(h.c.canvas.dataset.rop3MiniOutcome, 'failure');
  // MiniGame_ExitMiniGame only installs the lw4 loader: the exit frame keeps
  // the previously flushed mini image, so no room paint runs here.
  assert.equal(s.wait, 'loader');
  assert.equal(s._rop3Loader?.kind, 4);
  assert.equal(roomPaints, 0, 'no room paint during the mini exit frame');
  // The next loader Process frees/reloads the origin room and renders it.
  await h.pump(s._hostPumpDeadline + 10);
  assert.notEqual(s.wait, 'loader');
  assert.equal(roomPaints, 1, 'the loader frame paints the reloaded origin room');
});
