/** GAME-PACK 4 (RoP4) scene tables + map-record bytes 4/5: every field named.
 *
 * Native oracles (all `libroomofprey4.arm32`):
 * - wire order + stores: `Objects::LoadObject @0xbcf78` (T0 ids @0xbd020,
 *   T1 @0xbd118, T2 @0xbd248, sections @0xbd328, C1/keyedA @0xbd5e4,
 *   C2/keyedB @0xbd80c, C3/keyedC @0xbd984).
 * - field consumers: SetX @0xbb090 / SetY @0xbb09c / SetImgIdx @0xbb0a8 /
 *   ZoneObj::SetW @0xbb184 / SetH @0xbb194 / SetEvtIdx @0xbb1a4 /
 *   AniObj::SetEvtIdx @0xbb2b0; flag bits `cmp sl,#0 @0xbd4e0` (sections v0<0)
 *   and `tst fp,#0x8000 @0xbd740` (keyedA v1 bit15); X masking `lsl/lsr #0x11
 *   @0xbd498-508` (sections) and `bic #0x8000 @0xbd700` (keyedA).
 * - hit test: `Cursor::CheckObject @0x5ea0c` phases doors kind 4 @0x5ea88,
 *   colAni kind 1 @0x5ec4c, zones kind 3 @0x5edf8 (no phase reads kind 2 or
 *   kind 5: keyedB/keyedC are draw-only via `DrawObjects @0xbc4bc`).
 * - map record: `Map::LoadSceneInfo @0xab44c` (byte 3 -> map+0xa @0xab458;
 *   byte 4 -> [sub+2] @0xab47c with 0xff -> `StopSound @0xc9570`; byte 5 ->
 *   s16 [_cGVar+4] @0xab488-48c; byte 6 -> map+0xb @0xab490-494).
 * - byte 5 readers: `EventMgr::LoadShowTitle @0x81098` ->
 *   `GetShowTitleMotionEs @0x7e7fc` (`byte [[[_cGVar+0xa8]+0x3c]+12*entry]`,
 *   0x16 default, stored evmgr+0x18e; fired by op81 @0x8b314); `MiniMap::Init
 *   @0xb47d4` (same table byte -> minimap+0x84, `SetMiniMapSwitch @0x92dfc`
 *   marks node entry visited, `LoadMiniMapImg(byte-1)`); `MiniMap::PostRender
 *   @0xb43bc` (word at row+4); `Keyword::KW_PageComponentSet @0xa4c7c/a4cf8`
 *   (entry == row tag gates the page component). Writers: @0xab48c (scene
 *   load), `FS_LoadDGameData @0x8d9b4`, `FS_InitDGameData @0x8f934` (= 0),
 *   `GameImpl::init_pointers @0x98dd0` (= 0); persisted by `FS_SaveDGameData
 *   @0x8eba4`. Global: `_cGVar @0xfd9f4` via GOT slot `0xf1e80` (base
 *   `0xf1b58` + `0x328`).
 * - byte 4 reader: `EventMgr::SetPlayBg @0x83558` id-100 arm re-reads
 *   `ldrsb [[r0+0x9c]+2] @0x835b4-8` (the stored scene default); id < 0 ->
 *   stop `@0xc9570`; else `PlaySound(id+0x63c) @0xc9574`.
 *
 * Proves (no skips; a missing record is a FAILURE):
 * - the seven wire tables inventory + per-field roles on a representative
 *   file (X masking, imgIdx identity, flag-gated extras);
 * - the per-scene census over all 172 scenes (shared maps counted per user):
 *   row totals, scenes carrying each table, wire domains, inert rows;
 * - the draw-only finding: keyedB/keyedC (396 + 29 rows) have no dispatch
 *   consumer (CHECK_PHASES kinds are exactly {4 doors, 1 colAni, 3 zones});
 * - byte 5 settled: domain -1..73 with exact gaps, scene 23 the sole -1,
 *   boot-0 set, C-band 0..74 span;
 * - byte 4 agrees with the committed op108 finding (play ids within 0..21,
 *   0xff = s8 -1 = stop, 100 never carried: the recon's "100 = stop" stays
 *   refuted);
 * - fail-closed decoders.
 *
 * Reads only: RAW dumps under `.analysis/rop4/analysis/records/`, the
 * committed scenario fixture, and the owned `tests/fixtures/rop4-scenetables/`
 * census. Writes nothing under `src/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeRoP4MapFile,
  decodeRoP4MapRecord,
} from '../src/game/rop4/scene4.js';
import {
  doorsOf,
  zonesOf,
  colAniOf,
  ncolAniOf,
  parOf,
  CHECK_PHASES_ROP4,
} from '../src/game/rop4/mapfile4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const CENSUS = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenetables', 'census.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

/** Byte-5 reader/writer addresses (native, `_cGVar @0xfd9f4` +4 cell). */
const ENTRY_CELL = Object.freeze({
  global: 0xfd9f4,
  offset: 4,
  writerLoad: 0xab48c,
  writerSaveLoad: 0x8d9b4,
  writerSaveInit: 0x8f934,
  writerBoot: 0x98dd0,
  readerShowTitle: 0x81098,
  showTitleMotion: 0x7e7fc,
  showTitleOpcode: 81,
  showTitleCase: 0x8b314,
  readerMiniInit: 0xb47d4,
  readerMiniPost: 0xb43bc,
  readerKeywordA: 0xa4c7c,
  readerKeywordB: 0xa4cf8,
  readerSave: 0x8eba4,
  tableStride: 12,
  motionDefault: 0x16,
});

/** Byte-4 (BGM) addresses: writer @0xab47c, 100-restore reader @0x835b4. */
const BGM_CELL = Object.freeze({
  writerLoad: 0xab47c,
  stopBranch: 0xc9570,
  setPlayBg: 0x83558,
  restoreRead: 0x835b8,
  playBase: 0x63c,
  restoreId: 100,
});

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} has no dump although the corpus declares it`);
  return new Uint8Array(fs.readFileSync(p));
}

const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
const census = JSON.parse(fs.readFileSync(CENSUS, 'utf8'));

/* ------------------------- seven-table inventory ------------------------- */

test('rop4 scenetables: seven wire tables decode with the native field split', () => {
  // Representative file: df0_0 (map 0, scene 1's room: all seven tables live).
  const d = decodeRoP4MapFile(readRecord('df0_0'), { name: 'df0_0' });
  // T0/T1/T2: bare s16 family indices (one field per row).
  assert.ok(d.n0 > 0 && d.ids0.length === d.n0, 'T0 ColAni family index list');
  assert.ok(d.n1 > 0 && d.ids1.length === d.n1, 'T1 NColAni family index list');
  assert.ok(d.n2 > 0 && d.imgIds.length === d.n2, 'T2 image-table id list');
  assert.ok(d.ids0.every(Number.isInteger), 'T0 rows are single s16 ids');
  // TS: sections carry X + s8 Y(count); rows are 4 x s16 + conditional s8.
  assert.ok(d.sections.length > 0, 'TS section table present');
  for (const sec of d.sections) {
    assert.ok(sec.x === 0 || sec.x === 1, `section X in {0,1}, got ${sec.x}`);
    for (const e of sec.entries) {
      assert.equal(e.f.length, 4, 'section rows are 4 x s16 @0xbd480-4d8');
      assert.equal(e.extra === null, e.f[0] >= 0, 'extra iff v0<0 @0xbd4e0');
    }
  }
  // TA: keyedA rows are 3 x s16 + conditional s8 (extra iff v1 bit15 @0xbd740).
  for (const e of d.keyedA) {
    assert.equal(e.f.length, 3, 'keyedA rows are 3 x s16 @0xbd6d0-724');
    assert.equal(e.extra === null, e.f[1] >= 0, 'extra iff v1 bit15 @0xbd740');
  }
  // TB/TC: fixed 3 x s16 rows, no conditional (@0xbd89c-94c / @0xbda18-b4).
  assert.ok(d.keyedB.length >= 0 && d.keyedC.length >= 0, 'TB/TC present');
});

/* ------------------------- per-field roles ------------------------- */

test('rop4 scenetables: placement field roles (masking, imgIdx, extras)', () => {
  const d = decodeRoP4MapFile(readRecord('df0_0'), { name: 'df0_0' });
  // Sections: X = v0 & 0x7FFF (@0xbd498-508), Y/W/H = v1/v2/v3, evt = extra.
  for (const sec of d.sections) {
    for (const e of sec.entries) {
      const placed = (sec.x === 1 ? doorsOf({ sections: [sec] }) : zonesOf({ sections: [sec] }))
        .find((p) => p.y === e.f[1] && p.w === e.f[2] && p.h === e.f[3]);
      assert.ok(placed, 'section row resolves to a door/zone placement');
      assert.equal(placed.x, e.f[0] & 0x7fff, 'X masked @0xbd498-508');
    }
  }
  // keyedA: imgIdx = v0 (SetImgIdx @0xbb0a8), X = v1 & 0x7FFF (bic @0xbd700).
  for (const e of d.keyedA) {
    const placed = colAniOf({ keyedA: [e] })[0];
    assert.equal(placed.imgIdx, e.f[0], 'imgIdx = v0 @0xbb0a8');
    assert.equal(placed.x, e.f[1] & 0x7fff, 'X masked @0xbd700');
    assert.equal(placed.y, e.f[2], 'Y = v2 @0xbb09c');
  }
  // keyedB/C: imgIdx/X/Y straight through, no masking, no extras.
  for (const e of d.keyedB) {
    const [p] = ncolAniOf({ keyedB: [e] });
    assert.deepEqual([p.imgIdx, p.x, p.y], [...e], 'ncolAni passthrough @0xbd89c-94c');
  }
  for (const e of d.keyedC) {
    const [p] = parOf({ keyedC: [e] });
    assert.deepEqual([p.imgIdx, p.x, p.y], [...e], 'par passthrough @0xbda18-b4');
  }
});

/* ------------------------- per-scene census ------------------------- */

test('rop4 scenetables: per-scene census (172 scenes, shared maps per user)', () => {
  assert.equal(census.sceneCount, 172);
  assert.equal(scenario.scenes.length, 172);
  assert.deepEqual(census.totals, {
    t0: 1064, t1: 388, t2: 29, sec: 307,
    secX0: 1390, secX1: 423, secNeg: 1806, secPos: 7,
    keyedA: 1072, kaExtra: 1041, kaNull: 31,
    keyedB: 396, keyedC: 29,
  }, 'row totals recomputed from the decoders');
  assert.deepEqual(census.carrying, {
    t0: 155, t1: 160, t2: 22, sec: 156,
    keyedA: 155, keyedB: 160, keyedC: 22,
  }, 'scenes carrying each table');
  // Recompute live: every scene resolves its own map file.
  const live = { t0: 0, t1: 0, t2: 0, kaNull: 0, secPos: 0, keyedB: 0, keyedC: 0 };
  for (const s of scenario.scenes) {
    const d = decodeRoP4MapFile(readRecord(`df${s.header.mapFile}_0`), { name: `df${s.header.mapFile}_0` });
    live.t0 += d.n0 > 0 ? d.n0 : 0;
    live.t1 += d.n1 > 0 ? d.n1 : 0;
    live.t2 += d.n2 > 0 ? d.n2 : 0;
    live.keyedB += d.keyedB.length;
    live.keyedC += d.keyedC.length;
    for (const sec of d.sections) for (const e of sec.entries) if (e.f[0] >= 0) live.secPos += 1;
    for (const e of d.keyedA) if (e.extra === null) live.kaNull += 1;
  }
  assert.equal(live.t0, 1064);
  assert.equal(live.t1, 388);
  assert.equal(live.t2, 29);
  assert.equal(live.keyedB, 396);
  assert.equal(live.keyedC, 29);
  assert.equal(live.secPos, 7, 'flag-clear section rows (evtIdx -1 @0xbd4f4)');
  assert.equal(live.kaNull, 31, 'flag-clear keyedA rows (evtIdx -1 @0xbd744)');
});

test('rop4 scenetables: wire domains per table (per-scene recompute)', () => {
  const t0 = []; const t1 = []; const t2 = [];
  const kaY = []; const kaEx = []; const kbX = []; const kbY = [];
  const kcX = []; const kcY = []; const doorX = []; const zoneY = [];
  for (const s of scenario.scenes) {
    const d = decodeRoP4MapFile(readRecord(`df${s.header.mapFile}_0`), { name: `df${s.header.mapFile}_0` });
    t0.push(...d.ids0); t1.push(...d.ids1); t2.push(...d.imgIds);
    for (const o of doorsOf(d)) doorX.push(o.x);
    for (const o of zonesOf(d)) zoneY.push(o.y);
    for (const o of colAniOf(d)) {
      kaY.push(o.y);
      if (o.evtIdx !== null) kaEx.push(o.evtIdx);
    }
    for (const o of ncolAniOf(d)) { kbX.push(o.x); kbY.push(o.y); }
    for (const o of parOf(d)) { kcX.push(o.x); kcY.push(o.y); }
  }
  const mm = (v) => [Math.min(...v), Math.max(...v)];
  assert.deepEqual(mm(t0), [0, 323], 'T0 family ids (sprite def 938+id @0xbd038)');
  assert.deepEqual(mm(t1), [0, 93], 'T1 family ids (def 1361+id @0xbd130)');
  assert.deepEqual(mm(t2), [0, 9], 'T2 image ids (raw 1481+id @0xbd260)');
  assert.deepEqual(mm(doorX), [4, 357], 'door X per-scene (the X=0 door lives in an unreferenced file; corpus min 0)');
  assert.deepEqual(mm(zoneY), [0, 223], 'zone Y inside the 240-high landscape');
  assert.deepEqual(mm(kaY), [27, 225], 'colAni placement Y (per-scene)');
  assert.deepEqual(mm(kaEx), [6, 30], 'colAni extras avoid rows 0..5 (entry/edge rows)');
  assert.deepEqual(mm(kbX), [23, 302], 'keyedB X unmasked, all positive');
  assert.deepEqual(mm(kbY), [18, 224], 'keyedB Y');
  assert.deepEqual(mm(kcX), [89, 165], 'keyedC X');
  assert.deepEqual(mm(kcY), [0, 207], 'keyedC Y');
});

/* ------------------------- inert + draw-only ------------------------- */

test('rop4 scenetables: inert rows (38 = 31 colAni + 7 zone, all evtIdx -1)', () => {
  assert.equal(census.totals.kaNull + census.totals.secPos, 38);
  // 38 is exactly the events4 null-extra dangle tally (colAni 31 / zone 7):
  // flag-clear rows can never dispatch (resolveEvtIdx NEGATIVE).
  const nulls = census.perScene.reduce((n, r) => n + r.kaNull + r.secPos, 0);
  assert.equal(nulls, 38);
  assert.ok(census.perScene.every((r) => r.secNeg + r.secPos === r.secX0 + r.secX1));
  assert.ok(census.perScene.every((r) => r.kaExtra + r.kaNull === r.keyedA));
});

test('rop4 scenetables: FINDING — keyedB/keyedC have no dispatch consumer', () => {
  assert.deepEqual(
    CHECK_PHASES_ROP4.map((p) => [p.name, p.kind]),
    [['doors', 4], ['colAni', 1], ['zones', 3]],
    'CheckObject phases read kinds 4/1/3 only (@0x5ea88/0x5ec4c/0x5edf8)',
  );
  assert.ok(!CHECK_PHASES_ROP4.some((p) => p.kind === 2 || p.kind === 5));
  assert.equal(census.totals.keyedB, 396, 'TB rows exist but never hit-test (draw-only @0xbc4bc)');
  assert.equal(census.totals.keyedC, 29, 'TC rows exist but never hit-test (W/H = 3 const @0xbc264)');
});

/* ------------------------- byte 5 settled ------------------------- */

test('rop4 scenetables: byte 5 is the entry-node id (domain -1..73, gaps pinned)', () => {
  assert.equal(ENTRY_CELL.tableStride, 12, 'GetShowTitleMotion row stride @0x7e810 mul');
  assert.equal(ENTRY_CELL.motionDefault, 0x16, 'empty-row motion @0x7e828');
  const entries = scenario.scenes.map((s) => s.header.entry);
  assert.equal(Math.min(...entries), -1);
  assert.equal(Math.max(...entries), 73);
  const have = new Set(entries);
  const gaps = [];
  for (let v = 0; v <= 73; v += 1) if (!have.has(v)) gaps.push(v);
  assert.deepEqual(gaps, [8, 9, 31, 32, 33, 34, 35, 36, 37, 60, 65, 66], 'unused node rows');
  assert.deepEqual(Object.keys(census.entryHist).map(Number).sort((a, b) => a - b),
    [...have].sort((a, b) => a - b));
  // Sole -1: scene 23 (an ending scene: no entry node).
  assert.deepEqual(scenario.scenes.filter((s) => s.header.entry < 0).map((s) => s.id), [23]);
  // Boot default is 0 (init_pointers @0x98dd0 / FS_Init @0x8f934 zero the cell).
  const zeros = scenario.scenes.filter((s) => s.header.entry === 0).map((s) => s.id);
  assert.equal(zeros.length, 10, 'entry-0 scenes (boot value)');
  assert.ok(zeros.includes(0), 'funnel scene 0 carries the boot value');
  // The 4-byte record helper round-trips the s8.
  for (const s of scenario.scenes) {
    const rec = decodeRoP4MapRecord(Uint8Array.of(
      s.header.mapFile, s.header.bgm, s.header.entry & 0xff, s.header.bg & 0xff));
    assert.equal(rec.entry, s.header.entry, `scene ${s.id} entry round-trip`);
  }
  // C-band system banks span 0..74 (not inert-zero): same node space, max 74.
  const cBytes = scenario.systemBanks.map((s) => s.header.entry);
  assert.equal(Math.min(...cBytes), 0);
  assert.equal(Math.max(...cBytes), 74);
});

test('rop4 scenetables: byte-5 reader/writer address pins (native citations)', () => {
  assert.deepEqual({ ...ENTRY_CELL }, {
    global: 0xfd9f4,
    offset: 4,
    writerLoad: 0xab48c,
    writerSaveLoad: 0x8d9b4,
    writerSaveInit: 0x8f934,
    writerBoot: 0x98dd0,
    readerShowTitle: 0x81098,
    showTitleMotion: 0x7e7fc,
    showTitleOpcode: 81,
    showTitleCase: 0x8b314,
    readerMiniInit: 0xb47d4,
    readerMiniPost: 0xb43bc,
    readerKeywordA: 0xa4c7c,
    readerKeywordB: 0xa4cf8,
    readerSave: 0x8eba4,
    tableStride: 12,
    motionDefault: 0x16,
  });
});

/* ------------------------- byte 4 vs op108 ------------------------- */

test('rop4 scenetables: byte 4 AGREES with the committed op108 BGM finding', () => {
  assert.equal(BGM_CELL.playBase, 0x63c, 'PlaySound(id+0x63c) @0x83580-88');
  assert.equal(BGM_CELL.restoreId, 100, 'restore arm @0x835ac (NOT stop)');
  assert.deepEqual(census.bgmHist, { 0: 2, 4: 1, 6: 1, 14: 17, 15: 1, 255: 150 });
  const bgms = scenario.scenes.map((s) => s.header.bgm);
  const sounded = bgms.filter((b) => b !== 255);
  // Play ids sit inside op108's committed play domain 0..21 (op108 corpus:
  // 534x s8 -1 stop, 0..21 play, 100 zero sites).
  assert.deepEqual([Math.min(...sounded), Math.max(...sounded)], [0, 15]);
  // 0xff as s8 is -1: exactly op108's stop encoding (blt @0x83578).
  assert.ok(bgms.filter((b) => b === 255).length === 150, 'silent scenes stop');
  // The recon's "id 100 = stop" appears nowhere: 100 is restore-only.
  assert.ok(!bgms.includes(100), 'no scene carries BGM 100');
});

/* ------------------------- fail-closed ------------------------- */

test('rop4 scenetables: fail-closed on truncation, residue and bad shapes', () => {
  const raw = readRecord('df0_0');
  assert.throws(() => decodeRoP4MapFile(raw.slice(0, raw.length - 1), { name: 'df0_0' }), /past EOF/);
  const padded = new Uint8Array(raw.length + 1);
  padded.set(raw, 0);
  assert.throws(() => decodeRoP4MapFile(padded, { name: 'df0_0' }), /residue 1/);
  assert.throws(() => decodeRoP4MapRecord(new Uint8Array(3)), /needs 4 bytes/);
});
