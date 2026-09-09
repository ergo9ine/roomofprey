/** RoP4 marginal-drain ranking + greedy cover (RoP4 job).
 *
 * Owns: this file + tests/fixtures/rop4-drain/. Reads (never writes):
 * src/game/rop4/{opcode,vm-rop4}.js, tests/fixtures/rop4-{scenario,
 * entry-edges,coverage,endings,tier2}/. No browser. No src/ writes.
 *
 * Level: DRAIN — a chunk drains iff its blocker set (unimplemented function
 * ops it contains) is empty. Drain says a chunk stops halting, NOT that a
 * run reaches it or that its conds pass (see ROADMAP.md for the limits).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DRAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const impl = new Set(COV.implementedOps);
const unimpl = COV.ops.filter((o) => !o.impl).map((o) => o.op);

function decodeOps(hex) {
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    ops.push(op);
    i += W[op];
  }
  return ops;
}

// Live chunk map over the dispatch fixpoint (reach2 134 scenes + 95 banks):
// key -> { ops, bl }
function buildChunks() {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const chunks = new Map();
  for (const rec of scenario.scenes) {
    if (!reachS.has(rec.id)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decodeOps(c.hex);
      chunks.set(`scene:${rec.id}:F${c.id}`, {
        ops, bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
      });
    }
  }
  for (const rec of scenario.systemBanks) {
    if (!reachB.has(rec.assetId)) continue;
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decodeOps(c.hex);
      chunks.set(`bank:${rec.assetId}:F${c.id}`, {
        ops, bl: [...new Set(ops.filter((o) => !impl.has(o)))].sort((a, b) => a - b),
      });
    }
  }
  return chunks;
}

const drainsUnder = (chunks, have) => {
  let n = 0;
  for (const v of chunks.values()) if (v.bl.every((o) => have.has(o))) n += 1;
  return n;
};

const marginalFrom = (chunks, have) => unimpl
  .filter((o) => !have.has(o))
  .map((o) => {
    let n = 0;
    for (const v of chunks.values()) {
      if (v.bl.every((x) => have.has(x))) continue;
      if (v.bl.every((x) => have.has(x) || x === o)) n += 1;
    }
    return [o, n];
  })
  .sort((a, b) => b[1] - a[1] || a[0] - b[0]);

test('rop4 drain: live VM set matches census; reachable chunks 4596, baseline 4596', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  assert.deepEqual([...run].sort((a, b) => a - b), DRAIN.implementedOps);
  assert.equal(DRAIN.implementedOps.length, 106);
  assert.equal(DRAIN.unimplementedOps.length, 15);
  const chunks = buildChunks();
  assert.equal(chunks.size, 4596);
  assert.equal(DRAIN.reachable.chunks, 4596);
  assert.equal(drainsUnder(chunks, impl), 4596);
  assert.equal(DRAIN.baseline, 4596);
  // Tier-2 cross-check is absorbed: +68/+103/+36 are all in the merged set,
  // so the tier-2 drain equals the baseline (the measurement that started
  // the tier2 job, now priced in).
  assert.equal(drainsUnder(chunks, new Set([...impl, 68, 103, 36])), 4596);
  assert.equal(DRAIN.tier2check, 4596);
});

test('rop4 drain: marginal ranking head reproduces live (drain, not appearances)', () => {
  const chunks = buildChunks();
  const live = new Map(marginalFrom(chunks, impl));
  const fix = new Map(DRAIN.marginal.map((m) => [m.op, m.drain]));
  for (const o of unimpl) assert.equal(fix.get(o), live.get(o), `op ${o} marginal`);
  // Full drain: every remaining marginal is 0 (tail131329 landed 13 and 29,
  // the last nonzero pair). The head is op order among zeros.
  assert.equal(DRAIN.marginal[0].op, 8);
  assert.equal(DRAIN.marginal[0].drain, 0);
  const head = Object.fromEntries(DRAIN.marginal.slice(0, 10).map((m) => [m.op, m.drain]));
  assert.deepEqual(head, { 8: 0, 30: 0, 31: 0, 32: 0, 62: 0, 70: 0, 83: 0, 84: 0, 85: 0, 86: 0 });
  // The landed ops price nothing marginally now: they are absent from the
  // marginal lists, which cover only the 15 still-unimplemented ops.
  for (const o of [6, 13, 15, 18, 19, 20, 21, 22, 23, 24, 25, 27, 29, 34, 36, 37, 38, 40, 41, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 59, 60, 64, 65, 68, 81, 82, 88, 92, 93, 94, 95, 102, 103, 113, 114, 115, 116, 117, 118, 119, 120]) {
    assert.equal(fix.get(o), undefined, `landed op ${o} is absent from the marginal list`);
  }
});

test('rop4 drain: 15 zero-drain ops named (implementing any one drains nothing)', () => {
  const chunks = buildChunks();
  const liveZeros = marginalFrom(chunks, impl).filter(([, n]) => n === 0).map(([o]) => o);
  assert.deepEqual(DRAIN.zeroDrain, liveZeros);
  assert.deepEqual(DRAIN.zeroDrain, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  // Zero-marginal does NOT mean worthless: 18/20 always co-occurred and
  // landed as a pair (the old greedy curve's pair step, now priced in with
  // the lastmile landing); the landed zero-marginal ops (36/41/48/52/54
  // pre-landing, 88 now — its one scene-77 ending chunk) unlocked in
  // combination and are now priced in. Greedy2 moved 23/29/65 OUT of the
  // zero list (each closes one tail chunk at the curve's end). Wall371922
  // moved 40/60 out (their only blocked chunks rode with 19/37).
});

test('rop4 drain: greedy cover from baseline (empty order, full drain)', () => {
  assert.deepEqual(DRAIN.greedyBase.order, []);
  const c = DRAIN.greedyBase.curve;
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].n, c[0].total, c[0].gain, c[0].op], [0, 4596, 0, null]);
  // No pair step remains: ops 18+20 (the old co-occurring pair, +66) landed
  // with lastmile, and tail131329's 13+29 (the final singles) drain the last
  // two chunks — pure singles ran the whole curve to full drain, and the
  // curve is now the single baseline point.
  const pairs = c.filter((s) => Array.isArray(s.op));
  assert.equal(pairs.length, 0);
  assert.equal(c[c.length - 1].total, 4596);
});

test('rop4 drain: queued diffs absorbed (pending drain equals baseline), greedy head shifts', () => {
  assert.deepEqual(DRAIN.pending.ops, [6, 36, 41, 50, 51, 52, 54, 68, 81, 103]);
  const chunks = buildChunks();
  const haveP = new Set([...impl, ...DRAIN.pending.ops]);
  assert.equal(drainsUnder(chunks, haveP), 4596);
  assert.equal(DRAIN.pending.drain, 4596);
  assert.equal(DRAIN.pending.gainOverBaseline, 0);
  assert.deepEqual(DRAIN.pending.greedy.order, []);
  const c = DRAIN.pending.greedy.curve;
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].n, c[0].total, c[0].gain, c[0].op], [0, 4596, 0, null]);
  assert.equal(c[c.length - 1].total, 4596);
  // The queued ten all landed, so the pending marginal prices the merged
  // state: every remaining marginal is 0, and landed ops are
  // absent from the list.
  const mp = new Map(DRAIN.pending.marginalFromPending.map((m) => [m.op, m.drain]));
  assert.equal(mp.get(13), undefined, 'landed op13 absent from the pending marginal');
  assert.equal(mp.get(29), undefined, 'landed op29 absent from the pending marginal');
  for (const o of DRAIN.pending.ops) assert.equal(mp.get(o), undefined, `landed op ${o} absent`);
});

test('rop4 drain: op80 already drains today (empty set); first blocked tier is {44}', () => {
  const chunks = buildChunks();
  assert.ok(chunks.get('scene:0:F0').ops.includes(80));
  assert.deepEqual(chunks.get('scene:0:F0').bl, []);
  assert.equal(DRAIN.op80.sceneChunks, 254);
  assert.equal(DRAIN.op80.alreadyDraining, 254);
  assert.ok(DRAIN.op80.alreadyExamples.includes('scene:0:F0'));
  assert.deepEqual(DRAIN.op80.minBlocked, []);
});

test('rop4 drain: op111 needs nothing scene-side now (end19/end9 chunks drain)', () => {
  const chunks = buildChunks();
  assert.deepEqual(chunks.get('bank:358:F3').bl, []);
  assert.ok(chunks.get('bank:358:F3').ops.includes(111));
  assert.equal(DRAIN.op111.bankChunks, 65);
  assert.equal(DRAIN.op111.sceneChunks, 39);
  assert.deepEqual(DRAIN.op111.minOverall[0], { chunk: 'bank:350:F25', blockers: [], endings: [32] });
  assert.deepEqual(DRAIN.op111.minSceneLocal, { chunk: 'scene:103:F2', blockers: [], endings: [7] });
});

test('rop4 drain: per-ending table covers all 29 fixpoint ending scenes', () => {
  assert.deepEqual(DRAIN.perEnding.map((e) => e.scene), [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  for (const e of DRAIN.perEnding) {
    assert.ok(e.sceneChunks.length > 0, `scene ${e.scene}: no scene-local op111 chunk`);
    assert.ok(e.endingIds.length > 0, `scene ${e.scene}: no endings.json claim`);
    assert.equal(e.minBlockers.length, Math.min(...e.sceneChunks.map((s) => s.blockers.length)));
  }
  // All 29 ending scenes drain scene-locally now: scenes 6/67/70/71/79
  // joined on op92 (their F-blockers were exactly [92]) and scene 77 on
  // op88 (its [18,20,88] collapsed to [88] with lastmile, now cleared).
  // Nothing stands at 1 op; nothing is at 2.
  const draining = DRAIN.perEnding.filter((e) => e.minBlockers.length === 0).map((e) => e.scene);
  assert.deepEqual(draining, [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  const atOne = DRAIN.perEnding.filter((e) => e.minBlockers.length === 1).map((e) => e.scene);
  assert.deepEqual(atOne, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 77).minBlockers, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 6).minBlockers, []);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 104).minBlockers, []);
  // The queued ten all landed, so the pending remainder equals the minimum
  // everywhere (the pending set adds nothing post-landing).
  for (const e of DRAIN.perEnding) assert.deepEqual(e.pendingRemaining, e.minBlockers);
  assert.deepEqual(DRAIN.perEnding.find((e) => e.scene === 112).pendingRemaining, []);
});

test('rop4 drain: census appearance numbers reproduce exactly; prose tail list is the error', () => {
  const chunks = buildChunks();
  const live = new Map();
  for (const [, v] of chunks) for (const o of new Set(v.ops)) live.set(o, (live.get(o) || 0) + 1);
  for (const o of COV.ops) assert.equal(live.get(o.op) || 0, o.reachChunks, `op ${o.op} reachChunks`);
  assert.deepEqual(DRAIN.censusCheck.appearanceMismatches, []);
  // The 12 ops COVERAGE.md section 2 calls zero-reach are nonzero in coverage.json itself.
  const byOp = new Map(COV.ops.map((o) => [o.op, o.reachChunks]));
  assert.deepEqual(Object.fromEntries([21, 22, 24, 29, 40, 43, 52, 82, 88, 94, 102, 115].map((o) => [o, byOp.get(o)])),
    { 21: 4, 22: 3, 24: 2, 29: 1, 40: 3, 43: 2, 52: 3, 82: 2, 88: 6, 94: 6, 102: 14, 115: 8 });
});
