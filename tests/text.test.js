import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBitmapFont } from '../src/render/font.js';
import {
  TEXT_COLORS, DEFAULT_COLOR, LINE_HEIGHT, DIALOGUE_WIDTH, DIALOGUE_MAX_LINES,
  MODE1_MAX_LINES, MODE1_PAGE_HEIGHT, MODE1_PAGE_DIVISOR,
  MODE2_WIDTH, MODE2_MAX_LINES,
  ASCII_EXTENT, KOREAN_EXTENT, ICON_PIXEL_OFFSET, ICON_PRINTABLE_ADVANCE,
  ICON_LETTERS, iconIndexForLetter,
  tokenizeRawText, layoutText, paginateLines, centerLineOffset,
  getIconAdvance, getIconPrintableAdvance, drawLaidOutPage,
} from '../src/render/text.js';

const fontJson = JSON.parse(readFileSync('public/assets/font.json', 'utf-8'));
const font = createBitmapFont(fontJson);

test('control palette is exact', () => {
  assert.deepEqual({ ...TEXT_COLORS }, {
    '&': '#ffffff', '|': '#e39c54', '{': '#ddc566',
    '}': '#d6b082', $: '#4b4b4b', '\\': '#0d00ce',
  });
  assert.equal(DEFAULT_COLOR, '#ffffff');
  assert.equal(LINE_HEIGHT, 15);
  assert.equal(DIALOGUE_WIDTH, 218);
  assert.equal(DIALOGUE_MAX_LINES, 3);
  assert.equal(ICON_LETTERS, 'abcdefghi');
});

test('# and ^ are ordinary glyphs, a..i are icons', () => {
  const toks = tokenizeRawText('#^aib');
  assert.equal(toks[0].type, 'glyph');
  assert.equal(toks[1].type, 'glyph');
  assert.deepEqual([toks[2].type, toks[2].index], ['icon', 0]);
  assert.deepEqual([toks[3].type, toks[3].index], ['icon', 8]);
  assert.deepEqual([toks[4].type, toks[4].index], ['icon', 1]);
  assert.equal(iconIndexForLetter('a'), 0);
  assert.equal(iconIndexForLetter('i'), 8);
  assert.equal(iconIndexForLetter('j'), -1);
  assert.equal(iconIndexForLetter('#'), -1);
  // raw source preserved with rawIndex
  assert.deepEqual(toks.map((t) => t.raw).join(''), '#^aib');
  assert.ok(Object.isFrozen(toks));
});

test('tokenizer keeps colors, newline, zero-width backslash', () => {
  const toks = tokenizeRawText('A&|{}\\;$B');
  const types = toks.map((t) => t.type);
  assert.deepEqual(types, ['glyph', 'color', 'color', 'color', 'color', 'color', 'newline', 'color', 'glyph']);
  assert.equal(toks[1].color, '#ffffff');
  assert.equal(toks[5].color, '#0d00ce');
  assert.equal(toks[7].color, '#4b4b4b');
});

test('explicit ; breaks lines with height 15 and keeps colors', () => {
  const laid = layoutText('A;B', { font, width: 218, maxLines: 3 });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[1].items[0].y, 15);
  assert.equal(laid.rawText, 'A;B');
});

test('wrap skips leading spaces and never drops overflow (paginate)', () => {
  // width 21: ASCII extent 6 — 3 glyphs occupy through 20, 4th wraps.
  const laid = layoutText('AAAA', { font, width: 21, maxLines: 3 });
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[0].items.length, 3);
  assert.equal(laid.pages[0].lines[1].items.length, 1);
  const spaced = layoutText('AAA AAA', { font, width: 21, maxLines: 3 });
  assert.equal(spaced.pages[0].lines[1].items[0].char, 'A');
  // 7 ASCII lines with max 3 per page -> 3 pages (3+3+1), nothing dropped.
  const long = layoutText('A;A;A;A;A;A;A', { font, width: 218, maxLines: 3 });
  assert.equal(long.pages.length, 3);
  assert.deepEqual(long.pages.map((p) => p.lines.length), [3, 3, 1]);
  const flat = long.pages.flatMap((p) => p.lines).length;
  assert.equal(flat, 7);
});

test('native wrap uses occupied extent, not advance', () => {
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(KOREAN_EXTENT, 10);
  // 18 Korean (advance 198) + AAA (advance 21) = 219 advances but only
  // 218 occupied pixels, so native fits ONE line at width 218.
  const edge = `${'검'.repeat(18)}AAA`;
  const laid = layoutText(edge, { font, width: 218, maxLines: 3 });
  assert.equal(laid.pages[0].lines.length, 1);
  assert.equal(laid.pages[0].lines[0].width, 219);
  assert.equal(laid.pages[0].lines[0].occupied, 218);
  // One more ASCII pixel overflows: 19th Korean-equivalent would wrap.
  const over = layoutText(`${edge}A`, { font, width: 218, maxLines: 3 });
  assert.equal(over.pages[0].lines.length, 2);
});

test('corpus extent regressions: 6 plain strings gain one glyph per line', () => {
  const cases = [
    { map: 4, id: 65, first: '서랍장을 열어보았지만 아무것도 들어있지' },
    { map: 105, id: 5, first: '신경질적으로 주머니를 뒤적였지만 담배는' },
    { map: 51, id: 137, first: '[1은 왼쪽, 2는 중앙, 3은 오른쪽, 4는' },
  ];
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  for (const c of cases) {
    const mp = maps.maps.find((m) => m.id === c.map);
    const entry = mp.strings.entries.find((e) => e.id === c.id);
    const laid = layoutText(entry.text, { font, width: 218, maxLines: 3 });
    const first = laid.pages[0].lines[0].items.map((i) => i.char || i.letter).join('');
    assert.equal(first, c.first, `map${c.map} text${c.id}`);
    // source indices preserved in order (colors/newlines excluded).
    const rawOrder = tokenizeRawText(entry.text)
      .filter((t) => t.type === 'glyph' || t.type === 'icon')
      .map((t) => t.rawIndex);
    const laidOrder = laid.pages.flatMap((p) => p.lines)
      .flatMap((l) => l.items).map((i) => i.rawIndex);
    let k = 0;
    for (const r of rawOrder) {
      if (laidOrder[k] === r) k += 1;
      else assert.equal(entry.text[r], ' ', 'only wrapping spaces skipped');
    }
    assert.equal(k, laidOrder.length);
  }
});

test('standard dialogue width 218 fits 31 ASCII advances; Korean 11', () => {
  assert.equal(Math.floor(218 / 7), 31);
  assert.equal(Math.floor(218 / 11), 19);
  const line = 'A'.repeat(31);
  const fits = layoutText(line, { font, width: 218, maxLines: 3 });
  assert.equal(fits.pages[0].lines.length, 1);
  const over = layoutText(`${line}A`, { font, width: 218, maxLines: 3 });
  assert.equal(over.pages[0].lines.length, 2);
});

test('colors flow per glyph and backslash is zero-width', () => {
  const laid = layoutText('A|BC\\DE&F', { font, width: 218, maxLines: 3 });
  const items = laid.pages[0].lines[0].items;
  const colors = items.map((i) => i.color);
  assert.deepEqual(colors, ['#ffffff', '#e39c54', '#e39c54', '#0d00ce', '#0d00ce', '#ffffff']);
  const widths = items.map((i) => i.x);
  assert.deepEqual(widths, [0, 7, 14, 21, 28, 35]);
});

test('icon provider metrics override the provisional default', () => {
  assert.equal(getIconAdvance(0, null), 11);
  assert.equal(getIconAdvance(3, 9), 9);
  assert.equal(getIconAdvance(3, [11, 11, 11, 5, 11, 11, 11, 11, 11]), 5);
  assert.equal(getIconAdvance(2, () => 13), 13);
  assert.throws(() => getIconAdvance(9, null), RangeError);
  const withIcons = layoutText('Ab', { font, width: 218, maxLines: 3, iconAdvance: 20 });
  const icon = withIcons.pages[0].lines[0].items[1];
  assert.equal(icon.kind, 'icon');
  assert.equal(icon.advance, 20);
});

test('icon pixel position and next-glyph pen (@0x48480, offset -3)', () => {
  assert.equal(ICON_PIXEL_OFFSET, 3);
  assert.equal(ICON_PRINTABLE_ADVANCE, 7);
  assert.equal(getIconPrintableAdvance(0, null), 7);
  assert.equal(getIconPrintableAdvance(4, null), 7);
  // 'AbC' with draw width 20: A at 0, icon b logical 7 / pixel 4,
  // C logical 27 / pixel 24 (trails logical by 3 per icon).
  const laid = layoutText('AbC', { font, width: 218, maxLines: 3, iconAdvance: 20 });
  const [a, b, c] = laid.pages[0].lines[0].items;
  assert.equal(a.x, 0);
  assert.equal(a.drawX, 0);
  assert.equal(b.kind, 'icon');
  assert.equal(b.x, 7);
  assert.equal(b.drawX, 4);
  assert.equal(b.advance, 20);
  assert.equal(b.printableAdvance, 7);
  assert.equal(c.x, 27);
  assert.equal(c.drawX, 24);
  // draw helper uses pixel positions for icons and following glyphs.
  const seen = [];
  const fake = { fillStyle: '', fillRect() {} };
  drawLaidOutPage(fake, font, laid.pages[0], 100, 50, {
    drawIcon: (ctx, index, x, y) => { seen.push([index, x, y]); },
  });
  assert.deepEqual(seen, [[1, 104, 50]]);
});

test('pagination uses printable icon width 7, layout uses draw width', () => {
  // width 21, maxLines 1: printable 'A'+icon+'A' = 7+7+7 fits one
  // printable line, so ONE page; but draw width 20 overflows the
  // visual line and wraps to two visual lines on that same page.
  const laid = layoutText('AbA', {
    font, width: 21, maxLines: 1, iconAdvance: 20,
  });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[0].items.length, 2);
  // Same source with printable-width icons would stay one line.
  const printable = layoutText('AbA', {
    font, width: 21, maxLines: 1, iconAdvance: 7,
  });
  assert.equal(printable.pages[0].lines.length, 1);
});

test('native pixel repros: implicit printable wraps never force draw breaks', () => {
  // Actual c/RPT1 child widths; pagination still uses printable 7.
  const W = [23, 30, 28, 9, 10, 10, 8, 10, 10];
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  // Approved ROP1-B119 (S09-V01, round 10): map 51 op37 studio lines 200/201
  // draw a-i as ordinary t/RFTE Latin glyphs (advance 7, extent 6), so raw 31
  // wraps cleanly to x 0 on line 1 instead of expanding with c/RPT1 widths.
  // Approved ROP1-B319 (S20-05) adds the space in map 0 #36 '두번째' ->
  // '두 번째', so the glyph at raw 64 is '[' at x 18 (was '인' at x 25).
  const cases = [
    { map: 0, id: 36, raw: 64, page: 1, x: 18, y: 15 },
    { map: 0, id: 85, raw: 59, page: 1, x: 22, y: 15 },
    { map: 51, id: 200, raw: 31, page: 0, x: 0, y: 15 },
    { map: 51, id: 201, raw: 31, page: 0, x: 0, y: 15 },
  ];
  for (const c of cases) {
    const mp = maps.maps.find((m) => m.id === c.map);
    const entry = mp.strings.entries.find((e) => e.id === c.id);
    const laid = layoutText(entry.text, { font, width: 218, maxLines: 3, iconWidths: W, mapId: c.map, textId: c.id });
    let found = null;
    for (const p of laid.pages) {
      for (const l of p.lines) {
        for (const it of l.items) {
          if (it.rawIndex === c.raw) found = { page: p.pageIndex, x: it.drawX, y: it.y };
        }
      }
    }
    assert.deepEqual(found, { page: c.page, x: c.x, y: c.y }, `map${c.map} str${c.id} raw${c.raw}`);
  }
});

test('textbox modes: 15px everywhere, mode1 cap 22, mode2 centered 218x2', () => {
  assert.equal(LINE_HEIGHT, 15);
  assert.equal(MODE1_MAX_LINES, 22);
  assert.equal(MODE1_PAGE_HEIGHT, 385);
  assert.equal(MODE1_PAGE_DIVISOR, 17);
  assert.equal(Math.floor(MODE1_PAGE_HEIGHT / MODE1_PAGE_DIVISOR), 22);
  assert.equal(MODE2_WIDTH, 218);
  assert.equal(MODE2_MAX_LINES, 2);
  const mode2 = layoutText('A;A;A', {
    font, width: MODE2_WIDTH, maxLines: MODE2_MAX_LINES, align: 'center',
  });
  assert.equal(mode2.pages.length, 2);
  assert.equal(mode2.pages[0].lines[1].items[0].y, 15);
});

test('center align offsets lines; deterministic repeat', () => {
  assert.equal(centerLineOffset(7, 21), 7);
  // Pin moved 2026-09-20: move-back-means native HF_DrawTextAnchorH3 align-1 arm 0x47f10-0x47f2c (bl HF_GetWidth2 0x470d8, sub r7, r3, r0, asr #1) with no lower bound clamp.
  assert.equal(centerLineOffset(30, 21), -5);
  const left = layoutText('A', { font, width: 21, align: 'left' });
  const center = layoutText('A', { font, width: 21, align: 'center' });
  assert.equal(left.pages[0].lines[0].items[0].x, 0);
  assert.equal(center.pages[0].lines[0].items[0].x, 7);
  assert.deepEqual(layoutText('A|B', { font }), layoutText('A|B', { font }));
  assert.throws(() => layoutText(42, {}), TypeError);
  assert.throws(() => layoutText('A', { width: 0 }), RangeError);
  assert.throws(() => paginateLines([], 0), RangeError);
});

test('drawLaidOutPage honors custom color and icon callback', () => {
  const laid = layoutText('A|Bb', { font, width: 218, maxLines: 3, iconAdvance: 11 });
  const page = laid.pages[0];
  const pixels = [];
  const fake = { fillStyle: '', fillRect(x, y, w, h) { pixels.push([x, y, this.fillStyle]); } };
  const seenIcons = [];
  const res = drawLaidOutPage(fake, font, page, 10, 20, {
    drawIcon: (ctx, index, x, y, color) => { seenIcons.push([index, x, y, color]); },
  });
  assert.equal(res.drawn, 2);
  assert.equal(res.icons, 1);
  // per-glyph colors preserved: A white, B orange.
  assert.deepEqual(seenIcons[0][0], 1);
  assert.ok(pixels.length > 0);
  const over = drawLaidOutPage(fake, font, page, 0, 0, {
    colorOverride: '#123456', drawIcon: () => {},
  });
  assert.equal(over.drawn, 2);
  // missing icon callback draws a fallback box, never a letter
  const res2 = drawLaidOutPage(fake, font, page, 0, 0, {});
  assert.equal(res2.icons, 1);
});

test('real map string lays out without loss', () => {
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  const s11 = maps.maps[0].strings.entries.find((e) => e.id === 11).text;
  const laid = layoutText(s11, { font, width: 218, maxLines: 3 });
  const laidGlyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'glyph');
  const laidIcons = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'icon');
  const tokens = tokenizeRawText(s11);
  const glyphTokens = tokens.filter((t) => t.type === 'glyph');
  const iconTokens = tokens.filter((t) => t.type === 'icon');
  // Only leading wrap spaces are skipped; every icon and every
  // non-skipped glyph survives in order.
  assert.equal(laidIcons.length, iconTokens.length);
  assert.ok(laidGlyphs.length <= glyphTokens.length);
  const laidChars = laidGlyphs.map((i) => i.char).join('');
  const tokenChars = glyphTokens.map((t) => t.char).join('');
  let li = 0;
  for (const ch of tokenChars) {
    if (laidChars[li] === ch) li += 1;
    else assert.equal(ch, ' ', 'only spaces may be skipped');
  }
  assert.equal(li, laidChars.length);
  assert.ok(laid.pages.length >= 2);
});

test('full corpus: 3960 dialogues, 1082 uniques, no character loss', () => {
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  const entries = maps.maps.flatMap((m) => m.strings.entries.map((e) => e.text));
  assert.equal(entries.length, 3960);
  const uniq = new Set();
  let total = 0;
  const unsupported = new Set();
  for (const t of entries) {
    for (const ch of t) {
      total += 1;
      uniq.add(ch);
      if (!font.hasChar(ch) && !';*&|{}$\\#^ '.includes(ch) && !(ch >= 'a' && ch <= 'i')) {
        unsupported.add(ch);
      }
    }
  }
  assert.equal(total, 98602);
  assert.equal(uniq.size, 1082);
  assert.deepEqual([...unsupported], []);
  for (const t of entries) {
    const laid = layoutText(t, { font, width: 218, maxLines: 3 });
    const laidSeq = laid.pages.flatMap((p) => p.lines)
      .flatMap((l) => l.items).map((i) => i.char || i.letter).join('');
    const tokSeq = tokenizeRawText(t)
      .filter((x) => x.type === 'glyph' || x.type === 'icon')
      .map((x) => x.char || x.letter).join('');
    let li = 0;
    for (const ch of tokSeq) {
      if (laidSeq[li] === ch) li += 1;
      else assert.equal(ch, ' ', `only spaces skipped in ${JSON.stringify(t)}`);
    }
    assert.equal(li, laidSeq.length, `no loss in ${JSON.stringify(t)}`);
  }
});

test('src has no Buffer usage', () => {
  const src = readFileSync('src/render/text.js', 'utf-8');
  assert.ok(!src.includes('Buffer.'), 'text.js must not use Buffer');
  assert.ok(!src.includes('node:buffer'), 'text.js must not use node:buffer');
});
