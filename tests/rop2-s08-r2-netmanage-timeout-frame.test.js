/** Pack 2 S08-07 (round 2): the SMS connecting frame that crosses the 60 s
 *  deadline still paints the connecting picture; the failure text appears on
 *  the NEXT Render.
 *
 *  Native libroomofprey2.arm32 NetMenu_Render @0x6b9e0 state-24 arm
 *  (@0x6bcc0): it calls Network_CheckConnTime @0x6978c (@0x69808..@0x69814
 *  strict elapsed > 0xEA60 ms -> Network_Error @0x693ec -> state 23 for the
 *  SMS type), then UNCONDITIONALLY draws the (0,137,240,106) popup @0x6bd00
 *  and the current SPR_CONN cell @0x6bd40, stores return+1 @0x6bd44-0x6bd48
 *  and jumps to the common tail @0x6bd4c. The arm never re-reads the state:
 *  the state-23 text (T_MAINM[35]) is drawn by the following Render at
 *  @0x6bd50.
 *
 *  Drives the real host (?game=2 src/app.js): title Options row 7 ->
 *  NetManage 4 -> 6 -> 20 -> 24 through the production key router.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { getRoP2FrameSliceMs } from '../src/game/rop2/cadence.js';
import { rop2GlyphInk } from '../src/render/rop2/text.js';
import { netManageFrame } from '../src/ui/rop2/netmanage.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const texts = (paint) => (paint?.audit ?? []).filter((d) => d.kind === 'text').map((d) => d.text);
const settle = () => new Promise((done) => setTimeout(done, 20));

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

test('S08-07: netManageFrame keeps the connecting paint on the deadline-crossing frame', () => {
  const live = { netState: 24, cursor: 0, connCell: 2, connElapsedMs: 60000, connAccumMs: 0 };
  const r = netManageFrame(live, 200);
  assert.equal(r.failed, true);
  assert.equal(r.state.netState, 23, 'Network_CheckConnTime @0x6978c selects state 23');
  assert.deepEqual(r.state.paintConn, { cell: 2 },
    'this Render still draws the CURRENT SPR_CONN cell (@0x6bd40) — paintConn carries it to the paint');
  assert.equal(r.state.connCell, 3, 'the cell is incremented after the draw (@0x6bd44-@0x6bd48)');
});

test('S08-07: the title data-management timeout paints one more connecting frame', { timeout: 180000 }, async () => {
  // Network_CheckConnTime @0x6978c samples MC_knlCurrentTime @0x79b6c (S23-05);
  // stepMs: 200 matches the 5 fps (200 ms) MyTimer_setFrameRateNet @0x68b58 period.
  const host = await bootS08Host({ stepMs: 200 });
  const { key, pump, overlayPaint } = host;
  await host.toTitleMenu();
  await host.openTitleOptions();
  await pump(3);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // Options row 7 = 게임데이터관리
  key('Enter');
  await settle();
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'NetMenu state 4');
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20 (SMS consent)
  await pump(2);
  key('Enter'); // state 20 -> 24 (connecting, 5 fps / 200 ms)
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');

  // One admitted pump = one 200 ms net render, so the strict > 60000 test
  // (@0x69808..@0x69814) fires on the 301st state-24 render; the state-24 arm
  // still draws that render and the state-23 body first appears on the next.
  const kinds = [];
  for (let i = 0; i < 320; i += 1) {
    await pump(1);
    kinds.push(overlayPaint()?.kind);
    if (kinds.at(-1) === 'rop2-net-manage') break;
  }
  const firstManage = kinds.indexOf('rop2-net-manage');
  assert.ok(firstManage > 0, `timeout render never drawn (${kinds.at(-1)})`);
  assert.equal(kinds[firstManage - 1], 'rop2-net-sms-connecting',
    'the Render that detects the timeout (@0x6bcc0 -> @0x6bd00/@0x6bd40) still presents the connecting picture');
  assert.equal(firstManage, 299,
    'exactly one 200 ms render after the strict-60 s crossing frame');
  assert.deepEqual(texts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK'],
    'T_MAINM[35] body on the following Render (@0x6bd50)');

  // NetMenu_HideNotify @0x6aae8 -> Network_Error @0x693ec -> ChangeNetState(23)
  // + Network_Close @0x693a4: hiding during SMS connecting state 24 transitions
  // immediately without a Render, so the VERY FIRST resumed Render after
  // ShowNotify draws state-23 T_MAINM[35] (never a stale rop2-net-sms-connecting
  // frame from paintConn) and keeps the inherited #4c4c4c first-frame pen when
  // entered from 예.
  key('Enter'); // acknowledge state 23 -> back to root menu
  await host.waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu', 'closed to menu');
  await host.openTitleOptions();
  await pump(2);
  for (let i = 0; i < 7; i += 1) { key('ArrowDown'); await pump(1); } // Options row 7 = 게임데이터관리
  key('Enter'); // state 4
  await pump(2);
  key('Enter'); // state 4 -> 6
  await pump(2);
  key('Enter'); // state 6 -> 20 (cursor 0 = 아니오)
  await pump(2);
  key('ArrowRight'); // cursor 0 -> 1 (예: leaves unselected 아니오 #4c4c4c pen)
  await pump(2);
  key('Enter'); // state 20 -> 24 (connecting, 200 ms net cadence)
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');
  assert.equal(getRoP2FrameSliceMs(), 200);

  for (const fn of host.docListeners.get('pagehide') ?? []) fn({ type: 'pagehide' });
  assert.equal(host.dataset().rop2Hidden, '1');
  const sliceAfterHide = getRoP2FrameSliceMs();
  for (const fn of host.docListeners.get('pageshow') ?? []) fn({ type: 'pageshow' });
  assert.equal(host.dataset().rop2Hidden, '0');
  delete host.dataset().rop2OptOverlayPaint;

  // MainFrame_ShowNotify @0x5c048 -> MyTimer_setTimer @0x68c04 arms the first
  // resumed callback at show + 10 ms (@0x68c34..0x68c44, S13-R2-02) without an
  // immediate paint inside ShowNotify; the first admitted pump is the first
  // resumed timerCB / NetMenu_Render.
  assert.equal(overlayPaint(), null, 'ShowNotify arms the 10 ms first timer without rendering synchronously');

  // P2L9-NAT-01: First resumed host frame executes ShowNotify (same-ms sample not admitted)
  await pump(1);

  const firstResumedInks = await recordGlyphInksInBand(host.canvas.context2d, 185, 197, () => pump(1));
  assert.equal(overlayPaint()?.kind, 'rop2-net-manage',
    'first Render after ShowNotify draws state-23 text directly (@0x6bd50), never a carried connecting frame');
  assert.equal(sliceAfterHide, 50, 'NetMenu_HideNotify -> Network_Close @0x693a4 restores 50 ms menu cadence on hide');
  assert.deepEqual(texts(overlayPaint()), ['네트워크 접속에 실패하였습니다.', 'OK']);
  assert.deepEqual(firstResumedInks, [rop2GlyphInk('#4c4c4c')],
    'first resumed state-23 body frame preserves inherited grey #4c4c4c pen');

  const secondResumedInks = await recordGlyphInksInBand(host.canvas.context2d, 185, 197, () => pump(1));
  assert.deepEqual(secondResumedInks, [rop2GlyphInk('#ffffff')],
    'second resumed state-23 body frame uses white pen left by OK label');
});
