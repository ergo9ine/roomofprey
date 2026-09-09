import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw } from '../src/render/rop3/missionpop.js';
import { createRoP3HostAdapters } from '../src/ui/rop3/index.js';

// Native MainFrame_Render @0x6e654:
//   0x6e66c calls the active owner Render, returns at 0x6e670, then 0x6e674
//   tail-calls MissionData_drawPop. Every scheduled frame paints owner first
//   and the current mission notice last; the completed frame retains the
//   toast. Non-scheduled callbacks keep that frame (no lone re-composite).
// Native MissionData_drawPop @0x349e0 draws the live queue entry after the
// owner in the same MainFrame_Render call (verified by executing the ELF
// with a traced owner: owner, drawBase on each live-toast frame).
//
// The port must finish the active MainMenu owner paint, then drain/step/
// composite MissionData once in that scheduled frame, and extra rAFs must
// preserve the completed pixels.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set([
  'rop3Pump', 'rop3GameSlice', 'rop3MissionPopSlice', 'rop3MissionPopDrain',
  'rop3MissionPopPaint', 'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner',
  'rop3OwnerPaintStart', 'rop3OwnerPaintDone', 'rop3PaintMissionPopupOverlay',
  'rop3PaintWaitOverlays', 'rop3PlaytimeSlice', 'rop3GameMenuSlice',
  'rop3QuickMenuSlice', 'rop3NotebookSlice', 'rop3QuickSaveBandSlice',
  'rop3ConsumeMainMenuHandoff', 'rop3ReturnToMainMenu', 'rop3PaintFrame',
]);

const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

for (const name of EXTRACT) {
  assert.ok(found.has(name), `missing production function ${name}`);
}

const noop = () => {};

function createSession(chunk) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: chunk.length / 2, hex: chunk }] },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
    endSections: (id) => (id === 24 ? 1 : 0),
  });
}

function makeMenuContext(s, trace) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const paints = [];
  const rop3MissionPop = createRoP3MissionPop();
  const rop3PlayClock = { paused: 0, runMs: 0 };

  const adapters = createRoP3HostAdapters({
    ctx: {}, session: {},
    titleNative: {
      paint() {},
      key() {},
      resetMenu() {},
      async paintMenu() { trace.push('owner:mainmenu'); return {}; },
    },
  }, { only: ['title'] });

  const c = {
    rop3: {
      session: s,
      syncSceneFromVm: noop,
      paintQuickSaveBand: async () => {},
    },
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    notify: noop,
    disposeRoP3MiniGame: noop,
    rop3AppHidden: false,
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 50,
    rop3FramePeriodMs: 50,
    rop3PumpLastTs: 0,
    rop3LeaveFxSeen: 0,
    rop3PendingMainMenuHandoff: null,
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3MissionPop,
    rop3MissionPopBusy: false,
    rop3MissionPopShown: false,
    rop3MissionPopOps: null,
    rop3MissionPopOwnerPaints: 0,
    rop3WaitFrameRepainted: false,
    rop3WaitOverlayPop: null,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      saves: { quickSavePopup: null },
      audio: { handle: noop, poll: noop },
      gameover: {
        status: () => ({ mounted: false, freed: false, running: false }),
        unmount: noop,
      },
      credits: {
        status: () => ({ mounted: false, freed: false, running: false }),
        unmount: noop,
      },
      select: { status: () => ({ mounted: false }), unmount: noop },
      title: adapters.title,
    },
    rop3PlayClock,
    playtimePauseRoP3: noop,
    playtimeAdvanceRoP3: noop,
    createRoP3MissionPop,
    pushRoP3MissionPop,
    stepRoP3MissionPop,
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop: (ctx, ops) => {
      trace.push('mission:composite');
      paints.push(ops);
      return { painted: ops.length, missing: [] };
    },
    renderer: { ctx: {} },
    rop3HostArt: null,
    getMissionTitle: () => '정상 도달',
    rop3ShellCatalog: (fn, id) => fn(id),
    rop3ShellText: () => '미션 완료',
    rop3Mini: null,
    rop3Fx: {},
    syncRoP3SelectMount: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop,
    rop3HudPendingStep: () => 'none',
    rop3WorldNav: null,
    rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop,
    publishRoP3VmState: noop,
    rop3ResetWorldNav: noop,
    syncRoP3DialoguePaging: noop,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { paints.push('room'); },
    rop3PaintRoomAndDialogue: async (t) => { paints.push(`dlg:${t}`); },
    requestAnimationFrame: noop,
    paints,
  };

  const code = [...found.values()].join('\n');
  vm.runInContext(code, vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  return c;
}

test('S17-V01: a completed scheduled MainMenu frame retains the live mission notice above its owner', async () => {
  // op13(1) [0d 01] followed by op95(24) [5f 18]: ending 24 earns mission 5.
  const s = createSession('0d015f18');
  s.enterMap(0);
  const trace = [];
  const c = makeMenuContext(s, trace);

  c.rop3Pump(950);
  c.rop3Pump(1000);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  assert.equal(JSON.parse(c.canvas.dataset.rop3MissionPop).id, 5, 'toast earned on frame N');

  // One more in-game frame: the VM reaches idle (wait null) and the toast
  // steps to N+1, still live.
  c.rop3Pump(1060);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  assert.equal(s.wait, null, 'script idle before the menu handoff');

  // Production handoff to the main menu with the toast still live.
  c.rop3ReturnToMainMenu('test:handoff');
  assert.equal(c.rop3GameStarted, false, 'menu owns the frame after the handoff');
  assert.notEqual(c.canvas.dataset.rop3MissionPop, 'idle', 'toast still live at the menu');

  trace.length = 0;
  c.rop3Pump(1160);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  const scheduled = trace.slice();
  assert.deepEqual(scheduled, ['owner:mainmenu', 'mission:composite'],
    'MainFrame_Render @0x6e66c/@0x6e674: the scheduled menu frame completes the owner paint before MissionData_drawPop');

  const stateAfterScheduled = c.canvas.dataset.rop3MissionPop;
  trace.length = 0;
  c.rop3Pump(1176);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  assert.deepEqual(trace.slice(), [], 'extra rAF preserves the completed pixels (no lone toast composite)');

  trace.length = 0;
  c.rop3Pump(1192);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  assert.deepEqual(trace.slice(), [], 'second extra rAF preserves the completed pixels');
  assert.equal(c.canvas.dataset.rop3MissionPop, stateAfterScheduled, 'extra rAF does not advance state');
});
