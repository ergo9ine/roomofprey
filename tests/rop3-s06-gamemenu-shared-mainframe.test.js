import test from 'node:test';
import assert from 'node:assert/strict';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as NB from '../src/render/rop3/notebook.js';
import * as GM from '../src/render/rop3/menu.js';
import { createLivePump } from './helpers/rop3-s06-live-pump.js';

/**
 * Surface S06-05: GameMenu freezes the shared frame word and shifts the returning choice fade
 * Native rules:
 * - MainFrame_Process @0x6e4d8: 0x6e4dc calls MainFrame_Get; 0x6e4e0..0x6e504 increments
 *   the ONE counter (old > 1000 -> 0) before dispatching nBASE_Process.
 *   GameMenu_Process @0x520b0 is inert but does not bypass that increment.
 * - EventMgr_drawSelect @0x491e0: 0x493f8..0x49404 reads MainFrame_Get()[0] and tests bit 0.
 *   Only an even frame increments close phase 1..7 at 0x49408..0x4941c.
 * - With count 123 on menu entry, 15 menu callbacks leave 138.
 *   On return to a confirmed choice, counts 139/140/141/142 draw close phases 1/1/2/2.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

let gameMenuSliceSource = '';
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop3GameMenuSlice') {
    gameMenuSliceSource = appSrc.slice(...node.range);
  }
  for (const val of Object.values(node)) {
    if (Array.isArray(val)) val.forEach(walk);
    else if (val?.type) walk(val);
  }
})(parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function freshSession() {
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

test('S06-05: 15 GameMenu frames advance session._mainFrameCount from 123 to 138 via rop3GameMenuSlice', async () => {
  const s = freshSession();
  s._mainFrameCount = 123;

  const dataset = {};
  const menu = {
    snapshot: {},
    outOfGame: false,
    firstPaint: false,
    ui: { changeGmUiFrm: () => [] },
    paper: { paperMot: 0 },
  };
  const ctx = {
    rop3Shell: { menu, leaf: null },
    rop3GameMenuBusy: false,
    rop3: {
      session: s,
      paintGameMenuFrame: async () => ({ paperMot: 0 }),
    },
    canvas: { dataset },
    rop3SelectPopupLive: () => null,
  };

  vm.runInContext(`${gameMenuSliceSource}\nglobalThis.slice = rop3GameMenuSlice;`, vm.createContext(ctx));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  for (let i = 0; i < 15; i++) {
    ctx.slice();
    await settle();
  }

  assert.equal(s._mainFrameCount, 138, '15 GameMenu frames must advance session._mainFrameCount from 123 to 138');
});

test('S06-05: rop3GameMenuSlice in app.js advances session.mainFrameProcess on scheduled menu frames', () => {
  const currentAppSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.match(
    currentAppSrc,
    /function rop3GameMenuSlice\(\) \{\s*const menu = rop3Shell\.menu;\s*if \(!menu \|\| rop3GameMenuBusy \|\| \(!menu\.snapshot && !menu\.outOfGame\)\) return;\s*if \(!menu\.outOfGame\) \{\s*if \(menu\.firstPaint\) \{\s*menu\.firstPaint = false;\s*\} else \{\s*rop3\.session\?\.mainFrameProcess\?\.\(\);\s*\}\s*\}/,
    'rop3GameMenuSlice must consume firstPaint on opening paint and call session.mainFrameProcess() on scheduled frames'
  );
});

test('S06-05: boot.js stepMainFrame steps boot-local counter and does not delegate to session.mainFrameProcess', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src/game/rop3/boot.js'), 'utf8');
  assert.match(
    bootSrc,
    /const stepMainFrame = \(\) => \{\s*mainFrameNo = mainFrameNo > 1000 \? 0 : mainFrameNo \+ 1;\s*return mainFrameNo;\s*\};/,
    'stepMainFrame must advance boot-local mainFrameNo without delegating to session.mainFrameProcess'
  );
});

test('S06-05: live pump frames via actual rop3Pump + rop3GameSlice + boot stepMainFrame advance the shared word by +1', async () => {
  // Production path for every case below: the real rop3Pump dispatches the
  // frame, the real rop3GameSlice runs its entry rop3.stepMainFrame (the
  // production boot counter, MainFrame_Process @0x6e4d8) and the room tick,
  // and the real menu slices (rop3GameMenuSlice / rop3QuickMenuSlice /
  // rop3NotebookSlice) own their frames. Room paint, audio, saves and
  // catalog strings are stubbed; every count and firstPaint transition runs
  // production code.
  function settledMenu() {
    return { snapshot: {}, outOfGame: false, firstPaint: false, paper: { paperMot: -1 }, ui: {} };
  }

  // 1. Room-idle pump frame: gameSlice entry + session.tick.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'room-idle pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 1, count: 101 }], 'room-idle pump frame draws the room once at count 101');
  }

  // 2. Settled bag pump frame: gameSlice entry + rop3QuickMenuSlice.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.ctx.rop3Shell.leaf = { kind: 'item', qm: { firstPaint: false, frame: 100 }, qmSnapshot: {} };
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled bag pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.paints, [{ type: 'bag', count: 101 }], 'settled bag pump frame paints once at count 101');
  }

  // 3. Settled notebook pump frame: gameSlice entry + rop3NotebookSlice.
  // The production notebook painter runs the leaf describer, so the leaf
  // uses the real mission open state and paper machine (settled at 17).
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    const nb = NB.nbMissionOpen({ getSwitch: () => 0, inGame: true });
    const paper = GM.createPaperMachine({ skipAnim: () => true });
    paper.changePaperState(nb.paperOpen);
    live.ctx.rop3Shell.leaf = { kind: 'mission', nb, paper, firstPaint: false };
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled notebook pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.paints, [{ type: 'notebook', count: 101 }], 'settled notebook pump frame paints once at count 101');
  }

  // 4. Settled GameMenu pump frame: gameSlice entry + rop3GameMenuSlice.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 101, 'settled GameMenu pump frame advances session._mainFrameCount by exactly 1');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'settled GameMenu slice leaves firstPaint consumed');
  }

  // 5. Counter wrap at the GameMenu slice: 1000 -> 1001 -> 0 (MainFrame_Process @0x6e4d8: old > 1000 -> 0).
  {
    const live = createLivePump();
    live.session._mainFrameCount = 1000;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 1001, 'GameMenu pump frame advances 1000 -> 1001');
  }
  {
    const live = createLivePump();
    live.session._mainFrameCount = 1001;
    live.ctx.rop3Shell.menu = settledMenu();
    await live.pump(1000);
    assert.equal(live.session._mainFrameCount, 0, 'GameMenu pump frame wraps 1001 -> 0');
  }

  // 6. Fifteen settled GameMenu pump frames: 123 -> 138.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 123;
    live.ctx.rop3Shell.menu = settledMenu();
    for (let i = 0; i < 15; i += 1) {
      await live.pump(1000 + 50 * i);
    }
    assert.equal(live.session._mainFrameCount, 138, '15 settled GameMenu pump frames advance 123 -> 138');
    assert.equal(live.bootCount(), 15, 'every pump ran the gameSlice entry stepMainFrame');
  }

  // 7. Opening GameMenu pump frame: the room tick opens the menu through the
  // production rop3OpenGameMenu, and the opening slice consumes firstPaint
  // without a second increment.
  {
    const live = createLivePump();
    live.session._mainFrameCount = 100;
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === -16) live.ctx.rop3OpenGameMenu(); },
      isMenuOpen: () => !!live.ctx.rop3Shell.menu,
    };
    live.session.world3KeyDown(-16);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'opening GameMenu slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 101, 'opening GameMenu pump frame counts exactly once (no double increment)');
  }
});
