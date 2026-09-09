/** Approved ROP1-B311 (S12-02, round 26): keyword 6/62 spacing fixes.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) and KeywrodDscMenu_drawText 0x4be0c draws the
 * i/RDI6_touch row verbatim at (29,29) width 177. Rows 6 ('전환할때는')
 * and 62 ('해 줄것을') attach the dependent nouns 때/것. Row 17/49
 * '여러가지' (ROP1-B301) and row 69 '아랫쪽' (ROP1-B307) are already
 * corrected in the base and are not re-declared here. The port serves
 * '전환할 때는' / '해 줄 것을' for rows 6/62 only; public/assets/catalogs.json
 * stays verbatim.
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
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;

/** [keyword row, shipped phrase, corrected phrase] for B311. */
const B311 = [
  [6, '전환할때는', '전환할 때는'],
  [62, '해 줄것을', '해 줄 것을'],
];

test('ROP1-B311 (S12-02): keyword spacing serves standard forms for rows 6 and 62', () => {
  for (const [row, oldWord, newWord] of B311) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldWord), `kw${row} raw keeps ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} drops ${oldWord}`);
    assert.equal(after, before.replaceAll(oldWord, newWord), `kw${row} differs only by the correction`);
  }
  // The already-approved spacing fixes keep their behaviour (not re-added here).
  assert.ok(getKeywordDsc(catalogs, 17).includes('여러 가지'));
  assert.ok(!getKeywordDsc(catalogs, 17).includes('여러가지'));
  assert.ok(getKeywordDsc(catalogs, 49).includes('여러 가지'));
  assert.ok(!getKeywordDsc(catalogs, 49).includes('여러가지'));
  assert.ok(getKeywordDsc(catalogs, 69).includes('아래쪽'));
  assert.ok(!getKeywordDsc(catalogs, 69).includes('아랫쪽'));
});

test('ROP1-B311 (S12-02): production path - keyword pages serve the corrected spacing', () => {
  for (const [row, oldWord, newWord] of B311) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, row), `kw${row} page text matches getKeywordDsc`);
  }
});

test('ROP1-B311 (S12-02): spacing fixes keep every page count at width 177', () => {
  for (const [row] of B311) {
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

test('ROP1-B311 (S12-02): SERVED_TEXT_OVERRIDES declare the two overrides exactly once', () => {
  for (const [row] of B311) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B311', `i/RDI6_touch#${row} approved id`);
  }
});
