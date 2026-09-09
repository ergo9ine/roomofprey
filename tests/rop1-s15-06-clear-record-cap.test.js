/** Approved ROP1-B239 (S15-06): the Pack-1 clear record is capped at 99:59:59.
 *
 * Network_AfterHappyEnd 0x573d8 converts _lPlayTime to SECONDS at
 * 0x573f8..0x57414 ((int32)low32(ms) / 1000, smull by 0x10624dd3 / asr#6)
 * and Network_SortMyRank 0x5716c passes those seconds to
 * GameFrame_PlaytimeForRank 0x3c4c0 at 0x57188. That function clamps at
 * 0x15752618 = 359999000 (0x3c4d0..0x3c4f4), a MILLISECOND limit, so the
 * seconds value can never exceed it and the record is stored unclamped;
 * Network_TimeToC 0x56c98 prints two %d hour digits, giving 100:00:00 and
 * beyond. The APK's save record (GameData_SaveGame 0x3bf80..0x3bf90) is
 * capped; only the clear record is not. The approved port applies the
 * intended ceiling in the record's unit.
 *
 * The test drives the real recordHappyEndClear/sortRank storage path and the
 * real pack-1 ranking plan (formatPack1ClearTime -> Network_TimeToC text).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadRank,
  recordHappyEndClear,
  storeRank,
  RANK_KEY,
} from '../src/storage/profile.js';
import {
  MAX_RANK_SECONDS,
  PACK1_NATIVE_MAX_RANK_SECONDS,
  createRankData,
  formatClearTime,
  sortRank,
} from '../src/game/profile.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { networkMenuPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const pack1 = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

function stubRcno() {
  const dir = () => ({ parts: [{ flags: 0, image: 0, x: 0, y: 0 }] });
  const frame = () => ({ directions: [dir(), dir(), dir(), dir()] });
  const seq = () => ({ frameCount: 1, frames: [frame()] });
  return { name: 's/RCNO', parsed: { sequences: [seq(), seq(), seq()] } };
}
const dummySprites = { rcno: stubRcno() };
const dummyTexts = {
  networkText: getNetworkText,
  rtcm: getRtcm,
  offlineExplanation: 'offline',
  gamePackId: 1,
};

function bestRecord(packId, clearTime) {
  const controller = createNativeNetworkMenu({ packId, clearTime });
  const plan = networkMenuPlan(controller.state, dummySprites,
    packId === 1 ? dummyTexts : { ...dummyTexts, gamePackId: packId });
  return plan.ops.find((op) => op.textId === 'net:best-record').text;
}

test('S15-06: the pack-1 ceiling is 359999 seconds, not the APK millisecond value', () => {
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, 359999);
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, MAX_RANK_SECONDS);
  assert.equal(sortRank(createRankData(), 360000, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359999);
  assert.equal(sortRank(createRankData(), 359999, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359999);
  assert.equal(sortRank(createRankData(), 359998, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359998);
  assert.equal(formatClearTime(360000, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(359999, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(359998, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:58');
  // The shared non-pack1 default is unchanged.
  assert.equal(MAX_RANK_SECONDS, 359999);
});

test('S15-06: a happy-end clear over 100 hours is stored as 359999 seconds', () => {
  for (const [ms, expected] of [
    [359998000, 359998],
    [359999000, 359999],
    [360000000, 359999],
    [360100000, 359999],
    [500000000, 359999],
  ]) {
    const storage = memoryStorage();
    const rank = recordHappyEndClear(storage, ms, pack1);
    assert.deepEqual(rank.records, [expected, expected, -1, -1], `ms=${ms}`);
    assert.deepEqual(loadRank(storage).records, rank.records, `persisted ms=${ms}`);
  }
});

test('S15-06: the real pack-1 ranking paints 99:59:59 and never 100:00:00', () => {
  assert.equal(bestRecord(1, 359998), '최고기록:99:59:58');
  assert.equal(bestRecord(1, 359999), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 360000), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 360100), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 500000), '최고기록:99:59:59');
  // Packs 2-6 keep their existing shared ceiling/formatting.
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(bestRecord(packId, 360000), '최고기록:99:59:59', `pack ${packId}`);
  }
});

test('S15-06: a stored record above the cap is shown capped and not rewritten before the next record write', () => {
  const storage = memoryStorage();
  storeRank(storage, createRankData([360000, 360000, -1, -1], true));
  const before = storage.getItem(RANK_KEY);
  const loaded = loadRank(storage);
  assert.deepEqual(loaded.records, [360000, 360000, -1, -1],
    'a plain read keeps the stored large record (no rewrite on read)');
  assert.equal(storage.getItem(RANK_KEY), before, 'reading the ranking performs no write');
  assert.equal(bestRecord(1, loaded.records[1]), '최고기록:99:59:59',
    'the drawn record never exceeds 99:59:59');

  // The next record write clamps the carried slots too.
  const updated = recordHappyEndClear(storage, 100000, pack1);
  assert.deepEqual(updated.records, [100, 100, 359999, -1]);
  assert.ok(updated.records.every((value) => value === -1 || value <= 359999));
  assert.deepEqual(loadRank(storage).records, [100, 100, 359999, -1],
    'no stored clear record exceeds the ceiling after a write');
});
