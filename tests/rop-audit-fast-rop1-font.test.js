import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readFontContract, readFontRecords, nativeKoreanGlyph, glyphMask, compareFont, runFontAudit } from '../tools/rop-audit/rop1-font-fast-audit.mjs';
import * as font from '../src/render/font.js';

const root = resolve(import.meta.dirname, '..'), apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
const guest = readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32');
const records = readFontRecords(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
const data = JSON.parse(readFileSync(resolve(root, 'public/assets/font.json')));

test('font oracle independently pins actual APK records and reviewed native spans', () => {
  assert.equal(readFontContract(guest).reviewed.length, 4);
  assert.deepEqual(records.pins.map(p => [p.index, p.size]), [[461, 199], [462, 1045], [463, 7920], [464, 4700]]);
  const wrong = Buffer.from(guest); wrong[0] ^= 1;
  assert.throws(() => readFontContract(wrong));
});
test('all2350 Korean glyphs compose from original tables, all95 ASCII masks and advances match', () => {
  const r = compareFont(records, data, font);
  assert.deepEqual(r.summary, { korean_glyphs: 2350, ascii_glyphs: 95, mask_pixels_compared: 1056240,
    data_differences: 0, glyphs_with_pixel_differences: 0, pixel_differences: 0, advance_differences: 0 });
  assert.deepEqual(r.differences, []); assert.match(r.trace_sha256, /^[0-9a-f]{64}$/);
});
test('independent composition rejects missing bytes and index wraparound', () => {
  for (const i of [-1, 2350, 0.5, NaN]) assert.throws(() => nativeKoreanGlyph(records, i));
  assert.throws(() => nativeKoreanGlyph({ ...records, K: records.K.subarray(1) }, 0));
  assert.equal(nativeKoreanGlyph(records, 2349).length, 22);
});
test('glyph bit order covers both Korean bytes and ASCII baseline+2', () => {
  const k = Buffer.alloc(22); k[0] = 128; k[1] = 1;
  const mask = glyphMask(k, true); assert.equal(mask[2 * 24 + 3], 1); assert.equal(mask[2 * 24 + 18], 1);
  assert.equal(mask.reduce((a, b) => a + b), 2);
  const e = Buffer.alloc(11); e[0] = 128; const a = glyphMask(e, false);
  assert.equal(a[4 * 24 + 3], 1); assert.equal(a[2 * 24 + 3], 0);
  assert.throws(() => glyphMask(e, true));
});
test('a served glyph mutation cannot be hidden by using the served glyph as oracle', () => {
  const changed = structuredClone(data); changed.koreanBytes[0] ^= 128;
  const r = compareFont(records, changed, font);
  assert.equal(r.summary.data_differences, 1); assert.equal(r.summary.glyphs_with_pixel_differences, 1);
  assert.equal(r.summary.pixel_differences, 1); assert.equal(r.differences[0].index, 0);
});
test('a renderer-only baseline mutation is observed even with pristine source data', () => {
  const shifted = { createBitmapFont: json => {
    const f = font.createBitmapFont(json); return { drawGlyph: (c, ch, x, y, color) => f.drawGlyph(c, ch, x, y + 1, color) };
  } };
  const r = compareFont(records, data, shifted);
  assert.equal(r.summary.data_differences, 0); assert.ok(r.summary.glyphs_with_pixel_differences > 2400);
});
test('advance mismatches are separate from pixel and data changes', () => {
  const altered = { createBitmapFont: json => {
    const f = font.createBitmapFont(json); return { drawGlyph: (...args) => f.drawGlyph(...args) + 1 };
  } };
  const r = compareFont(records, data, altered);
  assert.equal(r.summary.advance_differences, 2445); assert.equal(r.summary.pixel_differences, 0);
});
test('unsealed run is incomplete and does not certify text layout or final screens', async () => {
  const r = await runFontAudit(root, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
  assert.ok(r.not_checked.some(s => s.includes('whole normal story')));
  assert.equal(r.summary.pixel_differences, 0);
  await assert.rejects(runFontAudit(root, { measureSource: false }), /fresh process/);
});
test('CLI rejects existing output and malformed options without overwriting', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-font-fast-audit.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--unknown', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /Refusing|Usage/);
  }
});
