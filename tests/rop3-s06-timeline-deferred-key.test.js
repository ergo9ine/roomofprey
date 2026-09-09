/** S06-10: Timeline deferred keys (left/right, CLR, 1, 3) cancel if released before Process.
 *
 *  Native:
 *  - TimeLine_KeyPressed @0x54180 only executes UP/DOWN immediately (@0x541e8);
 *    LEFT/RIGHT, CLR, and tab 1/3 only store _iKeyCode and _lMouseCTime.
 *  - TimeLine_KeyReleased @0x53f2c unconditionally resets _iKeyCode = -9999.
 *  - TimeLine_KeyProc @0x59f6c (Process phase) executes the deferred action if
 *    _iKeyCode != -9999; if released before Process, _iKeyCode == -9999 and the key is discarded.
 *  - ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as NB from '../src/render/rop3/notebook.js';
import * as GM from '../src/render/rop3/menu.js';
import { hostContext, fnSource } from './helpers/host-input-source.js';
import { createLivePump, installBootGameMenuPainter } from './helpers/rop3-s06-live-pump.js';

function setup(quick = false) {
  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.mapId = 0;
  const tl = NB.nbTimeLineOpen({ quick, charCurIdx: 0, timeCurIdx: 3 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  let closed = false;
  let tabSwitched = false;
  const context = hostContext(3, {
    performance,
    canvas: { dataset: {} },
    rop3Shell: { leaf },
    rop3: { session: s },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey: NB.nbTimeLineKey,
    nbTimeLineLatchAfterPress: NB.nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame: NB.nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
    rop3CloseLeaf: () => { closed = true; },
    rop3LeafLeftRight: () => { tabSwitched = true; },
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);
  vm.runInContext(fnSource('rop3NbKeyRelease'), context);

  return { s, tl, leaf, context, getClosed: () => closed, getTabSwitched: () => tabSwitched };
}

test('S06-10: short physical RIGHT press and release before Process is cancelled', () => {
  const { tl, context } = setup();

  // Short press: keydown then keyup before Process runs
  context.rop3NbKey(-4, 'key'); // RIGHT
  context.rop3NbKeyRelease();

  // Run Process (next frame)
  context.rop3NbHoldStep(1000);

  assert.equal(tl.charMenu.cur, 0, 'ORIGINAL-BUG P3-S06-R2-10: short press released before Process cancels horizontal move');
});

test('S06-10: sustained RIGHT press executes during Process', () => {
  const { tl, context } = setup();

  // Sustained press: keydown without keyup before Process
  context.rop3NbKey(-4, 'key'); // RIGHT
  assert.equal(tl.charMenu.cur, 0, 'not moved immediately on keydown');

  // Process runs
  context.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'executed in Process');

  // Key released afterwards
  context.rop3NbKeyRelease();
  assert.equal(tl.charMenu.cur, 1, 'stays moved after release');
});

test('S06-10: short physical CLR press before Process is cancelled', () => {
  const { context, getClosed } = setup();

  context.rop3NbKey(-16, 'key'); // CLR
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(getClosed(), false, 'ORIGINAL-BUG P3-S06-R2-10: short CLR released before Process cancels sheet close');
});

test('S06-10: short physical tab press (1) before Process is cancelled', () => {
  const { context, getTabSwitched } = setup();

  context.rop3NbKey(0x31, 'key'); // '1' tab
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(getTabSwitched(), false, 'ORIGINAL-BUG P3-S06-R2-10: short tab key released before Process cancels tab switch');
});

test('S06-10: UP/DOWN executes immediately on keydown and survives short release', () => {
  const { tl, context } = setup();

  // UP (-1)
  const res = context.rop3NbKey(-1, 'key');
  assert.equal(res, 'move');
  assert.equal(tl.timeMenu.cur, 2, 'UP moves immediately on keydown');

  // Release before Process
  context.rop3NbKeyRelease();
  context.rop3NbHoldStep(1000);

  assert.equal(tl.timeMenu.cur, 2, 'UP move is retained even if released before Process');
});

test('S06-10: rop3GameMenuSlice re-reads liveLeaf after rop3NbHoldStep to avoid painting stale sheet on deferred close', async () => {
  let paintedArgs = null;
  const menu = { snapshot: {}, outOfGame: false, firstPaint: false, ui: { changeGmUiFrm: () => [] }, paper: { paperMot: 0 } };
  const leaf = { kind: 'timeline', nb: { view: 'timeline' } };
  const ctx = {
    rop3Shell: { menu, leaf },
    rop3GameMenuBusy: false,
    rop3WallNow: () => 1000,
    rop3NbHoldStep: () => {
      // Deferred CLR inside KeyProc closes the timeline
      ctx.rop3Shell.leaf = null;
    },
    rop3NbLeafPlan: (l) => ({ kind: 'nb', leaf: l }),
    rop3: {
      session: { mainFrameProcess: () => 1 },
      paintGameMenuFrame: async (args) => {
        paintedArgs = args;
        return { paperMot: 0, events: [] };
      },
    },
    canvas: { dataset: {} },
    rop3SelectPopupLive: () => null,
  };
  vm.runInContext(`${fnSource('rop3GameMenuSlice')}\nglobalThis.slice = rop3GameMenuSlice;`, vm.createContext(ctx));
  ctx.slice();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(paintedArgs.leaf, null, 'GameMenu render must not paint stale leaf after deferred close');
  assert.equal(paintedArgs.isMain, true, 'GameMenu render must paint main menu after deferred close');
});

test('S06-10: held timeline 3 with skipped menu animation paints the options sheet in the same frame', async () => {
  // Native: TimeLine_Proc @0x5a1b4 tail-branches to TimeLine_KeyProc @0x59f6c,
  // which consumes the latched 0x33 during Process (GameMenu_LeftRight
  // @0x56318 maps it to RIGHT, GameMenu_select @0x55ce0-0x55ce8 installs
  // OptMainMenu_Render @0x58b94), and MainFrame_Render @0x6e654 dispatches
  // the NEW owner through nBASE_Render @0x6e66c the same frame: with menu
  // animation skipped (option index 8) paper is already settled at 13 and
  // all four option rows draw. Production path: rop3NbKey latch ->
  // rop3GameMenuSlice (holdStep + full leaf plan) -> production boot
  // paintGameMenuFrame with draw recording.
  const live = createLivePump();
  const { ctx, session } = live;
  const { draws, argsSeen } = installBootGameMenuPainter(live);
  session._mainFrameCount = 100;
  ctx.rop3Shell.menu = {
    tab: 2,
    box: { tab: 2 },
    snapshot: {},
    firstPaint: false,
    ui: GM.createGmUiMachine({ tab: () => ctx.rop3Shell.menu.tab, skipAnim: () => true }),
    paper: GM.createPaperMachine({ skipAnim: () => true }),
  };
  ctx.rop3OpenTabLeaf(2);
  assert.equal(ctx.rop3Shell.leaf.kind, 'timeline');
  assert.equal(ctx.rop3Shell.menu.paper.paperMot, 13, 'skipped menu animation settles the timeline paper at 13');
  const latchResult = ctx.rop3NbKey(0x33, 'key');
  assert.equal(latchResult, 'queued');
  ctx.rop3GameMenuSlice();
  await live.flush();
  const first = {
    leaf: ctx.rop3Shell.leaf.kind,
    plan: argsSeen().leaf?.kind ?? null,
    textRows: draws.filter((d) => d.kind === 'hftext').length,
    paper: ctx.rop3Shell.menu.paper.paperMot,
  };
  assert.equal(first.leaf, 'opt', 'held 3 switches the timeline tab to options');
  assert.equal(first.plan, 'opt', 'the same frame paints the options plan, not a blank sheet');
  assert.equal(first.textRows, 4, 'the same frame draws all four option rows (native HF text draws)');
  assert.equal(first.paper, 13, 'paper stays settled at 13');
});

test('S06-10: rop3PreGameTimeLineSlice re-reads liveLeaf after rop3NbHoldStep to avoid painting stale timeline on deferred close', async () => {
  let painted = false;
  const leaf = { kind: 'timeline', paper: { paperMot: 0 } };
  const ctx = {
    rop3Shell: { leaf },
    rop3PreGameTimeLineBusy: false,
    rop3WallNow: () => 1000,
    rop3NbHoldStep: () => {
      ctx.rop3Shell.leaf = null;
    },
    rop3NbLeafPlan: () => ({ kind: 'nb', describe: () => [] }),
    rop3: {
      paintCollectionFrame: async () => {
        painted = true;
        return { paperMot: 0 };
      },
    },
    canvas: { dataset: {} },
    rop3NotebookTextOf: () => '',
    rop3Catalogs: null,
  };
  vm.runInContext(`${fnSource('rop3PreGameTimeLineSlice')}\nglobalThis.slice = rop3PreGameTimeLineSlice;`, vm.createContext(ctx));
  const res = ctx.slice();
  assert.equal(res, undefined, 'slice returns undefined when timeline closed in holdStep');
  assert.equal(painted, false, 'paintCollectionFrame must not be called after timeline closed in holdStep');
});
