/** RoP3 CollMain children — char list + ending menu — and the HUD mission /
 *  minimap leaves, compared BYTE-AGAINST-BYTE with the pack-3 native image.
 *
 *  Native source: .analysis/rop3/native/guest3.arm32 (VA == file offset in
 *  .text; GOT base 0xa6900). Fixture tests/fixtures/rop3-collchildren-faithful/
 *  words.json was DUMPED from that binary (never typed); this suite re-reads
 *  every pinned word at its pinned address (fixture must equal the binary),
 *  hand-decodes the load-bearing immediates, and only then compares the port
 *  (src/render/rop3/{collection,secondary,hud}.js + src/app.js wiring) against
 *  the NATIVE — never against itself. PC+8 applied on both dispatches here:
 *  CollMain_select @0x8cc70 and MissionMenu_KeyPressed @0x86fd0 (the addls+4
 *  slot is the DEFAULT, not case 0). No image was opened anywhere; src/ and
 *  tests/headless/ untouched — defects are pinned GREEN with fix-means lines.
 *
 *  Headline: the port's ending count MATCHES the native (30 = 30) and its
 *  touch model matches; the ending RENDER model diverges (per-cell text vs
 *  per-cell art, bank-zone rects vs the 25/182+27/30 grid, missing dot and
 *  footer). The char child has the right acts/page plan pinned in
 *  secondary.js but the collection view resolves NO char taps. The mission
 *  child (model) matches everywhere; the collection view resolves no mission
 *  taps. Every minimap leaf value matches.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => {
  // .text: VA == file offset (identity segment); GOT/data at VA-0x1000 from 0xa67f0.
  const off = va >= 0xa67f0 ? va - 0x1000 : va;
  return P3BIN.readUInt32LE(off);
};
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-collchildren-faithful', 'words.json'), 'utf8'));

import {
  ROP3_COLLMAIN, ROP3_COLLMAIN_ROUTES, ROP3_ENDING_MENU, ROP3_ENDDSC,
  endingWindow, endingTapOutcome, endDscTapOutcome, describeEndingGalleryDraw, collMainTapOutcome,
} from '../src/render/rop3/collection.js';
import {
  ROP3_MISSION, ROP3_CHAR_MENU, ROP3_CHAR_ACTS, ROP3_LEAF_PAGE_TABLE, ROP3_MINIMAP,
  charPercentXY, charTapOutcome, describeCharDraw, paintCharInfoPlan,
  describeCharInfoDraw, charInfoTapOutcome,
  missionPercentXY, missionTapOutcome, missionKeyOutcome, missionWindow,
  describeMissionDraw, miniMapTapOutcome,
} from '../src/render/rop3/secondary.js';
import { ROP3_HUD_ACT_TO_KEY, ROP3_HUD_KEY_SEMANTICS } from '../src/render/rop3/hud.js';

const W = (k) => FIX.words[k];
const B = (k) => FIX.branches[k];

/* ============ 1. the fixture IS the binary (every value, with address) ======= */

test('fixture: all 256 pinned words equal the native bytes at their addresses', () => {
  let n = 0;
  for (const [key, ent] of Object.entries(FIX.words)) {
    assert.equal(u32(parseInt(ent.addr, 16)), parseInt(ent.word, 16),
      `${key} @${ent.addr}`);
    n += 1;
  }
  assert.ok(n >= 240, `full word set pinned (got ${n})`);
});

test('fixture: every pinned branch/bl target recomputes from the binary', () => {
  for (const [key, ent] of Object.entries(FIX.branches)) {
    assert.equal(branchTarget(parseInt(ent.addr, 16)), parseInt(ent.target, 16),
      `${key} @${ent.addr}`);
  }
  for (const [key, ent] of Object.entries(FIX.missionKeySlots)) {
    assert.equal(branchTarget(parseInt(ent.slot, 16)), parseInt(ent.target, 16),
      `mission key ${key}`);
  }
  // GOT identities used by the decodes below — the fixture value must equal
  // the [0xa6900 + off] word in the image itself (not just its own claim).
  const GOT_OFF = {
    endMenu: 0x9bc, lcdG: 0x934, iEndingCnt: 0x598, iCharCnt: 0xc2c,
    iOpenMission: 0x890, enAbledCharIdx: 0xa18, iMnMapMotIdx: 0xac4,
    isMipimapOn: 0x57c,
  };
  for (const [k, off] of Object.entries(GOT_OFF)) {
    assert.equal(u32(0xa6900 + off), parseInt(FIX.got[k].val, 16), `GOT ${k}`);
  }
  assert.equal(FIX.got.endMenu.val, '0xbf328');
  assert.equal(FIX.got.lcdG.val, '0xbc1d4');
  assert.equal(FIX.got.iEndingCnt.val, '0xbf312');
  assert.equal(FIX.got.iCharCnt.val, '0xbf35e');
  assert.equal(FIX.got.iOpenMission.val, '0xbf29c');
  assert.equal(FIX.got.enAbledCharIdx.val, '0xb2d14');
  assert.equal(FIX.got.iMnMapMotIdx.val, '0xbf2cc');
  assert.equal(FIX.got.isMipimapOn.val, '0xbf24e');
});

/* ============ 2. hand-decoded ARM encodings (words -> meaning) ============== */

const mov = (rd, val) => ((0xe3a00000 | (rd << 12) | (val & 0xff)) >>> 0);
const subImm = (rd, rs, imm) => ((0xe2400000 | (rs << 16) | (rd << 12) | (imm & 0xfff)) >>> 0);

test('hand-decode: ending menu = 3 rows x 7 cols, TOTAL 30, 21 per page (IMMEDIATE)', () => {
  assert.equal(u32(0x8c728), mov(1, 3), 'mov r1,#3 @0x8c728 (rows)');
  assert.equal(u32(0x8c72c), mov(2, 7), 'mov r2,#7 @0x8c72c (cols)');
  assert.equal(u32(0x8c734), 0xe3a0301e, 'mov r3,#0x1e @0x8c734 (setMenu total = 30)');
  assert.equal(branchTarget(0x8c738), 0x7745c, 'MenuFrame_setMenu');
  assert.equal(u32(0x8c740), mov(1, 0x15), 'mov r1,#0x15 @0x8c740 (setPage 21)');
  assert.equal(branchTarget(0x8c748), 0x775f0, 'MenuFrame_setPage');
  // The WRITER gate agrees: setSwitchEndOn refuses id > 0x1d (29).
  assert.equal(u32(0x4f45c), 0xe350001d, 'cmp r0,#0x1d @0x4f45c');
  assert.equal(branchTarget(0x4f468), 0x4f470, 'bls @0x4f468');
  // The READER stops where the port stops: EndingMenu_drawBg guards every cell
  // with menu[2] (total = 30) before calling getSwitchEnd/drawIcon.
  assert.equal(u32(0x8cef4), 0xe1d130f2, 'ldrsh r3,[r1,#2] @0x8cef4 (idx < total)');
  assert.equal(branchTarget(0x8cf04), 0x4ce30, 'bl getSwitchEnd @0x8cf04');
});

test('hand-decode: mission = 3x5 total 20 page 15; char = count x 1 page 7, ids 0..9', () => {
  assert.equal(u32(0x8796c), mov(1, 3), 'mov r1,#3 @0x8796c');
  assert.equal(u32(0x87970), mov(2, 5), 'mov r2,#5 @0x87970 (cols)');
  assert.equal(u32(0x87978), mov(3, 0x14), 'mov r3,#0x14 @0x87978 (total 20)');
  assert.equal(u32(0x87984), mov(1, 0xf), 'mov r1,#0xf @0x87984 (setPage 15)');
  assert.equal(u32(0x4d040), 0xe3520305, 'cmp r2,#0x14000000 @0x4d040 (getOpenMissionCnt over 20)');
  // Char list: rows = enabled count, cols = 1, setPage 7; ids bound at 10.
  assert.equal(u32(0x34034), 0xe20010ff, 'and r1,r0,#0xff @0x34034 (rows = count)');
  assert.equal(u32(0x34040), mov(2, 1), 'mov r2,#1 @0x34040 (cols = 1: a ROW LIST, not a grid)');
  assert.equal(u32(0x34050), mov(1, 7), 'mov r1,#7 @0x34050 (setPage 7)');
  assert.equal(u32(0x4ca14), 0xe350040a, 'cmp r0,#0xa000000 @0x4ca14 (scan ids 0..9 -> stop at 10)');
  assert.equal(branchTarget(0x3402c), 0x4c98c, 'bl GameData_getCountEnableChar @0x3402c');
});

test('hand-decode: percent leaves — mission (CX-0x6b,CY-0x32)/20, ending /30, char CY-0x33/100', () => {
  const sub = subImm;
  // MissionMenu_drawMission out-of-game arm @0x87754..0x8779c:
  assert.equal(u32(0x87778), sub(0, 0, 0x6b), 'sub r0,r0,#0x6b @0x87778 (x = CX-0x6b)');
  assert.equal(u32(0x87780), sub(1, 1, 0x32), 'sub r1,r1,#0x32 @0x87780 (y = CY-0x32)');
  assert.equal(u32(0x87760), mov(2, 0x14), 'mov r2,#0x14 @0x87760 (denominator 20)');
  assert.equal(branchTarget(0x8779c), 0x8ccc0, 'bl CollMain_drawPercent @0x8779c');
  assert.equal(u32(0x8782c), 0x890, 'literal GOT-offset 0x890 @0x8782c (_iOpenMission numerator)');
  // EndingMenu_drawBg percent: same origin, denominator 30, numerator _iEndingCnt.
  assert.equal(u32(0x8ce38), sub(2, 2, 0x6b), 'sub r2,r2,#0x6b @0x8ce38');
  assert.equal(u32(0x8ce40), sub(1, 1, 0x32), 'sub r1,r1,#0x32 @0x8ce40');
  assert.equal(u32(0x8ce60), mov(2, 0x1e), 'mov r2,#0x1e @0x8ce60 (denominator 30)');
  assert.equal(branchTarget(0x8ce68), 0x8ccc0, 'bl CollMain_drawPercent @0x8ce68');
  // CharMenu_Render percent: CX-0x6b but y = CY-0x33 (one HIGHER) and denom 100.
  assert.equal(u32(0x33f94), 0xe2411033, 'sub r1,r1,#0x33 @0x33f94 (CY-0x33 — NOT 0x32)');
  assert.equal(u32(0x33f98), 0xe240006b, 'sub r0,r0,#0x6b @0x33f98');
  assert.equal(u32(0x33fb4), mov(2, 0x64), 'mov r2,#0x64 @0x33fb4 (denominator 100)');
  assert.equal(branchTarget(0x33fb8), 0x8ccc0, 'bl CollMain_drawPercent @0x33fb8');
  // The mission numerator is an s8 read of _iOpenMission; its slot:
  assert.equal(W('mission.pct_bl').addr, '0x8779c');
});

/* ============ 3. PC+8 dispatch: CollMain_select row order PROVEN ============ */

test('CollMain_select @0x8cc68: PC+8 table (0 Char, 1 Keyword, 2 Ending, 3 Mission); +4 slot is the DEFAULT', () => {
  assert.equal(u32(0x8cc6c), 0xe3500003, 'cmp r0,#3 @0x8cc6c (4 rows)');
  assert.equal(u32(0x8cc70), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x8cc70 -> table base 0x8cc78 = PC+8');
  assert.equal(branchTarget(0x8cc74), 0x8cc90, 'DEFAULT (+4 slot) -> @0x8cc90 mvn r0,#4 -> keyPressPopupMsg, NOT case 0');
  assert.equal(branchTarget(0x8cc98), 0x7759c, 'b MenuFrame_keyPressPopupMsg @0x8cc98');
  assert.equal(u32(0x8cc90), 0xe3e00004, 'mvn r0,#4 @0x8cc90 (default = -5 popup msg)');
  const arms = [0x8cc78, 0x8cc7c, 0x8cc80, 0x8cc84].map(branchTarget);
  const calls = {
    CharMenu: B('collmain.row0_bl_charmenu').target,
    KeywordMenu: B('collmain.row1_bl_keyword').target,
    EndingMenu: B('collmain.row2_bl_ending').target,
    MissionMenu: B('collmain.row3_bl_mission').target,
  };
  assert.equal(calls.CharMenu, '0x34064');
  assert.equal(calls.KeywordMenu, '0x6c94c');
  assert.equal(calls.EndingMenu, '0x8c754');
  assert.equal(calls.MissionMenu, '0x87998');
  // Each arm is mov r0,#1 then bl -> the four OnMsgOpen(1) targets, in row order.
  assert.equal(arms[0], 0x8ccb4, 'case 0 -> 0x8ccb4');
  assert.equal(branchTarget(0x8ccb8), 0x34064, 'row0 = CharMenu_OnMsgOpen');
  assert.equal(arms[1], 0x8cca8, 'case 1 -> 0x8cca8');
  assert.equal(branchTarget(0x8ccac), 0x6c94c, 'row1 = KeywordMenu_OnMsgOpen');
  assert.equal(arms[2], 0x8cc9c, 'case 2 -> 0x8cc9c');
  assert.equal(branchTarget(0x8cca0), 0x8c754, 'row2 = EndingMenu_OnMsgOpen');
  assert.equal(arms[3], 0x8cc88, 'case 3 -> 0x8cc88');
  assert.equal(branchTarget(0x8cc8c), 0x87998, 'row3 = MissionMenu_OnMsgOpen');
  // Port routes, compared with the NATIVE table order (this closes the census
  // "UNPROVEN" caveat — the row ORDER is byte-proven here, first time).
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.leaf),
    ['CharMenu', 'KeywordMenu', 'EndingMenu', 'MissionMenu']);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.row), [0, 1, 2, 3]);
  // Row titles Text(5, 0xd+row) @0x8d70c vs port titles.
  assert.equal(u32(0x8d70c), 0xe285100d, 'add r1,r5,#0xd @0x8d70c (title id = 0xd+row)');
  assert.equal(ROP3_COLLMAIN.titles.bank, 5);
  assert.equal(ROP3_COLLMAIN.titles.firstId, 0xd);
  assert.deepEqual(ROP3_COLLMAIN_ROUTES.map((r) => r.titleId), [0xd, 0xe, 0xf, 0x10]);
});

/* ============ 4. ending child, one-for-one (the headline deliverable) ======= */

test('ending child: count/grid/touch MATCH the native (port total 30 = native 30)', () => {
  assert.equal(ROP3_ENDING_MENU.total, 30, 'port ending count vs mov r3,#0x1e @0x8c734');
  assert.equal(ROP3_ENDING_MENU.rows, 3);
  assert.equal(ROP3_ENDING_MENU.cols, 7);
  assert.equal(ROP3_ENDING_MENU.perPage, 21);
  assert.equal(ROP3_ENDING_MENU.pages, 2); // 21 + 9
  // Touch: grid 15003..15023, base act-15003, arrows 15001/15002, 15000 -> -16.
  assert.equal(W('ending.touch_range_cmp').word, '0xe3520705');
  assert.equal(u32(0x8c6b8), 0xe2844065, 'add r4,r4,#0x65 @0x8c6b8 (15003 + 101 = 15104 = 59*256)');
  assert.equal(ROP3_ENDING_MENU.cell0Act, 15003);
  assert.equal(ROP3_ENDING_MENU.closeAct, 15000);
  assert.equal(ROP3_ENDING_MENU.arrowUpAct, 15001);
  assert.equal(ROP3_ENDING_MENU.arrowDownAct, 15002);
  // Page rule (MenuFrame getStartIdxPage via curSel<21?0:21 @0x8c6f4..0x8c6d4):
  const w0 = endingWindow(0);
  assert.equal(w0.cells.length, 21, 'page 1 = 21 cells');
  const w2 = endingWindow(25);
  assert.deepEqual([w2.page, w2.start, w2.cells.length], [2, 21, 9], 'tail page = 9 (30 - 21)');
  // Tap legs identical to EndingMenu_checkTouchPoint @0x8c614:
  assert.equal(endingTapOutcome(15000, { cursor: 5 }).key, -16);
  assert.equal(endingTapOutcome(15001, { cursor: 5 }).key, -1);
  assert.equal(endingTapOutcome(15002, { cursor: 5 }).key, -2);
  assert.equal(endingTapOutcome(15003, { cursor: 5 }).to, 0, 'off-cursor tap moves only');
  assert.equal(endingTapOutcome(15008, { cursor: 5 }).key, -5, 'on-cursor tap confirms');
  assert.equal(branchTarget(0x8e1d8), 0x8c338, 'native -5 -> EndDscMenu_OnMsgOpen @0x8c338');
  assert.equal(endingTapOutcome(15008, { cursor: 5 }).to.includes('EndDscMenu'), true);
  assert.equal(branchTarget(0x8e1e0), 0x8e05c, 'native -16 -> CollMain_OnMsgOpen @0x8e05c');
  assert.equal(endingTapOutcome(15023, { cursor: 25 }).kind, 'ignore', 'idx >= total ignored (@0x8c6cc ble tail)');
  // Render gate CONSTANT-RAM _iGmPaperSprMot == 0x11 @0x8d1b8 (slot 0xbcd4d):
  assert.equal(u32(0x8d1b8), 0xe3530011, 'cmp #0x11 @0x8d1b8');
  assert.equal(FIX.got.iGmPaperSprMot.val, '0xbcd4d');
  // Header text ids: subtitle Text(5,0xa) @0x8d1f8, section labels Text(5,0x14+sec) @0x8d100:
  assert.equal(u32(0x8d1f8), mov(1, 0xa), 'mov r1,#0xa @0x8d1f8');
  assert.equal(u32(0x8d100), 0xe2811014, 'add r1,r1,#0x14 @0x8d100');
  assert.deepEqual(ROP3_ENDING_MENU.sectionLabels, { bank: 5, firstId: 0x14 });
});

test('ending child RENDER model MATCHES native (pins moved forward)', () => {
  // The native per-cell arms (EndingMenu_drawIcon @0x8c880):
  assert.equal(u32(0x8c8d0), 0x13a0100d, 'movne r1,#0xd @0x8c8d0 (cursor-selected gbm child, _cGMImage)');
  assert.equal(u32(0x8c8d4), 0x03a0100b, 'moveq r1,#0xb @0x8c8d4 (plain gbm child)');
  assert.equal(FIX.got.cGMImage_drawIcon.val, '0xbcc14');
  assert.equal(u32(0x8c918), 0xe2811006, 'add r1,#6 @0x8c918 — locked arm = 4x4 dot');
  assert.equal(u32(0x8c91c), 0xe2822008, 'add r2,#8 @0x8c91c');
  assert.equal(u32(0x8cb38), 0x00565149, 'literal 0x565149 @0x8cb38 (dot colour)');
  // The native draw grid (EndingMenu_drawBg): x0 = CX-0x61, pitch 27 to the
  // sentinel x = CX+0x41 (7 columns), y0 = CY-0x12, row pitch 30:
  assert.equal(u32(0x8cec0) & 0xfff, 0x61, 'sub r8,r8,#0x61 @0x8cec0 (draw x0 = 25)');
  assert.equal(u32(0x8cebc) & 0xfff, 0x41, 'add sb,r8,#0x41 @0x8cebc (sentinel 161)');
  assert.equal(u32(0x8cedc) & 0xfff, 0x1b, 'pitch 27 @0x8cedc');
  assert.equal(u32(0x8ce7c) & 0xfff, 0x12, 'sub #0x12 @0x8ce7c (draw y0 = CY-18)');
  assert.equal(u32(0x8cfa8) & 0xfff, 0x1e, 'row pitch 30 @0x8cfa8');
  const zones = [];
  for (let i = 0; i < 21; i += 1) {
    zones.push({ act: 15003 + i, absX1: 18, absY1: 178, absX2: 44, absY2: 206 });
  }
  const decodedMM = { pages: { 0xd: { zones } } };
  const plan = describeEndingGalleryDraw({
    CX: 120, CY: 200,
    decodedMM, cursor: 5,
    getEndSwitch: (i) => i === 0 || i === 1,
    getEndTitle: (i) => `T${String(i)}`,
    texts: () => 'x',
  });
  // (a) NATIVE: per-cell draws gbm ART only (child 0xb plain, 0xd on cursor);
  // the title/summary text exists ONLY in the footer for the selected cell
  // (@0x8d024 getEndTitle, @0x8d080/84 panel line, locked -> Text(5,0x12) @0x8d168).
  const cellGbm = plan.ops.filter((o) => o.kind === 'gbm' && (o.child === 0xb || o.child === 0xd));
  assert.equal(cellGbm.length, 2, 'native: one gbm art op per UNLOCKED cell');
  assert.equal(cellGbm[0].record, '_cGMImage');
  assert.equal(cellGbm[0].child, 0xb);
  const footerTitle = plan.ops.find((o) => o.kind === 'title');
  assert.ok(footerTitle, 'title text is in the footer panel');
  // move back means: emit text op on every unlocked cell and omit footer title
  // (b) NATIVE: cell rect is native draw origin (CX-0x61 = 23 for CX=120) / pitch 27 / y (CY-0x12 = 182) / pitch 30.
  assert.equal(cellGbm[0].x, 120 - 0x61, 'native: draw grid CX-0x61, not bank-zone proxy 18');
  assert.equal(cellGbm[0].y, 200 - 0x12, 'native: draw grid CY-0x12');
  // move back means: use bank-zone proxy rects (x=18, y=178) for cell coordinates
  // (c) NATIVE: locked cells emit 4x4 #565149 dot at (x+6, y+8).
  const dots = plan.ops.filter((o) => o.kind === 'dot');
  assert.equal(dots.length, 19, 'native: 19 locked cells emit dot op (21 - 2)');
  assert.equal(dots[0].w, 4);
  assert.equal(dots[0].h, 4);
  assert.equal(dots[0].rgb, '#565149');
  // move back means: locked cells emit no op
  // (d) NATIVE: percent/plate/scrollbar chrome ops modeled and CX/CY-derived.
  assert.ok(plan.ops.some((o) => o.kind === 'percent' && o.denom === 30 && o.x === 120 - 0x6b && o.y === 200 - 0x32), 'percent chrome');
  assert.ok(plan.ops.some((o) => o.kind === 'gbm' && o.child === 2 && o.x === 120 - 0x6e && o.y === 200 - 0x50), 'header plate chrome');
  assert.ok(plan.ops.some((o) => o.kind === 'scrollbar' && o.x === 120 + 0x69 && o.y === 200 - 0xc && o.len === 81), 'scrollbar chrome');
  // move back means: drop percent, plate, and scrollbar chrome ops
});

test('ending child: EndDsc buttons are PROVEN now (pins moved forward)', () => {
  assert.equal(u32(0x8bc4c), 0xe3e00002, 'mvn r0,#2 @0x8bc4c -> key -3 (act 15001 LEFT-pages the text)');
  assert.equal(u32(0x8bc40), 0xe3e00003, 'mvn r0,#3 @0x8bc40 -> key -4 (act 15002 RIGHT-pages)');
  assert.equal(u32(0x8bc34), 0xe3e0000f, 'mvn r0,#0xf @0x8bc34 -> -16 (act 15000 back)');
  const tap = ROP3_ENDDSC;
  assert.deepEqual(tap.buttonActs, [15001, 15002], 'port knows the acts');
  // Native actions: 15001 -> -3 @0x8bc4c, 15002 -> -4 @0x8bc40
  assert.equal(endDscTapOutcome(15001).key, -3, '15001 -> key -3 left-page');
  assert.equal(endDscTapOutcome(15002).key, -4, '15002 -> key -4 right-page');
  assert.equal(endDscTapOutcome(15000).key, -16, '15000 -> key -16 back');
  // move back means: return unproven routes or null for 15001/15002
  assert.equal(tap.strings.hintSkip, 3);
  assert.equal(W('ending.bl_setmenu').addr, '0x8c738'); // sanity anchor
});

/* ============ 5. char child ================================================= */

test('char child: acts + pages + confirm MATCH secondary.js; reader stops at 10 ids', () => {
  // OOG acts from CharMenu_checkTouchPoint: 0x3a80 + {0x18 cancel, 0x19 row0,
  // 0x1f rowEnd, 0x20 next, 0x21 prev}; in-game = +4 exactly.
  assert.equal(u32(0x33c60) & 0xfff, 0x18, 'cancel 15000 @0x33c60');
  assert.equal(u32(0x33c68) & 0xfff, 0x19, 'row0 15001 @0x33c68');
  assert.equal(u32(0x33c64) & 0xfff, 0x1f, 'rowEnd 15007 @0x33c64');
  assert.equal(u32(0x33c58) & 0xfff, 0x20, 'next 15008 @0x33c58');
  assert.equal(u32(0x33c5c) & 0xfff, 0x21, 'prev 15009 @0x33c5c');
  assert.deepEqual(ROP3_CHAR_ACTS.outGame,
    { cancel: 15000, row0: 15001, rows: 7, next: 15008, prev: 15009 });
  assert.deepEqual(ROP3_CHAR_ACTS.inGame,
    { cancel: 15004, row0: 15005, rows: 7, next: 15012, prev: 15013 },
    'errata §3: every leaf carries both sets, offset by exactly 4 (@0x33d68..0x33d7c +0x1c..0x25)');
  // Confirm -5 -> CharInfoMenu_OnMsgOpen; -16 -> CollMain (out-of-game).
  assert.equal(branchTarget(0x33ecc), 0x329c4, 'b CharInfoMenu_OnMsgOpen @0x33ecc');
  assert.equal(branchTarget(0x33f10), 0x8e05c, 'b CollMain_OnMsgOpen @0x33f10');
  assert.equal(u32(0x33df4), 0xe3e00004, 'mvn r0,#4 @0x33df4 (-5 on the cursor row)');
  // Page flip OOG: curSel < 7 -> page 0x10, else 0x11 (CharMenu_OnMsgOpen
  // @0x34110..0x34144); in-game: setPage(3) + attach 4 / 5 @0x34148..0x341a8.
  assert.equal(u32(0x34128), mov(0, 0x11), 'mov r0,#0x11 @0x34128');
  assert.equal(u32(0x34138), mov(0, 0x10), 'mov r0,#0x10 @0x34138');
  assert.equal(u32(0x34148), mov(0, 3), 'mov r0,#3 @0x34148 (in-game base page)');
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.outGame.pages({ charCur: 6 }), [0x10]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.outGame.pages({ charCur: 7 }), [0x11]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.pages({ charCur: 6 }), [3, 4]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.pages({ charCur: 7 }), [3, 5]);
  assert.equal(ROP3_LEAF_PAGE_TABLE.CharMenu.inGame.runtimePaging, 'detach+attach');
  // Reader: _enAbledCharIdx (u8, 12 B) built over ids 0..9 (bound @0x4ca14);
  // each row id feeds getCharName/getCharJob/getSwitchChar (@0x33690/9c/c8).
  assert.equal(branchTarget(0x33690), 0x6a67c);
  assert.equal(branchTarget(0x336c8), 0x4c92c);
  assert.equal(branchTarget(0x33cd8), 0x33460, 'bl CharMenu_selChar @0x33cd8 (off-cursor tap)');
  // Native page arrows land ABSOLUTE: next -> selChar(perPage)=7, prev ->
  // selChar(perPage-1)=6 (@0x33dc0 ldrsb [r3,#6]; @0x33d10 sub #1):
  assert.equal(u32(0x33d10), 0xe2400001, 'sub r0,r0,#1 @0x33d10 (prev row = perPage-1)');
  // List face (_sprCharMenu): x = CX+0xf, y = CY+0x28 plus 0xb out-of-game
  // (the portrait idiom: add #0x28, then addeq #0xb after the _bInGame test —
  // OOG face is CY+0x33, NOT CY+0xb), action 20 / 21-on-cursor:
  assert.equal(u32(0x33808), 0xe28cc028, 'add ip,ip,#0x28 @0x33808 (face y = CY+0x28)');
  assert.equal(u32(0x33818), 0x028cc00b, 'addeq ip,ip,#0xb @0x33818 (OOG face y += 0xb)');
  assert.equal(u32(0x33834), 0xe28ee00f, 'add lr,lr,#0xf @0x33834 (face x = CX+0xf)');
  assert.equal(u32(0x33a40), 0x03a02014, 'moveq r2,#0x14 @0x33a40 (action 20)');
  assert.equal(u32(0x33a44), 0x13a02015, 'movne r2,#0x15 @0x33a44 (action 21 on cursor)');
  assert.equal(W('char.face_y_oog_add').word, '0x028cc00b', 'fixture carries the OOG add');
});

test('char child FAITHFUL (pins moved forward)', () => {
  // (a) charTapOutcome per @0x33c0c:
  // idx = (curSel<7?0:7)+act-15001, off-cursor selChar, equal -> -5, arrows -> 7 / 6
  assert.equal(charTapOutcome(15000, { cursor: 0 }).key, -16);
  assert.equal(charTapOutcome(15001, { cursor: 3 }).to, 0, 'off-cursor tap moves cursor');
  assert.equal(charTapOutcome(15001, { cursor: 0 }).key, -5, 'on-cursor tap confirms (-5)');
  assert.equal(charTapOutcome(15008, { cursor: 0 }).to, 7, 'next arrow lands absolute at 7');
  assert.equal(charTapOutcome(15009, { cursor: 7 }).to, 6, 'prev arrow lands absolute at 6');
  // move back means: no charTapOutcome or non-absolute arrow transitions
  // (b) The char percent is (CX-0x6b, CY-0x33) / 100 — a DIFFERENT y-sub and
  //  denominator than mission/ending (CY-0x32 /20/30, proven in test 2)
  assert.equal(u32(0x33f94), 0xe2411033, 'CY-0x33 @0x33f94 — the mission claim must NOT be reused here');
  assert.deepEqual(charPercentXY(120, 200), { x: 13, y: 149 });
  assert.deepEqual(charPercentXY(180, 240), { x: 73, y: 189 });
  assert.equal(ROP3_CHAR_MENU.percent.denom, 100);
  // move back means: reuse mission percent (CY-0x32, denom 20)
  // (c) List geometry (drawBg @0x334ac, pinned above):
  //  x0 = CX-0x6f, job column +0x2b, y0 = CY-0xf in / CY-0x1b out, row pitch 20
  assert.equal(u32(0x33528) & 0xfff, 0x6f, 'x0 = CX-0x6f @0x33528');
  assert.equal(u32(0x335b8) & 0xfff, 0x2b, 'job +0x2b @0x335b8');
  assert.equal(u32(0x33664) & 0xfff, 0x14, 'row pitch 20 @0x33664');
  const plan = describeCharDraw({ CX: 120, CY: 200, cursor: 0, inGame: false });
  assert.equal(plan.ops.find((o) => o.kind === 'row').x, 120 - 0x6f);
  assert.equal(plan.ops.find((o) => o.kind === 'face').x, 120 + 0xf);
  assert.equal(plan.ops.find((o) => o.kind === 'face').y, 200 + 0x33,
    'OOG face y = CY+0x28+0xb (@0x33808/@0x33818) — move back means CY+0xb (40 px high)');
  const planIg = describeCharDraw({ CX: 120, CY: 200, cursor: 0, inGame: true });
  assert.equal(planIg.ops.find((o) => o.kind === 'face').y, 200 + 0x28, 'IG face y = CY+0x28');
  assert.equal(planIg.ops.find((o) => o.kind === 'face').action, 21, 'cursor face draws action 21');
  // move back means: describeCharDraw unmodeled
  // (d) CharInfo detail paint is BUILT (pins moved: old `assert.throws(
  //     () => paintCharInfoPlan(), /CharInfoMenu/)` fail-closed-by-name ->
  //     new built plan + pixel proof; the missing-sink throw below stays).
  const ciPlan = describeCharInfoDraw({
    CX: 120, CY: 200, inGame: false, charId: 0, selected: 0,
    getCharName: () => 'N', getCharSex: () => 0, getCharAge: () => 30, getCharJob: () => 'J',
    getCharHeight: () => 175, getProfileSubect: () => 'P', getSwitchProfile: () => 1,
    texts: (b, i) => `B${b}:${i}`,
  });
  assert.deepEqual([ciPlan.top.x, ciPlan.top.y, ciPlan.top.w, ciPlan.top.h], [120 - 0x70, 200 - 0x26 - 12, 153, 39], 'panel1 @0x32c18/0x32c1c + OOG -12 @0x32c0c');
  assert.deepEqual([ciPlan.bottom.x, ciPlan.bottom.y, ciPlan.bottom.w, ciPlan.bottom.h], [120 - 0x70, 200 + 0x76 - 12, 153, 20], 'panel2 @0x32ed0/0x32ecc');
  assert.equal(charInfoTapOutcome(15024, { inGame: false }).key, -16, 'cancel OOG 15024 -> -16 (@0x3242c, mvn @0x324d4) — any-touch-close refuted');
  assert.equal(charInfoTapOutcome(15000, { inGame: false }).kind, 'none', 'an unlisted act does NOT close');
  assert.throws(() => paintCharInfoPlan(), /CharInfoMenu/, 'the sink guard still fails closed (malformed input)');
  // move back means: paintCharInfoPlan painting guessed art pixels — gbm/sprite
  // ops stay origin markers, panels paint only the decoded 0xdfdfdf fill
});

/* ============ 6. collection-view wiring in app.js (pins moved forward) ===== */

test('app.js collection view: char child taps and page swap wired (pins moved forward)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const start = src.indexOf('function handleRoP3CollectionTap');
  assert.ok(start > 0);
  const body = src.slice(start, src.indexOf('collectionActivate', start));
  // The HUB tap itself is wired and correct (CollMain cursor model):
  assert.equal(collMainTapOutcome(15003, { cursor: 0 }).to, 2, 'hub row act moves cursor to row 2');
  assert.equal(collMainTapOutcome(15003, { cursor: 2 }).route.leaf, 'EndingMenu', 'row2 confirm routes to EndingMenu');
  // CharMenu swaps 0x10/0x11 by curSel >= perPage (7) (@0x34124..0x34144). The
  // host now runs the Unicorn-verified native machines (CharMenu_checkTouchPoint
  // @0x33c0c = nbCharTap, EndingMenu_checkTouchPoint @0x8c614 = nbEndingTap —
  // tests/rop3-parity-notebook.test.js) instead of the earlier port helpers.
  // [S12-06] The stu page is explicit state set by CharMenu_OnMsgOpen @0x34110-
  // @0x34144 and moved ONLY by the touch arms (@0x33e0c / @0x33d30); deriving
  // it from curSel every tap silently corrected the original stale-page bug.
  // [S12-V01] The page map moved into rop3CollTouchPage so a queued pointer act
  // can be bound to the page it was resolved against; it still reads the same
  // explicit CharMenu page.
  const pageFnStart = src.indexOf('function rop3CollTouchPage');
  assert.ok(pageFnStart > 0);
  const pageFn = src.slice(pageFnStart, src.indexOf('function rop3CollSetView', pageFnStart));
  assert.match(pageFn, /CharMenu: cs\.charTouchPage \?\? 0x10/);
  assert.ok(/const page = rop3CollTouchPage\(cs\)/.test(body), 'the tap path resolves its page through the shared stu-page helper');
  assert.ok(/v === 'CharMenu'\) \{\s*out = nbCharTap\(cs\.char, act\)/.test(body), 'CharMenu acts resolved via the native nbCharTap');
  // The in-game twin (rop3NbTap, T_D_GM page 3 + 4/5) uses the same explicit
  // stu page: [3, charTouchPage], moved only by acts 15012/15013.
  const nbTapStart = src.indexOf('function rop3NbTap(');
  assert.ok(nbTapStart > 0);
  const nbTap = src.slice(nbTapStart, src.indexOf('function rop3LeafTap', nbTapStart));
  assert.match(nbTap, /\[3, nb\.charTouchPage \?\? 4\]/, 'in-game CharMenu scans the explicit attached page 4/5');
  assert.match(nbTap, /act === 15012\) nb\.charTouchPage = 5/, 'touch next attaches page 5 (@0x33ddc-@0x33dec)');
  assert.match(nbTap, /act === 15013\) nb\.charTouchPage = 4/, 'touch previous attaches page 4 (@0x33e18-@0x33e24)');
  assert.ok(body.includes('nbEndingTap(cs.end, act)'), 'ending gallery is wired (native EndingMenu_checkTouchPoint)');
  // Hub cite: ROP3_COLLMAIN.percent cites @0x8ccc0
  assert.match(ROP3_COLLMAIN.percent.cite, /@0x8ccc0/);
  // move back means: cite @0x8d244 in ROP3_COLLMAIN.percent
});

/* ============ 7. mission child (out-of-game), one-for-one ================== */

test('mission child: ROP3_MISSION matches the native words value-for-value', () => {
  assert.deepEqual(
    [ROP3_MISSION.cols, ROP3_MISSION.rows, ROP3_MISSION.total, ROP3_MISSION.perPage],
    [5, 3, 20, 15], 'mov r2,#5 / r3,#0x14 / r1,#0xf @0x87970/78/84');
  // Grid (drawMission @0x873c4): x0 = CX-0x66, y0 = CY-0x12, pitch 40/27,
  // row sentinel CY+0x24 (all DEVICE-DERIVED; the port bakes the 120/200
  // absolutes — see the shift test for the deviation):
  assert.equal(u32(0x87558) & 0xfff, 0x66, 'x0 CX-0x66 @0x87558');
  assert.equal(u32(0x8752c) & 0xfff, 0x12, 'y0 CY-0x12 @0x8752c');
  assert.equal(u32(0x875bc) & 0xfff, 0x28, 'pitch x 40 @0x875bc');
  assert.equal(u32(0x875e0) & 0xfff, 0x1b, 'pitch y 27 @0x875e0');
  assert.equal(u32(0x87524) & 0xfff, 0x24, 'sentinel CY+0x24 @0x87524');
  assert.deepEqual([ROP3_MISSION.origin.x, ROP3_MISSION.origin.y], [18, 182], '= CX-0x66/CY-0x12 at the native halves');
  assert.deepEqual([ROP3_MISSION.stride.x, ROP3_MISSION.stride.y], [40, 27]);
  assert.equal(ROP3_MISSION.rowSentinelY, 236, 'CY+0x24 at 200 (add r3,fp,#0x24 @0x87524)');
  // Chrome: plate i/MGR_GM child 0x15 at (CX-0x6c, CY-0x51) @0x878b4..0x878d8;
  assert.equal(u32(0x878b4), mov(1, 0x15), 'child 0x15 @0x878b4');
  assert.equal(u32(0x878cc) & 0xfff, 0x6c, 'plate x @0x878cc');
  assert.equal(u32(0x878d4) & 0xfff, 0x51, 'plate y @0x878d4');
  assert.equal(FIX.got.cGUIImage_plate.val, '0xbcba8', 'i/MGR_GM record');
  const mplan = describeMissionDraw({
    inGame: false, cursor: 0, getSwitch: () => 0, texts: (b, i) => `B${b}:${i}`,
  });
  const mplate = mplan.ops.find((o) => o.kind === 'gbm');
  assert.deepEqual([mplate.child, mplate.x, mplate.y], [0x15, 120 - 0x6c, 200 - 0x51],
    'port plate child 0x15 at (CX-0x6c, CY-0x51) — move back means baked (54,149)');
  const mplanB = describeMissionDraw({
    inGame: false, cursor: 0, getSwitch: () => 0, texts: (b, i) => `B${b}:${i}`,
    CX: 160, CY: 240,
  });
  const mplateB = mplanB.ops.find((o) => o.kind === 'gbm');
  assert.deepEqual([mplateB.x, mplateB.y], [160 - 0x6c, 240 - 0x51], 'plate derives from live CX/CY');
  // Out-of-game subtitle Text(5,0xa) at CX-0x20 @0x87910..0x8792c:
  assert.equal(u32(0x87920) & 0xfff, 0x20, 'sub x CX-0x20 @0x87920 (port bakes 88 = 120-32)');
  assert.equal(ROP3_MISSION.subTitle.x, 88);
  // Percent un-baked and matching the native @0x87778..0x8779c:
  assert.deepEqual(missionPercentXY(120, 200), { x: 13, y: 150 });
  assert.deepEqual(missionPercentXY(180, 240), { x: 73, y: 190 });
  assert.equal(missionPercentXY(180, 240).x, 180 - 0x6b, 'x = CX - (literal #0x6b @0x87778)');
  assert.equal(missionPercentXY(180, 240).y, 240 - 0x32, 'y = CY - (literal #0x32 @0x87780)');
  // Scrollbar iff pageCount>1: (CX+0x68, CY-0xb, 63) @0x8762c/0x87628/0x87610:
  assert.equal(u32(0x8762c) & 0xfff, 0x68);
  assert.equal(u32(0x87628) & 0xfff, 0xb);
  assert.equal(u32(0x87610), mov(12, 0x3f), 'mov ip,#0x3f @0x87610 (len 63)');
  assert.deepEqual([ROP3_MISSION.scrollbar.x, ROP3_MISSION.scrollbar.y, ROP3_MISSION.scrollbar.len], [188, 189, 63]);
  // Panel (CX-0x6a, CY+0x44, 212, 60) + divider (…, CY+0x58, 212, 2 #4c4944)
  // + title (CX, CY+0x49) getMissionTitle(curSel) + dsc (CX-0x61, CY+0x60,
  // w 194); redaction readable = curSel<=4 || switch:
  assert.equal(u32(0x87700), 0xe3500004, 'cmp r0,#4 @0x87700');
  assert.equal(u32(0x877c0), mov(1, 0x18), 'mov r1,#0x18 @0x877c0 (Text(0,0x18) redacted)');
  assert.equal(u32(0x87728) & 0xfff, 0x61, 'dsc x CX-0x61 @0x87728');
  assert.equal(u32(0x87740) & 0xff, 0xc2, 'dsc w 0xc2 @0x87740');
  // Touch (checkTouchPoint @0x866d4): grid 15003..15017 via +0x65 base,
  // 15001 -> -1, 15002 -> -2, 15000 -> -16, cursor-model confirm:
  assert.equal(u32(0x866ec) & 0xfff, 0x29, 'top 15017 @0x866ec');
  assert.equal(u32(0x86720) & 0xfff, 0x65, 'base 15003 @0x86720');
  const mt = (a, c) => missionTapOutcome(a, { cursor: c });
  assert.equal(mt(15000, 3).key, -16);
  assert.equal(mt(15001, 3).key, -1);
  assert.equal(mt(15002, 3).key, -2);
  assert.equal(mt(15003, 3).to, 0, 'off-cursor moves the cursor only');
  assert.equal(mt(15006, 3).key, -5, 'on-cursor -> -5');
  assert.equal(mt(15017, 16).kind, 'ignore', '15+2 >= 20 tail @0x86760');
  assert.deepEqual(missionWindow(16).cells.map((c) => c.idx), [15, 16, 17, 18, 19],
    'tail page: 5 cells, row-break at total (@0x87574 ble tail)');
  // KeyProc (PC+8, table @0x86fd8 = 0x86fd0+8; DEFAULT = addls+4 @0x86fd4 ->
  // 0x870fc nothing — applied, this is the PC+8 trap slot):
  assert.equal(u32(0x86fd0), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x86fd0');
  assert.equal(branchTarget(0x86fd4), 0x870fc, '+4 slot (DEFAULT) -> nothing @0x870fc');
  assert.equal(FIX.missionKeySlots['-5'].target, '0x870fc', 'key -5 resolves NOTHING @0x87004 -> 0x870fc');
  assert.deepEqual([
    missionKeyOutcome(-16, { inGame: false }).to,
    missionKeyOutcome(-16, { inGame: true }).to,
    missionKeyOutcome(0x37, { inGame: false }).kind,
    missionKeyOutcome(0x37, { inGame: true }).kind,
  ], ['CollMain_OnMsgOpen(0)', 'GameFrame_SetElementFunc', 'ignore', 'close'],
    'arms @0x87114: 0x37 out-of-game IGNORED (@0x87120), -16 routes by _bInGame');
  assert.equal(missionKeyOutcome(-5, { inGame: true }).kind, 'nothing');
  assert.equal(missionKeyOutcome(-4, { inGame: true }).kind, 'keyLeftRight');
  assert.equal(missionKeyOutcome(-1, { inGame: true }).kind, 'keyUpDownRow');
  assert.equal(missionKeyOutcome(-1, { inGame: true, paperMoving: true }).kind, 'swallow');
});

test('mission child: NO in-game y-shift exists (a prior read of @0x878a0 corrected)', () => {
  // An earlier draft of this job claimed a native `mov r5,#6` in-game +6 shift
  // @0x878a0 and a port miss. FALSE: @0x8789c is `cmp r3,#0x11` (paper gate)
  // and @0x878a0 is `beq #0x878ac` — every chrome/grid y-value below is used
  // IDENTICALLY by both contexts (in-game adds the bar block, out-of-game the
  // subtitle + percent block; both fall through to the same grid/panel).
  assert.equal(u32(0x8789c), 0xe3530011, 'cmp r3,#0x11 @0x8789c (in-game paper-settle gate)');
  assert.equal(u32(0x878a0), 0x0a000001, 'beq #0x878ac @0x878a0 — NOT a shift');
  const mk = (inGame) => describeMissionDraw({
    inGame, cursor: 0, getSwitch: () => 0, texts: () => 'x',
    titleOf: () => 'T', dscOf: () => 'D', CX: 120, CY: 200,
  }).ops;
  const out = mk(false);
  const ing = mk(true);
  // Context-specific chrome matches the native arms:
  assert.ok(ing.some((o) => o.kind === 'fillBlend' && o.w === 92 && o.x === 74 && o.y === 155
    && o.rgb === '#a2a09d'), 'in-game bar (CX-0x2e,CY-0x2d,92,19) @0x87414..0x87420');
  assert.ok(ing.some((o) => o.kind === 'text' && o.x === 98 && o.y === 171),
    'in-game label t/T_GAME 1 (CX-0x22,CY-0x29) @0x87438/0x87448');
  assert.ok(!out.some((o) => o.w === 92), 'out-of-game: no bar @0x873e4 beq 0x87754');
  assert.ok(out.some((o) => o.kind === 'percent' && o.x === 13 && o.y === 150),
    'out-of-game percent (CX-0x6b,CY-0x32)/20 @0x87754..0x8779c');
  // Shared constants identical in both contexts (native: same words @0x8752c
  // /0x87558, @0x87660/0x87664, @0x87688/0x8768c, @0x876b8, @0x87724/0x87728):
  for (const ops of [out, ing]) {
    // PIN MOVED (was: o.x === 54 && o.y === 149): the baked (54,149) matched
    // no decode — native plate is child 0x15 @0x878b4 at (CX-0x6c @0x878cc,
    // CY-0x51 @0x878d4) = (12,119) at the native halves, both contexts.
    // Move back means: plate 42 px right and 30 px down of the native.
    assert.ok(ops.some((o) => o.kind === 'gbm' && o.child === 0x15 && o.x === 12 && o.y === 119),
      'plate (CX-0x6c,CY-0x51) both');
    assert.ok(ops.some((o) => o.y === 182 && o.w === 34), 'grid row 0 at CY-0x12 both');
    assert.ok(ops.some((o) => o.x === 14 && o.y === 268 && o.w === 212), 'panel both');
    assert.ok(ops.some((o) => o.x === 14 && o.y === 288 && o.h === 2), 'divider both');
    assert.ok(ops.some((o) => o.x === 120 && o.y === 273), 'detail title y CY+0x49 both');
    assert.ok(ops.some((o) => o.x === 23 && o.y === 296), 'dsc (CX-0x61,CY+0x60) both');
    assert.ok(ops.some((o) => o.kind === 'scrollbar' && o.x === 188 && o.y === 189), 'scrollbar both');
  }
  assert.equal(W('mission.render_beq').word, '0xa000001', 'fixture agrees: beq, not mov #6');
});

/* ============ 8. HUD leaves: mission + minimap ============================== */

test('HUD leaves: 15002 -> 0x37 mission, 15003 -> 0x39 minimap (KeyProc arms)', () => {
  assert.equal(ROP3_HUD_ACT_TO_KEY[15002], 0x37);
  assert.equal(ROP3_HUD_ACT_TO_KEY[15003], 0x39);
  assert.equal(branchTarget(0x510f4), 0x87998, 'MissionMenu_OnMsgOpen(1) @0x510f4 (mov r0,#1 @0x510f0)');
  assert.equal(branchTarget(0x51148), 0x86e04, 'MiniMap_OnMsgOpen(1) @0x51148 (mov r0,#1 @0x51144)');
  assert.match(ROP3_HUD_KEY_SEMANTICS[0x37].native, /@0x510f4/);
  assert.match(ROP3_HUD_KEY_SEMANTICS[0x39].native, /@0x51148/);
});

test('minimap leaf: every ROP3_MINIMAP value equals the native word (all match)', () => {
  const M = ROP3_MINIMAP;
  assert.equal(u32(0x86c20), 0xe3530011, 'render gate paper==0x11 @0x86c20');
  assert.equal(u32(0x86c04), 0xe3730001, 'cmn r3,#1 (_iMiniMapIdx==-1 -> OFF) @0x86c04');
  assert.equal(u32(0x8699c) & 0xfff, 0x6e, 'floor x CX-0x6e @0x8699c');
  assert.equal(u32(0x869a8) & 0xfff, 0x4e, 'floor y CY-0x4e @0x869a8');
  assert.deepEqual([M.mapFloor.x, M.mapFloor.y], [10, 122], '= CX-0x6e/CY-0x4e (record _cMiniFloorImg @0xbf250, anchor 9 @0x869a4)');
  assert.equal(u32(0x869e8) & 0xfff, 0x54, 'room title x CX-0x54 @0x869e8');
  assert.equal(u32(0x869ec) & 0xfff, 0x46, 'room title y CY-0x46 @0x869ec');
  assert.deepEqual([M.roomTitle.x, M.roomTitle.y], [36, 130]);
  assert.equal(u32(0x86bac), 0x003b352c, 'literal #3b352c @0x86bac');
  assert.equal(u32(0x86a1c) & 0xfff, 0x12, 'here sprite y CY+0x12 @0x86a1c');
  // [rop3-parity-minimap] CY + 0x12 = 200 + 18 = 218 (the old pin said 212 — an arithmetic slip; Unicorn-run drawMinimap agrees)
  assert.deepEqual([M.hereSprite.x, M.hereSprite.y, M.hereSprite.flags], [120, 218, 0x12],
    'record _cSprMiniMap @0xbf258+8, action _iMnMapMotIdx @0xbf2cc (GOT+0xac4)');
  assert.equal(u32(0x86a5c) & 0xfff, 0x6d, 'panel x CX-0x6d @0x86a5c');
  assert.equal(u32(0x86a60) & 0xfff, 0x5b, 'panel y CY+0x5b @0x86a60');
  assert.equal(u32(0x86a64) & 0xff, 0xd7, 'panel w 215 @0x86a64');
  assert.equal(u32(0x86a3c), mov(0xc, 0x27), 'panel h 39 @0x86a3c');
  assert.deepEqual([M.goalPanel.bg.x, M.goalPanel.bg.y, M.goalPanel.bg.w, M.goalPanel.bg.h], [11, 291, 215, 39]);
  assert.deepEqual([M.goalPanel.divider.x, M.goalPanel.divider.y, M.goalPanel.divider.w, M.goalPanel.divider.h], [11, 311, 215, 2]);
  assert.equal(u32(0x86a84) & 0xff, 0x6f, 'divider y CY+0x6f @0x86a84');
  assert.equal(u32(0x86aac), mov(1, 0xf), 'close child 0xf @0x86aac');
  assert.equal(u32(0x86aa0) & 0xff, 0x4e, 'close x CX+0x4e @0x86aa0');
  assert.deepEqual([M.close.x, M.close.y], [198, 279]);
  assert.equal(M.close.record, 'i/MGR_GUI', 'the close icon is _cGUIImage (ldr r1,=0x5a4 @0x86a9c), not _cGMImage');
  assert.equal(u32(0x86af0) & 0xff, 0x5f, 'goal title y CY+0x5f @0x86af0');
  assert.equal(u32(0x86b30) & 0xff, 0x74, 'goal dsc y CY+0x74 @0x86b30');
  assert.equal(u32(0x86b34) & 0xff, 0xd1, 'goal dsc w 209 @0x86b34');
  assert.deepEqual([M.goalPanel.title.x, M.goalPanel.title.y], [120, 295]);
  assert.deepEqual([M.goalPanel.dsc.x, M.goalPanel.dsc.y, M.goalPanel.dsc.w], [120, 316, 209]);
  // Goal -1 = chrome + two 8x2 dashes @0x86b4c..0x86b90 (CX-4, CY+0x65 / CY+0x79):
  assert.deepEqual([M.paperMot, M.paperSettle], [0x0f, 0x11]);
  assert.equal(u32(0x86b60) & 0xff, 4, 'dash x CX-4 @0x86b60');
  assert.equal(u32(0x86b64) & 0xff, 0x65, 'dash y1 CY+0x65 @0x86b64');
  assert.equal(u32(0x86b80) & 0xff, 0x79, 'dash y2 CY+0x79 @0x86b80');
  assert.equal(u32(0x86b68) & 0xff, 8, 'dash w 8 @0x86b68');
  // OFF popup: setPopupMsg(3, 2, 0x50) @0x86f18..0x86f24 (t/T_GAME 2):
  assert.equal(u32(0x86f18), mov(0, 3));
  assert.equal(u32(0x86f1c), mov(1, 2));
  assert.equal(branchTarget(0x86f24), 0x7750c, 'bl MenuFrame_setPopupMsg @0x86f24');
  // Visited/current: opening stamps setMiniMapSwitch(idx) and awards
  // setMissionSwitch(15,1) when all floors are on (@0x86efc gate idx<=42,
  // @0x86f70..0x86f78); current marker = here sprite action @0xbf2cc.
  assert.equal(u32(0x86efc), 0xe350002a, 'cmp r0,#0x2a @0x86efc (roomIdx <= 42)');
  assert.equal(branchTarget(0x86f78), 0x4eda4, 'bl setMissionSwitch @0x86f78');
  assert.equal(u32(0x86f70), mov(0, 0xf), 'mov r0,#0xf @0x86f70 (mission switch 15)');
  assert.equal(M.missionAward, 15);
  // Touch (checkTouchPoint @0x86604): ON -> only act 15000 closes (-16),
  // everything else merely re-arms the touch point; OFF -> whole-screen -5.
  assert.equal(u32(0x86648) & 0xff, 0x18, '15000 arm @0x86648');
  assert.equal(u32(0x866b0), 0xe3e0000f, 'mvn r0,#0xf @0x866b0');
  assert.equal(u32(0x866a4), 0xe3e00004, 'mvn r0,#4 @0x866a4 (OFF dismiss = -5)');
  assert.equal(miniMapTapOutcome(15000, {}).key, -16);
  assert.equal(miniMapTapOutcome(15007, {}).kind, 'touchpoint-init-only');
  assert.equal(miniMapTapOutcome(-1, { popup: true }).key, -5);
  // Leaf page (errata §8): T_D_IG page 0xc, in-game only (stuSetPage(0xc)
  // @0x86e60/0x86e6c; the only opener is GameFrame_KeyProc 0x39 @0x51144):
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MiniMap.inGame.pages({}), [0xc]);
  assert.throws(() => ROP3_LEAF_PAGE_TABLE.MiniMap.outGame.pages({}), /GameFrame_KeyProc/);
  // Mission leaf: T_D_IG 0xa in-game / T_D_MM 0xf out-of-game (@0x87a28/0x87aa4
  // mov r0,#0xf/#0xa before b stuSetPage @0x90154); opening recounts the
  // 20-id bank into _iOpenMission (@0x87a54..0x87a8c).
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MissionMenu.inGame.pages({}), [0xa]);
  assert.deepEqual(ROP3_LEAF_PAGE_TABLE.MissionMenu.outGame.pages({}), [0xf]);
  assert.equal(u32(0x87a28), mov(0, 0xf), 'mov r0,#0xf @0x87a28 (out-of-game page)');
  assert.equal(u32(0x87aa4), mov(0, 0xa), 'mov r0,#0xa @0x87aa4 (in-game page)');
  assert.equal(u32(0x87a88), 0xe3560014, 'cmp r6,#0x14 @0x87a8c-4 (20-id recount bound @0x87a88)');
});

/* ============ 9. classifications record ==================================== */

test('classification snapshot (IMMEDIATE / CONSTANT-RAM / DEVICE-DERIVED)', () => {
  const cls = FIX.classifications; // fixture-authored ledger
  assert.equal(cls.PC8, 'applied @0x8cc70 and @0x86fd0 (addls+4 = DEFAULT, verified in tests above)');
  assert.equal(cls.endingsCount, 'IMMEDIATE 0x1e @0x8c734; writer gate 0x1d @0x4f45c');
  assert.equal(cls.charIds, 'IMMEDIATE bound 10 @0x4ca14; table _enAbledCharIdx @0xb2d14 (12 B, u8)');
  assert.equal(cls.missionCount, 'IMMEDIATE 20 @0x87978; recount bound @0x87a88');
  assert.equal(cls.missionShift, 'NONE - render gate @0x8789c cmp #0x11 / @0x878a0 beq; chrome y-values context-identical (bar+label+count in-game vs subtitle+percent out-of-game)');
  assert.equal(cls.percents, 'positions DEVICE-DERIVED (live _lcdG +0x48/+0x4a); denominators IMMEDIATE 30/20/100; numerators CONSTANT-RAM _iEndingCnt 0xbf312 / _iOpenMission 0xbf29c / _iCharCnt 0xbf35e');
  assert.equal(cls.grids, 'origins/pitches DEVICE-DERIVED CX/CY +/- IMMEDIATE offsets; art children + colours IMMEDIATE; switch banks + paper gate CONSTANT-RAM');
});
