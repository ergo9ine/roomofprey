/**
 * Approved ROP1-B383 (S02-V01): Map 7 (4층 / 복도) day-2 morning entry
 * (Map 103 sets event switch 52 = 1 while switch 50 = 0) picks C0 branch F0
 * (clear count >= 1) or F1 (clear count 0). Neither function runs op 32(105),
 * so door 5 (EvtObject_SetDoorWH 0x39a20 via EventMgr_onConditions 0x38db8,
 * c2(5,16,64)) keeps state 1 and Cursor_CheckObject 0x30870 shows the foot /
 * walk cursor, while inspecting event 8 still plays F19. Every pre-unlock
 * re-entry branch (F3/F5/F6, op 32(105) at EventMgr_setObjScript 0x38510 ->
 * EvtObject_SetDoorState 0x3a1f4) closes the door.
 *
 * Native evidence: VFS Map 7 F3 is 290520691c (op 41(5), op 32(105), end);
 * F0 (37 bytes) and F1 (29 bytes) open with 29 05 and never write op 32.
 * The port (pack 1 only) closes door 5 with a side effect after the shipped
 * op 41(5) head and declares it in APPROVED_SIDE_EFFECTS
 * (src/game/vm.js); the decoded instruction list stays shipped.
 * Round 37 review: the side effect runs only with switch 52 set and switch
 * 50 clear, so a day-2 arrival after F17 already unlocked door 5 keeps
 * state 1 with the foot cursor, and event 8 then plays the unlocked F16.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROVED_SIDE_EFFECTS, GameSession } from '../src/game/vm.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../src/game/state.js';
import { pickUseSlot } from '../src/game/player-actions.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 2000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function day2Entry(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  setSwitchEvent(session.game, 52, 1);
  setSwitchEvent(session.game, 50, 0);
  session.loadMap(7);
  drain(session);
  return session;
}

function hover(session, x, y) {
  session.setCursorPos(x, y);
  return session.nativeCursorInput.contact;
}

function firstDispatchedFn(session) {
  let dispatched = null;
  const execute = session.execute.bind(session);
  session.execute = (entry, instruction) => {
    dispatched ??= entry.id;
    return execute(entry, instruction);
  };
  return () => dispatched;
}

test('Approved ROP1-B383 (S02-V01): the day-2 entry closes door 5 like the re-entry branches', () => {
  for (const clearCount of [0, 1]) {
    const session = day2Entry(clearCount);
    assert.equal(session.game.doors[5].state, 0, `clear count ${clearCount}: door 5 is closed on entry`);
    const bare = hover(session, 325, 100);
    assert.equal(bare.mode, 'examine', `clear count ${clearCount}: bare hand shows the examine cursor`);
    assert.equal(bare.hit.eventId, 8, `clear count ${clearCount}: the hit is door event 8`);
    // Bare inspect: event 8 plays the locked F19.
    const dispatched = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches`);
    drain(session);
    assert.equal(dispatched(), 19, `clear count ${clearCount}: bare inspect plays the locked F19`);
    // Arm a real inventory item and move onto the door: the item cursor stays,
    // and the door event answers with the unlock F17.
    insertItem(session.game, 24);
    pickUseSlot(session, 0);
    const armed = hover(session, 325, 100);
    assert.equal(armed.mode, 'item', `clear count ${clearCount}: armed item keeps the item cursor`);
    assert.equal(armed.hit.eventId, 8, `clear count ${clearCount}: the hit stays door event 8`);
    const armedDispatch = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches with an item`);
    drain(session);
    assert.equal(armedDispatch(), 17, `clear count ${clearCount}: armed inspect plays the unlock F17`);
  }
});

test('Approved ROP1-B383 (S02-V01 review): an already-unlocked door keeps state 1 and the foot cursor', () => {
  // Map 7 F17 unlocks door 5 (switch 50) and nothing clears it before Map
  // 103 sets switch 52, so C0 picks F0/F1 even for the unlocked door.
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    setSwitchEvent(session.game, 50, 1);
    setSwitchEvent(session.game, 52, 1);
    session.loadMap(7);
    drain(session);
    assert.equal(getSwitchEvent(session.game, 50), 1, `clear count ${clearCount}: switch 50 stays set`);
    assert.equal(session.game.doors[5].state, 1, `clear count ${clearCount}: door 5 stays open on entry`);
    const contact = hover(session, 325, 100);
    assert.equal(contact.mode, 'foot', `clear count ${clearCount}: the unlocked door shows the foot cursor`);
    assert.equal(contact.hit.eventId, 8, `clear count ${clearCount}: the hit is door event 8`);
    const dispatched = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches`);
    drain(session);
    assert.equal(dispatched(), 16, `clear count ${clearCount}: event 8 plays the unlocked F16`);
  }
});

test('Approved ROP1-B383 (S02-V01): the decoded stream stays shipped and the side effect closes door 5 after the op 41(5) head', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(7);
  const fn0 = session.decodeFunction(map, 0);
  assert.equal(fn0[0].opcode, 41);
  assert.deepEqual(Array.from(fn0[0].operands), [5]);
  assert.equal(fn0[1].opcode, 35);
  const fn1 = session.decodeFunction(map, 1);
  assert.equal(fn1[0].opcode, 41);
  assert.deepEqual(Array.from(fn1[0].operands), [5]);
  assert.equal(fn1[1].opcode, 37);
  assert.equal(fn0.length, 11, 'F0 keeps the shipped instruction count (no insertion)');
  assert.equal(fn1.length, 9, 'F1 keeps the shipped instruction count (no insertion)');
  assert.equal(fn0.some((ins) => ins.opcode === 32), false, 'F0 ships no op 32');
  assert.equal(fn1.some((ins) => ins.opcode === 32), false, 'F1 ships no op 32');
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B383');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.doorIndex, side.doorState]),
    [[7, 0, 0, 41, [5], 'door', 5, 0], [7, 1, 0, 41, [5], 'door', 5, 0]]);
  assert.equal(day2Entry(1).game.doors[5].state, 0, 'the production entry still closes door 5 after the anchor');
});

test('Approved ROP1-B383 (S02-V01): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 7);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const funcId of [0, 1]) {
      const fn = session.decodeFunction(map, funcId);
      assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} fn ${funcId} keeps the shipped stream`);
    }
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk0 = mutated.maps.find((entry) => entry.id === 7).functions.chunks.find((entry) => entry.id === 0);
  const bytes = Buffer.from(chunk0.hex, 'hex');
  bytes[36] = 0x00;
  chunk0.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 1 });
  const fn = session.decodeFunction(session.mapsById.get(7), 0);
  assert.equal(fn.some((ins) => ins.opcode === 32), false, 'a non-matching function keeps the shipped stream');
  setSwitchEvent(session.game, 52, 1);
  setSwitchEvent(session.game, 50, 0);
  session.loadMap(7);
  drain(session);
  assert.equal(session.game.doors[5].state, 1, 'a non-matching function runs no side effect and leaves door 5 open');
});
