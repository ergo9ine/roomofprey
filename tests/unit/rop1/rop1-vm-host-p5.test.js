// Consolidated unit suite (21 source files): tests/unit/rop1/rop1-vm-host-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { buildMinimapModel, FLOOR_INDEX_BYTES, FLOOR_RANGES, FLOOR_SEQUENCE_COUNTS, MINIMAP_CANCEL_RECT, MINIMAP_DIMMER_ALPHA, MINIMAP_NOTE, MINIMAP_ORIGIN, minimapAddress, TITLE_CALLS_RAW } from '../../../src/game/minimap.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../../../src/game/native-choice-host.js';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle } from '../../../src/game/player-actions.js';
import { decodeFunctionChunk, FUNCTION_WIDTHS } from '../../../src/game/script.js';
import { getSwitchChar, getSwitchEvent } from '../../../src/game/state.js';
import { GameSession, MINIGAME_SUCCESS_FLAGS } from '../../../src/game/vm.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { POPUP_SUCCESS } from '../../../src/minigames/constants.js';
import { createMiniGame } from '../../../src/minigames/session.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { gameOverPlan, paintGameOverPlan } from '../../../src/render/native-gameover.js';
import { buildCharacterOverviewOps, buildKeywordOverviewOps, buildOptionsOverviewOps, captureKeywordLeafForOverview, initOverviewPresentation, overviewCommitValid, paintOverviewPreview, validateOverviewArt } from '../../../src/render/native-menu-overview.js';
import { describeNativeMenuDraw, paintNativeMenu, paintScrollbar, validateNativeMenuAssets } from '../../../src/render/native-menu.js';
import { characterListPlan, createRecordingAdapter, keywordDetailPlan, quitMenuPlan } from '../../../src/render/native-secondary-menu.js';
import { Renderer } from '../../../src/render/renderer.js';
import { createGate, dialogueLayout, LOGICAL_HEIGHT, LOGICAL_WIDTH, overlayForSnapshot } from '../../../src/render/scene.js';
import * as textModule from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { getCharacterProfile, getItemDsc, getItemName, getKeywordDsc, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getHelpBody, getHelpTitle, HELP_TOPIC_COUNT } from '../../../src/resources/native-help-text.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { canSaveAt, QUICK_SLOT, saveGame, slotKey } from '../../../src/storage/saves.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../../../src/ui/native-acquisition.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { choiceTabAvailable, createNativeMenu, inCancel, inOverviewContent, menuQueueEntryValid, mountNativeMenuLayer, NATIVE_MENU, overviewTabAt, popupAt, resolveMenuAction, slotAt, slotPos } from '../../../src/ui/native-menu.js';
import * as quick from '../../../src/ui/native-quicksave.js';
import { advanceOwner, buildCharacterRows, CHAR_DETAIL_GEOMETRY, CHAR_PAGE_SIZE, CHAR_ROW_ORIGIN, CHAR_ROW_PITCH, CHAR_ROW_ZONE, CHAR_SCROLLBAR, characterDetailTouch, characterListKey, characterListTouch, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createQuitMenu, HELP_GEOMETRY, HELP_ICON_TOPIC, HELP_MAX_LINES, HELP_WIDTH, helpPageCount, keywordKey, quitKey, restampState } from '../../../src/ui/native-secondary-menu.js';
import * as model from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu, isNativeActivatableTarget } from '../../../src/ui/native-title-menu.js';
import { describePopup } from '../../../src/ui/panels.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { createMiniExitHost, HOST_NAMES, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { makeSoftwareRoom } from '../../../tools/rop-audit/rop1-scene-cpu-audit.mjs';
import { shakeCommands, shakeMaskCommands, shakeNativeStates } from '../../../tools/rop-audit/rop1-shake-pixel-cpu-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { executeOne } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { ITEM_NAMES } from '../../headless/routes-data.mjs';
import { parse as __imp_0_parse } from 'acorn';
import { parse as __imp_1_parse } from 'espree';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-notebook-minimap-faithful.test.js ---
await __suiteDescribe("rop1-notebook-minimap-faithful", async () => {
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


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
  const src = fs.readFileSync(path.join(ROOT, 'tests', "unit/rop1/rop1-ui-host-p1.test.js"), 'utf8');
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
});

// --- tests/rop1-notebook-placed-phase.test.js ---
await __suiteDescribe("rop1-notebook-placed-phase", async () => {
  const parse = __imp_0_parse;
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const names = new Set(['renderGame', 'composeMenuFrame', 'createPaintOwner',
  'createPlacedSpriteTracker', 'normalizePlacedFrame', 'mapSpriteDraws', 'placedDrawsForScene']);
const bodies = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(n => n.declaration ?? n).filter(n => n.type === 'FunctionDeclaration' && names.has(n.id.name))
  .map(n => source.slice(n.start, n.end)).join('\n');
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))));

function fixture({ pack = 1, hidden = false, covered = false, skip = false,
  roomStatus = 'painted', commitStatus = 'painted', invalidate = null } = {}) {
  let menuOpen = true;
  const snap = { mapId: 2, wait: null, status: 'idle', alpha: -1 };
  const session = { gamePack: { id: pack }, snapshot: () => snap, hasPendingNativeWaitAck: () => false,
    didRender() { throw new Error('Notebook paints must not acknowledge EventMgr'); },
    tick() { throw new Error('Notebook paints must not process EventMgr'); } };
  const menu = { open: true, epoch: 1, rev: 1, tab: 0 };
  const images = [], receipts = [];
  const c = vm.createContext({ session, lastSnap: snap, request: 1, gameFrame: 0,
    console, sprites, safeDirectionParts, childItems: () => [],
    nativeTitleReturnOwnsInput: () => false, minimapController: { isOpen: () => false },
    menuRepaintWanted: null, quickSaveState: null, timerRun: { running: false },
    nativeMenu: { isOpen: () => menuOpen, snapshot: () => ({ ...menu }) },
    gate: { isCurrent: token => token === c.request }, nativeMenuArtAvailable: () => true,
    processNativeQuitSaveRender: () => true, quickSaveOwnsInput: () => false,
    beginOverviewMenuRender: () => true, nativeCursorPaintReceipt: () => null,
    syncChrome() {}, halt: false, INSPECT: false, pendingActions: [], lastPanelSig: null,
    preflightMenuComposition: async () => ({ status: 'ready', prepared: { ...menu } }),
    commitMenuComposition: prepared => {
      if (prepared.rev !== menu.rev || !menuOpen) return 'stale';
      if (commitStatus === 'painted') receipts.push(receipts.length + 1);
      return commitStatus;
    },
    pauseWithBoundary(error) { throw error; }, notify() {},
  });
  vm.runInContext(bodies, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const painter = Object.assign(Object.create(Renderer.prototype), {
    canvas: { width: 240, height: 400 },
    ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {}, fillRect() {} },
    drawSpriteParts(_images, parts) { images.push(parts.map(p => p.image)); },
  });
  c.buildSceneState = () => {
    const layout = { sprites: [{ resourceId: 6, seq: 0, visible: !hidden, x: 20, y: 20 }] };
    const plan = c.placedDrawsForScene(skip, layout, [], c.placedSprites);
    return { face: null, map: skip ? null : { covered }, ...plan };
  };
  c.renderer = { render: async scene => {
    if (scene.map) painter.paintMap(viewportGeometry(240, 206, 0, 0), {}, [], scene.draws, [], { covered });
    if (invalidate === 'request') c.request++;
    if (invalidate === 'session') c.session = { ...session };
    if (invalidate === 'owner') { c.paintOwner.finish(1); c.paintOwner.begin(2); }
    if (invalidate === 'revision') menu.rev++;
    return { status: roomStatus };
  } };
  return { c, images, receipts, phase: () => c.placedSprites.storedFor(6),
    paint: () => c.renderGame(1, null, true), close: () => { menuOpen = false; } };
}

// GMenuFrame_drawMap 0x3b024..0x3b030 calls drawMap each notebook paint on
// the 240px LCD. drawAniObj 0x3a304..0x3a324 stores normalized frame+1
// after every visible resource draw, including frames with no image parts.
test('each owned notebook composition advances placed phases and closing retains the new phase', async () => {
  const h = fixture();
  const phases = [];
  for (let i = 1; i <= 8; i++) { await h.paint(); phases.push(h.phase()); }
  assert.deepEqual(phases, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(h.images, [[0], [2], [3], [1], [], [], [], []]);
  assert.equal(h.receipts.length, 8);
  h.close(); assert.equal(h.phase(), 8);
});

for (const options of [
  { hidden: true }, { covered: true }, { skip: true },
  { roomStatus: 'stale' }, { commitStatus: 'stale' }, { commitStatus: 'failed' },
  { invalidate: 'request' }, { invalidate: 'session' }, { invalidate: 'owner' }, { invalidate: 'revision' },
]) test(`no placed phase commits for an undrawn or unowned notebook: ${JSON.stringify(options)}`, async () => {
  const h = fixture(options); await h.paint(); assert.equal(h.phase(), 0);
});

test('other packs keep their existing notebook placed phases', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }); await h.paint(); assert.equal(h.phase(), 0);
  }
});
});

// --- tests/rop1-obh-improvements.test.js ---
await __suiteDescribe("rop1-obh-improvements", async () => {
  const parse = __imp_0_parse;
const app = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const declarations = parse(app, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = declarations.find(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id.name === name));
  assert.ok(node, `production declaration ${name}`);
  return app.slice(node.start, node.end);
}
const settle = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
function audioHost(pack = 1, { withGain = false } = {}) {
  const players = [], gains = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1,
    session: { gamePack: { id: pack }, wait: 'dialogue' }, mg: null,
    gate: { isCurrent: token => token === 1 }, muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: true, manifest: {},
    isOptionsAudioHeld: () => false,
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    notify: message => assert.fail(message), installFirstGestureHooks() {},
  });
  vm.runInContext(['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
    'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'ensureTrack', 'serviceNativeMapBgm', 'setBgmEnabled', 'stopBgmPlayback'].map(actual).join('\n'), c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: pack === 1,
    createAudioContext: withGain ? () => ({
      destination: {}, createMediaElementSource: () => ({ connect() {} }),
      createGain() { const gain = { gain: { value: 1 }, connect() {} }; gains.push(gain); return gain; },
    }) : undefined,
    createPlayer(src) {
    const player = { src, originalSrc: src, readyState: 4, paused: true, currentTime: 0,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {},
    };
    players.push(player);
    return player;
  } });
  return { c, players, gains };
}

// EventMgr_onMsgMapEvent 0x397f4 calls SM_CheckReloadBg 0x5c2e0, which
// compares only _iBgIdx after releaseMap 0x50bdc freed its clip. Opcode18
// 0x39600 -> GameOver_OnMsgOpen 0x3ded0 has no intervening room Process.
test('ROP1-B58 destination map reloads its released equal-index clip before GameOver', async () => {
  const { c, players } = audioHost();
  c.ensureTrack('bgm:2', 1);
  await settle();
  const original = players[0];
  assert.equal(c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  await settle();
  assert.equal(players.length, 2, 'equal-index map entry must recreate the freed clip');
  assert.equal(original.src, '');
  assert.equal(players[1].paused, false);
  assert.equal(players[1].currentTime, 0);
  players[1].currentTime = 12;
  c.session.wait = 'loader'; c.ensureTrack('bgm:2', 1);
  c.session.wait = 'gameover'; c.ensureTrack('bgm:2', 1);
  c.serviceNativeMapBgm(1);
  assert.equal(players.length, 2);
  assert.equal(players[1].paused, false);
  assert.equal(players[1].currentTime, 12, 'GameOver retains the destination clip');
});

// SoundMgr_extern_init 0x5c23c/0x5c24c stores index0. LoadBGMSound
// 0x5c924..0x5c938 returns while disabled, before index stores0x5c9a4/ac.
// CheckAndPlayBGM 0x5ca8c..0x5ca9c therefore restores an obsolete index.
for (const warm of [false, true]) {
  test(`ROP1-B59 options enable restores the latest disabled request (warm=${warm})`, async () => {
    const { c, players } = audioHost();
    if (warm) { c.ensureTrack('bgm:2', 1); await settle(); }
    c.setBgmEnabled(false);
    c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
    c.ensureTrack('bgm:3', 1, { nativeMapLoad: true });
    c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:6' });
    c.ensureTrack('bgm:6', 1, { nativeMapLoad: true });
    assert.equal(players.length, Number(warm), 'disabled requests allocate no player');
    c.stopBgmPlayback({ nativeFree: true });
    c.isOptionsAudioHeld = () => true;
    c.setBgmEnabled(true);
    assert.equal(players.length, Number(warm), 'options still owns playback');
    c.isOptionsAudioHeld = () => false;
    c.audioOwner.markNativeRoomReturn();
    for (let n = 0; n < 3; n++) {
      c.serviceNativeMapBgm(1, true);
      c.ensureTrack('bgm:6', 1);
    }
    await settle();
    assert.equal(c.audioOwner.snapshot().bgmKey, 'bgm:6', 'latest request wins over default/previous clip');
    assert.equal(players.at(-1).originalSrc, 'bg-6.ogg');
    assert.equal(players.at(-1).paused, false);
    assert.equal(players.length, Number(warm) + 1);
  });
}

// OptionMenu_keyLR 0x5b008 toggles volume0/5. AudioBridge.playSound
// (classes.dex code_item0x3c480, unit0x18) overwrites SoundClip.streamId;
// applySoundVolume0x3c1d4 units0x21..0x29 updates only that newest stream.
for (const withGain of [false, true]) {
  test(`ROP1-B60 global volume reaches all overlapping same-sample effects (gain=${withGain})`, async () => {
    const { c, players, gains } = audioHost(1, { withGain });
    for (let n = 0; n < 3; n++) { c.audioOwner.playSfx('eff-4.ogg'); await settle(); }
    assert.equal(c.audioOwner.snapshot().liveSfx, 3);
    c.audioOwner.setVolume(0);
    const levels = () => withGain ? gains.map(gain => gain.gain.value)
      : players.filter(player => !player.paused).map(player => player.volume);
    assert.deepEqual(levels(), [0, 0, 0], 'no older same-sample stream remains audible');
    c.audioOwner.setVolume(5);
    assert.deepEqual(levels(), [1, 1, 1], 'all overlapping streams follow later volume changes too');
  });
}

// GameOver_tick 0x3e864..0x3e87c tests sign before subtracting 8 and still
// draws alpha -6. Render 0x3ebd0/0x3ebe4 paints full REC0 under white 250.
// Approved ROP1-B61 (S17-02) keeps the 17 frames and drops both draws.
test('ROP1-B61 the production death animation finishes its fade without a white rebound', () => {
  const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
  const owner = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  const overlays = [];
  const spritePaints = [];
  const renderer = { width: 240, height: 400, clear() {}, drawAnchored() {},
    drawSpriteParts() { spritePaints.push(1); },
    ctx: { globalAlpha: 1, fillStyle: '', fillRect() { overlays.push(this.globalAlpha); } },
  };
  const plans = [];
  let done = false;
  for (let frame = 0; frame < 200; frame++) {
    const result = owner.step(frame);
    if (result.completed) { done = true; break; }
    if (result.display?.nativeState !== 9) continue;
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0') });
    plans.push(plan);
    paintGameOverPlan(renderer, { rem0: Array(8).fill({}), rec0: Array(8).fill({}) }, plan);
  }
  assert.equal(done, true);
  assert.equal(plans.length, 17, 'preserve every native animation frame');
  assert.equal(plans.at(-1).ops.some(op => op.op === 'sprite'), false, 'held last frame must not show the caption');
  assert.deepEqual(plans.at(-1).ops.map(op => op.op), ['reset-alpha', 'fill']);
  assert.equal(spritePaints.length, 16);
  assert.equal(overlays.length, 16, 'the terminal frame adds no white overlay');
  assert.ok(overlays.every((alpha, i) => i === 0 || alpha <= overlays[i - 1]), 'fade never brightens again');
  assert.ok(overlays.at(-1) > 0 && overlays.at(-1) < 1, 'the last white sample is the dim frame before black');
});

// EndMenu_checkTouchPoint 0x4c0bc..0x4c0d4 supplies22x20 pitch;
// Menu_ProcessTouchTable0x51e68..0x51e74 stores row*5+column without an
// ending-count guard, while EndMenu_Render0x4c548 stops at the real count.
for (const deferred of [false, true]) {
  test(`ROP1-B62 ending gallery ignores both empty cells via its real touch controller (deferred=${deferred})`, () => {
    const menu = createNativeTitleMenu({ endings: { endings: [0, 0, 12] }, deferEndingMenuTouch: deferred });
    menu.skipTitleGate();
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) menu.pressKey(key);
    assert.equal(menu.state.view, 'endings');
    menu.touch(109, 180); menu.commitPaint(menu.paintState);
    assert.equal(menu.state.endingSelected, 17, 'last real ending remains selectable');
    for (const [x, y] of [[131, 180], [143, 194], [153, 180], [165, 194]]) {
      menu.touch(x, y);
      assert.equal(menu.paintState.endingSelected, 17, 'blank cells never become a painted selection');
      menu.commitPaint(menu.paintState);
      assert.equal(menu.state.endingSelected, 17);
      assert.equal(menu.state.view, 'endings', 'reserved unlock bits cannot open a blank detail');
    }
  });
}

// LoadFrame_Process0x4d788..0x4d78c sends automatic -3 directly to0x4d82c;
// 0x4d844 clears only _lPlayTime, skipping PlaytimeStart0x4d79c. A later
// GameFrame_PlaytimePause0x3d718..0x3d738 adds the old running segment again.
for (const paused of [false, true]) {
  test(`ROP1-B63 automatic next-cycle host clock resets elapsed and anchor (paused=${paused})`, () => {
    const c = vm.createContext({ session: { gamePack: { id: 1 } }, request: 3,
      Date: { now: () => 7000 }, playtimeMs: 12345, lastPlaytimeTick: 6500,
      retainedNativePlaytimeAnchor: 1000, retainedNativePlaytimePaused: paused,
      pendingCheckpointPlaytimeResume: null,
    });
    vm.runInContext(['isNewCycleGameoverResolve', 'handleGameoverResolveClock'].map(actual).join('\n'), c);
    assert.equal(c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null }), true);
    assert.equal(c.playtimeMs, 0, 'new cycle excludes every earlier running segment');
    assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'new cycle owns a fresh running anchor');
    assert.equal(c.lastPlaytimeTick, 7000);
    assert.equal(c.retainedNativePlaytimePaused, paused);
    if (paused) assert.equal(c.pendingCheckpointPlaytimeResume.session, c.session);
  });
}
});

// --- tests/rop1-options-title-cadence.test.js ---
await __suiteDescribe("rop1-options-title-cadence", async () => {
  const parse = __imp_1_parse;
// Actual original run menu-options-234-master-727782b: speed3 ->4 ->0 ->4
// changes each receive a render at the same 55ms boundary. Native
// OptionMenu_SetValue 0x5af94 calls MyTimer_changeDefaultFps 0x56720,
// which writes only the default-FPS field (+0x10), not the menu anchor.
const source=readFileSync(new URL('../src/app.js',__TESTS_URL),'utf8');
const names=new Set(['sanitizeOptionValues','applyOptionsLive','setGameFps',
  'frameLoop','nextTickAnchor','runOptionIntents',
  // frameLoop's scheduled title/game owners (queue-and-schedule): real owners, no pending reservation here.
  'processNativeTitleContinue','nativeTitleContinueOwnsInput','processNativeTitleDismiss','nativeTitleDismissOwnsInput',
  'processNativeTitleReturn','nativeTitleReturnOwnsInput']);
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const bodies=ast.body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n)
  .filter(n=>n?.type==='FunctionDeclaration'&&names.has(n.id.name));
assert.equal(bodies.length,names.size);
const extracted=bodies.map(n=>source.slice(...n.range)).join('\n');

function harness(pack=1,screen='title'){
  let clock=105115;
  const paints=[],errors=[];
  const c={GAME_PACK:{id:pack},Date:{now:()=>clock},screen,lastTick:105115,gameTickMs:55,
    // ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock, not RAF.
    gameTouchClock:()=>clock,
    GAME_TICK_MS:55,OPTION_FPS:[6,10,14,18,22],OPTION_FPS_PERIODS:[166,100,71,55,45],
    audioOwner:{setVolume(){}},setBgmEnabled(){},sfxEnabled:true,textRevealMode:'basic',
    requestAnimationFrame(){},appHidden:false,TITLE_CADENCE_MS:50,TITLE_FRAME_COUNT:41,
    titleFrame:40,titleMenu:{state:{view:'main'}},rankingOverlay:null,request:7,
    pendingNativeTitleContinue:null,pendingNativeTitleDismiss:null,pendingNativeTitleReturn:null,
    titleMount:null,gameFrame:0,gate:{isCurrent:token=>token===7},
    paintTitleMenuOverlay:async()=>{paints.push({period:c.gameTickMs,frame:pack===1?c.gameFrame:c.titleFrame});},
    reportError:error=>errors.push(error),
    commitOptionsTransaction(values){c.applyOptionsLive(values);return {ok:true};},
  };
  vm.createContext(c);vm.runInContext(extracted,c);
  return {c,paints,errors,frame(at){clock=at;c.frameLoop(at);}};
}

test('Pack1 title speed intents keep the due menu paint for 3 ->4 ->0 ->4',async()=>{
  const h=harness();
  for(const [i,value]of [4,0,4].entries()){
    const anchor=h.c.lastTick;
    h.c.runOptionIntents({},[
      {type:'timer-default-fps',fps:h.c.OPTION_FPS[value]},
      {type:'options-save',options:[5,0,1,value,0],endings:[]},
    ]);
    assert.equal(h.c.lastTick,anchor,'default FPS must not reset the independent title anchor');
    h.frame(105170+i*55); // Pack1 title phase is MainFrame's gameFrame, advanced by Process before each paint
    // timerCB0x568d0 rearms after Render; let this paint double complete.
    await Promise.resolve();
  }
  assert.deepEqual(h.paints,[{period:45,frame:1},{period:166,frame:2},{period:45,frame:3}]);
  assert.deepEqual(h.errors,[]);
});

test('Pack1 title profile application preserves the anchor independently of direct FPS intents',()=>{
  const h=harness();h.c.applyOptionsLive([5,0,1,0,1]);
  assert.equal(h.c.lastTick,105115);assert.equal(h.c.gameTickMs,166);
  assert.equal(h.c.textRevealMode,'word');
  h.frame(105170);assert.deepEqual(h.paints,[{period:166,frame:1}]);
});

test('Pack1 game and every other pack keep their previous FPS re-anchor behavior',()=>{
  for(const [pack,screen]of [[1,'game'],...[2,3,4,5,6].flatMap(pack=>[[pack,'title'],[pack,'game']])]){
    for(const path of ['direct','profile']){
      const h=harness(pack,screen);
      if(path==='direct')h.c.setGameFps(22);else h.c.applyOptionsLive([5,0,0,4,0]);
      assert.equal(h.c.gameTickMs,45);assert.equal(h.c.lastTick,0,`${pack}/${screen}/${path}`);
    }
  }
});

test('unknown or unchanged FPS choices do not disturb any anchor',()=>{
  for(const [pack,screen]of [[1,'title'],[1,'game'],[2,'title']]){
    const h=harness(pack,screen);
    assert.equal(h.c.setGameFps(999),55);assert.equal(h.c.setGameFps(18),55);
    h.c.applyOptionsLive([5,0,0,3,0]);assert.equal(h.c.lastTick,105115);
  }
});
});

// --- tests/rop1-overview-render-input.test.js ---
await __suiteDescribe("rop1-overview-render-input", async () => {
// Actual GMenu app helpers/models;
// art decoding, base paint and room-render result are explicit unit doubles.
// No app bootstrap, game/CPU runtime, DOM framework or framebuffer assertion.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const hostSource = extractHostFunctions(source, ['createPaintOwner',
  'overviewMenuOwnsPoint', 'queueOverviewMenuPoint', 'overviewPointPaintTab',
  'beginOverviewMenuRender', 'currentOverviewPreview', 'preflightMenuComposition',
  'composeMenuFrame', 'commitMenuComposition', 'stampMenuPaintIdentity',
  'handleNativeMenuPointer', 'handleMenuEffect', 'openSecondary', 'requestMenuPaint',
  'itemMenuOwnsPoint', 'itemMenuRenderPoint', 'charSelRenderPoint', 'charSelOwnsPoint',
  'decodePacked2', 'sanitizeOptionValues']).source;
const noop = () => {};

function make(tab = 0) {
  const c = vm.createContext({}), menu = createNativeMenu(); menu.open(tab);
  const snap = { mapId: 22, inventory: [13, 4], switches: { char: [64], keywords: [64] } };
  const session = { gamePack: { id: 1 }, snapshot: () => snap };
  const trace = [], notices = [], attrs = {}, adapter = createRecordingAdapter();
  const groups = new Map();
  const safeGroup = name => {
    if (!groups.has(name)) groups.set(name, Array.from({ length: 64 }, (_, i) => ({ group: name, child: i })));
    return groups.get(name);
  };
  Object.assign(c, { nativeMenu: menu, session, request: 1, secondary: null,
    transferDraft: null, pendingOverviewMenuPoint: null, pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    menuAcquireQueue: [], menuAcquireGen: 0, armedCombineSlot: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    nativeMenuLayer: { setAttribute: (key, value) => { attrs[key] = value; } },
    lastSnap: snap, lastPanelSig: null, lastPreflightFailure: null, halt: false,
    screen: 'game', catalogs, GAME_PACK: { id: 1 },
    gate: { isCurrent: token => token === c.request }, nativeTitleReturnOwnsInput: () => false,
    resolveMenuAction, inCancel, overviewTabAt, inOverviewContent,
    createMenuOwner, advanceOwner, restampState, createCharacterList,
    buildCharacterRows, describeNativeMenuDraw, validateNativeMenuAssets,
    initOverviewPresentation, buildCharacterOverviewOps, buildKeywordOverviewOps,
    buildOptionsOverviewOps, overviewCommitValid, paintOverviewPreview, validateOverviewArt,
    captureKeywordLeafForOverview,
    overviewPresentation: initOverviewPresentation(),
    menuRecipients: () => [], menuTransferDisabled: () => false,
    menuUiText: (_id, fallback) => fallback, syncChrome: noop,
    notify: text => notices.push(text), notifyPreflightFailure: text => notices.push(text),
    closeSecondary: () => { c.secondary = null; },
    secondarySourceIngame: () => ({ charStates: [1, ...new Array(24).fill(0)] }),
    currentProfileSafe: () => ({ options: [5, 1, 1, 3, 0] }),
    secondaryRtcm: () => Array.from({ length: 15 }, (_, i) => getRtcm(i)),
    sprites: { get: () => ({}) }, directionParts: () => new Array(81).fill({}),
    resolveNativeMenuAssets: () => ({ safeGroup, loadUrls: items => c.loadArt(items) }),
    loadArt: async items => items,
    paintNativeMenu: (_r, ops) => trace.push({ event: 'base', tab: ops.tab, leaf: ops.leaf }),
    secondaryCanvasAdapter: () => adapter,
    commitSecondaryRenderPoint: point => assert.equal(point, null),
    renderer: { font: {}, present: () => trace.push({ event: 'present' }) },
  });
  vm.runInContext(hostSource, c);
  c.paintOwner = c.createPaintOwner();
  return { c, menu, session, trace, notices, attrs, adapter };
}

test('S12-R3-03 the accepted overview Render consumes the pending keyword rebuild once', async () => {
  // GMenuFrame_Render 0x3b514..0x3b51c -> drawBg(0,1), then
  // 0x4cdc4..0x4cdd0 initializes the raw category and retains the ID tail.
  for (const allEnabled of [false, true]) {
    const h = make(2), keywordStates = Array(80).fill(allEnabled ? 2 : 0);
    for (const id of [0, 1, 2, 79]) keywordStates[id] = 2;
    const context = { catalogs, keywordStates, packId: 1 };
    let leaf = createKeywordMenu({ ...context, category: allEnabled ? 1 : 2,
      selectedIndex: allEnabled ? 31 : 1, enabledSlots: Array(81).fill(77) });
    for (const key of allEnabled ? [-4, -4, -16] : [-4, -16]) leaf = keywordKey(leaf, key, context).state;
    const bank = Array(21).fill(0);
    keywordStates.forEach((state, id) => { bank[id >> 2] |= state << ((3 - (id & 3)) * 2); });
    h.session.snapshot().switches.keywords = bank;
    h.c.overviewPresentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
    h.menu.keywordEnabledSlots = leaf.enabledSlots;
    h.menu.keywordCategory = leaf.category;
    const retained = h.c.overviewPresentation;
    const pre = await h.c.preflightMenuComposition(1, h.menu.snapshot());
    assert.equal(pre.status, 'ready');
    const preview = pre.prepared.overview.preview;
    assert.equal(preview.count, allEnabled ? 26 : 0);
    assert.equal(preview.selectedIndex, 0);
    assert.equal(preview.page, 0);
    assert.equal(h.c.overviewPresentation, retained, 'preflight cannot consume the rebuild');
    assert.equal(h.menu.keywordEnabledSlots, leaf.enabledSlots);
    h.c.paintOwner.begin(1);
    assert.equal(h.c.beginOverviewMenuRender(pre.prepared, 1, true), true);
    assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'painted');
    h.c.paintOwner.finish(1);
    assert.equal(h.c.overviewPresentation.keyword.pendingCategory, undefined);
    assert.deepEqual(h.c.overviewPresentation.keyword.enabledIds, preview.enabledIds);
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(preview.count), leaf.enabledSlots.slice(preview.count));
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(0, preview.count), preview.enabledIds);
    assert.equal(h.menu.keywordCategory, 0);
    bank.fill(255); // A later draw of normalized type10 must keep the snapshot.
    const repeated = h.c.currentOverviewPreview(2, h.session.snapshot());
    assert.deepEqual(repeated.enabledIds, preview.enabledIds);
    assert.equal(repeated.renderState, undefined);
  }
});

test('S12-R3-03 a stale overview Render leaves the pending category and backing bytes intact', async () => {
  const h = make(2), keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  let leaf = createKeywordMenu({ ...context, category: 2, selectedIndex: 7 });
  leaf = keywordKey(leaf, -4, context).state;
  h.c.overviewPresentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
  h.menu.keywordEnabledSlots = leaf.enabledSlots;
  const retained = h.c.overviewPresentation;
  const pre = await h.c.preflightMenuComposition(1, h.menu.snapshot());
  assert.equal(pre.status, 'ready');
  h.c.request = 2;
  assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'stale');
  assert.equal(h.c.overviewPresentation, retained);
  assert.equal(h.menu.keywordEnabledSlots, leaf.enabledSlots);
});

test('raw overview touch then Enter installs the current bag and clears the old GMenu point', () => {
  const h = make();
  h.c.queueOverviewMenuPoint({ x: 20, y: 145 }); // keyword tab queued, current tab remains0
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, false);
  assert.equal(h.trace.length, 0);
  h.c.handleMenuEffect(h.menu.confirm()); // same Enter seam as actual app key listener
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, true);
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  assert.equal(h.c.overviewMenuOwnsPoint(), false);
  assert.equal(h.trace.length, 0, 'installing owner does not paint or process the earlier tab touch');
});

test('Approved ROP1-B20 (S06-07): negative X is replaceable and X=0 locks until Render', async () => {
  const negative = make();
  negative.c.queueOverviewMenuPoint({ x: -8, y: 123 });
  negative.c.queueOverviewMenuPoint({ x: 10, y: 10 });
  negative.c.queueOverviewMenuPoint({ x: 20, y: 145 });
  assert.equal(negative.c.pendingOverviewMenuPoint.x, 10);
  const negPre = await negative.c.preflightMenuComposition(1, negative.menu.snapshot());
  assert.equal(negPre.status, 'ready');
  assert.equal(negPre.prepared.overviewPaintTab, 0);
  negative.c.paintOwner.begin(1);
  assert.equal(negative.c.beginOverviewMenuRender(negPre.prepared, 1, true), true);
  negative.c.paintOwner.finish(1);
  assert.equal(negative.c.pendingOverviewMenuPoint, null);
  assert.equal(negative.menu.snapshot().tab, 0, 'outside first positive point prevents later keyword tab hit');
  const zero = make();
  zero.c.queueOverviewMenuPoint({ x: 0, y: 123 });
  zero.c.queueOverviewMenuPoint({ x: 10, y: 10 });
  zero.c.queueOverviewMenuPoint({ x: 20, y: 145 });
  assert.equal(zero.c.pendingOverviewMenuPoint.x, 0);
  assert.equal(zero.c.pendingOverviewMenuPoint.y, 123);
  const zeroPre = await zero.c.preflightMenuComposition(1, zero.menu.snapshot());
  assert.equal(zeroPre.status, 'ready');
  zero.c.paintOwner.begin(1);
  assert.equal(zero.c.beginOverviewMenuRender(zeroPre.prepared, 1, true), true);
  zero.c.paintOwner.finish(1);
  assert.equal(zero.c.pendingOverviewMenuPoint, null, 'the locked X=0 point is consumed');
  assert.equal(zero.menu.snapshot().tab, 0, 'the later keyword tab hit does not replace X=0');
  const idleNegative = make(); idleNegative.c.queueOverviewMenuPoint({ x: -8, y: 123 });
  const neg = await idleNegative.c.preflightMenuComposition(1, idleNegative.menu.snapshot());
  idleNegative.c.paintOwner.begin(1);
  assert.equal(idleNegative.c.beginOverviewMenuRender(neg.prepared, 1, true), true);
  idleNegative.c.paintOwner.finish(1);
  assert.equal(idleNegative.c.pendingOverviewMenuPoint.x, -8, 'negative X is not consumed');
  const idleZero = make(); idleZero.c.queueOverviewMenuPoint({ x: 0, y: 123 });
  const z = await idleZero.c.preflightMenuComposition(1, idleZero.menu.snapshot());
  idleZero.c.paintOwner.begin(1);
  assert.equal(idleZero.c.beginOverviewMenuRender(z.prepared, 1, true), true);
  idleZero.c.paintOwner.finish(1);
  assert.equal(idleZero.c.pendingOverviewMenuPoint, null, 'X0 is consumed even outside a hitbox');
});

// Approved ROP1-B20 (S06-07): queueOverviewMenuPoint keeps pending X>=0, so a
// char-tab point queued during the keyword preflight does not replace it.
test('Approved ROP1-B20 (S06-07): X=0 stays through the RMKW await', async () => {
  const h = make(2); h.c.queueOverviewMenuPoint({ x: 0, y: 140 });
  const oldPoint = h.c.pendingOverviewMenuPoint;
  let signal, release;
  const reached = new Promise(resolve => { signal = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  let heldOnce = false;
  h.c.loadArt = async items => {
    if (!heldOnce && items[0].group === 'p/RMKW') {
      heldOnce = true; signal(); await held;
    }
    return items;
  };
  const pending = h.c.preflightMenuComposition(1, h.menu.snapshot());
  await reached;
  const rev = h.menu.snapshot().rev;
  h.c.queueOverviewMenuPoint({ x: 20, y: 123 });
  assert.equal(h.c.pendingOverviewMenuPoint, oldPoint);
  assert.equal(h.menu.snapshot().rev, rev, 'a rejected point does not invalidate via the logical revision');
  release();
  const pre = await pending;
  assert.equal(pre.status, 'ready');
  assert.equal(pre.prepared.overviewPoint, oldPoint);
  assert.equal(pre.prepared.overviewPaintTab, 2);
  assert.equal(pre.prepared.overview.preview.kind, 'keyword-overview');
  assert.equal(h.trace.length, 0, 'preflight never paints');
  h.c.paintOwner.begin(1);
  assert.equal(h.c.beginOverviewMenuRender(pre.prepared, 1, true), true);
  assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'painted');
  h.c.paintOwner.finish(1);
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  assert.equal(h.trace.filter(x => x.event === 'present').length, 1);
});

test('retiring GMenu invalidates unchanged outer receipt before a failed room Render or a successful old callback', async () => {
  for (const roomPainted of [false, true]) {
    const h = make(1), outer = h.menu.snapshot();
    h.c.menuPaintIdentity = { epoch: outer.epoch, rev: outer.rev, seq: 7 };
    h.c.stampMenuPaintIdentity();
    h.c.queueOverviewMenuPoint({ x: 80, y: 150 }); // open the current character leaf
    h.c.paintOwner.begin(1);
    const result = await h.c.composeMenuFrame({
      preflight: () => h.c.preflightMenuComposition(1, h.menu.snapshot()),
      renderRoom: async prepared => {
        assert.equal(h.c.beginOverviewMenuRender(prepared, 1, true), true);
        assert.equal(h.c.secondary.kind, 'char');
        assert.equal(h.menu.snapshot().epoch, outer.epoch);
        assert.equal(h.menu.snapshot().rev, outer.rev, 'secondary installation can retain both outer fields');
        assert.deepEqual([h.c.menuPaintIdentity.epoch, h.c.menuPaintIdentity.rev, h.c.menuPaintIdentity.seq], [-1, -1, 7]);
        assert.equal(h.attrs['data-paint-epoch'], '-1');
        assert.equal(h.attrs['data-paint-rev'], '-1');
        await Promise.resolve(); // pending room renderer; no composition commit yet
        return roomPainted;
      },
      commit: prepared => h.c.commitMenuComposition(prepared, 1, true),
    });
    h.c.paintOwner.finish(1);
    assert.equal(result, roomPainted ? 'painted' : 'stale');
    assert.deepEqual([h.c.menuPaintIdentity.epoch, h.c.menuPaintIdentity.rev], [-1, -1]);
    assert.equal(h.c.menuPaintIdentity.seq, roomPainted ? 8 : 7);
    assert.equal(h.trace.filter(x => x.event === 'present').length, roomPainted ? 1 : 0);
    assert.equal(h.c.pendingOverviewMenuPoint, null);
  }
});
});

// --- tests/rop1-popup-native-ack-contract.test.js ---
await __suiteDescribe("rop1-popup-native-ack-contract", async () => {
// Original evidence, not a fresh guest invocation or pixel-parity claim:
// APK fecceae0de26bc20aa2b3c7ab46bab2066c5101f3c8cd19905bbe91254d0e70c,
// guest efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930.
// Frozen 39-owner ACK cause summary c3ad3b759f4e19905940ff753dc58bb5d781f0175b70c36ad0d2551cb676f987:
// native key 53 closes the descriptor, then one scheduled Render owns the
// pump; the retiring event returns without replacing the old framebuffer.
// Saved types 0/2 are observed; type 1 shares the ELF isNtPopup predicate.
// Synthetic bytecode below exercises those boundaries, not a route replay.
const closeBytes = Buffer.from('1c309fe51c209fe50010e0e303308fe0022093e71e10c2e51c10c2e51d10c2e51eff2fe1c011040064030000', 'hex');
const isNtBytes = Buffer.from('1c309fe51c209fe503308fe0022093e71c00d2e5020050e30000a0830100a0931eff2fe19811040064030000', 'hex');
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const appSource = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const quickSaveRetryMs = Number(appSource.match(/^const QUICKSAVE_RETRY_MS = (\d+);/m)?.[1]);
assert.ok(Number.isFinite(quickSaveRetryMs), 'actual quicksave cadence constant must remain explicit');
const hostSource = extractHostFunctions(appSource, [
  'dismissPopupOfType', 'advanceInput', 'gameStep', 'frameLoop', 'nextTickAnchor',
  'isEditableKeyTarget', 'keyActionFor', 'quickSaveRetryDue',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'pendingQuickSaveIsCurrent', 'gameTouchClock',
  'currentNativeCursorOwner',
]).source;
const plain = value => JSON.parse(JSON.stringify(value));
const commands = { 0: [23, 0], 1: [53, 0, 1], 2: [56, 0, 2] };

function map(id, command = []) {
  return { id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] } };
}

function fixture(type = 0, tail = []) {
  const s = new GameSession({ mapsJson: { maps: [map(900, [...commands[type], ...tail]), map(2, [14, 5])] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom() });
  s.loadMap(900);
  assert.equal(s.snapshot().error, null);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.type, type);
  s.drainEffects();
  return s;
}

function countPump(s) {
  const original = s.pump;
  let calls = 0;
  s.pump = function (...args) { calls++; return original.apply(this, args); };
  return () => calls;
}

// Actual app functions and actual VM/facade; display, sound, timer and RAF
// are counting I/O doubles. A paint count is only a host dispatch receipt,
// never a real Canvas/native surface or a causal pixel-parity certificate.
function makeHost(s = fixture(), { queued = false } = {}) {
  const paints = [], actions = [], notices = [], effects = [], counts = { chrome: 0, raf: 0, timer: 0 };
  const c = {
    session: s, catalogs, request: 1, gate: { isCurrent: token => token === c.request },
    acquisitionIdentityOf, popupAckStillValid, dismissAcquisition, isRoomIdle,
    GAME_PACK: { id: 1 },
    screen: 'game', halt: null, paused: false, mg: null, appHidden: false, INSPECT: false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false, isPainting: () => false, repaint: () => Promise.resolve() },
    paintOwner: { busy: () => false }, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    sessionPopupSeq: 0, lastSnap: s.snapshot(), gameFrame: 10, lastPanelSig: 'before',
    pageIndex: 2, revealShown: 3, pagesCache: { key: 'previous', pages: [] }, lastDialogueKey: 'old',
    lastMapId: 900, pendingActions: [], portraits: { reset() {} },
    notify: message => notices.push(message), syncChrome: () => { counts.chrome++; },
    syncPlacedBank() {}, ensureTrack() {}, trackKeyFor: () => null, consumeEntryEffects() {},
    dialogueKeyOf: () => null, mapTitleText: () => null, processEffects: value => effects.push(...value),
    tickDialogueReveal: () => { throw new Error('newborn textbox must not be serviced in its birth tick'); },
    syncChoiceOwner: () => null, mountMinigame: () => { throw new Error('newborn mini yield must not mount in this tick'); },
    timerRun: { running: false, remainingMs: 0 }, resumeTimer() {},
    pauseWithBoundary: error => { throw error; }, wrapHalt: error => new Error(error?.message),
    renderGame: token => paints.push({ token, gameFrame: c.gameFrame, snapshot: plain(c.lastSnap) }),
    runAction: (_label, action) => { if (queued) actions.push(action); else action(c.request); },
    requestAnimationFrame: () => { counts.raf++; }, gameTickMs: 55, lastTick: 100, lastPlaytimeTick: 100,
    playtimeMs: 0, lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, QUICKSAVE_RETRY_MS: quickSaveRetryMs,
    tickTimer: () => { counts.timer++; },
    document: { activeElement: null },
    // frameLoop's title-return owner and renderGame's menu-return guard: absent in a fresh Pack1 run.
    pendingNativeTitleReturn: null, menuRepaintWanted: null, quickSaveState: null,
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, secondary: null,
    nativeCursorOwner: null, retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null, serviceNativeMapBgm() {}, audioOwner: { markNativeRoomReturn() {} }, // sound is a counting double here
  };
  vm.createContext(c);
  vm.runInContext(hostSource, c);
  let hostNow = 100;
  const rawFrameLoop = c.frameLoop;
  c.gameTouchClock = () => hostNow;
  c.frameLoop = now => { hostNow = now ?? hostNow; return rawFrameLoop(now); };
  return { c, s, paints, actions, notices, effects, counts };
}

test('ELF-derived close descriptor is three ff writes, no pump; ordinary types are unsigned 0..2', () => {
  assert.equal(createHash('sha256').update(closeBytes).digest('hex'), '0886c6da9b15a4268c106e8e78df6eed38f352ecc4ac526f8d48394e521a4053');
  assert.deepEqual([8, 20, 24, 28, 32].map(offset => closeBytes.readUInt32LE(offset)),
    [0xe3e01000, 0xe5c2101e, 0xe5c2101c, 0xe5c2101d, 0xe12fff1e]);
  assert.equal([...Array(9).keys()].some(i => (closeBytes.readUInt32LE(i * 4) >>> 24) === 0xeb), false);
  assert.deepEqual([16, 20, 24, 28].map(offset => isNtBytes.readUInt32LE(offset)),
    [0xe5d2001c, 0xe3500002, 0x83a00000, 0x93a00001]);
});

for (const type of [0, 1, 2]) {
  test(`type ${type}: actual facade closes descriptor now, retaining wait/queue until one tick`, () => {
    const s = fixture(type, [14, 4]), pumpCalls = countPump(s);
    const popup = s.popup, head = s.funcQueue[0], pc = head.pc, state = plain(s.snapshot().switches);
    const detail = dismissAcquisition(s, catalogs, type, { nativeOwner: () => true });
    assert.ok(detail.heading.length > 0 && detail.subject.length > 0);
    assert.equal(s.popup, null); assert.equal(s.wait, 'popup');
    assert.equal(s.funcQueue[0], head); assert.equal(head.pc, pc);
    assert.equal(s.nativeWaitAck.owner, popup); assert.equal(s.hasPendingNativeWaitAck(), true);
    assert.deepEqual(plain(s.snapshot().switches), state); assert.equal(pumpCalls(), 0);
    s.didRender(); assert.equal(pumpCalls(), 0); assert.equal(s.wait, 'popup');
    s.tick();
    assert.equal(pumpCalls(), 1); assert.equal(s.hasPendingNativeWaitAck(), false);
    assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4, 'new delay is not decremented by its creation tick');
    s.tick(); assert.equal(s.delayTicks, 3); assert.equal(pumpCalls(), 1);
  });

  test(`type ${type}: actual app ACK and microtask flush do not reset phase/pump/paint`, async () => {
    const h = makeHost(fixture(type)), pumpCalls = countPump(h.s);
    const head = h.s.funcQueue[0], pc = head.pc;
    const rawKey = h.c.keyActionFor({ key: '5', code: 'Digit5' });
    assert.equal(rawKey.action, 'confirm'); assert.equal(rawKey.allowRepeat, false);
    h.c.advanceInput();
    assert.equal(h.s.popup, null); assert.equal(h.s.wait, 'popup');
    assert.equal(h.s.funcQueue[0], head); assert.equal(head.pc, pc);
    assert.equal(h.c.gameFrame, 10); assert.equal(h.c.sessionPopupSeq, 1);
    assert.equal(h.c.pageIndex, 2); assert.equal(h.c.revealShown, 3);
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0);
    h.c.advanceInput(); h.c.dismissPopupOfType(type); // duplicate ACK cannot advance the next owner
    await Promise.resolve();
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0); assert.equal(h.counts.raf, 0);
    assert.equal(h.c.sessionPopupSeq, 1); assert.equal(h.notices.length, 0, 'S06-V03: pack-1 dismiss announces nothing');
    h.c.frameLoop(155); // one existing scheduled period, not an ACK-injected tick
    assert.equal(pumpCalls(), 1); assert.equal(isRoomIdle(h.s.snapshot()), true);
    assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0, 'retiring event does not dispatch a room paint');
    h.c.frameLoop(210);
    assert.equal(h.c.gameFrame, 1); assert.equal(h.paints.length, 1);
    assert.equal(h.paints[0].snapshot.wait, null);
  });
}

for (const [name, tail, expectedWait, after] of [
  ['delay', [14, 4], 'delay', s => assert.equal(s.delayTicks, 4)],
  ['dialogue', [37, 255, 7], 'dialogue', s => assert.equal(s.dialogue.textId, 7)],
  ['map yield', [25, 2], 'yield', s => { assert.equal(s.mapId, 900); assert.equal(s.pendingMapId, 2); assert.equal(s.pendingLoader, null); }],
  ['minigame yield', [19, 0], 'yieldTo', s => assert.deepEqual(s.yieldTo, { op: 19, id: 0 })],
  ['choice', [51, 7, 8, 9, 3, 4], 'select', s => { assert.equal(s.select.confirmed, false); assert.equal(s.select.options.length, 2); }],
]) {
  test(`pending popup ACK pumps once but does not additionally service newborn ${name}`, () => {
    const s = fixture(0, tail), pumpCalls = countPump(s);
    s.requestPopupDismiss(() => true); s.tick();
    assert.equal(s.wait, expectedWait); assert.equal(pumpCalls(), 1); assert.equal(s.popup, null); after(s);
  });
}

test('actual incidental renderGame rejects pending popup before scene/paint acquisition', async () => {
  const s = fixture(); s.requestPopupDismiss(() => true);
  const forbidden = () => { throw new Error('pending ACK must not reach paint preparation'); };
  const c = { session: s, buildSceneState: forbidden, paintOwner: { begin: forbidden }, pauseWithBoundary: forbidden,
    nativeTitleReturnOwnsInput: () => false, menuRepaintWanted: null, nativeMenu: { isOpen: () => false } };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(appSource, ['renderGame']).source, c);
  assert.equal(await c.renderGame(1), undefined);
  assert.equal(s.wait, 'popup'); assert.equal(s.hasPendingNativeWaitAck(), true);
});

for (const kind of ['request', 'gate', 'session']) {
  test(`actual app pending ACK does not commit after ${kind} owner replacement`, () => {
    const h = makeHost(fixture(0, [14, 4])), oldSession = h.s, popup = oldSession.popup, pumpCalls = countPump(oldSession);
    h.c.advanceInput();
    if (kind === 'request') h.c.request = 2;
    if (kind === 'gate') h.c.gate.isCurrent = () => false;
    if (kind === 'session') h.c.session = fixture(0, [14, 7]);
    oldSession.tick();
    assert.equal(pumpCalls(), 0); assert.equal(oldSession.hasPendingNativeWaitAck(), false);
    assert.equal(oldSession.wait, 'popup'); assert.equal(oldSession.popup, popup, 'guard cancellation restores only the old closed descriptor');
    assert.equal(oldSession.delayTicks, 0); assert.equal(h.paints.length, 0);
    if (kind === 'session') { assert.equal(h.c.session.popup.type, 0); assert.equal(h.c.session.hasPendingNativeWaitAck(), false); }
  });
}

test('queued app ACK rejects session/request/gate replacement and an equal-id later popup sequence', () => {
  for (const change of ['session', 'sequence', 'request', 'gate']) {
    const h = makeHost(fixture(), { queued: true });
    h.c.dismissPopupOfType(0); assert.equal(h.actions.length, 1);
    if (change === 'session') h.c.session = fixture();
    if (change === 'sequence') h.c.sessionPopupSeq++;
    if (change === 'request') h.c.request = 2;
    if (change === 'gate') h.c.gate.isCurrent = () => false;
    h.actions[0](h.c.request);
    assert.notEqual(h.c.session.popup, null, change);
    assert.equal(h.c.session.popup.type, 0, change); assert.equal(h.c.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.notices.length, 0); assert.equal(h.paints.length, 0);
  }
});

test('a legitimate same-owner queued ACK still reserves once and waits for the natural tick', () => {
  for (const queue of ['popup-action', 'paint-busy']) {
    const h = makeHost(fixture(), { queued: queue === 'popup-action' }), pumpCalls = countPump(h.s);
    if (queue === 'popup-action') {
      h.c.dismissPopupOfType(0);
      assert.equal(h.actions.length, 1); assert.equal(h.s.popup.type, 0);
      h.actions[0](1); h.actions[0](1);
    } else {
      h.c.paintOwner.busy = () => true; h.c.advanceInput();
      assert.equal(h.c.pendingActions.length, 1); assert.equal(h.s.popup.type, 0);
      h.c.paintOwner.busy = () => false; h.c.pendingActions.shift().thunk(1);
    }
    assert.equal(h.s.popup, null); assert.equal(h.s.wait, 'popup');
    assert.equal(h.s.hasPendingNativeWaitAck(), true); assert.equal(h.c.sessionPopupSeq, 1);
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0); assert.equal(h.c.gameFrame, 10);
    h.c.frameLoop(155);
    assert.equal(pumpCalls(), 1); assert.equal(isRoomIdle(h.s.snapshot()), true);
    assert.equal(h.paints.length, 0); assert.equal(h.c.gameFrame, 0);
  }
});

test('pending ACK rejects a changed queue head, even if its id/pc are identical', () => {
  const s = fixture(0, [14, 4]), pumpCalls = countPump(s), original = s.funcQueue[0];
  s.requestPopupDismiss(() => true);
  s.funcQueue[0] = { ...original };
  s.tick();
  assert.equal(pumpCalls(), 0); assert.equal(s.hasPendingNativeWaitAck(), false);
  assert.equal(s.wait, 'popup'); assert.equal(s.popup, null, 'cancellation must not resurrect the obsolete descriptor into a replaced owner');
});

test('stale latch never restores or consumes a replaced descriptor or different wait', () => {
  for (const change of ['equal-id-popup', 'different-popup', 'delay']) {
    const s = fixture(), popup = s.popup, pumpCalls = countPump(s);
    s.requestPopupDismiss(() => true);
    // Synthetic owner-replacement projections, not a native input replay.
    const replacement = { ...popup, itemId: change === 'different-popup' ? 1 : popup.itemId };
    if (change === 'delay') { s.wait = 'delay'; s.delayTicks = 4; }
    else s.popup = replacement;
    s.tick();
    assert.equal(s.hasPendingNativeWaitAck(), false); assert.equal(pumpCalls(), 0);
    if (change === 'delay') { assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 3); assert.equal(s.popup, null); }
    else { assert.equal(s.wait, 'popup'); assert.equal(s.popup, replacement); assert.notEqual(s.popup, popup); }
  }
});

test('actual map initializer invalidates ACK without consuming a destination delay', () => {
  const s = fixture(0, [14, 4]); s.requestPopupDismiss(() => true);
  // Synthetic map lifecycle seam, not an input permitted while a popup waits.
  s.enterMap(2);
  assert.equal(s.hasPendingNativeWaitAck(), false); assert.equal(s.popup, null);
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 5);
  s.tick(); assert.equal(s.delayTicks, 4);
});

test('paint-busy advance thunk cannot retarget a new session/request or equal-id popup object', () => {
  for (const change of ['session', 'request', 'popup']) {
    const h = makeHost(fixture(0, [23, 0]));
    h.c.paintOwner.busy = () => true;
    h.c.advanceInput();
    assert.equal(h.c.pendingActions.length, 1); assert.equal(h.s.hasPendingNativeWaitAck(), false);
    const originalPopup = h.s.popup;
    if (change === 'session') h.c.session = fixture();
    if (change === 'request') h.c.request = 2;
    if (change === 'popup') {
      h.s.dismissPopup(); // explicit direct-API negative control creates a new equal-id descriptor
      assert.notEqual(h.s.popup, originalPopup); assert.equal(h.s.popup.itemId, originalPopup.itemId);
    }
    h.c.paintOwner.busy = () => false;
    h.c.pendingActions.shift().thunk(h.c.request);
    assert.notEqual(h.c.session.popup, null, change);
    assert.equal(h.c.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.c.sessionPopupSeq, 0, change); assert.equal(h.paints.length, 0, change);
  }
});

test('didRender, early RAF and paint/hidden/modal holds cannot consume an ACK', () => {
  for (const hold of ['early', 'paint', 'hidden', 'pause', 'minimap', 'quicksave']) {
    const h = makeHost(), pumpCalls = countPump(h.s);
    h.c.advanceInput(); h.s.didRender();
    if (hold === 'paint') h.c.paintOwner.busy = () => true;
    if (hold === 'hidden') h.c.appHidden = true;
    if (hold === 'pause') h.c.paused = true;
    if (hold === 'minimap') h.c.minimapController.isOpen = () => true;
    if (hold === 'quicksave') h.c.quickSaveOwnsInput = () => true;
    h.c.frameLoop(hold === 'early' ? 154 : 155);
    assert.equal(pumpCalls(), 0, hold); assert.equal(h.s.wait, 'popup', hold);
    assert.equal(h.s.hasPendingNativeWaitAck(), true, hold); assert.equal(h.paints.length, 0, hold);
  }
});

test('public direct dismissal remains immediate; native requests require a guard and Pack1', () => {
  const s = fixture(0, [14, 4]), pumpCalls = countPump(s);
  dismissAcquisition(s, catalogs, 0);
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4); assert.equal(pumpCalls(), 1);
  assert.equal(s.hasPendingNativeWaitAck(), false);
  const guarded = fixture();
  assert.throws(() => guarded.requestPopupDismiss(), /owner guard/);
  assert.equal(guarded.requestPopupDismiss(() => false), false); assert.equal(guarded.popup.type, 0);
  // Admission-only scope controls: Pack 2 owns its own RoP2GameSession ACK path;
  // Pack 1 GameSession rejects non-Pack1 gamePack ids while direct dismissal stays immediate.
  const pack2 = new RoP2GameSession({
    mapsJson: { maps: [map(900, [31, 0])] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } }, gamePack: ROP2_PACK,
  });
  pack2.loadMap(900);
  assert.equal(pack2.wait, 'popup');
  assert.equal(pack2.requestPopupDismiss(() => true), true);
  for (const id of [3, 4]) {
    const other = fixture(0, [14, 4]); other.gamePack = { ...other.gamePack, id };
    assert.throws(() => other.requestPopupDismiss(() => true), /Pack1/);
    assert.equal(other.popup.type, 0); assert.equal(other.hasPendingNativeWaitAck(), false);
    dismissAcquisition(other, catalogs, 0);
    assert.equal(other.wait, 'delay'); assert.equal(other.delayTicks, 4);
  }
});

test('type5/6 descriptors are not acquisition identities or validated acquisition ACKs', () => {
  for (const type of [5, 6]) {
    const s = fixture(); s.popup = { ...s.popup, type };
    const before = s.popup;
    assert.equal(acquisitionIdentityOf(before), null);
    assert.throws(() => dismissAcquisition(s, catalogs, type, { nativeOwner: () => true }), /unknown popup type/);
    assert.throws(() => s.requestPopupDismiss(() => true), /popup type/);
    assert.equal(s.popup, before); assert.equal(s.wait, 'popup'); assert.equal(s.hasPendingNativeWaitAck(), false);
  }
});

test('wrong facade type cannot close a live descriptor or enqueue a native ACK', () => {
  const s = fixture(2), popup = s.popup;
  assert.throws(() => dismissAcquisition(s, catalogs, 0, { nativeOwner: () => true }), /not 0/);
  assert.equal(s.popup, popup); assert.equal(s.hasPendingNativeWaitAck(), false);
});

test('duplicate native request cannot replace the captured descriptor/guard', () => {
  const s = fixture(0, [14, 4]);
  const guard = () => true;
  assert.equal(s.requestPopupDismiss(guard), true);
  const ack = s.nativeWaitAck;
  assert.equal(s.requestPopupDismiss(() => false), false);
  assert.equal(s.nativeWaitAck, ack); assert.equal(s.nativeWaitAck.isCurrentOwner, guard);
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4);
});
});

// --- tests/rop1-quit-completing-touch.test.js ---
await __suiteDescribe("rop1-quit-completing-touch", async () => {
  const parse = __imp_1_parse;
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['quitMenuSave', 'processNativeQuitSaveRender', 'handleNativeMenuPointer',
  'secondaryTouchAt', 'secondaryRenderPoint', 'buildSecondaryPlan', 'commitSecondaryRenderPoint',
  'commitMenuComposition', 'runSecondaryEffect', 'itemNoticeKeyDecision'].map(name => {
  const n = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(n, name); return source.slice(...n.range);
}).join('\n');
function fixture() {
  const menu = createNativeMenu(); menu.open(4);
  const owner = model.createMenuOwner('quit-touch');
  const target = { owner, kind: 'quit', phase: 'ingame', detail: null, renderPoint: null,
    leaf: model.createQuitMenu({ owner, selectedIndex: 1 }) };
  const writes = [], notices = [];
  const c = vm.createContext({ ...model, quitMenuPlan, choiceTabAvailable,
    GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    session: { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0 }) }, request: 1,
    screen: 'game', paused: false, halt: false, mg: null, gate: { isCurrent: t => t === 1 },
    pendingNativeQuitSave: null, quitSaveGen: 0, QUICK_SLOT: 'quick',
    timerRun: {}, localStorage: {}, fingerprint: 'test', playtimeMs: 123,
    canSaveAt: () => ({ ok: true }), pauseTimer() {}, timerRemainingMs: () => 5000,
    mapTitleText: () => 'map', saveGame(...args) { writes.push(args); },
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    menuAcquireQueue: [], menuAcquireGen: 0, admittedCharSelRender: null,
    menuUiText: id => `RTGM${id}`, syncChrome() {}, requestMenuPaint() {}, requestTitlePaint() {},
    ensureSavingCommit: async () => true, notify() {}, lastPanelSig: null,
    handleMenuEffect() {}, nativeTitleReturnOwnsInput: () => false,
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    paintNativeMenu() {}, quitRowLabels: () => Array(31).fill('label'),
    assertSecondaryArtReady() {}, secondaryCanvasAdapter() {}, paintPlan() {},
    stampMenuPaintIdentity() {}, renderer: { present() {} },
    describeCommonNoticeDraw: ({ text }) => ({ text }),
    paintCommonNotice(_renderer, plan) { notices.push(plan.text); },
  });
  vm.runInContext(functions, c);
  const paint = () => c.commitMenuComposition({ ...menu.snapshot(), tab: 4,
    acquire: null, acquireGen: 0, acquireHead: null, secondary: target, assets: {}, texts: {}, ops: {},
    notice: menu.snapshot().notice ? { text: menu.snapshot().notice } : null,
    secondaryPre: { status: 'ready', live: owner, groups: {} } }, 1, true);
  return { c, menu, target, writes, notices, paint };
}

// Approved ROP1-B20 (S06-07): secondaryTouchAt keeps the first X>=0 render point.
test('Approved ROP1-B20 (S06-07): secondaryTouchAt keeps pending X=0', () => {
  const h = fixture();
  h.c.secondaryTouchAt(0, 40);
  h.c.secondaryTouchAt(120, 200);
  assert.deepEqual({ ...h.target.renderPoint }, { x: 0, y: 40 });
});

// QuitMenu_Render 0x5bbe4 calls ProcessSave BEFORE drawBg(1) 0x5bbf0.
// ProcessSave 0x5b90c..0x5b924 writes once and installs step1/DONE;
// drawBg 0x5bb18 checks the retained point, checkTouchPoint 0x5ba74
// first calls KeyPressForSave, and Select(1) 0x5b9e8..0x5ba08 clears it.
// Approved ROP1-B25 (S08-V01): the port drops step2 touch rather than retaining it into DONE.
test('ROP1-B25 (S08-V01): a touch queued in step2 does not dismiss DONE in the completing render', async () => {
  for (const point of [{ x: 10, y: 10 }, { x: 20, y: 100 }, { x: 230, y: 390 }]) {
    const h = fixture(); await h.c.quitMenuSave();
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    assert.equal(h.writes.length, 0);
    h.c.handleNativeMenuPointer(point);
    assert.equal(h.target.renderPoint, null, 'step2 touch is consumed without being retained into DONE');
    h.c.handleNativeMenuPointer({ x: 70, y: 125 });
    assert.equal(h.target.renderPoint, null, 'further step2 touch is also not retained');
    h.c.processNativeQuitSaveRender(1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done');
    assert.equal(h.paint(), 'painted');
    assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'DONE remains visible after completing render');
    assert.deepEqual(h.notices, ['RTGM29', 'RTGM30'], 'both saving and done notices are presented');
    // A new touch after DONE is presented dismisses it
    h.c.handleNativeMenuPointer(point);
    assert.deepEqual({ ...h.target.renderPoint }, point, 'touch during DONE is latched');
    assert.equal(h.paint(), 'painted');
    assert.equal(h.menu.snapshot().notice, null, 'DONE is dismissed by new touch');
    assert.equal(h.target.renderPoint, null);
    assert.equal(h.menu.snapshot().tab, 4, 'save acknowledgement wins over tab/cancel coordinates');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.writes.length, 1);
  }
});

test('S08-V01: keys during SAVING and touches consumed by the first render do not dismiss later DONE', async () => {
  for (const earlyTouch of [false, true]) {
    const h = fixture(); await h.c.quitMenuSave();
    if (earlyTouch) h.c.handleNativeMenuPointer({ x: 10, y: 10 });
    assert.equal(h.c.itemNoticeKeyDecision('save-saving', 'confirm'), 'consume');
    h.menu.confirm(); assert.equal(h.menu.snapshot().noticeKind, 'save-saving');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    assert.equal(h.writes.length, 1);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done');
    assert.deepEqual(h.notices, ['RTGM29', 'RTGM30']);
  }
});

// S08-R4-03: QuitMenu_OnMsgMenu 0x5b80c -> MainFrame_ElementPointXY 0x4df7c
// installs MainFrame_setTouchPoint 0x4df0c on DOWN.
// After save reaches step1 (RTGM30 / save-done), a new DOWN anywhere in the game
// view latches its guest point. QuitMenu_Render 0x5bbe0 calls drawBg 0x5bae8,
// which checks MainFrame_isTouchState 0x4e014 -> QuitMenu_checkTouchPoint 0x5ba68 ->
// QuitMenu_KeyPressForSave 0x5ba1c -> QuitMenu_Select(1) 0x5b958 (clears
// popup/step1 to 0). The next Render clears DONE even while the finger is held.
test('S08-R4-03: DOWN during DONE latches point and QuitMenu Render clears DONE while held; release is inert', async () => {
  const h = fixture();
  await h.c.quitMenuSave();
  h.c.processNativeQuitSaveRender(1);
  assert.equal(h.paint(), 'painted');
  h.c.processNativeQuitSaveRender(1);
  assert.equal(h.paint(), 'painted');
  assert.equal(h.writes.length, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  assert.deepEqual(h.notices, ['RTGM29', 'RTGM30']);

  // 1. A new DOWN arrives anywhere (e.g. 120, 200) while DONE is showing.
  // It latches secondary.renderPoint; notice remains active before Render.
  h.c.handleNativeMenuPointer({ x: 120, y: 200 });
  assert.deepEqual({ ...h.target.renderPoint }, { x: 120, y: 200 }, 'DOWN latches point for QuitMenu Render');
  assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'DONE popup is NOT dismissed prematurely outside Render');

  // A repeated touch while finger held does not overwrite first point
  h.c.handleNativeMenuPointer({ x: 230, y: 390 });
  assert.deepEqual({ ...h.target.renderPoint }, { x: 120, y: 200 }, 'first positive-X point retained');

  // 2. Scheduled QuitMenu Render consumes the point and clears DONE while finger is held
  assert.equal(h.paint(), 'painted');
  assert.equal(h.target.renderPoint, null, 'point consumed by QuitMenu Render');
  assert.equal(h.menu.snapshot().notice, null, 'DONE popup cleared by QuitMenu Render');
  assert.equal(h.menu.snapshot().tab, 4, 'remains on tab 4 (save ack takes priority over tab coordinates)');

  // Subsequent render draws the normal QuitMenu without notice popup
  assert.equal(h.paint(), 'painted');
  assert.equal(h.menu.snapshot().notice, null);
});
});

// --- tests/rop1-quit-save-render-phase.test.js ---
await __suiteDescribe("rop1-quit-save-render-phase", async () => {
// Controlled actual app functions and actual menu receipt producer.
// This does not execute the APK or claim pixel/physical-timer parity.

const source = readFileSync(resolve(__TESTS_DIR, '../src/app.js'), 'utf8');
const actual = extractHostFunctions(source, ['quitMenuSave', 'ensureSavingCommit',
  'processNativeQuitSaveRender', 'renderGame', 'composeMenuFrame', 'commitMenuComposition',
  'commitSecondaryRenderPoint']).source;
const noop = () => {};
function fixture(pack = 1) {
  const nativeMenu = createNativeMenu(); nativeMenu.open(4);
  const logs = { writes: [], paints: [], notices: [], errors: [], frameErrors: [] }, sleepers = [];
  const control = { failPaint: false, failWrite: false, busy: false, beforeCommit: null };
  let now = 1000;
  const snap = { mapId: 0, wait: null, error: null, skipping: false };
  const session = { gamePack: { id: pack }, snapshot: () => ({ ...snap }), nativeCursorInput: false,
    hasPendingNativeWaitAck: () => false,
    didRender: () => { throw new Error('Quit Render must not advance VM'); } };
  const c = vm.createContext({ console: { error: err => logs.errors.push(err) }, session, nativeMenu, request: 7,
    screen: 'game', paused: false, mg: null, halt: null, GAME_PACK: { id: pack },
    minimapController: { isOpen: () => false },
    secondary: { kind: 'quit', owner: {} }, quitSaveGen: 0, pendingNativeQuitSave: null,
    playtimeMs: 359999001, fingerprint: 'unit', QUICK_SLOT: 'quick', localStorage: {},
    timerRun: { running: false }, Date: { now: () => now },
    sleepMs: () => new Promise(resolve => sleepers.push(resolve)),
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null, lastGeometry: null,
    lastSnap: session.snapshot(), gameFrame: 8, quickSaveState: null, pendingActions: [],
    gate: { isCurrent: token => token === c.request },
    canSaveAt: () => ({ ok: true }), menuUiText: (_id, fallback) => fallback,
    pauseTimer: noop, syncChrome: noop, requestMenuPaint: noop, timerRemainingMs: () => 0,
    mapTitleText: () => 'unit room', notify: message => logs.notices.push(message),
    saveGame: (_storage, _slot, savedSession, options) => {
      logs.writes.push({ savedSession, options, frame: c.gameFrame, livePlaytime: c.playtimeMs });
      if (control.failWrite) throw new Error('controlled I/O failure');
    },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    buildSceneState: () => ({ map: null, face: null, timer: null, placedAdvances: [] }),
    nativeMenuArtAvailable: () => true, syncChoiceOwner: () => null, INSPECT: false,
    paintOwner: { busy: () => control.busy,
      begin: () => { if (control.busy) return false; control.busy = true; return true; },
      isOwner: token => token === c.request && control.busy,
      finish: () => { control.busy = false; } },
    renderer: { render: async () => ({ status: 'painted' }), present: noop },
    preflightMenuComposition: async (_token, menu) => ({ status: 'ready', prepared: {
      epoch: menu.epoch, rev: menu.rev, tab: menu.tab, acquireGen: 0, acquireHead: null,
      secondary: c.secondary, notice: { text: menu.notice }, ops: {}, assets: {}, texts: {},
    } }),
    paintNativeMenu: () => {
      if (control.beforeCommit) control.beforeCommit();
      if (control.failPaint) throw new Error('controlled paint failure');
    },
    paintCommonNotice: (_renderer, notice) => logs.paints.push({ text: notice.text, frame: c.gameFrame }),
    stampMenuPaintIdentity: noop,
    beginOverviewMenuRender: () => true,
    showFrameError: (message, options) => logs.frameErrors.push({ message, options }),
  });
  vm.runInContext(actual, c);
  return { c, logs, control, session, nativeMenu, snap, sleepers,
    start: () => c.quitMenuSave(),
    async frame(scheduled = true) {
      if (scheduled) c.gameFrame++;
      await c.renderGame(c.request, null, scheduled);
    },
    wake: () => {
      assert.equal(sleepers.length, pack === 1 ? 0 : 1,
        'Pack1 QuitMenu_ProcessSave has no wall watchdog; other packs retain ensureSavingCommit');
      if (pack !== 1) sleepers.shift()();
    },
    timeout: () => {
      now += 2100;
      assert.equal(sleepers.length, pack === 1 ? 0 : 1);
      if (pack !== 1) sleepers.shift()();
    },
  };
}

test('Pack1 callback3 / first scheduled Render2 / next Render1 writes once using actual paint receipt', async () => {
  const h = fixture(), pending = h.start();
  assert.equal(h.c.pendingNativeQuitSave.phase, 3); assert.equal(h.logs.writes.length, 0);
  await h.frame(false); assert.equal(h.c.pendingNativeQuitSave.phase, 3);
  await h.frame();
  assert.equal(h.c.pendingNativeQuitSave.phase, 2); assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.menuPaintIdentity.seq, 1, 'actual commitMenuComposition stamped the receipt');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.equal(h.logs.paints[0].text, '저장 중');
  h.wake(); await pending;
  assert.equal(h.logs.writes.length, 0, 'same-Render async receipt completion never writes');
  await h.frame(false); assert.equal(h.logs.writes.length, 0);
  await h.frame();
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].frame, 10);
  assert.equal(h.logs.writes[0].livePlaytime, 359999000);
  assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
  assert.equal(h.c.pendingNativeQuitSave, null);
  await h.frame(); assert.equal(h.logs.writes.length, 1);
});

test('Pack1 next Render can commit before watchdog wakes; retired waiter cannot acknowledge DONE', async () => {
  const h = fixture(), pending = h.start(); await h.frame(); await h.frame();
  assert.equal(h.logs.writes.length, 1); h.wake(); await pending;
  assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
});

test('repeat save callback and busy/non-scheduled paints do not consume native save phase', async () => {
  const h = fixture(), pending = h.start(), owner = h.c.pendingNativeQuitSave;
  await h.start(); assert.equal(h.c.pendingNativeQuitSave, owner);
  h.control.busy = true; await h.frame(); assert.equal(owner.phase, 3);
  h.control.busy = false; await h.frame(false); assert.equal(owner.phase, 3);
  await h.frame(); h.wake(); await pending; await h.frame();
  assert.equal(h.logs.writes.length, 1);
});

test('failed SAVING paint creates no receipt; wall time preserves RAM and storage without retiring Render state', async () => {
  const h = fixture(), pending = h.start(); h.control.failPaint = true;
  await h.frame(); await h.frame();
  assert.equal(h.c.menuPaintIdentity.seq, 0); assert.equal(h.logs.writes.length, 0);
  assert.equal(h.c.playtimeMs, 359999001); h.timeout(); await pending;
  assert.equal(h.c.pendingNativeQuitSave.phase, 2, 'Pack1 QuitMenu_ProcessSave advances only on Render, never wall timeout');
  assert.equal(h.logs.writes.length, 0); assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  assert.ok(h.logs.notices.some(x => x.includes('controlled paint failure')));
});

test('failed first paint followed by successful saving paint still waits for a later scheduled Render', async () => {
  const h = fixture(), pending = h.start(); h.control.failPaint = true; await h.frame();
  h.control.failPaint = false; await h.frame();
  assert.equal(h.logs.writes.length, 0); assert.equal(h.c.menuPaintIdentity.seq, 1);
  h.wake(); await pending; await h.frame(); assert.equal(h.logs.writes.length, 1);
});

for (const [name, change] of [
  ['request', h => { h.c.request++; }],
  ['generation', h => { h.c.quitSaveGen++; }],
  ['session', h => { h.c.session = { ...h.session }; }],
  ['Quit owner', h => { h.c.secondary = { kind: 'quit', owner: {} }; }],
  ['epoch', h => { h.nativeMenu.close(); h.nativeMenu.open(4); }],
  ['revision', h => h.nativeMenu.showNotice('replacement', 'leaf', 'general', 80)],
  ['map', h => { h.snap.mapId = 1; }],
  ['timer', h => { h.c.timerRun = { running: false }; }],
]) test(`stale ${name} cannot write or let the old watchdog alter its replacement`, async () => {
  const h = fixture(), pending = h.start(); await h.frame(); change(h);
  const before = h.nativeMenu.snapshot();
  h.c.processNativeQuitSaveRender(h.c.request); h.wake(); await pending;
  assert.equal(h.logs.writes.length, 0); assert.equal(h.c.playtimeMs, 359999001);
  assert.deepEqual(h.nativeMenu.snapshot(), before);
});

test('storage failure caps RAM before I/O, consumes once, and cannot show false DONE', async () => {
  const h = fixture(), pending = h.start(); await h.frame(); h.wake(); await pending;
  h.control.failWrite = true; await h.frame(); await h.frame();
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].livePlaytime, 359999000);
  assert.equal(h.c.playtimeMs, 359999000); assert.equal(h.c.pendingNativeQuitSave, null);
  assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  // S24-04 + S15-04: Pack 1 reports the fixed Korean sentence in #status and the
  // resave-quit frame-error panel while logging the raw exception to console.error.
  assert.ok(h.logs.notices.some(x => x.includes('저장을 실패했습니다.')));
  assert.deepEqual(JSON.parse(JSON.stringify(h.logs.frameErrors)), [{
    message: '저장을 실패했습니다.',
    options: { retryAction: 'resave-quit', showContinue: true },
  }]);
  assert.ok(h.logs.errors.some(e => /controlled I\/O failure/.test(String(e?.message ?? e))));
});

test('other pack retains async receipt-driven save without a second scheduled Render or cap', async () => {
  const h = fixture(2), pending = h.start();
  assert.equal(h.c.pendingNativeQuitSave, null); await h.frame();
  assert.equal(h.logs.writes.length, 0); h.wake(); await pending;
  assert.equal(h.logs.writes.length, 1); assert.equal(h.logs.writes[0].frame, 9);
  assert.equal(h.logs.writes[0].livePlaytime, 359999001);
});
});

// --- tests/rop1-quit-title-loader-boundary.test.js ---
await __suiteDescribe("rop1-quit-title-loader-boundary", async () => {
  const parse = __imp_0_parse;
// Controlled actual-host scheduling regression, not an APK replay or pixel proof.
// Native loader5 evidence: Quit key holds the prior picture; the next Process
// installs MenuFrame and its same Render paints main animation 0 exactly once.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydown = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.equal(keydown.length, 1);
const callback = keydown[0].expression.arguments[1];
const noop = () => {};
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

function fixture(pack = 1) {
  let now = 123430, scheduled = null, busy = false;
  const logs = { paints: [], splash: [], releases: [], music: [], writes: [], errors: [], invalidations: 0 };
  const owner = { isLive: () => true };
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 17, wait: null }) };
  const menu = createNativeMenu(); menu.open(4);
  const c = {
    GAME_PACK: { id: pack }, session, request: 7, screen: 'game',
    secondary: { kind: 'quit', phase: 'ingame', owner, leaf: createQuitMenu({ selectedIndex: 3 }) },
    pendingNativeTitleReturn: null, nativeMenu: menu, pendingNativeQuickSave: null, pendingNativeQuitSave: null,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, menuRepaintWanted: null,
    pendingActions: [], quickSaveGen: 0, quickSaveState: null, halt: null, paused: false,
    appHidden: false, mg: null, lastSnap: session.snapshot(), gameFrame: 20,
    gameTickMs: 55, lastTick: 123430, lastMenuTick: 123430, lastPlaytimeTick: 123430,
    menuTickCount: 0, MENU_CADENCE_MS: 50, TITLE_CADENCE_MS: 50,
    titleFrame: 0, TITLE_FRAME_COUNT: 41, playtimeMs: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 598900, minutes: 10 },
    titleMenu: null, pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, titleMount: null, titleMountSig: null, titleLayer: null,
    rankingOverlay: null, exitOverlay: null, titlePaintBusy: false, titlePaintWanted: false,
    titleCheckpoint: null, pendingFreshCommit: null, deletedCheckpointPreview: null,
    retainedNativeUseData: null, lastPanelSig: null, lastPlacedMapId: 17,
    lastDialogueKey: null, revealShown: 0, armedUseSlot: null, armedCombineSlot: null,
    transferDraft: null, useCursorArmed: false, INSPECT: false,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    catalogs: {}, linkedText: {}, localStorage: {}, fingerprint: 'fixture',
    Date: { now: () => now },
    gate: { issue: () => c.request + 1, isCurrent: token => token === c.request },
    paintOwner: { busy: () => busy, reset: () => { busy = false; } },
    minimapController: { isOpen: () => false, forceClose: noop },
    renderer: { invalidate: () => { logs.invalidations += 1; }, present: noop }, createNativeTitleMenu, isNativeActivatableTarget, quitKey, menuQueueEntryValid,
    chooseTitleCheckpoint: () => null, currentProfileSafe: () => [],
    nativeUseDataForSession: () => [-1, -1, -1],
    detachChoiceOwner: () => logs.releases.push('choice'),
    portraits: { reset: () => logs.releases.push('portraits') },
    placedSprites: { reset: () => logs.releases.push('placed') },
    stopTimer: () => { logs.releases.push('timer'); c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }; },
    destroyMinigame: () => logs.releases.push('minigame'),
    closeSecondary: () => { if (c.secondary) logs.releases.push('secondary'); c.secondary = null; },
    clearMenuDrafts: noop, ensureNativeMenuLayer: () => null, ensureTitleLayer: () => null,
    syncChrome: noop, syncTitleLayer: noop, refreshTitleMount: noop,
    hideFrameError: noop, notify: noop, syncTitleDestinationMusic: noop,
    ensureTrack: (track, token) => logs.music.push({ track, token }),
    resolveTitleArt: () => ({}),
    buildTitleMenuPlan: state => ({ owner: state.owner, revision: state.revision,
      view: state.view, anim: state.anim, ops: [] }),
    prepareAndPaintMenu: async (_renderer, _assets, plan) => {
      logs.paints.push({ clock: now, view: plan.view, anim: plan.anim, frame: c.gameFrame });
      return 'painted';
    },
    drawTitle: async () => { logs.splash.push(now); },
    renderGame: async () => { logs.paints.push({ clock: now, view: 'quit', frame: c.gameFrame }); },
    saveGame: () => logs.writes.push(now),
    quitMenuSave: async () => { logs.writes.push(now); },
    requestAnimationFrame: fn => { scheduled = fn; return 1; },
    reportError: error => logs.errors.push(error),
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    revalidateMenuOwnership: noop, advanceOwner: noop, restampState: state => state,
    pack1InputLive: () => true,
    beginOverviewMenuRender: () => true,
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source, [
    'secondaryQuitAction', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'backToTitle', 'frameLoop', 'nextTickAnchor',
    'buildTitleMenu', 'closeTitleMenuSilent', 'closeNativeMenuSilent',
    'dispatchTitleKey', 'handleTitleIntent', 'requestTitlePaint', 'paintTitleMenuOverlay',
    'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
    'secondaryKey', 'secondaryKeyCode', 'runSecondaryEffect', 'requestMenuPaint', 'keyActionFor', 'isEditableKeyTarget', 'takeOwnedAction',
  ]).source, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(callback.start, callback.end)})`, c);
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, menu, owner, logs,
    setBusy: value => { busy = value; },
    setTime: value => { now = value; },
    async frame(value) {
      now = value; assert.equal(typeof scheduled, 'function');
      const fn = scheduled; scheduled = null; fn(value); await settle();
      assert.deepEqual(logs.errors, []);
    },
    key(value = 'Enter', code = 'Enter') {
      const event = { key: value, code, target: { tagName: 'BODY' }, repeat: false,
        cancelable: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event); return event;
    },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function actualComposition(h) {
  const c = h.c, effects = { room: 0, menu: 0, assetStarts: 0 };
  // Actual render/renderScene/invalidate generation logic, with asset and visible
  // drawing boundaries doubled; no pixel/asset fidelity claim in this fixture.
  const renderer = new Renderer({ getContext: () => ({}) });
  renderer.resolveSceneAssets = async () => { effects.assetStarts += 1; return {}; };
  renderer.paintComposedScene = () => { effects.room += 1; return { status: 'painted', geometry: null }; };
  const snapshot = h.menu.snapshot();
  const prepared = { epoch: snapshot.epoch, rev: snapshot.rev, tab: snapshot.tab,
    acquireGen: 0, acquireHead: null, secondary: c.secondary, ops: [], assets: {}, texts: [] };
  Object.assign(c, { renderer, menuAcquireGen: 0, menuAcquireQueue: [], menuPaintIdentity: { seq: 0 },
    stampMenuPaintIdentity: noop, nativeMenuArtAvailable: () => true,
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    paintNativeMenu: () => { effects.menu += 1; },
    buildSceneState: () => ({ screen: 'scene', face: null, placedAdvances: [] }),
    preflightMenuComposition: async () => ({ status: 'ready', prepared }),
    pauseWithBoundary: error => { throw error; },
  });
  h.session.hasPendingNativeWaitAck = () => false;
  vm.runInContext(extractHostFunctions(source, [
    'renderGame', 'composeMenuFrame', 'commitMenuComposition', 'createPaintOwner', 'processNativeQuitSaveRender',
    'commitSecondaryRenderPoint',
  ]).source, c);
  c.paintOwner = c.createPaintOwner();
  return { effects, renderer, prepared };
}

test('Pack1 Quit callback reserves loader5 without teardown, save, or any paint', async () => {
  const h = fixture(), secondary = h.c.secondary;
  h.c.secondaryKey('confirm'); await settle();
  assert.ok(h.c.pendingNativeTitleReturn);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, h.session);
  assert.equal(h.c.secondary, secondary);
  assert.equal(h.c.gameFrame, 20);
  assert.equal(h.logs.invalidations, 1, 'retire old asynchronous draws without releasing resources');
  assert.equal(h.menu.isOpen(), true);
  assert.deepEqual(h.logs.releases, []);
  assert.deepEqual(h.logs.writes, []);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.splash, []);
});

test('Pack1 loader5 next Process installs and paints main once, then NewGame preserves its label counter', async () => {
  const h = fixture(); h.c.secondaryKey('confirm');
  await h.frame(123479);
  assert.equal(h.c.screen, 'game');
  assert.deepEqual(h.logs.paints, []);
  await h.frame(123485);
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null);
  assert.equal(h.c.secondary, null);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.gameFrame, 21);
  assert.equal(h.c.titleMenu.state.view, 'main');
  assert.equal(h.c.titleMenu.state.anim, 1);
  assert.deepEqual(h.logs.paints, [{ clock: 123485, view: 'main', anim: 0, frame: 21 }]);
  assert.deepEqual(h.logs.splash, []);
  assert.deepEqual(h.logs.writes, []);
  h.c.dispatchTitleKey('ok'); await settle();
  assert.equal(h.c.titleMenu.state.view, 'new');
  assert.equal(h.c.titleMenu.state.anim, 1);
  assert.equal(h.logs.paints.length, 1);
  await h.frame(123540);
  assert.equal(h.c.titleMenu.state.anim, 2);
  assert.deepEqual(h.logs.paints.map(p => [p.view, p.anim]), [['main', 0], ['new', 1]]);
});

test('Pack1 loader5 consumes later raw keys without replacing or dispatching the reserved owner', async () => {
  const h = fixture(); h.c.secondaryKey('confirm');
  const pending = h.c.pendingNativeTitleReturn, leaf = h.c.secondary.leaf;
  for (const [key, code] of [['Enter', 'Enter'], ['0', 'Digit0'], ['Escape', 'Escape']]) h.key(key, code);
  assert.equal(h.c.pendingNativeTitleReturn, pending);
  assert.equal(h.c.secondary.leaf, leaf);
  assert.equal(h.c.gameFrame, 20);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.writes, []);
  await h.frame(123485);
  assert.equal(h.logs.paints.length, 1);
});

test('Pack1 loader5 rejects previously valid menu and ordinary paint-drain actions', () => {
  const h = fixture(), menu = h.menu.snapshot();
  const menuEntry = { menuOwned: true, session: h.session, epoch: menu.epoch, rev: menu.rev };
  const ordinaryEntry = { menuOwned: false };
  assert.equal(h.c.takeOwnedAction(menuEntry), menuEntry);
  assert.equal(h.c.takeOwnedAction(ordinaryEntry), ordinaryEntry);
  h.c.secondaryKey('confirm');
  assert.ok(h.c.pendingNativeTitleReturn);
  assert.equal(h.c.takeOwnedAction(menuEntry), null);
  assert.equal(h.c.takeOwnedAction(ordinaryEntry), null);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.writes, []);
});

test('Pack1 loader5 blocks an actual menu composition released from pending preflight', async () => {
  const h = fixture(), { effects } = actualComposition(h), pending = deferred();
  h.c.preflightMenuComposition = () => pending.promise;
  const draw = h.c.renderGame(h.c.request, null, true);
  assert.equal(h.c.paintOwner.busy(), true);
  h.c.secondaryQuitAction(3);
  pending.resolve({ status: 'ready', prepared: {} });
  await draw;
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.deepEqual(effects, { room: 0, menu: 0, assetStarts: 0 });
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('Pack1 loader5 invalidates an actual Renderer scene waiting for assets', async () => {
  const h = fixture(), { effects, renderer } = actualComposition(h), pending = deferred(), entered = deferred();
  renderer.resolveSceneAssets = () => { effects.assetStarts += 1; entered.resolve(); return pending.promise; };
  const draw = h.c.renderGame(h.c.request, null, true);
  await entered.promise;
  const generation = renderer.generation;
  h.c.secondaryQuitAction(3);
  assert.equal(renderer.generation, generation + 1, 'actual callback calls actual Renderer.invalidate');
  pending.resolve({});
  await draw;
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.deepEqual(effects, { room: 0, menu: 0, assetStarts: 1 });
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('Pack1 loader5 rejects a previously valid direct menu commit without a receipt', () => {
  const h = fixture(), { effects, prepared } = actualComposition(h);
  assert.equal(h.c.commitMenuComposition(prepared, h.c.request), 'painted');
  assert.equal(effects.menu, 1);
  assert.equal(h.c.menuPaintIdentity.seq, 1);
  h.c.secondaryQuitAction(3);
  assert.equal(h.c.commitMenuComposition(prepared, h.c.request), 'stale');
  assert.equal(effects.menu, 1);
  assert.equal(h.c.menuPaintIdentity.seq, 1);
});

for (const [kind, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['session', h => { h.c.session = { ...h.session }; }],
  ['secondary owner', h => { h.c.secondary = { ...h.c.secondary, owner: { isLive: () => true } }; }],
]) test(`Pack1 loader5 cannot retire a replacement ${kind}`, async () => {
  const h = fixture(); h.c.secondaryKey('confirm'); replace(h);
  const session = h.c.session, secondary = h.c.secondary;
  await h.frame(123485);
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, session);
  assert.equal(h.c.secondary, secondary);
  assert.deepEqual(h.logs.releases, []);
  assert.equal(h.logs.paints.filter(p => p.view !== 'quit').length, 0, 'replacement may paint its own menu, never stale title');
  assert.deepEqual(h.logs.splash, []);
});

test('other packs retain immediate Quit-to-title ownership instead of reserving loader5', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack); h.c.secondaryQuitAction(3); await settle();
    assert.equal(h.c.pendingNativeTitleReturn, null);
    assert.equal(h.c.screen, 'title');
    assert.equal(h.c.session, null);
    assert.equal(h.c.titleMenu.state.view, 'main');
    assert.equal(h.logs.splash.length, 1);
    assert.deepEqual(h.logs.writes, []);
    assert.deepEqual(h.logs.errors, []);
  }
});
});

// --- tests/rop1-r30-b335-item-spacing.test.js ---
await __suiteDescribe("rop1-r30-b335-item-spacing", async () => {
/**
 * Approved ROP1-B335 (S11-R30-03, round 30): item names, item descriptions,
 * the empty-slot label and the saw line join words the game spaces elsewhere.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemData_getName 0x4a8cc
 * (CSV_getText(0,id,4,0)), ItemData_getDsc 0x4a8b8 (CSV_getText(0,id,4,1)),
 * drawDscBox 0x4adfc getLinkedText(0,5) and EventMgr_getString 0x35280 all
 * serve shipped text verbatim. The shipped rows join verb-modifier /
 * adnominal words ('초바른 장갑', '이빠진 톱', '치약바른 칫솔', '빈상자',
 * '빈슬롯', '붉은빛깔이 돈다', '푸른빛깔이 돈다', '이빠진 톱이긴 하지만')
 * while the game's other texts write '이 빠진' (6x) and '빈 상자' (3x).
 * The port serves the standard spacing for exactly the approved rows and
 * the map 1 string 6 only; '아이템가방' stays as shipped.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const rawName = (id) => raw.groups['0'].rows[id].name;
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B335 (S11-R30-03): item names serve the spaced standard on every surface', () => {
  const cases = [
    [6, '초바른 장갑', '초 바른 장갑'],
    [7, '이빠진 톱', '이 빠진 톱'],
    [11, '치약바른 칫솔', '치약 바른 칫솔'],
    [16, '빈상자', '빈 상자'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(rawName(id), shipped, `item ${id} raw keeps ${shipped}`);
    assert.equal(getItemName(catalogs, id), standard, `item ${id} serves ${standard}`);
    assert.ok(!getItemName(catalogs, id).includes(shipped), `item ${id} drops ${shipped}`);
    assert.ok(textWidth(standard) <= 117, `item ${id} name '${standard}' fits the 117px acquisition box`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.subject, standard, `item ${id} acquisition popup serves ${standard}`);
  }
  assert.equal(ITEM_NAMES[6], '초 바른 장갑', 'routes ITEM_NAMES 6 follows the catalog');
  assert.equal(ITEM_NAMES[7], '이 빠진 톱', 'routes ITEM_NAMES 7 follows the catalog');
  assert.equal(ITEM_NAMES[11], '치약 바른 칫솔', 'routes ITEM_NAMES 11 follows the catalog');
  assert.equal(ITEM_NAMES[16], '빈 상자', 'routes ITEM_NAMES 16 follows the catalog');
});

test('ROP1-B335 (S11-R30-03): item descriptions serve the spaced standard', () => {
  const cases = [
    [7, '오래되어 이빠진 톱', '오래되어 이 빠진 톱'],
    [67, '약간 파손된 칩. 붉은빛깔이 돈다.', '약간 파손된 칩. 붉은 빛깔이 돈다.'],
    [68, '약간 파손된 칩. 푸른빛깔이 돈다.', '약간 파손된 칩. 푸른 빛깔이 돈다.'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(rawDsc(id), shipped, `item ${id} raw keeps the joined form`);
    assert.equal(getItemDsc(catalogs, id), standard, `item ${id} serves ${standard}`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.text, standard, `item ${id} popup serves the corrected description`);
  }
  // The detail-box shape at width 218 is unchanged (one line before and after).
  for (const [id, , standard] of cases) {
    const fit = (text) => textModule.layoutText(text, { font, width: 218, maxLines: 32, packId: 1 });
    const before = fit(rawDsc(id));
    const after = fit(standard);
    assert.equal(after.pages.length, before.pages.length, `item ${id} dsc page count unchanged`);
    assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), `item ${id} dsc lines unchanged`);
  }
});

test('ROP1-B335 (S11-R30-03): the empty-slot detail serves 빈 슬롯', () => {
  assert.equal(catalogs.rtgm.entries[5].text, '빈슬롯', 'raw RTGM 5 keeps 빈슬롯');
  assert.equal(getUiText(catalogs, 5), '빈 슬롯', 'served RTGM 5 is 빈 슬롯');
  assert.ok(textWidth('빈 슬롯') <= 218, '빈 슬롯 fits the 218px detail box');
  // Approved ROP1-B381 (S08-02) retarget: RTGM 6 '아이템가방' is now served
  // spaced as '아이템 가방' (was 'stays as shipped' before B381).
  assert.equal(catalogs.rtgm.entries[6].text, '아이템가방', 'raw RTGM 6 keeps 아이템가방');
  assert.equal(getUiText(catalogs, 6), '아이템 가방', 'RTGM 6 serves 아이템 가방 (B381)');
  assert.ok(textWidth('아이템 가방') <= 218, '아이템 가방 fits the 218px detail box');
});

test('ROP1-B335 (S11-R30-03): map 1 string 6 serves the spaced saw line through the dialogue table', () => {
  const shipped = mapText(1, 6);
  assert.equal(shipped, '이빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'map 1:6 ships the joined form');
  const served = textModule.servedDialogueText(shipped, { packId: 1, mapId: 1, textId: 6 });
  assert.equal(served, '이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'map 1:6 serves the spaced form');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId: 1, textId: 6 }), shipped,
    'map 1:6 pack 2 keeps the shipped spacing');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 1, textId: 7 }), shipped,
    'map 1:6 wrong text id keeps the shipped spacing');
  // Production session carries the raw string; the layout serves the correction.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(1);
  assert.equal(session.mapString(6, { chunkId: 0, offset: 0 }), shipped, 'session serves the shipped rawText');
  const shape = (packId) => textModule.layoutText(shipped, { font, width: 218, maxLines: 3, packId, mapId: 1, textId: 6 });
  const before = shape(2);
  const after = shape(1);
  assert.equal(after.pages.length, before.pages.length, 'map 1:6 page count unchanged');
  assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), 'map 1:6 lines unchanged');
  const glyphs = after.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(glyphs.includes('이 빠진 톱이긴 하지만'), 'production layout serves the spaced form');
  for (const line of after.pages.flatMap((p) => p.lines).map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''))) {
    assert.ok(!'.,!?;:'.includes(line[0]), 'map 1:6 no punctuation line start');
  }
});

test('ROP1-B335 (S11-R30-03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const nameCases = [
    [6, '초바른 장갑', '초 바른 장갑', 'ROP1-B335'],
    [11, '치약바른 칫솔', '치약 바른 칫솔', 'ROP1-B335'],
  ];
  for (const [id, vfs, port, approvedId] of nameCases) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, vfs, `i/RDI0#${id} vfs must equal the raw name`);
    assert.equal(o.port, port, `i/RDI0#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `i/RDI0#${id} approved id`);
  }
  const dsc7 = overrides['i/RDI0']?.[7];
  assert.ok(dsc7, 'i/RDI0#7 must be declared');
  assert.equal(dsc7.vfs, '오래되어 이빠진 톱', 'i/RDI0#7 vfs must equal the raw dsc');
  assert.equal(dsc7.port, '오래되어 이 빠진 톱', 'i/RDI0#7 port must equal the served correction');
  assert.equal(dsc7.nameVfs, '이빠진 톱', 'i/RDI0#7 nameVfs must equal the raw name');
  assert.equal(dsc7.namePort, '이 빠진 톱', 'i/RDI0#7 namePort must equal the served correction');
  assert.equal(dsc7.approvedId, 'ROP1-B335', 'i/RDI0#7 approved id');
  const item16 = overrides['i/RDI0']?.[16];
  assert.ok(item16, 'i/RDI0#16 must be declared');
  assert.equal(item16.vfs, '쇠막대를 분해하고 남은 상자', 'i/RDI0#16 vfs must equal the raw dsc');
  assert.equal(item16.port, '쇠막대를 꺼내고 남은 상자', 'i/RDI0#16 port must equal the served correction');
  assert.equal(item16.nameVfs, '빈상자', 'i/RDI0#16 nameVfs must equal the raw name');
  assert.equal(item16.namePort, '빈 상자', 'i/RDI0#16 namePort must equal the served correction');
  assert.equal(item16.approvedId, 'ROP1-B334 + ROP1-B335', 'i/RDI0#16 approved id');
  for (const [id, shipped, standard] of [
    [67, '약간 파손된 칩. 붉은빛깔이 돈다.', '약간 파손된 칩. 붉은 빛깔이 돈다.'],
    [68, '약간 파손된 칩. 푸른빛깔이 돈다.', '약간 파손된 칩. 푸른 빛깔이 돈다.'],
  ]) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs must equal the raw row`);
    assert.equal(o.port, standard, `i/RDI0#${id} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B335', `i/RDI0#${id} approved id`);
  }
  const mapO = overrides['mf/_FILE_M_01']?.[6];
  assert.ok(mapO, 'mf/_FILE_M_01#6 must be declared');
  assert.equal(mapO.vfs, mapText(1, 6), 'mf/_FILE_M_01#6 vfs must equal the served JSON string');
  assert.equal(mapO.port, textModule.servedDialogueText(mapO.vfs, { packId: 1, mapId: 1, textId: 6 }),
    'mf/_FILE_M_01#6 port must equal the served correction');
  assert.equal(mapO.approvedId, 'ROP1-B335', 'mf/_FILE_M_01#6 approved id');
  const rtgmO = overrides['t/RTGM']?.[5];
  assert.ok(rtgmO, 't/RTGM#5 must be declared');
  assert.equal(rtgmO.vfs, '빈슬롯', 't/RTGM#5 vfs must equal the raw entry');
  assert.equal(rtgmO.port, getUiText(catalogs, 5), 't/RTGM#5 port must equal the served correction');
  assert.equal(rtgmO.approvedId, 'ROP1-B335', 't/RTGM#5 approved id');
});

test('ROP1-B335 (S11-R30-03): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getItemName(catalogs, 0), rawName(0), 'item 0 name stays as shipped');
  assert.equal(getItemName(catalogs, 5), rawName(5), 'item 5 name stays as shipped');
  assert.equal(getItemDsc(catalogs, 0), rawDsc(0), 'item 0 dsc stays as shipped');
  // Approved ROP1-B381 (S08-02) retarget: RTGM 6 is served spaced.
  assert.equal(getUiText(catalogs, 6), '아이템 가방', 'RTGM 6 serves 아이템 가방 (B381)');
  assert.equal(textModule.servedDialogueText('이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', { packId: 1, mapId: 1, textId: 6 }),
    '이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'an already-spaced string is never rewritten');
});

test('ROP1-B335 (S11-R30-03): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/catalog-overlay.js'), 'utf8');
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B335 \(S11-R30-03\):/);
  assert.match(textSrc, /Approved ROP1-B335 \(S11-R30-03\):/);
  assert.match(appSrc, /\/\/ Approved ROP1-B335 \(S11-R30-03\):/);
});
});

// --- tests/rop1-r36-s09-approved-dialogue.test.js ---
await __suiteDescribe("rop1-r36-s09-approved-dialogue", async () => {
/**
 * Approved ROP1-B393..B401 (S09 round 36): dialogue spelling/spacing
 * corrections in map strings (and one keyword row) via
 * src/render/text.js APPROVED_OPENING_TEXT and
 * src/resources/catalogs.js getKeywordDsc.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim; keyword
 * descriptions go through KeywordData_getDsc 0x4a840 -> CSV_getText
 * 0x4a7a4 verbatim. The port serves the standard spellings for the
 * listed map/text ids and keyword rows only; packs 2-6 serve the
 * shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

// Real pack-1 box per opcode (fix2): derive the box from the dialogue
// instruction's mode/face/close-up via GameSession + dialogueLayout,
// so op39 fullscreen (max 22) and op38 captions (max 64) are not
// artificially capped at 3 lines. The "before" shape is the same
// pack-1 box with the override disabled (sentinel ids), not pack 2.
const boxCache = new Map();
function boxFor(mapId, textId) {
  const key = `${mapId}:${textId}`;
  if (boxCache.has(key)) return boxCache.get(key);
  const map = mapsJson.maps.find((m) => m.id === mapId);
  let site = null;
  for (let fn = 0; fn < map.functions.chunks.length && !site; fn++) {
    const ops = decodeFunctionChunk(Buffer.from(map.functions.chunks[fn].hex, 'hex'), { mapId, chunkId: fn });
    for (const op of ops) {
      if (op.opcode >= 34 && op.opcode <= 39
        && op.operands[op.operands.length - 1] === textId) {
        site = { fn, ...op };
        break;
      }
    }
  }
  if (!site) throw new Error(`no dialogue site for ${key}`);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(mapId);
  if (site.opcode === 34) {
    session.dialogue = {
      rawText: session.mapString(textId, { chunkId: site.fn, offset: site.offset }),
      textId, mode: 2, profileId: null, face: null,
    };
  } else {
    session.startText(site.opcode, site.operands, { chunkId: site.fn, offset: site.offset });
  }
  const result = { box: dialogueLayout({ dialogue: session.dialogue }, false), dialogue: session.dialogue };
  boxCache.set(key, result);
  return result;
}

function layoutShape(rawText, mapId, textId, { shippedText = false } = {}) {
  const { box, dialogue } = boxFor(mapId, textId);
  const laid = textModule.layoutText(rawText, {
    font,
    width: box.wrapWidth,
    maxLines: box.maxLines,
    lineHeight: box.lineHeight,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId: 1,
    mapId: shippedText ? -1 : mapId,
    textId: shippedText ? -1 : textId,
    mode: dialogue.mode,
    profileId: dialogue.profileId,
    face: dialogue.face,
    closeup: dialogue.closeup,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}

/** [mapId, textId, shipped phrase, standard phrase] for the B393 fix. */
const B393 = [
  [0, 11, '인벤토리에서 아이템 전달할 아이템을', '인벤토리에서 전달할 아이템을'],
];

test('ROP1-B393 (S09-01): dittography removal is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped dittography`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped dittography`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped dittography`);
  }
});

test('ROP1-B393 (S09-01): layout removes one line and no line starts with punctuation', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    // Real op39 fullscreen box (max 22): one page of 10 lines shrinks to
    // one page of 9 lines when the duplicate word is removed.
    assert.deepEqual(before.lines, [10], `map ${mapId}:${textId} shipped shape`);
    assert.deepEqual(corrected.lines, [9], `map ${mapId}:${textId} corrected shape`);
    assert.ok(corrected.lines.reduce((a, b) => a + b, 0) <= before.lines.reduce((a, b) => a + b, 0),
      `map ${mapId}:${textId} adds no line`);
    for (const page of corrected.laid.pages) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
            `map ${mapId}:${textId} has punctuation-leading line`);
        }
      }
    }
  }
});

test('ROP1-B393 (S09-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B393) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B393 (S09-01): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B393.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B393', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B393 (S09-01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B393 \(S09-01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B394 fix. */
const B394 = [
  [21, 11, '몸싸움을 벌어다', '몸싸움을 벌이다'],
];

test('ROP1-B394 (S09-02): lexical spelling is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B394 (S09-02): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B394 (S09-02): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B394) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B394 (S09-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B394.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B394', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B394 (S09-02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B394 \(S09-02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B395 fixes. */
const B395 = [
  [100, 15, '립스틱 자욱은', '립스틱 자국은'],
  [104, 50, '새파란 자욱.', '새파란 자국.'],
];

test('ROP1-B395 (S09-03): forensic-caption spelling is scoped to Pack 1 and the exact ids', () => {
  // Map 26 text 2 ('검붉은 핏자국이') was already corrected by ROP1-B377.
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B395 (S09-03): layout serves the corrected words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B395 (S09-03): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B395) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B395 (S09-03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B395.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B395', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B395 (S09-03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B395 \(S09-03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B396 dialogue fix. */
const B396_DIALOGUE = [
  [4, 11, '죽 이라고', '[죽]이라고'],
];

test('ROP1-B396 (S09-04): bracketing is scoped to Pack 1 and the exact map id', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped quoting`);
  }
});

test('ROP1-B396 (S09-04): layout serves the bracketed text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B396 (S09-04): production path - GameSession serves shipped rawText, layout serves bracketed text', () => {
  for (const [mapId, textId, oldWord, newWord] of B396_DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

test('ROP1-B396 (S09-04): keyword 23 serves bracketed quoting and keeps its shape', () => {
  const raw = catalogs.groups['6'].rows[23].dsc;
  assert.ok(raw.includes('음이라고'), 'keyword 23 ships unbracketed quoting');
  const served = getKeywordDsc(catalogs, 23);
  assert.ok(served.includes('[음]이라고'), 'keyword 23 serves bracketed quoting');
  assert.equal(served, raw.replaceAll('음이라고', '[음]이라고'), 'keyword 23 differs only by the correction');
  // Real recovered-font detail plan: one five-line page at body width 177.
  const detail = createKeywordDetail({ id: 23, keywordState: 2, catalogs, packId: 1 });
  const body = keywordDetailPlan(detail).ops.find((op) => op.op === 'text');
  assert.equal(body.text, served, 'keyword 23 detail plan renders the catalog-served string');
  const opts = { font, width: body.width, maxLines: 32, iconDrawWidths: rpt1Icons.map((img) => img.width) };
  const before = textModule.layoutText(raw, opts).pages;
  const after = textModule.layoutText(body.text, opts).pages;
  assert.deepEqual(before.map((p) => p.lines.length), [5], 'keyword 23 shipped shape is one five-line page');
  assert.deepEqual(after.map((p) => p.lines.length), [5], 'keyword 23 corrected shape is one five-line page');
  for (const page of after) {
    for (const line of page.lines) {
      if (line.items.length > 0) {
        assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
          'keyword 23 has punctuation-leading line');
      }
    }
  }
});

test('ROP1-B396 (S09-04): SERVED_TEXT_OVERRIDES declare the dialogue and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B396_DIALOGUE.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B396', `${bank}#${textId} approved id`);
  }
  const o = overrides['i/RDI6_touch']?.[23];
  assert.ok(o, 'i/RDI6_touch#23 must be declared');
  assert.equal(o.vfs, catalogs.groups['6'].rows[23].dsc, 'i/RDI6_touch#23 vfs must equal the raw row');
  assert.equal(o.port, getKeywordDsc(catalogs, 23), 'i/RDI6_touch#23 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B396', 'i/RDI6_touch#23 approved id');
});

test('ROP1-B396 (S09-04): the markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B396 \(S09-04\):/);
  const catSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'catalog-overlay.js'), 'utf8');
  assert.match(catSrc, /\/\/ Approved ROP1-B396 \(S09-04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B397 fixes. */
// Map 0 text 8 keeps the verb '안되는' per ROP1-B355; only '본적' is fixed
// here (fix2). Exact served text is pinned below.
const B397 = [
  [0, 8, '본적', '본 적'],
  [1, 5, '한번이라도', '한 번이라도'],
  [3, 90, '수십번', '수십 번'],
  [31, 13, '한번만', '한 번만'],
  [22, 12, '두세개', '두세 개'],
  [9, 53, '캐릭터인건', '캐릭터인 건'],
  [50, 123, '너무한건', '너무한 건'],
  [112, 70, '결정된거군', '결정된 거군'],
  [51, 204, '회식때', '회식 때'],
  [117, 46, '붕괴때', '붕괴 때'],
];

test('ROP1-B397 (S09-05): dependent-noun/counter spacing is scoped to Pack 1 and the exact ids', () => {
  // Map 31 text 55 was already corrected by ROP1-B378; keyword 8/34 by
  // ROP1-B388 (S12). Map 1 text 5 keeps its ROP1-B319 fix too.
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 0 && textId === 8) && !(mapId === 1 && textId === 5)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s08 = mapText(0, 8);
  assert.equal(textModule.servedDialogueText(s08, { packId: 1, mapId: 0, textId: 8 }),
    '해 본 적 없는 일인데 잘 안되는 게 당연해.', 'map 0:8 serves the exact text keeping the verb 안되는');
  const s15 = mapText(1, 5);
  assert.equal(textModule.servedDialogueText(s15, { packId: 1, mapId: 1, textId: 5 }),
    s15.replace('진행중인', '진행 중인').replace('한번이라도', '한 번이라도'), 'map 1:5 serves both corrections');
});

test('ROP1-B397 (S09-05): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B397 (S09-05): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B397) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B397 (S09-05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const sites = [...new Set(B397.map(([m, t]) => `${m}:${t}`))].map((k) => k.split(':').map(Number));
  for (const [mapId, textId] of sites) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B397'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_01'][5].approvedId, 'ROP1-B319 + ROP1-B397', '1:5 combined id');
});

test('ROP1-B397 (S09-05): the marker sits on its sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B397 \(S09-05\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B398 fixes. */
const B398 = [
  [30, 11, '어둠속', '어둠 속'],
  [100, 25, '방안은', '방 안은'],
  [4, 6, '방금전까지', '방금 전까지'],
  [10, 2, '방금전까진', '방금 전까진'],
  [24, 2, '방금전까지', '방금 전까지'],
  [5, 100, '가슴쪽에서', '가슴 쪽에서'],
  [9, 52, '침대쪽에', '침대 쪽에'],
];

test('ROP1-B398 (S09-06): location/time noun spacing is scoped to Pack 1 and the exact ids', () => {
  // Keyword 74 was already corrected by ROP1-B388 (S12). Map 24 text 2
  // keeps its ROP1-B321 fix too.
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 24 && textId === 2) && !(mapId === 10 && textId === 2)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s102 = mapText(10, 2);
  assert.equal(textModule.servedDialogueText(s102, { packId: 1, mapId: 10, textId: 2 }),
    s102.replace('방금전까진', '방금 전까진').replace('그러고보니', '그러고 보니'), 'map 10:2 serves both corrections');
  const s242 = mapText(24, 2);
  assert.equal(textModule.servedDialogueText(s242, { packId: 1, mapId: 24, textId: 2 }),
    s242.replace('아무 것', '아무것').replace('방금전까지', '방금 전까지'), 'map 24:2 serves both corrections');
});

test('ROP1-B398 (S09-06): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B398 (S09-06): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B398) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B398 (S09-06): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B398.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B398'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_24'][2].approvedId, 'ROP1-B321 + ROP1-B398', '24:2 combined id');
});

test('ROP1-B398 (S09-06): the marker sits on its sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B398 \(S09-06\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B399 fix. */
const B399 = [
  [101, 1, '상처 투성이의', '상처투성이의'],
];

test('ROP1-B399 (S09-07): extraneous-space removal is scoped to Pack 1 and the exact id', () => {
  // Map 33 text 85 was already corrected by ROP1-B375; keyword 75 by
  // ROP1-B388 (S12).
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B399 (S09-07): layout serves the joined form with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B399 (S09-07): production path - GameSession serves shipped rawText, layout serves joined form', () => {
  for (const [mapId, textId, oldWord, newWord] of B399) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B399 (S09-07): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B399.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B399', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B399 (S09-07): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B399 \(S09-07\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B400 fixes. */
const B400 = [
  [10, 0, '어디갔죠', '어디 갔죠'],
  [108, 26, '어디있는지', '어디 있는지'],
  [108, 60, '어디있지', '어디 있지'],
  [118, 52, '어디갔어요', '어디 갔어요'],
];

test('ROP1-B400 (S09-08): interrogative spacing is scoped to Pack 1 and the exact ids', () => {
  // Keyword 64 was already corrected by ROP1-B389 (S12). Ending 6 stays
  // as shipped (excluded by the S12 layout rule).
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B400 (S09-08): layout serves the spaced forms with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B400 (S09-08): production path - GameSession serves shipped rawText, layout serves spaced forms', () => {
  for (const [mapId, textId, oldWord, newWord] of B400) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B400 (S09-08): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B400.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B400', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B400 (S09-08): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B400 \(S09-08\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B401 fix. */
const B401 = [
  [10, 2, '그러고보니', '그러고 보니'],
];

test('ROP1-B401 (S09-V03): auxiliary spacing is scoped to Pack 1 and the exact id', () => {
  // Map 10 text 2 also carries the ROP1-B398 fix ('방금전까진').
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace('방금전까진', '방금 전까진').replace(oldWord, newWord),
      `map ${mapId}:${textId} differs only by the two corrections`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped quoting`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped quoting`);
  }
});

test('ROP1-B401 (S09-V03): layout serves the spaced auxiliary with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, { shippedText: true });
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B401 (S09-V03): production path - GameSession serves shipped rawText, layout serves spaced auxiliary', () => {
  for (const [mapId, textId, oldWord, newWord] of B401) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B401 (S09-V03): SERVED_TEXT_OVERRIDES declare the combined override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_10']?.[2];
  assert.ok(o, 'mf/_FILE_M_10#2 must be declared');
  assert.equal(o.vfs, mapText(10, 2), 'mf/_FILE_M_10#2 vfs must equal the served JSON string');
  assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId: 10, textId: 2 }),
    'mf/_FILE_M_10#2 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B398 + ROP1-B401', 'mf/_FILE_M_10#2 combined id');
});

test('ROP1-B401 (S09-V03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B401 \(S09-V03\):/);
});
});

// --- tests/rop1-reference-notebook-touch.test.js ---
await __suiteDescribe("rop1-reference-notebook-touch", async () => {
  const parse = __imp_1_parse;
// Approved ROP1-B165 (S10-03): the choice-reference notebook overview.
//
// Native APK reference (libroomofprey1.arm32):
// - GMenuFrame_checkTouchPoint 0x3b368, choice branch 0x3b39c..0x3b3e0:
//   EventMgr_isSelectPopup 0x35534 (type 3, phase > 0) selects
//   MainFrame_checkPointSelectList 0x4dd04 with (13, 95, 15, 15, 22, 5) and
//   accepts only tab indices 1/2; it never runs GMenuFrame_checkPointGameMenuNote
//   0x3a914 (67,120,130,130) and never uses the ordinary overview tab zones.
// - GMenuFrame_Render 0x3b484 paints exactly the ordinary overview: drawNoteBg
//   0x3ad0c for the current tab, its 130x130 preview (CharMenu_drawBg 0x2f738 /
//   KeywordMenu_drawBg 0x4caac) and the 17x16 selected-tab arrow p/RMGM[0] at
//   x 9..25 (the ordinary 30x22 icon zone x4..34 that GMenuFrame_checkTouchPoint
//   0x3b3ec -> Menu_ProcessTouchMenuList 0x51c64 tests). GMenuFrame_KeyPressed
//   0x3b144 accepts OK to enter the painted tab.
// The APK therefore paints controls its choice branch cannot touch: the preview
// page is dead and the left arrow tip x9..12 is dead, while the same taps work
// in the ordinary overview. Approved ROP1-B165 (owner rule 2026-11-07, original
// bugs are corrected) makes the choice-reference overview accept the ordinary
// overview tab zones for tabs 1/2 and the preview page like OK. Tabs 0/3/4 stay
// locked, the leaf strips are unchanged, and Approved ROP1-B136's strict upper
// bounds stay (MainFrame_isPointInZone 0x4db3c is inclusive in the APK).
const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['overviewMenuOwnsPoint', 'queueOverviewMenuPoint', 'overviewPointPaintTab', 'handleNativeMenuPointer'].map(name => {
  const n = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  return source.slice(...n.range);
}).join('\n');
function fixture(tab = 1, packId = 1) {
  const menu = createNativeMenu(); menu.open(tab, { choiceRef: true }); const effects = [];
  const c = vm.createContext({ session: { gamePack: { id: packId } }, request: 1, GAME_PACK: { id: packId },
    nativeMenu: menu, secondary: null, menuAcquireQueue: [], pendingOverviewMenuPoint: null,
    admittedCharSelRender: null, handleMenuEffect: out => effects.push(out),
    overviewTabAt, inCancel, inOverviewContent });
  vm.runInContext(functions, c); return { c, menu, effects };
}

test('ROP1-B165 (S10-03): predicted and rendered reference tabs use the ordinary 30x22 overview zones with strict upper bounds', () => {
  const zone = NATIVE_MENU.overviewTabTouch;
  for (const x of [3, 4, 12, 20, 28, 33, 34]) {
    for (const y of [90, 91, 112, 113, 124, 134, 135, 146, 156, 157, 179, 200]) {
      const inX = x >= zone.x && x < zone.x + zone.w;
      const expected = inX && y >= 113 && y < 135 ? 1
        : inX && y >= 135 && y < 157 ? 2 : 1;
      const h = fixture(); h.c.queueOverviewMenuPoint({ x, y });
      assert.equal(h.c.overviewPointPaintTab(h.menu.snapshot(), h.c.pendingOverviewMenuPoint), expected, `prediction ${x},${y}`);
      h.c.handleNativeMenuPointer(h.c.pendingOverviewMenuPoint);
      assert.equal(h.menu.snapshot().tab, expected, `render ${x},${y}`);
    }
  }
  // Locked rows stay inert: 0 (91..112), 3 (157..178), 4 (179..200).
  for (const y of [91, 100, 112, 157, 168, 179, 190, 200]) {
    assert.equal(overviewTabAt(20, y, true), -1, `locked row y=${y}`);
  }
  // The shared row belongs to the next icon (Approved ROP1-B136).
  assert.equal(overviewTabAt(20, 134, true), 1);
  assert.equal(overviewTabAt(20, 135, true), 2);
  assert.equal(overviewTabAt(34, 124, true), -1);
});

test('ROP1-B165 (S10-03): reference preview page confirms the selected tab and icons switch or confirm like the ordinary overview', () => {
  for (const [x, y] of [[67, 120], [100, 150], [196, 249]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().leaf, false, `${x},${y}`);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}`);
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `${x},${y} page tap acts like OK`);
  }
  const keywordPage = fixture(2); keywordPage.c.handleNativeMenuPointer({ x: 100, y: 150 });
  assert.deepEqual(keywordPage.effects.map(e => e.effect), ['open-keywords-fallback'], 'page 2 confirms its keyword tab');

  // One tap = one action: the page confirm is handled once (no B147 second pass).
  const once = fixture(); once.c.handleNativeMenuPointer({ x: 100, y: 150 });
  assert.equal(once.effects.length, 1);

  // The painted left arrow tip x9..12 (p/RMGM[0] anchor 17,17x16) now acts on tab 1.
  for (const [x, y] of [[9, 121], [12, 121], [4, 124], [33, 124]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `${x},${y} acts on tab 1`);
  }
  // Tab row 2 switches; a same-tab icon confirms.
  const other = fixture(); other.c.handleNativeMenuPointer({ x: 10, y: 147 });
  assert.deepEqual(other.effects.map(e => e.effect), ['select-tab']);
  assert.equal(other.menu.snapshot().tab, 2);
  const same = fixture(); same.c.handleNativeMenuPointer({ x: 13, y: 117 });
  assert.deepEqual(same.effects.map(e => e.effect), ['open-chars-fallback']);
  const cancel = fixture(); cancel.c.handleNativeMenuPointer({ x: 188, y: 368 });
  assert.ok(cancel.effects.length > 0);

  // Locked rows 0/3/4 and outside points stay inert.
  for (const [x, y] of [[20, 100], [20, 166], [20, 188], [197, 250]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.effects.length, 0, `${x},${y} inert`);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y} keeps tab`);
  }
});

test('ROP1-B165 (S10-03): mounted reference controls expose the ordinary tab zones and the preview target', () => {
  const doc = { createElement() { return { style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {}, append(n) { this.children.push(n); }, querySelector() { return null; } }; } };
  const el = doc.createElement('div'), menu = createNativeMenu({ isPack1: () => true }); menu.open(1, { choiceRef: true });
  mountNativeMenuLayer(doc, el, menu.snapshot(), {}, null, { pack1: () => true });
  const rect = node => [Math.round(parseFloat(node.style.left) * 2.4), Math.round(parseFloat(node.style.top) * 4),
    Math.round(parseFloat(node.style.width) * 2.4), Math.round(parseFloat(node.style.height) * 4)];
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '1')), [4, 113, 30, 22]);
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '2')), [4, 135, 30, 22]);
  const locked = el.children.filter(n => n.attrs['data-menu-action'] === 'tab' && n.disabled === true)
    .map(n => n.attrs['data-tab']);
  assert.deepEqual(locked, ['0', '3', '4']);
  const confirm = el.children.find(n => n.attrs['data-menu-action'] === 'overview-confirm');
  assert.ok(confirm, 'the preview page is mounted as a confirm target');
  // Approved ROP1-B216 (S05-T09): the character preview (tab 1) target is the
  // union with the drawn sex-symbol top, x67..196 y116..249.
  assert.deepEqual(rect(confirm), [67, 116, 130, 134]);

  // The ordinary overview mount is unchanged.
  const normalEl = doc.createElement('div'), normal = createNativeMenu({ isPack1: () => true }); normal.open(1);
  mountNativeMenuLayer(doc, normalEl, normal.snapshot(), {}, null);
  assert.deepEqual(rect(normalEl.children.find(n => n.attrs['data-tab'] === '1')), [4, 113, 30, 22]);
  assert.ok(normalEl.children.some(n => n.attrs['data-menu-action'] === 'overview-confirm'));
});

test('ROP1-B165 stays Pack 1 only: packs 2-6 keep the APK leaf strip and inert page', () => {
  const doc = { createElement() { return { style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {}, append(n) { this.children.push(n); }, querySelector() { return null; } }; } };
  const el = doc.createElement('div'), menu = createNativeMenu({ isPack1: () => false }); menu.open(1, { choiceRef: true });
  mountNativeMenuLayer(doc, el, menu.snapshot(), {}, null, { pack1: () => false });
  const rect = node => [Math.round(parseFloat(node.style.left) * 2.4), Math.round(parseFloat(node.style.top) * 4),
    Math.round(parseFloat(node.style.width) * 2.4), Math.round(parseFloat(node.style.height) * 4)];
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '1')), [13, 117, 15, 15]);
  assert.equal(el.children.some(n => n.attrs['data-menu-action'] === 'overview-confirm'), false);
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(overviewTabAt(9, 121, true, packId), -1, `pack ${packId} keeps the leaf strip`);
    assert.equal(overviewTabAt(20, 132, true, packId), -1, `pack ${packId} keeps the strict leaf bounds`);
    assert.equal(overviewTabAt(20, 131, true, packId), 1, `pack ${packId} keeps the leaf hit`);
    const h = fixture(1, packId); h.c.handleNativeMenuPointer({ x: 100, y: 150 });
    assert.equal(h.effects.length, 0, `pack ${packId} keeps the inert reference page`);
    assert.equal(h.c.handleNativeMenuPointer({ x: 20, y: 124 }), true);
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `pack ${packId} leaf icon still confirms`);
  }
});
});

// --- tests/rop1-save-playtime-cap.test.js ---
await __suiteDescribe("rop1-save-playtime-cap", async () => {
// Actual host save functions, VM, menu model, eligibility and checkpoint
// serializer; storage/paint-receipt delivery are explicit controlled I/O.
// Native GameData_SaveGame: rank cap 0x3bf84 -> RAM writeback 0x3bf90 ->
// checkpoint file write 0x3bfb4. This is not an APK or pixel-parity replay.

const source = readFileSync(resolve(__TESTS_DIR, '../src/app.js'), 'utf8');
const CAP = 359999000;
const noop = () => {};

function makeSession(pack = 1) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); session.drainEffects(); return session;
}

function fixture(value = CAP + 1, pack = 1) {
  const session = makeSession(pack), nativeMenu = createNativeMenu(), gate = createGate();
  const data = new Map(), writes = [], notices = [], storageAttempts = [], sleepers = [];
  let now = 1000;
  const control = { failStorage: false };
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, text) {
      storageAttempts.push({ key, text, livePlaytime: c.playtimeMs });
      if (control.failStorage) throw new Error('controlled storage failure');
      data.set(key, String(text));
    },
    removeItem: key => data.delete(key),
  };
  const c = vm.createContext({ ...quick, session, nativeMenu, gate, request: gate.issue(),
    GAME_PACK: { id: pack }, QUICK_SLOT, screen: 'game', halt: false, paused: false, mg: null,
    secondary: null, playtimeMs: value, timerRun: { running: false, endsAt: 0, remainingMs: 12345, minutes: 1 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingNativeQuitSave: null,
    quickSaveState: null, quickSaveGen: 3, quickSavePaint: { gen: 3, seq: 0, phase: 0 }, quitSaveGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    localStorage: storage, fingerprint: 'cap-fixture', canSaveAt,
    Date: { now: () => now }, sleepMs: () => new Promise(resolve => sleepers.push(resolve)),
    minimapController: { isOpen: () => false }, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false }, terminalOwnsCanvas: () => false,
    canvas: { setAttribute: noop }, syncChrome: noop, hideFrameError: noop,
    renderGame: async () => {},
    showFrameError: text => notices.push(text), notify: text => notices.push(text),
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    saveGame(...args) {
      writes.push({ slot: args[1], session: args[2], options: args[3], livePlaytime: c.playtimeMs });
      return saveGame(...args);
    },
  });
  vm.runInContext(extractHostFunctions(source, [
    'processQuickSaveRender', 'quickSaveIsCurrent', 'quickSaveOwnsInput', 'failQuickSave',
    'quitMenuSave', 'processNativeQuitSaveRender', 'ensureSavingCommit', 'requestMenuPaint', 'saveToSlot',
    'pauseTimer', 'timerRemainingMs', 'resumeTimer', 'shouldResumeTimer',
  ]).source, c);
  // An already persisted prior checkpoint must survive a failed replacement.
  saveGame(storage, QUICK_SLOT, session, { playtimeMs: 700, timerRemainingMs: 12345 });
  saveGame(storage, 'manual:0', session, { playtimeMs: 700, timerRemainingMs: 12345 });
  storageAttempts.length = 0;
  const beforeCheckpoint = storage.getItem(slotKey(QUICK_SLOT));
  const beforeManualCheckpoint = storage.getItem(slotKey('manual:0'));
  function quickReady({ receipt = true, phase = quick.QUICKSAVE_PHASE_SAVING_WRITE } = {}) {
    const owner = { nativePack1: pack === 1, gen: c.quickSaveGen, session: c.session, token: c.request,
      timer: c.timerRun, mapId: 105, remainingMs: 12345, playtimeMs: value,
      openedAt: now, startSeq: 0, phase };
    c.quickSaveState = owner;
    c.quickSavePaint = { gen: owner.gen, seq: receipt ? 1 : 0, phase: quick.QUICKSAVE_PHASE_SAVING_WRITE };
    return owner;
  }
  function beginQuit() {
    nativeMenu.open(4); c.secondary = { kind: 'quit', owner: {} };
    const run = c.quitMenuSave();
    assert.equal(nativeMenu.snapshot().noticeKind, 'save-saving');
    assert.equal(sleepers.length, pack === 1 ? 0 : 1,
      'Pack1 has no wall watchdog; other packs retain their paint waiter');
    return run;
  }
  function releaseQuit({ paint = true, timeout = false } = {}) {
    if (paint) {
      const live = nativeMenu.snapshot();
      c.menuPaintIdentity = { epoch: live.epoch, rev: live.rev, seq: c.menuPaintIdentity.seq + 1 };
    }
    if (timeout) now += 2100;
    assert.equal(sleepers.length, pack === 1 ? 0 : 1);
    if (pack !== 1) sleepers.shift()();
  }
  async function save(route) {
    if (route === 'quick') { quickReady(); c.processQuickSaveRender(c.request); }
    else if (route === 'quit') {
      const run = beginQuit();
      assert.equal(writes.length, 0, 'Quit callback cannot write');
      if (pack === 1) {
        c.processNativeQuitSaveRender(c.request);
        assert.equal(writes.length, 0, 'first Quit Render only opens SAVING');
      }
      releaseQuit(); await run;
      if (pack === 1) {
        assert.equal(writes.length, 0, 'real-paint waiter must not write asynchronously');
        c.processNativeQuitSaveRender(c.request);
      }
    }
    else c.saveToSlot('manual:0');
  }
  return { c, session, nativeMenu, writes, notices, storageAttempts, storage, beforeCheckpoint, beforeManualCheckpoint,
    control, quickReady, beginQuit, releaseQuit, save,
    checkpoint: (route = 'quick') => JSON.parse(storage.getItem(slotKey(route === 'manual' ? 'manual:0' : QUICK_SLOT))) };
}

for (const route of ['quick', 'quit', 'manual']) {
  for (const value of [-9000, CAP - 1, CAP, CAP + 1]) {
    test(`Pack1 ${route} save caps RAM before serialization at playtime ${value}`, async () => {
      const h = fixture(value); await h.save(route); const expected = Math.min(value, CAP);
      assert.equal(h.writes.length, 1);
      assert.equal(h.writes[0].livePlaytime, expected, 'native RAM writeback precedes saveGame/file write');
      assert.equal(h.writes[0].options.playtimeMs, expected);
      assert.equal(h.c.playtimeMs, expected);
      assert.equal(h.storageAttempts.length, 1);
      assert.equal(h.storageAttempts[0].livePlaytime, expected);
      assert.equal(h.checkpoint(route).playtimeMs, expected);
      if (route === 'quick') assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
      if (route === 'quit') assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
    });
  }
  test(`Pack1 ${route} failed storage keeps capped RAM but preserves the prior checkpoint`, async () => {
    const h = fixture(); h.control.failStorage = true; await h.save(route);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].livePlaytime, CAP);
    assert.equal(h.writes[0].options.playtimeMs, CAP);
    assert.equal(h.c.playtimeMs, CAP, 'RAM writeback is not rolled back when the later file write fails');
    assert.equal(h.storageAttempts.length, 1);
    assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
    assert.equal(h.storage.getItem(slotKey('manual:0')), h.beforeManualCheckpoint);
    // S24-04: quick/quit notices use the fixed Korean sentence; the manual
    // slot path (no in-frame panel) keeps its truthful exception notice.
    if (route === 'manual') assert.ok(h.notices.some(text => /controlled storage failure/.test(text)));
    else assert.ok(h.notices.some(text => text.includes('저장을 실패했습니다.')));
    assert.equal(h.notices.some(text => text === '저장완료.'), false);
    if (route === 'quick') assert.equal(h.c.quickSaveState, null);
    if (route === 'quit') assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  });
}

for (const options of [
  { receipt: false, phase: quick.QUICKSAVE_PHASE_SAVING_WRITE },
  { receipt: false, phase: quick.QUICKSAVE_PHASE_SAVING_OPEN },
]) test(`Pack1 quicksave phase ${options.phase} without presented SAVING cannot cap RAM early`, () => {
  const h = fixture(); h.quickReady(options); h.c.processQuickSaveRender(h.c.request);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = h.c.gate.issue(); }],
  ['session', h => { h.c.session = makeSession(); }],
  ['generation', h => { h.c.quickSaveGen += 1; }],
]) test(`Pack1 stale quicksave ${name} cannot mutate playtime or storage`, () => {
  const h = fixture(); h.quickReady(); replace(h);
  assert.equal(h.c.processQuickSaveRender(h.c.request), false);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

test('Pack1 quit save without a SAVING Render remains pending without capping RAM', async () => {
  const h = fixture(); const run = h.beginQuit();
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  h.releaseQuit({ paint: false, timeout: true }); await run;
  assert.equal(h.c.pendingNativeQuitSave.phase, 3, 'wall time cannot advance or retire Render state');
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = h.c.gate.issue(); }],
  ['session', h => { h.c.session = makeSession(); }],
]) test(`Pack1 deferred quit save cannot cap RAM after ${name} replacement`, async () => {
  const h = fixture(); const run = h.beginQuit(); replace(h); h.releaseQuit(); await run;
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

test('ineligible Pack1 manual save cannot cap RAM or replace the checkpoint', () => {
  const h = fixture(); h.session.wait = 'dialogue'; h.c.saveToSlot('manual:0');
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const pack of [2, 3, 4]) for (const route of ['quit', 'manual']) {
  test(`Pack${pack} ${route} save preserves its legacy uncapped playtime`, async () => {
    const h = fixture(CAP + 1, pack); await h.save(route);
    assert.equal(h.c.playtimeMs, CAP + 1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].livePlaytime, CAP + 1);
    assert.equal(h.checkpoint(route).playtimeMs, CAP + 1);
  });
}

test('non-Pack1 quicksave owner is untouched by the Pack1 scheduled render consumer', () => {
  const h = fixture(CAP + 1, 2); const owner = h.quickReady();
  assert.equal(h.c.processQuickSaveRender(h.c.request), true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
});
});

// --- tests/rop1-scene-alpha-parity.test.js ---
await __suiteDescribe("rop1-scene-alpha-parity", async () => {
const root = resolve(__TESTS_DIR, '..');
test('pack1 host selects native integer overlay without changing default scene contract', () => {
  const snap = { alpha: 105, screenColor: { r: 237, g: 101, b: 67 } };
  const legacy = overlayForSnapshot(snap), native = overlayForSnapshot(snap, { nativeRgb565: true });
  assert.deepEqual(legacy, { color: 'rgb(237,101,67)', opacity: 150 / 255, storedAlpha: 105 });
  assert.deepEqual(native, { ...legacy, nativeRgb565: [237, 101, 67] });
  assert.match(readFileSync(resolve(root, 'src/app.js'), 'utf8'), /overlay: overlayForSnapshot\(snap, \{ nativeRgb565: true \}\)/);
});

test('real scene painter uses RGB565 /256 overlay and keeps unsupported hosts on their previous path', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const snap = { alpha: 105, screenColor: { r: 237, g: 101, b: 67 } };
    const paint = nativeRgb565 => renderer.render({ screen: 'scene', map: null,
      overlay: overlayForSnapshot(snap, { nativeRgb565 }) });
    assert.equal((await paint(true)).status, 'painted');
    const data = renderer.ctx.getImageData(0, 0, 240, 400).data;
    const expected = [(237 * 150 >> 11) << 3, (101 * 150 >> 10) << 2, (67 * 150 >> 11) << 3, 255];
    for (let p = 0; p < data.length; p += 4) assert.deepEqual([...data.subarray(p, p + 4)], expected);
    assert.equal((await paint(false)).status, 'painted');
    assert.notDeepEqual([...renderer.ctx.getImageData(0, 0, 1, 1).data], expected);
  } finally { env.restore(); }
});
});

// --- tests/rop1-scene-fade-direction-fixed.test.js ---
await __suiteDescribe("rop1-scene-fade-direction-fixed", async () => {
/**
 * RoP1 Scene Transition Fade & Cover Direction Verification
 *
 * Proves that on scene transitions:
 * 1. Opcode 45 (Map Cover):
 *    - CoverOut (room exit, native camera state 5, Map_SetEffCoverOut 0x4e8d4):
 *      Wipes black over the scene: mean luminance falls monotonically to 0, mode colour becomes black (#000000).
 *    - CoverIn (room entry, native camera state 6, Map_SetEffCoverIn 0x4e834):
 *      Uncovers black from the scene: starts at 0 luminance, rises monotonically to full scene luminance.
 * 2. Opcode 41 (Map Blind):
 *    - BlindOut (room exit, mode 1, native camera state 7, Map_setBlind 0x4e748):
 *      Black stripes grow 0 -> 20px, darkening the screen to black.
 *    - BlindIn (room entry, mode 0, native camera state 8):
 *      Black stripes shrink 20 -> 0px, revealing the scene from black.
 * 3. Opcode 47 (Screen Fade) & Map Transition Boundary:
 *    - Exit fade (47(1, duration), EventMgr_setScreenFade 0x355bc kind 1):
 *      _screenAlpha steps 254 -> 0, overlay opacity 0 -> 1.0, luminance falls to 0.
 *    - Map transition (op 25 -> loader7 -> enterMap):
 *      Retirement and loader Process hold the prior picture. Map initialization
 *      clears the overlay (alpha -1), then C0 and that frame's destination Render
 *      run separately; entries without 47(0)/46(0) rely on the initialization clear.
 *    - Entry fade (47(0, duration), EventMgr_setScreenFade 0x355bc kind 0):
 *      _screenAlpha steps 1 -> 255, overlay opacity 1.0 -> 0, luminance rises to scene luminance.
 *
 * HARD RULE: Never opens/views images. Evaluates per-frame pixel statistics (mean luminance, mode colour).
 */

/**
 * Software rasterizer for pixel statistics on a 240x400 canvas buffer.
 * Renders rects and opacity to compute true pixel statistics:
 * - mean luminance (ITU-R BT.709: 0.2126*R + 0.7152*G + 0.0722*B)
 * - mode colour (most common pixel hex)
 */
function createRasterContext(width = LOGICAL_WIDTH, height = LOGICAL_HEIGHT, baseColor = [180, 180, 180]) {
  // Base scene buffer filled with a known scene luminance (~180)
  const totalPixels = width * height;
  const rBuf = new Uint8Array(totalPixels).fill(baseColor[0]);
  const gBuf = new Uint8Array(totalPixels).fill(baseColor[1]);
  const bBuf = new Uint8Array(totalPixels).fill(baseColor[2]);

  const fills = [];
  let currentFillStyle = '#000';
  let currentGlobalAlpha = 1;

  const parseColor = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(style);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
    return [0, 0, 0];
  };

  const ctx = {
    canvas: { width, height },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const src = (y + row) * width + x + col, dst = (row * w + col) * 4;
        data.set([rBuf[src], gBuf[src], bBuf[src], 255], dst);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const dst = (y + row) * width + x + col, src = (row * image.width + col) * 4;
        rBuf[dst] = image.data[src]; gBuf[dst] = image.data[src + 1]; bBuf[dst] = image.data[src + 2];
      }
    },
    fillStyle: '#000',
    globalAlpha: 1,
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
      const [cr, cg, cb] = parseColor(ctx.fillStyle);
      const alpha = ctx.globalAlpha;
      const x0 = Math.max(0, Math.min(width, Math.round(x)));
      const y0 = Math.max(0, Math.min(height, Math.round(y)));
      const x1 = Math.max(0, Math.min(width, Math.round(x + w)));
      const y1 = Math.max(0, Math.min(height, Math.round(y + h)));
      for (let py = y0; py < y1; py++) {
        const row = py * width;
        for (let px = x0; px < x1; px++) {
          const idx = row + px;
          rBuf[idx] = Math.round(rBuf[idx] * (1 - alpha) + cr * alpha);
          gBuf[idx] = Math.round(gBuf[idx] * (1 - alpha) + cg * alpha);
          bBuf[idx] = Math.round(bBuf[idx] * (1 - alpha) + cb * alpha);
        }
      }
    },
    getPixelStats(rect = null) {
      const rx0 = rect ? rect.x : 0;
      const ry0 = rect ? rect.y : 0;
      const rx1 = rect ? rect.x + rect.w : width;
      const ry1 = rect ? rect.y + rect.h : height;
      const regionPixels = (rx1 - rx0) * (ry1 - ry0);
      let sumL = 0;
      const counts = Object.create(null);
      let maxCount = 0;
      let mode = '#000000';
      for (let py = ry0; py < ry1; py++) {
        const row = py * width;
        for (let px = rx0; px < rx1; px++) {
          const idx = row + px;
          const r = rBuf[idx];
          const g = gBuf[idx];
          const b = bBuf[idx];
          const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumL += l;
          const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
          const c = (counts[hex] || 0) + 1;
          counts[hex] = c;
          if (c > maxCount) {
            maxCount = c;
            mode = hex;
          }
        }
      }
      return {
        meanL: sumL / regionPixels,
        modeColor: mode,
        fills: [...fills],
      };
    },
  };
  return ctx;
}

const VIEWPORT_RECT = { x: 0, y: 52, w: 240, h: 296 };

const createMockRenderer = (ctx) => {
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return host;
};

// ---------------------------------------------------------------------------
// 1. Opcode 45 (Map Cover) Direction Tests
// ---------------------------------------------------------------------------

test('Opcode 45 CoverOut (scene exit) darkens to black monotonically', () => {
  const total = 10;
  const luminances = [];
  const modes = [];

  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverOut', type: 10, speed: 1, counter, total });
    const stats = ctx.getPixelStats(VIEWPORT_RECT);
    luminances.push(stats.meanL);
    modes.push(stats.modeColor);
  }

  // Frame 0 (counter 10, progress 0): full scene visible
  assert.ok(luminances[0] > 150, `initial luminance should be bright: ${luminances[0]}`);

  // Must monotonically decrease as the black cover wipes in
  for (let i = 1; i < luminances.length; i++) {
    assert.ok(
      luminances[i] <= luminances[i - 1],
      `CoverOut luminance must fall monotonically: frame ${i - 1}=${luminances[i - 1]} -> frame ${i}=${luminances[i]}`,
    );
  }

  // Final frame (counter 0, progress 10): fully covered in black
  const finalL = luminances[luminances.length - 1];
  const finalMode = modes[modes.length - 1];
  assert.ok(finalL < 5, `final luminance inside viewport must be dark: ${finalL}`);
  assert.equal(finalMode, '#000000', 'mode colour at end of CoverOut must be black');
});

test('Opcode 45 CoverIn (scene entry) lightens to scene monotonically', () => {
  const total = 10;
  const luminances = [];
  const modes = [];

  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 1, counter, total });
    const stats = ctx.getPixelStats(VIEWPORT_RECT);
    luminances.push(stats.meanL);
    modes.push(stats.modeColor);
  }

  // Frame 0 (counter 10, progress 0): fully covered in black
  assert.ok(luminances[0] < 5, `initial CoverIn luminance must be dark: ${luminances[0]}`);
  assert.equal(modes[0], '#000000', 'initial mode colour of CoverIn must be black');

  // Must monotonically increase as the black cover uncovers
  for (let i = 1; i < luminances.length; i++) {
    assert.ok(
      luminances[i] >= luminances[i - 1],
      `CoverIn luminance must rise monotonically: frame ${i - 1}=${luminances[i - 1]} -> frame ${i}=${luminances[i]}`,
    );
  }

  // Final frame (counter 0, progress 10): fully uncovered/clear scene
  const finalL = luminances[luminances.length - 1];
  assert.ok(finalL > 150, `final luminance must be bright: ${finalL}`);
});

test('Opcode 45 scene transition sequence: Exit darkens -> Entry lightens (no inversion)', () => {
  const total = 5;
  const transitionLuminances = [];

  // 1. Room exit with coverOut
  for (let c = total; c >= 0; c--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [180, 180, 180]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverOut', type: 5, speed: 2, counter: c, total });
    transitionLuminances.push({ phase: 'exit', counter: c, meanL: ctx.getPixelStats(VIEWPORT_RECT).meanL });
  }

  // 2. Room entry with coverIn
  for (let c = total; c >= 0; c--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [180, 180, 180]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverIn', type: 5, speed: 2, counter: c, total });
    transitionLuminances.push({ phase: 'entry', counter: c, meanL: ctx.getPixelStats(VIEWPORT_RECT).meanL });
  }

  const exitL = transitionLuminances.filter((e) => e.phase === 'exit').map((e) => e.meanL);
  const entryL = transitionLuminances.filter((e) => e.phase === 'entry').map((e) => e.meanL);

  // Exit: bright -> dark
  assert.ok(exitL[0] > exitL[exitL.length - 1], 'exit must go from bright to dark');
  // Entry: dark -> bright
  assert.ok(entryL[0] < entryL[entryL.length - 1], 'entry must go from dark to bright');
  // Boundary: end of exit and start of entry are both at minimum luminance
  assert.ok(exitL[exitL.length - 1] < 5, 'exit ends in black');
  assert.ok(entryL[0] < 5, 'entry starts in black');
});

// ---------------------------------------------------------------------------
// 2. Opcode 41 (Map Blind) Direction Tests
// ---------------------------------------------------------------------------

test('Opcode 41 BlindOut (mode 1) darkens; BlindIn (mode 0) lightens', () => {
  const total = 20;

  // BlindOut (leaving room): stripes grow 0 -> 20px
  const outL = [];
  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'blind', mode: 1, type: 2, counter, total });
    outL.push(ctx.getPixelStats(VIEWPORT_RECT).meanL);
  }
  assert.ok(outL[0] > outL[outL.length - 1], 'BlindOut must darken: initial > final');
  for (let i = 1; i < outL.length; i++) {
    assert.ok(outL[i] <= outL[i - 1], `BlindOut must decrease monotonically: ${outL[i - 1]} -> ${outL[i]}`);
  }

  // BlindIn (entering room): stripes shrink 20 -> 0px
  const inL = [];
  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'blind', mode: 0, type: 2, counter, total });
    inL.push(ctx.getPixelStats(VIEWPORT_RECT).meanL);
  }
  assert.ok(inL[0] < inL[inL.length - 1], 'BlindIn must lighten: initial < final');
  for (let i = 1; i < inL.length; i++) {
    assert.ok(inL[i] >= inL[i - 1], `BlindIn must increase monotonically: ${inL[i - 1]} -> ${inL[i]}`);
  }
});

// ---------------------------------------------------------------------------
// 3. Opcode 47 Screen Fade & Black Hold Across enterMap Tests
// ---------------------------------------------------------------------------

test('Opcode 47 exit fade darkens to black, boundary holds black, entry fade lightens to clear', () => {
  function synthMap({ id = 10, conds = ['01'], funcs = [''], imageId = 0 } = {}) {
    return {
      id, imageId, doors: [],
      conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
      functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
      strings: { entries: [] },
    };
  }

  // Map 10: exit chunk runs 47(1, 5) then 25(11)
  // Map 11: entry chunk runs 47(0, 5)
  const map10 = synthMap({ id: 10, funcs: ['', '2f0105190b'] }); // 47(1,5), 25(11)
  const map11 = synthMap({ id: 11, conds: ['01'], funcs: ['', '2f0005'] }); // 47(0,5)

  const session = new GameSession({
    mapsJson: { maps: [map10, map11] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });

  session.loadMap(10);
  assert.equal(session.snapshot().wait, 'fade');

  const transitionLog = [];
  let paintedContext = null;

  function recordFrame(tag, { paint = true } = {}) {
    const snap = session.snapshot();
    const ov = overlayForSnapshot(snap);
    if (paint) {
      paintedContext = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
      if (ov && ov.opacity > 0) {
        paintedContext.globalAlpha = Math.min(1, Math.max(0, ov.opacity));
        paintedContext.fillStyle = ov.color || '#000';
        paintedContext.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }
    }
    assert.ok(paintedContext, 'a no-paint boundary must retain an actual preceding raster');
    const stats = paintedContext.getPixelStats();
    transitionLog.push({
      tag,
      painted: paint,
      mapId: snap.mapId,
      wait: snap.wait,
      alpha: snap.alpha,
      opacity: ov?.opacity ?? 0,
      meanL: stats.meanL,
      modeColor: stats.modeColor,
    });
  }

  // Step through map 10 fade out, stopping at retirement rather than
  // conflating it with the next tick's destination Process + Render.
  let step = 0;
  while (session.snapshot().wait !== 'loader') {
    assert.ok(step < 100, 'exit must reach its bounded loader handoff');
    assert.equal(session.snapshot().mapId, 10);
    recordFrame(`step-${step++}`);
    session.tick();
  }
  recordFrame('loader-retired-no-paint', { paint: false });
  assert.deepEqual(session.snapshot().pendingLoader, {
    kind: 7, reason: 'event-map', originMapId: 10, targetMapId: 11,
  });

  // Observe the real initializer inside the public tick: LoadFrame_Process
  // has run C0, but the same frame's EventMgr_Render has not yet serviced
  // its new fade. This read-only observer does not replace the initializer.
  const enterMap = session.enterMap;
  session.enterMap = function (...args) {
    const result = enterMap.apply(this, args);
    assert.equal(this.mapId, 11);
    recordFrame('loader-process-C0-no-paint', { paint: false });
    return result;
  };
  try { session.tick(); } finally { session.enterMap = enterMap; }
  recordFrame('destination-first-render');

  // Step through map 11 fade in
  while (session.snapshot().wait === 'fade' || session.snapshot().wait === 'yield') {
    assert.ok(step < 100, 'entry fade must finish');
    session.tick();
    recordFrame(`step-${step++}`);
  }
  recordFrame(`final-step-${step++}`);

  // 1. Verify exit fade: mean luminance falls monotonically to 0, alpha reaches 0
  const exitFrames = transitionLog.filter((f) => f.mapId === 10 && f.painted);
  assert.ok(exitFrames.length >= 3, 'exit fade must take several ticks');
  for (let i = 1; i < exitFrames.length; i++) {
    assert.ok(
      exitFrames[i].meanL <= exitFrames[i - 1].meanL,
      `exit fade luminance must fall monotonically: ${exitFrames[i - 1].meanL} -> ${exitFrames[i].meanL}`,
    );
    assert.ok(
      exitFrames[i].alpha <= exitFrames[i - 1].alpha,
      `exit fade alpha must decrease: ${exitFrames[i - 1].alpha} -> ${exitFrames[i].alpha}`,
    );
  }
  const lastExit = exitFrames[exitFrames.length - 1];
  assert.equal(lastExit.alpha, 0, 'exit fade must reach alpha 0 (black)');
  assert.equal(lastExit.meanL, 0, 'exit fade must reach 0 luminance (black)');

  // 2. Original owner stages (map0/map8/map50 native traces): retirement
  // Render and following loader Process do not paint. C0 may change the
  // alpha state while the previous black raster remains held. The first
  // destination Render then ticks its new wait once; it is NOT the hold.
  const retired = transitionLog.find(f => f.tag === 'loader-retired-no-paint');
  assert.deepEqual([retired.mapId, retired.wait, retired.alpha, retired.meanL], [10, 'loader', 0, 0]);
  const initialized = transitionLog.find(f => f.tag === 'loader-process-C0-no-paint');
  assert.deepEqual([initialized.mapId, initialized.wait, initialized.alpha, initialized.meanL], [11, 'fade', 1, 0]);
  const firstDestination = transitionLog.find(f => f.tag === 'destination-first-render');
  assert.equal(firstDestination.alpha, 13, 'C0 alpha1 + first Render step trunc(255 / (5*4))=12');
  assert.ok(firstDestination.meanL > 0, 'first destination Render starts revealing the new scene');

  // 3. Verify entry fade: mean luminance rises monotonically to ~200, alpha reaches 255
  const entryFrames = transitionLog.filter((f) => f.mapId === 11 && f.painted);
  assert.ok(entryFrames.length >= 3, 'entry fade must take several ticks');
  for (let i = 1; i < entryFrames.length; i++) {
    assert.ok(
      entryFrames[i].meanL >= entryFrames[i - 1].meanL,
      `entry fade luminance must rise monotonically: ${entryFrames[i - 1].meanL} -> ${entryFrames[i].meanL}`,
    );
    assert.ok(
      entryFrames[i].alpha >= entryFrames[i - 1].alpha,
      `entry fade alpha must increase: ${entryFrames[i - 1].alpha} -> ${entryFrames[i].alpha}`,
    );
  }
  const finalFrame = transitionLog[transitionLog.length - 1];
  assert.equal(finalFrame.alpha, 255, 'entry fade must reach alpha 255 (clear)');
  assert.ok(finalFrame.meanL > 150, 'final frame must be fully clear and bright');
});
});

// --- tests/rop1-scrollbar-inclusive-pixel.test.js ---
await __suiteDescribe("rop1-scrollbar-inclusive-pixel", async () => {
  const parse = __imp_1_parse;
// Original CharSelMenu first Render at153405: both arrows are RGB56519017.
// Independent literal inclusive spans; no call to the product arrow generator.
const rows = [
  [114,177,177],[115,177,177],[116,176,178],[117,176,178],
  [118,175,179],[119,175,179],[120,175,179],
  [216,175,179],[217,175,179],[218,175,179],[219,176,178],
  [220,176,178],[221,177,177],[222,177,177],
];
const arrow = new Set(rows.flatMap(([y,x0,x1]) => Array.from({length:x1-x0+1},(_,i)=>y*240+x0+i)));
assert.equal(arrow.size,46);
const bar = { x:175,y:117,len:88,totalPages:2,currentPage:1 };
function background(ctx) { ctx.fillStyle='rgb(230,230,230)';ctx.fillRect(0,0,240,400); }
function different(ctx,page=1) {
  const pixels=ctx.getImageData(0,0,240,400).data;let count=0;
  for(let p=0;p<96000;p++) {
    const x=p%240,y=Math.floor(p/240),track=x>=176&&x<=178&&y>=124&&y<212;
    const thumb=track&&y>=124+44*(page-1)&&y<168+44*(page-1);
    const expected=arrow.has(p)?19017:thumb?21130:track?65535:59196;
    const word=((pixels[4*p]>>3)<<11)|((pixels[4*p+1]>>2)<<5)|(pixels[4*p+2]>>3);
    if(word!==expected)count++;
    assert.equal(pixels[4*p+3],255);
  }
  return count;
}

test('Pack1 scrollbar includes zero-length arrow tips and endpoints at exact RGB565; legacy stays unchanged',()=>{
  const env=createSoftwareCanvas(process.cwd());
  try {
    for(const page of [1,2]) for(const nativeInclusiveLines of [false,true]) {
      const ctx=env.createCanvas(240,400).getContext('2d');background(ctx);
      paintScrollbar(ctx,{...bar,currentPage:page},{nativeInclusiveLines});
      assert.equal(different(ctx,page),nativeInclusiveLines?0:24);
    }
  } finally { env.restore(); }
});

const source=readFileSync(new URL('../src/app.js',__TESTS_URL),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module',range:true});
const node=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='commitMenuComposition');
const pointCommit=ast.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='commitSecondaryRenderPoint');
assert.ok(node);
assert.ok(pointCommit);
test('actual menu commit activates inclusive scrollbar only for Pack1 and rejects stale paint',()=>{
  const env=createSoftwareCanvas(process.cwd());
  try {
    for(const pack of [1,2,3,4,5,6]) {
      const ctx=env.createCanvas(240,400).getContext('2d'),live={open:true,epoch:7,rev:3,tab:0};
      const c={GAME_PACK:{id:pack},nativeTitleReturnOwnsInput:()=>false,gate:{isCurrent:t=>t===8},
        nativeMenu:{snapshot:()=>live},menuAcquireGen:2,menuAcquireQueue:[],secondary:null,
        menuPaintIdentity:{epoch:7,rev:2,seq:0},stampMenuPaintIdentity(){},
        paintNativeMenu,renderer:{ctx,present(){},drawSpriteParts(){background(ctx);},drawAnchored(){}},
        itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
        notify(error){throw Error(error);}};
      vm.createContext(c);vm.runInContext(source.slice(...node.range)+'\n'+source.slice(...pointCommit.range),c);
      const assets={noteImages:[],noteParts:Array(81).fill({}),rmni:Array(10).fill({}),rmnt:[{}],rpt1:Array(10).fill({})};
      const prepared={...live,acquireGen:2,acquireHead:null,secondary:null,assets,
        ops:{tab:0,draws:[{op:'scrollbar',...bar},{op:'cancel',child:9,x:240,y:400,anchor:0x24}]}};
      assert.equal(c.commitMenuComposition(prepared,8),'painted');
      assert.equal(different(ctx),pack===1?0:24,`pack${pack}`);
      const before=Buffer.from(ctx.getImageData(0,0,240,400).data);live.rev++;
      assert.equal(c.commitMenuComposition(prepared,8),'stale');
      assert.deepEqual(Buffer.from(ctx.getImageData(0,0,240,400).data),before);
    }
  } finally { env.restore(); }
});
});

// --- tests/rop1-sfx-streams.test.js ---
await __suiteDescribe("rop1-sfx-streams", async () => {
  const parse = __imp_0_parse;
/** Actual Pack1 owner + boot/menu wiring, controlled media API only.
 * APK AudioBridge: init maxStreams=8; requestSound coalesces pending load;
 * playSound priority=1/new streamId; applySoundVolume visits latest id.
 * Native MainFrame_Initialize 0x4e45c -> SM_soundMgrInit 0x5c860 ->
 * LoadEffectSound 0x5c790 loads ids 0..10 before title interaction.
 * No physical audio/decoder timing equivalence is claimed here.
 */

const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n);
function actual(name) {
  const found = nodes.filter(n => n?.id?.name === name ||
    n?.declarations?.some(d => d.id?.name === name));
  assert.equal(found.length, 1, `exact actual declaration ${name}`);
  return source.slice(found[0].start, found[0].end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'installFirstGestureHooks', 'createAudioOwner', 'sfxEntry',
  'preloadNativeEffectSounds', 'previewMenuSound', 'playEffectSound',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

function fixture({ pack = 1, readyState = 0, pendingPlay = false } = {}) {
  const players = [], plays = [], notices = [], rejections = [];
  const audioByName = new Map(Array.from({ length: 11 }, (_, i) => [
    `snd/_S_EFF_${String(i).padStart(2, '0')}.ogg`, { src: `eff-${i}.ogg` },
  ]));
  const context = vm.createContext({
    GAME_PACK: { id: pack }, manifest: { audioByName }, muted: false,
    sfxEnabled: true, noticeSeq: 0, gate: { isCurrent: () => true },
    notify: message => notices.push(message),
    Audio: function Audio(src) {
      const el = {
        src, readyState, currentTime: 0, volume: 1, pauses: 0, loads: 0,
        removed: false, onended: null, onerror: null, oncanplaythrough: null,
        play() {
          plays.push(el);
          return pendingPlay ? new Promise((resolve, reject) => rejections.push({ resolve, reject })) : Promise.resolve();
        },
        pause() { el.pauses++; },
        load() { el.loads++; },
        removeAttribute() { el.removed = true; el.src = ''; },
      };
      players.push(el);
      return el;
    },
  });
  vm.runInContext(definitions + '\n' + actual('audioOwner'), context);
  const owner = vm.runInContext('audioOwner', context);
  return {
    context, owner, players, plays, notices, rejections,
    ready(el) { el.readyState = 4; el.oncanplaythrough(); },
    run(code) { return vm.runInContext(code, context); },
  };
}

test('actual Pack1 preload helper starts all 11 sample loads without playing', () => {
  const f = fixture();
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.players.length, 11);
  assert.equal(f.plays.length, 0);
  assert.equal(f.owner.snapshot().liveSfx, 0);
  for (const [i, el] of f.players.entries()) {
    assert.equal(el.src, `eff-${i}.ogg`);
    assert.equal(el.preload, 'auto');
    assert.equal(el.loads, 1);
  }
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.players.length, 11, 'duplicate preload does not recreate sample handles');
});

test('actual boot starts sample loading after manifest and before later asset stages', async () => {
  const f = fixture();
  const marker = new Error('stop fixture after audio bootstrap');
  const seen = [];
  Object.assign(f.context, {
    request: 0, startBtn: { disabled: false }, gate: { issue: () => 1, isCurrent: () => true },
    fetchJson: async () => ({}), isFontData: () => true,
    location: { href: 'https://example.invalid/game/' }, siteBaseFromUrl: () => '/',
    loadManifest: () => { seen.push('manifest'); return f.context.manifest; },
    loadSprites: () => { seen.push(f.players.length); throw marker; },
    reportError: error => { assert.equal(error, marker); },
  });
  f.run(actual('boot'));
  await f.run('boot()');
  assert.deepEqual(seen, ['manifest', 11]);
  assert.equal(f.plays.length, 0);
});

test('three requests before readiness collapse to one play on readiness', () => {
  const f = fixture();
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending-load');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'coalesced-loading');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'coalesced-loading');
  assert.equal(f.players.length, 1);
  assert.equal(f.plays.length, 0);
  f.ready(f.players[0]);
  assert.equal(f.plays.length, 1);
  assert.equal(f.players[0].removed, true, 'non-playing loader released');
  assert.equal(f.owner.snapshot().liveSfx, 1);
  f.ready(f.players[0]);
  assert.equal(f.plays.length, 1, 'duplicate readiness event inert');
});

test('loaded same sample creates independent streams even while play promises are pending', async () => {
  const f = fixture({ readyState: 4, pendingPlay: true });
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  f.plays[0].currentTime = 1.25;
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  assert.equal(f.plays.length, 2);
  assert.notEqual(f.plays[0], f.plays[1]);
  assert.equal(f.plays[0].currentTime, 1.25);
  assert.equal(f.plays[0].pauses, 0);
  assert.equal(f.owner.snapshot().liveSfx, 2);
  f.rejections[0].resolve(); f.rejections[1].resolve(); await flush();
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
  assert.equal(f.plays.length, 3, 'resolved play promise does not change stream allocation');
});

test('actual menu and effect request paths share sample readiness but not stream playback', () => {
  const f = fixture({ readyState: 4 });
  f.run('preloadNativeEffectSounds(); previewMenuSound(); playEffectSound(4, 1);');
  assert.equal(f.plays.length, 2);
  assert.equal(f.plays[0].src, 'eff-4.ogg');
  assert.equal(f.plays[1].src, 'eff-4.ogg');
  assert.notEqual(f.plays[0], f.plays[1]);
});

test('ninth equal-priority stream evicts oldest across same and different samples', () => {
  const f = fixture({ readyState: 4 });
  for (let i = 0; i < 8; i++) f.owner.playSfx(`eff-${i % 2}.ogg`);
  assert.equal(f.owner.snapshot().liveSfx, 8);
  assert.ok(f.plays.every(el => !el.removed));
  assert.equal(f.owner.playSfx('eff-0.ogg'), 'pending-evicted');
  assert.equal(f.owner.snapshot().liveSfx, 8);
  assert.equal(f.plays[0].removed, true);
  assert.ok(f.plays.slice(1).every(el => !el.removed));
});

test('old stream ended/error never deletes or seeks its same-sample sibling', async () => {
  const f = fixture({ readyState: 4 });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  await flush();
  f.plays[0].onended(); f.plays[0].onerror();
  assert.equal(f.owner.snapshot().liveSfx, 1);
  assert.equal(f.plays[1].removed, false);
  assert.equal(f.notices.length, 0);
});

// Approved ROP1-B60 (S16-R3-01): the APK updates only each sample's latest
// stream; the port applies the new gain to every live effect.
test('global volume reaches every overlapping stream per sample', () => {
  const f = fixture({ readyState: 4 });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-3.ogg');
  f.owner.setVolume(0);
  assert.deepEqual(f.plays.map(el => el.volume), [0, 0, 0], 'older same-sample overlap is silenced too');
  f.plays[1].onended();
  f.owner.setVolume(5);
  assert.deepEqual(f.plays.map(el => el.volume), [1, 0, 1], 'ended newest does not restore old stream ownership');
});

for (const reset of ['mute', 'session']) {
  test(`${reset} cancels pending intent; later sample readiness never replays old intent`, () => {
    const f = fixture();
    f.owner.playSfx('eff-4.ogg');
    const loader = f.players[0];
    if (reset === 'mute') f.owner.setMuted(true); else f.owner.resetSession();
    assert.equal(loader.removed, reset === 'mute', 'session keeps the global in-flight sample bank');
    f.ready(loader); loader.onerror();
    assert.equal(f.plays.length, 0);
    assert.equal(f.notices.length, 0);
    if (reset === 'mute') f.owner.setMuted(false);
    const outcome = f.owner.playSfx('eff-4.ogg');
    assert.equal(f.players.length, 2);
    if (reset === 'mute') {
      assert.equal(outcome, 'pending-load', 'mute released its loading sample');
      assert.equal(f.plays.length, 0);
    } else {
      assert.equal(outcome, 'pending', 'session-retained sample is already ready');
      assert.equal(f.plays.length, 1, 'only the new explicit request starts a stream');
    }
  });
  test(`${reset} releases every overlapping stream; late rejection stays silent`, async () => {
    const f = fixture({ readyState: 4, pendingPlay: true });
    f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
    if (reset === 'mute') f.owner.setMuted(true); else f.owner.resetSession();
    assert.equal(f.owner.snapshot().liveSfx, 0);
    assert.ok(f.plays.every(el => el.removed));
    for (const p of f.rejections) p.reject(new Error('late failure'));
    await flush();
    assert.equal(f.notices.length, 0);
  });
}

test('load failure and late playback rejection preserve notice freshness', async () => {
  const f = fixture({ pendingPlay: true });
  f.owner.playSfx('eff-4.ogg');
  f.context.noticeSeq++;
  f.players[0].onerror();
  assert.equal(f.notices.length, 0);
  f.owner.playSfx('eff-3.ogg'); f.ready(f.players[1]);
  f.context.noticeSeq++;
  f.rejections[0].reject(new Error('network'));
  await flush();
  assert.equal(f.notices.length, 0);
});

test('loader error settles once and a later ready callback never plays failed data', () => {
  const f = fixture();
  f.owner.playSfx('eff-4.ogg');
  const loader = f.players[0];
  loader.onerror(); loader.onerror(); f.ready(loader);
  assert.equal(f.notices.length, 1);
  assert.equal(f.plays.length, 0);
  assert.equal(loader.removed, true);
});

test('muted owner neither preloads nor creates streams', () => {
  const f = fixture();
  f.owner.setMuted(true);
  f.run('preloadNativeEffectSounds()');
  assert.equal(f.owner.playSfx('eff-4.ogg'), 'muted');
  assert.equal(f.players.length, 0);
});

test('play rejection plus error notifies once and leaves same-sample sibling live', async () => {
  const f = fixture({ readyState: 4, pendingPlay: true });
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  f.rejections[0].reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
  await flush();
  f.plays[0].onerror();
  assert.equal(f.notices.length, 1);
  assert.equal(f.owner.snapshot().liveSfx, 1);
  assert.equal(f.plays[1].removed, false);
});

test('BGM pause/stop do not stop streams and SFX never replaces BGM', async () => {
  const f = fixture({ readyState: 4 });
  f.owner.startBgm('bgm:1', 'bgm.ogg'); await flush();
  f.owner.playSfx('eff-4.ogg'); f.owner.playSfx('eff-4.ogg');
  assert.equal(f.owner.snapshot().bgmKey, 'bgm:1');
  f.owner.pauseBgm(); f.owner.stopBgm();
  assert.equal(f.owner.snapshot().liveSfx, 2);
  assert.ok(f.plays.slice(1).every(el => !el.removed));
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`actual Pack${pack} owner retains legacy keyed playback without preload`, () => {
    const f = fixture({ pack });
    f.run('preloadNativeEffectSounds()');
    assert.equal(f.players.length, 0);
    assert.equal(f.owner.playSfx('eff-4.ogg'), 'pending');
    f.plays[0].currentTime = 1;
    assert.equal(f.owner.playSfx('eff-4.ogg'), 'retriggered');
    assert.equal(f.players.length, 1);
    assert.equal(f.plays[0].currentTime, 0);
  });
}
});

// --- tests/rop1-shake-render-phase.test.js ---
await __suiteDescribe("rop1-shake-render-phase", async () => {
const root=resolve(__TESTS_DIR,'..');
function session(count) {
  const map={id:900,imageId:0,doors:[],sprites:[],zones:[],conditions:{chunks:[{id:0,hex:'01'}]},
    functions:{chunks:[{id:0,hex:''},{id:1,hex:Buffer.from([49,count,14,1]).toString('hex')}]},strings:{entries:[]}};
  const s=new GameSession({mapsJson:{maps:[map]},spritesJson:{sprites:[]},imageDimensions:{0:{w:240,h:320}},nativeRandom:createPack1NativeRandom()});
  s.loadMap(900);return s;
}
test('Pack1 final shake call consumes both draws, zeroes before paint, and resumes only next tick',()=>{
  for(const count of [0,1,2,3,255]) {
    const s=session(count), witness=createPack1NativeRandom();
    for(let i=0;i<=count;i++) {
      // Approved ROP1-B99 (S03-V01, round 9): Pack1 shakeX draws from [-5, 5].
      const expected=[witness.range(-5,5),witness.range(-5,5)];s.tick();const snap=s.snapshot();
      assert.equal(snap.wait,'shake');assert.equal(snap.shake.callsLeft,count-i);
      assert.deepEqual([snap.shake.dx,snap.shake.dy],i===count?[0,0]:expected);
      assert.equal(s.nativeRandom.snapshot().draws,(i+1)*2);
    }
    s.tick();assert.equal(s.snapshot().wait,'delay');assert.equal(s.snapshot().shake,null);
    assert.deepEqual(s.nativeRandom.snapshot(),witness.snapshot());
  }
});
test('non-Pack1 progressShake keeps its existing LCG and last offset semantics',()=>{
  const s=session(2);s.gamePack={...s.gamePack,id:2};
  for(let i=0;i<3;i++)s.tick();
  assert.equal(s.game.shake.settle,true);assert.notDeepEqual([s.game.shake.dx,s.game.shake.dy],[0,0]);
  assert.equal(s.nativeRandom.snapshot().draws,0);
});
test('Pack1 skip consumes the final shake draws only while the native effect is active',()=>{
  for(const normalTicks of [0,1,4]) {
    const s=session(3),witness=createPack1NativeRandom();
    for(let i=0;i<normalTicks;i++) {
      s.tick();witness.range(-5,5);witness.range(-5,5);
    }
    if(normalTicks<4) { witness.range(-5,5);witness.range(-5,5); }
    s.setSkipEvent(true);s.tick();
    assert.equal(s.snapshot().shake,null);
    assert.deepEqual(s.nativeRandom.snapshot(),witness.snapshot());
  }
});
test('non-Pack1 shake skip leaves the shared native random stream untouched',()=>{
  const s=session(3);s.gamePack={...s.gamePack,id:2};
  const before=s.nativeRandom.snapshot();
  s.setSkipEvent(true);s.tick();
  assert.equal(s.snapshot().shake,null);
  assert.deepEqual(s.nativeRandom.snapshot(),before);
});
test('actual Pack1 builder passes shake to composed renderer without changing logical camera',async()=>{
  const h=await makeSoftwareRoom(root);
  try {
    delete h.session.pump;delete h.session.evaluateAndQueue;h.session.enterMap(103);
    for(let i=0;i<=9;i++){h.session.tick();h.session.didRender();}
    const snap=h.session.snapshot(), scene=h.c.buildSceneState(snap);
    // Approved ROP1-B325 (S04-01): the extracted builder carries the pack flag (this harness stubs GAME_PACK as non-pack-1, so the native strip is kept).
    assert.deepEqual({...scene.map.nativeShake},{dx:-1,dy:2,approvedB325:false});
    const resolved=await h.renderer.resolveSceneAssets(scene);
    assert.equal(resolved.geometry.originX,31);assert.equal(resolved.geometry.originY,99);
    const plain={...scene,map:{...scene.map}};delete plain.map.nativeShake;
    const legacy=await h.renderer.resolveSceneAssets(plain);
    assert.equal(legacy.geometry.originX,32);assert.equal(legacy.geometry.originY,97);
    assert.deepEqual({...scene.map.camera},{x:0,y:0},'shake does not alter logical camera');
  }finally{h.env.restore();}
});
test('a stale shaken scene cannot paint after a newer unshaken generation',async()=>{
  const env=createSoftwareCanvas(root);
  try {
    const canvas=env.createCanvas(240,400),r=new Renderer(canvas),bg=env.createCanvas(20,20);
    bg.getContext('2d').fillStyle='#fff';bg.getContext('2d').fillRect(0,0,20,20);
    let release;r.loadImage=()=>new Promise(done=>{release=()=>done(bg);});
    const state={screen:'scene',map:{mapW:20,mapH:20,camera:{x:0,y:0},nativeShake:{dx:-2,dy:2},background:{url:'local'},sprites:[],markers:[]}};
    const pending=r.render(state);r.invalidate();release();
    assert.equal((await pending).status,'stale');
    assert.deepEqual([...canvas.getContext('2d').getImageData(110,190,1,1).data],[0,0,0,0]);
  }finally{env.restore();}
});
test('Pack1 masks retain the still center while actual cursor/map geometry shakes',async()=>{
  const h=await makeSoftwareRoom(root),centers=[],geometries=[];
  try {
    h.session.enterMap(27);executeOne(h.session,5,[1]);executeOne(h.session,49,[2]);
    const mask=h.renderer.paintMask;
    h.renderer.paintMask=function(...args){centers.push(args.slice(0,3));return mask.apply(this,args);};
    for(let f=0;f<4;f++){
      if(f)h.session.progressShake();
      const r=await h.renderer.render(h.c.buildSceneState(h.session.snapshot()));
      geometries.push([r.geometry.originX,r.geometry.originY]);
    }
    assert.equal(centers.length,4);assert.ok(centers.every(c=>JSON.stringify(c)===JSON.stringify(centers[0])));
    assert.notDeepEqual(geometries[1],geometries[0]);assert.deepEqual(geometries[3],geometries[0]);
    executeOne(h.session,49,[2]);h.session.progressShake();
    const scene=h.c.buildSceneState(h.session.snapshot()),resolved=await h.renderer.resolveSceneAssets(scene);
    const draw=h.renderer.paintMap;
    h.renderer.paintMap=function(g,b,im,s,m,o){return draw.call(this,g,b,im,s,m,{...o,nativeShake:null});};
    h.renderer.paintComposedScene(resolved);
    assert.notDeepEqual(centers.at(-1),centers[0],'omitting the still-origin policy must be detected');
  }finally{h.env.restore();}
});
test('terminal zero is pinned to original stores after the two random calls, not before consumption',()=>{
  const n=readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const word=va=>n.read(va,4).readUInt32LE();
  assert.equal(word(0x50f48),0xe5c32042);assert.equal(word(0x50f4c),0xe5c32043);
  assert.equal(word(0x50f38),0xe3520000);assert.equal(word(0x50f40),0x1affff83);
  for(const va of [0x50f0c,0x50f24])assert.equal(va+8+((word(va)<<8)>>8)*4,0x5e4f8);
});
test('shake CPU probe is bounded and rejects missing or changed heap provenance',()=>{
  const commands=shakeCommands();assert.equal(commands.filter(c=>c.frame).length,18);
  assert.equal(commands.filter(c=>c.call==='MainFrame_Process').length,18);
  assert.ok(commands.every(c=>!c.write));
  assert.equal(shakeMaskCommands().filter(c=>c.call==='procCamera').length,3);
  assert.ok(shakeMaskCommands().every(c=>!c.write));
  assert.throws(()=>shakeNativeStates({observations:[]}));
  assert.throws(()=>shakeNativeStates({observations:Array.from({length:18},()=>({read_heap:{symbol:'_iIDMap',allocation_size:80,size:80},hex:'00'.repeat(80)}))}));
});
});

// --- tests/rop1-short-char-empty-leaf.test.js ---
await __suiteDescribe("rop1-short-char-empty-leaf", async () => {
// NB-MM-02: the Pack-1 pending-choice character shortcut (key 7) mounts the
// empty leaf when zero characters are unlocked, like the original
// GMenuFrame_OpenShortMenu key-7 arm (Initialize(1)+CharMenu_OnMsgOpen(1) at
// 0x3b2a0..0x3b2ac with NO count guard). The ordinary overview path keeps its
// zero-count refusal (bxle lr @0x3b0f4). The empty leaf is inert: nav dead
// (count<=1 @0x2fa30), OK ignored (count<=0 @0x2fa58), -3/-16 back to the
// overview (@0x2fa70 -> SetElementFunc). Packs 2..6 keep the refusal.
// Tests drive the REAL extracted app.js host functions (openSecondary,
// openReferenceShortcut, secondaryKey, secondaryRenderPoint) with stubbed
// owners and the real catalogs + menu components.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const actual = extractHostFunctions(source, [
  'openSecondary', 'openReferenceShortcut', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'secondarySourceIngame', 'decodePacked2', 'closeSecondary',
]).source;
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));

// Pending unconfirmed blocking choice (native phase-9 owner) with the given
// packed char bank: [] decodes to 25 zero states (zero unlocked), [64] holds
// row 0 at state 1 (one unlocked).
function choiceSnap(charPacked) {
  return {
    error: null, wait: 'select', queue: [], skipping: false, popup: null,
    select: { id: 'sel-short-char', confirmed: false },
    switches: { char: charPacked, keywords: [] },
  };
}

function make(charPacked = [], packId = 1) {
  const snap = choiceSnap(charPacked);
  const c = {
    buildCharacterRows, createCharacterList, createMenuOwner, advanceOwner, restampState,
    characterListKey, characterListTouch,
    shortMenuLeafFor, isUnconfirmedChoiceSnapshot, isRoomIdle,
    catalogs,
    screen: 'game', halt: null, mg: null, paused: false,
    session: { snapshot: () => snap, gamePack: { id: packId } },
    secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastPanelSig: null, pendingOverviewMenuPoint: null,
    request: 7,
    GAME_PACK: { id: packId },
    titleMount: null, lastTitleSuspended: false,
    menuOpen: false, openedTabs: [],
    nativeMenu: null, // set below (closure over c)
    openNativeMenu: (tab) => { c.menuOpen = true; c.openedTabs.push(tab); return true; },
    quickSaveOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    currentProfileSafe: () => null,
    ensureSecondaryLayer: () => null,
    focusTitleSelection: () => {},
    focusSecondaryLeaf: () => {},
    notices: [],
    notify: (message) => { c.notices.push(message); },
    syncChrome: () => {},
    menuPaints: 0,
    requestMenuPaint: () => { c.menuPaints += 1; },
    requestTitlePaint: () => {},
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: () => true,
    effects: [],
    runSecondaryEffect: (effect) => { c.effects.push(effect); },
  };
  c.nativeMenu = { isOpen: () => c.menuOpen, snapshot: () => ({ tab: 1 }) };
  vm.createContext(c);
  vm.runInContext(actual, c);
  return { c, snap };
}

test('NB-MM-02 pending-choice shortcut mounts the empty character leaf on Pack 1', () => {
  const { c } = make([], 1);
  const opened = c.openReferenceShortcut('chars');
  assert.equal(opened, true, 'choiceRef key 7 mounts the leaf with zero unlocked');
  assert.deepEqual(c.openedTabs, [1], 'tab-1 reference overview stands under the leaf');
  assert.equal(c.secondary?.kind, 'char');
  assert.equal(c.secondary?.phase, 'ingame');
  // Field-wise: extracted-host objects live in the vm realm, so deepEqual
  // would trip on the cross-realm prototype.
  assert.equal(c.secondary?.returnTo?.type, 'overview');
  assert.ok(c.secondary.owner.isLive(), 'the leaf owner stays live');
  assert.ok(Array.isArray(c.secondary.rows));
  assert.equal(c.secondary.rows.length, 0);
  const leaf = c.secondary.leaf;
  assert.equal(leaf.kind, 'char-list');
  assert.ok(Array.isArray(leaf.rows));
  assert.equal(leaf.rows.length, 0);
  assert.equal(leaf.pageCount, 1);
  // Empty render: no rows, no scrollbar, cancel still present.
  const plan = characterListPlan(leaf);
  assert.equal(plan.ops.filter((op) => op.op === 'text').length, 0);
  assert.equal(plan.ops.filter((op) => op.op === 'scrollbar').length, 0);
  assert.equal(plan.ops.filter((op) => op.op === 'fill').length, 0, 'no scrollbar track/thumb fills');
  assert.ok(plan.ops.some((op) => op.op === 'touch-zone' && op.action === 'cancel'));
});

test('NB-MM-02 ordinary path still refuses the empty leaf; packs 2..6 unchanged', () => {
  // Direct ordinary openSecondary with zero unlocked: the @0x3b0f4 guard.
  const direct = make([], 1);
  direct.c.menuOpen = true; // notebook already open
  assert.equal(direct.c.openSecondary('char', { phase: 'ingame', returnTo: { type: 'overview' } }), false);
  assert.equal(direct.c.secondary, null);
  // Non-choice idle never reaches openSecondary (overview tab only).
  const idle = make([], 1);
  idle.c.session.snapshot = () => ({ error: null, wait: null, queue: [], switches: { char: [], keywords: [] } });
  assert.equal(idle.c.openReferenceShortcut('chars'), true, 'idle shortcut opens the overview');
  assert.deepEqual(idle.c.openedTabs, [1]);
  assert.equal(idle.c.secondary, null, 'no leaf on the ordinary path');
  // Pack 2 choiceRef shortcut with zero unlocked keeps the old refusal.
  const pack2 = make([], 2);
  assert.equal(pack2.c.openReferenceShortcut('chars'), false);
  assert.equal(pack2.c.secondary, null);
  assert.deepEqual(pack2.c.openedTabs, [1], 'reference overview still stands');
  // Sanity: one unlocked character still mounts the normal leaf everywhere.
  for (const packId of [1, 2]) {
    const h = make([64], packId);
    assert.equal(h.c.openReferenceShortcut('chars'), true);
    assert.equal(h.c.secondary.leaf.rows.length, 1);
    assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  }
});

test('NB-MM-02 empty leaf keys: nav/OK inert, left/cancel return to the overview', () => {
  const { c } = make([], 1);
  assert.equal(c.openReferenceShortcut('chars'), true);
  const leaf = c.secondary.leaf;
  c.secondaryKey('up');
  c.secondaryKey('down');
  c.secondaryKey('confirm');
  c.secondaryKey('right');
  assert.equal(c.secondary.leaf, leaf, 'nav/OK/right leave the empty leaf untouched');
  assert.equal(c.effects.length, 0, 'no detail or close from nav/OK');
  assert.ok(c.secondary.owner.isLive());
  c.secondaryKey('left');
  assert.equal(c.effects.at(-1)?.type, 'close');
  assert.equal(c.effects.at(-1)?.reason, 'notebook-overview');
  c.secondaryKey('cancel');
  assert.equal(c.effects.at(-1)?.type, 'close');
  assert.equal(c.effects.at(-1)?.reason, 'cancel');
});

test('NB-MM-02 empty leaf touch: scrollbar halves inert, cancel closes', () => {
  const { c } = make([], 1);
  const owner = createMenuOwner('test-empty-char');
  const leaf = restampState({
    kind: 'char-list', rows: Object.freeze([]), selectedIndex: -1, page: 0, pageCount: 1,
  }, owner);
  c.secondary = {
    kind: 'char', owner, phase: 'ingame', returnTo: { type: 'overview' },
    leaf, detail: null, rows: Object.freeze([]), ids: null,
    renderPoint: { x: 175, y: 110 }, // CHAR_SCROLLBAR up half
  };
  const up = c.secondaryRenderPoint();
  assert.equal(up.result.state, leaf, 'scrollbar half moves no nonexistent selection');
  assert.equal(up.result.state.selectedIndex, -1);
  assert.ok(Number.isInteger(up.result.state.selectedIndex), 'never a NaN selection');
  assert.equal(up.result.effect, null);
  c.secondary.renderPoint = { x: 175, y: 212 }; // CHAR_SCROLLBAR down half
  const down = c.secondaryRenderPoint();
  assert.equal(down.result.state, leaf);
  assert.equal(down.result.effect, null);
  c.secondary.renderPoint = { x: 230, y: 390 }; // cancel zone
  const cancel = c.secondaryRenderPoint();
  assert.equal(cancel.result.effect?.type, 'close');
  assert.equal(cancel.result.effect?.reason, 'cancel');
});
});

// --- tests/rop1-slate-paint-parity.test.js ---
await __suiteDescribe("rop1-slate-paint-parity", async () => {
// Controller readiness is deferred when waitForNativeArt is active (a79e503cf);
// createMiniExitHost in tools/rop-audit/rop1-mini-exit-fast-audit.mjs dynamically asserts readiness.
test('slate picture survives background repaint on the next unchanged scheduler frame', async () => {
  const root = resolve(__TESTS_DIR, '..'), m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  try {
    h = createMiniExitHost(host, m, env, 3, { beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    await env.raster.settle(); h.advanceFrame(0); h.click('확인');
    const c = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(c.length, 1); const ctx = c[0].getContext('2d');
    const pixels = () => Buffer.from(ctx.getImageData(0, 0, 240, 400).data);
    assert.equal(h.mounted.controller.routeKeyEvent({ key: 'ArrowLeft' }).handled, true);
    h.advanceFrame(55);
    h.mounted.controller.routeKeyUp({ key: 'ArrowLeft' });
    const snap = h.mounted.session.snapshot(), painted = pixels();
    for (let i = 0; i < 3; i++) {
      h.advanceFrame(55); assert.deepEqual(h.mounted.session.snapshot(), snap);
      assert.equal(pixels().equals(painted), true, 'same slate state must retain the picture after the background is cleared');
    }
  } finally { try { h?.close(); } finally { env.restore(); } }
});

test('lock IDs 5 and 6 paint their own room25 background, not ID4 room22', async () => {
  const root = resolve(__TESTS_DIR, '..'), m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES), pictures = [];
  for (const id of [4, 5, 6]) {
    const env = createRasterMiniEnvironment(root); let h;
    try {
      h = createMiniExitHost(host, m, env, id, { beforeMount(c) {
        c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
      } });
      await env.raster.settle(); h.click('확인'); h.advanceFrame(0);
      const c = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
      assert.equal(c.length, 1);
      pictures.push(Buffer.from(c[0].getContext('2d').getImageData(0, 97, 58, 206).data));
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  assert.equal(pictures[0].equals(pictures[1]), false, 'room22 and room25 may not use the same picture');
  assert.equal(pictures[1].equals(pictures[2]), true, 'both room25 locks share the same room background');
});
});

// --- tests/rop1-slate-success.test.js ---
await __suiteDescribe("rop1-slate-success", async () => {
/** Pack-1 slate (minigame ID 3) success verdict vs the NATIVE.
 *
 * VERDICT: NATIVE CANNOT SUCCEED EITHER. The native slate has no win
 * condition: its whole interaction loop is bounded moves + layer select +
 * cancel/return, and no reachable path opens success popup 2 while
 * gameIdx==3. So bit 107 (SUC[3]) is a dead entry in the uniform 7-entry
 * table: the slate UI can never reach it, which is what keeps real play
 * unchanged. The port's flag table now carries the native 107 at [3] and the
 * VM completion arm is uniform (no id-3 special case); the slate logic still
 * has no success path, so player experience: nothing - the slate is a clue
 * viewer, not a puzzle.
 *
 * Native paths (libroomofprey1.arm32), PC+8 applied to every addls table
 * (branch in addls+4 slot is DEFAULT, case 0 starts at addls+8):
 * - ExitMiniGame @0x54234: r0==0 skips (beq @0x54244); else indexed
 *   ldrb r0,[r2,r3] @0x54260 (SUC table) then bl setSwitchEvent @0x3b884.
 *   Sole indexed writer of bit 107 (gameIdx==3, r0!=0).
 * - Success exit @0x54454 (mov r0,#1; B Exit) is reached ONLY from the
 *   result-popup confirm block @0x54360, which requires popup byte<<24 ==
 *   0x2000000, i.e. popup==2. Any gameIdx with popup 2 + confirm writes
 *   SUC[gameIdx]; popup 3 writes nothing.
 * - Main KeyProc dispatch @0x5433c (case3 -> ID3 table @0x54464).
 * - ID3 table @0x5446c: 73 keys (-16..56); only 12 non-default arms -
 *   cancel (key -16 -> Exit r0=0, no write), 4 direction moves + 4 touch
 *   move aliases (bounded step 1 / held step 3, never a popup), 3 layer
 *   selects (0/1/2, no popup). Post-action check @0x54430 explicitly skips
 *   gameIdx==3 (beq loop-back, no win check; gameIdx==1 gets the heat check).
 * - Popup setter @0x53860 stores r0 at MiniGame byte #0xc. Its r0=2
 *   (success) callers are @0x53ed0 (steam per-frame process, gated
 *   gameIdx==1 at @0x53cbc) and @0x54ccc (entries: ID0/lock win check and
 *   ID2 solved check; the ID3 table targets neither).
 * - No fixed writer of 107 anywhere: no mov r0/r1,#107 word in the binary;
 *   other setSwitchEvent callers use fixed ids (110 set; clears 70..97,
 *   112, 128, 124..127). Data-driven op55/59: 386 op55 sites in the corpus,
 *   zero with event id 107; op59 writes under-state bits, not switch events.
 *
 * Owns: this file + tests/fixtures/rop1-slate-success/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, public/assets/.
 * No image is ever opened: instruction words, addresses, counts only.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-slate-success', 'slate.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(addrs, label) {
  for (const addr of addrs) {
    assert.equal(w(addr), parseInt(FIX.words[addr], 16), `p1 ${addr} [${label}]`);
  }
}

/* ---------------- SUC table: 107 really is at [3] ---------------- */
test('rop1 slate: native SUC table @0x6e6a4 holds 107 at [3]', () => {
  assert.deepEqual([...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)], FIX.sucTable.bytes);
});

/* ---------------- ExitMiniGame: success-only indexed write ---------------- */
test('rop1 slate: ExitMiniGame writes SUC[gameIdx] on success only (words)', () => {
  checkWords(['0x5423c', '0x54244', '0x54260', '0x54264'], 'exit');
  assert.equal(branchTarget(0x54264), 0x3b884, 'bl @0x54264 -> setSwitchEvent');
  // r0==0 (failure/return/cancel) skips the table write entirely.
  assert.equal(branchTarget(0x54244), 0x54268, 'beq @0x54244 skips the write');
});

/* ---------------- success gate: popup==2 + confirm ---------------- */
test('rop1 slate: success exit needs popup==2; r0=1 path is popup-driven, not id-driven (words)', () => {
  // Popup byte #0xc, shifted: r1 = popup<<24; cmp against 0x2000000 means popup==2.
  checkWords(['0x542e4', '0x542e8', '0x54360', '0x5436c', '0x54370', '0x54374', '0x54454'], 'gate');
  assert.equal(branchTarget(0x54370), 0x54454, 'only beq @0x54370 reaches mov r0,#1');
  assert.equal(branchTarget(0x54460), 0x54234, 'B @0x54460 -> ExitMiniGame(1)');
  assert.equal(branchTarget(0x54380), 0x54234, 'B @0x54380 -> ExitMiniGame(0)');
});

/* ---------------- main dispatch: PC+8, case3 is the slate table ---------------- */
test('rop1 slate: KeyProc dispatch @0x5433c routes gameIdx 3 to @0x54464 (words)', () => {
  checkWords(['0x5433c', '0x54340', '0x54344', '0x54348', '0x5434c', '0x54350', '0x54354', '0x54358', '0x5435c'], 'dispatch');
  // PC+8: addls @0x5433c reads PC as 0x54344, so 0x54340 is DEFAULT, case 0 starts 0x54344.
  assert.equal(branchTarget(0x54340), 0x54430, 'DEFAULT (gameIdx>6) -> post-action check');
  const want = FIX.mainDispatch.cases;
  for (const [idx, target] of Object.entries(want)) {
    assert.equal(branchTarget(0x54344 + Number(idx) * 4), parseInt(target, 16), `case ${idx}`);
  }
  assert.equal(branchTarget(0x54350), 0x54464, 'case 3 = slate table');
});

/* ---------------- ID3 table: exhaustive decode, 12 live arms ---------------- */
test('rop1 slate: ID3 table @0x5446c is moves + layer-select + cancel only (words)', () => {
  checkWords(['0x54464', '0x5446c', '0x54470'], 'id3head');
  assert.equal(branchTarget(0x54470), 0x54b9c, 'addls+4 slot is DEFAULT (loop-back)');
  // Decode all 73 B-targets in-test; the non-default set must equal the fixture exactly.
  const base = 0x54474;
  const live = {};
  for (let idx = 0; idx < 73; idx += 1) {
    const at = base + idx * 4;
    const t = branchTarget(at);
    if (t !== 0x54b9c) live[String(idx)] = `0x${t.toString(16)}`;
  }
  assert.deepEqual(live, FIX.nonDefault, 'exhaustive ID3 arms: no hidden success/failure arm');
  checkWords(
    ['0x54474', '0x544a4', '0x544a8', '0x544ac', '0x544b0', '0x54540', '0x5455c', '0x54574', '0x5457c', '0x54584', '0x5458c', '0x54594'],
    'id3arms',
  );
  // Cancel arm exits with r0=0: writes nothing (matches port onExit 'return').
  checkWords(['0x54c20'], 'cancel');
  assert.equal(branchTarget(0x54c24), 0x54234, 'BL @0x54c24 -> ExitMiniGame(0)');
  // Post-action check skips gameIdx==3: loop-back, no win check (gameIdx==1 gets heat).
  checkWords(['0x54430', '0x54434', '0x54438', '0x5443c'], 'postcheck');
  assert.equal(branchTarget(0x54434), 0x54b9c, 'gameIdx==3 -> loop, nothing checked');
  assert.equal(branchTarget(0x5443c), 0x54c68, 'gameIdx==1 -> heat check');
});

/* ---------------- popup setter + success openers are gameIdx-gated ---------------- */
test('rop1 slate: success popup openers cannot run with gameIdx==3 (words)', () => {
  // @0x53860 stores r0 at MiniGame byte #0xc (2 = success, 3 = failure).
  checkWords(['0x538a8', '0x538b4'], 'popupstore');
  // r0=2 callers: steam frame process and the shared win-check block.
  checkWords(['0x53ecc', '0x53ed0', '0x54cc8', '0x54ccc', '0x54ca4', '0x54ca8', '0x54cac', '0x54cb0', '0x54cb4', '0x54b70', '0x54b78', '0x54b7c', '0x54b80'], 'openers');
  assert.equal(branchTarget(0x53ed0), 0x53860, 'steam success -> popup setter');
  assert.equal(branchTarget(0x54ccc), 0x53860, 'win-check success -> popup setter');
  // Steam process gate: r5 = ldrsb gameIdx; gameIdx!=1 returns without touching popups.
  checkWords(['0x53c28', '0x53c2c', '0x53c30', '0x53cbc', '0x53cc0'], 'steamgate');
  // Win-check entries come only from the ID0/lock block and the ID2 solved check.
  // The ID3 table (proven exhaustive above) targets neither 0x54b70 nor 0x54ca4.
  const id3targets = new Set(Object.values(FIX.nonDefault).map((s) => parseInt(s, 16)));
  assert.ok(!id3targets.has(0x54b70) && !id3targets.has(0x54ca4), 'ID3 reaches no win check');
  // Timeout opens failure (r0=3), never success.
  assert.equal(branchTarget(0x54b80), 0x53860, 'timeout -> popup setter with r0=3');
});

/* ---------------- no other writer of 107 ---------------- */
test('rop1 slate: no fixed instruction word writes event 107; corpus op55 never uses id 107', () => {
  const n = (BIN.length - 4) >> 2;
  let direct = 0;
  for (let i = 0; i < n; i += 1) {
    const word = BIN.readUInt32LE(i * 4);
    if (word === 0xe3a0106b || word === 0xe3a0006b) direct += 1;
  }
  assert.equal(direct, 0, 'no mov r0/r1,#107 in the binary');
  // Other setSwitchEvent callers: fixed ids only (110 set; clears 70..97, 112, 128, 124..127).
  assert.equal(w('0x3d620'), 0xe3a0006e, 'timer path sets bit 110, not 107');
  // Corpus scan: op55 is the data-driven event writer; none of its sites names 107.
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
  const maps = Array.isArray(mapsJson) ? mapsJson : mapsJson.maps;
  let sites = 0;
  const with107 = [];
  for (const m of maps) {
    for (const c of (m?.functions?.chunks ?? [])) {
      if (!c.hex) continue;
      const raw = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < raw.length) {
        const op = raw[i]; i += 1;
        assert.ok(op <= 59, `opcode ${op} in map ${m.id} chunk ${c.id}`);
        const operands = [...raw.subarray(i, i + FUNCTION_WIDTHS[op])]; i += FUNCTION_WIDTHS[op];
        if (op === 55) {
          sites += 1;
          if (operands[0] === 107) with107.push([m.id, c.id, operands]);
        }
      }
    }
  }
  assert.equal(sites, FIX.corpus.op55sites, 'op55 site count');
  assert.deepEqual(with107, [], 'no op55 site writes event 107');
});

/* ---------------- port parity: same interactions, same exit, no verdict ---------------- */
test('rop1 slate port: id 3 offers moves + layer-select + return, and can never succeed', () => {
  // Exhaust the port interaction surface: every layer, every direction incl.
  // hold-step, clamping extremes, confirms at every stage, then cancel.
  for (let layer = 0; layer < 3; layer += 1) {
    const s = createMiniGame(3);
    s.dispatch({ type: 'confirm' }); // instructions -> interaction
    s.dispatch({ type: 'selectLayer', layer });
    for (const direction of ['up', 'down', 'left', 'right']) {
      s.dispatch({ type: 'slateMove', direction });
      s.dispatch({ type: 'slateMove', direction, heldMs: 10000 });
      assert.notEqual(s.snapshot().popup, POPUP_SUCCESS, `no success popup (layer ${layer}, ${direction})`);
    }
    s.dispatch({ type: 'slateMove', dx: 1000000, dy: -1000000 }); // clamped, still playing
    assert.equal(s.snapshot().popup, -1, 'clamped extremes stay in interaction');
    s.dispatch({ type: 'confirm' }); // interaction confirm is a no-op for slate
    assert.equal(s.snapshot().popup, -1, 'confirm never submits the slate');
    s.dispatch({ type: 'exit' });
    assert.equal(s.takeResult().outcome, 'return', 'cancel finishes return, writes nothing');
  }
  // Timeout and failure carry no flag either.
  const t = createMiniGame(3);
  t.dispatch({ type: 'confirm' });
  t.dispatch({ type: 'timeout' });
  assert.equal(t.takeResult().successFlag, null, 'timeout sets no flag (native: bit 110 + GameOver 0)');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port carries the native SUC[3]=107 (FIXED)');
});

/* ---------------- FIXED: id-3 success no longer throws at the VM seam ---------------- */
test('rop1 slate port: vm.js completes id 3 through the shared writer (no guard)', () => {
  const synthMap = ({ id = 900, conds = ['01'], funcs = ['0e01'] } = {}) => ({
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: conds.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  });
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ conds: ['00', '01'], funcs: ['370501', '1303370601'] })] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  assert.equal(session.inspect(1), true);
  session.tick();
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  assert.equal(session.snapshot().pendingRequest.id, 3, 'pending minigame is id 3');
  // FIXED: the explicit id-3 success resolves through the same setSwitchEvent
  // arm as ids 0..6 and latches native bit 107. A move back to a throw here
  // fails this and tests/rop1-minigame3-flag.test.js. Real play is unchanged:
  // the slate UI above never opens success popup 2, so this seam is never
  // reached by the certified route.
  session.resolveMinigame({ id: 3, outcome: 'success' });
  assert.equal(getSwitchEvent(session.game, 107), 1, 'bit 107 latched by the shared writer');
});
});
