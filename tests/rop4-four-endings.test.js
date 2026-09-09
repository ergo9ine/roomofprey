/* RoP4 pack-4 complement: which four endings are NOT in the 36, and why each.
 *
 * Derives the complement live (endings universe 0..39 minus gatesat's 36) and
 * pins one class per id: 22 DEAD, 23 DEAD, 24 DEAD, 25 DEAD. No purchase
 * gating, no missing dispatch, no per-ending titles in the text bank.
 *
 * Owns: this file + tests/fixtures/rop4-four-endings/. Reads only: scenario
 * bytes + committed parsers/fixtures. No browser, no src/ writes, no images.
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
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const scenario = loadRoP4Scenario(J('tests/fixtures/rop4-scenario/scenario.json'));
const endingsFx = J('tests/fixtures/rop4-endings/endings.json');
const gatesat = J('tests/fixtures/rop4-gatesat/gatesat.json');
const reach2 = J('tests/fixtures/rop4-reach2/reach2.json');
const darkthree = J('tests/fixtures/rop4-darkthree/darkthree.json');
const graph = J('tests/fixtures/rop4-graph/graph.json');
const route = J('tests/fixtures/rop4-routeselect/route-table.json');
const reflow = J('tests/fixtures/rop4-reachreflow/reflow.json');
const drain = J('tests/fixtures/rop4-drain/drain.json');
const gameover = J('tests/fixtures/rop4-gameoverkinds/gameover-kinds.json');
const gapverdicts = J('tests/fixtures/rop4-verdicts/gap-verdicts.json');
const PIN = J('tests/fixtures/rop4-four-endings/four-endings.json');

const W = FUNCTION_WIDTHS_ROP4;
const BLOCKED = new Set(drain.unimplementedOps);
const allRecs = [...scenario.byScene.values(), ...scenario.bySystem.values()];
const tagOf = (rec) => (scenario.bySystem.has(rec.id) ? 'b' : 's') + rec.id;
const s16 = (lo, hi) => { let v = lo | (hi << 8); if (v > 32767) v -= 65536; return v; };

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
function writersOf(evt) {
  const out = [];
  for (const rec of allRecs) {
    for (const s of funcOps(rec)) {
      if (s.op === 112 && s16(s.ops[0], s.ops[1]) === evt) out.push(`${tagOf(rec)}/F${s.chunk}`);
    }
  }
  return out;
}
function drains(rec, func) {
  const ch = rec.functions.chunks.find((c) => c.id === func);
  return funcOps({ functions: { chunks: [ch] } }).every((s) => !BLOCKED.has(s.op));
}
function op80ParentsOf(target) {
  const out = [];
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target === target) out.push(`${tagOf(rec)}/F${c.id}`);
      }
    }
  }
  return out.sort();
}

/* ---------- 1. the complement, derived not read off ---------- */

test('rop4 four-endings: complement of the 36 is exactly [22,23,24,25]', () => {
  const universe = Object.keys(endingsFx.endings).map(Number).sort((a, b) => a - b);
  assert.deepEqual(universe, [...Array(40).keys()], 'universe is endings 0..39');
  assert.equal(endingsFx.siteTotal, 124);
  const reached = gatesat.terminalGates.map((t) => t.ending).sort((a, b) => a - b);
  assert.equal(reached.length, 36);
  const complement = universe.filter((e) => !reached.includes(e));
  assert.deepEqual(complement, [22, 23, 24, 25]);
  assert.deepEqual(PIN.complement, [22, 23, 24, 25]);
  for (const id of complement) assert.equal(PIN.classes[String(id)], 'DEAD');
});

/* ---------- 2. per-id sites, hosts, terminal gates ---------- */

test('rop4 four-endings: hosts are s161 (E22) and s88 (E23/24/25), no system sites', () => {
  const want = {
    22: [[161, 1, 129, '6f16']],
    23: [[88, 7, 202, '6f17']],
    24: [[88, 8, 143, '6f18']],
    25: [[88, 4, 13, '6f19']],
  };
  for (const [id, rows] of Object.entries(want)) {
    const e = endingsFx.endings[id];
    assert.equal(e.siteCount, 1, `E${id} single site`);
    assert.deepEqual(e.sites.map((s) => [s.scene, s.funcChunk, s.byteOffset, s.rawHex]), rows);
    assert.deepEqual(e.sites.filter((s) => s.bank === 'system'), [], `E${id} no system-bank site`);
  }
  const t22 = endingsFx.endings['22'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t22, [{ code: 3, name: 'defaultSwTriple', operands: [163, 0, 255, 255, 255, 255] }]);
  const t23 = endingsFx.endings['23'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t23, [{ code: 10, name: 'selectSwitchEq', operands: [27, 1] }]);
  const t24 = endingsFx.endings['24'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t24, [{ code: 10, name: 'selectSwitchEq', operands: [27, 2] }]);
  const t25 = endingsFx.endings['25'].gates[0].gates[0].refs[0].preds;
  assert.deepEqual(t25, [], 'E25 terminal unconditional');
});

/* ---------- 3. purchase is not the reason ---------- */

test('rop4 four-endings: outside-36 is unreachability, not the free ceiling', () => {
  const freeReach = reflow.endingsFree.filter((e) => e.reachSites > 0).map((e) => e.ending);
  assert.deepEqual(freeReach, PIN.purchase.expectedFreeReach, 'free ceiling is endings 0-21 (22 free)');
  const purchReach = reflow.endingsPurchased.filter((e) => e.reachSites > 0).map((e) => e.ending);
  assert.equal(purchReach.length, 36);
  assert.deepEqual(
    reflow.endingsPurchased.filter((e) => e.reachSites === 0).map((e) => e.ending),
    [22, 23, 24, 25], 'the same four miss even purchased');
  assert.deepEqual(PIN.purchase.expectedPurchasedMissed, [22, 23, 24, 25]);
  assert.equal(reflow.closures.C_verdictUnion.scenes, 153, 'purchased bar is the 153-closure max');
  assert.equal(reflow.closures.F_free.scenes, 92);
});

/* ---------- 4. E22 DEAD: evt-10 has zero live producers ---------- */

test('rop4 four-endings: E22 DEAD at s86 C10 (evt-10, zero live producers)', () => {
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
  const b378 = scenario.bySystem.get(378);
  for (const cid of [9, 10, 11]) {
    for (const r of condFuncRefs(b378, cid)) {
      const f = b378.functions.chunks.find((c) => c.id === r.func);
      assert.deepEqual(findOp80Targets(f.hex), [], `b378 C${cid} F${r.func} dead end (no op80)`);
    }
  }
  // The edge exists but cannot fire: C10 bare ref -> F3 -> op80 156.
  const s86 = scenario.byScene.get(86);
  assert.equal(s86.conditions.chunks.find((c) => c.id === 10).hex, '03');
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  // Host s161 is sealed: no placement/entry inbound, sole op80 parents dark s159.
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0, 'no placement to 161');
  assert.deepEqual(graph.entry.edges.filter((e) => e.target === 161), [], 'no entry to 161');
  assert.deepEqual(op80ParentsOf(161), ['s159/F24', 's159/F26', 's159/F3']);
  assert.ok(!new Set(darkthree.fixpoint.scenes).has(159), 's159 dark');
  // Terminal needs event 163: 18 writers, every one dark s159.
  const w163 = writersOf(163);
  assert.equal(w163.length, 18);
  assert.ok(w163.every((w) => w.startsWith('s159/')), 'all E22-terminal writers dark-hosted');
  // No port piece missing: every load-bearing chunk on the chain drains.
  for (const [s, f] of [[86, 3], [159, 3], [159, 24], [159, 26], [161, 1]]) {
    assert.ok(drains(scenario.byScene.get(s), f), `s${s}/F${f} drains`);
  }
});

/* ---------- 5. E23/24/25 DEAD: b376 sourceless + cluster sealed ---------- */

test('rop4 four-endings: E23/24/25 DEAD behind b376 (zero sources) + sealed cluster', () => {
  assert.deepEqual(op80ParentsOf(204), [], 'bank 376 (v-target 204) has zero op80 sources');
  const b376 = scenario.bySystem.get(376);
  assert.deepEqual(
    findOp80Targets(b376.functions.chunks.find((c) => c.id === 6).hex).map((t) => t.target), [88]);
  // s88 parents exhaustive: dead bank + two dark scenes.
  const p88 = op80ParentsOf(88);
  assert.deepEqual(p88, ['b376/F6', 's162/F1', 's87/F6']);
  const C153 = new Set(darkthree.fixpoint.scenes);
  for (const s of [87, 88, 162]) assert.ok(!C153.has(s), `scene ${s} dark under every closure`);
  // The dark chain's sole outside thread is the same evt-10 gate as E22.
  const p162 = op80ParentsOf(162);
  assert.deepEqual(p162, ['s159/F2']);
  assert.deepEqual(op80ParentsOf(87), ['s162/F0']);
  // Terminals are satisfiable-if-reached, so the route is the wall, not the gate.
  assert.deepEqual(writersOf(526).length > 0, true, 'sanity: gatesat writer method live');
  // Path chunks drain: nothing port-unimplemented blocks these three either.
  for (const [s, f] of [[88, 4], [88, 7], [88, 8], [87, 6], [162, 0], [162, 1], [159, 2]]) {
    assert.ok(drains(scenario.byScene.get(s), f), `s${s}/F${f} drains`);
  }
  // Closure max still misses the host: 153 scenes, missed exactly {88,157,161}.
  assert.deepEqual(darkthree.fixpoint.endingScenesMissed, [88, 157, 161]);
  assert.ok(!C153.has(88) && !C153.has(161));
});

/* ---------- 6. namespace fingerprint: three namespaces, not one ---------- */

test('rop4 four-endings: dark endings vs missed scenes vs dead op117 banks differ', () => {
  // Ending ids [22,23,24,25] (portaudit dark list) vs scene ids below.
  const e6 = endingsFx.endings['6'];
  assert.deepEqual(e6.sites.map((s) => s.scene), [23], 'scene 23 hosts ENDING 6');
  const e23 = endingsFx.endings['23'];
  assert.deepEqual(e23.sites.map((s) => s.scene), [88], 'ENDING 23 lives in scene 88');
  assert.deepEqual(reach2.restated.endingMissed.sort((a, b) => a - b),
    [23, 60, 88, 154, 157, 161], 'static-missed ending-host scenes (scene namespace)');
  // op117 dead banks re-derived: 80 total, 45 banks, dead submap sums to 11.
  const per = new Map(); let total = 0; let t0ok = true;
  for (const rec of allRecs) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++]; const t0 = b[i]; i += W[op];
        if (op === 117) { total += 1; per.set(rec.id, (per.get(rec.id) || 0) + 1); if (t0 !== 1) t0ok = false; }
      }
    }
  }
  assert.equal(total, 80);
  assert.equal(per.size, 45);
  assert.ok(t0ok, 'op117 t0 always 1');
  const dead = { 23: 2, 60: 1, 88: 2, 151: 3, 154: 2, 162: 1 };
  for (const [bank, n] of Object.entries(dead)) {
    assert.equal(per.get(Number(bank)), n, `dead bank ${bank} holds ${n} sites`);
  }
  assert.equal(Object.values(dead).reduce((a, v) => a + v, 0), 11);
  assert.deepEqual(PIN.op117.deadSubmap, dead);
  assert.deepEqual(PIN.namespaces.verdict, 'three different namespaces; overlapping sets, NOT the same set.');
});

/* ---------- 7. the 11 sites: 3 proven dead, 8 merely static-unvisited ---------- */

test('rop4 four-endings: 11 op117 sites are 3 dead-scene + 8 verdict-reachable', () => {
  const static153 = new Set(reach2.restated.scenes);
  assert.equal(static153.size, 134);
  for (const b of [23, 60, 88, 151, 154, 162]) {
    assert.ok(!static153.has(b), `bank ${b} outside the static 134-fixpoint`);
  }
  const C = new Set(darkthree.fixpoint.scenes);
  assert.equal(C.size, 153);
  for (const b of [23, 60, 151, 154]) assert.ok(C.has(b), `bank ${b} reached under verdict union`);
  for (const b of [88, 162]) assert.ok(!C.has(b), `bank ${b} dark under every closure A-G`);
  assert.deepEqual(gapverdicts.fixpoint.missed, [88, 157, 161]);
  for (const b of [23, 60, 151, 154]) {
    assert.ok(gapverdicts.fixpoint.newScenes.includes(b), `verdict cascade reaches scene ${b}`);
  }
  // 2+1+2+2 = 7 dead-bank sites in missed-ending scenes is cross-namespace
  // overlap (scene ids), not identity with dark ending ids.
  assert.equal(PIN.op117.provenDeadSites, 3);
  assert.equal(PIN.op117.verdictReachableSites, 8);
});

/* ---------- 8. no titles, no purchase gate, no port gap ---------- */

test('rop4 four-endings: shared death roll (no titles); nothing purchase-gated or dispatch-missing', () => {
  const kinds = new Map(gameover.kinds.map((k) => [k.name, k.ids]));
  for (const id of [22, 23, 24, 25]) {
    assert.ok(kinds.get('death-shared-roll').includes(id), `E${id} in the shared death roll`);
    assert.ok(!kinds.get('none').includes(id), `E${id} not a gallery ending`);
  }
  // scene-48 C4 (the other known unimplemented item) sits on no 22-25 path:
  // the 22 path runs s86->cluster->s161, the 23/24/25 paths run cluster->s88.
  assert.ok(!op80ParentsOf(88).some((p) => p.startsWith('s48/')), 's48 nowhere on the s88 chain');
  assert.ok(!op80ParentsOf(161).some((p) => p.startsWith('s48/')), 's48 nowhere on the s161 chain');
});
