/**
 * Pack 1 saves, profile, and ranking group fixes:
 * 1. Checkpoint written before change still loads after asset-manifest change (no hash invalidation).
 * 2. Finishing game writes clear record and ranking line reads it back (exact rendered text).
 * 3. Every profile field matches native offsets/widths (10-byte ot record including 9th byte didAgreeSmsCnt).
 * 4. Corrupt profile recovers the way native recovers (defaults restored, immediately rewritten).
 * 5. Corrupt/missing checkpoint fallback to opening map 105 (native GameData_LoadGame failure arm 0x3be20).
 * 6. Quick-save refusal/error surfaces and playtime terminal pause verification.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import {
  NATIVE_FALLBACK_MAP_ID,
  QUICK_SLOT,
  createEnvelope,
  fingerprintOf,
  loadGame,
  migrateCheckpointEnvelope,
  peekSave,
  saveGame,
  slotKey,
  validateEnvelope,
} from '../src/storage/saves.js';
import {
  DEFAULT_OPTIONS,
  PROFILE_FORMAT,
  PROFILE_KEY,
  PROFILE_VERSION,
  RANK_KEY,
  applyEndingUnlock,
  createProfile,
  formatClearTime,
  loadProfile,
  loadRank,
  recordHappyEndClear,
  storeProfile,
  storeRank,
} from '../src/storage/profile.js';
import {
  MAX_RANK_SECONDS,
  PACK1_NATIVE_MAX_RANK_SECONDS,
  createRankData,
  exportProfile,
  importProfile,
  sortRank,
} from '../src/game/profile.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { networkMenuPlan } from '../src/render/native-network-menu.js';
import { getNetworkText } from '../src/resources/native-network-text.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const legacyCheckpointFixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/rop1-saves-profile-group/legacy-checkpoint.json', import.meta.url), 'utf8'),
);

const liveFingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const context = () => ({ mapsJson, spritesJson, imageDimensions });
const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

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

test('checkpoint written before change still loads after an asset-manifest change', () => {
  const storage = memStorage();
  // Place the legacy on-disk fixture (with an old manifest fingerprint) into storage
  storage.setItem(slotKey(QUICK_SLOT), JSON.stringify(legacyCheckpointFixture));

  // 1. validateEnvelope does NOT reject on fingerprint mismatch
  const check = validateEnvelope(legacyCheckpointFixture, { fingerprint: liveFingerprint });
  assert.equal(check.ok, true, 'envelope validates despite fingerprint difference');

  // 2. peekSave sees the save as valid
  const peeked = peekSave(storage, QUICK_SLOT, { fingerprint: liveFingerprint });
  assert.equal(peeked.ok, true);
  assert.ok(peeked.envelope);
  assert.equal(peeked.envelope.mapTitle, '5층 시작의 관');

  // 3. loadGame restores the session successfully
  const restored = loadGame(storage, QUICK_SLOT, context(), { fingerprint: liveFingerprint });
  assert.equal(restored.mapId, 0);
  assert.equal(restored.routeFlag, 0);
  assert.deepEqual(restored.session.snapshot().inventory, [1, 2]);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.equal(restored.playtimeMs, 123456);

  // 4. migrateCheckpointEnvelope normalizes without loss
  const migrated = migrateCheckpointEnvelope(legacyCheckpointFixture, { targetFingerprint: liveFingerprint });
  assert.equal(migrated.format, 'roomofprey-checkpoint-v1');
  assert.equal(migrated.fingerprint, liveFingerprint);
  assert.deepEqual(migrated.checkpoint.inventory, [1, 2]);
});

test('finishing the game writes a clear record and ranking line reads it back (exact rendered text)', () => {
  const storage = memStorage();

  // 1. Initial state: no clear record exists
  const initialRank = loadRank(storage);
  assert.equal(initialRank.isRankFileExist, false);
  assert.deepEqual(initialRank.records, [-1, -1, -1, -1]);

  // Ranking overlay renders "최고기록:NOT CLEAR"
  const ctrl0 = createNativeNetworkMenu({ clearTime: null });
  const plan0 = networkMenuPlan(ctrl0.state, dummySprites, dummyTexts);
  const op0 = plan0.ops.find((op) => op.textId === 'net:best-record');
  assert.ok(op0, 'net:best-record op present');
  assert.equal(op0.text, '최고기록:NOT CLEAR');

  // 2. Happy ending clear at 754000 ms = 754 s (12 min, 34 sec)
  // Native Network_AfterHappyEnd 0x573d8 samples _lPlayTime / 1000 and writes rf
  const rank1 = recordHappyEndClear(storage, 754000);
  assert.equal(rank1.isRankFileExist, true);
  assert.equal(rank1.records[0], 754); // latest run
  assert.equal(rank1.records[1], 754); // Rank 1 (best)
  assert.ok(storage.getItem(RANK_KEY).includes('roomofprey-rank-v1'));

  // Ranking screen reads back exact rendered text: "최고기록:00:12:34"
  const ctrl1 = createNativeNetworkMenu({ clearTime: rank1.records[1] });
  const plan1 = networkMenuPlan(ctrl1.state, dummySprites, dummyTexts);
  const op1 = plan1.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op1.text, '최고기록:00:12:34');

  // 3. Second clear, faster: 300000 ms = 300 s (5 min, 00 sec)
  const rank2 = recordHappyEndClear(storage, 300000);
  assert.equal(rank2.records[0], 300);
  assert.equal(rank2.records[1], 300); // New Rank 1
  assert.equal(rank2.records[2], 754); // Demoted to Rank 2

  const ctrl2 = createNativeNetworkMenu({ clearTime: rank2.records[1] });
  const plan2 = networkMenuPlan(ctrl2.state, dummySprites, dummyTexts);
  const op2 = plan2.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op2.text, '최고기록:00:05:00');

  // 4. Third clear, slower: 900000 ms = 900 s (15 min, 00 sec)
  const rank3 = recordHappyEndClear(storage, 900000);
  assert.equal(rank3.records[0], 900);
  assert.equal(rank3.records[1], 300); // Best remains 300
  assert.equal(rank3.records[2], 754);
  assert.equal(rank3.records[3], 900);

  const ctrl3 = createNativeNetworkMenu({ clearTime: rank3.records[1] });
  const plan3 = networkMenuPlan(ctrl3.state, dummySprites, dummyTexts);
  const op3 = plan3.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op3.text, '최고기록:00:05:00');

  // 5. Shared non-Pack1 default retains its former cap; Pack1 opts into native seconds below.
  assert.equal(formatClearTime(999999999, MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(MAX_RANK_SECONDS, MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(0), '00:00:00');
});

test('Approved ROP1-B239: Pack1 happy-end rank caps the clear record at 99:59:59', () => {
  // Network_SortMyRank 0x57180 passes seconds to GameFrame_PlaytimeForRank
  // 0x3c4c0, whose 0x15752618 limit is milliseconds, so the APK never caps.
  // The approved port applies 359999 s in the record's unit.
  const storage = memStorage();
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, 359999);
  const above99Hours = recordHappyEndClear(storage, 360001000, {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  });
  assert.equal(above99Hours.records[0], 359999);
  assert.equal(above99Hours.records[1], 359999);

  const aboveNativeCeiling = recordHappyEndClear(storage, 359999001000, {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  });
  // Approved ROP1-B52 removes Network_AfterHappyEnd 0x57400 signed32 narrowing.
  assert.equal(aboveNativeCeiling.records[0], PACK1_NATIVE_MAX_RANK_SECONDS);
  assert.equal(sortRank(createRankData(), 360001).records[0], MAX_RANK_SECONDS);
});

test('Pack1 rank insertion fills empty slots and inserts ties before equals', () => {
  const pack1Options = {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  };
  const tieStorage = memStorage();
  recordHappyEndClear(tieStorage, 1_000_000, pack1Options);
  const tied = recordHappyEndClear(tieStorage, 1_000_000, pack1Options);
  assert.deepEqual(tied.records, [1000, 1000, 1000, -1]);

  const slowerStorage = memStorage();
  recordHappyEndClear(slowerStorage, 1_000_000, pack1Options);
  const slower = recordHappyEndClear(slowerStorage, 2_000_000, pack1Options);
  assert.deepEqual(slower.records, [2000, 1000, 2000, -1]);

  let sharedRank = sortRank(createRankData(), 1000);
  sharedRank = sortRank(sharedRank, 2000);
  assert.deepEqual(sharedRank.records, [2000, 1000, 2000, -1]);
});

// Network_ReadMyRank 0x57388..90 initializes all best slots to -1.
// Network_SortMyRank 0x57190 checks emptiness only for best1; 0x571a4/0x571bc
// compare best2/best3 as signed times, so positive slower clears cannot fill them.
test('S15-02: successive Pack1 clears fill lower slots across storage reloads', () => {
  const storage = memStorage();
  const options = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };
  for (const [seconds, expected] of [
    [100, [100, 100, -1, -1]],
    [200, [200, 100, 200, -1]],
    [150, [150, 100, 150, 200]],
    [90, [90, 90, 100, 150]],
    [95, [95, 90, 95, 100]],
    [80, [80, 80, 90, 95]],
  ]) {
    assert.deepEqual(recordHappyEndClear(storage, seconds * 1000, options).records, expected);
    assert.deepEqual(loadRank(storage).records, expected, 'the same slots survive a persisted roundtrip');
  }
});

test('Approved ROP1-B239: Pack1 ranking display caps the clear record at 99:59:59', () => {
  const controller = createNativeNetworkMenu({ clearTime: 360001 });
  const pack1Plan = networkMenuPlan(controller.state, dummySprites, dummyTexts);
  const pack1Record = pack1Plan.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(pack1Record.text, '최고기록:99:59:59');
  assert.equal(formatClearTime(360001, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');

  const otherPackPlan = networkMenuPlan(controller.state, dummySprites, { ...dummyTexts, gamePackId: 2 });
  const otherPackRecord = otherPackPlan.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(otherPackRecord.text, '최고기록:99:59:59');
  assert.equal(formatClearTime(999999999), '99:59:59');
  assert.equal(formatClearTime(999999999, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
});

test('every profile field matches the native offsets/widths (10-byte ot record)', () => {
  // Native OptionMenu_SaveFile 0x5b0bc writes 10 bytes:
  // Offset 0x00..0x04: 5 option bytes (u8, default [5, 0, 0, 3, 0])
  // Offset 0x05..0x07: 3 ending bytes (u8, 24 bits LSB-first)
  // Offset 0x08: 1 byte _iDidAgreeSmsCnt (u8, default 0, GOT 0x760 -> 0x8f961)
  // Offset 0x09: 1 byte stack padding (uninitialized)

  const profile = createProfile();
  assert.equal(profile.version, PROFILE_VERSION);
  assert.deepEqual([...profile.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(profile.endings, [0, 0, 0]);
  assert.equal(profile.didAgreeSmsCnt, 0);

  // Export profile carries all fields
  const exported = exportProfile(profile);
  assert.deepEqual(exported.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(exported.endings, [0, 0, 0]);
  assert.equal(exported.didAgreeSmsCnt, 0);

  // Custom values round-trip cleanly
  const custom = createProfile({
    options: [1, 2, 3, 4, 5],
    endings: [7, 14, 21],
    didAgreeSmsCnt: 42,
  });
  const reimported = importProfile(exportProfile(custom));
  assert.deepEqual(reimported.options, [1, 2, 3, 4, 5]);
  assert.deepEqual(reimported.endings, [7, 14, 21]);
  assert.equal(reimported.didAgreeSmsCnt, 42);

  // Invalid didAgreeSmsCnt rejects with RangeError
  assert.throws(() => createProfile({ didAgreeSmsCnt: -1 }), RangeError);
  assert.throws(() => createProfile({ didAgreeSmsCnt: 256 }), RangeError);
  assert.throws(() => createProfile({ didAgreeSmsCnt: 'bad' }), RangeError);
});

test('a corrupt profile recovers the way the native recovers (defaults restored, immediately rewritten)', () => {
  const storage = memStorage();

  // 1. Corrupt JSON in storage
  storage.setItem(PROFILE_KEY, '{not-valid-json');
  const healed1 = loadProfile(storage);
  assert.deepEqual([...healed1.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(healed1.endings, [0, 0, 0]);
  assert.equal(healed1.didAgreeSmsCnt, 0);

  // Verify storage was immediately rewritten with clean profile
  const storedRaw1 = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.equal(storedRaw1.format, PROFILE_FORMAT);
  assert.equal(storedRaw1.version, PROFILE_VERSION);
  assert.deepEqual(storedRaw1.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(storedRaw1.endings, [0, 0, 0]);
  assert.equal(storedRaw1.didAgreeSmsCnt, 0);

  // 2. Structurally invalid profile data
  storage.setItem(PROFILE_KEY, JSON.stringify({ format: 'wrong-format', version: 999 }));
  const healed2 = loadProfile(storage);
  assert.deepEqual([...healed2.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(healed2.endings, [0, 0, 0]);
  assert.equal(healed2.didAgreeSmsCnt, 0);

  // Storage is healed again
  const storedRaw2 = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.equal(storedRaw2.format, PROFILE_FORMAT);

  // 3. Unlock after recovery works normally
  applyEndingUnlock(storage, 0);
  const reloaded = loadProfile(storage);
  assert.deepEqual(reloaded.endings, [1, 0, 0]);
});

test('load-failure fallback: corrupt/missing checkpoint falls back to opening map 105', () => {
  const storage = memStorage();

  // Native GameData_LoadGame 0x3bcdc: failure arm 0x3be20 writes 0x69 (105) into _mapToLoad.
  // LoadFrame_Process case 6 zeroes banks (initSwitch 0x3bbd8) and enters opening map 105.
  assert.equal(NATIVE_FALLBACK_MAP_ID, 105);

  // Missing slot with fallbackToNewGame
  const resultMissing = loadGame(storage, QUICK_SLOT, context(), { fallbackToNewGame: true });
  assert.equal(resultMissing.mapId, 105);
  assert.equal(resultMissing.fallback, true);
  assert.equal(resultMissing.timerRemainingMs, 0);
  assert.equal(resultMissing.playtimeMs, 0);

  // Corrupt slot with fallbackToNewGame
  storage.setItem(slotKey(QUICK_SLOT), '{broken-save');
  const resultCorrupt = loadGame(storage, QUICK_SLOT, context(), { fallbackToNewGame: true });
  assert.equal(resultCorrupt.mapId, 105);
  assert.equal(resultCorrupt.fallback, true);
});
