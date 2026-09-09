/** Pack-2 in-game menu leaves, options and quit rows vs the guest binary.
 *
 * READ-ONLY job: no src/ edits, no browser. Every native value carries its
 * address; every ARM jump table is decoded with PC+8 applied (the addls+4
 * fall-through slot is the DEFAULT, never case 0).
 *
 * Value classes: IMMEDIATE = ARM immediate baked in code (safe to pin);
 * CONSTANT-RAM = .data table (safe to pin, read via the data-segment map);
 * DEVICE-DERIVED = LCD/runtime values (classified, never baked beyond labels).
 *
 * Address map subtlety (new finding): TEXT lives in ELF seg1 (VA == file
 * offset) but .data/.bss live in seg2 (file off 0x8ac48 = VA 0x8bc48), so a
 * .data VA reads at file offset VA-0x1000. The census "VA == file offset"
 * note holds for TEXT only.
 *
 * What is NEW here vs the sibling suites (which are read as models, not
 * edited): tests/rop2-menu-leaves.test.js pins leaf geometry against
 * spec-port cites but never reads one guest word; tests/rop2-options.test.js
 * and tests/rop2-secondary-geometry.test.js pin the options/sys/quit policy
 * the same way. THIS file reads the guest words (render + both leaf
 * dispatches + grid/row immediates + .data tables + quit entries) and
 *  compares the LIVE in-game path (src/ui/rop2/menu.js tab model +
 *  src/app.js intent handling). FIXED assertions pin the port's CORRECTED
 *  values GREEN with a "move back means" line (D1 membership landed with
 *  the leaf renumber; D2/D3/D4/D5 landed earlier); fixes are diffs in
 *  .analysis/rop2/menu-leaves-faithful.md, never src/ edits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import {
  ROP2_MENU_GEOMETRY as G,
  ROP2_MENU_LCD,
  ROP2_TAB_KEYS,
  ROP2_TAB_COUNT,
  describeRoP2MenuDraw,
  paintRoP2Menu,
  hfWidth,
  hfAnchorX,
} from '../src/render/rop2/menu.js';
import {
  optRowAt,
  slotAt,
  charRowAt,
  createRoP2NativeMenu,
  resolveRoP2MenuAction,
} from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import {
  parseSpriteRecord,
  drawSpriteCell,
  computeCellExtents,
  resolveDrawnCell,
} from '../src/render/rop2/sprite.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32text = (va) => P2BIN.readUInt32LE(va); // TEXT: VA == file offset
const u32data = (va) => P2BIN.readUInt32LE(va - 0x1000); // .data: seg2 delta
const s16data = (va) => P2BIN.readInt16LE(va - 0x1000);
const hex = (v) => `0x${(v >>> 0).toString(16)}`;
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

/* ================= menu render + leaf dispatch (IMMEDIATE) ================= */

test('render: GameMenu_Render @0x49918 draws back+titleIcon+cancel then the leaf element (IMMEDIATE bl targets)', () => {
  assert.equal(hex(u32text(0x49918)), '0xe92d4010', 'push entry @0x49918');
  assert.equal(hex(branchTarget(0x4991c)), '0x47fd4', 'bl -> GameMenu_drawBack @0x47fd4');
  assert.equal(hex(branchTarget(0x49920)), '0x47a9c', 'bl -> GameMenu_drawTitleIcon @0x47a9c');
  assert.equal(hex(branchTarget(0x49924)), '0x4738c', 'bl -> GameMenu_drawCancel @0x4738c');
  assert.equal(hex(branchTarget(0x49928)), '0x5bf60', 'bl -> MenuFrame element dispatch @0x5bf60');
});

test('dispatch: GameMenu_select @0x47438 (PC+8 applied; +4 slot is DEFAULT)', () => {
  assert.equal(hex(u32text(0x47438)), '0xe2800001', 'add r0,r0,#1 @0x47438 (index = elem[0]+1)');
  assert.equal(hex(u32text(0x47440)), '0xe3500006', 'cmp r0,#6 @0x47440 (elem -1..5)');
  assert.equal(hex(u32text(0x47444)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x47444 (base 0x4744c = PC+8)');
  assert.equal(hex(u32text(0x47448)), '0xea000009', 'fall-through @0x47448 (+4 slot is DEFAULT)');
  assert.equal(hex(branchTarget(0x47448)), '0x47474', 'DEFAULT -> @0x47474 (pop {r4,pc}: return, no leaf)');
  assert.equal(hex(u32text(0x47474)), '0xe8bd8010', 'pop {r4,pc} @0x47474 (out-of-range returns)');
  assert.equal(hex(branchTarget(0x4744c)), '0x47478', 'case elem -1 -> @0x47478 (pop; b SetElementFunc = overview)');
  assert.equal(hex(branchTarget(0x4747c)), '0x45ce4', 'b -> GameMenu_SetElementFunc @0x45ce4');
});

test('dispatch: GameMenu_select 7 arms resolve to the six leaves + overview (IMMEDIATE)', () => {
  // Table entries branch; each case body falls through to a tail call.
  assert.equal(hex(branchTarget(0x4744c)), '0x47478', 'case elem -1 -> overview (SetElementFunc)');
  assert.equal(hex(branchTarget(0x47488)), '0x58b4c', 'elem 0 tail -> ItemMenu_OnMsgOpen @0x58b4c');
  assert.equal(hex(branchTarget(0x47494)), '0x2fe8c', 'elem 1 bl -> CharMenu_init @0x2fe8c');
  assert.equal(hex(branchTarget(0x474a0)), '0x2fabc', 'elem 1 tail -> CharMenu_OnMsgOpen @0x2fabc');
  assert.equal(hex(branchTarget(0x474ac)), '0x5ae68', 'elem 2 tail -> KeywordMenu_OnMsgOpen @0x5ae68');
  assert.equal(hex(branchTarget(0x474b8)), '0x46fd0', 'elem 3 tail -> MiniMap_OnMsgOpen @0x46fd0');
  assert.equal(hex(branchTarget(0x474c8)), '0x46d60', 'elem 4 tail -> OptMenu_OnMsgOpen @0x46d60 (mov r0,#1; mov r1,#0 = in-game)');
  assert.equal(hex(branchTarget(0x47470)), '0x46204', 'elem 5 tail -> SysMenu_OnMsgOpen @0x46204');
  // Case bodies set the (1)/(1,0) args the port cites:
  assert.equal(hex(u32text(0x47480)), '0xe3a00001', 'elem 0 body mov r0,#1 @0x47480');
  assert.equal(hex(u32text(0x474bc)), '0xe3a00001', 'elem 4 body mov r0,#1 @0x474bc');
  assert.equal(hex(u32text(0x474c0)), '0xe3a01000', 'elem 4 body mov r1,#0 @0x474c0');
});

test('dispatch: SysMenu_select @0x49990 is a 4-arm PC+8 table (resume/save/help/quit)', () => {
  assert.equal(hex(u32text(0x4999c)), '0xe3500003', 'cmp r0,#3 @0x4999c (rows 0..3)');
  assert.equal(hex(u32text(0x499a0)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x499a0 (base 0x499a8 = PC+8)');
  assert.equal(hex(u32text(0x499a4)), '0xea00000a', 'fall-through @0x499a4 (+4 slot is DEFAULT/return)');
  for (const a of [0x499a8, 0x499ac, 0x499b0, 0x499b4]) {
    const t = branchTarget(a);
    assert.ok(t >= 0x499b8 && t <= 0x499ec, `${hex(a)} arm lands inside SysMenu_select (got ${hex(t)})`);
  }
});

/* ================= leaf geometry words (IMMEDIATE) ================= */

test('item leaf words: setMenu(2,6,12) + grid origin/pitch/cell (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x58864)), '0xe3a01002', 'mov r1,#2 @0x58864 (rows 2, ItemMenu_init @0x58850)');
  assert.equal(hex(u32text(0x58868)), '0xe3a02006', 'mov r2,#6 @0x58868 (cols 6)');
  assert.equal(hex(u32text(0x5886c)), '0xe3a0300c', 'mov r3,#0xc @0x5886c (total 12, one fixed page)');
  assert.equal(hex(u32text(0x58478)), '0xe2436043', 'sub r6,r3,#0x43 @0x58478 (x0 = 120-67 = 53)');
  assert.equal(hex(u32text(0x5841c)), '0xe2422047', 'sub r2,r2,#0x47 @0x5841c (y0 = 200-71 = 129)');
  assert.equal(hex(u32text(0x584c4)), '0xe2866018', 'add r6,r6,#0x18 @0x584c4 (pitch 24)');
  assert.equal(hex(u32text(0x584ec)), '0xe3a03015', 'mov r3,#0x15 @0x584ec (cell 21)');
});

test('char leaf words: y0/step/widths + 9-per-page (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x2f89c)), '0xe2433032', 'sub r3,r3,#0x32 @0x2f89c (y0 = 200-50 = 150)');
  assert.equal(hex(u32text(0x2f9ec)), '0xe2888013', 'add r8,r8,#0x13 @0x2f9ec (step 19)');
  assert.equal(hex(u32text(0x2f938)), '0xe3a0208d', 'mov r2,#0x8d @0x2f938 (unselected w 141)');
  assert.equal(hex(u32text(0x2fa18)), '0xe3a0209a', 'mov r2,#0x9a @0x2fa18 (selected w 154)');
  assert.equal(hex(u32text(0x2fee0)), '0xe3a01009', 'mov r1,#9 @0x2fee0 (CharMenu_init setPage 9)');
});

test('sys rows words: y0 + selected/unselected touch widths (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x49c28)), '0xe246601e', 'sub r6,r6,#0x1e @0x49c28 (y0 = 200-30 = 170)');
  assert.equal(hex(u32text(0x49b4c)), '0x3a0304d', 'moveq r3,#0x4d @0x49b4c (selected x = 120-77 = 43)');
  assert.equal(hex(u32text(0x49b50)), '0x13a03046', 'movne r3,#0x46 @0x49b50 (unselected x = 120-70 = 50)');
  assert.equal(hex(u32text(0x49b60)), '0x3a0c09a', 'moveq ip,#0x9a @0x49b60 (selected w 154)');
  assert.equal(hex(u32text(0x49b64)), '0x13a0c08c', 'movne ip,#0x8c @0x49b64 (unselected w 140)');
});

test('opt rows words: y0 + 8 rows (IMMEDIATE)', () => {
  assert.equal(hex(u32text(0x491d4)), '0xe2466042', 'sub r6,r6,#0x42 @0x491d4 (y0 = 200-66 = 134)');
  assert.equal(hex(u32text(0x46d90)), '0xe3a01008', 'mov r1,#8 @0x46d90 (OptMenu_OnMsgOpen rows 8)');
});

test('quit entries: QuitGame_OnMsgOpen @0x45bd8 + checkTouchPoint @0x45dd0 (IMMEDIATE entries)', () => {
  assert.equal(hex(u32text(0x45bd8)), '0xe59fc05c', 'ldr entry @0x45bd8 (QuitGame_OnMsgOpen)');
  assert.equal(hex(u32text(0x45dd0)), '0xe92d4ff0', 'push entry @0x45dd0 (QuitGame_checkTouchPoint)');
});

/* ================= .data tables (CONSTANT-RAM, seg2-mapped) ================= */

test('.data map: TEXT reads at VA, .data reads at VA-0x1000 (CONSTANT-RAM guard)', () => {
  // _iOptionMaxSel @0x8d324: the raw VA read is NOT the table (pins the seg2 map).
  assert.notEqual(P2BIN.readUInt32LE(0x8d324), 6, 'raw VA read is code bytes, not the table');
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => u32data(0x8d324 + i * 4)),
    [6, 2, 2, 5, 2, 2, 2, 0],
    '_iOptionMaxSel @0x8d324 (file off 0x8c324) = [6,2,2,5,2,2,2,0]',
  );
});

test('options tables: maxSel + speed fps (CONSTANT-RAM)', () => {
  assert.deepEqual(
    Array.from(P2BIN.subarray(0x8d488 - 0x1000, 0x8d488 - 0x1000 + 5)),
    [7, 10, 13, 16, 19],
    '_iOptionSpeed_Set1 @0x8d488',
  );
});

test('minimap tables: floor bounds (CONSTANT-RAM)', () => {
  assert.deepEqual(
    Array.from(P2BIN.subarray(0x8d474 - 0x1000, 0x8d474 - 0x1000 + 5)),
    [6, 13, 20, 29, 36],
    '_iMapIdx bounds @0x8d474',
  );
  assert.equal(s16data(0x8d344), 11, 'rectX[0] @0x8d344');
});

/* ================= LCD metrics (DEVICE-DERIVED: classify only) ================= */

test('LCD metrics are DEVICE-DERIVED (240x400 centres, DM_Initialize @0x37de8)', () => {
  assert.deepEqual({ ...ROP2_MENU_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
});

/* ================= DEFECTS (port pinned GREEN-wrong; fix means ...) ================= */

test('FIXED D1: the live in-game tab set is the six native leaves; the overview rides outside (elem4 = 8-row OptMenu)', () => {
  // NATIVE (above): GameMenu_select cases elem -1 (overview root via
  // SetElementFunc @0x45ce4) + elem 0..5 (item/char/keyword/map/OPT-8/
  // SYS-4), and GameMenu_OnMsgOpen @0x49ff4 writes elem[1]=6 (mov r3,#6
  // @0x4a03c, strb r3,[r4,#1] @0x4a040) in EVERY path — 6 leaves, never 7
  // tabs. The port used to read the table off the +4 default slot and park
  // an overview tab at 0, landing every strip tap one leaf left.
  assert.deepEqual([...ROP2_TAB_KEYS], ['item', 'char', 'keyword', 'map', 'opt', 'sys'],
    'FIXED: leaf tabs are the native elem 0..5 (secondary.js ROP2_LEAF_TABS agrees); the overview is menu.overview (OnMsgOpen(-1)), not an entry; move back to the overview-at-0 keys = strip taps land one leaf left');
  assert.equal(ROP2_TAB_COUNT, 6, 'FIXED: 6 LEAVES (elem[1]=6 @0x4a040 in every OnMsgOpen path); move back = the count pin lies about the native word');
  const tab4 = describeRoP2MenuDraw({ open: true, tab: 4, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(tab4.tabKey, 'opt', 'FIXED: native elem 4 is OptMenu_OnMsgOpen(1,0) @0x46d60 (mov r0,#1; mov r1,#0 = in-game)');
  const labels = tab4.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(labels.length, 14, 'FIXED: 8 T_SYS row labels + 6 value widgets (row 3 is the level bar, row 7 widget-less); move back = the leaf is not the 8-row OptMenu');
  assert.deepEqual(labels.slice(0, 2).map((r) => [r.x, r.y]), [[86, 138], [149, 138]], 'FIXED: label x 86 (sub r8,#0x22 @0x49140), value x 149 (add #0x1d @0x4915c), rowY+4 on the y 134+20r ladder (sub #0x42 @0x491d4 / add #0x14 @0x49354)');
  assert.ok(tab4.draws.some((d) => d.kind === 'opt-row' && d.y === 134 && d.w === 154), 'FIXED: selected pill 154 wide at y0 134 (mov #0x9a @0x4939c)');
  assert.ok(tab4.draws.filter((d) => d.kind === 'rect').length >= 7, 'FIXED: row-3 5-segment level bar (OptMenu_drawLevel @0x46b5c)');
  assert.ok(tab4.draws.some((d) => d.kind === 'opt-arrow' && d.child === 23), 'FIXED: CMENU 23/24 arrows on the selected row (never row 7)');
  const tab5 = describeRoP2MenuDraw({ open: true, tab: 5, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(tab5.tabKey, 'sys', 'FIXED: native elem 5 is SysMenu_OnMsgOpen @0x46204');
  assert.deepEqual(tab5.draws.filter((d) => d.kind === 'opt-label').map((r) => r.text),
    ['게임복귀', '저장하기', '도움말', '게임종료'],
    'FIXED: sys rows carry T_GM[14..17] (mov r8,#0xe @0x49c3c); move back = sys content under the opt key');
  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content, {});
  assert.equal(ov.tabKey, 'main', 'FIXED: the root paints the strip (OnMsgOpen(-1) -> SetElementFunc @0x45ce4; elem[0]=0 @0x4a080); move back to overview-as-tab-0 = the item leaf never paints');
  assert.ok(ov.draws.some((d) => d.kind === 'strip'), 'root strip paints on the overview only');
  // Owner behaviour: MENU opens the root, OK installs the cursor leaf,
  // cursor-row taps on the opt leaf cycle through keyLR.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open();
  assert.equal(m.snapshot().overview, true, 'MENU key opens the root (both native callers pass -1: mvn r0,#0 @0x3d45c/@0x45048)');
  assert.deepEqual(m.confirm(), { type: 'enter-tab', tab: 0 }, 'OK on the root tails GameMenu_select(elem[0]) @0x49fbc (fresh opens hold 0 -> item)');
  m.open(4);
  m.state.sel = 1;
  assert.deepEqual(m.touch(100, 158).intent, { type: 'opt-cycle', row: 1, direction: 'right' }, 'cursor-row tap fires key -4 (OptMenu_checkTouchPoint @0x474cc -> @0x47638 mvn r0,#3)');
  m.state.sel = 0;
  assert.equal(m.touch(100, 158).verdict, 'opt-move', 'non-cursor-row tap only moves (@0x4761c strbne)');
});

test('FIXED D2: live sys rows sit at native y0 170 (was 166)', () => {
  assert.equal(G.optRows.y0, 170, 'FIXED: sub r6,r6,#0x1e @0x49c28 (200-30); move back to 166 = 4px-high rows, bottom-edge taps hit the row below');
  assert.equal(G.optRows.step, 20, 'step 20 matches');
  assert.equal(G.optRows.h, 16, 'h 16 matches');
});

test('FIXED D3: live sys touch uses the selected/unselected width switch', () => {
  // NATIVE: selected row x 43 w 154; unselected x 50 w 140 (0x49b4c..0x49b64).
  assert.equal(optRowAt(43, 170, 4), 0, 'FIXED: selected-row0 left edge (moveq #0x4d @0x49b4c)');
  assert.equal(optRowAt(50, 190, 4), 1, 'FIXED: unselected-row1 left edge (movne #0x46 @0x49b50)');
  assert.equal(optRowAt(54, 170, 4), 0, 'x=54 hits either way');
  assert.equal(optRowAt(43, 190, 4), -1, 'the wide pill is per-row: x43 misses unselected row1');
  assert.equal(optRowAt(197, 170, 4, 0), 0, 'selected right edge inclusive (43+154)');
  assert.equal(optRowAt(198, 170, 4, 0), -1, 'past the selected edge');
  // The live owner passes its cursor (sysMenuRowAt parity):
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.state.sel = 1;
  assert.equal(m.touch(43, 210).verdict, 'consume', 'row 2 is unselected under cursor 1: native x43 misses it');
  m.state.sel = 2;
  const hit = m.touch(43, 210);
  assert.equal(hit.verdict, 'opt-row', 'selected row2 hits at native x43');
  assert.equal(hit.row, 2, 'row index follows the cursor-switched box');
});

test('FIXED D4: help opens the HelpMenu surface, quit asks 예-아니오 then loadWhat 5, save runs the two-phase popup', () => {
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'help' }),
    { op: 'facade', facade: 'help' },
    'FIXED: SysMenu row2 opens the HelpMenu surface (menu-owned state.help); move back to resume = help silently closes');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'quit' }),
    { op: 'facade', facade: 'quit' },
    'FIXED: SysMenu row3 opens the QuitGame confirm (default 아니오, menu-owned quitV); move back to quit+close = the dead-end toast');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'quit-answer', answer: 'yes' }),
    { op: 'facade', facade: 'quitToMenu', loadWhat: 5 },
    'FIXED: 예 raises loadWhat 5 @0x46354 through the title handoff');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'quit-answer', answer: 'no' }),
    { op: 'sync' },
    '아니오 returns to sys');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'opt-row', row: 'save' }),
    { op: 'facade', facade: 'saveProfile' },
    'save keeps its facade; the host runs the 저장중 popup first (advanceSave frames)');
  assert.deepEqual(resolveRoP2MenuAction({ type: 'save-ack' }),
    { op: 'sync' },
    'the 저장완료 popup acknowledges shut');
  // Owner behaviour: quit opens default-아니오, toggles, answers.
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.state.sel = 3;
  assert.deepEqual(m.confirm(), { type: 'opt-row', row: 'quit' });
  assert.deepEqual(m.snapshot().quitConfirm, { v: 0 }, 'QuitGame_OnMsgOpen @0x45bd8 clears _isQuitGame (default 아니오)');
  m.move('right');
  assert.equal(m.snapshot().quitConfirm.v, 1, 'toggle -4/-3 is max(0,1-v) @0x462bc');
  assert.deepEqual(m.confirm(), { type: 'quit-answer', answer: 'yes' });
  // Save runs the two-phase 저장중 popup through the owner driver.
  const s = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  s.open(5);
  s.state.sel = 1;
  assert.deepEqual(s.confirm(), { type: 'opt-row', row: 'save' });
  assert.equal(s.snapshot().saveStep, 3, 'select opens 저장중 (step 3, save NOT yet run)');
  assert.deepEqual(s.advanceSave(), { step: 2, effect: null, popup: null }, 'one frame stands with the popup, nothing written');
  const done = s.advanceSave();
  assert.equal(done.step, 1, 'then the done popup stands');
  assert.equal(done.effect, 'save', 'the codec runs on the second tick (ProcessSave @0x46514)');
  assert.equal(done.popup.id, 15, '저장완료 = T_SYS[15]');
  // Help opens on row 2 and switches sections on tap.
  const h = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  h.open(5);
  h.state.sel = 2;
  assert.deepEqual(h.confirm(), { type: 'opt-row', row: 'help' });
  assert.deepEqual(h.snapshot().help, { section: 0, page: 0 }, 'HelpMenu_OnMsgOpen(1) @0x46168');
  assert.equal(h.touch(74 + 12 * 3 + 4, 187).verdict, 'help-tab', 'section tabs switch immediately (no confirm tap @0x45fc4)');
  assert.equal(h.snapshot().help.section, 3, 'tab zone (74+12i,180,9,14) selects section 3');
  // The live quit/save paths in src/app.js:
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('quitToMenu'), 'quit answers route to the quitToMenu handoff');
  assert.ok(app.includes("rop2MenuLoadWhat = '5'"), '예 raises loadWhat 5 (LoadFrame_setLoadWhat(5) @0x46354)');
  assert.ok(!app.includes('메인메뉴로 돌아가지 않습니다'), 'the dead-end quit toast is gone');
  assert.ok(app.includes('advanceSave'), 'save runs the two-phase popup first (ProcessSave frames)');
});

test('FIXED D5 (part): options load/apply at boot + title-side 8-row OptMenu paint/cycle (in-game elem4 slot named, not built)', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.equal(app.includes('describeRoP2OptMenuDraw'), true, 'FIXED: the title-side OptMenu paints the 8-row plan (y 134+20r, T_SYS labels, level bar, arrows 23/24)');
  assert.equal(app.includes('openRoP2TitleOptions'), true, 'FIXED: title row 1 opens OptMenu(1,0) (ROP2_TITLE_SECONDARY_TARGETS[1]); the in-game elem4 leaf is built too (D1)');
  assert.equal(/cycleOption\s*\(/.test(app), true, 'FIXED: keyLR outcomes wire through cycleOption into options RAM + readers');
  assert.equal(app.includes('applyRoP2OptionIntents'), true, 'FIXED: sob->setValue replays rows 0..6 on every boot (ReadFile @0x4691c loop); move back = changed options never take effect');
  // Effect vs. state is decided by the READER: only row 1 (bgm) has a port
  // reader; rows 0/2/3/4/5/6 persist but their effects are named-unsourced.
  assert.ok(app.includes("intent.type === 'bgmEnabled'"), 'row 1 dispatches to its sourced reader (audio.setBgmEnabled)');
});

test('touch resolution: arithmetic cells with inclusive gaps; cancel beats the grid (native order)', () => {
  // Item grid ProcessTouchTable(53,129,24,24,21x21): x=76 is 1px past cell0 (53+21=74) in the gap.
  assert.equal(slotAt(53 + 10, 129 + 10), 0, 'cell 0 centre hits');
  assert.equal(slotAt(76, 139), -1, 'inter-cell gap is dead (inclusive 21px extents, not the 24 pitch)');
  assert.equal(slotAt(53 + 24 * 5 + 10, 129 + 24 + 10), 11, 'last cell centre hits slot 11 (no paging)');
  // Char rows: selected row uses the wide pill (43/154), others (50/141).
  assert.equal(charRowAt(43, 150, 9, 0), 0, 'selected row wide left edge');
  assert.equal(charRowAt(43, 169, 9, 0), -1, 'unselected row starts at x=50');
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(1);
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'cancel band (0,391,240,9) wins over any leaf zone');
});

/* ============ 2026-09-19 full-inspection re-decode (sweep-menu-leaves) ===== */

test('strip words (IMMEDIATE): icons 43+27i child 1+i/7+i, current mark ONE row above the icon at CY-8; the leaf pill has NO mark (drawUpSel selects by child)', () => {
  assert.equal(hex(u32text(0x47bc8)), '0xe24b704d', 'sub r7,fp,#0x4d @0x47bc8: overview icon x0 = CX-0x4d = 43 (step +0x1b @0x47ce0)');
  assert.equal(hex(u32text(0x47d0c)), '0x3a08007', 'moveq r8,#7 @0x47d0c: SELECTED icon child 7+i (1+i unselected @0x47d10)');
  assert.equal(hex(u32text(0x47d80)), '0xe2422002', 'sub r2,r2,#2 @0x47d80: mark x = iconX-2');
  assert.equal(hex(u32text(0x47d90)), '0xe2433008', 'sub r3,r3,#8 @0x47d90: mark y = CY-8 = 192 — ONE row above the icon (CY-7 = 193), NOT iconY-8');
  assert.equal(hex(u32text(0x47e58)), '0xe246604b', 'sub r6,r6,#0x4b @0x47e58: leaf icon x0 = CX-0x4b = 45');
  assert.equal(hex(u32text(0x47f64)), '0x3a07007', 'moveq r7,#7 @0x47f64: leaf pill selects by CHILD alone — drawUpSel 0x47de0..0x47fb8 never blits the child-4 mark');
  assert.equal(hex(u32text(0x47e2c)), '0xe3e02002', 'mvn r2,#2 @0x47e2c: pill y = -3 (partly off-screen)');
  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 2, sel: 0 }, { inventory: [] }, content);
  const mark = ov.draws.find((d) => d.kind === 'tab-mark');
  assert.equal(mark.bank, 'CMENU', 'current-tab mark uses CMENU bank — GameMenu_drawTitleIcon 0x47bd0 loads _cCMImage');
  assert.deepEqual([mark.x, mark.y], [97 - 2, ROP2_MENU_LCD.CY - 8], 'port: mark at (iconX-2, CY-8) = 95/192 — move back = the old 185 (iconY-8) float');
  for (let tab = 0; tab < 6; tab += 1) {
    const leaf = describeRoP2MenuDraw({ open: true, tab, sel: 0 }, { inventory: [] }, content, { rosterIds: [0, 1] });
    assert.ok(!leaf.draws.some((d) => d.kind === 'up-tab-mark'), `leaf ${tab}: no pill mark op (the copied strip mark was invented at y=-7)`);
    assert.ok(leaf.draws.some((d) => d.kind === 'up-pill' && d.x === 40 && d.y === -3 && d.w === 160 && d.h === 24 && d.rgb === '#000000'), 'leaf pill rect (40,-3,160,24) is black (#000000) per GameMenu_drawUpSel 0x47e28/0x47e4c');
  }
});

test('quit band words (IMMEDIATE): pill centres CX-0x2f / CX+0x2f (=73/167, NOT 91/149), label y CY+0x36, and DRAWN rects == touch zones', () => {
  assert.equal(hex(u32text(0x4849c)), '0xe240002f', 'sub r0,r0,#0x2f @0x4849c: YES centre CX-47 = 73');
  assert.equal(hex(u32text(0x484d8)), '0xe280002f', 'add r0,r0,#0x2f @0x484d8: NO centre CX+47 = 167');
  assert.equal(hex(u32text(0x484a0)), '0xe2811033', 'add r1,r1,#0x33 @0x484a0: pill y = CY+51 = 251');
  assert.equal(hex(u32text(0x48540)), '0xe2899036', 'add sb,sb,#0x36 @0x48540: label y = CY+54 = 254');
  assert.equal(hex(u32text(0x45e30)), '0xe2452050', 'sub r2,r5,#0x50 @0x45e30: YES touch tx = CX-80 = 40');
  assert.equal(hex(u32text(0x45e8c)), '0xe285500e', 'add r5,r5,#0xe @0x45e8c: NO touch tx = 134');
  assert.equal(hex(u32text(0x484bc)), '0xe3a02042', 'mov r2,#0x42 @0x484bc: w 66 — 40+66 = 106 = 73+33 and 134+66 = 200 = 167+33: the zones ARE the drawn rects (anchor 0x11 centres x, keeps y)');
  assert.equal(hex(u32text(0x485d4)), '0x5c6050', 'unselected label colour 0x5c6050 @0x485d4 (selected mvn white @0x4851c)');
});

test('sys label words (IMMEDIATE): centred T_GM 14..17 at rowY+4 (not +2) in 0x4c4c4c / white', () => {
  assert.equal(hex(u32text(0x49c3c)), '0xe3a0800e', 'mov r8,#0xe @0x49c3c: first label id T_GM[14]');
  assert.equal(hex(u32text(0x49ca8)), '0xe2822004', 'add r2,r2,#4 @0x49ca8: label y = rowY+4 — the same dy the OptMenu rows use (0x49264), NOT the char leaf +2');
  assert.equal(hex(u32text(0x49dc0)), '0x4c4c4c', 'unselected label colour literal @0x49dc0 (ldr fp @0x49c50) — not the ItemPop 0x6e6e6e');
  assert.equal(hex(u32text(0x49c28)), '0xe246601e', 'sub r6,r6,#0x1e @0x49c28: y0 = CY-30 = 170');
  const ops = describeRoP2MenuDraw({ open: true, tab: 5, sel: 1 }, { inventory: [] }, content);
  const labels = ops.draws.filter((d) => d.kind === 'opt-label');
  assert.equal(labels.length, 4);
  assert.deepEqual(labels.map((d) => [d.x, d.y]), [[120, 174], [120, 194], [120, 214], [120, 234]], 'labels at (CX, rowY+4) on the 170+20r ladder');
  assert.equal(labels[1].color, '#ffffff', 'selected white');
  assert.equal(labels[0].color, '#4c4c4c', 'move back = #6e6e6e (the ItemPop colour) returns on unselected sys rows');
});

test('ItemPop action band words: frame (0, 257, 240, 22) style 2, ONE row of four 29px COLUMNS at x = elem.x + 29i (the old port stacked them vertically down the dsc box)', () => {
  assert.equal(hex(u32text(0x574ec)), '0xe3a03016', 'mov r3,#0x16 @0x574ec: frame height 22');
  assert.equal(hex(u32text(0x577f0)), '0xe2411075', 'sub r1,r1,#0x75 @0x577f0: frame inner width 117 = 4x29-1... the band, not a tall popup');
  assert.equal(hex(u32text(0x577fc)), '0xe242208f', 'sub r2,r2,#0x8f @0x577fc: frame y = H-0x8f = 257');
  assert.equal(hex(u32text(0x57664)), '0xe3a0301a', 'mov r3,#0x1a @0x57664: cursor 26 wide (h 16 @0x57634)');
  assert.equal(hex(u32text(0x5768c)), '0x6e6e6e', 'unselected label colour literal @0x5768c');
  assert.equal(hex(u32text(0x57690)), '0x2f2f2f', 'disabled-transfer colour literal @0x57690');
  const c2 = { itemById: new Map([[5, { id: 5, name: '망치', dsc: 'x', iconIdx: 9 }]]), textBanks: content.textBanks };
  const ops = describeRoP2MenuDraw({ open: true, tab: 0, sel: 0, popupOpen: true, popupSel: 1 }, { inventory: [5] }, c2);
  const labels = ops.draws.filter((d) => d.kind === 'popup-label');
  assert.deepEqual(labels.map((d) => [d.x, d.y]), [[63, 263], [92, 263], [121, 263], [150, 263]],
    'four columns, constant y — x moves by the 117/4 = 29 pitch (0x57554 add r8,r6,sb; HF x @0x575a0)');
  const cur = ops.draws.find((d) => d.kind === 'popup-cursor');
  assert.deepEqual([cur.x, cur.y, cur.w, cur.h], [92 - 2, 260, 26, 16], 'cursor (elem.x-2 + 29i, elem.y+3) @0x5762c..0x57670');
});

test('help tab zone words (IMMEDIATE): (CX-0x2e)+12i, CY-0x14, 9x14; glyphs CMENU 16 (selected) / 17 (plain) — the LIVE plan now blits them', () => {
  assert.equal(hex(u32text(0x4602c)), '0xe246602e', 'sub r6,r6,#0x2e @0x4602c: x0 = CX-46 = 74');
  assert.equal(hex(u32text(0x46028)), '0xe24aa014', 'sub sl,sl,#0x14 @0x46028: y = CY-20 = 180');
  assert.equal(hex(u32text(0x46050)), '0xe286600c', 'add r6,r6,#0xc @0x46050: 12px ladder, 8 tabs (@0x460ac)');
  assert.equal(hex(u32text(0x46044)), '0xe3a09009', 'mov sb,#9 @0x46044: zone w 9');
  assert.equal(hex(u32text(0x46048)), '0xe3a0b00e', 'mov fp,#0xe @0x46048: zone h 14');
  assert.equal(hex(u32text(0x48708)), '0xe3a01011', 'mov r1,#0x11 @0x48708: plain glyph child 17');
  const ops = describeRoP2MenuDraw({ open: true, tab: 5, sel: 2, help: { section: 5, page: 0 } }, { inventory: [] }, content);
  const tabs = ops.draws.filter((d) => d.kind === 'help-tab');
  assert.equal(tabs.length, 8, 'eight glyph ops (the "section n/8" text stand-in is gone)');
  assert.equal(tabs[5].child, 0x10, 'selected section blits child 16');
  assert.equal(tabs[0].child, 0x11, 'plain sections blit child 17');
});

test('P2-PC-01 words (IMMEDIATE): CharMenu_init(mode) stores the mode and calls getCountEnableChar; GameMenu passes 1, CharSel 0', () => {
  // CharMenu_init @0x2fe8c (r1 == 0 leg): strb mode, then bl getCountEnableChar.
  assert.equal(hex(u32text(0x2febc)), '0xe5c20000', 'strb r0,[r2] @0x2febc (mode stored)');
  assert.equal(hex(branchTarget(0x2fec0)), '0x40a20', 'bl @0x2fec0 -> GameData_getCountEnableChar @0x40a20');
  assert.equal(hex(u32text(0x2fec8)), '0xe20010ff', 'and r1,r0,#0xff @0x2fec8 (element total = the stored count incl. ==2)');
  // GameMenu_select elem 1 @0x4748c: CharMenu_init(1, 0) — mode 1.
  assert.equal(hex(u32text(0x4748c)), '0xe3a00001', 'mov r0,#1 @0x4748c (mode 1)');
  assert.equal(hex(u32text(0x47490)), '0xe3a01000', 'mov r1,#0 @0x47490');
  assert.equal(hex(branchTarget(0x47494)), '0x2fe8c', 'bl @0x47494 -> CharMenu_init @0x2fe8c');
  // CharSelMenu_OnMsgOpen @0x2fef8: CharMenu_init(0, 0) — mode 0.
  assert.equal(hex(u32text(0x2ff04)), '0xe3a00000', 'mov r0,#0 @0x2ff04 (mode 0)');
  assert.equal(hex(u32text(0x2ff08)), '0xe1a01000', 'mov r1,r0 @0x2ff08');
  assert.equal(hex(branchTarget(0x2ff10)), '0x2fe8c', 'bl @0x2ff10 -> CharMenu_init @0x2fe8c');
});

test('P2-PC-01 words (IMMEDIATE): getCountEnableChar @0x40a20 mode dispatch — mode 0 pass-only, mode 1 SwitchChar/ListUp with ==2 stored uncounted', () => {
  // Mode dispatch @0x40aa0: r7 == 0 -> the pass-counting block @0x40b18.
  assert.equal(hex(u32text(0x40aa0)), '0xe3570000', 'cmp r7,#0 @0x40aa0');
  assert.equal(hex(branchTarget(0x40aa4)), '0x40b18', 'beq @0x40aa4 -> mode-0 pass block @0x40b18');
  // Mode-0 block calls ONLY getSwitchPassChar (tst + skip when zero).
  assert.equal(hex(branchTarget(0x40b20)), '0x409f0', 'bl @0x40b20 -> GameData_getSwitchPassChar @0x409f0');
  assert.equal(hex(u32text(0x40b24)), '0xe31000ff', 'tst r0,#0xff @0x40b24');
  // Mode!=0 in-game arm reads getSwitchChar: ==1 counted+stored @0x40ad8,
  // else bne to the shared ==2 tail @0x40a74.
  assert.equal(hex(u32text(0x40ab0)), '0xe3530000', 'cmp r3,#0 @0x40ab0 (_bInGame byte)');
  assert.equal(hex(branchTarget(0x40ab4)), '0x40a54', 'beq @0x40ab4 -> ListUp block @0x40a54 (out of game only)');
  assert.equal(hex(branchTarget(0x40ac0)), '0x3ff28', 'bl @0x40ac0 -> GameData_getSwitchChar @0x3ff28');
  assert.equal(hex(u32text(0x40ad0)), '0xe3500001', 'cmp r0,#1 @0x40ad0');
  assert.equal(hex(branchTarget(0x40ad4)), '0x40a74', 'bne @0x40ad4 -> shared ==2 tail @0x40a74');
  // Shared tail: cmp#2, skip unless ==2, store uncounted (no _countOnChar bump).
  assert.equal(hex(u32text(0x40a74)), '0xe3500002', 'cmp r0,#2 @0x40a74');
  assert.equal(hex(branchTarget(0x40a78)), '0x40a90', 'bne @0x40a78 -> loop (skip)');
  assert.equal(hex(u32text(0x40a88)), '0xe7c24c45', 'strb r4,[r2,r5] @0x40a88 (id stored, count byte untouched)');
  // ListUp block head: bl getSwitchListUpChar, cmp#1/beq to the counted store.
  assert.equal(hex(branchTarget(0x40a5c)), '0x3fef8', 'bl @0x40a5c -> GameData_getSwitchListUpChar @0x3fef8');
  assert.equal(hex(u32text(0x40a6c)), '0xe3500001', 'cmp r0,#1 @0x40a6c');
  assert.equal(hex(branchTarget(0x40a70)), '0x40ad8', 'beq @0x40a70 -> counted store @0x40ad8');
  // The OK key guards on the element total (stored count, ==2 included) and
  // opens CharInfoMenu with the caret id.
  assert.equal(hex(u32text(0x2fc60)), '0xe3520000', 'cmp r2,#0 @0x2fc60 (total > 0)');
  assert.equal(hex(branchTarget(0x2fc74)), '0x2f53c', 'b @0x2fc74 -> CharInfoMenu_OnMsgOpen @0x2f53c');
});

test('P2-PC-01: the live Character leaf totals and maps the mode-1 roster (getCharRoster), not the pass roster', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [1, 2, 3], // mode 0 (CharSel/QuickMenu/item picker)
    getCharRoster: () => [0, 1, 2, 3], // mode 1 (GameMenu Character leaf)
    getContent: () => content,
  });
  m.open(1);
  m.syncExternal({ inGame: true });
  const opened = m.key('OK');
  assert.deepEqual(opened.intent, { type: 'open-char-info', charId: 0 },
    'sel 0 opens the mode-1 id 0 (the pass roster would open 1)');
  // Total comes from the same bank: sel clamps at 3 over 4 rows, not 2.
  const t = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [1, 2, 3],
    getCharRoster: () => [0, 1, 2, 3],
    getContent: () => content,
  });
  t.open(1);
  t.syncExternal({ inGame: true });
  for (let i = 0; i < 3; i += 1) t.move('down');
  assert.equal(t.snapshot().sel, 3, 'the leaf element totals 4 mode-1 rows (pass-only would wrap 2->0)');
});

test('P2-PC-01: the host paints the Character leaf from the mode-1 roster (source)', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /getCharRoster: \(inGame = true\) => rop2\.routeGameMenuCharRoster\(inGame\),/,
    'the menu host serves the mode-1 roster beside the mode-0 getRoster');
  assert.ok((app.match(/rosterIds: rop2\.routeGameMenuCharRoster\(true\)/g) || []).length === 2,
    'both painter extras paint the char leaf from the mode-1 roster (the pass roster stays on CharSel/QuickMenu)');
});

test('S06-05: GameMenu_drawTitleIcon and GameMenu_drawSubMenuTitle pass flags 0x11 with cell extents', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47b04 mov ip, #0x11; 0x47b08 str ip, [sp, #0xc]; 0x47b0c bl SP_drawSprite
  assert.equal(hex(u32text(0x47b04)), '0xe3a0c011', 'mov ip, #0x11 @0x47b04: caller flags 0x11');
  assert.equal(hex(branchTarget(0x47b0c)), '0x71fc4', 'bl SP_drawSprite @0x47b0c');

  // GameMenu_drawSubMenuTitle @0x46e28: 0x46ea0 mov ip, #0x11; 0x46ea4 str ip, [sp, #0xc]; 0x46ea8 bl SP_drawSprite
  assert.equal(hex(u32text(0x46ea0)), '0xe3a0c011', 'mov ip, #0x11 @0x46ea0: caller flags 0x11');
  assert.equal(hex(branchTarget(0x46ea8)), '0x71fc4', 'bl SP_drawSprite @0x46ea8');

  // SP_loadSprite @0x72440 extent formula gives extents { extentX: 28, extentY: 32 } for GM_T action 0 cell 0
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
  const gmtEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T');
  const gmt = parseSpriteRecord(Uint8Array.from(gmtEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  const imgRec = manifest.records.find((r) => r.name === 'i/IMG_GM_T');
  const gmImages = imgRec.imageIds.map((id) => manifest.images.find((img) => img.id === id));
  const containers = [{ children: gmImages }];

  const extents = computeCellExtents(gmt, containers, 0, 0, 0);
  assert.deepEqual(extents, { extentX: 28, extentY: 32 });

  // At (120, 176) with flags 0x11, Y is shifted by extentY >> 1 = 16:
  const frame = drawSpriteCell(gmt, containers, {
    action: 0,
    dir: 0,
    cell: 0,
    x: 120,
    y: 176,
    flags: 0x11,
    extents,
  });
  const anchors = frame.parts.map((p) => [p.x, p.y]);
  assert.deepEqual(anchors, [
    [116, 163],
    [116, 167],
    [116, 171],
    [116, 174],
    [138, 175],
  ]);
});

test('S06-08: overview strip-edge gradient colours match iGraCol table @0x860ec', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47b54 loads iGraCol table at 0x860ec
  // Three little-endian 32-bit RGB words: 0x000e0e0e, 0x0035372c, 0x00585b49
  assert.equal(hex(u32text(0x860ec)), '0xe0e0e', 'iGraCol[0] = #0e0e0e');
  assert.equal(hex(u32text(0x860f0)), '0x35372c', 'iGraCol[1] = #35372c (not #2c3735)');
  assert.equal(hex(u32text(0x860f4)), '0x585b49', 'iGraCol[2] = #585b49 (not #495b58)');

  assert.deepEqual(G.stripEdges.colors, ['#0e0e0e', '#35372c', '#585b49']);

  const ov = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  const edges = ov.draws.filter((d) => d.kind === 'strip-edge');
  assert.equal(edges.length, 6);
  assert.deepEqual(edges.map((e) => [e.y, e.color]), [
    [189, '#0e0e0e'],
    [210, '#0e0e0e'],
    [188, '#35372c'],
    [211, '#35372c'],
    [187, '#585b49'],
    [212, '#585b49'],
  ]);
});

test('S06-11: UP, DOWN, 2, 8 are ignored in notebook overview per GameMenu_KeyPressed @0x49e50', () => {
  // Jump table at 0x49e70: code -1 (UP, slot 15 at 0x49eac) and -2 (DOWN, slot 14 at 0x49ea8)
  // branch to 0x49f8c (return / pop pc). Digit 2 (0x32, slot 66 at 0x49f78) branches to 0x49f8c.
  // Digit 8 (0x38, code 56+16 > 70 at 0x49e64) falls through to 0x49e6c (branch 0x49f8c).
  // Only LEFT (slot 13 at 0x49ea4) and RIGHT (slot 12 at 0x49ea0) branch to 0x49f90.
  assert.equal(hex(branchTarget(0x49eac)), '0x49f8c', 'code -1 (UP) branches to return @0x49f8c');
  assert.equal(hex(branchTarget(0x49ea8)), '0x49f8c', 'code -2 (DOWN) branches to return @0x49f8c');
  assert.equal(hex(branchTarget(0x49f78)), '0x49f8c', "code 0x32 ('2') branches to return @0x49f8c");
  assert.equal(hex(branchTarget(0x49ea4)), '0x49f90', 'code -3 (LEFT) branches to handler @0x49f90');
  assert.equal(hex(branchTarget(0x49ea0)), '0x49f90', 'code -4 (RIGHT) branches to handler @0x49f90');

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().tab, 0);

  // UP and DOWN must be consumed without changing tab:
  assert.equal(m.key('up').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('down').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('2').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('8').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0);

  // LEFT and RIGHT navigate:
  assert.equal(m.key('right').verdict, 'tab-wrap');
  assert.equal(m.snapshot().tab, 1);
  assert.equal(m.key('left').verdict, 'tab-wrap');
  assert.equal(m.snapshot().tab, 0);
});

test('S06-13: LEFT and RIGHT are ignored in System menu per SysMenu_KeyPressed @0x49dc8 and MenuFrame_keyUpDown @0x616e0', () => {
  // SysMenu_KeyPressed @0x49dc8 branches non-1/3 non-OK keys to MenuFrame_keyUpDown:
  // 0x49e24: b #0x616e0
  assert.equal(hex(branchTarget(0x49e24)), '0x616e0', 'SysMenu_KeyPressed non-tab key routes to MenuFrame_keyUpDown @0x616e0');

  // MenuFrame_keyUpDown @0x616e0:
  // 0x616f8: bxne lr (non-2/8 non-down key returns without moving)
  // 0x61710: bxne lr (non-2 key returns without moving)
  // Only -1 (UP), -2 (DOWN), 0x32 ('2'), 0x38 ('8') reach shiftRow.

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  m.selectTab(5); // Enter System leaf
  assert.equal(m.snapshot().installed, 5);
  assert.equal(m.snapshot().sel, 0);

  // LEFT and RIGHT must be consumed without changing row:
  assert.equal(m.key('left').verdict, 'consume');
  assert.equal(m.snapshot().sel, 0);
  assert.equal(m.key('right').verdict, 'consume');
  assert.equal(m.snapshot().sel, 0);

  // Direct move('left') / move('right') must also not shift row:
  assert.equal(m.move('left'), 0);
  assert.equal(m.snapshot().sel, 0);
  assert.equal(m.move('right'), 0);
  assert.equal(m.snapshot().sel, 0);

  // Vertical navigation works:
  assert.equal(m.key('down').verdict, 'move');
  assert.equal(m.snapshot().sel, 1);
  assert.equal(m.key('up').verdict, 'move');
  assert.equal(m.snapshot().sel, 0);

  // Tab navigation via '1'/'3' still works:
  assert.equal(m.key('1').verdict, 'tab-key');
  assert.equal(m.snapshot().tab, 4);
});

test('S06-17: notebook title frame counter advances on each render per GameMenu_drawTitleIcon @0x47b18 and GameMenu_drawSubMenuTitle @0x46eac, not on touch', () => {
  // GameMenu_drawTitleIcon @0x47a9c:
  // 0x47b18: add r0, r0, #1
  // 0x47b20: strb r0, [r6, #0x40]
  assert.equal(u32text(0x47b18), 0xe2800001, 'add r0, r0, #1 in GameMenu_drawTitleIcon');
  assert.equal(u32text(0x47b20), 0xe5c60040, 'strb r0, [r6, #0x40] in GameMenu_drawTitleIcon');

  // GameMenu_drawSubMenuTitle @0x46e28:
  // 0x46eac: add r0, r0, #1
  // 0x46eb0: strb r0, [r4, #0x40]
  assert.equal(u32text(0x46eac), 0xe2800001, 'add r0, r0, #1 in GameMenu_drawSubMenuTitle');
  assert.equal(u32text(0x46eb0), 0xe5c40040, 'strb r0, [r4, #0x40] in GameMenu_drawSubMenuTitle');

  // SP_drawSprite @0x7200c returns resolved cell (mov r0, sl), clamping cell > maxFrame to 0:
  // 0x7200c: mov r0, sl (return resolved cell)
  // 0x7202c: cmp sl, r0, asr #24 (compare cell with maxFrame)
  // 0x72040: movne r2, #0 (clamp out-of-bounds to 0)
  // 0x72058: movne sl, r2 (sl = 0)
  assert.equal(u32text(0x7200c), 0xe1a0000a, 'mov r0, sl in SP_drawSprite returns resolved cell');
  assert.equal(u32text(0x7202c), 0xe15a0c40, 'cmp sl, r0, asr #24 in SP_drawSprite');
  assert.equal(u32text(0x72040), 0x13a02000, 'movne r2, #0 in SP_drawSprite');
  assert.equal(u32text(0x72058), 0x11a0a002, 'movne sl, r2 in SP_drawSprite');

  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0);

  // Touching the menu does NOT advance the animation clock:
  m.touch(120, 200);
  assert.equal(m.snapshot().anim, 0, 'touch must not increment animation cell');
  m.touch(50, 50);
  assert.equal(m.snapshot().anim, 0, 'touch must not increment animation cell');

  // Load the real SPR_GM_T sprite record:
  const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const gmtEntry = sprites.sprites.find((s) => s.name === 's/SPR_GM_T');
  const gmtRec = parseSpriteRecord(Buffer.from(gmtEntry.payloadHex, 'hex'), 's/SPR_GM_T');

  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, fill() {},
    roundRect() {}, putImageData() {}, getImageData: () => ({ data: [] }),
  };
  const assets = { banks: { GMEM: [], CMENU: [] }, sprites: { GM_T: gmtRec }, spriteImages: { GM_T: [] } };

  // Reset tab to 0 before the render cycle:
  m.selectTab(0);

  // Render over two full cycles (32 frames) with an action change at frame 20:
  const renderedCells = [];
  const actions = [];
  for (let i = 0; i < 35; i += 1) {
    if (i === 20) m.selectTab(1); // change action mid-cycle
    const snap = m.snapshot();
    const ops = describeRoP2MenuDraw(snap, { inventory: [] }, content, { rosterIds: [0] });
    const audit = paintRoP2Menu(dummyCtx, ops, assets);
    const resolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
    renderedCells.push(resolvedCell);
    actions.push(audit.title?.action ?? audit.subTitle?.action);
    m.stepAnim(resolvedCell);
  }

  // Exactly two full 0..15 repeating cycles:
  const cycle0 = Array.from({ length: 16 }, (_, i) => i);
  const expected = [...cycle0, ...cycle0, 0, 1, 2];
  assert.deepEqual(renderedCells, expected, 'GM_T plays repeating 0..15 cycles across full cycle boundaries');
  assert.equal(actions[19], 0, 'tab 0 before switch');
  assert.equal(actions[20], 1, 'tab 1 after switch at frame 20 continues seamlessly');
  assert.equal(renderedCells[20], 4, 'cell 4 continues across action boundary');

  // When subtitle is suppressed (e.g. NetMenu active), counter does NOT advance:
  const frozenAnim = m.snapshot().anim;
  const netSnap = { ...m.snapshot(), installed: 4, tab: 4, netmanage: { netState: 4 } };
  const netOps = describeRoP2MenuDraw(netSnap, { inventory: [] }, content, { rosterIds: [0] });
  const netAudit = paintRoP2Menu(dummyCtx, netOps, assets);
  const netResolved = netAudit.title?.cell ?? netAudit.subTitle?.cell;
  assert.equal(netResolved, undefined, 'subtitle suppressed in NetMenu modal');
  if (netResolved !== undefined) m.stepAnim(netResolved);
  assert.equal(m.snapshot().anim, frozenAnim, 'counter does not advance when sprite is not drawn');
});

test('S06-17: menu input repaints between scheduled timer slices reuse cached displayed cell per timerCB @0x68c80 and MainFrame_KeyPressed @0x5b834', async () => {
  // timerCB @0x68c80:
  // 0x68c80: bl MainFrame_Process @0x5bf9c
  // 0x68c84: bl MainFrame_Render @0x5b80c
  assert.equal(u32text(0x68c80), 0xebffccc5, 'bl MainFrame_Process in timerCB');
  assert.equal(u32text(0x68c84), 0xebffcae0, 'bl MainFrame_Render in timerCB');

  // MainFrame_KeyPressed @0x5b834: calls frame keyproc, does NOT call Render:
  assert.equal(u32text(0x5b84c), 0xe593f000, 'ldr pc, [r3] in MainFrame_KeyPressed');

  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });

  let renderNode = null;
  let stepNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'renderRoP2MenuFrame') renderNode = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop2MenuScheduledStep') stepNode = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(renderNode, 'renderRoP2MenuFrame function declaration found');
  assert.ok(stepNode, 'rop2MenuScheduledStep function declaration found');

  const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const gmtEntry = sprites.sprites.find((s) => s.name === 's/SPR_GM_T');
  const gmtRec = parseSpriteRecord(Buffer.from(gmtEntry.payloadHex, 'hex'), 's/SPR_GM_T');

  const hm = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  hm.open();

  let frameCount = 100;
  const rawRop2 = {
    session: {
      snapshot: () => ({ wait: null, queue: [] }),
      get gameFrameCount() { return frameCount; },
    },
    renderRoom: async () => ({}),
    routeGameMenuCharRoster: () => [0],
    content,
    pack2: { manifest: {} },
  };
  const rop2Proxy = new Proxy(rawRop2, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });

  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, fill() {},
    roundRect() {}, putImageData() {}, getImageData: () => ({ data: [] }),
  };
  const assets = { banks: { GMEM: [], CMENU: [] }, sprites: { GM_T: gmtRec }, spriteImages: { GM_T: [] } };

  const drawnCells = [];
  let rop2MenuLastResolvedCell = null;
  const rawSandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math,
    rop2: rop2Proxy,
    rop2Menu: hm,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuSaveFrameToken: -1,
    get rop2MenuLastResolvedCell() { return rop2MenuLastResolvedCell; },
    set rop2MenuLastResolvedCell(v) { rop2MenuLastResolvedCell = v; },
    rop2Host: {
      audio: { handle() {} },
      saves: { saveRun: () => true },
    },
    ensureRoP2MenuArt: async () => assets,
    describeRoP2MenuDraw,
    validateRoP2MenuAssets: () => {},
    paintRoP2Menu: (ctx, ops, art) => {
      const audit = paintRoP2Menu(ctx, ops, art);
      const cell = audit.title?.cell ?? audit.subTitle?.cell;
      drawnCells.push(cell);
      return audit;
    },
    publishRoP2BandAudit() {},
    syncRoP2MenuChrome() {},
    renderer: { ctx: dummyCtx },
    canvas: { dataset: {} },
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 0, w: 240, h: 50 } },
  };

  const proxySandbox = new Proxy(rawSandbox, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });

  const context = vm.createContext(proxySandbox);
  vm.runInContext(appSrc.slice(renderNode.start, renderNode.end), context);
  vm.runInContext(appSrc.slice(stepNode.start, stepNode.end), context);

  // Initial scheduled render at frame 100:
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: true });', context);

  // Key UP input repaint at frame 100:
  hm.key('up');
  await vm.runInContext('renderRoP2MenuFrame();', context);

  // Key DOWN input repaint at frame 100:
  hm.key('down');
  await vm.runInContext('renderRoP2MenuFrame();', context);

  // At the same gameFrameCount = 100, intermediate input repaints must reuse the frame:
  assert.deepEqual(drawnCells, [0, 0, 0], 'intermediate input repaints between timer slices must reuse displayed cell 0');

  // Scheduled slice arrives at frame 101:
  frameCount = 101;
  vm.runInContext('rop2MenuScheduledStep();', context);
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: true });', context);

  // Key UP input repaint at frame 101:
  hm.key('up');
  await vm.runInContext('renderRoP2MenuFrame();', context);

  assert.deepEqual(drawnCells, [0, 0, 0, 1, 1], 'anim cell advances to 1 on scheduled frame boundary and reuses 1 on input');
});

test('S06-21: System Save advances through busy frame on successive game frames per SysMenu_ProcessSave @0x46514 and SysMenu_Render @0x49c04', async () => {
  // SysMenu_ProcessSave @0x46514:
  // 0x4652c: cmp r3, #3 (checks step 3 -> branches to 0x465ac to store 2)
  // 0x46534: cmp r3, #2 (checks step 2 -> branches to 0x46540 to call SaveGame @0x4659c and store 1)
  assert.equal(u32text(0x4652c), 0xe3530003, 'cmp r3, #3 in SysMenu_ProcessSave');
  assert.equal(u32text(0x46534), 0xe3530002, 'cmp r3, #2 in SysMenu_ProcessSave');

  // SysMenu_Render @0x49be0:
  // 0x49c04: bl #0x46514 <SysMenu_ProcessSave>
  assert.equal(u32text(0x49c04), 0xebfff242, 'bl SysMenu_ProcessSave at top of SysMenu_Render');

  // System menu save progression:
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
  });
  m.open(5);
  m.state.sel = 1;
  const res = m.confirm();
  assert.deepEqual(res, { type: 'opt-row', row: 'save' });
  assert.equal(m.snapshot().saveStep, 3, 'initial confirm sets step 3 (pending)');

  // Frame 1 render: step 3 advances to 2 (busy notice, no write)
  const step2 = m.advanceSave();
  assert.equal(step2.step, 2);
  assert.equal(step2.effect, null, 'first render frame has no disk write effect');

  // Frame 2 render: step 2 advances to 1 (done notice, writes run save)
  const step1 = m.advanceSave();
  assert.equal(step1.step, 1);
  assert.equal(step1.effect, 'save', 'second render frame triggers save');

  // Check app.js source:
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const start = app.indexOf("case 'saveProfile':");
  assert.ok(start >= 0);
  const block = app.slice(start, app.indexOf("case '", start + 1));
  assert.ok(!block.includes('await renderRoP2MenuFrame()'), 'saveProfile must not run synchronous consecutive renders');
  assert.ok(app.includes('SysMenu_Render @0x49c04 calls SysMenu_ProcessSave'), 'SysMenu_Render drives SysMenu_ProcessSave on scheduled frames');

  // Host test: Enter key repaint is read-only at step 3; two scheduled slices advance [(3,0),(2,0),(1,1)]
  const ast = parse(app, { ecmaVersion: 'latest', sourceType: 'module' });
  let renderNode = null;
  let stepNode = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'renderRoP2MenuFrame') renderNode = node;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'rop2MenuScheduledStep') stepNode = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  assert.ok(renderNode, 'renderRoP2MenuFrame function declaration found');
  assert.ok(stepNode, 'rop2MenuScheduledStep function declaration found');
  const renderCode = app.slice(renderNode.start, renderNode.end);
  const stepCode = app.slice(stepNode.start, stepNode.end);

  const hm = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getRoster: () => [0], getContent: () => content });
  hm.open(5);
  hm.state.sel = 1; // Save row

  let writes = 0;
  let frameCount = 100;
  let rop2MenuSaveRunner = null;
  const rawRop2 = {
    session: {
      snapshot: () => ({ wait: null, queue: [] }),
      get gameFrameCount() { return frameCount; },
    },
    renderRoom: async () => ({}),
    routeGameMenuCharRoster: () => [0],
  };
  const rop2Proxy = new Proxy(rawRop2, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });

  const rawSandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math,
    rop2: rop2Proxy,
    rop2Menu: hm,
    rop2MenuOpt: null,
    get rop2MenuSaveRunner() { return rop2MenuSaveRunner; },
    set rop2MenuSaveRunner(v) { rop2MenuSaveRunner = v; },
    rop2Host: {
      audio: { handle() {} },
      saves: { saveRun: () => { writes += 1; return true; } },
    },
    ensureRoP2MenuArt: async () => ({ banks: {}, sprites: {}, spriteImages: {} }),
    describeRoP2MenuDraw: () => ({ draws: [] }),
    validateRoP2MenuAssets: () => {},
    paintRoP2Menu: () => ({}),
    publishRoP2BandAudit() {},
    syncRoP2MenuChrome() {},
    renderer: { ctx: { fillRect() {} } },
    canvas: { dataset: {} },
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 0, w: 240, h: 50 } },
  };

  const proxySandbox = new Proxy(rawSandbox, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {};
    },
  });

  const context = vm.createContext(proxySandbox);
  vm.runInContext(renderCode, context);
  vm.runInContext(stepCode, context);

  // 1. Enter key pressed on Save row (input callback):
  const resEnter = hm.key('OK');
  assert.equal(resEnter.intent?.type, 'opt-row');
  assert.equal(resEnter.intent?.row, 'save');
  assert.equal(hm.snapshot().saveStep, 3, 'initial Enter sets step 3');
  // In app.js executeRoP2MenuIntent, saveProfile arms the save runner:
  rop2MenuSaveRunner = () => {
    const tick = hm.advanceSave();
    if (tick.effect) writes += 1;
  };

  // Input repaint from Enter keydown: must remain read-only at step 3 with 0 writes:
  await vm.runInContext('renderRoP2MenuFrame();', context);
  assert.equal(hm.snapshot().saveStep, 3, 'initial Save key repaint must remain read-only at step 3');
  assert.equal(writes, 0, 'initial Save key repaint must not write save');

  // Ignored input (DOWN key swallowed by save modal): repaint stays read-only at step 3:
  hm.key('down');
  await vm.runInContext('renderRoP2MenuFrame();', context);
  assert.equal(hm.snapshot().saveStep, 3, 'input repaint in same frame must NOT advance saveStep');
  assert.equal(writes, 0, 'input repaint in same frame must NOT write save');

  // 2. First scheduled slice arrives: frameCount advances 100 -> 101
  frameCount = 101;
  vm.runInContext('rop2MenuScheduledStep();', context);
  await vm.runInContext('renderRoP2MenuFrame();', context);
  assert.equal(hm.snapshot().saveStep, 2, 'first scheduled slice advances step 3 -> 2 (saving notice)');
  assert.equal(writes, 0, 'first scheduled slice does not write save yet');

  // Ignored input in slice 1: repaint stays at step 2 with 0 writes:
  hm.key('up');
  await vm.runInContext('renderRoP2MenuFrame();', context);
  assert.equal(hm.snapshot().saveStep, 2, 'input repaint in slice 1 remains read-only at step 2');
  assert.equal(writes, 0, 'input repaint in slice 1 must not write save');

  // 3. Second scheduled slice arrives: frameCount advances 101 -> 102
  frameCount = 102;
  vm.runInContext('rop2MenuScheduledStep();', context);
  await vm.runInContext('renderRoP2MenuFrame();', context);
  assert.equal(hm.snapshot().saveStep, 1, 'second scheduled slice advances step 2 -> 1 (done notice)');
  assert.equal(writes, 1, 'second scheduled slice executes save exactly once');
});

test('S06-27: multiline notebook item descriptions use 16px line pitch per HF_DrawItemTextAnchorH2 @0x544b8 (0x54a64-0x54a78)', () => {
  // HF_DrawItemTextAnchorH2 @0x544b8:
  // 0x54a64: ldrsb r3, [r3] (loads HEIGHT_HAN = 11)
  // 0x54a70: add r3, r3, #5 (line advance = HEIGHT_HAN + 5 = 16)
  // 0x54a78: add r2, r2, r3 (advances line Y by 16)
  assert.equal(hex(u32text(0x54a64)), '0xe1d330d0', 'ldrsb r3, [r3] @0x54a64 (HEIGHT_HAN 11)');
  assert.equal(hex(u32text(0x54a70)), '0xe2833005', 'add r3, r3, #5 @0x54a70 (11 + 5 = 16 line pitch)');
  assert.equal(hex(u32text(0x54a78)), '0xe0822003', 'add r2, r2, r3 @0x54a78 (advance line Y by 16)');

  // Verify paintRoP2Menu passes lineHeight 16 to font layout & drawPage
  let layoutLineHeight = null;
  let drawPageLineHeight = null;
  const fakeFont = {
    font: {},
    layout: (_text, opts) => {
      layoutLineHeight = opts.lineHeight;
      return { pages: [{ lines: [{ text: 'line1' }, { text: 'line2' }] }] };
    },
    drawPage: (_ctx, _font, _page, _x, _y, opts) => {
      drawPageLineHeight = opts.lineHeight;
      return 1;
    },
  };
  const ctx = {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
    fillRect() {}, drawImage() {}, measureText: () => ({ width: 10 }),
  };
  paintRoP2Menu(ctx, {
    open: true,
    tab: 0,
    tabKey: 'item',
    leafMeta: {},
    draws: [{ kind: 'desc', x: 10, y: 355, width: 220, maxLines: 4, text: 'Item description line 1\nItem description line 2' }],
  }, {
    banks: { CMENU: [], GMEM: [], I: [] },
    sprites: {},
    spriteImages: {},
    font: fakeFont,
  });
  assert.equal(layoutLineHeight, 16, 'font layout lineHeight is 16px');
  assert.equal(drawPageLineHeight, 16, 'drawPage lineHeight is 16px');
});

test('S06-V02: HUD and menu text anchors include native extra unit per HF_GetWidth2 @0x523cc and HF_DrawTextAnchorH @0x55f00', () => {
  // HF_GetWidth2 @0x523cc:
  // 0x523fc: mov sl, #1 (width begins at 1)
  // 0x52468: add r3, r3, #1 (glyph metric + 1)
  // 0x52408: cmp r8, #0x3b; 0x5240c: cmpne r8, #0; 0x52410: beq #0x524a0 (stops at semicolon or NUL)
  // 0x524a4: cmp sl, #0x10000; 0x524a8: beq #0x524c8 (returns 0 if no displayed glyphs)
  assert.equal(hex(u32text(0x523fc)), '0xe3a0a001', 'mov sl, #1 @0x523fc (initial width 1)');
  assert.equal(hex(u32text(0x52468)), '0xe2833001', 'add r3, r3, #1 @0x52468 (metric + 1 per glyph)');
  assert.equal(hex(u32text(0x52408)), '0xe358003b', 'cmp r8, #0x3b @0x52408 (semicolon stops line)');
  assert.equal(hex(u32text(0x524c8)), '0xe3a00000', 'mov r0, #0 @0x524c8 (empty returns 0)');

  // HF_DrawTextAnchorH @0x55f00:
  // 0x55f80: bl HF_GetWidth @0x524dc
  // 0x55f88: asr r1, r1, #0x11 (shift result by 1 for center anchor)
  assert.equal(hex(u32text(0x55f88)), '0xe1a018c1', 'asr r1, r1, #0x11 @0x55f88 (width >> 1)');

  // Test anchor behavior on HelpMenu header '|도움말&':
  assert.equal(hfWidth('|도움말&'), 34, 'HelpMenu header width is 34 (1 + 11*3)');
  assert.equal(hfAnchorX(120, '|도움말&', 1), 103, 'centered header starts at x=103 (120 - 17)');
});

test('S12-11: Character names centred at 87 and jobs at 153 (CharMenu_drawChar @0x2ee44/0x2ee64 CX∓0x21)', () => {
  assert.equal(G.charRows.nameX, 87, 'nameX = 120 - 0x21 = 87');
  assert.equal(G.charRows.jobX, 153, 'jobX = 120 + 0x21 = 153');
});

test('S12-12: Dead in-game characters draw name and job in #ff0000 (CharMenu_drawChar @0x2ede4, 0x2ee08-0x2ee18)', () => {
  const content = {
    chars: [
      { id: 0, name: '강수혁', job: '대학생' },
      { id: 1, name: '하무열', job: '형사' },
    ],
    charById: new Map([
      [0, { id: 0, name: '강수혁', job: '대학생' }],
      [1, { id: 1, name: '하무열', job: '형사' }],
    ]),
  };
  const roster = [0, 1];
  // Dead character (switchChar == 2) in-game -> both name and job pure red (#ff0000) whether selected or not
  const plan = describeRoP2MenuDraw({ open: true, tab: 1, sel: 0 }, { inventory: [] }, content, {
    rosterIds: roster,
    inGame: true,
    charSwitch: (id) => (id === 0 ? 2 : 1),
  });
  const names = plan.draws.filter((d) => d.kind === 'char-name');
  const jobs = plan.draws.filter((d) => d.kind === 'char-job');
  assert.equal(names[0].color, '#ff0000', 'dead char 0 name is #ff0000 when selected');
  assert.equal(jobs[0].color, '#ff0000', 'dead char 0 job is #ff0000 when selected');
  assert.equal(names[1].color, '#888888', 'alive char 1 name is unselected #888888');
  assert.equal(jobs[1].color, '#888888', 'alive char 1 job is unselected #888888');
});

test('S12-21: Overview has no M_SUB subtitle or GMEM 18/19 arrows (GameMenu_Render @0x49918, GameMenu_drawTitleIcon @0x47a9c)', () => {
  // GameMenu_Render @0x49918: 0x4991c bl drawBack, 0x49920 bl drawTitleIcon, 0x49924 bl drawCancel.
  // GameMenu_drawTitleIcon @0x47a9c draws GM_T, center strip, and icons; no M_SUB or top arrows.
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  assert.ok(!plan.draws.some((d) => d.kind === 'sub-title'), 'overview has no sub-title (covered by S06-04)');
  assert.ok(!plan.draws.some((d) => d.kind === 'arrow'), 'overview has no top arrows (covered by S06-04)');
});

test('S12-22: Overview selection marker uses CMENU bank child 4 (GameMenu_drawTitleIcon @0x47a9c, 0x47d6c-0x47d94)', () => {
  // GameMenu_drawTitleIcon @0x47a9c: 0x47d6c-0x47d94 resolves _cCMImage (CMENU) for marker child 4 at iconX-2, 192.
  const plan = describeRoP2MenuDraw({ open: true, overview: true, tab: 0, sel: 0 }, { inventory: [] }, content);
  const mark = plan.draws.find((d) => d.kind === 'tab-mark');
  assert.ok(mark, 'tab-mark present in overview');
  assert.equal(mark.bank, 'CMENU', 'tab-mark uses CMENU bank');
  assert.equal(mark.child, 4, 'tab-mark uses child 4');
});

test('S12-23: Notebook title animation advances on render, not touch (GameMenu_drawTitleIcon @0x47b18, GameMenu_drawSubMenuTitle @0x46eac)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0);
  m.touch(100, 100);
  assert.equal(m.snapshot().anim, 0, 'touch does not advance title animation (covered by S06-17)');
  m.stepAnim();
  assert.equal(m.snapshot().anim, 1, 'stepAnim advances title animation on render (covered by S06-17)');
});

test('S12-24: Up and Down are ignored in overview (GameMenu_KeyPressed @0x49e50 jump table @0x49e70)', () => {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().tab, 0);
  assert.equal(m.key('up').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0, 'up does not change tab in overview (covered by S06-11)');
  assert.equal(m.key('down').verdict, 'consume');
  assert.equal(m.snapshot().tab, 0, 'down does not change tab in overview (covered by S06-11)');
});

test('S10-19: Notebook page slicing preserves leading colour tag in incident summaries (MenuFrame_drawPageText @0x62434, HF_DrawItemTextAnchorH2 @0x544b8)', () => {
  // Incident summaries 117 (사건정리(1)) and 118 (사건정리(2))
  for (const kwId of [117, 118]) {
    const plan = describeRoP2MenuDraw(
      { open: true, tab: 2, installed: 2, overview: false, sel: 0, sub: 'keyword-dsc', dscIdx: kwId, dscSel: 0 },
      { inventory: [] },
      content,
      { kwSwitch: new Map([[kwId, 2]]), seen: new Set([kwId]), inGame: true, kwList: [kwId] },
    );
    const desc = plan.draws.find((d) => d.kind === 'desc');
    assert.ok(desc, `desc op found for keyword ${kwId}`);
    assert.ok(desc.text.startsWith('|['), `retains leading pipe colour tag in page 0: ${desc.text.slice(0, 10)}`);
  }
});

test('S10-15: notebook title animation loops 0..15 without freezing and starts at 0 (GameMenu_drawSubMenuTitle @0x46ea8, GameMenu_drawTitleIcon @0x47b0c)', () => {
  // GameMenu_drawSubMenuTitle @0x46ea8-0x46eb0 and GameMenu_drawTitleIcon @0x47b0c-0x47b20 store
  // SP_drawSprite returned drawnCell+1 (clamped 0 on overrun), looping 0..15.
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  m.open();
  assert.equal(m.snapshot().anim, 0, 'initial anim starts at 0');

  // beginRender does NOT increment anim counter
  m.beginRender();
  assert.equal(m.snapshot().anim, 0, 'beginRender does not advance anim');

  // Step anim advances through 1..16 then wraps to 1
  for (let i = 1; i <= 16; i++) {
    m.stepAnim();
    assert.equal(m.snapshot().anim, i);
  }
  m.stepAnim();
  assert.equal(m.snapshot().anim, 1, 'stepAnim wraps from 16 to 1');

  // Drawn cell sequence over 20 successive frames
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const gmtEntry = spritesJson.sprites.find((x) => x.name === 's/SPR_GM_T');
  const gmt = parseSpriteRecord(Uint8Array.from(gmtEntry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GM_T');
  const menu2 = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0],
    getContent: () => content,
  });
  menu2.open();
  const drawnCells = [];
  for (let f = 0; f < 20; f++) {
    const curAnim = menu2.snapshot().anim;
    const drawn = resolveDrawnCell(gmt, 0, 0, curAnim);
    drawnCells.push(drawn.drawnCell);
    menu2.stepAnim(drawn.drawnCell);
  }
  assert.deepEqual(drawnCells, [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    0, 1, 2, 3,
  ], 'heading animation loops 0..15 and never freezes');
});






