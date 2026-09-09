/** Inventory / notebook faithfulness across all four packs (own file only).
 *
 * Twelve surfaces have been compared native-vs-port; inventory/notebook was
 * ASSERTED-PRESENT-ONLY everywhere and never compared. This test fingerprints
 * each pack SEPARATELY (no sibling constants ported) and pins, per pack:
 * slot count, page size, ordering rule, eligibility filter, item cap, and
 * the close/back affordance (including the 0x80000 question).
 *
 * Method (hard rules respected): guest ARM words read from the analysis
 * binaries with addresses (never an image), port constants and public
 * helpers imported read-only, phone-case sources read as TEXT to pin what
 * they assert. No src/ write, no browser run.
 *
 * VERDICTS (disagreements first, both values, what a player would see):
 * - pack 2 FIXED: native 12 slots (findBlank cmp #0xb @0x56e44), port live
 *   now 12 (ROP2_ITEM_SLOT_COUNT, read by the op31/op32 helper AND the
 *   collection grant) agreeing with the port save codec's 12. A pickup at a
 *   full bag reports inserted:false yet still fires its popup and parks
 *   (native EventMgr_increaseItem @0x3afec shape) — never a silent drop.
 * - pack 3 FIXED: native 16 slots (findBlank cmp #0xf @0x694a0), port live
 *   now 16 (ROP3_ITEM_SLOT_COUNT, read by op37 AND op38). The 16th pickup
 *   LANDS (slot + popup, proven through the real op37 path); the 17th parks
 *   fail-closed (popup fires, nothing banked).
 * - pack 1 MATCH: 15 = 15 (native cmp #0xe @0x4a34c).
 * - pack 4 MATCH: 16 = 16 (native mov r1,#0x10 @0xa3b0c). RE-PIN of the
 *   committed rop4-inventory/notebook/invicons assertions, marked below.
 * - 0x80000 question ANSWERED for inventory/keyword frames: both pack-4
 *   KeyPressed handlers are bx-lr stubs — touch-only close, 0x80000 buys
 *   nothing. The remaining open question covers hub/timeline frames only.
 * - Phone blindness (all NEW pins): every cited phone case asserts grid
 *   shape / popup sighting / catalog presence — never bag contents, order,
 *   or cap. None would catch either defect above.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INVENTORY_MAX_SLOTS,
  createGameState,
  insertItem,
  removeItemAll,
  haveItem,
} from '../src/game/state.js';
import {
  encodeItemSave as encodeItemSave2,
  decodeItemSave as decodeItemSave2,
} from '../src/game/rop2/saves.js';
import { ROP2_ITEM_SLOT_COUNT } from '../src/game/rop2/state2.js';
import { insertCollectionItem } from '../src/game/rop2/collection.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import {
  encodeItemSave as encodeItemSave3,
  decodeItemSave as decodeItemSave3,
} from '../src/game/rop3/saves3.js';
import { RoP3GameSession, ROP3_ITEM_SLOT_COUNT } from '../src/game/rop3/vm-rop3.js';
import { ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';
import {
  ROP4_ITEM_SLOT_COUNT,
  gainItem4,
  removeItemAll4,
  hasItem4,
} from '../src/game/rop4/inventory4.js';
import {
  ROP4_NOTEBOOK_BAG_CAP,
  buildInventoryFrame,
} from '../src/render/rop4/notebook.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P1BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const P2BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey2.arm32');
const P3BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const P4BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const CAPS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'inventory-faithful', 'caps.json'), 'utf8'));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const ROP4_MOBILE_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
const CONTENT4 = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8')).items;

const guestW32 = (bin, addr) => fs.readFileSync(bin).readUInt32LE(addr);
const hex = (v) => `0x${v.toString(16)}`;

// ---- 1. native cap words, one pack at a time (never a sibling's) ----

test('native caps: four findBlank/size words, four addresses, four counts', () => {
  assert.equal(hex(guestW32(P1BIN, 0x4a34c)), '0xe350000e', 'p1 findBlank @0x4a34c: cmp r0,#0xe => 15 slots');
  assert.equal(hex(guestW32(P2BIN, 0x56e44)), '0xe350000b', 'p2 findBlank @0x56e40: cmp r0,#0xb @0x56e44 => 12 slots');
  assert.equal(hex(guestW32(P3BIN, 0x694a0)), '0xe350000f', 'p3 findBlank: cmp r0,#0xf @0x694a0 => 16 slots');
  assert.equal(hex(guestW32(P4BIN, 0xa3b0c)), '0xe3a01010', 'p4 CreateItem @0xa3b0c: mov r1,#0x10 => 16 slots');
  assert.deepEqual(CAPS.packs.map((p) => p.cap), [15, 12, 16, 16]);
});

// ---- 2. port caps vs native: MATCH x2, DEFECT x2 (defects green) ----

test('port caps: p1 15 MATCH, p4 16 MATCH (re-pins)', () => {
  assert.equal(INVENTORY_MAX_SLOTS, 15, 'shared live cap is 15 (packs 1-3)');
  assert.equal(ROP4_ITEM_SLOT_COUNT, 16, 'pack-4 live cap is 16');
  assert.equal(ROP4_NOTEBOOK_BAG_CAP, 16, 'pack-4 screen model cites the same 16');
  // Behavioural MATCH pins through the public models.
  const s1 = createGameState();
  for (let i = 0; i < 15; i += 1) assert.equal(insertItem(s1, i), true, `p1 holds item ${i}`);
  assert.equal(insertItem(s1, 15), false, 'p1 16th insert refused: native holds 15');
  const g4 = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  for (let id = 1; id <= 16; id += 1) assert.equal(gainItem4(g4, id).stored, true, `p4 stores item ${id}`);
  assert.deepEqual([gainItem4(g4, 99).slot, gainItem4(g4, 99).stored], [-1, false], 'p4 17th drops: native holds 16');
});

test('FIXED p2: live cap is 12 everywhere (VM + collection grant + codec); a full bag survives save->continue', () => {
  // ONE pack-scoped constant, read by BOTH live inserters (vm-rop2.js
  // insertItemRoP2 behind op31/op32, collection.js insertCollectionItem):
  assert.equal(ROP2_ITEM_SLOT_COUNT, 12,
    'native Item_findBlankSlot @0x56e40 rejects index > 0xB (cmp r0,#0xb @0x56e44)');
  // Live behaviour through the collection-grant mirror of Item_insertItem:
  const g = { itemSlots: [] };
  for (let i = 0; i < 12; i += 1) assert.equal(insertCollectionItem(g, i), true, `p2 holds item ${i}`);
  assert.equal(insertCollectionItem(g, 99), false, 'p2 13th grant refused: native holds 12');
  // ...and through the REAL op31 path: a pickup at a FULL bag reports
  // inserted:false yet STILL fires its popup and parks (native
  // EventMgr_increaseItem @0x3afec inserts, then UNCONDITIONAL stopSkip +
  // setEvtPopup + block — the pack-4 op48 fail-closed shape, never a
  // silent drop):
  const s = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
  const dozen = Array.from({ length: 12 }, (_, i) => i);
  s.game.itemSlots = [...dozen];
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 31, operands: Uint8Array.from([50]), offset: 0 });
  const acqs = s.effects.filter((e) => e.type === 'acquire');
  assert.equal(acqs[acqs.length - 1].inserted, false, 'full bag: nothing banked');
  assert.deepEqual(s.game.itemSlots, dozen, 'full bag: no slot touched');
  assert.equal(s.wait, 'popup', 'full bag: the popup still parks — the player is told, never silently robbed');
  assert.ok(s.effects.some((e) => e.type === 'popup' && e.popupType === 0), 'full bag: the item popup fired');
  // The save codec keeps the SAME 12, so a FULL bag round-trips losslessly:
  const full12 = { itemSlots: [104, 26, 27, 44, 49, 1, 2, 3, 4, 5, 6, 7], collSwitch: 0 };
  assert.deepEqual(decodeItemSave2(encodeItemSave2(full12)).itemSlots, full12.itemSlots,
    '12 dense items round-trip in order through the ia record — save->continue preserves a full bag');
  // A move back to a 15 live cap would mean: the 13th pickup banks in RAM
  // while encodeItemSave2 throws on >12, so items 13+ would vanish on
  // save->continue (soft-lock class).
});

test('FIXED p3: live cap is 16 (op37 + op38); the 16th item LANDS, the 17th parks fail-closed', () => {
  // ONE pack-scoped constant, read by BOTH live inserters (vm-rop3.js op37
  // acquire-popup, op38 raw insert):
  assert.equal(ROP3_ITEM_SLOT_COUNT, 16,
    'native findBlank cmp r0,#0xf @0x694a0 admits index 15 (callee of Item_insertItem @0x69510)');
  // The 16th pickup LANDS — popup AND slot — through the REAL op37 path:
  const run37 = (held, item) => {
    const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
    s.game.itemSlots = [...held];
    s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 37, operands: Uint8Array.from([item]), offset: 0 });
    return s;
  };
  const fifteen = Array.from({ length: 15 }, (_, i) => i + 1);
  const s = run37(fifteen, 16);
  assert.equal(s.game.itemSlots.length, 16, 'the 16th item LANDS in the bag, not just its popup');
  assert.ok(s.game.itemSlots.includes(16), 'the landed item is the acquired one');
  const acqs = s.effects.filter((e) => e.type === 'acquire');
  assert.equal(acqs[acqs.length - 1].inserted, true, 'the acquire effect banks the 16th');
  assert.equal(s.wait, 'popup', 'the 16th popup parks as native');
  // The op38 raw insert agrees on the same 16 (no popup on either outcome):
  const r = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  r.game.itemSlots = [...fifteen];
  r.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 38, operands: Uint8Array.from([16]), offset: 0 });
  assert.equal(r.game.itemSlots.length, 16, 'op38 lands the 16th too');
  assert.equal(r.wait, null, 'op38 stays silent (no popup either way)');
  // The 17th pickup parks fail-closed: popup fires, nothing banks (the
  // RoP2-op31 disposition op37 reuses — popup even when the insert fails):
  const sixteen = Array.from({ length: 16 }, (_, i) => i + 1);
  const t = run37(sixteen, 17);
  const tacqs = t.effects.filter((e) => e.type === 'acquire');
  assert.equal(tacqs[tacqs.length - 1].inserted, false, 'full bag: nothing banked');
  assert.deepEqual(t.game.itemSlots, sixteen, 'full bag: no slot touched');
  assert.equal(t.wait, 'popup', 'full bag: the popup still parks — told, never silently robbed');
  // The it_e record is the same 16 wide, so a FULL bag round-trips:
  const full16 = { itemSlots: Array.from({ length: 16 }, (_, i) => i) };
  assert.deepEqual(decodeItemSave3(encodeItemSave3(full16)).itemSlots, full16.itemSlots,
    '16 dense items round-trip in order through the it_e record');
  assert.throws(() => encodeItemSave3({ itemSlots: new Array(17).fill(1) }), /16 slots/);
  // A move back to a 15 live cap would mean: the 16th pickup fires its
  // popup yet never lands — the player is told they got something they did not.
});

// ---- 3. order: acquisition order + compaction, per pack ----

test('order p1: first-free append + removeAll compaction (MATCH)', () => {
  const st = createGameState();
  insertItem(st, 13); insertItem(st, 7); insertItem(st, 13);
  assert.deepEqual(st.itemSlots, [13, 7, 13], 'dupes stored in acquisition order (allocator never tests HaveItem)');
  assert.equal(removeItemAll(st, 13), true);
  assert.deepEqual(st.itemSlots, [7], 'removal compacts every copy toward the front');
  assert.equal(haveItem(st, 13), false);
  assert.equal(haveItem(st, 7), true);
});

test('order p4: slot order + compaction (RE-PIN of rop4-inventory)', () => {
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  gainItem4(g, 12); gainItem4(g, 146); gainItem4(g, 12);
  assert.deepEqual(g.itemSlots, [12, 146, 12]);
  assert.equal(hasItem4(g, 12), true, 'presence, not count: dupes collapse');
  assert.equal(removeItemAll4(g, 12), 2);
  assert.deepEqual(g.itemSlots, [146]);
  const frame = buildInventoryFrame({ slots: g.itemSlots, items: CONTENT4, useItemId: -1, cursorType: 0 });
  assert.deepEqual(frame.rows.map((r) => r.id), [146], 'screen rows follow slot order, never sorted, never dropped');
});

test('order p2/p3: dense slot order survives the save round-trip', () => {
  // p2 live bag holds the native u8 type (round-2 item 8, Item_insertItem
  // @0x56ee0 `and r4,r4,#0xff`): collection key 130, not s8 -126.
  const bag2 = { itemSlots: [44, 104, 26, 130], collSwitch: 1 };
  assert.deepEqual(decodeItemSave2(encodeItemSave2(bag2)).itemSlots, bag2.itemSlots,
    'p2 ia record preserves held order exactly (no sort, no holes)');
  const bag3 = { itemSlots: [100, 5, 166, 1] };
  assert.deepEqual(decodeItemSave3(encodeItemSave3(bag3)).itemSlots, bag3.itemSlots,
    'p3 it_e record preserves held order exactly (no sort, no holes)');
  assert.deepEqual(decodeItemSave3(encodeItemSave3({ itemSlots: [100, 5, -90, 1] })).itemSlots, [100, 5, 166, 1], 'a legacy s8 folds to the u8 type');
});

// ---- 4. eligibility filter per pack ----

test('filter p1: >199 ignored, stored id is packed % 100 (MATCH)', () => {
  const st = createGameState();
  assert.equal(insertItem(st, 200), false, 'packed 200 ignored');
  assert.equal(insertItem(st, 105), true);
  assert.equal(haveItem(st, 5), true, 'packed 105 stores type 5 (% 100)');
  assert.equal(haveItem(st, 105), false);
});

test('filter p2/p3/p4: codec domains match the native guards', () => {
  // p2: native op31 guard cmp #0xc7 @0x3afec; the codec fails closed above 199.
  const bad2 = Buffer.alloc(25, 0xff);
  bad2[0] = 200; bad2[1] = 0x00;
  assert.throws(() => decodeItemSave2(bad2), /0\.\.199/,
    'p2 record values above the 199 guard are corrupt, never held');
  // p3: 174-row d/DI_02 catalog domain (Item_insertItem @0x69510 u8 store).
  assert.throws(() => encodeItemSave3({ itemSlots: [174] }), /catalog domain/,
    'p3 values above the 174-row catalog domain never encode');
  // p4: holdable domain 1..180 joins the served catalog (RE-PIN of rop4-notebook).
  const frame = buildInventoryFrame({ slots: [12, 250], items: CONTENT4, useItemId: -1, cursorType: 0 });
  assert.equal(frame.rows.length, 2, 'no row is dropped');
  assert.deepEqual([frame.rows[1].catalog, frame.rows[1].missing], [null, true]);
});

// ---- 5. close/back: 0x80000 question answered for inv/keyword frames ----

test('close p4: KeyPressed stubs => 0x80000 buys nothing (NEW verdict on known words)', () => {
  assert.equal(hex(guestW32(P4BIN, 0xa108c)), '0xe12fff1e', 'Inventory::KeyPressed @0xa108c is bx lr (4-byte stub)');
  assert.equal(hex(guestW32(P4BIN, 0xa4630)), '0xe12fff1e', 'Keyword::KeyPressed @0xa4630 is bx lr (4-byte stub)');
  // Close trigger re-pin (committed rop4-invicons): comp-25 fast path gate.
  assert.equal(hex(guestW32(P4BIN, 0xa323c)), '0xe3570019', 'release @0xa323c: cmp r7,#0x19 (comp 25 fast path)');
});

test('close p1/p2: port models the native cancel/close routing', () => {
  // p2: CANCEL key is -16 and item use closes the menu — the port header
  // cites isCancelKey @0x61340 and GameMenu_Close @0x49940; the phone case
  // below proves the close walk by touch. Pin the source cites travel.
  const menu2 = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop2', 'menu.js'), 'utf8');
  assert.ok(menu2.includes('0x49940'), 'p2 menu still routes close through GameMenu_Close @0x49940');
  assert.ok(menu2.includes('0x61340'), 'p2 menu still names the -16 cancel key @0x61340');
  const menu3 = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'rop3', 'menu.js'), 'utf8');
  assert.ok(menu3.includes('0x496a8'), 'p3 menu still names the -16 event-owner path @0x496a8');
});

// ---- 6. phone-case blindness: shape/sighting/catalog, never bag contents ----

test('blindness p1: mobile-softkey-menu-skip pins 15 buttons, never contents', () => {
  assert.ok(CASES_SRC.includes('item-bag leaf opens by touch'), 'the bag-leaf case exists');
  assert.ok(CASES_SRC.includes('n === 15'), 'it asserts EXACTLY 15 slot buttons (grid shape)');
  assert.ok(CASES_SRC.includes("bag slot 1 selected by touch"), 'it taps ONE hotspot (slot 1)');
  const body = CASES_SRC.slice(
    CASES_SRC.indexOf("id: 'mobile-softkey-menu-skip'"),
    CASES_SRC.indexOf("id: 'rop2-mobile-softkey-menu-skip'"));
  assert.ok(body.length > 10000, 'case body sliced intact');
  for (const pat of ['inventoryTypes', 'inventoryNames', 'itemSlots', 'listInventory', 'getItemName']) {
    assert.ok(!body.includes(pat), `the case never reads held contents (${pat} absent) — a full reorder passes`);
  }
});

test('blindness p2: item leaf pins 12 cells; popup/hub/notebook miss the bag', () => {
  assert.ok(CASES_SRC.includes('ItemMenu grid paints 6x2 cells'), 'item leaf asserts 12-cell shape');
  assert.ok(CASES_SRC.includes('the op72 keyword acquisition popup appeared'), 'acquisition case asserts the popup sighting only');
  assert.ok(CASES_SRC.includes('notebook lists the 137 RoP2 items'), 'notebook case asserts the 137-row CATALOG, not the held bag');
  // The acquisition case records sighting types + keyword subject — no slot.
  const acq = CASES_SRC.slice(CASES_SRC.indexOf("id: 'rop2-acquisition-popup'"), CASES_SRC.indexOf("id: 'rop2-acquisition-popup'") + 3000);
  assert.ok(!acq.includes('itemSlots'), 'acquisition case never checks the item landed in a slot');
});

test('blindness p4: all nine rop4-mobile cases never open inventory', () => {
  // code only: a comment that cites a parity test file (the gallery case names tests/rop4-parity-notebook-colend.test.js) opens nothing
  const code = ROP4_MOBILE_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  assert.equal(/inventory|notebook|itemSlots|bag/.test(code), false,
    'zero inventory/notebook/bag/itemSlots mentions in rop4-mobile.mjs (code)');
  for (const id of ['rop4-mobile-boot-fit', 'rop4-mobile-menu-touch', 'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap', 'rop4-mobile-dialogue-read', 'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold', 'rop4-mobile-audio-bgm', 'rop4-mobile-save-continue']) {
    assert.ok(ROP4_MOBILE_SRC.includes(`id: '${id}'`), `${id} present — and silent on inventory`);
  }
});
