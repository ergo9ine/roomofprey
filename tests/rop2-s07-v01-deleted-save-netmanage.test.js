/** S07-V01 (round 4, reproduce-original): Data management treats an interrupted
 *  new-game deletion differently after relaunch.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_selectNewGame @0x753bc: calls MX_sdRemove("at") @0x75400.
 *   - _midas_funcSdDeleteFile @0x23114: writes length 0 to the record header without deleting the name.
 *   - GameData_isExistKGData @0x40cd0: calls MX_sdGetSize("at") @0x40ce4, then
 *     0x40ce8 mvn r0, r0; 0x40cec lsr r0, r0, #0x1f (testing size >= 0). Zero-length
 *     named "at" header returns 0 >= 0 (true).
 *   - NetMenu_select @0x6ca30 state 4: calls GameData_isExistKGData; true opens
 *     state 5 (upload confirmation, T_SKT[1]), while false opens state 6 (no data notice, T_SKT[2]).
 *   - In contrast, Continue / LoadGame in StartMenu checks loadable run length (508 bytes),
 *     which remains unavailable (false).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { createRoP2NetManage, netManageKey } from '../src/ui/rop2/netmanage.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V01 native words: GameData_isExistKGData tests size >= 0 and NewGame calls MX_sdRemove', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // GameData_isExistKGData @0x40cd0: calls MX_sdGetSize("at") @0x40ce4, then mvn + lsr #31
  assert.equal(branchTarget(bin, 0x40ce4), 0x2b3b8, 'bl MX_sdGetSize @0x40ce4 in GameData_isExistKGData');
  assert.equal(bin.readUInt32LE(0x40ce8), 0xe1e00000, 'mvn r0, r0 @0x40ce8');
  assert.equal(bin.readUInt32LE(0x40cec), 0xe1a00fa0, 'lsr r0, r0, #0x1f @0x40cec');

  // NewGame_selectNewGame @0x75400: calls MX_sdRemove("at")
  assert.equal(branchTarget(bin, 0x75400), 0x2ba38, 'bl MX_sdRemove @0x75400 in NewGame_selectNewGame');
});

test('S07-V01 unit: removeRunRecord preserves tombstone for isExistKGData while hasRunSave is false', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves1 = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Seed a valid run save
  saves1.beginNewGame();
  assert.equal(saves1.hasRunSave(), true, 'initial run save exists');
  assert.equal(typeof saves1.isExistKGData === 'function' ? saves1.isExistKGData() : false, true, 'isExistKGData true before deletion');

  // Perform NewGame deletion
  assert.equal(saves1.removeRunRecord(), true, 'removeRunRecord succeeds');

  // hasRunSave must be false (no loadable 508-byte run for Continue)
  assert.equal(saves1.hasRunSave(), false, 'hasRunSave is false after deletion');

  // isExistKGData must be true (native size >= 0 check sees zero-length named header)
  assert.equal(typeof saves1.isExistKGData === 'function' ? saves1.isExistKGData() : false, true,
    'isExistKGData is true after deletion due to zero-length header tombstone');

  // Simulate relaunch: create a fresh adapter with the same storage
  const saves2 = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  assert.equal(saves2.hasRunSave(), false, 'relaunched hasRunSave is false (Continue not available)');
  assert.equal(typeof saves2.isExistKGData === 'function' ? saves2.isExistKGData() : false, true,
    'relaunched isExistKGData is true (persisted zero-length tombstone)');
});

test('S07-V01 netmanage: interrupted new-game deletion opens state 5 (upload confirm), not state 6 (no data)', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Create save and delete it via New Game
  saves.beginNewGame();
  saves.removeRunRecord();

  // Fresh adapter after relaunch
  const relaunched = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Title Options entry for NetManage state 4
  const nm = createRoP2NetManage({
    hasRunSave: relaunched.isExistKGData ? relaunched.isExistKGData() : relaunched.hasRunSave(),
    smsAgreeCount: relaunched.readSmsAgreeCount(),
  });

  assert.equal(nm.netState, 4, 'entered NetManage state 4');

  // Key OK in state 4
  const next = netManageKey(nm, 'OK');
  assert.equal(next.state.netState, 5, 'OK in state 4 advances to state 5 (upload confirmation), not state 6 (missing data)');
});

test('S07-V01 reloadTitleRun: zero-length at tombstone routes to native missing-run reset and retained ia restore', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const seedGame = {
    mapNum: 0,
    heroIdx: 1,
    playTimeMs: 100000,
    rankTimeMs: 123456,
    clearCount: 1,
    itemSlots: [65, 130],
    collSwitch: 1,
    keywordBytes: [0xff],
    profileSwitchBytes: [0xff],
    timer2: { tickAlarmMinutes: 5, tickAlarmEventId: 10 },
  };
  const seedProfile = { endings: [1, 2, 4, 8], options: [1, 1, 1, 4, 0, 1, 0] };
  const seedSession = {
    game: seedGame,
    profile: seedProfile,
    saveGameState: () => seedGame,
    saveProfileState: () => seedProfile,
    saveInstallRun: () => {},
  };
  const seedSaves = createRoP2SavesAdapter({ storage, session: seedSession });
  assert.equal(seedSaves.saveProfile(seedProfile), true);
  assert.equal(seedSaves.saveRun(), true);

  // NewGame deletion leaves tombstone { at: '', ia: ... }
  assert.equal(seedSaves.removeRunRecord(), true);
  const rawEnv = JSON.parse(storage.getItem(seedSaves.status().keys.runKey));
  assert.equal(rawEnv.at, '', 'deletion envelope stores at: empty string tombstone');
  assert.equal(typeof rawEnv.ia, 'string', 'retained ia bag preserved');

  // Cold relaunch: fresh adapter and session with stale live state
  const published = new Map();
  const coldGame = {
    itemSlots: [],
    collSwitch: 0,
    clearCount: 5,
    rankTimeMs: 10000,
    keywordBytes: [0xaa],
    profileSwitchBytes: [0x55],
    timer2: { tickAlarmMinutes: 3, tickAlarmEventId: 7 },
  };
  const coldProfile = { endings: [1, 1, 1, 1] };
  const coldSession = {
    game: coldGame,
    profile: coldProfile,
    saveGameState: () => coldGame,
    saveProfileState: () => coldProfile,
    saveInstallRun: () => {},
  };
  const coldSaves = createRoP2SavesAdapter({
    storage,
    session: coldSession,
    publish: (k, v) => published.set(k, v),
  });

  coldSaves.mount();
  assert.equal(coldSaves.hasRunSave(), false, 'hasRunSave is false on empty-string tombstone');
  assert.equal(coldSaves.isExistKGData(), true, 'isExistKGData is true on empty-string tombstone');

  // reloadTitleRun executes native GameData_LoadForMainMenu @0x40e58:
  // _midas_funcSdLoadData @0x2b16c rejects length 0, branching to 0x41178 (initSwitch + ia restore)
  const ret = coldSaves.reloadTitleRun(coldSession);
  assert.equal(ret, false, 'reloadTitleRun returns false (no loadable run)');
  assert.equal(published.has('rop2SaveError'), false, 'no rop2SaveError emitted on zero-length tombstone');

  // Native missing-run state assertions
  assert.deepEqual(coldProfile.endings, [0, 0, 0, 0], 'initSwitch zeroes live endings');
  assert.deepEqual(coldGame.keywordBytes, [], 'initSwitch wipes keywords');
  assert.deepEqual(coldGame.profileSwitchBytes, [], 'initSwitch wipes profile switches');
  assert.equal(coldGame.clearCount, 0, '@0x41198 zeroes _iClearCnt');
  assert.equal(coldGame.rankTimeMs, 359999000, 'rankTimeMs re-initialised to NATIVE_INIT_RANK_TIME_MS');
  assert.equal(coldGame.timer2.tickAlarmMinutes, 0, 'tickAlarmMinutes reset to 0');
  assert.equal(coldGame.timer2.tickAlarmEventId, 0, 'tickAlarmEventId reset to 0');
  assert.deepEqual(coldGame.itemSlots, [65, 130], 'LoadItemData @0x41134 restores retained ia bag');
  assert.equal(coldGame.collSwitch, 1, 'LoadItemData @0x41134 restores _switchColl');
});
