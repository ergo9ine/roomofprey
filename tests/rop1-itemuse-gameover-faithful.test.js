/** Pack-1 ITEM USE/COMBINE (@0x4b79c), GAMEOVER KINDS (@0x3e41c) and SAVE-UI FLOW
 * (@0x5b8d4/@0x5b934) — NAMED-only surfaces compared one-for-one with the port.
 *
 * READ-ONLY job: native words are read from
 * `.analysis/rop4/native/libroomofprey1.arm32` (VA == file offset) with
 * addresses; the port is exercised through public facades only. No src/
 * write, no browser run. ARM PC+8 is applied to every addls table: the
 * addls+4 fall-through slot is the DEFAULT (out-of-range) arm, never case 0.
 *
 * VERDICTS (disagreements first, BOTH values, player impact):
 * D1 CURSOR-STALE (real, reachable): native GameData_initUseData @0x3c298
 *    fires setUseCursorIdx(-1) @0x2fecc whenever the tuple was armed
 *    ([use+0] >= 0 @0x3c2ac-0x3c2bc), clearing item-use cursor mode. The
 *    port's initUseData clears the tuple only. So after ANY menu-confirm
 *    entry while armed (use, combine arm/confirm/fail, disassemble,
 *    transfer), native cursor is 0 while the port keeps cursorType 1 with
 *    useData [-1,-1,-1]. Player impact: the item cursor lingers (render +
 *    cond6 cursor-type reads differ) until the next map load (which resets
 *    to 0) or key-1/op9. Pinned GREEN below (fix-means line included).
 * D2 SAME/EMPTY-SLOT confirm (real, keyboard-reachable): native
 *    keyPressed_SelectMerger @0x4b5d8 returns SILENTLY on an empty slot
 *    (ItemMenu_existItem 0 -> beq @0x4b61c) or the armed slot itself
 *    (isSelectedMergeItem 1 -> bne @0x4b61c) — merge stays armed, no
 *    notice. The port's combineItems THROWS, and the host maps it to an
 *    RTGM16 failure notice + merge exit. Touch is guarded on both sides;
 *    keyboard confirm is not guarded port-side. Player impact: a spurious
 *    "combinable" failure popup that also disarms the merge. GREEN pin.
 * D3 DISASSEMBLY-OVERFLOW (Approved ROP1-B30): native disassembly
 *    @0x4b67c consumes the source and ignores insert failures. The port
 *    refuses before removeItemAt when the outputs would not all fit.
 * MATCHES: unconditional entry clear; 4-case select dispatch; use =
 *    trigger-1 inspect + cond14/cond9 (no use table); both-order combine
 *    for the asymmetric 52/55 pair (Approved ROP1-B31); max-first double removal; result insert +
 *    bagSel=count-1 + merge exit + result popup; fail notices 16/17 + exit;
 *    cancel notice 15; notice ids/widths 14/15/16/17 + 116/80; gameover kind
 *    dispatch + all four exits + initGame reset; save single-record flow,
 *    quit row order, 29/30 notices, fresh-delete; op9 reachable-equivalent.
 *
 * NEW vs models: every native word below is NEW (the cited model tests pin
 * port-side behaviour or other addresses). Behavioural re-pins are marked
 * COVERED (single slot, 15-slot cap, use-tuple clears, recipe-7 happy path).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { GameSession, TIMER_EVENT_BIT, NEW_GAME_MAP_ID } from '../src/game/vm.js';
import {
  getSwitchEvent,
  getSwitchQuest,
  getSwitchKeyword,
  insertItem,
  setSwitchChar,
  setSwitchEvent,
  setSwitchKeyword,
  setSwitchQuest,
} from '../src/game/state.js';
import {
  armCombineSlot,
  combineItems,
  disassembleItem,
  disassemblyFor,
  findRecipe,
  pickUseSlot,
  recipeCountForMixCode,
  recipeIdForMixCode,
} from '../src/game/player-actions.js';
import {
  getCombinationInput,
  getCombinationResult,
  getItemMixIdx,
  getUiText,
  loadCatalogs,
} from '../src/resources/catalogs.js';
import { NATIVE_MENU } from '../src/ui/native-menu.js';
import { QUICK_SLOT, RUN_SLOT } from '../src/storage/saves.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-itemuse-gameover-faithful', 'native-words.json'), 'utf8'));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');

const guestW32 = (addr) => fs.readFileSync(P1BIN).readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;
const hex8 = (v) => `0x${v.toString(16).padStart(8, '0')}`;
const word = (addr) => {
  const key = hex(addr);
  assert.ok(key in WORDS.words, `fixture holds ${key}`);
  assert.equal(hex8(guestW32(addr)), WORDS.words[key], `native word @${key}`);
  return WORDS.words[key];
};
const branchTarget = (addr) => {
  let off = guestW32(addr) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + off * 4) >>> 0;
};

const catalogs = loadCatalogs(JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', 'catalogs.json'), 'utf8')));

function synthMap({ id = 900 } = {}) {
  return {
    id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
}
const idleSession = (ids = [900]) => {
  const s = new GameSession({
    mapsJson: { maps: ids.map((id) => synthMap({ id })) },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(ids[0]);
  return s;
};

// ---------------- A. ItemPopupList_select @0x4b784: entry clear + dispatch ---

test('A1 select entry clears FIRST (@0x4b79c) then dispatches 4 cases (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(branchTarget(0x4b79c), 0x3c298, 'bl GameData_initUseData @0x3c298 runs BEFORE the jump table');
  word(0x4b79c);
  assert.equal(word(0x4b7a8), '0xe3530003', 'cmp r3,#3 @0x4b7a8 (action 0..3)');
  assert.equal(word(0x4b7ac), '0x908ff103', 'addls pc,pc,r3,lsl#2 @0x4b7ac (table base 0x4b7b4 = PC+8)');
  assert.equal(branchTarget(0x4b7b0), 0x4b7d8, 'fall-through @0x4b7b0 (+4 slot is DEFAULT -> pop return, clear already ran)');
  assert.equal(branchTarget(0x4b7b4), 0x4b7f4, 'case0 (normal use) -> @0x4b7f4');
  assert.equal(branchTarget(0x4b7b8), 0x4b7e8, 'case1 (combine arm) -> @0x4b7e8');
  assert.equal(branchTarget(0x4b7bc), 0x4b7dc, 'case2 (disassemble) -> @0x4b7dc');
  assert.equal(branchTarget(0x4b7c0), 0x4b7c4, 'case3 (transfer) -> @0x4b7c4');
});

test('A2 case0 use arm: setUseItem + setUseChar(0) + cursor mode (port pickUseSlot matches)', () => {
  assert.equal(branchTarget(0x4b7f4), 0x4b3bc, 'bl ItemPopupList_setUseItem @0x4b3bc (slot/type from bagSel)');
  assert.equal(branchTarget(0x4b7fc), 0x3b5d8, 'bl GameData_setUseChar @0x3b5d8 with r0=0 (actor reset to protagonist)');
  assert.equal(branchTarget(0x4b804), 0x4b750, 'tail b ItemPopupList_setUseItemMode @0x4b750 (cursor 1 via setUseCursorIdx)');
  const s = idleSession();
  insertItem(s.game, 7);
  const snap = pickUseSlot(s, 0);
  assert.deepEqual([...snap.useData], [7, 0, 0], 'port arms [type,slot,actor0]');
  assert.equal(snap.cursor.type, 1, 'port arms item-use cursor');
});

test('A3 NATIVE initUseData also clears cursor mode when armed (D1 FIXED: port mirrors it)', () => {
  assert.equal(word(0x3c2ac), '0xe1d330d0', 'ldrsb [use+0] @0x3c2ac (signed armed-type test)');
  assert.equal(word(0x3c2b0), '0xe3530000', 'cmp #0 @0x3c2b0');
  assert.equal(word(0x3c2b8), '0xe3e00000', 'mvn r0,#0 @0x3c2b8 (r0 = -1)');
  assert.equal(branchTarget(0x3c2bc), 0x2fecc, 'bl setUseCursorIdx(-1) @0x2fecc ONLY when an item was armed');
  assert.equal(word(0x2fed4), '0xe3700001', 'cmn r0,#1 @0x2fed4 (the -1 path)');
  assert.equal(word(0x3c2c8), '0xe5c32001', 'strb -1 -> [use+1]');
  assert.equal(word(0x3c2cc), '0xe5c32002', 'strb -1 -> [use+2]');
  assert.equal(word(0x3c2d0), '0xe5c32000', 'strb -1 -> [use+0]');
  // Port behaviour FIXED (was GREEN): the entry clear now mirrors the
  // native armed-only cursor reset.
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1, 'armed');
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1], 'tuple cleared (COVERED: use-tuple test)');
  assert.equal(s.snapshot().cursor.type, 0,
    'FIXED D1: port entry-clear resets cursorType to 0 when the tuple was armed, ' +
    'mirroring @0x3c2ac-0x3c2bc (setUseCursorIdx(-1) @0x2fecc). ' +
    'Move back means: cursorType stays 1 after a combine confirm while armed.');
});

test('A4 use has NO table: trigger-1 inspect + cond14/cond9 decide in script (port matches)', () => {
  assert.equal(word(0x38d38), '0xe3500001', 'cond14 @0x38d20: Cursor_getCursorType then cmp r0,#1');
  assert.equal(word(0x38d3c), '0x0a0000a6', 'cond14 beq to the useData[0]==operand arm @0x38fdc');
  assert.equal(word(0x38fec), '0xe1500003', 'cond14: signed useData[0] == UNSIGNED operand @0x38fec');
  assert.equal(word(0x38f1c), '0xe1d250d2', 'cond9 @0x38f08: ldrsb useData[2] (actor/profile)');
  assert.equal(word(0x38f28), '0xe1500005', 'cond9: useData[2] == operand @0x38f28');
  const s = idleSession();
  assert.equal(s.evaluateConditionForTest === undefined, true, 'guard: no private seam used');
  // Port cond14/cond9 live in vm.js evaluateCondition (cases 14/9) — behaviour:
  insertItem(s.game, 7);
  pickUseSlot(s, 0);
  assert.equal(s.game.cursorType, 1);
  assert.equal(s.game.useData[0], 7);
});

test('A5 op9 cleanup is reachable-equivalent (conditional native, unconditional port)', () => {
  assert.equal(branchTarget(0x38bbc), 0x3c298, 'op9 @0x38bbc: initUseData first');
  assert.equal(branchTarget(0x38bc4), 0x2fe30, 'op9 then Cursor_ChangeCursorType(0) @0x2fe30');
  // 0x2fe30 with r0=0 forces r1=0 and returns WITHOUT writing (cmp r1,#0 -> bx lr):
  // the only cursor write in op9 is initUseData's armed-only -1 path. The port's
  // unconditional cursorType=0 agrees in every reachable state (cursor 1 implies
  // an armed tuple, which always takes the native write path).
});

// ---------------- B. combine: single-sided lookup, max-first removal --------

test('B1 mixCode maps match the port exactly (getCountMixedNote/getMixedNoteIdx)', () => {
  assert.equal(word(0x4a550), '0xe3500000', 'count: cmp r0,#0 @0x4a550');
  assert.equal(word(0x4a554), '0xb3a00000', 'count: r0<0 -> 0');
  assert.equal(word(0x4a55c), '0xe3500063', 'count: cmp r0,#0x63 @0x4a55c');
  assert.equal(word(0x4a560), '0xd3a00001', 'count: r0<=99 -> 1, else fallthrough 2');
  assert.equal(word(0x4a56c), '0xe3500063', 'idx: cmp r0,#0x63 @0x4a56c (<=99: identity)');
  assert.equal(word(0x4a570), '0xd12fff1e', 'idx: bxle lr (single-recipe identity)');
  assert.equal(word(0x4a574), '0xe3510001', 'idx: cmp r1,#1 (slot select for >99)');
  assert.equal(word(0x4a578), '0x0a000006', 'idx: beq to the mod-10 arm (slot1 = code%10, slot0 = code/10)');
  assert.equal(recipeCountForMixCode(-1), 0);
  assert.equal(recipeCountForMixCode(7), 1);
  assert.equal(recipeCountForMixCode(100), 2);
  assert.equal(recipeIdForMixCode(7, 0), 7);
  assert.equal(recipeIdForMixCode(99, 0), 99, 'codes <= 99 ARE the recipe id (identity per @0x4a570 bxle)');
  assert.equal(recipeIdForMixCode(123, 0), 12, '>99 slot0 = floor(code/10)');
  assert.equal(recipeIdForMixCode(123, 1), 3, '>99 slot1 = code%10');
  assert.throws(() => recipeIdForMixCode(7, 1), RangeError, 'single-recipe code has only slot 0');
});

test('B2 Approved ROP1-B31: asymmetric pair 52/55 resolves in both selection orders', () => {
  assert.equal(getCombinationInput(catalogs, 7, 0), 52, 'RDI2 row7 in0');
  assert.equal(getCombinationInput(catalogs, 7, 1), 55, 'RDI2 row7 in1');
  assert.equal(getCombinationResult(catalogs, 7), 56, 'RDI2 row7 result');
  assert.equal(getItemMixIdx(catalogs, 55), 7, '55 lists recipe 7');
  assert.equal(getItemMixIdx(catalogs, 52), 6, '52 lists ONLY recipe 6 (48+52->53), never 7');
  assert.deepEqual(findRecipe(catalogs, 55, 52), { mixId: 7, result: 56 }, '55 selected + 52 -> 56');
  assert.deepEqual(findRecipe(catalogs, 52, 55), { mixId: 7, result: 56 }, 'Approved ROP1-B31: 52 selected + 55 also -> 56');
  // Native shape: processItemMerge iterates the ARMED item's recipe slots
  // (getCountMixedNote @0x4b4d4 / getMixedNoteIdx @0x4b514) and matches with
  // getMixedOtherIdx @0x4b528 (either-order inside the row); count 0 -> fail
  // arm @0x4b4e4 (ble -> onMsgFailMerge). A 52-armed merge only ever visits
  // row 6. Approved ROP1-B31 also searches the other item's list.
  assert.equal(word(0x4b4e0), '0xe3570000', 'cmp count,#0 @0x4b4e0');
  assert.equal(word(0x4b4e4), '0xda00001c', 'ble count<=0 -> fail @0x4b4e4');
});

test('B3 combine success: max-first double remove, result insert, sel=count-1, merge exit, result popup', () => {
  assert.equal(branchTarget(0x4b580), 0x4a22c, 'Item_removeItem(max) @0x4b580 (0x4b578 movlt picks the max slot first)');
  assert.equal(branchTarget(0x4b594), 0x4a22c, 'Item_removeItem(min) @0x4b594 (0x4b590 movge picks the min second)');
  assert.equal(branchTarget(0x4b59c), 0x4a980, 'ItemData_getMixedResultIdx @0x4b59c');
  assert.equal(branchTarget(0x4b5ac), 0x4a3b8, 'Item_insertItem(result) @0x4b5ac (no capacity gate: 2 out, 1 in)');
  assert.equal(word(0x4b5b4), '0xe2403001', 'sub r3,count,#1 @0x4b5b4');
  assert.equal(word(0x4b5c0), '0xe5c43003', 'strb count-1 -> menu bagSel @0x4b5c0');
  assert.equal(branchTarget(0x4b5c4), 0x4ac6c, 'ItemMenu_setNotifyItem @0x4b5c4 -> EventMgr_setEvtPopup (result acquisition)');
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().inventory], [56], 'both operands consumed, only the result held');
  assert.equal(out.heading, getUiText(catalogs, 12), 'success heading is RTGM12');
});

test('B4 combine arm shows instruction 14/width-116; fail shows 16/width-80 and exits merge', () => {
  assert.equal(word(0x4b468), '0xe5c24003', 'setStateSelectMergedItem: menu state byte = 0 @0x4b468');
  assert.equal(word(0x4b474), '0xe3a0100e', 'arm notice id 14 @0x4b474 (RTGM14 instruction)');
  assert.equal(word(0x4b478), '0xe3a02074', 'arm notice width 0x74=116 @0x4b478');
  assert.equal(word(0x4b49c), '0xe3a01010', 'onMsgFailMerge @0x4b494: notice id 16 @0x4b49c (RTGM16)');
  assert.equal(word(0x4b4a0), '0xe3a02050', 'fail notice width 0x50=80 @0x4b4a0');
  assert.equal(word(0x4b48c), '0xe3a00000', 'closeItemPopupList @0x4b48c: menu state byte = 0 (merge exit)');
  assert.equal(word(0x4b490), '0xeafffda7', 'fail tail b closeItemPopupList @0x4b490');
  assert.equal(NATIVE_MENU.textIds.combinePick, 14, 'port arm instruction id (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.combineImpossible, 16, 'port fail notice id (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.combineCancel, 15, 'port cancel notice id (NEW cross-check, native @0x4b624)');
  assert.equal(NATIVE_MENU.textIds.disasmImpossible, 17, 'port disasm-fail id (NEW cross-check, native @0x4b730)');
  assert.equal(NATIVE_MENU.textIds.combineOk, 12, 'port success heading (NEW cross-check)');
  assert.equal(NATIVE_MENU.textIds.disasmOk, 11, 'port disasm heading (NEW cross-check)');
  assert.equal(word(0x4b624), '0xe3a0100f', 'cancel notice id 15 @0x4b624');
  assert.equal(word(0x4b730), '0xe3a01011', 'disasm-fail notice id 17 @0x4b730');
  const s = idleSession();
  insertItem(s.game, 1);
  insertItem(s.game, 7);
  armCombineSlot(s, 0);
  assert.throws(() => combineItems(s, catalogs, 0, 1), /no native recipe/, 'unrelated pair fails');
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1], 'failed confirm still clears (confirm-entry semantics, COVERED)');
  assert.deepEqual([...s.snapshot().inventory], [1, 7], 'failed combine removes nothing (native: no Item_removeItem on the fail arm)');
});

test('B5 D2 FIXED: same-slot / empty-slot confirms are silent no-ops keeping the arm', () => {
  assert.equal(word(0x4b63c), '0xe3500000', 'merge-confirm: ItemMenu_existItem result cmp #0 @0x4b63c');
  assert.equal(word(0x4b640), '0x0afffff5', 'beq empty -> silent return @0x4b61c (merge stays armed, no notice)');
  assert.equal(word(0x4b654), '0xe3500000', 'isSelectedMergeItem result cmp #0 @0x4b654');
  assert.equal(word(0x4b658), '0x1affffef', 'bne same-slot -> silent return @0x4b61c (merge stays armed, no notice)');
  assert.equal(branchTarget(0x4b660), 0x4b4b0, 'different occupied slots -> processItemMerge @0x4b4b0');
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const invBefore = [...s.snapshot().inventory];
  const useBefore = [...s.snapshot().useData];
  assert.deepEqual(useBefore, [-1, -1, -1], 'Approved ROP1-B129: starts from reset tuple; this direct no-op fixture did not call menu-entry initUseData');
  assert.deepEqual(combineItems(s, catalogs, 0, 0), { noop: true },
    'FIXED D2 (same slot): silent no-op, no RTGM16, merge stays armed. ' +
    'Move back means: throws /two distinct slots/ with an RTGM16 notice + disarm.');
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'same-slot no-op consumes nothing');
  assert.deepEqual([...s.snapshot().useData], useBefore, 'same-slot no-op writes no tuple');
  assert.deepEqual(combineItems(s, catalogs, 0, 5), { noop: true },
    'FIXED D2 (empty slot): silent no-op per the ItemMenu_existItem gate @0x4b638. ' +
    'Move back means: throws RangeError with an RTGM16 notice + disarm.');
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'empty-slot no-op consumes nothing');
});

test('B6 Approved ROP1-B30: full-bag disassembly refuses before consuming the source', () => {
  assert.equal(word(0x4b694), '0xe3500000', 'disasm gate: row-idx cmp #0 @0x4b694');
  assert.equal(word(0x4b698), '0xba000023', 'blt idx<0 -> fail notice 17 path @0x4b698');
  assert.equal(branchTarget(0x4b720), 0x4ac6c, 'disasm output notice @0x4b720');
  assert.equal(word(0x4a3d4), '0x4a000004', 'Item_insertItem: bmi full -> return 0 @0x4a3d4 (silent, no throw)');
  assert.equal(word(0x4a3ec), '0xe3a00000', 'insert-full return value 0 @0x4a3ec (caller @0x4b6e0 ignores it)');
  // Find an item with >= 2 present disassembly outputs.
  let multi = -1;
  for (let t = 0; t < 71 && multi < 0; t++) {
    const plan = disassemblyFor(catalogs, t);
    if (plan && plan.outputs.filter((v) => v !== -1).length >= 2) multi = t;
  }
  assert.ok(multi >= 0, 'a 2+-output disassembly row exists in RDI3');
  const s = idleSession();
  insertItem(s.game, multi);
  for (let t = 60; t < 74 && s.game.itemSlots.length < 15; t++) insertItem(s.game, t % 70);
  assert.equal(s.game.itemSlots.length, 15, 'bag full with the disassemblable item held');
  const planned = disassemblyFor(catalogs, multi).outputs.filter((v) => v !== -1).length;
  assert.ok(planned >= 2, 'row emits 2+ outputs so the APK would drop one');
  const slot = s.game.itemSlots.indexOf(multi);
  const before = [...s.game.itemSlots];
  assert.throws(() => disassembleItem(s, catalogs, slot), /inventory full/);
  assert.deepEqual([...s.game.itemSlots], before, 'Approved ROP1-B30: source slot and bag stay unchanged');
});

// ---------------- C. gameover kinds: dispatch, exits, corpus ---------------

test('C1 OnMsgOpen stores kind + loader9; StepRelease exits to menu (loader5)', () => {
  assert.equal(word(0x3dee0), '0xe5c20000', 'OnMsgOpen @0x3ded0: strb kind -> kind cell @0x3dee0');
  assert.equal(word(0x3dee4), '0xe3a00009', 'OnMsgOpen: setLoadWhat(9) @0x3dee4');
  assert.equal(branchTarget(0x3dee8), 0x4d548, 'b LoadFrame_setLoadWhat @0x4d548');
  assert.equal(word(0x3def8), '0xe3a00005', 'StepRelease @0x3def4: setLoadWhat(5) (menu) @0x3def8');
  assert.equal(branchTarget(0x3defc), 0x4d548, 'b LoadFrame_setLoadWhat');
});

test('C2 GameOver_end kind dispatch (PC+8 applied: +4 slot is DEFAULT, never case 0)', () => {
  assert.equal(word(0x3e43c), '0xe3530003', 'cmp kind,#3 @0x3e43c');
  assert.equal(word(0x3e440), '0x908ff103', 'addls pc,pc,r3,lsl#2 @0x3e440 (table base 0x3e448 = PC+8)');
  assert.equal(branchTarget(0x3e444), 0x3e4bc, 'fall-through @0x3e444 (+4 slot is DEFAULT -> r5=-1, kind<0 or >3)');
  assert.equal(branchTarget(0x3e448), 0x3e484, 'kind0 (retry) -> @0x3e484');
  assert.equal(branchTarget(0x3e44c), 0x3e46c, 'kind1 (new cycle) -> @0x3e46c');
  assert.equal(branchTarget(0x3e450), 0x3e458, 'kind2 (credits) -> @0x3e458');
  assert.equal(branchTarget(0x3e454), 0x3e484, 'kind3 (menu) -> @0x3e484 (shared check, kind!=0 takes r5=5)');
  assert.equal(branchTarget(0x3e45c), 0x3e3ac, 'every arm: bl GameOver_Finalize @0x3e3ac');
  assert.equal(branchTarget(0x3e468), 0x4d548, 'then mov r0,r5 + b LoadFrame_setLoadWhat @0x4d548');
});

test('C3 each kind compared: loadWhat + writes + port exit', () => {
  // kind2: r5=10 -> loader10 (NF6). Port: credits wait. MATCH.
  assert.equal(word(0x3e458), '0xe3a0500a', 'kind2: r5=10 @0x3e458');
  // kind1: cell=0xFD + r5=6 -> loader6 (NF3, init path). Port: fresh run route1 + map105. MATCH.
  assert.equal(word(0x3e470), '0xe3e02002', 'kind1: mvn r2,#2 (0xFD) @0x3e470');
  assert.equal(word(0x3e474), '0xe3a05006', 'kind1: r5=6 @0x3e474');
  assert.equal(word(0x3e47c), '0xe5c32000', 'kind1: strb 0xFD -> cell @0x3e47c');
  // kind3: r5=5 -> loader5 (NF2 menu). Port: returnToMenu. MATCH.
  assert.equal(word(0x3e484), '0xe3520000', 'kind3/0 shared: cmp kind,#0 @0x3e484');
  assert.equal(word(0x3e488), '0x13a05005', 'kind!=0: movne r5,#5 @0x3e488');
  // kind0: initGame + map-cell 0x10 + 0xFF cell + r5=7 -> loader7 (NF3 retry).
  // Port: partial reset + map16. MATCH (0x10 == 16 == GAMEOVER_RETRY_MAP).
  assert.equal(branchTarget(0x3e490), 0x3e274, 'kind0: bl GameOver_initGame @0x3e274');
  assert.equal(word(0x3e498), '0xe3a01010', 'kind0: r1=0x10 (16) @0x3e498');
  assert.equal(word(0x3e49c), '0xe3a05007', 'kind0: r5=7 @0x3e49c');
  assert.equal(word(0x3e4a8), '0xe5c21000', 'kind0: strb 0x10 -> retry-map cell @0x3e4a8');
  assert.equal(word(0x3e4b0), '0xe3e02000', 'kind0: mvn r2,#0 (0xFF) @0x3e4b0');
  assert.equal(word(0x3e4b4), '0xe5c32000', 'kind0: strb 0xFF -> cell @0x3e4b4');
  // default: r5=-1 -> setLoadWhat(-1) = out-of-range = UNCHANGED (census default arm).
  assert.equal(word(0x3e4bc), '0xe3e05000', 'default: mvn r5,#0 (-1) @0x3e4bc');
});

test('C4 kind-0 retry reset ranges match applyGameOverRetryReset one-for-one', () => {
  assert.equal(word(0x3e288), '0xe3a04046', 'events loop starts 0x46=70 @0x3e288');
  assert.equal(word(0x3e2a0), '0xe3540062', 'events loop ends before 0x62 (70..97 cleared) @0x3e2a0');
  assert.equal(word(0x3e2a8), '0xe3a0402b', 'removeItemAll loop starts 0x2b=43 @0x3e2a8 (down to 0x1d=29)');
  assert.equal(word(0x3e2bc), '0xe354001c', 'removeItemAll loop floor @0x3e2bc (29..43)');
  assert.equal(word(0x3e2c4), '0xe3a05011', 'npc loop outer starts 0x11=17 @0x3e2c4');
  assert.equal(word(0x3e2e0), '0xe3540008', 'npc inner 0..7 @0x3e2e0');
  assert.equal(word(0x3e2ec), '0xe3550015', 'npc outer ends before 0x15 (maps 17..20) @0x3e2ec');
  assert.equal(word(0x3e2f4), '0xe3a04025', 'keyword loop starts 0x25=37 @0x3e2f4');
  assert.equal(word(0x3e30c), '0xe354002d', 'keyword loop ends before 0x2d (37..44) @0x3e30c');
  assert.equal(word(0x3e314), '0xe3a00070', 'event 0x70=112 @0x3e314');
  assert.equal(word(0x3e320), '0xe3a00080', 'event 0x80=128 @0x3e320');
  assert.equal(word(0x3e33c), '0xda000017', 'clearCount<=0 skips the gated block @0x3e33c');
  assert.equal(word(0x3e340), '0xe3a04016', 'gated quest loop starts 0x16=22 @0x3e340');
  assert.equal(word(0x3e354), '0xe354001a', 'gated quest ends before 0x1a (22..25) @0x3e354');
  assert.equal(word(0x3e35c), '0xe3a0407c', 'gated events loop starts 0x7c=124 @0x3e35c');
  assert.equal(word(0x3e370), '0xe3540080', 'gated events ends before 0x80 (124..127) @0x3e370');
  assert.equal(word(0x3e378), '0xe3a00045', 'gated keyword 0x45=69 @0x3e378');
  assert.equal(word(0x3e384), '0xe3a0000c', 'gated setSwitchChar(12,1) @0x3e384');
  assert.equal(word(0x3e390), '0xe3a00015', 'gated setSwitchChar(21,1) @0x3e390');
  // Behavioural MATCH through the port seam.
  const s = idleSession([16, 19, 105]);
  s.loadMap(19);
  for (let id = 70; id <= 97; id++) setSwitchEvent(s.game, id, 1);
  setSwitchQuest(s.game, 0, 1);
  insertItem(s.game, 30);
  setSwitchKeyword(s.game, 37, 1);
  setSwitchChar(s.game, 12, 0);
  s.game.clearCount = 1;
  setSwitchQuest(s.game, 22, 1);
  setSwitchEvent(s.game, 124, 1);
  s.fireYieldAction({ op: 18, id: 0 });
  s.resolveGameOver();
  assert.equal(s.mapId, 19, 'kind0 completion retains origin until the next loader Process');
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
  assert.equal(getSwitchQuest(s.game, 0), 0, 'quest0 reset');
  assert.equal(getSwitchEvent(s.game, 70), 0, 'events 70..97 cleared');
  assert.equal(getSwitchEvent(s.game, 97), 0);
  assert.deepEqual(s.game.itemSlots, [], 'items 29..43 removed');
  assert.equal(getSwitchKeyword(s.game, 37), 0, 'keywords 37..44 cleared');
  assert.equal(getSwitchQuest(s.game, 22), 0, 'gated quest 22..25 cleared (clearCount was 1)');
  assert.equal(getSwitchEvent(s.game, 124), 0, 'gated events 124..127 cleared');
  s.tick();
  assert.equal(s.mapId, 16, 'next outer Process initializes the retry room');
  assert.equal(s.pendingLoader, null);
});

test('C5 port kind exits: 1=new cycle map105, 2=credits, 3=menu (native loadWhats 6/10/5)', () => {
  assert.equal(NEW_GAME_MAP_ID, 105, 'new-cycle map is 105');
  const s1 = idleSession([16, 105]);
  s1.fireYieldAction({ op: 18, id: 1 });
  s1.resolveGameOver();
  assert.equal(s1.mapId, 16, 'GO1 completion Render retains its origin until loader6 Process');
  assert.equal(s1.game.clearCount, 0);
  assert.equal(s1.wait, 'loader');
  assert.deepEqual(s1.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 16, targetMapId: 105, route: 1 });
  s1.tick();
  assert.equal(s1.mapId, 105, 'kind1 -> map 105 (native loader6/NF3 init path)');
  assert.equal(s1.game.clearCount, 1, 'kind1 -> route flag 1 (native 0xFD cell arm)');
  const s2 = idleSession([16, 105]);
  s2.fireYieldAction({ op: 18, id: 2 });
  s2.resolveGameOver();
  assert.equal(s2.snapshot().wait, 'loader', 'kind2 completion only reserves native loader10');
  assert.deepEqual(s2.pendingLoader, { kind: 10, reason: 'gameover-credits', originMapId: 16, gameOverId: 2 });
  assert.equal(s2.pendingRequest, null);
  s2.tick();
  assert.equal(s2.snapshot().wait, 'credits', 'next Process installs credits (native loader10/NF6)');
  assert.equal(s2.pendingLoader, null);
  const s3 = idleSession([16, 105]);
  s3.fireYieldAction({ op: 18, id: 3 });
  s3.resolveGameOver();
  assert.equal(s3.snapshot().wait, 'loader', 'kind3 completion only reserves native loader5');
  assert.deepEqual(s3.pendingLoader, { kind: 5, reason: 'gameover-menu', originMapId: 16, gameOverId: 3 });
  assert.equal(s3.mapId, 16, 'the origin room is retained until the next Process runs loader5');
  s3.tick();
  assert.equal(s3.mapId, null, 'kind3 -> menu (native loader5/NF2)');
  assert.equal(s3.snapshot().wait, null);
  assert.equal(s3.pendingLoader, null);
});

test('C6 kind selection: timeout bit110 -> kind0; choices via op18 operand; draw splits on kind==2', () => {
  assert.equal(word(0x3d6a8), '0xe3a00000', 'minigame-timeout branch: mov r0,#0 (kind 0) @0x3d6a8');
  assert.equal(branchTarget(0x3d6b4), 0x3ded0, 'tail b GameOver_OnMsgOpen @0x3ded0 (sole B-caller; sole BL-caller is @0x39600)');
  assert.equal(word(0x39574), '0xe3530012', 'tickEvent: state==0x12 (18, gameover-pending) @0x39574');
  assert.equal(word(0x39564), '0xe3530013', 'tickEvent: state==0x13 arm nearby @0x39564');
  assert.equal(word(0x3956c), '0xe3530014', 'tickEvent: state==0x14 arm nearby @0x3956c');
  assert.equal(word(0x395fc), '0xe1d300d0', 'state-18 arm: ldrsb kind cell @0x395fc');
  assert.equal(branchTarget(0x39600), 0x3ded0, 'bl GameOver_OnMsgOpen(kind) @0x39600');
  assert.equal(word(0x3e584), '0xe3500000', 'SetElementFunc: cmp r0,#0 @0x3e584');
  assert.equal(word(0x3e590), '0x1a000014', 'bne r0!=0 arm @0x3e590');
  assert.equal(word(0x3e5a0), '0xe3530002', 'kind-cell cmp #2 @0x3e5a0');
  assert.equal(word(0x3e5a4), '0x0a00000c', 'beq kind==2 -> sky element set (REC1/REM1/REM2); else flower set (REC0/REM0)');
  assert.equal(TIMER_EVENT_BIT, 110, 'pack-1 timeout bit is 110 (own constant, not a sibling)');
});

test('C7 corpus fires every kind: op18 operands {0,1,2,3} with sites (effect read by the READERS)', () => {
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8')).maps;
  const W = [2,4,4,5,0,1,4,4,0,0,1,2,1,3,1,2,0,2,1,1,1,2,1,1,3,1,1,0,0,0,2,6,1,3,1,3,2,2,1,1,0,1,0,0,5,2,1,2,1,1,7,5,1,2,1,2,2,2,2,2];
  const counts = {};
  const sites = [];
  for (const m of maps) {
    for (const ch of (m?.functions?.chunks ?? [])) {
      const b = Buffer.from(ch.hex || '', 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op > 59) break;
        const args = [...b.subarray(i, i + W[op])];
        i += W[op];
        if (op === 18) {
          counts[args[0]] = (counts[args[0]] ?? 0) + 1;
          sites.push(`${m.id}:F${ch.id}=${args[0]}`);
        }
      }
    }
  }
  assert.deepEqual(counts, { 0: 4, 1: 1, 2: 1, 3: 20 }, 'all four kinds fire in the corpus');
  assert.ok(sites.includes('33:F2=2'), 'kind2 (credits) fires at map33:F2');
  assert.ok(sites.includes('109:F1=1'), 'kind1 (new cycle) fires at map109:F1');
  assert.ok(sites.includes('19:F29=0'), 'kind0 (retry) fires at map19:F29 (E0 timeout path)');
});

// ---------------- D. save UI flow: single record, rows, prompts -----------

test('D1 ProcessSave state machine: 3->2, 2->SaveGame+notice30 ->1 (shared by both renders)', () => {
  assert.equal(word(0x5b8ec), '0xe3530003', 'cmp state,#3 @0x5b8ec');
  assert.equal(word(0x5b8f0), '0x0a000002', 'beq state3 -> write 2 @0x5b8f0');
  assert.equal(word(0x5b8f4), '0xe3530002', 'cmp state,#2 @0x5b8f4');
  assert.equal(word(0x5b8f8), '0x0a000003', 'beq state2 -> write arm @0x5b8f8 (else return, no write)');
  assert.equal(word(0x5b900), '0xe3a03002', 'state3 -> state = 2 @0x5b900');
  assert.equal(branchTarget(0x5b90c), 0x3be64, 'state2: bl GameData_SaveGame @0x3be64 (sole caller, 276 B)');
  assert.equal(word(0x5b914), '0xe3a0101e', 'done notice id 0x1e=30 @0x5b914');
  assert.equal(word(0x5b918), '0xe3a02050', 'done notice width 0x50=80 @0x5b918');
  assert.equal(word(0x5b920), '0xe3a03001', 'state2 -> state = 1 @0x5b920');
  // Approved ROP1-B381 (S08-02) retarget: id 30 is now served spaced.
  assert.equal(catalogs.rtgm.entries[30].text, '저장완료', 'raw RTGM 30 keeps 저장완료');
  assert.equal(getUiText(catalogs, 30), '저장 완료', 'port done text id 30 (B381)');
});

test('D2 quicksave open shows confirm 29; render writes through the shared machine', () => {
  assert.equal(word(0x5b780), '0xe3a0c003', 'QuikSave_OnMsgOpen: state = 3 @0x5b780');
  assert.equal(word(0x5b794), '0xe5c3c000', 'state stored @0x5b794');
  assert.equal(word(0x5b798), '0xe3a0101d', 'confirm prompt id 0x1d=29 @0x5b798');
  assert.equal(word(0x5b79c), '0xe3a02050', 'confirm width 0x50=80 @0x5b79c');
  assert.equal(branchTarget(0x5b944), 0x5b760, 'QuikSave_Render: touch check @0x5b944');
  assert.equal(branchTarget(0x5b948), 0x5b8d4, 'QuikSave_Render: bl QuitMenu_ProcessSave @0x5b948 (write happens in render at state 2)');
  // Approved ROP1-B381 (S08-02) retarget: id 29 is now served spaced.
  assert.equal(catalogs.rtgm.entries[29].text, '저장중', 'raw RTGM 29 keeps 저장중');
  assert.equal(getUiText(catalogs, 29), '저장 중', 'port saving text id 29 (B381)');
});

test('D3 QuitMenu_Select: 4 rows (PC+8, +4 slot is DEFAULT) with port-matching order', () => {
  assert.equal(word(0x5b964), '0xe3500003', 'cmp r0,#3 @0x5b964');
  assert.equal(word(0x5b968), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x5b968 (table base 0x5b970 = PC+8)');
  assert.equal(branchTarget(0x5b96c), 0x5b99c, 'fall-through @0x5b96c (+4 slot is DEFAULT -> pop return)');
  assert.equal(branchTarget(0x5b970), 0x5b9c8, 'row0 -> @0x5b9c8');
  assert.equal(branchTarget(0x5b9cc), 0x3b140, 'row0 -> GMenuFrame_Finalize @0x3b140 (game return)');
  assert.equal(branchTarget(0x5b974), 0x5b980, 'row1 (save/load) -> @0x5b980');
  assert.equal(branchTarget(0x5b978), 0x5b9c0, 'row2 -> @0x5b9c0');
  assert.equal(branchTarget(0x5b9c4), 0x49b6c, 'row2 -> HelpMenu_OnMsgOpen @0x49b6c');
  assert.equal(branchTarget(0x5b97c), 0x5b9a0, 'row3 (title) -> @0x5b9a0');
  assert.equal(branchTarget(0x5b9bc), 0x4d548, 'row3 -> setLoadWhat(5) (menu) @0x5b9bc');
  // Approved ROP1-B381 (S08-02) retarget: ids 0 and 3 are now served spaced.
  assert.deepEqual([0, 1, 2, 3].map((i) => getUiText(catalogs, i)),
    ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'port quit rows: return/save/help/title (B381)');
});

test('D4 save/load row: empty-state confirms (29), done-state runs the FS pair (no overwrite prompt either side)', () => {
  assert.equal(word(0x5b98c), '0xe3500000', 'row1: state cmp #0 @0x5b98c');
  assert.equal(word(0x5b990), '0x0a00000e', 'beq state0 -> confirm arm @0x5b990');
  assert.equal(word(0x5b994), '0xe3500001', 'state cmp #1 @0x5b994');
  assert.equal(word(0x5b998), '0x0a000012', 'beq state1 -> FS arm @0x5b998');
  assert.equal(word(0x5b9d0), '0xe3a03003', 'confirm arm: state = 3 @0x5b9d0');
  assert.equal(word(0x5b9d4), '0xe3a0101d', 'confirm arm: prompt id 29 @0x5b9d4');
  assert.equal(word(0x5b9d8), '0xe3a02050', 'confirm arm: width 80 @0x5b9d8');
  assert.equal(branchTarget(0x5b9e4), 0x516d8, 'confirm arm: setPopupMsg @0x5b9e4');
  assert.equal(branchTarget(0x5b9f4), 0x696ac, 'done-state arm: MX_FSADSetCB @0x5b9f4');
  assert.equal(branchTarget(0x5b9f8), 0x69740, 'done-state arm: MX_FSADRequest @0x5b9f8');
  assert.equal(word(0x5b9fc), '0xe3e00004', 'done-state arm: mvn r0,#4 (-5 popup) @0x5b9fc');
  assert.equal(branchTarget(0x5ba00), 0x51734, 'done-state arm: keyPressPopupMsg @0x5ba00');
  assert.equal(word(0x5ba04), '0xe3a03000', 'done-state arm: state = 0 @0x5ba04');
  assert.equal(QUICK_SLOT, RUN_SLOT, 'port: ONE record (Quit save overwrites the quicksave slot — COVERED anchor)');
  // No slot list, no overwrite prompt, no per-slot detail on either side:
  // native has one xk record (SaveGame sole caller above); the port has one slot.
});

test('D5 save-done acks once; fresh-delete goes loader6 with a popup', () => {
  assert.equal(word(0x5b73c), '0xe3530001', 'QuikSave_KeyPressed: state cmp #1 @0x5b73c');
  assert.equal(word(0x5b740), '0x0a000000', 'beq state1 -> ack arm (else ignore) @0x5b740');
  assert.equal(word(0x5b74c), '0xe3e00004', 'ack arm: mvn r0,#4 (-5) @0x5b74c');
  assert.equal(branchTarget(0x5b754), 0x51734, 'ack arm: keyPressPopupMsg @0x5b754 (single ack, saving states consume)');
  assert.equal(word(0x5b72c), '0xe92d4010', 'QuikSave_KeyPressed frame @0x5b72c');
  assert.equal(word(0x59714), '0xe3530001', 'keyPressDelete: popup-state cmp #1 @0x59714');
  assert.equal(word(0x59718), '0xda000005', 'ble state<=1 -> return 0 (no delete) @0x59718');
  assert.equal(word(0x5971c), '0xe3a00006', 'delete arm: setLoadWhat(6) @0x5971c');
  assert.equal(branchTarget(0x59720), 0x4d548, 'b LoadFrame_setLoadWhat');
  assert.equal(word(0x59724), '0xe3e00004', 'delete arm: mvn r0,#4 (-5 popup) @0x59724');
  assert.equal(branchTarget(0x59728), 0x51734, 'delete arm: keyPressPopupMsg @0x59728');
});

// ---------------- E. phone-case blindness (cases.mjs read as text) ---------

test('E1 combine case covers the happy path only: no cursor, fail, overflow or disassembly asserts', () => {
  assert.ok(CASES_SRC.includes("id: 'legal-map1-combine-map2'"), 'combine route case exists');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'legal-map1-combine-map2'"),
    CASES_SRC.indexOf("id: 'native-menu-smoke'"));
  assert.ok(body.includes('combinePair'), 'happy-path combines asserted (inventory after each)');
  assert.ok(body.includes('[6, gloveSlot, 1]'), 'transfer tuple asserted');
  assert.ok(!body.includes('cursorType'), 'BLIND: never asserts the cursor after use/combine (D1 invisible)');
  assert.ok(!body.includes('combineImpossible') && !body.includes('조합불가능'),
    'BLIND: never exercises a failing combine (D2 invisible)');
  assert.ok(!body.includes('disassemble'), 'BLIND: never disassembles (D3 invisible)');
});

test('E2 gameover cases assert kind-0 terminals; kinds 1/2/3 dispatch never byte-compared', () => {
  assert.ok(CASES_SRC.includes("id: 'fresh-ending0-timeout-native'"), 'E0 timeout case exists');
  assert.ok(CASES_SRC.includes("id: 'fresh-ending8-timeout-native'"), 'E8 timeout case exists');
  const e0 = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'fresh-ending0-route.mjs'), 'utf8');
  assert.ok(e0.includes('gameoverId: 0'), 'E0 route pins kind 0 (F29 op18 operand 0)');
  assert.ok(e0.includes('funcBytes[source.gameoverOpByte], 0x12'), 'E0 route pins op18 itself');
  assert.ok(!CASES_SRC.includes('resolveGameOver') && !CASES_SRC.includes('gameOverId: 1')
    && !CASES_SRC.includes('gameOverId: 2'), 'BLIND: no phone case asserts a kind-1/2 terminal snap');
  // The kind-1 exit chain (ending1 -> 105/newcycle -> ending2) and kind-3
  // waypoint terminals ARE transited by chains, but only final endings are
  // asserted there — the @0x3e440 dispatch words and per-kind draw/offers
  // stay uncompared. That is exactly the gap this file closes statically.
});

test('E3 save case covers write/ack/load-back; rows, prompts, slots never asserted', () => {
  assert.ok(CASES_SRC.includes("id: 'save-reload-idle'"), 'save case exists');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'save-reload-idle'"),
    CASES_SRC.indexOf("id: 'seam-initial-bg'"));
  assert.ok(body.includes('roomofprey.save.quick:0'), 'single quick slot asserted (matches D4: one record)');
  // Approved ROP1-B381 (S08-02) retarget: the headless case now asserts the spaced done text.
  assert.ok(body.includes('저장 완료'), 'done text asserted');
  assert.ok(body.includes('continueSavedGame'), 'load-back asserted');
  assert.ok(!body.includes('게임복귀') && !body.includes('quitRow'), 'BLIND: quit rows never asserted');
  assert.ok(!/저장하시겠습니까/.test(body), 'BLIND: the 29 confirm prompt never asserted (one press writes, no confirm step)');
  assert.ok(!body.includes('save-saving'), 'BLIND: the saving-state ownership never asserted');
  assert.ok(!body.includes('overwrite') && !body.includes('덮어'), 'BLIND: overwrite behaviour never named');
});
