/**
 * Approved ROP1-B300..B309 (S20-01..S20-05, S20-V01..S20-V05, round 26):
 * owner-approved pack-1 text improvements (spelling, spacing, -이에요/-든가).
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_*
 * strings verbatim, and KeywordData_getDsc 0x4a840 (via CSV_getText
 * 0x4a7a4) serves i/RDI6_touch dsc strings verbatim; no text is changed on
 * the way to HF_DrawTextAnchorH3 0x47ccc/0x47f30. The port serves the
 * standard spellings/spacing for the named map/text ids and keyword rows
 * only (src/render/text.js APPROVED_OPENING_TEXT, src/resources/catalogs.js
 * getKeywordDsc); public/assets/maps.json and catalogs.json stay verbatim,
 * and every override is declared in SERVED_TEXT_OVERRIDES
 * (tools/asset-completeness-rop123.mjs) with its approved id.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';
import { fnSource } from './helpers/host-input-source.js';

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
const { layoutText } = textModule;
const approvedOpeningText = (rawText, opts) => textModule.approvedOpeningText(rawText, opts);
const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const rawDsc = (id) => mapsJson && catalogs.groups['6'].rows[id].dsc;

function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
    laid,
  };
}

/** [mapId, textId, shipped word, standard word] for same-length swaps. */
const B300 = [
  [10, 13, '왠만하면', '웬만하면'],
  [31, 106, '왠만하면', '웬만하면'],
  [32, 68, '왠만한', '웬만한'],
  [51, 167, '왠 보드지', '웬 보드지'],
];

test('ROP1-B300 (S20-01): 웬/왠 mix-up corrections are scoped to Pack 1 and the exact map/text ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // The same word elsewhere belongs to other surfaces and stays as shipped:
  // map 50 string 101 uses '알텐데요'/'알 텐데요' correctly already; map 12
  // keeps its own '왠지' variants (only keywords 52/65/67 were corrected by B263).
  assert.equal(approvedOpeningText('마음이 든다.;이런 느낌은 왠만하면이다.', { packId: 1, mapId: 10, textId: 13 }),
    '마음이 든다.;이런 느낌은 왠만하면이다.', 'a different string under the same ids is never rewritten');
});

test('ROP1-B300 (S20-01): layout serves the corrected words with identical page breaks', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const shippedShape = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, shippedShape.pages, `map ${mapId}:${textId} page count`);
    assert.deepEqual(corrected.lines, shippedShape.lines, `map ${mapId}:${textId} lines per page`);
  }
});

test('ROP1-B300 (S20-01): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B300 (S20-01): SERVED_TEXT_OVERRIDES declare the four overrides', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B300', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the dialogue spacing fixes. */
const B301_DIALOGUE = [
  [33, 97, '여러가지', '여러 가지'],
  [103, 12, '여러가지', '여러 가지'],
  [118, 71, '여러가지', '여러 가지'],
  [118, 72, '몇가지', '몇 가지'],
  [51, 121, '알수 없는', '알 수 없는'],
];
/** [keyword row, shipped word, standard word] for the keyword-page spacing fixes. */
const B301_KEYWORDS = [
  [17, '여러가지', '여러 가지'],
  [49, '여러가지', '여러 가지'],
];

test('ROP1-B301 (S20-02): spacing corrections are scoped to Pack 1 and the exact ids', () => {
  // Map 118 #72 also carries ROP1-B321 ('그 중 ' -> '그중 ').
  const expected301 = (mapId, textId, shipped) => {
    if (mapId === 118 && textId === 72) return shipped.replace('몇가지', '몇 가지').replace('그 중 ', '그중 ');
    return shipped;
  };
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, expected301(mapId, textId, shipped).replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  for (const [row, oldWord, newWord] of B301_KEYWORDS) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldWord), `kw${row} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} no longer serves ${oldWord}`);
    // Keyword 17 also carries ROP1-B320 ('듯 하다' -> '듯하다'),
    // ROP1-B338 ('질나쁜' -> '질 나쁜') and ROP1-B390 ('서류뭉치에' -> '서류 뭉치에').
    const expected = row === 17
      ? before.replaceAll(oldWord, newWord).replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에')
      : before.replaceAll(oldWord, newWord);
    assert.equal(after, expected, `kw${row} differs only by the correction`);
  }
  // Unrelated '여러가지' elsewhere (help texts aside, e.g. map 101, 109) stay as shipped.
  const other = mapText(101, 32);
  if (other.includes('여러가지')) {
    assert.equal(approvedOpeningText(other, { packId: 1, mapId: 101, textId: 32 }), other,
      'map 101:32 must stay as shipped');
  }
});

test('ROP1-B301 (S20-02): length-changing corrections keep every dialogue box within its lines', () => {
  // Each space adds 7px; line breaks shift but no box gains a page or a line.
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // Keyword pages at width 177 (DETAIL_BODY.w): page count unchanged.
  for (const [row] of B301_KEYWORDS) {
    const beforeRaw = rawDsc(row);
    const afterRaw = getKeywordDsc(catalogs, row);
    const fit = (raw) => layoutText(raw, { font, width: 177, maxLines: 32, packId: 2 });
    const before = fit(beforeRaw);
    const after = fit(afterRaw);
    assert.equal(after.pages.length, before.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B301 (S20-02): production path - layout and keyword pages serve corrected spacing', () => {
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
  for (const [row, oldWord, newWord] of B301_KEYWORDS) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
  }
});

test('ROP1-B301 (S20-02): SERVED_TEXT_OVERRIDES declare the seven overrides', () => {
  for (const [mapId, textId] of B301_DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    const expectedId = (mapId === 118 && textId === 72) ? 'ROP1-B301 + ROP1-B321' : 'ROP1-B301';
    assert.equal(o.approvedId, expectedId, `${bank}#${textId} approved id`);
  }
  for (const [row] of B301_KEYWORDS) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    // Keyword 17 also carries ROP1-B338 ('질 나쁜') and ROP1-B390 ('서류 뭉치에').
    const expectedId = row === 17 ? 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390' : 'ROP1-B301';
    assert.equal(o.approvedId, expectedId, `i/RDI6_touch#${row} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B302 dialogue fixes. */
const B302 = [
  [112, 2, '오랫만', '오랜만'],
  [102, 77, '안되.', '안돼.'],
  [7, 20, '윗층보다', '위층보다'],
  [7, 22, '윗층의', '위층의'],
  [24, 48, '윗층으로', '위층으로'],
  [
    9, 57, '감시카메라가 있다던지, 비밀통로가 있다던지',
    '감시카메라가 있다든지, 비밀통로가 있다든지',
  ],
  [111, 16, '열쇠라던지', '열쇠라든지'],
  [117, 87, '쏴 죽이시던지', '쏴 죽이시든지'],
  [50, 83, '맞추면', '맞히면'],
  [118, 19, '맞추면', '맞히면'],
];

test('ROP1-B302 (S20-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // Map 22 string 60 is unreachable (its C10->F25 branch has no caller): left as shipped.
  const orphan = mapText(22, 60);
  assert.ok(orphan.includes('된다던지'), 'map 22 string 60 ships 된다던지');
  assert.equal(approvedOpeningText(orphan, { packId: 1, mapId: 22, textId: 60 }), orphan,
    'map 22:60 stays as shipped (unreachable)');
});

test('ROP1-B302 (S20-03): corrections keep every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // M102#77 serves '안돼.' (same glyph count as shipped, so the shipped breaks
  // stay exactly; '안 돼.' with a space would push '.' to the start of line 2).
  const shipped102 = layoutGlyphs(mapText(102, 77), 102, 77, 2);
  const corrected102 = layoutGlyphs(mapText(102, 77), 102, 77, 1);
  const perLine = (laid) => laid.pages.flatMap((p) => p.lines)
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  assert.deepEqual(perLine(corrected102.laid),
    perLine(shipped102.laid).map((s) => s.replace('안되.', '안돼.')),
    'map 102:77 keeps the shipped line breaks exactly');
  assert.ok(perLine(corrected102.laid).every((s) => !s.startsWith('.')),
    'map 102:77 has no line starting with punctuation');
  assert.ok(corrected102.glyphs.includes('안돼.'), 'map 102:77 lays out 안돼.');
  assert.equal(corrected102.pages, 1, 'map 102:77 stays one page');
  assert.deepEqual(corrected102.lines, [3], 'map 102:77 keeps 3 lines');
});

test('ROP1-B302 (S20-03): production path - layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B302 (S20-03): SERVED_TEXT_OVERRIDES declare the ten overrides', () => {
  for (const [mapId, textId] of B302) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B302', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B303 sofa line. */
const B303 = [
  [0, 44, '헤어진', '해어진'],
];

test('ROP1-B303 (S20-04): sofa examine correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B303) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B303 (S20-04): production path and SERVED_TEXT_OVERRIDES entry', () => {
  for (const [mapId, textId, oldWord, newWord] of B303) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B303', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B304 fixes. */
const B304 = [
  [114, 29, '일이예요', '일이에요'],
  [16, 51, '일이예요', '일이에요'],
  [32, 36, '일이예요', '일이에요'],
  [33, 28, '일이예요', '일이에요'],
  [0, 70, '사실이예요', '사실이에요'],
  [111, 44, '계단이예요', '계단이에요'],
  [29, 2, '방이예요', '방이에요'],
  [16, 21, '정은영이예요', '정은영이에요'],
  [32, 88, '열던가 부수던가', '열든가 부수든가'],
  [50, 94, '총이라던가 칼이라던가', '총이라든가 칼이라든가'],
  [1, 55, '끼우던 말던', '끼우든 말든'],
];

test('ROP1-B304 (S20-05): -이에요/-든가 corrections are scoped to Pack 1 and the exact ids', () => {
  // Map 1 #55 also carries ROP1-B319 (어느정도/할텐데) and map 111 #44
  // carries ROP1-B322 (도구 같은).
  const laterFixes = new Map([
    ['111:44', [['도구같은', '도구 같은']]],
    ['1:55', [['어느정도', '어느 정도'], ['할텐데', '할 텐데']]],
  ]);
  for (const [mapId, textId, oldWord, newWord] of B304) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    let expected = shipped.replace(oldWord, newWord);
    for (const [o2, n2] of laterFixes.get(`${mapId}:${textId}`) ?? []) expected = expected.replace(o2, n2);
    assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
    // Space-containing phrases can lose the wrapped space in the glyph
    // join (the native skip), so pin the served sourceText layout works on.
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.laid.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.laid.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // Map 109 string 110 '있다던가' (an example listing, so '-든가') is corrected by ROP1-B351 (S09-03).
  const keep = mapText(109, 110);
  assert.ok(keep.includes('있다던가'), 'map 109 string 110 ships 있다던가');
  assert.equal(approvedOpeningText(keep, { packId: 1, mapId: 109, textId: 110 }),
    keep.replace('있다던가', '있다든가'), 'map 109:110 serves 있다든가 (ROP1-B351)');
});

test('ROP1-B304 (S20-05): production path and SERVED_TEXT_OVERRIDES entries', () => {
  for (const [mapId, textId, oldWord, newWord] of B304) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.laid.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.laid.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    const expectedId = (mapId === 111 && textId === 44) ? 'ROP1-B304 + ROP1-B322' : (mapId === 1 && textId === 55) ? 'ROP1-B304 + ROP1-B319' : 'ROP1-B304';
    assert.equal(o.approvedId, expectedId, `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B305 speaker line. */
const B305 = [
  [20, 10, '불어 있다', '붙어 있다'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B306 bottle line. */
const B306 = [
  [111, 27, '꺼내에', '꺼내어'],
];

test('ROP1-B306 (S20-V02): bottle line correction keeps the 2-line wrap exactly', () => {
  for (const [mapId, textId, oldWord, newWord] of B306) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    // Map 111 #27 also carries ROP1-B320 ('듯 했다') and ROP1-B321 ('아무것').
    assert.equal(corrected, shipped.replace(oldWord, newWord).replace('듯 했다', '듯했다').replace('아무 것', '아무것'), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B306 + ROP1-B320 + ROP1-B321', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B307 dialogue line. */
const B307_DIALOGUE = [
  [30, 9, '아랫쪽에', '아래쪽에'],
];
/** [keyword row, shipped word, standard word] for the B307 keyword page. */
const B307_KEYWORDS = [
  [69, '아랫쪽', '아래쪽'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B308 excited line. */
const B308 = [
  [33, 52, '열띈', '열띤'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B309 wish line. */
const B309 = [
  [118, 93, '바래요', '바라요'],
];

test('ROP1-B309 (S20-V05): wish line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B309) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B309', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B308 (S20-V04): excited line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B308) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    assert.equal(shape.pages, 1, `map ${mapId}:${textId} stays one page`);
    assert.deepEqual(shape.lines, [1], `map ${mapId}:${textId} stays one line`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B308', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B307 (S20-V03): 아래쪽 corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B307_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  for (const [row, oldWord, newWord] of B307_KEYWORDS) {
    const beforeDsc = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(beforeDsc.includes(oldWord), `kw${row} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} no longer serves ${oldWord}`);
    // Approved ROP1-B310 also corrects the room tag on row 69; the expected
    // combined text is declared here next to the correction.
    // Keyword 69 also carries ROP1-B336 ('벽의 긁힌 자국' heading, '천장').
    const expected = row === 69
      ? beforeDsc.replaceAll(oldWord, newWord).replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장')
      : beforeDsc.replaceAll(oldWord, newWord);
    assert.equal(after, expected, `kw${row} differs only by the correction`);
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
    // Keyword page at width 177 keeps its line count (measured 6 -> 6).
    const beforeFit = layoutText(beforeDsc, { font, width: 177, maxLines: 32, packId: 2 });
    const afterFit = layoutText(after, { font, width: 177, maxLines: 32, packId: 2 });
    assert.equal(afterFit.pages.length, beforeFit.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(afterFit.pages.map((p) => p.lines.length), beforeFit.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B307 (S20-V03): SERVED_TEXT_OVERRIDES declare both overrides', () => {
  for (const [mapId, textId] of B307_DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B307', `${bank}#${textId} approved id`);
  }
  for (const [row] of B307_KEYWORDS) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    // Keyword 69 carries three approved corrections (ROP1-B307 + ROP1-B310 + ROP1-B336).
    const expectedId = row === 69 ? 'ROP1-B307 + ROP1-B310 + ROP1-B336' : 'ROP1-B307';
    assert.equal(o.approvedId, expectedId, `i/RDI6_touch#${row} approved id`);
  }
});

test('ROP1-B305 (S20-V01): speaker line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B305) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B305', `${bank}#${textId} approved id`);
  }
});

/**
 * Length-changing S20 corrections reveal completely in char and word mode.
 *
 * The typewriter host (pagesForDialogue/tickDialogueReveal in src/app.js,
 * extracted here like tests/rop1-s19-approved-opening-reveal.test.js)
 * walks the laid-out (served) string, whose length differs by one glyph
 * for these entries (an inserted space). Per tick the production reveal
 * (shipped mapsJson, corrections applied at layout) must equal the
 * expected reveal (mapsJson patched so the entry already IS the
 * corrected text), and every page must end fully revealed. The textbox
 * is opened through the session's own startText (the production VM
 * setter the event path calls, op37 standard mode) because these
 * trigger-zone dialogues cannot be reached by a bare loadMap drain.
 */
const REVEAL_TARGETS = [
  [33, 97],
  [103, 12],
  [118, 71],
  [118, 72],
  [51, 121],
  [102, 77],
];

const servedS20 = (rawText, opts) => textModule.approvedOpeningText(
  textModule.approvedTutorialIconText(rawText, opts), opts,
);

function patchedMapsS20() {
  const clone = JSON.parse(JSON.stringify(mapsJson));
  for (const [mapId, textId] of REVEAL_TARGETS) {
    const ids = { packId: 1, mapId, textId };
    const entry = clone.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId);
    entry.text = servedS20(entry.text, ids);
  }
  return clone;
}
const mapsJsonExpectedS20 = patchedMapsS20();

function createRevealHost(session, mode) {
  const ctx = vm.createContext({
    session, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: mode,
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext([
    'advanceRevealOnce', 'flatPageItems', 'slicePageForReveal',
    'pagesForDialogue', 'tickDialogueReveal',
  ].map((n) => fnSource(n)).join('\n'), ctx);
  return ctx;
}

function revealStateOf(ctx) {
  const pages = ctx.pagesCache.pages;
  const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
  const items = ctx.flatPageItems(page);
  return {
    page: ctx.pageIndex,
    shown: ctx.revealShown,
    of: items.length,
    offset: ctx.pagesCache.nativeRawOffset,
    rawEnd: page.rawEnd,
    full: ctx.revealShown >= items.length && ctx.pagesCache.nativeRawOffset >= page.rawEnd,
    text: items.slice(0, ctx.revealShown)
      .map((it) => (it.kind === 'glyph' ? it.char : `[${it.letter}]`)).join(''),
  };
}

function traceTextboxS20(session, mode) {
  const ctx = createRevealHost(session, mode);
  const snap0 = session.snapshot();
  const layout = dialogueLayout(snap0, snap0.effectSprite !== null);
  assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
  ctx.pagesForDialogue(snap0, layout); // birth frame primes pagesCache
  const trace = [];
  for (let guard = 0; guard < 2000; guard += 1) {
    const moved = ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    const st = revealStateOf(ctx);
    if (moved) {
      trace.push({ kind: 'tick', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full });
      continue;
    }
    trace.push({ kind: 'idle', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full, text: st.text });
    const proceed = { textbox: session.dialogue, result: 'pending' };
    ctx.tickDialogueReveal(session.snapshot(), session.dialogue, proceed);
    if (proceed.result === 'retire' || ctx.pagesCache.nativeTextboxRetired === true) break;
    assert.ok(proceed.result === 'serviced' || proceed.result === 'pending',
      `unexpected proceed result ${proceed.result}`);
  }
  return trace;
}

/** Open the target standard textbox through the production VM setter. */
function openTextbox(mapsJsonVariant, mapId, textId, mode) {
  const session = new GameSession({ mapsJson: mapsJsonVariant, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(mapId);
  assert.equal(session.gamePack?.id, 1, 'session must be pack 1 for the native reveal branch');
  session.startText(37, [255, textId], { chunkId: 0, offset: 0 });
  session.wait = 'dialogue'; // what the op-37 caller (vm.js case 37) sets after startText
  return traceTextboxS20(session, mode);
}

for (const [mapId, textId] of REVEAL_TARGETS) {
  for (const mode of ['basic', 'word']) {
    test(`S20 length-changing reveal walks the served text: map ${mapId}:${textId} ${mode} mode`, () => {
      const shipped = mapText(mapId, textId);
      assert.notEqual(servedS20(shipped, { packId: 1, mapId, textId }), shipped,
        `map ${mapId}:${textId} must carry a length-changing correction`);
      const prod = openTextbox(mapsJson, mapId, textId, mode);
      const exp = openTextbox(mapsJsonExpectedS20, mapId, textId, mode);
      assert.ok(prod && exp, `map ${mapId}:${textId} must trace in both variants`);
      assert.deepEqual(prod, exp,
        `map ${mapId}:${textId} ${mode}: production reveal must match the served-text reveal`);
      const idle = [...prod].reverse().find((r) => r.kind === 'idle');
      assert.ok(idle, `map ${mapId}:${textId} ${mode}: must idle on the last page`);
      assert.equal(idle.shown, idle.of, `map ${mapId}:${textId} ${mode}: last glyph revealed`);
      assert.ok(idle.offset >= idle.rawEnd, `map ${mapId}:${textId} ${mode}: nativeRawOffset reaches rawEnd`);
      assert.equal(idle.full, true, `map ${mapId}:${textId} ${mode}: page fully revealed (arrow condition)`);
    });
  }
}
