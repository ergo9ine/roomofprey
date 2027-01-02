// Live-pump harness for S06 GameMenu/MainFrame regression tests.
//
// Executes the ACTUAL production host path: the real modular Pack-3 host stack
// installed by `installRop3HostStack` (`rop3Pump` -> `rop3GameSlice` plus the
// real GameMenu / QuickMenu / notebook / QuickSave slices and the production
// open / latch / tab methods). Only pixels, audio, saves and catalog strings
// are stubbed; every counter, latch, tab, open and firstPaint transition runs
// production lane code.
//
// Native rules pinned through this harness:
// - MainFrame_Process @0x6e4d8 increments the single shared word once per
//   frame (old > 1000 -> 0) before dispatching nBASE_Process; the menu
//   owners never increment it in Render.
// - GameMenu_OnMsgOpen @0x59108 draws Map_drawMap(0) once (@0x5915c-@0x59160)
//   before the blur; MissionMenu_Render @0x8784c / MiniMap_Render own one
//   Map_drawMap(0) each.
// - TimeLine_Proc @0x5a1b4 tail-branches to TimeLine_KeyProc @0x59f6c; a
//   held tab key (GameMenu_LeftRight @0x56318 -> GameMenu_select @0x55ce0)
//   installs the destination owner, and MainFrame_Render @0x6e66c
//   dispatches the NEW owner the same frame.
import assert from 'node:assert/strict';
import { RoP3GameSession } from '../../src/packs/rop3/application/vm.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import { classifyRoP3Effect } from '../../src/packs/rop3/adapters/boot.js';
import { createRop3HostState } from '../../src/packs/rop3/adapters/state.js';
import * as GM from '../../src/packs/rop3/presentation/render/menu.js';
import { rop3HfLineCount } from '../../src/packs/rop3/presentation/render/main-menu.js';
import * as OPT from '../../src/packs/rop3/presentation/render/option-menu.js';
import { createRop3HostContext, makeStubCtx } from './rop3-host-test-harness.js';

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

/** Headless boot surface: only the draw records the pump tests inspect. */
const BOOT_SURFACE = Object.freeze({
  canvas: { width: 240, height: 400 },
  getImageData: () => ({}),
  putImageData() {},
});

/** One native GameMenu frame without the image pipeline (draw recorder only). */
function describeGameMenuFrameForRecord({ ui, paper, tab, isMain, leaf, draws }) {
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const maxFrame = () => 1;
  const plan = GM.describeRoP3GameMenuFrame({ ui, paper, tab, isMain, maxFrame, lcd });
  draws.push(...plan.draws);
  let cm = null;
  if (leaf?.kind === 'sys') {
    const sys = GM.describeRoP3SysLeaf({
      paperMot: paper.paperMot, curSel: leaf.curSel, labels: leaf.labels, cm: leaf.cm, saving: leaf.saving, maxFrame, lcd,
    });
    draws.push(...sys.draws);
    cm = sys.cm;
  }
  if (leaf?.kind === 'quit') {
    const q = GM.describeRoP3QuitLeaf({
      paperMot: paper.paperMot, yesSel: leaf.yesSel, body: leaf.body, yes: leaf.yes, no: leaf.no, cm: leaf.cm, maxFrame, lcd,
    });
    draws.push(...q.draws);
    cm = q.cm;
  }
  if (leaf?.kind === 'opt' && leaf.st) {
    const args = { st: leaf.st, paperMot: paper.paperMot, maxFrame, lcd, text: leaf.text };
    draws.push(...(leaf.st.page === 'main' ? OPT.describeRoP3OptMain(args) : OPT.describeRoP3OptSub(args)));
  }
  let helpLines = null;
  if (leaf?.kind === 'help') {
    helpLines = rop3HfLineCount(null, leaf.pageText, 0xc6);
    draws.push(...GM.describeRoP3HelpLeaf({
      paperMot: paper.paperMot, page: leaf.page, scroll: leaf.scroll, title: leaf.title,
      pageText: leaf.pageText, lineCount: helpLines, step: leaf.step ?? 2, lcd,
    }));
  }
  let nbCalls = null;
  if (leaf?.kind === 'nb' && typeof leaf.describe === 'function') {
    nbCalls = leaf.describe({ paperMot: paper.paperMot, maxFrame, lcd });
  }
  return { audit: { kind: plan.kind, audit: draws }, events: plan.events, state: ui.gmUiState, paperMot: paper.paperMot, cm, helpLines, nbCalls };
}

/**
 * A live host frame: the real pump + gameSlice (with the boot-style
 * MainFrame_Process counter), and the real menu slices. `session` is the real
 * VM; `draws` records the VM's own Map_drawMap calls, `paints` the production
 * menu/notebook slice edges.
 * @returns {any}
 */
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
  let mainFrameNo = 0;

  const boot = {
    session,
    stepMainFrame() {
      mainFrameNo = mainFrameNo > 1000 ? 0 : mainFrameNo + 1;
      return mainFrameNo;
    },
    mainFrameNo: () => mainFrameNo,
    renderRoom: async () => ({}),
    classifyEffect: classifyRoP3Effect,
    paintQuickSaveBand: async () => {},
    captureGameMenuSnapshot: async ({ elapsedMs = null } = {}) => {
      session.menuRenderFrame({ drawCursor: 0, elapsedMs: elapsedMs ?? 0, stepMainFrame: false });
      await boot.renderRoom({ animate: false, stepObjects: true, drawCursor: 0 });
      return typeof BOOT_SURFACE.getImageData === 'function'
        ? BOOT_SURFACE.getImageData(0, 0, 240, 400) : null;
    },
    paintGameMenuFrame: async (args) => {
      paints.push({ type: 'gamemenu', leaf: args.leaf?.kind ?? null, count: session._mainFrameCount });
      return { paperMot: args.paper.paperMot, events: [], state: 3 };
    },
    paintQuickMenu: async (args) => {
      session._mainFrameCount = args.q.frame;
      session.menuRenderFrame({ stepMainFrame: false, drawCursor: 0, elapsedMs: args.elapsedMs });
      paints.push({ type: 'bag', count: session._mainFrameCount });
      return { calls: [] };
    },
    paintNotebookHud: async ({
      describe, paper, elapsedMs = null, stepMainFrame = true, isCurrent = null,
    }) => {
      const current = () => (typeof isCurrent !== 'function' ? true : isCurrent() !== false);
      const retired = Object.freeze({ calls: Object.freeze([]), audit: null, retired: true });
      if (!current()) return retired;
      session.menuRenderFrame({ drawCursor: 0, elapsedMs: elapsedMs ?? undefined, stepMainFrame });
      await boot.renderRoom({ animate: false, stepObjects: true, eventTop: true, drawCursor: 0 });
      if (!current()) return retired;
      const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
      const maxFrame = () => 1;
      const onPaper = (arg) => { paper.drawPaper(arg, () => 1); };
      const calls = describe({ onPaper, paperMot: () => paper.paperMot, maxFrame, lcd });
      if (!current()) return retired;
      paints.push({ type: 'notebook', count: session._mainFrameCount });
      return { calls, audit: [] };
    },
  };

  const state = createRop3HostState();
  state.session.gameStarted = true;
  state.session.fx = { seen: 0, lastMap: 0 };
  state.shell.gameMenu = { cur: 0, count: 5 };
  state.frame.pumpLastTs = 950;
  state.frame.pumpWallLastMs = 950;
  state.frame.pumpPerfLastMs = 950;
  state.frame.periodMs = 50;
  // Live option bank: skip menu/tab paper animation (cell 8 = 1) and keep the
  // 19 fps default (cell 6 = 4) so the manual 50 ms pump cadence is admitted.
  state.shell.optCells = [1, 1, 1, 1, 1, 1, 4, 1, 1, 1];
  // GameMenu_OnMsgOpen @0x5915c validates the decoded T_D_GM page-0 tab strip
  // before the capture draw; the live layout is a headless stub with the five
  // tab acts (15000..15004) the real `tabStripHitMap` walks.
  state.art.touchLayouts = {
    'td/T_D_GM': {
      pages: [{
        zones: [0, 1, 2, 3, 4].map((i) => ({
          act: 15000 + i, absX1: i * 48, absY1: 0, absX2: (i + 1) * 48, absY2: 20,
        })),
      }],
    },
  };

  const { c } = createRop3HostContext({
    rop3: boot,
    state,
    canvas: { dataset: {}, width: 240, height: 400 },
    renderer: { ctx: makeStubCtx(), loadImage: async () => null, clearCache() {}, clearImageCache() {} },
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    nowMs: () => wallNow,
    perfNowMs: () => wallNow,
    rop3WallNow: () => wallNow,
    rop3MonotonicNow: () => wallNow,
    cOverrides: {
      drainRoP3Audio: () => {},
      publishRoP3VmState: () => {},
      publishRoP3RoomStats: () => {},
      rop3RenderRoomWithBand: async () => {},
      rop3PaintRoomAndDialogue: async () => {},
      rop3PaintWaitOverlays: () => {},
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
      syncRoP3SelectMount: () => {},
      rop3TrackActivePaint: (promise) => {
        active.push(promise);
        return promise;
      },
    },
  });
  session._hostPumpDeadline = 990;
  const flush = async () => {
    for (let i = 0; i < 5; i += 1) {
      await Promise.all(active);
      await new Promise((resolve) => setImmediate(resolve));
    }
    assert.equal(c.canvas.dataset.rop3HostError, undefined, 'host error');
    assert.equal(c.canvas.dataset.rop3MenuError, undefined, 'menu error');
  };
  // One production pump frame at wall time ts (the wall clock advances with
  // the rAF timestamp so every slice owns its real 50 ms).
  const pump = async (ts) => {
    wallNow = ts;
    const done = c.rop3Pump(ts);
    if (done && typeof done.then === 'function') await done;
    await flush();
  };
  return {
    ctx: c, session, paints, active, draws, flush, pump,
    bootCount: () => c.rop3.mainFrameNo(),
  };
}

// Replace the recording GameMenu painter with the production menu describe
// path (`describeRoP3GameMenuFrame` / leaf plans); image/font drawing is
// replaced by an operation recorder. Returns the draw log and last args.
export function installBootGameMenuPainter(live) {
  const { ctx } = live;
  const draws = [];
  let argsSeen = null;
  ctx.rop3.paintGameMenuFrame = async (args) => {
    argsSeen = args;
    return describeGameMenuFrameForRecord({ ...args, draws });
  };
  return { draws, argsSeen: () => argsSeen };
}
