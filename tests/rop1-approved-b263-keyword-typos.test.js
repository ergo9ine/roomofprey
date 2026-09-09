/** Approved ROP1-B263 (S11-V01, round 25): corrected keyword-page typos.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) — string 1 of the i/RDI6_touch row — and the
 * sole caller KeywrodDscMenu_drawText (bl at 0x4be3c) draws it verbatim.
 * The shipped rows carry six misspellings (13: 벗기가나, 27: 발견했.,
 * 52/65/67: 웬지, 73: 3층에 맡았던). The port serves the corrected words
 * for those rows only; every other character stays as shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';

const raw = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;

const CORRECTED = new Map([
  [13, ['벗기가나', '벗기거나']],
  [27, ['발견했. 손이', '발견했다. 손이']],
  [52, ['웬지', '왠지']],
  [65, ['웬지', '왠지']],
  [67, ['웬지', '왠지']],
  [73, ['3층에 맡았던', '3층에서 맡았던']],
  // Approved ROP1-B301 (S20-02): keywords 17/49 '여러가지' -> '여러 가지'.
  [17, ['여러가지', '여러 가지']],
  [49, ['여러가지', '여러 가지']],
  // Approved ROP1-B307 (S20-V03): keyword 69 '아랫쪽' -> '아래쪽'.
  [69, ['아랫쪽', '아래쪽']],
  // Approved ROP1-B388 (S12-02) and ROP1-B390 (S12-04) whole-row pins:
  // allow only these replacements over the shipped row.
  [34, ['취침전', '취침 전']],
  [51, ['어긋난데다', '어긋난 데다']],
  [31, ['다음날', '다음 날']],
  [56, ['단독행동을', '단독 행동을']],
]);
// Keywords 38, 54, 79 page headings are pinned by the B265 test instead;
// keyword 47's rename is pinned by the B294 test (tests/rop1-s19-approved-opening-text.test.js).
const HEADING_IDS = new Set([38, 54, 79, 47]);
// Keywords 45, 48, 68 room tags are pinned by the B310 test instead
// (tests/rop1-approved-b310-keyword-room-tags.test.js); keyword 69 is in CORRECTED above.
// Keywords 6, 62 spacing is pinned by the B311 test instead
// (tests/rop1-approved-b311-keyword-spacing.test.js).
const B310_IDS = new Set([45, 48, 68]);
const B311_IDS = new Set([6, 62]);
// Keywords corrected by ROP1-B319 (8, 42), ROP1-B320 (5, 43, 74, 75),
// ROP1-B321 (0, 39) and ROP1-B318 (64) are pinned by their own tests.
const S20_IDS = new Set([0, 5, 8, 39, 42, 43, 64, 74, 75]);
// Keywords corrected by ROP1-B336 (14), ROP1-B337 (9), ROP1-B338 (1, 16, 22)
// and ROP1-B339 (66) are pinned by their own tests.
const R30_IDS = new Set([1, 9, 14, 16, 22, 66]);
// Keywords corrected by ROP1-B364 (50), ROP1-B371 (21, 30, 70)
// are pinned by their own tests.
const R34_IDS = new Set([21, 30, 50, 70]);
// Keyword 23 corrected by ROP1-B396 (S09-04, round 36): '음이라고'
// -> '[음]이라고', matching the bracketed siblings keyword 18/33.
const S09_IDS = new Set([23]);
// Keywords corrected by this branch (ROP1-B388 34, 51; ROP1-B390 31, 56)
// are whole-row checked here against the shipped row with only those
// replacements applied; the other round-36 rows (8, 45, 64, 74, 75 above)
// are pinned by their own tests. Keyword 12 (ROP1-B389) and ending 6
// (ROP1-B390) are excluded by the layout rule and stay verbatim.

test('getKeywordDsc changes only approved text in corrected keyword rows', () => {
  for (const [id, [oldWord, newWord]] of CORRECTED) {
    const before = rawDsc(id);
    const after = getKeywordDsc(catalogs, id);
    assert.ok(before.includes(oldWord), `kw${id} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${id} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${id} no longer serves ${oldWord}`);
    // Keyword 69 carries three approved corrections (ROP1-B307 + ROP1-B310 + ROP1-B336),
    // keyword 27 carries ROP1-B263 plus ROP1-B322 (장대같은 -> 장대 같은) and ROP1-B338 ('방안에서' -> '방 안에서'),
    // keyword 17 carries ROP1-B301 plus ROP1-B320 ('듯 하다' -> '듯하다') and ROP1-B338 ('질나쁜' -> '질 나쁜') plus ROP1-B390 ('서류뭉치에' -> '서류 뭉치에').
    let expected = before.replaceAll(oldWord, newWord);
    if (id === 69) expected = expected.replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장');
    if (id === 27) expected = expected.replaceAll('장대같은', '장대 같은').replaceAll('방안에서', '방 안에서');
    if (id === 17) expected = expected.replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에');
    if (id === 65) expected = expected.replaceAll('화이트 보드', '화이트보드');
    assert.equal(after, expected, `kw${id} differs only by the correction`);
  }
  assert.equal(getKeywordDsc(catalogs, 65).split('왠지').length - 1, 2, 'kw65 both occurrences corrected');
});

test('keyword page (createKeywordDetail) shows corrected text', () => {
  for (const id of CORRECTED.keys()) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    const [oldWord, newWord] = CORRECTED.get(id);
    assert.ok(detail.text.includes(newWord), `kw${id} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${id} page drops ${oldWord}`);
  }
});

test('other keywords are served verbatim from the catalog', () => {
  for (let id = 0; id < 80; id++) {
    if (CORRECTED.has(id) || HEADING_IDS.has(id) || B310_IDS.has(id) || B311_IDS.has(id) || S20_IDS.has(id) || R30_IDS.has(id) || R34_IDS.has(id) || S09_IDS.has(id)) continue;
    assert.equal(getKeywordDsc(catalogs, id), rawDsc(id), `kw${id} unchanged`);
  }
});
