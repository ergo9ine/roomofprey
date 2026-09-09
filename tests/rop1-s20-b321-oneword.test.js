/**
 * Approved ROP1-B321 (S20-07, round 28): join split single words.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim. The
 * port serves the joined standard forms (이곳, 아무것, 그날, 그쪽 /
 * 저쪽 / 이쪽 / 한쪽, 그중, 그동안, 그다음, 군데군데, 눈앞, -어하다
 * verbs) for exactly the approved map ids and keyword rows.
 * Keyword descriptions 0 / 39 / 47 are included; keyword 0 loses its
 * shipped lone '.' line (7 -> 6 lines at width 177) as the improvement.
 * Map 25 #32 / 23 #6 are left as shipped (the join would push '...' /
 * '.' onto a line start at 218/3).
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
/** [mapId, textId, split form, joined form] (one row per line). */
const B321 = [
  [108, 49, '고통스러워 하길', '고통스러워하길'], [47, 13, '저 쪽', '저쪽'],
  [20, 12, '한 쪽', '한쪽'], [24, 11, '이 곳', '이곳'],
  [111, 27, '아무 것', '아무것'], [24, 28, '이 곳', '이곳'],
  [26, 54, '이 곳', '이곳'], [47, 4, '이 곳', '이곳'],
  [101, 6, '이 곳', '이곳'], [101, 32, '이 곳', '이곳'],
  [101, 38, '이 곳', '이곳'], [102, 52, '이 곳', '이곳'],
  [102, 95, '이 곳', '이곳'], [103, 18, '이 곳', '이곳'],
  [103, 35, '이 곳', '이곳'], [109, 33, '이 곳', '이곳'],
  [113, 8, '이 곳', '이곳'], [3, 56, '아무 것', '아무것'],
  [8, 21, '아무 것', '아무것'], [9, 12, '아무 것', '아무것'],
  [10, 42, '아무 것', '아무것'], [11, 12, '아무 것', '아무것'],
  [12, 21, '아무 것', '아무것'], [15, 77, '아무 것', '아무것'],
  [24, 2, '아무 것', '아무것'], [26, 36, '아무 것', '아무것'],
  [109, 13, '아무 것', '아무것'], [0, 17, '그 날', '그날'],
  [113, 10, '그 날', '그날'], [117, 58, '그 날', '그날'],
  [0, 72, '그 쪽', '그쪽'], [100, 21, '그 쪽', '그쪽'],
  [33, 32, '저 쪽', '저쪽'], [31, 95, '이 쪽', '이쪽'],
  [109, 6, '이 쪽', '이쪽'], [19, 55, '한 쪽', '한쪽'],
  [111, 4, '한 쪽', '한쪽'], [111, 46, '한 쪽', '한쪽'],
  [24, 77, '그 중에', '그중에'], [118, 72, '그 중 ', '그중 '],
  [113, 15, '그 동안', '그동안'], [117, 107, '그 다음', '그다음'],
  [31, 16, '군데 군데', '군데군데'], [0, 84, '눈 앞', '눈앞'],
  [21, 0, '눈 앞', '눈앞'], [31, 56, '눈 앞', '눈앞'],
  [50, 140, '눈 앞', '눈앞'], [101, 54, '눈 앞', '눈앞'],
  [102, 118, '눈 앞', '눈앞'], [108, 78, '눈 앞', '눈앞'],
  [109, 46, '눈 앞', '눈앞'], [109, 63, '눈 앞', '눈앞'],
  [109, 68, '눈 앞', '눈앞'], [109, 76, '눈 앞', '눈앞'],
  [109, 88, '눈 앞', '눈앞'], [109, 102, '눈 앞', '눈앞'],
  [114, 52, '눈 앞', '눈앞'], [116, 33, '눈 앞', '눈앞'],
  [116, 50, '눈 앞', '눈앞'], [116, 180, '눈 앞', '눈앞'],
  [24, 9, '무서워 하는', '무서워하는'], [50, 30, '궁금해 하는', '궁금해하는'],
  [33, 16, '함께 일 해볼', '함께 일해 볼'], [2, 19, '그 때', '그때'],
  [100, 19, '그 때', '그때'], [103, 36, '그 때', '그때'],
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

test('ROP1-B321 (S20-07): join corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B321) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Lines whose box shape would break are left as shipped (25:32).
  for (const [mapId, textId, word] of [[25, 32, '저 쪽']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(word), `map ${mapId}:${textId} keeps ${word} (B321 join left as shipped)`);
    assert.equal(served, shipped, `map ${mapId}:${textId} stays as shipped (layout)`);
  }
  // Map 23:6 now serves both the ROP1-B358 '살기 어린' fix and ROP1-B362 '눈앞'.
  {
    const shipped = mapText(23, 6);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 23, textId: 6 }),
      shipped.replace('살기어린', '살기 어린').replace('눈 앞', '눈앞'), 'map 23:6 serves ROP1-B358 + ROP1-B362');
  }
  // Keyword 0 loses its shipped lone '.' line (7 -> 6 lines at 177).
  assert.ok(catalogs.groups['6'].rows[0].dsc.includes('이 곳'), 'kw0 raw keeps 이 곳');
  assert.ok(getKeywordDsc(catalogs, 0).includes('이곳'), 'kw0 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 0).includes('이 곳'), 'kw0 drops 이 곳');
});

test('ROP1-B321 (S20-07): production path keeps every dialogue box within its lines', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const seen = new Set();
  for (const [mapId, textId] of B321.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Left-as-shipped strings keep the shipped text through the render
  // pipeline (reachability itself is proven by the opcode scan in the
  // generator: every listed string is referenced by a text opcode).
  for (const [mapId, textId] of [[25, 32]]) {
    assert.equal(textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      mapText(mapId, textId), `map ${mapId}:${textId} stays as shipped`);
  }
  // 23:6 serves the ROP1-B358 '살기 어린' fix and the ROP1-B362 '눈앞' fix.
  assert.equal(textModule.servedDialogueText(mapText(23, 6), { packId: 1, mapId: 23, textId: 6 }),
    mapText(23, 6).replace('살기어린', '살기 어린').replace('눈 앞', '눈앞'), 'map 23:6 serves ROP1-B358 + ROP1-B362');
});

test('ROP1-B321 (S20-07): keyword rows 0 / 39 / 47 serve joined forms through catalogs', () => {
  assert.ok(catalogs.groups['6'].rows[0].dsc.includes('이 곳'), 'kw0 raw keeps 이 곳');
  assert.ok(getKeywordDsc(catalogs, 0).includes('이곳'), 'kw0 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 0).includes('이 곳'), 'kw0 drops 이 곳');
  assert.ok(catalogs.groups['6'].rows[39].dsc.includes('한 쪽'), 'kw39 raw keeps 한 쪽');
  assert.ok(getKeywordDsc(catalogs, 39).includes('한쪽'), 'kw39 serves 한쪽');
  assert.ok(!getKeywordDsc(catalogs, 39).includes('한 쪽'), 'kw39 drops 한 쪽');
  // Keyword 47 carries ROP1-B294 too (combined case).
  assert.ok(getKeywordDsc(catalogs, 47).includes('[2회차 재도전]'), 'kw47 keeps the ROP1-B294 fix');
  assert.ok(getKeywordDsc(catalogs, 47).includes('이곳'), 'kw47 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 47).includes('이 곳'), 'kw47 drops 이 곳');
  const detail0 = createKeywordDetail({ id: 0, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail0.text.includes('이곳'), 'kw0 page serves 이곳');
  assert.ok(!detail0.text.includes('이 곳'), 'kw0 page drops 이 곳');
  const detail39 = createKeywordDetail({ id: 39, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail39.text.includes('한쪽'), 'kw39 page serves 한쪽');
  const detail47 = createKeywordDetail({ id: 47, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail47.text.includes('이곳'), 'kw47 page serves 이곳');
  // Keyword 0 production layout at width 177: 7 -> 6 lines, the shipped
  // lone '.' line disappears and no new punctuation line starts.
  const lineTexts = (txt) => textModule.layoutText(txt, {
    font, width: 177, maxLines: 99, packId: 1,
  }).pages.flatMap((p) => p.lines)
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  const raw0 = catalogs.groups['6'].rows[0].dsc;
  const shippedLines = lineTexts(raw0);
  const servedLines = lineTexts(getKeywordDsc(catalogs, 0));
  assert.equal(shippedLines.length, 7, 'kw0 shipped 7 lines at 177');
  assert.equal(servedLines.length, 6, 'kw0 serves 6 lines at 177');
  assert.equal(shippedLines[6], '.', 'kw0 shipped lone dot line');
  assert.equal(servedLines[5], '는 해명을 위해 이곳에 찾아왔다.', 'kw0 served last line');
  for (const line of servedLines) {
    assert.ok(!'.,!?;:'.includes(line[0]), 'kw0 no punctuation line start');
  }
});

test('ROP1-B321 (S20-07): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B321.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B321'), `${bank}#${textId} approved id`);
  }
  for (const id of [0, 39, 47]) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, catalogs.groups['6'].rows[id].dsc, `i/RDI6_touch#${id} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, id), `i/RDI6_touch#${id} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B321'), `i/RDI6_touch#${id} approved id`);
  }
  assert.equal(overrides['i/RDI6_touch'][47].approvedId, 'ROP1-B294 + ROP1-B321', 'kw47 combined id');
});
