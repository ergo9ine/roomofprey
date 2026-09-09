/** RoP4 P2b: charmap / index / t_en / t_ko — whole-corpus proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). A declared record without its dump is a
 *  FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) charmap — 256 B exact, 128 u16BE codepoints, identity except
 *  the 8 Latin-Extended exceptions, raw-hex spots; (b) t_en — 238-entry
 *  offset table + 66 B UTF-16BE text + 334 zero pad, 237 strings, 5
 *  non-empty, exact EOF; (c) t_ko — 8 chained blocks / 397 strings / 7,141
 *  Hangul syllables, every string UTF-16BE-decodable, exact EOF; (d) index —
 *  4-byte header + entry0 slot + 2,201 resolving 20-byte entries + 439
 *  spares + 7 trailer zeros, exact EOF; (e) fail-closed decoders.
 *
 *  PORT_PLAN §2 correction proven here: these four records are NOT the
 *  renderable EFont glyph store (`EFont::LoadFont @0x7dbc4` builds MXFont
 *  from assets 1683/1684 via `SDKUtils::loadMXFont @0x77698`). They are a
 *  high-byte codepoint map (charmap), per-language UTF-16BE system-text
 *  banks (t_en/t_ko), and a 20-byte-entry table of UNKNOWN semantics
 *  (index) — see `src/render/rop4/font.js` for the per-record evidence.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeCharmap, decodeTextBank, decodeIndex } from '../src/render/rop4/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

const hex = (u8) => Buffer.from(u8).toString('hex');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');

const byName = new Map(manifest.records.map((r) => [r.name, r]));
for (const n of ['charmap', 'index', 't_en', 't_ko']) {
  assert.ok(byName.has(n), `record ${n} is absent from the manifest`);
}

function readRecord(name) {
  const rec = byName.get(name);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

/* ------------------------- (a) charmap ----------------------- */

test('RoP4 font: charmap is 128 u16BE codepoints, identity + 8 exceptions', () => {
  const bytes = readRecord('charmap');
  const raw = Buffer.from(bytes);
  // Byte-exact spots: first, last, and two relocated Latin-Extended entries.
  assert.equal(raw.subarray(0, 2).toString('hex'), '0080', 'byte 0x80 -> U+0080 raw');
  assert.equal(raw.subarray(72, 74).toString('hex'), '20ac', 'byte 0xA4 -> U+20AC raw');
  assert.equal(raw.subarray(124, 126).toString('hex'), '0178', 'byte 0xBE -> U+0178 raw');
  assert.equal(raw.subarray(254, 256).toString('hex'), '00ff', 'byte 0xFF -> U+00FF raw');

  const cm = decodeCharmap(bytes);
  assert.equal(cm.byteLength, 256);
  assert.equal(cm.exactEof, true);
  assert.equal(cm.table.length, 128);
  const exceptions = new Map([
    [0xa4, 0x20ac], [0xa6, 0x0160], [0xa8, 0x0161], [0xb4, 0x017d],
    [0xb8, 0x017e], [0xbc, 0x0152], [0xbd, 0x0153], [0xbe, 0x0178],
  ]);
  let identity = 0;
  for (let b = 0x80; b <= 0xff; b += 1) {
    const want = exceptions.has(b) ? exceptions.get(b) : b;
    assert.equal(cm.at(b), want, `charmap byte ${b.toString(16)}`);
    if (!exceptions.has(b)) identity += 1;
  }
  assert.equal(identity, 120, '120 identity entries');
  assert.equal(exceptions.size, 8, '8 relocated exceptions');
  assert.equal(cm.at(0xa4), 0x20ac, 'spot: 0xA4 decodes to U+20AC (€)');
  assert.equal(cm.at(0x80), 0x0080, 'spot: 0x80 decodes to U+0080');
});

test('RoP4 font: charmap fail-closed', () => {
  assert.throws(() => decodeCharmap(new Uint8Array(255)), RangeError, 'short read throws');
  assert.throws(() => decodeCharmap(new Uint8Array(257)), RangeError, 'residue throws');
  const cm = decodeCharmap(readRecord('charmap'));
  assert.throws(() => cm.at(0x7f), RangeError, 'byte below 0x80 throws');
  assert.throws(() => cm.at(0x100), RangeError, 'byte above 0xFF throws');
});

/* ------------------------- (b) t_en ----------------------- */

test('RoP4 font: t_en is one 237-string block + zero pad, exact EOF', () => {
  const bytes = readRecord('t_en');
  assert.equal(bytes.length, 876);
  // Table tail is the last offsets (66 = text length); text opens with ASCII "Page".
  assert.equal(hex(bytes.slice(462, 468)), '004200420042', 'table tail offsets 66,66,66 raw');
  assert.equal(hex(bytes.slice(476, 480)), '50616765', 'string 194 "Page" raw');

  const bank = decodeTextBank(bytes, { name: 't_en', encoding: 'ascii' });
  assert.equal(bank.exactEof, true);
  assert.equal(bank.byteLength, 876);
  assert.equal(bank.blocks.length, 2, 'one text block + one zero-pad block');
  const [block, pad] = bank.blocks;
  assert.equal(block.offset, 0);
  assert.equal(block.count, 237, '237 strings');
  assert.equal(block.textOffset, 476, 'text starts at byte 476');
  assert.equal(block.textLength, 66, 'text is 66 bytes');
  assert.equal(block.end, 542);
  assert.equal(pad.padding, 334, '334 zero pad bytes to EOF');
  assert.equal(bank.stringCount, 237);

  // Offsets are relative, even, start at 0, non-decreasing, end at 66.
  const offs = block.offsets;
  assert.equal(offs.length, 238);
  assert.equal(offs[0], 0);
  assert.equal(offs[237], 66);
  for (let i = 1; i < offs.length; i += 1) assert.ok(offs[i] >= offs[i - 1], `offset ${i} monotonic`);

  const nonEmpty = bank.strings
    .map((s, i) => [i, s])
    .filter(([, s]) => s.length > 0);
  assert.equal(nonEmpty.length, 5, '5 of 237 English strings are translated');
  assert.deepEqual(
    nonEmpty.map(([i]) => i),
    [194, 210, 211, 212, 213],
    'non-empty string ids',
  );
  assert.equal(bank.strings[194], 'Page', 'spot: ASCII title string');
  assert.equal(bank.strings[210], '???? ?? ???????.', 'spot: page-template line 1');
  assert.equal(bank.strings[211], '???? ?? ???????.', 'spot: page-template line 2');
  assert.equal(bank.strings[212], '??? ?? ???????.', 'spot: page-template line 3');
  assert.equal(bank.strings[213], '??? ?? ???????.', 'spot: page-template line 4');
});

/* ------------------------- (c) t_ko ----------------------- */

const KO_COUNTS = [21, 54, 160, 1, 23, 54, 8, 76];
const KO_OFFSETS = [0, 480, 1914, 9980, 12150, 14662, 20766, 20832];
const KO_TEXTLENS = [436, 1324, 7744, 2166, 2464, 5994, 48, 1592];

test('RoP4 font: t_ko is 8 chained blocks / 397 strings, exact EOF', () => {
  const bytes = readRecord('t_ko');
  assert.equal(bytes.length, 22578);
  // "아이템 입수" (block0 string 4) raw UTF-16BE at file offset 44+54=98.
  assert.equal(hex(bytes.slice(98, 110)), 'c544c774d15c0020c785c218', 'spot: Hangul syllable string raw');

  const bank = decodeTextBank(bytes, { name: 't_ko' });
  assert.equal(bank.exactEof, true);
  assert.equal(bank.byteLength, 22578);
  assert.equal(bank.blocks.length, 8, '8 text blocks, no padding');
  assert.equal(bank.stringCount, 397, '397 Korean strings total');
  let hangul = 0;
  bank.blocks.forEach((block, bi) => {
    assert.equal(block.offset, KO_OFFSETS[bi], `block ${bi} starts at ${KO_OFFSETS[bi]}`);
    assert.equal(block.count, KO_COUNTS[bi], `block ${bi} holds ${KO_COUNTS[bi]} strings`);
    assert.equal(block.textLength, KO_TEXTLENS[bi], `block ${bi} text is ${KO_TEXTLENS[bi]} bytes`);
    const next = bi + 1 < bank.blocks.length ? bank.blocks[bi + 1].offset : bytes.length;
    assert.equal(block.end, next, `block ${bi} chains exactly into ${next}`);
    for (const s of block.strings) {
      for (const ch of s) {
        const cp = ch.codePointAt(0);
        if (cp >= 0xac00 && cp <= 0xd7a3) hangul += 1;
      }
    }
  });
  assert.equal(hangul, 7141, '7,141 Hangul syllables across all strings');

  const s = (bi, i) => bank.blocks[bi].strings[i];
  assert.equal(s(0, 0), '분해 불가능', 'spot: block0 string 0');
  assert.equal(s(0, 4), '아이템 입수', 'spot: Hangul syllable string decodes');
  assert.equal(s(0, 18), '1번 슬롯 저장 완료', 'spot: save-slot line');
  assert.ok(s(3, 0).startsWith('$Staff&;;;;{'), 'spot: lone long block-3 string head');
});

/* ------------------------- (d) index ----------------------- */

test('RoP4 font: index resolves all 2,201 entries + 439 spares, exact EOF', () => {
  const bytes = readRecord('index');
  assert.equal(bytes.length, 52831);
  assert.equal(hex(bytes.slice(0, 4)), '00990803', 'spot: 4-byte header raw');
  assert.equal(hex(bytes.slice(4, 8)), '040000d1', 'spot: entry0 slot raw');
  assert.equal(hex(bytes.slice(24, 30)), '0001003c0100', 'spot: entry 1 raw head');

  const idx = decodeIndex(bytes);
  assert.equal(idx.exactEof, true);
  assert.equal(idx.byteLength, 52831);
  assert.deepEqual(idx.header, [0x00, 0x99, 0x08, 0x03]);
  assert.equal(idx.dataEntries, 2201);
  assert.equal(idx.spareEntries, 439);
  assert.equal(idx.entries.length, 2201);

  // Whole-corpus resolution: every declared entry present, ordered, bounded.
  let f1max = 0;
  let f2zero = 0;
  idx.entries.forEach((e, i) => {
    assert.equal(e.id, i + 1, `entry ${i + 1} positional id resolves`);
    assert.ok(e.f1 >= 0 && e.f1 <= 2300, `entry ${e.id} f1 in range`);
    if (e.f1 > f1max) f1max = e.f1;
    if (e.f2 === 0) f2zero += 1;
  });
  assert.equal(f1max, 2300, 'f1 spans the full 0..2300 domain');
  assert.equal(f2zero, 810, '810 entries carry f2 == 0');
  assert.deepEqual(
    [idx.entries[0].id, idx.entries[0].f1, idx.entries[0].f2],
    [1, 60, 256],
    'spot: entry 1 fields',
  );
  const last = idx.entries[2200];
  assert.deepEqual([last.id, last.f1, last.f2], [2201, 2048, 0], 'spot: entry 2201 fields');
});

test('RoP4 font: index + text banks fail-closed', () => {
  const idx = readRecord('index');
  assert.throws(() => decodeIndex(idx.slice(0, idx.length - 1)), RangeError, 'truncated index throws');
  const bad = Uint8Array.from(idx);
  bad[bad.length - 1] = 0x01;
  assert.throws(() => decodeIndex(bad), RangeError, 'dirty trailer throws');
  const ko = readRecord('t_ko');
  assert.throws(() => decodeTextBank(ko.slice(0, ko.length - 2)), RangeError, 'truncated bank throws');
  const badPad = Uint8Array.from(readRecord('t_en'));
  badPad[badPad.length - 1] = 0x01;
  assert.throws(() => decodeTextBank(badPad, { name: 't_en' }), RangeError, 'dirty pad throws');
});
