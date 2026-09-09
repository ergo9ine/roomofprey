#!/usr/bin/env node
// New-game INPUT variations, not transplanted inventory/flags or native parity.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = b => createHash('sha256').update(b).digest('hex');
export function inputOnlyPlan(plan, variation = null) {
  assert.ok(Array.isArray(plan) && plan.length);
  const result = plan.map(step => {
    const out = { n: step.n, mapId: step.mapId, action: structuredClone(step.action) };
    if (step.world) out.world = structuredClone(step.world);
    if (step.select) out.select = structuredClone(step.select);
    // This remains an input synchronization assertion, not a parity oracle.
    if (step.wait === 'select') out.wait = 'select';
    return out;
  });
  if (variation === null) return result;
  const matches = result.filter(s => s.n === variation.n);
  assert.equal(matches.length, 1, 'Variation must name one maintained input');
  const step = matches[0];
  if (variation.kind === 'choice') {
    assert.ok(Number.isInteger(step.action.choice) && Array.isArray(step.select?.labels));
    assert.ok(Number.isInteger(variation.pick) && variation.pick >= 0 && variation.pick < step.select.labels.length);
    assert.notEqual(variation.pick, step.action.choice);
    step.action.choice = variation.pick; step.select.pick = variation.pick;
  } else {
    assert.equal(variation.kind, 'omit-acquisition');
    assert.ok(Number.isInteger(step.action.inspect), 'Only a real inspection input may be omitted');
    result.splice(result.indexOf(step), 1);
  }
  return result;
}
export function routeVariations(id, plan, baselineReplay) {
  assert.equal(baselineReplay.review, null, 'Strict source plan must replay first');
  const phase = [0, 1, 8].includes(id) ? 'first-cycle' : 'second-cycle', variants = [];
  for (const step of plan) if (Number.isInteger(step.action.choice)) {
    assert.ok(Array.isArray(step.select?.labels));
    for (let pick = 0; pick < step.select.labels.length; pick++) if (pick !== step.action.choice)
      variants.push({ kind: 'choice', n: step.n, map: step.mapId, pick });
  }
  for (const row of baselineReplay.rows.filter(r => r.phase === phase)) {
    if (!Number.isInteger(row.input.inspect) || row.before.map !== row.after.map) continue;
    const gained = row.after.inventory.filter(item => !row.before.inventory.includes(item));
    if (gained.length) variants.push({ kind: 'omit-acquisition', n: row.n, map: row.before.map, gained });
  }
  return variants;
}
export async function reviewRouteVariants(root, { baseline, ids = Array.from({ length: 18 }, (_, i) => i), progress = () => {} } = {}) {
  assert.ok(ids.length && new Set(ids).size === ids.length && ids.every(id => Number.isInteger(id) && id >= 0 && id < 18));
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  const base = JSON.parse(readFileSync(baseline)), valid = new Map(corpus.sites.map(i => [JSON.stringify(i), i]));
  assert.equal(base.original_map_digest, corpus.raw_map_digest); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  const missing = new Set(base.unexecuted_sites.map(i => JSON.stringify(i)));
  assert.equal(missing.size, base.summary.remaining_unexecuted); assert.equal(missing.size, base.unexecuted_sites.length);
  assert.ok([...missing].every(k => valid.has(k)));
  const rows = [], witnesses = [], observed = new Map(), baselineRoutes = [], digest = createHash('sha256');
  let actions = 0;
  for (const id of ids) {
    const plan = plans.get(id), original = replayEnding(m, corpus, id, plan, prefix);
    assert.equal(original.review, null, `Baseline ending ${id}`);
    // Relaxing historical regression tuples must not change normal input flow.
    const control = replayEnding(m, corpus, id, inputOnlyPlan(plan), prefix);
    assert.equal(control.review, null, `Input-only control ending ${id}`);
    assert.deepEqual(control.terminal, original.terminal); assert.deepEqual(control.executed, original.executed);
    baselineRoutes.push({ id, actions: original.rows.length, input_only_control: 'SAME_TRACE' });
    const variations = routeVariations(id, plan, original);
    for (const variation of variations) {
      const variedPlan = inputOnlyPlan(plan, variation), replay = replayEnding(m, corpus, id, variedPlan, prefix), fresh = [];
      for (const ins of replay.executed) {
        const key = JSON.stringify(ins); assert.ok(valid.has(key)); observed.set(key, ins);
        if (missing.delete(key)) fresh.push(ins);
      }
      // A divergent route need not accept the rest of the old plan. Every stop
      // is retained for review; neither a stopped plan nor a reached ending is
      // evidence of native equivalence or arbitrary-input closure.
      const row = { ending_plan: id, variation, actions: replay.rows.length,
        outcome: replay.review ? 'CONTINUATION_STOP_REQUIRES_REVIEW' : 'ORIGINAL_TARGET_REACHED',
        stop: replay.review, terminal: replay.terminal, profile: replay.profile,
        trace_sha256: sha(JSON.stringify(replay.executed)), inputs_sha256: sha(JSON.stringify(variedPlan)) };
      rows.push(row); actions += replay.rows.length; digest.update(JSON.stringify(row) + '\n');
      if (fresh.length) witnesses.push({ ...row, new_sites: fresh, input_trace: replay.rows.map(r => ({ phase: r.phase, n: r.n, input: r.input, after: r.after })) });
    }
    progress({ ending: id, variations: variations.length, actions, newly_executed: base.unexecuted_sites.length - missing.size });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { source_baseline: base.source_fingerprint, baseline_sha256: sha(readFileSync(baseline)), original_map_digest: corpus.raw_map_digest,
    catalog_context: m.catalogContext,
    input_sha256: Object.fromEntries(inputs), baseline_routes: baselineRoutes,
    summary: { ending_plans: ids.length, variants: rows.length, acquired_actions: actions,
      original_target_reached: rows.filter(r => !r.stop).length, continuation_stops: rows.filter(r => r.stop).length,
      previous_unexecuted: base.unexecuted_sites.length, newly_executed: base.unexecuted_sites.length - missing.size,
      remaining_unexecuted: missing.size, observed_sites: observed.size, corpus: corpus.instructions },
    action_trace_sha256: digest.digest('hex'), rows, witnesses, observed_sites: [...observed.values()], unexecuted_sites: [...missing].map(k => valid.get(k)),
    not_checked: ['One changed explicit choice or omitted acquisition input per maintained plan; not all action sequences',
      'Inventory, quests and clear count are earned from new-game inputs, including the unchanged real ending1 prefix for second cycles',
      'Historical inventory/destination expectations are removed in variants; map, ownership, hotspot, choice and select-synchronization guards remain',
      'Every continuation stop is retained, not silently treated as a pass, unreachable branch or game defect',
      'Unscheduled choices still use the underlying route runner default0; physical time, painting and OS inputs remain outside this model runner',
      'Original-byte command locations validate coverage only; native instruction/side-effect parity is a separate lane'] };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, baseline = resolve(HERE, '../../docs/rop1-earned-actions-evidence-2026-09-23.json'), ids;
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--baseline', '--ids'].includes(k) && !flags.has(k), 'Unknown/duplicate flag'); flags.add(k);
    assert.ok(args[i + 1] && !args[i + 1].startsWith('--')); const value = args[++i];
    if (k === '--root') root = resolve(value); else if (k === '--output') output = resolve(value); else if (k === '--baseline') baseline = resolve(value);
    else { assert.match(value, /^\d+(,\d+)*$/); ids = value.split(',').map(Number); }
  }
  assert.ok(output && !existsSync(output));
  const before = fingerprint(root), runner = runnerDigest(), baseSha = sha(readFileSync(baseline)), started = performance.now();
  const review = await reviewRouteVariants(root, { baseline, ids, progress: r => console.log(JSON.stringify(r)) });
  const after = fingerprint(root), runnerAfter = runnerDigest();
  const sealed = before.fingerprint === after.fingerprint && before.fingerprint === review.source_baseline && runner === runnerAfter && baseSha === sha(readFileSync(baseline));
  const result = { schema_version: 1, pack: 1, audit_kind: 'fresh-input-single-choice-or-acquisition-variation', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_VARIANT_REPLAYS_RECORDED' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_sha256_before: runner, runner_sha256_after: runnerAfter, ...review, duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }));
  process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
