/**
 * Approved ROP1-B349 (S09-01, round 32): remove the stray space after ';'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_01
 * string 85 and mf/_FILE_M_04 string 68 verbatim with '.; '; the
 * word-reveal path EventMgr_setCurLineLength 0x37310 (option byte != 0 ->
 * HF_GetNextWord 0x47178, bl at 0x37370) treats ';' (0x3b) as an escape
 * (HF_IsEscape 0x47084) and breaks on the space (0x20, jump table at
 * 0x471b0 -> 0x472b4), so one reveal tick consumes '; ' with 0 visible
 * glyphs; the space is never drawn (HF_DrawTextAnchorH3 0x47b1c skips a
 * space at pen 0). Character mode (HF_GetNextLen 0x472c0) is unaffected.
 * The port serves the standard ';' for those map/text ids only
 * (src/render/text.js APPROVED_OPENING_TEXT), 3 lines / 1 page at width
 * 218 before and after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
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

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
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
    sourceText: laid.sourceText,
    laid,
  };
}

/** [mapId, textId, shipped phrase, standard phrase] for the B349 fixes. */
const B349 = [
  [1, 85, '.; 이건', '.;이건'],
  [4, 68, '.; 가까스로', '.;가까스로'],
];

test('ROP1-B349 (S09-01): stray-space corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText('다른 문장.; 이건 다른 문장이다.', { packId: 1, mapId, textId }),
      '다른 문장.; 이건 다른 문장이다.', `map ${mapId}:${textId} a different string under the same ids is never rewritten`);
  }
});

test('ROP1-B349 (S09-01): layout serves the corrected text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B349 (S09-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B349 (S09-01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B349.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B349', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B349 (S09-01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B349 \(S09-01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B350 fix. */
const B350 = [
  [109, 105, '아무도..]', '아무도..'],
];

test('ROP1-B350 (S09-02): trailing-bracket correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    assert.ok(!shipped.includes('['), `map ${mapId}:${textId} has no opening bracket`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.endsWith(newWord), `map ${mapId}:${textId} serves corrected ending`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped bracket`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped bracket`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped bracket`);
  }
});

test('ROP1-B350 (S09-02): layout serves the corrected text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B350 (S09-02): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B350 (S09-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B350.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B350', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B350 (S09-02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B350 \(S09-02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B351 fixes. */
const B351 = [
  [10, 35, '천정', '천장'],
  [15, 13, '천정', '천장'],
  [18, 1, '천정', '천장'],
  [18, 20, '천정', '천장'],
  [20, 29, '천정', '천장'],
  [20, 47, '천정', '천장'],
  [25, 24, '천정', '천장'],
  [29, 34, '천정', '천장'],
  [110, 31, '천정', '천장'],
  [51, 56, '격양', '격앙'],
  [108, 31, '격양', '격앙'],
  [109, 110, '있다던가', '있다든가'],
  [118, 51, '꺽쇠', '꺾쇠'],
];

test('ROP1-B351 (S09-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  // 18:20 / 29:34 / 118:51 also carry earlier fixes; 10:35 also carries ROP1-B358.
  const COMPOSED = new Set(['18:20', '29:34', '118:51', '10:35']);
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // Composed expectations: 18:20 keeps the ROP1-B319 fix too.
  const s1820 = mapText(18, 20);
  assert.equal(textModule.servedDialogueText(s1820, { packId: 1, mapId: 18, textId: 20 }),
    s1820.replace('아래정도', '아래 정도').replace('천정', '천장'), 'map 18:20 serves both corrections');
  const s2934 = mapText(29, 34);
  assert.equal(textModule.servedDialogueText(s2934, { packId: 1, mapId: 29, textId: 34 }),
    s2934.replace('듯 하다', '듯하다').replace('천정', '천장'), 'map 29:34 serves both corrections');
  const s11851 = mapText(118, 51);
  assert.equal(textModule.servedDialogueText(s11851, { packId: 1, mapId: 118, textId: 51 }),
    s11851.replace('는거예요', '는 거예요').replace('꺽쇠', '꺾쇠'), 'map 118:51 serves both corrections');
});

test('ROP1-B351 (S09-03): layout serves corrected words with identical pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B351 (S09-03): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B351 (S09-03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B351.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B351'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_18'][20].approvedId, 'ROP1-B319 + ROP1-B351', '18:20 combined id');
  assert.equal(overrides['mf/_FILE_M_29'][34].approvedId, 'ROP1-B320 + ROP1-B351', '29:34 combined id');
  assert.equal(overrides['mf/_FILE_M_118'][51].approvedId, 'ROP1-B319 + ROP1-B351', '118:51 combined id');
});

test('ROP1-B351 (S09-03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B351 \(S09-03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B352 fix. */
const B352 = [
  [113, 40, '브랜드샵', '브랜드숍'],
];

test('ROP1-B352 (S09-04): loanword correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B352 (S09-04): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B352 (S09-04): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B352 (S09-04): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B352.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B352', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B352 (S09-04): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B352 \(S09-04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B353 fixes. */
const B353 = [
  [50, 151, '있을리가', '있을 리가'],
  [15, 41, '구멍 뿐', '구멍뿐'],
  [28, 2, '음식들 뿐', '음식들뿐'],
  [2, 19, '그 일 처럼', '그 일처럼'],
  [51, 13, '그럴리가요', '그럴 리가요'],
  [1, 4, '쓸만한거', '쓸만한 거'],
  [10, 12, '그런거에', '그런 거에'],
];

test('ROP1-B353 (S09-V01): dependent-noun spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 2 && textId === 19)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s219 = mapText(2, 19);
  assert.equal(textModule.servedDialogueText(s219, { packId: 1, mapId: 2, textId: 19 }),
    s219.replace('그 때', '그때').replace('그 일 처럼', '그 일처럼').replace('한 순간', '한순간'), 'map 2:19 serves all corrections');
});

test('ROP1-B353 (S09-V01): layout serves corrected spacing with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B353 (S09-V01): production path - GameSession serves shipped rawText, layout serves corrected spacing', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B353 (S09-V01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B353.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B353'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_02'][19].approvedId, 'ROP1-B321 + ROP1-B353 + ROP1-B362', '2:19 combined id');
});

test('ROP1-B353 (S09-V01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B353 \(S09-V01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B354 fixes. */
const B354 = [
  [18, 24, '뻔 했다', '뻔했다'],
  [33, 89, '뻔 했는데', '뻔했는데'],
  [51, 186, '뻔 했잖아', '뻔했잖아'],
  [116, 35, '뻔 했는데', '뻔했는데'],
  [116, 39, '뻔 했는데', '뻔했는데'],
  [116, 42, '뻔 했는데', '뻔했는데'],
  [24, 73, '척 하고', '척하고'],
  [33, 72, '척 하는', '척하는'],
  [16, 24, '법 하겠군요', '법하겠군요'],
];

test('ROP1-B354 (S09-V02): auxiliary joins are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B354 (S09-V02): layout serves joined auxiliaries with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B354 (S09-V02): production path - GameSession serves shipped rawText, layout serves joined auxiliaries', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B354 (S09-V02): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B354.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B354', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B354 (S09-V02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B354 \(S09-V02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B355 fixes. */
const B355 = [
  [0, 34, '안되겠나', '안 되겠나'],
  [7, 27, '안되지', '안 되지'],
  [117, 99, '안되지', '안 되지'],
  [118, 46, '안되지요', '안 되지요'],
  [47, 18, '안됩니까', '안 됩니까'],
  [114, 37, '안됩니까', '안 됩니까'],
  [2, 0, '안보이는걸', '안 보이는걸'],
  [117, 9, '안한', '안 한'],
  [2, 2, '안그래도', '안 그래도'],
  [47, 23, '못들어 오시지', '못 들어오시지'],
  [12, 54, '안돼', '안 돼'],
  [21, 76, '안돼', '안 돼'],
  [26, 29, '안돼', '안 돼'],
  [31, 65, '안돼', '안 돼'],
  [32, 43, '안돼', '안 돼'],
  [33, 68, '안돼', '안 돼'],
  [50, 149, '안돼', '안 돼'],
  [51, 178, '안돼', '안 돼'],
  [100, 4, '안돼', '안 돼'],
  [110, 11, '안돼', '안 돼'],
  [114, 39, '안돼요', '안 돼요'],
  [114, 45, '안돼', '안 돼'],
  [117, 12, '안돼', '안 돼'],
  [117, 16, '안돼요', '안 돼요'],
];

test('ROP1-B355 (S09-V03): negation spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    // Map 47:23 also carries ROP1-B364 ('이런식' -> '이런 식').
    const expected = (mapId === 47 && textId === 23)
      ? shipped.replace(oldWord, newWord).replace('이런식', '이런 식')
      : shipped.replace(oldWord, newWord);
    assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction(s)`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  // 101:49/102:53 stay as shipped. Map 0:8 carries ROP1-B397 (S09-05,
  // round 36, fix2): '본적' -> '본 적' only; the verb '안되는' is kept
  // per ROP1-B355. Pin the exact served text.
  for (const [mapId, textId] of [[101, 49], [102, 53]]) {
    assert.equal(textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      mapText(mapId, textId), `map ${mapId}:${textId} stays as shipped`);
  }
  assert.equal(textModule.servedDialogueText(mapText(0, 8), { packId: 1, mapId: 0, textId: 8 }),
    '해 본 적 없는 일인데 잘 안되는 게 당연해.',
    'map 0:8 serves the exact ROP1-B397 text keeping the verb 안되는');
});

test('ROP1-B355 (S09-V03): layout serves spaced negations with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B355 (S09-V03): production path - GameSession serves shipped rawText, layout serves spaced negations', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B355 (S09-V03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B355.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, (mapId === 47 && textId === 23) ? 'ROP1-B355 + ROP1-B364' : 'ROP1-B355', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B355 (S09-V03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B355 \(S09-V03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B356 fix. */
const B356 = [
  [33, 19, '멋적게', '멋쩍게'],
];

test('ROP1-B356 (S09-V04): misspelling correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B356 (S09-V04): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B356 (S09-V04): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B356 (S09-V04): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B356.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B356', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B356 (S09-V04): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B356 \(S09-V04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B357 fixes. */
const B357 = [
  [9, 40, '별 다른', '별다른'],
  [11, 15, '별 다른', '별다른'],
  [32, 85, '별 다른', '별다른'],
  [103, 59, '별 일', '별일'],
];

test('ROP1-B357 (S09-V05): one-word joins are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B357 (S09-V05): layout serves joined words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B357 (S09-V05): production path - GameSession serves shipped rawText, layout serves joined words', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B357 (S09-V05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B357.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B357', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B357 (S09-V05): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B357 \(S09-V05\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B358 fixes. */
const B358 = [
  [9, 41, '먼지쌓인', '먼지 쌓인'],
  [10, 35, '먼지쌓인', '먼지 쌓인'],
  [0, 61, '살기어린', '살기 어린'],
  [23, 6, '살기어린', '살기 어린'],
  [100, 0, '말좀', '말 좀'],
  [5, 77, '아무리봐도', '아무리 봐도'],
  [50, 95, '정신차려', '정신 차려'],
  [101, 8, '정신차려요', '정신 차려요'],
  [109, 100, '정신차려', '정신 차려'],
  [1, 61, '신경쓰이는', '신경 쓰이는'],
  [19, 30, '신경쓰인다', '신경 쓰인다'],
];

test('ROP1-B358 (S09-V06): noun-verb spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 10 && textId === 35) && !(mapId === 5 && textId === 77)) {
      // Map 23:6 also carries ROP1-B362 ('눈 앞' -> '눈앞').
      const expected = (mapId === 23 && textId === 6)
        ? shipped.replace(oldWord, newWord).replace('눈 앞', '눈앞')
        : shipped.replace(oldWord, newWord);
      assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction(s)`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s1035 = mapText(10, 35);
  assert.equal(textModule.servedDialogueText(s1035, { packId: 1, mapId: 10, textId: 35 }),
    s1035.replace('천정', '천장').replace('먼지쌓인', '먼지 쌓인'), 'map 10:35 serves both corrections');
  const s577 = mapText(5, 77);
  assert.equal(textModule.servedDialogueText(s577, { packId: 1, mapId: 5, textId: 77 }),
    s577.replace('캐비넷', '캐비닛').replace('아무리봐도', '아무리 봐도'), 'map 5:77 serves both corrections');
});

test('ROP1-B358 (S09-V06): layout serves spaced words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B358 (S09-V06): production path - GameSession serves shipped rawText, layout serves spaced words', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    // Map 23 has no mt/_IMG_M_23 record, so GameSession.loadMap(23) cannot run; layout covers it.
    if (mapId === 23) {
      const shape23 = layoutShape(mapText(mapId, textId), mapId, textId, 1);
      assert.ok(shape23.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
      assert.ok(!shape23.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
      continue;
    }
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B358 (S09-V06): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B358.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B358'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_10'][35].approvedId, 'ROP1-B351 + ROP1-B358', '10:35 combined id');
  assert.equal(overrides['mf/_FILE_M_05'][77].approvedId, 'ROP1-B318 + ROP1-B358', '5:77 combined id');
});

test('ROP1-B358 (S09-V06): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'text.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B358 \(S09-V06\):/);
});
