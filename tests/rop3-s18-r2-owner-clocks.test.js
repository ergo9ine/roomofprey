/** S18 round 2: opening an owner banks the running clocks at the call instant.
 *
 * Native: GameMenu_OnMsgOpen @0x59108 runs the capture draw, then
 * TimerPause(1) @0x59188, RTimerPause(1) @0x59190 and PlaytimePause(1)
 * @0x59198. Each pause samples MC_knlCurrentTime INSIDE the call
 * (GameFrame_TimerPause @0x50120-@0x50138, GameFrame_PlaytimePause
 * @0x4fcc4-@0x4fcec). MissionMenu_OnMsgOpen @0x87a94/@0x87a9c/@0x87acc and
 * TimeLine_OnMsgOpen @0x54fb8/@0x54ff0-@0x54ff8 are the same trio.
 *
 * The tests execute the REAL `rop3OpenGameMenu`, `rop3PauseOwnerClocks` and
 * the REAL `rop3Session.pauseRoP3Timers` seam sliced from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { functionSource, objectMethodSource, hostContext } from './helpers/rop3-s18-host.js';

const EPOCH = 1_800_000_000_000;
const noop = () => {};

function quietSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function menuHost(s, { wallAt, capture = async () => ({}), roomPending = 10, playPending = 10, pumpWallLast = EPOCH }) {
  const playClock = createRoP3PlayClock();
  const dataset = {};
  const globals = {
    gate: { isCurrent: () => true }, token: 1,
    canvas: { dataset },
    rop3: { session: s, captureGameMenuSnapshot: capture },
    rop3GameMenu: { cur: 0, count: 5 },
    rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    ROP3_GM_TABS: ['char', 'keyword', 'timeline', 'opt', 'sys'],
    tabStripHitMap: () => [1, 2, 3, 4, 5],
    createGmUiMachine: () => ({ changeGmUiState: noop, gmUiState: 1 }),
    createPaperMachine: () => ({ changePaperState: noop, isMoving: () => false, drawPaper: () => ({ events: [] }) }),
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0],
    rop3SelectPopupLive: () => false,
    rop3GameStarted: true,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3RoomWallPendingMs: roomPending,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: playPending,
    rop3PumpWallLastMs: pumpWallLast,
    rop3PumpPerfLastMs: EPOCH,
    rop3WallNow: () => (typeof wallAt === 'function' ? wallAt() : wallAt),
    rop3MonotonicNow: () => (typeof wallAt === 'function' ? wallAt() : wallAt),
  };
  const context = hostContext(vm, globals, [
    `globalThis.rop3Session = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`,
    functionSource('rop3PauseOwnerClocks'),
    functionSource('rop3OpenGameMenu'),
  ]);
  return { context, dataset, playClock, globals };
}

test('S18-04: GameMenu_OnMsgOpen banks chapter/R/playtime through the actual open instant', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 1000, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 20000, elapsedMs: 40, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const h = menuHost(s, { wallAt: EPOCH + 25 });
  playtimeAdvanceRoP3(h.playClock, 1000);

  assert.equal(h.context.rop3OpenGameMenu(), 'open');
  await new Promise((resolve) => setImmediate(resolve)); // the pauses follow the completed capture draw
  // The pump had banked 10 ms; the menu opens 25 ms after that sample.
  assert.equal(s.game.timer2.elapsedMs, 1035, 'TimerPause(1) @0x59188 banks 10+25 ms');
  assert.equal(s.game.rTimer.elapsedMs, 75, 'RTimerPause(1) @0x59190 banks the same tail');
  assert.equal(s.game.timer2.paused, true, 'chapter clock frozen at the owner entry');
  assert.equal(s.game.rTimer.paused, true, 'R clock frozen at the owner entry');
  assert.equal(s.game.playTimeMs, 1035, 'PlaytimePause(1) @0x59198 folds through the boundary');
  assert.equal(h.playClock.paused, 1, 'playtime frozen at the owner entry');
  assert.equal(h.dataset.rop3Menu, 'open');
});

test('S18-04: the delayed playtime slice cannot drop or double-charge the menu-open interval', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const h = menuHost(s, { wallAt: EPOCH + 25 });
  playtimeAdvanceRoP3(h.playClock, 500);
  h.context.rop3OpenGameMenu();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.game.playTimeMs, 535, 'the open boundary folded 10 pending + 25 tail');
  // The next pump's generic pause slice must be a no-op, not a second fold.
  const context = hostContext(vm, {
    rop3GameStarted: true,
    rop3Shell: { menu: {}, leaf: null },
    rop3Host: { saves: {} },
    rop3PlayClock: h.playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3: { session: s },
    canvas: { dataset: {} },
  }, [functionSource('rop3PlaytimeSlice')]);
  context.rop3PlaytimeSlice(50);
  assert.equal(s.game.playTimeMs, 535, 'delayed slice keeps the banked time (no double fold)');
  assert.equal(h.playClock.paused, 1, 'still paused');
});

test('S18-04: MissionMenu/TimeLine entries call the same owner-entry pause seam', () => {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const at = source.indexOf("if (kind === 'mission' || kind === 'timeline') rop3PauseOwnerClocks();");
  assert.ok(at > 0, 'rop3OpenLeaf pauses mission/timeline at the owner-entry call');
  assert.ok(source.indexOf('function rop3PauseOwnerClocks()') < at);
});

// GameMenu_OnMsgOpen @0x59160/0x59174 completes the capture draw + blur
// BEFORE TimerPause @0x5918c, RTimerPause @0x59194 and PlaytimePause @0x5919c,
// and nothing else runs on the single native thread in between. Baseline at
// 1000, menu key at 1025, the (successful) capture finishes at 1075: the
// pauses sample 1075 and bank 75 ms (a pause at the open instant banks 25).
test('S18-04: a deferred successful capture completes before the pauses sample the clock', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  let wall = EPOCH + 1025;
  let finishCapture;
  const h = menuHost(s, {
    wallAt: () => wall,
    roomPending: 0,
    playPending: 0,
    pumpWallLast: EPOCH + 1000,
    capture: () => new Promise((resolve) => { finishCapture = () => { wall = EPOCH + 1075; resolve({}); }; }),
  });
  assert.equal(h.context.rop3OpenGameMenu(), 'open');
  assert.equal(s.game.timer2.paused, false, 'no pause before the capture draw has completed');
  assert.equal(s.game.timer2.elapsedMs, 0, 'nothing is banked at the open instant');
  assert.equal(s._hostFrameInFlight, true, 'no pump slice may run inside the open call');
  finishCapture();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.game.timer2.elapsedMs, 75, 'TimerPause(1) @0x5918c samples after the capture (1075-1000)');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.playTimeMs, 75, 'PlaytimePause(1) @0x5919c samples after the capture');
  assert.equal(h.playClock.paused, 1);
  assert.equal(s._hostFrameInFlight, false, 'the frame latch is released once the owner is entered');
});

