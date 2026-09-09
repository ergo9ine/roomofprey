/* RoP4 ending-22 (scene 161, single op111 site): evt-10 producer census + verdict
 * in-edge audit.
 *
 * Owns: this file + tests/fixtures/rop4-ending22/**.
 * READS (never writes): src/game/rop4/*, tests/fixtures/rop4-{scenario,graph,
 * reach2, routeselect, endings, drain}, plus evidence disasm under .analysis.
 * Sibling boundary: does NOT reopen endings 23/24/25 (dead C-banks 368/369/376,
 * owned by rop4-entry-edges.test.js). No browser, no src/ writes, no VM diff.
 * No image access.
 *
 * Verdict: ending 22 has NO path. Single cause: MISSING DISPATCH (evt 10 never
 * fires in scene 86; surface exists and every load-bearing chunk drains).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf, colAniOf, findOp80Targets } from '../src/game/rop4/mapfile4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(read(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const graph = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const route = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json')));
const endings = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json')));
const drain = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json')));
const manifest = JSON.parse(read(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

const W = FUNCTION_WIDTHS_ROP4;
const BLOCKED = new Set(drain.unimplementedOps);

function funcOps(rec) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const o = b[i++]; const n = W[o];
      const p = [...b.subarray(i, i + n)]; i += n;
      out.push({ chunk: c.id, op: o, ops: p });
    }
  }
  return out;
}
function drains(rec, func) {
  const ch = rec.functions.chunks.find((c) => c.id === func);
  return funcOps({ functions: { chunks: [ch] } }).every((s) => !BLOCKED.has(s.op));
}
function readRecord(name) {
  const rec = byName.get(name);
  return new Uint8Array(fs.readFileSync(path.join(R4REC,
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}
function mapEvts(aid) {
  const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
  return {
    doors: doorsOf(d).map((o) => o.evtIdx),
    zones: zonesOf(d).map((o) => o.evtIdx),
    colAni: colAniOf(d).map((o) => o.evtIdx),
  };
}

/* ---------------- 1. the ending-22 site exists and drains ---------------- */

test('rop4 ending22: single site s161/F1 op111[22] @129, chunk drains', () => {
  const e = endings.endings['22'];
  assert.equal(e.siteCount, 1);
  assert.deepEqual(e.sites.map((s) => [s.scene, s.funcChunk, s.byteOffset, s.rawHex]),
    [[161, 1, 129, '6f16']]);
  assert.ok(drains(scenario.byScene.get(161), 1), 's161/F1 carries no unimplemented op');
});

/* ---------------- 2. the s86 -> 156 link: resolves, unguarded, drains ---- */

test('rop4 ending22: s86 evt10 resolves to bare C10 -> F3 -> op80 156@17', () => {
  const s86 = scenario.byScene.get(86);
  assert.equal(s86.conditions.chunks.find((c) => c.id === 10).hex, '03');
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  assert.deepEqual(condFuncRefs(s86, 10).map((r) => r.func), [3]);
  assert.deepEqual(findOp80Targets(s86.functions.chunks.find((c) => c.id === 3).hex),
    [{ offset: 17, target: 156 }]);
  assert.ok(drains(s86, 3), 's86/F3 carries no unimplemented op');
});

/* ---------------- 3. evt-10 producers IN scene 86: none of any class ----- */

test('rop4 ending22: s86 script census — no producer of evt 10', () => {
  const s86 = scenario.byScene.get(86);
  const al = funcOps(s86);
  // op35 park-and-dispatch: operands are exactly {1,2,3,4,6,7,8,9} — no 10.
  assert.deepEqual(
    al.filter((s) => s.op === 35).map((s) => s.ops[0]).sort((a, b) => a - b),
    [1, 2, 3, 4, 6, 7, 8, 9]);
  // Every other dispatch class: zero sites (so no QTE/minigame/route/timer/select arm).
  for (const op of [38, 34, 41, 45, 29, 13]) {
    assert.equal(al.filter((s) => s.op === op).length, 0, `s86 op${op} sites`);
  }
  // op112 writes switch FLAG 107 — the flag namespace, never an evtIdx dispatch
  // (CheckAndDoEvent @0x88eb8 is the only evtIdx sink; op112 never calls it).
  assert.deepEqual(al.filter((s) => s.op === 112).map((s) => s.ops), [[107, 0, 1]]);
  // Entry dispatch is C0 only (arrival evaluates cond 0, never cond 10).
  assert.deepEqual(condFuncRefs(s86, 0).map((r) => r.func), [0]);
});

test('rop4 ending22: map 68 (s86/s157/s160/s161 map) has zero tap placements', () => {
  const d = decodeRoP4MapFile(readRecord('df68_0'), { name: 'df68_0' });
  assert.equal(d.exactEof, true);
  assert.equal(doorsOf(d).length, 0, 'no doors');
  assert.equal(zonesOf(d).length, 0, 'no zones');
  assert.equal(colAniOf(d).length, 0, 'no colAni');
  // graph edge rows agree: nothing leaves scene 86 by placement.
  assert.equal(graph.edges.filter((e) => e.from === 86).length, 0);
});

/* ---------------- 4. evt-10 producers corpus-wide: none that reach s86 --- */

test('rop4 ending22: corpus-wide evt-10 census (only bank-378 verdicts, dead end)', () => {
  // op35[10]: zero hosts anywhere (not just s86).
  const parks = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec)) if (s.op === 35 && s.ops[0] === 10) parks.push(rec.id);
  }
  assert.deepEqual(parks, [], 'no op35[10] corpus-wide');
  // op34 minigame verdicts with t2/t3 == 10: zero (d8=WIN/d9=LOSE settled polarity).
  let n34 = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec)) if (s.op === 34 && (s.ops[2] === 10 || s.ops[3] === 10)) n34 += 1;
  }
  assert.equal(n34, 0, 'no op34 verdict covering 10');
  // op38 QTE verdict pairs covering 10: exactly bank 378 F4/F5 (scene-local
  // dispatch into bank 378's OWN cond bank — never scene 86's).
  const qte = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const s of funcOps(rec)) {
      if (s.op === 38 && (s.ops[4] === 10 || s.ops[5] === 10)) {
        qte.push([sys ? 'b' : 's', rec.id, s.chunk, [...s.ops]]);
      }
    }
  }
  assert.deepEqual(qte, [
    ['b', 378, 4, [50, 50, 2, 4, 10, 9]],
    ['b', 378, 5, [50, 50, 2, 3, 11, 10]],
  ]);
  // Those verdict targets carry no op80 (dead end, verified live).
  const b378 = scenario.bySystem.get(378);
  for (const cid of [9, 10, 11]) {
    for (const r of condFuncRefs(b378, cid)) {
      const f = b378.functions.chunks.find((c) => c.id === r.func);
      assert.deepEqual(findOp80Targets(f.hex), [], `bank378 C${cid} F${r.func} has no op80`);
    }
  }
  // op41 route table: no row dispatches dst 10 (and s86 has no op41 site anyway).
  assert.deepEqual(route.rows.filter((r) => r.dst.includes(10)), []);
});

test('rop4 ending22: CheckAndDoEvent caller classes cannot deliver 10 to s86', () => {
  const misc = read(path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence', 'disasm-misc.txt'));
  assert.match(misc, /bl\s+#0xa0010/, 'CheckAndDoEvent -> DoEvent @0x88ec8 (sole evtIdx sink)');
  // TickEvent @0x89434 re-dispatches latched op35 values (s86 set has no 10)
  // or cond-3 (timer one-shot, never 10); DrawTimer @0x92314 is ins-timer
  // expiry (s86 has no op29 site to arm it); QTE @0x8ad98 needs an s86 op38
  // site (zero); SelectMenu fixed event is 4 (s86 has no menu site anyway).
  const op45doc = read(path.join(ROOT, '.analysis', 'rop4', 'spec-vm', 'op45.md'));
  assert.match(op45doc, /fixed event\s+`3`/, 'timer one-shot dispatches fixed event 3, never 10');
});

/* ---------------- 5. scene-161 in-edges: s159 funcs only ------------------ */

test('rop4 ending22: scene 161 has no placement or entry in-edge corpus-wide', () => {
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0, 'no placement edge to 161');
  assert.deepEqual(graph.entry.edges.filter((e) => e.target === 161), [], 'no entry edge to 161');
  const hosts = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target === 161) hosts.push([sys ? 'b' : 's', rec.id, c.id, hit.offset]);
      }
    }
  }
  assert.deepEqual(hosts, [['s', 159, 3, 13], ['s', 159, 24, 13], ['s', 159, 26, 21]]);
});

test('rop4 ending22: s159 C3/C25 gate the only 161 hops; neither evt is producible', () => {
  const s159 = scenario.byScene.get(159);
  const condOf = (func) => {
    const out = [];
    for (const cc of s159.conditions.chunks) {
      try {
        if (condFuncRefs(s159, cc.id).some((r) => r.func === func)) out.push(cc.id);
      } catch { /* not runnable */ }
    }
    return out;
  };
  assert.deepEqual(condOf(3), [3], 'F3 <- bare C3 only');
  assert.deepEqual(condOf(24), [25], 'F24 <- C25 only');
  assert.deepEqual(condOf(26), [25], 'F26 <- C25 only');
  // Arrival at 159 can never walk to the 161 funcs (C0 -> F2/F1/F0, all leave).
  assert.deepEqual(condFuncRefs(s159, 0).map((r) => r.func), [2, 1, 0]);
  // Map-58 tap domain excludes evts 3 and 25.
  const m = mapEvts(58);
  for (const evt of [3, 25]) {
    assert.ok(!m.doors.includes(evt), `no door evt ${evt} on map 58`);
    assert.ok(!m.zones.includes(evt), `no zone evt ${evt} on map 58`);
    assert.ok(!m.colAni.includes(evt), `no colAni evt ${evt} on map 58`);
  }
  // s159 script: no op35[3], no op34/op38/op41 at all; op35 is 18x [25] whose
  // hosts (F4..F21) sit behind C25 itself — circular, never armed.
  const al = funcOps(s159);
  assert.equal(al.filter((s) => s.op === 35 && s.ops[0] === 3).length, 0, 'no op35[3]');
  assert.deepEqual(
    al.filter((s) => s.op === 35).map((s) => s.chunk).sort((a, b) => a - b),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  for (const op of [38, 34, 41]) assert.equal(al.filter((s) => s.op === op).length, 0, `s159 op${op}`);
  // The one dynamic shape (op45 F25 drain -> TickEvent fixed event 3) is
  // model-excluded AND its host sits behind C25: not a path under any
  // committed semantics.
  assert.deepEqual(al.filter((s) => s.op === 45).map((s) => [s.chunk, s.ops]), [[25, [3, 0, 0]]]);
  assert.deepEqual(condOf(25), [25], 'op45 host F25 <- C25 only');
  // Every 161-hop chunk drains — surface is present, dispatch is what is missing.
  for (const f of [3, 24, 26]) assert.ok(drains(s159, f), `s159/F${f} drains`);
});

/* ------- 6. cluster seal: no reached scene aims op80 at 155..162 -------- */

test('rop4 ending22: only s86 of the reached set aims op80 at the 155..162 cluster', () => {
  const reached = new Set(reach2.restated.scenes);
  assert.ok(reached.has(86), 's86 is reached (free state)');
  for (const dark of [155, 156, 157, 158, 159, 160, 161, 162]) {
    assert.ok(!reached.has(dark), `cluster scene ${dark} stays dark`);
  }
  const hits = [];
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target >= 155 && hit.target <= 162) hits.push([rec.id, c.id, hit.target]);
      }
    }
  }
  assert.deepEqual(hits, [
    [86, 3, 156],
    [155, 0, 156],
    [156, 1, 155], [156, 2, 157], [156, 4, 157], [156, 26, 157],
    [157, 4, 156], [157, 7, 158], [157, 22, 159],
    [158, 0, 157], [158, 1, 160],
    [159, 0, 158], [159, 2, 162],
    [159, 3, 161], [159, 24, 161], [159, 26, 161],
    [160, 0, 159],
    [161, 2, 159],
  ]);
  const fromReached = hits.filter(([s]) => reached.has(s));
  assert.deepEqual(fromReached, [[86, 3, 156]], 's86->156 is the only reached-set thread');
});
