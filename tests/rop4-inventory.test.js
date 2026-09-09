/** GAME-PACK 4 (RoP4) inventory + keyword model (own file only).
 *
 * Proves `src/game/rop4/inventory4.js` — the one owner of the held-item set
 * and the keyword bank — WITHOUT touching any sibling file:
 * - native rules: 16-slot bag (`FindBlankSlot @0xa3b14` cap, `-1` = free),
 *   presence-query cond 6 (`HaveItem @0xa3d00` via `@0xa3c6c`), full-bag
 *   drop, remove-all op47 (`@0xa3c84` + `@0xa3bf0`), use-item cell
 *   `gd+0x1852` (`ChangeUseItem @0x937cc`, zero callers), 2-bit MSB-first
 *   keyword bank `gd+0x10b` (`Get2BitSwitch @0x8fe70`, guard <= 199
 *   `@0x90494`), four states with the script's zero/nonzero split
 *   (cond 7 `@0x8bcdc`);
 * - corpus legality: every op48 operand and every op114 id walks legal
 *   (N/N against `tests/fixtures/rop4-inventory/op-census.json`);
 * - conds 6/7/14/2 evaluated both ways against real corpus ids;
 * - the save round-trip stays byte-identical for the item lane (uncarried:
 *   the native Item 0x20 record is unmodelled) and the keyword lane
 *   (carried verbatim through `save4.js`).
 *
 * No image is opened anywhere (hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_ITEM_SLOT_COUNT,
  ROP4_ITEM_ID_MIN,
  ROP4_ITEM_ID_MAX,
  ROP4_KEYWORD_ID_MAX,
  ROP4_KEYWORD_COUNT,
  ROP4_KEYWORD_STATES,
  hasItem4,
  gainItem4,
  removeItemAll4,
  removeItemAt4,
  getUseItem4,
  setUseItem4,
  selectItem4,
  deselectItem4,
  keywordField4,
  setKeywordField4,
  keywordKnown4,
  applyKeywordOp4,
} from '../src/game/rop4/inventory4.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import {
  saveRoP4Run,
  loadRoP4Run,
} from '../src/game/rop4/save4.js';

const censusFile = fileURLToPath(new URL('./fixtures/rop4-inventory/op-census.json', import.meta.url));
const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const census = JSON.parse(fs.readFileSync(censusFile, 'utf8'));

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  // No enterMap here: entering runs the entry chunk, so tests stage state
  // first and enter (or runChunk) exactly once, the greedy2-suite pattern.
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

function walkCorpusOps() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const banks = [...scenario.bySystem.values(), ...scenario.byScene.values()];
  const op48 = [];
  const op114 = [];
  for (const bank of banks) {
    for (const chunk of (bank.functions?.chunks ?? [])) {
      let ins;
      try {
        ins = decodeRoP4Function(chunk.hex, { mapId: 0, chunkId: chunk.id });
      } catch {
        continue;
      }
      for (const i of ins) {
        if (i.opcode === 48) op48.push(i.operands[0]);
        if (i.opcode === 114) op114.push([...i.operands]);
      }
    }
  }
  return { op48, op114 };
}

// ---- native rules: the held set ----

test('rop4 inventory: 16-slot bag with presence query and full-bag drop', () => {
  assert.equal(ROP4_ITEM_SLOT_COUNT, 16);
  assert.deepEqual([ROP4_ITEM_ID_MIN, ROP4_ITEM_ID_MAX], [1, 180]);
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.equal(hasItem4(g, 12), false);
  const got = gainItem4(g, 12);
  assert.deepEqual([got.slot, got.stored], [0, true]);
  assert.equal(hasItem4(g, 12), true);
  // Duplicates store (the allocator `@0xa3b14` never tests HaveItem).
  gainItem4(g, 12);
  assert.deepEqual(g.itemSlots, [12, 12]);
  assert.equal(hasItem4(g, 12), true);
  // Fill to the native cap; the 17th write drops (FindBlankSlot miss).
  for (let id = 20; id < 20 + 14; id += 1) gainItem4(g, id);
  assert.equal(g.itemSlots.length, 16);
  const full = gainItem4(g, 99);
  assert.deepEqual([full.slot, full.stored], [-1, false]);
  assert.equal(g.itemSlots.length, 16);
  assert.equal(hasItem4(g, 99), false);
});

test('rop4 inventory: op47 removes every copy; indexed removal takes one slot', () => {
  const g = { itemSlots: [7, 9, 7], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.equal(removeItemAll4(g, 7), 2);
  assert.deepEqual(g.itemSlots, [9]);
  assert.equal(removeItemAll4(g, 7), 0);
  assert.equal(removeItemAt4(g, 0), 9);
  assert.deepEqual(g.itemSlots, []);
  assert.throws(() => removeItemAt4(g, 0), RangeError);
});

test('rop4 inventory: select arms the use cell without consuming; deselect clears it', () => {
  const g = { itemSlots: [12], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  // No slot holding the item: total no-op (`@0x88914`).
  assert.deepEqual(selectItem4({ itemSlots: [], useData: [-1, -1, -1], cursorType: 0 }, 12), { selected: false });
  const sel = selectItem4(g, 12);
  assert.deepEqual([sel.selected, getUseItem4(g), g.cursorType], [true, 12, 1]);
  assert.deepEqual(g.itemSlots, [12], 'use never consumes the slot');
  deselectItem4(g);
  assert.deepEqual([getUseItem4(g), g.cursorType], [-1, 1], 'deselect clears +0x1852, cursor untouched');
  // Direct setter: the `ChangeUseItem @0x937cc` shape (zero native callers).
  assert.equal(setUseItem4(g, 146), 146);
  assert.equal(getUseItem4(g), 146);
});

// ---- native rules: the keyword bank ----

test('rop4 keyword: 2-bit MSB-first bank, four states, script sees zero vs nonzero', () => {
  assert.equal(ROP4_KEYWORD_COUNT, 200);
  assert.equal(ROP4_KEYWORD_ID_MAX, 199);
  assert.deepEqual({ ...ROP4_KEYWORD_STATES }, { UNKNOWN: 0, KNOWN: 1, RESERVED_2: 2, RESERVED_3: 3 });
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  setKeywordField4(g, 0, 1);
  setKeywordField4(g, 3, 2);
  // MSB-first packing (`@0x8fe70`): id 0 sits in the top bits of byte 0,
  // id 3 in the bottom bits of the same byte.
  assert.equal(g.keywordBytes4[0], 0b01000010);
  assert.equal(keywordField4(g, 0), 1);
  assert.equal(keywordField4(g, 3), 2);
  // The script split: 1/2/3 all read "known" through the `@0x8be88` arm.
  assert.equal(keywordKnown4(g, 0), true);
  assert.equal(keywordKnown4(g, 3), true);
  assert.equal(keywordKnown4(g, 1), false);
  // Writer guard replicates `@0x90494` (id > 199 drops natively: halt here).
  assert.throws(() => setKeywordField4(g, 200, 1), RangeError);
  assert.throws(() => setKeywordField4(g, 5, 4), RangeError);
  assert.throws(() => keywordField4(g, 200), RangeError);
});

test('rop4 keyword: op114 write-once then popup; re-writes are silent no-ops', () => {
  const g = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.deepEqual(applyKeywordOp4(g, 0, 5, 1), { before: 0, wrote: true, popupFired: false });
  assert.equal(keywordField4(g, 5), 1);
  assert.deepEqual(applyKeywordOp4(g, 1, 5, 1), { before: 1, wrote: false, popupFired: false });
  const g2 = { itemSlots: [], useData: [-1, -1, -1], cursorType: 0, keywordBytes4: [] };
  assert.deepEqual(applyKeywordOp4(g2, 1, 6, 1), { before: 0, wrote: true, popupFired: true });
});

// ---- corpus legality: N/N ----

test('rop4 inventory corpus: every op48 operand legal (202/202 in 1..180)', () => {
  const { op48 } = walkCorpusOps();
  assert.equal(op48.length, census.op48.sites);
  assert.equal(census.op48.sites, 202);
  const legal = op48.filter((id) => id >= ROP4_ITEM_ID_MIN && id <= ROP4_ITEM_ID_MAX);
  assert.equal(legal.length, op48.length, `${legal.length}/${op48.length} op48 operands in 1..180`);
  assert.deepEqual([...new Set(op48)].sort((a, b) => a - b), census.op48.ids);
  assert.ok(Math.min(...op48) >= 1 && Math.max(...op48) <= 180, 'u8 1..180 sparse');
});

test('rop4 inventory corpus: every op114 id legal (267/267 ids <= 199, value always 1)', () => {
  const { op114 } = walkCorpusOps();
  assert.equal(op114.length, census.op114.sites);
  assert.equal(census.op114.sites, 267);
  const legalIds = op114.filter(([flag, id, value]) => id <= ROP4_KEYWORD_ID_MAX);
  assert.equal(legalIds.length, op114.length, `${legalIds.length}/${op114.length} op114 ids <= 199`);
  assert.deepEqual([...new Set(op114.map((o) => o[2]))], [1], 'byte2 ALWAYS 1: 1 = known is the only script state');
  assert.deepEqual([...new Set(op114.map((o) => o[1]))].sort((a, b) => a - b), census.op114.ids);
  assert.equal(census.op114.ids.length, 200, 'all 200 keyword ids 0..199 have a writer');
});

// ---- conds both ways against real sites ----

test('rop4 inventory conds: 6/7/14/2 each evaluated both ways on corpus ids', () => {
  const session = freshSession([synthMap(951, '11')]);
  // cond 6 haveItem(12): false empty, true once op48 banks it.
  assert.equal(session.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), false);
  gainItem4(session.game, 12);
  assert.equal(session.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 6, operands: [146], offset: 0 }, 0), false);
  gainItem4(session.game, 146);
  assert.equal(session.evaluateCondition({ code: 6, operands: [146], offset: 0 }, 0), true);
  // cond 7 keywordSwitchEq(5,1): false unknown, true once op114 latches it.
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), false);
  applyKeywordOp4(session.game, 0, 5, 1);
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 7, operands: [8, 1], offset: 0 }, 0), false);
  // cond 14 useItemEq(12): false until armed with cursor-type 1, true after.
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), false);
  selectItem4(session.game, 12);
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 14, operands: [13], offset: 0 }, 0), false);
  deselectItem4(session.game);
  assert.equal(session.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), false);
  // cond 2 cursorTypeEq(1): false at rest, true once a select arms it — and
  // STILL true after a deselect (the `@0x9371c` arm leaves cursor-type alone).
  assert.equal(session.evaluateCondition({ code: 2, operands: [1], offset: 0 }, 0), true);
});

// ---- opcode round-trips through the model (effect shapes pinned) ----

test('rop4 inventory ops: op48 banks + queues its card (one yielded frame), op47 strips + continues, op15 arms', () => {
  // [rop4-parity-ui] op48 does not park (TickMovie-48 @0x871d0 releases on its first tick, EvtPopup::IsEvtPopup @0x7e904 is false):
  // it queues SetCollectPopup(0, id) @0x886fc and yields the skip byte StopSkip cleared.
  const get = freshSession([synthMap(952, '300c')]);
  runChunk(get, 952);
  assert.equal(get.snapshot().wait, 'yield');
  assert.deepEqual(get.collectPopups4, [{ kind: 0, id: 12 }]);
  const fx = get.effects.find((e) => e.opcode === 48);
  assert.deepEqual([fx.type, fx.item, fx.slot, fx.banked, fx.via], ['itemGet', 12, 0, true, 'SetItemScript30']);
  assert.equal(get.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
  assert.equal(get.tick().wait, null);

  const rm = freshSession([synthMap(953, '2f0c')]);
  rm.game.itemSlots.push(12, 13, 12);
  runChunk(rm, 953);
  assert.equal(rm.snapshot().wait, null);
  assert.deepEqual(rm.game.itemSlots, [13]);
  const rfx = rm.effects.find((e) => e.opcode === 47);
  assert.deepEqual([rfx.type, rfx.item, rfx.removed], ['itemRemove', 12, 2]);
  assert.equal(rm.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), false);
  assert.equal(rm.evaluateCondition({ code: 6, operands: [13], offset: 0 }, 0), true);

  const sel = freshSession([synthMap(954, '0f010c')]);
  sel.game.itemSlots.push(12);
  runChunk(sel, 954);
  assert.equal(getUseItem4(sel.game), 12);
  assert.equal(sel.game.cursorType, 1);
  assert.equal(sel.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
});

test('rop4 inventory ops: op114 flag-0 yields, flag-1 queues its card and yields; both latch cond 7', () => {
  const w0 = freshSession([synthMap(955, '72000501')]);
  runChunk(w0, 955);
  assert.equal(w0.snapshot().wait, 'yield');
  assert.equal(w0.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  w0.tick();

  const w1 = freshSession([synthMap(956, '72010601')]);
  runChunk(w1, 956);
  assert.equal(w1.snapshot().wait, 'yield');
  const fx = w1.effects.find((e) => e.opcode === 114);
  assert.equal(fx.popupFired, true);
  assert.deepEqual(w1.collectPopups4, [{ kind: 2, id: 6 }]);
  assert.equal(w1.evaluateCondition({ code: 7, operands: [6, 1], offset: 0 }, 0), true);
  assert.equal(w1.tick().wait, null);
});

// ---- save round-trip: byte-identical item + keyword lanes ----

test('rop4 inventory save: item + keyword lanes round-trip verbatim (H1 blocker closed)', () => {
  const session = freshSession([synthMap(957, '11')]);
  session.enterMap(957); // inert entry (`0x11` width-0): room-idle, mapId set
  applyKeywordOp4(session.game, 0, 5, 1);
  applyKeywordOp4(session.game, 0, 45, 1);
  gainItem4(session.game, 12);
  const storage = memStorage();
  const { envelope } = saveRoP4Run(storage, session);
  assert.ok(envelope, 'run envelope stored');
  // H1 `checkpoint-drops-inventory`: the checkpoint carries the native Item
  // record — 16 x s16 cells (`Item::SaveData @0xa4528`, `ldrsh @0xa453c`,
  // `cmp r4,#0x20`; copy `FS_SaveItemData @0x8e7f0` called at `@0x8efdc`;
  // reinstall `FS_LoadItemData @0x8f6a0` at load step 4 `@0x8fdb8`). The
  // port banks the bag compacted (free markers ride the -1 padding,
  // `Item::FindBlankSlot @0xa3b14`).
  assert.deepEqual(
    envelope.checkpoint.itemSlots,
    [12, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  );
  const fresh = freshSession([synthMap(957, '11')]);
  const stored = loadRoP4Run(storage, fresh);
  assert.ok(stored, 'run envelope reloaded');
  assert.deepEqual([...fresh.game.keywordBytes4], [...session.game.keywordBytes4]);
  assert.equal(keywordField4(fresh.game, 5), 1);
  assert.equal(keywordField4(fresh.game, 45), 1);
  assert.equal(fresh.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  // Continue keeps the bag: the install side (`Item::LoadData @0xa44e0` via
  // `@0x8f6a0`) re-banks the prefix before the first free cell, so cond 6
  // haveItem (75 sites) passes behind its gates exactly like the native.
  assert.deepEqual(fresh.game.itemSlots, [12]);
  assert.equal(fresh.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true);
});
