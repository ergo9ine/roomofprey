/** Pack 4 Save frame (2,28) and Help frame (2,25) faithful comparison tests.
 *
 * READ-ONLY audit. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE ([graphics+0x20]/[+0x24] >> 1).
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 * UI scene blob: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-save-help-frames-faithful', 'frames.json'), 'utf8'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* -------------------------------------------------------------------------
 * 1. Frame Creation & Top-Level Dispatch (CreateFrame @0x97f88)
 * ------------------------------------------------------------------------- */

test('save/help frames: CreateFrame @0x97f88 jump tables (PC+8) arm Save (2,28), Help (2,25), QuickSave (2,13)', () => {
  // CreateFrame jump table 1 @0x97fac (base 0x97fb4 = PC+8)
  assert.equal(u32(0x97fa8), 0xe350001e, 'cmp r0,#0x1e @0x97fa8 (frames 0..30)');
  assert.equal(u32(0x97fac), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x97fac (table base 0x97fb4 = PC+8)');

  // Frame 28 (SelSaveSlotFrame): slot 0x98024 -> @0x98340
  assert.equal(branchTarget(0x98024), 0x98340, 'frame 28 slot @0x98024 -> @0x98340');
  assert.equal(branchTarget(0x98354), 0xc8ff0, 'bl #0xc8ff0 @0x98354 -> SelSaveSlotFrame::SelSaveSlotFrame');

  // Frame 25 (Help): slot 0x98018 -> @0x983b8
  assert.equal(branchTarget(0x98018), 0x983b8, 'frame 25 slot @0x98018 -> @0x983b8');
  assert.equal(branchTarget(0x983cc), 0x9f8f8, 'bl #0x9f8f8 @0x983cc -> Help::Help');

  // Frame 13 (QuickSave): slot 0x97fe8 -> @0x98558
  assert.equal(branchTarget(0x97fe8), 0x98558, 'frame 13 slot @0x97fe8 -> @0x98558');
  assert.equal(branchTarget(0x9856c), 0xc62d0, 'bl #0xc62d0 @0x9856c -> QuickSave::QuickSave');

  // CreateFrame jump table 2 @0x98090 (base 0x98098 = PC+8) loads UI scenes
  assert.equal(u32(0x9808c), 0xe356001d, 'cmp r6,#0x1d @0x9808c (scenes 0..29)');
  assert.equal(u32(0x98090), 0x908ff106, 'addls pc,pc,r6,lsl#2 @0x98090 (table base 0x98098 = PC+8)');

  // Frame 28 (0x1c) in table 2 -> slot 0x98108 -> @0x98224 -> LoadScene(14)
  assert.equal(branchTarget(0x98108), 0x98224, 'frame 28 scene slot @0x98108 -> @0x98224');
  assert.equal(u32(0x98228), 0xe3a0100e, 'mov r1,#0xe @0x98228 (Scene 14 = 14_NEW_LOAD)');
  assert.equal(branchTarget(0x98230), 0x4a2d0, 'bl #0x4a2d0 @0x98230 -> LoadScene(14)');

  // Frame 25 (0x19) in table 2 -> slot 0x980fc -> @0x98170 -> LoadScene(21)
  assert.equal(branchTarget(0x980fc), 0x98170, 'frame 25 scene slot @0x980fc -> @0x98170');
  assert.equal(u32(0x98174), 0xe3a01015, 'mov r1,#0x15 @0x98174 (Scene 21 = 21_HELP_CONTACT)');
  assert.equal(branchTarget(0x9817c), 0x4a2d0, 'bl #0x4a2d0 @0x9817c -> LoadScene(21)');
});

/* -------------------------------------------------------------------------
 * 2. Save Frame (2,28): UI Scene 14 (14_NEW_LOAD) & Slot List
 * ------------------------------------------------------------------------- */

test('save frame (2,28): df1882_0 Scene 14 (14_NEW_LOAD) 12 components layout and offsets', () => {
  // Scene 14 offset in blob
  const scOffset = 0x31c1;
  const scNameLen = BLOB.readUInt8(scOffset);
  const scName = BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1');
  assert.equal(scName, '14_NEW_LOAD\0', 'Scene 14 name is 14_NEW_LOAD');
  const compCount = BLOB.readUInt8(scOffset + 1 + scNameLen + 1);
  assert.equal(compCount, 12, 'Scene 14 has 12 components');

  // Verify key components:
  // Comp 3: 04_c_back (0x3212)
  assert.equal(BLOB.subarray(0x3213, 0x3213 + 9).toString('latin1'), '04_c_back');
  // Comp 4: newload_01 (0x322f) - Slot 0
  assert.equal(BLOB.subarray(0x3230, 0x3230 + 10).toString('latin1'), 'newload_01');
  // Comp 5: newload_02 (0x324d) - Slot 1
  assert.equal(BLOB.subarray(0x324e, 0x324e + 10).toString('latin1'), 'newload_02');
  // Comp 6: newload_03 (0x326b) - Slot 2
  assert.equal(BLOB.subarray(0x326c, 0x326c + 10).toString('latin1'), 'newload_03');
  // Comp 7: 00_c_popb (0x3289) - Popup background
  assert.equal(BLOB.subarray(0x328a, 0x328a + 9).toString('latin1'), '00_c_popb');
  // Comp 8: 00_c_popclos (0x329e) - Popup close button
  assert.equal(BLOB.subarray(0x329f, 0x329f + 12).toString('latin1'), '00_c_popclos');
  // Comp 9: btn_ok (0x32be) - Popup OK / Overwrite
  assert.equal(BLOB.subarray(0x32bf, 0x32bf + 6).toString('latin1'), 'btn_ok');
  // Comp 10: btn_no (0x32d8) - Popup Cancel
  assert.equal(BLOB.subarray(0x32d9, 0x32d9 + 6).toString('latin1'), 'btn_no');
  // Comp 11: 00_c_close (0x32f2) - Close button
  assert.equal(BLOB.subarray(0x32f3, 0x32f3 + 10).toString('latin1'), '00_c_close');
});

test('save frame (2,28): 3 slots, slot line reader NL_DrawSlotData @0xb9448, paint & colors', () => {
  // Slot capacity and gating: SelSaveSlotFrame::isSaveAbleSlot @0xc84d8
  assert.equal(u32(0xc84dc), 0xe3510000, 'cmp r1,#0 @0xc84dc (slot 0)');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq #0xc8528 @0xc84e8 (slot 0 free, returns 1)');
  assert.equal(u32(0xc8528), 0xe3a00001, 'mov r0,#1 @0xc8528');
  assert.equal(u32(0xc84ec), 0xe3510002, 'cmp r1,#2 @0xc84ec (slots 1..2)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl #0x91404 @0xc8510 -> CheckBuyItem');

  // Slot line reader: NewLoad::NL_DrawSlotData @0xb9448
  // Reads mapId at [r6+4]
  assert.equal(u32(0xb9604), 0xe1d620d4, 'ldrsb r2,[r6,#4] @0xb9604 (mapId)');
  // Reads playtime u64 at [r6+8]
  assert.equal(u32(0xb963c), 0xe1c6a0d8, 'ldrd sl,fp,[r6,#8] @0xb963c (playtime u64)');
  // Divides playtime by 3,600,000 (0x36ee80) for hours
  assert.equal(u32(0xb9640), 0xe3a029db, 'mov r2,#0x36c000 @0xb9640');
  assert.equal(u32(0xb9644), 0xe2822dba, 'add r2,r2,#0x2e80 @0xb9644 (3,600,000 ms)');
  // Divides remainder by 60,000 (0xea60) for minutes
  assert.equal(u32(0xb9670), 0xe3a02cea, 'mov r2,#0xea00 @0xb9670');
  assert.equal(u32(0xb9678), 0xe2822060, 'add r2,r2,#0x60 @0xb9678 (60,000 ms)');
  // Divides remainder by 1,000 (0x3e8) for seconds
  assert.equal(u32(0xb9724), 0xe3a02ffa, 'mov r2,#0x3e8 @0xb9724 (1,000 ms)');
  // Colon separator (ASCII 0x3a)
  assert.equal(u32(0xb9614), 0xe3a0803a, 'mov r8,#0x3a @0xb9614 (colon :)');
  // Day / Episode at [r6+0x10]
  assert.equal(u32(0xb976c), 0xe1d601d0, 'ldrsb r0,[r6,#0x10] @0xb976c (episode/day)');
  // Empty slot paints string 0x23 ("데이터 없음")
  assert.equal(u32(0xc86e4), 0xe3a00023, 'mov r0,#0x23 @0xc86e4 (empty text ID)');
  assert.equal(branchTarget(0xc86e8), 0x77748, 'bl #0x77748 @0xc86e8 -> GetText(0x23)');

  // PostRender colors and live halves:
  assert.equal(u32(0xc8b9c), 0x00222222, 'literal @0xc8b9c: shadow color 0x00222222');
  assert.equal(u32(0xc8ba0), 0x00cbc4ba, 'literal @0xc8ba0: text color 0x00cbc4ba');
});

test('save frame (2,28): touch dispatch (PC+8), overwrite confirm popup, and QuickSave handoff', () => {
  // Press dispatch jump table @0xc82b4 (base 0xc82bc = PC+8)
  assert.equal(u32(0xc82ac), 0xe2412003, 'sub r2,r1,#3 @0xc82ac (comps 3..11)');
  assert.equal(u32(0xc82b0), 0xe3520008, 'cmp r2,#8 @0xc82b0');
  assert.equal(u32(0xc82b4), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0xc82b4 (table base 0xc82bc = PC+8)');

  // Press arms:
  assert.equal(branchTarget(0xc82bc), 0xc8314, 'comp 3 (back) -> @0xc8314');
  assert.equal(branchTarget(0xc82c0), 0xc82e4, 'comp 4 (slot 0) -> @0xc82e4');
  assert.equal(branchTarget(0xc82c4), 0xc82e4, 'comp 5 (slot 1) -> @0xc82e4');
  assert.equal(branchTarget(0xc82c8), 0xc82e4, 'comp 6 (slot 2) -> @0xc82e4');
  assert.equal(branchTarget(0xc82dc), 0xc82fc, 'comp 11 (close) -> @0xc82fc');

  // Release dispatch @0xc8538:
  // Slot select (comps 4..6):
  assert.equal(branchTarget(0xc85b8), 0xc84d8, 'bl #0xc84d8 @0xc85b8 -> isSaveAbleSlot');
  assert.equal(branchTarget(0xc864c), 0xc8390, 'bl #0xc8390 @0xc864c -> SetWarnPop(true) on occupied slot');
  assert.equal(branchTarget(0xc84a8), 0xc8160, 'b #0xc8160 @0xc84a8 -> DoSaveSlot on empty slot');

  // Popup OK (comp 9): sets [0x9c] = 1 and closes popup -> triggers DoSaveSlot
  assert.equal(u32(0xc8600), 0xe3a03001, 'mov r3,#1 @0xc8600');
  assert.equal(u32(0xc8604), 0xe5c5309c, 'strb r3,[r5,#0x9c] @0xc8604');
  assert.equal(branchTarget(0xc8610), 0xc8390, 'bl #0xc8390 @0xc8610 -> SetWarnPop(false)');
  assert.equal(branchTarget(0xc81f0), 0xc8160, 'bl #0xc8160 @0xc81f0 -> DoSaveSlot called from ClosePop');

  // DoSaveSlot @0xc8160: hands off to Frame 13 (QuickSave) with mode 1
  assert.equal(u32(0xc8168), 0xe3a0c001, 'mov ip,#1 @0xc8168 (mode 1 = Normal Save)');
  assert.equal(u32(0xc8174), 0xe3a00002, 'mov r0,#2 @0xc8174 (verb 2 = CallFrame)');
  assert.equal(u32(0xc8178), 0xe3a0100d, 'mov r1,#0xd @0xc8178 (frame 13 = QuickSave)');
  assert.equal(branchTarget(0xc8180), 0x97bc8, 'b #0x97bc8 @0xc8180 -> ChangeFrame(2,13)');
});

/* -------------------------------------------------------------------------
 * 3. QuickSave Frame (2,13): Busy State & Mode Differences
 * ------------------------------------------------------------------------- */

test('quicksave frame (2,13): ProcessSave @0xc5da8 jump table (PC+8), busy state & modes', () => {
  // QuickSave jump table @0xc5de8 (base 0xc5df0 = PC+8)
  assert.equal(u32(0xc5de4), 0xe3510006, 'cmp r1,#6 @0xc5de4 (cases 0..6)');
  assert.equal(u32(0xc5de8), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0xc5de8 (table base 0xc5df0 = PC+8)');

  // Mode 1 (Normal save from SelSaveSlotFrame): slot 0xc5df4 -> @0xc5ee0
  assert.equal(branchTarget(0xc5df4), 0xc5ee0, 'case 1 slot @0xc5df4 -> @0xc5ee0');
  assert.equal(branchTarget(0xc5f0c), 0x8efc0, 'bl #0x8efc0 @0xc5f0c -> FS_SaveGameData(slot, 1)');

  // Mode 4 (Option/system save): slot 0xc5e00 -> @0xc5e0c
  assert.equal(branchTarget(0xc5e00), 0xc5e0c, 'case 4 slot @0xc5e00 -> @0xc5e0c');
  assert.equal(u32(0xc5e0c), 0xe3a01006, 'mov r1,#6 @0xc5e0c');
  assert.equal(branchTarget(0xc5e1c), 0x8f028, 'bl #0x8f028 @0xc5e1c -> FS_SaveDataType(6)');

  // Busy state machine at [r0+0x80]:
  // State 1 -> State 2 (saving dialog)
  assert.equal(u32(0xc5e70), 0xe3a03002, 'mov r3,#2 @0xc5e70 (state 2 = saving busy)');
  assert.equal(u32(0xc5e74), 0xe5c03080, 'strb r3,[r0,#0x80] @0xc5e74');
  // State 2 -> State 3 (save complete message)
  assert.equal(u32(0xc5e64), 0xe3a03003, 'mov r3,#3 @0xc5e64 (state 3 = save complete)');
  assert.equal(u32(0xc5e68), 0xe5c53080, 'strb r3,[r5,#0x80] @0xc5e68');

  // QuickQuit @0xc59ac: returns to caller via ChangeFrame(3,2) on tap/timeout
  assert.equal(u32(0xc59f4), 0xe3500003, 'cmp r0,#3 @0xc59f4 (state 3 check)');
});

/* -------------------------------------------------------------------------
 * 4. Help Frame (2,25): UI Scene 21 (21_HELP_CONTACT), 17 Pages & Content
 * ------------------------------------------------------------------------- */

test('help frame (2,25): df1882_0 Scene 21 (21_HELP_CONTACT) 17 components layout and offsets', () => {
  // Scene 21 offset in blob
  const scOffset = 0x4696;
  const scNameLen = BLOB.readUInt8(scOffset);
  const scName = BLOB.subarray(scOffset + 1, scOffset + 1 + scNameLen).toString('latin1');
  assert.equal(scName, '21_HELP_CONTACT\0', 'Scene 21 name is 21_HELP_CONTACT');
  const compCount = BLOB.readUInt8(scOffset + 1 + scNameLen + 1);
  assert.equal(compCount, 17, 'Scene 21 has 17 components');

  // Verify key components:
  // Comp 3: 04_c_back (0x46eb)
  assert.equal(BLOB.subarray(0x46ec, 0x46ec + 9).toString('latin1'), '04_c_back');
  // Comp 4: listbg (0x4708)
  assert.equal(BLOB.subarray(0x4709, 0x4709 + 6).toString('latin1'), 'listbg');
  // Comp 5: btn_next (0x471a) - Next page
  assert.equal(BLOB.subarray(0x471b, 0x471b + 8).toString('latin1'), 'btn_next');
  // Comp 6: btn_pre (0x4736) - Prev page
  assert.equal(BLOB.subarray(0x4737, 0x4737 + 7).toString('latin1'), 'btn_pre');
  // Comp 7: 04_c_tnextp (0x4751) - Next tab group
  assert.equal(BLOB.subarray(0x4752, 0x4752 + 11).toString('latin1'), '04_c_tnextp');
  // Comp 8: 04_c_tprep (0x4770) - Prev tab group
  assert.equal(BLOB.subarray(0x4771, 0x4771 + 10).toString('latin1'), '04_c_tprep');
  // Comps 9..13: list01..list05 (0x478e..0x47f6) - 5 tabs
  assert.equal(BLOB.subarray(0x478f, 0x478f + 6).toString('latin1'), 'list01');
  assert.equal(BLOB.subarray(0x47a9, 0x47a9 + 6).toString('latin1'), 'list02');
  assert.equal(BLOB.subarray(0x47c3, 0x47c3 + 6).toString('latin1'), 'list03');
  assert.equal(BLOB.subarray(0x47dd, 0x47dd + 6).toString('latin1'), 'list04');
  assert.equal(BLOB.subarray(0x47f7, 0x47f7 + 6).toString('latin1'), 'list05');
  // Comp 14: 00_c_close (0x4810) - Close button
  assert.equal(BLOB.subarray(0x4811, 0x4811 + 10).toString('latin1'), '00_c_close');
});

test('help frame (2,25): 17 pages, df2131_0 illustrations, text bank sources, paint & touch (PC+8)', () => {
  // Page count: 17 pages (0x11) initialized at [this+0x8a] in Help::Init @0x9f700
  assert.equal(u32(0x9f728), 0xe3a03011, 'mov r3,#0x11 @0x9f728 (17 pages)');
  assert.equal(u32(0x9f734), 0xe1c438ba, 'strh r3,[r4,#0x8a] @0x9f734');
  // 5 tabs per page:
  assert.equal(u32(0x9f72c), 0xe3a02005, 'mov r2,#5 @0x9f72c (5 tabs per page)');

  // Illustration image container: df2131_0 (0x853 = 2131)
  assert.equal(u32(0x9f81c), 0xe3a01e85, 'mov r1,#0x850 @0x9f81c');
  assert.equal(u32(0x9f824), 0xe2811003, 'add r1,r1,#3 @0x9f824 (2131 = 0x853 = df2131_0)');
  assert.equal(branchTarget(0x9f828), 0x9ea64, 'bl #0x9ea64 @0x9f828 -> loads df2131_0 container');

  // Text bank sources:
  // Title string = curSel + 0x6a (strings 106..122)
  assert.equal(u32(0x9f2c0), 0xe280006a, 'add r0,r0,#0x6a @0x9f2c0 (header text base 0x6a)');
  assert.equal(branchTarget(0x9f2c4), 0x77748, 'bl #0x77748 @0x9f2c4 -> GetText(0x6a+page)');
  // Body string = curSel + 0x7c (strings 124..140)
  assert.equal(u32(0x9f368), 0xe280007c, 'add r0,r0,#0x7c @0x9f368 (body text base 0x7c)');
  assert.equal(branchTarget(0x9f36c), 0x77748, 'bl #0x77748 @0x9f36c -> GetText(0x7c+page)');

  // Page indicator: formatted as (page+1)/17 with '/' (ASCII 0x2f)
  assert.equal(u32(0x9f434), 0xe3a0e02f, 'mov lr,#0x2f @0x9f434 (slash /)');
  assert.equal(branchTarget(0x9f4cc), 0x7d9e4, 'bl #0x7d9e4 @0x9f4cc -> draw page indicator');

  // PostRender colors and live halves:
  assert.equal(u32(0x9f5e4), 0x00645a4e, 'literal @0x9f5e4: header color 0x00645a4e');
  assert.equal(u32(0x9f5e8), 0x00222222, 'literal @0x9f5e8: shadow color 0x00222222');
  assert.equal(u32(0x9f5ec), 0x00948b7f, 'literal @0x9f5ec: text color 0x00948b7f');
  assert.equal(u32(0x9f5f0), 0xffff5838, 'literal @0x9f5f0: highlight color 0xffff5838');

  // Touch release table @0x9ee50 (base 0x9ee58 = PC+8):
  assert.equal(u32(0x9ee3c), 0xe2413003, 'sub r3,r1,#3 @0x9ee3c (comps 3..14)');
  assert.equal(u32(0x9ee4c), 0xe353000b, 'cmp r3,#0xb @0x9ee4c');
  assert.equal(u32(0x9ee50), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x9ee50 (table base 0x9ee58 = PC+8)');

  // Touch arms:
  assert.equal(branchTarget(0x9ee58), 0x9ef3c, 'comp 3 (back) -> @0x9ef3c');
  assert.equal(branchTarget(0x9ee60), 0x9ef8c, 'comp 5 (next page) -> @0x9ef8c (SFX 1622)');
  assert.equal(branchTarget(0x9ee64), 0x9ef8c, 'comp 6 (prev page) -> @0x9ef8c (SFX 1622)');
  assert.equal(branchTarget(0x9ee68), 0x9efc4, 'comp 7 (next tab group) -> @0x9efc4');
  assert.equal(branchTarget(0x9ee6c), 0x9f00c, 'comp 8 (prev tab group) -> @0x9f00c');
  assert.equal(branchTarget(0x9ee70), 0x9ee8c, 'comp 9 (tab 0) -> @0x9ee8c (SFX 1618)');
  assert.equal(branchTarget(0x9ee84), 0x9ef3c, 'comp 14 (close) -> @0x9ef3c');
});

/* -------------------------------------------------------------------------
 * 5. Port Comparison & Defects (GREEN with "fix means" lines)
 * ------------------------------------------------------------------------- */

test('port comparison: FIXED by the system-menu build — Save (2,28) and Help (2,25) exist (move-back-means inline)', () => {
  // Defect 1 FIXED (save frame): SelSaveSlotFrame (2,28) renders in
  // src/render/rop4/savemenu.js (Scene 14 14_NEW_LOAD 12 comps re-walked from
  // df1882_0, 3-slot list, NL_DrawSlotData line: Table 10 title by saveByte4
  // + HH:MM:SS math + GetText(0x23) empty, overwrite popup comps 7..10 with
  // the t_ko 0x1f/0x20 예/아니오 labels, DoSaveSlot -> QuickSave (2,13)
  // handoff), touched in src/ui/rop4/savemenu.js, proven by
  // tests/rop4-save-slots.test.js. Move BACK means: deleting both files
  // re-creates the "no in-game save screen" defect.
  const renderDir = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4'));
  const uiDir = fs.readdirSync(path.join(ROOT, 'src', 'ui', 'rop4'));
  assert.equal(renderDir.includes('savemenu.js'), true, 'save renderer exists');
  assert.equal(uiDir.includes('savemenu.js'), true, 'save UI exists');

  // Defect 2 FIXED (help frame): Help (2,25) renders in
  // src/render/rop4/help.js (Scene 21 21_HELP_CONTACT 17 comps, 17 pages
  // @0x9f728, five tabs per view @0x9f72c, headers/bodies GetText(0x6a+p)/
  // GetText(0x7c+p) served from the STAGED t_ko bank, the staged df2131_0
  // illustration on the (W>>1)-93,(H>>1)-27 anchor), touched in
  // src/ui/rop4/help.js, proven by tests/rop4-help-wired.test.js. The title
  // Help row placeholder stays the host's until the app DIFF lands (§6).
  // Move BACK means: deleting both files re-creates the "no Help anywhere".
  assert.equal(renderDir.includes('help.js'), true, 'help renderer exists');
  assert.equal(uiDir.includes('help.js'), true, 'help UI exists');

  // Defect 3 FIXED (slot trio): save4.js moved to roomofprey4.save.slot<N>
  // (N=0..2, isSaveAbleSlot @0xc84d8) with the legacy roomofprey4.save.run
  // key migrated as slot 0 (legacy fallback read + move-on-write; the title
  // Continue keeps working on slot 0). The run API is the slot-0 view.
  // Move BACK means: re-collapsing the trio onto one key re-creates "every
  // slot continues the same run".
  assert.equal(FIXTURE.saveFrame.slots.count, 3, 'native has 3 slots');

  // Defect 4 FIXED: state-3 comp 12 opens State 4 (system-menu build;
  // ingame-menu-faithful test 7 carries the move-back line).
  // Defect 5: the headless save cases are sibling-owned; the three-slot
  // coverage ships as tests/rop4-save-slots.test.js and the case expectation
  // update (checkpoint@roomofprey4.save.slot0 + a slot-UI case) as the
  // system-menu-build.md §8 headless DIFF.
});
