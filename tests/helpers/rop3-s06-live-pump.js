// Live-pump harness for S06 GameMenu/MainFrame regression tests.
//
// Executes the ACTUAL production host path: rop3Pump -> rop3GameSlice (with
// the production boot stepMainFrame from src/packs/rop3/core/boot.js) plus the
// real GameMenu/QuickMenu/notebook/QuickSave slices and the production
// open/latch/tab functions, all extracted from src/app.js. Only pixels,
// audio, saves and catalog strings are stubbed; every counter, latch, tab,
// open and firstPaint transition runs production code.
//
// Native rules pinned through this harness:
// - MainFrame_Process @0x6e4d8 increments the single shared word once per
//   frame (old > 1000 -> 0) before dispatching nBASE_Process; the menu
//   owners never increment it in Render.
// - GameMenu_OnMsgOpen @0x59108 draws Map_drawMap(0) once (@0x5915c-0x59160)
//   before the blur; MissionMenu_Render @0x8784c / MiniMap_Render own one
//   Map_drawMap(0) each.
// - TimeLine_Proc @0x5a1b4 tail-branches to TimeLine_KeyProc @0x59f6c; a
//   held tab key (GameMenu_LeftRight @0x56318 -> GameMenu_select @0x55ce0)
//   installs the destination owner, and MainFrame_Render @0x6e66c
//   dispatches the NEW owner the same frame.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { RoP3GameSession } from '../../src/packs/rop3/core/vm.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import * as NB from '../../src/packs/rop3/render/notebook.js';
import * as GM from '../../src/packs/rop3/render/menu.js';
import * as OPT from '../../src/packs/rop3/render/optmenu.js';
import { getSwitchMissionRop3 } from '../../src/packs/rop3/core/state.js';
import { ROP3_MISSION } from '../../src/packs/rop3/render/secondary.js';
import { fnSource, exprSource } from './host-input-source.js';

export function freshSession() {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

const PUMP_FUNCS = [
  'rop3Pump', 'rop3GameSlice', 'rop3GameMenuSlice', 'rop3QuickMenuSlice',
  'rop3NotebookSlice', 'rop3QuickSaveBandSlice', 'rop3OpenGameMenu',
  'rop3PauseOwnerClocks',
  'rop3NbKey', 'rop3NbHoldStep', 'rop3NbKeyRelease', 'rop3LeafLeftRight',
  'rop3LeafSelectTab', 'rop3OpenTabLeaf', 'rop3OpenLeaf', 'rop3SettlePaper',
  'rop3CloseLeaf', 'rop3SafeSwitch', 'rop3CountMissionSwitches',
];

// A live host frame: the real pump, the real gameSlice entry (with the real
// boot stepMainFrame), and the real menu slices. The opening capture and the
// notebook painter are the PRODUCTION boot functions (captureGameMenuSnapshot
// and paintNotebookHud from src/packs/rop3/core/boot.js) with only resources/pixels
// stubbed; the GameMenu/bag painters record because canvas art is unavailable
// headless; catalog/audio/save/touch plumbing is stubbed.
export function createLivePump() {
  const session = freshSession();
  const paints = [];
  const active = [];
  const draws = [];
  const origDraw = session._world3DrawMap.bind(session);
  session._world3DrawMap = (cursor) => {
    draws.push({ cursor, count: session._mainFrameCount });
    return origDraw(cursor);
  };
  let wallNow = 1000;
  const ctx = vm.createContext({
    ...NB, ...GM, ...OPT,
    performance,
    canvas: { dataset: {} },
    gate: { isCurrent: () => true },
    token: 1,
    rop3Shell: { menu: null, leaf: null, front: null, collection: null, titleLeaf: null },
    rop3GameMenu: { cur: 0, count: 5 },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3SliceBusy: false,
    rop3GameMenuBusy: false,
    rop3QmBusy: false,
    rop3NotebookBusy: false,
    rop3PreGameTimeLineBusy: false,
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3FramePeriodMs: 50,
    rop3PumpLastTs: 950,
    rop3PumpWallLastMs: 950,
    rop3RoomWallFracMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3AppHidden: false,
    rop3Host: { audio: { poll() {}, handle() {} }, saves: { quickSavePopup: null } },
    rop3Content: null,
    rop3Catalogs: null,
    rop3SelectFrameNo: 0,
    rop3Fx: {},
    rop3WallNow: () => wallNow,
    rop3NbHold: null,
    ROP3_MISSION,
    getSwitchMissionRop3,
    getMissionTitle: 0,
    rop3OptionCells: () => { const cells = Array(10).fill(0); cells[8] = 1; return cells; },
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    rop3ShellCatalog: () => '',
    rop3NbPublish: () => {},
    rop3TimelineCursorDsc: () => 0,
    incTimeLCntRoP3: () => {},
    getTimeLineDsc: 0,
    rop3SelectPopupLive: () => false,
    rop3QmExec: () => {},
    getRoP3ItemName: 0,
    getRoP3ItemDsc: 0,
    getCharName: 0,
    getCharJob: 0,
    rop3PlaytimeSlice() {},
    rop3MissionPopSlice() {},
    rop3PaintFrame() {},
    requestAnimationFrame() {},
    syncRoP3SelectMount() {},
    drainRoP3Audio() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    rop3ConsumeMainMenuHandoff: () => false,
    publishRoP3VmState() {},
    rop3PaintWaitOverlays() {},
    rop3RenderRoomWithBand: async () => {},
    rop3TouchLayouts: { 'td/T_D_GM': {} },
    tabStripHitMap: () => Array(5).fill({}),
    rop3TrackActivePaint: (p) => { active.push(p); return p; },
  });
  // S06-V01: the production opening painters. Only image/font/resource and
  // pixel operations are stubbed; the session.menuRenderFrame draw/count
  // calls under test run production boot code, so a duplicated capture draw
  // fails the opening tests.
  const bootSurface = {
    canvas: { width: 240, height: 400 },
    getImageData: () => ({}),
    putImageData: () => {},
  };
  const bootCtx = vm.createContext({
    session,
    renderRoom: async () => ({}),
    canvas: () => bootSurface,
    dmBoxBlurLCD: () => {},
    ensureNotebookArt: async () => ({ sprites: {} }),
    ensureMiniMapFloor: async () => null,
    getMaxFrame3: () => 1,
    rop3NotebookOps: () => [],
    paintRoP3NotebookOps: () => [],
    mainFrameNo: 0,
  });
  vm.runInContext(
    `${fnSource('captureGameMenuSnapshot', 'boot')}\n${fnSource('paintNotebookHud', 'boot')}`,
    bootCtx,
  );
  const prodCapture = bootCtx.captureGameMenuSnapshot;
  const prodNotebook = bootCtx.paintNotebookHud;
  ctx.rop3 = {
    session,
    paintQuickSaveBand: async () => {},
    paintGameMenuFrame: async (args) => {
      paints.push({ type: 'gamemenu', leaf: args.leaf?.kind ?? null, count: session._mainFrameCount });
      return { paperMot: args.paper.paperMot, events: [], state: 3 };
    },
    captureGameMenuSnapshot: async (...args) => prodCapture(...args),
    paintQuickMenu: async (args) => {
      session._mainFrameCount = args.q.frame;
      session.menuRenderFrame({ stepMainFrame: false, drawCursor: 0, elapsedMs: args.elapsedMs });
      paints.push({ type: 'bag', count: session._mainFrameCount });
      return { calls: [] };
    },
    paintNotebookHud: async (...args) => {
      const out = await prodNotebook(...args);
      paints.push({ type: 'notebook', count: session._mainFrameCount });
      return out;
    },
  };
  const consts = ['ROP3_TAB_LEAF', 'ROP3_LEAF_NATIVE', 'ROP3_MENU_CLOSE_PAPER']
    .map((name) => `${name} = (${exprSource(name)});`).join('\n');
  vm.runInContext(`${PUMP_FUNCS.map((name) => fnSource(name)).join('\n')}\n${consts}`, ctx);
  const stepMainFrameSrc = exprSource('stepMainFrame', 'boot');
  vm.runInContext(
    `let mainFrameNo = 0; const stepMainFrame = (${stepMainFrameSrc}); rop3.stepMainFrame = stepMainFrame; rop3.mainFrameNo = () => mainFrameNo;`,
    ctx,
  );
  session._hostPumpDeadline = 990;
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) {
      await Promise.all(active);
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal(ctx.canvas.dataset.rop3HostError, undefined, 'host error');
    assert.equal(ctx.canvas.dataset.rop3MenuError, undefined, 'menu error');
  };
  // One production pump frame at wall time ts (the wall clock advances with
  // the rAF timestamp so every slice owns its real 50 ms).
  const pump = async (ts) => {
    wallNow = ts;
    ctx.rop3Pump(ts);
    await flush();
  };
  return {
    ctx, session, paints, active, draws, flush, pump,
    bootCount: () => ctx.rop3.mainFrameNo(),
  };
}

// Replace the recording GameMenu painter with the PRODUCTION boot painter
// (paintGameMenuFrame from src/packs/rop3/core/boot.js); image/font drawing is
// replaced by an operation recorder. Returns the draw log and last args.
export function installBootGameMenuPainter(live) {
  const { ctx } = live;
  const draws = [];
  let argsSeen = null;
  const painter = vm.createContext({
    ...GM,
    ...OPT,
    ensureGameMenuArt: async () => ({ sprites: {} }),
    canvas: () => ({ canvas: { width: 240, height: 400 } }),
    getMaxFrame3: () => 1,
    paintRoP3MainMenuNative: (_ctx, plan) => {
      draws.push(...plan.draws);
      return { audit: plan.draws };
    },
  });
  vm.runInContext(fnSource('paintGameMenuFrame', 'boot'), painter);
  ctx.rop3.paintGameMenuFrame = async (args) => {
    argsSeen = args;
    return painter.paintGameMenuFrame(args);
  };
  return { draws, argsSeen: () => argsSeen };
}
