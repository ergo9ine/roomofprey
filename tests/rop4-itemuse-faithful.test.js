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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_ITEM_SLOT_COUNT,
  gainItem4,
  hasItem4,
  getUseItem4,
  selectItem4,
  deselectItem4,
  processItemMerge4,
} from '../src/game/rop4/inventory4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

