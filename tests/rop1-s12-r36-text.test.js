/** Approved ROP1-B388..B391 (S12 round 36): keyword/ending/dialogue spacing corrections.
 *
 * Native rule: KeywordData_getDsc 0x4a840 delegates to CSV_getText 0x4a7a4
 * (mov r1,r0 / mov r2,#3 / mov r0,#6 / mov r3,#1 / b 0x4a7a4) and
 * KeywrodDscMenu_drawText 0x4be0c draws the shipped i/RDI6_touch row
 * verbatim at x=29 width=177. The port serves standard-spacing
 * replacements in getKeywordDsc for Pack 1 (Approved markers in
 * src/resources/catalogs.js), keeping the drawn pages/lines.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordDsc, getEndingDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail, DETAIL_BODY } from '../src/ui/native-secondary-menu.js';
import { createBitmapFont } from '../src/render/font.js';
import { servedDialogueText, layoutText } from '../src/render/text.js';
import { keywordDetailPlan } from '../src/render/native-secondary-menu.js';
import { ENDING_DETAIL } from '../src/render/native-title-menu.js';

const assets = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
const rawCatalogs = assets('catalogs');
const catalogs = loadCatalogs(rawCatalogs);
const rawDsc = (id) => rawCatalogs.groups['6'].rows[id].dsc;
const bitmapFont = createBitmapFont(assets('font'));
const manifest = assets('manifest');
const rpt1Widths = manifest.records.find((r) => r.name === 'c/RPT1').imageIds.slice(0, 9)
  .map((id) => manifest.images.find((im) => im.id === id).width);

function detailText(id) {
  const detail = createKeywordDetail({ id, keywordState: 2, catalogs, revision: 1 });
  assert.equal(detail.missing, false);
  return detail.text;
}

// Whole-row expected text for each round-36 corrected keyword: the shipped
// row with only that row's approved replacements applied.
const WHOLE_EXPECTED = new Map([
  [8, (raw) => raw.replaceAll('진행중인', '진행 중인').replaceAll('단 한번이라도', '단 한 번이라도')],
  [17, (raw) => raw.replaceAll('여러가지', '여러 가지').replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에')],
  [31, (raw) => raw.replaceAll('다음날', '다음 날')],
  [34, (raw) => raw.replaceAll('취침전', '취침 전')],
  [45, (raw) => raw.replaceAll('[2층 샤워장]', '[2층 샤워실]').replaceAll('2층 샤워장을', '2층 샤워실을').replaceAll('빠져 나갈', '빠져나갈')],
  [51, (raw) => raw.replaceAll('어긋난데다', '어긋난 데다')],
  [56, (raw) => raw.replaceAll('단독행동을', '단독 행동을')],
  [64, (raw) => raw.replaceAll('알콜중독', '알코올중독').replaceAll('그만 두었을', '그만두었을').replaceAll('오래 전에', '오래전에')],
  [65, (raw) => raw.replaceAll('웬지', '왠지').replaceAll('화이트 보드', '화이트보드')],
  [74, (raw) => raw.replaceAll('듯 하다', '듯하다').replaceAll('복도쪽으로', '복도 쪽으로')],
  [75, (raw) => raw.replaceAll('어둠속', '어둠 속').replaceAll('] 라고', ']라고').replaceAll('듯 한데', '듯한데')],
]);

function wholeExpected(id) {
  const fn = WHOLE_EXPECTED.get(id);
  assert.ok(fn, `kw${id} has a whole-row expectation`);
  return fn(rawDsc(id));
}

test('ROP1-B388 (S12-02): bound-noun/quotation spacing is corrected', () => {
  for (const id of [8, 34, 51, 74, 75]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
    assert.equal(getKeywordDsc(catalogs, id), wholeExpected(id), `kw${id} getter whole row`);
  }
  // Layout rule: '다섯 번째' is excluded (width-177 wrap would add a line
  // starting with '.'; 7 lines -> 8), so the shipped form stays; the
  // whole-row pin above already locks that in.
  assert.ok(detailText(34).includes('다섯번째 침상'), 'kw34 keeps 다섯번째');
  assert.ok(!detailText(34).includes('다섯 번째'), 'kw34 no 다섯 번째');
  for (const [id, slip] of [[8, '단 한번이라도'], [34, '취침전'], [51, '어긋난데다'], [74, '복도쪽으로'], [75, '] 라고']]) {
    assert.ok(!detailText(id).includes(slip), `keyword ${id} still serves ${slip}`);
  }
});

test('ROP1-B389 (S12-03): split single-word forms are joined', () => {
  for (const id of [45, 64, 65]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
  }
  // Layout rule: K12 '힘센' is excluded (width-177 wrap would leave '.' alone
  // on the last line), so the shipped form stays and the whole row is verbatim.
  assert.equal(detailText(12), rawDsc(12), 'kw12 stays verbatim');
  for (const [id, slip] of [[45, '빠져 나갈'], [64, '그만 두었을'], [65, '화이트 보드']]) {
    assert.ok(!detailText(id).includes(slip), `keyword ${id} still serves ${slip}`);
  }
});

test('ROP1-B390 (S12-04): joined separate words are spaced', () => {
  for (const id of [17, 31, 56]) {
    assert.equal(detailText(id), wholeExpected(id), `kw${id} whole row`);
  }
  // Layout rule: E6 is excluded (width-177 wrap would grow 3 lines -> 4),
  // so the shipped form stays.
  assert.equal(getEndingDsc(catalogs, 6), rawCatalogs.groups['1'].rows[6].dsc, 'e6 stays verbatim');
});

test('ROP1-B391 (S12-V01): map 26 text 80 and keyword 64 serve 오래전에', () => {
  const src = '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&';
  const served = servedDialogueText(src, { packId: 1, mapId: 26, textId: 80 });
  assert.equal(served, '}화분 안의 작은 나무는 오래전에 말라 죽은 듯했다.&');
  assert.equal(detailText(64), wholeExpected(64), 'kw64 whole row');
});

test('layout rule: every corrected page keeps its line count and avoids punctuation-leading lines', () => {
  // Live geometry: DETAIL_BODY.w (177) from keywordDetailPlan, laid out
  // with the pack-1 secondary painter's 32-line cap and real icon widths
  // (secondaryCanvasAdapter: maxLines 32, iconDrawWidths from c/RPT1).
  const kwDetail = createKeywordDetail({ id: 8, keywordState: 2, catalogs, revision: 1 });
  const kwPlan = keywordDetailPlan(kwDetail);
  const textOp = kwPlan.ops.find((op) => op.op === 'text');
  assert.equal(textOp.width, DETAIL_BODY.w, 'keyword detail width is DETAIL_BODY.w');
  const width = textOp.width;
  for (const id of [8, 17, 31, 34, 45, 51, 56, 64, 65, 74, 75]) {
    const raw = rawDsc(id);
    const served = wholeExpected(id);
    const before = layoutText(raw, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages;
    const after = layoutText(served, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages;
    assert.equal(before.length, 1, `keyword ${id} raw fits one page at 32-line cap`);
    assert.equal(after.length, 1, `keyword ${id} served fits one page at 32-line cap`);
    assert.equal(after.length, before.length, `keyword ${id} page count changed`);
    assert.equal(
      after.map((p) => p.lines.length).join(','),
      before.map((p) => p.lines.length).join(','),
      `keyword ${id} line count changed`,
    );
    for (const page of after) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char), `keyword ${id} has punctuation-leading line`);
        }
      }
    }
  }
  const src = '}화분 안의 작은 나무는 오래 전에 말라 죽은 듯 했다.&';
  const before = layoutText(src, { font: bitmapFont, width: 218, maxLines: 99, iconAdvance: rpt1Widths }).pages;
  const after = layoutText('}화분 안의 작은 나무는 오래전에 말라 죽은 듯했다.&', { font: bitmapFont, width: 218, maxLines: 99, iconAdvance: rpt1Widths }).pages;
  assert.equal(after.length, before.length);
  assert.equal(after.map((p) => p.lines.length).join(','), before.map((p) => p.lines.length).join(','));
  // Counterfactuals behind the layout exclusions: each would add a line
  // or leave a lone period, so it stays as shipped.
  {
    const served34 = wholeExpected(34);
    const candidate = served34.replace('다섯번째', '다섯 번째');
    const lines = (t) => layoutText(t, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const baseLines = lines(served34);
    const candLines = lines(candidate);
    assert.equal(candLines.length, baseLines.length + 1, 'K34 다섯 번째 adds a line');
    assert.equal(candLines.at(-1), '.', 'K34 다섯 번째 leaves a lone period');
  }
  {
    const served12 = detailText(12);
    const candidate = served12.replace('힘 센', '힘센');
    const lines = (t) => layoutText(t, { font: bitmapFont, width, maxLines: 32, iconDrawWidths: rpt1Widths }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const candLines = lines(candidate);
    assert.equal(candLines.at(-1), '.', 'K12 힘센 leaves a lone period');
  }
  {
    // E6 is drawn by the title ending-detail plan (endingDetailPlan:
    // width 177, maxLines 32, no icon widths — paintWrappedText).
    const e6 = getEndingDsc(catalogs, 6);
    const e6Width = ENDING_DETAIL.body.width;
    assert.equal(e6Width, 177, 'ending-detail body width is 177');
    const lines = (t) => layoutText(t, { font: bitmapFont, width: e6Width, maxLines: 32 }).pages.flatMap((p) => p.lines).map((l) => l.items.map((it) => it.char ?? `<${it.iconIndex}>`).join(''));
    const pagesOf = (t) => layoutText(t, { font: bitmapFont, width: e6Width, maxLines: 32 }).pages;
    assert.equal(pagesOf(e6).length, 1, 'e6 fits one page at title 32-line cap');
    const base = lines(e6).length;
    assert.equal(base, 3, 'e6 stays at 3 lines');
    for (const cand of [e6.replace('이세상에', '이 세상에'), e6.replace('하나있지', '하나 있지')]) {
      assert.equal(pagesOf(cand).length, 1, 'e6 candidate still one page');
      assert.equal(lines(cand).length, 4, 'e6 candidate grows to 4 lines');
    }
  }
});
