/**
 * Approved ROP1-B247 (S03-01): Map 7 function 22 offset 39 opcode 33 kind-4
 * show (door 0) addresses animated sprite 0 (kind 5).
 *
 * Native evidence in libroomofprey1.arm32 (EventMgr_setObjScript 0x384ac,
 * opcode 33 arm at 0x384d8..0x3850c reads 3 bytes kind/index/visible and
 * tail-branches at 0x3850c to Objects_setShow 0x5a5d4; kind-4 arm at
 * 0x5a664..0x5a674 writes strb r2,[r1,#0x10] into _cEvtObj door slots while
 * kind-5 arm at 0x5a67c..0x5a68c writes _cAniObj sprite slots): the shipped
 * Map 7 function 22 holds 21 04 00 01 at offset 39 (33(4,0,1)) followed by
 * delay 5 and 30(0,1), and no Map 7 opcode 32 names door 0. The APK stores 1
 * into door 0's state byte (already 1); the port applies that one show to
 * animated sprite 0 (kind 5), leaving door 0 and every pixel unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { insertItem } from '../src/game/state.js';
import { useItemOn, resolveSceneLayout } from '../src/game/player-actions.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function drain(session, limit = 200000) {
  for (let i = 0; i < limit; i++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting') return;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else { session.tick(); session.didRender(); }
  }
  throw new Error(`session did not settle: wait=${session.snapshot().wait}`);
}

function runEntryChunk(mapId, funcId, funcHex, gamePack = ROP1_PACK) {
  const customMap = {
    id: mapId,
    imageId: mapId,
    doors: [{ x: 10, y: 10, w: 20, h: 20, eventId: 3, imageIndex: 0, state: 1 }],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: Buffer.from([funcId]).toString('hex') }] },
    functions: {
      chunks: Array.from({ length: funcId + 1 }, (_, i) => ({
        id: i,
        hex: i === funcId ? funcHex : '',
      })),
    },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [customMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { [mapId]: { w: 240, h: 206 } },
    gamePack,
  });
  s.loadMap(mapId);
  drain(s);
  return s.snapshot();
}

test('Approved ROP1-B247 (S03-01): Map 7 F22@39 show applies to sprite 0, door 0 and scene unchanged', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 7);
  const chunk = map.functions.chunks.find((entry) => entry.id === 22);
  const shipped = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'));
  const target = shipped.find((ins) => ins.offset === 39);
  assert.equal(target.opcode, 33);
  assert.deepEqual(Array.from(target.operands), [4, 0, 1]);

  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: { 7: { w: 350, h: 206 } } });
  session.loadMap(7);
  drain(session);
  const live = session.mapsById.get(7);
  const before = session.snapshot();
  assert.equal(before.doors[0].state, 1);
  assert.equal(resolveSceneLayout(live, before).sprites[0].visible, true);

  insertItem(session.game, 12);
  const used = useItemOn(session, 0, 10);
  assert.equal(used.dispatched, true);
  drain(session);
  const after = session.snapshot();
  assert.equal(after.objShow['5:0'], true, 'Map 7 F22@39 shows animated sprite 0');
  assert.equal('4:0' in after.objShow, false, 'door 0 show flag is not written');
  assert.equal(after.doors[0].state, 1, 'door 0 state unchanged');
  assert.equal(resolveSceneLayout(live, after).sprites[0].visible, true, 'sprite 0 stays visible');
  assert.equal(resolveSceneLayout(live, after).sprites[0].x, 223);
  assert.equal(resolveSceneLayout(live, after).sprites[0].y, 169);
  assert.ok(session.effects.some((e) => e.type === 'objectShow' && e.mapId === 7 && e.kind === 5 && e.index === 0 && e.visible === true));
});

test('Approved ROP1-B247 (S03-01): non-matching Pack-1 sites and Packs 2-6 keep native kind 4', () => {
  const pad39 = '28'.repeat(39);
  const at39show = runEntryChunk(7, 22, `${pad39}21040001`);
  assert.equal(at39show.objShow['5:0'], true, 'pack-1 Map 7 F22@39 maps to kind 5');
  assert.equal('4:0' in at39show.objShow, false);

  const hideAt39 = runEntryChunk(7, 22, `${pad39}21040000`);
  assert.equal(hideAt39.objShow['4:0'], false, 'visible 0 at the same offset keeps kind 4');
  assert.equal(hideAt39.objShow['5:0'], undefined);

  const wrongChunk = runEntryChunk(7, 23, '21040001');
  assert.equal(wrongChunk.objShow['4:0'], true, 'wrong chunk keeps kind 4');
  assert.equal(wrongChunk.objShow['5:0'], undefined);

  const wrongMap = runEntryChunk(8, 22, `${pad39}21040001`);
  assert.equal(wrongMap.objShow['4:0'], true, 'wrong map keeps kind 4');
  assert.equal(wrongMap.objShow['5:0'], undefined);

  for (const id of [2, 3, 4, 5, 6]) {
    const pack = { ...ROP1_PACK, id };
    const snap = runEntryChunk(7, 22, `${pad39}21040001`, pack);
    assert.equal(snap.objShow['4:0'], true, `pack ${id} Map 7 F22@39 keeps kind 4`);
    assert.equal(snap.objShow['5:0'], undefined, `pack ${id} never touches sprite 0`);
  }
});

test('Approved ROP1-B247 (S03-01): the eight ROP1-B141 hides still map to kind 5', () => {
  const map4f0 = runEntryChunk(4, 0, '21040500');
  assert.equal(map4f0.objShow['5:5'], false, 'Map 4 F0@0 hides sprite 5');
  assert.equal(map4f0.objShow['4:5'], undefined);

  const map14f0 = runEntryChunk(14, 0, '21040000');
  assert.equal(map14f0.objShow['5:0'], false, 'Map 14 F0@0 hides sprite 0');
  assert.equal(map14f0.objShow['4:0'], undefined);
});
