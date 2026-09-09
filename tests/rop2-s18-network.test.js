/** Pack-2 S18-17: NetMenu connection cadence, wall timeout and hide cancel.
 *
 *  Native: Network_Connect @0x69fcc selects MyTimer_setFrameRateNet @0x68b58
 *  (5 FPS = 200 ms) and stamps the attempt start @0x6a090/@0x6a0d4; the
 *  bridge reports no radio, and _midas_funcLibConnectTimerCB @0x2cf60 only
 *  handles -10, so the attempt stays pending. Network_CheckConnTime @0x6978c
 *  errors only when elapsed > 60000 ms (0x69808-0x69814, strict BLS). The
 *  timeout invocation still paints the connecting branch; the next paints
 *  the retry. NetMenu_HideNotify @0x6aae8 errors an outstanding attempt
 *  immediately. Network_SMS_Con_Agree @0x6a18c enters state 24 (200 ms)
 *  before the SMS failure lands on 23.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_MAIN_MENU_ROWS, ROP2_NET_POPUP } from '../src/render/rop2/title.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import * as netman from '../src/ui/rop2/netmanage.js';
import * as cadence from '../src/game/rop2/cadence.js';
import { describeRoP2NetManageDraw } from '../src/render/rop2/secondary.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const payloadRec = (name) => {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), e.name);
};
const bankStubs = (name) => {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
};
const connRec = payloadRec('s/SPR_CONN');
const connBank = (() => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_CONN');
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
})();
const fakeContent = {
  textBanks: {
    't/T_MAINM': { entries: Array.from({ length: 40 }, (_, i) => (i === 23 ? '랭킹에 접속하시겠습니까?;계속하시겠습니까?' : i === 26 ? '네트워크 접속에 실패했습니다.;다시 접속하시겠습니까?' : `m${i}`)) },
    't/T_SYS': { entries: ['예', '아니오', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'OK'] },
  },
};
const assets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { CONN: connRec, TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: { CONN: connBank, TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), M_SUB: bankStubs('i/IMG_M_SUB') },
  font: null,
};
const ctx = {
  canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
  save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {},
  fillRect() {}, fillText() {}, drawImage() {},
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
  putImageData() {},
};
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });
const ZONE_CENTER = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });

function titleHarness() {
  let now = 100000;
  const cadenceCalls = [];
  const cadenceState = { set: (on) => cadence.setRoP2NetworkCadence?.(on) };
  let lastError = '';
  const adapter = createRoP2TitleAdapter({
    ctx, publish: (k, v) => { if (k === 'rop2TitleError') lastError = v; }, gameTickMs: 50, now: () => now,
    networkCadence: (on) => { cadenceCalls.push(on); cadenceState.set(on); },
    content: () => fakeContent, assets: () => assets, mapper: null,
    session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) {
    adapter.handlePointer(120, 200);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'menu');
  const openRow = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  const advance = (ms) => { now += ms; return adapter.tick(ms); };
  return { adapter, openRow, advance, cadence: cadenceCalls, now: () => now, error: () => lastError };
}

test('S18-17: ranking attempt runs 200 ms frames, strict wall 60 s, connecting draw then retry', () => {
  const h = titleHarness();
  h.openRow(3);
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  // S23-19: the NetMenu press only parks the point; the Render tail consumes
  // it (the harness paints explicitly).
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.deepEqual([h.adapter.status().phase, h.adapter.status().net.netState], ['net', 2]);
  assert.equal(h.cadence.at(-1), true, 'Network_Connect selects the 5 FPS net cadence');
  assert.equal(cadence.getRoP2FrameSliceMs(), cadence.ROP2_NET_PERIOD_MS ?? 200);

  // Draw-then-increment: this render uses cell 0, the next uses cell 1.
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 0);
  h.advance(200);
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 0, 'paintConn keeps the pre-increment cell');
  const painted = h.adapter.paint(); // consume the Render
  assert.ok(painted, `the connecting plan paints (${h.error()})`);
  assert.equal(h.adapter.plan().draws.find((d) => d.kind === 'sprite').cell, 1);
  // 300 x 200 ms = exactly 60000: still connecting (strict >), next frame errors.
  let guard = 0;
  while (h.now() - 100000 < 60000 && guard++ < 400) h.advance(200);
  const cellAtDeadline = h.adapter.status().net.connCell;
  assert.equal(h.adapter.status().net.netState, 2, 'elapsed == 60000 is still connecting');
  h.advance(200);
  assert.equal(h.adapter.status().net.netState, 1, 'the first frame past 60 s errors');
  assert.equal(h.adapter.plan().kind, 'rop2-net-connecting', 'the timeout invocation still paints the strip');
  h.adapter.paint();
  assert.equal(h.adapter.plan().kind, 'rop2-net-popup', 'the next render paints the retry popup');
  assert.equal(h.cadence.at(-1), false, 'Network_Error restores the menu cadence');

  // Retry keeps the previous sprite phase (ChangeNetState never resets +0x40).
  // S23-19: the tap parks and the Render tail performs the retry.
  assert.equal(h.adapter.handlePointer(yes.x, yes.y), 'latched');
  h.adapter.paint();
  assert.equal(h.adapter.status().net.netState, 2);
  assert.equal(h.adapter.status().net.connCell, cellAtDeadline + 1, 'the cell is retained across the retry');

  // NetMenu_HideNotify @0x6aae8 errors an outstanding attempt immediately.
  assert.equal(h.adapter.networkHide(), true);
  assert.equal(h.adapter.status().net.netState, 1);
  assert.equal(h.cadence.at(-1), false);
});

test('S18-17: SMS consent enters connecting state 24 and only errors to 23 after >60 s', () => {
  assert.equal(typeof netman.netManageConnectingTick, 'function', 'the state-24 connecting tick exists');
  let s = netman.createRoP2NetManage();
  s = netman.netManageKey(s, 'OK').state; // 4 -> 6
  s = netman.netManageKey(s, 'OK').state; // 6 -> 20
  assert.equal(s.netState, 20);
  assert.equal(s.cursor, 0, 'S23-01: consent opens on No');
  s = netman.netManageKey(s, 'OK', 1000).state;
  assert.equal(s.netState, 24, 'agree enters the connecting state');
  assert.equal(s.connStartedMs, 1000);
  assert.equal(s.connCell, 0);
  // Connecting has no cancel/key arm; the timeout frame still paints 24.
  let r = netman.netManageConnectingTick(s, 61000);
  assert.equal(r.state.netState, 24, 'elapsed == 60000 is still connecting');
  assert.deepEqual(r.state.paintConn, { cell: r.state.connCell - 1 });
  r = netman.netManageConnectingTick(s, 61001);
  assert.equal(r.state.netState, 23, 'the first render past 60 s errors');
  assert.equal(r.effect, 'net-timeout');
  const timeoutPlan = describeRoP2NetManageDraw({ netState: 24, connCell: r.state.paintConn.cell });
  assert.ok(timeoutPlan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'CONN'), 'timeout frame paints the strip');
  const nextPlan = describeRoP2NetManageDraw({ netState: r.state.netState, connCell: r.state.connCell });
  assert.equal(nextPlan.netState, 23, 'the following render paints the failure');
  // NetMenu_KeyPressed 0x6ce1c-0x6ce2c passes the selected cursor byte to
  // Network_SMS_Con_Agree; both arguments 0/1 reach Connect(0,0) and
  // ChangeNetState(24) (0x6a1f8/0x6a240 -> 0x6a230), so 아니오 also connects.
  const no = netman.netManageKey({ netState: 20, cursor: 0 }, 'OK', 1000).state;
  assert.equal(no.netState, 24, 'both consent choices enter the connecting state');
  assert.equal(no.connStartedMs, 1000);
  cadence.setRoP2NetworkCadence?.(false);
});
