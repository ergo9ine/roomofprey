/** RoP4 entry-edge class: system-bank (Band-C) chaining + the hub gate.
 *
 * The static placement+entry graph strands 169 scenes (tests/rop4-graph.test.js:
 * reachable {0,48,163}, all 35 ending scenes out). This test locks the missing
 * edge class that reconnects part of it — all re-derived live from the
 * committed scenario fixture + the opcode widths, with tallies hard-coded so
 * content drift fails loudly. Reads only; writes nothing under `src/`.
 *
 * Findings locked here:
 *  - the transition cell (GOT+0x328 struct +2, read by ChangeLoadRes @0x96944)
 *    has exactly TWO binary-wide writers: script op80 @0x8b32c (sole script
 *    writer) and a native zeroing reset @0x8f910 (fn 0x8f8e8, from 0x8fcb0 /
 *    0x8fd24) — no menu / save-load / second script writer exists;
 *  - 127/139 C-band banks (344..482) contain op80 (247 sites): chaining edges
 *    the graph has no rows for (scene -> bank -> scene, plus bank -> bank);
 *  - hub scene 163 primes its own gate (F3/F6/F8/F10 write events
 *    167..170 via op112) and its sole onward op80 F25 -> 176 (= bank 348)
 *    sits behind C25 cond-3 on those events — but NO map-163 placement
 *    carries evtIdx 25 (door 23, zones 6..22, colAni 6..10), so the dispatch
 *    is not a tap: it needs a dynamic (menu/timer/select-result) dispatch;
 *  - bank 349 is the chapter/stage select: entry C0 is a 13-arm event branch
 *    over chapter flags 172/173/174/179/180/181/182 (each written by one
 *    entering scene's ownunlock chunk), every arm runs a routeSelect menu
 *    (op41 ids 9..21), and conds C1..C8 fan out via op80 to scenes
 *    90/98/103/113/127/138/150 (+208 = bank 380);
 *  - folding C-chains in as static candidates (guards ignored, same
 *    candidates-not-routes bar as the graph) reaches 60 scenes / 95 banks /
 *    14 of 35 ending scenes. Still out: the early game (1..89 largely),
 *    123..126, 149, 151..162, 164..171 and 21 ending scenes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { resolveEvtIdx, reachableTransitions } from '../src/game/rop4/events4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXDIR = path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const scenario = loadRoP4Scenario(read(SCENARIO));
const W = FUNCTION_WIDTHS_ROP4;

function scanOp(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      const n = W[op];
      const ops = [...b.subarray(i, i + n)];
      i += n;
      if (op === want) {
        let v = ops[0] | (ops[1] << 8);
        if (v > 32767) v -= 65536;
        out.push({ chunk: c.id, ops, v });
      }
    }
  }
  return out;
}

const allBanks = [...scenario.byScene.values(), ...scenario.bySystem.values()];

test('rop4 entry edges: 127/139 C-band banks hold op80 (247 sites)', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  let withOp = 0;
  let sites = 0;
  for (const rec of scenario.bySystem.values()) {
    const st = scanOp(rec, 80);
    if (st.length > 0) withOp += 1;
    sites += st.length;
  }
  assert.equal(withOp, fix.sysBanksWithOp80);
  assert.equal(sites, fix.sysOp80Sites);
  assert.equal(withOp, 127);
  assert.equal(sites, 247);
});

test('rop4 entry edges: 13 scenes target C-banks, 8 C-banks target scenes', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  const sToB = {};
  for (const rec of scenario.byScene.values()) {
    const st = scanOp(rec, 80).filter((x) => x.v >= 172 && x.v <= 310);
    if (st.length > 0) sToB[rec.id] = st.map((x) => x.v + 172).sort((a, b) => a - b);
  }
  assert.deepEqual(
    Object.keys(sToB).map(Number).sort((a, b) => a - b),
    [48, 88, 89, 91, 97, 102, 112, 125, 137, 147, 154, 163, 171],
  );
  const bToS = {};
  for (const rec of scenario.bySystem.values()) {
    const st = scanOp(rec, 80).filter((x) => x.v >= 0 && x.v <= 171);
    if (st.length > 0) bToS[rec.id] = [...new Set(st.map((x) => x.v))].sort((a, b) => a - b);
  }
  assert.deepEqual(
    Object.keys(bToS).map(Number).sort((a, b) => a - b),
    [347, 348, 349, 368, 369, 376, 453, 462],
  );
  assert.deepEqual(bToS[349], [90, 98, 103, 113, 127, 138, 150]);
  assert.deepEqual(bToS[348], [28]);
  assert.deepEqual(fix.bankToScene[349].map((x) => x.target).sort((a, b) => a - b),
    [90, 98, 103, 113, 127, 138, 150]);
});

test('rop4 entry edges: hub 163 primes events 167..170 itself; evt25 has no tap', () => {
  const fix = read(path.join(FIXDIR, 'hub163.json'));
  const sc163 = scenario.byScene.get(163);
  // Sole onward op80: F25 -> 176 (= asset/bank 348).
  assert.deepEqual(findOp80Targets(sc163.functions.chunks.find((c) => c.id === 25).hex),
    [{ offset: 190, target: 176 }]);
  // The four gate events are written ONLY by hub-163's own funcs.
  for (const ev of [167, 168, 169, 170]) {
    const writers = [];
    for (const rec of allBanks) {
      for (const h of scanOp(rec, 112)) {
        if (h.v === ev) writers.push(`${rec.id}/F${h.chunk}`);
      }
    }
    assert.equal(writers.length, 1, `event ${ev} must have exactly one writer`);
    assert.deepEqual(fix.eventWriters[ev].length, 1);
  }
  assert.deepEqual(fix.eventWriters[167], [{ bank: 163, chunk: 3, ops: [167, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[170], [{ bank: 163, chunk: 6, ops: [170, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[169], [{ bank: 163, chunk: 8, ops: [169, 0, 1] }]);
  assert.deepEqual(fix.eventWriters[168], [{ bank: 163, chunk: 10, ops: [168, 0, 1] }]);
  // C25 demands all four; evt25 resolves to C25 and reaches op80 -> 176.
  const t25 = reachableTransitions(sc163, 25);
  assert.deepEqual(t25.refs.flatMap((r) => r.targets.map((x) => x.target)), [176]);
  // But no placement on map 163 carries evtIdx 24/25: door 23, zones 6..22,
  // colAni 6..10 — the onward dispatch is not a tap (UNKNOWN dispatcher:
  // dynamic menu/timer/select-result path, not edge-map {1,2,3}, not timer 11).
  for (const e of [24, 25]) {
    assert.ok(![...fix.mapPlacements.zoneEvts, ...fix.mapPlacements.colAniEvts,
      ...fix.mapPlacements.doorEvt].includes(e), `evt${e} must have no placement`);
  }
  assert.equal(resolveEvtIdx(sc163, 25).status, 'chunk');
});

test('rop4 entry edges: bank 349 is the chapter select (13-arm entry, op41 menus, C1..C8 fan-out)', () => {
  const b349 = scenario.bySystem.get(349);
  // Entry C0: 13 first-true-wins arms over chapter flags, default F0.
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(b349.conditions.chunks.find((c) => c.id === 0).hex, 'hex'),
    b349.functions.chunks.length, { mapId: 349, chunkId: 0 }, ROP4_GEOMETRY,
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 13);
  const armFuncs = nodes[0].branches.map((arm) => arm[arm.length - 1].id);
  assert.deepEqual(armFuncs.slice(0, 6), [15, 14, 13, 12, 11, 10]);
  assert.equal(armFuncs[armFuncs.length - 1], 0);
  const gateEvents = nodes[0].branches.slice(0, 12).map((arm) => arm[0].operands[0]);
  assert.deepEqual([...new Set(gateEvents)].sort((a, b) => a - b),
    [172, 173, 174, 179, 180, 181, 182]);
  // Every entry arm runs a routeSelect menu (op41): the onward hop needs the
  // menu dispatch, so C-chains are candidates, never routes.
  for (const fid of [0, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    const chunk = b349.functions.chunks.find((c) => c.id === fid);
    const bytes = Buffer.from(chunk.hex, 'hex');
    let i = 0;
    let lastOp = -1;
    while (i < bytes.length) {
      const op = bytes[i++];
      i += W[op];
      lastOp = op;
    }
    assert.equal(lastOp, 41, `349 F${fid} must end in op41 routeSelect`);
  }
  // Conds C1..C8 fan out via op80 to chapter scenes (+208 = bank 380).
  const fan = {};
  for (const cid of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const refs = reachableTransitions(
      { ...b349, id: 349 }, cid,
    ).refs.flatMap((r) => r.targets.map((x) => x.target));
    fan[cid] = refs;
  }
  assert.deepEqual(
    [...new Set(Object.values(fan).flat())].sort((a, b) => a - b),
    [90, 98, 103, 113, 127, 138, 150, 208],
  );
});

test('rop4 entry edges: closure with C-chains is 60 scenes / 14 of 35 endings (candidates)', () => {
  const fix = read(path.join(FIXDIR, 'closure.json'));
  const graph = read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json'));
  const adj = new Map();
  for (let i = 0; i < 172; i += 1) adj.set(i, new Set());
  for (const e of graph.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  for (const e of graph.entry.edges) {
    if (e.target >= 0 && e.target <= 171) adj.get(e.from).add(e.target);
  }
  const sToB = new Map();
  for (const rec of scenario.byScene.values()) {
    const st = new Set(scanOp(rec, 80).filter((x) => x.v >= 172 && x.v <= 310).map((x) => x.v + 172));
    if (st.size > 0) sToB.set(rec.id, st);
  }
  const bToS = new Map();
  const bToB = new Map();
  for (const rec of scenario.bySystem.values()) {
    const all = scanOp(rec, 80);
    const ts = new Set(all.filter((x) => x.v >= 0 && x.v <= 171).map((x) => x.v));
    const tb = new Set(all.filter((x) => x.v >= 172 && x.v <= 310).map((x) => x.v + 172));
    if (ts.size > 0) bToS.set(rec.id, ts);
    if (tb.size > 0) bToB.set(rec.id, tb);
  }
  const seenS = new Set([0]);
  const seenB = new Set();
  const queue = [['s', 0]];
  while (queue.length > 0) {
    const [kind, id] = queue.pop();
    if (kind === 's') {
      for (const t of adj.get(id)) {
        if (!seenS.has(t)) { seenS.add(t); queue.push(['s', t]); }
      }
      for (const b of (sToB.get(id) ?? [])) {
        if (!seenB.has(b)) { seenB.add(b); queue.push(['b', b]); }
      }
    } else {
      for (const t of (bToS.get(id) ?? [])) {
        if (!seenS.has(t)) { seenS.add(t); queue.push(['s', t]); }
      }
      for (const b of (bToB.get(id) ?? [])) {
        if (!seenB.has(b)) { seenB.add(b); queue.push(['b', b]); }
      }
    }
  }
  const scenes = [...seenS].sort((a, b) => a - b);
  assert.deepEqual(scenes, fix.scenes);
  assert.equal(scenes.length, 60);
  assert.equal(fix.bankCount, 95);
  assert.deepEqual(fix.endingScenesHit,
    [91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150]);
  assert.equal(fix.endingHitCount, 14);
  assert.equal(fix.endingTotal, 35);
});

test('rop4 entry edges: dead C-entries 368/369/376 have no static source', () => {
  const fix = read(path.join(FIXDIR, 'cbanks.json'));
  for (const bank of [368, 369, 376]) {
    const v = bank - 172;
    const sources = [];
    for (const rec of allBanks) {
      for (const h of scanOp(rec, 80)) {
        if (h.v === v) sources.push(`${rec.id}/F${h.chunk}`);
      }
    }
    assert.deepEqual(sources, [], `bank ${bank} (v${v}) must have no op80 source`);
  }
  assert.ok(fix.bankToScene[368] !== undefined && fix.bankToScene[369] !== undefined);
});
