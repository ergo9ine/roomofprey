/**
 * Approved ROP1-B276 (S02-01): Map 25 (2층 유리장의방) door 0 stays closed
 * after the party comes through it from map 28.
 *
 * Native evidence: EvtObject_SetDoorState (0x3a1f4) stores opcode-32 state
 * byte = (operand <= 99) ? 1 : 0 and tails into Cursor_CheckObject (0x30510);
 * an image-less door (imageIndex -1, every shipped door) in state 1 takes the
 * walk cursor (Cursor_ChangeFootCursor 0x2fd04) while state 0 does not. The
 * shipped map 25 entry functions F0, F1 and F2 contain 20 00 (o32(0), open),
 * while map 25 door 0's event 2 (chunk ff 02 03 01 f8 01 07 08) only answers
 * F8 (locked) for the bare hand with no o25(28) walk-back. The correction
 * keeps door 0 closed (o32(100)) after switch 139 so the examine cursor
 * agrees with F8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent, getSwitchEvent } from '../src/game/state.js';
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

function drain(session, limit = 600) {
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

function faceDoorContact(session) {
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  return session.nativeCursorInput?.contact ?? null;
}

test('Approved ROP1-B276 (S02-01): after map 28 brings the party into map 25, door 0 is closed', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(28);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 139), 0, 'the fresh run has not pushed the switch');
  assert.ok(session.inspect(2), 'map 28 door 0 queues its event');
  drain(session);
  for (let i = 0; i < 600 && session.mapId !== 25; i++) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  assert.equal(session.mapId, 25, 'the route reaches map 25');
  drain(session);
  assert.equal(getSwitchEvent(session.game, 139), 1, 'switch 139 is set');
  assert.equal(getSwitchEvent(session.game, 140), 1, 'switch 140 is set');
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays in the closed state');
  const contact = faceDoorContact(session);
  assert.notEqual(contact?.mode, 'foot', 'the examine cursor stays on the closed door');

  assert.ok(session.inspect(2), 'door 0 keeps its event');
  const queued = session.funcQueue.map((entry) => entry.id);
  assert.deepEqual(queued, [8], 'the bare hand answers F8 (locked)');
  drain(session);
  assert.equal(session.mapId, 25, 'no map change');
  assert.equal(session.game.doors[0].state, 0, 'the door is still closed');
});

test('Approved ROP1-B276 (S02-01): later entries of map 25 keep door 0 closed', () => {
  for (const switches of [[139, 140], [140], []]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
    for (const sw of switches) setSwitchEvent(session.game, sw, 1);
    session.loadMap(25);
    drain(session);
    for (let i = 0; i < 600 && session.pendingMapId != null; i++) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else session.tick();
    }
    drain(session);
    assert.equal(session.game.doors[0].state, 0, `switches ${switches.join(',')}: door 0 closed`);
    session.loadMap(24);
    drain(session);
    session.loadMap(25);
    drain(session);
    assert.equal(session.game.doors[0].state, 0, `switches ${switches.join(',')}: re-entry closes door 0`);
  }
});

test('Approved ROP1-B276 (S02-01): packs 2-6 and a non-matching function keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 25);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(session.mapsById.get(25), 1);
    const op = fn.find((ins) => ins.opcode === 32 && ins.offset === 7);
    assert.deepEqual(Array.from(op.operands), [0], `pack ${id} keeps the shipped open state`);
  }

  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk = mutated.maps.find((entry) => entry.id === 25).functions.chunks.find((entry) => entry.id === 1);
  const bytes = Buffer.from(chunk.hex, 'hex');
  assert.equal(bytes[8], 0x00, 'shipped door-0 operand');
  bytes[8] = 0x05;
  chunk.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson });
  const fn = session.decodeFunction(session.mapsById.get(25), 1);
  const op = fn.find((ins) => ins.opcode === 32 && ins.offset === 7);
  assert.deepEqual(Array.from(op.operands), [5], 'a non-matching function keeps the shipped operands');
});
