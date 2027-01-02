// Consolidated unit suite (5 source files): tests/unit/rop1/rop1-resources-fast.test.js
import { describe as __suiteDescribe } from 'node:test';
import { buildMinimapModel, FLOOR_SEQUENCE_COUNTS, MINIMAP_DIMMER_ALPHA, MINIMAP_ORIGIN, minimapAddress, readMinimapBit } from '../../../src/platform/classic/minimap.js';
import { BinaryReader } from '../../../src/platform/primitives/binary.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { applyPngColorkey, bgmAudio, bgmName, groupChildren, loadManifest, stripPngTrns } from '../../../src/resources/assets.js';
import { CATALOG_FORMAT, createCatalogs, getByteField, getCharacterDsc, getCharacterProfile, getCombinationInput, getCombinationRaw, getCombinationResult, getDisasmInput, getDisasmRaw, getEndingDsc, getEndingOutline, getEndingTitle, getItemDisAsmIdx, getItemDsc, getItemMixIdx, getItemName, getKeywordCategory, getKeywordDsc, getKeywordSubject, getProfileHeight, getProfileJob, getProfileName, getProfileSex, getProfileSkill, getProfileWeight, getRow, getRowCount, getTextField, getUiEntry, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { backgroundName, loadMaps, OPENING_MAP_ID, resolveMapAssets } from '../../../src/resources/maps.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { indexNamedResources, parseCatalog, parseVfs, resourceHash } from '../../../scripts/lib/vfs.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/assets.test.js ---
await __suiteDescribe("assets", async () => {
const manifestJson = {
  schemaVersion: 1,
  records: [
    { name: 'p/RMI', imageIds: ['aaa', 'bbb', 'aaa'] },
    { name: 'mt/_IMG_M_00', imageIds: ['ccc'] },
  ],
  images: [
    { id: 'aaa', src: '/assets/images/aaa.png', width: 8, height: 8, format: 'png', occurrences: [] },
    { id: 'bbb', src: '/assets/images/bbb.png', width: 8, height: 8, format: 'png', occurrences: [] },
    { id: 'ccc', src: '/assets/images/ccc.png', width: 8, height: 8, format: 'png', occurrences: [] },
  ],
  audio: [{ name: 'snd/_S_BG_01.ogg', src: '/assets/audio/01.ogg' }],
};

test('group children keep manifest order with duplicates intact', () => {
  const manifest = loadManifest(manifestJson);
  assert.deepEqual(groupChildren(manifest, 'p/RMI').map((c) => c.id), ['aaa', 'bbb', 'aaa']);
  assert.throws(() => groupChildren(manifest, 'missing'), /unknown record/);
});

test('PNG key ignores source alpha: magenta out, everything else opaque', () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 0,
    10, 20, 30, 128,
  ]);
  applyPngColorkey(pixels);
  assert.equal(pixels[3], 0);
  assert.equal(pixels[7], 255);
  assert.equal(pixels[11], 255);
  assert.equal(pixels[15], 255);
  assert.throws(() => applyPngColorkey(new Uint8Array([1, 2, 3])), TypeError);
});

test('tRNS is removed before decode, other chunks untouched', () => {
  const hex = '89504e470d0a1a0a0000000d4948445200000002000000010803000000c3fc8fb8'
    + '00000006504c5445ff00ff0000009fa614f20000000274524e5300ff5b9122b5'
    + '0000000b49444154789c636060040000040002bf7a3f4a0000000049454e44ae426082';
  const bytes = Uint8Array.from(Buffer.from(hex, 'hex'));
  const { bytes: stripped, stripped: count } = stripPngTrns(bytes);
  assert.equal(count, 1);
  assert.equal(stripped.length, bytes.length - 14);
  const text = Buffer.from(stripped).toString('hex');
  assert.ok(!text.includes('74524e53'));
  assert.ok(text.startsWith('89504e470d0a1a0a'));
  assert.ok(text.endsWith('49454e44ae426082'));
  assert.throws(() => stripPngTrns(Uint8Array.of(1, 2, 3)), /signature/);
});

test('BGM names follow the snd pattern with explicit misses', () => {
  const manifest = loadManifest(manifestJson);
  assert.equal(bgmName(1), 'snd/_S_BG_01.ogg');
  assert.equal(bgmAudio(manifest, 1).src, '/assets/audio/01.ogg');
  assert.equal(bgmAudio(manifest, 9), null);
});
});

// --- tests/catalogs.test.js ---
await __suiteDescribe("catalogs", async () => {
function fixture() {
  return {
    format: CATALOG_FORMAT,
    schemaVersion: 1,
    sources: { 0: { name: 'i/RDI0' }, 6: { name: 'i/RDI6_touch' }, rtgm: { name: 't/RTGM' } },
    groups: {
      0: { groupId: 0, source: 'i/RDI0', rowCount: 2, rows: [
        { id: 0, byteOffset: 0, size: 22, mixIdx: -1, disAsmIdx: -1, name: '핀', dsc: '작은 알루미늄 핀' },
        { id: 1, byteOffset: 24, size: 31, mixIdx: 0, disAsmIdx: -1, name: '라이터', dsc: '일반적인 1회용 라이터' },
      ] },
      1: { groupId: 1, source: 'i/RDI1', rowCount: 1, rows: [
        { id: 0, byteOffset: 0, size: 128, title: '타임 오버', outline: '가스실에서의 최후', dsc: '가스실에서 너무 오래 머물렀다.' },
      ] },
      2: { groupId: 2, source: 'i/RDI2', rowCount: 2, rows: [
        { id: 0, byteOffset: 0, size: 4, in0: 1, in1: 2, result: 3, raw3: -1 },
        { id: 1, byteOffset: 6, size: 4, in0: 52, in1: 55, result: 56, raw2: 52, raw3: 52 },
      ] },
      3: { groupId: 3, source: 'i/RDI3', rowCount: 1, rows: [
        { id: 0, byteOffset: 0, size: 3, slot0: 15, slot1: 16, raw2: -1 },
      ] },
      4: { groupId: 4, source: 'i/RDI4', rowCount: 2, rows: [
        { id: 0, byteOffset: 0, size: 24, sex: 1, height: 174, weight: 62, name: '류태현', job: '대학생', skill: '주인공' },
        { id: 1, byteOffset: 26, size: 24, sex: 1, height: 183, weight: 82, name: '김주환', job: '흥신소', skill: '흥신소' },
      ] },
      5: { groupId: 5, source: 'i/RDI5', rowCount: 2, rows: [
        { id: 0, byteOffset: 0, size: 42, profile: 1, dsc: '사투리 억양의 덩치 큰 남성. 흥신소 사장.' },
        { id: 15, byteOffset: 653, size: 44, profile: 6, dsc: '정형외과 의사. 이지적이고 도회적인 이미지.' },
      ] },
      6: { groupId: 6, source: 'i/RDI6_touch', rowCount: 3, rows: [
        { id: 0, byteOffset: 0, size: 167, category: 1, subject: '의문의 초대', dsc: 'd0' },
        { id: 1, byteOffset: 169, size: 160, category: 1, subject: '각자의 사연', dsc: 'd1' },
        { id: 2, byteOffset: 331, size: 136, category: 2, subject: '키워드 파일', dsc: 'd2' },
      ] },
    },
    rtgm: { size: 487, count: 2, offsets: [72, 405], entries: [
      { id: 0, byteOffset: 72, size: 9, text: '게임복귀' },
      { id: 1, byteOffset: 405, size: 12, text: '키워드 입수' },
    ] },
    diagnostics: {},
  };
}

// Fix fixture typo above (row 1 of group 2 uses raw3, not raw2).
fixture().groups; // no-op to keep linters quiet

function fixedFixture() {
  const f = fixture();
  f.groups['2'].rows[1] = { id: 1, byteOffset: 6, size: 4, in0: 52, in1: 55, result: 56, raw3: 52 };
  f.groups['5'].rows[1].id = 1;
  return f;
}

test('loader validates schema, counts, and row ids', () => {
  const catalogs = loadCatalogs(fixedFixture());
  assert.equal(getRowCount(catalogs, 0), 2);
  assert.equal(getRowCount(catalogs, 6), 3);
  assert.throws(() => loadCatalogs({}), /unexpected schema/);
  assert.throws(() => loadCatalogs({ ...fixedFixture(), format: 'bad' }), /unexpected schema/);
  const bad = fixedFixture();
  bad.groups['0'].rowCount = 99;
  assert.throws(() => loadCatalogs(bad), /count mismatch/);
  const badId = fixedFixture();
  badId.groups['4'].rows[0] = { ...badId.groups['4'].rows[0], id: 7 };
  assert.throws(() => loadCatalogs(badId), /id mismatch/);
  assert.equal(createCatalogs(fixedFixture()).groups['0'].rows.length, 2);
});

test('real native examples survive verbatim (no hand tables)', () => {
  const catalogs = loadCatalogs(fixedFixture());
  assert.equal(getItemName(catalogs, 0), '핀');
  assert.equal(getItemDsc(catalogs, 0), '작은 알루미늄 핀');
  assert.equal(getProfileName(catalogs, 0), '류태현');
  assert.equal(getProfileJob(catalogs, 0), '대학생');
  assert.equal(getProfileSkill(catalogs, 0), '주인공');
  assert.equal(getKeywordSubject(catalogs, 0), '의문의 초대');
  assert.equal(getKeywordSubject(catalogs, 1), '각자의 사연');
  assert.equal(getKeywordSubject(catalogs, 2), '키워드 파일');
  assert.equal(getEndingTitle(catalogs, 0), '타임 오버');
  assert.equal(getEndingOutline(catalogs, 0), '가스실에서의 최후');
  assert.equal(getUiText(catalogs, 1), '키워드 입수');
  assert.equal(getUiEntry(catalogs, 0).text, '게임복귀');
});

test('role helpers mirror proven native columns only', () => {
  const catalogs = loadCatalogs(fixedFixture());
  assert.equal(getItemMixIdx(catalogs, 0), -1);
  assert.equal(getItemDisAsmIdx(catalogs, 1), -1);
  assert.equal(getCombinationInput(catalogs, 0, 0), 1);
  assert.equal(getCombinationInput(catalogs, 0, 1), 2);
  assert.equal(getCombinationResult(catalogs, 0), 3);
  assert.equal(getCombinationRaw(catalogs, 0), -1);
  // Extra combination byte is preserved, not hidden (row 7 holds item 52).
  assert.equal(getCombinationRaw(catalogs, 1), 52);
  assert.equal(getDisasmInput(catalogs, 0, 0), 15);
  assert.equal(getDisasmInput(catalogs, 0, 1), 16);
  // Base+4 is the third disassembly result slot (all fixture rows -1).
  assert.equal(getDisasmInput(catalogs, 0, 2), -1);
  assert.equal(getDisasmRaw(catalogs, 0), getDisasmInput(catalogs, 0, 2));
  assert.equal(getProfileSex(catalogs, 0), 1);
  assert.equal(getProfileHeight(catalogs, 0), 174);
  assert.equal(getProfileWeight(catalogs, 0), 62);
  // Signed native byte vs unsigned helper: raw 174 reads back as -82.
  assert.equal(getByteField(catalogs, 4, 0, 3), 174 - 256);
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  assert.equal(getKeywordCategory(catalogs, 2), 2);
  assert.equal(getEndingDsc(catalogs, 0), '가스실에서 너무 오래 머물렀다.');
});

test('missing rows/columns fail explicitly, no placeholders', () => {
  const catalogs = loadCatalogs(fixedFixture());
  assert.throws(() => getRow(catalogs, 0, 99), RangeError);
  assert.throws(() => getRow(catalogs, 9, 0), RangeError);
  assert.throws(() => getByteField(catalogs, 0, 0, 4), RangeError);
  assert.throws(() => getTextField(catalogs, 2, 0, 2, 0), RangeError);
  assert.throws(() => getTextField(catalogs, 0, 0, 4, 9), RangeError);
  assert.throws(() => getCombinationInput(catalogs, 0, 2), RangeError);
  assert.throws(() => getDisasmInput(catalogs, 0, 3), RangeError);
  assert.throws(() => getUiText(catalogs, 99), RangeError);
  assert.throws(() => getItemName(catalogs, 99), RangeError);
  // Group 5 keeps all 25 native rows in real data; fixture row ids stay dense.
  assert.throws(() => getCharacterDsc(catalogs, 5), RangeError);
});

test('loader rejects missing/wrong-type/out-of-range fields per group', () => {
  const missing = (group, row, field) => {
    const json = fixedFixture();
    delete json.groups[group].rows[row][field];
    assert.throws(() => loadCatalogs(json), Error);
  };
  // Representative missing fields across every group.
  missing('0', 0, 'name');
  missing('0', 0, 'mixIdx');
  missing('1', 0, 'outline');
  missing('2', 0, 'result');
  missing('2', 0, 'raw3');
  missing('3', 0, 'slot1');
  missing('3', 0, 'raw2');
  missing('4', 0, 'job');
  missing('4', 0, 'height');
  missing('5', 0, 'profile');
  missing('5', 0, 'dsc');
  missing('6', 0, 'subject');
  missing('6', 0, 'category');

  const wrongType = (group, row, field, value) => {
    const json = fixedFixture();
    json.groups[group].rows[row][field] = value;
    assert.throws(() => loadCatalogs(json), Error);
  };
  // Wrong types are rejected, not coerced.
  wrongType('0', 0, 'name', 42);
  wrongType('0', 0, 'mixIdx', 'x');
  wrongType('1', 0, 'title', null);
  wrongType('2', 0, 'in0', 1.5);
  wrongType('4', 0, 'height', '174');
  wrongType('4', 0, 'skill', 0);
  wrongType('5', 0, 'dsc', 7);
  wrongType('6', 1, 'subject', null);

  const outOfRange = (group, row, field, value) => {
    const json = fixedFixture();
    json.groups[group].rows[row][field] = value;
    assert.throws(() => loadCatalogs(json), Error);
  };
  // Native widths: i8 signed bytes, u8 height/weight, positive row sizes.
  outOfRange('0', 0, 'mixIdx', 128);
  outOfRange('0', 1, 'disAsmIdx', -129);
  outOfRange('2', 0, 'raw3', 200);
  outOfRange('3', 0, 'slot0', -200);
  outOfRange('4', 0, 'sex', 127 + 1 + 1);
  outOfRange('4', 0, 'height', 256);
  outOfRange('4', 0, 'weight', -1);
  outOfRange('5', 0, 'profile', 1000);
  outOfRange('6', 2, 'category', -129);
  const badOffset = fixedFixture();
  badOffset.groups['1'].rows[0].byteOffset = -1;
  assert.throws(() => loadCatalogs(badOffset), Error);
  const badSize = fixedFixture();
  badSize.groups['1'].rows[0].size = 0;
  assert.throws(() => loadCatalogs(badSize), Error);
  const badRtgm = fixedFixture();
  badRtgm.rtgm.entries[0].text = 5;
  assert.throws(() => loadCatalogs(badRtgm), Error);
});

test('getters throw on missing/wrong-type fields without returning undefined', () => {
  const base = loadCatalogs(fixedFixture());
  const without = (group, row, field) => {
    const clone = JSON.parse(JSON.stringify({
      format: base.format,
      schemaVersion: base.schemaVersion,
      sources: {},
      groups: Object.fromEntries(Object.entries(base.groups).map(([key, group]) => [
        key, { ...group, rows: group.rows.map((row) => ({ ...row })) },
      ])),
      rtgm: { ...base.rtgm },
      diagnostics: {},
    }));
    delete clone.groups[group].rows[row][field];
    return clone;
  };
  assert.throws(() => getItemName(without('0', 0, 'name'), 0), RangeError);
  assert.throws(() => getItemMixIdx(without('0', 0, 'mixIdx'), 0), RangeError);
  assert.throws(() => getEndingOutline(without('1', 0, 'outline'), 0), RangeError);
  assert.throws(() => getCombinationResult(without('2', 0, 'result'), 0), RangeError);
  assert.throws(() => getDisasmInput(without('3', 0, 'slot0'), 0, 0), RangeError);
  assert.throws(() => getDisasmInput(without('3', 0, 'raw2'), 0, 2), RangeError);
  assert.throws(() => getProfileJob(without('4', 0, 'job'), 0), RangeError);
  assert.throws(() => getProfileHeight(without('4', 0, 'height'), 0), RangeError);
  assert.throws(() => getCharacterDsc(without('5', 0, 'dsc'), 0), RangeError);
  assert.throws(() => getKeywordSubject(without('6', 1, 'subject'), 1), RangeError);
  assert.throws(() => getKeywordCategory(without('6', 1, 'category'), 1), RangeError);
  // Wrong types fail the same way, never surface as undefined.
  const mistyped = without('0', 0, 'name');
  mistyped.groups['0'].rows[0].name = 0;
  assert.throws(() => getItemName(mistyped, 0), RangeError);
});

test('inputs are immutable', () => {
  const json = fixedFixture();
  const catalogs = loadCatalogs(json);
  assert.ok(Object.isFrozen(catalogs));
  assert.ok(Object.isFrozen(catalogs.groups['0'].rows));
  assert.ok(Object.isFrozen(catalogs.groups['0'].rows[0]));
  assert.ok(Object.isFrozen(catalogs.rtgm.entries));
  assert.throws(() => { catalogs.groups['0'].rows[0].name = 'x'; }, TypeError);
});

test('generated catalogs.json, when present, keeps full native coverage', () => {
  const here = path.dirname(fileURLToPath(__TESTS_URL));
  const output = path.resolve(here, '..', 'public', 'assets', 'catalogs.json');
  let json;
  try {
    json = JSON.parse(fs.readFileSync(output, 'utf-8'));
  } catch {
    return; // Derived artifact not built yet; unit coverage above still holds.
  }
  const catalogs = loadCatalogs(json);
  assert.equal(getRowCount(catalogs, 0), 71);
  assert.equal(getRowCount(catalogs, 1), 18);
  assert.equal(getRowCount(catalogs, 2), 12);
  assert.equal(getRowCount(catalogs, 3), 12);
  assert.equal(getRowCount(catalogs, 4), 11);
  assert.equal(getRowCount(catalogs, 5), 25);
  assert.equal(getRowCount(catalogs, 6), 80);
  assert.equal(catalogs.rtgm.count, 34);
  assert.equal(getKeywordSubject(catalogs, 0), '의문의 초대');
  assert.equal(getKeywordSubject(catalogs, 1), '각자의 사연');
  assert.equal(getKeywordSubject(catalogs, 2), '키워드 파일');
  assert.equal(getKeywordSubject(catalogs, 79), '퀵세이브');
  assert.equal(getRow(catalogs, 6, 0).byteOffset, 0);
  assert.equal(getRow(catalogs, 6, 1).byteOffset, 169);
  assert.equal(getRow(catalogs, 6, 2).byteOffset, 331);
  assert.equal(getRow(catalogs, 6, 79).byteOffset, 12635);
  assert.equal(getUiText(catalogs, 28), '키워드 입수');
  assert.equal(getUiEntry(catalogs, 28).byteOffset, 405);
  assert.equal(getProfileName(catalogs, 0), '류태현');
  assert.equal(getItemName(catalogs, 0), '핀');
  // Native touch selection with both variants in provenance.
  assert.equal(json.sources['6'].name, 'i/RDI6_touch');
  assert.equal(json.sources['6'].alternate.name, 'i/RDI6');
  // Third disassembly slot is proven: all current rows hold the -1 sentinel.
  for (let disId = 0; disId < 12; disId++) {
    assert.equal(getDisasmInput(catalogs, disId, 2), -1);
    assert.equal(getDisasmRaw(catalogs, disId), -1);
  }
  // RDI5 profile directly indexes RDI4 (verified event/popup linkage).
  assert.equal(getCharacterProfile(catalogs, 0), 1);
  assert.equal(getProfileName(catalogs, getCharacterProfile(catalogs, 0)), '김주환');
  assert.equal(getCharacterProfile(catalogs, 15), 6);
  assert.equal(getProfileName(catalogs, getCharacterProfile(catalogs, 15)), '윤지애');
  // RDI2 extra byte preserved verbatim (row 7 holds item 52, rest -1).
  assert.equal(getCombinationRaw(catalogs, 7), 52);
  assert.equal(getCombinationResult(catalogs, 7), 56);
  // Offsets stay within bounds and consume every source byte.
  for (const groupId of [0, 1, 2, 3, 4, 5, 6]) {
    const group = catalogs.groups[String(groupId)];
    let end = 0;
    for (const row of group.rows) {
      assert.equal(row.byteOffset, end);
      end += 2 + row.size;
    }
    const sourceSize = json.sources[String(groupId)].size;
    assert.equal(end, sourceSize);
  }
});
});

// --- tests/maps.test.js ---
await __suiteDescribe("maps", async () => {
const map = {
  id: 105, path: 'mf/_FILE_M_105', imageId: 0, musicId: 0,
  imageResources: [0], spriteResources: [2],
  objects: { default: [], top: [], bottom: [] },
  doors: [{ resourceIndex: 0, x: 56, y: 45, eventId: 3 }],
  sprites: [{ resourceId: 2, x: 157, y: 107, eventId: null }],
  byteLength: 10, consumedBytes: 10,
};

test('opening map is 105 and backgrounds follow the mt pattern', () => {
  assert.equal(OPENING_MAP_ID, 105);
  assert.equal(backgroundName(map), 'mt/_IMG_M_00');
  assert.equal(backgroundName({ imageId: 35 }), 'mt/_IMG_M_35');
});

test('map audit requires exact EOF and unique ids', () => {
  const byId = loadMaps({ format: 'roomofprey-map-audit-v1', mapCount: 1, maps: [map] });
  assert.equal(byId.get(105).path, 'mf/_FILE_M_105');
  assert.throws(() => loadMaps({
    format: 'roomofprey-map-audit-v1', mapCount: 1,
    maps: [{ ...map, consumedBytes: 9 }],
  }), /unparsed/);
});

test('asset resolution keeps unproven art explicit', () => {
  const catalog = new Set(['mt/_IMG_M_00', 'os/_SPR_ANI_02', 'o/_IMG_ANI_00']);
  const resolved = resolveMapAssets(map, catalog);
  assert.equal(resolved.background, 'mt/_IMG_M_00');
  assert.equal(resolved.doors[0].artProven, false);
  assert.equal(resolved.doors[0].image, 'o/_IMG_ANI_00');
  assert.equal(resolved.sprites[0].sprite, 'os/_SPR_ANI_02');
  assert.deepEqual(resolved.warnings, []);
  const missing = resolveMapAssets(map, new Set());
  assert.ok(missing.warnings.length > 0);
});
});

// --- tests/minimap.test.js ---
await __suiteDescribe("minimap", async () => {
/**
 * Focused native minimap tests: pure model + renderer overlay.
 *
 * SEEDED-FIXTURE NOTICE: these tests build plans from the extracted
 * `public/assets/*.json` fixtures with hand-seeded visitation bytes.
 * They prove model math, exact draw vectors, and overlay paint order —
 * they are NOT legal-browser-route proof and do NOT stand in for an
 * actual clean-start playthrough (that route belongs to the app owner).
 */

const root = new URL('../', __TESTS_URL);
const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, root), 'utf8'));

const mapsById = loadMaps(readJson('public/assets/maps.json'));
const spriteDefinitions = loadSprites(readJson('public/assets/sprites.json'));
const manifest = loadManifest(readJson('public/assets/manifest.json'), { base: '/' });

const model = (mapId, minimapBytes) => buildMinimapModel({
  mapId, mapsById, minimapBytes, spriteDefinitions, manifest,
});

/** Bytes with exactly the given minimap bits set (LSB-first). */
function bytesWith(...bits) {
  const bytes = [];
  for (const bit of bits) {
    const index = bit >> 3;
    while (bytes.length <= index) bytes.push(0);
    bytes[index] |= (1 << (bit & 7)) & 0xff;
  }
  return bytes;
}

// ---- address boundaries ----

test('floor boundaries map to the exact native ranges', () => {
  assert.deepEqual(minimapAddress(0), { floor: 5, room: 0, bit: 50 });
  assert.deepEqual(minimapAddress(6), { floor: 5, room: 6, bit: 56 });
  assert.deepEqual(minimapAddress(7), { floor: 4, room: 0, bit: 40 });
  assert.deepEqual(minimapAddress(14), { floor: 4, room: 7, bit: 47 });
  assert.deepEqual(minimapAddress(15), { floor: 3, room: 0, bit: 30 });
  assert.deepEqual(minimapAddress(23), { floor: 3, room: 8, bit: 38 });
  assert.deepEqual(minimapAddress(24), { floor: 2, room: 0, bit: 20 });
  assert.deepEqual(minimapAddress(28), { floor: 2, room: 4, bit: 24 });
  assert.deepEqual(minimapAddress(29), { floor: 1, room: 0, bit: 10 });
  assert.deepEqual(minimapAddress(33), { floor: 1, room: 4, bit: 14 });
});

test('maps 34 and 105 (and negatives) are unavailable, never invented', () => {
  assert.equal(minimapAddress(34), null);
  assert.equal(minimapAddress(105), null);
  assert.equal(minimapAddress(106), null);
  assert.equal(minimapAddress(-1), null);
  assert.equal(minimapAddress(1.5), null);
  for (const mapId of [34, 105]) {
    const plan = model(mapId, bytesWith());
    assert.equal(plan.available, false);
    assert.equal(plan.floor, -1);
    assert.equal(plan.room, null);
    assert.equal(plan.bit, null);
    assert.deepEqual([...plan.visitedSequenceIds], []);
    assert.deepEqual([...plan.drawList], []);
    assert.equal(plan.currentRoomDraw, null);
    assert.equal(plan.note, null);
  }
});

test('floor sequence counts match the sprite definitions', () => {
  assert.deepEqual(FLOOR_SEQUENCE_COUNTS, { 1: 5, 2: 6, 3: 10, 4: 9, 5: 7 });
});

// ---- new-game concealment ----

test('new-game bit 50 only reveals room 0, never room 1', () => {
  const plan = model(0, bytesWith(50));
  assert.equal(plan.available, true);
  assert.deepEqual({ floor: plan.floor, room: plan.room, bit: plan.bit }, { floor: 5, room: 0, bit: 50 });
  assert.deepEqual([...plan.visitedSequenceIds], [0]);
  assert.equal(plan.drawList.length, 1);
  assert.equal(plan.drawList[0].sequence, 0);
  assert.equal(plan.drawList[0].direction, 1);
  assert.equal(plan.drawList[0].frame, 0);
  assert.deepEqual(plan.title, { floorText: '5층', roomText: '시작의 관' });
});

// ---- exact pixel vectors ----

test('map 0 room shape lands at the original pixel parts', () => {
  const plan = model(0, bytesWith(50));
  const entry = plan.drawList[0];
  assert.equal(entry.resource, 's/RCF5');
  assert.equal(entry.imageGroup, 's/RMF5');
  assert.deepEqual(entry.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })), [
    { image: 0, x: 31, y: 10 },
  ]);
  assert.deepEqual([MINIMAP_ORIGIN.x + 31, MINIMAP_ORIGIN.y + 10], [151, 210]);
  const marker = plan.currentRoomDraw.parts.find((p) => p.image === 7);
  assert.deepEqual([MINIMAP_ORIGIN.x + marker.x, MINIMAP_ORIGIN.y + marker.y], [161, 228]);
  assert.equal(plan.currentRoomDraw.direction, 2);
  assert.equal(plan.currentRoomDraw.sequence, 0);
});

test('map 1 appears only after lawful entry, marker included', () => {
  const before = model(1, bytesWith(50));
  assert.ok(!before.visitedSequenceIds.includes(1));
  assert.ok(!before.drawList.some((e) => e.sequence === 1));
  const after = model(1, bytesWith(50, 51));
  assert.deepEqual([...after.visitedSequenceIds], [0, 1]);
  const room1 = after.drawList.find((e) => e.sequence === 1);
  assert.deepEqual(room1.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })), [
    { image: 1, x: 19, y: -43 },
  ]);
  assert.deepEqual([MINIMAP_ORIGIN.x + 19, MINIMAP_ORIGIN.y - 43], [139, 157]);
  const marker = after.currentRoomDraw.parts.find((p) => p.image === 7);
  assert.deepEqual([MINIMAP_ORIGIN.x + marker.x, MINIMAP_ORIGIN.y + marker.y], [159, 171]);
  // Map 0 stays revealed alongside map 1.
  assert.ok(after.drawList.some((e) => e.sequence === 0));
});

test('note skin uses the extracted 73 parts at the minimap origin', () => {
  const plan = model(0, bytesWith(50));
  assert.equal(plan.note.resource, 's/RCNO');
  assert.equal(plan.note.imageGroup, 's/RMNO');
  assert.equal(plan.note.sequence, 1);
  assert.equal(plan.note.frame, 0);
  assert.equal(plan.note.direction, 1);
  assert.deepEqual([plan.note.x, plan.note.y], [120, 200]);
  assert.equal(plan.note.parts.length, 73);
});

// ---- connector bits and opcode-57-style reveal/hide ----

test('connector sequence bit reveals beyond the ordinary room count', () => {
  // Floor 3 holds 9 ordinary rooms (maps 15..23) but 10 sequences.
  const hidden = model(15, bytesWith(30));
  assert.ok(!hidden.visitedSequenceIds.includes(9));
  const revealed = model(15, bytesWith(30, 39));
  assert.ok(revealed.visitedSequenceIds.includes(9));
  const connector = revealed.drawList.find((e) => e.sequence === 9);
  assert.equal(connector.direction, 1);
  assert.equal(connector.frame, 0);
  // Clearing the bit hides it again (explicit opcode-57 off path).
  const cleared = model(15, bytesWith(30));
  assert.ok(!cleared.drawList.some((e) => e.sequence === 9));
});

test('visited rooms persist across floor changes', () => {
  const floor5 = model(0, bytesWith(50, 40));
  const floor4 = model(7, bytesWith(50, 40));
  assert.deepEqual([...floor5.visitedSequenceIds], [0]);
  assert.deepEqual([...floor4.visitedSequenceIds], [0]);
});

test('visited rooms draw dir 1 while the current room draws dir 2', () => {
  const plan = model(1, bytesWith(50, 51));
  assert.ok(plan.drawList.length > 0);
  for (const entry of plan.drawList) assert.equal(entry.direction, 1);
  assert.equal(plan.currentRoomDraw.direction, 2);
  assert.equal(plan.currentRoomDraw.sequence, 1);
});

// ---- purity / isolation ----

test('model never writes visitation bits and ignores inversion state', () => {
  const bytes = bytesWith(50);
  const snapshot = [...bytes];
  const plan = model(0, bytes);
  assert.deepEqual(bytes, snapshot);
  assert.ok(!('invertCount' in plan));
  assert.ok(!('mapInverted' in plan));
  assert.ok(!('background' in plan));
  assert.equal(readMinimapBit(bytes, 50), 1);
  assert.equal(readMinimapBit(bytes, 51), 0);
});

test('model inputs stay structurally untouched', () => {
  const bytes = bytesWith(50, 51);
  const before = JSON.stringify(bytes);
  model(1, bytes);
  assert.equal(JSON.stringify(bytes), before);
  assert.throws(() => buildMinimapModel({
    mapId: 0, mapsById, minimapBytes: bytesWith(50), spriteDefinitions, manifest: null,
  }), /manifest/);
});

// ---- renderer overlay (seeded, not route proof) ----

function stubContext(log) {
  return {
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push({ tag: source && source.tag, x, y }); },
    fillRect(x, y, w, h) {
      log.fills.push({ style: this.fillStyle, alpha: this.globalAlpha, rect: [x, y, w, h] });
    },
    fillText() {},
    strokeRect() {},
    fillStyle: '#000',
    globalAlpha: 1,
  };
}

function stubFont(log) {
  return {
    measureLine(text) { return { width: text.length * 7, items: [] }; },
    drawLine(ctx, text, x, y, options) { log.texts.push({ text, x, y, color: options && options.color }); },
  };
}

class StubRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
    this.log = log;
  }

  loadImage(url, format) {
    this.log.loads.push(url);
    return Promise.resolve({ tag: url, width: 10, height: 10, format });
  }
}

test('overlay paints dimmer, then note, rooms, current room, then titles', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const plan = model(1, bytesWith(50, 51));
  const status = await renderer.renderMinimapOverlay(plan);
  assert.equal(status, 'painted');
  assert.deepEqual(log.fills[0], {
    style: '#000',
    alpha: MINIMAP_DIMMER_ALPHA,
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
  });
  assert.equal(MINIMAP_DIMMER_ALPHA, 200 / 255);
  // Note (73 parts) paints before room shapes; the current-room dir-2
  // marker lands last among sprite draws.
  const noteDraws = 73;
  assert.equal(log.draws.length, noteDraws + 1 + 1 + 2);
  assert.deepEqual([log.draws[0].x, log.draws[0].y], [120 - 45, 200 - 99]);
  assert.deepEqual([log.draws[noteDraws].x, log.draws[noteDraws].y], [151, 210]);
  assert.deepEqual(log.draws.at(-1), { tag: log.draws.at(-1).tag, x: 159, y: 171 });
  // Re-baselined for the native anchored width 1+Σ (HF_GetWidth2 0x470f4):
  // these titles are anchor-2 right (x-width), so the stub-font pens land
  // 1px left of the old from-zero measure.
  assert.deepEqual(log.texts, [
    { text: '5층', x: 120 - ('5층'.length * 7 + 1), y: 124, color: '#000' },
    { text: '사무실', x: 190 - ('사무실'.length * 7 + 1), y: 124, color: '#000' },
  ]);
});

test('titles are exact: floor ends at (120,124), room at (190,124), anchor 2 right', () => {
  const plan = model(0, bytesWith(50));
  assert.deepEqual(plan.titles, [
    { slot: 0, x: 120, y: 124, anchor: 2, color: '#000', align: 'right', text: '5층' },
    { slot: 1, x: 190, y: 124, anchor: 2, color: '#000', align: 'right', text: '시작의 관' },
  ]);
});

test('overlay for unavailable maps paints nothing', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const status = await renderer.renderMinimapOverlay(model(105, bytesWith()));
  assert.equal(status, 'unavailable');
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
  assert.deepEqual(log.loads, []);
});

test('overlay never marks visited bits or touches inversion state', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const bytes = bytesWith(50);
  const before = [...bytes];
  await renderer.renderMinimapOverlay(model(0, bytes));
  assert.deepEqual(bytes, before);
  assert.equal(renderer.bgDerived.size, 0);
});

test('stale overlay aborts before touching shared context', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  let release;
  const gate = new Promise((done) => { release = done; });
  class GatedRenderer extends StubRenderer {
    loadImage(url, format) {
      this.log.loads.push(url);
      // Gate only the very first asset fetch: the first overlay stalls,
      // the second overlay resolves everything immediately and paints,
      // the first then resumes stale.
      if (this.log.loads.length === 1) return gate.then(() => ({ tag: url, width: 1, height: 1, format }));
      return Promise.resolve({ tag: url, width: 10, height: 10, format });
    }
  }
  const renderer = new GatedRenderer(log);
  renderer.setFont(stubFont(log));
  const first = model(0, bytesWith(50));
  const second = model(0, bytesWith(50));
  const pending = renderer.renderMinimapOverlay(first);
  const secondTask = renderer.renderMinimapOverlay(second);
  release();
  assert.equal(await pending, 'stale');
  assert.equal(await secondTask, 'painted');
  assert.equal(log.fills.length, 1);
});
});

// --- tests/resources.test.js ---
await __suiteDescribe("resources", async () => {
const concat = (...arrays) => Uint8Array.from(arrays.flatMap(a => [...a]));
function u32(value) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, value, true); return b; }
const record = (hash, bytes) => concat(u32(hash), u32(bytes.length), bytes);
const catalog = names => concat(u32(names.length), ...names.map(n => new TextEncoder().encode(n + '\0')));

test('binary reads respect subarray boundaries and little endian signedness', () => {
  const r = new BinaryReader(Uint8Array.of(99, 255, 0x34, 0x12, 88).subarray(1, 4));
  assert.equal(r.i8(), -1);
  assert.equal(r.u16(), 0x1234);
  assert.throws(() => r.u8(), RangeError);
  assert.throws(() => r.seek(-1), RangeError);
  assert.throws(() => r.take(0.5), RangeError);
});

test('native hash matches independently recovered real resource IDs', () => {
  assert.equal(resourceHash('c/RPT'), 0x0f19a74d);
  assert.equal(resourceHash('i/RDI0'), 5066860);
  assert.equal(resourceHash(Uint8Array.of(65, 0, 66)), 177638);
  assert.equal(resourceHash(''), 5381);
});

test('catalog links names to exact records without discarding binary payloads', () => {
  const input = concat(record(resourceHash('i/RDI0'), Uint8Array.of(1, 2, 3)), record(0xbc909d54, catalog(['i/RDI0'])));
  const out = indexNamedResources(input);
  assert.equal(out.records.length, 2);
  assert.deepEqual([...out.byName.get('i/RDI0').payload], [1, 2, 3]);
  assert.equal(out.byName.get('i/RDI0').payloadOffset, 8);
  assert.equal(out.unnamed.length, 1);
});

test('corrupt sizes, incomplete headers and duplicate hashes fail explicitly', () => {
  assert.throws(() => parseVfs(Uint8Array.of(1)), RangeError);
  assert.throws(() => parseVfs(concat(u32(1), u32(0xffffffff))), RangeError);
  assert.throws(() => parseVfs(concat(record(1, []), record(1, []))), /duplicate/);
});

test('catalog rejects invalid names, truncation, duplicate paths and trailing bytes', () => {
  assert.throws(() => parseCatalog(concat(u32(1), Uint8Array.of(65))), RangeError);
  assert.throws(() => parseCatalog(catalog(['a', 'a'])), /duplicate/);
  assert.throws(() => parseCatalog(catalog([''])), /empty/);
  assert.throws(() => parseCatalog(concat(catalog([]), Uint8Array.of(0))), /trailing/);
  assert.throws(() => indexNamedResources(record(0xbc909d54, catalog(['missing']))), /missing catalog resource/);
});
});
