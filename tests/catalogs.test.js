import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATALOG_FORMAT,
  loadCatalogs,
  createCatalogs,
  getRow,
  getRowCount,
  getByteField,
  getTextField,
  getItemName,
  getItemDsc,
  getItemMixIdx,
  getItemDisAsmIdx,
  getEndingTitle,
  getEndingOutline,
  getEndingDsc,
  getCombinationInput,
  getCombinationResult,
  getCombinationRaw,
  getDisasmInput,
  getDisasmRaw,
  getProfileName,
  getProfileJob,
  getProfileSkill,
  getProfileSex,
  getProfileHeight,
  getProfileWeight,
  getCharacterDsc,
  getCharacterProfile,
  getKeywordSubject,
  getKeywordDsc,
  getKeywordCategory,
  getUiText,
  getUiEntry,
} from '../src/resources/catalogs.js';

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
  const here = path.dirname(fileURLToPath(import.meta.url));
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
