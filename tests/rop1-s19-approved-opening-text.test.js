/**
 * Approved ROP1-B292 (S19-02): the second-cycle opening dialogue shows four
 * misspelled words of the shipped map text: '오랫만이다' (105:15), '낚시대'
 * (105:19, 105:21), '캥기는' (106:14), '폭싹' (105:10).
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - EventMgr_getString 0x35280 serves mf/_FILE_M_105 / mf/_FILE_M_106 strings
 *   verbatim (offset = index + sum of length bytes at 0x35218), so the APK
 *   prints the shipped words as-is. The strings below are the VFS copies.
 * - The port (src/render/text.js, APPROVED_OPENING_TEXT) serves the standard
 *   spellings '오랜만이다', '낚싯대를', '켕기는', '폭삭' for those map/text
 *   ids only; the same words elsewhere (e.g. map 112 string 2, map 50
 *   string 101) stay as shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { loadCatalogs, getKeywordDsc } from '../src/resources/catalogs.js';
import { createKeywordDetail } from '../src/ui/native-secondary-menu.js';
import * as linkedTextModule from '../src/resources/linked-text.js';
import { getLinkedText } from '../src/resources/linked-text.js';
import { confirmationPlan } from '../src/render/native-title-menu.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { loadSprites } from '../src/resources/sprites.js';

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
// The production composition (tokenizeRawText): tutorial-icon corrections
// first, then opening-text corrections.
const serveApproved = (rawText, opts) => approvedOpeningText(textModule.approvedTutorialIconText(rawText, opts), opts);

const { layoutText } = textModule;
const approvedOpeningText = (rawText, opts) => {
  assert.equal(typeof textModule.approvedOpeningText, 'function', 'src/render/text.js must export approvedOpeningText');
  return textModule.approvedOpeningText(rawText, opts);
};
import { indexNamedResources } from '../src/resources/vfs.js';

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
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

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

/** B292 entries: [mapId, textId, shipped word, standard word]. */
const B292 = [
  [105, 15, '오랫만이다', '오랜만이다'],
  [105, 19, '낚시대를', '낚싯대를'],
  [105, 21, '낚시대를', '낚싯대를'],
  [106, 14, '캥기는', '켕기는'],
  [105, 10, '폭싹', '폭삭'],
];

function layoutShape(rawText, mapId, textId) {
  const laid = layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId: 1,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    widths: laid.pages.map((p) => p.lines.map((l) => l.width)),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

function drainDialoguePairs(session) {
  const pairs = [];
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      pairs.push(snap);
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
  return pairs;
}

/** B292 expected corrected strings (105:10 also carries the B293 fix). */
const B292_EXPECTED = new Map([
  [15, '마음이 동한다.;이런 느낌은 오랜만이다.'],
  [19, '}낚싯대를 꺼내어 두 손으로 잡고 무릎으로 부러뜨려 버렸다.&'],
  [21, '}부러진 낚싯대를 던져버린 남자는 주머니에 손을 꽂고 휘파람을 불며 저택으로 향했다.&'],
  [10, '뭣하러 저런 폭삭 무너지려는 건물에 들어가는 거야.'],
]);
const B292_EXPECTED_106 = new Map([
  [14, '게다가 초대라는 것도 영 수상하고, 오란다고 다 온 댁들도 어딘가 켕기는 게 있겠지.'],
]);

test('ROP1-B292 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldWord] of B292.map(([m, t, o]) => [m, t, o])) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = (mapId === 105 ? B292_EXPECTED : B292_EXPECTED_106).get(textId);
    assert.ok(corrected, `map ${mapId}:${textId} has a pinned corrected string`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId }), corrected);
    // Omitted dialogue identity still matches by exact shipped text.
    assert.equal(approvedOpeningText(shipped), corrected);
    // Packs 2-6 keep the shipped spelling.
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped);
    // Wrong ids keep the shipped spelling.
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped);
  }
  // A different string under the same ids is never rewritten.
  assert.equal(approvedOpeningText('마음이 든다.;이런 느낌은 오랫만이다.', { packId: 1, mapId: 105, textId: 15 }),
    '마음이 든다.;이런 느낌은 오랫만이다.');
  // Approved ROP1-B302 (S20-03) now corrects map 112 string 2 as well
  // ('오랫만' -> '오랜만'); the B292 scoping note above is superseded there.
  const other = mapText(112, 2);
  assert.ok(other.includes('오랫만'), 'map 112 string 2 ships 오랫만');
  assert.equal(approvedOpeningText(other, { packId: 1, mapId: 112, textId: 2 }), '여러분 안녕! 오랜만입니다.');
});

test('ROP1-B292 layout serves the corrected words with identical page breaks', () => {
  for (const [mapId, textId, oldWord, newWord] of B292) {
    const shipped = mapText(mapId, textId);
    const corrected = shipped.replace(oldWord, newWord);
    const laid = layoutText(shipped, {
      font,
      width: 218,
      maxLines: 3,
      iconWidths: rpt1Icons.map((img) => img.width),
      packId: 1,
      mapId,
      textId,
    });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    assert.ok(glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    // Same-glyph-count swaps cannot move a wrap: compare before/after shape.
    // (layoutText always applies the pack-1 correction, so compare against a
    // pack-2 pass which keeps the shipped text.)
    const shippedShape = layoutText(shipped, {
      font,
      width: 218,
      maxLines: 3,
      iconWidths: rpt1Icons.map((img) => img.width),
      packId: 2,
      mapId,
      textId,
    });
    assert.equal(laid.pages.length, shippedShape.pages.length, `map ${mapId}:${textId} page count`);
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedShape.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
  }
});

test('ROP1-B292 production path: second-cycle opening dialogues lay out corrected words', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(105);
  const pairs = drainDialoguePairs(session);
  const reached = new Set(pairs.map((s) => `${s.mapId}:${s.dialogue?.textId}`));
  for (const [mapId, textId, oldWord, newWord] of B292) {
    const snap = pairs.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `second-cycle opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const shape = layoutShape(snap.dialogue.rawText, mapId, textId);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
  assert.ok(reached.size > 0);
});

/** B293 entries: [mapId, textId, shipped word, standard word] (106:17 has two). */
const B293 = [
  [106, 52, '아닌 듯 하다', '아닌 듯하다'],
  [106, 54, '알텐데요', '알 텐데요'],
  [106, 62, '세번째의', '세 번째의'],
  [106, 9, '불안해 하는', '불안해하는'],
  [105, 3, '인적없는', '인적 없는'],
  [105, 6, '안하던', '안 하던'],
  [105, 10, '들어가는거야', '들어가는 거야'],
  [105, 14, '한 두 녀석이', '한두 녀석이'],
  [106, 6, '듯 해.', '듯해.'],
  [106, 17, '듣자하니', '듣자 하니'],
  [106, 17, '아닌 듯 하다', '아닌 듯하다'],
  [106, 21, '짭새 뿐이었지', '짭새뿐이었지'],
  [106, 26, '수 밖엔', '수밖엔'],
  [106, 32, '몸쓰는', '몸 쓰는'],
  [106, 34, '이 곳에서', '이곳에서'],
  [106, 38, '이 때는', '이때는'],
];

/**
 * B293 strings whose +/- one-space edit moves a line break by exactly one
 * glyph (measured at production geometry, dialogueLayout wrapWidth 218).
 * Key: 'mapId:textId' -> per-page [corrected nospace lines, shipped nospace
 * lines]. All other B293 strings keep every break.
 */
const B293_MOVED = new Map([
  ['106:62', [[
    ['[SYSTEM:키워드파일(2/2)]', '', '단축아이콘로메뉴를연뒤세번', '째의[키워드파일]항목에서확인할수', '있다.', '단축아이콘', '-위내용은키워드로다시확인할수있', '습니다.'],
    ['[SYSTEM:키워드파일(2/2)]', '', '단축아이콘로메뉴를연뒤세번째', '의[키워드파일]항목에서확인할수', '있다.', '단축아이콘', '-위내용은키워드로다시확인할수있', '습니다.'],
  ]]],
  ['106:9', [[
    ['불안해하는승아를곁눈질하며몸을일으', '켰다.'],
    ['불안해하는승아를곁눈질하며몸을일', '으켰다.'],
  ]]],
  ['105:14', [[
    ['..한두녀석이들어가는게아니다이거', '지.'],
    ['..한두녀석이들어가는게아니다이', '거지.'],
  ]]],
  ['106:26', [[
    ['서로들도와가며헤쳐나가는수밖엔없겠', '군.'],
    ['서로들도와가며헤쳐나가는수밖엔없', '겠군.'],
  ]]],
  ['106:32', [[
    ['몸쓰는일은그쪽이하고,난머리를', '쓰겠다이거지.'],
    ['몸쓰는일은그쪽이하고,난머리를쓰', '겠다이거지.'],
  ]]],
  ['106:34', [[
    ['[SYSTEM:2회차이후(1/2)]', '', '새로운등장인물[하무열]이등장함.', '사건의진상을밝히고이곳에서빠져나갈', '수있음.', '바뀐대화내용과새로등장하는키워드', '에유념하며진행.'],
    ['[SYSTEM:2회차이후(1/2)]', '', '새로운등장인물[하무열]이등장함.', '사건의진상을밝히고이곳에서빠져나', '갈수있음.', '바뀐대화내용과새로등장하는키워드', '에유념하며진행.'],
  ]]],
  ['106:38', [[
    ['[SYSTEM:2회차키워드(2/3)]', '', '이때는키워드의제목만볼수있으며내', '용은[미입수키워드]로표시됨.', '키워드를입수하면내용확인이가능해지', '며선택지나진행에따라얻을수없는', '키워드도있음.'],
    ['[SYSTEM:2회차키워드(2/3)]', '', '이때는키워드의제목만볼수있으며', '내용은[미입수키워드]로표시됨.', '키워드를입수하면내용확인이가능해지', '며선택지나진행에따라얻을수없는', '키워드도있음.'],
  ]]],
]);

test('ROP1-B293 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B293) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong id keeps shipped spacing`);
  }
  // String 10 carries both B292 and B293 fixes on the same shipped string.
  const ten = mapText(105, 10);
  assert.equal(approvedOpeningText(ten, { packId: 1, mapId: 105, textId: 10 }),
    '뭣하러 저런 폭삭 무너지려는 건물에 들어가는 거야.');
  // String 17 carries two B293 fixes.
  const seventeen = mapText(106, 17);
  assert.equal(approvedOpeningText(seventeen, { packId: 1, mapId: 106, textId: 17 }),
    '}듣자 하니 초대를 받은 건 나와 승아만이 아닌 듯하다.&');
  // The same words elsewhere belong to other surfaces and stay as shipped.
  // Approved ROP1-B320 (S20-06) corrects map 50 #101 ('듯 하다') and
  // map 17 #67 ('듯 해.'), and ROP1-B321 corrects 24 #11 / 101 #32 /
  // 109 #33 ('이 곳'). Map 50 #31 ('두 개 뿐' / '수 밖') is corrected by
  // ROP1-B319 (both joins together, 3 -> 2 lines), so it does not stay
  // as shipped here.
  {
    const other = mapText(50, 31);
    assert.ok(other.includes('수 밖엔'), 'map 50:31 ships 수 밖엔');
    assert.ok(!approvedOpeningText(other, { packId: 1, mapId: 50, textId: 31 }).includes('수 밖엔'),
      'map 50:31 serves 수밖엔 (ROP1-B319)');
  }
});

test('ROP1-B293 production path: opening dialogues lay out corrected spacing with identical wraps', () => {
  const drain = (clearCount) => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(105);
    return drainDialoguePairs(session);
  };
  const first = drain(0);
  const second = drain(1);
  const all = [...first, ...second];
  const reached = new Set(all.map((s) => `${s.mapId}:${s.dialogue?.textId}`));
  for (const [mapId, textId, oldWord, newWord] of B293) {
    const snap = all.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `opening must reach map ${mapId}:${textId}`);
    assert.ok(reached.has(`${mapId}:${textId}`));
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    // Production geometry (dialogueLayout) drives both layouts.
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    assert.ok(layout, `dialogue layout must exist for map ${mapId}:${textId}`);
    const opts = {
      font,
      width: layout.wrapWidth,
      maxLines: layout.maxLines,
      iconWidths: rpt1Icons.map((img) => img.width),
      mapId,
      textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    assert.ok(glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    // Wrap check at real production geometry. A +/- one-space edit only
    // shifts a line width by 7 px, but a line within 7 px of full moves its
    // break by exactly one glyph. Pages and line counts never change; pin
    // every moved break explicitly below (reported in result.json) and
    // require all other lines to keep the same non-space glyphs.
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    const nospace = (page) => {
      let lines = page.lines
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
      if (mapId === 105 && textId === 10) lines = lines.map((s) => s.replace(/폭삭/g, '폭싹'));
      return lines;
    };
    const moved = B293_MOVED.get(`${mapId}:${textId}`);
    laid.pages.forEach((page, pi) => {
      const mine = nospace(page);
      const theirs = nospace(shippedLaid.pages[pi]);
      if (moved && moved[pi]) {
        assert.deepEqual(mine, moved[pi][0], `map ${mapId}:${textId} page ${pi} corrected lines`);
        assert.deepEqual(theirs, moved[pi][1], `map ${mapId}:${textId} page ${pi} shipped lines`);
        assert.notDeepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} break moved`);
      } else {
        assert.deepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} line glyphs`);
      }
    });
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedLaid.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
  }
});

const catalogsRaw = readAssetJson('catalogs');
const catalogs = loadCatalogs(catalogsRaw);
const rawDsc = (id) => catalogsRaw.groups['6'].rows[id].dsc;

test('ROP1-B294: map 106 string 35 and keyword 47 use [2회차 재도전] like the drawn item', () => {
  const shipped = mapText(106, 35);
  assert.ok(shipped.includes('[2회차 재시작]'), 'map 106 string 35 ships [2회차 재시작]');
  const corrected = shipped.replace('[2회차 재시작]', '[2회차 재도전]');
  assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: 106, textId: 35 }), corrected);
  assert.equal(approvedOpeningText(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(approvedOpeningText(shipped, { packId: 2, mapId: 106, textId: 35 }), shipped, 'pack 2 keeps shipped name');
  // Keyword 47 (same scene grants it with opcode 56 (47,2)).
  const before = rawDsc(47);
  assert.ok(before.includes('[2회차 재시작]'), 'keyword 47 ships [2회차 재시작]');
  const after = getKeywordDsc(catalogs, 47);
  assert.ok(after.includes('[2회차 재도전]'), 'keyword 47 serves [2회차 재도전]');
  assert.ok(!after.includes('[2회차 재시작]'), 'keyword 47 drops [2회차 재시작]');
  // Approved ROP1-B321 (S20-07) also joins '이 곳' here; the B294
  // rename alone would leave it split, so the differs-only pin is
  // retargeted below.
  assert.equal(after, before.replaceAll('[2회차 재시작]', '[2회차 재도전]').replaceAll('이 곳', '이곳'),
    'keyword 47 differs only by the rename and the ROP1-B321 join');
  assert.ok(after.includes('이곳에서'), 'keyword 47 serves the ROP1-B321 join');
  // Production path: the keyword page shows the corrected name.
  const detail = createKeywordDetail({ id: 47, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('[2회차 재도전]'), 'keyword page serves [2회차 재도전]');
  assert.ok(!detail.text.includes('[2회차 재시작]'), 'keyword page drops [2회차 재시작]');
  // The drawn option label stays as shipped ('2회차 재도전', t/_T_L load:7).
  assert.equal(readAssetJson('linked-text').banks.load.entries[7].text, '2회차 재도전');
});

test('ROP1-B294 production path: second-cycle tutorial page lays out the renamed item', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 35) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 35');
  assert.equal(snap.mapId, 106);
  assert.equal(snap.dialogue.rawText, mapText(106, 35), 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 35,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
  assert.ok(glyphs.includes('[2회차재도전]'), 'production layout serves [2회차 재도전]');
  assert.ok(!glyphs.includes('[2회차재시작]'), 'production layout drops [2회차 재시작]');
  // Same-glyph-count rename (3 -> 3): no page break moves.
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
  assert.deepEqual(laid.pages.map((p) => p.lines.map((l) => l.width)),
    shippedLaid.pages.map((p) => p.lines.map((l) => l.width)), 'line widths');
});

test('ROP1-B295: map 106 string 63 heads the quick-save tutorial with keyword 79\u2019s name', () => {
  const shipped = mapText(106, 63);
  assert.ok(shipped.includes('[SYSTEM : 퀵 세이브]'), 'map 106 string 63 ships [SYSTEM : 퀵 세이브]');
  const corrected = shipped.replace('퀵 세이브', '퀵세이브');
  assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: 106, textId: 63 }), corrected);
  assert.equal(approvedOpeningText(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(approvedOpeningText(shipped, { packId: 2, mapId: 106, textId: 63 }), shipped, 'pack 2 keeps shipped name');
  // Keyword 79 (granted by opcode 56 (79,2) right after string 63) is titled
  // '퀵세이브' — the tutorial heading matches it now.
  assert.equal(catalogsRaw.groups['6'].rows[79].subject, '퀵세이브', 'keyword 79 subject is 퀵세이브');

  // Production path: first-cycle map 106 function 1 opens textId 63.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 63) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'first-cycle map 106 must open textId 63');
  assert.equal(snap.dialogue.rawText, shipped, 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 63,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  assert.ok(glyphs.includes('[SYSTEM : 퀵세이브]'), 'production layout serves [SYSTEM : 퀵세이브]');
  assert.ok(!glyphs.includes('퀵 세이브'), 'production layout drops 퀵 세이브');
  // -7 px on the heading line: pages and line breaks unchanged.
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  const nospace = (page) => page.lines
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
  laid.pages.forEach((page, pi) => {
    assert.deepEqual(nospace(page), nospace(shippedLaid.pages[pi]),
      `page ${pi} line glyphs (no break moved)`);
  });
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
});

test('ROP1-B296: map 106 string 36 serves 단축아이콘 b나 like keyword 49 and string 62 do', () => {
  const shipped = mapText(106, 36);
  assert.ok(shipped.includes('단축아이콘 i 이나'), 'map 106 string 36 ships 단축아이콘 i 이나');
  const corrected = shipped.replace('단축아이콘 i 이나', '단축아이콘 b나');
  // Both approvals apply through the one combined entry.
  assert.equal(serveApproved(shipped, { packId: 1, mapId: 106, textId: 36 }), corrected);
  assert.equal(serveApproved(shipped), corrected, 'omitted ids match by exact text');
  assert.equal(serveApproved(shipped, { packId: 2, mapId: 106, textId: 36 }), shipped, 'pack 2 keeps shipped particle');
  assert.equal(textModule.approvedTutorialIconText(shipped, { packId: 1, mapId: 106, textId: 36 }), corrected);
  // The companion namings: keyword 49 writes 'b나', string 62 writes '단축아이콘 b로'.
  assert.ok(rawDsc(49).includes('선택 대기 중에는 b나'), 'keyword 49 writes b나');
  assert.ok(mapText(106, 62).includes('단축아이콘 b로'), 'map 106 string 62 writes 단축아이콘 b로');
  assert.ok(corrected.includes('단축아이콘 b나'), 'corrected string writes 단축아이콘 b나');

  // Production path: second-cycle map 106 function 0 opens textId 36.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  let snap = null;
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const s = session.snapshot();
    if (s.wait === 'dialogue') {
      if (s.dialogue?.textId === 36) { snap = s; break; }
      session.advanceDialogue();
    } else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'animation' || s.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 36');
  assert.equal(snap.dialogue.rawText, shipped, 'session serves the shipped rawText');
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  const opts = {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    iconWidths: rpt1Icons.map((img) => img.width), mapId: 106, textId: 36,
  };
  const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
  const flat = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items);
  const icons = flat.filter((it) => it.kind === 'icon').map((it) => [it.iconIndex, it.letter]);
  assert.deepEqual(icons, [[1, 'b'], [5, 'f'], [6, 'g']], 'production layout emits c/RPT1 b, f, g');
  const glyphs = flat.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
  assert.ok(glyphs.includes('단축아이콘나'), 'production layout serves b나');
  assert.ok(!glyphs.includes('이나'), 'production layout drops 이나');
  // Wrap: the edit removes 20 px (' 이') and one line break moves by exactly
  // one glyph ('키' joins the previous line); pages and line count unchanged
  // (pinned in result.json).
  const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shippedLaid.pages.length, 'page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length),
    shippedLaid.pages.map((p) => p.lines.length), 'lines per page');
  const nospace = (page) => page.lines
    .map((l) => l.items.filter((it) => it.kind === 'glyph' || it.kind === 'icon')
      .map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char)).join('').replace(/ /g, ''));
  // Pin the moved breaks exactly: B296 removed ' 이' so '키' joins
  // line 4; S09-V02 then wraps the 30px MENU icon to line 4, moving
  // '와키' to the start of line 5 (pages and line count unchanged).
  assert.deepEqual(nospace(laid.pages[0]), [
    '[SYSTEM:선택지]', '', '최대세가지의선택지중하나를골라',
    '진행.선택대기중에는단축아이콘', '[b]나[f],[g]단축아이콘을눌러캐릭터',
    '와키워드참고가능.', '-위내용은키워드로다시확인할수있', '습니다.',
  ], 'map 106:36 corrected lines (one-glyph break move)');
  assert.deepEqual(nospace(shippedLaid.pages[0]), [
    '[SYSTEM:선택지]', '', '최대세가지의선택지중하나를골라',
    '진행.선택대기중에는단축아이콘[i]', '이나[f],[g]단축아이콘을눌러캐릭터와',
    '키워드참고가능.', '-위내용은키워드로다시확인할수있', '습니다.',
  ], 'map 106:36 shipped lines');
});

/** B297 map entries: [mapId, textId, shipped word, standard word]. */
const B297 = [
  [105, 2, '잡아 넣는', '잡아넣는'],
  [105, 20, '개똥같은', '개똥 같은'],
  [105, 25, '시간낭비는', '시간 낭비는'],
  [105, 30, '살아있을', '살아 있을'],
  [106, 7, '차려보니', '차려 보니'],
  [106, 8, '사라져버렸어.', '사라져 버렸어.'],
  [106, 16, '소리죽여', '소리 죽여'],
  [106, 38, '표시됨.; 키워드를', '표시됨.;키워드를'],
];

/**
 * B297 strings whose +/- one-space edit moves a line break by exactly one
 * glyph (measured at production geometry, dialogueLayout wrapWidth 218).
 * Key: 'mapId:textId' -> per-page [corrected nospace lines, shipped nospace
 * lines]. All other B297 strings keep every break.
 */
const B297_MOVED = new Map([
  ['105:2', [[
    ['망할자식들잡아넣는게재밌지내팔자', '에무슨낚시냐고.'],
    ['망할자식들잡아넣는게재밌지내팔', '자에무슨낚시냐고.'],
  ]]],
  ['105:20', [[
    ['개똥같은낚시,내평생다시하나봐', '라.'],
    ['개똥같은낚시,내평생다시하나봐라', '.'],
  ]]],
  ['106:7', [[
    ['정신차려보니다죽은듯이자고있더', '라고.'],
    ['정신차려보니다죽은듯이자고있더라', '고.'],
  ]]],
]);

const linkedJson = readAssetJson('linked-text');
const loadRaw = (id) => linkedJson.banks.load.entries[id].text;

test('ROP1-B297: opening spacing and punctuation served for the exact map/text ids and t/_T_L prompts', () => {
  for (const [mapId, textId, oldWord, newWord] of B297) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = serveApproved(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    if (!(mapId === 106 && textId === 38)) {
      assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    } else {
      // 106:38 also carries the B293 fix (이때는).
      assert.ok(!corrected.includes('이 때는'), 'map 106:38 drops 이 때는');
      assert.ok(corrected.includes('이때는'), 'map 106:38 serves 이때는');
    }
    assert.equal(serveApproved(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(serveApproved(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(serveApproved(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong id keeps shipped spacing`);
  }
  // String 38 carries both B293 and B297 fixes.
  assert.equal(serveApproved(mapText(106, 38), { packId: 1, mapId: 106, textId: 38 }),
    '{[SYSTEM : 2회차 키워드(2/3)]&;;이때는 키워드의 제목만 볼 수 있으며 내용은 [미입수 키워드]로 표시됨.;키워드를 입수하면 내용 확인이 가능해지며 선택지나 진행에 따라 얻을 수 없는 키워드도 있음.');
  // t/_T_L prompts: served verbatim (the ROP1-B297 period additions were
  // reverted: they wrap a lone '.' onto line 2 / head line 2 in the 140px box).
  assert.equal(linkedTextModule.APPROVED_LOAD_TEXT, undefined, 'APPROVED_LOAD_TEXT removed');
  assert.equal(linkedTextModule.getLoadText, undefined, 'getLoadText removed (served verbatim)');
  assert.equal(loadRaw(0), '신규 데이터를 작성합니다');
  assert.equal(getLinkedText(linkedJson, 'load', 0), '신규 데이터를 작성합니다');
  assert.equal(loadRaw(5), '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  assert.equal(getLinkedText(linkedJson, 'load', 5), '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  for (const id of [1, 2, 3, 4, 6, 7, 8]) {
    assert.equal(getLinkedText(linkedJson, 'load', id), loadRaw(id), `load:${id} stays verbatim`);
  }
  // The JSON bank itself stays verbatim (completeness pins it against the VFS).
  assert.equal(loadRaw(0), '신규 데이터를 작성합니다');
  // 106:38 word-reveal: the stray space spent one empty tick; now the break
  // holds '키워드를' whole. The per-tick reveal (26 ticks, no zero-glyph
  // tick) is pinned in tests/rop1-s19-approved-opening-reveal.test.js.
});

test('ROP1-B297 production path: opening dialogues and new-game prompts lay out as approved', () => {
  const drain = (clearCount) => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(105);
    return drainDialoguePairs(session);
  };
  const all = [...drain(0), ...drain(1)];
  for (const [mapId, textId, oldWord, newWord] of B297) {
    const snap = all.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    const opts = {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      iconWidths: rpt1Icons.map((img) => img.width), mapId, textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const glyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
    // 106:38's new word spans the ';' newline (not a glyph item); its served
    // form is pinned by the scoping test and the moved-break pins below.
    if (!(mapId === 106 && textId === 38)) {
      assert.ok(glyphs.replace(/ /g, '').includes(newWord.replace(/ /g, '')), `map ${mapId}:${textId} serves ${newWord}`);
      assert.ok(!glyphs.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    } else {
      assert.ok(glyphs.replace(/ /g, '').includes('키워드를'), 'map 106:38 serves 키워드를 after the break');
    }
    // Wrap check at production geometry. Three B297 strings move one line
    // break by exactly one glyph (pinned below; reported in result.json);
    // all other B297 strings keep every break. (106:38's move is the B293
    // '이때는' effect, already pinned in B293_MOVED — the added '; ' fix
    // moves nothing further.)
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    const nospace = (page) => page.lines
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    const key = `${mapId}:${textId}`;
    const moved = B297_MOVED.get(key) ?? (key === '106:38' ? B293_MOVED.get(key) : null);
    laid.pages.forEach((page, pi) => {
      const mine = nospace(page);
      const theirs = nospace(shippedLaid.pages[pi]);
      if (moved && moved[pi]) {
        assert.deepEqual(mine, moved[pi][0], `map ${mapId}:${textId} page ${pi} corrected lines`);
        assert.deepEqual(theirs, moved[pi][1], `map ${mapId}:${textId} page ${pi} shipped lines`);
        assert.notDeepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} break moved`);
      } else {
        assert.deepEqual(mine, theirs, `map ${mapId}:${textId} page ${pi} line glyphs (no break moved)`);
      }
    });
  }

  // Production prompts: the real getLinkedText adapter behind confirmationPlan.
  assert.equal(linkedTextModule.getLoadText, undefined, 'prompt adapter is getLinkedText, not getLoadText');
  const sprites = loadSprites(spritesJson);
  const rcno = sprites.get('s/RCNO');
  const loadText = (id) => getLinkedText(linkedJson, 'load', id);
  // No save: header load:0 (NewGameSub_Render prompt site 0x59980..0x59990 getLinkedText(7, sl), sl=0 at 0x59908).
  const bare = createNativeTitleMenu({ hasCheckpoint: false, endings: [1], createdAt: 0, now: () => 60_000 });
  bare.pressKey('ok'); bare.pressKey('ok'); bare.pressKey('down'); bare.pressKey('ok');
  const barePlan = confirmationPlan(bare.state, { rcno }, { loadText, preview: null });
  const bareTexts = Object.fromEntries(barePlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(bareTexts['load:0'].text, '신규 데이터를 작성합니다');
  assert.equal(bareTexts['load:0'].width, 140, 'header width is the 140px confirmation box');
  // Fresh with a save: header load:5 (same prompt site 0x59980..0x59990, sl=5 at 0x59bc0; draw HF_DrawTextAnchorH2 at 0x599c8).
  const fresh = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: { mapTitle: '5층 창고', playtime: '01:23:45', route: 1 }, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok'); fresh.pressKey('ok'); fresh.pressKey('up'); fresh.pressKey('ok');
  assert.equal(fresh.state.confirm.kind, 'fresh');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: fresh.state && { mapTitle: '5층 창고', playtime: '01:23:45', route: 1 } });
  const freshTexts = Object.fromEntries(freshPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(freshTexts['load:5'].text, '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  // 140px wraps of the shipped prompts (production layoutText at width 140):
  // load:0 fits one line; load:5 breaks cleanly. Pinned exactly.
  const lay0 = layoutText(bareTexts['load:0'].text, { font, width: 140, maxLines: 32 });
  assert.deepEqual(lay0.pages[0].lines.map((l) => l.items.filter((i) => i.kind === 'glyph').map((i) => i.char).join('')),
    ['신규 데이터를 작성합니다'], 'load:0 fits one line');
  const lay5 = layoutText(freshTexts['load:5'].text, { font, width: 140, maxLines: 32 });
  assert.deepEqual(lay5.pages[0].lines.map((l) => l.items.filter((i) => i.kind === 'glyph').map((i) => i.char).join('')),
    ['이전 데이터는 삭제됩니다', '새로 하시겠습니까?'], 'load:5 breaks cleanly');
});

test('ROP1-B297: APK pins NewGameSub_Render drawing t/_T_L via getLinkedText 0x5dc44 with the shipped prompts', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // NewGameSub_Render 0x598d0 prompt site 0x59980..0x59990: mov r1, sl (t/_T_L entry id),
  // mov r0, #7 (bank t/_T_L), bl getLinkedText 0x5dc44. sl = 0 at 0x59908, 1 at
  // 0x59928, 5 at 0x59bc0; the prompt draws with HF_DrawTextAnchorH2 0x48570 at 0x599c8.
  assert.equal(elf.readUInt32LE(0x59908), 0xe3a0a000, 'mov sl, #0 (load:0 default)');
  assert.equal(elf.readUInt32LE(0x59bc0), 0xe3a0a005, 'mov sl, #5 (fresh load:5)');
  assert.equal(elf.readUInt32LE(0x59980), 0xe1a0100a, 'mov r1, sl (entry id)');
  assert.equal(elf.readUInt32LE(0x59984), 0xe3a00007, 'mov r0, #7 (t/_T_L bank)');
  const blAt59990 = elf.readUInt32LE(0x59990);
  assert.equal(blAt59990 >>> 24, 0xeb, 'bl at 0x59990');
  assert.equal(0x59990 + 8 + ((blAt59990 << 8) >> 8) * 4, 0x5dc44, 'bl getLinkedText');
  const blAt599c8 = elf.readUInt32LE(0x599c8);
  assert.equal(blAt599c8 >>> 24, 0xeb, 'bl at 0x599c8');
  assert.equal(0x599c8 + 8 + ((blAt599c8 << 8) >> 8) * 4, 0x48570, 'bl HF_DrawTextAnchorH2');
  // The VFS t/_T_L record ships both prompts without the trailing periods.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('t/_T_L').payload);
  assert.ok(decoded.includes('신규 데이터를 작성합니다'), 'VFS t/_T_L ships load:0');
  assert.ok(!decoded.includes('신규 데이터를 작성합니다.'), 'VFS t/_T_L load:0 has no trailing period');
  assert.ok(decoded.includes('이전 데이터는 삭제됩니다 새로 하시겠습니까?'), 'VFS t/_T_L ships load:5');
  assert.ok(!decoded.includes('삭제됩니다. 새로'), 'VFS t/_T_L load:5 has no period after 삭제됩니다');
  // Sibling load:1 ends with a period, confirming the shipped omission.
  assert.ok(decoded.includes('데이터를 불러 게임을 시작합니다.'), 'sibling load:1 ends with a period');
});

test('ROP1-B292: SERVED_TEXT_OVERRIDES pin the shipped and served strings exactly', () => {
  assert.ok(SERVED_TEXT_OVERRIDES[1], 'tools/asset-completeness-rop123.mjs must export SERVED_TEXT_OVERRIDES');
  const mapIds = new Map([['mf/_FILE_M_105', 105], ['mf/_FILE_M_106', 106]]);
  for (const [bank, entries] of Object.entries(SERVED_TEXT_OVERRIDES[1])) {
    for (const [idx, o] of Object.entries(entries)) {
      if (mapIds.has(bank)) {
        const mapId = mapIds.get(bank);
        assert.equal(o.vfs, mapText(mapId, Number(idx)), `${bank}#${idx} vfs must equal the served JSON string`);
        assert.equal(o.port, serveApproved(o.vfs, { packId: 1, mapId, textId: Number(idx) }),
          `${bank}#${idx} port must equal the served correction`);
        assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
      } else if (bank === 'i/RDI6_touch') {
        assert.equal(o.vfs, rawDsc(Number(idx)), `${bank}#${idx} vfs must equal the served JSON row`);
        assert.equal(o.port, getKeywordDsc(catalogs, Number(idx)),
          `${bank}#${idx} port must equal the served correction`);
        assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
      }
    }
  }
  // Every B292/B293/B297 word pair has a declared override.
  for (const list of [B292, B293, B297]) {
    for (const [mapId, textId] of list.map(([m, t]) => [m, t])) {
      const bank = `mf/_FILE_M_${mapId}`;
      assert.ok(SERVED_TEXT_OVERRIDES[1][bank]?.[textId], `${bank}#${textId} must be declared`);
    }
  }
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[35], 'mf/_FILE_M_106#35 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[63], 'mf/_FILE_M_106#63 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_106']?.[36], 'mf/_FILE_M_106#36 must be declared');
  assert.ok(SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[47], 'i/RDI6_touch#47 must be declared');
  // t/_T_L is served verbatim (no declared overrides).
  assert.equal(SERVED_TEXT_OVERRIDES[1]['t/_T_L'], undefined, 't/_T_L has no declared overrides');
});

test('ROP1-B292: the VFS ships the misspelled strings verbatim (EventMgr_getString 0x35280)', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new Map([105, 106].map((id) => [id, new TextDecoder('euc-kr').decode(
    vfs.byName.get(`mf/_FILE_M_${id}`).payload,
  )]));
  for (const [mapId, textId, oldWord] of B292) {
    const shipped = mapText(mapId, textId);
    assert.ok(decoded.get(mapId).includes(shipped), `VFS mf/_FILE_M_${mapId} must ship string ${textId} verbatim`);
    assert.ok(decoded.get(mapId).includes(oldWord), `VFS mf/_FILE_M_${mapId} must ship ${oldWord} verbatim`);
  }
});

function readZipEntry(zipBytes, entryName) {
  let eocd = zipBytes.length - 22;
  while (eocd >= 0 && zipBytes.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  assert.ok(eocd >= 0, 'ZIP EOCD header must exist');
  const total = zipBytes.readUInt16LE(eocd + 10);
  let pos = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < total; i += 1) {
    assert.equal(zipBytes.readUInt32LE(pos), 0x02014b50);
    const method = zipBytes.readUInt16LE(pos + 10);
    const compSize = zipBytes.readUInt32LE(pos + 20);
    const nameLen = zipBytes.readUInt16LE(pos + 28);
    const extraLen = zipBytes.readUInt16LE(pos + 30);
    const commentLen = zipBytes.readUInt16LE(pos + 32);
    const localOff = zipBytes.readUInt32LE(pos + 42);
    const name = zipBytes.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      const localNameLen = zipBytes.readUInt16LE(localOff + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOff + 28);
      const start = localOff + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(start, start + compSize);
      return method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing APK entry: ${entryName}`);
}
