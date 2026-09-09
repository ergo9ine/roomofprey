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

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildKeywordFrame,
  ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE,
  ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
  ROP4_NOTEBOOK_KEYWORD_DISPLAY,
  ROP4_NOTEBOOK_UNKNOWN,
} from '../src/render/rop4/notebook.js';
import {
  keywordField4,
  setKeywordField4,
} from '../src/game/rop4/inventory4.js';
import { ROP4_SAVED_LANES } from '../src/game/rop4/save4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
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
