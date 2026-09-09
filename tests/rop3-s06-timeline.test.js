/** S06 — timeline script position (op106) and its original viewport bug. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as NB from '../src/render/rop3/notebook.js';
import { createPaperMachine, describeRoP3SysLeaf } from '../src/render/rop3/menu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { hostContext, fnSource } from './helpers/host-input-source.js';
import { bootPack3 } from './helpers/rop3-boot-fixture.js';

const {
  nbTimeLineOpen, nbTimeTimeSetCurPage, nbTimeLineKey, nbTimeLineLatchAfterPress, nbTimeLineHoldFrame,
  nbTimeLineTap, describeRoP3TimeLineNative,
} = NB;

function session() {
  const s = new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP3_PACK, clearCount: 0,
  });
  s.mapId = 0;
  return s;
}

test('S06-20: op106 writes the native opening position (_iTimeCharCurIdx/_iTimeTimeCurIdx)', () => {
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0, 'TimeLine_setTimeLine writes r0 @0x522bc');
  assert.equal(s.game.timeTimeCurIdx, 3, 'and r1 @0x522c4');
  const open = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 3 });
  assert.equal(open.timeMenu.cur, 3, 'TimeLine_Init @0x54e00 opens at the scripted row');
  s._executeSwitch(106, [1, 30, 116], { chunkId: 8, offset: 31 });
  assert.equal(s.game.timeCharCurIdx, 1);
  assert.equal(s.game.timeTimeCurIdx, 30, 'every later script entry resets the opening position');
});

test('S06-21: the original viewport test uses the character index against 27 (original bug, reproduced)', () => {
  const st = {
    quick: false, timeCurIdx: 30, charCurIdx: 0, timeStart: 0,
    timeMenu: { cur: 30, count: 33, perPage: 6 }, charMenu: { cur: 0 },
    cm: [[7, 0], [5, 0]],
  };
  nbTimeTimeSetCurPage(st, 1, 0, 0);
  assert.equal(st.timeStart, 28, 'TimeLine_timeSetCurPage @0x53f9c compares charCurIdx <= 27, so time 30 starts at 28');
  st.timeCurIdx = 31;
  nbTimeTimeSetCurPage(st, 1, 0, 0);
  assert.equal(st.timeStart, 29, 'time 31 starts at 29 (beyond the last legal row)');
});

test('S06-08: timeline keyboard navigation preserves script position (_iTimeCharCurIdx/_iTimeTimeCurIdx)', () => {
  // Native TimeLine_setTimeLineData @0x522d8 writes script position via TimeLine_setTimeLine @0x522bc/0x522c4.
  // TimeLine_Init @0x54e00 reads _iTimeCharCurIdx and _iTimeTimeCurIdx.
  // TimeLine_charSetCurPage @0x52a0c and TimeLine_timeSetCurPage @0x53f74 only update MenuFrame cursors.
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0);
  assert.equal(s.game.timeTimeCurIdx, 3);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(tl.charMenu.cur, 0);
  assert.equal(tl.timeMenu.cur, 3);

  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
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
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);

  // Navigate RIGHT (-4 / 0x36): latches deferred move, executed during Process (rop3NbHoldStep)
  const res = context.rop3NbKey(-4, 'key');
  assert.equal(res, 'queued');
  context.rop3NbHoldStep(1000);
  assert.equal(tl.charMenu.cur, 1, 'menu cursor moves to character 1');
  assert.equal(s.game.timeCharCurIdx, 0, 'script char position remains 0 (not overwritten by UI navigation)');
  assert.equal(s.game.timeTimeCurIdx, 3, 'script time position remains 3');

  // Reopening timeline restores the last scripted position, not the navigated cursor
  const reopened = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(reopened.charMenu.cur, 0, 'reopens at script column 0');
  assert.equal(reopened.timeMenu.cur, 3, 'reopens at script row 3');
});

test('S12-01: timeline keyboard navigation in rop3NbKey does not overwrite script-owned opening position (TimeLine_setTimeLine @0x522a8, TimeLine_Init @0x54e00)', () => {
  const s = session();
  s._executeSwitch(106, [0, 3, 0], { chunkId: 1, offset: 579 });
  assert.equal(s.game.timeCharCurIdx, 0);
  assert.equal(s.game.timeTimeCurIdx, 3);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl } };
  const context = hostContext(3, {
    rop3: { session: s },
    rop3Shell: { leaf, menu: null },
    rop3NbHold: null,
    isMovingPaperMot: () => false,
    nbTimeLineKey,
    nbTimeLineLatchAfterPress,
    nbTimeLineHoldFrame,
    rop3NbPublish: () => {},
    rop3WallNow: () => 1000,
  });
  vm.runInContext(fnSource('rop3NbKey'), context);
  vm.runInContext(fnSource('rop3NbHoldStep'), context);

  // Navigate right (queued for KeyProc per S12-06) and down in the timeline
  context.rop3NbKey(-4, 'key'); // ArrowRight
  context.rop3NbHoldStep(1000); // KeyProc consumes horizontal move
  context.rop3NbKey(-2, 'key'); // ArrowDown (vertical moves immediately)

  assert.equal(tl.charMenu.cur, 1, 'browsing moved to character column 1');
  assert.equal(tl.timeMenu.cur, 4, 'browsing moved to time row 4');

  // Script-owned saved position bytes must remain untouched (TimeLine_setTimeLine @0x522a8 / 0x522bc / 0x522c4)
  assert.equal(s.game.timeCharCurIdx, 0, 'script-owned charCurIdx preserved across keyboard navigation');
  assert.equal(s.game.timeTimeCurIdx, 3, 'script-owned timeCurIdx preserved across keyboard navigation');

  // Reopening timeline initializes from script-owned bytes (TimeLine_Init @0x54e20, 0x54e60)
  const reopened = nbTimeLineOpen({ quick: false, charCurIdx: s.game.timeCharCurIdx, timeCurIdx: s.game.timeTimeCurIdx });
  assert.equal(reopened.charMenu.cur, 0, 'reopens at script-owned character column 0');
  assert.equal(reopened.timeMenu.cur, 3, 'reopens at script-owned time row 3');
});

test('S12-02: overscrolled timeline cell shows description 13 from aliased _iGmPaperSprMot (TimeLine_drawTimeLine @0x54cbc, original bug)', () => {
  const st = {
    quick: false, charStart: 1, timeStart: 29,
    charMenu: { cur: 0 }, timeMenu: { cur: 0 },
    cm: [[0, 0], [0, 0]],
  };
  // Tap the bottom cell of the 3rd visible column (act 15026: TimeLine_checkTouchPoint @0x55fa4)
  const tapRes = nbTimeLineTap(st, 15026);
  assert.deepEqual(tapRes, { kind: 'cursor', col: 3, row: 34 });
  assert.equal(st.charMenu.cur, 3);
  assert.equal(st.timeMenu.cur, 34);

  // TimeLine_drawTimeLine @0x54cbc reads _iTimeLData[3*33 + 34 = 133], which aliases _iGmPaperSprMot @0xbcd4d.
  // With settled menu paper motion 13 (0xd), it draws TimeLineDsc:13.
  const calls = describeRoP3TimeLineNative({
    st, paperMot: 13, data: new Array(132).fill(0xff), charOn: () => 1, textLen: () => 0, maxFrame: () => 1, lcd: () => 0,
  });
  const dscCall = calls.find(c => c[0] === 'ItemData_DrawTextAnchor');
  assert.ok(dscCall, 'description text drawn');
  assert.equal(dscCall[5], 'TimeLineDsc:13', 'reproduces native reading byte 133 as paper motion 13');
});

test('S12-V01: out-of-game timeline uses td/T_D_MM touch bank and dispatches tab taps without throwing (MainMenu_loadRes @0x711dc, TimeLine_OnMsgOpen @0x54ef4)', () => {
  // Out-of-game timeline reached from cold-options route retains td/T_D_MM touch bank.
  // MainMenu_loadRes @0x711dc loads td/T_D_MM; TimeLine_OnMsgOpen @0x54ef4 attaches pages 12 & 13.
  // Shipped MM-bank behavior:
  // - (35, 20), (10, 65), (200, 316), (221, 389) hit page 12 act 15000 -> open characters
  // - (120, 200) hits page 13 act 15006 -> leaves cursor [0, 0]
  // - (120, 230) hits page 13 act 15013 -> selects cursor [0, 4]
  // In the port, rop3NbTap must use td/T_D_MM when rop3Shell.menu is null, and must not throw.
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const shellRecords = JSON.parse(fs.readFileSync(path.join(root, 'public', 'assets3', 'shell-records.json'), 'utf8'));
  const touchLayouts = loadTouchLayouts(shellRecords);

  const tl = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 0 });
  const leaf = { kind: 'timeline', nb: { view: 'timeline', tl }, paper: { paperMot: 0xd } };
  let preGameTabSelected = null;

  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { leaf, menu: null },
    rop3GameStarted: false,
    rop3TouchLayouts: touchLayouts,
    rop3BankAct: (bank, page, lx, ly) => {
      const pg = touchLayouts?.[bank]?.pages?.[page];
      if (!pg || !Array.isArray(pg.zones)) return -1;
      const ox = pg.originX ?? 0;
      const oy = pg.originY ?? 0;
      const z = pg.zones.find((zn) => lx - ox >= zn.x1 && lx - ox < zn.x2 && ly - oy >= zn.y1 && ly - oy < zn.y2);
      return z ? z.act : -1;
    },
    rop3NbPublish: () => {},
    rop3PreGameSelectTab: (tab, via) => { preGameTabSelected = { tab, via }; return `pregame:tab:${tab}`; },
    rop3OpenTabLeaf: () => { throw new Error('rop3OpenTabLeaf should not be called when rop3Shell.menu is null'); },
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    nbTimeLineTap,
  });
  vm.runInContext(fnSource('rop3NbTap'), context);

  // Taps at (35, 20), (10, 65), (200, 316), (221, 389) open characters via act 15000 -> tab 0
  const charPoints = [[35, 20], [10, 65], [200, 316], [221, 389]];
  for (const [x, y] of charPoints) {
    preGameTabSelected = null;
    const res = context.rop3NbTap(x, y);
    assert.equal(res, 'pregame:tab:0', `(${x}, ${y}) must open characters tab (0)`);
    assert.deepEqual(preGameTabSelected, { tab: 0, via: 'tap:15000' });
  }

  // Tap at (120, 200) hits act 15006, leaves cursor [0, 0]
  tl.charMenu.cur = 0;
  tl.timeMenu.cur = 0;
  tl.charStart = 0;
  context.rop3NbTap(120, 200);
  assert.equal(tl.charMenu.cur, 0, '(120, 200) leaves char column at 0');
  assert.equal(tl.timeMenu.cur, 0, '(120, 200) leaves time row at 0');

  // Tap at (120, 230) hits act 15013, selects cursor [0, 4]
  tl.charMenu.cur = 0;
  tl.timeMenu.cur = 0;
  tl.charStart = 0;
  context.rop3NbTap(120, 230);
  assert.equal(tl.charMenu.cur, 0, '(120, 230) selects char column 0');
  assert.equal(tl.timeMenu.cur, 4, '(120, 230) selects time row 4');
});

test('S12-V02: out-of-game timeline content appears on frame 1 when paper settles to 13 (TimeLine_Render @0x58fa0, GameMenu_drawDefaultBg @0x56a3c)', async () => {
  // TimeLine_Render @0x58fa0 calls GameMenu_drawDefaultBg @0x58fc4 before
  // reading paper motion at 0x58fd0.
  // GameMenu_drawDefaultBg @0x56a3c advances GameMenu_drawPaper(1):
  // With shipped SPR_GM_P_T action 9, max-frame is 1.
  // Frame 0 ends at 9 without content (calls = [GameMenu_drawDefaultBg]).
  // Frame 1 advances motion 9 to 13, and in the SAME frame TimeLine_drawTimeLine @0x59038 draws content.
  const { boot } = await bootPack3();
  const paper = createPaperMachine({ inGame: () => false, skipAnim: () => false });
  paper.changePaperState(9);
  const tl = nbTimeLineOpen({ quick: false, charCurIdx: 0, timeCurIdx: 0 });
  const describe = ({ paperMot, maxFrame, lcd }) => describeRoP3TimeLineNative({
    st: tl, paperMot: paperMot(), data: new Array(132).fill(0xff), charOn: () => 1, textLen: () => 0, maxFrame, lcd,
  });

  // Frame 0: paper motion remains 9, no content
  const f0 = await boot.paintCollectionFrame({ paper, describe, advanceDefaultBg: true, mainSel: 2, text: () => '' });
  assert.equal(f0.paperMot, 9);
  assert.equal(f0.calls.some((c) => c[0] === 'DM_FillRect'), false, 'frame 0 has no timeline content');

  // Frame 1: paper motion settles 9 -> 13, content is drawn immediately on frame 1
  const f1 = await boot.paintCollectionFrame({ paper, describe, advanceDefaultBg: true, mainSel: 2, text: () => '' });
  assert.equal(f1.paperMot, 13, 'frame 1 paper motion settles to 13');
  assert.equal(f1.calls.some((c) => c[0] === 'DM_FillRect'), true, 'S12-V02: frame 1 must draw timeline content');
});

test('S12-V02: mainSel alone does not advance the default background (SysMenu_Render @0x57018, 0x5702c)', async () => {
  // The implicit `|| mainSel === 2` fallback also selected rop3PreGameSysSlice,
  // changing the unrelated System-menu row timing. Only the explicit timeline
  // flag may advance the default background before describe.
  const { boot } = await bootPack3();
  const paper = createPaperMachine({ inGame: () => false, skipAnim: () => false });
  paper.changePaperState(9);
  let cm = { action: 1, cell: 0 };
  const describe = ({ paperMot, maxFrame, lcd }) => {
    const sys = describeRoP3SysLeaf({ paperMot: paperMot(), curSel: 0, labels: ['a', 'b', 'c', 'd'], cm, maxFrame, lcd });
    cm = sys.cm;
    return [['GameMenu_drawDefaultBg'], ...sys.draws];
  };
  const rows = (frame) => frame.calls.filter((c) => c.kind === 'hftext').length;

  const f0 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(f0.paperMot, 9);
  assert.equal(rows(f0), 0, 'frame 0 (motion 9) draws no rows');
  const f1 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(f1.paperMot, 13, 'frame 1 settles the paper to 13');
  assert.equal(rows(f1), 0, 'mainSel 2 must not advance the background before describe');
  const f2 = await boot.paintCollectionFrame({ paper, describe, mainSel: 2, text: () => '' });
  assert.equal(rows(f2), 4, 'rows appear on the frame after the paper settled');
});



