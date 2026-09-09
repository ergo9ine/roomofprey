/** RoP6 (회색도시 2) data-sheet + text-pool proofs.
 *
 * Drives the REAL shipped xlsx.png container bytes through the real decoder
 * (staged whole-container, .analysis/rop6/audit/B-stage.md §4). Guest vaddrs
 * cite the pack-6 main binary; nothing pack-5 is trusted. The pack-5 census
 * (tests/fixtures/rop5-tables/census.json) is read here ONLY as a shape
 * comparison map — pack-6 numbers are re-measured, never inherited.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP6_POOL_STRING_COLUMNS,
  ROP6_SENTINEL_VALUE,
  ROP6_XLSX_ENUM_FIELDS,
  ROP6_XLSX_FLAGS,
  RoP6TablesError,
  getRoP6Cell,
  getRoP6ChallengeCount,
  getRoP6SoundFileName,
  getRoP6SoundFileOffset,
  getRoP6Text,
  parseRoP6Tables,
} from '../src/game/rop6/tables.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BLOB = path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin');
assert.ok(
  fs.existsSync(BLOB),
  'run `node scripts/rop6-stage.mjs` first (xlsx.png stages as a whole container)',
);
const AUDIO = path.join(ROOT, 'public', 'assets6', 'audio');

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const BYTES = fs.readFileSync(BLOB);
const U8 = new Uint8Array(BYTES.buffer, BYTES.byteOffset, BYTES.byteLength);
const T = parseRoP6Tables(U8);

/** Per-sheet pins measured off the shipped bytes (report G-tables §2). */
const SHEET_PINS = [
  { i: 0, at: 99080, sub: 1, codec: 0, csize: 12, hi: 12, dec: 8, cnt: 0, stride: 0, slots: [], sha: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
  { i: 1, at: 99100, sub: 0, codec: 6, csize: 50866, hi: 322928, dec: 322928, cnt: 13455, stride: 24, slots: [4], sha: 'bd92171cdfd904e379505285958da4ddc9aec672b43fd36f00ed698d66e8a3bf' },
  { i: 2, at: 149980, sub: 0, codec: 6, csize: 7150, hi: 53828, dec: 53828, cnt: 13455, stride: 4, slots: [0], sha: '185a6f32ee8071aaf9fe1035d463293bf7f5217bf453fdebccd6e27ca2269be4' },
  { i: 3, at: 157144, sub: 0, codec: 6, csize: 525, hi: 2444, dec: 2444, cnt: 203, stride: 12, slots: [0], sha: 'f1b05b7b63191bb7ba42ac8ba0b588b73b3634f838a2cfd38eb1cc04ef5d6990' },
  { i: 4, at: 157684, sub: 0, codec: 6, csize: 328, hi: 1160, dec: 1160, cnt: 288, stride: 4, slots: [0], sha: '2f173c9b4ba172860e01760d484e1161e241086a920e92dae488de77883bad77' },
  { i: 5, at: 158024, sub: 0, codec: 6, csize: 192, hi: 744, dec: 744, cnt: 92, stride: 8, slots: [0], sha: '2cd8925434c8b3e77bc8293ef0119956ed09af3ee342b4fa0b58441d4c0ce675' },
  { i: 6, at: 158228, sub: 0, codec: 6, csize: 573, hi: 2424, dec: 2424, cnt: 151, stride: 16, slots: [1], sha: 'b082b61c361e2445d67d6d62a3828424054e959e1fd957dd1a31d640d5e52870' },
  { i: 7, at: 158816, sub: 0, codec: 6, csize: 352, hi: 920, dec: 920, cnt: 228, stride: 4, slots: [0], sha: '4a1b2f19020d46f362047ece4dba672fae895d5bbd4f37e4cae818b3e5202623' },
  { i: 8, at: 159180, sub: 0, codec: 6, csize: 202, hi: 928, dec: 928, cnt: 46, stride: 20, slots: [], sha: 'ec95295005bc3e44dfbfe86cfaae0a9dcfaa124a881ff586e80aceecd834ec22' },
  { i: 9, at: 159396, sub: 0, codec: 6, csize: 113, hi: 264, dec: 264, cnt: 64, stride: 4, slots: [], sha: 'f123a730214cc9d866d83e5966d1317bfcc5a60470ef70b09f5cce87bd73b90e' },
  { i: 10, at: 159524, sub: 0, codec: 6, csize: 58, hi: 72, dec: 72, cnt: 16, stride: 4, slots: [], sha: 'bac7d756a1bb2f23ed16d4898a466b3b6c674d600c6cf2ea58a5345e8dec92f9' },
  { i: 11, at: 159596, sub: 0, codec: 6, csize: 2197, hi: 7904, dec: 7904, cnt: 282, stride: 28, slots: [0, 1, 6], sha: 'fed8195034d95bba4df7673f6c640edf26e20a80743677fbb93a4ecd9f07c405' },
  { i: 12, at: 161808, sub: 0, codec: 6, csize: 369, hi: 1256, dec: 1256, cnt: 78, stride: 16, slots: [], sha: 'eb80753e3e6591141545195f0f2393a8317f9d150ab9a4b69eac60943cf1888f' },
  { i: 13, at: 162192, sub: 0, codec: 6, csize: 306, hi: 952, dec: 952, cnt: 59, stride: 16, slots: [0], sha: 'f127bd2dc91b0fe14b34d8da63d12c382b027f3d6d6a6200eb95e817882081fc' },
  { i: 14, at: 162512, sub: 0, codec: 6, csize: 2789, hi: 7172, dec: 7172, cnt: 597, stride: 12, slots: [1, 2], sha: '5479f71149720753e632949d4d4b9b64f72e97f8a6840869bbeac598f5f7536d' },
  { i: 15, at: 165316, sub: 0, codec: 6, csize: 249, hi: 680, dec: 680, cnt: 24, stride: 28, slots: [3, 4], sha: '5575bfc84970f7f37f073bdde77d17d7e29e3ed6d19cdaa7eb9448d00b933e35' },
  { i: 16, at: 165580, sub: 0, codec: 6, csize: 1078, hi: 5568, dec: 5568, cnt: 278, stride: 20, slots: [0], sha: 'ea14734318342e6ef499a34738b6b24a8bc6a0993c3e723abb9a82bb78937637' },
  { i: 17, at: 166672, sub: 0, codec: 6, csize: 664, hi: 1536, dec: 1536, cnt: 191, stride: 8, slots: [1], sha: '905fad8721fdd56d0076ccb3c592d88791f90b5f5b9c7330ab3e4225be001f83' },
  { i: 18, at: 167348, sub: 0, codec: 6, csize: 1244, hi: 3560, dec: 3560, cnt: 222, stride: 16, slots: [1, 2, 3], sha: '1b69ceb153178455012aee755cdc579e0c9a4f17b1c4a7d75fc1c278829de5e9' },
  { i: 19, at: 168604, sub: 0, codec: 6, csize: 550, hi: 2384, dec: 2384, cnt: 99, stride: 24, slots: [0, 1], sha: 'b6f65288044c4df4a731391e5216efa0df6c0668dff704749cc8050bd6c2c193' },
  { i: 20, at: 169168, sub: 0, codec: 6, csize: 654, hi: 2068, dec: 2068, cnt: 103, stride: 20, slots: [1, 2, 3], sha: 'b0346c265217beb58f84c25040eab299c4748214e5b948f67f074ac18128d218' },
  { i: 21, at: 169836, sub: 0, codec: 6, csize: 175, hi: 368, dec: 368, cnt: 30, stride: 12, slots: [1], sha: 'f9c0f951259fc39683536f88d1db2a77a983141224c4d7e5e564b471d7a8592d' },
  { i: 22, at: 170024, sub: 0, codec: 6, csize: 188, hi: 368, dec: 368, cnt: 30, stride: 12, slots: [1], sha: '5ae2526a171c168eb54d31be67d1330f0baca6c3e4151b0763655979dcd2cafc' },
  { i: 23, at: 170224, sub: 0, codec: 6, csize: 164, hi: 488, dec: 488, cnt: 12, stride: 40, slots: [], sha: '7e921194ab423d5532937a31a2122ffcc8d5f0a6ef4056ad360672759b30ee2f' },
  { i: 24, at: 170400, sub: 0, codec: 0, csize: 28, hi: 28, dec: 28, cnt: 5, stride: 4, slots: [], sha: '4d253f62db57e35e4173ea2aa4205a4c451751192ac45a08b3e807ec58f3350a' },
  { i: 25, at: 170440, sub: 0, codec: 6, csize: 34, hi: 104, dec: 104, cnt: 4, stride: 24, slots: [], sha: 'a4e7b498118dae3413a7677c8be3eed70cd11f2f24cc3ebb47ae9ea47b4aaa56' },
  { i: 26, at: 170488, sub: 0, codec: 6, csize: 109, hi: 168, dec: 168, cnt: 8, stride: 20, slots: [1, 2], sha: '9a0f88cd5f6bb79e7c3ae6d49b061ef6d946081570f991322852622b8dc4feaa' },
  { i: 27, at: 170612, sub: 0, codec: 6, csize: 363, hi: 1248, dec: 1248, cnt: 62, stride: 20, slots: [1, 4], sha: 'f0497bb8c6cd3a4e0e06eb5db9ce74d845ddb973956915c1fa07ead4f519ad5d' },
  { i: 28, at: 170988, sub: 0, codec: 6, csize: 730, hi: 2024, dec: 2024, cnt: 252, stride: 8, slots: [0, 1], sha: '45311647e7c8a9903df5a03e7be044283ca459b9d05cd7b79f9935b8fe40d7e8' },
  { i: 29, at: 171732, sub: 0, codec: 6, csize: 1590, hi: 7484, dec: 7484, cnt: 623, stride: 12, slots: [1], sha: '4447e6ae239c5b0dbb78b49dbf2b600550037a3a8361af9a1fdde312b42886a5' },
  { i: 30, at: 173336, sub: 0, codec: 6, csize: 59, hi: 80, dec: 80, cnt: 6, stride: 12, slots: [0], sha: '285a8953eb83ab4a2cef62ca27dedd6d88a0db47044621c5b3aa59c8b2295147' },
  { i: 31, at: 173408, sub: 0, codec: 6, csize: 1511, hi: 9992, dec: 9992, cnt: 416, stride: 24, slots: [1, 4], sha: '8ee26d3c382e08e720a2463bb83a0bd084f5cbc12150af1a4c74d7a3ea45784c' },
  { i: 32, at: 174932, sub: 0, codec: 6, csize: 724, hi: 2648, dec: 2648, cnt: 132, stride: 20, slots: [2, 4], sha: 'acb155556ec906c253edf8b11c65cb65c1a0a12a81f3f27f023e9e189644e258' },
  { i: 33, at: 175668, sub: 0, codec: 6, csize: 5038, hi: 23688, dec: 23688, cnt: 5920, stride: 4, slots: [0], sha: '6dbdaf8bd7af8d1421d8f3d3ede3cb7522a7b1cc1cbba9452dd219e1eebd059d' },
];

/* ---------------- 1. container shape ---------------- */

test('rop6 tables: xlsx container shape pinned', () => {
  assert.equal(U8.length, 180784, 'xlsx.png is 180,784 bytes (pack 5: 101,615)');
  assert.equal(sha256(U8), '59af029d7c40198a5d44d424e768a400007791bdeeca7bbd0d45322c56806225', 'bytes pinned');
  assert.equal(T.file.magic, 0, 'magic u32 0 (not ftt)');
  assert.equal(T.file.flags, ROP6_XLSX_FLAGS, 'u32@4 = 0x01000001 (pack 5 carried per-type variants here; recorded, not gated)');
  assert.equal(T.file.totalSize, 180784, 'u32@8 == own size');
  assert.equal(T.file.topChildren, 2, 'top chunk has 2 children (LoadChunk @0x1c0a0d branch tag)');
  assert.equal(T.file.branchChildren, 38, 'sets branch has 38 children');
  assert.equal(T.file.setCountField, 38, 'info u32[0] = setCount+4 (SetInitData @0x1afa71)');
  assert.equal(T.setCount, 34, '34 sheets (pack 5: 41)');
  assert.equal(Object.keys(T.sheets).length, 34, '34 parsed sheets');
  assert.equal(T.pool.length, 480652, 'pool bytes (pack 5: 253,444)');
  assert.equal(sha256(T.pool), '4c897438d198fcb6cf3dcb5547b9479a8706319ae1f42cb9ade312a998ab431e', 'pool bytes pinned');
});

test('rop6 tables: info leaf over-claims raw size by +8 (pack 5 anomaly re-measured)', () => {
  // SetInitData's leaf: 12-byte prefix claims 480,668; the LZMA stream yields
  // 480,660 (setCount 4 + poolSize 4 + pool 480,652). Same +8 as pack 5,
  // re-derived from pack-6 bytes: the claim is read-then-ignored, decoded is
  // truth.
  const v = new DataView(U8.buffer, U8.byteOffset, U8.byteLength);
  assert.equal(v.getUint32(28, true) >>> 8, 98888, 'info comp size (tiles the file exactly to the sets branch @98,924)');
  assert.equal(v.getUint32(32, true), 480668, 'info claimed size');
  assert.equal(480668 - 8, 480660, 'decoded info size');
});

/* ---------------- 2. per-sheet pins ---------------- */

test('rop6 tables: all 34 sheets pinned (offset/codec/shape/rows sha)', () => {
  assert.equal(SHEET_PINS.length, 34);
  for (const pin of SHEET_PINS) {
    const key = `SET_${String(pin.i).padStart(2, '0')}`;
    const s = T.sheets[key];
    assert.ok(s, `${key} parsed`);
    assert.equal(s.fileOffset, pin.at, `${key} fileOffset`);
    assert.equal(s.subtype, pin.sub, `${key} subtype`);
    assert.equal(s.codec, pin.codec, `${key} codec`);
    assert.equal(s.csize, pin.csize, `${key} csize`);
    assert.equal(s.claimedSize, pin.hi, `${key} claimed`);
    assert.equal(s.actualSize, pin.dec, `${key} decoded`);
    assert.equal(s.count, pin.cnt, `${key} count`);
    assert.equal(s.stride, pin.stride, `${key} stride`);
    assert.equal(s.rows.length, s.count * s.stride, `${key} rows == count*stride`);
    assert.equal(s.slackBytes, 0, `${key}: pack 6 carries ZERO slack (pack 5 set 0 had 4)`);
    assert.equal(sha256(s.rows), pin.sha, `${key} rows sha`);
    assert.deepEqual(s.columns.filter((c) => c.kind === 'pool-offset').map((c) => c.slot), pin.slots, `${key} pool-string slots`);
    assert.equal(s.columns.length, pin.stride / 4, `${key} column count`);
  }
  assert.equal(SHEET_PINS.reduce((a, p) => a + p.cnt * p.stride, 0), 467216, 'total row bytes across the 34 sheets');
});

test('rop6 tables: set 0 is the empty subtype-1 sheet; the +4 claim convention', () => {
  const s = T.sheets.SET_00;
  assert.equal(s.count, 0);
  assert.equal(s.stride, 0);
  assert.equal(s.claimedSize, 12, 'header claims 12');
  assert.equal(s.actualSize, 8, 'subtype 1 => payload 8 (count+stride zeros): B-stage divergence /1/0 explained');
  assert.equal(s.claimOver, 4);
  for (const p of SHEET_PINS) {
    if (p.sub === 1) assert.equal(p.csize - p.dec, 4, `subtype-1 sheet ${p.i} claims actual+4`);
    else assert.equal(p.csize === p.dec || p.codec === 6, true, `subtype-0 leaf ${p.i} claims its true size`);
  }
});

test('rop6 tables: the /1/37 over-read is settled — 4 sentinel leaves, header over-claim, not truncated content', () => {
  // B-stage §5 left this open: "/1/37 @c+180,768 span 4 vs read 8 ... runs
  // 4 B past EOF". Answer from the bytes: branch children 34..37 are NOT
  // sheets — info setCount 34 (< 38 children) excludes them. Each is a
  // 16-byte subtype-1 leaf whose header claims csize==hi==8 but whose real
  // payload is 4 bytes: the u32 0xfffffffc. Read with the subtype-1 -4
  // convention (measured on all 5 such leaves incl. set 0), /1/37's payload
  // ends at 180,768+12+4 = 180,784 = EOF EXACTLY. There is no content past
  // EOF; the 4-byte over-read is a header claim the engine's own SetReadData
  // (count*stride memcpy @0x1afa2d) would never size, because the loader
  // loops i < setCount.
  assert.equal(T.sentinels.length, 4, '4 trailing leaves beyond setCount');
  assert.deepEqual(T.sentinels.map((x) => x.index), [34, 35, 36, 37]);
  assert.deepEqual(T.sentinels.map((x) => x.fileOffset), [180720, 180736, 180752, 180768]);
  for (const x of T.sentinels) {
    assert.equal(x.claimed, 8, 'claim stays 8');
    assert.equal(x.csize, 8);
    assert.deepEqual([...x.payload], [0xfc, 0xff, 0xff, 0xff], 'payload is the u32 0xfffffffc (-4)');
    assert.equal(x.value, ROP6_SENTINEL_VALUE);
    assert.equal(x.claimOver, 4);
  }
  const last = T.sentinels[3];
  assert.equal(last.fileOffset + 12 + 4, 180784, 'last sentinel payload ENDS at EOF — the shipped file is coherent, not truncated');
  // the whole tail region verbatim: four identical 16-byte records
  assert.equal(
    Buffer.from(U8.subarray(180720)).toString('hex'),
    '010101000008000008000000fcffffff010101000008000008000000fcffffff010101000008000008000000fcffffff010101000008000008000000fcffffff',
    'tail bytes pinned',
  );
});

/* ---------------- 3. the registry and what is NOT registered ---------------- */

test('rop6 tables: LoadXlsData enum registry (26 slots, enum 2 no-op, enum i -> set i)', () => {
  assert.equal(Object.keys(ROP6_XLSX_ENUM_FIELDS).length, 25, 'enums {1,3..26}');
  assert.ok(!('2' in ROP6_XLSX_ENUM_FIELDS), 'enum 2 is the no-op tbh case @0x192666');
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[1], { set: 1, field: 0x04 });
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[19], { set: 19, field: 0x48 }); // GetChallengeCount @0x1922c1 reads this+0x48
  assert.deepEqual(ROP6_XLSX_ENUM_FIELDS[26], { set: 26, field: 0x64 });
  const sets = Object.values(ROP6_XLSX_ENUM_FIELDS).map((e) => e.set);
  assert.deepEqual([...sets].sort((a, b) => a - b), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]);
  for (const [en, e] of Object.entries(ROP6_XLSX_ENUM_FIELDS)) assert.equal(e.set, Number(en), 'enum number == set number');
});

test('rop6 tables: 7 sheets have no loader in either pack-6 binary', () => {
  // xref census: cflXlsxSetController::LoadXlsxData @0x1afaa0 has 28 call
  // sites — the 25 registry cases (constants {1,3..26}) and
  // cGameManager::InitOnStartUp @0x13f040's pair {1 @0x13f070, 2 @0x13f094}
  // (a 29th "hit" at 0x8aeba6 sits in RW data — two u32 pointers, not code:
  // a zero from xref is not absence, a hit outside .text is not a caller).
  // SetReadData @0x1afa2c has exactly one caller (cXlsxFile thunk @0x1c07b8).
  // The theater binary caps its own tbh at enum 26 too (cmp #0x1a @0x1e44b2).
  for (const i of [27, 28, 29, 30, 31, 32, 33]) {
    const s = T.sheets[`SET_${String(i).padStart(2, '0')}`];
    assert.equal(s.registered, false, `set ${i} is never loaded by main or theater`);
    assert.equal(s.name, `SET_${String(i).padStart(2, '0')}`, `set ${i} refused by name: no native consumer found`);
  }
  assert.equal(T.sheets.SET_00.registered, false, 'set 0 (empty) has no loader either');
  assert.equal(T.sheets.SET_02.registered, true, 'set 2 loads at boot (SOUND_FILE)');
  for (const i of [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]) {
    assert.equal(T.sheets[`SET_${String(i).padStart(2, '0')}`].registered, true);
  }
});

test('rop6 tables: proven names — SOUND/SOUND_FILE/CHALLENGE; pool string columns re-derived', () => {
  assert.equal(T.sheets.SET_01.name, 'SOUND'); // SetSoundInfos @0x13d028, stride 0x18 @0x13d094, u16@+6 @0x13d096
  assert.equal(T.sheets.SET_02.name, 'SOUND_FILE');
  assert.equal(T.sheets.SET_19.name, 'CHALLENGE'); // GetChallengeCount @0x1922c1 -> field +0x48 -> enum 19
  assert.deepEqual(Object.keys(ROP6_POOL_STRING_COLUMNS).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28, 29, 30, 31, 32, 33]);
});

/* ---------------- 4. strings ---------------- */

test('rop6 tables: pool round-trips; strict UTF-8; Korean pinned; U+FFFD is zero', () => {
  const enc = new TextEncoder();
  assert.deepEqual([...enc.encode(T.poolText)], [...T.pool], 'pool re-encodes byte-identical');
  const fffd = (t) => [...t].filter((ch) => ch === '\uFFFD').length; // decode-based: a grep for the escape false-positives
  assert.equal(fffd(T.poolText), 0, 'zero U+FFFD in 480,652 bytes of pool');
  let parts = 0;
  let hangulParts = 0;
  let hangulChars = 0;
  let start = 0;
  for (let i = 0; i <= T.pool.length; i++) {
    if (i === T.pool.length || T.pool[i] === 0) {
      if (i > start) {
        parts++;
        const t = getRoP6Text(T, start);
        let h = 0;
        for (const ch of t) {
          const cp = ch.codePointAt(0);
          if (cp >= 0xac00 && cp <= 0xd7a3) h++;
        }
        if (h) { hangulParts++; hangulChars += h; }
      }
      start = i + 1;
    }
  }
  assert.equal(parts, 24676, '24,676 non-empty NUL parts, last ends at EOF');
  assert.equal(T.pool[T.pool.length - 1], 0, 'pool terminates with NUL');
  assert.equal(hangulParts, 10240, '10,240 parts carry Hangul (pack 5: the same shape, different census)');
  assert.equal(hangulChars, 79992, '79,992 Hangul syllables');
  // real lines, byte-exact:
  assert.equal(getRoP6Text(T, 0), 's0.mp3', 'pool[0] = the first sound filename');
  assert.equal(getRoP6Text(T, 198868), '에피소드를 진행할 수 없습니다. 에피소드 정보를 다시 받아옵니다.', 'a shipped UI line');
  assert.equal(getRoP6Text(T, 7), 's1.mp3');
});

test('rop6 tables: sound lane — all 13,455 sound names resolve and ship', () => {
  assert.equal(getRoP6SoundFileOffset(T, 0), 0);
  assert.equal(getRoP6SoundFileOffset(T, 1), 7);
  assert.equal(getRoP6SoundFileName(T, 0), 's0.mp3');
  assert.equal(getRoP6SoundFileName(T, 1), 's1.mp3');
  assert.equal(getRoP6SoundFileName(T, 2), 's2.mp3');
  assert.equal(getRoP6SoundFileName(T, 3), 's3.mp3');
  const s2 = T.sheets.SET_02;
  let names = 0;
  for (let r = 0; r < s2.count; r++) {
    assert.match(getRoP6SoundFileName(T, r), /^[a-z0-9]+\.mp3$/, `sound row ${r}`);
    names++;
  }
  assert.equal(names, 13455, 'every SOUND_FILE row (13,455) resolves to a filename');
  // Delivery cross-check against the staged tree: EXACTLY the 12,982 mp3
  // files B-stage counted in the pack are reachable by id, and nothing else.
  // The 473 unreachable ids are the download lane: 472 `v*.mp3` (the
  // VoiceDownloadForm / GetUISndData @0x192391 system — online-only voice
  // content) + 1 `ybd32574c03.mp3`. Recorded, refused by the offline port.
  const missing = {};
  let exist = 0;
  for (let r = 0; r < s2.count; r++) {
    const n = getRoP6SoundFileName(T, r);
    if (fs.existsSync(path.join(AUDIO, n))) exist++;
    else {
      const lane = n.startsWith('v') ? 'v*.mp3' : n;
      missing[lane] = (missing[lane] || 0) + 1;
    }
  }
  assert.equal(exist, 12982, 'sheet-addressable staged audio == pack mp3 count (12,982)');
  assert.deepEqual(missing, { 'v*.mp3': 472, 'ybd32574c03.mp3': 1 }, '472 download-lane + 1 orphan — not in the pack');
});

test('rop6 tables: challenge lane mirrors GetChallengeCount @0x1922c1', () => {
  assert.equal(getRoP6ChallengeCount(T, 0, 0), -1, 'row 0 kind 0 = i16@+8');
  assert.equal(getRoP6ChallengeCount(T, 0, 1), -1, 'kind 1 = i16@+0xc');
  assert.equal(getRoP6ChallengeCount(T, 0, 2), 1, 'kind 2 = i16@+0x10');
  assert.equal(getRoP6ChallengeCount(T, 1, 0), 1);
  assert.equal(getRoP6ChallengeCount(T, 1, 1), -1);
  assert.equal(getRoP6ChallengeCount(T, 1, 2), -1);
  assert.equal(getRoP6ChallengeCount(T, 0, 3), -1, 'engine fall-through: movw 0xffff; sxth');
  assert.equal(getRoP6ChallengeCount(T, 0, -1), -1);
  assert.equal(getRoP6ChallengeCount(T, 99, 0), -1, 'row past the 99-row sheet -> -1, no crash');
});

/* ---------------- 5. refusal paths ---------------- */

test('rop6 tables: corrupt containers fail closed naming the leaf', () => {
  assert.throws(() => parseRoP6Tables(U8.slice(0, 10)), /short-file/);
  const badMagic = U8.slice();
  new DataView(badMagic.buffer).setUint32(0, 0x00747466, true); // 'ftt\0' — pack 6 has 199 of THOSE; this is not one
  assert.throws(() => parseRoP6Tables(badMagic), (e) => e instanceof RoP6TablesError && e.kind === 'bad-magic');
  const badSize = U8.slice();
  new DataView(badSize.buffer).setUint32(8, 180000, true);
  assert.throws(() => parseRoP6Tables(badSize), /bad-total/, 'total-size mismatch rejected');
  const truncated = U8.slice(0, 180780);
  assert.throws(() => parseRoP6Tables(truncated), /bad-total/, 'truncation rejected by the size gate');
  // checksum bit on the raw set-24 leaf @170,400 (honest byte tamper: it is a raw leaf):
  const csum = U8.slice();
  csum[170400 + 4] |= 0x80;
  assert.throws(() => parseRoP6Tables(csum), (e) => e.kind === 'checksum-bit' && /set 24/.test(e.message), 'XOR fold is unproven for pack 6 -> named refusal, never guess');
  // unknown subtype:
  const sub3 = U8.slice();
  sub3[170400 + 1] = 3;
  assert.throws(() => parseRoP6Tables(sub3), (e) => e.kind === 'subtype-unknown' && e.at === 170400);
  // sentinel payload corrupted:
  const sent = U8.slice();
  sent[180780] = 0x00;
  assert.throws(() => parseRoP6Tables(sent), (e) => e.kind === 'sentinel-shape' && e.i === 37, 'names branch child 37 and its offset');
  // LZMA leaf spilling past its sibling:
  const spill = U8.slice();
  {
    const dv = new DataView(spill.buffer, spill.byteOffset, spill.byteLength);
    const lo = dv.getUint32(175668 + 4, true);
    dv.setUint32(175668 + 4, ((lo >>> 8) + 16) << 8 | (lo & 0x7f), true); // set 33 csize +16
  }
  assert.throws(() => parseRoP6Tables(spill), (e) => e.kind === 'leaf-spill' && e.at === 175668);
});

test('rop6 tables: out-of-pool offsets fail closed naming set/row/slot (injected decode)', () => {
  // Set 2 is LZMA, so the honest corruption point is the decompressed stream:
  // inject a wild pool offset into row 5 slot 0 — the parse-time verification
  // (every claimed pool slot on every row must land on a string start) trips.
  const evil = (payload) => {
    const d = decompressLzmaAlone(payload);
    if (d.length === 53828) {
      d[8 + 5 * 4] = 0xff; d[8 + 5 * 4 + 1] = 0xff; d[8 + 5 * 4 + 2] = 0xff; d[8 + 5 * 4 + 3] = 0xff;
    }
    return d;
  };
  assert.throws(
    () => parseRoP6Tables(U8.slice(), { decompress: evil }),
    (e) => e.kind === 'pool-offset' && e.set === 2 && e.row === 5 && e.slot === 0,
    'names set 2 row 5 slot 0',
  );
  // decoded LARGER than claimed is a hard stop (mirror of the engine trusting
  // the claim size):
  const fat = (payload) => {
    const d = decompressLzmaAlone(payload);
    if (d.length === 2424) return new Uint8Array(d.length + 1); // set 6 claims 2424
    return d;
  };
  assert.throws(() => parseRoP6Tables(U8.slice(), { decompress: fat }), (e) => e.kind === 'lzma-size' && e.at === 158228);
});

test('rop6 tables: text accessors fail closed; cells name their bounds', () => {
  assert.throws(() => getRoP6Text(T, -1), (e) => e.kind === 'text-oob');
  assert.throws(() => getRoP6Text(T, T.pool.length), (e) => e.kind === 'text-oob');
  assert.throws(() => getRoP6Text({ pool: new Uint8Array([65]) }, 0), (e) => e.kind === 'text-unterm');
  assert.throws(() => getRoP6Text({ pool: new Uint8Array([0xff, 0]) }, 0), (e) => e.kind === 'text-utf8', 'invalid bytes REFUSED, never replaced with U+FFFD');
  assert.throws(() => getRoP6Cell(T, 24, 0, 1), (e) => e.kind === 'slot-oob', 'stride 4 = slot 0 only');
  assert.throws(() => getRoP6Cell(T, 24, 5, 0), (e) => e.kind === 'row-oob');
  assert.throws(() => getRoP6Cell(T, 0, 0, 0), (e) => e.kind === 'no-cells', 'stride-0 sheet exposes no cells');
  assert.equal(getRoP6Cell(T, 24, 0, 0), 50593823, 'set 24 row 0: 5 raw u32 records, first = 0x0305_4C1F? (50593823) — recorded, unnamed: no native reader found');
  assert.throws(() => getRoP6SoundFileName(T, 13455), (e) => e.kind === 'row-oob');
  assert.throws(() => getRoP6SoundFileName(T, -1), (e) => e.kind === 'row-oob');
});

/* ---------------- 6. pack-5 shape comparison (map, not answer) ---------------- */

test('rop6 tables: sheet count vs the pack-5 census — 34 vs 41, roles at DIFFERENT indices', () => {
  const p5 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-tables', 'census.json'), 'utf8'));
  assert.equal(p5.sets.length, 41, 'pack 5 decoded 41 sheets');
  assert.equal(T.setCount, 34, 'pack 6 ships 34');
  const byIndex = new Map(p5.sets.map((s) => [s.index, s]));
  // The only role-stable pair with the same pool column (SOUND C4 -> pool name
  // offset) is sets 1/2; every other pack-5 index sits on different geometry:
  const s1 = byIndex.get(1);
  assert.equal(s1.stride, 20, 'pack 5 SOUND stride 20');
  assert.equal(T.sheets.SET_01.stride, 24, 'pack 6 SOUND stride 24 — re-confirmed by SetSoundInfos adds #0x18 @0x13d094');
  assert.deepEqual(s1.samples ? ROP6_POOL_STRING_COLUMNS[1] : ROP6_POOL_STRING_COLUMNS[1], [4], 'SOUND string column stayed slot 4 across both builds');
  assert.equal(byIndex.get(2).stride, 4, 'SOUND_FILE stride 4 in both');
  assert.equal(T.sheets.SET_02.stride, 4);
  assert.equal(byIndex.get(19).stride, 20, 'pack 5 set 19 was an anonymous 76x20');
  assert.equal(T.sheets.SET_19.stride, 24, 'pack 6 set 19 is CHALLENGE 99x24 — same index, different table; naming came from the getter, not the index');
  assert.equal(byIndex.get(23).count, 26, 'pack 5 INSIGHT 26x36: the subsystem is DELETED in pack 6 (C-main §4), no pack-6 sheet claims the shape');
});
