/** S09-37 (ORIGINAL-BUG) — the first SMS failure body inherits the pen.
 *
 *  NetMenu_drawOk @0x6acbc-0x6acf0 draws its body through H2 without calling
 *  HF_SetColor; only afterwards @0x6ad20-0x6ad24 does it set white for the
 *  OK label. NetMenu_drawOkCancel @0x6ae90-0x6af24 draws 예 then 아니오 and
 *  leaves the LAST label's pen active: grey 0x4c4c4c when 예 is selected,
 *  white when 아니오 is selected. On the ordinary 예 request failure the
 *  state-23 body is therefore grey on frame 1 and white from frame 2 (the
 *  previous frame's OK label set the pen).
 *
 *  The port reproduces this original carry-over through netManageBodyPen()
 *  (one call per rendered frame) and the painters' bodyPen. Since S23-R3-02
 *  the inherited pen is the one the last RENDERED frame left; merely moving
 *  the cursor or confirming never changes it. A fast 예 confirmation that is
 *  not painted before OK therefore leaves white, the state-20 initial
 *  아니오 frame's last label.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2NetManage, netManageKey, netManageFrame, netManageBodyPen } from '../src/ui/rop2/netmanage.js';
import { describeRoP2NetManageDraw } from '../src/render/rop2/secondary.js';

const bodyTexts = (plan) => plan.draws.filter((d) => d.kind === 'text' && d.y === 185);

function toFailure({ yes, rendered = false }) {
  let m = createRoP2NetManage({ hasRunSave: false });
  m = netManageKey(m, 'OK').state; // 4 -> 6
  m = netManageKey(m, 'OK').state; // 6 -> 20 (cursor 0 = 아니오)
  assert.equal(m.netState, 20);
  assert.equal(m.cursor, 0);
  if (yes) m = netManageKey(m, 'right').state;
  assert.equal(m.cursor, yes ? 1 : 0);
  if (rendered) netManageBodyPen(m); // NetMenu_drawOkCancel @0x6ad74 leaves the last label
  m = netManageKey(m, 'OK').state; // consent -> SMS request state 24
  assert.equal(m.netState, 24);
  m = netManageFrame(m, 60001).state; // Network_CheckConnTime -> failure notice 23
  assert.equal(m.netState, 23);
  return m;
}

test('rendered 예 selection: first body frame is grey, second white (NetMenu_drawOk 0x6acbc)', () => {
  const m = toFailure({ yes: true, rendered: true });
  assert.equal(m.pen, '#4c4c4c'); // last drawOkCancel label (아니오, unselected)
  assert.equal(netManageBodyPen(m), '#4c4c4c');
  assert.equal(netManageBodyPen(m), '#ffffff');
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('rendered 아니오 selection leaves the last label white, so the first body is already white', () => {
  const m = toFailure({ yes: false, rendered: true });
  assert.equal(m.pen ?? '#ffffff', '#ffffff'); // 아니오 selected: last label white
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('S23-R3-02: 예 confirmed before any state-20 render keeps the white pen', () => {
  // NetMenu_KeyPressed only changes state; HF_SetColor runs in Render.
  const m = toFailure({ yes: true, rendered: false });
  assert.equal(m.pen ?? '#ffffff', '#ffffff');
  assert.equal(netManageBodyPen(m), '#ffffff');
});

test('the state-23 painter uses bodyPen instead of forcing white', () => {
  const grey = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: '본문', labels: ['OK'], bodyPen: '#4c4c4c' });
  assert.equal(bodyTexts(grey)[0].color, '#4c4c4c');
  const white = describeRoP2NetManageDraw({ netState: 23, cursor: 1, bodyText: '본문', labels: ['OK'], bodyPen: '#ffffff' });
  assert.equal(bodyTexts(white)[0].color, '#ffffff');
  // The OK label always resets the pen to white (@0x6ad20).
  const ok = white.draws.find((d) => d.kind === 'text' && d.y === 292);
  assert.equal(ok.color, '#ffffff');
});
