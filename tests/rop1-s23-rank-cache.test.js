import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadRank, storeRank, recordHappyEndClear, createRankData, PACK1_NATIVE_MAX_RANK_SECONDS } from '../src/storage/profile.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { hostContext } from './helpers/s07-host.js';

const pack1 = { nativeRankSlots: true, maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS };
const retained = { retainNativeRank: true };
function storage() {
  const data = new Map();
  return { data, reads: 0, writes: 0, denyRead: false, denyWrite: false,
    getItem(key) { this.reads++; if (this.denyRead) throw Error('read denied'); return data.get(key) ?? null; },
    setItem(key, value) { this.writes++; if (this.denyWrite) throw Error('quota exhausted'); data.set(key, value); },
    removeItem: key => data.delete(key),
  };
}
function rankingHost(localStorage, packId = 1) {
  const layer = { querySelector: () => null };
  const host = hostContext(['openRankingOverlay'], {
    GAME_PACK: { id: packId }, screen: 'title', titleMenu: {}, rankingOverlay: null, request: 7,
    nativeRankReadPending: true, localStorage, loadRank, createNativeNetworkMenu,
    closeExitOverlay() {}, ensureRankingLayer: () => layer, mountNativeNetworkMenu: () => ({ refresh() {} }), document: {},
    audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    lastPanelSig: null, syncChrome() {}, paintRankingOverlay() {}, notify: assert.fail,
  });
  host.rankOwner = vm.runInContext('globalThis', host);
  return host;
}
const retainedFor = host => ({ ...retained, nativeRankOwner: host.rankOwner });
const record = (host, storage, ms) => recordHappyEndClear(storage, ms, { ...pack1, nativeRankOwner: host.rankOwner });
function open(host) {
  host.rankingOverlay = null;
  assert.equal(host.openRankingOverlay(), true);
  const c = host.rankingOverlay.controller;
  if (c.state.netState === 5) c.commitPaint(c.paintIdentity());
  return c.state.clearTime;
}

// Network_AfterHappyEnd 0x573dc rereads rf, 0x57414 writes latest in RAM,
// then Network_WriteMyRank 0x57294..0x572b0 keeps RAM and the old existence
// flag on write=-1. NetMenu_OnMsgOpen 0x5872c..0x58748 rereads only once;
// NetMenu_Render 0x59360 clears that latch, and 0x59328 displays RAM latest.
test('S23-05: reopening after failed persistence keeps the clear in RAM and performs no read', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  const host = rankingHost(s);
  assert.equal(open(host), 100);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  assert.deepEqual(loadRank(s, retainedFor(host)).records, [200, 100, 200, -1]);
  assert.equal(loadRank(s).records[0], 100, 'persistence still has the earlier clear');
  const reads = s.reads;
  assert.equal(open(host), 100);
  s.denyRead = true;
  assert.equal(open(host), 100);
  assert.equal(s.reads, reads, 'later ranking opens never touch storage');
});

test('ROP1-B57: a failed first rank write never marks the rf file present', () => {
  // Network_WriteMyRank 0x57298..0x572ac keeps the existence byte only for
  // exactly -1; the failed-open MX_sdSaveData arm 0x2c37c..0x2c398 reports
  // -1106 and the APK still sets existence. The approved correction treats
  // every failed write as a failure.
  const s = storage(), host = rankingHost(s);
  assert.equal(open(host), null);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  const ram = loadRank(s, retainedFor(host));
  assert.equal(ram.records[0], 200, 'Network_AfterHappyEnd 0x57414 still publishes RAM latest');
  assert.equal(ram.isRankFileExist, false, 'a failed write cannot create rf');
  const reads = s.reads;
  assert.equal(open(host), null, 'the native header cannot display an unsaved RAM record');
  assert.equal(s.reads, reads, 'the first-visit read latch stays cleared');
  assert.equal(s.data.size, 0, 'the failed write created no persistent record');
  s.denyWrite = false;
  record(host, s, 300000);
  assert.equal(loadRank(s).isRankFileExist, true, 'a successful write sets existence');
  assert.equal(open(host), 300);
});

test('ROP1-B57: a failed write keeps an existing rf flag and its saved best', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  const host = rankingHost(s);
  assert.equal(open(host), 100);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 200000), /quota/);
  const ram = loadRank(s, retainedFor(host));
  assert.deepEqual(ram.records, [200, 100, 200, -1], 'the RAM clear is still published');
  assert.equal(ram.isRankFileExist, true, 'an existing saved file stays present');
  assert.equal(open(host), 100, 'the durable best record remains the header value');
  assert.deepEqual(loadRank(s).records, [100, 100, -1, -1], 'persistence keeps the earlier clear');
});

test('S23-05: the first ranking read still reloads disk after an earlier failed happy clear', () => {
  const s = storage(); storeRank(s, createRankData([100, 100, -1, -1], true));
  s.denyWrite = true;
  assert.throws(() => recordHappyEndClear(s, 200000, pack1), /quota/);
  assert.equal(loadRank(s, retained).records[0], 200);
  assert.equal(open(rankingHost(s)), 100, '_isMustRankRead is still set until its first Render');
});

test('ROP1-B57: an unvisited ranking still performs its first read and has no unsaved existence', () => {
  // NetMenu_OnMsgOpen 0x5872c..0x58748 selects page5 until the first
  // NetMenu_Render 0x5935c calls Network_RankMenuEnter/ReadMyRank.
  const s = storage(), host = rankingHost(s);
  s.denyWrite = true;
  assert.throws(() => record(host, s, 100000), /quota/);
  assert.equal(loadRank(s, retainedFor(host)).isRankFileExist, false);
  assert.equal(open(host), null, 'the first ranking Render rereads the missing rf');
  assert.deepEqual(loadRank(s, retainedFor(host)).records, [-1, -1, -1, -1]);
  assert.equal(loadRank(s, retainedFor(host)).isRankFileExist, false);
  assert.equal(s.data.size, 0);
});

test('S23-05: happy clears reread rf even after a ranking read and publish RAM before persistence', () => {
  const s = storage(), host = rankingHost(s);
  storeRank(s, createRankData([100, 100, -1, -1], true)); assert.equal(open(host), 100);
  storeRank(s, createRankData([50, 50, -1, -1], true));
  const write = s.setItem.bind(s), observed = [];
  s.setItem = (key, value) => { observed.push([...loadRank(s, retainedFor(host)).records]); write(key, value); };
  record(host, s, 200000);
  assert.deepEqual(observed, [[200, 50, 200, -1]]);
  assert.equal(open(host), 50);
});

test('S23-05: other packs and default storage reads retain their existing uncached behavior', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = storage(), host = rankingHost(s, packId);
    storeRank(s, createRankData([100, 100, -1, -1], true)); assert.equal(open(host), 100);
    recordHappyEndClear(s, 200000);
    assert.deepEqual(loadRank(s).records, [200, 100, 200, -1]);
    s.denyRead = true;
    assert.equal(open(host), null);
  }
});
