// Approved ROP1-B149 (S08-01): OptionMenu_SaveFile 0x5b0bc builds the options
// record at sp+4..sp+0xd but stores only sp+4..sp+0xc (nine bytes:
// _iOptionSel[0..4], _switchEnd[0..2], _iDidAgreeSmsCnt) and then calls
// UM_FileWrite 0x5e5d8 with length 0xa. Record byte 9 (sp+0xd) is never
// written, so the APK persists uninitialised stack residue.
//
// UM_FileWrite 0x5e5d8 -> MX_desEncrypt 0x250b4: 0x2513c..0x25150 take
// len>>3 = 1 DES block, so bytes 8 (SMS consent) and 9 (residue) are written
// in clear. OptionMenu_ReadFile 0x5b3f0 reads the record but consumes only
// buf[0..8] (0x5b438..0x5b484, with buf[8] read from sp+0xc); buf[9] is
// never read back, so the residue has no player-visible effect.
//
// The approved correction stores only the defined fields. This test drives
// the production options transaction (commitOptionsTransaction) and the
// production ending-unlock persistence (applyEndingUnlock), then asserts the
// stored JSON has exactly format/version/options[5]/endings[3]/
// didAgreeSmsCnt and that a load/store round trip keeps them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  applyEndingUnlock,
  createProfile,
  loadProfile,
  storeProfile,
  PROFILE_KEY,
} from '../src/storage/profile.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function hostFunctions(names, state) {
  const source = names.map((name) => {
    const start = appSource.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, `host function ${name} exists`);
    const end = appSource.indexOf('\n}', start);
    assert.notEqual(end, -1, `host function ${name} ends`);
    return appSource.slice(start, end + 2).replace(/^export /, '');
  }).join('\n');
  return new Function('state', `with (state) { ${source}; return { ${names.join(',')} }; }`)(state);
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test('Approved ROP1-B149 (S08-01): options/endings record keeps only its defined fields', () => {
  const storage = memoryStorage();
  const live = createProfile({ didAgreeSmsCnt: 3 });
  const state = {
    GAME_PACK: { id: 1 }, localStorage: storage, storeProfile,
    profile: live,
    session: { getProfile: () => live },
    currentProfileSafe: () => state.profile,
    applyOptionsLive() {},
    notify: assert.fail,
  };
  const { commitOptionsTransaction } = hostFunctions([
    'unionEndingBytes', 'liveVmEndingBytes', 'sanitizeOptionValues', 'commitOptionsTransaction',
  ], state);

  // Option change: rows 0..4 = volume 4, BGM on, effects off, speed 3, word reveal.
  const options = [4, 1, 0, 3, 1];
  assert.deepEqual(commitOptionsTransaction(options, [0, 0, 0]), { ok: true });

  // Ending unlock through the immediate-persist helper (opcode 54's store path).
  assert.equal(applyEndingUnlock(storage, 10).unlocked, true);

  const stored = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.deepEqual(Object.keys(stored).sort(),
    ['didAgreeSmsCnt', 'endings', 'format', 'options', 'version'],
    'no tenth record byte or other residue field is persisted');
  assert.equal(stored.format, 'roomofprey-profile-v1');
  assert.equal(stored.version, 1);
  assert.equal(stored.options.length, 5, '_iOptionSel[0..4]');
  assert.deepEqual(stored.options, options);
  assert.equal(stored.endings.length, 3, '_switchEnd[0..2]');
  assert.deepEqual(stored.endings, [0, 4, 0], 'ending 10 -> byte 1, bit 2');
  assert.equal(stored.didAgreeSmsCnt, 3, '_iDidAgreeSmsCnt survives the ending write');

  // Load -> store round trip preserves the record byte for byte.
  const before = storage.getItem(PROFILE_KEY);
  storeProfile(storage, loadProfile(storage));
  assert.equal(storage.getItem(PROFILE_KEY), before);
  assert.deepEqual(loadProfile(storage), stored);
});
