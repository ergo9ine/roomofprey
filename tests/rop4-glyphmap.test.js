/** RoP4 P4: codepoint -> glyph-cell map (guest: `FntGroup_GetEIMFEx @0x375d0`).
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback, never an image render — pixel evidence is
 *  structured numbers only: distinct-value counts and block hex).
 *
 *  Covers: (a) ASCII arm — `cell = code - 0x21` for the `t_en` "Page"
 *  chars + '?' holders, resolved to 10x10 blocks (HYPOTHESIS grid) on
 *  BOTH real faces (1683 secondary / 1684 primary): every block
 *  non-uniform (>1 distinct value, i.e. non-empty) and all 8 pairwise
 *  distinct on each face (a same-cell/empty-cell mapping fails this);
 *  (b) space takes the advance-only arm (null cell); (c) Hangul
 *  arithmetic triples for `너는 스크립트를 잘못 썼을것이여` (CP949
 *  catalog string) and `t_ko` `아이템 입수` chars — exact cho/jung/jong
 *  goldens, distinct across chars; (d) special cells U+00B7/U+2025;
 *  (e) asset 1685 (record df535_0): same GBM sheet geometry, byte-
 *  distinct third sheet, never loaded by `EFont::LoadFont @0x7dbc4`
 *  (only +3/+4 immediates @0x7dbf8/@0x7dc04); (f) fail-closed decoders.
 *
 *  NOT covered (UNKNOWN on purpose): sheet grid tiling beyond pitch 10
 *  (HYPOTHESIS, see glyphmap.js), jamo-triple -> sheet-cell placement
 *  (needs runtime Cho/Jung/JongInfo tables @0xfd308+), CP949 -> u16
 *  conversion step (RowModule already sees u16 pairs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  asciiCell,
  specialCell,
  hangulDecompose,
  cellBytes,
  blockStats,
  GLYPHMAP_GRID_HYPOTHESIS,
} from '../src/render/rop4/glyphmap.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-glyphmap', 'expectations.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent');
assert.ok(fs.existsSync(FIX), 'glyphmap expectations fixture absent');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const expect = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const byIndex = new Map(manifest.records.map((r) => [r.index, r]));

function readRecord(index, wantName, wantSize) {
  const rec = byIndex.get(index);
  assert.ok(rec, `record ${index} absent from manifest`);
  assert.equal(rec.name, wantName, `record ${index} name`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `record ${index} (${wantName}) dump absent`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, wantSize, `record ${index} dump size matches manifest`);
  return bytes;
}

const sec = readRecord(1683, 'df533_0', 10518).slice(518); // secondary pixels
const pri = readRecord(1684, 'df534_0', 10518).slice(518); // primary pixels
assert.equal(sec.length, 10000);
assert.equal(pri.length, 10000);

/* ---------------- (a) ASCII arm: real strings -> real cells ---------- */

test('RoP4 glyphmap: t_en "Page"+"?" chars resolve to golden cells', () => {
  for (const [ch, want] of Object.entries(expect.ascii)) {
    assert.equal(asciiCell(ch.codePointAt(0)), want, `asciiCell ${ch}`);
  }
  // Spot-check the guest rule directly: cell = code - 0x21.
  for (const code of [0x21, 0x30, 0x41, 0x50, 0x61, 0x65, 0x67, 0x7e]) {
    assert.equal(asciiCell(code), code - 0x21);
  }
});

test('RoP4 glyphmap: ASCII cells are non-empty and pairwise distinct on both faces', () => {
  for (const [label, pixels] of [['secondary', sec], ['primary', pri]]) {
    const stats = [];
    for (const ch of Object.keys(expect.ascii)) {
      const cell = asciiCell(ch.codePointAt(0));
      const st = blockStats(cellBytes(pixels, cell, GLYPHMAP_GRID_HYPOTHESIS));
      assert.equal(st.length, 100, `${label} ${ch} block size`);
      assert.ok(st.distinct > 1, `${label} ${ch} cell ${cell} non-empty (distinct=${st.distinct})`);
      stats.push(st.hex);
    }
    assert.equal(new Set(stats).size, stats.length, `${label}: all ASCII cells pairwise distinct`);
  }
});

test('RoP4 glyphmap: faces differ per cell (sheet index carries style, not identity)', () => {
  for (const ch of ['P', 'a', 'g', 'e']) {
    const cell = asciiCell(ch.codePointAt(0));
    const a = blockStats(cellBytes(sec, cell)).hex;
    const b = blockStats(cellBytes(pri, cell)).hex;
    assert.notEqual(a, b, `${ch} cell ${cell} differs across faces`);
  }
});

/* ---------------- (b+c) space + Hangul triples ---------------------- */

test('RoP4 glyphmap: space takes the advance-only arm (no cell)', () => {
  assert.equal(asciiCell(0x20), null);
});

test('RoP4 glyphmap: catalog Hangul resolves to golden cho/jung/jong triples', () => {
  for (const [ch, want] of Object.entries(expect.hangulTriples)) {
    const t = hangulDecompose(ch.codePointAt(0));
    assert.deepEqual([t.cho, t.jung, t.jong], want, `decompose ${ch}`);
  }
  // The two real strings share no triple: mapping is not a sink to one cell.
  const s1 = '너는스크립트';
  const s2 = '아이템입수';
  const triples = new Set(
    [...s1, ...s2].map((ch) => {
      const t = hangulDecompose(ch.codePointAt(0));
      return `${t.cho},${t.jung},${t.jong}`;
    }),
  );
  assert.equal(triples.size, [...s1, ...s2].length, 'Hangul triples all distinct across both strings');
  // Non-Hangul passes through: ASCII and space are not this arm.
  assert.equal(hangulDecompose(0x50), null);
  assert.equal(hangulDecompose(0x20), null);
});

/* ---------------- (d) specials -------------------------------------- */

test('RoP4 glyphmap: U+00B7/U+2025 special cells', () => {
  assert.equal(specialCell(0x00b7), expect.special['·']);
  assert.equal(specialCell(0x2025), expect.special['…']);
  assert.equal(specialCell(0x41), null);
});

/* ---------------- (e) asset 1685 ------------------------------------ */

test('RoP4 glyphmap: asset 1685 is a third same-geometry sheet, used by nothing in LoadFont', () => {
  const g = expect.asset1685;
  const bytes = readRecord(g.record, g.name, g.size);
  assert.equal(Buffer.from(bytes.slice(0, 8)).toString('hex'), g.header8);
  const idx3 = bytes[8 + 2 * 3] | (bytes[8 + 2 * 3 + 1] << 8);
  assert.equal(idx3.toString(16).padStart(4, '0'), g.paletteIdx3);
  // Byte-distinct from both wired faces (same geometry, different sheet).
  const secFull = new Uint8Array(fs.readFileSync(path.join(R4REC, `1683-${byIndex.get(1683).hash}.bin`)));
  const priFull = new Uint8Array(fs.readFileSync(path.join(R4REC, `1684-${byIndex.get(1684).hash}.bin`)));
  assert.notDeepEqual(bytes, secFull, '1685 != secondary face bytes');
  assert.notDeepEqual(bytes, priFull, '1685 != primary face bytes');
  assert.notDeepEqual(secFull, priFull, 'faces differ from each other');
});

/* ---------------- (f) fail-closed ----------------------------------- */

test('RoP4 glyphmap: bad codes and OOB cells throw', () => {
  assert.throws(() => asciiCell(-1), RangeError);
  assert.throws(() => asciiCell(0x110000), RangeError);
  assert.throws(() => hangulDecompose(-1), RangeError);
  assert.throws(() => specialCell('x'), RangeError);
  assert.throws(() => cellBytes(sec, -1), RangeError);
  assert.throws(() => cellBytes(sec, 100), RangeError);
  assert.throws(() => cellBytes('not-bytes', 5), TypeError);
  assert.throws(() => blockStats('not-bytes'), TypeError);
  // Arms are disjoint: no code claims two arms.
  assert.equal(asciiCell(0x00b7), null);
  assert.equal(hangulDecompose(0x00b7), null);
});
