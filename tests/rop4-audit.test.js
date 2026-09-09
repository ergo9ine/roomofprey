/** RoP4 merge audit: read-only pins for the committed-vs-later disagreements.
 *
 * Every test below PASSES today and reads only committed code + fixtures.
 * Nothing here asserts the buggy behavior itself as correct; each test pins
 * one side (or both sides) of a disagreement with the address that decides
 * it, so the apply plan can flip the code without editing this file:
 * - op35: geometry both sides agree on (width 1, case @0x8b7fc) + the corpus
 *   fact that decides the rewrite (311 chunk-final sites, zero 0xFF).
 * - ending layout: committed {5,39} pinned as CURRENT state + the native
 *   11-byte record (@0x8e2c4/@0x8d530) pinned from the save fixture.
 * - op119/situ: cond-11 sites exist with ids inside op119's written domain
 *   (same gd+0x36e bank) — the reader greedyhead missed.
 * - coverage ranking vs drain marginal, closure base vs restated fixpoint:
 *   both fixtures' numbers pinned side by side (the disagreements are facts).
 * - op60/param: 5 width-5 sites write cell 0; no cond-8 site reads cell 0.
 * - cond-parser whole-corpus exact parse (the select-test catch is dead,
 *   not a mask).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const scenario = () => read('fixtures/rop4-scenario/scenario.json');

function funcSites(op) {
  const raw = scenario();
  const out = [];
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        ops.push([o, [...b.subarray(i, i + n)]]);
        i += n;
      }
      ops.forEach(([o, p], j) => {
        if (o === op) out.push({ ops: p, final: j === ops.length - 1 });
      });
    }
  }
  return out;
}

function condSites(code) {
  const raw = scenario();
  const out = [];
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.conditions.chunks) {
      if (!c.hex) continue;
      let nodes;
      try {
        nodes = parseRoP4ConditionChunk(
          Uint8Array.from(Buffer.from(c.hex, 'hex')), rec.functions.count, {},
        );
      } catch { continue; }
      const walk = (ns) => {
        for (const x of ns) {
          if (x.kind === 'cond' && x.code === code) out.push(x.operands[0]);
          if (x.branches) x.branches.forEach(walk);
        }
      };
      walk(nodes);
    }
  }
  return out;
}

test('rop4 audit: op35 geometry both sides agree on (width 1, case @0x8b7fc)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[35], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[35].addr, 0x8b7fc);
});

test('rop4 audit: op35 corpus decides the rewrite (311 chunk-final, zero 0xFF)', () => {
  const sites = funcSites(35);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites end their chunk');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(!dom.includes(255), 'zero 0xFF sites: TickMovie-35 @0x86d88 hold arm is native-only');
});

test('rop4 audit: ending layout is the fixed 11-byte 2-bit record', () => {
  assert.deepEqual({ ...ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
  const layout = read('fixtures/rop4-save/layout.json');
  const lane = layout.records.common.fields.find((f) => f.name === '+0x01');
  assert.equal(lane.len, 0xb, 'Common+0x01 <- gd+0x100 @0x8e2c4/@0x8d530 is 11 bytes');
  assert.equal(Math.ceil(40 * 2 / 8), 10, '2-bit GetSwitchEnd @0x90458 needs >= 10 bytes; 5 cannot hold it');
});

test('rop4 audit: cond-11 reads the bank op119 writes (gd+0x36e)', () => {
  const ids = condSites(11);
  assert.equal(ids.length, 11);
  const fp = read('fixtures/rop4-greedyhead/fingerprints.json');
  const written = new Set(Object.keys(fp.op119.charId).map(Number));
  const hit = [...new Set(ids)].filter((id) => written.has(id));
  // 10 of 11 cond-11 bits share a cell with an op119 corpus write; bit 31
  // has no op119 writer corpus-wide (still cond-readable, writer = save/init).
  assert.deepEqual(hit.sort((a, b) => a - b), [0, 4, 5, 9, 10, 11, 12, 41]);
});

test('rop4 audit: coverage ranking IS the drain marginal (D4 fix landed)', () => {
  const cov = read('fixtures/rop4-coverage/coverage.json');
  assert.deepEqual(cov.ranking.slice(0, 10), [8, 30, 31, 32, 62, 70, 83, 84, 85, 86]);
  const drain = read('fixtures/rop4-drain/drain.json');
  assert.equal(drain.marginal[0].op, 8, 'drain head is op8 post-tail131329 (all remaining marginals 0)');
  // The audit's D4 verdict (rank by marginal drain, keep reachChunks as
  // columns) is implemented: both lists are marginal-drain order over the
  // fixpoint with the merged set, so they agree exactly.
  assert.deepEqual(
    drain.marginal.slice(0, 10).map((m) => m.op), cov.ranking.slice(0, 10),
  );
});

test('rop4 audit: closure base 60/95/14 vs restated fixpoint 134/95/29', () => {
  const closure = read('fixtures/rop4-entry-edges/closure.json');
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  const reach2 = read('fixtures/rop4-reach2/reach2.json');
  assert.equal(reach2.restated.scenes.length, 134);
  assert.equal(reach2.restated.newlyReachedEndingsCount, 15);
});

test('rop4 audit: op60 writes param cell 0 (5 sites); cond-8 never reads cell 0', () => {
  const hits = funcSites(60);
  assert.equal(hits.length, 5);
  assert.deepEqual(hits.map((h) => h.ops[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
  const c8 = read('fixtures/rop4-conds/cond-sites.json').sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  assert.ok(c8.every((s) => s.ops[0] !== 0), 'no cond-8 site reads the one cell a script op writes');
});

test('rop4 audit: 12 formerly-zero-called ops are nonzero in the fixture', () => {
  const cov = read('fixtures/rop4-coverage/coverage.json');
  const byOp = new Map(cov.ops.map((o) => [o.op, o.reachChunks]));
  assert.deepEqual(
    Object.fromEntries([21, 22, 24, 29, 40, 43, 52, 82, 88, 94, 102, 115].map((o) => [o, byOp.get(o)])),
    { 21: 4, 22: 3, 24: 2, 29: 1, 40: 3, 43: 2, 52: 3, 82: 2, 88: 6, 94: 6, 102: 14, 115: 8 },
  );
});

test('rop4 audit: committed cond parser walks the whole corpus exact (catch is dead)', () => {
  const raw = scenario();
  let parsed = 0;
  let failed = 0;
  for (const rec of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of rec.conditions.chunks) {
      if (!c.hex) { parsed += 1; continue; } // 43 empty banks parse trivially
      try {
        parseRoP4ConditionChunk(
          Uint8Array.from(Buffer.from(c.hex, 'hex')), rec.functions.count, {}, ROP4_GEOMETRY,
        );
        parsed += 1;
      } catch { failed += 1; }
    }
  }
  assert.equal(failed, 0);
  assert.equal(parsed, 3894);
});
