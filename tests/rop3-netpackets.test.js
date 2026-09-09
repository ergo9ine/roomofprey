/** GAME-PACK 3 (RoP3) server-packet layer proofs (node only) — PB-N3.
 *
 *  Every expectation is derived from guest3.arm32 (= v6 APK
 *  assets/guest/libroomofprey3.arm32): the packet bodies were re-read
 *  this batch and then EXECUTED under Unicorn (Guest3 harness) with the
 *  socket/sprintf layer stubbed — the frames, grant vectors, survey
 *  answers and DSP maps asserted here are the guest's own outputs.
 *  The offline-service expectations encode user decision D1 (local
 *  success semantics; ranking boards show only locally played records).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRoP3NetGlobals, rop3NetInitGlobal, rop3SetServerType, rop3SetRankType,
  rop3SetMyData, rop3SendRank, rop3SendCommon, rop3CommonWriteOutcome,
  rop3Atoi, rop3JavaByteToInt32, rop3RankOnReceive, rop3CommonOnReceive,
  rop3NetLibCB, rop3SurveyAnswerFor, rop3SetOpenSurvey, rop3ApplyCashSwitch,
  rop3BuyComp, rop3MtxResult, rop3DspResult, rop3DspLibCB, rop3InsertItem,
  rop3EncryptRankParam, rop3DecodeRank,
  ROP3_CASH_PRICE, ROP3_RANK_FRAME_BYTES, ROP3_COMMON_FRAME_BYTES,
} from '../src/render/rop3/netpackets.js';
import {
  createRoP3OfflineService, createRoP3RankingStore, ROP3_OFFLINE_POLICY,
} from '../src/ui/rop3/offline-service.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { createRoP3NetAdapter } from '../src/ui/rop3/index.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

function globalsWith(over = {}) {
  const g = createRoP3NetGlobals();
  rop3NetInitGlobal(g);
  Object.assign(g, over);
  return g;
}

function be32(v) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setInt32(0, v, false);
  return b;
}

function surveyPacket(a, b) {
  const pkt = new Uint8Array(9);
  pkt.set(be32(a), 1);
  pkt.set(be32(b), 5);
  return pkt;
}

/* ------------------------------- senders -------------------------------- */

test('sendRank frames: RANKING line per rankType, full 0x200 write (native probe)', () => {
  assert.deepEqual([...ROP3_CASH_PRICE], [500, 500, 500, 700, 1200]);
  const g = globalsWith();
  const live = {
    playTimeMs: 123456, rankTimer: 600, percent: 45, clearCnt: 3, phone: '0101234',
  };
  rop3SetRankType(g, 0);
  rop3SetMyData(g, live);
  for (let i = 0; i < 10; i += 1) g.svAnswers[i] = i + 1;
  const r0 = rop3SendRank(g);
  // Guest-executed frames (nENCRYPTER key '1234'; plaintext param is
  // '/skt/wipi/359999|45|3|600|1|2|3|4|5|6|7|8|9|10', min = phone).
  assert.equal(r0.text, 'RANKING gameid=pr3&action=S|R|B1/3&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=pt&min=0101234\n');
  assert.equal(r0.frame.length, ROP3_RANK_FRAME_BYTES);
  assert.equal(r0.frame[r0.text.length], 0);
  assert.deepEqual(r0.calls.map((c) => c[0]), ['MX_netSocketWrite']);
  assert.equal(r0.calls[0][2], 0x200);
  assert.equal(r0.calls[0][3], 1);
  rop3SetRankType(g, 1);
  rop3SetMyData(g, live);
  // _iClearCnt=3 -> playTime 359999 for EVERY rankType (gate is s8(_iClearCnt)==1
  // @0x7fbac, not rankType): the rt plaintext equals the pt one.
  assert.equal(
    rop3SendRank(g).text,
    'RANKING gameid=pr3&action=S|R|B1/3&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=rt&min=0101234\n',
  );
  rop3SetRankType(g, 2);
  rop3SetMyData(g, live);
  assert.equal(
    rop3SendRank(g).text,
    'RANKING gameid=pr3&action=S&param=1D405F451D445D415B1C07040B0A0D084E07014D014F0201024F054D004F074D064F014D044F034D0A4F0D4D030313&alias=survey&min=0101234\n',
  );
  rop3SetRankType(g, -1);
  assert.throws(() => rop3SendRank(g), RangeError);
});

test('setMyData @0x7fb98: _cRankData[0] writes, clearCnt==1 playTime gate, connType==8 survey tail', () => {
  const g = globalsWith();
  rop3SetRankType(g, 0);
  rop3SetMyData(g, { playTimeMs: 999000, rankTimer: 42, percent: 7, clearCnt: 2 });
  assert.equal(g.records[0].playTime, 359999); // 0x57e3f literal (clearCnt != 1)
  assert.equal(g.records[0].timer, 42);
  assert.equal(g.records[0].percent, 7);
  assert.equal(g.records[0].clearCnt, 2);
  assert.equal(g.myData.playTime, 359999);
  assert.equal(g.myData.rankTimer, 42);
  assert.equal(g.myData.percent, 7);
  rop3SetRankType(g, 1);
  rop3SetMyData(g, { playTimeMs: 123999, rankTimer: 42, percent: 7, clearCnt: 1 });
  assert.equal(g.records[0].playTime, 123); // trunc(ms/1000), whatever the rankType
  assert.equal(g.myData.playTime, 123);
  // the survey tail is gated on s8(_iConnType)==8 (@0x7fbec), NOT clearCnt
  const g2 = globalsWith();
  const noTail = rop3SetMyData(g2, {
    playTimeMs: 0, percent: 0, clearCnt: 8, surveyQIdx: 3, selectAnswer0: 2, selectAnswer1: 4,
  });
  assert.equal(noTail.svWrites.length, 0, 'clearCnt 8 alone -> no write');
  assert.equal(noTail.saveCash, false);
  const tail = rop3SetMyData(g2, {
    playTimeMs: 0, percent: 0, clearCnt: 8, connType: 8, surveyQIdx: 3, selectAnswer0: 2, selectAnswer1: 4,
  });
  assert.equal(g2.svAnswers[3], 2);
  assert.equal(g2.svAnswers[4], 4);
  assert.equal(tail.saveCash, true);
});

test('sendCommonServer frames: survey date, SMS agree, zero frame; write gate', () => {
  const g = globalsWith();
  rop3SetServerType(g, 5);
  const date = rop3SendCommon(g, {});
  assert.equal(date.text, 'GET_SERVER_DATE');
  assert.equal(date.frame.length, ROP3_COMMON_FRAME_BYTES);
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(
    rop3SendCommon(g, { phone: '0101234', model: 'LOCALMODEL' }).text,
    'SMSAGREE 0101234 G1000142 Y LOCALMODEL',
  );
  g.smsAccept = 0;
  assert.equal(
    rop3SendCommon(g, { phone: '', model: 'M' }).text,
    'SMSAGREE  G1000142 N M',
  );
  rop3SetServerType(g, 1);
  const zero = rop3SendCommon(g, {});
  assert.equal(zero.text, '');
  assert.ok(zero.frame.every((b) => b === 0));
  // NET_write gate @0x7f8d0: -0x13 or >0 ok, else Error (23 for type 4).
  rop3SetServerType(g, 0);
  assert.equal(rop3CommonWriteOutcome(g, -0x13).kind, 'sent');
  assert.equal(rop3CommonWriteOutcome(g, 3).kind, 'sent');
  assert.equal(rop3CommonWriteOutcome(g, 0).to, 2);
  rop3SetServerType(g, 4);
  assert.equal(rop3CommonWriteOutcome(g, -7).to, 23);
});

test('leaf parsers: ATOI digit run and big-endian JavaByteToInt32', () => {
  // Guest-executed ATOI @0x7ed28 vectors (no sign, u32 wrap).
  assert.equal(rop3Atoi('77:88'), 77);
  assert.equal(rop3Atoi('x9'), 0);
  assert.equal(rop3Atoi(''), 0);
  assert.equal(rop3Atoi('-5'), 0);
  assert.equal(rop3Atoi('-9'), 0);
  assert.equal(rop3Atoi('12a3'), 12);
  assert.equal(rop3Atoi('4294967296'), 0);
  assert.equal(rop3Atoi('2147483648'), -2147483648);
  assert.equal(rop3Atoi('9999999999'), 1410065407);
  assert.equal(rop3JavaByteToInt32(new Uint8Array([0, 0, 0x07, 0xda]), 0), 2010);
  assert.equal(rop3JavaByteToInt32(new Uint8Array([0xff, 0, 0, 0]), 0), -16777216);
});

test('rank param encryption: nENCRYPTER_Encrypt2 vectors (key 1234)', () => {
  assert.equal(rop3EncryptRankParam(''), '00');
  assert.equal(rop3EncryptRankParam('A'), '7332');
  assert.equal(rop3EncryptRankParam('/skt/wipi/1'), '1D405F451D445D415B1C052D');
  assert.equal(rop3EncryptRankParam('hello world'), '5A56585D5D13435E405F502D');
});

/* ------------------------------ receiving ------------------------------- */

test('Rank_onReceiveData: magic, rankType+3 state, survey state 8 (native probe)', () => {
  const payload = new TextEncoder().encode('S\x00\x001:2:3:4:5:66:77:88:99\n');
  const g = globalsWith();
  rop3SetRankType(g, 0);
  const r = rop3RankOnReceive(g, payload);
  assert.equal(r.to, 3);
  assert.equal(r.ret, 1);
  assert.equal(g.records[0].rankNum, 77); // token after the counter==5 colon
  rop3SetRankType(g, 1);
  assert.equal(rop3RankOnReceive(g, payload).to, 4);
  const g2 = globalsWith();
  rop3SetRankType(g2, 2);
  const r2 = rop3RankOnReceive(g2, payload);
  assert.equal(r2.to, 8);
  assert.equal(g2.records[0].rankNum, 0); // no decoding for rankType 2
  const bad = rop3RankOnReceive(g2, new TextEncoder().encode('X\x00\x00abc'));
  assert.equal(bad.kind, 'error');
  assert.equal(bad.to, 2);
  assert.equal(bad.ret, 0);
});

test('decoding: counter-6 count byte and the record list (guest-executed)', () => {
  const enc = (s) => new TextEncoder().encode(s);
  // rankType 0, one list row (native probe vector).
  const g = globalsWith();
  rop3SetRankType(g, 0);
  rop3DecodeRank(g, enc('S:a:b:c:d:e:77\n:12\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.equal(g.rankCount, 1); // ONE byte after the counter-6 colon
  assert.deepEqual(g.records[0], { rankNum: 77, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 });
  assert.deepEqual(g.records[1], { rankNum: 111, playTime: 222, percent: 33, clearCnt: 44, phone: '5678', timer: 0 });
  assert.deepEqual(g.records[2], { rankNum: 0, playTime: 0, percent: 0, clearCnt: 0, phone: '', timer: 0 });
  // rankType 1: the third token is the rank timer instead.
  const g1 = globalsWith();
  rop3SetRankType(g1, 1);
  rop3DecodeRank(g1, enc('S:a:b:c:d:e:77\n:12\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.deepEqual(g1.records[1], { rankNum: 111, playTime: 0, percent: 0, clearCnt: 0, phone: '5678', timer: 222 });
  // Two rows, rankType 0 (native probe vector).
  const g2 = globalsWith();
  rop3SetRankType(g2, 0);
  rop3DecodeRank(g2, enc('S:a:b:c:d:e:55\n:22\n:x:111\n01012345678\n222\n33\n44\n555\n01099998888\n666\n77\n88\n'));
  assert.equal(g2.rankCount, 2);
  assert.deepEqual(g2.records[1], { rankNum: 111, playTime: 222, percent: 33, clearCnt: 44, phone: '5678', timer: 0 });
  assert.deepEqual(g2.records[2], { rankNum: 555, playTime: 666, percent: 77, clearCnt: 88, phone: '8888', timer: 0 });
  // Count 0: no list rows at all.
  const g3 = globalsWith();
  rop3SetRankType(g3, 0);
  rop3DecodeRank(g3, enc('S:a:b:c:d:e:55\n:02\n:x:111\n01012345678\n222\n33\n44\n'));
  assert.equal(g3.rankCount, 0);
  assert.equal(g3.records[1].rankNum, 0);
});

test('Common_onReceiveData type 1: buyComp grant on byte<=1, Error above (native probe)', () => {
  const g = globalsWith();
  rop3SetServerType(g, 1);
  g.selIdx = 2;
  const ok = rop3CommonOnReceive(g, new Uint8Array([0]));
  assert.equal(ok.to, 12);
  assert.deepEqual(g.cash, [0, 0, 1, 2, 2]);
  assert.deepEqual(g.collItem, [0, 1, 0, 0]);
  assert.deepEqual([...ok.popups], [0xa7]);
  assert.deepEqual(ok.calls.map((c) => c[0]), [
    'GameData_setCashSwitch', 'GameData_saveType', 'NetMenu_changeNetState', 'Network_Close',
  ]);
  const g2 = globalsWith();
  rop3SetServerType(g2, 1);
  assert.equal(rop3CommonOnReceive(g2, new Uint8Array([1])).to, 12);
  const err = rop3CommonOnReceive(g2, new Uint8Array([2]));
  assert.equal(err.kind, 'error');
  assert.equal(err.to, 2);
  assert.equal(rop3CommonOnReceive(g2, new Uint8Array([0x80])).kind, 'error');
});

test('Common_onReceiveData type 4/5: SMS 21/22, survey open + state 5', () => {
  const g = globalsWith();
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([2])).to, 21);
  g.smsAccept = 0;
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([3])).to, 22);
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([4])).to, 23); // SMS Error state
  rop3SetServerType(g, 5);
  const s = rop3CommonOnReceive(g, surveyPacket(2010, 7));
  assert.equal(s.to, 5);
  assert.equal(s.answer, 0);
  assert.equal(g.surveyAnswer, 0);
  rop3SetServerType(g, 0);
  assert.equal(rop3CommonOnReceive(g, new Uint8Array([0])).kind, 'ignored');
});

test('setOpenSurvey answer matrix (NetMenu_setOpenSurvey @0x82308)', () => {
  const cases = [
    [2010, 5, 5], [2010, 6, 0], [2010, 9, 0], [2010, 10, 1], [2010, 12, 1], [2010, 13, 5],
    [2011, 0, 5], [2011, 1, 2], [2011, 3, 2], [2011, 4, 3], [2011, 6, 3],
    [2011, 7, 4], [2011, 9, 4], [2011, 10, 5], [2012, 7, 5], [0, 0, 5],
  ];
  for (const [a, b, want] of cases) assert.equal(rop3SurveyAnswerFor(a, b), want, `${a}/${b}`);
  const g = globalsWith();
  rop3SetOpenSurvey(g, 2011, 8);
  assert.equal(g.surveyAnswer, 4);
  assert.equal(g.surveyA, 2011);
});

test('netLibCB dispatch: event1 send split, receive routing, persistence', () => {
  const g = globalsWith();
  rop3SetServerType(g, 0);
  rop3SetRankType(g, 0);
  assert.equal(rop3NetLibCB(g, 1, 0, null).kind, 'rank-frame');
  rop3SetServerType(g, 5);
  assert.equal(rop3NetLibCB(g, 1, 0, null).text, 'GET_SERVER_DATE');
  assert.equal(rop3NetLibCB(g, 1, 4, null).kind, 'error'); // r1!=0 -> Error
  assert.equal(rop3NetLibCB(g, 0x0a, 0, null).kind, 'error'); // len<=0
  assert.equal(rop3NetLibCB(g, 7, 0, null).kind, 'ignored');
  // Event 1 stores 1 in the conn byte (@0x7fad0); Close stores 0.
  assert.equal(g.connFlag, 1);
  // Rank receive closes afterwards; purchase receive (type 1) persists.
  rop3SetServerType(g, 0);
  rop3SetRankType(g, 0);
  const rank = rop3NetLibCB(g, 0x0a, 4, new TextEncoder().encode('S\x00\x00x'));
  assert.equal(rank.to, 3);
  assert.equal(rank.tailClose, true);
  assert.equal(g.connFlag, 0);
  const g2 = globalsWith();
  rop3SetServerType(g2, 1);
  g2.selIdx = 0;
  const buy = rop3NetLibCB(g2, 0x0a, 1, new Uint8Array([0]));
  assert.equal(buy.to, 12);
  // tailClose is only the netLibCB packet tail: buyComp's own
  // Network_Close still runs (and is in the call trace).
  assert.equal(buy.tailClose, false);
  assert.ok(buy.calls.some((c) => c[0] === 'Network_Close'));
  assert.deepEqual(g2.cash, [1, 0, 0, 0, 2]);
});

/* --------------------------- purchase chain ----------------------------- */

test('setCashSwitch(sel,1) probe vectors and the coll-item tail', () => {
  const want = [
    [1, 0, 0, 0, 2], [0, 1, 0, 2, 2], [0, 0, 1, 2, 2], [0, 1, 1, 1, 2], [1, 1, 1, 1, 1],
  ];
  for (let sel = 0; sel < 5; sel += 1) {
    const g = globalsWith();
    rop3ApplyCashSwitch(g, sel, 1);
    assert.deepEqual(g.cash, want[sel], `sel=${sel}`);
  }
  const g = globalsWith();
  g.collItem[0] = 1; // already granted: no second popup
  const r = rop3ApplyCashSwitch(g, 3, 1);
  assert.deepEqual([...r.popups], [0xa7]);
  const out = globalsWith();
  rop3ApplyCashSwitch(out, 5, 1);
  rop3ApplyCashSwitch(out, -1, 1);
  assert.deepEqual(out.cash, [0, 0, 0, 0, 0]); // out of range: no grant
  const v2 = globalsWith();
  rop3ApplyCashSwitch(v2, 1, 2);
  assert.deepEqual(v2.cash, [0, 2, 0, 2, 2]); // collection-reward arm
});

test('MTX_Result_CB: -9/0 complete via saveType(1)+state12, others Error (native probe)', () => {
  for (const code of [-9, 0]) {
    const g = globalsWith();
    const r = rop3MtxResult(g, code, 0);
    assert.equal(r.to, 12);
    assert.deepEqual(g.cash, [1, 0, 0, 0, 2]);
    assert.ok(r.calls.some((c) => c[0] === 'GameData_saveType' && c[1] === 1));
  }
  for (const code of [1, -1, 9]) {
    const g = globalsWith();
    const r = rop3MtxResult(g, code, 0);
    assert.equal(r.kind, 'error');
    assert.deepEqual(g.cash, [0, 0, 0, 0, 0]);
    assert.ok(!r.calls.some((c) => c[0] === 'GameData_saveType'));
  }
  const g = globalsWith();
  assert.equal(rop3BuyComp(g, 4).to, 12);
  assert.deepEqual(g.cash, [1, 1, 1, 1, 1]);
});

/* --------------------------------- DSP ---------------------------------- */

test('Dsp_result map: Close+state, Close-only, and the silent out-of-map (native probe)', () => {
  const want = { 0: 35, 1: 40, 2: 41, 3: null, 4: 42, 5: null, 6: 38, 7: 43 };
  for (const [word, to] of Object.entries(want)) {
    const g = globalsWith();
    g.dspResultWord = Number(word);
    const r = rop3DspResult(g);
    assert.equal(r.to, to, `word=${word}`);
    assert.equal(r.calls[0][0], 'DSP_Close');
  }
  const g = globalsWith();
  g.dspResultWord = 8;
  assert.equal(rop3DspResult(g).kind, 'ignored');
  assert.equal(rop3DspResult(g).calls.length, 0);
});

test('DSPLibCB dispatch: upload chain, state 37, finish/delete, finished gate', () => {
  const run = (ev, res, word = 0) => {
    const g = globalsWith();
    g.dspResultWord = word;
    return { g, r: rop3DspLibCB(g, ev, res) };
  };
  assert.equal(run(1, 0, 0).r.calls[0][0], 'DSP_UploadCheck');
  assert.equal(run(1, 0, 1).r.calls[0][0], 'DSP_SaveFileList');
  assert.equal(run(1, 0, 5).r.kind, 'ignored');
  const failed = run(1, 3, 0);
  assert.equal(failed.g.dspResultWord, 2);
  // Full native call vector (DSPLibCB @0x3796c: r0=1 into Dsp_Error).
  assert.deepEqual(failed.r.calls, [['Dsp_Error', 1], ['DSP_Close']]);
  assert.equal(run(2, 0).r.to, 37);
  assert.equal(run(3, 0).r.calls[0][0], 'DSP_Upload');
  assert.equal(run(4, 0).r.calls[0][0], 'DSP_Finish');
  assert.equal(run(5, 0).r.calls[0][0], 'DSP_Delete');
  assert.equal(run(6, 0).r.calls[0][0], 'DSP_Finish');
  assert.equal(run(8, 0).r.calls[0][0], 'DSP_Close');
  assert.equal(run(0, 0).r.kind, 'ignored');
  assert.equal(run(9, 0).r.kind, 'ignored');
  assert.equal(run(2, -110).r.kind, 'ignored');
  assert.deepEqual(run(3, -1).r.calls, [['Dsp_Error', 3]]);
  const done = run(7, 0, 0);
  assert.equal(done.g.dspFinished, true);
  assert.equal(done.r.to, 35); // Dsp_result with word 0
  assert.equal(rop3DspLibCB(done.g, 3, 0).kind, 'ignored'); // finished gate
});

/* ---------------------------- offline service --------------------------- */

test('offline service (D1): deferred local answers, played-only rankings', async () => {
  const queue = [];
  const defer = (fn) => queue.push(fn);
  const storage = fakeStorage();
  const svc = createRoP3OfflineService({ storage, defer, now: () => new Date(2026, 9, 17) });
  assert.deepEqual(Object.keys(ROP3_OFFLINE_POLICY).map(Number), [0, 1, 4, 5]);
  assert.throws(() => svc.request(9, {}, () => {}), RangeError);
  assert.throws(() => svc.request(2, {}, () => {}), RangeError);

  const ask = (type, payload) => new Promise((resolve) => {
    svc.request(type, payload, resolve);
    assert.equal(queue.length > 0, true); // never synchronous
    while (queue.length) queue.shift()();
  });

  // Ranking: empty until a record was actually played; boards isolated.
  assert.deepEqual((await ask(0, { rankType: 0 })).rows, []);
  svc.rankingStore.record(0, {
    rankNum: 1, playTime: 1200, percent: 50, clearCnt: 2, phone: '010', timer: 600,
  });
  const board = await ask(0, { rankType: 0 });
  assert.equal(board.rows.length, 1);
  assert.equal(board.rows[0].playTime, 1200);
  assert.deepEqual((await ask(0, { rankType: 1 })).rows, []);
  assert.throws(() => svc.rankingStore.record(0, { rankNum: -1 }), RangeError);
  // One entry per board: the latest played submission replaces the old one.
  svc.rankingStore.record(0, {
    rankNum: 1, playTime: 999, percent: 60, clearCnt: 3, phone: '010', timer: 600,
  });
  const latest = svc.rankingStore.read(0);
  assert.equal(latest.length, 1);
  assert.equal(latest[0].playTime, 999);

  // Purchase: the MTX completion code only; survey: the local-server-date path.
  const buy = await ask(1, { selIdx: 3 });
  assert.equal(buy.result, 0);
  assert.equal(buy.selIdx, 3);
  const survey = await ask(5, {});
  const g = globalsWith();
  rop3SetServerType(g, 5);
  assert.equal(rop3CommonOnReceive(g, survey.packet).answer, 5);
  assert.equal(g.surveyA, 2026);
  assert.equal(g.surveyB, 10);
  // A 2010.7 local date is inside the native window -> answer 0 (rop3SurveyAnswerFor).
  const svc2010 = createRoP3OfflineService({ storage: fakeStorage(), defer, now: () => new Date(2010, 6, 1) });
  const survey2010 = await new Promise((resolve) => {
    svc2010.request(5, {}, resolve);
    while (queue.length) queue.shift()();
  });
  const g2010 = globalsWith();
  rop3SetServerType(g2010, 5);
  assert.equal(rop3CommonOnReceive(g2010, survey2010.packet).answer, 0);
  const sms = await ask(4, {});
  rop3SetServerType(g, 4);
  g.smsAccept = 1;
  assert.equal(rop3CommonOnReceive(g, sms.packet).to, 21);
});

test('ranking store validates its payload (fail closed, never invented)', () => {
  const bad = fakeStorage({ 'rop3:offline:rankings:v1': '{"0":[{"rankNum":"x"}]}' });
  assert.throws(() => createRoP3RankingStore(bad).read(0), RangeError);
  const fresh = createRoP3RankingStore(fakeStorage());
  assert.deepEqual(fresh.read(0), []);
});

/* ------------------------- persistence (saveType 1) --------------------- */

test('purchase persists through saveType(1): cash+item lanes, reload matches', () => {
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const g = globalsWith();
  const grant = rop3MtxResult(g, 0, 2);
  assert.equal(grant.to, 12);
  assert.equal(saves.saveCashPurchase({ itemSlots: [], cash: [...g.cash], collItem: [...g.collItem] }), true);
  const back = saves.loadCashData();
  assert.deepEqual(back.cash, [0, 0, 1, 2, 2]);
  assert.deepEqual(back.collItem, [0, 1, 0, 0]);
  // itemSlots === null preserves the stored it_e (no invented empty bag).
  assert.equal(saves.saveCashPurchase({ itemSlots: [7, 9], cash: [1, 0, 0, 0, 0], collItem: [0, 0, 0, 0] }), true);
  assert.equal(saves.saveCashPurchase({ itemSlots: null, cash: [0, 0, 1, 2, 2], collItem: [0, 1, 0, 0] }), true);
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9]);
});

test('Item_insertItem: first-empty insert, s8 form, full bag keeps nothing', () => {
  const slots = [7];
  assert.equal(rop3InsertItem(slots, 167), true);
  assert.deepEqual(slots, [7, -89]); // native bag [7, 167]
  assert.equal(rop3InsertItem(slots, 166), true);
  assert.deepEqual(slots, [7, -89, -90]);
  const full = new Array(16).fill(0);
  assert.equal(rop3InsertItem(full, 166), false);
  assert.equal(full.length, 16);
});

test('net adapter: purchase end-to-end (frame -> offline success -> grant -> save)', async () => {
  const published = {};
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const adapter = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage },
  );
  adapter.mount();
  const frame = adapter.requestPurchase(2);
  assert.equal(frame.kind, 'common-frame');
  await new Promise((r) => setTimeout(r, 10)); // offline answer tick
  assert.equal(published.rop3NetState, '12');
  assert.deepEqual([...adapter.globals.cash], [0, 0, 1, 2, 2]);
  assert.deepEqual(saves.loadCashData().cash, [0, 0, 1, 2, 2]);
  // Rank: nothing played in this browser yet -> empty board, list state.
  adapter.requestRank(0, { playTimeMs: 0, percent: 0, clearCnt: 0 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetState, '3');
  assert.equal(published.rop3NetRank, '0:0');
  // Survey: local answer runs the native success path (state 5).
  adapter.requestCommon(5);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetState, '5');
  assert.equal(adapter.globals.surveyAnswer, 5);
});

test('net adapter purchase: stored bag survives + granted items inserted (native order)', async () => {
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  // Seed a stored bag [7, 9] the way a previous save left it.
  saves.saveCashPurchase({ itemSlots: [7, 9], cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0] });
  const adapter = createRoP3NetAdapter(
    { publish: () => {}, session: {} }, // no netPurchaseBank seam anywhere
    { saves, storage },
  );
  adapter.mount();
  adapter.requestPurchase(2); // native: bag [7,167] + collItem[1]
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9, 167]);
  assert.deepEqual(saves.loadCashData().cash, [0, 0, 1, 2, 2]);
  // A purchase with no collection grant preserves the bag exactly.
  adapter.requestPurchase(0); // sel 0 grants no item
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 9, 167]);
  // Live bank seam wins and receives the insert (sel 1 -> item 166).
  const live = createRoP3NetAdapter(
    { publish: () => {}, session: { netPurchaseBank: () => ({ itemSlots: [7] }) } },
    { saves, storage },
  );
  live.mount();
  live.requestPurchase(1);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(saves.peekStoredRun().item.itemSlots, [7, 166]);
});

test('net adapter rank: played submission is recorded once, fresh profile is not', async () => {
  const published = {};
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  const adapter = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage },
  );
  adapter.mount();
  adapter.requestRank(0, { playTimeMs: 3661000, rankTimer: 500, percent: 55, clearCnt: 3, phone: '010' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:1'); // the played entry is on the board
  assert.equal(adapter.globals.records[0].percent, 55);
  adapter.requestRank(0, { playTimeMs: 3661000, rankTimer: 500, percent: 55, clearCnt: 3, phone: '010' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:1'); // identical resubmission: no duplicate
  const fresh = createRoP3NetAdapter(
    { publish: (k, v) => { published[k] = v; }, session: {} },
    { saves, storage: fakeStorage() },
  );
  fresh.mount();
  fresh.requestRank(0, { playTimeMs: 0, percent: 0, clearCnt: 0 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(published.rop3NetRank, '0:0'); // fresh profile registers nothing
});
