/** RoP3 (pack 3) native-parity pins — the cursor particle burst (room-draw /
 *  world-input area): ParticleOpen @0x86080 over "p/P_CUR" (Cursor_loadRes
 *  @0x374c8), ParticleGenerate @0x85a14 (Cursor_pressOkKey @0x35be8),
 *  ParticleOnIdle @0x85a78 (Map_drawMap @0x763cc) and every internal_* helper,
 *  drawing through Cursor_drawParticle @0x35310.
 *
 *  Golden vectors: tests/fixtures/rop3-parity-room-particles/native-vectors.json
 *  from tools/rop-audit/rop3-particle-cpu.py (Unicorn, 300 cases: the real
 *  p/P_CUR record and seeded synthetic records). After EVERY call the set
 *  header, every emitter record, the whole particle array and the callback log
 *  must equal src/game/rop3/particle3.js.
 *
 *  FIXED: the OK press particle burst was never modelled nor painted (the
 *  world3 replay logged a 'particles' marker only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import * as P from '../src/game/rop3/particle3.js';
import { replayParticleCase } from './rop3-particle-replay.mjs';
import { parObjNames } from '../src/resources/rop3/sprites.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const VEC = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-particles', 'native-vectors.json'), 'utf8'));

test('native words: the particle routines and their tables', () => {
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VEC.source.sha256);
  assert.equal(u32(0x763cc), 0xeb003da9, 'Map_drawMap: bl ParticleOnIdle');
  assert.equal(u32(0x35be8), 0xeb013f89, 'Cursor_pressOkKey: bl ParticleGenerate');
  assert.equal(u32(0x86020), 0x431bde83, 'the /1000000 magic of the accel terms');
  // sin_table @0xa8198 / cos_table @0xa81e0 (in .data: file offset = VA - 0x1000)
  for (let i = 0; i < 72; i += 1) {
    assert.equal(BIN.readInt8(0xa8198 - 0x1000 + i), P.ROP3_SIN_TABLE[i], `sin_table[${i}]`);
    assert.equal(BIN.readInt8(0xa81e0 - 0x1000 + i), P.ROP3_COS_TABLE[i], `cos_table[${i}]`);
  }
});

test('particle3 replays every native particle vector exactly', () => {
  assert.ok(VEC.cases.length >= 300);
  let draws = 0;
  for (const c of VEC.cases) {
    const trace = replayParticleCase(c);
    const dig = crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16);
    if (dig !== c.digest) assert.fail(`${c.label}: trace differs from the guest`);
    for (const t of trace) draws += t[2].length;
  }
  assert.ok(draws > 20000, `compared ${draws} Cursor_drawParticle calls`);
});

const A3 = path.join(ROOT, 'public', 'assets3');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(A3, 'manifest.json'), 'utf8'));
const PARTICLES = JSON.parse(fs.readFileSync(path.join(A3, 'particles.json'), 'utf8'));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('[P3-C10] particles.json carries p/P_CUR and the 16 cond-18 configs po/PAR_PO_00..15 byte-exact', () => {
  const names = Object.keys(PARTICLES.records).sort();
  assert.deepEqual(names, ['p/P_CUR', ...Array.from({ length: 16 }, (_, i) => `po/PAR_PO_${String(i).padStart(2, '0')}`)]);
  for (const n of names) {
    const rec = MANIFEST.records.find((r) => r.name === n);
    const bytes = Buffer.from(PARTICLES.records[n], 'hex');
    assert.equal(bytes.length, rec.size, `${n} size`);
    assert.equal(sha(bytes), rec.sha256, `${n} is the VFS record`);
    if (n.startsWith('po/')) {
      assert.equal(bytes.length, 53, `${n}: 1 type byte + one 0x34 emitter`);
      assert.equal(bytes[0], 0, `${n}: type 0`);
      assert.ok(P.particleOpen(Uint8Array.from(bytes)), `${n} opens`);
    }
  }
});

test('[P3-C10] native words: makeParObj, the kind-5 arm, Objects_drawParticle, the first-draw reset', () => {
  const W = [
    [0x4ba08, 0xeb00e1ae, 'cond 18: bl Objects_makeParObj'], [0x8410c, 0xe5c5200a, 'show := 1'],
    [0x84150, 0xeb0007ca, 'bl ParticleOpen'], [0x84178, 0xeb000625, 'first burst: bl ParticleGenerate'],
    [0x841d4, 0xeb001e27, 'bl SP_loadSpResS (_cSprPar + idx*0x44)'], [0x841f0, 0xe5c3200a, '[map+0xa] += 1'],
    [0x8ba4c, 0xe5cb3038, 'SP_loadSprite: cell +0x40 := 0'],
    [0x83e20, 0xe5d33005, 'option[5] gate'], [0x83e3c, 0xe5d3300a, 'show [rec+0xa] gate'],
    [0x83e8c, 0xeb0006f9, 'bl ParticleOnIdle'], [0x83e90, 0xe250c000, 'live count != 0 -> done'],
    [0x83ec8, 0xea0006d1, 'b ParticleGenerate (regenerate)'],
    [0x83fa8, 0xe2515000, 'drawParticle: emitter != 0 -> no draw'], [0x84030, 0xeb001bb0, 'bl SP_drawSpriteEffSimple'],
    [0x84040, 0xe2833001, 'frame + 1'], [0x84044, 0xe5c43040, 'strb [cell,#0x40]'], [0x8af4c, 0xe5c40000, 'clamped frame written back'],
    [0x850a8, 0xe1c023f8, 'ParticleTimeReset: strd 0,0 -> [set+0x38]'], [0x51f00, 0xeb00c858, 'GameFrame_Process: bl Objects_makeParTimeReset'],
    [0x50344, 0xe5c03004, 'GameFrame_SetFirstDraw: [gf+4] := 1'], [0x51f1c, 0xe5c03004, '[gf+4] := 0'],
    [0x75858, 0xeb003897, 'Map_drawMap par walk (reverse arm)'], [0x758b0, 0xeb003881, 'Map_drawMap par walk'],
  ];
  for (const [va, w, why] of W) assert.equal(u32(va), w, `@0x${va.toString(16)} ${why}`);
});

/** The LCG of tests/rop3-particle-replay.mjs (the generator's UM_Rand model). */
function lcgEnv(seed, clock0) {
  const st = { rng: seed >>> 0, n: 0, clock: BigInt(clock0) };
  st.rand = (lo, hi) => { st.rng = (Math.imul(st.rng, 1664525) + 1013904223) >>> 0; st.n += 1; const v = st.rng >>> 16; const m = (hi - lo + 1) >>> 0; return (lo + (m === 0 ? v : v % m)) | 0; };
  st.now = () => st.clock;
  return st;
}
const MAXF = { 'po/SPR_PO_00': 0, 'po/SPR_PO_01': 0, 'po/SPR_PO_04': 49, 'po/SPR_PO_05': 33, 'po/SPR_PO_07': 0 };
function runPars(seed, clock0, pars, frames) {
  const env = lcgEnv(seed, clock0);
  const recs = []; const make = [];
  for (const [x, y, po, spr] of pars) {
    const nm = parObjNames(po, spr);
    const n0 = env.n;
    const r = P.parObjMake(env, Uint8Array.from(Buffer.from(PARTICLES.records[nm.config], 'hex')), x, y);
    r.def = nm.definition; r.show = 1; recs.push(r);
    make.push([env.n - n0, env.rng]);
  }
  const trace = [];
  for (const fr of frames) {
    env.clock += BigInt(fr.dt);
    for (const [i, ox, oy, effect] of fr.calls) {
      if ('show' in fr) recs[i].show = fr.show;
      const n0 = env.n; const d = []; let g = 0;
      if (recs[i].show) g = P.parObjDraw(env, recs[i], { ox, oy, effect, maxFrame: MAXF[recs[i].def] }, (q) => d.push([q.x, q.y, q.frame, q.alpha, q.effect]));
      trace.push([env.n - n0, g, recs[i].frame, d]);
    }
  }
  return { make, digest: crypto.createHash('sha256').update(JSON.stringify(trace)).digest('hex').slice(0, 16), end: env.rng, draws: trace.reduce((a, t) => a + t[3].length, 0), regens: trace.reduce((a, t) => a + t[1], 0), first: trace[0] };
}
const rep = (k, f) => Array.from({ length: k }, () => f);

test('[P3-C10] parObjMake / parObjDraw replay the original makeParObj + kind-5 arm (Unicorn traces)', () => {
  const a = runPars(12345, 1000, [[140, 140, 0, 0]], rep(60, { dt: 50, calls: [[0, -10, 5, -1]] }));
  assert.deepEqual(a.make, [[30, 3662258255]]);
  assert.deepEqual([a.digest, a.end, a.draws, a.regens], ['0cf1911f860712d4', 2588992529, 534, 0]);
  assert.deepEqual(a.first[3].slice(0, 3), [[226, 145, 0, 210, -1], [224, 165, 0, 210, -1], [221, 136, 0, 210, -1]]);
  const b = runPars(777, 0, [[100, 200, 4, 4]], rep(60, { dt: 50, calls: [[0, 0, 0, -1], [0, 0, 0, 17]] })); // drawMap then the effdraw (dt 0)
  assert.deepEqual(b.make, [[4, 1845045837]]);
  assert.deepEqual([b.digest, b.end, b.draws, b.regens], ['9e8aff17cef8e20e', 1649060598, 477, 0]);
  const c = runPars(99, 0, [[30, 40, 5, 5], [200, 90, 12, 1], [120, 300, 15, 7]], rep(100, { dt: 50, calls: [[0, 3, -4, -1], [1, 3, -4, -1], [2, 3, -4, -1]] }));
  assert.deepEqual(c.make, [[560, 2116549011], [320, 2411714259], [10, 2720595397]]);
  assert.deepEqual([c.digest, c.end, c.draws, c.regens], ['649eb65446e31875', 2628154609, 12796, 10]);
  const d = runPars(4242, 5000, [[49, 59, 9, 0]], [{ dt: 50, calls: [[0, 0, 0, -1]] }, { dt: 50, calls: [[0, 0, 0, -1]] }, { dt: 50, show: 0, calls: [[0, 0, 0, -1]] }]);
  assert.deepEqual(d.make, [[250, 4061067628]]);
  assert.deepEqual([d.digest, d.end, d.draws], ['0d74f44b5218db0a', 791472834, 109]);
  assert.deepEqual(parObjNames(9, 0), { config: 'po/PAR_PO_09', definition: 'po/SPR_PO_00', container: 'po/MGR_PO_00' });
});

test('[P3-C10] ParticleTimeReset zeroes the set clock (the next idle sees dt 0)', () => {
  const env = lcgEnv(1, 0);
  const r = P.parObjMake(env, Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_00'], 'hex')), 0, 0);
  env.clock = 500n; P.parObjDraw(env, r, {});
  assert.notEqual(Buffer.from(r.set.hdr.subarray(0x38, 0x40)).readBigInt64LE(), 0n);
  P.particleTimeReset(r.set);
  assert.equal(Buffer.from(r.set.hdr.subarray(0x38, 0x40)).readBigInt64LE(), 0n);
  P.particleTimeReset(null); // no set: no-op
});
