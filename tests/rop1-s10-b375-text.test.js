/**
 * Approved ROP1-B375 (S10-V04): choice-adjacent spacing slips.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves the shipped strings verbatim. The port serves the
 * standard spacing for exactly those ids (src/render/text.js), keeping
 * the drawn pages/lines:
 *  - 50:30 '성격나쁜' -> '성격 나쁜' (extends the ROP1-B321
 *    '궁금해 하는' entry on the same line),
 *  - 10:18 '밑도끝도' -> '밑도 끝도',
 *  - 0:96 '보기드문' -> '보기 드문', '정신나간' -> '정신 나간',
 *  - 24:72 '자 들' -> '자들',
 *  - 101:42 '시간동안' -> '시간 동안',
 *  - 33:85 '모른다고 밖에' -> '모른다고밖에',
 *  - 101:53 '도망 갔겠지' -> '도망갔겠지'.
 * 31:112 is already corrected by ROP1-B364 ('이런곳' -> '이런 곳') and
 * is skipped. 17:61 and 31:114 are left as shipped: spacing them would
 * wrap the box to an extra line starting with punctuation ('?' / '.').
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
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id) => ({
  ...imageById.get(id),
  index: rpt1Record.imageIds.indexOf(id),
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

const LINES = [
  [50, 30, '{이런 성격나쁜 중년에 대해 궁금해 하는 사람도 있다니 놀라울 따름이네요.&', '{이런 성격 나쁜 중년에 대해 궁금해하는 사람도 있다니 놀라울 따름이네요.&'],
  [10, 18, '}밑도끝도 없이 이거라니 무엇을..?&', '}밑도 끝도 없이 이거라니 무엇을..?&'],
  [0, 96, '..이거, 요즘 세상에 보기드문 정신나간 자식 아냐!', '..이거, 요즘 세상에 보기 드문 정신 나간 자식 아냐!'],
  [24, 72, '}..이미 죽은 자 들 안에 범인이 있을지 모른다는 생각을 했다.&', '}..이미 죽은 자들 안에 범인이 있을지 모른다는 생각을 했다.&'],
  [101, 42, '}길지 않은 시간동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&', '}길지 않은 시간 동안 덩치 큰 주환씨를 해치려면 더 빠른 방법이 있었을 것이다.&'],
  [33, 85, '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&', '}분하지만 아무것도 모른다고밖에 말할 수 없었다.&'],
  [101, 53, '어딜 가긴, 어디론가 도망 갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!', '어딜 가긴, 어디론가 도망갔겠지. 저 앞의 방도 있고 비밀통로도 있을지 알게 뭐야!'],
];
// Layout rule left-outs (see header): [mapId, textId, shipped, corrected candidate].
const LEFT_OUT = [
  [17, 61, '}잠깐, 뭐가 지금 어떻게 되고 있는거야?&', '}잠깐, 뭐가 지금 어떻게 되고 있는 거야?&'],
  [31, 114, '}모두 입모아 [즐쳐드셈!]이라고 외쳤다.&', '}모두 입 모아 [즐쳐드셈!]이라고 외쳤다.&'],
];

test('ROP1-B375 (S10-V04): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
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

test('ROP1-B375 (S10-V04): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of LINES) {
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

test('ROP1-B375 (S10-V04): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of LINES) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B375 (S10-V04): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of LINES) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B375'), `${bank}#${textId} approved id`);
  }
});

test('ROP1-B375 (S10-V04): 31:112 stays the ROP1-B364 correction (skipped)', () => {
  const shipped = mapText(31, 112);
  assert.equal(shipped, '이런곳일수록 더 들어가고 싶은 법이지.', 'map 31:112 ships raw');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 31, textId: 112 }),
    '이런 곳일수록 더 들어가고 싶은 법이지.', 'map 31:112 keeps the ROP1-B364 correction');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_31']?.[112];
  assert.ok(o, 'mf/_FILE_M_31#112 must be declared');
  assert.equal(o.approvedId, 'ROP1-B364', 'mf/_FILE_M_31#112 still approved by ROP1-B364 only');
});

test('ROP1-B375 (S10-V04): layout-rule left-outs keep shipped text', () => {
  for (const [mapId, textId, shipped, candidate] of LEFT_OUT) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} keeps shipped (layout rule)`);
    const before = layoutShape(shipped, mapId, textId, 2);
    const cand = layoutShape(candidate, mapId, textId, 2);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const candTotal = cand.lines.reduce((a, b) => a + b, 0);
    assert.ok(candTotal > beforeTotal, `map ${mapId}:${textId} candidate would add a line (left out)`);
  }
});

test('ROP1-B375 (S10-V04): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  assert.ok(textSrc.includes('// Approved ROP1-B375 (S10-V04):'), 'marker present in text.js');
  const linesSrc = textSrc.split('\n');
  const i = linesSrc.findIndex((l, idx) => l.includes('mapId: 50,') && linesSrc[idx + 1]?.includes('textId: 30,'));
  assert.ok(i >= 0, 'map 50:30 entry found');
  const block = linesSrc.slice(i, i + 12).join('\n');
  assert.ok(block.includes('// Approved ROP1-B375 (S10-V04):'), '50:30 carries local B375 marker');
});
