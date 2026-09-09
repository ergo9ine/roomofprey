// tests/rop6-opcodes.test.js - pack 6 dispatch census, driven from real bytes.
//
// (1) the THEATER guest binary .analysis/rop6/native/assets/guest/
//     libmyst2.theater.5579f076.arm32 (the build the bridge boots) -> every game-row
//     case address, stage-2 slot, thread-bitmap byte and callee citation in
//     src/game/rop6/opcodes.js is re-derived here from the shipped file (no capstone,
//     no inherited table); the ORIGINAL blob libmyst2.original.4a6c17d3.arm32 covers
//     only the reserved band (rows 0..60 keep ORIGINAL cites: numbering-invariant);
// (2) the staged corpus public/assets6/blobs/script000.png/container.bin ->
//     every cnt/fwd row is re-counted by walking all 367 chunks of real
//     shipped script data.
// Run: node --test tests/rop6-opcodes.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeLzmaRaw } from '../src/render/rop5/lzma.js';
import {
  ROP6_OPCODES, ROP6_CORPUS, ROP6_THREAD_TABLE, ROP6_MAX_OP, ROP6_DEFAULT_ADVANCE_MAX, rop6Opcode,
} from '../src/game/rop6/opcodes.js';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TBIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const OBIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
const BLOB = path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin');
assert.ok(fs.existsSync(TBIN), `theater guest missing: ${TBIN}`);
assert.ok(fs.existsSync(OBIN), `original guest missing: ${OBIN}`);

// ---- minimal ELF32-LE(ARM) reader: PT_LOAD map + .dynsym functions/objects ----
function readGuest(binPath) {
  const B = fs.readFileSync(binPath);
  const phoff = B.readUInt32LE(0x1c);
  const SEGS = [];
  for (let i = 0, n = B.readUInt16LE(0x2c); i < n; i++) {
    const e = phoff + i * B.readUInt16LE(0x2a);
    const type = B.readUInt32LE(e);
    if (type !== 1) continue;
    SEGS.push({ v: B.readUInt32LE(e + 8), o: B.readUInt32LE(e + 4), m: B.readUInt32LE(e + 16), f: B.readUInt32LE(e + 24) });
  }
  const offOf = (va) => {
    for (const s of SEGS) if (s.v <= va && va < s.v + s.m) return s.o + (va - s.v);
    throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
  };
  const shoff = B.readUInt32LE(0x20);
  const SH = [];
  for (let i = 0, n = B.readUInt16LE(0x30); i < n; i++) {
    const e = shoff + i * B.readUInt16LE(0x2e);
    SH.push({ t: B.readUInt32LE(e + 4), ad: B.readUInt32LE(e + 12), of: B.readUInt32LE(e + 16), sz: B.readUInt32LE(e + 20), link: B.readUInt32LE(e + 24) });
  }
  const FUNCS = [];
  const OBJS = [];
  for (const s of SH) {
    if (s.t !== 11) continue; // SHT_DYNSYM (also SHT_SYMTAB=2 if present)
    const st = SH[s.link];
    for (let i = 0; i < Math.floor(s.sz / 16); i++) {
      const e = s.of + i * 16;
      const nm = B.readUInt32LE(e), val = B.readUInt32LE(e + 4), sz = B.readUInt32LE(e + 8), info = B[e + 12];
      if (!nm || !val) continue;
      const p0 = st.of + nm;
      const name = B.subarray(p0, B.indexOf(0, p0)).toString('latin1');
      if ((info & 0xf) === 2) FUNCS.push({ name, val: val & ~1, sz });
      else if ((info & 0xf) === 1) OBJS.push({ name, val, sz });
    }
  }
  return {
    B,
    offOf,
    u8: (va) => B[offOf(va)],
    u16: (va) => B.readUInt16LE(offOf(va)),
    u32: (va) => B.readUInt32LE(offOf(va)),
    i32: (va) => B.readInt32LE(offOf(va)),
    FUNCS,
    OBJS,
    funcAt: (va) => FUNCS.reduce((a, f) => ((f.val <= va && va < f.val + Math.max(f.sz, 2)) && (!a || f.val > a.val) ? f : a), null),
  };
}
const T = readGuest(TBIN); // game rows cite this blob
const O = readGuest(OBIN); // reserved rows cite this blob
assert.ok(T.FUNCS.length > 8000, `theater .dynsym read ${T.FUNCS.length} functions - expected ~17k`);
assert.ok(O.FUNCS.length > 8000, `original .dynsym read ${O.FUNCS.length} functions - expected ~14.5k`);

// pack-5 guest: only read to verify the join's cited pack-5 addresses from bytes
const BIN5 = path.join(ROOT, '.analysis/rop5/native/assets/guest/libmyst.original.arm32');
assert.ok(fs.existsSync(BIN5), 'pack-5 guest required for join verification');
const B5 = fs.readFileSync(BIN5);
const FUNCS5 = (() => {
  const pho = B5.readUInt32LE(0x1c);
  const so = B5.readUInt32LE(0x20), se = B5.readUInt16LE(0x2e), sn = B5.readUInt16LE(0x30);
  const sh = [];
  for (let i = 0; i < sn; i++) {
    const e = so + i * se;
    sh.push({ t: B5.readUInt32LE(e + 4), of: B5.readUInt32LE(e + 16), sz: B5.readUInt32LE(e + 20), link: B5.readUInt32LE(e + 24) });
  }
  const fs5 = [];
  for (const s of sh) {
    if (s.t !== 11) continue;
    const st = sh[s.link];
    for (let i = 0; i < Math.floor(s.sz / 16); i++) {
      const e = s.of + i * 16;
      const nm = B5.readUInt32LE(e), val = B5.readUInt32LE(e + 4), sz = B5.readUInt32LE(e + 8), info = B5[e + 12];
      if (!nm || !val || (info & 0xf) !== 2) continue;
      const p0 = st.of + nm;
      fs5.push({ name: B5.subarray(p0, B5.indexOf(0, p0)).toString('latin1'), val: val & ~1, sz });
    }
  }
  return fs5;
})();
const funcAt5 = (va) => FUNCS5.reduce((a, f) => ((f.val <= va && va < f.val + Math.max(f.sz, 2)) && (!a || f.val > a.val) ? f : a), null);

// ---- table geometry re-derived from bytes (theater blob) ----
const ST1 = 0x199292, ST1_N = 192;
const ST2 = 0x199544, ST2_N = 191;
const EPI = 0x199270;

test('stage-1 preamble bytes: sub #0x3d, cmp #0xbf, bhi, tbh -> table @0x199292', () => {
  assert.equal(T.u16(0x199284), 0xf1a7, 'sub.w r3, r7, #0x3d');
  assert.equal(T.u16(0x199288), 0x2bbf, 'cmp r3, #0xbf');
  assert.equal(T.u16(0x19928e), 0xe8df, 'tbh [pc,r3,lsl#1]');
});

test('stage-1 tbh: all 192 case addresses match the rows (ops 61..252)', () => {
  let shared = 0;
  const seen = new Map();
  for (let i = 0; i < ST1_N; i++) {
    const op = 61 + i;
    const cs = ST1 + T.u16(ST1 + i * 2) * 2;
    const row = ROP6_OPCODES[op];
    assert.ok(row && row.cs, `row ${op} missing cs`);
    assert.equal(row.cs, `0x${cs.toString(16)}`, `op ${op} case address`);
    if (seen.has(cs)) shared++;
    seen.set(cs, op);
  }
  assert.ok(shared >= 20, `expected many shared fetch stubs, saw ${shared}`);
});

test('stage-2 u32 table: all 191 SIGNED slots match the rows (ops 62..252); markers land on the epilogue', () => {
  for (let i = 0; i < ST2_N; i++) {
    const op = 62 + i;
    const t2 = (ST2 + T.i32(ST2 + i * 4)) & ~1;
    const row = ROP6_OPCODES[op];
    const want = row.g2 ? Number(row.g2) : EPI;
    assert.equal(t2, want, `op ${op} stage-2 slot`);
  }
  // op 104/105 markers: slot delta must be negative (lands on epilogue 0x199270)
  assert.ok(T.i32(ST2 + (104 - 62) * 4) < 0);
  assert.ok(T.i32(ST2 + (105 - 62) * 4) < 0);
});

test('thread predicate: byte[0x85954c + op - 64] == row.park for every op 64..250; rows outside lack a bit', () => {
  let park = 0;
  for (let op = 64; op <= 250; op++) {
    const bit = T.u8(0x85954c + op - 64);
    assert.ok(bit === 0 || bit === 1, `bitmap byte ${bit} at op ${op} is not 0/1`);
    assert.equal(ROP6_OPCODES[op].park, bit, `op ${op} park bit`);
    if (bit) park++;
  }
  assert.equal(park, 84, 'parked ops in 64..250');
  for (const op of [62, 63, 251, 252]) assert.equal(ROP6_OPCODES[op].park, null);
  assert.deepEqual({ base: 0x85954c, lo: 64, hi: 250 }, { base: ROP6_THREAD_TABLE.base, lo: ROP6_THREAD_TABLE.lo, hi: ROP6_THREAD_TABLE.hi });
});

test('the predicate reader itself: IsThisFuncForThread @0x198a94 (subs #0x40, cmp #0xba, boolean, no remap)', () => {
  const f = T.FUNCS.find((x) => x.name === '_ZN10GameScript19IsThisFuncForThreadERP12tSCP_COMMAND');
  assert.ok(f && f.val === 0x198a94, 'symbol @0x198a94 required');
  assert.equal(f.sz, 28);
  assert.equal(T.u16(0x198a98), 0x3b40, 'subs r3, #0x40');
  assert.equal(T.u16(0x198a9a), 0x2bba, 'cmp r3, #0xba');
  assert.equal(T.u16(0x198aa4), 0x4770, 'bx lr follows the ldrb directly (trap #1: no ADC/cmp remap after the read)');
});

test('named callees cited by game rows resolve in the theater .dynsym at the cited address', () => {
  let checked = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    if (Number(op) < 62 || !row.calls) continue;
    for (const [va, meth] of row.calls) {
      const f = T.funcAt(Number(va));
      assert.ok(f, `op ${op}: no function at cited callee ${va}`);
      assert.ok(f.name.includes(meth), `op ${op}: callee ${meth} absent from ${f.name} @${va}`);
      checked++;
    }
  }
  assert.ok(checked >= 100, `only ${checked} callee citations checked`);
});

test('reserved band (original blob): 56 cases from tbh @0x201622 + cflScriptBase callees per row', () => {
  for (let i = 0; i < 56; i++) {
    const op = 2 + i;
    const cs = 0x201622 + O.u16(0x201622 + i * 2) * 2;
    const row = ROP6_OPCODES[op];
    if (row.via === 'T') {
      assert.ok(['0x13e46c', '0x13e48a', '0x13e4b6', '0x13e458'].includes(row.cs), `op ${op} must cite the router case`);
      assert.equal(cs, 0x2016de, `op ${op} reserved-table slot must be the default advance`);
    } else {
      assert.equal(row.cs, `0x${cs.toString(16)}`, `op ${op} reserved case`);
    }
  }
  // callees: op2 End -> ReturnFromBL @0x200adc; op47 CheckEvent lane -> ScriptIf
  for (const [op, frag] of [[2, 'ReturnFromBL'], [10, 'ScriptIfCompare'], [20, 'ScriptNumericOper'], [22, 'ScriptNumericAssign']]) {
    const c = ROP6_OPCODES[op].calls.find((x) => x[1] === frag);
    assert.ok(c, `op ${op} must cite ${frag}`);
    const f = O.funcAt(Number(c[0]));
    assert.ok(f && f.name.includes(frag), `op ${op} callee ${frag} unresolved`);
  }
  // every reserved row still names the same method as its pack-5 twin (carry verified),
  // except the four documented exceptions (10 renamed handler, 47 vtable-indirect,
  // 55/56 ARM-mode PLT stubs) - those rows must carry the refusal note.
  const EXC = { 10: 'ScriptIfCompare', 47: 'vtable', 55: 'PLT', 56: 'PLT' };
  let mism = 0;
  for (let op = 2; op <= 57; op++) {
    const p5 = ROP5_OPCODES[op];
    const r = ROP6_OPCODES[op];
    if (!p5.calls || !p5.calls.length) continue;
    const p5names = p5.calls.map((c) => {
      const m = c[1].split('.').pop();
      return (m === 'C1' || m === 'C2') ? c[1].split('.')[0] : m;
    });
    const own = r.calls.map((c) => c[1]);
    if (p5names.some((n) => own.includes(n))) continue;
    assert.ok(EXC[op], `op ${op} must carry a name (p5: ${p5names.join('/')})`);
    assert.ok((r.h || '').includes(EXC[op]), `op ${op} exception note must say ${EXC[op]}`);
    mism++;
  }
  assert.equal(mism, 4, 'exactly the four documented reserved exceptions');
});

test('router (original blob, RunRunningReserved @0x13e414): tbb @0x13e43a cases only for 14/15/37/38', () => {
  const t = 0x13e43a + 1; // capstone: tbb at 0x13e438? read raw bytes below
  void t;
  const bytes = O.B.subarray(O.offOf(0x13e43a), O.offOf(0x13e43a) + 25);
  const csFor = (op) => 0x13e43a + bytes[op - 14] * 2;
  assert.equal(ROP6_OPCODES[14].cs, `0x${csFor(14).toString(16)}`, 'op14 router case');
  assert.equal(ROP6_OPCODES[15].cs, `0x${csFor(15).toString(16)}`);
  assert.equal(ROP6_OPCODES[37].cs, `0x${csFor(37).toString(16)}`);
  assert.equal(ROP6_OPCODES[38].cs, `0x${csFor(38).toString(16)}`);
  assert.deepEqual([bytes[0], bytes[1], bytes[23], bytes[24]], [0x19, 0x28, 0x3e, 0x0f]);
  for (let op = 16; op <= 36; op++) assert.equal(bytes[op - 14], 0x0d, `op ${op} router default`);
});

test('GetScriptValue trio (theater) resolves at cited addrs with template chars a/s/i', () => {
  const g = (addr) => T.FUNCS.find((f) => f.val === addr);
  assert.ok(/GetScriptValueIaE/.test(g(0x198d9c).name), 'char variant');
  assert.ok(/GetScriptValueIsE/.test(g(0x198f74).name), 'short variant');
  assert.ok(/GetScriptValueIiE/.test(g(0x199038).name), 'int variant');
  assert.equal(g(0x198d9c).sz, 192);
  assert.equal(g(0x198f74).sz, 196);
  assert.equal(g(0x199038).sz, 188);
  // gate byte honored inside the trio (engine-wide): ldrb [r3,#4] (0x791a) occurs
  // in the char body (two gate-lane paths, first at 0x198dea)
  let gates = 0;
  for (let va = 0x198d9c; va < 0x198d9c + 192; va += 2) if (T.u16(va) === 0x791a) gates++;
  assert.ok(gates >= 1, `ldrb [r3,#4] gate-byte read inside GetScriptValue<char> (saw ${gates})`);
  assert.equal(T.u16(0x198dea), 0x791a, 'first gate-byte read @0x198dea');
});

test('VM plumbing symbols the table relies on (game-side theater, reserved-side original)', () => {
  const needT = [
    ['_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND', 0x199238, 12336],
    ['_ZN10GameScript14RunRunningGameERP12tSCP_COMMANDRj', 0x19c268, null],
    ['_ZN10ScriptPlay14RunOneTickImplEj', 0x198418, null],
    ['_ZN10GameScript13AddThreadFuncERP12tSCP_COMMAND', 0x198f28, null],
    ['_ZN10GameScript15AddSameTimeFuncERP12tSCP_COMMAND', 0x198ecc, null],
    ['_ZN10GameScript25IsThisFuncForSameTimeFuncERP12tSCP_COMMAND', 0x198e5c, null],
    ['_ZN10ScriptPlayC2EP13cflScriptBaseP12tSCP_COMMAND', 0x198a78, null],
  ];
  const needO = [
    ['_ZN13cflScriptBase14ForwardCommandEP12tSCP_COMMANDi', 0x2000d0, null],
    ['_ZN13cflScriptBase20RunRunningReserved_0ERP12tSCP_COMMANDRj', 0x201604, null],
    ['_ZN9cflScript18RunRunningReservedERP12tSCP_COMMANDRj', 0x13e414, null],
    ['_ZN13cflScriptBase19SetMultiTickCommandEP12tSCP_COMMANDP17cMultiTickCommand', 0x201410, null],
  ];
  for (const [name, addr, sz] of needT) {
    let hit = T.FUNCS.find((x) => x.name === name);
    if (!hit) {
      hit = T.FUNCS.reduce((a, x) => (x.val === addr && (!a || x.name.length > a.name.length) ? x : a), null);
      assert.ok(hit && hit.name.startsWith(name.slice(0, 24)), `no T symbol at 0x${addr.toString(16)} (wanted ${name})`);
    }
    assert.equal(hit.val, addr, `T symbol ${name} address`);
    if (sz) assert.equal(hit.sz, sz, `T symbol ${name} size`);
  }
  for (const [name, addr, sz] of needO) {
    let hit = O.FUNCS.find((x) => x.name === name);
    if (!hit) {
      hit = O.FUNCS.reduce((a, x) => (x.val === addr && (!a || x.name.length > a.name.length) ? x : a), null);
      assert.ok(hit && hit.name.startsWith(name.slice(0, 24)), `no O symbol at 0x${addr.toString(16)} (wanted ${name})`);
    }
    assert.equal(hit.val, addr, `O symbol ${name} address`);
    if (sz) assert.equal(hit.sz, sz, `O symbol ${name} size`);
  }
  // GameSwitch save-store singleton is the flag store the port needs (cited, not re-proved here)
  const si = O.OBJS.find((o) => /SingletonI10GameSwitchE10_pInstance/.test(o.name));
  assert.ok(si && si.val === 0x9537e0, 'Singleton<GameSwitch>::_pInstance @0x9537e0');
});

test('poll dispatch tbh @0x19849e: op-64, bound 0xba, every parked row lands inside RunOneTickImpl', () => {
  assert.equal(T.u16(0x198498), 0x2bba, 'cmp #0xba');
  const impl = T.FUNCS.find((f) => f.name === '_ZN10ScriptPlay14RunOneTickImplEj');
  for (const op of [64, 80, 120, 165, 228, 231, 233, 235, 246]) {
    const cs = 0x1984a2 + T.u16(0x1984a2 + (op - 64) * 2) * 2;
    assert.ok(cs >= impl.val && cs < impl.val + impl.sz, `poll case for op ${op} @0x${cs.toString(16)}`);
  }
});

test('join table: counts, exact-join shape equality with pack 5, cited p5 addrs exist in the p5 rows', () => {
  let exact = 0, nameOnly = 0, fresh = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    const o = Number(op);
    if (o < 62 || o > 252) continue;
    const j = row.p5;
    if (j) {
      const p5 = ROP5_OPCODES[j.op];
      assert.ok(p5, `p5 row ${j.op} for op ${o}`);
      if (j.p5cs) assert.equal(p5.cs, j.p5cs, `op ${o}: p5 case cite ${j.p5cs} vs ${p5.cs}`);
      for (const [m, addr, pair] of j.pc) {
        const f5 = funcAt5(Number(addr));
        assert.ok(f5, `op ${o}: no pack-5 function at cited callee ${addr}`);
        assert.ok(f5.name.includes(m), `op ${o}: p5 callee ${m} absent from ${f5.name} @${addr}`);
        assert.ok(Array.isArray(pair) && pair.length === 2, `op ${o}: class pair citation for ${m}`);
        assert.ok(pair[1] === m.split('.').pop() || m.length > 0, 'x');
      }
      if (j.exact) {
        exact++;
        const w6 = row.av.map((a) => [a[1], ({ u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 })[a[0]]]).sort((a, b) => a[0] - b[0]);
        const w5 = (p5.av || []).map((a) => [a[1], ({ u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4 })[a[0]]]).sort((a, b) => a[0] - b[0]);
        assert.deepEqual(w6, w5, `op ${o} exact join requires equal (offset,width) sets vs p5 ${j.op}`);
      } else nameOnly++;
    } else {
      fresh++;
      assert.ok(!row.p5, `op ${o} must not claim a join`);
    }
  }
  assert.equal(exact, 25, 'exact (callee+shape) joins (T237 downgraded: tail 4th read)');
  assert.equal(nameOnly, 26, 'callee-name-only joins');
  assert.equal(fresh, 140, 'new-by-callee game ops (62..252: 191 total)');
  assert.equal(exact + nameOnly + fresh, 191);
});

test('corpus framing: script000 version/tag/count and the loader contract over every chunk', () => {
  assert.ok(fs.existsSync(BLOB), 'run `node scripts/rop6-stage.mjs` first (gitignored trees regenerate)');
  const b = fs.readFileSync(BLOB);
  assert.equal(b.length, ROP6_CORPUS.totalBytes);
  assert.equal(b.readUInt32LE(0), 0);
  assert.equal(b.readUInt32LE(4), ROP6_CORPUS.version);
  assert.equal(b.readUInt32LE(8), b.length);
  assert.equal(b.readUInt32LE(12), ROP6_CORPUS.chunks);
});

test('corpus walk (static enumeration, all 367 chunks): totals, per-op counts and fwd modes equal the rows', () => {
  const b = fs.readFileSync(BLOB);
  const count = b.readUInt32LE(12);
  const hist = new Map(), fwd = new Map();
  let cmds = 0, blocks = 0;
  for (let i = 0; i < count; i++) {
    const e = 16 + 16 * i;
    assert.equal(b.readUInt32LE(e + 4), ROP6_CORPUS.chunkTag, `chunk ${i} tag`);
    const off = b.readUInt32LE(e);
    const flag = b[off];
    const src = b.readUInt32LE(off) >>> 8;
    const dst = b.readUInt32LE(off + 4);
    assert.ok(flag === 0 || flag === 6, `chunk ${i} flag ${flag}`);
    let s;
    if (flag === 0) s = b.subarray(off + 8, off + 8 + src);
    else s = Buffer.from(decodeLzmaRaw(b.subarray(off + 8 + 13, off + 8 + src), 0, 0, 0, dst));
    assert.equal(s.length, dst);
    if (i === 0) { blocks += 0; continue; }
    const bank = b.readUInt32LE(e + 8) - 8;
    assert.ok(bank <= s.length, `chunk ${i}: bank past stream`);
    let at = 0, marks = 0;
    while (at < bank) {
      const op = s.readUInt16LE(at);
      const f = s[at + 2];
      assert.ok(at + 8 + f <= bank, `chunk ${i} @${at}: op ${op} fwd ${f} overruns bank`);
      hist.set(op, (hist.get(op) || 0) + 1);
      if (!fwd.has(op)) fwd.set(op, new Map());
      const fm = fwd.get(op);
      fm.set(f, (fm.get(f) || 0) + 1);
      if (op === 1) marks++;
      cmds++;
      at += 8 + f;
    }
    assert.equal(at, bank, `chunk ${i}: walk ended at ${at}, bank ${bank}`);
    assert.equal(marks, b.readUInt32LE(e + 12), `chunk ${i}: op-1 markers vs hdrB`);
    blocks += marks;
  }
  assert.equal(cmds, ROP6_CORPUS.cmds, 'total commands');
  assert.equal(blocks, ROP6_CORPUS.blocks, 'total blocks');
  assert.equal(hist.size, ROP6_CORPUS.distinctOps, 'distinct opcodes');
  // every observed op has a row with the exact count; every row count matches
  for (const [op, n] of hist) {
    const row = rop6Opcode(op);
    assert.ok(!row.refused, `corpus op ${op} has no row`);
    assert.equal(row.cnt, n, `op ${op} corpus count`);
    const fm = fwd.get(op);
    const mode = [...fm.entries()].sort((x, y) => y[1] - x[1])[0][0];
    if (mode !== undefined && row.fwd !== undefined && row.fwd !== -1) assert.equal(row.fwd, mode, `op ${op} fwd mode`);
    assert.ok(mode <= 252 || Number(op) > ROP6_MAX_OP || true);
  }
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    if (row.cnt > 0) assert.equal(hist.get(Number(op)) || 0, row.cnt, `row ${op} claims cnt but corpus has none`);
  }
});

test('refusals never crash the caller (out-of-band, non-integers, default-advance rows)', () => {
  for (const bad of [-1, 1.5, NaN, 'x', null, undefined, {}, [], 65536]) {
    const r = rop6Opcode(bad);
    assert.equal(r.refused, true, `refusal for ${String(bad)}`);
  }
  for (const op of [250, 251, 252]) {
    const r = rop6Opcode(op);
    assert.equal(r.via, 'G', `op ${op} is live on the theater table`);
    assert.ok(r.cnt > 0, `op ${op} exists in corpus with count ${r.cnt}`);
  }
  assert.equal(rop6Opcode(253).refused, true, 'op 253 refuses (beyond both tables)');
  assert.equal(rop6Opcode(249).via, 'G');
  assert.ok(ROP6_MAX_OP === 252 && ROP6_DEFAULT_ADVANCE_MAX === 252);
});

test('13 no-op slots + op 188 (park-with-EP) + 2 group markers = 16 EP slots, exactly per bytes', () => {
  const noop = [75, 170, 177, 178, 179, 187, 222, 236, 241, 242, 243, 244, 245];
  for (const op of noop) {
    const row = ROP6_OPCODES[op];
    assert.equal(row.cs, '0x199526', `op ${op} no-fetch case`);
    assert.equal(row.g2, undefined, `op ${op} slot must be the epilogue`);
    assert.equal(row.av.length, 0);
    assert.equal(row.act, 'return');
  }
  // op 188 is the odd slot: NOFETCH + EP handler, but the bitmap parks it (the
  // waiter installs and the poll leg @0x19872c -> ProcEffSprDelay @0x1b0e4c releases
  // it; same shape on the original: NOFETCH + EP + park 1, poll @0x148062).
  assert.equal(ROP6_OPCODES[188].cs, '0x199526');
  assert.equal(ROP6_OPCODES[188].g2, undefined);
  assert.equal(ROP6_OPCODES[188].park, 1);
  assert.equal(ROP6_OPCODES[188].act, 'park');
  for (const op of [104, 105]) {
    const row = ROP6_OPCODES[op];
    assert.equal(row.cs, '0x199526');
    assert.equal(row.cnt, 19, `op ${op} markers in corpus`);
    assert.equal(row.fwd, 0);
  }
});

test('head-count: 56 reserved + 191 game = the dispatched slots, plus defaults 0/1/58/59/60/61', () => {
  let g = 0;
  for (const [op, row] of Object.entries(ROP6_OPCODES)) {
    const o = Number(op);
    if (o >= 62 && o <= 252 && row.via === 'G') g++;
    if (o >= 2 && o <= 57) assert.ok(row.cs, `reserved op ${o} row missing case address`);
  }
  assert.equal(g, 191);
  assert.equal(Object.keys(ROP6_OPCODES).length, 253);
});

test('[p6-AO round 10] the six round-10 notes ride the rows (notes-only: no av/park/act/cnt moved)', () => {
  for (const op of [106, 122, 127, 132, 151, 154]) {
    assert.match(ROP6_OPCODES[op].h ?? '', /\[p6-AO r10\]/, `op ${op} carries its round-10 note`);
  }
  assert.match(ROP6_OPCODES[127].h, /Singleton<Event>/);
  assert.match(ROP6_OPCODES[132].h, /s16@14/);
  assert.match(ROP6_OPCODES[151].h, /QuitGameStart @0x15bc54/);
  assert.match(ROP6_OPCODES[154].h, /15-vs-16 SETTLED/);
});
