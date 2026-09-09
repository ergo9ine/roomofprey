/** Pack-4 native pins of the costume area (notebook agent C): the instruction words of `.analysis/rop4/native/libroomofprey4.arm32` the
 *  ports rest on - GameData::GetCostume / ChangeEventCostume / GetHaveCostume, the record copies of FS_SaveDGameData / FS_SaveCashData /
 *  FS_LoadCostumeData, the CostumePage* arms that carry the value protocol, BigPopup's label shift and the purchase page's price arms
 *  (the behaviour itself is replayed under Unicorn in tests/rop4-parity-notebook-costume*.test.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { CASH_COSTUME } from '../src/ui/rop4/frames/costume-buy.js';

const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // .text: file offset == VA

const WORDS = [
  [0x91290, 0xe3a02001, 'GetCostume: mov r2,#1 (switch-107 arm; dead: part != 0 clears r2 again @0x9119c)'],
  [0x91298, 0xe3a08006, 'GetCostume: mov r8,#6 (character 0 part 3 with value 0 reads 6)'],
  [0x91278, 0xe3560003, 'GetCostume: cmp r6,#3 (part 3 of the 107 arm)'],
  [0x91194, 0xe1a023a2, 'GetCostume: lsr r2,r2,#7 (part 0: a non-negative value is dropped)'],
  [0x911c8, 0xe3530006, 'GetCostume: cmp r3,#6 (character 0 wraps by 6)'],
  [0x9120c, 0xe3530005, 'GetCostume: cmp r3,#5 (every other character wraps by 5)'],
  [0x91048, 0xe1dd82d0, 'ChangeEventCostume: ldrsb r8,[sp,#32] (argument b)'],
  [0x9104c, 0xe1dd72d4, 'ChangeEventCostume: ldrsb r7,[sp,#36] (argument d)'],
  [0x91068, 0xe5ce2007, 'ChangeEventCostume: strb r2,[lr,#7] (the mode byte gd + c + 0x187f)'],
  [0x91094, 0xe3a02001, 'ChangeEventCostume: mov r2,#1 (SetEventCostume part 1 <- d)'],
  [0x910ac, 0xe3a02002, 'ChangeEventCostume: mov r2,#2 (part 2 <- b)'],
  [0x910c4, 0xe3a02003, 'ChangeEventCostume: mov r2,#3 (part 3 <- a)'],
  [0x91008, 0xe5c23008, 'SetEventCostume: strb r3,[r2,#8] (gd + c * 4 + part + 8)'],
  [0x9136c, 0xe3a0c006, 'GetHaveCostume: mov r12,#6 (6 bits per set)'],
  [0x91374, 0xe3a0201e, 'GetHaveCostume: mov r2,#30 (30 bits per character)'],
  [0x8ee50, 0xe2831008, 'FS_SaveDGameData: add r1,r3,#8 (gd+8: the event bank)'],
  [0x8ee64, 0xe3a02024, 'FS_SaveDGameData: mov r2,#0x24 (36 bytes)'],
  [0x8e670, 0xe3a02023, 'FS_SaveCashData: mov r2,#0x23 (35 unlock bytes gd+0x1802)'],
  [0x8e690, 0xe3a01026, 'FS_SaveCashData: mov r1,#0x26 (record length)'],
  [0x8d43c, 0xe3a02024, 'FS_LoadCostumeData: mov r2,#0x24 (the equip bank)'],
  [0x5d1a0, 0xe3d320ff, 'CPL_ChangeCostume: bics r2,r3,#0xff (cells 0x755..0x757 non-zero)'],
  [0x5d258, 0xe3530006, 'CPL_ChangeCostume: cmp r3,#6 (character 0 part 3 sentinel)'],
  [0x5d2a4, 0xe5c32010, 'CPL_ChangeCostume: strb r2,[r3,#0x10] (QuickSave mode 4)'],
  [0x5d6d4, 0xe3a03004, 'List set button: mov r3,#4 (GetHaveCostume part 4)'],
  [0x5d8e4, 0xe5c43756, 'List set button: strb r3,[r4,#0x756]'],
  [0x5d8e8, 0xe5c43758, 'List set button: strb r3,[r4,#0x758]'],
  [0x5d8ec, 0xe5c43757, 'List set button: strb r3,[r4,#0x757]'],
  [0x5d934, 0xe3a02011, 'List set button: mov r2,#0x11 (cVar+8 for the purchase page)'],
  [0x5c7a4, 0xe5c32008, 'Individually: strb r2,[r3,#8] (cVar+8 = 0x12)'],
  [0x5c6b0, 0x05c30755, 'Individually: strbeq r0,[r3,#0x755] (default cell reset)'],
  [0x5c7e8, 0xe5c60755, 'Individually: strb r0,[r6,#0x755] (chosen cell)'],
  [0x4b1ec, 0xe2866004, 'BigPopup::DrawPopup: add r6,r6,#4 (type != 0 shifts the label)'],
  [0x59384, 0xe5d033ec, 'Buy SetBuyPopupState state 0: ldrb r3,[r0,#0x3ec]'],
  [0x59444, 0xe35a0f7d, 'Buy state 0: cmp sl,#0x1f4'],
  [0x59988, 0xe3a08f42, 'Buy state 0 (all three missing): mov r8,#0x108'],
  [0x5998c, 0xe2888001, 'Buy state 0: add r8,r8,#1 (text 0x109)'],
  [0xb8f14, 0xe3a01c75, 'Network_checkConnTime: mov r1,#0x7500'],
  [0xb8f18, 0xe2811030, 'Network_checkConnTime: add r1,r1,#0x30 (0x7530 ms = 30 s)'],
  [0xb8670, 0xe3a01003, 'Network_Error (type 3, frame 0x13): mov r1,#3'],
  [0xb867c, 0xeafe832e, 'Network_Error: b CostumePageBuy::SetBuyPopupState'],
  [0xb85d8, 0xe3530013, 'Network_Error: cmp r3,#0x13 (the Buy page)']];

test('native words: every pinned instruction of the costume area is what the ports were written from', () => {
  for (const [va, word, what] of WORDS) assert.equal(u32(va), word, `${what} @0x${va.toString(16)}`);
});

test('native data: CASH_COSTUME @0xf2f2c = the cash prices of part 0 (the set) / 1 / 2 / 3', () => {
  // the data segment is mapped at VA - 0x1000 in the file
  const prices = [0, 1, 2, 3].map((i) => BIN.readInt16LE(0xf2f2c - 0x1000 + 2 * i));
  assert.deepEqual(prices, [1000, 500, 200, 300]);
  assert.deepEqual([...CASH_COSTUME], prices);
});

test('native data: NetCashCheck @0xb4ae8 reads a zero table @0xe6d48 for the cash server types (Network_Pause is a no-op there)', () => {
  assert.equal(BIN.readUInt32LE(0xe6d48), 0);
});
