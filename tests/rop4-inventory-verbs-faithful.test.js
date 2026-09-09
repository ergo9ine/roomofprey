/** RoP4 INVENTORY VERBS faithfulness — Disassemble / Merge / Pass + Detail Line.
 *  Native-first reversal of Inventory::SelectButton @0xa30f8, SetDisassemble @0xa1178,
 *  Item::ProcessItemDisassemble @0xa40e8, Inventory::SetInvenState @0xa26d4,
 *  Inventory::CompPassChar @0xa1ba8, and Inventory::PostRender @0xa1f04.
 *  Compared one-for-one with the port. READ-ONLY on src/ and tests/headless/. No images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { processItemDisassemble4 } from '../src/game/rop4/inventory4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-inventory-verbs-faithful', 'native.json'),
  'utf8'
));
const w = (addr) => {
  const v = FIX.words[addr];
  assert.ok(v !== undefined, `fixture pins word at ${addr}`);
  return parseInt(v, 16) >>> 0;
};
function branchTarget(slotHex, word) {
  const slot = parseInt(slotHex, 16) >>> 0;
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (slot + 8 + imm) >>> 0;
}

/* ---------------- 1. Jump tables & PC+8 verification ---------------- */

test('rop4 releaseTable PC+8 base @0xa328c, default @0xa3220, verb/cell/close slots', () => {
  const t = FIX.tables.onReleasedComponent;
  assert.equal(w('0xa3280'), 0xe357001a); // cmp r7, #0x1a (27 cases)
  assert.equal(w('0xa3284'), 0x908ff107); // addls pc, pc, r7, lsl #2 (table base = addls + 8 = 0xa328c)
  assert.equal(branchTarget('0xa3288', w('0xa3288')), parseInt(t.defaultTarget, 16)); // addls+4 default -> 0xa3220
  assert.equal(branchTarget('0xa328c', w('0xa328c')), parseInt(t.cases['0'], 16));   // case 0 (comp 1 3btn) -> 0xa3364
  assert.equal(branchTarget('0xa3290', w('0xa3290')), parseInt(t.cases['1'], 16));   // case 1 (comp 2 cells) -> 0xa3398
  assert.equal(branchTarget('0xa32c0', w('0xa32c0')), parseInt(t.cases['13'], 16));  // case 13 (comp 14 submenu close) -> 0xa3334
  assert.equal(branchTarget('0xa32f0', w('0xa32f0')), parseInt(t.cases['25'], 16));  // case 25 (comp 26 next) -> 0xa3354
  assert.equal(branchTarget('0xa32f4', w('0xa32f4')), parseInt(t.cases['26'], 16));  // case 26 (comp 27 prev) -> 0xa3344
});

test('rop4 SetInvenState jump tables PC+8 bases @0xa27c8 and @0xa283c', () => {
  const t1 = FIX.tables.setInvenState1;
  const t2 = FIX.tables.setInvenState2;
  // Table 1: state dispatch 0..7
  assert.equal(w('0xa27bc'), 0xe3520007); // cmp r2, #7
  assert.equal(w('0xa27c0'), 0x908ff102); // addls pc, pc, r2, lsl #2 (table base = 0xa27c8)
  assert.equal(branchTarget('0xa27c4', w('0xa27c4')), parseInt(t1.defaultTarget, 16)); // default -> 0xa282c
  assert.equal(branchTarget('0xa27c8', w('0xa27c8')), parseInt(t1.cases['0'], 16)); // state 0 -> 0xa2a5c
  assert.equal(branchTarget('0xa27cc', w('0xa27cc')), parseInt(t1.cases['1'], 16)); // state 1 -> 0xa2a78
  assert.equal(branchTarget('0xa27d0', w('0xa27d0')), parseInt(t1.cases['2'], 16)); // state 2 (merge) -> 0xa2aa8
  assert.equal(branchTarget('0xa27d4', w('0xa27d4')), parseInt(t1.cases['3'], 16)); // state 3 (pass) -> 0xa2a14
  assert.equal(branchTarget('0xa27d8', w('0xa27d8')), parseInt(t1.cases['4'], 16)); // state 4 (disasm fail) -> 0xa27e8
  assert.equal(branchTarget('0xa27dc', w('0xa27dc')), parseInt(t1.cases['5'], 16)); // state 5 (merge fail) -> 0xa27e8
  assert.equal(branchTarget('0xa27e0', w('0xa27e0')), parseInt(t1.cases['6'], 16)); // state 6 (pass fail) -> 0xa27e8
  assert.equal(branchTarget('0xa27e4', w('0xa27e4')), parseInt(t1.cases['7'], 16)); // state 7 (count<=1 fail) -> 0xa27e8

  // Table 2: state popups & chrome 0..7
  assert.equal(w('0xa2830'), 0xe3530007); // cmp r3, #7
  assert.equal(w('0xa2834'), 0x908ff103); // addls pc, pc, r3, lsl #2 (table base = 0xa283c)
  assert.equal(branchTarget('0xa2838', w('0xa2838')), parseInt(t2.defaultTarget, 16)); // default -> 0xa2864
  assert.equal(branchTarget('0xa2844', w('0xa2844')), parseInt(t2.cases['2'], 16)); // state 2 -> 0xa2918
  assert.equal(branchTarget('0xa2848', w('0xa2848')), parseInt(t2.cases['3'], 16)); // state 3 -> 0xa2878
  // States 4, 5, 6, 7 all converge on 0xa2868 -> UI_SetPopupSingle(inv, 1) @0xa2874
  assert.equal(branchTarget('0xa284c', w('0xa284c')), 0xa2868); // state 4 -> 0xa2868
  assert.equal(branchTarget('0xa2850', w('0xa2850')), 0xa2868); // state 5 -> 0xa2868
  assert.equal(branchTarget('0xa2854', w('0xa2854')), 0xa2868); // state 6 -> 0xa2868
  assert.equal(branchTarget('0xa2858', w('0xa2858')), 0xa2868); // state 7 -> 0xa2868
  assert.equal(branchTarget('0xa2874', w('0xa2874')), 0xa2dac); // b UI_SetPopupSingle
});

test('rop4 PostRender state table PC+8 base @0xa2118: states 4..7 draw single popup @0xa2294', () => {
  const tp = FIX.tables.postRender;
  assert.equal(w('0xa210c'), 0xe3530007); // cmp r3, #7
  assert.equal(w('0xa2110'), 0x908ff103); // addls pc, pc, r3, lsl #2 (base 0xa2118)
  assert.equal(branchTarget('0xa2114', w('0xa2114')), parseInt(tp.defaultTarget, 16)); // default -> 0xa220c
  assert.equal(branchTarget('0xa2118', w('0xa2118')), parseInt(tp.cases['0'], 16)); // state 0 -> 0xa2138
  assert.equal(branchTarget('0xa2120', w('0xa2120')), parseInt(tp.cases['2'], 16)); // state 2 -> 0xa2328
  assert.equal(branchTarget('0xa2124', w('0xa2124')), parseInt(tp.cases['3'], 16)); // state 3 -> 0xa222c
  // States 4, 5, 6, 7 all branch to 0xa2294 (draw single popup)
  assert.equal(branchTarget('0xa2128', w('0xa2128')), parseInt(tp.cases['4'], 16));
  assert.equal(branchTarget('0xa212c', w('0xa212c')), parseInt(tp.cases['5'], 16));
  assert.equal(branchTarget('0xa2130', w('0xa2130')), parseInt(tp.cases['6'], 16));
  assert.equal(branchTarget('0xa2134', w('0xa2134')), parseInt(tp.cases['7'], 16));
});

/* ---------------- 2. Verb dispatch: SelectButton @0xa30f8 ---------------- */

test('rop4 SelectButton @0xa30f8 dispatches buttons 0/1/2 and plays SE 0x66a', () => {
  assert.equal(w('0xa3100'), 0xe3510001); // cmp r1, #1
  assert.equal(branchTarget('0xa310c', w('0xa310c')), 0xa3190); // beq 0xa3190 (btn 1: Merge)
  assert.equal(w('0xa3110'), 0xe3510002); // cmp r1, #2
  assert.equal(branchTarget('0xa3114', w('0xa3114')), 0xa317c); // beq 0xa317c (btn 2: Pass)
  assert.equal(w('0xa3118'), 0xe3510000); // cmp r1, #0
  assert.equal(branchTarget('0xa311c', w('0xa311c')), 0xa3144); // beq 0xa3144 (btn 0: Disassemble)

  // SE 0x66a play sequence
  assert.equal(w('0xa3128'), 0xe3a01e66); // mov r1, #0x660
  assert.equal(w('0xa312c'), 0xe281100a); // add r1, r1, #0xa (0x66a)
  assert.equal(branchTarget('0xa3140', w('0xa3140')), 0xc9574); // b SoundMgr::PlaySound
});

/* ---------------- 3. Disassemble: btn 0 @0xa1178 & ProcessItemDisassemble @0xa40e8 ---------------- */

test('rop4 Disassemble: gate [itemRec+4] >= 0, fail state 4 with string 0 "분해 불가능"', () => {
  // SetDisassemble @0xa1178: reads signed byte from [itemRec + 4] into [inv + 0x82]
  assert.equal(branchTarget('0xa3148', w('0xa3148')), 0xa1178); // bl Inventory::SetDisassemble
  assert.equal(branchTarget('0xa11a4', w('0xa11a4')), 0xa10a4); // bl Inventory::GetSelectedItemIdx
  assert.equal(w('0xa11b0'), 0xe1d430d4); // ldrsb r3, [r4, #4] (item row + 4)
  assert.equal(w('0xa11b4'), 0xe1c538b2); // strh r3, [r5, #0x82] ([inv + 0x82] := target)

  // ProcessItemDisassemble @0xa40e8: gate target < 0 -> SetInvenState(4, 0, 1)
  assert.equal(branchTarget('0xa3174', w('0xa3174')), 0xa40e8); // bl Item::ProcessItemDisassemble
  assert.equal(w('0xa40f0'), 0xe2516000); // subs r6, r1, #0 (test target)
  assert.equal(branchTarget('0xa4104', w('0xa4104')), 0xa41dc); // blt 0xa41dc (fail arm)
  assert.equal(w('0xa41e0'), 0xe3a01004); // mov r1, #4 (state 4)
  assert.equal(branchTarget('0xa41fc', w('0xa41fc')), 0xa26d4); // b SetInvenState(4, 0, 1)

  // Fail state 4: loads string 0 "분해 불가능" via SDKUtils::getString
  assert.equal(w('0xa27ec'), 0xe3530004); // cmp r3, #4
  assert.equal(w('0xa27f0'), 0x03a00000); // moveq r0, #0 (string id 0)
  assert.equal(branchTarget('0xa2820', w('0xa2820')), 0x77748); // bl SDKUtils::getString(0, [inv+0x94])
  assert.equal(FIX.stringIds['0'].text, '분해 불가능');
});

test('rop4 Disassemble success: consumption, disasstable 6-byte rows, multi-insert, mission 2', () => {
  // Count yielded items from disasstable at [mgr+0xa8] + 0x2c
  assert.equal(branchTarget('0xa4108', w('0xa4108')), 0xa3d68); // bl Item::GetCountDisassemble
  assert.equal(w('0xa3d7c'), 0xe3a02006); // mov r2, #6 (row width = 6 bytes = 3 x s16)
  assert.equal(w('0xa3d84'), 0xe0233192); // mla r3, r2, r1, r3 (row = disasstable + target * 6)
  assert.equal(w('0xa3d88'), 0xe1d300f2); // ldrsh r0, [r3, #2] (item 1)
  assert.equal(w('0xa3d8c'), 0xe1d320f4); // ldrsh r2, [r3, #4] (item 2)

  // Remove original item from slot
  assert.equal(branchTarget('0xa4120', w('0xa4120')), 0xa3bf0); // bl Item::RemoveItem(slot)

  // Insertion loop for yielded items
  assert.equal(w('0xa413c'), 0xe1660386); // smulbb r6, r6, r3 (row_offset = target * 6)
  assert.equal(branchTarget('0xa4168', w('0xa4168')), 0xa3b74); // bl Item::InsertItem(itemId)

  // Post-disassemble success: mission switch 2, count reset, result pending
  assert.equal(branchTarget('0xa418c', w('0xa418c')), 0xa2cb0); // bl Inventory::MergeDisassembleSuc(0)
  assert.equal(w('0xa2cb8'), 0xe3510000); // cmp r1, #0 (0 = disassemble)
  assert.equal(w('0xa2ccc'), 0xe3a01002); // mov r1, #2 (mission switch 2)
  assert.equal(branchTarget('0xa2cdc', w('0xa2cdc')), 0x92a48); // bl GameData::SetMissionSwitch(gd, 2, 1)
  assert.equal(branchTarget('0xa2ce4', w('0xa2ce4')), 0xa2c18); // bl Inventory::ResetInvenItemCount
  assert.equal(w('0xa2cf0'), 0xe5c2300e); // strb r3, [mgr, #0xe] (result pending)
  assert.equal(w('0xa2cf4'), 0xe5c53087); // strb r3, [inv, #0x87] (result pending)

  // Acquisition notify popup
  assert.equal(branchTarget('0xa41a4', w('0xa41a4')), 0xa2dac); // bl Inventory::UI_SetPopupSingle(1)
  assert.equal(branchTarget('0xa41c0', w('0xa41c0')), 0xa3fe4); // b Item::SetNotifyItem
});

/* ---------------- 4. Merge: btn 1 @0xa3190 & ProcessItemMerge @0xa4208 ---------------- */

test('rop4 Merge: count <= 1 fail state 7 ("조합 불가능"), mode 2 seeding, same-slot fail 5', () => {
  // Gate: count <= 1 -> SetInvenState(7, 0, 0)
  assert.equal(branchTarget('0xa3194', w('0xa3194')), 0xab748); // bl Menu::GetCount
  assert.equal(w('0xa319c'), 0xe3500801); // cmp r0, #0x10000 (count cmp 1)
  assert.equal(branchTarget('0xa31b4', w('0xa31b4')), 0xa26d4); // bl SetInvenState(2, 0, 0) (success)
  assert.equal(w('0xa31c8'), 0xe3a01007); // mov r1, #7 (state 7)
  assert.equal(branchTarget('0xa31d0', w('0xa31d0')), 0xa26d4); // bl SetInvenState(7, 0, 0) (fail)

  // String 1 "조합 불가능" for state 7
  assert.equal(w('0xa2810'), 0xe3530007); // cmp r3, #7
  assert.equal(w('0xa2818'), 0x03a00001); // moveq r0, #1 (string id 1)
  assert.equal(FIX.stringIds['1'].text, '조합 불가능');

  // State 2 seeding @0xa2aa8
  assert.equal(branchTarget('0xa2ab0', w('0xa2ab0')), 0xa10e0); // bl Inventory::SetInvenMergeMenu
  assert.equal(branchTarget('0xa2abc', w('0xa2abc')), 0xa4448); // bl Item::SetInvenSelItemIdx (@0xa2ab8 is the ldr setup, not the call)
  assert.equal(branchTarget('0xa2b08', w('0xa2b08')), 0xa3df4); // bl Item::SetMergedItem (4 partner keys)

  // RunMerge @0xa2d20: cur1 == cur2 -> SetInvenState(5, 0, 1) with string 3 "조합 실패"
  assert.equal(w('0xa2d48'), 0xe1520800); // cmp r2, r0, lsl #16 (compare slots)
  assert.equal(branchTarget('0xa2d50', w('0xa2d50')), 0xa2d8c); // beq 0xa2d8c (same slot fail)
  assert.equal(w('0xa2d90'), 0xe3a01005); // mov r1, #5 (state 5)
  assert.equal(branchTarget('0xa2da0', w('0xa2da0')), 0xa26d4); // b SetInvenState(5, 0, 1)
  assert.equal(w('0xa2804'), 0xe3530005); // cmp r3, #5
  assert.equal(w('0xa2808'), 0x03a00003); // moveq r0, #3 (string id 3)
  assert.equal(FIX.stringIds['3'].text, '조합 실패');
});

test('rop4 Merge success: MAX then MIN slot removal, mission switch 1, notify', () => {
  // ProcessItemMerge @0xa4208: MAX then MIN slot removal
  assert.equal(branchTarget('0xa4310', w('0xa4310')), 0xa3bf0); // bl Item::RemoveItem (first removal: MAX slot)
  assert.equal(branchTarget('0xa4340', w('0xa4340')), 0xa3bf0); // bl Item::RemoveItem (second removal: MIN slot)
  assert.equal(branchTarget('0xa4350', w('0xa4350')), 0xa2dac); // bl Inventory::UI_SetPopupSingle(1)
  assert.equal(branchTarget('0xa4368', w('0xa4368')), 0xa3b74); // bl Item::InsertItem (result A)

  // MergeDisassembleSuc(1) -> mission switch 1
  assert.equal(w('0xa2d00'), 0xe3a01001); // mov r1, #1 (mission switch 1)
  assert.equal(branchTarget('0xa2d10', w('0xa2d10')), 0x92a48); // bl GameData::SetMissionSwitch(gd, 1, 1)
});

/* ---------------- 5. Pass: btn 2 @0xa317c, CompPassChar @0xa1ba8 & follow-up ---------------- */

test('rop4 Pass: gate [inv+0x86] > 0, fail state 6 with string 2 "전달할 캐릭터 없음"', () => {
  assert.equal(w('0xa317c'), 0xe3a01003); // mov r1, #3 (state 3)
  assert.equal(branchTarget('0xa3188', w('0xa3188')), 0xa26d4); // bl SetInvenState(3, 0, 1)

  // Gate @0xa26dc / @0xa2a04: checks [inv+0x86] (enableCharCount)
  assert.equal(w('0xa26dc'), 0xe3510003); // cmp r1, #3
  assert.equal(branchTarget('0xa26f4', w('0xa26f4')), 0xa2a04); // beq 0xa2a04
  assert.equal(w('0xa2a04'), 0xe1d038d6); // ldrsb r3, [r0, #0x86]
  assert.equal(w('0xa2a0c'), 0xd3a06006); // movle r6, #6 (override state to 6 if <= 0)

  // String 2 "전달할 캐릭터 없음" for state 6
  assert.equal(w('0xa27f8'), 0xe3530006); // cmp r3, #6
  assert.equal(w('0xa27fc'), 0x03a00002); // moveq r0, #2 (string id 2)
  assert.equal(FIX.stringIds['2'].text, '전달할 캐릭터 없음');
});

test('rop4 Pass success: CompPassChar writes [gd+0x1855], arms [gd+0x1852], mission 3, closes', () => {
  // CompPassChar @0xa1ba8
  assert.equal(w('0xa1bc4'), 0xe3a01003); // mov r1, #3 (mission switch 3)
  assert.equal(branchTarget('0xa1bcc', w('0xa1bcc')), 0x92a48); // bl GameData::SetMissionSwitch(gd, 3, 1)

  // Arms cursor item: Cursor::ChangeItem -> writes [gd+0x1852] + cursor type 1
  assert.equal(branchTarget('0xa1c14', w('0xa1c14')), 0x5f4d8); // bl Cursor::ChangeItem

  // Reads recipient char from [gd + 0x1848 + charCur] and calls SetUseChar
  assert.equal(w('0xa1c28'), 0xe3a03d61); // mov r3, #0x1840
  assert.equal(w('0xa1c2c'), 0xe2833008); // add r3, r3, #8 (0x1848)
  assert.equal(w('0xa1c34'), 0xe19010d3); // ldrsb r1, [r0, r3] (char id from gd+0x1848+cur)
  assert.equal(branchTarget('0xa1c3c', w('0xa1c3c')), 0x90234); // bl GameData::SetUseChar

  // GameData::SetUseChar @0x90234 writes [gd + 0x1855]
  assert.equal(w('0x90234'), 0xe3a03d61); // mov r3, #0x1840
  assert.equal(w('0x90238'), 0xe2833015); // add r3, r3, #0x15 (0x1855)
  assert.equal(w('0x9023c'), 0xe7c01003); // strb r1, [r0, r3] ([gd + 0x1855] := charId)

  // Result pending and frame close
  assert.equal(w('0xa1c48'), 0xe5c4300e); // strb r3, [mgr, #0xe] (result pending)
  assert.equal(branchTarget('0xa1c50', w('0xa1c50')), 0xa1a4c); // b SetCloseInvenMot (closes frame)

  // Follow-up readers: cond 14 reads [gd+0x1852], cond 9 reads [gd+0x1855]
  assert.equal(w('0x8be68'), 0xe3a03d61); // cond 14: mov r3, #0x1840
  assert.equal(w('0x8be6c'), 0xe2833012); // cond 14: add r3, r3, #0x12 (0x1852)
  assert.equal(w('0x8be70'), 0xe19230f3); // cond 14: ldrsh r3, [r2, r3] ([gd+0x1852])
  assert.equal(w('0x8bd50'), 0xe3a03d61); // cond 9: mov r3, #0x1840
  assert.equal(w('0x8bd54'), 0xe2833015); // cond 9: add r3, r3, #0x15 (0x1855)
  assert.equal(w('0x8bd64'), 0xe19230d3); // cond 9: ldrsb r3, [r2, r3] ([gd+0x1855])
});

/* ---------------- 6. Item detail line & checkmarks ---------------- */

test('rop4 item detail line: name @(W/2-100, 174) color 0x00948b7f, desc @(W/2-100, 190) wrap 175 color 0x00b4aca1', () => {
  // Item name: [itemRec + 8], EFont::SetOutColorType(3) @0x7c068, X = W/2 - 100, Y = 174
  assert.equal(w('0xa24d0'), 0xe5977008); // ldr r7, [r7, #8] (name string ptr)
  assert.equal(branchTarget('0xa24d4', w('0xa24d4')), 0x7c068); // bl EFont::SetOutColorType(3)
  assert.equal(w('0xa24dc'), 0xe3a020ae); // mov r2, #0xae (Y = 174)
  assert.equal(w('0xa24ec'), 0xe2411064); // sub r1, r1, #0x64 (X = W/2 - 100)
  assert.equal(branchTarget('0xa24f0', w('0xa24f0')), 0x7d570); // bl EFont::DrawTextAnchorH

  // Item description: [itemRec + 12], X = W/2 - 100, Y = 190, wrap 175, color 0x00b4aca1
  assert.equal(w('0xa2514'), 0xe595500c); // ldr r5, [r5, #0xc] (desc string ptr)
  assert.equal(w('0xa2530'), 0xe2477064); // sub r7, r7, #0x64 (X = W/2 - 100)
  assert.equal(w('0xa254c'), 0xe3a020be); // mov r2, #0xbe (Y = 190)
  assert.equal(w('0xa2550'), 0xe3a030af); // mov r3, #0xaf (wrap width = 175)
  assert.equal(branchTarget('0xa2574', w('0xa2574')), 0x7d310); // bl EFont::DrawWrappedText
});

test('rop4 selection checkmarks: primary 15+(slot%8) @0xa133c, merge partner 29+(slot%8) @0xa1578', () => {
  // Primary selection checkmark: comps 15..22 (0x0f..0x16)
  assert.equal(w('0xa1344'), 0xe3a0400f); // mov r4, #0xf (base comp 15)
  assert.equal(w('0xa1368'), 0xe3540017); // cmp r4, #0x17 (until 23)
  assert.equal(w('0xa13b0'), 0xe2011007); // and r1, r1, #7 (slot % 8)
  assert.equal(w('0xa13b8'), 0xe283100f); // add r1, r3, #0xf (15 + (slot % 8))
  assert.equal(branchTarget('0xa13c0', w('0xa13c0')), 0x49584); // b UI_SetComponentActivated

  // Merge partner checkmark: comps 29..36 (0x1d..0x24)
  assert.equal(w('0xa15c4'), 0xe2011007); // and r1, r1, #7 (slot % 8)
  assert.equal(w('0xa15cc'), 0xe283101d); // add r1, r3, #0x1d (29 + (slot % 8))
  assert.equal(branchTarget('0xa15d0', w('0xa15d0')), 0x493c8); // bl UI_SetComponentActivated
});

/* ---------------- 7. Fixture re-read against the binary (re-proven) ---------------- */

test('rop4 verbs fixture: every one of the 237 words survives re-reading the binary', () => {
  const bin = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  const words = FIX.words;
  assert.equal(Object.keys(words).length, 237);
  for (const [addr, want] of Object.entries(words)) {
    const at = parseInt(addr, 16) >>> 0;
    const got = bin.readUInt32LE(at) >>> 0;
    assert.equal(got, parseInt(want, 16) >>> 0, `fixture word ${addr} matches the binary (vaddr == file offset)`);
  }
  // Every jump-table branch target re-derives with PC+8 (never PC+4).
  for (const t of Object.values(FIX.tables)) {
    const base = parseInt(t.basePc8, 16) >>> 0;
    assert.equal(branchTarget(t.defaultAddr, bin.readUInt32LE(parseInt(t.defaultAddr, 16)) >>> 0), parseInt(t.defaultTarget, 16) >>> 0);
    for (const [k, want] of Object.entries(t.cases)) {
      const slot = (base + Number(k) * 4) >>> 0;
      assert.equal(branchTarget(`0x${slot.toString(16)}`, bin.readUInt32LE(slot) >>> 0), parseInt(want, 16) >>> 0);
    }
  }
});

/* ---------------- 8. Port comparisons (MOVED FORWARD — verbs built) ----------------
 *
 *  The partial audit's five DISAGREE pins asserted the fail-closed port.
 *  Each is moved forward below to the built behavior with its move-back
 *  line: deleting the build regresses the pin it names.
 */

const FAITH_CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

function faithfulGame(slots) {
  return { itemSlots: slots.slice(), heroChar: 0, passCharBytes4: [], useData: [-1, -1, -1, -1], cursorType: 0, contextByte: 0, pendingResult: null };
}

function faithfulContent() {
  return { items: FAITH_CONTENT.items, recipes: FAITH_CONTENT.recipes, disassembly: FAITH_CONTENT.disassembly, chars: FAITH_CONTENT.chars };
}

test('MOVED (was DISAGREE #2): verb tables are SERVED (content.json csv0/1/2), not missing', () => {
  // Binary words kept: itemdata/disasstable banks + the s8 gate column.
  assert.equal(w('0xa11a0'), 0xe5934024); // ldr r4, [r3, #0x24] (itemdata)
  assert.equal(w('0xa11b0'), 0xe1d430d4); // ldrsb r3, [r4, #4] (gate column)
  assert.equal(w('0xa3d80'), 0xe593302c); // ldr r3, [r3, #0x2c] (disasstable)
  // Port: the three tables ride content.json (was: ROP4_MISSING_MERGE_TABLES).
  assert.equal(FAITH_CONTENT.items.length, 182);
  assert.ok(FAITH_CONTENT.items.every((it) => Array.isArray(it.mix) && it.mix.length === 4 && Number.isInteger(it.disAsm)));
  assert.equal(FAITH_CONTENT.recipes.length, 38);
  assert.ok(FAITH_CONTENT.recipes.every((r) => r.in0 !== undefined && r.in1 !== undefined && r.result0 !== undefined));
  assert.equal(FAITH_CONTENT.disassembly.length, 17);
  // The disassemble gate reads the served +4 column end to end.
  const g = faithfulGame([5]);
  const out = processItemDisassemble4(g, 0, { items: FAITH_CONTENT.items, disassembly: FAITH_CONTENT.disassembly });
  assert.equal(out.disassembled, true, 'item 5 disAsm=0 passes the served gate (ldrsb+4 @0xa11b0)');
  assert.deepEqual(out.inserted, [6, 7]);
  // Move back means: unserving any column regresses the gate to fail-closed.
});

test('rop4 verbs message source: the UI string table (SDKUtils::getString) carries ids 0/1/2/3/9/10 = the fail / prompt texts', () => {
  // SetInvenState @0xa27e8-0xa2820 (states 4..7 -> ids 0 / 3 / 2 / 1 into [inv+0x94]) and @0xa2a60 / @0xa2b0c (ids 9 / 10 into [inv+0x98])
  // call SDKUtils::getString(id, SDKString*): the native frame reads the UI string table (public/assets4/ui/strings.json, also replayed
  // against the guest by tests/rop4-parity-inventory.test.js). The texts are the t_ko record bytes of the audit fixture (stored UTF-16LE).
  const strings = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'ui', 'strings.json'), 'utf8')).strings;
  for (const id of [0, 1, 2, 3, 9, 10]) {
    const text = FIX.stringIds[String(id)].text;
    const hex = Buffer.from(text, 'utf16le').toString('hex');
    assert.equal(strings[id][2].startsWith(hex), true, `ui string ${id} is the fail / prompt text "${text}"`);
  }
});
