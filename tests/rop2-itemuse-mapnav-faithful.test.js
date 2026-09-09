/** Pack-2 ITEM USE/COMBINE (@0x5888c) + MAP NAVIGATION (@0x44c2c): native fingerprint vs port.
 *
 * READ-ONLY job: guest ARM words are read from the analysis binary with
 * addresses (never an image); the port is imported / read as text; phone
 * cases are read as text. No src/ write, no browser run, green today.
 *
 * Method: PC+8 is APPLIED (the addls+4 slot is the DEFAULT, never case 0).
 * Branch targets are computed as addr+8+(signExtend24(word)*4).
 * Pack-1's use/combine is NOT ported here: pack 1 is table-less and
 * single-sided by its own derivation; every word below is pack 2's own.
 *
 * VERDICTS (disagreements first, both values, player impact): see
 * tests/fixtures/rop2-itemuse-mapnav-faithful/findings.json (U1-U9, N1-N4)
 * and .analysis/rop2/itemuse-mapnav-faithful.md (DIFFs; src/ is closed).
 * Defect pins below were GREEN (each asserted the CURRENT wrong port
 * behaviour with a "fix means" line). PINS MOVED (product fixed, pin now
 * asserts the native behaviour with a "move-back-means" line): U1, U2, U3,
 * U4, U6, U7, U8, U9, N1, N2, N3. LEFT: U5 (throw vs menu states 3/4/5 —
 * returning states would break sibling-owned tests/rop2-nav.test.js honest-
 * validation throws; still a defect, pin unchanged) and N4 (already MATCH).
 *
 * NEW vs models (tests/inventory-faithful.test.js pins caps incl. 0x56e44;
 * tests/worldtap-boot-faithful.test.js pins tap geometry incl. checkObject
 * @0x306fc / edge bands / canMoveMap @0x398e8; tests/rop2-surface-census.test.js
 * pins the LoadFrame PC+8 pattern; walks are covered by
 * tests/rop2-route-gates.test.js + tests/rop2-g5-routes.test.js over
 * tests/fixtures/rop2-routes/ — note: tests/rop2-routes.test.js named in the
 * brief does not exist): NEW here are the ItemPop_select dispatch words, the
 * setUseItemMode/Cursor/initUseData/changeUseItem words, the merge
 * insert-order/arm words, the onFunctions op30/op31/op46 slot branch words,
 * the changeLoadRes words + _mapToLoad triple-address + initUseData tail, and
 * every U/N defect pin.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { ROP2_ITEM_SLOT_COUNT } from '../src/game/rop2/state2.js';
import { INVENTORY_MAX_SLOTS } from '../src/game/state.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop2-itemuse-mapnav-faithful', 'words.json'), 'utf8'));
const FINDINGS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop2-itemuse-mapnav-faithful', 'findings.json'), 'utf8'));
const VM_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop2', 'vm-rop2.js'), 'utf8');
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');

const bin = fs.readFileSync(P2BIN);
const u32 = (addr) => bin.readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;
// ARM branch (b/bl): target = addr + 8 + (signed imm24 * 4). addls tables are
// data, not branches — their base is asserted as addls-addr + 8 directly.
const branchTarget = (addr) => {
  const w = u32(addr);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + off * 4) >>> 0;
};

// ---- 1. onFunctions dispatch: PC+8 applied, +4 slot is DEFAULT ----

test('usecombine/nav dispatch: onFunctions cmp/addls/DEFAULT (PC+8 applied)', () => {
  assert.equal(hex(u32(0x3e9e4)), WORDS.words['0x3e9e4'], 'cmp r0,#0x4d @0x3e9e4 (77 cases: 0x00..0x4c)');
  assert.equal(hex(u32(0x3e9e8)), WORDS.words['0x3e9e8'], 'addls pc,pc,r0,lsl#2 @0x3e9e8');
  assert.equal(hex(0x3e9e8 + 8), WORDS.targets['0x3e9e8_pc_plus_8'], 'table base 0x3e9f0 = PC+8');
  assert.equal(hex(branchTarget(0x3e9e8 + 4)), WORDS.targets['0x3e9ec_default'], 'DEFAULT: addls+4 slot @0x3e9ec -> @0x3eb4c (never case 0)');
});

test('usecombine/nav dispatch: op30/op31/op46 slot branches', () => {
  assert.equal(hex(branchTarget(0x3eaa8)), WORDS.targets['0x3eaa8_op46'], 'op46 slot @0x3eaa8 -> @0x3f084 (_mapToLoad store)');
  assert.equal(hex(branchTarget(0x3ea68)), WORDS.targets['0x3ea68_op30'], 'op30 slot @0x3ea68 -> @0x3eef8 (NOT 0x3f01c: that is op33-36 setObjScript)');
  assert.equal(hex(branchTarget(0x3ea6c)), WORDS.targets['0x3ea6c_op31'], 'op31 slot @0x3ea6c -> @0x3eeec (give item + unconditional popup)');
});

// ---- 2. ItemPop_select dispatch + setUseItemMode entry ----

test('usecombine: ItemPop_select dispatch (PC+8 applied) + use-case arms', () => {
  assert.equal(hex(u32(0x588f4)), WORDS.words['0x588f4'], 'cmp r3,#3 @0x588f4 (4 menu cases)');
  assert.equal(hex(u32(0x588f8)), WORDS.words['0x588f8'], 'addls pc,pc,r3,lsl#2 @0x588f8');
  assert.equal(hex(0x588f8 + 8), WORDS.targets['0x588f8_pc_plus_8'], 'table base 0x58900 = PC+8');
  assert.equal(hex(branchTarget(0x58900)), WORDS.targets['0x58900_idx0_use'], 'idx0 use -> @0x5896c');
  assert.equal(hex(branchTarget(0x58904)), WORDS.targets['0x58904_idx1_merge'], 'idx1 merge -> @0x58944 (setMergedItem)');
  assert.equal(hex(branchTarget(0x58908)), WORDS.targets['0x58908_idx2_disasm'], 'idx2 disasm -> @0x58928 (ItemMenu mode r2=0)');
  assert.equal(hex(branchTarget(0x5890c)), WORDS.targets['0x5890c_idx3_transfer'], 'idx3 transfer -> @0x58910');
  // Entry pre-clears BEFORE the dispatch: every confirm runs initUseData first.
  assert.ok(VM_SRC.includes('useData') && VM_SRC.includes('selectUseSlot'), 'port has the equip path (pre-clear defect U6 pinned below)');
});

test('usecombine: ItemPop_setUseItemMode @0x5888c words + callees', () => {
  assert.equal(hex(u32(0x5888c)), WORDS.words['0x5888c'], 'ldr r2,[pc,#0x34] @0x5888c');
  assert.equal(hex(branchTarget(0x588a8)), WORDS.targets['0x5888c_bl'], 'bl -> Cursor_setItemCursor @0x30280');
  assert.equal(hex(u32(0x588b0)), '0xe3a00001', 'mov r0,#1 @0x588b0 (Cursor_setShow: show the item cursor)');
  assert.equal(hex(u32(0x588b8)), '0xe3a00000', 'mov r0,#0 @0x588b8 (ItemPop_close)');
  assert.equal(hex(branchTarget(0x588c4)), WORDS.targets['0x588c4_tail'], 'tail b -> ItemMenu_init @0x58850');
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12, 'port 12-slot cap (state2.js) agrees with native ItemMenu_init setMenu(2,6,12)');
});

// ---- 3. Cursor / use-data / cap words ----

test('usecombine: cursor + use-data + cap words', () => {
  assert.equal(hex(u32(0x56e44)), WORDS.words['0x56e44'], 'cmp r0,#0xb @0x56e44 => 12 slots (findBlank)');
  assert.equal(hex(u32(0x30288)), WORDS.words['0x30288'], 'cmn r0,#1 @0x30288 (Cursor_setItemCursor: r0=-1 is the disarm path)');
  assert.equal(hex(u32(0x41ff0)), WORDS.words['0x41ff0'], 'mvn r0,#0 @0x41ff0 (initUseData clears with -1)');
  assert.equal(hex(branchTarget(0x44c54)), WORDS.targets['0x44c54_tail'], 'changeLoadRes tail b -> GameData_initUseData @0x41fd0');
});

// ---- 4. Merge insert-order + arm words ----

test('usecombine: merge insert order + result0/result1 column semantics (re-decoded: CSV framing base +2)', () => {
  // getMixedResultIdx adds #4, getMixedItemIdx adds #2 (0x56ab4/0x56ae8); the
  // CSV getters' column base is +2 over the record bytes (getMixIdx i+2 ->
  // item bytes 0..2), so resultIdx(0) = recipe byte 2 = content result0 and
  // resultIdx(1) = byte 3 = result1. processItemMerge keeps the [6]-column
  // (result0) in r8 (0x57fe0 ldrh r8,[r3,r1]) and the [12]-column (result1)
  // in sl/r6 (0x57fe4) -> result0 inserts FIRST @0x5807c, result1 second
  // @0x5809c, and the QuickMenu arm (@0x580bc moveq r6,r8) prefers result1.
  assert.equal(hex(branchTarget(0x5807c)), WORDS.targets['0x5807c_bl'], 'insert #1 @0x5807c -> Item_insertItem @0x56eb4 (result0 first)');
  assert.equal(hex(branchTarget(0x5809c)), WORDS.targets['0x5809c_bl'], 'insert #2 @0x5809c -> @0x56eb4 (result1 second)');
  assert.equal(hex(u32(0x580bc)), WORDS.words['0x580bc'], 'cmp r7,#0 @0x580bc (moveq r6,r8: result1 else result0 arms)');
  assert.equal(hex(u32(0x56ab4)), WORDS.words['0x56ab4'], 'getMixedResultIdx `add r2,r1,#4` @0x56ab4 (result column = byte r1+2)');
  assert.equal(hex(u32(0x56ae8)), WORDS.words['0x56ae8'], 'getMixedItemIdx `add r2,r1,#2` @0x56ae8 (input column = byte r1+0)');
  assert.equal(hex(u32(0x57fe0)), WORDS.words['0x57fe0'], 'ldrh r8,[r3,r1] @0x57fe0 -> [6/8/10] = result0 column');
  assert.equal(hex(u32(0x57fe4)), WORDS.words['0x57fe4'], 'lsl r6,sl,#16 @0x57fe4 -> r6 = [12/14/16] = result1 column');
  assert.equal(hex(u32(0x57fe8)), WORDS.words['0x57fe8'], 'lsl r8,r8,#16 @0x57fe8');
  const s = newRop2Session();
  s.game.itemSlots = [13, 19];
  s.combineSlots(0, 1, { id: 3, in0: 13, in1: 19, result0: 25, result1: 13 });
  assert.deepEqual(s.game.itemSlots, [25, 13],
    'two-output merge lands result0 in the first free slot (0x5807c) and result1 after it (0x5809c); move-back-means = the reversed pair [13,25] the old decode banked');
  assert.equal(s.game.useData[0], 13, 'the arm is result1 (0x580bc prefers [12]) — move-back-means = arming result0 25');
});

// ---- 5. Map nav: changeLoadRes + _mapToLoad triple-address + op46 arm ----

test('mapnav: GameFrame_changeLoadRes @0x44c2c words + Map_loadMap call', () => {
  assert.equal(hex(u32(0x44c2c)), WORDS.words['0x44c2c'], 'ldr r3,[pc,#0x24] @0x44c2c');
  assert.equal(hex(branchTarget(0x44c44)), WORDS.targets['0x44c44_bl'], 'bl -> Map_loadMap @0x60f60 (takes ONLY the map id)');
  assert.equal(hex(u32(0x44c58)), WORDS.words['0x44c58'], 'literal @0x44c58 -> _mapToLoad holder base');
  assert.equal(hex(u32(0x44c5c)), WORDS.words['0x44c5c'], 'literal @0x44c5c -> 0x834 (_mapToLoad GOT offset)');
});

test('mapnav: op46 arm @0x3f084 stores _mapToLoad and stops the pump with 0', () => {
  assert.equal(hex(u32(0x3f084)), '0xe7945005', 'op46 arm head @0x3f084 (Token_get(1) frame)');
  assert.equal(hex(u32(0x3f0a0)), '0xe3a00000', 'mov r0,#0 in op46 arm (stop pump; tail runs on later busy frames)');
  assert.equal(hex(u32(0x3f09c)), '0xe5d5200e', 'ldrb result byte in op46 arm (u8 operand, zero-extended store)');
  // The SAME 0x834 offset is read three ways: op46 store, tickEvent drain, changeLoadRes load.
  assert.ok(VM_SRC.includes('pendingMapId'), 'port defers via pendingMapId (tail-discard defect N1 pinned below)');
});

// ---- 6. DEFECT PINS (green: current wrong behaviour + fix-means) ----

function newRop2Session() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}

// Minimal two-room rig for the N1/N2 drain proofs (empty entry chunks decode
// to zero nodes, so both rooms idle immediately; image 1 is stub-dimensioned).
function newNavSession(startMap) {
  const mk = (id) => ({
    id, imageId: 1, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] },
    strings: { entries: [] },
  });
  const s = new RoP2GameSession({
    maps: [mk(5), mk(6)], sprites: [],
    imageDimensions: new Map([[1, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.loadMap(startMap);
  drainNavSession(s);
  return s;
}

function drainNavSession(s, limit = 9000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`nav drain stall: wait=${s.wait} map=${s.mapId}`);
    if (s.error) throw new Error(`nav VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'minigame' || s.wait === 'gameover' || s.wait === 'credits') return;
    if (s.wait === null && s.funcQueue.length === 0) return;
    s.tick();
  }
}

test('U1 (FIXED): combine gates on the HELD mix bytes; off-menu facades fail closed on order — fix means the single-sided table lookup', () => {
  const s = newRop2Session();
  // Reverse-order with NO held table (off-menu facade): rejected. The native
  // candidate table is read single-sided from the held mix bytes
  // (ItemPop_setMergedItem @0x57300); with no table the facade requires the
  // forward (in0-held) order.
  s.game.itemSlots = [2, 1];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 }),
    /expects 1\+2/,
    'move-back-means: if a reverse no-table combine succeeds again, the held-single-sided gate regressed (sequence skip / softlock class)',
  );
  assert.deepEqual(s.game.itemSlots, [2, 1], 'rejected merge never mutates');
  // Forward with no table (the prologue shape) still works.
  s.game.itemSlots = [1, 2];
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [3], 'forward off-menu merge unaffected');
  // With the held table: set-match in either order when listed (recipe 4 is
  // listed by BOTH items 27 and 28 — 27 frozen route steps merge held-28).
  s.game.itemSlots = [28, 27];
  s.combineSlots(0, 1, { id: 4, in0: 27, in1: 28, result0: 29, heldMix: [4, -1, -1] });
  assert.deepEqual(s.game.itemSlots, [29], 'listed reverse merge with the table succeeds (getMixedOtherIdx @0x56b1c is order-free)');
  // Menu-dead row (recipe 27: neither 118.mix nor 114.mix lists it) rejected.
  s.game.itemSlots = [118, 114];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 27, in0: 118, in1: 114, result0: 133, heldMix: [-1, -1, -1] }),
    /menu-dead/,
    'move-back-means: if a menu-dead row merges, the heldMix listing gate regressed',
  );
  assert.deepEqual(s.game.itemSlots, [118, 114], 'rejected merge never mutates');
});

test('U2/U7 (FIXED): merge/disasm re-home the actor on the hero EXCEPT when the post-op bag holds exactly one item (changeUseItem @0x4202c skips the actor store on count==1); snapshot[2] mirrors it', () => {
  assert.equal(hex(branchTarget(0x42038)), '0x56f7c', 'bl @0x42038 -> Item_getCountAll @0x56f7c');
  assert.equal(hex(u32(0x42050)), '0xe3500401', 'cmp r0,#0x1000000 @0x42050 (post-insert count == 1?)');
  assert.equal(hex(u32(0x42054)), '0xe1c240b0', 'strh r4,[r2] @0x42054 (the type store ALWAYS runs)');
  assert.equal(hex(branchTarget(0x42058)), '0x4206c', 'beq @0x42058 skips the actor store @0x42060-0x42068 when count == 1');
  assert.equal(hex(u32(0x42068)), '0xe5c23003', 'strb r3,[r2,#3] @0x42068 (the hero re-home)');
  // One-item merge: the actor is PRESERVED (the old port re-homed to the
  // hero here, so shipped scene-2 C8 queued F28 instead of F29).
  const s = newRop2Session();
  s.game.itemSlots = [1, 2];
  s.game.useData = [-1, -1, -1];
  s.game.useDataChar = 2; // simulated post-charMenuSelect divert
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [3]);
  assert.equal(s.game.useDataChar, 2, 'move-back-means: if the actor re-homes on a one-item merge, the @0x42058 count-one skip regressed (cond-6 reads the hero; shipped 2/C8 takes F28 instead of F29)');
  assert.equal(s.snapshot().useData[2], 2, 'move-back-means: snapshot[2] must equal the live actor (single native +3 store)');
  assert.equal(s.game.cursorType, 1, 'the cursor still arms (the setItemCursor tail @0x42080 runs regardless of count)');
  assert.equal(s.game.useData[0], 3, 'the type store @0x42054 still runs on count == 1');
  // Multi-item merge: the re-home DOES run.
  const m = newRop2Session();
  m.game.itemSlots = [1, 2, 9];
  m.game.useDataChar = 2;
  m.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(m.game.itemSlots, [9, 3]);
  assert.equal(m.game.useDataChar, 0, 'count != 1: the hero re-home runs (@0x42060-0x42068)');
  // One-item disassembly: the actor is PRESERVED too.
  const t = newRop2Session();
  t.game.itemSlots = [10];
  t.game.useDataChar = 2; // simulated divert
  t.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(t.game.itemSlots, [11]);
  assert.equal(t.game.useDataChar, 2, 'move-back-means: if the actor re-homes on a one-item disassembly, the @0x42058 skip regressed (shipped DI_4 row 0 feeds 2/C8)');
  assert.equal(t.snapshot().useData[2], 2, 'snapshot mirrors the preserved actor');
  // Multi-item disassembly: the re-home runs.
  const d = newRop2Session();
  d.game.itemSlots = [10, 2];
  d.game.useDataChar = 2;
  d.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(d.game.itemSlots, [2, 11]);
  assert.equal(d.game.useDataChar, 0, 'count != 1: the disasm arm re-homes too');
});

test('U3 (FIXED): disasm accepts u8 and s8-negative outputs 133..136 — fix means the Item_insertItem u8 mask', () => {
  const s = newRop2Session();
  s.game.itemSlots = [10];
  s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [133], itemDisAsm: 0 });
  // [round-2 item 8] Item_insertItem stores `and r4,r4,#0xff` (@0x56ee0) via
  // strh: the bag holds the u8 133, not the s8 -123.
  assert.deepEqual(s.game.itemSlots, [133], 'bag stores the u8 byte (133 & 0xff, Item_insertItem @0x56ee0)');
  assert.equal(s.game.useData[0], 133, 'the armed TYPE keeps the u8 id cond-11 compares');
  // The s8-negative spelling of the same byte is the same item (CSV_getByte ldrsb).
  const t = newRop2Session();
  t.game.itemSlots = [10];
  t.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [-123], itemDisAsm: 0 });
  assert.deepEqual(t.game.itemSlots, [133], 'move-back-means: if s8-negative outputs throw again, high-item disassembly regressed (latent DI_4 class)');
  assert.equal(t.game.useData[0], 133);
});

test('U4 (FIXED): inputs consumed by TYPE scan (Item_removeItem @0x56fd4 x2), not slot index — fix means first-instance removal per input', () => {
  assert.ok(!VM_SRC.includes('i !== first && i !== second'), 'move-back-means: the slot-exact filter must never return (native frees by type scan @0x5804c/@0x58064)');
  const s = newRop2Session();
  s.game.itemSlots = [1, 2, 1]; // a spare copy of input 1 sits in the bag
  s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 });
  assert.deepEqual(s.game.itemSlots, [1, 3], 'one copy of each input consumed by type scan; the spare survives exactly once (single-spend)');
});

test('U5 (DEFECT): failure throws, native parks menu state 3/4/5 — fix means in-menu error states', () => {
  const s = newRop2Session();
  s.game.itemSlots = [5, 7];
  assert.throws(
    () => s.combineSlots(0, 1, { id: 0, in0: 1, in1: 2, result0: 3 }),
    /expects 1\+2/,
    'PINNED WRONG: native sets ItemMenu/QuickMenu error state (3/4/5) with drawError art, never throws',
  );
});

test('U6 (FIXED): equip pre-clears at entry (initUseData @0x588e8) — a failed equip keeps no stale arm', () => {
  const s = newRop2Session();
  s.game.itemSlots = [5, 7];
  s.selectUseSlot(0);
  assert.deepEqual([s.game.cursorType, s.game.useData[0]], [1, 5]);
  assert.throws(() => s.selectUseSlot(9), /out of range/, 'empty-slot equip throws');
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'move-back-means: if the old arm survives a failed equip, the @0x588e8 pre-clear regressed');
  assert.equal(s.game.cursorType, 0, 'pre-clear disarms with the tuple');
  assert.equal(s.game.useDataChar, 0, 'actor re-homed on the hero with the clear');
  assert.equal(s.snapshot().useData[2], 0, 'snapshot mirrors the cleared actor');
});

test('U8 (FIXED): pack-2 validators enforce 12 (ROP2_ITEM_SLOT_COUNT); the shared 15 stays pack-1 — fix means pack-gating', () => {
  assert.equal(INVENTORY_MAX_SLOTS, 15, 'shared cap untouched (pack-1 native cmp #0xe @0x4a34c)');
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12, 'pack-2 native cmp r0,#0xb @0x56e44');
  const s = newRop2Session();
  s.game.itemSlots = Array.from({ length: 13 }, (_, i) => i);
  assert.throws(() => s.validateRunBanks(), /at most 12/,
    'move-back-means: if 13+ slots validate for pack 2, the pack gate regressed (a 13th pickup banks live yet vanishes on save->continue)');
  s.game.itemSlots = Array.from({ length: 12 }, (_, i) => i);
  s.validateRunBanks();
});

test('U9 (FIXED): disasm runs the @0x57ec8 notify tail (popup + sfx) — fix means ItemMenu_setNotifyItem + setEvtPopup + SM_PlayEff', () => {
  const s = newRop2Session();
  s.game.itemSlots = [10, 2];
  const n = s.effects.length;
  s.disassembleSlot(0, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  const tail = s.effects.slice(n);
  assert.ok(tail.some((e) => e.type === 'popup' && e.popupType === 0 && e.itemId === 11),
    'move-back-means: if the disasm notify popup disappears, the @0x57ec8 tail regressed');
  assert.ok(tail.some((e) => e.type === 'sound'), 'SM_PlayEff journalled with the notify');
  // (The menu-layer merge notice (src/ui/rop2/menu.js `noticeText`) was
  // dropped to complete this half: the VM merge path emits no notify,
  // matching native ItemPop_setMergedItem @0x57300.)
});

test('N1 (FIXED): post-op46 tails execute before _mapToLoad is consumed — fix means the busy-frames drain honours them', () => {
  // Corpus scan (checked in .analysis): 399/399 op46 sites are chunk-last, so
  // the live tail is the queued remainder; op46 parks stop-pump-only
  // (wait='yield', return 0) and postDrain consumes pendingMapId at FULL drain.
  assert.ok(VM_SRC.includes("this.wait = 'yield'"), 'op46 parks yield (stop pump only, never a tail discard)');
  const s = newNavSession(5);
  s.funcQueue.push({
    id: 991, pc: 0,
    instructions: [
      { opcode: 46, operands: Uint8Array.from([6]), offset: 0 },
      { opcode: 47, operands: Uint8Array.from([3]), offset: 2 }, // synthetic tail op
    ],
  });
  s.pump();
  assert.equal(s.wait, 'yield', 'op46 stops the pump with the tail still queued');
  drainNavSession(s);
  assert.equal(s.mapId, 6, 'drain consumed _mapToLoad into the target room');
  const tail = s.effects.filter((e) => e.type === 'mapImage');
  assert.ok(tail.length > 0 && tail[tail.length - 1].imageId === 3,
    'move-back-means: if a post-op46 tail no longer executes before the map load, the busy-frames drain regressed');
  const loads = s.effects.filter((e) => e.type === 'mapLoad');
  assert.equal(loads[loads.length - 1].targetMapId, 6, 'the consumed load is the op46 target');
});

test('N2 (FIXED): op24 banks [ev+0x45a]; a following op46 drains with setLoadWhat(5), so the menu handoff wins over the target room', () => {
  const code = VM_SRC.replace(/\/\/.*$/gm, '');
  assert.ok(code.includes('ev45a'), 'the [0x45a] latch is banked (writer: op24 SM_ReleaseBgSnd)');
  // Control: bare op46 drains with setLoadWhat(4).
  const s = newNavSession(5);
  s.funcQueue.push({ id: 992, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([6]), offset: 0 }] });
  drainNavSession(s);
  assert.equal(s.mapId, 6);
  assert.equal(s.effects.filter((e) => e.type === 'mapLoad').at(-1).loadWhat, 4);
  // op24-then-op46: EventMgr_tickEvent @0x3fab4 first sets loadWhat(4), then
  // @0x3fabc reads [ev+0x45a] and @0x3fad0 overwrites it with loadWhat(5).
  // LoadFrame_Process @0x5b740 (loadWhat 5) runs GameFrame_ReleaseRes +
  // GameFrame_changeFreeRes and never calls GameFrame_changeLoadRes @0x44c2c
  // (that is only the loadWhat-4 arm @0x5b7dc), so the pending op46 target
  // room is NOT loaded: the menu handoff wins.
  const t = newNavSession(5);
  t.funcQueue.push({
    id: 993, pc: 0,
    instructions: [
      { opcode: 24, operands: Uint8Array.from([]), offset: 0 },
      { opcode: 46, operands: Uint8Array.from([6]), offset: 1 },
    ],
  });
  drainNavSession(t);
  assert.equal(t.mapId, 5, 'loadWhat 5 is the MainFrame handoff; LoadFrame_Process never loads the op46 target');
  assert.equal(t.pendingMapId, null, 'the pending target is consumed by the drain');
  const loaded = t.effects.filter((e) => e.type === 'mapLoad').at(-1);
  assert.equal(loaded.loadWhat, 5,
    'move-back-means: if op24-then-op46 drains with loadWhat 4, the [0x45a] override regressed');
  assert.equal(loaded.targetMapId, null, 'the loadWhat-5 handoff carries no map target');
});

test('N3 (FIXED): op46 operand masked to u8 (ldrb zero-extend) — fix means masking like the op21 path', () => {
  const s = newRop2Session();
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 46, operands: [511], offset: 0 });
  assert.equal(s.pendingMapId, 255, 'move-back-means: if the op46 store is unmasked again, the ldrb mirror regressed');
  assert.equal(s.effects.filter((e) => e.type === 'transition').at(-1).targetMapId, 255);
  assert.ok(VM_SRC.includes('operands[0] & 0xff'), 'op21 path masks (contrast kept for the N3 fix)');
});

test('N4 (MATCH): arrival is single-mapId deterministic — same door + same point, same room + same arrival', () => {
  assert.ok(/enterMap\(mapId\)/.test(VM_SRC), 'enterMap takes only the map id (native Map_loadMap @0x60f60 takes only the id)');
});

// ---- 7. Phone-case blindness (read-only text pins) ----

test('blindness: phone cases exist but never probe the defects', () => {
  for (const id of ['rop2-world-tap-object-event', 'rop2-world-tap-door-transition', 'rop2-world-tap-edge-cross', 'rop2-native-combine-menu', 'rop2-native-disassemble-menu', 'rop2-acquisition-popup']) {
    assert.ok(CASES_SRC.includes(`id: '${id}'`), `phone case present: ${id}`);
  }
  assert.ok(!CASES_SRC.includes('heldMix'), 'no phone case passes heldMix (U1 invisible)');
  assert.ok(!CASES_SRC.includes('menu-dead'), 'no phone case attempts a menu-dead row (U1 invisible)');
  assert.ok(!CASES_SRC.includes('useDataChar'), 'no phone case asserts the item-use actor (U2/U7 invisible)');
  assert.ok(!CASES_SRC.includes('reverse'), 'no phone case attempts a reverse-order combine (U1 invisible)');
});

test('fixture cross-check: every pinned word matches the binary', () => {
  for (const [addr, word] of Object.entries(WORDS.words)) {
    assert.equal(u32(Number(addr)), Number(word), `fixture word @${addr}`);
  }
  assert.equal(FINDINGS.defects.length, 13, 'findings carry U1-U9 + N1-N4 (13 rows)');
});
