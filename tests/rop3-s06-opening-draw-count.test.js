import test from 'node:test';
import assert from 'node:assert/strict';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createLivePump } from './helpers/rop3-s06-live-pump.js';

/**
 * Surface S06-V01: Opening a HUD menu runs an extra room draw; notebooks also count the frame twice
 * Native rules:
 * - MainFrame_Process @0x6e4d8: 0x6e4e0-0x6e504 increments the single shared word once,
 *   then GameFrame_Process installs the notebook owner.
 * - MissionMenu_Render @0x8784c (0x87870-0x8787c) calls Map_drawMap(0) then paper.
 *   MiniMap_Render @0x86bdc-0x86be4 likewise draws the room once. Neither Render calls MainFrame_Process.
 * - Map_drawBgi @0x72d14: walks only on an even MainFrame count.
 *   Count 1 leaves offset 0; count 2 advances 0->1.
 * - GameMenu_OnMsgOpen @0x59108 (0x5915c-0x59174) draws Map_drawMap(0), then blurs.
 *   The new GameMenu_Render does not draw the room again.
 *   With count 1 before CLR, records only Map_drawMap(0) at count 2.
 */

function makeNavMap() {
  return {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  };
}

function freshSession() {
  const map = makeNavMap();
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S06-V01: HUD notebook opening frame: room is not drawn in old tick, and notebook opening render does not double-increment frame count', () => {
  const s = freshSession();
  s.resetMainFrameCount();
  assert.equal(s._mainFrameCount, 0);

  const drawCalls = [];
  const origDraw = s._world3DrawMap.bind(s);
  s._world3DrawMap = function (cursor) {
    drawCalls.push({ cursor, count: s._mainFrameCount });
    return origDraw(cursor);
  };

  let menuOpened = false;
  s.world3Hooks = {
    keyArm: (k) => {
      if (k === 0x37) menuOpened = true;
    },
    isMenuOpen: () => menuOpened,
  };

  // Press HUD 7 (mission)
  s.world3KeyDown(0x37);
  // Opening tick of the room: MainFrame_Process increments 0 -> 1, KeyProc opens menu
  s.tick(50);

  assert.equal(menuOpened, true, 'HUD 7 opened menu');
  // At base, _tickRoP3Core continued and called _world3DrawMap(1) at count 1
  assert.equal(drawCalls.length, 0, 'old room tick must not draw room after HUD menu opens');
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must be 1 after opening tick');

  // Now simulated opening paintNotebookHud with stepMainFrame: false
  s.menuRenderFrame({ drawCursor: 0, elapsedMs: 0, stepMainFrame: false });
  assert.equal(drawCalls.length, 1, 'notebook opening render must draw room exactly once');
  assert.deepEqual(drawCalls[0], { cursor: 0, count: 1 }, 'room drawn with drawCursor: 0 at count 1');
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must remain 1 (not double-incremented to 2)');
});

test('S06-V01: GameMenu opening frame: capture draws room once at count 2, old tick does not draw again', () => {
  const s = freshSession();
  s.resetMainFrameCount();
  s.mainFrameProcess(); // count becomes 1 before input
  assert.equal(s._mainFrameCount, 1);

  const drawCalls = [];
  const origDraw = s._world3DrawMap.bind(s);
  s._world3DrawMap = function (cursor) {
    drawCalls.push({ cursor, count: s._mainFrameCount });
    return origDraw(cursor);
  };

  let menuOpened = false;
  s.world3Hooks = {
    keyArm: (k) => {
      if (k === -16) {
        menuOpened = true;
        // GameMenu_OnMsgOpen @0x5915c draws Map_drawMap(0) during open
        s.menuRenderFrame({ drawCursor: 0, elapsedMs: 0, stepMainFrame: false });
      }
    },
    isMenuOpen: () => menuOpened,
  };

  s.world3KeyDown(-16);
  s.tick(50); // count 1 -> 2

  assert.equal(menuOpened, true, 'key -16 opened GameMenu');
  assert.equal(s._mainFrameCount, 2, 'MainFrame count is 2');
  // In native: only the capture draw occurs at count 2. No second drawMap(1).
  assert.equal(drawCalls.length, 1, 'exactly one room draw occurred during opening frame');
  assert.deepEqual(drawCalls[0], { cursor: 0, count: 2 }, 'drawMap(0) for blur snapshot at count 2');
});

test('S06-V01: boot.js and app.js wire stepMainFrame and elapsedMs on opening notebook render', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const bootSrc = fs.readFileSync(path.resolve('src/game/rop3/boot.js'), 'utf8');
  const appSrc = fs.readFileSync(path.resolve('src/app.js'), 'utf8');

  assert.match(bootSrc, /async function paintNotebookHud\(\{[\s\S]*?stepMainFrame = true[\s\S]*?\}\)/);
  assert.match(bootSrc, /session\.menuRenderFrame\(\{ drawCursor: 0, elapsedMs: elapsedMs \?\? undefined, stepMainFrame \}\);/);
  assert.match(appSrc, /const isFirst = leaf\.firstPaint === true;\s*leaf\.firstPaint = false;/);
  assert.match(appSrc, /elapsedMs: isFirst \? 0 : elapsedMs,\s*stepMainFrame: !isFirst,/);
});

test('S06-V01: live pump opening frames via actual rop3Pump + rop3GameSlice + production openers draw once with no double count', async () => {
  // Production path for both cases: the real rop3Pump dispatches the frame,
  // the real rop3GameSlice runs its entry rop3.stepMainFrame (the production
  // boot counter) and the room tick whose KeyProc opens the menu through the
  // production opener (rop3OpenLeaf for the notebook, rop3OpenGameMenu plus
  // its capture for the GameMenu), and the real opening slice consumes
  // firstPaint. Room paint, audio, saves and catalog strings are stubbed;
  // every count, draw record and firstPaint transition runs production code.

  // Opening notebook pump frame (HUD 7): GameFrame_Process installs the
  // notebook owner after the single MainFrame_Process increment @0x6e4d8
  // (0 -> 1); MissionMenu_Render @0x8784c draws Map_drawMap(0) once and
  // never increments the word again.
  {
    const live = createLivePump();
    live.session.resetMainFrameCount();
    assert.equal(live.session._mainFrameCount, 0);
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === 0x37) live.ctx.rop3OpenLeaf('mission'); },
      isMenuOpen: () => !!live.ctx.rop3Shell.leaf,
    };
    live.session.world3KeyDown(0x37);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.leaf?.kind, 'mission', 'HUD 7 opens the mission notebook through the production opener');
    assert.equal(live.ctx.rop3Shell.leaf.firstPaint, false, 'opening notebook slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 1, 'opening notebook pump frame counts exactly once (native +1, not +2)');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 0, count: 1 }], 'opening notebook pump frame draws the room exactly once at count 1');
    assert.deepEqual(live.paints, [{ type: 'notebook', count: 1 }], 'opening notebook pump frame paints once at count 1');
  }

  // Opening GameMenu pump frame (CLR): the room tick counts 1 -> 2 and the
  // production GameMenu_OnMsgOpen path (captureGameMenuSnapshot,
  // Map_drawMap(0) @0x5915c-0x59160) draws once; the opening slice consumes
  // firstPaint without a second increment.
  {
    const live = createLivePump();
    live.session.resetMainFrameCount();
    live.session.mainFrameProcess(); // count 1 before input
    assert.equal(live.session._mainFrameCount, 1);
    live.session.world3Hooks = {
      keyArm: (k) => { if (k === -16) live.ctx.rop3OpenGameMenu(); },
      isMenuOpen: () => !!live.ctx.rop3Shell.menu,
    };
    live.session.world3KeyDown(-16);
    await live.pump(1000);
    assert.equal(live.ctx.rop3Shell.menu.firstPaint, false, 'opening GameMenu slice consumes firstPaint');
    assert.equal(live.session._mainFrameCount, 2, 'opening GameMenu pump frame counts exactly once (native +1, not +3)');
    assert.equal(live.bootCount(), 1, 'the pump ran the production boot stepMainFrame through the gameSlice entry');
    assert.deepEqual(live.draws, [{ cursor: 0, count: 2 }], 'opening GameMenu pump frame draws the room exactly once at count 2');
    assert.deepEqual(
      live.paints,
      [{ type: 'gamemenu', leaf: null, count: 2 }],
      'opening GameMenu pump frame paints once at count 2',
    );
  }
});
