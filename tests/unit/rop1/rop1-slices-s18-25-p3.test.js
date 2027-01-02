// Consolidated unit suite (22 source files): tests/unit/rop1/rop1-slices-s18-25-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { paintAcquisition } from '../../../src/packs/rop1/presentation/render/native-acquisition.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { createGate } from '../../../src/platform/classic/scene.js';
import * as textModule from '../../../src/platform/classic/text.js';
import { getCharacterDsc, getItemDsc, getItemName, getKeywordCategory, getKeywordDsc, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getHelpBody, getHelpEntry } from '../../../src/resources/native-help-text.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { describeAcquisitionDraw } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeMenu, mountNativeMenuLayer } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import * as nativeMenu from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { arrowLines, buildCharacterRows, CHAR_SCROLLBAR, characterListTouch, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, HELP_GEOMETRY, helpTouch, KEYWORD_CATEGORY_ARROW_ZONES, KEYWORD_TAB_ORIGIN, keywordCellTouchZone, keywordCellZone, keywordTouch, mountCharacterList, mountHelpMenu, mountKeywordMenu, nativeTextWidth, OPTION_FPS, scrollBarHalfRects } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createNativeTitleMenu, describeControls, ENDING_GRID, endingCellHitRect, endingCellRect, endingIdAtPoint } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { describePopup } from '../../../src/packs/rop1/presentation/ui/panels.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, readRop1HostFile, readRop1HostSources, settle } from '../../helpers/rop1-host-test-harness.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s20-b364-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b364-text", async () => {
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b365-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b365-text", async () => {
/**
 * Approved ROP1-B365 (S20-04): adjective spacing.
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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

const DIALOGUE = [[1,73,"아..! 됐어요! 중간에 나왔다면서 무슨 중대장 타령이야? 재수없게 아는 척은...","아..! 됐어요! 중간에 나왔다면서 무슨 중대장 타령이야? 재수 없게 아는 척은..."],[22,27,"}전등을 켜고 칠흑같은 어둠속으로 향했다.&","}전등을 켜고 칠흑 같은 어둠 속으로 향했다.&"],[22,34,"}불을 밝힌 채 칠흑같은 어둠속으로 향했다.&","}불을 밝힌 채 칠흑 같은 어둠 속으로 향했다.&"],[110,1,"}칠흑같은 어둠이 조금씩 눈에 익어갔다.&","}칠흑 같은 어둠이 조금씩 눈에 익어갔다.&"],[1,81,"승아씨, 더 쓸모있는 건 없어?","승아씨, 더 쓸모 있는 건 없어?"],[5,14,"}빈 캐비넷이다.;열린 틈새로 둘러보았지만 쓸모있는 걸 찾을 수 없었다.&","}빈 캐비닛이다.;열린 틈새로 둘러보았지만 쓸모 있는 걸 찾을 수 없었다.&"],[25,39,"}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&","}문을 열어 안을 확인해보았지만 쓸모 있는 물건은 찾을 수 없었다.&"],[26,62,"}문을 열어 안을 확인해보았지만 쓸모있는 물건은 찾을 수 없었다.&","}문을 열어 안을 확인해보았지만 쓸모 있는 물건은 찾을 수 없었다.&"],[5,19,"관심있는 거라도 있습니까.","관심 있는 거라도 있습니까."],[118,35,"소 뒷걸음질치다 개구리를 밟는다더니, 눈치없는 녀석들이 용케 답을 맞췄군.","소 뒷걸음질치다 개구리를 밟는다더니, 눈치 없는 녀석들이 용케 답을 맞혔군."]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B365 (S20-04): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B365 (S20-04): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B365 (S20-04): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B365 (S20-04): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B365 (S20-04): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B365 (S20-04): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B365'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B365'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B365'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B365'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B365 (S20-04): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B365 (S20-04):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-04): merged entries carry their own local B365 markers.
  const lines = textSrc.split('\n');
  const findBlock = (mapId, textId) => {
    const i = lines.findIndex((l, idx) => l.includes(`mapId: ${mapId},`) && lines[idx + 1]?.includes(`textId: ${textId},`));
    assert.ok(i >= 0, `map ${mapId}:${textId} entry found`);
    return lines.slice(i, i + 12).join('\n');
  };
  assert.ok(findBlock(5, 14).includes(`// Approved ROP1-B365 (S20-04):`), '5:14 carries local B365 marker');
  assert.ok(findBlock(118, 35).includes(`// Approved ROP1-B365 (S20-04):`), '118:35 carries local B365 marker');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b366-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b366-text", async () => {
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b367-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b367-text", async () => {
/**
 * Approved ROP1-B367 (S20-06): misspellings.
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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

const DIALOGUE = [[108,61,"}어둠에 익숙치 않은 눈으로는 불리하다. 바닥을 기며 손전등을 찾았지만 어디로 갔는지 쉽게 찾을 수 없었다.&","}어둠에 익숙지 않은 눈으로는 불리하다. 바닥을 기며 손전등을 찾았지만 어디로 갔는지 쉽게 찾을 수 없었다.&"],[12,64,"}말을 마치고 얼굴을 든 선호씨의 표정은 지금까지 볼 수 없던 비열한 빛을 띄우고 있었다.&","}말을 마치고 얼굴을 든 선호씨의 표정은 지금까지 볼 수 없던 비열한 빛을 띠고 있었다.&"],[114,40,"}선호씨는 눈에 살기를 띄우고 모두를 노려보았다.&","}선호씨는 눈에 살기를 띠고 모두를 노려보았다.&"],[117,63,"복수. 복수만이 머리속을 메우고 떠나지 않았어..!","복수. 복수만이 머릿속을 메우고 떠나지 않았어..!"],[116,83,"..맞췄나?","..맞혔나?"]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B367 (S20-06): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B367 (S20-06): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B367 (S20-06): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B367 (S20-06): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B367 (S20-06): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B367 (S20-06): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B367'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B367'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B367'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B367'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B367 (S20-06): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B367 (S20-06):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b368-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b368-text", async () => {
/**
 * Approved ROP1-B368 (S20-V01): misspellings.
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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

const DIALOGUE = [[51,159,"어? 잠깐..그렇다면 우리가 헤멘 맵 전부?","어? 잠깐..그렇다면 우리가 헤맨 맵 전부?"],[117,49,"미루어보건데 임선호가 죽음으로 몰고 간 신병이 고민했던 가정사정은 사고로 인한 것이겠지. 맞나?","미루어 보건대 임선호가 죽음으로 몰고 간 신병이 고민했던 가정사정은 사고로 인한 것이겠지. 맞나?"]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B368 (S20-V01): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B368 (S20-V01): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B368 (S20-V01): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B368 (S20-V01): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B368 (S20-V01): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B368 (S20-V01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B368'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B368'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B368'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B368'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B368 (S20-V01): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B368 (S20-V01):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b369-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b369-text", async () => {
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b370-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b370-text", async () => {
/**
 * Approved ROP1-B370 (S20-V03): negation spacing.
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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

const DIALOGUE = [[0,30,"거 진짜 사람 말 안듣네. 몸뚱아리 날리가 뽀갤거 같았으면 내가 벌써 우째 했제!","거 진짜 사람 말 안 듣네. 몸뚱아리 날리가 뽀갤 거 같았으면 내가 벌써 우째 했제!"],[118,68,"[검은 방]을 구입해 주셔서 감사합니다. ..받은 사람은 형한테 안걸리게 조심하거라.","[검은 방]을 구입해 주셔서 감사합니다. ..받은 사람은 형한테 안 걸리게 조심하거라."]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B370 (S20-V03): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B370 (S20-V03): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B370 (S20-V03): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B370 (S20-V03): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B370 (S20-V03): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B370 (S20-V03): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B370'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B370'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B370'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B370'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B370 (S20-V03): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B370 (S20-V03):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b371-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b371-text", async () => {
/**
 * Approved ROP1-B371 (S20-V04): keyword spacing.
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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
const KEYWORDS = [[21,"}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?","}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는 데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?"],[30,"}그날의 사건;[4층 침대방4]&;[그 일]때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.","}그날의 사건;[4층 침대방4]&;[그 일] 때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다."],[70,"}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들]중의 하나일 것으로 추측하는데..","}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들] 중의 하나일 것으로 추측하는데.."]];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B371 (S20-V04): dialogue lines serve the corrected text on Pack 1 only', () => {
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

test('ROP1-B371 (S20-V04): dialogue layout keeps pages and lines at width 218', () => {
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

test('ROP1-B371 (S20-V04): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B371 (S20-V04): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B371 (S20-V04): item and character rows serve the corrected text with the same shape', () => {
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

test('ROP1-B371 (S20-V04): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B371'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B371'), `i/RDI6_touch#${id} approved id`);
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
    assert.ok(o.approvedId.includes('ROP1-B371'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B371'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B371 (S20-V04): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B371 (S20-V04):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
});

test('ROP1-B371 (S20-V04): each row requires the full shipped description', () => {
  // Negative same-ID tests: alternate texts containing the fragments must
  // stay verbatim (KeywordData_getDsc 0x4a840).
  const cases = [
    [21, '내리는데까진 그랬다.'],
    [30, '이전 [그 일]때'],
    [70, '다른 범인[들]중의 하나'],
  ];
  for (const [id, alternate] of cases) {
    const alt = JSON.parse(JSON.stringify(raw));
    alt.groups['6'].rows[id].dsc = alternate;
    const altCatalogs = loadCatalogs(alt);
    assert.equal(getKeywordDsc(altCatalogs, id), alternate, `alternate kw${id} stays verbatim`);
  }
  // Positive: the shipped rows still serve the approved spellings.
  assert.equal(getKeywordDsc(catalogs, 21), '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는 데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?');
  assert.equal(getKeywordDsc(catalogs, 30), '}그날의 사건;[4층 침대방4]&;[그 일] 때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.');
  assert.equal(getKeywordDsc(catalogs, 70), '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들] 중의 하나일 것으로 추측하는데..');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b372-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b372-text", async () => {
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

const ROOT = path.resolve(__TESTS_DIR, '..');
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
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b403-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b403-text", async () => {
/**
 * Approved ROP1-B403 (S20-01): missing adnominal syllable and wrong subject
 * particle in map 31 text 87 and map 51 text 181.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B403 fix. */
const B403 = [
  [31, 87, '감전당할 지도', '감전당할지도'],
  [31, 87, '모른다 걸', '모른다는 걸'],
  [51, 181, '바이올린에 세워져', '바이올린이 세워져'],
];

test('ROP1-B403 (S20-01): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B403) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
  assert.equal(
    textModule.servedDialogueText(mapText(31, 87), { packId: 1, mapId: 31, textId: 87 }),
    '}하지만 위에서 스파크가 튀고 있다는 건 감전당할지도 모른다는 걸 의미한다.&',
    'map 31:87 serves the fully corrected string',
  );
  assert.equal(
    textModule.servedDialogueText(mapText(51, 181), { packId: 1, mapId: 51, textId: 181 }),
    '}방 한쪽에 바이올린이 세워져 있다.&',
    'map 51:181 serves the fully corrected string',
  );
});

test('ROP1-B403 (S20-01): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    for (const page of corrected.laid.pages) {
      for (const line of page.lines) {
        if (line.items.length > 0) {
          assert.ok(!['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char),
            `map ${mapId}:${textId} has punctuation-leading line`);
        }
      }
    }
  }
});

test('ROP1-B403 (S20-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.equal(shape.sourceText, textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      `map ${mapId}:${textId} production layout serves the corrected text`);
  }
});

test('ROP1-B403 (S20-01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of [[31, 87], [51, 181]]) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B403', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b404-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b404-text", async () => {
/**
 * Approved ROP1-B404 (S20-02): split compound/auxiliary verbs and verb
 * endings in map dialogue.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B404 fix. */
const B404 = [
  [20, 30, '구부려 지지도', '구부려지지도'],
  [5, 65, '없을 지도', '없을지도'],
  [32, 14, '위험할 지 모른다', '위험할지 모른다'],
  [103, 25, '못지 않은', '못지않은'],
  [26, 55, '다녀 올게', '다녀올게'],
  [26, 69, '다녀 올게', '다녀올게'],
];

test('ROP1-B404 (S20-02): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B404) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
});

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B404 (S20-02): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of B404.map(([m, t]) => [m, t])) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B404 (S20-02): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B404) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B404 (S20-02): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B404.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B404', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b405-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b405-text", async () => {
/**
 * Approved ROP1-B405 (S20-03): split suffix '-쯤' and unspaced '한달' in
 * map dialogue. Map 24 text 72 was already corrected by ROP1-B375
 * (S10-V04), so this file pins only the two new lines.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B405 fix. */
const B405 = [
  [22, 14, '하나 쯤', '하나쯤'],
  [50, 61, '한달 전 쯤', '한 달 전쯤'],
];

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B405 (S20-03): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B405) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
});

test('ROP1-B405 (S20-03): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of B405.map(([m, t]) => [m, t])) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B405 (S20-03): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B405) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B405 (S20-03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B405.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B405', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b406-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b406-text", async () => {
/**
 * Approved ROP1-B406 (S20-04): unspaced dependent noun '거' and '따위' in
 * map dialogue. Lines already decided by ROP1-B397 / ROP1-B388 and the
 * permitted '-ㄹ 만하다' forms are left unchanged.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard spaced forms for the listed map/text ids only;
 * packs 2-6 serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B406 fix. */
const B406 = [
  [1, 60, '있을거란', '있을 거란'],
  [33, 74, '방관따위', '방관 따위'],
  [33, 76, '변명따윌', '변명 따윌'],
];

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B406 (S20-04): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B406) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
});

test('ROP1-B406 (S20-04): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of B406.map(([m, t]) => [m, t])) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B406 (S20-04): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B406) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B406 (S20-04): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B406.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B406', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b407-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b407-text", async () => {
/**
 * Approved ROP1-B407 (S20-05): unspaced noun/adverb phrases and '-나 보다'
 * auxiliaries in map dialogue. Map 16 text 16 already corrected by
 * ROP1-B319 (S20-05) and extended here; lines decided by ROP1-B398 /
 * ROP1-B400 are unchanged.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B407 fix. */
const B407 = [
  [16, 16, '둘째딸', '둘째 딸'],
  [16, 18, '둘째딸', '둘째 딸'],
  [24, 18, '털어넣고', '털어 넣고'],
  [3, 78, '지식인가보군', '지식인가 보군'],
  [3, 84, '왔나봐', '왔나 봐'],
  [7, 43, '방탄유리인가봐', '방탄유리인가 봐'],
  [25, 2, '문이었나보군', '문이었나 보군'],
  [29, 3, '남았나봐', '남았나 봐'],
  [31, 99, '틀렸나봐', '틀렸나 봐'],
  [102, 60, '방해하나봐', '방해하나 봐'],
];

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B407 (S20-05): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B407) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
  assert.equal(
    textModule.servedDialogueText(mapText(16, 16), { packId: 1, mapId: 16, textId: 16 }),
    '사실 전 은영씨를 처음 봤을 때부터, 혹시 정가건설의 둘째 딸 정은영씨가 아닌가 궁금했었습니다.&',
    'map 16:16 serves ROP1-B319 and ROP1-B407 together',
  );
});

test('ROP1-B407 (S20-05): layout keeps pages and lines and adds no punctuation-leading line', () => {
  const seen = new Set();
  for (const [mapId, textId] of B407.map(([m, t]) => [m, t])) {
    if (seen.has(`${mapId}:${textId}`)) continue;
    seen.add(`${mapId}:${textId}`);
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    // Map 16:16 already carries the ROP1-B319 spacing ('봤을 때부터') at
    // the base, so start its before-layout from that served form and let
    // the assertion isolate the B407 change.
    const beforeInput = (mapId === 16 && textId === 16)
      ? shipped.replace('봤을때부터', '봤을 때부터')
      : shipped;
    const before = layoutShape(beforeInput, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B407 (S20-05): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  const seen = new Set();
  for (const [mapId, textId, oldWord, newWord] of B407) {
    if (seen.has(`${mapId}:${textId}`)) continue;
    seen.add(`${mapId}:${textId}`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B407 (S20-05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const ids = [[16, 16], [16, 18], [24, 18], [3, 78], [3, 84], [7, 43], [25, 2], [29, 3], [31, 99], [102, 60]];
  for (const [mapId, textId] of ids) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    if (mapId === 16 && textId === 16) {
      assert.equal(o.approvedId, 'ROP1-B319 + ROP1-B407', `${bank}#${textId} approved id`);
    } else {
      assert.equal(o.approvedId, 'ROP1-B407', `${bank}#${textId} approved id`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b408-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b408-text", async () => {
/**
 * Approved ROP1-B408 (S20-V02): further reachable '-고 보다' / '-ㄴ가
 * 보다' / '-ㄹ지' / '1개월만에' members. Map 10 text 2 is ROP1-B401
 * (S09-V03); 4:14 and 108:66 stay as shipped (wrap-constrained).
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 = EventMgr_getStringOffset 0x35218 + [table+4] base, with no
 * byte writes, so mf/_FILE_M_* strings are served verbatim. The port
 * serves the standard forms for the listed map/text ids only; packs 2-6
 * serve the shipped strings verbatim.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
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

/** [mapId, textId, shipped phrase, standard phrase] for the B408 fix. */
const B408 = [
  [16, 12, '그러고보면', '그러고 보면'],
  [51, 15, '빡센가봐', '빡센가 봐'],
  [21, 42, '될 지 모릅니다', '될지 모릅니다'],
  [5, 53, '1개월만에', '1개월 만에'],
  [100, 8, '1개월만에', '1개월 만에'],
];

function punctLeadingCount(laid) {
  let count = 0;
  for (const page of laid.pages) {
    for (const line of page.lines) {
      if (line.items.length > 0 && ['.', '!', '?', ',', ']', ')', '…'].includes(line.items[0].char)) {
        count += 1;
      }
    }
  }
  return count;
}

test('ROP1-B408 (S20-V02): standard forms are scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B408) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped text`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped text`);
  }
});

test('ROP1-B408 (S20-V02): layout keeps pages and lines and adds no punctuation-leading line', () => {
  for (const [mapId, textId] of B408.map(([m, t]) => [m, t])) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    assert.ok(punctLeadingCount(corrected.laid) <= punctLeadingCount(before.laid),
      `map ${mapId}:${textId} adds no punctuation-leading line`);
  }
});

test('ROP1-B408 (S20-V02): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B408) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B408 (S20-V02): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B408.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B408', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-v01-help.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-v01-help", async () => {
/**
 * S20-V01 (no behaviour change): Approved ROP1-B327 also removes the
 * shipped doubled word in help '기본 조작' line 3 ('인물파일파일' ->
 * '인물 파일'). This file pins the already-correct served behaviour so
 * the marker amendment has a production-path guard; it passes at the
 * base too.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): HelpMenu_setText
 * 0x499e8..0x49a18 selects bank-3 entry topic+8 via getLinkedText
 * 0x5dc44 (no transform), so topic 1 serves t/RTH_TOUCH entry 9
 * verbatim, whose line 3 ships '\아이콘3번째$: 인물파일파일'.
 */

test('S20-V01: help 기본 조작 line 3 serves 인물 파일 once and no doubled 파일파일', () => {
  const body = getHelpBody(1);
  // ROP1-B382 (S08-03, landed in L91) spaces this line's icon label: '아이콘 3번째'.
  assert.equal(body.split(';')[2], '\\아이콘 3번째$: 인물 파일', 'third authored line serves 인물 파일');
  assert.ok(!body.includes('파일파일'), 'body has no doubled 파일파일');
  assert.equal(body.split('인물 파일').length - 1, 1, '인물 파일 appears exactly once');
  assert.equal(body.split('키워드 파일').length - 1, 1, '키워드 파일 appears exactly once');
  assert.equal(getHelpEntry(9).byteOffset, 243, 'entry 9 framing unchanged');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-01-floor-rearm-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-01-floor-rearm-cadence", async () => {
// Native evidence (libroomofprey1.arm32):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec:
//   0x69100 mov r6,#10 / 0x69104 mov r7,#0; 0x69110 bl currentTime (0x690b8);
//   0x69130..0x69138 now > due fires; 0x6913c adds r0,r0,r6 / 0x69140 adc r1,r1,r7;
//   0x69144 cmp r1,r3 / 0x69148 bls 0x69208 -> 0x69220 cmp r0,r2 / 0x69224 bhi 0x6914c:
//   fires iff now + 10 > due (strict; equality waits).
// - timerCB 0x56874:
//   0x5687c bl MC_knlCurrentTime -> 0x56890 strd MyTimer.start;
//   0x56894 MainFrame_Process; 0x56898 MainFrame_Render; 0x568c4 flush;
//   0x568d0 bl MyTimer_setTimerAfterPaint.
// - MyTimer_setTimerAfterPaint 0x56778:
//   0x56780 now2 = MC_knlCurrentTime; 0x56798..0x567a8 rawDelay = period - (now2 - start);
//   0x567b0 blt 0x567e4 / 0x567dc cmp r6,#0x1e / 0x567e4 mov r6,#0x1e -> delay = max(30, rawDelay);
//   0x567d0 bl MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc:
//   0x62104 armNow = currentTime(); 0x62114..0x62128 due = armNow + delay.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createCadenceHost({ pack = 1, readCost = 0, startNewGameLoader = false } = {}) {
  let clock = 0;
  let menuOpen = false;
  let busyUntil = -Infinity;
  let pendingResolve = null;
  let workMs = 2;
  let syncMode = false;
  const titleStamps = [];
  const menuStamps = [];
  const splashStamps = [];
  const gameStamps = [];

  const session = new GameSession({
    gamePack: { id: pack },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  if (startNewGameLoader && pack === 1) {
    session.startNewGame({ deferLoader: true });
  } else {
    session.loadMap(105);
    session.drainEffects();
  }

  const recordPaint = (bucket) => {
    bucket.push(clock);
    if (syncMode) {
      clock += workMs;
      return Promise.resolve('painted');
    }
    busyUntil = clock + workMs;
    return new Promise((resolve) => {
      pendingResolve = resolve;
    });
  };

  const c = createRop1HostContext( {
    GAME_PACK: { id: pack },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS,
    SPLASH_COUNTER_LIMIT,
    TITLE_FRAME_COUNT: 41,
    splashTickDue,
    screen: 'title',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    splash: null,
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: (token) => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => {
      const value = clock;
      clock += readCost;
      return value;
    },
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => menuOpen,
      open() { menuOpen = true; return true; },
      close() { menuOpen = false; return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: (snap) => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    splashOwnerTick: () => recordPaint(splashStamps),
    drawTitle: () => recordPaint(titleStamps),
    paintTitleMenuOverlay: () => recordPaint(titleStamps),
    renderGame: () => recordPaint(menuOpen ? menuStamps : gameStamps),
  });

  return {
    c,
    titleStamps,
    menuStamps,
    splashStamps,
    gameStamps,
    setWork(w) { workMs = w; },
    setSyncMode(flag) { syncMode = flag; },
    setClock(t) { clock = t; },
    getClock() { return clock; },
    async flushUpTo(t) {
      if (pendingResolve && busyUntil <= t) {
        clock = busyUntil;
        const resolve = pendingResolve;
        pendingResolve = null;
        resolve('painted');
        await settle();
      }
    },
    async poll(t) {
      await this.flushUpTo(t);
      clock = t;
      c.frameLoop(t);
      if (syncMode) {
        await settle();
      } else {
        await this.flushUpTo(t);
      }
    },
  };
}

function meanInterval(stamps) {
  assert.ok(stamps.length >= 20, `expected >= 20 admitted frames, got ${stamps.length}`);
  return (stamps.at(-1) - stamps[0]) / (stamps.length - 1);
}

test('S21-01: floor-clamped period-50 re-arms wait for the pace boundary across title, notebook, splash and loader6', async () => {
  for (const owner of ['title', 'notebook', 'splash', 'loader6']) {
    const h = createCadenceHost({ startNewGameLoader: owner === 'loader6' });
    h.setWork(25);
    let stamps;
    if (owner === 'title') {
      h.c.screen = 'title';
      h.c.lastTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.titleStamps;
    } else if (owner === 'notebook') {
      h.c.screen = 'game';
      h.c.frameLoop.nativeTimer = { period: 55, deadline: 1050, busy: false, epoch: 0 };
      h.c.commitNativeMenuOpen('options', false);
      stamps = h.menuStamps;
    } else if (owner === 'splash') {
      h.c.screen = 'splash';
      h.c.splash = createStartupSplash({ token: 1 });
      h.c.splash.notePaintSuccess(h.c.splash.counter);
      h.c.lastSplashTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.splashStamps;
    } else {
      // Title callback installs loader6 before completing; loader6 inherits the floor-clamped period-50 deadline.
      h.c.screen = 'title';
      h.c.lastTick = 1000;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
      stamps = h.gameStamps;
    }

    // Warm the poll lattice (16/17 ms) so halfPollTol > 0 and verify it does NOT add onto 10 ms.
    await h.poll(1017);
    await h.poll(1033);
    await h.poll(1050);
    if (owner === 'loader6') {
      assert.equal(h.titleStamps.length, 1);
      h.c.screen = 'game';
    } else {
      assert.equal(stamps.length, 1);
    }

    // Complete 25 ms callback at 1075 -> rawDelay = 25 < 30 -> delay = 30 -> due = 1105. Approved ROP1-B266: pace 1050 + max(50,55) = 1105.
    await h.flushUpTo(1075);
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1105, `${owner}: floor-clamped due is armNow + 30`);
    assert.equal(timer.floorDeadline, 1105, `${owner}: floorDeadline marks clamped reservation`);
    assert.equal(timer.paceDeadline, 1105, `${owner}: true floor carries the pace boundary`);

    const before = stamps.length;
    // Even with warmed 60 Hz lattice (halfPollTol ~ 8.33 ms), polls at due - 15 and due - 10 must wait.
    await h.poll(1090);
    assert.equal(stamps.length, before, `${owner}: due - 15 waits (no 10 + halfPollTol stacking)`);
    await h.poll(1095);
    assert.equal(stamps.length, before, `${owner}: due - 10 waits for the pace boundary`);
    await h.poll(1096);
    assert.equal(stamps.length, before, `${owner}: due - 9 waits for the pace boundary`);
    await h.poll(1105);
    assert.equal(stamps.length, before + 1, `${owner}: the pace boundary admits`);
  }
});

test('S21-01: sustained 60/90/120/144 Hz work matches native timerLoop in the floor-clamped band while keeping W <= 20 and W >= 30', async () => {
  // 1. 60 Hz across phases 0, 0.3, 0.7. Approved ROP1-B266 (S18-01, round 25): a period-50 true floor (W > 20) keeps the mean at max(50, W+30) instead of the APK early-window 50 ms, while W <= 20 keeps the 50 ms grid and W = 30/35 stay at the 60 Hz lattice 66.67 ms (max(50,W+30) = 60/65 is not a vsync multiple there, like the APK).
  for (const phase of [0, 0.3, 0.7]) {
    for (const workMs of [2, 18, 20, 21, 22, 25, 29, 30, 35, 45]) {
      const h = createCadenceHost();
      h.setWork(workMs);
      const vsyncMs = 1000 / 60;
      const anchor = Math.trunc(1000 + phase * vsyncMs);
      h.c.lastTick = anchor;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
      for (let k = 1; k <= 360; k += 1) {
        await h.poll(Math.trunc(1000 + phase * vsyncMs + k * vsyncMs));
      }
      const portMean = meanInterval(h.titleStamps);
      if (workMs <= 20) {
        assert.ok(portMean >= 49.5 && portMean <= 50.5,
          `60 Hz phase=${phase} W=${workMs}ms: expected steady 50 ms mean, got ${portMean.toFixed(2)} ms`);
      } else if (workMs === 30 || workMs === 35) {
        assert.ok(portMean >= 66.0 && portMean <= 67.3,
          `60 Hz phase=${phase} W=${workMs}ms: expected lattice 66.67 ms mean, got ${portMean.toFixed(2)} ms`);
      } else {
        const target = Math.max(50, workMs + 30);
        assert.ok(Math.abs(portMean - target) <= 1.0,
          `60 Hz phase=${phase} W=${workMs}ms: port mean ${portMean.toFixed(2)} ms must be within 1 ms of max(50,W+30)=${target} ms`);
      }
    }
  }

  // 2. 90, 120 and 144 Hz: light W = 2/18 ms keeps Approved ROP1-B133 50 ms, while floor-clamped W = 22/25/29/45 ms keeps max(50, W+30) per Approved ROP1-B266 (S18-01, round 25).
  for (const hz of [90, 120, 144]) {
    const vsyncMs = 1000 / hz;
    const totalPolls = Math.round(hz * 6);
    for (const workMs of [2, 18, 22, 25, 29, 45]) {
      const h = createCadenceHost();
      h.setWork(workMs);
      const anchor = Math.trunc(1000 + 0.3 * vsyncMs);
      h.c.lastTick = anchor;
      h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
      for (let k = 1; k <= totalPolls; k += 1) {
        await h.poll(Math.trunc(1000 + 0.3 * vsyncMs + k * vsyncMs));
      }
      const portMean = meanInterval(h.titleStamps);
      if (workMs <= 18) {
        assert.ok(portMean >= 49.4 && portMean <= 50.6,
          `${hz} Hz W=${workMs}ms: Approved ROP1-B133 keeps ~50 ms away from floor, got ${portMean.toFixed(2)} ms`);
      } else {
        const target = Math.max(50, workMs + 30);
        assert.ok(Math.abs(portMean - target) <= 1.0,
          `${hz} Hz W=${workMs}ms: floor-clamped port mean ${portMean.toFixed(2)} ms must be within 1 ms of max(50,W+30)=${target} ms`);
      }
    }
  }
});

test('S21-01: a single slow callback (21..29 ms or 45 ms) at 60 Hz carries its pace debt and recovers to 50 ms', async () => {
  const vsyncMs = 1000 / 60;
  for (const spikeWork of [21, 25, 29, 45]) {
    const h = createCadenceHost();
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 60; k += 1) {
      h.setWork(h.titleStamps.length === 5 ? spikeWork : 2);
      await h.poll(Math.trunc(1000 + k * vsyncMs));
    }
    const intervals = [];
    for (let i = 1; i < h.titleStamps.length; i += 1) {
      intervals.push(h.titleStamps[i] - h.titleStamps[i - 1]);
    }
    if (spikeWork <= 29) {
      // Approved ROP1-B266: the spike carries 51/55/59 ms of pace debt, quantized to the next 60 Hz vsync (66 ms), and recovers to ~50 ms right after.
      assert.ok(intervals[5] >= 66 && intervals[5] <= 67, `spike W=${spikeWork}ms successor interval=${intervals[5]} (expected 66..67): ${JSON.stringify(intervals)}`);
      assert.ok(
        intervals.filter((_, idx) => idx !== 5).every((dt) => dt >= 49 && dt <= 51),
        `spike W=${spikeWork}ms must recover at once without secondary hitch: ${JSON.stringify(intervals)}`
      );
    } else {
      // Approved ROP1-B266: W = 45 ms carries 75 ms of pace debt, quantized to one 83 ms interval, and recovers to ~50 ms right after.
      assert.ok(intervals[5] >= 83 && intervals[5] <= 84, `W=45ms spike interval=${intervals[5]} (expected 83..84)`);
      assert.ok(
        intervals.filter((_, idx) => idx !== 5).every((dt) => dt >= 49 && dt <= 51),
        `W=45ms spike must recover at once without secondary hitch: ${JSON.stringify(intervals)}`
      );
    }
  }

  // Main-thread synchronous 46 ms block (no intermediate rAF polls delivered during 1050..1096) also recovers without a secondary hitch.
  const blocked = createCadenceHost();
  blocked.setSyncMode(true);
  blocked.c.lastTick = 1000;
  blocked.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  blocked.setWork(2);
  await blocked.poll(1017);
  await blocked.poll(1033);
  blocked.setWork(46);
  await blocked.poll(1050); // blocks synchronously 1050..1096 -> due = 1126
  assert.equal(blocked.c.frameLoop.nativeTimer.deadline, 1126);
  blocked.setWork(2);
  await blocked.poll(1100); // pollDt = 50 >= 45 resets dts; 1100 < pace 1126 waits
  await blocked.poll(1117); // 1117 < pace 1126 waits (no look-ahead)
  await blocked.poll(1133); // 1133 >= pace 1126 admits; off-grid normal carries pace 1126 + 50 = 1176
  await blocked.poll(1150); // 1150 < 1176 waits
  await blocked.poll(1167); // 1167 < 1176 waits
  await blocked.poll(1183); // 1183 >= 1176 admits; back on the 50 ms cadence
  assert.deepEqual(blocked.titleStamps, [1050, 1133, 1183]);
});

test('S21-01: round-15 clock-floor arm-sample and strict-equality invariants hold across floor-clamped cadences while packs 2-6 stay unchanged', async () => {
  // 1. Direct steady-grid probe across advancing clock read costs and work durations.
  for (const readCost of [0, 0.5, 1, 2]) {
    for (const workMs of [17, 18, 19, 20, 21, 40]) {
      const h = createCadenceHost({ readCost });
      h.setSyncMode(true);
      h.setWork(workMs);
      const timer = h.c.frameLoop.nativeTimer = {
        period: 50,
        deadline: 1050,
        busy: false,
        epoch: 0,
        gridDeadline: 1050,
        gridEpoch: 0,
        pollEpoch: 0,
        polls: [1016, 1033],
        dts: [17, 17],
        pollMs: 17,
        lastAdmittedStart: 1000,
        lastAdmittedEpoch: 0,
      };
      await h.poll(1050);
      const completed = Math.trunc(h.titleStamps[0] + workMs);
      assert.ok(
        timer.deadline - completed >= 30,
        `readCost=${readCost} workMs=${workMs}: deadline ${timer.deadline} must clear completed ${completed} + 30`
      );
    }
  }

  // 2. Natural 60 Hz warm-up followed by near-floor callback with advancing MC_knlSetTimer arm sample:
  //    at readCost=0.5 and 1.0, completed=2073 while armNow=2074 -> deadline=2104, so poll 2094/2095 waits and the pace boundary 2104 admits.
  for (const readCost of [0.1, 0.5, 1]) {
    const h = createCadenceHost({ readCost });
    h.setSyncMode(true);
    h.c.lastTick = 1000;
    h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
    for (let k = 1; k <= 63; k += 1) {
      h.setWork(k > 60 ? (readCost === 0.5 ? 22 : 21) : 2);
      await h.poll(1000.7 + (k * 1000) / 60);
    }
    const timer = h.c.frameLoop.nativeTimer;
    const lastWork = readCost === 0.5 ? 22 : 21;
    const completed = Math.trunc(h.titleStamps.at(-1) + lastWork);
    assert.ok(timer.deadline - completed >= 30, `readCost=${readCost}: remaining=${timer.deadline - completed}`);
    if (readCost >= 0.5) {
      assert.equal(completed, 2073);
      assert.equal(timer.deadline, 2104, 'MC_knlSetTimer 0x62104 re-samples armNow=2074 so due=2104');
    }
    const held = h.titleStamps.length;
    assert.equal(timer.paceDeadline, timer.deadline, `readCost=${readCost}: true floor pace equals deadline`);
    await h.poll(timer.deadline - 10);
    assert.equal(h.titleStamps.length, held, `readCost=${readCost}: due - 10 waits`);
    await h.poll(timer.deadline - 9);
    assert.equal(h.titleStamps.length, held, `readCost=${readCost}: due - 9 waits for the pace boundary`);
    await h.poll(timer.deadline);
    assert.equal(h.titleStamps.length, held + 1, `readCost=${readCost}: the pace boundary admits`);
  }

  // 3. S19-V01: floor-clamped gameplay speeds (45, 55 ms) admit at strict now + 10 > due, except a B266 true floor waits for its pace boundary. Approved ROP1-B266 (S18-01, round 25): work 40 arms due 1070 and pace 1070, so 1060 (equality) and 1061 (due - 9) both wait and 1070 (the pace boundary) admits; non-floor gameplay deadlines still wait for now >= deadline; packs 2-6 unchanged.
  for (const fps of [18, 22]) {
    const h = createCadenceHost();
    h.setSyncMode(true);
    h.setWork(40);
    h.c.setGameFps(fps);
    h.c.screen = 'game';
    h.c.frameLoop.nativeTimer = { period: h.c.gameTickMs, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1000);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1070);
    assert.equal(h.c.frameLoop.nativeTimer.paceDeadline, 1070, `fps=${fps} ROP1-B266: the true floor carries prevPace+max(period,work+30)`);
    await h.poll(1060);
    assert.deepEqual(h.gameStamps, [1000], `fps=${fps} gameplay floor rearm waits on equality due - 10 (1060)`);
    await h.poll(1061);
    assert.deepEqual(h.gameStamps, [1000], `fps=${fps} ROP1-B266: due - 9 (1061) waits for the pace boundary`);
    await h.poll(1070);
    assert.deepEqual(h.gameStamps, [1000, 1070], `fps=${fps} ROP1-B266: the pace boundary admits`);
  }
  for (let pack = 2; pack <= 6; pack += 1) {
    const other = createCadenceHost({ pack });
    other.setSyncMode(true);
    other.setWork(30);
    other.c.lastTick = 1000;
    await other.poll(1050);
    assert.equal(other.c.frameLoop.nativeTimer, undefined);
    await other.poll(1099);
    assert.deepEqual(other.titleStamps, [1050]);
    await other.poll(1100);
    assert.deepEqual(other.titleStamps, [1050, 1100]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-02-busy-hide-clocks.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-02-busy-hide-clocks", async () => {
// S21-02: a Hide that arrives while a pack-1 frame is busy (timer.busy /
// nativeInputHold / tailLoad) must bank playtime and the gas countdown at the
// Hide request, not at delivery. Native ground truth (libroomofprey1.arm32):
// - GameFrame_HideNotify 0x3d768: SM_StopSound 0x3d76c, PlaytimePause(1) 0x3d774
//   -> GameFrame_PlaytimePause 0x3d6d8 (pause branch 0x3d714..0x3d738 banks via
//   MC_knlCurrentTime 0x620bc sampled inside the call), TimerPause(1) 0x3d780
//   -> GameFrame_TimerPause 0x3d0cc (pause branch 0x3d10c..0x3d128 banks
//   [G+0x18] = [G+0x18] - [G+0x10] + MC_knlCurrentTime()). MainFrame_HideNotify
//   0x4e294 queues behind at most the running synchronous guest callback
//   (pauseClet 0x22d9c -> onPauseApp 0x56960). Port approved behaviour
//   (ROP1-B77/B80/B112): hidden time is never billed.
// Port paths driven: exported onAppHidden (src/app.js) behind the real
// src/ui/busy-frame.js createBusyFrame, plus the R17 lifecycle block
// (visibilitychange/pagehide listeners) with the real createAudioOwner, so
// audio silencing (SM_StopSound 0x3d76c) is pinned through production code.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function makeHost({ busy = false, nowStart = 1000 } = {}) {
  let now = nowStart;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.gamePack = { ...session.gamePack, id: 1 };
  session.loadMap(105);
  session.drainEffects();
  const gate = createGate();
  // Real busy-frame delivery: begin() holds the frame open (timer.busy /
  // nativeFrameLoadBarrier equivalent); notify(true) queues behind it.
  const pack1FrameDelivery = createBusyFrame({ ready: () => true });
  const busyFrame = busy ? pack1FrameDelivery.begin() : null;
  let pauseCalls = 0;
  const bindings = {
    GAME_PACK: { id: 1 },
    session,
    gate,
    request: gate.issue(),
    screen: 'game',
    halt: false,
    paused: false,
    mg: null,
    secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    isRoomIdle: snap => snap?.wait === null,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:5',
    ensureTrack() {},
    frameLoop: { nativeTimer: { busy: true }, nativeInputHold: { suspended: false }, wallPlaytimeSampled: true },
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingNativeTitleReturn: null,
    timerRun: { running: true, minutes: 5, endsAt: nowStart + 5000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 },
    timerExpired: false,
    appHidden: false,
    pack1FrameDelivery,
    audioOwner: {
      snapshot: () => ({ ok: true, held: false, bgmKey: 'bgm:5' }),
      pauseBgm() { pauseCalls += 1; },
      deferBgmToRender: () => ({ id: 'x' }),
      finishBgmRender: () => true,
      suspendNativeBgmPrepare() {},
      nativeBgmPrepareSuspended: () => false,
      nativeBgmPrepareProgress: () => null,
    },
    bgmHiddenLive: false,
  };
  const c = createRop1HostContext( bindings);
  // Frame-loop lane resolves boot singletons runtime-first; mirror the
  // fixture delivery/audio handles there (and in ports) so the real lanes
  // queue on this busy frame, not the boot default.
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = pack1FrameDelivery; } catch { /* frozen bucket */ }
    try { bucket.audioOwner = bindings.audioOwner; } catch { /* frozen bucket */ }
  }
  return {
    c,
    session,
    pack1FrameDelivery,
    busyFrame,
    get now() { return now; },
    at(ms) { now = ms; return now; },
    advance(deltaMs) { now += deltaMs; return now; },
    get pauseCalls() { return pauseCalls; },
    finishBusy() {
      if (busyFrame) pack1FrameDelivery.finish(busyFrame);
    },
  };
}

test('S21-02 (exported onAppHidden): Hide during busy frame banks playtime and gas at the request', () => {
  // t=1000 start, visible 1000ms to t=2000 Hide while busy, hidden 12000ms.
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  h.at(2000); // Hide at t=2000, 1000ms visible
  // Production path: real exported onAppHidden behind real createBusyFrame that is busy.
  c.onAppHidden();
  assert.equal(c.pack1FrameDelivery.busy, true, 'frame still busy after queued Hide');
  assert.equal(c.retainedNativePlaytimePaused, true, 'native PlaytimePause(1) 0x3d774 banks at Hide request even while busy');
  assert.equal(c.playtimeMs, 1000, 'playtime banks only the visible 1000ms');
  assert.equal(c.lastPlaytimeTick, 2000, 'playtime anchor sampled at Hide, not delivery');
  assert.equal(c.timerRun.running, false, 'native TimerPause(1) 0x3d780 banks gas at Hide request');
  assert.equal(c.pendingAppTimerResume?.pausedPlaytime, true);
  // Hidden span 12000ms: gas must not advance (still paused, not expired).
  h.advance(12000); // t=14000
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false, 'gas stays paused through hidden span');
  // Deliver the queued HideNotify by finishing the busy frame; it must not re-bank.
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'delivered HideNotify does not bill hidden span or double-bank');
  // Show resumes (frameLoop calls retry() each rAF; drive it explicitly).
  h.at(14000);
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, false, 'Show resumes playtime');
  assert.equal(c.playtimeMs, 1000, 'hidden 12000ms excluded after Show');
  assert.equal(c.timerRun.running, true, 'Show resumes gas paused at Hide (GameFrame_ShowNotify 0x3d764 TimerPause(0) when no modal)');
});

test('S21-02: idle Hide (no busy frame) behaves as before', () => {
  const h = makeHost({ busy: false, nowStart: 1000 });
  const { c } = h;
  h.at(2000);
  c.onAppHidden();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000);
  assert.equal(c.timerRun.running, false);
  h.advance(12000); // t=14000 hidden
  assert.equal(c.playtimeMs, 1000);
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.playtimeMs, 1000, 'idle hidden span excluded as before');
});

test('S21-02: busy Hide does not re-bank on delivery (exported path owns clocks only)', () => {
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  h.at(2000);
  c.onAppHidden();
  assert.equal(c.retainedNativePlaytimePaused, true);
  // The exported J2 handler owns clocks only and never pauses audio itself;
  // the R17 handler below owns the SM_StopSound 0x3d76c silencing at the
  // Hide request (preload clocks here still go through the same busy FIFO).
  assert.equal(h.pauseCalls, 0, 'exported handler alone never touches BGM');
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'delivery does not bill hidden span or double-bank');
});

test('S21-02: busy Hide then Show with gas running excludes hidden from remaining', () => {
  // Gas 5 minutes from t=1000: endsAt 6000. Hide busy at 2000, hidden 12000 to 14000.
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  c.timerRun = { running: true, minutes: 5, endsAt: 6000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 };
  h.at(2000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, false);
  // After hide, remaining banked should be 4000 (6000-2000), not negative.
  assert.equal(c.timerRun.remainingMs, 4000);
  h.advance(12000); // 14000
  assert.equal(c.timerRemainingMs(), 4000, 'remaining frozen while hidden');
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.playtimeMs, 1000);
});

// R17 lifecycle: the modular chrome lane installs the real
// visibilitychange/pagehide Hide silencing (bgmHiddenLive lifecycle) on
// createRop1HostContext; this fixture only supplies its document/window.
// R17 host with the real createAudioOwner: held first room-BGM response,
// saved playtime, gas countdown in a timed segment, both handlers firing.
function makeR17Host({ screen = 'game', busy = true, nowStart = 1000 } = {}) {
  let now = nowStart;
  const docListeners = {};
  const winListeners = {};
  const winStub = {
    addEventListener(type, fn) { (winListeners[type] ??= []).push(fn); },
    removeEventListener() {},
  };
  const docStub = {
    hidden: false,
    defaultView: winStub,
    addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
    removeEventListener() {},
  };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = docStub;
  const plays = [];
  const playerState = { pauseCalls: 0 };
  const pack1FrameDelivery = createBusyFrame({ ready: () => true });
  const busyFrame = busy ? pack1FrameDelivery.begin() : null;
  let minimapOpen = false;
  let snapWait = null;
  const bindings = {
    GAME_PACK: { id: 1 },
    screen,
    request: 1,
    session: {
      gamePack: { id: 1 },
      wait: null,
      snapshot: () => ({ wait: snapWait, mapId: 17, bgm: { id: 2, enabled: 1 } }),
    },
    lastSnap: { wait: null, mapId: 17 },
    halt: null,
    mg: null,
    secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => minimapOpen },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    charSelOwnsPoint: () => false,
    isRoomIdle: snap => snap?.wait === null,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:2',
    ensureTrack: () => {},
    frameLoop: Object.assign(() => {}, { nativeTimer: { epoch: 0, deadline: null, period: 55, busy: false } }),
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeTitleDismiss: null,
    timerRun: { running: true, minutes: 5, endsAt: nowStart + 5000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 },
    timerExpired: false,
    appHidden: false,
    gameTickMs: 55,
    lastTick: 1000,
    pack1FrameDelivery,
    pack1HostBoundary: { flush: () => {} },
    rankingOverlay: null,
    lastPanelSig: null,
    titleMenu: null,
    gate: { isCurrent: token => token === 1 },
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
  };
  const c = createRop1HostContext({
    ...bindings,
    canvas: canvasStub,
    doc: docStub,
    runtime: {
      document: docStub,
      window: winStub,
      pack1FrameDelivery,
      frameLoop: bindings.frameLoop,
    },
  });
  // Legacy flat document alias used by these suites.
  Object.defineProperty(c, 'document', {
    configurable: true,
    enumerable: true,
    get: () => docStub,
    set: (value) => { if (value && typeof value === 'object') Object.assign(docStub, value); },
  });
  // Frame-loop lane resolves boot singletons runtime-first; mirror the
  // fixture handles in ports too (flat/api already carry them via bindings).
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = pack1FrameDelivery; } catch { /* frozen bucket */ }
    try { bucket.frameLoop = bindings.frameLoop; } catch { /* frozen bucket */ }
  }
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    notify: () => {},
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        volume: 1,
        readyState: 4,
        paused: true,
        removed: false,
        loop: false,
        play() {
          this.paused = false;
          let resolve, reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const entry = { player: this, promise, resolve, reject };
          plays.push(entry);
          return promise;
        },
        pause() { this.paused = true; playerState.pauseCalls += 1; },
        removeAttribute() { this.removed = true; this.paused = true; },
        load: () => {},
      };
      return player;
    },
  });
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = c.audioOwner; } catch { /* frozen bucket */ }
  }
  const fireVisibility = hidden => {
    docStub.hidden = hidden;
    for (const fn of docListeners.visibilitychange ?? []) fn();
  };
  return {
    c,
    pack1FrameDelivery,
    busyFrame,
    plays,
    playerState,
    get now() { return now; },
    at(ms) { now = ms; return now; },
    setMinimapOpen(v) { minimapOpen = v; },
    setSnapWait(v) { snapWait = v; },
    hideR17() { fireVisibility(true); },
    finishBusy() { if (busyFrame) pack1FrameDelivery.finish(busyFrame); },
  };
}

test('S21-02 (R17 game): busy Hide silences audible room BGM at the request before clocks, once', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'room BGM audible before Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.pack1FrameDelivery.busy, true, 'Hide queued behind the busy frame');
  assert.equal(h.playerState.pauseCalls, 1, 'SM_StopSound 0x3d76c: media paused at the Hide request');
  assert.equal(c.audioOwner.snapshot().ok, false, 'no media reports playing while hidden');
  assert.equal(c.retainedNativePlaytimePaused, true, 'PlaytimePause(1) banks after the audio silence');
  assert.equal(c.playtimeMs, 1000, 'playtime banks only the visible 1000ms');
  assert.equal(c.timerRun.running, false, 'TimerPause(1) banks gas after the audio silence');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'delivered HideNotify does not pause a second time');
  assert.equal(c.retainedNativePlaytimePaused, true);
  h.at(14000);
  assert.equal(c.timerRemainingMs() >= 0, true);
  assert.equal(c.playtimeMs, 1000, 'hidden 12000ms never billed');
});

test('S21-02 (R17 + exported): firing both production hide handlers silences audio once and banks clocks once', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  // Production fires both visibilitychange listeners back-to-back.
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.playerState.pauseCalls, 1, 'audio silenced once before the clock bank');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'clocks banked once at the request');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'still exactly one pause after delivery through both handlers');
  assert.equal(c.playtimeMs, 1000, 'delivery never double-banks');
});

test('S21-02 (R17 title): busy Hide silences audible title BGM at the request', async () => {
  const h = makeR17Host({ screen: 'title', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:8', 'b8.ogg');
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'title BGM audible before Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 1, 'title BGM silenced at the busy Hide request');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'no second pause at delivery');
});

test('S21-02 (R17): a BGM prepare settling while hidden never plays out loud', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  assert.equal(c.audioOwner.snapshot().pending, true, 'room BGM prepare pending at Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 0, 'no pause yet: only a suspension mark (S21-01 intact)');
  assert.equal(c.audioOwner.snapshot().pending, true, 'pending prepare preserved across the busy Hide');
  h.at(2500);
  plays[0].resolve();
  await settle();
  assert.equal(c.document.hidden, true);
  assert.equal(c.audioOwner.snapshot().ok, false, 'settled attempt stays silent while hidden');
  assert.equal(c.audioOwner.snapshot().pending, false);
  // Zero media elements may be playing while hidden.
  for (const entry of plays) assert.equal(entry.player.paused, true, 'every media element paused while hidden');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'exactly one hold-pause across request, settlement and delivery');
});

test('S21-02 (R17): post-await owner transition re-pauses playtime at delivery without billing hidden time', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c } = h;
  // Minimap modal owns the frame at the Hide request; its B132 pause holds
  // playtime already (pending { roomOwner: false, pausedPlaytime: false }).
  h.setMinimapOpen(true);
  c.retainedNativePlaytimePaused = true;
  c.playtimeMs = 0;
  c.lastPlaytimeTick = 1000;
  h.at(2000);
  h.hideR17();
  // The busy frame's post-await commit closes the modal into EventMgr/room
  // (production src/app.js:8438-8444 cursor-OK lines).
  h.at(2050);
  c.retainedNativePlaytimeAnchor = 2050;
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 2050;
  h.setMinimapOpen(false);
  h.setSnapWait('dialogue');
  h.finishBusy();
  assert.equal(c.retainedNativePlaytimePaused, true, 'delivered HideNotify re-pauses playtime unpaused by the completing frame');
  assert.equal(c.playtimeMs, 0, 'hidden span never billed by the reconcile');
  // Gas countdown in the timed segment: hidden time must stay out.
  const frozen = c.timerRun.remainingMs;
  assert.equal(c.timerRun.running, false, 'gas paused for the post-frame owner');
  h.at(14050);
  assert.equal(c.playtimeMs, 0, 'a 12,000 ms hidden span bills nothing');
  assert.equal(c.timerRun.remainingMs, frozen, 'gas remaining frozen while hidden');
});

test('S21-02 review: frame-tail serviceNativeMapBgm between busy Hide and finish stays silent; delivered Hide stays silent with one pause', async () => {
  // Native: GameFrame_HideNotify 0x3d768 BL SM_StopSound 0x3d76c before
  // PlaytimePause(1) 0x3d774/TimerPause(1); MainFrame_HideNotify 0x4e294
  // tail-calls Stop at 0x4e2e0. The busy-frame tail is production
  // serviceNativeMapBgm (timerCB CheckPlayBGM 0x568c8): in the pre-Hide
  // frame it sees the playing clip and does nothing, so the port must not
  // restart the Hide-held clip while the Hide is pending.
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  const audible = () => plays.filter(p => !p.player.paused && !p.player.removed).map(p => p.player.src);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.audioOwner.startBgm('bgm:2', 'b2.ogg', { nativeRoom: true, nativeMapLoad: true });
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'native room clip audible before Hide');
  h.at(2000);
  // Production fires both hide handlers at the request (R17 visibility + exported).
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.pack1FrameDelivery.pauseRequested, true, 'Hide queued behind the busy frame');
  assert.equal(h.playerState.pauseCalls, 1, 'early SM_StopSound hold-pauses once at the request');
  assert.deepEqual(audible(), [], 'silent right after the busy Hide request');
  assert.equal(c.audioOwner.snapshot().held, true, 'room clip hold-paused for Show resume (ROP1-B95)');
  // Frame-tail CheckPlayBGM between the request and finish().
  c.serviceNativeMapBgm(1);
  for (const entry of plays) entry.resolve();
  await settle();
  assert.deepEqual(audible(), [], 'frame tail does not restart the Hide-held clip while hidden');
  h.finishBusy();
  await settle();
  assert.deepEqual(audible(), [], 'no element plays after delivered HideNotify while hidden');
  assert.equal(c.audioOwner.snapshot().ok, false, 'nothing reports playing while hidden');
  assert.equal(c.audioOwner.snapshot().held, true, 'held clip remains so delivered Show resumes it');
  assert.equal(h.playerState.pauseCalls, 1, 'at most one pause per audible clip: tail restart plus delivered skip, no double pause');
});

test('S21-02 review: destination clip started after the early silence is silenced at delivered Hide', async () => {
  // Production finishEntryBgm path: the busy frame starts the destination
  // clip after the load barrier, before delivery. Native Stop at
  // MainFrame_HideNotify 0x4e2e0 must silence it at delivery.
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  const audible = () => plays.filter(p => !p.player.paused && !p.player.removed).map(p => p.player.src);
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.playerState.pauseCalls, 1, 'early pause at the busy Hide request');
  c.audioOwner.startBgm('bgm:3', 'b3.ogg');
  plays[plays.length - 1].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'destination clip settled before delivery');
  h.finishBusy();
  await settle();
  assert.deepEqual(audible(), [], 'delivered Hide silences the destination clip');
  assert.equal(c.audioOwner.snapshot().held, true, 'destination clip hold-paused for Show resume');
});

test('S21-02 (R17 idle control): idle Hide pauses at delivery exactly once', async () => {
  const h = makeR17Host({ screen: 'game', busy: false, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 1, 'idle Hide pauses synchronously at delivery');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b209-leaf-tab-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b209-leaf-tab-art", async () => {
/**
 * Approved ROP1-B209 (S05-T01): Pack-1 leaf-strip touch zones.
 *
 * Native GMenuFrame_checkPointGameMenuIcon 0x3b2c8 calls
 * MainFrame_checkPointSelectList 0x4dd04 with (x=13, y=iconY-6=95, w=15,
 * h=15, step=22, count=5). GMenuFrame_drawNoteBg 0x3ade0 draws the same
 * icons with Gbm_DrawGbmImg(_imgNoteIcon, i|i+5, 19, 101+22i, anchor 0x12):
 * GM_CalcAnchor 0x3faa4 subtracts w>>1 / h>>1. The shipped p/RMNI children
 * are 12x13, 12x13, 10x14, 14x13, 12x12, so the Keywords icon paints
 * x14..23 y138..151 and the Options icon x12..25 y161..173. The APK's
 * 15x15 leaf rectangles miss the Keywords top row and the Options left
 * column. The approved Pack-1 port grows exactly those two zones to the
 * union with the drawn art and leaves packs 2-6 on the native strip.
 */

const { NAV_ICONS, artRect } = (() => {
  const manifest = JSON.parse(readFileSync(
    new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8',
  ));
  const record = manifest.records.find((row) => row.name === 'p/RMNI');
  const byId = new Map(manifest.images.map((image) => [image.id, image]));
  const dims = record.imageIds.slice(0, 5).map((id) => {
    const image = byId.get(id);
    return { w: image.width, h: image.height };
  });
  // GMenuFrame_drawNoteBg 0x3ade0: icon origin (19, 101+22i), anchor 0x12.
  const artRect = (tab) => ({
    x: 19 - (dims[tab].w >> 1), y: 101 + 22 * tab - (dims[tab].h >> 1),
    w: dims[tab].w, h: dims[tab].h,
  });
  return { NAV_ICONS: dims, artRect };
})();

test('the shipped p/RMNI leaf icon sizes match the native note draw', () => {
  assert.deepEqual(NAV_ICONS.map((d) => `${d.w}x${d.h}`),
    ['12x13', '12x13', '10x14', '14x13', '12x12']);
});

test('Pack-1 leaf hit test contains every painted pixel of each leaf icon', () => {
  assert.equal(typeof nativeMenu.leafTabAt, 'function', 'Pack-1 leaf hit test is missing');
  for (let tab = 0; tab < 5; tab++) {
    const art = artRect(tab);
    for (let y = art.y; y < art.y + art.h; y++) {
      for (let x = art.x; x < art.x + art.w; x++) {
        assert.equal(nativeMenu.leafTabAt(x, y, 1), tab,
          `Pack-1 leaf icon ${tab} painted pixel (${x},${y}) must activate tab ${tab}`);
      }
    }
  }
  // The dead APK pixels the finding named now activate their own tab.
  assert.equal(nativeMenu.leafTabAt(16, 138, 1), 2);
  assert.equal(nativeMenu.leafTabAt(14, 138, 1), 2);
  assert.equal(nativeMenu.leafTabAt(12, 162, 1), 3);
  assert.equal(nativeMenu.leafTabAt(12, 161, 1), 3);
});

test('Pack-1 leaf zones never shrink the native 15x15 strip', () => {
  for (let tab = 0; tab < 5; tab++) {
    for (let y = 95 + 22 * tab; y < 110 + 22 * tab; y++) {
      for (let x = 13; x < 28; x++) {
        assert.equal(nativeMenu.leafTabAt(x, y, 1), tab,
          `native pixel (${x},${y}) must keep activating tab ${tab}`);
      }
    }
  }
  // Neighbouring controls keep their pixels: x12 at the Keywords row is not
  // part of the Keywords zone, and the added row y138 is not tab 1.
  assert.equal(nativeMenu.leafTabAt(12, 140, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 137, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 111, 1), -1);
  assert.equal(nativeMenu.leafTabAt(16, 109, 1), 0);
  assert.equal(nativeMenu.leafTabAt(16, 117, 1), 1);
});

test('packs 2-6 keep the native 15x15 leaf strip', () => {
  assert.equal(nativeMenu.leafTabAt(16, 138, 2), -1);
  assert.equal(nativeMenu.leafTabAt(12, 162, 2), -1);
  assert.equal(nativeMenu.leafTabAt(12, 161, 2), -1);
  assert.equal(nativeMenu.leafTabAt(14, 140, 2), 2);
  assert.equal(nativeMenu.leafTabAt(13, 161, 2), 3);
  assert.deepEqual({ ...nativeMenu.leafTabZone(2, 2) }, { x: 13, y: 139, w: 15, h: 15 });
  assert.deepEqual({ ...nativeMenu.leafTabZone(3, 2) }, { x: 13, y: 161, w: 15, h: 15 });
});

test('the mounted leaf buttons use the same grown geometry as the hit test', () => {
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getCatalogs: () => null,
    getTransferRecipients: () => [],
    transferDraft: () => null,
  };
  const menu = nativeMenu.createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  assert.equal(menu.snapshot().leaf, true);
  const { doc, layer } = menuDocument();
  nativeMenu.mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [] }, null, {
    isTransfer: () => false,
    listSlots: () => [],
    listRecipients: () => [],
    transferDisabled: () => false,
    onTab: () => {},
    onConfirm: () => {},
    onCancel: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-menu-action'] === 'tab') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.equal(buttons.length, 5);
  const pct = (v, base) => `${(v / base) * 100}%`;
  for (const button of buttons) {
    const tab = Number(button.attrs['data-tab']);
    const zone = nativeMenu.leafTabZone(tab, 1);
    assert.equal(button.style.left, pct(zone.x, 240), `tab ${tab} left`);
    assert.equal(button.style.top, pct(zone.y, 400), `tab ${tab} top`);
    assert.equal(button.style.width, pct(zone.w, 240), `tab ${tab} width`);
    assert.equal(button.style.height, pct(zone.h, 400), `tab ${tab} height`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b210-scrollbar-arrow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b210-scrollbar-arrow", async () => {
/**
 * Approved ROP1-B210 (S05-T03): the shared scrollbar lower half covers the
 * complete painted down arrow.
 *
 * Native MainFrame_checkScrollBar 0x4de3c tests the upper (x-10, y-10, 35,
 * half+10) then the lower (x-10, y+half, 35, half+10) half (half =
 * trunc(length/2), inclusive). drawScrollBar 0x3aab8 calls drawArrow 0x3aa30
 * with direction 2 at (x+2, y+15+length); the direction-2 loop paints rows
 * y+length+11 .. y+length+17, five columns wide. The APK lower half therefore
 * ends above a whole 5x7 arrow. The approved port keeps the 35-pixel halves
 * and extends the lower half to the last painted arrow row.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

const rows = buildCharacterRows(new Array(25).fill(1), catalogs);

// drawArrow 0x3aa30 direction 2: horizontal span x-2..x+2, rows y-4..y+2.
function downArrowArt(cx, cy) {
  return { x: cx - 2, y: cy - 4, w: 5, h: 7 };
}

test('scrollBarHalfRects extends the lower half over the painted down arrow', () => {
  const chars = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual({ ...chars.up }, { x: 165, y: 107, w: 35, h: 54 });
  assert.deepEqual({ ...chars.down }, { x: 165, y: 161, w: 35, h: 62 });
  const nogame = scrollBarHalfRects(HELP_GEOMETRY.nogame.scrollbarHit.x,
    HELP_GEOMETRY.nogame.scrollbarHit.y, 72, HELP_GEOMETRY.nogame.scrollbar.y);
  assert.deepEqual({ ...nogame.down }, { x: 165, y: 213, w: 35, h: 55 });
  const ingame = scrollBarHalfRects(HELP_GEOMETRY.ingame.scrollbarHit.x,
    HELP_GEOMETRY.ingame.scrollbarHit.y, 72, HELP_GEOMETRY.ingame.scrollbar.y);
  assert.deepEqual({ ...ingame.down }, { x: 173, y: 179, w: 35, h: 55 });
});

test('every painted character/transfer down-arrow pixel moves the selection', () => {
  const list = createCharacterList({ rows, selectedIndex: 0 });
  const art = downArrowArt(CHAR_SCROLLBAR.x + 2, CHAR_SCROLLBAR.y + 15 + CHAR_SCROLLBAR.length);
  assert.deepEqual(art, { x: 175, y: 216, w: 5, h: 7 });
  for (let y = art.y; y < art.y + art.h; y++) {
    for (let x = art.x; x < art.x + art.w; x++) {
      const hit = characterListTouch(list, x, y, { packId: 1 });
      assert.equal(hit.state.selectedIndex, 1, `painted down-arrow pixel (${x},${y}) must scroll down`);
    }
  }
  // The native upper half and the shared boundary keep working.
  assert.equal(characterListTouch(list, 177, 160, { packId: 1 }).state.selectedIndex, 24, 'last upper-half row stays UP');
  assert.equal(characterListTouch(list, 177, 161, { packId: 1 }).state.selectedIndex, 1, 'shared row stays DOWN');
  assert.equal(characterListTouch(list, 177, 215, { packId: 1 }).state.selectedIndex, 1, 'native lower-half end still DOWN');
  assert.equal(characterListTouch(list, 177, 223, { packId: 1 }).state.selectedIndex, 0, 'one row past the arrow stays inert');
  // Blank columns of the wide native half stay inert at the far right.
  assert.equal(characterListTouch(list, 200, 218, { packId: 1 }).state.selectedIndex, 0, 'x200 is outside the 35px half');
  // Packs 2-6 keep the native short lower half.
  assert.equal(characterListTouch(list, 177, 216, { packId: 2 }).state.selectedIndex, 0, 'pack 2 y216 stays inert');
});

test('every painted help down-arrow pixel turns the page in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const geo = HELP_GEOMETRY[phase];
    const art = downArrowArt(geo.scrollbar.x + 2, geo.scrollbar.y + 15 + geo.scrollbar.length);
    const state = createHelpMenu({ topic: 0, phase });
    assert.ok(state.pageCount > 1);
    for (let y = art.y; y < art.y + art.h; y++) {
      for (let x = art.x; x < art.x + art.w; x++) {
        const hit = helpTouch(state, x, y, { packId: 1 });
        assert.equal(hit.state.page, 2, `${phase} painted down-arrow pixel (${x},${y}) must page down`);
      }
    }
    // The upper half is unchanged.
    assert.equal(helpTouch(state, geo.scrollbarHit.x + 1, geo.scrollbarHit.y - 10, { packId: 1 }).state.page, 2,
      `${phase} scrollbar top is UP`);
    assert.equal(helpTouch(state, art.x, art.y, { packId: 2 }).state.page, 1,
      `${phase} pack 2 keeps the painted arrow inert`);
  }
});

test('mounted character and help scroll halves use the same grown geometry', () => {
  const list = createCharacterList({ rows, selectedIndex: 0 });
  {
    const { doc, layer } = menuDocument();
    mountCharacterList(doc, layer, list, { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'char-scroll-down') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].style.top, `${(161 / 400) * 100}%`);
    assert.equal(buttons[0].style.height, `${(62 / 400) * 100}%`);
  }
  for (const phase of ['ingame', 'nogame']) {
    const { doc, layer } = menuDocument();
    mountHelpMenu(doc, layer, createHelpMenu({ topic: 0, phase }), { packId: 1 }, null);
    const buttons = [];
    const walk = (node) => {
      if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'help-page-down') buttons.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(layer);
    const halves = scrollBarHalfRects(HELP_GEOMETRY[phase].scrollbarHit.x,
      HELP_GEOMETRY[phase].scrollbarHit.y, 72, HELP_GEOMETRY[phase].scrollbar.y);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].style.top, `${(halves.down.y / 400) * 100}%`);
    assert.equal(buttons[0].style.height, `${(halves.down.h / 400) * 100}%`);
  }
});

test('the mounted transfer scrollbar matches the canvas half over the painted arrow', () => {
  // CharMenu_getScrollBarY 0x2f5e0 -> _lcdG[0x50]-0x53 = 117 at 240x400;
  // CharMenu_drawBg 0x2f8ec..0x2f90c draws drawScrollBar(175,117,pages,page,88).
  const recipients = Array.from({ length: 7 }, (_, i) => ({ row: i, profile: i, name: `n${i}` }));
  const host = {
    getSnapshot: () => ({ inventory: [13] }),
    getCatalogs: () => null,
    getTransferRecipients: () => recipients,
    transferDraft: () => ({ slot: 0 }),
    isPack1: () => true,
  };
  const menu = createNativeMenu(host);
  menu.open(0);
  menu.confirm();
  const { doc, layer } = menuDocument();
  mountNativeMenuLayer(doc, layer, menu.snapshot(), { inventory: [13] }, null, {
    pack1: () => true,
    isTransfer: () => true,
    listSlots: () => [],
    listRecipients: () => recipients,
    onTransferRow: () => {},
    onCancel: () => {},
    onTab: () => {},
    onConfirm: () => {},
  });
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-menu-action'] === 'transfer-scroll-up'
      || node.attrs['data-menu-action'] === 'transfer-scroll-down')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const rectOf = (b) => ({
    x: parseFloat(b.style.left) * 2.4,
    y: parseFloat(b.style.top) * 4,
    w: parseFloat(b.style.width) * 2.4,
    h: parseFloat(b.style.height) * 4,
  });
  const up = rectOf(buttons.find((b) => b.attrs['data-menu-action'] === 'transfer-scroll-up'));
  const down = rectOf(buttons.find((b) => b.attrs['data-menu-action'] === 'transfer-scroll-down'));
  const canvas = scrollBarHalfRects(175, 117, 88, 117);
  assert.deepEqual(up, { ...canvas.up });
  assert.deepEqual(down, { ...canvas.down });
  assert.deepEqual(up, { x: 165, y: 107, w: 35, h: 54 });
  assert.deepEqual(down, { x: 165, y: 161, w: 35, h: 62 });
  // Every painted pixel of the direction-2 arrow (x175..179, y216..222) is
  // inside the mounted lower half; blank pixels around it stay outside.
  const art = downArrowArt(177, 117 + 15 + 88);
  assert.deepEqual(art, { x: 175, y: 216, w: 5, h: 7 });
  const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  for (let y = art.y; y < art.y + art.h; y++) {
    for (let x = art.x; x < art.x + art.w; x++) {
      assert.ok(inside(down, x, y), `painted transfer down-arrow pixel (${x},${y}) is in the mounted control`);
    }
  }
  assert.equal(inside(down, 177, 223), false, 'one row past the painted arrow stays outside');
  assert.equal(inside(down, 200, 218), false, 'blank right columns stay outside the 35px half');
  assert.equal(inside(down, 177, 107), false, 'the mounted lower half does not cover the upper half');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b211-keyword-arrows.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b211-keyword-arrows", async () => {
/**
 * Approved ROP1-B211 (S05-T04): Pack-1 keyword category arrows.
 *
 * Native KeywordMenu_checkTouchPoint 0x4c0f4 tests only cancel, the leaf
 * icons, the three category boxes at 98+20i,116 (13x13) and the grid
 * (0x4c140..0x4c1ac); the two category arrows painted by
 * KeywordMenu_drawTab 0x4c29c..0x4c2c0 -> drawArrow 0x3a978 (direction 3 at
 * 83,121; direction 4 at 161,121) are inert. The approved port makes the
 * exact painted 7x5 glyphs actionable as previous/next category in both
 * focuses; packs 2-6 keep the APK's inert glyphs.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

function bboxOfArrow(direction, x, y) {
  const segments = arrowLines(direction, x, y);
  const xs = segments.flatMap((s) => [s.x1, s.x2]);
  const ys = segments.flatMap((s) => [s.y1, s.y2]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
}

function keywordFixture() {
  const keywordStates = new Array(80).fill(0);
  for (let id = 0; id < 80; id++) keywordStates[id] = 3;
  const context = { keywordStates, catalogs, packId: 1 };
  return { context, menu: createKeywordMenu({ keywordStates, catalogs, category: 1 }) };
}

test('the approved arrow zones are the exact painted drawArrow extents', () => {
  assert.deepEqual(bboxOfArrow(3, 83, 121), { x: 83, y: 119, w: 7, h: 5 });
  assert.deepEqual(bboxOfArrow(4, 161, 121), { x: 157, y: 119, w: 7, h: 5 });
  assert.deepEqual(KEYWORD_CATEGORY_ARROW_ZONES.map((a) => [a.x, a.y, a.w, a.h, a.delta]),
    [[83, 119, 7, 5, -1], [157, 119, 7, 5, 1]]);
});

test('every painted arrow pixel changes the category in both focuses (Pack 1)', () => {
  for (const focus of ['category', 'grid']) {
    for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
      for (let y = arrow.y; y < arrow.y + arrow.h; y++) {
        for (let x = arrow.x; x < arrow.x + arrow.w; x++) {
          const { context, menu } = keywordFixture();
          const state = { ...menu, focus };
          const hit = keywordTouch(state, x, y, context);
          const expected = (state.category + arrow.delta + 3) % 3;
          assert.equal(hit.state.category, expected,
            `${focus} painted arrow pixel (${x},${y}) must move to category ${expected}`);
          assert.equal(hit.state.pendingCategory, expected);
          assert.equal(hit.state.focus, 'category', 'the tab-row arrow enters category focus like a tab icon');
        }
      }
    }
  }
});

test('packs 2-6 keep the painted arrows inert; the category icons still work', () => {
  for (const arrow of KEYWORD_CATEGORY_ARROW_ZONES) {
    const { context, menu } = keywordFixture();
    const hit = keywordTouch(menu, arrow.x + 3, arrow.y + 2, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 arrow pixel (${arrow.x + 3},${arrow.y + 2}) stays inert`);
    assert.equal(hit.effect, null);
  }
  const { context, menu } = keywordFixture();
  const icon = keywordTouch(menu, KEYWORD_TAB_ORIGIN.x + 1, KEYWORD_TAB_ORIGIN.y + 1, context);
  assert.equal(icon.state.category, 0);
  assert.equal(icon.state.pendingCategory, 0);
});

test('the mounted keyword menu exposes both arrow controls over the same art', () => {
  const { context, menu } = keywordFixture();
  const { doc, layer } = menuDocument();
  let pointed = null;
  mountKeywordMenu(doc, layer, menu, {
    packId: 1,
    onTouch: (x, y) => { pointed = { x, y }; },
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && (node.attrs['data-action'] === 'keyword-category-prev'
      || node.attrs['data-action'] === 'keyword-category-next')) buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  assert.deepEqual(buttons.map((b) => b.attrs['data-action']).sort(),
    ['keyword-category-next', 'keyword-category-prev']);
  const prev = buttons.find((b) => b.attrs['data-action'] === 'keyword-category-prev');
  const next = buttons.find((b) => b.attrs['data-action'] === 'keyword-category-next');
  assert.equal(prev.style.left, `${(83 / 240) * 100}%`);
  assert.equal(prev.style.top, `${(119 / 400) * 100}%`);
  assert.equal(prev.style.width, `${(7 / 240) * 100}%`);
  assert.equal(prev.style.height, `${(5 / 400) * 100}%`);
  assert.equal(next.style.left, `${(157 / 240) * 100}%`);
  for (const button of buttons) button.listeners.click[0]({ detail: 0, stopPropagation() {} });
  assert.deepEqual(pointed, { x: 158, y: 120 }, 'the mounted click routes a real point through the arrow');
  const hit = keywordTouch(menu, pointed.x, pointed.y, context);
  assert.equal(hit.state.category, 2);
});

test('the render plan declares the arrow touch zones for Pack 1 only', () => {
  const { context, menu } = keywordFixture();
  const plan = keywordMenuPlan(menu, context);
  const zones = plan.ops.filter((op) => op.op === 'touch-zone'
    && (op.action === 'category-prev' || op.action === 'category-next'));
  assert.deepEqual(zones.map((z) => [z.x, z.y, z.w, z.h, z.action]), [
    [83, 119, 7, 5, 'category-prev'],
    [157, 119, 7, 5, 'category-next'],
  ]);
  const pack2 = keywordMenuPlan(menu, { ...context, packId: 2 });
  assert.equal(pack2.ops.filter((op) => op.op === 'touch-zone'
    && (op.action === 'category-prev' || op.action === 'category-next')).length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-b212-b219-keyword-cell-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-b212-b219-keyword-cell-art", async () => {
/**
 * Approved ROP1-B212 (S05-T05) and ROP1-B219 (S05-T12): the keyword cell
 * target and the selected ending cell include the drawn NEW badge and the
 * selected cursor mark.
 *
 * KeywordMenu_drawIcon 0x4c368..0x4c3b0 draws p/RMGM[1] (9x9, anchor 0x12)
 * on the active grid selection and p/RMGC[2|3] (17x7) at (cellX-2,cellY+8)
 * for a state-2 keyword. Menu_ProcessTouchTable 0x51d30 / 0x51df8 / 0x51e4c
 * only tests the native 12x14 cell. The approved Pack-1 port unions the
 * painted parts with the cell (never shrinks) and tests the selected cell
 * first; EndMenu_Render 0x4c4f4..0x4c528 uses the same mark on the selected
 * ending cell.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

// KeywordMenu_drawIcon 0x4c390 -> p/RMGC 17x7 at (cellX-2, cellY+8);
// 0x4c368 -> p/RMGM[1] 9x9 at (cellX, cellY), anchor 0x12.
const BADGE = { dx: -2, dy: 8, w: 17, h: 7 };
const MARK = { dx: -4, dy: -4, w: 9, h: 9 };

function keywordFixture({ selectedIndex = 0, focus = 'grid', newCell = null } = {}) {
  const keywordStates = new Array(80).fill(3);
  const context = { keywordStates, catalogs, packId: 1 };
  const menu = createKeywordMenu({ keywordStates, catalogs, category: 0, selectedIndex, focus });
  if (newCell !== null) keywordStates[menu.enabledIds[newCell]] = 2;
  return { context, menu, keywordStates };
}

function pixels(rect) {
  const out = [];
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) out.push([x, y]);
  }
  return out;
}

test('an unselected NEW cell accepts every painted badge pixel and keeps its neighbours', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  const origin = { x: 66 + 22, y: 138 };
  const badge = { x: origin.x + BADGE.dx, y: origin.y + BADGE.dy, w: BADGE.w, h: BADGE.h };
  assert.deepEqual(badge, { x: 86, y: 146, w: 17, h: 7 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 86, y: 138, w: 17, h: 15 });
  for (const [x, y] of pixels(badge)) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 1, `painted NEW badge pixel (${x},${y}) must select the cell`);
  }
  // Every previously accepted cell pixel still selects.
  for (const [x, y] of pixels(keywordCellZone(1))) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 1, `native cell pixel (${x},${y}) must keep selecting`);
  }
  // Neighbours keep all their pixels (minus the selected cell 0 itself).
  const zero = keywordCellZone(0);
  for (const [x, y] of [[zero.x, zero.y], [zero.x + 11, zero.y + 13]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 0, `neighbour cell 0 pixel (${x},${y}) stays with cell 0`);
  }
  const two = keywordCellZone(2);
  for (const [x, y] of [[two.x, two.y], [two.x + 11, two.y + 13]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state.selectedIndex, 2, `neighbour cell 2 pixel (${x},${y}) stays with cell 2`);
  }
});

test('packs 2-6 keep the native 12x14 cell without the NEW badge', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  assert.deepEqual({ ...keywordCellZone(1) }, { x: 88, y: 138, w: 12, h: 14 });
  for (const [x, y] of [[86, 146], [102, 152], [101, 147]]) {
    const hit = keywordTouch(menu, x, y, { ...context, packId: 2 });
    assert.equal(hit.state, menu, `pack 2 badge pixel (${x},${y}) stays inert`);
  }
});

test('the active selected cell accepts every pixel of its painted cursor mark', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid' });
  const origin = { x: 66 + 22, y: 138 };
  const mark = { x: origin.x + MARK.dx, y: origin.y + MARK.dy, w: MARK.w, h: MARK.h };
  assert.deepEqual(mark, { x: 84, y: 134, w: 9, h: 9 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 84, y: 134, w: 16, h: 18 });
  for (const [x, y] of pixels(mark)) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.effect?.type, 'open-keyword-detail',
      `painted cursor-mark pixel (${x},${y}) must confirm the selected cell`);
    assert.equal(hit.effect.id, menu.enabledIds[1]);
  }
  for (const [x, y] of pixels(keywordCellZone(1))) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.effect?.type, 'open-keyword-detail', `native cell pixel (${x},${y}) still confirms`);
  }
  // The mark of the selected cell does not steal a neighbour's pixels.
  const zero = keywordCellZone(0);
  assert.equal(keywordTouch(menu, zero.x + 11, zero.y + 13, context).state.selectedIndex, 0);
});

test('the selected NEW cell unions the mark and the badge', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid', newCell: 1 });
  const zone = keywordCellTouchZone(menu, 1, context.keywordStates);
  assert.deepEqual({ ...zone }, { x: 84, y: 134, w: 19, h: 19 });
  for (const [x, y] of [[84, 134], [102, 152], [84, 152], [102, 134]]) {
    assert.equal(keywordTouch(menu, x, y, context).effect?.type, 'open-keyword-detail',
      `selected NEW union pixel (${x},${y}) confirms`);
  }
});

test('category focus paints no cursor mark: those pixels stay inert', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'category' });
  assert.deepEqual({ ...keywordCellTouchZone(menu, 1, context.keywordStates) }, { x: 88, y: 138, w: 12, h: 14 });
  for (const [x, y] of [[84, 134], [88, 134], [84, 140]]) {
    const hit = keywordTouch(menu, x, y, context);
    assert.equal(hit.state, menu, `(${x},${y}) is not part of the unmarked category-focus cell`);
    assert.equal(hit.effect, null);
  }
});

test('the chosen cell is tested before its neighbours in grid focus', () => {
  const { context, menu } = keywordFixture({ selectedIndex: 1, focus: 'grid' });
  // (88,138) is inside both cell 1's base and its own mark; the selected cell
  // must answer (open detail), never a neighbour selection.
  const hit = keywordTouch(menu, 88, 138, context);
  assert.equal(hit.effect?.type, 'open-keyword-detail');
});

test('the mounted Pack-1 keyword buttons use the state-aware geometry', () => {
  const { context, menu, keywordStates } = keywordFixture({ selectedIndex: 0, newCell: 1 });
  const { doc, layer } = menuDocument();
  mountKeywordMenu(doc, layer, menu, {
    packId: 1, keywordStates, onTouch: () => {},
  }, null);
  const buttons = [];
  const walk = (node) => {
    if (node?.tagName === 'BUTTON' && node.attrs['data-action'] === 'keyword-select') buttons.push(node);
    for (const child of node?.children ?? []) walk(child);
  };
  walk(layer);
  const newButton = buttons.find((b) => Number(b.attrs['data-list-index']) === 1);
  assert.equal(newButton.style.left, `${(86 / 240) * 100}%`);
  assert.equal(newButton.style.top, `${(138 / 400) * 100}%`);
  assert.equal(newButton.style.width, `${(17 / 240) * 100}%`);
  assert.equal(newButton.style.height, `${(15 / 400) * 100}%`);
  const plan = keywordMenuPlan(menu, context);
  const op = plan.ops.find((o) => o.op === 'touch-zone' && o.listIndex === 1);
  assert.deepEqual([op.x, op.y, op.w, op.h], [86, 138, 17, 15]);
});

test('the selected ending cell accepts every pixel of the same cursor mark', () => {
  const selectedId = 6; // origin 87,140
  const origin = { x: ENDING_GRID.originX + 22, y: ENDING_GRID.originY + 20 };
  assert.deepEqual([...endingCellRect(selectedId)], [87, 140, 12, 14]);
  assert.deepEqual([...endingCellHitRect(selectedId, selectedId)], [83, 136, 16, 18]);
  const mark = { x: origin.x + MARK.dx, y: origin.y + MARK.dy, w: MARK.w, h: MARK.h };
  for (const [x, y] of pixels(mark)) {
    assert.equal(endingIdAtPoint(x, y, selectedId), selectedId,
      `painted ending cursor-mark pixel (${x},${y}) must select ending ${selectedId}`);
  }
  for (const [x, y] of pixels(endingCellRect(selectedId))) {
    assert.equal(endingIdAtPoint(x, y, selectedId), selectedId, `native ending pixel (${x},${y}) still selects`);
  }
  // An unselected cell keeps its native 12x14 rect.
  assert.deepEqual([...endingCellHitRect(5, selectedId)], [65, 140, 12, 14]);
  assert.equal(endingIdAtPoint(83, 136, null), null, 'without a selection the mark is not live');
  assert.equal(endingIdAtPoint(83, 136), null);
  // Outside the mark/base union stays inert.
  assert.equal(endingIdAtPoint(82, 136, selectedId), null);
  assert.equal(endingIdAtPoint(83, 135, selectedId), null);
  assert.equal(endingIdAtPoint(99, 154, selectedId), null);
});

test('the mounted ending controls expand only the selected cell', () => {
  const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000, endings: [3] });
  controller.skipTitleGate();
  controller.pressKey('ok'); // title -> main
  controller.pressKey('ok'); // main -> new
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok'); // new row 2 -> endings
  assert.equal(controller.state.view, 'endings');
  const controls = describeControls(controller.state);
  const selected = controller.state.endingSelected;
  for (const control of controls) {
    if (control.id === `ending-${selected}`) {
      assert.deepEqual([...control.rect], [...endingCellHitRect(selected, selected)]);
    } else if (control.id.startsWith('ending-')) {
      const id = Number(control.id.slice('ending-'.length));
      assert.deepEqual([...control.rect], [...endingCellRect(id)]);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
