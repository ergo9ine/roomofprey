/**
 * S07-R2-05: Fresh-game resource loading is omitted from the playtime clock.
 *
 * Native reference:
 * - LoadFrame_Process @0x6d8cc:
 *   The normal loadWhat=3 arm calls MainMenu_freeRes at 0x6d964,
 *   GameFrame_PlaytimeStart at 0x6d968, then GameFrame_loadRes at 0x6d96c.
 *   The start stamp precedes resource loading.
 * - GameFrame_PlaytimeStart @0x4fd30:
 *   0x4fd3c reads MC_knlCurrentTime and 0x4fd40 writes the 64-bit start stamp at GameFrame+0x60.
 *   GameFrame_PlaytimePause(1) 0x4fcc4..0x4fcec later folds now-stamp into _lPlayTime.
 *   The real fresh-game initialization leaves +0x68 unpaused (0).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP3PlayClock,
  playtimeStartRoP3,
  playtimeAdvanceRoP3,
  playtimePauseRoP3,
} from '../src/game/rop3/saves3.js';
import { createRoP3RunDriver } from '../src/ui/rop3/index.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('S07-R2-05: Fresh-game resource loading time counts toward playtime clock (2000 ms load + 50 ms play = 2050 ms)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

  // Extract startRoP3Run and rop3PlaytimeSlice from app.js
  const startMatch = appSrc.match(/async function startRoP3Run\(mode\) \{([\s\S]*?)\n    \}/);
  assert.ok(startMatch, 'startRoP3Run must be present in src/app.js');

  const sliceMatch = appSrc.match(/function rop3PlaytimeSlice\(dtMs\) \{([\s\S]*?)\n    \}/);
  assert.ok(sliceMatch, 'rop3PlaytimeSlice must be present in src/app.js');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let finishLoad = null;

  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
  };

  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };

  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => {
      finishLoad = resolve;
    }),
    resetRun: () => {
      playClock.paused = 0;
      playClock.runMs = 0;
    },
    audio: {},
    title: { unmount: () => {} },
  });

  const canvas = { dataset: {} };
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null },
    canvas,
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
  };

  const startRoP3Run = new Function('ctx', `with (ctx) {
    return async function startRoP3Run(mode) {
      ${startMatch[1]}
    };
  }`)(ctx);

  const rop3PlaytimeSlice = new Function('ctx', `with (ctx) {
    return function rop3PlaytimeSlice(dtMs) {
      ${sliceMatch[1]}
    };
  }`)(ctx);

  // Start fresh game (mode 'new')
  const startPromise = startRoP3Run('new');

  // Simulate 40 timer deliveries of 50 ms each (= 2000 ms total load time) during resource loading
  for (let i = 0; i < 40; i += 1) {
    rop3PlaytimeSlice(50);
  }

  // Complete resource loading
  finishLoad({ mapId: 0 });
  await startPromise;

  assert.equal(ctx.rop3GameStarted, true, 'Game must be marked started after startup');

  // 1 slice of 50 ms gameplay
  rop3PlaytimeSlice(50);

  // Fold playtime (e.g. quick save, menu open or pause: GameFrame_PlaytimePause(1))
  playtimePauseRoP3(playClock, game, 1);

  // Native rule (LoadFrame_Process @0x6d968 PlaytimeStart precedes loadRes @0x6d96c):
  // 2000 ms loading time + 50 ms gameplay must fold into playTimeMs = 2050 ms.
  assert.equal(
    game.playTimeMs,
    2050,
    `Playtime must include resource loading time: expected 2050 ms, got ${game.playTimeMs} ms`
  );
});

test('S07-R2-05: load time folded once at PlaytimePause is not charged again by the next pump (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  const started = api.startRoP3Run('new');
  wall = 1025;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 25, 'PlaytimeStart @0x4fd30 through load end folds 25 ms once');

  wall = 1050;
  api.rop3Pump(1050);
  playtimePauseRoP3(playClock, game, 1);
  // The pump's wall delta is 50 ms (1000..1050) and already contains the 25 ms
  // load. Native folds that load once, so the pause total is 50, not 75.
  assert.equal(game.playTimeMs, 50, `next pump must not count the load again, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-05: start between pump deliveries excludes pre-start interval (start 1015, end 1025, pause 1050 = 35 ms) (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  // Previous pump finished at 1000. Fresh run starts at 1015 (unaligned).
  wall = 1015;
  const started = api.startRoP3Run('new');
  wall = 1025;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 10, 'PlaytimeStart @0x4fd30 (1015) through load end (1025) folds 10 ms');

  wall = 1050;
  api.rop3Pump(1050);
  playtimePauseRoP3(playClock, game, 1);
  // Interval 1015..1050 is 35 ms total. At base commit fc6984d828fab95e213d876999222382bf420c12,
  // pre-start 1000..1015 was not excluded, giving 50 ms.
  assert.equal(game.playTimeMs, 35, `playtime must be 35 ms from start 1015 to 1050, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

test('S07-R2-05: start between pump deliveries with pump during loading folds each interval once (start 1015, mid 1050, end 1075, final 1100 = 85 ms) (0x6d968, 0x4fd30, 0x4fcc4)', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const take = (re, label) => {
    const body = appSrc.match(re);
    assert.ok(body, `${label} is present in src/app.js`);
    return body[0];
  };
  const startSrc = take(/async function startRoP3Run\(mode\) \{[\s\S]*?\n    \}/, 'startRoP3Run');
  const sliceSrc = take(/function rop3PlaytimeSlice\(dtMs\) \{[\s\S]*?\n    \}/, 'rop3PlaytimeSlice');
  const pumpSrc = take(/function rop3Pump\(ts\) \{[\s\S]*?\n    \}/, 'rop3Pump');

  const game = { playTimeMs: 0 };
  const playClock = createRoP3PlayClock();
  let wall = 1000;
  let finishLoad = null;
  const session = {
    game,
    profile: { endings: [0, 0, 0, 0] },
    elementEnterSeq: () => 0,
    resetRoP3Run: () => {},
    _hostPumpDeadline: 1000,
  };
  const saves = {
    loadRun: () => null,
    hasRunSave: () => false,
    writeFreshRun: () => {},
    freshRunBag: () => [],
    quickSavePopup: null,
  };
  const runDriver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => new Promise((resolve) => { finishLoad = resolve; }),
    resetRun: () => { playClock.paused = 0; playClock.runMs = 0; },
    audio: {},
    title: { unmount: () => {} },
  });
  const ctx = {
    rop3GameStarted: false,
    rop3StartInFlight: false,
    rop3LoadingRes: false,
    rop3LoadAccruedMs: 0,
    rop3PlayWallCreditMs: 0,
    rop3: { session },
    rop3PlayClock: playClock,
    rop3Host: { saves, title: { mount: () => {} }, audio: { poll() {} } },
    rop3RunDriver: runDriver,
    rop3Shell: { leaf: null, menu: null, front: null, collection: null, titleLeaf: null },
    canvas: { dataset: {} },
    rop3SyncElementFrameRate: () => {},
    notify: () => {},
    playtimeStartRoP3,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    performance: { now: () => wall },
    Date: { now: () => wall },
    rop3WallNow: () => wall,
    rop3PumpLastTs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3FramePeriodMs: 50,
    rop3AppHidden: false,
    rop3Mini: null,
    rop3SliceBusy: false,
    gate: { isCurrent: () => true },
    token: 1,
    requestAnimationFrame: () => {},
    rop3PaintFrame: () => {},
    rop3GameSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
  };
  const api = new Function('ctx', `with (ctx) {
    ${sliceSrc}
    ${startSrc}
    ${pumpSrc}
    return { startRoP3Run, rop3PlaytimeSlice, rop3Pump };
  }`)(ctx);

  wall = 1015;
  const started = api.startRoP3Run('new');
  // Pump during loading at 1050
  wall = 1050;
  api.rop3Pump(1050);

  // Load completes at 1075
  wall = 1075;
  finishLoad({ mapId: 0 });
  await started;
  assert.equal(playClock.runMs, 60, 'PlaytimeStart (1015) through load completion (1075) folds 60 ms');

  // Final pump at 1100
  wall = 1100;
  api.rop3Pump(1100);
  playtimePauseRoP3(playClock, game, 1);
  // Total interval 1015..1100 is 85 ms. At base commit fc6984d828fab95e213d876999222382bf420c12,
  // pre-start interval was charged, giving 100 ms.
  assert.equal(game.playTimeMs, 85, `playtime must be 85 ms, got ${game.playTimeMs}`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

