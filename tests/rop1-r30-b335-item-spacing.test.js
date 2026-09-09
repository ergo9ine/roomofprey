/**
 * Approved ROP1-B335 (S11-R30-03, round 30): item names, item descriptions,
 * the empty-slot label and the saw line join words the game spaces elsewhere.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemData_getName 0x4a8cc
 * (CSV_getText(0,id,4,0)), ItemData_getDsc 0x4a8b8 (CSV_getText(0,id,4,1)),
 * drawDscBox 0x4adfc getLinkedText(0,5) and EventMgr_getString 0x35280 all
 * serve shipped text verbatim. The shipped rows join verb-modifier /
 * adnominal words ('초바른 장갑', '이빠진 톱', '치약바른 칫솔', '빈상자',
 * '빈슬롯', '붉은빛깔이 돈다', '푸른빛깔이 돈다', '이빠진 톱이긴 하지만')
 * while the game's other texts write '이 빠진' (6x) and '빈 상자' (3x).
 * The port serves the standard spacing for exactly the approved rows and
 * the map 1 string 6 only; '아이템가방' stays as shipped.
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
  loadCatalogs, getItemName, getItemDsc, getUiText,
} from '../src/resources/catalogs.js';
import { describePopup } from '../src/ui/panels.js';
import { ITEM_NAMES } from './headless/routes-data.mjs';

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
const rawName = (id) => raw.groups['0'].rows[id].name;
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B335 (S11-R30-03): item names serve the spaced standard on every surface', () => {
  const cases = [
    [6, '초바른 장갑', '초 바른 장갑'],
    [7, '이빠진 톱', '이 빠진 톱'],
    [11, '치약바른 칫솔', '치약 바른 칫솔'],
    [16, '빈상자', '빈 상자'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(rawName(id), shipped, `item ${id} raw keeps ${shipped}`);
    assert.equal(getItemName(catalogs, id), standard, `item ${id} serves ${standard}`);
    assert.ok(!getItemName(catalogs, id).includes(shipped), `item ${id} drops ${shipped}`);
    assert.ok(textWidth(standard) <= 117, `item ${id} name '${standard}' fits the 117px acquisition box`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.subject, standard, `item ${id} acquisition popup serves ${standard}`);
  }
  assert.equal(ITEM_NAMES[6], '초 바른 장갑', 'routes ITEM_NAMES 6 follows the catalog');
  assert.equal(ITEM_NAMES[7], '이 빠진 톱', 'routes ITEM_NAMES 7 follows the catalog');
  assert.equal(ITEM_NAMES[11], '치약 바른 칫솔', 'routes ITEM_NAMES 11 follows the catalog');
  assert.equal(ITEM_NAMES[16], '빈 상자', 'routes ITEM_NAMES 16 follows the catalog');
});

test('ROP1-B335 (S11-R30-03): item descriptions serve the spaced standard', () => {
  const cases = [
    [7, '오래되어 이빠진 톱', '오래되어 이 빠진 톱'],
    [67, '약간 파손된 칩. 붉은빛깔이 돈다.', '약간 파손된 칩. 붉은 빛깔이 돈다.'],
    [68, '약간 파손된 칩. 푸른빛깔이 돈다.', '약간 파손된 칩. 푸른 빛깔이 돈다.'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(rawDsc(id), shipped, `item ${id} raw keeps the joined form`);
    assert.equal(getItemDsc(catalogs, id), standard, `item ${id} serves ${standard}`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.text, standard, `item ${id} popup serves the corrected description`);
  }
  // The detail-box shape at width 218 is unchanged (one line before and after).
  for (const [id, , standard] of cases) {
    const fit = (text) => textModule.layoutText(text, { font, width: 218, maxLines: 32, packId: 1 });
    const before = fit(rawDsc(id));
    const after = fit(standard);
    assert.equal(after.pages.length, before.pages.length, `item ${id} dsc page count unchanged`);
    assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), `item ${id} dsc lines unchanged`);
  }
});

test('ROP1-B335 (S11-R30-03): the empty-slot detail serves 빈 슬롯', () => {
  assert.equal(catalogs.rtgm.entries[5].text, '빈슬롯', 'raw RTGM 5 keeps 빈슬롯');
  assert.equal(getUiText(catalogs, 5), '빈 슬롯', 'served RTGM 5 is 빈 슬롯');
  assert.ok(textWidth('빈 슬롯') <= 218, '빈 슬롯 fits the 218px detail box');
  // Approved ROP1-B381 (S08-02) retarget: RTGM 6 '아이템가방' is now served
  // spaced as '아이템 가방' (was 'stays as shipped' before B381).
  assert.equal(catalogs.rtgm.entries[6].text, '아이템가방', 'raw RTGM 6 keeps 아이템가방');
  assert.equal(getUiText(catalogs, 6), '아이템 가방', 'RTGM 6 serves 아이템 가방 (B381)');
  assert.ok(textWidth('아이템 가방') <= 218, '아이템 가방 fits the 218px detail box');
});

test('ROP1-B335 (S11-R30-03): map 1 string 6 serves the spaced saw line through the dialogue table', () => {
  const shipped = mapText(1, 6);
  assert.equal(shipped, '이빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'map 1:6 ships the joined form');
  const served = textModule.servedDialogueText(shipped, { packId: 1, mapId: 1, textId: 6 });
  assert.equal(served, '이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'map 1:6 serves the spaced form');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId: 1, textId: 6 }), shipped,
    'map 1:6 pack 2 keeps the shipped spacing');
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 1, textId: 7 }), shipped,
    'map 1:6 wrong text id keeps the shipped spacing');
  // Production session carries the raw string; the layout serves the correction.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(1);
  assert.equal(session.mapString(6, { chunkId: 0, offset: 0 }), shipped, 'session serves the shipped rawText');
  const shape = (packId) => textModule.layoutText(shipped, { font, width: 218, maxLines: 3, packId, mapId: 1, textId: 6 });
  const before = shape(2);
  const after = shape(1);
  assert.equal(after.pages.length, before.pages.length, 'map 1:6 page count unchanged');
  assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), 'map 1:6 lines unchanged');
  const glyphs = after.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(glyphs.includes('이 빠진 톱이긴 하지만'), 'production layout serves the spaced form');
  for (const line of after.pages.flatMap((p) => p.lines).map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''))) {
    assert.ok(!'.,!?;:'.includes(line[0]), 'map 1:6 no punctuation line start');
  }
});

test('ROP1-B335 (S11-R30-03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const nameCases = [
    [6, '초바른 장갑', '초 바른 장갑', 'ROP1-B335'],
    [11, '치약바른 칫솔', '치약 바른 칫솔', 'ROP1-B335'],
  ];
  for (const [id, vfs, port, approvedId] of nameCases) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, vfs, `i/RDI0#${id} vfs must equal the raw name`);
    assert.equal(o.port, port, `i/RDI0#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `i/RDI0#${id} approved id`);
  }
  const dsc7 = overrides['i/RDI0']?.[7];
  assert.ok(dsc7, 'i/RDI0#7 must be declared');
  assert.equal(dsc7.vfs, '오래되어 이빠진 톱', 'i/RDI0#7 vfs must equal the raw dsc');
  assert.equal(dsc7.port, '오래되어 이 빠진 톱', 'i/RDI0#7 port must equal the served correction');
  assert.equal(dsc7.nameVfs, '이빠진 톱', 'i/RDI0#7 nameVfs must equal the raw name');
  assert.equal(dsc7.namePort, '이 빠진 톱', 'i/RDI0#7 namePort must equal the served correction');
  assert.equal(dsc7.approvedId, 'ROP1-B335', 'i/RDI0#7 approved id');
  const item16 = overrides['i/RDI0']?.[16];
  assert.ok(item16, 'i/RDI0#16 must be declared');
  assert.equal(item16.vfs, '쇠막대를 분해하고 남은 상자', 'i/RDI0#16 vfs must equal the raw dsc');
  assert.equal(item16.port, '쇠막대를 꺼내고 남은 상자', 'i/RDI0#16 port must equal the served correction');
  assert.equal(item16.nameVfs, '빈상자', 'i/RDI0#16 nameVfs must equal the raw name');
  assert.equal(item16.namePort, '빈 상자', 'i/RDI0#16 namePort must equal the served correction');
  assert.equal(item16.approvedId, 'ROP1-B334 + ROP1-B335', 'i/RDI0#16 approved id');
  for (const [id, shipped, standard] of [
    [67, '약간 파손된 칩. 붉은빛깔이 돈다.', '약간 파손된 칩. 붉은 빛깔이 돈다.'],
    [68, '약간 파손된 칩. 푸른빛깔이 돈다.', '약간 파손된 칩. 푸른 빛깔이 돈다.'],
  ]) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs must equal the raw row`);
    assert.equal(o.port, standard, `i/RDI0#${id} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B335', `i/RDI0#${id} approved id`);
  }
  const mapO = overrides['mf/_FILE_M_01']?.[6];
  assert.ok(mapO, 'mf/_FILE_M_01#6 must be declared');
  assert.equal(mapO.vfs, mapText(1, 6), 'mf/_FILE_M_01#6 vfs must equal the served JSON string');
  assert.equal(mapO.port, textModule.servedDialogueText(mapO.vfs, { packId: 1, mapId: 1, textId: 6 }),
    'mf/_FILE_M_01#6 port must equal the served correction');
  assert.equal(mapO.approvedId, 'ROP1-B335', 'mf/_FILE_M_01#6 approved id');
  const rtgmO = overrides['t/RTGM']?.[5];
  assert.ok(rtgmO, 't/RTGM#5 must be declared');
  assert.equal(rtgmO.vfs, '빈슬롯', 't/RTGM#5 vfs must equal the raw entry');
  assert.equal(rtgmO.port, getUiText(catalogs, 5), 't/RTGM#5 port must equal the served correction');
  assert.equal(rtgmO.approvedId, 'ROP1-B335', 't/RTGM#5 approved id');
});

test('ROP1-B335 (S11-R30-03): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getItemName(catalogs, 0), rawName(0), 'item 0 name stays as shipped');
  assert.equal(getItemName(catalogs, 5), rawName(5), 'item 5 name stays as shipped');
  assert.equal(getItemDsc(catalogs, 0), rawDsc(0), 'item 0 dsc stays as shipped');
  // Approved ROP1-B381 (S08-02) retarget: RTGM 6 is served spaced.
  assert.equal(getUiText(catalogs, 6), '아이템 가방', 'RTGM 6 serves 아이템 가방 (B381)');
  assert.equal(textModule.servedDialogueText('이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', { packId: 1, mapId: 1, textId: 6 }),
    '이 빠진 톱이긴 하지만, 이건 나무니까 어떻게든 자를 수 있겠지.', 'an already-spaced string is never rewritten');
});

test('ROP1-B335 (S11-R30-03): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B335 \(S11-R30-03\):/);
  assert.match(textSrc, /Approved ROP1-B335 \(S11-R30-03\):/);
  assert.match(appSrc, /\/\/ Approved ROP1-B335 \(S11-R30-03\):/);
});
