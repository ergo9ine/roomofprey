// RoP4 reachability REFLOW: every reach number recomputed with the
// QTE-verdict dispatch edge class included.
//
// Owns: this file + tests/fixtures/rop4-reachreflow/ (reflow.mjs producer,
// reflow.json product). Reads only: src/game/rop4/*,
// tests/fixtures/rop4-{scenario,graph,routeselect,reach2,verdicts,drain,endings,entry-edges}/,
// .analysis/rop4/**. No browser, no sweeps, no src/ writes, no VM diff,
// no image access. Regenerate: node tests/fixtures/rop4-reachreflow/reflow.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = JSON.parse(read('tests/fixtures/rop4-reachreflow/reflow.json'));
const gaps = JSON.parse(read('tests/fixtures/rop4-verdicts/gap-verdicts.json'));
const reach2 = JSON.parse(read('tests/fixtures/rop4-reach2/reach2.json'));
const entryClosure = JSON.parse(read('tests/fixtures/rop4-entry-edges/closure.json'));
const routeClosure = JSON.parse(read('tests/fixtures/rop4-routeselect/closure.json'));
const scenario = loadRoP4Scenario(JSON.parse(read('tests/fixtures/rop4-scenario/scenario.json')));
const W = FUNCTION_WIDTHS_ROP4;

function funcOps(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0; const list = [];
    while (i < b.length) {
      const o = b[i++]; const n = W[o]; if (n === undefined) break;
      const p = [...b.subarray(i, i + n)]; i += n; list.push([o, p]);
    }
    list.forEach(([o, p]) => { if (o === want) out.push({ chunk: c.id, ops: p }); });
  }
  return out;
}

// Q1: the committed 153/107/32 verdict model ALREADY encodes
// verdict-dispatches-cond (same native chain the audit settled:
// @0x8b6e4 pair, @0x8ad98 dispatch, @0x88eb8/@0xa0010/@0x9fa74 sink).
test('rop4 reachreflow: reflow reproduces the committed verdict fixpoint 153/107/32', () => {
  assert.equal(RF.closures.C_verdictUnion.scenes, 153);
  assert.equal(RF.closures.C_verdictUnion.banks, 107);
  assert.equal(RF.closures.C_verdictUnion.endingsHit, 32);
  assert.equal(gaps.fixpoint.scenes, 153);
  assert.equal(gaps.fixpoint.banks, 107);
  assert.equal(gaps.fixpoint.endingScenesHit, 32);
  assert.deepEqual(RF.sets.C_minus_B_scenes, gaps.fixpoint.newScenes);
});

// Q1 corollary: the verdict model's producer (tests/rop4-verdicts.test.js
// buildFixpoint(true)) pushes every op38 site's {da,db} through the same
// resolveEvtIdx + op80Of path as op35/op41/op34. WIN-only suffices.
test('rop4 reachreflow: WIN verdicts carry the whole fixpoint; LOSE adds nothing', () => {
  assert.deepEqual(RF.closures.D_winOnly, RF.closures.C_verdictUnion);
  assert.deepEqual(
    [RF.closures.E_loseOnly.scenes, RF.closures.E_loseOnly.banks, RF.closures.E_loseOnly.endingsHit],
    [134, 95, 29],
  );
});

// Discrepancy: 63/103/14 is the stale one-round number, 60/95/14 the live base.
test('rop4 reachreflow: 63/103/14 stale, 60/95/14 live (settled from producers)', () => {
  assert.equal(RF.closures.A_base.scenes, entryClosure.sceneCount);
  assert.equal(RF.closures.A_base.banks, entryClosure.bankCount);
  assert.equal(RF.closures.A_base.endingsHit, entryClosure.endingHitCount);
  assert.equal(routeClosure.restated.sceneCount, 63);
  assert.equal(routeClosure.restated.bankCount, 103);
  assert.equal(RF.discrepancy.restatedSubsetOfFixpoint, true);
  assert.deepEqual(RF.discrepancy.restatedMissing, []);
  assert.deepEqual(RF.discrepancy.newBankAssetsInBase, [348, 349, 373, 380, 455, 457, 460, 465]);
  assert.deepEqual(RF.closures.B_static, { scenes: 134, banks: 95, endingsHit: 29 });
});

// The map-1 exit, cited end to end from live bytes (not from prose).
test('rop4 reachreflow: map-1 exit dispatch cited (s1 F44 win -> C27 -> F45 -> flag39 -> C11/F30 -> 22)', () => {
  const s1 = scenario.byScene.get(1);
  assert.deepEqual(funcOps(s1, 38).filter((s) => s.chunk === 44).map((s) => s.ops), [[80, 48, 1, 3, 27, 28]]);
  assert.equal(s1.conditions.chunks.find((c) => c.id === 27).hex, '2d');
  assert.deepEqual(condFuncRefs(s1, 27).map((r) => r.func), [45]);
  assert.deepEqual(funcOps(s1, 112).filter((s) => s.chunk === 45).map((s) => s.ops), [[39, 0, 1]]);
  assert.equal(resolveEvtIdx(s1, 27).status, 'chunk');
  const edge = RF.flagEdges.evidence.find((e) => e.from === 1);
  assert.deepEqual(edge, {
    from: 1, verdict: 'win F44 -> C27', writer: 'F45 op112[39]', reader: 'C11', to: 22, kind: 'scene',
  });
});

// Recomputation: flag-chained verdict closure moves NO scene/bank/ending count.
test('rop4 reachreflow: corrected closure is 153/107/32 — flag chaining adds 41 edges, 0 counts', () => {
  assert.deepEqual(RF.closures.G_flagchain, RF.closures.C_verdictUnion);
  assert.deepEqual(RF.sets.G_minus_C_scenes, []);
  assert.deepEqual(RF.sets.G_minus_C_banks, []);
  assert.ok(RF.flagEdges.count > 0, 'flag-chained verdict edges exist and are cited');
  for (const e of RF.flagEdges.evidence) {
    assert.ok(e.verdict && e.writer && e.reader && Number.isInteger(e.to), 'every new edge cites its dispatch');
  }
});

// The question that matters: 36 of 40 endings reachable in the purchased state.
test('rop4 reachreflow: 36/40 endings reachable AND draining purchased; 22,23,24,25 dark', () => {
  const reach = RF.endingsPurchased.filter((r) => r.reachSites > 0);
  const draining = RF.endingsPurchased.filter((r) => r.drainSites > 0);
  assert.equal(reach.length, 36);
  assert.equal(draining.length, 36);
  assert.deepEqual(
    RF.endingsPurchased.filter((r) => r.reachSites === 0).map((r) => r.ending),
    [22, 23, 24, 25],
  );
  // Verdicts rescue exactly endings 6, 13, 31 (one WIN each).
  for (const id of [6, 13, 31]) {
    assert.ok(RF.endingsPurchased.find((r) => r.ending === id).reachSites > 0, `ending ${id} rescued`);
  }
  // Free state reaches 22/40 (0..21); the purchased delta is 14 endings.
  assert.equal(RF.endingsFree.filter((r) => r.reachSites > 0).length, 22);
  assert.deepEqual(RF.endingsFree.filter((r) => r.reachSites > 0).map((r) => r.ending),
    [...Array(22).keys()]);
});

// Tallies that do not move (reachability-independent) stay pinned.
test('rop4 reachreflow: census, op111 sites and drain totals do not move', () => {
  assert.equal(RF.tallies.op111sites, 124);
  assert.equal(RF.tallies.op38sites, 125);
  assert.equal(RF.tallies.op35sites, 311);
  assert.equal(RF.drainUnderG.s111, 50);
  assert.equal(RF.drainUnderG.s111d, 50);
  assert.equal(RF.drainUnderG.b111, 74);
  assert.equal(RF.drainUnderG.b111d, 74);
  void reach2;
});
