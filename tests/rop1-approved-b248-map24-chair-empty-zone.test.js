/**
 * Approved ROP1-B248 (S02-01): Map 24 (4F corridor) event 5 (the heavy steel
 * chair, sprite 1, os/_SPR_ANI_65) — function 17 (the pick-up, queued by the
 * bare fallthrough of chunk 5) grants item 44 and puts the sprite into
 * motion 1 via EventMgr_setObjScript 0x385b4 -> AniObject_SetMotion 0x39a58
 * (stored in the NPC bank by setSwitchNpc 0x3baf8, restored on every load by
 * GameData_setNpcObjectIdx 0x3c070 for maps <= 52). Motion 1's stored bytes
 * (01 01 fe fe) become the degenerate box (1,1,-1,-1) after
 * SS_LoadSpriteDataColl 0x5d604 adds +1 to the sizes (0x5d6ec/0x5d6fc), i.e.
 * world (141,192,-1,-1); checkCollision 0x2ff8c rejects only a zero size
 * (0x2ffa0..0x2ffa8), so the APK still selects event 5 at 126 cursor
 * positions (x 131..144, y 182..190; y >= 191 is the bottom room edge of
 * Cursor_CheckMapEdge 0x3089c, which Cursor_CheckObject 0x30510 honors at
 * 0x30548) and answers function 16 (text 49 "의자가 있던 자리는 텅 비어있다.")
 * whenever bit 117 is set or item 44 is held. The port rejects the negative
 * box (Approved ROP1-B17), so the line could never be shown.
 *
 * The port (pack 1 only) creates an event zone at the chair's former
 * motion-0 box (sprite (140,191) + offset (-27,-33), size (56,31), i.e.
 * (113,158,56,31)) whenever bit 117 is set or item 44 is held: at room entry
 * (chunk 0, guarded two-arm table in the Approved ROP1-B204 style) and in the
 * visit where event 5 runs F17 (chunk 5 branch 3). Event 5's table itself is
 * unchanged, so F16 answers exactly when bit 117 is set or item 44 is held.
 * Motion 0 keeps its shipped box, so the sprite wins until the pick-up, and
 * the negative box stays rejected everywhere (Approved ROP1-B17 intact).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { NativeCursorInput, checkNativeCursorContact } from '../src/game/player-actions.js';
import { nativeSequenceCollisionRect } from '../src/render/native-cursor.js';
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

const CHAIR_ZONE = { x: 113, y: 158, w: 56, h: 31, eventId: 5, enabled: true };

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

function chairContact(session, x = 137, y = 188) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function eventFiveZones(session) {
  return session.game.zones.filter((zone) => zone.eventId === 5);
}

// Function 16 opens with a camera move (opcode 2) that yields before the
// textbox; step until the dialogue is up and report its text id.
function dialogueTextAfterInspect(session, limit = 300) {
  for (let i = 0; i < limit && session.dialogue == null; i++) {
    if (!session.busy) break;
    if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  return session.dialogue?.textId ?? null;
}

function freshChairSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(24);
  drain(session);
  return session;
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B248 (S02-01): the emptied chair spot stays selectable and plays function 16', () => {
  const session = freshChairSession();
  assert.equal(eventFiveZones(session).length, 0, 'before the pick-up no event-5 zone exists');
  assert.deepEqual(chairContact(session, 140, 170).hit, { kind: 'sprite', index: 1, eventId: 5 },
    'before the pick-up the motion-0 sprite box wins');

  // Event 5 runs F17 (item 44, motion 1); the visit-time patch creates the zone.
  assert.equal(session.inspect(5), true);
  drain(session);
  assert.deepEqual(session.game.itemSlots, [44]);
  assert.equal(session.game.spriteMotions['1'], 1);
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'F17 creates the former-box zone in the same visit');
  assert.deepEqual(chairContact(session).hit, { kind: 'zone', index: 3, eventId: 5 });
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 (the chair is gone) is playing with item 44 held');
  drain(session);

  // Re-entry recreates the zone from item 44 and keeps the line selectable.
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.equal(session.game.spriteMotions['1'], 1, 'the emptied motion survives re-entry');
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'the entry chunk recreates the zone from item 44');
  let bandHits = 0;
  for (let x = 131; x <= 144; x++) {
    for (let y = 182; y <= 190; y++) {
      const hit = chairContact(session, x, y).hit;
      if (hit?.eventId === 5) {
        bandHits++;
        assert.equal(hit.kind, 'zone', `event 5 at (${x},${y}) is the zone, never the negative-box sprite`);
      }
    }
  }
  assert.equal(bandHits, 126, 'every APK band position selects event 5');
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 plays after re-entry');
  drain(session);
});

test('Approved ROP1-B248 (S02-01): bit 117 recreates the zone and the edge band still wins', () => {
  const session = freshChairSession();
  session.inspect(5);
  drain(session);
  // Function 24 consumes item 44 and sets bit 117; emulate its aftermath.
  session.game.itemSlots = [];
  setSwitchEvent(session.game, 117, 1);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  assert.deepEqual(eventFiveZones(session), [CHAIR_ZONE], 'bit 117 alone recreates exactly one zone');
  assert.deepEqual(chairContact(session).hit, { kind: 'zone', index: 3, eventId: 5 });
  assert.equal(session.inspect(5), true);
  assert.equal(dialogueTextAfterInspect(session), 49, 'function 16 plays from the bit-117 arm');
  drain(session);

  // The bottom room edge still claims y >= 191 (Cursor_CheckMapEdge 0x3089c).
  assert.equal(chairContact(session, 137, 193).edge, 2);
  assert.equal(chairContact(session, 200, 200).edge, 2);
});

test('Approved ROP1-B248 (S02-01): the negative box stays rejected and other hotspots keep their contact', () => {
  const def = new GameSession({ mapsJson, spritesJson }).nativeCursorSpriteDefs.get('os/_SPR_ANI_65');
  assert.deepEqual(nativeSequenceCollisionRect(def, 140, 191, 0), { x: 113, y: 158, w: 56, h: 31 },
    'the zone geometry is the motion-0 world box');
  assert.deepEqual(nativeSequenceCollisionRect(def, 140, 191, 1), { x: 141, y: 192, w: -1, h: -1 },
    'motion 1 keeps the degenerate box Approved ROP1-B17 rejects');

  const session = freshChairSession();
  session.inspect(5);
  drain(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  // Full-room scan: post-pick-up event 5 is zone-only (B17 rejects the sprite).
  for (let x = 4; x <= 250; x++) {
    for (let y = 4; y <= 196; y++) {
      const contact = chairContact(session, x, y);
      if (contact.edge !== 0) continue;
      if (contact.hit?.eventId === 5) assert.equal(contact.hit.kind, 'zone', `event 5 at (${x},${y}) is never the sprite`);
    }
  }
  assert.deepEqual(chairContact(session, 114, 46).hit, { kind: 'sprite', index: 2, eventId: 7 },
    'the lamp sprite keeps its contact');
  assert.deepEqual(chairContact(session, 78, 101).hit, { kind: 'zone', index: 0, eventId: 8 },
    'the shipped event-8 zone keeps its contact');
});

test('Approved ROP1-B248 (S02-01): packs 2-6 and non-matching chunks keep the shipped tables', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const chunkId of [0, 5]) {
      const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
      const shipped = session.loadConditionChunk(map, Uint8Array.from(Buffer.from(chunk.hex, 'hex')), chunkId);
      if (chunkId === 0) {
        assert.equal(shipped.length, 6, `pack ${id} keeps the shipped entry nodes`);
      } else {
        assert.deepEqual(shipped[0].branches.map(signature), [
          'c6[1] f8', 'c11[117,255,255] f16', 'c8[44] f16', 'f17',
        ], `pack ${id} keeps the shipped event-5 table`);
      }
    }
  }

  const chunk5 = map.conditions.chunks.find((entry) => entry.id === 5);
  const edited = Uint8Array.from(Buffer.from(chunk5.hex, 'hex'));
  edited[edited.length - 1] = 0x10;
  const session = new GameSession({ mapsJson, spritesJson });
  assert.deepEqual(session.loadConditionChunk(map, edited, 5)[0].branches.map(signature), [
    'c6[1] f8', 'c11[117,255,255] f16', 'c8[44] f16', 'f16',
  ], 'a non-matching event-5 chunk is left untouched');
});
