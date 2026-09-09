/** RoP4 coverage census: what is actually left, ranked by blocking power.
 *
 * Owns: this file + tests/fixtures/rop4-coverage/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario, rop4-graph, rop4-entry-edges.
 * No browser. No src/ writes.
 *
 * Method: every function op (121) and cond code (19) carries its native case
 * address (frozen from the onFunction/onCondition jump tables), operand width,
 * total corpus sites, and reachable-path blocking (sites/chunks/banks inside
 * the closure.json 60-scene/95-bank candidate set, guards ignored). The
 * deliverable is the ranking of unimplemented ops by reachable chunks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4, CONDITION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

const byOp = new Map(FIX.ops.map((o) => [o.op, o]));

test('rop4 coverage: 121 ops / 19 conds, 106 implemented / 15 fail-closed', () => {
  assert.equal(FIX.ops.length, 121);
  assert.equal(FIX.conds.length, 19);
  const run = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op);
  assert.equal(run.length, 106);
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
  assert.deepEqual([...run].sort((a, b) => a - b), FIX.implementedOps);
  for (const o of FIX.ops) {
    assert.equal(o.impl, ROP4_FUNCTION_ROUTES[o.op].route === 'run', `op ${o.op} impl flag`);
    assert.equal(o.case, `0x${ROP4_FUNCTION_ROUTES[o.op].addr.toString(16)}`, `op ${o.op} case`);
    assert.equal(o.width, FUNCTION_WIDTHS_ROP4[o.op], `op ${o.op} width`);
  }
  assert.deepEqual(FIX.implementedConds, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 18]);
  for (const c of FIX.conds) assert.equal(c.width, CONDITION_WIDTHS_ROP4[c.code]);
});

test('rop4 coverage: live byte-scan reproduces every total site count', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const live = new Array(121).fill(0);
  const banks = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  for (const rec of banks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        assert.ok(op <= 120, `op byte ${op} in bank ${rec.id} F${c.id}`);
        live[op] += 1;
        i += W[op];
      }
    }
  }
  for (const o of FIX.ops) assert.equal(live[o.op], o.sites, `op ${o.op} total sites`);
  assert.equal(live.reduce((a, b) => a + b, 0), FIX.totals.funcSites);
});

test('rop4 coverage: census scope is the dispatch fixpoint (134 scenes / 95 banks)', () => {
  // The one-round entry-edges closure stands as the base: 60 scenes, 95
  // banks, 14 ending scenes hit (its own file, untouched here).
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  assert.equal(closure.endingTotal, 35);
  // The census reach columns + ranking are computed over the fixpoint with
  // dispatch edges folded in (reach2.json restated set: 134 scenes, same 95
  // banks, 29 ending scenes) — every per-op reach bank below is a member.
  const reach2 = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  assert.equal(reach2.restated.sceneCount, 134);
  assert.equal(reach2.restated.bankCount, 95);
  assert.equal(reach2.restated.endingsHitCount, 29);
  const reach = new Set([...reach2.restated.scenes, ...closure.banks]);
  const op50banks = new Set(byOp.get(50).reachBankList);
  for (const b of op50banks) assert.ok(reach.has(b), `op50 reach bank ${b} in fixpoint`);
  assert.equal(byOp.get(50).reachChunks, 685);
});

test('rop4 coverage: top-ten remaining ops by marginal drain (fixpoint chunks)', () => {
  // Ranking is marginal-drain order from the merged 106-op set (drain, not
  // appearances); reachChunks kept as columns. The landed head (81/45/103/
  // 6/50/… plus lastmile's 115/120/18/20/64, plus 88/92, plus greedy2's
  // 113/114/38/47/15/27/34, plus wall371922's 19/22/37, plus battle86's
  // 25/59/60, plus entryhalts' 49/94/102, plus switch116117's 116/117, plus
  // op44/op21, plus lastops' 46/40, plus blind82/costume24/frame23, plus
  // creditstaff's 43 and screen95's 95 here, plus tail65's 65, plus
  // tail131329's 13/29 here)
  // prices zero marginally now and is absent from the list.
  assert.deepEqual(FIX.ranking.slice(0, 10), [8, 30, 31, 32, 62, 70, 83, 84, 85, 86]);
  const expect = {
    19: [223, 169, 41], 22: [5, 3, 3], 37: [119, 111, 59],
    38: [125, 105, 105], 114: [267, 220, 187], 47: [246, 221, 195],
    113: [295, 271, 271], 15: [99, 89, 89], 27: [51, 49, 49],
    116: [75, 57, 39], 34: [31, 29, 29], 120: [300, 242, 106], 92: [42, 41, 38],
  };
  for (const [op, [sites, reachSites, reachChunks]] of Object.entries(expect)) {
    const o = byOp.get(Number(op));
    assert.equal(o.sites, sites, `op ${op} sites`);
    assert.equal(o.reachSites, reachSites, `op ${op} reachSites`);
    assert.equal(o.reachChunks, reachChunks, `op ${op} reachChunks`);
  }
  // Ranking is sorted descending by marginal drain (ties -> lower op).
  const drains = new Map(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8')).marginal.map((m) => [m.op, m.drain]));
  const ordered = FIX.ranking.map((op) => drains.get(op));
  assert.deepEqual([...ordered].sort((a, b) => b - a), ordered);
});

test('rop4 coverage: zero-site ops and conds (native-shape-only, no regression data)', () => {
  const zeroOps = FIX.ops.filter((o) => o.sites === 0).map((o) => o.op);
  assert.deepEqual(zeroOps, [8, 9, 11, 14, 30, 31, 32, 53, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  const zeroUnimpl = zeroOps.filter((op) => !byOp.get(op).impl);
  assert.deepEqual(zeroUnimpl, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  const zeroConds = FIX.conds.filter((c) => c.sites === 0).map((c) => c.code);
  assert.deepEqual(zeroConds, [1, 12, 13, 16, 17]);
});

test('rop4 coverage: conds 7/8 are implemented with corpus sites; 8 is the heavy one', () => {
  const c7 = FIX.conds[7];
  const c8 = FIX.conds[8];
  assert.equal(c7.impl, true);
  assert.equal(c8.impl, true);
  assert.equal(c7.sites, 19);
  assert.equal(c7.reachSites, 18);
  assert.equal(c8.sites, 141);
  assert.equal(c8.reachSites, 132);
});

test('rop4 coverage: guards on reachable placement/entry edges are all implemented conds', () => {
  // graph.json edges (placement + entry) from reachable scenes that are guarded.
  assert.deepEqual(
    Object.keys(FIX.guardsOnReachableEdges).map(Number).sort((a, b) => a - b),
    [0, 2, 3, 5, 6, 14],
  );
  for (const code of [0, 2, 3, 5, 6, 14]) {
    assert.ok(FIX.implementedConds.includes(code), `guard cond ${code} implemented`);
  }
  assert.equal(FIX.guardsOnReachableEdges[3].rows, 176);
  assert.equal(FIX.guardsOnReachableEdges[2].rows, 154);
});

test('rop4 coverage: headline fractions', () => {
  const implSites = FIX.ops.filter((o) => o.impl).reduce((a, o) => a + o.sites, 0);
  assert.equal(FIX.totals.funcSites, 53820);
  assert.ok(Math.abs(implSites / FIX.totals.funcSites - 0.9995) < 0.001);
  const implCond = FIX.conds.filter((c) => c.impl).reduce((a, c) => a + c.sites, 0);
  assert.equal(implCond, FIX.totals.condSites);
});
