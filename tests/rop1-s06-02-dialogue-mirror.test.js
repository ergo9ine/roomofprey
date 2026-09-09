// S06-02 (r36 S06 part b): the pack-1 #dialogue-live mirror carries the
// page's own characters. Native rule: EventMgr_drawText 0x370fc calls
// HF_DrawTextAnchorH3 0x47b1c, which draws the raw script bytes; icon
// codes draw c/RPT1 pictures at 0x48480 with no added characters, and a
// soft wrap adds no space. So in pack 1 an icon contributes no word, a
// soft wrap joins with no space, and only a literal ';' hard break
// becomes one space. Packs 2-6 keep the port word '［그림］' and the
// ' ' join. This test executes the ACTUAL production laidOutPageText
// and slicePageForReveal extracted from src/app.js over the REAL
// layoutText from src/render/text.js (never re-typed), on shipped
// map 0 text 36 (an icon page) and a soft-wrapped synthetic page.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createBitmapFont } from '../src/render/font.js';
import { dialogueLayout, exactIconAdvances } from '../src/render/scene.js';
import { layoutText } from '../src/render/text.js';
import { loadRoomModules } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { fnSource } from './helpers/host-input-source.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function productionMirror() {
  const src = [fnSource('laidOutPageText'), fnSource('slicePageForReveal')]
    .map((s) => s.replace(/^export\s+/, ''))
    .join('\n');
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  return ctx;
}

test('S06-02 pack-1 icon page 0:36 mirrors source with no icon word and no soft-wrap spaces; pack 2 keeps the port text', async () => {
  const mods = await loadRoomModules(ROOT);
  const raw036 = mods.mapsJson.maps.find((m) => m.id === 0).strings.entries[36].text;
  const laid = layoutText(raw036, { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const ctx = productionMirror();
  assert.ok(laid.pages.length >= 2, '0:36 paginates (icon lands on a later page)');
  // Page 1 carries the 'b' icon (c/RPT1[1]) and soft wraps.
  const page = laid.pages[1];
  const flat = page.lines.flatMap((l) => l.items);
  assert.ok(flat.some((it) => it.kind === 'icon'), '0:36 page 1 really has an icon');
  const pack1 = ctx.laidOutPageText(page, 1);
  const pack2 = ctx.laidOutPageText(page, 2);
  assert.ok(!pack1.includes('［그림］'), `pack1 has no icon word: ${pack1}`);
  assert.ok(pack2.includes('［그림］'), 'pack2 keeps the port icon word');
  // Soft wrap with no added space: line texts concatenated (all soft here
  // except the final hard break) equal pack1. In particular the wrap must
  // not split words: the pack1 line join equals the glyph concatenation.
  const lineTexts = page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  const softConcat = lineTexts.join('');
  // The last line ends with '.' + hard break is on the same line; every
  // inter-line break on this page except before the last line is soft, and
  // the last line is the page tail, so pack1 equals the soft concat when
  // no hard break falls inside the page. Handle the general hard case by
  // recomputing from the hardBreak flags independently of the production
  // join: this still pins that soft wraps add nothing.
  let expected = lineTexts[0];
  for (let i = 1; i < lineTexts.length; i += 1) {
    expected += (page.lines[i - 1].hardBreak === true ? ' ' : '') + lineTexts[i];
  }
  void softConcat;
  assert.equal(pack1, expected, 'pack1 soft wraps add no space; hard breaks are one space');
  assert.ok(pack2.length > pack1.length, 'pack2 drawn with icon words and extra spaces is longer');
  // Void unused vars for lint (softConcat intentional empty-line marker).
  assert.ok(typeof raw036 === 'string' && raw036.length > 0);
});

test('S06-02 pack-1 soft-wrapped synthetic page mirrors the source exactly; pack 2 splits it', () => {
  const ctx = productionMirror();
  // Korean-only raw with no ';', no color markers and no icon letters:
  // every wrap is soft, so the pack-1 mirror per page concatenates to the
  // source exactly. At the base the ' ' join inserts spaces at wraps.
  const raw = '가나다라마바사아자차카타파하';
  const laid = layoutText(raw, { width: 30, maxLines: 3, packId: 1, mode: 0 });
  assert.ok(laid.pages.length >= 2, 'synthetic raw wraps (non-vacuous soft wraps)');
  const joinedPack1 = laid.pages.map((p) => ctx.laidOutPageText(p, 1)).join('');
  const joinedPack2 = laid.pages.map((p, i) => (i === 0 ? ctx.laidOutPageText(p, 2) : ctx.laidOutPageText(p, 2))).join('');
  assert.equal(joinedPack1, raw, 'pack1 soft wraps add no spaces: pages mirror the source');
  assert.notEqual(joinedPack2, raw, 'pack2 inserts spaces at soft wraps');
  assert.ok(joinedPack2.includes(' '), 'pack2 soft join is a space');
});

test('S06-02 pack-1 hard breaks become one space; reveal slicing stays; pack 2 keeps soft spaces', () => {
  const ctx = productionMirror();
  // ';' hard break between two lines on one wide page: one space in both,
  // but icons differ. Use glyph-only raw so the hard rule is isolated.
  const laidHard = layoutText('AAA;BBB', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const hardPage = laidHard.pages[0];
  assert.equal(ctx.laidOutPageText(hardPage, 1), 'AAA BBB', 'pack1 hard break is one space');
  assert.equal(ctx.laidOutPageText(hardPage, 2), 'AAA BBB', 'pack2 hard break is also one space here');
  // Icon hard page: pack1 drops the icon word, pack2 keeps it.
  const laidIcon = layoutText('가나 b 다라', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const iconPage = laidIcon.pages[0];
  assert.ok(iconPage.lines.flatMap((l) => l.items).some((it) => it.kind === 'icon'), 'icon page really has an icon');
  assert.ok(!ctx.laidOutPageText(iconPage, 1).includes('［그림］'), 'pack1 icon contributes no word');
  assert.ok(!ctx.laidOutPageText(iconPage, 1).includes('b'), 'pack1 icon letter is not text');
  assert.ok(ctx.laidOutPageText(iconPage, 2).includes('［그림］'), 'pack2 icon word kept');
  // Reveal slicing: a partial prefix still mirrors only the revealed
  // glyphs, with no added soft space before the unrevealed tail.
  const laidSoft = layoutText('가나다라마바사아자차카타파하', { width: 30, maxLines: 3, packId: 1, mode: 0 });
  const softPage = laidSoft.pages[0];
  const sliced = ctx.slicePageForReveal(softPage, 3);
  assert.equal(ctx.laidOutPageText(sliced, 1), '가나다', 'reveal prefix mirrors source prefix');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(softPage, 3), 2), '가나 다 ', 'pack2 keeps the soft space in the same prefix');
});

test('S06-02 pack-1 keeps a source space at a soft wrap (map 0 text 10) and fullscreen text 36 literally', async () => {
  // Native rule: EventMgr_drawTextFrame 0x36dbc -> HF_DrawTextAnchorH3
  // 0x47b1c with a bounded raw range. The 0x20 branch at 0x47df8..0x47e00
  // consumes a literal source space at a line start without ink, the
  // width wrap at 0x47e14 -> 0x48318 inserts no character, and a-i draw
  // pictures at 0x484ac. The mirror keeps each revealed source space,
  // omits icons/controls, and maps each revealed ';' to one space.
  // Map 0 text 10 is opened by native function 7 opcode 35; its soft
  // wrap sits between source offsets 21 and 23, consuming the ASCII
  // space at offset 22. Map 0 text 36 is an icon fullscreen page
  // (mode 1) and must be laid out in its real fullscreen geometry.
  const readAsset = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'));
  const font = createBitmapFont(readAsset('font'));
  const maps = readAsset('maps').maps;
  const manifest = readAsset('manifest');
  const rpt = manifest.records.find((r) => r.name === 'c/RPT1');
  const iconAdvances = exactIconAdvances(rpt.imageIds.slice(0, 9)
    .map((id) => manifest.images.find((im) => im.id === id).width));
  const ctx = productionMirror();
  const layoutReal = (raw, mode, opts = {}) => {
    const { wrapWidth: width, maxLines, lineHeight } = dialogueLayout({ dialogue: { mode, profileId: 255 } }, false);
    return layoutText(raw, { font, width, maxLines, lineHeight, packId: 1, mode, iconAdvance: iconAdvances, ...opts });
  };
  const map0 = maps.find((m) => m.id === 0);
  const text10 = map0.strings.entries.find((e) => e.id === 10).text;
  const laid10 = layoutReal(text10, 0, { mapId: 0, textId: 10 });
  const page10 = laid10.pages[0];
  assert.ok(page10.lines.length >= 2, 'text 10 really soft-wraps');
  const left = page10.lines[0].items.at(-1);
  const right = page10.lines[1]?.items[0];
  assert.equal(laid10.sourceText.slice(left.rawIndex + 1, right.rawIndex), ' ', 'the shipped break consumes one source space');
  assert.equal(ctx.laidOutPageText(page10, 1), '어이, 생각해보니 우리 일행 중에 흥신소 아저씨가 있잖아? 그 사람에게 맡기자고.', 'pack1 keeps 흥신소 아저씨가 with its space');
  const text36 = map0.strings.entries.find((e) => e.id === 36).text;
  const laid36 = layoutReal(text36, 1, { mapId: 0, textId: 36 });
  assert.equal(laid36.pages.length, 1, 'fullscreen text 36 fits one page');
  assert.equal(
    ctx.laidOutPageText(laid36.pages[0], 1),
    '[SYSTEM : 인물 파일]  등장인물의 프로필이 등록 및 갱신된다. 단축아이콘으로 메뉴를 연 뒤 두 번째 [인물 파일] 항목으로 들어가서 확인할 수 있다. 단축아이콘  -위 내용은 키워드로 다시 확인할 수 있습니다.',
    'fullscreen text 36 literal mirror',
  );
});

test('S06-02 pack-1 partial reveal maps a hard break only when revealed', () => {
  // 'AAA;BBB' at reveal offset 1 must be 'A', not 'A ', and birth is ''.
  const ctx = productionMirror();
  const laid = layoutText('AAA;BBB', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const page = laid.pages[0];
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 0), 1), '');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 1), 1), 'A');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 2), 1), 'AA');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 3), 1), 'AAA');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 4), 1), 'AAA B');
  assert.equal(ctx.laidOutPageText(page, 1), 'AAA BBB');
});
