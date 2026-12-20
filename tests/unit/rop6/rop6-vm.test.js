// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-vm.test.js
import { ROP6_PLAY_CROSS, ROP6_PLAY_CROSS_BUDGET } from '../../../src/packs/rop6/host/boot.js';
import { roP6QteSpec } from '../../../src/packs/rop6/core/minigames/qte.js';
import { ROP6_OPCODES, ROP6_THREAD_TABLE } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6GameSwitch, ROP6_GS_EVENT_BYTES, rop6ChallengeCntOff, rop6EventBitLoc } from '../../../src/packs/rop6/core/save.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { createRoP6Session, ROP6_VM_ADDR, ROP6_VM_ENG, ROP6_VM_GLOBAL_SLOTS, ROP6_VM_LOCAL_SLOTS, ROP6_VM_NET_PARK_KINDS, ROP6_VM_QTE_LOSE, ROP6_VM_QTE_WIN, ROP6_VM_SAMETIME_CAP, ROP6_VM_SEAM_KINDS, ROP6_VM_THREAD_CAP, ROP6_VM_UNIMPLEMENTED, ROP6_VM_VERDICT_RELEASES, ROP6_VM_WAITS, rop6ChunksFromDecode, rop6MakeLcg } from '../../../src/packs/rop6/core/vm.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { driveBlock, driveRoute, ROUTE_CROSS_BUDGET } from '../../fixtures/rop6-vm/regen-reachability.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/**
 * RoP6 (회색도시 2) VM proofs — pack-6 bytes only. Every engine fact is
 * re-read from the guest binary / staged script000 bytes; pack-5 addresses
 * appear only as join citations. The census fixture
 * (tests/fixtures/rop6-vm/reachability.json) is re-driven IN FULL here and
 * diffed — this suite IS the regression pin (P6-I, round 3).
 * Run: node --test tests/rop6-vm.test.js
 */
// [p6-AC] the committed 5754afe verdict-model API (IMPORT ONLY — the models are
// P6-AB's and are being edited concurrently): the park bytes must decode with it.

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
const TBIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const BLOB = path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin');
const FIXTURE = path.join(ROOT, 'tests/fixtures/rop6-vm/reachability.json');
assert.ok(fs.existsSync(BIN), 'pack-6 guest binary required');
assert.ok(fs.existsSync(TBIN), 'pack-6 theater guest required');
const B = fs.readFileSync(BIN);
const TB = fs.readFileSync(TBIN);

// ---- minimal ELF32-LE(ARM) reader (same discipline as tests/rop6-opcodes) ----
function readSegs(buf) {
  const phoff = buf.readUInt32LE(0x1c);
  const segs = [];
  for (let i = 0, n = buf.readUInt16LE(0x2c); i < n; i++) {
    const e = phoff + i * buf.readUInt16LE(0x2a);
    if (buf.readUInt32LE(e) !== 1) continue;
    segs.push({ v: buf.readUInt32LE(e + 8), o: buf.readUInt32LE(e + 4), m: buf.readUInt32LE(e + 16) });
  }
  const offOf = (va) => {
    for (const s of segs) if (s.v <= va && va < s.v + s.m) return s.o + (va - s.v);
    throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
  };
  return { offOf, u8: (va) => buf[offOf(va)], u16: (va) => buf.readUInt16LE(offOf(va)) };
}
const { offOf, u8, u16 } = readSegs(B); // original blob (execution-model pins)
const { u8: Tu8 } = readSegs(TB); // theater blob (the dispatched rows cite this)

test('rop6 vm: execution-model bytes pinned in the guest binary', () => {
  // ForwardCommand @0x2000d1: cursor(+4) += 8 + u8[cmd+2]
  assert.equal(u16(0x2000d0), 0x6843, 'ldr r3,[r0,#4]');
  assert.equal(u8(0x2000d2), 0x8a, 'ldrb r2,[r1,#2] (lo)');
  assert.equal(u16(0x2000d4), 0x3308, 'adds r3,#8');
  assert.equal(u16(0x2000d6), 0x189b, 'adds r3,r3,r2');
  assert.equal(u16(0x2000d8), 0x6043, 'str r3,[r0,#4]');
  // SetTF @0x200039: bic/orr #1 on [this+0xc] — TF is bit0 of the word
  assert.equal(u16(0x20003a), 0x68c3, 'ldr r3,[r0,#0xc]');
  assert.equal(u8(0x20003c), 0x23, 'bic lo');
  // Push @0x2009c5: operator new(0x1c) + sticky [+9]|=1 + node fields
  assert.equal(u16(0x2009ca), 0x201c, 'movs r0,#0x1c');
  assert.equal(u16(0x2009d4), 0x7a63, 'ldrb r3,[r4,#9]');
  assert.equal(u16(0x2009e6), 0x6035, 'str r5,[r6] (cursor arg overwrites copy)');
  assert.equal(u16(0x2009e8), 0x71f7, 'strb r7,[r6,#7] (flag byte)');
  assert.equal(u16(0x2009ea), 0x6da3, 'ldr r3,[r4,#0x58] (old top)');
  assert.equal(u16(0x2009ec), 0x61b3, 'str r3,[r6,#0x18]');
  assert.equal(u16(0x2009ee), 0x65a6, 'str r6,[r4,#0x58]');
  // tSCP_STACK_ENTRY::Assign @0x200731 field set (10 copies — snapshot layout)
  assert.equal(u16(0x200730), 0x680b, 'ldr [r1,#0]');
  assert.equal(u16(0x200734), 0x790b, 'ldrb +4 (state)');
  assert.equal(u16(0x200738), 0x798b, 'ldrb +6 (pump)');
  assert.equal(u16(0x20073c), 0x79cb, 'ldrb +7 (flag)');
  assert.equal(u16(0x200740), 0x688b, 'ldr +8 (TF word)');
  assert.equal(u16(0x200744), 0x898b, 'ldrh +0xc (file16)');
  assert.equal(u16(0x20074c), 0x690b, 'ldr +0x10 (block)');
  assert.equal(u16(0x200750), 0x694b, 'ldr +0x14 (counter)');
  assert.equal(u16(0x200754), 0x794b, 'ldrb +5 (sticky)');
  // Pop @0x20011d: null-safe, [+0x6c]++ (skip counter, maintained-only)
  assert.equal(u16(0x20011e), 0x6d80, 'ldr r0,[r0,#0x58]');
  assert.equal(u16(0x200126), 0x6eda, 'ldr r2,[r3,#0x6c]');
  assert.equal(u16(0x200128), 0x3201, 'adds r2,#1');
  assert.equal(u16(0x20012a), 0x66da, 'str r2,[r3,#0x6c]');
  // Load @0x20093d: hit sets state=2 (+8), TF word = 0x10 (+0xc), block=+0x14
  assert.equal(u8(0x200968), 0x02, 'movs r3,#2 lo');
  assert.equal(u16(0x20096a), 0x7223, 'strb r3,[r4,#8]');
  assert.equal(u16(0x20096c), 0x2310, 'movs r3,#0x10');
  assert.equal(u16(0x20096e), 0x60e3, 'str r3,[r4,#0xc]');
  assert.equal(u16(0x200964), 0x6165, 'str r5,[r4,#0x14] (block id)');
  // MapScriptToFile @0x200784: cmp.w r1,#0x3e8 — split 1000, NO sign parameter
  assert.equal(u16(0x200784), 0xf5b1, 'cmp.w w1');
  assert.equal(u16(0x200786), 0x7f7a, 'cmp.w w2 (0x3e8)');
  // SelectControl @0x200178: cmp #0x3e8; ite ge -> control = id>=1000 ? 0 : 1
  assert.equal(u16(0x20017a), 0xf5b1, 'SelectControl cmp.w w1');
  assert.equal(u16(0x20017e), 0xbfac, 'ite ge');
  // Thread bitmap on the THEATER blob @0x85954c: 187 bytes (ops 64..250),
  // values {0,1} ONLY, 84 parked ops, equal to the frozen rows.
  let parks = 0;
  const parkBytes = [];
  for (let op = 64; op <= 250; op++) {
    const v = Tu8(ROP6_THREAD_TABLE.base + op - 64);
    parkBytes.push(v);
    if ((v & 1) === 1) parks++;
  }
  assert.equal(parks, 84, 'park ops = 84 on the theater bitmap (O: 81 over 64..247)');
  assert.equal(Math.max(...parkBytes), 1, 'table values are pure {0,1} — no 0x10/0x11 group bits');
  assert.equal(parkBytes[0], 1, 'op64 parks');
  assert.equal(parkBytes[124], 1, 'op188 parks');
  assert.equal(parkBytes[165], 1, 'op229 parks');
  assert.equal(parkBytes[171], 1, 'op235 (flashlight) parks');
  // park set == the frozen opcodes.js rows (xref-mask trap #2 guarded: full re-read)
  const rows = Object.entries(ROP6_OPCODES).filter(([, r]) => r.park === 1).map(([op]) => Number(op));
  const fromBytes = [];
  for (let op = 64; op <= 250; op++) if (Tu8(ROP6_THREAD_TABLE.base + op - 64) & 1) fromBytes.push(op);
  assert.deepEqual(fromBytes, rows, '84-row park set re-derived from the table bytes');
  // RunRunningGame @0x14ba41: markers cmp #0x68 / #0x69; park installs
  assert.equal(u16(0x14ba60), 0x2e68, 'cmp r6,#0x68 (BeginThreadGroup 104)');
  assert.equal(u16(0x14ba64), 0x2e69, 'cmp r6,#0x69 (EndThreadGroup 105)');
  assert.equal(u16(0x14ba8c), 0x61c6, 'str r6,[r0,#0x1c] (threadOps[0]=op)');
  assert.equal(u16(0x14ba9a), 0xf8c3, 'str.w count lo');
  assert.equal(u16(0x14ba9c), 0x233c, 'str.w r2,[r3,#0x33c] (count=1)');
  assert.equal(u16(0x14baec), 0x2301, 'movs r3,#1 (group flag)');
  assert.equal(u16(0x14baf0), 0x7603, 'strb r3,[r0,#0x18]');
  // SetMultiTickCommand @0x201411: installer walk-past + pump bic #2 (7->5)
  assert.equal(u16(0x201452), 0x6843, 'ldr r3,[r0,#4]');
  assert.equal(u16(0x20145e), 0xf023, 'bic lo');
  assert.equal(u16(0x201460), 0x0302, 'bic r3,r3,#2 hi');
  assert.equal(u16(0x201462), 0x7283, 'strb r3,[r0,#0xa] (pump)');
  // RunOneTickImpl @0x147d65: net byte [eng+0x36d] poll + tbh default done
  assert.equal(u16(0x147f62), 0xf890, 'ldrb.w sb,[r0,#0x36d] lo (shared net-park case @0x147f5e)');
  assert.equal(u16(0x147f64), 0x936d, 'ldrb.w [r0,#0x36d] hi');
  assert.equal(u16(0x147f7a), 0xf8d0, 'loop bound ldr.w r3,[r0,#0x33c]');
  assert.equal(u16(0x147dee), 0x0156, 'op64 poll case');
  assert.equal(u16(0x147df0), 0x00f2, 'tbh default half (op65 slot -> @0x147fd2 done)');
  // AddThreadFunc push @0x1488a2 + count @0x1488a4
  assert.equal(u16(0x1488a2), 0x61dd, 'str r5,[r3,#0x1c]');
  assert.equal(u16(0x1488a4), 0xf8c0, 'str.w count');
  assert.equal(u16(0x1488a6), 0x233c, '[eng+0x33c]');
  // AddSameTimeFunc @0x14883c strb 1,[eng+0x340]
  assert.equal(u16(0x14883c), 0xf880, 'strb.w lo');
  assert.equal(u16(0x14883e), 0x3340, 'strb.w [r0,#0x340] hi');
  // engine field map used by the port
  assert.equal(ROP6_VM_ENG.netFlag, 0x36d);
  assert.equal(ROP6_VM_ENG.threadCount, 0x33c);
  assert.equal(ROP6_VM_ENG.sametimeCount, 0x36c);
  assert.equal(ROP6_VM_THREAD_CAP, 200, '(0x33c-0x1c)/4');
  assert.equal(ROP6_VM_SAMETIME_CAP, 10, '(0x36c-0x344)/4');
  assert.equal(ROP6_VM_LOCAL_SLOTS, 8, 'PushLocalVar @0x2008ec new(0x24), 8 words');
  assert.equal(ROP6_VM_GLOBAL_SLOTS, 32, 'ctor @0x13e576 [this+0x24]=this+0x108; corpus max idx 31');
  // Event::SetScriptOffset @0x176461: [ev+4]=v, [ev+8]=lock (RAW — no p5 gate)
  assert.equal(u16(0x176460), 0x6041, 'str r1,[r0,#4]');
  assert.equal(u16(0x176462), 0x7202, 'strb r2,[r0,#8]');
});

// ---- corpus (frozen framing; full scans) ----
const bytes = new Uint8Array(fs.readFileSync(BLOB));
const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
const chunks = rop6ChunksFromDecode(decoded);
const parsedChunks = new Map();
for (const c of decoded.chunks) {
  if (c.index === 0) continue;
  parsedChunks.set(c.index, parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index }));
}

test('rop6 vm: corpus operand facts (re-measured, not inherited)', () => {
  let n = 0;
  let bank5 = 0;
  let rsv6 = 0;
  let g4bit0Game = 0;
  let maxVar = 0;
  for (const [, { blocks }] of parsedChunks) {
    for (const b of blocks) {
      for (const cmd of b.commands) {
        n++;
        if (cmd.flags5 !== 0) bank5++;
        if (cmd.rsv6 !== 0) rsv6++;
        if (cmd.op >= 60 && (cmd.flags4 & 1)) g4bit0Game++;
        const a = cmd.args;
        const u = (off) => a[off - 8] | (a[off - 7] << 8);
        const U = (off) => ((a[off - 8] | (a[off - 7] << 8) | (a[off - 6] << 16) | (a[off - 5] << 24)) >>> 0);
        if (cmd.op === 3) assert.equal(cmd.argc, 1, 'op3 argc always 1');
        if (cmd.op === 10 || cmd.op === 11) {
          if (cmd.flags4 & 2 && a.length >= 4) maxVar = Math.max(maxVar, u(10));
          if (cmd.flags4 & 8 && a.length >= 8) maxVar = Math.max(maxVar, u(14));
        }
        if (cmd.op === 20) {
          if (cmd.flags4 & 4 && a.length >= 6) maxVar = Math.max(maxVar, U(12));
          if (cmd.flags4 & 8 && a.length >= 10) maxVar = Math.max(maxVar, U(16));
        }
        if (cmd.op === 22) {
          if (cmd.flags4 & 1 && a.length >= 2) maxVar = Math.max(maxVar, u(8));
          if (cmd.flags4 & 4 && a.length >= 6) maxVar = Math.max(maxVar, U(12));
        }
      }
    }
  }
  assert.equal(n, 303665, 'commands');
  assert.equal(bank5, 0, 'byte@5 (bank bits) never set — gated reads are GLOBAL-bank reads');
  assert.equal(rsv6, 0, 'byte@6 never set — op3 text-flag lane dormant');
  assert.equal(g4bit0Game, 0, 'game-band @4 bit0 never set — every shipped game operand is a direct read');
  assert.ok(maxVar <= 31, `max gated var index ${maxVar} <= 31 — the 32-slot bank bounds every shipped read`);
});

test('rop6 vm: boot entry block 1 = ops 1,42,39(->1001),2; 1001 is DEAD here (p5 map corrected)', () => {
  const { blocks } = parsedChunks.get(1);
  const b1 = blocks.find((b) => b.id === 1);
  assert.deepEqual(b1.commands.map((c) => c.op), [1, 42, 39, 3, 2]);
  const A3 = b1.commands[3].args;
  assert.equal((A3[0] | (A3[1] << 8) | (A3[2] << 16) | (A3[3] << 24)) >>> 0, 1001, 'op3 targets 1001');
  const { blocks: b2 } = parsedChunks.get(2);
  assert.ok(!b2.some((b) => b.id === 1001), 'pack 6 ships NO 1001 (p5 had it first-scene)');
  // The miss stays SILENT (AutoBranch stale-node lane @0x200a98-aa2):
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(1);
  let st = null;
  for (let i = 0; i < 60; i++) { st = sess.tick(1000 + i * 16); if (st.status !== 'busy') break; }
  assert.equal(st.status, 'done', 'boot block finishes despite the dead call');
  assert.equal(sess.state().refusal, null);
  assert.equal(sess.state().stackDepth, 0, 'the stale push drains at the block End');
});

test('rop6 vm: fireBlock(missing id) misses without throwing', () => {
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(1001);
  const st = sess.tick(1000);
  assert.ok(['idle', 'done', 'yield'].includes(st.status), `silent miss -> ${st.status}`);
  assert.equal(sess.state().refusal, null);
});

// ---- synthetic sessions ----
const synthCmd = (op, fwd, { g4 = 0, g5 = 0, argc = 0, args = [] } = {}) => ({ op, fwd, g4, g5, argc, args });
function synthStream(blocks, texts = '') {
  const parts = [];
  let prevFwd = 0;
  for (const b of blocks) {
    const cmds = [synthCmd(1, 4, { argc: 1, args: [b.id & 0xff, (b.id >> 8) & 0xff, 0, 0] }), ...b.cmds];
    for (const c of cmds) {
      const hdr = new Uint8Array(8 + c.fwd);
      hdr[0] = c.op & 0xff;
      hdr[1] = (c.op >> 8) & 0xff;
      hdr[2] = c.fwd;
      hdr[3] = prevFwd;
      hdr[4] = c.g4;
      hdr[5] = c.g5;
      hdr[7] = c.argc;
      for (let i = 0; i < c.args.length; i++) hdr[8 + i] = c.args[i];
      parts.push(hdr);
      prevFwd = c.fwd;
    }
  }
  const len = parts.reduce((acc, p) => acc + p.length, 0);
  const tail = new TextEncoder().encode(texts);
  const stream = new Uint8Array(len + tail.length);
  let at = 0;
  for (const p of parts) { stream.set(p, at); at += p.length; }
  stream.set(tail, len);
  return { stream, bank: len };
}
function synthChunks(sysBlocks, storyBlocks, texts = '') {
  const sys = synthStream(sysBlocks); // no text tail: the range table sits AT bank
  const story = synthStream(storyBlocks, texts);
  const ranges = new Uint8Array(8 + 12 * 2);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, ranges.length, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true); dv.setInt32(12, 0, true); dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true); dv.setInt32(24, 1000, true); dv.setInt32(28, 1999, true);
  const stream1 = new Uint8Array(sys.stream.length + ranges.length);
  stream1.set(sys.stream, 0);
  stream1.set(ranges, sys.stream.length);
  return new Map([
    [1, { stream: stream1, bank: sys.bank }],
    [2, { stream: story.stream, bank: story.bank }],
  ]);
}
const runTil = (sess, cap = 200) => {
  let st = null;
  for (let i = 0; i < cap; i++) {
    st = sess.tick(1000 + i * 16);
    if (st.status !== 'busy') return st;
  }
  return st;
};

test('rop6 vm: op3 CallBlock -> callee End restores caller; numeric bank writes', () => {
  const sys = [{
    id: 10,
    cmds: [
      synthCmd(22, 8, { argc: 3, args: [0, 0, 39, 0, 5, 0, 0, 0] }), // var0 = MOVE 5
      synthCmd(22, 8, { argc: 3, args: [1, 0, 39, 0, 0, 0, 0, 0] }), // var1 = MOVE 0
      synthCmd(20, 12, { argc: 4, args: [2, 0, 1, 0, 3, 0, 0, 0, 12, 0, 0, 0] }), // var2 = 3+12 (ADD)
      synthCmd(3, 4, { argc: 1, args: [0xe8, 0x03, 0, 0] }), // CallBlock 1000
      synthCmd(2, 0, {}),
    ],
  }];
  const story = [{ id: 1000, cmds: [synthCmd(22, 8, { argc: 3, args: [5, 0, 39, 0, 9, 0, 0, 0] }), synthCmd(2, 0, {})] }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, story) });
  sess.fireBlock(10);
  const st = runTil(sess);
  assert.notEqual(st.status, 'refused', JSON.stringify(st.refusal));
  assert.equal(sess.readVar('global', 2), 15, 'op20 wrote the global bank (u32 slots, no sign pair)');
  assert.equal(sess.readVar('global', 5), 9, 'callee wrote the shared global bank');
  assert.equal(st.status, 'done', 'callee End returned; caller End finished');
  assert.equal(sess.state().stackDepth, 0);
});

test('rop6 vm: ScriptIf/op10 gated elif chain takes and skips correctly', () => {
  const mk = (bval) => [{
    id: 10,
    cmds: [
      synthCmd(22, 8, { argc: 3, args: [3, 0, 39, 0, 15, 0, 0, 0] }), // var3 = 15
      synthCmd(13, 2, { argc: 1, args: [9, 0] }), // If id9 — TF bit0 false -> scan
      synthCmd(11, 8, { argc: 4, args: [9, 0, 3, 0, 22, 0, bval, 0], g4: 2 }), // Elif: A=var[3] (bit1 gate), 22===, B direct halfword
      synthCmd(22, 8, { argc: 3, args: [4, 0, 39, 0, 7, 0, 0, 0] }), // body: var4 = 7
      synthCmd(7, 4, { argc: 1, args: [9, 0, 0, 0] }), // EndIf id9
      synthCmd(2, 0, {}),
    ],
  }];
  const story = [{ id: 1000, cmds: [synthCmd(2, 0, {})] }];
  const hit = createRoP6Session({ chunks: synthChunks(mk(15), story) });
  hit.fireBlock(10);
  assert.equal(runTil(hit).status, 'done');
  assert.equal(hit.readVar('global', 4), 7, 'elif TRUE -> body executed (positional gate bit1/bit3 @0x2003ec-432)');
  const miss = createRoP6Session({ chunks: synthChunks(mk(16), story) });
  miss.fireBlock(11 === 11 ? 10 : 10);
  assert.equal(runTil(miss).status, 'done');
  assert.equal(miss.readVar('global', 4), 0, 'elif FALSE -> scan to EndIf, body skipped');
});

test('rop6 vm: flag store round-trip op195 -> op203 (MSB-first bits, save.js model)', () => {
  const sys = [{
    id: 10,
    cmds: [
      synthCmd(195, 4, { argc: 2, args: [100, 0, 1, 0] }), // SetSwitchEvent(100, 1)
      synthCmd(195, 4, { argc: 2, args: [101, 0, 0, 0] }), // SetSwitchEvent(101, 0)
      synthCmd(203, 16, { argc: 7, args: [100, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 10, 0] }),
      synthCmd(203, 16, { argc: 7, args: [101, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 11, 0] }),
      synthCmd(2, 0, {}),
    ],
  }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess.fireBlock(10);
  assert.equal(runTil(sess).status, 'done');
  assert.equal(sess.state().refusal, null);
  assert.deepEqual(rop6EventBitLoc(100), { byte: 12, mask: 8 }, 'MSB-first: 1 << (7 - (100 & 7)) — not p5 id&7');
  assert.equal(sess.gameSwitch.events[12], 0b00001000, 'flag 100 set, 101 not');
  assert.equal(sess.readVar('global', 10), 1, 'AND7 skip(-1) = the one set flag');
  assert.equal(sess.readVar('global', 11), 0, 'cleared flag -> AND 0');
  assert.equal(ROP6_GS_EVENT_BYTES, 1251);
});

test('rop6 vm: op64 prints real text, parks, taps free', () => {
  const sys = [{ id: 10, cmds: [synthCmd(2, 0, {})] }];
  const story = [{
    id: 1000,
    cmds: [
      synthCmd(64, 8, { argc: 3, args: [1, 0, 255, 255, 1, 0, 0, 0] }), // speaker 1, voice -1, text @bank+1
      synthCmd(2, 0, {}),
    ],
  }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, story, '\0안녕\0') });
  sess.fireBlock(1000);
  let st = sess.tick(1000);
  assert.deepEqual(st.waits, ['text'], 'op64 parks on the PrintTalk lane (poll bl @0x160e44 @0x14809a)');
  st = sess.tick(1016);
  assert.equal(st.status, 'busy', 'the park holds without a tap');
  sess.advanceText();
  st = sess.tick(1032);
  const print = sess.takeEvents().find((e) => e.k === 'print');
  assert.equal(print.text, '안녕', 'strict UTF-8 at bank+off');
  assert.equal(print.voice, -1);
  assert.equal(st.status, 'done');
});

test('rop6 vm: group markers 104/105 install the AND-waiter (SetMultiTickCommand @0x201411)', () => {
  const sys = [{
    id: 10,
    cmds: [
      synthCmd(104, 0, {}),
      synthCmd(80, 4, { argc: 3, args: [1, 0, 1, 0] }), // in-group: recorded + run sync
      synthCmd(89, 4, { argc: 2, args: [2, 0, 3, 0] }),
      synthCmd(105, 0, {}),
      synthCmd(2, 0, {}),
    ],
  }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess.fireBlock(10);
  const st = sess.tick(1000);
  assert.equal(st.status, 'busy');
  assert.ok(st.waits.includes('field'), 'group close polls AND over the recorded ops');
  const s = sess.state();
  assert.ok(s.threadOps.includes(80), 'AddThreadFunc @0x148861 recorded op 80');
  assert.equal(s.groupOpen, false, 'CloseThread @0x147c84');
  sess.resolveField();
  assert.equal(runTil(sess, 5).status, 'done');
});

test('rop6 vm: no-throw sweep — unimplemented ops and unwired queries PARK BY NAME', () => {
  const story = [{ id: 1000, cmds: [synthCmd(2, 0, {})] }];
  for (const op of [47, 18, 55, 31]) {
    const sys = [{ id: 10, cmds: [synthCmd(op, 0, {}), synthCmd(2, 0, {})] }];
    const sess = createRoP6Session({ chunks: synthChunks(sys, story) });
    sess.fireBlock(10);
    let st = null;
    assert.doesNotThrow(() => { st = sess.tick(1000); });
    assert.equal(st.status, 'refused', `op${op}`);
    assert.match(st.refusal.name, new RegExp(`^opcode:${op}:`));
    assert.ok(!sess.state().waiter);
  }
  // op209 is a LOCAL Item-table read (@0x14de70). The session default answers it
  // from the 9-slot inventory (fresh = empty = 0), so it no longer refuses; a host
  // that DISABLES it (gameState:{isHaveItemIdx:undefined}) gets a named refusal.
  const sys2 = [{ id: 10, cmds: [synthCmd(209, 4, { argc: 2, args: [5, 0, 20, 0] }), synthCmd(2, 0, {})] }];
  const s0 = createRoP6Session({
    chunks: synthChunks(sys2, story),
    gameState: { isHaveItemIdx: undefined }, // host explicitly disables -> refuse by name
  });
  s0.fireBlock(10);
  let st0 = null;
  assert.doesNotThrow(() => { st0 = s0.tick(1000); });
  assert.equal(st0.refusal.name, 'query:isHaveItemIdx');
  // the default local table answers 0 for an item never inserted (fresh Item = all -1)
  const sDef = createRoP6Session({ chunks: synthChunks(sys2, story) });
  sDef.fireBlock(10);
  assert.equal(runTil(sDef).status, 'done', 'the default item table resolves op209 (no refusal)');
  assert.equal(sDef.readVar('global', 20), 0, 'a never-inserted item reads 0 (engine @0x14de82)');
  // a wired gameState answers it and the walk continues
  const s3 = createRoP6Session({
    chunks: synthChunks(sys2, story),
    gameState: { isHaveItemIdx: () => 2 },
  });
  s3.fireBlock(10);
  assert.equal(runTil(s3).status, 'done');
  assert.equal(s3.readVar('global', 20), 2, 'result stored (p6 s8(r0&0xff) lane)');
});

test('rop6 vm: no auto-win — the PLAYER verdict parks (qte/minigame) survive 6000 frames untouched', () => {
  // [p6-AS step 5] H-BB3: op142 is NOT in this list anymore — it parks 'talk'
  // motion (the next test pins that), not a verdict.
  for (const op of [137, 225]) {
    const fwd = op === 137 ? 20 : 16;
    const sys = [{ id: 10, cmds: [synthCmd(op, fwd, { args: new Array(fwd).fill(0) }), synthCmd(2, 0, {})] }];
    const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
    sess.fireBlock(10);
    for (let i = 0; i < 6000; i++) {
      const st = sess.tick(1000 + i * 16);
      assert.ok(st.status === 'busy' || st.status === 'yield', `op${op} never finishes on its own (${st.status})`);
      assert.ok(st.waits.length === 1, `op${op} waits = ${JSON.stringify(st.waits)}`);
      assert.ok(ROP6_VM_SEAM_KINDS.verdict.includes(st.waits[0]), `op${op} kind ${st.waits[0]} is a verdict kind`);
    }
  }
});

test('rop6 vm: [p6-AS step 6] retract — closers park talk MOTION (released by resolveTalk); op142 is GATED (fresh/stale holds stop BY NAME; shadow > 4 releases)', () => {
  // op142 fwd 24 (beat + label run), op151 fwd 4 (retry id), op152/153/154 fwd 0.
  for (const [op, fwd] of [[151, 4], [152, 0], [153, 0], [154, 0]]) {
    const sys = [{ id: 10, cmds: [synthCmd(op, fwd, { args: new Array(fwd).fill(0) }), synthCmd(2, 0, {})] }];
    const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
    sess.fireBlock(10);
    const st = sess.tick(1000);
    assert.ok(st.status === 'busy' || st.status === 'yield', `op${op} parks (${st.status})`);
    assert.deepEqual(st.waits, ['talk'], `op${op} parks talk motion, not a verdict (waits=${JSON.stringify(st.waits)})`);
    sess.resolveTalk(); // the host-side motion release (closers self-release; only op142 is gated)
    const fin = sess.tick(1016);
    assert.equal(fin.status, 'done', `op${op} releases via the motion verb (no verdict owed)`);
  }
  // op142 FRESH (no prior talent): the rescue is disproven — the hold stops BY
  // NAME (never arms 'talk', never spins).
  const mk = (cmds) => {
    const s = createRoP6Session({ chunks: synthChunks([{ id: 10, cmds }], [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
    s.fireBlock(10);
    return s;
  };
  const f142 = synthCmd(142, 24, { args: new Array(24).fill(0) });
  const sf = mk([f142, synthCmd(2, 0, {})]);
  const stf = sf.tick(1000);
  assert.equal(stf.status, 'refused', 'fresh op142 stops at once');
  assert.equal(stf.refusal.name, 'talent-fresh-hold', 'the stop carries its name');
  assert.equal(stf.refusal.op, 142, 'the refusal names the parking op');
  // op142 STALE (a closer ran first: shadow 0 WITH prior talent): same device
  // hold, stale name.
  const ss = mk([synthCmd(152, 0, {}), synthCmd(142, 24, { args: new Array(24).fill(0) }), synthCmd(2, 0, {})]);
  assert.equal(ss.tick(1000).status, 'busy', 'op152 parks talk first');
  ss.resolveTalk();
  const sts = ss.tick(1016);
  assert.equal(sts.status, 'refused', 'stale op142 stops at once');
  assert.equal(sts.refusal.name, 'talent-stale-hold', 'the stop carries its name');
  // op142 ARMED (op145 first: shadow 7 > 4): ProcessStart releases — plain
  // motion, then the block drains.
  const sa = mk([synthCmd(145, 16, { args: new Array(16).fill(0) }), synthCmd(142, 24, { args: new Array(24).fill(0) }), synthCmd(2, 0, {})]);
  assert.equal(sa.tick(1000).status, 'busy', 'op145 parks talk first');
  sa.resolveTalk();
  const sta = sa.tick(1016);
  assert.ok(sta.status === 'busy' || sta.status === 'yield', `armed op142 parks (${sta.status})`);
  assert.deepEqual(sta.waits, ['talk'], 'armed op142 parks talk motion, not a stop');
  sa.resolveTalk();
  assert.equal(sa.tick(1032).status, 'done', 'the armed block drains via the motion verb');
});

test('rop6 vm: the net-family parks (save/costume/clear) release via resolveNet @0x1486c4, not a won verdict', () => {
  // op114 Save+StartScriptNetwork, op246 GetCosData (T16 send), op79
  // SetSwitchClear: each arms the [eng+0x36d] wait. The round-4 gate proved
  // the ENGINE releases it (GameScript::EndScript @0x1486bc writes strb
  // 1,[r0,#0x36d]) — so resolveNet does, and a host that never calls it sees
  // the block hold (the wait is real). [p6-AO r10p2]: the op246 leg rides a
  // charCount-27 store so the wear gate reads 0 and the T16 send runs (a
  // fresh charCount-0 store reads OOB -1 and skips — see the gate test).
  for (const op of [114, 246, 79]) {
    const fwd = op === 246 ? 12 : 0;
    const sys = [{ id: 10, cmds: [synthCmd(op, fwd, { args: new Array(fwd).fill(0) }), synthCmd(2, 0, {})] }];
    const gs = op === 246 ? createRoP6GameSwitch({ charCount: 27 }) : undefined;
    const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]), ...(gs ? { gs } : {}) });
    sess.fireBlock(10);
    const st = sess.tick(1000);
    assert.equal(st.status, 'busy', `op${op} parks on the net wait`);
    assert.ok(ROP6_VM_NET_PARK_KINDS.includes(st.waits[0]), `op${op} net kind ${st.waits[0]}`);
    assert.equal(st.waits.length, 1);
    // it holds until the host runs the local release leg (never resolves itself)
    assert.equal(sess.tick(1016).status, 'busy', `op${op} stays parked before resolveNet`);
    sess.resolveNet(); // EndScript's strb 1,[r0,#0x36d] @0x1486c4
    assert.equal(sess.state().netFlag, true, 'resolveNet writes the net byte');
    assert.equal(runTil(sess, 5).status, 'done', `op${op} released by resolveNet`);
  }
});

test('rop6 vm: [p6-AO r10p2] T249/T250 skip the T17 send on device (always-2 stub @0x1a2e44); the >0 vs >1 gates ride a host fake', () => {
  // T249's case reads GetCosBuyState(char,0,h) @0x199488 and (char,1,b)
  // @0x1994a8, cmp #0 both (@0x19948c/@0x1994ac): skip iff b0>0 AND b1>0.
  // T250's H2 cmps #1 (@0x19a712/@0x19a722): skip iff b0>1 AND b1>1. ON
  // DEVICE both always skip (the stub answers 2 unread); the gate LOGIC is
  // pinned through a host-injected fake. Triple: char=1, h=5, b=7.
  const ARGS = [1, 0, 0, 0, 5, 0, 7, 0, 0, 0, 0, 0];
  const sent = (evs) => evs.some((e) => e.k === 'costume-buy');
  // Device truth: the real store's stubbed read skips on BOTH ops whatever
  // the pool holds (the writes land — the write side is live — but the stub
  // never reads them). Both ops are thread ops (park:1), so tick 1 still
  // installs the waiter; tick 2 drains WITHOUT resolveNet (nothing parked).
  for (const op of [249, 250]) {
    for (const [v0, v1] of [[2, 2], [0, 0]]) {
      const gs = createRoP6GameSwitch({ charCount: 27 });
      assert.equal(gs.setCosBuyState(1, 0, 5, v0), true, 'the T17 write side lands');
      assert.equal(gs.setCosBuyState(1, 1, 7, v1), true, 'the T17 write side lands');
      const sys = [{ id: 10, cmds: [synthCmd(op, 12, { args: ARGS }), synthCmd(2, 0, {})] }];
      const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]), gs });
      sess.fireBlock(10);
      const first = sess.tick(1000);
      const evs = sess.takeEvents();
      assert.equal(first.status, 'busy', `T${op}: tick 1 installs the thread waiter (cursor already past)`);
      assert.ok(!sent(evs), `T${op}: no costume-buy emit on pool (${v0},${v1}) — the stub skips`);
      assert.equal(sess.state().netFlag, true, `T${op}: netFlag untouched (the send would clear it)`);
      assert.equal(sess.tick(1016).status, 'done', `T${op}: tick 2 drains with no resolveNet`);
    }
  }
  // Gate logic through the host fake: T249 skips iff b0>0 AND b1>0; T250
  // skips iff b0>1 AND b1>1. The (1,1) pair is the asymmetry pin: T249
  // skips it, T250 SENDS it.
  const driveFake = (op, v0, v1) => {
    const sys = [{ id: 10, cmds: [synthCmd(op, 12, { args: ARGS }), synthCmd(2, 0, {})] }];
    const sess = createRoP6Session({
      chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]),
      gameState: { getCosBuyState: (c, s) => (s === 0 ? v0 : v1) },
    });
    sess.fireBlock(10);
    const first = sess.tick(1000);
    return { sess, first, evs: sess.takeEvents() };
  };
  {
    const { sess, evs } = driveFake(249, 1, 1);
    assert.ok(!sent(evs), 'T249: no send on (1,1) — 1 counts as owned (>0)');
    assert.equal(sess.tick(1016).status, 'done', 'T249: (1,1) drains with no resolveNet');
  }
  {
    const { sess, first, evs } = driveFake(250, 1, 1);
    assert.equal(first.status, 'busy', 'T250: (1,1) parks — 1 is NOT owned (>1)');
    assert.ok(sent(evs), 'T250: the send ran on (1,1)');
    assert.equal(sess.state().netFlag, false, 'the send cleared netFlag');
    assert.ok(ROP6_VM_NET_PARK_KINDS.includes(first.waits[0]), `the park kind rides (${first.waits[0]})`);
    assert.equal(sess.tick(1016).status, 'busy', 'holds until the host runs resolveNet');
    sess.resolveNet();
    assert.equal(runTil(sess, 5).status, 'done', 'resolveNet releases the send leg');
  }
  {
    const { sess, first, evs } = driveFake(249, 0, 2);
    assert.equal(first.status, 'busy', 'T249: buy0<=0 parks');
    assert.ok(sent(evs), 'T249: the send ran');
    assert.equal(sess.state().netFlag, false, 'the send cleared netFlag');
    sess.resolveNet();
    assert.equal(runTil(sess, 5).status, 'done', 'resolveNet releases the send leg');
  }
  {
    const { sess, evs } = driveFake(250, 2, 2);
    assert.ok(!sent(evs), 'T250: no send on (2,2)');
    assert.equal(sess.tick(1016).status, 'done', 'T250: (2,2) drains with no resolveNet');
  }
});

test('rop6 vm: delay parks count down on the tick clock (no verb needed)', () => {
  const sys = [{ id: 10, cmds: [synthCmd(120, 4, { argc: 1, args: [3, 0, 0, 0] }), synthCmd(2, 0, {})] }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess.fireBlock(10);
  let st = sess.tick(1000);
  assert.deepEqual(st.waits, ['delay']);
  st = sess.tick(1016);
  st = sess.tick(1032);
  assert.equal(st.waits.length, 1, 'still waiting frame 2');
  // [p6-VD] F2 re-pin: EventDelay::ProcDelayFrm (THEATER @0x1b0774) is done at
  // the poll that takes the count to 0 (`subs r1,#1` @0x1b077e, `cbz r1`
  // @0x1b078c), so an op120 of N frames releases at the N-th poll: 3 frames =
  // the 3rd poll (tick 1048), not the old 4th (tick 1064, the `< 0` test).
  st = sess.tick(1048);
  assert.equal(st.status, 'done', '3-frame countdown released by ticks alone, at the 3rd poll');
});

test('rop6 vm: [p6-VD] op121 waits SECONDS (SetDelayT @0x1b061c stores operand x 1000) on the tick clock', () => {
  // EventDelay::SetDelayT: `mov.w r7,#0x3e8` @0x1b0624, `umull` @0x1b0654,
  // `mla` @0x1b0660 -> [this+8] = operand x 1000 ms; ProcDelayT @0x1b07a0 is
  // done once GetMsec64 - start >= [this+8] (`subs.w`/`sbc.w` @0x1b0846-4a,
  // `cmp`/`sbcs` @0x1b084e-50). A 1 s wait on the 33 ms guest clock: polls at
  // +33..+990 ms are short (30 x 33 = 990 < 1000), the 31st poll (+1023) ends it.
  const sys = [{ id: 10, cmds: [synthCmd(121, 4, { argc: 1, args: [1, 0, 0, 0] }), synthCmd(2, 0, {})] }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess.fireBlock(10);
  let st = sess.tick(1000);
  assert.deepEqual(st.waits, ['delay']);
  assert.deepEqual(sess.takeEvents().filter((e) => e.k === 'delay-ms').map((e) => e.ms), [1000], 'operand 1 = 1000 ms');
  for (let k = 1; k <= 30; k += 1) {
    st = sess.tick(1000 + 33 * k);
    assert.deepEqual(st.waits, ['delay'], `poll ${k} at +${33 * k} ms is still short of 1000 ms`);
  }
  st = sess.tick(1000 + 33 * 31);
  assert.equal(st.status, 'done', 'the 31st poll (+1023 ms) releases the 1 s wait');
});

test('rop6 vm: LCG determinism and tape equality', () => {
  const tape = () => {
    const sess = createRoP6Session({ chunks });
    sess.fireBlock(2000);
    const evs = [];
    for (let i = 0; i < 300; i++) {
      const st = sess.tick(1000 + i * 16);
      evs.push(...sess.takeEvents());
      if (st.status !== 'busy' || st.refusal) break;
    }
    return JSON.stringify(evs);
  };
  assert.equal(tape(), tape());
  assert.ok(JSON.parse(tape()).length > 0, 'block 2000 emits a real tape');
  const a = rop6MakeLcg(7);
  const b = rop6MakeLcg(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  const x = a();
  assert.notEqual(x, a(), 'advancing stream, not a pinned constant');
});

test('rop6 vm: release-verb surface matches ROP6_VM_WAITS; the verdict census tripwire holds AND the player verbs exist', () => {
  const sess = createRoP6Session({ chunks });
  for (const [kind, verb] of Object.entries(ROP6_VM_WAITS)) {
    if (verb) assert.equal(typeof sess[verb], 'function', `verb ${verb} for ${kind}`);
  }
  // THE SEAM TRIPWIRE (moved here by [p6-AC], never deleted): the two verdicts
  // stay null in ROP6_VM_WAITS — that null is what the census (driveBlock/
  // driveRoute) reads to NEVER auto-resolve them (trap #4). R §4 hunk (4) says
  // this moves together with ROP6_VM_WAITS: it still pins the ABSENCE of a
  // census-wired verb; what it no longer pins is the absence of the METHOD — the
  // player-lane verbs below are the earned release, which the census never calls.
  // [p6-AS step 5] H-BB3: 'talent' is NOT a verdict anymore (the five talent
  // ops park 'talk' motion) — the tripwire covers qte/minigame only, and the
  // talent wait kind is retired (no ROP6_VM_WAITS entry at all).
  for (const k of ROP6_VM_SEAM_KINDS.verdict) {
    assert.ok(ROP6_VM_WAITS[k] === null || ROP6_VM_WAITS[k] === undefined, `verdict ${k} must not resolve itself in the census`);
  }
  assert.deepEqual(ROP6_VM_SEAM_KINDS.verdict.slice().sort(), ['minigame', 'qte']);
  assert.ok(!('talent' in ROP6_VM_WAITS), 'the talent wait kind is retired (H-BB3: motion, not verdict)');
  for (const k of ROP6_VM_NET_PARK_KINDS) assert.equal(ROP6_VM_WAITS[k], 'resolveNet', `net ${k} releases via resolveNet`);
  assert.ok(ROP6_VM_UNIMPLEMENTED[47], 'op47 vtable refusal is declared');
  // [p6-AC] the player-lane verdict verbs exist as methods but are NOT in the
  // census release table (ROP6_VM_WAITS stays null for them — the release is
  // earned by the caller, never auto-resolved; see the fixture's parked roots).
  assert.deepEqual({ ...ROP6_VM_VERDICT_RELEASES }, { qte: 'resolveQte', minigame: 'resolveMinigame' });
  for (const m of Object.values(ROP6_VM_VERDICT_RELEASES)) assert.equal(typeof sess[m], 'function', `player verb ${m}`);
  // [p6-AS step 5] H-BB3: resolveTalent SURVIVES as a session method — the
  // modeless answer-fire verb (QuitSelectState shape) — but it is in NO
  // release table (it emits the fire; no park waits on it).
  assert.equal(typeof sess.resolveTalent, 'function', 'modeless talent fire verb survives outside the verdict tables');
});

// ---- THE CENSUS COMPARISON: full re-drive vs the fixture ----
test('rop6 vm: reachability census re-drives to the fixture (all 39,618 roots)', () => {
  const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const blocks = [];
  for (const [idx, { blocks: cb }] of parsedChunks) {
    for (const b of cb) if (b.id != null) blocks.push({ chunk: idx, id: b.id });
  }
  assert.equal(blocks.length, 39618, 'population');
  assert.equal(fixture.blocks.length, blocks.length, 'fixture covers the whole population (no sample — trap #6)');
  assert.equal(fixture.routes.length, blocks.length, 'route pass is the same population (trap #6)');
  assert.equal(ROUTE_CROSS_BUDGET, ROP6_PLAY_CROSS_BUDGET, 'route budget == the play loop budget (one policy, no divergence)');
  const drift = [];
  const routeDrift = [];
  for (let i = 0; i < blocks.length; i++) {
    const { chunk, id } = blocks[i];
    const [fChunk, fId, fRes] = fixture.blocks[i];
    if (fChunk !== chunk || fId !== id) { drift.push({ i, expected: [chunk, id], fixture: [fChunk, fId], kind: 'order' }); break; }
    const r = driveBlock(createRoP6Session({ chunks }), id);
    if (r !== fRes && drift.length < 10) drift.push({ id, fixture: fRes, now: r });
    const [rChunk, rId, rRes] = fixture.routes[i];
    if (rChunk !== chunk || rId !== id) { routeDrift.push({ i, kind: 'order' }); break; }
    const rr = driveRoute(createRoP6Session({ chunks }), id);
    if (rr !== rRes && routeDrift.length < 10) routeDrift.push({ id, fixture: rRes, now: rr });
  }
  assert.deepEqual(drift, [], 'per-block status drift');
  assert.deepEqual(routeDrift, [], 'per-root ROUTE drift (block-local done AND the cross-chased route are both pinned)');
  assert.equal(fixture.tally.done, 39066, 'done ([p6-AS step 6] retract: 39,344 − 32 fresh op142 holds; [p6-AO round 10] − 233 op151 retry-holds; [p6-AO r10p2] − 13 T225-233 minigame-CREATE parks — the holds re-park the fresh bad-end verdicts instead of draining them)');
  assert.equal(fixture.tally.stalled, 0, 'stalled');
  assert.deepEqual(fixture.tally.seam, {
    'seam:wait:qte': 186, // 181 + the 5 ex-talent roots (98452/98453/98460/98462/98463) that reach a LATER qte past their motion park
    'seam:wait:minigame': 101, // 88 + the 13 T-renumber movers: 9 direct (8021/8022/89009 op231, 222075 op232, 239403/283403/357037/358099/358108 op233) + 4 op3-called (89005->89009, 222073->222075, 357034->357037, 358104->358108)
  }, 'only player-earned verdicts remain parked (trap #4; [p6-AS step 5] H-BB3: no seam:wait:talent key — the kind is retired)');
  assert.ok(!('seam:wait:talent' in fixture.tally.seam), 'no block-local talent seams survive the reclassification');
  assert.deepEqual(fixture.tally.refused, { 'talent-fresh-hold': 32, 'talent-retry-hold': 233 }, '[p6-AS step 6] retract + [p6-AO round 10]: block-local stops are the 32 fresh op142 holds AND the 233 fresh op151 retry-holds (every op151 holder ships shadow!=0 fresh)');
  assert.equal(fixture.meta.entry, 'done', 'block 1 (boot) drives to End; its op3 miss is silent');
  // The ROUTE view (round 6 [p6-W]): the census `done` is a block-local upper
  // bound; chasing the cross lanes moves 1,143 roots — the joins the census
  // cannot see. Arithmetic: every root lands done | seam | budget | stalled.
  const rt = fixture.routeTally;
  assert.equal(rt.done + rt.seam['seam:wait:qte'] + rt.seam['seam:wait:minigame']
    + rt.refused['rop6-play-cross-budget'] + rt.refused['talent-fresh-hold'] + rt.refused['talent-retry-hold'] + rt.stalled, 39618, 'route arithmetic closes');
  assert.deepEqual(Object.keys(rt.refused), ['talent-fresh-hold', 'talent-retry-hold', 'rop6-play-cross-budget'], '[p6-AS step 6] retract + [p6-AO round 10]: route refusals are the 38 fresh op142 holds + the 233 op151 retry-holds + the named chase budget');
  assert.equal(rt.refused['talent-fresh-hold'], 38, 'route fresh holds: the 32 block-local + 6 crossed-into (68000/68002/68003/68020 -> @68021, 267005/267013 -> @267014)');
  assert.equal(rt.refused['talent-retry-hold'], 233, 'route retry-holds: the 233 op151 roots park at the choice; none crossed out of or into a hold');
  assert.equal(rt.crossed, 1169, 'roots whose route chased at least one cross');
  assert.equal(rt.seam['seam:wait:qte'], 203, 'route qte seams (17 roots cross INTO a QTE the block-local pass never reached)');
  assert.ok(!('seam:wait:talent' in rt.seam), 'no route talent seams survive the reclassification (H-BB3)');
  assert.equal(rt.seam['seam:wait:minigame'], 101, 'route minigame seams (the same 101: none added by crossing, none crossed out — [p6-AO r10p2] +13 T225-233)');
  assert.equal(rt.stalled, 162, 'hub-cycle stalls (named `stalled+N@block`; the fixed row-0 policy re-enters map hubs — the field layer breaks the cycle in play)');
  assert.equal(rt.refused['rop6-play-cross-budget'], 3, 'three 246000-band roots hit the 400-chase budget BY NAME');
  // the milestone joins, exactly:
  const routeOf = (id) => fixture.routes.find((r) => r[1] === id)[2];
  assert.equal(routeOf(2009), 'done+2@2101', 'New Game crosses 2009 -> 2100 -> 2101 (op73/map-first fires at scene end)');
  assert.equal(routeOf(2100), 'done+1@2101', '2100 arms (map 1, offset 2101) and crosses once');
  assert.equal(routeOf(2101), 'done', '2101 arms the hub offset but ends WITHOUT a ChangeMap — the next fire is a field tap (named out of the block pass)');
  assert.equal(routeOf(3010), 'seam:wait:qte+1@3011', 'the census calls 3010 done; the ROUTE crosses the select answer (11+3000) into 3011 and parks on the player QTE — where the two views disagree, in bytes');
  // The route may only make `done` HONESTER, never cheaper (trap #4): no root
  // the block pass stopped moves into done by chasing crosses, and 188 roots the
  // block pass called done reveal a deeper stop once their cross is chased.
  assert.equal(fixture.blocks.filter((b, i) => b[2] === 'done' && !fixture.routes[i][2].startsWith('done')).length, 188,
    'roots done block-local but NOT on the route (crossed to a deeper stop: 17 qte + 162 cycles + 3 budget + 6 fresh-hold; [p6-AS step 6] retract: the 6 talent crossed-into now STOP instead of draining)');
  assert.equal(fixture.routes.filter((r, i) => fixture.blocks[i][2] !== 'done'
    && r[2].replace(/\+\d+(@.*)?$/, '') === 'done').length, 0,
  'no root the block pass stopped reaches done even after chasing — the route never wins anything for free');
  // the census proves the engine ran, not just sync lanes:
  for (const op of [10, 20, 22, 64, 80, 114, 120, 195, 203, 209, 211]) {
    assert.ok(fixture.ops[op] > 0, `op ${op} executed ${fixture.ops[op] ?? 0}x`);
  }
  assert.ok(fixture.ops[64] >= 20000 && fixture.ops[203] >= 10000, 'print/check-event density matches the F-dispatch corpus counts');
});

// ---- THE CROSS LANES, PINNED IN THE GUEST BYTES (round 6 [p6-W]) ----
// THUMB BL target decode (empirical on this binary): S from w1, I1 = NOT(J1^S),
// imm24 = S:I1:imm10:imm11:'0', target = insn + 4 + SignExtend(imm24, 24).
function blTarget(va) {
  const w1 = u16(va);
  const w2 = u16(va + 2);
  assert.equal(w1 & 0xf800, 0xf000, `bl w1 @0x${va.toString(16)}`);
  assert.equal(w2 & 0xd000, 0xd000, `bl w2 @0x${va.toString(16)}`);
  const s = (w1 >> 10) & 1;
  const j1 = (w2 >> 13) & 1;
  const i1 = (j1 ^ s) ^ 1;
  let imm = (s << 23) | (i1 << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
  if (s) imm -= 1 << 24;
  return (va + 4 + imm) >>> 0;
}
test('rop6 vm: the cross lanes are the bytes the playthrough chases', () => {
  // EventSelect::SelectAns @0x16465c: the row leg reads [this,#0x24 + 4*sel]
  // (@0x164684 `add.w r1,r4,r1,lsl#2` + @0x164688 `ldr r1,[r1,#0x24]`), the -1
  // leg reads [this,#0x12] (@0x1646a0 `ldrsh.w r1,[r4,#0x12]`), and the answer
  // calls RunEventScript(id, arg2=0) with r2 cleared @0x16468a.
  assert.equal(u16(0x164684), 0xeb04);
  assert.equal(u16(0x164686), 0x0181);
  assert.equal(u16(0x164688), 0x6a49, 'ldr r1,[r1,#0x24]');
  assert.equal(u16(0x16468a), 0x2200, 'movs r2,#0 (arg2=0 -> offset is added)');
  assert.equal(blTarget(0x16468c), 0x17799c, 'SelectAns -> Event::RunEventScript');
  assert.equal(u16(0x1646a0), 0xf9b4);
  assert.equal(u16(0x1646a2), 0x1012, 'ldrsh r1,[r4,#0x12] (the DEFAULT branch)');
  // Event::RunEventScript @0x17799c: id+1==0 fires NOTHING (@0x1779aa `adds r3,r5,#1`
  // @0x1779ac `beq`), and it tails to RunSavedScriptNum @0x177964 (@0x1779e2 `b.w`).
  assert.equal(u16(0x1779aa), 0x1c6b, 'adds r3,r5,#1');
  assert.equal(u16(0x1779ac), 0xd00c, 'beq -> no fire on -1');
  assert.equal(u16(0x1779e2), 0xf7ff);
  assert.equal(u16(0x1779e4), 0xbfbf, 'b.w RunSavedScriptNum');
  // RunSavedScriptNum @0x177964: arg2==0 (`cbz r2` @0x177978) adds [ev,#4]
  // (@0x177990-92) — PACK 6 HAS NO LOCK-BYTE GATE HERE (pack 5's `locked ? 0 :
  // offset` does not transfer; the [ev,#8] byte is never read on this lane);
  // the fire is cGameManager::FireScript @0x13f5b0.
  assert.equal(u16(0x177978), 0xb152, 'cbz r2');
  assert.equal(u16(0x177990), 0x6863, 'ldr r3,[r4,#4] (def offset)');
  assert.equal(u16(0x177992), 0x18c9, 'adds r1,r1,r3 (id += offset)');
  assert.equal(blTarget(0x17797a), 0x13f5b0, 'RunSavedScriptNum -> cGameManager::FireScript');
  // op73 @0x14a3d0: SetScriptOffset(u32@12, 1) (@0x14a3f0 `movs r2,#1`, bl @0x14a3f8)
  // then ChangeMap(map, -1) (@0x14a400 `mov.w r2,#-1`, bl @0x14a404); op72
  // @0x14a40c: ChangeMap(s16@8, -1) (@0x14a42c `mov.w r2,#-1`, bl @0x14a432).
  assert.equal(u16(0x14a3f0), 0x2201, 'op73 lock arg = 1');
  assert.equal(blTarget(0x14a3f8), 0x176460, 'op73 -> SetScriptOffset');
  assert.equal(u16(0x14a402), 0x32ff, 'ChangeMap scriptnum arg = -1 (op73)');
  assert.equal(blTarget(0x14a404), 0x15f2f8, 'op73 -> ChangeMap');
  assert.equal(u16(0x14a42e), 0x32ff, 'op72 ChangeMap scriptnum = -1 too');
  assert.equal(blTarget(0x14a432), 0x15f2f8, 'op72 -> ChangeMap');
  // Map::ShowField @0x177a94 tails (b.w @0x177ae6) to RunMapFirstScript @0x177a28,
  // whose slot==-1 leg (@0x177a40 `beq`) calls RunEventScript(0, arg2=0)
  // (@0x177a70 `movs r1,#0` @0x177a72 `movs r2,r1`) — the armed offset fires as
  // an ABSOLUTE id.
  assert.equal(u16(0x177ae6), 0xf7ff);
  assert.equal(u16(0x177ae8), 0xbf9f, 'b.w -> RunMapFirstScript (ShowField tail)');
  assert.equal(u16(0x177a40), 0xd016, 'beq -> slot -1 leg');
  assert.equal(u16(0x177a70), 0x2100, 'movs r1,#0 (id 0)');
  assert.equal(u16(0x177a72), 0x460a, 'movs r2,r1 (arg2 0 -> +offset)');
  assert.equal(blTarget(0x177a74), 0x17799c, 'RunMapFirstScript -> RunEventScript');
  // ROP6_PLAY_CROSS addresses agree with the pins above.
  assert.equal(ROP6_PLAY_CROSS.selectAns, 0x16465c);
  assert.equal(ROP6_PLAY_CROSS.runEventScript, 0x17799c);
  assert.equal(ROP6_PLAY_CROSS.runSavedScriptNum, 0x177964);
  assert.equal(ROP6_PLAY_CROSS.defOffsetAdd, 0x177990);
  assert.equal(ROP6_PLAY_CROSS.fireScript, 0x13f5b0);
  assert.equal(ROP6_PLAY_CROSS.changeMap, 0x15f2f8);
  assert.equal(ROP6_PLAY_CROSS.runMapFirstScript, 0x177a28);
});

test('rop6 vm: the item-got pool + costume lane bytes the model now matches (H8 + the S-touch header)', () => {
  // GetItemGotSwitch @0x150bd8: idx >= 0x3e8 guard (@0x150bd8 cmp.w / @0x150bde
  // bhs), pool base 0x31b0e (@0x150be0/84 movw/movt #3), tail-bl 1-bit reader
  // @0x150190 whose bit order is MSB-FIRST (@0x1501aa rsb.w #7 — the same
  // `rsb #7 / lsl` the event table uses, @0x1501da pair).
  assert.equal(u16(0x150bd8), 0xf5b1);
  assert.equal(u16(0x150bda), 0x7f7a, 'cmp.w r1,#0x3e8');
  assert.equal(u16(0x150bde), 0xd206, 'bhs -> -1 out of range');
  assert.equal(u16(0x150be0), 0xf641);
  assert.equal(u16(0x150be2), 0x310e, 'movw r1,#0x1b0e');
  assert.equal(u16(0x150be4), 0xf2c0);
  assert.equal(u16(0x150be6), 0x0103, 'movt r1,#3 -> GS+0x31b0e');
  assert.equal(u16(0x1501aa), 0xf1c0);
  assert.equal(u16(0x1501ac), 0x0007, 'rsb.w r0,r0,#7 — MSB-first, same as the event table');
  // SetItemGotSwitch @0x151380: the already-got skip (@0x151394 cmp #1 / @0x151396
  // beq @0x1513d2) and the first-got AddChallengeCnt tail branch @0x1513ce.
  assert.equal(u16(0x151394), 0x2801, 'cmp r0,#1');
  assert.equal(u16(0x151396), 0xd01c, 'beq -> skip the pool write');
  assert.equal(u16(0x1513ce), 0xf7ff);
  assert.equal(u16(0x1513d0), 0xbee1, 'b.w AddChallengeCnt @0x151194');
  // SaveChallengeData @0x150430 legs 5/6: the pool sizes (mov.w r8,#0x7e @0x150464)
  // and the 0x31b0e / 0x31b8c bases — the item-got bits PERSIST in the A lane.
  assert.equal(u16(0x150466), 0x087e, 'mov.w r8,#0x7e');
  assert.equal(u16(0x1504a2), 0x310e, 'movw #0x1b0e (ItemGot leg 5)');
  assert.equal(u16(0x1504ba), 0x318c, 'movw #0x1b8c (ItemMerge leg 6)');
  // SaveCosData @0x151da8: header = GetCharCnt (@0x151db0 bl), byte size =
  // charCount<<3 (@0x151dc2 `lsls r5,r0,#3`), wear @0x33c (@0x151dd6), buy
  // @0x340 (@0x151de8); GetUserCosDataSize @0x151e06 `lsls #4` / @0x151e08
  // `adds #4` — FOUR + 16*charCount, TWO i32 words per character per array.
  assert.equal(blTarget(0x151db0), 0x151618, 'SaveCosData -> GetCharCnt');
  assert.equal(u16(0x151dc2), 0x00c5, 'lsls r5,r0,#3');
  assert.equal(u16(0x151dd6), 0xf8d7);
  assert.equal(u16(0x151dd8), 0x133c, 'ldr.w r1,[r7,#0x33c] (wear pointer)');
  assert.equal(u16(0x151de8), 0xf8d7);
  assert.equal(u16(0x151dea), 0x1340, 'ldr.w r1,[r7,#0x340] (buy pointer)');
  assert.equal(u16(0x151e06), 0x0100, 'lsls r0,r0,#4');
  assert.equal(u16(0x151e08), 0x3004, 'adds r0,#4');
  // SetSelectStart default branch: the stack operand @0x14ade4 (`ldrsh.w r4,
  // [sp,#0x6e]` = cmd u16@14) is stored [this,#0x12] @0x163cfc (`strh r7,[r4,#0x12]`).
  assert.equal(u16(0x14ade4), 0xf9bd);
  assert.equal(u16(0x14ade6), 0x406e, 'ldrsh.w r4,[sp,#0x6e]');
  assert.equal(u16(0x163cfc), 0x8267, 'strh r7,[r4,#0x12]');
});

// ===========================================================================
// [p6-AC] the verdict verbs + the field lanes (R §4 hunk (1), @0x1aca08's own
// reads, Map/RunMapFirstScript). The census tripwire was MOVED above, not
// deleted: these verbs exist for the PLAYER lane only — driveBlock/driveRoute
// still never call them (fixture: the verdict roots stay parked — the census
// test pins the tally).
// ===========================================================================

const answerMotionButVerdicts = (sess, cap, stopOn) => {
  // the driveBlock protocol, minus the two verdict kinds (they STOP for the
  // player — trap #4; here the TEST answers them with an earned input).
  for (let i = 0; i < cap; i++) {
    const st = sess.tick(1000 + i * 16);
    const evs = sess.takeEvents();
    for (const w of st.waits || []) {
      if (stopOn.includes(w)) return { st, evs, kind: w };
      if (w === 'delay') continue;
      if (w === 'text') { sess.advanceText(); continue; }
      if (w === 'choice') {
        const o = sess.vmChoiceState();
        if (o.answers.length && sess.answerChoice(0) === null) continue;
        sess.timeoutChoice();
        continue;
      }
      const verb = { printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono', talk: 'resolveTalk', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover', effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', goal: 'resolveGoal', obj: 'resolveObj', camera: 'resolveCamera', camera2: 'resolveCamera', field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField', flashlight: 'resolveFlashLight', network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet' }[w];
      if (verb) sess[verb]();
    }
    if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') return { st, evs, kind: null };
  }
  return { st: { status: 'stalled', waits: [] }, evs: [], kind: null };
};

test('rop6 vm: [p6-AC] the REAL first quick-time parks at op141 and only an earned resolveQte releases it (block 2006 -> op3 2103 -> Play_Tab @0x1a9d68)', () => {
  const sess = createRoP6Session({ chunks });
  sess.loadDefOffset(2000, false); // the hub band op74 arms in 2101 (@0x14a382 -> SetScriptOffset(v,0) @0x176460)
  sess.fireBlock(2006);
  const first = answerMotionButVerdicts(sess, 3000, ['qte']);
  assert.equal(first.kind, 'qte', '2006 reaches the QTE park (its op3 calls 2103)');
  const qteEv = first.evs.find((e) => e.k === 'qte');
  assert.ok(qteEv, 'the op141 park event carries its name/args/bytes');
  assert.equal(qteEv.op, 141);
  assert.ok(qteEv.bytes instanceof Uint8Array && qteEv.bytes.length === 16, `raw fwd bytes ride the event (16 for op141; got ${qteEv.bytes && qteEv.bytes.length})`);
  // the committed spec (5754afe src/render/rop6/qte.js OP DECODE) reads the
  // SHIPPED block-2103 operands byte-exact from those bytes:
  const spec = roP6QteSpec(141, qteEv.bytes);
  assert.equal(spec.kind, 'tab');
  assert.equal(spec.budget, 50, 'u16@12 = +0x8 budget @0x1a43e6 (allowed misses)');
  assert.equal(spec.win, 7, 'u16@16 -> [QTE+4] @0x1a9dbc (the WIN script, RELATIVE — the band add is @0x177990)');
  assert.equal(spec.lose, 8, 'u16@18 -> [QTE+8] @0x1a9dbe (the LOSE script)');
  // an unearned/invalid call must NOT release and must NOT throw (refusal discipline):
  assert.ok(sess.resolveQte(0, spec.win).refusal.startsWith('rop6-qte-verdict-invalid'), 'verdict 0 is not +0xc (1/2 only @0x1a9ed8)');
  assert.ok(sess.resolveQte(1, undefined).refusal.startsWith('rop6-qte-script-not-integer'), 'a confused caller cannot unlock the park');
  for (let i = 0; i < 30; i++) assert.equal(sess.tick(9000 + i * 16).waits.includes('qte'), true, 'still parked after the refused calls');
  // THE EARNED VERDICT (a press inside the tab circle — the win rule is the
  // render model's @0x1a3286/@0x1a3cc8; here the test hands the model's verdict
  // to the verb exactly as the loop will): the fire is RELATIVE id 7.
  const r = sess.resolveQte(ROP6_VM_QTE_WIN, spec.win);
  assert.deepEqual({ fired: r.fired }, { fired: 7 });
  const firedEv = sess.takeEvents().find((e) => e.k === 'verdict-fire');
  assert.ok(firedEv && firedEv.kind === 'qte' && firedEv.id === 7, 'verdict-fire carries the relative id; the loop adds the band (2007) through the SAME lane as a select answer');
  const fin = answerMotionButVerdicts(sess, 3000, []);
  assert.equal(fin.st.status, 'done', 'after the release, 2103 returns (op2) and 2006 drains to its outermost End');
});

test('rop6 vm: [p6-AC] verdict verbs release the WHOLE kind (QTE destroy-after-run) and -1 runs nothing', () => {
  // a double qte park with one release is synthetic BY NECESSITY: no shipped
  // block parks two QTEs the same way. The RELEASE SHAPE (destroy the
  // singleton -> every parked Play_*/Set_TabRushNode sees IsActivated false
  // @0x1a9b34) is what this pins.
  const sys = [{ id: 10, cmds: [
    synthCmd(135, 12, { args: new Array(12).fill(0) }),
    synthCmd(140, 12, { args: new Array(12).fill(0) }),
    synthCmd(2, 0, {}),
  ] }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess.fireBlock(10);
  const st0 = sess.tick(1000);
  assert.equal(st0.status, 'busy');
  assert.deepEqual(sess.state().threadOps, [135], 'ONE thread-op slot at a time (@0x14ba8c replaces the list): op140 runs only after op135 releases');
  const r = sess.resolveQte(ROP6_VM_QTE_LOSE, 8);
  assert.equal(r.fired, 8);
  const st1 = sess.tick(1016);
  assert.equal(st1.status, 'busy');
  assert.deepEqual(sess.state().threadOps, [140], 'after the release the walk reaches op140 and re-parks the SAME kind');
  const rB = sess.resolveQte(ROP6_VM_QTE_LOSE, 8);
  assert.equal(rB.fired, 8);
  assert.equal(sess.tick(1032).status, 'done', 'the second release drains the block (per-park release, kind stays parked while another Play_* arms it)');
  // -1 sentinel: fires NOTHING (@0x1a9bca / @0x15bcb0) — and [p6-AS step 6]
  // retract: the talent -1 is a FIRE-ONLY no-op on an ARMED op142 (op145
  // first: shadow 7 — a FRESH op142 would stop by name instead). The fire and
  // the 'talk' motion park stay separate.
  const t = [{ id: 11, cmds: [synthCmd(145, 16, { args: new Array(16).fill(0) }), synthCmd(142, 16, { args: new Array(16).fill(0) }), synthCmd(2, 0, {})] }];
  const sess2 = createRoP6Session({ chunks: synthChunks(t, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]) });
  sess2.fireBlock(11);
  assert.equal(sess2.tick(1000).waits.includes('talk'), true, 'op145 parks talk first');
  sess2.resolveTalk();
  assert.equal(sess2.tick(1016).waits.includes('talk'), true, 'the armed op142 parks talk (shadow 7 > 4)');
  const r2 = sess2.resolveTalent(-1);
  assert.equal(r2.fired, null);
  assert.deepEqual(sess2.takeEvents().filter((e) => e.k === 'verdict-fire'), [], 'the -1 leg runs nothing (GetSelectScpNum -1 @0x15bcb0)');
  assert.ok(sess2.tick(1016).waits.includes('talk'), 'the fire alone does NOT release the motion park (separation of fire vs park)');
  sess2.resolveTalk();
  const fin2 = sess2.tick(1032);
  assert.equal(fin2.status, 'done', 'the motion verb releases — the walk drains to the outermost End');
});

test('rop6 vm: [p6-AC] the field lanes: loadField arms like ShowField ONLY while unlocked; fieldTap runs the @0x1aca80 collision fire; mapFirstScript runs the @0x177a70 id-0 leg', () => {
  const sess = createRoP6Session({ chunks });
  // nothing loaded = named refusals, never a crash:
  assert.ok(sess.fieldTap({ objectId: 2 }).refusal.startsWith('rop6-field-tap-no-field'));
  assert.ok(sess.mapFirstScript().refusal.startsWith('rop6-map-first-no-field'));
  assert.ok(sess.fieldTap({}).refusal.startsWith('rop6-field-tap-bad-object'));
  assert.ok(String(sess.loadField({ fieldNo: -1 }).refusal).startsWith('rop6-field-load-bad-map'));
  assert.ok(String(sess.loadField({ fieldNo: 1, objects: [{ nope: 1 }] }).refusal).startsWith('rop6-field-load-bad-object'));
  // the map-1 operands the playthrough taps with (probe over 1_1.bin THIS round):
  // triggers uid 2..8 carry scriptNo 20..80 at record u32@+0x2c (@0x1ad58d).
  const objects = [{ uid: 2, scriptNo: 20 }, { uid: 6, scriptNo: 60 }, { uid: 9, scriptNo: -1 }];
  // UNLOCKED (fresh / op74 state): ShowField arms the record band @0x177ad2-94
  sess.loadDefOffset(0, false);
  const ok = sess.loadField({ fieldNo: 1, band: 2000, objects });
  assert.equal(ok.loaded, true);
  assert.equal(sess.defOffsetState().defOffset, 2000, 'band 2000 armed from the field record (the prologue op74 arm agrees with the record — the census route witness)');
  // the collision fire @0x1aca80: RunEventScript(scriptNo, 0) = scriptNo + band
  assert.deepEqual({ ...sess.fieldTap({ objectId: 2 }) }, { fired: 2020, scriptId: 2020, scriptNo: 20 }, 'scriptId rides too (ROP6_FIELDTAP_CONTRACT, the ui lane)');
  assert.deepEqual({ ...sess.fieldTap({ objectId: 6 }) }, { fired: 2060, scriptId: 2060, scriptNo: 60 });
  // the gates @0x1aca08 itself reads:
  assert.ok(sess.fieldTap({ objectId: 5 }).refusal.startsWith('rop6-field-tap-unknown-object'), 'no such child (FindChildObject @0x1ab7b1 lane)');
  assert.ok(sess.fieldTap({ objectId: 9 }).refusal.startsWith('rop6-field-tap-no-event'), 'scriptNo < 0: the cmp #0; blt @0x1aca70-72 fires NOTHING — named here');
  assert.ok(sess.fieldTap({ objectId: 'x' }).refusal.startsWith('rop6-field-tap-bad-object'));
  // LOCKED (op73 set [Event+8]=1): ShowField SKIPS the record arm (@0x177ac4
  // cbnz) — 2100's ChangeMap+SetScriptOffset(2101,1) leg, the round-6 witness:
  sess.loadDefOffset(2101, true);
  sess.loadField({ fieldNo: 1, band: 2000, objects });
  assert.equal(sess.defOffsetState().defOffset, 2101, 'the locked arm survives the record (pack 6 divergence: the CALLER bool gates, no lock byte at the add)');
  assert.deepEqual({ ...sess.fieldTap({ objectId: 2 }) }, { fired: 2121, scriptId: 2121, scriptNo: 20 }, 'the fire adds the CURRENT [Event+4], locked or not (@0x177990)');
  // RunMapFirstScript @0x177a28: slot -1 -> RunEventScript(0, 0) @0x177a70-74
  // = the armed offset as the ABSOLUTE id — this is the lane that fires hub
  // 2000 (block 2000 has no op3 caller anywhere: probe over all 367 chunks).
  const mf = sess.mapFirstScript();
  assert.deepEqual({ fired: mf.fired, via: mf.via }, { fired: 2101, via: 'map-first-band' }, 'slot -1 fires the armed 2101 (2101 was locked — the 2100 leg)');
  assert.equal(sess.fieldState().firstScript, -1, '@0x177a4e one-shot clear');
  // the EpiGoal-arm shape (@0x176424 stores an ABSOLUTE id into Map+0x18): a
  // loaded slot fires RAW through the flag-1 leg (@0x177a42-44 passes 1), then
  // clears — the five record/arm-only ending heads (Y §2) ride this lane.
  sess.loadField({ fieldNo: 1, band: 2000, objects, firstScript: 30006 });
  const mf2 = sess.mapFirstScript();
  assert.deepEqual({ fired: mf2.fired, via: mf2.via }, { fired: 30006, via: 'map-first-slot' }, 'an armed slot fires RAW — no band add on the flag-1 leg');
  assert.equal(sess.fieldState().firstScript, -1, 'one-shot');
  // with the slot back at -1 and the lock clear, the next map-first fires the
  // (record-armed) band again — the loop's real cross leg:
  sess.loadDefOffset(2000, false);
  sess.loadField({ fieldNo: 1, band: 2000, objects });
  assert.equal(sess.mapFirstScript().fired, 2000, 'cleared back to the band leg (-1) after one shot');
});

test('rop6 vm: [p6-AC] the verdict + field lanes are the BYTES pinned in the guest binary (every site re-read THIS round)', () => {
  // __InputProc_Collision @0x1aca08: the press pair, the reload, the gate, the fire.
  assert.equal(u16(0x1aca14), 0xf9b0);
  assert.equal(u16(0x1aca16), 0x5014, 'ldrsh.w r5,[r0,#0x14] — the PRESS X (NOT the fire operand)');
  assert.equal(u16(0x1aca18), 0xf9b0);
  assert.equal(u16(0x1aca1a), 0x2016, 'ldrsh.w r2,[r0,#0x16] — the PRESS Y');
  assert.equal(u16(0x1aca30), 0xf04f);
  assert.equal(u16(0x1aca32), 0x35ff, 'mov.w r5,#-1 — the no-fire default before the reload');
  assert.equal(u16(0x1aca70), 0x2d00, 'cmp r5,#0');
  assert.equal(u16(0x1aca72), 0xdba6, 'blt — negative scriptNo fires NOTHING');
  assert.equal(u16(0x1aca78), 0x2200, 'movs r2,#0 — RunEventScript(id, FALSE) -> the band add @0x177990');
  assert.equal(blTarget(0x1aca80), 0x17799c, 'the collision fire: bl Event::RunEventScript');
  assert.equal(u16(0x1aca56), 0xf993);
  assert.equal(u16(0x1aca58), 0x202a, 'ldrsb.w r2,[r3,#0x2a] — the Item-singleton mode gate (visual leg only)');
  // GetScriptNumber @0x1ad58d (record u32@+0x2c) + IsHasEvent @0x1ad579
  // (flags & 0x1000 AND value >= 0 through the mvns/lsrs idiom — trap #1 read).
  assert.equal(u16(0x1ad58c), 0x6843, 'ldr r3,[r0,#4] (record)');
  assert.equal(u16(0x1ad58e), 0x6ad8, 'ldr r0,[r3,#0x2c]');
  assert.equal(u16(0x1ad57c), 0xf410);
  assert.equal(u16(0x1ad57e), 0x5080, 'ands r0,r0,#0x1000 (flags bit 12)');
  assert.equal(u16(0x1ad584), 0x43c0, 'mvns r0,r0');
  assert.equal(u16(0x1ad586), 0x0fc0, 'lsrs r0,#0x1f — >= 0 survives (so -1/0xFFFFFFFF fails)');
  // RunSavedScriptNum @0x177964: the flag-0 add vs the flag-1 raw leg.
  assert.equal(u16(0x177978), 0xb152, 'cbz r2 -> @0x177990 (the ADD leg)');
  assert.equal(u16(0x177990), 0x6863, 'ldr r3,[r4,#4]');
  assert.equal(u16(0x177992), 0x18c9, 'adds r1,r1,r3 — id + defOffset');
  assert.equal(blTarget(0x17797a), 0x13f5b0, 'the flag-1 leg: FireScript(id) RAW (op211 fires 10 absolute @0x14a89c movs r1,#0xa + @0x14a89e movs r2,#1)');
  assert.equal(u16(0x14a89c), 0x210a, 'op211 mismatch leg: r1 = 10');
  assert.equal(u16(0x14a89e), 0x2201, 'op211 mismatch leg: r2 = 1 (the flag-1 raw fire — Y hunk (1), bytes agree)');
  // SetScriptOffset @0x176460 + Map::ShowField arms it ONLY unlocked, then
  // RunMapFirstScript via the tail b.w.
  assert.equal(u16(0x176460), 0x6041, 'str r1,[r0,#4]');
  assert.equal(u16(0x176462), 0x7202, 'strb r2,[r0,#8]');
  assert.equal(u16(0x177ac4), 0x7a03, 'ldrb r3,[r0,#8] — the lock byte');
  assert.equal(u16(0x177ac6), 0xb953, 'cbnz — LOCKED skips the record arm');
  assert.equal(u16(0x177ad2), 0x6a19, 'ldr r1,[r3,#0x20] — the field record BAND');
  assert.equal(blTarget(0x177ad4), 0x176460, 'bl SetScriptOffset(band, 0)');
  // @0x177ae6 is a TAIL b.w (not bl — a BL-only decoder misreads it): raw pin.
  assert.equal(u16(0x177ae6), 0xf7ff);
  assert.equal(u16(0x177ae8), 0xbf9f, 'b.w #0x177a28 — Map::ShowField tails RunMapFirstScript');
  // RunMapFirstScript @0x177a28: the Map+0x18 slot read, the -1 band leg (id 0),
  // the raw slot leg (flag 1), the one-shot clear.
  assert.equal(u16(0x177a3c), 0x6999, 'ldr r1,[r3,#0x18] — the PENDING SLOT on Singleton<Map> @0x93d118 (got resolved to 0x9538c0 this round)');
  assert.equal(u16(0x177a3e), 0x1c4a, 'adds r2,r1,#1');
  assert.equal(u16(0x177a40), 0xd016, 'beq -> @0x177a70 (the -1 band leg)');
  assert.equal(u16(0x177a42), 0x2201, 'movs r2,#1 — a >= 0 slot fires RAW');
  assert.equal(blTarget(0x177a44), 0x17799c, 'bl RunEventScript(slot, 1)');
  assert.equal(u16(0x177a4e), 0x619a, 'str r2(-1),[r3,#0x18] — one-shot clear');
  assert.equal(u16(0x177a70), 0x2100, 'movs r1,#0 — the id-0 band fire');
  assert.equal(blTarget(0x177a74), 0x17799c, 'bl RunEventScript(0, 0) — fires the armed offset ABSOLUTE');
  // Map::Init @0x17628c arms the fresh slot -1 (@0x177a3c reads it); ChangeMap
  // @0x15f2f8 stores map/sub on the SAME singleton (the field lane the loop
  // mirrors when it loads the record).
  assert.equal(u16(0x17628c), 0xf04f);
  assert.equal(u16(0x17628e), 0x33ff, 'mov.w r3,#-1');
  assert.equal(u16(0x17629c), 0x6183, 'Map::Init: str r3,[r0,#0x18]');
  assert.equal(u16(0x15f318), 0x6099, 'ChangeMap: str r1,[X,#8] (map)');
  assert.equal(u16(0x15f31a), 0x60da, 'ChangeMap: str r2,[X,#0xc] (sub)');
  // the IngameClose +0x330 leg (Y hunk (2) — the op196 owner READ):
  assert.equal(u16(0x15e19e), 0x2200, 'movs r2,#0 — flag 0: the close fire ADDS the band too');
  assert.equal(u16(0x15e1a0), 0xf8d3);
  assert.equal(u16(0x15e1a2), 0x1330, 'ldr.w r1,[r3,#0x330] — the op196 value');
  assert.equal(u16(0x15e1a8), 0xf019);
  assert.equal(u16(0x15e1aa), 0xbbf8, 'b.w #0x17799c — IngameGame::IngameClose owns the READ (the refused-owner note retires; a TAIL branch, raw-pinned)');
  // MiniGame_QTE Update: the verdict legs — win id [QTE+4] @0x1a9bc6, lose id
  // [QTE+8] @0x1a9bea rejoining the SHARED fire block @0x1a9bcc (bge @0x1a9bee),
  // arg2=0 (@0x1a9bce) so both ADD the band; a negative id skips to the destroy
  // (@0x1a9bca blt); the delete legs @0x1a9bd8-@0x1a9be6 run AFTER @0x1a9bd4.
  assert.equal(u16(0x1a9bc6), 0x6879, 'ldr r1,[r7,#4] — the WIN script id');
  assert.equal(u16(0x1a9bc8), 0x2900, 'cmp r1,#0');
  assert.equal(u16(0x1a9bca), 0xdb05, 'blt @0x1a9bd8 — negative id runs NOTHING, still destroys');
  assert.equal(u16(0x1a9bce), 0x2200, 'movs r2,#0 — arg2 = 0 (the band-add fire @0x177990)');
  assert.equal(blTarget(0x1a9bd4), 0x17799c, 'win: RunEventScript([QTE+4], 0) BEFORE the delete leg @0x1a9bd8');
  assert.equal(u16(0x1a9bea), 0x68b9, 'ldr r1,[r7,#8] — the LOSE script id (state-2 leg)');
  assert.equal(u16(0x1a9bee), 0xdaed, 'bge @0x1a9bcc — lose rejoins the SAME flag-0 fire block');
  // Talent QuitSelectState: read +0x275, GetSelectScpNum, guard -1, run flag-0.
  assert.equal(u16(0x15bca4), 0xf990);
  assert.equal(u16(0x15bca6), 0x1275, 'ldrsb.w r1,[r0,#0x275] — the answer @0x15b3a6 wrote');
  assert.equal(blTarget(0x15bcac), 0x15a5f8, 'bl GetSelectScpNum(answer) — the +0x38/+0x3c/+0x40 triple');
  assert.equal(u16(0x15bcb0), 0x1c43, 'adds r3,r0,#1');
  assert.equal(u16(0x15bcb4), 0xd006, 'beq @0x15bcc4 — the -1 sentinel skips the script');
  assert.equal(u16(0x15bcb8), 0x2200, 'movs r2,#0 — flag 0: the talent fire ADDS the band');
  assert.equal(blTarget(0x15bcc0), 0x17799c, 'QuitSelectState -> RunEventScript — THE talent release');
  // Keypad: the panel OnDraw runs the pending slot (the minigame release spine).
  assert.equal(blTarget(0x1a9836), 0x17799c, 'Keypad m_pnlHighestLayer__OnDraw -> RunEventScript');
  assert.equal(blTarget(0x1a8a76), 0x17799c, 'RollNumber OnDraw -> RunEventScript');
});

// ---------------------------------------------------------------------------
// [p6-AJ] THE IngameEvent+4 ARM BYTE, THE CHAPTER-CLEAR WRITE, THE PARK KEYS,
// THE SOUND ACTION — session level, real shipped blocks.
// ---------------------------------------------------------------------------

test('rop6 vm: [p6-AJ] the IngameEvent+4 one-shot byte arms from the real cases and consumes once (@0x15f30c/@0x15f324/@0x1650e4)', () => {
  const collect = (id) => {
    const s = createRoP6Session({ chunks });
    const evs = [];
    s.fireBlock(id);
    for (let i = 0; i < 3000; i += 1) {
      const st = s.tick(1000 + i * 16);
      evs.push(...s.takeEvents());
      if (st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
      if (st.status === 'done') break;
      if (st.status === 'busy') {
        for (const w of st.waits) {
          if (w === 'delay') continue;
          if (ROP6_VM_SEAM_KINDS.verdict.includes(w)) return { s, evs, stop: `seam:${w}` };
          if (w === 'choice') { const o = s.vmChoiceState(); if (!(o.answers.length > 0 && s.answerChoice(0) === null)) s.timeoutChoice(); continue; }
          const v = { text: 'advanceText', printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono', field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField', camera: 'resolveCamera', camera2: 'resolveCamera', obj: 'resolveObj', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover', effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', talk: 'resolveTalk', goal: 'resolveGoal', flashlight: 'resolveFlashLight', network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet' }[w];
          if (v) s[v](); else return { s, evs, stop: `seam:${w}` };
        }
      }
    }
    return { s, evs, stop: 'end' };
  };
  // op72 (block 1010): arm 1 — the owed field re-show.
  const a = collect(1010);
  assert.equal(a.s.ingameArm(), 1, 'op72 -> ChangeMap @0x15f30c strb 1,[r0,#4]');
  assert.equal(a.s.consumeIngameArm(), 1);
  assert.equal(a.s.ingameArm(), 0, '@0x165102 strb 0 — one shot');
  // op79/op197 (block 30006): op79 arms 4 (@0x14a322 ExitEvent(4)); op197 arms
  // NOTHING (@0x14b352 tails the epilogue) — the FINAL arm of the burst is 4.
  const c = collect(30006);
  assert.equal(c.s.ingameArm(), 4, 'the close block ends on the ExitEvent(4) arm — SetIngameState(8), NOT the ShowField 6');
  // and no ChangeMap in it: the 39,618-root old-vs-new walk measured ZERO
  // bursts that mix a ChangeMap arm with an ExitEvent arm (probe-old-vs-new.mjs).
  assert.equal(c.evs.filter((e) => e.k === 'map').length, 0, 'no ChangeMap in the closing block');
});

test('rop6 vm: [p6-AJ] chapter clear: op79/197 -> SetSwitchClear(-1) reads [GS+6] and writes epiState 3 (@0x1485b4-@0x1485bc), fresh store refuses by name', () => {
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.epiNum, -1, 'fresh [GS+6] = -1 (@0x1507a0)');
  const s = createRoP6Session({ chunks, gs });
  // FRESH: the clear lane must write NOTHING and never throw.
  const stop1 = driveBlock(s, 30006);
  assert.equal(stop1, 'done', 'the closing block drains under the documented protocol (clear is a motion-class park, not a verdict)');
  const clears = s.takeEvents().filter((e) => e.k === 'chapter-clear');
  assert.ok(clears.length >= 2, `op79 AND op197 both clear (got ${clears.length}) — the 12-call/6-close shape`);
  assert.equal(clears[0].id, -1, 'the id is the ldrsheq [GS+6] read-through');
  assert.match(String(clears[0].refused), /rop6-setepistate-id--1/, 'the negative index footgun is refused BY NAME, not reproduced');
  assert.equal(gs.getEpiState(0), 0);
  // ARMED: StartGame's episode leg writes [GS+6]=9, then the SAME block clears 9.
  const gs2 = createRoP6GameSwitch({});
  const s2 = createRoP6Session({ chunks, gs: gs2 });
  assert.equal(s2.setCurEpisodeIdx(9).epiNum, 9, 'SetCurEpisodeIdx @0x15079c strh r1,[r0,#6]');
  const stop2 = driveBlock(s2, 30006);
  assert.equal(stop2, 'done');
  const evs2 = s2.takeEvents().filter((e) => e.k === 'chapter-clear');
  assert.ok(evs2.length >= 2, 'both clear legs emit by name');
  assert.equal(evs2[0].id, 9);
  assert.equal(evs2[0].state, 3);
  assert.equal(gs2.getEpiState(9), 3, 'epi 9 CLEARED through the real op79/197 lane (GetEpiState @0x152c88 reads 3)');
  // The second run RE-CLEARS idempotently (value 3 again, old=3 -> writes again).
  const stop3 = driveBlock(s2, 30006);
  assert.equal(stop3, 'done');
  assert.equal(gs2.getEpiState(9), 3);
});

test('rop6 vm: [p6-AJ] the park events carry the RESOLVED keys (AB §3 rows: keypad 1087 -> "1189", slide 6368 -> 1..9 digits, talent label Hangul)', () => {
  const driveToPark = (id, kind) => {
    const s = createRoP6Session({ chunks });
    s.fireBlock(id);
    for (let i = 0; i < 3000; i += 1) {
      const st = s.tick(1000 + i * 16);
      const evs = s.takeEvents();
      for (const e of evs) if (e.k === kind) return { s, e };
      if (st.status === 'refused' || st.status === 'done') break;
      if (st.status === 'busy') {
        for (const w of st.waits) {
          if (w === kind) break;
          if (w === 'delay') continue;
          if (w === 'choice') { const o = s.vmChoiceState(); if (!(o.answers.length > 0 && s.answerChoice(0) === null)) s.timeoutChoice(); continue; }
          const v = { text: 'advanceText', printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono', field: 'resolveField', fieldzoom: 'resolveField', flashlightcam: 'resolveField', camera: 'resolveCamera', camera2: 'resolveCamera', obj: 'resolveObj', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover', effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', talk: 'resolveTalk', goal: 'resolveGoal', flashlight: 'resolveFlashLight', network: 'resolveNet', clear: 'resolveNet', costume: 'resolveNet' }[w];
          if (v) s[v](); else break;
        }
      }
    }
    return null;
  };
  const kp = driveToPark(9400, 'minigame');
  assert.ok(kp, '9400 parks the keypad');
  assert.equal(kp.e.keyText, '1189', 'AB §3 EXACT: stream[bank+1087] = "1189" — the operand digits (1087) would have misjudged every earned press');
  const sl = driveToPark(3101, 'qte');
  assert.ok(sl, '3101 parks the slide');
  assert.match(String(sl.e.keyText), /^[1-9]{2,}$/, 'AB §3: slide runs are 1..9 digit strings over the bank');
  const tl = driveToPark(8351, 'talent');
  assert.ok(tl && tl.e.op === 142, '8351 arms the talent machine (op142 StartTalent)');
  assert.match(String(tl.e.keyText), /[\uAC00-\uD7A3]/, 'the +0x60 run is the HANGUL MISSION LABEL (content, not a verdict key — AB §3)');
  // dial-lock op232 deliberately carries NO keyText (source refused, AB §3/§5).
  const dl = driveToPark(222075, 'minigame');
  assert.ok(dl && dl.e.op === 232, '222075 parks dialLock');
  assert.equal(dl.e.keyText, undefined, 'op232 emits no keyText (refused source)');
  // [p6-AO step b] T233 passDecode DOES carry keyText (AW §9.9/§9.11 hunk).
  const pd = driveToPark(357037, 'minigame');
  assert.ok(pd && pd.e.op === 233, '357037 parks passDecode');
  assert.equal(pd.e.keyText, '962', 'T233 key = u32@8 via the text bank (T case @0x19a5ca -> Create @0x1fd9b4; AW §9.2 shipped ("962",6,35,36))');
});

test('rop6 vm: [p6-AJ] the sound emit carries the byte-built action; the target/loop u8s come from the RAW window (@0x14ad1a legs)', () => {
  const s = createRoP6Session({ chunks });
  s.fireBlock(2009);
  let seen = [];
  for (let i = 0; i < 4000; i += 1) {
    const st = s.tick(1000 + i * 16);
    seen.push(...s.takeEvents().filter((e) => e.k === 'sound'));
    if (st.status === 'done' || st.status === 'refused') break;
    if (st.status === 'busy' && (st.waits || []).includes('text')) s.advanceText();
  }
  assert.ok(seen.length >= 2, `sound events (${seen.length})`);
  for (const e of seen) assert.ok(e.action && typeof e.action.k === 'string', 'every sound emit carries its action');
  const bgm = seen.find((e) => e.action.k === 'EvtPlaySound' && e.action.bus === 0);
  assert.equal(bgm.action.id, 472);
  assert.equal(bgm.action.loop, 255, 'loop u8@10 from the raw bytes (cmdArgsOut would not carry it)');
  assert.equal(bgm.action.target, 100, 'target u8@14 from the raw bytes');
});

// ---- [p6-AS step 6] the surface-wave interpreter legs (H-CA2/H-CB2/H-CF1/H-CF1b/F-LOOP1/H-CD2) ----

test('rop6 vm: [p6-AS step 6] H-CA2: op68 (block 45005) suspends with the popup opts and resumes on the close pair', () => {
  // op68 SetTextPopup u32@8 = 0x8da (chunk 46): the ONLY script op whose
  // legs call ShowPopup_* (@0x15f344; the other 46 OnlyText callers are
  // UI/NetCB/menu — re-censused this round).
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(45005);
  const evs = [];
  let waits = [];
  for (let i = 0; i < 800; i++) {
    const st = sess.tick(1000 + i * 16);
    evs.push(...sess.takeEvents());
    waits = sess.waits();
    if (waits.includes('printpopup')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue; // idle / yield: keep pumping (driveBlock protocol)
    for (const w of waits) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof sess[verb] === 'function') sess[verb]();
    }
  }
  assert.ok(waits.includes('printpopup'), 'the script suspends on the [obj+6] park (@0x14808a)');
  const pop = evs.find((e) => e.k === 'print-popup');
  assert.ok(pop, 'a print-popup emit fired');
  assert.deepEqual(pop.popup, { kind: 'only', title: null, short: 0, hideCancel: false },
    'the showRoP6Popup opts (text, NULL, s0, b0 @0x15f334-44; the X shows iff bool==0 @0x18e70a)');
  assert.ok(pop.text && pop.text.length > 0, 'real popup text rides along');
  sess.resolvePrintPopup(true, 1); // the close pair: confirm=[0x1f1] bool, pressed=[0x1f0] s8
  const closes = sess.takeEvents().filter((e) => e.k === 'popup-close');
  assert.equal(closes.length, 1, 'one close event');
  assert.equal(closes[0].confirm, true, 'confirm = the [0x1f1] bool (@0x18e7d4)');
  assert.equal(closes[0].pressed, 1, 'pressed = the [0x1f0] s8 (@0x18e7e4)');
  assert.equal(closes[0].block, 45005);
  sess.tick(99999); // the waiter re-polls [obj+6] on the next tick
  assert.ok(!sess.waits().includes('printpopup'), 'PopCloseCB released the park (strb 0,[r0,#6] @0x15e964)');
  sess.resolvePrintPopup(); // argless = the legacy release: no pair event
  assert.equal(sess.takeEvents().filter((e) => e.k === 'popup-close').length, 0);
});

test('rop6 vm: [p6-AS step 6] H-CF1: mono-show win/params on real ops + the backlog line', () => {
  // Block 3110 op69 (args 6e 0d 00 00 | 28 00 | 0a 00): win 0 (r1=0 @0x14a4aa),
  // params = the census row PAST the text offset ([0x28, 0xa]).
  const s69 = createRoP6Session({ chunks });
  s69.fireBlock(3110);
  const e69 = [];
  for (let i = 0; i < 1200; i++) {
    const st = s69.tick(1000 + i * 16);
    e69.push(...s69.takeEvents());
    if (e69.some((e) => e.k === 'mono-show')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue;
    for (const w of s69.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof s69[verb] === 'function') s69[verb]();
    }
  }
  const m69 = e69.find((e) => e.k === 'mono-show');
  assert.ok(m69, 'block 3110 emits mono-show');
  assert.equal(m69.win, 0);
  assert.deepEqual(m69.params, [0x28, 0x0a], 'params past the text offset (arg 0 is the offset itself)');
  // Block 2006 op70 (00*4 | 0a 00 | 1e 00 | 0a 00): win 1 (r1=1 @0x14a474).
  const s70 = createRoP6Session({ chunks });
  s70.fireBlock(2006);
  const e70 = [];
  for (let i = 0; i < 1200; i++) {
    const st = s70.tick(1000 + i * 16);
    e70.push(...s70.takeEvents());
    if (e70.some((e) => e.k === 'mono-show')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue;
    for (const w of s70.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof s70[verb] === 'function') s70[verb]();
    }
  }
  const m70 = e70.find((e) => e.k === 'mono-show');
  assert.ok(m70, 'block 2006 emits mono-show');
  assert.equal(m70.win, 1);
  assert.deepEqual(m70.params, [0x0a, 0x1e, 0x0a]);
  // H-CB3: non-empty mono text appends a backlog line {text, speaker:-1}.
  const bl = s69.vmPrintState().backlog;
  assert.ok(bl.length >= 1, 'mono text logged to the backlog');
  assert.equal(bl[bl.length - 1].speaker, -1, 'mono has no speaker leg (@0x1639c4 writes none)');
});

test('rop6 vm: [p6-AS step 6] H-CB2: the backlog clears at fireBlock + op72/op73 + reserved-op3', () => {
  // Block 2009 carries op73 (FirstTalkWindow @0x162714) AND op64 text: the
  // op64 appends, the op73 unconditional CloseBackLogAndPrintWindow
  // (@0x163e94) clears — net backlog 0 at the block end.
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(2009);
  let sawText = false;
  for (let i = 0; i < 1200; i++) {
    const st = sess.tick(1000 + i * 16);
    const evs = sess.takeEvents();
    if (evs.some((e) => e.k === 'print')) sawText = true;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue; // idle / yield: keep pumping (driveBlock protocol)
    for (const w of sess.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof sess[verb] === 'function') sess[verb]();
    }
  }
  assert.ok(sawText, 'block 2009 printed text (which logs)');
  assert.equal(sess.vmPrintState().backlog.length, 0, 'op73 cleared the log (@0x163e94, unconditional)');
  // fireBlock clears too (FireScript Reset @0x142d78): seed via block 3110's
  // mono, then fire an empty block and watch the log drain.
  const s2 = createRoP6Session({ chunks });
  s2.fireBlock(3110);
  for (let i = 0; i < 1200; i++) {
    const st = s2.tick(2000 + i * 16);
    const seeded = s2.takeEvents();
    if (seeded.some((e) => e.k === 'mono-show')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue;
    for (const w of s2.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof s2[verb] === 'function') s2[verb]();
    }
  }
  assert.ok(s2.vmPrintState().backlog.length >= 1, 'mono seeded the log');
  s2.fireBlock(2100); // reserved-op3 inside ALSO clears (RunRunningReserved @0x147a4e-6e)
  s2.tick(9000);
  s2.takeEvents();
  assert.equal(s2.vmPrintState().backlog.length, 0, 'fireBlock + the reserved-op3 leg cleared it');
});

test('rop6 vm: [p6-AS step 6] H-CF1b: setSkip/changeAutoMode/openBacklog/setStaffWord verbs', () => {
  const sess = createRoP6Session({ chunks });
  assert.equal(typeof sess.setSkip, 'function');
  assert.equal(typeof sess.changeAutoMode, 'function');
  assert.equal(typeof sess.openBacklog, 'function');
  assert.equal(typeof sess.setStaffWord, 'function');
  assert.equal(typeof sess.resolveMono, 'function');
  sess.setSkip(1); // SetSkip(1): [ev+0xd4]=1 @0x15f395-97
  assert.equal(sess.vmPrintState().skip, true);
  sess.setSkip(0);
  assert.equal(sess.vmPrintState().skip, false);
  assert.equal(sess.changeAutoMode(0), true, 'changeAutoMode ALWAYS toggles (eor @0x15f5a0 — even 0)');
  assert.equal(sess.vmPrintState().auto, true);
  sess.openBacklog(); // clears auto idempotently and opens the backlog UI (StartBacklog @T 0x1b0498)
  assert.equal(sess.vmPrintState().backlogOpen, true);
  assert.equal(sess.vmPrintState().auto, false, 'openBacklog clears auto when active');
  sess.closeBacklog();
  assert.equal(sess.vmPrintState().backlogOpen, false);
  sess.openBacklog(); // never turns auto ON when already OFF
  assert.equal(sess.vmPrintState().backlogOpen, true);
  assert.equal(sess.vmPrintState().auto, false, 'openBacklog leaves auto OFF when already OFF');
  assert.equal(sess.changeAutoMode(1), true);
  assert.equal(sess.changeAutoMode(1), false);
  assert.equal(sess.setStaffWord(10), 10, 'press stores 10 (@0x16352c)');
  assert.equal(sess.setStaffWord(5), 5, 'release stores 5');
  assert.equal(sess.setStaffWord(7), 7, 'the device stores r0 verbatim (only 10/5 ship, but the port invents no clamp)');
});

test('rop6 vm: [p6-AS step 6] F-LOOP1: op221 (block 2001) advances on fresh -1, parks when armed', () => {
  // The goal-index register is s16 @GS+0x31afe (movw 0x1afe/movt 3 @0x14a6ce-2
  // — the old 0x35fe comment was wrong); fresh -1 advances (@0x14a6de).
  const fresh = createRoP6Session({ chunks });
  assert.equal(fresh.gameSwitch.getGoalIdx(), -1, 'fresh tailSlot -1 (strh @0x1528ba on the @0x1535a0 call)');
  fresh.fireBlock(2001);
  const evs = [];
  let sawGoalWait = false;
  let endStatus = null;
  for (let i = 0; i < 800; i++) {
    const st = fresh.tick(1000 + i * 16);
    evs.push(...fresh.takeEvents());
    if (fresh.waits().includes('goal')) sawGoalWait = true;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) { endStatus = st.status; break; }
    if (st.status !== 'busy') continue; // idle / yield: keep pumping (driveBlock protocol)
    for (const w of fresh.waits()) {
      if (w === 'goal') continue; // NEVER resolve goal here: the advance must clear itself
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof fresh[verb] === 'function') fresh[verb]();
    }
  }
  assert.equal(endStatus, 'done', 'op221 on fresh -1 drains to done with NO goal verb');
  assert.equal(evs.some((e) => e.k === 'map-mission'), false, 'no map-mission (@0x14a6de adds/beq advance)');
  assert.equal(evs.some((e) => e.k === 'goal-show'), false, 'no goal-show either');
  assert.ok(sawGoalWait, 'the thread slot installs transiently ([eng+0x1c]=op @0x14ba8c) and the poll clears it (no busy count)');
  // Armed: tailSlot 0 + showGoal 0 -> startMapMission + map-mission emit
  // + goal-show + goal park (the showGoal pool has no script writer, so
  // the host injects the read; a nonzero showGoal would skip map-mission).
  const armed = createRoP6Session({ chunks, gameState: { getShowGoal: () => 0 } });
  armed.gameSwitch.tailSlot = 0;
  armed.fireBlock(2001);
  const evs2 = [];
  let parked2 = false;
  for (let i = 0; i < 800; i++) {
    const st = armed.tick(1000 + i * 16);
    evs2.push(...armed.takeEvents());
    if (armed.waits().includes('goal')) { parked2 = true; break; }
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue; // idle / yield: keep pumping (driveBlock protocol)
    for (const w of armed.waits()) {
      if (w === 'goal') continue;
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof armed[verb] === 'function') armed[verb]();
    }
  }
  assert.equal(parked2, true, 'op221 armed parks goal (@0x14a6e2)');
  assert.ok(evs2.some((e) => e.k === 'map-mission' && e.idx === 0), 'the map-mission emit carries the slot idx');
  assert.ok(evs2.some((e) => e.k === 'goal-show' && e.idx === 0), 'goal-show too');
  armed.tick(55555); // the armed park PERSISTS without its verb (unlike the transient install)
  armed.takeEvents();
  assert.ok(armed.waits().includes('goal'), 'still held: only resolveGoal releases it');
  armed.resolveGoal();
  armed.tick(55571);
  armed.takeEvents();
  assert.ok(!armed.waits().includes('goal'), 'resolveGoal releases it');
});

test('rop6 vm: [p6-AS step 6] H-CD2: op224/op200/op198/op111/op112 legs fire on real blocks', () => {
  // Block 4031 op224(0): SetHintShow(0) @0x152b0c on a fresh store — block1952
  // is all -1, so cnt 0 and shown [] (device-true: nothing lists yet).
  const s224 = createRoP6Session({ chunks });
  s224.fireBlock(4031);
  const e224 = [];
  for (let i = 0; i < 1200; i++) {
    const st = s224.tick(1000 + i * 16);
    e224.push(...s224.takeEvents());
    if (e224.some((e) => e.k === 'hint-show')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue;
    for (const w of s224.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof s224[verb] === 'function') s224[verb]();
    }
  }
  const hint = e224.find((e) => e.k === 'hint-show');
  assert.ok(hint, 'op224 emits hint-show');
  assert.deepEqual(hint.shown, [], 'fresh: no slots listed, no notice rows');
  // Block 2101 op200(1): SetSwitchSummary(1) @0x1526d4 — the bit lands even
  // without the host SET_18 (unguarded write, no maxEpi).
  const s200 = createRoP6Session({ chunks });
  s200.fireBlock(2101);
  const e200 = [];
  for (let i = 0; i < 1200; i++) {
    const st = s200.tick(1000 + i * 16);
    e200.push(...s200.takeEvents());
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
    if (st.status !== 'busy') continue;
    for (const w of s200.waits()) {
      const verb = ROP6_VM_WAITS[w];
      if (verb && typeof s200[verb] === 'function') s200[verb]();
    }
  }
  assert.ok(e200.some((e) => e.k === 'switch-summary'), 'op200 emits switch-summary');
  assert.equal(s200.gameSwitch.getSwitchSummary(1), 1, 'summary bit 1 set');
  // The unlock lanes: block 5004 op198(0) = kind-0 id 0 value 1 (@0x14b2f2);
  // block 383005 op112(28, flag 1) = kind-2 id 28 (@0x14abb6). [p6-HUB] G2:
  // THE VALUE IS CONSTANT 1 (theater `movs r3,#1` @0x19ba2c op112 /
  // @0x19ba54 op111; ORIG @0x14abbc) — all 30 op111 + 48/49 op112 ship
  // flag 0 and STILL write 1; the flag is the stack server-tail flag.
  const drive = (block) => {
    const s = createRoP6Session({ chunks });
    s.fireBlock(block);
    for (let i = 0; i < 1200; i++) {
      const st = s.tick(1000 + i * 16);
      s.takeEvents();
      if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
      if (st.status !== 'busy') continue; // idle / yield: keep pumping (driveBlock protocol)
      for (const w of s.waits()) {
        const verb = ROP6_VM_WAITS[w];
        if (verb && typeof s[verb] === 'function') s[verb]();
      }
    }
    return s;
  };
  assert.equal(drive(5004).gameSwitch.getSwitchExtra(0, 0), 1, 'block 5004 unlocks kind 0 id 0');
  assert.equal(drive(383005).gameSwitch.getSwitchExtra(2, 28), 1, 'block 383005 unlocks kind 2 id 28');
  assert.equal(drive(2100).gameSwitch.getSwitchExtra(1, 1), 1, 'block 2100 op111 flag 0 writes 1 (value is r3-const)');
  assert.equal(drive(2009).gameSwitch.getSwitchExtra(2, 1), 1, 'block 2009 op112 flag 0 writes 1 (value is r3-const)');
});

// ---------------------------------------------------------------------------
// [p6-AS step 7] H-CH1/H-CH2/H-CH3: the Item cursor bytes + the inven verbs
// ---------------------------------------------------------------------------

test('rop6 vm: the Item cursor bytes start at the Init values (@0x14d9e8/@0x14d9d4/@0x14dca4)', () => {
  const s = createRoP6Session({ chunks });
  assert.deepEqual(s.itemState(), {
    slots: [],
    first: [], // [p6-AO round 10] the u8 [Item+6+4i] first-flags (InitInven zeroes @0x14d96c)
    cursor: { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 },
    merge: { script: -1, row: -1, rc: 0 },
    pass: { count: 0, chars: [-1, -1] }, // [p6-AO round 10 step b] fresh 0xff/0xff @GS+0x32068/69
  });
});

test('rop6 vm: [p6-AO r10p2] op231 is the rollNumber minigame Create (T seam); op234 runs UseSpecificItem (have-gate legs, no items held)', () => {
  // T231 (=O229): rollNumber Create @0x1fe678 (combined case @0x19a47e) —
  // blocks 8021/8022 (chunk 9) and 89009 (chunk 90) carry the corpus's only
  // op231s and now park the player-earned minigame verdict. T234 (=O231):
  // UseSpecificItem @0x19e6d8 — 191 shipped blocks; the short 7016/7017
  // (chunk 8, cutin+text) and 7067 (field+text) take the IsHaveItemIdx==0
  // silent return (@0x14dec0-22) — the call RUNS (k:'item' emit) and arms
  // NOTHING.
  const drive = (id) => {
    const s = createRoP6Session({ chunks });
    s.fireBlock(id);
    const seen = new Set();
    for (let i = 0; i < 1200; i++) {
      const st = s.tick(1000 + i * 16);
      for (const e of s.takeEvents()) seen.add(e.k);
      if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
      if (st.status !== 'busy') continue;
      if (s.waits().includes('minigame')) break; // the verdict park holds
      for (const w of s.waits()) {
        if (w === 'text') s.advanceText();
        else if (w === 'choice') s.answerChoice(0);
        else if (w === 'itempop') s.closePopup();
        else if (w === 'printpopup') s.resolvePrintPopup();
        else { const verb = ROP6_VM_WAITS[w]; if (verb && typeof s[verb] === 'function') s[verb](); }
      }
    }
    return { s, seen };
  };
  for (const id of [8021, 8022, 89009]) {
    const { s, seen } = drive(id);
    assert.ok(seen.has('minigame'), `block ${id} executes op231 (k:'minigame' emit)`);
    assert.ok(s.waits().includes('minigame'), `block ${id} parks the minigame verdict`);
  }
  for (const id of [7016, 7017, 7067]) {
    const { s, seen } = drive(id);
    assert.ok(seen.has('item'), `block ${id} executes op234 (k:'item' emit)`);
    assert.deepEqual(s.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, `block ${id} arms nothing (have-gate)`);
  }
});

test('rop6 vm: the Item legs on real-seeded slots (op109 block 1015 -> replay dupes)', () => {
  // Block 1015 (ops 1,109,72,2) inserts one real item before its ChangeMap
  // cross; driving it TWICE in one session dupes the slot (InsertItem has
  // no dup guard @0x14daa0 — device-true replay).
  const s = createRoP6Session({ chunks });
  for (let rep = 0; rep < 2; rep += 1) {
    s.fireBlock(1015);
    for (let i = 0; i < 400; i++) {
      const st = s.tick(1000 + i * 16);
      s.takeEvents();
      if (st.status !== 'busy' && st.status !== 'idle') break;
    }
  }
  const slots = s.itemState().slots;
  assert.equal(slots.length, 2, 'two inserts land');
  assert.equal(slots[0], slots[1], 'the replay dupes the item id');
  const X = slots[0];
  assert.equal(s.itemGotCount(), 2, 'GetItemGotCnt @0x14de54 = prefix length');
  assert.equal(s.slotIdxByItemIdx(X), 1, 'GetSlotIdxByItemIdx @0x14de8c = LAST match (no early exit)');
  assert.equal(s.slotIdxByItemIdx(424242), -1, 'absent id -> -1');
  // UseSpecificItem @0x14deb0: unknown -> silent {armed:false}, cursor kept.
  assert.deepEqual(s.useSpecificItem(424242), { armed: false });
  assert.equal(s.itemState().cursor.useFlag, 0, 'no arm without the item (@0x14dec0-22)');
  // The sxth @0x14deba: a u32 alias of X narrows and arms the LAST slot.
  assert.deepEqual(s.useSpecificItem(0x10000 + X), { armed: true, slot: 1 });
  assert.deepEqual(s.itemState().cursor, { a28: 0xff, useFlag: 1, armedSlot: 1, b2b: 0 }, '[0x2a]=slot, [0x29]=1 (@0x14ded0-d6)');
  // -1 (and u32 0xffffffff) disarms: [0x29]=0, [0x2a]=-1, [0x28]=0xff.
  assert.deepEqual(s.useSpecificItem(-1), { armed: false });
  assert.deepEqual(s.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'the -1 leg @0x14dedc-e8');
  s.useSpecificItem(X);
  assert.deepEqual(s.useSpecificItem(0xffffffff), { armed: false }, 'u32 -1 disarms (the adds/beq sees the full word)');
  assert.equal(s.itemState().cursor.armedSlot, 0xff);
  // RemoveSlotIdx @0x14d978: disarm + compact; OOB/-1 silent no-ops.
  s.useSpecificItem(X);
  s.removeSlotIdx(1);
  assert.deepEqual(s.itemState().slots, [X], 'compact shift-down (@0x14d98c-c4)');
  assert.equal(s.itemState().cursor.armedSlot, 0xff, 'removing the armed slot disarms (@0x14d9ca-cc)');
  assert.equal(s.itemGotCount(), 1);
  s.removeSlotIdx(9);
  s.removeSlotIdx(-1);
  assert.deepEqual(s.itemState().slots, [X], 'uxth>8 -> silent no-op (@0x14d98a)');
  // ChangeItemToggleBut @0x15e44c: [Item+0x29] = button^1 (@0x15e45e-60).
  assert.deepEqual(s.setItemUseFlag(0), { useFlag: 1 }, 'TogOff(0) opens');
  assert.deepEqual(s.setItemUseFlag(1), { useFlag: 0 }, 'TogOn(1) closes');
  // InitCursorValue @0x14d9d4 resets the arm triple.
  s.useSpecificItem(X);
  s.initItemCursor();
  assert.deepEqual(s.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 });
});

test('rop6 vm: mergeItems runs Item::AddItem @0x14db24 over REAL recipe 0 (13+12 -> 11, script 15)', async () => {
  // Blocks 7051/7101 (chunk 8) insert items 12/13 (their op108 u16@8 —
  // corpus-hunted); staged recipe 0 merges them into 11 with script 15.
  // Tables load through the REAL boot (staged xlsx, not fixtures).
  const { createRoP6Boot } = await import("../../../src/packs/rop6/host/boot.js");
  const { default: fs } = await import('node:fs');
  const { default: path } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const dir = path.join(root, 'public', 'assets6');
  const b = await createRoP6Boot({
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8')),
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(dir, rel))),
    surface: { width: 1280, height: 768 },
  });
  const T = {
    s11: { count: b.tables.sheets.SET_11.count, stride: b.tables.sheets.SET_11.stride, rows: b.tables.sheets.SET_11.rows },
    s12: { count: b.tables.sheets.SET_12.count, stride: b.tables.sheets.SET_12.stride, rows: b.tables.sheets.SET_12.rows },
  };
  const driveToStill = (s, id) => {
    s.fireBlock(id);
    for (let i = 0; i < 3000; i++) {
      const st = s.tick(1000 + i * 16);
      s.takeEvents();
      if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
      if (st.status !== 'busy') continue;
      for (const w of s.waits()) {
        if (w === 'text') s.advanceText();
        else if (w === 'choice') s.answerChoice(0);
        else if (w === 'itempop') s.closePopup();
        else if (w === 'printpopup') s.resolvePrintPopup();
        else { const verb = ROP6_VM_WAITS[w]; if (verb && typeof s[verb] === 'function') s[verb](); }
      }
    }
  };
  const s = createRoP6Session({ chunks, gameState: { mergeTables: T } });
  driveToStill(s, 7051);
  driveToStill(s, 7101);
  assert.deepEqual(s.itemState().slots, [12, 13], 'blocks 7051/7101 insert 12/13 (op108 u16@8)');
  // Reverse tap order (1,0): the (lo,hi) sort (@0x14db56-7c) still matches.
  const m = s.mergeItems(1, 0);
  assert.deepEqual(m, { rc: 1, row: 0, mergeScript: 15 }, 'recipe 0: 13+12 -> [11], script 15 (SET_12 row 0: 13,12,11,-1,-1)');
  assert.deepEqual(s.itemState().slots, [11], 'hi-then-lo consume (@0x14dc1a-24) + result insert (@0x14dc62)');
  assert.deepEqual(s.itemState().merge, { script: 15, row: 0, rc: 1 }, 'the [0x4b4] mirror (@0x14dc74)');
  assert.equal(s.gameSwitch.getItemMergeSwitch(0), 1, 'SetItemMergeSwitch(0,1) @0x151320 (@0x14dc06)');
  assert.equal(s.gameSwitch.getChallengeCounter(19), 1, 'the AddChallengeCnt(19,1) tail @0x151194 (@0x151360-6e)');
  assert.ok(s.takeEvents().some((e) => e.k === 'merge-server-post' && e.row === 0 && e.kind === 6), 'AddSendDataForServer(kind 6) @0x14ff94 surfaces as a queue-only marker');
  // The @0x151372 early leg: current==1 && value>0 -> NO write, NO tails.
  driveToStill(s, 7051);
  driveToStill(s, 7101);
  assert.deepEqual(s.itemState().slots, [11, 12, 13], 're-seed appends behind the result');
  const m2 = s.mergeItems(1, 2);
  assert.equal(m2.rc, 1, 'the second merge still merges (slots 11,[12,13] -> [11,11])');
  assert.deepEqual(s.itemState().slots, [11, 11]);
  assert.equal(s.gameSwitch.getChallengeCounter(19), 1, 'no double challenge feed (already-set silent return)');
});

test('rop6 vm: recipe 15 (22+23, result-less, script 30) takes the DIRECT fire (@0x159a2a-3c)', async () => {
  const { createRoP6Boot } = await import("../../../src/packs/rop6/host/boot.js");
  const { default: fs } = await import('node:fs');
  const { default: path } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const dir = path.join(root, 'public', 'assets6');
  const b = await createRoP6Boot({
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8')),
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(dir, rel))),
    surface: { width: 1280, height: 768 },
  });
  const T = {
    s11: { count: b.tables.sheets.SET_11.count, stride: b.tables.sheets.SET_11.stride, rows: b.tables.sheets.SET_11.rows },
    s12: { count: b.tables.sheets.SET_12.count, stride: b.tables.sheets.SET_12.stride, rows: b.tables.sheets.SET_12.rows },
  };
  const s = createRoP6Session({ chunks, gameState: { mergeTables: T } });
  for (const id of [25002, 25301]) { // insert 22 / 23 (op108 u16@8; 25005 inserts 25, not 23)
    s.fireBlock(id);
    for (let i = 0; i < 6000; i++) {
      const st = s.tick(1000 + i * 16);
      s.takeEvents();
      if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
      if (st.status !== 'busy') continue;
      for (const w of s.waits()) {
        if (w === 'text') s.advanceText();
        else if (w === 'choice') s.answerChoice(0);
        else if (w === 'itempop') s.closePopup();
        else if (w === 'printpopup') s.resolvePrintPopup();
        else { const verb = ROP6_VM_WAITS[w]; if (verb && typeof s[verb] === 'function') s[verb](); }
      }
    }
  }
  assert.deepEqual(s.itemState().slots, [22, 25, 22, 23], 'block 25002 inserts 22; block 25301 inserts 25,22,23 (op108 u16@8)');
  const r = s.invenMerge(2, 3);
  assert.deepEqual(r, { rc: 0, row: 15, fired: 30 }, 'rc 0 + script 30 -> the direct fire (fresh defOffset 0)');
  assert.deepEqual(s.itemState().slots, [22, 25], 'both sides consumed, nothing inserted');
});

test('rop6 vm: invenUse/invenPass/invenMerge guards + the SetState(5) close fire', () => {
  const s = createRoP6Session({ chunks });
  // Unfilled slots: NO arm, NO fire (the @0x1596ca-ea guard).
  assert.deepEqual(s.invenUse(0, 5000), { armed: false, fired: null, note: 'rop6-inven-slot-unfilled (@0x1596ca-ea guard — no arm, no fire)' });
  assert.deepEqual(s.invenPass(0, 5000), { armed: false, fired: null, note: 'rop6-inven-slot-unfilled (@0x1596ca-ea guard — no arm, no fire)' });
  assert.equal(s.itemState().cursor.useFlag, 0);
  // Seed one real slot (block 1015's op109) for the arm legs.
  s.fireBlock(1015);
  for (let i = 0; i < 400; i++) { const st = s.tick(1000 + i * 16); s.takeEvents(); if (st.status !== 'busy' && st.status !== 'idle') break; }
  assert.equal(s.itemState().slots.length, 1);
  const u = s.invenUse(0, 5000);
  assert.deepEqual(u, { armed: true, slot: 0, fired: 5000 }, 'use arms ([0x29]=1, [0x2a]=0 @0x1596e2-ea) + fires the band-added script');
  assert.equal(s.itemState().cursor.useFlag, 1);
  assert.equal(s.itemState().cursor.armedSlot, 0);
  const p = s.invenPass(0, -1);
  assert.deepEqual(p, { armed: true, slot: 0, fired: null }, 'script -1 arms but skips the fire (r2=1 @0x15973c + bne @0x1596ee)');
  // Merge guards: from==to and OOB sides are SILENT (@0x159a66 exits —
  // the hunk's fail+popup corrected); -1 takes the explicit fail+popup.
  assert.deepEqual(s.invenMerge(0, 0), { rc: null, silent: true }, 'from==to -> silent (@0x159a0a-0c)');
  assert.deepEqual(s.invenMerge(0, 5), { rc: null, silent: true }, 'side >= gotCnt -> silent (@0x159a08)');
  const neg = s.invenMerge(-1, 0);
  assert.equal(neg.rc, -1, '-1 -> the fail path (hunk deviation: the signed guards slip into a wild read)');
  assert.deepEqual(neg.popup, { row: 13, short: 0, bool: 1 }, 'SET_07 row 13 ([xls+0x18]+0x34 @0x159aa2); r1=r2=r8=0 @0x159aa8-aa, r3=1 @0x159aac');
  // The SetState(5) close fire (@0x159426-36): nothing pending -> null.
  assert.deepEqual(s.invenMergePopClose(), { fired: null }, 'fresh [0x4b4] -1 -> the +1==0 skip (@0x15942a-2c)');
  // GoGame close (@0x159404-18): [0x29]=0, [0x2a]=0xff.
  assert.deepEqual(s.invenClose(), { closed: true });
  assert.deepEqual(s.itemState().cursor, { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 });
});

test('rop6 vm: [p6-AO round 10 step b] CH handoff — [Item+0x28] lands on use/pass fire + the pass surface reads', () => {
  const s = createRoP6Session({ chunks });
  assert.deepEqual(s.itemState().pass, { count: 0, chars: [-1, -1] }, 'fresh flags68 0xff/0xff -> count 0 (CheckCntExistPassChar @0x150810)');
  assert.equal(s.itemState().cursor.a28, 0xff, 'fresh a28 0xff (InitCursorValue @0x14d9d4)');
  s.gameSwitch.flags68.set([5, 0xff]); // a script-named pass char 5 in slot 0 (op194's write stays unmodelled)
  assert.deepEqual(s.itemState().pass, { count: 1, chars: [5, -1] }, 'the surface reads the live GS bytes');
  s.fireBlock(1015);
  for (let i = 0; i < 400; i++) { const st = s.tick(1000 + i * 16); s.takeEvents(); if (st.status !== 'busy' && st.status !== 'idle') break; }
  s.invenUse(0, 5000);
  assert.equal(s.itemState().cursor.a28, 0xff, 'use -> [Item+0x28]=0xff (UseItem @0x1598cc)');
  s.invenPass(0, -1, 0);
  assert.equal(s.itemState().cursor.a28, 5, 'pass slot 0 -> [Item+0x28]=GetPassCharIndex(0) (PassItem @0x159862)');
  s.invenPass(0, -1, 1);
  assert.equal(s.itemState().cursor.a28, 0xff, 'pass slot 1 (empty) -> 0xff');
  s.invenPass(0, -1, 7);
  assert.equal(s.itemState().cursor.a28, 0xff, 'pass slot >1 -> the @0x1509a8 guard -1 = 0xff');
});

test('rop6 vm: mergeItems without tables refuses by name; the empty-slot 0-exit consumes nothing', async () => {
  const { createRoP6Boot } = await import("../../../src/packs/rop6/host/boot.js");
  const { default: fs } = await import('node:fs');
  const { default: path } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
  const dir = path.join(root, 'public', 'assets6');
  const b = await createRoP6Boot({
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8')),
    fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(dir, rel))),
    surface: { width: 1280, height: 768 },
  });
  const bare = createRoP6Session({ chunks });
  assert.deepEqual(bare.mergeItems(0, 1), { rc: -1, row: -1, mergeScript: -1, refused: 'rop6-merge-no-tables (SET_11/SET_12 ride the boot mergeTables seam — a synthetic session has no recipes)' });
  const T = {
    s11: { count: b.tables.sheets.SET_11.count, stride: b.tables.sheets.SET_11.stride, rows: b.tables.sheets.SET_11.rows },
    s12: { count: b.tables.sheets.SET_12.count, stride: b.tables.sheets.SET_12.stride, rows: b.tables.sheets.SET_12.rows },
  };
  const e = createRoP6Session({ chunks, gameState: { mergeTables: T } });
  assert.deepEqual(e.mergeItems(0, 1), { rc: 0, row: -1, mergeScript: -1 }, 'empty slots -> the beq.w 0-exits (@0x14db3e/@0x14db4c): no consume, no switch, stale [0x4b4] survives');
  assert.deepEqual(e.itemState().slots, []);
});

test('rop6 vm: [p6-AO round 12] op211 mismatch runs block 10 once in execMode and resumes PAST op211 (never replays)', () => {
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(1018);
  let st = null;
  for (let i = 0; i < 60; i++) { st = sess.tick(1000 + i * 16); if (st.status !== 'busy') break; }
  assert.equal(st.status, 'done', '1018 seeds clean (op109 x4, 0 taps)');
  assert.deepEqual(sess.itemState().slots, [19, 20, 75, 21]);
  assert.deepEqual(sess.useSpecificItem(20), { armed: true, slot: 1 });
  sess.fireBlock(5030); // wants (3); armed 20 -> mismatch -> block 10 -> leg 40 (CheckCursor(20)=1)
  let taps = 0;
  for (let i = 0; i < 300; i++) {
    st = sess.tick(2000 + i * 16);
    const w = st.waits || [];
    if (w.includes('text')) { sess.advanceText(); taps += 1; }
    else if (w.includes('choice')) { sess.answerChoice(0); taps += 1; }
    else if (w.includes('itempop')) { sess.closePopup(); }
    else if (w.includes('printpopup')) { sess.resolvePrintPopup(); }
    else if (w.includes('network')) { sess.resolveNet(); }
    if (st.status === 'done' || st.status === 'refused') break;
  }
  assert.deepEqual(sess.executedBlocks(), [1018, 5030, 10, 40, 5031], 'denial (10->40) ran EXACTLY ONCE, then 5030 continued past op211 (push-past, ExecScript @0x193445)');
  assert.equal(taps, 0, 'the exec denial published without parking (0 taps — waits never arm in execMode)');
  assert.deepEqual(st.waits, ['field'], "settled on 5031's legit field park (host-owned, unresolvable at session level) — not a denial replay");
  assert.equal(sess.state().block, 5031, 'the continuation block is live (control left op211 behind)');
  assert.equal(sess.state().refusal, null);
});

// ---- [p6-HT] the pass-char writer (op194) + the pass-char gate (op208),
// re-read on the THEATER blob (the build the device runs) ----
test('rop6 vm: [p6-HT] GameSwitch::SetSwitchPassChar (T @0x1a1680): first free slot takes char+motion; dup/full/head/255-row/out-of-sheet refuse; on 0 deletes through DeletePassChar (T @0x1a1620)', () => {
  const gs = createRoP6GameSwitch({});
  const table = { count: 59, row8: (c) => (c === 5 ? 0xff : 277) }; // row 5 = the `subs #0xff` refusal (@0x1a1608-0c)
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [0xff, 0xff, 0, 0], 'fresh: chars 0xff (memset), motions 0');
  assert.equal(gs.setSwitchPassChar(8, 1, 11, null).set, false, 'no SET_13 adapter -> refused closed');
  assert.deepEqual(gs.setSwitchPassChar(8, 1, 11, table), { set: true, slot: 0 }, 'slot 0 takes char 8 (strb @0x1a16c6) + motion 11 (@0x1a16ca)');
  assert.equal(gs.setSwitchPassChar(8, 1, 3, table).set, false, 'a char already held is not addable (adc on==1 leg @0x1a15d2-e6)');
  assert.equal(gs.setSwitchPassChar(5, 1, 0, table).set, false, 'SET_13 row+8 == 255 refuses (@0x1a1604-0c)');
  assert.equal(gs.setSwitchPassChar(-3, 1, 0, table).set, false, 'c < 0 refuses (blt @0x1a15ba)');
  assert.equal(gs.setSwitchPassChar(60, 1, 0, table).set, false, 'c > GetXlsCount(0xd) refuses (bgt @0x1a15cc)');
  gs.headSlot = 9;
  assert.equal(gs.setSwitchPassChar(9, 1, 0, table).set, false, 'the [GS+0x330] head char is not addable on (@0x1a15ac-b6 + cmp r2,#1 @0x1a1610)');
  gs.headSlot = -1;
  assert.deepEqual(gs.setSwitchPassChar(17, 1, 1, table), { set: true, slot: 1 });
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [8, 17, 11, 1]);
  assert.equal(gs.checkCntExistPassChar(), 2);
  assert.deepEqual([gs.getPassCharIndex(0), gs.getPassCharIndex(1)], [8, 17]);
  assert.equal(gs.setSwitchPassChar(3, 1, 0, table).set, false, 'both slots full (bne @0x1a16be)');
  assert.equal(gs.setSwitchPassChar(8, 2, 0, table).set, false, 'on not 0/1 writes nothing (cbnz @0x1a1694)');
  assert.deepEqual(gs.setSwitchPassChar(8, 0, 1, table), { set: true, removed: true });
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [17, 0xff, 1, 1], 'slot 1 shifted down, slot 1 cleared to (0xff, motion 1) @0x1a166e-76');
  assert.deepEqual(gs.setSwitchPassChar(17, 0, 0, table), { set: true, removed: true });
  assert.deepEqual([...gs.flags68], [0xff, 0xff], 'the last char deleted');
  assert.equal(gs.checkCntExistPassChar(), 0);
});

test('rop6 vm: [p6-HT] real 1020 bytes fill the pass slots (op194 x2) and op208 gates on the PASS char (T AND leg @0x19bfd4 -> CheckPassChar @0x198b50), not on an event flag', () => {
  const drive = (sess) => {
    const evs = [];
    let st = null;
    for (let i = 0; i < 4000; i++) {
      st = sess.tick(1000 + i * 16);
      evs.push(...sess.takeEvents());
      const w = st.waits || [];
      // taps as a player (text/choice/popups), motions as the host
      // (ROP6_VM_WAITS verbs); verdict kinds (null verbs) are never answered.
      for (const k of w) {
        if (k === 'choice') sess.answerChoice(0);
        else if (ROP6_VM_WAITS[k] && typeof sess[ROP6_VM_WAITS[k]] === 'function') sess[ROP6_VM_WAITS[k]]();
      }
      if (st.status === 'done' || st.status === 'refused') break;
    }
    return { st, evs };
  };
  const gs = createRoP6GameSwitch({});
  const passCharTable = { count: 59, row8: () => 277 };
  const sess = createRoP6Session({ chunks, gs, gameState: { passCharTable } });
  sess.fireBlock(1020); // row 24: op194(0,8,1,11) + op194(0,17,1,1), items 19/20/75, ChangeMap(20)
  const d0 = drive(sess);
  const pc = d0.evs.filter((e) => e.k === 'pass-char');
  assert.deepEqual(pc.map((e) => e.set && e.set.slot), [0, 1], 'both op194 stores landed (slots 0, 1)');
  assert.deepEqual(pc.map((e) => e.extraPop), [null, null], 'byte0 = 0: no AddExtraPop (T @0x19b4c8-d0)');
  assert.deepEqual([...gs.flags68, ...gs.flags6a], [8, 17, 11, 1], 'chars 8/17 with motions 11/1 (GS+0x3206c/+0x3206e)');
  assert.deepEqual(sess.itemState().slots, [19, 20, 75]);
  // 20014 = item 20's USE/PASS script: op208 (20, char 8) -> var9 / (20, char 17) -> var10; either leg ends in op251(0).
  const fire20014 = () => { sess.fireBlock(20014); return drive(sess).evs.filter((e) => e.k === 'ingame-state').map((e) => e.v); };
  assert.equal(sess.invenUse(1, -1).armed, true, 'USE arms item 20 ([Item+0x28] = 0xff)');
  assert.deepEqual(fire20014(), [], 'a USE is no pass: CheckPassChar(8/17) = 0 -> both legs skip');
  assert.equal(sess.invenPass(1, -1, 1).armed, true, 'PASS item 20 to pass slot 1 ([Item+0x28] = GetPassCharIndex(1) = 17)');
  assert.deepEqual(fire20014(), [2], 'the char-17 leg runs to its op251(0) -> SetIngameState(2)');
  assert.equal(gs.getSwitchEvent(17), 0, 'event flag 17 is clear — the leg ran on the pass char, not on a flag');
});

test('rop6 vm: [p6-HT] IngameClose mode 1 fires the op127-armed BACK script (T: BackBut OnAction @0x1af50a arms mode 1; mode-1 leg @0x1aeff8-@0x1af006 reads [Event+0x10], the word op127 writes @0x19b776)', () => {
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(169000); // op127(1,5) @[1] arms the back script
  for (let i = 0; i < 400; i++) { const st = sess.tick(1000 + i * 16); const w = st.waits || []; if (w.includes('text')) sess.advanceText(); if (st.status === 'done' || st.status === 'refused') break; }
  assert.equal(sess.backScript(), 5, '[Event+0x10] = 5 (op127 u32@8 == 1 arms u32@12)');
  assert.deepEqual(sess.openIngameMenu(1), { armed: true, mot: 1 }, 'the Back tap arms mode 1 (SetIngameCloseMot(1))');
  const c = sess.closeIngameMenu();
  assert.deepEqual({ mode: c.mode, fired: c.fired }, { mode: 1, fired: 5 }, 'mode 1 -> RunEventScript([Event+0x10] = 5, 0): the flag-0 band add runs 169005');
  assert.deepEqual(sess.takeEvents().filter((e) => e.k === 'menu-fire').map((e) => [e.mode, e.id]), [[1, 5]]);
});

// ---------------------------------------------------------------------------
// [P6-C11] op210 = GameSwitch::GetSwitchExtra(kind 0, s16 id) on the LIVE pool
// (THEATER case @0x19b16c, callee @0x1a1850). The sole shipped site is block
// 322005: op210(102) -> global[1]; op10 tests global[1] >= 1 -> the Episode 6 /
// Hidden Ending choice (ops 100-103) when extra (0,102) is held, else op3(322006).
// Native values (Unicorn run of the THEATER code): fresh 0, unlocked 1,
// viewed 2, out of range -1.
// ---------------------------------------------------------------------------

const C11_COUNTS = [103, 30, 30]; // GetAllExtraCount(0/1/2) = SET_20/21/22 rows (shipped)
const C11T = readSegs(TB);
const c11Hex = (va, n) => TB.subarray(C11T.offOf(va), C11T.offOf(va) + n).toString('hex');
/** THUMB-2 BL (T1) / B.W (T4) target at `va` in the THEATER blob. */
function c11Branch(va) {
  const w1 = C11T.u16(va);
  const w2 = C11T.u16(va + 2);
  assert.equal(w1 & 0xf800, 0xf000, `bl/b.w w1 @0x${va.toString(16)}`);
  assert.ok((w2 & 0xd000) === 0xd000 || (w2 & 0xd000) === 0x9000, `bl/b.w w2 @0x${va.toString(16)}`);
  const s = (w1 >> 10) & 1;
  const i1 = (((w2 >> 13) & 1) ^ s) ^ 1;
  const i2 = (((w2 >> 11) & 1) ^ s) ^ 1;
  let imm = (s << 24) | (i1 << 23) | (i2 << 22) | ((w1 & 0x3ff) << 12) | ((w2 & 0x7ff) << 1);
  if (s) imm -= 1 << 25;
  return (va + 4 + imm) >>> 0;
}
/** The word a Thumb `ldr rX,[pc,#imm]` at `va` loads. */
const c11Lit = (va, imm) => TB.readInt32LE(C11T.offOf(((va + 4) & ~3) + imm));

test('rop6 vm: [P6-C11] THEATER op210 = GetSwitchExtra(kind baked 0, s16 id) with a full-word store; the callee guards kind/id/count and reads the 2-bit pool GS+0x31c0e+51*kind', () => {
  // dispatch: tbh @0x19928e (index op - 0x3d) -> the s16 fetch; delta table @0x199544 (index op - 0x3e) -> the case
  assert.equal(0x199292 + 2 * C11T.u16(0x199292 + 2 * (210 - 0x3d)), 0x19986e, 'level 1: op210 -> 0x19986e');
  assert.equal(c11Branch(0x199878), 0x198f74, 'bl GameScript::GetScriptValue<short>(cmd, 0)');
  assert.equal(c11Hex(0x199882, 4), 'adf86800', 'strh.w r0,[sp,#0x68]: the s16 id');
  assert.equal(((0x199544 + TB.readUInt32LE(C11T.offOf(0x199544 + 4 * (210 - 0x3e)))) & ~1) >>> 0, 0x19b16c, 'level 2: entry 148 -> 0x19b16c');
  // the case: the bank bit is cmd byte 5 bit 0, and r1 (the kind) is 0 on both legs
  assert.equal(c11Hex(0x19b16c, 8), '3068437913f00101', 'ldr r0,[r6]; ldrb r3,[r0,#5]; ands r1,r3,#1');
  assert.equal(c11Hex(0x19b174, 4), '00f04187', 'beq.w: bank 0 (r1 == 0)');
  assert.equal(0x19b174 + 4 + ((C11T.u16(0x19b176) & 0x7ff) << 1), 0x19bffa, 'the beq.w target');
  // bank 1 = the local frame [GameScript+0x7c]
  assert.equal(c11Hex(0x19b17a, 2), '0021', 'movs r1,#0: kind 0');
  assert.equal(c11Hex(0x19b17c, 4), 'bdf96820', 'ldrsh.w r2,[sp,#0x68]: the id');
  assert.equal(c11Hex(0x19b180, 2), 'e46f', 'ldr r4,[r4,#0x7c]');
  assert.equal(c11Hex(0x19b184, 4), '90f90a50', 'ldrsb.w r5,[r0,#0xa]: the slot');
  assert.equal(c11Branch(0x19b18a), 0x1a1850, 'bl GameSwitch::GetSwitchExtra');
  assert.equal(c11Hex(0x19b18e, 4), '44f82500', 'str.w r0,[r4,r5,lsl #2]: the full word');
  assert.equal(c11Branch(0x19b192), 0x199270, 'b.w the common return');
  // bank 0 = the global bank [GameScript+0x24]
  assert.equal(c11Hex(0x19bffc, 4), '90f90a60', 'ldrsb.w r6,[r0,#0xa]: the slot');
  assert.equal(c11Hex(0x19c000, 4), 'bdf96820', 'ldrsh.w r2,[sp,#0x68]: the id');
  assert.equal(c11Hex(0x19c006, 2), '646a', 'ldr r4,[r4,#0x24]');
  assert.equal(c11Branch(0x19c00a), 0x1a1850, 'bl GameSwitch::GetSwitchExtra');
  assert.equal(c11Hex(0x19c00e, 4), '44f82600', 'str.w r0,[r4,r6,lsl #2]: the full word');
  assert.equal(c11Branch(0x19c012), 0x199270, 'b.w the common return');
  // both legs load the one GameSwitch GOT slot (r5 = the GOT base 0x9f2b60, @0x199246-0x19924a)
  assert.equal(c11Hex(0x19b178, 2), 'ef4b', 'ldr r3,[pc,#0x3bc]');
  assert.equal(c11Hex(0x19bffa, 2), '6d4b', 'ldr r3,[pc,#0x1b4]');
  assert.equal(c11Lit(0x19b178, 0x3bc), -0x34d4);
  assert.equal(c11Lit(0x19bffa, 0x1b4), -0x34d4);
  assert.equal((TB.readUInt32LE(C11T.offOf(0x199d0c)) + 0x19924e) >>> 0, 0x9f2b60, 'ldr.w r5,[pc,#0xac4]; add r5,pc');
  assert.equal(TB.readUInt32LE(C11T.offOf(0x9f2b60 - 0x34d4)), 0xa06840, 'GOT 0x9ef68c = &Singleton<GameSwitch>::_pInstance');
  // the callee: -1 unless kind <= 2, id >= 0 and id < GetAllExtraCount(kind); then the 2-bit pool
  assert.equal(c11Branch(0x1a1858), 0x1a1830, 'bl GetAllExtraCount');
  assert.equal(c11Hex(0x1a185c, 6), 'e3b2022b13d8', 'uxtb r3,r4; cmp r3,#2; bhi -> -1');
  assert.equal(c11Hex(0x1a1862, 4), '002e11db', 'cmp r6,#0; blt -> -1');
  assert.equal(c11Hex(0x1a1866, 4), 'b0420fdd', 'cmp r0,r6; ble -> -1 (count <= id)');
  assert.equal(c11Hex(0x1a186a, 4) + c11Hex(0x1a1872, 4), '04eb440404eb0414', 'kind * 3, then * 17: kind * 51');
  assert.equal(c11Hex(0x1a1876, 4) + c11Hex(0x1a187c, 4) + c11Hex(0x1a1880, 2), '04f5463101f580610e31', '+0x31800 +0x400 +0xe: GS+0x31c0e');
  assert.equal(c11Branch(0x1a1886), 0x1a0e68, 'b.w Get2BitSwitch');
  assert.equal(c11Hex(0x1a188a, 4), '4ff0ff30', 'mov.w r0,#-1');
  // GetAllExtraCount: kind > 2 -> 0, else GetXlsCount(kind + 0x14) = the SET_20/21/22 row count
  assert.equal(c11Hex(0x1a1830, 8), 'c9b2022901d90020', 'uxtb r1,r1; cmp r1,#2; bls; movs r0,#0');
  assert.equal(c11Hex(0x1a183c, 2), '1431', 'adds r1,#0x14');
  assert.equal(c11Branch(0x1a1846), 0x1e4070, 'b.w GameUtilXls::GetXlsCount');
  // Get2BitSwitch: byte id >> 2, MSB-first pair: (byte >> (3 - (id & 3)) * 2) & 3
  assert.equal(c11Hex(0x1a0e80, 16), 'cb56c0f10300400053fa00f000f00300', 'ldrsb r3,[r1,r3]; rsb.w r0,r0,#3; lsls r0,r0,#1; asrs.w r0,r3,r0; and r0,r0,#3');
  // the shipped site: block 322005 command 1 = op210, byte 5 = 0 (global), s16 id 102, s8 slot 1
  const c = parsedChunks.get(293).blocks.find((b) => b.id === 322005).commands[1];
  assert.equal(Buffer.from(chunks.get(293).stream.subarray(c.at, c.at + 12)).toString('hex'), 'd20004040200000266000100');
  // the port pool has the native geometry: (0,102) = 1 is byte 25 = 0x04
  const gs = createRoP6GameSwitch({});
  assert.equal(gs.setSwitchExtra(0, 102, 1, C11_COUNTS), true);
  assert.deepEqual([...gs.extra[0]].map((v, i) => [i, v]).filter(([, v]) => v), [[25, 0x04]]);
});

// The three Hangul strings are built from code points so the source stays ASCII:
const C11_EPISODE6 = String.fromCharCode(0xc5d0, 0xd53c, 0xc18c, 0xb4dc, 0x20, 0x36); // "Episode 6"
const C11_HIDDEN = String.fromCharCode(0xd788, 0xb4e0, 0x20, 0xc5d4, 0xb529); // "Hidden Ending"
const C11_QUESTION = String.fromCharCode(0xc9c4, 0xd589, 0xc744, 0x20, 0xc120, 0xd0dd, 0xd574, 0x20, 0xc8fc, 0xc2ed, 0xc2dc, 0xc624, 0x2e); // "Please choose how to proceed."
/** Fire real block 322005 and pump until the choice parks or the block drains (no verbs). */
function c11Run322005({ gs = null, gameState = { extraCounts: C11_COUNTS } } = {}) {
  const s = createRoP6Session({ chunks, ...(gs ? { gs } : {}), ...(gameState ? { gameState } : {}) });
  s.fireBlock(322005);
  const ev = [];
  let st = null;
  for (let i = 0; i < 400; i++) {
    st = s.tick(1000 + i * 16);
    ev.push(...s.takeEvents());
    if ((st.waits || []).includes('choice')) break;
    if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) break;
  }
  return {
    s,
    st,
    g1: s.readVar('global', 1),
    choice: (st.waits || []).includes('choice'),
    question: ev.filter((e) => e.k === 'select-q').map((e) => e.text),
    answers: ev.filter((e) => e.k === 'select-a').map((e) => [e.text, e.branch]),
    blocks: s.executedBlocks(),
  };
}

test('rop6 vm: [P6-C11] real block 322005: op210 reads the live kind-0 pool (fresh 0 -> else op3(322006); unlocked 1 / viewed 2 -> the Episode 6 / Hidden Ending choice)', () => {
  const census = c11Run322005({ gameState: null });
  assert.deepEqual([census.g1, census.choice, census.st.status, census.blocks], [0, false, 'done', [322005, 322006]],
    'the census shape (no gs, no host): a fresh pool answers 0 (was -1) and the else leg op3(322006) runs');
  const fresh = c11Run322005({ gs: createRoP6GameSwitch({}) });
  assert.deepEqual([fresh.g1, fresh.choice, fresh.answers, fresh.blocks], [0, false, [], [322005, 322006]], 'fresh with the boot counts: 0, else leg');
  const gsOwned = createRoP6GameSwitch({});
  gsOwned.setSwitchExtra(0, 102, 1, C11_COUNTS);
  const owned = c11Run322005({ gs: gsOwned });
  assert.equal(owned.g1, 1, 'unlocked: GetSwitchExtra(0,102) = 1 (was -1)');
  assert.equal(owned.choice, true, 'op10 global[1] >= 1 holds: op103 parks the choice');
  assert.ok(owned.question.length === 1 && owned.question[0].includes(C11_QUESTION), JSON.stringify(owned.question));
  assert.deepEqual(owned.answers, [[C11_EPISODE6, 3], [C11_HIDDEN, 6]], 'Episode 6 -> branch 3 (322003), Hidden Ending -> branch 6 (322006)');
  assert.deepEqual(owned.blocks, [322005], 'the else leg op3(322006) is not taken');
  const gsViewed = createRoP6GameSwitch({});
  gsViewed.setSwitchExtra(0, 102, 1, C11_COUNTS);
  gsViewed.setSwitchExtra(0, 102, 2, C11_COUNTS); // CollectionMenu::__ReleaseNewFlag_SelectedCategory writes 2 (@0x1bb3f4-0x1bb40a)
  const viewed = c11Run322005({ gs: gsViewed });
  assert.deepEqual([viewed.g1, viewed.choice, viewed.answers], [2, true, [[C11_EPISODE6, 3], [C11_HIDDEN, 6]]], 'viewed: 2 >= 1, the same choice');
  assert.equal(owned.s.answerChoice(1), null);
  const ans = owned.s.takeEvents().find((e) => e.k === 'select-answer');
  assert.deepEqual([ans.index, ans.branch], [1, 6], 'the Hidden Ending row fires branch 6');
});

test('rop6 vm: [P6-C11] kind fixed at 0: the real op198(102) writers 390002/395002 open the 322005 choice, kinds 1/2 holding id 102 do not; a host seam gets (0, id, counts); out of range is -1 in the full word', () => {
  const drive = (block, gs) => {
    const s = createRoP6Session({ chunks, gs, gameState: { extraCounts: C11_COUNTS } });
    s.fireBlock(block);
    for (let i = 0; i < 5000; i++) {
      const st = s.tick(1000 + i * 16);
      s.takeEvents();
      if (st.status === 'done' || st.status === 'refused' || (st.status === 'seam' && st.refusal)) return st.status;
      if (st.status !== 'busy') continue;
      for (const w of s.waits()) {
        const verb = ROP6_VM_WAITS[w];
        if (verb && typeof s[verb] === 'function') s[verb]();
      }
    }
    return 'cap';
  };
  for (const writer of [390002, 395002]) {
    const gs = createRoP6GameSwitch({});
    assert.equal(drive(writer, gs), 'done', `block ${writer} drains`);
    assert.equal(gs.getSwitchExtra(0, 102, C11_COUNTS), 1, `block ${writer} op198(102) unlocks extra (0,102)`);
    const r = c11Run322005({ gs });
    assert.deepEqual([r.g1, r.choice], [1, true], `after ${writer} the 322005 choice opens`);
  }
  const gsK = createRoP6GameSwitch({});
  assert.equal(gsK.setSwitchExtra(1, 102, 1, null), true, 'kind 1 id 102 (pool capacity, no counts)');
  assert.equal(gsK.setSwitchExtra(2, 102, 1, null), true, 'kind 2 id 102');
  const k12 = c11Run322005({ gs: gsK, gameState: null }); // no counts: every kind is bounded by the 204-entry pool, so a kind-1/2 read would answer 1
  assert.deepEqual([k12.g1, k12.choice, k12.blocks], [0, false, [322005, 322006]], 'op210 reads kind 0 only (movs r1,#0 @0x19b17a; ands r1 @0x19b170): kinds 1/2 hold 1 at id 102 in range');
  const seen = [];
  const spy = c11Run322005({ gameState: { extraCounts: C11_COUNTS, getSwitchExtra: (...a) => { seen.push(a); return 1; } } });
  assert.deepEqual(seen, [[0, 102, C11_COUNTS]], 'the seam is called with kind 0, the s16 id and the host counts');
  assert.equal(spy.choice, true, 'a host answer still wins over the fallback');
  // out of range (the shipped corpus has id 102 only): synthetic op210 rows into globals 2..6
  const gs = createRoP6GameSwitch({});
  gs.setSwitchExtra(0, 0, 1, C11_COUNTS);
  gs.setSwitchExtra(0, 102, 1, C11_COUNTS);
  const op210 = (id, slot) => synthCmd(210, 4, { g4: 2, argc: 2, args: [id & 0xff, (id >> 8) & 0xff, slot, 0] });
  const sys = [{ id: 10, cmds: [op210(102, 2), op210(103, 3), op210(-1, 4), op210(0, 5), op210(101, 6), synthCmd(2, 0, {})] }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]), gs, gameState: { extraCounts: C11_COUNTS } });
  sess.fireBlock(10);
  assert.equal(runTil(sess).status, 'done');
  assert.deepEqual([2, 3, 4, 5, 6].map((i) => sess.readVar('global', i)), [1, -1, -1, 1, 0], 'id 102 -> 1, 103 (= the count) -> -1, -1 -> -1, 0 -> 1, 101 -> 0');
  assert.deepEqual([[0, 103], [0, -1], [1, 29], [1, 30], [2, 30], [3, 0], [-1, 0]].map(([k, i]) => sess.gameState.getSwitchExtra(k, i)), [-1, -1, 0, -1, -1, -1, -1],
    'the GameSwitch guards: id >= count, id < 0, kind > 2 (uxtb: -1 is 0xff)');
});

test('rop6 vm: [m2-p6-core-vm-save-timer] op248 returns the script costume (stages -1/-1, buy cleared), op246/247 write buy synchronously', () => {
  const story = [{ id: 1000, cmds: [synthCmd(2, 0, {})] }];
  const costumeRun = (op, args, preset) => {
    const gs = createRoP6GameSwitch({ charCount: 8, profileCount: 128 });
    for (const [slot, v, flag] of preset) gs.setCosData(2, slot, v, flag);
    const sys = [{ id: 10, cmds: [synthCmd(op, args.length, { argc: 3, args }), synthCmd(2, 0, {})] }];
    const sess = createRoP6Session({ chunks: synthChunks(sys, story), gs });
    sess.fireBlock(10);
    for (let i = 0; i < 30; i++) sess.tick(1000 + i * 16);
    return { gs, ev: sess.takeEvents().find((e) => e.k === 'costume-wear') };
  };
  // op248: preset buy (111,222) via flag-1 writes; the op must RETURN them
  // (buy reads -1/-1 afterwards) and stage -1/-1 — never the old costume.
  const r248 = costumeRun(248, [2, 0, 0, 0], [[0, 111, 1], [1, 222, 1]]);
  assert.deepEqual([r248.ev.s, r248.ev.h, r248.ev.b], [2, -1, -1], 'op248 stages [char,-1,-1] (ARM ReturnScriptCosData @T 0x1a2f0c)');
  assert.deepEqual([r248.gs.getRealCosDataForNetwork(2, 0, 1), r248.gs.getRealCosDataForNetwork(2, 1, 1)], [-1, -1], 'buy slots cleared locally');
  // op247: ChangeScriptCos writes land synchronously (flag 1 pair).
  const r247 = costumeRun(247, [2, 0, 77, 0, 88, 0], [[0, 1, 0], [1, 2, 0]]);
  assert.deepEqual([r247.ev.s, r247.ev.h, r247.ev.b], [2, 77, 88]);
  assert.deepEqual([r247.gs.getRealCosDataForNetwork(2, 0, 1), r247.gs.getRealCosDataForNetwork(2, 1, 1)], [77, 88], 'op247 buy writes landed before the park');
  assert.deepEqual([r247.gs.getRealCosDataForNetwork(2, 0, 0), r247.gs.getRealCosDataForNetwork(2, 1, 0)], [1, 2], 'wear untouched by ChangeScriptCos');
  // op246: fresh wear (0|0) passes the gate and writes the same pair.
  const r246 = costumeRun(246, [2, 0, 55, 0, 66, 0], []);
  assert.deepEqual([r246.gs.getRealCosDataForNetwork(2, 0, 1), r246.gs.getRealCosDataForNetwork(2, 1, 1)], [55, 66], 'op246 buy writes landed');
});

test('rop6 vm: [m2-p6-core-vm-save-timer] ops202/205 write GetSwitchCharProfile to the dest var; ops214/215/216 emit timer verbs (none refused)', () => {
  assert.equal(ROP6_VM_UNIMPLEMENTED[202], undefined, 'op202 implemented');
  assert.equal(ROP6_VM_UNIMPLEMENTED[205], undefined, 'op205 implemented');
  assert.equal(ROP6_VM_UNIMPLEMENTED[214], undefined, 'op214 implemented');
  assert.equal(ROP6_VM_UNIMPLEMENTED[215], undefined, 'op215 implemented');
  assert.equal(ROP6_VM_UNIMPLEMENTED[216], undefined, 'op216 implemented');
  const gs = createRoP6GameSwitch({ charCount: 8, profileCount: 128 });
  gs.setSwitchCharProfile(3, 2);
  gs.setSwitchCharProfile(5, 1);
  const g202 = (id, dest) => synthCmd(202, 4, { argc: 1, args: [id & 0xff, (id >> 8) & 0xff, dest, 0] });
  const g205 = (id, dest) => synthCmd(205, 4, { argc: 1, args: [id & 0xff, (id >> 8) & 0xff, dest, 0] });
  const sys = [{
    id: 10,
    cmds: [
      g202(3, 7), g205(5, 8), g202(200, 9), // id 200 >= profileCount 128 -> -1
      synthCmd(214, 4, { argc: 2, args: [1, 0, 15, 0] }), // mode 1, delta 15
      synthCmd(215, 4, { argc: 2, args: [45, 0, 86, 3] }), // sec 45, script 902 (0x386)
      synthCmd(216, 8, { argc: 2, args: [30, 0, 0, 0, 9, 3, 0, 0] }), // sec 30, script 777
      synthCmd(2, 0, {}),
    ],
  }];
  const sess = createRoP6Session({ chunks: synthChunks(sys, [{ id: 1000, cmds: [synthCmd(2, 0, {})] }]), gs });
  sess.fireBlock(10);
  const st = runTil(sess);
  assert.equal(st.status, 'done', `timer/profile ops are sync (no park): ${JSON.stringify(st.refusal)}`);
  assert.deepEqual([sess.readVar('global', 7), sess.readVar('global', 8), sess.readVar('global', 9)], [2, 1, -1], 'ops202/205 dest vars carry the raw profile reads');
  const timers = sess.takeEvents().filter((e) => e.k === 'timer');
  assert.deepEqual(timers.map((e) => e.op), [214, 215, 216], 'ops214/215/216 ride the timer emit (timer.js decodes the verbs)');
});

test('rop6 vm: [m2-p6-core-vm-save-timer] ops122/123/124/126 land in the GameSwitch object pools', () => {
  const story = [{ id: 1000, cmds: [synthCmd(2, 0, {})] }];
  const objRun = (cmds, gs) => {
    const sess = createRoP6Session({ chunks: synthChunks([{ id: 10, cmds }], story), gs });
    sess.fireBlock(10);
    for (let i = 0; i < 30; i++) sess.tick(1000 + i * 16);
    return sess.takeEvents();
  };
  const mot = (op, uid, a, motion, sb) => synthCmd(op, 8, { argc: 4, args: [uid & 0xff, (uid >> 8) & 0xff, a & 0xff, (a >> 8) & 0xff, motion & 0xff, (motion >> 8) & 0xff, sb & 0xff, 0] });
  const gs = createRoP6GameSwitch({ charCount: 8, profileCount: 128 });
  assert.equal(gs.getSwitchObjMotion(7), 0, 'fresh getter answers 0 without minting a record');
  assert.equal(gs.mapRecords.length, 0);
  // op122 (flag stack 0): motion + on bit from sb==0; show bit untouched.
  objRun([mot(122, 7, 3, 9, 0), synthCmd(2, 0, {})], gs);
  assert.equal(gs.getSwitchObjMotion(7), 9, 'op122 motion lands in span2');
  assert.equal(gs.getObjOnBit(7), 1, 'op122 sb=0 -> on=1 (bit2)');
  assert.equal(gs.getObjShowBit(7), 0, 'op122 flag 0 leaves the show bit clear');
  // op124 (flag stack 1): show bit set, motion overwritten, on from sb.
  objRun([mot(124, 7, 3, 4, 1), synthCmd(2, 0, {})], gs);
  assert.equal(gs.getSwitchObjMotion(7), 4);
  assert.equal(gs.getObjOnBit(7), 0, 'op124 sb=1 -> on=0');
  assert.equal(gs.getObjShowBit(7), 1, 'op124 flag 1 sets the show bit (bit0)');
  // op123: inline SetBitSwitch(cur+uid, 0, 0) — show bit cleared, motion kept.
  objRun([synthCmd(123, 4, { argc: 2, args: [7, 0, 3, 0] }), synthCmd(2, 0, {})], gs);
  assert.equal(gs.getObjShowBit(7), 0, 'op123 clears the show bit');
  assert.equal(gs.getSwitchObjMotion(7), 4, 'op123 leaves the motion pool alone');
  // op126: door-open pool (span1 ident0) + the obj-door emit fields.
  const evs = objRun([synthCmd(126, 4, { argc: 2, args: [12, 0, 3, 0] }), synthCmd(2, 0, {})], gs);
  assert.equal(gs.getSwitchObjDoorOpen(12), 3, 'op126 door value lands');
  const door = evs.find((e) => e.k === 'obj-door');
  assert.deepEqual([door.op, door.uid, door.val], [126, 12, 3], 'the obj-door emit carries uid/val for the host lane');
});
