/** Pack 2 S08-03 (round 2): the restart-completed prompt latches the touch
 *  point; the game starts at that prompt's next Render tail, never at press
 *  time.
 *
 *  Native libroomofprey2.arm32:
 *   - ResReQ_OnMsgOpen @0x73000 zeroes the two state bytes and tail-calls
 *     MainFrame_ElementPointXY @0x5bec8 (@0x73064): BOTH states latch the
 *     point through MainFrame_setTouchPoint @0x5be18.
 *   - ResReQ_KeyPressed @0x752d4 state 0 예 (@0x75370..0x7537c) only runs
 *     GameData_LoadGame(0) and stores _iResReQState = 1; it installs no other
 *     point callback (MainFrame_ElementAnyPointOK @0x5b92c is never used).
 *   - ResReQ_Render @0x74a34 draws the state-1 prompt (T_MAINM[36] + OK) and
 *     only then tests MainFrame_isTouchState @0x5bf60 and tails to
 *     ResReQ_checkTouchPoint @0x72b74 (@0x74d6c..@0x74d80), whose state-1 arm
 *     posts -5 (@0x72bb0..@0x72bbc).
 *
 *  Drives the real host (?game=2 src/app.js) through its pointerdown router.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { rop2GlyphInk } from '../src/render/rop2/text.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const settle = () => new Promise((done) => setTimeout(done, 20));

const selRects = (plan) => (plan?.audit ?? [])
  .filter((d) => d.kind === 'sel-rect')
  .map((d) => `${d.x},${d.y}:${d.selected ? 'SEL' : '-'}`);

async function recordGlyphInksInBand(ctx2d, yMin, yMax, runFn) {
  const orig = ctx2d.fillRect;
  const inks = new Set();
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1 && y >= yMin && y <= yMax) inks.add(String(this.fillStyle));
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return [...inks];
}

test('S08-03: a tap on the 저장했습니다 prompt only latches and starts the run on the next Render', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump, tap, titlePaint } = host;
  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 2); // StartMenu row 2 = 다시하기 (Restart)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm', 'restart confirm');
  key('ArrowLeft'); // confirm cursor 1 (아니오) -> 0 (예)
  await pump(2);
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'resreq', 'ResReQ ask');

  // ResReQ state 0: 예 is not the cursor yet; the tap only moves it and the
  // drawing frame still paints 아니오 selected (draw-then-consume).
  tap(75, 289);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'resreq:0,1');
  assert.deepEqual(selRects(titlePaint()), ['42,289:-', '132,289:SEL'],
    'ResReQ_Render @0x74a34 draws the current choice before its tail consume');
  await pump(1);

  // Second 예: ResReQ_Render @0x74a34 still draws state 0 (with drawCancel
  // @0x74c3c and unselected 아니오 leaving HF pen #4c4c4c @0x74bfc) BEFORE its
  // tail checkTouchPoint @0x72b74 runs ResReQ_KeyPressed @0x75370..0x7537c ->
  // state 1. The NEXT Render is the first state-1 frame: no drawCancel, body
  // T_MAINM[36] drawn at y=205 BEFORE white HF_SetColor @0x74d28 so it
  // inherits grey #4c4c4c on frame 1 and turns #ffffff from frame 2.
  tap(75, 289);
  await settle();
  await pump(1);
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(selRects(titlePaint()), ['42,289:SEL', '132,289:-'],
    'the tap-consuming Render still draws the state-0 Yes/No prompt');
  assert.notEqual(titlePaint()?.cancel, null,
    'ResReQ_Render state-0 arm calls GameMenu_drawCancel @0x74c3c on the tap-consuming frame');

  const firstState1Inks = await recordGlyphInksInBand(host.canvas.context2d, 205, 217, () => pump(1));
  assert.equal(titlePaint()?.cancel, null,
    'ResReQ_Render state-1 arm (@0x74c54..0x74d68) skips GameMenu_drawCancel');
  assert.deepEqual(firstState1Inks, [rop2GlyphInk('#4c4c4c')],
    'first state-1 Render (@0x74cb4..0x74cf8) draws 저장했습니다. with the inherited grey #4c4c4c pen');

  const secondState1Inks = await recordGlyphInksInBand(host.canvas.context2d, 205, 217, () => pump(1));
  assert.deepEqual(secondState1Inks, [rop2GlyphInk('#ffffff')],
    'second state-1 Render draws 저장했습니다. with the white pen left by the previous OK label (@0x74d28)');
  assert.equal(dataset().rop2TitlePhase, 'resreq');

  // State 1: ANY tap latches (PointXY @0x73064) and starts only when the
  // prompt's next Render consumes it (@0x74d6c..@0x74d80 -> -5 @0x72bb8).
  tap(12, 12);
  await settle();
  assert.equal(dataset().rop2TitlePhase, 'resreq', 'the press must not start the game');
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.equal(dataset().rop2SoftkeyTap, '12,12:title:touch-pending');

  await pump(1);
  assert.equal(dataset().rop2SoftkeyTap, '12,12:title:confirm-yes', 'the next owner Render consumed the point');
  assert.notEqual(dataset().rop2TitlePhase, 'resreq', 'the loader handoff runs at the Render tail');
  assert.equal(dataset().rop2TitleEvent, 'resreq-start');
});
