/**
 * Approved ROP1-B319 (S20-05, round 28): dependent/unit nouns joined
 * or split against the standard.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280, CSV_getText 0x4a7a4 and MiniGame_DrawPopUp 0x5390c serve
 * shipped text verbatim. The port serves the standard spacing for
 * exactly the approved ids (map dialogue via APPROVED_OPENING_TEXT,
 * ending/keyword rows via catalogs.js getters, minigame 16 via
 * constants.js). A box that would add lines/pages or push
 * punctuation to a line start is left as shipped (measured at
 * production geometry: dialogue 218x3, keyword 177, char 218x3,
 * minigame popup 85). Map 50 #31 removes a line with both joins
 * together and no punctuation line start, so it is applied.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession, APPROVED_CHOICE_LABEL_CORRECTIONS } from '../src/game/vm.js';
import { choiceRequestFor } from '../src/game/native-choice-host.js';
import { createNativeChoice, CHOICE_WIDE_B } from '../src/ui/native-choice.js';
import { buildNativeChoicePlan } from '../src/render/native-choice.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { layoutMiniPopupText } from '../src/minigames/popup.js';
import { INSTRUCTION_TEXTS, instructionFor } from '../src/minigames/constants.js';
import {
  loadCatalogs, getEndingDsc, getKeywordDsc, getKeywordSubject,
} from '../src/resources/catalogs.js';
import { createKeywordDetail, createEndingDetail } from '../src/ui/native-secondary-menu.js';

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
/** [mapId, textId, shipped fragment, standard fragment] (one row per noun). */
const B319 = [
  [102, 31, '할거야', '할 거야'], [103, 45, '질때까지', '질 때까지'],
  [1, 72, '운건데', '운 건데'], [50, 35, '어느정도', '어느 정도'],
  [50, 11, '그정도', '그 정도'], [12, 68, '이럴수가', '이럴 수가'],
  [50, 44, '이럴수가', '이럴 수가'], [50, 44, '한건데', '한 건데'],
  [112, 61, '그럴수가', '그럴 수가'], [4, 26, '갈때까지', '갈 때까지'],
  [16, 16, '을때부터', '을 때부터'], [16, 19, '을때', '을 때'],
  [24, 7, '을때까지', '을 때까지'], [24, 7, '할텐데', '할 텐데'],
  [24, 88, '럴때일수록', '럴 때일수록'], [102, 72, '울때까지', '울 때까지'],
  [104, 24, '할때', '할 때'], [109, 95, '을때는', '을 때는'],
  [116, 7, '설때', '설 때'], [2, 26, '너나할것', '너나 할 것'],
  [3, 52, '다른것', '다른 것'], [3, 98, '이런것', '이런 것'],
  [51, 9, '같은것', '같은 것'], [116, 118, '그런것', '그런 것'],
  [118, 90, '놀랄것', '놀랄 것'], [50, 58, '나올줄', '나올 줄'],
  [1, 10, '는거야', '는 거야'], [1, 46, '질거라', '질 거라'],
  [1, 46, '이정도', '이 정도'], [3, 26, '린거야', '린 거야'],
  [3, 36, '을거야', '을 거야'], [4, 2, '는거지', '는 거지'],
  [4, 5, '된거지', '된 거지'], [4, 87, '런거다', '런 거다'],
  [7, 0, '는거야', '는 거야'], [7, 28, '은거예요', '은 거예요'],
  [7, 46, '는거예요', '는 거예요'], [7, 46, '들어올릴테니', '들어올릴 테니'],
  [9, 50, '는거지', '는 거지'], [13, 16, '는거야', '는 거야'],
  [13, 27, '인거야', '인 거야'],
  [16, 10, '은거죠', '은 거죠'], [16, 13, '는거지', '는 거지'],
  [16, 45, '는거니', '는 거니'],
  [18, 4, '일거라', '일 거라'], [19, 33, '을거야', '을 거야'],
  [19, 33, '어느정도', '어느 정도'], [20, 1, '는거야', '는 거야'],
  [21, 30, '한건가', '한 건가'], [21, 50, '을거예요', '을 거예요'],
  [22, 7, '을거라', '을 거라'], [22, 17, '쁠거야', '쁠 거야'],
  [22, 26, '할거라', '할 거라'], [26, 59, '온거지', '온 거지'],
  [30, 4, '는건가', '는 건가'], [32, 23, '는거야', '는 거야'],
  [33, 46, '한거야', '한 거야'], [50, 128, '들거야', '들 거야'],
  [51, 55, '런건가', '런 건가'], [51, 61, '린거야', '린 거야'],
  [51, 68, '말거예요', '말 거예요'], [51, 102, '할거라', '할 거라'],
  [101, 43, '을거야', '을 거야'], [102, 18, '을거라', '을 거라'],
  [107, 5, '는거야', '는 거야'], [112, 4, '는거야', '는 거야'],
  [114, 26, '는거야', '는 거야'], [116, 78, '을거야', '을 거야'],
  [116, 163, '한거야', '한 거야'], [117, 109, '린거야', '린 거야'],
  [118, 10, '는거야', '는 거야'], [118, 34, '는거지', '는 거지'],
  [118, 41, '인거야', '인 거야'], [118, 47, '는거야', '는 거야'],
  [118, 49, '는거예요', '는 거예요'], [118, 51, '는거예요', '는 거예요'],
  [118, 32, '있는거예요', '있는 거예요'],
  [112, 66, '는거죠', '는 거죠'], [0, 36, '두번째', '두 번째'],
  [5, 46, '첫번째', '첫 번째'], [9, 0, '두번째', '두 번째'],
  [12, 55, '다섯번째', '다섯 번째'], [12, 61, '다섯번째', '다섯 번째'],
  [51, 138, '첫번째', '첫 번째'], [100, 5, '첫번째', '첫 번째'],
  [102, 45, '두번째', '두 번째'], [102, 48, '두번째', '두 번째'],
  [102, 74, '두번째', '두 번째'], [102, 76, '두번째', '두 번째'],
  [109, 32, '첫번째', '첫 번째'], [117, 98, '두번째', '두 번째'],
  [1, 55, '어느정도', '어느 정도'], [1, 55, '할텐데', '할 텐데'],
  [3, 15, '이정도', '이 정도'], [4, 70, '이정도', '이 정도'],
  [7, 48, '어느정도', '어느 정도'], [16, 54, '이정도', '이 정도'],
  [18, 20, '아래정도', '아래 정도'], [19, 40, '어느정도', '어느 정도'],
  [28, 23, '절반정도', '절반 정도'], [50, 43, '무서울정도', '무서울 정도'],
  [50, 45, '이정도', '이 정도'], [103, 11, '어느정도', '어느 정도'],
  [1, 36, '할테니', '할 테니'], [102, 38, '할텐데', '할 텐데'],
  [103, 33, '않았을텐데', '않았을 텐데'], [104, 53, '보았을텐데', '보았을 텐데'],
  [16, 35, '있을텐데', '있을 텐데'], [24, 11, '말테니', '말 테니'],
  [118, 66, '할테니', '할 테니'], [18, 2, '걸테지', '걸 테지'],
  [51, 7, '수 밖에', '수밖에'],
  [101, 14, '수 밖에', '수밖에'], [116, 105, '수 밖에', '수밖에'],
  [118, 61, '수 밖에', '수밖에'], [1, 5, '진행중인', '진행 중인'],
  [9, 55, '심증 뿐,', '심증뿐,'],
  [18, 6, '허강민 뿐', '허강민뿐'], [20, 42, '셋 뿐', '셋뿐'],
  [112, 47, '심증 뿐', '심증뿐'],
  [51, 107, '린거라', '린 거라'], [51, 111, '된거야', '된 거야'],
  [51, 118, '진거야', '진 거야'], [51, 123, '할거야', '할 거야'],
  [51, 184, '싼거야', '싼 거야'], [51, 206, '간거야', '간 거야'],
  [102, 49, '닐거야', '닐 거야'], [104, 58, '는걸까', '는 걸까'],
  [108, 34, '간거야', '간 거야'], [109, 59, '른건가', '른 건가'],
  [109, 60, '된거야', '된 거야'], [109, 89, '른건가', '른 건가'],
  [109, 93, '런거야', '런 거야'], [110, 34, '될거야', '될 거야'],
  [114, 34, '된걸까', '된 걸까'], [116, 137, '할거지', '할 거지'],
  [118, 2, '닌거같', '닌 거 같'], [118, 69, '할거면', '할 거면'],
  [22, 24, '필요해질 지 모', '필요해질지 모'], [33, 60, '시도할 지 모', '시도할지 모'],
  [7, 16, '다섯개의', '다섯 개의'], [117, 51, '한명은', '한 명은'],
  [0, 10, '일행중에', '일행 중에'], [24, 26, '셋중에', '셋 중에'],
  [116, 7, '할거지', '할 거지'],
  [50, 31, '두 개 뿐', '두 개뿐'], [50, 31, '수 밖', '수밖'],
];
const B319_LEFT = [
  [50, 8, '드릴수도'], [115, 9, '이럴수가'], [2, 37, '는거야'],
  [13, 31, '인거야'], [17, 61, '는거야'],
  // Map 20:38 '우리들 뿐' is corrected under ROP1-B364 (with ROP1-B363).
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

test('ROP1-B319 (S20-05): dependent-noun spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B319) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Left as shipped (layout): each keeps the shipped fragment through pack 1.
  for (const [mapId, textId, word] of B319_LEFT) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B319 (S20-05): production path keeps every dialogue box within its lines', () => {
  const seen = new Set();
  for (const [mapId, textId] of B319.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (key === '50:31') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Map 50 #31: both joins together remove a line (3 -> 2) with no
  // punctuation line start; the review proved either join alone does
  // not reach the 2-line shape.
  {
    const shipped = mapText(50, 31);
    const before = textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId: 2, mapId: 50, textId: 31,
    });
    const after = textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId: 1, mapId: 50, textId: 31,
    });
    const lineTexts = (laid) => laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    assert.deepEqual(lineTexts(before), [
      '하긴, 선택지가 두 개 뿐이니 이거 아니',
      '면 저걸 택할 수 밖엔 없었겠지요. 하하',
      '하.',
    ], 'map 50:31 shipped 3 lines');
    assert.deepEqual(lineTexts(after), [
      '하긴, 선택지가 두 개뿐이니 이거 아니면',
      '저걸 택할 수밖엔 없었겠지요. 하하하.',
    ], 'map 50:31 serves 2 lines');
    for (const line of lineTexts(after)) {
      assert.ok(!'.,!?;:'.includes(line[0]), 'map 50:31 no punctuation line start');
    }
  }
  // Left-as-shipped strings are still reachable through the session.
  for (const [mapId, textId] of B319_LEFT.map(([m, t]) => [m, t])) {
    const fresh = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    fresh.loadMap(mapId);
    assert.equal(fresh.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
  }
});

test('ROP1-B319 (S20-05): catalog rows and minigame 16 serve standard spacing', () => {
  assert.ok(getEndingDsc(catalogs, 1).includes('두 번째'), 'ending 1 serves 두 번째');
  assert.ok(!getEndingDsc(catalogs, 1).includes('두번째'), 'ending 1 drops 두번째');
  assert.ok(getKeywordDsc(catalogs, 8).includes('진행 중인'), 'kw8 serves 진행 중인');
  assert.ok(!getKeywordDsc(catalogs, 8).includes('진행중인'), 'kw8 drops 진행중인');
  // Keyword 42: subject and page heading together (B265 rule).
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.ok(getKeywordDsc(catalogs, 42).startsWith('}두 사람의 죽음;'), 'kw42 heading follows subject');
  assert.ok(getKeywordDsc(catalogs, 42).includes('수수께끼의 방'), 'kw42 body unchanged apart from 두사람 and 천장');
  assert.ok(getKeywordDsc(catalogs, 42).includes('천장에 깔려'), 'kw42 body serves 천장 (ROP1-B336)');
  assert.ok(!getKeywordDsc(catalogs, 42).includes('천정'), 'kw42 drops 천정 (ROP1-B336)');
  // Keyword 34: '취침 전' (ROP1-B388) is served; '다섯번째' stays as
  // shipped (keyword page at 177 would gain a line, the added line
  // starting with '.') — same layout holding as before.
  // Whole-row equality: only '취침전' -> '취침 전' over the shipped row.
  const raw34 = readAssetJson('catalogs').groups['6'].rows[34].dsc;
  const expected34 = raw34.replaceAll('취침전', '취침 전');
  assert.equal(getKeywordDsc(catalogs, 34), expected34, 'kw34 whole row serves 취침 전 only');
  assert.ok(getKeywordDsc(catalogs, 34).includes('[취침 전 점호를 다시 실시하라]'), 'kw34 serves 취침 전');
  assert.ok(getKeywordDsc(catalogs, 34).includes('[다섯번째 침상]'), 'kw34 keeps 다섯번째 (layout)');
  assert.ok(!getKeywordDsc(catalogs, 34).includes('취침전'), 'kw34 drops 취침전');
  // Production paths: ending detail and keyword detail.
  const ending = createEndingDetail({ id: 1, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending.text.includes('두 번째'), 'ending 1 page serves 두 번째');
  const detail = createKeywordDetail({ id: 42, keywordState: 2, catalogs, category: 1 });
  assert.equal(detail.subject, '두 사람의 죽음', 'kw42 page serves 두 사람');
  assert.ok(detail.text.startsWith('}두 사람의 죽음;'), 'kw42 page heading follows subject');
  // Minigame 16 popup keeps its rows at width 85.
  assert.equal(INSTRUCTION_TEXTS[16], '세 자리 숫자로 된 암호를 입력하라', 'minigame 16 serves 세 자리');
  assert.equal(instructionFor(4), '세 자리 숫자로 된 암호를 입력하라', 'lock instruction serves 세 자리');
  const mg = readAssetJson('minigames');
  const rows = (t) => new Set(layoutMiniPopupText(t, 0, 0, 85).map((g) => g.y)).size;
  assert.equal(rows(INSTRUCTION_TEXTS[16]), rows(mg.entries[16].text), 'minigame 16 popup rows unchanged');
});

test('ROP1-B319 (S20-05): SERVED_TEXT_OVERRIDES declare the map, catalog and minigame overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const keys = new Set(B319.map(([m, t]) => `${m}:${t}`));
  for (const key of keys) {
    const [mapId, textId] = key.split(':').map(Number);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B319'), `${bank}#${textId} approved id`);
  }
  for (const [bank, id, vfs, port] of [
    ['i/RDI1', 1, catalogs.groups['1'].rows[1].dsc, getEndingDsc(catalogs, 1)],
    ['i/RDI6_touch', 8, catalogs.groups['6'].rows[8].dsc, getKeywordDsc(catalogs, 8)],
    ['i/RDI6_touch', 42, catalogs.groups['6'].rows[42].dsc, getKeywordDsc(catalogs, 42)],
  ]) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    // Keyword 42 also carries ROP1-B336 ('천정' -> '천장'); keyword 8
    // also carries ROP1-B388 ('단 한번이라도' -> '단 한 번이라도').
    const expectedId = id === 42 ? 'ROP1-B319 + ROP1-B336' : id === 8 ? 'ROP1-B319 + ROP1-B388' : 'ROP1-B319';
    assert.equal(o.approvedId, expectedId, `${bank}#${id} approved id`);
  }
  const mg = readAssetJson('minigames');
  const o = overrides['t/_T_M_TOUCH']?.[16];
  assert.ok(o, 't/_T_M_TOUCH#16 must be declared');
  assert.equal(o.vfs, mg.entries[16].text, 't/_T_M_TOUCH#16 vfs must equal minigames.json');
  assert.equal(o.port, INSTRUCTION_TEXTS[16], 't/_T_M_TOUCH#16 port must equal bundled constants');
  assert.equal(o.approvedId, 'ROP1-B319', 't/_T_M_TOUCH#16 approved id');
});

test('ROP1-B319 (S20-05): unlisted strings stay as shipped (no orphan overrides)', () => {
  // Map 33#85 was not in the dep-noun list; ROP1-B375 (S10-V04) now corrects
  // its spacing, so it left the unlisted set and is pinned under its new id.
  // 15#41 and 28#2 are corrected by ROP1-B353 (S09-V01).
  const shipped = mapText(33, 85);
  assert.equal(shipped, '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&', 'map 33:85 ships raw');
  const corrected = '}분하지만 아무것도 모른다고밖에 말할 수 없었다.&';
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 33, textId: 85 }), corrected,
    'map 33:85 serves ROP1-B375');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]?.['mf/_FILE_M_33']?.[85];
  assert.ok(o, 'mf/_FILE_M_33#85 must be declared');
  assert.equal(o.vfs, shipped, 'mf/_FILE_M_33#85 vfs');
  assert.equal(o.port, corrected, 'mf/_FILE_M_33#85 port');
  assert.ok(o.approvedId.includes('ROP1-B375'), 'mf/_FILE_M_33#85 approved id');
});

function runMap24ToSelect() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(24);
  const m24 = mapsJson.maps.find((m) => m.id === 24);
  session.funcQueue = [{ id: 6, pc: 0, instructions: session.decodeFunction(m24, 6) }];
  session.wait = null;
  session.dialogue = null;
  session.tick(50);
  for (let steps = 0; steps < 200; steps += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'select') return snap;
    if (snap.error) throw new Error(`map 24 select run halted: ${JSON.stringify(snap.error)}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'effect' || snap.wait === 'mapEffect' || snap.wait === 'blind'
      || snap.wait === 'camera' || snap.wait === 'animation' || snap.wait === 'yield') session.tick(500);
    else session.tick(50);
  }
  throw new Error('map 24 select run did not reach select');
}

test('ROP1-B319 (S20-05): choice option 24:26 serves the approved label on the production path', () => {
  // Native rule: the opcode 50 label is drawn by EventMgr_drawSelectBar
  // 0x3594c via EventMgr_getString 0x35280 at EventMgr_getSelectBarLine
  // 0x3564c (width B-14 = CHOICE_WIDE_B - 14), never through dialogue
  // layout; the port serves the approved correction from the VM seam.
  const snap = runMap24ToSelect();
  assert.equal(snap.select.opcode, 50, 'map 24 chunk 6 is opcode 50');
  assert.equal(snap.select.options[1].labelTextId, 26, 'option 1 is text 26');
  assert.equal(snap.select.options[1].labelText, '범인은 셋 중에', 'VM serves the approved label');
  const req = choiceRequestFor(snap);
  assert.equal(req.labels[1], '범인은 셋 중에', 'choiceRequestFor carries the approved label');
  const plan = buildNativeChoicePlan(createNativeChoice(req).snapshot());
  assert.equal(plan.rows[1].label, '범인은 셋 중에', 'native choice plan draws the approved label');
  assert.equal(plan.rows[1].lines.length, 1, 'approved label keeps 1 line in the 162px bar');
  assert.equal(plan.rows[1].text.width, CHOICE_WIDE_B - 14, 'choice bar text width is 162px');
  assert.deepEqual(plan.rows[1].lines, ['범인은 셋 중에'], 'choice bar line text');
});

test('ROP1-B319 (S20-05): choice-label declaration agrees with the dialogue table and overrides', () => {
  // One drift pin across the three records of the same correction: the
  // vm.js choice table, text.js APPROVED_OPENING_TEXT and SERVED_TEXT_OVERRIDES.
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B319');
  assert.equal(declared.length, 1, 'exactly one B319 choice-label correction is declared');
  assert.deepEqual({ ...declared[0] }, { mapId: 24, textId: 26, shipped: '범인은 셋중에', served: '범인은 셋 중에', approved: 'ROP1-B319' });
  const shipped = mapText(24, 26);
  assert.equal(shipped, declared[0].shipped, 'declared shipped equals the VFS string');
  assert.equal(textModule.approvedOpeningText(shipped, { packId: 1, mapId: 24, textId: 26 }), declared[0].served,
    'dialogue table serves the same corrected label');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_24']?.[26];
  assert.ok(o, 'mf/_FILE_M_24#26 must be declared');
  assert.equal(o.vfs, shipped, 'override vfs equals the shipped string');
  assert.equal(o.port, declared[0].served, 'override port equals the declared served string');
});
