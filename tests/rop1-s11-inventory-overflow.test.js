import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { createGameState, insertItem } from '../src/game/state.js';
import { disassembleItem } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { loadCatalogs } from '../src/resources/catalogs.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// Item_findBlankSlot 0x4a348 searches slots 0..14; Item_insertItem 0x4a3b8
// branches at 0x4a3d4 to return 0 without writing when no slot remains.
test('S11-02: the fifteenth item fits and the sixteenth insertion changes nothing', () => {
  const state = createGameState();
  state.itemSlots = Array(14).fill(0);
  assert.equal(insertItem(state, 13), true);
  assert.deepEqual(state.itemSlots, [...Array(14).fill(0), 13]);
  assert.equal(insertItem(state, 14), false);
  assert.deepEqual(state.itemSlots, [...Array(14).fill(0), 13]);
});

// Approved ROP1-B30 (S11-02): EventMgr_increaseItem 0x364e0 ignored the insertion
// return at 0x36514 and still opened the popup at 0x36528 / sound at 0x36538.
// The port holds the packed id (it does not block the opcode) and, once a slot
// is free at room idle, inserts it through the same popup and sound path.
function scriptOf(instructions) {
  return [{ id: 1, pc: 0, instructions }];
}

test('S11-02 (ROP1-B30): full-bag acquisition is held and delivered with popup and sound when a slot frees', () => {
  const full = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const held = sessionWith(full);
  held.skipping = true;
  held.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
  ]);
  held.tick();
  held.tick();
  assert.equal(held.skipping, false);
  assert.equal(held.wait, null);
  assert.equal(held.popup, null);
  assert.deepEqual(held.pendingAcquisitions, [16]);
  assert.deepEqual(held.game.itemSlots, full);
  assert.deepEqual(held.effects.filter(e => e.type === 'sound'), []);
  assert.deepEqual(held.effects.filter(e => e.type === 'popup'), []);
  const checkpoint = held.exportCheckpoint();
  assert.deepEqual(checkpoint.pendingAcquisitions, [16]);
  assert.deepEqual(checkpoint.inventory, full);

  const delivered = sessionWith(full);
  delivered.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
  ]);
  delivered.tick();
  assert.deepEqual(delivered.pendingAcquisitions, [16]);
  assert.equal(delivered.wait, 'yield');
  assert.equal(delivered.popup, null);
  delivered.tick();
  assert.deepEqual(delivered.pendingAcquisitions, []);
  assert.equal(delivered.game.itemSlots.includes(0), false);
  assert.equal(delivered.game.itemSlots.at(-1), 16);
  assert.equal(delivered.wait, 'popup');
  assert.deepEqual(delivered.popup, { type: 0, itemId: 16, arg: 0, title: null, text: null });
  assert.deepEqual(delivered.effects.filter(e => e.type === 'sound'), [{ type: 'sound', mapId: null, a: 0, b: 0 }]);
  assert.deepEqual(delivered.effects.filter(e => e.type === 'popup'), [{ type: 'popup', mapId: null, popupType: 0, itemId: 16 }]);

  // A later acquire must not take the freed slot ahead of the held item.
  // Opcode 23 retries after the held popup (takeHeldAcquisition, pc stays).
  const ordered = sessionWith(full);
  ordered.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
    { opcode: 23, operands: Uint8Array.of(17), offset: 2 },
  ]);
  ordered.tick();
  ordered.tick();
  assert.equal(ordered.popup?.itemId, 16);
  assert.equal(ordered.game.itemSlots.includes(17), false);
  assert.equal(ordered.funcQueue[0].pc, 2);
  ordered.dismissPopup();
  // The freed slot was spent on 16, so 17 is held instead of inserted.
  assert.equal(ordered.popup, null);
  assert.equal(ordered.wait, 'yield');
  assert.deepEqual(ordered.pendingAcquisitions, [17]);
  assert.equal(ordered.game.itemSlots.includes(16), true);
  assert.equal(ordered.game.itemSlots.includes(17), false);
});

// EventMgr_OnMsgEvent 0x377f0..0x37800 calls Cursor_setCursorShow(0): 0x30214
// stores the show byte at cursor+0x4c (0x30228) and the event takes the paint
// owner. An idle ROP1-B30 delivery opens the same popup, so the idle room
// cursor must be hidden inside that event boundary until its acknowledgement
// ends the event and GameFrame_SetElementFunc 0x3dbd4 returns the room owner.
test('S11-02 (ROP1-B30): idle delivery hides the cursor inside the event owner until the popup is acknowledged', () => {
  const full = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const session = sessionWith(full);
  session.funcQueue = scriptOf([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 1 },
  ]);
  session.tick();
  session.tick();
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup?.itemId, 16);
  assert.equal(session.nativeCursorRoomActive, false, 'the delivered popup takes the event owner');
  assert.equal(session.game.cursorVisible, false, 'EventMgr_OnMsgEvent hides the room cursor');
  assert.equal(session.snapshot().cursor.visible, false);
  assert.equal(describeCursor(session.snapshot()).mode, 'hidden');

  // Key time records the acknowledgement but the event owner (and its hidden
  // cursor) survives until EventMgr_Render services it on the following tick.
  let current = true;
  assert.equal(session.requestPopupDismiss(() => current), true);
  assert.equal(session.nativeCursorRoomActive, false);
  assert.equal(session.game.cursorVisible, false);
  assert.equal(describeCursor(session.snapshot()).mode, 'hidden');
  session.tick();
  current = false;
  assert.equal(session.wait, null);
  assert.equal(session.popup, null);
  assert.equal(session.nativeCursorRoomActive, true, 'idle room owner returns');
  assert.equal(session.game.cursorVisible, true, 'the room cursor is visible again');
  assert.notEqual(describeCursor(session.snapshot()).mode, 'hidden');
  assert.equal(session.nativeCursorNeedsCheck, true, 'GameFrame_SetElementFunc requests one cursor check');
});

// A scripted acquisition keeps the script's own cursor-show semantics: the
// binary hides the cursor when the message event starts (0x377f0), not inside
// EventMgr_increaseItem 0x364e0, so opcode 10 show + opcode 23 stays visible.
test('S11-02 (ROP1-B30): scripted acquisition keeps the script cursor-show byte', () => {
  const session = sessionWith([0, 1, 2]);
  session.funcQueue = scriptOf([
    { opcode: 10, operands: Uint8Array.of(1), offset: 0 },
    { opcode: 23, operands: Uint8Array.of(16), offset: 1 },
  ]);
  session.tick();
  session.tick();
  assert.equal(session.wait, 'popup');
  assert.equal(session.nativeCursorRoomActive, false);
  assert.equal(session.game.cursorVisible, true);
  assert.notEqual(describeCursor(session.snapshot()).mode, 'hidden');
});

// EventMgr_increaseItem 0x364e0: Item_insertItem 0x4a3b8 returns 0 on a full bag (0x4a3ec).
// S11-01: the acquire effect stream must record inserted: false when the bag is full,
// and inserted: true when space was available.
test('S11-01: full-bag acquisition records inserted:false in effect stream', () => {
  const fullSession = sessionWith(Array(15).fill(0));
  const fullEntry = { id: 0, pc: 0, instructions: [] };
  fullSession.execute(fullEntry, { opcode: 23, operands: Uint8Array.of(13), offset: 0 });
  assert.deepEqual(fullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: false },
  ]);

  const nonFullSession = sessionWith(Array(14).fill(0));
  const nonFullEntry = { id: 0, pc: 0, instructions: [] };
  nonFullSession.execute(nonFullEntry, { opcode: 23, operands: Uint8Array.of(13), offset: 0 });
  assert.deepEqual(nonFullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: true },
  ]);
});

test('S11-01: full-bag acquisition via opcode 24 records inserted:false in effect stream', () => {
  const fullSession = sessionWith(Array(15).fill(0));
  const fullEntry = { id: 0, pc: 0, instructions: [] };
  fullSession.execute(fullEntry, { opcode: 24, operands: Uint8Array.of(13, 14, 15), offset: 0 });
  assert.deepEqual(fullSession.effects.filter(e => e.type === 'acquire'), [
    { type: 'acquire', mapId: null, packed: 13, itemId: 13, inserted: false },
  ]);
});

// Approved ROP1-B30 (S11-02): processItemDisAsm 0x4b67c removes the source at 0x4b6b0,
// ignores each insert result at 0x4b6e0 and announces the declared count at 0x4b720.
// Under ROP1-B30, disassembly is refused if capacity is insufficient, preserving the source.
test('S11-02 (ROP1-B30): full-bag disassembly refuses before consuming source', () => {
  for (const sourceSlot of [0, 7, 14]) {
    const items = Array(15).fill(0);
    items[sourceSlot] = 14;
    const session = sessionWith(items);
    assert.throws(() => disassembleItem(session, catalogs, sourceSlot), /inventory full/);
    assert.equal(session.game.itemSlots[sourceSlot], 14, 'source item is preserved');
  }
});

test('S11-02: the same disassembly keeps both outputs when two slots are available', () => {
  const session = sessionWith([14, ...Array(13).fill(0)]);
  const result = disassembleItem(session, catalogs, 0);
  assert.deepEqual(session.game.itemSlots, [...Array(13).fill(0), 15, 16]);
  assert.deepEqual(result.outputs.map(output => output.type), [15, 16]);
});
