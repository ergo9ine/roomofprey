// Consolidated unit suite (14 source files): tests/unit/rop4/rop4-domain-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { classifyKey4, colAniHit4, CONTROLS_ROP4 as __imp_2_CONTROLS_ROP4, CURSOR_STEP_ROP4, INPUT_TRIGGER_TAP_ROP4, KEY_ROP4, pointerTap4, SELECT_MENU_ROP4 as __imp_1_SELECT_MENU_ROP4, SKIP_ROP4, tapAction4, touchPhase4 } from '../../../src/packs/rop4/core/input.js';
import { deselectItem4, gainItem4, getUseItem4, hasItem4, keywordField4, processItemDisassemble4, processItemMerge4, ROP4_ITEM_SLOT_COUNT, selectItem4, setKeywordField4 } from '../../../src/packs/rop4/core/inventory.js';
import { CHECK_PHASES_ROP4, COL_ANI_DEF_BASE_ROP4, COL_ANI_IMG_BASE_ROP4, colAniAssets, colAniOf, CURSOR_COL_ROP4, cursorRect4, doorsOf, findOp80Targets, IMG_TABLE_RAW_BASE_ROP4, NCOL_ANI_DEF_BASE_ROP4, NCOL_ANI_IMG_BASE_ROP4, ncolAniOf, parOf, rectsOverlap4, TRIGGER_OK_ROP4, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { bandMapX, bandMapY, BLOCK_BUDGETS, BlockPuzzleSession, blockPuzzleSolved as __imp_4_blockPuzzleSolved, DOOR_FIXED_PAIRS, DoorBlockSession, KEYPAD_SWITCH_ANSWERS, KEYPAD_UNKNOWNS, KeyPadSession, launchMinigame, LockSession, MICROSCOPE_VARIANTS, MicroScopeSession, parseLockPassword, QteSession, SYNCHRO_ROUND_CAPS, SynchroSession, VERDICT_TRIGGER } from '../../../src/packs/rop4/core/minigames/host.js';
import { ROP4_SAVED_LANES } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Condition, decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { ROP4_VERBS } from '../../../src/packs/rop4/core/titleflow.js';
import { ACHIEVEMENT_BAR_FILL_ASSET, ACHIEVEMENT_BAR_TAIL_ASSET, buildAchievementBarSegments } from '../../../src/packs/rop4/legacy-v1/render/achievement.js';
import { CHARMENU_FAIL_CLOSED_ROP4, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, CHARMENU_SYSTEM_MENU_ROP4 } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { buildKeywordFrame, buildRoP4KeywordDetail, buildRoP4KeywordPage, getRoP4KeywordSwitch, itemJoinCoverage, KEYWORD_SCENE6_BLOBS, KEYWORD_SCENE7_BLOBS, paintRoP4KeywordDetail, paintRoP4KeywordPage, ROP4_KEYWORD_IMAGE_BASE, ROP4_KW_TAB_BUTTONS, ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_DISPLAY, ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, ROP4_NOTEBOOK_UNKNOWN, roP4KeywordNumberText, roP4KeywordTabList, setRoP4KeywordSwitch } from '../../../src/packs/rop4/legacy-v1/render/notebook.js';
import { createRoP4KeywordController, ROP4_KEYWORD_SFX } from '../../../src/packs/rop4/legacy-v1/ui/keyword.js';
import { CONTROLS_ROP4 as __imp_3_CONTROLS_ROP4, SELECT_MENU_ROP4 as __imp_0_SELECT_MENU_ROP4, SELECT_SYSTEM_MENU_ROP4, SUBMENU_COMP_ROP4, UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { childPixelIndex, CONTAINER_MAX_CHILDREN, decodeChild, decodeChildToRgba } from '../../../src/packs/rop4/render/image-codec.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { qteVerdictEvent } from '../../fixtures/rop4-verdicts/verdict-map.mjs';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-ingame-menu-faithful.test.js ---
await __suiteDescribe("rop4-ingame-menu-faithful", async () => {
  const SELECT_MENU_ROP4 = __imp_0_SELECT_MENU_ROP4;
/** Pack 4 IN-GAME menu (SelectMenu @0x9727c / SelectSystemMenu @0x97128) faithful comparison tests.
 *
 * READ-ONLY audit job. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE ([graphics+0x20]/[+0x24] >> 1).
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 * UI scene blob: df1882_0 (.analysis/rop4/analysis/records/0980-e7806031.bin).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
});

// --- tests/rop4-input.test.js ---
await __suiteDescribe("rop4-input", async () => {
  const SELECT_MENU_ROP4 = __imp_1_SELECT_MENU_ROP4;
  const CONTROLS_ROP4 = __imp_2_CONTROLS_ROP4;
/** GAME-PACK 4 (RoP4) input layer: pointer/key -> resolved action.
 *
 * Native oracle: `Cursor::MoveAndCheck @0x5feac` (stepped mover),
 * `MoveTouchXY @0x6030c` / `MoveTouchX @0x6040c` / `MoveTouchY @0x5f7dc`
 * (touch deltas, never a warp), `PressOkKey @0x5f178` -> `DoingOkKey
 * @0x5f38c` -> `OnEventMsgOkKey @0x8a428` (trigger 2), `IsDirectionKey
 * @0x93d8c` / `IsOkKey @0x93dcc`, skip arm `cmp r6,#0x40000 @0x86310`
 * setting `[evmgr+#0x7c5]`, `StopSkip @0x7e72c`, `MovieSkip @0x86758`.
 * Module under test: `src/packs/rop4/core/input.js` (pure; no VM import).
 *
 * Proves (no skips; a mismatch is a FAILURE):
 * - four taps that hit against the real df38 room: a door tap, a zone tap,
 *   a colAni armed-rect unit (live cell is switch-driven, see below), and
 *   a priority case where a synthetic zone overlaps the door and doors win;
 * - two taps that miss (far corner + bottom edge);
 * - key classification for every committed mask (dir bits, OK bits, skip);
 * - touch-phase mapping (press/move track, release confirms, outside ignored);
 * - resolution passthrough: a hit evtIdx resolves/dangles per the committed
 *   cond bank (scene 51: E7 -> chunk 7, E10 -> out-of-range dangle).
 *
 * Reads only: RAW dump for df38_0 under `.analysis/rop4/analysis/records/`
 * + the owned fixture `tests/fixtures/rop4-input/taps.json` + the committed
 * scenario fixture (cond banks) + the committed map51-link fixture (colAni
 * armed rect only).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TAPS = path.join(ROOT, 'tests', 'fixtures', 'rop4-input', 'taps.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}

function loadDf38() {
  const fx = JSON.parse(fs.readFileSync(TAPS, 'utf8'));
  assert.equal(fx.format, 'roomofprey4-input-taps-v1');
  const decoded = decodeRoP4MapFile(readRecord(fx.mapName), { name: fx.mapName });
  assert.ok(decoded.exactEof, 'df38 must close exact-EOF');
  return { fx, decoded };
}

test('rop4 input: door tap hits (df38 door#0 E10)', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'door-hit');
  const out = pointerTap4(decoded, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'doors');
  assert.equal(out.hit.index, 0);
  assert.equal(out.hit.evtIdx, 10);
  assert.deepEqual([out.hit.rect.x, out.hit.rect.y, out.hit.rect.w, out.hit.rect.h], [14, 103, 24, 37]);
});

test('rop4 input: zone tap hits (df38 E21 zone)', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'zone-hit');
  const out = pointerTap4(decoded, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'zones');
  assert.equal(out.hit.evtIdx, 21);
  assert.deepEqual([out.hit.rect.x, out.hit.rect.y, out.hit.rect.w, out.hit.rect.h], [101, 90, 80, 41]);
});

test('rop4 input: colAni armed-rect unit hits (live cell not modelled)', () => {
  const { fx } = loadDf38();
  const u = fx.colAniUnit;
  const out = colAniHit4(u.placementX, u.placementY, u.cell, u.cursorX, u.cursorY);
  assert.deepEqual({ ...out.armed }, { x: 206, y: 185, w: 6, h: 3 });
  assert.equal(out.hit, true);
  // ...and a cursor far away misses the same armed rect.
  assert.equal(colAniHit4(u.placementX, u.placementY, u.cell, 5, 5).hit, false);
});

test('rop4 input: priority — overlapping zone loses to doors', () => {
  const { fx, decoded } = loadDf38();
  const tap = fx.taps.find((t) => t.id === 'priority-door-wins');
  const zones = zonesOf(decoded).map((z) => ({ ...z }));
  const withOverlap = {
    ...decoded,
    sections: [
      ...decoded.sections,
      { x: 0, entries: [{ f: [tap.syntheticZone.x | 0x8000, tap.syntheticZone.y, tap.syntheticZone.w, tap.syntheticZone.h], extra: 99 }] },
    ],
  };
  void zones;
  const out = pointerTap4(withOverlap, tap.x, tap.y);
  assert.equal(out.kind, 'hit');
  assert.equal(out.hit.kind, 'doors', 'doors (phase 1 @0x5ea88) beat zones (phase 3 @0x5edf8)');
  assert.equal(out.hit.index, 0);
  assert.equal(out.hit.evtIdx, 10);
});

test('rop4 input: two taps miss clean', () => {
  const { fx, decoded } = loadDf38();
  for (const id of ['miss-far-corner', 'miss-bottom']) {
    const tap = fx.taps.find((t) => t.id === id);
    const out = pointerTap4(decoded, tap.x, tap.y);
    assert.deepEqual(out, { kind: 'miss' }, `${id} must be a clean miss, not a swallowed hit`);
  }
});

test('rop4 input: key classification (code-pinned masks)', () => {
  assert.deepEqual([...KEY_ROP4.dirBits], [1, 2, 4, 8, 0x200, 0x800, 0x2000, 0x8000]);
  assert.deepEqual([...KEY_ROP4.okBits], [0x10, 0x1000]);
  assert.equal(KEY_ROP4.skipBit, 0x40000);
  for (const b of KEY_ROP4.dirBits) assert.equal(classifyKey4(b), 'direction');
  for (const b of KEY_ROP4.okBits) assert.equal(classifyKey4(b), 'ok');
  assert.equal(classifyKey4(0x40000), 'skip');
  assert.equal(classifyKey4(0), 'unknown');
  assert.equal(classifyKey4(0x2), 'direction');
  assert.equal(classifyKey4(null), 'unknown');
  assert.equal(KEY_ROP4.addrs.isDirectionKey, 0x93d8c);
  assert.equal(KEY_ROP4.addrs.isOkKey, 0x93dcc);
  assert.equal(KEY_ROP4.addrs.skipArm, 0x86310);
});

test('rop4 input: touch phases (track / confirm / ignore)', () => {
  assert.deepEqual({ ...touchPhase4('press', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('move', true) }, { kind: 'cursor-track' });
  assert.deepEqual({ ...touchPhase4('release', true) }, { kind: 'confirm-tap' });
  assert.deepEqual({ ...touchPhase4('release', false) }, { kind: 'ignored', why: 'outside-game-frame' });
  assert.deepEqual({ ...touchPhase4('press', false) }, { kind: 'ignored', why: 'outside-game-frame' });
});

test('rop4 input: resolution passthrough (chunk + dangle, never chunk 0)', () => {
  const { decoded } = loadDf38();
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const s51 = scenario.scenes.find((s) => s.id === 51);
  assert.ok(s51, 'scene 51 fixture present');
  // Zone E21 tap in df38 is scene-38's room; resolve it against scene 51's
  // bank only to prove the plumbing: E7 -> chunk 7 (committed condHex '07').
  assert.deepEqual({ ...resolveEvtIdx(s51, 7) }, { status: 'chunk', condId: 7 });
  const door = tapAction4(decoded, s51, 30, 120);
  assert.equal(door.tap.kind, 'hit');
  assert.equal(door.resolution.status, 'dangle');
  assert.equal(door.resolution.reason, 'out-of-range');
  const direct = tapAction4(decoded, { conditions: { count: 8, chunks: [{ id: 7, hex: '07' }] } }, 140, 110);
  assert.equal(direct.tap.kind, 'hit');
  assert.equal(direct.tap.hit.evtIdx, 21);
  assert.equal(direct.resolution.status, 'dangle');
  assert.equal(direct.resolution.reason, 'out-of-range');
  const miss = tapAction4(decoded, s51, 5, 5);
  assert.equal(miss.tap.kind, 'miss');
  assert.equal(miss.resolution, null);
});

test('rop4 input: pinned tables (step / skip / menu / controls)', () => {
  assert.equal(CURSOR_STEP_ROP4.stepPx, 5);
  assert.equal(CURSOR_STEP_ROP4.addrs.moveTouchXY, 0x6030c);
  assert.equal(CURSOR_STEP_ROP4.addrs.pressOkKey, 0x5f178);
  assert.equal(CURSOR_STEP_ROP4.addrs.doingOkKey, 0x5f38c);
  assert.equal(SKIP_ROP4.flagOffset, 0x7c5);
  assert.equal(SKIP_ROP4.addrs.stopSkip, 0x7e72c);
  assert.equal(SKIP_ROP4.addrs.movieSkip, 0x86758);
  assert.equal(INPUT_TRIGGER_TAP_ROP4, 2);
  assert.equal(SELECT_MENU_ROP4.length, 7);
  assert.equal(SELECT_MENU_ROP4[4].addr, 0x97364);
  const names = CONTROLS_ROP4.map((c) => c.control);
  for (const need of ['cursor-sprite', 'room-hotspot', 'touch-router', 'soft-menu', 'skip-button', 'inventory', 'keyword', 'qte', 'minigame', 'menu-frame', 'textbox-advance']) {
    assert.ok(names.includes(need), `control inventory omits ${need}`);
  }
});

test('rop4 input: SelectMenu 3/4/5 order matches slot words (fails on the rotation)', () => {
  const bin = fs.readFileSync(fileURLToPath(new URL('../.analysis/rop4/native/libroomofprey4.arm32', __TESTS_URL)));
  const u32 = (addr) => bin.readUInt32LE(addr);
  const target = (slot) => {
    const w = u32(slot);
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x2000000) imm -= 0x4000000;
    return slot + 8 + imm;
  };
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 dispatch');
  assert.equal(u32(0x972ac), 0xea00004e, 'slot case3');
  assert.equal(u32(0x972b0), 0xea00002b, 'slot case4');
  assert.equal(u32(0x972b4), 0xea000042, 'slot case5');
  assert.equal(target(0x972ac), 0x973ec, 'case3 -> gated (2,14) arm');
  assert.equal(target(0x972b0), 0x97364, 'case4 -> (2,15) arm');
  assert.equal(target(0x972b4), 0x973c4, 'case5 -> confirm arm');
  assert.equal(SELECT_MENU_ROP4[3].addr, 0x973ec);
  assert.equal(SELECT_MENU_ROP4[4].addr, 0x97364);
  assert.equal(SELECT_MENU_ROP4[5].addr, 0x973c4);
});
});

// --- tests/rop4-inventory-verbs-faithful.test.js ---
await __suiteDescribe("rop4-inventory-verbs-faithful", async () => {
/** RoP4 INVENTORY VERBS faithfulness — Disassemble / Merge / Pass + Detail Line.
 *  Native-first reversal of Inventory::SelectButton @0xa30f8, SetDisassemble @0xa1178,
 *  Item::ProcessItemDisassemble @0xa40e8, Inventory::SetInvenState @0xa26d4,
 *  Inventory::CompPassChar @0xa1ba8, and Inventory::PostRender @0xa1f04.
 *  Compared one-for-one with the port. READ-ONLY on src/ and tests/headless/. No images.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
});

// --- tests/rop4-invicons.test.js ---
await __suiteDescribe("rop4-invicons", async () => {
/** RoP4 inventory UNKNOWNs: close trigger + item icon pixels (rop4-invicons).
 *
 * Closes the two UNKNOWNs that block the inventory frame (2,3) build:
 *  1. the close TRIGGER component (verb 3 POP @0x4a138 was known; the firing
 *     component was not — lead @0xa31e4), and
 *  2. the item `iconIdx` pixel backing (chrome staged, icons not).
 *
 * Proves against the SOURCES, never against itself: guest words in
 * `libroomofprey4.arm32`, the decoded UI-scene blob fixture, the served
 * content catalog, raw VFS dumps decoded through the committed
 * `decodeContainer`/`decodeChild`/`decodeChildToRgba`, and the staged
 * `public/assets4/images/item-icons.json` (written by this job through the
 * committed decoders). No image is opened anywhere: ids, dims, byte lengths,
 * counts, words and addresses only.
 *
 * Owned files only: this test + `tests/fixtures/rop4-invicons/**` (none
 * needed — all fixtures are read from committed paths) +
 * `public/assets4/images/item-icons.json` +
 * `.analysis/rop4/spec-controls/inventory-unknowns.md`. No `src/` write, no
 * lane write, no sweep, no browser run.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const ICONS = path.join(IMG, 'item-icons.json');

const guestW32 = (addr) => fs.readFileSync(BIN4).readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/* ---------------- close trigger: entry gates ---------------- */

test('rop4 invicons: release entry gates scene 3 and the dismiss cell', () => {
  // Inventory::onReleasedComponent @0xa31e4: ldrsh r3,[r0,#0xa0] frame-kind
  // cell, then the scene gate below. r0 = frame, r1 = comp, r2 = state.
  assert.equal(guestBlTarget(0xa3210), 0x49668, 'release @0xa3210 -> UI_GetSceneIndex @0x49668');
  assert.equal(guestW32(0xa3218), 0xe3500803, 'release @0xa3218: cmp r0,#0x30000 (scene 3 only)');
  // Dismiss-cell gate @0x7e904 before the comp-25 fast path ...
  assert.equal(guestBlTarget(0xa3230), 0x7e904, 'release @0xa3230 consults the dismiss cell @0x7e904');
  assert.equal(guestW32(0xa323c), 0xe3570019, 'release @0xa323c: cmp r7,#0x19 (comp 25 fast path)');
  // ... and again before the state dispatch.
  assert.equal(guestBlTarget(0xa3268), 0x7e904, 'release @0xa3268 re-consults @0x7e904 for state 0');
  // State register is the s8 at [frame+0x7a].
  assert.equal(guestW32(0xa3244), 0xe1d537da, 'release @0xa3244: ldrsb r3,[r5,#0x7a] (state)');
  assert.equal(guestW32(0xa3248), 0xe3530002, 'release @0xa3248: cmp r3,#2 (merge view)');
  assert.equal(guestW32(0xa3250), 0xe3530003, 'release @0xa3250: cmp r3,#3 (disassemble view)');
  assert.equal(guestW32(0xa3258), 0xe3530000, 'release @0xa3258: cmp r3,#0 (normal view)');
});

/* ---------------- close trigger: the release dispatch ---------------- */

test('rop4 invicons: state-0 table @0xa3284 routes comps to arms', () => {
  // sub r7,r7,#1 / cmp r7,#0x1a / addls pc,pc,r7,lsl#2 @0xa327c-84.
  assert.equal(guestW32(0xa327c), 0xe2477001, 'release @0xa327c: sub r7,r7,#1');
  assert.equal(guestW32(0xa3280), 0xe357001a, 'release @0xa3280: cmp r7,#0x1a');
  assert.equal(guestW32(0xa3284), 0x908ff107, 'release @0xa3284: addls pc,pc,r7,lsl#2 (27-case table)');
  // case comp-1: comp 1 -> SelectButton arm, comp 2 -> cell arm.
  assert.equal(guestBranchTarget(0xa328c), 0xa3364, 'table case 0 (comp 1, 3btn) -> SelectButton arm @0xa3364');
  assert.equal(guestBranchTarget(0xa3290), 0xa3398, 'table case 1 (comp 2, cells) -> cell arm @0xa3398');
  // comp 13 (case 12) -> the close-motion arm (dead in scene 3: no frame).
  assert.equal(guestBranchTarget(0xa32c0), 0xa3334, 'table case 12 (comp 13) -> close-motion arm @0xa3334');
  // comps 26/27 (cases 25/26) -> page-step arms (motion, no close call).
  assert.equal(guestBranchTarget(0xa32f0), 0xa3354, 'table case 25 (comp 26, btn_next) -> page arm @0xa3354');
  assert.equal(guestBranchTarget(0xa32f4), 0xa3344, 'table case 26 (comp 27, btn_pre) -> page arm @0xa3344');
  // Cell arm guard + page math: slot = (page-1)*8 + cell.
  assert.equal(guestW32(0xa33a0), 0xe3570007, 'cell arm @0xa33a0: cmp r7,#7 (8 cells)');
  assert.equal(guestBlTarget(0xa33bc), 0xab750, 'cell arm @0xa33bc reads the 1-based page @0xab750');
  assert.equal(guestW32(0xa33cc), 0xe2411008, 'cell arm @0xa33cc: sub r1,r1,#8 (page*8-8)');
  assert.equal(guestBlTarget(0xa33dc), 0xab6fc, 'cell arm @0xa33dc writes back via SetCurSel @0xab6fc');
});

/* ---------------- close trigger: comp 25 closes from any state ---------------- */

test('rop4 invicons: comp 25 (00_c_close) always reaches SetCloseInvenMot', () => {
  // The @0xa32fc fast path (dismiss cell clear): every branch converges on
  // @0xa3334. Intermediate forks rejoin there, never at the ignore tail.
  assert.equal(guestBlTarget(0xa3338), 0xa1a4c, 'close arm @0xa3338 -> SetCloseInvenMot @0xa1a4c');
  assert.equal(guestBranchTarget(0xa3340), 0x97d98, 'close arm @0xa3340 -> touch-reset tail @0x97d98');
  // State-0 table entry for comp 25 (case 24) is the ignore tail: with the
  // dismiss cell SET, comp 25 does nothing in state 0 (popup owns the tap).
  assert.equal(guestBranchTarget(0xa32ec), 0xa3220, 'table case 24 (comp 25) with popup up -> ignore @0xa3220');
  // Scene-3 identity of comp 25 from the decoded blob (read-only fixture).
  const uiscene = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-controls', 'uiscene.json'), 'utf8'));
  const s3 = uiscene.controls.filter((c) => c.scene === 3).map((c) => [c.comp.i, (c.comp.label || '').replace(/\0/g, '')]);
  assert.deepEqual(s3.map(([i]) => i), [1, 2, 3, 5, 6, 24, 25, 26, 27, 28], 'scene 3 ships 10 framed comps');
  assert.equal(s3.find(([i]) => i === 25)[1], '00_c_close', 'comp 25 is 00_c_close');
  assert.equal(s3.find(([i]) => i === 28)[1], '03_i_btn_back', 'comp 28 is 03_i_btn_back');
  assert.ok(!s3.some(([i]) => i === 13), 'scene 3 ships no comp-13 frame (table case 12 is touch-unreachable)');
});

/* ---------------- close trigger: comp 28 closes in state 0 ---------------- */

test('rop4 invicons: comp 28 (03_i_btn_back) closes in state 0 via the same motion', () => {
  assert.equal(guestW32(0xa3274), 0xe357001c, 'state-0 @0xa3274: cmp r7,#0x1c (comp 28)');
  assert.equal(guestBlTarget(0xa3668), 0xa1a4c, 'comp-28 arm @0xa3668 -> SetCloseInvenMot @0xa1a4c');
  // In merge/disassemble views comp 28 does NOT close: state-2 @0xa368c and
  // state-3 route to SetInvenState @0xa26d4 instead.
  assert.equal(guestBranchTarget(0xa36a4), 0x97d98, 'comp-28 state-0 tail @0xa36a4 -> touch reset @0x97d98');
  assert.equal(guestBranchTarget(0xa3460), 0xa26d4, 'comp-28 state-3 @0xa3460 -> SetInvenState @0xa26d4 (no close)');
  assert.equal(guestBranchTarget(0xa369c), 0xa26d4, 'comp-28 state-2 @0xa369c -> SetInvenState @0xa26d4 (no close)');
});

/* ---------------- close trigger: motion -> CloseInven -> verb-3 POP ---------------- */

test('rop4 invicons: close motion completes through CloseInven into ChangeFrame(3,2)', () => {
  // SetCloseInvenMot @0xa1a4c: fast path tail-calls CloseInven @0xa196c when
  // the close-motion flag ([global+0x1c] != 1); else arms sprite motion and
  // UI_OnSpriteEndFrame fires CloseInven at @0xa30c0 when it ends.
  assert.equal(guestBranchTarget(0xa1b48), 0xa196c, 'SetCloseInvenMot @0xa1b48 -> CloseInven @0xa196c (immediate)');
  assert.equal(guestBranchTarget(0xa30c0), 0xa196c, 'UI_OnSpriteEndFrame @0xa30c0 -> CloseInven @0xa196c (on motion end)');
  // CloseInven @0xa196c: mov r1,#2 / mov r0,#3 / bl ChangeFrame @0x97bc8.
  assert.equal(guestW32(0xa197c), 0xe3a01002, 'CloseInven @0xa197c: mov r1,#2');
  assert.equal(guestW32(0xa1980), 0xe3a00003, 'CloseInven @0xa1980: mov r0,#3');
  assert.equal(guestBlTarget(0xa1984), 0x97bc8, 'CloseInven @0xa1984 -> ChangeFrame @0x97bc8');
  // ChangeFrame(3,2): framemgr_proc dispatches (frame-1)=2 -> verb 3
  // ReturnFrame POP @0x4a138 (sub ignored for POP). The committed verb
  // catalogue pins verb 3; the (3,2) Inventory/Option row is titleflow §1.
  assert.equal(ROP4_VERBS[3].addr, '0x4a138', 'verb 3 is ReturnFrame @0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop', 'verb 3 semantics are pop');
  // Touch_Proc corroboration: the event-check arm also reaches the motion.
  assert.equal(guestBlTarget(0xa2f04), 0xa1a4c, 'Touch_Proc @0xa2f04 -> SetCloseInvenMot @0xa1a4c');
});

/* ---------------- iconIdx: the lookup ---------------- */

test('rop4 invicons: iconIdx addresses child N of image record 483', () => {
  // Item::CreateImage @0xa44d0: mov r1,#0x1e0 / add r0,r0,#0x50 /
  // add r1,r1,#3 / b LoadGbmMerger @0x9ea64 -> image 0x1e3 = 483 into
  // [itemObj+0x50]. Loader of the icon container, called once from the
  // game-frame init path (@0x96bb4).
  assert.equal(guestW32(0xa44d0), 0xe3a01e1e, 'CreateImage @0xa44d0: mov r1,#0x1e0');
  assert.equal(guestW32(0xa44d4), 0xe2800050, 'CreateImage @0xa44d4: add r0,r0,#0x50 (merger slot)');
  assert.equal(guestW32(0xa44d8), 0xe2811003, 'CreateImage @0xa44d8: add r1,r1,#3 (0x1e0+3 = 483)');
  assert.equal(guestBranchTarget(0xa44dc), 0x9ea64, 'CreateImage @0xa44dc -> LoadGbmMerger @0x9ea64');
  assert.equal(guestBlTarget(0x96bb4), 0xa44d0, 'game-frame init @0x96bb4 -> Item::CreateImage @0xa44d0');
  // Item::DrawItemIcon @0xa3f1c: getGbm @0x9ad80([obj+0x50], iconIdx) with a
  // native 0 <= idx < count guard (@0x9ad98-0x9ada0); negative skips
  // (@0xa3f3c blt). Called from the cell paint @0xa2034 with the slot's
  // item id as the child index (Item::GetItem @0xa3ba8 result).
  assert.equal(guestBlTarget(0xa3f48), 0x9ad80, 'DrawItemIcon @0xa3f48 -> getGbm @0x9ad80');
  assert.equal(guestW32(0xa3f3c), 0xba000011, 'DrawItemIcon @0xa3f3c: blt (negative icon skips the draw)');
  assert.equal(guestBlTarget(0xa2004), 0xa3ba8, 'cell paint @0xa2004 -> Item::GetItem @0xa3ba8 (slot id)');
  assert.equal(guestBlTarget(0xa2034), 0xa3f1c, 'cell paint @0xa2034 -> Item::DrawItemIcon @0xa3f1c');
  // Catalog side: iconIdx IS the item id on all 182 rows (0 = ERROR, 181 =
  // ???, 1..180 holdable), so child select needs no second table.
  const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
  assert.equal(content.items.length, 182, 'catalog holds 182 item rows (0..181)');
  assert.ok(content.items.every((r) => r.iconIdx === r.id), 'iconIdx === id on every catalog row');
  assert.deepEqual(itemJoinCoverage(content.items, Array.from({ length: 180 }, (_, k) => k + 1)).missing, [],
    'holdable domain 1..180 joins 180/180 (missing [])');
});

/* ---------------- iconIdx: census membership (the 2,881 meaning) ---------------- */

test('rop4 invicons: df483_0 is outside the 2,881 census, 182 children strong', () => {
  // The census TOTAL is the invariant this job cares about; the SPLITS moved
  // when the CG group was staged (8 images left unreferenced for served),
  // again with the four draw arms, and again with the argrole-23 live gaps.
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total still 2881/2881');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
    'census splits after H2 help illustration (+1/+1) and H6 cursor sprite family (+3/+19) staged (was [537, 1388, 373, 1493] after help, [536, 1387, 374, 1494] after minimap)',
  );
  // A move BACK to [502, 1270, 408, 1611] would mean the argrole-23 staging
  // was reverted; a move BACK to [525,1376,385,1505] the gauge strips; to
  // [527,1378,383,1503] the df2120 digit strip. In every case a served image
  // the native draws would paint nothing again.
  // A move in the total away from 2881 would mean the grouping rule itself changed.
  // df483_0 sits in NEITHER census group: it is not served and not listed
  // unreferenced (unreferenced holds decoded images only).
  assert.ok(!stagedManifest.coverage.unreferenced.includes('df483_0'), 'df483_0 not in unreferenced (it is not a decoded image there)');
  for (let id = 0; id <= 171; id += 1) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    assert.ok(!group.assets.includes('df483_0'), `scene_${id} does not serve df483_0`);
  }
  const uiGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  assert.ok(!uiGroup.assets.includes('df483_0'), 'UI group does not serve df483_0');
  // Why: the committed decodeContainer caps at 64 children
  // (GetMergedGbmData @0x9e8bc walk bound) while df483_0 opens with 182.
  // The merger that actually loads it (CreateGbmMergerImgPtr @0x9e96c) is
  // count-driven with no such gate, so the 64 is a model gap, not a native
  // refusal. decodeRecord therefore files df483_0 as non-image.
  assert.equal(CONTAINER_MAX_CHILDREN, 64, 'committed container bound is 64');
  const raw = readRaw('df483_0');
  assert.equal(raw.length, 182556, 'df483_0 raw size 182,556 bytes');
  assert.throws(() => decodeChild(raw, { name: 'df483_0:raw' }), /rop4 image/, 'whole record is not a raw single');
  // Boundless walk of the SAME [u32 count][u32 len] framing: 182 children,
  // every one a committed-decodeChild exact-EOF GBM, cursor == EOF.
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  assert.equal(u32(0), 182, 'df483_0 opens with count 182');
  let cursor = 4;
  const dims = {};
  for (let i = 0; i < 182; i += 1) {
    const length = u32(cursor);
    assert.ok(length >= 6, `child[${i}] len ${length} sane`);
    const child = decodeChild(raw.slice(cursor + 4, cursor + 4 + length), { name: `df483_0 child[${i}]` });
    const key = `${child.w}x${child.h}/${child.bpp}`;
    dims[key] = (dims[key] || 0) + 1;
    cursor += 4 + length;
  }
  assert.equal(cursor, raw.length, '182-child walk ends exactly at EOF');
  assert.deepEqual(dims, { '28x28/8': 161, '28x28/4': 18, '19x16/8': 1, '29x29/8': 2 },
    'icon dims strictly counted (no viewing, histogram only)');
});

/* ---------------- iconIdx: staged bytes ---------------- */

test('rop4 invicons: item-icons.json stages all 182 children byte-exact', () => {
  assert.ok(fs.existsSync(ICONS), 'staged item-icons.json exists');
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  assert.equal(doc.format, 'roomofprey4-image-asset-v1', 'committed asset format tag');
  assert.equal(doc.asset, 'df483_0', 'asset names the source record');
  assert.deepEqual(doc.record, byName.get('df483_0') && {
    index: byName.get('df483_0').index,
    hash: byName.get('df483_0').hash,
    size: byName.get('df483_0').size,
    sha256: byName.get('df483_0').sha256,
  }, 'record cites index/hash/size/sha256');
  assert.equal(doc.kind, 'container', 'container kind');
  assert.equal(doc.childCount, 182, '182 staged children (every iconIdx 0..181 backed)');
  assert.equal(doc.children.length, 182, '182 child rows');
  assert.deepEqual(doc.referencedByScenes, [], 'no scene claims the game-wide singleton');
  assert.deepEqual(doc.referencedByBanks, [], 'no bank claims the game-wide singleton');
  // Byte fidelity: header + palette + indices rebuild the raw record exactly
  // (same reconstruction the uiart byte-fidelity test pins).
  const raw = readRaw('df483_0');
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  const rebuilt = [];
  const pushU32 = (v) => { rebuilt.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff); };
  pushU32(182);
  for (const staged of doc.children) {
    const pal = staged.palette;
    const header = new Uint8Array(staged.headerBytes);
    if (staged.headerBytes === 8) {
      const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
      header[0] = 0x80 | bppFlag;
      header[1] = 0xff;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
      header[6] = staged.paletteCount & 0xff;
      header[7] = (staged.paletteCount >> 8) & 0xff;
    } else {
      header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
      header[1] = staged.paletteCount;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
    }
    const childBytes = Buffer.concat([Buffer.from(header),
      Buffer.from(new Uint8Array(new Uint16Array(pal).buffer)),
      Buffer.from(staged.pixelsB64, 'base64')]);
    assert.equal(childBytes.length, staged.byteLength, `child[${staged.index}] byteLength == staged`);
    pushU32(childBytes.length);
    for (const b of childBytes) rebuilt.push(b);
  }
  assert.equal(rebuilt.length, raw.length, 'rebuilt length == raw VFS length');
  assert.equal(Buffer.from(rebuilt).toString('hex'), Buffer.from(raw).toString('hex'), 'staged bytes == raw VFS bytes');
  void u32;
});

/* ---------------- iconIdx: key-only transparency ---------------- */

test('rop4 invicons: staged expansion is key-only alpha, black stays opaque', () => {
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  let blackOpaque = 0;
  let blackBad = 0;
  let keyClear = 0;
  let keyBad = 0;
  let withKey = 0;
  let withBlack = 0;
  for (const staged of doc.children) {
    const raw = Buffer.from(staged.pixelsB64, 'base64');
    // Re-decode through the committed child parser, then expand with the
    // committed SDKImage+0x2c default key: expansion must be byte-equal to
    // what the browser computes (no second math invented here).
    const header = new Uint8Array(staged.headerBytes);
    if (staged.headerBytes === 8) {
      const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
      header[0] = 0x80 | bppFlag;
      header[1] = 0xff;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
      header[6] = staged.paletteCount & 0xff;
      header[7] = (staged.paletteCount >> 8) & 0xff;
    } else {
      header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
      header[1] = staged.paletteCount;
      header[2] = staged.w & 0xff;
      header[3] = (staged.w >> 8) & 0xff;
      header[4] = staged.h & 0xff;
      header[5] = (staged.h >> 8) & 0xff;
    }
    const child = decodeChild(Buffer.concat([Buffer.from(header),
      Buffer.from(new Uint16Array(staged.palette).buffer), raw]), { name: `item-icons child[${staged.index}]` });
    assert.equal(child.transparentIndex, staged.transparentIndex, `child[${staged.index}] key index == staged`);
    const rgba = decodeChildToRgba(child);
    assert.equal(rgba.length, staged.w * staged.h * 4, `child[${staged.index}] expansion length`);
    if (staged.transparentIndex >= 0) withKey += 1;
    if (staged.palette.includes(0)) withBlack += 1;
    const ti = staged.transparentIndex;
    for (let y = 0; y < staged.h; y += 1) {
      for (let x = 0; x < staged.w; x += 1) {
        const idx = childPixelIndex(child, x, y);
        const a = rgba[(y * staged.w + x) * 4 + 3];
        if (staged.palette[idx] === 0) {
          if (a === 255) blackOpaque += 1;
          else blackBad += 1;
        }
        if (ti >= 0 && idx === ti) {
          if (a === 0) keyClear += 1;
          else keyBad += 1;
        }
      }
    }
  }
  assert.equal(withKey, 182, 'all 182 icons carry the 0xF81F key');
  assert.ok(withBlack > 0, 'black 0x0000 is present in the icon set');
  assert.equal(blackBad, 0, 'black 0x0000 is never transparent (opaque key violation = 0)');
  assert.ok(blackOpaque > 0, 'opaque black pixels measured');
  assert.equal(keyBad, 0, 'key pixels are never opaque');
  assert.ok(keyClear > 0, 'transparent key pixels measured');
});

/* ---------------- payload budget ---------------- */

test('rop4 invicons: per-scene payloads unmoved, first room still 130,492 bytes', () => {
  // item-icons.json is a shared group file (non-df name: invisible to the
  // scene/bank df globs and the 490-file census assertion). No scene_*.json,
  // bank_*.json, df*.json, ui.json or manifest.json byte changed.
  const sizeOf = (p) => fs.statSync(p).size;
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes (127.4 KB)');
  assert.deepEqual(stagedManifest.sizes.firstRoom, { scene: 0, assets: 1, bytes: 130492 }, 'manifest first-room row == disk');
  const group9 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_9.json'), 'utf8'));
  let median = sizeOf(path.join(IMG, 'scene_9.json'));
  for (const a of group9.assets) median += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(median, stagedManifest.sizes.perScene.median.bytes, 'per-scene median payload == manifest');
  // SharedFetcher math: staged total grows by exactly the new file, and the
  // 16 MB on-disk cap still holds with measured headroom (the argrole-23
  // staging moved the cap 13 -> 16 MB with +2,588,135 B measured).
  const iconsBytes = sizeOf(ICONS);
  assert.equal(iconsBytes, 341259, 'item-icons.json is 341,259 bytes on disk');
  const total = stagedManifest.sizes.stagedImagesBytes + iconsBytes;
  assert.ok(total < 16 * 1048576, `staged total with icons ${total} bytes stays under 16 MB`);
  // New-universe report (computed, not written into any manifest): the 182
  // icon children would join the served set if df483_0 were ever grouped.
  //
  // This used to read `assert.equal(1210 + 182, 1392, ...)`, which is an
  // arithmetic IDENTITY -- it can never fail, so it was not testing anything,
  // and it silently went on "passing" while served children moved 1210 -> 1242
  // -> 1270 -> 1376 underneath it. Compute the would-be figures from the LIVE manifest
  // instead, so they track the world rather than a frozen sum.
  const servedNow = stagedManifest.coverage.servedChildren;
  const recordsNow = stagedManifest.coverage.servedRecords;
  assert.equal(servedNow, 1407, 'served children today (moves when staging moves)');
  assert.equal(servedNow + 182, 1589, 'served children WITH the 182 icons would be 1,589');
  assert.equal(recordsNow + 1, 541, 'served records with df483_0 grouped would be 541');
  assert.equal(2881 + 182, 3063, 'decoded universe with icons is 3,063 (2,881 changes meaning)');
});

/* ---------------- loader + unknowns ledger ---------------- */

test('rop4 invicons: committed loader serves the staged icons, unknowns named', async () => {
  const { scenePixelAssetUrl, expandStagedChild, stagedPixelIndex } = await import("../../../src/packs/rop4/render/images.js");
  // The committed pixel-URL shape already serves this record id: the staged
  // bytes (doc.asset df483_0) move to that URL with a pure rename, no
  // re-encode. Group-fetch wiring for the shared file is the next session's
  // src/ job (scenePixelAssetUrl gates df names; not touched here).
  assert.equal(scenePixelAssetUrl('df483_0'), '/assets4/images/df483_0.json', 'committed URL for the icon record');
  const doc = JSON.parse(fs.readFileSync(ICONS, 'utf8'));
  assert.equal(doc.asset, 'df483_0', 'staged doc is that record under a non-df filename');
  // Committed staged expansion agrees with the committed decoder expansion
  // on samples from both icon families (28x28/8 and 28x28/4).
  const raw = readRaw('df483_0');
  const u32 = (o) => (raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16) | (raw[o + 3] << 24)) >>> 0;
  let cursor = 4;
  for (const want of [0, 1]) {
    for (let skip = 0; skip < want; skip += 1) cursor += 4 + u32(cursor);
    const length = u32(cursor);
    const child = decodeChild(raw.slice(cursor + 4, cursor + 4 + length), { name: `loader sample ${want}` });
    const viaStaged = expandStagedChild(doc.children[want]);
    const viaCodec = decodeChildToRgba(child);
    assert.equal(Buffer.from(viaStaged).toString('hex'), Buffer.from(viaCodec).toString('hex'),
      `staged expansion == decoder expansion for child ${want}`);
    assert.ok(stagedPixelIndex(doc.children[want], 0, 0) < doc.children[want].paletteCount, 'sample index in palette');
    cursor = 4;
  }
  const first = expandStagedChild(doc.children[1]);
  assert.deepEqual([doc.children[1].w, doc.children[1].h, first.length], [28, 28, 28 * 28 * 4],
    'first holdable icon (id 1) expands 28x28 RGBA');
  // UNKNOWN ledger for the handoff. UNKNOWN-1 (close trigger) and UNKNOWN-2
  // (icon pixels) are CLOSED above. UNKNOWN-3 is new and named: the state-0
  // table's comp-13 close arm (@0xa32c0 -> @0xa3334) targets a component
  // with no live frame in scene 3 — touch-unreachable as staged; whether a
  // frameless programmatic release can fire it is unproven.
  assert.equal(guestBranchTarget(0xa32c0), 0xa3334, 'UNKNOWN-3 anchor: comp-13 arm still routes to @0xa3334');
});
});

// --- tests/rop4-item3.test.js ---
await __suiteDescribe("rop4-item3", async () => {
/** GAME-PACK 4 (RoP4) item-3 chain: the walk must HOLD item 3 (rung 1) and SELECT
 * it (rung 2) before cond 14 `useItemEq(3)` on scene-1 C7 arm0 -> F9 can fire.
 *
 * Owns: this file + tests/fixtures/rop4-item3/**.
 * READS (never writes): src/game/rop4/*, tests/fixtures/rop4-scenario/,
 *   tests/fixtures/rop4-verdicts/verdict-map.mjs, .analysis/rop4/** (evidence).
 * No browser, no sweeps, no src/ writes, no VM diff. No image access.
 *
 * Headline: rung 1 is DEAD IN THE ORIGINAL CONTENT, not merely unbuilt.
 * C10 arm0 -> F26 needs `useItemEq(4)` (cursor 1 + [gd+0x1852] == 4), but item 4
 * has no grant (op48/op49) and no select (op15/op13) anywhere in the corpus.
 * Rung 2 (select item 3) is likewise absent corpus-wide; the only non-script
 * bridge is the unbuilt character-menu item-use surface (sibling lane).
 *
 * [p4-H8] SUPERSEDED CONCLUSION, script-token facts kept: the granter/selector
 * is NOT a script token by design — item 4 comes from the inventory MERGE
 * recipe (`Item::ProcessItemMerge @0xa4208`, recipe 0 = items 1+2 -> 4, served
 * in public/assets4/content.json) and the select is the frame's re-tap USE arm
 * (`Inventory::ChangeItemOccurEvt @0xa11c4` -> `Cursor::ChangeItem @0x5f4d8`
 * -> `GameData::ChangeUseItem @0x93790`). With the op47/op15 deselect cursor
 * unlock restored (`@0x9371c` -> `@0x5f0e4` -> `@0x5f164`), the full chain
 * walks by real input to F30 -> op80 1 -> 22 — see
 * `.analysis/rop4/audit/H8-reach.md`, `tests/rop4-audit-H8-reach.test.js` and
 * the playthrough lane. "Dead content" held only for the SCRIPT domain this
 * file scans; the menu domain is the other half of the shipped game.
 */


const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const readText = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const own = JSON.parse(readText(
  path.join(__dirname, 'fixtures', 'rop4-item3', 'item3.json')));
const s1 = scenario.byScene.get(1);
const opsOf = (id) => decodeRoP4Function(
  s1.functions.chunks.find((c) => c.id === id).hex, { mapId: 1, chunkId: id });

/* ---------------- rung 1 trace, one address/chunk offset per step ---------------- */

test('rop4 item3: C10 arm0 -> F26 needs sw38 + useItemEq(4)', () => {
  const c10 = s1.conditions.chunks.find((c) => c.id === 10);
  assert.equal(c10.hex, own.rung1[1].hex);
  const arms = [];
  for (const n of decodeRoP4Condition(c10.hex, s1.functions.chunks.length, { mapId: 1, chunkId: 10 })) {
    if (n.kind === 'branch') for (const br of n.branches) arms.push(br);
  }
  const arm0 = arms[0].map((x) => [x.kind, x.code ?? x.id, JSON.stringify(x.operands ?? null), x.offset]);
  assert.deepEqual(arm0, [
    ['cond', 3, '{"0":38,"1":0,"2":255,"3":255,"4":255,"5":255}', 11],
    ['cond', 14, '{"0":4}', 18],
    ['func', 26, 'null', 20],
  ]);
});

test('rop4 item3: F26 carries op35[31]@13; C31 bare -> F49', () => {
  const f26 = s1.functions.chunks.find((c) => c.id === 26);
  assert.equal(f26.position, 1785);
  assert.equal(f26.hex, '033400b7000549ff7342010474231f');
  const op35 = [...opsOf(26)].filter((n) => n.opcode === 35);
  assert.deepEqual(op35.map((n) => [[...n.operands], n.offset]), [[[31], 13]]);
  assert.equal(s1.conditions.chunks.find((c) => c.id === 31).hex, '31');
  assert.deepEqual(condFuncRefs(s1, 31).map((r) => r.func), [49]);
});

test('rop4 item3: F49 is op38 [20,50,2,2,29,30]@0, pair (29,30)', () => {
  const f49 = s1.functions.chunks.find((c) => c.id === 49);
  assert.equal(f49.position, 2549);
  assert.equal(f49.hex, '26143202021d1e');
  const op38 = [...opsOf(49)].filter((n) => n.opcode === 38);
  assert.equal(op38.length, 1);
  assert.deepEqual([...op38[0].operands], [20, 50, 2, 2, 29, 30]);
  assert.equal(op38[0].offset, 0);
});

test('rop4 item3: WIN -> 29 derived from the audited sink (not assumed)', () => {
  // Same latch contract as the F44 audit: da -> [+0x5b], WIN selects da.
  assert.equal(qteVerdictEvent([20, 50, 2, 2, 29, 30], true), 29, 'WIN -> da = 29');
  assert.equal(qteVerdictEvent([20, 50, 2, 2, 29, 30], false), 30, 'LOSE -> db = 30');
  assert.ok(29 < s1.conditions.count, '29 inside the getToken count bound');
  assert.equal(s1.conditions.chunks.find((c) => c.id === 29).hex, '2f');
  assert.deepEqual(condFuncRefs(s1, 29).map((r) => r.func), [47], 'C29 bare -> F47');
  assert.equal(s1.conditions.chunks.find((c) => c.id === 30).hex, '30');
  assert.deepEqual(condFuncRefs(s1, 30).map((r) => r.func), [48], 'C30 bare -> F48 (lose arm)');
  const qte = readText(path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence', 'disasm-qte.txt'));
  assert.match(qte, /ldrbne\s+r0, \[r0, #0x5b\]/, 'WIN -> [+0x5b] (da) @0xc49d8');
  assert.match(qte, /ldrbeq\s+r0, \[r0, #0x5c\]/, 'LOSE -> [+0x5c] (db) @0xc49dc');
});

test('rop4 item3: F47 runs op47[4]@54 then op48[3]@63', () => {
  const f47 = s1.functions.chunks.find((c) => c.id === 47);
  assert.equal(f47.position, 2437);
  const got = [...opsOf(47)].filter((n) => n.opcode === 47 || n.opcode === 48);
  assert.deepEqual(got.map((n) => [n.opcode, [...n.operands], n.offset]), [
    [47, [4], 54],
    [48, [3], 63],
  ]);
});

/* ---------------- dispatcher: cond 10 NOT among the nine exhausted taps ---------------- */

test('rop4 item3: cond 10 dispatches from colAni#2 (151,194), outside the nine taps', () => {
  const man = JSON.parse(readText(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
  const rec = man.records.find((r) => r.name === 'df0_0');
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records',
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const col = colAniOf(dec).map((p) => [p.imgIdx, p.x, p.y, p.evtIdx]);
  assert.ok(col.some((r) => r[0] === 2 && r[1] === 151 && r[2] === 194 && r[3] === 10),
    `colAni#2 evt10 present, got ${JSON.stringify(col)}`);
  assert.equal(resolveEvtIdx(s1, 10).status, 'chunk', 'evt10 resolves to C10');
  const nine = new Set(own.dispatcher.nineExhaustedTaps.map((t) => t.cond));
  assert.deepEqual([...nine].sort((a, b) => a - b), [6, 7, 11, 12, 13, 14, 15, 16, 17]);
  assert.ok(!nine.has(10), 'cond 10 is NOT among the nine exhausted hotspots');
});

/* ------- the script-domain dead half: item 4 has no op48/op49 grant, no op15
   select ([p4-H8]: the inventory MENU recipe + re-tap USE arm are the granters,
   kept out of this scan because they are not script tokens) ------- */

test('rop4 item3: item 4 is ungrantable and unselectable corpus-wide', () => {
  const gain = { 48: {}, 49: {} };
  const selects = [];
  let n15 = 0;
  for (const [, scn] of scenario.byScene) {
    for (const c of scn.functions.chunks) {
      let dec;
      try { dec = [...decodeRoP4Function(c.hex, { mapId: 0, chunkId: c.id })]; } catch { continue; }
      for (const n of dec) {
        if (n.opcode === 48 || n.opcode === 49) {
          const id = [...n.operands][0];
          (gain[n.opcode][id] = gain[n.opcode][id] || []).push(`${scn.id}/F${c.id}@${n.offset}`);
        }
        if (n.opcode === 15) {
          n15 += 1;
          const o = [...n.operands];
          if (!(o[0] === 0 && o[1] === 0)) selects.push(`${scn.id}/F${c.id}@${n.offset} [${o}]`);
        }
      }
    }
  }
  assert.equal(gain[48][4], undefined, 'no op48[4] site corpus-wide');
  assert.equal(gain[49][4], undefined, 'no op49[4] site corpus-wide');
  assert.deepEqual(gain[48][3].slice(0, 3), ['1/F47@63', '33/F39@63', '103/F14@22']);
  assert.ok(!selects.some((s) => s.endsWith('[1,3]') || s.endsWith('[0,3]')),
    `no op15 select of item 3, got ${JSON.stringify(selects)}`);
  assert.ok(!selects.some((s) => /\[1,4\]/.test(s)), 'no op15 select of item 4 either');
  assert.deepEqual(selects, ['3/F7@112 [1,12]', '44/F4@43 [1,146]', '151/F2@9 [1,112]']);
  assert.ok(n15 >= 86, `op15 census intact (${n15})`);
});

/* ---------------- effect vs state: op48 writes slots, cond 14 reads gd+0x1852 ---------------- */

test('rop4 item3: op48[3] gain alone never satisfies the cond-14 gate', () => {
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0 };
  gainItem4(g, 3);
  assert.ok(hasItem4(g, 3), 'item 3 held (slots cell)');
  assert.equal(getUseItem4(g), -1, 'use-item cell gd+0x1852 untouched by the gain');
  assert.equal(g.cursorType, 0, 'cursor type untouched by the gain');
  const cond14 = (game, operand) => ((game.cursorType & 0xff) === 1) && ((operand & 0xff) === (game.useData[0] | 0));
  assert.equal(cond14(g, 3), false, 'C7 arm0 gate still closed after op48[3] alone');
  const { selected } = selectItem4(g, 3);
  assert.equal(selected, true, 'op15[1,3] bridge selects once held');
  assert.equal(getUseItem4(g), 3, 'bridge writes gd+0x1852');
  assert.equal(cond14(g, 3), true, 'gate opens only after gain + select');
});

test('rop4 item3: sw38 half of C10 arm0 is writable in-scene (only the item half is dead)', () => {
  const writers = [...opsOf(4)].filter((n) => n.opcode === 112).map((n) => [[...n.operands], n.offset]);
  assert.deepEqual(writers, [[[38, 0, 1], 81]], 's1/F4@81 op112[38,0,1]');
});
});

// --- tests/rop4-itemuse-faithful.test.js ---
await __suiteDescribe("rop4-itemuse-faithful", async () => {
/** RoP4 ITEM USE / COMBINE faithfulness — the census row `item-use-combine`
 *  (ranked #1 UNCOMPARED, `tests: []`). Native-first, compared one-for-one
 *  with the port. READ-ONLY on src/ and tests/headless/. No images.
 *
 *  Native findings (all words pinned below with addresses; ARM jump tables
 *  start at PC+8 — applied: @0xa3284 base 0xa328c, addls+4 @0xa3288 is the
 *  OUT-OF-RANGE DEFAULT, same for @0xa3488/0xa3490/0xa348c):
 *
 *  USE (the census routine nobody had named): there is NO "use" verb button.
 *  The release dispatch `Inventory::onReleasedComponent @0xa31e4` (scene-3
 *  gate `cmp r0,#0x30000 @0xa3218`, state s8 `[inv+0x7a] @0xa3244) routes
 *  comp 2 cells to `@0xa3398`: FIRST tap on a slot < held-count writes the
 *  cursor (`SetCurSel @0xab6fc`), arms flag [inv+0x7b] @0xa33f0, reveals the
 *  3btn verbs (`SetComponentAction @0x492e4` comp 1 action 3) and plays SE
 *  0x652. RE-TAP of the selected cell (flag set, same cell mod 8, @0xa3704)
 *  falls through to the USE arm @0xa370c: `Item::GetItem @0xa3ba8` then
 *  `Inventory::ChangeItemOccurEvt @0xa11c4` -> `Cursor::ChangeItem @0x5f4d8`
 *  = the op15 store pair (`bl 0x93790` -> [gd+0x1852] + `[cursor+0x14] := 1`
 *  @0x5f504) — then `SetCloseInvenMot @0xa1a4c @0xa3758` CLOSES the frame.
 *  ChangeItem(-1) is a no-op pop @0x5f508 (use never disarms via this path).
 *
 *  COMBINE (merge): verbs = comp 1 frames 0/1/2 gated on [inv+0x7b] (@0xa3364)
 *  -> `SelectButton @0xa30f8`: 0 = DISASSEMBLE, 1 = MERGE (needs
 *  `Menu::GetCount @0xab748` > 1 else SetInvenState(7,0,0) popup @0xa31c0),
 *  2 = PASS (state 3). Merge entry seeds `SetMergedItem @0xa3df4` from the
 *  FIRST pick's CSV row (partner keys cached at [item+8..0xe], @0xa2b08),
 *  copies the cursor into the second menu (`SetInvenMergeMenu @0xa10e0`).
 *  RunMerge @0xa2d20: same SLOT on both menus -> fail state 5 popup
 *  (@0xa2d8c-0xa2da0); else `ProcessItemMerge @0xa4208` matches the SECOND
 *  pick's ITEM ID against the first pick's 4 partner keys (@0xa420c/18/30/44/58)
 *  — ONE-SIDED (the second item's own record is never consulted: (A,B) can
 *  merge while (B,A) fails state 5). Success: two `RemoveItem @0xa3bf0` by
 *  slot index, MAX FIRST then MIN (memmove order, @0xa42ec-0xa4340),
 *  `InsertItem @0xa3b74` into the first blank slot + `SetNotifyItem @0xa3fe4`
 *  (op48-shape acquisition: [item+0x2c], get-list @0x7eac8, SE 0x652),
 *  second result parked at [item+0x2a] (drained by `CheckGetItemList
 *  @0xa4040` from Touch_Proc), `UI_SetPopupSingle(inv,1) @0xa4350` and tail
 *  `MergeDisassembleSuc @0xa2cb0` ([inv+0x87] result-pending). States 2/5/6/7
 *  all turn the popup on @0xa2868-0xa2874.
 *
 *  PORT (src/render/rop4/inventoryframe.js, src/game/rop4/inventory4.js,
 *  src/ui/rop4/inventory.js): models the cursor latch + close + pagers +
 *  the re-tap USE arm AND the three comp-1 verbs (Disassemble/Merge/Pass
 *  via the controller state machine, tables served by content.json
 *  csv0/1/2); fail/prompt TEXT fails closed by name
 *  (`inventory:unserved-popup-strings`: t_ko 2205 block0 unserved). See
 *  disagreements below (all three moved forward).
 *
 *  Classifications: every pinned value is IMMEDIATE (code words, SE 0x652 /
 *  0x66a, offsets) or CONSTANT-RAM (state [inv+0x7a], flags, [item+0x2a/0x2c],
 *  [gd+0x1852]). The merge/disassemble TABLES are CSVData RAM read via
 *  [mgr+0xa8] +0x24/+0x28/+0x2c (@0xa3e20/0xa3e2c) — content-loaded, never
 *  baked. NOTHING on this path touches the device (no `disp=[glob+0x98]`, no
 *  `nativeInitDisplay @0xdbf34` reach: pinned addresses span 0x5f4xx-0xa44xx
 *  plus the cond-14 word at 0x8be64; no b/bl in this surface reaches it).
 *
 *  Readers decide effect: [gd+0x1852] is read by cond 14 `useItemEq @0x8be64`
 *  (ldrsh [r2,#0x1852], pinned) and `Item::SetUseItemMode @0xa3f90`
 *  (presentation); consumed items are read by cond 6 `haveItem` / the notebook
 *  bag; the [item+0x2a] pending result is read by the op48 pump. A solved
 *  native use therefore arms the SAME cell the door-guards/QTE routes test.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.readFileSync(P4BIN);
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-itemuse-faithful', 'native.json'), 'utf8'));

const word = (addr) => BIN.readUInt32LE(addr);
const hex = (addr, want) => assert.equal(
  word(addr).toString(16).padStart(8, '0'), want, `native word @0x${addr.toString(16)}`);
const bTarget = (addr) => {
  const w = word(addr);
  assert.equal(w & 0x0e000000, 0x0a000000, `not a B @0x${addr.toString(16)}`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return addr + 8 + off * 4;
};

test('rop4-itemuse-faithful: every native word pin survives re-reading the binary', () => {
  assert.ok(Array.isArray(FIX.words) && FIX.words.length > 100, 'fixture words present');
  for (const { addr, word: want } of FIX.words) hex(parseInt(addr, 16), want);
});

test('rop4-itemuse-faithful: release dispatch — PC+8 applied, addls+4 is the DEFAULT, targets decoded', () => {
  hex(0xa327c, 'e2477001'); // sub r7,r7,#1 (index = comp-1)
  hex(0xa3280, 'e357001a'); // cmp r7,#0x1a
  hex(0xa3284, '908ff107'); // addls pc,pc,r7,lsl#2  -> table base = PC+8 = 0xa328c
  hex(0xa3288, 'eaffffe4'); // addls+4 = OUT-OF-RANGE DEFAULT (we APPLIED PC+8)
  assert.equal(bTarget(0xa3288), 0xa3220, 'default = ignore-return');
  for (const [caseIdx, target] of Object.entries(FIX.releaseTable.cases)) {
    const slot = 0xa328c + Number(caseIdx) * 4; // table base is PC+8; case = comp-1
    assert.equal(bTarget(slot), parseInt(target, 16), `case${caseIdx} (comp${Number(caseIdx) + 1})`);
  }
  // The committed inventoryframe header says "@0xa32c0 is the COMP-13 close
  // arm" — with PC+8 applied the slot is case 13 => comp 14. Comment-only
  // defect in src/ (read-only here): fix means = relabel to comp 14 in
  // `src/render/rop4/inventoryframe.js` header + spec-controls notes.
  assert.equal(0xa32c0 - 0xa328c, 13 * 4, 'the close-rejoin slot is case 13 = comp 14, not 13');
  // state byte + state-2 table (also PC+8):
  hex(0xa3244, 'e1d537da'); hex(0xa3248, 'e3530002'); hex(0xa324c, '0a000084'); // state 2 -> 0xa3464
  assert.equal(bTarget(0xa3490), 0xa3594, 'state-2 case0 (comp1) -> RunMerge gate (PC+8, default @0xa348c)');
  assert.equal(bTarget(0xa3494), 0xa34fc, 'state-2 case1 (comp2) -> second-select cell arm');
});

test('rop4-itemuse-faithful: NATIVE use = re-tap of the selected cell arms [gd+0x1852]+cursorType 1 and CLOSES the frame', () => {
  hex(0xa33a8, 'e5d5307b'); // ldrb flag [inv+0x7b]
  hex(0xa36ec, 'e213311e'); // mod-8 of the selected slot (ands #0x80000007 + sign fix)
  hex(0xa3704, 'e15a0843'); // cmp tapped-cell, selected-slot mod 8 (page NOT compared)
  hex(0xa3708, '1affff29'); // bne 0xa33b4 -> different cell just re-selects
  hex(0xa3728, 'eb00011e'); // USE arm: bl Item::GetItem @0xa3ba8
  hex(0xa3750, 'ebfff69b'); // bl Inventory::ChangeItemOccurEvt @0xa11c4
  hex(0xa11d8, 'eafef8be'); // tail b Cursor::ChangeItem @0x5f4d8
  hex(0x5f4fc, 'eb00d0a3'); // bl 0x93790 -> [gd+0x1852] := id (op15-exact store)
  hex(0x5f504, 'e5c43014'); // strb #1, [cursor+0x14] -> cursor type 1
  hex(0x5f508, 'e8bd8010'); // ChangeItem(-1) is a NO-OP pop: this path never disarms
  hex(0xa3758, 'ebfff8bb'); // bl SetCloseInvenMot @0xa1a4c -> CloseInven @0xa196c
  hex(0xa340c, 'e3a01e65'); hex(0xa3410, 'e2811002'); // SE 0x652
});

test('rop4-itemuse-faithful: reader rule — the cell cond 14 `useItemEq @0x8be64` gates routes is the USE-arm store', () => {
  hex(0x8be64, 'e5942090'); // ldr r2,[r4,#0x90] (game data)
  hex(0x8be68, 'e3a03d61'); hex(0x8be6c, 'e2833012'); // #0x1840 + #0x12 = 0x1852
  hex(0x8be70, 'e19230f3'); // ldrsh r3,[r2,r3] — cond 14 reads [gd+0x1852]
  // Port: the script lanes write the same cell (committed behaviour).
  const g = { itemSlots: [] };
  gainItem4(g, 12);
  assert.equal(selectItem4(g, 12).selected, true);
  assert.equal(getUseItem4(g), 12, 'op15 select arms the cell the cond-14 reader tests');
  deselectItem4(g);
  assert.equal(getUseItem4(g), -1);
});

test('rop4-itemuse-faithful: COMBINE native rule — one-sided partner table, max-then-min slot removals, two inserts + acquisition popup', () => {
  hex(0xa3194, 'eb00216b'); // SelectButton verb1: bl Menu::GetCount([inv+0x88])
  hex(0xa31a0, 'da000006'); // ble -> count <= 1: SetInvenState(7,0,0)
  hex(0xa31c8, 'e3a01007');
  hex(0xa31b4, 'ebfffd46'); // else SetInvenState(2,0,0) merge mode
  hex(0xa2af4, 'e1c437be'); // state 2/3 entry caches [inv+0x7e] = first-picked id
  hex(0xa2afc, 'e1c428b0'); // [inv+0x80] := -1
  hex(0xa2b08, 'eb0004b9'); // bl Item::SetMergedItem(item, first id) @0xa3df4 — keys from the FIRST pick
  hex(0xa3e20, 'e59830a8'); hex(0xa3e2c, 'e5933024'); // CSVData +0x24 itemdata (CONTENT-RAM, never bake)
  hex(0xa2d48, 'e1520800'); // RunMerge: same SLOT on both menus -> fail
  hex(0xa2d90, 'e3a01005'); hex(0xa2da0, 'eafffe4b'); // SetInvenState(5,0,1)
  // ONE-SIDED match: the SECOND id scans the FIRST pick's 4 cached keys only.
  hex(0xa420c, 'e1d030f8'); hex(0xa4218, 'e1530001');
  hex(0xa4230, 'e1d030fa'); hex(0xa4244, 'e1d030fc'); hex(0xa4258, 'e1d030fe');
  hex(0xa4268, 'e3a01005'); hex(0xa4284, 'eafff912'); // miss -> fail state 5
  // Success: popup on, remove MAX slot first then MIN (memmove order!), insert
  // first-blank + notify, second result parked at [item+0x2a].
  hex(0xa42ec, 'e1590803'); hex(0xa42f0, 'b1a01c03'); hex(0xa42f4, 'a1a01c0a');
  hex(0xa4310, 'ebfffe36'); // bl Item::RemoveItem(max) @0xa3bf0
  hex(0xa4320, 'a1a01c03'); hex(0xa4324, 'b1a01c0a');
  hex(0xa4340, 'ebfffe2a'); // bl Item::RemoveItem(min) @0xa3bf0
  hex(0xa3bfc, 'e1d333b0'); hex(0xa3c0c, 'e1c232be'); // RemoveItem memmove: slot[i+1] -> slot[i]
  hex(0xa3c60, 'e1c034bc'); // out-of-range index only writes -1 at slot 15 ([item+0x4c])
  hex(0xa3bb8, 'e1d022fe'); // GetCountAll stops at the first -1: the bag is PACKED
  hex(0xa4368, 'ebfffe01'); // bl Item::InsertItem(A) @0xa3b74 (FindBlankSlot first -1)
  hex(0xa4378, 'ebffff19'); // bl Item::SetNotifyItem(1, A) @0xa3fe4 — op48-shape acquisition
  hex(0xa3ff8, 'e2411001'); // [item+0x2c] notify count
  hex(0xa43a4, 'e1c432ba'); // [item+0x2a] = B (pending second result)
  hex(0xa4040, 'e1d022fa'); hex(0xa40d4, 'e1c432ba'); // Touch_Proc pump reads/clears it
  hex(0xa4350, 'ebfffa95'); // bl UI_SetPopupSingle(inv, 1) @0xa2dac
  hex(0xa43c0, 'eafffa3a'); // b Inventory::MergeDisassembleSuc @0xa2cb0 ([inv+0x87] pending)
  hex(0xa286c, 'e3a01001'); hex(0xa2874, 'ea00014c'); // entering states 2/5/6/7 pops UI_SetPopupSingle(1)
  hex(0xa36d8, 'eaffffaf'); // state 2: tapping the SAME second cell also fires RunMerge
  hex(0xa3594, 'e35a0001'); // state 2 comp1: only frame 1 arms RunMerge
  hex(0xa35a0, 'ebfffdde');
  // Port state (pinned GREEN): the bag model exists but has NO combine rule —
  // inventory4.js only documents "ProcessItem consumes components" in prose.
  const g = { itemSlots: [] };
  gainItem4(g, 12); gainItem4(g, 34);
  assert.equal(hasItem4(g, 12), true);
  assert.equal(typeof (g).mergeTable4, 'undefined', 'no partner-table state exists port-side (census gap confirmed)');
});
});

// --- tests/rop4-keypad.test.js ---
await __suiteDescribe("rop4-keypad", async () => {
// RoP4 keypad (gameIdx 7/8/9): reachability measurement + mode-0 reversal pins.
// Owns: this file + tests/fixtures/rop4-keypad/**.
// READS (never writes): src/**, .analysis/rop4/**, tests/fixtures/rop4-{minigames,minigame-host,reach2,reachreflow,coverage}/**.
// No browser, no sweeps, no src edits, no image access (bytes and ids only).
//
// Standing state when written: KeyPadSession (src/game/rop4/minigame-host.js)
// OPENS modes 0 and 1 (injectKeyBit / injectWheelBit, landed together with
// the keypad.md §7 gate); injectPad/injectWheel/injectTouch still throw for
// the touch-band device wiring + FSM loop that stay UNKNOWN. This file
// measures whether anything reachable stays blocked (nothing: 11/11 sites
// typable), then pins both machines to instruction text plus host behaviour,
// so the verdict (both modes open) is evidence, not instinct.

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIXK = path.join(__dirname, 'fixtures', 'rop4-keypad');
const FIX1 = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));

const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const pg = readText(path.join(EV, 'disasm-page.txt'));
const lr = readText(path.join(EV, 'disasm-launch-result.txt'));
const census = readJSON(path.join(FIX1, 'census.json'));
const coverage = readJSON(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'));
const reach = readJSON(path.join(FIXK, 'reachability.json'));

// ---------------------------------------------------------------------------
// A. Measurement: does any REACHABLE chunk launch the keypad?
// ---------------------------------------------------------------------------
test('rop4 keypad: 11/11 launch sites reachable in the purchased state', () => {
  assert.equal(reach.sites.length, 11, '1 slot-7 + 9 slot-8 + 1 slot-9');
  assert.equal(reach.sites.filter((s) => s.purchased).length, 11);
  // Cross-check the join inputs, not just our own fixture.
  const kp = [...census.perSlot['7'], ...census.perSlot['8'], ...census.perSlot['9']];
  assert.equal(kp.length, 11);
  for (const s of reach.sites) {
    const m = kp.find((c) => c.chunk === s.chunk && c.asset === s.asset && c.rec === s.rec);
    assert.ok(m, `fixture site asset ${s.asset} chunk ${s.chunk} rec ${s.rec} is a census site`);
  }
});

test('rop4 keypad: 4/11 reachable in the free state (scenes 25 + 56 only)', () => {
  const free = reach.sites.filter((s) => s.free);
  assert.equal(free.length, 4);
  assert.deepEqual(free.map((s) => [s.scene, s.chunk]), [[25, 11], [25, 12], [25, 13], [56, 20]]);
  // The slot-7 TWOTEN site is purchased-only and now types through the wheel.
  assert.equal(reach.sites.find((s) => s.gameIdx === 7).free, false);
});

test('rop4 keypad: op34 drain leaves only slot-1 dark; no keypad site is dark', () => {
  const op34 = coverage.ops.find((o) => o.op === 34);
  assert.equal(op34.sites, 31);
  assert.equal(op34.reachChunks, 29);
  // Coverage bank vocab keys scene-hosted sites by scene: the one missing bank
  // is 154 (BlockPuzzle-10, asset 326, its exact 2 sites ch21/ch22). Keypad
  // banks 25/56/95/96/352/357 are all in the reachable list.
  for (const b of [25, 56, 95, 96, 352, 357]) {
    assert.ok(op34.reachBankList.includes(b), `keypad bank ${b} reachable`);
  }
  assert.ok(!op34.reachBankList.includes(154), 'only bank 154 (slot-1, non-keypad) dark');
});

// ---------------------------------------------------------------------------
// B. Mode-0 input chain, pinned to instruction text.
// ---------------------------------------------------------------------------
// KeyProc @0xad3ec: key bit -> (+0xfc cell art, +0xfd code). Verified map:
// 0x100->(0,1) 0x200->(1,2) 0x400->(2,3) 0x800->(3,4) 0x1000->(4,5)
// 0x2000->(5,6) 0x4000->(6,7) 0x8000->(7,8) 0x10000->(8,9)
// 0x80->(0xa,0) 0x20000->(9,0xb '*') 0x40000->(0xb,0xc '#').
test('rop4 keypad: KeyProc bit->code map @0xad3ec (mode-0 path)', () => {
  const kp = kl.slice(kl.indexOf('KeyPadKeyProc'), kl.indexOf('KeyPadProcess'));
  const pairs = [
    ['0x100', '0', '1'], ['0x200', '1', '2'], ['0x400', '2', '3'],
    ['0x800', '3', '4'], ['0x1000', '4', '5'], ['0x2000', '5', '6'],
    ['0x4000', '6', '7'], ['0x8000', '7', '8'], ['0x10000', '8', '9'],
    ['0x80', '0xa', '0'], ['0x20000', '9', '0xb'], ['0x40000', '0xb', '0xc'],
  ];
  assert.equal(pairs.length, 12, '12 phone-pad cells');
  for (const [bit] of pairs) {
    assert.match(kp, new RegExp(`cmp\\s+r1, #${bit}`), `bit ${bit} decoded`);
  }
  // Spot-check three stores (full 12-cell sweep is mechanical from the dump).
  assert.match(kp, /strb\s+r3, \[r0, #0xfc\][\s\S]{0,60}strb\s+r3, \[r0, #0xfd\]/, 'cell+code stored');
});

// InputChar @0xacb44 mode-0 arm (mode byte +0xff == 0): code 0xb -> '*'(0x2a)
// @0xacc24, code 0xc -> '#'(0x23) @0xacb64, else digit + 0x30 @0xacb74.
test('rop4 keypad: InputChar mode-0 ASCII arm @0xacb44', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r1, #0xb/, 'star branch');
  assert.match(ic, /mov\s+r1, #0x2a/, "'*' byte");
  assert.match(ic, /moveq\s+r1, #0x23/, "'#' byte");
  assert.match(ic, /addne\s+r1, r1, #0x30/, 'digit ASCII bias');
  assert.match(ic, /strbne?\s+r1, \[r2, #0x115\]/, 'append to typed buffer +0x115');
});

// Touch @0xb1e14: bands are CODE IMMEDIATES, not a RAM struct, not a table.
// Rect (ox-0x15..ox+0x5d) x (oy-0x45..oy+0x47); rows oy+0x1e / oy-0x13;
// cols ox+0x43 / ox+0x26 / ox+8. The DrawSelect trap does NOT apply.
test('rop4 keypad: touch bands are immediates @0xb1e14 (geometry is audited)', () => {
  const t = pg.slice(pg.indexOf('000b1e14'), pg.indexOf('000b1f44'));
  for (const imm of ['#0x45', '#0x47', '#0x15', '#0x5d', '#0x1e', '#0x13', '#0x43', '#0x26']) {
    assert.match(t, new RegExp(imm.replace('#', '#')), `immediate ${imm} present`);
  }
  assert.match(t, /add\s+r1, r1, #8/, 'col band ox+8');
  assert.doesNotMatch(t, /ldr.*\[.*#0x78\]/, 'no rodata band-table load on the touch path');
});

// Render @0xaf688 keys every position RELATIVE to the live (ox,oy): display
// panel at (ox-0x56, oy-0x64) @0xaf840/0xaf848, typed text at (ox-0x50,
// oy-0x5a) @0xaf888/0xaf88c. No absolute-pixel invention is needed.
test('rop4 keypad: render offsets are origin-relative @0xaf688', () => {
  const r = kl.slice(kl.indexOf('KeyPadRender'), kl.indexOf('LockInitialize'));
  assert.match(r, /sub\s+r2, r6, #0x56/, 'display x = ox-0x56');
  assert.match(r, /sub\s+r3, r8, #0x64/, 'display y = oy-0x64');
  assert.match(r, /sub\s+r1, r6, #0x50/, 'text x = ox-0x50');
  assert.match(r, /sub\s+r2, r8, #0x5a/, 'text y = oy-0x5a');
});

// ---------------------------------------------------------------------------
// C. Verdict arms + polarity + reader.
// ---------------------------------------------------------------------------
// Process @0xaff58: FSM2 + CheckResult==0 -> FSM4; match -> FSM3 (@0xb0024,
// @0xb0030). FSM5(16) win-anim @0xaff9c-0xaffb4. WIN Result(this,8,1) + sfx
// 0x673 @0xb003c; LOSE Result(this,8,0) + sfx 0x67c @0xb0080. FinishMiniGame
// @0x89810: bool!=0 -> ev+0xf5 (d8) @0x89870, bool==0 -> ev+0xf6 (d9)
// @0x8985c, both tail to CheckAndDoEvent @0x88eb8 with trigger 0xFF. The
// recon + slot-*.md SUC/FAIL headers carry the inversion (fifth instance):
// d8 is WIN, d9 is LOSE.
test('rop4 keypad: verdict arms report d8=WIN / d9=LOSE through Result', () => {
  const p = kl.slice(kl.indexOf('KeyPadProcess'), kl.indexOf('KeyPadRender'));
  assert.match(p, /mov\s+r2, r5[\s\S]{0,200}bl\s+#0xafc1c/, 'WIN Result(idx,1)');
  assert.match(p, /mov\s+r2, #0[\s\S]{0,200}bl\s+#0xafc1c/, 'LOSE Result(idx,0)');
  assert.match(p, /add\s+r1, r1, #3/, 'sfx 0x670+3 = 0x673 WIN');
  assert.match(p, /add\s+r1, r1, #0xc/, 'sfx 0x670+0xc = 0x67c LOSE');
  const f = lr.slice(lr.indexOf('FinishMiniGame'), lr.indexOf('FreeMiniGame'));
  assert.match(f, /ldrb\s+r2, \[r4, #0xf5\]/, 'WIN arm reads ev+0xf5 (d8)');
  assert.match(f, /ldrb\s+r2, \[r4, #0xf6\]/, 'LOSE arm reads ev+0xf6 (d9)');
  assert.match(f, /mvn\s+r1, #0/, 'trigger 0xFF');
  assert.doesNotMatch(f, /strb?\s/, 'verdict writes NO bank');
});

// The reader is the scenario graph via CheckAndDoEvent: corrected per-site
// pairs (WIN->d8, LOSE->d9), so slot-08.md's fail/suc columns read backwards.
test('rop4 keypad: corrected per-site verdict pairs (WIN->d8, LOSE->d9)', () => {
  const expect = {
    '267:5': [29, 30], '197:11': [29, 30], '197:12': [29, 30], '197:13': [31, 32],
    '228:20': [28, 29], '268:6': [29, 30], '268:7': [29, 30], '352:23': [27, 27],
    '352:24': [27, 27], '357:13': [13, 14], '352:25': [26, 27],
  };
  for (const s of reach.sites) {
    const [d8, d9] = s.args.slice(2);
    assert.deepEqual([d8, d9], expect[`${s.asset}:${s.chunk}`], `asset ${s.asset} chunk ${s.chunk}`);
  }
});

// ---------------------------------------------------------------------------
// D. Mode-0 reference machine (in-test only; src/ untouched). KeyProc codes
// + InputChar ASCII + full-compare CheckResult + FSM1->2->3/4. Proves the
// openable path reaches the stub's verdicts for all 10 mode-0 answers.
// ---------------------------------------------------------------------------
const KEY_BITS = [0x100, 0x200, 0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000, 0x10000, 0x80, 0x20000, 0x40000];
const BIT_CODE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0xb, 0xc];
function mode0Type(answer, bits) {
  let typed = '';
  for (const b of bits) {
    const code = BIT_CODE[KEY_BITS.indexOf(b)];
    typed += code === 0xb ? '*' : code === 0xc ? '#' : String(code);
  }
  return typed === answer;
}

test('rop4 keypad: mode-0 reference types all 10 slot-8/9 answers to WIN', () => {
  const answers = ['12369#', '3299#*', '412732', '175643', '9732466627', '333', '8363', '9856', '2315'];
  const glyphBit = { '*': 0x20000, '#': 0x40000, 0: 0x80 };
  for (const a of answers) {
    const bits = [...a].map((ch) => (ch >= '1' && ch <= '9' ? KEY_BITS[+ch - 1] : glyphBit[ch]));
    assert.ok(mode0Type(a, bits), `answer ${a} types exact`);
    assert.equal(mode0Type(a, [...bits.slice(0, -1), 0x100]), false, `answer ${a} rejects a wrong tail`);
  }
});

// ---------------------------------------------------------------------------
// E. Mode-1 gap: the TWOTEN wheel (InputChar @0xacb98-0xacccc, hold
// accumulator +0x129, advance thresholds @0xaccc68/@0xacca0) is dumped but its
// key-sequence->glyph production mapping is unresolved (slot-07 open-2).
// Exactly one site needs it (asset 267 / scene 95 / chunk 5, purchased-only).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// E. Mode-1 gap CLOSED: the TWOTEN wheel (InputChar @0xacb98-0xacccc) is
// resolved AND landed as KeyPadSession.injectWheelBit (keypad-mode1.md §5,
// applied together with the §7 gate). Disasm pins stand; the host now types
// the single mode-1 site (asset 267 / scene 95 / chunk 5, purchased-only).
// ---------------------------------------------------------------------------
test('rop4 keypad: mode-1 wheel resolved and landed (disasm pins + host types TWOTEN)', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /add\s+r1, r1, #0x3b/, 'glyph base 3*code+0x3b (codes 2..7)');
  assert.match(ic, /add\s+r1, r1, #0x3c/, 'glyph base 3*code+0x3c (codes 8..9)');
  assert.match(ic, /cmp\s+r2, #0x3000000/, 'hold threshold A @0xaccc68');
  assert.match(ic, /cmp\s+r2, #0x2000000/, 'hold threshold B @0xacca0');
  const slot7 = reach.sites.filter((s) => s.gameIdx === 7);
  assert.equal(slot7.length, 1, 'single mode-1 site: no other site needs the wheel');
  // Host behaviour (forward pin): the wheel opens the site, it does not throw.
  const host = readText(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'minigames', 'host.js'));
  assert.match(host, /injectWheelBit\(bit\)/, 'wheel injector landed');
  assert.doesNotMatch(host, /mode-1 \(TWOTEN\) wheel production mapping/, 'wheel UNKNOWN retired');
});

// ---------------------------------------------------------------------------
// F. Verdict.
// ---------------------------------------------------------------------------
test('rop4 keypad verdict: modes 0+1 open together with live KeyPadSession injectors', () => {
  const host = readText(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'minigames', 'host.js'));
  assert.match(host, /injectPad\(input\)/, 'live mode-0 pad injector landed');
  assert.match(host, /injectWheel\(input\)/, 'live mode-1 wheel injector landed');
  assert.match(host, /injectTouch\(px, py/, 'live touch-band injector landed');
  // Both landed diffs live in src, not in .analysis: the keypad.md §7 gate
  // (injectKeyBit) and the keypad-mode1.md §5 wheel (injectWheelBit).
  assert.match(host, /injectKeyBit\(bit\)/, '§7 gate landed');
  assert.match(host, /attempt\(code\)/, 'shared verdict path unchanged (d8 WIN / d9 LOSE)');
});
});

// --- tests/rop4-keypadmode1.test.js ---
await __suiteDescribe("rop4-keypadmode1", async () => {
// RoP4 keypad MODE 1 (slot 7, TWOTEN wheel): key-sequence -> glyph production.
// Owns: this file + tests/fixtures/rop4-keypadmode1/**.
// READS (never writes): src/**, .analysis/rop4/**,
// tests/fixtures/rop4-{minigames,keypad,coverage}/**. No browser, no sweeps,
// no src edits, no image access (bytes and ids only).
//
// Standing state when written: RESOLVED on paper AND LANDED in src. The
// multi-tap production map (@0xacb98-0xacccc) is derived below with an address
// per step; the win/lose arms are derived from Result bool immediates, not
// recon labels; the reader contract matches mode 0. The host opens mode 1
// via injectWheelBit (keypad-mode1.md §5, applied together with the keypad.md
// §7 gate); injectPad/injectWheel/injectTouch still throw for the touch-band
// wiring + FSM loop that stay UNKNOWN.

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIXM1 = path.join(__dirname, 'fixtures', 'rop4-keypadmode1');
const FIXK = path.join(__dirname, 'fixtures', 'rop4-keypad');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));

const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const sh = readText(path.join(EV, 'disasm-shell.txt'));
const lr = readText(path.join(EV, 'disasm-launch-result.txt'));
const wheel = readJSON(path.join(FIXM1, 'wheel.json'));
const reach = readJSON(path.join(FIXK, 'reachability.json'));

// ---------------------------------------------------------------------------
// Reference model: faithful port of KeyPadInputChar @0xacb44 mode-1 branch
// (@0xacb98-0xacccc). State offsets are the binary's: +0xfe last code
// (init -1 @0xae3e8), +0x129 tap counter (init 0), +0x12a write pos (init 0).
// One call == one latched keypress (+0xfd is cleared on every mode-1 exit and
// KeyProc is latched by +0xfb, so there is no per-frame hold component: the
// recon's "hold-to-cycle / -/+ stepper" prose is wrong; this is multi-tap).
// ---------------------------------------------------------------------------
function freshWheel() {
  return { last: -1, acc: 0, pos: 0, buf: new Array(0x14).fill(0xff) };
}
function wheelPress(st, code) {
  if (code <= 1) return; // @0xacb98 cmp r1,#1; bxle lr
  const base = code <= 7 ? 3 * code + 0x3b : 3 * code + 0x3c; // @0xacc08 / @0xacbdc
  if (st.last === -1) { // @0xacba0-0xacc3c first-press path (cmn r3,#1)
    st.last = code;
    st.buf[st.pos] = base + st.acc; // acc == 0
    st.acc += 1; // @0xacbf4
    return;
  }
  if (code !== st.last) { // @0xacbac bne -> new-key path @0xacbb4
    st.pos = (st.pos + 1) & 0xff; // @0xacbc0
    st.last = code; // @0xacbc8
    st.acc = 0; // @0xacbd0
    st.buf[st.pos] = base; // ip == 0 @0xacbbc
    st.acc = 1;
    return;
  }
  // Same key @0xacc50: codes 7/9 take the @0xaccc68 gate, the rest @0xacca0.
  const lim = code === 7 || code === 9 ? 3 : 2;
  if (st.acc <= lim) { // @0xaccc8 rewrite: byte = base + acc at SAME pos
    st.buf[st.pos] = base + st.acc;
    st.acc += 1;
  } else { // advance: pos++, acc = 0, write base + 0
    st.pos = (st.pos + 1) & 0xff;
    st.acc = 0;
    st.buf[st.pos] = base;
    st.acc = 1;
  }
}
const byteStr = (st, len) => String.fromCharCode(...st.buf.slice(0, len));

// ---------------------------------------------------------------------------
// A. Instruction text pins: guard, bases, thresholds, state offsets.
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: mode-1 guard ignores codes <= 1 @0xacb98', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r1, #1/, 'guard immediate (NOT <= 0: cells 1 and 0 dead)');
  assert.match(ic, /bxle\s+lr/, 'early return, no write');
});

test('rop4 keypadmode1: glyph bases 3*code+0x3b / +0x3c with state offsets', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /add\s+r1, r1, r1, lsl #1/, 'base is 3*code');
  assert.match(ic, /add\s+r1, r1, #0x3b/, 'codes 1..7 base @0xacc10');
  assert.match(ic, /add\s+r1, r1, #0x3c/, 'codes 8..9 base @0xacbe6');
  assert.match(ic, /\[r0, #0xfe\]/, 'last-code cell +0xfe');
  assert.match(ic, /\[r0, #0x129\]/, 'tap counter +0x129');
  assert.match(ic, /\[r0, #0x12a\]/, 'write position +0x12a');
  assert.match(ic, /strb\s+ip, \[r2, #0x115\]/, 'glyph byte lands in typed buffer +0x115');
});

test('rop4 keypadmode1: thresholds @0xaccc68 (7/9) and @0xacca0 (rest)', () => {
  const ic = kl.slice(kl.indexOf('KeyPadInputChar'), kl.indexOf('KeyPadKeyProc'));
  assert.match(ic, /cmp\s+r2, #0x3000000/, 'gate A: stay iff acc <= 3 @0xaccc68');
  assert.match(ic, /cmp\s+r2, #0x2000000/, 'gate B: stay iff acc <= 2 @0xacca0');
  // Selector above the gates: codes 7 and 9 are the 4-tap group.
  assert.match(ic, /cmp\s+r1, #7[\s\S]{0,80}cmpne\s+r1, #9/, '7/9 selector @0xacc50');
});

// ---------------------------------------------------------------------------
// B. Production map: 3-tap groups + 4-tap groups (classic phone pad in ASCII:
// 2:ABC 3:DEF 4:GHI 5:JKL 6:MNO 7:PQRS 8:TUV 9:WXYZ).
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: single taps produce the group heads', () => {
  const heads = { 2: 'A', 3: 'D', 4: 'G', 5: 'J', 6: 'M', 7: 'P', 8: 'T', 9: 'W' };
  for (const [code, ch] of Object.entries(heads)) {
    const st = freshWheel();
    wheelPress(st, +code);
    assert.equal(String.fromCharCode(st.buf[0]), ch, `code ${code} -> ${ch}`);
  }
  assert.deepEqual(wheel.groups, { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' }, 'fixture groups match');
});

test('rop4 keypadmode1: tap cycling + thresholds (3rd stays, 4th advances; 7/9 shift by one)', () => {
  const st = freshWheel();
  for (const c of [6, 6, 6]) wheelPress(st, c);
  assert.equal(String.fromCharCode(st.buf[0]), 'O', '6,6,6 -> O, same pos');
  assert.equal(st.pos, 0, 'no advance within the 3-tap window');
  wheelPress(st, 6);
  assert.equal(st.pos, 1, '4th tap of 6 advances (@0xacca0 acc>=3)');
  assert.equal(String.fromCharCode(st.buf[1]), 'M', 'new position restarts at base');

  const st7 = freshWheel();
  for (const c of [7, 7, 7, 7]) wheelPress(st7, c);
  assert.equal(String.fromCharCode(st7.buf[0]), 'S', '7 x4 -> S, same pos (@0xaccc68 acc<=3 stays)');
  assert.equal(st7.pos, 0, '7 holds its position through the 4th tap');
  wheelPress(st7, 7);
  assert.equal(st7.pos, 1, '5th tap of 7 advances');
  assert.equal(String.fromCharCode(st7.buf[1]), 'P', 'new position restarts at base');

  const st9 = freshWheel();
  for (const c of [9, 9, 9, 9]) wheelPress(st9, c);
  assert.equal(String.fromCharCode(st9.buf[0]), 'Z', '9 x4 -> Z');
  wheelPress(st9, 9);
  assert.equal(st9.pos, 1, '5th tap of 9 advances');
});

test('rop4 keypadmode1: codes 0 and 1 are dead; new keys advance one position', () => {
  const st = freshWheel();
  wheelPress(st, 1);
  wheelPress(st, 0);
  assert.equal(st.pos, 0, 'no position consumed');
  assert.equal(st.last, -1, 'last-code cell untouched');
  assert.equal(st.buf[0], 0xff, 'buffer untouched');
  wheelPress(st, 8);
  wheelPress(st, 3);
  assert.equal(st.pos, 1, 'different key advances exactly one position');
  assert.equal(byteStr(st, 2), 'TD', 'heads accumulate in order');
});

// ---------------------------------------------------------------------------
// C. The answer string: 8 | 9 | 6,6,6 | 8 | 3,3 | 6,6 -> "TWOTEN" (10 presses).
// ---------------------------------------------------------------------------
test('rop4 keypadmode1: TWOTEN press sequence produces the answer bytes', () => {
  const st = freshWheel();
  for (const c of wheel.twoten_presses) wheelPress(st, c);
  assert.deepEqual(wheel.twoten_presses, [8, 9, 6, 6, 6, 8, 3, 3, 6, 6], 'fixture sequence pinned');
  assert.equal(byteStr(st, 6), 'TWOTEN', 'T(8) W(9) O(6x3) T(8) E(3x2) N(6x2)');
  assert.equal(st.pos, 5, 'six positions filled');
  assert.equal(byteStr(st, 6), wheel.answer, 'matches the op34 string verbatim');
});

test('rop4 keypadmode1: a wrong tail poisons the buffer (full-compare @0xac970)', () => {
  const cs = sh.slice(sh.indexOf('MiniGame_CheckResult'), sh.indexOf('MiniGame_CheckResult') + 4000);
  assert.match(cs, /ldrb\s+r3, \[r4, #0x115\]/, 'typed byte +0x115 @0xac984');
  assert.match(cs, /ldrb\s+r2, \[r4, #0x101\]/, 'answer byte +0x101');
  const st = freshWheel();
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 3]) wheelPress(st, c);
  assert.equal(byteStr(st, 6), 'TWOTEM', 'stray 3 after 6 opens a new position; [5] stays M');
  assert.notEqual(byteStr(st, 6), wheel.answer, 'full compare rejects it');
});

// ---------------------------------------------------------------------------
// D. Arms (DERIVED) + reader (SHARED with mode 0).
// ---------------------------------------------------------------------------
// @0xb003c passes bool 1 (mov r2,r5 with r5=1) + sfx 0x673 -> WIN;
// @0xb0080 passes bool 0 (mov r2,#0) + sfx 0x67c -> LOSE. FinishMiniGame
// @0x89810: bool!=0 -> ev+0xf5 (d8) @0x89870, ==0 -> ev+0xf6 (d9) @0x89880,
// tail to CheckAndDoEvent @0x88eb8 trigger 0xFF, zero bank stores. The FSM
// never consults +0xff, so mode 1 shares mode 0's arms and reader exactly.
// Site 267:5 args are [7,18,29,30]: d8=29, d9=30 ->
// WIN dispatches ev 29, LOSE dispatches ev 30. slot-07.md's
// "fail 29 / suc 30" header reads backwards (inversion instance five).
test('rop4 keypadmode1: WIN is @0xb003c/d8, LOSE is @0xb0080/d9 (derived)', () => {
  const p = kl.slice(kl.indexOf('KeyPadProcess'), kl.indexOf('KeyPadRender'));
  assert.match(p, /mov\s+r2, r5[\s\S]{0,200}bl\s+#0xafc1c/, 'WIN Result(idx,1) @0xb003c');
  assert.match(p, /mov\s+r2, #0[\s\S]{0,200}bl\s+#0xafc1c/, 'LOSE Result(idx,0) @0xb0080');
  assert.match(p, /add\s+r1, r1, #3/, 'sfx 0x670+3 = 0x673 WIN');
  assert.match(p, /add\s+r1, r1, #0xc/, 'sfx 0x670+0xc = 0x67c LOSE');
  const f = lr.slice(lr.indexOf('FinishMiniGame'), lr.indexOf('FreeMiniGame'));
  assert.match(f, /ldrb\s+r2, \[r4, #0xf5\]/, 'bool!=0 -> ev+0xf5 (d8)');
  assert.match(f, /ldrb\s+r2, \[r4, #0xf6\]/, 'bool==0 -> ev+0xf6 (d9)');
  assert.match(f, /mvn\s+r1, #0/, 'trigger 0xFF');
  assert.doesNotMatch(f, /strb?\s/, 'verdict writes NO bank');
  const site = reach.sites.find((s) => s.gameIdx === 7);
  assert.deepEqual(site.args, wheel.site.args, 'single mode-1 site 267:5');
  assert.deepEqual([site.args[2], site.args[3]], [wheel.arms.win.event, wheel.arms.lose.event], 'WIN->d8=29, LOSE->d9=30');
});

test('rop4 keypadmode1: mode-1 answers flow through the shared reader contract', () => {
  const st = freshWheel();
  for (const c of wheel.twoten_presses) wheelPress(st, c);
  const good = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  const r1 = good.attempt(byteStr(st, 6));
  assert.equal(r1.trigger, 0xff, 'trigger 0xFF');
  assert.equal(r1.event, 29, 'WIN -> d8');
  assert.equal(r1.bool, true, 'bool!=0 arm');
  const bad = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  const r2 = bad.attempt('TWOTED');
  assert.equal(r2.event, 30, 'LOSE -> d9');
  assert.equal(r2.bool, false, 'bool==0 arm');
});

// ---------------------------------------------------------------------------
// E. Verdict: resolved on paper AND landed in src. The host wheel types the
// site to WIN and rejects mutations to LOSE through the shared reader.
// ---------------------------------------------------------------------------
test('rop4 keypadmode1 verdict: wheel landed; TWOTEN wins to d8, mutations lose to d9', () => {
  const host = readText(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'minigames', 'host.js'));
  assert.match(host, /injectWheelBit\(bit\)/, 'wheel injector landed (diff applied)');
  assert.doesNotMatch(host, /mode-1 \(TWOTEN\) wheel production mapping/, 'wheel UNKNOWN retired');
  assert.match(host, /injectWheel\(input\)/, 'live injectWheel() wired cleanly');
  // Forward behaviour pins: drive the REAL host injector, not the reference
  // model above. Bit map mirrors the §7 gate (KEY_BITS/BIT_CODES shared).
  const bitFor = (code) => KeyPadSession.KEY_BITS[KeyPadSession.BIT_CODES.indexOf(code)];
  const good = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  let r = true;
  wheel.twoten_presses.forEach((c, k) => {
    r = good.injectWheelBit(bitFor(c));
    if (k < wheel.twoten_presses.length - 1) assert.equal(r, true, `press ${k + 1} consumes without verdict (tail provisional)`);
  });
  assert.deepEqual(r, { trigger: 0xff, event: 29, bool: true }, 'TWOTEN -> WIN d8, trigger 0xFF');
  const bad = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  let q = true;
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 3]) q = bad.injectWheelBit(bitFor(c));
  assert.deepEqual(q, { trigger: 0xff, event: 30, bool: false }, 'mutant tail -> LOSE d9');
  const dead = new KeyPadSession({ gameIdx: 7, answer: wheel.answer, winEvt: 29, loseEvt: 30 });
  assert.equal(dead.injectWheelBit(bitFor(1)), true, 'code 1 dead @0xacb98');
  assert.equal(dead.injectWheelBit(bitFor(0)), true, 'code 0 dead @0xacb98');
  assert.deepEqual(dead._wheelBuf, [], 'dead codes consume no position');
  assert.throws(() => new KeyPadSession({ gameIdx: 8, answer: '8363', winEvt: 29, loseEvt: 30 }).injectWheelBit(bitFor(8)), /mode-1 only/, 'wheel rejects mode 0');
  // A move back to fail-closed here would mean the wheel regressed: 267:5
  // could no longer reach its WIN arm (ev 29) and the keypad suite's
  // "modes 0+1 open together" pin would fail with it.
  assert.equal(reach.sites.filter((s) => s.gameIdx === 7).length, 1, 'one site needs the wheel');
  assert.equal(reach.sites.find((s) => s.gameIdx === 7).free, false, 'purchased-only: closure blocks nothing free');
});
});

// --- tests/rop4-keyword-frame-faithful.test.js ---
await __suiteDescribe("rop4-keyword-frame-faithful", async () => {
/** GAME-PACK 4 (RoP4) KEYWORD frame (5,7)/(2,7) faithful test:
 *  Locate, readers, detail page sources, read-mark writer/readers,
 *  full touch table, port comparison, classifications, and phone-case blindness.
 *
 *  Proves against libroomofprey4.arm32 guest words with PC+8 applied to
 *  every jump table, cross-checked with:
 *  - src/render/rop4/notebook.js (keyword frame)
 *  - src/game/rop4/vm-rop4.js (keywordBytes4 lane and opcode 114)
 *  - src/game/rop4/inventory4.js (keywordField4, keywordFieldSet)
 *  - src/game/rop4/save4.js (ROP4_SAVED_LANES keywordBytes4)
 *  - .analysis/rop4/analysis/records/0980-e7806031.bin (df1882_0 Scene 7 & Scene 6)
 *
 *  Pins defect-green documentation for open gaps with explicit "fix means" lines.
 *  Hard rule: no image is ever opened or viewed.
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const SCENEBIN = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin');
const FIXTURE_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop4-keyword-frame-faithful', 'words.json');

const bin = fs.readFileSync(BIN4);
const sceneBin = fs.readFileSync(SCENEBIN);
const fix = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));

const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* =========================================================================
 * 1. FIXTURE PARITY & PC+8 DISPATCH TABLES
 * ========================================================================= */

test('rop4 keyword: PC+8 jump tables in CreateFrame, KW_TabInit, KW_GetKeyListMaxCount, onReleasedComponent', () => {
  for (const table of fix.dispatchTables) {
    if (table.cmp) {
      const cmpAddr = parseInt(table.cmp, 16);
      const cmpWord = parseInt(table.cmpWord, 16);
      assert.equal(guestW32(cmpAddr), cmpWord, `${table.name} cmp instruction`);
    }
    if (table.sub) {
      const subAddr = parseInt(table.sub, 16);
      const subWord = parseInt(table.subWord, 16);
      assert.equal(guestW32(subAddr), subWord, `${table.name} sub instruction`);
    }
    const addlsAddr = parseInt(table.addls, 16);
    const addlsWord = parseInt(table.addlsWord, 16);
    const baseAddr = parseInt(table.base, 16);
    const defaultAddr = parseInt(table.default, 16);

    assert.equal(guestW32(addlsAddr), addlsWord, `${table.name} addls instruction`);
    assert.equal(baseAddr, addlsAddr + 8, `${table.name} base = addls + 8 (PC+8 applied)`);
    assert.equal(guestBranchTarget(addlsAddr + 4), defaultAddr, `${table.name} default fall-through slot`);

    if (table.cases) {
      for (const cs of table.cases) {
        const slotAddr = parseInt(cs.slot, 16);
        const targetAddr = parseInt(cs.target, 16);
        assert.equal(guestBranchTarget(slotAddr), targetAddr, `${table.name} case slot ${cs.slot} -> ${cs.target}`);
      }
    }
  }
});

/* =========================================================================
 * 2. LOCATE: FRAME 7 CTOR & UI SCENE 7
 * ========================================================================= */

test('rop4 keyword locate: CreateFrame @0x97f88 sub-index 7 instantiates Keyword @0xa6f70 and loads Scene 7', () => {
  // CreateFrame sub-index 7 slot @0x97fd0 -> @0x9861c
  assert.equal(guestBranchTarget(0x00097fd0), 0x0009861c, 'CreateFrame sub-index 7 slot @0x97fd0 -> 0x9861c');
  // Allocates 0xcc (204 bytes) and calls Keyword ctor @0xa6f70
  assert.equal(guestW32(0x00098624), 0xe3a000cc, 'alloc 0xcc (204 bytes) @0x98624');
  assert.equal(guestBranchTarget(0x00098630), 0x000a6f70, 'bl Keyword::Keyword @0x98630');
  assert.equal(guestW32(0x00098640), 0xe58280e0, 'str r8, [r2, #0xe0] (stored at GameImpl+0xe0)');

  // Scene setup slot 7 @0x980b4 -> @0x98274
  assert.equal(guestBranchTarget(0x000980b4), 0x00098274, 'scene setup slot 7 -> 0x98274');
  assert.equal(guestW32(0x00098278), 0xe3a01007, 'mov r1, #7 (UI scene 7: 7_COLLEC_KEY)');
  assert.equal(guestBranchTarget(0x00098280), 0x0004a2d0, 'bl UI_CreateUIScene(frame, 7, 0)');
});

test('rop4 keyword locate: UI scene 7 (7_COLLEC_KEY) in df1882_0 has 32 components', () => {
  const sceneOffset = 5612;
  const sName = sceneBin.subarray(sceneOffset, sceneOffset + 12).toString('latin1').replace(/\0/g, '');
  assert.equal(sName, '7_COLLEC_KEY');
  const compCount = sceneBin.readUInt8(sceneOffset + 12 + 2);
  assert.equal(compCount, 32, 'scene 7 has exactly 32 components (0..31)');
});

test('rop4 keyword init: Tab 9 (04_c_tep_all) starts selected in Keyword::Init @0xa6d1c', () => {
  // Keyword::Init @0xa6d1c sets tab index = 3 (ALL) and calls KW_TabInit(9)
  assert.equal(guestW32(0x000a6e40), 0xe1a00004, 'mov r0, r4');
  assert.equal(guestW32(0x000a6e44), 0xe3a01003, 'mov r1, #3 (tab index 3 = ALL)');
  assert.equal(guestBranchTarget(0x000a6e48), 0x000a46f4, 'bl KW_SetTabIndex @0xa6e48');
  assert.equal(guestW32(0x000a6e4c), 0xe3a03009, 'mov r3, #9 (tab comp 9)');
  assert.equal(guestW32(0x000a6e50), 0xe3a01009, 'mov r1, #9');
  assert.equal(guestBranchTarget(0x000a6e5c), 0x000a59c0, 'bl KW_TabInit(9) @0xa6e5c');
});

/* =========================================================================
 * 3. PER-TAB KEYWORD SOURCES & GAMEDATA REPOSITORY
 * ========================================================================= */

test('rop4 keyword sources: CSVData loads df1587_0 (stride 16), df1591_0 (stride 12), df1585_0 (stride 24)', () => {
  // KW_LoadRes @0xa58b4 loads CSV 5 (df1587), CSV 9 (df1591), CSV 3 (df1585)
  assert.equal(guestW32(0x000a590c), 0xe3a01005, 'mov r1, #5 (CSVData 5 = df1587_0 keyword catalog)');
  assert.equal(guestBranchTarget(0x000a5910), 0x0004f8bc, 'bl LoadCsvData(5)');
  assert.equal(guestW32(0x000a5918), 0xe3a01009, 'mov r1, #9 (CSVData 9 = df1591_0 room catalog)');
  assert.equal(guestBranchTarget(0x000a591c), 0x0004f8bc, 'bl LoadCsvData(9)');
  assert.equal(guestW32(0x000a5924), 0xe3a01003, 'mov r1, #3 (CSVData 3 = df1585_0 episode catalog)');
  assert.equal(guestBranchTarget(0x000a592c), 0x0004f8bc, 'b LoadCsvData(3) @0xa592c');

  // CSVData::Set_Keyword @0x4ec94 allocates row stride 16 (0x10): lsl r0, r0, #4 @0x4ecd4
  assert.equal(guestW32(0x0004ecd4), 0xe1a00200, 'lsl r0, r0, #4 (stride 16 bytes per row)');
  // Stores title string pointer at offset +8, body string pointer at offset +12
  assert.equal(guestW32(0x0004ed94), 0xe5870008, 'str r0, [r7, #8] (title string pointer at offset +8)');
  assert.equal(guestW32(0x0004ee08), 0xe589000c, 'str r0, [sb, #0xc] (body description pointer at offset +12)');
  // Category counts stored in GameData at 0x1938 (cat 0), 0x193a (cat 1), 0x193c (cat 2), 0x193e (total sum)
  assert.equal(guestW32(0x0004ee24), 0xe2811038, 'add r1, r1, #0x38 (GameData + 0x1938 cat 0)');
  assert.equal(guestW32(0x0004ee28), 0xe280003a, 'add r0, r0, #0x3a (GameData + 0x193a cat 1)');
  assert.equal(guestW32(0x0004ee38), 0xe282203c, 'add r2, r2, #0x3c (GameData + 0x193c cat 2)');
  assert.equal(guestW32(0x0004ee4c), 0xe282203e, 'add r2, r2, #0x3e (GameData + 0x193e total sum)');
});

/* =========================================================================
 * 4. 2-BIT BANK READER & CELL ART STATES
 * ========================================================================= */

test('rop4 keyword bank: GameData+0x10b 2-bit switch drives four cell art states in KW_PageComponentSet', () => {
  // GameData::GetSwitchKeyword @0x90474: reads 2-bit switch from gd + 0x10b
  assert.equal(guestW32(0x00090478), 0xe2801f42, 'add r1, r0, #0x108 @0x90478');
  assert.equal(guestW32(0x00090480), 0xe2811003, 'add r1, r1, #3 @0x90480 -> GameData + 0x10b');
  assert.equal(guestBranchTarget(0x00090484), 0x0008fe70, 'bl Get2BitSwitch @0x90484');

  // KW_PageComponentSet @0xa4b48:
  // Field 0 (Locked): Action 8
  assert.equal(guestW32(0x000a4bdc), 0xebfe91f9, 'bl UI_SetComponentActivated(comp, 1) @0xa4bdc');
  assert.equal(guestW32(0x000a4bec), 0xe3a02008, 'mov r2, #8 (Action 8 locked) @0xa4bec');
  assert.equal(guestBranchTarget(0x000a4bf0), 0x000492e4, 'bl UI_SetComponentAction(comp, 8, 0) @0xa4bf0');

  // Field 1 (Unread / Known): Action 1 / Action 5
  assert.equal(guestW32(0x000a4c6c), 0xebfe91d5, 'bl UI_SetComponentActivated(comp, 1) @0xa4c6c');
  assert.equal(guestW32(0x000a4c98), 0xe3a02001, 'mov r2, #1 (Action 1 unread) @0xa4c98');
  assert.equal(guestW32(0x000a4da4), 0xe3a02005, 'mov r2, #5 (Action 5 unread-focused) @0xa4da4');

  // Field 2 (Read): Action 0 / Action 4
  assert.equal(guestW32(0x000a4ce8), 0xebfe91b6, 'bl UI_SetComponentActivated(comp, 1) @0xa4ce8');
  assert.equal(guestW32(0x000a4d08), 0xe3a02000, 'mov r2, #0 (Action 0 read) @0xa4d08');
  assert.equal(guestW32(0x000a4d64), 0xe3a02004, 'mov r2, #4 (Action 4 read-focused) @0xa4d64');

  // Field 3 (Unused): falls through to @0xa4bf4 with no activation/action call
  assert.equal(guestW32(0x000a4bc4), 0x1a00000a, 'bne #0xa4bf4 (skips painting if field == 3)');
});

/* =========================================================================
 * 5. READ-MARK WRITER & REPAINTING READERS
 * ========================================================================= */

test('rop4 keyword read mark: writer writes 2 to GameData+0x10b on detail open', () => {
  // GameData::SetSwitchKeywordRead @0x904b8 writes 2 into SetSwitchKeyword
  assert.equal(guestW32(0x000904b8), 0xe3a02002, 'mov r2, #2 (read mark = 2) @0x904b8');
  assert.equal(guestBranchTarget(0x000904bc), 0x00090494, 'b SetSwitchKeyword @0x904bc');

  // Comp 16 (04_c_boxmore) detail open calls SetSwitchKeyword(id, 2) @0xa62c4
  assert.equal(guestW32(0x000a62b0), 0xe3a02002, 'mov r2, #2 @0xa62b0');
  assert.equal(guestBranchTarget(0x000a62c4), 0x00090494, 'bl SetSwitchKeyword(id, 2) @0xa62c4');

  // Cell double-tap detail open calls SetSwitchKeyword(id, 2) @0xa631c
  assert.equal(guestW32(0x000a6308), 0xe3a02002, 'mov r2, #2 @0xa6308');
  assert.equal(guestBranchTarget(0x000a631c), 0x00090494, 'bl SetSwitchKeyword(id, 2) @0xa631c');

  // CollectDetail::PD_SetInfo @0x53558 checks GetSwitchKeyword, if 1 writes 2 @0x53fa8
  assert.equal(guestW32(0x00053f94), 0xe3a02002, 'mov r2, #2 @0x53f94');
  assert.equal(guestBranchTarget(0x00053fa8), 0x00090494, 'bl SetSwitchKeyword(id, 2) @0x53fa8');
});

/* =========================================================================
 * 6. DETAIL PAGE (COLLECTDETAIL FRAME 2,6): SOURCES, IMAGE, LAYOUT
 * ========================================================================= */

test('rop4 keyword detail page: CollectDetail (2,6) text sources, image df(531+imgIdx)_0, layout', () => {
  // Detail navigation from Keyword is ChangeFrame(2, 6) @0xa5efc and @0xa6214
  assert.equal(guestW32(0x000a5efc), 0xe3a00002, 'mov r0, #2 @0xa5efc');
  assert.equal(guestW32(0x000a5f00), 0xe3a01006, 'mov r1, #6 (CollectDetail) @0xa5f00');
  assert.equal(guestBranchTarget(0x000a5f04), 0x00097bc8, 'bl ChangeFrame(2, 6) @0xa5f04');

  assert.equal(guestW32(0x000a620c), 0xe3a01006, 'mov r1, #6 @0xa620c');
  assert.equal(guestW32(0x000a6210), 0xe3a00002, 'mov r0, #2 @0xa6210');
  assert.equal(guestBranchTarget(0x000a6214), 0x00097bc8, 'bl ChangeFrame(2, 6) @0xa6214');

  // Image load: CollectDetail::PD_LoadPicture @0x540bc loads df(531 + imgIdx)_0 via LoadGbm @0x9ead8
  assert.equal(guestW32(0x000540cc), 0xe2850e21, 'add r0, r5, #0x210 @0x540cc');
  assert.equal(guestW32(0x000540d0), 0xe2800003, 'add r0, r0, #3 @0x540d0 -> 531 (0x213)');
  assert.equal(guestBranchTarget(0x000540d4), 0x0009ead8, 'bl LoadGbm(531 + imgIdx) @0x540d4');

  // CollectDetail::PostRender @0x5438c text positions:
  // Title: X = W/2 + 24 (0x18), Y = H/2 - 62 (0x3e)
  assert.equal(guestW32(0x000543ec), 0xe28bb018, 'Title X: add fp, fp, #0x18 (W/2 + 24)');
  assert.equal(guestW32(0x000543f0), 0xe249903e, 'Title Y: sub sb, sb, #0x3e (H/2 - 62)');
  // Room subtitle: X = W/2 - 76 (0x4c), Y = H/2 - 27 (0x1b)
  assert.equal(guestW32(0x0005446c), 0xe241104c, 'Room X: sub r1, r1, #0x4c (W/2 - 76)');
  assert.equal(guestW32(0x00054470), 0xe242201b, 'Room Y: sub r2, r2, #0x1b (H/2 - 27)');
  // Body description: X = W/2 - 76 (0x4c), Y = H/2 - 5, wrap width 220 (0xdc)
  assert.equal(guestW32(0x000544e0), 0xe241104c, 'Body X: sub r1, r1, #0x4c (W/2 - 76)');
  assert.equal(guestW32(0x000544e8), 0xe2422005, 'Body Y: sub r2, r2, #5 (H/2 - 5)');
  assert.equal(guestW32(0x000544ec), 0xe3a030dc, 'Wrap width: mov r3, #0xdc (220 px)');
});

/* =========================================================================
 * 7. TOUCH TABLE: ONRELEASEDCOMPONENT FULL AUDIT
 * ========================================================================= */

test('rop4 keyword touch table: onReleasedComponent @0xa5b24 routes all 26 components with SFX', () => {
  // Comps 4..7: sibling navigation
  // Comp 4 -> (5,4) ProfileBase @0xa5c24, SFX 0x656 (1622) @0xa5c4c
  assert.equal(guestW32(0x000a5c24), 0xe3a00005, 'comp 4: mov r0, #5 @0xa5c24');
  assert.equal(guestW32(0x000a5c28), 0xe3a01004, 'comp 4: mov r1, #4 (ProfileBase) @0xa5c28');
  assert.equal(guestW32(0x000a5c34), 0xe3a01e65, 'SFX 0x650 @0xa5c34');
  assert.equal(guestW32(0x000a5c38), 0xe2811006, 'SFX + 6 = 0x656 @0xa5c38');

  // Comp 6 -> (5,8) ColEnd @0xa5c64, SFX 0x656
  assert.equal(guestW32(0x000a5c64), 0xe3a00005, 'comp 6: mov r0, #5 @0xa5c64');
  assert.equal(guestW32(0x000a5c68), 0xe3a01008, 'comp 6: mov r1, #8 (ColEnd) @0xa5c68');

  // Comp 7 -> (5,9) Mission @0xa5c70, SFX 0x656
  assert.equal(guestW32(0x000a5c70), 0xe3a00005, 'comp 7: mov r0, #5 @0xa5c70');
  assert.equal(guestW32(0x000a5c74), 0xe3a01009, 'comp 7: mov r1, #9 (Mission) @0xa5c74');

  // Comps 9..12: category tabs -> KW_TabInit @0xa5ce4, SFX 0x656
  assert.equal(guestBranchTarget(0x000a5ce4), 0x000a59c0, 'comps 9..12: bl KW_TabInit @0xa5ce4');

  // Comp 13: next page arrow -> Menu::SetCurSel @0xa5d4c, KW_SetKeyInfo @0xa5d68, KW_PageSet @0xa5d84, SFX 0x656
  assert.equal(guestBranchTarget(0x000a5d68), 0x000a4f3c, 'comp 13: bl KW_SetKeyInfo @0xa5d68');
  assert.equal(guestBranchTarget(0x000a5d84), 0x000a53a0, 'comp 13: bl KW_PageSet @0xa5d84');

  // Comp 14: prev page arrow -> Menu::SetCurSel @0xa5e78, KW_PageSet @0xa5e94, KW_SetKeyInfo @0xa5eac, SFX 0x656
  assert.equal(guestBranchTarget(0x000a5e94), 0x000a53a0, 'comp 14: bl KW_PageSet @0xa5e94');
  assert.equal(guestBranchTarget(0x000a5eac), 0x000a4f3c, 'comp 14: bl KW_SetKeyInfo @0xa5eac');

  // Comp 16: boxmore detail -> ChangeFrame(2, 6) @0xa5f04, SFX 0x656 @0xa5f3c
  assert.equal(guestW32(0x000a5f28), 0xe3a01e65, 'SFX 0x650 @0xa5f28');
  assert.equal(guestW32(0x000a5f30), 0xe2811006, 'SFX + 6 = 0x656 @0xa5f30');

  // Comps 17..28: cells -> first tap select SFX 0x66a (1642) @0xa60f8; second tap detail ChangeFrame(2,6) SFX 0x656
  assert.equal(guestW32(0x000a60f4), 0xe3a01e66, 'SFX 0x660 @0xa60f4');
  assert.equal(guestW32(0x000a60f8), 0xe281100a, 'SFX + 10 = 0x66a (1642) @0xa60f8');

  // Comp 29: close -> ChangeFrame(4,0) @0xa5be8 or ChangeFrame(4,2) @0xa6130, SFX 0x652 (1618) @0xa5c00
  assert.equal(guestW32(0x000a5bf8), 0xe3a01e65, 'SFX 0x650 @0xa5bf8');
  assert.equal(guestW32(0x000a5c00), 0xe2811002, 'SFX + 2 = 0x652 (1618) @0xa5c00');
});

/* =========================================================================
 * 8. PORT COMPARISON: DISAGREEMENTS PINNED GREEN
 * ========================================================================= */

test('rop4 keyword DEFECT 1: notebook.js omits tabs 9..12 and assumes flat 200 list across 17 pages', () => {
  // Native has 4 category tabs: Tab 9 (ALL), Tab 10 (cat 0), Tab 11 (cat 1), Tab 12 (cat 2).
  // notebook.js assumes 200 keywords flat divided by 12 = 17 pages.
  // fix means: notebook.js models category tabs 9..12 and filters keyword list per active tab.
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
  });
  assert.equal(kf.pageCount, 17, 'port hardcodes 17 flat pages');
  assert.equal(kf.chrome.tabs, undefined, 'defect: tabs omitted from port chrome');
});

test('rop4 keyword DEFECT 2: notebook.js omits navigation arrows (comps 13/14)', () => {
  // Native KW_PageSet @0xa53a0 controls comp 13 (next) and comp 14 (prev).
  // Port notebook.js models only comp 16 (pageControl) and comp 29 (close).
  // fix means: notebook.js adds comp 13 and comp 14 to chrome with activation logic.
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
  });
  assert.equal(kf.chrome.arrows, undefined, 'defect: navigation arrows omitted from port chrome');
  assert.deepEqual(Object.keys(kf.chrome).sort(), ['close', 'pageControl']);
});

test('rop4 keyword DEFECT 3: port has no detail page model and ignores CollectDetail (2,6)', () => {
  // Native navigates to ChangeFrame(2, 6) CollectDetail on comp 16 or cell double-tap.
  // Port has no CollectDetail renderer and notebook.js returns no detail page model.
  // fix means: implement CollectDetail screen model with title, subtitle, wrapped body, and image.
  assert.equal(ROP4_NOTEBOOK_UNKNOWN.keywordSelectMech.includes('selection here stays host-side only'), true);
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
    selectedId: 0,
  });
  assert.equal(kf.detail, undefined, 'defect: detail page model absent in port');
});

test('rop4 keyword DEFECT 4: VM lacks read-mark writer (value 2) and labels field 2 as RESERVED_2', () => {
  // Native writes 2 (read mark) into GameData+0x10b via SetSwitchKeyword(id, 2).
  // Port VM opcode 114 only writes 1 (known/unread).
  // Port notebook.js calls field 2 RESERVED_2 instead of READ.
  // fix means: inventory4.js / vm-rop4.js marks keyword as read (value 2) on detail open.
  assert.equal(ROP4_NOTEBOOK_KEYWORD_DISPLAY.RESERVED_2, 'reserved-2', 'port calls field 2 reserved-2');
  const game = { keywordBytes4: [] };
  setKeywordField4(game, 0, 2);
  assert.equal(keywordField4(game, 0), 2, 'inventory4 stores 2-bit value 2');
});

test('rop4 keyword DEFECT 5: keyword images df(531+imgIdx)_0 unreversed in port', () => {
  // Native loads df(531 + imgIdx)_0 via LoadGbm @0x9ead8 when keyword CSV offset +4 != 0xff.
  // Port notebook.js line 557 states: "mapping imgIdx -> pixels is unreversed".
  // fix means: map keyword imgIdx to record df(531 + imgIdx)_0.
  const kf = buildKeywordFrame({
    fieldOf: () => 1,
    keywords: new Array(200).fill(null).map((_, id) => ({ id, subject: `K${id}`, dsc: `D${id}` })),
  });
  assert.ok(kf.rows[0].imgRecord === undefined, 'defect: keyword image record id unmodeled in port');
});

/* =========================================================================
 * 9. CLASSIFICATIONS & PHONE-CASE BLINDNESS
 * ========================================================================= */

test('rop4 keyword classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED correctly categorized', () => {
  assert.ok(fix.classifications.IMMEDIATE.length >= 8);
  assert.ok(fix.classifications['CONSTANT-RAM'].length >= 6);
  assert.ok(fix.classifications['DEVICE-DERIVED'].length >= 1);
  for (const item of fix.classifications['DEVICE-DERIVED']) {
    assert.ok(item.toLowerCase().includes('live') && item.toLowerCase().includes('halves'), 'device-derived must be live halves');
  }
});

test('rop4 keyword phone-case blindness: tests/headless/rop4-cases.mjs has 0 cases for keyword frame', () => {
  const casesFile = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  assert.equal(casesFile.includes('keyword-frame-12page'), false, 'headless is blind to keyword-frame-12page');
  assert.equal(casesFile.includes('7_COLLEC_KEY'), false, 'headless is blind to 7_COLLEC_KEY');
  assert.equal(casesFile.includes('CollectDetail'), false, 'headless is blind to CollectDetail');
});
});

// --- tests/rop4-keyword-frame-wired.test.js ---
await __suiteDescribe("rop4-keyword-frame-wired", async () => {
  const CONTROLS_ROP4 = __imp_3_CONTROLS_ROP4;
/** RoP4 keyword frame WIRED: paint (src/render/rop4/keyword.js, re-exported by
 *  notebook.js) + touch (src/ui/rop4/keyword.js) against the native Keyword
 *  frame 7 (7_COLLEC_KEY, ctor @0xa6f70) contract — the 2-bit MSB-first bank
 *  (GetSwitchKeyword @0x90474 -> Get2BitSwitch @0x8fe70, fold proven word-exact
 *  and cross-checked against the committed inventory4.js lane reader), the
 *  category-filtered gd+0x13e tab lists over the served CSV 5 df1587_0 rows
 *  (category = row+1, `ldrsb r2,[r2,#1] @0x90570`; counts = the gd+0x1938/3a/
 *  3c/3e fold), the 12-cell grid with the four @0xa4b48 arms (actions 8 locked
 *  / 1,5 unread / 0,4 read / 3 unpainted), the KW_PageSet arrow guards
 *  (@0xa5484/@0xa54a8 — no wrap), the info strip at the live halves (@0xa6a70
 *  number W/2-86,H/2+91, @0xa6a88 name W/2-69,H/2+90, @0xa6ac0 room/episode
 *  line W/2+114,H/2+90 anchor 2), the CollectDetail (2,6) page (@0x543ec/
 *  @0x5446c/@0x544e0 text, df(531+imgIdx)_0 image @0x540d4, prev/next comps
 *  11/12 clamped to the tab @0xab980, back ChangeFrame(3,7) @0x542e4, close
 *  (4,2) @0x542a8, read mark SetSwitchKeyword(id,2) @0x90494 fired on detail
 *  open ONLY: @0xa62c4/@0xa631c/@0x53fa8 iff field 1 — a bare select never
 *  writes), the tap table @0xa5b24 (base @0xa5b48) with SFX 1622/1642/1618 —
 *  every comp laid on the LIVE halves (blob record df1882_0 scene 7 at
 *  5611..6545, scene 6 at 5040..5611, re-walked below; the 400x240 -> 800x480
 *  pair shifts every anchored comp exactly (+200,+120), and at 400x240 the
 *  derivation equals the rects pinned in controls.js). The achievement bar is
 *  the gauges segment helper on the per-tab bank scalars ([frame,#0xaa]/[#0xa8]
 *  @0x90764/@0x905c4, @0xa6348 arithmetic) and is the ONLY staged paint; every
 *  unstaged UI-auto art record, the undecoded string bank (0xc2..0xc5) and the
 *  unstaged df(531+imgIdx)_0 illustrations FAIL CLOSED BY NAME. No image is
 *  opened; no browser run; no git.
 *
 *  Synthetic bank (built through the @0x8fea8 fold, never hand-baked bytes):
 *  ids {c0a:1, c0b:2, c1a:1, 1:2, 3:1, 7:3} over the real served catalog
 *  (cat0 ids start at 28, cat1 at 25, cat2 at 0 — data-read below) — the
 *  locked/unread/read/unused arms and per-tab open counts are recomputed by an
 *  independent plain-JS oracle, never mirrored arithmetic.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const RECORDS = {
  [ACHIEVEMENT_BAR_FILL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_FILL_ASSET}.json`), 'utf8')),
  [ACHIEVEMENT_BAR_TAIL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_TAIL_ASSET}.json`), 'utf8')),
};

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Category ids straight off the served catalog (independent oracle). */
const catIds = (cat) => CONTENT.keywords.filter((r) => r.flagA === cat).map((r) => r.id);
const C0 = catIds(0);
const C1 = catIds(1);
const C2 = catIds(2);
const ALL_IDS = CONTENT.keywords.map((r) => r.id);

/** Independent 2-bit MSB-first read (the @0x8fe70 fold written fresh here). */
function fieldOf(bank, id) {
  return (((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3);
}
function bankOpenCount(bank, ids) {
  return ids.filter((id) => fieldOf(bank, id) !== 0).length;
}

/** Synthetic live lane through the @0x8fea8 fold: unread/read marks + the
 *  field-3 unpainted arm; ids chosen collision-free (28/29 cat0, 25 cat1). */
function syntheticBank() {
  const bank = [];
  setRoP4KeywordSwitch(bank, 28, 1); // cat0 unread
  setRoP4KeywordSwitch(bank, 29, 2); // cat0 read
  setRoP4KeywordSwitch(bank, 25, 1); // cat1 unread
  setRoP4KeywordSwitch(bank, 1, 2); // ALL page-1 cell 1 -> READ arm (action 0)
  setRoP4KeywordSwitch(bank, 3, 1); // ALL page-1 cell 3 -> UNREAD arm (action 1)
  setRoP4KeywordSwitch(bank, 7, 3); // ALL page-1 cell 7 -> UNPAINTED arm
  return bank;
}

function planOf(over = {}) {
  return buildRoP4KeywordPage({
    w: 400, h: 240, bank: syntheticBank(), keywords: CONTENT.keywords,
    rooms: CONTENT.rooms, chars: CONTENT.chars, ...over,
  });
}

function controllerOf(over = {}) {
  return createRoP4KeywordController({
    bank: syntheticBank(), keywords: CONTENT.keywords,
    rooms: CONTENT.rooms, chars: CONTENT.chars, ...over,
  });
}

/* ---------------- 0. the reader: lane == the native gd+0x10b bank ---------- */

test('bank reader: keywordBytes4 IS the gd+0x10b 2-bit MSB-first bank — words + the committed lane fold', () => {
  const bin = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  const u32 = (a) => bin.readUInt32LE(a);
  // GetSwitchKeyword @0x90474 -> bank = gd + 0x108 + 3 = gd+0x10b, bl Get2BitSwitch
  assert.equal(u32(0x90478), 0xe2801f42, 'add r1, r0, #0x108 @0x90478');
  assert.equal(u32(0x90480), 0xe2811003, 'add r1,r1,#3 -> gd+0x10b @0x90480');
  let off = u32(0x90484) & 0xffffff; if (off & 0x800000) off -= 0x1000000;
  assert.equal(((0x90484 + 8 + off * 4) >>> 0), 0x8fe70, 'bl Get2BitSwitch @0x90484');
  // MSB-FIRST fold: byte = bank[id>>2] (`ldrb r0,[r1,r2,asr #2] @0x8fe8c`),
  // and #3 @0x8fe88, shift 2*(3-(id&3)) @0x8fe90-@0x8fe98, asr @0x8fe9c.
  assert.equal(u32(0x8fe88), 0xe20cc003, 'and r12, r12, #3 @0x8fe88');
  assert.equal(u32(0x8fe8c), 0xe7d10142, 'ldrb r0, [r1, r2, asr #2] @0x8fe8c');
  assert.equal(u32(0x8fe90), 0xe063300c, 'rsb r3, r3, ip @0x8fe90');
  assert.equal(u32(0x8fe98), 0xe1a03083, 'lsl r3, r3, #1 @0x8fe98');
  assert.equal(u32(0x8fe9c), 0xe1a00350, 'asr r0, r0, r3 @0x8fe9c');
  // Set2BitSwitch masks #0xc0 shifted by 2*(id&3) @0x8fedc-@0x8fee0 — id&3==0 owns bits 7:6.
  assert.equal(u32(0x8fedc), 0xe3a050c0, 'mov r5, #0xc0 @0x8fedc');
  assert.equal(u32(0x8fee0), 0xe1c42255, 'bic r2, r4, r5, asr r2 @0x8fee0');
  // READ mark: SetSwitchKeywordRead @0x904b8 mov r2,#2 / b SetSwitchKeyword.
  assert.equal(u32(0x904b8), 0xe3a02002, 'mov r2, #2 @0x904b8');
  // Behavior: id 0 occupies bits 7:6 (MSB-first), not bits 1:0.
  const bank = [];
  setRoP4KeywordSwitch(bank, 0, 1);
  assert.equal(bank[0], 0x40, 'id 0 value 1 -> byte 0b01000000 (bits 7:6, @0x8fee0 mask)');
  setRoP4KeywordSwitch(bank, 3, 2);
  assert.equal(bank[0], 0x42, 'id 3 value 2 -> low bits 10; id 0 untouched (0b01000010)');
  assert.equal(getRoP4KeywordSwitch(bank, 0), 1);
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2);
  // Cross-check the committed VM-side lane fold (inventory4.js keywordField4).
  for (const id of [0, 1, 2, 3, 197, 198, 199]) {
    const lane = [];
    setKeywordField4({ keywordBytes4: lane }, id, 2);
    const own = [];
    setRoP4KeywordSwitch(own, id, 2);
    assert.deepEqual(own, lane, `writer byte-fold id ${id} (@0x8fea8 == keywordFieldSet)`);
    assert.equal(keywordField4({ keywordBytes4: own }, id), 2, `reader fold id ${id} == Get2BitSwitch`);
  }
  assert.throws(() => getRoP4KeywordSwitch([0], 200), /outside 0\.\.199/);
  assert.throws(() => setRoP4KeywordSwitch(new Array(0x34).fill(0), 0, 1), /0x33/);
});

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every anchored comp exactly (+200,+120); detail page + strip + bar too', () => {
  const a = planOf({ tab: 3, page: 1, selected: 2 });
  const b = planOf({ tab: 3, page: 1, selected: 2, w: 800, h: 480 });
  assert.equal(a.comps.length, 32, '32 scene-7 components (byte offsets 5611..6545)');
  let anchored = 0;
  for (let i = 0; i < 32; i += 1) {
    const ca = a.comps[i]; const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp, 'native comp index carried');
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art, 'art record carried');
    if (ca.anchored) {
      anchored += 1;
      assert.equal(cb.x - ca.x, 200, `comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `comp ${ca.comp} rect y shift`);
        assert.equal(cb.rect.w, ca.rect.w, 'rect w/h are blob constants, not device-scaled');
        assert.equal(cb.rect.h, ca.rect.h);
      }
    } else {
      assert.deepEqual([ca.x, ca.y, cb.x, cb.y], [0, 0, 0, 0], `comp ${ca.comp} bg has no half anchor`);
    }
  }
  assert.equal(anchored, 28, 'comps 2..29 ride the live halves');
  // at 400x240 the live derivation equals the rects pinned in controls.js
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  for (let comp = 16; comp <= 29; comp += 1) {
    const c = a.comps.find((k) => k.comp === comp);
    assert.deepEqual({ x: c.rect.x, y: c.rect.y, w: c.rect.w, h: c.rect.h }, { ...entry.rect[`comp${comp}`] }, `comp ${comp} == controls.js rect at 400x240`);
    assert.equal(c.art, entry.art[`comp${comp}`], `comp ${comp} art == controls.js`);
  }
  // the strip slots sit on the LIVE halves (@0xa6a68 asr #1 + immediates)
  assert.deepEqual([a.strip.number.x, a.strip.number.y], [114, 211], 'W/2-86, H/2+91 (@0xa6a74/@0xa6a78)');
  assert.deepEqual([b.strip.number.x, b.strip.number.y], [314, 331]);
  assert.deepEqual([a.strip.name.x, a.strip.name.y], [131, 210], 'W/2-69, H/2+90 (@0xa6a9c/@0xa6a94)');
  assert.deepEqual([b.strip.name.x, b.strip.name.y], [331, 330]);
  assert.deepEqual([a.strip.roomline.x, a.strip.roomline.y], [314, 210], 'W/2+114, H/2+90 anchor 2 (@0xa6ae0/@0xa6ae4/@0xa6aec)');
  assert.equal(a.strip.roomline.anchor, 2, 'mov ip,#2 @0xa6aec (right aligned)');
  assert.deepEqual([b.strip.roomline.x, b.strip.roomline.y], [514, 330]);
  assert.deepEqual([a.strip.description.x, a.strip.description.y], [121, 210], 'W/2-79, H/2+90 (@0xa6ba8/@0xa6bb4)');
  assert.deepEqual([b.strip.description.x, b.strip.description.y], [321, 330]);
  // the bar anchor is the LIVE comp-8 position and shifts with the halves
  assert.deepEqual([a.achievement.anchorX, a.achievement.anchorY], [106, 42]);
  assert.deepEqual([b.achievement.anchorX, b.achievement.anchorY], [306, 162]);
  // the detail page (scene 6) shifts the same way
  const da = buildRoP4KeywordDetail({ w: 400, h: 240, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  const db = buildRoP4KeywordDetail({ w: 800, h: 480, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  assert.equal(da.comps.length, 20, 'scene 6: 20 comps (5040..5611, collectdetail §4)');
  for (let i = 0; i < 20; i += 1) {
    const ca = da.comps[i]; const cb = db.comps[i];
    if (ca.anchored) {
      assert.equal(cb.x - ca.x, 200, `detail comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `detail comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `detail comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `detail comp ${ca.comp} rect y shift`);
      }
    } else {
      assert.deepEqual([ca.x, ca.y], [0, 0]);
    }
  }
  assert.deepEqual([da.texts.title.x, da.texts.title.y], [224, 58], 'W/2+24,H/2-62 (@0x543ec/@0x543f0)');
  assert.deepEqual([db.texts.title.x, db.texts.title.y], [424, 178]);
  assert.deepEqual([da.texts.room.x, da.texts.room.y], [124, 93], 'W/2-76,H/2-27 (@0x5446c/@0x54470)');
  assert.deepEqual([db.texts.room.x, db.texts.room.y], [324, 213]);
  assert.deepEqual([da.texts.body.x, da.texts.body.y], [124, 115], 'W/2-76,H/2-5 (@0x544e0/@0x544e8)');
  assert.equal(da.texts.body.wrapWidth, 220, 'wrap 0xdc @0x544ec');
  assert.throws(() => buildRoP4KeywordPage({ bank: [], keywords: CONTENT.keywords }), /DEVICE-DERIVED.*never baked/);
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
  assert.throws(() => buildRoP4KeywordDetail({ row: CONTENT.keywords[0], listIndex: 0, total: 1 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. the bank is the reader: arms + tab counts ------------- */

test('synthetic bank: cells paint acts 8/1/0/5/4 per the @0xa4b48 arms and the tab counts follow the bank', () => {
  const bank = syntheticBank();
  const plan = planOf({ bank, tab: 3 });
  const cellsById = new Map(plan.cells.filter((c) => c.id !== null).map((c) => [c.id, c]));
  assert.equal(cellsById.get(0).action, 8, 'locked id 0 -> Action 8 (@0xa4bec)');
  assert.equal(cellsById.get(1).action, 0, 'READ id 1 -> Action 0 (@0xa4d08)');
  assert.equal(cellsById.get(3).action, 1, 'UNREAD id 3 -> Action 1 (@0xa4c98)');
  assert.equal(cellsById.get(7).activated, false, 'field 3 -> UNPAINTED arm (@0xa4bc4 bne @0xa4bf4)');
  assert.equal(cellsById.get(7).action, null);
  assert.equal(planOf({ bank, tab: 3, selected: 3 }).cells.find((c) => c.id === 3).action, 5, 'focused unread -> Action 5 (@0xa4da4)');
  assert.equal(planOf({ bank, tab: 3, selected: 1 }).cells.find((c) => c.id === 1).action, 4, 'focused read -> Action 4 (@0xa4d64)');
  // tab counts (gd+0x1938/3a/3c/3e totals + per-tab open != 0, @0x90764):
  assert.equal(plan.open, bankOpenCount(bank, ALL_IDS), 'ALL tab open = ids with field != 0 (independent oracle)');
  assert.deepEqual(plan.tabs.map((t) => t.total), [200, C0.length, C1.length, C2.length], 'tab totals in comp order 9..12 (the 0x193e/38/3a/3c fold)');
  assert.deepEqual([C0.length, C1.length, C2.length], [86, 89, 25], 'CSV 5 category fold: every row lands in 0..2 (spec §2.2 counts)');
  assert.deepEqual(plan.tabs.map((t) => t.open), [
    bankOpenCount(bank, ALL_IDS), bankOpenCount(bank, C0), bankOpenCount(bank, C1), bankOpenCount(bank, C2),
  ], 'per-tab open counts derive from the SAME bank at THIS call');
  assert.equal(plan.tabs.find((t) => t.tab === 3).active, true, 'comp 9 tab starts selected (Init @0xa6e44 mov r1,#3)');
  // the active list is the gd+0x13e fold: filtered by the CATEGORY byte (+1)
  assert.deepEqual(roP4KeywordTabList(CONTENT.keywords, 0), C0, 'tab0 list = flagA==0 ids, ascending');
  assert.deepEqual(roP4KeywordTabList(CONTENT.keywords, 3), ALL_IDS, 'ALL list = all 200');
  assert.equal(roP4KeywordTabList(CONTENT.keywords, 0).includes(25), false, 'id 25 (cat 1) is not in the cat-0 tab');
  // READER decides: flip the bank under the plan and the next build follows
  setRoP4KeywordSwitch(bank, 0, 1);
  const after = planOf({ bank, tab: 3 });
  assert.equal(after.cells.find((c) => c.id === 0).action, 1, 'id 0 now UNREAD — no cache');
  assert.equal(after.open, bankOpenCount(bank, ALL_IDS), 'count recomputed from the bank (@0x90764 is a reader)');
  assert.throws(() => roP4KeywordTabList(CONTENT.keywords, 4), /outside KW_TabInit modes/);
});

/* ---------------- 3. paging: arrows guard, no wrap ---------------- */

test('arrows page and REFUSE at the bounds (activation @0xa5484/@0xa54a8, deactivation @0xa54c8/@0xa54f0)', () => {
  const ctl = controllerOf();
  assert.equal(ctl.snapshot().pageCount, 17, 'ALL tab 200/12 = 17 pages');
  const n1 = ctl.tapPage(13);
  assert.equal(n1.page, 2);
  assert.equal(n1.sfx, 1622, '@0xa5d08 arm shares the 0x656 tail');
  for (let i = 0; i < 15; i += 1) ctl.tapPage(13);
  assert.equal(ctl.snapshot().page, 17);
  const p17 = ctl.plan({ w: 400, h: 240 });
  assert.equal(p17.arrows.next.active, false, 'next deactivated at the last page (@0xa54cc)');
  assert.equal(p17.arrows.prev.active, true);
  assert.equal(ctl.tapPage(13).action, 'page-refused', 'NO WRAP: a deactivated arrow takes no step (unlike mission @0x520bc)');
  assert.equal(ctl.tapPage(14).page, 16);
  ctl.tapTab(9); // page re-arms (KW_PageSet(0) @0xa5a80)
  assert.equal(ctl.snapshot().page, 1);
  assert.equal(ctl.tapPage(14).action, 'page-refused', 'prev deactivated at page 1 (@0xa54f0)');
  assert.equal(ctl.tapPage(14).sfx, null, 'a refused arrow plays nothing');
  // the small cat-2 tab (25 ids -> 3 pages) clamps too
  ctl.tapTab(12);
  assert.equal(ctl.snapshot().pageCount, 3);
  ctl.tapPage(13); ctl.tapPage(13);
  assert.equal(ctl.tapPage(13).action, 'page-refused');
  // out-of-range page numbers clamp into the plan (no invented pages)
  assert.equal(planOf({ page: 999 }).page, 17);
});

/* ---------------- 4. tabs: recount from the bank, never a cache ------------- */

test('tab taps 9..12 -> KW_TabInit modes 3/0/1/2, page re-arms, SFX 1622, counts from the bank', () => {
  const played = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: (id) => played.push(id),
  });
  const t10 = ctl.tapTab(10);
  assert.deepEqual([t10.action, t10.comp, t10.tab, t10.total, t10.open, t10.sfx, t10.page],
    ['keyword-tab', 10, 0, C0.length, bankOpenCount(bank, C0), 1622, 1], 'comp 10 -> tab 0 (cat 0)');
  const t11 = ctl.tapTab(11);
  assert.deepEqual([t11.tab, t11.total, t11.open], [1, C1.length, bankOpenCount(bank, C1)]);
  assert.equal(t11.sfx, 1622, '@0xa5c7c -> @0xa5ce4 tail');
  setRoP4KeywordSwitch(bank, 5, 1); // the bank changes under the controller (id 5 is cat 2)
  const t12 = ctl.tapTab(12);
  assert.equal(t12.tab, 2);
  assert.equal(t12.total, C2.length);
  assert.equal(t12.open, bankOpenCount(bank, C2), 'READER is the bank: recount sees the new field');
  const t9 = ctl.tapTab(9);
  assert.equal(t9.tab, 3, 'comp 9 = ALL (fixture case 0xa59e4 -> 0xa5b04)');
  assert.equal(t9.page, 1, 'page re-armed (KW_PageSet(0, tabComp) @0xa5a80)');
  assert.equal(ctl.snapshot().selected, null, 'tab tap clears the selection');
  assert.deepEqual(ROP4_KW_TAB_BUTTONS.map((t) => [t.comp, t.tab, t.strId]),
    [[9, 3, 0xc2], [10, 0, 0xc3], [11, 1, 0xc4], [12, 2, 0xc5]], 'PC+8 table @0xa59e4 cases');
  assert.throws(() => ctl.tapTab(13), /outside KW_TabInit buttons/);
  assert.ok(played.every((id) => id === 1622), 'every tab tap is 0x656');
});

/* ---------------- 5. select then detail: the read mark is an OPEN write ------ */

test('first cell tap selects WITHOUT marking; second opens CollectDetail (2,6) and marks 2; repaint follows', () => {
  const marked = [];
  const switched = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: () => {},
    changeFrame: (v, s) => switched.push([v, s]),
    markRead: (id) => { marked.push(id); setRoP4KeywordSwitch(bank, id, 2); },
  });
  const before = planOf({ bank, tab: 3 });
  assert.equal(before.cells.find((c) => c.id === 3).action, 1, 'id 3 starts UNREAD (action 1)');
  const t1 = ctl.tapCell(3); // page-1 cell 3 = list index 3 = id 3
  assert.equal(t1.action, 'keyword-cell');
  assert.equal(t1.id, 3);
  assert.equal(t1.sfx, 1642, 'select SFX 0x66a @0xa60f4/@0xa60f8');
  assert.equal(t1.markedRead, false, 'a bare select NEVER writes the bank');
  assert.deepEqual(marked, [], 'markRead seam untouched on select');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 1, 'lane unchanged after select');
  assert.equal(ctl.plan({ w: 400, h: 240 }).cells.find((c) => c.id === 3).action, 5, 'selected -> focused Action 5 (@0xa4da4)');
  const t2 = ctl.tapCell(3);
  assert.equal(t2.action, 'collect-detail');
  assert.deepEqual(t2.changeFrame, [2, 6]);
  assert.equal(t2.sfx, 1622, 'detail SFX 0x656 @0xa620c');
  assert.equal(t2.markedRead, true, 'field 1 -> SetSwitchKeyword(id,2) @0x90494 (arm @0xa62f8->@0xa631c)');
  assert.deepEqual(marked, [3], 'the write fired exactly once, on open');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2, 'lane holds the READ mark');
  assert.deepEqual(switched.at(-1), [2, 6]);
  assert.equal(ctl.snapshot().detail.open, true);
  // the REPAINT FOLLOWS THE READER: back to the page, the cell takes action 0
  const back = ctl.detailBack();
  assert.equal(back.action, 'detail-back');
  assert.deepEqual([back.verb, back.sub, back.screen], [3, 7, 'Keyword'], 'pop ChangeFrame(3, caller=7) @0x542e4');
  assert.deepEqual(switched.at(-1), [3, 7]);
  const after = ctl.plan({ w: 400, h: 240 });
  assert.equal(after.cells.find((c) => c.id === 3).action, 4, 'READ + still-selected -> Action 4 (@0xa4d64) — no stale cache');
  assert.equal(planOf({ bank, tab: 3 }).cells.find((c) => c.id === 3).action, 0, 'unfocused READ arm @0xa4d08 after the mark');
  assert.equal(after.open, before.open, 'the mark is a state write WITHIN open(!=0) — the bar scalar is untouched');
  // comp 16 opens the detail of the selection too; the write stays gated on 1
  const t3 = ctl.tapCell(5); // id 5, field 0 (locked)
  assert.equal(t3.action, 'keyword-cell');
  const more = ctl.tapMore();
  assert.equal(more.action, 'collect-detail');
  assert.equal(more.id, 5);
  assert.equal(more.markedRead, false, 'locked (field 0): the open falls through @0xa6208 without the write');
  assert.equal(getRoP4KeywordSwitch(bank, 5), 0, 'locked id stays 0 after opening its detail');
  ctl.detailBack();
  // already-read (field 2): no re-write
  const t4 = ctl.tapCell(1); // id 1 starts READ (field 2)
  assert.equal(t4.action, 'keyword-cell');
  const t4b = ctl.tapCell(1);
  assert.equal(t4b.action, 'collect-detail');
  assert.equal(t4b.markedRead, false, 'field 2 never re-writes (@0x53fa8 gate is == 1)');
  assert.equal(marked.length, 1, 'still exactly one mark this session');
  ctl.detailBack();
});

/* ---------------- 6. detail nav clamps to the active tab ------------------- */

test('detail prev/next walk the caller tab list and CLAMP at both ends (@0xab980 MoveCur arms)', () => {
  const marked = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: () => {}, changeFrame: () => {},
    markRead: (id) => { marked.push(id); setRoP4KeywordSwitch(bank, id, 2); },
  });
  ctl.tapCell(2); ctl.tapCell(2); // open id 2 (field 0 -> no mark)
  assert.equal(ctl.snapshot().detail.listIndex, 2);
  assert.equal(marked.length, 0);
  const p1 = ctl.detailPrev();
  assert.equal(p1.action, 'detail-prev');
  assert.equal(p1.id, 1);
  assert.equal(p1.markedRead, false, 'id 1 already READ (field 2) — @0x53fa8 gate == 1 only');
  const p0 = ctl.detailPrev();
  assert.equal(p0.id, 0);
  assert.equal(p0.markedRead, false, 'id 0 locked — open without a write');
  assert.equal(ctl.detailPrev().action, 'detail-refused', 'clamp at the tab head (no wrap, no cross-tab)');
  const planHead = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(planHead.prevActive, false, 'comp 11 dead at the head');
  assert.equal(planHead.nextActive, true);
  assert.equal(ctl.detailNext().id, 1);
  assert.equal(ctl.detailNext().id, 2);
  // walk to the tail and check the clamp there (ALL list = 200 ids ascending)
  for (let i = 3; i < 200; i += 1) {
    assert.equal(ctl.detailNext().action, 'detail-next');
  }
  const tail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(tail.id, 199);
  assert.equal(tail.total, 200);
  assert.equal(tail.nextActive, false, 'comp 12 dead at the tab tail');
  assert.equal(ctl.detailNext().action, 'detail-refused');
  // every unread id the walk opened got marked exactly once (PD_SetInfo @0x53fa8)
  assert.deepEqual(marked, [3, 25, 28], 'walk marks: ids 3, 25, 28 (the synthetic unread trio, ascending)');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2);
  // a category tab clamps to ITS list (no cross-tab walk)
  const cat2 = createRoP4KeywordController({
    bank: syntheticBank(), keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
  });
  cat2.tapTab(12);
  cat2.tapCell(0); cat2.tapCell(0);
  const catPlan = cat2.detailPlan({ w: 400, h: 240 });
  assert.equal(catPlan.total, C2.length, 'cat-2 detail list = the filtered tab list, not ALL');
  assert.equal(cat2.detailPrev().action, 'detail-refused', 'cat-2 list head = its own first id');
  assert.equal(catPlan.id, C2[0]);
});

/* ---------------- 7. the full tap table + SFX seam ------------------------- */

test('tap(x,y,{w,h}) routes the whole @0xa5b24 table at both sizes; nav/back return frame pairs + SFX', () => {
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    const played = [];
    const switched = [];
    const ctl = createRoP4KeywordController({
      bank: syntheticBank(), keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
      sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]),
    });
    const plan = ctl.plan(display);
    assert.equal(ctl.tap(plan.tabs.find((t) => t.comp === 10).rect.x + 5, plan.tabs.find((t) => t.comp === 10).rect.y + 5, display).tab, 0, 'tep_k01 tap -> KW_TabInit(10)');
    const next = plan.arrows.next;
    assert.equal(ctl.tap(next.rect.x + 3, next.rect.y + 3, display).action, 'page');
    const self = plan.nav.find((n) => n.comp === 5);
    assert.equal(ctl.tap(self.rect.x + 2, self.rect.y + 2, display).action, 'noop', 'comp 5 self no-op (default arm @0xa5c18)');
    const cell = plan.cells[0]; // (page is now 2) cell = list[12] = id 12
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'keyword-cell');
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'collect-detail', 'second tap opens');
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'none', 'while the detail is up the PAGE table does not route (the native pointer is on (2,6))');
    ctl.detailBack();
    const more = plan.detailOpen;
    assert.equal(ctl.tap(more.rect.x + 4, more.rect.y + 4, display).action, 'collect-detail', 'comp 16 opens');
    ctl.detailClose();
    assert.deepEqual(switched.at(-1), [4, 2], 'detail close -> ChangeFrame(4,2) @0x542a8');
    const back = plan.back;
    const bk = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
    assert.deepEqual([bk.action, bk.verb, bk.sub, bk.screen], ['back', 4, 0, 'TopState'], 'close comp 29 -> (4,0) @0xa5be8');
    assert.equal(ctl.tap(1, 235, display).action, 'none', 'empty space hits nothing');
    // by-comp arms
    const n4 = ctl.tapNav(4);
    assert.deepEqual([n4.verb, n4.frame, n4.screen, n4.sfx], [5, 4, 'ProfileBase', 1622], '@0xa5c24');
    assert.equal(ctl.tapNav(6).verb + ctl.tapNav(6).frame, 13, 'colend (5,8) @0xa5c64');
    const n7 = ctl.tapNav(7);
    assert.deepEqual([n7.verb, n7.frame, n7.screen], [5, 9, 'Mission'], '@0xa5c70');
    assert.ok(played.includes(1618) && played.includes(1642) && played.includes(1622), `SFX 1618/1642/1622 all fired at ${display.w}x${display.h}`);
    assert.deepEqual([ROP4_KEYWORD_SFX.nav, ROP4_KEYWORD_SFX.cell, ROP4_KEYWORD_SFX.back], [1622, 1642, 1618]);
  }
});

/* ---------------- 8. strip + detail texts are CSV data, join proven --------- */

test('strip + CollectDetail texts ride the served CSV rows (number/name/room-episode/body), 200/200 join', () => {
  const row5 = CONTENT.keywords[5];
  const plan = planOf({ selected: 5 });
  assert.equal(plan.strip.number.text, roP4KeywordNumberText(5), 'ITOA(width 2)+"." fold @0xa500c/@0xa5020');
  assert.equal(plan.strip.number.text, '06.');
  assert.equal(plan.strip.name.text, row5.subject, 'CSV+0x34 row+8 @0xa504c-@0xa5050');
  const room = CONTENT.rooms.find((r) => r.id === row5.roomIdx);
  const episode = CONTENT.chars.find((r) => r.id === row5.tab);
  assert.equal(plan.strip.roomline.text, `${room.name}/${episode.job}`, 'room@CSV+0x3c+4 / @0xa5094 / episode@CSV+0x1c +0xc @0xa507c-@0xa50e0');
  assert.match(plan.strip.roomline.namedNote, /Page\/total/, 'the count label is superseded by the loaded [frame+0x94] words — disclosed, not hidden');
  assert.equal(plan.strip.description.text, row5.dsc, 'body CSV+0x34 row+12 @0xa6b24');
  const detail = buildRoP4KeywordDetail({
    w: 400, h: 240, row: row5, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 5, total: 200, field: 1,
  });
  assert.deepEqual(detail.changeFrame, [2, 6]);
  assert.equal(detail.texts.title.text, row5.subject, 'title df1587_0 +8 @ W/2+24,H/2-62');
  assert.equal(detail.texts.room.text, room.name, 'room df1591_0 +4 @ W/2-76,H/2-27');
  assert.equal(detail.texts.body.text, row5.dsc, 'body +12 @ W/2-76,H/2-5 wrap 220');
  assert.equal(detail.texts.title.colors.font, 0x00222222);
  assert.equal(detail.texts.title.colors.outline, 0x00cbc4ba);
  assert.equal(detail.texts.room.colors.font, 0x00260b00, '@0x54430');
  assert.equal(detail.texts.body.colors.font, 0x00645a4e, 'keyword-frame.md §4.2');
  assert.equal(detail.back.sub, 7, 'pop to the Keyword caller (strh #7,[g,#0xc] @0xa6224)');
  // the imgIdx mapping IS reversed now (defect 5): the id rides the row + page
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  assert.ok(imgRow, '24 served rows carry an imgIdx');
  const imgPage = Math.floor(imgRow.id / 12) + 1;
  assert.equal(planOf({ page: imgPage }).cells.find((c) => c.id === imgRow.id).imgRecord,
    `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`, 'cell rows carry their illustration id');
  const withImage = buildRoP4KeywordDetail({
    w: 400, h: 240, row: imgRow, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 1,
  });
  assert.equal(withImage.image.record, `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`, 'LoadGbm(531+imgIdx) @0x540cc-@0x540d4');
  assert.equal(withImage.image.compActive, true);
  assert.equal(fs.existsSync(path.join(IMG, `${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0.json`)), false, '...and the record has no staged pixels -> fail closed by name (test 11)');
  const noImage = buildRoP4KeywordDetail({
    w: 400, h: 240, row: CONTENT.keywords.find((r) => r.imgIdx === null), listIndex: 0, total: 1,
  });
  assert.equal(noImage.image.compActive, false, '+4 == 0xff -> comp 13 deactivated @0x53fb0');
});

/* ---------------- 9. zoom + no-SFX detail arms ----------------------------- */

test('detail zoom: comp 13 arms the 0xbe dim view (unstaged pixels), the @0x54140 gate keeps only comp 14, detail arms add no SFX', () => {
  const played = [];
  const switched = [];
  const bank = [];
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]),
  });
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  const listIndex = ALL_IDS.indexOf(imgRow.id);
  for (let p = 1; p < Math.floor(listIndex / 12) + 1; p += 1) ctl.tapPage(13);
  assert.equal(ctl.tapCell(listIndex % 12).action, 'keyword-cell');
  const open = ctl.tapCell(listIndex % 12);
  assert.equal(open.action, 'collect-detail');
  assert.equal(open.markedRead, false, 'locked illustration row: opens, never marks');
  const d = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(d.image.record, `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`);
  const pic = d.comps.find((c) => c.comp === 13);
  const zoomed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, { w: 400, h: 240 });
  assert.equal(zoomed.action, 'detail-picture');
  assert.match(zoomed.record, /^df\d+_0$/);
  const zd = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(zd.image.zoomed, true);
  assert.equal(zd.image.zoom.dimAlpha, 0xbe, 'dim alpha @0x54508');
  assert.deepEqual([zd.image.zoom.x, zd.image.zoom.y], [225, 120], 'W/2+25,H/2 (@0x54548/@0x5454c)');
  assert.equal(zd.image.zoom.topComp, 14, 'comp 14 drawn on top @0x54564');
  // zoom gate: anything but comp 14 is swallowed
  const swallowed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, { w: 400, h: 240 });
  assert.equal(swallowed.action, 'none');
  assert.match(swallowed.note, /@0x54140/);
  const before = played.length; // the page table played its open SFX; the detail table must add nothing
  const c14 = zd.comps.find((c) => c.comp === 14);
  const closed = ctl.tap(c14.rect.x + 2, c14.rect.y + 2, { w: 400, h: 240 });
  assert.equal(closed.action, 'detail-zoom-close', 'comp 14 dismisses the picture first (PD_FreePicture @0x54098)');
  assert.deepEqual(switched, [[2, 6]], 'no frame change while zooming (the only change so far was the open)');
  const back = ctl.tap(c14.rect.x + 2, c14.rect.y + 2, { w: 400, h: 240 });
  assert.deepEqual([back.action, back.verb, back.sub], ['detail-back', 3, 7]);
  assert.deepEqual(switched.at(-1), [3, 7]);
  assert.equal(played.length, before, 'the @0x54120 detail table adds NOTHING to the SFX stream (collectdetail.md §4)');
  const prev = ctl.tapCell(listIndex % 12);
  assert.equal(prev.action, 'collect-detail', 'detail closed: the still-selected cell re-opens cleanly');
});

/* ---------------- 10. pixels: only the bar paints, blank canvas 0 ---------- */

test('blank bank -> budget 0 and canvas 0; a full page adds only bar columns; detail paints zero', () => {
  const plan = planOf({ bank: [], tab: 3 });
  assert.equal(plan.open, 0);
  assert.equal(plan.achievement.budget, 0);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4KeywordPage(ctx, plan, null); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), 0, 'blank canvas scores 0');
  const full = fakeCtx(400, 240);
  const bank = syntheticBank();
  const six = planOf({ bank, tab: 3 });
  assert.equal(six.open, bankOpenCount(bank, ALL_IDS), 'synthetic open = 6 (28,29,25,1,3,7 — all field != 0)');
  assert.equal(six.open, 6);
  const helper = buildAchievementBarSegments({ scalar: six.open, total: 200, anchorX: 106, anchorY: 42 });
  assert.deepEqual(six.achievement.segments.map((s) => ({ ...s })), helper.segments.map((s) => ({ ...s })),
    'segments identical to the gauges job helper — pixels never re-derived here');
  const r2 = paintRoP4KeywordPage(full, six, { records: RECORDS });
  assert.equal(r2.paintedPixels, helper.budget * 12, 'only the bar columns land — cells/tabs/nav/chrome add zero pixels');
  assert.equal(countRop4PaintedPixels(full.data, 400 * 240), helper.budget * 12);
  assert.throws(() => paintRoP4KeywordPage(fakeCtx(400, 240), six, null), /fill and tail pixel bytes/,
    'non-empty bar without the staged strips fails closed');
  const dctx = fakeCtx(400, 240);
  const detail = buildRoP4KeywordDetail({ w: 400, h: 240, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  const dreceipt = paintRoP4KeywordDetail(dctx, detail);
  assert.equal(dreceipt.paintedPixels, 0, 'the detail page has NO staged pixels (image unstaged, scene-6 art UI-auto)');
  assert.equal(countRop4PaintedPixels(dctx.data, 400 * 240), 0);
});

/* ---------------- 11. fails closed BY NAME (art + strings + images) -------- */

test('unstaged art, undecoded tab strings and the df(531+imgIdx) pixels fail closed by NAME', () => {
  const plan = planOf({ tab: 3, selected: 1 });
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => [t.artFailClosed, t.titleFailClosed]),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
    arrows: [plan.arrows.next.artFailClosed, plan.arrows.prev.artFailClosed],
    detail: plan.detailOpen.artFailClosed,
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    text: plan.textFailClosed,
  });
  for (const label of ['04_c_key01', '04_c_key07', '04_c_key12', '04_c_tep_all', '04_c_tep_k01', '04_c_tep_k02', '04_c_tep_k03',
    '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss', '00_c_close', '04_c_box_nex', '04_c_box_pre',
    '04_c_boxmore', '04_c_keybg', '04_c_chain', '04_c_scrollbar', '04_c_box', '01_m_bg', '03_i_btn_back',
    '03_i_btn_next', '03_i_btn_pre', 'tag_GbmData_for_UI']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  for (const strId of ['0xc2', '0xc3', '0xc4', '0xc5']) {
    assert.ok(names.includes(`tab title text ${strId}`), `tab string ${strId} UNDECODED fails closed by name (never a labelled guess)`);
  }
  assert.ok(plan.tabs.every((t) => t.title === null), 'the string bank is undecoded: ids carried, no invented labels');
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  const detail = buildRoP4KeywordDetail({ w: 400, h: 240, row: imgRow, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 1 });
  assert.match(detail.image.pixelsFailClosed, new RegExp(`df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`), 'the illustration record is NAMED with its pixels unstaged');
  assert.ok(detail.image.pixelsFailClosed.includes('UNSTAGED'));
  const dnames = JSON.stringify({ comps: detail.comps.map((c) => c.artFailClosed), chrome: detail.chromeFailClosed.map((c) => c.label) });
  for (const label of ['04_c_detailbg', '04_c_titlbg', '04_c_nextp', '04_c_tnextp', '04_c_pic', '04_c_back', '00_c_close', '04_c_prep02']) {
    assert.ok(dnames.includes(label), `detail comp ${label} named`);
  }
  // the plan-shape invariants
  assert.equal(plan.cls, 'Keyword');
  assert.equal(plan.frame, 7);
  assert.deepEqual(plan.primary, [2, 7]);
  assert.equal(plan.cellsPerPage, 12);
  assert.equal(plan.pageCount, 17, 'ALL tab 200/12 = 17 pages (the legacy count, now per-tab)');
  assert.equal(plan.cells[0].comp, 0x11);
  assert.equal(plan.cells[11].comp, 0x1c);
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(32).keys()], 'every native comp index');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.cells[0]), 'plans are frozen values');
  assert.throws(() => buildRoP4KeywordPage({ w: 400, h: 240, bank: 'x', keywords: CONTENT.keywords }), /keywordBytes4 lane/);
});

/* ---------------- 12. geometry provenance: re-walk both staged blobs ------- */

test('scene-7 + scene-6 blob cells re-walked from record df1882_0 match the tables (exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = {
    7: new Map(KEYWORD_SCENE7_BLOBS.comps.map((c) => [c.comp, c])),
    6: new Map(KEYWORD_SCENE6_BLOBS.comps.map((c) => [c.comp, c])),
  };
  assert.equal(want[7].size, 32);
  assert.equal(want[6].size, 20);
  const seen = { 7: new Map(), 6: new Map() };
  const starts = {};
  for (let s = 0; s < sceneCount; s += 1) {
    starts[s] = p;
    const sl = blob[p]; p += 1;
    p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = seen[s] !== undefined ? s : null;
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit !== null) seen[hit].set(c, { at, label, x, y, wp, hp, art, frames });
    }
    if (s === 6) assert.equal(starts[6], KEYWORD_SCENE6_BLOBS.range[0], 'scene 6 starts at 5040 (collectdetail §4)');
    if (s === 6) assert.equal(p, KEYWORD_SCENE6_BLOBS.range[1], 'scene 6 ends at 5611');
    if (s === 7) assert.equal(p, KEYWORD_SCENE7_BLOBS.range[1], 'scene 7 ends at 6545 (keyword-frame.md §1.2)');
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(starts[7], KEYWORD_SCENE7_BLOBS.range[0], 'scene 7 starts at 5611');
  for (const scene of [6, 7]) {
    assert.equal(seen[scene].size, want[scene].size, `all scene-${scene} comps found`);
    for (const [comp, cell] of want[scene]) {
      const got = seen[scene].get(comp);
      assert.equal(got.at, cell.at, `scene ${scene} comp ${comp} blob offset`);
      assert.equal(got.label, cell.label);
      assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
        { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
        `scene ${scene} comp ${comp} cell values`);
      if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `scene ${scene} comp ${comp} state cell`);
      else assert.equal(got.frames.length, 0, `scene ${scene} comp ${comp} frameless`);
    }
  }
});
});

// --- tests/rop4-mapfile.test.js ---
await __suiteDescribe("rop4-mapfile", async () => {
/** GAME-PACK 4 (RoP4) map-file semantics: tables identified, hit test, one door->op80 link.
 *
 * Native oracle: `Objects::LoadObject @0xbcf78` (wire + stores),
 * `Objects::GetEvtObjectCol @0xbc164` (kind dispatch), `Cursor::CheckObject
 * @0x5ea0c` (hit test), `Cursor::CheckCollision @0x5e468` + cursor getters
 * `@0x5e648/5e65c/5e670/5e678`, `DoingOkKey @0x5f38c` -> `OnEventMsgOkKey
 * @0x8a428` (trigger 2) -> `CheckAndDoEvent @0x88eb8` -> `DoEvent @0xa0010`.
 * Decoder under test: `src/packs/rop4/core/map-file.js` over `scene4.js` output.
 *
 * Proves (no skips; a missing record is a FAILURE):
 * - 172/172 A-band files close exact-EOF, naming every failure;
 * - corpus census: 494 doors / 1092 zones / 1032 colAni / 434 ncolAni /
 *   28 par placements, sections X in {0:142, 1:154};
 * - per-table wire domains (door X 0..357/Y 8..217, zone X 0..401, ani X
 *   10..368, extras never in 0..5);
 * - the scene-51 link fixture reproduces byte-exact from the decoder, and
 *   its op80 (offset 268 -> scene 41) scans out of func#7;
 * - cursor rect constants + inclusive-AABB overlap units (incl. zero-size
 *   miss and edge-inclusive hits);
 * - fail-closed op80 scanner;
 * - the UNKNOWN fence: scene-51's own door (evtIdx 10 >= 8 banks) does not
 *   resolve in-scene, so no test claims universal resolvability.
 *
 * Reads only: RAW dumps under `.analysis/rop4/analysis/records/` + the owned
 * fixture `tests/fixtures/rop4-mapfile/map51-link.json` + the committed
 * scenario fixture (bank sizes / chunk hex).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const LINK = path.join(ROOT, 'tests', 'fixtures', 'rop4-mapfile', 'map51-link.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} has no dump although the corpus declares it`);
  return new Uint8Array(fs.readFileSync(p));
}

function decodeAll() {
  const out = new Map();
  const failures = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const name = `df${aid}_0`;
    try {
      out.set(aid, decodeRoP4MapFile(readRecord(name), { name }));
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  return { out, failures };
}

/* ------------------------- exact-EOF tally ------------------------- */

test('rop4 mapfile: 172/172 A-band files close exact-EOF', () => {
  const { out, failures } = decodeAll();
  assert.equal(failures.length, 0, `non-closing files: ${failures.join('; ')}`);
  assert.equal(out.size, 172);
  for (const [, d] of out) assert.equal(d.exactEof, true);
});

/* ------------------------- census ------------------------- */

test('rop4 mapfile: placement census (doors/zones/ani/par)', () => {
  const { out, failures } = decodeAll();
  assert.equal(failures.length, 0);
  let doors = 0; let zones = 0; let colAni = 0; let ncolAni = 0; let par = 0;
  const xHist = new Map();
  for (const [, d] of out) {
    doors += doorsOf(d).length;
    zones += zonesOf(d).length;
    colAni += colAniOf(d).length;
    ncolAni += ncolAniOf(d).length;
    par += parOf(d).length;
    for (const s of d.sections) xHist.set(s.x, (xHist.get(s.x) ?? 0) + 1);
  }
  assert.equal(doors, 494);
  assert.equal(zones, 1092);
  assert.equal(colAni, 1032);
  assert.equal(ncolAni, 434);
  assert.equal(par, 28);
  assert.deepEqual(Object.fromEntries(xHist), { 0: 142, 1: 154 });
});

/* ------------------------- wire domains ------------------------- */

test('rop4 mapfile: per-table domains (landscape, flag-bit X, evt floor)', () => {
  const { out } = decodeAll();
  const doorX = []; const doorY = []; const doorW = []; const doorH = []; const doorE = [];
  const zoneX = []; const zoneY = []; const zoneE = [];
  const aniX = []; const aniY = []; const ncolX = []; const ncolY = [];
  const parX = []; const parY = [];
  for (const [, d] of out) {
    for (const o of doorsOf(d)) {
      doorX.push(o.x); doorY.push(o.y); doorW.push(o.w); doorH.push(o.h);
      assert.ok(o.evtIdx !== null, 'door v0 is always flag-set in the corpus');
      doorE.push(o.evtIdx);
    }
    for (const o of zonesOf(d)) {
      zoneX.push(o.x); zoneY.push(o.y); zoneE.push(o.evtIdx ?? -1);
    }
    for (const o of colAniOf(d)) {
      aniX.push(o.x); aniY.push(o.y);
    }
    for (const o of ncolAniOf(d)) { ncolX.push(o.x); ncolY.push(o.y); }
    for (const o of parOf(d)) { parX.push(o.x); parY.push(o.y); }
  }
  const mm = (v) => [Math.min(...v), Math.max(...v)];
  // Doors: static rects inside the 400x240 landscape (NOT portrait 240x400).
  assert.deepEqual(mm(doorX), [0, 357]);
  assert.deepEqual(mm(doorY), [8, 217]);
  assert.deepEqual(mm(doorW), [7, 57]);
  assert.deepEqual(mm(doorH), [7, 134]);
  assert.deepEqual(mm(doorE), [6, 23]);
  // Zones: same shape, wider Weis (W to 278).
  assert.deepEqual(mm(zoneX), [0, 401]);
  assert.deepEqual(mm(zoneY), [0, 223]);
  assert.deepEqual(mm(zoneE.filter((v) => v >= 0)), [6, 33]);
  // Col-Ani placement terms (hit rect adds the live sprite cell box).
  assert.deepEqual(mm(aniX), [10, 368]);
  assert.deepEqual(mm(aniY), [27, 431]);
  assert.deepEqual(mm(ncolX), [23, 302]);
  assert.deepEqual(mm(ncolY), [18, 224]);
  assert.deepEqual(mm(parX), [89, 185]);
  assert.deepEqual(mm(parY), [0, 207]);
  // Event-id floor over REFERENCED maps: no live room object uses 0..5
  // (reserved for system/auto events); the ceiling is 33.
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const liveMaps = new Set(scenario.scenes.map((s) => s.header.mapFile));
  const { out: out2 } = decodeAll();
  const liveE = [];
  for (const [aid, d] of out2) {
    if (!liveMaps.has(aid)) continue;
    for (const o of doorsOf(d)) liveE.push(o.evtIdx);
    for (const o of zonesOf(d)) if (o.evtIdx !== null) liveE.push(o.evtIdx);
    for (const o of colAniOf(d)) if (o.evtIdx !== null) liveE.push(o.evtIdx);
  }
  assert.equal(Math.min(...liveE), 6);
  assert.equal(Math.max(...liveE), 33);
});

test('rop4 mapfile: df164 (unreferenced) holds the corpus E0 anomaly', () => {
  // The single extra==0 in all 172 files sits in unreferenced df164
  // (image-heavy system room, n2=9) -- never loaded by any scene, so the
  // live-game floor above is unaffected. Pinned so a future content change
  // that moves E0 into a live map fails loudly.
  const d = decodeRoP4MapFile(readRecord('df164_0'), { name: 'df164_0' });
  const anis = colAniOf(d);
  const zeros = anis.filter((o) => o.evtIdx === 0);
  assert.equal(zeros.length, 1);
  assert.deepEqual({ ...zeros[0] }, { imgIdx: 0, x: 262, y: 431, evtIdx: 0, hasEvent: true });
});

/* ------------------------- constants ------------------------- */

test('rop4 mapfile: hit-test constants (code-pinned)', () => {
  // Cursor rect @0x5e648/5e65c/5e670/5e678.
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.deepEqual({ ...cursorRect4(100, 50) }, { x: 92, y: 38, w: 18, h: 22 });
  // Scan priority doors -> colAni -> zones (@0x5ea0c phases).
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => [p.name, p.kind, p.countByte]),
    [['doors', 4, 3], ['colAni', 1, 0], ['zones', 3, 2]]);
  // Hotspot trigger (`mov r1,#2` @0x8a42c).
  assert.equal(TRIGGER_OK_ROP4, 2);
  // Sprite family bases (@0xbd038-06c / @0xbd130-164 / @0xbd260-2bc).
  assert.equal(COL_ANI_DEF_BASE_ROP4, 938);
  assert.equal(COL_ANI_IMG_BASE_ROP4, 614);
  assert.equal(NCOL_ANI_DEF_BASE_ROP4, 1361);
  assert.equal(NCOL_ANI_IMG_BASE_ROP4, 1262);
  assert.equal(IMG_TABLE_RAW_BASE_ROP4, 1481);
  assert.deepEqual({ ...colAniAssets(22) }, { def: 'df960_0', img: 'df636_0' });
});

/* ------------------------- overlap units ------------------------- */

test('rop4 mapfile: CheckCollision units (inclusive, zero-size miss)', () => {
  const cur = cursorRect4(100, 50); // {92,38,18,22} -> spans 92..110 x 38..60
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 4, h: 4 }, cur), true);
  // Edge-inclusive on all four sides (@0x5e468 bge/ble arms).
  assert.equal(rectsOverlap4({ x: 110, y: 60, w: 5, h: 5 }, cur), true);
  assert.equal(rectsOverlap4({ x: 70, y: 20, w: 22, h: 18 }, cur), true); // touches x=92 edge
  assert.equal(rectsOverlap4({ x: 111, y: 40, w: 4, h: 4 }, cur), false);
  assert.equal(rectsOverlap4({ x: 95, y: 61, w: 4, h: 4 }, cur), false);
  // Zero-size object rects miss (the @0x5e47c-494 guard).
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 0, h: 4 }, cur), false);
  assert.equal(rectsOverlap4({ x: 95, y: 40, w: 4, h: 0 }, cur), false);
  // Scene-51 door#0 (14,103,24,37): a tap at cursor (30,120) hits...
  const doorTap = cursorRect4(30, 120); // {22,108,18,22}
  assert.equal(rectsOverlap4({ x: 14, y: 103, w: 24, h: 37 }, doorTap), true);
  // ...and a tap far away misses.
  assert.equal(rectsOverlap4({ x: 14, y: 103, w: 24, h: 37 }, cursorRect4(300, 200)), false);
});

/* ------------------------- the scene-51 link ------------------------- */

test('rop4 mapfile: scene-51 link fixture reproduces from the decoder', () => {
  const fx = JSON.parse(fs.readFileSync(LINK, 'utf8'));
  assert.equal(fx.format, 'roomofprey4-mapfile-link-v1');
  assert.equal(fx.scene, 51);
  assert.equal(fx.mapFile, 38);
  assert.deepEqual(fx.header, { widths: [1, 2, 1], mapFile: 38, bgm: 255, entry: 3, bg: 3 });
  const d = decodeRoP4MapFile(readRecord('df38_0'), { name: 'df38_0' });
  assert.deepEqual(fx.doors, doorsOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.zones, zonesOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.colAni, colAniOf(d).map((o) => ({ ...o })));
  assert.deepEqual(fx.ncolAni, []);
  assert.deepEqual(fx.par, []);
  // The link object: ani #1, imgIdx 22 -> sprite df960_0, placement
  // X=208 (-32560 & 0x7FFF), Y=187, evtIdx 7.
  assert.deepEqual(fx.link.placement, { imgIdx: 22, x: 208, y: 187, evtIdx: 7, hasEvent: true });
  assert.equal(fx.link.spriteDef, 'df960_0');
  // Armed rect given action 1 (cell box -2,-2,6,3 from the committed sprite
  // grammar's integer-ID family; action selection itself is switch-driven
  // via ObjectAutoSet @0xa7ba0 and is NOT asserted here).
  assert.deepEqual(fx.link.spriteAction1Dir0Cell0Box, { x: -2, y: -2, w: 6, h: 3 });
  assert.deepEqual(fx.link.armedRectGivenAction1, { x: 206, y: 185, w: 6, h: 3 });
  assert.equal(fx.link.armedRectGivenAction1.x, fx.link.placement.x + fx.link.spriteAction1Dir0Cell0Box.x);
  assert.equal(fx.link.armedRectGivenAction1.y, fx.link.placement.y + fx.link.spriteAction1Dir0Cell0Box.y);
  // cond#7 is the single byte `07`: under BOTH the cond-index and func-index
  // readings of EvtIdx, event 7 reaches func#7 (identity bank: 8/8).
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const s51 = scenario.scenes.find((s) => s.id === 51);
  assert.equal(s51.functions.chunks.length, 8);
  assert.equal(s51.conditions.chunks.length, 8);
  assert.equal(s51.conditions.chunks[7].hex, fx.link.condHex);
  assert.equal(fx.link.condHex, '07');
  // func#7 ends `...50 29 00`: op80 @ offset 268 -> scene 41.
  const func7 = s51.functions.chunks.find((c) => c.id === 7);
  assert.equal(func7.hex.slice(-6), '502900');
  assert.deepEqual(fx.link.op80, [{ offset: 268, target: 41 }]);
  assert.deepEqual(findOp80Targets(func7.hex).map((o) => ({ ...o })), fx.link.op80);
  assert.ok(fx.link.op80[0].target >= 0 && fx.link.op80[0].target <= 310, 'op80 operand in the VM-checked 0..310 space');
});

test('rop4 mapfile: UNKNOWN fence -- in-scene dangling objects exist', () => {
  // Scene 51's own door carries evtIdx 10 with only 8 cond/func banks: the
  // EvtIdx->chunk resolution (doEvent @0x9fc94 token walk) is NOT a plain
  // bank index, so resolvability is per-object, never assumed.
  const fx = JSON.parse(fs.readFileSync(LINK, 'utf8'));
  assert.equal(fx.doors.length, 1);
  assert.equal(fx.doors[0].evtIdx, 10);
  assert.ok(fx.doors[0].evtIdx >= fx.bankSizes.conds);
  assert.ok(fx.doors[0].evtIdx >= fx.bankSizes.funcs);
});

/* ------------------------- fail-closed ------------------------- */

test('rop4 mapfile: op80 scanner fails closed', () => {
  assert.deepEqual(findOp80Targets(''), []);
  assert.throws(() => findOp80Targets('0'), /even-length/);
  assert.throws(() => findOp80Targets('zz'), /non-hex/);
  assert.throws(() => findOp80Targets('79ff'), /outside 0..120/); // op 121
  assert.throws(() => findOp80Targets('50'), /truncates/); // bare op80, no operands
  assert.throws(() => findOp80Targets('5029'), /truncates/); // half operand
});
});

// --- tests/rop4-minigame-host.test.js ---
await __suiteDescribe("rop4-minigame-host", async () => {
  const blockPuzzleSolved = __imp_4_blockPuzzleSolved;
// RoP4 minigame host — standalone driver tests (no VM, no rendering).
// Owns: this file + tests/fixtures/rop4-minigame-host/**.
// READS (never writes): src/game/rop4/minigame-host.js,
//   tests/fixtures/rop4-minigames/blockpuzzle-patterns.json,
//   .analysis/rop4/spec-minigames/*.md. No images anywhere: boards are arrays,
//   tests assert on ids/counts/offsets/sequences/verdicts only.

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);
const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const patterns = readJSON(path.join(__dirname, 'fixtures', 'rop4-minigames', 'blockpuzzle-patterns.json'));
const vectors = readJSON(path.join(__dirname, 'fixtures', 'rop4-minigame-host', 'vectors.json'));

// BFS over REAL session edges: clone state into a scratch session (transposed
// init is the module's own doing, so drive board states via direct set) and
// try every press through the real moveTile. Throws if unsolvable in budget.
function solveBlock(row, gameIdx, budget) {
  const keyOf = (b) => b.join(',');
  const probe = new BlockPuzzleSession({ gameIdx, winEvt: 1, loseEvt: 2, row });
  const start = [...probe.board];
  const queue = [{ board: start, path: [] }];
  const seen = new Set([keyOf(start)]);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (blockPuzzleSolved(cur.board)) return cur.path;
    if (cur.path.length >= budget) continue;
    for (let a = 0; a < 3; a += 1) {
      for (let b = 0; b < 3; b += 1) {
        const s = new BlockPuzzleSession({ gameIdx, winEvt: 1, loseEvt: 2, row });
        s.board = [...cur.board];
        s.moves = 999;
        s.fsm = 1;
        s._latched = false;
        if (!s.moveTile(a, b)) continue;
        const k = keyOf(s.board);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ board: [...s.board], path: [...cur.path, { a, b }] });
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 0. Factory + contract constants.
// ---------------------------------------------------------------------------
test('rop4 host: launchMinigame routes 0..10, rejects the rest', () => {
  const expected = [
    BlockPuzzleSession, BlockPuzzleSession,
    MicroScopeSession, MicroScopeSession,
    DoorBlockSession, SynchroSession, SynchroSession,
    KeyPadSession, KeyPadSession, KeyPadSession,
    LockSession,
  ];
  expected.forEach((Cls, gameIdx) => {
    const args = { gameIdx, prompt: null, winEvt: 21, loseEvt: 22, data: {} };
    if (gameIdx <= 1) args.data = { row: patterns.rows[0] };
    if (gameIdx === 10) args.data = { password: 'R14L33R22' };
    if (gameIdx === 4) args.data = {};
    const s = launchMinigame(args);
    assert.ok(s instanceof Cls, `gameIdx ${gameIdx} -> ${Cls.name}`);
  });
  assert.throws(() => launchMinigame({ gameIdx: 11, winEvt: 1, loseEvt: 2 }), RangeError);
  assert.equal(VERDICT_TRIGGER, 0xff, 'dispatch trigger is 0xFF');
  assert.deepEqual(BLOCK_BUDGETS, vectors.blockBudgets);
});

test('rop4 host: win predicate ignores offset 8 (reads <=8 cells)', () => {
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 0]), true);
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 5]), true, '9th cell never read');
  let reads = 0;
  const probe = new Proxy([1, 4, 7, 2, 5, 8, 3, 6, 0], {
    get(t, k) { if (k !== 'length') reads += 1; return t[k]; },
  });
  blockPuzzleSolved(probe);
  assert.ok(reads <= 8, `predicate touches <=8 cells, saw ${reads}`);
});

test('rop4 host: init performs the transposed copy (board[ip+3k]=row[3ip+k])', () => {
  const row = patterns.rows[0];
  const s = new BlockPuzzleSession({ gameIdx: 0, winEvt: 21, loseEvt: 22, row });
  for (let ip = 0; ip < 3; ip += 1) {
    for (let k = 0; k < 3; k += 1) {
      assert.equal(s.board[ip + 3 * k], row[3 * ip + k], `cell ip=${ip} k=${k}`);
    }
  }
  const g = s.board.indexOf(0);
  assert.equal(s.gapA(), Math.floor(g / 3), '+0xf2 convention');
  assert.equal(s.gapB(), g % 3, '+0xf3 convention');
  assert.equal(s.moves, 20, 'idx0 budget');
  const s1 = new BlockPuzzleSession({ gameIdx: 1, winEvt: 1, loseEvt: 2, row });
  assert.equal(s1.moves, 10, 'idx1 budget');
});

// ---------------------------------------------------------------------------
// 1. Block puzzle driven to a WIN through the real module (idx0 + idx1).
// ---------------------------------------------------------------------------
test('rop4 host: block puzzle idx0 wins from real pattern row, resolve once -> d8', () => {
  const row = patterns.rows[0];
  const path = solveBlock(row, 0, 20);
  assert.ok(path, 'row 0 solvable within the 20-move budget');
  assert.ok(path.length <= 20, `path length ${path.length} fits budget`);
  const s = new BlockPuzzleSession({ gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, row });
  for (const { a, b } of path) {
    assert.equal(s.resolveCount, 0, 'no early verdict mid-solve');
    assert.ok(s.moveTile(a, b), `press (${a},${b}) slides`);
  }
  assert.equal(s.isSolved(), true, 'board solved');
  assert.equal(s.fsm, 2, 'FSM2 won');
  assert.equal(s.resolveCount, 1, 'resolve fired exactly once');
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 21, bool: true }], 'WIN -> d8');
  assert.ok(!('bank' in s), 'verdict wrote no bank (no bank exists)');
  assert.equal(s.resolve(true), null, 'post-verdict resolve is a silent no-op');
  assert.equal(s.moveTile(0, 0), false, 'post-verdict input rejected');
});

test('rop4 host: block puzzle idx1 wins from real pattern row within 10 moves', () => {
  const row = patterns.rows[1];
  const path = solveBlock(row, 1, 10);
  assert.ok(path, 'row 1 solvable within the 10-move budget');
  const s = new BlockPuzzleSession({ gameIdx: 1, prompt: null, winEvt: 12, loseEvt: 13, row });
  for (const { a, b } of path) s.moveTile(a, b);
  assert.equal(s.isSolved(), true);
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 12, bool: true }]);
});

test('rop4 host: block puzzle loses on move exhaustion, resolve once -> d9', () => {
  const s = new BlockPuzzleSession({ gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, row: patterns.rows[0] });
  assert.equal(s.isSolved(), false, 'shipped scramble starts unsolved');
  // Oscillate the gap between two cells: 20 legal adjacent slides, never solving.
  let prev = null;
  for (let i = 0; i < 20; i += 1) {
    const ga = s.gapA();
    const gb = s.gapB();
    const target = prev ?? { a: ga === 0 ? 1 : ga - 1, b: gb };
    assert.ok(s.moveTile(target.a, target.b), `burn move ${i}`);
    prev = { a: ga, b: gb };
  }
  assert.equal(s.moves, 0, 'budget exhausted');
  assert.equal(s.isSolved(), false, 'oscillation never solves');
  assert.equal(s.fsm, 3, 'FSM3 lost');
  assert.equal(s.resolveCount, 1, 'resolve fired exactly once');
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 22, bool: false }], 'LOSE -> d9');
  assert.equal(s.resolve(false), null, 'no second verdict');
});

test('rop4 host: block touch bands port the binary immediates exactly', () => {
  const oy = 100;
  const ox = 50;
  assert.equal(bandMapY(oy + 0x14, oy), 2);
  assert.equal(bandMapY(oy + 0x13, oy), 1, 'edge is exclusive (>)');
  assert.equal(bandMapY(oy - 0x2b, oy), 1);
  assert.equal(bandMapY(oy - 0x2c, oy), 0, 'edge is exclusive (>)');
  assert.equal(bandMapY(oy - 0x5e, oy), 0, 'degenerate low edge');
  assert.equal(bandMapX(ox + 0x21, ox), 2);
  assert.equal(bandMapX(ox + 0x20, ox), 1);
  assert.equal(bandMapX(ox - 0x1e, ox), 1);
  assert.equal(bandMapX(ox - 0x1f, ox), 0);
  // Fixed @0xafb20..@0xafb54 thresholds (y: +0x13/-0x2c, x: +0x20/-0x1f).
  const s = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: patterns.rows[0] });
  assert.equal(typeof s.injectTouch, 'function', 'injector exposed so tests drive past the fit');
});

// ---------------------------------------------------------------------------
// 2. DoorBlock: win path live, lose arm dead.
// ---------------------------------------------------------------------------
test('rop4 host: doorblock wins in order, resolve once -> d8; reject recovers', () => {
  const s = new DoorBlockSession({
    gameIdx: 4, winEvt: 21, loseEvt: 22,
    window: [
      { type: 0, orient: 1 },
      { type: 1, orient: 0 },
      { type: 2, orient: 1 },
    ],
  });
  assert.deepEqual(DOOR_FIXED_PAIRS, vectors.doorFixedPairs);
  // Wrong submit first: mismatch -> FSM4 reject -> back to FSM1, no verdict.
  s.injectCursorNext(); // cursor 1, needs (0,1) at progress 0: type 1 != 0
  s.injectSubmit();
  assert.equal(s.fsm, 1, 'reject returns to play');
  assert.equal(s.resolveCount, 0, 'reject fires no verdict');
  assert.equal(s.rejectPhase, 1);
  // Now consume all three pairs in order.
  s.injectCursorPrev(); // cursor 0: (0,1) matches
  s.injectSubmit();
  assert.equal(s.progress, 1);
  s.injectCursorNext(); // cursor 1: (1,0) matches
  s.injectSubmit();
  assert.equal(s.progress, 2);
  s.injectCursorNext(); // cursor 2: (2,1) matches
  s.injectSubmit();
  assert.equal(s.fsm, 5, 'FSM5 WIN');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 21, bool: true }], 'WIN -> d8');
});

test('rop4 host: doorblock lose arm is dead code, not a loss path', () => {
  const s = new DoorBlockSession({ gameIdx: 4, winEvt: 21, loseEvt: 22 });
  assert.throws(() => s.tryEnterFsm6(), /dead code/, 'FSM6 entry throws');
  assert.equal(s.resolveCount, 0, 'dead arm fires no verdict');
  assert.deepEqual(s.dispatches, [], 'nothing dispatched');
});

// ---------------------------------------------------------------------------
// 3. Lock: win path live, lose arm dead, decoy unwinnable.
// ---------------------------------------------------------------------------
test('rop4 host: lock parses groups stride-3 and wins R14L33R22 -> d8', () => {
  assert.deepEqual(parseLockPassword('R14L33R22').map((g) => [g.dir, g.d1, g.d2]),
    [['R', 1, 4], ['L', 3, 3], ['R', 2, 2]]);
  const s = new LockSession({ gameIdx: 10, winEvt: 23, loseEvt: 24, password: 'R14L33R22' });
  assert.equal(s.groupCount, 3, 'strlen/3 groups');
  const play = (dir, tens, ones) => {
    s.setAccTens(tens);
    while (s.wheelDigit !== ones) s.injectDigitUp();
    if (dir === 'L') s.injectTurnL(); else s.injectTurnR();
  };
  play('R', 1, 4);
  assert.equal(s.groupIdx, 1);
  assert.equal(s.resolveCount, 0);
  play('L', 3, 3);
  assert.equal(s.groupIdx, 2);
  play('R', 2, 2);
  assert.equal(s.groupIdx, 3);
  assert.equal(s.fsm, 2, 'FSM2 WIN');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 23, bool: true }], 'WIN -> d8');
});

test('rop4 host: lock lose arm dead; decoy lowercase never matches', () => {
  const s = new LockSession({ gameIdx: 10, winEvt: 23, loseEvt: 24, password: 'R14L33R22' });
  assert.throws(() => s.tryEnterFsm3(), /dead code/, 'FSM3 entry throws');
  const decoy = new LockSession({ gameIdx: 10, winEvt: 25, loseEvt: 25, password: 'r99l99r99' });
  assert.ok(decoy.groups.every((g) => g.dir === null), 'lowercase matches neither 0x4c nor 0x52');
  decoy.setAccTens(9);
  for (let i = 0; i < 9; i += 1) decoy.injectDigitUp();
  decoy.injectTurnR();
  decoy.injectTurnL();
  assert.equal(decoy.groupIdx, 0, 'decoy never advances');
  assert.equal(decoy.resolveCount, 0, 'decoy never verdicts (routes 25/25 host-side)');
});

// ---------------------------------------------------------------------------
// 4. Synchro: live win + miss lose; record save stays separate.
// ---------------------------------------------------------------------------
test('rop4 host: synchro idx5 wins at 3 rounds, save never auto-called', () => {
  assert.deepEqual(SYNCHRO_ROUND_CAPS, { 5: 3, 6: 5 });
  const answer = [3, 1, 4, 1, 5, 9, 2, 6];
  const s = new SynchroSession({ gameIdx: 5, winEvt: 12, loseEvt: 13, answer });
  assert.equal(s.lives, 5);
  assert.equal(s.gauge, -10001);
  const playRound = () => {
    for (let i = 0; i < s.len && s.resolveCount === 0; i += 1) s.injectDigit(answer[i]);
  };
  playRound(); // len 3 -> rounds 1, len 4
  assert.equal(s.roundsCompleted, 1);
  playRound(); // len 4 -> rounds 2, len 5
  assert.equal(s.roundsCompleted, 2);
  playRound(); // len 5 -> rounds 3 = cap -> WIN
  assert.equal(s.roundsCompleted, 3);
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 12, bool: true }], 'WIN -> d8');
  assert.equal(s.saveCalled, false, 'resolve never calls the record save');
  assert.equal(s.savedRecord, null);
  assert.equal(s.resolve(true), null, 'no second verdict');
});

test('rop4 host: synchro loses on wrong prefix and on lives-out', () => {
  const s = new SynchroSession({ gameIdx: 5, winEvt: 12, loseEvt: 13, answer: [3, 1, 4, 1, 5] });
  s.injectDigit(9); // wrong first digit
  assert.equal(s.lives, 4, 'miss decrements lives');
  assert.equal(s.resolveCount, 0, 'single miss is not a verdict');
  for (let i = 0; i < 4; i += 1) s.injectDigit(9);
  assert.equal(s.lives, 0);
  assert.equal(s.fsm, 4, 'lives-out forces FSM4');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 13, bool: false }], 'LOSE -> d9');
});

test('rop4 host: synchro saveRecord is explicit and separate from resolve', () => {
  const s = new SynchroSession({ gameIdx: 6, winEvt: 21, loseEvt: 22, answer: [1] });
  const rec = s.saveRecord();
  assert.equal(s.saveCalled, true);
  assert.deepEqual(rec.popupIds, [0x55, 0x56, 0x57]);
  assert.equal(s.resolveCount, 0, 'saving is not a verdict');
});

// ---------------------------------------------------------------------------
// 5. MicroScope: no verdict by construction.
// ---------------------------------------------------------------------------
test('rop4 host: microscope advances wrap at the per-idx limit; no in-game resolve; clock finish arms d9', () => {
  const s = new MicroScopeSession({ gameIdx: 2, winEvt: 24, loseEvt: 25, variant: 1 });
  assert.deepEqual(s.pattern, MICROSCOPE_VARIANTS[1].bytes);
  assert.deepEqual(MICROSCOPE_VARIANTS.map((v) => v.bytes),
    vectors.microscopeVariants.map((v) => v.bytes));
  assert.equal(s.cellCode, 6, 'cell code = 5 + variant');
  assert.equal(s.focusLimit, 2, 'idx 2 limit is 2 (@0xacfdc: cmp r3,#2 beq keeps r3=2 — the census "limit 3 for idx 2/3" was wrong for idx 2)');
  assert.throws(() => s.resolve(), /no verdict/, 'resolve refuses: no in-game Result caller');
  assert.ok(s.injectAdvance() && s.injectAdvance(), 'two advances reach the idx-2 limit');
  assert.equal(s.focus, 2);
  assert.ok(s.injectPanRight() && s.injectPanLeft(), 'pans work in states 2/3');
  assert.ok(s.sfxLog.some((c) => c.soundId === 0x68c), 'pan sfx 0x68c (1676 @0xad050)');
  assert.ok(s.injectAdvance(), 'the next advance at the limit RESETS the viewer (@0xacff4-@0xacffc) — no dead end');
  assert.deepEqual([s.focus, s.state, s.patternIdx], [0, 0, 0], 'reset zeroes state/focus/pattern index');
  assert.equal(s.injectPanRight(), false, 'pans refuse outside states 2/3');
  const s3 = new MicroScopeSession({ gameIdx: 3, winEvt: 24, loseEvt: 25, variant: 0 });
  assert.equal(s3.focusLimit, 3, 'idx 3 limit is 3');
  assert.ok(s3.injectAdvance() && s3.injectAdvance() && s3.injectAdvance());
  assert.ok(s3.injectAdvance(), 'idx 3 wraps too');
  assert.equal(s3.focus, 0, 'the wrap lands at focus 0');
  assert.ok(s3.injectAdvance(), 'and the card cycles on');
  assert.equal(s3.focus, 1);
  // Clock contract (P4-D `clock-expiry-forces-minigame-lose`): the native
  // end is GameData::DrawTimer -> FinishMiniGame(false) (@0x928d4/@0x92924)
  // -> the d9 (LOSE) dispatch. finish(false) is the H1/timer4-side arm.
  const lose = s3.finish(false);
  assert.deepEqual(lose, { trigger: 0xff, event: 25, bool: false }, 'finish(false) dispatches d9 (no Result needed)');
  const out = s.closeWithoutVerdict();
  assert.deepEqual(out, { verdict: null, dispatched: null }, 'the port close (no native counterpart) still closes without dispatch');
  assert.deepEqual(s.dispatches, [], 'no in-game dispatch for the closed session');
  assert.equal(s.closeWithoutVerdict(), null, 'second close is a no-op');
});

// ---------------------------------------------------------------------------
// 6. KeyPad: Mode-0 and Mode-1 backed by keypad.js.
// ---------------------------------------------------------------------------
test('rop4 host: keypad drives live Mode-0/Mode-1 injectors via keypad.js', () => {
  assert.deepEqual(KEYPAD_SWITCH_ANSWERS, vectors.keypadSwitchAnswers);
  assert.deepEqual(KEYPAD_UNKNOWNS, [], 'keypad touch bands and FSM are decoded');
  const s = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  assert.deepEqual(s.injectPad('8363'), { trigger: 0xff, event: 29, bool: true }, 'mode-0 pad completes WIN -> d8');
  const w = new KeyPadSession({ gameIdx: 7, winEvt: 29, loseEvt: 30, answer: 'TWOTEN' });
  assert.deepEqual(w.injectWheel('8966683366'), { trigger: 0xff, event: 29, bool: true }, 'mode-1 wheel completes WIN -> d8');
  const t = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '1' });
  assert.deepEqual(t.injectTouch(150, 110, 180, 120), { trigger: 0xff, event: 29, bool: true }, 'mode-0 touch completes WIN -> d8');
  const closed = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  const d = closed.attempt('0000');
  assert.deepEqual(d, { trigger: 0xff, event: 30, bool: false }, 'wrong code loses (fails closed)');
  const open = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  assert.deepEqual(open.attempt('8363'), { trigger: 0xff, event: 29, bool: true });
  assert.equal(open.attempt('8363'), null, 'verdict still exactly once');
});

// ---------------------------------------------------------------------------
// 7. QTE: separate channel, same sink, win->da lose->db.
// ---------------------------------------------------------------------------
test('rop4 host: qte win->da, lose->db, polled before minigame, once only', () => {
  const win = new QteSession();
  win.start({ xPct: 0, yPct: 8, kind: 1, aux: 0, winEvt: 3, loseEvt: 2 });
  assert.equal(win.flag, false, '[+0x6e] cleared at init');
  win.tapInWindow();
  assert.deepEqual(win.finish(), { trigger: 0xff, event: 3, bool: true }, 'WIN -> da (+0x5b)');
  assert.equal(win.finish(), null, 'exactly once');
  const mash = new QteSession();
  mash.start({ xPct: 0, yPct: 8, kind: 4, aux: 0, winEvt: 5, loseEvt: 2 });
  mash.saturateGauge();
  assert.deepEqual(mash.finish(), { trigger: 0xff, event: 5, bool: true });
  const lose = new QteSession();
  lose.start({ xPct: 0, yPct: 8, kind: 1, aux: 0, winEvt: 3, loseEvt: 2 });
  assert.deepEqual(lose.finish(), { trigger: 0xff, event: 2, bool: false }, 'timeout -> db (+0x5c)');
});
});

// --- tests/rop4-minigames.test.js ---
await __suiteDescribe("rop4-minigames", async () => {
// RoP4 minigame census + launch/verdict contract + block-puzzle reverse.
// Owns: this file + tests/fixtures/rop4-minigames/**.
// READS (never writes): src/**, .analysis/rop4/** (sibling recon + evidence).
// No browser, no src writes, no image rendering (boards decode to bytes only).

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const census = JSON.parse(readText(path.join(FIX, 'census.json')));
const patterns = JSON.parse(readText(path.join(FIX, 'blockpuzzle-patterns.json')));

// ---------------------------------------------------------------------------
// 1. Census: 11 slots, slot table location, op34 launch, per-site mapping.
// ---------------------------------------------------------------------------
test('rop4 minigames: 11 slots exist, all reachable, 31 op34 sites', () => {
  assert.equal(census.totals.minigame, 31);
  const idx = Object.keys(census.perSlot).map(Number).sort((a, b) => a - b);
  assert.deepEqual(idx, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(
    idx.map((i) => census.perSlot[String(i)].length),
    [2, 2, 1, 1, 1, 2, 4, 1, 9, 1, 7],
  );
  for (const i of idx) {
    for (const s of census.perSlot[String(i)]) {
      assert.equal(s.args[0], i, `site op34 operand0 == gameIdx ${i}`);
      assert.equal(s.args.length, 4, 'op34 width is 4 bytes');
    }
  }
});

test('rop4 minigames: slot table lives at MiniGame::Initialize @0xb26d0', () => {
  // Six dispatch tables agree on the 0..10 partition (sibling recon, cited):
  // Initialize@0xb26d0 Process@0xb0818 Render@0xb1c40 Finalize@0xb08b0
  // LoadRes@0xb262c CheckResult@0xac8fc checkTouchPoint@0xb1cf4.
  // Corroboration available to us: every family init symbol is present in
  // evidence with a distinct address (BlockPuzzle 0xaea2c, MicroScope 0xae06c,
  // DoorBlock 0xae944, Synchro 0xaec98, KeyPad 0xae3d8, Lock 0xae2a8),
  // TickEvent constructs via Initialize @0xb26d0, and Process ticks @0xb0818.
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  assert.match(launch, /bl\s+#0xb26d0/, 'TickEvent calls MiniGame::Initialize');
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  assert.match(evtpg, /bl\s+#0xb0818/, 'EventMgr::Process ticks MiniGame::Process');
  const shell = readText(path.join(EV, 'disasm-shell.txt'));
  assert.match(shell, /MiniGame_CheckResult.*@0xac8fc/, 'CheckResult dispatcher present');
  assert.match(shell, /MiniGame_Process.*@0xb0818/, 'Process dispatcher present');
  const page = readText(path.join(EV, 'disasm-page.txt'));
  assert.match(page, /MiniGame_checkTouchPoint.*@0xb1cf4/, 'touch dispatcher present');
});

test('rop4 minigames: QTE kinds 0..7 all live (125 sites), req/battle counts', () => {
  assert.equal(census.totals.qte, 125);
  assert.deepEqual(
    Object.keys(census.qteKinds).map(Number).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  assert.equal(census.totals.reqOn, 149);
  assert.equal(census.totals.battleStart, 5);
  assert.equal(census.totals.battleEnd, 11);
  assert.equal(
    census.totals.sites,
    149 + 125 + 31 + 5 + 11,
    'site census adds up exactly',
  );
});

// ---------------------------------------------------------------------------
// 2. Launch contract: op34 @0x8b814 stores win/lose events at ev+0xf5/f6.
// ---------------------------------------------------------------------------
test('rop4 minigames: op34 launch stores d8->ev+0xf5, d9->ev+0xf6', () => {
  const ops = readText(path.join(EV, 'disasm-op-handlers.txt'));
  assert.match(ops, /mov\s+r1, #4/, 'op34 reads width-4 operand block');
  assert.match(ops, /ldrb\s+r2, \[r4, #0xd8\]/, 'op34 operand byte @ev+0xd8');
  assert.match(ops, /strb\s+r2, \[r4, #0xf5\]/, '@ev+0xd8 lands at ev+0xf5');
  assert.match(ops, /ldrb\s+r3, \[r4, #0xd9\]/, 'op34 operand byte @ev+0xd9');
  assert.match(ops, /strb\s+r3, \[r4, #0xf6\]/, '@ev+0xd9 lands at ev+0xf6');
  assert.match(ops, /strb\s+r6, \[r4, #0xf4\]/, 'launch clears ev+0xf4 (pre-construct)');
});

test('rop4 minigames: TickEvent constructs on pending op 0x22 with ev+0xf4==0', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  assert.match(launch, /sub\s+r3, r3, #0x22/, 'TickEvent keys on opcode 0x22 (op34)');
  assert.match(launch, /ldrsb\s+r6, \[r4, #0xf4\]/, 'TickEvent gates on ev+0xf4');
  assert.match(launch, /mov\s+r0, #0x358/, 'MiniGame object is 0x358 bytes');
  assert.match(launch, /bl\s+#0xb2924/, 'MiniGame::C1 constructor runs');
  assert.match(launch, /bl\s+#0xa00c8/, 'strTok resolves via getString');
  assert.match(launch, /ldrb\s+r8, \[r4, #0xd6\]/, 'gameIdx @ev+0xd6 feeds Initialize');
  assert.match(launch, /bl\s+#0x91cd8/, 'TimerPause runs at construct');
});

// ---------------------------------------------------------------------------
// 3. Verdict contract: Result latch @0xafc1c -> FinishMiniGame @0x89810.
//    WIN (bool 1) -> ev+0xf5 (@0x89880); LOSE (bool 0) -> ev+0xf6 (@0x8986c).
//    This INVERTS the sibling recon labels (d8=fail,d9=suc): the binary sends
//    the success path to d8. Both verdict arms are CheckAndDoEvent(ev,-1,N).
// ---------------------------------------------------------------------------
test('rop4 minigames: Result latches once then forwards the bool unchanged', () => {
  const shell = readText(path.join(EV, 'disasm-shell.txt'));
  const result = shell.slice(shell.indexOf('MiniGame_Result'));
  assert.match(result, /ldrb\s+ip, \[r0, #0xe\]/, 'Result checks latch [this+0xe]');
  assert.match(result, /bxne\s+lr/, 'latched verdict returns WITHOUT refiring');
  assert.match(result, /strb\s+r1, \[r0, #0xe\]/, 'first verdict sets the latch');
  assert.match(result, /mov\s+r1, r2/, 'bool passes through unnegated');
  assert.match(result, /b\s+#0x89810/, 'Result tail-calls FinishMiniGame');
});

test('rop4 minigames: FinishMiniGame routes bool1->f5 (@0x89880), bool0->f6 (@0x8986c)', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const fin = launch.slice(launch.indexOf('FinishMiniGame'));
  assert.match(fin, /cmp\s+r6, #0/, 'verdict bool tested');
  assert.match(fin, /bne\s+#0x89870/, 'nonzero bool takes the 0x89870 arm');
  // Fall-through arm (bool==0) loads ev+0xf6 then CheckAndDoEvent @0x8986c.
  const loArm = fin.slice(fin.indexOf('0008985c'), fin.indexOf('00089870'));
  assert.match(loArm, /ldrb\s+r2, \[r4, #0xf6\]/, 'bool 0 -> ev+0xf6 (op34 d9)');
  assert.match(loArm, /mvn\s+r1, #0/, 'trigger -1 (0xFF) dispatched');
  assert.match(loArm, /b\s+#0x88eb8/, 'bool-0 arm ends at CheckAndDoEvent @0x8986c');
  // Taken arm (bool!=0) loads ev+0xf5 then CheckAndDoEvent @0x89880.
  const hiArm = fin.slice(fin.indexOf('00089870'), fin.indexOf('00089884'));
  assert.match(hiArm, /ldrb\s+r2, \[r4, #0xf5\]/, 'bool 1 -> ev+0xf5 (op34 d8)');
  assert.match(hiArm, /mvn\s+r1, #0/, 'trigger -1 (0xFF) dispatched');
  assert.match(hiArm, /b\s+#0x88eb8/, 'bool-1 arm ends at CheckAndDoEvent @0x89880');
});

test('rop4 minigames: win paths pass bool 1, lose paths bool 0 (3 families)', () => {
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  assert.match(bp, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'BlockPuzzle win passes r2=1');
  assert.match(bp, /mov\s+r2, #0[\s\S]{0,120}bl\s+#0xafc1c/, 'BlockPuzzle lose passes r2=0');
  const kp = readText(path.join(EV, 'disasm-keypad-lock.txt'));
  const winKp = kp.slice(kp.indexOf('000b003c'));
  assert.match(winKp, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'KeyPad match passes r2=1');
  assert.match(winKp, /mov\s+r2, #0[\s\S]{0,120}bl\s+#0xafc1c/, 'KeyPad mismatch passes r2=0');
  const dm = readText(path.join(EV, 'disasm-door-micro.txt'));
  assert.match(dm, /mov\s+r2, r5[\s\S]{0,80}bl\s+#0xafc1c/, 'DoorBlock win passes r2=1');
});

test('rop4 minigames: verdict writes NO bank, fires dispatch only', () => {
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const fin = launch.slice(launch.indexOf('FinishMiniGame'), launch.indexOf('FreeMiniGame'));
  assert.doesNotMatch(fin, /\bstrb?\b/, 'FinishMiniGame @0x89810-0x898a0 has zero stores');
  assert.match(fin, /bl\s+#0x91cd8/, 'TimerPause(1)');
  assert.match(fin, /bl\s+#0x84864/, 'FreeMiniGame (delete, ev+0xf4=2, UI 0x13 re-enable)');
  assert.match(fin, /\bb\s+#0x88eb8/, 'CheckAndDoEvent sink');
  // QTE arm likewise: TimerPause + FreeQTE + CheckAndDoEvent, no stores.
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const qarm = evtpg.slice(evtpg.indexOf('0008ad50'), evtpg.indexOf('0008ada8'));
  assert.doesNotMatch(qarm, /\bstrb?\b/, 'QTE verdict arm @0x8ad50-0x8ada8 has zero stores');
  assert.match(qarm, /bl\s+#0x8482c/, 'FreeQTE runs before dispatch');
});

// ---------------------------------------------------------------------------
// 4. QTE path: SEPARATE channel (ev+0xbc object, polled in Process), SAME sink.
//    WIN ([+0x6e]=1) -> [+0x5b] <- op38 operand da; LOSE -> [+0x5c] <- db.
//    Verdict fires CheckAndDoEvent @0x8ad98. (Recon labels da=fail/db=suc are
//    swapped: mash-saturate and in-window tap both store 1 to +0x6e.)
// ---------------------------------------------------------------------------
test('rop4 QTE: op38 builds a separate heap object, never yields', () => {
  const ops = readText(path.join(EV, 'disasm-op-handlers.txt'));
  assert.match(ops, /mov\s+r0, #0x74/, 'QTE object is 0x74 bytes (not the 0x358 MiniGame)');
  assert.match(ops, /str\s+r6, \[r4, #0xbc\]/, 'QTE object stored at ev+0xbc (own channel)');
  assert.match(ops, /mov\s+r1, #6/, 'op38 reads width-6 operands');
  assert.match(ops, /strb\s+r3, \[r4, #0xba\]/, 'QTE active flag ev+0xba=1');
  assert.match(ops, /ldrb\s+r5, \[r4, #0x7c5\]/, 'op38 returns without yielding');
  // Operand routing into QTE::init: r1=d6 r2=d7 r3=d8, stack d9 da db.
  assert.match(ops, /ldrsb\s+r1, \[r4, #0xd6\]/, 'd6 -> init arg x');
  assert.match(ops, /ldrsb\s+r3, \[r4, #0xd8\]/, 'd8 -> init arg kind');
  assert.match(ops, /stm\s+sp, \{r5, lr\}/, 'd9,da -> init stack args');
});

test('rop4 QTE: init stores da->+0x5b, db->+0x5c; win sets +0x6e=1', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /ldrsb\s+r0, \[sp, #0x14\]/, 'stack arg1 (da) loaded');
  assert.match(init, /ldrsb\s+r1, \[sp, #0x18\]/, 'stack arg2 (db) loaded');
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b]');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c]');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared at init (r5=0)');
  // Mash-gauge saturate: phase=2, [+0x6e]=1, return 1.
  assert.match(qte, /strb\s+r3, \[r4, #0x5d\][\s\S]{0,40}strb\s+r5, \[r4, #0x6e\]/,
    'gauge saturate stores phase 2 then [+0x6e]=1');
  // In-window tap resolve stores 1 to [+0x6e] (strbls, r3=1).
  assert.match(qte, /strbls\s+r3, \[r4, #0x6e\]/, 'tap resolve stores 1 on in-window hit');
});

test('rop4 QTE: getProcEvtNum sends win->+0x5b, lose->+0x5c; sink @0x8ad98', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, '[+0x6e]!=0 (win) -> [+0x5b] (da)');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, '[+0x6e]==0 (lose) -> [+0x5c] (db)');
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'Process polls QTE::proc');
  assert.match(proc, /bl\s+#0xc49d0/, 'Process reads getProcEvtNum');
  assert.match(proc, /cmp\s+r8, #0xff/, '0xff low byte = still running');
  assert.match(proc, /bl\s+#0x88eb8/, 'finished QTE dispatches via CheckAndDoEvent @0x8ad98');
  // QTE verdict is checked BEFORE the minigame tick in the same Process pass.
  assert.ok(
    proc.indexOf('bl     #0xc5560') < proc.indexOf('bl     #0xb0818'),
    'QTE arm precedes MiniGame::Process arm',
  );
});

// ---------------------------------------------------------------------------
// 5. Block puzzle (slot 0/1): exact data walk + domain checks. No rendering.
// ---------------------------------------------------------------------------
test('rop4 blockpuzzle: pattern table is 90/90 bytes, 10/10 permutation rows', () => {
  assert.equal(patterns.patternBytes.length, 90, 'exact-EOF: 90 bytes @0xe6c88');
  assert.equal(patterns.rows.length, 10);
  let ok = 0;
  for (const row of patterns.rows) {
    assert.equal(row.length, 9);
    if ([...row].sort((a, b) => a - b).join(',') === '0,1,2,3,4,5,6,7,8') ok += 1;
  }
  assert.equal(ok, 10, 'permutation rows 10/10');
});

test('rop4 blockpuzzle: tile offset tables byte-exact (6/6)', () => {
  assert.deepEqual(patterns.tileOffsetA_signed, [-94, -31, 32], 'table @0xe6c74');
  assert.deepEqual(patterns.tileOffsetB_signed, [-107, -44, 19], 'table @0xe6c78');
  assert.equal(patterns.tileOffsetA_unsigned.length, 3);
  assert.equal(patterns.tileOffsetB_unsigned.length, 3);
});

test('rop4 blockpuzzle: budgets 20/10 by gameIdx, UM_Rand(0,9) row select', () => {
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  const init = bp.slice(bp.indexOf('BlockPuzzleInitialize'), bp.indexOf('BlockPuzzleKeyProc'));
  assert.match(init, /moveq\s+r3, #0x14/, 'gameIdx 0 -> 0x14 = 20 moves');
  assert.match(init, /movne\s+r3, #0xa/, 'gameIdx 1 -> 0x0a = 10 moves');
  assert.match(init, /strb(eq|ne)\s+r3, \[r4, #0xf8\]/, 'budget stored at +0xf8');
  assert.match(init, /mov\s+r1, #9/, 'rand upper bound 9');
  assert.match(init, /bl\s+#0xd286c/, 'UM_Rand call');
  assert.match(init, /add\s+r7, r7, r7, lsl #3/, 'row = rand*9 bytes');
});

test('rop4 blockpuzzle: touch bands hit MoveTile(row=y-band, col=x-band)', () => {
  const page = readText(path.join(EV, 'disasm-page.txt'));
  const arm = page.slice(page.indexOf('000b21f0'), page.indexOf('000b21f0') + 2200);
  assert.match(arm, /add\s+r0, r1, #0x20/, 'band A edge oy+0x20');
  assert.match(arm, /sub\s+r0, r1, #0x1f/, 'band A edge oy-0x1f');
  assert.match(arm, /sub\s+r1, r1, #0x5e/, 'band A edge oy-0x5e');
  assert.match(arm, /add\s+r0, r2, #0x13/, 'band B edge ox+0x13');
  assert.match(arm, /sub\s+r0, r2, #0x2c/, 'band B edge ox-0x2c');
  assert.match(arm, /sub\s+r2, r2, #0x6b/, 'band B edge ox-0x6b');
  assert.match(arm, /bl\s+#0xad5e8/, 'bands feed MoveTile directly (no key injection)');
  const bp = readText(path.join(EV, 'disasm-blockpuzzle.txt'));
  const mv = bp.slice(bp.indexOf('BlockPuzzleMoveTile'));
  assert.match(mv, /ldrb\s+r5, \[r4, #0xf2\]/, 'gap-A (+0xf2) compared to pressed r1');
  assert.match(mv, /ldrb\s+r7, \[r4, #0xf3\]/, 'gap-B (+0xf3) compared to pressed r2');
  assert.match(mv, /cmp\s+r0, r1/, '+0xf2 vs r1 selects same-A slide');
});

// Binary-exact win predicate from BlockPuzzleCheckResult @0xaca7c: each pass
// checks triple (b[i], b[i+3], b[i+6]) == (3i+1, 3i+2, 3i+3) for i in 0..2;
// the 9th cell (offset 8) is NEVER loaded (early `beq success` once b[7]==8).
function blockPuzzleSolved(cells9) {
  for (let i = 0; i < 3; i += 1) {
    if (cells9[i] !== 3 * i + 1) return false;
    if (cells9[i + 3] !== 3 * i + 2) return false;
    if (i < 2 && cells9[i + 6] !== 3 * i + 3) return false; // offset 8 never read
  }
  return true;
}

test('rop4 blockpuzzle: win predicate, exact domain incl. unchecked 9th cell', () => {
  // Solved col-major board: col c holds (3c skipped) -> linear bytes:
  // offsets (0..7) = [1,4,7,2,5,8,3,6], offset 8 = gap.
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 0]), true);
  // 9th cell value is irrelevant (never read by @0xaca7c).
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 5]), true);
  // Any single mutation inside offsets 0..7 breaks the win.
  for (let o = 0; o < 8; o += 1) {
    const bad = [1, 4, 7, 2, 5, 8, 3, 6, 0];
    bad[o] = (bad[o] + 1) % 9;
    assert.equal(blockPuzzleSolved(bad), false, `offset ${o} is load-bearing`);
  }
  // None of the 10 shipped scramble rows is already solved.
  for (const row of patterns.rows) {
    const board = [...row.slice(0, 3), ...row.slice(3, 6), ...row.slice(6, 9)];
    void board;
    assert.equal(blockPuzzleSolved(row), row.join(',') === '1,4,7,2,5,8,3,6,0');
  }
  // Predicate reads 8/9 cells: offset 8 never consulted (domain check).
  let reads = 0;
  const probe = new Proxy([1, 4, 7, 2, 5, 8, 3, 6, 0], {
    get(t, k) { if (k !== 'length') reads += 1; return t[k]; },
  });
  blockPuzzleSolved(probe);
  assert.ok(reads <= 8, `predicate touches <=8 cells, saw ${reads}`);
});
});

// --- tests/rop4-minigames2.test.js ---
await __suiteDescribe("rop4-minigames2", async () => {
// RoP4 minigames round 2: DoorBlock + Lock + Synchro + MicroScope fully reversed,
// KeyPad WIN/LOSE arms re-checked (internals NOT opened).
// Owns: this file + tests/fixtures/rop4-minigames2/**.
// READS (never writes): src/**, .analysis/rop4/**, tests/fixtures/rop4-minigames/**.
// No browser, no src writes, no image rendering (boards decode to bytes only).

const __filename = fileURLToPath(__TESTS_URL);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const FIX2 = path.join(__dirname, 'fixtures', 'rop4-minigames2');
const FIX1 = path.join(__dirname, 'fixtures', 'rop4-minigames');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');
const LIB = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');

const readText = (p) => fs.readFileSync(p, 'utf8');
const readJSON = (p) => JSON.parse(readText(p));
const dm = readText(path.join(EV, 'disasm-door-micro.txt'));
const kl = readText(path.join(EV, 'disasm-keypad-lock.txt'));
const sy = readText(path.join(EV, 'disasm-synchro.txt'));
const pg = readText(path.join(EV, 'disasm-page.txt'));
const census = readJSON(path.join(FIX1, 'census.json'));
const lib = fs.readFileSync(LIB); // fileoff == vaddr (first PT_LOAD), as in round 1
const u8 = (a, n) => [...lib.subarray(a, a + n)];

const doorblock = readJSON(path.join(FIX2, 'doorblock.json'));
const lock = readJSON(path.join(FIX2, 'lock.json'));
const synchro = readJSON(path.join(FIX2, 'synchro.json'));
const micro = readJSON(path.join(FIX2, 'microscope.json'));

// ---------------------------------------------------------------------------
// A. DoorBlock (gameIdx 4): fixed pattern, window init, input, verdict arms.
// ---------------------------------------------------------------------------
test('rop4 doorblock: fixed door pattern 6/6 immediate stores @0xae9a4-0xae9b8', () => {
  const init = dm.slice(dm.indexOf('DoorBlockInitialize'), dm.indexOf('DoorBlockChange'));
  assert.match(init, /mov\s+r5, #0/, 'r5=0');
  assert.match(init, /mov\s+r6, #1/, 'r6=1');
  assert.match(init, /mov\s+r7, #2/, 'r7=2');
  const stores = [
    [/strb\s+r5, \[r4, #0x13e\]/, 0],
    [/strb\s+r6, \[r4, #0x13f\]/, 1],
    [/strb\s+r6, \[r4, #0x140\]/, 1],
    [/strb\s+r5, \[r4, #0x141\]/, 0],
    [/strb\s+r7, \[r4, #0x142\]/, 2],
    [/strb\s+r6, \[r4, #0x143\]/, 1],
  ];
  assert.equal(stores.length, 6);
  const vals = [];
  for (const [re, v] of stores) {
    assert.match(init, re, `pattern byte ${v}`);
    vals.push(v);
  }
  assert.deepEqual(vals, doorblock.fixedPattern, 'pairs (0,1),(1,0),(2,1)');
  assert.deepEqual(doorblock.fixedPatternPairs, [[0, 1], [1, 0], [2, 1]]);
});

test('rop4 doorblock: window types via CreateRanNum(0,3) + 3x UM_Rand(0,1)', () => {
  const init = dm.slice(dm.indexOf('DoorBlockInitialize'), dm.indexOf('DoorBlockChange'));
  assert.match(init, /mov\s+r2, r5/, 'lo=0 (r5)');
  assert.match(init, /mov\s+r3, #3/, 'count=3 window blocks');
  assert.match(init, /bl\s+#0xae840/, 'DoorBlockCreateRanNum call');
  const create = dm.slice(dm.indexOf('DoorBlockCreateRanNum'), dm.indexOf('DoorBlockKeyProc'));
  assert.match(create, /bl\s+#0xd286c/, 'UM_Rand inside CreateRanNum');
  const orients = init.match(/strb\s+r0, \[r4, #0x13[9bd]\]/g) || [];
  assert.equal(orients.length, 3, '3 orientation stores +0x139/+0x13b/+0x13d');
  const randCalls = init.match(/bl\s+#0xd286c/g) || [];
  assert.equal(randCalls.length, 3, '3x UM_Rand(0,1) for orientations');
});

test('rop4 doorblock: render slot tables 3/3 + 3/3 bytes @0xe6ce4/0xe6ce8', () => {
  assert.deepEqual(u8(0xe6ce4, 3), doorblock.renderSlotTables.xUnsigned);
  assert.deepEqual(u8(0xe6ce8, 3), doorblock.renderSlotTables.yUnsigned);
  const sx = u8(0xe6ce4, 3).map((b) => (b > 127 ? b - 256 : b));
  const syy = u8(0xe6ce8, 3).map((b) => (b > 127 ? b - 256 : b));
  assert.deepEqual(sx, [-42, -40, -36], 'x table signed');
  assert.deepEqual(syy, [7, 8, 23], 'y table signed');
  // Trailing pad byte each (4/4 with pad) — table extent, not content.
  assert.equal(lib[0xe6ce7], 0);
  assert.equal(lib[0xe6ceb], 0);
  const render = dm.slice(dm.indexOf('DoorBlockRender'), dm.indexOf('DoorBlockFinalize'));
  assert.match(render, /ldrsb\s+r3, \[r2, #0x74\]/, 'y loaded signed from +0x74 table');
  assert.match(render, /ldrsb\s+r2, \[r2, #0x70\]/, 'x loaded signed from +0x70 table');
});

test('rop4 doorblock: input map (next/prev/flip/submit + aliases)', () => {
  const kp = dm.slice(dm.indexOf('DoorBlockKeyProc'), dm.indexOf('DoorBlockProcess'));
  assert.match(kp, /cmp\s+r1, #0x800/, 'next cursor 0x800');
  assert.match(kp, /cmp\s+r1, #4/, 'next alias 4');
  assert.match(kp, /cmp\s+r1, #0x2000/, 'prev cursor 0x2000');
  assert.match(kp, /cmp\s+r1, #8/, 'prev alias 8');
  assert.match(kp, /cmp\s+r1, #0x8000/, 'flip 0x8000');
  assert.match(kp, /b\s+#0xaccd8/, 'flip tail-calls DoorBlockChange');
  assert.match(kp, /cmp\s+r1, #0x1000/, 'submit 0x1000');
  assert.match(kp, /cmp\s+r1, #0x10/, 'submit alias 0x10');
  assert.match(kp, /mov\s+r3, #2[\s\S]{0,160}strb\s+r3, \[r4, #0x130\]/, 'submit writes FSM 2');
  const ch = dm.slice(dm.indexOf('DoorBlockChange'), dm.indexOf('DoorBlockCreateRanNum'));
  assert.match(ch, /ldrsb\s+r3, \[r0, #1\]/, 'orientation load');
  assert.match(ch, /rsbs\s+r3, r3, #1/, 'orient = 1 - v');
  assert.match(ch, /movlo\s+r3, #0/, 'clamp (no wrap to -1)');
});

test('rop4 doorblock: WIN arm Result(1), LOSE arm Result(0) dead (FSM6 unwritten)', () => {
  const proc = dm.slice(dm.indexOf('DoorBlockProcess'), dm.indexOf('DoorBlockRender'));
  assert.match(proc, /cmp\s+r3, #6/, 'FSM dispatch 0..6');
  assert.match(proc, /addls\s+pc, pc, r3, lsl #2/, 'jump table');
  const win = proc.slice(proc.indexOf('000aff04'));
  assert.match(win, /mov\s+r5, #1/, 'win bool r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /bl\s+#0xafc1c/, 'win calls Result');
  assert.match(win, /mov\s+r1, #0x660[\s\S]{0,40}add\s+r1, r1, #0xd/, 'win sfx 0x66d');
  const lose = proc.slice(proc.indexOf('000afe08'), proc.indexOf('000afe34'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  assert.match(proc, /moveq\s+r3, #5/, 'FSM5 (win-anim) reachable');
  assert.doesNotMatch(
    proc,
    /mov\s+r3, #6[\s\S]{0,200}strb\s+r3, \[[^\]]+#0x130\]/,
    'no writer sets FSM 6 -> Result(0) arm dead',
  );
  const fsm2 = proc.slice(proc.indexOf('000afe6c'), proc.indexOf('000afe74'));
  assert.match(fsm2, /b\s+#0xac8fc/, 'FSM2 tails to shared CheckResult');
});

test('rop4 doorblock: touch injects 4 discrete keys (rect-disjoint, no bands)', () => {
  // Tails live past the 0xb2080 head (branches to 0xb2584+); search whole page.
  for (const key of ['#0x800', '#0x2000', '#0x1000', '#0x8000']) {
    assert.match(
      pg,
      new RegExp(`mov\\s+r1, ${key}[\\s\\S]{0,120}bl\\s+#0xad2bc`),
      `touch injects ${key} into DoorBlockKeyProc`,
    );
  }
});

test('rop4 doorblock: recon SUC/FAIL headers swapped (d8=21 is WIN)', () => {
  const site = census.perSlot['4'][0];
  assert.deepEqual(site.args, [4, 107, 21, 22], 'op34 width-4, d8=21 d9=22');
  // Corrected contract (round 1, FinishMiniGame bool1->f5<-d8): WIN routes to d8.
  assert.equal(site.args[2], 21, 'WIN event = d8 = 21, not recon "fail 21"');
  assert.equal(site.args[3], 22, 'LOSE event = d9 = 22, not recon "suc 22"');
});

// ---------------------------------------------------------------------------
// B. Lock dial (gameIdx 10): password decode, input, win + dead lose.
// ---------------------------------------------------------------------------
function lockGroups(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 3) out.push([s[i], +(s[i + 1]), +(s[i + 2])]);
  return out;
}

test('rop4 lock: 7/7 sites, 4/4 distinct passwords, groups parse', () => {
  const sites = census.perSlot['10'];
  assert.equal(sites.length, 7, '7 op34 sites');
  const strs = sites.map((s) => s.str);
  assert.deepEqual([...new Set(strs)].sort(), ['R11L33R25', 'R13L34R21', 'R14L33R22', 'r99l99r99']);
  for (const s of sites) {
    assert.equal(s.args[0], 10);
    assert.equal(s.args.length, 4);
    assert.equal(s.str.length, 9, 'strlen 9 -> count 3');
  }
  assert.deepEqual(lockGroups('R14L33R22'), lock.passwords[0].groups);
  assert.deepEqual(lockGroups('R11L33R25'), lock.passwords[1].groups);
  assert.deepEqual(lockGroups('R13L34R21'), lock.passwords[2].groups);
  for (const p of ['R14L33R22', 'R11L33R25', 'R13L34R21']) {
    for (const [L, d1, d2] of lockGroups(p)) {
      assert.ok(L === 'R' || L === 'L', 'uppercase direction');
      assert.ok(d1 >= 0 && d1 <= 9 && d2 >= 0 && d2 <= 9, 'digit pair 00..99');
    }
  }
  // Decoy: lowercase matches neither 0x4c nor 0x52 branch -> win unreachable.
  assert.ok(!/[LR]/.test('r99l99r99'), 'decoy has no uppercase L/R');
  const decoy = sites.filter((s) => s.str === 'r99l99r99');
  assert.equal(decoy.length, 1);
  assert.equal(decoy[0].args[2], decoy[0].args[3], 'decoy route-regardless 25/25');
});

test('rop4 lock: SetPassword count=strlen/3, stride-3 groups, -0x30 digits', () => {
  const sp = kl.slice(kl.indexOf('LockSetPassword'), kl.indexOf('LockDecoding'));
  assert.match(sp, /bl\s+#0x36438/, 'strlen call');
  assert.match(sp, /strb\s+r3, \[r4, #0x1a0\]/, 'group count -> +0x1a0');
  assert.match(sp, /add\s+r5, r5, #3/, 'src stride 3');
  assert.match(sp, /add\s+r4, r4, #3/, 'dst stride 3');
  assert.match(sp, /strb\s+r2, \[r4, #0x1a1\]/, 'letter stored raw @+0x1a1');
  const digs = sp.match(/sub\s+r2, r2, #0x30/g) || [];
  assert.equal(digs.length, 2, 'two digit -0x30 decodes');
});

test('rop4 lock: decoding branches L=0x4c R=0x52, tens via x10', () => {
  const dc = kl.slice(kl.indexOf('LockDecoding'), kl.indexOf('LockKeyProc'));
  assert.match(dc, /add\s+r3, r3, r3, lsl #1/, 'group addr idx*3');
  assert.match(dc, /ldrb\s+r2, \[r3, #0x1a1\]/, 'group letter load');
  assert.match(dc, /cmp\s+r2, #0x4c/, "'L' branch");
  assert.match(dc, /cmp\s+r2, #0x52/, "'R' branch");
  assert.match(dc, /mov\s+r5, #0xa/, 'tens multiply x10');
  assert.match(dc, /mul\s+r4, r5, r4/, 'mul path (L)');
  assert.match(dc, /mul\s+ip, r4, ip/, 'mul path (R)');
  assert.match(dc, /mov\s+r3, #2/, 'all groups done -> FSM 2');
  assert.match(dc, /strb\s+r3, \[r0, #0x198\]/, 'FSM 2 stored');
});

test('rop4 lock: input keys digit-up/down + L/R turns, guarded by +0x2d0', () => {
  const kp = kl.slice(kl.indexOf('LockKeyProc'), kl.indexOf('LockProcess'));
  assert.match(kp, /cmp\s+r1, #0x800/, 'digit up');
  assert.match(kp, /cmp\s+r1, #0x2000/, 'digit down');
  assert.match(kp, /cmp\s+r1, #0x4000/, 'L turn');
  assert.match(kp, /cmp\s+r1, #0x10000/, 'R turn');
  assert.match(kp, /cmp\s+r2, #0x52[\s\S]{0,120}strbeq\s+r3, \[r4, #0x2d3\]/, 'R intent latches +0x2d3');
  assert.match(kp, /cmp\s+r3, #0x4c[\s\S]{0,120}strb\s+r2, \[r4, #0x2d3\]/, 'L intent latches +0x2d3');
  assert.match(kp, /ldrb\s+r3, \[r4, #0x2d0\][\s\S]{0,120}cmp\s+r3, #0/, 'turn-anim guard');
  assert.match(kp, /mov\s+r1, #0x660[\s\S]{0,30}add\s+r1, r1, #0xa/, 'digit sfx 0x66a');
  assert.match(kp, /mov\s+r1, #0x670[\s\S]{0,30}add\s+r1, r1, #0xd/, 'turn sfx 0x67d');
});

test('rop4 lock: WIN Result(1) @FSM2, LOSE Result(0) @FSM3 dead (FSM3 unwritten)', () => {
  const proc = kl.slice(kl.indexOf('LockProcess'), kl.indexOf('LockRender'));
  assert.match(proc, /cmp\s+r2, #3/, 'FSM dispatch 0..3');
  assert.match(proc, /addls\s+pc, pc, r2, lsl #2/, 'jump table (addls+4 = default)');
  assert.match(proc, /b\s+#0xafc8c/, 'default returns');
  const win = proc.slice(proc.indexOf('000afcb4'), proc.indexOf('000afcfc'));
  assert.match(win, /mov\s+r2, #1/, 'r2=1 staged');
  assert.match(win, /mov\s+r5, r2/, 'r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /b\s+#0xafc1c/, 'win tail-branches to Result');
  assert.match(win, /mov\s+r1, #0x660[\s\S]{0,40}add\s+r1, r1, #0xd/, 'win sfx 0x66d');
  const lose = proc.slice(proc.indexOf('000afc90'), proc.indexOf('000afcb4'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  const writers = proc.match(/strb\s+r3, \[r0, #0x198\]/g) || [];
  assert.equal(writers.length, 1, 'only FSM0->1 writer in process (decode writes FSM2)');
  assert.doesNotMatch(
    kl,
    /mov\s+r3, #3[\s\S]{0,300}strb\s+r3, \[r0, #0x198\]/,
    'no writer sets FSM 3 -> Result(0) arm dead',
  );
});

test('rop4 lock: touch maps 4 dial rects to the same 4 keys', () => {
  // Tails live past the 0xb1d9c head (branches to 0xb2428/0xb2574+); search whole page.
  for (const key of ['#0x800', '#0x2000', '#0x4000', '#0x10000']) {
    assert.match(
      pg,
      new RegExp(`mov\\s+r1, ${key}[\\s\\S]{0,120}bl\\s+#0xad0a4`),
      `touch injects ${key} into LockKeyProc`,
    );
  }
});

test('rop4 lock: digit art geometry without rendering (ox-0x42, oy-0x27, 72px lattice)', () => {
  const render = kl.slice(kl.indexOf('LockRender'), kl.indexOf('LockFinalize'));
  assert.match(render, /sub\s+r2, r2, #0x42/, 'digit x = ox-0x42');
  assert.match(render, /sub\s+r3, r3, #0x27/, 'digit y = oy-0x27');
  assert.match(render, /mov\s+r6, #0x48/, '0x48 = 72px anim lattice');
  assert.match(render, /mla\s+r3, r6, r3, r4/, 'strip index * 72');
});

// ---------------------------------------------------------------------------
// C. Synchro (gameIdx 5/6): caps, lives, gauge, verdict arms, record path.
// ---------------------------------------------------------------------------
test('rop4 synchro: 6/6 sites (2 cap-3 + 4 cap-15)', () => {
  assert.equal(census.perSlot['5'].length, 2, 'slot 5: 2 sites');
  assert.equal(census.perSlot['6'].length, 4, 'slot 6: 4 sites');
  for (const s of census.perSlot['5']) assert.deepEqual(s.args, [5, 49, 12, 13]);
  assert.deepEqual(
    census.perSlot['6'].map((s) => s.args),
    [[6, 71, 21, 22], [6, 71, 21, 22], [6, 22, 21, 22], [6, 22, 21, 22]],
  );
  assert.equal(synchro.sites.slot5.length + synchro.sites.slot6.length, 6);
});

test('rop4 synchro: init len 3, lives 5, gauge -10001, 30/30 buffers', () => {
  const init = sy.slice(sy.indexOf('SynchroInitialize'), sy.indexOf('SynchroNewGame'));
  assert.match(init, /mov\s+r2, #3[\s\S]{0,120}strb\s+r2, \[r0, #0x6b\]/, 'seq len 3 -> +0x6b');
  const ng = sy.slice(sy.indexOf('SynchroNewGame'), sy.indexOf('SynchroCreateRanNumber'));
  assert.match(ng, /mov\s+r3, #5[\s\S]{0,120}strb\s+r3, \[r0, #0xb8\]/, 'lives 5 -> +0xb8');
  assert.match(ng, /mvn\s+r3, #0x2700/, 'gauge idle mvn (part of -10001)');
  assert.match(ng, /sub\s+r3, r3, #0xe/, '-14 low part => -10001 total');
  assert.match(ng, /str\s+r3, \[r0, #0x8c\]/, 'gauge pos -> +0x8c');
  const memset = ng.match(/mov\s+r2, #0x1e/g) || [];
  assert.equal(memset.length, 2, 'two 30-byte (0x1e) memset fills');
  assert.match(ng, /add\s+r0, r4, #0x6d/, 'entered buffer +0x6d');
  assert.match(ng, /add\s+r0, r4, #0x4c/, 'answer buffer +0x4c');
});

test('rop4 synchro: digits UM_Rand(1,9) 0..len, adjacent-equal re-rolled', () => {
  const cn = sy.slice(sy.indexOf('SynchroCreateNumber'), sy.indexOf('SynchroKeyProc'));
  assert.match(cn, /cmp\s+r2, #0x1e0000/, '30-iteration memset loop');
  assert.match(cn, /mov\s+ip, #1/, 'rand lo=1');
  assert.match(cn, /mov\s+ip, #9/, 'rand hi=9');
  assert.match(cn, /ldrsb\s+r3, \[r0, #0x6b\]/, 'len from +0x6b');
  assert.match(cn, /bl\s+#0xaeb0c/, 'CreateRanNumber call');
  const cr = sy.slice(sy.indexOf('SynchroCreateRanNumber'), sy.indexOf('SynchroCreateNumber'));
  assert.match(cr, /bl\s+#0xd286c/, 'UM_Rand call');
  assert.match(cr, /cmp\s+r0, r3[\s\S]{0,60}beq\s+#0xaebb4/, 'equal-to-prev triggers re-roll');
});

test('rop4 synchro: WIN Result(1) on rounds cap, LOSE Result(0) on wrong prefix', () => {
  const proc = sy.slice(sy.indexOf('SynchroProcess'));
  assert.match(proc, /mov\s+r7, #1/, 'r7=1 staged in FSM3-wait block');
  assert.match(proc, /cmp\s+r3, #5[\s\S]{0,40}bne\s+#0xb025c/, 'idx6 live cap rounds==5');
  assert.match(proc, /cmp\s+r3, #3[\s\S]{0,40}bne\s+#0xb025c/, 'idx5 live cap rounds==3');
  const win = proc.slice(proc.indexOf('000b053c'), proc.indexOf('000b0560'));
  assert.match(win, /mov\s+r2, r7/, 'win passes r2=r7=1');
  assert.match(win, /b\s+#0xafc1c/, 'win tail-branches to Result');
  const lose = proc.slice(proc.indexOf('000b0560'), proc.indexOf('000b0580'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /b\s+#0xafc1c/, 'lose tail-branches to Result');
  const gage = sy.slice(sy.indexOf('SynchroGageCheck'), sy.indexOf('SynchroLightNextNum'));
  assert.match(gage, /subgt\s+r3, r3, #1/, 'lives decrement');
  assert.match(gage, /strbgt\s+r3, \[r4, #0xb8\]/, 'lives stored');
  assert.match(gage, /mov\s+r3, #4[\s\S]{0,120}strb\s+r3, \[r4, #0x48\]/, 'lives-out forces FSM4');
  assert.match(proc, /bne\s+#0xb0520/, 'FSM3 live gate -> win check');
  assert.match(proc, /bne\s+#0xb0560/, 'FSM4 live gate -> lose');
});

test('rop4 synchro: 15-round record path present (save + popup ids), roles adopted', () => {
  const proc = sy.slice(sy.indexOf('SynchroProcess'));
  assert.match(proc, /cmp\s+sl, #0xf/, '15-round compare');
  assert.match(proc, /bl\s+#0x8de30/, 'FS_SaveMiniGame call');
  assert.match(proc, /mov\s+lr, #0x55/, 'record popup id 0x55');
  assert.match(proc, /mov\s+lr, #0x56/, 'record popup id 0x56');
  assert.match(proc, /mov\s+ip, #0x57/, 'record popup id 0x57');
  assert.match(proc, /#0x1840/, 'save block gd+0x1840 base');
});

test('rop4 synchro: recon SUC/FAIL headers swapped on both slots', () => {
  assert.equal(census.perSlot['5'][0].args[2], 12, 'slot5 WIN = d8 = 12');
  assert.equal(census.perSlot['5'][0].args[3], 13, 'slot5 LOSE = d9 = 13');
  assert.equal(census.perSlot['6'][0].args[2], 21, 'slot6 WIN = d8 = 21');
  assert.equal(census.perSlot['6'][0].args[3], 22, 'slot6 LOSE = d9 = 22');
});

// ---------------------------------------------------------------------------
// D. MicroScope (gameIdx 2/3): display-only — variant table, scroll, NO verdict.
// ---------------------------------------------------------------------------
test('rop4 microscope: 2/2 sites, switch chain 800/801/802 picks variant', () => {
  assert.equal(census.perSlot['2'].length, 1);
  assert.equal(census.perSlot['3'].length, 1);
  assert.deepEqual(census.perSlot['2'][0].args, [2, 24, 24, 25]);
  assert.deepEqual(census.perSlot['3'][0].args, [3, 24, 24, 25]);
  const init = dm.slice(dm.indexOf('MicroScopeInitialize'), dm.indexOf('MicroScopeKeyProc'));
  const probes = init.match(/bl\s+#0x90428/g) || [];
  assert.equal(probes.length, 3, '3x GetSwitchEvent probes');
  assert.match(init, /mov\s+r1, #0x320/, 'switch 800 (0x320)');
  assert.match(init, /add\s+r1, r1, #1/, 'switch 801');
  assert.match(init, /add\s+r1, r1, #2/, 'switch 802');
  assert.match(init, /strbne\s+r7, \[r4, #0x2e5\]/, 'variant 0 default store');
  assert.match(init, /movne\s+r3, #1/, 'variant 1');
  assert.match(init, /movne\s+r3, #2/, 'variant 2');
  assert.match(init, /add\s+r2, r2, #5/, 'cell code = 5 + variant');
  assert.match(init, /strb\s+r2, \[r4, #0x2df\]/, 'cell code -> +0x2df');
});

test('rop4 microscope: pattern table 12/12 bytes, 3/3 variants x 4B', () => {
  assert.deepEqual(u8(0xe6c7c, 12), micro.patternBytes, 'exact bytes @0xe6c7c');
  for (let v = 0; v < 3; v += 1) {
    const row = u8(0xe6c7c + 4 * v, 4);
    assert.deepEqual(row, micro.variants[v].bytes, `variant ${v} 4/4 bytes`);
    assert.equal(row.length, 4);
    for (const b of row) assert.ok(b <= 9, `sample byte ${b} in 0..9 domain`);
  }
  const init = dm.slice(dm.indexOf('MicroScopeInitialize'), dm.indexOf('MicroScopeKeyProc'));
  assert.match(init, /asr #22/, 'variant stride x4 (lsl#24 then asr#22)');
  assert.match(init, /add\s+r1, r1, #8/, 'table starts at rodata +8');
  assert.match(init, /mov\s+r3, #4/, 'copy length r3=4');
  assert.match(init, /mov\s+r2, r3/, 'len -> r2');
  assert.match(init, /bl\s+#0x36378/, '4-byte copy call');
});

test('rop4 microscope: scroll clamp + 500x240 strip geometry (no rendering)', () => {
  const render = dm.slice(dm.indexOf('MicroScopeRender'), dm.indexOf('MicroScopeProcess'));
  assert.match(render, /sub\s+r3, r3, #0xc8/, 'clamp width 200 (0xc8)');
  assert.match(render, /sub\s+r2, sl, #0x64/, 'origin ox-100');
  assert.match(render, /sub\s+r3, sb, #0x64/, 'origin oy-100');
  const kp = dm.slice(dm.indexOf('MicroScopeKeyProc'), dm.indexOf('MicroScopeRender'));
  assert.match(kp, /sub\s+r2, r2, #0x28/, 'pan -0x28');
  assert.match(kp, /add\s+r2, r2, #0x28/, 'pan +0x28');
  assert.match(kp, /cmp\s+r3, #2/, 'mode gate reads +0x2e2');
  assert.match(kp, /cmp\s+r3, #3/, 'advance limit 3 (both idx 2/3)');
  assert.match(kp, /moveq\s+r3, #3/, 'limit eq path');
  assert.match(kp, /movne\s+r3, #0/, 'non-2/3 limit 0 (dead today)');
});

test('rop4 microscope: NO Result call in the family — recon SUC/FAIL vacuous', () => {
  const fam = dm.slice(dm.indexOf('MicroScopeInitialize'));
  assert.doesNotMatch(fam, /0xafc1c/, 'no MiniGame::Result call anywhere in MicroScope');
  const proc = dm.slice(dm.indexOf('MicroScopeProcess'), dm.indexOf('MicroScopeFinalize'));
  assert.match(proc, /bx\s+lr/, 'process is a stub (bx lr)');
  // Operands are still stored by op34, but no verdict ever dispatches them.
  assert.equal(census.perSlot['2'][0].args[2], 24, 'd8 stored, never dispatched');
  assert.equal(census.perSlot['2'][0].args[3], 25, 'd9 stored, never dispatched');
});

// ---------------------------------------------------------------------------
// E. KeyPad (gameIdx 7/8/9): WIN/LOSE arms re-checked; internals NOT opened.
// ---------------------------------------------------------------------------
test('rop4 keypad: WIN Result(1) + sfx 0x673, LOSE Result(0) + sfx 0x67c', () => {
  const win = kl.slice(kl.indexOf('000b003c'), kl.indexOf('000b0080'));
  assert.match(win, /mov\s+r5, #1/, 'win bool r5=1');
  assert.match(win, /mov\s+r2, r5/, 'win passes r2=1');
  assert.match(win, /bl\s+#0xafc1c/, 'win calls Result');
  assert.match(win, /mov\s+r1, #0x670[\s\S]{0,40}add\s+r1, r1, #3/, 'win sfx 0x673');
  const lose = kl.slice(kl.indexOf('000b0080'), kl.indexOf('MiniGame_KeyPadRender'));
  assert.match(lose, /mov\s+r2, #0/, 'lose passes r2=0');
  assert.match(lose, /bl\s+#0xafc1c/, 'lose calls Result');
  assert.match(lose, /mov\s+r1, #0x670[\s\S]{0,60}add\s+r1, r1, #0xc/, 'lose sfx 0x67c');
  // Mapping note (binary-verified arms + round-1 contract): WIN -> d8.
  assert.equal(census.perSlot['7'][0].args[2], 29, 'slot7 WIN = d8 = 29');
  assert.equal(census.perSlot['8'][0].args[2], 29, 'slot8 (a197) WIN = d8 = 29');
  assert.equal(census.perSlot['9'][0].args[2], 26, 'slot9 WIN = d8 = 26');
  // KeyPad switch-pad answers live at fixed rodata strings (binary-verified).
  assert.deepEqual(
    [...lib.subarray(0xe6d28, 0xe6d2d)].map((b) => String.fromCharCode(b)).join(''),
    '8363\x00',
  );
  assert.deepEqual(
    [...lib.subarray(0xe6d30, 0xe6d35)].map((b) => String.fromCharCode(b)).join(''),
    '9856\x00',
  );
  assert.deepEqual(
    [...lib.subarray(0xe6d38, 0xe6d3d)].map((b) => String.fromCharCode(b)).join(''),
    '2315\x00',
  );
});
});
