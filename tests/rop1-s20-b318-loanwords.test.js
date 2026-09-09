/**
 * Approved ROP1-B318 (S20-04, round 28): non-standard loanwords.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280, CSV_getText 0x4a7a4 (ItemData_getName 0x4a8cc,
 * ItemData_getDsc 0x4a8b8, CharListInfo_getDsc 0x4a868,
 * KeywordData_getDsc 0x4a840) and MiniGame_DrawPopUp 0x5390c (via
 * getLinkedText on t/_T_M_TOUCH) all serve shipped text verbatim.
 * The port serves the standard spellings (캐비닛, 메시지, 블록, 리모컨,
 * 알코올, 도어록, 에어컨, 플래시, 콘셉트, 오마주, 달걀프라이, 사이코) for
 * exactly the approved ids: map dialogue via APPROVED_OPENING_TEXT,
 * items/characters/keywords via catalogs.js getters, minigame popups
 * via src/minigames/constants.js. Keyword 64 is unreachable in the
 * shipped APK (no op56(64,*)) and port-reachable via ROP1-B126; the
 * port corrects it there too. '도어록' with no space keeps every box,
 * including map 25 #31 (production layout 218/3 measured).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { layoutMiniPopupText } from '../src/minigames/popup.js';
import { INSTRUCTION_TEXTS, instructionFor, successTextFor } from '../src/minigames/constants.js';
import {
  loadCatalogs, getItemName, getItemDsc, getCharacterDsc, getKeywordDsc,
} from '../src/resources/catalogs.js';
import { describeTransfer, describePopup } from '../src/ui/panels.js';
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
const B318_MAPS = [
  [1, 34, '캐비넷', '캐비닛'], [1, 37, '캐비넷', '캐비닛'], [1, 57, '캐비넷', '캐비닛'],
  [1, 58, '캐비넷', '캐비닛'], [1, 63, '캐비넷', '캐비닛'],
  [5, 9, '캐비넷', '캐비닛'], [5, 14, '캐비넷', '캐비닛'], [5, 34, '캐비넷', '캐비닛'],
  [5, 75, '캐비넷', '캐비닛'], [5, 77, '캐비넷', '캐비닛'], [5, 78, '캐비넷', '캐비닛'],
  [5, 79, '캐비넷', '캐비닛'], [5, 82, '캐비넷', '캐비닛'], [5, 85, '캐비넷', '캐비닛'],
  [5, 91, '캐비넷', '캐비닛'], [5, 92, '캐비넷', '캐비닛'], [5, 95, '캐비넷', '캐비닛'],
  [5, 97, '캐비넷', '캐비닛'],
  [5, 102, '메세지', '메시지'], [5, 105, '메세지', '메시지'], [12, 42, '메세지', '메시지'],
  [19, 26, '메세지', '메시지'], [110, 23, '메세지', '메시지'],
  [20, 0, '블럭', '블록'], [20, 12, '블럭', '블록'],
  [30, 2, '리모콘', '리모컨'], [31, 35, '리모콘', '리모컨'], [31, 73, '리모콘', '리모컨'],
  [31, 90, '리모콘', '리모컨'], [31, 91, '리모콘', '리모컨'],
  [12, 22, '알콜', '알코올'], [12, 25, '알콜', '알코올'], [104, 46, '알콜', '알코올'],
  [118, 32, '에어콘', '에어컨'], [51, 11, '플래쉬', '플래시'],
  [51, 129, '컨셉', '콘셉트'], [50, 35, '오마쥬', '오마주'],
  [50, 11, '계란후라이', '달걀프라이'], [4, 19, '싸이코', '사이코'],
  [22, 48, '도어락', '도어록'], [25, 31, '도어락', '도어록'],
  [25, 37, '도어락', '도어록'], [25, 40, '도어락', '도어록'],
  [25, 42, '도어락', '도어록'], [26, 85, '도어락', '도어록'],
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

test('ROP1-B318 (S20-04): loanword corrections are scoped to Pack 1 and the exact map ids', () => {
  // Strings later extended by ROP1-B319/B320/B322/B358 carry more than this
  // fix, so the exact-equality pin only applies to the single-fix ids.
  const COMPOSED = new Set(['5:97', '26:85', '104:46', '51:11', '50:35', '50:11', '118:32', '20:12', '5:77', '5:14']);
  for (const [mapId, textId, oldWord, newWord] of B318_MAPS) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
  }
  // Map 25 string 31 now serves '도어록' (no space, same glyph count as
  // shipped '도어락'): 1 line at width 218, identical to shipped.
});

test('ROP1-B318 (S20-04): production path keeps every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B318_MAPS) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const before = layoutGlyphs(mapText(mapId, textId), mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B318 (S20-04): item, character and keyword rows serve standard spellings through catalogs', () => {
  // Item names reach every consumer (bag, popups, transfer list).
  for (const id of [49, 50]) {
    assert.equal(getItemName(catalogs, id), '리모컨', `item ${id} name serves 리모컨`);
    assert.ok(catalogs.groups['0'].rows[id].name.includes('리모콘'), `item ${id} raw keeps 리모콘`);
  }
  assert.equal(getItemDsc(catalogs, 48), '리모컨을 꺼내고 남은 비닐 뭉치', 'item 48 dsc serves 리모컨 (ROP1-B372 spacing)');
  assert.equal(getCharacterDsc(catalogs, 17), '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'char 17 serves 알코올 (ROP1-B372 spacing)');
  assert.equal(getCharacterDsc(catalogs, 18), '질식사. 알코올 중독자였을 가능성 있음.', 'char 18 serves 알코올');
  assert.ok(getKeywordDsc(catalogs, 64).includes('알코올중독'), 'kw64 serves 알코올중독');
  assert.ok(!getKeywordDsc(catalogs, 64).includes('알콜중독'), 'kw64 drops 알콜중독');
  // Production paths: transfer list, acquisition popup, keyword page.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(0);
  const snap = { ...session.snapshot(), inventory: [49] };
  const transfer = describeTransfer(snap, catalogs, { slot: 0 });
  assert.equal(transfer.name, '리모컨', 'transfer list serves 리모컨');
  const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: 49 } }, catalogs);
  assert.equal(popup.subject, '리모컨', 'acquisition popup serves 리모컨');
  assert.equal(popup.text, getItemDsc(catalogs, 49), 'acquisition popup serves item 49 dsc');
  const popup48 = describePopup({ wait: 'popup', popup: { type: 0, itemId: 48 } }, catalogs);
  assert.equal(popup48.text, '리모컨을 꺼내고 남은 비닐 뭉치', 'acquisition popup serves 리모컨 dsc for item 48');
  const detail = createKeywordDetail({ id: 64, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('알코올중독'), 'keyword 64 page serves 알코올중독');
  assert.ok(!detail.text.includes('알콜중독'), 'keyword 64 page drops 알콜중독');
});

test('ROP1-B318 (S20-04): minigame popups serve 블록 / 도어록 with unchanged rows', () => {
  assert.equal(INSTRUCTION_TEXTS[8], '흩어진 블록을 순서대로 배열하라', 'minigame 8 serves 블록');
  assert.equal(INSTRUCTION_TEXTS[9], '화면터치:블록이동;확인:완료', 'minigame 9 serves 블록');
  assert.equal(INSTRUCTION_TEXTS[18], '도어록 해제', 'minigame 18 serves 도어록');
  assert.equal(instructionFor(2), '흩어진 블록을 순서대로 배열하라', 'puzzle instruction serves 블록');
  assert.equal(successTextFor(5), '도어록 해제', 'lock success serves 도어록');
  const mg = readAssetJson('minigames');
  for (const [i, oldWord, newWord] of [[8, '블럭', '블록'], [9, '블럭', '블록'], [18, '도어락', '도어록']]) {
    const shipped = mg.entries[i].text;
    const rows = (t) => new Set(layoutMiniPopupText(t, 0, 0, 85).map((g) => g.y)).size;
    assert.equal(rows(INSTRUCTION_TEXTS[i]), rows(shipped), `minigame ${i} popup rows unchanged`);
    assert.ok(INSTRUCTION_TEXTS[i].includes(newWord), `minigame ${i} serves ${newWord}`);
  }
});

test('ROP1-B318 (S20-04): SERVED_TEXT_OVERRIDES declare the map, catalog and minigame overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  // Strings later extended by B319/B320/B322/B358 carry both ids.
  const COMBINED = new Map([
    ['5:97', 'ROP1-B318 + ROP1-B322'], ['26:85', 'ROP1-B318 + ROP1-B320'],
    ['104:46', 'ROP1-B318 + ROP1-B322'], ['51:11', 'ROP1-B318 + ROP1-B322'],
    ['50:35', 'ROP1-B318 + ROP1-B319'], ['50:11', 'ROP1-B318 + ROP1-B319'],
    ['118:32', 'ROP1-B318 + ROP1-B319'], ['20:12', 'ROP1-B318 + ROP1-B321'],
    ['5:77', 'ROP1-B318 + ROP1-B358'],
    ['5:14', 'ROP1-B318 + ROP1-B365'],
  ]);
  for (const [mapId, textId] of B318_MAPS.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, COMBINED.get(`${mapId}:${textId}`) ?? 'ROP1-B318', `${bank}#${textId} approved id`);
  }
  const catCases = [
    ['i/RDI0', 48, catalogs.groups['0'].rows[48].dsc, getItemDsc(catalogs, 48)],
    ['i/RDI0', 49, catalogs.groups['0'].rows[49].name, getItemName(catalogs, 49)],
    ['i/RDI0', 50, catalogs.groups['0'].rows[50].name, getItemName(catalogs, 50)],
    ['i/RDI5', 17, catalogs.groups['5'].rows[17].dsc, getCharacterDsc(catalogs, 17)],
    ['i/RDI5', 18, catalogs.groups['5'].rows[18].dsc, getCharacterDsc(catalogs, 18)],
    ['i/RDI6_touch', 64, catalogs.groups['6'].rows[64].dsc, getKeywordDsc(catalogs, 64)],
  ];
  const catalogIds = new Map([
    ['i/RDI0#48', 'ROP1-B318 + ROP1-B372'],
    ['i/RDI5#17', 'ROP1-B318 + ROP1-B372'],
    // Keyword 64 also carries ROP1-B389 (그만두었을) and ROP1-B391 (오래전에).
    ['i/RDI6_touch#64', 'ROP1-B318 + ROP1-B389 + ROP1-B391'],
  ]);
  for (const [bank, id, vfs, port] of catCases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, catalogIds.get(`${bank}#${id}`) ?? 'ROP1-B318', `${bank}#${id} approved id`);
  }
  const mg = readAssetJson('minigames');
  for (const i of [8, 9, 18]) {
    const o = overrides['t/_T_M_TOUCH']?.[i];
    assert.ok(o, `t/_T_M_TOUCH#${i} must be declared`);
    assert.equal(o.vfs, mg.entries[i].text, `t/_T_M_TOUCH#${i} vfs must equal minigames.json`);
    assert.equal(o.port, INSTRUCTION_TEXTS[i], `t/_T_M_TOUCH#${i} port must equal bundled constants`);
    assert.equal(o.approvedId, 'ROP1-B318', `t/_T_M_TOUCH#${i} approved id`);
  }
});
