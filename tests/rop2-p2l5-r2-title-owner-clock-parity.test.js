/** Pack 2 P2L5-INT-01 (round 2): title/menu touch transitions run old-owner
 *  Process before touch dispatch and tie all Render animation clocks to the
 *  owner actually rendered; newly installed owners start on the next timerCB.
 *
 *  Native libroomofprey2.arm32:
 *   - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (incrementing
 *     MainFrame[0] @0x5bf9c and running the pre-callback owner's Process, e.g.
 *     MenuFrame_Process @0x61198) BEFORE MainFrame_Render @0x68c84, and arms
 *     the next period at MyTimer_setTimerAfterPaint @0x68cc4.
 *   - MenuFrame_Process @0x61198 (@0x611b4..@0x611e4) advances _iCurSelFrm and
 *     starts pulse motion 2 cell 0 at 30 before MenuFrame_Render @0x63e24.
 *   - MenuFrame_Render @0x63e24 checks _tPoint at its HEAD (@0x63e44
 *     MainFrame_isTouchState -> @0x63fa4 MenuFrame_checkTouchPoint @0x63244),
 *     then branches @0x63fa8 -> @0x63e50 to draw MenuFrame_drawBack @0x639f8
 *     and all six MAIN rows (@0x63ea8..@0x63f9c). Neither GameMenu_drawBack
 *     @0x47fd4 nor GameMenu_drawSubMenuTitle @0x46e28 runs on that callback.
 *   - HelpMenu_Render @0x485d8 (@0x485ec GameMenu_drawBack, @0x485f0
 *     GameMenu_drawSubMenuTitle, @0x4876c..@0x48788 HelpMenu_checkTouchPoint
 *     @0x45fc4) and StartMenu_Render @0x73f68 (@0x73f74 GameMenu_drawBack,
 *     @0x73f78 GameMenu_drawSubMenuTitle, @0x7405c..@0x74080
 *     StartMenu_checkTouchPoint @0x73e54) advance their backdrop and M_SUB
 *     subtitle strip BEFORE consuming _tPoint at the tail.
 *
 *  Drives the real production host (?game=2 src/app.js) via bootS08Host.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION, ROP2_SUBTITLE_PHASE,
} from '../src/render/rop2/title.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const settle = () => new Promise((done) => setTimeout(done, 20));

const mSubBoxes = (plan) => (plan?.audit ?? [])
  .find((d) => d.kind === 'sprite' && d.sprite === 'M_SUB')?.boxes ?? null;

const mainSpriteActions = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sprite' && d.sprite === 'MAIN')
  .map((d) => d.action);

let sharedHost = null;
async function getSharedHost() {
  if (!sharedHost) {
    sharedHost = await bootS08Host();
    await sharedHost.toTitleMenu();
  }
  return sharedHost;
}

async function ensureRootMenu(host) {
  const { dataset, key, pump } = host;
  for (let i = 0; i < 6 && (dataset().rop2TitlePhase !== 'menu' || dataset().rop2OptOverlay === 'open'); i += 1) {
    key('Escape');
    await pump(2);
  }
  await host.waitFor((d) => d.rop2TitlePhase === 'menu', 'root MenuFrame');
}

test('P2L5-INT-01 (1/3): root MenuFrame -> Help/Options touch keeps M_SUB and GameMenu_drawBack unstepped on the root frame so first Help draws cell 0', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint, overlayPaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(2); // row 2 = 도움말 (Help)
  await pump(2);

  // Sample all 16 M_SUB cells on Help via key open to locate a visual keyframe
  // transition boundary (e.g. blinking cursor part count change across 0..15).
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  const helpBoxesByCell = [];
  for (let c = 0; c < 16; c += 1) {
    await pump(1);
    helpBoxesByCell.push(mSubBoxes(titlePaint()));
  }
  const edgeCell = helpBoxesByCell.findIndex((b, idx) => JSON.stringify(b) !== JSON.stringify(helpBoxesByCell[(idx + 1) % 16]));
  assert.notEqual(edgeCell, -1, 'M_SUB 16-cell loop has a visual sprite-part transition boundary');
  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');

  // 1a. Canonical cell-0 root -> Help touch:
  //     Root activation callback draws MenuFrame without stepping M_SUB (0 stays 0)
  //     or GameMenu_drawBack; first visible Help callback draws cell 0 and
  //     advances M_SUB 0 -> 1.
  ROP2_SUBTITLE_PHASE.cell = 0;
  const drawBackBeforeHelp = { ...ROP2_DRAW_BACK };
  const helpRow = ROP2_MAIN_MENU_ROWS[2];
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'help', 'HelpMenu_OnMsgOpen ran at MenuFrame_Render head');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu',
    'MenuFrame_Render @0x63fa8->@0x63e50 still paints the six-row root frame');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 0,
    'root MenuFrame_Render @0x63e24 must not advance M_SUB 0 -> 1 on the still-visible root frame');
  assert.equal(ROP2_DRAW_BACK.sweepY, drawBackBeforeHelp.sweepY,
    'root MenuFrame_Render @0x63e24 calls MenuFrame_drawBack @0x639f8, not GameMenu_drawBack @0x47fd4');
  assert.equal(ROP2_DRAW_BACK.lineFrm, drawBackBeforeHelp.lineFrm,
    'GameMenu_drawBack wave counter stays untouched on the root activation frame');

  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-title-help',
    'HelpMenu_Render @0x485d8 first paints on the next timerCB');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 1,
    'first visible HelpMenu_Render @0x485f0 draws cell 0 and stores M_SUB cell 1 (not 2)');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackBeforeHelp.sweepY,
    'first visible HelpMenu_Render @0x485ec steps GameMenu_drawBack once');
  key('Escape');
  await pump(1);

  // 1b. Visual sprite-part check right at edgeCell -> (edgeCell + 1) % 16:
  //     First visible Help draws edgeCell's sprite parts, NOT (edgeCell + 1)'s.
  ROP2_SUBTITLE_PHASE.cell = edgeCell;
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, edgeCell);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-title-help');
  assert.deepEqual(mSubBoxes(titlePaint()), helpBoxesByCell[edgeCell],
    `first visible HelpMenu_Render draws cell ${edgeCell} sprite parts (not premature cell ${(edgeCell + 1) % 16})`);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (edgeCell + 1) % 16);
  key('Escape');
  await pump(1);

  // 1c. Root MenuFrame -> Options touch likewise leaves GameMenu_drawBack
  //     untouched on the MenuFrame activation callback.
  await host.menuTo(1);
  await pump(1);
  const drawBackBeforeOpt = { ...ROP2_DRAW_BACK };
  const optRow = ROP2_MAIN_MENU_ROWS[1];
  tap(optRow.origin.x, optRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(overlayPaint(), null);
  assert.equal(ROP2_DRAW_BACK.sweepY, drawBackBeforeOpt.sweepY,
    'MenuFrame -> OptMenu activation callback must not step GameMenu_drawBack');
  await pump(1);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackBeforeOpt.sweepY,
    'first OptMenu_Render @0x49110 steps GameMenu_drawBack');
  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});

test('P2L5-INT-01 (2/3): StartMenu Cancel touch advances Start M_SUB (3 -> 4) and backdrop before tail MenuFrame_OnMsgOpen', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(0); // row 0 = 게임시작 (Start)
  await pump(1);

  // Sample StartMenu M_SUB sprite parts across 0..15 to check visual advance
  // at a keyframe boundary in addition to the canonical 3 -> 4 phase advance.
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  const startBoxesByCell = [];
  for (let c = 0; c < 16; c += 1) {
    await pump(1);
    startBoxesByCell.push(mSubBoxes(titlePaint()));
  }
  const edgeCell = startBoxesByCell.findIndex((b, idx) => JSON.stringify(b) !== JSON.stringify(startBoxesByCell[(idx + 1) % 16]));
  assert.notEqual(edgeCell, -1);
  key('Escape');
  await pump(1);

  // 2a. Canonical 3-callback settle -> Cancel callback advances phase 3 -> 4
  //     and steps GameMenu_drawBack without stealing a MenuFrame countdown tick:
  ROP2_SUBTITLE_PHASE.cell = 0;
  key('Enter');
  await settle();
  await pump(3); // callbacks 1..3 draw cells 0, 1, 2 -> phase === 3
  assert.equal(titlePaint()?.kind, 'rop2-start-menu');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 3);
  const startBackFrame3 = { ...titlePaint().backdrop };
  const drawBackFrame3 = { ...ROP2_DRAW_BACK };

  tap(190, 370); // GameMenu cancel zone -> StartMenu_checkTouchPoint @0x73e54
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'menu',
    'StartMenu_checkTouchPoint @0x73e54 -> MenuFrame_OnMsgOpen(0) ran at StartMenu_Render tail');
  assert.equal(titlePaint()?.kind, 'rop2-start-menu',
    'StartMenu_Render @0x73f68 paints StartMenu before tail checkTouchPoint @0x74080');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 4,
    'StartMenu_Render @0x73f78 advances M_SUB 3 -> 4 before StartMenu_checkTouchPoint @0x74080');
  assert.notEqual(titlePaint()?.backdrop?.sweepY, startBackFrame3.sweepY,
    'StartMenu_Render @0x73f74 steps GameMenu_drawBack instead of repeating frame 3 backdrop');
  assert.notEqual(ROP2_DRAW_BACK.sweepY, drawBackFrame3.sweepY);

  await pump(1); // MenuFrame callback 1
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(ROP2_SUBTITLE_PHASE.cell, 4, 'MenuFrame_Render leaves M_SUB at 4');
  assert.equal(mainSpriteActions(titlePaint())[0], 1, 'row 0 starts in selectedStatic (action 1)');
  await pump(28); // MenuFrame callbacks 2..29
  assert.equal(mainSpriteActions(titlePaint())[0], 1,
    'MenuFrame callback 29 is still selectedStatic (StartMenu Cancel did not steal 1 countdown tick)');
  await pump(1); // MenuFrame callback 30
  assert.equal(mainSpriteActions(titlePaint())[0], 2,
    'MenuFrame_Process @0x61198 starts pulse motion (action 2) on MenuFrame callback 30');

  // 2b. Visual sprite-part advance on StartMenu Cancel across edgeCell -> nextCell:
  const nextCell = (edgeCell + 1) % 16;
  ROP2_SUBTITLE_PHASE.cell = edgeCell;
  key('Enter');
  await settle();
  await pump(1); // draws edgeCell -> phase === nextCell
  assert.deepEqual(mSubBoxes(titlePaint()), startBoxesByCell[edgeCell]);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, nextCell);
  tap(190, 370);
  await settle();
  await pump(1); // Cancel callback must draw nextCell (not repeat edgeCell)
  assert.equal(titlePaint()?.kind, 'rop2-start-menu');
  assert.deepEqual(mSubBoxes(titlePaint()), startBoxesByCell[nextCell],
    `StartMenu Cancel callback draws cell ${nextCell} instead of repeating cell ${edgeCell}`);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (nextCell + 1) % 16);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});

test('P2L5-INT-01 (3/3): timerCB runs old-owner MenuFrame_Process before MenuFrame_Render head checkTouchPoint', { timeout: 120000 }, async () => {
  const host = await getSharedHost();
  const { dataset, key, pump, tap, titlePaint } = host;
  await ensureRootMenu(host);
  await host.menuTo(0);
  await pump(1);

  // Move cursor to row 2 (Help: artGroup 2 -> selectIn=8, selectedStatic=9, pulse=10).
  key('ArrowDown');
  key('ArrowDown');
  await settle();

  // Run the 21 selectIn frames (cells 0..20 -> wraps to selectedStatic,
  // countdown 0) + 29 selectedStatic frames (countdown 1..29).
  await pump(ROP2_MAIN_MENU_MOTION.selectInCells);
  assert.equal(dataset().rop2TitleSel, 'menu:2');
  await pump(ROP2_MAIN_MENU_MOTION.pulsePeriodFrames - 1);
  assert.equal(mainSpriteActions(titlePaint())[2], 9,
    'row 2 is still selectedStatic (action 9) after 29 post-selectIn frames');

  // Tap row 2 before the 30th idle callback: timerCB @0x68c80 must run
  // MenuFrame_Process @0x61198 (advancing countdown 29 -> 30 -> pulse action 10)
  // BEFORE MainFrame_Render @0x68c84 -> MenuFrame_Render @0x63fa4 opens Help.
  const helpRow = ROP2_MAIN_MENU_ROWS[2];
  tap(helpRow.origin.x, helpRow.origin.y);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitlePhase, 'help');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
  assert.equal(mainSpriteActions(titlePaint())[2], 10,
    'MenuFrame_Process @0x61198 pulsed row 2 (action 10) before MenuFrame_checkTouchPoint @0x63244 opened Help');

  key('Escape');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');
});
