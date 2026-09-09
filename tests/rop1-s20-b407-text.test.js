/**
 * Approved ROP1-B407 (S20-05): unspaced noun/adverb phrases and '-나 보다'
 * auxiliaries in map dialogue. Map 16 text 16 already corrected by
 * ROP1-B319 (S20-05) and extended here; lines decided by ROP1-B398 /
 * ROP1-B400 are unchanged.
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

/** [mapId, textId, shipped phrase, standard phrase] for the B407 fix. */
const B407 = [
  [16, 16, '둘째딸', '둘째 딸'],
  [16, 18, '둘째딸', '둘째 딸'],
  [24, 18, '털어넣고', '털어 넣고'],
  [3, 78, '지식인가보군', '지식인가 보군'],
  [3, 84, '왔나봐', '왔나 봐'],
  [7, 43, '방탄유리인가봐', '방탄유리인가 봐'],
  [25, 2, '문이었나보군', '문이었나 보군'],
  [29, 3, '남았나봐', '남았나 봐'],
  [31, 99, '틀렸나봐', '틀렸나 봐'],
  [102, 60, '방해하나봐', '방해하나 봐'],
];

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B407 (S20-05): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B407) {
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
    textModule.servedDialogueText(mapText(16, 16), { packId: 1, mapId: 16, textId: 16 }),
    '사실 전 은영씨를 처음 봤을 때부터, 혹시 정가건설의 둘째 딸 정은영씨가 아닌가 궁금했었습니다.&',
    'map 16:16 serves ROP1-B319 and ROP1-B407 together',
  );
});

test('ROP1-B407 (S20-05): layout keeps pages and lines and adds no punctuation-leading line', () => {
  const seen = new Set();
  for (const [mapId, textId] of B407.map(([m, t]) => [m, t])) {
    if (seen.has(`${mapId}:${textId}`)) continue;
    seen.add(`${mapId}:${textId}`);
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    // Map 16:16 already carries the ROP1-B319 spacing ('봤을 때부터') at
    // the base, so start its before-layout from that served form and let
    // the assertion isolate the B407 change.
    const beforeInput = (mapId === 16 && textId === 16)
      ? shipped.replace('봤을때부터', '봤을 때부터')
      : shipped;
    const before = layoutShape(beforeInput, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B407 (S20-05): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  const seen = new Set();
  for (const [mapId, textId, oldWord, newWord] of B407) {
    if (seen.has(`${mapId}:${textId}`)) continue;
    seen.add(`${mapId}:${textId}`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B407 (S20-05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const ids = [[16, 16], [16, 18], [24, 18], [3, 78], [3, 84], [7, 43], [25, 2], [29, 3], [31, 99], [102, 60]];
  for (const [mapId, textId] of ids) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    if (mapId === 16 && textId === 16) {
      assert.equal(o.approvedId, 'ROP1-B319 + ROP1-B407', `${bank}#${textId} approved id`);
    } else {
      assert.equal(o.approvedId, 'ROP1-B407', `${bank}#${textId} approved id`);
    }
  }
});
