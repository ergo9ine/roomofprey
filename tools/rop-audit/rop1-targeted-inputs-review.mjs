#!/usr/bin/env node
// Authored residual-guard stimuli: permute earned puzzle pieces, take them
// back by inspection, or omit the optional first conversation. No state edits.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { inputOnlyPlan } from './rop1-route-variants-review.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), sha = b => createHash('sha256').update(b).digest('hex');
export function targetedPlans(plans) {
  const base = inputOnlyPlan(plans.get(15)), out = [], placementNumbers = [275, 276, 277];
  assert.deepEqual(placementNumbers.map(n => base.find(s => s.n === n).action), [{ inspect: 4, use: 60 }, { inspect: 5, use: 67 }, { inspect: 6, use: 68 }]);
  assert.ok(placementNumbers.every(n => base.find(s => s.n === n).mapId === 32));
  for (const first of [60, 67, 68]) for (const second of [60, 67, 68].filter(x => x !== first)) {
    const items = [first, second, [60, 67, 68].find(x => x !== first && x !== second)];
    for (const retrieve of [null, 0, 1, 2]) {
      const plan = structuredClone(base);
      placementNumbers.forEach((n, index) => { plan.find(s => s.n === n).action.use = items[index]; });
      if (retrieve !== null) {
        const index = plan.findIndex(s => s.n === placementNumbers[retrieve]), p = plan[index];
        plan.splice(index + 1, 0, { n: `${p.n}-clear`, mapId: 32, action: { clear: true } },
          { n: `${p.n}-retrieve`, mapId: 32, world: structuredClone(p.world), action: { inspect: p.action.inspect } });
      }
      out.push({ name: `map32-place-${items.join('-')}-retrieve-${retrieve ?? 'none'}`, ending: 15, plan });
    }
  }
  for (const ending of [1, 10]) {
    const n = ending === 1 ? 127 : 142, plan = inputOnlyPlan(plans.get(ending)), index = plan.findIndex(s => s.n === n);
    assert.equal(plan[index].mapId, 21); assert.deepEqual(plan[index].action, { inspect: 5 });
    plan.splice(index, 1); out.push({ name: `map21-omit-first-conversation-ending${ending}`, ending, plan });
  }
  {
    const plan = structuredClone(base.filter(s => s.n <= 277)), lever = base.find(s => s.n === 278), part = base.find(s => s.n === 275);
    const clear = n => ({ n, mapId: 32, action: { clear: true } });
    plan.push(clear('lever-clear'), { n: 'lever-inspect', mapId: 32, world: lever.world, action: { inspect: 7 } },
      clear('part-clear'), { n: 'part-retrieve', mapId: 32, world: part.world, action: { inspect: 4 } },
      { n: 'lever-retry', mapId: 32, world: lever.world, action: { inspect: 7, use: 52 } },
      clear('lever-final-clear'), { n: 'lever-final-inspect', mapId: 32, world: lever.world, action: { inspect: 7 } });
    out.push({ name: 'map32-observe-then-remove-piece-and-retry', ending: 15, plan });
  }
  {
    const plan = inputOnlyPlan(plans.get(17)).filter(s => s.n <= 316), last = plan.at(-1);
    assert.equal(last.mapId, 50); assert.equal(last.n, 316); assert.equal(last.action.choice, 1);
    last.action.choice = 0; last.select.pick = 0;
    // Center of original map51 C0 zone2; the replay checks live hitTest and
    // actually owned item42 after the alternate choice, never event injection.
    plan.push({ n: 'maze-item-response', mapId: 51, world: { x: 12, y: 94 }, action: { inspect: 2, use: 42 } });
    out.push({ name: 'map51-alternate-choice-item-response', ending: 17, plan });
  }
  return out;
}
export async function reviewTargetedInputs(root, baseline) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  const base = JSON.parse(readFileSync(baseline)), valid = new Map(corpus.sites.map(i => [JSON.stringify(i), i]));
  assert.equal(base.original_map_digest, corpus.raw_map_digest); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  const missing = new Set(base.unexecuted_sites.map(i => JSON.stringify(i))); assert.equal(missing.size, base.summary.remaining_unexecuted);
  assert.equal(missing.size, base.unexecuted_sites.length); assert.ok([...missing].every(k => valid.has(k)));
  for (const id of [1, 10, 15, 17]) assert.equal(replayEnding(m, corpus, id, plans.get(id), prefix).review, null, 'Baseline plan must pass');
  const rows = [], witnesses = [], observed = new Map(); let actions = 0;
  for (const input of targetedPlans(plans)) {
    const r = replayEnding(m, corpus, input.ending, input.plan, prefix), fresh = [];
    for (const ins of r.executed) { const key = JSON.stringify(ins); assert.ok(valid.has(key)); observed.set(key, ins); if (missing.delete(key)) fresh.push(ins); }
    const row = { name: input.name, ending_plan: input.ending, inputs_sha256: sha(JSON.stringify(input.plan)), actions: r.rows.length,
      stop: r.review, terminal: r.terminal, trace_sha256: sha(JSON.stringify(r.executed)),
      outcome: r.review ? 'CONTINUATION_STOP_REQUIRES_REVIEW' : 'ORIGINAL_TARGET_REACHED' };
    rows.push(row); actions += r.rows.length;
    if (fresh.length) witnesses.push({ ...row, new_sites: fresh, input_trace: r.rows.map(s => ({ phase: s.phase, n: s.n, input: s.input, after: s.after })) });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { source_baseline: base.source_fingerprint, baseline_sha256: sha(readFileSync(baseline)), original_map_digest: corpus.raw_map_digest,
    catalog_context: m.catalogContext,
    input_sha256: Object.fromEntries(inputs), rows, witnesses, observed_sites: [...observed.values()], unexecuted_sites: [...missing].map(k => valid.get(k)),
    summary: { scenarios: rows.length, acquired_actions: actions, continuation_stops: rows.filter(r => r.stop).length,
      previous_unexecuted: base.unexecuted_sites.length, newly_executed: base.unexecuted_sites.length - missing.size,
      remaining_unexecuted: missing.size, observed_sites: observed.size, corpus: corpus.instructions },
    not_checked: ['Maintained input plans plus 28 declared input variations, not all possible action sequences',
      'No inventory/flag/map writes; second cycle is unlocked by the unchanged fresh ending1 prefix',
      'Different endings and blocked continuations retain their stop records, not a pass or defect verdict',
      'No original ARM route, actual painting/audio or OS schedule comparison'] };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, baseline = resolve(HERE, '../../docs/rop1-earned-actions-evidence-2026-09-23.json');
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--baseline'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const value = resolve(args[++i]); if (k === '--root') root = value; else if (k === '--output') output = value; else baseline = value; }
  assert.ok(output && !existsSync(output)); const before = fingerprint(root), runner = runnerDigest(), started = performance.now();
  const review = await reviewTargetedInputs(root, baseline), after = fingerprint(root), runnerAfter = runnerDigest();
  const sealed = before.fingerprint === after.fingerprint && before.fingerprint === review.source_baseline && runner === runnerAfter && review.baseline_sha256 === sha(readFileSync(baseline));
  const result = { schema_version: 1, pack: 1, audit_kind: 'targeted-earned-input-permutations', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_TARGETED_REPLAYS_RECORDED' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_sha256_before: runner, runner_sha256_after: runnerAfter, ...review, duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }));
  process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
