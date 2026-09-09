/**
 * Approved ROP1-B372 (S20-V05): item and character spacing.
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
import { createKeywordDetail, createCharacterDetail, nativeTextWidth } from '../src/ui/native-secondary-menu.js';
import { describePopup } from '../src/ui/panels.js';
import { describeAcquisitionDraw } from '../src/ui/native-acquisition.js';
import { paintAcquisition } from '../src/render/native-acquisition.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../src/render/native-menu.js';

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

const DIALOGUE = [];
const KEYWORDS = [];
const ITEM_NAMES = [[47,"비닐뭉치","비닐 뭉치"]];
const ITEM_DSCS = [[48,"리모콘을 꺼내고 남은 비닐뭉치","리모컨을 꺼내고 남은 비닐 뭉치"]];
const CHARS = [[17,"알콜냄새 나는 방 안에서 목이 졸려 질식사.","알코올 냄새 나는 방 안에서 목이 졸려 질식사."]];

test('ROP1-B372 (S20-V05): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B372 (S20-V05): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B372 (S20-V05): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B372 (S20-V05): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B372 (S20-V05): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B372 (S20-V05): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B372'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B372'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B372'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B372'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B372 (S20-V05): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/render/text.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/resources/catalogs.js'), 'utf8');
  const marker = '// Approved ROP1-B372 (S20-V05):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
});

test('ROP1-B372 (S20-V05): alternate rows and row 18 keep prior behaviour', () => {
  // Item 47: only the exact shipped name is spaced.
  {
    const alt = JSON.parse(JSON.stringify(raw));
    alt.groups['0'].rows[47].name = '다른 비닐뭉치';
    assert.equal(getItemName(loadCatalogs(alt), 47), '다른 비닐뭉치', 'alternate item 47 stays verbatim');
    assert.equal(getItemName(catalogs, 47), '비닐 뭉치', 'shipped item 47 is spaced');
  }
  // Item 48: B372 needs the full shipped dsc; B318 still applies elsewhere.
  {
    const alt = JSON.parse(JSON.stringify(raw));
    alt.groups['0'].rows[48].dsc = '비닐뭉치와 리모컨';
    assert.equal(getItemDsc(loadCatalogs(alt), 48), '비닐뭉치와 리모컨', 'alternate item 48 stays verbatim');
    const alt2 = JSON.parse(JSON.stringify(raw));
    alt2.groups['0'].rows[48].dsc = '비닐뭉치와 리모콘';
    assert.equal(getItemDsc(loadCatalogs(alt2), 48), '비닐뭉치와 리모컨', 'B318 still applies to alternate item 48');
    assert.equal(getItemDsc(catalogs, 48), '리모컨을 꺼내고 남은 비닐 뭉치', 'shipped item 48 is spaced');
  }
  // Character 17: B372 needs the full shipped dsc; B318 still applies elsewhere.
  {
    const alt = JSON.parse(JSON.stringify(raw));
    alt.groups['5'].rows[17].dsc = '알코올냄새가 난다.';
    assert.equal(getCharacterDsc(loadCatalogs(alt), 17), '알코올냄새가 난다.', 'alternate char 17 stays verbatim');
    const alt2 = JSON.parse(JSON.stringify(raw));
    alt2.groups['5'].rows[17].dsc = '알콜냄새가 난다.';
    assert.equal(getCharacterDsc(loadCatalogs(alt2), 17), '알코올냄새가 난다.', 'B318 still applies to alternate char 17');
    assert.equal(getCharacterDsc(catalogs, 17), '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'shipped char 17 is spaced');
  }
  // Character 18: never spaced; the previous 알콜->알코올 rule is preserved.
  {
    const alt = JSON.parse(JSON.stringify(raw));
    alt.groups['5'].rows[18].dsc = '알코올냄새가 난다.';
    assert.equal(getCharacterDsc(loadCatalogs(alt), 18), '알코올냄새가 난다.', 'alternate char 18 stays verbatim');
    const alt2 = JSON.parse(JSON.stringify(raw));
    alt2.groups['5'].rows[18].dsc = '알콜냄새가 난다.';
    assert.equal(getCharacterDsc(loadCatalogs(alt2), 18), '알코올냄새가 난다.', 'char 18 keeps B318 without spacing');
    assert.equal(getCharacterDsc(catalogs, 18), '질식사. 알코올 중독자였을 가능성 있음.', 'shipped char 18 unchanged by B372');
  }
});

test('ROP1-B372 (S20-V05): live nameplate and acquisition draw paths', () => {
  // Native nameplate: describeNativeMenuDraw emits the name op at the plate
  // centre; the painter resolves it through getItemName (ItemData_getName).
  const menu = { open: true, tab: 0, leaf: true, bagSel: 0 };
  const ops = describeNativeMenuDraw(menu, { inventory: [47] }, catalogs, {});
  const nameOp = ops.draws.find((d) => d.op === 'name');
  assert.ok(nameOp, 'nameplate name op present');
  assert.deepEqual([nameOp.cx, nameOp.y], [117, 214]);
  assert.ok(ops.draws.some((d) => d.op === 'nameplate'), 'nameplate plate present');
  const texts = {
    uiText: () => '',
    itemName: (type) => getItemName(catalogs, type),
    itemDsc: (type) => getItemDsc(catalogs, type),
    emptySlot: '',
    bagName: '',
  };
  const calls = [];
  const renderer = {
    font: {},
    ctx: {
      canvas: { width: 240, height: 400 },
      save() { calls.push(['save']); },
      restore() { calls.push(['restore']); },
      fillRect() { calls.push(['fillRect']); },
      strokeRect() { calls.push(['strokeRect']); },
      set globalAlpha(v) { calls.push(['alpha', v]); },
      set fillStyle(v) { calls.push(['fill', v]); },
      set strokeStyle(v) { calls.push(['stroke', v]); },
      set lineWidth(v) { calls.push(['lineWidth', v]); },
    },
    drawSpriteParts() { calls.push(['parts']); },
    drawAnchored(img, x, y) { calls.push(['image', img, x, y]); },
    drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
  };
  const rmi = new Array(48).fill({});
  const assets = {
    noteImages: [{}],
    noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill({}),
    rmnt: new Array(6).fill({}),
    rmgm: new Array(7).fill({}),
    rmi,
    rpt1: new Array(10).fill({}),
  };
  paintNativeMenu(renderer, ops, assets, texts);
  const nameCalls = calls.filter((c) => c[0] === 'text' && c[1] === '비닐 뭉치');
  assert.ok(nameCalls.length >= 1, 'nameplate paints the corrected name');
  assert.deepEqual([nameCalls[0][2], nameCalls[0][3]], [117, 214], 'nameplate draws centred at 117,214');
  assert.equal(nameCalls[0][5], 'center', 'nameplate centres the name');
  assert.ok(nativeTextWidth('비닐 뭉치') <= 102, 'corrected name fits the 102px plate');
  // Native acquisition popup: describeAcquisitionDraw + paintAcquisition
  // paint the same getter result at (92,143) in gold.
  const common = catalogs.rtgm.entries[26].text;
  const plan = describeAcquisitionDraw({ type: 0, itemId: 47, name: getItemName(catalogs, 47), common});
  assert.equal(plan.name, '비닐 뭉치');
  assert.deepEqual({ ...plan.frame }, { x: 61, y: 131, w: 117, h: 51 });
  const acqCalls = [];
  const acqRenderer = {
    font: {},
    ctx: {
      canvas: { width: 240, height: 400 },
      save() { acqCalls.push(['save']); },
      restore() { acqCalls.push(['restore']); },
      getImageData(x, y, w, h) { acqCalls.push(['getImageData', x, y, w, h]); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData(img, x, y) { acqCalls.push(['putImageData', x, y]); },
      strokeRect(...a) { acqCalls.push(['strokeRect', ...a]); },
      set globalAlpha(v) { acqCalls.push(['alpha', v]); },
      set fillStyle(v) { acqCalls.push(['fill', v]); },
      set strokeStyle(v) { acqCalls.push(['stroke', v]); },
      set lineWidth(v) { acqCalls.push(['lineWidth', v]); },
    },
    drawAnchored(img, x, y) { acqCalls.push(['image', img, x, y]); },
    drawRunText(text, x, y, color, align) { acqCalls.push(['text', text, x, y, color, align]); },
  };
  paintAcquisition(acqRenderer, plan, { rmi: { 47: 'icon47' }, rmgc: [0, 1, 2, 3, 'arrow4'] }, false);
  const acqName = acqCalls.find((c) => c[0] === 'text' && c[1] === '비닐 뭉치');
  assert.ok(acqName, 'acquisition paints the corrected name');
  assert.deepEqual([acqName[2], acqName[3], acqName[4]], [92, 143, 'rgb(232,173,74)'], 'acquisition name at 92,143 in gold');
  // The same live paths stay verbatim for an alternate row-47 name.
  const alt = JSON.parse(JSON.stringify(raw));
  alt.groups['0'].rows[47].name = '다른 비닐뭉치';
  const altCatalogs = loadCatalogs(alt);
  const altOps = describeNativeMenuDraw(menu, { inventory: [47] }, altCatalogs, {});
  const altCalls = [];
  const altRenderer = {
    font: {},
    ctx: {
      canvas: { width: 240, height: 400 },
      save() { altCalls.push(['save']); },
      restore() { altCalls.push(['restore']); },
      fillRect() { altCalls.push(['fillRect']); },
      strokeRect() { altCalls.push(['strokeRect']); },
      set globalAlpha(v) { altCalls.push(['alpha', v]); },
      set fillStyle(v) { altCalls.push(['fill', v]); },
      set strokeStyle(v) { altCalls.push(['stroke', v]); },
      set lineWidth(v) { altCalls.push(['lineWidth', v]); },
    },
    drawSpriteParts() { altCalls.push(['parts']); },
    drawAnchored(img, x, y) { altCalls.push(['image', img, x, y]); },
    drawRunText(text, x, y, color, align) { altCalls.push(['text', text, x, y, color, align]); },
  };
  paintNativeMenu(altRenderer, altOps, assets, {
    uiText: () => '',
    itemName: (type) => getItemName(altCatalogs, type),
    itemDsc: (type) => getItemDsc(altCatalogs, type),
    emptySlot: '',
    bagName: '',
  });
  assert.ok(altCalls.some((c) => c[0] === 'text' && c[1] === '다른 비닐뭉치'), 'nameplate keeps the alternate name verbatim');
  assert.ok(!altCalls.some((c) => c[0] === 'text' && c[1] === '다른 비닐 뭉치'), 'nameplate never spaces the alternate');
});
