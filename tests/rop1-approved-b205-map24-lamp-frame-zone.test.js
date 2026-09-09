/**
 * Approved ROP1-B205 (S02-X07): Map 24 (2층 복도) event 7 (the fluorescent
 * lamp frame, sprite 2, os/_SPR_ANI_64) — function 24 (the chair/lamp-tube
 * scene, queued by event 12 with bit 116 and item 44) sets bit 117 and puts
 * sprite 2 into motion 1, whose collision record has no box. checkCollision
 * 0x2ff8c rejects a zero-size target (0x2ffa0..0x2ffa8), so after the pick-up
 * the C11(117) -> F21 "lamp frame is empty" line (function 21) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_64
 * motion 0 [x -29, y -6, w 58, h 6] and motion 1 no box). Chunk 7 of map 24
 * (VFS 0x4b128, ff03030501f80108f375ffff1516) is the only caller of F21.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (85,43,58,6); motion 0 keeps its shipped box, so the sprite wins until F24.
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

function lampContact(session) {
  session.game.cursor = { x: 114, y: 46 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshLampSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 116, 1);
  session.loadMap(24);
  drain(session);
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B205 (S02-X07): the emptied lamp frame stays selectable and plays function 21', () => {
  const session = freshLampSession();
  assert.equal(session.game.zones.length, 3, 'the shipped entry chunk creates two zones plus the appended one');
  assert.deepEqual(session.game.zones[0], { x: 73, y: 95, w: 11, h: 12, eventId: 8, enabled: true });
  assert.deepEqual(session.game.zones[1], { x: 106, y: 125, w: 24, h: 15, eventId: 9, enabled: true });
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 }, 'the sprite box wins before the pick-up');

  // Event 9 (the chair/lamp-tube zone) with item 44 runs F24 through the
  // shipped table; move the cursor onto the zone first so the native contact
  // mode is the item cursor rather than the foot cursor of an open door.
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.game.itemSlots = [44];
  const chair = session.refreshNativeCursorContact({ x: 116, y: 132 });
  assert.equal(chair.hit.eventId, 9);
  assert.equal(session.inspect(chair.hit.eventId), true);
  drain(session);
  assert.equal(bitSet(session, 117), true);
  assert.equal(session.game.spriteMotions['2'], 1, 'sprite 2 is in its empty motion');
  const hit = lampContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 2, eventId: 7 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 56),
    'function 21 (lamp frame is empty) played its line');
  assert.equal(session.select, null, 'no choice was opened');
});

test('Approved ROP1-B205 (S02-X07): re-entry and save/restore recreate the zone', () => {
  const session = freshLampSession();
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.refreshNativeCursorContact({ x: 116, y: 132 });
  session.inspect(9); drain(session);
  assert.equal(session.game.zones.length, 3);

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 4, 'the entry chunk recreates the lamp zone on every load (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(session.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.equal(session.game.spriteMotions['2'], 1, 'the empty motion survives re-entry');
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(lampContact(deserialized).hit, { kind: 'zone', index: 2, eventId: 7 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.deepEqual(lampContact(continued).hit, { kind: 'zone', index: 2, eventId: 7 });
});

test('Approved ROP1-B205 (S02-X07): re-entry and Continue before and after the pick-up keep one zone', () => {
  let session = freshLampSession();
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 });

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 3, 're-entry before the pick-up keeps the appended zone once');
  assert.deepEqual(lampContact(session).hit, { kind: 'sprite', index: 2, eventId: 7 });

  let continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 3, 'Continue before the pick-up keeps the appended zone once');
  assert.deepEqual(lampContact(continued).hit, { kind: 'sprite', index: 2, eventId: 7 });

  session = continued;
  session.game.cursorType = 1;
  session.game.useData = [44, 0, 0];
  session.game.itemSlots = [44];
  session.refreshNativeCursorContact({ x: 116, y: 132 });
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 117), true);
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.zones.length, 4, 're-entry after the pick-up keeps the lamp zone once (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(session.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.deepEqual(lampContact(session).hit, { kind: 'zone', index: 2, eventId: 7 });

  continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 4, 'Continue after the pick-up keeps the lamp zone once (plus the Approved ROP1-B248 chair zone: bit 117 is set)');
  assert.deepEqual(continued.game.zones[3], { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true });
  assert.deepEqual(lampContact(continued).hit, { kind: 'zone', index: 2, eventId: 7 });
});

test('Approved ROP1-B205 (S02-X07): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, bytes, 0).length, 6, `pack ${id} keeps the shipped entry nodes`);
  }
  const edited = Uint8Array.from(bytes);
  assert.equal(edited[11], 0x71, 'shipped first branch switch 113');
  edited[11] = 0x70;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.length, 6, 'a non-matching entry chunk is left untouched');
  assert.equal(nodes.at(-1).kind, 'cond');
  assert.equal(nodes.at(-1).code, 3);
  assert.equal(nodes.at(-1).operands[6], 9, 'the shipped last zone is intact');
  assert.deepEqual(nodes[0].branches.map(signature)[0], 'c11[112,119,114] c7[1] f0',
    'the edited branch is left as parsed');
});
