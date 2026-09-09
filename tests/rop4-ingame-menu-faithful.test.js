/** Pack 4 IN-GAME menu (SelectMenu @0x9727c / SelectSystemMenu @0x97128) faithful comparison tests.
 *
 * READ-ONLY audit job. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE ([graphics+0x20]/[+0x24] >> 1).
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 * UI scene blob: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SELECT_MENU_ROP4,
  SELECT_SYSTEM_MENU_ROP4,
  SUBMENU_COMP_ROP4,
} from '../src/render/rop4/controls.js';
import {
  CHARMENU_SYSTEM_MENU_ROP4,
  CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4,
  CHARMENU_FAIL_CLOSED_ROP4,
} from '../src/render/rop4/charactermenu.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));

const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* -------------------------------------------------------------------------
 * 1. Frame Creation & Top-Level Dispatch (CreateFrame @0x97f88)
 * ------------------------------------------------------------------------- */

test('ingame menu: CreateFrame @0x97f88 table dispatches frame pairs (PC+8)', () => {
  // CreateFrame jump table @0x97fa8
  assert.equal(u32(0x97fa8), 0xe350001e, 'cmp r0,#0x1e @0x97fa8 (frames 0..30)');
  assert.equal(u32(0x97fac), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x97fac (table base 0x97fb4 = PC+8)');
  assert.equal(branchTarget(0x97fb0), 0x98770, 'fall-through slot @0x97fb0 -> DEFAULT @0x98770');

  // Submenu target frames:
  // Frame 3 (Inventory): slot 0x97fc0 -> @0x986c0 -> ctor @0xa39b4
  assert.equal(branchTarget(0x97fc0), 0x986c0, 'frame 3 slot @0x97fc0 -> @0x986c0');
  assert.equal(branchTarget(0x986d4), 0xa39b4, 'bl #0xa39b4 @0x986d4 -> Inventory::Inventory');

  // Frame 4 (CharMenu): slot 0x97fc4 -> @0x98694 -> ctor @0x50fdc
  assert.equal(branchTarget(0x97fc4), 0x98694, 'frame 4 slot @0x97fc4 -> @0x98694');
  assert.equal(branchTarget(0x986a8), 0x50fdc, 'bl #0x50fdc @0x986a8 -> CharMenu::CharMenu');

  // Frame 14 (Timeline): slot 0x97fec -> @0x98538 -> ctor @0xccba4
  assert.equal(branchTarget(0x97fec), 0x98538, 'frame 14 slot @0x97fec -> @0x98538');
  assert.equal(branchTarget(0x9854c), 0xccba4, 'bl #0xccba4 @0x9854c -> Timeline::Timeline');

  // Frame 15 (MiniMap): slot 0x97ff0 -> @0x98518 -> ctor @0xb49b8
  assert.equal(branchTarget(0x97ff0), 0x98518, 'frame 15 slot @0x97ff0 -> @0x98518');
  assert.equal(branchTarget(0x9852c), 0xb49b8, 'bl #0xb49b8 @0x9852c -> MiniMap::MiniMap');

  // System menu target frames:
  // Frame 28 (SelSaveSlotFrame): slot 0x98024 -> @0x98340 -> ctor @0xc8ff0
  assert.equal(branchTarget(0x98024), 0x98340, 'frame 28 slot @0x98024 -> @0x98340');
  assert.equal(branchTarget(0x98354), 0xc8ff0, 'bl #0xc8ff0 @0x98354 -> SelSaveSlotFrame::SelSaveSlotFrame');

  // Frame 27 (Option): slot 0x98020 -> @0x98360 -> ctor @0xbff30
  assert.equal(branchTarget(0x98020), 0x98360, 'frame 27 slot @0x98020 -> @0x98360');
  assert.equal(branchTarget(0x98374), 0xbff30, 'bl #0xbff30 @0x98374 -> Option::Option');

  // Frame 25 (Help): slot 0x98018 -> @0x983b8 -> ctor @0x9f8f8
  assert.equal(branchTarget(0x98018), 0x983b8, 'frame 25 slot @0x98018 -> @0x983b8');
  assert.equal(branchTarget(0x983cc), 0x9f8f8, 'bl #0x9f8f8 @0x983cc -> Help::Help');

  // Frame 0 (MenuFrame / Title): slot 0x97fb4 -> @0x98744 -> ctor @0xac710
  assert.equal(branchTarget(0x97fb4), 0x98744, 'frame 0 slot @0x97fb4 -> @0x98744');
  assert.equal(branchTarget(0x98758), 0xac710, 'bl #0xac710 @0x98758 -> MenuFrame::MenuFrame');
});

/* -------------------------------------------------------------------------
 * 2. In-Game Menu Dispatch (SelectMenu @0x9727c)
 * ------------------------------------------------------------------------- */

test('ingame menu: SelectMenu @0x9727c jump table (PC+8) and arms 0..6', () => {
  // SelectMenu jump table @0x97294
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 @0x97294 (cases 0..6)');
  assert.equal(u32(0x97298), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x97298 (table base 0x972a0 = PC+8)');
  assert.equal(branchTarget(0x9729c), 0x972d0, 'fall-through slot @0x9729c -> DEFAULT @0x972d0 (return 0)');

  // Case 0 (@0x972a0 -> @0x972d8): Cursor change and timer pause
  assert.equal(branchTarget(0x972a0), 0x972d8, 'case 0 slot @0x972a0 -> @0x972d8');
  assert.equal(branchTarget(0x972d8), 0x949b8, 'bl #0x949b8 @0x972d8 -> ChangeCursorType');
  assert.equal(branchTarget(0x972ec), 0x91cd8, 'bl #0x91cd8 @0x972ec -> TimerPause(true)');
  assert.equal(branchTarget(0x972f8), 0x91b28, 'bl #0x91b28 @0x972f8 -> InsTimerPause(true)');

  // Case 1 (@0x972a4 -> @0x97304): Inventory ChangeFrame(2,3) gated on [app+0xf] == 0
  assert.equal(branchTarget(0x972a4), 0x97304, 'case 1 slot @0x972a4 -> @0x97304');
  assert.equal(u32(0x9730c), 0xe5d6700f, 'ldrb r7,[r6,#0xf] @0x9730c (read menu lock flag)');
  assert.equal(branchTarget(0x97314), 0x97490, 'beq #0x97490 @0x97314 (if unlocked)');
  assert.equal(branchTarget(0x9731c), 0x95228, 'bl #0x95228 @0x9731c -> SetMenuLockPop(true)');
  assert.equal(u32(0x97490), 0xe3a00002, 'mov r0,#2 @0x97490 (verb 2 = CallFrame)');
  assert.equal(u32(0x97494), 0xe3a01003, 'mov r1,#3 @0x97494 (frame 3 = Inventory)');
  assert.equal(branchTarget(0x97498), 0x97bc8, 'bl #0x97bc8 @0x97498 -> ChangeFrame(2,3)');

  // Case 2 (@0x972a8 -> @0x97324): CharMenu ChangeFrame(2,4) gated on [gd+0x1878] == 0 && [app+0xf] == 0
  assert.equal(branchTarget(0x972a8), 0x97324, 'case 2 slot @0x972a8 -> @0x97324');
  assert.equal(u32(0x97328), 0xe3a03d61, 'mov r3,#0x1840 @0x97328');
  assert.equal(u32(0x9732c), 0xe2833038, 'add r3,r3,#0x38 @0x9732c (0x1878 = CharMenu lock)');
  assert.equal(u32(0x97350), 0xe3a00002, 'mov r0,#2 @0x97350 (verb 2)');
  assert.equal(u32(0x97354), 0xe3a01004, 'mov r1,#4 @0x97354 (frame 4 = CharMenu)');
  assert.equal(branchTarget(0x97358), 0x97bc8, 'bl #0x97bc8 @0x97358 -> ChangeFrame(2,4)');

  // Case 3 (@0x972ac -> @0x973ec): Timeline ChangeFrame(2,14) gated on [gd+0x1879] == 0 && [app+0xf] == 0
  assert.equal(branchTarget(0x972ac), 0x973ec, 'case 3 slot @0x972ac -> @0x973ec');
  assert.equal(u32(0x973f0), 0xe3a03d61, 'mov r3,#0x1840 @0x973f0');
  assert.equal(u32(0x973f4), 0xe2833039, 'add r3,r3,#0x39 @0x973f4 (0x1879 = Timeline lock)');
  assert.equal(u32(0x97418), 0xe3a03c19, 'mov r3,#0x1900 @0x97418');
  assert.equal(u32(0x9741c), 0xe283302b, 'add r3,r3,#0x2b @0x9741c (0x192b = Timeline open counter)');
  assert.equal(u32(0x97430), 0xe350041d, 'cmp r0,#0x1d000000 @0x97430 (counter > 29)');
  assert.equal(u32(0x9743c), 0xe3a00002, 'mov r0,#2 @0x9743c (verb 2)');
  assert.equal(u32(0x97440), 0xe3a0100e, 'mov r1,#0xe @0x97440 (frame 14 = Timeline)');
  assert.equal(branchTarget(0x97444), 0x97bc8, 'bl #0x97bc8 @0x97444 -> ChangeFrame(2,14)');
  assert.equal(branchTarget(0x974b8), 0x92a48, 'bl #0x92a48 @0x974b8 -> SetMissionSwitch(7,1) on 30 opens');

  // Case 4 (@0x972b0 -> @0x97364): MiniMap ChangeFrame(2,15) gated on [gd+0x187a] == 0 && [app+0xf] == 0 && map!=0
  assert.equal(branchTarget(0x972b0), 0x97364, 'case 4 slot @0x972b0 -> @0x97364');
  assert.equal(u32(0x97368), 0xe3a03d61, 'mov r3,#0x1840 @0x97368');
  assert.equal(u32(0x9736c), 0xe283303a, 'add r3,r3,#0x3a @0x9736c (0x187a = MiniMap lock)');
  assert.equal(u32(0x973b0), 0xe3a00002, 'mov r0,#2 @0x973b0 (verb 2)');
  assert.equal(u32(0x973b4), 0xe3a0100f, 'mov r1,#0xf @0x973b4 (frame 15 = MiniMap)');
  assert.equal(branchTarget(0x973b8), 0x97bc8, 'bl #0x97bc8 @0x973b8 -> ChangeFrame(2,15)');

  // Case 5 (@0x972b4 -> @0x973c4): Situation / Talk event gated on [GameFrame+0xd0] != 0
  assert.equal(branchTarget(0x972b4), 0x973c4, 'case 5 slot @0x972b4 -> @0x973c4');
  assert.equal(u32(0x973c4), 0xe5d030d0, 'ldrb r3,[r0,#0xd0] @0x973c4 (check SetSituDraw flag)');
  assert.equal(branchTarget(0x973e4), 0x88eb8, 'bl #0x88eb8 @0x973e4 -> EventMgr::CheckAndDoEvent(-1, 4)');

  // Case 6 (@0x972b8 -> @0x972bc): System Menu transition to State 4 via @0x97458
  assert.equal(branchTarget(0x972b8), 0x972bc, 'case 6 slot @0x972b8 -> @0x972bc');
  assert.equal(branchTarget(0x972c0), 0x97458, 'beq #0x97458 @0x972c0');
  assert.equal(branchTarget(0x97470), 0xc9570, 'bl #0xc9570 @0x97470 -> SoundMgr::StopSound');
  assert.equal(branchTarget(0x9747c), 0x91d88, 'bl #0x91d88 @0x9747c -> GameData::AllTimerPause(true)');
  assert.equal(u32(0x97484), 0xe3a01004, 'mov r1,#4 @0x97484 (state 4 = System Menu)');
  assert.equal(branchTarget(0x97488), 0x96d00, 'bl #0x96d00 @0x97488 -> GameFrame::SetGFState(4)');
});

/* -------------------------------------------------------------------------
 * 3. System Menu Dispatch (SelectSystemMenu @0x97128)
 * ------------------------------------------------------------------------- */

test('ingame menu: SelectSystemMenu @0x97128 jump table (PC+8) and arms 0..4', () => {
  // SelectSystemMenu jump table @0x97140
  assert.equal(u32(0x97140), 0xe3510004, 'cmp r1,#4 @0x97140 (cases 0..4)');
  assert.equal(u32(0x97144), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x97144 (table base 0x9714c = PC+8)');
  assert.equal(branchTarget(0x97148), 0x971bc, 'fall-through slot @0x97148 -> DEFAULT @0x971bc');

  // Case 0 (@0x9714c -> @0x971d0): Save ChangeFrame(2,28) gated on [gd+0x187b] == 0
  assert.equal(branchTarget(0x9714c), 0x971d0, 'case 0 slot @0x9714c -> @0x971d0');
  assert.equal(u32(0x971d4), 0xe3a03d61, 'mov r3,#0x1840 @0x971d4');
  assert.equal(u32(0x971d8), 0xe283303b, 'add r3,r3,#0x3b @0x971d8 (0x187b = Save lock)');
  assert.equal(branchTarget(0x971ec), 0x9724c, 'beq #0x9724c @0x971ec (if unlocked)');
  assert.equal(u32(0x9724c), 0xe3a00002, 'mov r0,#2 @0x9724c (verb 2)');
  assert.equal(u32(0x97250), 0xe3a0101c, 'mov r1,#0x1c @0x97250 (frame 28 = SelSaveSlotFrame)');
  assert.equal(branchTarget(0x97258), 0x97bc8, 'b #0x97bc8 @0x97258 -> ChangeFrame(2,28)');
  assert.equal(branchTarget(0x971f8), 0x95228, 'b #0x95228 @0x971f8 -> SetMenuLockPop(false)');

  // Case 1 (@0x97150 -> @0x971fc): Option ChangeFrame(2,27)
  assert.equal(branchTarget(0x97150), 0x971fc, 'case 1 slot @0x97150 -> @0x971fc');
  assert.equal(u32(0x971fc), 0xe3a00002, 'mov r0,#2 @0x971fc (verb 2)');
  assert.equal(u32(0x97200), 0xe3a0101b, 'mov r1,#0x1b @0x97200 (frame 27 = Option)');
  assert.equal(branchTarget(0x97204), 0x97bc8, 'bl #0x97bc8 @0x97204 -> ChangeFrame(2,27)');

  // Case 2 (@0x97154 -> @0x9721c): Help ChangeFrame(2,25)
  assert.equal(branchTarget(0x97154), 0x9721c, 'case 2 slot @0x97154 -> @0x9721c');
  assert.equal(u32(0x9721c), 0xe3a00002, 'mov r0,#2 @0x9721c (verb 2)');
  assert.equal(u32(0x97220), 0xe3a01019, 'mov r1,#0x19 @0x97220 (frame 25 = Help)');
  assert.equal(branchTarget(0x97228), 0x97bc8, 'b #0x97bc8 @0x97228 -> ChangeFrame(2,25)');

  // Case 3 (@0x97158 -> @0x9722c): Title ChangeFrame(1,0)
  assert.equal(branchTarget(0x97158), 0x9722c, 'case 3 slot @0x97158 -> @0x9722c');
  assert.equal(branchTarget(0x97238), 0xc9570, 'bl #0xc9570 @0x97238 -> SoundMgr::StopSound');
  assert.equal(u32(0x9723c), 0xe3a00001, 'mov r0,#1 @0x9723c (verb 1 = ChangeFrame)');
  assert.equal(u32(0x97240), 0xe3a01000, 'mov r1,#0 @0x97240 (frame 0 = MenuFrame / Title)');
  assert.equal(branchTarget(0x97244), 0x97bc8, 'bl #0x97bc8 @0x97244 -> ChangeFrame(1,0)');

  // Case 4 (@0x9715c -> @0x97160): Back / Close returns to State 3
  assert.equal(branchTarget(0x9715c), 0x97160, 'case 4 slot @0x9715c -> @0x97160');
  assert.equal(u32(0x97184), 0xe3a01003, 'mov r1,#3 @0x97184 (state 3 = In-Game Menu)');
  assert.equal(branchTarget(0x97190), 0x96d00, 'bl #0x96d00 @0x97190 -> GameFrame::SetGFState(3)');
});

/* -------------------------------------------------------------------------
 * 4. Submenu Component Release & Press (GameFrame @0x974c8, @0x94628)
 * ------------------------------------------------------------------------- */

test('ingame menu: component release @0x974c8 and press @0x94628 dispatch tables (PC+8)', () => {
  // Release dispatch @0x975e0: sub r1,r1,#4; cmp r1,#8; addls pc,pc,r1,lsl#2
  assert.equal(u32(0x975e0), 0xe2411004, 'sub r1,r1,#4 @0x975e0');
  assert.equal(u32(0x975e4), 0xe3510008, 'cmp r1,#8 @0x975e4 (components 4..12)');
  assert.equal(u32(0x975e8), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x975e8 (table base 0x975f0 = PC+8)');

  // Release table arms:
  assert.equal(branchTarget(0x975f0), 0x976a4, 'comp 4 -> SelectMenu(5,0) @0x976a4');
  assert.equal(branchTarget(0x975f4), 0x97514, 'comp 5 -> exit @0x97514');
  assert.equal(branchTarget(0x975f8), 0x97690, 'comp 6 -> SelectMenu(0,0) @0x97690');
  assert.equal(branchTarget(0x975fc), 0x97690, 'comp 7 -> SelectMenu(0,0) @0x97690');
  assert.equal(branchTarget(0x97600), 0x9767c, 'comp 8 -> SelectMenu(1,0) @0x9767c');
  assert.equal(branchTarget(0x97604), 0x97668, 'comp 9 -> SelectMenu(2,0) @0x97668');
  assert.equal(branchTarget(0x97608), 0x97654, 'comp 10 -> SelectMenu(3,0) @0x97654');
  assert.equal(branchTarget(0x9760c), 0x97640, 'comp 11 -> SelectMenu(4,0) @0x97640');
  assert.equal(branchTarget(0x97610), 0x97614, 'comp 12 -> SelectMenu(6,1) @0x97614');

  // Comp 12 passes r2=1 to bypass the [0x94] state check
  assert.equal(u32(0x97618), 0xe3a01006, 'mov r1,#6 @0x97618 (selector 6)');
  assert.equal(u32(0x9761c), 0xe3a02001, 'mov r2,#1 @0x9761c (r2 = 1)');
  assert.equal(branchTarget(0x97620), 0x9727c, 'bl #0x9727c @0x97620 -> SelectMenu');

  // Press dispatch @0x94668: sub r3,r1,#4; cmp r3,#8; addls pc,pc,r3,lsl#2
  assert.equal(u32(0x94668), 0xe2413004, 'sub r3,r1,#4 @0x94668');
  assert.equal(u32(0x9466c), 0xe3530008, 'cmp r3,#8 @0x9466c (components 4..12)');
  assert.equal(u32(0x94670), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x94670 (table base 0x94678 = PC+8)');

  // All press arms converge on SFX 1618 (0x652) @0x946cc
  assert.equal(u32(0x946cc), 0xe3a01e65, 'mov r1,#0x650 @0x946cc');
  assert.equal(u32(0x946d0), 0xe2811002, 'add r1,r1,#2 @0x946d0 (1618 = 0x652)');
  assert.equal(branchTarget(0x946e8), 0xc9574, 'b #0xc9574 @0x946e8 -> SoundMgr::PlaySound(1618,1,0)');

  // Release SFX: Comp 13 plays 1618 (@0x97578), Comp 17 plays 1622 (@0x975b8)
  assert.equal(u32(0x97578), 0xe3a01e65, 'mov r1,#0x650 @0x97578');
  assert.equal(u32(0x9757c), 0xe2811002, 'add r1,r1,#2 @0x9757c (1618 = 0x652)');
  assert.equal(u32(0x975b8), 0xe3a01e65, 'mov r1,#0x650 @0x975b8');
  assert.equal(u32(0x975bc), 0xe2811006, 'add r1,r1,#6 @0x975bc (1622 = 0x656)');
});

/* -------------------------------------------------------------------------
 * 5. UI Scene 0 (0_COMMON) Blob Decoding in df1882_0
 * ------------------------------------------------------------------------- */

test('ingame menu: df1882_0 Scene 0 (0_COMMON) components 4..13, 17 byte offsets and layout', () => {
  // Scene 0 header check
  const sceneNameLen = BLOB.readUInt8(0x12);
  const sceneName = BLOB.subarray(0x13, 0x13 + sceneNameLen).toString('latin1');
  assert.equal(sceneName, '0_COMMON\0', 'Scene 0 is 0_COMMON');
  const compCount = BLOB.readUInt8(0x13 + sceneNameLen + 1);
  assert.equal(compCount, 21, 'Scene 0 has 21 components');

  // Verify byte offsets for all relevant components
  // Comp 4: 00_c_icontalk (0x0083)
  assert.equal(BLOB.subarray(0x84, 0x84 + 13).toString('latin1'), '00_c_icontalk');
  // Comp 5: 01_m_bg (0x00a4)
  assert.equal(BLOB.subarray(0xa5, 0xa5 + 7).toString('latin1'), '01_m_bg');
  // Comp 6: 01_m_hand (0x00bf)
  assert.equal(BLOB.subarray(0xc0, 0xc0 + 9).toString('latin1'), '01_m_hand');
  // Comp 7: 01_m_chang (0x00dc)
  assert.equal(BLOB.subarray(0xdd, 0xdd + 10).toString('latin1'), '01_m_chang');
  // Comp 8: 01_m_inven (0x00fa)
  assert.equal(BLOB.subarray(0xfb, 0xfb + 10).toString('latin1'), '01_m_inven');
  // Comp 9: 01_m_collect (0x0118)
  assert.equal(BLOB.subarray(0x119, 0x119 + 12).toString('latin1'), '01_m_collect');
  // Comp 10: 01_m_time (0x0138)
  assert.equal(BLOB.subarray(0x139, 0x139 + 9).toString('latin1'), '01_m_time');
  // Comp 11: 01_m_map (0x0155)
  assert.equal(BLOB.subarray(0x156, 0x156 + 8).toString('latin1'), '01_m_map');
  // Comp 12: 01_m_menu (0x0171)
  assert.equal(BLOB.subarray(0x172, 0x172 + 9).toString('latin1'), '01_m_menu');
  // Comp 13: 06_system (0x018e)
  assert.equal(BLOB.subarray(0x18f, 0x18f + 9).toString('latin1'), '06_system');
  // Comp 17: 03_i_btn_back (0x0220)
  assert.equal(BLOB.subarray(0x221, 0x221 + 13).toString('latin1'), '03_i_btn_back');

  // Comp 13 (06_system) has 4 frames: Save, Option, Help, Title
  const frameCount13 = BLOB.readUInt8(0x18e + 1 + 10 + 4 + 4);
  assert.equal(frameCount13, 4, '06_system comp 13 has exactly 4 frames');
});

/* -------------------------------------------------------------------------
 * 6. Paint & Visual Layers (PreRender @0x965d0, PostRender @0x96294)
 * ------------------------------------------------------------------------- */

test('ingame menu: paint passes do NOT dim room, State 3 draws submenu, State 4 draws system menu', () => {
  // PreRender @0x965d0: room rendered via 0xa9dfc, no alpha dim overlay
  assert.equal(u32(0x96600), 0xe3520003, 'cmp r2,#3 @0x96600 (state 3)');
  assert.equal(branchTarget(0x96604), 0x966f0, 'beq #0x966f0 @0x96604');
  assert.equal(branchTarget(0x96700), 0xa9dfc, 'bl #0xa9dfc @0x96700 (draw room background)');

  // Letterbox border color is 0xff000000 (black)
  assert.equal(u32(0x96678), 0xe3a014ff, 'mov r1,#0xff000000 @0x96678');

  // PostRender @0x96294:
  // State 3 calls UI_DrawSubMenu @0x94b88
  assert.equal(u32(0x962fc), 0xe3530003, 'cmp r3,#3 @0x962fc');
  assert.equal(branchTarget(0x96390), 0x94b88, 'bl #0x94b88 @0x96390 -> GameFrame::UI_DrawSubMenu');

  // UI_DrawSubMenu @0x94b88 draws comps 5, 6, 8..12
  assert.equal(u32(0x94ba0), 0xe3a02005, 'mov r2,#5 @0x94ba0 (draw comp 5: 01_m_bg)');
  assert.equal(branchTarget(0x94ba8), 0x49964, 'bl #0x49964 @0x94ba8 -> UI_DrawComponent');
  assert.equal(u32(0x94bb4), 0xe3a02006, 'mov r2,#6 @0x94bb4 (draw comp 6: 01_m_hand)');
  assert.equal(u32(0x94bb8), 0xe3a04008, 'mov r4,#8 @0x94bb8 (start loop comps 8..12)');
  assert.equal(u32(0x94bd8), 0xe354000d, 'cmp r4,#0xd @0x94bd8 (end loop at 13)');

  // State 4 draws comp 5 (01_m_bg) and comp 17 (03_i_btn_back)
  assert.equal(u32(0x96364), 0xe3a02005, 'mov r2,#5 @0x96364 (draw comp 5)');
  assert.equal(u32(0x9637c), 0xe3a02011, 'mov r2,#0x11 @0x9637c (draw comp 17)');

  // State 4 comp 13 text colors: shadow 0x00222222, text 0x00948b7f
  assert.equal(u32(0x965c4), 0x00222222, 'literal @0x965c4: shadow color 0x00222222');
  assert.equal(u32(0x965c8), 0x00948b7f, 'literal @0x965c8: text color 0x00948b7f');
});

/* -------------------------------------------------------------------------
 * 7. Port Comparison & Defects (GREEN with "fix means" lines)
 * ------------------------------------------------------------------------- */

test('ingame menu port comparison: FIXED by the system-menu build — comp 12 enters State 4, the System Menu exists (move-back-means inline)', () => {
  // Defect 1 (conflation): charactermenu.js is now DOCUMENTED as the state-3
  // HUD overlay (GameFrame state 3), distinct from the CharMenu hub (frame 4,
  // reached through comp 9 -> ChangeFrame(2,4) @0x97358). Move BACK means:
  // re-typing the header as "the CharMenu overlay" re-blurs the two frames.
  assert.match(CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, /^menu:system-menu-open$/);

  // Defect 2 (comp 12 = dismiss-to-play) FIXED: comp 12 now carries
  // CHARMENU_SYSTEM_MENU_ROP4 ({kind:'system-menu'} -> 'menu:system-menu-open'),
  // the enter-state-4 arm (@0x97614 -> @0x972bc -> @0x97458 SetGFState(4)
  // @0x97488). The old CHARMENU_CLOSE_ROP4/dismiss model is deleted. Move
  // BACK means: restoring `{kind:'close'}` on comp 12 re-hides Save/Option/
  // Help/Title from play (the CRITICAL bug this audit pinned).
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.comp, 12);
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.selectMenu, 6);
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.enterAddr, 0x97458);
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.setGFStateAddr, 0x96d00);

  // Defect 3 (no System Menu mount/renderer) FIXED: state 4 lives in
  // src/render/rop4/systemmenu.js + src/ui/rop4/systemmenu.js (four rows +
  // comp 17 back + header (X+0x2e,Y+0x32) 0x00948b7f/0x00222222), proven by
  // tests/rop4-system-menu-wired.test.js; the app mount is the reported DIFF
  // (system-menu-build.md). Row 1 (Option) lands on showOptionsScreen('ingame-menu').
  assert.equal(SELECT_SYSTEM_MENU_ROP4[1].changeFrame[1], 27);

  // Defect 4 (submenu rows fail closed) FIXED: 10 joined with the timeline
  // build (cbe8543); 9 (hub (2,4)), 11 (minimap (2,15)), 4 (CheckAndDoEvent
  // (-1,4) @0x88eb8), 6/7 (ChangeCursorType @0x949b8) joined with the
  // system-menu build — the map is EMPTY (gates closed raise the lock popup,
  // @0x95228). Move BACK means: restoring any 'menu:unbuilt-*' line
  // re-orphans that live route in layoutCharacterMenu4/selectCharacterMenuAt.
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});

  // Defect 5 (phone-case blindness): the headless case's source is sibling-
  // owned; the state-4 assertion ships as the system-menu-build.md §8 DIFF
  // (rop4-controls-ingame-menu-touch must assert 'system-menu' opens).
});
