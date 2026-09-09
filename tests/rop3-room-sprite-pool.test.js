/** RoP3 sprite-resource pool — Objects_loadObject @0x84334 /
 *  Objects_setMotion @0x83694 / Objects_drawObject @0x83abc.
 *
 *  Native model: the map's `spriteResources` list becomes a table of
 *  0x48-byte slots (id at slot+0, kind-3 frame byte at slot+0x44). A kind-3
 *  placement DRAWS the slot whose id matches the placement's resource id
 *  (value scan @0x83ce8-@0x83d34) and advances that slot's cell
 *  (@0x83d94/@0x83dd0). Objects_setMotion, however, clears the slot numbered
 *  by the PLACEMENT ordinal stored at descriptor+8 (@0x836f8, count check
 *  @0x836fc-@0x83704, clear @0x8375c-@0x83764) — the original's pool-index
 *  confusion. The port reproduces it (ORIGINAL-BUG P3-S03-01).
 *
 *  Shipped room 9 (`mf/FILE_M_09`): spriteResources [56..68,70], placement 1 is
 *  resource 68 (NO_68) in pool slot 12. Re-issuing its one-shot action 1
 *  (maxFrame 49) must leave the drawn cell at 49 and clear slot 1 (resource
 *  57) instead.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { planRoomSprites3 } from '../src/render/rop3/room.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));

function pack() {
  const maps = readJson('maps.json').maps;
  const sprites = readJson('sprites.json');
  const manifest = readJson('manifest.json');
  const defs = new Map((sprites.sprites || [])
    .filter((s) => s.kind === 'definition')
    .map((s) => [s.name, Uint8Array.from(Buffer.from(s.payloadHex, 'hex'))]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const containerChildren = (name) => (records.get(name)?.imageIds ?? []).map((id) => {
    const img = images.get(id);
    return img ? { width: img.width, height: img.height, id } : null;
  }).filter(Boolean);
  return { maps, defs, containerChildren };
}

function roomSession(mapId, roomId = mapId) {
  const { maps } = pack();
  const room = {
    ...maps[mapId], id: mapId, roomId,
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [room], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(mapId);
  return { session, room };
}

/** The live painter's planner call (boot.js planRoomObjects) minus the canvas. */
function planner({ session, room }, { defs, containerChildren }, motionStates) {
  return (advance, only) => planRoomSprites3(room, {
    parseDefinition: (name) => defs.get(name) ?? null,
    containerChildren,
    motionStates,
    advance,
    frameCount: 0,
    objectMotion: (kind, i) => session.game.objMotion?.[`${kind}:${i}`] ?? null,
    objectShown: (kind, i) => session.game.objShow?.[`${kind}:${i}`] !== false,
    advanceOnly: new Set(only),
    sharedSpriteCell: true,
    spritePool: session.game.spritePool,
  });
}

test('[P3-S03-01] setMotion clears the sprite pool slot numbered by the PLACEMENT, not the drawn resource slot', () => {
  const { session, room } = roomSession(9);
  const p = pack();
  assert.deepEqual(session.game.spritePool.ids, [56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 70],
    'Objects_loadObject @0x84794: one 0x48 slot per spriteResources entry, in list order');
  assert.equal(room.sprites[1].resourceId, 68, 'placement 1 is NO_68');
  assert.equal(session.game.spritePool.ids.indexOf(68), 12, 'NO_68 sits in pool slot 12');

  const motionStates = new Map();
  const plan = planner({ session, room }, p, motionStates);

  // SCR_M_17 f2: the entry action 1 with hold 0 plays once to maxFrame 49.
  session._objSetMotion3(3, 1, 1, 0);
  let drawn = null;
  for (let frame = 0; frame < 60; frame += 1) {
    drawn = (plan(true, ['3:1']).find((x) => x.key === 'sp:1:68') ?? {}).drawnCell ?? null;
  }
  assert.equal(drawn, 49, 'Objects_drawObject steps +0x44 to maxFrame 49, then freezes (hold 0 -> 0xFF)');
  assert.equal(session.game.spritePool.cells[12], 49, 'the kind-3 frame lives on the drawn resource slot');
  assert.equal(motionStates.get('sp:1:68').hold, 0xff, 'the play-once hold froze');

  // Put a distinguishable value in the slot the PLACEMENT index names
  // (slot 1 = resource 57, drawn by placement 4).
  session.game.spritePool.cells[1] = 7;

  // Re-issue the same action 1 hold 0 (the shipped repeat of `27 03 01 01 00`).
  session._objSetMotion3(3, 1, 1, 0);
  const after = plan(true, ['3:1']).find((x) => x.key === 'sp:1:68');
  assert.equal(after.drawnCell, 49,
    'Objects_setMotion @0x8375c clears pool[placement 1] (resource 57), so NO_68 keeps its frozen cell 49');
  assert.equal(session.game.spritePool.cells[1], 0,
    'the cleared slot is the one numbered by the placement index (@0x836f8 ldrsb [desc+8])');
  assert.equal(session.game.spritePool.cells[12], 49,
    'the drawn resource slot (68) is NOT the target of the reset');

  // Frame 2 after the refresh: still frozen at 49 (base restart would be 1).
  const again = plan(true, ['3:1']).find((x) => x.key === 'sp:1:68');
  assert.equal(again.drawnCell, 49, 'the frozen frame stays 49 on later frames');
});

test('[P3-S03-07] the loader resets land before the first draw, so two placements of one resource draw consecutive cells', () => {
  // Room 101 (`mf/FILE_M_101`, the scene's room byte): spriteResources
  // [9,10,11,12,13]; placements 5 and 3 both use resource 12 (NO_242). The
  // native loader (GameData_setNorObjectIdx @0x4ec90 -> Objects_setMotion(3,i,
  // action,1) @0x4ecf8) clears every pool slot before Map_drawMap, so the
  // first drawn frame paints cells 0 and 1 (Objects_drawObject increments the
  // shared slot per drawn placement, @0x83d94/@0x83dd0), then 2 and 3.
  const { session, room } = roomSession(29, 101);
  assert.equal(room.sprites[3].resourceId, 12, 'placement 3 uses resource 12');
  assert.equal(room.sprites[5].resourceId, 12, 'placement 5 uses resource 12');

  const motionStates = new Map();
  const plan = planner({ session, room }, pack(), motionStates);
  const drawOrder = ['3:3', '3:5'];
  const drawn = plan(true, drawOrder)
    .filter((p) => p.key === 'sp:3:12' || p.key === 'sp:5:12')
    .map((p) => [p.key, p.drawnCell]);
  assert.deepEqual(drawn, [['sp:5:12', 0], ['sp:3:12', 1]],
    'first frame: Y-sorted placement 5 (y 78) draws cell 0, placement 3 (y 179) draws cell 1');
  const second = plan(true, drawOrder)
    .filter((p) => p.key === 'sp:3:12' || p.key === 'sp:5:12')
    .map((p) => p.drawnCell);
  assert.deepEqual(second, [2, 3], 'next frame continues 2 and 3 (no per-placement cell zeroing)');
  assert.deepEqual(session.game.spritePool.ids, [9, 10, 11, 12, 13], 'the pool is the map spriteResources list');
  assert.equal(session.game.spritePool.cells[3], 4, 'the shared pool slot advanced by both draws');
});
