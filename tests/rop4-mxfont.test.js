/** RoP4 P2c: MXFont faces (assets 1683/1684 = records df533_0/df534_0).
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). A declared record without its dump is a
 *  FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) pair decode — both faces are raw GBM type-B sheets, 8bpp,
 *  100x100, 255-entry palette, 8+510+10000 = 10518 B exact-EOF, zero
 *  failures; (b) loader wiring — asset ids 0x693/0x694, record indices,
 *  fntOpen primary/secondary slots (`MX::fntOpen @0x428ec` blocks 1/2);
 *  (c) four byte-exact spot checks against `expectations.json`
 *  (secondary header+palette+row0, primary header+palette+row0, plus
 *  tail bytes); (d) whole-asset coverage — every byte resolves
 *  (header+palette+pixels == file size), 100 rows x stride 100;
 *  (e) faces differ (different palettes/pixels, identical geometry);
 *  (f) fail-closed decoders (short read / bad size / bad face tag throw).
 *
 *  NOT covered (UNKNOWN on purpose): codepoint -> sheet-cell mapping —
 *  no lookup table for the MXFont faces exists in the traced chain
 *  (`getCodePos @0x703a4` serves only the separate `loadFontChunk`
 *  domain, which `EFont::LoadFont` never calls), so no Hangul/ASCII cell
 *  identity is asserted; likewise `charmap`/`index` do not feed MXFont
 *  (no references in the EFont/MXFont call graph). See mxfont.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeMXFontFace,
  decodeMXFontPair,
  MXFONT_ASSET_FIRST,
  MXFONT_ASSET_SECOND,
  MXFONT_RECORD_FIRST,
  MXFONT_RECORD_SECOND,
  MXFONT_FACE_SIZE,
  MXFONT_SHEET,
} from '../src/render/rop4/mxfont.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-mxfont', 'expectations.json');

const hex = (u8) => Buffer.from(u8).toString('hex');
const hex16 = (v) => v.toString(16).padStart(4, '0');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent');
assert.ok(fs.existsSync(FIX), 'mxfont expectations fixture absent');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const expect = JSON.parse(fs.readFileSync(FIX, 'utf8'));

const byIndex = new Map(manifest.records.map((r) => [r.index, r]));

function readRecord(index, wantName) {
  const rec = byIndex.get(index);
  assert.ok(rec, `record ${index} absent from manifest`);
  assert.equal(rec.name, wantName, `record ${index} name`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index} (${wantName}) dump absent`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `record ${index} dump size matches manifest`);
  return bytes;
}

const firstBytes = readRecord(MXFONT_RECORD_FIRST, 'df533_0');
const secondBytes = readRecord(MXFONT_RECORD_SECOND, 'df534_0');

/* ------------------------- (a) pair decode ---------------------- */

test('RoP4 mxfont: wiring constants match the LoadFont immediates', () => {
  assert.equal(MXFONT_ASSET_FIRST, 0x693);
  assert.equal(MXFONT_ASSET_SECOND, 0x694);
  assert.equal(MXFONT_RECORD_FIRST, 1683);
  assert.equal(MXFONT_RECORD_SECOND, 1684);
  assert.equal(MXFONT_FACE_SIZE, 10518);
  assert.equal(firstBytes.length, MXFONT_FACE_SIZE);
  assert.equal(secondBytes.length, MXFONT_FACE_SIZE);
});

test('RoP4 mxfont: pair decodes exact-EOF, both faces 8bpp 100x100 pal255', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  assert.equal(pair.exactEof, true);
  assert.equal(pair.byteLength, 2 * MXFONT_FACE_SIZE);
  for (const [face, which, asset, record, slotBase, slotCount] of [
    [pair.secondary, 'secondary', 0x693, 1683, 0x38, 0x3c],
    [pair.primary, 'primary', 0x694, 1684, 0x2c, 0x30],
  ]) {
    assert.equal(face.which, which);
    assert.equal(face.assetId, asset);
    assert.equal(face.recordIndex, record);
    assert.equal(face.slotBase, slotBase);
    assert.equal(face.slotCount, slotCount);
    assert.equal(face.exactEof, true);
    assert.equal(face.byteLength, MXFONT_FACE_SIZE);
    const s = face.sheet;
    assert.equal(s.kind, MXFONT_SHEET.kind);
    assert.equal(s.bpp, 8);
    assert.equal(s.flag, 0);
    assert.equal(s.w, 100);
    assert.equal(s.h, 100);
    assert.equal(s.paletteCount, 255);
    assert.equal(s.stride, 100);
    assert.equal(s.pixelBytes.length, 10000);
    // Whole-asset coverage: header + palette + pixels == file size.
    assert.equal(s.headerBytes + s.paletteCount * 2 + s.pixelBytes.length, firstBytes.length);
    // No 0xF81F key in either palette: transparency rewrite has no target.
    assert.equal(s.transparentIndex, -1);
    // fntOpen metric outcome on these bytes: n=0, loops skipped.
    assert.deepEqual({ ...face.metrics }, { mode: 0x64, dimA: 0, dimB: 0xff, dimC: 0, dimD: 0, count: 0 });
  }
});

/* ------------------- (c) byte-exact spot checks ----------------- */

test('RoP4 mxfont: spot 1 — secondary (1683) header8', () => {
  assert.equal(hex(firstBytes.slice(0, 8)), expect.secondary.header8);
});

test('RoP4 mxfont: spot 2 — primary (1684) header8', () => {
  assert.equal(hex(secondBytes.slice(0, 8)), expect.primary.header8);
});

test('RoP4 mxfont: spot 3 — secondary (1683) palette + first/last pixels', () => {
  const face = decodeMXFontFace(firstBytes, { which: 'secondary' });
  const pal = face.sheet.palette;
  assert.equal(hex16(pal[0]), expect.secondary.palette.idx0);
  assert.equal(hex16(pal[1]), expect.secondary.palette.idx1);
  assert.equal(hex16(pal[2]), expect.secondary.palette.idx2);
  assert.equal(hex16(pal[3]), expect.secondary.palette.idx3);
  assert.equal(hex16(pal[254]), expect.secondary.palette.idx254);
  assert.equal(hex(face.sheet.pixelBytes.slice(0, 32)), expect.secondary.pixelRow0First32);
  assert.equal(hex(firstBytes.slice(518, 522)), expect.secondary.pixelOffset518First4);
  assert.equal(hex(firstBytes.slice(-8)), expect.secondary.pixelLast8);
});

test('RoP4 mxfont: spot 4 — primary (1684) palette + first/last pixels', () => {
  const face = decodeMXFontFace(secondBytes, { which: 'primary' });
  const pal = face.sheet.palette;
  assert.equal(hex16(pal[0]), expect.primary.palette.idx0);
  assert.equal(hex16(pal[1]), expect.primary.palette.idx1);
  assert.equal(hex16(pal[2]), expect.primary.palette.idx2);
  assert.equal(hex16(pal[3]), expect.primary.palette.idx3);
  assert.equal(hex16(pal[254]), expect.primary.palette.idx254);
  assert.equal(hex(face.sheet.pixelBytes.slice(0, 32)), expect.primary.pixelRow0First32);
  assert.equal(hex(secondBytes.slice(518, 522)), expect.primary.pixelOffset518First4);
  assert.equal(hex(secondBytes.slice(-8)), expect.primary.pixelLast8);
});

/* ---------------- (d+e) coverage + faces differ ----------------- */

test('RoP4 mxfont: 100 rows x stride 100 resolve on both faces', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  for (const face of pair.faces) {
    assert.equal(face.sheet.h, 100);
    assert.equal(face.sheet.pixelBytes.length, face.sheet.h * face.sheet.stride);
    // Every pixel byte is a valid palette index (< 255).
    for (let i = 0; i < face.sheet.pixelBytes.length; i += 1) {
      assert.ok(face.sheet.pixelBytes[i] < 255, `pixel ${i} out of palette range`);
    }
  }
});

test('RoP4 mxfont: faces share geometry, differ in palette and pixels', () => {
  const pair = decodeMXFontPair(firstBytes, secondBytes);
  const a = pair.secondary.sheet;
  const b = pair.primary.sheet;
  assert.equal(a.w, b.w);
  assert.equal(a.h, b.h);
  assert.equal(a.bpp, b.bpp);
  assert.notDeepEqual(a.palette, b.palette);
  assert.notDeepEqual(a.pixelBytes, b.pixelBytes);
});

/* ------------------------- (f) fail-closed ---------------------- */

test('RoP4 mxfont: short reads, bad sizes and bad face tags throw', () => {
  assert.throws(() => decodeMXFontFace(firstBytes.slice(0, 10517), { which: 'secondary' }), RangeError);
  assert.throws(() => decodeMXFontFace(new Uint8Array(10518), { which: 'secondary' }), RangeError);
  assert.throws(() => decodeMXFontFace(firstBytes, { which: 'tertiary' }), TypeError);
  assert.throws(() => decodeMXFontFace('not-bytes', { which: 'secondary' }), TypeError);
  assert.throws(() => decodeMXFontPair(firstBytes, secondBytes.slice(0, 100)), RangeError);
});
