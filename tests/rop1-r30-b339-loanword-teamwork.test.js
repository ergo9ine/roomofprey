/**
 * Approved ROP1-B339 (S12-V01, round 30): ending gallery outlines 7/11 and
 * keyword page 66 keep non-standard loanword spellings ('팀웍', '브랜드샵').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EndData_getOutline
 * 0x4a818 (CSV_getText(1,id,2,1)) and KeywordData_getDsc 0x4a840
 * (CSV_getText(6,id,3,1)) serve shipped i/RDI1 outlines and i/RDI6_touch
 * rows verbatim. The title ending gallery (EndMenu_Render 0x4c404) shows
 * outline '신뢰가 없는 팀웍' (ending 7) and '깨어진 팀웍' (ending 11) at
 * (120,354) via ItemData_DrawTextAnchor; keyword 66 reads '고가
 * 브랜드샵의 명함' via KeywrodDscMenu_drawText 0x4be0c at width 177.
 * Standard loanwords are 팀워크 and 브랜드숍. The port serves them for
 * exactly those rows; keyword 66 keeps its 3/3/1 wrap at width 177 and
 * both outlines fit the 238px footer box.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { layoutText } from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getEndingOutline, getKeywordDsc,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createEndingDetail } from '../src/ui/native-secondary-menu.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawOutline = (id) => raw.groups['1'].rows[id].outline;
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B339 (S12-V01): ending gallery outlines serve 팀워크', () => {
  assert.equal(rawOutline(7), '신뢰가 없는 팀웍', 'ending 7 raw keeps 팀웍');
  assert.equal(getEndingOutline(catalogs, 7), '신뢰가 없는 팀워크', 'ending 7 serves 팀워크');
  assert.equal(rawOutline(11), '깨어진 팀웍', 'ending 11 raw keeps 팀웍');
  assert.equal(getEndingOutline(catalogs, 11), '깨어진 팀워크', 'ending 11 serves 팀워크');
  assert.ok(textWidth(getEndingOutline(catalogs, 7)) <= 238, 'ending 7 outline fits the 238px footer box');
  assert.ok(textWidth(getEndingOutline(catalogs, 11)) <= 238, 'ending 11 outline fits the 238px footer box');
});

test('ROP1-B339 (S12-V01): keyword 66 serves 브랜드숍', () => {
  assert.ok(rawKw(66).includes('브랜드샵의 명함'), 'kw66 raw keeps 브랜드샵');
  assert.ok(getKeywordDsc(catalogs, 66).includes('브랜드숍의 명함'), 'kw66 serves 브랜드숍의 명함');
  assert.ok(!getKeywordDsc(catalogs, 66).includes('브랜드샵'), 'kw66 drops 브랜드샵');
});

test('ROP1-B339 (S12-V01): production paths - keyword page serves 브랜드숍', () => {
  const detail = createKeywordDetail({ id: 66, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('브랜드숍의 명함'), 'kw66 page serves 브랜드숍의 명함');
  assert.ok(!detail.text.includes('브랜드샵'), 'kw66 page drops 브랜드샵');
  assert.equal(detail.text, getKeywordDsc(catalogs, 66), 'kw66 page text matches getKeywordDsc');
  // An unrelated ending detail still carries its own cells.
  const ending7 = createEndingDetail({ id: 7, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending7.text.includes('안 된다'), 'ending 7 detail keeps the ROP1-B338 안 된다 correction');
});

test('ROP1-B339 (S12-V01): keyword 66 keeps its wrap at width 177', () => {
  const laidLines = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return {
      pages: laid.pages.length,
      lines: laid.pages.map((p) => p.lines.length),
      texts: laid.pages.flatMap((p) => p.lines)
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('')),
    };
  };
  const before = laidLines(rawKw(66));
  const after = laidLines(getKeywordDsc(catalogs, 66));
  assert.equal(after.pages, before.pages, 'kw66 page count unchanged');
  assert.deepEqual(after.lines, before.lines, 'kw66 page lines unchanged');
  assert.deepEqual(after.texts.map((t) => t.length), before.texts.map((t) => t.length),
    'kw66 line glyph counts identical (breaks unmoved)');
  assert.equal(after.texts.join('').replaceAll('브랜드숍', '브랜드샵'), before.texts.join(''),
    'kw66 joined glyph stream differs only by 샵 -> 숍');
});

test('ROP1-B339 (S12-V01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const end7 = overrides['i/RDI1']?.[7];
  assert.ok(end7, 'i/RDI1#7 must be declared');
  assert.equal(end7.vfs, raw.groups['1'].rows[7].dsc, 'i/RDI1#7 vfs must equal the raw dsc');
  assert.equal(end7.port, raw.groups['1'].rows[7].dsc.replaceAll('안된다', '안 된다'), 'i/RDI1#7 port must equal the served correction');
  assert.equal(end7.outlineVfs, rawOutline(7), 'i/RDI1#7 outlineVfs must equal the raw outline');
  assert.equal(end7.outlinePort, getEndingOutline(catalogs, 7), 'i/RDI1#7 outlinePort must equal the served correction');
  assert.equal(end7.approvedId, 'ROP1-B338 + ROP1-B339', 'i/RDI1#7 approved id');
  const end11 = overrides['i/RDI1']?.[11];
  assert.ok(end11, 'i/RDI1#11 must be declared');
  assert.equal(end11.vfs, rawOutline(11), 'i/RDI1#11 vfs must equal the raw outline');
  assert.equal(end11.port, getEndingOutline(catalogs, 11), 'i/RDI1#11 port must equal the served correction');
  assert.equal(end11.approvedId, 'ROP1-B339', 'i/RDI1#11 approved id');
  const kw66 = overrides['i/RDI6_touch']?.[66];
  assert.ok(kw66, 'i/RDI6_touch#66 must be declared');
  assert.equal(kw66.vfs, rawKw(66), 'i/RDI6_touch#66 vfs must equal the raw row');
  assert.equal(kw66.port, getKeywordDsc(catalogs, 66), 'i/RDI6_touch#66 port must equal the served correction');
  assert.equal(kw66.approvedId, 'ROP1-B339', 'i/RDI6_touch#66 approved id');
});

test('ROP1-B339 (S12-V01): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getEndingOutline(catalogs, 0), rawOutline(0), 'ending 0 outline stays as shipped');
  assert.equal(getEndingOutline(catalogs, 1), rawOutline(1), 'ending 1 outline stays as shipped');
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
});

test('ROP1-B339 (S12-V01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B339 \(S12-V01\):/);
});
