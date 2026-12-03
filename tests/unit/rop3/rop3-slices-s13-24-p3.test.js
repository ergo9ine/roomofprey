// Consolidated unit suite (11 source files): tests/unit/rop3/rop3-slices-s13-24-p3.test.js
import { after, before, describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { exportRoP3Checkpoint } from '../../../src/packs/rop3/core/checkpoint.js';
import { rop3MapViewRect, worldToScreenRoP3 } from '../../../src/packs/rop3/core/cursor.js';
import { createMiniGame, KEY, miniFrame, miniKeyPressed, miniKeyReleased, miniTouch, POPUP, timerRemaining } from '../../../src/packs/rop3/core/minigames/index.js';
import { createNative } from '../../../src/packs/rop3/core/minigames/native.js';
import { decodeRoP3FunctionChunk } from '../../../src/packs/rop3/core/opcode.js';
import { particleGenerate, particleOnIdle, particleOpen } from '../../../src/packs/rop3/core/particles.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3MissionPop, createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3, pushRoP3MissionPop, stepRoP3MissionPop } from '../../../src/packs/rop3/core/saves.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { describeChapterClock } from '../../../src/packs/rop3/render/hud.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../../../src/packs/rop3/render/missionpop.js';
import { rop3STimerSeconds } from '../../../src/packs/rop3/render/selectbar.js';
import { rop3ClockStripRead } from '../../../src/packs/rop3/render/timerhud.js';
import { createRoP3FrontAdapter, createRoP3HostAdapters, createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createRoP3QuickSaveMachine } from '../../../src/packs/rop3/ui/quicksave.js';
import { functionSource, hostContext, objectMethodSource } from '../../helpers/rop3-s18-host.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-s17-death-save-gameover-preserve.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-death-save-gameover-preserve", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
// Native QuickSave_KeyPressed @0x53020:
//   0x530a0-0x530ac: step 1 completed -> `mov r2,#4; strb r2,[em,#0x503]`
//   0x530b0: bl EventMgr_OnMsgEvent @0x41f54
// The write only moves em+0x503 to 4. EventMgr_Render @0x4c040 then dispatches
// the ALREADY ACTIVE gameover run to EventMgr_drawGameOver @0x442a8, whose
// state-4 tail calls EventMgr_freeGameOver @0x43548: 0x43568 stores 0xFF and
// EventMgr_tickMovie @0x4a04c-0x4a05c resumes the parked script tail. The
// acknowledgement therefore dismisses the live death; it never replaces its
// ending id or skips gameoverResolve.

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const hook = (() => {
  let text = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      const prop = node.init?.properties?.find((p) => p.key?.name === 'onMsgEvent');
      if (prop) text = source.slice(...prop.range);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.ok(text, 'missing production rop3Session.onMsgEvent hook');
  return text;
})();

function harness() {
  const events = [];
  const session = {
    wait: 'gameover',
    gameoverId: () => 5,
    gameoverWait: () => ({ release: () => events.push('release') }),
    gameoverFlushEndings: () => events.push('flush'),
    gameoverResolve: () => { events.push('resolve'); session.wait = 'dialogue'; return {}; },
    gameoverCollectionSave: () => true,
  };
  const adapters = createRoP3HostAdapters({ session, content: () => ({ textBanks: { 't/T_SYS': { entries: [] } } }) }, { only: ['gameover'] });
  const rop3Host = { gameover: adapters.gameover };
  // The exact production hook source, wired to the real gameover adapter.
  session.onMsgEvent = vm.runInContext(`({${hook}}).onMsgEvent`, vm.createContext({ rop3Host }));
  return { session, gameover: adapters.gameover, events };
}

function reachDoneNotice(adapter) {
  assert.equal(adapter.mount({ endingId: 5 }), true);
  for (let f = 0; f < 81; f += 1) adapter.tick(50); // QuickSave_OnMsgOpen(1) on the state-3 entry frame
  assert.equal(adapter.status().saveDone, false, 'collection modal is open but not written');
  for (let f = 0; f < 3; f += 1) adapter.tick(50); // SysMenu_ProcessSave 3 -> 2 -> 1
  assert.equal(adapter.status().saveDone, true, 'collection write reached step 1');
}

test('S17-03: acknowledging a death collection save dismisses the live run and resolves it', () => {
  const { session, gameover, events } = harness();
  reachDoneNotice(gameover);

  assert.equal(gameover.status().endingId, 5, 'death run carries its ending id');
  assert.equal(gameover.status().state, 3, 'death run is parked in SAVE_WAIT');

  assert.equal(gameover.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4 on the live run');
  assert.equal(gameover.status().endingId, 5, 'the live death run keeps its ending id');
  assert.equal(gameover.status().state, 4, 'the live run advances to state 4 (FREE)');
  assert.equal(gameover.status().freed, false, 'the state-4 black frame is still drawn under the wait');

  gameover.tick(50);
  assert.equal(gameover.status().freed, false, 'EventMgr_drawGameOver @0x442a8 draws state 4 before freeGameOver');
  gameover.tick(50);
  assert.equal(gameover.status().freed, true, 'freeGameOver @0x43548 tears the run down');
  assert.deepEqual(events, ['release', 'flush', 'resolve'], 'the live wait is released and gameoverResolve still runs');
  assert.equal(session.wait, 'dialogue', 'the VM resumed the authored tail');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-ending-mission-toast-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-ending-mission-toast-boundary", async () => {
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

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-ending-return-loader-delay.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-ending-return-loader-delay", async () => {
// Native EventMgr_tickEvent @ 0x4bed4 (0x4bfb4-0x4bfc0), LoadFrame_Process @ 0x6d8cc, LoadFrame_Finalize @ 0x6d7e0:
// On encountering op28 (em+0x502 != 0), EventMgr_tickEvent installs LoadFrame_setLoadWhat(5) and returns 0.
// EventMgr_Render @ 0x4c02c returns immediately without replacing the current frame's framebuffer.
// The newly installed LoadFrame_Process runs on the NEXT MainFrame_Process, where LoadFrame_Finalize
// @ 0x6d858-0x6d864 opens MainMenu (MainMenu_OnMsgOpen(1)) and starts its BGM (SM_PlayBg(1)).
// The port must stage the lw5 hand-off and execute it in the next Process phase, not synchronously on the op28 slice.

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set(['rop3GameSlice', 'rop3ConsumeMainMenuHandoff']);
const found = new Map();
let keydownSource = null;
const appAst = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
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
})(appAst);
const startRange = appAst.body.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'startRoP3')?.range;
assert.ok(startRange, 'missing startRoP3');
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener'
    && node.arguments?.[0]?.value === 'keydown'
    && node.range[0] > startRange[0] && node.range[1] < startRange[1]) {
    keydownSource = source.slice(...node.arguments[1].range);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(appAst);
assert.ok(found.has('rop3GameSlice'), 'missing production function rop3GameSlice');
assert.ok(found.has('rop3ConsumeMainMenuHandoff'), 'missing production function rop3ConsumeMainMenuHandoff');
assert.ok(keydownSource, 'missing production pack-3 keydown listener');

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
  });
}

function makeGameSliceContext(s) {
  const events = [];
  const keyCalls = [];
  let dismissedCount = 0;
  const c = {
    rop3: { session: s, syncSceneFromVm: noop },
    canvas: { dataset: {} },
    gate: { isCurrent: () => true },
    token: 1,
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3LeaveFxSeen: 0,
    rop3PendingMainMenuHandoff: null,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      saves: {
        quickSavePopup: { text: 'notice' },
        dismiss: () => { dismissedCount += 1; events.push('saves:dismiss'); },
        status: () => ({ quickSaveState: 1 }),
        handleKey: (key) => { keyCalls.push(key); return { closed: true, step: 0 }; },
      },
      menu: { status: () => ({ popup: null }) },
      audio: { handle: (ev) => events.push(`audio:${ev.type}:${ev.opcode ?? ''}`), poll: noop, noteGesture: noop },
      gameover: { status: () => ({ mounted: false, freed: false, running: false }) },
      credits: { status: () => ({ mounted: false, freed: false, running: false }) },
      title: {
        openMainMenu: (opts) => { events.push(`title:openMainMenu:${opts?.full}`); },
      },
    },
    rop3ReturnToMainMenu(via) {
      c.rop3GameStarted = false;
      c.canvas.dataset.rop3MainMenuVia = String(via);
      events.push(`returnToMainMenu:${via}`);
      c.rop3Host.audio.handle({ type: 'opcode', opcode: 28 });
      c.rop3Host.title.openMainMenu({ full: true });
    },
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
    rop3PaintWaitOverlays: noop,
    rop3ResetWorldNav: noop,
    syncRoP3DialoguePaging: noop,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { events.push('paint:room'); },
    rop3PaintRoomAndDialogue: async (t) => { events.push(`dlg:${t}`); },
    events,
    getDismissedCount: () => dismissedCount,
  };
  const context = vm.createContext(c);
  vm.runInContext(
    `${found.get('rop3ConsumeMainMenuHandoff')}\n${found.get('rop3GameSlice')}\n` +
    'globalThis.gameSlice = rop3GameSlice; globalThis.consumeHandoff = rop3ConsumeMainMenuHandoff;',
    context,
    { timeout: 10000 },
  );
  vm.runInContext(`globalThis.reviewKey = ${keydownSource};`, context, { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  c.getKeyCalls = () => keyCalls;
  return c;
}

test('S17-05: op28 completion slice retains frame without opening main menu; next Process opens menu', async () => {
  // op28 [1c] (sets leaveToScene = 1, yields to complete chunk with sceneResources loadWhat 5)
  const s = createSession('1c');
  s.enterMap(0);
  assert.equal(s.wait, 'yield', 'session entered op28 yield');

  const c = makeGameSliceContext(s);

  // Frame N: yield resumes, chunk completes and emits sceneResources lw5.
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  // On Frame N (requesting frame):
  // Main menu must NOT have been opened yet, and the game must still be started.
  assert.equal(c.rop3GameStarted, true, 'requesting frame N must keep game started');
  assert.equal(c.canvas.dataset.rop3MainMenuVia, undefined, 'main menu must NOT open on requesting frame N');
  assert.equal(c.getDismissedCount(), 0, 'requesting frame N preserves popup notice');
  assert.equal(c.events.some((e) => e.startsWith('title:openMainMenu')), false, 'openMainMenu must not be called on frame N');

  // Frame N+1: next scheduled Process phase (LoadFrame_Process @0x6d8cc -> LoadFrame_Finalize @0x6d7e0)
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  // On Frame N+1:
  assert.equal(c.rop3GameStarted, false, 'frame N+1 must exit to main menu');
  assert.equal(c.canvas.dataset.rop3MainMenuVia, 'lw5:op28', 'main menu must open via lw5:op28 on frame N+1');
  assert.equal(c.getDismissedCount(), 1, 'frame N+1 teardown drops popup notice');
  assert.equal(c.events.some((e) => e === 'title:openMainMenu:true'), true, 'openMainMenu must be called on frame N+1');
});

test('S17-05: the pending lw5 loader owns input immediately (MainFrame_NullKey)', async () => {
  // LoadFrame_setLoadWhat @0x6d750 stores loadWhat and tail-calls
  // LoadFrame_SetElementFunc @0x6d6f4; the executed element slots are
  // LoadFrame_Process @0x6d8cc, LoadFrame_Render @0x6d77c and
  // MainFrame_NullKey @0x6dadc for the key handlers. A key between the request
  // and the next Process is therefore inert and never reaches the completed
  // QuickSave notice.
  const s = createSession('1c');
  s.enterMap(0);
  const c = makeGameSliceContext(s);

  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();
  assert.equal(c.rop3PendingMainMenuHandoff, 'lw5:op28', 'frame N staged the loader hand-off');
  assert.equal(!!c.rop3Host.saves.quickSavePopup, true, 'completed save notice is still mounted');

  let prevented = 0;
  let stopped = 0;
  c.reviewKey({
    key: 'Enter',
    target: null,
    preventDefault() { prevented += 1; },
    stopPropagation() { stopped += 1; },
  });

  c.check();
  assert.deepEqual(c.getKeyCalls(), [], 'the old QuickSave owner receives no key');
  assert.equal(!!c.rop3Host.saves.quickSavePopup, true, 'the notice is not dismissed by the inert interval');
  assert.equal(c.rop3Host.gameover.status().mounted, false, 'no gameover cleanup is mounted');
  assert.equal(prevented, 1, 'the loader swallows the key');
  assert.equal(stopped, 1, 'the key does not propagate');

  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();
  assert.equal(c.rop3GameStarted, false, 'next Process still opens the main menu');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-menu-toast-paint-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-menu-toast-paint-order", async () => {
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

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-nondeath-save-gameover-cleanup.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-nondeath-save-gameover-cleanup", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
// Native QuickSave_KeyPressed @ 0x53020 (0x530a8-0x530ac) & EventMgr_drawGameOver @ 0x442a8:
// ORIGINAL-BUG P3-S17-R2-03: On dismissing a completed scripted save notice (step 1),
// QuickSave_KeyPressed unconditionally writes 4 to _eventManager+0x503 and calls EventMgr_OnMsgEvent(4).
// Even on a non-death save (e.g. op95 ending collection save), this triggers EventMgr_drawGameOver
// to render one full black cleanup frame (state 4, phase 'dismiss') before freeGameOver @ 0x44544
// restores em+0x503 to 0xFF.

test('S17-03: acknowledging non-death scripted save reproduces APK gameover state 4 black cleanup frame', () => {
  const events = [];
  const fakeSession = {
    onMsgEvent(type) {
      events.push({ type: 'onMsgEvent', arg: type });
      if (type === 4) {
        // ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed @0x530a8 unconditionally writes 4 to em+0x503 on step 1 dismissal
        adapters.gameover.mountCleanup();
      }
    },
  };

  const fakeCtx = {
    ctx: {
      save() {},
      restore() {},
      fillRect() {},
      set fillStyle(_v) {},
      set globalAlpha(_v) {},
    },
    assets() {
      return {
        banks: { 'i/IMG_GO_GRA': { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      };
    },
    session: fakeSession,
  };

  const adapters = createRoP3HostAdapters(fakeCtx, { only: ['gameover'] });

  // Create a scripted quicksave machine (op95 mode 1)
  const qs = createRoP3QuickSaveMachine({
    saves: { saveRun: () => true },
    session: fakeSession,
    textFor: () => '저장 완료',
  });
  qs.requestQuickSave({ mode: 1, msg: 0x12 });
  // Step into DONE (step 1)
  qs.tick(50); // BUSY
  qs.tick(50); // DONE

  assert.equal(qs.saveStep, 1, 'quicksave must be in step 1 (DONE)');

  // Dismissing step 1 of scripted save triggers onMsgEvent(4)
  const dismissResult = qs.handleKey('OK');
  assert.equal(dismissResult.closed, true, 'quicksave must close');
  assert.deepEqual(events, [{ type: 'onMsgEvent', arg: 4 }], 'onMsgEvent(4) must be called');

  // Verify that gameover adapter was mounted for state 4 cleanup:
  assert.equal(adapters.gameover.status().mounted, true, 'gameover adapter must be mounted for cleanup');
  assert.equal(adapters.gameover.status().state, 4, 'gameover state must be 4 (FREE/dismiss)');
  assert.equal(adapters.gameover.status().freed, false, 'freed must be false during cleanup frame');

  // The cleanup frame must paint as black (phase 'dismiss'):
  const audit = adapters.gameover.paint();
  assert.ok(audit, 'cleanup audit must exist');
  assert.equal(audit.phase, 'dismiss', 'cleanup plan phase must be dismiss');
  assert.equal(audit.ops.length, 1, 'cleanup plan draws only black fill');
  assert.equal(audit.ops[0].kind, 'fill');

  // First tick enters teardown and stages release:
  adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, false, 'cleanup frame is rendered under wait');

  // Second tick completes release and unmounts:
  adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, true, 'cleanup must be freed on following tick');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-terminal-entry-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-terminal-entry-frame", async () => {
// Native EventMgr_Render @ 0x4bfe4:
// 0x4c024: bl EventMgr_tickEvent
// 0x4c040: ldrb r3, [r6, #0x503]; cmp r3, #0xff; bne #0x4c270 -> EventMgr_drawGameOver
// 0x4c04c: ldrb ip, [r6, #0x5c9]; cmp ip, #0; bne #0x4c264 -> EventMgr_drawStaff
// After tickEvent, EventMgr_Render immediately checks for newly active gameover or credits
// and draws that terminal in the same Render frame without painting an underlying room frame.

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set(['rop3GameSlice']);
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
assert.ok(found.has('rop3GameSlice'), 'missing production function rop3GameSlice');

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
  });
}

function makeGameSliceContext(s) {
  const paints = [];
  const c = {
    rop3: { session: s, syncSceneFromVm: noop },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      saves: {},
      audio: { handle: noop, poll: noop },
      gameover: {
        _status: { mounted: false, freed: false, running: false },
        status() { return this._status; },
        mount(opts) {
          this._status.mounted = true;
          this._status.running = true;
          this._status.endingId = opts?.endingId ?? 0;
          paints.push('mount:gameover');
        },
        tick(dt) { paints.push(`tick:gameover:${dt}`); },
        paint() { paints.push('paint:gameover'); },
        unmount() { this._status.mounted = false; this._status.running = false; paints.push('unmount:gameover'); },
      },
      credits: {
        _status: { mounted: false, freed: false, running: false },
        status() { return this._status; },
        mount() {
          this._status.mounted = true;
          this._status.running = true;
          paints.push('mount:credits');
          return true;
        },
        tick(dt) { paints.push(`tick:credits:${dt}`); },
        paint() { paints.push('paint:credits'); },
        unmount() { this._status.mounted = false; this._status.running = false; paints.push('unmount:credits'); },
      },
    },
    rop3Session: {
      gameoverId: () => s.gameOverId ?? 5,
    },
    ensureRoP3GameOverMount() {
      if (c.rop3Host.gameover.status().mounted) return;
      c.rop3Host.gameover.mount({ endingId: c.rop3Session.gameoverId() });
    },
    ensureRoP3CreditsMount() {
      if (c.rop3Host.credits.status().mounted) return;
      c.rop3Host.credits.mount();
    },
    refreshRoP3RoomAfterTerminal: async () => {},
    rop3Mini: null, rop3Fx: {},
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, publishRoP3VmState: noop, rop3PaintWaitOverlays: noop,
    rop3ResetWorldNav: noop, syncRoP3DialoguePaging: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => { paints.push('paint:room'); },
    rop3PaintRoomAndDialogue: async (t) => { paints.push(`dlg:${t}`); },
    paints,
  };
  vm.runInContext(`${found.get('rop3GameSlice')}\nglobalThis.gameSlice = rop3GameSlice;`,
    vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined, `host error: ${c.canvas.dataset.rop3HostError}`);
  };
  return c;
}

test('S17-04: timed wait tick entering gameover paints gameover immediately without extra room frame', async () => {
  // op13(1) [0d 01] followed by op18(5) [12 05]
  const s = createSession('0d011205');
  s.enterMap(0);
  assert.equal(s.wait, 'delay', 'session starts in delay wait');

  const c = makeGameSliceContext(s);
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  assert.equal(s.wait, 'gameover', 'tick entered gameover');
  assert.equal(c.rop3Host.gameover.status().mounted, true, 'gameover must be mounted in the same slice');
  assert.equal(c.paints.includes('paint:room'), false, 'must NOT paint room on terminal entry frame');
  assert.deepEqual(c.paints, ['mount:gameover', 'tick:gameover:50', 'paint:gameover']);
});

test('S17-04: timed wait tick entering credits paints credits immediately without extra room frame', async () => {
  // op13(1) [0d 01] followed by op30 [1e]
  const s = createSession('0d011e');
  s.enterMap(0);
  assert.equal(s.wait, 'delay', 'session starts in delay wait');

  const c = makeGameSliceContext(s);
  c.rop3RoomWallPendingMs = 50;
  await c.gameSlice();
  c.check();

  assert.equal(s.wait, 'credits', 'tick entered credits');
  assert.equal(c.rop3Host.credits.status().mounted, true, 'credits must be mounted in the same slice');
  assert.equal(c.paints.includes('paint:room'), false, 'must NOT paint room on terminal entry frame');
  assert.deepEqual(c.paints, ['mount:credits', 'tick:credits:50', 'paint:credits']);
});

test('S17-04: a nonterminal slice reaches its owner Process/Render synchronously', async () => {
  // op55 [37 00 00 01]: manual text box (dwell byte 1) on the real VM.
  // Native MiniGame_Render @0x7dd98 calls Process at 0x7ddcc BEFORE drawing at
  // 0x7de04, and EventMgr_Render @0x4bfe4 only dispatches a terminal after
  // tickEvent @0x4c024. rop3Pump @34590 starts the slice with `void` and paints
  // at 34600, so an ordinary frame must not suspend on a terminal probe.
  const s = createSession('37000001');
  s.enterMap(0);
  assert.equal(s.wait, 'dialogue', 'session parked on the manual hint box');

  const c = makeGameSliceContext(s);
  const slice = c.gameSlice();
  assert.ok(c.paints.some((p) => String(p).startsWith('dlg:')), 'owner paint starts in the same synchronous slice');
  await slice;
  c.check();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-terminal-release-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-terminal-release-lifecycle", async () => {
// Native EventMgr_Render @ 0x4bfe4, EventMgr_drawStaff @ 0x46150, EventMgr_drawGameOver @ 0x442a8:
// - 0x4c024 calls tickEvent BEFORE dispatching drawGameOver at 0x4c270 or drawStaff at 0x4c264.
// - EventMgr_drawStaff draws the threshold frame (899) and calls freeStaff @ 0x4633c at the END of drawing.
//   tickMovie 0x4a024 only resumes bytecode on the following tick (tick 900).
// - EventMgr_drawGameOver 0x442e4 draws full black for state 4 and calls freeGameOver @ 0x44544 at the END.
//   tickMovie 0x4a04c only resumes bytecode on the following tick.
// - In both cases, the final completion snapshot owns its entire frame, and the VM wait is released
//   on the subsequent scheduled tick.

test('S17-02: credits completion frame (899) is painted under wait, and released on following tick (900)', () => {
  const calls = [];
  let waitBusy = false;
  const fakeSession = {
    creditsWait() {
      return {
        busy() { return waitBusy; },
        arm() { waitBusy = true; },
        release() { waitBusy = false; calls.push('releaseWait'); },
      };
    },
    creditsResolve() {
      calls.push('creditsResolve');
    },
    creditsFinished() {
      calls.push('creditsFinished');
    },
  };

  const fakeCtx = {
    ctx: {
      save() {},
      restore() {},
      fillRect() {},
      set fillStyle(_v) {},
      set globalAlpha(_v) {},
    },
    content() {
      return {
        text: () => 'Credit Line',
      };
    },
    assets() {
      return {
        font: {
          font: {},
          layout: (str) => ({
            pages: [
              {
                lines: str.split(';').map((t, idx) => ({
                  text: t,
                  width: 60,
                  lineIndex: idx,
                })),
              },
            ],
          }),
          drawPage() {},
        },
      };
    },
    session: fakeSession,
  };

  const creditsText = new Array(144).fill('Credit Line').join(';');
  const adapters = createRoP3HostAdapters(fakeCtx, { only: ['credits'] });
  assert.equal(adapters.credits.mount({ text: creditsText }), true);
  fakeSession.creditsWait().arm();

  // Tick until frame 899 (credits threshold frame)
  for (let i = 0; i < 899; i += 1) {
    adapters.credits.tick(50);
  }

  // At frame 899, credits must be marked done, but NOT yet released:
  assert.equal(adapters.credits.status().frame, 899, 'frame must be 899');
  assert.equal(adapters.credits.status().done, true, 'credits must be done at threshold');
  assert.equal(calls.includes('creditsResolve'), false, 'creditsResolve must NOT be called on frame 899');
  assert.equal(adapters.credits.status().freed, false, 'credits must not be freed on frame 899');

  // Frame 899 must be paintable:
  const paintAudit = adapters.credits.paint();
  assert.ok(paintAudit, 'completion frame 899 must paint');
  assert.equal(paintAudit.frame, 899, 'painted frame must be 899');

  // Next scheduled tick (tick 900) releases the wait and resumes VM tail:
  adapters.credits.tick(50);
  assert.equal(calls.includes('creditsResolve'), true, 'creditsResolve must be called on tick 900');
  assert.equal(adapters.credits.status().freed, true, 'credits must be marked freed on tick 900');
});

test('S17-02: gameover teardown frame (state 4) is painted as black, and released on following tick', () => {
  const calls = [];
  let waitBusy = false;
  const fakeSession = {
    gameoverId() { return 13; },
    gameoverWait() {
      return {
        busy() { return waitBusy; },
        arm() { waitBusy = true; },
        release() { waitBusy = false; calls.push('releaseWait'); },
      };
    },
    gameoverFlushEndings() {
      calls.push('gameoverFlushEndings');
    },
    gameoverResolve() {
      calls.push('gameoverResolve');
    },
  };

  let paintedPhase = null;
  const fakeCtx = {
    ctx: {
      save() {},
      restore() {},
      fillRect() {},
      set fillStyle(_v) {},
      set globalAlpha(_v) {},
    },
    assets() {
      return {
        banks: { 'i/IMG_GO_GRA': { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      };
    },
    session: fakeSession,
  };

  const adapters = createRoP3HostAdapters(fakeCtx, { only: ['gameover'] });
  assert.equal(adapters.gameover.mount({ endingId: 13 }), true);
  fakeSession.gameoverWait().arm();

  // Run through states 0, 1, 2 into state 3 (SAVE_WAIT)
  for (let i = 0; i < 300 && adapters.gameover.status().state !== 3; i += 1) {
    adapters.gameover.tick(50);
  }
  assert.equal(adapters.gameover.status().state, 3, 'reached state 3');

  // Advance collection save to step 1
  for (let i = 0; i < 8 && adapters.gameover.status().saveDone !== true; i += 1) {
    adapters.gameover.tick(50);
  }
  assert.equal(adapters.gameover.status().saveDone, true, 'modal save done');

  // Player dismisses the modal: state transitions to 4 (FREE)
  assert.equal(adapters.gameover.handleKey('OK'), 'accepted');

  // Next tick advances into teardown (state 4 black frame):
  adapters.gameover.tick(50);
  assert.equal(calls.includes('gameoverResolve'), false, 'gameoverResolve must NOT be called on teardown frame');
  assert.equal(adapters.gameover.status().freed, false, 'gameover must not be marked freed on teardown frame');

  // The teardown frame must be painted:
  const plan = adapters.gameover.paint();
  assert.ok(plan, 'teardown frame must paint');
  assert.equal(plan.phase, 'dismiss', 'teardown frame phase must be dismiss (black frame)');

  // Next scheduled tick releases the wait and resolves the VM:
  adapters.gameover.tick(50);
  assert.equal(calls.includes('gameoverResolve'), true, 'gameoverResolve must be called on following tick');
  assert.equal(adapters.gameover.status().freed, true, 'gameover must be marked freed on following tick');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s17-title-toast-paint-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s17-title-toast-paint-order", async () => {
/** S17-V01 — every title owner Render completes before the MissionData_drawPop tail.
 *
 *  Native MainFrame_Render @0x6e654 (libroomofprey3.arm32, ARM):
 *    0x6e66c calls the active owner Render through nBASE_Render, returns at
 *    0x6e670, then 0x6e674 tail-calls MissionData_drawPop @0x349e0. Every
 *    scheduled frame paints its owner first and the live mission notice
 *    last, whatever the owner is (MainMenu, QuitMenu, StartMenu confirm).
 *  Native LoadFrame_Finalize @0x6d7e0 (lw5 arm): 0x6d858 calls
 *    MainMenu_OnMsgOpen(1) @0x712e0, which installs MainMenu_Render through
 *    MainFrame_ElementAt @0x6dcb8 (0x71358); the completed handoff frame
 *    then renders that owner before MissionData_drawPop.
 *  Native MainMenu_KeyPressed @0x70fb4: key -16 uses jump-table entry
 *    0x70fd0 -> 0x71128/0x7112c -> QuitMenu_OnMsgOpen @0x6f764.
 *
 *  The shipped ms/SCR_M_143 F2 tail at byte 58 is the original ending-24
 *  cascade: 5f18 (op95 ending 24; d/DI_05 record 24 section is 1, which
 *  GameData_setSwitchEndOn @0x4f458 maps to mission 5), 37032401 (op55
 *  hint text 36, player-acknowledged), 0d05 (five-frame delay), 1c (op28
 *  return to the main menu through the staged lw5 loader). Acknowledging
 *  the hint reaches MainMenu with the 21-frame mission notice still live.
 *
 *  These tests drive the production host pump, the production game slice
 *  and the real title adapter wired to the real boot painters (warm asset
 *  caches, no artificial delay), and assert the completed paint order of
 *  the lw5 handoff frame, the CLR -> QuitMenu frame and the StartMenu ->
 *  Continue confirmation frame. Extra rAFs keep the completed pixels.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(A3, name), 'utf8'));
const CONTENT = readJson('content.json');
const DIMS = new Map(readJson('manifest.json').images.map((i) => [i.src, i]));

// Original ms/SCR_M_143 F2 bytes at offset 58 (F2 length 67).
const SHIPPED_TAIL = '5f18370324010d051c';

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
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
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

function createTailSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: SHIPPED_TAIL.length / 2, hex: SHIPPED_TAIL }] },
    strings: { count: 37, entries: Array.from({ length: 37 }, (_, id) => ({ id, text: `text${id}` })) },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
    endSections: (id) => (id === 24 ? 1 : 0),
  });
  s.enterMap(0);
  return s;
}

async function createWorld() {
  const trace = [];
  const box = { owner: 'mainmenu', seenOwner: false };
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect(x, y, w, h) {
      if (!box.seenOwner && x === 0 && y === 0 && w === 240 && h === 400) {
        trace.push(`owner:${box.owner}`); box.seenOwner = true;
      }
    },
    drawImage() {}, fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const d = DIMS.get(src);
      assert.ok(d, `missing image ${src}`);
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3', setStatus() {},
  });
  const s = createTailSession();
  const canvas = { width: 240, height: 400, dataset: {} };
  const paints = [];
  const rop3MissionPop = createRoP3MissionPop();
  const rop3PlayClock = { paused: 0, runMs: 0 };
  const c = {
    rop3: { session: s, syncSceneFromVm: noop, paintQuickSaveBand: async () => {} },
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
    rop3PaintFrameDue: true,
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
      gameover: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      credits: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      select: { status: () => ({ mounted: false }), unmount: noop },
      title: null,
    },
    rop3PlayClock,
    playtimePauseRoP3: noop,
    playtimeAdvanceRoP3: noop,
    createRoP3MissionPop,
    pushRoP3MissionPop,
    stepRoP3MissionPop,
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop: (ignored, ops) => {
      trace.push('mission:composite');
      paints.push(ops);
      return { painted: ops.length, missing: [] };
    },
    renderer,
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
  c.rop3Host.title = createRoP3TitleAdapter({
    ctx, content: () => CONTENT,
    publish: (key, value) => { canvas.dataset[key] = String(value); },
    session: { titleHasSave: () => true, titleReadData: () => ({ hasKg: false }), titleOnPhase() {}, titleActivate() {} },
    titleNative: {
      paint: () => boot.paintTitle(), key: (code) => boot.titleKey(code),
      paintMenu: (sel) => boot.paintMainMenu(sel), resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: (...args) => boot.paintStartMenu(...args), openStart: (...args) => boot.openStartMenu(...args),
      startReady: () => boot.startMenuReady(), startMoved: () => boot.startMenuMoved(),
      paintConfirm: (...args) => boot.paintStartConfirm(...args), openConfirm: (...args) => boot.openStartConfirm(...args),
      paintQuit: (...args) => boot.paintQuitMenu(...args), openQuit: (...args) => boot.openQuitMenu(...args),
      quitReady: () => boot.quitMenuReady(), quitMoved: () => boot.quitMenuMoved(),
    },
  });
  const code = [...found.values()].join('\n');
  vm.runInContext(code, vm.createContext(c), { timeout: 10000 });
  c.check = () => {
    assert.equal(canvas.dataset.rop3HostError, undefined, `host error: ${canvas.dataset.rop3HostError}`);
    assert.ok(!canvas.dataset.rop3TitleError, `title error: ${canvas.dataset.rop3TitleError}`);
  };
  // Warm the real production asset caches. No artificial delay or stalled I/O.
  await boot.paintMainMenu(0);
  await boot.paintQuitMenu();
  async function pump(ts) {
    trace.length = 0; box.seenOwner = false;
    c.rop3Pump(ts);
    await settle(20);
    c.check();
    return { ts, trace: trace.slice(), toast: canvas.dataset.rop3MissionPop, due: c.rop3PaintFrameDue };
  }
  return {
    s, c, boot, trace, pump,
    setOwner: (name) => { box.owner = name; },
  };
}

/** Run the shipped ending-24 tail: hint acknowledgement, five-frame delay,
//  op28 staged loader. Returns the pump clock and the handoff frame record. */
async function driveShippedTailToMenu(w) {
  let ts = 950;
  await w.pump(ts);
  for (let i = 0; i < 5 && w.s.wait !== 'dialogue'; i += 1) await w.pump(ts += 60);
  assert.equal(w.s.wait, 'dialogue');
  assert.equal(w.s.dialogue.textId, 36);
  assert.equal(w.s.dialogue.dwell, null);
  w.s.advanceDialogue();
  let handoff = null;
  for (let i = 0; i < 16 && w.c.rop3GameStarted; i += 1) {
    handoff = await w.pump(ts += 60);
    if (!w.c.rop3GameStarted) break;
  }
  assert.equal(w.c.rop3GameStarted, false, 'original op28 tail reaches MainMenu through the production staged loader');
  assert.notEqual(w.c.canvas.dataset.rop3MissionPop, 'idle', 'mission 5 notice still live at the menu');
  return { ts, handoff };
}

test('S17-V01: the lw5 handoff frame renders MainMenu before the live mission notice', async () => {
  const w = await createWorld();
  const { ts, handoff } = await driveShippedTailToMenu(w);
  assert.deepEqual(handoff.trace, ['owner:mainmenu', 'mission:composite'],
    'LoadFrame_Finalize @0x6d858 installs MainMenu_Render, and MainFrame_Render @0x6e66c/@0x6e674 renders it before MissionData_drawPop in the completed handoff frame');
  const toast = w.c.canvas.dataset.rop3MissionPop;
  assert.deepEqual((await w.pump(ts + 16)).trace, [], 'extra rAF preserves the completed handoff pixels');
  assert.deepEqual((await w.pump(ts + 32)).trace, [], 'second extra rAF preserves the completed handoff pixels');
  assert.equal(w.c.canvas.dataset.rop3MissionPop, toast, 'extra rAF does not advance the notice');
});

test('S17-V01: the CLR QuitMenu frame renders its owner before the live mission notice', async () => {
  const w = await createWorld();
  let { ts } = await driveShippedTailToMenu(w);
  ts += 60;
  assert.deepEqual((await w.pump(ts)).trace, ['owner:mainmenu', 'mission:composite'], 'steady MainMenu frame');
  assert.deepEqual((await w.pump(ts + 16)).trace, []);
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
  const key = w.c.rop3Host.title.handleKey('CLR');
  assert.equal(key, 'quit-menu', 'MainMenu_KeyPressed -16 @0x70fb4/0x71128 opens QuitMenu');
  assert.equal(w.c.rop3Host.title.status().phase, 'quitmenu');
  w.setOwner('quitmenu');
  ts += 60;
  assert.deepEqual((await w.pump(ts)).trace, ['owner:quitmenu', 'mission:composite'],
    'MainFrame_Render @0x6e66c/@0x6e674: QuitMenu_Render @0x6f8fc completes before MissionData_drawPop');
  assert.deepEqual((await w.pump(ts + 16)).trace, [], 'extra rAF preserves the completed QuitMenu pixels');
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
});

test('S17-V01: the Continue confirmation frame renders its owner before the live mission notice', async () => {
  const w = await createWorld();
  let { ts } = await driveShippedTailToMenu(w);
  ts += 60;
  assert.deepEqual((await w.pump(ts)).trace, ['owner:mainmenu', 'mission:composite'], 'steady MainMenu frame');
  assert.deepEqual((await w.pump(ts + 16)).trace, []);
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
  w.c.rop3Host.title.handleKey('OK');
  assert.equal(w.c.rop3Host.title.status().phase, 'start');
  w.setOwner('startmenu');
  for (let i = 0; i < 12 && !w.boot.startMenuReady(); i += 1) await w.pump(ts += 60);
  assert.equal(w.boot.startMenuReady(), true, 'start paper settles');
  w.c.rop3Host.title.handleKey('OK');
  assert.equal(w.c.rop3Host.title.status().phase, 'confirm');
  w.setOwner('confirm');
  ts += 60;
  assert.deepEqual((await w.pump(ts)).trace, ['owner:confirm', 'mission:composite'],
    'MainFrame_Render @0x6e66c/@0x6e674: the confirm owner Render completes before MissionData_drawPop');
  assert.deepEqual((await w.pump(ts + 16)).trace, [], 'extra rAF preserves the completed confirmation pixels');
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-clocks.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-clocks", async () => {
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


const ROOT = new URL('../', __TESTS_URL);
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-lifecycle", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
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


const ROOT = new URL('../', __TESTS_URL);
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-clock-boundaries.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-clock-boundaries", async () => {
/** S18 round 2: timer/connection clocks are sampled at the native calls.
 *
 * Native:
 *  - GameFrame_TimerOn @0x501a8 samples at 0x501c4, then the TimerPause(0)
 *    and TimerPause(1) calls sample again (@0x50110-@0x50114,
 *    @0x50120-@0x50138): the construction interval is accumulated.
 *  - GameFrame_drawTimer @0x5129c calls getCurRemainTime (sample @0x500b0)
 *    for the strip/alarm remaining, then independently samples at 0x51c9c
 *    before the elapsed/expiry compare.
 *  - MiniGame_TimerSet @0x79180 samples at 0x7919c and TimerPause(1) samples
 *    again at 0x79138.
 *  - Network_checkConnTime @0x7fca0 samples at 0x7fcc0 when called from
 *    NetMenu_Render @0x81b7c/@0x81c64, after the frame's awaited art work.
 */


const ROOT = new URL('../', __TESTS_URL);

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

function sequence(values, fallback) {
  let i = 0;
  return () => (i < values.length ? values[i++] : fallback);
}

test('S18-08: GameFrame_TimerOn banks the interval between its two clock calls', () => {
  const s = quietSession();
  s.setWallClock(sequence([1000, 1007], 1007));
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 0] }); // TimerOn 10 s
  assert.equal(s.game.timer2.limitMs, 10000);
  assert.equal(s.game.timer2.elapsedMs, 7,
    'TimerOn @0x501c4 -> Pause(0)/Pause(1) @0x50110/0x50120 leaves the 7 ms construction interval');
  assert.equal(s.game.timer2.paused, true, 'the clock is armed paused');
});

test('S18-08: drawTimer expiry uses the second clock sample of the same draw', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 59998, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  // advanceGameClock adds 1 ms -> remainder 1 ms at the first sample; the
  // second sample crosses 60000 and the same draw expires.
  s.setWallClock(sequence([59999, 60000], 60000));
  const fired = s.advanceGameClock(1);
  assert.equal(fired, 'expiry', 'getCurRemainTime @0x500b0 sees 1 ms, 0x51c9c sees 0 ms -> TimerGameOver');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff disarmed the chapter clock');
});

test('S18-08: MiniGame_TimerSet accumulates the interval between its two samples', () => {
  const state = createNative(6, { nowMs: 1000, clock: sequence([1000, 1007], 1007), rng: (lo) => lo, touch: 0 });
  assert.ok(state.timer, 'slot 6 armed its 10 s Press timer');
  assert.equal(state.timer.durationMs, 10000);
  assert.equal(state.timer.startMs, 1000);
  assert.equal(state.timer.accumMs, 7,
    'TimerSet @0x7919c start 1000 -> TimerPause(1) @0x79138 end 1007');
  assert.equal(state.timer.paused, true, 'construction leaves the timer paused');
});

function makeNet(clockRef) {
  const adapter = createRoP3FrontAdapter({
    publish() {},
    now: () => clockRef.t,
    content: () => ({ textBanks: {} }),
    session: {
      frontPaper: () => ({ paperMot: 0x11, changePaperState() {} }),
      frontMainSel: () => 0,
    },
  }, { net: { setOutcomeSink() {}, requestCommon() {}, requestRank() {}, requestPurchase() {} } });
  adapter.mount();
  adapter.enterNet({ conn: 7, init: 0, state: 34, connect: 7 });
  adapter.enterNet({ conn: 7, init: 0, state: 34 });
  return adapter;
}

test('S18-08: NetMenu_Render samples the connection check inside describe, after the awaited art', () => {
  const clock = { t: 1000 };
  const adapter = makeNet(clock);
  clock.t += 50000;
  const frame = adapter.frame(); // frame() must NOT sample the deadline yet
  clock.t += 1; // 50001 elapses while the host awaits the connecting art
  const calls = frame.describe({ paperMot: 0x11, lcd: { CX: 120, CY: 200, W: 240, H: 400 }, maxFrame: () => 0, frameNo: 0, text: () => '' });
  assert.equal(adapter.status().netState, 43,
    'Network_checkConnTime @0x7fcc0 samples at Render time (50001 > 50000)');
  assert.equal(calls.some((c) => c.includes('T6:16')), false,
    'the current draw still paints the connecting screen; T_SKL16 waits for the next render');
});

// GameFrame_drawTimer @0x51c94-0x51ca4: elapsed = bank + (currentTime - start)
// is evaluated at the second sample into a stack temporary (strd [sp,#0x70]
// @0x51c8c) and the bank is NOT written: each poll observes the sample gap
// exactly once. The port's elapsedMs IS that per-poll elapsed observable,
// so the current poll's gap replaces the previous one. Fresh ARM polls at
// 1050/1051 then 1100/1101 after a resume at 1000 read 51 then 101 ms.
test('S18-08: a drawTimer sample gap lands in elapsedMs exactly once, never stacked or dropped', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 102, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1100, 1101], 1101));
  assert.equal(s.advanceGameClock(50), null, 'poll 1: 51 ms < 102');
  assert.equal(s.game.timer2.elapsedMs, 51, 'poll 1 charges the 1 ms sample gap once');
  assert.equal(s.advanceGameClock(50), null, 'poll 2: native elapsed is 101 ms (< 102), not 102');
  assert.equal(s.game.timer2.elapsedMs, 101, 'poll 2 replaces the first gap with its own');
  assert.equal(s.game.timer2.limitMs, 102, 'the chapter clock did not expire one millisecond early');
});

test('S18-08: the same two polls expire exactly when the native temporary reaches the limit', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 101, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1100, 1101], 1101));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.advanceGameClock(50), 'expiry', '101 >= 101 at the second poll');
});

// GameFrame_drawTimer evaluates bank + (currentTime - start) into a STACK
// temporary (@0x51c94-0x51ca4, R twin @0x51c68-0x51c90) and never writes the
// bank back: a draw's sample gap must not be banked again at pause, must not
// be saved, and must not leak into the next draw's first-sample strip read
// ([sp,#0x78] @0x512e4). Fresh ARM draws at 1050/1051 then 1100/1101 after a
// resume at 1000 read remaining 59950 then 59900 with bank 0; a pause at 1075
// banks 75 and saves 59925.
test('S18-08: a stored draw gap is not banked again at pause and not saved', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the draw still observes its 1 ms sample gap');
  const playClock = createRoP3PlayClock();
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 1075,
    rop3MonotonicNow: () => 1075,
    rop3PumpPerfLastMs: 1050,
    rop3PumpWallLastMs: 1050,
  }, [
    `globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`,
    functionSource('projectRoP3RunRecord'),
  ]);
  assert.equal(context.__seam.pauseRoP3Timers(true), true);
  assert.equal(s.game.timer2.elapsedMs, 75,
    'TimerPause(1) @0x5011c banks 50 + boundary 25; the draw gap stays out of the bank');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(exportRoP3Checkpoint(s).timerLimitMs, 59925,
    'getTimerLimit @0x50040 saves limit - bank');
  assert.equal(context.projectRoP3RunRecord().timerLimitMs, 59925,
    'the host run record saves the same bank');
});

test('S18-08: consecutive room-idle ticks paint the first-sample remaining', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 59950, 'first draw paints 60000 - 50');
  s.setWallClock(sequence([1100, 1101], 1101));
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 59900,
    'second draw paints 60000 - 100, not 59899 from the previous draw gap');
  assert.equal(s.game.timer2.elapsedMs, 101, 'the per-poll elapsed observable is preserved');
});

test('S18-08: an R score-stop records limit minus bank, with the draw gap committed', () => {
  // Native RTimerOff @0x4ff78 banks through RTimerPause(1) @0x4ff84 BEFORE
  // storing getRTimerLimit @0x4ffd0, and the pause takes its OWN wall sample
  // (@0x4fe28) and banks now - start (@0x4fe40): with resume 1000, draw
  // 1050/1051 and stop clock 1051 the bank is 51 and +0x50 is 4949.
  const s = quietSession();
  s.game.timer2 = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimer = { limitMs: 5000, elapsedMs: 0, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = true;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.game.rTimer.elapsedMs, 51, 'the R draw observes its sample gap');
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [0xff, 0xff] }); // secs -1 -> score flag 1
  assert.equal(s.game.rankFlag, 1, 'GameFrame+0x4a = 1');
  assert.equal(s.game.rankFrameTimeMs, 4949, 'GameFrame+0x50 = 5000 - bank 51');
});

test('S18-08: an R score-stop banks through a later pause sample', () => {
  // Same ARM rule as above with the stop clock past the second draw sample:
  // RTimerPause(1) @0x4fe28 samples 1053 and banks 53, so +0x50 is 4947.
  const s = quietSession();
  s.game.timer2 = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimer = { limitMs: 5000, elapsedMs: 0, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = true;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1053], 1053));
  assert.equal(s.advanceGameClock(50), null);
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [0xff, 0xff] }); // secs -1 -> score flag 1
  assert.equal(s.game.rankFrameTimeMs, 4947, 'GameFrame+0x50 = 5000 - bank 53');
});

test('S18-08: a record load clears the stored draw gap before the next poll', () => {
  // Native loadTimer arms a FRESH elapsed (TimerOn(limit) + Pause(1)): a draw
  // gap stored before the load must not survive into the next poll's replace
  // math (50 + (1 - 1) = 50 instead of 51).
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the pre-load draw stores its gap');
  const context = hostContext(vm, { rop3: { session: s } }, [functionSource('importRoP3RunRecord')]);
  context.importRoP3RunRecord({ run: {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 0,
    timerLimitMs: 60000, rTimerLimitMs: 0,
  } }, { full: true });
  assert.equal(s.game.timer2.elapsedMs, 0, 'the load arms a fresh elapsed');
  s.pauseRoP3Timers(false); // room-idle resume edge
  s.setWallClock(sequence([2050, 2051], 2051));
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the fresh poll charges its own gap once');
});

// GameFrame_drawTimer's alarm block calls TimerPause(1) (@0x51ca8-0x51cac),
// which takes a THIRD wall sample (@0x50120) and banks now - start (@0x50138):
// the draw's sample gap is committed, not transient, and the shipped rearm
// handler preserves the bank. Shipped SCR_M_88 F4 arms the 60 s chapter clock
// with a 20 s tick; its event-3 F11 rearms the tick at 1 s without touching
// the bank. Save and HUD readers see the committed bank whole.
let shippedMaps = null;
function alarmRearmSession() {
  shippedMaps ??= JSON.parse(fs.readFileSync(new URL('public/assets3/maps.json', ROOT), 'utf8'));
  const realMap = loadRoP3Scenario(shippedMaps).byScene.get(88);
  const quiet = {
    id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [quiet, { ...realMap, id: 88 }], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.mapId = 88;
  // The shipped scene 85 entry sets event 202; scene 88's event 3 takes
  // function 11 while event 615 is clear. No condition/function is replaced.
  s.execute({ id: 0, pc: 0 }, { opcode: 96, operands: [202, 0, 1] });
  // Shipped SCR_M_84 F16 sets event 606 (the 60-second tier).
  const scene84 = shippedMaps.scenes.find((v) => v.id === 84);
  for (const ins of decodeRoP3FunctionChunk(scene84.functions.chunks[16].hex)) {
    s.execute({ id: 16, pc: ins.offset }, ins);
  }
  s.setWallClock(() => 1000);
  assert.equal(s.dispatchReserved(22), true, 'shipped scene 88 timer-tier condition dispatches');
  assert.equal(s.game.timer2.limitMs, 60000, 'shipped scene 88 selects F4 (60 s tier)');
  s.pauseRoP3Timers(false);
  s.setWallClock(() => 40999);
  s.advanceGameClock(39999);
  return s;
}

function alarmRearmReads(s) {
  const context = hostContext(vm, { rop3: { session: s } }, [functionSource('projectRoP3RunRecord')]);
  return {
    checkpoint: exportRoP3Checkpoint(s).timerLimitMs,
    runRecord: context.projectRoP3RunRecord().timerLimitMs,
  };
}

test('S18-08: a shipped SCR_M_88 alarm pause commits its sample gap to the bank', () => {
  // Resume 1000, alarm draw 41049/41050, pause sample 41050: ARM banks 40050
  // and getTimerLimit @0x50040 saves 19950; the F11 rearm keeps the bank, so
  // the first resumed draw paints 19950 too.
  const s = alarmRearmSession();
  s.setWallClock(sequence([41049, 41050], 41050));
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 40050, 'TimerPause(1) @0x50138 banks 41050 - 1000');
  assert.equal(s.game.timer2.paused, true, 'the alarm holds the clock paused');
  assert.equal(s.game.tickTimeS, 1, 'shipped F11 rearmed the tick at 1 s');
  const reads = alarmRearmReads(s);
  assert.equal(reads.checkpoint, 19950, 'getTimerLimit @0x50040 saves limit - committed bank');
  assert.equal(reads.runRecord, 19950, 'the host run record saves the same bank');
  s.setWallClock(() => 41100);
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 19950, 'the first resumed draw paints the committed bank');
});

test('S18-08: a shipped SCR_M_88 alarm pause banks a later third sample', () => {
  // Same shipped path with the pause sample past the second draw sample:
  // ARM banks 41053 - 1000 = 40053 and saves 19947.
  const s = alarmRearmSession();
  s.setWallClock(sequence([41049, 41050, 41053], 41053));
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 40053, 'TimerPause(1) @0x50138 banks 41053 - 1000');
  const reads = alarmRearmReads(s);
  assert.equal(reads.checkpoint, 19947, 'getTimerLimit @0x50040 saves limit - committed bank');
  assert.equal(reads.runRecord, 19947, 'the host run record saves the same bank');
  s.setWallClock(() => 41100);
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 19947, 'the first resumed draw paints the committed bank');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
