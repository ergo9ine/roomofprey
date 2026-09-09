/**
 * Approved ROP1-B316 (S20-02, round 28): map 108 '바래' -> '바라'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_108
 * strings verbatim, so the APK prints the shipped '후회속에서 ... 바래.'
 * on map 108 #49. The port serves '후회 속에서 ... 바라.' for that id
 * only (src/render/text.js). The inner '고통스러워 하길' join belongs
 * to ROP1-B321; this test pins the two B316 fixes.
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

test('ROP1-B316 (S20-02): wish corrections are scoped to Pack 1 and the exact id', () => {
  const shipped = mapText(108, 49);
  assert.ok(shipped.includes('후회속에서'), 'map 108:49 ships 후회속에서');
  assert.ok(shipped.includes('바래.'), 'map 108:49 ships 바래.');
  const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId: 108, textId: 49 });
  assert.ok(corrected.includes('후회 속에서'), 'map 108:49 serves 후회 속에서');
  assert.ok(corrected.includes('바라.'), 'map 108:49 serves 바라.');
  assert.ok(!corrected.includes('후회속에서'), 'map 108:49 drops 후회속에서');
  assert.ok(!corrected.includes('바래.'), 'map 108:49 drops 바래.');
  // The 고통스러워 join is owned by ROP1-B321 and composes into the same
  // combined entry at HEAD, so served carries all three fixes.
  assert.ok(corrected.includes('고통스러워하길'), 'map 108:49 serves 고통스러워하길 via ROP1-B321');
  assert.equal(corrected, '이젠 네 차례야. 후회 속에서 영원히 고통스러워하길 바라.',
    'map 108:49 serves the combined B316+B321 wording');
  assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId: 108, textId: 49 }), shipped,
    'map 108:49 pack 2 keeps shipped wording');
});

test('ROP1-B316 (S20-02): production path keeps the 1-page 2-line shape', () => {
  const shipped = mapText(108, 49);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(108);
  assert.equal(session.mapString(49, { chunkId: 0, offset: 0 }), shipped,
    'map 108:49 session serves the shipped rawText');
  const shape = layoutGlyphs(shipped, 108, 49, 1);
  assert.ok(shape.glyphs.includes('후회 속에서'), 'map 108:49 production layout serves 후회 속에서');
  assert.ok(shape.glyphs.includes('바라.'), 'map 108:49 production layout serves 바라.');
  assert.ok(!shape.glyphs.includes('바래.'), 'map 108:49 production layout drops 바래.');
  const before = layoutGlyphs(shipped, 108, 49, 2);
  assert.equal(shape.pages, before.pages, 'map 108:49 page count unchanged');
  assert.deepEqual(shape.lines, before.lines, 'map 108:49 lines per page unchanged');
});

test('ROP1-B316 (S20-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_108']?.[49];
  assert.ok(o, 'mf/_FILE_M_108#49 must be declared');
  assert.equal(o.vfs, mapText(108, 49), 'mf/_FILE_M_108#49 vfs must equal the served JSON string');
  assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId: 108, textId: 49 }),
    'mf/_FILE_M_108#49 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B316 + ROP1-B321', 'mf/_FILE_M_108#49 approved id');
});
