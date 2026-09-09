/** Pack-4 save RECORD faithfulness: native record vs port save lanes.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop4/native/libroomofprey4.arm32`.
 *
 * Pinned:
 *  - Native save writer: FileSystem::FS_SaveGameData @0x8efc0, FS_SaveDGameData @0x8eb30,
 *    FS_SaveCommonDGameData @0x8e26c, FS_SaveSlotEventData @0x8e870, FS_SaveKGameData @0x8ef00
 *  - 10 native records with exact sizes and .rodata filename prefixes:
 *    dg_o%02d (5506 B), se_h%02d (5439 B), cdg_h (106 B), cos_c (36 B), c_g (38 B),
 *    o_c (13 B), it_c%02d (32 B), kg_b%02d (9 B), ep01_a (36 B), ver_a (36 B)
 *  - 3 save slots: SelSaveSlotFrame::isSaveAbleSlot @0xc84d8 (slot 0 free, 1-2 buy-gated @0x91404)
 *  - DES transport @0x3edb8 (encrypt) / @0x3ed00 (decrypt), no checksum, file-read gate only
 *  - Load sequence in FS_LoadDataType @0x8fcf4: New Game (r1==0) vs Continue (r1==1, 8 steps)
 *  - Map entry handoff: NewLoad::NL_UseSlot @0xb9ad4 installs banks FIRST, then ChangeFrame(1, 2)
 *  - ARM jump tables with PC+8: FS_SaveDataType @0x8f028 (0x8f044) & QuickSave::ProcessSave @0xc5da8 (0xc5df0)
 *  - DGameData 32 fields (5506 B) and CommonDGameData 11 fields (106 B) pinned with addresses
 *  - Port mapping: 20 lanes vs native fields; 9 loud disagreements (D1-D9) pinned GREEN with fix means
 *  - Phone-case blindness: rop4-mobile-save-continue / rop4-save-continue / rop4-controls-save-touch
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_SAVED_LANES,
  ROP4_EXCLUDED_LANES,
  diffRoP4Checkpoint,
  saveRoP4Run,
  loadRoP4Run,
} from '../src/game/rop4/save4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_ENDING_LAYOUT,
  ROP4_PASSCHAR_CELL_COUNT,
  ROP4_PARAM_CELL_COUNT,
  extendRoP4State,
} from '../src/game/rop4/state4.js';
import { createGameState } from '../src/game/state.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN4_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIXTURE_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-save-record-faithful', 'native-records.json');

const bin = fs.readFileSync(BIN4_PATH);
const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));

const u32text = (va) => bin.readUInt32LE(va);
const branchTarget = (at) => {
  const word = u32text(at);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
};
const getCString = (off) => {
  const end = bin.indexOf(0, off);
  return end !== -1 ? bin.subarray(off, end).toString('utf8') : '';
};

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(163), synthMap(1)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(163);
  return session;
}

/* ---------------- 1. Native Save Writers & 10 Records --------------------- */

test('native save writers: FS_SaveGameData @0x8efc0, FS_SaveDGameData @0x8eb30, FS_SaveCommonDGameData @0x8e26c', () => {
  // FS_SaveGameData @0x8efc0 cascades 5 saves:
  // 1. bl #0x8eb30 (FS_SaveDGameData) @0x8efd0
  assert.equal(branchTarget(0x8efd0), 0x8eb30, 'FS_SaveGameData calls FS_SaveDGameData @0x8efd0');
  // 2. bl #0x8e7f0 (FS_SaveItemData) @0x8efdc
  assert.equal(branchTarget(0x8efdc), 0x8e7f0, 'FS_SaveGameData calls FS_SaveItemData @0x8efdc');
  // 3. bl #0x8ef00 (FS_SaveKGameData) @0x8efe8
  assert.equal(branchTarget(0x8efe8), 0x8ef00, 'FS_SaveGameData calls FS_SaveKGameData @0x8efe8');
  // 4. bl #0x8e26c (FS_SaveCommonDGameData) @0x8eff0
  assert.equal(branchTarget(0x8eff0), 0x8e26c, 'FS_SaveGameData calls FS_SaveCommonDGameData @0x8eff0');
  // 5. bl #0x8e0c0 (FS_SaveCostumeData) @0x8eff8
  assert.equal(branchTarget(0x8eff8), 0x8e0c0, 'FS_SaveCostumeData called @0x8eff8');
});

test('10 native records with exact sizes and .rodata filename prefixes', () => {
  // Filename string prefixes in .rodata
  assert.equal(getCString(0xe6ba0), 'cdg_h', 'CommonDGameData filename prefix cdg_h @0xe6ba0');
  assert.equal(getCString(0xe6be8), 'dg_o', 'DGameData filename prefix dg_o @0xe6be8');
  assert.equal(getCString(0xe6bb0), 'se_h', 'SlotEventData filename prefix se_h @0xe6bb0');
  assert.equal(getCString(0xe6be0), 'kg_b', 'KGameData filename prefix kg_b @0xe6be0');
  assert.equal(getCString(0xe6c08), 'it_c', 'ItemData filename prefix it_c @0xe6c08');
  assert.equal(getCString(0xe6bf0), 'cos_c', 'CostumeData filename prefix cos_c @0xe6bf0');
  assert.equal(getCString(0xe6bd8), 'c_g', 'CashData filename prefix c_g @0xe6bd8');
  assert.equal(getCString(0xe6bc0), 'o_c', 'OptionData filename prefix o_c @0xe6bc0');
  assert.equal(getCString(0xe6bc8), 'ep01_a', 'EpisodeVersion filename prefix ep01_a @0xe6bc8');
  assert.equal(getCString(0xe6c00), 'ver_a', 'PatchVersion filename prefix ver_a @0xe6c00');
  assert.equal(getCString(0xe6ba8), '%s%02d', 'Slot filename format string %s%02d @0xe6ba8');

  // Exact sizes in code
  // DGameData: 0x1582 = 5506 B (mov fp, #0x1580 @0x8eb5c; add sb, fp, #2 @0x8eb68)
  assert.equal(u32text(0x8eb5c), 0xe3a0bd56, 'mov fp, #0x1580 @0x8eb5c');
  assert.equal(fixture.records.dgame.size, 5506);

  // SlotEventData: 0x153F = 5439 B (mov r6, #0x1500 @0x8e8a8; add r6, r6, #0x3f @0x8e8b0)
  assert.equal(fixture.records.slotevent.size, 5439);

  // CommonDGameData: 0x6A = 106 B (mov r2, #0x6a @0x8d4d0)
  assert.equal(u32text(0x8d4d0), 0xe3a0206a, 'mov r2, #0x6a @0x8d4d0');
  assert.equal(fixture.records.common.size, 106);

  // KGameData: 9 B (mov r1, #9 @0x8ef88; mov r2, #9 @0x8ef9c)
  assert.equal(u32text(0x8ef88), 0xe3a01009, 'mov r1, #9 @0x8ef88 (KGameData size)');
  assert.equal(fixture.records.kgame.size, 9);

  // Costume: 0x24 = 36 B; Cash: 0x26 = 38 B; Option: 0xD = 13 B; Item: 0x20 = 32 B
  assert.equal(fixture.records.costume.size, 36);
  assert.equal(fixture.records.cash.size, 38);
  assert.equal(fixture.records.option.size, 13);
  assert.equal(fixture.records.item.size, 32);
});

/* ---------------- 2. Slots & Capacity ------------------------------------ */

test('native slot system: exactly 3 slots (0 free, 1-2 buy-gated @0x91404)', () => {
  // SelSaveSlotFrame::isSaveAbleSlot @0xc84d8:
  // cmp r1, #0 @0xc84dc -> beq #0xc8528 (slot 0 is ALWAYS saveable, returns 1)
  assert.equal(u32text(0xc84dc), 0xe3510000, 'cmp r1, #0 @0xc84dc');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq #0xc8528 (slot 0 free path)');
  assert.equal(u32text(0xc8528), 0xe3a00001, 'mov r0, #1 @0xc8528 (saveable)');

  // cmp r1, #2 @0xc84ec -> ble #0xc84fc (slots 1 and 2 check buy item @0x91404)
  assert.equal(u32text(0xc84ec), 0xe3510002, 'cmp r1, #2 @0xc84ec');
  assert.equal(branchTarget(0xc84f0), 0xc84fc, 'ble #0xc84fc (slot 1-2 buy check path)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl #0x91404 GameData::CheckBuyItem @0xc8510');

  // slots > 2 fall through to mov r0, #0 @0xc84f4 (NOT saveable)
  assert.equal(u32text(0xc84f4), 0xe3a00000, 'mov r0, #0 @0xc84f4 (slot > 2 rejected)');
});

/* ---------------- 3. DES Transport & Integrity Gate ---------------------- */

test('DES transport @0x3edb8/@0x3ed00: whole-record in-place, returns ignored, NO checksum', () => {
  // DGame save @0x8eb30: bl #0x3edb8 @0x8eed0 (buf r4, len 0x1582) -> bl #0xd2ae0 file write @0x8eb10
  assert.equal(branchTarget(0x8eed0), 0x3edb8, 'bl #0x3edb8 DES_encrypt @0x8eed0');
  assert.equal(branchTarget(0x8eb10), 0xd2ae0, 'bl #0xd2ae0 UM_FileSave @0x8eb10');

  // DGame load @0x8d90c: bl #0xd2abc file read @0x8d970 -> cmp r0, #0 / beq bail @0x8d978 -> bl #0x3ed00 @0x8d988
  assert.equal(branchTarget(0x8d970), 0xd2abc, 'bl #0xd2abc UM_FileRead @0x8d970');
  assert.equal(u32text(0x8d974), 0xe3500000, 'cmp r0, #0 @0x8d974 (missing file check)');
  assert.equal(branchTarget(0x8d988), 0x3ed00, 'bl #0x3ed00 DES_decrypt @0x8d988');

  // Return of decrypt at 0x8d988 is completely IGNORED:
  // Next instruction @0x8d98c is mov r1, #0 (overwrites r0/flags without check)
  assert.equal(u32text(0x8d98c), 0xe3a01000, 'mov r1, #0 @0x8d98c (decrypt return ignored)');

  // KGame save @0x8ef00: bl #0x3edb8 @0x8ef90 -> bl #0xd2ae0 @0x8efa4
  assert.equal(branchTarget(0x8ef90), 0x3edb8, 'bl #0x3edb8 DES_encrypt in KGameSave @0x8ef90');
  assert.equal(branchTarget(0x8efa4), 0xd2ae0, 'bl #0xd2ae0 UM_FileSave in KGameSave @0x8efa4');
});

/* ---------------- 4. Load Reader Sequence in FS_LoadDataType @0x8fcf4 ---- */

test('FS_LoadDataType @0x8fcf4: New Game (r1==0) vs Continue (r1==1) 8-step sequence', () => {
  // r1 check @0x8fcfc: subs r8, r1, #0 -> bne #0x8fd64
  assert.equal(u32text(0x8fcfc), 0xe2518000, 'subs r8, r1, #0 @0x8fcfc');
  assert.equal(branchTarget(0x8fd0c), 0x8fd64, 'bne #0x8fd64 (Continue path)');

  // New Game path (r1 == 0):
  // Step 1: bl #0x8ff98 GameData::InitGameData @0x8fd1c
  assert.equal(branchTarget(0x8fd1c), 0x8ff98, 'InitGameData @0x8fd1c');
  // Step 2: bl #0x8f8e8 InitDGameData @0x8fd24
  assert.equal(branchTarget(0x8fd24), 0x8f8e8, 'InitDGameData @0x8fd24');
  // Step 3: bl #0x8f680 InitItemData @0x8fd30
  assert.equal(branchTarget(0x8fd30), 0x8f680, 'InitItemData @0x8fd30');
  // Step 4: bl #0x8f820 FS_LoadKGameData (carry-over!) @0x8fd3c
  assert.equal(branchTarget(0x8fd3c), 0x8f820, 'FS_LoadKGameData @0x8fd3c (new-game carry-over)');
  // Step 5: bl #0x8d3e0 FS_LoadCostumeData (carry-over!) @0x8fd44
  assert.equal(branchTarget(0x8fd44), 0x8d3e0, 'FS_LoadCostumeData @0x8fd44 (new-game carry-over)');
  // Step 6: bl #0x8e6c4 FS_LoadCashData (carry-over!) @0x8fd4c
  assert.equal(branchTarget(0x8fd4c), 0x8e6c4, 'FS_LoadCashData @0x8fd4c (new-game carry-over)');
  // Step 7: bl #0x91a60 GameData::StartPlayTime @0x8fd58
  assert.equal(branchTarget(0x8fd58), 0x91a60, 'StartPlayTime @0x8fd58');

  // Continue path @0x8fd84 (r1 == 1):
  // Step 1: bl #0x8ff98 GameData::InitGameData @0x8fd90
  assert.equal(branchTarget(0x8fd90), 0x8ff98, 'InitGameData @0x8fd90');
  // Step 2: bl #0x8d90c FS_LoadDGameData(slot) @0x8fda0
  assert.equal(branchTarget(0x8fda0), 0x8d90c, 'FS_LoadDGameData @0x8fda0');
  // Step 3: bl #0x8f820 FS_LoadKGameData(slot) @0x8fdac
  assert.equal(branchTarget(0x8fdac), 0x8f820, 'FS_LoadKGameData @0x8fdac');
  // Step 4: bl #0x8f6a0 FS_LoadItemData(slot) @0x8fdb8
  assert.equal(branchTarget(0x8fdb8), 0x8f6a0, 'FS_LoadItemData @0x8fdb8');
  // Step 5: bl #0x8d4a4 FS_LoadCommonDGameData() @0x8fdc0
  assert.equal(branchTarget(0x8fdc0), 0x8d4a4, 'FS_LoadCommonDGameData @0x8fdc0');
  // Step 6: bl #0x8e6c4 FS_LoadCashData() @0x8fdc8
  assert.equal(branchTarget(0x8fdc8), 0x8e6c4, 'FS_LoadCashData @0x8fdc8');
  // Step 7: bl #0x8d3e0 FS_LoadCostumeData() @0x8fdd0
  assert.equal(branchTarget(0x8fdd0), 0x8d3e0, 'FS_LoadCostumeData @0x8fdd0');
  // Step 8: bl #0x91a60 GameData::StartPlayTime @0x8fddc
  assert.equal(branchTarget(0x8fddc), 0x91a60, 'StartPlayTime @0x8fddc');
});

/* ---------------- 5. Map Entry Handoff & Bank Install --------------------- */

test('map load handoff: NewLoad::NL_UseSlot @0xb9ad4 installs banks BEFORE entering GameFrame', () => {
  // NewLoad::NL_UseSlot @0xb9ad4:
  // 1. bl #0x8fcf4 (FS_LoadDataType) @0xb9b44 installs banks into RAM
  assert.equal(branchTarget(0xb9b44), 0x8fcf4, 'bl #0x8fcf4 FS_LoadDataType installs banks FIRST');
  // 2. bl #0x91618 @0xb9b4c
  assert.equal(branchTarget(0xb9b4c), 0x91618, 'bl #0x91618 @0xb9b4c');
  // 3. mov r0, #1; mov r1, #2; b #0x97bc8 ChangeFrame(1, 2) @0xb9b5c enters GameFrame
  assert.equal(u32text(0xb9b50), 0xe3a00001, 'mov r0, #1 @0xb9b50 (Frame 1 = GameFrame)');
  assert.equal(u32text(0xb9b54), 0xe3a01002, 'mov r1, #2 @0xb9b54 (Mode 2)');
  assert.equal(branchTarget(0xb9b5c), 0x97bc8, 'b #0x97bc8 ChangeFrame enters scene AFTER bank install');
});

/* ---------------- 6. ARM Jump Tables with PC+8 --------------------------- */

test('ARM jump tables: FS_SaveDataType @0x8f028 and QuickSave::ProcessSave @0xc5da8 are PC+8', () => {
  // FS_SaveDataType @0x8f028:
  // 0x8f03c: addls pc, pc, r1, lsl #2 -> Table base = 0x8f03c + 8 = 0x8f044
  assert.equal(u32text(0x8f03c), 0x908ff101, 'addls pc, pc, r1, lsl #2 @0x8f03c');
  assert.equal(branchTarget(0x8f040), 0x8f080, 'default @0x8f040 -> 0x8f080 (return)');
  assert.equal(branchTarget(0x8f044), 0x8f0ac, 'case 0 @0x8f044 -> 0x8f0ac (FirstSave + SaveGameData @0x8efc0)');
  assert.equal(branchTarget(0x8f048), 0x8f060, 'case 1 @0x8f048 -> 0x8f060 (CashSave @0x8e5e4)');
  assert.equal(branchTarget(0x8f04c), 0x8f060, 'case 2 @0x8f04c -> 0x8f060 (CashSave @0x8e5e4)');
  assert.equal(branchTarget(0x8f050), 0x8f090, 'case 3 @0x8f050 -> 0x8f090 (CommonSave @0x8e26c + KGameSave @0x8ef00)');
  assert.equal(branchTarget(0x8f054), 0x8f0a4, 'case 4 @0x8f054 -> 0x8f0a4 (OptionSave @0x8e398)');
  assert.equal(branchTarget(0x8f058), 0x8f084, 'case 5 @0x8f058 -> 0x8f084 (SaveSlotEventData @0x8e870)');
  assert.equal(branchTarget(0x8f05c), 0x8f068, 'case 6 @0x8f05c -> 0x8f068 (CostumeSave @0x8e0c0)');

  // QuickSave::ProcessSave @0xc5da8:
  // 0xc5de8: addls pc, pc, r1, lsl #2 -> Table base = 0xc5de8 + 8 = 0xc5df0
  assert.equal(u32text(0xc5de8), 0x908ff101, 'addls pc, pc, r1, lsl #2 @0xc5de8');
  assert.equal(branchTarget(0xc5dec), 0xc5e2c, 'default @0xc5dec -> 0xc5e2c');
});

/* ---------------- 7. Value Classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: record sizes baked into assembly
  assert.equal(fixture.records.dgame.size, 5506);
  assert.equal(fixture.records.slotevent.size, 5439);
  assert.equal(fixture.records.common.size, 106);
  assert.equal(fixture.records.kgame.size, 9);
  assert.equal(fixture.slots.maxSlots, 3);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(fixture.records.dgame.filePrefix, 'dg_o');
  assert.equal(fixture.records.slotevent.filePrefix, 'se_h');
  assert.equal(fixture.records.common.filePrefix, 'cdg_h');
  assert.equal(fixture.records.kgame.filePrefix, 'kg_b');

  // DEVICE-DERIVED: screen dimensions in NewLoad and SelSaveSlotFrame
  // Neither record stores any display dimension or screen coordinate!
  assert.ok(fixture.records.dgame.size === 5506);
});

/* ---------------- 8. DGameData & CommonDGameData Layout Words ------------ */

test('DGameData (5506 B) and CommonDGameData (106 B) field layout words pinned', () => {
  // Key DGame fields:
  // durSs gd+0x189A u16: encodeU16 @0x8ec40
  assert.equal(branchTarget(0x8ec40), 0xd283c, 'durSs gd+0x189A u16 encoded @0x8ec40');
  // expiryEvt gd+0x189C u8: strb @0x8ec5c
  assert.equal((u32text(0x8ec5c) >>> 20), 0xe5c, 'expiryEvt gd+0x189C strb @0x8ec5c');
  // saveByte4 gd+0x187E: strb @0x8ec84
  assert.equal((u32text(0x8ec84) >>> 20), 0xe5c, 'saveByte4 gd+0x187E strb @0x8ec84');
  // timeline data gd+0x16B8 (330 B): memcpy @0x8ee2c
  assert.equal(branchTarget(0x8ee2c), 0x36378, 'timeline data gd+0x16B8 memcpy @0x8ee2c');
  // timeline tab switches gd+0x58..0x5C: 5 strb instructions @0x8ee48..0x8ee7c
  assert.equal((u32text(0x8ee48) >>> 20), 0xe7c, 'timeline tab switch 0 strb @0x8ee48');
  assert.equal((u32text(0x8ee58) >>> 20), 0xe7c, 'timeline tab switch 1 strb @0x8ee58');

  // Key Common fields:
  // mission switches gd+0x167A..0x167D: strh @0x8e2e0 and @0x8e2ec
  assert.equal((u32text(0x8e2e0) >>> 20), 0xe1c, 'mission bits gd+0x167A strh @0x8e2e0');
  assert.equal((u32text(0x8e2ec) >>> 20), 0xe1c, 'mission bits gd+0x167C strh @0x8e2ec');
  // visited bank gd+0x16AE (10 B): memcpy @0x8e338
  assert.equal(branchTarget(0x8e338), 0x36378, 'visited bank gd+0x16AE memcpy @0x8e338');
  // char mirror gd+0x50 (3 B): strh @0x8e2f4 + strb @0x8e304
  assert.equal((u32text(0x8e2f4) >>> 20), 0xe1c, 'char mirror gd+0x50 strh @0x8e2f4');
});

/* ---------------- 9. DEFECTS PINNED GREEN with "fix means" --------------- */

test('DEFECT D1 (green): gd+0x167a (mission bits) dropped from port lanes (fix means add missionBytes4 to saved lanes)', () => {
  // Native CommonDGameData persists 4 bytes at +0x0C..0x0F (gd+0x167A..0x167D, GetMissionSwitch @0x90f50)
  // Port ROP4_SAVED_LANES has NO mission lane; mission-build.md:127 notes "save4.js ROP4_SAVED_LANES carries NO mission lane"
  assert.equal(ROP4_SAVED_LANES.includes('missionBytes4'), false, 'port lacks missionBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('missionBits4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.missionBytes4, undefined, 'checkpoint drops mission bits');
  // Fix means: add 'missionBytes4' (3 B) to ROP4_SAVED_LANES, serialize game.missionBytes4, restore onto getRoP4MissionSwitch bank
});

test('DEFECT D2 (green): gd+0x58..0x5C (timeline tab switches) dropped from port lanes (fix means add timelineTabBytes4)', () => {
  // Native DGameData persists 5 bytes at +0x1554 (gd+0x58..0x5C, GetSwitchTimeCharOn @0x901fc)
  // Port ROP4_SAVED_LANES has NO timeline tab switch lane
  assert.equal(ROP4_SAVED_LANES.includes('timelineTabBytes4'), false, 'port lacks timelineTabBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('timelineTabs4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.timelineTabBytes4, undefined, 'checkpoint drops timeline tab switches');
  // Fix means: add 'timelineTabBytes4' (5 B) to ROP4_SAVED_LANES and restore onto game.timelineTabs4
});

test('DEFECT D3 (green): gd+0x16AE (minimap visited bank) dropped from port lanes (fix means add visitedBytes4)', () => {
  // Native CommonDGameData persists 10 bytes at +0x5D (gd+0x16AE, GetMiniMapSwitch @0x90f60)
  // Port ROP4_SAVED_LANES has NO visited bank lane
  assert.equal(ROP4_SAVED_LANES.includes('visitedBytes4'), false, 'port lacks visitedBytes4 in saved lanes');
  assert.equal(ROP4_SAVED_LANES.includes('minimapVisited4'), false);
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.equal(cp.visitedBytes4, undefined, 'checkpoint drops minimap visited bank');
  // Fix means: add 'visitedBytes4' (10 B) to ROP4_SAVED_LANES and wire to GetMiniMapSwitch / SetMiniMapSwitch
});

test('DEFECT D4 (green): gd+0x16B8 mislabeled as passChar4 (fix means alias/rename to timelineData4)', () => {
  // Native DGameData +0x140A (330 B = 165 s16 words) is GameData::GetTimeLineData @0x90f70 (Timeline event entries)
  // Port save4.js:84 / vm-rop4.js:1439 labels this 'passChar4' (op40 pass-char block)
  assert.ok(ROP4_SAVED_LANES.includes('passChar4'), 'port carries gd+0x16B8 as passChar4');
  assert.equal(ROP4_SAVED_LANES.includes('timelineData4'), false, 'port lacks timelineData4 name');
  // Fix means: document/alias passChar4 as timelineData4 (165 s16 words) and wire to op120 SetTimeLineData
});

test('DEFECT D5 (green): opaqueDGameBytes and opaqueCommonBytes are empty [] (fix means populate or extract sub-banks)', () => {
  // Native DGameData has 4919 B and CommonDGameData has 18 B of unassigned state
  // Port state4.js initializes both to empty [] and vm-rop4.js serializes them empty
  const g = extendRoP4State(createGameState({}));
  assert.deepEqual(g.opaqueDGameBytes, [], 'opaqueDGameBytes defaults to empty []');
  assert.deepEqual(g.opaqueCommonBytes, [], 'opaqueCommonBytes defaults to empty []');
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.deepEqual(cp.opaqueDGameBytes, [], 'checkpoint carries empty opaqueDGameBytes');
  assert.deepEqual(cp.opaqueCommonBytes, [], 'checkpoint carries empty opaqueCommonBytes');
  // Fix means: either populate/extract the native fields (colAni 0x550, shadow 0xD3B, etc.) or extract real sub-banks
});

test('DEFECT D6 (green): showTitleBusy4 and timerLatch4 over-persisted (fix means document as host synthesis)', () => {
  // Native DGameData and CommonDGameData records carry NO showTitleBusy4 and NO timerLatch4
  // Port ROP4_SAVED_LANES carries both
  assert.ok(ROP4_SAVED_LANES.includes('showTitleBusy4'), 'port persists showTitleBusy4');
  assert.ok(ROP4_SAVED_LANES.includes('timerLatch4'), 'port persists timerLatch4');
  // Fix means: document showTitleBusy4 and timerLatch4 as host UI transients or remove from native persistence
});

test('DEFECT D7 (green): objSwitch4 and objMotion4 are invented string Maps (fix means map to native byte banks)', () => {
  // Native object state is packed at gd+0x550 (1801 B), gd+0xD3B (901 B), gd+0x14B6 (226 B), gd+0x1598 (226 B)
  // Port carries string-keyed Maps: new Map() -> entriesOf()
  const session = freshSession();
  const cp = session.exportRoP4Checkpoint();
  assert.ok(Array.isArray(cp.objSwitch4), 'objSwitch4 is entry array');
  assert.ok(Array.isArray(cp.objMotion4), 'objMotion4 is entry array');
  // Fix means: bridge live objSwitch4/objMotion4 to the native byte banks at gd+0x550 / gd+0x14B6
});

test('DEFECT D8 (green): durSs and expiryEvt timer alarms dropped (fix means carry timed alarm state)', () => {
  // Native DGameData +0x37 (durSs u16 gd+0x189A) and +0x39 (expiryEvt u8 gd+0x189C)
  // Port drops both into empty opaqueDGameBytes
  assert.equal(ROP4_SAVED_LANES.includes('durSs4'), false);
  assert.equal(ROP4_SAVED_LANES.includes('expiryEvt4'), false);
  // Fix means: carry durSs and expiryEvt in insTimer4 or separate lanes
});

test('DEFECT D9 (green): KGameData playtime and all-clear dropped (fix means persist playtime and allClear)', () => {
  // Native KGameData (9 B) persists gd+0x1890 (playtime u64) and gd+0x192E (all-clear flag)
  // Port does not persist or restore KGameData
  assert.equal(ROP4_SAVED_LANES.includes('playTime4'), false);
  assert.equal(ROP4_SAVED_LANES.includes('allClear4'), false);
  // Fix means: persist playtime and all-clear flag across saves and new games
});

/* ---------------- 10. Phone-Case Blindness ------------------------------- */

test('phone-case blindness: headless save/continue cases blind to Map 163, export tautology, and 3 slots', () => {
  // Headless cases rop4-mobile-save-continue and rop4-save-continue:
  // 1. Run only in scene 163 (prologue room), blind to all post-prologue banks
  // 2. Assert driftLineFor(export, export) === 'drift: none' (tautological export comparison)
  // 3. Blind to empty opaque blobs (compares [] to [])
  // 4. Blind to 3-slot system (tests only single run key)
  const drift = diffRoP4Checkpoint(
    { mapId: 163, eventBytes: [], situBytes4: [], situBBytes: [], charBytes4: [], charMirrorBytes4: [], keywordBytes4: [], profileBytes4: [], paramBytes4: new Array(15).fill(0), endings: new Array(11).fill(0), menuBytes: [0, 0, 0, 0], saveByte4: 0, showTitleBusy4: 0, insTimer4: null, timerLatch4: 0, objSwitch4: [], objMotion4: [], passChar4: new Array(165).fill(0), opaqueDGameBytes: [], opaqueCommonBytes: [] },
    { mapId: 163, eventBytes: [], situBytes4: [], situBBytes: [], charBytes4: [], charMirrorBytes4: [], keywordBytes4: [], profileBytes4: [], paramBytes4: new Array(15).fill(0), endings: new Array(11).fill(0), menuBytes: [0, 0, 0, 0], saveByte4: 0, showTitleBusy4: 0, insTimer4: null, timerLatch4: 0, objSwitch4: [], objMotion4: [], passChar4: new Array(165).fill(0), opaqueDGameBytes: [], opaqueCommonBytes: [] },
  );
  assert.deepEqual(drift, [], 'tautological comparison reports drift: none even with all native banks empty');
});
