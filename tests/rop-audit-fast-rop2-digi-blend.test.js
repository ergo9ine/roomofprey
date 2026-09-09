import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { readReviewedRop2Native } from '../tools/rop-audit/rop2-minigame-fast-audit.mjs';
import { nativeBlendEntry, readPrimitiveContract } from '../tools/rop-audit/rop2-primitive-fast-audit.mjs';
import { crc32, decodePinnedArt, decodeReviewedPacked565, DIGI_ART_PINS, guardedCanvas, nativePressRect, runDigiBlendAudit, screen565, validateServedPng, wordToRgba } from '../tools/rop-audit/rop2-digi-blend-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const paths = DIGI_ART_PINS.map((p) => resolve(ROOT, '.analysis/rop2/analysis/records', p.file));
const fixture = { skip: ![ELF, ...paths].every(existsSync) && 'reviewed native/art fixtures unavailable' };
const native = () => readReviewedRop2Native(readFileSync(ELF));
const table = () => { const c = readPrimitiveContract(native()); return Uint8Array.from({ length: 1024 }, (_, i) => nativeBlendEntry(c, 4, i >>> 5, i & 31)); };
function packed({ kind = 4, palette = [0xf81f, 0x3144], width = 2, height = 1, data = [0x01] } = {}) {
  const b = Buffer.alloc(6 + palette.length * 2 + data.length); b[0] = kind; b[1] = palette.length;
  b.writeUInt16LE(width, 2); b.writeUInt16LE(height, 4); palette.forEach((w, i) => b.writeUInt16LE(w, 6 + 2 * i)); b.set(data, 6 + palette.length * 2); return b;
}
function chunk(type, payload) {
  const b = Buffer.alloc(12 + payload.length); b.writeUInt32BE(payload.length); b.write(type, 4, 'ascii'); b.set(payload, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + payload.length)), 8 + payload.length); return b;
}
function png(filter = 0) {
  const head = Buffer.alloc(13); head.writeUInt32BE(1); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([filter, 49, 40, 33, 255]))), chunk('IEND', Buffer.alloc(0))]);
}

test('Packed decoder zeros first magenta and every black, not later magenta entries', () => {
  const p = decodeReviewedPacked565(packed({ palette: [0xf81f, 0, 0xf81f], width: 3, data: [0x01, 0x2f] }));
  assert.deepEqual([...p.words], [0, 0, 0xf81f]);
  assert.deepEqual([...p.px], [255, 0, 255, 0, 0, 0, 0, 0, 255, 0, 255, 255]);
});

test('Packed decoder handles high nibble first and odd row padding independently', () => {
  const p = decodeReviewedPacked565(packed({ width: 1, height: 2, data: [0x1f, 0x0f] }));
  assert.deepEqual([...p.words], [0x3144, 0]); assert.deepEqual([...p.px.slice(0, 4)], [49, 40, 33, 255]);
});

test('Packed eight-bit data walks rows and preserves raw565 words', () => {
  const p = decodeReviewedPacked565(packed({ kind: 8, width: 2, height: 2, palette: [0, 0x7346], data: [1, 0, 0, 1] }));
  assert.deepEqual([...p.words], [0x7346, 0, 0, 0x7346]);
});

test('Packed decoder fails on unreviewed flags/count0, index overflow and inexact lengths', () => {
  const zero = packed(); zero[1] = 0;
  for (const b of [Buffer.alloc(3), packed({ kind: 0x14 }), zero, packed({ data: [0x02] }), packed({ data: [] }), Buffer.concat([packed(), Buffer.of(0)])]) assert.throws(() => decodeReviewedPacked565(b));
});

test('Pinned original groups cover all children and reject changed bytes', fixture, () => {
  const raw = readFileSync(paths[0]), children = decodePinnedArt(raw, DIGI_ART_PINS[0]);
  assert.equal(children.length, 7); assert.deepEqual([children[6].width, children[6].height], [108, 16]);
  assert.deepEqual(children[6].palette, [0xf81f, 0x3144, 0x7346, 0x9488]);
  const changed = Buffer.from(raw); changed[20] ^= 1; assert.throws(() => decodePinnedArt(changed, DIGI_ART_PINS[0]), /Unreviewed original art/);
});

test('PNG validator checks standard CRC and exact complete scanlines', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  for (let f = 0; f < 5; f += 1) assert.doesNotThrow(() => validateServedPng(png(f), 1, 1));
  assert.throws(() => validateServedPng(png(5), 1, 1), /PNG filter/);
});

test('PNG validator rejects corrupt chunks, wrong dimensions, truncation and trailing bytes', () => {
  const b = png(), bad = Buffer.from(b); bad[29] ^= 1;
  assert.throws(() => validateServedPng(bad, 1, 1), /PNG CRC/);
  assert.throws(() => validateServedPng(b, 2, 1));
  assert.throws(() => validateServedPng(b.subarray(0, -1), 1, 1));
  assert.throws(() => validateServedPng(Buffer.concat([b, Buffer.of(0)]), 1, 1), /PNG exact EOF/);
});

test('Opaque565 screen matches the directly reviewed real-art color sample', fixture, () => {
  const t = table(); assert.equal(screen565(0x3144, 0x0861, t), 0x3985);
  assert.deepEqual(wordToRgba(0x3985), [57, 48, 41, 255]);
  assert.deepEqual(wordToRgba(0x3144), [49, 40, 33, 255]);
});

test('Transparent zero skips green quantization; opaque screen does drop green LSB', fixture, () => {
  const t = table(); assert.equal(screen565(0, 0xffff, t), 0xffff);
  assert.equal(screen565(0xffff, 0, t), 0xffdf);
  for (const w of [0x3144, 0x7346, 0x9488]) assert.equal(screen565(w, 0, t), w);
});

test('Native press geometry uses original tables and distinct digit/OK/CLR anchors', fixture, () => {
  const n = native(), images = decodePinnedArt(readFileSync(paths[0]), DIGI_ART_PINS[0]);
  assert.deepEqual(nativePressRect(n, images, 1), { child: 3, x: 83, y: 176, w: 25, h: 25 });
  assert.deepEqual(nativePressRect(n, images, 9), { child: 3, x: 133, y: 228, w: 25, h: 25 });
  assert.deepEqual(nativePressRect(n, images, 100), { child: 5, x: 130, y: 254, w: 25, h: 14 });
  assert.deepEqual(nativePressRect(n, images, 101), { child: 4, x: 107, y: 256, w: 20, h: 11 });
  assert.throws(() => nativePressRect(n, images, 0), /Reviewed press/);
});

test('Guarded raster copies opaque pixels and skips transparent source exactly', () => {
  const c = guardedCanvas(), image = { width: 2, height: 1, px: Uint8ClampedArray.from([49, 40, 33, 255, 255, 0, 255, 0]) };
  c.ctx.fillStyle = '#ffffff'; c.ctx.fillRect(0, 0, 240, 400); c.ctx.drawImage(image, 10, 10);
  const p = (10 * 240 + 10) * 4;
  assert.deepEqual([...c.px.slice(p, p + 8)], [49, 40, 33, 255, 255, 255, 255, 255]);
});

test('Guarded raster fails instead of silently accepting new composite/alpha/scaled behavior', () => {
  const { ctx } = guardedCanvas(), image = { width: 1, height: 1, px: Uint8ClampedArray.from([0, 0, 0, 255]) };
  assert.throws(() => { ctx.globalCompositeOperation = 'screen'; }, /needs review/);
  ctx.globalAlpha = 0.5; assert.throws(() => ctx.drawImage(image, 0, 0), /opaque painter/); ctx.globalAlpha = 1;
  assert.throws(() => ctx.drawImage(image, 0, 0, 1, 1, 0, 0, 2, 2), /Unscaled clip/);
  image.px[3] = 128; assert.throws(() => ctx.drawImage(image, 0, 0), /Binary source alpha/);
});

test('Digi blend audit keeps scoped coverage and cannot certify an unsealed or repeated-root run', fixture, async () => {
  const r = await runDigiBlendAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 6656); assert.deepEqual(r.checks.map((row) => row.cases), [8, 6560, 88]);
  assert.equal(r.tools_unchanged, true); assert.equal(r.original_art_unchanged, true);
  assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  for (const row of r.checks.slice(1)) {
    assert.equal(Object.values(row.by_backdrop).reduce((n, t) => n + t.cases, 0), row.cases);
    assert.equal(Object.values(row.by_backdrop).reduce((n, t) => n + t.mismatches, 0), row.mismatches);
  }
  // Known port differences are NOT frozen as mandatory game expectations.
  await assert.rejects(runDigiBlendAudit(ROOT), /fresh process/);
});

test('Digi blend CLI rejects unknown options and never overwrites prior evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-digi-blend-fast-audit.mjs');
  const invalid = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(invalid.status, 2); assert.match(invalid.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-digi-blend-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-digi-blend-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
