/** RoP5 cflScript bytecode proofs: framing, dispatch table, stream decode, text.
 *
 * Owns ONLY this file + tests/fixtures/rop5-script/. Never opens/views an
 * image: all evidence is byte offsets, counts, checksums and codepoint
 * ranges. Case addresses cited here are guest-.text virtual addresses from
 * .analysis/rop5/audit/B-script.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeRoP5File,
  parseRoP5Script,
  parseRoP5ScriptFile,
  RoP5ScriptError,
} from '../src/game/rop5/script.js';
import { ROP5_MAX_OP, ROP5_OPCODES } from '../src/game/rop5/opcodes.js';
import { buildCorpus } from './fixtures/rop5-script/regen.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop5-script');
const META = JSON.parse(fs.readFileSync(path.join(FIX, 'streams.json'), 'utf8'));
const BLOB = fs.readFileSync(path.join(FIX, 'streams.bin'));
const U8 = new Uint8Array(BLOB.buffer, BLOB.byteOffset, BLOB.length);
const CORPUS = JSON.parse(fs.readFileSync(path.join(FIX, 'corpus.json'), 'utf8'));
const streamOf = (e) => U8.subarray(e.streamOff, e.streamOff + e.streamLen);
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };

test('opcode table: 260 dispatched slots', () => {
  assert.equal(ROP5_MAX_OP, 259);
  const keys = Object.keys(ROP5_OPCODES).map(Number).sort((a, b) => a - b);
  assert.equal(keys.length, 260);
  assert.equal(keys[0], 0);
  assert.equal(keys[259], 259);
  const via = {};
  for (const k of keys) via[ROP5_OPCODES[k].via] = (via[ROP5_OPCODES[k].via] || 0) + 1;
  // D default/no-op, M marker, E engine-end, R reserved tbh, T router, G game
  assert.deepEqual(via, { D: 7, M: 1, E: 2, R: 47, T: 4, G: 199 });
  for (const k of keys) {
    const r = ROP5_OPCODES[k];
    assert.ok(r.n.length > 0, `op ${k} nameless`);
    assert.ok(r.h.length > 0, `op ${k} no note`);
    if (k === 1) assert.equal(r.cs, null);
    else assert.match(r.cs, /^0x[0-9a-f]+$/, `op ${k} case addr`);
    for (const [ad, nm] of r.calls) {
      assert.match(ad, /^0x[0-9a-f]+$/);
      assert.ok(nm.length > 0);
    }
  }
});

test('opcode table: exact no-direct-call set (pure/default/marker)', () => {
  const got = [];
  for (let o = 0; o <= 259; o++) {
    if (!ROP5_OPCODES[o].calls.length) got.push(o);
  }
  // 0/58/59 reserved-default, 1 marker, 60 game-underflow, 62/106/107/195
  // game-epilogue, 61/70/206/207/225/227 pure stores, 17/29/30/34/35/36/42/
  // 44/46/54/57 absent reserved (case read, no callee settled)
  assert.deepEqual(got, [0, 1, 17, 29, 30, 34, 35, 36, 42, 44, 46, 54, 57, 58, 59, 60, 61, 62, 70, 106, 107, 195, 206, 207, 225, 227]);
});

test('opcode table: layouts fit present fwd (value + index spans)', () => {
  for (let o = 0; o <= 259; o++) {
    const r = ROP5_OPCODES[o];
    if (r.fwd < 0) continue;
    for (let i = 0; i < r.av.length; i++) {
      const [w, off, opts = {}] = r.av[i];
      assert.ok(off >= 8 && off + WW[w] <= 8 + r.fwd, `op ${o} arg ${i} [${w}@${off}] vs fwd ${r.fwd}`);
      const iw = opts.i ?? w;
      const io = opts.io ?? off;
      assert.ok(io >= 8 && io + WW[iw] <= 8 + r.fwd, `op ${o} arg ${i} index [${iw}@${io}] vs fwd ${r.fwd}`);
      assert.ok(Object.keys(opts).every((k) => ['t', 'tm', 'i', 'io', 'u', 'd'].includes(k)), `op ${o} arg ${i} bad opt`);
    }
  }
});

test('framing: real file header + chunk table', () => {
  const h = fs.readFileSync(path.join(FIX, 'file-header.bin'));
  assert.equal(h.length, 16 + 216 * 16);
  const u32 = (o) => h[o] | (h[o + 1] << 8) | (h[o + 2] << 16) | (h[o + 3] << 24) >>> 0;
  assert.equal(u32(0), 0);
  assert.equal(u32(4), 0x05000001);
  assert.equal(u32(8), 702642);
  assert.equal(u32(12), 216);
  assert.equal(META.length, 216);
  let prev = 16 + 216 * 16;
  for (const e of META) {
    assert.ok(e.fileOff >= prev, `chunk ${e.i} unordered`);
    prev = e.fileOff;
    assert.ok(e.flag === 0 || e.flag === 6, `chunk ${e.i} flag`);
  }
  assert.equal(META.filter((e) => e.flag === 0).length, 2);
  assert.equal(META.filter((e) => e.flag === 6).length, 214);
  const last = META[META.length - 1];
  assert.equal(last.fileOff + 8 + last.srcLen, 702600);
  assert.equal(702642 - 702600, 42);
  assert.deepEqual(META[0], { i: 0, fileOff: 3472, flag: 0, srcLen: 4, dstLen: 4, hdrA: 8, hdrB: 0, streamOff: 0, streamLen: 4, bank: null });
});

function synthFile() {
  // file: [hdr][2 entries][chunk0: flag0+len+4B][chunk1: flag0+len+28B stream]
  // stream: op1(id 7) + op65(text @bank+0='AB') ; bank=28
  const stream = new Uint8Array([1, 0, 4, 0, 0, 0, 0, 1, 7, 0, 0, 0, 65, 0, 8, 4, 0, 0, 0, 3, 5, 0, 6, 0, 0, 0, 0, 0, 65, 66, 0, 0]);
  const head = new Uint8Array(16 + 32);
  const dv = new DataView(head.buffer);
  dv.setUint32(4, 0x05000001, true);
  dv.setUint32(12, 2, true);
  const c0off = head.length;
  const c1off = c0off + 8 + 4;
  const total = c1off + 8 + stream.length;
  dv.setUint32(8, total, true);
  dv.setUint32(16, c0off, true);
  dv.setUint32(20, 0x70d22702, true);
  dv.setUint32(24, 12, true);
  dv.setUint32(28, 0, true);
  dv.setUint32(32, c1off, true);
  dv.setUint32(36, 0x70d22702, true);
  dv.setUint32(40, 28 + 8, true);
  dv.setUint32(44, 1, true);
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

test('framer: synthetic container round-trips + footer exposed', () => {
  const f = parseRoP5ScriptFile(synthFile());
  assert.equal(f.count, 2);
  assert.equal(f.chunks[0].stream.length, 4);
  assert.equal(f.chunks[1].flag, 0);
  assert.equal(f.footer.length, 0);
  const d = decodeRoP5File(synthFile());
  assert.equal(d.chunks[0].info, 32);
  assert.equal(d.chunks[1].blocks.length, 1);
  assert.equal(d.chunks[1].blocks[0].id, 7);
  assert.deepEqual(d.chunks[1].blocks[0].commands.map((c) => c.op), [1, 65]);
  assert.equal(d.chunks[1].blocks[0].commands[1].args.argv[2].text, 'AB');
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
    ['bad-version', mutate((b, dv) => dv.setUint32(4, 1, true))],
    ['bad-total', mutate((b, dv) => dv.setUint32(8, 999, true))],
    ['bad-count', mutate((b, dv) => dv.setUint32(12, 99, true))],
    ['bad-entry', mutate((b, dv) => dv.setUint32(20, 1, true))],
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
    assert.throws(() => parseRoP5ScriptFile(bytes), (e) => e instanceof RoP5ScriptError && e.kind === kind, kind);
  }
  // flag6 chunk: framer exposes stream=null; file decode needs decompress
  const lzma = mutate((b, dv) => {
    const c1 = dv.getUint32(32, true);
    b[c1] = 6;
    b[c1 + 1] = 4;
    b[c1 + 2] = 0;
    b[c1 + 3] = 0;
    dv.setUint32(c1 + 4, 12, true);
    dv.setUint32(40, 20, true);
    b.fill(0, c1 + 12);
  });
  const lf = parseRoP5ScriptFile(lzma);
  assert.equal(lf.chunks[1].stream, null);
  assert.throws(() => decodeRoP5File(lzma), (e) => e instanceof RoP5ScriptError && e.kind === 'no-stream');
  const stub = (payload, n) => {
    assert.equal(payload.length, 4);
    const s = new Uint8Array(n);
    s.set([1, 0, 4, 0, 0, 0, 0, 1, 9, 0, 0, 0]);
    return s;
  };
  const ld = decodeRoP5File(lzma, { decompress: stub });
  assert.equal(ld.chunks[1].blocks[0].id, 9);
  assert.throws(
    () => decodeRoP5File(lzma, { decompress: () => new Uint8Array(3) }),
    (e) => e instanceof RoP5ScriptError && e.kind === 'lzma-length',
  );
});

test('stream: chunk3 table bank + chunk1 counts', () => {
  const e3 = META[3];
  const r3 = parseRoP5Script(streamOf(e3), { bank: e3.bank, count: e3.hdrB, chunkIndex: 3 });
  assert.equal(r3.blocks.length, 1);
  assert.equal(r3.blocks[0].id, 1500);
  assert.deepEqual(r3.blocks[0].commands.map((c) => c.op), [1, 2]);
  assert.equal(r3.blocks[0].commands[0].opName, 'Block');
  const e1 = META[1];
  const r1 = parseRoP5Script(streamOf(e1), { bank: e1.bank, count: e1.hdrB, chunkIndex: 1 });
  assert.equal(r1.blocks.length, 16);
  assert.equal(r1.blocks.reduce((a, b) => a + b.commands.length, 0), 94);
  // command + block record shapes
  const c = r1.blocks[0].commands[0];
  assert.deepEqual(Object.keys(c).sort(), ['args', 'at', 'op', 'opName']);
  assert.deepEqual(Object.keys(c.args).sort(), ['argc', 'argv', 'bank', 'bytes', 'extra', 'flags', 'rsv6']);
  assert.deepEqual(Object.keys(c.args.argv[0]).sort(), ['bank', 'dest', 'flagBit', 'i', 'index', 'indirect', 'needsVm', 'off', 'raw', 'text', 'textError', 'unread', 'w']);
});

test('stream: structural refusals name op/offset/block', () => {
  const e = META[1];
  const s = streamOf(e);
  const bad = (i, v) => {
    const c = s.slice();
    c[i] = v;
    return c;
  };
  assert.throws(() => parseRoP5Script(bad(3, 9), { bank: e.bank, count: e.hdrB }), /bwd-chain/);
  assert.ok(parseRoP5Script(bad(3, 9), { bank: e.bank, count: e.hdrB, strictBwd: false }).blocks.length > 0);
  assert.throws(() => parseRoP5Script(s, { bank: e.bank, count: e.hdrB + 1 }), /marker-count/);
  assert.throws(() => parseRoP5Script(s.subarray(0, 4), { bank: 4, count: 0 }), /truncated-header/);
  assert.throws(() => parseRoP5Script(new Uint8Array([1, 0, 250, 0, 0, 0, 0, 1]), { bank: 8, count: 1 }), /overrun/);
  assert.throws(() => parseRoP5Script(bad(2, 250), { bank: e.bank, count: e.hdrB }), /unknown-opcode/);
  const op260 = bad(0, 4);
  op260[1] = 1;
  assert.throws(() => parseRoP5Script(op260, { bank: e.bank, count: e.hdrB, strictBwd: false }), (x) => x.kind === 'unknown-opcode' && x.op === 260);
  const shortId = bad(2, 2);
  assert.throws(() => parseRoP5Script(shortId, { bank: e.bank, count: e.hdrB, strictBwd: false }), /truncated-arg/);
});

test('corpus: rebuild-by-parser deep-equals committed file', () => {
  const fresh = buildCorpus();
  assert.deepEqual(fresh, CORPUS);
});

test('corpus: global pins', () => {
  assert.equal(CORPUS.fileSize, 702642);
  assert.equal(CORPUS.chunks, 216);
  assert.equal(CORPUS.chunk0.info, 32);
  assert.deepEqual(CORPUS.footer, { offset: 702600, length: 42 });
  assert.equal(CORPUS.totalCmds, 193004);
  assert.equal(CORPUS.totalBlocks, 23754);
  assert.equal(Object.keys(CORPUS.globalHist).length, 184);
  assert.deepEqual(CORPUS.firstOpHist, { 1: 23754 });
  assert.deepEqual(CORPUS.lastOpHist, { 2: 23750, 140: 1, 142: 2, 216: 1 });
  assert.equal(CORPUS.chunksWithDupIds, 0);
  assert.equal(CORPUS.op65resolved[0], 18376);
  assert.equal(CORPUS.op65resolved[1], 18376);
  assert.deepEqual(CORPUS.textErrors, { 'text-oob': 1 });
  assert.deepEqual(CORPUS.wildTexts, [{ chunk: 29, at: 892, op: 243, arg: 0, off: 123456, kind: 'text-oob' }]);
  assert.equal(CORPUS.textsWithHangul, 19840);
  assert.equal(CORPUS.hangulChars, 273670);
  assert.equal(CORPUS.u16HighBit['206'], 5);
  assert.equal(Object.keys(CORPUS.u16HighBit).length, 1);
});

test('argv: op65 dialogue resolves strict UTF-8 Korean', () => {
  const e = META[2];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 2 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 65 && c.at === 120);
  const a = t.args.argv[2];
  assert.equal(a.text.length, 27);
  let hang = 0;
  for (const ch of a.text) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xac00 && cp <= 0xd7a3) hang++;
  }
  assert.equal(hang, 18);
  assert.equal(a.needsVm, false);
  assert.equal(t.args.argv[0].w, 'i16');
});

test('argv: wild text offset never throws (op243 dead code)', () => {
  const e = META[29];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 29 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 243 && c.at === 892);
  assert.equal(t.args.argv[0].raw, 123456);
  assert.equal(t.args.argv[0].text, null);
  assert.equal(t.args.argv[0].textError.kind, 'text-oob');
});

test('argv: signed set (QTE/effect/loop/cursor negatives)', () => {
  const e = META[15];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 15 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 152 && c.at === 7244);
  assert.deepEqual(t.args.argv.map((a) => a.raw), [34, 35, 36, -1, -1, -1, -1]);
  assert.deepEqual(t.args.extra, [0, 0]);
  const e4 = META[4];
  const r4 = parseRoP5Script(streamOf(e4), { bank: e4.bank, count: e4.hdrB, chunkIndex: 4 });
  const w = r4.blocks.flatMap((b) => b.commands).find((c) => c.op === 224 && c.at === 3560);
  assert.deepEqual(w.args.argv.map((a) => a.raw), [0, -1, -1, -1]);
  const e2 = META[2];
  const r2 = parseRoP5Script(streamOf(e2), { bank: e2.bank, count: e2.hdrB, chunkIndex: 2 });
  const q = r2.blocks.flatMap((b) => b.commands).find((c) => c.op === 85 && c.at === 4060);
  assert.deepEqual(q.args.argv.map((a) => [a.w, a.raw]), [['i16', 200], ['i16', 0], ['i8', 30], ['u8', 0]]);
  assert.equal(q.args.argv[3].unread, true);
});

test('[p5-S04] argv: ops 151/156/161/164 signed operand rows', () => {
  // op151 sxth @0x1121da; op156 sxtb @0x11230e (index u16@8); op161 sxth
  // @0x11243e; op164 sxth x4 @0x112530-38. Rows pinned from the case bytes.
  assert.deepEqual(ROP5_OPCODES[151].av, [['i16', 8]]);
  assert.deepEqual(ROP5_OPCODES[156].av, [['i8', 8, { i: 'u16' }]]);
  assert.deepEqual(ROP5_OPCODES[161].av, [['i16', 8]]);
  assert.deepEqual(ROP5_OPCODES[164].av, [['i16', 8], ['i16', 10], ['i16', 12], ['i16', 14]]);
  const e = META[15];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 15 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 151 && c.at === 7232);
  assert.ok(t, 'op151 @7232');
  assert.deepEqual(t.args.argv.map((a) => [a.w, a.raw]), [['i16', 4]]);
});

test('argv: indirect + dest + ignored bits', () => {
  const e = META[1];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 1 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 211 && c.at === 112);
  assert.equal(t.args.flags, 2);
  assert.equal(t.args.argv[0].indirect, false);
  assert.equal(t.args.argv[1].dest, true);
  assert.equal(t.args.argv[1].raw, 6);
  const e4 = META[4];
  const r4 = parseRoP5Script(streamOf(e4), { bank: e4.bank, count: e4.hdrB, chunkIndex: 4 });
  const v = r4.blocks.flatMap((b) => b.commands).find((c) => c.op === 225 && c.at === 26928);
  assert.equal(v.args.flags, 1);
  assert.equal(v.args.argv[0].indirect, false);
  assert.equal(v.args.argv[0].dest, true);
  const e8 = META[8];
  const r8 = parseRoP5Script(streamOf(e8), { bank: e8.bank, count: e8.hdrB, chunkIndex: 8 });
  const h = r8.blocks.flatMap((b) => b.commands).find((c) => c.op === 206 && c.at === 1332);
  assert.equal(h.args.argv[0].w, 'u16');
  assert.deepEqual(h.args.argv.map((a) => a.raw), [1, 24]);
});

test('argv: dead bytes are vestigial (sign-fill/zero)', () => {
  const e = META[2];
  const s = streamOf(e);
  const r = parseRoP5Script(s, { bank: e.bank, count: e.hdrB, chunkIndex: 2 });
  const cmds95 = r.blocks.flatMap((b) => b.commands).filter((c) => c.op === 95);
  assert.ok(cmds95.length > 0);
  for (const c of cmds95.slice(0, 50)) {
    assert.equal(s[c.at + 15], 0);
    assert.ok(s[c.at + 11] === 0 || s[c.at + 11] === 0xff);
  }
});

test('blocks: four post-End tails stay in-block', () => {
  const want = [[7, 5022, 216], [94, 92270, 140], [119, 117270, 142], [142, 140270, 142]];
  for (const [chunk, id, lastOp] of want) {
    const e = META[chunk];
    const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: chunk });
    const b = r.blocks.find((x) => x.id === id);
    assert.ok(b, `chunk ${chunk} block ${id}`);
    const cmds = b.commands.map((c) => c.op);
    assert.equal(cmds[0], 1);
    assert.equal(cmds[cmds.length - 1], lastOp);
  }
  // chunk 7/5022 carries End mid-block; the other three have no End at all
  const e7 = META[7];
  const r7 = parseRoP5Script(streamOf(e7), { bank: e7.bank, count: e7.hdrB, chunkIndex: 7 });
  assert.deepEqual(r7.blocks.find((x) => x.id === 5022).commands.map((c) => c.op), [1, 84, 65, 2, 216]);
});

test('text: every resolved string is strict UTF-8 + round-trips', () => {
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', { fatal: true });
  let n = 0;
  for (let i = 1; i < META.length; i++) {
    const e = META[i];
    const s = streamOf(e);
    const { blocks } = parseRoP5Script(s, { bank: e.bank, count: e.hdrB, chunkIndex: e.i });
    for (const b of blocks) {
      for (const c of b.commands) {
        for (const a of c.args.argv) {
          if (a.text === null) continue;
          n++;
          const raw = s.subarray(e.bank + a.raw, e.bank + a.raw + enc.encode(a.text).length);
          assert.equal(dec.decode(raw), a.text);
          assert.deepEqual(Array.from(enc.encode(a.text)), Array.from(raw));
        }
      }
    }
  }
  assert.ok(n > 18000, `resolved ${n}`);
});
