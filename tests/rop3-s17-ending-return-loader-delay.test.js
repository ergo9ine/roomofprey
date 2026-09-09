import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

// Native EventMgr_tickEvent @ 0x4bed4 (0x4bfb4-0x4bfc0), LoadFrame_Process @ 0x6d8cc, LoadFrame_Finalize @ 0x6d7e0:
// On encountering op28 (em+0x502 != 0), EventMgr_tickEvent installs LoadFrame_setLoadWhat(5) and returns 0.
// EventMgr_Render @ 0x4c02c returns immediately without replacing the current frame's framebuffer.
// The newly installed LoadFrame_Process runs on the NEXT MainFrame_Process, where LoadFrame_Finalize
// @ 0x6d858-0x6d864 opens MainMenu (MainMenu_OnMsgOpen(1)) and starts its BGM (SM_PlayBg(1)).
// The port must stage the lw5 hand-off and execute it in the next Process phase, not synchronously on the op28 slice.

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
