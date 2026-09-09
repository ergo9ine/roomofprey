/** Approved ROP1-B344 (S23-V01): ranking connecting spacing.
 *
 * NetMenu_Render 0x587e8 page 3 (jump 0x58bb8 -> getLinkedText(5,5) at
 * 0x58c48..0x58c58 -> HF_DrawTextAnchorH2 0x58c98 at y = base+0x1f = 180,
 * width 124) draws t/_T_N[5] entry 5 '접속중' (CP949 c1a2bcd3c1df, no
 * 0x20 before 중, while entry 8 '데이터 읽는 중' is spaced) above the
 * connection bar. Approved correction for pack 1: serve '접속 중' at the
 * same (120,180) width 124. Packs 2-6 keep the shipped text; the page-5
 * path already uses entry 8 per Approved ROP1-B236 and is unchanged.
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

function connectingPlan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  controller.pressKey('ok');
  const yes = controller.pressKey('ok');
  assert.equal(yes.next.netState, 3);
  return { controller, plan: networkMenuPlan(yes.next, sprites, { networkText: getNetworkText, rtcm: getRtcm, gamePackId: packId }) };
}

function paintedTexts(plan) {
  const draws = [];
  const ctx = { save() {}, restore() {}, fillStyle: '', fillRect() {} };
  const renderer = {
    ctx,
    font: {},
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText(text, x, y) { draws.push([text, x, y]); },
  };
  paintNetworkPlan(renderer, assets, plan);
  return draws;
}

// Approved ROP1-B344 (S23-V01): the connecting page draws '접속 중'.
test('Approved ROP1-B344 (S23-V01): pack-1 connecting draws spaced 접속 중', () => {
  const { plan } = connectingPlan(1);
  const message = plan.ops.find((op) => op.textId === 'net:5');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 180, 124, '#4a4c47']);
  assert.equal(message.text, '접속 중');
  assert.deepEqual(paintedTexts(plan), [['접속 중', 100, 180]]);
  // Raw bank entry is still the shipped joined text (correction is pack-1 render only).
  assert.equal(getNetworkText(5), '접속중');
});
