/** Pack-2 save seam faithfulness: native record vs port save lanes.
 *
 * Audit of 2026-09-19; THE LANES WERE BUILT the same day (sweep-gameover-saves):
 * D1-D6 flipped from fix-means to proven round-trips, D7/D8 landed in the VM
 * checkpoint, the modal flush (SaveEndSwitch @0x414d4) is an adapter leg.
 * Native binary `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`.
 *
 * Pinned:
 *  - QuikSave BL sites: exactly 2 (gameover tail @0x43c48 + KeyProc key-0 @0x44f7c)
 *  - Save modal text split: run (0x0e/0x0f) vs collection (0x12/0x13), width 80
 *  - Three records: "at" 508 B @0x859b8, "ia" 25 B @0x86080, "sob" 12 B @0x86088
 *  - 27 fields of "at" @0x41750 (contiguous, gap-free, no header/version/checksum)
 *  - ARM jump tables with PC+8: KeyProc @0x44d3c (0x44d9c) and LoadFrame @0x5b6f8 (0x5b728)
 *  - LoadGame @0x42298: r0!=0 full restore vs r0==0 restart carry-over (6 fields)
 *  - Port mapping: ALL 27 lanes sourced (D1-D6 flipped from fix-means to
 *    PROVEN lanes 2026-09-19; unported WRITERS stay fail closed BY NAME —
 *    KeywordMenu legs, op77 eachMapSitu mirror,
 *    op22 showHero tail, _lPlayTime world fold; see
 *    .analysis/rop2/sweep-gameover-saves.md)
 *  - vm-rop2.js checkpoints: D7 (banks install BEFORE enterMap) & D8 (no
 *    transient containers; npc crosses as the raw 251 B bank) — PROVEN
 *  - round 2 item 3: the op33 kind-3 writer is ported; the raw bank IS the
 *    live store (no per-scene container)
 *  - gameover-modal collection flush (SaveEndSwitch @0x414d4 at-patch half)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  packNpcSwitchBank,
  RUN_SAVE_FIELDS,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  OPTION_SAVE_BYTES,
  RECORD_NAMES,
  PLAYTIME_CLAMP_MS,
  RESTART_CARRYOVER_FIELDS,
  RUN_SAVE_NOT_PERSISTED,
  encodeRunSave,
  decodeRunSave,
  applyLoad,
  encodeItemSave,
  decodeItemSave,
} from '../src/game/rop2/saves.js';
import {
  projectRoP2RunRecord,
  importRoP2RunRecord,
  createRoP2SavesAdapter,
} from '../src/ui/rop2/host/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { getSwitchNpcRow, setSwitchNpcRow, npcSwitchBank } from '../src/game/rop2/state2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));

const u32text = (va) => P2BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const hex = (v) => `0x${(v >>> 0).toString(16)}`;

/* ---------------- 1. QuikSave BL sites: exactly 2 ------------------------ */

test('native QuikSave has exactly 2 BL sites: gameover tail + KeyProc key-0', () => {
  // GameFrame_drawGameOver tail @0x43c48
  assert.equal(u32text(0x43c44), 0xe3a00001, 'mov r0,#1 @0x43c44 (QuikSave state 1 = collection save)');
  assert.equal(branchTarget(0x43c48), 0x45b08, 'bl #0x45b08 QuikSave_OnMsgOpen @0x43c48');

  // GameFrame_KeyProc key-0 @0x44f7c
  assert.equal(u32text(0x44f78), 0xe3a00000, 'mov r0,#0 @0x44f78 (QuikSave state 0 = run save)');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'bl #0x45b08 QuikSave_OnMsgOpen @0x44f7c');

  // op70 leaf @0x3a964-0x3a978 never BLs QuikSave
  const op70CallsQuiksave = [0x3a964, 0x3a970].some((va) => branchTarget(va) === 0x45b08);
  assert.equal(op70CallsQuiksave, false, 'op70 leaf never calls QuikSave directly');
});

/* ---------------- 2. QuikSave modal split: run vs collection -------------- */

test('save modal split: run msgs 0x0e/0x0f vs collection msgs 0x12/0x13', () => {
  // QuikSave_OnMsgOpen @0x45b08
  assert.equal(u32text(0x45b38), 0xe3a0100e, 'mov r1,#0x0e @0x45b38 (run saving: 14 저장중)');
  assert.equal(u32text(0x45ba4), 0xe3a01012, 'mov r1,#0x12 @0x45ba4 (collection saving: 18 콜렉션 저장중)');
  assert.equal(u32text(0x45b3c), 0xe3a02050, 'mov r2,#0x50 @0x45b3c (width 80)');

  // SysMenu_ProcessSave @0x46514
  assert.equal(u32text(0x4657c), 0xe3a0100f, 'mov r1,#0x0f @0x4657c (run saved: 15 저장완료)');
  assert.equal(u32text(0x465c0), 0xe3a01013, 'mov r1,#0x13 @0x465c0 (collection saved: 19 콜렉션 저장완료)');
});

/* ---------------- 3. Three native records: at, ia, sob ------------------- */

test('three native records: at (508B), ia (25B), sob (12B) with string names', () => {
  const ascii = (off, len) => [...P2BIN.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x859b8, 2), 'at', 'record "at" @0x859b8');
  assert.equal(ascii(0x86080, 2), 'ia', 'record "ia" @0x86080');
  assert.equal(ascii(0x86088, 3), 'sob', 'record "sob" @0x86088');

  // Sizes in code
  assert.equal(u32text(0x41760), 0xe3a02f7f, 'mov r2,#0x1fc @0x41760 (508 bytes for "at")');
  assert.equal(u32text(0x40d28), 0xe3a01019, 'mov r1,#0x19 @0x40d28 (25 bytes for "ia")');
  assert.equal(u32text(0x414f4), 0xe3a0200c, 'mov r2,#0x0c @0x414f4 (12 bytes for "sob")');

  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(ITEM_SAVE_BYTES, 25);
  assert.equal(OPTION_SAVE_BYTES, 12);
  assert.equal(RECORD_NAMES.at, 'at');
  assert.equal(RECORD_NAMES.ia, 'ia');
  assert.equal(RECORD_NAMES.sob, 'sob');
});

/* ---------------- 4. Native SaveGame @0x41750 record layout --------------- */

test('GameData_SaveGame @0x41750 serialises 27 fields into 508 bytes, gap-free', () => {
  // Stack frame: sub sp, sp, #0x20c @0x41754; add r5, sp, #0xc @0x41758 (r5 is record base)
  assert.equal(u32text(0x41754), 0xe24ddf83, 'sub sp,sp,#0x20c @0x41754');
  assert.equal(u32text(0x41758), 0xe28d500c, 'add r5,sp,#0xc @0x41758');
  assert.equal(branchTarget(0x4176c), 0x1d764, 'bl memset @0x4176c (memset r5, 0, 0x1fc)');

  // Verify total fields and contiguous byte coverage
  let expectedOffset = 0;
  for (const field of RUN_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 508, 'total width must equal 508 bytes');
  assert.equal(RUN_SAVE_FIELDS.length, 27, 'exactly 27 fields in "at" record');

  // Key native write instructions:
  // compPercent recomputed pure @0x41830: bl #0x740ec Collection_checkCompPercent
  assert.equal(branchTarget(0x41830), 0x740ec, 'compPercent recomputed via Collection_checkCompPercent @0x41830');
  // timerRemainingMs @0x41980: bl #0x43020 GameFrame_getTimerLimit
  assert.equal(branchTarget(0x41980), 0x43020, 'timerRemainingMs from GameFrame_getTimerLimit @0x41980');
  // playTimeMs clamped @0x419a0: bl #0x42ad0 GameFrame_PlaytimeForRank
  assert.equal(branchTarget(0x419a0), 0x42ad0, 'playTimeMs clamped via GameFrame_PlaytimeForRank @0x419a0');
  assert.equal(PLAYTIME_CLAMP_MS, 0x15752618, 'playtime clamp is 359,999,000 ms (99:59:59)');
  // DES encryption in-place before write: bl #0x248e0 MX_desEncrypt
  assert.equal(branchTarget(0x41a10), 0x248e0, 'bl MX_desEncrypt @0x41a10');
  // sdSaveData "at": bl #0x2baf4 MX_sdSaveData
  assert.equal(branchTarget(0x41a24), 0x2baf4, 'bl MX_sdSaveData @0x41a24');
  // Followed by SaveItemData: bl #0x40cfc
  assert.equal(branchTarget(0x41a28), 0x40cfc, 'bl GameData_SaveItemData @0x41a28');
});

/* ---------------- 5. ARM jump tables PC+8 confirmations ------------------- */

test('ARM jump tables: KeyProc and LoadFrame table bases are PC+8', () => {
  // GameFrame_KeyProc @0x44d3c: addls pc, pc, r3, lsl #2 @0x44d94
  // Table base = 0x44d94 + 8 = 0x44d9c
  assert.equal(u32text(0x44d94), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x44d94');
  assert.equal(branchTarget(0x44d98), 0x44ef8, 'default @0x44d98 -> 0x44ef8');
  // Key '0' = 0x30; index = 0x30 + 0x10 = 0x40; table[0x40] @0x44e9c
  assert.equal(branchTarget(0x44e9c), 0x44f68, 'table[0x40] @0x44e9c -> 0x44f68 (QuikSave arm)');

  // LoadFrame_Process @0x5b6f8: addls pc, pc, r3, lsl #2 @0x5b720
  // Table base = 0x5b720 + 8 = 0x5b728
  assert.equal(u32text(0x5b720), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x5b720');
  assert.equal(branchTarget(0x5b724), 0x5b748, 'default @0x5b724 -> 0x5b748');
  // Case 3 (Enter Game): table[2] @0x5b730 -> 0x5b77c
  assert.equal(branchTarget(0x5b730), 0x5b77c, 'case 3 @0x5b730 -> 0x5b77c (Enter Game)');
  // Case 3 calls GameData_LoadGame @0x5b798
  assert.equal(u32text(0x5b794), 0xe3a00001, 'mov r0,#1 @0x5b794');
  assert.equal(branchTarget(0x5b798), 0x42298, 'bl GameData_LoadGame(1) @0x5b798');
});

/* ---------------- 6. LoadGame @0x42298: full vs restart carryover -------- */

test('GameData_LoadGame @0x42298: r0!=0 full restore vs r0==0 restart carry-over', () => {
  // r0 branch @0x4239c
  assert.equal(u32text(0x4239c), 0xe3570000, 'cmp r7,#0 @0x4239c (r7 holds arg r0)');
  assert.equal(branchTarget(0x423a0), 0x42798, 'beq #0x42798 (Restart carry-over path)');

  // Restart path @0x42798 calls GameData_initForRestart @0x42098 first
  assert.equal(branchTarget(0x42798), 0x42098, 'bl GameData_initForRestart @0x42798');
  // Restores exactly 6 fields: clearCnt, compPercent, keyword, profile, listUpChar, showHero
  assert.deepEqual([...RESTART_CARRYOVER_FIELDS].sort(), [
    'clearCount', 'compPercent', 'keywordBytes', 'listUpCharBytes', 'profileSwitchBytes', 'showHero',
  ].sort(), 'restart carry-over matches the 6 native fields');

  // Full restore path loads timer remaining and arms PAUSED @0x425f8
  assert.equal(branchTarget(0x425f8), 0x431cc, 'bl GameFrame_loadTimer @0x425f8');
  // Tail sets _isFileExist=1, _isMustRead=0, and auto-saves on new/restart (state 0 or 2)
  assert.equal(u32text(0x42664), 0xe3a01001, 'mov r1,#1 @0x42664 (_isFileExist=1)');
  assert.equal(u32text(0x4267c), 0xe3a01000, 'mov r1,#0 @0x4267c (_isMustRead=0)');
  assert.equal(branchTarget(0x42698), 0x41750, 'bl GameData_SaveGame @0x42698 (auto-save)');
});

/* ---------------- 7. Value classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: baked constants in code
  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(ITEM_SAVE_BYTES, 25);
  assert.equal(OPTION_SAVE_BYTES, 12);
  assert.equal(PLAYTIME_CLAMP_MS, 359999000);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(RECORD_NAMES.at, 'at');
  assert.equal(RECORD_NAMES.ia, 'ia');
  assert.equal(RECORD_NAMES.sob, 'sob');

  // DEVICE-DERIVED: screen coordinates / dimensions are NOT persisted in the record
  for (const field of RUN_SAVE_FIELDS) {
    assert.ok(!field.name.includes('Coord'), `field ${field.name} is not a screen coordinate`);
    assert.ok(!field.name.includes('Screen'), `field ${field.name} is not screen dimensions`);
    assert.ok(!field.name.includes('Pixel'), `field ${field.name} is not pixel values`);
  }
});

/* ---------------- 8. Port mapping & THE SIX LANES (BUILT) ------------------ */

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

/** mapsById entries this file injects only need the fields the save lanes
 *  read: imageId (the native bank fold) and header.scene/header.b7 (the
 *  Map_eventSceneInfo stamps). Keying = the port scene id (= session.mapId). */
function withMaps(session, entries) {
  session.mapsById = new Map(Object.entries(entries).map(([k, v]) => [Number(k), v]));
  return session;
}

function fromHexFixture(hexString) {
  const out = new Uint8Array(hexString.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hexString.slice(i * 2, i * 2 + 2), 16);
  return out;
}

test('port mapping: sourced lanes agree with live VM state', () => {
  const session = freshRoP2();
  session.mapId = 42;
  session.game.heroChar = 1;
  session.game.teamIdx = 3;
  session.game.clearCount = 1;
  session.game.doorSwitchBytes = [0x12, 0x34];
  session.game.timer2.limitMs = 300000;
  session.game.timer2.elapsedMs = 50000;
  session.game.timer2.tickAlarmMinutes = 4;
  session.game.timer2.tickAlarmEventId = 22;

  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.mapId, 42);
  assert.equal(rec.heroChar, 1);
  assert.equal(rec.teamIdx, 3);
  assert.equal(rec.clearCount, 1);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0x12, 0x34]);
  assert.equal(rec.timerRemainingMs, 250000);
  assert.equal(rec.timerTickTime, 4);
  assert.equal(rec.timerTickEvtNum, 22);
});

// The D1-D8 pins below flipped from "DEFECT (green, fix means ...)" to PROVEN
// lanes on 2026-09-19 (.analysis/rop2/sweep-gameover-saves.md sections 1/2).
// Every flip carries its move-back-means line; every still-unmodelled WRITER
// stays fail closed BY NAME — named in the test, never papered over.

test('LANE D1 (proven): the live _switchNPC store IS the raw 251 B bank at the native row geometry', () => {
  // Native: memcpy(record+0x90, _switchNPC, 0xfb) @0x418b4; rows 2-bit MSB-first
  // (GameData_setSwitch @0x3ff58), row = getMapSwitchNpc @0x40448
  // ((m>0x31?m-0x32:m)*20 @0x40454) + npcId, m = s8(Map_getMapBackImgIdx @0x5d2a0)
  // passed by the op33 kind-3 motion site @0x3ae74/@0x3afa4-0x3afc8.
  // [round-2 item 3] The port's live store is now that raw bank
  // (`game.npcBytes`, written by op33 kind 3 through setSwitchNpcRow) — the
  // per-SCENE `npcSwitches` container (and its "first scene with that image"
  // re-derivation on load) is gone: natively two scenes on one backdrop
  // share rows, and rows past a slot's 20 alias the next slot.
  // MOVE-BACK-MEANS: a per-scene container comes back iff projectRoP2RunRecord
  // stops returning `npcSwitchBank(game)` verbatim.
  const session = freshRoP2();
  withMaps(session, {
    10: { imageId: 5, roomId: 5, header: { scene: 5, b7: 0 } },
    12: { imageId: 9, roomId: 9, header: { scene: 9, b7: 1 } },
  });
  session.mapId = 12;
  setSwitchNpcRow(session.game, 100, 1); // slot 5, npc 0
  setSwitchNpcRow(session.game, 103, 2); // slot 5, npc 3
  setSwitchNpcRow(session.game, 199, 3); // slot 9, npc 19
  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.npcBytes.length, 251);
  assert.equal(rec.npcBytes.length, 0xfb, 'bank width == mov r2,#0xfb @0x418b0');
  // row 100: byte 25, shift 6-2*(100&3)=6 -> value 1 at bits [7:6]
  assert.equal((rec.npcBytes[100 >> 2] >>> 6) & 3, 1);
  // row 103: byte 25, shift 6-2*3=0 -> value 2 at bits [1:0]
  assert.equal((rec.npcBytes[103 >> 2] >>> 0) & 3, 2);
  // row 199: byte 49, shift 6-2*3=0 -> value 3
  assert.equal((rec.npcBytes[199 >> 2] >>> 0) & 3, 3);
  const at = encodeRunSave(rec);
  assert.equal(at[0x90], rec.npcBytes[0], 'offset 0x090 in the record');
  const decoded = decodeRunSave(at);
  assert.deepEqual(decoded.npcBytes, rec.npcBytes, 'codec round-trips the raw bank');
  // LAND: LoadGame's memcpy back (@0x42298 full) installs the bytes verbatim.
  const target = freshRoP2();
  withMaps(target, { 10: { imageId: 5, roomId: 5 }, 12: { imageId: 9, roomId: 9 } });
  importRoP2RunRecord(target, { run: decoded, item: null }, { full: true });
  assert.deepEqual(npcSwitchBank(target.game), rec.npcBytes, 'the raw bank lands byte-exact');
  assert.equal(getSwitchNpcRow(target.game, 103), 2);
  target.mapId = 12;
  assert.deepEqual(projectRoP2RunRecord(target).npcBytes, rec.npcBytes, 'idempotent lane');
});

test('LANE D2 (proven): keywordAccessStatus = the native {0,0,0,2} seed, live bank wins', () => {
  // Native: memcpy(record+0x1d9, _iKeywordAccessStatus, 4) @0x41938. The bank is
  // 4 STATUS BYTES (KeywordMenu_changeListStaus @0x58ce8 `strb r1,[bank,r0]` —
  // ZERO callers in the binary), cleared per-tab by KeywordMenu_KeyPressedInTab
  // @0x5ac04 `strb 0`, read by KeywordMenu_drawBg @0x59e00+ indexed by
  // Map_getMapIndex. Its run-start value is PROVEN {0,0,0,2}:
  // GameData_initSwitch @0x4094c-0x40964 ([3]:=2, [1]:=[2]:=[0]:=0) and
  // initForRestart @0x4222c-0x42238 write the SAME pattern, and LoadGame @0x426b4
  // runs initSwitch BEFORE the new/restart auto-save @0x42698 — every phone
  // record carries [3]=2 until the (port-unmodelled) menu clears a byte.
  // MOVE-BACK-MEANS: the old pin "[0,0,0,0]" (and the earlier audit's "{0,0,0,2}
  // is the RESTART default, not the init value" refusal) holds again iff @0x4094c
  // inside GameData_initSwitch is re-read as something else.
  const session = freshRoP2();
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(rec.keywordAccessStatus, [0, 0, 0, 2], 'native-init seed while the menu leg is unmodelled');
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x1d9], 0);
  assert.equal(at[0x1dc], 2, 'byte 3 of the field lands at record+0x1dc');
  const decoded = decodeRunSave(at);
  assert.deepEqual(decoded.keywordAccessStatus, [0, 0, 0, 2]);
  // A restored bank beats the seed (applyLoad installs `game.keywordAccessStatus`).
  session.game.keywordAccessStatus = [...decoded.keywordAccessStatus];
  session.game.keywordAccessStatus[3] = 0; // the @0x5ac04 clear shape
  assert.deepEqual(projectRoP2RunRecord(session).keywordAccessStatus, [0, 0, 0, 0]);
  // FAIL CLOSED BY NAME: no pack-2 port state writes this bank (KeywordMenu legs
  // unmodelled); a save->continue->save cycle now PRESERVES the restored bytes
  // instead of rewriting the seed over them.
});

test('LANE D3 (proven bytes, writer fail closed BY NAME): eachMapSituBytes round-trips', () => {
  // Native: memcpy(record+0x1d2, _switchEachMapSitu, 7) @0x41920. WRITER: the
  // tails INSIDE GameData_setSwitchSitu @0x41b8c — bl Map_getMapIndex @0x41bc4/
  // @0x41bf0 then `b GameData_setEachSituSwitch @0x41bdc/@0x41c08` (bit = last
  // situ write value for the CURRENT map index, LSB-first bank @0x41adc).
  // READER: GameData_getEachSituSwitch @0x409a8 via checkSituSwOn @0x41b70.
  // Native init = zeros (GameData_extern_init @0x41388 memset), so a zero port
  // bank is FAITHFUL while the mirror is unported.
  // MOVE-BACK-MEANS: the old pin "writes zeros(7) — ABSENT" holds again only if
  // the projection stops reading `game.eachMapSituBytes` (a restored bank would
  // then again be erased by the next save).
  const session = freshRoP2();
  assert.deepEqual(projectRoP2RunRecord(session).eachMapSituBytes, new Array(7).fill(0));
  session.game.eachMapSituBytes = [0b00000010, 0, 0, 0, 0, 0, 0b10000000];
  const rec = projectRoP2RunRecord(session);
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x1d2], 0b00000010);
  assert.equal(at[0x1d8], 0b10000000);
  const target = freshRoP2();
  applyLoad(target.game, at, { full: true });
  assert.deepEqual(target.game.eachMapSituBytes, session.game.eachMapSituBytes, 'applyLoad installs the raw bank (LoadGame @0x42578)');
  assert.deepEqual(projectRoP2RunRecord(target).eachMapSituBytes, session.game.eachMapSituBytes, 'save->continue->save preserves');
  // FAIL CLOSED BY NAME: the op77 arm (vm-rop2.js case 77) writes the GLOBAL
  // situ bank only; the per-map mirror (index = s8(scene.header.scene) =
  // _iMapTitleIdx) is the switch-setter job's DIFF.
});

test('LANE D4 (proven bytes, writer fail closed BY NAME): showHero u16 at +0x1E0', () => {
  // Native: strh [r5+0x1e0] @0x41970 from _switchShowHero @0xa1350. WRITER:
  // GameData_setSwitchPassChar @0x40b90 — for id in {0,4} AND value==1 the tail
  // @0x40bb8-0x40bdc `b GameData_setSwitchShowHeroOn @0x40b54` sets byte
  // (id==4?1:0) to 1 (never clears). READER: CharInfoMenu_drawBg @0x2f3fc via
  // GameData_getSwitchShowHero @0x40be8. Restart carries it (@0x427e4 ldrh/strh).
  // Native init 0 (@0x408f4 strb 0,0) = the faithful port default while op22's
  // tail is unported.
  // MOVE-BACK-MEANS: the old pin "showHero === 0 (ABSENT: no writer/reader
  // anywhere in src/)" holds again iff the projection stops reading
  // `game.showHero` — and the reader claim is now REFUTED (@0x2f3fc).
  const session = freshRoP2();
  assert.equal(projectRoP2RunRecord(session).showHero, 0);
  session.game.showHero = 0x0100; // byte1 (char 4) shown, byte0 (char 0) not
  const at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(at[0x1e0], 0x00);
  assert.equal(at[0x1e1], 0x01, 'strh LE at record+0x1e0');
  assert.equal(decodeRunSave(at).showHero, 0x0100);
  applyLoad(session.game, at, { full: true });
  assert.equal(session.game.showHero, 0x0100, 'LoadGame restore lands the live key (@0x425c4)');
  // FAIL CLOSED BY NAME: the op22 side effect (vm-rop2.js case 22 /
  // state2.js setSwitchPassChar) is the switch-setter job's DIFF —
  // state2.js:162-168 still documents it as "render-only, stays out", which the
  // record + CharInfoMenu reader refute.
});

test('LANE D5 record control: projected playTimeMs/rankTimeMs survive a codec cycle', () => {
  // Native: UM_Int64ToByte record+0x1ea/@0x1f2 (@0x419a4/@0x419d8); _lPlayTime
  // @0x97fa8 folds EVERY world frame (GameFrame_Process @0x45940 ->
  // PlaytimePause @0x42f98; pause edges EventMgr_Render @0x3fcd0, Show/HideNotify
  // @0x43148/@0x43164, KeyProc @0x44ed0/@0x44f74, QuikSave @0x45b48); clamp
  // 0x15752618 @0x42ad0 written BACK into RAM (@0x419b0/@0x41600); rank :=
  // playTime when clearCnt==1 (@0x419b8/@0x41a50); _lRankTime also
  // Network_setMyData @0x69724. This test supplies counters and checks record
  // bytes only. The current VM DOES accrue game.playTimeMs in tick; neither
  // that ownership nor live save-time writeback is certified by this test.
  // MOVE-BACK-MEANS: the old pin "playTimeMs/rankTimeMs === 0 (ABSENT)" holds
  // again iff the projection stops reading `game.playTimeMs/g.rankTimeMs` —
  // which would re-introduce the erasure bug (a continue would re-save 0).
  const session = freshRoP2();
  session.game.playTimeMs = 123456789;
  session.game.rankTimeMs = 777;
  let at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(at[0x1ea], 123456789 & 0xff, 'i64 LE at record+0x1ea');
  assert.deepEqual(decodeRunSave(at).playTimeMs, 123456789);
  // clamp @0x42ad0: the codec stores 0x15752618, never more.
  session.game.playTimeMs = PLAYTIME_CLAMP_MS + 1000;
  at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(decodeRunSave(at).playTimeMs, PLAYTIME_CLAMP_MS, 'clamped to 359,999,000 ms');
  // clearCount==1 rank copy (@0x419b8/@0x41a50) rides the codec.
  session.game.clearCount = 1;
  at = encodeRunSave({ ...projectRoP2RunRecord(session) });
  assert.equal(decodeRunSave(at).rankTimeMs, PLAYTIME_CLAMP_MS, 'rankTimeMs := clamped playTime on cleared runs');
  // save -> continue -> save PRESERVES (applyLoad installs game.playTimeMs).
  const target = freshRoP2();
  target.game.playTimeMs = 424242;
  const rec2 = projectRoP2RunRecord(target);
  applyLoad(target.game, encodeRunSave({ ...rec2 }), { full: true });
  assert.equal(target.game.playTimeMs, 424242);
  assert.equal(projectRoP2RunRecord(target).playTimeMs, 424242, 'byte-exact across a cycle');
  // No gameTimeMs-as-playtime substitution. See the independent collection-save
  // audit for real tick -> gameover save and native RAM-writeback comparisons.
});

test('LANE D6 (proven): mapTitleIdx/miniMapIdx derive from the scene the map-load stamped', () => {
  // Native: strb record+0x08 @0x417fc (from _iMapTitleIdx @0xa2d20) and
  // strb record+0x09 @0x41804 (from _iMiniMapIdx @0xa2d16). BOTH globals are
  // scene-info stamps, re-written EVERY entry by Map_eventSceneInfo @0x5de70
  // (left Map_loadMap @0x60fe4): title := byte 3 (@0x5de94 ldrb [r0,#3] /
  // @0x5de9c strb — the SAME byte Map_getMapIndex @0x5d204 serves as the situ
  // mirror index), mini := byte 7 (@0x5deec ldrb [r5,#7] / @0x5def0 strb).
  // (byte 4 goes to 0xa2d15 + EventMgr_setPlayBg — the BGM byte, maps2.py
  // header [w0][w1][x][scene][music][fgi lo][b6][b7] proves it — NOT +0x09.)
  // Readers: MiniMap_Render @0x496b4, Map_drawMapTitle @0x5e5ec, NewGame_Render
  // @0x756cc/@0x7571c (title Continue slot row). The port models BOTH bytes:
  // scene.header.scene / scene.header.b7, re-stamped by enterMap
  // (vm-rop2.js "Track the room (scene.header.scene)").
  // MOVE-BACK-MEANS: the old pin "both 0 — no writer anywhere in src/" holds
  // again iff the projection stops consulting `mapsById.get(mapId).header`.
  const session = freshRoP2();
  withMaps(session, {
    30: { imageId: 3, roomId: 42, header: { scene: 42, b7: 7 } },
    31: { imageId: 4, roomId: 42, header: { scene: 42, b7: 0 } },
  });
  session.mapId = 30;
  session.rop2RoomId = 42;
  const rec = projectRoP2RunRecord(session);
  assert.equal(rec.mapTitleIdx, 42, 'u8(sceneInfo byte 3) — the live stamp of the CURRENT map');
  assert.equal(rec.miniMapIdx, 7, 'u8(sceneInfo byte 7)');
  const at = encodeRunSave({ ...rec });
  assert.equal(at[0x08], 42);
  assert.equal(at[0x09], 7);
  // Landing does NOT install them (effect decided by the READER: the load's own
  // enterMap re-stamps — native LoadGame @0x423b4/@0x423c4 restores RAM and the
  // following loadRes overwrites both anyway):
  const target = freshRoP2();
  withMaps(target, { 30: { imageId: 3, roomId: 42, header: { scene: 42, b7: 7 } } });
  importRoP2RunRecord(target, { run: decodeRunSave(at), item: null }, { full: true });
  assert.equal(target.game.mapTitleIdx, undefined, 'not landed — the entry re-stamps');
  assert.equal(target.game.miniMapIdx, undefined);
  target.mapId = 30;
  assert.equal(projectRoP2RunRecord(target).mapTitleIdx, 42, 'next save re-derives from the catalog');
  void session;
});

test('LANE (proven): a full save->load->save cycle is BYTE-IDENTICAL for all 27 fields', () => {
  const session = freshRoP2();
  withMaps(session, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  session.mapId = 7;
  Object.assign(session.game, {
    heroChar: 2, teamIdx: 1, clearCount: 0, compPercent: 44,
    situBytes: [1, 2, 3, 4, 5],
    eachMapSituBytes: [0, 0, 1, 0, 0, 0, 0],
    keywordAccessStatus: [0, 0, 0, 2],
    showHero: 1, playTimeMs: 60000, rankTimeMs: 60000,
    npcSwitches: { 7: { 2: 1 } },
  });
  session.game.eventBytes = [0xff, 0x0f];
  const first = encodeRunSave({ ...projectRoP2RunRecord(session) });
  const decoded = decodeRunSave(first);
  const target = freshRoP2();
  withMaps(target, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  target.mapId = 7;
  applyLoad(target.game, first, { full: true });
  importRoP2RunRecord(target, { run: decoded, item: null }, { full: true });
  const second = encodeRunSave({ ...projectRoP2RunRecord(target) });
  assert.deepEqual([...second], [...first], 'the record round-trips through the live state');
});

test('D7 (proven): importCheckpoint installs the banks BEFORE enterMap', () => {
  // Native: LoadFrame_Process case 3 @0x5b77c: bl GameData_LoadGame(1) @0x5b798
  // FIRST (all banks + loadTimer), GameFrame_loadRes @0x5b7d4 second — the
  // entry chunk rebuilds doors/objShow/spriteMotions FROM the restored banks.
  // MOVE-BACK-MEANS: the old pin (assign after enterMap) holds again iff
  // `this.game = state;` moves below `this.enterMap(mapId);` in importCheckpoint.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'vm-rop2.js'), 'utf8');
  const region = vmSrc.slice(vmSrc.indexOf('importCheckpoint(data'));
  const assignIdx = region.indexOf('this.game = state;');
  const enterIdx = region.indexOf('this.enterMap(mapId);');
  assert.ok(assignIdx !== -1 && enterIdx !== -1 && assignIdx < enterIdx,
    'importCheckpoint installs the restored state before re-entering the saved room');
  assert.ok(region.indexOf('const state = this._importRunState(saved);') < assignIdx,
    'validation/cloning runs before any live mutation (a rejecting envelope leaves the session untouched)');
  // Behavior half: _importRunState restores the banks (the raw npc bank
  // verbatim — round-2 item 3) BEFORE any enter, and ignores legacy transients.
  const session = freshRoP2();
  withMaps(session, { 3: { imageId: 2, roomId: 2 } });
  const state = session._importRunState({
    clearCount: 0, eventBytes: [0x81], itemSlots: [5, 130],
    npcBytes: packNpcSwitchBank([{ row: 2 * 20 + 1, value: 3 }]), // slot 2 (room 2), npc idx 1
    doors: [{ stale: true }], shake: { stale: true }, npcSwitches: { 99: { 0: 1 } },
    liveCursorType: 1,
  });
  assert.deepEqual(state.eventBytes, [0x81]);
  assert.deepEqual(state.doors, [], 'transient doors come FRESH (entry rebuild owns them)');
  assert.equal(state.shake, null, 'transient shake comes FRESH');
  assert.equal(state.liveCursorType, null, 'transient liveCursorType comes FRESH (null, ignores 1)');
  assert.equal(state.npcBytes.length, 251, 'the raw bank, not the legacy container, wins');
  assert.equal(getSwitchNpcRow(state, 2 * 20 + 1), 3);
  assert.equal(getSwitchNpcRow(state, 99 * 20), 0, 'the legacy container is ignored when a raw bank is present');
});

test('D8 (proven): exportCheckpoint stops persisting the 32 transient containers', () => {
  // Native GameData_SaveGame @0x41750 persists NONE of them (RUN_SAVE_NOT_PERSISTED,
  // all cited) — a save taken mid-shake/mid-flash must resume WITHOUT it, and the
  // npc container crosses as the raw bank the device would have written.
  // MOVE-BACK-MEANS: the old pin (vmSrc.includes('state: JSON.parse(JSON.stringify(this.game))'))
  // holds again iff exportCheckpoint reverts to the full clone.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'vm-rop2.js'), 'utf8');
  assert.ok(!vmSrc.includes('state: JSON.parse(JSON.stringify(this.game))'),
    'no whole-game JSON clone in the envelope anymore');
  const session = freshRoP2();
  withMaps(session, { 3: { imageId: 2, roomId: 2 } });
  Object.assign(session.game, {
    shake: { count: 2, callsLeft: 1, seed: 3 }, flash: { param: 1 },
    doors: [1, 2], zones: [3], liveCursorType: 1,
  });
  setSwitchNpcRow(session.game, 2 * 20 + 4, 2); // the op33 kind-3 write for room 2, npc 4
  const exported = session._exportRunState();
  assert.equal(exported.shake, undefined, 'RUN_SAVE_NOT_PERSISTED fields are dropped');
  assert.equal(exported.doors, undefined);
  assert.equal(exported.liveCursorType, undefined, 'transient liveCursorType is dropped on export');
  assert.equal(exported.npcSwitches, undefined, 'the container itself never persists');
  assert.ok(Array.isArray(exported.npcBytes) && exported.npcBytes.length === 251);
  assert.equal((exported.npcBytes[(2 * 20 + 4) >> 2] >>> (6 - 2 * ((2 * 20 + 4) & 3))) & 3, 2,
    'motion survives as the raw _switchNPC row');
  // The full envelope keeps the base RoP1 block untouched (other job's surface).
  // F4 p2a-checkpoint-leaks + p2a-op18 added THREE containers to the omit list
  // (covered, useCursorIdx — the pack-1 fields the 508-byte @0x41750 record has
  // no slot for — and mapDrawEffect, the [em+0x3b1] interpreter struct), and
  // S05-15 added liveCursorType (the transient live cursor type mirror), so the
  // native-omitted set is 32 -> 36. MOVE-BACK-MEANS (35): drop liveCursorType from
  // RUN_SAVE_NOT_PERSISTED.
  assert.equal(RUN_SAVE_NOT_PERSISTED.length, 36, 'native omits exactly 36 transient containers');
});

test('MODAL metadata control: collection flush patches "at" and preserves stored "ia" at zero elapsed time', () => {
  // Native modal frame-1 write (SysMenu_ProcessSave step 2, state 1): sob +
  // a PATCHED at (clearCount @0x41578, recomputed compPercent @0x4159c,
  // keyword 0x2a @0x415a0, profile 0x17 @0x415b4, listUpChar 3 @0x415c0-0x415ec,
  // play/rank @0x415f0-0x41630) + ia re-saved verbatim (@0x41654 after
  // LoadItemData @0x41650). mapId/timer/RUN BANKS are never touched.
  // MOVE-BACK-MEANS: gameover-endings-faithful section 3's "profile only (matches
  // state-1 SaveEndSwitch semantics)" holds again iff flushCollectionSave
  // shrinks back to saveProfile().
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const session = freshRoP2();
  withMaps(session, { 7: { imageId: 6, roomId: 9, header: { scene: 9, b7: 2 } } });
  session.mapId = 7;
  Object.assign(session.game, {
    clearCount: 0, heroChar: 1, teamIdx: 0,
    eventBytes: [0x03], doorSwitchBytes: [0x01],
    keywordBytes: [2, 0, 1], profileSwitchBytes: [], listUpCharBytes: [0b01000000],
    situBytes: [], selectBytes: [], passCharBytes: [],
    itemSlots: [12],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
  });
  const adapter = createRoP2SavesAdapter({
    storage,
    storageKeys: { savePrefix: 'test.', profileKey: 'test.profile', profileFormat: 'test-v1' },
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: 0 }),
      saveProfileState: () => ({ options: [3, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], smsAgreeCount: 0 }),
    },
  });
  assert.equal(adapter.saveRun(), true);
  const envBefore = JSON.parse(store.get(adapter.envelopeKeys.runKey));
  // Die: the run clears while the presentation map moves — the flush must
  // patch the CLEARED MARKS into the stored record, never the map or banks.
  session.game.clearCount = 1;
  session.game.keywordBytes = [3, 0, 1];
  session.game.eventBytes = [0x03, 0x80]; // a bank the patch must NOT rewrite
  session.mapId = 15;
  assert.equal(adapter.flushCollectionSave(), true, 'sob + at patch + ia re-save');
  const envAfter = JSON.parse(store.get(adapter.envelopeKeys.runKey));
  const before = decodeRunSave(fromHexFixture(envBefore.at));
  const after = decodeRunSave(fromHexFixture(envAfter.at));
  assert.equal(after.clearCount, 1, 'clearCount patched from live RAM (@0x41578)');
  assert.deepEqual(after.keywordBytes.slice(0, 3), [3, 0, 1], 'keyword bank patched (@0x415a0)');
  assert.deepEqual(after.listUpCharBytes.slice(0, 1), [0b01000000], 'listUpChar patched (@0x415dc)');
  assert.equal(after.mapId, before.mapId, 'mapId NEVER patched');
  assert.equal(after.timerRemainingMs, before.timerRemainingMs, 'timer NEVER patched');
  assert.deepEqual(after.eventBytes.slice(0, 2), before.eventBytes.slice(0, 2), 'run banks NEVER patched');
  assert.equal(before.playTimeMs, session.game.playTimeMs, 'fixture has no elapsed time; cannot detect stale-clock writes');
  assert.equal(after.playTimeMs, session.game.playTimeMs, 'zero-delta clock control only');
  assert.equal(after.rankTimeMs, after.playTimeMs, 'clearCount==1 rank copy rides the codec (@0x41a50/@0x41680)');
  assert.equal(envAfter.ia, envBefore.ia, 'ia re-saved verbatim (@0x41654)');
  assert.equal(JSON.parse(store.get(adapter.envelopeKeys.sobKey)).format, 'roomofprey2-native-sob-v1', 'sob written');
  // Profile-only API control, NOT the native absent-at branch: @0x41558
  // branches to memset508 @0x41694 and BACK to patch/write @0x416a4.
  // The independent audit reports the web flush mismatch with a real session.
  const bareStore = new Map();
  const bare = createRoP2SavesAdapter({
    storage: {
      getItem: (k) => (bareStore.has(k) ? bareStore.get(k) : null),
      setItem: (k, v) => bareStore.set(k, String(v)),
      removeItem: (k) => bareStore.delete(k),
    },
    storageKeys: { savePrefix: 'test2.', profileKey: 'test2.profile', profileFormat: 'p' },
    session: {},
  });
  assert.equal(bare.saveProfile({ options: [3, 1, 1, 4, 0, 1, 0], endings: [1, 0, 0, 0] }), true,
    'explicit profile-only save writes sob independently of the run record');
  assert.equal(JSON.parse(bareStore.get(bare.envelopeKeys.sobKey)).sob.length, 24, '12-byte sob hex');
});
