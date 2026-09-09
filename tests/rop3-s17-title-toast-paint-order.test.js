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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw } from '../src/render/rop3/missionpop.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(A3, name), 'utf8'));
const CONTENT = readJson('content.json');
const DIMS = new Map(readJson('manifest.json').images.map((i) => [i.src, i]));

// Original ms/SCR_M_143 F2 bytes at offset 58 (F2 length 67).
const SHIPPED_TAIL = '5f18370324010d051c';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
