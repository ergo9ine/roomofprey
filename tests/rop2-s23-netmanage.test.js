/** Surface S23 (pack 2 network / community / online): NetMenu data-management
 *  machine, layouts and the persisted SMS consent count.
 *
 *  Native rules re-derived from scratch/apk/assets/guest/libroomofprey2.arm32:
 *   - NetMenu_ChangeNetState @0x6a8f0: state 5 writes _isAskConn=1, 7 writes 0,
 *     20 writes 0, 24 writes nothing (0x6aa68/0x6aa7c/0x6aaa8/0x6aa18).
 *   - NetMenu_select @0x6ca30: 4 -> isExistKGData ? 5 : 6 (0x6ca8c-0x6ca98);
 *     5 Yes -> 7, No -> 4 (0x6caa4); 6 <=2 -> consent 20 else menu root
 *     (0x6cad4-0x6caf0); 7 Yes -> 8 + DSP_Connect, No -> 4 (0x6caf4-0x6cb24).
 *   - NetMenu_KeyPressed @0x6cc3c: states 5/7 ignore CLR (0x6cfd8); state 20
 *     -5/'5' -> Network_SMS_Con_Agree @0x6a18c -> state 24 (0x6ce2c);
 *     state 23 -5 increments _iDidAgreeSmsCnt and saves sob (0x6d118..0x6d12c,
 *     0x6ce44); state 8 returns immediately (0x6cd78).
 *   - NetMenu_Render @0x6b9e0: state 24 = popup (0,CY-0x3f,W,0x6a) + SPR_CONN
 *     at (CX,CY-0xa) with NO drawCancel (0x6bcc0-0x6bd4c); state 20/23 =
 *     drawOkCancel/drawOk frames (0,137,240,126); state 6 = drawOk with its
 *     OK row (0,137,240,126; row 289/292); state 4 = drawBox (0,160,240,80).
 *   - Network_CheckConnTime @0x6978c: elapsed > 0xEA60 (60000 ms) -> state 23;
 *     MyTimer_setFrameRateNet @0x68b58 makes the cell cadence 200 ms.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import * as NM from '../src/ui/rop2/netmanage.js';
import { describeRoP2NetManageDraw } from '../src/render/rop2/secondary.js';
import * as TITLE from '../src/render/rop2/title.js';

const { createRoP2NetManage, netManageKey, netManageTap } = NM;
const { netManageFrame } = NM;
const { ROP2_NETMANAGE_FRAME_MS, ROP2_NETMANAGE_TIMEOUT_MS } = NM;
const { describeRoP2CashOfflineDraw, ROP2_CASH_OFFLINE, cashOfflineZoneAt } = TITLE;
const describeRoP2SmsConnectingDraw = TITLE.describeRoP2SmsConnectingDraw;
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';
const cashText = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';

function memorySaves() {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const game = { itemSlots: [], collSwitch: 0 };
  const session = {
    saveGameState: () => game,
    saveItemState: () => ({ itemSlots: [...game.itemSlots], collSwitch: game.collSwitch }),
    saveProfileState: () => ({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] }),
    installRunSave: () => {},
  };
  return { store, saves: createRoP2SavesAdapter({ storage, session }) };
}

const PROFILE = Object.freeze({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] });

test('S23-01/S23-10: both SMS answers enter state 24 with the native frame and strict 60000 ms timeout', () => {
  // State 4 -> 6 (no run save) -> 20: consent opens with _isAskConn=0 (No).
  let s = createRoP2NetManage({ hasRunSave: false });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 20);
  assert.equal(s.cursor, 0, 'ChangeNetState(20) @0x6aaa8 stores 0 -> No selected');

  const no = netManageKey(s, 'OK').state;
  assert.equal(no.netState, 24, 'No still submits the refusal request (Network_SMS_Con_Agree @0x6a18c)');
  let yes = netManageKey(s, 'left').state;
  assert.equal(yes.cursor, 1);
  yes = netManageKey(yes, 'OK').state;
  assert.equal(yes.netState, 24, 'Yes submits the agreement request through the same state 24');

  const plan = describeRoP2SmsConnectingDraw({ connCell: 0 });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 137, 240, 106], 'Render state 24 @0x6bcf0: CY-0x3f, 0x6a');
  const sprite = plan.draws.find((d) => d.kind === 'sprite');
  assert.deepEqual([sprite.sprite, sprite.x, sprite.y], ['CONN', 120, 190], 'SPR_CONN at (CX, CY-0xa) @0x6bd08');
  assert.equal(plan.kind, 'rop2-net-sms-connecting');

  assert.equal(ROP2_NETMANAGE_TIMEOUT_MS, 60000);
  assert.equal(ROP2_NETMANAGE_FRAME_MS, 200);
  let t = no;
  for (let i = 0; i < 1200; i += 1) t = netManageFrame(t, 50).state;
  assert.equal(t.netState, 24, 'strict > 60000: still connecting at exactly 60000 ms');
  t = netManageFrame(t, 50).state;
  assert.equal(t.netState, 23, 'Network_CheckConnTime @0x6978c selects the failure state 23');
});

test('S23-02: save-present chain 5 -> 7 -> 8 reproduces the DSP upload softlock', () => {
  let s = createRoP2NetManage({ hasRunSave: true });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 5, "isExistKGData present -> ChangeNetState(5) @0x6ca98");
  assert.equal(s.cursor, 1, 'ChangeNetState(5) @0x6aa68 writes _isAskConn=1 -> Yes');
  assert.match(describeRoP2NetManageDraw({ netState: 5, cursor: 1, bodyText: skt(1), labels: [sys(0), sys(1)] }).draws.find((d) => d.kind === 'text').text, /^&?데이타 저장하기 기능은/);

  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 7, 'state 5 Yes -> 7 @0x6caa4');
  assert.equal(s.cursor, 0, 'ChangeNetState(7) @0x6aa7c writes 0 -> No');

  const clr7 = netManageKey(s, 'CLR');
  assert.equal(clr7.state.netState, 7, 'CLR has no arm in states 5/7 (0x6cfd8)');

  s = netManageKey(s, 'left').state;
  assert.equal(s.cursor, 1);
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 8, 'state 7 Yes -> ChangeNetState(8) + DSP_Connect @0x6cb24');

  // ORIGINAL-BUG S23-02: state 8 is a reachable softlock.
  for (const key of ['OK', 'CLR', 'left', 'right']) {
    assert.equal(netManageKey(s, key).state.netState, 8, `state 8 ignores ${key} (@0x6cd78)`);
  }
  for (const pt of [[0, 0], [120, 200], [239, 399], [120, 292]]) {
    assert.equal(netManageTap(s, pt[0], pt[1]).state.netState, 8, `state 8 ignores the point ${pt}`);
  }
  const plan8 = describeRoP2NetManageDraw({ netState: 8, cursor: 0, bodyText: skt(4), labels: [] });
  const frame8 = plan8.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame8.x, frame8.y, frame8.w, frame8.h], [0, 160, 240, 80], 'Render state 8 @0x6bf0c uses drawBox');
  assert.equal(plan8.hasCancel, false, 'state 8 does not call drawCancel (0x6be58)');
  assert.deepEqual(plan8.draws.filter((d) => d.kind === 'text').map((d) => [d.text, d.y]), [[skt(4).split(';')[0], 195], [skt(4).split(';')[1], 211]]);
});

test('S23-03: acknowledging SMS failure increments and persists sob byte 11; after three visits consent stops', () => {
  const { saves } = memorySaves();
  assert.equal(saves.readSmsAgreeCount(), 0, 'no sob -> 0');

  for (let cycle = 0; cycle < 3; cycle += 1) {
    let s = createRoP2NetManage({ hasRunSave: false, smsAgreeCount: saves.readSmsAgreeCount() });
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 6, `cycle ${cycle}: no run save -> state 6`);
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 20, `cycle ${cycle}: count ${cycle} <= 2 opens consent`);
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 24);
    for (let i = 0; i < 1201; i += 1) s = netManageFrame(s, 50).state;
    assert.equal(s.netState, 23);
    const ack = netManageKey(s, 'OK');
    assert.equal(ack.effect, 'exit-root');
    assert.equal(ack.ack, true, 'state 23 acknowledgment writes OptMenu_saveFile @0x46690');
    assert.equal(ack.state.smsAgreeCount, cycle + 1);
    assert.ok(saves.saveSmsAgreeCount(ack.state.smsAgreeCount, PROFILE));
    assert.equal(saves.readSmsAgreeCount(), cycle + 1, 'the count survives in sob byte 11');
  }

  let s = createRoP2NetManage({ hasRunSave: false, smsAgreeCount: saves.readSmsAgreeCount() });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  const stop = netManageKey(s, 'OK');
  assert.equal(stop.state.netState, 6);
  assert.equal(stop.effect, 'exit-root', 'count 3 > 2 returns to the menu (0x6cae8)');

  // OptMenu_saveFile writes the LIVE count: a later profile save (options)
  // must preserve it rather than resetting it.
  assert.ok(saves.saveProfile({ ...PROFILE }));
  assert.equal(saves.readSmsAgreeCount(), 3, 'saveProfile preserves the stored SMS byte');
});

test('S23-05/S23-06/S23-07/S23-13/S23-14: native notice frames, any-point OK and wrapped paragraphs', () => {
  const plan4 = describeRoP2NetManageDraw({ netState: 4, cursor: 0, bodyText: skt(0), labels: [] });
  const f4 = plan4.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([f4.x, f4.y, f4.w, f4.h], [0, 160, 240, 80], 'drawBox @0x6abb8: (0,CY-0x28,W,0x50)');
  assert.equal(plan4.hasCancel, true);

  const plan6 = describeRoP2NetManageDraw({ netState: 6, cursor: 0, bodyText: skt(2), labels: ['OK'] });
  const f6 = plan6.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([f6.x, f6.y, f6.w, f6.h], [0, 137, 240, 126], 'drawOk @0x6ac60: (0,CY-0x3f,W,0x7e)');
  const rect6 = plan6.draws.find((d) => d.kind === 'sel-rect');
  assert.deepEqual([rect6.x, rect6.y, rect6.w, rect6.h, rect6.selected], [120, 289, 66, 16, true], 'selected OK row @0x6acf4');
  const okLabel = plan6.draws.find((d) => d.kind === 'text' && d.text === 'OK');
  assert.equal(okLabel.y, 292);

  const plan20 = describeRoP2NetManageDraw({ netState: 20, cursor: 0, bodyText: mainm(32), labels: [sys(0), sys(1)] });
  const body20 = plan20.draws.filter((d) => d.kind === 'text' && d.x === 120 && d.y < 250);
  assert.deepEqual(body20.map((d) => d.y), [170, 186, 202, 218], 'T_MAINM[32] wraps at 200 px / 16 px pitch (HF_DrawTextAnchorH2 @0x55188)');

  // NetMenu_checkTouchPoint @0x6a368 states 4/6/23 post OK for ANY point,
  // including the drawn cancel corner (ORIGINAL-BUG S23-07).
  for (const [state, next] of [[4, 6], [6, 20]]) {
    for (const pt of [[0, 0], [120, 200], [239, 399]]) {
      const r = netManageTap({ netState: state }, pt[0], pt[1]);
      assert.equal(r.state.netState, next, `state ${state} tap ${pt} posts OK`);
    }
  }
  assert.equal(netManageTap({ netState: 23, cursor: 1, smsAgreeCount: 0 }, 239, 399).ack, true);

  // S23-13 hit boxes: NetMenu_checkTouchPoint @0x6a5a4 uses CY+0x6f=311 with
  // inclusive h=17, while drawCash paints the 17 rows at Y312..328. The
  // one-pixel strip above the buttons is interactive; Y329 is not.
  assert.deepEqual({ ...ROP2_CASH_OFFLINE.zones.yes }, { x: 50, y: 311, w: 64, h: 17 });
  assert.equal(cashOfflineZoneAt(82, 311), 'yes');
  assert.equal(cashOfflineZoneAt(82, 328), 'yes');
  assert.equal(cashOfflineZoneAt(82, 329), -1);
  const offline = describeRoP2CashOfflineDraw({ cashBuy: 0, bodyText: cashText(11), labels: [sys(0), sys(1)] });
  assert.deepEqual(offline.draws.filter((d) => d.kind === 'sel-rect').map((d) => [d.y, d.h]), [[312, 17], [312, 17]]);
});
