/** Approved ROP1-B343 (S23-R30-01): ranking consent prompt spacing.
 *
 * NetMenu_Render 0x587e8 pages 1/2 (0x58a74..0x58aa4 -> getLinkedText(5,1)
 * -> HF_DrawTextAnchorH2 at (120,159) width 124) draws t/_T_N[1] entry 1
 * '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?' with no space
 * before 시 (VFS record 474 payload 3802006 entry offset 89). The same
 * bank spaces entry 8 '데이터 읽는 중'. Approved correction for pack 1:
 * serve '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?' (';' is
 * the bank's line break) so the H2 wrap draws '네트워크 접속 시' /
 * '통화료가 부과됩니다.' / '접속하시겠습니까?' (three lines, no split of
 * '통화료', no line starts with punctuation). Packs 2-6 keep the shipped
 * joined text.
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
const texts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };
const assets = { rcnoImages: [{}], rmmt: Array(10).fill({}), rmgm: Array(10).fill({}) };

function consentPlan(packId = 1) {
  const controller = createNativeNetworkMenu({ packId });
  const next = controller.pressKey('ok').next;
  assert.equal(next.netState, 1);
  return { controller, plan: networkMenuPlan(next, sprites, { ...texts, gamePackId: packId }) };
}

function paintedMessageLines(plan) {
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
  // First plan op is the consent message; its draws are the first rows until rtcm labels.
  return draws;
}

// Approved ROP1-B343 (S23-R30-01): the consent page draws exactly the three corrected lines.
test('Approved ROP1-B343 (S23-R30-01): pack-1 consent draws the spaced three lines', () => {
  const { plan } = consentPlan(1);
  const message = plan.ops.find((op) => op.textId === 'net:1');
  assert.deepEqual([message.x, message.y, message.width, message.color], [120, 159, 124, '#4a4c47']);
  assert.equal(message.text, '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?');
  const draws = paintedMessageLines(plan);
  const messageDraws = draws.filter(([, , y]) => y === 159 || y === 174 || y === 189);
  assert.deepEqual(messageDraws, [
    ['네트워크 접속 시', 74, 159],
    ['통화료가 부과됩니다.', 63, 174],
    ['접속하시겠습니까?', 72, 189],
  ]);
  // The raw bank entry is still the shipped joined text (correction is pack-1 render only).
  assert.equal(getNetworkText(1), '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?');
});

// Approved ROP1-B343 (S23-R30-01): packs 2-6 keep the shipped joined text.
test('Approved ROP1-B343 (S23-R30-01): packs 2-6 keep the shipped joined consent text', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { plan } = consentPlan(packId);
    const message = plan.ops.find((op) => op.textId === 'net:1');
    assert.equal(message.text, getNetworkText(1), `pack ${packId} keeps shipped text`);
    assert.equal(message.text, '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?');
  }
});
