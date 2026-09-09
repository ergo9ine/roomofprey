/**
 * Approved ROP1-B366 (S20-05): compound spacing.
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

const DIALOGUE = [[28,13,"..아무리봐도 날 한번 열어줍쇼 하고 있는 것 같지?","..아무리 봐도 날 한번 열어줍쇼 하고 있는 것 같지?"],[109,116,"그래도 칼질 안한게 어디야, 너무 신경쓰지 말게.","그래도 칼질 안 한 게 어디야, 너무 신경 쓰지 말게."],[22,27,"}전등을 켜고 칠흑같은 어둠속으로 향했다.&","}전등을 켜고 칠흑 같은 어둠 속으로 향했다.&"],[22,34,"}불을 밝힌 채 칠흑같은 어둠속으로 향했다.&","}불을 밝힌 채 칠흑 같은 어둠 속으로 향했다.&"],[51,195,"}지애씨(의 모습을 한 썬님)의 주변에서 심상치않은 오오라가 피어올랐다.&","}지애씨(의 모습을 한 썬님)의 주변에서 심상치 않은 오오라가 피어올랐다.&"],[28,17,"}그러자 작은 물체가 서랍안에서 부딪혀 소리를 냈다.&","}그러자 작은 물체가 서랍 안에서 부딪혀 소리를 냈다.&"],[30,8,"}[지나온 어둠속으로 돌아가라]고 쓰여 있다.&","}[지나온 어둠 속으로 돌아가라]고 쓰여 있다.&"],[30,15,"지나온 어둠속으로 돌아가라, 검은 물 밑으로...","지나온 어둠 속으로 돌아가라, 검은 물 밑으로..."],[33,92,"}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&","}그림자가 한 발짝 다가오며 어둠 속에서 모습을 드러냈다.&"],[116,1,"}그림자가 한 발짝 다가오며 어둠속에서 모습을 드러냈다.&","}그림자가 한 발짝 다가오며 어둠 속에서 모습을 드러냈다.&"],[107,22,"}마지막으로 승아의 얼굴을 떠올리고, 끝없는 어둠속으로 빠져 들어갔다.","}마지막으로 승아의 얼굴을 떠올리고, 끝없는 어둠 속으로 빠져 들어갔다."],[109,66,"}어둠속에서 뚜렷이 보이는 그녀의 공허한 눈동자.&","}어둠 속에서 뚜렷이 보이는 그녀의 공허한 눈동자.&"],[118,88,"..[난 죽지않아].","..[난 죽지 않아]."],[4,73,"다른 방법 있어요? 초치는 소리 하지말고 가만히 있어 봐요!","다른 방법 있어요? 초치는 소리 하지 말고 가만히 있어 봐요!"],[50,76,"{거기 너! 자꾸 툴툴거리지마!!&","{거기 너! 자꾸 툴툴거리지 마!!&"],[50,152,"이런 쓸데없는 걸 시스템 정보로 출력하지마!!?","이런 쓸데없는 걸 시스템 정보로 출력하지 마!!?"],[51,9,"}...쌍심지같은것까지 효과로 보여주지마...&","}...쌍심지 같은 것까지 효과로 보여주지 마...&"],[108,8,"진정해! 놈의 수작에 말려들지마!","진정해! 놈의 수작에 말려들지 마!"],[118,80,"하지마!","하지 마!"],[118,81,"하지마?","하지 마?"],[118,96,"}...무열씨 얼굴로 그런 애교 떨지마..&","}...무열씨 얼굴로 그런 애교 떨지 마..&"],[47,20,"슬슬 짜증나는데 대성박력으로 암호 복창 못하겠어?","슬슬 짜증 나는데 대성박력으로 암호 복창 못하겠어?"],[50,135,"이 방에 들어온 이후로 지금껏 충분히 유치했는데 이제와서 뭔 소리야.&","이 방에 들어온 이후로 지금껏 충분히 유치했는데 이제 와서 뭔 소리야.&"]];
const KEYWORDS = [[75,"}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠속으로 돌아가라 - 검은 물 밑으로] 라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯 한데 [검은 물 밑으로]는 무엇일까?","}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠 속으로 돌아가라 - 검은 물 밑으로]라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯한데 [검은 물 밑으로]는 무엇일까?"]];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B366 (S20-05): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B366 (S20-05): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B366 (S20-05): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B366 (S20-05): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B366 (S20-05): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B366 (S20-05): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B366'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B366'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B366'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B366'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B366 (S20-05): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const marker = '// Approved ROP1-B366 (S20-05):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-05): merged dialogue entries carry local B366 markers.
  const lines = textSrc.split('\n');
  const findBlock = (mapId, textId) => {
    const i = lines.findIndex((l, idx) => l.includes(`mapId: ${mapId},`) && lines[idx + 1]?.includes(`textId: ${textId},`));
    assert.ok(i >= 0, `map ${mapId}:${textId} entry found`);
    return lines.slice(i, i + 12).join('\n');
  };
  for (const [mapId, textId] of [[22, 27], [22, 34], [51, 9], [109, 116]]) {
    assert.ok(findBlock(mapId, textId).includes(`// Approved ROP1-B366 (S20-05):`), `${mapId}:${textId} carries local B366 marker`);
  }
});

test('ROP1-B366 (S20-05): keyword 75 requires the exact raw description', () => {
  // Boundary: alternate rows keep B320 (듯 한데->듯한데) but not B366 (어둠속).
  const alt = JSON.parse(JSON.stringify(raw));
  alt.groups['6'].rows[75].dsc = '다른 어둠속에서';
  const altCatalogs = loadCatalogs(alt);
  assert.equal(getKeywordDsc(altCatalogs, 75), '다른 어둠속에서', 'alternate row 75 keeps 어둠속');
  const alt2 = JSON.parse(JSON.stringify(raw));
  alt2.groups['6'].rows[75].dsc = '다른 어둠속에서 듣던 듯 한데 sprake';
  const alt2Catalogs = loadCatalogs(alt2);
  assert.equal(getKeywordDsc(alt2Catalogs, 75), '다른 어둠속에서 듣던 듯한데 sprake', 'B320 still applies to alternate rows');
  // Positive: the shipped row serves all three approved spellings
  // (B366 어둠 속, B320 듯한데, and ROP1-B388 '] 라고' -> ']라고').
  assert.equal(getKeywordDsc(catalogs, 75), '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠 속으로 돌아가라 - 검은 물 밑으로]라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯한데 [검은 물 밑으로]는 무엇일까?');
});
