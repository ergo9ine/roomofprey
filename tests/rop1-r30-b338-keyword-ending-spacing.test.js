/**
 * Approved ROP1-B338 (S12-02, round 30): keyword names/pages and two ending
 * pages join words that standard spacing separates ('알고있다는', '방안',
 * '질나쁜', '불꺼진', '안된다', '상처입히는').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getSubject
 * 0x4a854 (CSV_getText(6,id,3,0)) and KeywordData_getDsc 0x4a840 /
 * EndData_getDsc 0x4a804 serve shipped i/RDI6_touch and i/RDI1 rows
 * verbatim, drawn by KeywordMenu_drawBg 0x4ccc8, KeywrodDscMenu_drawText
 * 0x4be0c and EventMgr_drawEvtPopup 0x36468. Keyword 1 '알고있다는'
 * (보조용언 -고 있다 is always spaced), 16 '방안으로', 27 '방안에서'
 * (방 안), 17 '질나쁜', 22 '불꺼진', ending 7 '안된다' (prohibitive 안
 * 된다) and ending 10 '상처입히는' stay joined. '낙서 뒤 단어' (kw 14)
 * and '벽의 긁힌 자국' (kw 69) are covered by ROP1-B336; '품안의
 * 쪽지1/2/3' stays (dictionary compound). The port serves the standard
 * spacing for exactly those rows and routes the keyword list lower box
 * through getKeywordSubject so list/popup/heading stay equal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getKeywordSubject, getKeywordDsc, getEndingDsc,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createEndingDetail, buildKeywordEnabledIds, createKeywordMenu } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan } from '../src/render/native-secondary-menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawEnd = (id) => raw.groups['1'].rows[id].dsc;

test('ROP1-B338 (S12-02): keyword pages serve the standard spacing', () => {
  const cases = [
    [1, '알고있다는', '알고 있다는'],
    [16, '방안으로', '방 안으로'],
    [27, '방안에서', '방 안에서'],
    [17, '질나쁜', '질 나쁜'],
    [22, '불꺼진', '불 꺼진'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.ok(rawKw(id).includes(shipped), `kw${id} raw keeps ${shipped}`);
    assert.ok(getKeywordDsc(catalogs, id).includes(standard), `kw${id} serves ${standard}`);
    assert.ok(!getKeywordDsc(catalogs, id).includes(shipped), `kw${id} drops ${shipped}`);
  }
  assert.ok(getKeywordDsc(catalogs, 1).includes('알고 있다는 협박장'), 'kw1 serves 알고 있다는 협박장');
  assert.ok(getKeywordDsc(catalogs, 16).includes('방 안으로 끌려들어간'), 'kw16 serves 방 안으로');
  assert.ok(getKeywordDsc(catalogs, 27).includes('방 안에서 찾아볼 수'), 'kw27 serves 방 안에서');
});

test('ROP1-B338 (S12-02): ending pages serve the standard spacing', () => {
  assert.ok(rawEnd(7).includes('안된다'), 'ending 7 raw keeps 안된다');
  assert.ok(getEndingDsc(catalogs, 7).includes('안 된다'), 'ending 7 serves 안 된다');
  assert.ok(!getEndingDsc(catalogs, 7).includes('안된다'), 'ending 7 drops 안된다');
  assert.ok(rawEnd(10).includes('상처입히는'), 'ending 10 raw keeps 상처입히는');
  assert.ok(getEndingDsc(catalogs, 10).includes('상처 입히는'), 'ending 10 serves 상처 입히는');
  assert.ok(!getEndingDsc(catalogs, 10).includes('상처입히는'), 'ending 10 drops 상처입히는');
});

test('ROP1-B338 (S12-02): production paths - keyword and ending pages serve the corrections', () => {
  for (const [id, standard] of [[1, '알고 있다는'], [16, '방 안으로'], [27, '방 안에서'], [17, '질 나쁜'], [22, '불 꺼진']]) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(standard), `kw${id} page serves ${standard}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, id), `kw${id} page text matches getKeywordDsc`);
  }
  const end7 = createEndingDetail({ id: 7, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(end7.text.includes('안 된다'), 'ending 7 page serves 안 된다');
  assert.ok(!end7.text.includes('안된다'), 'ending 7 page drops 안된다');
  const end10 = createEndingDetail({ id: 10, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(end10.text.includes('상처 입히는'), 'ending 10 page serves 상처 입히는');
  assert.equal(end10.text, getEndingDsc(catalogs, 10), 'ending 10 page text matches getEndingDsc');
});

function menuFor({ states, category = 0, selectId }) {
  const keywordStates = new Array(81).fill(0);
  for (const [id, value] of Object.entries(states)) keywordStates[Number(id)] = value;
  const enabledIds = buildKeywordEnabledIds(keywordStates, category, catalogs);
  const selectedIndex = enabledIds.indexOf(selectId);
  assert.ok(selectedIndex >= 0, `keyword ${selectId} is listed`);
  const state = createKeywordMenu({ keywordStates, catalogs, category, focus: 'grid', selectedIndex });
  return { keywordStates, state };
}

function lowerBox(plan) {
  const ops = plan.ops.filter((op) => op.op === 'text' && op.x === 11 && op.y === 332);
  assert.equal(ops.length, 1, 'exactly one lower-box text');
  return ops[0];
}

test('ROP1-B338 (S12-02): the keyword list lower box routes Pack 1 through getKeywordSubject', () => {
  // Keyword 42: the list previously read the raw subject directly (category 1).
  const { keywordStates, state } = menuFor({ states: { 42: 2 }, category: 1, selectId: 42 });
  assert.equal(raw.groups['6'].rows[42].subject, '두사람의 죽음', 'kw42 raw subject keeps 두사람');
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.equal(lowerBox(keywordMenuPlan(state, { packId: 1, keywordStates, catalogs })).text,
    '두 사람의 죽음', 'pack 1 list shows the corrected subject');
  assert.equal(lowerBox(keywordMenuPlan(state, { packId: 1, keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 42), 'pack 1 list matches getKeywordSubject');
  // Keyword 14 (category 0) and 69 (category 1), corrected by ROP1-B336, ride the same route.
  const m14 = menuFor({ states: { 14: 2 }, category: 0, selectId: 14 });
  assert.equal(lowerBox(keywordMenuPlan(m14.state, { packId: 1, keywordStates: m14.keywordStates, catalogs })).text,
    '낙서 뒤 단어', 'pack 1 list shows 낙서 뒤 단어');
  const m69 = menuFor({ states: { 69: 2 }, category: 1, selectId: 69 });
  assert.equal(lowerBox(keywordMenuPlan(m69.state, { packId: 1, keywordStates: m69.keywordStates, catalogs })).text,
    '벽의 긁힌 자국', 'pack 1 list shows 벽의 긁힌 자국');
});

test('ROP1-B338 (S12-02): packs 2-6 keep the shipped subject in the lower box', () => {
  const { keywordStates, state } = menuFor({ states: { 42: 2 }, category: 1, selectId: 42 });
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(lowerBox(keywordMenuPlan(state, { packId, keywordStates, catalogs })).text,
      raw.groups['6'].rows[42].subject, `pack ${packId} keeps the shipped subject`);
  }
});

test('ROP1-B338 (S12-02): the fixes keep every page shape at width 177', () => {
  const shape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const [label, rawText, served] of [
    ['kw1', rawKw(1), getKeywordDsc(catalogs, 1)],
    ['kw16', rawKw(16), getKeywordDsc(catalogs, 16)],
    ['kw27', rawKw(27), getKeywordDsc(catalogs, 27)],
    ['kw17', rawKw(17), getKeywordDsc(catalogs, 17)],
    ['kw22', rawKw(22), getKeywordDsc(catalogs, 22)],
    ['end7', rawEnd(7), getEndingDsc(catalogs, 7)],
    ['end10', rawEnd(10), getEndingDsc(catalogs, 10)],
  ]) {
    const before = shape(rawText);
    const after = shape(served);
    assert.equal(after.pages, before.pages, `${label} page count unchanged at width 177`);
    assert.deepEqual(after.lines, before.lines, `${label} lines per page unchanged`);
  }
});

test('ROP1-B338 (S12-02): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 1, rawKw(1), getKeywordDsc(catalogs, 1), 'ROP1-B338'],
    ['i/RDI6_touch', 16, rawKw(16), getKeywordDsc(catalogs, 16), 'ROP1-B338'],
    ['i/RDI6_touch', 22, rawKw(22), getKeywordDsc(catalogs, 22), 'ROP1-B338'],
    ['i/RDI6_touch', 17, rawKw(17), getKeywordDsc(catalogs, 17), 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390'],
    ['i/RDI6_touch', 27, rawKw(27), getKeywordDsc(catalogs, 27), 'ROP1-B263 + ROP1-B322 + ROP1-B338'],
    ['i/RDI1', 7, rawEnd(7), getEndingDsc(catalogs, 7), 'ROP1-B338 + ROP1-B339'],
    ['i/RDI1', 10, rawEnd(10), getEndingDsc(catalogs, 10), 'ROP1-B337 + ROP1-B338'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
  // Ending 7 also carries the ROP1-B339 outline correction.
  const end7 = overrides['i/RDI1']?.[7];
  assert.equal(end7.outlineVfs, '신뢰가 없는 팀웍', 'i/RDI1#7 outlineVfs must equal the raw outline');
  assert.equal(end7.outlinePort, '신뢰가 없는 팀워크', 'i/RDI1#7 outlinePort must equal the served correction');
});

test('ROP1-B338 (S12-02): 품안의 쪽지1/2/3 stays (dictionary compound)', () => {
  for (const id of [18, 33]) {
    assert.equal(getKeywordDsc(catalogs, id), rawKw(id), `kw${id} stays as shipped`);
  }
  // Keyword 23 keeps its '품안의' compound but also carries ROP1-B396
  // (S09-04, round 36): '음이라고' -> '[음]이라고'.
  assert.equal(getKeywordDsc(catalogs, 23), rawKw(23).replaceAll('음이라고', '[음]이라고'),
    'kw23 differs only by the ROP1-B396 bracketing');
  assert.ok(getKeywordDsc(catalogs, 23).includes('품안의'), 'kw23 keeps the 품안의 compound');
});

test('ROP1-B338 (S12-02): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawEnd(0), 'ending 0 stays as shipped');
});

test('ROP1-B338 (S12-02): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const renderSrc = fs.readFileSync(path.join(ROOT, 'src/render/native-secondary-menu.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B338 \(S12-02\):/);
  assert.match(renderSrc, /\/\/ Approved ROP1-B338 \(S12-02\):/);
});
