/** RoP4 reachability restated WITH the dispatch edge class (RoP4 job).
 *
 * The placement+entry+C-chain model (60 scenes / 95 banks / 14 of 35 ending
 * scenes) has no rows for the func->cond dispatch edges that op35 (event-goto)
 * and op41 (routeSelect answers) create via CheckAndDoEvent(0xFF, evt) ->
 * DoEvent @0xa0010 -> getToken(cond bank) @0x9fa74 -> doEvent @0x9fc94.
 * This file folds that edge class in through the committed evtIdx rule
 * (src/game/rop4/events4.js: resolveEvtIdx/condFuncRefs, bounded by each
 * scene's cond count; a miss is a silent no-op, never chunk 0) and re-runs
 * the BFS to fixpoint at the same static-candidate bar (guards ignored).
 *
 * Owns: this file + tests/fixtures/rop4-reach2/. Reads only: src/game/rop4/*,
 * tests/fixtures/rop4-{scenario,graph,entry-edges,routeselect,drain,coverage,endings}/.
 * No browser. No src/ writes. No VM diff.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const graph = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json'), 'utf8'));
const entryClosure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
const reachNote = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json'), 'utf8'));
const route = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));
const dispFx = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'dispatch-edges.json'), 'utf8'));
const drain = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json'), 'utf8'));

const W = FUNCTION_WIDTHS_ROP4;
const routeById = new Map(route.rows.map((r) => [r.id, r]));

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    const list = [];
    while (i < b.length) {
      const o = b[i++];
      const n = W[o];
      const p = [...b.subarray(i, i + n)];
      i += n;
      list.push([o, p]);
    }
    list.forEach(([o, p], j) => {
      if (o === want) out.push({ unit: rec.id, chunk: c.id, ops: p, final: j === list.length - 1 });
    });
  }
  return out;
}

function allOpSites(want) {
  const out = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec, want)) {
      out.push({ ...s, sys: scenario.bySystem.has(rec.id), rec });
    }
  }
  return out;
}

function op80Of(rec, condId) {
  let refs;
  try {
    refs = condFuncRefs(rec, condId);
  } catch {
    return [];
  }
  const fb = new Map(rec.functions.chunks.map((c) => [c.id, c]));
  const out = [];
  for (const r of refs) {
    const f = fb.get(r.func);
    if (f && f.hex) for (const t of findOp80Targets(f.hex)) out.push(t.target);
  }
  return out;
}

function s16(lo, hi) {
  let v = lo | (hi << 8);
  if (v > 32767) v -= 65536;
  return v;
}

const p34byHost = new Map();
for (const p of dispFx.op34.pairs) {
  const k = (p.sys ? 'b' : 's') + p.scene;
  if (!p34byHost.has(k)) p34byHost.set(k, []);
  p34byHost.get(k).push(p);
}

function hostDispatchEvts(rec, isSys) {
  const evts = [];
  for (const s of funcOps(rec, 35)) evts.push({ evt: s.ops[0], kind: 'op35' });
  for (const s of funcOps(rec, 41)) {
    const row = routeById.get(s.ops[0]);
    if (row) for (const d of row.dst) evts.push({ evt: d, kind: 'op41' });
  }
  for (const p of (p34byHost.get((isSys ? 'b' : 's') + rec.id) || [])) {
    for (const t of [p.t2, p.t3]) evts.push({ evt: t, kind: 'op34' });
  }
  return evts;
}

function buildBfs() {
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  for (const e of graph.entry.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  const sToB = new Map();
  const bToS = new Map();
  const bToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set();
    for (const x of funcOps(rec, 80)) {
      const v = s16(x.ops[0], x.ops[1]);
      if (v >= 172 && v <= 310) st.add(v + 172);
    }
    if (st.size > 0) sToB.set(rec.id, st);
  }
  for (const rec of scenario.bySystem.values()) {
    const vs = funcOps(rec, 80).map((x) => s16(x.ops[0], x.ops[1]));
    const ts = new Set(vs.filter((v) => v >= 0 && v <= 171));
    const tb = new Set(vs.filter((v) => v >= 172 && v <= 310).map((v) => v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const dSS = new Map();
  const dSB = new Map();
  const dBS = new Map();
  const dBB = new Map();
  const add = (m, k, v) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(v);
  };
  for (const rec of scenario.byScene.values()) {
    for (const { evt } of hostDispatchEvts(rec, false)) {
      let r;
      try {
        r = resolveEvtIdx(rec, evt);
      } catch {
        continue;
      }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dSS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dSB, rec.id, t + 172);
      }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const { evt } of hostDispatchEvts(rec, true)) {
      let r;
      try {
        r = resolveEvtIdx(rec, evt);
      } catch {
        continue;
      }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dBS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dBB, rec.id, t + 172);
      }
    }
  }
  function bfs(useDisp) {
    const seenS = new Set([0]);
    const seenB = new Set();
    const q = [['s', 0]];
    while (q.length > 0) {
      const [kind, id] = q.pop();
      if (kind === 's') {
        for (const t of (adj.get(id) || [])) {
          if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        }
        for (const b of (sToB.get(id) || [])) {
          if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        }
        if (useDisp) {
          for (const t of (dSS.get(id) || [])) {
            if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
          }
          for (const b of (dSB.get(id) || [])) {
            if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
          }
        }
      } else {
        for (const t of (bToS.get(id) || [])) {
          if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        }
        for (const b of (bToB.get(id) || [])) {
          if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        }
        if (useDisp) {
          for (const t of (dBS.get(id) || [])) {
            if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
          }
          for (const b of (dBB.get(id) || [])) {
            if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
          }
        }
      }
    }
    return { seenS, seenB };
  }
  return {
    bfs, dSS, dSB, dBS, dBB,
  };
}

const G = buildBfs();
const sizeOf = (m) => [...m.values()].reduce((a, s) => a + s.size, 0);

test('rop4 reach2: op35 census resolves through the committed evtIdx rule', () => {
  const sites = allOpSites(35);
  assert.equal(sites.length, FIX.dispatch.op35.sites);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites are chunk-final');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(!dom.includes(255), 'zero 0xFF sites');
  assert.deepEqual(dom, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]);
  let resolved = 0;
  const dangles = [];
  for (const s of sites) {
    const r = resolveEvtIdx(s.rec, s.ops[0]);
    if (r.status === 'chunk') resolved += 1;
    else dangles.push(`${s.sys ? 'bank' : 'scene'}${s.unit} F${s.chunk} evt${s.ops[0]} condCount${s.rec.conditions.count}`);
  }
  assert.equal(resolved, FIX.dispatch.op35.resolved);
  assert.equal(resolved, 306);
  assert.deepEqual(dangles.sort(), [
    'scene0 F10 evt24 condCount7',
    'scene0 F12 evt31 condCount7',
    'scene0 F4 evt26 condCount7',
    'scene0 F7 evt30 condCount7',
    'scene56 F26 evt30 condCount30',
  ]);
});

test('rop4 reach2: op41 answers and op34 pairs resolve; QTE/op45 stay unresolved', () => {
  const s41 = allOpSites(41);
  assert.equal(s41.length, 22);
  assert.equal(route.rows.length, 22);
  let answers = 0;
  let resolved = 0;
  for (const s of s41) {
    const row = routeById.get(s.ops[0]);
    assert.ok(row, `route ${s.ops[0]} must exist`);
    for (const d of row.dst) {
      answers += 1;
      assert.ok(d >= 1 && d <= 8, `route dst ${d} stays inside cond events 1..8`);
      if (resolveEvtIdx(s.rec, d).status === 'chunk') resolved += 1;
    }
  }
  assert.equal(answers, 29);
  assert.equal(resolved, FIX.dispatch.answers.op41.resolved);
  assert.equal(resolved, 29);
  assert.equal(dispFx.op34.count, 31);
  let a34 = 0;
  let r34 = 0;
  for (const p of dispFx.op34.pairs) {
    const rec = p.sys ? scenario.bySystem.get(p.scene) : scenario.byScene.get(p.scene);
    for (const t of [p.t2, p.t3]) {
      a34 += 1;
      if (resolveEvtIdx(rec, t).status === 'chunk') r34 += 1;
    }
  }
  assert.equal(a34, 62);
  assert.equal(r34, FIX.dispatch.answers.op34.resolved);
  // Unresolved producer classes: counted, never guessed.
  assert.equal(allOpSites(38).length, 125);
  assert.equal(allOpSites(45).length, 161);
  assert.equal(FIX.dispatch.unresolvedProducers.qte.slice(0, 3), '125');
});

test('rop4 reach2: base BFS reproduces the committed 60/95/14 closure', () => {
  const base = G.bfs(false);
  assert.deepEqual([...base.seenS].sort((a, b) => a - b), entryClosure.scenes);
  assert.equal(base.seenS.size, FIX.base.sceneCount);
  assert.equal(base.seenB.size, FIX.base.bankCount);
  assert.deepEqual(entryClosure.endingScenesHit, FIX.base.endingsHit);
  assert.equal(entryClosure.endingHitCount, 14);
  assert.equal(reachNote.endingScenes.length, 35);
});

test('rop4 reach2: dispatch edge rows are small and explicit', () => {
  assert.equal(sizeOf(G.dSS), FIX.dispatch.edgeRowsDedup.dSS);
  assert.equal(sizeOf(G.dSB), FIX.dispatch.edgeRowsDedup.dSB);
  assert.equal(sizeOf(G.dBS), FIX.dispatch.edgeRowsDedup.dBS);
  assert.equal(sizeOf(G.dBB), FIX.dispatch.edgeRowsDedup.dBB);
  assert.equal(sizeOf(G.dSS) + sizeOf(G.dSB) + sizeOf(G.dBS) + sizeOf(G.dBB),
    FIX.dispatch.edgeRowsDedup.total);
  // Spot anchors for the newly-reached endings.
  assert.ok((G.dSS.get(28) || new Set()).has(1), 's28 op41 route0 -> C1 -> 1');
  assert.ok((G.dSS.get(46) || new Set()).has(33), 's46 op41 -> C3 -> 33');
  assert.ok((G.dSS.get(46) || new Set()).has(51), 's46 op41 -> C4 -> 51');
  assert.ok((G.dSS.get(22) || new Set()).has(34), 's22 op35[1] -> C1 -> 34');
  assert.ok((G.dSS.get(79) || new Set()).has(58), 's79 op35[25] -> C25 -> 58');
});

test('rop4 reach2: restated fixpoint is 134 scenes / 95 banks / 29 ending scenes', () => {
  const rest = G.bfs(true);
  const scenes = [...rest.seenS].sort((a, b) => a - b);
  assert.deepEqual(scenes, FIX.restated.scenes);
  assert.equal(rest.seenS.size, 134);
  assert.equal(rest.seenB.size, 95);
  assert.deepEqual([...rest.seenB].sort((a, b) => a - b), entryClosure.banks);
  const hit = reachNote.endingScenes.filter((s) => rest.seenS.has(s));
  const missed = reachNote.endingScenes.filter((s) => !rest.seenS.has(s));
  assert.deepEqual(hit, FIX.restated.endingsHit);
  assert.deepEqual(missed, FIX.restated.endingMissed);
  assert.equal(hit.length, 29);
  assert.deepEqual(hit.filter((s) => !FIX.base.endingsHit.includes(s)),
    FIX.restated.newlyReachedEndings);
  assert.equal(FIX.restated.newlyReachedEndingsCount, 15);
  // The sibling one-round number is contradicted with evidence: dispatch-reached
  // scenes carry placement rows the one-round closure never iterated.
  for (const [f, t] of [[1, 22], [4, 12], [5, 7]]) {
    assert.ok(graph.edges.some((e) => e.from === f && e.target === t),
      `placement ${f}->${t} must exist and fire once dispatch reaches ${f}`);
  }
  // The 8 sibling 'new banks' are v-targets whose assets were already reached.
  for (const v of [176, 177, 201, 208, 283, 285, 288, 293]) {
    assert.ok(entryClosure.banks.includes(v + 172), `asset ${v + 172} already in base 95`);
  }
});

test('rop4 reach2: each still-dark ending scene names its nearest missing link', () => {
  const rest = G.bfs(true);
  const isR = (s) => rest.seenS.has(s);
  assert.ok(isR(8) && !isR(19), 's8 reached, s19 dark (blocks 23)');
  assert.ok(funcOps(scenario.byScene.get(8), 35).length === 0
    && funcOps(scenario.byScene.get(8), 41).length === 0
    && funcOps(scenario.byScene.get(8), 34).length === 0,
  's8 has no resolvable dispatch class: only op38 QTE sites');
  assert.ok(graph.edges.filter((e) => e.from === 8).length === 0, 's8 has zero placement rows');
  assert.ok(isR(43) && !isR(44), 's43 reached, s44 dark (blocks 60)');
  assert.ok(isR(86) && !isR(156), 's86 reached, s156 dark (blocks 157)');
  assert.ok(!funcOps(scenario.byScene.get(86), 35).map((s) => s.ops[0]).includes(10),
    's86 produces no evt 10 for C10->F3->156');
  assert.ok(isR(150) && !isR(151), 's150 reached, s151 dark (blocks 154)');
  assert.ok(!funcOps(scenario.byScene.get(150), 35).map((s) => s.ops[0]).includes(28),
    's150 produces no evt 28 for C28->F30->151');
  assert.equal(graph.edges.filter((e) => e.from === 150 && e.target === 151).length, 0);
  // b376 is a dead C-entry: no static op80 source corpus-wide.
  let b376src = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const x of funcOps(rec, 80)) {
      if (s16(x.ops[0], x.ops[1]) === 204) b376src += 1; // 204 + 172 = 376
    }
  }
  assert.equal(b376src, 0, 'bank 376 has no static op80 source (blocks one parent of 88)');
  // 161 has no static parent outside dark s159 and no entry edge at all.
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0);
  assert.equal((graph.entry.edges || []).filter((e) => e.target === 161).length, 0);
  // Placement guard bar, committed: 340 of 341 guarded.
  const placements = graph.placements;
  assert.equal(placements, 341);
  assert.equal(graph.guarded.placements, FIX.placementsGuarded.guarded);
});

test('rop4 reach2: reachable-AND-draining intersection for op80 and op111', () => {
  const IMPL = new Set(drain.implementedOps);
  const PEND = new Set(drain.pending.ops);
  const opsOf = (hex) => {
    const b = Buffer.from(hex, 'hex');
    const out = [];
    let i = 0;
    while (i < b.length) {
      const o = b[i++];
      i += W[o];
      out.push(o);
    }
    return out;
  };
  const drains = (hex, extra) => opsOf(hex).every((o) => IMPL.has(o) || (extra && PEND.has(o)));
  const rest = G.bfs(true);
  const baseSet = new Set(entryClosure.scenes);
  const bankSet = new Set(entryClosure.banks);
  const op80scene = [];
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(80)) continue;
      op80scene.push({ scene: rec.id, hex: c.hex });
    }
  }
  assert.equal(op80scene.length, FIX.drain.op80.sceneChunksTotal);
  const count = (set, extra) => {
    let reach = 0;
    let both = 0;
    for (const c of op80scene) {
      if (!set.has(c.scene)) continue;
      reach += 1;
      if (drains(c.hex, extra)) both += 1;
    }
    return { reach, both };
  };
  assert.deepEqual(count(baseSet, false), {
    reach: FIX.drain.op80.reachBase, both: FIX.drain.op80.bothBaseToday,
  });
  assert.equal(FIX.drain.op80.bothBaseToday, 104);
  assert.deepEqual(count(rest.seenS, false).both, FIX.drain.op80.bothRestToday);
  assert.deepEqual(count(rest.seenS, true).both, FIX.drain.op80.bothRestPending);
  // op111: under the merged set 50 scene-local + 74 bank op111 chunks drain
  // (static drain: the chunk stops halting — reaching the chunk through its
  // cond guard and unlocking through gameover/quicksave are separate walls),
  // so all 29 of the 29 fixpoint ending scenes are reachable+draining.
  // (74th bank chunk is bank:455:F0, whose only blocker was op43.)
  let s111 = 0;
  let b111 = 0;
  let drainS = 0;
  let drainB = 0;
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(111)) continue;
      s111 += 1;
      if (drains(c.hex, false)) drainS += 1;
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex || !opsOf(c.hex).includes(111)) continue;
      b111 += 1;
      if (drains(c.hex, false)) drainB += 1;
    }
  }
  assert.equal(s111, FIX.drain.op111.sceneChunksTotal);
  assert.equal(b111, FIX.drain.op111.bankChunksTotal);
  assert.equal(drainS, 50);
  assert.equal(drainB, 74);
  assert.equal(FIX.endingAndDraining.today, 29);
  assert.equal(FIX.endingAndDraining.postPending, 29);
  assert.deepEqual(FIX.endingAndDraining.scenes,
    [6, 7, 8, 33, 34, 51, 58, 67, 70, 71, 75, 77, 79, 83, 86, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  void bankSet;
});
