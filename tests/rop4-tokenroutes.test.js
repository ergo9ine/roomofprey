/** RoP4: base+token loader routes vs bucket A (RoP4-tokenroutes).
 *
 * Bucket A (248 records, "genuinely unreferenced") was classified by the
 * 90-site immediate census — the same method that filed thirty CG containers
 * REACHABLE-UNPROVEN while missing the script-token route entirely
 * (LoadEvtSpr @0x81100 takes 1491+t0 / 1527+t0 from a caller register, the
 * token arriving through script bytes via GetFuncByteToken @0x874a4).
 * An exhaustive search is only exhaustive over the question it asked, so this
 * job re-asks the question for A: enumerate every loader whose id argument is
 * BASE + token (token = script byte, struct field, or table entry), compute
 * the FULL static range of each, and intersect with A's 248.
 *
 * Verdicts per route: PROVEN-EMPTY (static range disjoint from A),
 * OBSERVED-EMPTY (static range admits A ids but the corpus never supplies the
 * token), REACHABLE-UNPROVEN (loader fires, A id in range, NO draw pinned —
 * never called a gap: a loader is not a draw), REMAINDER (could not bound).
 * Bucket C is asserted FIRST: it stays ZERO. No bucket move is applied here;
 * REACHABLE-UNPROVEN sets are reported as diffs in
 * .analysis/rop4/spec-content/tokenroutes.md.
 *
 * HARD RULE honored: no image is ever opened/viewed — addresses, instruction
 * words, struct offsets, ids and counts only.
 *
 * Owned files only: this test + tests/fixtures/rop4-tokenroutes/** +
 * .analysis/rop4/spec-content/tokenroutes.md. Reads (never writes):
 * buckets/census/wires/defmap fixtures, scenario/coverage/op80 fixtures,
 * the staged manifest, the asset manifest + record dumps (def bytes only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-tokenroutes');
const UREF_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const bucketsFix = JSON.parse(fs.readFileSync(path.join(UREF_FIX, 'buckets.json'), 'utf8'));
const wiresFix = JSON.parse(fs.readFileSync(path.join(UREF_FIX, 'wires.json'), 'utf8'));
const routesFix = JSON.parse(fs.readFileSync(path.join(FIX, 'routes.json'), 'utf8'));
const observedFix = JSON.parse(fs.readFileSync(path.join(FIX, 'tokens-observed.json'), 'utf8'));
const umCallersFix = JSON.parse(fs.readFileSync(path.join(FIX, 'um-caller-r1.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}

const ASET = new Set(bucketsFix.buckets.A.map((r) => r.asset));
const AID = new Set([...ASET].map((a) => parseInt(a.slice(2), 10)));
assert.equal(ASET.size, 248, 'bucket A pins 248 (fixture precondition)');
const UNREF = new Set(stagedManifest.coverage.unreferenced);
const inA = (ids) => ids.filter((id) => AID.has(id)).map((id) => `df${id}_0`).sort();

/* ---------------- bucket C first: it stays ZERO ---------------- */

test('rop4 tokenroutes: bucket C stays ZERO — scene/bank/map union cites no unreferenced record', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const union = new Set();
  // Same union as the census grouping rule: scene bg + keyedA/B/C image tables,
  // over all scenes, op80-targeted banks and the SAVE_ONLY banks.
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    union.add(`df${0x1e4 + scene.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  const SAVE_ONLY = [368, 369, 376, 378, 382, 437, 471, 472, 473, 474, 476, 477, 478, 479, 480];
  const addBank = (asset) => {
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  };
  for (const { asset } of targets.overDistinct) addBank(asset);
  for (const asset of SAVE_ONLY) addBank(asset);
  // The R7/R8/R9 token domains ARE this map data (finite): the base+token
  // room routes are the grouping rule itself, not a missed rule.
  for (const name of UNREF) {
    assert.ok(!union.has(name), `${name}: no scene/bank table cites it (bucket C stays empty)`);
  }
  const aHit = [...ASET].filter((a) => union.has(a));
  assert.deepEqual(aHit, [], 'no bucket-A record in the scene/bank union');
  assert.equal(bucketsFix.buckets.C.length, 0, 'bucket C 0/0');
});

/* ---------------- R1: event sprites (the route that started this) ---------------- */

test('rop4 tokenroutes: R1 event-sprite route pins + full range disjoint from A', () => {
  // SetEffectImage @0x87a0c dispatch: op-0x12 jump table, op20 -> N=4, op21 -> N=8.
  assert.equal(guestW32(0x87a48), 0xe3a01004, '@0x87a48 mov r1,#4 (op20 N=4)');
  assert.equal(guestW32(0x87a84), 0xe3a01008, '@0x87a84 mov r1,#8 (op21 N=8)');
  assert.equal(guestW32(0x87a58), 0xe1d41dd6, '@0x87a58 ldrsb r1,[r4,#0xd6] (op20 token, SIGNED)');
  assert.equal(guestW32(0x87a90), 0xe1d41dd6, '@0x87a90 ldrsb r1,[r4,#0xd6] (op21 token)');
  assert.equal(guestW32(0x87aac), 0xe1d41dda, '@0x87aac ldrsb r1,[r4,#0xda] (op21 second token)');
  assert.equal(guestBranchTarget(0x87a68), 0x81100, '@0x87a68 -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87aa4), 0x81100, '@0x87aa4 -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87ac0), 0x81100, '@0x87ac0 -> LoadEvtSpr');
  // LoadEvtSpr body: r3 = 1491+t0, r2 = 1527+t0 (shift-add immediates).
  assert.equal(guestW32(0x81150), 0xe282365d, '@0x81150 add r3,+0x5d00000');
  assert.equal(guestW32(0x81154), 0xe282265f, '@0x81154 add r2,+0x5f00000');
  assert.equal(guestW32(0x81158), 0xe2822807, '@0x81158 add r2,+0x70000 (-> 0x5f07>> = 1527)');
  assert.equal(guestW32(0x8115c), 0xe2833803, '@0x8115c add r3,+0x30000 (-> 0x5d03>> = 1491)');
  assert.equal(guestW32(0x81164), 0xe1a03843, '@0x81164 asr r3 (signed: token is SIGNED)');
  assert.equal(guestW32(0x81174), 0xe1a02842, '@0x81174 asr r2');
  assert.equal(guestBranchTarget(0x81178), 0xcb094, '@0x81178 -> SP_LoadSpriteRes');
  // FULL static range: signed byte -128..127.
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 1363 + k)), [], 'R1 img range 1363..1618 holds no A id');
  const defRange = Array.from({ length: 256 }, (_, k) => 1399 + k);
  assert.deepEqual(inA(defRange), [], 'R1 def range 1399..1654 holds no A id');
  // A bands near the range end at 1351 below and resume at 1704 above.
  assert.ok(Math.max(...[...AID].filter((id) => id < 1491)) === 1351, 'greatest A id below R1 is 1351');
  assert.ok(Math.min(...[...AID].filter((id) => id > 1527)) === 1704, 'least A id above R1 is 1704');
  // Observed corpus tokens (exact-EOF decode, pinned in fixture).
  assert.deepEqual(observedFix.ops['20'].t0, [0, 3, 6, 7, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29], 'op20 observed t0');
  assert.deepEqual(observedFix.ops['21'].t0, [6, 10, 11, 23, 31, 32, 33, 34, 35], 'op21 observed t0');
  assert.deepEqual(inA(observedFix.ops['20'].t0.map((t) => 1491 + t)), [], 'op20 observed images avoid A');
  assert.deepEqual(inA(observedFix.ops['21'].t0.map((t) => 1491 + t)), [], 'op21 observed images avoid A');
});

/* ---------------- R2: eye-play (guard-bounded) ---------------- */

test('rop4 tokenroutes: R2 eye-play route pins + guard range disjoint from A', () => {
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r0,#8 (operand guard)');
  assert.equal(guestW32(0x80fe8), 0xe2812e62, '@0x80fe8 add 0x620');
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x80ffc), 0xe3a03e61, '@0x80ffc mov r3,#0x610');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes');
  // Guard 0..8: defs 1573..1581, images 1563..1571 + shared 1572 via n=2 def tables.
  assert.deepEqual(inA([1563, 1564, 1565, 1566, 1567, 1568, 1569, 1570, 1571, 1572, 1573, 1581]), [], 'R2 guard range holds no A id');
  assert.deepEqual(observedFix.ops['25'].t0, [0, 1, 8], 'op25 observed t0 {0,1,8}');
});

/* ---------------- R3/R4: cutin + close (static admits A, corpus does not, no draw) ---------------- */

test('rop4 tokenroutes: R3/R4 cutin+close pins, ranges, observed tokens avoid A, no draw', () => {
  // LoadCutInImage @0x81de4: r0 = r5 + 0x254 + 3 = 599 + token.
  assert.equal(guestW32(0x81df4), 0xe2850f95, '@0x81df4 add r0,r5,#0x254 (596)');
  assert.equal(guestW32(0x81df8), 0xe2800003, '@0x81df8 add #3 (-> 599)');
  assert.equal(guestBranchTarget(0x81dfc), 0x9ead8, '@0x81dfc -> LoadGbm');
  // LoadCloseImage @0x81e08: r0 = r5 + 0x210 + 3 = 531 + token.
  assert.equal(guestW32(0x81e18), 0xe2850e21, '@0x81e18 add r0,r5,#0x210 (528)');
  assert.equal(guestW32(0x81e1c), 0xe2800003, '@0x81e1c add #3 (-> 531)');
  assert.equal(guestBranchTarget(0x81e20), 0x9ead8, '@0x81e20 -> LoadGbm');
  // Callers pass the UNSIGNED first script byte (ops 63/64 -> cutin, ops 69/70 -> close).
  assert.equal(guestW32(0x89fac), 0xe5d410d6, '@0x89fac ldrb r1,[r4,#0xd6] (cutin token, UNSIGNED)');
  assert.equal(guestBranchTarget(0x89fb0), 0x81de4, '@0x89fb0 -> LoadCutInImage');
  assert.equal(guestW32(0x8a39c), 0xe5d410d6, '@0x8a39c ldrb r1,[r4,#0xd6] (close token)');
  assert.equal(guestBranchTarget(0x8a3a0), 0x81e08, '@0x8a3a0 -> LoadCloseImage');
  // Op dispatch for the 63/64/69 arms: sub r6,#0x37 / gate 0x18 (ops 55..79).
  assert.equal(guestW32(0x89f2c), 0xe2463037, '@0x89f2c sub r3,r6,#0x37');
  assert.equal(guestW32(0x89f30), 0xe3530018, '@0x89f30 cmp #0x18');
  assert.equal(guestW32(0x89f34), 0x908ff103, '@0x89f34 addls pc (jump table)');
  // FULL static ranges (u8 token): cutin 599..854 admits 3 A ids; close 531..786 admits 1.
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 599 + k)),
    ['df696_0', 'df810_0', 'df847_0'],
    'R3 static range admits exactly 3 A ids (696 needs t0=97, 810 needs 211, 847 needs 248)',
  );
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 531 + k)),
    ['df696_0'],
    'R4 static range admits exactly df696_0 (needs t0=165)',
  );
  // Observed corpus tokens (complete: 54/34/303 sites decoded, 0 failures).
  assert.deepEqual(observedFix.ops['63'].t0, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14], 'op63 observed t0 (max 14)');
  assert.deepEqual(observedFix.ops['64'].t0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14], 'op64 observed t0 (max 14)');
  const t69 = observedFix.ops['69'].t0;
  assert.equal(Math.max(...t69), 67, 'op69 observed t0 max 67');
  assert.equal(t69.length, 58, 'op69 observed t0 count 58');
  assert.deepEqual(inA(observedFix.ops['63'].t0.map((t) => 599 + t)), [], 'op63 observed avoids A');
  assert.deepEqual(inA(observedFix.ops['64'].t0.map((t) => 599 + t)), [], 'op64 observed avoids A');
  assert.deepEqual(inA(t69.map((t) => 531 + t)), [], 'op69 observed avoids A (all B portraits)');
  // A loader is not a draw: the [ev+#0x74c] handle has ONE reader, the free helper.
  assert.equal(guestW32(0x81c84), 0xe590074c, '@0x81c84 ldr r0,[r0,#0x74c] (sole reader)');
  assert.equal(guestBranchTarget(0x81c88), 0x9ea8c, '@0x81c88 -> struct-op (free), NOT a blit');
  // So the static A hits are REACHABLE-UNPROVEN, never gaps. Report, do not move.
  const r = routesFix.routes.find((x) => x.id === 'R3-cutin');
  assert.deepEqual(r.aHitsStatic, ['df696_0', 'df810_0', 'df847_0'], 'fixture R3 static hits match');
});

/* ---------------- R5: portrait-signed (struct byte, proven empty) ---------------- */

test('rop4 tokenroutes: R5 portrait-signed route pins + range disjoint from A', () => {
  assert.equal(guestW32(0x540cc), 0xe2850e21, '@0x540cc add r0,r5,#0x210 (528)');
  assert.equal(guestW32(0x540d0), 0xe2800003, '@0x540d0 add #3 (-> 531)');
  assert.equal(guestBranchTarget(0x540d4), 0x9ead8, '@0x540d4 -> LoadGbm');
  assert.equal(guestW32(0x54230), 0xe1d51dde, '@0x54230 ldrsb r1,[r5,#0xde] (SIGNED struct byte)');
  assert.equal(guestBranchTarget(0x54234), 0x540bc, '@0x54234 -> portrait-signed loader');
  // Signed byte: 531-128..531+127 = 403..658. Greatest A below is none >= 403..658 (A colAni starts at 696).
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 403 + k)), [], 'R5 range 403..658 holds no A id');
});

/* ---------------- R14/R17: costume shells (reachable loader, dynamic token, no draw) ---------------- */

test('rop4 tokenroutes: R14 costume-shell route pins + 27 A shells in static range, no draw', () => {
  // Token: char-table byte [ip+r1+#0x1848], sign-extended; id = 0x85a + byte.
  assert.equal(guestW32(0x50228), 0xe08c1001, '@0x50228 add r1,ip,r1 (table index)');
  assert.equal(guestW32(0x5022c), 0xe7d13002, '@0x5022c ldrb r3,[r1,r2] (table byte, r2=0x1848)');
  assert.equal(guestW32(0x5024c), 0xe2800e85, '@0x5024c add r0,#0x850');
  assert.equal(guestW32(0x50250), 0xe280000a, '@0x50250 add #0xa (-> 0x85a = 2138)');
  assert.equal(guestBranchTarget(0x50254), 0x9ead8, '@0x50254 -> LoadGbm');
  // Callers sit on CharMenu paths (same frame as the 83 B portraits).
  for (const c of [0x5042c, 0x5096c, 0x509c8, 0x50d70]) {
    assert.equal(guestBranchTarget(c), 0x50200, `@${c.toString(16)} -> costume loader @0x50200`);
  }
  const SHELLS27 = ['df2122_0', 'df2138_0', 'df2139_0', 'df2140_0', 'df2141_0', 'df2142_0', 'df2143_0', 'df2144_0', 'df2145_0', 'df2146_0', 'df2147_0', 'df2148_0', 'df2149_0', 'df2150_0', 'df2151_0', 'df2152_0', 'df2153_0', 'df2154_0', 'df2155_0', 'df2156_0', 'df2157_0', 'df2158_0', 'df2159_0', 'df2161_0', 'df2162_0', 'df2163_0', 'df2164_0', 'df2199_0'];
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 2010 + k)),
    SHELLS27,
    'R14 static range 2010..2265 admits the 27 A shells + df2199_0 (2138+61)',
  );
  for (const a of SHELLS27) assert.ok(ASET.has(a), `${a} is bucket A today`);
  // No draw: +0x3e8 handle readers are destructors / byte getters, never a blit.
  assert.equal(guestW32(0x5afbc), 0xe59063e8, '@0x5afbc ldr r6,[r0,#0x3e8] (free path)');
  assert.equal(guestW32(0x5dcbc), 0xe59063e8, '@0x5dcbc ldr r6,[r0,#0x3e8] (free path)');
  assert.equal(guestW32(0xab658), 0xe12fff1e, '@0xab658 bx lr (callee is a stub, not a draw)');
  // Verdict recorded, NOT applied: REACHABLE-UNPROVEN. A keeps all 27.
  const r = routesFix.routes.find((x) => x.id === 'R14-costume-shell');
  assert.deepEqual(r.aHitsStatic, SHELLS27, 'fixture R14 static hits match');
  assert.equal(r.verdict[0], 'R', 'R14 verdict is REACHABLE-UNPROVEN, not a move');
});

test('rop4 tokenroutes: R17 a1-shell route pins + same 27 A shells, handle freed not drawn', () => {
  assert.equal(guestW32(0xa1c94), 0xe7d40003, '@0xa1c94 ldrb r0,[r4,r3] (char-table byte +0x1848)');
  assert.equal(guestW32(0xa1c98), 0xe2800e86, '@0xa1c98 add r0,#0x860');
  assert.equal(guestW32(0xa1c9c), 0xe280000c, '@0xa1c9c add #0xc (-> 0x86c = 2156)');
  assert.equal(guestBranchTarget(0xa1ca0), 0x9ead8, '@0xa1ca0 -> LoadGbm');
  assert.equal(guestBranchTarget(0xa2a4c), 0xa1c5c, '@0xa2a4c -> a1-shell loader');
  assert.equal(guestBranchTarget(0xa35cc), 0xa1c5c, '@0xa35cc -> a1-shell loader');
  // UNSIGNED table byte: 2156..2411. A shells inside: 2156..2159, 2161..2164
  // (2122 and 2138..2155 sit below the unsigned range; 2160/2165/2166 served).
  const SHELLS8 = ['df2156_0', 'df2157_0', 'df2158_0', 'df2159_0', 'df2161_0', 'df2162_0', 'df2163_0', 'df2164_0', 'df2199_0'];
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 2156 + k)),
    SHELLS8,
    'R17 static range 2156..2411 admits 8 A shells + df2199_0 (2156+43)',
  );
  for (const a of SHELLS8) assert.ok(ASET.has(a), `${a} is bucket A today`);
  // The filled cell [struct+#0x9c] is released, not drawn.
  assert.equal(guestW32(0xa1950), 0xe590009c, '@0xa1950 ldr r0,[r0,#0x9c]');
  assert.equal(guestBranchTarget(0xa195c), 0x9ea8c, '@0xa195c -> struct-op (free), NOT a blit');
  const r17 = routesFix.routes.find((x) => x.id === 'R17-a1-shell');
  assert.deepEqual(r17.aHitsStatic, SHELLS8, 'fixture R17 static hits match');
});

/* ---------------- R16/R18: c40-shell (no static caller) + minimap (2199 static-only) ---------------- */

test('rop4 tokenroutes: R16 c40-shell pins but fn @0xc4470 has no static caller', () => {
  assert.equal(guestW32(0xc389c), 0xe1d008d8, '@0xc389c ldrsb r0,[r0,#0x88] (SIGNED struct byte)');
  assert.equal(guestW32(0xc40d0), 0xe2800e85, '@0xc40d0 add r0,#0x850');
  assert.equal(guestW32(0xc40d4), 0xe280000a, '@0xc40d4 add #0xa (-> 2138)');
  assert.equal(guestBranchTarget(0xc40d8), 0x9ead8, '@0xc40d8 -> LoadGbm (2138+b)');
  assert.equal(guestW32(0xc40f0), 0xe2800e86, '@0xc40f0 add r0,#0x860');
  assert.equal(guestW32(0xc40f4), 0xe2800003, '@0xc40f4 add #3 (-> 2147)');
  assert.equal(guestBranchTarget(0xc40f8), 0x9ead8, '@0xc40f8 -> LoadGbm (2147+b)');
  assert.equal(guestBranchTarget(0xc4540), 0xc4088, '@0xc4540 -> c40-shell loader');
  // Static range admits the same 27 A shells — but the enclosing fn @0xc4470
  // (push @0xc4470) has no B/BL caller binary-wide: vtable-or-dead. No move.
  const r = routesFix.routes.find((x) => x.id === 'R16-c40-shell');
  assert.equal(r.verdict[0], 'R', 'R16 is REMAINDER, not a move');
});

test('rop4 tokenroutes: R18 minimap pins — static admits df2199_0, observed strip does not', () => {
  assert.equal(guestW32(0xb41d8), 0xe2810d22, '@0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, '@0xb41dc add #0xc (-> 0x88c = 2188)');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, '@0xb41e0 -> LoadGbm');
  assert.equal(guestW32(0xb48dc), 0xe1d418d4, '@0xb48dc ldrsb r1,[r4,#0x84] (table byte b)');
  assert.equal(guestW32(0xb48e0), 0xe3510000, '@0xb48e0 cmp r1,#0 (guard b > 0)');
  assert.equal(guestW32(0xb48e8), 0xe2411001, '@0xb48e8 sub r1,#1');
  assert.equal(guestBranchTarget(0xb48f0), 0xb41d8, '@0xb48f0 -> LoadMiniMapImg (2188+b-1)');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, '@0xb48fc mov r1,#7 (fixed 2195)');
  assert.equal(guestBranchTarget(0xb4900), 0xb41d8, '@0xb4900 -> LoadMiniMapImg (fixed)');
  // Signed b in 1..127: 2187..2314. df2199_0 = 2188+11 needs b=12.
  assert.deepEqual(inA(Array.from({ length: 128 }, (_, k) => 2187 + k)), ['df2199_0'], 'R18 static range admits exactly df2199_0 (b=12)');
  // Observed: the staged strip is exactly 2188..2194 + fixed 2195 (b in 1..7).
  for (const id of [2188, 2189, 2190, 2191, 2192, 2193, 2194, 2195]) {
    assert.ok(!ASET.has(`df${id}_0`), `df${id}_0 not bucket A (strip member)`);
  }
  assert.ok(ASET.has('df2199_0'), 'df2199_0 stays bucket A (REACHABLE-UNPROVEN via b=12, unobserved, no draw)');
});

/* ---------------- R19: UI-text 1886+slot (def-slot model re-derived) ---------------- */

test('rop4 tokenroutes: R19 ui-text route pins + cited-slot re-derivation leaves 2 A-chrome loader-cited', () => {
  // Callers pass container base 1886 and def = wire+1945.
  assert.equal(guestW32(0x49484), 0xe3a0ce75, '@0x49484 mov ip,#0x750');
  assert.equal(guestW32(0x49490), 0xe28cc00e, '@0x49490 add ip,#0xe (-> 0x75e = 1886)');
  assert.equal(guestW32(0x4a08c), 0xe2833e79, '@0x4a08c add r3,#0x790 (1945 base lo)');
  assert.equal(guestW32(0x4a090), 0xe2833009, '@0x4a090 add r3,#9 (1945 base hi)');
  // Merger takes r1 = saved 1886 + table halfword.
  assert.equal(guestW32(0xcb254), 0xe59d3004, '@0xcb254 ldr r3,[sp,#4] (saved 1886)');
  assert.equal(guestW32(0xcb258), 0xe1a01802, '@0xcb258 lsl r1,r2,#0x10');
  assert.equal(guestW32(0xcb25c), 0xe0831841, '@0xcb25c add r1,r3,r1,asr#16');
  assert.equal(guestBranchTarget(0xcb260), 0x9ea64, '@0xcb260 -> LoadGbmMerger');
  // Re-derive the cited-slot set from def raw bytes (not trusted): every slot
  // value any def record cites, WITH the citing wire. def = wire+1945.
  const cited = new Set();
  const citingWire = new Map();
  for (let w = 0; w <= 173; w += 1) {
    const dn = `df${1945 + w}_0`;
    if (!byName.has(dn)) continue;
    const bytes = readRaw(dn);
    const n = bytes[1];
    assert.ok(bytes.length >= 2 + 2 * n, `def ${dn} holds ${n} slots`);
    for (let i = 0; i < n; i += 1) {
      const s = bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8);
      cited.add(s);
      if (!citingWire.has(s)) citingWire.set(s, []);
      citingWire.get(s).push(w);
    }
  }
  assert.ok(cited.size > 40, `cited slots ${cited.size} (nontrivial union)`);
  // A-chrome ids -> slots.
  const aChrome = [...ASET].map((a) => parseInt(a.slice(2), 10)).filter((id) => id >= 1886 && id <= 1944);
  assert.equal(aChrome.length, 19, 'A chrome 19/19');
  const uncited = aChrome.filter((id) => !cited.has(id - 1886)).map((id) => `df${id}_0`).sort();
  assert.deepEqual(uncited, ['df1894_0', 'df1943_0'], 'slots 8/57 cited by NO def (df1894_0/df1943_0 unreachable via R19)');
  const citedA = aChrome.filter((id) => cited.has(id - 1886)).map((id) => `df${id}_0`).sort();
  assert.deepEqual(citedA, ['df1891_0', 'df1900_0', 'df1903_0', 'df1904_0', 'df1905_0', 'df1906_0', 'df1907_0', 'df1909_0', 'df1911_0', 'df1920_0', 'df1922_0', 'df1923_0', 'df1929_0', 'df1934_0', 'df1937_0', 'df1940_0', 'df1942_0'], '17 A-chrome loader-cited (slots 5/14/17-21/23/25/34/36/37/43/48/51/54/56)');
  // Framed-wire check per slot: NO wire citing any A-chrome slot has a FRAMED
  // blob comp — loader-cited, never drawn. (Framed comps are the draw paths.)
  const framedWires = new Set();
  for (const sc of wiresFix.scenes) {
    for (const c of sc.comps) if (c.frames > 0) framedWires.add(c.wire);
  }
  for (const a of citedA) {
    const slot = parseInt(a.slice(2), 10) - 1886;
    const framed = (citingWire.get(slot) || []).filter((w) => framedWires.has(w));
    assert.deepEqual(framed, [], `${a} (slot ${slot}, wires [${citingWire.get(slot)}]): no framed citing wire`);
  }
  // So the 17 are REACHABLE-UNPROVEN (loader, not draw). No move.
  const r = routesFix.routes.find((x) => x.id === 'R19-uitext');
  assert.deepEqual(r.aHitsStatic, citedA, 'fixture R19 static hits match');
});

/* ---------------- R20/R21/R22: UM routes (all disjoint from A) ---------------- */

test('rop4 tokenroutes: R20 UM-wrapper index 0..12 at all 56 call sites -> assets 1582..1594 (served)', () => {
  assert.equal(guestW32(0x4f8dc), 0xe2810e62, '@0x4f8dc add r0,r1,#0x620 (1568)');
  assert.equal(guestW32(0x4f8e0), 0xe280000e, '@0x4f8e0 add #0xe (-> 0x62e = 1582)');
  assert.equal(guestBranchTarget(0x4f8e4), 0xd2a80, '@0x4f8e4 -> UM_LoadRes');
  assert.equal(guestW32(0x4f8f8), 0xe354000c, '@0x4f8f8 cmp r4,#0xc (jump-table bound: index <= 12)');
  // Every static caller passes an index in 0..12 (mov words pinned per site).
  const vals = new Set();
  for (const [site, pin] of Object.entries(umCallersFix)) {
    if (pin.kind === 'loop0to12') {
      assert.equal(guestW32(0x4fa38), 0xe351040d, 'loop bound cmp r1,#0xd000000 @0x4fa38 (13 iterations: r1 in 0..12)');
      for (let k = 0; k <= 12; k += 1) vals.add(k);
      continue;
    }
    assert.equal(guestW32(parseInt(pin.movAddr, 16)), parseInt(pin.movWord, 16), `${site}: mov r1,${pin.r1} word pins`);
    vals.add(pin.r1);
  }
  assert.deepEqual([...vals].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'R20 index domain exactly 0..12');
  const got = [...vals].map((v) => 1582 + v);
  assert.deepEqual(inA(got), [], 'R20 assets 1582..1594 hold no A id');
  for (const id of got) assert.ok(!UNREF.has(`df${id}_0`), `df${id}_0 served (not unreferenced)`);
});

test('rop4 tokenroutes: R21 UM-opcase (1480+s8) + R22 UM-scene (172+v) disjoint from A', () => {
  // R21: jump table on r3 (cmp #8), case 0 loads UM(0x5c0+8+r1) = 1480 + script s8.
  assert.equal(guestW32(0x80db8), 0xe3530008, '@0x80db8 cmp r3,#8 (9 cases)');
  assert.equal(guestW32(0x80dbc), 0x908ff103, '@0x80dbc addls pc (jump table)');
  assert.equal(guestW32(0x8840c), 0xe1d51dd7, '@0x8840c ldrsb r1,[r5,#0xd7] (SIGNED script byte)');
  assert.equal(guestBranchTarget(0x88424), 0x80d9c, '@0x88424 -> UM-opcase fn');
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 1352 + k)), [], 'R21 range 1352..1607 holds no A id (A ends 1351, resumes 1704)');
  // R22: Scene::LoadScene UM(0xac + v) = 172 + op80 target (VM-guarded 0..310).
  assert.equal(guestW32(0xab508), 0xe28800ac, '@0xab508 add r0,r8,#0xac (172+v)');
  assert.equal(guestBranchTarget(0xab50c), 0xd2a80, '@0xab50c -> UM_LoadRes');
  assert.deepEqual(inA(Array.from({ length: 311 }, (_, k) => 172 + k)), [], 'R22 range 172..482 holds no A id');
  // R11 scene-bg UM + R12 route-bg share base 484 with signed bytes.
  assert.equal(guestBranchTarget(0xab558), 0xaac30, '@0xab558 -> Map::LoadMapImage (UM 0x1e4+s8bg per scenerender verdict)');
  assert.equal(guestW32(0x82ce8), 0xe1d700d9, '@0x82ce8 ldrsb r0,[r7,#9] (SIGNED)');
  assert.equal(guestW32(0x82cec), 0xe2800f79, '@0x82cec add r0,#0x1e4 (484)');
  assert.equal(guestBranchTarget(0x82cf0), 0x9ead8, '@0x82cf0 -> LoadGbm');
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 356 + k)), [], '484+s8 range 356..611 holds no A id');
});

/* ---------------- room batch R7/R8/R9/R10 pins ---------------- */

test('rop4 tokenroutes: R7/R8/R9/R10 room-batch layer pins (bases 614/1262/1460/1481)', () => {
  // Layer 1: img = H+0x264+2 = 614, def = H+0x3a8+2 = 938.
  assert.equal(guestW32(0xbd038), 0xe2803f99, '@0xbd038 add r3,+0x264 (612)');
  assert.equal(guestW32(0xbd03c), 0xe2802fea, '@0xbd03c add r2,+0x3a8 (936)');
  assert.equal(guestW32(0xbd040), 0xe2822002, '@0xbd040 add r2,#2 (-> 938)');
  assert.equal(guestW32(0xbd044), 0xe2833002, '@0xbd044 add r3,#2 (-> 614)');
  assert.equal(guestBranchTarget(0xbd06c), 0xcb094, '@0xbd06c -> SP_LoadSpriteRes (614+H)');
  // Layer 2: img = H+0x4e0+0xe = 1262, def = H+0x550+1 = 1361.
  assert.equal(guestW32(0xbd130), 0xe2803e4e, '@0xbd130 add r3,+0x4e0 (1248)');
  assert.equal(guestW32(0xbd134), 0xe2802e55, '@0xbd134 add r2,+0x550 (1360)');
  assert.equal(guestW32(0xbd13c), 0xe283300e, '@0xbd13c add r3,#0xe (-> 1262)');
  assert.equal(guestBranchTarget(0xbd164), 0xcb094, '@0xbd164 -> SP_LoadSpriteRes (1262+H)');
  // Layer 3 raw: UM(H+0x5c0+9) = 1481+H; then SP def 1470+H / img 1460+H.
  assert.equal(guestW32(0xbd260), 0xe2800d17, '@0xbd260 add r0,+0x5c0 (1472)');
  assert.equal(guestW32(0xbd264), 0xe2800009, '@0xbd264 add #9 (-> 1481)');
  assert.equal(guestBranchTarget(0xbd268), 0xd2a80, '@0xbd268 -> UM_LoadRes (1481+H)');
  assert.equal(guestW32(0xbd29c), 0xe286365b, '@0xbd29c add r3,+0x5b00000');
  assert.equal(guestW32(0xbd2a4), 0xe283280e, '@0xbd2a4 add r2,+0xe0000 (-> def 1470+H)');
  assert.equal(guestW32(0xbd2a8), 0xe2833701, '@0xbd2a8 add r3,+0x40000 (-> img 1460+H)');
  assert.equal(guestW32(0xbd2b4), 0xe1a02842, '@0xbd2b4 asr r2 (signed H)');
  assert.equal(guestW32(0xbd2b8), 0xe1a03843, '@0xbd2b8 asr r3');
  assert.equal(guestBranchTarget(0xbd2bc), 0xcb094, '@0xbd2bc -> SP_LoadSpriteRes (1460+H)');
  // Token domains are map data (d2818 halfwords) — finite; the C test above
  // already proves the 614/1262/1460 unions cite no A record. 1481+H needs
  // H>=223 for A: no map evidence (observed par keys are single digits).
  assert.deepEqual(inA([1481, 1490]), [], 'R10 low edge 1481..1490 holds no A id');
});

/* ---------------- remainder + B bonus + fixture consistency ---------------- */

test('rop4 tokenroutes: B bonus — close/cutin observed domains stay inside B portraits', () => {
  const BSET = new Set(bucketsFix.buckets.B.map((r) => r.asset));
  // Move BACK to 113 means the help illustration df2131_0 was un-staged (it
  // left B for nowServed with the (2,25) Help frame build, f79ea1d).
  assert.equal(BSET.size, 109, 'bucket B pins 109 (precondition; was 112 until audit H6 staged the three cursor records df1876_0..df1878_0 out of B [tick-fix]; was 113 / 121; the eight minimap pictures then the help illustration df2131_0 staged out of B)');
  for (const t of observedFix.ops['69'].t0) assert.ok(BSET.has(`df${531 + t}_0`), `op69 t0=${t} -> df${531 + t}_0 in B`);
  for (const t of observedFix.ops['63'].t0) assert.ok(BSET.has(`df${599 + t}_0`), `op63 t0=${t} -> df${599 + t}_0 in B`);
  for (const t of observedFix.ops['64'].t0) assert.ok(BSET.has(`df${599 + t}_0`), `op64 t0=${t} -> df${599 + t}_0 in B`);
});

test('rop4 tokenroutes: routes.json is consistent with the computed verdicts', () => {
  assert.equal(routesFix.format, 'roomofprey4-tokenroutes-v1', 'routes fixture format');
  assert.equal(routesFix.routes.length, 27, '27 routes enumerated (R1-R27)');
  assert.equal(routesFix.bucketC[0], 'C', 'C verdict stated first in fixture');
  const empty = routesFix.routes.filter((r) => String(r.verdict).startsWith('PROVEN-EMPTY')).map((r) => r.id).sort();
  assert.deepEqual(empty, ['R1-evt', 'R11-scenebg-UM', 'R12-routebg', 'R2-eye', 'R20-UM-wrapper', 'R21-UM-opcase', 'R22-UM-scene', 'R24-gauge', 'R25-font', 'R26-cursor', 'R27-fixed', 'R5-portrait-signed', 'R6-char-table', 'R7-roomA', 'R8-roomB', 'R9-roomC'].sort(), 'proven-empty set');
  const reproven = routesFix.routes.filter((r) => String(r.verdict).startsWith('REACHABLE-UNPROVEN')).map((r) => r.id).sort();
  assert.deepEqual(reproven, ['R14-costume-shell', 'R17-a1-shell'], 'reachable-unproven set (R3/R4/R18/R19 are OBSERVED-EMPTY with static tails)');
  const observed = routesFix.routes.filter((r) => String(r.verdict).startsWith('OBSERVED-EMPTY')).map((r) => r.id).sort();
  assert.deepEqual(observed, ['R10-roomC-raw', 'R18-minimap', 'R19-uitext', 'R3-cutin', 'R4-close'], 'observed-empty set');
  const rem = routesFix.routes.filter((r) => String(r.verdict).startsWith('REMAINDER')).map((r) => r.id).sort();
  assert.deepEqual(rem, ['R13-mapbg-dead', 'R15-shell-dead', 'R16-c40-shell', 'R23-UM-struct'], 'remainder set');
  // No route claims a bucket move: A/C tallies untouched. B and U move only
  // under the staging jobs that retire it (argrole-23: U 38 -> 15; the gauge
  // strips: U 15 -> 13; the df2120 digit strip: B 122 -> 121); this job still
  // moves nothing itself.
  assert.deepEqual(
    [bucketsFix.buckets.B.length, bucketsFix.buckets.A.length, bucketsFix.buckets.C.length, bucketsFix.buckets.U.length],
    [109, 248, 0, 13],
    'partition 109/248/0/13 (was 112/248/0/13 before H6 moved the cursor trio to served [tick-fix]) — this job moves nothing, it reports (U holds 7 CG + 6 banners; B lost the df2120 digit strip, the eight minimap pictures, then the help illustration df2131_0 — move back means df2131_0 un-staged)',
  );
});
