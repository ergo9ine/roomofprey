/** P3R2L-INT-01 — deferred LoadFrame mode-3 run starts complete the mandatory
 *  MainFrame_Render -> MissionData_drawPop tail before post-flush audio poll.
 *
 *  Native rules (libroomofprey3.arm32, ARM):
 *   - StartMenu_select @0x8ed88 (fresh @0x8ee1c-@0x8ee28), InitComp_KeyPressed
 *     @0x8e314 (@0x8e340-@0x8e348) and RestartSaved_KeyPressed @0x8e34c
 *     (@0x8e378-@0x8e380) reserve LoadFrame_setLoadWhat(3) @0x6d750.
 *   - On the next timerCB @0x7ea48:
 *     - @0x7ea68 MainFrame_Process @0x6e4d8 -> LoadFrame_Process @0x6d8cc
 *       (mode-3 arm @0x6d964: MainMenu_freeRes, @0x6d968 GameFrame_PlaytimeStart,
 *       @0x6d96c GameFrame_loadRes, then LoadFrame_Finalize @0x6d7e0 ->
 *       @0x6d894 EventMgr_onMsgMapLoaded @0x4c468).
 *     - @0x7ea6c MainFrame_Render @0x6e654 invokes the newly installed owner
 *       Render through nBASE_Render @0x6e66c and unconditionally tail-calls
 *       MissionData_drawPop @0x349e0 at @0x6e674 (state 1 @0x34b48 draws at
 *       @0x34b64 and increments _iMPopFrm via @0x34a8c/@0x34aa0).
 *     - @0x7ea98 flushes the completed framebuffer; @0x7ea9c runs
 *       SM_CheckPlayBGM.
 *   - MissionData_Init @0x3495c is called only from MainFrame_Initialize
 *     @0x6e6f4 and MissionData_drawPop @0x34c34 when the queue drains empty;
 *     GameData_loadDataType @0x4e920 (modes 0/2/3) preserves live notices.
 *   - Shipped ms/SCR_M_143 F2 tail at byte 58 (5f18370324010d051c) awards
 *     ending 24 (section 1 -> mission 5 in GameData_setSwitchEndOn @0x4f458 /
 *     @0x4f4d8), shows player-acknowledged hint text 36, waits 5 frames and
 *     returns to MainMenu via op28 (LoadFrame mode 5) with mission 5 live.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3TitleAdapter, createRoP3RunDriver } from '../src/ui/rop3/index.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../src/game/rop3/saves3.js';
import { describeRoP3MissionPopDraw } from '../src/render/rop3/missionpop.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(A3, name), 'utf8'));
const CONTENT = readJson('content.json');
const MAPS = readJson('maps.json');
const DIMS = new Map(readJson('manifest.json').images.map((i) => [i.src, i]));

const SHIPPED_TAIL = '5f18370324010d051c';
const scene143 = MAPS.scenes.find((s) => s.id === 143);
assert.equal(scene143.functions.chunks[2].hex.slice(58 * 2), SHIPPED_TAIL,
  'ms/SCR_M_143 F2 byte 58 matches shipped ending-24 cascade');

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set([
  'rop3Pump', 'rop3GameSlice', 'rop3MissionPopSlice', 'rop3MissionPopDrain',
  'rop3MissionPopPaint', 'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner',
  'rop3OwnerPaintStart', 'rop3OwnerPaintDone', 'rop3PaintMissionPopupOverlay',
  'rop3PaintWaitOverlays', 'rop3PlaytimeSlice', 'rop3GameMenuSlice',
  'rop3QuickMenuSlice', 'rop3NotebookSlice', 'rop3QuickSaveBandSlice',
  'rop3ConsumeMainMenuHandoff', 'rop3ReturnToMainMenu', 'rop3PaintFrame',
  'startRoP3Run',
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

function createTailAndOpeningSession(boot) {
  const vmScene0 = boot.pack3.vmMaps.find((m) => m.id === 0);
  const tailMap = {
    id: 143,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: SHIPPED_TAIL.length / 2, hex: SHIPPED_TAIL }] },
    strings: { count: 37, entries: Array.from({ length: 37 }, (_, id) => ({ id, text: `text${id}` })) },
  };
  const dims = new Map(boot.pack3.imageDimensions);
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  const s = new RoP3GameSession({
    maps: [vmScene0, tailMap],
    sprites: boot.pack3.spritesJson?.sprites ?? [],
    imageDimensions: dims,
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: (id) => (id === 24 ? 1 : 0),
  });
  s.enterMap(143);
  return s;
}

async function createWorld({ hasSave = true, enterRealScene0 = true } = {}) {
  const trace = [];
  const driverLog = [];
  const box = { owner: 'mainmenu', seenOwner: false };
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) {
      if (!box.seenOwner && x === 0 && y === 0 && w === 240 && h === 400) {
        trace.push(`owner:${box.owner}`);
        box.seenOwner = true;
      }
    },
    drawImage() {},
    fillText() {},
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
    renderer,
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });
  const s = createTailAndOpeningSession(boot);
  const canvas = { width: 240, height: 400, dataset: {} };
  const paints = [];
  const rop3MissionPop = createRoP3MissionPop();
  const rop3PlayClock = { paused: 0, runMs: 0 };
  const c = {
    activations: [],
    rop3: { session: s, syncSceneFromVm: noop, paintQuickSaveBand: async () => {} },
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    notify: noop,
    disposeRoP3MiniGame: noop,
    rop3AppHidden: false,
    rop3GameStarted: true,
    rop3StartInFlight: false,
    rop3PendingLoadWhat5: false,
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
      saves: {
        quickSavePopup: null,
        hasRunSave: () => hasSave,
      },
      audio: {
        handle: noop,
        poll: () => { trace.push('audio:poll'); },
      },
      gameover: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      credits: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      select: { status: () => ({ mounted: false }), unmount: noop },
      title: null,
    },
    rop3PlayClock,
    playtimeStartRoP3: noop,
    playtimePauseRoP3: noop,
    playtimeAdvanceRoP3: noop,
    rop3SyncElementFrameRate: noop,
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
    rop3RenderRoomWithBand: async () => {
      paints.push('room');
      trace.push('owner:room');
    },
    rop3PaintRoomAndDialogue: async (t) => { paints.push(`dlg:${t}`); },
    requestAnimationFrame: noop,
    paints,
  };
  c.rop3Host.title = createRoP3TitleAdapter({
    ctx,
    content: () => CONTENT,
    publish: (key, value) => { canvas.dataset[key] = String(value); },
    session: {
      titleHasSave: () => hasSave,
      titleReadData: () => ({ hasKg: hasSave }),
      titleOnPhase() {},
      titleActivate(target) {
        c.activations.push(target);
        if (target === 'confirm:gameinit:save' || target === 'confirm:restart:save') {
          c.rop3RunDriver.prepare(target.includes('gameinit') ? 'gameinit' : 'restart');
        }
        if (target === 'new-game' || target === 'confirm:gameinit:yes' || target === 'confirm:restart:yes') {
          void c.startRoP3Run(target === 'new-game' ? 'new' : target.includes('gameinit') ? 'gameinit' : 'restart');
        }
      },
    },
    titleNative: {
      paint: () => boot.paintTitle(),
      key: (code) => boot.titleKey(code),
      paintMenu: (sel) => boot.paintMainMenu(sel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: (...args) => boot.paintStartMenu(...args),
      openStart: (...args) => boot.openStartMenu(...args),
      startReady: () => boot.startMenuReady(),
      startMoved: () => boot.startMenuMoved(),
      paintConfirm: (...args) => boot.paintStartConfirm(...args),
      openConfirm: (...args) => boot.openStartConfirm(...args),
      paintQuit: (...args) => boot.paintQuitMenu(...args),
      openQuit: (...args) => boot.openQuitMenu(...args),
      quitReady: () => boot.quitMenuReady(),
      quitMoved: () => boot.quitMenuMoved(),
    },
  });

  const code = [...found.values()].join('\n');
  vm.runInContext(code, vm.createContext(c), { timeout: 10000 });

  c.rop3RunDriver = createRoP3RunDriver({
    session: { titleOnPhase() {} },
    title: c.rop3Host.title,
    audio: c.rop3Host.audio,
    saves: {
      hasRunSave: () => hasSave,
      loadRun: () => (hasSave ? { run: { mapId: 0 } } : null),
      writeFreshRun: ({ withKg } = {}) => driverLog.push(withKg ? 'save:fresh' : 'save:restart'),
    },
    resetRun: () => {
      c.rop3MissionPopDrain();
      c.rop3.session.resetRoP3Run();
    },
    dgReinit: () => {
      c.rop3MissionPopDrain();
      c.rop3.session.resetRoP3Run();
    },
    newGame: async () => {
      driverLog.push('LoadFrame_Process:newGame');
      if (enterRealScene0) {
        s.enterMap(0);
        if (s.wait === 'delay' && s.delayTicks > 0) s.delayTicks -= 1;
      }
      box.owner = 'opening';
      box.seenOwner = false;
      ctx.fillRect(0, 0, 240, 400);
      return true;
    },
  });

  c.check = () => {
    assert.equal(canvas.dataset.rop3HostError, undefined, `host error: ${canvas.dataset.rop3HostError}`);
    assert.ok(!canvas.dataset.rop3TitleError, `title error: ${canvas.dataset.rop3TitleError}`);
  };

  await boot.paintMainMenu(0);
  await boot.paintQuitMenu();

  async function pump(ts) {
    trace.length = 0;
    box.seenOwner = false;
    c.rop3Pump(ts);
    await settle(20);
    c.check();
    return { ts, trace: trace.slice(), toast: canvas.dataset.rop3MissionPop, due: c.rop3PaintFrameDue };
  }

  return {
    s,
    c,
    boot,
    trace,
    driverLog,
    paints,
    pump,
    setOwner: (name) => { box.owner = name; },
  };
}

async function driveShippedTailToStartMenu(w) {
  let ts = 950;
  await w.pump(ts);
  for (let i = 0; i < 5 && w.s.wait !== 'dialogue'; i += 1) await w.pump(ts += 60);
  assert.equal(w.s.wait, 'dialogue');
  assert.equal(w.s.dialogue.textId, 36);
  w.s.advanceDialogue();
  for (let i = 0; i < 16 && w.c.rop3GameStarted; i += 1) {
    await w.pump(ts += 60);
    if (!w.c.rop3GameStarted) break;
  }
  assert.equal(w.c.rop3GameStarted, false, 'op28 staged lw5 reached MainMenu');
  assert.notEqual(w.c.canvas.dataset.rop3MissionPop, 'idle', 'mission 5 notice still live at MainMenu');

  w.c.rop3Host.title.handleKey('OK');
  w.setOwner('startmenu');
  let frames = 0;
  while (!w.boot.startMenuReady() && frames < 20) {
    await w.pump(ts += 60);
    frames += 1;
  }
  assert.equal(w.boot.startMenuReady(), true, 'StartMenu paper settled');
  assert.equal(w.c.rop3MissionPop.cur, 5, 'mission 5 notice still held after StartMenu settle');
  return ts;
}

test('P3R2L-INT-01: GameInit -> InitComp deferred loader callback advances and composites live mission 5 over opening wait frame', async () => {
  const w = await createWorld({ hasSave: true, enterRealScene0: true });
  let ts = await driveShippedTailToStartMenu(w);
  const { c, s } = w;

  // StartMenu row 1 (continue) + 3 downs -> row 4 (GameInit).
  for (let i = 0; i < 3; i += 1) c.rop3Host.title.handleKey('down');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:gameinit');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'message:initComp');

  const beforeAckFrm = c.rop3MissionPop.frm;
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm-gameinit');
  await Promise.resolve();

  // InitComp_KeyPressed @0x8e340-@0x8e348 reserves LoadFrame_setLoadWhat(3) only.
  assert.equal(s._hostPendingRunStart, 'gameinit');
  assert.equal(c.rop3GameStarted, false);
  assert.equal(c.rop3MissionPop.frm, beforeAckFrm, 'input callback must not advance MissionData');

  const before = { ...c.rop3MissionPop };
  w.paints.length = 0;
  const callback = await w.pump(ts += 60);
  const after = { ...c.rop3MissionPop };

  assert.equal(c.rop3GameStarted, true);
  assert.equal(s.mapId, 0);
  assert.equal(s.wait, 'delay', 'real scene-0 entry script parks on op13 delay');
  assert.equal(after.cur, 5);
  assert.equal(after.frm, before.frm + 1,
    'MainFrame_Render @0x6e674 -> MissionData_drawPop @0x349e0 must advance mission 5 on the completed GameInit loader callback');
  assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll'],
    'timerCB @0x7ea6c/@0x7ea9c: opening owner renders first, MissionData_drawPop composites second, CheckPlayBGM polls third');

  // Extra non-due rAFs preserve completed pixels without advancing or lone-compositing.
  assert.deepEqual((await w.pump(ts + 16)).trace, []);
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
  assert.equal(c.rop3MissionPop.frm, after.frm);

  // Next scheduled in-game frame steps once more (no double-step).
  await w.pump(ts += 60);
  assert.equal(c.rop3MissionPop.frm, after.frm + 1);
});

test('P3R2L-INT-01: RestartSaved deferred loader callback advances and composites live mission 5 over opening wait frame', async () => {
  const w = await createWorld({ hasSave: true, enterRealScene0: true });
  let ts = await driveShippedTailToStartMenu(w);
  const { c, s } = w;

  // StartMenu row 1 (continue) -> up -> row 0 (RestartMenu -> RestartQ -> RestartSaved).
  c.rop3Host.title.handleKey('up');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:restart');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:restartQ');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'message:restartSaved');

  const beforeAckFrm = c.rop3MissionPop.frm;
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm-restart-yes');
  await Promise.resolve();

  // RestartSaved_KeyPressed @0x8e378-@0x8e380 reserves LoadFrame_setLoadWhat(3) only.
  assert.equal(s._hostPendingRunStart, 'restart');
  assert.equal(c.rop3GameStarted, false);
  assert.equal(c.rop3MissionPop.frm, beforeAckFrm);

  const before = { ...c.rop3MissionPop };
  const callback = await w.pump(ts += 60);
  const after = { ...c.rop3MissionPop };

  assert.equal(c.rop3GameStarted, true);
  assert.equal(s.wait, 'delay');
  assert.equal(after.cur, 5);
  assert.equal(after.frm, before.frm + 1,
    'MainFrame_Render @0x6e674 must advance mission 5 on the completed RestartSaved loader callback');
  assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll']);
});

test('P3R2L-INT-01: fresh New Game deferred loader callback advances and composites live mission 5 without duplicate room repaint', async () => {
  for (const enterRealScene0 of [true, false]) {
    const w = await createWorld({ hasSave: false, enterRealScene0 });
    let ts = await driveShippedTailToStartMenu(w);
    const { c, s } = w;

    // With no run save, StartMenu opens on row 0 (fresh StartMenu_select @0x8ee1c-@0x8ee28).
    const beforeSelectFrm = c.rop3MissionPop.frm;
    assert.equal(c.rop3Host.title.handleKey('OK'), 'activate:new-game');
    await Promise.resolve();

    assert.equal(s._hostPendingRunStart, 'new');
    assert.equal(c.rop3GameStarted, false);
    assert.equal(c.rop3MissionPop.frm, beforeSelectFrm);

    const before = { ...c.rop3MissionPop };
    w.paints.length = 0;
    const callback = await w.pump(ts += 60);
    const after = { ...c.rop3MissionPop };

    assert.equal(c.rop3GameStarted, true);
    assert.equal(s.wait, enterRealScene0 ? 'delay' : null);
    assert.equal(after.cur, 5);
    assert.equal(after.frm, before.frm + 1,
      `MainFrame_Render @0x6e674 must advance mission 5 on fresh New Game loader callback (enterRealScene0=${enterRealScene0})`);
    assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll'],
      `opening owner -> MissionData_drawPop -> CheckPlayBGM order (enterRealScene0=${enterRealScene0})`);
    assert.equal(w.paints.includes('room'), false,
      'completed loader callback must composite directly over the newly installed owner without an extra room repaint');
  }
});
