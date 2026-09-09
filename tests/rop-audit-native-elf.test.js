import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HELPER = 'tools/rop-audit/native_elf.py';
const P5 = '.analysis/rop5/native/assets/guest/libmyst.original.arm32';
const P6O = '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32';
const P6T = '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32';
const P4 = '.analysis/rop4/native/libroomofprey1.arm32';

const probe = spawnSync(process.execPath, ['tools/rop-audit/run-native-elf.mjs', '--probe'], {
  cwd: ROOT, encoding: 'utf8', windowsHide: true,
});
const python = probe.status === 0 ? JSON.parse(probe.stdout).python : null;
const nativeOnly = { skip: python ? false : 'requires Python with Capstone; native audit preflight is still mandatory' };

function elf(bin, ...args) {
  return spawnSync(python, [HELPER, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    // V-tools2 xref RUNS its unresolved-site report in full: a pack-5 query
    // emits ~9k `#` lines, well past spawnSync's 1 MB default buffer.
    maxBuffer: 128 * 1024 * 1024,
    env: { ...process.env, NAT_BIN: join(ROOT, bin) },
  });
}

function ok(bin, ...args) {
  const r = elf(bin, ...args);
  assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

test('xref finds the pack-5 LoadField caller hidden by the imm11-bit10 mask (the seven-round bug)', nativeOnly, () => {
  // FB-mapedge §0/§1: LoadState's tail b.w at 0x150d44 -> LoadField @0x14f110
  // is the ONLY caller; every prior THUMB scan (mask (w2&0xD400)==0xD400,
  // requiring BL + imm11 bit10) reported zero. Byte-pinned window:
  // 0x150d44 = fe f7 e4 b9 (w1=F7FE w2=B9E4: B.W, S=1, J1=1, J2=1, imm11=0x1E4).
  const out = ok(P5, 'xref', '0x14f110');
  assert.match(out, /^00150d44 {2}b\.w #0x14f110 <_ZN16cGameInGameState9LoadStateEa\+0x88>$/m);
  assert.match(out, /^# 1 xref\(s\) to 0x14f110 \(thumb\)$/m);
  // The old tool accepted an even vaddr; a Thumb function's symbol carries +1.
  const odd = ok(P5, 'xref', '0x14f111');
  assert.equal(odd, out);
  // LoadField's own tail exit b.w -> 0x14f094 (@0x14f15a) and its BL arm of
  // SetDefScriptOffset (@0x14f146 -> 0x14f0fa) are the other byte-pinned sites.
  assert.match(ok(P5, 'xref', '0x14f094'), /^0014f15a {2}b\.w #0x14f094 <_ZN16cGameInGameState9LoadFieldEv\+0x4a>$/m);
  assert.match(ok(P5, 'xref', '0x14f0fa'), /^0014f146 {2}bl #0x14f0fa <_ZN16cGameInGameState9LoadFieldEv\+0x36>$/m);
  // 16-bit B and B.cond also resolve now; the scan is THUMB-halfword granular.
  // V-tools2 adds TWO more edges the pre-V2 scanner was blind to, both real
  // bytes of LoadState's own switch on r1 (`cmp r1,#0xc` @0x150cc4): the
  // 32-bit conditional default `bhi.w #0x150dd6` @0x150cc6 (00 f2 86 80) and
  // case 6 of `tbh [pc,r1,lsl #1]` @0x150cca (df e8 11 f0) -> 0x150dd6
  // (table base 0x150cce, entry 6 = u16 0x84 at 0x150cda, 0x150cce + 2*0x84
  //  = 0x150dd6 exactly).
  const b16 = ok(P5, 'xref', '0x150dd6', 'thumb');
  assert.match(b16, /^00150d1e {2}b #0x150dd6/m);
  assert.match(b16, /^00150da6 {2}b #0x150dd6/m);
  assert.match(b16, /^00150cfa {2}bne #0x150dd6/m);
  assert.match(b16, /^00150cc6 {2}bhi\.w #0x150dd6/m);
  assert.match(b16, /^00150cca {2}tbh#6 #0x150dd6/m);
  assert.match(b16, /^# 5 xref\(s\) to 0x150dd6 \(thumb\)$/m);
});

test('xref keeps finding ARM b/bl encodings (pack-4 regression)', nativeOnly, () => {
  // getLinkedText @0x5dc44 in the ARM-mode pack-4 guest: 58 direct bl callers,
  // re-counted off the bytes this round; first/last site byte-pinned.
  const out = ok(P4, 'xref', '0x5dc44', 'arm');
  assert.match(out, /^0002f2f4 {2}bl #0x5dc44 <CharInfoMenu_Render\+0xb8>$/m);
  assert.match(out, /^0005bb54 {2}bl #0x5dc44 <QuitMenu_drawBg\+0x6c>$/m);
  assert.match(out, /^# 58 xref\(s\) to 0x5dc44 \(arm\)$/m);
  // Bare `xref` on the ARM-dominant binary must equal the ARM-mode scan
  // (auto mode, no THUMB pollution of ARM data words).
  assert.equal(ok(P4, 'xref', '0x5dc44'), out);
});

test('xref works on both pack-6 binaries and surfaces GameScript tail calls', nativeOnly, () => {
  // cGameScript renamed to GameScript between builds; in BOTH pack-6
  // binaries RunRunningGame reaches SetThreadFunc by one bl + two tail b.w:
  // orig @0x14ba9e/@0x14bb0c/@0x14bb18 -> 0x148b70, theater -> 0x199238.
  const o = ok(P6O, 'xref', '0x148b71');
  assert.match(o, /^0014ba9e {2}bl #0x148b70/m);
  assert.match(o, /^0014bb0c {2}b\.w #0x148b70/m);
  assert.match(o, /^# 3 xref\(s\) to 0x148b70 \(thumb\)$/m);
  const t = ok(P6T, 'xref', '0x199239');
  assert.match(t, /^0019c2c6 {2}bl #0x199238/m);
  assert.match(t, /^0019c334 {2}b\.w #0x199238/m);
  assert.match(t, /^# 3 xref\(s\) to 0x199238 \(thumb\)$/m);
});

test('dis decodes THUMB windows - B.W tail, IT block, BL, TBB - with bytes', nativeOnly, () => {
  // 0x150d44 window: pop.w / the hidden tail b.w #0x14f110 (fe f7 e4 b9).
  const tail = ok(P5, 'dis', '0x150d40', '6');
  assert.match(tail, /^00150d44 {2}fe f7 e4 b9 {1,4}b\.w {4,6}#0x14f110 <_ZN16cGameInGameState9LoadStateEa\+0x88>$/m);
  // LoadField prologue: `itt eq` @0x14f124 (04 bf) makes the compare-and-remap
  // idiom readable, then bl #0x14f0fa @0x14f146 and b.w #0x14f094 @0x14f15a.
  const field = ok(P5, 'dis', '0x14f110', '34');
  assert.match(field, /^0014f124 {2}04 bf {6,}itt {6,6}eq/m);
  assert.match(field, /^0014f146 {2}ff f7 d8 ff {1,4}bl {5,7}#0x14f0fa/m);
  assert.match(field, /^0014f15a {2}ff f7 9b bf {1,4}b\.w {4,6}#0x14f094/m);
  // TBB with its [pc, rN] operand (cGameManager::CreateEnvironment switch).
  const barrier = ok(P5, 'dis', '0x10a090', '3');
  assert.match(barrier, /^0010a094 {2}df e8 01 f0 {1,4}tbb {5,7}\[pc, r1\]/m);
  // Explicit mode override and ARM auto-detect (pack-4 is ARM-dominant).
  assert.match(ok(P5, 'dis', '0x14f111', '4', 'thumb'), /^0014f110 {2}37 b5 {6,}push/m);
  assert.match(ok(P4, 'dis', '0x5dc44', '5'), /^0005dc44 {2}1c 30 9f e5 {1,4}ldr {4,6}r3, \[pc, #0x1c\] <getLinkedText>$/m);
});

test('table reads a THUMB tbb jump table off real bytes', nativeOnly, () => {
  // cGameManager::CreateEnvironment: cmp r1,#0xb + bhi default 0x10a0ca,
  // tbb [pc,r1] @0x10a094, byte table at 0x10a098 (0a ... -> case 0 = 0x10a0ac).
  const out = ok(P5, 'table', '0x10a08c');
  assert.match(out, /^# cmp #11, tbb at 0x10a094, table base 0x10a098/m);
  assert.match(out, /^ {2}case 0 {3}target 0x10a0ac$/m);
  assert.match(out, /^ {2}case 1 {3}target 0x10a0ca$/m);
  assert.match(out, /^ {2}case 11 {2}target 0x10a0bc$/m);
  // ARM addls tables still refuse cleanly when no pair is present.
  assert.match(ok(P5, 'table', '0x14f110', 'arm'), /no `cmp #K` \+ `addls/m);
});

test('sym reads .dynsym (the only table) from all three guest binaries', nativeOnly, () => {
  const p5 = ok(P5, 'sym', 'SetThreadFunc');
  assert.match(p5, /^001108c9 size=12980 {2}_ZN11cGameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(p5, /^# \d+ match\(es\) for 'SetThreadFunc' in 12795 symbol\(s\) read from section headers$/m);
  const po = ok(P6O, 'sym', 'SetThreadFunc');
  assert.match(po, /^00148b71 size=11984 {2}_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(po, /^# 1 match\(es\) for 'SetThreadFunc' in 14819 symbol\(s\) read from section headers$/m);
  const pt = ok(P6T, 'sym', 'SetThreadFunc');
  assert.match(pt, /^00199239 size=12336 {2}_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND$/m);
  assert.match(pt, /^# 1 match\(es\) for 'SetThreadFunc' in 17260 symbol\(s\) read from section headers$/m);
  // A no-match names the table size instead of answering with silence.
  const miss = ok(P5, 'sym', 'NoSuchSym9Zzz');
  assert.match(miss, /^# 0 match\(es\) for 'NoSuchSym9Zzz' in 12795 symbol\(s\) read from section headers$/m);
});

test('PT_DYNAMIC fallback reads the same .dynsym the section headers do (real bytes, both pack-6 builds and pack 5)', nativeOnly, () => {
  const script = `
import os, sys, json
sys.path.insert(0, os.path.join('.', 'tools', 'rop-audit'))
import native_elf as ne
dyn = ne._dynamic_syms()
sec = {(nm, val): sz for nm, val, sz in ne._section_syms()}
print(json.dumps({
  'dyn': len(dyn),
  'sec': len(sec),
  'dynOnly': [nm for nm, val, sz in dyn if (nm, val) not in sec],
  'hasKnown': any(nm == os.environ['KNOWN_SYM'] and (val & 1) for nm, val, sz in dyn),
}))
`;
  for (const [bin, known] of [[P5, '_ZN11cGameScript13SetThreadFuncERP12tSCP_COMMAND'],
    [P6O, '_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND'],
    [P6T, '_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND']]) {
    const r = spawnSync(python, ['-c', script], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true,
      env: { ...process.env, NAT_BIN: join(ROOT, bin), KNOWN_SYM: known },
    });
    assert.equal(r.status, 0, r.stderr);
    const got = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
    assert.ok(got.dyn > 10000, `${bin}: PT_DYNAMIC read only ${got.dyn} symbols`);
    assert.equal(got.dyn, got.sec, `${bin}: fallback and section reads disagree`);
    assert.deepEqual(got.dynOnly, [], `${bin}: fallback names absent from the section read`);
    assert.ok(got.hasKnown, `${bin}: PT_DYNAMIC fallback lost ${known}`);
  }
});

test('sym fails loudly when it cannot read a table - silence is not an answer', nativeOnly, () => {
  // A real shipped non-ELF asset (ftt container PNG): must exit nonzero and
  // say why, not print "no symbols".
  const r = elf('public/assets5/containers/image00.png', 'sym', '_ZN');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /is not an ELF file/);
});

test('the wrapper resolves --bin against real guest binaries and keeps arm/thumb modes straight', nativeOnly, () => {
  const r = spawnSync(process.execPath,
    ['tools/rop-audit/run-native-elf.mjs', '--bin', P5, 'at', '0x14f110'],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /_ZN16cGameInGameState9LoadFieldEv/);
});

test('xref carries TBB/TBH and delta-table edges — pack-6 game dispatch is no longer invisible', nativeOnly, () => {
  // Stage 1: `sub.w r3,r7,#0x3d / cmp r3,#0xbc / bhi.w -> 0x148e58 /
  // tbh [pc,r3,lsl#1] @0x148bc6` (bytes df e8 13 f0), halfword table base
  // @0x148bca, 189 slots for ops 61..249. op74 = case 74-61 = 13; the
  // shared fetch case @0x149168 is the cs column of eleven ops in
  // src/game/rop6/opcodes.js (61/68/74/101/120/121/151/152/200/231/237) —
  // every one is now an xref edge. Pre-V2 this query returned 0.
  const stage1 = ok(P6O, 'xref', '0x149168');
  assert.match(stage1, /^00148bc6 {2}tbh#0 #0x149168 <_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND\+0x56>$/m);
  assert.match(stage1, /^00148bc6 {2}tbh#13 #0x149168/m);
  assert.match(stage1, /^# 11 xref\(s\) to 0x149168 \(thumb\)$/m);
  assert.match(ok(P6O, 'xref', '0x14920c'), /^00148bc6 {2}tbh#186 #0x14920c/m); // op247 (247-61)
  // Stage 2: `cmp r3,#0xbb @0x148e66 / bhi.w -> 0x148ba8 / adr r1,#8 @0x148e6c
  // (base = (0x148e6c+4 & ~3) + 8 = 0x148e78) / ldr.w r2,[r1,r3,lsl#2] @0x148e6e
  // / add r1,r2 @0x148e72 / bx r1 @0x148e74` — signed u32 deltas, ops 62..249.
  // op64 = slot 2 -> 0x148e78 + s32@0x148e80 (0x1651) = 0x14a4c9 & ~1
  // = 0x14a4c8, exactly the g2 column of op64 in opcodes.js.
  const stage2 = ok(P6O, 'xref', '0x14a4c8');
  assert.match(stage2, /^00148e74 {2}bx\.lut#2 #0x14a4c8 <_ZN10GameScript13SetThreadFuncERP12tSCP_COMMAND\+0x304>$/m);
  assert.match(ok(P6O, 'xref', '0x14b748'), /^00148e74 {2}bx\.lut#83 #0x14b748/m); // op145 (145-62)
  // A resolved delta table must never show up as an unresolved site.
  assert.doesNotMatch(stage2, /# unres-indirect 00148e74 /);
  // Full-table sweep on the real bytes: stage-1 189/189 case targets in code,
  // stage-2 188/188 deltas resolving to code, op->case arithmetic exact.
  const script = `
import os, sys, json
sys.path.insert(0, os.path.join('.', 'tools', 'rop-audit'))
import native_elf as ne
s1 = ne._win(0x148bc6, 'thumb')
k1 = ne._cmp_bound(ne._hist(s1, 'thumb'), len(s1), 'r3')
base1 = 0x148bc6 + 4
ok1 = [ne._in_exec(base1 + 2 * ne._peek_u16(base1 + 2 * i)) for i in range(k1 + 1)]
s2 = ne._win(0x148e74, 'thumb')
k2 = ne._cmp_bound(ne._hist(s2, 'thumb'), len(s2) - 3, 'r3')
base2 = 0x148e78
ok2 = [ne._in_exec((base2 + ne._peek_s32(base2 + 4 * i)) & ~1) for i in range(k2 + 1)]
targets = {i: (base2 + ne._peek_s32(base2 + 4 * i)) & ~1 for i in range(k2 + 1)}
print(json.dumps({'k1': k1 + 1, 'all1': all(ok1), 'k2': k2 + 1, 'all2': all(ok2),
                  'op64': hex(targets[64 - 62]), 'op145': hex(targets[145 - 62]),
                  'op237': hex(targets[237 - 62])}))
`;
  const r = spawnSync(python, ['-c', script], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, NAT_BIN: join(ROOT, P6O) },
  });
  assert.equal(r.status, 0, r.stderr);
  const sweep = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.equal(sweep.k1, 189, 'stage-1 tbh slot count');
  assert.equal(sweep.all1, true, 'stage-1 has a non-code case target');
  assert.equal(sweep.k2, 188, 'stage-2 delta slot count');
  assert.equal(sweep.all2, true, 'stage-2 has a non-code delta target');
  assert.equal(sweep.op64, '0x14a4c8');
  assert.equal(sweep.op145, '0x14b748');
  assert.equal(sweep.op237, '0x14a13c');
  // The theater binary carries its OWN re-derived dispatch table (renamed
  // build): tbh [pc,r3] @0x19928e bounded by cmp #0xbf (192 slots), case 0
  // = u16 0x2d7 at 0x199292 -> 0x199292 + 2*0x2d7 = 0x199840.
  const th = ok(P6T, 'xref', '0x199840');
  assert.match(th, /^0019928e {2}tbh#0 #0x199840/m);
  // CBZ (16-bit compare-and-branch) edges too: `cbz r0,#0x142fc6` @0x142fc0
  // (bytes 08 b1 inside cEnvironmentWorld::CreateStateInstance's switch).
  assert.match(ok(P6O, 'xref', '0x142fc6', 'thumb'), /^00142fc0 {2}cbz #0x142fc6/m);
});

test('xref names indirect sites it cannot follow instead of dropping them', nativeOnly, () => {
  // Every `blx rN` in these binaries is a virtual dispatch fed by a data
  // pointer (thousands of `ldr r3,[r0] / ldr r3,[r3,#slot] / blx r3` chains).
  // Pack 5's OnKeypress trampoline @0x1017c8: bytes 08 b5 / 03 68 / d3 f8 ac 31 /
  // 98 47 — `ldr r3,[r0]`, `ldr r3,[r3,#0x1ac]`, `blx r3`. The def chain is
  // followed exactly that deep and then the site is REPORTED by address with
  // the reason naming the data-dependent load — the old tool said nothing.
  const p5 = ok(P5, 'xref', '0x150dd6');
  assert.match(p5, /^# unres-indirect 001017c8 blx r3: ldr r3, \[r3, #0x1ac\]: base ldr r3, \[r0\]: base no def of r0 before 0x1017c2$/m);
  // Pack 6 main: same class of site is reported (cflSecureMem::cflSecureMem
  // @0x203d1c `ldr r3,[r3,#8]` after `ldr r3,[r0]` on the incoming r0, blx
  // r3 @0x203d1e) — the reason names both loads and the arg register.
  const p6 = ok(P6O, 'xref', '0x14a4c8');
  assert.match(p6, /^# unres-indirect 00203d1e blx r3: ldr r3, \[r3, #8\]: base ldr r3, \[r0\]: base no def of r0 before 0x203d14$/m);
  // The resolved-table bx must NOT appear as unresolved: the stage-2 site
  // 0x148e74 was seen, the table read, and only the queried slot is an edge.
  assert.doesNotMatch(p6, /^# unres-indirect 00148e74 /m);
  // bx lr sites are counted as returns (2472+ on pack 6 main), never edges.
  const met6 = p6.match(/^# scan met \d+ unresolved indirect call\/jump site\(s\), \d+ unreadable table\(s\), (\d+) bx-lr return\(s\)$/m);
  assert.ok(met6, 'footer present');
  assert.ok(Number(met6[1]) > 1000, 'bx-lr returns counted: %s', met6 && met6[1]);
  // A literal-pool value that decodes "successfully" but is DATA is refused,
  // not fabricated: theater 0x59774c `bx r1` — the bytes are the low half of
  // pool word 0x350047a4 (a4 47 35 00 @0x597748) and the "literal load"
  // before it reads pool word 0x3536e8. Even value + thumb bit absent = not
  // a thumb function -> reported unresolved with the value named.
  const th = ok(P6T, 'xref', '0x3536e8');
  assert.match(th, /^# unres-indirect 0059774c bx r1: resolves to 0x3536e8 .*even value in THUMB mode/m);
  // Same honesty for the NULL function-pointer slot: theater 0x1491dc
  // `blx r3` fed by a pool 0x0 -> reported as a NULL slot, not called.
  assert.match(th, /^# unres-indirect 001491dc blx r3: resolves to 0x0 \(literal 0x0 @0x1491e4\): NULL pointer slot/m);
});

test('got follows THUMB ldr/add/ldr GOT chains on pack 6 and still handles ARM (pack 4)', nativeOnly, () => {
  // GameScript::GetScriptValue<char> @0x1486d4: `ldr r4,[pc,#0xa8]` (literal
  // @0x148784 = 0x7f4a18) / `add r4, pc` @0x1486e0 -> slot 0x93d0fc (inside
  // .got [0x93c7cc,0x93fff0)) / `ldr r4,[r4]` @0x1486e2. On-disk value
  // 0x93c280 with an .rel.dyn entry -> _ZTIa (typeinfo for char): the
  // "runtime-patched strategy pointer" the port's refusals cited is now a
  // readable static chain.
  const g1 = ok(P6O, 'got', '0x1486e0');
  assert.match(g1, /slot 0x93d0fc \(literal 0x7f4a18 @0x148784\)/);
  assert.match(g1, /via consumer `r4, \[r4\]` @0x1486e2/);
  assert.match(g1, /entry 0x93d0fc -> value 0x93c280/);
  assert.match(g1, /\.rel\.dyn @0x93d0fc: R_ARM type 23/);
  assert.match(g1, /_ZTIa/);
  // The int lane: `ldr r1,[pc,#0x78]` @0x148712 (literal @0x14878c =
  // 0x7f49ea) / `add r1, pc` @0x148716 -> slot 0x93d104 -> 0x93c230 = _ZTIs.
  const g2 = ok(P6O, 'got', '0x148716');
  assert.match(g2, /slot 0x93d104 .* entry 0x93d104 -> value 0x93c230/s);
  assert.match(g2, /_ZTIs/);
  // Explicit thumb mode must agree with the auto-detected one.
  assert.equal(ok(P6O, 'got', '0x148716', 'thumb'), g2);
  // ARM contract unchanged — the docstring's own pack-4 example still
  // resolves through add rX,pc,rY + traced literal + slot literal.
  const g4 = ok(P4, 'got', '0x4f3dc', '0x4f544');
  assert.match(g4, /^GOT base 0x766b0 \(literal 0x272cc at 0x4f540\); slot 0x5f8 -> entry 0x76ca8 -> value 0x8fe5c$/m);
  assert.match(g4, /_cEvtZone/);
  // Fail-closed: a non-add address must raise, not guess.
  const bad = elf(P6O, 'got', '0x1486da');
  assert.notEqual(bad.status, 0);
});
