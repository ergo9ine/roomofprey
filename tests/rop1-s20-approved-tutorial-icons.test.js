/**
 * Approved ROP1-B163 (S20-V01): map 0 tutorial string 86 ([SYSTEM : 아이템 사용(2/2)])
 * embeds inline icon 'f' (c/RPT1[5], character-file icon) for the cursor-mode
 * toggle; the port lays that inline icon out as 'd' (c/RPT1[3], cursor-toggle
 * icon) instead, matching the HUD shortcut and keyword 6.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47e20..0x47e2c (`sub r2, r3, #0x61; and r1, r2, #0xff;
 *   cmp r1, #8; bls 0x48480`) sends 'a'..'i' (0x61..0x69) to 0x48480, which
 *   draws c/RPT1 child (char - 0x61) at pixelPen - 3 (0x4848c) with anchor 9
 *   (0x4849c) through Gbm_DrawGbmImg (0x484ac).
 * - data.vfs.mp3 record mf/_FILE_M_00 string 86 keeps the CP949 text
 *   '단축 아이콘 f: 아이템 사용 상태의 커서-조사 커서의 전환.;...', so the APK
 *   draws child 5 (10x11 notebook) instead of child 3 (9x11 circular arrow).
 * - i/RDI6_touch keyword 6 (public/assets/catalogs.json group 6 row 6) uses
 *   '단축아이콘 d' for the same shortcut.
 *
 * Approved ROP1-B164 (S20-V02): map 106 tutorial string 36 ([SYSTEM : 선택지])
 * embeds inline icon 'i' (c/RPT1[8], 10x10 sub-menu cancel arrow) where the
 * choice screen's bottom-right MENU soft key is 'b' (c/RPT1[1], 30x9;
 * GameFrame_drawGameRBack 0x3cbb4 child 2, called from EventMgr_drawTextFrame
 * 0x36f2c while a choice popup is open). The port lays that icon out as 'b'.
 * Approved ROP1-B296 (S19-V02): the same string writes 'b 이나' (space +
 * consonant postposition) where keyword 49 writes 'b나'; the port serves
 * 'b나' with the combined entry (approvedId 'ROP1-B164 + ROP1-B296').
 * - data.vfs.mp3 record mf/_FILE_M_106 string 36 keeps '단축아이콘 i 이나';
 * - i/RDI6_touch keyword 49 (catalogs group 6 row 49) uses 'b나'.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { GameSession } from '../src/game/vm.js';
import { createBitmapFont } from '../src/render/font.js';
import * as textModule from '../src/render/text.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { indexNamedResources } from '../src/resources/vfs.js';
import { fnSource } from './helpers/host-input-source.js';

const { approvedTutorialIconText, drawLaidOutPage, layoutText } = textModule;

const ROOT = path.resolve(import.meta.dirname, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = readAssetJson('catalogs');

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
const MAP0_TEXT_86 = mapText(0, 86);
// Approved ROP1-B163 (S20-V01): tutorial-only result keeps the shipped spacing.
const CORRECTED_MAP0_TEXT_86 = MAP0_TEXT_86.replace('단축 아이콘 f:', '단축 아이콘 d:');
// Approved ROP1-B332 (S19-V02): servedDialogueText then applies the opening
// spacing correction, serving the solid name '단축아이콘 e' for the second
// pair while '단축 아이콘 d' stays spaced as shipped (solidifying 'd:'
// wraps '-조사' (hyphen at line start) at width 218). The layout (which
// serves through tutorial+opening) lays out this string.
const SERVED_MAP0_TEXT_86 = '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.';
const MAP106_TEXT_36 = mapText(106, 36);
// Approved ROP1-B296 (S19-V02): the combined ROP1-B164 + ROP1-B296 entry
// serves '단축아이콘 b나' (icon letter + particle, no space, vowel-stem 나).
const CORRECTED_MAP106_TEXT_36 = MAP106_TEXT_36.replace('단축아이콘 i 이나', '단축아이콘 b나');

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

function iconsOf(laid) {
  return laid.pages.flatMap((p) => p.lines)
    .flatMap((l) => l.items).filter((it) => it.kind === 'icon');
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

/** Execute the real host dialogue owners (src/app.js) against a live session. */
function createDialogueHost(session) {
  const ctx = vm.createContext({
    session,
    bitmapFont: font,
    iconAdvances,
    layoutText,
    dialogueLayout,
    textRevealMode: 'basic',
    pagesCache: { key: null, pages: [] },
    pageIndex: 0,
    revealShown: 0,
    gameFrame: 0,
    choiceOwner: null,
    portraits: { reset() {} },
  });
  const names = [
    'advanceRevealOnce',
    'flatPageItems',
    'slicePageForReveal',
    'pagesForDialogue',
    'tickDialogueReveal',
  ];
  vm.runInContext(names.map((name) => fnSource(name)).join('\n'), ctx);

  return {
    renderCurrentFrame() {
      const snap = session.snapshot();
      const layout = dialogueLayout(snap, snap.effectSprite !== null);
      assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
      const pages = ctx.pagesForDialogue(snap, layout);
      const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
      const sliced = ctx.slicePageForReveal(page, ctx.revealShown, layout);
      const iconDraws = [];
      drawLaidOutPage({ fillStyle: '', fillRect() {} }, font, sliced,
        layout.origin.x, layout.origin.y, {
          drawIcon: (c, index, x, y) => iconDraws.push({
            index, x, y, width: rpt1Icons[index].width, height: rpt1Icons[index].height,
          }),
        });
      return { layout, pages, page, sliced, iconDraws };
    },
    stepTypewriter() {
      return ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    },
    ctx,
  };
}

test('APK pins HF_DrawTextAnchorH3 a-i -> c/RPT1 0..8 and the shipped map 0 string 86 letter f', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // HF_DrawTextAnchorH3 0x47e20..0x47e2c: 'a'..'i' -> 0x48480 icon branch.
  assert.equal(elf.readUInt32LE(0x47e20), 0xe2432061, 'sub r2, r3, #0x61');
  assert.equal(elf.readUInt32LE(0x47e24), 0xe20210ff, 'and r1, r2, #0xff');
  assert.equal(elf.readUInt32LE(0x47e28), 0xe3510008, 'cmp r1, #8');
  assert.equal(elf.readUInt32LE(0x47e2c), 0x9a000193, 'bls 0x48480');
  // 0x48480..0x484ac: child index = char - 0x61, draw at pixelPen - 3, anchor 9.
  assert.equal(elf.readUInt32LE(0x48488), 0xe1a05002, 'mov r5, r2 (child index)');
  assert.equal(elf.readUInt32LE(0x4848c), 0xe2467003, 'sub r7, r6, #3');
  assert.equal(elf.readUInt32LE(0x4849c), 0xe3a0c009, 'mov ip, #9');
  const blDraw = elf.readUInt32LE(0x484ac);
  assert.equal(blDraw >>> 24, 0xeb);
  assert.equal(0x484ac + 8 + ((blDraw << 8) >> 8) * 4, 0x3f094, 'bl Gbm_DrawGbmImg');

  // c/RPT1 children: 1 = 30x9 MENU, 3 = 9x11 cursor toggle, 5 = 10x11 file icon.
  assert.deepEqual(rpt1Icons.slice(0, 9).map((img) => [img.index, img.width, img.height]), [
    [0, 23, 9], [1, 30, 9], [2, 28, 9], [3, 9, 11], [4, 10, 12],
    [5, 10, 11], [6, 8, 11], [7, 10, 11], [8, 10, 10],
  ]);

  // The VFS record keeps the APK's raw CP949 string with the inline icon letter 'f'.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('mf/_FILE_M_00').payload);
  assert.ok(decoded.includes(MAP0_TEXT_86), 'mf/_FILE_M_00 must ship map 0 string 86 verbatim');
  assert.ok(MAP0_TEXT_86.includes('단축 아이콘 f:'), 'APK string embeds icon f');
  assert.ok(!MAP0_TEXT_86.includes('단축 아이콘 d:'), 'APK string does not embed icon d');

  // Companion i/RDI6_touch keyword 6 names the cursor-toggle shortcut 'd'.
  const keyword6 = catalogs.groups['6'].rows[6].dsc;
  assert.ok(keyword6.includes('단축아이콘 d.'), 'keyword 6 uses d for the cursor toggle');
});

test('ROP1-B163 correction is scoped to Pack 1 map 0 text 86 exactly', () => {
  const sameIds = { packId: 1, mapId: 0, textId: 86 };
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, sameIds), CORRECTED_MAP0_TEXT_86);
  // Omitted dialogue identity still matches by exact shipped text.
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86), CORRECTED_MAP0_TEXT_86);
  // Packs 2-6 and every other map/text id keep the APK letter 'f'.
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 2, mapId: 0, textId: 86 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 1, textId: 86 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 0, textId: 85 }), MAP0_TEXT_86);
  assert.equal(approvedTutorialIconText(MAP0_TEXT_86, { packId: 1, mapId: 106, textId: 36 }), MAP0_TEXT_86);
  // A different string under the same ids is never rewritten.
  assert.equal(approvedTutorialIconText('단축 아이콘 f: 다른 문장', sameIds), '단축 아이콘 f: 다른 문장');
  // The same letters elsewhere on map 0 stay icons: string 36 keeps its file icon 'f'.
  const map0String36 = mapText(0, 36);
  assert.equal(approvedTutorialIconText(map0String36, { packId: 1, mapId: 0, textId: 36 }), map0String36);
  assert.deepEqual(iconsOf(layoutText(map0String36, {
    font, width: 218, maxLines: 22, iconWidths: rpt1Icons.map((img) => img.width),
    mapId: 0, textId: 36, mode: 1,
  })).map((it) => [it.iconIndex, it.letter]), [[1, 'b'], [5, 'f']]);
});

test('ROP1-B163 layout emits c/RPT1[3] d for the first icon and keeps e', () => {
  const laid = layoutText(MAP0_TEXT_86, {
    font,
    width: 218,
    maxLines: 22,
    mode: 1,
    mapId: 0,
    textId: 86,
    iconWidths: rpt1Icons.map((img) => img.width),
  });
  assert.equal(laid.rawText, MAP0_TEXT_86, 'layout keeps the raw source text');
  const icons = iconsOf(laid);
  // Approved ROP1-B332: the served text keeps '단축 아이콘 d' spaced and
  // solidifies '단축아이콘 e', so the 'd' icon stays at rawIndex 33 and the
  // 'e' icon shifts left by one space (68->67). The shipped rawIndexes
  // are pinned below.
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter, it.rawIndex]), [
    [3, 'd', 33],
    [4, 'e', 67],
  ]);
  assert.deepEqual(icons.map((it) => it.advance), [9, 10]);
  // Only the icon letter and the two spaces changed: every laid item still
  // matches the served string at its own rawIndex (which indexes the served
  // text, not the shipped text).
  for (const it of laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)) {
    assert.equal(it.kind === 'glyph' ? it.char : it.letter, SERVED_MAP0_TEXT_86[it.rawIndex]);
  }
  const rawIndexes = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .map((it) => it.rawIndex);
  assert.ok(rawIndexes.every((r, i) => i === 0 || r > rawIndexes[i - 1]));
  // The shipped source still has 'f' at rawIndex 33; only the laid-out token is 'd'.
  assert.equal(MAP0_TEXT_86[33], 'f');
});

test('ROP1-B163 production path: map 0 승아 tutorial renders c/RPT1[3] via pagesForDialogue', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(0);
  drainSession(session);
  assert.equal(session.inspect(2), true, 'door event 2 must fire');
  drainSession(session);
  assert.equal(session.inspect(13), true, 'sprite 0 승아 event 13 must fire');
  const snap = drainUntilDialogue(session, (s) => s.dialogue?.textId === 86);
  assert.ok(snap, 'map 0 func[26] must open textId 86');
  assert.equal(snap.mapId, 0);
  assert.equal(snap.dialogue.mode, 1);
  assert.equal(snap.dialogue.rawText, MAP0_TEXT_86);

  const host = createDialogueHost(session);
  host.renderCurrentFrame(); // birth frame primes pagesCache via the real host owner
  let steps = 0;
  while (host.stepTypewriter()) {
    steps += 1;
    assert.ok(steps < 500, 'typewriter loop must terminate');
  }
  const full = host.renderCurrentFrame();
  assert.deepEqual(full.iconDraws.map((d) => [d.index, d.width, d.height]), [
    [3, 9, 11],
    [4, 10, 12],
  ]);
  assert.equal(session.snapshot().dialogue.textId, 86);
});
test('APK pins the shipped map 106 string 36 letter i, the choice MENU soft key b and keyword 49', (t) => {
  const apkPath = path.join(ROOT, 'roomofprey1_64bit_v6.apk');
  if (!fs.existsSync(apkPath)) {
    t.skip('roomofprey1_64bit_v6.apk absent');
    return;
  }
  const apkBytes = fs.readFileSync(apkPath);
  const elf = readZipEntry(apkBytes, 'assets/guest/libroomofprey1.arm32');
  // EventMgr_drawTextFrame 0x36f14 (isSelectPopup) -> 0x36f2c bl GameFrame_drawGameRBack 0x3cac4.
  assert.equal(elf.readUInt32LE(0x36f14), 0xebfff986, 'bl EventMgr_isSelectPopup');
  assert.equal(0x36f14 + 8 + ((elf.readUInt32LE(0x36f14) << 8) >> 8) * 4, 0x35534);
  assert.equal(elf.readUInt32LE(0x36f2c), 0xeb0016e4, 'bl GameFrame_drawGameRBack');
  assert.equal(0x36f2c + 8 + ((elf.readUInt32LE(0x36f2c) << 8) >> 8) * 4, 0x3cac4);
  // GameFrame_drawGameRBack 0x3cbb4: p/_IMG_G_UI child 2 (MENU soft key) through 0x5264c.
  assert.equal(elf.readUInt32LE(0x3cbb4), 0xe3a03002, 'mov r3, #2');
  const blDraw = elf.readUInt32LE(0x3cbbc);
  assert.equal(blDraw >>> 24, 0xeb);
  assert.equal(0x3cbbc + 8 + ((blDraw << 8) >> 8) * 4, 0x5264c);
  // c/RPT1[1] is the 30x9 MENU icon; c/RPT1[8] is the 10x10 cancel arrow.
  assert.deepEqual([rpt1Icons[1].width, rpt1Icons[1].height], [30, 9]);
  assert.deepEqual([rpt1Icons[8].width, rpt1Icons[8].height], [10, 10]);

  // The VFS record keeps the APK's raw CP949 string with the inline icon letter 'i'.
  const vfs = indexNamedResources(readZipEntry(apkBytes, 'assets/data.vfs.mp3'));
  const decoded = new TextDecoder('euc-kr').decode(vfs.byName.get('mf/_FILE_M_106').payload);
  assert.ok(decoded.includes(MAP106_TEXT_36), 'mf/_FILE_M_106 must ship map 106 string 36 verbatim');
  assert.ok(MAP106_TEXT_36.includes('단축아이콘 i 이나'));
  assert.ok(!MAP106_TEXT_36.includes('단축아이콘 b '));

  // Companion i/RDI6_touch keyword 49 names the choice-wait menu shortcut 'b'.
  const keyword49 = catalogs.groups['6'].rows[49].dsc;
  assert.ok(keyword49.includes('선택 대기 중에는 b나'));
});

test('ROP1-B164 + ROP1-B296 correction is scoped to Pack 1 map 106 text 36 exactly', () => {
  const sameIds = { packId: 1, mapId: 106, textId: 36 };
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, sameIds), CORRECTED_MAP106_TEXT_36);
  // Omitted dialogue identity still matches by exact shipped text.
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36), CORRECTED_MAP106_TEXT_36);
  // Packs 2-6 and every other map/text id keep the APK letter 'i'.
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 2, mapId: 106, textId: 36 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 106, textId: 35 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 0, textId: 86 }), MAP106_TEXT_36);
  assert.equal(approvedTutorialIconText(MAP106_TEXT_36, { packId: 1, mapId: 106, textId: 37 }), MAP106_TEXT_36);
  // A different string under the same ids is never rewritten.
  assert.equal(approvedTutorialIconText('단축아이콘 i 다른 문장', sameIds), '단축아이콘 i 다른 문장');
  // The map-106 MENU help page (text 35) is untouched.
  assert.equal(approvedTutorialIconText(mapText(106, 35), { packId: 1, mapId: 106, textId: 35 }),
    mapText(106, 35));
});

test('ROP1-B164 + ROP1-B296 layout emits c/RPT1[1] b first and keeps the later f,g icons', () => {
  const laid = layoutText(MAP106_TEXT_36, {
    font,
    width: 218,
    maxLines: 22,
    mode: 1,
    mapId: 106,
    textId: 36,
    iconWidths: rpt1Icons.map((img) => img.width),
  });
  assert.equal(laid.rawText, MAP106_TEXT_36, 'layout keeps the raw source text');
  const icons = iconsOf(laid);
  // ROP1-B296 drops 2 chars (' 이') after the icon, so the later icons shift
  // by -2 in corrected-string rawIndex space (rawIndex indexes the corrected
  // text: raw 65 -> 63, raw 67 -> 65).
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter, it.rawIndex]), [
    [1, 'b', 60],
    [5, 'f', 63],
    [6, 'g', 65],
  ]);
  assert.deepEqual(icons.map((it) => it.advance), [30, 10, 8]);
  // Only the first inline icon letter + the postposition changed: every laid
  // item still matches the corrected string at its own rawIndex.
  for (const it of laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)) {
    assert.equal(it.kind === 'glyph' ? it.char : it.letter, CORRECTED_MAP106_TEXT_36[it.rawIndex]);
  }
  assert.equal(MAP106_TEXT_36[60], 'i');
});

test('ROP1-B164 production path: map 106 choice tutorial renders c/RPT1[1] via pagesForDialogue', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  const snap = drainUntilDialogue(session, (s) => s.dialogue?.textId === 36);
  assert.ok(snap, 'second-cycle map 106 func[0] must open textId 36');
  assert.equal(snap.mapId, 106);
  assert.equal(snap.dialogue.mode, 1);
  assert.equal(snap.dialogue.rawText, MAP106_TEXT_36);

  const host = createDialogueHost(session);
  host.renderCurrentFrame(); // birth frame primes pagesCache via the real host owner
  let steps = 0;
  const prodTrace = [];
  while (host.stepTypewriter()) {
    steps += 1;
    prodTrace.push({ shown: host.ctx.revealShown, offset: host.ctx.pagesCache.nativeRawOffset });
    assert.ok(steps < 500, 'typewriter loop must terminate');
  }
  // S19-V02: the corrected string is 2 chars shorter (' 이' dropped after the
  // icon), so the typewriter must walk the served text: the per-tick reveal
  // must equal the native rule applied to the corrected string served as
  // shipped text (char-mode intermediate ticks add exactly one glyph).
  assert.equal(steps, 87, 'map 106:36 char-mode reveal takes 87 ticks on the served text');
  const patched = JSON.parse(JSON.stringify(mapsJson));
  patched.maps.find((m) => m.id === 106).strings.entries.find((e) => e.id === 36).text = CORRECTED_MAP106_TEXT_36;
  const expSession = new GameSession({ mapsJson: patched, spritesJson, imageDimensions, clearCount: 1 });
  expSession.loadMap(106);
  const expSnap = drainUntilDialogue(expSession, (s) => s.dialogue?.textId === 36);
  assert.ok(expSnap, 'expected session must open textId 36');
  const expHost = createDialogueHost(expSession);
  expHost.renderCurrentFrame();
  const expTrace = [];
  while (expHost.stepTypewriter()) {
    expTrace.push({ shown: expHost.ctx.revealShown, offset: expHost.ctx.pagesCache.nativeRawOffset });
    assert.ok(expTrace.length <= steps, 'expected reveal must not take more ticks than production');
  }
  assert.deepEqual(prodTrace, expTrace, 'per-tick char-mode reveal must match the served-text rule');
  const full = host.renderCurrentFrame();
  assert.deepEqual(full.iconDraws.map((d) => [d.index, d.width, d.height]), [
    [1, 30, 9],
    [5, 10, 11],
    [6, 8, 11],
  ]);
  assert.equal(session.snapshot().dialogue.textId, 36);
});
