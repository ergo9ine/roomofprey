/**
 * Approved ROP1-B337 (S12-01, round 30): keyword page 9 and ending page 10
 * keep plain misspellings ('아래부분', '격양').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getDsc
 * 0x4a840 (CSV_getText(6,id,3,1)) and EndData_getDsc 0x4a804
 * (CSV_getText(1,id,2,2)) serve shipped i/RDI6_touch and i/RDI1 rows
 * verbatim, drawn by KeywrodDscMenu_drawText 0x4be0c at width 177. Keyword
 * 9 ships '인체의 가장 아래부분' (standard 아랫부분) and ending 10 ships
 * '격양될수록' / '격양된 감정' (standard 격앙; 격양 is a different word).
 * The '천정' parts of this round are covered by ROP1-B336. The port
 * serves '아랫부분', '격앙될수록' and '격앙된' for exactly those rows.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getKeywordDsc, getEndingDsc,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createEndingDetail } from '../src/ui/native-secondary-menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawEnd = (id) => raw.groups['1'].rows[id].dsc;

test('ROP1-B337 (S12-01): keyword 9 serves 아랫부분', () => {
  assert.ok(rawKw(9).includes('가장 아래부분을'), 'kw9 raw keeps 아래부분');
  assert.equal(getKeywordDsc(catalogs, 9),
    '}통곡의 의미;[5층 사무실]&;메모에서 발견한 [통곡]. 한의학에서 통곡은 인체의 가장 아랫부분을 뜻한다. 방바닥의 이곳저곳이나 가려진 부분을 조사해보자.',
    'kw9 serves 아랫부분');
  assert.ok(!getKeywordDsc(catalogs, 9).includes('아래부분'), 'kw9 drops 아래부분');
});

test('ROP1-B337 (S12-01): ending 10 serves 격앙될수록 and 격앙된', () => {
  assert.ok(rawEnd(10).includes('격양될수록'), 'ending 10 raw keeps 격양될수록');
  assert.ok(rawEnd(10).includes('격양된 감정'), 'ending 10 raw keeps 격양된');
  // Ending 10 also carries ROP1-B338 ('상처 입히는').
  assert.equal(getEndingDsc(catalogs, 10),
    '}오발탄&;격앙될수록 마음을 가라앉히고 냉정하게 생각해야 한다.;지켜야 할 사람을 상처 입히는 격앙된 감정의 끝.',
    'ending 10 serves 격앙 forms');
  assert.ok(!getEndingDsc(catalogs, 10).includes('격양'), 'ending 10 drops 격양');
  assert.ok(!getEndingDsc(catalogs, 10).includes('상처입히는'), 'ending 10 drops 상처입히는 (ROP1-B338)');
});

test('ROP1-B337 (S12-01): production paths - keyword page and ending page serve the corrections', () => {
  const detail = createKeywordDetail({ id: 9, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('아랫부분'), 'kw9 page serves 아랫부분');
  assert.ok(!detail.text.includes('아래부분'), 'kw9 page drops 아래부분');
  assert.equal(detail.text, getKeywordDsc(catalogs, 9), 'kw9 page text matches getKeywordDsc');
  const ending = createEndingDetail({ id: 10, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending.text.includes('격앙될수록'), 'ending 10 page serves 격앙될수록');
  assert.ok(ending.text.includes('격앙된 감정의 끝'), 'ending 10 page serves 격앙된 감정의 끝');
  assert.ok(ending.text.includes('상처 입히는'), 'ending 10 page serves 상처 입히는 (ROP1-B338)');
  assert.ok(!ending.text.includes('격양'), 'ending 10 page drops 격양');
  assert.equal(ending.text, getEndingDsc(catalogs, 10), 'ending 10 page text matches getEndingDsc');
});

test('ROP1-B337 (S12-01): the fixes keep every page shape at width 177', () => {
  const shape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const [label, rawText, served] of [
    ['kw9', rawKw(9), getKeywordDsc(catalogs, 9)],
    ['end10', rawEnd(10), getEndingDsc(catalogs, 10)],
  ]) {
    const before = shape(rawText);
    const after = shape(served);
    assert.equal(after.pages, before.pages, `${label} page count unchanged at width 177`);
    assert.deepEqual(after.lines, before.lines, `${label} lines per page unchanged`);
  }
});

test('ROP1-B337 (S12-01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 9, rawKw(9), getKeywordDsc(catalogs, 9), 'ROP1-B337'],
    ['i/RDI1', 10, rawEnd(10), getEndingDsc(catalogs, 10), 'ROP1-B337 + ROP1-B338'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
});

test('ROP1-B337 (S12-01): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawEnd(0), 'ending 0 stays as shipped');
  assert.equal(getKeywordDsc(catalogs, 42).includes('천장에 깔려'), true,
    'kw42 keeps the ROP1-B336 천장 correction');
});

test('ROP1-B337 (S12-01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B337 \(S12-01\):/);
});
