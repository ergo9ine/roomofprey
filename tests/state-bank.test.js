/** Persistent state-bank unit tests (src/game/state.js). No map data needed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGameState,
  getSwitchEvent,
  setSwitchEvent,
  getSwitchUnder,
  setSwitchUnder,
  getSwitchChar,
  setSwitchChar,
  getSwitchQuest,
  setSwitchQuest,
  getSwitchKeyword,
  setSwitchKeyword,
  condDefaultSw,
  condUnderSw,
  setEdgeMap,
  edgeEventFor,
  initUseData,
  setUseItemSlot,
  setUseChar,
  insertItem,
  removeItemAll,
  removeItemAt,
  haveItem,
  writeNpcSwitch,
  readNpcSwitch,
  getSwitchMiniMap,
  setSwitchMiniMap,
  snapshotState,
  restoreState,
  INVENTORY_MAX_SLOTS,
} from '../src/game/state.js';

test('event bits are 1-bit LSB-first; set iff value === 1 else clear', () => {
  const s = createGameState();
  assert.equal(getSwitchEvent(s, 2), 0);
  setSwitchEvent(s, 2, 1);
  assert.equal(getSwitchEvent(s, 2), 1);
  assert.deepEqual(s.eventBytes, [0b00000100]);
  setSwitchEvent(s, 2, 0);
  assert.equal(getSwitchEvent(s, 2), 0);
  setSwitchEvent(s, 9, 7); // nonzero-but-not-1 clears
  assert.equal(getSwitchEvent(s, 9), 0);
  setSwitchEvent(s, 9, 1);
  assert.equal(getSwitchEvent(s, 9), 1);
  assert.throws(() => getSwitchEvent(s, -1), RangeError);
  assert.throws(() => setSwitchEvent(s, 1.5), RangeError);
});

test('under and minimap bits share LSB-first semantics on separate banks', () => {
  const s = createGameState();
  setSwitchUnder(s, 3, 1);
  assert.equal(getSwitchUnder(s, 3), 1);
  assert.equal(getSwitchEvent(s, 3), 0);
  setSwitchMiniMap(s, 12, true);
  assert.equal(getSwitchMiniMap(s, 12), 1);
  assert.equal(getSwitchUnder(s, 12), 0);
  setSwitchMiniMap(s, 12, false);
  assert.equal(getSwitchMiniMap(s, 12), 0);
});

test('char/quest/keyword banks are 2-bit MSB-first', () => {
  const s = createGameState();
  setSwitchChar(s, 0, 1);
  setSwitchQuest(s, 1, 2);
  setSwitchKeyword(s, 3, 3);
  assert.deepEqual(s.charBytes, [0b01000000]);
  assert.deepEqual(s.questBytes, [0b00100000]);
  assert.deepEqual(s.keywordBytes, [0b00000011]);
  assert.equal(getSwitchChar(s, 0), 1);
  assert.equal(getSwitchQuest(s, 1), 2);
  assert.equal(getSwitchKeyword(s, 3), 3);
  // Neighboring rows do not disturb each other.
  setSwitchChar(s, 1, 2);
  assert.equal(getSwitchChar(s, 0), 1);
  assert.equal(getSwitchChar(s, 1), 2);
  assert.throws(() => getSwitchQuest(s, -2), RangeError);
});

test('condition 11/12 ignore 255 and require every other bit', () => {
  const s = createGameState();
  assert.equal(condDefaultSw(s, [255, 255, 255]), true);
  assert.equal(condUnderSw(s, [255, 255, 255]), true);
  assert.equal(condDefaultSw(s, [4, 255, 255]), false);
  setSwitchEvent(s, 4, 1);
  assert.equal(condDefaultSw(s, [4, 255, 255]), true);
  assert.equal(condDefaultSw(s, [1, 2, 3]), false);
  setSwitchEvent(s, 1, 1);
  setSwitchEvent(s, 2, 1);
  setSwitchEvent(s, 3, 1);
  assert.equal(condDefaultSw(s, [1, 2, 3]), true);
  assert.equal(condUnderSw(s, [1, 2, 3]), false);
  setSwitchUnder(s, 1, 1);
  setSwitchUnder(s, 2, 1);
  setSwitchUnder(s, 3, 1);
  assert.equal(condUnderSw(s, [1, 2, 3]), true);
  assert.throws(() => condDefaultSw(s, [1, 2]), TypeError);
});

test('edge map slots 0..3 hold event ids; canMoveMap gates edges', () => {
  const s = createGameState();
  assert.equal(edgeEventFor(s, 0), -1);
  assert.equal(edgeEventFor(s, 1), -1); // unmapped (-1)
  setEdgeMap(s, 0, 7);
  assert.equal(edgeEventFor(s, 1), 7);
  assert.equal(edgeEventFor(s, 2), -1);
  setEdgeMap(s, 1, 0); // mapping to event 0 does not enable
  assert.equal(edgeEventFor(s, 2), -1);
  setEdgeMap(s, 1, 200); // 200 is negative signed: disabled
  assert.equal(edgeEventFor(s, 2), -1);
  assert.throws(() => setEdgeMap(s, 4, 1), RangeError);
  assert.throws(() => setEdgeMap(s, 0, 300), RangeError);
});

test('useData triple defaults to -1; slot/char selection validated', () => {
  const s = createGameState();
  assert.deepEqual(s.useData, [-1, -1, -1]);
  insertItem(s, 13);
  insertItem(s, 6);
  setUseItemSlot(s, 1);
  assert.deepEqual(s.useData, [6, 1, -1]);
  setUseChar(s, 1);
  assert.deepEqual(s.useData, [6, 1, 1]);
  initUseData(s);
  assert.deepEqual(s.useData, [-1, -1, -1]);
  assert.throws(() => setUseItemSlot(s, 5), RangeError);
  assert.throws(() => setUseChar(s, 200), RangeError);
});

test('cursor speeds default to native 5/9', () => {
  const s = createGameState();
  assert.deepEqual([s.cursorDefSpd, s.cursorFastSpd], [5, 9]);
});

test('inventory is compact with 15 slots: order preserved, full never throws', () => {
  const s = createGameState();
  assert.equal(insertItem(s, 205), false);
  assert.deepEqual(s.itemSlots, []);
  assert.equal(insertItem(s, 113), true); // 113 % 100 = 13
  assert.equal(haveItem(s, 13), true);
  assert.equal(haveItem(s, 113), false);
  insertItem(s, 1);
  insertItem(s, 2);
  insertItem(s, 3);
  assert.deepEqual(s.itemSlots, [13, 1, 2, 3]);
  assert.equal(removeItemAll(s, 13), true);
  assert.deepEqual(s.itemSlots, [1, 2, 3]); // compacted, order kept
  insertItem(s, 4);
  assert.deepEqual(s.itemSlots, [1, 2, 3, 4]); // appended, not [1,4,3]
  assert.equal(removeItemAll(s, 13), false);
  assert.equal(haveItem(s, -1), false);
  assert.throws(() => haveItem(s, 128), RangeError);
  for (let i = 0; i < 11; i++) assert.equal(insertItem(s, 50 + i), true);
  assert.equal(s.itemSlots.length, 15);
  assert.equal(insertItem(s, 70), false); // full: unchanged, no throw
  assert.equal(s.itemSlots.length, 15);
  assert.ok(!s.itemSlots.includes(70));
});

test('removeItemAt removes one slot entry for combine flows', () => {
  const s = createGameState();
  insertItem(s, 10);
  insertItem(s, 20);
  insertItem(s, 30);
  assert.equal(removeItemAt(s, 2), 30); // higher slot first, as native merge
  assert.deepEqual(s.itemSlots, [10, 20]);
  assert.equal(removeItemAt(s, 0), 10);
  assert.deepEqual(s.itemSlots, [20]);
  assert.throws(() => removeItemAt(s, 5), RangeError);
  assert.throws(() => removeItemAt(s, -1), RangeError);
});

test('snapshot/restore round-trips banks; version mismatch rejected', () => {
  const s = createGameState({ clearCount: 0 });
  setSwitchEvent(s, 151, 1);
  setSwitchQuest(s, 13, 1);
  insertItem(s, 41);
  s.useData = [41, 0, -1];
  s.edgeMap = [3, -1, -1, -1];
  const copy = snapshotState(s);
  copy.eventBytes[18] = 0; // bit 151 lives in byte 18
  assert.equal(getSwitchEvent(s, 151), 1); // deep copy
  const back = restoreState(copy);
  assert.equal(getSwitchEvent(back, 151), 0);
  assert.equal(getSwitchQuest(back, 13), 1);
  assert.deepEqual(back.itemSlots, [41]);
  assert.deepEqual(back.useData, [41, 0, -1]);
  assert.deepEqual(back.edgeMap, [3, -1, -1, -1]);
  assert.throws(() => restoreState({ version: 999 }), TypeError);
  assert.throws(() => restoreState(null), TypeError);
  assert.equal(INVENTORY_MAX_SLOTS, 15);
});

test('NPC bank keeps 2-bit motions, never booleanized', () => {
  const s = createGameState();
  writeNpcSwitch(s, 4, 6, 2);
  assert.equal(readNpcSwitch(s, 4, 6), 2);
  assert.equal(readNpcSwitch(s, 4, 5), 0);
  assert.equal(readNpcSwitch(s, 0, 6), 0);
  const back = restoreState(snapshotState(s));
  assert.equal(readNpcSwitch(back, 4, 6), 2);
});
