/** RoP2/RoP3 overlay placement contract: absolute byte vs pool index.
 *
 *  Owns ONLY this file + tests/fixtures/rop23-overlays/. Reads (never writes):
 *  public/assets2|3/maps.json, public/assets3/manifest.json,
 *  tests/fixtures/packs23-rooms/rooms.json (visited sets),
 *  src/resources/rop2|sprites.js (native contract), src/render/rop2/room.js
 *  and src/render/rop3/room.js (port readings under test). No browser, no
 *  sweep, no restaging. Never opens/views an image: evidence is ids, byte
 *  offsets, indices, hashes and counts only.
 *
 *  SETTLED CONTRACT (see .analysis/packs23/overlays.md for the address-per-step
 *  trace): an overlay placement byte is an ABSOLUTE overlay id that must be
 *  PRESENT in the room's imageResources pool (byte 0 = none). Native proof:
 *  pool slots store poolByte-1 (p2 @0x6dc7c/@0x6dcb8, p3 @0x843fc/@0x84438),
 *  placement descs store byte-1 (p2 @0x6de30/@0x6de34, p3 @0x845b0/@0x845b4),
 *  and the draw path matches by LINEAR VALUE SCAN (p2 @0x6d8cc-0x6d8f0, p3
 *  @0x83b68-0x83b90) — a scan is the signature of id matching, never indexing.
 *  Pack 4 natively matches (GetObjectSprietResS @0xbba2c, stride 0x4C scan) and
 *  its port never indexes (host-fed boolean), so the defect is p2/p3-only.
 *
 *  PORT HISTORY: src/render/rop2/room.js:31-36 overlayResourceNames read the
 *  placement as a POOL INDEX (imageResources[object.resourceIndex]); the fix
 *  landed (absolute byte + presence check) and pack 2 resolves 58/58. Pack 3
 *  had no painter file at all — overlayNamesForPlacement3 was prescriptive
 *  only — and src/render/rop3/room.js now wires it (overlayResourceNames3 is
 *  its first src/ caller; planRoomSprites3 is the pack-2-shaped planner seam).
 *  The `portIndexNamesP3` helper below is kept as the HISTORICAL index model
 *  so the old numbers stay pinned as history, not behaviour.
 *
 *  BRIEF CORRECTION: the job brief transposed agree/disagree ("disagree on 7 of
 *  58 / 2 of 36", "coincide for 51"). Truth pinned here: p2 index resolves
 *  7/58 (all agree) and 51 fail closed where native draws; p3 index resolves
 *  2/36 (1 agrees, 1 WRONG ART) and 34 fail closed. "The nine" below names
 *  every row where the index reading draws anything.
 *
 *  ALL GREEN: the former RED-BY-DESIGN tests turned green under the two fixes
 *  with no other change, and the pack-3 tripwire was rewritten forward (a move
 *  back toward 2/34 or toward the 35-of-36 gap means the pool got subscripted
 *  again or the call site was cut).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { overlayNamesForPlacement } from '../src/resources/rop2/sprites.js';
import { overlayNamesForPlacement3 } from '../src/resources/rop3/sprites.js';
import { overlayResourceNames } from '../src/render/rop2/room.js';
import {
  overlayResourceNames3, planRoomSprites3, overlaySkipReason,
} from '../src/render/rop3/room.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const FIX = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop23-overlays', 'overlays.json'));
const PINS = readJson(path.join(ROOT, 'tests', 'fixtures', 'packs23-rooms', 'rooms.json'));

const pad2 = (n) => String(n).padStart(2, '0');
const p3names = (art) => art == null ? null
  : { definition: `sao/SPR_AO_${pad2(art)}`, container: `iao/MGR_AO_${pad2(art)}` };
/** HISTORICAL index reading on p3 data (what pack 3 would have drawn had it
 *  copied pack 2's bug instead of having no call site at all). */
const portIndexNamesP3 = (obj, pool) => {
  const id = pool?.[obj.resourceIndex];
  if (!Number.isInteger(id) || id === 0) return null;
  return p3names(id - 1);
};

function placements(pack) {
  const maps = readJson(path.join(ROOT, 'public', pack === 'pack2' ? 'assets2' : 'assets3', 'maps.json'));
  const out = [];
  for (const room of maps.maps) {
    for (const grp of ['default', 'top', 'bottom']) {
      for (const o of room.objects[grp]) out.push({ room: room.id, grp, o, pool: room.imageResources });
    }
  }
  out.sort((a, b) => a.room - b.room || (a.o.offset - b.o.offset));
  return { maps, out };
}
const artOf = (names) => (names ? Number(names.definition.slice(-2)) : null);

/* ---------- green pins: native contract resolves everything ---------- */

test('rop23 overlays p2: native absolute-byte contract resolves 58/58', () => {
  const { maps, out } = placements('pack2');
  assert.equal(maps.format, 'roomofprey2-map-audit-v1');
  assert.equal(maps.maps.length, 47);
  const bad = [];
  for (const { room, grp, o, pool } of out) {
    if (!overlayNamesForPlacement(o.resourceIndex, pool)) bad.push(`room ${room}/${grp}@${o.offset} byte ${o.resourceIndex}`);
  }
  assert.equal(out.length, 58, 'p2 overlay corpus is 58 placements');
  assert.deepEqual(bad, [], 'p2 native resolves 58/58 (presence-checked absolute byte)');
});

test('rop23 overlays p3: native absolute-byte contract resolves 36/36', () => {
  const { maps, out } = placements('pack3');
  assert.equal(maps.format, 'roomofprey3-map-audit-v1');
  assert.equal(maps.maps.length, 50);
  const bad = [];
  for (const { room, grp, o, pool } of out) {
    if (!overlayNamesForPlacement3(o.resourceIndex, pool)) bad.push(`room ${room}/${grp}@${o.offset} byte ${o.resourceIndex}`);
  }
  assert.equal(out.length, 36, 'p3 overlay corpus is 36 placements');
  assert.deepEqual(bad, [], 'p3 native resolves 36/36');
});

test('rop23 overlays: pack 2 wired at 58/0; pack 3 wired at 36/0 (index history kept)', () => {
  const p2 = placements('pack2').out;
  let ok2 = 0;
  for (const { o, pool } of p2) if (overlayResourceNames(o, pool)) ok2 += 1;
  // Was 7 resolved / 51 nulled under the index reading. The absolute-byte fix
  // landed in room.js, so pack 2 now resolves EVERY row. A drop back toward 7
  // means the pool got subscripted again and 21 rooms stopped drawing.
  assert.deepEqual({ resolved: ok2, nulled: p2.length - ok2 }, { resolved: 58, nulled: 0 });
  const p3 = placements('pack3').out;
  let ok3 = 0;
  for (const { o, pool } of p3) if (overlayResourceNames3(o, pool)) ok3 += 1;
  // Pack 3 was NOT fixed by the pack-2 patch (it had no call site at all) and
  // is now wired by src/render/rop3/room.js: the port resolves EVERY row. A
  // drop back toward 2 means the call site was cut or the pool got
  // subscripted, and 11 visited pack-3 rooms silently stop drawing again.
  assert.deepEqual({ resolved: ok3, nulled: p3.length - ok3 }, { resolved: 36, nulled: 0 });
  let hist3 = 0;
  for (const { o, pool } of p3) if (portIndexNamesP3(o, pool)) hist3 += 1;
  assert.deepEqual({ resolved: hist3, nulled: p3.length - hist3 }, { resolved: 2, nulled: 34 },
    'historical: what the index reading resolved before the room.js wiring');
  assert.deepEqual(FIX.packs.pack2.tally,
    { total: 58, agree: 7, missing: 51, wrongArt: 0, visitedRoomsWithDivergence: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 18, 30, 32, 33, 34, 35, 37, 38, 39], visitedDivergentPlacements: 39 });
  assert.deepEqual(FIX.packs.pack3.tally,
    // [SB-17 A-01] ending-11 re-frozen UNREACHED: room 6 left the visited union
    // (its sole row, offset 21, was the 19th visited divergent placement).
    { total: 36, agree: 1, missing: 34, wrongArt: 1, visitedRoomsWithDivergence: [2, 3, 5, 7, 19, 20, 22, 26, 112, 117, 121], visitedDivergentPlacements: 18 });
});

test('rop23 overlays: the nine index-drawn rows pinned by name', () => {
  const nine = FIX.packs.pack2.rows.filter((r) => r.indexArt)
    .concat(FIX.packs.pack3.rows.filter((r) => r.indexArt))
    .map((r) => [r.room, r.group, r.offset, r.byte, r.indexArt.definition, r.nativeArt.definition, r.outcome, r.visited]);
  assert.deepEqual(nine, [
    [0, 'top', 23, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 28, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 33, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 38, 2, 'sao/SPR_AO_01', 'sao/SPR_AO_01', 'agree', true],
    [1, 'top', 22, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [2, 'top', 25, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [2, 'top', 30, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', true],
    [0, 'top', 21, 1, 'sao/SPR_AO_00', 'sao/SPR_AO_00', 'agree', false],
    // The single genuine wrong-art row: pool [0,2,3], index 2 -> id 3 (AO_02).
    [1, 'top', 30, 2, 'sao/SPR_AO_02', 'sao/SPR_AO_01', 'wrong-art', false],
  ]);
});

test('rop23 overlays: fixture matches a live recomputation (no rot)', () => {
  for (const pack of ['pack2', 'pack3']) {
    const { out } = placements(pack);
    const rows = FIX.packs[pack].rows;
    assert.equal(rows.length, out.length, `${pack} fixture row count`);
    const visited = new Set((pack === 'pack2' ? PINS.pack2 : PINS.pack3).visitedRooms);
    out.forEach(({ room, grp, o, pool }, i) => {
      const r = rows[i];
      assert.equal(r.room, room, `${pack} row ${i} room`);
      assert.equal(r.offset, o.offset, `${pack} row ${i} byte offset`);
      assert.equal(r.byte, o.resourceIndex, `${pack} row ${i} placement byte`);
      assert.deepEqual(r.pool, pool, `${pack} row ${i} pool`);
      assert.equal(r.visited, visited.has(room), `${pack} row ${i} visited`);
    });
  }
});

test('rop23 overlays: doors carry no pool art in either pack', () => {
  for (const [pack, dir, n] of [['pack2', 'assets2', 61], ['pack3', 'assets3', 69]]) {
    const maps = readJson(path.join(ROOT, 'public', dir, 'maps.json'));
    let bytes = 0;
    let count = 0;
    for (const room of maps.maps) for (const d of room.doors) {
      count += 1;
      if (d.resourceIndex !== 0) bytes += 1;
    }
    assert.equal(count, n, `${pack} door count`);
    assert.equal(bytes, 0, `${pack} doors all byte 0 (hit/event markers)`);
  }
});

/* ---------- wired behaviour: both ports draw native art on every placement ---------- */

test('rop23 overlays p2: port draws native art on all 58 placements (fixed)', () => {
  const { out } = placements('pack2');
  const diff = [];
  for (const { room, grp, o, pool } of out) {
    const port = overlayResourceNames(o, pool);
    const nat = overlayNamesForPlacement(o.resourceIndex, pool);
    if (artOf(port) !== artOf(nat)) {
      diff.push(`room ${room}/${grp}@${o.offset}: port=${port ? port.definition : 'null'} native=${nat.definition}`);
    }
  }
  assert.deepEqual(diff, [], 'p2 port-vs-native art diff (was 51 missing-art rows under the index reading)');
});

test('rop23 overlays p3: wired port draws native art on all 36 placements (gap closed)', () => {
  // Rewritten forward: pack 3 had no call site (overlayNamesForPlacement3 was
  // prescriptive only) and the index model gapped 35 of 36 (34 null + 1
  // wrong art). src/render/rop3/room.js wires the absolute reading, so the
  // port now matches native on every row. A move back toward a 35-long diff
  // means the call site was cut or the pool got subscripted again — 11
  // visited rooms (18 placements) would silently stop drawing.
  const { out } = placements('pack3');
  const diff = [];
  for (const { room, grp, o, pool } of out) {
    const port = overlayResourceNames3(o, pool);
    const nat = overlayNamesForPlacement3(o.resourceIndex, pool);
    if (artOf(port) !== artOf(nat)) {
      diff.push(`room ${room}/${grp}@${o.offset}: port=${port ? port.definition : 'null'} native=${nat.definition}`);
    }
  }
  assert.equal(out.length, 36);
  assert.deepEqual(diff, [], 'p3 port-vs-native art diff (was 34 missing + 1 wrong-art under the gap)');
  // The old gap shape stays pinned as index-model history, not behaviour.
  const hist = out.filter(({ o, pool }) => artOf(portIndexNamesP3(o, pool))
    !== artOf(overlayNamesForPlacement3(o.resourceIndex, pool)));
  assert.equal(hist.length, 35, 'historical index-model gap stays 35 of 36');
});

test('rop23 overlays p3 room 1/off30: wired port paints AO_01, not the index AO_02', () => {
  // The sharpest row in either pack: byte 2 into pool [0,2,3] resolves under
  // BOTH readings and they disagree. The index reading lands on pool[2]=3 ->
  // AO_02; the wired absolute byte is 2 -> AO_01. Every other diverging row
  // resolved to null under the index reading.
  const { out } = placements('pack3');
  const hit = out.find(({ room, o }) => room === 1 && o.offset === 30);
  assert.ok(hit, 'p3 room 1 top@off30 placement exists');
  assert.equal(hit.o.resourceIndex, 2, 'placement byte is 2');
  assert.deepEqual(hit.pool, [0, 2, 3], 'room pool is [0,2,3]');
  assert.equal(portIndexNamesP3(hit.o, hit.pool)?.definition, 'sao/SPR_AO_02',
    'historical index reading picks AO_02');
  assert.equal(overlayResourceNames3(hit.o, hit.pool).definition, 'sao/SPR_AO_01',
    'wired port paints AO_01');
  assert.equal(overlayResourceNames3(hit.o, hit.pool).container, 'iao/MGR_AO_01',
    'wired container is pack 3 MGR_AO, not pack 2 IMG_AO');
});

test('rop23 overlays p3: every wired overlay names staged art (fail-closed guard)', () => {
  // The pixel audit found 7 unstaged ino/MGR_NO_* records (each with a staged
  // +230 twin that the second-set selection draws, P3-C09) — sprite pairs, NOT overlays. If an
  // overlay ever needs an unstaged record, planRoomSprites3 draws nothing for
  // it and overlaySkipReason names it (`unstaged-<record>`); this test fails
  // LOUDLY naming the record instead of letting a blank slip through.
  const manifest = readJson(path.join(ROOT, 'public', 'assets3', 'manifest.json'));
  const staged = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  const { out } = placements('pack3');
  const unstaged = [];
  for (const { room, grp, o, pool } of out) {
    const names = overlayResourceNames3(o, pool);
    assert.ok(names, `room ${room}/${grp}@${o.offset}: wired port resolves (fail-closed null would be a gap)`);
    for (const name of [names.definition, names.container]) {
      if (!staged.has(name)) unstaged.push(`room ${room}/${grp}@${o.offset}: ${name}`);
    }
    assert.equal(overlaySkipReason(o, pool, { hasRecord: (n) => staged.has(n) }), null,
      `room ${room}/${grp}@${o.offset}: no skip reason on staged art`);
  }
  assert.deepEqual(unstaged, [], 'all 36 wired overlays name staged def+container records');
  // The guard itself is proven on the sharpest row: byte-0, absent-byte and
  // unstaged reasons are named, never silent.
  assert.equal(overlaySkipReason({ resourceIndex: 0 }, [0, 2, 3]), 'byte-0-none');
  assert.equal(overlaySkipReason({ resourceIndex: 9 }, [0, 2, 3]), 'byte-9-absent-from-pool');
  assert.equal(overlaySkipReason({ resourceIndex: 2 }, [0, 2, 3], { hasRecord: () => false }),
    'unstaged-sao/SPR_AO_01');
});

test('rop23 overlays p3: planRoomSprites3 emits the wired overlays in z-order', () => {
  // The call site lives in the planner (overlayResourceNames3), pack-2-shaped:
  // sprites (def list) before overlays (top list), each Y-sorted ascending.
  // Room 1 carries two top overlays (off25 byte 3 -> AO_02 y156, off30 byte 2
  // -> AO_01 y149); Map_drawMap walks the top list s16-Y ascending, so AO_01
  // (149) is drawn before AO_02 (156) — MOVE with reason (the old wire-order
  // pin matched the pre-fix unsorted planner; native z-order is by Y).
  // Minimal valid third-generation wire bytes: flags 0x00 (no collision,
  // empty table), 1 action, 1 dir, 1 cell, 0 parts — parses to exact EOF with
  // zero drawable parts, so the plans carry ids/order/names only, no pixels.
  const maps = readJson(path.join(ROOT, 'public', 'assets3', 'maps.json'));
  const room = maps.maps.find((m) => m.id === 1);
  const wire = () => Uint8Array.from([0x00, 0x01, 0x01, 0x01, 0x00]);
  const deps = {
    parseDefinition: (name) => (name.startsWith('sao/SPR_AO_') ? wire() : null),
    containerChildren: (name) => (name.startsWith('iao/MGR_AO_') ? [{ width: 10, height: 10 }] : []),
  };
  const plans = planRoomSprites3(room, deps);
  assert.deepEqual(plans.map((p) => p.definition), ['sao/SPR_AO_01', 'sao/SPR_AO_02'],
    'room 1 top overlays emitted Y-ascending through the wired call site');
  assert.deepEqual(plans.map((p) => p.container), ['iao/MGR_AO_01', 'iao/MGR_AO_02']);
  assert.ok(plans.every((p) => p.key.startsWith('ov:top:')), 'planner keys carry the overlay group');
  // Fail-closed: an unstaged definition or an empty container draws nothing,
  // never invented art.
  assert.deepEqual(planRoomSprites3(room, {
    parseDefinition: () => null, containerChildren: deps.containerChildren,
  }), [], 'unstaged definitions plan nothing');
  assert.deepEqual(planRoomSprites3(room, {
    parseDefinition: deps.parseDefinition, containerChildren: () => [],
  }), [], 'empty containers plan nothing');
});
