/** Byte-to-resource reader sweep: index-vs-absolute inventory pins.
 *
 *  Owns ONLY this file + tests/fixtures/resource-readers/. Reads (never
 *  writes): public/assets maps.json files, frozen routes under
 *  tests/fixtures/rop2|3-routes/, and the shapes fixture. No browser, no
 *  sweep, no src/ edits. Never opens/views an image: evidence is ids, byte
 *  offsets, indices, hashes and counts only.
 *
  *  THE DEFECT THAT PROMPTED THIS (fixed in both packs; counts stay as history):
  *  src/render/rop2/room.js overlayResourceNames READ the room-object
  *  placement byte as a POOL INDEX (imageResources[object.resourceIndex]);
  *  pack 3 had no overlay call site at all until src/render/rop3/room.js
  *  wired overlayNamesForPlacement3.
 *  Native is ABSOLUTE (verified in-disasm this job):
 *    pool store `sub r4,ip,#1` @0x6dc7c + `strh r4,[sb,ip]` @0x6dcb8,
 *    desc store `sub r2,r2,#1` @0x6de30 + `strh r2,[r5,#4]` @0x6de34,
 *    draw-path VALUE SCAN `ldrsh r3,[r7]` @0x6d8cc / `cmp r3,lr` @0x6d8d4
 *    stepping 0x48 @0x6d8e8-0x6d90c (a scan never indexes).
 *  Pack 3 native mirrors it (`sub r4,ip,#1` @0x843fc + `strh` @0x84438,
 *  pool `sub r2,r2,#1` @0x845b0; scan @0x83bb4-0x83bb8 per committed code).
 *  The committed absolute readers are overlayNamesForPlacement (p2) and
 *  overlayNamesForPlacement3 (p3). Full inventory + verdicts:
 *  .analysis/readers/index-vs-absolute.md.
 *
  *  This test is ALL GREEN by design: the divergences are pinned as COUNTS
  *  (the defect is loud in the assertions, not in a red test). The sibling
  *  tests/rop23-overlays.test.js holds the wired 58/58 + 36/36 pins (its
  *  index-model history stays as history).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { overlayNamesForPlacement, spritePair as spritePair2 } from '../src/resources/rop2/sprites.js';
import {
  overlayNamesForPlacement3, spritePair, bgiRecordName, particleTriple,
} from '../src/resources/rop3/sprites.js';
import { spriteResourceNames, overlayResourceNames } from '../src/render/rop2/room.js';
import { backgroundName as backgroundName1, spriteName as spriteName1 } from '../src/resources/maps.js';
import { backgroundName as backgroundName2 } from '../src/game/rop2/scenario.js';
import { backgroundName as backgroundName3 } from '../src/game/rop3/scenario.js';
import { colAniAssets, ncolAniAssets } from '../src/game/rop4/mapfile4.js';
import { sceneBgAsset, ROP4_SCENE_BG_BASE } from '../src/render/rop4/scene.js';
import { ROP4_BGM_ASSET_BASE, ROP4_SFX_ASSET_BASE } from '../src/resources/rop4/audio.js';
import { roomBackRecord } from '../src/game/rop2/minigames/contract.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const SHAPES = readJson(path.join(ROOT, 'tests', 'fixtures', 'resource-readers', 'shapes.json'));

/** Native (absolute) model: byte must be PRESENT in pool; id = byte - 1. */
const nativeAO = (byte, pool) => {
  if (!Number.isInteger(byte) || byte <= 0) return null;
  if (!pool.includes(byte)) return null;
  return byte - 1;
};
/** Filed index model: byte is a pool INDEX; id = pool[byte] - 1. */
const indexAO = (byte, pool) => {
  if (!Number.isInteger(byte) || byte < 0 || byte >= pool.length) return null;
  const id = pool[byte];
  return id === 0 ? null : id - 1;
};

function roomRows(mapsJson) {
  const out = [];
  for (const room of mapsJson.maps) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) {
        out.push({ room: room.id, grp, offset: o.offset, byte: o.resourceIndex, pool: room.imageResources });
      }
    }
  }
  return out;
}

function routeVisitedRooms(pack, mapsJson) {
  const key = pack === 2 ? 'scene' : 'room';
  const byRoom = new Map(mapsJson.maps.map((m) => [m.id, m]));
  const sceneRoom = new Map(mapsJson.scenes.map((s) => [s.id, s.header[key]]));
  const visited = new Set();
  const dir = path.join(ROOT, 'tests', 'fixtures', `rop${pack}-routes`);
  for (const f of fs.readdirSync(dir).filter((x) => /^ending-\d+\.json$/.test(x))) {
    for (const st of readJson(path.join(dir, f)).steps || []) {
      const m = st?.bank?.mapId ?? st?.beforeMap ?? null;
      if (Number.isInteger(m)) visited.add(m);
    }
  }
  return [...new Set([...visited].map((s) => sceneRoom.get(s)).filter((r) => r !== undefined))]
    .sort((a, b) => a - b).map((r) => byRoom.get(r));
}

/* ---------- 0. the three shapes, unit-level ---------- */
test('readers shapes: agree / null-diverge / wrong-asset reproduce from fixture', () => {
  assert.equal(SHAPES.shapes.length, 3);
  for (const s of SHAPES.shapes) {
    assert.equal(nativeAO(s.byte, s.pool), s.nativeAO, `${s.name}: native`);
    assert.equal(indexAO(s.byte, s.pool), s.indexAO, `${s.name}: index`);
  }
  // Committed absolute readers agree with the native model on all 3 shapes.
  assert.equal(overlayNamesForPlacement(1, [0, 1]).definition, 'sao/SPR_AO_00');
  assert.equal(overlayNamesForPlacement(44, [0, 1, 44, 45]).definition, 'sao/SPR_AO_43');
  assert.equal(overlayNamesForPlacement3(2, [0, 2, 3]).definition, 'sao/SPR_AO_01');
});

/* ---------- 1. pack 2 overlay: native 58/58, and the port now AGREES ---------- */
test('readers p2 overlay: port follows the native absolute byte on all 58 rows', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets2', 'maps.json'));
  assert.equal(mapsJson.maps.length, 47);
  const rows = roomRows(mapsJson);
  assert.equal(rows.length, 58, 'p2 object placement rows');
  let agree = 0; let nulled = 0; let wrong = 0; let nativeOk = 0; let indexOk = 0;
  for (const r of rows) {
    const n = nativeAO(r.byte, r.pool);
    const i = indexAO(r.byte, r.pool);
    if (overlayNamesForPlacement(r.byte, r.pool)) nativeOk += 1;
    assert.equal(n === null, false, `p2 room ${r.room}: native resolves every row`);
    if (i === null) { nulled += 1; } else { indexOk += 1; }
    if (n === i) agree += 1;
    else if (i !== null) wrong += 1;
    // The render path now follows the NATIVE absolute-byte reading. This used to
    // assert `portAO === i` (the index model) and was pinned-not-endorsed; the
    // fix landed, so it asserts the native instead. If it ever equals `i` again
    // on a diverging row, the pool is being subscripted once more.
    const port = overlayResourceNames({ resourceIndex: r.byte }, r.pool);
    const portAO = port ? Number(port.definition.slice(-2)) : null;
    assert.equal(portAO, n, `p2 room ${r.room}@${r.offset}: port == native absolute`);
  }
  assert.equal(nativeOk, 58, 'p2 native resolves 58/58');
  assert.equal(indexOk, 7, 'p2 index resolves 7/58');
  assert.equal(agree, 7, 'p2 coincidence 7/58');
  assert.equal(nulled, 51, 'p2 null-divergences 51');
  assert.equal(wrong, 0, 'p2 wrong-asset divergences 0');
});

/* ---------- 2. pack 3 overlay: native 36/36, index 2/36, 35 diverge (34 null + 1 wrong) ---------- */
test('readers p3 overlay: 1 agree / 35 diverge (34 null + 1 wrong-asset)', () => {
  const mapsJson = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  assert.equal(mapsJson.maps.length, 50);
  const rows = roomRows(mapsJson);
  assert.equal(rows.length, 36, 'p3 object placement rows');
  let agree = 0; let nulled = 0; let wrong = 0; let nativeOk = 0; let indexOk = 0;
  const wrongRows = [];
  for (const r of rows) {
    const n = nativeAO(r.byte, r.pool);
    const i = indexAO(r.byte, r.pool);
    if (overlayNamesForPlacement3(r.byte, r.pool)) nativeOk += 1;
    assert.equal(n === null, false, `p3 room ${r.room}: native resolves every row`);
    if (i === null) nulled += 1; else indexOk += 1;
    if (n === i) agree += 1;
    else if (i !== null) { wrong += 1; wrongRows.push(r); }
  }
  assert.equal(nativeOk, 36, 'p3 native resolves 36/36');
  assert.equal(indexOk, 2, 'p3 index resolves 2/36');
  assert.equal(agree, 1, 'p3 coincidence 1/36 (room 0 byte 1 pool [0,1])');
  assert.equal(nulled, 34, 'p3 null-divergences 34');
  assert.equal(wrong, 1, 'p3 wrong-asset divergences 1');
  assert.deepEqual(
    wrongRows.map((r) => [r.room, r.grp, r.offset, r.byte, r.pool, indexAO(r.byte, r.pool), nativeAO(r.byte, r.pool)]),
    [[1, 'top', 30, 2, [0, 2, 3], 2, 1]],
    'p3 sole wrong-asset row: room 1 top@30 paints AO_02 for native AO_01 (room 1 unvisited)',
  );
});

/* ---------- 3. doors carry no art anywhere: 69/69, 61/61, 69/69 byte 0 ---------- */
test('readers doors: all three packs 100% byte 0 (both readings coincide, no art)', () => {
  const specs = [[1, 'public/assets/maps.json', 71, 69], [2, 'public/assets2/maps.json', 47, 61], [3, 'public/assets3/maps.json', 50, 69]];
  for (const [pack, rel, mapCount, doorCount] of specs) {
    const j = readJson(path.join(ROOT, rel));
    assert.equal(j.maps.length, mapCount, `p${pack} map census`);
    const doors = j.maps.flatMap((m) => m.doors);
    assert.equal(doors.length, doorCount, `p${pack} door census`);
    assert.equal(doors.filter((d) => d.resourceIndex === 0).length, doorCount, `p${pack} doors all byte 0`);
  }
  // Pack 1 has no object placements at all in mf (0 rows: nothing to index or scan).
  const p1 = readJson(path.join(ROOT, 'public/assets/maps.json'));
  assert.equal(p1.maps.flatMap((m) => [...m.objects.default, ...m.objects.top, ...m.objects.bottom]).length, 0,
    'p1 object rows 0');
});

/* ---------- 4. frozen-route impact of the filed defect ---------- */
test('readers visited impact: p2 21 rooms/39 nulled of 46, p3 11 rooms/18 nulled of 18', () => {
  // [SB-17 A-01] p3 was 12 rooms / 19 of 19 before ending 11 was re-frozen
  // UNREACHED (scene 60 F0 hides its zone): room 6 (1 placement) left the union.
  const specs = [[2, 'public/assets2/maps.json', 21, 39, 46], [3, 'public/assets3/maps.json', 11, 18, 18]];
  for (const [pack, rel, roomsN, nulledN, totalN] of specs) {
    const mapsJson = readJson(path.join(ROOT, rel));
    const rooms = routeVisitedRooms(pack, mapsJson);
    let total = 0; let nulled = 0; const affected = new Set();
    for (const room of rooms) {
      for (const grp of ['default', 'top', 'bottom']) {
        for (const o of room.objects[grp]) {
          total += 1;
          if (nativeAO(o.resourceIndex, room.imageResources) !== null
            && indexAO(o.resourceIndex, room.imageResources) === null) {
            nulled += 1;
            affected.add(room.id);
          }
        }
      }
    }
    assert.equal(total, totalN, `p${pack} visited placements`);
    assert.equal(nulled, nulledN, `p${pack} visited placements nulled by the index reading`);
    assert.equal(affected.size, roomsN, `p${pack} visited rooms drawing no overlay`);
  }
  assert.deepEqual(
    routeVisitedRooms(2, readJson(path.join(ROOT, 'public/assets2/maps.json'))).flatMap((r) =>
      (nativeAO(0, []) === null ? [] : [r.id])),
    [],
    'sanity: byte 0 is none under both readings',
  );
});

/* ---------- 5. absolute readers: direct ids, no pool, no index shape ---------- */
test('readers absolute: sprite/bg/minigame/pack4/audio ids are direct, never pool indexes', () => {
  // Placed sprites: id -> paired names, direct (p2 + p3 incl. +230 second set).
  assert.deepEqual(spriteResourceNames(6), { definition: 'sno/SPR_NO_06', container: 'ino/IMG_NO_06' });
  assert.deepEqual(spritePair2(6), { image: 'ino/IMG_NO_06', definition: 'sno/SPR_NO_06' });
  assert.deepEqual(spritePair(6), { image: 'ino/MGR_NO_06', definition: 'sno/SPR_NO_06' });
  assert.deepEqual(spritePair(6, { secondSet: true }),
    { image: 'ino/MGR_NO_236', definition: 'sno/SPR_NO_236' });
  // Backgrounds: room imageId -> record name, direct (all three packs).
  assert.equal(backgroundName1({ imageId: 5 }), 'mt/_IMG_M_05');
  assert.equal(backgroundName2(5), 'mt/IMG_M_05');
  assert.equal(backgroundName3(5), 'mt/IMG_M_05');
  assert.equal(spriteName1(7), 'os/_SPR_ANI_07');
  // Pack 3 banks: bgi + particle trio, direct ids.
  assert.equal(bgiRecordName(1), 'bgi/IMG_BGI_01');
  assert.deepEqual(particleTriple(2),
    { definition: 'po/SPR_PO_02', container: 'po/MGR_PO_02', config: 'po/PAR_PO_02' });
  // Pack 2 minigame backdrop: ctx id -> record, direct.
  assert.equal(roomBackRecord(19), 'mt/IMG_M_19');
  // Pack 4: bg = 0x1E4 + s8; sprites = family base + id; audio = id + base.
  assert.equal(ROP4_SCENE_BG_BASE, 0x1e4);
  assert.equal(sceneBgAsset(0), `df${0x1e4}_0`);
  assert.deepEqual(colAniAssets(3), { def: 'df941_0', img: 'df617_0' });
  assert.deepEqual(ncolAniAssets(3), { def: 'df1364_0', img: 'df1265_0' });
  assert.equal(ROP4_BGM_ASSET_BASE, 0x63c);
  assert.equal(ROP4_SFX_ASSET_BASE, 0x652);
});
