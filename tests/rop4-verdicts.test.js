// RoP4 QTE verdict cell end to end + the three dark-ending gap answers.
//
// Owns: this file + tests/fixtures/rop4-verdicts/**.
// READS (never writes): src/game/rop4/*, .analysis/rop4/** (evidence disasm),
//   tests/fixtures/rop4-{scenario,graph,entry-edges,routeselect,reach2,drain}/.
// Sibling boundary: tests/rop4-minigames.test.js owns the launch census and the
// verdict-contract regexes; this file owns the verdict-TO-EVENT mapping (which
// dispatched event each verdict produces, whether it covers the gap conds,
// and what the fixpoint does with the verdict edge class folded in).
// No browser, no src/ writes, no VM diff (verdict model is the NEW module
// tests/fixtures/rop4-verdicts/verdict-map.mjs). No image access.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import {
  VERDICT_ADDRS,
  qteVerdictEvent,
  qteTransition,
  GAP_VERDICTS,
} from './fixtures/rop4-verdicts/verdict-map.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures', 'rop4-verdicts');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');

const readText = (p) => fs.readFileSync(p, 'utf8');
const census = JSON.parse(readText(path.join(FIX, 'op38-census.json')));
const gaps = JSON.parse(readText(path.join(FIX, 'gap-verdicts.json')));
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const graph = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
const reachNote = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json')));
const reach2 = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const route = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json')));
const dispFx = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'dispatch-edges.json')));
const drain = JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json')));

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
      if (want === undefined || o === want) out.push({ unit: rec.id, chunk: c.id, ops: p, op: o, final: j === list.length - 1 });
    });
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

// ---------------------------------------------------------------------------
// 1. The verdict cell, one address per step (evidence regexes, verdict half).
// ---------------------------------------------------------------------------
test('rop4 verdicts: latch cells da->+0x5b, db->+0x5c (init @0xc55cc)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /ldrsb\s+r0, \[sp, #0x14\]/, 'stack arg da loaded @init');
  assert.match(init, /ldrsb\s+r1, \[sp, #0x18\]/, 'stack arg db loaded @init');
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b] @0xc5690');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c] @0xc5694');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared at init @0xc56a8');
  assert.equal(VERDICT_ADDRS.storeWinCell, 0xc5690);
  assert.equal(VERDICT_ADDRS.storeLoseCell, 0xc5694);
});

test('rop4 verdicts: WIN selects +0x5b, LOSE selects +0x5c (getProcEvtNum @0xc49d0)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrb\s+r3, \[r0, #0x6e\]/, 'verdict flag read @0xc49d0');
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, '[+0x6e]!=0 (win) -> [+0x5b] (da) @0xc49d8');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, '[+0x6e]==0 (lose) -> [+0x5c] (db) @0xc49dc');
  // The recon labels are swapped vs this polarity (recorded, not re-litigated
  // beyond the two instructions above): launch-sites.json tags da as evtFail.
});

test('rop4 verdicts: one-shot drain — FreeQTE clears before dispatch @0x8ad98', () => {
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'Process polls QTE::proc @0x8ad54');
  assert.match(proc, /bl\s+#0xc49d0/, 'Process samples getProcEvtNum @0x8ad60 (while latched)');
  assert.match(proc, /cmp\s+r8, #0xff/, 'low byte 0xff = still running @0x8ad64');
  assert.match(proc, /bl\s+#0x91cd8/, 'TimerPause @0x8ad74');
  assert.match(proc, /bl\s+#0x8482c/, 'FreeQTE @0x8ad80 destroys the latch');
  assert.match(proc, /mvn\s+r1, #0/, 'trigger -1 (0xFF)');
  assert.match(proc, /bl\s+#0x88eb8/, 'CheckAndDoEvent @0x8ad98');
  const launch = readText(path.join(EV, 'disasm-launch-result.txt'));
  const free = launch.slice(launch.indexOf('FreeQTE'));
  assert.match(free, /strb\s+r3, \[r4, #0xba\]/, '[ev+#0xba] := 0 @FreeQTE');
  assert.match(free, /str\s+r3, \[r4, #0xbc\]/, '[ev+#0xbc] := 0 @FreeQTE');
  // Order: FreeQTE textually precedes the @0x8ad98 dispatch; sampling after
  // the drain sees active=0/obj=0 — the RoP3 op96 trap recurring.
  assert.ok(
    proc.indexOf('bl     #0x8482c') < proc.indexOf('bl     #0x88eb8'),
    'FreeQTE runs before the verdict dispatch',
  );
});

// ---------------------------------------------------------------------------
// 2. Pure verdict model (NEW module): polarity + one-shot transition.
// ---------------------------------------------------------------------------
test('rop4 verdicts: qteVerdictEvent sends win->da(ops[4]), lose->db(ops[5])', () => {
  assert.equal(qteVerdictEvent([60, 50, 4, 1, 8, 2], true), 8);
  assert.equal(qteVerdictEvent([60, 50, 4, 1, 8, 2], false), 2);
  assert.equal(qteVerdictEvent([60, 50, 3, 1, 21, 22], true), 21);
  assert.equal(qteVerdictEvent([30, 40, 7, 1, 28, 29], false), 29);
  assert.throws(() => qteVerdictEvent([1, 2, 3], true), RangeError);
});

test('rop4 verdicts: one-shot transition armed -> dispatched AND cleared', () => {
  const t = qteTransition();
  assert.deepEqual(t.arm(), { active: true, obj: true, verdict: null, dispatched: null });
  const done = t.finish([60, 50, 4, 1, 8, 2], true);
  assert.equal(done.dispatched, 8, 'win dispatches da');
  assert.equal(done.active, false, 'active flag drained (FreeQTE @0x8482c)');
  assert.equal(done.obj, false, '[ev+#0xbc] destroyed before @0x8ad98');
  assert.deepEqual(t.read(), done, 'post-drain sample looks like no QTE ever ran');
  const t2 = qteTransition();
  assert.throws(() => t2.finish([60, 50, 4, 1, 8, 2], true), 'finish without arm');
});

// ---------------------------------------------------------------------------
// 3. op38 operand domain across all 125 sites (consumer fingerprints da/db).
// ---------------------------------------------------------------------------
test('rop4 verdicts: op38 census is 125 sites with a disjoint position/event split', () => {
  const sites = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const s of funcOps(rec, 38)) sites.push({ sys, unit: rec.id, chunk: s.chunk, ops: s.ops });
  }
  assert.equal(sites.length, 125);
  assert.equal(sites.filter((s) => !s.sys).length, census.sceneSites);
  assert.equal(sites.filter((s) => s.sys).length, census.bankSites);
  const dom = [0, 1, 2, 3, 4, 5].map((k) => [...new Set(sites.map((s) => s.ops[k]))].sort((a, b) => a - b));
  assert.deepEqual(dom, census.domains);
  // kind is the 0..7 QTE mechanic; aux is 0..5; da/db are small cond-evtIdx
  // ids (0..33), fingerprinted by the CheckAndDoEvent->DoEvent->getToken
  // consumer (@0x88eb8/@0xa0010/@0x9fa74), not by range. Position operands
  // live in disjoint tens (xPct 20..80, yPct 30..70): {21,22} and {28,29}
  // adjacency is ladder design (win advances one rung), not a type code.
  assert.deepEqual(dom[2], [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.ok(Math.max(...dom[4]) <= 33 && Math.min(...dom[4]) >= 1, 'da in cond-evtIdx range');
  assert.ok(Math.max(...dom[5]) <= 33 && Math.min(...dom[5]) >= 0, 'db in cond-evtIdx range');
  for (const g of GAP_VERDICTS) {
    const hit = sites.find((s) => !s.sys && s.unit === g.scene && s.chunk === g.site.func);
    assert.deepEqual(hit.ops, [...g.site.ops], `scene ${g.scene} F${g.site.func} pair pinned`);
  }
});

// ---------------------------------------------------------------------------
// 4. The three gap answers: each verdict covers its gap cond on WIN.
// ---------------------------------------------------------------------------
test('rop4 verdicts: s8-C8 / s43-C21 / s150-C28 each resolve on the WIN event', () => {
  for (const g of GAP_VERDICTS) {
    const rec = scenario.byScene.get(g.scene);
    const win = qteVerdictEvent([...g.site.ops], true);
    const lose = qteVerdictEvent([...g.site.ops], false);
    assert.equal(win, g.winEvt);
    assert.equal(lose, g.loseEvt);
    const r = resolveEvtIdx(rec, win);
    assert.equal(r.status, 'chunk', `scene ${g.scene} evt ${win} resolves (non-empty chunk)`);
    const refs = condFuncRefs(rec, win).map((x) => x.func);
    assert.ok(refs.includes(g.gapFunc), `evt ${win} refs F${g.gapFunc}`);
    const targets = op80Of(rec, win);
    assert.ok(targets.includes(g.onward.target), `F${g.gapFunc} op80 -> ${g.onward.target}`);
    assert.equal(g.verdict, 'open');
  }
  // Gap cond bytes, exact.
  assert.equal(scenario.byScene.get(8).conditions.chunks.find((c) => c.id === 8).hex, '08');
  assert.equal(scenario.byScene.get(43).conditions.chunks.find((c) => c.id === 21).hex, '2f');
  assert.equal(scenario.byScene.get(150).conditions.chunks.find((c) => c.id === 28).hex, '1e');
});

test('rop4 verdicts: gap scenes carry no rival producer for the gap event', () => {
  // s8: zero op35/41/34/45, zero placements — the verdict is the only class.
  for (const op of [35, 41, 34, 45]) assert.equal(funcOps(scenario.byScene.get(8), op).length, 0, `s8 op${op}`);
  assert.equal(graph.edges.filter((e) => e.from === 8).length, 0, 's8 zero placement rows');
  // s43 op34 pairs exclude 21 (committed exclusion re-verified live).
  const t = new Set();
  for (const p of dispFx.op34.pairs) {
    if (!p.sys && p.scene === 43) { t.add(p.t2); t.add(p.t3); }
  }
  assert.deepEqual([...t].sort((a, b) => a - b), [23, 24, 25]);
  // s150 op35 operands are only {25,25}.
  assert.deepEqual(
    funcOps(scenario.byScene.get(150), 35).map((s) => s.ops[0]).sort((a, b) => a - b),
    [25, 25],
  );
});

// ---------------------------------------------------------------------------
// 5. Fixpoint with the verdict edge class: 153 / 107 / 32; 23+60+154 join.
// ---------------------------------------------------------------------------
function buildFixpoint(withQte) {
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  for (const e of graph.entry.edges) if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  const sToB = new Map(); const bToS = new Map(); const bToB = new Map();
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
  const p34byHost = new Map();
  for (const p of dispFx.op34.pairs) {
    const k = (p.sys ? 'b' : 's') + p.scene;
    if (!p34byHost.has(k)) p34byHost.set(k, []);
    p34byHost.get(k).push(p);
  }
  const evtsOf = (rec, isSys) => {
    const evts = [];
    for (const s of funcOps(rec, 35)) evts.push(s.ops[0]);
    for (const s of funcOps(rec, 41)) {
      const row = routeById.get(s.ops[0]);
      if (row) for (const d of row.dst) evts.push(d);
    }
    for (const p of (p34byHost.get((isSys ? 'b' : 's') + rec.id) || [])) evts.push(p.t2, p.t3);
    if (withQte) for (const s of funcOps(rec, 38)) evts.push(s.ops[4], s.ops[5]);
    return evts;
  };
  const dSS = new Map(); const dSB = new Map(); const dBS = new Map(); const dBB = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const rec of scenario.byScene.values()) {
    for (const evt of evtsOf(rec, false)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dSS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dSB, rec.id, t + 172);
      }
    }
  }
  for (const rec of scenario.bySystem.values()) {
    for (const evt of evtsOf(rec, true)) {
      let r; try { r = resolveEvtIdx(rec, evt); } catch { continue; }
      if (r.status !== 'chunk') continue;
      for (const t of op80Of(rec, evt)) {
        if (t >= 0 && t <= 171) add(dBS, rec.id, t);
        else if (t >= 172 && t <= 310) add(dBB, rec.id, t + 172);
      }
    }
  }
  const bfs = () => {
    const seenS = new Set([0]); const seenB = new Set(); const q = [['s', 0]];
    while (q.length > 0) {
      const [kind, id] = q.pop();
      if (kind === 's') {
        for (const t of (adj.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (sToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        for (const t of (dSS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (dSB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      } else {
        for (const t of (bToS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (bToB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
        for (const t of (dBS.get(id) || [])) if (!seenS.has(t)) { seenS.add(t); q.push(['s', t]); }
        for (const b of (dBB.get(id) || [])) if (!seenB.has(b)) { seenB.add(b); q.push(['b', b]); }
      }
    }
    return { seenS, seenB };
  };
  return { bfs, dSS };
}

test('rop4 verdicts: verdict-modelled fixpoint is 153 scenes / 107 banks / 32 endings', () => {
  const repro = buildFixpoint(false).bfs();
  assert.equal(repro.seenS.size, 134, 'without verdicts the committed 134 reproduces');
  const { bfs, dSS } = buildFixpoint(true);
  const rest = bfs();
  const scenes = [...rest.seenS].sort((a, b) => a - b);
  assert.equal(rest.seenS.size, gaps.fixpoint.scenes);
  assert.equal(rest.seenB.size, gaps.fixpoint.banks);
  assert.deepEqual(
    scenes.filter((s) => !reach2.restated.scenes.includes(s)),
    gaps.fixpoint.newScenes,
  );
  const hit = reachNote.endingScenes.filter((s) => rest.seenS.has(s));
  const missed = reachNote.endingScenes.filter((s) => !rest.seenS.has(s));
  assert.equal(hit.length, gaps.fixpoint.endingScenesHit);
  assert.deepEqual(missed, gaps.fixpoint.missed);
  // The three verdict links fire on WIN only.
  assert.ok((dSS.get(8) || new Set()).has(19), 's8 evt8 (F7 win) -> 19');
  assert.ok((dSS.get(43) || new Set()).has(44), 's43 evt21 (F18 win) -> 44');
  assert.ok((dSS.get(150) || new Set()).has(151), 's150 evt28 (F29 win) -> 151');
  // Endings follow at the same static-candidate bar (placement/entry rows).
  for (const s of [23, 60, 154]) assert.ok(rest.seenS.has(s), `ending-scene ${s} joins`);
  for (const s of [88, 157, 161]) assert.ok(!rest.seenS.has(s), `settled scene ${s} stays dark`);
});

test('rop4 verdicts: newly reachable endings ARE reachable and draining (lastmile flips the board)', () => {
  // Post-flashreverse bar: all 29 of the 29 fixpoint ending scenes drain
  // scene-locally (scenes 6/67/70/71/79 joined on op92, scene 77 on op88),
  // and the three target ending chunks each host op111 and drain — the
  // first reachable AND draining endings on this board (endings 6/13/31 via
  // scenes 23/60/154) now joined by endings 0/10/11/14/16/17.
  // (Pre-lastmile this pinned the honest "no": count 0 with s23/F1 blocked
  // on 115+120, s60/F12 on 39/68/93/118, s154/F2 on 18/20/42/64.)
  assert.equal(reach2.endingAndDraining.count, 29);
  assert.equal(reach2.endingAndDraining.today, 29);
  const need = { 23: [1, 6], 60: [12, 13], 154: [2, 31] };
  for (const [scene, [chunk, ending]] of Object.entries(need)) {
    const sites = funcOps(scenario.byScene.get(Number(scene)))
      .filter((s) => s.chunk === chunk);
    const ops = sites.map((s) => s.op);
    const e111 = sites.find((s) => s.op === 111);
    assert.ok(e111, `s${scene}/F${chunk} hosts the ending op111`);
    assert.deepEqual(e111.ops, [ending], `s${scene}/F${chunk} unlocks ending ${ending}`);
    const blocked = ops.filter((o) => drain.unimplementedOps.includes(o));
    assert.deepEqual(blocked, [], `s${scene}/F${chunk} drains under the landed set`);
  }
});
