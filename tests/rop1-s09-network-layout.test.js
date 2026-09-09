import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { createBitmapFont } from '../src/render/font.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { createNativeNetworkMenu, describeControls, networkBaseYForPack } from '../src/ui/native-network-menu.js';
import { networkMenuPlan, paintNetworkPlan } from '../src/render/native-network-menu.js';

const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', import.meta.url), 'utf8')));
const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { name: 's/RCNO', parsed: { sequences: [sequence, sequence, sequence] } } };
const texts = { networkText: getNetworkText, rtcm: getRtcm };

function page(state, packId = 1, inGame = false) {
  const controller = createNativeNetworkMenu({ packId, inGame });
  for (let i = 0; i < state; i++) controller.pressKey('ok');
  // Native error page 2 is a render fixture; offline consent now enters page 3.
  return networkMenuPlan({ ...controller.state, netState: state }, sprites, texts);
}

function paintedText(plan, textId, override) {
  const draws = [];
  const ctx = { fillRect() {}, fillStyle: '#ffffff' };
  const renderer = new Renderer({ getContext: () => ctx });
  renderer.setFont({
    ...font,
    drawLine(context, text, x, y, options) {
      draws.push({ text, x, y });
      return font.drawLine(context, text, x, y, options);
    },
  });
  const ops = plan.ops.filter(op => op.textId === textId).map(op => ({ ...op, ...override }));
  paintNetworkPlan(renderer, { rcnoImages: [], rmmt: [], rmgm: [] }, { ...plan, ops });
  return draws;
}

// HF_DrawTextAnchorH2 0x48954..0x4896c and 0x48e9c..0x48ebc
// center from HF_GetWidth2(raw cursor, width cap), not the drawn row.
// HF_GetWidth2 0x470d8 starts at 1, tests full 7/11 advances, and counts
// leading spaces; drawing tests 6/10 extents and skips leading spaces.
// Coordinates below come from executing both original functions over
// the APK VFS t/_T_N entries (NetMenu_Render 0x58958, width 124).
// Approved ROP1-B343 (S23-R30-01): pack-1 page 1 serves spaced '접속 시' with a ';' break ('네트워크 접속 시' / '통화료가 부과됩니다.'); packs 2-6 keep the shipped joined rows (see below).
// Approved ROP1-B360 (S23-V02): pack-1 page 0 serves spaced '해피 엔딩을' with ';' breaks.
const expected = [
  [[69, '해피 엔딩을 달성한'], [78, '데이터만 랭킹에'], [69, '등록할 수 있습니다']],
  [[74, '네트워크 접속 시'], [63, '통화료가 부과됩니다.'], [72, '접속하시겠습니까?']],
  [[78, '네트워크 연결에'], [83, '실패했습니다.'], [61, '다시 접속하시겠습니까?']],
];
for (let state = 0; state < 3; state++) {
  test(`ranking page ${state} centers each row from its raw cursor`, () => {
    assert.deepEqual(paintedText(page(state), `net:${state}`).map(({ x, text }) => [x, text]), expected[state]);
  });
}

test('centering retains raw leading spaces on the following line', () => {
  const draws = paintedText(page(0), 'net:0', { text: '12345678901234567 89' });
  assert.deepEqual(draws.map(({ x, text }) => [x, text]), [[60, '12345678901234567'], [109, '89']]);
});

test('one-pixel drawing extent can admit a glyph excluded from centered width', () => {
  const draws = paintedText(page(0), 'net:0', { text: '12345678901234567A', width: 125 });
  assert.deepEqual(draws.map(({ x, text }) => [x, text]), [[60, '12345678901234567A']]);
});

test('packs 2 through 6 keep their existing row-based centering', () => {
  for (const id of [2, 3, 4, 5, 6]) {
    assert.deepEqual(paintedText(page(0, id), 'net:0').map(({ x }) => x), [58, 60, 98]);
  }
});

// NetMenu_Render 0x58808..0x58818 tests _bInGame, not the page state.
// Title MenuFrame_Initialize 0x52230 clears that byte. Prompt/option/
// underline offsets are +10/+77/+90 (0x58aac/0x58afc/0x58ba4).
// NetMenu_checkTouchPoint 0x58338 passes the same base+77 to
// MainFrame_checkPointSelectTwo 0x4dda0: two 55x25 zones (strict upper bounds per Approved ROP1-B136).
test('title ranking keeps the same vertical origin on all three pages', () => {
  for (const state of [0, 1, 2]) {
    assert.equal(networkBaseYForPack(state, 1), 149);
    const plan = page(state);
    const body = plan.ops.find(op => op.textId === `net:${state}`);
    assert.equal(body.y, state === 0 ? 189 : 159);
    if (state === 0) continue;
    assert.deepEqual(plan.ops.filter(op => op.textId === 'rtcm:11' || op.textId === 'rtcm:12').map(op => op.y), [226, 226]);
    assert.equal(plan.ops.find(op => op.group === 'rmgm').y, 239);
    assert.deepEqual(plan.ops.filter(op => op.op === 'touch-zone' && op.option !== undefined).map(({ x, y, w, h }) => [x, y, w, h]), [[65, 226, 55, 25], [120, 226, 55, 25]]);
  }
});

test('title ranking canvas and accessible controls hit the painted option row', () => {
  for (const state of [1, 3]) {
    for (const [x, y] of [[65, 226], [90, 238], [119, 250]]) {
      const controller = createNativeNetworkMenu();
      for (let i = 0; i < state; i++) controller.pressKey('ok');
      const controls = describeControls(controller.state);
      assert.deepEqual(controls[0].rect, state === 1 ? [65, 226, 55, 25] : [188, 368, 50, 30]);
      assert.equal(controller.touch(x, y).intent, null);
      assert.equal(controller.state.netState, 3, 'YES connects; the same option area is locked while connecting');
    }
    for (const [x, y] of [[90, 192], [90, 225], [90, 251], [90, 252], [64, 238], [175, 238], [176, 238]]) {
      const controller = createNativeNetworkMenu();
      for (let i = 0; i < state; i++) controller.pressKey('ok');
      assert.equal(controller.touch(x, y).changed, false, `${x},${y} outside title option row`);
    }
  }
});

test('in-game context selects base 115 independently of page number', () => {
  for (const state of [0, 1, 2]) assert.equal(networkBaseYForPack(state, 1, true), 115);
  for (const state of [1, 2]) {
    const plan = page(state, 1, true);
    assert.equal(plan.ops.find(op => op.textId === `net:${state}`).y, 125);
    assert.equal(plan.ops.find(op => op.group === 'rmgm').y, 205);
    if (state === 1) {
      const controller = createNativeNetworkMenu({ inGame: true }); controller.pressKey('ok');
      assert.deepEqual(describeControls(controller.state)[0].rect, [65, 192, 55, 25]);
      assert.equal(controller.touch(90, 200).intent, null);
      assert.equal(controller.state.netState, 3);
    }
  }
});
