/**
 * Approved ROP1-B385 (S02-V03): Map 47 (지하 / 암호실) entry function F1
 * omits op 32(100), so door 0 (EvtObject_SetDoorWH 0x39a20 via
 * EventMgr_onConditions 0x38db8, c2(0,25,63)) keeps state 1 and
 * Cursor_CheckObject 0x30870 turns the hand and an armed item into the
 * foot / walk cursor, although the locked password door only inspects
 * (C2 branches F4 first, then F3) until under-switch 1 is set in Map 45.
 *
 * Native evidence: shipped Map 47 F1 (16 bytes, 1e00011e01011e02012e0105012f0003)
 * runs three op 30 motion setups, op 46, op 5 and op 47 with no opcode 32;
 * no shipped Map 47 function writes the door state. The port (pack 1 only)
 * closes door 0 with a side effect after the shipped op 30(0,1) head and
 * declares it in APPROVED_SIDE_EFFECTS (src/game/vm.js); the decoded
 * instruction list stays shipped. Round 37 review: the side effect runs
 * only while under-switch 1 is clear, so after Map 45 F3 earns the password
 * and the trip through 39/35/34/36/41 reaches Map 47, F1 keeps state 1 with
 * the foot cursor and door event 2 runs F2 through Map 47 F0 to Map 50.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROVED_SIDE_EFFECTS, GameSession } from '../src/game/vm.js';
import { getSwitchUnder, insertItem } from '../src/game/state.js';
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

function drain(session, limit = 4000) {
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

function enter47(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(47);
  drain(session);
  return session;
}

function hover(session, x, y) {
  session.setCursorPos(x, y);
  return session.nativeCursorInput.contact;
}

test('Approved ROP1-B385 (S02-V03): entry keeps the password door closed with the hand/item cursor', () => {
  for (const clearCount of [0, 1]) {
    const session = enter47(clearCount);
    assert.equal(session.game.doors[0].state, 0, `clear count ${clearCount}: door 0 is closed on entry`);
    const bare = hover(session, 115, 115);
    assert.equal(bare.mode, 'examine', `clear count ${clearCount}: bare hand shows the examine cursor`);
    assert.equal(bare.hit.eventId, 2, `clear count ${clearCount}: the hit is door event 2`);
    // Arm a real inventory item and move onto the door: the item cursor stays.
    insertItem(session.game, 24);
    pickUseSlot(session, 0);
    const armed = hover(session, 115, 115);
    assert.equal(armed.mode, 'item', `clear count ${clearCount}: armed item keeps the item cursor`);
    assert.equal(armed.hit.eventId, 2, `clear count ${clearCount}: the hit stays door event 2`);
  }
});

test('Approved ROP1-B385 (S02-V03 review): earning the password leaves the door open on entry', () => {
  // Map 45 event 3 earns under-switch 1 (op 59(1,1)); the trip through
  // 39/35/34/36/41 still reaches Map 47 with C0 selecting F1, which the
  // shipped stream runs without closing door 0 (state 1, foot cursor),
  // while door event 2 runs F2 on through Map 47 F0 to Map 50.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(45);
  drain(session);
  assert.equal(getSwitchUnder(session.game, 1), 0, 'the password is unearned before Map 45 event 3');
  assert.equal(session.inspect(3), true, 'Map 45 event 3 dispatches');
  drain(session);
  assert.equal(getSwitchUnder(session.game, 1), 1, 'Map 45 event 3 earns under-switch 1');
  const side = (edge, destination) => {
    assert.equal(session.moveEdge(edge), true, `map ${session.mapId}, edge ${edge}`);
    drain(session);
    assert.equal(session.mapId, destination, `edge ${edge} reaches map ${destination}`);
  };
  side(2, 39);
  side(2, 35);
  side(2, 34);
  assert.equal(session.inspect(3), true, 'map 34 event 3 dispatches');
  drain(session);
  assert.equal(session.mapId, 36, 'map 34 event 3 reaches map 36');
  assert.equal(session.inspect(4), true, 'map 36 event 4 dispatches');
  drain(session);
  assert.equal(session.mapId, 41, 'map 36 event 4 reaches map 41');
  assert.equal(session.inspect(3), true, 'map 41 event 3 dispatches');
  drain(session);
  assert.equal(session.mapId, 47, 'map 41 event 3 reaches map 47');
  assert.equal(session.game.doors[0].state, 1, 'door 0 stays open after the earned entry');
  const contact = hover(session, 115, 115);
  assert.equal(contact.mode, 'foot', 'the unlocked password door shows the foot cursor');
  assert.equal(contact.hit.eventId, 2, 'the hit is door event 2');
  assert.equal(session.inspect(2), true, 'door event 2 dispatches');
  for (let i = 0; i < 5000 && session.busy && session.mapId !== 50; i++) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.equal(session.mapId, 50, 'F2 continues through Map 47 F0 to map 50');
});

test('Approved ROP1-B385 (S02-V03): inspecting the door still plays the password scene', () => {
  const session = enter47(1);
  assert.equal(session.inspect(2), true, 'door event 2 dispatches');
  drain(session);
  assert.equal(getSwitchUnder(session.game, 2), 1, 'the first inspect still sets under-switch 2');
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays closed after the inspect');
  assert.equal(session.inspect(2), true, 'the repeat inspect dispatches again');
  drain(session);
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays closed after the repeat inspect');
});

test('Approved ROP1-B385 (S02-V03): the decoded stream stays shipped and the side effect closes door 0 after op 30(0,1)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const fn = session.decodeFunction(session.mapsById.get(47), 1);
  assert.deepEqual(fn.map((ins) => [ins.offset, ins.opcode, Array.from(ins.operands)]), [
    [0, 30, [0, 1]],
    [3, 30, [1, 1]],
    [6, 30, [2, 1]],
    [9, 46, [1]],
    [11, 5, [1]],
    [13, 47, [0, 3]],
  ]);
  assert.equal(fn.length, 6, 'F1 keeps the shipped instruction count (no insertion)');
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B385');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.doorIndex, side.doorState]),
    [[47, 1, 0, 30, [0, 1], 'door', 0, 0]]);
  assert.equal(enter47(1).game.doors[0].state, 0, 'the production entry still closes door 0 after the anchor');
});

test('Approved ROP1-B385 (S02-V03): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 47);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 1);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} keeps the shipped stream`);
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk1 = mutated.maps.find((entry) => entry.id === 47).functions.chunks.find((entry) => entry.id === 1);
  const bytes = Buffer.from(chunk1.hex, 'hex');
  bytes[5] = 0x02;
  chunk1.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 1 });
  const fn = session.decodeFunction(session.mapsById.get(47), 1);
  assert.equal(fn.some((ins) => ins.opcode === 32), false, 'a non-matching function keeps the shipped stream');
  session.loadMap(47);
  drain(session);
  assert.equal(session.game.doors[0].state, 1, 'a non-matching function runs no side effect and leaves door 0 open');
});
