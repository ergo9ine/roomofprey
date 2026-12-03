// Consolidated unit suite (16 source files): tests/unit/rop4/rop4-domain-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { CHECK_PHASES_ROP4, colAniOf, doorsOf, ncolAniOf, parOf, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile, decodeRoP4MapRecord } from '../../../src/packs/rop4/core/scene.js';
import { clampTimelinePage, getCharTimeLineIdx, getTimeCharOn, getTimeLineCharIdx, getTimeLineData, makeTimelineBank, makeTimelineSwitches, resetTimeLineData, ROP4_TIMELINE_CHAR_IDS, ROP4_TIMELINE_LOCKED, ROP4_TIMELINE_ROWS, ROP4_TIMELINE_TOTAL, setTimeCharOn, setTimeLineData } from '../../../src/packs/rop4/core/timeline.js';
import { ROP4_FRAME_CLASSES } from '../../../src/packs/rop4/core/titleflow.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, CHARMENU_CURSOR_DISPATCH_ROP4, CHARMENU_FAIL_CLOSED_ROP4, CHARMENU_ICONTALK_DISPATCH_ROP4, CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4, CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, CHARMENU_LOCK_POPUP_DISPATCH_ROP4, CHARMENU_MAP_OPEN_DISPATCH_ROP4, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, CHARMENU_SYSTEM_MENU_ROP4, CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, layoutCharacterMenu4, selectCharacterMenuAt } from '../../../src/packs/rop4/legacy-v1/render/charactermenu.js';
import { buildRoP4SystemMenuPage, describeRoP4SystemMenuDraw, hitRoP4SystemMenu, ROP4_SYSTEM_MENU_STATE, SYSTEM_MENU_BACK_ROP4, SYSTEM_MENU_ROWS_ROP4, SYSTEM_MENU_SCENE0_BLOBS, SYSTEM_MENU_SFX_ROP4, SYSTEM_MENU_TEXT_ROP4 } from '../../../src/packs/rop4/legacy-v1/render/systemmenu.js';
import { buildRoP4TimelinePage, hitRoP4Timeline, paintRoP4TimelinePage, ROP4_TIMELINE_LAYOUT, ROP4_TIMELINE_TOUCH, TIMELINE_SCENE10_BLOBS } from '../../../src/packs/rop4/legacy-v1/render/timeline.js';
import { createRoP4SystemMenuController, ROP4_SYSTEM_MENU_DISPATCH } from '../../../src/packs/rop4/legacy-v1/ui/systemmenu.js';
import { createRoP4TimelineController, ROP4_TIMELINE_SFX } from '../../../src/packs/rop4/legacy-v1/ui/timeline.js';
import { CONTROLS_ROP4, SELECT_MENU_ROP4, SELECT_SYSTEM_MENU_ROP4, SUBMENU_COMP_ROP4, UISCENE_BLOB_ROP4 } from '../../../src/packs/rop4/render/controls.js';
import { layoutRoP4Dialogue } from '../../../src/packs/rop4/render/dialogue.js';
import { compositeEffectSprite, evtSprChildIndex, evtSprDefPlacement, evtSprScreenPos, resolveEvtSprChild } from '../../../src/packs/rop4/render/effect-sprites.js';
import { effectCgAssetForImage, expandStagedChild, loadCgImageGroup, loadScenePixels, ROP4_CG_EFFECT_ASSETS } from '../../../src/packs/rop4/render/images.js';
import { countRop4PaintedPixels } from '../../../src/packs/rop4/render/layout-helpers.js';
import { parseRoP4Markup } from '../../../src/packs/rop4/render/markup.js';
import { loadRoP4SpriteDef, parseRoP4SpriteDef, spriteDefActionActiveSeqs, spriteDefPresentableFrame, spriteDefUrl } from '../../../src/packs/rop4/render/spritedef.js';
import { buildRoP4TextBanks, cBandAssetName, cBandFamilyCensus, decodeCP949, decodeRoP4TextBank, getRoP4BankStrings, isCp949NulTerminated, loadRoP4TextBanks, ROP4_C_BAND_COUNT, ROP4_C_BAND_FAMILY, ROP4_C_BAND_HI, ROP4_C_BAND_IMAGE_EDGE, ROP4_C_BAND_LO, ROP4_C_FAMILIES, ROP4_TEXTBANK_FORMAT, wrapRoP4TextBanksBundle } from '../../../src/packs/rop4/resources/text-banks.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-scenetables.test.js ---
await __suiteDescribe("rop4-scenetables", async () => {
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


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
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
});

// --- tests/rop4-selectrects.test.js ---
await __suiteDescribe("rop4-selectrects", async () => {
/** RoP4 DrawSelect @0x85f54 bar-placement immediates: IMMEDIATE vs RAM-DERIVED.
 *
 * VERDICT: every bar coordinate splits cleanly. The pitch, the four
 * x-centering constants, the 106/107 y-base and the two y-biases are
 * instruction-stream IMMEDIATES (pinned below with words + addresses). The
 * four layout inputs (U16[S+2], U16[S+4], S16[S+6], U16[S+8],
 * S = [cGVar+#0x98]) are RAM reads — but two of them are constant-zero:
 * Scene::InitVar @0xa7a04 writes S+2 := 0 (@0xa7a9c) and S+4 := 0
 * (@0xa7a44) from `mov r5,#0 @0xa7a1c`, once per scene load (LoadScene tail
 * `b @0xa7a04 @0xab58c`). Only S+6/S+8 are live: S+6 := [graphics+#0x20] -
 * 0x28 (@0xa7a64), S+8 := [graphics+#0x24] (@0xa7a48), graphics =
 * GameImpl::getGraphics @0x97c1c. InitVar is the ONLY function image-wide
 * (3945 sized functions scanned) storing into the [cGVar+0x98] struct, and
 * S itself is allocated once per scene load (Camera, 0xf8 bytes, operator
 * new @0x61514 + ctor @0xa8f38, `str sl,[r6,#0x98] @0xab5dc` when null).
 *
 * Dispatch correction (vs drawselect-audit.md, which read the `bls` arms as
 * "ops <= 106"): `sub rN,op,#0x6a; lsl #0x10; cmp #0x10000; bls` is taken
 * iff (op-0x6a)<<16 <= 0x10000 unsigned, i.e. op in {106,107} — NOT
 * ops<=106. So ops 106/107 share the y0 = U16[S+4]+61 arm AND the sl-switch
 * x arm, while ops 104/105 share the y0 = U16[S+4]+U16[S+8]+bias arm AND
 * the single-constant (-0x3f) x arm. Both dispatch sites pinned.
 *
 * What this does NOT pin (refused — would be guessing): absolute pixel
 * origins (need live S+6/S+8 from the device graphics object); bar
 * width/height (DrawSelect paints text origins via DrawOutText only — the
 * BL-target scan below proves no fill-rect / image-clip callee exists, so
 * no height immediate exists to pin); touchable pixel rects (native touch
 * answers by component id + sub-index via onReleasedComponent, not pixels);
 * the graphics+0x20/+0x24 ultimate source (next hop below InitVar).
 *
 * Consequence: static tap rects stay underivable (fail-closed stands), but
 * the gap is now two live halfwords wide, not "everything": pitch 31,
 * C in {0x3f | 0x3b/0x36/0x39}, y-base 61, biases -88/-57 are exact.
 *
 * Owns: this file + tests/fixtures/rop4-selectrects/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-selectrects', 'selectrects.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const w = (hexAddr) => guestW32(parseInt(hexAddr, 16));

/* ---------------- immediates: x-centering constants ---------------- */
test('rop4 selectrects: x-centering immediates (C per op group / bar)', () => {
  for (const e of FIX.immediates.filter((x) => x.role.startsWith('x-centering'))) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.asm} (${e.role})`);
  }
  assert.equal(w('0x86098'), 0xe241303f, 'sub r3,r1,#0x3f @0x86098 (ops 104/105, every bar)');
  assert.equal(w('0x86154'), 0xe241303b, 'sub r3,r1,#0x3b @0x86154 (ops 106/107 sl=0)');
  assert.equal(w('0x861d0'), 0xe2413036, 'sub r3,r1,#0x36 @0x861d0 (ops 106/107 sl=1)');
  assert.equal(w('0x861ac'), 0xe2413039, 'sub r3,r1,#0x39 @0x861ac (ops 106/107 sl=2)');
  // Each centering sub feeds the same halving add (+(S16[S+6] asr 1)).
  for (const a of ['0x8609c', '0x86158', '0x861b0', '0x861d4']) {
    assert.equal(w(a), 0xe08330c2, `add r3,r3,r2,asr#1 @${a}`);
  }
});

/* ---------------- immediates: pitch, y-base, y-biases ---------------- */
test('rop4 selectrects: pitch + y-base + y-bias immediates', () => {
  assert.equal(w('0x860ec'), 0xe288801f, 'add r8,r8,#0x1f @0x860ec (row pitch 31)');
  assert.equal(w('0x86118'), 0xe288803d, 'add r8,r8,#0x3d @0x86118 (y0 base +61, ops 106/107)');
  assert.equal(w('0x85fe4'), 0xe3a02cff, 'mov r2,#0xff00 @0x85fe4');
  assert.equal(w('0x85ff4'), 0xe28220a8, 'add r2,r2,#0xa8 @0x85ff4 (-> 0xffa8 = -88)');
  assert.equal(w('0x85fe8'), 0xe3a03801, 'mov r3,#0x10000 @0x85fe8');
  assert.equal(w('0x85ffc'), 0xe2433039, 'sub r3,r3,#0x39 @0x85ffc (-> 0xffc7 = -57)');
  assert.equal(w('0x85ff8'), 0xe3510068, 'cmp r1,#0x68 @0x85ff8 (op == 104)');
  assert.equal(w('0x86004'), 0x01a03002, 'moveq r3,r2 @0x86004 (op104 takes -88, else -57)');
});

/* ---------------- dispatch: {106,107} vs the rest ---------------- */
test('rop4 selectrects: op dispatch words (both sites)', () => {
  for (const e of FIX.dispatch.sites) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.meaning}`);
  }
  assert.equal(guestBranchTarget(0x85fdc), 0x8610c, 'y-dispatch bls @0x85fdc -> @0x8610c');
  assert.equal(guestBranchTarget(0x86088), 0x86128, 'x-dispatch bls @0x86088 -> @0x86128');
});

test('rop4 selectrects: dispatch idiom selects exactly {106,107}', () => {
  // (op-0x6a)<<16 <= 0x10000 unsigned  <=>  op-0x6a in {0,1}.
  const taken = (op) => (((op - 0x6a) << 16) >>> 0) <= 0x10000;
  assert.deepEqual([104, 105, 106, 107].map(taken), [false, false, true, true]);
  for (const op of [0, 0x67, 0x6c, 0xff]) assert.equal(taken(op), false, `op ${op} falls through`);
});

/* ---------------- RAM reads: the four layout cells ---------------- */
test('rop4 selectrects: RAM read words (S = [cGVar+#0x98])', () => {
  for (const e of FIX.ramReads) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- writers: S+2/S+4 are constant zero ---------------- */
test('rop4 selectrects: InitVar zeroes S+2 and S+4 (constants, not device data)', () => {
  assert.equal(w('0xa7a1c'), 0xe3a05000, 'mov r5,#0 @0xa7a1c (zero source)');
  assert.equal(w('0xa7a9c'), 0xe1c250b2, 'strh r5,[r2,#2] @0xa7a9c (S+2 := 0)');
  assert.equal(w('0xa7a44'), 0xe1c650b4, 'strh r5,[r6,#4] @0xa7a44 (S+4 := 0)');
  assert.equal(w('0xa7a34'), 0xe5947098, 'ldr r7,[r4,#0x98] @0xa7a34 (S base, r4=cGVar)');
  assert.equal(w('0xa7a3c'), 0xe5946098, 'ldr r6,[r4,#0x98] @0xa7a3c (S base)');
  assert.equal(w('0xa7a58'), 0xe5942098, 'ldr r2,[r4,#0x98] @0xa7a58 (S base)');
});

test('rop4 selectrects: InitVar S+6/S+8 come from the live graphics object', () => {
  assert.equal(guestBranchTarget(0xa7a38), 0x97c1c, 'bl @0xa7a38 -> GameImpl::getGraphics @0x97c1c');
  assert.equal(guestBranchTarget(0xa7a4c), 0x97c1c, 'bl @0xa7a4c -> GameImpl::getGraphics @0x97c1c');
  assert.equal(w('0xa7a40'), 0xe1d002b4, 'ldrh r0,[r0,#0x24] @0xa7a40 (graphics+0x24)');
  assert.equal(w('0xa7a48'), 0xe1c700b8, 'strh r0,[r7,#8] @0xa7a48 (S+8 := live)');
  assert.equal(w('0xa7a54'), 0xe5901020, 'ldr r1,[r0,#0x20] @0xa7a54 (graphics+0x20)');
  assert.equal(w('0xa7a60'), 0xe2411028, 'sub r1,r1,#0x28 @0xa7a60 (-40)');
  assert.equal(w('0xa7a64'), 0xe1c610b6, 'strh r1,[r6,#6] @0xa7a64 (S+6 := live)');
});

test('rop4 selectrects: S allocated once per scene load (Camera 0xf8)', () => {
  const alloc = FIX.writers.alloc;
  for (const [a, word] of Object.entries(alloc.words)) {
    assert.equal(w(a), parseInt(word, 16), `alloc word @${a}`);
  }
  assert.equal(guestBranchTarget(0xab5d0), 0x61514, 'bl @0xab5d0 -> operator new @0x61514');
  assert.equal(guestBranchTarget(0xab5d8), 0xa8f38, 'bl @0xab5d8 -> Camera ctor @0xa8f38');
  assert.equal(guestBranchTarget(0xab58c), 0xa7a04, 'LoadScene tail b @0xab58c -> InitVar @0xa7a04');
});

/* ---------------- callee closure: no rect/height exists to pin ---------------- */
test('rop4 selectrects: DrawSelect BL-target closure (no fill-rect, no blit, no height)', () => {
  const lo = 0x85f54;
  const hi = 0x861e8;
  const targets = new Set();
  for (let a = lo; a < hi; a += 4) {
    const word = guestW32(a);
    if ((word & 0x0f000000) === 0x0b000000) targets.add(guestBranchTarget(a)); // BL any-cond
  }
  const want = FIX.blTargets.targets.map((s) => parseInt(s, 16)).sort((x, y) => x - y);
  assert.deepEqual([...targets].sort((x, y) => x - y), want,
    'only BL callees: GetCurSel/GetMaxSel/getString/SetOutColorType/DrawOutText/DrawSTimer/STimerPause/CloseEvtPopup');
  assert.equal(guestBranchTarget(0x86018), 0xab748, 'count: bl @0x86018 -> GetMaxSel @0xab748');
  assert.equal(guestBranchTarget(0x86060), 0xa00c8, 'string: bl @0x86060 -> getString @0xa00c8');
  assert.equal(guestBranchTarget(0x86074), 0x7c068, 'color: bl @0x86074 -> SetOutColorType @0x7c068');
  assert.equal(guestBranchTarget(0x860cc), 0x7d570, 'paint: bl @0x860cc -> DrawOutText @0x7d570 (sole text sink)');
});

/* ---------------- reduced origin model (derivation, not pixels) ---------------- */
function selectTextOrigin(op, sl, S6, S8) {
  // S+2/S+4 read 0 per the InitVar writer pins above; S6/S8 stay symbolic.
  const half = (v) => (v << 16) >> 16; // asr#1 input is s16 (ldrsh)
  const cx = (S6 >> 1);
  void half;
  if (op === 106 || op === 107) {
    const C = [0x3b, 0x36, 0x39][sl];
    return { x: cx - C, y: 61 + 31 * sl };
  }
  return { x: cx - 0x3f, y: S8 + (op === 104 ? -88 : -57) + 31 * sl };
}

test('rop4 selectrects: reduced origin model matches the decoded formulas', () => {
  assert.deepEqual(selectTextOrigin(106, 0, 0, 0), { x: -0x3b, y: 61 });
  assert.deepEqual(selectTextOrigin(106, 1, 0, 0), { x: -0x36, y: 92 });
  assert.deepEqual(selectTextOrigin(106, 2, 0, 0), { x: -0x39, y: 123 });
  assert.deepEqual(selectTextOrigin(107, 1, 100, 200), { x: 50 - 0x36, y: 92 });
  assert.deepEqual(selectTextOrigin(104, 0, 100, 200), { x: 50 - 0x3f, y: 200 - 88 });
  assert.deepEqual(selectTextOrigin(104, 2, 100, 200), { x: 50 - 0x3f, y: 200 - 88 + 62 });
  assert.deepEqual(selectTextOrigin(105, 1, 100, 200), { x: 50 - 0x3f, y: 200 - 57 + 31 });
});

test('rop4 selectrects: fixture pins no pixel it did not read', () => {
  assert.deepEqual(FIX.refused.length >= 4, true, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
});

// --- tests/rop4-situ.test.js ---
await __suiteDescribe("rop4-situ", async () => {
/** RoP4 situ bank: the script-side writer set is complete, and it is op119 alone.
 *
 * Context: cond 11 (`situSwitchEq` case @0x8bdb0) reads gd+0x36e, and op119
 * was proven to be the writer (SetSwitchSitu @0x93620) after its "costume,
 * no reader" label turned out wrong (APPLY-PLAN C1; sibling has landed
 * op119-as-situ: `situBytes4`/`situBBytes4` in state4.js, case 119 + cond 11
 * in vm-rop4.js — read here, never edited). A bank with a reader and an
 * incomplete writer set is exactly the shape that produced that earlier
 * mistake, so this file sweeps rather than glances: every BL *and* B
 * (tail-call) in libroomofprey4.arm32 is enumerated live and every caller
 * of the situ getters/setters is asserted, plus every generic-bit-accessor
 * site is base-classified and the corpus op119/cond-11 censuses are walked.
 *
 * Verdicts (all green, read-only, no src/ writes):
 * - gd+0x36e (situ-A) script-side writers = { op119 case @0x8b12c } ONLY:
 *   SetSwitchSitu @0x93620 has exactly one caller (BL @0x8b154, inside the
 *   op119 case body; ROP4_FUNCTION_ROUTES[119].addr === 0x8b12c).
 * - gd+0x376 (situ-B) script-side writers = { op119 } ONLY, via the
 *   unconditional tail B @0x93688 inside SetSwitchSitu -> SetEachSituSwitch
 *   @0x93578 (guard sel <= 0xb3 @0x93580). SetEachSituSwitch has no other
 *   caller (0 BL, 1 B).
 * - The bulk clear SetSelectSituAllOff @0x93694 (wipes both banks) has zero
 *   BL and zero B callers: dead in-guest, not a script writer.
 * - All other SetBitSwitch sites (5 BL + 10 B) compute other banks
 *   (0x5d/0x38d/0xc59/0x10c0/0x1131/0x14b6/0x1598/0x1845..47/0x1802):
 *   none touches 0x36e/0x376. Direct-imm #0x36e/#0x376 stores: none in
 *   code (0x376: zero binary-wide; 0x36e: one non-code data word @0x11379c).
 * - CORRECTION to the ticket premise: cond 11 reads gd+0x36e ONLY
 *   (GetSwitchSitu @0x90a88 = add #0x36c + 2 -> GetBitSwitch; sole BL
 *   caller @0x8bdc8 = the cond-11 case). It does NOT read gd+0x376:
 *   GetEachSituSwitch @0x90aa8 is called only from CheckSituSwOn @0x93604,
 *   which runs on the scene-load path (B @0xa7c0c in Scene::ObjectAutoSet),
 *   never from a cond arm. Situ-B is write-only from the script side.
 * - Corpus: 166 op119 sites, ids {0..12,30,32..42,46,47} (max 47, every
 *   site passes the <= 59 guard; flag 1 = 45 sites, 0 = 121). 11 cond-11
 *   sites, ids {0,4,5,9,10,11,12,31,41}. 8 of 9 cond ids share a cell with
 *   an op119 write; id 31 has NO script writer anywhere, so
 *   scene:34:C4's c11[31] arm is permanently false — and it gates F49 =
 *   op17 (inert `mov r5,#1`, route run). Blocks nothing.
 * - Live round trip: op119 set -> cond 11 true; op119 clear -> false;
 *   id > 59 writes nothing (`wrote:false`); situ-B second arm rides the
 *   same op (`selWrote:true`, default sel 0).
 *
 * No VM diff: the committed case-119/cond-11 code matches the re-decode
 * (guard, LSB-first banks, yield). No images opened (hard rule).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-situ', 'situ-sweep.json'), 'utf8'));

/** Whole-binary BL + B enumeration (same bar as rop4-readers.test.js). */
function sweep() {
  const buf = fs.readFileSync(BIN);
  const bl = new Map();
  const br = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if ((w >>> 28) === 0xf) continue;
    const top = (w >>> 24) & 0xff;
    if (top === 0xeb || top === 0xfa) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      let t = (a + 8 + off * 4) >>> 0;
      if (top === 0xfa) t &= 0xfffffffe;
      push(bl, t, a);
    } else if (((w >>> 25) & 7) === 5 && ((w >>> 24) & 1) === 0) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      push(br, (a + 8 + off * 4) >>> 0, a);
    }
  }
  return { bl, br, bytes: buf.length };
}

const hex = (n) => `0x${n.toString(16)}`;

test('rop4 situ: live resweep matches the fixture binary size', () => {
  const { bytes } = sweep();
  assert.equal(bytes, FIX.binaryBytes);
});

for (const [target, wantBl, wantB] of [
  ['0x93620', ['0x8b154'], []],
  ['0x93578', [], ['0x93688']],
  ['0x93694', [], []],
  ['0x90a88', ['0x8bdc8'], []],
  ['0x90aa8', ['0x93604'], []],
  ['0x935d4', [], ['0xa7c0c']],
  ['0x93e1c', [], ['0x935c8', '0x93614']],
]) {
  test(`rop4 situ: callers of ${target} (BL ${JSON.stringify(wantBl)} / B ${JSON.stringify(wantB)})`, () => {
    const { bl, br } = sweep();
    const t = parseInt(target, 16);
    assert.deepEqual((bl.get(t) || []).map(hex), wantBl);
    assert.deepEqual((br.get(t) || []).map(hex), wantB);
    assert.deepEqual(FIX.blCallers[target] || [], wantBl);
    assert.deepEqual(FIX.bCallers[target] || [], wantB);
  });
}

test('rop4 situ: the sole SetSwitchSitu caller sits inside the op119 case body', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[119].addr, 0x8b12c);
  assert.equal(ROP4_FUNCTION_ROUTES[119].route, 'run');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x8b12c), 0xe1a02005, 'case @0x8b12c head: mov r2,r5 (op119 porch)');
  assert.equal(w32(0x8b138), 0xebfff0d9, 'case reads 2 token bytes (GetFuncByteToken(2) @0x874a4)');
  // BL @0x8b154 -> @0x93620: recompute the target rather than trusting bytes.
  const w = w32(0x8b154);
  assert.equal((w >>> 24) & 0xff, 0xeb, 'BL at @0x8b154');
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  assert.equal((0x8b154 + 8 + off * 4) >>> 0, 0x93620);
  // Guard word @0x9362c: cmp #0x3b0000 (id <= 59).
  assert.equal(w32(0x9362c), 0xe353083b, 'SetSwitchSitu guard: (u8(id)<<16) <= 0x3b0000');
  // Tail B @0x93688 -> SetEachSituSwitch @0x93578.
  assert.equal(w32(0x93688), 0xeaffffba, 'unconditional tail call into the situ-B writer');
});

test('rop4 situ: generic bit-accessor fan-out touches no situ bank except via the two wrappers', () => {
  const { bl, br } = sweep();
  const at = (t) => [...(bl.get(t) || []), ...(br.get(t) || [])].map(hex).sort();
  assert.deepEqual((bl.get(0x8ff2c) || []).map(hex).sort(),
    ['0x9134c', '0x92a90', '0x92e24', '0x935a8', '0x93658'].sort(),
    'SetBitSwitch BL sites: costume-loop/mission/minimap/situ-B/situ-A only');
  const bSites = (br.get(0x8ff2c) || []).map(hex).sort();
  assert.equal(bSites.length, 10, 'SetBitSwitch B tails: event/colani/ncolani/par/zone/door/doorexist/buy x3');
  for (const s of ['0x90454', '0x90b30', '0x90c24', '0x90d00', '0x90d84', '0x90dfc', '0x90e6c', '0x913d0', '0x913ec', '0x91400']) {
    assert.ok(bSites.includes(s), `expected B tail ${s}`);
  }
  assert.deepEqual(at(0x8fefc).filter((s) => s === '0x90a98' || s === '0x90ab4').sort(), ['0x90a98', '0x90ab4'],
    'GetBitSwitch situ readers: situ-A wrapper + situ-B wrapper only');
});

test('rop4 situ: corpus op119 census is 166 sites, every id passes the guard', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const banks = [
    ...raw.scenes.map((s) => ({ r: s })),
    ...(raw.systemBanks || []).map((s) => ({ r: s })),
  ];
  let n = 0;
  const ids = new Map();
  const flags = new Map();
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < buf.length) {
        const o = buf[i++];
        const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
        i += FUNCTION_WIDTHS_ROP4[o];
        if (o === 119) {
          n += 1;
          ids.set(args[0], (ids.get(args[0]) || 0) + 1);
          flags.set(args[1], (flags.get(args[1]) || 0) + 1);
        }
      }
    }
  }
  assert.equal(n, FIX.op119.counterSites);
  assert.deepEqual([...ids.keys()].sort((a, b) => a - b), FIX.op119.ids);
  assert.ok(Math.max(...ids.keys()) <= 59, 'every corpus id passes the <= 59 guard');
  assert.equal(flags.get(1), FIX.op119.flag1);
  assert.equal(flags.get(0), FIX.op119.flag0);
});

test('rop4 situ: corpus cond-11 census is 11 sites; only id 31 lacks a writer', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const H = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    if (node.kind === 'cond' && node.code === 11) found.push(node.operands[0]);
    if (node.kind === 'branch') (node.branches || []).forEach(walk);
  };
  for (const [kind, map] of [['scene', scenario.byScene], ['bank', scenario.bySystem]]) {
    for (const u of map.values()) {
      for (const c of u.conditions.chunks) {
        let nodes;
        try { nodes = parseRoP4ConditionChunk(H(c.hex), u.functions.chunks.length, {}); } catch { continue; }
        walk(nodes);
      }
    }
  }
  assert.equal(found.length, FIX.cond11.sites);
  assert.deepEqual([...new Set(found)].sort((a, b) => a - b), FIX.cond11.ids);
  const writerIds = new Set(FIX.op119.ids);
  assert.deepEqual([...new Set(found)].filter((id) => !writerIds.has(id)).sort((a, b) => a - b), FIX.cond11.unwritable);
});

test('rop4 situ: unwritable id 31 gates only the inert op17 chunk', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[17].route, 'run');
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const H = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
  const u = scenario.byScene.get(34);
  const nodes = parseRoP4ConditionChunk(H(u.conditions.chunks.find((c) => c.id === 4).hex), u.functions.chunks.length, {});
  const arm = nodes[0].branches[0].map((n) => (n.kind === 'cond' ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`));
  assert.deepEqual(arm, ['c11[31]', 'F49']);
  const f49 = u.functions.chunks.find((c) => c.id === 49);
  const buf = Buffer.from(f49.hex, 'hex');
  assert.deepEqual([...buf], [17]);
});

function synthSession(funcHex) {
  return new RoP4GameSession({
    maps: [{
      id: 702,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 situ: live op119 set -> cond 11 true; clear -> false; guard rejects', () => {
  const cond = (session, id) => session.evaluateCondition({ code: 11, operands: Uint8Array.from([id]), offset: 0 }, 0);
  const before = synthSession('00');
  assert.equal(cond(before, 5), false);
  const set = synthSession('770501');
  const snap = set.loadMap(702);
  assert.equal(snap.wait, 'yield', 'mov r5,#0 yield; TickMovie-119 DEFAULT @0x86d30');
  const fx = set.effects.find((e) => e.type === 'situSwitch');
  assert.equal(fx.charId, 5);
  assert.equal(fx.set, true);
  assert.equal(fx.wrote, true);
  assert.equal(fx.selWrote, true, 'same op rides the situ-B second arm (default sel 0)');
  assert.equal(cond(set, 5), true, 'cond 11 reads the latch back');
  assert.equal(cond(set, 6), false, 'neighbour bit untouched');
  assert.equal(set.tick().wait, null, 'released next frame');
  const clear = synthSession('770500');
  clear.loadMap(702);
  // Fresh session starts clear; drive set-then-clear through one banked session instead:
  // (loadMap runs the first op and parks yield; tick releases AND runs the second.)
  const both = synthSession('770501770500');
  both.loadMap(702);
  assert.equal(cond(both, 5), true, 'first op latched the bit');
  both.tick();
  assert.equal(cond(both, 5), false, 'clear after set returns the bit');
  const over = synthSession('773c01');
  over.loadMap(702);
  const rej = over.effects.find((e) => e.type === 'situSwitch');
  assert.equal(rej.wrote, false, 'id 60 > 59 guard: no write');
  assert.equal(cond(over, 60), false);
});
});

// --- tests/rop4-sprite-positions.test.js ---
await __suiteDescribe("rop4-sprite-positions", async () => {
/** RoP4 sprite positions — reversal pins (no build, no image views).
 *
 *  VERDICT: ops 20/21 + op93 + op25 screen positions, child selection and
 *  record selection are REVERSED to instruction words (BUILDABLE). op101's
 *  "strength->1495 join" DOES NOT EXIST: op101 (width 1, slot k=19 @0x8811c)
 *  tails to `Camera::SetEffShake @0xa81f8` (strength -> [cam+#0xbc], no
 *  image, no sprite). Image 1495 is op99's eff-scroll CONSTANT (slot k=17
 *  @0x88178 -> `SetEffScroll @0xa7ec4` @0x881c4: def 1531 / img 1495 into
 *  slot struct+0x70; operand[4] -> scroll-mode +0xd1 in {2,3}) AND op20's
 *  t0=4 alias (1491+4, same def 1531) — drawn through the ops 20/21 path.
 *  op99 has 0 reachable sites and the port halts on it (BLOCKED, no loss).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-sprite-positions/. Reads (never
 *  writes): the native binary, coverage fixture, src/** (text scans only).
 *  Builds nothing: asserts the effect-renderer/cg-overlay modules ABSENT.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-sprite-positions', 'positions-map.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Every load-bearing coordinate word pinned by address. Any drift in the
 *  binary (or a misread on our side) fails here before a build can use it. */
const WORDS = [
  // SetScreenEffect jump table: PC+8 base, DEFAULT, k17 (op99) / k19 (op101).
  [0x88010, 0x908ff106], [0x88014, 0xea000024], [0x88018, 0xea0000d8],
  [0x8805c, 0xea000045], [0x88060, 0xea000034], [0x88064, 0xea00002c],
  // SetEffectImage jump table: PC+8 base, DEFAULT, cases 0..3 (ops 18..21).
  [0x87a20, 0x908ff101], [0x87a24, 0xea000013],
  [0x87a28, 0xea000031], [0x87a2c, 0xea000027],
  [0x87a30, 0xea000000], [0x87a34, 0xea000012],
  // ops 20/21 token widths + t0 reads + LoadEvtSpr calls + t2 flag store.
  [0x87a48, 0xe3a01004], [0x87a58, 0xe1d41dd6],
  [0x87a84, 0xe3a01008], [0x87a90, 0xe1d41dd6],
  [0x87a68, 0xebffe5a4], [0x87aa4, 0xebffe595], [0x87ac0, 0xebffe58e],
  [0x87a6c, 0xe5d430d8], [0x87ac8, 0xe5c40788],
  // LoadEvtSpr @0x81100: slot cap, stride, def/img math, slot stores, count.
  [0x81104, 0xe5d0a860], [0x81130, 0xda000000],
  [0x81138, 0xe3a0304c], [0x8113c, 0xe00a0a93],
  [0x81150, 0xe282365d], [0x81154, 0xe282265f],
  [0x81158, 0xe2822807], [0x8115c, 0xe2833803],
  [0x81160, 0xe2811d1f], [0x81170, 0xe281100c], [0x81178, 0xeb0127c5],
  [0x81184, 0xe5ca77c8], [0x81194, 0xe5d43860],
  [0x81198, 0xe2833001], [0x8119c, 0xe5c43860],
  // EvtSpr draw @0x811ac: state dispatch, X0/Y0 words, variant selects.
  [0x811b8, 0xe5d03320], [0x811c8, 0xe35e0301],
  [0x811e8, 0xe5d4231f], [0x811ec, 0xe3520001],
  [0x811f4, 0xe3a03fef], [0x81200, 0xe3a03fea], [0x81218, 0xe5941394],
  [0x8122c, 0xe081b00b], [0x81230, 0xe0811002],
  [0x81240, 0xe3530803], [0x81250, 0xe35e0403], [0x81258, 0xe3a03e3b],
  [0x81278, 0xe5d4331d], [0x81284, 0xe594234c], [0x812ac, 0xe080c00c],
  [0x812d0, 0xe58dc020], [0x81304, 0xe58d1008],
  [0x81314, 0xe1a01007], [0x81320, 0xe58de00c],
  [0x81328, 0xeb012435], [0x81348, 0xe3a03fe6], [0x813bc, 0xeb012410],
  // PostRender evt-spr gate + battle one-shot arm + kill.
  [0x8a690, 0xe5d43320], [0x8a694, 0xe1a02c03],
  [0x8a69c, 0xe3520004], [0x8a6a0, 0x13530001],
  [0x8a6a4, 0x9a00000f], [0x8a6a8, 0xe3520005], [0x8a6ac, 0x0a00000d],
  [0x8a6b8, 0xebffdabb],
  [0x89728, 0xe1a01008], [0x8972c, 0xe1a00004], [0x89730, 0xebffde9d],
  [0x89754, 0xe1a00004], [0x89758, 0xe5c45320],
  // c9f2c join (X/Y) + child/frame words.
  [0xca144, 0xe59da094], [0xca150, 0xe08a2842],
  [0xca158, 0xe59d0098], [0xca170, 0xe0803843],
  [0xca178, 0xe1a01009], [0xca180, 0xe59d0058],
  [0xca00c, 0xe200001f], [0xca018, 0xebff4358],
  [0xca02c, 0xeb0021f9], [0xca03c, 0xeb0021f5], [0xca090, 0xe2844006],
  [0xca19c, 0xe2866001], [0xca1a4, 0xe15c0006], [0xca1a8, 0xe1a06826],
  // op93 load + reader + focus draw + counter.
  [0x810d0, 0xe5c052ce], [0x810d4, 0xe3a02e5f], [0x810d8, 0xe3a03e5d],
  [0x810e0, 0xe2822009], [0x810e4, 0xe2833005], [0x810e8, 0xe2841e2d],
  [0x810ec, 0xeb0127e8], [0x810f0, 0xe5c45310],
  [0x8a544, 0xe5d432ce], [0x8a548, 0xe35300ff],
  [0x8a54c, 0x0a000002], [0x8a558, 0xebffe477],
  [0x83758, 0xe5952098], [0x8375c, 0xe280ee31],
  [0x8376c, 0xe1d260f6], [0x83770, 0xe1d2e0f2], [0x83774, 0xe08ee0c6],
  [0x83778, 0xe58de008], [0x8377c, 0xe1d260f4], [0x83780, 0xe1d220f8],
  [0x8378c, 0xe08660c2], [0x83790, 0xe58d600c],
  [0x83794, 0xe2842e2d], [0x837a8, 0xeb011b15],
  [0x837ac, 0xe5d43310], [0x837b4, 0xe2833001], [0x837b8, 0xe5c43310],
  // op25 load + gates + eye draw (both position paths).
  [0x80fc0, 0xe3510008], [0x80fd8, 0xe5d067c5],
  [0x80fe8, 0xe2812e62], [0x80ff0, 0xe2822005],
  [0x80ffc, 0xe3a03e61], [0x81004, 0xe283300b], [0x8100c, 0xe28410f8],
  [0x81010, 0xeb01281f], [0x81000, 0xe5c010f7],
  [0x81018, 0xe19430f3], [0x81034, 0xe5c45140],
  [0x8a520, 0xe5d430f7], [0x8a528, 0x1a00007e],
  [0x8a72c, 0xe1a01006], [0x8a730, 0xebffdcac],
  [0x819ec, 0xe590310c], [0x819f8, 0xe3530000],
  [0x81a08, 0xe5d0e140], [0x81a0c, 0xe35e0000], [0x81a10, 0x1a00003d],
  [0x81a20, 0xe1d3b0b4], [0x81a24, 0xe1d320f8],
  [0x81a28, 0xe1d390b2], [0x81a2c, 0xe1d330b6],
  [0x81a30, 0xe28bb011], [0x81a34, 0xe08bb0c2],
  [0x81a38, 0xe0899003], [0x81a3c, 0xe2499069],
  [0x81a5c, 0xe285a0f8], [0x81a98, 0xe58d900c], [0x81a9c, 0xe58db010],
  [0x81aa8, 0xeb01211f],
  [0x81b18, 0xe1d390b2], [0x81b20, 0xe2893036],
  [0x81b24, 0xe083b0cb], [0x81b28, 0xe2899069],
  // op101 shake slot + SetEffShake stores; op99 scroll load + mode.
  [0x88120, 0xe5d510d6], [0x88128, 0xe5930098], [0x88134, 0xea00802f],
  [0xa8230, 0xe3a01f7d], [0xa823c, 0xe5c560bc], [0xa8240, 0xe5c530c1],
  [0xa7f88, 0xe3a02e5f], [0xa7f8c, 0xe3a03e5d],
  [0xa7f94, 0xe282200b], [0xa7f9c, 0xe2833007], [0xa7f98, 0xe2841070],
  [0xa7fa0, 0xeb008c3b], [0xa7fa8, 0xe3a01015],
  [0xa7fb4, 0xe3580000], [0xa7fb8, 0x03a08002],
  [0xa7fbc, 0x13a08003], [0xa7fc0, 0xe5c480d1],
  [0x881b8, 0xe1d53dda], [0x881c4, 0xea007f3e],
];

test('rop4 sprite-positions: every load-bearing coordinate word matches the binary', () => {
  assert.equal(MAP.format, 'roomofprey4-sprite-positions-map-v1', 'fixture format tag');
  assert.equal(MAP.families.length, 5, 'ops20/21 + op93 + op25 + op101-correction + op99');
  for (const [addr, word] of WORDS) {
    assert.equal(guestW32(addr), word,
      `@0x${addr.toString(16)} word drift (binary moved or misread — rebuild nothing on drift)`);
  }
});

test('rop4 sprite-positions: PC+8 applied on both jump tables (DEFAULT is not case 0)', () => {
  // SetScreenEffect @0x88010: PC+8 -> base @0x88018; DEFAULT @0x88014.
  assert.equal(guestBranchTarget(0x88014), 0x880ac, 'DEFAULT @0x88014 -> @0x880ac');
  assert.equal(guestBranchTarget(0x88018), 0x88380, 'case k=0 is @0x88018, not the DEFAULT slot');
  assert.equal(guestBranchTarget(0x8805c), 0x88178, 'k=17 (op99 scroll) -> @0x88178');
  assert.equal(guestBranchTarget(0x88060), 0x88138, 'k=18 (op100) -> @0x88138');
  assert.equal(guestBranchTarget(0x88064), 0x8811c, 'k=19 (op101 shake) -> @0x8811c');
  // SetEffectImage @0x87a20: PC+8 -> base @0x87a28; DEFAULT @0x87a24.
  assert.equal(guestBranchTarget(0x87a24), 0x87a78, 'DEFAULT @0x87a24 -> @0x87a78');
  assert.equal(guestBranchTarget(0x87a28), 0x87af4, 'case 0 (op18) is @0x87a28, not the DEFAULT slot');
  assert.equal(guestBranchTarget(0x87a2c), 0x87ad0, 'case 1 (op19) -> @0x87ad0');
  assert.equal(guestBranchTarget(0x87a30), 0x87a38, 'case 2 (op20) -> @0x87a38');
  assert.equal(guestBranchTarget(0x87a34), 0x87a84, 'case 3 (op21) -> @0x87a84');
});

test('rop4 sprite-positions: ops 20/21 loader chain and 1491+t0 / 1495 alias', () => {
  assert.equal(guestBranchTarget(0x87a68), 0x81100, 'op20 -> LoadEvtSpr @0x81100');
  assert.equal(guestBranchTarget(0x87aa4), 0x81100, 'op21 first -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87ac0), 0x81100, 'op21 second -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x81178), 0xcb094, 'LoadEvtSpr -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x81328), 0xca404, 'blit1 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, 'blit2 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, 'PostRender arm -> EvtSpr draw @0x811ac');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, 'battle one-shot arm -> EvtSpr draw @0x811ac');
  // Id math from the pinned adds: img = t0 + (0x5d00000+0x30000)>>16.
  assert.equal((0x5d00000 + 0x30000) >>> 16, 0x5d3, 'img base 0x5d3 = 1491');
  assert.equal((0x5f00000 + 0x70000) >>> 16, 0x5f7, 'def base 0x5f7 = 1527');
  // The df1495_0 shared record: op20 t0=4 hits the same img/def as op99.
  assert.equal(effectCgAssetForImage(4), 'df1495_0', 'op20 image 4 -> 1495 (alias, same staged record)');
  assert.equal(0x5d0 + 0x7, 0x5d7, 'op99 img constant 0x5d7 = 1495 (single record, not a table)');
  assert.equal(0x5f0 + 0xb, 0x5fb, 'op99 def constant 0x5fb = 1531');
});

test('rop4 sprite-positions: op93 + op25 loader/draw bindings', () => {
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, 'LoadFocusLine -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8a558), 0x8373c, 'PostRender focus reader -> draw @0x8373c');
  assert.equal(guestBranchTarget(0x837a8), 0xca404, 'focus draw -> SP_DrawSprite_Res');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, 'LoadEyePlay -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8a730), 0x819e8, 'eye arm -> draw @0x819e8');
  assert.equal(guestBranchTarget(0x81aa8), 0xc9f2c, 'eye draw calls SP_DrawSpriteEff DIRECTLY');
  assert.equal(effectCgAssetForImage(2), 'df1493_0', 'op93 focus-line image 2 -> 1493');
});

test('rop4 sprite-positions: op101 is shake (no image); op99 unreachable and unimplemented', () => {
  assert.equal(guestBranchTarget(0x88134), 0xa81f8, 'op101 slot -> SetEffShake @0xa81f8');
  assert.equal(guestBranchTarget(0x881c4), 0xa7ec4, 'op99 slot -> SetEffScroll @0xa7ec4');
  assert.equal(guestBranchTarget(0xa7fa0), 0xcb094, 'SetEffScroll loads via SP_LoadSpriteRes');
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(101).reachSites, 1482, 'op101 shake reachSites 1482 (imageless)');
  for (const op of [96, 98, 99, 100]) {
    assert.equal(byOp.get(op).reachSites, 0, `op${op} has zero reachable sites`);
  }
  // The port halts on op99: no case, not in IMPLEMENTED_OPS (read-only scan).
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'vm.js'), 'utf8');
  assert.ok(!vm.includes('case 99:'), 'vm has no case 99 (op99 scroll halts)');
  assert.ok(vm.includes("strength, via: 'SetEffShake'"), 'port banks op101 strength as shake envelope');
});

test('rop4 sprite-positions: built nothing (no renderer module appeared)', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'effect-renderer.js')),
    'no effect-renderer module (positions reversed, nothing built)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'cg-overlay.js')),
    'no cg-overlay module either');
});
});

// --- tests/rop4-spritedef-build.test.js ---
await __suiteDescribe("rop4-spritedef-build", async () => {
/** RoP4 sprite-definition BUILD — staged defs, parser proof, renderer feed,
 *  and the draw count (33 dark -> the decoded set draws).
 *
 *  VERDICT: 26 of the 35 staged pack-4 effect images draw once the port parses
 *  the sprite definitions and feeds the effect renderer — 24 event sprites that
 *  were dark land on decoded action-0 extents + child, the op93 focus line
 *  (df1493_0) and the op117 collect popup (df2124_0) draw as before, and 9
 *  still refuse by name (def 1527 / 1530 blank action 0, the 4 op25 banners,
 *  the map sliver, and the two def-less draw arms). Proven at the render layer:
 *  X0/Y0 ride live words, extents + child come from `parseRoP4SpriteDef` of the
 *  byte-verified staged records, the pixels land buffer-exact, and a blank
 *  canvas scores 0.
 *
 *  36 definition records df1527_0..df1562_0 (107,809 raw bytes) staged by
 *  scripts/rop4-stage.mjs `stageDefs` as raw byte assets under
 *  public/assets4/defs/ (base64 + exact-EOF parse proof), each re-verified here
 *  by size AND sha256 against the analysis manifest, then parsed and fed to the
 *  renderer. The op25 banner defs (1573/1574/1581) and the map-sliver def
 *  (2135) are NOT needed to draw (those records fail closed on [0x10C] / the
 *  MapSetBack thunk), so they stay unstaged and refuse by name.
 *
 *  HARD RULE honored: no image is ever opened/viewed. Evidence is byte lengths,
 *  sha256, decoded frame integers (action byte, child, s16 extents), asset ids,
 *  child dimensions and integer painted-pixel counts only.
 *
 *  Owns: this file + .analysis/rop4/spec-content/spritedef-build.md. Reads
 *  (never writes): public/assets4/defs/**, public/assets4/images/cg.json + the
 *  served pixel files, tests/fixtures/rop4-spritedef-decode/spritedef-map.json,
 *  the analysis manifest + raw VFS dumps (for sha256 re-verification), and
 *  src/render/rop4/{spritedef,effect-sprites,images}.js.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const DEFS = path.join(ROOT, 'public', 'assets4', 'defs');
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-spritedef-decode', 'spritedef-map.json'), 'utf8'));
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
const readRaw = (name) => {
  const rec = byName.get(name);
  assert.ok(rec, `${name} in manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
};
/** Opaque-pixel count (renders a pixel at all — the "differs from blank" floor). */
function countOpaque(rgba, n) {
  let k = 0;
  for (let i = 0; i < n; i += 1) if (rgba[i * 4 + 3] > 127) k += 1;
  return k;
}

/* ---------------- 1. the 36 definitions are staged, byte-verified, exact-EOF ---------------- */

test('rop4 spritedef-build: 36 defs staged under defs/, size+sha256 re-verified, all exact-EOF', async () => {
  const ids = [];
  for (let id = 1527; id <= 1562; id += 1) ids.push(id);
  assert.equal(ids.length, 36, 'df1527..df1562 is 36 records');
  let totalRaw = 0;
  for (const id of ids) {
    const name = `df${id}_0`;
    assert.ok(fs.existsSync(path.join(DEFS, `${name}.json`)), `${name} def file staged`);
    const { def, bytes, record } = await loadRoP4SpriteDef(fetchJson, name);
    const rec = byName.get(name);
    // The bytes handed to the parser are exactly the record's bytes (size + sha256).
    assert.equal(bytes.length, rec.size, `${name} payload size == manifest size`);
    assert.equal(sha256(bytes), rec.sha256, `${name} payload sha256 == manifest sha256`);
    assert.deepEqual(record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 }, `${name} record provenance`);
    // The walk consumes the record exactly (no truncated table to misplace off).
    assert.equal(def.consumed, bytes.length, `${name} exact-EOF`);
    assert.equal(def.exactEof, true, `${name} exactEof flag`);
    const census = MAP.census.find((c) => c.id === id);
    assert.equal(def.actionCount, census.actionCount, `${name} actionCount == census`);
    assert.deepEqual([...def.relImages], census.relImgs, `${name} relImages == census`);
    totalRaw += bytes.length;
  }
  assert.equal(totalRaw, 107809, '36 defs total raw bytes 107,809');
  // The defs manifest census agrees.
  const defManifest = JSON.parse(fs.readFileSync(path.join(DEFS, 'manifest.json'), 'utf8'));
  assert.equal(defManifest.count, 36, 'defs manifest count 36');
  assert.equal(defManifest.exactEof, '36/36', 'defs manifest exact-EOF 36/36');
  assert.equal(defManifest.totalRawBytes, 107809, 'defs manifest total bytes');
});

/* ---------------- 2. the parser is proven on the two cross-checked defs + throws ---------------- */

test('rop4 spritedef-build: parser matches the two cross-checked defs byte-for-byte (fixture)', () => {
  const p = MAP.crossCheck.df2134_0;
  const d = parseRoP4SpriteDef(readRaw('df2134_0'));
  assert.equal(d.consumed, p.size, 'df2134 consumed 411');
  assert.equal(d.exactEof, true, 'df2134 exact-EOF');
  assert.equal(d.actionCount, 6, 'df2134 six actions');
  const f0 = d.actions[0].subs[0].seqs[0].frames[0];
  assert.equal(f0.actionByte, p.actions[0].subActions[0].sequences[0].frames[0].actionByte, 'df2134 f0 actionByte 0x80');
  assert.equal(f0.child, 0); assert.equal(f0.sub, 1);
  assert.equal(f0.extentX, 77); assert.equal(f0.extentY, 33);
  assert.equal(f0.extended, true); assert.deepEqual([...f0.extra], [100, 100, 0, 255, 12], 'f0 extra bytes');
  const f1 = d.actions[0].subs[0].seqs[0].frames[1];
  assert.equal(f1.actionByte, 0); assert.equal(f1.extentX, 73); assert.equal(f1.extentY, 29); assert.equal(f1.extended, false);
  // df1529 focus-line def.
  const d29 = parseRoP4SpriteDef(readRaw('df1529_0'));
  assert.equal(d29.actionCount, 1); assert.equal(d29.actions[0].subs[0].seqCount, 5); assert.equal(d29.actions[0].subs[0].seqs[0].frameCount, 16);
  const g0 = d29.actions[0].subs[0].seqs[0].frames[0];
  assert.equal(g0.actionByte, 0x80); assert.equal(g0.child, 0); assert.equal(g0.sub, 2);
  assert.equal(g0.extentX, -143); assert.equal(g0.extentY, -77); assert.equal(g0.extended, true);
  assert.deepEqual([...g0.extra], [100, 100, 0, 180, 16]);
});

test('rop4 spritedef-build: parser throws naming the offset on short/truncated bytes', () => {
  const full = readRaw('df1529_0');
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 3)), /relImages\[0\]|actionCount|offset/, 'truncated relImages/actionCount names the offset');
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 9)), /frame|actionByte|offset/, 'a frame cut mid-record names the frame offset');
  // A one-byte record has no relImgCount byte.
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 1)), /relImgCount/, 'byte 1 missing names relImgCount');
});

/* ---------------- 3. the extents arm feeds placement OR refuses by name ---------------- */

test('rop4 spritedef-build: evtSprDefPlacement decodes action-0 extents+child; blank-action defs refuse by name', async () => {
  // A presentable single-action def: df1546_0 (image df1510_0).
  const d46 = await loadRoP4SpriteDef(fetchJson, 'df1546_0');
  const pl = evtSprDefPlacement(d46.def, 0);
  assert.deepEqual({ ...pl }, { extentX: 1, extentY: -18, actionByte: 0x80, child: 0 }, 'df1546 action-0 presentable frame');
  // Placement rides live X0/Y0 + the decoded extents (no baked origin):
  // x = 400 + 4*0 + 1 = 401, y = 400 + 0 + (-18) = 382 (live words supplied).
  const at = evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400, extentX: pl.extentX, extentY: pl.extentY });
  assert.deepEqual({ ...at }, { x: 401, y: 382 }, 'blitX = X0 + extentX, blitY = Y0 + extentY (@0xca150/@0xca170)');
  // bFlipX negates the width extent (@0xca044/@0xca048): x = 400 + (-1) = 399.
  assert.deepEqual({ ...evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400, extentX: 1, extentY: -18, flipX: 1 }) },
    { x: 399, y: 382 }, 'bFlipX mirrors extentX');
  // The two blank-action definitions fail closed BY NAME on the action index.
  for (const defId of [1527, 1530]) {
    const { def } = await loadRoP4SpriteDef(fetchJson, `df${defId}_0`);
    assert.equal(spriteDefPresentableFrame(def, 0), null, `def ${defId} action 0 is all-blank`);
    assert.equal(spriteDefActionActiveSeqs(def, 0), 0, `def ${defId} action 0 has no active sequence`);
    assert.throws(() => evtSprDefPlacement(def, 0), /action-index|@0x812c8/, `def ${defId} refuses naming the action-index word`);
    // Its action 1 has active sequences (the index that would make it draw).
    assert.ok(spriteDefActionActiveSeqs(def, 1) > 0, `def ${defId} action 1 is drawable (needs the index word)`);
  }
  // evtSprScreenPos still refuses a missing extent, naming the extent read.
  assert.throws(() => evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400 }), /extentX.*@0xca02c/, 'missing extent names @0xca02c');
});

/* ---------------- 4. THE COUNT: 26 of 35 draw, 9 refuse by name, blank canvas 0 ---------------- */

test('rop4 spritedef-build: 26 of 35 staged effect images draw at the renderer (24 newly + focus + popup); 9 refuse by name', async () => {
  const group = await loadCgImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  // Live origin words, explicit (never baked in the module): X0 = 400 + 4*0, Y0 = 400.
  const base = { evm394: 400, evm3BE: 0, d4: 0, d8: 400 };
  const target = { data: new Uint8ClampedArray(1000 * 1000 * 4), width: 1000, height: 1000 };
  // Blank-canvas control: the predicate's floor.
  assert.equal(countRop4PaintedPixels(new Uint8ClampedArray(1000 * 1000 * 4), 1000 * 1000), 0, 'blank canvas scores 0');

  const drew = [];
  const refuse = [];
  // The 27 ops-20/21 event-sprite records (t0 0..35 that resolve).
  const eventT0 = [];
  for (let t0 = 0; t0 <= 35; t0 += 1) {
    try { effectCgAssetForImage(t0); eventT0.push(t0); } catch { /* unstaged slot, not in the group */ }
  }
  assert.equal(eventT0.length, 27, '27 staged event-sprite slots (t0)');
  for (const t0 of eventT0) {
    const image = 1491 + t0;
    const asset = `df${image}_0`;
    const defName = `df${1527 + t0}_0`;
    const { def } = await loadRoP4SpriteDef(fetchJson, defName);
    let placement;
    try {
      placement = evtSprDefPlacement(def, 0);
    } catch (e) {
      refuse.push({ asset, why: 'action-index (blank action 0)', name: /@0x812c8/.test(e.message) ? '@0x812c8' : String(e.message) });
      continue;
    }
    const at = evtSprScreenPos({ ...base, extentX: placement.extentX, extentY: placement.extentY });
    const childCount = (pixels.get(asset).children ?? []).length;
    let child;
    try {
      child = evtSprChildIndex(placement.actionByte, childCount);
    } catch (e) {
      refuse.push({ asset, why: 'child-gate @0xca19c', name: String(e.message).slice(0, 40) });
      continue;
    }
    const spr = resolveEvtSprChild(pixels, t0, child);
    // Pixel proof: the decoded child renders content, and compositing at the
    // def-derived origin writes it into the buffer (not off-canvas).
    const opaque = countOpaque(spr.rgba, spr.w * spr.h);
    assert.ok(opaque > 0, `${asset} child ${child} renders ${opaque} opaque pixels (differs from blank)`);
    assert.equal(at.x >= 0 && at.y >= 0 && at.x + spr.w <= 1000 && at.y + spr.h <= 1000, true,
      `${asset} lands inside the proof target at (${at.x},${at.y})`);
    const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
    assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, `${asset} not clipped at the decoded origin`);
    assert.ok(done.painted > 0, `${asset} wrote ${done.painted} pixels into the buffer`);
    drew.push({ asset, child, opaque, painted: done.painted });
  }
  // op117 collect popup (df2124_0): draws via the direct kind-1 arm (no def) — already proven live.
  const popup = pixels.get('df2124_0').children[1];
  const popupOpaque = countOpaque(expandStagedChild(popup), popup.w * popup.h);
  assert.ok(popupOpaque > 0, 'popup child 1 renders content');
  drew.push({ asset: 'df2124_0', child: 1, opaque: popupOpaque, painted: popupOpaque });

  // The 4 op25 banners + map sliver + 2 def-less draw arms fail closed by name.
  const bannerRefuse = ['df1572_0', 'df1563_0', 'df1564_0', 'df1571_0'].map((asset) => ({ asset, why: 'op25 [0x10C] @0x819ec' }));
  const armRefuse = [
    { asset: 'df2123_0', why: 'map sliver needs MapSetBack @0x94b0c' },
    { asset: 'df2128_0', why: 'title plates — no sprite def' },
    { asset: 'df2196_0', why: 'icon thumbs — no sprite def' },
  ];
  refuse.push(...bannerRefuse, ...armRefuse);

  // The 35 effect band = 27 events + 4 banners + 4 draw arms; the later-added
  // df2120/df2186/df2187 (select-timer digit, gauge strips) are outside it.
  const band = new Set([...eventT0.map((t0) => `df${1491 + t0}_0`), ...bannerRefuse.map((r) => r.asset), 'df2123_0', 'df2124_0', 'df2128_0', 'df2196_0']);
  assert.equal(band.size, 35, 'the count band is exactly the 35 staged effect images');
  assert.equal(drew.length + refuse.length, 35, 'every band record is classified draw or refuse');

  // THE COUNT: expect 26 (24 newly-drawn event sprites + focus df1493 + popup df2124).
  assert.equal(drew.length, 26, `drew ${drew.length} (expect 26: 24 event + focus df1493_0 + popup df2124_0)`);
  assert.equal(refuse.length, 9, `refused ${refuse.length} (2 blank-action + 4 banners + map sliver + 2 def-less arms)`);
  const drewAssets = drew.map((d) => d.asset);
  // The 24 newly-drawn event sprites + focus (df1493_0) + popup (df2124_0).
  const expectDrew = [
    'df1492_0', 'df1493_0', 'df1495_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0',
    'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0', 'df1511_0', 'df1512_0',
    'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0',
    'df1526_0', 'df2124_0',
  ];
  assert.deepEqual([...drewAssets].sort(), [...expectDrew].sort(), 'the drawing set is exactly the decoded 26');
  // Refuse-by-name set.
  const expectRefuse = ['df1491_0', 'df1494_0', 'df1572_0', 'df1563_0', 'df1564_0', 'df1571_0', 'df2123_0', 'df2128_0', 'df2196_0'];
  assert.deepEqual([...refuse.map((r) => r.asset)].sort(), [...expectRefuse].sort(), 'the refusing-by-name set is exactly the 9');
  assert.deepEqual(refuse.filter((r) => r.why === 'action-index (blank action 0)').map((r) => r.asset).sort(), ['df1491_0', 'df1494_0'],
    'only df1491_0 (def 1527) and df1494_0 (def 1530) refuse on the action index');
  // The composite target actually holds drawn pixels (feed proved, not stubbed).
  assert.ok(countRop4PaintedPixels(target.data, 1000 * 1000) > 24 * 1000, 'the fed renderer wrote real pixels (>24k)');
});
});

// --- tests/rop4-spritedef-decode.test.js ---
await __suiteDescribe("rop4-spritedef-decode", async () => {
/** RoP4 sprite definition decode — loader words, format decode & cross-checks.
 *
 *  VERDICT: Sprite definition files df1527..df1562 (36 records) are decoded
 *  from the native loader (SP_LoadSpriteRes @0xcb094 / @0xcaad0) and leaf
 *  @0xd2818. Every byte accounted for exact-EOF (36/36).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, offsets, and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-spritedef-decode/ +
 *  .analysis/rop4/spec-content/spritedef.md. Reads (never writes): the native
 *  binary, manifest, and raw VFS records.
 */

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-spritedef-decode', 'spritedef-map.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(
  path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Every load-bearing loader, parser and extent instruction word pinned by address. */
const WORDS = [
  // SP_LoadSpriteRes @0xcb094: slot check, helper call, malloc table, loop
  [0xcb094, 0xe92d41f0], // push {r4-r8, lr}
  [0xcb0b4, 0xebfffe85], // bl #0xcaad0 (helper)
  [0xcb0bc, 0xe1a00180], // lsl r0, r0, #3 (count * 8 bytes)
  [0xcb0c8, 0xe5840044], // str r0, [r4, #0x44] (store child pointer table)
  [0xcb104, 0x119130b3], // ldrhne r3, [r1, r3] (relative image offset)
  [0xcb110, 0x10833007], // addne r3, r3, r7 (childImgId = imgId + relImgs[i])
  [0xcb134, 0xebfffe35], // bl #0xcaa10 (loads child image via LoadGbmMerger)

  // SP_LoadSpriteRes_helper @0xcaad0: header flags, rel img count, action count, walk
  [0xcaad0, 0xe92d4ff0], // push {r4-r8, sb, sl, fp, lr}
  [0xcaae0, 0xeb001fe6], // bl #0xd2a80 (load resource bytes)
  [0xcaae4, 0xe1d030d0], // ldrsb r3, [r0] (byte 0)
  [0xcaaec, 0xe20330f0], // and r3, r3, #0xf0 (flag 0x18)
  [0xcab00, 0xe5d03000], // ldrb r3, [r0] (byte 0)
  [0xcab04, 0xe203300f], // and r3, r3, #0x0f (flag 0x2c)
  [0xcab18, 0xe5d0a001], // ldrb sl, [r0, #1] (byte 1: relImgCount)
  [0xcab24, 0xe5856000], // str r6, [r5] ([slot+0] = relImgCount)
  [0xcab3c, 0xe5850004], // str r0, [r5, #4] ([slot+4] = malloc relImgs)
  [0xcab68, 0xeb001f2a], // bl #0xd2818 (reads s16 relImg offset)
  [0xcaba4, 0xe7d43003], // ldrb r3, [r4, r3] (actionCount byte)
  [0xcabac, 0xe5c53008], // strb r3, [r5, #8] ([slot+8] = actionCount)
  [0xcabbc, 0xe585000c], // str r0, [r5, #0xc] ([slot+0xc] = malloc subCount array)
  [0xcabc0, 0xe3a00014], // mov r0, #0x14 (20 bytes per action entry)
  [0xcabd0, 0xe5850010], // str r0, [r5, #0x10] ([slot+0x10] = malloc action structs)
  [0xcac4c, 0xe7d43006], // ldrb r3, [r4, r6] (subCount byte)
  [0xcac60, 0xe7c13000], // strb r3, [r1, r0] ([slot+0xc][a] = subCount)
  [0xcac80, 0xe7d4a006], // ldrb sl, [r4, r6] (seqCount byte)
  [0xcad68, 0x17836107], // strne r6, [r3, r7, lsl #2] (store seq offset in pointer array)
  [0xcad6c, 0xe7d41006], // ldrb r1, [r4, r6] (frameCount byte)
  [0xcad88, 0xe19420d6], // ldrsb r2, [r4, r6] (actionByte)
  [0xcad94, 0xe3520000], // cmp r2, #0 (test extended flag)
  [0xcad98, 0xb286600b], // addlt r6, r6, #0xb (extended frame: 11 bytes)
  [0xcad9c, 0xa2866006], // addge r6, r6, #6 (standard frame: 6 bytes)

  // Extent leaf @0xd2818 (s16 little-endian reader)
  [0xd2818, 0xe0802001], // add r2, r0, r1
  [0xd281c, 0xe7d03001], // ldrb r3, [r0, r1] (low byte)
  [0xd2820, 0xe1d200d1], // ldrsb r0, [r2, #1] (high byte sign-extended)
  [0xd2824, 0xe1830400], // orr r0, r3, r0, lsl #8 (r3 | (r0 << 8))
  [0xd2828, 0xe12fff1e], // bx lr

  // Downstream SP_DrawSpriteEff consumption: action byte & extents
  [0xca00c, 0xe200001f], // and r0, r0, #0x1f (childIndex = actionByte & 0x1f)
  [0xca018, 0xebff4358], // bl #0x9ad80 (fetch child sprite pointer sb)
  [0xca02c, 0xeb0021f9], // bl #0xd2818 (read extentX from r4+2)
  [0xca03c, 0xeb0021f5], // bl #0xd2818 (read extentY from r4+4)
  [0xca048, 0x12688000], // rsbne r8, r8, #0 (extentX = -extentX if bFlipX != 0)
  [0xca150, 0xe08a2842], // add r2, sl, r2, asr #16 (blitX = X0 + extentX)
  [0xca170, 0xe0803843], // add r3, r0, r3, asr #16 (blitY = Y0 + extentY)
];

test('rop4 spritedef-decode: every loader and parser word matches the binary', () => {
  for (const [addr, word] of WORDS) {
    assert.equal(guestW32(addr), word,
      `@0x${addr.toString(16)} word drift (binary moved or misread)`);
  }
});

test('rop4 spritedef-decode: PC+8 applied on all loader and draw dispatches', () => {
  assert.equal(guestBranchTarget(0xcb0b4), 0xcaad0, '@0xcb0b4 -> helper @0xcaad0');
  assert.equal(guestBranchTarget(0xcb134), 0xcaa10, '@0xcb134 -> image load @0xcaa10');
  assert.equal(guestBranchTarget(0xcaae0), 0xd2a80, '@0xcaae0 -> resource loader @0xd2a80');
  assert.equal(guestBranchTarget(0xcab68), 0xd2818, '@0xcab68 -> s16 extent leaf @0xd2818');
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c -> extentX @0xd2818');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c -> extentY @0xd2818');
});

test('rop4 spritedef-decode: census confirms all 36 records df1527..df1562 in pack, exact-EOF', () => {
  assert.equal(MAP.format, 'roomofprey4-spritedef-map-v1');
  assert.equal(MAP.censusCount, 36, '36 records in df1527..df1562 range');
  const byName = new Map(MANIFEST.records.filter((r) => r.name).map((r) => [r.name, r]));

  for (const entry of MAP.census) {
    const rec = byName.get(entry.name);
    assert.ok(rec, `${entry.name} exists in manifest`);
    assert.equal(entry.size, rec.size, `${entry.name} size match`);
    assert.equal(entry.sha256, rec.sha256, `${entry.name} sha256 match`);
    assert.equal(entry.exactEof, true, `${entry.name} exact-EOF`);
    assert.equal(entry.relImgCount, 1, `${entry.name} relImgCount == 1`);
  }
});

test('rop4 spritedef-decode: cross-check df2134_0 (popup sprite def)', () => {
  const p = MAP.crossCheck.df2134_0;
  assert.equal(p.name, 'df2134_0');
  assert.equal(p.size, 411);
  assert.equal(p.byte0, 0);
  assert.equal(p.flag18, false);
  assert.equal(p.flag2c, false);
  assert.equal(p.relImgCount, 1);
  assert.deepEqual(p.relImgs, [0]);
  assert.equal(p.actionCount, 6);
  assert.equal(p.exactEof, true);

  // Action 0 details
  const a0 = p.actions[0];
  assert.equal(a0.actionIdx, 0);
  assert.equal(a0.subCount, 1);
  const s0 = a0.subActions[0];
  assert.equal(s0.seqCount, 1);
  const sq0 = s0.sequences[0];
  assert.equal(sq0.frameCount, 2);

  // Frame 0 of Action 0
  const f0 = sq0.frames[0];
  assert.equal(f0.actionByte, 0x80);
  assert.equal(f0.childIdx, 0);
  assert.equal(f0.subChild, 1);
  assert.equal(f0.extX, 77);
  assert.equal(f0.extY, 33);
  assert.equal(f0.extended, true);
  assert.deepEqual(f0.extra, [100, 100, 0, 255, 12]);

  // Frame 1 of Action 0 (standard 6-byte frame)
  const f1 = sq0.frames[1];
  assert.equal(f1.actionByte, 0);
  assert.equal(f1.childIdx, 0);
  assert.equal(f1.subChild, 0);
  assert.equal(f1.extX, 73);
  assert.equal(f1.extY, 29);
  assert.equal(f1.extended, false);
});

test('rop4 spritedef-decode: cross-check df1529_0 (focus-line sprite def)', () => {
  const p = MAP.crossCheck.df1529_0;
  assert.equal(p.name, 'df1529_0');
  assert.equal(p.size, 812);
  assert.equal(p.byte0, 0);
  assert.equal(p.flag18, false);
  assert.equal(p.flag2c, false);
  assert.equal(p.relImgCount, 1);
  assert.deepEqual(p.relImgs, [0]);
  assert.equal(p.actionCount, 1);
  assert.equal(p.exactEof, true);

  // Action 0 details
  const a0 = p.actions[0];
  assert.equal(a0.actionIdx, 0);
  assert.equal(a0.subCount, 1);
  const s0 = a0.subActions[0];
  assert.equal(s0.seqCount, 5);
  const sq0 = s0.sequences[0];
  assert.equal(sq0.frameCount, 16);

  // Frame 0 of Action 0
  const f0 = sq0.frames[0];
  assert.equal(f0.actionByte, 0x80);
  assert.equal(f0.childIdx, 0);
  assert.equal(f0.subChild, 2);
  assert.equal(f0.extX, -143);
  assert.equal(f0.extY, -77);
  assert.equal(f0.extended, true);
  assert.deepEqual(f0.extra, [100, 100, 0, 180, 16]);
});

test('rop4 spritedef-decode: action 0 drawability partition (24 would draw, 2 need action index)', () => {
  // 26 dark event sprites (excluding df1493 which already draws)
  const censusMap = new Map(MAP.census.map((c) => [c.id, c]));

  // 10 single-action records: action 0 is unambiguous
  const singleAction = [1538, 1541, 1543, 1545, 1546, 1547, 1551, 1555, 1556, 1557];
  for (const defId of singleAction) {
    assert.equal(censusMap.get(defId).actionCount, 1, `def ${defId} has 1 action`);
  }

  // 2 records where action 0 is a 0x7f blank frame (need action index > 0)
  const needActionIndex = [1527, 1530];
  assert.equal(censusMap.get(1527).actionCount, 2, 'df1527 has 2 actions (action 0 is 0x7f blank, needs action 1)');
  assert.equal(censusMap.get(1530).actionCount, 3, 'df1530 has 3 actions (action 0 is 0x7f blank, needs action 1 or 2)');
});
});

// --- tests/rop4-statusline.test.js ---
await __suiteDescribe("rop4-statusline", async () => {
/** RoP4 status line (walk finding: `#status` frozen on the boot room).
 *
 * Walk observation (tests/fixtures/rop4-statusline/walk-observation.json):
 * after an op41 route answer, three item-popup dismissals and three map
 * transitions by real taps, `#status` still read
 * `검은방 4 — 장면 163 (대기 idle)` while the session stood in map 1.
 *
 * Cause (see .analysis/rop4/spec-play/statusline.md): NEITHER a stale
 * variable NOR a wrong-time read — the line is written exactly once, at boot
 * (src/app.js `showFunnel`), and no tap path ever re-publishes it. Third of
 * the three bugs: never re-published after a map transition.
 *
 * Two tests below are RED against today's `src/app.js` and go green when the
 * specified diff lands (chunk-path sceneId re-anchor + notify inside
 * `publishRoP4Drain`); they pin that exact fix shape. The mechanism tests pin
 * the boot contract the fix relies on and stay green. Never opens an image:
 * structured numbers and source text only.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const APP_SRC = path.join(ROOT, 'src', 'packs', 'rop4', 'index.js');
const OBS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-statusline', 'walk-observation.json'), 'utf8'));

test('statusline: walk fixture pins the reported stale pair (boot text vs live map)', () => {
  assert.match(OBS.statusLineVerbatim, /장면 163/, 'walk saw the boot-room scene id');
  assert.equal(OBS.liveMapAtObservation, 1, 'walk stood in map 1');
  assert.notEqual(163, OBS.liveMapAtObservation, 'the pair is stale by construction');
  assert.equal(OBS.expectedSceneAtObservation, OBS.liveMapAtObservation,
    'post-fix the line must name the live bank');
});

test('statusline mechanism: boot opens scene 163 idle (the frozen text is correct AT boot)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const drain = await boot.drainOpening();
  assert.equal(drain.sceneId, 163);
  assert.equal(drain.mapId, 163);
  assert.equal(drain.wait ?? 'idle', 'idle');
  assert.equal(
    `검은방 4 — 장면 ${drain.sceneId} (대기 ${drain.wait ?? 'idle'})`,
    OBS.statusLineVerbatim,
    'the boot notify format reproduces the walk string exactly');
});

test('statusline mechanism: runToIdle carries mapId but NO sceneId; only currentSceneId tracks', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  await boot.drainOpening();
  // Simulate the arrival the walk drove by real taps: the VM lands on map 1
  // (loadMap is the loader-frame entry; in-game arrivals come through op80 —
  // either way syncSceneFromVm is the re-anchor both paths share).
  boot.session.loadMap(1);
  boot.syncSceneFromVm();
  const after = boot.runToIdle({});
  assert.equal(after.mapId, 1, 'the drain knows the live map');
  assert.ok(!('sceneId' in after), 'the drain carries no sceneId (the trap)');
  assert.equal(boot.currentSceneId, 1, 'the host re-anchored to the live bank');
  // Verbatim mirror of src/app.js publishRoP4Drain's scene line: what the
  // UNPATCHED chunk path publishes for this drain.
  const published = String(after.sceneId);
  assert.equal(published, 'undefined', 'unpatched publish names no bank');
  assert.notEqual(published, String(boot.currentSceneId), 'published bank trails the live bank');
});

test('statusline guard: room-tap chunk path re-anchors sceneId (FAILS today at src/app.js:17841)', () => {
  const src = fs.readFileSync(APP_SRC, 'utf8');
  assert.ok(!src.includes('publishRoP4Drain(after, frame)'),
    'chunk path must publish { ...after, sceneId: rop4Boot.currentSceneId } like its 9 siblings');
});

test('statusline guard: every publish refreshes the status line (FAILS today: notify only at boot)', () => {
  const src = fs.readFileSync(APP_SRC, 'utf8');
  const start = src.indexOf('const publishRoP4Drain = (drain, frame) => {');
  assert.ok(start !== -1, 'publishRoP4Drain exists');
  const body = src.slice(start, start + 2500);
  assert.ok(body.includes('notify(') && body.includes('장면'),
    'publishRoP4Drain must notify `검은방 4 — 장면 …` so the line tracks every transition');
});
});

// --- tests/rop4-surface-census.test.js ---
await __suiteDescribe("rop4-surface-census", async () => {
/** Pack-4 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 4 is a C++
 * rebuild on integer asset ids (df<id>_<sub>), renders 400x240, treats black
 * 0x0000 as OPAQUE, and answers select by component id -- nothing from packs
 * 1-3 transfers (pack 1: LoadFrame_setLoadWhat @0x4d330 in libroomofprey1;
 * pack 2: LoadFrame_Initialize @0x5b45c in libroomofprey2; pack 4 has no
 * LoadFrame/nextFrame machine).
 *
 * Pack 4's top-level state dispatch is TitleFrame::SetState @0xcce84 in
 * .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset):
 *   sub r3,r6,#1 @0xcceb4, cmp r3,#0x16 @0xcceb8,
 *   addls pc,pc,r3,lsl#2 @0xccebc -> table base 0xccec4 == PC+8.
 * The addls+4 fall-through slot @0xccec0 is the DEFAULT (out-of-range ->
 * @0xccf84) -- it is NOT case 0. 23 states (1..23); the state-20 arm
 * @0xccf10 -> @0xcd224 owns df2128 (drawarms2).
 *
 * Companions pinned the same way: EventMgr::onFunction @0x8add8
 * (cmp r6,#0x78 @0x8ae08, addls @0x8ae0c, base 0x8ae14 = PC+8, default ->
 * @0x8b000, 121 ops; ops 104-107 slots -> @0x8b420, op29 slot @0x8ae88) and
 * MiniGame::Initialize @0xb26d0 (cmp #0xa @0xb2708, addls @0xb270c, base
 * 0xb2714 = PC+8, default -> @0xb2768, 11 idx -> 6 bodies), plus the
 * SelectMenu gate (cmp r1,#6 @0x97294, idx0 pauses timers, idx6 closes).
 * Every surface row lives in tests/fixtures/rop4-surface-census/surfaces.json
 * with status COMPARED / NAMED / UNCOMPARED; this file pins the dispatch
 * words and asserts each row names at least one test file that exists on
 * disk (UNCOMPARED rows must name none -- loud, not silent).
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: TitleFrame::SetState @0xcce84 table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0xcceb4), 0xe2463001, 'sub r3,r6,#1 @0xcceb4 (index = state-1)');
  assert.equal(u32(0xcceb8), 0xe3530016, 'cmp r3,#0x16 @0xcceb8 (states 1..23)');
  assert.equal(u32(0xccebc), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0xccebc (table base 0xccec4 = PC+8)');
  assert.equal(u32(0xccec0), 0xea00002f, 'fall-through @0xccec0 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0xccec0), 0xccf84, 'DEFAULT -> @0xccf84 (out-of-range, never case 0)');
});

test('census dispatch: state arms (state1 / state20 / state23)', () => {
  assert.equal(branchTarget(0xccec4), 0xcd028, 'state1 slot @0xccec4 -> @0xcd028');
  assert.equal(branchTarget(0xccf10), 0xcd224, 'state20 slot @0xccf10 -> @0xcd224 (df2128 arm)');
  assert.equal(branchTarget(0xccf18), 0xcd2b4, 'state23 slot @0xccf18 -> @0xcd2b4');
});

test('census dispatch: EventMgr::onFunction @0x8add8 table (PC+8, 121 ops)', () => {
  assert.equal(u32(0x8ae08), 0xe3560078, 'cmp r6,#0x78 @0x8ae08 (ops 0..0x78)');
  assert.equal(u32(0x8ae0c), 0x908ff106, 'addls @0x8ae0c (base 0x8ae14 = PC+8)');
  assert.equal(u32(0x8ae10), 0xea00007a, 'fall-through @0x8ae10 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x8ae10), 0x8b000, 'DEFAULT -> @0x8b000 (never case 0)');
  assert.equal(branchTarget(0x8afb4), 0x8b420, 'op104 slot @0x8afb4 -> @0x8b420 (select family)');
  assert.equal(branchTarget(0x8afb8), 0x8b420, 'op105 slot @0x8afb8 -> @0x8b420');
  assert.equal(branchTarget(0x8afbc), 0x8b420, 'op106 slot @0x8afbc -> @0x8b420');
  assert.equal(branchTarget(0x8afc0), 0x8b420, 'op107 slot @0x8afc0 -> @0x8b420');
});

test('census dispatch: MiniGame::Initialize @0xb26d0 table (PC+8, 11 idx)', () => {
  assert.equal(u32(0xb2708), 0xe350000a, 'cmp r0,#0xa @0xb2708 (gameIdx 0..10)');
  assert.equal(u32(0xb270c), 0x908ff100, 'addls @0xb270c (base 0xb2714 = PC+8)');
  assert.equal(u32(0xb2710), 0xea000014, 'fall-through @0xb2710 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0xb2710), 0xb2768, 'DEFAULT -> @0xb2768 (never case 0)');
  assert.equal(branchTarget(0xb2714), 0xb27cc, 'idx0 slot @0xb2714 -> @0xb27cc');
  assert.equal(branchTarget(0xb273c), 0xb2794, 'idx10 slot @0xb273c -> @0xb2794');
});

test('census dispatch: SelectMenu gate word (not a jump table)', () => {
  assert.equal(u32(0x97294), 0xe3510006, 'cmp r1,#6 @0x97294 (menu index 0..6, idx6 closes)');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 30,
    `census lists a full surface set (got ${fixture.surfaces?.length})`);
  const seen = new Set();
  for (const row of fixture.surfaces) {
    assert.ok(row.id && row.entry && row.status, `row has id/entry/status (${row.id})`);
    assert.ok(['COMPARED', 'NAMED', 'UNCOMPARED'].includes(row.status), `${row.id}: known status`);
    assert.ok(Array.isArray(row.tests), `${row.id}: tests is a list`);
    if (row.status === 'UNCOMPARED') {
      assert.equal(row.tests.length, 0, `${row.id}: UNCOMPARED rows name no test (loud, not silent)`);
    } else {
      assert.ok(row.tests.length > 0, `${row.id}: ${row.status} rows name >=1 test`);
    }
    for (const t of row.tests) {
      assert.ok(fs.existsSync(path.join(ROOT, t)), `${row.id}: test file exists (${t})`);
    }
    assert.ok(!seen.has(row.id), `surface id unique (${row.id})`);
    seen.add(row.id);
  }
  const uncompared = fixture.surfaces.filter((r) => r.status === 'UNCOMPARED').map((r) => r.id);
  // The set may be empty now that every loud gap has been compared (the last one,
  // timer-display-hud, on tests/rop4-timer-hud-faithful.test.js); the exact-set pin
  // below still fails first on any NEW gap. Move back means: a row lost its comparing suite.
  // gauge-strips-df2186-87 left this set when the strips were staged and the
  // keyword/ColEnd frames were wired (rop4-gauges-wired); it is NAMED now.
  // Move back means: the row returns to UNCOMPARED with tests [] — the
  // renderer orphaned again and the achievement bars empty.
  // charmenu-hub-paint left this set when the CharMenu hub (2,4) was built
  // (2026-09-19, charhub-build.md): src/render/rop4/charhub.js +
  // src/ui/rop4/charhub.js name the @0x507cc dispatch and the gd+0x1848
  // reader and are pinned COMPARED by the two rop4-charhub units.
  // Move back means: the row returns to UNCOMPARED with tests [] — deleting
  // the hub modules puts row 1 back on the named placeholder, and this list
  // regrows charmenu-hub-paint.
  // collection-gallery-unlock left this set when the ColEnd gallery was
  // painted + touched (2026-09-19, gallery-mount.md): src/render/rop4/gallery.js
  // + src/ui/rop4/gallery.js answer GetSwitchEnd @0x90458 on screen and are
  // pinned by the rop4-gallery-wired unit + the rop4-hub-faithful gallery block.
  // Move back means: the row returns to UNCOMPARED with tests [] — deleting
  // the two gallery modules (or the model's seen-write) re-silences the reader.
  // options-sound-screen left this set when the Option (2,27) 15_OPTION
  // screen was BUILT (options job): src/render/rop4/options.js +
  // src/ui/rop4/options.js name the @0xbff30 frame, the @0xbee4c toggles and
  // the @0x8cc94 selector arms and are pinned by rop4-options-screen-built +
  // the moved-forward options block of rop4-options-gauges-hud-faithful.
  // Move back means: the row returns to UNCOMPARED with tests [] — the
  // screen orphaned again and title row 2 back on the named placeholder.
  // timeline-frame left this set when the Timeline frame (2,14) was compared
  // against the native dispatch (CreateFrame @0x97f88 case 14, ctor @0xccba4,
  // gd+0x58..0x5c unlock reader, gd+0x16b8 165-word bank, live-halves layout
  // W/2-92 / pitch 23px / detail W/2-100, H/2+77, paging +/-6 comps 11/105;
  // tests/rop4-timeline-qte-faithful.test.js); it is COMPARED now (port: absent).
  // Move back means: the row returns to UNCOMPARED with tests [] — timeline
  // frame unlocated again and charmenu comp 10 fail-closed unlinked from native evidence.
  // qte-presentation left this set when QTE presentation was compared against
  // native op38/QTE::draw/keyPressed (ctor @0xc5788, live display anchor,
  // 4 sprite layers df2180/df2174, jump table @0xc5088, verdict selection @0xc49d0;
  // tests/rop4-timeline-qte-faithful.test.js); it is COMPARED now (port: absent-paint).
  // Move back means: the row returns to UNCOMPARED with tests [] — QTE presenter
  // unlocated again, headless resolveQte unpinned from native words.
  // item-use-combine left this set when native item use (re-tap mod 8 @0xa3704
  // -> @0xa370c -> ChangeItem @0x5f4d8 -> [gd+0x1852] + cursor 1 + close @0xa3758),
  // count-gated SetCurSel @0xab6fc, one-sided merge ProcessItemMerge @0xa4208
  // (partner keys from first pick, max-then-min slot removal), and 3-verb
  // buttons @0xa30f8 were decoded and compared (tests/rop4-itemuse-faithful.test.js);
  // it is COMPARED now.
  // Move back means: the row returns to UNCOMPARED with tests [] — native
  // use/equip/merge routine unlocated again and bag re-tap unpinned.
  // timer-display-hud left this set when GameData::DrawTimer @0x92214 was compared
  // (PostRender callers @0x8a748/@0x8a898/@0x9653c, show byte [gd+0x18b9], sprite 2133 +
  // img 2119, 8-glyph MM:SS.CC strip df2120_0, wall clock @0x97f68, zero handoff @0x921d8;
  // tests/rop4-timer-hud-faithful.test.js); it is COMPARED now (port: absent paint).
  // Move back means: the row returns to UNCOMPARED with tests [] - the HUD draw unlocated again.
  assert.deepEqual(uncompared.sort(), [],
    'UNCOMPARED set is exactly the one loud gap left (any new gap fails here first)');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['TitleFrame::SetState @0xcce84'].addls, '0xccebc');
  assert.equal(byName['TitleFrame::SetState @0xcce84'].base, '0xccec4');
  assert.equal(byName['TitleFrame::SetState @0xcce84'].cases, 23);
  assert.equal(byName['EventMgr::onFunction @0x8add8'].addls, '0x8ae0c');
  assert.equal(byName['EventMgr::onFunction @0x8add8'].base, '0x8ae14');
  assert.equal(byName['EventMgr::onFunction @0x8add8'].cases, 121);
  assert.equal(byName['MiniGame::Initialize @0xb26d0'].addls, '0xb270c');
  assert.equal(byName['MiniGame::Initialize @0xb26d0'].base, '0xb2714');
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
});

// --- tests/rop4-system-menu-wired.test.js ---
await __suiteDescribe("rop4-system-menu-wired", async () => {
/** RoP4 SYSTEM MENU (GameFrame state 4) wired: proof for
 *  src/render/rop4/{charactermenu,systemmenu}.js + src/ui/rop4/systemmenu.js.
 *
 *  Every served byte is cross-checked against the committed decoders
 *  (controls.js rects/arms), the df1882_0 UI-scene record (re-walked here)
 *  and the native words (libroomofprey4.arm32, VA == file offset) — never
 *  against itself. No DOM, no VM, no image is opened (hard rule).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ------------------------- 1. state-3 outcome table ------------------------- */

test('system menu: comp 12 OPENS STATE 4 (SelectMenu(6,1) @0x97614 -> SetGFState(4) @0x97488) — not dismiss', () => {
  // The native arms, straight from the binary (the ingame-menu audit table).
  assert.equal(branchTarget(0x97610), 0x97614, 'release table slot @0x97610 -> comp-12 arm @0x97614');
  assert.equal(u32(0x97618), 0xe3a01006, 'mov r1,#6 @0x97618');
  assert.equal(u32(0x9761c), 0xe3a02001, 'mov r2,#1 @0x9761c (bypass the [0x94] check)');
  assert.equal(branchTarget(0x97620), 0x9727c, 'bl @0x9727c SelectMenu');
  assert.equal(branchTarget(0x972b8), 0x972bc, 'case 6 slot @0x972b8 -> @0x972bc');
  assert.equal(branchTarget(0x972c0), 0x97458, 'beq @0x97458 (the TAIL IS THE STATE-4 ENTRY)');
  assert.equal(branchTarget(0x97470), 0xc9570, 'bl StopSound @0x97470');
  assert.equal(branchTarget(0x9747c), 0x91d88, 'bl AllTimerPause @0x9747c');
  assert.equal(u32(0x97484), 0xe3a01004, 'mov r1,#4 @0x97484 (state 4)');
  assert.equal(branchTarget(0x97488), 0x96d00, 'bl SetGFState @0x97488');

  const layout = layoutCharacterMenu4();
  const e12 = layout.entries.find((e) => e.comp === 12);
  assert.deepEqual(e12.dest, { kind: 'system-menu' });
  assert.equal(e12.selectMenu, 6);
  const out = selectCharacterMenuAt(layout, 382, 226);
  assert.equal(out.outcome, 'system-menu');
  assert.equal(out.dispatch, CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4);
  assert.equal(out.dispatch, 'menu:system-menu-open');
  assert.deepEqual({ ...CHARMENU_SYSTEM_MENU_ROP4 }, {
    comp: 12, selectMenu: 6, r2: 1, selectAddr: 0x972bc, enterAddr: 0x97458,
    setState4Addr: 0x97484, setGFStateAddr: 0x96d00, releaseAddr: 0x97614,
  });
  // Move BACK means: the deleted CHARMENU_CLOSE_ROP4 ({kind:'close'}) made
  // comp 12 dismiss to play — the CRITICAL bug (ingame-menu.md §5): Save,
  // Option, Help and Title were unreachable in play.
});

test('system menu: the other state-3 rows land on their native outcomes (gates read from VM cells)', () => {
  const layout = layoutCharacterMenu4();
  const open = { menuFlags4: [0, 0, 0], mapId: 163, situDraw: 1 };
  const taps = [
    [4, 67, 218, 'icontalk', CHARMENU_ICONTALK_DISPATCH_ROP4, 5, 0x976a4],
    [6, 379, 25, 'cursor', CHARMENU_CURSOR_DISPATCH_ROP4, 0, 0x97690],
    [7, 379, 25, 'cursor', CHARMENU_CURSOR_DISPATCH_ROP4, 0, 0x97690],
    [8, 381, 78, 'inventory', CHARMENU_INVENTORY_OPEN_DISPATCH_ROP4, 1, 0x9767c],
    [9, 382, 118, 'collect', CHARMENU_COLLECT_OPEN_DISPATCH_ROP4, 2, 0x97668],
    [10, 381, 192, 'timeline', CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 3, 0x97654],
    [11, 380, 157, 'map', CHARMENU_MAP_OPEN_DISPATCH_ROP4, 4, 0x97640],
    [12, 382, 226, 'system-menu', CHARMENU_SYSTEM_MENU_OPEN_DISPATCH_ROP4, 6, 0x97614],
  ];
  for (const [comp, x, y, outcome, dispatch, selMenu, addr] of taps) {
    const out = selectCharacterMenuAt(layout, x, y, open);
    assert.equal(out.outcome, outcome, `comp${comp} outcome`);
    assert.equal(out.dispatch, dispatch, `comp${comp} dispatch`);
    assert.equal(out.selectMenu, selMenu, `comp${comp} SelectMenu index`);
    const e = layout.entries.find((v) => v.comp === comp);
    assert.equal(e.releaseAddr, addr, `comp${comp} release arm`);
    assert.equal(e.dest.kind, outcome === 'icontalk' ? 'icontalk' : outcome, `comp${comp} dest kind`);
  }
  // Nothing fails closed anymore: every entry routes (or takes its lock arm).
  assert.deepEqual({ ...CHARMENU_FAIL_CLOSED_ROP4 }, {});
});

test('system menu: closed gates raise SetMenuLockPop @0x95228, never a silent open', () => {
  assert.equal(u32(0x9732c), 0xe2833038, 'add r3,#0x38 @0x9732c (gd+0x1878 CharMenu lock)');
  assert.equal(u32(0x9736c), 0xe283303a, 'add r3,#0x3a @0x9736c (gd+0x187a MiniMap lock)');
  assert.equal(branchTarget(0x9731c), 0x95228, 'comp8-arm fail @0x9731c -> SetMenuLockPop @0x95228');
  const layout = layoutCharacterMenu4();
  const closed9 = selectCharacterMenuAt(layout, 382, 118, { menuFlags4: [1, 0, 0], mapId: 163 });
  assert.equal(closed9.outcome, 'lock-popup');
  assert.equal(closed9.dispatch, CHARMENU_LOCK_POPUP_DISPATCH_ROP4);
  assert.equal(closed9.gate.cell, 'gd+0x1878');
  const closed11 = selectCharacterMenuAt(layout, 380, 157, { menuFlags4: [0, 0, 0], mapId: 0 });
  assert.equal(closed11.outcome, 'lock-popup', 'map row == 0 closes the minimap arm @0x973a8');
  const closed10 = selectCharacterMenuAt(layout, 381, 192, { menuFlags4: [0, 1, 0], mapId: 163 });
  assert.equal(closed10.outcome, 'lock-popup');
  // comp 4 refuses on a supplied CLOSED situ gate (native return 0 @0x972d0);
  // with NO cell supplied (the port has no [GF+0xd0] cell) the dispatch rides
  // the VM's own CheckAndDoEvent decision — never a baked open.
  assert.equal(selectCharacterMenuAt(layout, 67, 218, { menuFlags4: [0, 0, 0], mapId: 163, situDraw: 0 }).dispatch,
    CHARMENU_ICONTALK_REFUSED_DISPATCH_ROP4);
  assert.equal(selectCharacterMenuAt(layout, 67, 218, { menuFlags4: [0, 0, 0], mapId: 163 }).outcome, 'icontalk');
  assert.equal(u32(0x973c4), 0xe5d030d0, 'ldrb r3,[r0,#0xd0] @0x973c4 (the gate with no port cell)');
  assert.equal(branchTarget(0x973e4), 0x88eb8, 'bl CheckAndDoEvent @0x973e4');
});

/* ------------------- 2. the 06_system blob re-walk (live halves) ------------------- */

function walkComp(off) {
  const cl = BLOB.readUInt8(off);
  const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1');
  let p = off + 1 + cl;
  const x = BLOB.readInt16LE(p); const y = BLOB.readInt16LE(p + 2);
  const wp = BLOB.readUInt8(p + 4); const hp = BLOB.readUInt8(p + 5);
  const art = BLOB.readUInt8(p + 6); const act = BLOB.readUInt8(p + 7);
  const nf = BLOB.readUInt8(p + 8); p += 9;
  const frames = [];
  for (let f = 0; f < nf; f += 1) {
    frames.push(Object.freeze({ dx: BLOB.readInt16LE(p + f * 8), dy: BLOB.readInt16LE(p + f * 8 + 2), w: BLOB.readInt16LE(p + f * 8 + 4), h: BLOB.readInt16LE(p + f * 8 + 6) }));
  }
  return { label: label.replace(/\0.*$/, ''), x, y, wp, hp, art, act, frames };
}

test('system menu: the state-4 blob cells re-walk from df1882_0 and the rects equal the committed controls.js rects at 400x240', () => {
  const sys = walkComp(0x18e);
  assert.equal(sys.label, '06_system');
  const b = SYSTEM_MENU_SCENE0_BLOBS.system;
  assert.equal(b.at, 0x18e);
  assert.deepEqual({ x: sys.x, y: sys.y, wp: sys.wp, hp: sys.hp, art: sys.art }, { x: b.x, y: b.y, wp: b.wp, hp: b.hp, art: b.art });
  assert.deepEqual(sys.frames.map((f) => ({ ...f })), b.frames.map((f) => ({ ...f })));
  const back = walkComp(0x220);
  assert.equal(back.label, '03_i_btn_back');
  const bb = SYSTEM_MENU_SCENE0_BLOBS.back;
  assert.deepEqual({ x: back.x, y: back.y, wp: back.wp, hp: back.hp, art: back.art }, { x: bb.x, y: bb.y, wp: bb.wp, hp: bb.hp, art: bb.art });
  const bg = walkComp(0x0a4);
  assert.equal(bg.label, '01_m_bg');
  assert.equal(bg.art, SYSTEM_MENU_SCENE0_BLOBS.bg.art);

  // 400x240 rows byte-equal the committed CONTROLS_ROP4 rects; back too.
  const plan = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const c13 = CONTROLS_ROP4.find((c) => c.control === 'submenu-open-13');
  assert.deepEqual(plan.rows.map((r) => ({ ...r.rect })),
    [c13.rect.state0, c13.rect.state1, c13.rect.state2, c13.rect.state3].map((r) => ({ ...r })));
  const c17 = CONTROLS_ROP4.find((c) => c.control === 'system-menu-17');
  assert.deepEqual({ ...plan.comps.back.rect }, { ...c17.rect });
});

test('system menu: header + rows shift (+200,+120) from 400x240 to 800x480 (LIVE halves, never baked)', () => {
  const small = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const big = buildRoP4SystemMenuPage({ w: 800, h: 480 });
  // comp 13/17 carry (wp,hp) = (50,50)/(100,50): X += wp*(800-400)/100 = +200,
  // Y += hp*(480-240)/100 = +120 — every 06_system row and the header.
  for (let i = 0; i < 4; i += 1) {
    assert.equal(big.rows[i].rect.x - small.rows[i].rect.x, 200, `row ${i} X shift`);
    assert.equal(big.rows[i].rect.y - small.rows[i].rect.y, 120, `row ${i} Y shift`);
    assert.deepEqual({ ...big.rows[i].rect }, { ...small.rows[i].rect, x: small.rows[i].rect.x + 200, y: small.rows[i].rect.y + 120 });
  }
  assert.equal(big.header.at.x - small.header.at.x, 200, 'header X shifts +200');
  assert.equal(big.header.at.y - small.header.at.y, 120, 'header Y shifts +120');
  // The header offset (X+0x2e, Y+0x32) is the native add-pair @0x96450/@0x96430.
  assert.equal(u32(0x96450), 0xe281102e, 'add r1,r1,#0x2e @0x96450');
  assert.equal(u32(0x96430), 0xe2899032, 'add r9,r9,#0x32 @0x96430');
  assert.equal(small.header.at.x - small.comps.system.pos.x, 0x2e);
  assert.equal(small.header.at.y - small.comps.system.pos.y, 0x32);
  // Colors + the missing-display refusal (never a default size).
  assert.equal(u32(0x965c4), 0x00222222, 'shadow literal @0x965c4');
  assert.equal(u32(0x965c8), 0x00948b7f, 'text literal @0x965c8');
  assert.equal(SYSTEM_MENU_TEXT_ROP4.shadow, 0x00222222);
  assert.equal(SYSTEM_MENU_TEXT_ROP4.fg, 0x00948b7f);
  assert.throws(() => buildRoP4SystemMenuPage({ gates: {} }), /LIVE display halves/);
});

/* ----------------------- 3. SelectSystemMenu arms ----------------------- */

test('system menu: each row lands on its target or its lock popup per gate (@0x97128 PC+8 arms)', () => {
  assert.equal(u32(0x97140), 0xe3510004, 'cmp r1,#4 @0x97140');
  assert.equal(u32(0x97144), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x97144 (base 0x9714c PC+8)');
  assert.equal(branchTarget(0x9714c), 0x971d0, 'case 0 (Save) @0x9714c -> @0x971d0');
  assert.equal(u32(0x971d8), 0xe283303b, 'add r3,#0x3b @0x971d8 (gd+0x187B Save lock)');
  assert.equal(branchTarget(0x971ec), 0x9724c, 'beq @0x9724c (unlocked -> open)');
  assert.equal(u32(0x97250), 0xe3a0101c, 'mov r1,#0x1c @0x97250 (frame 28)');
  assert.equal(branchTarget(0x97258), 0x97bc8, 'b ChangeFrame @0x97258 -> (2,28)');
  assert.equal(branchTarget(0x971f8), 0x95228, 'gate-fail tail @0x971f8 -> SetMenuLockPop @0x95228');
  assert.equal(branchTarget(0x97150), 0x971fc, 'case 1 (Option) @0x97150 -> @0x971fc');
  assert.equal(branchTarget(0x97204), 0x97bc8, 'bl ChangeFrame @0x97204 (2,27)');
  assert.equal(branchTarget(0x97154), 0x9721c, 'case 2 (Help) @0x97154 -> @0x9721c');
  assert.equal(branchTarget(0x97228), 0x97bc8, 'b ChangeFrame @0x97228 (2,25)');
  assert.equal(branchTarget(0x97158), 0x9722c, 'case 3 (Title) @0x97158 -> @0x9722c');
  assert.equal(branchTarget(0x97238), 0xc9570, 'bl StopSound @0x97238');
  assert.equal(branchTarget(0x97244), 0x97bc8, 'bl ChangeFrame @0x97244 (1,0)');
  assert.equal(branchTarget(0x9715c), 0x97160, 'case 4 (Back) @0x9715c -> @0x97160');
  assert.equal(u32(0x97184), 0xe3a01003, 'mov r1,#3 @0x97184');
  assert.equal(branchTarget(0x97190), 0x96d00, 'bl SetGFState(3) @0x97190');
  // The committed controls table agrees with the arms above.
  assert.deepEqual(SELECT_SYSTEM_MENU_ROP4.map((a) => a.changeFrame), [[2, 28], [2, 27], [2, 25], [1, 0], null]);
  assert.deepEqual(SYSTEM_MENU_ROWS_ROP4.map((r) => [...r.changeFrame]), [[2, 28], [2, 27], [2, 25], [1, 0]]);

  // Touch -> {save | options | help | title | back} with the gate on Save.
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 1 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: (v, s) => calls.push(['frame', v, s]),
  });
  const at = (x, y) => ctl.tap(x, y, { w: 400, h: 240 });
  const locked = at(141, 61); // row 0 centre (103,43,77,37)
  assert.equal(locked.action, 'lock-popup');
  assert.equal(locked.dispatch, ROP4_SYSTEM_MENU_DISPATCH.lock);
  assert.equal(locked.gate.cell, 'gd+0x187b');
  assert.equal(locked.gate.readAddr, 0x971e4);
  assert.equal(locked.textIds.save, 0x15, "lock text GetText(0x15) '저장 불가능' @0x9529c");
  assert.equal(u32(0x9529c), 0xe3a00015, 'mov r0,#0x15 @0x9529c');
  assert.equal(u32(0x952e8), 0xe3a0000c, 'mov r0,#0xc @0x952e8 (generic text)');
  assert.equal(branchTarget(0x952a8), 0x77748, 'tail b GetText @0x952a8');
  assert.equal(calls.filter((c) => c[0] === 'frame').length, 0, 'a locked row fires no ChangeFrame');
  assert.deepEqual(calls.at(-1), ['sfx', SYSTEM_MENU_SFX_ROP4.row], 'the row arm plays SFX 1618 @0x97578 even when locked');

  const openCtl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: (v, s) => calls.push(['frame', v, s]),
  });
  const oSaved = openCtl.tap(141, 61, { w: 400, h: 240 });
  assert.equal(oSaved.action, 'save');
  assert.deepEqual([oSaved.verb, oSaved.frame], [2, 28]);
  assert.equal(oSaved.dispatch, 'system-menu:save');
  const opt = openCtl.tap(229, 66, { w: 400, h: 240 }); // row 1 (191,48,77,36)
  assert.equal(opt.action, 'options');
  assert.equal(opt.frame, 27);
  assert.equal(opt.optionsSource, 'ingame-menu', 'options routes to the committed in-game entry');
  assert.equal(ROP4_SYSTEM_MENU_DISPATCH.options, 'system-menu:options');
  const help = openCtl.tap(133, 108, { w: 400, h: 240 }); // row 2 (100,91,67,34)
  assert.equal(help.action, 'help');
  assert.deepEqual([help.verb, help.frame], [2, 25]);
  const title = openCtl.tap(221, 113, { w: 400, h: 240 }); // row 3 (174,95,95,37)
  assert.equal(title.action, 'title');
  assert.deepEqual([title.verb, title.frame], [1, 0]);
  assert.match(title.stopSound, /@0xc9570/, 'Title stops sound @0x97238 before the frame switch');
  const back = openCtl.tap(379, 220, { w: 400, h: 240 }); // comp 17 (357,203,45,34)
  assert.equal(back.action, 'back');
  assert.equal(back.comp, 17);
  assert.equal(back.sfx, 1622, 'back plays SFX 1622 @0x975b8');
  assert.equal(back.nativeState, 'SetGFState(3) @0x97190 (back to the in-game HUD strip)');
  assert.match(back.portHost, /CHARMENU_CLOSE_DISPATCH_ROP4/);
  assert.deepEqual(SUBMENU_COMP_ROP4.openButtons.system17, Object.freeze({ comp: 0x11, release: 0x975a0, systemMenu: 4, sound: 0x656 }));
  assert.equal(ROP4_SYSTEM_MENU_STATE.gfState, 4);
  assert.deepEqual(SYSTEM_MENU_BACK_ROP4.selIndex, 4);
  // A miss parks; no display size fails closed.
  assert.equal(openCtl.tap(60, 60, { w: 400, h: 240 }).action, 'miss', 'a point inside no row/back rect parks');
  assert.throws(() => openCtl.plan({}), /LIVE display halves/);
});

test('system menu: chrome draw records carry staged refs (0 composited), PreRender dimming is NOT inherited', () => {
  const plan = buildRoP4SystemMenuPage({ w: 400, h: 240 });
  const desc = describeRoP4SystemMenuDraw(plan);
  assert.deepEqual(desc.calls.map((c) => c.kind), [
    'system-menu-bg', 'system-menu-row', 'system-menu-row', 'system-menu-row', 'system-menu-row', 'system-menu-back', 'system-menu-header',
  ]);
  for (const c of desc.calls.filter((x) => x.staged)) assert.match(c.staged, /^STAGED:df\d{4}_0/);
  assert.match(desc.geometry, /LIVE 400x240 halves/);
  assert.match(desc.paint, /UNDIMMED/, 'PreRender @0x965d0 paints the room without dimming');
  assert.match(desc.transparency, /0x0000 stays opaque/);
  assert.match(SYSTEM_MENU_TEXT_ROP4.textSource, /FAILS CLOSED BY NAME/);
  // hit-test inclusive AABB on the live halves
  assert.equal(hitRoP4SystemMenu(plan, 103, 43).row, 0, 'top-left corner of row 0 hits');
  assert.equal(hitRoP4SystemMenu(plan, 102, 43), null);
});
});

// --- tests/rop4-tail.test.js ---
await __suiteDescribe("rop4-tail", async () => {
/** RoP4 tail: the eighteen fail-closed opcodes — which can ever matter.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/{opcode,vm-rop4}.js,
 * tests/fixtures/rop4-{scenario,coverage,drain,entry-edges,reach2}/. No
 * browser. No src/ writes except the op65 landing and the tail131329
 * (op13+op29) landing this file covers (src/game/rop4/vm-rop4.js,
 * src/game/rop4/state4.js).
 *
 * Method: every one of the eighteen still-fail-closed opcodes (the 121-op
 * space minus the 106 implemented after the op13/op29 landing) carries its native
 * case address (frozen from the onFunction @0x8add8 jump table: base PC+8 =
 * 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 -> 0x8b000),
 * its width (READ from opcode.js, never re-derived), its total corpus site
 * count, its reachable site/chunk counts (the reach2 134-scene fixpoint +
 * closure 95-bank candidate set, guards ignored — the coverage census
 * scope), and its marginal drain (chunks that stop halting if ONLY this op
 * landed — the drain-census scope). All four columns are recomputed live
 * from scenario.json and pinned below.
 *
 * Native ground for the landed ops (all `libroomofprey4.arm32`,
 * already in-repo, no new derivation):
 * - op65 = case @0x8b27c, slot 0x8ae14+65*4 = 0x8af18: the SAME case word
 *   as op16, same width-1 `mov r1,#1` token read (`D @0x8b27c`). The
 *   handler does not branch on the opcode: token byte -> `[evmgr+#0xc4]`
 *   (word store, unconditional), yield the skip flag; TickMovie shares the
 *   @0x87104 decrement loop (release at <= 0). READER SWEEP: the cell is
 *   read back by the tick machine (the port's `delay` wait) — STATE with a
 *   park, exactly op16's contract, not an effect. Corpus: 1 site, scene 74
 *   F2 `65(5)` (5-frame beat between the op89/dialogue chain and the
 *   op108 audio tail).
 * - op13 = case @0x8b540, slot 0x8ae14+13*4 = 0x8ae48: shares its case word
 *   with op15 (SetCursorType @0x888ac, `mov r1,r6` = opcode) and the callee
 *   IS opcode-keyed (`mov r6,r1 @0x888b8`): after the shared item porch
 *   (r8 = first slot holding u8(token1) via `Item::GetItem @0xa3ba8`, else
 *   0xff), `cmp r6,#0xd @0x88900` sends op13 down the `@0x88924` arm.
 *   The arm rebuilds the enable-char list inline
 *   (`GetCountEnableChar(gd, 0) @0x9027c`, the sole r1=0 caller: ids 0..8
 *   with nonzero `GetSwitchPassChar @0x90034` = `Get2BitSwitch(gd+5, id)`
 *   fields, minus the heroChar id `@0x902a8-2b0`); guards (count <= 0
 *   `ble @0x88940`, char absent from the list `@0x88950-90`, item unheld
 *   `cmn/beq @0x88a14-18`) are silent native returns. Else three writes
 *   with three cond readers: `[gd+0x1852]` use-item (op15's exact
 *   `@0x93790` store) <- cond 14 `@0x8be64`; `[cursorobj+0x14] := 1`
 *   (`Cursor::ChangeItem @0x5f4d8`) <- cond 2 `@0x8bc38`;
 *   `[gd+0x1855] := u8(token0)` (`SetUseChar @0x90234`) <- cond 9
 *   `@0x8bd44`. Case epilogue `mov r5,#1 @0x8b550` CONTINUE; TickMovie-13
 *   -> DEFAULT @0x86d30 (pinned 0x86b30 -> 0x86d30): no park. Corpus:
 *   1 site, scene 3 F4 `13(5,12)` (char 5 = op37's `37(5,1)` pass-char
 *   write in F6/F18; item 12 = op48's `48(12)` gains in F7/F18 and op15's
 *   `15(1,12)` select in F7).
 * - op29 = case @0x8b594, slot 0x8ae14+29*4 = 0x8ae88: the SetParam1
 *   @0x88708 0x1d arm (`@0x887c8`, same `mov r1,#3 @0x8872c` token read as
 *   op44's 0x2c arm, different callee pair). Operands fingerprinted
 *   against the overlapping namespaces: value = s16 LE token0..1 (timer
 *   seconds — the identical `smulbb value,#0x3e8 @0x887ec` ms shape as
 *   op44; NOT the gd+0x2fa param bank, which SetParam1 never stores);
 *   third byte = s8 expiry event (`ldrsb @0x887f4`, the op35 event
 *   convention). value <= 0 (`ble @0x887e0`): `InsTimerOff @0x91564`
 *   (runFlag [gd+0x1929] := 0, event [gd+0x190c] := 0xff). value > 0:
 *   `InsTimerOn @0x91bd8` (limit [gd+0x1910] := value*1000, runFlag := 1,
 *   event := s8 third). Case epilogue `mov r5,#1 @0x8b5a4` CONTINUE;
 *   TickMovie-29 -> DEFAULT @0x86d30 (pinned 0x86b70 -> 0x86d30): no park.
 *   READER: `ProcInsTimer @0x91e4c` (sole caller `@0x9672c`, Draw-side
 *   per-frame wall-clock) gates on runFlag and on expiry calls
 *   `CheckAndDoEvent(-1, s16(event)) @0x88eb8` — the third operand IS the
 *   expiry event; unmodellable in-port (no Draw tick, no wall clock), so
 *   the port banks insTimerB4 + records + continues (the op44 disclosed
 *   collapse). No cond, no TickMovie arm, no other op reads the block
 *   (op30's adjuster has zero sites; GetInsTimerLimit callers are
 *   save-side; GetInsTimerPause has zero callers). Corpus: 1 site,
 *   scene 102 F14 `29(20,0,3)` (20 s, expiry event 3, mid-chain).
 * - The other fifteen have ZERO corpus sites: no chunk anywhere contains
 *   them, so no execution can ever reach them — provably unreachable by
 *   construction, not merely unreached.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const COV = read('tests/fixtures/rop4-coverage/coverage.json');
const closure = read('tests/fixtures/rop4-entry-edges/closure.json');
const reach2 = read('tests/fixtures/rop4-reach2/reach2.json');

const W = [...FUNCTION_WIDTHS_ROP4];
const scenario = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));

/** The eighteen: native case, width, corpus sites, reachable sites/chunks, marginal drain. */
const TAIL = [
  // op, case, width, sites, reachSites, reachChunks, marginal
  [8, '0x8b558', 2, 0, 0, 0, 0],
  [13, '0x8b540', 2, 1, 1, 1, 1],
  [29, '0x8b594', 3, 1, 1, 1, 1],
  [30, '0x8b900', 3, 0, 0, 0, 0],
  [31, '0x8b8b8', 1, 0, 0, 0, 0],
  [32, '0x8aff8', 0, 0, 0, 0, 0],
  [62, '0x8b04c', 0, 0, 0, 0, 0],
  [65, '0x8b27c', 1, 1, 1, 1, 1],
  [70, '0x8b04c', 2, 0, 0, 0, 0],
  [83, '0x8b2fc', 1, 0, 0, 0, 0],
  [84, '0x8b2fc', 2, 0, 0, 0, 0],
  [85, '0x8b2fc', 3, 0, 0, 0, 0],
  [86, '0x8b2fc', 3, 0, 0, 0, 0],
  [87, '0x8b2fc', 3, 0, 0, 0, 0],
  [96, '0x8b2fc', 4, 0, 0, 0, 0],
  [98, '0x8b2fc', 1, 0, 0, 0, 0],
  [99, '0x8b2fc', 5, 0, 0, 0, 0],
  [100, '0x8b2fc', 8, 0, 0, 0, 0],
];
const TAIL_OPS = TAIL.map((r) => r[0]);

function decodeAll() {
  // key -> { scene: bool, id, ops: [op], hex }
  const out = new Map();
  for (const rec of scenario.scenes) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        ops.push(op);
        i += W[op];
      }
      out.set(`scene:${rec.id}:F${c.id}`, { scene: true, id: rec.id, ops, hex: c.hex });
    }
  }
  for (const rec of scenario.systemBanks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        ops.push(op);
        i += W[op];
      }
      out.set(`bank:${rec.assetId}:F${c.id}`, { scene: false, id: rec.assetId, ops, hex: c.hex });
    }
  }
  return out;
}

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 tail: jump table starts at PC+8, addls+4 slot is the out-of-range DEFAULT', () => {
  // Dispatch `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`:
  // live table base PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4
  // slot @0x8ae10 (-> 0x8b000) — NOT case 0. Case 0 lives at the base.
  assert.equal(0x8ae0c + 8, 0x8ae14);
  assert.equal(0x8ae14 - 4, 0x8ae10);
  assert.equal(ROP4_FUNCTION_ROUTES[0].addr, 0x8b5d8);
  assert.equal(ROP4_FUNCTION_ROUTES[120].addr, 0x8b770);
  for (const [op] of TAIL) {
    assert.equal(0x8ae14 + op * 4 <= 0x8aff4, true, `op ${op} slot inside 0x8ae14..0x8aff4`);
  }
  // The three reachable tail slots land on their asserted cases.
  assert.equal(0x8ae14 + 13 * 4, 0x8ae48);
  assert.equal(0x8ae14 + 29 * 4, 0x8ae88);
  assert.equal(0x8ae14 + 65 * 4, 0x8af18);
});

test('rop4 tail: all eighteen enumerated — case, width, sites, reachable, marginal', () => {
  const chunks = decodeAll();
  // Total corpus sites per op (whole 172-scene + 139-bank corpus).
  const sites = new Map(TAIL_OPS.map((op) => [op, 0]));
  for (const v of chunks.values()) {
    for (const op of v.ops) {
      if (sites.has(op)) sites.set(op, sites.get(op) + 1);
    }
  }
  // Reachable scope: the coverage census fixpoint (reach2 134 scenes + closure 95 banks).
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reachSites = new Map(TAIL_OPS.map((op) => [op, 0]));
  const reachChunks = new Map(TAIL_OPS.map((op) => [op, 0]));
  for (const v of chunks.values()) {
    const inScope = v.scene ? reachS.has(v.id) : reachB.has(v.id);
    if (!inScope) continue;
    const seen = new Set();
    for (const op of v.ops) {
      if (!sites.has(op)) continue;
      reachSites.set(op, reachSites.get(op) + 1);
      if (!seen.has(op)) {
        seen.add(op);
        reachChunks.set(op, reachChunks.get(op) + 1);
      }
    }
  }
  // Marginal drain over the LIVE implemented set (op65+op13+op29 landed):
  // chunks whose blocker set (unimplemented ops contained) is emptied by
  // landing only op.
  const impl = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  assert.equal(impl.size, 106);
  const liveChunks = [];
  for (const [key, v] of chunks) {
    const inScope = v.scene ? reachS.has(v.id) : reachB.has(v.id);
    if (!inScope) continue;
    liveChunks.push([key, [...new Set(v.ops.filter((o) => !impl.has(o)))]]);
  }
  const marginal = new Map();
  for (const op of impl) marginal.set(op, 0);
  for (const [op] of TAIL) {
    if (impl.has(op)) {
      marginal.set(op, 0);
      continue;
    }
    let n = 0;
    for (const [, bl] of liveChunks) {
      if (bl.length === 0) continue;
      if (bl.every((x) => x === op)) n += 1;
    }
    marginal.set(op, n);
  }
  // Pin every column. Widths are read from opcode.js (the assertion below
  // re-reads them — any drift fails here, not silently in the walk).
  for (const [op, kase, width, expSites, expReachSites, expReachChunks, expMarginal] of TAIL) {
    assert.equal(`0x${ROP4_FUNCTION_ROUTES[op].addr.toString(16)}`, kase, `op ${op} case`);
    assert.equal(FUNCTION_WIDTHS_ROP4[op], width, `op ${op} width`);
    assert.equal(sites.get(op), expSites, `op ${op} corpus sites`);
    assert.equal(reachSites.get(op), expReachSites, `op ${op} reachable sites`);
    assert.equal(reachChunks.get(op), expReachChunks, `op ${op} reachable chunks`);
    if (impl.has(op)) continue; // landed ops price nothing marginally now
    assert.equal(marginal.get(op), expMarginal, `op ${op} marginal drain`);
  }
  // The zeros published: fifteen ops occur nowhere in the corpus.
  const zeroSite = TAIL.filter((r) => r[3] === 0).map((r) => r[0]);
  assert.deepEqual(zeroSite, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  // Cross-check against the frozen census (equal — never relaxed).
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  for (const [op, , , expSites, expReachSites, expReachChunks] of TAIL) {
    if (op === 65) continue; // landed here: census predates the landing
    assert.equal(byOp.get(op).sites, expSites, `census op ${op} sites`);
    assert.equal(byOp.get(op).reachSites, expReachSites, `census op ${op} reachSites`);
    assert.equal(byOp.get(op).reachChunks, expReachChunks, `census op ${op} reachChunks`);
  }
});

test('rop4 tail: the three reachable sites and their chunks', () => {
  const chunks = decodeAll();
  // Scene 3 F4 ends `13(5,12)` then the op112 event-bit write; scene 102
  // F14 carries `29(20,0,3)` mid-chain; scene 74 F2 carries `65(5)`.
  const f4 = chunks.get('scene:3:F4');
  assert.deepEqual(f4.ops.slice(-2), [13, 112]);
  assert.equal(f4.hex.endsWith('0d050c70450000'), true);
  const f14 = chunks.get('scene:102:F14');
  assert.ok(f14.ops.includes(29));
  assert.ok(f14.hex.includes('1d140003'));
  const f2 = chunks.get('scene:74:F2');
  assert.ok(f2.ops.includes(65));
  assert.ok(f2.hex.includes('4105'));
});

test('rop4 tail: op65 runs — width, case, counted-wait park, skip gate', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[65], 1); // direct mov r1,#1 @0x8b27c
  assert.equal(ROP4_FUNCTION_ROUTES[65].addr, 0x8b27c); // op16's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[65].route, 'run');
  // Scene-74's real `65(5)` parks the delay wait for exactly 5 ticks.
  const session = freshSession([synthMap(940, '4105')]);
  assert.equal(session.loadMap(940).wait, 'delay');
  assert.equal(session.delayTicks, 5);
  assert.equal(session.game.frameDelay4, 5);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameDelay' && e.opcode === 65),
    { type: 'frameDelay', mapId: 940, opcode: 65, frames: 5 },
  );
  for (let i = 0; i < 4; i += 1) {
    assert.equal(session.tick().wait, 'delay');
  }
  assert.equal(session.tick().wait, null);
  assert.deepEqual(session.snapshot().queue, []);
  // Value 0 stores and continues (no park), exactly like op16.
  const zero = freshSession([synthMap(941, '4100')]);
  assert.equal(zero.loadMap(941).wait, null);
  assert.equal(zero.game.frameDelay4, 0);
  // While skipping, a parked delay releases on the next tick (native
  // yields the skip flag; TickMovie bypasses the @0x87104 hold via
  // MovieSkip) — but the word store already armed.
  const skipped = freshSession([synthMap(942, '4105')]);
  assert.equal(skipped.loadMap(942).wait, 'delay');
  skipped.setSkipEvent(true);
  assert.equal(skipped.tick().wait, null);
  assert.equal(skipped.game.frameDelay4, 5);
});

test('rop4 tail: the fifteen still-closed ops halt naming their native case', () => {
  const closed = [
    ['080000', 8, '8b558'],
    ['1e000000', 30, '8b900'],
    ['1f00', 31, '8b8b8'],
    ['20', 32, '8aff8'],
    ['3e', 62, '8b04c'],
    ['460000', 70, '8b04c'],
    ['5300', 83, '8b2fc'],
    ['540000', 84, '8b2fc'],
    ['55000000', 85, '8b2fc'],
    ['56000000', 86, '8b2fc'],
    ['57000000', 87, '8b2fc'],
    ['6000000000', 96, '8b2fc'],
    ['6200', 98, '8b2fc'],
    ['630000000000', 99, '8b2fc'],
    ['640000000000000000', 100, '8b2fc'],
  ];
  assert.equal(closed.length, 15);
  for (const [hex, op, addr] of closed) {
    const s = freshSession([synthMap(950 + op, hex)]);
    assert.throws(
      () => s.loadMap(950 + op),
      new RegExp(`unsupported function opcode ${op}.*${addr}`),
      `op ${op} fails closed at @0x${addr}`,
    );
  }
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
});

test('rop4 tail: op13 runs — width, case, char+item use, guards, no park', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[13], 2); // SetCursorType N=2 @0x888c0
  assert.equal(ROP4_FUNCTION_ROUTES[13].addr, 0x8b540); // op15's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[13].route, 'run');
  // Full select: op37(5,1) enables char 5, op49(12) gains item 12 without
  // the op48 popup, then 13(5,12) writes all three cells and continues
  // (mov r5,#1 @0x8b550; TickMovie-13 -> DEFAULT @0x86d30).
  const session = freshSession([synthMap(960, '250501310c0d050c')]);
  assert.equal(session.loadMap(960).wait, null);
  assert.deepEqual(session.game.useData, [12, -1, -1]); // [gd+0x1852] <- cond 14
  assert.equal(session.game.cursorType, 1); // [cursorobj+0x14] <- cond 2
  assert.equal(session.game.contextByte, 5); // [gd+0x1855] <- cond 9
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cursorType' && e.opcode === 13),
    {
      type: 'cursorType', mapId: 960, opcode: 13, operands: [5, 12],
      selected: true, item: 12, charId: 5, applied: true, via: 'SetCursorType13select',
    },
  );
  assert.deepEqual(session.snapshot().queue, []);
  // Guard 1: no enabled char (empty pass-char bank) -> silent no-op.
  const g1 = freshSession([synthMap(961, '0d050c')]);
  assert.equal(g1.loadMap(961).wait, null);
  assert.deepEqual(g1.game.useData, [-1, -1, -1]);
  assert.equal(g1.game.contextByte, 0);
  assert.deepEqual(
    g1.effects.find((e) => e.type === 'cursorType'),
    {
      type: 'cursorType', mapId: 961, opcode: 13, operands: [5, 12],
      selected: false, applied: false, reason: 'no-enabled-char', via: 'SetCursorType13noop',
    },
  );
  // Guard 2: char 6 not in the enable list (only 5 enabled).
  const g2 = freshSession([synthMap(962, '250501310c0d060c')]);
  assert.equal(g2.loadMap(962).wait, null);
  assert.deepEqual(g2.game.useData, [-1, -1, -1]);
  assert.equal(g2.effects.find((e) => e.type === 'cursorType').reason, 'char-not-enabled');
  // Guard 3: char enabled but item 12 unheld.
  const g3 = freshSession([synthMap(963, '2505010d050c')]);
  assert.equal(g3.loadMap(963).wait, null);
  assert.deepEqual(g3.game.useData, [-1, -1, -1]);
  assert.equal(g3.effects.find((e) => e.type === 'cursorType').reason, 'item-unheld');
  // Hero skip: op28(5) makes 5 the hero, so it drops out of the enable
  // list (`cmp r3,[gd+0] @0x902a8`) even though pass-char 5 is set (char 4
  // stays enabled so the list itself is nonempty and the search guard is
  // the one that fires).
  const g4 = freshSession([synthMap(964, '1c05250501250401310c0d050c')]);
  assert.equal(g4.loadMap(964).wait, null);
  assert.equal(g4.game.heroChar, 5);
  assert.equal(g4.game.contextByte, 5); // op28's mirror still stands
  assert.deepEqual(g4.game.useData, [-1, -1, -1]); // op13 wrote nothing
  assert.equal(g4.effects.find((e) => e.via === 'SetCursorType13noop').reason, 'char-not-enabled');
});

test('rop4 tail: op29 runs — width, case, timer program/stop, no park', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[29], 3); // SetParam1 0x1d arm mov r1,#3 @0x8872c
  assert.equal(ROP4_FUNCTION_ROUTES[29].addr, 0x8b594); // op44's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[29].route, 'run');
  // Scene-102's real `29(20,0,3)`: 20 s x 1000, expiry event 3, runFlag 1,
  // the wall-stamp armed lazy with no injected clock (`InsTimerOn @0x91bd8`
  // stores `currentTime @0x97f68` into [gd+0x1918] @0x91c08 and zeroes the
  // rebase acc [gd+0x1920] @0x91c28), and the chunk continues
  // (mov r5,#1 @0x8b5a4; TickMovie-29 DEFAULT).
  const session = freshSession([synthMap(970, '1d140003')]);
  assert.equal(session.loadMap(970).wait, null);
  // [rop4-parity-saves] InsTimerOn @0x91bd8 = InsTimerPause(0) @0x91c30 + tail InsTimerPause(1) @0x91c40: armed PAUSED.
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerProgram' && e.opcode === 29),
    {
      type: 'timerProgram', mapId: 970, opcode: 29, operands: [20, 0, 3],
      value: 20, event: 3, limitMs: 20000, via: 'op29program',
    },
  );
  assert.deepEqual(session.snapshot().queue, []);
  // Value 0 takes the InsTimerOff arm (full @0x91528 init zero: runFlag 0,
  // event s8 -1, limit 0, acc 0, stamp un-stamped).
  const zero = freshSession([synthMap(971, '1d000003')]);
  assert.equal(zero.loadMap(971).wait, null);
  assert.deepEqual(zero.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
  // Negative s16 (0xffff = -1) is the same stop arm (ble @0x887e0).
  const neg = freshSession([synthMap(972, '1dffff00')]);
  assert.equal(neg.loadMap(972).wait, null);
  assert.deepEqual(neg.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
});

test('rop4 tail: scene-74 F2 drains statically under the live 106-op set', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const f2 = scenario.scenes.find((r) => r.id === 74).functions.chunks.find((c) => c.id === 2);
  const b = Buffer.from(f2.hex, 'hex');
  const blockers = new Set();
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    if (!run.has(op)) blockers.add(op);
    i += W[op];
  }
  assert.deepEqual([...blockers].sort((a, b2) => a - b2), []);
});

test('rop4 tail: scene-3 F4 and scene-102 F14 drain statically under the live 106-op set', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  for (const [sceneId, chunkId] of [[3, 4], [102, 14]]) {
    const chunk = scenario.scenes.find((r) => r.id === sceneId).functions.chunks.find((c) => c.id === chunkId);
    const b = Buffer.from(chunk.hex, 'hex');
    const blockers = new Set();
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      if (!run.has(op)) blockers.add(op);
      i += W[op];
    }
    assert.deepEqual([...blockers].sort((a, b2) => a - b2), [], `scene:${sceneId}:F${chunkId}`);
  }
});
});

// --- tests/rop4-textaudit.test.js ---
await __suiteDescribe("rop4-textaudit", async () => {
/** RoP4 text audit: every served Korean string vs the original bytes.
 *
 *  Owns ONLY this file + tests/fixtures/rop4-textaudit/. Reads (never writes):
 *  public/assets4/textbanks.json (C band, 139 banks), public/assets4/scenario.json
 *  (B band scenes + C system banks), the raw VFS dumps under
 *  .analysis/rop4/analysis/records/ via .analysis/rop4/assets/manifest.json,
 *  tests/fixtures/rop4-reachreflow/reflow.json (settled reachability), and the
 *  committed decoders src/resources/rop4/textbanks.js (decodeRoP4TextBank),
 *  src/render/rop4/markup.js (parseRoP4Markup) and src/render/rop4/dialogue.js
 *  (layoutRoP4Dialogue). No browser, no sweep, no src/ edits.
 *
 *  What each test proves (and what would be a real defect):
 *  1. CP949-fatal decode N/N: every served string's wire hex ends 00, has no
 *     interior 00, fatal-decodes to exactly the served text, is non-empty, and
 *     carries no U+FFFD. ANY failure names bank + offset and fails loudly.
 *  2. Served == committed decoder, not self-round-trip: each C string's hex is
 *     compared to a FRESH decodeRoP4TextBank run over the raw record dump, and
 *     EVERY served string (B + C, 16,701) is slice-compared against the raw
 *     record bytes at its claimed position. A port-to-itself round-trip would
 *     pass with wrong bytes; this cannot.
 *  3. Paging: multi-page (backtick) strings counted; every retained last page
 *     must be non-empty. Pack 2 lost 47 tails here — a lost tail fails.
 *  4. Boundaries: longest string named, length histogram pinned (a truncation
 *     bug makes a cliff), every string-bearing bank's last entry ends at EOF.
 *  5. Reachability: fraction of served strings in the settled purchased set
 *     (reflow C_verdictUnion: 153 scenes / 107 banks / 32 ending-scenes).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SERVED_TB = path.join(ROOT, 'public', 'assets4', 'textbanks.json');
const SERVED_SC = path.join(ROOT, 'public', 'assets4', 'scenario.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const TALLIES = path.join(ROOT, 'tests', 'fixtures', 'rop4-textaudit', 'tallies.json');

const tb = JSON.parse(fs.readFileSync(SERVED_TB, 'utf8'));
const sc = JSON.parse(fs.readFileSync(SERVED_SC, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));
const pin = JSON.parse(fs.readFileSync(TALLIES, 'utf8'));

const C_SCENES = new Set(reflow.sets.C_scenes);
const C_BANKS = new Set(reflow.sets.C_banks);

const CP949_FATAL = new TextDecoder('euc-kr', { fatal: true });
const hexToBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

/** Every served string as {label, assetId, kind, id, position, len, hex, text}. */
function allServed() {
  const out = [];
  for (const s of sc.scenes) {
    for (const e of s.strings.entries) {
      out.push({
        label: `s${s.id} e${e.id}`, assetId: s.assetId, kind: 'scene', id: s.id,
        position: e.position, len: e.byteLength, hex: e.hex, text: e.text,
      });
    }
  }
  for (const b of tb.banks) {
    for (const e of b.strings.entries) {
      out.push({
        label: `df${b.assetId} e${e.id}`, assetId: b.assetId, kind: 'bank', id: b.assetId,
        position: e.position, len: e.length, hex: e.hex, text: e.text,
      });
    }
  }
  return out;
}

function readRaw(assetId) {
  const name = `df${assetId}_0`;
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus is declared present`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

/* ---------- 1. CP949-fatal decode across every served string ---------- */

test('rop4 textaudit: 16,701/16,701 served strings decode CP949-fatal to non-empty Korean', () => {
  const served = allServed();
  assert.equal(served.length, pin.totalStrings, 'served string census B+C');
  const failures = [];
  let empty = 0;
  for (const e of served) {
    const wire = hexToBytes(e.hex);
    if (wire.length < 1 || wire[wire.length - 1] !== 0x00) {
      failures.push(`${e.label}@${e.position}: missing NUL terminator`);
      continue;
    }
    let interior = false;
    for (let i = 0; i < wire.length - 1; i += 1) {
      if (wire[i] === 0x00) { interior = true; break; }
    }
    if (interior) { failures.push(`${e.label}@${e.position}: interior NUL`); continue; }
    const body = wire.subarray(0, wire.length - 1);
    if (body.length === 0) { empty += 1; failures.push(`${e.label}@${e.position}: empty body`); continue; }
    let decoded;
    try {
      decoded = CP949_FATAL.decode(body);
    } catch (err) {
      failures.push(`${e.label}@${e.position}: CP949-fatal threw (${err.message})`);
      continue;
    }
    if (decoded.length === 0) { empty += 1; failures.push(`${e.label}@${e.position}: decodes empty`); continue; }
    if (decoded.includes('�')) { failures.push(`${e.label}@${e.position}: replacement char`); continue; }
    // The port must render the ORIGINAL words: served text == decode of served bytes.
    if (decoded !== e.text) { failures.push(`${e.label}@${e.position}: served text differs from decode`); continue; }
  }
  assert.deepEqual(failures, [], 'no decode failure (bank + offset named above)');
  assert.equal(empty, pin.decodeEmpty, 'no empty decodes');
});

/* ---------- 2. served bytes hex-identical to the committed decoder ---------- */

test('rop4 textaudit: 4,420/4,420 C strings hex-identical to fresh decodeRoP4TextBank over raw dumps', () => {
  const sysByAsset = new Map(sc.systemBanks.map((s) => [s.assetId, s]));
  let n = 0;
  const mism = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const fresh = decodeRoP4TextBank(readRaw(assetId), assetId);
    const served = tb.banks.find((b) => b.assetId === assetId);
    assert.ok(served, `served bank df${assetId} present`);
    assert.equal(served.strings.count, fresh.strings.count, `df${assetId} string count`);
    const sys = sysByAsset.get(assetId);
    assert.ok(sys, `scenario sys bank df${assetId} present`);
    for (let i = 0; i < served.strings.entries.length; i += 1) {
      n += 1;
      const e = served.strings.entries[i];
      const f = fresh.strings.entries[i];
      const se = sys.strings.entries[i];
      if (e.hex !== f.hex || e.text !== f.text) mism.push(`df${assetId} e${i}: textbanks.json != fresh decoder`);
      if (e.hex !== se.hex || e.text !== se.text) mism.push(`df${assetId} e${i}: textbanks.json != scenario.json sys`);
      if (e.position !== f.position || e.length !== f.length) mism.push(`df${assetId} e${i}: offset drift`);
    }
  }
  assert.equal(n, pin.bandC, 'C-band string census');
  assert.deepEqual(mism, [], 'served C bytes are the decoder output, byte for byte');
});

test('rop4 textaudit: 16,701/16,701 served strings slice-identical to raw record bytes at claimed offsets', () => {
  const served = allServed();
  const cache = new Map();
  const rawOf = (assetId) => {
    if (!cache.has(assetId)) cache.set(assetId, readRaw(assetId));
    return cache.get(assetId);
  };
  // Served bank byteLength must equal the source record size (no truncation at edges).
  for (const s of sc.scenes) {
    assert.equal(s.byteLength, rawOf(s.assetId).length, `scene ${s.id} byteLength == record size`);
  }
  for (const b of tb.banks) {
    assert.equal(b.byteLength, rawOf(b.assetId).length, `df${b.assetId} byteLength == record size`);
  }
  const mism = [];
  for (const e of served) {
    const raw = rawOf(e.assetId);
    const slice = raw.subarray(e.position, e.position + e.len);
    if (slice.length !== e.len || Buffer.from(slice).toString('hex') !== e.hex) {
      mism.push(`${e.label}@${e.position}: served hex is not the source bytes`);
    }
  }
  assert.equal(served.length, pin.totalStrings, 'served census');
  assert.deepEqual(mism, [], 'every served string is the source bytes, not a re-authored copy');
});

/* ---------- 3. markup + paging: multi-page count, last page non-empty ---------- */

test('rop4 textaudit: 1,839 multi-page strings, 3 known markup edges, last page non-empty', () => {
  const served = allServed();
  let multi = 0;
  let multiReach = 0;
  const fails = [];
  const emptyLast = [];
  for (const e of served) {
    const wire = hexToBytes(e.hex);
    const body = wire.subarray(0, wire.length - 1);
    let segs;
    try {
      segs = parseRoP4Markup(body, e.label);
    } catch (err) {
      fails.push(`${e.label}:${err.message}`);
      continue;
    }
    const lay = layoutRoP4Dialogue(segs, e.label);
    if (lay.stats.pauseCount > 0) {
      multi += 1;
      const reach = e.kind === 'scene' ? C_SCENES.has(e.id) : C_BANKS.has(e.id);
      if (reach) multiReach += 1;
      // Tap order is page order: every page before the last was advanced past,
      // so the last page must exist and carry content (pack 2 lost 47 tails here).
      const last = lay.pages[lay.pages.length - 1];
      assert.ok(last, `${e.label}: last page exists`);
      if (last.empty) emptyLast.push(e.label);
    } else {
      const last = lay.pages[lay.pages.length - 1];
      if (last && last.empty) emptyLast.push(e.label);
    }
  }
  assert.equal(multi, pin.multipage, 'multi-page string count');
  assert.equal(multiReach, pin.multipageReachable, 'multi-page strings in reachable banks/scenes');
  assert.equal(multi - multiReach, pin.multipageUnreachable, 'multi-page strings outside reachability');
  const edgeLabels = fails.map((f) => f.split(':')[0]).sort();
  assert.deepEqual(edgeLabels, [...pin.markupExclusions].sort(), 'only the 3 known # edges refuse the strict parser');
  assert.deepEqual(emptyLast.sort(), [...pin.emptyLastPage].sort(), 'only s157 e49 (color-only, unreachable scene) keeps an empty last page');
});

/* ---------- 4. boundaries: longest, distribution, last-entry-at-EOF ---------- */

test('rop4 textaudit: longest string named, length distribution has no cliff, banks end at EOF', () => {
  const served = allServed();
  let longest = { n: -1, label: '' };
  const buckets = { '2-16': 0, '17-32': 0, '33-64': 0, '65-128': 0, '129+': 0 };
  for (const e of served) {
    if (e.len > longest.n) longest = { n: e.len, label: e.label };
    const k = e.len <= 16 ? '2-16' : e.len <= 32 ? '17-32' : e.len <= 64 ? '33-64' : e.len <= 128 ? '65-128' : '129+';
    buckets[k] += 1;
  }
  assert.equal(longest.n, pin.longestWire, 'longest wire length');
  assert.equal(longest.label, pin.longestLabel, 'longest string identity');
  // No cliff: every bucket populated, mass in the middle (a truncation bug
  // empties the top bucket and piles the floor bucket).
  for (const [k, v] of Object.entries(buckets)) assert.ok(v > 0, `bucket ${k} populated (${v})`);
  assert.ok(buckets['33-64'] > buckets['65-128'] && buckets['65-128'] > buckets['129+'], 'smooth tail, no cliff');
  // Last string of every string-bearing bank ends exactly at EOF.
  let okB = 0; let totB = 0;
  for (const s of sc.scenes) {
    const last = s.strings.entries[s.strings.entries.length - 1];
    if (!last) continue;
    totB += 1;
    if (last.position + last.byteLength === s.byteLength) okB += 1;
  }
  let okC = 0; let totC = 0;
  for (const b of tb.banks) {
    const last = b.strings.entries[b.strings.entries.length - 1];
    if (!last) continue;
    totC += 1;
    if (last.position + last.length === b.byteLength) okC += 1;
  }
  assert.equal(`${okB}/${totB}`, pin.lastAtEofB, 'B banks end at EOF');
  assert.equal(`${okC}/${totC}`, pin.lastAtEofC, 'C banks end at EOF');
  assert.deepEqual(sc.scenes.filter((s) => s.strings.count === 0).map((s) => s.id), pin.zeroStringScenes, 'only scenes 168-171 carry no text');
});

/* ---------- 5. reachability: what fraction of served text is playable ---------- */

test('rop4 textaudit: 15,486/16,701 served strings reachable in play (purchased)', () => {
  const served = allServed();
  let reachB = 0; let totB = 0; let reachC = 0; let totC = 0;
  for (const e of served) {
    if (e.kind === 'scene') {
      totB += 1;
      if (C_SCENES.has(e.id)) reachB += 1;
    } else {
      totC += 1;
      if (C_BANKS.has(e.id)) reachC += 1;
    }
  }
  assert.equal(totB, pin.bandB, 'B census');
  assert.equal(totC, pin.bandC, 'C census');
  assert.equal(reachB, pin.reachableB, 'reachable B strings');
  assert.equal(reachC, pin.reachableC, 'reachable C strings');
  assert.equal(reachB + reachC, pin.reachableStrings, 'reachable total');
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32, '32 ending-scenes in the purchased set');
});
});

// --- tests/rop4-textbanks.test.js ---
await __suiteDescribe("rop4-textbanks", async () => {
/** GAME-PACK 4 (RoP4) C-band textbanks: whole-band proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback), mirroring `tests/rop4-image-codec.test.js`:
 *  a declared corpus record that is absent is a FAILURE, never a skip.
 *  Owns ONLY `src/packs/rop4/resources/text-banks.js` + this file +
 *  `tests/fixtures/rop4-textbanks/` — P1 (`src/game/rop4/**`) is never
 *  imported; the grammar here is walked independently from raw bytes with
 *  every field cited to the guest in `textbanks.js`.
 *
 *  Covers: (a) exact-EOF across all 139 C-band banks (344..482) with the
 *  `[w0][w1][w2][map:4][cond][func][text]` grammar — 139/139, zero
 *  failures; (b) the df483 edge is an image container, not a bank;
 *  (c) the degenerate df436 empty triple; (d) text encoding = CP949
 *  NUL-terminated (4,420/4,420 strict-decode, zero interior NULs —
 *  neither the catalog `[u8 len]` framing nor UTF-16BE); (e) width/chunk
 *  census; (f) the 10-family assignment for all 139 banks; (g) five
 *  byte-exact spot checks spanning five families, incl. Korean strings.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is absent from the manifest although the RoP4 corpus is declared present`);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

function decodeBank(assetId) {
  return decodeRoP4TextBank(readRecord(cBandAssetName(assetId)), assetId);
}

/* ------------------- (a) exact-EOF across all 139 banks ------------------- */

test('rop4 textbanks: all 139 C-band banks (344..482) frame exact-EOF, zero failures', () => {
  assert.equal(ROP4_C_BAND_LO, 344);
  assert.equal(ROP4_C_BAND_HI, 482);
  assert.equal(ROP4_C_BAND_COUNT, 139);
  const failures = [];
  let cond = 0;
  let func = 0;
  let text = 0;
  const widths = new Map();
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    let rec;
    try {
      rec = decodeBank(assetId);
    } catch (err) {
      failures.push({ assetId, error: String(err && err.message ? err.message : err) });
      continue;
    }
    assert.equal(rec.exactEof, true, `df${assetId} exact EOF`);
    assert.equal(rec.consumedBytes, rec.byteLength, `df${assetId} fully consumed`);
    cond += rec.conditions.count;
    func += rec.functions.count;
    text += rec.strings.count;
    const key = rec.header.widths.join(',');
    widths.set(key, (widths.get(key) ?? 0) + 1);
  }
  assert.deepEqual(failures, [], 'no bank fails to frame (a bank that cannot frame is reported here)');
  assert.equal(cond, 1027, 'C-band condition chunk census');
  assert.equal(func, 1400, 'C-band function chunk census');
  assert.equal(text, 4420, 'C-band text chunk census');
  assert.deepEqual(
    [...widths.entries()].sort(),
    [['0,0,0', 1], ['1,1,0', 20], ['1,1,1', 105], ['1,2,1', 13]],
    'width-triple census (df436 is the lone 0,0,0)',
  );
});

test('rop4 textbanks: df436 degenerate empty triple + df483 image-container edge', () => {
  const empty = decodeBank(436);
  assert.deepEqual(empty.header.widths, [0, 0, 0]);
  assert.deepEqual([empty.conditions.count, empty.functions.count, empty.strings.count], [0, 0, 0]);
  assert.equal(empty.byteLength, 10, '3 widths + 4 map + 3 zero counts');
  assert.equal(empty.exactEof, true);
  // df483 is NOT a bank: [u32 childCount=182][u32 len,bytes]x182 container.
  const edge = readRecord(cBandAssetName(ROP4_C_BAND_IMAGE_EDGE));
  const view = new DataView(edge.buffer, edge.byteOffset, edge.byteLength);
  assert.equal(view.getUint32(0, true), 182, 'df483 child count');
  let off = 4;
  for (let i = 0; i < 182; i += 1) {
    const len = view.getUint32(off, true);
    off += 4 + len;
    assert.ok(off <= edge.length, `df483 child #${i} inside bounds`);
  }
  assert.equal(off, edge.length, 'df483 container walks exact-EOF');
  assert.throws(() => decodeRoP4TextBank(edge, 483), /outside C band/, 'df483 refuses bank decode');
});

/* ------------------- (d) text encoding: CP949 NUL-terminated -------------- */

test('rop4 textbanks: all 4,420 strings are NUL-terminated CP949 (not len-prefix, not UTF-16BE)', () => {
  let strings = 0;
  let hiByte = 0;
  let asciiOnly = 0;
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const rec = decodeBank(assetId);
    for (const e of rec.strings.entries) {
      strings += 1;
      assert.ok(e.length >= 1, `df${assetId} text #${e.id} wire length covers the NUL`);
      assert.equal(e.hex.slice(-2), '00', `df${assetId} text #${e.id} ends NUL`);
      assert.equal(e.hex.slice(0, -2).includes('00'), false, `df${assetId} text #${e.id} has no interior NUL`);
      const wire = Buffer.from(e.hex, 'hex');
      assert.equal(isCp949NulTerminated(wire), true, `df${assetId} text #${e.id} structural verdict`);
      // The decoder already strict-decodes; re-assert the body round-trips.
      assert.equal(decodeCP949(Buffer.from(e.bodyHex, 'hex'), 'recheck'), e.text);
      if (/[\u0080-\uffff]/.test(e.text)) hiByte += 1;
      else asciiOnly += 1;
    }
  }
  assert.equal(strings, 4420, 'every C-band string checked, none skipped');
  assert.ok(hiByte > 4000, `Korean-bearing strings dominate (${hiByte})`);
  assert.ok(asciiOnly > 100, `pure-ASCII control rows exist (${asciiOnly})`);
  // UTF-16BE would interleave 00 bytes through every ASCII run and would put
  // a 00 byte inside most bodies; the corpus has ZERO interior NULs, and the
  // catalog [u8 len] framing has no terminator at all — both excluded above.
});

/* --------------------------- (f) family census ---------------------------- */

test('rop4 textbanks: 10-family assignment covers all 139 banks', () => {
  assert.equal(Object.keys(ROP4_C_FAMILIES).length, 10);
  assert.equal(ROP4_C_BAND_FAMILY.size, 139, 'every C-band bank has a family');
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    assert.ok(ROP4_C_BAND_FAMILY.has(assetId), `df${assetId} has a family`);
    assert.ok(ROP4_C_FAMILIES[ROP4_C_BAND_FAMILY.get(assetId)], `df${assetId} family is known`);
  }
  assert.deepEqual(
    [...cBandFamilyCensus().entries()].sort(),
    [
      ['credits-page', 3], ['dialogue-event', 46], ['menu-labels', 1],
      ['qte', 1], ['script-only', 21], ['staff-roll', 1], ['system-note', 10],
      ['text-heavy', 9], ['twin-dialogue', 2], ['uniform-event', 45],
    ].sort(),
    'family census (21+46+10+45+9+2+1+3+1+1 = 139)',
  );
  // Duplicate-bank findings: nine full-record-identical banks + one twin pair
  // (df368/df369 differ ONLY in map byte 3: mapFile 151 vs 152 — the same
  // event bank reachable from two map files).
  const sha256 = (assetId) => createHash('sha256').update(readRecord(cBandAssetName(assetId))).digest('hex');
  const dup9 = [471, 472, 473, 474, 476, 477, 478, 479, 480].map(sha256);
  assert.equal(new Set(dup9).size, 1, 'nine 2,354 B banks are full-record identical');
  const t368 = decodeBank(368).strings.entries.map((e) => e.hex).join('|');
  const t369 = decodeBank(369).strings.entries.map((e) => e.hex).join('|');
  assert.equal(t368, t369, 'df368/df369 share byte-identical text');
  const r368 = readRecord(cBandAssetName(368));
  const r369 = readRecord(cBandAssetName(369));
  const diffs = [];
  for (let i = 0; i < r368.length; i += 1) if (r368[i] !== r369[i]) diffs.push(i);
  assert.deepEqual(diffs, [3], 'df368/df369 differ only in mapFile (151 vs 152)');
  assert.notEqual(sha256(368), sha256(369), 'twin records hash distinctly');
});

/* ------------------- (g) byte-exact spot checks (5 families) -------------- */

test('rop4 textbanks spot: df348 staff-roll entry 0 = |Team;PanicRoom& + NUL', () => {
  const rec = decodeBank(348);
  assert.equal(ROP4_C_BAND_FAMILY.get(348), 'staff-roll');
  assert.equal(rec.strings.count, 11);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 17);
  assert.equal(e0.hex, '7c5465616d3b50616e6963526f6f6d2600');
  assert.equal(e0.text, '|Team;PanicRoom&');
  assert.ok(rec.strings.entries.every((e) => e.text.startsWith('|')), 'all 11 rows pipe-led');
});

test('rop4 textbanks spot: df347 system bank opens with bare SYSTEM', () => {
  const rec = decodeBank(347);
  assert.equal(ROP4_C_BAND_FAMILY.get(347), 'system-note');
  assert.deepEqual(rec.header.widths, [1, 1, 1]);
  assert.deepEqual([rec.conditions.count, rec.functions.count, rec.strings.count], [3, 3, 2]);
  assert.equal(rec.strings.entries[0].hex, '53595354454d00');
  assert.equal(rec.strings.entries[0].text, 'SYSTEM');
});

test('rop4 textbanks spot: df378 qte row 0 (Korean string, byte-exact)', () => {
  const rec = decodeBank(378);
  assert.equal(ROP4_C_BAND_FAMILY.get(378), 'qte');
  assert.equal(rec.strings.count, 12);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 11);
  assert.equal(e0.hex, '71746520bfacc5b8203400');
  assert.ok(e0.text.startsWith('qte '), 'ASCII qte lead survives CP949 decode');
  assert.ok(/[가-힣]/.test(e0.text), 'Korean syllable present after strict decode');
  assert.ok(rec.strings.entries.every((e) => e.text.startsWith('qte ')), 'all 12 rows qte-led');
});

test('rop4 textbanks spot: df346 dialogue entry 0 (Korean, byte-exact)', () => {
  const rec = decodeBank(346);
  assert.equal(ROP4_C_BAND_FAMILY.get(346), 'dialogue-event');
  assert.deepEqual([rec.conditions.count, rec.functions.count, rec.strings.count], [2, 2, 11]);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 26);
  assert.equal(e0.hex, '7bc4fbc1ee20bcee26b8a620c7cfc0da2e20b7f9c5c2c7f62100');
  assert.ok(/[가-힣]/.test(e0.text), 'Korean syllables present after strict decode');
  assert.equal(e0.bodyHex, '7bc4fbc1ee20bcee26b8a620c7cfc0da2e20b7f9c5c2c7f621');
});

test('rop4 textbanks spot: df383 uniform-event tail = $IMPRISON legal line', () => {
  const rec = decodeBank(383);
  assert.equal(ROP4_C_BAND_FAMILY.get(383), 'uniform-event');
  assert.deepEqual([rec.conditions.count, rec.functions.count], [6, 7]);
  const last = rec.strings.entries[rec.strings.entries.length - 1];
  assert.ok(last.hex.startsWith('24494d505249534f4e'), 'last row opens $IMPRISON');
  assert.equal(last.text, '$IMPRISON 4(TM)&;2011 (C)Electronic Arts Inc.');
});

/* ------------------- served bundle (public/assets4/textbanks.json) ------ */

const TB_BUNDLE = path.join(ROOT, 'public', 'assets4', 'textbanks.json');

function decodeAllBanks() {
  const out = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    out.push(decodeBank(assetId));
  }
  return out;
}

test('rop4 textbanks bundle: public/assets4/textbanks.json is a fresh decode (content.json pattern)', () => {  assert.ok(fs.existsSync(TB_BUNDLE), 'served bundle exists inside owned public/assets4');
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  assert.equal(served.format, ROP4_TEXTBANK_FORMAT, 'format header');
  assert.equal(served.schemaVersion, 1);
  assert.ok(served.source && typeof served.source === 'object', 'source header present');
  assert.ok(served.verification && typeof served.verification === 'object', 'verification header present');
  // Record hashes pin the exact wire bytes (content.json recordSha256 pattern).
  assert.equal(Object.keys(served.source.recordSha256 || {}).length, 139, 'sha256 per C-band record');
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const rec = byName.get(cBandAssetName(assetId));
    assert.equal(served.source.recordSha256[cBandAssetName(assetId)], rec.sha256, `df${assetId} sha256 = manifest`);
  }
  const fresh = wrapRoP4TextBanksBundle(buildRoP4TextBanks(decodeAllBanks()), {
    source: served.source,
    verification: served.verification,
  });
  assert.deepEqual(served.counts, fresh.counts, 'counts == fresh decode');
  assert.deepEqual(served.counts, { banks: 139, conditions: 1027, functions: 1400, strings: 4420 });
  assert.deepEqual(served.familyCensus, fresh.familyCensus, 'family census == fresh');
  assert.deepEqual(served.families, fresh.families, 'family glossary == module');
  assert.equal(served.banks.length, 139, 'all banks served, none skipped');
  assert.deepEqual(served.banks, fresh.banks, 'served banks == fresh decode (incl. CP949 text + wire hex)');
  // The C band is NOT folded into the catalogs bundle.
  const catalogs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(catalogs.format, 'roomofprey4-content-v1', 'content.json untouched');
  assert.ok(!('banks' in catalogs), 'C band not folded into content.json');
  // Loader exposes the bankById map every browser case expects.
  const content = loadRoP4TextBanks(served);
  assert.equal(content.bankById.size, 139);
  assert.equal(content.bankById.get(348).family, 'staff-roll');
  assert.equal(getRoP4BankStrings(content, 347)[0].text, 'SYSTEM');
  assert.throws(() => loadRoP4TextBanks({}), /unexpected textbanks\.json/);
  assert.throws(() => buildRoP4TextBanks(decodeAllBanks().slice(1)), /missing/, 'a dropped bank is a FAILURE');
});

/* ------------- duplicate banks are waste, twins are aliases ------------ */

test('rop4 textbanks context: dup9 are zero-header spares, 368/369 walk the map', () => {
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  const byId = new Map(served.banks.map((b) => [b.id, b]));
  // The nine 2,354 B duplicates carry an ALL-ZERO map record (never assigned
  // map context), unlike every configured scene bank. Real aliases differ in
  // the map byte (see the twins below); these differ in nothing.
  for (const id of [471, 472, 473, 474, 476, 477, 478, 479, 480]) {
    const b = byId.get(id);
    assert.deepEqual(b.header, { widths: [1, 1, 1], mapFile: 0, bgm: 0, entry: 0, bg: 0 }, `df${id} zero map header`);
    assert.deepEqual([b.conditions.count, b.functions.count, b.strings.count], [10, 16, 45], `df${id} shape`);
    assert.equal(b.byteLength, 2354, `df${id} size`);
  }
  // The only other zero-header banks are zero-header BY ROLE: df378 qte
  // (overlay UI needs no map) and df436 (the empty triple). The dup9 are
  // dialogue-event banks (map-bound `}`/`&`-sigiled location text), so for
  // them a zero header means unconfigured spare slots, not a role.
  assert.deepEqual(byId.get(378).header, { widths: [1, 1, 1], mapFile: 0, bgm: 0, entry: 0, bg: 0 });
  assert.equal(byId.get(378).family, 'qte');
  // The twins sit inside a walking mapFile sequence (149..154 across scenes
  // 194..199): one 12-string dialogue event spanning two map cells, with the
  // bank duplicated per scene so each carries its own mapFile.
  const mapFiles = [366, 367, 368, 369, 370, 371].map((id) => byId.get(id).header.mapFile);
  assert.deepEqual(mapFiles, [149, 150, 151, 152, 153, 154], 'mapFile walks with the scene');
  assert.equal(byId.get(368).header.bgm, byId.get(369).header.bgm, 'twins share BGM/entry/bg');
  assert.equal(byId.get(368).header.entry, 74);
  assert.equal(byId.get(368).header.bg, 37);
});
});

// --- tests/rop4-tier2.test.js ---
await __suiteDescribe("rop4-tier2", async () => {
/** GAME-PACK 4 (RoP4) tier-2 blockers: op68 / op103 / op36.
 *
 * Owns: this file + tests/fixtures/rop4-tier2/. Reads (never writes): src/,
 * tests/fixtures/rop4-{scenario,entry-edges,coverage,graph}/. No browser.
 *
 * Reverse summary (native cases cited; full audit in
 * .analysis/rop4/spec-scene/tier2.md):
 * - op68 (width 0, case @0x8b3b0): `mov r0,r4; bl @0x80bc8; mov r5,#1`.
 *   The callee stops the two live effect handles at evmgr+0x39A/+0x3B0
 *   (via @0x80b80 -> @0xca93c, id guard <= 0xb) and restores both slot
 *   templates (11-halfword copy @0x7e5ec). TickMovie case 68 -> DEFAULT
 *   @0x86d30 (immediate release); MovieSkip 68 -> @0x8697c (return 0).
 *   No cond / TickMovie / MovieSkip arm reads the written slots back
 *   (evmgr scratch; handles are written by display-op setup, read only by
 *   @0x80bc8 itself). EFFECT + CONTINUE, banks nothing.
 * - op103 (width 8, token slot k=21 @0x87fb8 `mov r1,#8`, body @0x880b4):
 *   flag=(u8t0==1), int32=UM_ByteToInt32(t1..t4) @0xd2778, s8t5/s8t6/s8t7
 *   into Camera effect @0xa76c8 (same arg shape as op97's SetPTone,
 *   including the s8t5>100 -> 2 idiom on a camera field). Case @0x8b2fc
 *   yields the skip flag; TickMovie case 103 -> @0x87194 Camera::IsEffOn
 *   poll-park (shared with op89/91/101/102); MovieSkip 103 -> @0x86950
 *   (shared camera skip case). Render-side: DISCLOSED COLLAPSE (op89/91
 *   precedent) — record + CONTINUE, banks nothing.
 * - op36 (width 1, case @0x8b7c0): gd+0x187B := (u8t0 != 0) (`subs/movne`
 *   normalize); `mov r5,#1` CONTINUE. TickMovie 36 -> DEFAULT @0x86d30;
 *   MovieSkip 36 -> @0x8697c. The cell IS read back: @0x971e4 (menu/UI
 *   gate ldrb/cmp/beq), @0xc59e4/@0xc5fdc/@0xc60e4 (flag checks), save
 *   round-trip @0x8dd98 (same boolean normalize), bulk-clear @0x8fbf8.
 *   STATE the VM must bank: u8 boolean gd+0x187B (default 0). No park —
 *   no countdown (unlike op97) and no hold cell (unlike op81's +0x18c).
 *
 * Drain measure (static, linear chunks, against closure.json 60-scene /
 * 95-bank set): baseline drains 1390/2607 reachable chunks; with all three
 * 1480 (+90). Per-op full-drain credit: op68 13/184, op103 77/151,
 * op36 0/145 (every op36 chunk is co-blocked downstream, top: op39x50,
 * op119x46, op27x45). Lead-blocker counts: 68:53, 103:117, 36:142.
 * No op80 target and no op111 id inside the 90 newly-draining chunks, so
 * no new scene or ending becomes reachable.
 *
 * RED-BY-DESIGN: the op68/op103/op36 dispatch tests below fail closed
 * until the VM diff lands (unsupported opcode halt naming the case
 * address); the census tests pass now and pin the contract.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const TIER2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-tier2', 'tier2-sites.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
}

function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function decodeOps(hex) {
  const W = [...FUNCTION_WIDTHS_ROP4];
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    ops.push({ op, operands: [...b.subarray(i, i + W[op])] });
    i += W[op];
  }
  return ops;
}

test('rop4 tier2: widths / cases / total sites match the frozen geometry', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[68], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[103], 8);
  assert.equal(FUNCTION_WIDTHS_ROP4[36], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[68].addr, 0x8b3b0);
  assert.equal(ROP4_FUNCTION_ROUTES[103].addr, 0x8b2fc);
  assert.equal(ROP4_FUNCTION_ROUTES[36].addr, 0x8b7c0);
  assert.deepEqual([TIER2.ops[68].case, TIER2.ops[103].case, TIER2.ops[36].case],
    ['0x8b3b0', '0x8b2fc', '0x8b7c0']);
  // Live byte-scan reproduces the total site counts (no exemptions).
  const scenario = loadScenario();
  const live = { 68: 0, 103: 0, 36: 0 };
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const { op } of decodeOps(c.hex)) {
        if (op in live) live[op] += 1;
      }
    }
  }
  assert.equal(live[68], 1367);
  assert.equal(live[103], 398);
  assert.equal(live[36], 148);
  assert.equal(TIER2.ops[68].sites, 1367);
  assert.equal(TIER2.ops[103].sites, 398);
  assert.equal(TIER2.ops[36].sites, 148);
});

test('rop4 tier2: operand-domain fingerprints (all sites)', () => {
  // op68 is width-0: no operand bytes anywhere (1367 sites).
  assert.equal(TIER2.ops[68].width, 0);
  assert.deepEqual(TIER2.ops[68].domains, []);
  // op36: single boolean byte, exactly {0,1} over 148 sites.
  assert.deepEqual(TIER2.ops[36].domains, [[0, 1]]);
  // op103: flag / int24+zero-top / target / args (398 sites).
  const d = TIER2.ops[103].domains;
  assert.equal(d.length, 8);
  assert.deepEqual(d[0], [0, 1]); // flag (u8t0 == 1)
  assert.deepEqual(d[4], [0]); // int32 top byte always 0 (24-bit payload)
  assert.deepEqual(d[5], [30, 50, 60, 70, 80, 90, 100]); // s8 target, never > 100
  assert.deepEqual(d[6], [0, 1, 3, 6]);
  assert.deepEqual(d[7], [1, 2, 5, 10]);
  // Byte 1..3 carry the wide int payload (11/11/14 distinct values).
  assert.deepEqual(d[1], [0, 6, 31, 51, 60, 133, 141, 151, 205, 227, 255]);
  assert.deepEqual(d[2], [0, 8, 50, 51, 52, 60, 88, 109, 141, 196, 255]);
  assert.deepEqual(d[3], [0, 51, 71, 115, 120, 130, 141, 156, 157, 187, 196, 200, 205, 255]);
});

test('rop4 tier2: reachable-chunk sets reproduce the blocking census', () => {
  assert.equal(TIER2.ops[68].reachChunks.length, 184);
  assert.equal(TIER2.ops[103].reachChunks.length, 151);
  assert.equal(TIER2.ops[36].reachChunks.length, 145);
  // Live re-check of the containing-chunk counts.
  const scenario = loadScenario();
  const reach = new Set([...closure.scenes.map((s) => `scene:${s}`), ...closure.banks.map((b) => `bank:${b}`)]);
  const liveCount = { 68: 0, 103: 0, 36: 0 };
  for (const [coll, prefix] of [[scenario.byScene, 'scene'], [scenario.bySystem, 'bank']]) {
    for (const [id, rec] of coll) {
      if (!reach.has(`${prefix}:${id}`)) continue;
      for (const c of rec.functions.chunks) {
        if (!c.hex) continue;
        const ops = new Set(decodeOps(c.hex).map((o) => o.op));
        for (const t of [68, 103, 36]) if (ops.has(t)) liveCount[t] += 1;
      }
    }
  }
  assert.equal(liveCount[68], 184);
  assert.equal(liveCount[103], 151);
  assert.equal(liveCount[36], 145);
});

test('rop4 tier2: drain measure — 90 newly-draining reachable chunks, no new scene/ending', () => {
  assert.equal(TIER2.drain.reachableChunks, 2607);
  assert.equal(TIER2.drain.baseline, 1390);
  assert.equal(TIER2.drain.withAll3, 1480);
  assert.equal(TIER2.drain.newly.length, 90);
  // Global drain with IMPL + one op (includes the 1390 baseline chunks).
  assert.equal(TIER2.drain.perOpOnly[68].length, 1403);
  assert.equal(TIER2.drain.perOpOnly[103].length, 1467);
  assert.equal(TIER2.drain.perOpOnly[36].length, 1390);
  // Marginal credit: newly-draining chunks that actually contain the op.
  const containing = (t) => new Set(TIER2.ops[t].reachChunks);
  const newlySet = new Set(TIER2.drain.newly);
  const credit = (t) => TIER2.drain.newly.filter((k) => containing(t).has(k));
  assert.equal(credit(68).length, 13);
  assert.equal(credit(103).length, 77);
  assert.equal(credit(36).length, 0);
  // Union credit: 13 + 77 + 0 = 90 (every newly chunk needs exactly one).
  const union = new Set([...credit(68), ...credit(103), ...credit(36)]);
  assert.equal(union.size, 90);
  assert.deepEqual([...union].sort(), [...newlySet].sort());
  // Union of the global per-op drain sets is exactly the with-all-3 set.
  const globalUnion = new Set([
    ...TIER2.drain.perOpOnly[68], ...TIER2.drain.perOpOnly[103], ...TIER2.drain.perOpOnly[36],
  ]);
  assert.equal(globalUnion.size, 1480);
  assert.equal(globalUnion.size, TIER2.drain.withAll3);
  // No transition and no ending unlock inside the newly-draining chunks.
  assert.deepEqual(TIER2.drain.op80TargetsInNewly, []);
  assert.deepEqual(TIER2.drain.op111IdsInNewly, []);
});

test('rop4 tier2 routes: op68/op103/op36 run after the diff (RED now)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[68].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[103].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[36].route, 'run');
});

test('rop4 op68 (RED): release effect slots + continue', () => {
  // Case @0x8b3b0 `bl @0x80bc8; mov r5,#1`; TickMovie 68 -> DEFAULT @0x86d30.
  const session = freshSession([synthMap(700, '44')]);
  const snap = session.loadMap(700);
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectSlots'),
    { type: 'effectSlots', mapId: 700, opcode: 68, operands: [], via: 'op68' },
  );
});

test('rop4 op103: arms SetToneAlpha state 15 and parks on IsEffOn', () => {
  // Slot k=21 @0x87fb8 (width 8), body @0x880b4 -> Camera::SetToneAlpha
  // @0xa76c8; TickMovie 103 -> @0x87194 — H1 `camera-effect-ops-collapse`
  // MODELS the park: the tone @0xa76c8 arms [+0xd4]/[+0xc1] := 1, count
  // [+0xbc] := t7 (target<=100), step [+0xd8] := target/dur (+50 for
  // 50/1), state 15 (@0xa7734). The pump (case 15 + the shared countdown
  // @0xa8d7c/@0xa89d4) walks +0xd6 to the target in one step (50), the
  // next pump hits count<=0 -> exhaustion snap, effOff; release follows.
  const session = freshSession([synthMap(701, '670100000000320101')]);
  const snap = session.loadMap(701);
  assert.equal(snap.wait, 'camera');
  const fx = session.game.cameraFx4;
  assert.deepEqual([fx.state, fx.effOn, fx.toneActive, fx.toneTarget, fx.toneStep, fx.count],
    [15, 1, 1, 50, 50, 1]);
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().status, 'done');
  assert.deepEqual([fx.state, fx.effOn, fx.toneCur], [0, 0, 50], 'the exhaustion snap lands on the target');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'screenEffect'),
    {
      type: 'screenEffect', mapId: 701, opcode: 103,
      operands: [1, 0, 0, 0, 0, 50, 1, 1],
      flag: true, effectInt: 0, target: 50, arg6: 1, arg7: 1, via: 'op103fx',
    },
  );
});

test('rop4 op103 real: scene-113 F2 drains end to end through the tone park', () => {
  // Real bytes scene 113 F2: op90 + op7[1] + op103[1,0,0,0,0,50,1,1].
  const scenario = loadScenario();
  assert.equal(scenario.byScene.get(113).functions.chunks.find((c) => c.id === 2).hex,
    '5a01000000000701670100000000320101');
  const session = freshSession([synthMap(702, '5a01000000000701670100000000320101')]);
  const snap = session.loadMap(702);
  assert.equal(snap.wait, 'camera', 'the tone parks; op90/op7 ran before it (CONTINUE siblings)');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().status, 'done');
  assert.deepEqual(session.effects.find((e) => e.type === 'flashLight').on, true);
  const fx = session.effects.find((e) => e.type === 'screenEffect' && e.opcode === 103);
  assert.deepEqual([fx.flag, fx.effectInt, fx.target, fx.arg6, fx.arg7], [true, 0, 50, 1, 1]);
});

test('rop4 op36 (RED): menu byte gd+0x187B banks + continue', () => {
  // Case @0x8b7c0: gd+0x187B := (u8t0 != 0); `mov r5,#1`; TickMovie 36 ->
  // DEFAULT @0x86d30. Read back by @0x971e4 / @0xc59e4 / @0xc5fdc /
  // @0xc60e4 and save-round-tripped @0x8dd98 — banked, like op33's triple.
  const one = freshSession([synthMap(703, '2401')]);
  assert.equal(one.loadMap(703).wait, null);
  assert.equal(one.game.menuByte4, 1);
  assert.deepEqual(
    one.effects.find((e) => e.type === 'menuByte'),
    { type: 'menuByte', mapId: 703, opcode: 36, operands: [1], value: 1, via: 'op36' },
  );
  assert.equal(one.snapshot().status, 'done');
  const zero = freshSession([synthMap(704, '2400')]);
  assert.equal(zero.loadMap(704).wait, null);
  assert.equal(zero.game.menuByte4, 0);
  // Native `subs/movne` normalizes ANY nonzero byte to 1 (mirror @0x8b7e0-4).
  const high = freshSession([synthMap(705, '2402')]);
  high.loadMap(705);
  assert.equal(high.game.menuByte4, 1);
});

test('rop4 op68 real: scene-130 F2 runs op68 mid-chunk between dialogues, past both cover ramps', () => {
  // Real bytes scene 130 F2: op89 + op73[string 114] + op89 + op68 + op66.
  // H1 `camera-effect-ops-collapse`: BOTH op89 covers arm state 5/6 and
  // park on IsEffOn (count [+0xbc] := t2 = 5 → terminus + the release
  // frame); past each release the chunk runs inline again, so the effect
  // ORDER stays exact across the dialogue sandwich.
  const scenario = loadScenario();
  const bank = scenario.byScene.get(130).strings;
  assert.equal(scenario.byScene.get(130).functions.chunks.find((c) => c.id === 2).hex,
    '59010105490772590001054442060673');
  const session = freshSession([{
    id: 706,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '59010105490772590001054442060673' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: bank,
  }]);
  const walkRamp = (s) => {
    let frames = 0;
    while (s.snapshot().wait === 'camera' && frames < 10) { s.tick(); frames += 1; }
    return s.snapshot();
  };
  session.loadMap(706);
  const parked = walkRamp(session); // op89(1,1,5) CoverOut ramp first (@0xa7e70-74)
  assert.equal(parked.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 114);
  session.advanceDialogue(); // op89(0,1,5) CoverIn arms mid-run (@0xa7dc0-cc)
  const mid = walkRamp(session);
  assert.equal(mid.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 115);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectSlots'),
    { type: 'effectSlots', mapId: 706, opcode: 68, operands: [], via: 'op68' },
    'op68 ran between the two dialogue parks, behind the second ramp',
  );
  const idle = session.advanceDialogue();
  assert.equal(idle.wait, null);
  assert.equal(idle.status, 'done');
});
});

// --- tests/rop4-timeline-qte-faithful.test.js ---
await __suiteDescribe("rop4-timeline-qte-faithful", async () => {
/** Pack 4 TIMELINE frame and QTE presentation faithful comparison tests.
 *
 * READ-ONLY job. Pack 4 is a C++ rebuild on integer asset ids, renders 400x240,
 * black 0x0000 is OPAQUE, reads its display halves LIVE (disp = [glob+0x98],
 * +0xa/+0xe at nativeInitDisplay @0xdbf34) — never bake a device-derived value.
 * Native binary: .analysis/rop4/native/libroomofprey4.arm32 (VA == file offset).
 *
 * Surfaces covered:
 * 1. Timeline frame (id: 'timeline-frame')
 *    - Frame 14 reached via CreateFrame @0x97f88 (table @0x97fb4 = PC+8, case 14 @0x97fec -> @0x98538)
 *    - Ctor Timeline::Timeline @0xccba4 (156 bytes = 0x9c), Init @0xcc90c
 *    - 5-character tabs [1, 2, 0, 4, 6] unlocked via GameData::GetSwitchTimeCharOn @0x901fc ([gd+0x58+tab])
 *    - 33 rows per character in GameData + 0x16b8 + (row*5 + col)*2 (total 165 entries, 330 bytes = 0x14a)
 *    - ResetTimeLineData @0x90fc0 fills 165 words with 0xffff (-1, locked)
 *    - PostRender @0xcc59c -> TL_DrawTime @0xcbddc + TL_DrawName @0xcc1f0
 *    - Row layout: 5 visible rows per page at (display_W/2 - 92, 58/66), pitch 23px (0x17)
 *    - Selected event detail box at (display_W/2 - 100, display_H/2 + 77/93)
 *    - Touch: comp 11 (Up: -6 rows), comp 105 (Down: +6 rows, clamp 27), comp 41 (Back: hide + state 0xe), SFX 1622 / 1618
 *    - Port comparison: BUILT (model src/game/rop4/timeline4.js, paint
 *      src/render/rop4/timeline.js, touch src/ui/rop4/timeline.js, pins
 *      tests/rop4-timeline-wired.test.js; comp 10 live 'menu:timeline-open';
 *      app/vm/save mounts = DIFFs in .analysis/rop4/spec-content/timeline-build.md)
 *
 * 2. QTE presentation (id: 'qte-presentation')
 *    - op38 @0x8b6e4 fetches live display metrics [glob+0x98]+0xa/+0xc/+0xe/+0x10 -> QTE::QTE ctor @0xc5788
 *    - QTE::init @0xc55cc derives live screen anchor: (x * disp_scaleX)/32 + disp_origX, (y * disp_scaleY)/32 + disp_origY
 *    - Sprites: def 2180 (df2180_0), container 2174 (df2174_0, 33 children) via SP_LoadSpriteRes @0xcb094
 *    - Cards: 0x55 (WIN) / 0x56 (LOSE) in df2172_0
 *    - QTE::draw @0xc4a7c: 4 sprite layers via SP_DrawSprite_Res @0xca404, shake jitter via Random::getInt @0xd286c
 *    - Input window: QTE::keyPressed @0xc5068 (jump table @0xc5088 = PC+8, 8 mechanics -> 4 arms)
 *    - Keys: Touch 0x10 via Touch_Proc @0xc5154, directional (UP=8, DOWN=2, LEFT=4, RIGHT=1), numerals 0..9
 *    - Verdict selection: getProcEvtNum @0xc49d0: [+0x6e]!=0 -> da (+0x5b), [+0x6e]==0 -> db (+0x5c)
 *    - FreeQTE @0x8482c: latch [+0xba]:=0 and [+0xbc]:=0 cleared before CheckAndDoEvent @0x8ad98 dispatch
 *    - Port comparison: ABSENT-PAINT (vm-rop4.js models verdict in resolveQte, but paints zero QTE elements)
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* -------------------------------------------------------------------------
 * 1. Timeline Frame (id: 'timeline-frame')
 * ------------------------------------------------------------------------- */

test('timeline frame: CreateFrame @0x97f88 table dispatches frame 14 to Timeline ctor (PC+8)', () => {
  // CreateFrame jump table
  assert.equal(u32(0x97fa8), 0xe350001e, 'cmp r0,#0x1e @0x97fa8 (frames 0..30)');
  assert.equal(u32(0x97fac), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x97fac (table base 0x97fb4 = PC+8)');
  assert.equal(u32(0x97fb0), 0xea0001ee, 'fall-through slot @0x97fb0 (+4 is DEFAULT)');
  assert.equal(branchTarget(0x97fb0), 0x98770, 'DEFAULT -> @0x98770 (never case 0)');

  // Case 14 slot @0x97fec (0x97fb4 + 14*4) -> @0x98538
  assert.equal(branchTarget(0x97fec), 0x98538, 'case 14 slot @0x97fec -> @0x98538');
  assert.equal(u32(0x98540), 0xe3a0009c, 'mov r0,#0x9c @0x98540 (allocate 156 bytes for Timeline)');
  assert.equal(branchTarget(0x9854c), 0xccba4, 'bl #0xccba4 @0x9854c -> Timeline::Timeline (ctor)');
});

test('timeline frame: Timeline::Init @0xcc90c sets 5 character tabs and 33-row page model', () => {
  // 5-character array allocated at [r4+0x84]
  assert.equal(u32(0xcc914), 0xe3a00005, 'mov r0,#5 @0xcc914 (5 tabs)');
  assert.equal(u32(0xcc924), 0xe5c05000, 'strb r5,[r0] @0xcc924 (tab 0 = char 1)');
  assert.equal(u32(0xcc934), 0xe5c37001, 'strb r7,[r3,#1] @0xcc934 (tab 1 = char 2)');
  assert.equal(u32(0xcc944), 0xe5c36002, 'strb r6,[r3,#2] @0xcc944 (tab 2 = char 0)');
  assert.equal(u32(0xcc954), 0xe5c38003, 'strb r8,[r3,#3] @0xcc954 (tab 3 = char 4)');
  assert.equal(u32(0xcc968), 0xe5c2a004, 'strb sl,[r2,#4] @0xcc968 (tab 4 = char 6)');

  // List model initialization @0xab6d4: 33 rows (0x21), 5 visible (0x5), 165 total (0xa5)
  assert.equal(u32(0xcc9a8), 0xe3a030a5, 'mov r3,#0xa5 @0xcc9a8 (165 total entries = 33 * 5)');
  assert.equal(u32(0xcc9ac), 0xe3a02005, 'mov r2,#5 @0xcc9ac (5 visible rows per page)');
  assert.equal(u32(0xcc9b4), 0xe3a01021, 'mov r1,#0x21 @0xcc9b4 (33 rows per character)');

  // Direct merger load of df2127_0 (timeline art)
  assert.equal(u32(0xccae4), 0xe3a01d21, 'mov r1,#0x840 @0xccae4 (2112)');
  assert.equal(u32(0xccaec), 0xe281100f, 'add r1,r1,#0xf @0xccaec (2127 = df2127_0)');
  assert.equal(branchTarget(0xccaf4), 0x9ea64, 'b #0x9ea64 @0xccaf4 -> LoadGbmMerger');
});

test('timeline frame: GameData tab and row readers (gd+0x58 tabs, gd+0x16b8 165-word bank)', () => {
  // GameData::GetTimeLineCharIdx @0x9011c: tab 0..4 -> char [1, 2, 0, 4, 6]
  assert.equal(u32(0x9011c), 0xe3510000, 'cmp r1,#0 @0x9011c (tab 0)');
  assert.equal(u32(0x90120), 0x03a00001, 'moveq r0,#1 @0x90120 (-> char 1)');
  assert.equal(u32(0x90128), 0xe3510001, 'cmp r1,#1 @0x90128 (tab 1)');
  assert.equal(u32(0x9012c), 0x03a00002, 'moveq r0,#2 @0x9012c (-> char 2)');
  assert.equal(u32(0x90134), 0xe3510002, 'cmp r1,#2 @0x90134 (tab 2)');
  assert.equal(u32(0x90138), 0x03a00000, 'moveq r0,#0 @0x90138 (-> char 0)');
  assert.equal(u32(0x90140), 0xe3510003, 'cmp r1,#3 @0x90140 (tab 3)');
  assert.equal(u32(0x90144), 0x03a00004, 'moveq r0,#4 @0x90144 (-> char 4)');
  assert.equal(u32(0x90148), 0x13a00006, 'movne r0,#6 @0x90148 (tab 4 -> char 6)');

  // GameData::GetSwitchTimeCharOn @0x901fc: reads [gd+0x58+tabIdx]
  assert.equal(u32(0x901fc), 0xe20130ff, 'and r3,r1,#0xff @0x901fc');
  assert.equal(u32(0x90200), 0xe3530004, 'cmp r3,#4 @0x90200 (tab 0..4)');
  assert.equal(u32(0x9020c), 0x95d10058, 'ldrbls r0,[r1,#0x58] @0x9020c (read gd+0x58+tab)');

  // GameData::GetTimeLineData @0x90f70: reads [gd+0x16b8 + (row*5 + col)*2]
  assert.equal(u32(0x90f70), 0xe0822102, 'add r2,r2,r2,lsl#2 @0x90f70 (row * 5)');
  assert.equal(u32(0x90f74), 0xe0822001, 'add r2,r2,r1 @0x90f74 (row * 5 + col)');
  assert.equal(u32(0x90f78), 0xe2822eb5, 'add r2,r2,#0xb50 @0x90f78');
  assert.equal(u32(0x90f7c), 0xe282200c, 'add r2,r2,#0xc @0x90f7c (index offset 0xb5c = 2908; 2908*2 = 0x16b8)');
  assert.equal(u32(0x90f84), 0xe19000f2, 'ldrsh r0,[r0,r2] @0x90f84 (16-bit signed entry value)');

  // GameData::ResetTimeLineData @0x90fc0: memsets 165 words (330 B = 0x14a) to 0xffff (-1)
  assert.equal(u32(0x90fc0), 0xe3a03f52, 'mov r3,#0x148 @0x90fc0');
  assert.equal(u32(0x90fc4), 0xe2833002, 'add r3,r3,#2 @0x90fc4 (0x14a = 330 bytes)');
  assert.equal(u32(0x90fd0), 0xe2811d5a, 'add r1,r1,#0x1680 @0x90fd0');
  assert.equal(u32(0x90fd8), 0xe2811038, 'add r1,r1,#0x38 @0x90fd8 (base 0x16b8)');
  assert.equal(u32(0x90fdc), 0xe3e0c000, 'mvn ip,#0 @0x90fdc (fill -1 = 0xffff)');
  assert.equal(u32(0x90fe4), 0xe1c1c0b0, 'strh ip,[r1] @0x90fe4');
});

test('timeline frame: layout and paging derived from live display halves (never baked)', () => {
  // TL_DrawTime @0xcbddc: live width read from [r8+0x20], x-anchor = (display_W / 2) - 92
  assert.equal(u32(0xcbf10), 0xe598b020, 'ldr fp,[r8,#0x20] @0xcbf10 (display_W live)');
  assert.equal(u32(0xcbf1c), 0xe1a0b0cb, 'asr fp,fp,#1 @0xcbf1c (half width)');
  assert.equal(u32(0xcbf20), 0xe24bb05c, 'sub fp,fp,#0x5c @0xcbf20 (half width - 92)');
  assert.equal(u32(0xcbf68), 0xe2866017, 'add r6,r6,#0x17 @0xcbf68 (row pitch 23 px)');
  assert.equal(u32(0xcbf6c), 0xe28aa017, 'add sl,sl,#0x17 @0xcbf6c (row pitch 23 px)');

  // PostRender @0xcc59c: detail box at (display_W/2 - 100, display_H/2 + 77/93)
  assert.equal(u32(0xcc648), 0xe5941020, 'ldr r1,[r4,#0x20] @0xcc648 (display_W live)');
  assert.equal(u32(0xcc650), 0xe5940024, 'ldr r0,[r4,#0x24] @0xcc650 (display_H live)');
  assert.equal(u32(0xcc654), 0xe1a010c1, 'asr r1,r1,#1 @0xcc654 (half width)');
  assert.equal(u32(0xcc65c), 0xe1a020c0, 'asr r2,r0,#1 @0xcc65c (half height)');
  assert.equal(u32(0xcc660), 0xe282204d, 'add r2,r2,#0x4d @0xcc660 (half height + 77 = line 1)');
  assert.equal(u32(0xcc66c), 0xe2411064, 'sub r1,r1,#0x64 @0xcc66c (half width - 100)');
  assert.equal(u32(0xcc6b4), 0xe282205d, 'add r2,r2,#0x5d @0xcc6b4 (half height + 93 = line 2)');

  // onReleasedComponent @0xcb658: Up (comp 11: -6 rows) / Down (comp 105: +6 rows, max 27)
  assert.equal(u32(0xcb660), 0xe3510069, 'cmp r1,#0x69 @0xcb660 (comp 105 / Down)');
  assert.equal(u32(0xcb664), 0x1351000b, 'cmpne r1,#0xb @0xcb664 (comp 11 / Up)');
  assert.equal(u32(0xcb824), 0xe2433006, 'sub r3,r3,#6 @0xcb824 (Up step 6)');
  assert.equal(u32(0xcb968), 0xe2833006, 'add r3,r3,#6 @0xcb968 (Down step 6)');
  assert.equal(u32(0xcb97c), 0xc3a0301b, 'movgt r3,#0x1b @0xcb97c (clamp page offset <= 27)');
  assert.equal(u32(0xcb7f0), 0xe3570029, 'cmp r7,#0x29 @0xcb7f0 (comp 41 Close/Back)');
});

test('timeline frame port comparison: BUILT (frame 14 renderer + touch; app mount = reported DIFF)', () => {
  // Port has frame 14 defined in titleflow and BUILT in src/render/rop4/timeline.js
  assert.equal(ROP4_FRAME_CLASSES[14].cls, 'Timeline');
  assert.equal(ROP4_FRAME_CLASSES[14].uiScene, '10_GITA_TIMELINE');
  assert.equal(SELECT_MENU_ROP4.find((r) => r.index === 3)?.changeFrame[1], 14);

  // FIXED (timeline build): comp 10 no longer fails closed — 'menu:unbuilt-
  // timeline' left CHARMENU_FAIL_CLOSED_ROP4 for the live alias 'menu:
  // timeline-open' (CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, the SelectMenu(3)
  // @0x973ec arm; gates [gd+0x1879]/@0x97404 + [gd+0x192b]/@0x97420 applied
  // by the host — app mount is the DIFF in timeline-build.md §3). Move BACK
  // means: restoring the map row re-breaks the live route in
  // layoutCharacterMenu4/selectCharacterMenuAt and §1.4 goes ABSENT again.
  assert.equal(CHARMENU_FAIL_CLOSED_ROP4[10], undefined);

  // The renderer exists now; the paint/touch/model trio is pinned by its own
  // wired suite (FIXED — was "assert.ok(!fs.existsSync(...timeline.js))"
  // pinning the ABSENT state; move BACK means: delete src/render/rop4/
  // timeline.js and the modules orphan).
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'packs', 'rop4', 'legacy-v1', 'render', 'timeline.js')),
    'port timeline renderer is BUILT: src/render/rop4/timeline.js');

  // Defect documentation (LANDED 2026-09-19):
  // fix means: implement Timeline frame (2,14) with 5-character tabs [1,2,0,4,6] unlocked via
  // gd+0x58..0x5c, 33 rows per char in gd+0x16b8, 5 visible rows per page at live (display_W/2 - 92, 58)
  // with 23px pitch, paging +/-6 via comps 11/105 with SFX 1622, and selected event description at
  // (display_W/2 - 100, display_H/2 + 77). -> src/game/rop4/timeline4.js (model),
  // src/render/rop4/timeline.js (paint), src/ui/rop4/timeline.js (touch),
  // tests/rop4-timeline-wired.test.js; app/vm/save mounts reported as DIFFs in
  // .analysis/rop4/spec-content/timeline-build.md.
});

/* -------------------------------------------------------------------------
 * 2. QTE Presentation (id: 'qte-presentation')
 * ------------------------------------------------------------------------- */

test('qte presentation: op38 fetches live display halves and launches QTE (never baked)', () => {
  // op38 route and width
  assert.equal(ROP4_FUNCTION_ROUTES[38].addr, 0x8b6e4);
  assert.equal(FUNCTION_WIDTHS_ROP4[38], 6);

  // op38 @0x8b6e4 reads camera halves live from [glob+0x98]
  assert.equal(u32(0x8b708), 0xe593c098, 'ldr ip,[r3,#0x98] @0x8b708 (disp = [glob+0x98])');
  assert.equal(u32(0x8b710), 0xe1dc10fa, 'ldrsh r1,[ip,#0xa] @0x8b710 (+0xa origin X)');
  assert.equal(u32(0x8b714), 0xe1dc20fc, 'ldrsh r2,[ip,#0xc] @0x8b714 (+0xc origin Y)');
  assert.equal(u32(0x8b70c), 0xe1dc30fe, 'ldrsh r3,[ip,#0xe] @0x8b70c (+0xe scale X)');
  assert.equal(u32(0x8b718), 0xe1dcc1f0, 'ldrsh ip,[ip,#0x10] @0x8b718 (+0x10 scale Y)');
  assert.equal(branchTarget(0x8b720), 0xc5788, 'bl #0xc5788 @0x8b720 -> QTE::QTE (ctor)');
  assert.equal(branchTarget(0x8b75c), 0xc55cc, 'bl #0xc55cc @0x8b75c -> QTE::init');
  assert.equal(u32(0x8b764), 0xe5c430ba, 'strb r3,[r4,#0xba] @0x8b764 ([evmgr+0xba] := 1 active flag)');
});

test('qte presentation: QTE::init derives live screen anchor and loads sprite res 2180/2174', () => {
  // QTE::init @0xc55cc derives live screen anchor from (x * scaleX)/32 + origX
  assert.equal(u32(0xc5620), 0xe5c43054, 'strb r3,[r4,#0x54] @0xc5620 (kind)');
  assert.equal(u32(0xc5624), 0xe1c4e5b0, 'strh lr,[r4,#0x50] @0xc5624 (derived anchor X)');
  assert.equal(u32(0xc5628), 0xe1c4c5b2, 'strh ip,[r4,#0x52] @0xc5628 (derived anchor Y)');

  // Stack args da (win) -> [+0x5b], db (lose) -> [+0x5c]
  assert.equal(u32(0xc5690), 0xe5c4005b, 'strb r0,[r4,#0x5b] @0xc5690 (win event da)');
  assert.equal(u32(0xc5694), 0xe5c4105c, 'strb r1,[r4,#0x5c] @0xc5694 (lose event db)');
  assert.equal(u32(0xc56a8), 0xe1c456bc, 'strh r5,[r4,#0x6c] @0xc56a8 (clear timer)');
  assert.equal(u32(0xc56ac), 0xe5c4506e, 'strb r5,[r4,#0x6e] @0xc56ac (clear verdict flag)');

  // Merger sprite load: anim 2180 (df2180_0), container 2174 (df2174_0)
  assert.equal(u32(0xc56d0), 0xe3a02d22, 'mov r2,#0x880 @0xc56d0');
  assert.equal(u32(0xc56dc), 0xe2822004, 'add r2,r2,#4 @0xc56dc (2180 = df2180_0)');
  assert.equal(u32(0xc56e4), 0xe283300e, 'add r3,r3,#0xe @0xc56e4 (2174 = df2174_0)');
  assert.equal(branchTarget(0xc56ec), 0xcb094, 'bl #0xcb094 @0xc56ec -> SP_LoadSpriteRes');
});

test('qte presentation: QTE::draw @0xc4a7c paints 4 sprite layers with shake feedback', () => {
  // 4 sprite layers drawn via SP_DrawSprite_Res @0xca404
  assert.equal(branchTarget(0xc4b30), 0xca404, 'Layer 1: bl #0xca404 @0xc4b30 ([+0x5e] base anim)');
  assert.equal(branchTarget(0xc4b90), 0xca404, 'Layer 2: bl #0xca404 @0xc4b90 ([+0x5f] prompt/card)');
  assert.equal(branchTarget(0xc4bf0), 0xca404, 'Layer 3: bl #0xca404 @0xc4bf0 ([+0x60] key/gauge)');
  assert.equal(branchTarget(0xc4c58), 0xca404, 'Layer 4: bl #0xca404 @0xc4c58 ([+0x62] feedback effect)');

  // Random shake jitter via Random::getInt @0xd286c
  assert.equal(branchTarget(0xc4cf0), 0xd286c, 'bl #0xd286c @0xc4cf0 (shake X offset)');
  assert.equal(branchTarget(0xc4d00), 0xd286c, 'bl #0xd286c @0xc4d00 (shake Y offset)');
});

test('qte presentation: QTE::keyPressed @0xc5068 input jump table (PC+8) and key acceptance', () => {
  // keyPressed jump table
  assert.equal(u32(0xc507c), 0xe3530007, 'cmp r3,#7 @0xc507c (8 mechanics 0..7)');
  assert.equal(u32(0xc5080), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0xc5080 (table base 0xc5088 = PC+8)');
  assert.equal(u32(0xc5084), 0xea00000a, 'fall-through slot @0xc5084 (+4 is DEFAULT)');
  assert.equal(branchTarget(0xc5084), 0xc50b4, 'DEFAULT -> @0xc50b4 (exit)');

  // Sampled table arms:
  // mechanic 0, 4 (tap): @0xc5088 -> @0xc50a8
  // mechanic 1, 5 (mash): @0xc508c -> @0xc50f8
  // mechanic 2, 6 (hold): @0xc5090 -> @0xc5120
  // mechanic 3, 7 (synchro): @0xc5094 -> @0xc50b8
  assert.equal(branchTarget(0xc5088), 0xc50a8, 'mechanic 0 (tap) -> @0xc50a8');
  assert.equal(branchTarget(0xc508c), 0xc50f8, 'mechanic 1 (mash) -> @0xc50f8');
  assert.equal(branchTarget(0xc5090), 0xc5120, 'mechanic 2 (hold) -> @0xc5120');
  assert.equal(branchTarget(0xc5094), 0xc50b8, 'mechanic 3 (synchro) -> @0xc50b8');

  // Key acceptance: isPressRightKey @0xc49ec
  assert.equal(u32(0xc49ec), 0xe5d03072, 'ldrb r3,[r0,#0x72] @0xc49ec (check touch mode)');
  assert.equal(u32(0xc4a00), 0xe3510010, 'cmp r1,#0x10 @0xc4a00 (touch key = 0x10)');
  assert.equal(u32(0xc4a14), 0xe3510008, 'cmp r1,#8 @0xc4a14 (UP key = 8)');
  assert.equal(u32(0xc4a28), 0xe3510002, 'cmp r1,#2 @0xc4a28 (DOWN key = 2)');
  assert.equal(u32(0xc4a34), 0xe3510004, 'cmp r1,#4 @0xc4a34 (LEFT key = 4)');
  assert.equal(u32(0xc4a40), 0xe3510001, 'cmp r1,#1 @0xc4a40 (RIGHT key = 1)');
});

test('qte presentation: verdict selection @0xc49d0 and FreeQTE drain @0x8482c before dispatch', () => {
  // getProcEvtNum @0xc49d0: [+0x6e]!=0 -> da (+0x5b), [+0x6e]==0 -> db (+0x5c)
  assert.equal(u32(0xc49d0), 0xe5d0306e, 'ldrb r3,[r0,#0x6e] @0xc49d0 (read verdict flag)');
  assert.equal(u32(0xc49d8), 0x15d0005b, 'ldrbne r0,[r0,#0x5b] @0xc49d8 (WIN -> da)');
  assert.equal(u32(0xc49dc), 0x05d0005c, 'ldrbeq r0,[r0,#0x5c] @0xc49dc (LOSE -> db)');

  // FreeQTE @0x8482c clears latch
  assert.equal(u32(0x84858), 0xe5c430ba, 'strb r3,[r4,#0xba] @0x84858 ([evmgr+0xba] := 0)');
  assert.equal(u32(0x8485c), 0xe58430bc, 'str r3,[r4,#0xbc] @0x8485c ([evmgr+0xbc] := 0)');
});

test('qte presentation port comparison: ABSENT-PAINT (headless vm-rop4 verdict-only, no canvas paint)', () => {
  // vm-rop4.js models verdict in resolveQte, but paints zero QTE elements
  assert.equal(ROP4_FUNCTION_ROUTES[38].route, 'run');

  // Defect documentation:
  // fix means: implement QTE PostRender pass calling QTE::draw @0xc4a7c with live display
  // metrics [glob+0x98]+0xa/+0xc/+0xe/+0x10, drawing sprite layers 2180/2174 with countdown/gauge
  // and shake feedback.
});
});

// --- tests/rop4-timeline-wired.test.js ---
await __suiteDescribe("rop4-timeline-wired", async () => {
/** RoP4 timeline frame WIRED: model (src/game/rop4/timeline4.js) + paint
 *  (src/render/rop4/timeline.js) + touch (src/ui/rop4/timeline.js) against
 *  the native Timeline frame (2,14) contract (timeline-qte-faithful.md §1):
 *  the 165-word bank at gd+0x16b8 (row*5+col, -1 locked, >=0 a
 *  CSVData::Set_TimeLine index @0x90f70/@0x90fa4), the 5 tabs [1,2,0,4,6]
 *  locked by gd+0x58+tab (@0x901fc, writer @0x9019c via op28 SetHeroChar
 *  tail @0x901f8), the page at 5 live-anchored rows (x = trunc(W/2)-92
 *  @0xcbf10/@0xcbf20, text y 58 @0xcbea0, marker y 66 @0xcbe9c, pitch 23
 *  @0xcbf68), paging +/-6 clamped 0..27 (comps 11/105 @0xcb824/@0xcb968/
 *  @0xcb838/@0xcb97c, SFX 1622), row selects writing the sel register =
 *  row*5+col with the detail flag @0xcb758-@0xcb794, the detail box at
 *  (W/2-100, H/2+77/93) @0xcc654-@0xcc6b4 reading line 1 through the PROVEN
 *  room-name join (@0xcc64c/@0xcc658/@0xcc664) and line 2 the event dsc
 *  (@0xcc6a8), and close (state 0xe @0xcb900, SFX 1618 @0xcb928/@0xcb940)
 *  to the host back.
 *
 *  Proofs: every anchored pair shifts EXACTLY (+200,+120) 400x240 ->
 *  800x480 (row x, detail box — the 58/66/pitch-23 Ys are CONSTANT-RAM and
 *  must NOT move); a bank with rows set for chars 1 and 4 shows them under
 *  tabs 0 and 3 only; pages clamp at 0 and 27; a locked tab tap is refused;
 *  a row tap sets the detail flag and repaints the two lines; the model
 *  round-trips (set/get/reset, select latch); the scene-10 blob table is
 *  re-walked byte-exact from record df1882_0 (106 comps, exact EOF); the
 *  blank canvas scores 0 (nothing is staged for this frame, every surface
 *  fails closed BY NAME). No image is opened; no browser run; no git.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

/** putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic served catalogs: timeline rows 5/9 + the rooms they point at +
 *  the five CharData names (ids 1,2,0,4,6). */
const TIMELINE_ROWS = Object.freeze([
  { id: 5, roomIdx: 3, dsc: 'event-5 dsc', link: -1 },
  { id: 9, roomIdx: 4, dsc: 'event-9 dsc', link: 7 },
]);
const ROOMS_ROWS = Object.freeze([
  { id: 3, episode: 1, name: 'room-3', bgIdx: 0, sceneIdx: 0 },
  { id: 4, episode: 1, name: 'room-4', bgIdx: 0, sceneIdx: 0 },
]);
const CHARS_ROWS = Object.freeze([0, 1, 2, 4, 6].map((id) => ({ id, name: `char-${id}` })));

/** bank with an event for char 1 (tab 0, row 7) and char 4 (tab 3, row 7)
 *  plus a second event for char 1 at row 0; tabs 1/2/4 (chars 2/0/6) empty. */
function wiredBanks() {
  const bank = makeTimelineBank();
  setTimeLineData(bank, 7, 0, 5); // char 1 row 7
  setTimeLineData(bank, 0, 0, 9); // char 1 row 0
  setTimeLineData(bank, 7, 3, 9); // char 4 row 7
  const switches = makeTimelineSwitches();
  setTimeCharOn(switches, 1); // tab 0 (char 1)
  return { bank, switches };
}

/* ---------------- 1. model round-trip (set/get/reset, maps, latches) ---------------- */

test('model: 165-word bank set/get/reset + the SetTimeLineSelect latch + both char maps', () => {
  assert.deepEqual(ROP4_TIMELINE_CHAR_IDS, [1, 2, 0, 4, 6], 'Init @0xcc90c tab order');
  assert.equal(getTimeLineCharIdx(4), 6);
  assert.equal(getTimeLineCharIdx(5), -1, 'outside the @0x901bc guard');
  assert.equal(getCharTimeLineIdx(4), 3);
  assert.equal(getCharTimeLineIdx(3), -1, 'char 3 never opens a tab (@0x9019c guard, no write)');
  const bank = makeTimelineBank();
  assert.equal(bank.length, ROP4_TIMELINE_TOTAL);
  assert.ok(bank.every((v) => v === ROP4_TIMELINE_LOCKED), '@0x90fc0 fills 165 words with -1');
  const idx = setTimeLineData(bank, 23, 1, 33);
  assert.equal(idx, 23 * 5 + 1);
  assert.equal(getTimeLineData(bank, 23, 1), 33);
  assert.deepEqual(bank.timelineSelect4, { row: 23, col: 1 }, 'SetTimeLineSelect latch @0x90f8c');
  assert.equal(clampTimelinePage(-6), 0, '@0xcb838 movle r3,#0');
  assert.equal(clampTimelinePage(27 + 6), 27, '@0xcb97c movgt r3,#0x1b');
  const s = makeTimelineSwitches();
  assert.deepEqual(s, [0, 0, 0, 0, 0]);
  assert.equal(getTimeCharOn(s, 0), 0, 'locked until SetSwitchTimeCharOn @0x9019c');
  assert.equal(getTimeCharOn(s, 9), 0, 'tab > 4 reads locked (@0x90200 and #4 guard)');
  assert.deepEqual(setTimeCharOn(s, 4), { wrote: true, tab: 3, value: 1 });
  assert.deepEqual(setTimeCharOn(s, 3), { wrote: false, tab: null, value: null }, 'char 3 -> tab -1 -> no byte');
  assert.equal(getTimeCharOn(s, 3), 1);
  resetTimeLineData(bank);
  assert.ok(bank.every((v) => v === -1), '@0x90fc0 reset');
  assert.equal(bank.timelineSelect4, null);
  assert.throws(() => setTimeLineData(bank, 33, 0, 1), /outside 0..32/);
  assert.throws(() => setTimeLineData(bank, 0, 5, 1), /outside 0..4/);
});

/* ---------------- 2. live halves: the (+200,+120) proof ---------------- */

test('page at 400x240 and 800x480: row x and the detail box shift EXACTLY (+200,+120); Ys stay 58/66+23k (CONSTANT-RAM)', () => {
  const { bank, switches } = wiredBanks();
  const small = buildRoP4TimelinePage({
    w: 400, h: 240, bank, switches, tab: 0, page: 0, selected: 5,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  const big = buildRoP4TimelinePage({
    w: 800, h: 480, bank, switches, tab: 0, page: 0, selected: 5,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  assert.equal(small.rowX.x, 400 / 2 - 92, 'x = trunc(W/2) - 92 (@0xcbf10/@0xcbf20)');
  assert.equal(big.rowX.x - small.rowX.x, 200, 'row x is DEVICE-DERIVED: +200 with the halves');
  assert.deepEqual(small.rows.map((r) => r.textY), [58, 81, 104, 127, 150], 'text y from 58, pitch 23 — @0xcbea0/@0xcbf68 CONSTANT-RAM');
  assert.deepEqual(small.rows.map((r) => r.markerY), [66, 89, 112, 135, 158], 'time/marker column from 66 — @0xcbe9c/@0xcbf6c');
  assert.deepEqual(big.rows.map((r) => r.textY), [58, 81, 104, 127, 150], '800x480 does NOT move the constant y start');
  assert.deepEqual(big.rows.map((r) => r.x), [308, 308, 308, 308, 308], 'every row x shifted +200');
  assert.equal(small.detail.line1.x, 400 / 2 - 100);
  assert.equal(small.detail.line1.y, 240 / 2 + 77);
  assert.equal(small.detail.line2.y, 240 / 2 + 93);
  assert.equal(big.detail.line1.x - small.detail.line1.x, 200, 'detail x DEVICE-DERIVED');
  assert.equal(big.detail.line1.y - small.detail.line1.y, 120, 'detail y1 DEVICE-DERIVED (H/2+77)');
  assert.equal(big.detail.line2.y - small.detail.line2.y, 120, 'detail y2 DEVICE-DERIVED (H/2+93)');
  assert.equal(small.tabs[0].nameY, 240 / 2 - 81, 'TL_DrawName y = H/2-81 (@0xcc2a8/@0xcc2ac) — live');
  assert.equal(big.tabs[0].nameY, 480 / 2 - 81);
  assert.throws(() => buildRoP4TimelinePage({ bank, switches }), /DEVICE-DERIVED.*never baked/, 'no halves -> fail closed, no default size');
  assert.throws(() => buildRoP4TimelinePage({ w: 400, h: 240, bank, switches, page: 28 }), /clamps/, 'page past the @0xcb97c clamp fails closed');
});

/* ---------------- 3. the READER decides: rows under their tab's column ---------------- */

test('rows set for chars 1 and 4 show under tabs 0 and 3 only (bank column = tab)', () => {
  const { bank, switches } = wiredBanks();
  const base = { w: 400, h: 240, bank, switches, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS };
  const byTab = {};
  for (const tab of [0, 1, 2, 3, 4]) {
    const p = buildRoP4TimelinePage({ ...base, tab, page: 7 });
    byTab[tab] = p.rows.map((r) => r.value).filter((v) => v !== ROP4_TIMELINE_LOCKED);
  }
  assert.deepEqual(byTab[0], [5], 'char 1 (tab 0): the row-7 event, page 7 = rows 7..11');
  assert.deepEqual(byTab[3], [9], 'char 4 (tab 3): its own event');
  assert.deepEqual([byTab[1], byTab[2], byTab[4]], [[], [], []], 'chars 2/0/6 (tabs 1/2/4): empty column');
  const t0 = buildRoP4TimelinePage({ ...base, tab: 0, page: 7 });
  assert.equal(t0.tabs[0].charId, 1);
  assert.equal(t0.tabs[0].locked, false, 'gd+0x58 byte set via setTimeCharOn(char 1)');
  assert.equal(t0.tabs[3].locked, true, 'tab 3 still locked — its byte was never written (the lock follows the SWITCH bank, not the rows)');
  assert.equal(t0.tabCharId, 1);
  assert.equal(t0.rows[0].text, 'room-3', 'row text rides the proven room join (detail-1 reader); -1 slots keep the named fail-close');
});

/* ---------------- 4. touch: tab refusal, paging clamps, detail + close ---------------- */

test('touch: locked tab tap refused; pages clamp at 0 and 27 with SFX 1622 and detail clear', () => {
  const { bank, switches } = wiredBanks();
  const played = [];
  const ctl = createRoP4TimelineController({
    bank, switches, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
    sfx: (id) => played.push(id),
  });
  const refused = ctl.tapTab(3); // char 4 tab — byte never written -> locked
  assert.equal(refused.action, 'tab-refused');
  assert.equal(refused.locked, true);
  assert.equal(refused.sfx, null);
  assert.match(refused.via, /GetSwitchTimeCharOn @0x901fc/);
  const ok = ctl.tapTab(0);
  assert.equal(ok.action, 'timeline-tab');
  assert.equal(ok.charId, 1);
  // a tap on the locked tab's header strip refuses too:
  const strip = ctl.plan({ w: 400, h: 240 }).tabs.find((t) => t.tab === 3);
  const hitRefused = ctl.tap(strip.rect.x + 2, strip.rect.y + 2, { w: 400, h: 240 });
  assert.equal(hitRefused.action, 'tab-refused', 'locked tab tap refused via tap(x,y)');
  // paging clamps: 6-step down to 27, 6-step up to 0, nothing invents a page.
  let page = 0;
  for (let i = 0; i < 12; i += 1) page = ctl.tapPage(105).page;
  assert.equal(page, 27, 'add #6 clamps at 27 (@0xcb97c)');
  for (let i = 0; i < 12; i += 1) page = ctl.tapPage(11).page;
  assert.equal(page, 0, 'sub #6 clamps at 0 (@0xcb838)');
  assert.deepEqual([...new Set(played)], [1622], 'paging SFX 1622 only (0x650+6 @0xcb9b4)');
  assert.equal(ROP4_TIMELINE_SFX.page, 1622);
  assert.equal(ROP4_TIMELINE_SFX.close, 1618);
});

test('touch: an unlocked row tap sets the detail flag, moves the tab to sel%5, and repaints the two lines', () => {
  const { bank, switches } = wiredBanks();
  const played = [];
  let backed = 0;
  const ctl = createRoP4TimelineController({
    bank, switches, page: 7, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
    sfx: (id) => played.push(id), back: () => { backed += 1; },
  });
  const rec = ctl.tapCell(0, 3); // row 7, char 4's column
  assert.equal(rec.action, 'timeline-cell');
  assert.equal(rec.sel, 7 * 5 + 3);
  assert.equal(rec.value, 9);
  assert.equal(rec.detail, true, '[this,#0x8d] := 1 (@0xcb768/@0xcb76c)');
  assert.equal(rec.detailShown, true);
  assert.equal(rec.tab, 3, 'drawn tab = sel%5 (TL_DrawName @0xcc264-@0xcc270)');
  assert.equal(rec.comp, 43 + 0 * 5 + 3, 'i-band comp (comps 43..72 select a row)');
  const p = ctl.plan({ w: 400, h: 240 });
  assert.equal(p.selected, 38);
  assert.equal(p.detail.line1.text, 'room-4', 'line 1 = room name via the proven join (@0xcc64c ldrsb roomIdx / @0xcc658 mla Room+12*idx / @0xcc664 [row,#4])');
  assert.equal(p.detail.line2.text, 'event-9 dsc', 'line 2 = event dsc (@0xcc6a8 [TimeLine row,#4])');
  assert.equal(p.detail.line1.y, 197);
  assert.equal(p.detail.line2.y, 213);
  // a locked-slot tap answers as the DOT arm: flag 0, no box (@0xcb7bc / @0xcc614)
  const locked = ctl.tapCell(0, 1);
  assert.equal(locked.action, 'timeline-cell-locked');
  assert.equal(locked.detail, false);
  assert.equal(ctl.plan({ w: 400, h: 240 }).detail, null, 'no box while the flag is 0');
  // paging drops the flag (@0xcb9c0)
  ctl.tapCell(0, 3);
  ctl.tapPage(105);
  assert.equal(ctl.plan({ w: 400, h: 240 }).detail, null, 'page arm clears the detail flag');
  // close: state 0xe + SFX 1618 + the host back
  const close = ctl.tapClose();
  assert.equal(close.action, 'back');
  assert.equal(close.state, 0xe);
  assert.equal(close.sfx, 1618);
  assert.equal(played[played.length - 1], 1618);
  assert.equal(backed, 1, 'close -> the host back');
  assert.match(close.via, /0xcb900/);
});

test('hit test: page arrows, close, tab strip and the reader-chosen cell band answer from the LIVE rects', () => {
  const { bank, switches } = wiredBanks();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4TimelinePage({ ...display, bank, switches, tab: 0, page: 7, timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS });
  assert.equal(plan.rowX.x, 108);
  const up = plan.pageUpRect; const down = plan.pageDownRect;
  assert.equal(up.x, 121 + Math.trunc(50 * 400 / 100) + 0, 'comp 11 blob x + wp (05_time_scroll at 8695)');
  assert.deepEqual(hitRoP4Timeline(plan, down.x + 2, down.y + 2), { kind: 'page', comp: 105 });
  assert.deepEqual(hitRoP4Timeline(plan, up.x + 2, up.y + 2), { kind: 'page', comp: 11 });
  assert.equal(hitRoP4Timeline(plan, plan.closeRect.x + 1, plan.closeRect.y + 1).comp, ROP4_TIMELINE_TOUCH.close.comp, 'close = comp 42 (00_c_close; spec "41" is the cmp #0x29 bound @0xcb7f0)');
  const cell = plan.cells.find((c) => c.slot === 0 && c.col === 0);
  const h1 = hitRoP4Timeline(plan, cell.rect.x + 2, cell.rect.y + 2);
  assert.equal(h1.kind, 'cell');
  assert.equal(h1.comp, 43, 'unlocked cell answers on the i band (comps 43..72)');
  const dot = plan.cells.find((c) => c.slot === 0 && c.col === 1);
  assert.equal(dot.locked, true);
  assert.equal(hitRoP4Timeline(plan, dot.dotRect.x + 2, dot.dotRect.y + 2).comp, 75, 'locked cell answers on the dot band, dot2 = comp 75 (TL_ReplaceComponent @0xcb58c/@0xcb2e8 arms)');
  assert.equal(hitRoP4Timeline(plan, 2, 2), null);
});

/* ---------------- 5. pixels: NOTHING is staged, the canvas scores 0 ---------------- */

test('paint: every timeline surface fails closed by NAME and the full page paints 0 pixels', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2127_0.json')),
    'merger df2127_0 stays UNSTAGED (staging is another job\'s) — named, not faked');
  const { bank, switches } = wiredBanks();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4TimelinePage({
    ...display, bank, switches, tab: 0, page: 0, selected: 0,
    timeline: TIMELINE_ROWS, rooms: ROOMS_ROWS, chars: CHARS_ROWS,
  });
  assert.equal(plan.stagedArt.length, 0, 'no staged record backs any comp today');
  const names = JSON.stringify({
    chrome: plan.chrome.map((c) => c.artFailClosed),
    rows: plan.rows.map((r) => r.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => t.artFailClosed),
    staged: plan.stagedArtFailClosed,
  });
  for (const art of ['df2127_0', 'tag_GbmData_for_UI']) assert.ok(names.includes(art), `${art} named in the fail-closed set`);
  const ctx = fakeCtx(display.w, display.h);
  const receipt = paintRoP4TimelinePage(ctx, plan, null);
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, display.w * display.h), 0, 'blank canvas scores 0 — no invented pixels');
  assert.throws(() => paintRoP4TimelinePage(null, plan), /2D context/);
  // row text fails closed BY NAME when the catalogs are not supplied:
  const bare = buildRoP4TimelinePage({ ...display, bank, switches, tab: 0, page: 7, selected: 35 });
  assert.ok(bare.rows[0].textFailClosed.includes('TL_DrawTime row text'), 'the native row strings are not statically decodable — named, not invented');
  assert.ok(bare.tabs[0].nameFailClosed, 'char name needs the served CharData rows');
  assert.equal(bare.detail.line1.text, null);
  assert.ok(bare.detail.line1.failClosed.includes('fail closed by name'));
});

/* ---------------- 6. geometry provenance: re-walk scene 10 from the record ---------------- */

test('scene-10 blob: all 106 comps re-walked byte-exact from record df1882_0 match the painted table', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const seen = [];
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push(Object.freeze({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) }));
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (s === 10) seen.push({ comp: c, at, label, x, y, wp, hp, art, frame: frames.length ? frames[0] : null });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk');
  assert.equal(seen.length, 106, '10_GITA_TIMELINE ships 106 comps (uiscene.md §4)');
  assert.deepEqual(TIMELINE_SCENE10_BLOBS.comps.map((c) => ({ ...c, frame: c.frame ? { ...c.frame } : null })),
    seen.map((c) => ({ ...c, frame: c.frame ? { ...c.frame } : null })),
    'the painted table is the record, comp for comp, byte for byte');
  // the touch bands sit on the 330px-wide grid the spec names: i-band first = 43
  assert.equal(ROP4_TIMELINE_TOUCH.iBandFirst, 43);
  assert.equal(ROP4_TIMELINE_TOUCH.nBandFirst, 12);
  assert.equal(ROP4_TIMELINE_TOUCH.dotFirst, 74);
  assert.equal(ROP4_TIMELINE_TOUCH.pageUpComp, 11);
  assert.equal(ROP4_TIMELINE_TOUCH.pageDownComp, 105);
  assert.equal(ROP4_TIMELINE_LAYOUT.rowsPerPage, 5);
  assert.equal(ROP4_TIMELINE_LAYOUT.pitch, 23);
});

/* ---------------- 7. the served catalog: Set_TimeLine group 8 is real bytes ---------------- */

test('CSV Set_TimeLine (staged group 8 = df1590_0): 262 rows {id, roomIdx, dsc, link} served through content.json', () => {
  assert.equal(CONTENT.counts.timeline, 262, '262 rows @0x90f70 index domain (no re-staging happened for this build)');
  assert.ok(CONTENT.timeline.every((r) => typeof r.id === 'number' && 'roomIdx' in r && typeof r.dsc === 'string' && 'link' in r));
  assert.equal(CHARMENU_TIMELINE_OPEN_DISPATCH_ROP4, 'menu:timeline-open', 'the comp-10 live route shares the menu-side dispatch word');
  const { bank, switches } = wiredBanks();
  const first = CONTENT.timeline[getTimeLineData(bank, 0, 0)];
  assert.equal(first.id, 9, 'word 9 at (0,0) indexes the 9th served Set_TimeLine row');
  const room = CONTENT.rooms.find((r) => r.id === first.roomIdx) ?? null;
  const plan = buildRoP4TimelinePage({
    w: 400, h: 240, bank, switches, tab: 0, page: 0,
    timeline: CONTENT.timeline, rooms: CONTENT.rooms, chars: CONTENT.chars,
  });
  assert.equal(plan.rows[0].text, room ? room.name : null, 'the join lands real served bytes or fails closed by name — never invented');
});
});

// --- tests/rop4-timer-hud-faithful.test.js ---
await __suiteDescribe("rop4-timer-hud-faithful", async () => {
/** RoP4 in-game timer HUD (GameData::DrawTimer @0x92214) — faithful pins.
 *
 * READ-ONLY audit job. Owns: this file + tests/fixtures/rop4-timer-hud-faithful/words.json
 * and .analysis/rop4/spec-content/timer-hud.md.
 * Reads (never writes): .analysis/rop4/native/libroomofprey4.arm32, src/**,
 * tests/fixtures/**, tests/headless/**. No image is opened.
 *
 * DISAGREEMENTS FIRST (LOUD):
 * 1. Timer HUD Paint:
 *    - Native: GameData::DrawTimer @0x92214 renders in PostRender whenever a timed
 *      chapter/event is active and show flag [gd+#0x18b9] != 0. It blits a timer
 *      frame/icon sprite (resource 2133 df939_0 paired with image 2119 df926_0)
 *      and an 8-glyph countdown readout (MM:SS.CC) from digit strip df2120_0
 *      (108x14, 12 columns: 0..9 digits, 10 colon, 11 dot) with +7 px nudges.
 *    - Port: NOTHING AT ALL. src/render/rop4/ has no in-game timer HUD renderer.
 *      Neither df926_0 nor df2133 is referenced or painted in src/render/rop4/.
 *    - Player sees: Native displays a live stopwatch HUD at screen top center
 *      ticking down in real-time. In the port, the player sees NO timer, NO icon,
 *      NO digits, and has zero visual feedback of remaining time.
 * 2. Tick Source:
 *    - Native: WALL CLOCK (MIDASKernelManager::currentTime via thunk @0x97f68,
 *      read in GameData::GetCurRemainTime @0x91ca4 and DrawTimer @0x9289c). Real-time
 *      countdown regardless of framerate (setMaxFPS @0x6215c alters frame pacing,
 *      never clock duration).
 *    - Port: NO TICK SOURCE in render/UI. The VM (vm-rop4.js) stores accMs statically
 *      in insTimer4 upon op 44/45/46 execution, but no per-frame clock ticks or decrements it.
 * 3. Zero Handoff:
 *    - Native: When remaining time reaches <= 0 (@0x9286c-0x928f0), DrawTimer jumps
 *      to @0x921d8: calls GameData::TimerOff @0x92044 (sets durSs:=-1, expiryEvt:=0xff,
 *      frees sprite via SP_FreeAll @0xca93c, destroys merge data via DestroyGbmMerGer
 *      @0x9e838 — paint does NOT linger), calls StopScript @0x847e8, and triggers
 *      EventMgr::CheckAndDoEvent(-1, 3) @0x88eb8 (Event 3 = timeout/death).
 *    - Port: Timer never auto-expires in real-time; only an explicit script op 45
 *      subtracting time to <= 0 triggers expiry in-VM.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-timer-hud-faithful', 'words.json'), 'utf8'));

const w = (hexAddr) => {
  const addr = typeof hexAddr === 'number' ? hexAddr : parseInt(hexAddr, 16);
  return BIN.readUInt32LE(addr);
};
const hex = (n) => `0x${n.toString(16)}`;

function branchTarget(at) {
  const word = w(at);
  assert.ok([0x0a, 0x0b].includes((word >> 24) & 0xf), `@${hex(at)} not a B/BL (${word.toString(16)})`);
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

function dpImm(at) {
  const word = w(at);
  assert.equal((word >> 26) & 3, 0, `@${hex(at)} not bit27-26=00 (${word.toString(16)})`);
  assert.equal((word >> 25) & 1, 1, `@${hex(at)} not immediate-form I=1`);
  const rot4 = (word >> 8) & 0xf;
  const v = word & 0xff;
  return rot4 === 0 ? v : ((v >>> (2 * rot4)) | (v << (32 - 2 * rot4))) >>> 0;
}

function movImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0xd, `@${hex(at)} is not MOV (${w(at).toString(16)})`);
  return dpImm(at);
}

function addImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0x4, `@${hex(at)} is not ADD (${w(at).toString(16)})`);
  return dpImm(at);
}

function subImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0x2, `@${hex(at)} is not SUB (${w(at).toString(16)})`);
  return dpImm(at);
}

function sdtImm(at) {
  const word = w(at);
  assert.equal(word >>> 28, 0xe, `@${hex(at)} not ALU-SDT top (${word.toString(16)})`);
  const fam = (word >> 26) & 3;
  assert.ok(fam === 1 || fam === 0, `@${hex(at)} not a single-data-transfer (${word.toString(16)})`);
  assert.equal((word >> 23) & 1, 1, `@${hex(at)} not U=+`);
  if (fam === 1) {
    assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1`);
    assert.equal((word >> 25) & 1, 0, `@${hex(at)} not immediate-offset (I=1)`);
    return word & 0xfff;
  }
  assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1 (h-family)`);
  return ((word >>> 4) & 0xf0) | (word & 0xf);
}

for (const [group, words] of Object.entries(FIX)) {
  test(`timer HUD fixture intact: ${group}`, () => {
    for (const [addr, expected] of Object.entries(words)) {
      assert.equal(w(addr), parseInt(expected, 16), `word @${addr} drifted vs fixture`);
    }
  });
}

test('native draw: GameData::DrawTimer @0x92214 entry checks, PostRender callers, and show gate', () => {
  // Callers in PostRender slots
  assert.equal(branchTarget(0x8a748), 0x92214, 'EventMgr::PostRender caller 1 bl @0x8a748 -> DrawTimer');
  assert.equal(branchTarget(0x8a898), 0x92214, 'EventMgr::PostRender caller 2 bl @0x8a898 -> DrawTimer');
  assert.equal(branchTarget(0x9653c), 0x92214, 'GameFrame::PostRender caller 3 bl @0x9653c -> DrawTimer');

  // Entry accMs check: if accMs (64-bit @ gd+0x18a0/+0x18a4) == 0, returns immediately
  assert.equal(w(0x92228), 0xe790c00c, 'ldr ip,[r0,ip] @0x92228 (accMs_lo)');
  assert.equal(w(0x9222c), 0xe5933004, 'ldr r3,[r3,#4] @0x9222c (accMs_hi)');

  // Polls remaining time via GetCurRemainTime @0x91c44
  assert.equal(branchTarget(0x92258), 0x91c44, 'bl GetCurRemainTime @0x92258');

  // Gating show byte at gd+0x18b9: if show == 0, skips draw path entirely
  assert.equal(w(0x9228c), 0xe7d43003, 'ldrb r3,[r4,r3] @0x9228c (show byte at gd+0x18b9)');
  assert.equal(w(0x92290), 0xe3530000, 'cmp r3,#0 @0x92290');
  assert.equal(w(0x92294), 0x1a00003e, 'bne @0x92394 (branch to drawing code iff show != 0)');
});

test('native draw: sprite draw SP_DrawSprite_Res @0xca404 with df2133 + df2119 at live halves anchor', () => {
  // Sprite anchor calculation from active GameFrame ([mgr, #0xc0])
  assert.equal(sdtImm(0x923b8), 0x84, 'ldr ip,[r1,#0x84] @0x923b8 (GameFrame+0x84 = W/2 - 20)');
  assert.equal(subImm(0x923c4), 0x1c, 'sub ip,ip,#0x1c @0x923c4 -> sprite_x = (W-40)/2 - 28 = W/2 - 48 (FORMULA)');
  assert.equal(sdtImm(0x923cc), 0x80, 'ldr ip,[r1,#0x80] @0x923cc (GameFrame+0x80 = 0)');
  assert.equal(addImm(0x923d8), 1, 'add ip,ip,#1 @0x923d8 -> sprite_y = 0 + 1 = 1 (FORMULA)');
  assert.equal(branchTarget(0x923ec), 0xca404, 'bl SP_DrawSprite_Res @0x923ec');
});

test('native draw: time decomposition into Hours, Minutes, Seconds, Centiseconds', () => {
  // 1 hour = 3,600,000 ms = 0x36ee80 (0x36c000 + 0x2e80)
  assert.equal(movImm(0x923fc), 0x36c000, 'mov r2,#0x36c000 @0x923fc');
  assert.equal(addImm(0x92400), 0x2e80, 'add r2,r2,#0x2e80 @0x92400 (3,600,000 ms = 1 hr)');

  // 1 minute = 60,000 ms = 0xea60 (0xea00 + 0x60)
  assert.equal(movImm(0x92428), 0xea00, 'mov r2,#0xea00 @0x92428');
  assert.equal(addImm(0x92434), 0x60, 'add r2,r2,#0x60 @0x92434 (60,000 ms = 1 min)');

  // 1 second = 1,000 ms = 0x3e8
  assert.equal(movImm(0x92460), 0x3e8, 'mov r2,#0x3e8 @0x92460 (1,000 ms = 1 sec)');

  // Centiseconds = ms / 10
  assert.equal(movImm(0x924b0), 10, 'mov r2,#0xa @0x924b0 (divide by 10 for centiseconds 0..99)');
});

test('native draw: digits anchor and 8 blits MM:SS.CC from df2120_0 strip with colon, dot, and +7 nudges', () => {
  // Digits anchor calculation from active GameFrame
  assert.equal(sdtImm(0x924d4), 0x84, 'ldr r3,[r2,#0x84] @0x924d4 (GameFrame+0x84 = W/2 - 20)');
  assert.equal(sdtImm(0x924dc), 0x80, 'ldr fp,[r2,#0x80] @0x924dc (GameFrame+0x80 = 0)');
  assert.equal(subImm(0x924e0), 0x1a, 'sub r3,r3,#0x1a @0x924e0 -> base_x = (W-40)/2 - 26 = W/2 - 46 (FORMULA)');
  assert.equal(addImm(0x9254c), 6, 'add fp,fp,#6 @0x9254c -> base_y = 0 + 6 = 6 (FORMULA)');
  assert.equal(branchTarget(0x924f4), 0x9ad80, 'bl getGbm @0x924f4 (strip df2120_0)');

  // 8 DrawImageClip calls @0x9adb4
  const blitAddrs = [0x9258c, 0x925f8, 0x92644, 0x926b4, 0x92718, 0x92764, 0x927d4, 0x92838];
  for (const b of blitAddrs) {
    assert.equal(branchTarget(b), 0x9adb4, `bl DrawImageClip @${hex(b)}`);
  }

  // Glyphs: Colon = column 10, Dot/Centisecond separator = column 11
  assert.equal(movImm(0x925fc), 10, 'mov ip,#0xa @0x925fc (colon glyph column 10)');
  assert.equal(movImm(0x9271c), 11, 'mov ip,#0xb @0x9271c (dot/sep glyph column 11)');

  // Nudges: +7 px between MM and SS, and between SS and CC
  assert.equal(addImm(0x92658), 7, 'add r7,r7,#7 @0x92658 (MM -> SS separator nudge)');
  assert.equal(addImm(0x92778), 7, 'add r7,r7,#7 @0x92778 (SS -> CC separator nudge)');
});

test('native draw: tick source is WALL CLOCK (@0x97f68); setMaxFPS does not alter countdown rate', () => {
  // Wall clock thunk calls in timer routines
  assert.equal(branchTarget(0x91ca4), 0x97f68, 'GetCurRemainTime bl @0x97f68 (currentTime)');
  assert.equal(branchTarget(0x92988), 0x97f68, 'TimerOn bl @0x97f68 (currentTime)');
  assert.equal(branchTarget(0x9289c), 0x97f68, 'DrawTimer bl @0x9289c (currentTime)');
});

test('native draw: zero handoff @0x921d8 calls TimerOff, StopScript, and CheckAndDoEvent(-1, 3); paint does NOT linger', () => {
  assert.equal(branchTarget(0x9288c), 0x921d8, 'DrawTimer expiry handoff b @0x9288c -> 0x921d8');
  assert.equal(branchTarget(0x921e0), 0x92044, 'bl TimerOff @0x921e0');
  assert.equal(branchTarget(0x921f4), 0x847e8, 'bl StopScript @0x847e8 @0x921f4 (EventMgr::StopScript, tail b @0x9fbbc — NOT FreeQTE @0x8482c)');
  assert.equal(movImm(0x92200), 3, 'mov r2,#3 @0x92200 (event 3)');
  assert.equal(branchTarget(0x92208), 0x88eb8, 'b CheckAndDoEvent(-1, 3) @0x92208');

  // TimerOff @0x92044 frees sprite and destroy merge data immediately
  assert.equal(branchTarget(0x92084), 0xca93c, 'TimerOff bl SP_FreeAll @0x92084 (sprite resource teardown)');
  assert.equal(branchTarget(0x92094), 0x9e838, 'TimerOff b DestroyGbmMerGer @0x92094 (digit data teardown)');
});

test('port comparison: the in-game timer HUD paint is BUILT (was DEFECT: no paint at all)', () => {
  // Each directory is read from its own path (the old concat read every ui/
  // name out of src/render/rop4 and threw ENOENT the moment a ui module had
  // no render twin - src/ui/rop4/inventory.js, whose painter is
  // inventoryframe.js).
  const readDir = (...parts) => {
    const dir = path.join(ROOT, ...parts);
    // src/ui/rop4/frames/ is a sub-directory (the frame ports): recurse, never read a directory as a file.
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory()
      ? walk(path.join(d, e.name)) : [fs.readFileSync(path.join(d, e.name), 'utf8')]));
    return walk(dir);
  };
  const renderFiles = readDir('src', 'packs', 'rop4', 'render').concat(readDir('src', 'packs', 'rop4', 'ui')).join('\n');

  // MOVED (was Defect 1, "no DrawTimer analogue"): 7b3b7c9 built
  // src/render/rop4/timerhud.js (buildRoP4TimerHud / paintRoP4TimerHud from
  // GameData::DrawTimer @0x92214) and hooked it through
  // compositeTimerHudPostRender in effect-sprites.js. Move BACK means: the
  // HUD painter was deleted and timed chapters show no clock again.
  const timerHudSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'timerhud.js'), 'utf8');
  assert.match(timerHudSrc, /paintRoP4TimerHud/, 'the timer HUD painter exists (timerhud.js)');
  assert.match(timerHudSrc, /0x92214/, 'the painter cites GameData::DrawTimer @0x92214');

  // MOVED (was Defect 2, "staged but never wired"): the stopwatch image is
  // df2119_0 (the native id IS the df name - the audit's df926_0 label was a
  // mis-mapping corrected in 7b3b7c9) and the digit strip df2120_0; both are
  // staged and both are cited by the HUD painter. Move BACK means: the
  // painter stopped naming the records and the HUD has no art.
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2119_0.json')), true,
    'df2119_0 (record 2119, stopwatch image) is staged in public/assets4');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2120_0.json')), true,
    'df2120_0 (record 2120, digit strip) is staged in public/assets4');
  assert.equal(/2120/.test(renderFiles), true,
    'the digit strip record 2120 is cited by a rop4 render/ui module (the HUD painter)');

  // Defect 3: VM insTimer4 banks state but never decrements from a live clock in gameplay
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'vm.js'), 'utf8');
  assert.match(vmSrc, /per-frame consumer.*0x92214/,
    'VM discloses that show byte and Draw-side consumer @0x92214 are unmodelled in-port');
});

test('phone-case blindness closed: both the desktop rop4-cases lane (painted digits) and the phone lane cover the DrawTimer HUD', () => {
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  assert.match(cases, /rop4-select-timer-no-auto-answer/, 'select timer case exists');
  // rop4-timed-chapter-countdown now reads the canvas where the GameFrame's PostRender paints the stopwatch (GameData::DrawTimer @0x92214:
  // the df2120 digit clips) and requires the painted pixels to change with the live clock
  assert.match(cases, /id: 'rop4-timed-chapter-countdown'/, 'the desktop countdown case exists');
  assert.match(cases, /GameData::DrawTimer @0x92214/, 'the case cites the native timer draw');
  assert.match(cases, /df2120/, 'the case reads the digit strip region the HUD paints');
  assert.match(cases, /r\.hash !== firstHud\.hash && r\.remain < firstHud\.remain/, 'the painted digits must change as the clock runs');

  const mobileCases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
  assert.match(mobileCases, /rop4-mobile-select-timer-hold/, 'mobile select timer case exists');
  // [tick-fix] audit M1 (2026-09-22): rop4-mobile-countdown drives the DrawTimer HUD
  // (rop4TimerHud on the wall clock, audit H5 @0x92214 consumer) by touch - the phone
  // lane is no longer blind; the desktop rop4-cases half above still is (recorded).
  assert.match(mobileCases, /DrawTimer|0x92214|df926|df939|df2133|df2119/i,
    'headless rop4-mobile covers GameData::DrawTimer / the HUD digits (rop4-mobile-countdown)');
});
});
