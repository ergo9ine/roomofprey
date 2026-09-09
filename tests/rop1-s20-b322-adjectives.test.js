/**
 * Approved ROP1-B322 (S20-08, round 28): split '같다' / '없다'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim, so the
 * APK prints '스위치같은' / '재수없는' / '이상없어요' joined. The port
 * serves '스위치 같은' / '재수 없는' / '이상 없어요' for exactly the
 * approved map ids and keyword 27 (src/render/text.js, catalogs.js).
 * Map 111 #44 already carries ROP1-B304 (계단이에요); both apply.
 * Map 3 #97 / 18 #16 / 113 #25 are left as shipped (the added space
 * would add a line / push '.' to a line start at 218/3).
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
/** [mapId, textId, joined form, split form] (one row per line). */
const B322 = [
  [5, 97, '장대같은', '장대 같은'], [104, 46, '냄새같다', '냄새 같다'],
  [51, 11, '재수없는', '재수 없는'], [51, 9, '쌍심지같은', '쌍심지 같은'],
  [9, 50, '열쇠같은', '열쇠 같은'], [1, 90, '종이같은', '종이 같은'],
  [1, 104, '종이같은', '종이 같은'], [2, 13, '스위치같은', '스위치 같은'],
  [15, 18, '스위치같은', '스위치 같은'], [18, 11, '돌기같은', '돌기 같은'],
  [19, 14, '의미같다', '의미 같다'], [27, 28, '뭉치같은', '뭉치 같은'],
  [29, 24, '핵심같은', '핵심 같은'], [50, 122, '닭똥같은', '닭똥 같은'],
  [51, 84, '힌트같은', '힌트 같은'], [104, 3, '비밀통로같은', '비밀통로 같은'],
  [104, 54, '비밀통로같은', '비밀통로 같은'], [111, 44, '도구같은', '도구 같은'],
  [113, 22, '자네같은', '자네 같은'], [117, 71, '쓰레기같은', '쓰레기 같은'],
  [1, 64, '특징없는', '특징 없는'], [5, 28, '대꾸없이', '대꾸 없이'],
  [32, 24, '이상없어', '이상 없어'], [32, 38, '이상없어', '이상 없어'],
  [32, 51, '이상없어', '이상 없어'], [51, 6, '이의없이', '이의 없이'],
  [117, 69, '반성없이', '반성 없이'], [118, 84, '양심없는', '양심 없는'],
  [118, 85, '양심없는', '양심 없는'],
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

test('ROP1-B322 (S20-08): adjective splits are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B322) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Map 111 #44 keeps the ROP1-B304 fix as well (combined entry).
  assert.equal(textModule.servedDialogueText(mapText(111, 44), { packId: 1, mapId: 111, textId: 44 }),
    '내려가는 계단이에요. 이리로 가야 할 거 같은데.. 가진 열쇠나 도구 같은 건?',
    'map 111:44 serves both 계단이에요 and 도구 같은');
  // Lines whose box shape would break are left as shipped.
  for (const [mapId, textId, word] of [[3, 97, '낙서같은'], [18, 16, '돌기같은'], [113, 25, '재수없는']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B322 (S20-08): production path keeps every dialogue box within its lines', () => {
  const seen = new Set();
  for (const [mapId, textId] of B322.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
});

test('ROP1-B322 (S20-08): keyword 27 serves split 장대 같은 through catalogs', () => {
  assert.ok(catalogs.groups['6'].rows[27].dsc.includes('장대같은'), 'kw27 raw keeps 장대같은');
  assert.ok(getKeywordDsc(catalogs, 27).includes('장대 같은'), 'kw27 serves 장대 같은');
  assert.ok(!getKeywordDsc(catalogs, 27).includes('장대같은'), 'kw27 drops 장대같은');
  // The row keeps its ROP1-B263 fix too (combined case).
  assert.ok(getKeywordDsc(catalogs, 27).includes('발견했다. 손이'), 'kw27 keeps the ROP1-B263 fix');
  const detail = createKeywordDetail({ id: 27, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('장대 같은'), 'kw27 page serves 장대 같은');
});

test('ROP1-B322 (S20-08): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B322.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B322'), `${bank}#${textId} approved id`);
  }
  const o = overrides['i/RDI6_touch']?.[27];
  assert.ok(o, 'i/RDI6_touch#27 must be declared');
  assert.equal(o.vfs, catalogs.groups['6'].rows[27].dsc, 'i/RDI6_touch#27 vfs must equal the raw row');
  assert.equal(o.port, getKeywordDsc(catalogs, 27), 'i/RDI6_touch#27 port must equal the served correction');
  // Keyword 27 also carries ROP1-B338 ('방 안에서').
  assert.equal(o.approvedId, 'ROP1-B263 + ROP1-B322 + ROP1-B338', 'i/RDI6_touch#27 combined id');
});
