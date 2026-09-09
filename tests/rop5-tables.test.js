/** RoP5 (회색도시) data tables + text bank proofs.
 *
 * Native ground per assertion is cited inline as guest vaddrs (THUMB); the
 * record is `.analysis/rop5/audit/C-tables.md`. The pack file is gitignored
 * test input (like `public/assets2..4` for older packs): these tests read
 * `xlsx.png` straight from `city1.offline.pack`.
 *
 * MOVE-BACK NOTE: `readStoredZipEntry` is test-only scaffolding. P5-D owns the
 * pack reader; when `scripts/rop5-*` stages `public/assets5/xlsx.*`, point
 * `XLSX_BYTES` at the staged file and delete the scaffolding (the pins below
 * stay valid: they hash decoded rows, not the container).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP5Tables,
  getRoP5Text,
  getRoP5SoundFileOffset,
  getRoP5SoundFileName,
  getRoP5CharIndex,
  getRoP5TalkMot,
  getRoP5InsightStr,
  getRoP5InsightRightIdx,
  getRoP5SubsClue,
  getRoP5SubsAns,
  getRoP5SubsPointX,
  getRoP5SubsPointY,
  getRoP5SubChapterOpen,
  ROP5_SET_FIELDS,
} from '../src/game/rop5/tables.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { referencePackEntry } from './helpers/rop5-reference-pack.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACK = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');
const CENSUS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop5-tables', 'census.json');

/* ---------------- test-only stored-ZIP reader (see MOVE-BACK NOTE) -------- */

function readStoredZipEntry(zipPath, wantName) {
  if (!fs.existsSync(zipPath)) return referencePackEntry(wantName); // clean checkout: committed bytes, sha256-checked against the reference pin
  const buf = fs.readFileSync(zipPath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // EOCD: scan last 64KB+22 for PK\x05\x06.
  let eocd = -1;
  const lo = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= lo; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD found');
  const count = view.getUint16(eocd + 10, true);
  const cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for (let i = 0; i < count; i += 1) {
    assert.equal(view.getUint32(p, true), 0x02014b50, `central header ${i}`);
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nlen = view.getUint16(p + 28, true);
    const elen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nlen));
    const localOff = view.getUint32(p + 42, true);
    if (name === wantName) {
      assert.equal(method, 0, `${wantName} is stored (method 0)`);
      assert.equal(csize, usize, `${wantName} stored sizes agree`);
      const llen = view.getUint16(localOff + 26, true);
      const xlen = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + llen + xlen;
      return new Uint8Array(buf.buffer, buf.byteOffset + start, usize);
    }
    p += 46 + nlen + elen + clen;
  }
  assert.fail(`entry ${wantName} not found in pack`);
}

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// no local pack (clean checkout): readStoredZipEntry serves the committed reference bytes, sha256-checked against the pin
const XLSX_BYTES = readStoredZipEntry(PACK, 'xlsx.png');
const CENSUS = JSON.parse(fs.readFileSync(CENSUS_PATH, 'utf8'));
const TABLES = parseRoP5Tables(XLSX_BYTES.slice());

/* ---------------- 1. container shape ---------------- */

test('rop5 tables: xlsx container shape pinned (magic/size/chunks)', () => {
  assert.equal(XLSX_BYTES.length, 101615, 'xlsx.png is 101615 bytes');
  assert.equal(sha256(XLSX_BYTES), CENSUS.file.sha256, 'xlsx bytes pinned');
  assert.equal(CENSUS.file.sha256, '88a83c9a64423c865c01f9b674e9b0568aab041353774325ad660579ecf7bde8');
  // Magic u32 0 (NOT ftt): the file-header + top-chunk walk starts @12
  // (LoadFileHeader @0x18f5b1, LoadChunk @0x18f623).
  assert.equal(TABLES.file.magic, 0, 'magic u32 0');
  assert.equal(TABLES.file.totalSize, 101615, 'u32@8 == own size');
  assert.equal(TABLES.file.topChildren, 2, 'top chunk has 2 children (@12)');
  assert.equal(TABLES.file.branchChildren, 45, 'sets branch has 45 children (@63243)');
  assert.equal(TABLES.setCount, 41, 'info u32[0]-4 = 41 sets (SetInitData @0x193137)');
  assert.equal(TABLES.pool.length, 253444, 'info u32[1] = pool bytes (len-8)');
});

test('rop5 tables: info leaf size anomaly recorded (claims +8 over LZMA)', () => {
  // Leaf prefix claims 253460; the LZMA-alone header field is 0x3de0c =
  // 253452 exact. The game allocs the claim and decodes the stream.
  const v = new DataView(XLSX_BYTES.buffer, XLSX_BYTES.byteOffset, XLSX_BYTES.byteLength);
  assert.equal(v.getUint32(28 + 4, true), 253460, 'leaf claimed size');
  assert.equal(TABLES.pool.length + 8, 253452, 'decoded info size');
});

/* ---------------- 2. per-sheet pins ---------------- */

test('rop5 tables: all 41 sheets pinned (count/stride/sha/offsets/codec)', () => {
  assert.equal(Object.keys(TABLES.sheets).length, 41, '41 sheets');
  assert.equal(CENSUS.sets.length, 41, '41 census entries');
  for (const pin of CENSUS.sets) {
    const key = `SET_${String(pin.index).padStart(2, '0')}`;
    const s = TABLES.sheets[key];
    assert.ok(s, `${key} parsed`);
    assert.equal(s.name, pin.name, `${key} name`);
    assert.equal(s.count, pin.count, `${key} count`);
    assert.equal(s.stride, pin.stride, `${key} stride`);
    assert.equal(s.fileOffset, pin.fileOffset, `${key} fileOffset`);
    assert.equal(s.codec, pin.codec, `${key} codec`);
    assert.equal(s.csize, pin.csize, `${key} csize`);
    assert.equal(s.claimedSize, pin.claimedSize, `${key} claimedSize`);
    assert.equal(s.actualSize, pin.actualSize, `${key} actualSize`);
    assert.equal(sha256(s.rows), pin.rowsSha256, `${key} rows sha256`);
    assert.equal(s.rows.length, s.count * s.stride, `${key} rows == count*stride`);
    assert.equal(s.slackBytes, pin.slackBytes, `${key} slack`);
    assert.deepEqual(
      s.columns.map((c) => [c.slot, c.kind, c.name]),
      pin.columns.map((c) => [c.slot, c.kind, c.name]),
      `${key} columns`,
    );
    assert.deepEqual(s.subfields, pin.subfields, `${key} subfields`);
  }
});

test('rop5 tables: set 0 is the empty set with 4 slack bytes', () => {
  const s = TABLES.sheets.SET_00;
  assert.equal(s.count, 0, 'no rows');
  assert.equal(s.stride, 0, 'stride 0');
  assert.equal(s.slackBytes, 4, '4 ignored bytes (game memcpys count*stride = 0)');
});

test('rop5 tables: GameUtilXls enum registry shape (38 enums; 2,9 absent)', () => {
  // LoadXlsData tbh @0x18ce12: enums 1..40, cases 2 and 9 fall to default.
  assert.equal(Object.keys(ROP5_SET_FIELDS).length, 38, '38 live enums');
  assert.ok(!('2' in ROP5_SET_FIELDS), 'enum 2 no-op');
  assert.ok(!('9' in ROP5_SET_FIELDS), 'enum 9 no-op');
  assert.deepEqual(ROP5_SET_FIELDS[1], { set: 1, field: 0x00 });
  assert.deepEqual(ROP5_SET_FIELDS[23], { set: 23, field: 0x48 });
  assert.deepEqual(ROP5_SET_FIELDS[40], { set: 40, field: 0x94 });
});

/* ---------------- 3. strings: census samples + round trip ---------------- */

test('rop5 tables: every census sample row resolves byte-exact', () => {
  let checked = 0;
  for (const pin of CENSUS.sets) {
    const s = TABLES.sheets[`SET_${String(pin.index).padStart(2, '0')}`];
    for (const smp of pin.samples) {
      const v = new DataView(
        s.rows.buffer, s.rows.byteOffset + smp.row * s.stride, s.stride,
      );
      const u32 = [];
      for (let k = 0; k < s.stride / 4; k += 1) u32.push(v.getUint32(k * 4, true));
      assert.deepEqual(u32, smp.u32, `set ${pin.index} row ${smp.row} slots`);
      for (const col of s.columns) {
        if (col.kind !== 'pool-offset') continue;
        assert.equal(
          getRoP5Text(TABLES, 'pool', u32[col.slot]),
          smp.strings[`c${col.slot}`],
          `set ${pin.index} row ${smp.row} c${col.slot} text`,
        );
        checked += 1;
      }
    }
  }
  assert.ok(checked > 100, `resolved ${checked} sample strings (>100)`);
});

test('rop5 tables: pool is strict UTF-8 with pinned codepoint census', () => {
  assert.equal(TABLES.poolText.length, CENSUS.pool.chars, 'char count');
  assert.equal(CENSUS.pool.chars, 144440, '144440 chars pinned');
  assert.equal(CENSUS.pool.hangul, 54501, '54501 Hangul syllables pinned');
  assert.equal(CENSUS.pool.ascii, 89938, '89938 ASCII pinned');
  assert.deepEqual(CENSUS.pool.other, [{ cp: 'U+2026', n: 1 }], 'sole outlier U+2026');
  assert.equal(CENSUS.pool.strings, 7214, '7214 NUL parts (7211 strings + 3 trailing)');
  // Byte-identical re-encode round trip (no viewing used, ever).
  assert.ok(
    Buffer.from(TABLES.poolText, 'utf8').equals(Buffer.from(TABLES.pool)),
    'pool re-encodes byte-identical',
  );
  assert.equal(sha256(TABLES.pool), CENSUS.info.poolSha256, 'pool sha256 pinned');
});

test('rop5 tables: sound filenames resolve (set01/set02 duplication)', () => {
  // SetSoundInfos @0x10e584: filename = pool + set02[u16@set01+6].
  assert.equal(getRoP5SoundFileName(TABLES, 0), 'g8b081918.mp3');
  assert.equal(getRoP5SoundFileName(TABLES, 1), 'hc04d16.mp3');
  assert.equal(getRoP5SoundFileOffset(TABLES, 0), 0, 'row 0 offset 0');
  assert.equal(getRoP5SoundFileOffset(TABLES, 1), 14, 'row 1 offset 14');
});

/* ---------------- 4. proven accessors ---------------- */

test('rop5 tables: character / talk / insight / subs / subchapter mirrors', () => {
  // GetCharIndex @0x18d479 scans s16@+0x1e.
  assert.equal(getRoP5CharIndex(TABLES, 0), 0, 'char key 0 -> row 0');
  assert.equal(getRoP5CharIndex(TABLES, 5), 6, 'char key 5 -> row 6');
  assert.equal(getRoP5CharIndex(TABLES, 9999), -1, 'absent key -> -1');
  // GetTalkCharBefMotData @0x18d4ad: s8[row+mot], mot 0..33.
  assert.equal(getRoP5TalkMot(TABLES, 0, 0), 0, 'talk mot row0/mot0');
  assert.equal(getRoP5TalkMot(TABLES, 5, 33), -1, 'talk mot row5/mot33 = 0xff');
  assert.equal(getRoP5TalkMot(TABLES, 99, 0), -1, 'row OOB -> -1');
  assert.equal(getRoP5TalkMot(TABLES, 0, 34), -1, 'mot OOB -> -1');
  // GetSpInsightRightIdx @0x18d6af: s8 @col*2.
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 0), 0);
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 2), 1);
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 6), -1, 'col OOB -> -1');
  // GetSpSubsAns/PointX/PointY @0x18d82b+: u16 groups.
  assert.equal(getRoP5SubsAns(TABLES, 0, 0), 0);
  assert.equal(getRoP5SubsPointX(TABLES, 0, 0), 68);
  assert.equal(getRoP5SubsPointY(TABLES, 0, 0), -142, '0xff72 as s16');
  assert.equal(getRoP5SubsAns(TABLES, 0, 5), -1, 'col OOB -> -1');
  // GetSubChapterOpenCheck @0x18d939: u16 @0x24+col*2.
  assert.equal(getRoP5SubChapterOpen(TABLES, 0, 0), -1, '0xffff -> -1');
  assert.equal(getRoP5SubChapterOpen(TABLES, 0, 2), -1, 'col OOB -> -1');
  // String mirrors return null out of range, text inside (pinned via census).
  const s23 = CENSUS.sets[23].samples[0];
  assert.equal(getRoP5InsightStr(TABLES, 0, 0), s23.strings.c3);
  assert.equal(getRoP5InsightStr(TABLES, 0, 6), null);
  const s25 = CENSUS.sets[25].samples[0];
  assert.equal(getRoP5SubsClue(TABLES, 0, 0), s25.strings.c1);
  assert.equal(getRoP5SubsClue(TABLES, 99, 0), null);
});

/* ---------------- 5. refusal paths ---------------- */

test('rop5 tables: corrupt containers fail closed with locations', () => {
  assert.throws(() => parseRoP5Tables(XLSX_BYTES.slice(0, 100)), /total-size|too short/i);
  const badMagic = XLSX_BYTES.slice();
  new DataView(badMagic.buffer).setUint32(0, 0x747466, true); // 'ftt'
  assert.throws(() => parseRoP5Tables(badMagic), /magic/, 'ftt magic rejected for xlsx');
  const badSize = XLSX_BYTES.slice();
  new DataView(badSize.buffer).setUint32(8, 101000, true);
  assert.throws(() => parseRoP5Tables(badSize), /total-size/, 'size mismatch rejected');
  const badCodec = XLSX_BYTES.slice();
  badCodec[28] = 0x03; // info leaf codec 6 -> 3
  assert.throws(() => parseRoP5Tables(badCodec), /codec 3/, 'unknown codec names itself');
  const truncated = XLSX_BYTES.slice(0, XLSX_BYTES.length - 10);
  assert.throws(() => parseRoP5Tables(truncated), /total-size|short/i, 'truncation rejected');
});

test('rop5 tables: text/row accessors fail closed', () => {
  assert.throws(() => getRoP5Text(TABLES, 'SET_01', 0), /unknown text bank/, 'bank must be pool');
  assert.throws(() => getRoP5Text(TABLES, 'pool', -1), /out of range/);
  assert.throws(() => getRoP5Text(TABLES, 'pool', TABLES.pool.length), /out of range/);
  assert.throws(() => getRoP5SoundFileName(TABLES, 4177), /out of range/);
  assert.throws(() => getRoP5SoundFileName(TABLES, -1), /out of range/);
});

test('rop5 tables: out-of-pool offset fails closed naming set/row/slot', () => {
  // Set 37 is a RAW leaf (codec 0), so bytes can be corrupted honestly without
  // re-encoding LZMA: slot 1 is a claimed pool offset; 0xffffffff must trip it.
  const pin = CENSUS.sets[37];
  assert.equal(pin.codec, 0, 'census: set 37 is raw');
  const evil = XLSX_BYTES.slice();
  const cell = pin.fileOffset + 12 + 8 + 0 * pin.stride + 1 * 4;
  new DataView(evil.buffer).setUint32(cell, 0xffffffff, true);
  assert.throws(() => parseRoP5Tables(evil), /set 37 row 0 slot 1/, 'names the cell');
});

/* ---------------- 6. lzma unit refusals ---------------- */

test('rop5 lzma: malformed streams fail closed', () => {
  assert.throws(() => decompressLzmaAlone(new Uint8Array(5)), /13 bytes/);
  const badProps = new Uint8Array(13).fill(0);
  badProps[0] = 255;
  assert.throws(() => decompressLzmaAlone(badProps), /props/);
  // Truncated real stream (info leaf, first 100 bytes incl. header).
  assert.throws(
    () => decompressLzmaAlone(XLSX_BYTES.slice(36, 136)),
    /truncated|distance|range/i,
  );
  // Non-Uint8Array input.
  assert.throws(() => decompressLzmaAlone([1, 2, 3]), /Uint8Array/);
});
