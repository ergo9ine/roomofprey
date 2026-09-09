/** Pack 2 S08-04 (round 2): NewGame_Render Yes/No resolve tap keeps its cancel
 *  corner on the tap-consuming frame and omits it only on the following
 *  delete-notice Render.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_Render @0x75650 draws the Yes/No prompt and calls
 *     GameMenu_drawCancel @0x4738c at @0x759f0 BEFORE testing
 *     MainFrame_isTouchState @0x5bf60 and calling NewGame_checkTouchPoint
 *     @0x73ce8 at @0x759f4..@0x75a00.
 *   - NewGame_selectNewGame @0x753bc sets _isFileDelete = 1 (@0x7542c) inside
 *     that tail; the delete-notice arm @0x75a0c..@0x75a88 (which branches to
 *     @0x759f4 past GameMenu_drawCancel) therefore first runs on the NEXT
 *     timerCB.
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { ROP2_CONFIRM_POPUP } from '../src/render/rop2/title.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

test('S08-04: NewGame confirm 예 resolve tap paints drawCancel on the Yes/No frame and drops it on the delete notice', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump, tap, titlePaint } = host;
  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 0); // StartMenu row 0 = 새게임 (New Game)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm' && titlePaint()?.kind === 'rop2-confirm', 'NewGame confirm');

  const yesX = ROP2_CONFIRM_POPUP.rows.entry0x + 8;
  const yesY = ROP2_CONFIRM_POPUP.rows.y + 4;

  // Default cursor is 1 (아니오). First 예 tap moves cursor 1 -> 0 at the tail;
  // the tap-consuming frame still paints 아니오 selected with drawCancel.
  tap(yesX, yesY);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  assert.equal(selRects(titlePaint()).length, 2);
  assert.notEqual(titlePaint()?.cancel, null);
  await pump(1);

  // Second 예 tap resolves NewGame -> deleteNotice at the Render tail: THIS
  // frame still paints the two-button Yes/No prompt AND GameMenu_drawCancel
  // (@0x759f0); the single-OK delete notice without cancel first paints next.
  tap(yesX, yesY);
  await settle();
  await pump(1);
  assert.equal(selRects(titlePaint()).length, 2,
    'NewGame_Render @0x75650 draws the two-button Yes/No arm before NewGame_checkTouchPoint @0x73ce8');
  assert.notEqual(titlePaint()?.cancel, null,
    'NewGame_Render Yes/No arm calls GameMenu_drawCancel @0x759f0 on the tap-consuming frame');

  await pump(1);
  assert.equal(selRects(titlePaint()).length, 1,
    'the following Render draws the single-OK delete-notice arm (@0x75a0c..@0x75a88)');
  assert.equal(titlePaint()?.cancel, null,
    'NewGame_Render delete-notice arm rejoins at @0x759f4 past GameMenu_drawCancel');
});
