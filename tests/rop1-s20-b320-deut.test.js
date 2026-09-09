/**
 * Approved ROP1-B320 (S20-06, round 28): join split '듯하다'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim, so the
 * APK prints '듯 하다' / '듯 한' / '듯 해' / '듯 했' / '듯 합니다' split.
 * The port serves the joined '듯하다' forms for exactly the approved
 * map ids and keyword rows (src/render/text.js, catalogs.js). Removing
 * a space never adds a line; map 14 #27 / 17 #47 lose a shipped lone
 * punctuation line as the improvement; map 103 #24 stays as shipped
 * because the join would put a lone '.' on a line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';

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
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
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
const B320 = [
  [26, 85, '듯 하다', '듯하다'], [0, 88, '듯 하다', '듯하다'],
  [3, 44, '듯 하다', '듯하다'], [3, 66, '듯 하다', '듯하다'],
  [4, 80, '듯 하군', '듯하군'], [5, 109, '듯 하다', '듯하다'],
  [7, 2, '듯 하군', '듯하군'], [7, 11, '듯 하다', '듯하다'],
  [10, 45, '듯 하다', '듯하다'], [14, 2, '듯 하다', '듯하다'],
  [14, 4, '듯 합니다', '듯합니다'], [16, 38, '듯 하군', '듯하군'],
  [16, 44, '듯 합니다', '듯합니다'], [16, 56, '듯 하다', '듯하다'],
  [17, 67, '듯 해', '듯해'], [17, 75, '듯 한', '듯한'],
  [22, 20, '듯 했다', '듯했다'], [22, 58, '듯 한데', '듯한데'],
  [22, 68, '듯 한', '듯한'], [24, 37, '듯 하더니', '듯하더니'],
  [24, 40, '듯 한', '듯한'], [25, 3, '듯 하다', '듯하다'],
  [26, 80, '듯 했다', '듯했다'], [28, 12, '듯 하지만', '듯하지만'],
  [29, 34, '듯 하다', '듯하다'], [50, 101, '듯 하다', '듯하다'],
  [51, 71, '듯 하다', '듯하다'], [51, 135, '듯 하군', '듯하군'],
  [100, 7, '듯 한', '듯한'], [102, 5, '듯 하다', '듯하다'],
  [108, 43, '듯 한', '듯한'], [111, 27, '듯 했다', '듯했다'],
  [118, 7, '듯 했다', '듯했다'],
  [14, 27, '듯 한', '듯한'], [17, 47, '듯 하다', '듯하다'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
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
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B320 (S20-06): join corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B320) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Map 103 #24 would put a lone '.' on a line, so it stays as shipped.
  for (const [mapId, textId, word] of [[103, 24, '듯 하']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B320 (S20-06): production path keeps every dialogue box within its lines', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const seen = new Set();
  for (const [mapId, textId] of B320.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (key === '14:27' || key === '17:47') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Map 14 #27 / 17 #47 lose a shipped lone punctuation line (2 -> 1)
  // as the improvement.
  for (const [mapId, textId, shippedLines, servedLines] of [
    [14, 27, ['벽에서 떨어져 나온 듯 한 작은 조각이다', '.'], ['벽에서 떨어져 나온 듯한 작은 조각이다.']],
    [17, 47, ['가스가 나오면서 문이 잠겨진 듯 하다..', '!'], ['가스가 나오면서 문이 잠겨진 듯하다..!']],
  ]) {
    const shipped = mapText(mapId, textId);
    const lineTexts = (packId) => textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId, mapId, textId,
    }).pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    assert.deepEqual(lineTexts(2), shippedLines, `map ${mapId}:${textId} shipped 2 lines`);
    assert.deepEqual(lineTexts(1), servedLines, `map ${mapId}:${textId} serves 1 line`);
  }
  for (const [mapId, textId] of [[103, 24]]) {
    const fresh = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    fresh.loadMap(mapId);
    assert.equal(fresh.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
  }
});

test('ROP1-B320 (S20-06): keyword rows serve joined forms through catalogs', () => {
  const raw = catalogs.groups['6'].rows;
  for (const [id, oldWord, newWord] of [[5, '듯 하다', '듯하다'], [43, '듯 한데', '듯한데'], [74, '듯 하다', '듯하다'], [75, '듯 한데', '듯한데']]) {
    assert.ok(raw[id].dsc.includes(oldWord), `kw${id} raw keeps ${oldWord}`);
    assert.ok(getKeywordDsc(catalogs, id).includes(newWord), `kw${id} serves ${newWord}`);
    assert.ok(!getKeywordDsc(catalogs, id).includes(oldWord), `kw${id} drops ${oldWord}`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${id} page serves ${newWord}`);
  }
  // Keyword 17/48 carry earlier approvals too (combined cases).
  assert.ok(getKeywordDsc(catalogs, 17).includes('여러 가지'), 'kw17 keeps the ROP1-B301 fix');
  assert.ok(getKeywordDsc(catalogs, 17).includes('듯하다'), 'kw17 serves 듯하다');
  assert.ok(!getKeywordDsc(catalogs, 17).includes('듯 하다'), 'kw17 drops 듯 하다');
  assert.ok(getKeywordDsc(catalogs, 48).includes('[5층 시작의 관]'), 'kw48 keeps the ROP1-B310 fix');
  assert.ok(getKeywordDsc(catalogs, 48).includes('듯하다'), 'kw48 serves 듯하다');
  assert.ok(!getKeywordDsc(catalogs, 48).includes('듯 하다'), 'kw48 drops 듯 하다');
});

test('ROP1-B320 (S20-06): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B320.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B320'), `${bank}#${textId} approved id`);
  }
  for (const id of [5, 17, 43, 48, 74, 75]) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, catalogs.groups['6'].rows[id].dsc, `i/RDI6_touch#${id} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, id), `i/RDI6_touch#${id} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B320'), `i/RDI6_touch#${id} approved id`);
  }
  // Keyword 17 also carries ROP1-B338 ('질 나쁜') and ROP1-B390 ('서류 뭉치에').
  assert.equal(overrides['i/RDI6_touch'][17].approvedId, 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390', 'kw17 combined id');
  assert.equal(overrides['i/RDI6_touch'][48].approvedId, 'ROP1-B310 + ROP1-B320', 'kw48 combined id');
});
