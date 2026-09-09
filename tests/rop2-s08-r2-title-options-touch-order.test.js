/** Pack 2 S08-04 (round 2): a title Options tap paints the pre-tap row.
 *
 *  Native libroomofprey2.arm32 OptMenu_Render @0x49110: the frame draws its
 *  rows/value reads first and only its tail tests MainFrame_isTouchState and
 *  tails to OptMenu_checkTouchPoint @0x474cc (@0x49574..0x4957c). The
 *  tap-consuming Render therefore paints the selection the player tapped
 *  FROM; the new cursor appears on the following Render.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootS08Host } from './helpers/rop2-s08-boot.js';

const settle = () => new Promise((done) => setTimeout(done, 20));

const rowRects = (paint) => (paint?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

test('S08-04: title Options tap paints the current row and moves the cursor at the Render tail', { timeout: 180000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, pump, tap, overlayPaint, titlePaint } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(4);
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu');
  assert.equal(rowRects(overlayPaint())[0], '43,134:SEL');

  tap(86, 154); // row 1 zone
  await settle();
  assert.equal(dataset().rop2OptOverlay, 'open');
  assert.match(dataset().rop2SoftkeyTap ?? '', /title:touch-pending$/, 'the press only latches the point');

  await pump(1);
  assert.deepEqual(rowRects(overlayPaint()).slice(0, 2), ['43,134:SEL', '50,154:-'],
    'OptMenu_Render @0x49110 draws the current row before OptMenu_checkTouchPoint @0x474cc');

  await pump(1);
  assert.deepEqual(rowRects(overlayPaint()).slice(0, 2), ['50,134:-', '43,154:SEL'],
    'the next Render paints the new cursor');

  // Close path 1: OptMenu Cancel corner (210, 385) -> OptMenu_Render @0x49110
  // draws Options first and closes at its tail (@0x49574..0x4957c ->
  // OptMenu_checkTouchPoint @0x474cc -> MenuFrame_OnMsgOpen(0) @0x63bb0);
  // MenuFrame_Render @0x63e24 first paints on the following timerCB.
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(210, 385);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed', 'close ran at the Render tail');
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 still paints the Options screen on the cancel-tap frame');
  assert.equal(titlePaint(), null,
    'MenuFrame_OnMsgOpen @0x63bb0 does not render; MenuFrame_Render waits for the next timerCB');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'root menu first renders on the next frame');

  // Close path 2: OptMenu subtitle band (120, 114) -> GameMenu_selectSubTitle @0x45d58.
  await host.openTitleOptions();
  await pump(2);
  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(120, 114);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.equal(overlayPaint()?.kind, 'rop2-opt-menu',
    'OptMenu_Render @0x49110 paints Options before subtitle-close at the tail');
  assert.equal(titlePaint(), null);
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu');

  // Close path 3: NetManage state-23 exit-root tap -> NetMenu_Render @0x6bd50
  // draws T_MAINM[35] first and closes at @0x6bca0 -> NetMenu_checkTouchPoint
  // @0x6a368 -> MenuFrame_OnMsgOpen(1) @0x6ce44.
  await host.openTitleOptions();
  await pump(2);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // row 7 = 게임데이터관리
  key('Enter'); // open state 4
  await pump(2);
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20
  await pump(2);
  key('Enter'); // state 20 -> 24
  await pump(2);
  await host.waitFor(() => overlayPaint()?.kind === 'rop2-net-manage', 'state 23 failure notice', 320);

  delete dataset().rop2TitlePaint;
  delete dataset().rop2OptOverlayPaint;
  tap(120, 295); // state 23 OK -> exit-root
  await settle();
  await pump(1);
  assert.equal(dataset().rop2OptOverlay, 'closed');
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage',
    'NetMenu_Render @0x6bd50 paints state 23 on the exit-root tap frame');
  assert.equal(titlePaint(), null,
    'MenuFrame_Render does not run in the NetMenu exit-root tap frame');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'root menu first renders on the next frame');
  assert.equal(dataset().rop2TitleSel, 'menu:0', 'MenuFrame_OnMsgOpen(1) @0x6ce44 resets root cursor to 0');
});
