/** RoP1/RoP4 overlay verdict: neither pack HAS AO overlays (node only).
 *
 *  Owns ONLY this file + tests/fixtures/rop14-overlays/. Reads (never
 *  writes): public/assets/maps.json, public/assets4/maps.json,
 *  public/assets4/manifest.json, .analysis/native-audit/rodata-strings.json,
 *  .analysis/native-audit/guest-symbols.json,
 *  .analysis/rop4/native/libroomofprey4.arm32,
 *  .analysis/rop4/spec-sprites/disasm-objspr.txt,
 *  src/resources/maps.js + src/render/rop4/scene.js (imported read-only).
 *  No browser, no sweep, no restaging. Never opens/views an image:
 *  evidence is ids, addresses, words, hashes and counts only.
 *
 *  SETTLED VERDICT (see .analysis/packs14/overlays.md for the
 *  address-per-step trace): packs 2/3 were fixed because 51/58 and 34-35/36
 *  placements resolved to nothing (33 visited rooms blank). Packs 1 and 4
 *  cannot share that failure mode:
 *  - Pack 1: 0 object placements across all 71 rooms (measured from the
 *    VFS data, exact-EOF), and its binary has NO AO string family and NO
 *    overlay-pool loader symbols. Total 0 / resolved 0 / nulled 0.
 *  - Pack 4: no AO family either; its 1032 + 434 + 28 sprite placements
 *    resolve via numeric df{base+id}_0 assets, and the port passes imgIdx
 *    straight through with a host-fed draw boolean (never a pool
 *    subscript). AO tally 0/0/0.
 *  Both packs are CLOSED as "no overlays" — the pixel case is deferred as
 *  a diff in the notes (nothing to paint; src/headless freeze respected).
 *
 *  Pack-1 binary grounding: the pack-1 guest lib is not staged in
 *  .analysis, so the committed audit mirrors (rodata-strings.json,
 *  guest-symbols.json) are pinned here; a live recount of the APK guest
 *  image was done 2026-09-18 (5 AO tags x 0 hits; builders + loadObject
 *  entry words verified — see notes §1) and the pins below match it.
 *  Pack-4 grounding is fully live: every word is re-read from the staged
 *  binary in this file.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveMapAssets } from '../src/resources/maps.js';
import {
  isColAniDrawn,
  buildRoP4RoomDrawList,
  ROP4_COL_ANI_DEF_BASE,
  ROP4_COL_ANI_IMG_BASE,
  ROP4_NCOL_ANI_DEF_BASE,
  ROP4_NCOL_ANI_IMG_BASE,
  ROP4_PAR_SPR_BASE,
  ROP4_PAR_IMG_BASE,
  ROP4_PAR_RAW_BASE,
} from '../src/render/rop4/scene.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const FIX = readJson(path.join(ROOT, 'tests', 'fixtures', 'rop14-overlays', 'overlays.json'));

/* ================= pack 1: zero placements, no AO family ================= */

function pack1Maps() {
  return readJson(path.join(ROOT, 'public', 'assets', 'maps.json'));
}

test('rop14 overlays p1: 0 object placements across all 71 rooms (measured)', () => {
  const maps = pack1Maps();
  assert.equal(maps.format, 'roomofprey-map-audit-v1');
  assert.equal(maps.maps.length, 71);
  let total = 0;
  const pools = new Map();
  let doors = 0;
  let doorNonzero = 0;
  let sprites = 0;
  const sprIds = new Set();
  for (const room of maps.maps) {
    assert.equal(room.consumedBytes, room.byteLength, `room ${room.id}: exact-EOF parse`);
    for (const grp of ['default', 'top', 'bottom']) total += room.objects[grp].length;
    const key = JSON.stringify(room.imageResources);
    pools.set(key, (pools.get(key) ?? 0) + 1);
    for (const d of room.doors) {
      doors += 1;
      if (d.resourceIndex !== 0) doorNonzero += 1;
    }
    for (const s of room.sprites) {
      sprites += 1;
      sprIds.add(s.resourceId);
    }
  }
  assert.equal(total, 0, 'pack 1 overlay corpus is 0 placements');
  assert.deepEqual(Object.fromEntries(pools), { '[0]': 37, '[]': 34 });
  assert.equal(doors, 69);
  assert.equal(doorNonzero, 0, 'all 69 doors byte 0 (hit/event markers)');
  assert.equal(sprites, 161, 'placed sprites are a separate surface, not overlays');
  assert.equal(sprIds.size, 106);
  assert.deepEqual(FIX.pack1.objectPlacements, { default: 0, top: 0, bottom: 0 });
  assert.deepEqual(FIX.pack1.overlayTally, { total: 0, resolved: 0, nulled: 0 });
});

test('rop14 overlays p1: binary has no AO family (builders present instead)', () => {
  const rodata = readJson(path.join(ROOT, '.analysis', 'native-audit', 'rodata-strings.json'));
  const byAddr = new Map(rodata.map((r) => [r.address, r.value]));
  // Derived ANI pattern builders, byte-pinned — the sprite family pack 1 HAS.
  assert.equal(byAddr.get(0x6e440), 'o/_IMG_ANI_');
  assert.equal(byAddr.get(0x6e450), 'os/_SPR_ANI_');
  const ani = rodata.filter((r) => /SPR_ANI|IMG_ANI/.test(r.value)).length;
  assert.equal(ani, 223, 'ANI string census');
  for (const tag of ['SPR_AO', 'IMG_AO', 'MGR_AO', 'sao/', 'iao/']) {
    const hits = rodata.filter((r) => r.value.includes(tag));
    assert.deepEqual(hits, [], `no ${tag} string in the pack-1 image`);
  }
  assert.deepEqual(FIX.pack1.aoByteHits, {
    SPR_AO: 0, IMG_AO: 0, MGR_AO: 0, 'sao/': 0, 'iao/': 0,
  });
});

test('rop14 overlays p1: no overlay-pool loader symbols (loadObject only)', () => {
  const syms = readJson(path.join(ROOT, '.analysis', 'native-audit', 'guest-symbols.json'));
  const byName = new Map(syms.map((s) => [s.name, s.address]));
  assert.equal(byName.get('loadObject'), 0x512a8, 'pack-1 object loader present');
  for (const missing of ['Objects_loadObject', 'Objects_drawObject', 'GetObjectSprietResS', 'SP_loadSprite']) {
    assert.ok(!byName.has(missing), `no ${missing} in pack 1 (no value-scan reader)`);
  }
  assert.deepEqual(FIX.pack1.symbolsAbsent,
    ['Objects_loadObject', 'Objects_drawObject', 'GetObjectSprietResS', 'SP_loadSprite']);
});

test('rop14 overlays p1: port resolves no AO art (empty layers, art unproven)', () => {
  // With zero placements the index expression in resolveMapAssets is dead
  // code: every room yields three empty layers. Doors stay markers.
  const maps = pack1Maps();
  const catalog = new Set(['mt/_IMG_M_00', 'os/_SPR_ANI_00', 'o/_IMG_ANI_00']);
  for (const room of maps.maps) {
    const resolved = resolveMapAssets(room, catalog);
    assert.deepEqual(resolved.objects.default, []);
    assert.deepEqual(resolved.objects.top, []);
    assert.deepEqual(resolved.objects.bottom, []);
  }
  // The port's own doc owns the gap shape: positions exact, art unproven.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'resources', 'maps.js'), 'utf8');
  assert.ok(src.includes('artProven: false'), 'pack-1 port marks object art unproven');
  assert.ok(!src.includes('SPR_AO'), 'no pack-1 AO resolver exists to misread a pool');
  assert.equal(FIX.pack1.verdict, 'no-overlays-closed');
});

/* ============ pack 4: value scan live, port never indexes ============ */

const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const bytes4 = new Uint8Array(fs.readFileSync(BIN4));
const view4 = new DataView(bytes4.buffer, bytes4.byteOffset, bytes4.byteLength);
const w32 = (addr) => view4.getUint32(addr, true);
const countTag4 = (tag) => {
  const needle = Buffer.from(tag, 'ascii');
  const buf = Buffer.from(bytes4.buffer, bytes4.byteOffset, bytes4.byteLength);
  let n = 0;
  let from = 0;
  for (;;) {
    const i = buf.indexOf(needle, from);
    if (i < 0) return n;
    n += 1;
    from = i + 1;
  }
};

test('rop14 overlays p4: GetObjectSprietResS value scan re-read from its binary', () => {
  assert.equal(w32(0xbba2c), 0xe3510001, 'entry: cmp r1,#1 @0xbba2c');
  assert.equal(w32(0xbba44), 0xe3a00000, 'miss: mov r0,#0 @0xbba44 (fail-closed)');
  assert.equal(w32(0xbba4c), 0xe3a0301c, 'kind-1 arm: mov r3,#0x1c @0xbba4c');
  assert.equal(w32(0xbbac0), 0xe3a0301c, 'kind-2 arm: mov r3,#0x1c @0xbbac0');
  assert.equal(w32(0xbba7c), 0xe1d010f0, 'kind-1 scan head (ldrsh) @0xbba7c');
  assert.equal(w32(0xbbaac), 0xe0d1c4fc, 'kind-1 scan post-bump (0x4C stride) @0xbbaac');
  assert.equal(w32(0xbbb20), 0xe0d1c4fc, 'kind-2 scan post-bump (0x4C stride) @0xbbb20');
  const dis = fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'disasm-objspr.txt'), 'utf8');
  assert.ok(dis.includes('GetObjectSprietResS') && dis.includes('0xbba2c'),
    'disassembly note names the same entry');
  for (const tag of ['SPR_AO', 'IMG_AO', 'MGR_AO', 'sao/', 'iao/']) {
    assert.equal(countTag4(tag), 0, `no ${tag} bytes in the pack-4 image`);
  }
});

test('rop14 overlays p4: 1032/434/28 sprite placements, no pool key', () => {
  const maps = readJson(path.join(ROOT, 'public', 'assets4', 'maps.json'));
  assert.equal(maps.format, 'roomofprey4-maps-v1');
  assert.equal(maps.maps.length, 172);
  let c1 = 0;
  let c2 = 0;
  let c3 = 0;
  const ranges = { c1: [Infinity, -Infinity], c2: [Infinity, -Infinity], c3: [Infinity, -Infinity] };
  const empty = [];
  for (const room of maps.maps) {
    assert.ok(!('imageResources' in room.map), `room ${room.name}: no pool key to subscript`);
    c1 += room.map.c1;
    c2 += room.map.c2;
    c3 += room.map.c3;
    for (const e of room.map.keyedA) {
      ranges.c1[0] = Math.min(ranges.c1[0], e.f[0]);
      ranges.c1[1] = Math.max(ranges.c1[1], e.f[0]);
    }
    for (const e of room.map.keyedB) {
      ranges.c2[0] = Math.min(ranges.c2[0], e[0]);
      ranges.c2[1] = Math.max(ranges.c2[1], e[0]);
    }
    for (const e of room.map.keyedC) {
      ranges.c3[0] = Math.min(ranges.c3[0], e[0]);
      ranges.c3[1] = Math.max(ranges.c3[1], e[0]);
    }
    if (room.map.c1 === 0 && room.map.c2 === 0 && room.map.c3 === 0) empty.push(room.name);
  }
  assert.equal(c1, 1032);
  assert.equal(c2, 434);
  assert.equal(c3, 28);
  assert.deepEqual(ranges.c1, [0, 323]);
  assert.deepEqual(ranges.c2, [0, 98]);
  assert.deepEqual(ranges.c3, [0, 9]);
  assert.deepEqual(empty.sort(), ['df168_0', 'df169_0', 'df171_0', 'df26_0', 'df47_0']);
  assert.deepEqual(FIX.pack4.overlayTally, { total: 0, resolved: 0, nulled: 0 });
});

test('rop14 overlays p4: resource pattern is numeric df, staged end to end', () => {
  assert.deepEqual(
    [ROP4_COL_ANI_DEF_BASE, ROP4_COL_ANI_IMG_BASE], [938, 614], 'colAni bases (LoadObject @0xbd038-44)');
  assert.deepEqual(
    [ROP4_NCOL_ANI_DEF_BASE, ROP4_NCOL_ANI_IMG_BASE], [1361, 1262], 'ncolAni bases (@0xbd130-3c)');
  assert.deepEqual(
    [ROP4_PAR_SPR_BASE, ROP4_PAR_IMG_BASE, ROP4_PAR_RAW_BASE], [1470, 1460, 1481], 'par bases (@0xbd284/@0xbd2bc)');
  const manifest = readJson(path.join(ROOT, 'public', 'assets4', 'manifest.json'));
  const staged = new Set(manifest.records.filter((r) => r.name).map((r) => r.name));
  // Extremes of every family actually referenced by the corpus census.
  for (const name of ['df938_0', 'df1261_0', 'df614_0', 'df937_0',
    'df1361_0', 'df1459_0', 'df1262_0', 'df1360_0',
    'df1470_0', 'df1479_0', 'df1460_0', 'df1469_0', 'df1481_0', 'df1490_0']) {
    assert.ok(staged.has(name), `${name} staged`);
  }
});

test('rop14 overlays p4: port is host-boolean, never a pool subscript', () => {
  // Gate semantics: show 0 / unresolved sprite / kind-2 enable 0 fail
  // closed; alt path keeps show+sprite gates but skips the count guard.
  assert.equal(
    isColAniDrawn({ show: 0, spriteResolved: 1, motA: 0, actionCount: 1 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 0, motA: 0, actionCount: 1 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 0, actionCount: 1, kind: 2, globalEnable: 0 }), false);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 0, actionCount: 1 }), true);
  assert.equal(
    isColAniDrawn({ show: 1, spriteResolved: 1, motA: 9, actionCount: 1, altPath: true }), true);
  // Straight-through naming: imgIdx 5 -> df943_0/df619_0 (no pool read).
  const list = buildRoP4RoomDrawList({
    scene: { id: 0, mapFile: 0, bgm: 0, entry: 0, bg: 0 },
    mapFile: { sections: [], keyedA: [{ f: [5, 100, 50], extra: 1 }], keyedB: [], keyedC: [] },
    bg: { asset: 'df500_0', w: 400, h: 240 },
  });
  const sprite = list.calls.find((c) => c.kind === 'sprite');
  assert.equal(sprite.defAsset, 'df943_0');
  assert.equal(sprite.imgAsset, 'df619_0');
  // No pool subscript exists anywhere on this path.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'scene.js'), 'utf8');
  assert.ok(!src.includes('imageResources'), 'pack-4 room path has no pool to subscript');
  assert.equal(FIX.pack4.verdict,
    'no-AO-overlays-closed (sprite placements resolve via df pattern + host boolean; no pool to subscript)');
});

test('rop14 overlays: fixture matches the live recomputation (no rot)', () => {
  const p1 = pack1Maps();
  assert.equal(p1.maps.length, FIX.pack1.maps);
  const p4 = readJson(path.join(ROOT, 'public', 'assets4', 'maps.json'));
  assert.equal(p4.maps.length, FIX.pack4.maps);
  assert.deepEqual(FIX.pack4.spritePlacements.colAni, { count: 1032, idxRange: [0, 323] });
  assert.deepEqual(FIX.pack4.spritePlacements.ncolAni, { count: 434, idxRange: [0, 98] });
  assert.deepEqual(FIX.pack4.spritePlacements.par, { count: 28, idxRange: [0, 9] });
});
