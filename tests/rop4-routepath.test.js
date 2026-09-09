/** RoP4 route-path verdict: map-28 route 0 is genuinely single-destination.
 *
 * The playthrough walk answered routeId 0 (1 bar, dsts [1]) with a real tap
 * and landed in map 1, which has no reachable exit. "1 bar" is a claim from
 * the route table whose columns were only mapped recently, and `count` is a
 * recon label like the ones that already inverted on this pack (SUC/FAIL,
 * QTE tags, condA/condB). This file re-derives the answer from the raw bytes
 * plus the committed readers — never from the port's parse:
 *
 * - route 0 csvRaw (content.json routeSelect[0].raw, fixture offset row 0):
 *   branch 0 [1,9,20,0,0,1], branches 1-2 optKind -1 with dsts 2,3 present.
 *   Count reads native T[0..2] = [1,-1,-1] (LoadRouteSelect @0x877E0-83C) =
 *   1. The answer commits row[15+cursor] with cursor clamped < maxsel
 *   (SetCurSel @0xAB6FC; DrawPostRouteSelect @0x8211C-54), so the phantom
 *   dsts 2,3 are unaddressable IN THE ORIGINAL — single-bar chrome is native
 *   too (UI comps 0x14/0x15 iff count > 1 @0x8794C-6C). One option is the
 *   answer; the path lies elsewhere.
 * - corpus audit: 29 rendered bars vs 66 non--1 dst bytes; 21 of 22 rows
 *   carry phantom dsts in optKind--1 branches; 0 routes render fewer bars
 *   than the native offers (byte-count 21, meaning-count 0).
 * - backward chain: 51 F6 bytes[100..106] = [109,62,26,111,12,...]
 *   (op26@102, op111[12]@103); sole op80 source is 46 F5 @105; six op80
 *   sources reach 46; none meets the live walk set {163,176,28,1}.
 * - map 1: arrival is genuine (28 C1 -> F1 op80[1]@87); exit is absent
 *   (F30 op80[22]@162 gated on event 39, sole writer F45@66 via C27 only;
 *   placement sweep is the sibling-owned tests/rop4-evtidx.test.js, read
 *   here, never duplicated).
 *   [p4-H8] RE-BUTTED LIVE: the byte facts stand, "absent" was the SCRIPT
 *   domain only. C27 is reached through the F44 QTE, whose F9 arm needs the
 *   item-3 USE via the inventory menu (re-tap USE arm @0xa11c4 -> @0x5f4d8)
 *   and whose item 4 comes from the merge recipe (@0xa4208, recipe 0 =
 *   1+2 -> 4); with the op47/op15 deselect cursor unlock restored
 *   (@0x9371c -> @0x5f0e4 -> @0x5f164) real input walks the door. See
 *   tests/rop4-audit-H8-reach.test.js + the playthrough lane.
 *
 * Static only: scenario + route fixtures + committed decoders. No VM, no
 * session, no browser. Never invents a bar, placement, or route option.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routepath', 'route-path.json'), 'utf8'));
const ROUTE_TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const SCENARIO = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));

function funcIns(sceneId, chunkId) {
  const rec = SCENARIO.byScene.get(sceneId);
  const ch = rec.functions.chunks.find((c) => c.id === chunkId);
  assert.ok(ch, `scene ${sceneId} F${chunkId} present`);
  return decodeRoP4Function(ch.hex, { mapId: sceneId, chunkId });
}

function op80Targets(sceneId, chunkId) {
  return funcIns(sceneId, chunkId)
    .filter((o) => o.opcode === 80)
    .map((o) => ({ off: o.offset, target: o.operands[0] | (o.operands[1] << 8) }));
}

test('rop4 routepath: route 0 raw bytes carry one live branch (fixture offset row 0)', () => {
  const served = CONTENT.routeSelect[0];
  assert.deepEqual(served.raw, OWN.route0.csvRaw, 'served raw bytes match the pin');
  assert.deepEqual(served.entries[0], [1, 9, 20, 0, 0, 1]);
  assert.deepEqual(served.entries.slice(1), [null, null]);
  const row = ROUTE_TABLE.rows[0];
  assert.deepEqual(row.csvRaw, OWN.route0.csvRaw);
  assert.deepEqual(row.nativeRow, OWN.route0.nativeRow);
  // Transpose check on the count column only: T[0..2] = csv optKind bytes.
  assert.deepEqual(row.nativeRow.slice(0, 3),
    [row.csvRaw[0], row.csvRaw[6], row.csvRaw[12]]);
  assert.deepEqual(row.nativeRow.slice(0, 3), [1, -1, -1]);
  assert.equal(row.count, 1);
  assert.deepEqual(row.dst, [1]);
});

test('rop4 routepath: scene-28 F0 parks route 0 and nothing else', () => {
  const ins = funcIns(28, 0);
  const parks = ins.filter((o) => o.opcode === 41);
  assert.equal(parks.length, 1, 'scene-28 F0 holds exactly one op41 site');
  assert.equal(parks[0].offset, 30, 'op41[0] tail offset');
  assert.deepEqual([...parks[0].operands], [0]);
});

test('rop4 routepath: phantom dsts are bytes, not options (21/22 rows, 0 meaning-fewer)', () => {
  let rendered = 0;
  let dstBytes = 0;
  let phantomRows = 0;
  for (const r of ROUTE_TABLE.rows) {
    rendered += r.count;
    const live = [15, 16, 17].filter((k) => r.nativeRow[k] !== -1).length;
    dstBytes += live;
    // Count = live optKind bytes; every row's dst bytes are all non--1.
    assert.equal(r.count,
      [0, 1, 2].filter((k) => r.nativeRow[k] !== -1).length,
      `route ${r.id}: count re-derived from T[0..2]`);
    if (r.count < live) phantomRows += 1;
  }
  assert.equal(rendered, OWN.answerDomainRenderedBars);
  assert.equal(rendered, 29);
  assert.equal(dstBytes, OWN.corpusBarAudit.totalNonNullDstBytes);
  assert.equal(dstBytes, 66);
  assert.equal(phantomRows, OWN.corpusBarAudit.phantomDstRows);
  assert.equal(phantomRows, 21);
  assert.equal(OWN.corpusBarAudit.meaningFewer, 0);
  // Route 0's phantoms point at scene-28 C2/C3 targets (maps 4,5) — the same
  // rooms routes 1/2 reach natively. Even addressed, they lead to sibling
  // dead ends, never toward 46.
  assert.deepEqual(op80Targets(28, 3), [{ off: 83, target: 4 }]);
  assert.deepEqual(op80Targets(28, 5), [{ off: 97, target: 5 }]);
});

test('rop4 routepath: road to 51 is 46 F5, byte-verified at both ends', () => {
  const f6 = SCENARIO.byScene.get(51).functions.chunks.find((c) => c.id === 6);
  assert.deepEqual([...Buffer.from(f6.hex, 'hex').subarray(100, 107)],
    OWN.backwardChain.site51F6.bytes100to106);
  const ins = decodeRoP4Function(f6.hex, { mapId: 51, chunkId: 6 });
  assert.deepEqual([ins.find((o) => o.offset === 102).opcode,
    [...ins.find((o) => o.offset === 102).operands]], [26, []]);
  assert.deepEqual([ins.find((o) => o.offset === 103).opcode,
    [...ins.find((o) => o.offset === 103).operands]], [111, [12]]);
  // Sole op80 source -> 51 corpus-wide is 46 F5 @105.
  const sources = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const o of nodes) {
        if (o.opcode === 80 && (o.operands[0] | (o.operands[1] << 8)) === 51) {
          sources.push([SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys', rec.id, ch.id, o.offset]);
        }
      }
    }
  }
  assert.deepEqual(sources, [['scene', 46, 5, OWN.backwardChain.roadTo51.off]]);
});

test('rop4 routepath: six op80 sources reach 46; none meets the walk set', () => {
  const got = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const o of nodes) {
        if (o.opcode === 80 && (o.operands[0] | (o.operands[1] << 8)) === 46) {
          got.push(`${SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys'}${rec.id} F${ch.id}@${o.offset}`);
        }
      }
    }
  }
  const want = OWN.backwardChain.inboundTo46.map((e) =>
    `${e.from.startsWith('sys') ? 'sys' : 'scene'}${e.from.replace('sys', '').replace('scene', '')}@${e.off}`);
  assert.deepEqual(got.sort(), want.sort());
  assert.equal(got.length, 6);
  // The walk set {163,176,28,1} dispatches no edge to 46 or its sources:
  // scene-28 op80 tails are exactly {1,4,5} (F1/F3/F5); scene-1 op80 funcs
  // are exactly {F0,F30} per the sibling gate pin; 163's live exit is F25
  // -> 176 (single op80 carrier on the walk).
  assert.deepEqual(op80Targets(28, 1), [{ off: 87, target: 1 }]);
  for (const fid of [0, 2, 4]) {
    const tails = op80Targets(28, fid);
    assert.equal(tails.length, 0, `scene-28 F${fid} (route park) carries no op80 tail`);
  }
});

test('rop4 routepath: map-1 arrival is genuine, exit is the pinned gate', () => {
  // Arrival: route 0 bar 0 dispatches event 1 -> scene-28 C1 -> F1 -> map 1.
  assert.deepEqual(op80Targets(28, 1), [{ off: 87, target: 1 }]);
  // Exit shape re-derived (placement sweep itself stays sibling-owned):
  // F30 ends op80[22,0]; F45 ends op112[39,0,1].
  assert.deepEqual(op80Targets(1, 30), [{ off: OWN.map1.exit.f30Op80.off, target: 22 }]);
  const f45 = funcIns(1, 45);
  const w39 = f45.filter((o) => o.opcode === 112
    && (o.operands[0] | (o.operands[1] << 8)) === 39);
  assert.equal(w39.length, 1, 'exactly one event-39 write in scene-1 F45');
  assert.equal(w39[0].offset, 66);
  assert.equal(OWN.map1.exit.verdict, 'legitimate arrival, one-way trip in the shipped game');
});

test('rop4 routepath: what would let the walk reach 46 (deliverable list)', () => {
  // Firing ANY one of these six edges with its gate satisfied puts the walk
  // on scene 46; from there scene-46 C4 -> F5 -> 51 is the road. Gates:
  // - 25 F29 / 39 F0 / 53 F0 / 61 F23: far-chain scenes outside the 63-scene
  //   restated closure — no mapped inbound edge from the walk set (UNKNOWN
  //   roots beyond the second hop; not invented here).
  // - 48 F4 @93: nearest static touch (scene 0 F1 -> 48, both closure-held)
  //   but needs scene-48 C4, which has no dispatcher on the map: mapfile 26
  //   is 10 B exact-EOF with zero placements, scene 48 holds no op41 and no
  //   op35[4] site (F6 op35[1], F7 op35[2] only).
  // - sys347 F2 @129: system-bank edge, gated on op74 state (unaudited).
  // None is reachable by real input from {163,176,28,1} today.
  const f4 = funcIns(48, 4);
  assert.ok(f4.some((o) => o.opcode === 80
    && (o.operands[0] | (o.operands[1] << 8)) === 46), '48 F4 still ends op80[46]');
  assert.ok(!funcIns(48, 4).some((o) => o.opcode === 41), 'no route park in 48 F4');
  const op35sites = [];
  for (const ch of SCENARIO.byScene.get(48).functions.chunks) {
    for (const o of decodeRoP4Function(ch.hex, { mapId: 48, chunkId: ch.id })) {
      if (o.opcode === 35) op35sites.push([ch.id, ...o.operands]);
    }
  }
  assert.deepEqual(op35sites, [[6, 1], [7, 2]], 'scene 48 op35 sites are [1] and [2]: no op35[4] dispatches C4');
});
