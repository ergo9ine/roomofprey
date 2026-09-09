/**
 * Approved ROP1-B369 (S20-V02): numeral spacing.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) and KeywordData_getDsc
 * 0x4a840 (via CSV_getText 0x4a7a4), ItemData_getName 0x4a8cc /
 * ItemData_getDsc 0x4a8b8 and CharListInfo_getDsc 0x4a868 serve the
 * shipped text verbatim through EventMgr_setTextBox 0x36b9c /
 * KeywrodDscMenu_drawText 0x4be0c. The port serves the standard
 * spelling for exactly those ids (src/render/text.js,
 * src/resources/catalogs.js), keeping the drawn pages/lines.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import {
  loadCatalogs, getKeywordDsc, getItemName, getItemDsc, getCharacterDsc,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createCharacterDetail } from '../src/ui/native-secondary-menu.js';
import { describePopup } from '../src/ui/panels.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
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
const fallbackDims = Object.values(imageDimensions)[0];
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = fallbackDims;
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawName = (id) => raw.groups['0'].rows[id].name;
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;
const rawChar = (id) => raw.groups['5'].rows[id].dsc;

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
function keywordShape(text) {
  const laid = textModule.layoutText(text, { font, width: 177, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}
function detailShape(text) {
  const laid = textModule.layoutText(text, { font, width: 218, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}

const DIALOGUE = [[116,43,"}범인은 우리가 모르는 제 3자임이 분명하다.&","}범인은 우리가 모르는 제3자임이 분명하다.&"],[116,44,"범인은.. 제 3자다. 당신은 우리가 알지 못하는 사람이야.","범인은.. 제3자다. 당신은 우리가 알지 못하는 사람이야."],[116,173,"공범은..우리가 모르는 제 3의 인물이다.","공범은..우리가 모르는 제3의 인물이다."],[117,98,"처음에 발견했던 주환의 시체 기억나나? 그게 바로 제 3의 인물. 두번째 공범이지.","처음에 발견했던 주환의 시체 기억나나? 그게 바로 제3의 인물. 두 번째 공범이지."],[117,104,"우린 제 3의 인물을 발견하고 김주환이 죽었다고 생각했지.","우린 제3의 인물을 발견하고 김주환이 죽었다고 생각했지."],[21,34,"}수조 안에는 작은 물고기 수 십 마리가 헤엄치고 있다.&","}수조 안에는 작은 물고기 수십 마리가 헤엄치고 있다.&"],[21,45,"}수조 안에 물고기 수 십 마리가 헤엄치고 있다.&","}수조 안에 물고기 수십 마리가 헤엄치고 있다.&"]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B369 (S20-V02): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.equal(served, standard, `map ${mapId}:${textId} serves corrected`);
    assert.equal(textModule.approvedOpeningText(shipped), standard, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped`);
  }
});

test('ROP1-B369 (S20-V02): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of DIALOGUE) {
    const after = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(after.pages, before.pages, `map ${mapId}:${textId} pages unchanged`);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const afterTotal = after.lines.reduce((a, b) => a + b, 0);
    assert.ok(afterTotal <= beforeTotal, `map ${mapId}:${textId} adds no line`);
    const beforeTexts = before.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    const afterTexts = after.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    afterTexts.forEach((text, i) => {
      const wasPunct = beforeTexts[i] && beforeTexts[i].length > 0 && '.,!?;:'.includes(beforeTexts[i][0]);
      const isPunct = text.length > 0 && '.,!?;:'.includes(text[0]);
      assert.ok(!isPunct || wasPunct, `map ${mapId}:${textId} no new punct-start line`);
    });

  }
});

test('ROP1-B369 (S20-V02): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B369 (S20-V02): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B369 (S20-V02): item and character rows serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of ITEM_NAMES) {
    assert.equal(rawName(id), shipped, `item ${id} raw name`);
    assert.equal(getItemName(catalogs, id), standard, `item ${id} serves corrected name`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.subject, standard, `item ${id} popup serves corrected name`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} name shape unchanged`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    assert.equal(rawDsc(id), shipped, `item ${id} raw dsc`);
    assert.equal(getItemDsc(catalogs, id), standard, `item ${id} serves corrected dsc`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.text, standard, `item ${id} popup serves corrected dsc`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} dsc shape unchanged`);
  }
  for (const [id, shipped, standard] of CHARS) {
    assert.equal(rawChar(id), shipped, `char ${id} raw`);
    assert.equal(getCharacterDsc(catalogs, id), standard, `char ${id} serves corrected`);
    const detail = createCharacterDetail({ row: id, catalogs });
    assert.equal(detail.dsc, standard, `char ${id} page serves corrected`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `char ${id} shape unchanged`);
  }
});

test('ROP1-B369 (S20-V02): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B369'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B369'), `i/RDI6_touch#${id} approved id`);
  }
  for (const [id, shipped, standard] of ITEM_NAMES) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B369'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B369'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B369 (S20-V02): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const marker = '// Approved ROP1-B369 (S20-V02):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-V02): merged 117:98 carries its own local B369 marker.
  const lines = textSrc.split('\n');
  const i = lines.findIndex((l, idx) => l.includes('mapId: 117,') && lines[idx + 1]?.includes('textId: 98,'));
  assert.ok(i >= 0, 'map 117:98 entry found');
  const block = lines.slice(i, i + 12).join('\n');
  assert.ok(block.includes("// Approved ROP1-B369 (S20-V02):"), '117:98 carries local B369 marker');
  assert.ok(lines.slice(i, i + 12).some((l) => l.includes('제 3의 인물') && l.includes('제3의 인물')), '117:98 제3의 인물 fix present');
  // Group comment maps the shipped spaced form to the joined standard form.
  assert.ok(textSrc.includes('제 3의 인물->제3의 인물'), 'group comment names 제 3의 인물->제3의 인물');
});
