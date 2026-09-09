/** RoP6 save proof: the flag store, the twelve lanes and the D/A round trip.
 *  [p6-AJ] adds the epi lane: guards, MSB-first pairs, the challenge counter
 *  and the PORT envelope carry.
 *
 * Owns ONLY this file. Reads (never writes): the pack-6 guest binary and the
 * shipped offline pack. Every fact the codec encodes is pinned against bytes
 * that the binary itself carries -- not against a synthetic argv where a real
 * instruction exists (job rule: "drive real shipped bytes through the real code").
 * The event-bit table position (GS+0x3206c) and size (0x4e3) are anchored to
 * the four instructions of GameSwitch::SaveDData that carry them; the load
 * mirror at GameSwitch::LoadDData is anchored to the matching four. The
 * GetDFileSize arithmetic (mapset + charpos + 0xa54) is pinned against its
 * five-instruction body at @0x153c51.
 *
 * Every pack-5 claim is re-derived from pack-6 bytes. Where they DIFFER (the
 * event bit-table offset, the within-byte bit order) the test names it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_GS_ADDR,
  ROP6_GS_EVENT_BYTES,
  ROP6_GS_EVENT_BITS,
  ROP6_GS_EVENT_OFF,
  ROP6_D_FIXED,
  ROP6_MAPSET_RECORD_SAVED,
  ROP6_SAVE_NS,
  ROP6_SAVE_FORMAT,
  ROP6_PLAY_POS_FORMAT,
  ROP6_A_SLOTS,
  ROP6_LANES,
  ROP6_NETWORK_CANDIDATES,
  rop6EventBitLoc,
  createRoP6GameSwitch,
  makeRoP6MapRecord,
  rop6DFileSize,
  saveRoP6DData,
  loadRoP6DData,
  rop6ASubSize,
  rop6SfAOffset,
  rop6SfAFileSize,
  saveRoP6AFile,
  loadRoP6AFile,
  serializeRoP6Save,
  installRoP6Save,
  writeRoP6Save,
  readRoP6Save,
  // [P6-C01] the native Save-case dispatch (GameUtilSave::Save @0x1f0c20)
  rop6SaveCaseDef,
  rop6B64ToBytes,
  // [P6-C09] the per-episode D-file repository (v2 envelope)
  ROP6_SAVE_FORMAT_V1,
  rop6SaveSlotView,
  rop6DFileName,
  rop6DFileEpisode,
  rop6NormalizeSaveEnvelope,
  readRoP6SaveContinueEpis,
  readRoP6SaveMapTail,
  readRoP6SaveVarsTail,
  readRoP6SaveInvTail,
  removeEpisodeCheckpoint,
  rop6DeleteDFileName,
  rop6LastDSaveInfo,
  rop6SaveGameList,
  rop6SaveGameRead,
  rop6SaveGameWrite,
  rop6SaveGameClear,
  rop6SaveGameSnapshot,
  rop6SaveGameRestore,
  rop6EncodeMapTail,
  // [p6-AJ] the epi lane + the challenge counter geometry
  rop6EpiBitLoc,
  rop6ChallengeCntOff,
  ROP6_GS_EPI_STATE_OFF,
  ROP6_GS_EPI_NUM_OFF,
  ROP6_EPI_ID_MAX,
  ROP6_CHALLENGE_CNT_OFF,
  ROP6_CHALLENGE_CNT_WORDS,
  // [p6-AS] the big-goal array (GetBigGoalIdxByEpiNum @0x1507d8 / InitCurBigGoal @0x152880)
  ROP6_GS_BIGGOAL_OFF,
  ROP6_BIGGOAL_WORDS,
  // [p6-AS] the goal 2-bit pools (GetGoalState @0x1523e0 / GetClearGoalState @0x152458 / SetGoalState @0x152d00)
  ROP6_GS_GOALSTATE_OFF,
  ROP6_GS_CLEARGOAL_OFF,
  ROP6_GOAL_ROWS,
  ROP6_GOAL_POOL_BYTES,
  rop6Goal2BitLoc,
  rop6Goal2BitRead,
  rop6Goal2BitWrite,
  rop6ClearGoalsDirty,
  rop6Challenge2BitRead,
  // [p6-AS step 6] the surface-wave pools (summary @0x32966 / extra @0x31c0a /
  // mission @0x31952+@0x31a1a+@0x31ab1+@0x31b00)
  ROP6_SUMMARY_POOL_BITS,
  ROP6_EXTRA_POOL_BITS,
  ROP6_EXTRA_GS_OFF,
  ROP6_GS_EXTRA_NEWREAD_OFF,
  ROP6_GS_CHALLENGE_NEWREAD_OFF,
  ROP6_MISSION_HINT_ID_OFF,
  ROP6_MISSION_HINT_ID_WORDS,
  ROP6_MISSION_STATE_OFF,
  ROP6_MISSION_STATE_BYTES,
  ROP6_MISSION_NEW_OFF,
  ROP6_MISSION_NEW_BYTES,
  ROP6_MISSION_SMALL_OFF,
  ROP6_MISSION_SMALL_WORDS,
} from '../src/game/rop6/save.js';
import { createRoP6CostumeStore } from '../src/ui/rop6/costume.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const GUEST = path.join(
  ROOT,
  '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32',
);

// The binary loads its PT_LOAD segments at fixed vaddrs. `.text` and `.rodata`
// live inside PT_LOAD #1. For the pinned bytes below we compute the file
// offset from the first PT_LOAD segment.

function elfFirstLoad(bin) {
  const phoff = bin.readUInt32LE(0x1c);
  const phentsize = bin.readUInt16LE(0x2a);
  const phnum = bin.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const base = phoff + i * phentsize;
    const pType = bin.readUInt32LE(base);
    if (pType === 1) {
      const pOffset = bin.readUInt32LE(base + 4);
      const pVaddr = bin.readUInt32LE(base + 8);
      const pFilesz = bin.readUInt32LE(base + 16);
      return { pOffset, pVaddr, pFilesz };
    }
  }
  throw new Error('no PT_LOAD');
}

const BIN = fs.readFileSync(GUEST);
const LOAD = elfFirstLoad(BIN);
const toOff = (va) => va - LOAD.pVaddr + LOAD.pOffset;

// -- 1. the load-bearing bytes the codec encodes, pinned to the binary -------

test('flag store anchors: GS+0x3206c, 0x4e3 bytes, MSB-first bit math (from the real disasm)', () => {
  // GameSwitch::SaveDData @0x153ad5 field order at container offsets:
  //   [0..1] i16 from GS+0x32c; [2..5] i32 from GS+0x330; [6..1256] the bits.
  // The two scalar writes use Int16ToByte_LE @0x193f08 / Int32ToByte_LE @0x193ee0
  // -- both reached via the util singleton @0x953c0c (r7 in the disasm).
  assert.equal(ROP6_GS_EVENT_OFF, 0x3206c);
  assert.equal(ROP6_GS_EVENT_BYTES, 0x4e3);
  assert.equal(ROP6_GS_EVENT_BYTES, 1251);
  assert.equal(ROP6_GS_EVENT_BITS, 10008);

  // The memcpy instruction that copies the table into the D payload:
  //   0x153b10 add.w r1, r8, #0x6c     ; r8 = this + 0x32000 -> GS+0x3206c
  //   0x153b14 movw  r2, #0x4e3
  //   0x153b18 adds  r3, #4            ; running size 6 -> 10 for the copy dest
  //   0x153b1c adds  r0, r5, r3
  //   0x153b1e blx   memcpy
  assert.deepEqual(
    [...BIN.subarray(toOff(0x153b10), toOff(0x153b10) + 4)],
    [0x08, 0xf1, 0x6c, 0x01], // add.w r1, r8, #0x6c
    'SaveDData event source add.w r8,#0x6c',
  );
  assert.deepEqual(
    [...BIN.subarray(toOff(0x153b14), toOff(0x153b14) + 4)],
    [0x40, 0xf2, 0xe3, 0x42], // movw r2, #0x4e3
    'SaveDData event size movw #0x4e3',
  );

  // Load mirror in GameSwitch::LoadDData @0x154149:
  //   0x15417e add.w r3, r8, #0x6c
  //   0x154186 movw r2, #0x4e3
  assert.deepEqual(
    [...BIN.subarray(toOff(0x15417e), toOff(0x15417e) + 4)],
    [0x08, 0xf1, 0x6c, 0x03],
    'LoadDData event dest add.w r8,#0x6c',
  );
  assert.deepEqual(
    [...BIN.subarray(toOff(0x154186), toOff(0x154186) + 4)],
    [0x40, 0xf2, 0xe3, 0x42],
    'LoadDData event size movw #0x4e3',
  );

  // SetSwitchEvent @0x150a09 normalises (value>0?1:0) with `ite le /
  // movle #0 / movgt #1` @0x150a14-1a (trap #1: read with the following
  // two instructions -- no remap):
  //   0x150a14 d4 bf  ->  ite le
  //   0x150a16 00 23  ->  movs r3, #0
  //   0x150a18 01 23  ->  movs r3, #1
  assert.deepEqual([...BIN.subarray(toOff(0x150a14), toOff(0x150a14) + 6)],
    [0xd4, 0xbf, 0x00, 0x23, 0x01, 0x23]);

  // Bit position is MSB-first inside the byte (pack 5 was LSB-first):
  // SetBitSwitch @0x1501b8: after `and r2, r2, #7` it does
  //   0x1501da rsb.w r3, r3, #7        ; r3 = 7 - (id&7)
  //   0x1501de lsls.w r3, r2, r3       ; mask = 1 << (7 - (id&7))
  assert.deepEqual([...BIN.subarray(toOff(0x1501da), toOff(0x1501da) + 4)],
    [0xc3, 0xf1, 0x07, 0x03]);
  // And GetBitSwitch @0x150190: same `rsb.w r0, r0, #7` shift
  assert.deepEqual([...BIN.subarray(toOff(0x1501aa), toOff(0x1501aa) + 4)],
    [0xc0, 0xf1, 0x07, 0x00]);

  // Sanity: the model's placement agrees.
  assert.deepEqual(rop6EventBitLoc(0), { byte: 0, mask: 0x80 });
  assert.deepEqual(rop6EventBitLoc(7), { byte: 0, mask: 0x01 });
  assert.deepEqual(rop6EventBitLoc(8), { byte: 1, mask: 0x80 });
  assert.deepEqual(rop6EventBitLoc(47), { byte: 5, mask: 0x01 });
  assert.deepEqual(rop6EventBitLoc(10007), { byte: 1250, mask: 0x01 });
  // Refusal names the offender and does not crash the caller.
  assert.throws(() => rop6EventBitLoc(10008), /rop6-switchevent-id-oob:10008/);
  assert.throws(() => rop6EventBitLoc(-1), /rop6-switchevent-id-oob:-1/);
  assert.throws(() => rop6EventBitLoc(1.5), /rop6-switchevent-id-oob:1\.5/);
});

test('D-fixed size 0xa54 = sum of the twelve scalars + spans + 1 talent byte', () => {
  // Re-derived by reading every memcpy/mov in GameSwitch::SaveDData @0x153ad5
  // (see report §1). Sum = 2 + 4 + 0x4e3 + 0xbc + 2 + 2 + 0xc8 + 0x97 + 0x4c
  //                    + 2 + 0xe + 0x2ef + 1 = 0xa54
  const sum = 2 + 4 + 0x4e3 + 0xbc + 2 + 2 + 0xc8 + 0x97 + 0x4c + 2 + 0xe + 0x2ef + 1;
  assert.equal(sum, ROP6_D_FIXED);
  // The D-payload size function adds mapset + charpos on top, matching
  // GameSwitch::GetDFileSize @0x153c51 (which calls GetSaveMapSetDataSize @
  // 0x153c2c and GetCharPositionSaveSize @0x151c80 then adds 0xa40 + 0x14).
  // 0xa40 + 0x14 = 0xa54. Pinned against the real instruction bytes:
  assert.deepEqual([...BIN.subarray(toOff(0x153c60), toOff(0x153c60) + 4)],
    [0x05, 0xf5, 0x24, 0x65], // add.w r5, r5, #0xa40
    'GetDFileSize fixed 0xa40');
  assert.equal(BIN[toOff(0x153c64)], 0x14); // adds r5, #0x14
  assert.equal(BIN[toOff(0x153c64) + 1], 0x35);
  // GetSaveMapSetDataSize @0x153c2c returns 0x261*count + 4 (or 4 when
  // arg==false). Pinned: `movw r3,#0x261; mul r0,r3,r0; adds r0,#4`.
  assert.deepEqual([...BIN.subarray(toOff(0x153c3c), toOff(0x153c3c) + 4)],
    [0x40, 0xf2, 0x61, 0x23], // movw r3, #0x261
    'GetSaveMapSetDataSize 0x261');
  assert.equal(ROP6_MAPSET_RECORD_SAVED, 0x261);
});

// -- 2. fresh GameSwitch init defaults, from InitSaveDGameData @0x15354d ------

test('fresh GameSwitch matches the InitSaveDGameData memsets and stores', () => {
  // InitSaveDGameData @0x15354d writes:
  //   memset(GS+0x3206c, 0,    0x4e3)  (event bits)
  //   strh r3, [r4, #0x32c]  with r3 = -1  (headSlot)
  //   str  r3, [r4, #0x330]  with r3 = -1  (headSeq)
  //   memset(GS+0x31084, 0,    0xbc)   (side)
  //   memset(GS+0x32068, 0xff, 2)      (two 0xff bytes)
  //   strb r6, [GS+0x3206a], [GS+0x3206b] (two 0)
  //   memset(GS+0x31374, 0, 0x2ef)    (challenge; [p6-AS step 3]: was 0x3001374, typo)
  const gs = createRoP6GameSwitch();
  assert.equal(gs.headSlot, -1);
  assert.equal(gs.headSeq, -1);
  assert.equal(gs.events.length, 0x4e3);
  assert.ok(gs.events.every((b) => b === 0));
  assert.equal(gs.sideBlock.length, 0xbc);
  assert.ok(gs.sideBlock.every((b) => b === 0));
  assert.deepEqual([...gs.flags68], [0xff, 0xff]);
  assert.deepEqual([...gs.flags6a], [0, 0]);
  assert.equal(gs.challengeInD.length, 0x2ef);
  assert.ok(gs.challengeInD.every((b) => b === 0));
  assert.equal(gs.challenge.length, 0x4b5); // GetSaveChallengeDataSize
  assert.equal(gs.tutorial.length, 0x33); // GetSaveTutorialDataSize
  assert.equal(gs.option.length, 9);
  assert.equal(gs.popupTuto.length, 3);
});

// -- 3. D-lane codec is byte-exact and round-trips the script-written bit ---

test('saveDData tiles to rop6DFileSize; bit written by the store survives save+reload', () => {
  const gs = createRoP6GameSwitch({ charCount: 13 });
  gs.headSlot = 7;
  gs.headSeq = 0x11223344;
  for (let i = 0; i < gs.charPositions.length; i += 1) gs.charPositions[i] = i * 17 - 100;
  gs.mapRecords = [makeRoP6MapRecord(42), makeRoP6MapRecord(4242)];
  gs.mapRecords[0].spans[2].fill(0xa5);
  gs.mapRecords[0].flag = 0x5a;
  gs.mapRecords[1].tail = 0xfeed;
  gs.sideBlock.fill(0x3c);
  gs.block1952[7] = 0xff;
  gs.block1a1a[0x90] = 0xee;
  gs.block1ab1[0x11] = 0x77;
  gs.tailSlot = -1;
  gs.tailBlock.fill(0x21);
  gs.challengeInD[100] = 0xcd; // past the 70-byte goal-pool head (gate AV1l DEFECT 1)
  gs.goalStates[3] = 0xa0; // the modeled head syncs into the leg on save
  gs.talent = 0x9b;
  gs.events.fill(0);
  gs.setSwitchEvent(47, 1); // the famous pack-5 event id, re-derived placement
  gs.setSwitchEvent(10007, 1); // last bit in the table
  gs.setSwitchEvent(0, 5); // value > 0 normalises to set (ite/mov gt)
  gs.setSwitchEvent(1, 0); // value 0 -> clear (no-op on fresh)
  gs.setSwitchEvent(2, -3); // negative -> clear

  const bytes = saveRoP6DData(gs);
  assert.equal(bytes.length, rop6DFileSize(gs));
  // 0xa54 + (4 + 609*2 mapset) + (4 + 4*13 charpos) = 2644 + 1222 + 56 = 3922
  assert.equal(bytes.length, 3922);

  // The event table lives at container offset 6 (after the two head scalars).
  // The bytes there are exactly gs.events, byte for byte.
  const evSlice = bytes.subarray(6, 6 + 0x4e3);
  assert.deepEqual([...evSlice], [...gs.events]);
  // Bit 47 sits at byte 5, mask 0x01 (MSB-first: 7 - (47 & 7) = 0).
  assert.equal(evSlice[5], 0x01);
  assert.equal(evSlice[1250], 0x01); // bit 10007 -> byte 1250, mask 0x01
  assert.equal(evSlice[0], 0x80); // bit 0 -> byte 0, mask 0x80
  assert.equal(evSlice[1] & 0x40, 0); // bit 2 cleared

  // Round trip through LoadDData: fresh store, load the real bytes, deep-equal.
  const back = createRoP6GameSwitch();
  const consumed = loadRoP6DData(back, bytes);
  assert.equal(consumed, bytes.length);
  assert.deepEqual([...back.events], [...gs.events]);
  assert.equal(back.headSlot, gs.headSlot);
  assert.equal(back.headSeq, gs.headSeq);
  assert.deepEqual([...back.sideBlock], [...gs.sideBlock]);
  assert.deepEqual([...back.flags68], [0xff, 0xff]);
  assert.equal(back.block1952[7], 0xff);
  assert.equal(back.block1a1a[0x90], 0xee);
  assert.equal(back.block1ab1[0x11], 0x77);
  assert.equal(back.tailSlot, -1);
  assert.equal(back.challengeInD[100], 0xcd);
  assert.equal(back.challengeInD[3], 0xa0, 'the goal pool head synced into the D leg on save');
  assert.equal(back.goalStates[3], 0xa0, 'LoadDData @0x15425a mirrors the pool head (gate AV1l DEFECT 1)');
  assert.equal(back.talent, 0x9b);
  assert.deepEqual([...back.charPositions], [...gs.charPositions]);
  assert.equal(back.mapRecords.length, 2);
  assert.deepEqual([...back.mapRecords[0].spans[2]], [...gs.mapRecords[0].spans[2]]);
  assert.equal(back.mapRecords[0].flag, 0x5a);
  assert.equal(back.mapRecords[1].id, 4242);
  assert.equal(back.mapRecords[1].tail, 0xfeed);
  // Every event survives the trip.
  assert.equal(back.getSwitchEvent(47), 1);
  assert.equal(back.getSwitchEvent(0), 1);
  assert.equal(back.getSwitchEvent(10007), 1);
  assert.equal(back.getSwitchEvent(2), 0);
});

test('saveDData refusal: truncated input names the offender, does not mutate gs', () => {
  const gs = createRoP6GameSwitch();
  gs.setSwitchEvent(47, 1);
  const bytes = saveRoP6DData(gs);
  const truncated = bytes.subarray(0, 8);
  const gs2 = createRoP6GameSwitch();
  const before = [...gs2.events];
  assert.throws(() => loadRoP6DData(gs2, truncated), /D payload truncated/);
  assert.deepEqual([...gs2.events], before);
});

// -- 4. A file: eight sub-slots, tiling + round trip -------------------------

test('A file: FindSfAOffset slots tile to GetSaveFileSize', () => {
  const gs = createRoP6GameSwitch({ charCount: 13, kSize: 0x180 });
  assert.deepEqual([...ROP6_A_SLOTS],
    ['opt', 'agree', 'popupTuto', 'k', 'lastDSaveInfo', 'challenge', 'tutorial', 'costume']);
  assert.equal(rop6ASubSize(gs, 'opt'), 9);
  assert.equal(rop6ASubSize(gs, 'agree'), 4);
  assert.equal(rop6ASubSize(gs, 'popupTuto'), 3);
  assert.equal(rop6ASubSize(gs, 'k'), 0x180 + 8); // +8 reserve (FindSfAOffset @0x19bc2c)
  assert.equal(rop6ASubSize(gs, 'lastDSaveInfo'), 13);
  assert.equal(rop6ASubSize(gs, 'challenge'), 0x4b5);
  assert.equal(rop6ASubSize(gs, 'tutorial'), 0x33);
  assert.equal(rop6ASubSize(gs, 'costume'), 4 + 16 * 13); // GetUserCosDataSize @0x151e01
  // Offsets chain: each sub-slot is 1 flag byte + payload.
  let off = 0;
  for (const s of ROP6_A_SLOTS) {
    assert.equal(rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(s)), off);
    off += 1 + rop6ASubSize(gs, s);
  }
  assert.equal(rop6SfAFileSize(gs), off);
});

test('A file round trip: opt bytes and costume vectors survive', () => {
  const gs = createRoP6GameSwitch({ charCount: 13, kSize: 0x100 });
  gs.option.set([1, 40, 60, 1, 100, 1, 1, 0xde, 0xad]); // bg=40, eff=60, voice=100
  gs.agree = 42;
  gs.popupTuto.set([0, 1, 0]);
  gs.kData.fill(0x33);
  gs.lastDSave = { epi: 5, flag: 2, timestamp: 0x1122334455 };
  gs.challenge.fill(0x7e);
  gs.tutorial.fill(0x21);
  for (let i = 0; i < 13; i += 1) {
    gs.costume.wear[i] = -i;
    gs.costume.buy[i] = i + 1000;
  }
  const bytes = saveRoP6AFile(gs);
  assert.equal(bytes.length, rop6SfAFileSize(gs));
  // Every sub-slot has a 1 flag byte at its offset.
  for (const slot of ROP6_A_SLOTS) {
    const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
    assert.equal(bytes[off], 1, `A/${slot} flag byte`);
  }
  const back = createRoP6GameSwitch({ charCount: 13, kSize: 0x100 });
  loadRoP6AFile(back, bytes);
  assert.deepEqual([...back.option], [...gs.option]);
  assert.equal(back.agree, 42);
  assert.deepEqual([...back.popupTuto], [0, 1, 0]);
  assert.deepEqual([...back.kData], [...gs.kData]);
  assert.equal(back.lastDSave.epi, 5);
  assert.equal(back.lastDSave.flag, 2);
  assert.equal(back.lastDSave.timestamp, 0x1122334455);
  assert.ok(back.challenge.every((b) => b === 0x7e));
  assert.ok(back.tutorial.every((b) => b === 0x21));
  assert.deepEqual([...back.costume.wear], [...gs.costume.wear]);
  assert.deepEqual([...back.costume.buy], [...gs.costume.buy]);
});

// -- 5. envelope + injected storage ------------------------------------------

function memStorage() {
  const map = new Map();
  return {
    setItem: (k, v) => map.set(k, v),
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    keys: () => [...map.keys()],
  };
}

test('envelope + storage: roomofprey6 namespace, foreign refuse, full bit round trip', () => {
  const gs = createRoP6GameSwitch({ charCount: 4, kSize: 0x40 });
  gs.setSwitchEvent(47, 1);
  const vmBlob = Uint8Array.from([1, 2, 3, 4]);
  const storage = memStorage();
  const keys = writeRoP6Save(storage, gs, vmBlob, 999);
  assert.deepEqual(keys, [`${ROP6_SAVE_NS}save`]);
  assert.ok(keys.every((k) => k.startsWith('roomofprey6.')));
  const { gs: back, vm, missing } = readRoP6Save(storage, { charCount: 4, kSize: 0x40 });
  assert.equal(missing, null);
  assert.equal(back.getSwitchEvent(47), 1);
  assert.deepEqual([...vm], [...vmBlob]);
  // Foreign envelope refuses by name and does not crash the caller.
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.throws(() => readRoP6Save(storage), /foreign/);
  storage.setItem(`${ROP6_SAVE_NS}save`, 'not json {{{');
  assert.throws(() => readRoP6Save(storage), /not JSON/);
  // Missing file -> { gs: null } without throwing.
  const fresh = memStorage();
  assert.equal(readRoP6Save(fresh).gs, null);
  // serializeRoP6Save/installRoP6Save is a pure pair (JSON round trip).
  const env = serializeRoP6Save(gs, vmBlob, 7);
  assert.equal(env.format, ROP6_SAVE_FORMAT);
  assert.equal(rop6SaveSlotView(env).vmFormat, ROP6_PLAY_POS_FORMAT);
  const s2 = installRoP6Save(JSON.parse(JSON.stringify(env)), { charCount: 4, kSize: 0x40 });
  assert.equal(s2.gs.getSwitchEvent(47), 1);
  assert.deepEqual([...s2.vm], [...vmBlob]);
});

// -- 6. lane ledger + network candidates ------------------------------------

test('twelve lanes: every row cites an address and a size or a "not a lane" reason', () => {
  // [p6-AJ] TWELVE rows: the Round-1 set (A/D/E/Opt/Agree/PopupTuto/K/
  // LastDSave/Challenge/Tutorial/Costume) + the PORT's Epi lane. The episode
  // NUMBER is native (K leg @0x1517ca copies [GS+6]), but the 2-bit STATE at
  // [GS+0x32550, 0x32938) is covered by NO copy leg of either file (every D/K/
  // challenge leg enumerated — see save.js ROP6_GS_EPI_STATE_OFF's block), so
  // the port carries it in the envelope, exactly as it carries the position
  // record. E is the dispatcher -- the report calls it out.
  const names = ROP6_LANES.map((r) => r.lane);
  assert.deepEqual([...names].sort(),
    ['A', 'Agree', 'Challenge', 'Costume', 'D', 'E', 'Epi', 'K', 'LastDSaveInfo',
      'Opt', 'PopupTuto', 'Tutorial'].sort());
  for (const row of ROP6_LANES) {
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.writer), `${row.lane} writer cites no address`);
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.reader), `${row.lane} reader cites no address`);
    assert.ok(row.size.length > 0, `${row.lane} needs a size`);
    if (row.dispatcher) continue;
    assert.equal(row.local, true, `${row.lane} must be local`);
  }
  // The dispatcher is NOT a payload lane (its file is null); the Epi lane is
  // the PORT envelope's, never a native file (file: null, port: true).
  assert.equal(ROP6_LANES.find((r) => r.lane === 'E').file, null);
  assert.equal(ROP6_LANES.find((r) => r.lane === 'Epi').file, null);
  assert.equal(ROP6_LANES.find((r) => r.lane === 'Epi').port, true);
  // The eight A-sub-slot lanes carry their slot index.
  const subLanes = ROP6_LANES.filter((r) => r.file === 'A' && typeof r.sub === 'number');
  assert.equal(subLanes.length, 8);
  assert.deepEqual([...subLanes.map((r) => r.sub)].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('network check: every candidate has a proven LOCAL writer', () => {
  // The p5 trap #3 shape: for each "looks server-fed" name, the local writer
  // was hunted first. This asserts the hunt produced a result -- it never
  // asserts "no network" (the engine has other networked classes).
  for (const row of ROP6_NETWORK_CANDIDATES) {
    assert.ok(row.verdict.length > 0);
    if (row.name.includes('ServerData::GetSwitchClearChapter')) continue; // removed
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.localWriter),
      `${row.name}: no local writer cited (trap #3 not cleared)`);
    assert.ok(/@0x[0-9a-f]{5,}/i.test(row.savedBy),
      `${row.name}: save path not cited`);
  }
});

// -- 7. xref-verified leg count ----------------------------------------------

test('the loop legs have the callers the report cites (xref counts)', () => {
  // SetSwitchEvent @0x150a09 has ONE caller: bl @0x14aa40 inside
  // GameScript::SetThreadFunc (the op195 handler). GetSwitchEvent @0x150a25 has
  // ONE: bl @0x148472 inside GameScript::CheckEvent+0x22. GameSwitch::SaveDData
  // @0x153ad5 has ONE caller: bl @0x19be1e inside GameUtilSave::SaveDData.
  // Each is verified in the report via the branch scanner (thumb, halfword).
  // Here we assert the model anchors to the same addresses the scanner reports.
  assert.equal(ROP6_GS_ADDR.setSwitchEvent, 0x150a09);
  assert.equal(ROP6_GS_ADDR.getSwitchEvent, 0x150a25);
  assert.equal(ROP6_GS_ADDR.saveDData, 0x153ad5);
  assert.equal(ROP6_GS_ADDR.loadDData, 0x154149);
  assert.equal(ROP6_GS_ADDR.pInstance, 0x9537e0);
});

// -- 4b. [p6-W] the COSTUME lane settles to the NATIVE layout (S-touch handoff) --

test('costume lane: header = charCount (not wear.length), 2 i32 words per character, fresh wear 0 / buy -1', () => {
  const gs = createRoP6GameSwitch({ charCount: 3 });
  assert.equal(gs.costume.wear.length, 6, 'i32[2*charCount] wear (GetCosData index a + 2i @0x151ede)');
  assert.equal(gs.costume.buy.length, 6, 'i32[2*charCount] buy');
  assert.ok(gs.costume.wear.every((v) => v === 0), 'fresh wear memset 0 @0x151e6a');
  assert.ok(gs.costume.buy.every((v) => v === -1), 'fresh buy memset 0xff = -1 @0x151e72');
  const bytes = saveRoP6AFile(gs);
  const off = rop6SfAOffset(gs, 7);
  const lane = bytes.subarray(off + 1, off + 1 + rop6ASubSize(gs, 'costume'));
  const dv = new DataView(lane.buffer, lane.byteOffset, lane.byteLength);
  assert.equal(dv.getInt32(0, true), 3, 'the header is charCount (SaveCosData bl GetCharCnt @0x151db0), NOT wear.length');
  assert.equal(lane.length, 4 + 16 * 3, 'GetUserCosDataSize @0x151e01: lsls #4 / adds #4');
  // BYTE-IDENTICAL to the screen lane's own encodeLane (costume.js claimed it IS
  // the native layout — settled from SaveCosData @0x151da8: the save now matches).
  const ui = createRoP6CostumeStore({ charCount: 3 });
  assert.deepEqual(Array.from(lane), Array.from(ui.encodeLane()), 'save.js lane == costume.js encodeLane, byte for byte');
  const back = createRoP6GameSwitch({ charCount: 3 });
  loadRoP6AFile(back, bytes);
  assert.deepEqual([...back.costume.wear], [...gs.costume.wear]);
  assert.deepEqual([...back.costume.buy], [...gs.costume.buy]);
  assert.deepEqual(ui.decodeLane(lane), { charCount: 3 });
});

test('costume lane: a store the native writer could not produce is refused by name, never resized', () => {
  const gs = createRoP6GameSwitch({ charCount: 2 });
  gs.costume.wear = new Int32Array(3); // odd — not 2*charCount
  assert.throws(() => rop6ASubSize(gs, 'costume'), /2\*charCount/);
  gs.costume.wear = new Int32Array(4);
  gs.costume.buy = new Int32Array(2); // lengths disagree
  assert.throws(() => saveRoP6AFile(gs), /not 2N\/2N/);
});

// -- 8. [p6-AJ] the epi lane: bytes, guards, bit order, persistence ----------

test('epi lane anchors: the IngameEvent/episode words pinned to real bytes', () => {
  // IngameEvent::ChangeMap @0x15f30c: `movs r4,#1; strb r4,[r0,#4]` — the
  // one-shot arm on [IngameEvent+4] (Singleton @0x9537e4), UNCONDITIONAL.
  assert.deepEqual([...BIN.subarray(toOff(0x15f30a), toOff(0x15f30a) + 4)], [0x01, 0x24, 0x04, 0x71]);
  // IngameEvent::ExitEvent @0x15f324: `strb r1,[r0,#4]` then @0x15f326 `bx lr`.
  assert.deepEqual([...BIN.subarray(toOff(0x15f324), toOff(0x15f324) + 4)], [0x01, 0x71, 0x70, 0x47]);
  // IngameEvent::Proc clears @0x165100: `movs r3,#0; strb r3,[r4,#4]` — one shot.
  assert.deepEqual([...BIN.subarray(toOff(0x165100), toOff(0x165100) + 4)], [0x00, 0x23, 0x23, 0x71]);
  // GameSwitch::SetCurEpisodeIdx @0x15079c: `strh r1,[r0,#6]; bx lr` — [GS+6].
  assert.deepEqual([...BIN.subarray(toOff(0x15079c), toOff(0x15079c) + 4)], [0xc1, 0x80, 0x70, 0x47]);
  // Fresh [GS+6] = -1: InitSaveCompareDGameData @0x1507a0 `mov.w r1,#-1` + tail b.w.
  assert.deepEqual([...BIN.subarray(toOff(0x1507a0), toOff(0x1507a0) + 6)], [0x4f, 0xf0, 0xff, 0x31, 0xff, 0xf7]);
  // The episode-word K leg: @0x1517ca `ldrsh r1,[r6,#6]` feeds Int32ToByte.
  assert.deepEqual([...BIN.subarray(toOff(0x1517ca), toOff(0x1517ca) + 4)], [0xb6, 0xf9, 0x06, 0x10]);
  // SetEpiState base: @0x152e8a `add.w r1,r5,#0x32000` + @0x152e90 `add.w r1,r1,#0x550`
  // -> GS+0x32550 EXACT, consumed by the FLSecureVal setter @0x150238 (@0x152e98 bl).
  assert.deepEqual([...BIN.subarray(toOff(0x152e8a), toOff(0x152e8a) + 4)], [0x05, 0xf5, 0x48, 0x31]);
  assert.equal(0x32000 + 0x550, ROP6_GS_EPI_STATE_OFF);
  // The guards, per access direction (trap #1 read with the branch legs):
  // GetEpiState @0x152c88 `cmp #0xc7; bhi -1` (UNSIGNED) @0x152c88-8c.
  assert.deepEqual([...BIN.subarray(toOff(0x152c88), toOff(0x152c88) + 4)], [0xc7, 0x29, 0x0a, 0x46]);
  assert.equal(BIN[toOff(0x152c8d)], 0xd8); // bhi (second halfword byte)
  // SetEpiState @0x152e70 `cmp #0xc7; bls` (SIGNED) — the footgun the port refuses for id < 0.
  assert.deepEqual([...BIN.subarray(toOff(0x152e70), toOff(0x152e70) + 2)], [0xc7, 0x29]);
  assert.equal(BIN[toOff(0x152e7b)], 0xd9); // bls (second halfword byte)
  // The 2-bit lane is MSB-FIRST: raw getter @0x150146 `rsb r0,r0,#3` + @0x15014a `lsls r0,#1`.
  assert.deepEqual([...BIN.subarray(toOff(0x150146), toOff(0x150146) + 6)], [0xc0, 0xf1, 0x03, 0x00, 0x40, 0x00]);
  // The challenge counter word: AddChallengeCnt @0x1511ba `add.w r3,r4,#0xc600` +
  // @0x1511c0 `add.w r3,#0x128` -> (id + 0xc728) << 2 + [r3,#4] = GS+0x31ca4 + 4*id,
  // and SaveChallengeData leg 2 copies 0x320 from GS+0x31ca4 (@0x150450 movw 0x1ca4).
  assert.deepEqual([...BIN.subarray(toOff(0x1511ba), toOff(0x1511ba) + 6)], [0x04, 0xf5, 0x46, 0x43, 0x0c, 0x99]);
  assert.equal(0xc600 + 0x128, 0xc728);
  assert.equal(4 * 0xc728 + 4, 0x31ca4);
  assert.deepEqual([...BIN.subarray(toOff(0x150450), toOff(0x150450) + 4)], [0x41, 0xf6, 0xa4, 0x41]); // movw r1,#0x1ca4
  assert.equal(ROP6_CHALLENGE_CNT_OFF + 4 * ROP6_CHALLENGE_CNT_WORDS, 0x33 + 0x320, 'the counter array IS leg 2, exactly 0x320 wide');
  // And the enumeration's near-miss: the ONLY copy touching the array's door is the
  // K lane's ONE byte at GS+0x3254f — @0x1517e8 movw #0x254f, @0x1517ec movt #3.
  assert.deepEqual([...BIN.subarray(toOff(0x1517e8), toOff(0x1517e8) + 8)], [0x42, 0xf2, 0x4f, 0x52, 0xc0, 0xf2, 0x03, 0x02]);
  assert.equal(0x32000 + 0x54f + 1, ROP6_GS_EPI_STATE_OFF, 'the state array starts EXACTLY one byte past the last copied byte');
});

test('epi lane behaviour: guards, MSB-first pairs, the answer==2 skip, refuses not crashes', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.epiNum, -1, 'fresh [GS+6] = -1 (@0x1507a0)');
  assert.equal(gs.getEpiState(0), 0);
  assert.equal(gs.getEpiState(-1), -1, 'UNSIGNED bhi @0x152c8c — negatives answer -1');
  assert.equal(gs.getEpiState(200), -1, 'id > 0xc7 @0x152c8c');
  // MSB-first: id 0 owns bits 7:6 of value byte 0, id 3 owns bits 1:0 (id>>2 = 20
  // entries apart, same as the 0x32550 + 20*(id>>2) + 0x10 addressing).
  assert.deepEqual(rop6EpiBitLoc(0), { byte: 0, mask: 0xc0 });
  assert.deepEqual(rop6EpiBitLoc(3), { byte: 0, mask: 0x03 });
  assert.deepEqual(rop6EpiBitLoc(4), { byte: 1, mask: 0xc0 });
  assert.equal(gs.setEpiState(0, 3, 0).written, true);
  assert.equal(gs.epiStates[0], 0xc0);
  assert.equal(gs.getEpiState(0), 3);
  assert.equal(gs.setEpiState(1, 2, 0).written, true);
  assert.equal(gs.getEpiState(1), 2, 'neighbour pair independent');
  // The paid-unlock skip @0x152e86: old > 1 and answer == 2 -> NO write.
  const skip = gs.setEpiState(0, 2, 2);
  assert.equal(skip.written, false);
  assert.equal(skip.old, 3, 'the better state is reported and KEPT');
  // old <= 1 always writes; old > 1 with answer != 2 writes.
  assert.equal(gs.setEpiState(0, 3, 0).written, true);
  // Negative ids refuse BY NAME (the signed bls would index 20 bytes low).
  assert.match(gs.setEpiState(-1, 3, 0).refused, /0x152e7a/);
  assert.match(gs.setEpiState(5, 9, 0).refused, /2-bit/);
  // The challenge counter rides gs.challenge (A-leg 2), i32 LE at 0x33 + 4*id.
  assert.equal(gs.addChallengeCnt(7, 1).next, 1);
  assert.equal(gs.addChallengeCnt(7, 4).next, 5);
  const dv = new DataView(gs.challenge.buffer, gs.challenge.byteOffset, gs.challenge.byteLength);
  assert.equal(dv.getInt32(rop6ChallengeCntOff(7), true), 5);
  assert.match(gs.addChallengeCnt(200, 1).refused ?? gs.addChallengeCnt(-1, 1).refused, /rop6-challenge-cnt-id-/);
});

test('epi envelope: round-trips through the save key; foreign/absent epi never corrupts', () => {
  const gs = createRoP6GameSwitch({ charCount: 1 });
  gs.setCurEpisodeIdx(3);
  gs.setEpiState(2, 3, 0);
  gs.setSwitchEvent(47, 1);
  gs.addChallengeCnt(9, 1);
  // [P6-C09] the v1 projection: this test edits `epi` and expects the D to still
  // load, so it drives a v1 envelope (which migrates at read time).
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array([1, 2, 3]), 1234));
  assert.equal(env.epi.n, 3);
  assert.equal(env.epi.s.length, 68, '50 bytes base64');
  const { gs: back, vm } = installRoP6Save(JSON.stringify(env));
  assert.equal(back.epiNum, 3);
  assert.equal(back.getEpiState(2), 3);
  assert.equal(back.getSwitchEvent(47), 1);
  assert.equal(new DataView(back.challenge.buffer, back.challenge.byteOffset, back.challenge.byteLength).getInt32(rop6ChallengeCntOff(9), true), 1);
  assert.deepEqual([...vm], [1, 2, 3]);
  // An envelope WITHOUT the epi field (pre-p6-AJ save data) restores fresh.
  const legacy = { ...env };
  delete legacy.epi;
  const back2 = installRoP6Save(JSON.stringify(legacy)).gs;
  assert.equal(back2.epiNum, -1);
  assert.equal(back2.getEpiState(2), 0);
  assert.equal(back2.getSwitchEvent(47), 1, 'the native lanes still load');
  // A malformed epi blob (wrong length) is ignored, never a throw, never a partial write.
  const broken = { ...env, epi: { n: 'x', s: 'AAAA' } };
  const back3 = installRoP6Save(JSON.stringify(broken)).gs;
  assert.equal(back3.epiNum, -1);
  assert.equal(back3.getEpiState(2), 0);
  // And the localStorage envelope end to end.
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  writeRoP6Save(storage, gs, new Uint8Array([7]), 5);
  const read = readRoP6Save(storage);
  assert.equal(read.gs.epiNum, 3);
  assert.equal(read.gs.getEpiState(2), 3);
});

test('big-goal lane: GetBigGoalIdxByEpiNum @0x1507d8 guards UNSIGNED and InitCurBigGoal @0x152880 clears all six legs (incl. the 0xc8 tail the salvage missed)', () => {
  assert.equal(ROP6_GS_BIGGOAL_OFF, 0xc, 'i32[200] at GS+0xc (ldr [r0,#0xc] @0x1507e4)');
  assert.equal(ROP6_BIGGOAL_WORDS, 200, 'guard #0xc7 @0x1507da');
  const gs = createRoP6GameSwitch({ charCount: 0 });
  assert.equal(gs.getBigGoalIdxByEpiNum(0), 0, 'fresh = bss zero (the K lane persists it)');
  assert.equal(gs.getBigGoalIdxByEpiNum(-1), -1, 'the itet-else leg answers -1 for negatives (@0x1507e0)');
  assert.equal(gs.getBigGoalIdxByEpiNum(200), -1, '...and past 0xc7 (the cmp is UNSIGNED ls @0x1507da)');
  assert.equal(gs.getBigGoalIdxByEpiNum(199), 0, 'in-band edge reads');
  // poison every cleared region, then run the enable leg with [GS+6] = 5.
  gs.epiNum = 5;
  gs.bigGoal[5] = 41;
  gs.block1a1a.fill(7);
  gs.block1ab1.fill(7);
  gs.block1952.fill(7);
  gs.tailBlock.fill(7);
  const done = gs.initCurBigGoal(true);
  assert.deepEqual(done, { cleared: true, epi: 5 });
  assert.ok(gs.block1a1a.every((v) => v === 0), 'memset GS+0x31a1a,0,0x97 @0x152886-@0x152894');
  assert.ok(gs.block1ab1.every((v) => v === 0), 'memset GS+0x31ab1,0,0x4c @0x152898-@0x1528a6');
  assert.equal(gs.tailSlot, -1, 'strh -1 @GS+0x31afe @0x1528ba');
  assert.ok(gs.tailBlock.every((v) => v === 0xff), 'memset GS+0x31b00,0xff,0xe @0x1528bc-@0x1528d2');
  assert.ok(gs.block1952.every((v) => v === 0xff), 'memset GS+0x31952,0xff,0xc8 — the TAIL leg @0x1528d6-@0x1528e8 (veneer @0x502cb0 -> memset @0x10e1b8)');
  assert.equal(gs.bigGoal[5], -1, 'str -1,[GS+0xc + 4*epi] @0x1528d0');
  assert.equal(gs.getBigGoalIdxByEpiNum(5), -1, '...visible through the reader');
  // the enable-0 leg skips the two zero-clears but runs the rest (cbz @0x152884).
  gs.block1a1a.fill(7);
  gs.block1ab1.fill(7);
  gs.block1952.fill(7);
  gs.epiNum = 6;
  gs.bigGoal[6] = 9;
  gs.initCurBigGoal(false);
  assert.ok(gs.block1a1a.every((v) => v === 7), 'enable 0: the 0x97 clear is skipped');
  assert.ok(gs.block1ab1.every((v) => v === 7), 'enable 0: the 0x4c clear is skipped');
  assert.ok(gs.block1952.every((v) => v === 0xff), 'enable 0: the tail clear still runs (unconditional)');
  assert.equal(gs.bigGoal[6], -1);
  // the footgun: [GS+6] = -1 would index four bytes BELOW the array
  // (@0x1528cc add.lsl#2) — refused BY NAME, never a corrupt write; the
  // clears still ran (the native sequence has no early return).
  gs.epiNum = -1;
  gs.block1952.fill(7);
  const bad = gs.initCurBigGoal(true);
  assert.equal(bad.cleared, true);
  assert.match(String(bad.refused), /rop6-initcurbigoal-epi--1/);
  assert.ok(gs.block1952.every((v) => v === 0xff), 'the tail clear ran before the refusal');
});

// -- 8. [p6-AS] the goal 2-bit pools + SetGoalState (H-AX2/H-AU2) --------------

test('goal pool anchors: the op220/op223 call sites, the 2-bit math, the K leg (pinned bytes)', () => {
  // op220's case @0x14a702: idx = s16@8 (`ldrsh r1,[sp,#0x68]` @0x14a714),
  // state 1 (`movs r2,#1` @0x14a718), `bl SetGoalState @0x152d00` @0x14a720.
  // op223's case @0x14a63a: same fetch @0x14a64c, state 2 (`movs r2,#2`
  // @0x14a652), `bl SetGoalState` @0x14a658.
  assert.deepEqual([...BIN.subarray(toOff(0x14a718), toOff(0x14a718) + 2)], [0x01, 0x22], 'op220 state 1');
  assert.deepEqual([...BIN.subarray(toOff(0x14a720), toOff(0x14a720) + 4)], [0x08, 0xf0, 0xee, 0xfa], 'op220 bl SetGoalState');
  assert.deepEqual([...BIN.subarray(toOff(0x14a652), toOff(0x14a652) + 2)], [0x02, 0x22], 'op223 state 2');
  assert.deepEqual([...BIN.subarray(toOff(0x14a658), toOff(0x14a658) + 4)], [0x08, 0xf0, 0x52, 0xfb], 'op223 bl SetGoalState');
  assert.deepEqual([...BIN.subarray(toOff(0x14a64c), toOff(0x14a64c) + 2)], [0xbd, 0xf9], 'idx = ldrsh [sp,#0x68] (SIGNED)');
  // SetGoalState @0x152d00's lane calls: Set2BitSwitch @0x152d3c,
  // GetClearGoalState @0x152d76, SetClearGoalState @0x152d94, InitCurBigGoal
  // @0x152dea (the state-2/type-0 leg).
  assert.deepEqual([...BIN.subarray(toOff(0x152d3c), toOff(0x152d3c) + 4)], [0xfd, 0xf7, 0x0c, 0xfa], 'bl Set2BitSwitch @0x150158');
  assert.deepEqual([...BIN.subarray(toOff(0x152d76), toOff(0x152d76) + 4)], [0xff, 0xf7, 0x6f, 0xfb], 'bl GetClearGoalState @0x152458');
  assert.deepEqual([...BIN.subarray(toOff(0x152d94), toOff(0x152d94) + 4)], [0xff, 0xf7, 0x42, 0xfb], 'bl SetClearGoalState @0x15241c');
  assert.deepEqual([...BIN.subarray(toOff(0x152dea), toOff(0x152dea) + 4)], [0xff, 0xf7, 0x49, 0xfd], 'bl InitCurBigGoal @0x152880');
  // the state-1/type-0 stores: strh idx,[GS+0x31afe] @0x152e1c and THE
  // positive writer str idx,[GS+0xc+4*epi] @0x152e26.
  assert.deepEqual([...BIN.subarray(toOff(0x152e1c), toOff(0x152e1c) + 2)], [0xec, 0x52], 'strh r4,[r5,r3]');
  assert.deepEqual([...BIN.subarray(toOff(0x152e26), toOff(0x152e26) + 2)], [0xdc, 0x60], 'str r4,[r3,#0xc]');
  // Get2BitSwitch @0x15012c's MSB-first shift: `rsb.w r0,r0,#3` @0x150146
  // then `lsls r0,r0,#1` @0x15014a — shift = (3-pair)*2.
  assert.deepEqual([...BIN.subarray(toOff(0x150146), toOff(0x150146) + 4)], [0xc0, 0xf1, 0x03, 0x00], 'rsb.w r0,r0,#3');
  assert.deepEqual([...BIN.subarray(toOff(0x15014a), toOff(0x15014a) + 2)], [0x40, 0x00], 'lsls r0,r0,#1');
  // the K lane pins.
  assert.equal(ROP6_GS_GOALSTATE_OFF, 0x31374);
  assert.equal(ROP6_GS_CLEARGOAL_OFF, 0x31663);
  assert.equal(ROP6_GOAL_ROWS, 278);
  assert.equal(ROP6_GOAL_POOL_BYTES, 70);
  // SaveKData's `0x2ef@GS+0x31663` leg: `movw r1,#0x1663; movt r1,#3`
  // @0x151836-40, `movw r2,#0x2ef` @0x151844.
  assert.deepEqual([...BIN.subarray(toOff(0x151836), toOff(0x151836) + 8)],
    [0x41, 0xf2, 0x63, 0x61, 0xc0, 0xf2, 0x03, 0x01], 'K leg base GS+0x31663');
  assert.deepEqual([...BIN.subarray(toOff(0x151844), toOff(0x151844) + 4)],
    [0x40, 0xf2, 0xef, 0x22], 'K leg size 0x2ef');
});

test('goal 2-bit pools: MSB-first geometry, pair isolation, the guards', () => {
  // geometry: byte = id>>2, shift = (3-pair)*2 (the @0x150146-4a pair).
  assert.deepEqual(rop6Goal2BitLoc(0), { byte: 0, shift: 6 });
  assert.deepEqual(rop6Goal2BitLoc(3), { byte: 0, shift: 0 });
  assert.deepEqual(rop6Goal2BitLoc(4), { byte: 1, shift: 6 });
  assert.deepEqual(rop6Goal2BitLoc(277), { byte: 69, shift: 4 });
  assert.throws(() => rop6Goal2BitLoc(-1), /rop6-goal-id-oob/);
  assert.throws(() => rop6Goal2BitLoc(278), /rop6-goal-id-oob/);
  // pair isolation inside one byte: ids 0..3 share byte 0 as 0bVVVVVVVV.
  const pool = new Uint8Array(ROP6_GOAL_POOL_BYTES);
  rop6Goal2BitWrite(pool, 0, 1);
  rop6Goal2BitWrite(pool, 1, 2);
  rop6Goal2BitWrite(pool, 2, 3);
  rop6Goal2BitWrite(pool, 3, 1);
  assert.equal(pool[0], 0x6d, '01 10 11 01');
  assert.equal(pool[1], 0);
  rop6Goal2BitWrite(pool, 1, 0);
  assert.equal(pool[0], 0x4d, 'clearing id 1 keeps its neighbors');
  for (const id of [0, 1, 2, 3]) assert.equal(rop6Goal2BitRead(pool, id), [1, 0, 3, 1][id]);
  assert.equal(rop6Goal2BitRead(pool, 277), 0);
  // the getter guards (GetGoalState @0x1523e8/@0x1523fa, GetClearGoalState
  // @0x152460/@0x152472): idx<0 / >=278 -> -1, never a throw.
  const gs = createRoP6GameSwitch({});
  for (const bad of [-1, -300, 278, 999, NaN, 1.5, 'x', null]) {
    assert.equal(gs.getGoalState(bad), -1, `getGoalState(${String(bad)})`);
    assert.equal(gs.getClearGoalState(bad), -1, `getClearGoalState(${String(bad)})`);
  }
  assert.equal(gs.getGoalState(0), 0, 'fresh reads 0 (bss)');
  assert.equal(gs.getClearGoalState(277), 0);
  // the setter guards are SILENT no-ops (SetClearGoalState @0x152426-3a).
  assert.equal(gs.setClearGoalState(-1, 2), false);
  assert.equal(gs.setClearGoalState(278, 2), false);
  assert.ok(gs.clearGoals.every((v) => v === 0), 'no write landed');
  assert.equal(gs.setClearGoalState(101, 2), true);
  assert.equal(gs.getClearGoalState(101), 2);
});

test('SetGoalState: the type-0 state-1 leg (Init gate, strh, THE str, the latch)', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  const legs = gs.setGoalState(101, 1, 0);
  assert.equal(legs.skipped, null);
  assert.equal(legs.goalBit, true, 'Set2BitSwitch(GS+0x31374) @0x152d3c');
  assert.equal(gs.getGoalState(101), 1);
  assert.equal(legs.init, true, '[GS+0x31afe]=-1 (fresh) != 101 -> InitCurBigGoal @0x152e0c');
  assert.equal(legs.slot, 101, 'strh @0x152e1c');
  assert.equal(gs.tailSlot, 101);
  assert.deepEqual(legs.bigGoal, { epi: 1, idx: 101 }, 'str @0x152e26');
  assert.equal(gs.bigGoal[1], 101);
  assert.deepEqual(legs.clear, { from: 0, to: 1 }, 'the latch @0x152d94');
  assert.equal(gs.getClearGoalState(101), 1);
  // the flag-0 gate: same state twice is a TOTAL no-op (@0x152dcc-2d8).
  gs.bigGoal[1] = 77;
  const again = gs.setGoalState(101, 1, 0);
  assert.equal(again.skipped, 'same');
  assert.equal(gs.bigGoal[1], 77, 'nothing re-ran');
  assert.equal(gs.getClearGoalState(101), 1);
  // the Init-skip: [GS+0x31afe]==idx skips InitCurBigGoal (@0x152e08 beq)
  // but the strh/str still run.
  const gs2 = createRoP6GameSwitch({});
  gs2.epiNum = 0;
  gs2.tailSlot = 41;
  const sk = gs2.setGoalState(41, 1, 0);
  assert.equal(sk.init, false);
  assert.equal(gs2.bigGoal[0], 41);
  assert.equal(gs2.tailSlot, 41);
});

test('SetGoalState: the epi<0 footgun refuses named, the other legs still run', () => {
  const gs = createRoP6GameSwitch({}); // epiNum fresh -1
  const legs = gs.setGoalState(41, 1, 0);
  assert.match(String(legs.bigGoal.refused), /rop6-setgoalstate-epi--1/);
  assert.equal(gs.bigGoal[0], 0, 'no corrupt write below the array');
  assert.equal(legs.slot, 41, 'strh @0x152e1c still ran (no early return)');
  assert.deepEqual(legs.clear, { from: 0, to: 1 }, 'the clear tail still ran');
  assert.equal(gs.getGoalState(41), 1, 'the 2-bit write still ran');
});

test('SetGoalState: state 2 on type-0 clears to -1 and latches 2; the latch never downgrades', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  gs.setGoalState(101, 1, 0);
  assert.equal(gs.bigGoal[1], 101);
  const done = gs.setGoalState(101, 2, 0);
  assert.equal(done.init, true, 'InitCurBigGoal @0x152dea');
  assert.deepEqual(done.bigGoal, { epi: 1, idx: -1 }, 'str -1 @0x1528d0');
  assert.equal(gs.bigGoal[1], -1);
  assert.equal(gs.tailSlot, -1, 'strh -1 @0x1528ba');
  assert.deepEqual(done.clear, { from: 1, to: 2 });
  assert.equal(gs.getClearGoalState(101), 2);
  // op220 AFTER op223: the flag-0 gate passes (goal-state 2 != 1), the
  // pointer re-arms (native-faithful — only the CLEAR latches)...
  const re = gs.setGoalState(101, 1, 0);
  assert.equal(re.skipped, null);
  assert.equal(gs.bigGoal[1], 101, 'the str re-armed the pointer');
  assert.deepEqual(re.clear, { kept: 2, why: 'frozen' }, 'cur>1 keeps @0x152d86-88');
  assert.equal(gs.getClearGoalState(101), 2, 'the latch never downgrades');
});

test('SetGoalState: type-1 rows latch the clear pool and touch NOTHING else', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const arm = gs.setGoalState(7, 1, 1);
  assert.equal(arm.init, false);
  assert.equal(arm.slot, null);
  assert.equal(arm.bigGoal, null, 'no str (the type-1 legs append small/hint pools only — H-CD1 Anchor B @0x152e52/@0x152e5a)');
  assert.deepEqual(arm.clear, { from: 0, to: 1 });
  assert.equal(gs.bigGoal[0], 0);
  assert.equal(gs.tailSlot, -1, 'fresh -1 (strh @0x1528ba on the fresh-boot InitCurBigGoal(true) @0x1535a0); the type-1 legs never touch the slot');
  const done = gs.setGoalState(7, 2, 1);
  assert.deepEqual(done.clear, { from: 1, to: 2 });
  assert.equal(gs.bigGoal[0], 0);
  assert.equal(gs.tailSlot, -1);
  // unknown type (host without tables): the joined tail still runs.
  const gs2 = createRoP6GameSwitch({});
  const unk = gs2.setGoalState(7, 1, null);
  assert.equal(unk.goalBit, true);
  assert.deepEqual(unk.clear, { from: 0, to: 1 });
  // oob idx: silent no-op out (@0x152d0e-22).
  const oob = gs2.setGoalState(278, 1, 0);
  assert.equal(oob.skipped, 'oob');
  assert.equal(gs2.getGoalState(277), 0);
});

test('save round trip: the clear pool persists via cg, the goal-state pool via the D leg', () => {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 1;
  gs.setGoalState(101, 2, 0);
  gs.setGoalState(7, 1, 1);
  assert.equal(rop6ClearGoalsDirty(gs), true);
  const env = serializeRoP6Save(gs, new Uint8Array([9]), 5);
  assert.equal(typeof env.cg, 'string', 'the dirty pool rides `cg`');
  assert.equal(env.cg.length, 96, '70 bytes base64');
  const back = installRoP6Save(JSON.stringify(env)).gs;
  assert.equal(back.getClearGoalState(101), 2);
  assert.equal(back.getClearGoalState(7), 1);
  assert.equal(back.bigGoal[1], -1, 'the bg carry still works');
  assert.equal(back.getGoalState(101), 2, 'the @0x31374 pool rides the D 0x2ef leg (SaveDData @0x153be2 — gate AV1l DEFECT 1)');
  assert.equal(back.getGoalState(7), 1);
  // a legacy envelope without `cg` restores fresh zeros, never a throw.
  const legacy = { ...env };
  delete legacy.cg;
  const back2 = installRoP6Save(JSON.stringify(legacy)).gs;
  assert.equal(back2.getClearGoalState(101), 0);
  // a malformed `cg` (wrong length) is ignored, never partial.
  const broken = { ...env, cg: 'AAAA' };
  assert.equal(installRoP6Save(JSON.stringify(broken)).gs.getClearGoalState(101), 0);
  // fresh stays clean: no `cg` until a latch lands.
  const fresh = createRoP6GameSwitch({});
  assert.equal(rop6ClearGoalsDirty(fresh), false);
  assert.equal('cg' in serializeRoP6Save(fresh, new Uint8Array([9]), 5), false);
});

// ---------------------------------------------------------------------------
// [p6-AS step 6] the surface-wave pools (H-CB1/H-CC2/H-CD1/H-CE4)
// ---------------------------------------------------------------------------

test('H-CB1: the summary bit pool @GS+0x32966 is MSB-first, first-only, maxEpi-raising', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_SUMMARY_POOL_BITS, 504);
  assert.equal(gs.getSwitchSummary(5), 0, 'fresh zeros');
  assert.equal(gs.summaryMaxEpi, 0);
  assert.equal(gs.setSwitchSummary(5), 1, 'a fresh set returns the bit (native void; the port returns the bit)');
  assert.equal(gs.getSwitchSummary(5), 1);
  assert.equal(gs.summaryMaxEpi, 0, 'no SET_18 adapter = no maxEpi (synthetic sessions only)');
  assert.equal(gs.summaryBits[0], 0x04, 'MSB-first: bit 5 of byte 0 = 1<<(7-5)');
  assert.equal(gs.setSwitchSummary(504), 0, 'OOR (>=504) refuses');
  // With the host SET_18 adapter: the sheet count guards (@0x1526dc bls)
  // and the max-episode word raises to the ROW's s16 epi (lsl#4 + ldrsh
  // @0x152752-58 -> SetMaxEpisodeIdxForSummary @0x1507b4 — re-read this
  // round; the hunk's idx+1 was a simplification, the row epi is the bytes).
  const rows = new Uint8Array(222 * 16);
  new DataView(rows.buffer, 5 * 16, 2).setInt16(0, 3, true);
  new DataView(rows.buffer, 7 * 16, 2).setInt16(0, 9, true);
  const set18 = { count: 222, rows };
  gs.setSwitchSummary(7, set18);
  assert.equal(gs.summaryMaxEpi, 9, 'row 7 epi 9 raises the ceiling');
  gs.setSwitchSummary(5, set18);
  assert.equal(gs.summaryMaxEpi, 9, 'max() only — row 5 epi 3 never lowers it');
  assert.equal(gs.setSwitchSummary(222, set18), 0, 'the sheet count guards');
  assert.equal(gs.getSwitchSummary(5), 1, 'first-only: a set bit is never cleared (@0x152738-3a skips set bits)');
});

test('H-CE4: the fresh option payload is [1,1,0,1,50,60,100,0,0]', () => {
  // SetOptDefVal(-1) (vib 1 + fullview 1 + 50/60/100 via the -1 dispatch
  // @0x1531e6-1fa) + [GS+0x329db]=1 + rateGate 0 + spans 0 (@0x153284-8c),
  // read in the SaveOption @0x152f1d store order.
  const gs = createRoP6GameSwitch({});
  assert.deepEqual([...gs.option], [1, 1, 0, 1, 50, 60, 100, 0, 0]);
});

test('H-CC2: the Extra pools @GS+0x31c0a+51*kind are 2-bit MSB-first with sheet guards', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_EXTRA_GS_OFF, 0x31c0a);
  assert.equal(ROP6_EXTRA_POOL_BITS, 204);
  assert.equal(gs.getSwitchExtra(1, 3), 0, 'kind 1 fresh zeros');
  assert.equal(gs.setSwitchExtra(1, 3, 1, [103, 30, 30]), true, 'the write lands');
  assert.equal(gs.getSwitchExtra(1, 3), 1, 'set bit reads back (@0x150b0c/@0x150b0e)');
  assert.equal(gs.setSwitchExtra(1, 3, 1, [103, 30, 30]), false, 'value-1 re-set is first-only (@0x15143a-52 skip leg)');
  assert.equal(gs.setSwitchExtra(1, 3, 2, [103, 30, 30]), true, 'the release write v=2 always lands');
  assert.equal(gs.getSwitchExtra(1, 3), 2);
  assert.equal(gs.setSwitchExtra(1, 200, 1, [103, 30, 30]), false, 'idx >= sheet count refuses (@0x1513f6-410)');
  assert.equal(gs.setSwitchExtra(3, 0, 1, null), false, 'kind > 2 refuses (the @0x151410 bls-fail — H-BE4)');
  assert.equal(gs.getSwitchExtra(1, 200, [103, 30, 30]), -1, 'the read guards the same way');
  // The InitChallenge newread seed (InitChallenge @0x151032): newread =
  // SET_19 s8 row+0x14 (25 ones shipped) — the host adapter carries the
  // sheet; fresh-save only (boot calls once at creation, never on resume).
  const ones = new Set([0, 5, 98]);
  assert.equal(gs.seedChallengeNewread({ count: 99, s8at: (r) => (ones.has(r) ? 1 : 0) }), 3);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 0), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 5), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 98), 1);
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 1), 0);
  assert.equal(gs.setChallengeNewread(0, 2), true, 'the release write (@0x150f78) lands');
  assert.equal(rop6Challenge2BitRead(gs.challenge, 0x386, 0), 2);
  assert.equal(gs.seedChallengeNewread(null), 0, 'null adapter = no-op, never a throw');
});

test('H-CD1: the mission slots are typed (s16[7] small / 2-bit states / MSB new bits / s16[100] hints)', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(ROP6_MISSION_HINT_ID_WORDS, 100);
  assert.equal(ROP6_MISSION_SMALL_WORDS, 7);
  // Fresh = the InitCurBigGoal(true) memsets (@0x1528bc-@0x1528d2 + the
  // enable-leg zeros @0x152886-@0x1528a6).
  assert.equal(gs.smallGoalSlots().length, 7);
  assert.equal(gs.smallGoalSlots().every((v) => v === -1), true, 'tailBlock fresh 0xff');
  assert.equal(gs.hintSlots().length, 100);
  assert.equal(gs.hintSlots().every((v) => v === -1), true, 'block1952 fresh 0xff');
  assert.equal(gs.getSmallGoalCnt(), 0, 'GetSmallGoalCnt @0x152580 counts non--1');
  assert.equal(gs.getHintCnt(), 0, 'GetHintCnt @0x152494 counts non--1');
  assert.equal(gs.tailSlot, -1, 'strh @0x1528ba on the fresh-boot call @0x1535a0');
  // Small-goal append (AddSmallGoal @0x152928): dup scans, -1 appends once.
  gs.addSmallGoalIdx(7);
  assert.deepEqual(gs.smallGoalSlots().slice(0, 2), [7, -1]);
  assert.equal(gs.getSmallGoalCnt(), 1);
  gs.addSmallGoalIdx(7);
  assert.equal(gs.getSmallGoalCnt(), 1, 'dup is a no-op (@0x152946 beq)');
  // Hint append (AddHint @0x1529d0): every SET_17 row whose link == idx
  // appends its ROW (first--1 slot only); the fake xls links row 3 to goal 7.
  const xls37 = { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) };
  assert.deepEqual(gs.addHint(7, xls37), [3]);
  assert.deepEqual(gs.hintSlots().slice(0, 2), [3, -1]);
  assert.equal(gs.getHintCnt(), 1);
  assert.deepEqual(gs.addHint(7, null), [], 'null xls = no-op (synthetic sessions)');
  // State/new by GETIDX (2-bit @0x1a1a / bit @0x1ab1 MSB-first).
  assert.equal(gs.getHintStateByGetIdx(0), 1, 'AddHint sets the row state to 1 (@0x1529e2-84)');
  assert.equal(gs.getHintNewByGetIdx(0), 0);
  assert.deepEqual(gs.setHintShow(3), [{ hintId: 3 }], 'SetHintShow(3) @0x152b0c matches the slotted row (the kind-2 notice row)');
  assert.deepEqual(gs.setHintShow(3), [], 're-show skips: state 2 > 1 (@0x152b56 gate)');
  assert.equal(gs.getHintStateByGetIdx(0), 2, 'matched rows latch 2 (state<=1 only)');
  assert.equal(gs.getHintNewByGetIdx(0), 1, 'the @0x1ab1 new bit arms');
  gs.setHintReadByGetIdx(3);
  assert.equal(gs.getHintNewByGetIdx(0), 0, 'SetHintRead @0x1524f4 clears it');
  assert.equal(gs.getHintStateByGetIdx(99), -1, 'past the list end refuses');
});

test('H-CD1: SetHintClear writes the SLOTTED ROW (not the goal idx)', () => {
  // SetHintClear @0x152980: r1 still holds the block1952 entry @0x1529aa-c0.
  const gs = createRoP6GameSwitch({});
  const xls = { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) };
  assert.deepEqual(gs.addHint(7, xls), [3], 'row 3 links goal 7, so it lists');
  assert.deepEqual(gs.setHintClear(7, xls), [3], 'link match on row 3');
  assert.equal(gs.getHintStateByGetIdx(0), 3, 'row 3 (not goal 7) cleared');
  assert.deepEqual(gs.setHintClear(7, null), [], 'null xls = no-op, never a throw');
});

test('H-CD1 Anchor B: the type-1 SetGoalState legs append small+hint (state 1) and clear (state 2)', () => {
  // The cbnz dispatch @0x152de8/@0x152dfa with the bl bodies @0x152e48
  // (SetHintClear) / @0x152e52 (AddSmallGoal) / @0x152e5a (AddHint).
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const xls = { count: 10, linkAt: (r) => (r === 0 ? 7 : -1) };
  const arm = gs.setGoalState(7, 1, 1, xls);
  assert.deepEqual(arm.small, { addSmall: 0, addHint: [0] }, 'slot 0 + row 0 appended');
  assert.equal(gs.smallGoalSlots()[0], 7, 'AddSmallGoal appends the goal idx (@0x152928)');
  assert.equal(gs.hintSlots()[0], 0, 'AddHint appends the LINKED ROW (@0x1529e0-84)');
  const done = gs.setGoalState(7, 2, 1, xls);
  assert.deepEqual(done.small, { setClear: [0] }, 'row 0 links goal 7, so it clears');
  assert.equal(gs.getHintStateByGetIdx(0), 3);
  assert.deepEqual(gs.setHintClear(8, xls), [], 'no row links goal 8');
});

test('H-CB1/H-CC2/H-CD1: the pools persist (D 0x2ef-adjacent legs + the K lane)', () => {
  const gs = createRoP6GameSwitch({});
  gs.setSwitchSummary(5);
  gs.setSwitchExtra(1, 3, 1, [103, 30, 30]);
  gs.addSmallGoalIdx(7);
  assert.deepEqual(gs.addHint(7, { count: 10, linkAt: (r) => (r === 3 ? 7 : -1) }), [3]);
  assert.deepEqual(gs.setHintShow(3), [{ hintId: 3 }]);
  const env = serializeRoP6Save(gs, new Uint8Array([9]), 5);
  const back = installRoP6Save(JSON.stringify(env)).gs;
  assert.equal(back.getSwitchSummary(5), 1, 'the summary bit rides the K sum lane');
  assert.equal(back.summaryMaxEpi, 0, 'no SET_18 adapter here, so the ceiling stays 0');
  assert.equal(back.getSwitchExtra(1, 3), 1, 'the extra bit rides the K extra lane');
  assert.equal(back.smallGoalSlots()[0], 7, 'the tailBlock rides the D leg');
  assert.equal(back.hintSlots()[0], 3, 'block1952 rides the D leg');
  assert.equal(back.getHintNewByGetIdx(0), 1, 'the @0x1ab1 new bit rides the D leg');
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-CH2/H-CI3/H-CI4/H-CG1: the merge pool, the challenge reads,
// the continue stamp, and the load-leg install shape
// ---------------------------------------------------------------------------

test('rop6 save: the ItemMerge pool (0x7e @GS+0x31b8c) reads/writes + the @0x151372 early leg', async () => {
  const { ROP6_CHALLENGE_ITEMMERGE_OFF } = await import('../src/game/rop6/save.js');
  assert.equal(ROP6_CHALLENGE_ITEMMERGE_OFF, 1079, '953 (ItemGot leg base) + 126 = the merge leg base; 1079+126 = 1205 = 0x4b5 exact slot end');
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getItemMergeSwitch(0), 0, 'fresh pool reads 0');
  assert.equal(gs.getItemMergeSwitch(1000), -1, 'id>=0x3e8 -> -1 (GetItemMergeSwitch @0x150c6c bhs @0x150c70-72)');
  assert.equal(gs.getItemMergeSwitch(-1), -1);
  assert.deepEqual(gs.setItemMergeSwitch(0, 1), { written: true });
  assert.equal(gs.getItemMergeSwitch(0), 1, 'SetItemMergeSwitch @0x151320 writes the MSB-first bit');
  assert.deepEqual(gs.setItemMergeSwitch(0, 1), { written: false }, 'current==1 && value>0 -> silent no-write (@0x151372 bgt @0x15132e)');
  assert.equal(gs.getItemMergeSwitch(0), 1, 'still set');
  assert.deepEqual(gs.setItemMergeSwitch(0, 0), { written: true }, 'current==1 && value<=0 falls to the write (@0x151338)');
  assert.equal(gs.getItemMergeSwitch(0), 0, 'cleared');
  assert.deepEqual(gs.setItemMergeSwitch(1000, 1), { written: false }, 'id>=0x3e8 -> silent no-write (blo @0x15132c to the pop-return)');
  // The pool rides the save: set bit 41, round-trip, read it back.
  gs.setItemMergeSwitch(41, 1);
  const env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  const back = installRoP6Save(JSON.parse(JSON.stringify(env))).gs;
  assert.equal(back.getItemMergeSwitch(41), 1, 'the merge bit survives the envelope (challenge A-slot)');
  assert.equal(back.getItemMergeSwitch(40), 0, 'neighbours stay clear');
});

test('rop6 save: GetChallengeNewRead @0x150f48 / GetChallRewardable @0x1510f4 / the GetChallengeCnt @0x150d80 counter out', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getChallengeNewread(0), 0, 'fresh newread 0 (2-bit base 0x386 = GS+0x31fc4 leg)');
  assert.equal(gs.getChallengeNewread(99), -1, 'id>=total -> -1 (@0x150f50-58)');
  assert.equal(gs.getChallRewardable(0), 0, 'fresh rewardable 0 (2-bit base 0x353 = GS+0x31ff7 leg)');
  assert.equal(gs.getChallRewardable(-1), -1, 'id<0 -> -1 (@0x1510fc-104)');
  gs.setChallengeNewread(5, 1);
  assert.equal(gs.getChallengeNewread(5), 1, 'the newread write reads back');
  assert.equal(gs.getChallengeCounter(7), 0, 'fresh counter 0 (i32 @ leg 0x33+4*id)');
  gs.addChallengeCnt(7, 4);
  assert.equal(gs.getChallengeCounter(7), 4, 'the counter write reads back');
  assert.equal(gs.getChallengeCounter(99), -1, 'guarded 0..98 (the grade-call guard @0x150d90)');
});

test('rop6 save: [p6-EA H1] setChallengeCounter writes the T42/T43 counter directly (OOB/non-i32 refuse silent)', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.setChallengeCounter(7, 12345), true, 'the write lands');
  assert.equal(gs.getChallengeCounter(7), 12345, 'the direct write reads back via GetChallengeCnt @0x150d80');
  assert.equal(gs.setChallengeCounter(7, 1.5), false, 'non-i32 value = silent no-write');
  assert.equal(gs.getChallengeCounter(7), 12345, 'the refused write changed nothing');
  assert.equal(gs.setChallengeCounter(99, 1), false, 'id>=99 = silent no-write (grade-guard convention 0..98)');
  assert.equal(gs.setChallengeCounter(-1, 1), false, 'id<0 = silent no-write');
  gs.resetChallengeCnt(7);
  assert.equal(gs.getChallengeCounter(7), 0, 'resetChallengeCnt still zeroes the whole record (the -702 leg @0x19a5e6)');
});

test('rop6 save: the continue stamp formats the envelope instant (H-CI3; AM/PM, no weekday)', async () => {
  const { rop6ContinueStamp } = await import('../src/game/rop6/save.js');
  assert.equal(rop6ContinueStamp(null), '', 'non-finite -> the hub default');
  assert.equal(rop6ContinueStamp(Number.NaN), '');
  // [p6-AO round 10] the device's "%.2d.%.2d.%.2d %s %.2d:%.2d" @0x7b23f8
  // has NO weekday: %s = "AM" @0x7b23e8 / "PM" @0x7b23ec by hour>11
  // (@0x1916ec/@0x19170a), 12-hour with 0 -> 12 (@0x1916f0-704).
  const at = (h, min) => rop6ContinueStamp(new Date(2026, 8, 28, h, min, 0).getTime());
  assert.equal(at(14, 5), '26.09.28 PM 02:05');
  assert.equal(at(0, 7), '26.09.28 AM 12:07', 'midnight hour 0 -> AM 12');
  assert.equal(at(11, 59), '26.09.28 AM 11:59');
  assert.equal(at(12, 0), '26.09.28 PM 12:00', 'noon hour 12 -> PM 12');
  assert.equal(at(23, 1), '26.09.28 PM 11:01');
  const d = new Date(2026, 8, 28, 14, 5, 0); // local-time construction (no TZ dependence)
  // The stamp rides installRoP6Save/readRoP6Save ('' on pre-stamp envelopes).
  const gs = createRoP6GameSwitch({});
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), d.getTime())); // [P6-C09] savedAtMs is a D-record key
  const inst = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.equal(inst.savedAtMs, d.getTime());
  assert.equal(inst.stamp, rop6ContinueStamp(d.getTime()));
  const bare = installRoP6Save(JSON.parse(JSON.stringify({ ...env, savedAtMs: undefined })));
  assert.equal(bare.stamp, '', 'pre-stamp envelopes keep stamp blank');
  assert.equal(bare.savedAtMs, null);
});

test('rop6 save: [p6-AO round 10 step b] CH handoff — GetPassCharIndex/CheckCntExistPassChar read GS+0x32068/69', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.getPassCharIndex(0), -1, 'fresh 0xff -> -1 (@0x1509a8)');
  assert.equal(gs.getPassCharIndex(1), -1);
  assert.equal(gs.getPassCharIndex(2), -1, 'c>1 -> -1 (cmp #1 / ittte ls @0x1509aa-ae)');
  assert.equal(gs.getPassCharIndex(-1), -1);
  assert.equal(gs.checkCntExistPassChar(), 0, 'fresh count 0 (@0x150810)');
  gs.flags68.set([3, 9]);
  assert.equal(gs.checkCntExistPassChar(), 2);
  assert.equal(gs.getPassCharIndex(0), 3);
  assert.equal(gs.getPassCharIndex(1), 9);
  gs.flags68.set([0x80, 0xff]);
  assert.equal(gs.getPassCharIndex(0), -128, 's8 sign-extend (sxtb @0x1509ba shape)');
  assert.equal(gs.checkCntExistPassChar(), 1, '0x80 != 0xff counts (unsigned compares @0x15081c-26)');
});

test('rop6 save: installRoP6Save into + aSlots (the H-CG1 load shape: live store, A{k} only)', () => {
  // The live store holds played values; the envelope holds older ones.
  const live = createRoP6GameSwitch({});
  live.setSwitchEvent(100, 1);
  live.addChallengeCnt(7, 9);
  live.setChallengeNewread(7, 1);
  live.tailSlot = 5;
  const saved = createRoP6GameSwitch({});
  saved.setSwitchEvent(200, 1);
  saved.addChallengeCnt(7, 3);
  saved.tailSlot = 9;
  const env = serializeRoP6Save(saved, new Uint8Array(0), 0);
  const { gs } = installRoP6Save(JSON.parse(JSON.stringify(env)), { into: live, aSlots: ['k'] });
  assert.equal(gs, live, 'installs into the LIVE store (the native memcpy-into-singleton shape)');
  assert.equal(live.getSwitchEvent(200), 1, 'D payload restores (event 200 set)');
  assert.equal(live.getSwitchEvent(100), 0, 'D payload overwrites (live event 100 cleared — LoadDFile replaces)');
  assert.equal(live.tailSlot, 9, 'the saved tailSlot restores (after the load leg pre-arms -1)');
  assert.equal(live.getChallengeCounter(7), 9, 'challenge stays LIVE (A{5} not loaded — the Load-case-1 A{4,6}-and-rest asymmetry @0x19c9ce-ee, generalized exactly)');
  assert.equal(live.getChallengeNewread(7), 1, 'newread stays LIVE too');
});

// ---------------------------------------------------------------------------
// [p6-AO round 10] the character pools (charprofile opaque-K decode) + the
// inventory envelope carry (Item::SaveInven @0x14def0 shape)
// ---------------------------------------------------------------------------

test('rop6 save: char pool sizes are the native mallocs (59 -> 8, 597 -> 150)', async () => {
  const { rop6CharPoolBytes, rop6CharProfileBytes } = await import('../src/game/rop6/save.js');
  assert.equal(rop6CharPoolBytes(59), 8, '(59>>3)+1 @0x15162c');
  assert.equal(rop6CharProfileBytes(597), 150, '(597>>2)+1 @0x151658');
  assert.equal(rop6CharPoolBytes(0), 1, 'count 0 still mallocs the +1 slack');
});

test('rop6 save: char pools Get/Set with guards and the one-way keep (op106 shape)', async () => {
  const { createRoP6GameSwitch } = await import('../src/game/rop6/save.js');
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  assert.equal(gs.charBits.length, 8);
  assert.equal(gs.charProfile.length, 150);
  assert.equal(gs.getSwitchChar(0), 0, 'fresh zeros (InitSwitchChar @0x151684)');
  assert.equal(gs.getSwitchCharProfile(0), 0);
  assert.equal(gs.getSwitchChar(-1), -1, 'i<0 -> -1 @0x151c5c');
  assert.equal(gs.getSwitchChar(59), -1, 'i>=count -> -1 @0x151c64');
  assert.equal(gs.getSwitchCharProfile(597), -1, 'i>=count -> -1 @0x151a84');
  assert.equal(gs.setSwitchChar(60, 1), false, 'OOB set is silent @0x1516be');
  assert.equal(gs.setSwitchCharProfile(597, 1), 'oob');
  assert.equal(gs.getSwitchChar(7), 0);
  gs.setSwitchChar(7, 1);
  assert.equal(gs.charBits[0], 0x01, 'MSB-first bit 7 = byte low bit');
  assert.equal(gs.getSwitchChar(7), 1);
  gs.setSwitchChar(0, 1);
  assert.equal(gs.charBits[0], 0x81, 'MSB-first bit 0 = byte high bit');
  assert.equal(gs.setSwitchCharProfile(5, 1), 'wrote');
  assert.equal(gs.getSwitchCharProfile(5), 1);
  assert.equal(gs.charProfile[1], 0x10, 'MSB-first pair 1 = bits 4..5');
  assert.equal(gs.setSwitchCharProfile(5, 1), 'kept', 'cur>0 && a==1 keeps @0x151adc-e2');
  assert.equal(gs.setSwitchCharProfile(5, 3), 'wrote', 'a!=1 overwrites even over nonzero');
  assert.equal(gs.getSwitchCharProfile(5), 3);
});

test('rop6 save: the cp envelope field round-trips the native K section', async () => {
  const mod = await import('../src/game/rop6/save.js');
  const { createRoP6GameSwitch, serializeRoP6Save, installRoP6Save } = mod;
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  let env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(env.cp, undefined, 'fresh pools stay out of the envelope (the cg precedent)');
  gs.setSwitchChar(3, 1);
  gs.setSwitchCharProfile(594, 2);
  env = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(typeof env.cp, 'string', 'dirty pools ride `cp`');
  const back = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.equal(back.gs.charCount, 59, 'counts ride the section headers');
  assert.equal(back.gs.profileCount, 597);
  assert.equal(back.gs.getSwitchChar(3), 1);
  assert.equal(back.gs.getSwitchCharProfile(597), -1, '597 is OOB (ids 0..596)');
  assert.equal(back.gs.getSwitchCharProfile(594), 2);
  // A corrupt section keeps the store untouched, never a throw.
  const live = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  live.setSwitchCharProfile(9, 1);
  const bad = installRoP6Save(JSON.parse(JSON.stringify({ ...env, cp: 'AAAA' })));
  assert.equal(bad.gs.profileCount, 0, 'corrupt cp adopts nothing (4 bytes != 8+A+B)');
  assert.equal(bad.gs.getSwitchCharProfile(9), -1, 'unadopted store guards (count 0)');
  assert.equal(live.getSwitchCharProfile(9), 1, 'the live store is untouched');
  // Absent cp on a LIVE store zeroes the pools (the save predates unlocks).
  const bare = JSON.parse(JSON.stringify(env));
  delete bare.cp;
  installRoP6Save(bare, { into: live });
  assert.equal(live.getSwitchCharProfile(9), 0, 'live pools clear on a cp-less load');
});

test('rop6 save: the inv envelope field round-trips 27 native bytes with the u8 normalize', async () => {
  const { createRoP6GameSwitch, serializeRoP6Save, installRoP6Save } = await import('../src/game/rop6/save.js');
  const gs = createRoP6GameSwitch({});
  const env0 = serializeRoP6Save(gs, new Uint8Array(0), 0);
  assert.equal(env0.inv, undefined, 'no inv passed -> the key stays absent');
  // 9 x (i16LE id + u8 first-flag): slot 0 = (41, first), slot 1 = (7, repeat).
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  for (let s = 0; s < 9; s += 1) dv.setInt16(s * 3, -1, true);
  dv.setInt16(0, 41, true); inv[2] = 1;
  dv.setInt16(3, 7, true); inv[5] = 0;
  inv[8] = 9; // corrupt flag on an empty slot normalizes to 0, never a throw
  const env = rop6SaveSlotView(serializeRoP6Save(gs, new Uint8Array(0), 0, { inv })); // [P6-C09] inv is a D-record key
  assert.equal(typeof env.inv, 'string');
  const back = installRoP6Save(JSON.parse(JSON.stringify(env)));
  assert.ok(back.inv instanceof Uint8Array);
  assert.equal(back.inv.length, 27);
  const bdv = new DataView(back.inv.buffer, back.inv.byteOffset, back.inv.byteLength);
  assert.equal(bdv.getInt16(0, true), 41, 'ids restore verbatim (strh @0x14df5c)');
  assert.equal(back.inv[2], 1);
  assert.equal(bdv.getInt16(3, true), 7);
  assert.equal(back.inv[5], 0);
  assert.equal(back.inv[8], 0, 'u8 normalizes to (b==1)?1:0 @0x14df64-6a');
  const bad = installRoP6Save(JSON.parse(JSON.stringify({ ...env, inv: 'AAAA' })));
  assert.equal(bad.inv, null, 'corrupt inv -> null (= fresh-empty)');
});

// ---------------------------------------------------------------------------
// [P6-C01] A-only Save cases must not replace the D checkpoint. Native
// oracle (THEATER libmyst2.theater.5579f076.arm32, re-read for this batch):
// GameUtilSave::Save @0x1f0c20 dispatches on `tbb [pc, r5]` @0x1f0c48; only
// cases 0/1 call SaveDFile, the rest write single A sub-slots (SaveAData
// @0x1f0830). op116 = Save(2) @0x19b994-0x19b99c, options = Save(3)
// @0x1cb9e6-0x1cb9f2 — neither touches the D payload, its SaveDData tail
// (bank/Map/Item/effect), the last-D stamp or the D file's existence.
// ---------------------------------------------------------------------------

const THEATER = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const c01Env = (storage) => rop6SaveSlotView(JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`))); // [P6-C09] the default episode's v1 projection
const c01SlotBytes = (gs, env, slot) => {
  const a = rop6B64ToBytes(env.a);
  const off = rop6SfAOffset(gs, ROP6_A_SLOTS.indexOf(slot));
  return a.subarray(off, off + 1 + rop6ASubSize(gs, slot));
};

test('P6-C01: the Save tbb table in the theater guest decodes to the port case map', () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  // tbb [pc, r5] @0x1f0c48; targets are 0x1f0c4c + 2*table[i].
  assert.deepEqual(
    [...bin.subarray(off(0x1f0c4c), off(0x1f0c4c) + 10)],
    [0x1b, 0x05, 0x32, 0x3b, 0x40, 0x45, 0x4a, 0x4f, 0x54, 0x16],
    'the ten tbb bytes the dispatcher indexes',
  );
  // Decoded by hand from the case bodies: 0 D+A{3,4,6} @0x1f0c82, 1 D
  // @0x1f0c56, 2 A{3,6} @0x1f0cb0, 3 A{0} @0x1f0cc2, 4 A{1}, 5 A{2},
  // 6 A{5}, 7 A{6}, 8 A{7}, 9 A{3} @0x1f0c78 (A slot order = ROP6_A_SLOTS).
  assert.deepEqual(rop6SaveCaseDef(0), { writeD: true, aSlots: ['k', 'lastDSaveInfo', 'tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(1), { writeD: true, aSlots: [] });
  assert.deepEqual(rop6SaveCaseDef(2), { writeD: false, aSlots: ['k', 'tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(3), { writeD: false, aSlots: ['opt'] });
  assert.deepEqual(rop6SaveCaseDef(4), { writeD: false, aSlots: ['agree'] });
  assert.deepEqual(rop6SaveCaseDef(5), { writeD: false, aSlots: ['popupTuto'] });
  assert.deepEqual(rop6SaveCaseDef(6), { writeD: false, aSlots: ['challenge'] });
  assert.deepEqual(rop6SaveCaseDef(7), { writeD: false, aSlots: ['tutorial'] });
  assert.deepEqual(rop6SaveCaseDef(8), { writeD: false, aSlots: ['costume'] });
  assert.deepEqual(rop6SaveCaseDef(9), { writeD: false, aSlots: ['k'] });
  assert.equal(rop6SaveCaseDef(10), null);
  assert.equal(rop6SaveCaseDef(undefined), null);
});

test('P6-C01: op116 shape (Save case 2) keeps the stored D checkpoint, time and tails', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1); // the checkpoint flag (block 2012's op114)
  gs.epiNum = 1;
  const inv = new Uint8Array(27); inv[0] = 5; inv[2] = 1;
  const vars = new Int32Array(32); vars[5] = 7;
  const vm = new TextEncoder().encode(JSON.stringify({ block: 2012, frame: 3 }));
  writeRoP6Save(storage, gs, vm, 1111111, { inv, map: { id: 4, sub: -1 }, vars, saveCase: 0 });
  const before = c01Env(storage);
  // Live play diverges past the checkpoint, then an op116 fires (the
  // shipped 46091 shape: op195(779,1) + op116; SP-03's flag 3001 pair).
  gs.setSwitchEvent(1004, 0);
  gs.setSwitchEvent(3001, 1);
  gs.setSwitchEvent(779, 1);
  gs.option[4] = 99; // an option edit is NOT part of case 2
  gs.tutorial[0] = 9; // tutorial (A slot 6) IS part of case 2
  writeRoP6Save(storage, gs, new TextEncoder().encode('{"block":9999}'), 2222222, { saveCase: 2 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'the D payload bytes are carried verbatim (no SaveDFile in case 2)');
  assert.equal(after.savedAtMs, 1111111, 'the last-D stamp does not advance (SaveLastDSaveInfo rides case 0 only)');
  assert.equal(after.vm, before.vm, 'the stored position is kept (position rides the D span)');
  assert.equal(after.map, before.map, 'the Map tail is kept');
  assert.equal(after.vars, before.vars, 'the script bank tail is kept');
  assert.equal(after.inv, before.inv, 'the Item tail is kept');
  const back = readRoP6Save(storage);
  assert.equal(back.hasD, true);
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'Continue restores the checkpoint flag, not the live one');
  assert.equal(back.gs.getSwitchEvent(3001), 0, 'flag 3001 set after the checkpoint stays out (SP-03)');
  assert.equal(back.gs.getSwitchEvent(779), 0, 'flag 779 set after the checkpoint stays out (46091)');
  assert.equal(back.gs.tutorial[0], 9, 'A slot 6 (tutorial) did refresh from live');
  assert.equal(back.gs.option[4], 50, 'A slot 0 (opt) did not refresh under case 2');
});

test('P6-C01: options shape (Save case 3) refreshes only the opt slot', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 424242, { saveCase: 0 });
  const before = c01Env(storage);
  gs.setSwitchEvent(1004, 0); // live D diverges
  gs.option[4] = 77; // the option edit itself
  gs.tutorial[0] = 9; // not part of case 3
  gs.challenge[0] = 9; // not part of case 3
  writeRoP6Save(storage, gs, new Uint8Array(0), 999999, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by Save(3) @0x1f0cc2');
  assert.equal(after.savedAtMs, 424242, 'savedAtMs untouched');
  assert.notDeepEqual([...c01SlotBytes(gs, after, 'opt')], [...c01SlotBytes(gs, before, 'opt')], 'opt slot bytes changed');
  assert.equal(readRoP6Save(storage).gs.option[4], 77, 'the opt slot refreshed from live');
  assert.deepEqual([...c01SlotBytes(gs, after, 'tutorial')], [...c01SlotBytes(gs, before, 'tutorial')], 'tutorial slot bytes unchanged');
  assert.deepEqual([...c01SlotBytes(gs, after, 'challenge')], [...c01SlotBytes(gs, before, 'challenge')], 'challenge slot bytes unchanged');
  assert.equal(readRoP6Save(storage).gs.getSwitchEvent(1004), 1, 'stored D flag survives the options write');
});

test('P6-C01: an A-only write with no stored D creates no Continue checkpoint', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[2] = 1; // ScreenRate chosen (the device's first Save(3))
  gs.option[3] = 1;
  writeRoP6Save(storage, gs, new Uint8Array(0), 777, { saveCase: 3 });
  const env = c01Env(storage);
  assert.equal(env.d, null, 'no D payload is invented (Save(3) never calls SaveDFile)');
  const back = readRoP6Save(storage);
  assert.equal(back.hasD, false, 'IsExistContinueFile stays false: no D file');
  assert.equal(back.savedAtMs, null, 'no last-D stamp exists yet');
  assert.equal(back.gs.option[2], 1, 'the option byte still persists (the A file exists on device)');
  assert.equal(back.gs.getSwitchEvent(1004), 0, 'the D lane reads fresh');
  // The first real autosave (case 0) then creates the checkpoint in place.
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 888, { saveCase: 0 });
  const upgraded = readRoP6Save(storage);
  assert.equal(upgraded.hasD, true, 'case 0 creates the D checkpoint');
  assert.equal(upgraded.savedAtMs, 888);
  assert.equal(upgraded.gs.option[2], 1, 'the earlier option byte survives the upgrade');
  assert.equal(upgraded.gs.getSwitchEvent(1004), 1);
});

test('P6-C01: net-leg shapes refresh only their own A slots (case 6; T37 Save(7)+Save(6)+Save(9))', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 313131, { saveCase: 0 });
  const before = c01Env(storage);
  gs.setSwitchEvent(1004, 0);
  gs.challenge[0] = 9; // case 6 writes slot 5 (challenge)
  gs.tutorial[0] = 9; // case 6 does not write slot 6
  gs.option[4] = 99; // case 6 does not write slot 0
  writeRoP6Save(storage, gs, new Uint8Array(0), 646464, { saveCase: 6 });
  let after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by Save(6)');
  assert.equal(after.savedAtMs, 313131);
  assert.equal(readRoP6Save(storage).gs.challenge[0], 9, 'challenge refreshed');
  assert.deepEqual([...c01SlotBytes(gs, after, 'tutorial')], [...c01SlotBytes(gs, before, 'tutorial')], 'tutorial untouched by case 6');
  assert.deepEqual([...c01SlotBytes(gs, after, 'opt')], [...c01SlotBytes(gs, before, 'opt')], 'opt untouched by case 6');
  // T37's THEATER tail lands as one port persist over slots
  // {tutorial, challenge, k}: Save(7) @0x1ee360 + Save(6) @0x1ee36e +
  // Save(9) @0x1ee37c (audit-fix codex A-04 — the two-Save oracle came
  // from the old build's comment; Save(9)=A{3} carries the K unlocks,
  // port-side the `sum` K carry).
  gs.tutorial[0] = 7;
  gs.challenge[0] = 5;
  gs.summaryBits[0] = 128; // a K-lane unlock the sync applied
  writeRoP6Save(storage, gs, new Uint8Array(0), 717171, { saveASlots: ['tutorial', 'challenge', 'k'] });
  after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by the T37 trio');
  const backT37 = readRoP6Save(storage);
  assert.equal(backT37.gs.tutorial[0], 7, 'tutorial refreshed by Save(7)');
  assert.equal(backT37.gs.challenge[0], 5, 'challenge refreshed by Save(6)');
  assert.equal(backT37.gs.summaryBits[0], 128, 'the K summary unlock persists through Save(9)');
});

test('P6-C01: case 0 writes D from live but refreshes only A{3,4,6} of the A file', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  // An options visit stores opt byte 77 through case 3.
  gs.option[4] = 77;
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 3 });
  // Live drifts again; the next autosave (case 0) must keep the stored
  // opt bytes while writing the live D and the live tutorial slot.
  gs.option[4] = 33;
  gs.tutorial[0] = 9;
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 3000, { saveCase: 0 });
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 77, 'A slot 0 is not part of case 0: the stored byte wins');
  assert.equal(back.gs.tutorial[0], 9, 'A slot 6 (tutorial) is part of case 0');
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'D written from live');
  assert.equal(back.savedAtMs, 3000, 'a D write stamps the new time');
});

// ---------------------------------------------------------------------------
// [P6-C01 audit-fix] the two auditors' latent-edge findings, each pinned
// to its THEATER bytes (re-read for the fix): SaveAData @0x1f0830
// (absent-file malloc+memset @0x1f0a26-0x1f0a3e, size-mismatch lane walk
// @0x1f08a2-0x1f0972, selected flag strb #1 @0x1f09c0), Save case 1
// @0x1f0c56-0x1f0c6a (SaveDFile only), Save case guard cmp/bhi
// @0x1f0c44-0x1f0c46, LoadAData init mode @0x1f07c8/@0x1f0b40.
// ---------------------------------------------------------------------------

const c01Flags = (gs, env) => {
  const a = rop6B64ToBytes(env.a);
  return ROP6_A_SLOTS.map((slot, i) => a[rop6SfAOffset(gs, i)]);
};

test('P6-C01 audit-fix: case 1 writes D only — the stored A file stays byte-identical', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[4] = 77;
  gs.tutorial[0] = 4;
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 }); // tutorial lands (A{6})
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 3 }); // opt lands (A{0})
  const before = c01Env(storage);
  gs.option[4] = 33; // live A lanes drift
  gs.tutorial[0] = 8;
  gs.challenge[0] = 9;
  gs.setSwitchEvent(1004, 1); // live D changes
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 1 });
  const after = c01Env(storage);
  assert.equal(after.a, before.a, 'case 1 @0x1f0c56 calls SaveDFile only: no SaveAData, A verbatim');
  assert.notEqual(after.d, before.d, 'D did refresh from live');
  const back = readRoP6Save(storage);
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'the live D flag landed');
  assert.equal(back.gs.option[4], 77, 'the stored opt byte wins (muse A-01 / codex A-03)');
  assert.equal(back.gs.tutorial[0], 4, 'the stored tutorial byte wins');
  assert.equal(back.savedAtMs, 2000, 'a D write stamps the new time');
});

test('P6-C01 audit-fix: fresh case 0/1 write only their native A slots over a zeroed container', () => {
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[4] = 66;
  gs.challenge[0] = 9;
  gs.tutorial[0] = 3;
  // Case 1 on an absent A file: SaveDFile only — no A lane is created
  // (the port envelope carries the zeroed container: every flag 0).
  const s1 = memStorage();
  writeRoP6Save(s1, gs, new Uint8Array(0), 1000, { saveCase: 1 });
  const env1 = c01Env(s1);
  assert.deepEqual(c01Flags(gs, env1), [0, 0, 0, 0, 0, 0, 0, 0], 'case 1 creates no A data');
  assert.equal('epi' in env1, false, 'no K carries land under a D-only case');
  assert.equal(readRoP6Save(s1).hasD, true, 'the D checkpoint exists');
  assert.deepEqual(readRoP6Save(s1).aPresent, [], 'LoadAData sees every lane unwritten');
  // Case 0 on an absent A file: SaveDFile + SaveAData(3,4,6) over the
  // memset-fresh container (@0x1f0a26-0x1f0a3e + strb #1 @0x1f09c0).
  const s0 = memStorage();
  writeRoP6Save(s0, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  const env0 = c01Env(s0);
  assert.deepEqual(c01Flags(gs, env0), [0, 0, 0, 1, 1, 0, 1, 0], 'only A{3,4,6} flags set');
  const back0 = readRoP6Save(s0);
  assert.equal(back0.gs.tutorial[0], 3, 'tutorial (A{6}) persisted');
  assert.equal(back0.gs.option[4], 50, 'opt reads fresh: case 0 never wrote it');
  assert.deepEqual(back0.aPresent, ['k', 'lastDSaveInfo', 'tutorial']);
});

test('P6-C01 audit-fix: a first A-only save leaves every other lane unwritten (native flags)', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.option[3] = 0; // a ScreenRate choice (Save(3) @0x1cf6d4)
  gs.seedChallengeNewread({ count: 2, s8at: () => 1 }); // live GS carries the init seed
  writeRoP6Save(storage, gs, new Uint8Array(0), 777, { saveCase: 3 });
  const env = c01Env(storage);
  assert.deepEqual(c01Flags(gs, env), [1, 0, 0, 0, 0, 0, 0, 0],
    'SaveAData on an absent file memsets zero and sets only the selected flag (codex A-01)');
  const back = readRoP6Save(storage);
  assert.deepEqual(back.aPresent, ['opt'], 'the load side records the challenge lane unwritten');
  assert.equal(back.gs.option[3], 0, 'the saved opt byte round-trips');
  // The challenge lane was NOT decoded from a fabricated zero body: the
  // store keeps its fresh bytes, so the boot init-mode seed can run.
  assert.equal(back.hasD, false);
});

test('P6-C01 audit-fix: an A-size drift repacks unselected lanes instead of replacing the file', () => {
  const storage = memStorage();
  // Prior geometry: charCount 2, kSize 0 (the auditors' migrated-size seed).
  const priorGs = createRoP6GameSwitch({ charCount: 2, profileCount: 4, kSize: 0 });
  priorGs.challenge[0] = 33;
  priorGs.tutorial[0] = 50;
  priorGs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, priorGs, new Uint8Array(0), 1000, { saveCase: 0 });
  writeRoP6Save(storage, priorGs, new Uint8Array(0), 1000, { saveCase: 6 }); // challenge lands via its own case
  const before = c01Env(storage);
  // Live geometry grows both variable lanes (charCount 3, kSize 32).
  const gs = createRoP6GameSwitch({ charCount: 3, profileCount: 4, kSize: 32 });
  gs.challenge[0] = 153;
  gs.tutorial[0] = 136;
  gs.option[4] = 66;
  writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(after.d, before.d, 'D untouched by the drifted Save(3)');
  assert.equal(after.savedAtMs, 1000);
  const back = readRoP6Save(storage, { charCount: 3, profileCount: 4, kSize: 32 });
  assert.equal(back.gs.option[4], 66, 'the selected opt lane refreshed');
  assert.equal(back.gs.challenge[0], 33, 'challenge migrated from the stored lane, not live (muse/codex A-02)');
  assert.equal(back.gs.tutorial[0], 50, 'tutorial migrated from the stored lane, not live');
  assert.equal(back.gs.getSwitchEvent(1004), 1, 'the D checkpoint still reads back');
});

test('P6-C01 audit-fix: an unknown saveCase is refused by name and writes nothing', () => {
  const storage = memStorage();
  const gs = createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
  gs.setSwitchEvent(1004, 1);
  writeRoP6Save(storage, gs, new Uint8Array(0), 1000, { saveCase: 0 });
  const before = storage.getItem(`${ROP6_SAVE_NS}save`);
  gs.setSwitchEvent(1004, 0);
  assert.throws(
    () => writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 99 }),
    /save case 99 outside 0\.\.9/,
    'native Save writes nothing above case 9 (cmp\/bhi @0x1f0c44); the codec refuses (muse A-03)',
  );
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), before, 'the stored envelope is untouched');
  assert.throws(
    () => writeRoP6Save(storage, gs, new Uint8Array(0), 2000, { saveCase: 99, saveASlots: ['opt'] }),
    /save case 99 outside 0\.\.9/,
    'an A-slot list cannot turn an invalid native case into a write',
  );
  assert.equal(storage.getItem(`${ROP6_SAVE_NS}save`), before);
  assert.throws(
    () => serializeRoP6Save(gs, new Uint8Array(0), 2000, { saveCase: -1 }),
    /save case -1 outside 0\.\.9/,
  );
});

test('P6-C01 audit-fix: equal total A sizes still use the stored lane dimensions', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 1, kSize: 16 });
  prior.kData.fill(0x5a);
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  prior.costume.wear[0] = 123;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const before = c01Env(storage);
  // A legacy envelope has no port geometry record; recover it from its
  // written costume header. K shrinks by 16 while costume grows by 16.
  delete before.aGeometry;
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(before));
  const live = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  live.option[4] = 66;
  live.challenge[0] = 153;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  assert.equal(rop6B64ToBytes(after.a).length, rop6B64ToBytes(before.a).length);
  assert.deepEqual(after.aGeometry, { kLen: 16, charCount: 1 }, 'native same-size branch retains the stored header');
  for (const slot of ROP6_A_SLOTS.filter(slot => slot !== 'opt')) {
    assert.deepEqual(c01SlotBytes(prior, after, slot), c01SlotBytes(prior, before, slot), `${slot} stays byte-identical`);
  }
  assert.equal(after.d, before.d);
  assert.equal(after.savedAtMs, 1000);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 66);
  assert.equal(back.gs.challenge[0], 33, 'same total length does not authorize reading at live offsets');
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.costume.wear[0], 123, 'the unselected costume payload survives');
  assert.deepEqual([...back.gs.kData], [...new Uint8Array(16).fill(0x5a)], 'options never discard the unselected K data');
});

test('P6-C01 audit-fix: resized legacy A geometry survives default reload and a second write', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  prior.costume.wear[0] = 123;
  prior.costume.buy[3] = 456;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const before = c01Env(storage);
  delete before.aGeometry;
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(before));
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.option[4] = 66;
  live.challenge[0] = 153;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const after = c01Env(storage);
  for (const slot of ROP6_A_SLOTS.filter(slot => slot !== 'opt')) {
    const old = c01SlotBytes(prior, before, slot);
    const migrated = c01SlotBytes(live, after, slot);
    assert.deepEqual(migrated.subarray(0, Math.min(old.length, migrated.length)), old.subarray(0, Math.min(old.length, migrated.length)), slot);
  }
  const back = readRoP6Save(storage); // app startup supplies no sizing options
  assert.equal(back.gs.kData.length, 32);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.costume.wear[0], 123);
  assert.equal(back.gs.costume.buy[3], 456);
  back.gs.option[4] = 77;
  writeRoP6Save(storage, back.gs, new Uint8Array(0), 3000, { saveCase: 3 });
  const again = readRoP6Save(storage);
  assert.equal(again.gs.option[4], 77);
  assert.equal(again.gs.challenge[0], 33);
  assert.equal(again.gs.tutorial[0], 50);
  assert.equal(again.gs.costume.buy[3], 456);
  assert.equal(c01Env(storage).d, before.d);
  assert.equal(again.savedAtMs, 1000);
});

test('P6-C01 audit-fix: unwritten zero lanes retain their flags across a resize', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 0 });
  prior.option[4] = 77;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000, { saveCase: 3 });
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.option[4] = 66;
  live.challenge[0] = 33;
  live.tutorial[0] = 136;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 6 });
  assert.deepEqual(c01Flags(live, c01Env(storage)), [1, 0, 0, 0, 0, 1, 0, 0]);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.option[4], 77);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 0);
  assert.equal(back.hasD, false);
});

test('P6-C01 audit-fix: growing K retains its stored data prefix and zero reserve', () => {
  const storage = memStorage();
  const prior = createRoP6GameSwitch({ charCount: 2, kSize: 16 });
  prior.kData.fill(0x5a);
  prior.challenge[0] = 33;
  prior.tutorial[0] = 50;
  writeRoP6Save(storage, prior, new Uint8Array(0), 1000);
  const live = createRoP6GameSwitch({ charCount: 3, kSize: 32 });
  live.kData.fill(0x99);
  live.option[4] = 66;
  writeRoP6Save(storage, live, new Uint8Array(0), 2000, { saveCase: 3 });
  const back = readRoP6Save(storage);
  assert.deepEqual([...back.gs.kData], [...new Uint8Array(16).fill(0x5a), ...new Uint8Array(16)]);
  assert.equal(back.gs.challenge[0], 33);
  assert.equal(back.gs.tutorial[0], 50);
  assert.equal(back.gs.option[4], 66);
  const k = c01SlotBytes(live, c01Env(storage), 'k');
  assert.deepEqual([...k.subarray(-8)], [...new Uint8Array(8)]);
});

// ---------------------------------------------------------------------------
// [P6-C09] One D file per episode. Native oracle (THEATER guest, file offset =
// vaddr; every byte below was read for this batch): GetNewFileName @0x1ef81c
// names a D file sprintf("%s%03d","d_",epi); Save case 0 writes
// SaveDFile(11, ldrsb [GS+0xa]); IsExistContinueFile @0x1efbcc tests ONE
// episode's file; Load case 1 loads LoadDFile(11, ldrsb [GS+0xa]).
// ---------------------------------------------------------------------------

const c09Native = () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  return {
    hex: (va, n) => [...bin.subarray(off(va), off(va) + n)].map((b) => b.toString(16).padStart(2, '0')).join(' '),
    u32: (va) => bin.readUInt32LE(off(va)),
    cstr: (va) => {
      let e = off(va);
      while (bin[e] !== 0) e += 1;
      return bin.subarray(off(va), e).toString('latin1');
    },
  };
};
const c09B64 = (bytes) => Buffer.from(bytes).toString('base64');
const c09Raw = (storage) => JSON.parse(storage.getItem(`${ROP6_SAVE_NS}save`));
const c09NewGs = () => createRoP6GameSwitch({ charCount: 2, profileCount: 4 });
const c09Vm = (block) => new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
/** episode 0 (event 100, map {100,-1}, vars[3]=7, inv item 5 @1000) then episode 1 (event 200, map {200,-1} @2000) */
function c09TwoEpisodes() {
  const s = memStorage();
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(0);
  gs.setSwitchEvent(100, 1);
  const inv = new Uint8Array(27);
  const dv = new DataView(inv.buffer);
  for (let i = 0; i < 9; i += 1) dv.setInt16(i * 3, -1, true);
  dv.setInt16(0, 5, true);
  inv[2] = 1;
  const vars = new Int32Array(32);
  vars[3] = 7;
  writeRoP6Save(s, gs, c09Vm(2000), 1000, { saveCase: 0, map: { id: 100, sub: -1 }, vars, inv });
  gs.setCurEpisodeIdx(1);
  gs.setSwitchEvent(100, 0);
  gs.setSwitchEvent(200, 1);
  writeRoP6Save(s, gs, c09Vm(3000), 2000, { saveCase: 0, map: { id: 200, sub: -1 } });
  return { s, gs };
}

test('P6-C09: the device names its D file d_%03d (GetNewFileName @0x1ef81c) and the ports names match, pinned in the theater guest bytes', () => {
  const { hex, u32, cstr } = c09Native();
  // kind 1: `ldr r1,[pc]` @0x1ef852, `ldr r2,[pc]` @0x1ef856, `mov r3,r6` (the episode) @0x1ef858, blx @0x1ef85e.
  assert.equal(hex(0x1ef852, 14), '05 49 20 46 05 4a 33 46 79 44 7a 44 58 f7');
  assert.equal(u32(0x1ef868) + 0x1ef85e, 0x85bb8c, 'literal + (insn+4) = the format string');
  assert.equal(u32(0x1ef86c) + 0x1ef860, 0x85bb94, 'literal + (insn+4) = the prefix string');
  assert.equal(cstr(0x85bb8c), '%s%03d');
  assert.equal(cstr(0x85bb94), 'd_');
  assert.equal(cstr(0x85bb88), 'a', 'the A file is the single name "a"');
  // the old names (never written by the port): GetFileName @0x1ef870
  assert.equal(cstr(0x85bb98), 'a_031');
  assert.equal(cstr(0x85bba0), '%s%s%03d');
  assert.equal(cstr(0x85bbac), 'd_014');
  assert.equal(cstr(0x85bbb4), '_');
  // 0x148434 is the `sprintf` PLT stub: add ip,pc,#0x600000 ; add ip,ip,#0xaa000 ; ldr pc,[ip,#0x748]! -> GOT 0x9f2b84
  // = R_ARM_JUMP_SLOT `sprintf` (.rel.plt, resolved with tools/rop-audit/native_elf.py _relocs()).
  assert.equal(hex(0x148434, 12), '08 c6 8f e2 aa ca 8c e2 48 f7 bc e5');
  const names = [[0, 'd_000'], [1, 'd_001'], [12, 'd_012'], [127, 'd_127'], [-1, 'd_-01'], [-100, 'd_-100'], [200, 'd_-56'], [256, 'd_000']];
  for (const [epi, name] of names) assert.equal(rop6DFileName(epi), name, `sprintf("%s%03d","d_",(signed char)${epi})`);
  assert.equal(rop6DFileEpisode('d_000'), 0);
  assert.equal(rop6DFileEpisode('d_012'), 12);
  assert.equal(rop6DFileEpisode('d_-01'), -1);
  for (const bad of ['d_0', 'd_1', 'd_0000', 'a', 'd_014_000', 'd_-1', 'd_128', 'd_-129', 7, null]) {
    assert.equal(rop6DFileEpisode(bad), null, `${String(bad)} is not a GetNewFileName(1,epi) result`);
  }
});

test('P6-C09: Save case 0 / SaveDFile / IsExistContinueFile take the episode (theater guest bytes)', () => {
  const { hex } = c09Native();
  // case 0 @0x1f0c82: movs r1,#0xb ; ldrsb.w r2,[r3,#0xa] ; bl SaveDFile
  assert.equal(hex(0x1f0c82, 20), '20 4b 20 46 0b 21 7b 44 1b 68 1b 68 93 f9 0a 20 ff f7 af f9');
  assert.equal(hex(0x1f0010, 6), '01 21 ff f7 71 fd', 'SaveDFile -> IsExistOldSaveFile(1,epi)');
  assert.equal(hex(0x1f0016, 4), '01 21 3a 46');
  assert.equal(hex(0x1f0026, 4), 'ff f7 f9 fb', 'read name = GetNewFileName(1,epi)');
  assert.equal(hex(0x1f0032, 4), 'ff f7 f3 fb', 'write name = GetNewFileName(1,epi)');
  assert.equal(hex(0x1f0174, 10), '20 46 39 46 01 22 ff f7 61 fc', 'DeleteDFile(epi,true) removes only the OLD name');
  assert.equal(hex(0x1efbcc, 14), '38 b5 0d 46 2a 46 01 21 04 46 ff f7 8f ff', 'IsExistContinueFile(epi): one episode');
});

test('P6-C09: two episodes keep two D files in one envelope (the SP-02/SP-05/TS-07 reproducer)', () => {
  const { s, gs } = c09TwoEpisodes();
  assert.deepEqual(s.keys(), ['roomofprey6.save'], 'one storage key (the cloud-save allowlist keeps covering every byte)');
  const raw = c09Raw(s);
  assert.equal(raw.format, 'roomofprey6.save/2');
  assert.deepEqual(Object.keys(raw.dFiles).sort(), ['d_000', 'd_001']);
  const r0 = readRoP6Save(s, { epi: 0 });
  assert.equal(r0.gs.getSwitchEvent(100), 1, 'episode 0 keeps its own flags');
  assert.equal(r0.gs.getSwitchEvent(200), 0);
  assert.deepEqual(r0.map, { id: 100, sub: -1 });
  assert.equal(r0.savedAtMs, 1000);
  assert.equal(r0.vars[3], 7);
  assert.equal(r0.inv.length, 27);
  assert.equal(r0.hasD, true);
  assert.equal(r0.dName, 'd_000');
  assert.equal(r0.epi, 0);
  assert.equal(r0.dBytes.length, rop6DFileSize(gs), 'the decoded D payload rides back');
  const r1 = readRoP6Save(s, { epi: 1 });
  assert.equal(r1.gs.getSwitchEvent(100), 0);
  assert.equal(r1.gs.getSwitchEvent(200), 1);
  assert.deepEqual(r1.map, { id: 200, sub: -1 });
  assert.equal(r1.savedAtMs, 2000);
  assert.equal(r1.vars, null, 'episode 1 wrote no bank: nothing of episode 0 leaks in');
  assert.equal(r1.inv, null);
  const def = readRoP6Save(s);
  assert.equal(def.epi, 1, 'no explicit episode = the K-lane [GS+0xa] (Load(1,-1) @0x1e2d4c)');
  assert.equal(def.gs.getSwitchEvent(200), 1);
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1], 'IsExistContinueFile per episode');
  const none = readRoP6Save(s, { epi: 2 });
  assert.equal(none.hasD, false, 'an episode without a file has no Continue');
  assert.equal(none.dBytes, null);
  assert.deepEqual(readRoP6SaveContinueEpis(memStorage()), []);
});

test('P6-C09: A-only Save cases never touch any D file (SaveDFile runs for cases 0/1 only)', () => {
  const { s, gs } = c09TwoEpisodes();
  const before = JSON.stringify(c09Raw(s).dFiles);
  for (const c of [2, 3, 6, 7, 8, 9]) {
    gs.option[4] = 50 + c;
    writeRoP6Save(s, gs, c09Vm(9999), 5000 + c, { saveCase: c });
    assert.equal(JSON.stringify(c09Raw(s).dFiles), before, `case ${c} leaves every D file byte-identical (savedAtMs included)`);
  }
  writeRoP6Save(s, gs, c09Vm(9999), 6000, { saveASlots: ['tutorial', 'challenge', 'k'] });
  assert.equal(JSON.stringify(c09Raw(s).dFiles), before, 'the T37 trio leaves every D file alone');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1]);
});

test('P6-C09: a case-0 write replaces only its own episode file', () => {
  const { s, gs } = c09TwoEpisodes();
  const d1 = JSON.stringify(c09Raw(s).dFiles.d_001);
  const d0 = JSON.stringify(c09Raw(s).dFiles.d_000);
  gs.setCurEpisodeIdx(0);
  gs.setSwitchEvent(300, 1);
  writeRoP6Save(s, gs, c09Vm(4000), 3000, { saveCase: 0, map: { id: 101, sub: -1 } });
  const raw = c09Raw(s);
  assert.equal(JSON.stringify(raw.dFiles.d_001), d1, 'episode 1 file byte-identical, savedAtMs included');
  assert.notEqual(JSON.stringify(raw.dFiles.d_000), d0, 'episode 0 file changed');
  assert.equal(raw.dFiles.d_000.savedAtMs, 3000);
  assert.deepEqual(readRoP6Save(s, { epi: 0 }).map, { id: 101, sub: -1 });
  assert.equal(raw.epi.n, 0, 'the K lane follows the written episode');
});

test('P6-C09: no-case writes and serialize-with-prior keep the other episodes; serialize without a prior yields one record', () => {
  const { s, gs } = c09TwoEpisodes();
  const d1 = JSON.stringify(c09Raw(s).dFiles.d_001);
  gs.setCurEpisodeIdx(0);
  writeRoP6Save(s, gs, c09Vm(7777), 4000); // the doSave / transfer-commit shape: no case
  assert.equal(JSON.stringify(c09Raw(s).dFiles.d_001), d1);
  assert.equal(c09Raw(s).dFiles.d_000.savedAtMs, 4000);
  const withPrior = serializeRoP6Save(gs, c09Vm(1), 5000, { prior: c09Raw(s) });
  assert.deepEqual(Object.keys(withPrior.dFiles).sort(), ['d_000', 'd_001']);
  assert.equal(JSON.stringify(withPrior.dFiles.d_001), d1);
  const alone = serializeRoP6Save(gs, c09Vm(1), 5000);
  assert.deepEqual(Object.keys(alone.dFiles), ['d_000'], 'a single record without a prior');
  // a corrupt/foreign prior counts as none
  const foreign = serializeRoP6Save(gs, c09Vm(1), 5000, { prior: { format: 'roomofprey5.save/1' } });
  assert.deepEqual(Object.keys(foreign.dFiles), ['d_000']);
});

test('P6-C09: a v1 single-slot envelope migrates at read time to the K-lane episode file (legacy: 1) and persists on the next write', () => {
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(3);
  gs.setSwitchEvent(47, 1);
  const flat = rop6SaveSlotView(serializeRoP6Save(gs, c09Vm(2222), 4242, { map: { id: 7, sub: -1 } }));
  const v1 = {
    format: ROP6_SAVE_FORMAT_V1,
    a: flat.a,
    aGeometry: flat.aGeometry,
    epi: flat.epi,
    d: c09B64(saveRoP6DData(gs)),
    vm: flat.vm,
    vmFormat: ROP6_PLAY_POS_FORMAT,
    savedAtMs: 4242,
    map: c09B64(rop6EncodeMapTail({ id: 7, sub: -1 })),
  };
  const key = `${ROP6_SAVE_NS}save`;
  const s = memStorage();
  s.setItem(key, JSON.stringify(v1));
  const rd = readRoP6Save(s);
  assert.equal(rd.dName, 'd_003');
  assert.equal(rd.epi, 3);
  assert.equal(rd.dLegacy, true);
  assert.equal(rd.gs.getSwitchEvent(47), 1);
  assert.deepEqual(rd.map, { id: 7, sub: -1 });
  assert.equal(rd.savedAtMs, 4242);
  assert.deepEqual(readRoP6SaveContinueEpis(s), [3]);
  assert.equal(s.getItem(key), JSON.stringify(v1), 'a read never rewrites the stored value');
  // the first write of any kind persists the migrated record verbatim (+ legacy: 1)
  const live = c09NewGs();
  live.setCurEpisodeIdx(3);
  writeRoP6Save(s, live, c09Vm(1), 9, { saveCase: 3 });
  let raw = c09Raw(s);
  assert.equal(raw.format, 'roomofprey6.save/2');
  assert.deepEqual(raw.dFiles.d_003, { savedAtMs: 4242, d: v1.d, vm: v1.vm, vmFormat: ROP6_PLAY_POS_FORMAT, map: v1.map, legacy: 1 });
  // a case-0 write in episode 1 adds d_001 and keeps d_003 (still legacy)
  live.setCurEpisodeIdx(1);
  writeRoP6Save(s, live, c09Vm(1), 10, { saveCase: 0 });
  raw = c09Raw(s);
  assert.deepEqual(Object.keys(raw.dFiles).sort(), ['d_001', 'd_003']);
  assert.equal(raw.dFiles.d_003.legacy, 1);
  assert.equal(raw.dFiles.d_001.legacy, undefined, 'a fresh write is a current-format record');
  // v1 variants
  assert.deepEqual(rop6NormalizeSaveEnvelope({ ...v1, d: null, vm: '', map: undefined }).dFiles, {}, 'a B001 A-only v1 envelope has no D file');
  const noEpi = { ...v1 };
  delete noEpi.epi;
  assert.deepEqual(Object.keys(rop6NormalizeSaveEnvelope(noEpi).dFiles), ['d_-01'], 'no K episode -> d_-01');
  const mapOnly = { ...v1, d: null };
  s.setItem(key, JSON.stringify(mapOnly));
  assert.deepEqual(readRoP6SaveMapTail(s), { id: 7, sub: -1 }, 'a v1 record with only a Map leg exists');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [], 'but it is no Continue file (no D payload)');
  assert.equal(readRoP6Save(s).hasD, false);
});

test('P6-C09: shape beats the format string; a foreign family still refuses', () => {
  const gs = c09NewGs();
  gs.setSwitchEvent(47, 1);
  const flat = rop6SaveSlotView(serializeRoP6Save(gs, c09Vm(1), 77));
  const s = memStorage();
  // `/2` with top-level d and no dFiles = a v1 shape (what an intermediate writer would produce)
  s.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ ...flat, format: 'roomofprey6.save/2' }));
  const rd = readRoP6Save(s);
  assert.equal(rd.hasD, true);
  assert.equal(rd.dLegacy, true);
  assert.equal(rd.gs.getSwitchEvent(47), 1);
  s.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.throws(() => readRoP6Save(s), /foreign/);
  assert.throws(() => installRoP6Save({ format: 'roomofprey5.save/1' }), /is not roomofprey6/);
  assert.equal(readRoP6SaveMapTail(s), null);
});

test('P6-C09: the stored tails (map/vars/inv) are per episode and never throw', () => {
  const { s } = c09TwoEpisodes();
  assert.deepEqual(readRoP6SaveMapTail(s, 0), { id: 100, sub: -1 });
  assert.deepEqual(readRoP6SaveMapTail(s, 1), { id: 200, sub: -1 });
  assert.equal(readRoP6SaveMapTail(s, 5), null);
  assert.deepEqual(readRoP6SaveMapTail(s), { id: 200, sub: -1 }, 'default = the K-lane episode');
  assert.equal(readRoP6SaveVarsTail(s, 0)[3], 7);
  assert.equal(readRoP6SaveVarsTail(s, 1), null);
  assert.equal(readRoP6SaveInvTail(s, 0).length, 27);
  assert.equal(readRoP6SaveInvTail(s, 1), null);
  assert.equal(readRoP6SaveInvTail(s, 5), null);
  const bad = memStorage();
  bad.setItem(`${ROP6_SAVE_NS}save`, 'not json {{{');
  for (const read of [readRoP6SaveMapTail, readRoP6SaveVarsTail, readRoP6SaveInvTail, readRoP6SaveContinueEpis]) {
    assert.doesNotThrow(() => read(bad, 0));
  }
  assert.equal(readRoP6SaveMapTail(bad, 0), null);
  assert.deepEqual(readRoP6SaveContinueEpis(bad), []);
});

test('P6-C09: the game-root helpers expose the A file + one d_%03d per episode', () => {
  const { s } = c09TwoEpisodes();
  const env = c09Raw(s);
  assert.deepEqual(rop6SaveGameList(env), ['a', 'd_000', 'd_001']);
  assert.equal(rop6SaveGameRead(env, 'a'), env.a);
  assert.equal(rop6SaveGameRead(env, 'd_001'), env.dFiles.d_001.d);
  assert.equal(rop6SaveGameRead(env, 'd_009'), null);
  const wrote = rop6SaveGameWrite(env, 'd_012', 'QUJD', 99);
  assert.deepEqual(wrote.dFiles.d_012, { savedAtMs: 99, d: 'QUJD' }, 'a whole new file: no stale tails');
  assert.deepEqual(rop6SaveGameList(wrote), ['a', 'd_000', 'd_001', 'd_012']);
  assert.equal(JSON.stringify(wrote.dFiles.d_000), JSON.stringify(env.dFiles.d_000), 'the other files are kept');
  const rewrite = rop6SaveGameWrite(env, 'd_000', 'QUJD', 50);
  assert.deepEqual(rewrite.dFiles.d_000, { savedAtMs: 50, d: 'QUJD' }, 'a rewritten file drops its old map/vars/inv/vm');
  assert.equal(rop6SaveGameWrite(env, 'a', 'WFla').a, 'WFla');
  assert.throws(() => rop6SaveGameWrite(env, 'a_031', 'QUJD'), /rop6-transfer-bad-game-rel:a_031/);
  assert.throws(() => rop6SaveGameWrite(env, 'x', 'QUJD'), /rop6-transfer-bad-game-rel:x/);
  const cleared = rop6SaveGameClear(env);
  assert.deepEqual(cleared.dFiles, {});
  assert.equal('a' in cleared, false);
  assert.deepEqual(cleared.epi, env.epi, 'the other shared keys stay (as the DC store clear did)');
  assert.deepEqual(rop6SaveGameList(cleared), []);
  const miss = rop6SaveSlotView(env, 9);
  assert.equal(miss.d, null);
  assert.equal(miss.savedAtMs, null);
  assert.equal(miss.format, ROP6_SAVE_FORMAT_V1);
  assert.equal(rop6NormalizeSaveEnvelope(JSON.stringify(env)).dFiles.d_000.savedAtMs, 1000, 'normalize accepts a JSON string');
  const snap = rop6SaveGameSnapshot(env);
  assert.equal(snap.hasEnvelope, true);
  const partial = rop6SaveGameWrite(cleared, 'a', 'WFla', 777);
  const restored = rop6SaveGameRestore(partial, snap);
  assert.deepEqual(restored, env, 'snapshot/restore preserves every episode D record (map/vars/inv/vm/savedAtMs) and shared lanes');
  assert.equal(JSON.stringify(restored), JSON.stringify(env), 'restored envelope serialises with identical key order');
  assert.equal(rop6SaveGameRestore(partial, rop6SaveGameSnapshot(null)), null, 'restoring an empty snapshot clears a partial envelope');
});

test('P6-C08 S1: every slot-4 write assembles SaveLastDSaveInfo from live state; A-only cases keep the stored body', () => {
  const s = memStorage();
  const gs = c09NewGs();
  gs.setCurEpisodeIdx(2);
  gs.setEpiState(2, 3, 0);
  const slot4 = () => Buffer.from(c01SlotBytes(gs, c09Raw(s), 'lastDSaveInfo')).toString('hex');
  writeRoP6Save(s, gs, new Uint8Array(0), 1700000000123, { saveCase: 0 });
  assert.equal(slot4(), '0102000000017b68e5cf8b010000', 'flag 01; i32 2; u8 (GetEpiState(2)==3) = 1; i64 ms LE');
  assert.deepEqual(gs.lastDSave, { epi: 2, flag: 1, timestamp: 1700000000123 });
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 2, clear: 1, ts: 1700000000123 }, 'd_002 was just written');
  const rec0 = gs.getLastSaveEpiNumAndClear();
  for (const [t, extra] of [[2000, { saveCase: 2 }], [3000, { saveCase: 3 }], [4000, { saveCase: 1 }], [4500, { saveASlots: ['tutorial', 'challenge', 'k'] }]]) {
    writeRoP6Save(s, gs, new Uint8Array(0), t, extra);
    assert.equal(slot4(), '0102000000017b68e5cf8b010000', 'unchanged (case 1 writes no A @0x1f0c56-0x1f0c6a; cases 2/3 and the T37 trio do not list slot 4)');
    assert.deepEqual(gs.getLastSaveEpiNumAndClear(), rec0);
  }
  writeRoP6Save(s, gs, new Uint8Array(0), 5555, {});
  assert.equal(slot4(), '010200000001b315000000000000');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 2, clear: 1, ts: 5555 });
  gs.setCurEpisodeIdx(3);
  writeRoP6Save(s, gs, new Uint8Array(0), 7777, { saveCase: 0 });
  assert.equal(slot4(), '010300000000611e000000000000');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 7777 });
  assert.deepEqual(readRoP6Save(s).gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 7777 }, "the boot's LoadLastDSaveInfo");
  assert.equal(rop6LastDSaveInfo(gs, Number.NaN).timestamp, 0);
});

test('P6-C08 S2: LoadLastDSaveInfo at install — init leg, IsThisEpisodeNum, existence by sxtb, clear = (byte == 1), K-only installs leave it', () => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const s0 = memStorage();
  const g0 = c09NewGs();
  g0.setCurEpisodeIdx(1);
  writeRoP6Save(s0, g0, new Uint8Array(0), 10, { saveCase: 3 });
  assert.deepEqual(readRoP6Save(s0).gs.getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  assert.deepEqual(c09NewGs().getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  const putSlot4 = (st, g, epi, flag, ts) => {
    const env = c09Raw(st);
    const a = rop6B64ToBytes(env.a);
    const off = rop6SfAOffset(g, 4);
    a[off] = 1;
    const dv = new DataView(a.buffer, a.byteOffset, a.byteLength);
    dv.setInt32(off + 1, epi, true);
    a[off + 5] = flag;
    dv.setBigInt64(off + 6, BigInt(ts), true);
    env.a = c09B64(a);
    st.setItem(KEY, JSON.stringify(env));
  };
  const s = memStorage();
  const g = c09NewGs();
  g.setCurEpisodeIdx(0);
  writeRoP6Save(s, g, new Uint8Array(0), 100, { saveCase: 0 });
  const rd = () => readRoP6Save(s).gs.getLastSaveEpiNumAndClear();
  putSlot4(s, g, 201, 1, 9);
  assert.deepEqual(rd(), { present: 0, epi: -1, clear: 0, ts: 0 }, 'IsThisEpisodeNum: cmp #0xc8; hi @0x1a151c');
  putSlot4(s, g, 200, 1, 9);
  assert.deepEqual(rd(), { present: 0, epi: 200, clear: 1, ts: 9 }, 'valid, epi stored @0x1a4234; IsExistContinueFile(sxtb 200 = -56) finds no d_-56');
  const env2 = c09Raw(s);
  env2.dFiles['d_-56'] = env2.dFiles.d_000;
  s.setItem(KEY, JSON.stringify(env2));
  assert.deepEqual(rd(), { present: 1, epi: 200, clear: 1, ts: 9 });
  putSlot4(s, g, 0, 2, 9);
  assert.deepEqual(rd(), { present: 1, epi: 0, clear: 0, ts: 9 }, 'clear = (byte == 1) @0x1f078c-0x1f0796');
  putSlot4(s, g, 0, 1, 9);
  removeEpisodeCheckpoint(s, 0);
  assert.deepEqual(rd(), { present: 0, epi: 0, clear: 1, ts: 9 }, 'the slot survives, the file does not');
  const live = c09NewGs();
  live.setLastSaveEpiNumAndClear(1, 5, 1, 42, () => true);
  installRoP6Save(c09Raw(s), { into: live, aSlots: ['k'] });
  assert.deepEqual(live.getLastSaveEpiNumAndClear(), { present: 1, epi: 5, clear: 1, ts: 42 }, 'Load case 1 reads LoadAData(3) only @0x1f0de6');
});

test('P6-C08 S3: a slot the port wrote before C08 (all-zero body) reads as the K-lane episode\'s record; the next slot-4 write replaces it', () => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const build = ({ withSavedAtMs = true, withD = true, withEpi = true, cleared = false } = {}) => {
    const g = c09NewGs();
    g.setCurEpisodeIdx(3);
    if (cleared) g.setEpiState(3, 3, 0);
    return {
      format: ROP6_SAVE_FORMAT_V1,
      a: c09B64(saveRoP6AFile(g)),
      aGeometry: { kLen: g.kData.length, charCount: 2 },
      ...(withEpi ? { epi: { n: 3, s: c09B64(g.epiStates) } } : {}),
      d: withD ? c09B64(saveRoP6DData(g)) : null,
      vm: '',
      vmFormat: ROP6_PLAY_POS_FORMAT,
      ...(withSavedAtMs ? { savedAtMs: 4242 } : {}),
    };
  };
  const load = (v1) => {
    const s = memStorage();
    s.setItem(KEY, JSON.stringify(v1));
    return { s, rd: readRoP6Save(s) };
  };
  const first = load(build());
  assert.deepEqual(first.rd.gs.lastDSave, { epi: 0, flag: 0, timestamp: 0 });
  assert.deepEqual(first.rd.gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: 4242 });
  assert.deepEqual(load(build({ withSavedAtMs: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 1, epi: 3, clear: 0, ts: null });
  assert.deepEqual(load(build({ withD: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 0, epi: 3, clear: 0, ts: null });
  assert.deepEqual(load(build({ withEpi: false })).rd.gs.getLastSaveEpiNumAndClear(), { present: 0, epi: -1, clear: 0, ts: 0 });
  assert.equal(load(build({ cleared: true })).rd.gs.getLastSaveEpiNumAndClear().clear, 1);
  const g2 = c09NewGs();
  g2.setCurEpisodeIdx(3);
  writeRoP6Save(first.s, g2, new Uint8Array(0), 5000, { saveCase: 0 });
  assert.deepEqual(readRoP6Save(first.s).gs.lastDSave, { epi: 3, flag: 0, timestamp: 5000 });
});

test('P6-C08 S4: removeEpisodeCheckpoint = DeleteDFile(epi, false): only that episode\'s record goes; shared lanes and other files stay byte-identical; never throws', () => {
  const KEY = `${ROP6_SAVE_NS}save`;
  const { s } = c09TwoEpisodes();
  const before = c09Raw(s);
  assert.deepEqual(removeEpisodeCheckpoint(s, 0), { removed: true, dName: 'd_000' });
  const after = c09Raw(s);
  assert.deepEqual(Object.keys(after.dFiles), ['d_001']);
  assert.deepEqual(after.dFiles.d_001, before.dFiles.d_001);
  for (const k of Object.keys(before)) {
    if (k === 'dFiles') continue;
    assert.deepEqual(after[k], before[k], `${k} stays`);
  }
  assert.deepEqual(readRoP6SaveContinueEpis(s), [1]);
  const rawStr = s.getItem(KEY);
  assert.deepEqual(removeEpisodeCheckpoint(s, 0), { removed: false, dName: 'd_000', skip: 'rop6-delete-d-no-file' });
  assert.equal(s.getItem(KEY), rawStr);
  assert.equal(removeEpisodeCheckpoint(memStorage(), 0).skip, 'rop6-delete-d-no-envelope');
  const foreign = memStorage();
  foreign.setItem(KEY, JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.equal(removeEpisodeCheckpoint(foreign, 0).skip, 'rop6-delete-d-foreign-envelope');
  assert.equal(foreign.getItem(KEY), JSON.stringify({ format: 'roomofprey5.save/1' }));
  assert.equal(removeEpisodeCheckpoint(null, 0).refusal, 'rop6-delete-d-no-storage');
  const { s: sThrow } = c09TwoEpisodes();
  const throwing = { getItem: (k) => sThrow.getItem(k), setItem: () => { throw new Error('boom'); } };
  assert.match(removeEpisodeCheckpoint(throwing, 0).refusal, /^rop6-delete-d-write-failed:/);
  assert.equal(rop6DeleteDFileName(0), 'd_000');
  assert.equal(rop6DeleteDFileName(-1), 'd_-01');
  assert.equal(rop6DeleteDFileName(-100), 'd_-100');
  assert.equal(rop6DeleteDFileName(200), 'd_200');
  assert.equal(rop6DFileName(200), 'd_-56', 'ldrsh @0x198caa vs ldrsb @0x1f0c8e');
  const env200 = rop6SaveGameWrite(c09Raw(s), 'd_200', 'AAAA', 1);
  s.setItem(KEY, JSON.stringify(env200));
  assert.equal(removeEpisodeCheckpoint(s, 200).removed, true);
  const g = c09NewGs();
  g.setCurEpisodeIdx(3);
  const v1 = {
    format: ROP6_SAVE_FORMAT_V1,
    a: c09B64(saveRoP6AFile(g)),
    aGeometry: { kLen: g.kData.length, charCount: 2 },
    epi: { n: 3, s: c09B64(g.epiStates) },
    d: c09B64(saveRoP6DData(g)),
    vm: '',
    vmFormat: ROP6_PLAY_POS_FORMAT,
    savedAtMs: 4242,
  };
  const sv1 = memStorage();
  sv1.setItem(KEY, JSON.stringify(v1));
  assert.equal(removeEpisodeCheckpoint(sv1, 3).removed, true);
  const rawV1 = c09Raw(sv1);
  assert.equal(rawV1.format, 'roomofprey6.save/2');
  assert.deepEqual(rawV1.dFiles, {});
});

// ---------------------------------------------------------------------------
// [P6-C10] op198 = Tutorial::Run + SetSwitchExtra(0,id,1) + GameUtilSave::Save(2,-1,-1) +
// StartScriptNetwork(36) (THEATER case @0x19b54c). Save case 2 writes A{3,6}; the Extra pools ride
// the K payload (SaveKData memcpy 0x99 bytes from GS+0x31c0e @0x1a2572-0x1a2580), so the unlock
// survives a reload while every D file, the slot-4 body and the runtime last-save record stay.
// ---------------------------------------------------------------------------

const c10Native = () => {
  const bin = fs.readFileSync(THEATER);
  const load = elfFirstLoad(bin);
  const off = (va) => va - load.pVaddr + load.pOffset;
  const hex = (va, n) => bin.subarray(off(va), off(va) + n).toString('hex');
  /** THUMB-2 BL / B.W (T4) target at `pc`, or null. */
  const branchAt = (pc) => {
    const w1 = bin.readUInt16LE(off(pc));
    const w2 = bin.readUInt16LE(off(pc) + 2);
    if ((w1 & 0xf800) !== 0xf000 || ((w2 & 0xd000) !== 0xd000 && (w2 & 0xd000) !== 0x9000)) return null;
    const S = (w1 >> 10) & 1;
    let imm = (S << 24) | ((~(((w2 >> 13) & 1) ^ S) & 1) << 23) | ((~(((w2 >> 11) & 1) ^ S) & 1) << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
    if (S) imm -= 1 << 25;
    return (pc + 4 + imm) >>> 0;
  };
  return { bin, off, hex, branchAt };
};

test('P6-C10: op198 runs Save(2,-1,-1) between its unlock and its T36 send (THEATER @0x19b54c), byte-identical to the op116 Save leg', () => {
  const { bin, off, hex, branchAt } = c10Native();
  // SetThreadFunc level 2: the delta table @0x199544 is indexed by op - 0x3e (adr/ldr.w/add/bx @0x19953a)
  const caseOf = (op) => ((0x199544 + bin.readUInt32LE(off(0x199544 + 4 * (op - 0x3e)))) & ~1) >>> 0;
  assert.equal(caseOf(198), 0x19b54c, 'op198 -> entry 136 -> 0x19b54c');
  assert.equal(caseOf(116), 0x19b98c, 'op116 -> entry 54 -> 0x19b98c');
  assert.equal(branchAt(0x19b556), 0x1a56ec, 'Tutorial::Run(0x17, 0, 0, 0) comes first');
  assert.equal(hex(0x19b560, 4), 'bdf96820', 'ldrsh.w r2,[sp,#0x68]: the s16 id');
  assert.equal(branchAt(0x19b570), 0x1a2134, 'bl GameSwitch::SetSwitchExtra(0, id, 1, 1, 0)');
  assert.equal(hex(0x19b574, 4), 'dff83c3c', 'ldr.w r3,[pc,#0xc3c]');
  assert.equal(hex(0x19b98c, 4), 'dff82438', 'op116: ldr.w r3,[pc,#0x824]');
  const lit = (pc, imm) => ((pc + 4) & ~3) + imm;
  assert.equal(lit(0x19b574, 0xc3c), 0x19c1b4);
  assert.equal(lit(0x19b98c, 0x824), 0x19c1b4, 'both read the one GameUtilSave GOT literal');
  assert.equal(bin.readInt32LE(off(0x19c1b4)), -0x34c0, 'r5 0x9f2b60 - 0x34c0 = GOT 0x9ef6a0 = &Singleton<GameUtilSave>::_pInstance');
  assert.equal(hex(0x19b578, 6), '4ff0ff320221', 'mov.w r2,#-1; movs r1,#2');
  assert.equal(hex(0x19b990, 6), '4ff0ff320221', 'op116: the same two instructions');
  assert.equal(hex(0x19b582, 2), '1346', 'mov r3,r2: Save(2, -1, -1)');
  assert.equal(branchAt(0x19b584), 0x1f0c20, 'bl GameUtilSave::Save');
  assert.equal(branchAt(0x19b99c), 0x1f0c20, 'op116: bl GameUtilSave::Save');
  assert.equal(hex(0x19b588, 4), '20462421', 'mov r0,r4; movs r1,#0x24: nothing between Save and the send');
  assert.equal(branchAt(0x19b58c), 0x198bbc, 'bl GameScript::StartScriptNetwork(36)');
  assert.equal(branchAt(0x19b590), 0x199270, 'b.w the common SetThreadFunc return (the op table park byte holds the wait)');
  // Save: the lock returns first (ldrb [r0,#0x36] @0x1f0c26, cbz @0x1f0c30, pop @0x1f0c32); case 2 = A{3,6}
  assert.equal(hex(0x1f0c26, 4), '90f83610');
  assert.equal(hex(0x1f0cb2, 2), '0321');
  assert.equal(branchAt(0x1f0cb4), 0x1f0830, 'SaveAData(3): the K payload');
  assert.equal(hex(0x1f0cba, 2), '0621');
  assert.equal(branchAt(0x1f0cbc), 0x1f0830, 'SaveAData(6): the tutorial lane');
  assert.deepEqual(rop6SaveCaseDef(2), { writeD: false, aSlots: ['k', 'tutorial'] });
  // SaveKData: memcpy(buf, GS+0x31c0e, 0x99) = the three 51-byte Extra pools
  assert.equal(hex(0x1a2572, 12), '41f60e41c0f2030171189922', 'movw r1,#0x1c0e; movt r1,#3; adds r1,r6,r1; movs r2,#0x99');
});

test('P6-C10: a Save case 2 write carries the Extra pools (op198 id 17): the unlock reloads; every D file, the slot-4 body and the runtime record stay', () => {
  const { s, gs } = c09TwoEpisodes();
  const before = c09Raw(s);
  const rec0 = gs.getLastSaveEpiNumAndClear();
  const slotHex = (env, name) => Buffer.from(c01SlotBytes(gs, env, name)).toString('hex');
  assert.equal(Array.isArray(before.ext), false, 'no unlock yet: the ext carry is absent (fresh pools)');
  assert.equal(gs.setSwitchExtra(0, 17, 1, [103, 30, 30]), true, 'SetSwitchExtra(kind 0, id 17, 1): the first unlock lands');
  writeRoP6Save(s, gs, c09Vm(9999), 5000, { saveCase: 2 });
  const after = c09Raw(s);
  assert.equal(JSON.stringify(after.dFiles), JSON.stringify(before.dFiles), 'both D files byte-identical (case 2 calls no SaveDFile)');
  assert.equal(slotHex(after, 'lastDSaveInfo'), slotHex(before, 'lastDSaveInfo'), 'slot 4 is not a case-2 slot');
  assert.deepEqual(gs.getLastSaveEpiNumAndClear(), rec0, 'no SetLastSaveEpiNumAndClear after a case-2 write');
  assert.deepEqual([c01SlotBytes(gs, after, 'k')[0], c01SlotBytes(gs, after, 'tutorial')[0]], [1, 1], 'the A{3,6} flags');
  const pools = after.ext.map((p) => rop6B64ToBytes(p));
  assert.deepEqual(pools.map((p) => p.length), [51, 51, 51], 'three 51-byte pools (0x99 = 3 x 51)');
  assert.equal(pools[0][4], 0x10, 'Set2BitSwitch @0x1a0e94: byte 17 >> 2 = 4, pair 1: 1 << (3 - 1) * 2 = 0x10');
  assert.equal(pools.flatMap((p) => [...p]).filter((v) => v !== 0).length, 1, 'nothing else is set');
  const back = readRoP6Save(s);
  assert.equal(back.gs.getSwitchExtra(0, 17), 1, 'the reload reads ending 17 unlocked');
  assert.equal(back.hasD, true, 'the K-lane episode (1) still owns its Continue file');
  assert.deepEqual(readRoP6SaveContinueEpis(s), [0, 1]);
  // A repeated op198 on the same id: SetSwitchExtra skips (cur > 0 and value == 1) but the Save
  // still runs (no branch between the two calls); the stored byte stays 0x10.
  assert.equal(gs.setSwitchExtra(0, 17, 1, [103, 30, 30]), false);
  writeRoP6Save(s, gs, c09Vm(9999), 6000, { saveCase: 2 });
  assert.equal(rop6B64ToBytes(c09Raw(s).ext[0])[4], 0x10);
  assert.equal(JSON.stringify(c09Raw(s).dFiles), JSON.stringify(before.dFiles));
});
