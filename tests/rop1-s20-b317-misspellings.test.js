/**
 * Approved ROP1-B317 (S20-03, round 28): plain misspellings.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves mf/_FILE_M_* strings verbatim, so the APK prints the
 * shipped misspellings. The port serves the standard spellings for
 * those map/text ids only (src/render/text.js). '말예요'->'말이에요'
 * adds one glyph; '되뇌이며'->'되뇌며' removes one; the box keeps its
 * lines and pages (production layout 218/3 measured).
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
const B317 = [
  [10, 49, '배개', '베개'],
  [10, 50, '배개', '베개'],
  [10, 51, '배개', '베개'],
  [28, 24, '배개', '베개'],
  [102, 31, '헤메려면', '헤매려면'],
  [47, 13, '쳐박혀', '처박혀'],
  [110, 35, '되뇌이며', '되뇌며'],
  [103, 45, '뭉게질', '뭉개질'],
  [5, 55, '요컨데', '요컨대'],
  [1, 72, '말예요', '말이에요'],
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

test('ROP1-B317 (S20-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  // Strings later extended by ROP1-B319/B321 carry more than this fix, so
  // the exact-equality pin only applies to the single-fix ids.
  const COMPOSED = new Set(['102:31', '47:13', '103:45', '1:72']);
  for (const [mapId, textId, oldWord, newWord] of B317) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
  }
  // map 47 #13 also carries ROP1-B321 ('저 쪽') and map 1 #72 ROP1-B319
  // ('운건데'); those ids compose at their own commits.
});

test('ROP1-B317 (S20-03): production path keeps every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B317) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const before = layoutGlyphs(mapText(mapId, textId), mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B317 (S20-03): SERVED_TEXT_OVERRIDES declare the ten overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  // Four strings were later extended by ROP1-B319 ('할 거야',
  // '질 때까지', '운 건데') / B321 ('저쪽'); their declarations carry both ids.
  const COMBINED = new Map([
    ['102:31', 'ROP1-B317 + ROP1-B319'],
    ['103:45', 'ROP1-B317 + ROP1-B319'],
    ['1:72', 'ROP1-B317 + ROP1-B319'],
    ['47:13', 'ROP1-B317 + ROP1-B321'],
  ]);
  for (const [mapId, textId] of B317.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, COMBINED.get(`${mapId}:${textId}`) ?? 'ROP1-B317', `${bank}#${textId} approved id`);
  }
});
