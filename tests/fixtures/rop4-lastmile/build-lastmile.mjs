/** RoP4 lastmile census builder (owns its output dir only).
 *
 * Reads (never writes): src/game/rop4/opcode.js (widths — NOT re-derived),
 * tests/fixtures/rop4-scenario/scenario.json, rop4-reach2/reach2.json,
 * rop4-verdicts/gap-verdicts.json, rop4-endings/endings.json,
 * rop4-coverage/coverage.json.
 * Writes: tests/fixtures/rop4-lastmile/{six-sites,lastmile-measure}.json.
 *
 * Usage: node tests/fixtures/rop4-lastmile/build-lastmile.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/domain/opcode.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const OUT = path.join(ROOT, 'tests', 'fixtures', 'rop4-lastmile');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const W = [...FUNCTION_WIDTHS_ROP4];
const SIX = [18, 20, 63, 64, 115, 120];

function decodeOps(hex) {
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    const w = W[op];
    ops.push({ op, argv: [...b.slice(i, i + w)] });
    i += w;
  }
  return ops;
}

const scenario = read('tests/fixtures/rop4-scenario/scenario.json');
const reach2 = read('tests/fixtures/rop4-reach2/reach2.json');
const verdicts = read('tests/fixtures/rop4-verdicts/gap-verdicts.json');
const endings = read('tests/fixtures/rop4-endings/endings.json');
const coverage = read('tests/fixtures/rop4-coverage/coverage.json');

// ---- 1. six-op census across ALL chunks (scene + bank) ----
const sites = {};
for (const op of SIX) sites[op] = { count: 0, domains: [], rows: [] };
const coChunk = { has18: 0, has20: 0, both: 0, only18: 0, only20: 0 };
const allChunks = []; // {key, host:{kind,id}, ops:[{op,argv}]}

function walkChunks(records, kind, idOf) {
  for (const rec of records) {
    const id = idOf(rec);
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const ops = decodeOps(c.hex);
      const key = `${kind}:${id}:F${c.id}`;
      allChunks.push({ key, kind, id, fid: c.id, ops });
      const set = new Set(ops.map((o) => o.op));
      if (set.has(18) || set.has(20)) {
        if (set.has(18)) coChunk.has18 += 1;
        if (set.has(20)) coChunk.has20 += 1;
        if (set.has(18) && set.has(20)) coChunk.both += 1;
        else if (set.has(18)) coChunk.only18 += 1;
        else coChunk.only20 += 1;
      }
      for (const o of ops) {
        if (!sites[o.op]) continue;
        sites[o.op].count += 1;
        sites[o.op].rows.push({ key, argv: o.argv });
      }
    }
  }
}
walkChunks(scenario.scenes, 'scene', (r) => r.id);
walkChunks(scenario.systemBanks, 'bank', (r) => r.assetId);

for (const op of SIX) {
  const w = W[op];
  const per = [];
  for (let k = 0; k < w; k += 1) per.push(new Set());
  for (const r of sites[op].rows) r.argv.forEach((v, k) => per[k].add(v));
  sites[op].width = w;
  sites[op].domains = per.map((s) => [...s].sort((a, b) => a - b));
  // keep rows small: unique argv combos with example keys
  const combos = new Map();
  for (const r of sites[op].rows) {
    const k = r.argv.join(',');
    if (!combos.has(k)) combos.set(k, { argv: r.argv, examples: [] });
    if (combos.get(k).examples.length < 4) combos.get(k).examples.push(r.key);
  }
  sites[op].combos = [...combos.values()].map((c) => ({
    argv: c.argv, n: sites[op].rows.filter((r) => r.argv.join(',') === c.argv.join(',')).length,
    examples: c.examples,
  }));
  delete sites[op].rows;
}

// ---- 2. reachability sets (committed fixtures) ----
const reachScenes = new Set([...reach2.restated.scenes, ...verdicts.fixpoint.newScenes]);
const reachBanks = new Set();
{
  // reach2 base banks live in entry-edges closure; reconstruct from fixture if present
  try {
    const closure = read('tests/fixtures/rop4-entry-edges/closure.json');
    for (const b of closure.banks) reachBanks.add(b);
  } catch { /* fall through */ }
  for (const b of verdicts.fixpoint.newBanks) reachBanks.add(b);
}

// ending id per scene (from endings.json: find field mapping)
let endingByScene = {};
{
  const e = endings;
  // probe shape once; store raw keys for the test to assert
  endingByScene = { __keys: Object.keys(e).slice(0, 20) };
}

// ---- 3. drain measure under three op sets ----
const committed = new Set(coverage.implementedOps);
const pending = new Set([6, 36, 39, 41, 42, 45, 48, 50, 51, 52, 53, 54, 68, 81, 93, 103, 118, 119]);
const mine = new Set([18, 20, 64, 115, 120]); // 63 already committed
const haveCommitted = new Set(committed);
const havePending = new Set([...committed, ...pending]);
const haveAll = new Set([...committed, ...pending, ...mine]);

const blockers = (chunk, have) => [...new Set(chunk.ops.map((o) => o.op).filter((o) => !have.has(o)))].sort((a, b) => a - b);

function chunkReport(key) {
  const c = allChunks.find((x) => x.key === key);
  if (!c) return { key, missing: true };
  return {
    key,
    ops: [...new Set(c.ops.map((o) => o.op))].sort((a, b) => a - b),
    committed: blockers(c, haveCommitted),
    pending: blockers(c, havePending),
    all: blockers(c, haveAll),
  };
}

const targets = ['scene:23:F1', 'scene:60:F12', 'scene:154:F2'];
const targetReports = targets.map(chunkReport);

// all op111 chunks: reachable + draining under haveAll?
const op111 = allChunks.filter((c) => c.ops.some((o) => o.op === 111));
function hostReachable(c) {
  return c.kind === 'scene' ? reachScenes.has(c.id) : reachBanks.has(c.id);
}
const op111Both = op111
  .filter((c) => hostReachable(c) && blockers(c, haveAll).length === 0)
  .map((c) => c.key)
  .sort();
const op111ReachDrainPending = op111
  .filter((c) => hostReachable(c) && blockers(c, havePending).length === 0)
  .map((c) => c.key)
  .sort();
// per-target-scene op111 chunks (all chunks in scenes 23/60/154 containing op111)
const sceneOp111 = {};
for (const s of [23, 60, 154]) {
  sceneOp111[s] = allChunks
    .filter((c) => c.kind === 'scene' && c.id === s && c.ops.some((o) => o.op === 111))
    .map((c) => ({ key: c.key, committed: blockers(c, haveCommitted), pending: blockers(c, havePending), all: blockers(c, haveAll) }));
}

const measure = {
  note: `lastmile drain-vs-reach. have sets: committed(${committed.size}, lastmile five landed) / +pending(${pending.size} ops, all absorbed into committed) / +mine(18,20,64,115,120 landed; 63 already committed). Re-based post-landing: every target drains under committed; the pre-landing 51+18+mine measurement stands in .analysis/rop4/spec-scene/lastmile.md §6.`,
  counts: {
    reachScenes: reachScenes.size, reachBanks: reachBanks.size,
    chunks: allChunks.length, op111: op111.length,
  },
  reachScenesIncludes: [23, 60, 154].map((s) => [s, reachScenes.has(s)]),
  targets: targetReports,
  sceneOp111,
  op111BothAll: op111Both,
  op111BothPending: op111ReachDrainPending,
  coChunk,
  endingsProbe: endingByScene,
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'six-sites.json'), `${JSON.stringify({ note: 'corpus census for ops 18/20/63/64/115/120 (widths from opcode.js, not re-derived).', sites }, null, 2)}\n`);
fs.writeFileSync(path.join(OUT, 'lastmile-measure.json'), `${JSON.stringify(measure, null, 2)}\n`);
console.log('wrote', OUT);
console.log('reach scenes/banks:', reachScenes.size, reachBanks.size, '(banks need closure.json check)');
console.log('targets:', JSON.stringify(targetReports, null, 1).slice(0, 1500));
console.log('sceneOp111:', JSON.stringify(sceneOp111, null, 1).slice(0, 2000));
console.log('op111BothAll:', JSON.stringify(op111Both).slice(0, 800));
