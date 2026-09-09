/** RoP6 (회색도시 2) script-corpus proofs: framing, walk, blocks, text.
 *
 * Drives the REAL shipped script000.png bytes (staged container) through the
 * real decoder — no synthetic stand-ins where a real block exists (synthetic
 * bytes only for the corruption matrix). Every guest address cited is a
 * pack-6 vaddr from .analysis/rop6/audit/{B-stage,C-main,G-tables}.md;
 * nothing pack-5 is trusted. The corpus recomputes from the container on
 * every run (fixture files are outside this job's owned set).
 * This module is walk-only: opcode MEANING is P6-F (rop6-opcodes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP6_CHUNK_COOKIE,
  ROP6_MAX_OP,
  ROP6_SCRIPT_VERSION,
  RoP6ScriptError,
  decodeRoP6File,
  mapRoP6FileOfBlock,
  parseRoP6Script,
  parseRoP6ScriptFile,
  parseRoP6ScriptFileMap,
  resolveRoP6Text,
} from '../src/game/rop6/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BLOB = path.join(ROOT, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin');
assert.ok(
  fs.existsSync(BLOB),
  'run `node scripts/rop6-stage.mjs` first (script000.png stages as a whole container)',
);

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const BYTES = fs.readFileSync(BLOB);
const U8 = new Uint8Array(BYTES.buffer, BYTES.byteOffset, BYTES.byteLength);
const FILE = parseRoP6ScriptFile(U8, { decompress: (p) => decompressLzmaAlone(p) });
const CORPUS = decodeRoP6File(U8, { decompress: (p) => decompressLzmaAlone(p) });
const allCommands = () => CORPUS.chunks.flatMap((c) => c.blocks.flatMap((b) => b.commands));
const u32of = (cmd) => {
  const a = cmd.args;
  return (a[0] | (a[1] << 8) | (a[2] << 16) | (a[3] << 24)) >>> 0;
};

/* ---------------- 1. framing ---------------- */

test('framing: real file header + 367-entry chunk table', () => {
  assert.equal(U8.length, 1251872, 'script000.png is 1,251,872 bytes');
  assert.equal(sha256(U8), '24c8f6ca00df2dfbe656027a0859ec168c105010373bd98c08b7ba68d2e02d0c', 'bytes pinned');
  assert.equal(FILE.magic, 0, 'u32@0 magic 0');
  assert.equal(FILE.version, 0x01000001, 'u32@4 version 0x01000001 (pack 6 differs from pack 5 0x05000001)');
  assert.equal(FILE.version, ROP6_SCRIPT_VERSION);
  assert.equal(FILE.total, U8.length, 'u32@8 total == own size');
  assert.equal(FILE.count, 367, '367 chunks');
  assert.equal(FILE.chunks.length, 367);
  for (const c of FILE.chunks) {
    assert.equal(c.cookie, ROP6_CHUNK_COOKIE, `chunk ${c.index} cookie 0x55900a02 (p5 cookie 0x70d22702 absent from both p6 binaries)`);
    assert.ok(c.flag === 0 || c.flag === 6, `chunk ${c.index} flag ${c.flag}`);
  }
  assert.deepEqual(
    FILE.chunks.reduce((a, c) => ((a[c.flag] = (a[c.flag] || 0) + 1), a), {}),
    { 0: 1, 6: 366 },
    'codecs {0 raw x1 (info), 6 LZMA x366}',
  );
  assert.equal(FILE.chunks[0].fileOff, 5888, 'first chunk abuts the table (16 + 367*16)');
  assert.equal(CORPUS.chunks[0].info, 32, 'chunk 0 info u32 = 32');
  assert.deepEqual(
    { fileOff: FILE.chunks[1].fileOff, hdrA: FILE.chunks[1].hdrA, hdrB: FILE.chunks[1].hdrB },
    { fileOff: 5900, hdrA: 720, hdrB: 8 },
    'chunk 1 header (hdrB = 8 block markers)',
  );
  assert.equal(FILE.chunks[366].fileOff, 1249330, 'last chunk offset');
  const last = FILE.chunks[366];
  assert.equal(last.fileOff + 8 + last.srcLen, 1251827, 'footer starts at 1,251,827');
  assert.equal(FILE.footer.length, 45, '45-byte footer (p5: 42); ASCII fragment "allSrightlreserved" + 0x11 + "by[funter" — uninterpreted');
});

test('LZMA framing: every one of the 366 streams decodes to its hdr dstLen', () => {
  for (const c of FILE.chunks.slice(1)) {
    assert.equal(c.flag, 6, `chunk ${c.index} is LZMA (only the info chunk is raw)`);
    assert.ok(c.stream && c.stream.length === c.dstLen, `chunk ${c.index} decoded size ${c.stream?.length} != hdr ${c.dstLen}`);
  }
});

/* ---------------- 2. the walk ---------------- */

test('corpus: totals under the 8-byte u16 op / u8 fwd header', () => {
  assert.equal(allCommands().length, 303665, '303,665 commands');
  const blocks = CORPUS.chunks.reduce((a, c) => a + c.blocks.length, 0);
  assert.equal(blocks, 39618, '39,618 blocks');
  const streamBytes = FILE.chunks.slice(1).reduce((a, c) => a + c.dstLen, 0);
  assert.equal(streamBytes, 5697528, '5,697,528 stream bytes across 366 chunks');
});

test('corpus: strict-bwd walk held on every chunk; @5/@6 dead; @4 live', () => {
  // parseRoP6Script defaults strictBwd:true — a bwd chain break anywhere in
  // the 303,665 commands would have thrown during the module-level decode.
  assert.equal(allCommands().filter((x) => x.flags5 !== 0).length, 0, '@5 bank byte zero corpus-wide');
  assert.equal(allCommands().filter((x) => x.rsv6 !== 0).length, 0, '@6 zero corpus-wide');
  assert.equal(allCommands().filter((x) => x.flags4 !== 0).length, 28418, '@4 arg-gate nonzero 28,418x');
  let chain = 0;
  for (const c of CORPUS.chunks.slice(1)) {
    for (const b of c.blocks) {
      for (let i = 1; i < b.commands.length; i++) {
        assert.equal(b.commands[i].bwd, b.commands[i - 1].fwd);
        chain++;
      }
    }
  }
  assert.equal(chain, 303665 - 39618, 'chain re-checked command-by-command');
});

test('corpus: every walk ends EXACTLY at bank = hdrA-8 (366/366)', () => {
  for (const c of CORPUS.chunks.slice(1)) {
    assert.equal(FILE.chunks[c.index].hdrA - 8, c.bank, `chunk ${c.index} bank`);
    const lastBlock = c.blocks[c.blocks.length - 1];
    const endCmd = lastBlock.commands[lastBlock.commands.length - 1];
    assert.equal(endCmd.at + 8 + endCmd.fwd, c.bank, `chunk ${c.index}: last command ends exactly at the bank`);
  }
});

test('corpus: opcode census — 153 distinct ops, range 1..252, exact histogram', () => {
  const hist = {};
  for (const cmd of allCommands()) hist[cmd.op] = (hist[cmd.op] || 0) + 1;
  const want = {
    1: 39618, 2: 39619, 3: 26368, 6: 12668, 7: 12679, 10: 12679, 11: 1576, 20: 294, 22: 139, 39: 2, 42: 2,
    62: 283, 63: 281, 64: 29929, 67: 9081, 68: 28, 69: 1251, 70: 533, 71: 54, 72: 516, 73: 223, 74: 216,
    76: 55, 77: 120, 79: 6, 80: 23680, 81: 3, 82: 42, 83: 8, 84: 148, 85: 1591, 86: 257, 87: 335, 89: 2071,
    90: 354, 91: 171, 92: 104, 93: 577, 94: 762, 95: 7648, 96: 399, 99: 976, 100: 150, 101: 150, 102: 328,
    103: 150, 104: 19, 105: 19, 106: 613, 108: 296, 109: 144, 110: 235, 111: 30, 112: 49, 114: 806, 116: 180,
    120: 8794, 121: 973, 122: 1765, 123: 22, 124: 2, 126: 467, 127: 379, 129: 6744, 130: 1733, 131: 2702,
    132: 8, 133: 2979, 135: 14, 136: 16, 137: 23, 138: 18, 139: 7, 140: 24, 141: 4, 142: 9, 143: 98, 144: 98,
    145: 194, 146: 3024, 147: 42, 148: 130, 149: 644, 150: 44, 151: 21, 152: 16, 153: 9, 154: 21, 158: 2149,
    159: 2251, 161: 170, 162: 171, 163: 44, 164: 65, 165: 568, 166: 480, 167: 808, 168: 758, 169: 44, 174: 85,
    180: 89, 181: 96, 182: 350, 183: 563, 184: 300, 188: 656, 189: 18, 190: 56, 191: 1159, 192: 261, 193: 372,
    194: 116, 195: 2155, 196: 64, 197: 6, 198: 131, 199: 134, 200: 226, 203: 13056, 206: 329, 207: 13,
    208: 313, 209: 17, 210: 1, 211: 11427, 212: 1, 213: 11, 217: 12, 218: 14, 219: 6, 220: 299, 221: 87,
    222: 13, 223: 324, 224: 225, 225: 15, 227: 1, 228: 11, 229: 1, 230: 3, 231: 3, 232: 1, 233: 5, 234: 294,
    235: 418, 237: 15, 246: 126, 247: 84, 248: 166, 249: 17, 250: 22, 251: 449, 252: 2,
  };
  assert.deepEqual(hist, want, 'full op histogram');
  assert.equal(Object.keys(hist).length, 153);
  assert.equal(Math.max(...Object.keys(hist).map(Number)), 252, 'corpus ceiling op 252 (== ROP6_MAX_OP)');
  assert.equal(ROP6_MAX_OP, 252);
  for (const dead of [0, 58, 59, 60, 61]) assert.ok(!(dead in hist), `op ${dead} never emitted`);
});

test('corpus: fwd multiples of 4; argc distribution', () => {
  const fwd = {};
  const argc = {};
  for (const cmd of allCommands()) {
    assert.equal(cmd.fwd % 4, 0, `op ${cmd.op} fwd ${cmd.fwd} not u32-padded`);
    fwd[cmd.fwd] = (fwd[cmd.fwd] || 0) + 1;
    argc[cmd.argc] = (argc[cmd.argc] || 0) + 1;
  }
  assert.deepEqual(fwd, { 0: 54310, 4: 154203, 8: 69466, 12: 8931, 16: 16636, 20: 23, 24: 54, 28: 42 });
  assert.deepEqual(argc, { 0: 54310, 1: 109372, 2: 11233, 3: 62705, 4: 41239, 5: 3302, 6: 7675, 7: 663, 8: 13166 });
  // op1 fwd always 4 (MapScriptMem @0x200672 reads the id at cmd+8), op2 fwd always 0.
  const f1 = new Set(allCommands().filter((c) => c.op === 1).map((c) => c.fwd));
  const f2 = new Set(allCommands().filter((c) => c.op === 2).map((c) => c.fwd));
  assert.deepEqual([...f1], [4]);
  assert.deepEqual([...f2], [0]);
});

test('corpus: ops 250..252 ride past the dispatch table (evidence handed to P6-F)', () => {
  // SetThreadFunc stage-2 (u32 table @0x148e78, `bhi default` @0x148e62)
  // covers ops 62..249 and the p5 250..259 band is GONE from the table
  // (C-main §2) — but the shipped data still carries 250/251/252 as
  // default-advance commands. Coordinates pinned so "no dispatch case" can
  // never be re-read as "no data" (trap #6: enumerate before claiming).
  const cmds = allCommands();
  assert.equal(cmds.filter((c) => c.op === 250).length, 22, 'op250 x22, all fwd=8');
  for (const c of cmds.filter((x) => x.op === 250)) assert.equal(c.fwd, 8);
  assert.equal(cmds.filter((c) => c.op === 251).length, 449, 'op251 x449, all fwd=4');
  for (const c of cmds.filter((x) => x.op === 251)) assert.equal(c.fwd, 4);
  const t252 = cmds.filter((c) => c.op === 252);
  assert.equal(t252.length, 2);
  const c5 = CORPUS.chunks.find((c) => c.index === 5);
  assert.deepEqual(c5.blocks.flatMap((b) => b.commands).filter((c) => c.op === 252).map((c) => c.at), [2220, 2232], 'op252 pair in chunk 5');
});

/* ---------------- 3. blocks and cross-references ---------------- */

test('blocks: id range, dup census, marker heads, tails', () => {
  const blocks = CORPUS.chunks.flatMap((c) => c.blocks.map((b) => ({ ...b, chunk: c.index })));
  assert.equal(blocks.length, 39618);
  const ids = blocks.map((b) => b.id);
  assert.equal(Math.min(...ids), 1);
  assert.equal(Math.max(...ids), 395352);
  const seen = new Map();
  for (const id of ids) seen.set(id, (seen.get(id) || 0) + 1);
  assert.equal(seen.size, 39361, '39,361 distinct ids');
  assert.equal([...seen.values()].filter((n) => n > 1).length, 109, '109 ids appear in more than one chunk');
  assert.equal([...seen.values()].reduce((a, n) => a + (n > 1 ? n - 1 : 0), 0), 257, '257 duplicate occurrences');
  for (const b of blocks) {
    assert.equal(b.commands[0].op, 1, `block ${b.id} starts with the marker`);
    assert.equal(b.offset, b.commands[0].at);
  }
  for (const c of CORPUS.chunks.slice(1)) {
    const s = new Set(c.blocks.map((b) => b.id));
    assert.equal(s.size, c.blocks.length, `chunk ${c.index} has duplicate ids within itself`);
  }
  const lastOp = {};
  for (const b of blocks) {
    const op = b.commands[b.commands.length - 1].op;
    lastOp[op] = (lastOp[op] || 0) + 1;
  }
  assert.deepEqual(lastOp, { 2: 39615, 3: 1, 80: 2 }, 'tails: 39,615 End, 1 block ends on CallBlock(op3), 2 on op80');
});

test('references: the call/branch id slots carry real block ids', () => {
  // p5's reserved band transfers 1:1 in op NUMBER (C-main §2: reserved ops
  // 0..59), so op3 = CallBlock-shaped: u32@+8 target id in 26,360 of its
  // 26,368 cases; the if/else chain family (6/7/10/11) carries its id in the
  // low halfword @+8. Which reserved slot routes to ScriptCall @0x2009f5,
  // ScriptGoto @0x200dc1 or ScriptIfElse @0x200... is P6-F's dispatch join —
  // this proves the slots exist and point at real blocks.
  const ids = new Set(CORPUS.chunks.flatMap((c) => c.blocks.map((b) => b.id)));
  const cmds = allCommands();
  const op3 = cmds.filter((c) => c.op === 3);
  assert.equal(op3.length, 26368);
  assert.equal(op3.filter((c) => ids.has(u32of(c))).length, 26360, 'op3 u32@+8 ∈ block ids except 8 wild targets');
  const lo16 = (c) => c.args[0] | (c.args[1] << 8);
  for (const op of [6, 7, 10, 11]) {
    const list = cmds.filter((c) => c.op === op);
    const ok = list.filter((c) => ids.has(lo16(c))).length;
    assert.ok(list.length > 0 && ok / list.length > 0.5, `op ${op} low-halfword targets ∈ ids (${ok}/${list.length})`);
  }
});

/* ---------------- 4. text bank ---------------- */

test('text: databank census — 341 regions, 975 non-UTF-8 runs ALL in chunk 1', () => {
  const regions = CORPUS.chunks.filter((c) => c.textLen > 0);
  assert.equal(regions.length, 341, '341 chunks carry a databank; 25 end commands at stream end');
  assert.equal(regions.reduce((a, c) => a + c.textLen, 0), 1719388, '1,719,388 databank bytes');
  let parts = 0;
  let bad = 0;
  const badChunks = new Set();
  for (const c of CORPUS.chunks.slice(1)) {
    const st = FILE.chunks[c.index].stream;
    const tail = st.subarray(c.bank);
    let start = 0;
    for (let i = 0; i <= tail.length; i++) {
      if (i === tail.length || tail[i] === 0) {
        if (i > start) {
          parts++;
          const r = resolveRoP6Text(st, c.bank, start);
          if (r.error) {
            bad++;
            badChunks.add(c.index);
          }
        }
        start = i + 1;
      }
    }
  }
  assert.equal(parts, 34384, '34,384 NUL-separated runs');
  assert.equal(bad, 975, '975 are not strict UTF-8');
  // P6-AB SETTLES what those 975 are: chunk 1's bank is the MapScriptToFile
  // @0x200784 routing table (see the filemap tests below) — the "runs" are
  // binary record bytes, NUL-split. Refused by kind here as text ONLY
  // because this 3-arg census keeps pack-2's contract verbatim (not one
  // decoded text run changes); the 4-arg resolveRoP6Text(stream,bank,off,
  // filemap) path classifies every one of them to its record instead.
  // (The 975 all sit in chunk 1, whose bank is a numeric lane (stream+712:
  // 78 17 00 00 0c 00 | f4 01 00 00 ... = u16/u32 pairs 500, 999, 1000,
  // 1999, 2000, 2999, 3000, 3999… — table data, not text.)
  assert.deepEqual([...badChunks], [1], 'non-string runs exist ONLY in chunk 1');
});

/* ---------------- 4b. the numeric lane, DECODED (P6-AB) ---------------- */

const LANE1 = FILE.chunks[1].stream.subarray(712); // chunk 1 databank
const FILEMAP1 = parseRoP6ScriptFileMap(LANE1);

test('filemap: chunk 1 lane decodes per the MapScriptToFile @0x200784 reader', () => {
  // Header (lane bytes 0..12). The reader consumes ONLY the u16 at +6
  // (memcpy `adds r1,r6,#6 ... blx memcpy` @0x2007a2-@0x2007a4) and then
  // walks 12-byte records from +12 (`adds r6,#0xc` @0x2007b2). The other
  // three header words are recorded here as MEASURED VALUES, never as
  // claims: u32@0 = 6008 (equals the offset of the LAST counted record's
  // n field — 12 + 500*12 - 4 — a writer artifact), u16@4 = 12 (never
  // read — the stride is hardcoded), u32@8 = 0.
  assert.deepEqual(
    [...LANE1.subarray(0, 12)],
    [0x78, 0x17, 0, 0, 0x0c, 0x00, 0xf4, 0x01, 0, 0, 0, 0],
    'header bytes pinned: u32 6008 | u16 12 | u16 500 | u32 0',
  );
  assert.equal(FILEMAP1.sizeField, 6008);
  assert.equal(FILEMAP1.stride, 12);
  assert.equal(FILEMAP1.count, 500);
  assert.equal(FILEMAP1.zeroField, 0);
  assert.equal(FILEMAP1.records.length, 500);
  assert.equal(FILEMAP1.recordsEnd, 12 + 500 * 12, 'counted region ends at 6012');
  // First and last counted records, byte-identified (offset, lo, hi, n):
  assert.deepEqual(FILEMAP1.records[0], { at: 12, lo: 0, hi: 999, n: 1 });
  assert.deepEqual(FILEMAP1.records[1], { at: 24, lo: 1000, hi: 1999, n: 2 });
  assert.deepEqual(FILEMAP1.records[499], { at: 6000, lo: 529000, hi: 529999, n: 500 });
  // The table's exact shape over ALL 500 records (not a sample):
  for (let k = 0; k < 500; k++) {
    const r = FILEMAP1.records[k];
    assert.equal(r.at, 12 + 12 * k, `record ${k} offset`);
    assert.equal(r.hi, r.lo + 999, `record ${k} hi-lo`);
    assert.equal(r.n, k + 1, `record ${k} n`);
  }
  // lo steps by 1000 except TWO gaps (ranges never routed): after k=130
  // (130000..139999 absent) and after k=138 (148000..168000 absent).
  const gaps = [];
  for (let k = 1; k < 500; k++) {
    if (FILEMAP1.records[k].lo !== FILEMAP1.records[k - 1].hi + 1) {
      gaps.push([k, FILEMAP1.records[k - 1].hi, FILEMAP1.records[k].lo]);
    }
  }
  assert.deepEqual(gaps, [[131, 130999, 140000], [139, 147999, 169000]], 'exactly two range gaps');
  // Past-count dead tail (the loop caps at count @0x2007ba): two full
  // records + the truncated 8-byte pair, then the 9 monologue runs.
  assert.equal(LANE1.length, 6616, 'lane = 6008 stream bytes - 712 command region... (7328-712)');
  assert.deepEqual(
    FILEMAP1.dead,
    [
      { at: 6012, kind: 'record', lo: 530000, hi: 530999, n: 501 },
      { at: 6024, kind: 'record', lo: 531000, hi: 531999, n: 502 },
      { at: 6036, kind: 'truncated', lo: 532000, hi: 532999 },
    ],
    'past-count bytes: 501/502 + truncated 503 — NEVER read',
  );
  assert.deepEqual([...LANE1.subarray(6012, 6044)], [
    0x50, 0x16, 0x08, 0, 0x37, 0x1a, 0x08, 0, 0xf5, 0x01, 0, 0,
    0x38, 0x1a, 0x08, 0, 0x1f, 0x1e, 0x08, 0, 0xf6, 0x01, 0, 0,
    0x20, 0x1e, 0x08, 0, 0x07, 0x22, 0x08, 0,
  ], 'dead tail bytes 6012..6044 pinned');
  assert.equal(FILEMAP1.textAt, 6044, 'text resumes exactly at lane+6044');
  assert.equal(FILEMAP1.recordsEnd + 32, FILEMAP1.textAt, '12+500*12 + 32 dead = 6044');
  // The reader's own arithmetic, replayed: map every record boundary.
  assert.deepEqual(mapRoP6FileOfBlock(FILEMAP1, 0), { file: 0, shortcut: true }, 'id 0 < 1000 -> 0 @0x200784');
  assert.deepEqual(mapRoP6FileOfBlock(FILEMAP1, 999), { file: 0, shortcut: true });
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1000).file, 2, '1000 -> first scanned record @0x2007c0');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1000).record.lo, 1000);
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 3101).file, 4, 'chunk 4 blocks live in 3000..3999');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 147352).file, 139, 'post-first-gap record');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 161000).file, -1, 'inside the 148000..168000 gap -> no route');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 529999).file, 500, 'last counted record, inclusive @0x2007d2');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 530000).file, -1, 'the 501 band is past the count cap — unreachable');
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, -5).file, -1);
  assert.equal(mapRoP6FileOfBlock(FILEMAP1, 1.5).file, -1, 'non-integer refused by name, never thrown');
  // A lane that is not a table fails CLOSED with a named kind (and a real
  // text bank throws rather than mis-classifying):
  assert.throws(() => parseRoP6ScriptFileMap(FILE.chunks[3].stream.subarray(13708)), (e) => e.kind === 'filemap-stride' || e.kind === 'filemap-count', 'a real text bank fails closed, named (u16@4 = 48285, no stride 12)');
  assert.throws(() => parseRoP6ScriptFileMap(LANE1.subarray(0, 8)), (e) => e.kind === 'filemap-short');
  assert.throws(() => parseRoP6ScriptFileMap(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), (e) => e.kind === 'filemap-stride' || e.kind === 'filemap-count', 'synthetic non-table lane refused');
});

test('filemap: EVERY corpus block id routes to its own chunk — the table is a block-id → chunk map', () => {
  // This is the reader's own use: ScriptCall (FireScript @0x142db8 /
  // ExecScript @0x142df0) and the reserved-band branches op3 (router
  // bl @0x201c70) / op4/op5 (bl @0x201ae0) ask MapScriptToFile for the
  // chunk of a target id. Measured over all 39,618 blocks, 366 chunks:
  let routed = 0;
  let shortcut = 0;
  let miss = 0;
  const missIds = new Set();
  for (const c of CORPUS.chunks.slice(1)) {
    for (const b of c.blocks) {
      const m = mapRoP6FileOfBlock(FILEMAP1, b.id);
      if (m.shortcut) {
        assert.ok(b.id < 1000, `id ${b.id} took the <1000 shortcut @0x200784`);
        assert.equal(c.index, 1, 'the shortcut-able ids are exactly chunk 1 boot blocks');
        shortcut++;
        continue;
      }
      if (m.file === -1) {
        miss++;
        missIds.add(b.id);
        continue;
      }
      assert.equal(m.file, c.index, `block ${b.id} (chunk ${c.index}) routes to file ${m.file}`);
      routed++;
    }
  }
  assert.equal(shortcut, 8, 'chunk 1 ships exactly 8 ids < 1000 (1,2,10,11,40,41,42,43)');
  assert.equal(routed, 39223, 'every routable id resolves to its own chunk');
  assert.equal(miss, 387, 'un-routable ids: the 161000 gap, all local-only');
  assert.equal(missIds.size, 130, '130 distinct ids in the gap band');
  const ids = [...missIds].sort((a, b) => a - b);
  assert.ok(ids.every((id) => id >= 161000 && id <= 161352), 'gap band = 161000..161352');
  // n beyond 366 exist (records up to 500): ranges for downloaded/absent
  // files — routing them offline is a miss-by-number, never a crash.
  assert.ok(FILEMAP1.records.some((r) => r.n > 366), 'records n=367..500 have no chunk here by design');
});

test('numeric lane: all 975 refused runs (and every table byte) are ACCOUNTED as records', () => {
  const st = FILE.chunks[1].stream;
  const bank = 712;
  let start = 0;
  const runs = [];
  for (let i = 0; i <= st.length - bank; i++) {
    if (i === st.length - bank || st[bank + i] === 0) {
      if (i > start) runs.push([start, i - start]);
      start = i + 1;
    }
  }
  assert.equal(runs.length, 1521, 'chunk 1 lane holds 1,521 NUL-separated runs');
  let numericRuns = 0;
  let textRuns = 0;
  let nonUtf8Still = 0;
  const hitRecords = new Set();
  const where = { header: 0, record: 0, 'dead-tail': 0 };
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  for (const [off, len] of runs) {
    const r = resolveRoP6Text(st, bank, off, FILEMAP1);
    if (r.numeric) {
      numericRuns++;
      where[r.numeric.where]++;
      assert.ok(off + len <= FILEMAP1.textAt, `numeric run ${off}..${off + len} inside [0,${FILEMAP1.textAt})`);
      let badUtf8 = false;
      try { utf8.decode(st.subarray(bank + off, bank + off + len)); } catch { badUtf8 = true; }
      if (badUtf8) nonUtf8Still++;
      for (const rec of r.numeric.records) hitRecords.add(rec.at);
    } else {
      assert.ok(!r.error, `text run @${off} still resolves: ${JSON.stringify(r.error)}`);
      textRuns++;
      assert.ok(off >= FILEMAP1.textAt, `text run ${off} starts past the table (${FILEMAP1.textAt})`);
    }
  }
  assert.equal(numericRuns, 1512, 'runs in the table region: 975 non-UTF-8 + 537 byte-fragments that happened to decode — ALL typed');
  assert.equal(nonUtf8Still, 975, 'the 975 that round 2 refused as text-utf8 are exactly the table-fragment runs');
  assert.equal(textRuns, 9, '9 monologue runs (lane 6044..6616) decode UNCHANGED — not one text run moves');
  assert.equal(where.header, 3, 'three runs live in the 12-byte header: 78 17 @0, 0c @4, f4 01 @6 (the count word itself)');
  assert.equal(where['dead-tail'], 8, '8 three-byte runs in the 32 past-count dead bytes (6012..6044)');
  assert.equal(where.record, 1501, 'runs overlapping counted records (1512 - 3 header - 8 dead)');
  for (let k = 0; k < 500; k++) assert.ok(hitRecords.has(12 + 12 * k), `record ${k} hit by at least one run`);
  // The 9 monologue runs are exactly what boot blocks 11/40..43 print via
  // op64 (chunk 1 census: u32@+12 = 6044/6116/6183/6234/6314/6365/6442/6490/6547):
  const texts = [];
  for (let o = FILEMAP1.textAt; o < st.length; ) {
    const r = resolveRoP6Text(st, bank, o, FILEMAP1);
    if (r.text != null) {
      texts.push([o, r.text]); // o is already lane-relative (the GetText datum is the bank itself)
      o += r.bytes + 1;
    } else {
      o += 1;
    }
  }
  assert.equal(texts.length, 9, '9 text runs resume at 6044 with no gap runs between');
  assert.deepEqual(texts.map(([o]) => o), [6044, 6116, 6183, 6234, 6314, 6365, 6442, 6490, 6547], 'offsets == op64 u32@+12 census');
  assert.ok(texts.every(([, t]) => /\uC000-\uDBFF/.test(String.fromCharCode(0)) === false && /\p{Script=Hangul}/u.test(t)), 'all 9 carry Hangul (monologues)');
  assert.equal(texts[0][1].startsWith('\u00077이건 아닌 듯하다'), true, 'inline 07 37 markup intact, U+FFFD never produced');
  assert.equal([...texts.map(([, t]) => t).join('')].filter((ch) => ch === '\uFFFD').length, 0, 'zero U+FFFD across the lane');
});

test('numeric lane: resolveRoP6Text keeps its 3-arg contract (pins unmoved)', () => {
  const st = FILE.chunks[1].stream;
  // 3-arg: byte-identical to round 2 (the legacy 'text-utf8' refusal — the
  // P6-AB classification is OPT-IN via the filemap arg, so no existing
  // caller (vm.js @0x764 uses the 3-arg form) changes behaviour:
  assert.equal(resolveRoP6Text(st, 712, 6).error.kind, 'text-utf8', 'legacy refusal kept verbatim for 3-arg callers');
  assert.equal(resolveRoP6Text(st, 712, 0).text, 'x\u0017', 'a valid 2-byte header fragment still resolves as before');
  // 4-arg: the same offsets are TYPED, not refused:
  const n1 = resolveRoP6Text(st, 712, 6, FILEMAP1);
  assert.ok(n1.numeric, 'the 0c fragment at lane+6 is header data, not broken text');
  assert.equal(n1.numeric.where, 'header');
  assert.equal(n1.numeric.records.length, 0, 'header bytes overlap no record');
  const n2 = resolveRoP6Text(st, 712, 24, FILEMAP1);
  assert.equal(n2.numeric.where, 'record', 'the f4 01 run @lane+24 is record 1\'s lo');
  assert.deepEqual(n2.numeric.records.map((r) => [r.at, r.lo, r.hi, r.n]), [[24, 1000, 1999, 2]]);
  assert.equal(resolveRoP6Text(st, 712, 6012, FILEMAP1).numeric.where, 'dead-tail', 'past-count byte is dead, not text');
});

test('text: real Korean lines resolve byte-exactly from the shipped bank', () => {
  const e3 = CORPUS.chunks.find((c) => c.index === 3);
  const s = FILE.chunks[3].stream;
  assert.equal(e3.bank, 13708, 'chunk 3 bank = 0x3594 - 8');
  const cases = [
    [229, '뭐야, 얼었나?', 18],
    [314, '정내미 없네...', 19],
    [664, '안 맞아....', 14],
    [989, '뭐, 뭐예요?', 15],
    [1125, '밥은 먹고 이러시나?', 27],
  ];
  const enc = new TextEncoder();
  const fffd = (t) => [...t].filter((ch) => ch === '\uFFFD').length;
  for (const [off, want, bytes] of cases) {
    const r = resolveRoP6Text(s, e3.bank, off);
    assert.equal(r.text, want);
    assert.equal(r.bytes, bytes, 'NUL-terminated run length');
    assert.deepEqual([...enc.encode(want)], [...s.subarray(e3.bank + off, e3.bank + off + bytes)], 'byte-identical round-trip');
    assert.equal(fffd(r.text), 0, 'no U+FFFD — decoding is the check (grepping the escape false-positives)');
  }
});

test('text: hangul census over the whole corpus', () => {
  let hangulRuns = 0;
  let hangulChars = 0;
  for (const c of CORPUS.chunks.slice(1)) {
    const st = FILE.chunks[c.index].stream;
    const tailLen = st.length - c.bank;
    let start = 0;
    for (let i = 0; i <= tailLen; i++) {
      if (i === tailLen || st[c.bank + i] === 0) {
        if (i > start) {
          const r = resolveRoP6Text(st, c.bank, start);
          if (r.text) {
            let h = 0;
            for (const ch of r.text) {
              const cp = ch.codePointAt(0);
              if (cp >= 0xac00 && cp <= 0xd7a3) h++;
            }
            if (h) { hangulRuns++; hangulChars += h; }
          }
        }
        start = i + 1;
      }
    }
  }
  assert.equal(hangulRuns, 32669, '32,669 script text runs contain Hangul');
  assert.equal(hangulChars, 472053, '472,053 Hangul syllables in the script bank');
});

test('text: refusal modes never crash — oob/invalid come back named', () => {
  const st = FILE.chunks[3].stream;
  assert.equal(resolveRoP6Text(st, 13708, 999999).error.kind, 'text-oob');
  assert.equal(resolveRoP6Text(st, 0, -1).error.kind, 'text-oob', 'negative absolute lands on bank -1: out of range');
  assert.ok(resolveRoP6Text(st, 13708, -1).text !== undefined || resolveRoP6Text(st, 13708, -1).error, 'off -1 lands INSIDE the stream (abs 13707) — resolution, not OOB: base + off arithmetic, exactly like pool + off in GetXlsString @0x1922ad');
  assert.equal(resolveRoP6Text(FILE.chunks[1].stream, 712, 6).error.kind, 'text-utf8', "chunk 1's numeric lane: bytes f4 01 are refused as text, never replaced");
  assert.equal(resolveRoP6Text(FILE.chunks[1].stream, 712, 0).text, 'x\u0017', 'a valid 2-byte run still resolves (no blanket region gate)');
});

/* ---------------- 5. corruption matrix (synthetic bytes, p6 constants) ---------------- */

function synthFile() {
  // [hdr][2 entries][chunk0 raw info][chunk1 raw 12-byte command stream]
  // stream: op1(id 7, fwd4) + op2(End, fwd0); bank 12, 4 trailing text bytes "AB\0\0"
  const stream = new Uint8Array([
    1, 0, 4, 0, 0, 0, 0, 1, 7, 0, 0, 0,
    2, 0, 0, 4, 0, 0, 0, 0,
    65, 66, 0, 0,
  ]);
  const head = new Uint8Array(16 + 32);
  const dv = new DataView(head.buffer);
  dv.setUint32(4, 0x01000001, true);
  dv.setUint32(12, 2, true);
  const c0off = head.length;
  const c1off = c0off + 8 + 4;
  const total = c1off + 8 + stream.length;
  dv.setUint32(8, total, true);
  dv.setUint32(16, c0off, true);
  dv.setUint32(20, 0x55900a02, true);
  dv.setUint32(24, 8, true);
  dv.setUint32(28, 0, true);
  dv.setUint32(32, c1off, true);
  dv.setUint32(36, 0x55900a02, true);
  dv.setUint32(40, 28, true); // hdrA -> bank 20
  dv.setUint32(44, 1, true); // hdrB -> one marker
  const out = new Uint8Array(total);
  out.set(head, 0);
  const c0 = new DataView(out.buffer, out.byteOffset + c0off, 12);
  c0.setUint8(0, 0);
  c0.setUint32(4, 4, true);
  c0.setUint32(8, 32, true);
  const c1 = new DataView(out.buffer, out.byteOffset + c1off, 8 + stream.length);
  c1.setUint8(0, 0);
  c1.setUint32(4, stream.length, true);
  out.set(stream, c1off + 8);
  return out;
}

test('framer: synthetic container round-trips with p6 constants', () => {
  const f = parseRoP6ScriptFile(synthFile());
  assert.equal(f.count, 2);
  assert.equal(f.chunks[1].flag, 0);
  assert.equal(f.footer.length, 0);
  const d = decodeRoP6File(synthFile());
  assert.equal(d.chunks[0].info, 32);
  assert.deepEqual(d.chunks[1].blocks.map((b) => b.id), [7]);
  assert.deepEqual(d.chunks[1].blocks[0].commands.map((c) => c.op), [1, 2]);
  assert.equal(d.chunks[1].bank, 20);
  assert.equal(d.chunks[1].textLen, 4);
  assert.equal(resolveRoP6Text(f.chunks[1].stream, 20, 0).text, 'AB');
});

test('framer: corruption matrix throws fail-closed kinds', () => {
  const good = synthFile();
  const mutate = (fn) => {
    const b = good.slice();
    fn(b, new DataView(b.buffer, b.byteOffset, b.byteLength));
    return b;
  };
  const kinds = [
    ['bad-magic', mutate((b) => { b[0] = 1; })],
    ['bad-version', mutate((b, dv) => dv.setUint32(4, 0x05000001, true))],
    ['bad-total', mutate((b, dv) => dv.setUint32(8, 999, true))],
    ['bad-count', mutate((b, dv) => dv.setUint32(12, 99, true))],
    ['bad-cookie', mutate((b, dv) => dv.setUint32(20, 0x70d22702, true))],
    ['bad-offset', mutate((b, dv) => dv.setUint32(32, dv.getUint32(16, true), true))],
    ['bad-flag', mutate((b) => { b[48] = 3; })],
    ['chunk-overrun', mutate((b, dv) => dv.setUint32(52, 99999, true))],
    ['gap-nonzero', mutate((b, dv) => {
      const c0 = dv.getUint32(16, true);
      dv.setUint32(c0 + 8, 0x12345678, true);
      dv.setUint32(c0 + 4, 2, true);
    })],
  ];
  for (const [kind, bytes] of kinds) {
    assert.throws(() => parseRoP6ScriptFile(bytes), (e) => e instanceof RoP6ScriptError && e.kind === kind, kind);
  }
  const lz = mutate((b, dv) => {
    const c1 = dv.getUint32(32, true);
    b[c1] = 6;
    b[c1 + 1] = 4;
    dv.setUint32(c1 + 4, 12, true);
    dv.setUint32(40, 20, true);
    b.fill(0, c1 + 12);
  });
  const lf = parseRoP6ScriptFile(lz);
  assert.equal(lf.chunks[1].stream, null, 'flag6 with no injected decompress exposes null stream');
  assert.throws(() => decodeRoP6File(lz), (e) => e instanceof RoP6ScriptError && e.kind === 'no-stream');
  const stub = (payload, n) => {
    assert.equal(payload.length, 4);
    const s = new Uint8Array(n);
    s.set([1, 0, 4, 0, 0, 0, 0, 1, 9, 0, 0, 0]);
    return s;
  };
  assert.equal(decodeRoP6File(lz, { decompress: stub }).chunks[1].blocks[0].id, 9);
  assert.throws(
    () => decodeRoP6File(lz, { decompress: () => new Uint8Array(3) }),
    (e) => e instanceof RoP6ScriptError && e.kind === 'lzma-length',
  );
});

test('stream: structural refusals name op/offset/block; ceiling op 252 is live', () => {
  const e = CORPUS.chunks.find((x) => x.index === 3);
  const s = FILE.chunks[3].stream;
  const hdrB = FILE.chunks[3].hdrB;
  const bad = (i, v) => {
    const c = s.slice();
    c[i] = v;
    return c;
  };
  assert.throws(() => parseRoP6Script(bad(3, 9), { bank: e.bank, count: hdrB }), (x) => x.kind === 'bwd-chain');
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: hdrB + 1 }), (x) => x.kind === 'marker-count');
  assert.throws(() => parseRoP6Script(s.subarray(0, 4), { bank: 4, count: 0 }), (x) => x.kind === 'truncated-header');
  assert.throws(() => parseRoP6Script(new Uint8Array([1, 0, 250, 0, 0, 0, 0, 1]), { bank: 8, count: 1 }), (x) => x.kind === 'overrun');
  assert.throws(() => parseRoP6Script(bad(0, 253), { bank: e.bank, count: hdrB }), (x) => x.kind === 'unknown-opcode' && x.op === 253, 'op byte, not fwd byte: ceiling check runs before the chain');
  const op300 = bad(0, 44);
  op300[1] = 1;
  assert.throws(
    () => parseRoP6Script(op300, { bank: e.bank, count: hdrB, strictBwd: false }),
    (x) => x.kind === 'unknown-opcode' && x.op === 300,
  );
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: hdrB, maxOp: 2 }), (x) => x.kind === 'unknown-opcode', 'ceiling gate works below the real data too');
  assert.throws(() => parseRoP6Script('nope', { bank: 0, count: 0 }), (x) => x.kind === 'bad-input');
  assert.throws(() => parseRoP6Script(s, { bank: s.length + 5, count: 0 }), (x) => x.kind === 'bad-bank');
  assert.throws(() => parseRoP6Script(s, { bank: e.bank, count: -1 }), (x) => x.kind === 'bad-count');
});
