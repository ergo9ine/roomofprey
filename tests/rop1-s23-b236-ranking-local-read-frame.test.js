/** Approved ROP1-B236 (S23-01): the once-per-process local rank read frame.
 *
 * NetMenu_OnMsgOpen 0x586f8/0x5872c..0x58748 selects page 5 while the shipped
 * _isMustRankRead byte (0x77ef0) is 1; the first NetMenu_Render 0x587e8
 * dispatches page 5 to 0x58bb8, calls Network_RankMenuEnter 0x573a8 ->
 * Network_ReadMyRank 0x572c8 (local "rf" file only) which selects page 0,
 * then falls through 0x58bf4..0x58e18 and paints t/_T_N[5] "접속중" at
 * (120,180) plus the eight connection-bar pieces at y=203. The APK never
 * reads t/_T_N[8] (raw VFS bank id 8 is "데이터 읽는 중").
 *
 * Approved correction: that one local-read frame keeps its page-5 timing and
 * draws the shipped t/_T_N[8] label at the same (120,180) with no connection
 * bar. Page 0 (next Render), the second open and the real connecting page 3
 * are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeNetworkMenu, describeControls } from '../src/ui/native-network-menu.js';
import { networkMenuPlan, paintNetworkPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { name: 's/RCNO', parsed: { sequences: [sequence, sequence, sequence] } } };
const texts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function plan(controller) {
  return networkMenuPlan(controller.paintState ?? controller.state, sprites, texts);
}

function paint(planToPaint) {
  const draws = [];
  const fills = [];
  const ctx = {
    save() {}, restore() {}, fillStyle: '',
    fillRect(...args) { fills.push([...args, this.fillStyle]); },
  };
  const status = paintNetworkPlan({
    ctx,
    font: {},
    clear: () => assert.fail('NetMenu_Render 0x587e8 keeps the frozen menu frame'),
    drawSpriteParts() { draws.push(['sprite']); },
    drawAnchored() { draws.push(['icon']); },
    drawRunText(text, x, y, color, align) { draws.push(['text', text, x, y, color, align]); },
  }, assets, planToPaint);
  return { status, draws, fills };
}

const singleReadFrameTexts = (planToPaint) => planToPaint.ops
  .filter((op) => op.op === 'text')
  .map(({ textId, text, x, y, width, color }) => ({ textId, text, x, y, width, color }));

// NetMenu_Render 0x58bf4..0x58c58: HF_SetColor(74,76,71), getLinkedText(5,5),
// HF_DrawTextAnchorH2(120,180,124,anchor 1), then eight DM_FillRectRGB pieces.
test('Approved ROP1-B236 (S23-01): the first open paints the local-read label without the connection bar', () => {
  let reads = 0;
  const controller = createNativeNetworkMenu({
    packId: 1,
    deferTouch: true,
    clearTime: null,
    readLocalRank: () => { reads += 1; return null; },
  });
  assert.equal(controller.state.netState, 5, 'NetMenu_OnMsgOpen 0x5872c..0x58748 keeps the page-5 local read');
  assert.deepEqual(describeControls(controller.state), []);

  const first = plan(controller);
  assert.equal(first.netState, 5);
  assert.deepEqual(singleReadFrameTexts(first), [{
    textId: 'net:8',
    text: getNetworkText(8),
    x: 120,
    y: 180,
    width: 124,
    color: '#4a4c47',
  }]);
  assert.equal(getNetworkText(8), '데이터 읽는 중', 'raw shipped t/_T_N id 8');
  assert.deepEqual(first.ops.filter((op) => op.op === 'fill-rect'), [],
    'the local read never paints the connection progress bar');

  const painted = paint(first);
  assert.equal(painted.status, 'painted');
  assert.deepEqual(painted.fills, []);
  const textDraws = painted.draws.filter((draw) => draw[0] === 'text');
  assert.equal(textDraws.length, 1);
  assert.deepEqual(textDraws[0].slice(1), ['데이터 읽는 중', 80, 180, '#4a4c47', 'left']);

  // NetMenu_Render 0x5935c/0x59364: the same Render reads the local rf file,
  // selects page 0 and keeps the loading plan visible until the next paint.
  const after = controller.commitPaint(first);
  assert.equal(after.netState, 0);
  assert.equal(reads, 1, 'the local rank file is read once per process');
});

// NetMenu_Render 0x58860 jump-table index 0 -> 0x58898: page 0 draws the
// eligibility text, the %s:%s best-record line and 확인; no bar.
const PAGE0 = [
  { textId: 'net:best-record', text: '최고기록:NOT CLEAR', x: 120, y: 159, width: 124 },
  { textId: 'net:recent-record', text: '최근기록:NOT CLEAR', x: 120, y: 241, width: 224 },
  // Approved ROP1-B360 (S23-V02): pack-1 page 0 serves spaced '해피 엔딩을' with ';' breaks.
  { textId: 'net:0', text: '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다', x: 120, y: 189, width: 124 },
  { textId: 'rtcm:13', text: '확인', x: 120, y: 261, width: 124 },
];

test('Approved ROP1-B236 (S23-01): the following page 0 and the second open are unchanged', () => {
  const first = createNativeNetworkMenu({
    packId: 1, deferTouch: true, readLocalRank: () => null, readRecentClearTime: () => null,
  });
  first.commitPaint(plan(first));
  const page0 = plan(first);
  assert.equal(page0.netState, 0);
  assert.deepEqual(singleReadFrameTexts(page0).map(({ color, ...op }) => op), PAGE0);
  assert.deepEqual(page0.ops.filter((op) => op.op === 'fill-rect'), []);
  assert.ok(page0.ops.some((op) => op.action === 'ok-any-point'));

  // Later opens: NetMenu_OnMsgOpen 0x5872c..0x58748 leaves page 0 because the
  // once-per-process _isMustRankRead byte is cleared.
  const second = createNativeNetworkMenu({
    packId: 1, deferTouch: true, readLocalRank: null, readRecentClearTime: () => null,
  });
  assert.equal(second.state.netState, 0);
  const reopen = plan(second);
  assert.equal(reopen.netState, 0);
  assert.deepEqual(reopen.ops, page0.ops);
});

// NetMenu_Render 0x58860 jump-table index 3 -> 0x58bb8. Real connecting keeps
// t/_T_N[5] at (120,180) and the eight bar pieces at y=203 (red width
// 2 on the first connecting Render, 0x58c18..0x58c38). Approved ROP1-B344
// (S23-V01) serves spaced '접속 중' instead of shipped '접속중'.
test('Approved ROP1-B236 (S23-01): the real connecting page 3 keeps the bar (Approved ROP1-B344 serves 접속 중)', () => {
  const controller = createNativeNetworkMenu({ packId: 1 });
  controller.pressKey('ok');
  const yes = controller.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  const connecting = plan(controller);
  assert.equal(connecting.netState, 3);
  assert.deepEqual(singleReadFrameTexts(connecting).map(({ textId, text, x, y }) => [textId, text, x, y]),
    [['net:5', '접속 중', 120, 180]]);
  assert.deepEqual(connecting.ops.filter((op) => op.op === 'fill-rect').map(({ x, y, w, h, color }) => [x, y, w, h, color]), [
    [64, 203, 1, 3, 'rgb(211,182,72)'], [65, 203, 1, 3, 'rgb(207,105,91)'],
    [66, 203, 1, 3, 'rgb(204,83,68)'], [67, 203, 100, 3, 'rgb(134,134,134)'],
    [67, 203, 2, 3, 'rgb(191,49,36)'], [167, 203, 1, 3, 'rgb(150,148,143)'],
    [168, 203, 1, 3, 'rgb(176,184,186)'], [169, 203, 1, 3, 'rgb(204,204,207)'],
  ]);
});
