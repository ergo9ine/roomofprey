/** Pack-4 hub faithfulness: title menu rows, collection gallery + unlock reader,
 *  CharMenu hub paint, keyword frame — every claim pinned against the NATIVE
 *  words in .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset),
 *  never against the port's own round-trip. READ-ONLY job; defects are pinned
 *  GREEN (documenting the wrong behaviour) with a "fix means" line.
 *
 *  ARM jump tables start at PC+8: every `addls pc,pc,rX,lsl#2` pin below lists
 *  the addls address and asserts base == addls+8 and the +4 fall-through slot
 *  is the DEFAULT (never case 0). PC+8 was applied to: SelectMenu @0xac0c8,
 *  SetNextState @0xcd6b8, CE_GetAttainmentCnt @0xd31f4, CE_TabInit @0xd4238,
 *  CharMenu::onReleasedComponent @0x507f4, KW_TabInit @0xa59dc,
 *  KW_GetKeyListMaxCount @0xa4644.
 *
 *  Classifications (fixture `classifications`): IMMEDIATE = code word;
 *  CONSTANT-RAM = save/game-data bank ([gd+0x100], gd+0x10b, gd+0x1848,
 *  gd+0x1938+i, [this+0x7c]); DEVICE-DERIVED = display halves (W/2, H/2) read
 *  live from the draw context (@0xac440, @0x50b3c, @0xd3a6c) — never baked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP4_MENUFRAME_ENTRIES, ROP4_GALLERY_TABS, ROP4_FRAME_CLASSES, createTitleFlow,
  ROP4_TITLE_ROW_TARGETS,
} from '../src/game/rop4/titleflow.js';
import {
  ROP4_ENDING_BANK_BYTES, ROP4_GALLERY_CELLS_PER_PAGE, ROP4_GALLERY_TABS as COLLECTION_TABS,
  getRoP4EndSwitch, roP4EndCellDisplay, setRoP4EndSwitch, ROP4_END_CELL_ART_STATE,
} from '../src/render/rop4/collection.js';
import {
  ROP4_NOTEBOOK_KEYWORD_COUNT, ROP4_NOTEBOOK_KEYWORD_ID_MAX,
  ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT,
} from '../src/render/rop4/notebook.js';
import { CHARMENU_SYSTEM_MENU_ROP4 } from '../src/render/rop4/charactermenu.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-hub-faithful', 'hub.json'), 'utf8'));
const APP = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const FRONTMOUNT = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frontmount.js'), 'utf8');
const u32 = (va) => P4BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16)}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('hub-faithful fixture: every native word matches the binary byte-for-byte', () => {
  for (const [va, word] of Object.entries(FIX.wordTable)) {
    assert.equal(u32(parseInt(va, 16)).toString(16).padStart(8, '0'), word, `word @${va}`);
  }
});

test('PC+8: all seven hub dispatches use addls+8 as table base and addls+4 as DEFAULT', () => {
  for (const spec of [
    { addls: 0xac0c8, base: 0xac0d0, def: 0xac0ec },
    { addls: 0xcd6b8, base: 0xcd6c0, def: 0xcd71c },
    { addls: 0xd31f4, base: 0xd31fc, def: 0xd3448 },
    { addls: 0xd4238, base: 0xd4240, def: 0xd4264 },
    { addls: 0x507f4, base: 0x507fc, def: 0x50854 },
    { addls: 0xa59dc, base: 0xa59e4, def: 0xa5a08 },
    { addls: 0xa4644, base: 0xa464c, def: 0xa4678 },
  ]) {
    assert.equal(u32(spec.addls) >>> 8, 0x908ff1, `addls pc,pc,rX,lsl#2 @${hx(spec.addls)}`);
    assert.equal(spec.base, spec.addls + 8, `base = addls+8 @${hx(spec.addls)} (PC+8 applied)`);
    assert.equal(branchTarget(spec.addls + 4), spec.def, `DEFAULT slot (+4) @${hx(spec.addls + 4)}`);
  }
});

/* ---------- 1. TITLE MENU ROWS (native vs port) ---------- */

test('title menu: MenuFrame::SelectMenu @0xac0b4 is a 7-row table (idx0..6), NOT the 8-row gallery packs 2/3 invented', () => {
  assert.equal(u32(0xac0c4), 0xe3510006, 'cmp r1,#6 @0xac0c4 (rows 0..6)');
  const arms = [0xac0f0, 0xac114, 0xac150, 0xac15c, 0xac190, 0xac1a4, 0xac1b0];
  arms.forEach((t, i) => assert.equal(branchTarget(0xac0d0 + i * 4), t, `row ${i} slot -> @${hx(t)}`));
  assert.deepEqual(FIX.titleMenuRows.rows.map((r) => r.arm), arms.map((a) => hx(a)), 'fixture arms listed');
});

test('title menu: row routing matches the port catalogue at every address (IMMEDIATE)', () => {
  const port = FIX.titleMenuRows.rows;
  assert.equal(port.length, 7);
  port.forEach((row, i) => {
    assert.equal(branchTarget(0xac0d0 + i * 4), parseInt(row.arm, 16), `row ${i} arm`);
    assert.equal(ROP4_MENUFRAME_ENTRIES[i].frame, row.changeFrame[0], `row ${i} verb`);
    assert.equal(ROP4_MENUFRAME_ENTRIES[i].sub, row.changeFrame[1], `row ${i} frame id`);
    // Port adrs cite the native ChangeFrame-body (row1: the gate-pass mov at
    // @0xac144, not the slot @0xac114) — the body is inside the arm, reachable
    // from the slot; verified by the word pins below.
  });
  assert.deepEqual(ROP4_MENUFRAME_ENTRIES.map((e) => e.addr),
    ['0xac0f0', '0xac144', '0xac150', '0xac174', '0xac190', '0xac1a4', '0xac1b0'],
    'port row adrs == native ChangeFrame bodies/bls (row1 gate-pass @0xac144, row3 bl @0xac174)');
  // Native bodies: row0 ChangeFrame(1,10), row2 (2,27 Option), row4 (2,25 Help),
  // row5 (2,24 Contact), row6 (2,23 Community) — operands pinned as words.
  assert.equal(u32(0xac0f0), 0xe3a0100a, 'row0 r1=#10 (GameStart) @0xac0f0');
  assert.equal(u32(0xac144), 0xe3a01004, 'row1 r1=#4 (CharMenu hub) @0xac144');
  assert.equal(u32(0xac150), 0xe3a0101b, 'row2 r1=#0x1b (Option) @0xac150');
  assert.equal(u32(0xac16c), 0xe3a01014, 'row3 r1=#0x14 (BuyCollection) @0xac16c');
  assert.equal(u32(0xac198), 0xe3a01019, 'row4 r1=#0x19 (Help) @0xac198');
  assert.equal(u32(0xac1a4), 0xe3a01018, 'row5 r1=#0x18 (Contact) @0xac1a4');
  assert.equal(u32(0xac1b8), 0xe3a01017, 'row6 r1=#0x17 (Community) @0xac1b8');
  assert.equal(ROP4_FRAME_CLASSES[4].cls, 'CharMenu', 'row1 target is the collection hub frame (2,4)');
});

test('title menu (b) FIXED: save gate is READER-decided — no save pops the @0xac1d0 confirm, the row stays live', () => {
  // row1 body: FS gate @0x8d22c; zero -> SetPopupState(1)+InitPopupState(1) popup @0xac1d0;
  // nonzero -> Common load @0x8d4a4, secondary @0x8d1c4/@0x8e6c4, then ChangeFrame(2,4).
  assert.equal(u32(0xac144), 0xe3a01004, 'gate-pass lands (2,4) @0xac144');
  assert.equal(branchTarget(0xac120), 0x8d22c, 'gate reader bl @0xac120');
  assert.equal(branchTarget(0xac128), 0xac1d0, 'no-save tap branches to the popup body @0xac1d0 (beq @0xac128)');
  assert.equal(u32(0xac1d4), 0xe3a01001, 'mov r1,#1 (popup state 1) @0xac1d4');
  assert.equal(branchTarget(0xac1d8), 0xabd5c, 'SetPopupState(1) @0xac1d8');
  assert.equal(branchTarget(0xac1e4), 0xabd6c, 'InitPopupState(1) @0xac1e4 (mode byte [this,#0x8d]; geometry from LIVE halves @0xabdf4/@0xabe00 — never baked)');
  assert.equal(u32(0xabf08), 0xe3570000, 'confirm gate cmp r7,#0 @0xabf08 (press 0 only)');
  assert.equal(branchTarget(0xabf0c), 0xabf04, 'press != 0 returns @0xabf04 — the popup stays open');
  assert.equal(branchTarget(0xabf28), 0xabd5c, 'confirm closes via SetPopupState(0) @0xabf28 — no ChangeFrame on the arm');
  assert.equal(ROP4_MENUFRAME_ENTRIES[1].gate, 'save-files', 'port names the gate');
  // Port runtime FIXED (2026-09-19 title-menu fix): row 1 is LIVE and the
  // no-save tap answers with the @0xac1d0-equivalent confirm popup (state).
  // The rows are the native MenuFrame's own comp-0 collision rectangles (frames/menu.js: SelectMenu @0xac0b4, the no-CG-data popup
  // @0xac1d0, replayed by menu_row1 / menu_cg_popup in tests/rop4-parity-ui-frames.test.js); the shell only mirrors them
  // (src/ui/rop4/frontmount.js LABELS.MenuFrame: seven rows in native order).
  assert.match(APP, /const frontMount = createFrontMount\(\{/, 'the app mounts the native front-end frames (no DOM row list)');
  assert.match(FRONTMOUNT, /'0\.0': '시작', '0\.1': '컬렉션', '0\.2': '옵션', '0\.3': '상점', '0\.4': '도움말', '0\.5': '게임문의', '0\.6': '커뮤니티'/, 'seven native rows in native order');
  assert.deepEqual([ROP4_TITLE_ROW_TARGETS[1].noSave.textId, ROP4_TITLE_ROW_TARGETS[1].noSave.sfx], [0x96, 0x656],
    'popup carries text id 0x96 (@0xac43c) and the confirm-arm SFX 0x656 (@0xabf4c)');
  // Move BACK means: re-greying 컬렉션 (disabled index === 1 / savePresent
  // hard-false) or deleting menuRowTap/menuPopupPress + the popup paint would
  // return the port to the effect-vs-state relapse the gate reader forbids.
});

test('title menu: rows are BAKED ART, not text ids; popup is the only code paint; touch is comp0+pressIdx (IMMEDIATE + live halves)', () => {
  assert.equal(u32(0xac43c), 0xe3a00096, 'PostRender popup text id #0x96 @0xac43c (rows never painted by code)');
  assert.equal(u32(0xac440), 0xe5947020, 'live draw-ctx W [r4,#0x20] @0xac440 (DEVICE-DERIVED, read live)');
  assert.equal(u32(0xac444), 0xe5946024, 'live draw-ctx H [r4,#0x24] @0xac444');
  // Splash -> menu handoff the port boot() chain claims: SetNextState(6) -> ChangeFrame(1,0) @0xcd844.
  assert.equal(u32(0xcd838), 0xe3a00001, 'mov r0,#1 @0xcd838');
  assert.equal(branchTarget(0xcd844), 0x97bc8, 'splash->MenuFrame tail b ChangeFrame @0x97bc8');
  assert.equal(u32(0xcd85c), 0xe3a01014, 'SetNextState(row1-armed) SetState(0x14=20) body @0xcd85c');
});

test('title menu (a) FIXED: every row dispatches to its catalogue target — 옵션/도움말 no longer land on GameStart', () => {
  // The dispatch is the native MenuFrame::SelectMenu (frames/menu.js, replayed per row by menu_row0..6 of
  // tests/rop4-parity-ui-frames.test.js); the page only hands the ExternalFrame requests (game, hub) to its own screens.
  assert.ok(!/showGameStart|showTitlePlaceholder|menuRowTap\(index/.test(APP), 'the DOM row router is GONE');
  // row 1 (2,4) = CharMenu is the shipped frame object now (frames/charmenu.js, replayed by cm_* of tests/rop4-parity-notebook-frames.test.js): the
  // frame factory table of the front end carries it, so no ExternalFrame request (and no DOM hub screen) is made for frame 4
  assert.ok(!/showCharHub/.test(APP), 'the DOM hub screen is gone from the page');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frontend.js'), 'utf8'), /\.\.\.COLLECT_FACTORIES/, 'row 1 (2,4) creates the CharMenu frame');
  assert.deepEqual(ROP4_TITLE_ROW_TARGETS.map((t) => [t.frame, t.sub]),
    ROP4_MENUFRAME_ENTRIES.map((e) => [e.frame, e.sub]),
    'the dispatch table mirrors the 7-arm catalogue (PC+8 base @0xac0d0)');
  // MOVE FORWARD (options job): row 2 left the placeholder lane — the screen
  // was BUILT (src/render/rop4/options.js paint + src/ui/rop4/options.js
  // taps, mounted at app.js showOptionsScreen). Moving BACK means: row 2
  // regains landing='placeholder' + an absentInPort sentence (screen orphaned
  // again) and these three asserts fail first.
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].landing, 'screen', 'row2 -> the built options screen (native (2,27) @0xac150)');
  assert.equal(ROP4_TITLE_ROW_TARGETS[2].absentInPort, undefined);
  assert.match(ROP4_TITLE_ROW_TARGETS[2].builtIn, /15_OPTION|options/);
  for (const index of [3, 5, 6]) {
    assert.equal(ROP4_TITLE_ROW_TARGETS[index].landing, 'refused', 'excluded rows keep the named live-service refusal');
  }
  // Move BACK means: routing a row-1/2/4 tap back into showGameStart, or
  // inventing a help/hub screen in place of the named placeholder, re-creates
  // the mis-route this fix removed (native: (2,27)@(0xac150), (2,25)@(0xac190),
  // (2,4)@(0xac144) — each its OWN ChangeFrame target).
});

/* ---------- 2. COLLECTION GALLERY + UNLOCK READER ---------- */

test('gallery: the unlock READER is GameData::GetSwitchEnd @0x90458 (2-bit bank gd+0x100) — effect vs state by the reader', () => {
  assert.equal(u32(0x90458), 0xe1a02001, 'GetSwitchEnd: mov r2,r1 @0x90458');
  assert.equal(u32(0x90460), 0xe2801c01, 'bank base add r1,r0,#0x100 @0x90460 (gd+0x100, CONSTANT-RAM)');
  assert.equal(branchTarget(0x90464), 0x8fe70, 'bl Get2BitSwitch @0x8fe70');
  // CE_PageComponentSet reads it per cell (@0xd2f20, second @0xd2f90), CE_GetAttainmentCnt per row.
  assert.equal(u32(0xd2f20), 0xebfef54c, 'gallery cell reader bl GetSwitchEnd @0xd2f20');
  assert.equal(u32(0xd323c), 0xebfef485, 'filter-loop reader bl GetSwitchEnd @0xd323c');
  assert.ok(FIX.gallery.unlockReader.includes('gd+0x100'), 'fixture: bank gd+0x100');
});

test('gallery: port model reads the SAME bits (collection.js == native GetSwitchEnd arithmetic)', () => {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  bank[0] = 0b11_10_01_00; // ids 0..3 = 3,2,1,0 (MSB-first 2-bit, @0x8fe70)
  assert.equal(getRoP4EndSwitch(bank, 0), 3);
  assert.equal(getRoP4EndSwitch(bank, 1), 2);
  assert.equal(getRoP4EndSwitch(bank, 2), 1);
  assert.equal(getRoP4EndSwitch(bank, 3), 0);
  assert.throws(() => getRoP4EndSwitch(bank, 40), /guard @0x92f84/, 'id <= 39 guard @0x92f84');
  assert.equal(ROP4_ENDING_BANK_BYTES, 11, '11-byte record @0x8e2c4');
});

test('gallery: 12 cells/page comps 0x11..0x1c, unlocked-only filtered list, sprite states 1/0/4 by switch value', () => {
  assert.equal(u32(0xd2ee8), 0xe3a0500c, 'page pitch mov #0xc @0xd2ee8 (IMMEDIATE)');
  assert.equal(u32(0xd2ef4), 0xe0050590, 'mul page*12 @0xd2ef4');
  assert.equal(u32(0xd315c), 0xe354001d, 'cell hide loop cmp #0x1d @0xd315c (comps 0x11..0x1c)');
  assert.equal(ROP4_GALLERY_CELLS_PER_PAGE, 12, 'port model: 12/page');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_CELLS_PER_PAGE, 12, 'keyword shares the 12-cell page');
  // switch 1 -> comp state 1 (@0xd2fa0 cmp #1 path), 2 -> state 0 (@0xd2f28 cmp #2 -> @0xd3038),
  // 0/3 -> state 4 (@0xd2f40 with r2=#4 prepared @0xd2f34).
  assert.equal(u32(0xd3674), 0xe3a03064, 'pct scale #100 @0xd3674');
  assert.equal(u32(0xd3678), 0xe1600380, 'smulbb unlocked*100 @0xd3678');
  assert.equal(u32(0xd3684), 0xe3a030d8, 'bar scale #0xd8 @0xd3684');
  assert.equal(u32(0xd3a18), 0xe3a0e02f, "'/' separator @0xd3a18 (count text n/m)", ' ');
  assert.equal(u32(0xd3a6c), 0xe5986024, 'live draw H [r8,#0x24] @0xd3a6c (count text y is DEVICE-DERIVED)');
  assert.equal(u32(0xd3a74), 0xe5988020, 'live draw W [r8,#0x20] @0xd3a74');
});

test('gallery: tab buttons 9..12 -> filter modes 3/0/1/2 with SFX 198..201; nav comps 4/5/7 jump SIBLING frames; back is TopState', () => {
  assert.equal(u32(0xd4228), 0xe2411009, 'CE_TabInit sub r1,#9 @0xd4228');
  assert.equal(u32(0xd4234), 0xe3510003, 'cmp #3 @0xd4234 (4 tab buttons)');
  const tabArms = { 9: [0xd4314, 3, 0xd4320], 10: [0xd42fc, 0, 0xd4308], 11: [0xd42e4, 1, 0xd42f0], 12: [0xd4250, 2, 0xd4258] };
  for (const [btn, [body, tab, sfxVa]] of Object.entries(tabArms)) {
    assert.equal(branchTarget(0xd4240 + (Number(btn) - 9) * 4), body, `button ${btn} arm`);
    assert.equal(u32(body), (0xe3a01000 | tab) >>> 0, `button ${btn} SetTabIndex(${tab}) @${hx(body)}`);
    assert.equal(u32(sfxVa) >>> 8, 0xe3a000, `button ${btn} mov r0,#imm @${hx(sfxVa)}`);
    assert.equal(u32(sfxVa) & 0xff, 0xc6 + (Number(btn) - 9), `button ${btn} SFX id 198..201 @${hx(sfxVa)}`);
  }
  assert.equal(branchTarget(0xd31fc), 0xd3398, 'mode0 filter arm @0xd3398');
  assert.equal(u32(0xd33c0), 0xe3530000, 'mode0 keeps cat==0 @0xd33c0');
  assert.equal(u32(0xd3480), 0xe3530001, 'mode1 keeps cat==1 @0xd3480');
  assert.equal(u32(0xd3308), 0xe2433002, 'mode2 keeps cat-2<=1 @0xd3308');
  assert.equal(COLLECTION_TABS[0].total, 32, 'tab0 = 32 deaths (cat0)');
  assert.equal(COLLECTION_TABS[1].total, 4, 'tab1 = 4 clears');
  assert.equal(COLLECTION_TABS[2].total, 4, 'tab2 = cat{2,3}');
  assert.equal(COLLECTION_TABS[3].total, 40, 'tab3 = all 40');
  // sibling nav from the gallery: comp4 -> ChangeFrame(5,4), comp5 -> (5,7), comp7 -> (5,9); cell tap -> (2,6); back comp 0x1d -> verb 4.
  assert.equal(u32(0xd4584), 0xe3a01004, 'comp4 -> sub 4 (ProfileBase) @0xd4584');
  assert.equal(u32(0xd4594), 0xe3a01007, 'comp5 -> sub 7 (Keyword) @0xd4594');
  assert.equal(u32(0xd45a4), 0xe3a01009, 'comp7 -> sub 9 (Mission) @0xd45a4');
  assert.equal(u32(0xd4900), 0xe3a01006, 'cell tap -> (2,6) CollectDetail @0xd4900');
  assert.equal(u32(0xd4544), 0xe3a00004, 'back comp 0x1d -> verb 4 TopState @0xd4544');
});

test('gallery FIXED: cell tap writes the SEEN 2 through the model (SetSwitchEnd(id,2) @0xd4c8c) and the 1/0/4 art map is ported', () => {
  assert.equal(u32(0xd48f4), 0xe3500401, 'tap gate: GetSwitchEnd==1 only @0xd48f4');
  assert.equal(u32(0xd4c8c), 0xebfef8ba, 'bl SetSwitchEnd(gd,id,2) @0xd4c8c');
  // The seen-transition exists: setRoP4EndSwitch mirrors Set2BitSwitch @0x8fe70
  // under the id guard @0x92f84, and the gallery controller fires it on the
  // value-1 arm exactly like @0xd48f4 -> @0xd4c8c.
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 5, 1);
  assert.equal(getRoP4EndSwitch(bank, 5), 1, 'value 1 lands MSB-first like the native writer');
  setRoP4EndSwitch(bank, 5, 2);
  assert.equal(getRoP4EndSwitch(bank, 5), 2, 'seen-transition: 1 -> 2 (@0xd4c8c)');
  assert.throws(() => setRoP4EndSwitch(bank, 40, 2), /guard @0x92f84/, 'id <= 39 writer guard @0x92f84');
  assert.throws(() => setRoP4EndSwitch(bank, 0, 4), /outside 2-bit/, '2-bit domain (Set2BitSwitch @0x8fe70)');
  // The 1/0/4 cell-art map (CE_PageComponentSet @0xd2eb0): value decides state,
  // nothing else — membership iff != 0 (@0xd3244) rides along.
  assert.deepEqual({ ...ROP4_END_CELL_ART_STATE }, { 0: 4, 1: 1, 2: 0, 3: 4 });
  assert.equal(roP4EndCellDisplay(bank, 0).state, 4, 'unlocked-absent value 0 -> state 4 (@0xd2f40, r2=#4 @0xd2f34)');
  setRoP4EndSwitch(bank, 0, 1);
  assert.equal(roP4EndCellDisplay(bank, 0).state, 1, 'value 1 -> state 1 (cmp #1 @0xd2f9c)');
  assert.equal(roP4EndCellDisplay(bank, 5).state, 0, 'value 2 -> state 0 (cmp @0xd2f28 -> @0xd3038)');
  assert.equal(roP4EndCellDisplay(bank, 5).member, true, 'membership iff != 0 (tst #0xff @0xd3244)');
  assert.equal(roP4EndCellDisplay(bank, 0).display, 'new');
  assert.equal(roP4EndCellDisplay(bank, 5).display, 'seen');
  // Move BACK means: deleting setRoP4EndSwitch/roP4EndCellDisplay (or making
  // the controller stop writing) returns the port to the read-only bank —
  // cells never flip to seen and the art map is unserved again.
});

test('gallery FIXED: titleflow.js ROP4_GALLERY_TABS is the CE_TabInit contract — invented tabs and cell titles are GONE', () => {
  // The old tabs cited @0xd3398/@0xd3458/@0xd32e0/@0xd3448 (INSIDE the filter
  // routine CE_GetAttainmentCnt @0xd31bc..@0xd3600) as tab handlers and named
  // the modes profiles/keywords/endings/missions. Those addresses stay what
  // they are — category-filter arms (pinned above); the tab contract is now
  // CE_TabInit @0xd4228, and no titleflow tab field points inside the filter.
  const inFilterFn = (a) => parseInt(a, 16) >= 0xd31bc && parseInt(a, 16) < 0xd3600;
  assert.ok(ROP4_GALLERY_TABS.every((t) => !t.caseAddr && !('role' in t) && !inFilterFn(t.body)),
    'no tab cites a filter-arm address and no invented role survives (bodies @0xd4314/@0xd42fc/@0xd42e4/@0xd4250 sit after @0xd4238)');
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => [t.button, t.tab, t.sfx]),
    [[9, 3, 0xc6], [10, 0, 0xc7], [11, 1, 0xc8], [12, 2, 0xc9]],
    'button 9..12 -> CE_TabInit modes 3/0/1/2 with SFX 198..201 (@0xd4228 table @0xd4240)');
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => t.id), ['tep_all', 'e01', 'e02', 'e03'],
    'tab ids are the served episode comps (profiles/keywords/missions are SIBLING frames (5,4/5,7/5,9) reached at @0xd4588/@0xd4598/@0xd45a8)');
  // The gallery transition: (5,8) sibling, 12 cells, NO titles.
  const flow = createTitleFlow({ content: { endings: Array.from({ length: 40 }, (_, id) => ({ id, title: `E${id}` })) }, saves: {} });
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(1, { savePresent: true });
  const rec = flow.openGallery(2); // mode 2 = cat{2,3} special
  assert.equal(rec.verb, 5, 'gallery opens as sibling-replace (5,8) — matches native tab-frame handoff');
  assert.equal(rec.cells, 12, '12 cells matches @0xd2ee8');
  assert.equal(rec.tab, 'e03');
  assert.equal(rec.button, 12);
  assert.equal(rec.sfx, 201);
  assert.equal(rec.labels, undefined, 'FIXED: no per-cell title labels — native paints sprites only (@0xd2eb0) and pages the FILTERED UNLOCKED list');
  // Move BACK means: restoring role/caseAddr tab rows (or rec.labels) re-creates
  // the pack-2 relapse the audit named: filter arms are not tabs, and endings
  // slice(0,12) is not the [this,#0x80] list.
  // the title menu is the ported native MenuFrame now (src/ui/rop4/frames/menu.js, replayed against the shipped code by tests/rop4-parity-ui-frames.test.js)
  assert.match(APP, /createFrontMount\(\{/, 'the title menu survives the mounts (native frames; the gallery mounts on the hub comp 6, not on a title row)');
});

test('gallery present/absent verdict: model + PAINT + TOUCH + APP MOUNT PRESENT (the reported DIFF landed)', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'gallery.js')),
    'paint module present (12-cell page, tabs 9..12, nav, back, live-half count, achievement bar)');
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'ui', 'rop4', 'gallery.js')),
    'touch module present (CE_TabInit filters + SetSwitchEnd(id,2) seen-write + CollectDetail (2,6) STATE)');
  const importers = ['src/app.js', 'src/game/rop4/boot.js', 'src/game/rop4/state4.js']
    .filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes('buildRoP4CollectionModel'));
  // FIXED (host integration round): the reported DIFF in
  // .analysis/rop4/spec-content/gallery-mount.md §5 is APPLIED in app.js —
  // rop4GalleryOpen builds the model over the live peeked-run endings lane
  // and the hub's comp 6 (@0x508d8 ChangeFrame(5,8)) opens the gallery, with
  // canvas taps routed through ctl.tap while rop4Phase === 'gallery'.
  // boot.js/state4.js stay OUT (the gallery is a host screen, not a VM lane).
  // (the mount was the DOM / canvas gallery of app.js; the screen is the shipped ColEnd frame now - frames/colend.js, replayed by
  // tests/rop4-parity-notebook-colend.test.js - created by the front end's frame factory table, so no page code imports the old model)
  assert.deepEqual(importers, [], 'no page code mounts the old model any more: the hub comp 6 creates the ColEnd frame');
  assert.match(fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop4', 'frontend.js'), 'utf8'), /\.\.\.B_FACTORIES/, 'ColEnd (frame 8) is a frame of the front end');
  // Move BACK means: deleting the mount lines in app.js (startRoP4's gallery
  // block + the hub comp-6 landing) re-orphans the model again — a screen
  // the READER feeds but nothing paints.
});

/* ---------- 3. CHARMENU HUB PAINT ---------- */

test('char hub: native CharMenu (2,4) dispatch @0x507cc routes comp5/6/7 to the SIBLING collection frames', () => {
  assert.equal(u32(0x507ec), 0xe2413005, 'sub r3,r1,#5 @0x507ec');
  assert.equal(u32(0x507f0), 0xe3530012, 'cmp r3,#0x12 @0x507f0 (comps 5..23)');
  assert.equal(branchTarget(0x507fc), 0x508a0, 'comp5 arm @0x508a0');
  assert.equal(u32(0x508a0), 0xe3a00005, 'comp5 verb 5 (sibling) @0x508a0');
  assert.equal(u32(0x508a4), 0xe3a01007, 'comp5 -> Keyword (5,7) @0x508a4');
  assert.equal(u32(0x508d4), 0xe3a01008, 'comp6 -> ColEnd gallery (5,8) @0x508d4');
  assert.equal(u32(0x508e0), 0xe3a01009, 'comp7 -> Mission (5,9) @0x508e0');
  assert.equal(u32(0x508f0), 0xe5938090, 'detail loads gd [r3,#0x90] @0x508f0');
  assert.equal(branchTarget(0x50904), 0x908f0, 'comp9/12 reader bl GetCountEnableProfile @0x908f0 (READER decides profile-vs-popup)');
  assert.equal(u32(0x4fd10), 0xe3a01005, 'gate-pass -> (2,5) ProfileBase @0x4fd10');
  assert.equal(u32(0x4fd68), 0xe3a01011, 'comp8 -> (2,0x11=17) CostumePage @0x4fd68');
  assert.equal(u32(0x50b2c), 0xe3a01048, 'portrait pitch #0x48 @0x50b2c (IMMEDIATE)');
  assert.equal(u32(0x502a0), 0xe3a02048, 'costume slot pitch #0x48 @0x502a0');
  assert.equal(u32(0x50564), 0xe3550009, '9 slot comps 0xe..0x16 @0x50564');
  assert.equal(u32(0x50b3c), 0xe595e020, 'live draw W [r5,#0x20] @0x50b3c (portrait centring DEVICE-DERIVED)');
});

test('char hub FIXED: the hub readers live in src/render/rop4/charhub.js + src/ui/rop4/charhub.js (gd+0x1848 + @0x507cc named)', () => {
  assert.equal(u32(0x50218), 0xe3a02d61, 'mov r2,#0x1840 @0x50218');
  assert.equal(u32(0x5021c), 0xe2822008, '+8 -> #0x1848 char-slot bank @0x5021c (CONSTANT-RAM)');
  assert.equal(branchTarget(0x50ce4), 0x9027c, 'Init bl GetCountEnableChar(gd,1) @0x9027c');
  assert.equal(u32(0x5024c), 0xe2800e85, 'name text base #0x850 @0x5024c');
  assert.equal(u32(0x50250), 0xe280000a, 'name id = 0x85A + charCode @0x50250 (catalog text id, CONSTANT)');
  const srcs = ['src/render/rop4', 'src/ui/rop4', 'src/game/rop4'].flatMap((d) => {
    const abs = path.join(ROOT, d);
    if (!fs.existsSync(abs)) return [];
    return fs.readdirSync(abs).filter((f) => f.endsWith('.js')).map((f) => [f, fs.readFileSync(path.join(abs, f), 'utf8')]);
  });
  const hubReaders = srcs.filter(([, s]) => /0x1848|0x507cc/.test(s) || /GetCountEnableChar\(gd, ?1\)/.test(s));
  // inventory4.js joined the cite set when the inventory-verbs work started naming the SAME gd+0x1848 char-slot bank and
  // GetCountEnableChar (a census pin, not a hub surface — the hub stays the only (2,4) reader pair). The second citing file, the legacy
  // verb controller src/ui/rop4/inventory.js, was removed with the legacy inventory frame: the native Inventory frame
  // (src/ui/rop4/frames/inventory.js, a subdirectory this scan does not read) reaches the bank through the GameData seam
  // (host.game.countEnableChar / charListAt, replayed by tests/rop4-parity-inventory.test.js).
  // collect4.js joined the cite set: the CharMenu frame (frames/charmenu.js) reads the same bank through its GameData seam (GetCountEnableChar @0x9027c)
  assert.deepEqual(hubReaders.map(([f]) => f).sort(), ['charhub.js', 'charhub.js', 'collect4.js', 'inventory4.js'],
    'FIXED (2026-09-19 charhub build): the hub routine is now port-owned — src/render/rop4/charhub.js (paint plan) + src/ui/rop4/charhub.js (state/touch) name gd+0x1848/@0x507cc/GetCountEnableChar; titleflow still only pushes (2,4)');
  // FIXED (system-menu build): CHARMENU_CLOSE_ROP4 was retired when comp 12
  // stopped dismissing and started ENTERING state 4 (@0x972bc -> @0x97458 ->
  // SetGFState(4) @0x97488). The pin's point stands: charactermenu.js is the
  // in-game submenu (@0x975e0) — a DIFFERENT surface from the hub, untouched.
  // Move BACK means: restoring the close object re-pins the dismiss-to-play
  // bug (Save/Option/Help/Title unreachable in play).
  assert.equal(CHARMENU_SYSTEM_MENU_ROP4.selectAddr, 0x972bc, 'charactermenu.js stays the in-game submenu (@0x975e0) — a DIFFERENT surface, untouched');
  // The port mirror of the @0x507cc table (slot-for-slot binary proof in
  // tests/rop4-charhub-touch.test.js) plus the fail-closed art discipline
  // (unstaged df2138..2146 + unknown locked art named in
  // tests/rop4-charhub-paint.test.js).
  assert.ok(hubReaders.filter(([f]) => f === 'charhub.js').every(([, s]) => /CreateFrame\(sub\) frame 4|CharMenu/.test(s)),
    'both charhub modules declare the hub frame identity');
  // The two late citers (the inventory-verbs work) name the SAME gd+0x1848
  // bank through GetCountEnableChar mode 0 (not the hub's mode 1) — readers,
  // not a second hub surface; pinning their citation here keeps the census
  // honest. Move BACK means: their gd+0x1848 mentions disappearing with the
  // inventory-verbs revert.
  assert.ok(hubReaders.filter(([f]) => f !== 'charhub.js').every(([, s]) => /0x1848|GetCountEnableChar/.test(s)),
    'the extra citers name the gd+0x1848 bank (GetCountEnableChar readers, not a second hub surface)');
  // Move BACK means: deleting src/render/rop4/charhub.js + src/ui/rop4/charhub.js
  // (or blanking their gd+0x1848/@0x507cc references) returns the hub to ABSENT —
  // row 1 lands back on the named placeholder, the census row goes UNCOMPARED
  // with tests [], and the seven-item UNCOMPARED list regrows charmenu-hub-paint.
});

/* ---------- 4. KEYWORD FRAME (12 pages of cells) ---------- */

test('keyword frame: 12 cells/page + tab buttons 9..12 -> banks 3/0/1/2 with SFX 0xc2..0xc5; per-tab maxima are CONSTANT-RAM', () => {
  assert.equal(u32(0xa59c8), 0xe2413009, 'KW_TabInit sub #9 @0xa59c8');
  assert.equal(branchTarget(0xa59e4), 0xa5b04, 'button9 arm @0xa5b04');
  assert.equal(u32(0xa5b04), 0xe3a01003, 'button9 -> tab 3 @0xa5b04');
  assert.equal(u32(0xa5b10), 0xe3a000c2, 'SFX #0xc2 @0xa5b10');
  assert.equal(u32(0xa5af8), 0xe3a000c3, 'button10 SFX #0xc3');
  assert.equal(u32(0xa5ae0), 0xe3a000c4, 'button11 SFX #0xc4');
  assert.equal(u32(0xa59fc), 0xe3a000c5, 'button12 SFX #0xc5');
  assert.equal(u32(0xa53d0), 0xe354001d, 'cell loop cmp #0x1d @0xa53d0 (comps 0x11..0x1c)');
  assert.equal(u32(0xa5404), 0xe3a0400c, 'page pitch #0xc @0xa5404');
  assert.equal(u32(0xa4850), 0xe2413010, 'press dispatch sub #0x10 @0xa4850 (comps 0x10..0x1d)');
  assert.equal(u32(0xa4860), 0xe353000d, 'cmp #0xd @0xa4860 (14 comps)');
  assert.equal(u32(0xa4640), 0xe3510003, 'KW_GetKeyListMaxCount cmp #3 @0xa4640');
  assert.equal(branchTarget(0xa464c), 0xa46bc, 'tab0 arm @0xa46bc');
  assert.equal(u32(0xa46c4), 0xe2822038, 'tab0 maxima halfword [gd+0x1938] @0xa46c4 (CONSTANT-RAM, set by Set_Keyword)');
  assert.equal(u32(0xa540c), 0xe0070794, 'mul page*12 @0xa540c');
});

test('keyword frame: unlock reader is GetSwitchKeyword gd+0x10b (2-bit, id<=199) — notebook.js models exactly this', () => {
  assert.equal(u32(0x90478), 0xe2801f42, 'add r1,r0,#0x108 @0x90478');
  assert.equal(u32(0x90480), 0xe2811003, '+3 -> bank gd+0x10b @0x90480 (CONSTANT-RAM)');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_COUNT, 200, '200 ids');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_ID_MAX, 199, 'writer guard id<=199 @0x90494');
  assert.equal(ROP4_NOTEBOOK_KEYWORD_PAGE_COUNT, 17, '200/12 = 17 host pages (16 full + 8-tail; native pages per-tab via [gd+0x1938+i], so 17 is the all-ids bound, never a baked page table)');
});
