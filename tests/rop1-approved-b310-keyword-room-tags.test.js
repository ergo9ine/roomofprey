/** Approved ROP1-B310 (S12-01, round 26): keyword room tags show the room's own name.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) and KeywrodDscMenu_drawText 0x4be0c (KeywordData_getDsc
 * at 0x4be3c, ItemData_DrawText3 at 29,29 width 177) draws the i/RDI6_touch row
 * verbatim, including its ';[floor room]&;' line. Map_drawMapTitle 0x4f65c draws
 * the room's own floor/name slots (+0xc/+0x10); shipped maps are 27 '2층' /
 * '샤워실', 0 '5층' / '시작의 관', 18/23 '3층' / '회전하는방'. Rows 45, 48, 68,
 * 69 carry mismatched tags ('[2층 샤워장]', '[5층 시작의관]', '[3층 작은방]').
 * The port serves the room's own name for those rows only (keyword 69 keeps
 * ROP1-B307 '아래쪽' as well); public/assets/catalogs.json stays verbatim.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const mapHeader = (id) => {
  const m = mapsJson.maps.find((e) => e.id === id);
  return `${m.floor} ${m.name}`;
};

/** [keyword row, shipped tag, corrected tag] for B310. */
const B310 = [
  [45, '[2층 샤워장]', '[2층 샤워실]'],
  [48, '[5층 시작의관]', '[5층 시작의 관]'],
  [68, '[3층 작은방]', '[3층 회전하는방]'],
  [69, '[3층 작은방]', '[3층 회전하는방]'],
];
const B310_ROOM = new Map([[45, 27], [48, 0], [68, 18], [69, 23]]);

test('ROP1-B310 (S12-01): keyword room tags serve the room\'s own header', () => {
  // Shipped headers are the ground truth (Map_drawMapTitle slots).
  assert.equal(mapHeader(27), '2층 샤워실');
  assert.equal(mapHeader(0), '5층 시작의 관');
  assert.equal(mapHeader(18), '3층 회전하는방');
  assert.equal(mapHeader(23), '3층 회전하는방');
  for (const [row, oldTag, newTag] of B310) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldTag), `kw${row} raw keeps ${oldTag}`);
    assert.ok(after.includes(newTag), `kw${row} serves ${newTag}`);
    assert.ok(!after.includes(oldTag), `kw${row} drops ${oldTag}`);
    assert.ok(after.includes(`[${mapHeader(B310_ROOM.get(row))}]`),
      `kw${row} tag matches its room header`);
    // Keyword 48 also carries ROP1-B320 ('듯 하다' -> '듯하다').
    // Keyword 69 also carries ROP1-B336 ('벽의 긁힌 자국' heading, '천장').
    // Keyword 45 also carries ROP1-B389 ('빠져 나갈' -> '빠져나갈').
    const expected = row === 45
      ? before.replaceAll('[2층 샤워장]', '[2층 샤워실]').replaceAll('2층 샤워장을', '2층 샤워실을').replaceAll('빠져 나갈', '빠져나갈')
      : row === 48
        ? before.replaceAll('[5층 시작의관]', '[5층 시작의 관]').replaceAll('듯 하다', '듯하다')
        : row === 68
          ? before.replaceAll('[3층 작은방]', '[3층 회전하는방]')
          : before.replaceAll('아랫쪽', '아래쪽').replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장');
    assert.equal(after, expected, `kw${row} differs only by the correction`);
  }
  // Keyword 45 also fixes the sentence particle (장을 -> 실을) and,
  // under ROP1-B389, '빠져 나갈' -> '빠져나갈'.
  assert.ok(getKeywordDsc(catalogs, 45).includes('2층 샤워실을 빠져나갈 열쇠를 찾아보자'));
  // Keyword 69 keeps its ROP1-B307 '아래쪽' correction alongside the tag fix.
  assert.ok(getKeywordDsc(catalogs, 69).includes('종아리 아래쪽 정도의 높이까지'));
  assert.ok(!getKeywordDsc(catalogs, 69).includes('아랫쪽'));
});

test('ROP1-B310 (S12-01): production path - keyword pages serve the corrected tags', () => {
  for (const [row, oldTag, newTag] of B310) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newTag), `kw${row} page serves ${newTag}`);
    assert.ok(!detail.text.includes(oldTag), `kw${row} page drops ${oldTag}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, row), `kw${row} page text matches getKeywordDsc`);
  }
});

test('ROP1-B310 (S12-01): room-tag fixes keep every page count at width 177', () => {
  for (const [row] of B310) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    const fit = (rawText) => layoutText(rawText, { font, width: 177, maxLines: 32, packId: 2 });
    const b = fit(before);
    const a = fit(after);
    assert.equal(a.pages.length, b.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(a.pages.map((p) => p.lines.length), b.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B310 (S12-01): SERVED_TEXT_OVERRIDES declare the four overrides', () => {
  for (const [row, , newTag] of B310) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    assert.ok(o.port.includes(newTag), `i/RDI6_touch#${row} port carries ${newTag}`);
    // Keyword 69 also carries ROP1-B336 (heading spacing, 천장).
    if (row === 69) assert.equal(o.approvedId, 'ROP1-B307 + ROP1-B310 + ROP1-B336', 'kw69 keeps all three approved ids');
    else if (row === 48) assert.equal(o.approvedId, 'ROP1-B310 + ROP1-B320', 'kw48 keeps both approved ids');
    // Keyword 45 also carries ROP1-B389 (빠져 나갈 -> 빠져나갈).
    else if (row === 45) assert.equal(o.approvedId, 'ROP1-B310 + ROP1-B389', 'kw45 keeps both approved ids');
    else assert.equal(o.approvedId, 'ROP1-B310', `i/RDI6_touch#${row} approved id`);
  }
});
