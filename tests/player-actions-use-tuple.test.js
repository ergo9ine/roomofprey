/** Menu-confirm use-tuple reset (ItemPopupList_select 0x4b79c -> initUseData). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { changeNextUseItem, insertItem } from '../src/game/state.js';
import { getItemDisAsmIdx, loadCatalogs } from '../src/resources/catalogs.js';
import {
  combineItems,
  cycleUseItem,
  disassembleItem,
  disassemblyFor,
  pickUseSlot,
  resetUseActor,
} from '../src/game/player-actions.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function synthMap({ id = 900 } = {}) {
  return {
    id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
}
const idleSession = () => {
  const s = new GameSession({
    mapsJson: { maps: [synthMap({})] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(900);
  return s;
};

test('key 1 uses the selected cursor index when a consumed item tuple remains', () => {
  // Original normal route: selected cursor -1, tuple 2b0100 -> 2b01ff,
  // cursor 0 -> 0. The retained item type is not an armed cursor.
  for (const [selected, before, after] of [[-1, 0, 0], [-1, 1, 0], [1, 0, 1], [1, 1, 0]]) {
    const s = idleSession();
    insertItem(s.game, 42);
    s.game.useData = [43, 1, 0];
    s.game.useCursorIdx = selected;
    s.setCursorType(before);
    resetUseActor(s, s.snapshot());
    assert.equal(s.game.cursorType, after, `selected=${selected}, cursor=${before}`);
    assert.deepEqual([...s.game.useData], [43, 1, -1]);
    assert.equal(s.game.useCursorIdx, selected);
    assert.deepEqual(s.snapshot().inventory, [42]);
  }
});

/** First item type with a native disassembly row. */
function disassemblableType() {
  for (let t = 0; t < 100; t++) {
    if (getItemDisAsmIdx(catalogs, t) >= 0 && disassemblyFor(catalogs, t)?.outputs.some((v) => v !== -1)) return t;
  }
  throw new Error('no disassemblable item in catalogs');
}
/** First item type with no disassembly row. */
function plainType() {
  for (let t = 0; t < 100; t++) {
    if (getItemDisAsmIdx(catalogs, t) < 0) return t;
  }
  throw new Error('no plain item in catalogs');
}

/** Arm `type` as the use item: tuple [type,slot,0], cursor type 1. */
function armType(session, type) {
  insertItem(session.game, type);
  const slot = session.game.itemSlots.indexOf(type);
  pickUseSlot(session, slot);
  assert.deepEqual([...session.game.useData], [type, slot, 0]);
  assert.equal(session.game.cursorType, 1);
  return slot;
}

test('disassembling the armed item clears the tuple (map29 C3 gate closes)', () => {
  const s = idleSession();
  const armed = disassemblableType();
  const slot = armType(s, armed);
  const out = disassembleItem(s, catalogs, slot);
  assert.ok(out.outputs.length > 0);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  // Map 29 exit C3 (cursorType==1 && useData[0]==armed) no longer matches.
  const v = s.snapshot();
  assert.equal(v.cursor.type === 1 && v.useData[0] === armed, false);
  // Disassemble confirm runs the native entry clear (0x4b79c -> initUseData
  // 0x3c298), whose armed-only cursor write resets type to 0.
  // Move back means: cursorType stays 1 here (armed-stale D1).
  assert.equal(s.game.cursorType, 0);
});

test('disassembling an unrelated item still clears the armed tuple (0x4b79c unconditional)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  const other = disassemblableType();
  insertItem(s.game, other);
  disassembleItem(s, catalogs, s.game.itemSlots.indexOf(other));
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.ok(s.snapshot().inventory.includes(armed)); // armed item itself survives
});

test('failed disassemble still clears the tuple (confirm-entry semantics)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  assert.throws(() => disassembleItem(s, catalogs, 0), /cannot be disassembled/);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
});

test('combining the armed item clears the tuple (recipe 7: 55+52->56)', () => {
  const s = idleSession();
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  pickUseSlot(s, 0);
  assert.deepEqual([...s.snapshot().useData], [55, 0, 0]);
  const out = combineItems(s, catalogs, 0, 1);
  assert.equal(out.result, 56);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.deepEqual([...s.snapshot().inventory], [56]);
});

test('combining unrelated items still clears the armed tuple (0x4b79c unconditional)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  insertItem(s.game, 55);
  insertItem(s.game, 52);
  const a = s.game.itemSlots.indexOf(55);
  const b = s.game.itemSlots.indexOf(52);
  combineItems(s, catalogs, a, b);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
  assert.ok(s.snapshot().inventory.includes(armed));
});

test('same-slot combine confirm is a silent no-op (native @0x4b61c, merge stays armed)', () => {
  const s = idleSession();
  const armed = plainType();
  armType(s, armed);
  const invBefore = [...s.snapshot().inventory];
  assert.deepEqual(combineItems(s, catalogs, 0, 0), { noop: true });
  assert.deepEqual([...s.snapshot().inventory], invBefore, 'no-op consumes nothing');
  // Move back means: throws /two distinct slots/ with an RTGM16 notice + disarm.
});

test('pack-1 key 3 with an empty bag is a silent no-op (INV-001)', () => {
  // Native GameData_changeNextUseItem @0x3c2e0: count 0 takes ble @0x3c30c
  // to mov r0,#0 @0x3c388 with zero stores; caller Cursor_changeItem @0x30c84
  // writes the cursor type only strne @0x30ce8, so return 0 changes nothing.
  const s = idleSession();
  assert.equal(s.gamePack.id, 1);
  assert.deepEqual([...s.game.itemSlots], []);
  // Default helper keeps the legacy throw (packs 2..6 contract).
  assert.throws(() => changeNextUseItem(s.game), /inventory empty/);
  assert.equal(changeNextUseItem(s.game, { silentEmpty: true }), null);
  const tupleBefore = [...s.game.useData];
  const cursorBefore = s.game.cursorType;
  const idxBefore = s.game.useCursorIdx;
  assert.equal(cycleUseItem(s, s.snapshot()), null);
  assert.deepEqual([...s.game.useData], tupleBefore, 'tuple untouched');
  assert.equal(s.game.cursorType, cursorBefore, 'cursor mode untouched');
  assert.equal(s.game.useCursorIdx, idxBefore, 'cursor index untouched');
});
