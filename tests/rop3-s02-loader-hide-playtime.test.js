/** ORIGINAL-BUG P3-S02-R2-01: Hiding during minigame loader drops elapsed playtime on resume.
 *
 * Native references:
 *  - MiniGame_LoadMiniGame @0x7d068 selects LoadFrame 6 (0x7d0b4) without calling GameFrame_PlaytimePause.
 *  - LoadFrame_SetElementFunc @0x6d720-0x6d730 installs MainFrame_Null (@0x6dad8) for both show and hide callbacks.
 *  - MainFrame_HideNotify @0x6e5f4 and MainFrame_ShowNotify @0x6e5c0 invoke installed callbacks, so with null callbacks neither touches playtime anchor.
 *  - GameFrame_PlaytimePause @0x4fc94 (0x4fcc4-0x4fcec) adds current wall time minus frame+0x60 anchor into _lPlayTime when next paused.
 *    The hidden interval therefore counts into persisted playtime.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { functionSource, hostContext, objectMethodSource } from './helpers/rop3-s18-host.js';

const noop = () => {};

function createLoaderHost({ initialWall = 100000, initialPlayMs = 2000 } = {}) {
  const clock = createRoP3PlayClock();
  clock.runMs = initialPlayMs;
  clock.paused = 0;
  const game = { playTimeMs: 0 };
  const dataset = {};
  let currentWall = initialWall;

  const mini = {
    loading: true,
  };

  const globals = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3GameStarted: true,
    rop3Mini: mini,
    rop3PumpLastTs: 0,
    rop3FramePeriodMs: 50,
    rop3PumpWallLastMs: initialWall,
    rop3PumpPerfLastMs: initialWall,
    rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3WallNow: () => currentWall,
    rop3MonotonicNow: () => currentWall,
    rop3PlayClock: clock,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    rop3: { session: { game, advanceParticleClock: noop, pauseRoP3Timers: () => true } },
    rop3Host: { audio: { suspend: noop, resume: noop } },
    rop3Shell: { menu: null, leaf: null },
    canvas: { dataset },
  };

  const context = hostContext(vm, globals, [
    `globalThis.rop3Session = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`,
    functionSource('rop3PauseOwnerClocks'),
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);

  return {
    hide: context.rop3OnAppHide,
    show: context.rop3OnAppShow,
    pause: () => context.rop3PauseOwnerClocks(),
    setWall: (ms) => { currentWall = ms; },
    clock,
    game,
    context,
  };
}

test('S02-01: playtime continues across hide/show while minigame loader is active', () => {
  // Start at wall 100000 with 2000 ms accumulated runMs
  const host = createLoaderHost({ initialWall: 100000, initialPlayMs: 2000 });

  // Hide at 102000 (hideTail = 2000)
  host.setWall(102000);
  host.hide();

  // Stay hidden for 60000 ms, show at 162000 (hiddenGap = 60000)
  host.setWall(162000);
  host.show();

  // On pause, playtime should include the initial 2000ms + 2000ms hideTail + 60000ms hiddenGap = 64000ms
  host.pause();
  assert.equal(host.game.playTimeMs, 64000, 'playtime must include hidden duration during minigame loading');
});

test('S02-01: playtime continues across hide/show when minigame load finishes while hidden', () => {
  const host = createLoaderHost({ initialWall: 100000, initialPlayMs: 2000 });

  // Hide at 102000 (hideTail = 2000)
  host.setWall(102000);
  host.hide();

  // Async load finishes while hidden: MiniGame_SetElementFunc leaves playtime running
  host.context.rop3Mini.loading = false;

  // Stay hidden for 60000 ms, show at 162000 (hiddenGap = 60000)
  host.setWall(162000);
  host.show();

  // On pause, playtime should include initial 2000ms + 2000ms hideTail + 60000ms hiddenGap = 64000ms
  host.pause();
  assert.equal(host.game.playTimeMs, 64000, 'playtime must include hidden duration even when load completes while hidden');
});
