/**
 * Approved ROP1-B403 (S20-01): missing adnominal syllable and wrong subject
 * particle in map 31 text 87 and map 51 text 181.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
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

/** [mapId, textId, shipped phrase, standard phrase] for the B403 fix. */
const B403 = [
  [31, 87, '감전당할 지도', '감전당할지도'],
  [31, 87, '모른다 걸', '모른다는 걸'],
  [51, 181, '바이올린에 세워져', '바이올린이 세워져'],
];

test('ROP1-B403 (S20-01): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B403) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
  assert.equal(
    textModule.servedDialogueText(mapText(31, 87), { packId: 1, mapId: 31, textId: 87 }),
    '}하지만 위에서 스파크가 튀고 있다는 건 감전당할지도 모른다는 걸 의미한다.&',
    'map 31:87 serves the fully corrected string',
  );
  assert.equal(
    textModule.servedDialogueText(mapText(51, 181), { packId: 1, mapId: 51, textId: 181 }),
    '}방 한쪽에 바이올린이 세워져 있다.&',
    'map 51:181 serves the fully corrected string',
  );
});

test('ROP1-B403 (S20-01): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    for (const page of corrected.laid.pages) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
            `map ${mapId}:${textId} has punctuation-leading line`);
        }
      }
    }
  }
});

test('ROP1-B403 (S20-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.equal(shape.sourceText, textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      `map ${mapId}:${textId} production layout serves the corrected text`);
  }
});

test('ROP1-B403 (S20-01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B403', `${bank}#${textId} approved id`);
  }
});
