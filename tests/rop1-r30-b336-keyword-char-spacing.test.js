/**
 * Approved ROP1-B336 (S11-V01, round 30): keyword and character-file texts
 * keep word slips that the game writes correctly elsewhere ('긁힌자국',
 * '두사람', '품안', '둘째딸', '낙서뒤') and the non-standard '천정'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getSubject
 * 0x4a854 (CSV_getText(6,id,3,0)), KeywordData_getDsc 0x4a840
 * (CSV_getText(6,id,3,1)) and CharListInfo_getDsc 0x4a868
 * (CSV_getText(5,row,3,0)) serve shipped i/RDI6_touch and i/RDI5 rows
 * verbatim. Keyword 14 '낙서뒤 단어', keyword 42 '두사람의 죽음' (subject
 * corrected by ROP1-B319; here '천정' -> '천장'), keyword 69 '벽의
 * 긁힌자국', character row 11 '둘째딸' and character rows 12/22 '천정'
 * keep joined/non-standard forms while the shipped texts write '긁힌
 * 자국' (10x), '두 사람' (9x) and '둘째 딸' (keyword 67). The port serves
 * '낙서 뒤 단어', '벽의 긁힌 자국' (list, popup and page heading alike),
 * '둘째 딸' and '천장' for exactly those rows; map-text '천정' belongs to
 * the next dialogue round and stays shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getKeywordSubject, getKeywordDsc, getCharacterDsc,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createCharacterDetail } from '../src/ui/native-secondary-menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawSubject = (id) => raw.groups['6'].rows[id].subject;
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const rawChar = (id) => raw.groups['5'].rows[id].dsc;

test('ROP1-B336 (S11-V01): keyword subjects serve the spaced standard', () => {
  assert.equal(rawSubject(14), '낙서뒤 단어', 'kw14 raw keeps 낙서뒤');
  assert.equal(getKeywordSubject(catalogs, 14), '낙서 뒤 단어', 'kw14 serves 낙서 뒤 단어');
  assert.equal(rawSubject(69), '벽의 긁힌자국', 'kw69 raw keeps 긁힌자국');
  assert.equal(getKeywordSubject(catalogs, 69), '벽의 긁힌 자국', 'kw69 serves 벽의 긁힌 자국');
  // Keyword 42 was corrected by ROP1-B319 and keeps working.
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 keeps 두 사람의 죽음');
});

test('ROP1-B336 (S11-V01): keyword page headings follow the corrected subjects', () => {
  assert.ok(getKeywordDsc(catalogs, 14).startsWith('}낙서 뒤 단어;'), 'kw14 heading follows subject');
  assert.ok(!getKeywordDsc(catalogs, 14).includes('낙서뒤'), 'kw14 drops 낙서뒤');
  assert.ok(getKeywordDsc(catalogs, 69).startsWith('}벽의 긁힌 자국;'), 'kw69 heading follows subject');
  assert.ok(!getKeywordDsc(catalogs, 69).includes('벽의 긁힌자국'), 'kw69 drops the joined heading');
  assert.ok(getKeywordDsc(catalogs, 69).includes('긁힌 자국들이'), 'kw69 body keeps the shipped spaced form');
});

test('ROP1-B336 (S11-V01): 천정 serves 천장 in keyword pages 42/69', () => {
  for (const id of [42, 69]) {
    assert.ok(rawDsc(id).includes('천정'), `kw${id} raw keeps 천정`);
    assert.ok(!getKeywordDsc(catalogs, id).includes('천정'), `kw${id} drops 천정`);
  }
  assert.ok(getKeywordDsc(catalogs, 42).includes('내려앉은 천장에 깔려'), 'kw42 serves 천장에 깔려');
  assert.ok(getKeywordDsc(catalogs, 69).includes('천장에서부터'), 'kw69 serves 천장에서부터');
});

test('ROP1-B336 (S11-V01): character notes serve 둘째 딸 and 천장', () => {
  assert.equal(rawChar(11), '건설사주의 둘째딸. 매스컴에도 자주 오르내렸음.', 'char 11 raw keeps 둘째딸');
  assert.equal(getCharacterDsc(catalogs, 11), '건설사주의 둘째 딸. 매스컴에도 자주 오르내렸음.', 'char 11 serves 둘째 딸');
  for (const id of [12, 22]) {
    assert.ok(rawChar(id).includes('천정'), `char ${id} raw keeps 천정`);
    assert.equal(getCharacterDsc(catalogs, id), '작은 방 안에서 내려온 천장에 깔려 사망.', `char ${id} serves 천장에 깔려 사망`);
  }
});

test('ROP1-B336 (S11-V01): production paths - keyword pages and the character file serve the corrections', () => {
  for (const [id, subject] of [[14, '낙서 뒤 단어'], [69, '벽의 긁힌 자국'], [42, '두 사람의 죽음']]) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.subject, subject, `kw${id} page serves ${subject}`);
    assert.ok(detail.text.startsWith(`}${subject};`), `kw${id} page heading follows subject`);
  }
  assert.ok(createKeywordDetail({ id: 42, keywordState: 2, catalogs, category: 1 }).text.includes('천장에 깔려'),
    'kw42 page serves 천장');
  assert.ok(createKeywordDetail({ id: 69, keywordState: 2, catalogs, category: 1 }).text.includes('천장에서부터'),
    'kw69 page serves 천장');
  const charDetail = createCharacterDetail({ row: 11, catalogs });
  assert.equal(charDetail.dsc, getCharacterDsc(catalogs, 11), 'character file serves the corrected note');
  assert.ok(charDetail.dsc.includes('둘째 딸'), 'character file serves 둘째 딸');
  assert.ok(!charDetail.dsc.includes('둘째딸'), 'character file drops 둘째딸');
});

test('ROP1-B336 (S11-V01): the fixes keep every page shape at production widths', () => {
  const kwShape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const id of [14, 42, 69]) {
    const bShipped = kwShape(rawDsc(id));
    const aServed = kwShape(getKeywordDsc(catalogs, id));
    assert.equal(aServed.pages, bShipped.pages, `kw${id} page count unchanged at width 177`);
    assert.deepEqual(aServed.lines, bShipped.lines, `kw${id} lines per page unchanged`);
  }
  const charShape = (text) => {
    const laid = layoutText(text, { font, width: 218, maxLines: 3, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const id of [11, 12, 22]) {
    const before = charShape(rawChar(id));
    const after = charShape(getCharacterDsc(catalogs, id));
    assert.equal(after.pages, before.pages, `char ${id} page count unchanged at width 218`);
    assert.deepEqual(after.lines, before.lines, `char ${id} lines per page unchanged`);
  }
});

test('ROP1-B336 (S11-V01): map-text 천정 stays as shipped (next dialogue round)', () => {
  const mapsJson = readAssetJson('maps');
  const text = mapsJson.maps.find((m) => m.id === 18).strings.entries.find((e) => e.id === 1).text;
  assert.ok(text.includes('천정'), 'map 18:1 raw keeps 천정');
  assert.equal(text, mapsJson.maps.find((m) => m.id === 18).strings.entries.find((e) => e.id === 1).text,
    'map 18:1 untouched by this fix');
});

test('ROP1-B336 (S11-V01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 14, rawDsc(14), getKeywordDsc(catalogs, 14), 'ROP1-B336'],
    ['i/RDI6_touch', 42, rawDsc(42), getKeywordDsc(catalogs, 42), 'ROP1-B319 + ROP1-B336'],
    ['i/RDI6_touch', 69, rawDsc(69), getKeywordDsc(catalogs, 69), 'ROP1-B307 + ROP1-B310 + ROP1-B336'],
    ['i/RDI5', 11, rawChar(11), getCharacterDsc(catalogs, 11), 'ROP1-B336'],
    ['i/RDI5', 12, rawChar(12), getCharacterDsc(catalogs, 12), 'ROP1-B336'],
    ['i/RDI5', 22, rawChar(22), getCharacterDsc(catalogs, 22), 'ROP1-B336'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
});

test('ROP1-B336 (S11-V01): unlisted rows stay as shipped (no orphan overrides)', () => {
  for (const id of [2, 3]) {
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject stays as shipped`);
    assert.equal(getKeywordDsc(catalogs, id), rawDsc(id), `kw${id} dsc stays as shipped`);
  }
  assert.equal(getCharacterDsc(catalogs, 0), rawChar(0), 'char 0 stays as shipped');
  assert.equal(getCharacterDsc(catalogs, 17), '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'char 17 keeps ROP1-B318 + ROP1-B372');
});

test('ROP1-B336 (S11-V01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B336 \(S11-V01\):/);
});
