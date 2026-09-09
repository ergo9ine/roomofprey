/**
 * Approved ROP1-B364 (S20-03): dependent and unit nouns.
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

const DIALOGUE = [[20,38,"..이건 말도 안돼... 이제 우리들 뿐이야?..","..이건 말도 안 돼... 이제 우리들뿐이야?.."],[1,33,"아, 쪼만한게 디게 무겁네, 놓쳐서 미안타.","아, 쪼만한 게 디게 무겁네, 놓쳐서 미안타."],[30,12,"..2층을 이야기하는게 아닐까요?","..2층을 이야기하는 게 아닐까요?"],[50,96,"나올 때 권총하고 실탄을 좀 챙겨서 나오는거였는데..","나올 때 권총하고 실탄을 좀 챙겨서 나오는 거였는데.."],[51,55,"원하는게 이런건가!!?","원하는 게 이런 건가!!?"],[115,16,"}승아의 비명 소리다. 저쪽 방에 무슨 일이 생기고 있는게 분명하다.","}승아의 비명 소리다. 저쪽 방에 무슨 일이 생기고 있는 게 분명하다."],[19,41,"급한대로 유리조각이라도 쑤셔 넣어봐!","급한 대로 유리조각이라도 쑤셔 넣어봐!"],[19,50,"급한대로 이거라도!!","급한 대로 이거라도!!"],[20,62,"..아마 생각하시는대로일 겁니다.","..아마 생각하시는 대로일 겁니다."],[102,75,"쳇, 좋을대로들 하라고. 난 불만 없으니. 난 맨 왼쪽 방을 쓰지.","쳇, 좋을 대로들 하라고. 난 불만 없으니. 난 맨 왼쪽 방을 쓰지."],[108,74,"}그대로 상대에게 돌진했다. 팔을 들어 막는 상대를 밀치며 닥치는대로 찔러 넣었다.&","}그대로 상대에게 돌진했다. 팔을 들어 막는 상대를 밀치며 닥치는 대로 찔러 넣었다.&"],[12,58,"중대에 들어온 신병이 가정사정때문에 비실비실하는 꼴을 못 보겠더군.","중대에 들어온 신병이 가정사정 때문에 비실비실하는 꼴을 못 보겠더군."],[102,58,"..말소리때문에 시끄러워 잘 수가 없군요. 좀 조용히 해 줘요.","..말소리 때문에 시끄러워 잘 수가 없군요. 좀 조용히 해 줘요."],[109,112,"나는 다리의 통증때문에 증상이 약하게 나타나는지도 몰라.","나는 다리의 통증 때문에 증상이 약하게 나타나는지도 몰라."],[104,16,"...아무 일도 없었어요, 개미새끼 한마리도 다가오지 않았다구요!","...아무 일도 없었어요, 개미새끼 한 마리도 다가오지 않았다구요!"],[32,44,"}무열씨는 황급히 스위치를 다시 올리려 했지만 쉽지 않은듯 허둥거렸다.&","}무열씨는 황급히 스위치를 다시 올리려 했지만 쉽지 않은 듯 허둥거렸다.&"],[51,78,"크으으흐흐으..복수할테다!!!","크으으흐흐으..복수할 테다!!!"],[4,23,"요 몇 개월이 가장 바빴다. 어서 끝내야 된다. 이런소리를 입에 붙이고 살던 양반인데 말이지.","요 몇 개월이 가장 바빴다. 어서 끝내야 된다. 이런 소리를 입에 붙이고 살던 양반인데 말이지."],[4,72,"그런식으로 하다 고장나는 건 아니겠지?","그런 식으로 하다 고장나는 건 아니겠지?"],[47,23,"{이런식으로 하시면 못들어 오시지 말입니다?&","{이런 식으로 하시면 못 들어오시지 말입니다?&"],[31,112,"이런곳일수록 더 들어가고 싶은 법이지.","이런 곳일수록 더 들어가고 싶은 법이지."],[5,21,"}무열씨가 다시 한걸음 다가가며 말을 이었다.&","}무열씨가 다시 한 걸음 다가가며 말을 이었다.&"]];
const KEYWORDS = [[50,"}주환의 근황;[5층 복도]&;주환씨는 지난 몇달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.","}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다."]];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B364 (S20-03): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B364 (S20-03): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B364 (S20-03): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B364 (S20-03): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B364 (S20-03): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B364 (S20-03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B364'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B364'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B364'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B364'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B364 (S20-03): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const marker = '// Approved ROP1-B364 (S20-03):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-03): merged dialogue entries carry local B364 markers.
  const lines = textSrc.split('\n');
  const findBlock = (mapId, textId) => {
    const i = lines.findIndex((l, idx) => l.includes(`mapId: ${mapId},`) && lines[idx + 1]?.includes(`textId: ${textId},`));
    assert.ok(i >= 0, `map ${mapId}:${textId} entry found`);
    return lines.slice(i, i + 12).join('\n');
  };
  assert.ok(findBlock(20, 38).includes(`// Approved ROP1-B364 (S20-03):`), '20:38 carries local B364 marker');
  assert.ok(findBlock(51, 55).includes(`// Approved ROP1-B364 (S20-03):`), '51:55 carries local B364 marker');
  assert.ok(findBlock(47, 23).includes(`// Approved ROP1-B364 (S20-03):`), '47:23 carries local B364 marker');
  // Group comment names the joined source 한마리도, not the spaced form.
  assert.ok(textSrc.includes('한마리도->한 마리도'), 'group comment names 한마리도->한 마리도');
  assert.ok(!textSrc.includes('한 마리도->한 마리도'), 'group comment no longer uses spaced source');
});

test('ROP1-B364 (S20-03): keyword 50 matches only the full shipped description', () => {
  // Negative same-ID test: an alternate valid row 50 containing the
  // 몇달간 fragment must stay verbatim (KeywordData_getDsc 0x4a840).
  const alt = JSON.parse(JSON.stringify(raw));
  alt.groups['6'].rows[50].dsc = '다른 몇달간';
  const altCatalogs = loadCatalogs(alt);
  assert.equal(getKeywordDsc(altCatalogs, 50), '다른 몇달간', 'alternate row 50 stays verbatim');
  // Positive: the shipped row still serves the approved spelling.
  assert.equal(getKeywordDsc(catalogs, 50), '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.');
});
