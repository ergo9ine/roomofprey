/** Pack-1 notebook leaf paints (item/char/help) + minimap vs the native — first byte pins.
 *
 * READ-ONLY job: src/ is closed, fixes are DIFFs in
 * .analysis/rop1/notebook-minimap-faithful.md. No image opened anywhere:
 * evidence is ARM words with addresses, port constants, and case-source
 * text. Never a sibling pack's notebook (packs 2/3/4: 12/16/16 slots).
 *
 * Native basis: GMenuFrame_select @0x3b0a8 dispatches tabs 0 item / 1 char /
 * 2 keyword / 3 option / 4 quit (PC+8 applied: addls @0x3b0b4, table base
 * 0x3b0bc, fall-through @0x3b0b8 is the DEFAULT, never case 0).
 * Options/quit leaves belong to a sibling job — tab 3/4 arms are pinned as
 * dispatch boundary only, never painted here.
 *
 * VERDICTS (disagreements first, both values, what a player would see):
 * - ITEM LEAF: MATCH. Grid origin/pitch/cols/rows, icon source, marker,
 *   nameplate/name, desc frame/text, popup frame/labels, touch zones and
 *   the no-paging rule all agree (pins below).
 * - CHAR LEAF: MATCH on paint + unlock gate (getSwitchChar @0x3b684 2-bit
 *   bank rows 0..24; normal list = states 1|2 ascending; state2 red +
 *   sex+6; detail portrait = profile-1, row dsc, any-touch close).
 *   MINOR DIFFERENCE (pinned GREEN): confirming the char tab with zero
 *   unlocked rows shows a DOM toast where native silently stays put.
 * - HELP LEAF: MATCH. 8 topics, body id = topic+8 (bank3 t/RTH_TOUCH),
 *   width 96, 6 lines/page, phase-split geometry, green topic 6.
 * - MINIMAP: PRESENT (not absent). Separate modal owner (MiniMap_Render
 *   @0x56598), never a notebook leaf. Floor ranges, bit formula, draw
 *   order (visited dir1 + current dir2), right-anchored titles, cancel
 *   zone and room-load auto-visitation all agree.
 * - PHONE BLINDNESS: neither phone case enters a char/help leaf, a popup
 *   label, or the minimap; the desktop minimap case asserts presence
 *   only (never which rooms draw or which room is marked current).
 *
 * NEW vs existing suites: inventory-faithful pins the 15-slot CAP
 * (findBlank cmp #0xe @0x4a34c) but never what a leaf DRAWS;
 * keyword-collection-faithful pins the keyword LIST (out of scope here);
 * rop1-surface-census pins the LoadFrame/EventMgr tables but names no
 * notebook/minimap word; minimap.test.js pins model math with NO P1BIN
 * tie; native-secondary-*.test.js pin port-vs-contract with NO P1BIN
 * bytes. Every P1BIN word below is NEW.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NATIVE_MENU,
  slotPos,
  slotAt,
  popupAt,
  createNativeMenu,
} from '../src/ui/native-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import { characterListPlan } from '../src/render/native-secondary-menu.js';
import {
  CHAR_PAGE_SIZE,
  CHAR_ROW_ORIGIN,
  CHAR_ROW_PITCH,
  CHAR_ROW_ZONE,
  CHAR_SCROLLBAR,
  CHAR_DETAIL_GEOMETRY,
  buildCharacterRows,
  createCharacterList,
  createCharacterDetail,
  characterDetailTouch,
  HELP_WIDTH,
  HELP_MAX_LINES,
  HELP_GEOMETRY,
  HELP_ICON_TOPIC,
  createHelpMenu,
  helpPageCount,
} from '../src/ui/native-secondary-menu.js';
import {
  getHelpTitle,
  getHelpBody,
  HELP_TOPIC_COUNT,
} from '../src/resources/native-help-text.js';
import { getSwitchChar } from '../src/game/state.js';
import {
  loadCatalogs,
  getCharacterProfile,
} from '../src/resources/catalogs.js';
import {
  buildMinimapModel,
  minimapAddress,
  MINIMAP_ORIGIN,
  MINIMAP_NOTE,
  MINIMAP_CANCEL_RECT,
  MINIMAP_DIMMER_ALPHA,
  FLOOR_INDEX_BYTES,
  FLOOR_RANGES,
  FLOOR_SEQUENCE_COUNTS,
  TITLE_CALLS_RAW,
} from '../src/game/minimap.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-notebook-minimap-faithful', 'words.json'), 'utf8'));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const VM_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'vm.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

const guestW32 = (addr) => fs.readFileSync(P1BIN).readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;
const pinWords = (names, label) => {
  for (const name of names) {
    const e = WORDS.nativeWords.find((x) => x.addr === name);
    assert.ok(e, `fixture names ${name}`);
    assert.equal(hex(guestW32(parseInt(e.addr, 16))), e.word, `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
};
const branchTarget = (hexAddr) => {
  const at = parseInt(hexAddr, 16);
  const word = guestW32(at);
  assert.ok(((word >>> 24) & 0xf) === 0xa, `word @${at.toString(16)} is not a B`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
};

/* ============ 1. notebook render + leaf dispatch (PC+8 applied) ============ */

test('leaf dispatch GMenuFrame_select @0x3b0a8: cmp #4, addls, PC+8 base, DEFAULT, 5 arms', () => {
  pinWords(['0x3b0b0', '0x3b0b4', '0x3b0b8', '0x3b0bc', '0x3b0c0', '0x3b0c4', '0x3b0c8', '0x3b0cc'], 'dispatch');
  assert.equal(WORDS.dispatch.base, '0x3b0bc', 'table base == addls @0x3b0b4 + 8 (PC+8 applied)');
  assert.equal(WORDS.dispatch.default, '0x3b0b8', 'addls+4 fall-through is the DEFAULT, never case 0');
  assert.deepEqual(
    ['0x3b0bc', '0x3b0c0', '0x3b0c4', '0x3b0c8', '0x3b0cc'].map(branchTarget),
    [0x3b0dc, 0x3b0e4, 0x3b100, 0x3b108, 0x3b0d4],
    'cases 0..4 = item/char/keyword/option/quit arms (tab ids 0..4)',
  );
  assert.equal(NATIVE_MENU.tabs.count, 5, 'port notebook has the same 5 tabs');
});

/* ============ 2. ITEM leaf: grid + paint (MATCH) ============ */

test('item leaf init immediates: rows 3, cols 5, count 15 (IMMEDIATE)', () => {
  pinWords(['0x4b2f8', '0x4b2fc', '0x4b300'], 'item-init');
  assert.deepEqual(
    { cols: NATIVE_MENU.bag.cols, rows: NATIVE_MENU.bag.rows, count: NATIVE_MENU.bag.count },
    { cols: 5, rows: 3, count: 15 },
    'port bag shape == native ItemMenu_init @0x4b2e4 immediates',
  );
});

test('item leaf grid geometry MATCH: origin (63,124), pitch 22, 5x3', () => {
  assert.deepEqual([NATIVE_MENU.bag.x0, NATIVE_MENU.bag.y0, NATIVE_MENU.bag.step], [63, 124, 22]);
  assert.deepEqual(slotPos(0), { x: 63, y: 124 }, 'slot 0 == native x63+22*col, y124+22*row');
  assert.deepEqual(slotPos(14), { x: 63 + 22 * 4, y: 124 + 22 * 2 }, 'slot 14 == col 4 row 2');
  const menu = { open: true, tab: 0, leaf: true, bagSel: 7, popupOpen: false };
  const ops = describeNativeMenuDraw(menu, { inventory: [] }, null, {});
  const slots = ops.draws.filter((d) => d.op === 'slot');
  assert.equal(slots.length, 15, 'all 15 frames drawn incl. empties');
  assert.deepEqual([slots[7].x, slots[7].y], [slotPos(7).x, slotPos(7).y]);
  assert.equal(slots[7].child, 4, 'ordinary slot = p/RMGM[4]');
});

test('item leaf icon/marker/name/desc MATCH (art = DEVICE-DERIVED, geometry = IMMEDIATE)', () => {
  const menu = { open: true, tab: 0, leaf: true, bagSel: 0, popupOpen: false };
  const ops = describeNativeMenuDraw(menu, { inventory: [13] }, null, { mergeFirst: 0 });
  const icon = ops.draws.find((d) => d.op === 'slot-icon');
  assert.deepEqual(
    { itemType: icon.itemType, cx: icon.cx, cy: icon.cy, anchor: icon.anchor },
    { itemType: 13, cx: 63 + 9, cy: 124 + 9, anchor: 0x12 },
    'p/RMI[type] at (slotX+9,slotY+9) anchor 0x12; type IS the child (getImgIdx bx lr)',
  );
  const marker = ops.draws.find((d) => d.op === 'slot-marker');
  assert.deepEqual([marker.x, marker.y, marker.child, marker.anchor], [63, 124, 2, 9],
    'merge-ingredient cursor = p/RMGM[2] at the slot origin (plain cursor = child 1)');
  const plate = ops.draws.find((d) => d.op === 'nameplate');
  assert.deepEqual([plate.child, plate.x, plate.y, plate.anchor], [6, 66, 209, 9]);
  const name = ops.draws.find((d) => d.op === 'name');
  assert.deepEqual([name.cx, name.y], [117, 214], 'name centered at (117,214), white');
  assert.deepEqual({ ...NATIVE_MENU.descFrame }, { x: 1, y: 323, w: 238, h: 57 });
  assert.deepEqual({ ...NATIVE_MENU.descText }, { x: 11, y: 332, w: 218 });
  assert.deepEqual(
    [NATIVE_MENU.textIds.emptySlot, NATIVE_MENU.textIds.bagName],
    [5, 6],
    'empty slot = RTGM5, overview preview = RTGM6 (text bytes DEVICE-DERIVED)',
  );
});

test('item leaf popup MATCH: frame (76,177,88,46) + RTGM7..10 labels + touch rects', () => {
  assert.deepEqual(
    [NATIVE_MENU.popup.x, NATIVE_MENU.popup.y, NATIVE_MENU.popup.w, NATIVE_MENU.popup.h],
    [76, 177, 88, 46],
    'setFramePopupList: height = 2*19+8 = 46',
  );
  assert.deepEqual(
    [NATIVE_MENU.popup.shadowFrom, NATIVE_MENU.popup.shadowY, NATIVE_MENU.popup.shadowTo],
    [77, 223, 162],
    'extra bottom line (77,223)..(162,223)',
  );
  assert.deepEqual(NATIVE_MENU.popupLabels.map((l) => [l.textId, l.cx, l.top]), [
    [7, 98, 185], [8, 142, 185], [9, 98, 204], [10, 142, 204],
  ]);
  // Approved ROP1-B217 (S05-T10): the Pack-1 action target unions the native
  // label with the painted 36x6 selected underline (x80+44c, y196+19r).
  assert.deepEqual(NATIVE_MENU.popupLabels.map((l) => [l.rect.x, l.rect.y, l.rect.w, l.rect.h]), [
    [80, 185, 36, 17], [124, 185, 36, 17], [80, 204, 36, 17], [124, 204, 36, 17],
  ]);
  assert.deepEqual(NATIVE_MENU.popupLabels.map((l) => [l.nativeRect.x, l.nativeRect.y, l.nativeRect.w, l.nativeRect.h]), [
    [85, 185, 26, 11], [129, 185, 26, 11], [85, 204, 26, 11], [129, 204, 26, 11],
  ]);
  assert.deepEqual([popupAt(90, 190), popupAt(135, 190), popupAt(90, 209), popupAt(135, 209)], [0, 1, 2, 3]);
});

/* ============ 3. ITEM leaf touch (MATCH; logic @0x4b79c is the sibling boundary) ============ */

test('item touch: 19px immediates, rect select-then-confirm, empty is a noop, popup entry only', () => {
  pinWords(['0x4b340', '0x4b79c'], 'item-touch');
  assert.equal(NATIVE_MENU.bag.touch, 19, 'port touch == native mov r1,#0x13 @0x4b340 (IMMEDIATE)');
  assert.equal(slotAt(63, 124), 0);
  assert.equal(slotAt(63 + 18, 124 + 18), 0, 'last interior pixel of the 19px zone');
  assert.equal(slotAt(63 + 19, 124 + 19), -1, 'Approved ROP1-B136: the native inclusive edge is excluded');
  assert.equal(slotAt(63 + 22, 124), 1, 'pitch-22 arithmetic never lands between slots');
  assert.equal(slotAt(0, 0), -1);
  const host = { getSnapshot: () => ({ inventory: [13, -1] }) };
  const m = createNativeMenu(host);
  m.open(0);
  m.confirm(); // overview -> bag leaf (ItemMenu_init: selection 0)
  assert.equal(m.touchSlot(1).effect, 'select-slot', 'tap on a different slot selects only');
  assert.equal(m.touchSlot(0).effect, 'select-slot', 'moving back selects only');
  assert.equal(m.touchSlot(0).effect, 'open-popup', 'tap on the already-selected OCCUPIED slot sends OK');
  assert.equal(m.touchSlot(1).effect, 'none', 'slot taps inert while the popup owns input (native substate 1 -> popup handler)');
  assert.equal(m.cancel().effect, 'close-popup', 'popup cancel returns to the grid (same slot kept)');
  assert.equal(m.touchSlot(1).effect, 'select-slot', 'selecting the empty slot is allowed');
  m.setBagSel(1);
  assert.equal(m.confirm().effect, 'none', 'confirm on an empty slot does nothing (ItemMenu_existItem)');
  // Use/combine entry stops at the popup: indices 0 use / 1 combine / 2
  // disassemble / 3 transfer; the use/combine LOGIC (ItemPopupList_select
  // @0x4b784, initUseData bl @0x4b79c) belongs to the sibling job.
  m.setBagSel(0);
  m.confirm();
  assert.equal(m.touchPopup(1).effect, 'select-popup', 'popup tap selects first');
  assert.equal(m.touchPopup(1).effect, 'combine-arm', 'second tap on index 1 arms combine (entry only)');
});

/* ============ 4. CHAR leaf: unlock gate + layout (MATCH) + one GREEN difference ============ */

test('char unlock gate: getSwitchChar @0x3b684 2-bit bank rows 0..24; READER is bank-repair', () => {
  pinWords(['0x3b6b4', '0x2fa80'], 'char-gate');
  // Effect vs. state is decided by the READER: the bank-repair suite
  // decodes the live switch bank through getSwitchChar, and the draw
  // keys off the decoded state (state2 -> red + sex+6 child).
  assert.equal(getSwitchChar({ charBytes: [0b00011000] }, 2), 2, 'row 2 reads state 2 from the 2-bit bank');
  assert.equal(getSwitchChar({ charBytes: [0b00011000] }, 0), 0, 'row 0 reads state 0 (absent)');
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'native-menu-bank-repair.test.js'), 'utf8');
  assert.ok(src.includes('getSwitchChar'), 'READER suite decodes via getSwitchChar (effect-vs-state anchor)');
});

test('char list layout MATCH: 5/page, rows (68,120+21r), 92x11 zones, state2 red', () => {
  assert.equal(CHAR_PAGE_SIZE, 5, 'CharMenu_init @0x2fa80: one column, five rows/page');
  assert.deepEqual({ ...CHAR_ROW_ORIGIN }, { x: 68, y: 120 });
  assert.equal(CHAR_ROW_PITCH, 21);
  assert.deepEqual({ ...CHAR_ROW_ZONE }, { w: 92, h: 11 }, 'row touch (68,rowY,92,11)');
  assert.deepEqual({ ...CHAR_SCROLLBAR }, { x: 175, y: 117, length: 88 });
  const states = new Array(25).fill(0);
  states[0] = 1; states[3] = 2; states[5] = 2; states[8] = 1;
  const rows = buildCharacterRows(states, catalogs);
  assert.deepEqual(rows.map((r) => r.row), [0, 3, 5, 8], 'mode1: states 1|2 ascending, state 0 absent');
  assert.deepEqual(rows.map((r) => r.state), [1, 2, 2, 1]);
  for (const r of rows) assert.equal(r.profile, getCharacterProfile(catalogs, r.row),
    'row identity kept: RDI5 row -> CharListInfo_getProfile @0x4a928 -> RDI4 profile');
  assert.equal(rows[0].profile, 1, 'catalog vector: row 0 -> profile 1');
  const list = createCharacterList({ rows });
  assert.equal(list.pageCount, 1, '4 rows fit one page of 5');
});

test('char state2 paints red with sex+6; transfer mode0 excludes it (reader decides)', () => {
  const states = new Array(25).fill(0);
  states[0] = 1; states[3] = 2;
  const rows = buildCharacterRows(states, catalogs);
  const plan = characterListPlan(createCharacterList({ rows }));
  const red = plan.ops.filter((op) => op.op === 'text' && op.color.r === 206 && op.color.g === 52);
  assert.equal(red.length, 2, 'the one state2 row paints name+skill in RGB(206,52,33)');
  const sex = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  assert.ok(sex.some((op) => op.child >= 6), 'state2 sex marker uses child sex+6');
  assert.deepEqual([sex[0].x, sex[0].y, sex[0].anchor], [108, 125, 0x24],
    'sex art at (108,rowY+5) anchor 0x24 (rowY 120 + 5)');
  const under = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 3);
  assert.ok(under.some((op) => op.x === 86 && op.y === 130 && op.anchor === 0x11),
    'selected-row underline p/RMGM[3] at (86,rowY+10) anchor 0x11');
});

test('char detail MATCH: portrait profile-1 at (98,153), right-aligned fields, row dsc, any-touch close', () => {
  assert.deepEqual(
    [CHAR_DETAIL_GEOMETRY.portrait.x, CHAR_DETAIL_GEOMETRY.portrait.y,
      CHAR_DETAIL_GEOMETRY.portrait.w, CHAR_DETAIL_GEOMETRY.portrait.h],
    [98, 153, 52, 60],
    'portrait DM_DrawImage at (98,153) anchor 0x12; 52x60 occupies (72,123)..(123,182)',
  );
  assert.deepEqual(
    [CHAR_DETAIL_GEOMETRY.name, CHAR_DETAIL_GEOMETRY.sex, CHAR_DETAIL_GEOMETRY.weight,
      CHAR_DETAIL_GEOMETRY.height, CHAR_DETAIL_GEOMETRY.job].map((f) => [f.x, f.y, f.align]),
    [[168, 133, 'right'], [168, 152, 'right'], [168, 170, 'right'], [168, 188, 'right'], [168, 207, 'right']],
    'name/sex/weight/height/job right-aligned at x168 (sex = RTGM[21+sex])',
  );
  const detail = { kind: 'char-detail', row: 3, listIndex: 1, page: 0 };
  assert.equal(characterDetailTouch(detail).effect.type, 'close-character-detail',
    'ANY screen touch closes detail (CharInfoMenu_OnMsgOpen installs AnyPointOK)');
});

test('FIXED difference (was GREEN): char tab with zero unlocked rows is silent like the native', () => {
  // Native GMenuFrame_select ignores the character confirm when the
  // enabled count is zero (stays on the overview, no output). The port
  // host now refuses the same way: no DOM toast.
  // Player-visible: nothing flashes where native shows nothing.
  // Move back means: the '열람할 캐릭터가 없습니다.' notify returns on
  // the zero-row path.
  assert.ok(!APP_SRC.includes('열람할 캐릭터가 없습니다.'),
    'no port toast on zero-row char confirm (native: silent ignore)');
  assert.ok(APP_SRC.includes('if (rows.length === 0)'), 'the zero-row gate exists (gate MATCHES, output now silent too)');
});

/* ============ 5. HELP leaf (MATCH) ============ */

test('help leaf MATCH: 8 topics, body = topic+8, width 96, 6 lines/page, phase geometry', () => {
  pinWords(['0x49b6c', '0x49d1c'], 'help');
  assert.equal(HELP_TOPIC_COUNT, 8, 'HelpMenu_OnMsgOpen @0x49b6c: 1 row x 8 entries');
  assert.equal(getHelpTitle(0), '검은 방');
  assert.equal(getHelpTitle(7), '기타');
  assert.ok(getHelpBody(1).length > 0, 'body id = topic + 8 (bank3 t/RTH_TOUCH titles 0..7, bodies 8..15)');
  assert.equal(HELP_WIDTH, 96);
  assert.equal(HELP_MAX_LINES, 6, 'pagecount = floor((lineCount-1)/6)+1 @ HelpMenu_setText 0x499c8');
  assert.deepEqual({ ...HELP_GEOMETRY.ingame.title }, { x: 118, y: 115 });
  assert.deepEqual({ ...HELP_GEOMETRY.ingame.body }, { x: 70, y: 144, w: 96 });
  assert.deepEqual({ ...HELP_GEOMETRY.ingame.scrollbar }, { x: 180, y: 144, length: 72 });
  assert.deepEqual({ ...HELP_GEOMETRY.nogame.title }, { x: 120, y: 149 });
  assert.deepEqual({ ...HELP_GEOMETRY.nogame.body }, { x: 72, y: 178, w: 96 });
  assert.deepEqual({ ...HELP_GEOMETRY.nogame.scrollbar }, { x: 175, y: 178, length: 72 });
  assert.equal(HELP_ICON_TOPIC, 1, 'only topic 1 routes to HF_DrawTextIncludeImage');
  const h = createHelpMenu({ topic: 2, page: 1, phase: 'ingame' });
  assert.ok(helpPageCount(getHelpBody(2)) >= 1);
  assert.equal(h.page, 1);
});

/* ============ 6. MINIMAP: PRESENT (not absent), separate owner, geometry MATCH ============ */

test('minimap PRESENT: pack-1 owners exist (MiniMap_Render @0x56598 et al.)', () => {
  pinWords(['0x3b9c4', '0x3ba30', '0x5bd94', '0x56598', '0x3da00'], 'minimap');
  assert.deepEqual([...FLOOR_INDEX_BYTES], [34, 29, 24, 15, 7, 0], 'FLOOR_IDX @0x6e460 (CONSTANT-RAM table)');
  assert.deepEqual(FLOOR_RANGES.map((r) => [r.min, r.max, r.floor]), [
    [0, 6, 5], [7, 14, 4], [15, 23, 3], [24, 28, 2], [29, 33, 1],
  ]);
  assert.deepEqual(minimapAddress(0), { floor: 5, room: 0, bit: 50 }, 'bit = floor*10+room');
  assert.equal(minimapAddress(34), null, 'maps >= 34 (incl. opening 105/106) unavailable');
  assert.equal(minimapAddress(105), null);
});

test('minimap draw MATCH: note seq1 at (120,200), visited dir1 + current dir2, right-anchored titles', () => {
  assert.deepEqual({ ...MINIMAP_ORIGIN }, { x: 120, y: 200 });
  assert.deepEqual(
    { sequence: MINIMAP_NOTE.sequence, frame: MINIMAP_NOTE.frame, direction: MINIMAP_NOTE.direction },
    { sequence: 1, frame: 0, direction: 1 },
    's/RCNO+s/RMNO seq1 (73 parts) — in-game notebook uses seq0, minimap seq1',
  );
  assert.deepEqual(TITLE_CALLS_RAW.map((t) => [t.slot, t.x, t.y, t.anchor]), [
    [0, 120, 124, 2], [1, 190, 124, 2],
  ], 'floor line ends (120,124), room line ends (190,124), both RIGHT-anchored on y=124');
  assert.deepEqual([...MINIMAP_CANCEL_RECT], [188, 368, 50, 30], 'same common cancel zone as the notebook');
  assert.equal(MINIMAP_DIMMER_ALPHA, 200 / 255, 'black 200/255 dimmer over the room');
  assert.deepEqual({ ...FLOOR_SEQUENCE_COUNTS }, { 1: 5, 2: 6, 3: 10, 4: 9, 5: 7 },
    'sequence caps exceed room counts (connectors + opcode57 reveals)');
  assert.ok(VM_SRC.includes('setSwitchMiniMap(this.game, visit.bit, true)'),
    'room-load auto-visitation present (loadMiniMap setSwitchMiniMapAutoOn @0x3ba94)');
  void buildMinimapModel;
});

/* ============ 7. PHONE-CASE BLINDNESS (READ ONLY) ============ */

test('blindness: phone cases never enter char/help leaves, popup labels, or the minimap', () => {
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'mobile-softkey-menu-skip'"),
    CASES_SRC.indexOf("id: 'rop2-mobile-softkey-menu-skip'"));
  assert.ok(body.length > 10000, 'phone notebook case body sliced intact');
  assert.ok(body.includes('n === 15'), 'it pins the 15-slot SHAPE');
  assert.ok(body.includes('bag slot 1 selected by touch'), 'it taps ONE slot (select only, never confirm)');
  assert.ok(!body.includes('data-menu-action="popup"'), 'it never touches a popup label (use/combine entry untested)');
  assert.ok(!body.includes('secondary-menu-layer'), 'it never opens a char/keyword/help secondary leaf');
  assert.ok(!/minimap/i.test(body), 'it never toggles the minimap');
  const first = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'mobile-touch-first-room'"),
    CASES_SRC.indexOf("id: 'mobile-softkey-menu-skip'"));
  assert.ok(!/minimap/i.test(first), 'the other phone case never toggles the minimap either');
});

test('blindness: desktop minimap case pins presence only, never content', () => {
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'minimap-modal-map0'"),
    CASES_SRC.indexOf("id: 'legal-map1-combine-map2'"));
  assert.ok(body.includes("tags: ['minimap', 'keyboard']"), 'minimap case is desktop keyboard, NOT phone');
  assert.ok(body.includes('minimap canvas painted'), 'it asserts canvas lit > 0 (presence)');
  assert.ok(body.includes('minimap title names floor+room'), 'it asserts the title is non-empty (never exact text)');
  assert.ok(!body.includes('dir1') && !body.includes('dir2'), 'it never checks visited-dir1 vs current-dir2 marking');
  assert.ok(!body.includes('visit'), 'it never checks which rooms draw (visited/unvisited)');
});
