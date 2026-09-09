import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../src/render/rop3/missionpop.js';

// Native EventMgr_setSwitch @ 0x44ee0 (0x450a0-0x450b8):
//   op95 arm calls GameData_setSwitchEndOn(endingId) and opens QuickSave(1).
// Native GameData_setSwitchEndOn @ 0x4f458 (0x4f488-0x4f4a4, 0x4f4d8):
//   Ending 24 (section 1) tail-calls GameData_setMissionSwitch(5, 1) @ 0x4eda4,
//   which pushes mission 5 to the MissionData queue immediately on first acquisition.
// Native MainFrame_Render @ 0x6e654:
//   0x6e66c calls the active owner Render (EventMgr_Render), ticking op95(24) in frame N.
//   0x6e674 unconditionally tail-calls MissionData_drawPop in the SAME frame.
// Native MissionData_drawPop @ 0x349e0:
//   Non-empty queue is popped at 0x34a58 and drawn through 0x34b34 immediately:
//   Frame N:   drawBase(249, 8, 50, 0)
//   Frame N+1: drawBase(246, 8, 100, 0)
//   Frame N+2: drawBase(240, 8, 100, 100) (full text visible)
//
// The port must drain and advance MissionData after the scheduled owner Process/Render,
// drawing the first slide-in frame during frame N without a 1-frame lag.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set([
  'rop3Pump', 'rop3GameSlice', 'rop3MissionPopSlice', 'rop3MissionPopDrain',
  'rop3MissionPopPaint', 'rop3PaintMissionPopOps', 'rop3PaintMissionPopupOverlay',
  'rop3PaintWaitOverlays', 'rop3PlaytimeSlice', 'rop3GameMenuSlice',
  'rop3QuickMenuSlice', 'rop3NotebookSlice', 'rop3QuickSaveBandSlice',
  'rop3ConsumeMainMenuHandoff',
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

function makeContext(s) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const paints = [];
  const rop3MissionPop = createRoP3MissionPop();
  const rop3PlayClock = { paused: 0, runMs: 0 };

  const c = {
    rop3: {
      session: s,
      syncSceneFromVm: noop,
      paintQuickSaveBand: async () => {},
    },
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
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
      gameover: { status: () => ({ mounted: false, freed: false, running: false }) },
      credits: { status: () => ({ mounted: false, freed: false, running: false }) },
    },
    rop3PlayClock,
    playtimePauseRoP3: noop,
    playtimeAdvanceRoP3: noop,
    createRoP3MissionPop,
    pushRoP3MissionPop,
    stepRoP3MissionPop,
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop: (ctx, ops) => {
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
    rop3PaintFrame: noop,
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

test('S17-V01: ending mission notice starts on frame N (MainFrame_Render tail MissionData_drawPop)', async () => {
  // op13(1) [0d 01] followed by op95(24) [5f 18]
  const s = createSession('0d015f18');
  s.enterMap(0);
  assert.equal(s.wait, 'delay', 'session starts in delay wait');

  const c = makeContext(s);

  // Prime pump anchor
  c.rop3Pump(950);

  // Frame N: delay expires, op95(24) executes in rop3GameSlice!
  c.rop3Pump(1000);
  await new Promise((r) => setTimeout(r, 15));
  c.check();

  assert.equal(s.wait, 'yield', 'tick executed op95 and entered yield');
  assert.ok(c.canvas.dataset.rop3MissionPop, 'mission pop must be active on frame N');
  const frameN = JSON.parse(c.canvas.dataset.rop3MissionPop);
  assert.equal(frameN.id, 5, 'mission 5 must be popped on frame N');
  assert.equal(frameN.x, 249, 'first frame slide-in x must be 249 (W + (3 - 0) * 3)');
  assert.equal(frameN.alpha, 50, 'first frame bg alpha must be 50 (0x32)');
  assert.equal(frameN.alpha2, 0, 'first frame text alpha must be 0');
  assert.equal(frameN.state, 0, 'state must be 0 (slide-in)');

  assert.ok(c.canvas.dataset.rop3MissionPopPaint, 'mission pop overlay must be painted on frame N');
  const paintN = JSON.parse(c.canvas.dataset.rop3MissionPopPaint);
  assert.equal(paintN.painted > 0, true, 'mission pop draw ops must be painted');

  // Frame N+1: next scheduled frame advances slide-in
  c.rop3Pump(1060);
  await new Promise((r) => setTimeout(r, 15));
  c.check();

  const frameN1 = JSON.parse(c.canvas.dataset.rop3MissionPop);
  assert.equal(frameN1.id, 5);
  assert.equal(frameN1.x, 246, 'second frame slide-in x must be 246 (W + (3 - 1) * 3)');
  assert.equal(frameN1.alpha, 100, 'second frame bg alpha must be 100');
  assert.equal(frameN1.alpha2, 0, 'second frame text alpha must be 0');
  assert.equal(frameN1.state, 0);

  // Frame N+2: third scheduled frame reaches fully visible text (state 1 held frame)
  c.rop3Pump(1120);
  await new Promise((r) => setTimeout(r, 15));
  c.check();

  const frameN2 = JSON.parse(c.canvas.dataset.rop3MissionPop);
  assert.equal(frameN2.id, 5);
  assert.equal(frameN2.x, 240, 'third frame x must be 240 (W)');
  assert.equal(frameN2.alpha, 100, 'third frame bg alpha must be 100');
  assert.equal(frameN2.alpha2, 100, 'third frame text alpha must be 100 (full text visible)');
  assert.equal(frameN2.state, 1, 'state must advance to 1 (held)');
});

test('S17-V01: an unfinished ending notice keeps advancing on main-menu frames', async () => {
  // MainFrame_Render @0x6e654 calls the current owner Render at 0x6e66c and
  // then unconditionally tail-calls MissionData_drawPop @0x6e674 — the loader
  // and MainMenu owners included. A queue produced by op95 must therefore keep
  // stepping while the player sits in the menu (native idle by draw 22).
  const s = createSession('0d015f18');
  s.enterMap(0);
  const c = makeContext(s);

  c.rop3Pump(950);
  c.rop3Pump(1000);
  await new Promise((r) => setTimeout(r, 15));
  c.check();
  assert.equal(JSON.parse(c.canvas.dataset.rop3MissionPop).id, 5, 'toast earned on frame N');

  // The ending returned to the main menu: every further scheduled frame is a
  // MainMenu owner frame. It must still advance the MissionData queue.
  c.rop3GameStarted = false;
  for (let i = 0; i < 40; i += 1) {
    c.rop3Pump(1060 + i * 60);
    await new Promise((r) => setTimeout(r, 5));
  }
  c.check();
  assert.equal(c.canvas.dataset.rop3MissionPop, 'idle', 'menu frames advance the toast until it expires');
});
