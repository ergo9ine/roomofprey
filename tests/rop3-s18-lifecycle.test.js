/** S18 pack-3 lifecycle clocks: hide/show, minigame ctx clock, particles and
 *  the pause boundary.
 *
 * Every behaviour is driven through the REAL host functions sliced from
 * `src/app.js` (never a re-typed copy) plus the real VM / minigame / particle
 * modules. Native anchors:
 *  - GameFrame_HideNotify @0x50180 / GameFrame_ShowNotify @0x50154 pause and
 *    resume playtime/chapter/R only (0x5018c/0x50194/0x5019c and
 *    0x50164/0x5016c/0x50174), never the MiniGame ctx clock.
 *  - MiniGame_SetElementFunc @0x7d3a8 installs those two notify functions
 *    (GOT +0x768 = 0x50180 / +0x8dc = 0x50154), not MiniGame_TimerPause.
 *  - MiniGame_TimerPause @0x790f8 banks ctx+0x60 only when called explicitly;
 *    Press_drawTimer @0x7c0d0/0x7c0f0 reads the wall clock (MC_knlCurrentTime).
 *  - EventMgr_OnMsgEvent @0x41f54 installs sound-only MainFrame_GameHideNotifySM
 *    @0x6e568 / GameShowNotifySM @0x6e534 (0x41f8c/0x41f9c); EventMgr_ShowNotify
 *    @0x42924 and HideNotify @0x42958 are dead code. EventMgr keeps chapter/R
 *    paused while playtime and STimer continue running.
 *  - ParticleOnIdle @0x85a78 keeps its +0x38 wall anchor; GameFrame_ShowNotify
 *    never calls Objects_makeParTimeReset.
 *  - QuickSave_OnMsgOpen @0x53128/0x53130/0x53138 samples the clock inside the
 *    pause trio (GameFrame_TimerPause @0x5011c-0x50138).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import {
  createMiniGame, timerRemaining, POPUP, KEY,
  miniFrame, miniKeyPressed, miniKeyReleased, miniTouch,
} from '../src/game/rop3/minigames/index.js';
import { particleOpen, particleGenerate, particleOnIdle } from '../src/game/rop3/particle3.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { functionSource, objectMethodSource, hostContext } from './helpers/rop3-s18-host.js';

const ROOT = new URL('../', import.meta.url);
const noop = () => {};

function quietMap() {
  return {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
}

function quietSession() {
  const s = new RoP3GameSession({
    maps: [quietMap()], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** The production hide/show pair, with the real VM behind the host seams. */
function lifecycleHost(session, mini = null, initialWallLast = 0) {
  const clock = createRoP3PlayClock();
  const dataset = {};
  const globals = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: true, rop3Mini: mini,
    rop3PumpLastTs: 5000, rop3PumpCarry: 0, rop3FramePeriodMs: 50, rop3SliceBusy: false,
    rop3PumpWallLastMs: initialWallLast, rop3PumpPerfLastMs: initialWallLast, rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => Math.trunc(Date.now()),
    rop3MonotonicNow: () => Math.trunc(Date.now()),
    rop3PlayClock: clock,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    rop3: { session, paintAcquisition: noop },
    rop3Host: { audio: { suspend: noop, resume: noop, handle: noop }, saves: {}, select: { paint: noop } },
    rop3HostBoundary: { flush: noop },
    rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
    canvas: { dataset },
    ROP3_MG_POPUP: POPUP,
    ROP3_MG_KEY: KEY,
    rop3MiniFrame: miniFrame,
    rop3MiniKeyPressed: miniKeyPressed,
    rop3MiniKeyReleased: miniKeyReleased,
    rop3MiniTouch: miniTouch,
    rop3MiniTextFn: () => '',
    resolveRoP3Minigame: noop,
    disposeRoP3MiniGame: noop,
    publishRoP3MiniState: noop,
    publishRoP3VmState: noop,
    mountRoP3Minigame: noop,
    syncRoP3SelectMount: noop,
    rop3PaintFrame: noop,
    rop3GameMenuSlice: noop,
    rop3QuickMenuSlice: noop,
    rop3NotebookSlice: noop,
    rop3MissionPopSlice: noop,
    rop3QuickSaveBandSlice: noop,
    rop3RenderRoomWithBand: async () => {},
    rop3PaintRoomAndDialogue: async () => {},
    rop3SelectFrameNo: 0,
    requestAnimationFrame: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: noop,
    rop3Fx: {},
    rop3PaintWaitOverlays: noop,
  };
  const context = hostContext(vm, globals, [
    `globalThis.rop3Session = ({
      ${objectMethodSource('rop3Session', 'pauseRoP3Timers')},
      ${objectMethodSource('rop3Session', 'minigameAdvanceClock')},
      ${objectMethodSource('rop3Session', 'minigameBankClock')},
      ${objectMethodSource('rop3Session', 'minigameResolve')},
    });`,
    functionSource('resolveRoP3Minigame'),
    functionSource('rop3MiniStep'),
    functionSource('rop3PlaytimeSlice'),
    functionSource('rop3GameSlice'),
    functionSource('rop3Pump'),
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);
  return {
    hide: context.rop3OnAppHide,
    show: context.rop3OnAppShow,
    pump: context.rop3Pump,
    step: context.rop3MiniStep,
    slice: context.rop3GameSlice,
    context, dataset, clock,
  };
}

const at = (ms, fn) => {
  const real = Date.now;
  Date.now = () => ms;
  try {
    const out = fn();
    // The pack-3 timer callback is asynchronous now (S18-01): keep the wall
    // stub in place until the whole Process/Render/flush callback settles.
    if (out && typeof out.then === 'function') return out.finally(() => { Date.now = real; });
    Date.now = real;
    return out;
  } catch (error) {
    Date.now = real;
    throw error;
  }
};

test('S18-01: the minigame ctx clock spends the hidden wall interval (room clocks do not)', () => {
  // Slot 7 sets an 8000 ms timer at ctx time 1000. At hide=1100 the remaining
  // is 7900; the APK keeps the wall anchor, so show at 11100 renders -2100.
  const state = createMiniGame(7, { nowMs: 1100, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.nowMs = 1100;
  state.timer = { durationMs: 8000, startMs: 1000, accumMs: 0, paused: false };
  assert.equal(timerRemaining(state, 1100), 7900);
  const mini = { slot: 7, loading: false, state, clockMs: 1100, wallPendingMs: 0 };
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 90, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, mini);

  at(1100, () => host.hide());
  assert.equal(s.game.timer2.paused, true, 'GameFrame_HideNotify pauses the chapter clock');
  at(11100, () => host.show());
  assert.equal(mini.wallPendingMs, 10000, 'the whole hidden interval goes to the minigame clock');
  assert.equal(timerRemaining(state, mini.clockMs + mini.wallPendingMs), -2100);
  assert.equal(s.game.timer2.elapsedMs, 90, 'the hidden gap is never charged to the room clock');
});

test('S18-01: hide 1120 / show 2120 / sample 2170 banks 170 ms chapter clock and leaves 8830 ms minigame remaining', () => {
  // Shipped scene 22 arms 100 s at VFS 4033781 and launches slot 6 with 10000 ms.
  // Sample 1100, hide 1120, show 2120, next sample 2170:
  // ARM banks 20 ms at hide, pauses while hidden (1000 ms), then next frame adds 50 ms.
  // Chapter clock banks 100 + 20 + 50 = 170 ms.
  // Minigame clock spends 100 + 20 (hide tail) + 1000 (hidden) + 50 (frame) = 1170 ms -> leaves 8830 ms.
  const state = createMiniGame(6, { nowMs: 1100, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.nowMs = 1100;
  state.timer = { durationMs: 10000, startMs: 1000, accumMs: 0, paused: false };
  assert.equal(timerRemaining(state, 1100), 9900);
  const mini = { slot: 6, loading: false, state, clockMs: 1100, wallPendingMs: 0 };
  const s = quietSession();
  s.wait = 'minigame';
  s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, mini, 1100);

  at(1120, () => host.hide());
  assert.equal(s.game.timer2.paused, true, 'chapter clock paused at hide');
  assert.equal(s.game.timer2.elapsedMs, 120, 'banks 20 ms hide tail into chapter clock');
  assert.equal(mini.wallPendingMs, 20, 'minigame pending retains 20 ms hide tail');

  at(2120, () => host.show());
  assert.equal(s.game.timer2.paused, false, 'unpaused at show');
  assert.equal(mini.wallPendingMs, 1020, '1000 ms hidden gap added to minigame clock');
  assert.equal(s.game.timer2.elapsedMs, 120, 'hidden gap never charged to room clock');

  // Next sample at 2170: 50 ms elapsed
  const wallDt = 50;
  mini.wallPendingMs += wallDt;
  assert.equal(mini.wallPendingMs, 1070);
  mini.clockMs += mini.wallPendingMs;
  mini.wallPendingMs = 0;
  assert.equal(timerRemaining(state, mini.clockMs), 8830, 'slot 6 leaves 8830 ms (not 8850 ms)');

  // Room frame slice at 2170:
  const sliceWallMs = 50;
  host.context.rop3Session.minigameAdvanceClock(sliceWallMs);
  assert.equal(s.game.timer2.elapsedMs, 170, 'chapter clock reaches 170 ms (not 1150 ms)');
});

test('S18-02: an app show leaves EventMgr-paused chapter/R clocks paused; playtime keeps running', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 90, paused: true, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 20000, elapsedMs: 40, paused: true, loaded: true, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  s.wait = 'dialogue'; // EventMgr owns the frame
  s.dialogue = { dwell: 9999 };
  const host = lifecycleHost(s);

  at(1100, () => host.hide());
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.rTimer.paused, true);

  at(2100, () => host.show());
  assert.equal(s.game.timer2.paused, true, 'MainFrame_GameShowNotifySM leaves chapter clock paused');
  assert.equal(s.game.rTimer.paused, true, 'MainFrame_GameShowNotifySM leaves R clock paused');
  assert.equal(s.game.timer2.elapsedMs, 90, 'the hidden interval stays uncharged');
  assert.equal(s.game.rTimer.elapsedMs, 40, 'R elapsed stays uncharged');

  for (let i = 0; i < 3; i += 1) s.tick(1000); // three seconds of dialogue
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.game.timer2.elapsedMs, 90, 'dialogue ticks do not advance chapter clock');
  assert.equal(s.game.rTimer.elapsedMs, 40, 'dialogue ticks do not advance R clock');

  // Playtime kept running during the 1000 ms hidden interval:
  const game = { playTimeMs: 0 };
  playtimePauseRoP3(host.clock, game, 1);
  assert.equal(game.playTimeMs, 1000, 'playtime keeps running while hidden under EventMgr (1000 ms)');
});

test('S18-02: STimer countdown keeps running while hidden under select; auto-confirms on timeout', () => {
  const s = quietSession();
  s.wait = 'select';
  s.select = {
    id: 1,
    rows: 2,
    options: [{ labelTextId: 1, labelText: 'A' }, { labelTextId: 2, labelText: 'B' }],
    switchBase: 10,
    timerTotalSec: 5,
    timerLimitMs: 5000,
    timerElapsedMs: 4000, // 1000 ms remaining
    timerPaused: false,
    selected: 0,
    confirmed: false,
    closePhase: 0,
  };
  const host = lifecycleHost(s);

  at(1000, () => host.hide());
  // 1000 ms pass while hidden:
  at(2000, () => host.show());

  assert.equal(s.select.timerElapsedMs, 5000, 'STimer advanced by 1000 ms hidden gap');
  // S10-01-R3 / S19-06 / S18-05: MainFrame_GameShowNotifySM @0x6e534 is sound-only: the show callback confirms nothing.
  assert.equal(s.select.closePhase, 0, 'GameShowNotifySM @0x6e534 does not confirm the expired choice');
  assert.equal(s.select.confirmed, false, 'the show callback does not call setSelectOkKey');
  // The first resumed drawSelect -> drawSTimer (@0x48e88-@0x48ea4) commits it; the MainFrame word of
  // that frame (Process makes it 2, even) takes the @0x493f8-@0x4941c tail step 1 -> 2.
  s._mainFrameCount = 1;
  s.tick(50);
  assert.equal(s.select.confirmed, true, 'the next drawSTimer @0x48e88 confirms the cursor row');
  assert.equal(s.select.closePhase, 2, 'STimer expired and auto-confirmed on the first resumed frame');
});

test('S18-02: GameMenu sound-only show keeps chapter clock paused; closed menu resume edge restamps to 90 ms', () => {
  // GameMenu_OnMsgOpen @0x59108 installs sound-only MainFrame_GameShowNotifySM
  // @0x6e534 / GameHideNotifySM @0x6e568 through GOT +0x704/+0x43c.
  // The menu-paused chapter clock stays paused across hide/show; closing the
  // menu returns to room idle, whose resume edge restamps the anchor and keeps
  // elapsed at 90 ms (does not charge the first 50 ms frame to 140 ms).
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 90, paused: true, loaded: true, style: 1 };
  const shell = { menu: { ui: {}, paper: {} }, leaf: null };
  const host = lifecycleHost(s);
  host.context.rop3Shell = shell;

  at(1100, () => host.hide());
  assert.equal(s.game.timer2.paused, true);
  at(2100, () => host.show());
  assert.equal(s.game.timer2.paused, true, 'MainFrame_GameShowNotifySM leaves chapter clock paused');
  assert.equal(s.game.timer2.elapsedMs, 90, 'elapsed stays 90 ms');

  // Menu closes, room idle resumes (GameFrame_Process resume edge):
  shell.menu = null;
  s.tick(50); // first room-idle frame after menu close
  assert.equal(s.game.timer2.elapsedMs, 90, 'resume edge restamps anchor; elapsed stays 90 ms (not 140 ms)');
  assert.equal(s.game.timer2.paused, false, 'clock is running again');
});

let shippedScenario;
function shippedScene(id) {
  shippedScenario ??= loadRoP3Scenario(JSON.parse(fs.readFileSync(new URL('public/assets3/maps.json', ROOT), 'utf8')));
  return shippedScenario.byScene.get(id);
}

function runningSelect() {
  // Shipped scene 1/function 2: op90 [10,1,44,45,46,1].
  const op = decodeRoP3FunctionChunk(shippedScene(1).functions.chunks.find((c) => c.id === 2).hex)
    .find((ins) => ins.opcode === 90 && ins.operands[0] === 10);
  assert.ok(op);
  const s = quietSession();
  s.execute({ id: 2, pc: 0 }, op);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // first drawSelect resumes STimer
  s.advanceGameTime(4000);
  assert.equal(s.select.timerElapsedMs, 4000);
  return s;
}

test('S18-02: a shipped op3 camera tail with an empty queue retains EventMgr ownership across hide/show', async () => {
  // EventMgr_tickEvent @0x4bf6c-0x4bf80 stays busy until Map_isCameraMoving
  // clears. No GameFrame_SetElementFunc, hence the sound-only notify pair.
  const chunk = shippedScene(2).functions.chunks.find((c) => c.id === 25);
  assert.equal(chunk.hex, '036d00c50005'); // also referenced by shipped scene 2 condition 18
  const manifest = JSON.parse(fs.readFileSync(new URL('public/assets3/manifest.json', ROOT), 'utf8'));
  const record = manifest.records.find((r) => r.name === 'mt/IMG_M_01');
  const image = manifest.images.find((im) => im.id === record.imageIds[0]);
  assert.deepEqual([image.width, image.height], [240, 280]);
  const map = {
    ...quietMap(),
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, hex: chunk.hex }] },
  };
  const s = new RoP3GameSession({ maps: [map], sprites: [],
    imageDimensions: new Map([[0, { w: image.width, h: image.height }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0); // real interpreter drains op3 and raises postDrain's camera tail
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.screenFx.cameraTail, true);
  assert.equal(s.funcQueue.length, 0);
  s.game.timer2 = { limitMs: 30000, elapsedMs: 90, paused: true, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 20000, elapsedMs: 40, paused: true, loaded: true, style: 0 };
  const host = lifecycleHost(s, null, 1000);
  at(1100, () => host.hide());
  at(2100, () => host.show());
  assert.equal(s.game.timer2.paused, true, 'camera tail must not install the GameFrame show callback');
  assert.equal(s.game.rTimer.paused, true);
  assert.equal(host.clock.runMs, 1100, 'EventMgr playtime includes the unsampled hide tail');
  host.context.rop3PumpLastTs = 2100;
  at(2150, () => host.pump(2150));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(host.dataset.rop3HostError, undefined);
  assert.equal(s.game.timer2.elapsedMs, 90, 'the event completion frame cannot charge the paused interval');
});

for (const owner of ['dialogue', 'GameMenu']) {
  test(`S18-02: ${owner} particles retain pending, hide-tail and hidden wall time`, async () => {
    // ParticleOnIdle @0x85f40-0x85f5c reads signed now - set[0x38]. Neither
    // MainFrame_GameHideNotifySM @0x6e568 nor ShowNotifySM @0x6e534 resets it.
    const s = quietSession();
    s.wait = 'dialogue';
    s.dialogue = { dwell: 9999 };
    s._particleClockMs = 1000;
    const raw = JSON.parse(fs.readFileSync(new URL('public/assets3/particles.json', ROOT), 'utf8')).records['po/PAR_PO_03'];
    const set = particleOpen(Uint8Array.from(raw.match(/../g), (h) => Number.parseInt(h, 16)));
    const env = { rand: (lo) => lo, draw: noop, now: () => BigInt(s._particleClockMs) };
    particleGenerate(env, set, 0, 0);
    particleOnIdle(env, set);
    s._particleClockMs = 1100;
    particleOnIdle(env, set);
    const host = lifecycleHost(s, null, 1100);
    host.context.rop3PumpLastTs = 1100;
    if (owner === 'GameMenu') host.context.rop3Shell.menu = {};
    at(1130, () => host.pump(1130)); // pending 30 ms, no frame
    at(1140, () => host.hide());
    at(2140, () => host.show());
    assert.equal(s._particleClockMs, 2140, 'particles keep pending 30 + tail 10 + hidden 1000');
    host.context.rop3Shell.menu = null;
    host.context.rop3PumpLastTs = 2140;
    at(2190, () => host.pump(2190));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(host.dataset.rop3HostError, undefined);
    particleOnIdle(env, set);
    assert.equal(s._particleClockMs, 2190, 'the credited pending interval is not charged twice');
    assert.equal(new DataView(set.parts.buffer, set.parts.byteOffset).getInt32(8, true), 1190);
  });
}

test('S18-02: hidden select credit includes the hide tail without simulating an extra frame', () => {
  // STimerPause @0x4288c is absent from the installed SM pair. drawSelect
  // @0x49408-0x4941c advances fade parity only on real frames, never on show.
  const s = runningSelect();
  const before = { time: s.gameTimeMs, frame: s.gameFrameCount };
  const host = lifecycleHost(s, null, 1000);
  host.context.rop3PumpLastTs = 1000;
  at(1030, () => host.pump(1030)); // 30 ms still pending
  at(1100, () => host.hide()); // another 70 ms before hide
  at(2100, () => host.show());
  assert.equal(s.select.timerElapsedMs, 5100, '100 pending/tail + 1000 hidden ms');
  assert.equal(host.clock.runMs, 1100);
  assert.equal(s.select.displaySeconds, 4);
  assert.equal(s.gameFrameCount, before.frame, 'show is not an EventMgr render frame');
  assert.equal(s.gameTimeMs, before.time, 'show does not advance frame-driven game time');
});

test('S18-02: wall-anchored STimer keeps its draw sample across hide/show and the returning draw charges the gap once', async () => {
  // Shipped scene 1/function 2: op90 [10,1,44,45,46,1]. Reviewer vector:
  // key 990, pumps 1000/1050, draws 1010/1101, hide 1110, show 9950, draw
  // 9960. MainFrame_GameHideNotifySM @0x6e568 and MainFrame_GameShowNotifySM
  // @0x6e534 branch only to SM_StopSound @0x8a438 / SM_PlayBg @0x8a564, so the
  // STimer start (+0x440) and bank (+0x448) stay untouched. The returning
  // drawSTimer @0x48ec0-0x48f18 reports bank + now - start = 8970 ms (1 s)
  // and drawSTimer @0x48e88-@0x48ea4 does not confirm.
  const op = decodeRoP3FunctionChunk(shippedScene(1).functions.chunks.find((c) => c.id === 2).hex)
    .find((ins) => ins.opcode === 90 && ins.operands[0] === 10);
  assert.ok(op);
  const s = quietSession();
  s.execute({ id: 2, pc: 0 }, op);
  s.moveSelectCursor(-s.select.selected);
  s.startSelectTimerAt(990); // EventMgr_STimerPause(0) @0x4288c at the key event
  const wall = { now: 1010 };
  const host = lifecycleHost(s, null, 1000);
  host.context.rop3WallNow = () => wall.now;
  host.context.rop3MonotonicNow = () => wall.now;
  host.context.rop3PumpWallLastMs = 1000;
  host.context.rop3RoomWallPendingMs = 10; // pump 1000 -> draw 1010
  await host.slice();
  assert.equal(s.select.timerElapsedMs, 20, 'key 990 -> draw 1010');
  host.context.rop3RoomWallPendingMs = 50; // pump 1050, delayed draw
  host.context.rop3PumpWallLastMs = 1050;
  wall.now = 1101;
  await host.slice();
  assert.equal(s.select.timerElapsedMs, 111, 'draw-to-draw 1101 - 1010');

  wall.now = 1110;
  host.hide();
  wall.now = 9950;
  host.show();
  assert.equal(s.select.timerElapsedMs, 111, 'show never banks the pump-derived 8900 ms');
  assert.equal(s.select.timerLastSampleMs, 1101, 'the STimer draw sample is preserved');
  assert.equal(s.select.displaySeconds, 9, 'show is not a drawSelect');
  assert.equal(s.select.confirmed, false, 'show must not confirm');
  assert.equal(s.select.closePhase, 0);

  wall.now = 9960;
  host.context.rop3PumpWallLastMs = 9950;
  host.context.rop3RoomWallPendingMs = 10; // pump 9950 -> draw 9960
  await host.slice();
  assert.equal(s.select.timerElapsedMs, 8970, 'bank + now - start = 9960 - 990');
  assert.equal(s.select.displaySeconds, 1, 'one whole second remains');
  assert.equal(s.select.confirmed, false, 'the returning draw is still unconfirmed');
  assert.equal(s.select.closePhase, 0);
});

test('S18-02: show preserves a menu-paused STimer until the first drawSelect after menu close', async () => {
  // EventMgr_KeyPressed @0x49818/0x4981c pauses STimer; only drawSelect
  // @0x49474/0x49478 resumes it. The sound-only show callback does neither.
  const s = runningSelect();
  assert.equal(s.pauseSelectTimer(), true);
  const host = lifecycleHost(s, null, 1000);
  host.context.rop3Shell.menu = {};
  playtimePauseRoP3(host.clock, s.game, 1);
  const frame = s.gameFrameCount;
  at(1100, () => host.hide());
  at(2100, () => host.show());
  assert.equal(s.select.timerPaused, true, 'show must not run drawSelect and resume STimer');
  assert.equal(s.select.timerElapsedMs, 4000);
  assert.equal(s.gameFrameCount, frame);
  assert.equal(s.game.playTimeMs + host.clock.runMs, 0, 'menu-paused playtime is not credited');
  host.context.rop3Shell.menu = null;
  host.context.rop3PumpLastTs = 2100;
  at(2150, () => host.pump(2150));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(host.dataset.rop3HostError, undefined);
  assert.equal(s.select.timerPaused, false, 'the first visible select frame resumes STimer');
  assert.equal(s.select.timerElapsedMs, 4000, 'the resume frame only restamps the anchor');
});

test('S18-02: a fading select keeps wall time while hidden without advancing its close phase', () => {
  // drawSelect @0x493f4 still draws STimer in fade phases 1..7; the close
  // counter changes only on the alternating-frame arm @0x49408-0x4941c.
  const s = runningSelect();
  s.beginSelectConfirm(0, s.select.id);
  const frame = s.gameFrameCount;
  const time = s.gameTimeMs;
  const host = lifecycleHost(s, null, 1000);
  at(1100, () => host.hide());
  at(2100, () => host.show());
  assert.equal(s.select.timerElapsedMs, 5100);
  assert.equal(s.select.closePhase, 1);
  assert.equal(s.gameFrameCount, frame);
  assert.equal(s.gameTimeMs, time);
  assert.equal(s.effects.filter((e) => e.type === 'selectResult').length, 1);
});

test('S18-02: hidden wall correction rewinds the running STimer and playtime with signed hide-tail credit', () => {
  // EventMgr_STimerPause @0x428f0-0x428fc and GameFrame_PlaytimePause
  // @0x4fcd8-0x4fce4 preserve signed now-start; SM notifications do not restamp.
  const s = runningSelect();
  const host = lifecycleHost(s, null, 9900);
  playtimeAdvanceRoP3(host.clock, 4000);
  at(10000, () => host.hide());
  at(8000, () => host.show()); // -2000 hidden + 100 hide tail
  assert.equal(s.select.timerElapsedMs, 2100);
  assert.equal(s.select.displaySeconds, 7);
  assert.equal(host.clock.runMs, 2100);
});

for (const kind of ['keyword', 'minimap']) {
  test(`S18-02: running ${kind} leaf playtime keeps pending and hide-tail time exactly once`, async () => {
    // KeywordMenu/MiniMap install MainFrame_GameShowNotifySM @0x6e534 /
    // GameHideNotifySM @0x6e568. They leave the running playtime anchor alone.
    const s = quietSession();
    const host = lifecycleHost(s, null, 1000);
    host.context.rop3Shell.leaf = { kind, fromMenu: false };
    host.context.rop3PumpLastTs = 1000;
    await at(1030, async () => { host.pump(1030); await new Promise((resolve) => setImmediate(resolve)); });
    at(1100, () => host.hide());
    at(2100, () => host.show());
    assert.equal(host.clock.runMs, 1100, 'running leaf playtime includes pending/tail and hidden time');
    assert.equal(host.context.rop3PlayWallPendingMs, 0, 'the credited pending interval is consumed');
    await at(2150, async () => { host.pump(2150); await new Promise((resolve) => setImmediate(resolve)); });
    await at(2200, async () => { host.pump(2200); await new Promise((resolve) => setImmediate(resolve)); });
    assert.equal(host.clock.runMs, 1200, 'next visible fold does not count pending twice');
  });
}

test('S18-03: the production select slice hands the draw wall sample, not the rAF origin', async () => {
  // EventMgr_KeyPressed @0x4984c-@0x49860 anchors STimer at the key wall time;
  // drawSTimer @0x48ec0 samples the same clock. The host must not feed the
  // unrelated rAF/performance timestamp to the first draw.
  const epoch = 1_800_000_000_000;
  const s = runningSelect();
  s.select.timerElapsedMs = 0;
  s.select.timerPaused = true;
  s.select.timerPendingStartMs = null;
  s.select.timerDrawAtMs = null;
  s.select.displaySeconds = 10;
  const host = lifecycleHost(s, null, 0);
  at(epoch + 25, () => assert.equal(s.startSelectTimerAt(epoch + 25), true));
  host.context.rop3PumpLastTs = 1000; // a bare rAF timestamp from a different origin
  await at(epoch + 50, () => host.slice());
  assert.equal(s.select.timerElapsedMs, 25,
    'the first draw charges key-to-draw (25 ms), never zero from the rAF epoch mismatch');
});

test('S18-09: a hidden minigame loader keeps the inherited playtime running', async () => {
  // LoadFrame_SetElementFunc @0x6d6f4 installs MainFrame_Null (0x6dad8) for
  // both Show/Hide before MainFrame_ElementAt; neither callback pauses or
  // re-anchors playtime. The whole hidden interval stays in the clock.
  const s = quietSession();
  s.wait = 'minigame';
  const state = createMiniGame(6, { nowMs: 1000, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  const mini = { slot: 6, loading: true, state, clockMs: 1000, wallPendingMs: 0 };
  const host = lifecycleHost(s, mini, 1000);
  playtimeAdvanceRoP3(host.clock, 500); // 500 ms already run before the last pump sample
  at(1120, () => host.hide()); // 120 ms input-to-hide tail
  at(11120, () => host.show()); // 10000 ms hidden loader interval
  assert.equal(host.context.rop3PlayWallPendingMs, 10120,
    'hide tail + hidden interval stay pending on the inherited playtime clock');
  host.context.rop3PumpLastTs = 11120;
  await at(11170, async () => { host.pump(11170); await new Promise((resolve) => setImmediate(resolve)); });
  const game = { playTimeMs: 0 };
  playtimePauseRoP3(host.clock, game, 1);
  assert.equal(game.playTimeMs, 10670,
    '500 + 120 hide tail + 10000 hidden + 50 frame: nothing is dropped during LoadFrame');
});

test('S18-06: the pause seam samples the actual pause instant, not the last rAF', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const playClock = createRoP3PlayClock();
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 100, // last rAF at 1100 banked 100 ms so far
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 100,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 1120,
    rop3MonotonicNow: () => 1120,
    rop3PumpPerfLastMs: 1100,
    rop3PumpWallLastMs: 1100,
  }, [`globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`]);

  const opened = context.__seam.pauseRoP3Timers(true);
  assert.equal(opened, true);
  assert.equal(s.game.timer2.elapsedMs, 120, 'QuickSave_OnMsgOpen banks through 1120, not 1100');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 29880);
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.playTimeMs, 120, 'PlaytimePause(1) folds the same boundary');
});

test('S18-06: boundaryMs uses integer wall clock domain instead of monotonic performance samples', () => {
  // A real wall 1000->1001 interval with performance 1000.9->1001.1
  // must bank 1 ms in the wall domain, not 0 ms.
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const playClock = createRoP3PlayClock();
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 1001,
    rop3MonotonicNow: () => 1001.1,
    rop3PumpPerfLastMs: 1000.9,
    rop3PumpWallLastMs: 1000,
  }, [`globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`]);

  context.__seam.pauseRoP3Timers(true);
  assert.equal(s.game.timer2.elapsedMs, 1, 'integer wall 1000->1001 banks 1 ms');
});

test('S18-V01: room particles keep the hidden wall interval through hide/show', () => {
  const s = quietSession();
  s._particleClockMs = 1000;
  const raw = JSON.parse(fs.readFileSync(new URL('public/assets3/particles.json', ROOT), 'utf8')).records['po/PAR_PO_03'];
  assert.equal(typeof raw, 'string');
  const set = particleOpen(Uint8Array.from(raw.match(/../g), (h) => Number.parseInt(h, 16)));
  assert.ok(set, 'shipped po/PAR_PO_03 opens');
  const env = { rand: (lo) => lo, draw: noop, now: () => BigInt(s._particleClockMs) };
  particleGenerate(env, set, 0, 0);
  particleOnIdle(env, set); // anchor at 1000 (MC_knlCurrentTime is epoch ms, never 0)
  s._particleClockMs = 1100;
  particleOnIdle(env, set); // age 100 before hiding
  assert.equal(set.parts[8], 100);

  const host = lifecycleHost(s);
  at(1100, () => host.hide());
  at(2100, () => host.show());
  s.tick(66); // first visible room sample after the resume
  particleOnIdle(env, set);
  assert.equal(s._particleClockMs, 2166, '1100 + 1000 hidden + 66 visible');
  let maxAge = 0;
  for (let i = 0; i < set.hdr[0x20]; i += 1) {
    const o = i * 0x28 + 8;
    maxAge = Math.max(maxAge, set.parts[o] | (set.parts[o + 1] << 8) | (set.parts[o + 2] << 16));
  }
  assert.equal(maxAge, 1166, 'the particle age includes the hidden second');
});

test('S18-V01: particleHideTail retains pending and pause-boundary time across hide/show without charging room clock', () => {
  // ParticleOnIdle @0x85f40-0x85f5c uses signed now - set[0x38] and @0x85ac4 stores now;
  // GameFrame_HideNotify / ShowNotify never resets that anchor.
  // For shipped PAR_PO_03: last sample 1100, hide 1120, show 2120, next frame 2170:
  // ARM produces age 1170 ms from anchor 1000 (synthetic clock 2170).
  // The 20 ms hide tail must be preserved along with the 1000 ms hidden gap,
  // while the room clock banks 20 ms at hide + 50 ms after show (70 ms, not charged while hidden).
  const s = quietSession();
  s._particleClockMs = 1000;
  const raw = JSON.parse(fs.readFileSync(new URL('public/assets3/particles.json', ROOT), 'utf8')).records['po/PAR_PO_03'];
  const set = particleOpen(Uint8Array.from(raw.match(/../g), (h) => Number.parseInt(h, 16)));
  const env = { rand: (lo) => lo, draw: noop, now: () => BigInt(s._particleClockMs) };
  particleGenerate(env, set, 0, 0);
  particleOnIdle(env, set); // anchor at 1000
  s._particleClockMs = 1100;
  particleOnIdle(env, set); // age 100 before hiding
  assert.equal(set.parts[8], 100);

  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, null, 1100);

  at(1120, () => host.hide());
  assert.equal(s.game.timer2.paused, true, 'room clock paused at hide');
  assert.equal(s.game.timer2.elapsedMs, 20, 'room clock banks 20 ms hide tail');
  assert.equal(s._particleClockMs, 1120, 'particle clock advanced through 20 ms hide tail');

  at(2120, () => host.show());
  assert.equal(s._particleClockMs, 2120, 'particle clock includes 1000 ms hidden gap');
  assert.equal(s.game.timer2.elapsedMs, 20, 'room clock not charged while hidden');

  // Next room frame at 2170:
  s.tick(50);
  particleOnIdle(env, set);
  assert.equal(s._particleClockMs, 2170, 'synthetic clock reaches 2170 (not 2150)');
  let maxAge = 0;
  for (let i = 0; i < set.hdr[0x20]; i += 1) {
    const o = i * 0x28 + 8;
    maxAge = Math.max(maxAge, set.parts[o] | (set.parts[o + 1] << 8) | (set.parts[o + 2] << 16));
  }
  assert.equal(maxAge, 1170, 'particle age reaches 1170 ms (not 1150 ms)');
  assert.equal(s.game.timer2.elapsedMs, 70, 'room clock reaches 70 ms total');
});

test('S18-07: the pause boundary keeps sub-millisecond performance samples out of the wall clock', () => {
  // The main pump path is pinned in tests/rop3-s18-clocks.test.js; here the
  // same production seam must not feed a fractional rAF sample to the clock.
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlayClock: createRoP3PlayClock(),
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 1000,
    rop3MonotonicNow: () => 1000.6,
    rop3PumpPerfLastMs: 1000.6,
    rop3PumpWallLastMs: 1000,
  }, [`globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`]);
  context.__seam.pauseRoP3Timers(true);
  assert.equal(s.game.timer2.elapsedMs, 0, 'no fractional sub-ms charge at an exact wall instant');
});

test('S18-07: signed backward wall corrections flow through pause seams and playtime folds', () => {
  // Native currentTime @0x9a78c uses signed seconds*1000 + ms.
  // TimerPause @0x50128 and PlaytimePause @0x4fcd8 preserve signed now - start:
  // start 100000 / now 96000 yields elapsed = -4000 (remaining 34000) and playtime = -4000.
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const playClock = createRoP3PlayClock();
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 96000,
    rop3MonotonicNow: () => 1020,
    rop3PumpPerfLastMs: 1000,
    rop3PumpWallLastMs: 100000,
  }, [`globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`]);

  context.__seam.pauseRoP3Timers(true);
  assert.equal(s.game.timer2.elapsedMs, -4000, 'chapter elapsed becomes -4000 ms');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 34000, 'remaining increases to 34000 ms');
  assert.equal(s.game.playTimeMs, -4000, 'playtime folds the signed -4000 ms delta');

  // playtimeAdvanceRoP3 retains negative deltas from signed corrections:
  const clock2 = createRoP3PlayClock();
  const game2 = { playTimeMs: 0 };
  playtimeAdvanceRoP3(clock2, 1000);
  playtimeAdvanceRoP3(clock2, -5000);
  playtimePauseRoP3(clock2, game2, 1);
  assert.equal(game2.playTimeMs, -4000, 'run 1000 then -5000 folds -4000');

  // rop3BankRoomWall preserves signed negative delta on situation key:
  s.game.timer2.paused = false;
  s.game.timer2.elapsedMs = 1000;
  const context2 = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: -500,
    rop3RoomWallFracMs: 0,
  }, [functionSource('rop3BankRoomWall')]);
  context2.rop3BankRoomWall();
  assert.equal(s.game.timer2.elapsedMs, 500, 'signed room pending delta banks into running clock');
});

test('S18-01: minigame result on first frame after show banks room slice (170 ms), not hidden interval (10170 ms)', async () => {
  // Scenario E: slot 7, 10s ctx timer. Hide 1120, show 11100, first frame 11150 (ctx expired).
  // Native MiniGame_SetPop 0x7b268 -> TimerPause(1) banks 11150-11100 = 50 ms.
  // Chapter = 100 + 20 (hide tail) + 50 (room slice) = 170 ms.
  // At base: bankMs was wallMs (10050 ms), producing chapter = 10170 ms.
  const state = createMiniGame(7, { nowMs: 1100, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.popup = 'play';
  state.timer = { durationMs: 10000, startMs: 1000, accumMs: 0, paused: false };
  const mini = { slot: 7, loading: false, state, clockMs: 1100, wallPendingMs: 0 };
  const s = quietSession();
  s.wait = 'minigame';
  s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, mini, 1100);

  at(1120, () => host.hide());
  assert.equal(s.game.timer2.elapsedMs, 120, 'banks 20 ms hide tail');
  assert.equal(mini.wallPendingMs, 20);

  at(11100, () => host.show());
  assert.equal(mini.wallPendingMs, 10000, 'hidden gap added to mini pending');

  host.context.rop3PumpLastTs = 11100;
  await at(11150, async () => {
    host.pump(11150);
    await new Promise((r) => setTimeout(r, 20));
  });

  assert.equal(mini.state.popup, 'failure', 'timer expired on first frame after show');
  assert.equal(s.game.timer2.elapsedMs, 170, 'chapter clock banks room slice (170 ms), not hidden interval');
});

test('S18-01: key ending minigame PLAY between rAF slices banks room pending once (140 ms, not 170 ms)', () => {
  // Scenario F: rAF at 1130 between slices, key ends PLAY at 1140.
  // Native TimerPause(1) = 140 (1140-1000).
  // At base: key step banked 30 ms, and SetPop seam banked another 30 ms + 10 ms boundary = 170 ms.
  const state = createMiniGame(7, { nowMs: 1100, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.popup = 'play';
  state.gauge = 100; // Next OK press completes gauge -> success popup
  const mini = { slot: 7, loading: false, state, clockMs: 1100, wallPendingMs: 0 };
  const s = quietSession();
  s.wait = 'minigame';
  s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, mini, 1100);

  at(1130, () => host.pump(1130));
  assert.equal(host.context.rop3RoomWallPendingMs, 30);
  assert.equal(mini.wallPendingMs, 30);

  at(1140, () => host.step({ type: 'key', key: KEY.OK }));
  assert.equal(mini.state.popup, 'success', 'key completed the minigame');
  assert.equal(s.game.timer2.elapsedMs, 140, 'chapter clock banks room pending + boundary once (140 ms, not 170 ms)');
});

test('S18-01: SetPop result transition does not pause playtime (no dropped slice on exit)', async () => {
  // Scenario G: tick SetPop + 4 more slices.
  // In native, MiniGame_SetPop 0x7b268 calls RTimerPause, TimerPause, MiniGame_TimerPause, but NOT PlaytimePause.
  // At base, rop3Session.pauseRoP3Timers called playtimePauseRoP3(1) at SetPop, losing ~50 ms of playtime.
  const state = createMiniGame(7, { nowMs: 1000, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.popup = 'play';
  state.timer = { durationMs: 100, startMs: 1000, accumMs: 0, paused: false };
  const mini = { slot: 7, loading: false, state, clockMs: 1000, wallPendingMs: 0 };
  const s = quietSession();
  s.wait = 'minigame';
  s.game.timer2 = { limitMs: 100000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  const host = lifecycleHost(s, mini, 1000);

  for (let t = 1050; t <= 1300; t += 50) {
    await at(t, async () => {
      host.pump(t);
      await new Promise((r) => setTimeout(r, 10));
    });
  }

  const game = { playTimeMs: 0 };
  playtimePauseRoP3(host.clock, game, 1);
  assert.equal(game.playTimeMs, 300, 'playtime is never paused at SetPop; all 6 50 ms slices accumulate (300 ms, not 250 ms)');
});

for (const keyTime of [1140, 1149]) {
  test(`S18-01: key result at ${keyTime} between samples preserves all 200 ms of playtime`, async () => {
    // MiniGame_SetPop @0x7b268 pauses R/Timer/ctx (@0x7b2a4/0x7b2ac/0x7b2b4),
    // never GameFrame_PlaytimePause @0x4fc94. Playtime's start stays 1100 even
    // when the host consumes the 1130..keyTime boundary to bank room clocks.
    const state = createMiniGame(7, { nowMs: 1100, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
    state.popup = 'play';
    state.gauge = 100;
    const mini = { slot: 7, loading: false, state, clockMs: 1100, wallPendingMs: 0 };
    const s = quietSession();
    s.wait = 'minigame';
    s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
    const host = lifecycleHost(s, mini, 1100);
    host.context.rop3PumpLastTs = 1100;

    await at(1130, async () => { host.pump(1130); await new Promise((resolve) => setImmediate(resolve)); });
    at(keyTime, () => host.step({ type: 'key', key: KEY.OK }));
    assert.equal(mini.state.popup, 'success');
    assert.equal(s.game.timer2.elapsedMs, keyTime - 1000, 'room pause banks through the key instant once');
    assert.equal(host.clock.paused, 0, 'SetPop leaves playtime running');
    for (let t = 1150; t <= 1300; t += 50) {
      await at(t, async () => { host.pump(t); await new Promise((resolve) => setImmediate(resolve)); });
      assert.equal(host.dataset.rop3HostError, undefined);
    }
    const game = { playTimeMs: 0 };
    playtimePauseRoP3(host.clock, game, 1);
    assert.equal(game.playTimeMs, 200, 'playtime includes the boundary consumed between rAF samples');
  });
}

test('S18-07: backward wall correction during minigame transition slice banks negative delta into chapter clock (-3900 ms)', async () => {
  // Repro scenario K: chapter 50 before, wall 100050 -> 96100 inside the slice in which PLAY ends.
  // Native MiniGame_SetPop 0x7b268 -> TimerPause(1) 0x7b2ac banks signed now - start.
  // Native chapter elapsed = 50 + (96100 - 100050) = -3900 ms.
  // At base: bankMs was checked with `bankMs > 0`, which dropped the signed negative correction,
  // leaving chapter at 50 ms.
  const state = createMiniGame(7, { nowMs: 1000, rng: (lo) => lo, touch: 0, backImgIdx: -1 });
  state.popup = 'play';
  state.timer = { durationMs: 50, startMs: 1000, accumMs: 0, paused: false };
  const mini = { slot: 7, loading: false, state, clockMs: 5000, wallPendingMs: 0 };
  const s = quietSession();
  s.wait = 'minigame';
  s.game.timer2 = { limitMs: 100000, elapsedMs: 50, paused: false, loaded: true, style: 1 };

  let currentWall = 100050;
  s._hostPumpDeadline = 90000; // already past on the wall clock (S18-02): the frame is admitted by wall time
  const host = lifecycleHost(s, mini, 100050);
  host.context.rop3PumpLastTs = 100050;
  host.context.rop3WallNow = () => currentWall;
  host.context.rop3MonotonicNow = () => currentWall;

  // Backward wall step: wallNow is 96100, dt is -3950 ms.
  // In this slice, slot 7 timer expires and sets popup = 'failure'.
  currentWall = 96100;
  host.pump(100100);
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(mini.state.popup, 'failure', 'minigame PLAY ended on this slice');
  assert.equal(s.game.timer2.elapsedMs, -3900, 'chapter clock banks signed room interval 50 + (-3950) = -3900 ms');
});
