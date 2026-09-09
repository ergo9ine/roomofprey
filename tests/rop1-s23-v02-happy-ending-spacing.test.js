/** Approved ROP1-B360 (S23-V02): ranking page-0 '해피 엔딩' spacing.
 *
 * NetMenu_Render 0x587e8 page 0 draws getLinkedText(5, 0) at 0x58944..0x58954
 * centred at (120, r5+0x28 = 189) with width 0x7c. The shipped t/_T_N[0]
 * (VFS record 474 entry offset 36) is '해피엔딩을 달성한 데이터만 랭킹에 등록할
 * 수 있습니다' with 해피엔딩 joined, while the game's own dialogue (map 50
 * second cycle) writes '해피 엔딩은'. Approved correction for pack 1: serve
 * '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다' (';' is the bank's
 * line break) so the page still draws three whole-word lines and no line
 * starts with punctuation. The bank snapshot stays as shipped; packs 2-6
 * keep the shipped joined text.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { networkMenuPlan, paintNetworkPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function page0Plan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  assert.equal(controller.state.netState, 0);
  return networkMenuPlan(controller.state, sprites, { networkText: getNetworkText, rtcm: getRtcm, gamePackId: packId });
}

function paintedLines(plan) {
  const draws = [];
  const renderer = {
    ctx: { save() {}, restore() {}, fillStyle: '', fillRect() {} },
    font: {},
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText(text, x, y) { draws.push([text, x, y]); },
  };
  paintNetworkPlan(renderer, assets, plan);
  return draws;
}

// Approved ROP1-B360 (S23-V02): pack-1 page 0 serves '해피 엔딩' and still
// draws three lines, none starting with punctuation.
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 draws the spaced three lines', () => {
  const plan = page0Plan(1);
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 189, 124, '#4a4c47']);
  assert.equal(message.text, '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다');
  const draws = paintedLines(plan);
  const eligibility = draws.filter(([, , y]) => y >= 189 && y <= 219);
  assert.deepEqual(eligibility, [
    ['해피 엔딩을 달성한', 69, 189],
    ['데이터만 랭킹에', 78, 204],
    ['등록할 수 있습니다', 69, 219],
  ]);
  assert.equal(eligibility.length, 3, 'drawn line count unchanged');
  assert.ok(eligibility.every(([text]) => !'.;,:!?%)'.includes(text[0])), 'no line starts with punctuation');
  // The raw bank snapshot stays as shipped (correction is pack-1 render only).
  assert.equal(getNetworkText(0), '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다');
});

// Approved ROP1-B360 (S23-V02): packs 2-6 keep the shipped joined text.
test('Approved ROP1-B360 (S23-V02): packs 2-6 keep the shipped joined text', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const plan = page0Plan(packId);
    const message = plan.ops.find((op) => op.textId === 'net:0');
    assert.equal(message.text, getNetworkText(0), `pack ${packId} keeps shipped text`);
    assert.equal(message.text, '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다');
  }
});

// Approved ROP1-B360 (S23-V02): pack-1 page 0 reads texts.networkText(0) and
// passes a non-shipped value through verbatim. The approved spaced text is a
// correction of the shipped joined string only, not a silent bypass of the
// texts.networkText(0) callback (which is also read, as [9,10,0], for packs
// 2-6).
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 passes a custom networkText(0) through', () => {
  const calls = [];
  const custom = (id) => {
    calls.push(id);
    return id === 0 ? '별도 문구' : getNetworkText(id);
  };
  const controller = createNativeNetworkMenu({ packId: 1 });
  const plan = networkMenuPlan(controller.state, sprites, { networkText: custom, rtcm: getRtcm, gamePackId: 1 });
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.equal(message.text, '별도 문구');
  assert.deepEqual(calls, [9, 10, 0]);
});

// Approved ROP1-B360 (S23-V02): the shipped value on pack 1 still serves the
// approved spaced text, with networkText(0) read as part of [9,10,0].
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 with the shipped text serves the approved text', () => {
  const calls = [];
  const shipped = (id) => {
    calls.push(id);
    return getNetworkText(id);
  };
  const controller = createNativeNetworkMenu({ packId: 1 });
  const plan = networkMenuPlan(controller.state, sprites, { networkText: shipped, rtcm: getRtcm, gamePackId: 1 });
  const message = plan.ops.find((op) => op.textId === 'net:0');
  assert.equal(message.text, '해피 엔딩을 달성한;데이터만 랭킹에;등록할 수 있습니다');
  assert.deepEqual(calls, [9, 10, 0]);
});

// Approved ROP1-B360 (S23-V02): an empty pack-1 networkText(0) must fail the
// textOp non-empty validation instead of silently succeeding with the
// correction.
test('Approved ROP1-B360 (S23-V02): pack-1 page 0 empty networkText(0) raises TypeError', () => {
  const controller = createNativeNetworkMenu({ packId: 1 });
  assert.throws(
    () => networkMenuPlan(controller.state, sprites, {
      networkText: (id) => (id === 0 ? '' : getNetworkText(id)),
      rtcm: getRtcm,
      gamePackId: 1,
    }),
    TypeError,
  );
});
