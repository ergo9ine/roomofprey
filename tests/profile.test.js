/** Independent persistent profile: options, ending bank, new-cycle gate. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OPTIONS,
  ENDING_IDS,
  NEW_CYCLE_ENDING,
  PROFILE_FORMAT,
  PROFILE_KEY,
  PROFILE_VERSION,
  applyEndingUnlock,
  canStartNewCycle,
  createProfile,
  isEndingUnlocked,
  loadProfile,
  mergeProfile,
  normalizeProfile,
  storeProfile,
  unlockEnding,
  unlockedEndingIds,
} from '../src/storage/profile.js';

const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

test('fresh profile holds defaults and a cleared bank', () => {
  const profile = createProfile();
  assert.equal(profile.format, PROFILE_FORMAT);
  assert.equal(profile.version, PROFILE_VERSION);
  assert.deepEqual([...profile.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(unlockedEndingIds(profile), []);
  assert.equal(canStartNewCycle(profile), false);
  assert.equal(ENDING_IDS.length, 18);
  assert.equal(NEW_CYCLE_ENDING, 1);
});

test('LSB-first bit packing across the 3-byte bank', () => {
  const profile = createProfile();
  assert.equal(unlockEnding(profile, 0), true);
  assert.equal(unlockEnding(profile, 0), false); // already set: no rewrite
  assert.equal(unlockEnding(profile, 8), true);
  assert.equal(unlockEnding(profile, 17), true);
  assert.deepEqual(profile.endings, [1, 1, 2]);
  assert.deepEqual(unlockedEndingIds(profile), [0, 8, 17]);
  assert.ok(isEndingUnlocked(profile, 17));
  assert.ok(!isEndingUnlocked(profile, 16));
  assert.throws(() => isEndingUnlocked(profile, 24), RangeError);
  assert.throws(() => isEndingUnlocked(profile, -1), RangeError);
});

test('unlock persists immediately and survives older run data', () => {
  const storage = memStorage();
  assert.deepEqual(loadProfile(storage).endings, [0, 0, 0]); // absent -> defaults
  const first = applyEndingUnlock(storage, 1);
  assert.equal(first.unlocked, true);
  assert.ok(canStartNewCycle(loadProfile(storage)));
  const second = applyEndingUnlock(storage, 1);
  assert.equal(second.unlocked, false); // immediate re-read: already set
  // An older run payload never relocks: merge unions bits, keeps options.
  const older = {
    format: PROFILE_FORMAT,
    version: PROFILE_VERSION,
    options: [9, 9, 9, 9, 9],
    endings: [0b100, 0, 0],
  };
  const merged = mergeProfile(loadProfile(storage), older);
  assert.deepEqual(unlockedEndingIds(merged).sort((a, b) => a - b), [1, 2]);
  storeProfile(storage, merged);
  assert.ok(canStartNewCycle(loadProfile(storage)));
  // Low-level bit API spans the full 24-bit bank: id 18 is a valid
  // reserved bit (no content row), only out-of-bank ids reject.
  assert.equal(applyEndingUnlock(storage, 18).unlocked, true);
  assert.throws(() => applyEndingUnlock(storage, 24), RangeError);
  assert.throws(() => applyEndingUnlock(storage, -1), RangeError);
});

test('reserved bank bits persist in storage but never enumerate as content', () => {
  const profile = createProfile();
  assert.equal(unlockEnding(profile, 20), true); // reserved bit, no catalog row
  assert.deepEqual(profile.endings, [0, 0, 16]);
  assert.deepEqual(unlockedEndingIds(profile), []); // not content: not shown
  assert.ok(isEndingUnlocked(profile, 20)); // low-level read still sees it
  const storage = memStorage();
  storeProfile(storage, profile);
  const reloaded = loadProfile(storage);
  assert.deepEqual(reloaded.endings, [0, 0, 16]); // preserved across round-trip
  assert.deepEqual(unlockedEndingIds(reloaded), []);
});

test('stored profile validates format, version, and key', () => {
  const storage = memStorage();
  storeProfile(storage, createProfile());
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));
  // Move-back-means line: native OptionMenu_ReadFile 0x5b3f0 on read failure
  // calls OptionMenu_FirstSetting 0x5b370 and immediately rewrites OptionMenu_SaveFile 0x5b0bc.
  // The port previously threw on bad format/version and left the profile unhealed.
  // If loadProfile ever throws /bad format/ or /incompatible version/ on corrupt data,
  // profile self-healing regressed.
  storage.setItem(PROFILE_KEY, JSON.stringify({ format: 'other', version: 1, options: [0, 0, 0, 0, 0], endings: [0, 0, 0] }));
  const healed1 = loadProfile(storage);
  assert.deepEqual([...healed1.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(healed1.endings, [0, 0, 0]);
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));

  storage.setItem(PROFILE_KEY, JSON.stringify({ format: PROFILE_FORMAT, version: 999, options: [0, 0, 0, 0, 0], endings: [0, 0, 0] }));
  const healed2 = loadProfile(storage);
  assert.deepEqual([...healed2.options], [...DEFAULT_OPTIONS]);
  assert.deepEqual(healed2.endings, [0, 0, 0]);
  assert.ok(storage.getItem(PROFILE_KEY).includes(PROFILE_FORMAT));
  assert.throws(() => normalizeProfile(null), TypeError);
  assert.throws(() => storeProfile(null, createProfile()), TypeError);
});
