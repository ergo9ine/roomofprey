/** Pack-4 PROFILE frame (2,5) / (5,4) ProfileBase and COSTUME frame (2,17) CostumePageList faithfulness:
 *  frame ids, ctors, UI scenes, character selectors, profile unlock bit readers (profileBytes4 at gd+0x2ce),
 *  costume unlock reader (gd+0x1802) and equip write (gd+0x2c -> cos_c satellite file, 36 bytes),
 *  readers of equipped costumes (room route sprites, face sprites, mission 6),
 *  live halves layout (DEVICE-DERIVED), touch dispatch jump tables (PC+8 applied),
 *  and port comparison with loud disagreements.
 *
 *  Native authority: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *  UI scene blob authority: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 *  READ-ONLY audit; no git commit. Never view images.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP4_FRAME_CLASSES } from '../src/game/rop4/titleflow.js';
import { ROP4_CHARHUB_LANDINGS_ROP4, ROP4_CHARHUB_LOCKED_POPUP_ROP4 } from '../src/ui/rop4/charhub.js';
import { ROP4_SAVED_LANES } from '../src/game/rop4/save4.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const SCENEBIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-profile-costume-faithful', 'profile-costume.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ---------------- 0. Fixture & Native Word Pins ---------------- */

test('profile-costume fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all four dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of FIX.jumpTables) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${spec.addlsHex}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${spec.addlsHex} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${spec.addlsHex} -> @${spec.defHex}`);
  }
});

/* ---------------- 1. Profile (2,5) / (5,4) ProfileBase: Locate & Identity ---------------- */

test('profile locate: CreateFrame @0x97f88 sub-index 5 builds ProfileBase @0xc4874 with UI scene 5 (5_COLLEC_PRO02)', () => {
  // CreateFrame jump table at 0x97fac, base 0x97fb4. Sub-index 5 is slot 0x97fc8.
  assert.equal(branchTarget(0x97fc8), 0x98668, 'sub-index 5 arm @0x97fc8 -> @0x98668');
  assert.equal(u32(0x98670), 0xe3a000a8, 'mov r0, #0xa8 @0x98670 (alloc 168 bytes for ProfileBase)');
  assert.equal(branchTarget(0x98674), 0x61514, 'bl malloc/new @0x98674');
  assert.equal(branchTarget(0x9867c), 0xc4874, 'bl ProfileBase ctor @0x9867c');

  // Scene setup table at 0x98090, base 0x98098. Sub-index 5 is slot 0x980ac.
  assert.equal(branchTarget(0x980ac), 0x9829c, 'scene setup arm 5 @0x980ac -> @0x9829c');
  assert.equal(u32(0x9829c), 0xe1a00004, 'mov r0, r4 @0x9829c');
  assert.equal(u32(0x982a0), 0xe3a01005, 'mov r1, #5 @0x982a0 (UI scene 5)');
  assert.equal(branchTarget(0x982a8), 0x4a2d0, 'bl UI_CreateUIScene(frame, 5, 0) @0x982a8');

  assert.equal(ROP4_FRAME_CLASSES[5].cls, 'ProfileBase');
  assert.equal(ROP4_FRAME_CLASSES[5].ctor, '0xc4874');
  assert.equal(ROP4_FRAME_CLASSES[5].uiScene, '5_COLLEC_PRO02');
});

test('profile routing: CharMenu comp 9/12 gates via GetCountEnableProfile @0x908f0 to (2,5) or locked popup; sibling nav uses (5,4)', () => {
  // CharMenu comp 9/12 profile arm
  assert.equal(branchTarget(0x50904), 0x908f0, 'bl GameData::GetCountEnableProfile @0x50904');
  // If count != 0 -> ChangeFrame(2, 5) ProfileBase
  assert.equal(u32(0x4fd0c), 0xe3a00002, 'mov r0, #2 @0x4fd0c (verb 2 push)');
  assert.equal(u32(0x4fd10), 0xe3a01005, 'mov r1, #5 @0x4fd10 (sub 5 ProfileBase)');
  // If count == 0 -> CM_PopupState(1) @0x4fd80 locked popup
  assert.equal(u32(0x4fd80), 0xe92d40f0, 'push {r4, r5, r6, r7, lr} @0x4fd80 (CM_PopupState body)');

  // Sibling nav from Mission comp 4 -> ChangeFrame(5, 4) (CharMenu hub as profile collection root)
  assert.equal(u32(0x51fdc), 0xe3a00005, 'mov r0, #5 @0x51fdc (verb 5 sibling)');
  assert.equal(u32(0x51fe0), 0xe3a01004, 'mov r1, #4 @0x51fe0 (sub 4 CharMenu hub)');
});

/* ---------------- 2. ProfileBase UI Scene 5 & Readers ---------------- */

test('profile scene: 5_COLLEC_PRO02 has 26 comps at byte offset 4258..5040 (size 782)', () => {
  const s = FIX.scenes.profile;
  assert.equal(s.name, '5_COLLEC_PRO02');
  assert.equal(s.compCount, 26);
  assert.equal(s.startOffset, 4258);
  assert.equal(s.endOffset, 5040);
  assert.equal(s.byteSize, 782);

  // Validate scene name from binary blob
  const nlen = SCENEBIN.readUInt8(s.startOffset);
  const name = SCENEBIN.subarray(s.startOffset + 1, s.startOffset + 1 + nlen).toString('latin1').replace(/\0/g, '');
  assert.equal(name, '5_COLLEC_PRO02');
  const compCount = SCENEBIN.readUInt8(s.startOffset + 1 + nlen + 1);
  assert.equal(compCount, 26);
});

test('profile character selector: ProfileBase::Init reads CharMenu charIdx via CM_GetCharIndex @0x4fb40 and loads art', () => {
  // Reads CharMenu pointer from GameImpl offset 0xd8
  assert.equal(u32(0xc4524), 0xe59500d8, 'ldr r0, [r5, #0xd8] @0xc4524 (CharMenu pointer)');
  assert.equal(branchTarget(0xc4528), 0x4fb40, 'bl CharMenu::CM_GetCharIndex @0xc4528');
  assert.equal(branchTarget(0xc4538), 0xc3894, 'bl ProfileBase::PF_SetCharIndex @0xc4538');
  assert.equal(branchTarget(0xc4540), 0xc4088, 'bl ProfileBase::PF_LoadCharProfileImg @0xc4540');

  // LoadCharProfileImg loads:
  // 1) df(0x85a + charIdx)_0 (df2138..df2146) portrait/name band -> [this, #0x80]
  assert.equal(u32(0xc40d0), 0xe2800e85, 'add r0, r0, #0x850 @0xc40d0');
  assert.equal(u32(0xc40d4), 0xe280000a, 'add r0, r0, #0xa @0xc40d4 (0x85a = 2138)');
  assert.equal(branchTarget(0xc40d8), 0x9ead8, 'bl GrpMgr::LoadGbm @0xc40d8');
  // 2) df(0x863 + charIdx)_0 (df2147..df2155) full profile image -> [this, #0x84]
  assert.equal(u32(0xc40f0), 0xe2800e86, 'add r0, r0, #0x860 @0xc40f0');
  assert.equal(u32(0xc40f4), 0xe2800003, 'add r0, r0, #3 @0xc40f4 (0x863 = 2147)');
  assert.equal(branchTarget(0xc40f8), 0x9ead8, 'bl GrpMgr::LoadGbm @0xc40f8');

  // Counts enabled profile items: GameData::GetCountEnableProfile @0x908f0
  assert.equal(branchTarget(0xc456c), 0x908f0, 'bl GameData::GetCountEnableProfile @0xc456c');
  assert.equal(u32(0xc457c), 0xe5c4007d, 'strb r0, [r4, #0x7d] @0xc457c (stores enabled count)');
});

test('profile unlock reader: GameData::GetSwitchProfile @0x908d0 reads 2-bit MSB switches at gd+0x2ce', () => {
  // gd + 0x2ce: add r1, r0, #0x2cc; add r1, r1, #2
  assert.equal(u32(0x908d4), 0xe2801fb3, 'add r1, r0, #0x2cc @0x908d4');
  assert.equal(u32(0x908dc), 0xe2811002, 'add r1, r1, #2 @0x908dc (gd + 0x2ce)');
  assert.equal(branchTarget(0x908e0), 0x8fe70, 'bl GameData::Get2BitSwitch @0x908e0');

  // SetSwitchProfile guard <= 0x59 (89)
  assert.equal(u32(0x90984), 0xe3510059, 'cmp r1, #0x59 @0x90984 (guard 89)');
  assert.equal(branchTarget(0x909a0), 0x8fea8, 'b GameData::Set2BitSwitch @0x909a0');

  // Loop of 10 items per character in GetCountEnableProfile @0x908f0
  assert.equal(u32(0x908f0), 0xe3a0300a, 'mov r3, #0xa @0x908f0 (10 items per character)');
});

test('profile text & render: CSVData tables 4 and 9; live W/2 and H/2 DEVICE-DERIVED anchors in PostRender', () => {
  // CSVData loading in Init: LoadCsvData(4) df1586_0 (CharListData) and LoadCsvData(9) df1591_0 (Room)
  assert.equal(branchTarget(0xc4794), 0x4f8bc, 'bl CSVData::LoadCsvData(4) @0xc4794');
  assert.equal(branchTarget(0xc47a0), 0x4f8bc, 'bl CSVData::LoadCsvData(9) @0xc47a0');

  // PreRender fills live W x H with black opaque 0xff000000
  assert.equal(u32(0xc3854), 0xe3a014ff, 'mov r1, #0xff000000 @0xc3854 (opaque black)');
  assert.equal(u32(0xc3860), 0xe5942024, 'ldr r2, [r4, #0x24] @0xc3860 (live H)');
  assert.equal(u32(0xc3864), 0xe5943020, 'ldr r3, [r4, #0x20] @0xc3864 (live W)');

  // PostRender live halves: W/2 + 55, H/2 + 20 and H/2 + 40
  assert.equal(u32(0xc435c), 0xe1a010c1, 'asr r1, r1, #1 @0xc435c (W/2 live)');
  assert.equal(u32(0xc4360), 0xe1a020c2, 'asr r2, r2, #1 @0xc4360 (H/2 live)');
  assert.equal(u32(0xc436c), 0xe2811037, 'add r1, r1, #0x37 @0xc436c (W/2 + 55)');
  assert.equal(u32(0xc4364), 0xe2822014, 'add r2, r2, #0x14 @0xc4364 (H/2 + 20)');
  assert.equal(u32(0xc43a0), 0xe2811037, 'add r1, r1, #0x37 @0xc43a0 (W/2 + 55)');
  assert.equal(u32(0xc43a4), 0xe2822028, 'add r2, r2, #0x28 @0xc43a4 (H/2 + 40)');

  // PF_DrawCharProfileImg anchors: comp 9 (04_c_profilepic) and comp 8 (04_c_profile)
  assert.equal(u32(0xc3fac), 0xe3a01009, 'mov r1, #9 @0xc3fac (comp 9 04_c_profilepic)');
  assert.equal(u32(0xc3ff8), 0xe3a01008, 'mov r1, #8 @0xc3ff8 (comp 8 04_c_profile)');
});

test('profile touch: onReleasedComponent @0xc3b98 routes comps 5/6/7 to siblings, 11..20 to item select, 21 to detail (2,6), 22 to back (3,4), 23 to close (4,2)', () => {
  // Jump table base 0xc3bc8
  assert.equal(u32(0xc3bb8), 0xe2413005, 'sub r3, r1, #5 @0xc3bb8');
  assert.equal(u32(0xc3bbc), 0xe3530012, 'cmp r3, #0x12 @0xc3bbc (comps 5..23)');
  assert.equal(u32(0xc3bc0), 0x908ff103, 'addls pc, pc, r3, lsl #2 @0xc3bc0 (table base 0xc3bc8)');

  // comp 5 -> ChangeFrame(5,7) Keyword
  assert.equal(branchTarget(0xc3bc8), 0xc3c24, 'comp 5 slot @0xc3bc8 -> @0xc3c24');
  assert.equal(u32(0xc3c24), 0xe3a00005, 'mov r0, #5 @0xc3c24');
  assert.equal(u32(0xc3c28), 0xe3a01007, 'mov r1, #7 @0xc3c28');

  // comp 6 -> ChangeFrame(5,8) ColEnd
  assert.equal(branchTarget(0xc3bcc), 0xc3c40, 'comp 6 slot @0xc3bcc -> @0xc3c40');
  assert.equal(u32(0xc3c40), 0xe3a00005, 'mov r0, #5 @0xc3c40');
  assert.equal(u32(0xc3c44), 0xe3a01008, 'mov r1, #8 @0xc3c44');

  // comp 7 -> ChangeFrame(5,9) Mission
  assert.equal(branchTarget(0xc3bd0), 0xc3c50, 'comp 7 slot @0xc3bd0 -> @0xc3c50');
  assert.equal(u32(0xc3c50), 0xe3a00005, 'mov r0, #5 @0xc3c50');
  assert.equal(u32(0xc3c54), 0xe3a01009, 'mov r1, #9 @0xc3c54');

  // comps 11..20 -> item selection @0xc3c60
  for (let c = 11; c <= 20; c++) {
    const slot = 0xc3bc8 + (c - 5) * 4;
    assert.equal(branchTarget(slot), 0xc3c60, `comp ${c} slot @${hx(slot)} -> @0xc3c60`);
  }

  // comp 21 -> detail toggle button: checks GetSwitchProfile; if unlocked -> ChangeFrame(2,6) CollectDetail
  assert.equal(branchTarget(0xc3c08), 0xc3de0, 'comp 21 slot @0xc3c08 -> @0xc3de0');
  assert.equal(branchTarget(0xc3e08), 0x908d0, 'bl GameData::GetSwitchProfile @0xc3e08');
  assert.equal(u32(0xc3e1c), 0xe3a00002, 'mov r0, #2 @0xc3e1c');
  assert.equal(u32(0xc3e20), 0xe3a01006, 'mov r1, #6 @0xc3e20 (ChangeFrame(2,6))');

  // comp 22 -> back button: ChangeFrame(3,4) (verb 3 return to CharMenu hub)
  assert.equal(branchTarget(0xc3c0c), 0xc3e30, 'comp 22 slot @0xc3c0c -> @0xc3e30');
  assert.equal(u32(0xc3e30), 0xe3a01004, 'mov r1, #4 @0xc3e30 (sub 4 CharMenu hub)');
  assert.equal(u32(0xc3e34), 0xe3a00003, 'mov r0, #3 @0xc3e34 (verb 3)');

  // comp 23 -> close button: ChangeFrame(4,2) (verb 4 TopState to GameFrame/MenuFrame)
  assert.equal(branchTarget(0xc3c10), 0xc3e54, 'comp 23 slot @0xc3c10 -> @0xc3e54');
  assert.equal(u32(0xc3e54), 0xe3a01002, 'mov r1, #2 @0xc3e54 (sub 2)');
  assert.equal(u32(0xc3e58), 0xe3a00004, 'mov r0, #4 @0xc3e58 (verb 4 TopState)');
});

/* ---------------- 3. Costume (2,17) CostumePageList: Locate & Identity ---------------- */

test('costume locate: CreateFrame @0x97f88 sub-index 17 builds CostumePageList @0x5e100 with UI scene 18 (18_COSTUME02)', () => {
  // CreateFrame jump table sub-index 17 is slot 0x97ff8 -> 0x984bc
  assert.equal(branchTarget(0x97ff8), 0x984bc, 'sub-index 17 arm @0x97ff8 -> @0x984bc');
  assert.equal(u32(0x984c0), 0xe3a00e75, 'mov r0, #0x750 @0x984c0');
  assert.equal(u32(0x984c8), 0xe280000c, 'add r0, r0, #0xc @0x984c8 (alloc 1884 bytes for CostumePageList)');
  assert.equal(branchTarget(0x984cc), 0x61514, 'bl malloc/new @0x984cc');
  assert.equal(branchTarget(0x984d4), 0x5e100, 'bl CostumePageList ctor @0x984d4');

  // Sub-index 16 builds CostumePageBase (ctor @0x59208, alloc 1000 bytes)
  assert.equal(branchTarget(0x97ff4), 0x984ec, 'sub-index 16 arm @0x97ff4 -> @0x984ec');
  assert.equal(u32(0x984f4), 0xe3a00ffa, 'mov r0, #0x3e8 @0x984f4 (alloc 1000 bytes for CostumePageBase)');
  assert.equal(branchTarget(0x98500), 0x59208, 'bl CostumePageBase ctor @0x98500');

  // Scene setup table at 0x98090: sub-index 17 uses scene 18 (18_COSTUME02), sub-index 16 uses scene 17 (17_COSTUME01)
  assert.equal(branchTarget(0x980dc), 0x981d4, 'scene setup arm 17 @0x980dc -> @0x981d4');
  assert.equal(u32(0x981d4), 0xe1a00004, 'mov r0, r4 @0x981d4');
  assert.equal(u32(0x981d8), 0xe3a01012, 'mov r1, #0x12 @0x981d8 (UI scene 18 18_COSTUME02)');
  assert.equal(branchTarget(0x980d8), 0x981e8, 'scene setup arm 16 @0x980d8 -> @0x981e8');
  assert.equal(u32(0x981e8), 0xe1a00004, 'mov r0, r4 @0x981e8');
  assert.equal(u32(0x981ec), 0xe3a01011, 'mov r1, #0x11 @0x981ec (UI scene 17 17_COSTUME01)');
});

test('costume scene: 18_COSTUME02 has 41 comps at byte offset 15937..16915 (size 978)', () => {
  const s = FIX.scenes.costumeList;
  assert.equal(s.name, '18_COSTUME02');
  assert.equal(s.compCount, 41);
  assert.equal(s.startOffset, 15937);
  assert.equal(s.endOffset, 16915);
  assert.equal(s.byteSize, 978);

  const nlen = SCENEBIN.readUInt8(s.startOffset);
  const name = SCENEBIN.subarray(s.startOffset + 1, s.startOffset + 1 + nlen).toString('latin1').replace(/\0/g, '');
  assert.equal(name, '18_COSTUME02');
  const compCount = SCENEBIN.readUInt8(s.startOffset + 1 + nlen + 1);
  assert.equal(compCount, 41);
});

/* ---------------- 4. Costume Equip Write & Readers ---------------- */

test('costume equip write: CPL_ChangeCostume @0x5d190 writes parts 0..3 via SetUserCostume @0x91020 to gd+0x2c (36 bytes); sets Mission 6', () => {
  // Sets user costume for parts 0, 1, 2, 3
  assert.equal(branchTarget(0x5d1e8), 0x91020, 'bl GameData::SetUserCostume part 0 @0x5d1e8');
  assert.equal(branchTarget(0x5d214), 0x91020, 'bl GameData::SetUserCostume part 1 @0x5d214');
  assert.equal(branchTarget(0x5d240), 0x91020, 'bl GameData::SetUserCostume part 2 @0x5d240');
  assert.equal(branchTarget(0x5d28c), 0x91020, 'bl GameData::SetUserCostume part 3 @0x5d28c');

  // SetUserCostume address: gd + 0x2c + charIndex * 4 + partIndex
  assert.equal(u32(0x91020), 0xe0801101, 'add r1, r0, r1, lsl #2 @0x91020 (charIndex * 4)');
  assert.equal(u32(0x91024), 0xe0812002, 'add r2, r1, r2 @0x91024 (+ partIndex)');
  assert.equal(u32(0x91028), 0xe5c2302c, 'strb r3, [r2, #0x2c] @0x91028 (store to gd+0x2c)');

  // Sets Mission 6 complete upon costume change!
  assert.equal(u32(0x5d2c4), 0xe3a01006, 'mov r1, #6 @0x5d2c4 (mission id 6)');
  assert.equal(u32(0x5d2c8), 0xe3a02001, 'mov r2, #1 @0x5d2c8 (mission switch = 1)');
  assert.equal(branchTarget(0x5d2d4), 0x92a48, 'bl GameData::SetMissionSwitch @0x5d2d4');
});

test('costume persistence: 36 bytes at gd+0x2c persisted to cos_c satellite file via FS_SaveCostumeData @0x8e0c0 (NOT in ROP4_SAVED_LANES)', () => {
  // FS_InitCostumeData zeroes 9 words = 36 bytes (gd+0x2c..0x4f)
  assert.equal(u32(0x8ce88), 0xe59f3038, 'ldr r3, [pc, #0x38] @0x8ce88');
  assert.equal(u32(0x8cea0), 0xe583204c, 'str r2, [r3, #0x4c] @0x8cea0 (last word zeroed)');

  // FS_LoadCostumeData loads 0x24 (36) bytes into gd+0x2c from cos_c
  assert.equal(u32(0x8d43c), 0xe3a02024, 'mov r2, #0x24 @0x8d43c (36 bytes load)');
  assert.equal(branchTarget(0x8d460), 0x3ed00, 'bl MX::desDecrypt @0x8d460');

  // FS_SaveCostumeData saves 0x24 (36) bytes from gd+0x2c to cos_c
  assert.equal(u32(0x8e0f0), 0xe3a05024, 'mov r5, #0x24 @0x8e0f0 (36 bytes save)');
  assert.equal(branchTarget(0x8e118), 0x3edb8, 'bl MX::desEncrypt @0x8e118');

  // ROP4_SAVED_LANES does NOT carry costume bytes (cos_c is a separate satellite file, like ot)
  assert.ok(!ROP4_SAVED_LANES.includes('costumeBytes4'), 'costumeBytes4 is NOT in checkpoint saved lanes (separate cos_c satellite)');
  assert.ok(!ROP4_SAVED_LANES.includes('cos_c'), 'cos_c is satellite file, not checkpoint lane');
});

test('costume unlock reader: GameData::GetHaveCostume @0x9136c reads 1-bit switches at gd+0x1802 (30 bits per char)', () => {
  // bitIndex = charIdx * 30 + setIdx * 6 + partIdx
  assert.equal(u32(0x9136c), 0xe3a0c006, 'mov ip, #6 @0x9136c (6 bits per set)');
  assert.equal(u32(0x91374), 0xe3a0201e, 'mov r2, #0x1e @0x91374 (30 bits per character)');
  // bank address: gd + 0x1802
  assert.equal(u32(0x9137c), 0xe2801b06, 'add r1, r0, #0x1800 @0x9137c');
  assert.equal(u32(0x91380), 0xe2811002, 'add r1, r1, #2 @0x91380 (gd + 0x1802)');
  assert.equal(branchTarget(0x91384), 0x8fefc, 'b GameData::GetBitSwitch @0x91384');
});

test('costume readers in-game: GameData::GetCostume @0x9110c alters room route sprites, face sprites, and hub sprites (charMirrorBytes4 UNTOUCHED)', () => {
  // GetCostume reads GetUserCostume @0x91030
  assert.equal(branchTarget(0x9115c), 0x91030, 'bl GameData::GetUserCostume @0x9115c');

  // EventMgr::LoadRouteChr @0x82b2c calls GetCostume for all 4 parts -> changes in-game room character sprites!
  assert.equal(branchTarget(0x82b2c), 0x9110c, 'bl GameData::GetCostume @0x82b2c in LoadRouteChr');
  assert.equal(branchTarget(0x82b48), 0xc978c, 'bl SpriteMgr::SP_GetCharSprIdx @0x82b48 in LoadRouteChr');

  // EventMgr::LoadFace @0x82e6c calls GetCostume for all 4 parts -> changes in-game face/bust sprites!
  assert.equal(branchTarget(0x82e6c), 0x9110c, 'bl GameData::GetCostume @0x82e6c in LoadFace');
  assert.equal(branchTarget(0x82e88), 0xc978c, 'bl SpriteMgr::SP_GetCharSprIdx @0x82e88 in LoadFace');

  // CharMenu::LoadCharSpr @0x502f8 calls GetCostume -> changes hub character sprite!
  assert.equal(branchTarget(0x502f8), 0x9110c, 'bl GameData::GetCostume @0x502f8 in LoadCharSpr');

  // charMirrorBytes4 is at gd+0x50 (2-bit MSB-first bank) and is UNTOUCHED by costume equip (gd+0x2c)
  assert.ok(ROP4_SAVED_LANES.includes('charMirrorBytes4'), 'charMirrorBytes4 is in checkpoint lanes (at gd+0x50, separate from costume gd+0x2c)');
});

test('costume touch: onReleasedComponent @0x5d508 routes comp 3 to back (3,16), 7..12 to set select, 32 to equip (changed), 34 to close (4,2)', () => {
  // Jump table base 0x5d530
  assert.equal(u32(0x5d510), 0xe2413003, 'sub r3, r1, #3 @0x5d510');
  assert.equal(u32(0x5d524), 0xe353001f, 'cmp r3, #0x1f @0x5d524 (comps 3..34)');
  assert.equal(u32(0x5d528), 0x908ff103, 'addls pc, pc, r3, lsl #2 @0x5d528 (table base 0x5d530)');

  // comp 3 (04_c_back) -> ChangeFrame(3, 16) to CostumePageBase, SFX 0x652
  assert.equal(branchTarget(0x5d530), 0x5d5b0, 'comp 3 slot @0x5d530 -> @0x5d5b0');
  assert.equal(u32(0x5d5b0), 0xe3a01010, 'mov r1, #0x10 @0x5d5b0 (sub 16 CostumePageBase)');
  assert.equal(u32(0x5d5b4), 0xe3a00003, 'mov r0, #3 @0x5d5b4 (verb 3 return)');
  assert.equal(u32(0x5d5d8), 0xe2811002, 'add r1, r1, #2 @0x5d5d8 (SFX 0x652)');

  // comps 7..11 (set01..05) -> Menu::SetCurSel @0x5d680
  for (let c = 7; c <= 11; c++) {
    const slot = 0x5d530 + (c - 3) * 4;
    assert.equal(branchTarget(slot), 0x5d680, `comp ${c} slot @${hx(slot)} -> @0x5d680`);
  }

  // comp 32 (changed / EQUIP) -> calls CPL_ChangeCostume @0x5d190, SFX 0x652
  assert.equal(branchTarget(0x5d5a4), 0x5d898, 'comp 32 slot @0x5d5a4 -> @0x5d898');
  assert.equal(branchTarget(0x5d898), 0x5d190, 'bl CostumePageList::CPL_ChangeCostume @0x5d898');
  assert.equal(u32(0x5d8b4), 0xe2811002, 'add r1, r1, #2 @0x5d8b4 (SFX 0x652)');

  // comp 34 (00_c_close) -> ChangeFrame(4, 2) (verb 4 TopState to GameFrame/MenuFrame), SFX 0x652
  assert.equal(branchTarget(0x5d5ac), 0x5d628, 'comp 34 slot @0x5d5ac -> @0x5d628');
  assert.equal(u32(0x5d63c), 0xe3a00004, 'mov r0, #4 @0x5d63c (verb 4 TopState)');
  assert.equal(u32(0x5d640), 0xe3a01002, 'mov r1, #2 @0x5d640 (sub 2)');
  assert.equal(u32(0x5d664), 0xe2811002, 'add r1, r1, #2 @0x5d664 (SFX 0x652)');
});

/* ---------------- 5. Port Disagreements & Defects (GREEN with "fix means") ---------------- */

test('port disagreements: (2,17) CostumePageList and (2,5) ProfileBase are NATIVE frames of the frame host (no placeholder landing)', () => {
  // CharMenu::onReleasedComponent comp 8 -> ClosePage -> ChangeFrame(2, 0x11) @0x4fd64 (CostumePageList @0x5e100, scene 18_COSTUME02) and
  // comps 9 / 12 -> ChangeFrame(2, 5) @0x506bc (ProfileBase @0xc4874) lead to the ported frames (src/ui/rop4/frames/{costume,profilebase}.js, replayed
  // against the shipped classes under Unicorn by tests/rop4-parity-notebook-{costume,profile}.test.js, mounted by src/ui/rop4/frontmount.js):
  // the old landing='placeholder' / 'mount = reported DIFF' pins described a port state the binary does not have.
  const costumeLanding = ROP4_CHARHUB_LANDINGS_ROP4['2,17'];
  assert.equal(costumeLanding.landing, 'native-frame');
  assert.equal(costumeLanding.nativeFrame, 'CostumePageList', 'frame 17 is CostumePageList @0x5e100 scene 18_COSTUME02 (CostumePageBase @0x59208 is sub 16)');
  assert.equal(costumeLanding.absentInPort, undefined);
  const profileLanding = ROP4_CHARHUB_LANDINGS_ROP4['2,5'];
  assert.equal(profileLanding.landing, 'native-frame');
  assert.equal(profileLanding.nativeFrame, 'ProfileBase');
  assert.equal(profileLanding.absentInPort, undefined);

  // DISAGREE 3: What a player sees tapping each hub button today:
  // - Profile: with default profileReader()=>0, player sees CM_PopupState(1) locked popup; with >0, sees placeholder
  assert.equal(ROP4_CHARHUB_LOCKED_POPUP_ROP4.popup, 'charhub-profile-locked');
  assert.match(ROP4_CHARHUB_LOCKED_POPUP_ROP4.arm, /CM_PopupState\(1\) @0x4fd80/);
  // - Costume: the hub lands on the native CostumePageList frame (asserted above)

  // DISAGREE 4: Persistence seam: cos_c (36 bytes at gd+0x2c) is completely unmodelled in save4.js
  assert.ok(!ROP4_SAVED_LANES.includes('costumeBytes4'),
    'DISAGREE: costume satellite cos_c (36 bytes at gd+0x2c) unmodelled in save4.js (fix means: add costume satellite load/save or lane)');
});

/* ---------------- 6. Phone-Case Blindness ---------------- */

test('phone-case blindness: headless cases test menu entries but never enter CharMenu or exercise Profile/Costume', () => {
  const mobileCases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');

  // BLINDNESS 1: rop4MobileMenu verifies '컬렉션' exists in menu controls, but immediately taps '시작'
  // (the case now lists the whole native MenuFrame zone order, which still contains 컬렉션 right after 시작)
  assert.ok(mobileCases.includes("const NATIVE_MENU = ['시작', '컬렉션', '옵션',"), 'case checks menu contains 컬렉션');
  assert.ok(mobileCases.includes("await tapShellButton(ctx, '시작', 'mobile-menu-start-entry');"), 'case immediately taps 시작, never 컬렉션');

  // BLINDNESS 2: Zero headless cases tap comp 9/12 (Profile) or comp 8 (Costume)
  assert.ok(!mobileCases.includes("'charhub-profile'"), 'no headless test taps profile in charhub');
  assert.ok(!mobileCases.includes("'charhub-costume'"), 'no headless test taps costume in charhub');

  // BLINDNESS 3: Neither ProfileBase nor CostumePageList is ever exercised by headless suite
  assert.ok(!mobileCases.includes('CostumePageList'), 'CostumePageList never exercised headlessly');
  assert.ok(!mobileCases.includes('ProfileBase'), 'ProfileBase never exercised headlessly');
});
