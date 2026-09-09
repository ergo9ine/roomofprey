/** Pack-2 S07-02 (Round 3, ORIGINAL_BUG): New Game retains the carried
 *  true-ending clear flag (_iClearCnt = 1) because GameData_LoadGame's initial
 *  auto-save sets _isFileExist = 1 before LoadFrame_Process checks it,
 *  skipping GameFrame_newGame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *  - GameData_setSwitchEndOn @0x40c80: @0x40ca4 cmp r0,#25; @0x40cbc..0x40cc4
 *    tail-calls GameData_setClearCnt(1) (@0x40c44).
 *  - GameData_SaveEndSwitch @0x414d4: @0x41568..0x41578 stores live _iClearCnt
 *    at record+0xc, @0x4164c writes "at", @0x41674 sets _isMustRead = 1.
 *  - GameData_LoadGame @0x42298: missing-"at" New Game arm @0x426b4 calls
 *    GameData_initSwitch (@0x407bc) without clearing _iClearCnt, then @0x42698
 *    calls GameData_SaveGame (@0x41750), which unconditionally writes
 *    _isFileExist = 1 at @0x41a30..0x41a3c.
 *  - LoadFrame_Process @0x5b6f8: @0x5b7c0..0x5b7c8 reads _isFileExist and
 *    branches over GameFrame_newGame (@0x45954 -> setClearCnt(0) @0x4597c)
 *    when nonzero.
 *  - GameData_SaveGame @0x41750: @0x419b8..0x419c4 tests _iClearCnt == 1 and
 *    @0x41a50..0x41a5c copies _lPlayTime into _lRankTime on subsequent saves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { decodeItemSave, decodeRunSave } from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const hexBytes = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

function makeProductionSavesHarness() {
  const storage = memStorage();
  const published = {};
  const session = new RoP2GameSession({
    maps: [],
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.importRoP2Profile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] });

  const adapter = createRoP2SavesAdapter({
    storage,
    publish: (k, v) => { published[k] = v; },
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({
        itemSlots: session.game.itemSlots ?? [],
        collSwitch: session.game.collSwitch ?? 0,
      }),
      saveProfileState: () => session.exportProfile(),
    },
  });
  adapter.mount();
  const keys = adapter.envelopeKeys;
  const readRun = () => {
    const env = JSON.parse(storage.map.get(keys.runKey));
    return {
      run: decodeRunSave(hexBytes(env.at)),
      item: decodeItemSave(hexBytes(env.ia)),
    };
  };
  return { session, adapter, storage, published, readRun };
}

test('S07-02: native ELF words pin LoadFrame_Process _isFileExist guard skipping GameFrame_newGame after LoadGame auto-save', () => {
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url);
  if (!fs.existsSync(binUrl)) return;
  const bin = fs.readFileSync(binUrl);
  const u32 = (va) => bin.readUInt32LE(va);
  const branchTarget = (va) => {
    let off = u32(va) & 0xffffff;
    if (off & 0x800000) off -= 0x1000000;
    return (va + 8 + off * 4) >>> 0;
  };

  assert.equal(u32(0x40ca4), 0xe3500019, 'GameData_setSwitchEndOn @0x40ca4 compares ending id with 25');
  assert.equal(branchTarget(0x40cc4), 0x40c44, 'GameData_setSwitchEndOn @0x40cc4 tail-calls GameData_setClearCnt(1)');
  assert.equal(branchTarget(0x42698), 0x41750, 'GameData_LoadGame @0x42698 calls GameData_SaveGame');
  assert.equal(u32(0x41a30), 0xe3a03001, 'GameData_SaveGame @0x41a30 mov r3,#1');
  assert.equal(u32(0x41a3c), 0xe5c13000, 'GameData_SaveGame @0x41a3c stores _isFileExist = 1');
  assert.equal(u32(0x5b7c0), 0xe5d33000, 'LoadFrame_Process @0x5b7c0 reads _isFileExist');
  assert.equal(u32(0x5b7c4), 0xe3530000, 'LoadFrame_Process @0x5b7c4 compares _isFileExist with 0');
  assert.equal(branchTarget(0x5b7c8), 0x5b7d4, 'LoadFrame_Process @0x5b7c8 branches over GameFrame_newGame when _isFileExist != 0');
  assert.equal(branchTarget(0x5b7d0), 0x45954, 'LoadFrame_Process @0x5b7d0 calls GameFrame_newGame only when _isFileExist == 0');
});

test('S07-02: true-ending collection save -> title reload -> New Game retains live clearCount=1 and copies new playtime into rankTimeMs on later saves', () => {
  const { session, adapter, readRun } = makeProductionSavesHarness();

  // Ordinary in-run save before reaching the true ending:
  session.mapId = 40;
  session.game.playTimeMs = 12000;
  assert.equal(adapter.saveRun(), true);

  // Shipped ms/SCR_M_125 chunk 0 true ending: opcode 70, ending 25 -> sets clearCount = 1:
  session.execute({ id: 0, pc: 0 }, { opcode: 70, operands: [25], offset: 0 });
  assert.equal(session.game.clearCount, 1, 'opcode 70 ending 25 sets live clearCount = 1');

  // Ordinary GameData_SaveEndSwitch (no extra normal save after ending):
  assert.equal(adapter.flushCollectionSave(), true);
  assert.equal(readRun().run.clearCount, 1, 'SaveEndSwitch patches record+0xc with clearCount = 1');

  // Return to title -> StartMenu_OnMsgOpen reloads "at" via GameData_LoadForMainMenu:
  session.game.clearCount = 0; // prove title reload restores 1 from storage
  assert.equal(adapter.reloadTitleRun(session), true);
  assert.equal(session.game.clearCount, 1, 'reloadTitleRun restores clearCount = 1 into RAM');

  // Choose 처음부터 -> 예 (NewGame_selectNewGame removes "at"), then acknowledge notice (beginNewGame):
  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.beginNewGame(session.profile), true);

  // Initial loader auto-save wrote clearCount = 1, AND live clearCount remains 1 (GameFrame_newGame skipped):
  assert.equal(readRun().run.clearCount, 1, 'loader auto-save writes carried clearCount = 1');
  assert.equal(session.game.clearCount, 1, 'live clearCount stays 1 because _isFileExist == 1 skips GameFrame_newGame');

  // Subsequent normal save in the new run preserves clearCount = 1 and copies playTimeMs into rankTimeMs:
  session.game.playTimeMs = 5000;
  session.game.rankTimeMs = 0;
  assert.equal(adapter.saveRun(), true);
  const nextSave = readRun().run;
  assert.equal(nextSave.clearCount, 1, 'next normal save preserves clearCount = 1');
  assert.equal(nextSave.playTimeMs, 5000);
  assert.equal(nextSave.rankTimeMs, 5000, 'GameData_SaveGame @0x41a50 copies playtime into rankTimeMs while clearCount == 1');
});

test('S07-02 control: New Game without prior true ending keeps clearCount=0 and rankTimeMs=0 on subsequent saves', () => {
  const { session, adapter, readRun } = makeProductionSavesHarness();
  session.game.playTimeMs = 8000;
  assert.equal(adapter.saveRun(), true);
  session.execute({ id: 0, pc: 0 }, { opcode: 70, operands: [1], offset: 0 });
  assert.equal(adapter.flushCollectionSave(), true);
  assert.equal(adapter.reloadTitleRun(session), true);
  assert.equal(session.game.clearCount, 0);

  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.beginNewGame(session.profile), true);
  assert.equal(session.game.clearCount, 0);

  session.game.playTimeMs = 5000;
  assert.equal(adapter.saveRun(), true);
  const nextSave = readRun().run;
  assert.equal(nextSave.clearCount, 0);
  assert.equal(nextSave.rankTimeMs, 0);
});
