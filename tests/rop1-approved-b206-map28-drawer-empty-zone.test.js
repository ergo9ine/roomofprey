/**
 * Approved ROP1-B206 (S02-X08): Map 28 (2층 좁은방) event 9 (the drawer,
 * sprite 0, os/_SPR_ANI_80) — function 11 (the small-key pick-up, queued by
 * event 9 with bit 198 and item 70) sets bit 199 and puts sprite 0 into motion
 * 2, whose collision record has no box. checkCollision 0x2ff8c rejects a
 * zero-size target (0x2ffa0..0x2ffa8), so after the pick-up the C11(199) -> F12
 * "drawer is empty" line (function 12) can never run.
 *
 * Native evidence: Cursor_CheckObject 0x30510 selects sprites only through
 * their collision box; GameData_setNpcObjectIdx 0x3c070 restores the stored
 * motion on every load (SS_LoadSpriteDataColl 0x5d604 gives os/_SPR_ANI_80
 * motion 0 [x -25, y -18, w 51, h 14] and motion 2 no box). Chunk 9 of map 28
 * (VFS 0x4eab9, ff050903050501f801f3c6fffff0460bf80102f3c7ffff0cf3c6ffff0d0e)
 * is the only caller of F12.
 *
 * The port (pack 1 only) appends one event zone at the sprite's former box
 * (153,113,51,14); motion 0 keeps its shipped box, so the sprite wins until
 * the pick-up.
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

function drawerContact(session) {
  session.game.cursor = { x: 178, y: 125 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(28), session.nativeCursorSpriteDefs);
}

function bitSet(session, bit) {
  return (session.game.eventBytes[bit >> 3] & (1 << (bit & 7))) !== 0;
}

function freshDrawerSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 198, 1);
  session.loadMap(28);
  drain(session);
  session.game.cursorType = 1;
  session.game.useData = [70, 0, 0];
  session.game.itemSlots = [70];
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B206 (S02-X08): the opened drawer stays selectable and plays function 12', () => {
  const session = freshDrawerSession();
  assert.equal(session.game.zones.length, 10, 'the shipped entry chunk creates nine zones plus the appended one');
  assert.deepEqual(session.game.zones[9], { x: 153, y: 113, w: 51, h: 14, eventId: 9, enabled: true });
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 }, 'the sprite box wins before the pick-up');

  // Event 9 with the small key runs F11 through the shipped table.
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 199), true);
  assert.equal(session.game.spriteMotions['0'], 2, 'the drawer is in its empty motion');
  const hit = drawerContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 9, eventId: 9 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 10),
    'function 12 (drawer is empty) played its line');
  assert.equal(session.select, null, 'no choice was opened');
});

test('Approved ROP1-B206 (S02-X08): re-entry and save/restore recreate the zone', () => {
  const session = freshDrawerSession();
  session.inspect(9); drain(session);
  assert.equal(session.game.zones.length, 10);

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 'the entry chunk recreates the zone on every load');
  assert.equal(session.game.spriteMotions['0'], 2, 'the empty motion survives re-entry');
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  const deserialized = GameSession.deserialize(session.serialize(), { mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(drawerContact(deserialized).hit, { kind: 'zone', index: 9, eventId: 9 });

  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.deepEqual(drawerContact(continued).hit, { kind: 'zone', index: 9, eventId: 9 });
});

test('Approved ROP1-B206 (S02-X08): re-entry and Continue before and after the pick-up keep one zone', () => {
  let session = freshDrawerSession();
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 });

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 're-entry before the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(session).hit, { kind: 'sprite', index: 0, eventId: 9 });

  let continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 10, 'Continue before the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(continued).hit, { kind: 'sprite', index: 0, eventId: 9 });

  session = continued;
  session.game.cursorType = 1;
  session.game.useData = [70, 0, 0];
  session.game.itemSlots = [70];
  assert.equal(session.inspect(9), true);
  drain(session);
  assert.equal(bitSet(session, 199), true);
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  session.loadMap(3);
  drain(session);
  session.loadMap(28);
  drain(session);
  assert.equal(session.game.zones.length, 10, 're-entry after the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(session).hit, { kind: 'zone', index: 9, eventId: 9 });

  continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.zones.length, 10, 'Continue after the pick-up keeps the appended zone once');
  assert.deepEqual(drawerContact(continued).hit, { kind: 'zone', index: 9, eventId: 9 });
});

test('Approved ROP1-B206 (S02-X08): packs 2-6 and a non-matching chunk keep the shipped zones', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 28);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    assert.equal(session.loadConditionChunk(map, bytes, 0).length, 12, `pack ${id} keeps the shipped entry nodes`);
  }
  const edited = Uint8Array.from(bytes);
  assert.equal(edited[5], 0xa4, 'shipped first branch switch 164');
  edited[5] = 0xa3;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 0);
  assert.equal(nodes.length, 12, 'a non-matching entry chunk is left untouched');
  assert.equal(nodes.at(-1).kind, 'cond');
  assert.equal(nodes.at(-1).code, 3);
  assert.equal(nodes.at(-1).operands[6], 13, 'the shipped last zone is intact');
  assert.deepEqual(nodes[0].branches.map(signature), ['c11[163,255,255] f0', 'f1']);
});
