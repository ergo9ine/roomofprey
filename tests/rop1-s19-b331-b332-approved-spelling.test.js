/**
 * Approved ROP1-B331 (S19-V01) and ROP1-B332 (S19-V02): spacing and naming
 * corrections in the pack-1 opening and first-room tutorials.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - EventMgr_getString 0x35280 (0x35284 bl 0x35218; 0x35298 ldr r3,[r2,#4];
 *   0x3529c add r0,r0,r3) returns the shipped map string byte-for-byte, so
 *   the APK prints the spacing slips '짜증난다. 짜증나.', '털어넣었다',
 *   '입수방법' and the spaced '단축 아이콘' as shipped. The strings below
 *   are those VFS copies.
 * - The port (src/render/text.js APPROVED_OPENING_TEXT) serves the standard
 *   spaced forms for ROP1-B331 and the solid '단축아이콘' for ROP1-B332 for
 *   those map/text ids only; the same words elsewhere stay as shipped.
 *
 * Each pair is applied only where its box keeps its pages and lines and no
 * wrapped line starts with punctuation (measured at production geometry,
 * dialogueLayout wrapWidth 218; '-' only on explicit ;- bullets). The
 * one-glyph break move of 105:7 and the unchanged breaks of 0:86 are pinned
 * exactly; pages and line counts never change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import * as completeness from '../tools/asset-completeness-rop123.mjs';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { fnSource } from './helpers/host-input-source.js';
import vm from 'node:vm';

const { layoutText, approvedOpeningText: approvedOpeningTextFn, approvedTutorialIconText, servedDialogueText } = textModule;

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
const iconWidths = rpt1Icons.map((img) => img.width);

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

/** B331 entries: [mapId, textId, shipped phrase, standard phrase]. */
const B331 = [
  [105, 3, '짜증난다. 짜증나.', '짜증 난다. 짜증 나.'],
  [105, 7, '털어넣었다', '털어 넣었다'],
  [106, 37, '입수방법', '입수 방법'],
];

/** B332: spaced phrase is served solid; icon letter for 0:86 stays approved. */
const SPACED = '단축 아이콘';
const SOLID = '단축아이콘';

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

function drainSession(session) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
}

function drainUntilDialogue(session, predicate) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      if (predicate(snap)) return snap;
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  return null;
}

function glyphsOf(laid) {
  return laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
}

function nospaceLines(laid) {
  return laid.pages.map((p) => p.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '')));
}

function firstGlyphOfEachLine(laid) {
  return laid.pages.flatMap((p) => p.lines.map((l) => {
    const chars = l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
    return chars[0] || '';
  }));
}

const PUNCT_START = new Set(['.', ',', '?', '!', ':', ';', '-', ')', ']', '}', '”', '’']);

function assertNoPunctStart(laid, label) {
  const served = laid.sourceText ?? '';
  for (const page of laid.pages) {
    for (const line of page.lines) {
      const chars = line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
      const first = chars[0] || '';
      if (!PUNCT_START.has(first)) continue;
      if (first === '-') {
        // '-' is allowed only on an explicit ;- bullet line already in
        // shipped text, never on a wrapped continuation line.
        const firstItem = line.items.find((it) => it.kind === 'glyph');
        const idx = firstItem ? firstItem.rawIndex : -1;
        const bullet = idx > 0 && served[idx - 1] === ';' && served.includes(';-');
        if (bullet) continue;
      }
      assert.ok(false, `${label} line starts with punctuation: ${JSON.stringify(first)}`);
    }
  }
}

test('ROP1-B331 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldPhrase, newPhrase] of B331) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldPhrase), `map ${mapId}:${textId} ships ${oldPhrase}`);
    assert.ok(!shipped.includes(newPhrase) || oldPhrase === newPhrase, `map ${mapId}:${textId} does not already carry ${newPhrase}`);
    const corrected = servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newPhrase), `map ${mapId}:${textId} serves ${newPhrase}`);
    assert.ok(!corrected.includes(oldPhrase), `map ${mapId}:${textId} drops ${oldPhrase}`);
    assert.equal(servedDialogueText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    // 105:3 also keeps its ROP1-B293 fix.
    if (mapId === 105 && textId === 3) {
      assert.ok(corrected.includes('인적 없는'), 'map 105:3 keeps ROP1-B293 인적 없는');
      assert.ok(!corrected.includes('인적없는'), 'map 105:3 drops 인적없는');
    }
    assert.equal(servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong textId keeps shipped`);
  }
  // These out-of-opening lines keep their own approved corrections (ROP1-B366 and Approved ROP1-B407 (S20-05)).
  const map47 = mapText(47, 20);
  if (map47.includes('짜증나는데')) {
    assert.equal(servedDialogueText(map47, { packId: 1, mapId: 47, textId: 20 }),
      map47.replace('짜증나는데', '짜증 나는데'),
      'map 47:20 짜증나는데 serves the ROP1-B366 correction');
  }
  const map24 = mapText(24, 18);
  if (map24.includes('털어넣고')) {
    assert.equal(servedDialogueText(map24, { packId: 1, mapId: 24, textId: 18 }),
      map24.replace('털어넣고', '털어 넣고'),
      'map 24:18 털어넣고 serves the ROP1-B407 correction');
  }
  // 105:3 pins the exact combined served string.
  const s1053 = mapText(105, 3);
  assert.equal(servedDialogueText(s1053, { packId: 1, mapId: 105, textId: 3 }),
    '비는 쳐오고 인적 없는 길에서 차는 퍼지고.. 짜증 난다. 짜증 나.');
});

test('ROP1-B331 layout keeps pages and lines with identical wraps except the pinned one-glyph moves', () => {
  // Production geometry: dialogueLayout wrapWidth 218, maxLines 3 for standard boxes.
  const session1 = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session1.loadMap(105);
  const pairs = drainDialoguePairs(session1);
  for (const [mapId, textId, oldPhrase, newPhrase] of B331) {
    const snap = pairs.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `second-cycle opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    assert.ok(layout, `dialogue layout must exist for map ${mapId}:${textId}`);
    const opts = {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      iconWidths, mapId, textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedLaid.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
    // No line starts with punctuation ('-' only on explicit ;- bullets).
    assertNoPunctStart(laid, `map ${mapId}:${textId}`);
    // Pin the moved breaks exactly (one-glyph moves measured at production geometry).
    const nospace = (page) => page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    if (mapId === 105 && textId === 7) {
      assert.deepEqual(nospace(laid.pages[0]), ['대신가져온금연껌을몇개쥐고털어', '넣었다.'], '105:7 corrected lines');
      assert.deepEqual(nospace(shippedLaid.pages[0]), ['대신가져온금연껌을몇개쥐고털어넣', '었다.'], '105:7 shipped lines');
    }
    if (mapId === 105 && textId === 3) {
      // Both lines keep the same no-space glyphs; only spaces differ.
      assert.deepEqual(nospace(laid.pages[0]), nospace(shippedLaid.pages[0]), '105:3 no-space glyphs unchanged');
    }
    if (mapId === 106 && textId === 37) {
      laid.pages.forEach((page, pi) => {
        assert.deepEqual(nospace(page), nospace(shippedLaid.pages[pi]), `106:37 page ${pi} no-space glyphs`);
      });
    }
  }
});

test('ROP1-B332 correction is scoped to Pack 1 and composes with ROP1-B163 icon letter', () => {
  const raw036 = mapText(0, 36);
  const raw086 = mapText(0, 86);
  assert.ok(raw036.includes('단축 아이콘 f'), 'map 0 string 36 ships 단축 아이콘 f');
  assert.ok(raw036.includes('b단축아이콘'), 'map 0 string 36 also ships solid b단축아이콘');
  assert.ok(raw086.includes('단축 아이콘 f:'), 'map 0 string 86 ships 단축 아이콘 f:');
  assert.ok(raw086.includes('단축 아이콘 e:'), 'map 0 string 86 ships 단축 아이콘 e:');

  const served036 = servedDialogueText(raw036, { packId: 1, mapId: 0, textId: 36 });
  assert.ok(!served036.includes(SPACED), '0:36 drops 단축 아이콘');
  assert.ok(served036.includes('단축아이콘 f;'), '0:36 serves 단축아이콘 f');
  assert.ok(served036.includes('b단축아이콘'), '0:36 keeps b단축아이콘');
  assert.equal(servedDialogueText(raw036), served036, '0:36 omitted ids match');
  assert.equal(servedDialogueText(raw036, { packId: 2, mapId: 0, textId: 36 }), raw036,
    '0:36 pack 2 keeps shipped spacing');

  // 0:86: tutorial ROP1-B163 makes the first icon d; ROP1-B332 solidifies
  // only the second pair ('단축 아이콘 e:' -> '단축아이콘 e:') because
  // solidifying '단축 아이콘 d:' wraps '-조사' (hyphen at line start) at
  // width 218. The tutorial-only result is the intermediate spaced string;
  // the served dialogue text keeps '단축 아이콘 d:' spaced as shipped.
  const mid086 = approvedTutorialIconText(raw086, { packId: 1, mapId: 0, textId: 86 });
  assert.ok(mid086.includes('단축 아이콘 d:'), '0:86 tutorial-only still spaced d (ROP1-B163)');
  assert.ok(mid086.includes('단축 아이콘 e:'), '0:86 tutorial-only still spaced e');
  const served086 = servedDialogueText(raw086, { packId: 1, mapId: 0, textId: 86 });
  assert.ok(served086.includes('단축 아이콘 d:'), '0:86 keeps 단축 아이콘 d spaced as shipped (wraps -조사 at width 218)');
  assert.ok(!served086.includes('단축아이콘 d:'), '0:86 does not solidify 단축아이콘 d');
  assert.ok(!served086.includes('단축 아이콘 e:'), '0:86 drops 단축 아이콘 e');
  assert.ok(served086.includes('단축아이콘 e:'), '0:86 serves 단축아이콘 e (B332 solid second pair only)');
  assert.ok(!served086.includes('단축아이콘 f:'), '0:86 does not carry f');
  assert.equal(servedDialogueText(raw086), served086, '0:86 omitted ids match');
  assert.equal(servedDialogueText(raw086, { packId: 2, mapId: 0, textId: 86 }), raw086,
    '0:86 pack 2 keeps shipped (both f and spaced)');
  // Pin the exact final served strings.
  assert.equal(served086,
    '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.');
  // 0:36 composes with ROP1-B319 '두번째' -> '두 번째' on L81.
  assert.equal(served036,
    '{[SYSTEM : 인물 파일]&;;등장인물의 프로필이 등록 및 갱신된다. b단축아이콘으로 메뉴를 연 뒤 두 번째 [인물 파일] 항목으로 들어가서 확인할 수 있다.;단축아이콘 f;-위 내용은 키워드로 다시 확인할 수 있습니다.');
});

test('ROP1-B332 layout keeps pages and lines; production icons emit d/e with solid names', () => {
  // Map 0 string 36 (인물 파일 tutorial) is laid out at production geometry
  // mode1 (width 218, maxLines 22) — the same geometry the tutorial icon
  // test uses for map 0 text 36.
  const raw036 = mapText(0, 36);
  const opts36 = { font, width: 218, maxLines: 22, mode: 1, iconWidths, mapId: 0, textId: 36 };
  const laid36 = layoutText(raw036, { ...opts36, packId: 1 });
  const shipped36 = layoutText(raw036, { ...opts36, packId: 2 });
  assert.equal(laid36.pages.length, shipped36.pages.length, '0:36 page count');
  assert.deepEqual(laid36.pages.map((p) => p.lines.length), shipped36.pages.map((p) => p.lines.length), '0:36 lines per page');
  assertNoPunctStart(laid36, '0:36');
  // Same no-space glyphs (removing a space never adds a line; one line is one char shorter).
  laid36.pages.forEach((page, pi) => {
    const a = page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    const b = shipped36.pages[pi].lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    assert.deepEqual(a, b, `0:36 page ${pi} no-space glyphs`);
  });
  const glyphs36 = glyphsOf(laid36);
  assert.ok(glyphs36.includes('단축아이콘'), '0:36 layout serves solid name');
  assert.ok(!glyphs36.includes(SPACED), '0:36 layout drops spaced name');
  const icons36 = laid36.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(icons36.map((it) => [it.iconIndex, it.letter]), [[1, 'b'], [5, 'f']], '0:36 icons are b,f (file icon kept)');

  // Map 0 string 86 is reached via door event 2 + sprite event 13 (function 26).
  const sess86 = new GameSession({ mapsJson, spritesJson, imageDimensions });
  sess86.loadMap(0);
  drainSession(sess86);
  assert.equal(sess86.inspect(2), true, 'door event 2 must fire');
  drainSession(sess86);
  assert.equal(sess86.inspect(13), true, 'sprite 0 event 13 must fire');
  const snap86 = drainUntilDialogue(sess86, (s) => s.dialogue?.textId === 86);
  assert.ok(snap86, 'map 0 func[26] must open textId 86');
  assert.equal(snap86.dialogue.rawText, mapText(0, 86));
  // Production host: real pagesForDialogue owners.
  const ctx = vm.createContext({
    session: sess86, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: 'basic',
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext(['advanceRevealOnce', 'flatPageItems', 'slicePageForReveal', 'pagesForDialogue', 'tickDialogueReveal']
    .map((n) => fnSource(n)).join('\n'), ctx);
  // Prime the host and read the fully revealed page via layoutText at production geometry.
  const snap = sess86.snapshot();
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  assert.ok(layout);
  const opts = { font, width: layout.wrapWidth, maxLines: layout.maxLines, iconWidths, mapId: 0, textId: 86 };
  const laid = layoutText(snap86.dialogue.rawText, { ...opts, packId: 1 });
  const shipped = layoutText(snap86.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shipped.pages.length, '0:86 page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length), shipped.pages.map((p) => p.lines.length), '0:86 lines per page');
  assertNoPunctStart(laid, '0:86');
  const icons = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter]), [[3, 'd'], [4, 'e']], '0:86 icons are d,e');
  const glyphs = glyphsOf(laid);
  assert.ok(glyphs.includes('단축아이콘'), '0:86 layout serves solid name (e pair)');
  assert.ok(glyphs.includes(SPACED), '0:86 layout keeps spaced name (d pair stays as shipped)');
  assert.equal(laid.sourceText, '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.', '0:86 layout serves spaced d and solid e');
  // Unchanged breaks: keeping '단축 아이콘 d:' spaced preserves every shipped
  // line break; only the second pair is solidified.
  const nospace = (page) => page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
  const firstPage = laid.pages[0];
  const firstShipped = shipped.pages[0];
  assert.deepEqual(nospace(firstPage).slice(0, 5), [
    '[SYSTEM:아이템사용(2/2)]', '', '단축아이콘:아이템사용상태의커', '서-조사커서의전환.', '단축아이콘:인벤토리에소지한아이',
  ], '0:86 corrected first five lines (unchanged breaks)');
  assert.deepEqual(nospace(firstShipped).slice(0, 5), [
    '[SYSTEM:아이템사용(2/2)]', '', '단축아이콘:아이템사용상태의커', '서-조사커서의전환.', '단축아이콘:인벤토리에소지한아이',
  ], '0:86 shipped first five lines');
});

test('ROP1-B331/B332 SERVED_TEXT_OVERRIDES pin the shipped and served strings exactly', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['mf/_FILE_M_105', 3],
    ['mf/_FILE_M_105', 7],
    ['mf/_FILE_M_106', 37],
    ['mf/_FILE_M_00', 36],
    ['mf/_FILE_M_00', 86],
  ];
  for (const [bank, idx] of cases) {
    const o = overrides[bank]?.[idx];
    assert.ok(o, `${bank}#${idx} must be declared`);
    const mapId = parseInt(bank.slice('mf/_FILE_M_'.length), 10);
    assert.equal(o.vfs, mapText(mapId, idx), `${bank}#${idx} vfs must equal the served JSON string`);
    assert.equal(o.port, servedDialogueText(o.vfs, { packId: 1, mapId, textId: idx }),
      `${bank}#${idx} port must equal the served correction`);
    assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
  }
  // 0:86 declares both approvals.
  assert.equal(overrides['mf/_FILE_M_00'][86].approvedId, 'ROP1-B163 + ROP1-B332');
  // 0:36 composes with ROP1-B319 on L81.
  assert.equal(overrides['mf/_FILE_M_00'][36].approvedId, 'ROP1-B319 + ROP1-B332');
  assert.equal(overrides['mf/_FILE_M_105'][3].approvedId, 'ROP1-B293 + ROP1-B331');
});

