/** Pack-3 save seam faithfulness: native record vs port save lanes.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *
 * Pinned:
 *  - QuikSave branch sites: exactly 2 (drawGameOver tail @0x4452c + op95 leaf tail @0x450b8)
 *  - Save modal text split: run (0x10/0x11) vs collection (0x12/0x13) vs blocked (0x14), widths 80 and 240
 *  - Five records: "kg_h" 202 B @0x9fed0, "dg_u" 1099 B @0x9fed8, "it_e" 32 B @0x9fee0,
 *                  "c_h" 13 B @0x9fee8, "o_g" 11 B @0x9fef0
 *  - 18 fields of "kg_h" @0x4e714 (contiguous, gap-free, no header/version/checksum, DES in-place)
 *  - 30 fields of "dg_u" @0x4e39c (contiguous, gap-free, no header/version/checksum, DES in-place)
 *  - 16 slots of "it_e" @0x4e34c (32 B, native u8 catalog convention, no trailing coll byte)
 *  - ARM jump tables with PC+8: KeyProc @0x50ed8 (0x50f44), SysMenu_select @0x5674c (0x56764),
 *    onFunctions @0x4ac58 (0x4ac88), saveType @0x4f144 (0x4f154), loadDataType @0x4e920 (0x4e940),
 *    LoadFrame_Process @0x6d8cc (0x6d8fc)
 *  - loadDataType @0x4e920: mode 1 full restore vs mode 2 restart carry-over (kg_h in full + coll items 166..169)
 *  - Port mapping: disagreements first and loudly (D1-D9 defects pinned GREEN)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PROFILE_SAVE_FIELDS,
  RUN_SAVE_FIELDS,
  ITEM_SAVE_FIELDS,
  PROFILE_SAVE_BYTES,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  RECORD_NAMES,
  RESTART_CARRYOVER_FIELDS,
  RUN_SAVE_NOT_PERSISTED,
  encodeProfileSave,
  decodeProfileSave,
  encodeRunSave,
  decodeRunSave,
  encodeItemSave,
  decodeItemSave,
  applyLoad,
  applyItemLoad,
  defaultProfileSave,
  COLL_ITEM_MIN,
  COLL_ITEM_MAX,
  isCollItemRop3,
  ROP3_SAVED_LANE_BY_NAME,
  encodeRoP3CheckpointLanes,
} from '../src/game/rop3/saves3.js';
import {
  exportRoP3Checkpoint,
  importRoP3Checkpoint,
  diffRoP3Checkpoint,
} from '../src/game/rop3/checkpoint3.js';
import { setRoP3SaveBankByte } from '../src/game/rop3/state3.js';
import {
  projectProfileSave,
  applyProfileSave,
  createRoP3SavesAdapter,
} from '../src/ui/rop3/saves.js';
import {
  createRoP3QuickSaveMachine,
  SAVE_STEP,
  SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY,
  QUICKSAVE_POPUP_WIDTH_DONE,
} from '../src/ui/rop3/quicksave3.js';
import { ROP3_POPUP_MSG } from '../src/ui/rop3/popup.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-save-seam-faithful', 'native-words.json'), 'utf8'));

const u32text = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const hex = (v) => `0x${(v >>> 0).toString(16)}`;

/* ---------------- 1. QuikSave branch sites: exactly 2 -------------------- */

test('native QuikSave has exactly 2 branch sites: drawGameOver tail + op95 leaf tail', () => {
  // EventMgr_drawGameOver tail @0x4452c
  assert.equal(u32text(0x44528), 0xe3a00001, 'mov r0,#1 @0x44528 (collection save)');
  assert.equal(branchTarget(0x4452c), 0x530cc, 'bl #0x530cc QuickSave_OnMsgOpen @0x4452c');

  // op95 leaf tail @0x450b8 (unconditional tail branch b, not bl)
  assert.equal(u32text(0x450b0), 0xe3a00001, 'mov r0,#1 @0x450b0 (collection save)');
  assert.equal(branchTarget(0x450b8), 0x530cc, 'b #0x530cc QuickSave_OnMsgOpen @0x450b8');

  // Verify there are no other branch sites targeting QuickSave_OnMsgOpen image-wide
  const allBranches = [];
  for (let va = 0; va < P3BIN.length - 4; va += 4) {
    const w = u32text(va);
    const op = w >>> 24;
    if (op === 0xea || op === 0xeb) {
      if (branchTarget(va) === 0x530cc) allBranches.push(va);
    }
  }
  assert.deepEqual(allBranches, [0x4452c, 0x450b8], 'exactly two branches to QuickSave_OnMsgOpen in entire binary');
});

/* ---------------- 2. Save modal text split: run vs collection vs blocked - */

test('save modal split: run (0x10/0x11) vs collection (0x12/0x13) vs blocked (0x14)', () => {
  // QuickSave_OnMsgOpen @0x530cc
  assert.equal(u32text(0x5310c), 0xe3a01010, 'mov r1,#0x10 @0x5310c (run saving: 16 저장중)');
  assert.equal(u32text(0x53110), 0xe3a02050, 'mov r2,#0x50 @0x53110 (busy width 80)');
  assert.equal(u32text(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (collection saving: 18 콜렉션 저장중)');
  assert.equal(u32text(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4 (busy width 80)');
  assert.equal(u32text(0x531b0), 0xe3a01014, 'mov r1,#0x14 @0x531b0 (blocked: 20 특수 상황)');
  assert.equal(u32text(0x531b4), 0xe3a02050, 'mov r2,#0x50 @0x531b4 (blocked width 80)');

  // SysMenu_ProcessSave @0x531e8
  assert.equal(u32text(0x5325c), 0xe3a01011, 'mov r1,#0x11 @0x5325c (run saved: 17 저장완료)');
  assert.equal(u32text(0x53290), 0xe3a01013, 'mov r1,#0x13 @0x53290 (collection saved: 19 콜렉션 저장완료)');

  // Done width is screen width [lcd+0x4c] = 240
  assert.equal(u32text(0x53264), 0xe1d324fc, 'ldrh r2,[r3,#0x4c] @0x53264 (done width 240)');
  assert.equal(u32text(0x53298), 0xe1d324fc, 'ldrh r2,[r3,#0x4c] @0x53298 (done width 240)');
});

/* ---------------- 3. Five native persistent records ---------------------- */

test('five native records: kg_h (202B), dg_u (1099B), it_e (32B), c_h (13B), o_g (11B)', () => {
  const ascii = (off, len) => [...P3BIN.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x9fed0, 4), 'kg_h', 'record "kg_h" @0x9fed0');
  assert.equal(ascii(0x9fed8, 4), 'dg_u', 'record "dg_u" @0x9fed8');
  assert.equal(ascii(0x9fee0, 4), 'it_e', 'record "it_e" @0x9fee0');
  assert.equal(ascii(0x9fee8, 3), 'c_h', 'record "c_h" @0x9fee8');
  assert.equal(ascii(0x9fef0, 3), 'o_g', 'record "o_g" @0x9fef0');

  // Sizes in code
  assert.equal(u32text(0x4e724), 0xe3a020ca, 'mov r2,#0xca @0x4e724 (202 bytes for "kg_h")');
  assert.equal(u32text(0x4e3a8), 0xe3a03d11, 'mov r3,#0x440 @0x4e3a8; add r6,r3,#0xb -> 1099 bytes for "dg_u"');
  assert.equal(u32text(0x4e368), 0xe3a01020, 'mov r1,#0x20 @0x4e368 (32 bytes for "it_e")');
  assert.equal(u32text(0x4e26c), 0xe3a0100b, 'mov r1,#0x0b @0x4e26c (11 bytes for "o_g")');
  assert.equal(u32text(0x4e310), 0xe3a0100d, 'mov r1,#0x0d @0x4e310 (13 bytes for "c_h")');

  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(RECORD_NAMES.kg, 'kg_h');
  assert.equal(RECORD_NAMES.dg, 'dg_u');
  assert.equal(RECORD_NAMES.it, 'it_e');

  // Probe: GameData_isLoadGDExist @0x4d53c probes kg_h, dg_u, it_e
  assert.equal(branchTarget(0x4d550), 0x2ec58, 'bl MX_sdGetSize @0x4d550 (kg_h)');
  assert.equal(branchTarget(0x4d560), 0x2ec58, 'bl MX_sdGetSize @0x4d560 (dg_u)');
  assert.equal(branchTarget(0x4d580), 0x2ec58, 'bl MX_sdGetSize @0x4d580 (it_e)');
});

/* ---------------- 4. Native SaveKGameData @0x4e714 layout ---------------- */

test('GameData_saveKGameData @0x4e714 serialises 18 fields into 202 bytes, gap-free', () => {
  // Stack allocation and memset
  assert.equal(u32text(0x4e718), 0xe24dd0d0, 'sub sp,sp,#0xd0 @0x4e718');
  assert.equal(u32text(0x4e71c), 0xe28d5004, 'add r5,sp,#4 @0x4e71c (r5 is record base)');
  assert.equal(branchTarget(0x4e72c), 0x21010, 'bl memset @0x4e72c (memset r5, 0, 0xca)');

  // Contiguous byte coverage
  let expectedOffset = 0;
  for (const field of PROFILE_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 202, 'total width must equal 202 bytes');
  assert.equal(PROFILE_SAVE_FIELDS.length, 18, 'exactly 18 fields in "kg_h" record');

  // Key native write instructions
  assert.equal(branchTarget(0x4e730), 0x4d484, 'clearCnt via GameData_getClearCnt @0x4e730');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'compPercent via CollMain_checkCompPercent @0x4e774');
  assert.equal(branchTarget(0x4e868), 0x4f7c4, 'playTimeMs clamped via GameFrame_PlaytimeForRank @0x4e868');
  assert.equal(branchTarget(0x4e8ac), 0x28180, 'bl MX_desEncrypt @0x4e8ac (in-place DES encryption)');
  assert.equal(branchTarget(0x4e8c0), 0x2f394, 'bl MX_sdSaveData @0x4e8c0 (writes "kg_h")');
});

/* ---------------- 5. Native SaveDGameData @0x4e39c layout ---------------- */

test('GameData_saveDGameData @0x4e39c serialises 30 fields into 1099 bytes, gap-free', () => {
  // Stack allocation and memset
  assert.equal(u32text(0x4e3a0), 0xe24dde45, 'sub sp,sp,#0x450 @0x4e3a0');
  assert.equal(u32text(0x4e3a4), 0xe24dd00c, 'sub sp,sp,#0x0c @0x4e3a4 (sp = record base)');
  assert.equal(branchTarget(0x4e3c4), 0x21010, 'bl memset @0x4e3c4 (memset r5, 0, 0x44b)');

  // Contiguous byte coverage
  let expectedOffset = 0;
  for (const field of RUN_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 1099, 'total width must equal 1099 bytes');
  assert.equal(RUN_SAVE_FIELDS.length, 30, 'exactly 30 fields in "dg_u" record');

  // Key native write instructions
  assert.equal(branchTarget(0x4e410), 0x50040, 'timerLimitMs via GameFrame_getTimerLimit @0x4e410');
  assert.equal(branchTarget(0x4e420), 0x4fdb0, 'rTimerLimitMs via GameFrame_getRTimerLimit @0x4e420');
  assert.equal(branchTarget(0x4e4bc), 0x8f5f8, 'tickTime s16 via UM_Int16ToByte @0x4e4bc (mov r2,#0x1b @0x4e49c)');
  assert.equal(branchTarget(0x4e684), 0x28180, 'bl MX_desEncrypt @0x4e684 (in-place DES encryption)');
  assert.equal(branchTarget(0x4e698), 0x2f394, 'bl MX_sdSaveData @0x4e698 (writes "dg_u")');
});

/* ---------------- 6. Native SaveItemData @0x4e34c layout ----------------- */

test('GameData_saveItemData @0x4e34c serialises 16 s16 slots into 32 bytes (no trailing byte)', () => {
  assert.equal(u32text(0x4e350), 0xe24dd024, 'sub sp,sp,#0x24 @0x4e350');
  assert.equal(branchTarget(0x4e35c), 0x6a160, 'bl Item_getSaveData @0x4e35c');
  assert.equal(u32text(0x4e368), 0xe3a01020, 'mov r1,#0x20 @0x4e368 (32 bytes)');
  assert.equal(branchTarget(0x4e36c), 0x28180, 'bl MX_desEncrypt @0x4e36c (in-place DES encryption)');
  assert.equal(branchTarget(0x4e388), 0x2f394, 'bl MX_sdSaveData @0x4e388 (writes "it_e")');

  assert.equal(ITEM_SAVE_FIELDS.length, 1);
  assert.equal(ITEM_SAVE_FIELDS[0].width, 32);
  assert.equal(ITEM_SAVE_FIELDS[0].slots, 16);
});

/* ---------------- 7. ARM jump tables PC+8 confirmations ------------------- */

test('ARM jump tables: KeyProc, SysMenu_select, onFunctions, saveType, loadDataType, LoadFrame have PC+8 bases', () => {
  // GameFrame_KeyProc @0x50ed8: addls pc, pc, r3, lsl #2 @0x50f3c -> base = 0x50f44
  assert.equal(u32text(0x50f3c), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x50f3c');
  assert.equal(branchTarget(0x50f40), 0x51098, 'default arm @0x50f40 -> 0x51098');
  assert.equal(branchTarget(0x50f44 + 0x40 * 4), 0x51098, 'key 0 (index 0x40) hits default arm @0x51098');

  // SysMenu_select @0x5674c: addls pc, pc, r0, lsl #2 @0x5675c -> base = 0x56764
  assert.equal(u32text(0x5675c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x5675c');
  assert.equal(branchTarget(0x56760), 0x567a4, 'default arm @0x56760 -> 0x567a4');
  assert.equal(branchTarget(0x56768), 0x56774, 'row 1 (Save) @0x56768 -> 0x56774 (opens popup 0x10 or 0x14)');

  // EventMgr_onFunctions @0x4ac58: addls pc, pc, r0, lsl #2 @0x4ac80 -> base = 0x4ac88
  assert.equal(u32text(0x4ac80), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4ac80');
  assert.equal(branchTarget(0x4ac84), 0x4ae44, 'default arm @0x4ac84 -> 0x4ae44');
  assert.equal(branchTarget(0x4ac88 + 95 * 4), 0x4aebc, 'op95 arm @0x4ae04 -> 0x4aebc (tail calls QuickSave_OnMsgOpen)');

  // GameData_saveType @0x4f144: addls pc, pc, r0, lsl #2 @0x4f14c -> base = 0x4f154
  assert.equal(u32text(0x4f14c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4f14c');
  assert.equal(branchTarget(0x4f150), 0x4f1a0, 'default arm @0x4f150 -> 0x4f1a0');
  assert.equal(branchTarget(0x4f154), 0x4f180, 'case 0 @0x4f154 -> 0x4f180 (incSaveCnt, saveKGameData, saveDGameData, saveItemData)');

  // GameData_loadDataType @0x4e920: addls pc, pc, r4, lsl #2 @0x4e938 -> base = 0x4e940
  assert.equal(u32text(0x4e938), 0x908ff104, 'addls pc,pc,r4,lsl#2 @0x4e938');
  assert.equal(branchTarget(0x4e93c), 0x4e9b4, 'default arm @0x4e93c -> 0x4e9b4');
  assert.equal(branchTarget(0x4e944), 0x4e96c, 'case 1 (Continue) @0x4e944 -> 0x4e96c (full restore)');
  assert.equal(branchTarget(0x4e948), 0x4e950, 'case 2 (Restart) @0x4e948 -> 0x4e950 (restart carryover)');

  // LoadFrame_Process @0x6d8cc: addls pc, pc, r3, lsl #2 @0x6d8f4 -> base = 0x6d8fc
  assert.equal(u32text(0x6d8f4), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x6d8f4');
  assert.equal(branchTarget(0x6d8f8), 0x6d934, 'default arm @0x6d8f8 -> 0x6d934');
  assert.equal(branchTarget(0x6d904), 0x6d964, 'case 3 (Load Map) @0x6d904 -> 0x6d964 (calls GameFrame_loadRes @0x50df4)');
});

/* ---------------- 8. LoadGame: full restore vs restart carry-over --------- */

test('GameData_loadDataType @0x4e920: continue full restore vs restart carry-over', () => {
  // Mode 1 (Continue @0x4e96c): restores kg_h, dg_u, it_e wholesale
  assert.equal(branchTarget(0x4e96c), 0x4dcb8, 'loadKGameData @0x4e96c');
  assert.equal(branchTarget(0x4e974), 0x4dea0, 'loadDGameData(1) @0x4e974');
  assert.equal(branchTarget(0x4e97c), 0x4dc50, 'loadItemData @0x4e97c');

  // Mode 2 (Restart @0x4e950): restores kg_h in FULL, wipes run state, filters items 166..169
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'loadKGameData @0x4e950 (restores all 202B of kg_h)');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'initDGameData @0x4e954 (reinitializes run state)');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'loadItemData @0x4e958');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'initItemData @0x4e95c (filters bag via Item_removeAllExceptCollItem @0x69680)');

  // All 18 profile fields are in RESTART_CARRYOVER_FIELDS
  assert.equal(RESTART_CARRYOVER_FIELDS.length, 18);
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('endSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('missionSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('profileSwitchBytes'));

  // Collection item range
  assert.equal(COLL_ITEM_MIN, 0xa6);
  assert.equal(COLL_ITEM_MAX, 0xa9);
  assert.equal(isCollItemRop3(0xa6), true);
  assert.equal(isCollItemRop3(0xa7), true);
  assert.equal(isCollItemRop3(0xa8), true);
  assert.equal(isCollItemRop3(0xa9), true);
  assert.equal(isCollItemRop3(0xa5), false);
  assert.equal(isCollItemRop3(0xaa), false);
});

/* ---------------- 9. Value classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: baked constants in code
  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(WORDS.modalWords.runBusyMsg, 16);
  assert.equal(WORDS.modalWords.runSavedMsg, 17);
  assert.equal(WORDS.modalWords.collectionBusyMsg, 18);
  assert.equal(WORDS.modalWords.collectionSavedMsg, 19);
  assert.equal(WORDS.modalWords.blockedMsg, 20);
  assert.equal(WORDS.modalWords.busyWidth, 80);
  assert.equal(WORDS.modalWords.doneWidth, 240);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(RECORD_NAMES.kg, 'kg_h');
  assert.equal(RECORD_NAMES.dg, 'dg_u');
  assert.equal(RECORD_NAMES.it, 'it_e');

  // DEVICE-DERIVED: screen coordinates / dimensions are NOT persisted in records
  for (const field of [...PROFILE_SAVE_FIELDS, ...RUN_SAVE_FIELDS]) {
    assert.ok(!field.name.toLowerCase().includes('coord'), `field ${field.name} is not a screen coordinate`);
    assert.ok(!field.name.toLowerCase().includes('screen'), `field ${field.name} is not screen dimensions`);
    assert.ok(!field.name.toLowerCase().includes('pixel'), `field ${field.name} is not pixel values`);
  }
});

/* ---------------- 10. Port mapping: sourced lanes agree with live VM ------ */

function freshRoP3() {
  return new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
}

test('port mapping: sourced lanes agree between VM and projected save', () => {
  const session = freshRoP3();
  session.mapId = 15;
  session.game.heroChar = 2;
  session.game.clearCount = 1;
  session.game.goalIdx = 3;
  session.game.tickTimeS = 120;
  session.game.tickEvtNum = 7;
  session.game.isMiniMapOn = 1;
  session.game.miniMapIdx = 4;
  session.game.timer2.limitMs = 180000;
  session.game.rTimer.limitMs = 60000;
  session.profile.endings = [0x01, 0x02, 0x04, 0x08];
  session.game.swMissionBytes = [0x11, 0x22, 0x33];

  const profRec = projectProfileSave(session.game, session.profile);
  assert.equal(profRec.clearCnt, 1);
  assert.deepEqual(profRec.endSwitchBytes, [0x01, 0x02, 0x04, 0x08]);
  assert.deepEqual(profRec.missionSwitchBytes, [0x11, 0x22, 0x33]);
});

/* ---------------- 11..19. FIXED D1..D9 (proven, was DEFECT-green) ------- */

test('FIXED D1: analogKey0 rides the checkpoint at dg_u+0x013 (move back means re-zero the lane source)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(4) (app.js DIFF pending integration).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.analogKey0,
    { name: 'analogKey0', record: 'dg_u', offset: 0x13, width: 4, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'analogKey0', 0, 7);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.analogKey0, [7, 0, 0, 0]);
  assert.ok(!('analogKey0' in checkpoint.unsourced), 'sourced, never a silent 0');
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.deepEqual([...dg.subarray(0x13, 0x17)], [7, 0, 0, 0]);
  // Move back means: delete the game.analogKey0 cell again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to zeroBank(4).
});

test('FIXED D2: doorBytes and doorExistBytes ride the checkpoint at 0x1AF/0x1F4 (move back means re-zero the banks)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(69) for both (app.js DIFF pending).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorBytes,
    { name: 'doorBytes', record: 'dg_u', offset: 0x1af, width: 0x45, kind: 'bytes' });
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorExistBytes,
    { name: 'doorExistBytes', record: 'dg_u', offset: 0x1f4, width: 0x45, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'doorBytes', 7, 1);
  setRoP3SaveBankByte(session.game, 'doorExistBytes', 7, 1);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.doorBytes[7], 1);
  assert.equal(checkpoint.doorExistBytes[7], 1);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x1af + 7], 1);
  assert.equal(dg[0x1f4 + 7], 1);
  // Move back means: delete the game.doorBytes/doorExistBytes banks again AND
  // revert the app.js projection DIFF (save-lanes-build.md step 7) to zeros.
});

test('FIXED D3: timeline banks + cursors ride the checkpoint at 0x3C3/0x447/0x01E/0x01F (move back means re-zero them)', () => {
  // Was: projectRoP3RunRecord wrote 132x0xFF, zeroBank(4), and hardcoded 0/0
  // cursors (app.js DIFF pending). Untouched cells stay 0xFF empties.
  assert.equal(ROP3_SAVED_LANE_BY_NAME.timelineBytes.offset, 0x3c3);
  assert.equal(ROP3_SAVED_LANE_BY_NAME.timelineCharBytes.offset, 0x447);
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'timelineBytes', 0, 5);
  setRoP3SaveBankByte(session.game, 'timelineBytes', 40, 9);
  setRoP3SaveBankByte(session.game, 'timelineCharBytes', 2, 2);
  session.game.timeCharCurIdx = 2;
  session.game.timeTimeCurIdx = 9;
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.timelineBytes[0], 5);
  assert.equal(checkpoint.timelineBytes[40], 9);
  assert.equal(checkpoint.timelineBytes[1], 0xff);
  assert.equal(checkpoint.timeCharCurIdx, 2);
  assert.equal(checkpoint.timeTimeCurIdx, 9);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x3c3], 5);
  assert.equal(dg[0x3c3 + 40], 9);
  assert.equal(dg[0x447 + 2], 2);
  assert.equal(dg[0x01e], 2);
  assert.equal(dg[0x01f], 9);
  // Move back means: delete the timeline banks/cursors again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to 0xFF/zeros.
});

test('FIXED D4: object switch banks ride the checkpoint (670 B, move back means re-zero them)', () => {
  // Was: projectRoP3RunRecord wrote zeros for all five (app.js DIFF pending).
  for (const [name, offset, width] of [
    ['norObjBytes', 0x09b, 0x114], ['topObjBytes', 0x239, 0x45],
    ['topObjMotBytes', 0x27e, 0x8a], ['parObjBytes', 0x308, 0x23], ['zoneObjBytes', 0x32b, 0x98],
  ]) {
    assert.equal(ROP3_SAVED_LANE_BY_NAME[name].offset, offset, `${name} offset`);
    assert.equal(ROP3_SAVED_LANE_BY_NAME[name].width, width, `${name} width`);
  }
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'norObjBytes', 100, 7);
  setRoP3SaveBankByte(session.game, 'topObjBytes', 3, 2);
  setRoP3SaveBankByte(session.game, 'topObjMotBytes', 10, 6);
  setRoP3SaveBankByte(session.game, 'parObjBytes', 0, 1);
  setRoP3SaveBankByte(session.game, 'zoneObjBytes', 151, 8);
  const checkpoint = exportRoP3Checkpoint(session);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x09b + 100], 7);
  assert.equal(dg[0x239 + 3], 2);
  assert.equal(dg[0x27e + 10], 6);
  assert.equal(dg[0x308], 1);
  assert.equal(dg[0x32b + 151], 8);
  // Move back means: delete the five obj/zone banks again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to zeros.
});

test('FIXED D5: eachMapSituBytes rides the checkpoint at 0x094 (move back means re-zero the bank)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(7) (app.js DIFF pending).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.eachMapSituBytes,
    { name: 'eachMapSituBytes', record: 'dg_u', offset: 0x94, width: 7, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'eachMapSituBytes', 2, 4);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.eachMapSituBytes[2], 4);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x94 + 2], 4);
  // Move back means: delete the game.eachMapSituBytes bank again AND revert
  // the app.js projection DIFF (save-lanes-build.md step 7) to zeroBank(7).
});

test('FIXED D6: profile meta counters persist through the seam (move back means re-zero the projection)', () => {
  // Was: projectProfileSave wrote 0 for all six (saves.js:116-121).
  const session = freshRoP3();
  Object.assign(session.game, {
    saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44, rankFlag: 1, rankFrameTimeMs: 123456789,
  });
  // D2: compPercent is NOT a carried counter — it is recomputed from the live
  // collection banks at save time (CollMain_checkCompPercent @0x8dd94). Plant
  // banks yielding the same distinctive 44 (100 profile + 60 keyword + 1 end).
  session.game.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots
  session.game.swKeywordBytes = new Array(53).fill(0);
  for (let i = 0; i < 15; i += 1) session.game.swKeywordBytes[i] = 0xff; // 60 keyword slots
  session.profile.endings = [0x08, 0, 0, 0]; // ending bit 3 -> sum 161 -> 44
  const rec = projectProfileSave(session.game, session.profile);
  assert.equal(rec.saveCnt, 9);
  assert.equal(rec.invenCnt, 12);
  assert.equal(rec.timeLCnt, 3);
  assert.equal(rec.compPercent, 44);
  assert.equal(rec.rankFlag, 1);
  assert.equal(rec.rankFrameTimeMs, 123456789);
  const bytes = encodeProfileSave(rec);
  assert.equal(bytes[0x01], 9);
  assert.equal(bytes[0x02], 12);
  assert.equal(bytes[0x03], 3);
  assert.equal(bytes[0x04], 44);
  assert.equal(bytes[0x05], 1);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: true });
  assert.equal(target.game.saveCnt, 9, 'save count survives the reload');
  assert.equal(target.game.rankFrameTimeMs, 123456789);
  // Move back means: projectProfileSave returns to 0 for these six AND
  // applyProfileSave skips landing them again.
});

test('FIXED D7: profile character/minimap banks persist through the seam (move back means re-zero them)', () => {
  // Was: projectProfileSave wrote zeros for all three banks.
  const session = freshRoP3();
  session.game.listUpCharBytes = [1, 2, 3, 4];
  session.game.showCharBytes = [5, 6, 7, 8];
  session.game.miniMapBytes = [1, 1, 1, 1, 1, 1];
  const rec = projectProfileSave(session.game, session.profile);
  assert.deepEqual(rec.listUpCharBytes, [1, 2, 3, 4]);
  assert.deepEqual(rec.showCharBytes, [5, 6, 7, 8]);
  assert.deepEqual(rec.miniMapBytes, [1, 1, 1, 1, 1, 1]);
  const bytes = encodeProfileSave(rec);
  assert.deepEqual([...bytes.subarray(0x15, 0x19)], [1, 2, 3, 4]);
  assert.deepEqual([...bytes.subarray(0xaf, 0xb3)], [5, 6, 7, 8]);
  assert.deepEqual([...bytes.subarray(0xb3, 0xb9)], [1, 1, 1, 1, 1, 1]);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: false });
  assert.deepEqual(target.game.miniMapBytes, [1, 1, 1, 1, 1, 1], 'restart-keep-meta lands them too');
  // Move back means: projectProfileSave returns to zero-banks for these three
  // AND applyProfileSave skips landing them again.
});

test('FIXED D8: playTimeMs and rankTimeMs persist through the seam (move back means re-zero them)', () => {
  // Was: projectProfileSave wrote 0 for both. gameTimeMs (select-wait clock)
  // is still never read — the carried game.playTimeMs cell is the source.
  const session = freshRoP3();
  session.game.playTimeMs = 54321;
  session.game.rankTimeMs = 999999999;
  const rec = projectProfileSave(session.game, session.profile);
  assert.equal(rec.playTimeMs, 54321);
  assert.equal(rec.rankTimeMs, 999999999);
  const bytes = encodeProfileSave(rec);
  const i64At = (off) => {
    let u = 0n;
    for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[off + i]);
    return Number(u);
  };
  assert.equal(i64At(0xb9), 54321);
  assert.equal(i64At(0xc1), 999999999);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: true });
  assert.equal(target.game.playTimeMs, 54321, 'play time survives the reload');
  // Move back means: projectProfileSave returns to 0 for both AND
  // applyProfileSave skips landing them again.
});

test('FIXED D9: vm-rop3.js carries the pack-3 checkpoint pair (move back means delete the methods)', () => {
  // Was: RoP3GameSession inherited RoP1's incompatible exportCheckpoint.
  assert.equal(typeof RoP3GameSession.prototype.exportRoP3Checkpoint, 'function');
  assert.equal(typeof RoP3GameSession.prototype.importRoP3Checkpoint, 'function');
  const mkSession = () => new RoP3GameSession({
    maps: [{
      id: 5, imageId: 0, doors: [],
      functions: { count: 0, chunks: [] },
      conditions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  const a = mkSession();
  a.enterMap(5);
  setRoP3SaveBankByte(a.game, 'doorBytes', 7, 1);
  a.game.saveCnt = 4;
  a.game.playTimeMs = 1000;
  a.game.miniMapIdx = 2; // the raw _iMiniMapIdx byte (dg_u+0x19)
  const checkpoint = a.exportRoP3Checkpoint();
  const b = mkSession();
  b.enterMap(5);
  b.importRoP3Checkpoint(JSON.parse(JSON.stringify(checkpoint)));
  assert.equal(b.game.miniMapIdx, 2);
  assert.equal(b.game.doorBytes[7], 1, 'an opened door survives the reload');
  assert.equal(b.game.saveCnt, 4);
  assert.deepEqual(diffRoP3Checkpoint(checkpoint, b.exportRoP3Checkpoint()), []);
  // Move back means: delete RoP3GameSession.prototype.exportRoP3Checkpoint /
  // importRoP3Checkpoint (and checkpoint3.js) so the RoP1 shape returns.
});

/* ---------------- 20. Phone-case blindness ------------------------------- */

test('phone cases would NOT catch D1-D9 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const saveCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-save-continue-inventory'"));
  const saveBody = saveCase.slice(0, saveCase.indexOf('/* ------------------- continue'));

  // Save case asserts only inventory bag round-trip
  assert.equal(saveBody.includes('analogKey0'), false, 'save case never asserts analogKey0 (D1-blind)');
  assert.equal(saveBody.includes('doorBytes'), false, 'save case never asserts doorBytes (D2-blind)');
  assert.equal(saveBody.includes('timelineBytes'), false, 'save case never asserts timelineBytes (D3-blind)');
  assert.equal(saveBody.includes('norObjBytes'), false, 'save case never asserts norObjBytes (D4-blind)');
  assert.equal(saveBody.includes('eachMapSituBytes'), false, 'save case never asserts eachMapSituBytes (D5-blind)');
  assert.equal(saveBody.includes('saveCnt'), false, 'save case never asserts saveCnt (D6-blind)');
  assert.equal(saveBody.includes('listUpCharBytes'), false, 'save case never asserts listUpCharBytes (D7-blind)');
  assert.equal(saveBody.includes('playTimeMs'), false, 'save case never asserts playTimeMs (D8-blind)');
  assert.equal(saveBody.includes('exportCheckpoint'), false, 'save case never calls exportCheckpoint (D9-blind)');
});
