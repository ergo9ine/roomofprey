/**
 * Approved ROP1-B204 (S02-X06): Map 2 (5층 복도) event 7 (the pile, sprite 0,
 * os/_SPR_ANI_06) — function 17 (the search, queued by the C11(14) branch)
 * sets bit 15 and puts the sprite into motion 1, whose collision record has no
 * box. checkCollision 0x2ff8c rejects a zero-size target (0x2ffa0..0x2ffa8),
 * so after the search the game can never select the pile again and the
 * C11(15) -> F16 already-searched line (function 16) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_06
 * motion 0 [x -6, y -9, w 13, h 13] and motion 1 no box). Chunk 7 of map 2
 * (VFS 0x27486, ff020505f30fffff10f30effff11) is the only caller of F16.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (98,151,13,13), created by the event-4 F13 branch in the visit that reveals
 * the pile and by the entry chunk whenever bit 14 (revealed) or bit 15
 * (searched) is set, so function 16 stays selectable after re-entry and
 * Continue without changing the pre-search sprite selection. The two entry
 * guards are separate branches because a flat condition stream stops at the
 * first false test; the identical second zone is dropped by the ifAbsent
 * guard, so every entry creates exactly one zone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { NativeCursorInput, checkNativeCursorContact } from '../src/game/player-actions.js';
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

function pileContact(session) {
  session.game.cursor = { x: 104, y: 157 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(2), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshPileSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(2);
  drain(session);
  return session;
}

function contactAt(session, x, y) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(session.mapId),
    session.nativeCursorSpriteDefs).hit;
}

function eventSevenZones(session) {
  return session.game.zones.filter((zone) => zone.eventId === 7);
}

function revealPile(session) {
  assert.equal(session.inspect(4), true);
  drain(session);
  assert.equal(bitSet(session, 14), true);
  assert.equal(session.game.spriteMotions['0'], 0);
}

function leaveAndReturn(session) {
  session.loadMap(1);
  drain(session);
  session.loadMap(2);
  drain(session);
}

function continueSession(session) {
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  return continued;
}

test('Approved ROP1-B204 (S02-X06): the searched pile stays selectable and plays function 16', () => {
  const session = freshPileSession();
  assert.equal(session.game.zones.length, 3, 'the shipped entry chunk creates three zones');
  assert.equal(pileContact(session).hit, null, 'before the light/search action the pile has no box and no zone');

  // Event 4 runs the light/search action F13 (bit 14, sprite motion 0).
  assert.equal(session.inspect(4), true);
  drain(session);
  assert.equal(bitSet(session, 14), true);
  assert.equal(session.game.spriteMotions['0'], 0);
  assert.equal(session.game.zones.length, 4, 'the light/search branch creates the event-7 zone');
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 }, 'the sprite still wins before the search');

  // Event 7 runs F17 (bit 15, motion 1); the appended zone keeps the event.
  assert.equal(session.inspect(7), true);
  drain(session);
  assert.equal(bitSet(session, 15), true);
  assert.equal(session.game.spriteMotions['0'], 1);
  const hit = pileContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 3, eventId: 7 });
  assert.equal(session.inspect(hit.eventId), true);
  assert.equal(session.dialogue?.textId, 32, 'function 16 (already-searched line) is playing');
  drain(session);
});

test('Approved ROP1-B204 (S02-X06): re-entry and save/restore recreate the zone', () => {
  const session = freshPileSession();
  session.inspect(4); drain(session);
  session.inspect(7); drain(session);
  assert.equal(session.game.zones.length, 4);

  session.loadMap(1);
  drain(session);
  session.loadMap(2);
  drain(session);
  assert.equal(session.game.zones.length, 4, 'the entry chunk recreates the zone when bit 15 is set');
  assert.equal(session.game.spriteMotions['0'], 1, 'the searched motion survives re-entry');
  assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.equal(deserialized.game.zones.length, 4, 'the saved zone bank keeps the zone');
  assert.deepEqual(pileContact(deserialized).hit, { kind: 'zone', index: 3, eventId: 7 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 4, 'the room checkpoint entry recreates the zone');
  assert.equal(continued.game.spriteMotions['0'], 1);
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });
});

test('Approved ROP1-B204 (S02-X06): re-entry and Continue before the search keep F17 selectable afterwards', () => {
  for (const mode of ['re-entry', 'Continue']) {
    let session = freshPileSession();
    revealPile(session);
    assert.equal(eventSevenZones(session).length, 1, 'the reveal visit creates the zone once');

    if (mode === 're-entry') leaveAndReturn(session);
    else session = continueSession(session);

    assert.equal(bitSet(session, 15), false, 'the pile is not searched yet');
    assert.equal(eventSevenZones(session).length, 1,
      `${mode} before the search: the entry recreates exactly one zone from bit 14`);
    assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
      `${mode} before the search: the sprite still wins`);

    assert.equal(session.inspect(7), true);
    drain(session);
    assert.equal(bitSet(session, 15), true);
    assert.equal(session.game.spriteMotions['0'], 1);
    assert.equal(eventSevenZones(session).length, 1, `${mode}: function 17 does not duplicate the zone`);
    assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 },
      `${mode}: function 17 leaves the searched pile selectable`);
    assert.equal(session.inspect(7), true);
    assert.equal(session.dialogue?.textId, 32, `${mode}: function 16 plays after the search`);
    drain(session);
  }
});

test('Approved ROP1-B204 (S02-X06): the entry zone is never duplicated and other hotspots keep their contact', () => {
  const session = freshPileSession();
  assert.equal(eventSevenZones(session).length, 0, 'the hidden pile has no zone');
  assert.equal(pileContact(session).hit, null, 'the hidden pile is not selectable');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'sprite', index: 1, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  revealPile(session);
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'the revealed sprite still wins over the zone created in the reveal visit');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'zone', index: 0, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });
  leaveAndReturn(session);
  assert.equal(eventSevenZones(session).length, 1, 'entry with bit 14 creates exactly one zone');
  assert.deepEqual(session.game.zones.slice(0, 3), [
    { x: 160, y: 126, w: 12, h: 18, eventId: 4, enabled: true },
    { x: 68, y: 100, w: 31, h: 9, eventId: 5, enabled: true },
    { x: 61, y: 132, w: 38, h: 11, eventId: 6, enabled: true },
  ], 'the three shipped zones keep their order and geometry');
  assert.deepEqual(pileContact(session).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'sprites are scanned before zones');
  assert.deepEqual(contactAt(session, 160, 135), { kind: 'zone', index: 0, eventId: 4 });
  assert.deepEqual(contactAt(session, 80, 104), { kind: 'zone', index: 1, eventId: 5 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  assert.equal(session.inspect(7), true);
  drain(session);
  assert.equal(eventSevenZones(session).length, 1, 'both bits set still create one zone');
  assert.deepEqual(pileContact(session).hit, { kind: 'zone', index: 3, eventId: 7 });
  assert.deepEqual(contactAt(session, 80, 138), { kind: 'zone', index: 2, eventId: 6 });

  const continued = continueSession(session);
  assert.equal(eventSevenZones(continued).length, 1, 'Continue with both bits set creates one zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });

  // Both event banks are global: an unrelated room can clear bit 14 while
  // the searched bit 15 stays set. The entry must still create the zone.
  setSwitchEvent(continued.game, 14, 0);
  leaveAndReturn(continued);
  assert.equal(bitSet(continued, 14), false);
  assert.equal(bitSet(continued, 15), true);
  assert.equal(eventSevenZones(continued).length, 1, 'bit 15 alone creates exactly one zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'zone', index: 3, eventId: 7 });

  // With bits 13 and 14 also cleared, event 4 runs F13 again; the reveal
  // branch must reuse the entry zone instead of appending a duplicate.
  setSwitchEvent(continued.game, 13, 0);
  assert.equal(continued.inspect(4), true);
  drain(continued);
  assert.equal(bitSet(continued, 14), true);
  assert.equal(continued.game.spriteMotions['0'], 0);
  assert.equal(eventSevenZones(continued).length, 1, 'function 13 does not duplicate the entry zone');
  assert.deepEqual(pileContact(continued).hit, { kind: 'sprite', index: 0, eventId: 7 },
    'motion 0 restores the sprite box, which still wins');
  assert.equal(continued.inspect(7), true);
  assert.equal(continued.dialogue?.textId, 32, 'bit 15 still selects the already-searched line');
  drain(continued);
});

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B204 (S02-X06): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 2);
  const chunk0 = map.conditions.chunks.find((entry) => entry.id === 0);
  const chunk4 = map.conditions.chunks.find((entry) => entry.id === 4);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk0.hex, 'hex')), 0).length, 8,
      `pack ${id} keeps the shipped entry nodes`);
    const table = session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk4.hex, 'hex')), 4)[0];
    assert.deepEqual(table.branches.map(signature), [
      'c11[14,255,255] f11', 'c11[13,255,255] f12', 'f13',
    ], `pack ${id} keeps the shipped light/search table`);
  }

  const edited = Uint8Array.from(Buffer.from(chunk4.hex, 'hex'));
  edited[edited.length - 1] = 0x0e;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 4)[0];
  assert.deepEqual(table.branches.map(signature), [
    'c11[14,255,255] f11', 'c11[13,255,255] f12', 'f14',
  ], 'a non-matching light/search chunk is left untouched');
});
