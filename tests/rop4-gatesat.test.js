// RoP4 gate-satisfiability audit: is the 36/40 purchased-endings headline
// gate-satisfiable, or only writer-present/blocker-empty?
//
// Owns: this file + tests/fixtures/rop4-gatesat/gatesat.json (product).
// Reads only: src/game/rop4/*, tests/fixtures/rop4-{scenario,graph,routeselect,
// reachreflow,endings,routes}/. No browser, no sweeps, no src/ writes,
// no image access.
//
// What this proves, live from scenario bytes + committed parsers:
//  1. PROPERTY: the 153/107/32 producer (reflow.mjs) asserts edge existence
//     (resolveEvtIdx status == 'chunk' + op80 targets) with guards ignored,
//     and the drain producer asserts blocker-set emptiness (chunk ops subset
//     of implementedOps) — NEITHER asserts conds pass. Cited below.
//  2. TERMINAL GATES: every one of the 36 derived routes' byte-derived gate
//     arm has a corpus-wide content source (E7-depth: zero-source kills only).
//     25 bare, 7 item-grant, 6 event-write, 4 select-answer-via-play.
//     Zero terminal kills.
//  3. APPROACH HOPS: 10 placement/entry hops are dead (6 zero-source content
//     gates incl. four pack-3-item-64-shaped item gates, 4 stolen F0 entries),
//     and removing them moves NO count: 153 scenes / 107 banks, all 36 hosts
//     still reached, dark triple still dark.
//  4. EXCLUSIONS: 22 needs evt-10 (zero script producers; only dead-end bank
//     378 verdicts) and 23/24/25 sit behind bank b376 (zero op80 sources).
//
// Deliberately NOT proven here (see the note): writer FIRING (fixpoint depth),
// first-true-wins stealing on dispatch arms, save-seeding of event switches.
// A zero-source kill is load-bearing regardless; a pass is E7-necessary, not
// sufficient. If this file ever goes red on the 36, the red is the finding.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const J = (p) => JSON.parse(read(p));

const scenario = loadRoP4Scenario(J('tests/fixtures/rop4-scenario/scenario.json'));
const graph = J('tests/fixtures/rop4-graph/graph.json');
const route = J('tests/fixtures/rop4-routeselect/route-table.json');
const dispFx = J('tests/fixtures/rop4-routeselect/dispatch-edges.json');
const reflow = J('tests/fixtures/rop4-reachreflow/reflow.json');
const drain = J('tests/fixtures/rop4-drain/drain.json');
const invariants = J('tests/fixtures/rop4-routes/invariants.json').endings;
const derived = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'derived.json'), 'utf8')).endings;
const product = J('tests/fixtures/rop4-gatesat/gatesat.json');

const W = FUNCTION_WIDTHS_ROP4;
const s16 = (lo, hi) => { let v = lo | (hi << 8); if (v > 32767) v -= 65536; return v; };
const s16trip = (o) => [s16(o[0], o[1]), s16(o[2], o[3]), s16(o[4], o[5])].filter((v) => v !== -1);

function funcOps(rec) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const o = b[i++]; const n = W[o];
      if (n === undefined) break;
      const p = [...b.subarray(i, i + n)]; i += n;
      out.push({ chunk: c.id, op: o, ops: p });
    }
  }
  return out;
}
const allRecs = [...scenario.byScene.values(), ...scenario.bySystem.values()];
const tagOf = (rec) => (scenario.bySystem.has(rec.id) ? 'b' : 's') + rec.id;

function grantsOf(item) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if ((s.op === 48 || s.op === 49) && s.ops[0] === item) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function writersOf(evt) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 112 && s16(s.ops[0], s.ops[1]) === evt) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function branchArms(rec, condId) {
  const chunk = rec.conditions.chunks.find((c) => c.id === condId);
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(chunk.hex, 'hex'), rec.functions.chunks.length, {});
  const arms = [];
  for (const n of nodes) if (n.kind === 'branch') for (const b of n.branches) arms.push(b);
  return arms;
}
const armPreds = (arm) => arm.filter((n) => n.kind === 'cond')
  .map((n) => ({ code: n.code, operands: [...n.operands] }));

// ---------- 1. property: what the producers assert ----------
test('rop4 gatesat: 153/107/32 asserts edge existence with guards ignored (cite reflow)', () => {
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153);
  assert.equal(reflow.closures.C_verdictUnion.banks, 107);
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32);
  assert.equal(reflow.closures.G_flagchain.scenes, 153, 'flag chaining adds edges, 0 counts');
  // The edge predicate, live: scene-86 evt-10 resolves to a chunk and its func
  // aims op80 at 156 — resolveEvtIdx status + op80 target, no guard evaluated.
  const s86 = scenario.byScene.get(86);
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  assert.deepEqual(condFuncRefs(s86, 10).map((r) => r.func), [3]);
  assert.deepEqual(findOp80Targets(
    s86.functions.chunks.find((c) => c.id === 3).hex).map((t) => t.target), [156]);
});

test('rop4 gatesat: drain asserts blocker-set emptiness, not cond passage (cite drain)', () => {
  assert.equal(drain.baseline, 4596);
  assert.equal(drain.reachable.chunks, 4596);
  for (const e of drain.perEnding) {
    assert.deepEqual(e.minBlockers, [], `scene ${e.scene}: minBlockers empty`);
  }
  // Ending-table drainSites, live: the s161/F1 chunk's op111[22] site sits at
  // byte 129 (raw 6f16) and every op in the chunk is implemented, so it
  // "drains" though no path fires it.
  const s161 = scenario.byScene.get(161);
  const f1 = s161.functions.chunks.find((c) => c.id === 1);
  assert.equal(f1.hex.slice(129 * 2, 129 * 2 + 4), '6f16');
  assert.deepEqual(
    [...new Set(funcOps({ id: 161, functions: { chunks: [f1] } }).map((s) => s.op))].filter(
      (o) => !drain.implementedOps.includes(o)),
    [], 's161/F1 carries no unimplemented op');
});

// ---------- 2. terminal gates: every one of the 36 has a corpus-wide source ----------
test('rop4 gatesat: terminal item gates are granted (E1/11/14/29)', () => {
  assert.deepEqual(grantsOf(24).sort(), ['s5/F10', 's5/F11', 's5/F12', 's5/F60']);
  assert.deepEqual(grantsOf(49).sort(), ['s122/F6', 's70/F32']);
  assert.deepEqual(grantsOf(68), ['s71/F27']);
  assert.deepEqual(grantsOf(97).sort(), ['s132/F10', 's132/F11']);
});

test('rop4 gatesat: terminal event gates are written, s16-LE ids (E9/11/14/16/26/29)', () => {
  assert.deepEqual(writersOf(526), ['s34/F4']);
  assert.deepEqual(writersOf(651), ['s70/F11']);
  assert.equal(writersOf(656).length, 4);
  assert.deepEqual(writersOf(687), ['s71/F17']);
  assert.deepEqual(writersOf(132), ['s56/F0']);
  for (const e of [789, 790, 791]) assert.ok(writersOf(e).length >= 3, `event ${e} written`);
  assert.equal(writersOf(987).length, 4);
});

test('rop4 gatesat: all 36 terminal gate arms are source-clean (zero kills)', () => {
  let checked = 0;
  for (let id = 0; id < 40; id += 1) {
    const res = derived[String(id)];
    if (!res || res.status !== 'DERIVED') continue;
    const rt = res.route;
    const match = invariants[String(id)].variants.find((v) => v.bank === rt.site.bank
      && v.asset === rt.site.asset && v.funcChunk === rt.site.funcChunk
      && v.condChunk === rt.gate.condChunk && v.refOffset === rt.gate.refOffset);
    assert.ok(match, `ending ${id}: no byte variant for the corpus gate`);
    for (const p of match.preds) {
      if (p.code === 6) assert.ok(grantsOf(p.operands[0]).length > 0, `E${id}: item ${p.operands[0]} ungranted`);
      if (p.code === 14) assert.ok(grantsOf(p.operands[0]).length > 0, `E${id}: item ${p.operands[0]} ungranted`);
      if (p.code === 3) {
        for (const e of s16trip(p.operands)) {
          assert.ok(writersOf(e).length > 0, `E${id}: event ${e} unwritten`);
        }
      }
      assert.notEqual(p.code, 15, `E${id}: hardFalse gate`);
    }
    checked += 1;
  }
  assert.equal(checked, 36, 'all 36 derived routes checked');
  assert.deepEqual(product.terminalGates.filter((t) => t.terminalKill).map((t) => t.ending), []);
});

// ---------- 3. approach hops: dead hops re-derived live, counts unmoved ----------
test('rop4 gatesat: four item gates are pack-3-item-64-shaped (174/175/176/177)', () => {
  for (const item of [174, 175, 176, 177]) assert.deepEqual(grantsOf(item), [], `item ${item} zero granters`);
  const s91 = scenario.byScene.get(91);
  const arms = branchArms(s91, 18);
  const need = new Map([[45, 176], [47, 175], [48, 177], [49, 174]]);
  for (const [func, item] of need) {
    const hit = arms.filter((a) => a.some((n) => n.kind === 'func' && n.id === func));
    assert.ok(hit.length > 0, `s91 C18: no arm to F${func}`);
    assert.ok(hit.every((a) => armPreds(a).some((p) => p.code === 14 && p.operands[0] === item)),
      `s91 C18 F${func} arms all need useItemEq(${item})`);
  }
});

test('rop4 gatesat: dead event gates re-derived live (94, 876) + zero-writer 733 noted', () => {
  assert.deepEqual(writersOf(94), [], 'event 94 (s16 94,0) zero writers');
  assert.deepEqual(writersOf(876), [], 'event 876 (s16 108,3) zero writers');
  assert.deepEqual(writersOf(733), [], 'event 733 (s16 221,2) zero writers');
  const s30 = scenario.byScene.get(30);
  const a8 = branchArms(s30, 8).filter((a) => a.some((n) => n.kind === 'func' && n.id === 6));
  assert.ok(a8.length > 0 && a8.every((a) => armPreds(a).some((p) => p.code === 3)),
    's30 C8 F6 arms are event-gated (94)');
  const s112 = scenario.byScene.get(112);
  const a12 = branchArms(s112, 12).filter((a) => a.some((n) => n.kind === 'func' && n.id === 15));
  assert.ok(a12.length > 0 && a12.every((a) => armPreds(a).some((p) => p.code === 3)),
    's112 C12 F15 arms are event-gated (876)');
});

test('rop4 gatesat: four F0 entries are stolen (s0/s1/s48 shape, committed)', () => {
  // s0 C0: arm2 F0 unreachable behind always-true buy arm0 in the purchased state.
  const s0 = scenario.byScene.get(0);
  const a0 = branchArms(s0, 0);
  assert.deepEqual(a0[0].map((n) => n.kind === 'cond' ? `c${n.code}[${[...n.operands]}]` : `F${n.id}`),
    ['c0[2]', 'F1']);
  assert.deepEqual(a0[2].map((n) => `F${n.id}`), ['F0']);
  // s1 C0: arm1 is a bare func ref (always enqueues, evt27 §5) so arm2 F0 never fires.
  const s1 = scenario.byScene.get(1);
  const a1 = branchArms(s1, 0);
  assert.equal(a1[1].length, 1, 's1 C0 arm1 is a bare func ref');
  assert.equal(a1[1][0].kind, 'func');
  assert.ok(a1[2].some((n) => n.kind === 'func' && n.id === 0), 's1 C0 arm2 is F0');
  // s48 C0: arm0 is the empty (delta-0) no-op (buygate §C) — always taken.
  const s48 = scenario.byScene.get(48);
  assert.equal(branchArms(s48, 0)[0].length, 0, 's48 C0 arm0 is the empty no-op');
  assert.deepEqual(product.deadHops.sort(), [
    'entry s0->163 C0F0', 'entry s1->163 C0F0', 'entry s48->163 C0F0', 'entry s48->287 C0F1',
    'place s112->113 C12F15', 'place s30->31 C8F6', 'place s91->211 C18F47',
    'place s91->288 C18F49', 'place s91->290 C18F48', 'place s91->291 C18F45',
  ].sort());
});

test('rop4 gatesat: minus the dead hops the closure is still 153/107 with all 36 hosts', () => {
  const dead = new Set(product.deadHops);
  const isSceneT = (t) => t >= 0 && t <= 171;
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (!isSceneT(e.target)) continue;
    if (dead.has(`place s${e.from}->${e.target} C${e.cond}F${e.func}`)) continue;
    adj.get(e.from).add(e.target);
  }
  for (const e of (graph.entry.edges || [])) {
    if (!isSceneT(e.target)) continue;
    if (dead.has(`entry s${e.from}->${e.target} C${e.cond}F${e.func}`)) continue;
    adj.get(e.from).add(e.target);
  }
  // Dispatch edges guards-ignored (probe arm-audit: 0 unusable dispatch hops).
  const routeById = new Map(route.rows.map((r) => [r.id, r]));
  const p34 = new Map();
  for (const p of dispFx.op34.pairs) {
    const k = (p.sys ? 'b' : 's') + p.scene;
    if (!p34.has(k)) p34.set(k, []);
    p34.get(k).push(p);
  }
  const op80Of = (rec, condId) => {
    let refs;
    try { refs = condFuncRefs(rec, condId); } catch { return []; }
    const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
    const out = [];
    for (const r of refs) {
      const f = fb.get(r.func);
      if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
    }
    return out;
  };
  const dSS = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    const evts = [];
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++]; const n = W[o];
        if (n === undefined) break;
        const p = [...b.subarray(i, i + n)]; i += n;
        if (o === 35) evts.push(p[0]);
        if (o === 41) { const row = routeById.get(p[0]); if (row) for (const d of row.dst) evts.push(d); }
        if (o === 38) evts.push(p[4], p[5]);
      }
    }
    for (const p of (p34.get(`s${rec.id}`) || [])) evts.push(p.t2, p.t3);
    for (const evt of evts) {
      let r;
      try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) if (isSceneT(t)) add(dSS, rec.id, t);
    }
  }
  const sToB = new Map(); const bToS = new Map(); const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const s of funcOps(rec)) {
      if (s.op !== 80) continue;
      const v = s16(s.ops[0], s.ops[1]);
      if (v >= 172 && v <= 310) st.add(v + 172);
    }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec).filter((s) => s.op === 80).map((s) => s16(s.ops[0], s.ops[1]));
    const ts = new Set(vs.filter((v) => v >= 0 && v <= 171));
    const tb = new Set(vs.filter((v) => v >= 172 && v <= 310).map((v) => v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const seenS = new Set([0]); const seenB = new Set(); const q = [['s', 0]];
  while (q.length > 0) {
    const [kind, id] = q.pop();
    if (kind === 's') {
      for (const t of (adj.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
      for (const b of (sToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      for (const t of (dSS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
    } else {
      for (const t of (bToS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
      for (const b of (bToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
    }
  }
  assert.equal(seenS.size, 153, 'dead hops cut zero scenes');
  assert.equal(seenB.size, 107, 'dead hops cut zero banks');
  for (let id = 0; id < 40; id += 1) {
    const res = derived[String(id)];
    if (!res || res.status !== 'DERIVED') continue;
    const sc = res.route.site.scene;
    if (sc != null) assert.ok(seenS.has(sc), `ending ${id}: host scene ${sc} cut`);
  }
  for (const dark of [88, 157, 161]) assert.ok(!seenS.has(dark), `scene ${dark} stays dark`);
});

// ---------- 4. exclusions for the right reasons ----------
test('rop4 gatesat: ending 22 needs evt-10, which has no live producer', () => {
  const parks = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) if (s.op === 35 && s.ops[0] === 10) parks.push(tagOf(rec));
  }
  assert.deepEqual(parks, [], 'no op35[10] corpus-wide');
  let n34 = 0;
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 34 && (s.ops[2] === 10 || s.ops[3] === 10)) n34 += 1;
    }
  }
  assert.equal(n34, 0, 'no op34 verdict covering 10');
  assert.deepEqual(route.rows.filter((r) => r.dst.includes(10)), [], 'no route dst 10');
  const qte = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 38 && (s.ops[4] === 10 || s.ops[5] === 10)) qte.push([tagOf(rec), s.chunk]);
    }
  }
  assert.deepEqual(qte, [['b378', 4], ['b378', 5]], 'only dead-end bank-378 verdicts cover 10');
});

test('rop4 gatesat: endings 23/24/25 sit behind bank b376, which has zero sources', () => {
  const sources = [];
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const t of findOp80Targets(c.hex)) {
        if (t.target === 204) sources.push(`${tagOf(rec)}/F${c.id}`);
      }
    }
  }
  assert.deepEqual(sources, [], 'bank 376 (v-target 204) has no op80 source');
  assert.deepEqual(product.exclusion.b376_v204_sources, []);
});
