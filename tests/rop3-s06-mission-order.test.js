import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { pushRoP3MissionPop, stepRoP3MissionPop, createRoP3MissionPop } from '../src/game/rop3/saves3.js';

/**
 * Surface S06-04: Mission toast starts one frame late when room processing earns the mission
 * Native rules:
 * - GameFrame_Process @0x51e64: queued key is processed by GameFrame_KeyProc @0x51ed4
 *   before MainFrame_Render. Key '3' at @0x5111c opens QuickMenu.
 * - QuickMenu_OnMsgOpen @0x89ea0 calls GameData_incInvenCnt @0x4f0b4.
 *   On exactly the 30th bag opening, 0x4f0f0 tails to GameData_setMissionSwitch(7, 1),
 *   which pushes mission 7 via MissionData_pushData @0x4edd4.
 * - MainFrame_Render @0x6e654: 0x6e664..0x6e66c invokes current element Render;
 *   0x6e674 tails to MissionData_drawPop in the SAME callback.
 *   Its initial queue-consume at 0x34a58 and state-0 paint at 0x34ad8..0x34b34
 *   draw (249, 8, 50, 0, id 7) immediately in the same frame.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

test('S06-04: rop3Pump invokes rop3GameSlice() and runs rop3MissionPopSlice() after room processing', () => {
  const pumpStart = appSrc.indexOf('function rop3Pump(ts) {');
  const pumpEnd = appSrc.indexOf('// ================= RO P3 WORLD INPUT');
  assert.ok(pumpStart !== -1 && pumpEnd > pumpStart, 'rop3Pump must exist in app.js');
  const pump = appSrc.slice(pumpStart, pumpEnd);

  const gameSliceCallIdx = pump.indexOf('rop3GameSlice();');
  assert.ok(gameSliceCallIdx !== -1, 'rop3GameSlice() must be invoked in rop3Pump');
  assert.equal(
    pump.indexOf('rop3MissionPopSlice();'),
    -1,
    'rop3Pump must not advance MissionData_drawPop ahead of rop3GameSlice (S17-V01)',
  );

  const sliceStart = appSrc.indexOf('async function rop3GameSlice() {');
  const sliceEnd = appSrc.indexOf('function rop3PaintFrame(', sliceStart);
  assert.ok(sliceStart !== -1 && sliceEnd > sliceStart, 'rop3GameSlice must exist in app.js');
  const gameSlice = appSrc.slice(sliceStart, sliceEnd);

  const roomTickIdx = gameSlice.indexOf('rop3.session.tick(sliceWallMs);');
  const bagMissionPopIdx = gameSlice.indexOf('rop3MissionPopSlice();', roomTickIdx);
  const tailMissionPopIdx = gameSlice.lastIndexOf('rop3MissionPopSlice();');
  assert.ok(roomTickIdx !== -1, 'rop3GameSlice must run rop3.session.tick(sliceWallMs)');
  assert.ok(
    roomTickIdx < bagMissionPopIdx && bagMissionPopIdx < tailMissionPopIdx,
    `room tick (${roomTickIdx}) must precede both bag (${bagMissionPopIdx}) and tail (${tailMissionPopIdx}) rop3MissionPopSlice() calls`,
  );
});

test('S06-04: mission unlocked during room slice starts toast in the same scheduled frame', async () => {
  let pumpSource = '';
  let gameSliceSource = '';
  let missionPopSliceSource = '';
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration') {
      if (node.id?.name === 'rop3Pump') pumpSource = appSrc.slice(...node.range);
      if (node.id?.name === 'rop3GameSlice') gameSliceSource = appSrc.slice(...node.range);
      if (node.id?.name === 'rop3MissionPopSlice') missionPopSliceSource = appSrc.slice(...node.range);
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) val.forEach(walk);
      else if (val?.type) walk(val);
    }
  })(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

  assert.ok(pumpSource.length > 0, 'extracted rop3Pump');
  assert.ok(gameSliceSource.length > 0, 'extracted rop3GameSlice');
  assert.ok(missionPopSliceSource.length > 0, 'extracted rop3MissionPopSlice');

  const missionPop = createRoP3MissionPop();
  const session = {
    mapId: 1,
    wait: null,
    funcQueue: [],
    game: {
      missionPushLog: [],
    },
    _hostPumpDeadline: 0,
    snapshot: () => ({ wait: null }),
    tick: () => {
      // 30th bag opening pushes mission 7 during room key processing and opens QuickMenu
      session.game.missionPushLog.push(7);
      ctx.rop3Shell.leaf = { kind: 'item' };
    },
  };
  const canvas = {
    width: 240,
    dataset: {},
  };

  const ctx = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3PumpLastTs: 0,
    rop3FramePeriodMs: 50,
    rop3SliceBusy: false,
    canvas,
    rop3GameStarted: true,
    rop3: { session, syncSceneFromVm: () => {} },
    rop3Fx: { lastMap: 1, landingAnchor: false },
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { saves: {}, audio: { poll: () => {}, handle: () => {} } },
    rop3MissionPop: missionPop,
    rop3MissionPopDrain: () => {
      const log = session.game.missionPushLog;
      if (Array.isArray(log) && log.length > 0) {
        for (const id of log.splice(0)) pushRoP3MissionPop(missionPop, id);
      }
    },
    stepRoP3MissionPop,
    rop3MissionPopPaint: () => {},
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    rop3RenderRoomWithBand: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    syncRoP3SelectMount: () => {},
    requestAnimationFrame: () => {},
    rop3RoomWallPendingMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PumpWallLastMs: 0,
    rop3PumpPerfLastMs: 0,
    rop3ShowRoomAnchorMs: null,
  };

  const decls = 'var rop3SliceBusy = false, rop3RoomWallPendingMs = 0, rop3PlayWallPendingMs = 0, rop3RoomWallFracMs = 0, rop3PumpWallLastMs = 0, rop3PumpPerfLastMs = 0, rop3ShowRoomAnchorMs = null;';
  vm.runInContext(
    `${decls}\n${missionPopSliceSource}\n${gameSliceSource}\n${pumpSource}\nglobalThis.pump = rop3Pump;`,
    vm.createContext(ctx)
  );

  // Prime deadline at t = 0, then deliver frame at t = 50ms
  await ctx.pump(0);
  await ctx.pump(50);

  // In the same frame, mission toast must have started (frame 0: x=249, y=8, alpha=50, id=7)
  assert.equal(canvas.dataset.rop3HostError, undefined);
  const draw = JSON.parse(canvas.dataset.rop3MissionPop || 'null');
  assert.ok(draw, 'mission toast must not be idle or null on the frame the mission is unlocked');
  assert.equal(draw.id, 7, 'toast id must be 7');
  assert.equal(draw.x, 249, 'toast first slide frame x must be 249');
  assert.equal(draw.y, 8, 'toast first slide frame y must be 8');
});
