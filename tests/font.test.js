import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  RFTC_LENGTH, RFTE_LENGTH, RFTK_LENGTH, RFTT_LENGTH, KS_COUNT,
  KOREAN_ADVANCE, ASCII_ADVANCE, ROW_UNION,
  KOREAN_EXTENT, ASCII_EXTENT, ICON_PIXEL_OFFSET, ICON_PRINTABLE_ADVANCE,
  extentForChar,
  ksIndexForPair, composeKoreanGlyphBytes, rowUnionOfAll,
  createBitmapFont, isFontData,
} from '../src/render/font.js';

const C = new Uint8Array(readFileSync('.analysis/records/0461-19f61957.bin'));
const E = new Uint8Array(readFileSync('.analysis/records/0462-19f61959.bin'));
const K = new Uint8Array(readFileSync('.analysis/records/0463-19f6195f.bin'));
const T = new Uint8Array(readFileSync('.analysis/records/0464-19f61968.bin'));
const fontJson = JSON.parse(readFileSync('public/assets/font.json', 'utf-8'));

test('raw lengths are exact', () => {
  assert.equal(C.length, RFTC_LENGTH);
  assert.equal(E.length, RFTE_LENGTH);
  assert.equal(K.length, RFTK_LENGTH);
  assert.equal(T.length, RFTT_LENGTH);
  assert.equal(RFTC_LENGTH, 199);
  assert.equal(RFTE_LENGTH, 1045);
  assert.equal(RFTK_LENGTH, 7920);
  assert.equal(RFTT_LENGTH, 4700);
});

test('font.json provenance matches raw sources', () => {
  assert.equal(fontJson.schemaVersion, 1);
  assert.equal(fontJson.source.rftc.sha256, hashHex(C));
  assert.equal(fontJson.source.rfte.sha256, hashHex(E));
  assert.equal(fontJson.source.rftk.sha256, hashHex(K));
  assert.equal(fontJson.source.rftt.sha256, hashHex(T));
  assert.equal(fontJson.source.rftc.size, 199);
  assert.equal(fontJson.source.rfte.size, 1045);
  assert.equal(fontJson.source.rftk.size, 7920);
  assert.equal(fontJson.source.rftt.size, 4700);
  assert.ok(isFontData(fontJson));
});

function hashHex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

test('provenance hashes are the proven values', () => {
  assert.equal(hashHex(C), '004bca4b276b37668f80e96884dc4ec988e55e84ed461392c35ec402796358b7');
  assert.equal(hashHex(E), '07a3ef04312c077f6467fcd8fbc96c3abcf611988053a3df64d012af4ac0ca95');
  assert.equal(hashHex(K), '84558af7788471a48bcbd1594ac08d7c0196b1d8a15665eeb94043e05c51c2d2');
  assert.equal(hashHex(T), 'a6ec38dffa5a50f5bdb0a58940783194d596f59a4561e7663c1bc5f1d4491246');
});

test('KS index bounds cover all 2350 pairs', () => {
  assert.equal(ksIndexForPair(0xb0, 0xa1), 0);
  assert.equal(ksIndexForPair(0xc8, 0xfe), 2349);
  assert.equal(ksIndexForPair(0xb1, 0xa8), 101);
  assert.throws(() => ksIndexForPair(0xaf, 0xa1), RangeError);
  assert.throws(() => ksIndexForPair(0xb0, 0xa0), RangeError);
  assert.throws(() => ksIndexForPair(0xc9, 0xfe), RangeError);
  let count = 0;
  for (let lead = 0xb0; lead <= 0xc8; lead++) {
    for (let trail = 0xa1; trail <= 0xfe; trail++) {
      const idx = ksIndexForPair(lead, trail);
      assert.ok(idx >= 0 && idx < KS_COUNT);
      count += 1;
    }
  }
  assert.equal(count, 2350);
});

test('all 2350 pairs decode via euc-kr and preserve native T', () => {
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  for (let lead = 0xb0; lead <= 0xc8; lead++) {
    for (let trail = 0xa1; trail <= 0xfe; trail++) {
      const idx = ksIndexForPair(lead, trail);
      const key = decoder.decode(Uint8Array.of(lead, trail));
      assert.equal(key, fontJson.unicodeKeys[idx]);
      const j = (T[2 * idx] << 8) | T[2 * idx + 1];
      const flat = fontJson.koreanBytes.slice(idx * 22, idx * 22 + 22);
      const recomposed = composeKoreanGlyphBytes(C, K, T, idx);
      assert.deepEqual(flat, [...recomposed]);
      assert.ok(j >= 0 && j <= 0xffff);
    }
  }
});

test('three APK anomalies preserved, not recomputed', () => {
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const cases = [
    { idx: 101, lead: 0xb1, trail: 0xa8, char: '괩', point: 'U+AD29', johab: 0x89f1 },
    { idx: 426, lead: 0xb4, trail: 0xd3, char: '닒', point: 'U+B2D2', johab: 0x93af },
    { idx: 1298, lead: 0xbd, trail: 0xed, char: '쏀', point: 'U+C3C0', johab: 0xb157 },
  ];
  for (const c of cases) {
    assert.equal(ksIndexForPair(c.lead, c.trail), c.idx);
    const key = decoder.decode(Uint8Array.of(c.lead, c.trail));
    assert.equal(key, c.char);
    assert.equal(`U+${key.codePointAt(0).toString(16).toUpperCase()}`, c.point);
    assert.equal((T[2 * c.idx] << 8) | T[2 * c.idx + 1], c.johab);
    assert.equal(fontJson.unicodeKeys[c.idx], c.char);
  }
  // idx101 standard Johab would be 0x89f3; APK has 0x89f1.
  assert.notEqual((T[2 * 101] << 8) | T[2 * 101 + 1], 0x89f3);
});

test('independent golden rows from read-only audit (composition unchanged)', () => {
  const hexOf = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const font = createBitmapFont(fontJson);
  const goldens = {
    '검': '7c40044005c00840704000403fc0204020403fc00000',
    '은': '1f0020801f0000007fc000000000200020003f800000',
    '방': '448044807cc044807c8000801f00208020801f000000',
    '?': '7008083020002000000000',
    'A': '20505088f8888800000000',
    '괩': '7d40054005c0054015407f403fc0204020403fc00000',
    '닒': '40404040404040407f4000403fc005003d0022803c40',
    '쏀': '1540154017402b40514001401f80204020401f800000',
  };
  for (const [ch, hex] of Object.entries(goldens)) {
    const g = font.glyphForChar(ch);
    if (g.kind === 'korean') assert.equal(hexOf(g.bytes), hex, `golden ${ch}`);
    else assert.equal(hexOf(g.rowBytes), hex, `golden ${ch}`);
  }
});

test('occupied extents and icon geometry (wrap/draw only, no composition change)', () => {
  assert.equal(KOREAN_EXTENT, 10);
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(ICON_PIXEL_OFFSET, 3);
  assert.equal(ICON_PRINTABLE_ADVANCE, 7);
  assert.equal(extentForChar('A'), 6);
  assert.equal(extentForChar('가'), 10);
  assert.equal(extentForChar(' '), 6);
  const font = createBitmapFont(fontJson);
  assert.equal(font.extentForChar('A'), 6);
  assert.equal(font.extentForChar('검'), 10);
});

test('composition offsets stay in bounds and row union is 0xffc0', () => {
  const flat = Uint8Array.from(fontJson.koreanBytes);
  assert.equal(rowUnionOfAll(flat), ROW_UNION);
  assert.equal(ROW_UNION, 0xffc0);
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = composeKoreanGlyphBytes(C, K, T, idx);
    assert.equal(g.length, 22);
  }
  assert.throws(() => composeKoreanGlyphBytes(C, K, T, -1), RangeError);
  assert.throws(() => composeKoreanGlyphBytes(C, K, T, 2350), RangeError);
});

test('BitmapFont lookup, advances, immutability, no Buffer', () => {
  const font = createBitmapFont(fontJson);
  assert.ok(Object.isFrozen(font));
  const ga = font.glyphForChar('가');
  assert.equal(ga.kind, 'korean');
  assert.equal(ga.advance, KOREAN_ADVANCE);
  assert.equal(ga.advance, 11);
  const a = font.glyphForChar('A');
  assert.equal(a.kind, 'ascii');
  assert.equal(a.advance, ASCII_ADVANCE);
  assert.equal(a.rowBytes.length, 11);
  // ASCII E row for 'A' matches raw record bytes.
  const rawA = [...E.slice((65 - 32) * 11, (65 - 32) * 11 + 11)];
  assert.deepEqual([...a.rowBytes], rawA);
  assert.equal(font.advanceForChar(' '), 7);
  const missing = font.glyphForChar('€');
  assert.equal(missing.kind, 'missing');
  const diag = font.missingGlyph('€');
  assert.match(diag.message, /missing glyph/);
  assert.equal(diag.codePoint, 'U+20AC');
  assert.throws(() => font.missingGlyph('A'), RangeError);
  // drawing uses Canvas2D fillRect with custom color + center support
  const calls = [];
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { calls.push([x, y, w, h, this.fillStyle]); } };
  const adv = font.drawGlyph(ctx, 'A', 3, 5, '#e39c54');
  assert.equal(adv, 7);
  assert.ok(calls.length > 0 && calls.every((c) => c[4] === '#e39c54'));
  const centered = font.drawLine(ctx, 'A', 0, 0, { color: '#fff', align: 'center', boxWidth: 21 });
  assert.equal(centered.width, 7);
  assert.throws(() => font.drawLine(ctx, 'A', 0, 0, { align: 'center' }), TypeError);
  const src = readFileSync('src/render/font.js', 'utf-8');
  assert.ok(!src.includes('Buffer.'), 'src must not use Buffer');
  assert.ok(!src.includes('node:buffer'), 'src must not use node:buffer');
});
