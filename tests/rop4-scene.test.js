/** GAME-PACK 4 (RoP4) scene geography: A-band map files + scene map-record.
 *
 * Native oracle: `Objects::LoadObject @0xbcf78` (wire reads), driven by
 * `Scene::LoadScene @0xab4bc` (`Map::LoadSceneInfo @0xab44c` reads scene
 * bytes 3..6; `Map::GetMapFileIdx @0xa70d8`; `Map::LoadMapImage @0xaac30`
 * = asset `0x1E4 + s8`). Decoder under test: `src/game/rop4/scene4.js`.
 *
 * Proves (no skips; a missing record is a FAILURE):
 *  - the 4-byte scene map-record census across all 172 Band-B scenes
 *    (mapFile 0..163 / 132 distinct / 40 A-files unreferenced; bgm silent
 *    150/172; entry s8 range -1..73; bg 37 distinct ids);
 *  - the A-band walk reaches exact EOF on 172/172 files with zero residue
 *    and zero failures (native read order, incl. the keyedA conditional on
 *    v1 `@0xbd740`, not v2 — the v2 misread drifts every multi-entry file);
 *  - the corpus census (distinct files AND per-scene with map sharing) plus
 *    the key structure (detail tables keyed by the id lists, X in {0,1});
 *  - four byte-exact spot checks (raw hex vs decoded fields);
 *  - the bg binding: scene 0 bg 40 -> df524_0 -> exact-EOF 400x240 8bpp
 *    gbmB child via the committed image codec (all 37 scene bg ids decode);
 *  - byte 5 settled as UNKNOWN with eliminations (not room/scene/map/bg);
 *  - twin scenes sharing one map file (map 26 x7, incl. header-identical
 *    scenes 0 and 46);
 *  - fail-closed decoders (truncation / residue / bad shape throw).
 *
 * Reads only: owned `tests/fixtures/rop4-scene/spot-checks.json`, the
 * committed scenario fixture, the served content bundle (room cross-check),
 * and the RAW record dumps under `.analysis/rop4/analysis/records/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeRoP4MapFile,
  decodeRoP4MapRecord,
  sceneBackgroundAsset,
  MAP_IMAGE_TABLE_BASE_ROP4,
} from '../src/game/rop4/scene4.js';
import { backgroundAssetName } from '../src/game/rop4/scenario.js';
import { decodeChild } from '../src/render/rop4/image-codec.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const SPOTS = path.join(ROOT, 'tests', 'fixtures', 'rop4-scene', 'spot-checks.json');
const CONTENT = path.join(ROOT, 'public', 'assets4', 'content.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const hexOf = (u8) => Buffer.from(u8).toString('hex');

/** RAW record bytes; absence is a FAILURE, never a skip. */
function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) has no dump although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

function loadScenario() {
  return JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
}

/* ------------------------- scene map-record census ----------------------- */

test('rop4 scene: 172 scene map-records census (bytes 3..6 @0xab44c)', () => {
  const scenario = loadScenario();
  assert.equal(scenario.scenes.length, 172);
  const maps = scenario.scenes.map((s) => s.header.mapFile);
  assert.equal(Math.min(...maps), 0);
  assert.equal(Math.max(...maps), 163);
  assert.equal(new Set(maps).size, 132, '132 distinct A-band files referenced');
  const unref = [];
  for (let a = 0; a <= 171; a += 1) if (!maps.includes(a)) unref.push(a);
  assert.deepEqual(unref, [8, 25, 55, 128, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 164, 165, 166, 167, 168, 169, 170, 171], '40 unreferenced A-files');
  // BGM byte 4: 0xff = StopSound (@0xab474); 150/172 scenes silent.
  const bgm = new Map();
  for (const s of scenario.scenes) bgm.set(s.header.bgm, (bgm.get(s.header.bgm) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...bgm.entries()].sort((a, b) => a[0] - b[0])), { 0: 2, 4: 1, 6: 1, 14: 17, 15: 1, 255: 150 });
  // Entry byte 5 (s8) and bg byte 6 (s8) ranges.
  const entries = scenario.scenes.map((s) => s.header.entry);
  assert.equal(Math.min(...entries), -1);
  assert.equal(Math.max(...entries), 73);
  const bgs = scenario.scenes.map((s) => s.header.bg);
  assert.equal(Math.min(...bgs), 0);
  assert.equal(Math.max(...bgs), 45);
  assert.deepEqual([...new Set(bgs)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 34, 35, 36, 37, 38, 39, 40, 45], '37 distinct scene bg ids');
  // The 4-byte record helper mirrors the native field split.
  for (const s of scenario.scenes) {
    const rec = decodeRoP4MapRecord(Uint8Array.of(s.header.mapFile, s.header.bgm, s.header.entry & 0xff, s.header.bg & 0xff));
    assert.equal(rec.mapFile, s.header.mapFile);
    assert.equal(rec.bgm, s.header.bgm);
    assert.equal(rec.entry, s.header.entry);
    assert.equal(rec.bg, s.header.bg);
    assert.equal(sceneBackgroundAsset(rec), backgroundAssetName(s.header.bg), `scene ${s.id} bg asset`);
    assert.equal(sceneBackgroundAsset(rec), `df${0x1e4 + s.header.bg}_0`);
  }
  assert.throws(() => decodeRoP4MapRecord(new Uint8Array(3)), /needs 4 bytes/);
});

/* ------------------------- whole-corpus A-band walk ---------------------- */

test('rop4 scene: 172/172 A-band map files exact-EOF, zero failures', () => {
  let exact = 0;
  const failures = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const name = `df${aid}_0`;
    try {
      const decoded = decodeRoP4MapFile(readRecord(name), { name });
      assert.equal(decoded.exactEof, true);
      assert.equal(decoded.byteLength, byName.get(name).size);
      exact += 1;
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  assert.equal(failures.length, 0, `walk failures: ${failures.slice(0, 5).join('; ')}`);
  assert.equal(exact, 172);
});

/* ------------------------- census + key structure ------------------------ */

test('rop4 scene: door/zone/object census (distinct files + per-scene)', () => {
  const per = { t0: 0, t1: 0, t2: 0, sec: 0, secEnt: 0, keyedA: 0, keyedB: 0, keyedC: 0 };
  const distinct = { t0: 0, t1: 0, t2: 0, sec: 0, secEnt: 0, keyedA: 0, keyedB: 0, keyedC: 0 };
  const xHist = new Map();
  let secNeg = 0;
  let secPos = 0;
  let extraNull = 0;
  const decodedByMap = new Map();
  for (let aid = 0; aid <= 171; aid += 1) {
    const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
    decodedByMap.set(aid, d);
    const nz = (v) => (v > 0 ? v : 0);
    distinct.t0 += nz(d.n0);
    distinct.t1 += nz(d.n1);
    distinct.t2 += nz(d.n2);
    distinct.sec += nz(d.nSec);
    for (const sec of d.sections) {
      xHist.set(sec.x, (xHist.get(sec.x) ?? 0) + 1);
      distinct.secEnt += sec.entries.length;
      for (const e of sec.entries) {
        if (e.f[0] < 0) secNeg += 1;
        else secPos += 1;
      }
    }
    distinct.keyedA += d.keyedA.length;
    distinct.keyedB += d.keyedB.length;
    distinct.keyedC += d.keyedC.length;
    for (const e of d.keyedA) if (e.extra === null) extraNull += 1;
  }
  assert.deepEqual(distinct, { t0: 1005, t1: 428, t2: 28, sec: 296, secEnt: 1586, keyedA: 1032, keyedB: 434, keyedC: 28 });
  assert.deepEqual(Object.fromEntries(xHist), { 0: 142, 1: 154 }, 'section X is only ever 0/1 (X>=2 dead)');
  assert.equal(secNeg, 1580, 'section entries with v0<0 take the s8 extra @0xbd4f0');
  assert.equal(secPos, 6);
  assert.equal(extraNull, 49, 'keyedA entries with v1>=0 take no extra @0xbd74c');
  // Per-scene: every one of the 172 scenes counts its own map file (shared maps count twice).
  const scenario = loadScenario();
  for (const s of scenario.scenes) {
    const d = decodedByMap.get(s.header.mapFile);
    assert.ok(d, `scene ${s.id} map ${s.header.mapFile} decoded`);
    per.t0 += d.n0 > 0 ? d.n0 : 0;
    per.t1 += d.n1 > 0 ? d.n1 : 0;
    per.t2 += d.n2 > 0 ? d.n2 : 0;
    per.sec += d.nSec > 0 ? d.nSec : 0;
    for (const sec of d.sections) per.secEnt += sec.entries.length;
    per.keyedA += d.keyedA.length;
    per.keyedB += d.keyedB.length;
    per.keyedC += d.keyedC.length;
  }
  assert.deepEqual(per, { t0: 1064, t1: 388, t2: 29, sec: 307, secEnt: 1813, keyedA: 1072, keyedB: 396, keyedC: 29 });
});

test('rop4 scene: detail tables are keyed by the id lists (172/172 files)', () => {
  for (let aid = 0; aid <= 171; aid += 1) {
    const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
    const set0 = new Set(d.ids0);
    const set1 = new Set(d.ids1);
    const setImg = new Set(d.imgIds);
    for (const e of d.keyedA) assert.ok(set0.has(e.f[0]), `df${aid} keyedA v0 ${e.f[0]} in ids0`);
    for (const e of d.keyedB) assert.ok(set1.has(e[0]), `df${aid} keyedB v0 ${e[0]} in ids1`);
    for (const e of d.keyedC) assert.ok(setImg.has(e[0]), `df${aid} keyedC v0 ${e[0]} in imgIds`);
    assert.equal(d.keyedC.length, d.imgIds.length, `df${aid} keyedC 1:1 with imgIds`);
    for (const id of d.imgIds) {
      assert.ok(byName.has(`df${MAP_IMAGE_TABLE_BASE_ROP4 + id}_0`), `df${aid} img id ${id} has an E-band asset`);
    }
  }
});

/* ------------------------- byte-exact spot checks ------------------------ */

test('rop4 scene: four byte-exact spot checks spanning shapes', () => {
  const spots = JSON.parse(fs.readFileSync(SPOTS, 'utf8')).spotChecks;
  assert.equal(spots.length, 4);
  const scenario = loadScenario();
  const mapOf = (sceneId) => scenario.scenes.find((s) => s.id === sceneId).header.mapFile;

  // S1: scene 0 -> map 26: the empty scene (no doors, zones, or objects).
  {
    const sp = spots[0];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw), sp.hex);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    assert.deepEqual([d.n0, d.n1, d.n2, d.nSec, d.c1, d.c2, d.c3], [0, 0, 0, 0, 0, 0, 0]);
  }
  // S2: scene 1 -> map 0: section-heavy + full tail (12+1 object entries).
  {
    const sp = spots[1];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27, 'S2 head bytes (counts + id lists + nSec)');
    assert.equal(hexOf(raw.slice(raw.length - 16)), sp.tail16, 'S2 tail bytes (keyedB/keyedC)');
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.deepEqual([...d.ids0], ex.t0);
    assert.deepEqual([...d.ids1], ex.t1);
    assert.deepEqual([...d.imgIds], ex.t2);
    assert.equal(d.sections.length, 2);
    assert.deepEqual([d.sections[0].x, d.sections[0].y], [ex.sec0.x, ex.sec0.y]);
    assert.deepEqual([...d.sections[0].entries[0].f], ex.sec0.first.f);
    assert.equal(d.sections[0].entries[0].extra, ex.sec0.first.extra);
    assert.deepEqual([...d.sections[1].entries[0].f], ex.sec1.first.f);
    assert.equal(d.sections[1].entries[0].extra, ex.sec1.first.extra);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.equal(d.keyedA[0].extra, ex.keyedA0.extra);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
    assert.deepEqual(d.keyedC.map((e) => [...e]), ex.keyedC);
  }
  // S3: scene 6 -> map 5: max section load (27 entries across X=1/X=0).
  {
    const sp = spots[2];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.deepEqual([...d.ids0], ex.t0first);
    assert.deepEqual([...d.ids1], ex.t1);
    assert.equal(d.sections.reduce((n, s) => n + s.entries.length, 0), ex.secTotal);
    assert.deepEqual([d.sections[0].x, d.sections[0].entries.length], [ex.sec0.x, ex.sec0.count]);
    assert.deepEqual([...d.sections[0].entries[0].f], ex.sec0.first.f);
    assert.deepEqual([d.sections[1].x, d.sections[1].entries.length], [ex.sec1.x, ex.sec1.count]);
    assert.deepEqual([...d.sections[1].entries[0].f], ex.sec1.first.f);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
  }
  // S4: scene 25 -> map 23: max keyedA load (21 entries, all v0 in ids0).
  {
    const sp = spots[3];
    assert.equal(mapOf(sp.scene), sp.map);
    const raw = readRecord(sp.asset);
    assert.equal(raw.length, sp.byteLength);
    assert.equal(hexOf(raw.slice(0, 27)), sp.head27);
    const d = decodeRoP4MapFile(raw, { name: sp.asset });
    const ex = sp.expect;
    assert.equal(d.n0, ex.n0);
    assert.deepEqual([...d.ids0].slice(0, 8), ex.t0first);
    assert.deepEqual([...d.ids1], ex.t1first);
    assert.equal(d.keyedA.length, ex.c1);
    assert.deepEqual([...d.keyedA[0].f], ex.keyedA0.f);
    assert.equal(d.keyedA[0].extra, ex.keyedA0.extra);
    assert.deepEqual([...d.keyedB[0]], ex.keyedB0);
  }
});

/* ------------------------- background binding ---------------------------- */

test('rop4 scene: every scene bg resolves to a real decoded image child', () => {
  const scenario = loadScenario();
  // Scene 0 (bg 40 -> df524_0): the named gap closed in one step.
  const s0 = scenario.scenes[0];
  assert.equal(s0.header.bg, 40);
  assert.equal(sceneBackgroundAsset(s0.header), 'df524_0');
  const bg0 = decodeChild(readRecord('df524_0'), { name: 'df524_0' });
  assert.equal(bg0.kind, 'gbmB');
  assert.equal(bg0.bpp, 8);
  assert.deepEqual([bg0.w, bg0.h], [400, 240]);
  // All 37 distinct scene bg ids decode exact-EOF (raw gbmB singles, h=240).
  const dims = {
    0: [324, 240], 1: [324, 240], 2: [324, 240], 3: [324, 240], 4: [421, 240],
    5: [324, 240], 6: [324, 240], 7: [324, 240], 8: [324, 240], 9: [324, 240],
    10: [360, 240], 11: [324, 240], 12: [324, 240], 13: [324, 240], 14: [324, 240],
    15: [324, 240], 16: [324, 240], 17: [324, 240], 18: [324, 240], 19: [324, 240],
    20: [324, 240], 21: [324, 240], 22: [399, 240], 23: [324, 240], 24: [324, 240],
    25: [324, 240], 26: [324, 240], 27: [324, 240], 28: [324, 240], 34: [324, 240],
    35: [324, 240], 36: [324, 240], 37: [324, 240], 38: [324, 240], 39: [324, 240],
    40: [400, 240], 45: [324, 240],
  };
  assert.equal(Object.keys(dims).length, 37);
  for (const [bg, [w, h]] of Object.entries(dims)) {
    const name = `df${0x1e4 + Number(bg)}_0`;
    const child = decodeChild(readRecord(name), { name });
    assert.equal(child.kind, 'gbmB', `${name} kind`);
    assert.equal(child.bpp, 8, `${name} bpp`);
    assert.deepEqual([child.w, child.h], [w, h], `${name} dims`);
  }
  for (const s of scenario.scenes) {
    assert.ok(byName.has(`df${0x1e4 + s.header.bg}_0`), `scene ${s.id} bg asset present`);
  }
});

/* ------------------------- byte 5: UNKNOWN with eliminations ------------- */

test('rop4 scene: byte 5 is UNKNOWN (eliminations, not a guess)', () => {
  const scenario = loadScenario();
  const scenes = scenario.scenes;
  // Storage is native-firm (@0xab488 ldrsb [r1,#5] -> @0xab48c strh [global+#4]);
  // semantics are not. Eliminated identities:
  assert.equal(scenes.filter((s) => s.header.entry === s.id).length, 1, 'entry is not the scene id');
  assert.equal(scenes.filter((s) => s.header.entry === s.header.mapFile).length, 14, 'entry is not the map file id');
  assert.equal(scenes.filter((s) => s.header.entry === s.header.bg).length, 77, 'entry==bg is correlation, not identity (ranges differ: entry -1..73 vs bg 0..45)');
  const content = JSON.parse(fs.readFileSync(CONTENT, 'utf8'));
  assert.equal(content.rooms.length, 75);
  const entryByScene = new Map(scenes.map((s) => [s.id, s.header.entry]));
  assert.equal(content.rooms.filter((r) => entryByScene.get(r.sceneIdx) === r.id).length, 0, 'entry is not the room id');
  const cBytes = scenario.systemBanks.map((s) => s.header.entry);
  assert.equal(Math.min(...cBytes), 0);
  assert.equal(Math.max(...cBytes), 74, 'C-band byte 5 spans 0..74 (not inert-zero)');
});

/* ------------------------- twins + fail-closed --------------------------- */

test('rop4 scene: twin scenes share one map file but not one script', () => {
  const scenario = loadScenario();
  const byMap = new Map();
  for (const s of scenario.scenes) {
    if (!byMap.has(s.header.mapFile)) byMap.set(s.header.mapFile, []);
    byMap.get(s.header.mapFile).push(s.id);
  }
  const shared = [...byMap.entries()].filter(([, v]) => v.length > 1);
  assert.equal(shared.length, 20, '20 shared map files');
  assert.deepEqual(byMap.get(26), [0, 28, 29, 46, 47, 48, 89], 'map 26 (empty) shared by 7 scenes');
  // Scenes 0 and 46 are header-identical twins: same empty map, same bg.
  const s0 = scenario.scenes[0];
  const s46 = scenario.scenes[46];
  assert.deepEqual(s0.header, s46.header);
  assert.notDeepEqual(s0.functions, s46.functions, 'twins differ in script banks, not geography');
  assert.equal(hexOf(readRecord('df26_0')), '00000000000000000000');
});

test('rop4 scene: fail-closed on truncation, residue and bad shapes', () => {
  const raw = readRecord('df0_0');
  assert.throws(() => decodeRoP4MapFile(raw.slice(0, raw.length - 1), { name: 'df0_0' }), /past EOF/);
  const padded = new Uint8Array(raw.length + 1);
  padded.set(raw, 0);
  assert.throws(() => decodeRoP4MapFile(padded, { name: 'df0_0' }), /residue 1/);
  assert.throws(() => decodeRoP4MapFile(new Uint8Array(0), { name: 'empty' }), /past EOF/);
  assert.throws(() => decodeRoP4MapFile('not-bytes', { name: 'bad' }), /needs Uint8Array/);
});
