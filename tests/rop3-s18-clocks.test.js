/** S18 pack-3 clocks: integer wall sampling, event-entry banking, the select
 *  fade and the final timer paint.
 *
 * Real production paths only: the host `rop3Pump` / `rop3RoomIdleKeySync` /
 * `rop3ResetWorldNav` functions sliced from `src/app.js`, the real VM tick /
 * dispatch / select machine, and the shipped `public/assets3` map for the
 * event-entry proof. Native anchors:
 *  - MIDASKernelManager::currentTime @0x9a78c = ftime signed seconds*1000 +
 *    integer milliseconds (the arm64 bridge resolves it to CLOCK_REALTIME).
 *  - GameFrame_KeyPressed @0x50554 samples it for the 199 ms double click
 *    (`cmp sl,#0xc7` @0x50648); Cursor_moveAndCheck @0x36c3c for the >500 ms
 *    held move.
 *  - EventMgr_OnMsgEvent @0x41f54 pauses Timer/RTimer at the event-entry
 *    instant (0x41f68/0x41f74), pooling TimerPause @0x500dc.
 *  - EventMgr_setSelectOkKey @0x48cdc starts the fade without pausing STimer;
 *    drawSelect @0x491fc accepts phases 1..7 and still calls drawSTimer
 *    @0x493f4; drawSTimer auto-confirms only at closePhase==0 (@0x48e88).
 *  - GameFrame_drawTimer @0x5129c paints the strip (0x51430) before the alarm
 *    block dispatches (0x51334-0x5138c) and the script can run TimerOff
 *    @0x50294.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { rop3MapViewRect, worldToScreenRoP3 } from '../src/game/rop3/cursor3.js';
import { rop3ClockStripRead } from '../src/render/rop3/timerhud.js';
import { describeChapterClock } from '../src/render/rop3/hud.js';
import { rop3STimerSeconds } from '../src/render/rop3/selectbar.js';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

const ROOT = new URL('../', import.meta.url);
const noop = () => {};

function minimalMap(extra = {}) {
  return {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f000000' }] },
    strings: { count: 0, entries: [] },
    ...extra,
  };
}

function sessionFor(map, dims = { w: 240, h: 400 }) {
  const s = new RoP3GameSession({
    maps: [map], sprites: [],
    imageDimensions: new Map([[0, dims]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/* ------------------------------ S18-07 ------------------------------- */

test('S18-07: the pump samples MC_knlCurrentTime (integer wall ms), including backward corrections', () => {
  let wall = 101000;
  const mini = { loading: false, wallPendingMs: 0 };
  const playSlices = [];
  const context = hostContext(vm, {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3Mini: mini, rop3PumpLastTs: 0, rop3PumpCarry: 0, rop3FramePeriodMs: 1000,
    rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => wall, rop3PumpWallLastMs: 0,
    rop3MonotonicNow: () => 1000, rop3PumpPerfLastMs: 0,
    rop3PlaytimeSlice: (ms) => playSlices.push(ms), rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop,
    rop3NotebookSlice: noop, rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop,
    rop3GameSlice: async () => {}, rop3PaintFrame: noop, rop3RenderRoomWithBand: async () => {},
    rop3GameStarted: false, rop3BannerRenderBusy: false,
    rop3Host: { saves: { quickSavePopup: null }, title: { paint: noop }, credits: { status: () => ({ mounted: false }) } },
    // [S18-02] the deadline lives in the wall domain (wall starts at 101000).
    rop3: { session: { game: { titleBannerStep: -1 }, _hostPumpDeadline: 200000 } },
    requestAnimationFrame: noop, canvas: { dataset: {} },
  }, [functionSource('rop3Pump')]);

  context.rop3Pump(1000);
  assert.equal(context.canvas.dataset.rop3HostError, undefined);
  assert.equal(context.rop3RoomWallPendingMs, 0, 'first pump anchors');
  wall = 96000; // a 5 s backward wall correction
  context.rop3Pump(1050);
  assert.equal(context.canvas.dataset.rop3HostError, undefined);
  assert.equal(context.rop3RoomWallPendingMs, -5000, 'the wall step, not the 50 ms rAF delta');
  assert.equal(mini.wallPendingMs, -5000, 'the minigame clock sees the same signed sample');
  assert.equal(context.rop3PlayWallPendingMs, -5000, 'the play clock keeps the signed sample');
  assert.deepEqual(playSlices, [], 'the 1000 ms frame period did not fold it yet');
});

test('S18-07: the room key host passes integer wall ms, so 199.6 ms is a 199 ms double click', () => {
  const real = new RoP3GameSession({
    maps: [minimalMap()], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  real.enterMap(0);
  const seen = [];
  const context = hostContext(vm, {
    rop3: { session: {
      wait: null, mapId: 0, game: { titleBannerStep: -1 },
      world3KeyDown: (code, now) => { seen.push(now); return real.world3KeyDown(code, now); },
      _world3KeyProc: noop,
    } },
    rop3WorldNav: { mapId: 0, cursor: {} }, rop3ResetWorldNav: noop,
    rop3RoomKeyGateOpen: () => true, rop3PublishIdleNav: noop,
    rop3WallNow: () => 1199,
    performance: { now: () => 1199.6 }, // a fractional browser sample must not leak through
    ROP3W: { rop3WorldView: () => ({ cursor: { edgeDir: 0, eventId: -999 } }) },
    ROP3_EDGE_NONE: 0, canvas: { dataset: {} },
  }, [functionSource('rop3RoomIdleKeySync')]);
  context.rop3RoomIdleKeySync('left');
  real.world3KeyUp();
  context.rop3RoomIdleKeySync('left');
  assert.deepEqual(seen, [1199, 1199], 'integer MC_knlCurrentTime samples');
  assert.equal(real.world3.isDoubleClick, 1, '1199 - 1000 = 199 <= 199 ms');
});

test('S18-07: the world3 hold clock reads the same integer wall sample', () => {
  const session = { mapId: 0, world3: {}, world3Hooks: {} };
  const context = hostContext(vm, {
    rop3: {
      session,
      pack3: { scenario: { byScene: new Map([[0, { imageId: 0 }]]) }, imageDimensions: new Map([[0, { w: 240, h: 400 }]]) },
      optionCells: () => [0, 0, 0, 0, 0, 0, 0],
    },
    rop3WorldObjCache: null, rop3WorldNav: null,
    rop3MapViewRect: () => ({ camX: 0, camY: 0, showX: 0, showY: 45, showW: 240, showH: 280, mapW: 240, mapH: 280 }),
    rop3WorldObjects: () => [], rop3World3Cursor: () => ({}), rop3PublishIdleNav: noop,
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0],
    rop3WallNow: () => 1500,
    performance: { now: () => 1500.6 },
    ROP3W: { rop3WorldView: () => ({ camX: 0, camY: 0 }) },
    canvas: { dataset: {} },
  }, [functionSource('rop3ResetWorldNav')]);
  context.rop3ResetWorldNav();
  assert.equal(session.world3Hooks.now(), 1500, 'world3 env.now is the integer wall clock');
});

/* ------------------------------ S18-11 ------------------------------- */

function loadShippedScene(id) {
  const maps = JSON.parse(fs.readFileSync(new URL('public/assets3/maps.json', ROOT), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(new URL('public/assets3/manifest.json', ROOT), 'utf8'));
  const scenario = loadRoP3Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((scene) => ({
    ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
  }));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  const dims = new Map();
  for (const rec of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(rec.name || '');
    if (!m) continue;
    const first = (rec.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  const s = new RoP3GameSession({ maps: vmMaps, sprites: [], imageDimensions: dims, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(id);
  for (let n = 0; n < 4000 && (s.wait !== null || s.funcQueue.length > 0); n += 1) {
    if (s.wait === 'dialogue') { if ((s.dialogue?.dwell ?? 0) > 0) s.tick(); else s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'gameover' || s.wait === 'minigame') break;
    s.tick();
  }
  return { s, scene: scenario.byScene.get(id), dims: dims.get(scenario.byScene.get(id).imageId) };
}

test('S18-11: an event entered by an inspection banks the frame slice before pausing', () => {
  const { s, dims } = loadShippedScene(0);
  assert.equal(s.wait, null);
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const door = (s.game.doors || [])[0];
  assert.ok(door, 'shipped scene 0 has its door');
  const view = rop3MapViewRect(dims.w, dims.h);
  const tap = worldToScreenRoP3(door.x, door.y, view);
  const touched = s.world3Touch(tap.x, tap.y);
  assert.equal(touched.queued, true);
  s.tick(142);
  assert.equal(s.wait, 'dialogue', 'the shipped event owns the frame');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.timer2.elapsedMs, 142, 'EventMgr_OnMsgEvent @0x41f54 banks entry-1000..1142');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 29858);
});

/* ------------------------------ S18-04/05 ----------------------------- */

function sceneOneSelect(op, operands) {
  const maps = JSON.parse(fs.readFileSync(new URL('public/assets3/maps.json', ROOT), 'utf8'));
  const scenario = loadRoP3Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  const scene = scenario.byScene.get(1);
  const s = new RoP3GameSession({
    maps: vmMaps, sprites: [],
    imageDimensions: new Map([[scene.imageId, { w: 480, h: 272 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
  s.loadMap(1);
  s._executeSelect(op, operands, { id: 2 });
  return s;
}

test('S18-04: a confirmed timed choice keeps counting down through the fade (no second answer)', () => {
  const s = sceneOneSelect(90, [10, 1, 44, 45, 46, 1]); // shipped scene 1 op90
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // resume frame
  s.advanceGameTime(900); // displayed 9
  assert.equal(s.select.displaySeconds, 9);
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(s.select.closePhase, 1);
  s.advanceGameTime(100); // crosses a displayed second boundary during phases 1..7
  s.advanceGameTime(100); // the fade counter advances on alternating frames
  assert.ok(s.select.closePhase >= 2);
  assert.equal(s.select.timerElapsedMs, 1100, 'STimer was never paused by setSelectOkKey');
  assert.equal(s.select.displaySeconds, 8, 'the fade still draws the running countdown');
  assert.equal(s.select.confirmedIndex, 0, 'closePhase != 0 suppresses a second confirmation');
});

test('S18-05 (original bug): the choice auto-confirms on displayed whole seconds with 999 ms left', () => {
  assert.equal(rop3STimerSeconds(10000, 9001), 0);
  const s = sceneOneSelect(90, [10, 1, 44, 45, 46, 1]);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50);
  const verdict = s.advanceGameTime(9001);
  assert.equal(verdict, 'timeout');
  assert.equal(s.select.timerLimitMs - s.select.timerElapsedMs, 999, 'real ms still remain');
  assert.ok(s.effects.some((e) => e.type === 'selectTimeout'));
});

/* ------------------------------ S18-13 ------------------------------- */

test('S18-13: the final alarm frame keeps the pre-TimerOff clock glyphs', () => {
  const map = minimalMap({
    conditions: { count: 2, chunks: [
      { id: 0, position: 0, length: 1, hex: '00' },
      { id: 3, position: 1, length: 1, hex: '00' },
    ] },
    functions: { count: 2, chunks: [
      { id: 0, position: 0, length: 4, hex: '1f000000' },
      { id: 3, position: 4, length: 4, hex: '1f000000' }, // op31 [0,0,0] = TimerOff
    ] },
  });
  const s = sessionFor(map);
  s.game.timer2 = { limitMs: 300000, elapsedMs: 299050, paused: false, loaded: true, style: 1 };
  s.game.rTimerOn = false;
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = 1;
  s.game.tickEvtNum = 3;
  s.game.titleBannerStep = -1;
  s.tick(1); // drawTimer paints 00:00:94, then the alarm script runs TimerOff
  assert.equal(s.game.timer2.limitMs, 0, 'the shipped op31 tail stopped the clock');
  assert.equal(s.timerHudFrame?.visible, true, 'the paint snapshot survives TimerOff');
  assert.equal(s.timerHudFrame?.remainingMs, 949);
  const lcd = { CX: 120, CY: 200, W: 240, H: 400, dpy: 45 };
  assert.equal(describeChapterClock(s.game, lcd, null, s.timerHudFrame).glyphs.length, 8);
  assert.equal(rop3ClockStripRead(s.game, null).visible, false, 'the live clock is already off');
});
