/** S18 round 2: a minigame loader hidden while its art promise completes.
 *
 * Native: MiniGame_LoadMiniGame @0x7d068 pauses only the chapter/R clocks
 * (@0x7d088-@0x7d094); LoadFrame_SetElementFunc @0x6d6f4 installs
 * MainFrame_Null @0x6dad8 for BOTH lifecycle callbacks (@0x6d71c/@0x6d728),
 * so hiding under the loader neither pauses nor re-anchors playtime.
 * GameFrame_PlaytimePause @0x4fcc4-@0x4fcec later folds the whole
 * now-start interval, including the hidden gap.
 *
 * The test executes the REAL `mountRoP3Minigame`, `rop3OnAppHide`,
 * `rop3OnAppShow` and `rop3PlaytimeSlice` sliced from src/app.js. The art
 * promise resolves successfully while the app is hidden, which is the case
 * the real loader reaches even though the native single thread would still
 * be inside LoadFrame_Process.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import * as M from '../src/game/rop3/minigames/index.js';
import * as T from '../src/game/rop3/minigames/touch.js';
import * as L from '../src/resources/rop3/touch-layout.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
const cut = (first, next) => {
  const a = src.indexOf(first);
  const b = src.indexOf(next, a + first.length);
  assert.ok(a >= 0 && b > a, `extract ${first}`);
  return src.slice(a, b);
};
const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
const layouts = L.loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
const noop = () => {};

test('S18-09: a successful art load that finishes while hidden keeps the hidden playtime', async () => {
  const epoch = 1_800_000_000_000;
  let wall = epoch + 1000;
  let resolveArt;
  const art = new Promise((resolve) => { resolveArt = resolve; });
  const session = {
    game: { playTimeMs: 0, swMissionBytes: [] },
    wait: 'minigame',
    pendingRequest: { type: 'minigame', slot: 6, backImgIdx: -1 },
    pauseRoP3Timers: noop,
    bankRoP3Timers: noop,
    advanceParticleClock: noop,
  };
  const clock = createRoP3PlayClock();
  const dataset = {};
  const globals = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: true, rop3Mini: null,
    rop3PumpLastTs: 1000, rop3FramePeriodMs: 50,
    rop3PumpWallLastMs: epoch + 1000, rop3PumpPerfLastMs: 1000, rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => wall, rop3MonotonicNow: () => wall - epoch,
    rop3PlayClock: clock, playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3: { session },
    rop3Host: {
      audio: { suspend: noop, resume: noop, handle: noop }, saves: {}, front: { hideNotify: noop },
      select: { paint: noop },
    },
    rop3HostBoundary: { flush: noop },
    rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
    rop3Session: {
      minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }),
      minigameBankClock: noop, pauseRoP3Timers: noop, minigameResolve: noop,
    },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}),
    ensureRoP3MiniArt: () => art, warmRoP3MinigameArt: noop,
    createRoP3MiniGame: M.createMiniGame,
    createRoP3Stu: () => ({ initWithResource: noop, setPage: noop, attachPage: noop, page: () => ({ zones: [] }) }),
    rop3MiniStuPages: () => ({ set: [4], attach: [] }),
    rop3MiniPointTimeKey: T.pointTimePressKey, TOUCH_PRESS: L.TOUCH_PRESS,
    ROP3_MG_KEY: M.KEY, ROP3_MG_POPUP: M.POPUP,
    rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniFrame: M.miniFrame, rop3MiniTouch: M.miniTouch, rop3MiniTextFn: () => '',
    publishRoP3MiniState: noop, publishRoP3VmState: noop, resolveRoP3Minigame: noop,
    canvas: { dataset },
  };
  const context = hostContext(vm, globals, [
    functionSource('mountRoP3Minigame'),
    functionSource('rop3PlaytimeSlice'),
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);
  context.mountRoP3Minigame();
  assert.ok(context.rop3Mini, `mount: ${dataset.rop3MiniError ?? 'no mini'}`);
  assert.equal(context.rop3Mini.loading, true);

  // Hide 120 ms after the last pump sample while the loader still owns the
  // frame; the art promise then completes successfully in the background.
  wall = epoch + 1120;
  context.rop3OnAppHide();
  assert.equal(context.rop3Mini.hiddenLoaderOwner, true,
    'the hide-time owner is the LoadFrame pair, not the promise that settles later');
  wall = epoch + 2000;
  resolveArt({});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(context.rop3Mini.loading, false, 'the background load completed while hidden');

  // Return 10 s after the hide. MainFrame_Null never sampled playtime, so the
  // whole interval from the last pump sample through show belongs to it.
  wall = epoch + 11120;
  context.rop3OnAppShow();
  assert.equal(context.rop3PlayWallPendingMs, 10120,
    '120 ms hide tail + 10000 ms hidden interval stay pending');
  context.rop3PlaytimeSlice(10120 + 50);
  playtimePauseRoP3(clock, session.game, 1);
  assert.equal(session.game.playTimeMs, 10170,
    'the next sampled slice banks hide tail + hidden gap + frame (native now-start)');
});
