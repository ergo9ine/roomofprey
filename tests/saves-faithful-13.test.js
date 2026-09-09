/** Pack 1 + pack 3 SAVE faithfulness vs the NATIVE record layouts.
 *
 * Each pack is fingerprinted SEPARATELY against its own native writer/reader —
 * never against a sibling pack's constants and never against the port's own
 * writer alone (a self-consistent round-trip proves nothing; every restore
 * claim below is decided by the READER's effect on live state).
 *
 * Native words (read, not inferred):
 *  p1: GameData_SaveGame @0x3be64 builds 276 B (0x114); GameData_LoadGame
 *      @0x3bcdc reads them; sole caller QuitMenu_ProcessSave @0x5b8d4 shared
 *      by QuikSave_Render @0x5b934 and QuitMenu_Render; NewGameSub
 *      keyPressDelete @0x596fc; _cntClear @0x829c4; _switchEnd @0x8bce0 (3 B);
 *      initSwitch @0x3bbd8 bank sizes; Item_getSaveData @0x4a4d8 (15 slots,
 *      0xff empty); GameFrame_getTimerLimit @0x3d094 / loadTimer @0x3d190.
 *      (source: .analysis/opencode/progress-save-native-contract.md)
 *  p3: saveKGameData @0x4e714 (kg_h 0xCA/202 B), saveDGameData @0x4e39c
 *      (dg_u 0x44B/1099 B), saveItemData @0x4e34c (it_e 0x20/32 B, 16 s16,
 *      no coll tail); loadDataType @0x4e920 table @0x4e940 (mode 1 continue
 *      @0x4e96c, mode 2 restart-keep-meta @0x4e950); Item_getSaveData
 *      @0x6a160 / setSaveData @0x6a10c; removeAllExceptCollItem @0x69680
 *      keep-test (u16)(type-0xA6)<=3 (166..169).
 *
 * Coverage status vs the existing save suites (which are READ, not edited):
 *  NEW here: p1 13-field table contiguity; p1 bank-width pins; p1
 *    not-saved key pins; p1 statusChanged reader-discard; p3 pack-difference
 *    pins (s16 tick / 16-slot it_e / analog-only key); p3 sentinel bytes;
 *    p3 kg_h SEAM pins (write projects live banks with native-offset anchors
 *    + all-zero regression pin; restore lands on VM-read keys in both modes;
 *    adapter round-trip through populated banks); p3 cross-pack
 *    inequality; fixture cross-check of the p3 codec tables.
 *  ALREADY COVERED (re-pinned only as thin anchors, marked COVERED): single
 *    xk slot (saves-single-checkpoint.test.js); p1 envelope shape
 *    (saves.test.js); p3 triple sizes + round-trips + rank-copy + restart
 *    carry + coll filter + adapter halves (rop3-saves.test.js,
 *    rop3-save-audio-twin.test.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import {
  getSwitchEvent,
  insertItem,
  setSwitchChar,
  setSwitchEvent,
  setSwitchKeyword,
  setSwitchMiniMap,
  setSwitchQuest,
  setSwitchUnder,
} from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  QUICK_SLOT,
  RUN_SLOT,
  fingerprintOf,
  loadGame,
  saveGame,
  slotKey,
} from '../src/storage/saves.js';
import {
  ITEM_SAVE_BYTES,
  PROFILE_SAVE_BYTES,
  PROFILE_SAVE_FIELDS,
  RUN_SAVE_BYTES,
  RUN_SAVE_FIELDS,
  applyItemLoad,
  applyLoad,
  decodeItemSave,
  decodeProfileSave,
  decodeRunSave,
  encodeItemSave,
  encodeProfileSave,
  encodeRunSave,
  incSaveCntRoP3,
  isCollItemRop3,
} from '../src/game/rop3/saves3.js';
import { createProfile, setSwitchEndOn } from '../src/game/profile.js';
import {
  extendRoP3State,
  createOperandBindings,
  getEndBit,
  getSwitchKeywordRop3,
  getSwitchMissionRop3,
  getSwitchProfileRop3,
  getSwitchSelectRop3,
  setSwitchKeywordRop3,
  setSwitchMissionRop3,
  setSwitchProfileRop3,
  setSwitchSelectRop3,
} from '../src/game/rop3/state3.js';
import {
  applyProfileSave,
  createRoP3SavesAdapter,
  projectProfileSave,
} from '../src/ui/rop3/saves.js';

const NATIVE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/saves-faithful-13/native-records.json', import.meta.url), 'utf8'),
);
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const fingerprint = fingerprintOf(manifest);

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

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

/** Drive pack 1 to idle, then plant one live value per native xk field. */
function plantedP1Session() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  const g = session.game;
  g.clearCount = 1; // native 0x00 _cntClear route flag
  setSwitchEvent(g, 70, 1);
  setSwitchUnder(g, 5, 1);
  setSwitchMiniMap(g, 9, true);
  setSwitchChar(g, 4, 2); // 2-bit value 2 must survive, never booleanized
  setSwitchQuest(g, 3, 1);
  setSwitchKeyword(g, 6, 3);
  insertItem(g, 1);
  insertItem(g, 2);
  g.npcSwitches = { [String(session.mapId)]: { 3: 2 } };
  g.timer = { minutes: 7, running: true };
  g.statusChanged = true; // port-only latch: saved, then discarded by the reader
  return session;
}

// ---------------- pack 1: the native 276-byte xk record ----------------

test('p1 native xk table is contiguous and exact-EOF 276 B [NEW]', () => {
  const fields = NATIVE.pack1.fields;
  assert.equal(fields.length, 13);
  let off = 0;
  for (const f of fields) {
    assert.equal(f.offset, off, `p1 native field ${f.name} at 0x${off.toString(16)}`);
    off += f.width;
  }
  assert.equal(off, NATIVE.pack1.size);
  assert.equal(off, 0x114);
});

test('p1 exportCheckpoint carries every native xk field [NEW]', () => {
  const session = plantedP1Session();
  const cp = session.exportCheckpoint({ timerRemainingMs: 90000 });
  assert.equal(cp.kind, 'room-checkpoint');
  assert.equal(cp.route, 1); // 0x00 _cntClear
  assert.equal(cp.mapId, session.mapId); // 0x01 map number
  assert.equal(getSwitchEvent({ eventBytes: cp.eventBytes }, 70), 1); // 0x02c bank
  assert.deepEqual(cp.inventory, [1, 2]); // 0x0e1 15 compact slots
  assert.equal(cp.timerRemainingMs, 90000); // 0x0f0 remaining, not a deadline
  assert.deepEqual(cp.timer, { minutes: 7, running: true });
  assert.equal(cp.statusChanged, true);
  assert.ok(Array.isArray(cp.charBytes) && cp.charBytes.length > 0); // 0x002
  assert.ok(Array.isArray(cp.keywordBytes) && cp.keywordBytes.length > 0); // 0x009
  assert.ok(Array.isArray(cp.questBytes) && cp.questBytes.length > 0); // 0x01e
  assert.ok(Array.isArray(cp.underBytes) && cp.underBytes.length > 0); // 0x0de
  assert.ok(Array.isArray(cp.minimapBytes) && cp.minimapBytes.length > 0); // 0x047
  assert.deepEqual(cp.npcSwitches, { [String(session.mapId)]: { 3: 2 } }); // 0x04f
});

test('p1 bank widths match the native initSwitch sizes [NEW]', () => {
  const session = plantedP1Session();
  const g = session.game;
  // Highest native ids must land on the last byte of each fixed bank:
  // event 27 B (ids ..215), under 3 B (..23), map 8 B (..63),
  // char 7x2-bit (..27), quest 14x2-bit (..55), keyword 21x2-bit (..83).
  setSwitchEvent(g, 215, 1);
  setSwitchUnder(g, 23, 1);
  setSwitchMiniMap(g, 63, true);
  setSwitchChar(g, 27, 1);
  setSwitchQuest(g, 55, 1);
  setSwitchKeyword(g, 83, 1);
  const cp = session.exportCheckpoint({ timerRemainingMs: 0 });
  assert.equal(cp.eventBytes.length, 27);
  assert.equal(cp.underBytes.length, 3);
  assert.equal(cp.minimapBytes.length, 8);
  assert.equal(cp.charBytes.length, 7);
  assert.equal(cp.questBytes.length, 14);
  assert.equal(cp.keywordBytes.length, 21);
});

test('p1 inventory is 15 dense slots, 0xff-pad equivalent [NEW]', () => {
  const session = plantedP1Session();
  const g = session.game;
  for (let i = 3; i <= 15; i += 1) insertItem(g, i % 100);
  assert.equal(g.itemSlots.length, 15);
  assert.equal(insertItem(g, 42), false); // full: refused, never a 16th slot
  const cp = session.exportCheckpoint({ timerRemainingMs: 0 });
  // Dense without holes === native 0xff-padded tail after compact-toward-front.
  assert.equal(cp.inventory.length, 15);
  assert.ok(cp.inventory.every((t) => Number.isInteger(t) && t >= 0 && t <= 99));
});

test('p1 restore is decided by the reader: banks/timer/route land, latch drops [NEW]', () => {
  const session = plantedP1Session();
  const mapId = session.mapId;
  const cp = session.exportCheckpoint({ timerRemainingMs: 90000 });
  const next = GameSession.importCheckpoint(cp, context());
  assert.equal(next.game.clearCount, 1);
  assert.equal(next.mapId, mapId); // saved map re-entered, never a mid-PC resume
  assert.equal(getSwitchEvent(next.game, 70), 1);
  assert.deepEqual(next.game.itemSlots, [1, 2]);
  assert.deepEqual(next.game.timer, { minutes: 7, running: true });
  assert.deepEqual(next.game.npcSwitches, { [String(mapId)]: { 3: 2 } });
  // The reader runs map entry: transient latch cleared, checkpoint effect filed.
  assert.equal(next.game.statusChanged, false);
  assert.ok(next.effects.some((e) => e.type === 'checkpointLoad' && e.timerRemainingMs === 90000));
  assert.equal(next.error, null); // entry flow completed without a halt
  // Restore re-runs the saved map's entry flow (native room checkpoint, never
  // a mid-PC resume): the queue holds the entry dispatch, never stale script.
  assert.notEqual(next.wait, 'blocked');
});

test('p1 envelope holds the native 0xF8/0x100 tail; one xk slot [slot: COVERED]', () => {
  assert.equal(RUN_SLOT, QUICK_SLOT); // QuikSave + QuitMenu overwrite one xk
  assert.equal(slotKey(QUICK_SLOT), 'roomofprey.save.quick:0');
  const storage = memStorage();
  const session = plantedP1Session();
  const title = '5층 시작의 관';
  saveGame(storage, QUICK_SLOT, session, {
    fingerprint, timerRemainingMs: 90000, playtimeMs: 123456, mapTitle: title,
  });
  const restored = loadGame(storage, QUICK_SLOT, context(), { fingerprint });
  assert.equal(restored.playtimeMs, 123456); // native 0x0f8 playtime
  assert.equal(restored.mapTitle, title); // native 0x100 map title
  assert.equal(restored.mapId, session.mapId);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.deepEqual(restored.session.snapshot().inventory, session.snapshot().inventory);
});

test('p1 checkpoint deliberately saves no machine snapshot [NEW]', () => {
  const session = plantedP1Session();
  const cp = session.exportCheckpoint({ timerRemainingMs: 0 });
  for (const key of ['useData', 'funcQueue', 'wait', 'dialogue', 'popup', 'select', 'camera', 'pendingRequest', 'pendingMapId', 'queue', 'pc']) {
    assert.ok(!(key in cp), `checkpoint must not carry ${key}`);
  }
});

// ---------------- pack 3: separately fingerprinted triple ----------------

test('p3 triple sizes/names/tables match the filed fingerprint [sizes: COVERED, cross-check: NEW]', () => {
  assert.equal(PROFILE_SAVE_BYTES, 0xca);
  assert.equal(RUN_SAVE_BYTES, 0x44b);
  assert.equal(ITEM_SAVE_BYTES, 0x20);
  assert.equal(PROFILE_SAVE_BYTES, NATIVE.pack3.records.kg_h.size);
  assert.equal(RUN_SAVE_BYTES, NATIVE.pack3.records.dg_u.size);
  assert.equal(ITEM_SAVE_BYTES, NATIVE.pack3.records.it_e.size);
  assert.deepEqual(PROFILE_SAVE_FIELDS.map((f) => f.name), NATIVE.pack3.records.kg_h.names);
  assert.deepEqual(RUN_SAVE_FIELDS.map((f) => f.name), NATIVE.pack3.records.dg_u.names);
  for (const [name, off] of Object.entries(NATIVE.pack3.records.kg_h.anchors)) {
    assert.equal(PROFILE_SAVE_FIELDS.find((f) => f.name === name).offset, off, `kg_h ${name}`);
  }
  for (const [name, off] of Object.entries(NATIVE.pack3.records.dg_u.anchors)) {
    assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === name).offset, off, `dg_u ${name}`);
  }
  // Gap-free exact-EOF walks over the PORT tables (byte consumption claim).
  const walk = (fields, total, label) => {
    let off = 0;
    for (const f of fields) {
      assert.equal(f.offset, off, `${label} ${f.name}`);
      off += f.width;
    }
    assert.equal(off, total, label);
  };
  walk(PROFILE_SAVE_FIELDS, 0xca, 'kg_h');
  walk(RUN_SAVE_FIELDS, 0x44b, 'dg_u');
});

test('p3 pack differences vs siblings are pinned, not assumed [NEW]', () => {
  // RoP3 widened the tick word to s16 (RoP2: s8); bag is 16 s16 with NO
  // trailing coll byte (RoP2 "ia": 12 s16 + coll at 0x18); dg_u carries the
  // analog key ONLY (RoP2 also persisted digitKey0).
  assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === 'tickTime').kind, 's16le');
  assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === 'tickTime').width, 2);
  assert.ok(!RUN_SAVE_FIELDS.some((f) => /digit/i.test(f.name)), 'no digit-key range in dg_u');
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(NATIVE.pack3.records.it_e.trailingCollByte, false);
  const bytes = encodeItemSave({ itemSlots: [-90] }); // port s8 for native 166
  assert.equal(bytes.length, 32); // exactly 16 slots, no tail byte
});

test('p3 native sentinels round-trip through the codec [NEW]', () => {
  const run = {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 1,
    timerLimitMs: 60000, rTimerLimitMs: 0,
    analogKey0: [1, 2, 3, 4],
    isMiniMapOn: 1, mapId: 12, miniMapIdx: 2, heroChar: 1,
    tickTime: -1, tickEvtNum: -1, timeCharCurIdx: 0, timeTimeCurIdx: 0,
    goalIdx: -1, charHp: [10, 10, 10, 10, 10],
    switchCharBytes: [0, 0, 0, 0], passCharBytes: [0, 0, 0, 0],
    swEventBytes: new Array(94).fill(0), swSituBytes: new Array(8).fill(0),
    eachMapSituBytes: new Array(7).fill(0), norObjBytes: new Array(276).fill(0),
    doorBytes: new Array(69).fill(0), doorExistBytes: new Array(69).fill(0),
    topObjBytes: new Array(69).fill(0), topObjMotBytes: new Array(138).fill(0),
    parObjBytes: new Array(35).fill(0), zoneObjBytes: new Array(152).fill(0),
    timelineBytes: new Array(132).fill(0xff), timelineCharBytes: [0, 0, 0, 0],
  };
  const bytes = encodeRunSave(run);
  assert.equal(bytes.length, 0x44b);
  assert.equal(bytes[0x1d], 0xff); // tickEvtNum -1 disarmed sentinel
  assert.equal(bytes[0x20], 0xff); // goalIdx -1 new-game sentinel
  assert.deepEqual([...bytes.subarray(0x13, 0x17)], [1, 2, 3, 4]); // analog key carried
  const back = decodeRunSave(bytes);
  assert.equal(back.tickEvtNum, -1);
  assert.equal(back.goalIdx, -1);
  assert.equal(back.tickTime, -1);
  assert.deepEqual(back.analogKey0, [1, 2, 3, 4]);
});

test('p3 SEAM (write): saveGameState hands the codec live banks, so kg_h carries in-run knowledge', () => {
  // The defect this replaced: src/app.js saveGameState handed encodeProfileSave
  // the {version,endings,options} profile object, which shares no codec key,
  // so the stored 202-byte kg_h was ALL ZEROS. The seam now projects live
  // banks via projectProfileSave (src/ui/rop3/saves.js — the SAME function the
  // production seam calls). REGRESSION PIN: if this record ever returns to
  // all-zeros, the seam regressed to handing the codec an endings-only profile.
  const game = extendRoP3State({});
  setSwitchKeywordRop3(game, 0, 2);
  setSwitchSelectRop3(game, 0, 1);
  setSwitchMissionRop3(game, 4, 1);
  setSwitchProfileRop3(game, 7, 2);
  game.clearCount = 1;
  const liveProfile = createProfile({}, { bankBytes: 4, maxId: 29 });
  assert.equal(setSwitchEndOn(liveProfile, 3, { bankBytes: 4, maxId: 29 }), true);
  const src = projectProfileSave(game, liveProfile);
  assert.notEqual(src, liveProfile); // fresh copy: the adapter's applyLoad mutates its bundle, never live state
  const stored = encodeProfileSave(src);
  assert.equal(stored.length, 0xca);
  assert.ok(stored.some((b) => b !== 0),
    'REGRESSION PIN: an all-zero kg_h means the seam is handing the codec an endings-only profile again (src/app.js saveGameState)');
  // Anchored on the NATIVE record layout (not on the port's own field list).
  assert.equal(stored[0x00], 1); // clearCnt <- game.clearCount
  assert.deepEqual([...stored.subarray(0x0e, 0x12)], liveProfile.endings); // endings @0x0E
  assert.deepEqual([...stored.subarray(0x12, 0x15)], game.swMissionBytes); // mission @0x12
  assert.deepEqual([...stored.subarray(0x19, 0x33)], [...game.swProfileBytes, ...new Array(0x1a - game.swProfileBytes.length).fill(0)]); // profile @0x19
  assert.equal(stored[0x33], game.swSelectBytes[0]); // select @0x33
  assert.equal(stored[0x7a], game.swKeywordBytes[0]); // keyword @0x7A
  const back = decodeProfileSave(stored);
  assert.deepEqual(back.endSwitchBytes, liveProfile.endings);
  assert.deepEqual(back.missionSwitchBytes, game.swMissionBytes);
  assert.deepEqual(back.selectSwitchBytes.slice(0, game.swSelectBytes.length), game.swSelectBytes);
  assert.deepEqual(back.keywordSwitchBytes.slice(0, game.swKeywordBytes.length), game.swKeywordBytes);
  assert.deepEqual(back.profileSwitchBytes.slice(0, game.swProfileBytes.length), game.swProfileBytes);
  assert.equal(back.clearCnt, 1);
  // Fail-closed unsourced fields stay native-init zero (never invented) —
  // EXCEPT compPercent, which the native RECOMPUTES from the live banks at
  // save time (CollMain_checkCompPercent @0x8dd94; D2), not carried. Here the
  // planted run has 1 keyword + 1 profile + 1 mission + 1 ending = 4 slots,
  // so floor(100*4/360) = 1.
  for (const [off, name] of [[0x01, 'saveCnt'], [0x02, 'invenCnt'], [0x03, 'timeLCnt'], [0x05, 'rankFlag']]) {
    assert.equal(stored[off], 0, `${name} has no live source`);
  }
  assert.equal(stored[0x04], 1, 'compPercent is recomputed from the live banks (D2), never a stored 0');
  assert.deepEqual([...stored.subarray(0x06, 0x0e)], new Array(8).fill(0), 'rankFrameTimeMs unsourced');
  assert.deepEqual([...stored.subarray(0x15, 0x19)], new Array(4).fill(0), 'listUpCharBytes unsourced');
  assert.deepEqual([...stored.subarray(0xaf, 0xb3)], new Array(4).fill(0), 'showCharBytes unsourced');
  assert.deepEqual([...stored.subarray(0xb3, 0xb9)], new Array(6).fill(0), 'miniMapBytes unsourced');
  assert.deepEqual([...stored.subarray(0xb9, 0xc1)], new Array(8).fill(0), 'playTimeMs unsourced (gameTimeMs is select-wait clock only)');
  assert.deepEqual([...stored.subarray(0xc1, 0xc9)], new Array(8).fill(0), 'rankTimeMs unsourced');
});

test('p3 SEAM (restore): decoded kg_h lands on the keys gameplay reads, never dead profile keys', () => {
  // Effect decided by the READER: the old path wrote codec names onto
  // profile.*SwitchBytes keys the VM never consults. applyProfileSave lands on
  // game.sw* banks (cond bindings read them), profile.endings (cond switchEnd
  // reads it) and game.clearCount — verified through the VM's own accessors
  // AND the literal operand-binding read path, in both load modes.
  const game = extendRoP3State({});
  setSwitchKeywordRop3(game, 0, 2);
  setSwitchSelectRop3(game, 0, 1);
  setSwitchMissionRop3(game, 4, 1);
  setSwitchProfileRop3(game, 7, 2);
  game.clearCount = 1;
  const liveProfile = createProfile({}, { bankBytes: 4, maxId: 29 });
  assert.equal(setSwitchEndOn(liveProfile, 3, { bankBytes: 4, maxId: 29 }), true);
  const decoded = decodeProfileSave(encodeProfileSave(projectProfileSave(game, liveProfile)));
  for (const full of [true, false]) { // native loadKGameData runs in BOTH modes
    const target = extendRoP3State({});
    const targetProfile = createProfile({}, { bankBytes: 4, maxId: 29 });
    assert.equal(setSwitchEndOn(targetProfile, 5, { bankBytes: 4, maxId: 29 }), true); // post-save unlock: merge must keep it
    applyProfileSave(target, targetProfile, decoded, { full });
    // VM accessors (the gameplay read path).
    assert.equal(getSwitchKeywordRop3(target, 0), 2, `full=${full} keyword`);
    assert.equal(getSwitchSelectRop3(target, 0), 1, `full=${full} select`);
    assert.equal(getSwitchMissionRop3(target, 4), 1, `full=${full} mission`);
    assert.equal(getSwitchProfileRop3(target, 7), 2, `full=${full} profile`);
    assert.equal(getEndBit(targetProfile, 3), 1, `full=${full} record ending bit`);
    assert.equal(getEndBit(targetProfile, 5), 1, `full=${full} post-save ending bit survives (OR-merge, never relock)`);
    assert.equal(target.clearCount, 1, `full=${full} clearCount`);
    // The literal VM condition read path.
    const src = createOperandBindings(target, targetProfile);
    assert.equal(src.switchKeyword.read(0), 2, `full=${full} cond keyword`);
    assert.equal(src.switchSelect.read(0), 1, `full=${full} cond select`);
    assert.equal(src.switchEnd.read(3), 1, `full=${full} cond ending`);
    // No dead keys: the codec-named profile.*SwitchBytes / clearCnt shape the
    // VM never reads must NOT be created on live state.
    for (const dead of ['keywordSwitchBytes', 'selectSwitchBytes', 'missionSwitchBytes', 'profileSwitchBytes', 'clearCnt', 'saveCnt']) {
      assert.ok(!(dead in targetProfile), `full=${full}: dead profile key ${dead} must not exist`);
    }
    assert.ok(!('endSwitchBytes' in target), `full=${full}: codec-named game key must not exist`);
  }
  // Fail closed on a malformed record.
  assert.throws(() => applyProfileSave({}, createProfile({}, { bankBytes: 4, maxId: 29 }), { ...decoded, clearCnt: 300 }, {}), /clearCnt/);
  assert.throws(() => applyProfileSave({}, createProfile({}, { bankBytes: 4, maxId: 29 }), { ...decoded, missionSwitchBytes: [1] }, {}), /exactly 3 bytes/);
});

test('p3 SEAM round-trip through the adapter: populated banks save, wipe, and come back on live keys', () => {
  // Production wiring mirrored: saveGameState projects via projectProfileSave,
  // installRunSave lands via applyProfileSave. A round-trip on {} would prove
  // nothing, so the session carries real keyword/select/mission/profile banks.
  const liveGame = extendRoP3State({
    timerVisible: 0, rTimerVisible: 0, chapterTimerOn: 0,
    timerLimitMs: 0, rTimerLimitMs: 0, analogKey0: [0, 0, 0, 0],
    isMiniMapOn: 0, mapId: 5, miniMapIdx: 0, heroChar: 0,
    tickTime: -1, tickEvtNum: -1, timeCharCurIdx: 0, timeTimeCurIdx: 0,
    goalIdx: -1, charHp: [0, 0, 0, 0, 0],
    switchCharBytes: [0, 0, 0, 0], passCharBytes: [0, 0, 0, 0],
    swEventBytes: new Array(94).fill(0), swSituBytes: new Array(8).fill(0),
    eachMapSituBytes: new Array(7).fill(0), norObjBytes: new Array(276).fill(0),
    doorBytes: new Array(69).fill(0), doorExistBytes: new Array(69).fill(0),
    topObjBytes: new Array(69).fill(0), topObjMotBytes: new Array(138).fill(0),
    parObjBytes: new Array(35).fill(0), zoneObjBytes: new Array(152).fill(0),
    timelineBytes: new Array(132).fill(0xff), timelineCharBytes: [0, 0, 0, 0],
    itemSlots: [1, 7],
  });
  setSwitchKeywordRop3(liveGame, 0, 2);
  setSwitchSelectRop3(liveGame, 10, 3);
  setSwitchMissionRop3(liveGame, 4, 1);
  setSwitchProfileRop3(liveGame, 7, 2);
  liveGame.clearCount = 1;
  const liveProfile = createProfile({}, { bankBytes: 4, maxId: 29 });
  assert.equal(setSwitchEndOn(liveProfile, 3, { bankBytes: 4, maxId: 29 }), true);
  const data = new Map();
  const storage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
  };
  const landed = [], saveOrder = [];
  const session = {
    // Actual host seam: saveType(0) @0x4f180 calls incSaveCnt @0x4f0fc
    // BEFORE projecting kg_h. This fixture exercises the ordinary0->1 case.
    incSaveCnt() {
      saveOrder.push('incSaveCnt');
      return incSaveCntRoP3(liveGame);
    },
    saveGameState() {
      saveOrder.push('project');
      return {
        game: { ...liveGame }, // copy, like the production dg_u projection
        profile: projectProfileSave(liveGame, liveProfile),
        item: { itemSlots: liveGame.itemSlots },
      };
    },
    installRunSave(decoded, opts) {
      applyProfileSave(liveGame, liveProfile, decoded.profile, opts);
      landed.push(opts);
    },
  };
  const adapter = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  assert.equal(adapter.saveRun(), true);
  assert.deepEqual(saveOrder, ['incSaveCnt', 'project']);
  assert.equal(liveGame.saveCnt, 1);
  // Stored bytes anchored on the native layout: live values at their offsets.
  const env = JSON.parse(data.get('roomofprey3.save.run'));
  const kg = Uint8Array.from(env.kg_h.match(/../g), (h) => Number.parseInt(h, 16));
  assert.equal(kg.length, 0xca);
  assert.equal(kg[0x00], 1);
  assert.equal(kg[0x01], 1, 'incremented save count must ride the same native kg_h record');
  assert.equal(kg[0x0e], 0x08); // ending bit 3
  assert.equal(kg[0x12], liveGame.swMissionBytes[0]);
  assert.equal(kg[0x33], liveGame.swSelectBytes[0]);
  assert.equal(kg[0x7a], liveGame.swKeywordBytes[0]);
  // Wipe every live bank (a cold reload), keeping one post-save ending unlock.
  liveGame.swKeywordBytes = [];
  liveGame.swSelectBytes = [];
  liveGame.swMissionBytes = [0, 0, 0];
  liveGame.swProfileBytes = [];
  liveGame.clearCount = 0;
  liveProfile.endings = [0, 0, 0, 0];
  assert.equal(setSwitchEndOn(liveProfile, 9, { bankBytes: 4, maxId: 29 }), true);
  const decoded = adapter.loadRun({ full: true });
  assert.ok(decoded);
  assert.equal(landed.length, 1);
  assert.equal(getSwitchKeywordRop3(liveGame, 0), 2);
  assert.equal(getSwitchSelectRop3(liveGame, 10), 3);
  assert.equal(getSwitchMissionRop3(liveGame, 4), 1);
  assert.equal(getSwitchProfileRop3(liveGame, 7), 2);
  assert.equal(liveGame.clearCount, 1);
  assert.equal(getEndBit(liveProfile, 3), 1);
  assert.equal(getEndBit(liveProfile, 9), 1, 'post-save ending unlock survives the continue');
});

test('p3 SEAM missing save-counter method still refuses before projection or storage', () => {
  const published = [], writes = [];
  const adapter = createRoP3SavesAdapter({
    storage: { getItem: () => null, setItem: (...args) => writes.push(args), removeItem() {} },
    session: { saveGameState() { throw new Error('must not project without incSaveCnt'); } },
    publish: (...args) => published.push(args),
  });
  assert.equal(adapter.saveRun(), false);
  assert.equal(writes.length, 0);
  assert.ok(published.some(([key, value]) => key === 'rop3SaveError' && value.includes('incSaveCnt MISSING')));
});

test('p3 established facts still hold: whole-kg_h restart carry; bag restored THEN filtered [facts: COVERED, discrimination: NEW]', () => {
  // Mode 2 @0x4e950 carries the WHOLE kg_h (not a subset): every profile
  // field restores while the dg_u record is not applied at all.
  const src = {
    clearCnt: 1, saveCnt: 2, invenCnt: 3, timeLCnt: 4, compPercent: 55,
    rankFlag: 1, rankFrameTimeMs: 111, endSwitchBytes: [8, 0, 0, 0],
    missionSwitchBytes: [1, 0, 0], listUpCharBytes: [0x40, 0, 0, 0],
    profileSwitchBytes: new Array(0x1a).fill(7), selectSwitchBytes: new Array(0x47).fill(9),
    keywordSwitchBytes: new Array(0x35).fill(5), showCharBytes: [1, 2, 3, 4],
    miniMapBytes: [1, 1, 1, 1, 1, 1], playTimeMs: 999, rankTimeMs: 555,
  };
  const game = { sentinel: 'untouched' };
  const profile = {};
  applyLoad(game, profile, { profile: encodeProfileSave(src) }, { full: false });
  for (const f of PROFILE_SAVE_FIELDS) {
    if (f.name === 'padC9' || f.name === 'rankTimeMs') continue; // pad; rank slot covered by COVERED rank-copy
    assert.deepEqual(profile[f.name], decodeProfileSave(encodeProfileSave(src))[f.name], f.name);
  }
  assert.deepEqual(game, { sentinel: 'untouched' }); // dg_u re-inited, not applied
  // Bag @0x4d5a4/@0x69680: the SAVED bag is restored first, then filtered to
  // 166..169 — the survivors come from the RECORD, not the live bag.
  const live = { itemSlots: [10, 11] };
  const savedOf = (slots) => encodeItemSave({ itemSlots: slots });
  applyItemLoad(live, savedOf([166, 5, 167]), { full: false });
  assert.deepEqual(live.itemSlots, [166, 167]); // record 166/167 = the u8 bag value
  assert.ok(live.itemSlots.every(isCollItemRop3));
  const live2 = { itemSlots: [10, 11] };
  applyItemLoad(live2, savedOf([5, 6]), { full: true });
  assert.deepEqual(live2.itemSlots, decodeItemSave(savedOf([5, 6])).itemSlots); // wholesale
});

test('p1 and p3 save layouts are fingerprinted separately and differ [NEW]', () => {
  assert.notEqual(NATIVE.pack1.size, NATIVE.pack3.records.dg_u.size);
  assert.equal(NATIVE.pack1.fields.find((f) => f.name === 'inventory').width, 15);
  assert.equal(NATIVE.pack3.records.it_e.slots, 16);
  // p1: one remaining-timer i64; p3: timer pair + widened s16 tick word.
  assert.equal(NATIVE.pack1.fields.find((f) => f.name === 'timerRemaining').width, 8);
  assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === 'tickTime').kind, 's16le');
});
