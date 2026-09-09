#!/usr/bin/env node
// Fail-closed union of original-byte MODEL sites. Native predicate results
// are retained in a separate lane and never inflate instruction coverage.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), sha = b => createHash('sha256').update(b).digest('hex');
const countBy = (items, field) => Object.fromEntries([...new Set(items.map(i => i[field]))].sort((a, b) => a - b).map(value => [value, items.filter(i => i[field] === value).length]));
const setEqual = (a, b) => a.size === b.size && [...a].every(k => b.has(k));
export function unionModelSites(corpus, base, reports) {
  assert.equal(base.full_pack_parity, 'NOT_PROVEN'); assert.equal(base.original_map_digest, corpus.raw_map_digest);
  assert.ok(reports.length, 'No model reports');
  const valid = new Map(corpus.sites.map(i => [JSON.stringify(i), i]));
  assert.equal(valid.size, corpus.instructions); assert.equal(valid.size, corpus.sites.length);
  assert.equal(base.summary.corpus, corpus.instructions);
  const initial = new Set(base.unexecuted_sites.map(i => JSON.stringify(i))), remaining = new Set(initial), addedByRun = [];
  assert.equal(initial.size, base.unexecuted_sites.length); assert.equal(initial.size, base.summary.remaining_unexecuted);
  assert.equal(base.summary.executed + initial.size, corpus.instructions); assert.ok([...initial].every(k => valid.has(k)));
  for (const r of reports) {
    assert.equal(r.pack, 1); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
    assert.equal(r.source_before.fingerprint, base.source_fingerprint); assert.equal(r.source_after.fingerprint, base.source_fingerprint);
    assert.match(r.runner_sha256_before, /^[a-f0-9]{64}$/); assert.equal(r.runner_sha256_before, r.runner_sha256_after);
    assert.equal(r.original_map_digest, corpus.raw_map_digest); assert.equal(r.source_baseline, base.source_fingerprint);
    assert.ok(['earned-sequential-and-boundary-model-replay', 'fresh-input-single-choice-or-acquisition-variation', 'targeted-earned-input-permutations'].includes(r.audit_kind));
    assert.equal(r.failures?.length ?? 0, 0, 'Do not hide execution failures in an aggregate');
    if (r.audit_kind === 'earned-sequential-and-boundary-model-replay') {
      assert.ok(['INCOMPLETE', 'DECLARED_MODEL_DEPTH_REPLAYED'].includes(r.status));
      if (r.status === 'INCOMPLETE') assert.ok(r.cuts?.length > 0 && r.summary.declared_depth_exhausted === false, 'Incomplete results need an explicit search frontier');
      else assert.equal(r.summary.declared_depth_exhausted, true);
    } else assert.equal(r.status, r.audit_kind === 'targeted-earned-input-permutations' ? 'DECLARED_TARGETED_REPLAYS_RECORDED' : 'DECLARED_VARIANT_REPLAYS_RECORDED');
    const observed = new Set(r.observed_sites.map(i => JSON.stringify(i))), absent = new Set(r.unexecuted_sites.map(i => JSON.stringify(i)));
    assert.equal(observed.size, r.observed_sites.length); assert.equal(observed.size, r.summary.observed_sites);
    assert.ok([...observed].every(k => valid.has(k))); assert.equal(absent.size, r.unexecuted_sites.length);
    assert.ok(setEqual(absent, new Set([...initial].filter(k => !observed.has(k)))), 'Report partition disagrees with original sites');
    assert.equal(r.summary.remaining_unexecuted, absent.size); assert.equal(r.summary.previous_unexecuted, initial.size);
    assert.equal(r.summary.newly_executed, initial.size - absent.size); assert.equal(r.summary.corpus, corpus.instructions);
    const witnessed = new Set(r.witnesses.flatMap(w => w.new_sites.map(i => JSON.stringify(i))));
    assert.ok(setEqual(witnessed, new Set([...initial].filter(k => observed.has(k)))), 'Every newly counted site needs an input witness');
    let added = 0; for (const key of observed) if (remaining.delete(key)) added++;
    addedByRun.push(added);
  }
  const missing = [...remaining].map(k => valid.get(k));
  return { added_by_run: addedByRun, summary: { previous_unexecuted: initial.size, newly_executed: initial.size - remaining.size,
    remaining_unexecuted: remaining.size, executed: corpus.instructions - remaining.size, corpus: corpus.instructions },
    remaining_by_map: countBy(missing, 'map'), remaining_by_opcode: countBy(missing, 'opcode'), unexecuted_sites: missing };
}
// Recount only currently observed sites. A historical baseline used by a
// worker to label targets contributes ZERO coverage to this operation.
export function freshModelSites(corpus, reports, sourceFingerprint, catalogContext) {
  assert.ok(reports.length); assert.equal(catalogContext.mode, 'app');
  const valid = new Map(corpus.sites.map(s => [JSON.stringify(s), s])), covered = new Set(), runs = [];
  assert.equal(valid.size, corpus.instructions);
  const checkedSet = list => { assert.ok(Array.isArray(list)); const keys = list.map(s => JSON.stringify(s));
    assert.ok(keys.every(k => valid.has(k)), 'Unknown original command site');
    const out = new Set(keys); assert.equal(out.size, list.length, 'Duplicate command site'); return out; };
  for (const r of reports) {
    assert.equal(r.pack, 1); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
    assert.equal(r.original_map_digest, corpus.raw_map_digest); assert.deepEqual(r.catalog_context, catalogContext, 'Unreviewed/missing catalog context');
    assert.equal(r.source_before.fingerprint, sourceFingerprint); assert.equal(r.source_after.fingerprint, sourceFingerprint);
    assert.match(r.runner_sha256_before, /^[0-9a-f]{64}$/); assert.equal(r.runner_sha256_after, r.runner_sha256_before);
    assert.equal(r.failures?.length ?? 0, 0); let observed;
    if (r.audit_kind === 'earned-checkpoint-action-matrix') {
      assert.equal(r.status, 'MODEL_ACTION_DOMAIN_REPLAYED'); assert.equal(r.summary.finite_domain_exhausted, true);
      assert.equal(r.gaps.length, 0); assert.equal(r.summary.checkpoints, r.summary.processed_checkpoints);
      observed = checkedSet(r.covered_sites); assert.equal(observed.size, r.summary.original_instruction_sites);
      const absent = checkedSet(r.unexecuted_sites);
      assert.ok(setEqual(absent, new Set([...valid.keys()].filter(k => !observed.has(k)))));
    } else if (r.audit_kind === 'earned-model-branch-closure') {
      observed = checkedSet(r.base_executed_sites);
      for (const row of r.rows) for (const site of row.executed) { const k = JSON.stringify(site); assert.ok(valid.has(k)); observed.add(k); }
      assert.equal(observed.size, r.summary.original_instruction_sites);
      assert.ok(setEqual(checkedSet(r.unexecuted_sites), new Set([...valid.keys()].filter(k => !observed.has(k)))));
      if (r.status === 'INCOMPLETE') {
        assert.equal(r.summary.closure_exhausted, false); assert.equal(r.summary.states, r.max_states);
        assert.ok(r.summary.consumed < r.summary.queued, 'A partial branch report needs an actual remaining queue');
      } else { assert.equal(r.status, 'MODEL_BRANCH_DOMAIN_REPLAYED'); assert.equal(r.summary.closure_exhausted, true); }
    } else {
      const statuses = { 'earned-sequential-and-boundary-model-replay': 'DECLARED_MODEL_DEPTH_REPLAYED',
        'fresh-input-single-choice-or-acquisition-variation': 'DECLARED_VARIANT_REPLAYS_RECORDED',
        'targeted-earned-input-permutations': 'DECLARED_TARGETED_REPLAYS_RECORDED' };
      assert.ok(Object.hasOwn(statuses, r.audit_kind));
      if (r.audit_kind === 'earned-sequential-and-boundary-model-replay' && r.status === 'INCOMPLETE') {
        assert.ok(r.cuts.length > 0); assert.equal(r.summary.declared_depth_exhausted, false);
      } else assert.equal(r.status, statuses[r.audit_kind]);
      observed = checkedSet(r.observed_sites); assert.equal(observed.size, r.summary.observed_sites);
      assert.equal(r.summary.corpus, corpus.instructions);
      const targetRemainder = checkedSet(r.unexecuted_sites); assert.ok([...targetRemainder].every(k => !observed.has(k)));
      if (r.audit_kind === 'earned-sequential-and-boundary-model-replay' && r.status !== 'INCOMPLETE') {
        assert.equal(r.summary.declared_depth_exhausted, true); assert.equal(r.cuts.length, 0);
      }
    }
    let added = 0; for (const k of observed) if (!covered.has(k)) { covered.add(k); added++; }
    runs.push({ audit_kind: r.audit_kind, status: r.status, observed_sites: observed.size, union_added: added });
  }
  const missing = corpus.sites.filter(s => !covered.has(JSON.stringify(s)));
  return { runs, summary: { inherited_sites: 0, executed: covered.size, remaining_unexecuted: missing.length, corpus: corpus.instructions },
    remaining_by_map: countBy(missing, 'map'), unexecuted_sites: missing };
}
export function validateNativePredicates(report, sourceFingerprint, mapDigest) {
  assert.equal(report.audit_kind, 'original-arm-predicates-on-earned-model-state'); assert.equal(report.pack, 1);
  assert.equal(report.full_pack_parity, 'NOT_PROVEN'); assert.equal(report.source_before.fingerprint, sourceFingerprint);
  assert.equal(report.source_after.fingerprint, sourceFingerprint); assert.equal(report.original_map_digest, mapDigest);
  assert.match(report.runner_sha256_before, /^[a-f0-9]{64}$/); assert.equal(report.runner_sha256_before, report.runner_sha256_after);
  assert.ok(['DECLARED_PREDICATE_DOMAIN_MATCHED', 'DIFFERENCES_FOUND'].includes(report.status));
  assert.equal(report.rows.length, report.summary.native_comparisons); assert.equal(report.rows.length, report.cases.length);
  assert.equal(new Set(report.rows.map(r => r.case)).size, report.cases.length);
  const cases = new Map(report.cases.map(c => [c.id, c]));
  for (const row of report.rows) {
    const c = cases.get(row.case); assert.ok(c); assert.equal(row.expected, c.expected);
    assert.ok([0, 1].includes(row.actual)); assert.equal(row.equal, row.actual === Number(c.expected));
  }
  const differences = report.rows.filter(r => !r.equal); assert.deepEqual(report.differences, differences);
  assert.equal(differences.length, report.summary.differences);
  assert.equal(report.status, differences.length ? 'DIFFERENCES_FOUND' : 'DECLARED_PREDICATE_DOMAIN_MATCHED');
  assert.equal(report.predicates.reduce((n, p) => n + p.sites.length, 0), report.summary.original_predicate_sites);
  return report.summary;
}
function describe(path, workspace) { const bytes = readFileSync(path); return { path: relative(workspace, path).replaceAll('\\', '/'), sha256: sha(bytes), bytes: bytes.length }; }
async function main() {
  let root = process.cwd(), output, baseline = resolve(HERE, '../../docs/rop1-earned-actions-evidence-2026-09-23.json'), native, fresh = false;
  const models = [], args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--baseline', '--model', '--native', '--fresh'].includes(k) && (k === '--model' || !flags.has(k))); flags.add(k);
    if (k === '--fresh') { fresh = true; continue; }
    assert.ok(args[i + 1] && !args[i + 1].startsWith('--'));
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--output') output = p; else if (k === '--baseline') baseline = p; else if (k === '--native') native = p; else models.push(p); }
  assert.ok(output && !existsSync(output)); assert.equal(new Set(models).size, models.length, 'Duplicate model input');
  if (fresh) {
    assert.ok(!native && !flags.has('--baseline'), 'A fresh recount cannot inherit a baseline or native predicate coverage');
    const before = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
    const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), bytes = models.map(p => readFileSync(p));
    const reports = bytes.map(b => JSON.parse(b)), union = freshModelSites(corpus, reports, before.fingerprint, m.catalogContext);
    const after = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
    assert.equal(before.fingerprint, after.fingerprint); models.forEach((p, i) => assert.equal(sha(readFileSync(p)), sha(bytes[i])));
    const result = { schema_version: 1, pack: 1, audit_kind: 'fresh-catalog-bound-original-site-model-recount',
      overall_audit: 'IN_PROGRESS', full_pack_parity: 'NOT_PROVEN', source_head: before.head, source_fingerprint: before.fingerprint,
      original_map_digest: corpus.raw_map_digest, catalog_context: m.catalogContext, ...union,
      runs: union.runs.map((r, i) => ({ ...describe(models[i], resolve(HERE, '../..')), ...r,
        runner_sha256: reports[i].runner_sha256_before, summary: reports[i].summary, duration_ms: reports[i].duration_ms })),
      limits: ['No prior coverage is inherited; historical target baselines contribute zero sites',
        'Budget-cut search queues and variant continuation stops remain open and retain their original statuses',
        'Original-byte web-model execution is not original ARM full-game equivalence or complete input-space coverage'] };
    writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ output, summary: result.summary, remaining_by_map: result.remaining_by_map })); return;
  }
  const workspace = resolve(HERE, '../..'), base = JSON.parse(readFileSync(baseline));
  const fingerprint = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
  assert.equal(fingerprint.fingerprint, base.source_fingerprint);
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), reports = models.map(p => JSON.parse(readFileSync(p)));
  const baseFile = describe(baseline, workspace); for (const r of reports) assert.equal(r.baseline_sha256, baseFile.sha256);
  const union = unionModelSites(corpus, base, reports), nativeLanes = [];
  if (native) {
    const r = JSON.parse(readFileSync(native)); validateNativePredicates(r, base.source_fingerprint, corpus.raw_map_digest);
    const jobs = r.native_jobs.map(job => { const file = describe(job.path, workspace); assert.equal(file.sha256, job.sha256);
      const actual = JSON.parse(readFileSync(job.path)); assert.equal(actual.status, 'CALLS_RETURNED'); assert.equal(actual.guest_sha256, job.guest_sha256);
      return { ...file, status: actual.status, cases: job.cases, guest_sha256: job.guest_sha256 }; });
    assert.equal(jobs.reduce((n, j) => n + j.cases, 0), r.summary.native_comparisons);
    nativeLanes.push({ ...describe(native, workspace), status: r.status, summary: r.summary, native_jobs: jobs, not_checked: r.not_checked });
  }
  const result = { schema_version: 1, pack: 1, audit_kind: 'sealed-original-site-model-coverage-progress', full_pack_parity: 'NOT_PROVEN', overall_audit: 'IN_PROGRESS',
    source_head: base.source_head, source_fingerprint: base.source_fingerprint, original_map_digest: corpus.raw_map_digest,
    baseline: baseFile, runs: reports.map((r, i) => ({ ...describe(models[i], workspace), audit_kind: r.audit_kind, status: r.status,
      runner_sha256: r.runner_sha256_before, summary: r.summary, union_added: union.added_by_run[i], duration_ms: r.duration_ms })),
    native_lanes: nativeLanes, ...union,
    limits: ['Model instruction-site execution is not independent original ARM behavior equivalence',
      'Budget-cut frontiers and variant continuation stops remain open; aggregation never upgrades their status',
      'Native pure predicates are a supplied-earned-state function comparison, not a native playthrough or extra model coverage',
      'Unexecuted sites are not labeled unreachable without a separate reachability proof',
      'Original artifacts stay at their recorded paths; this compact index verifies hashes and partitions, not OS/audio/visual parity'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, summary: result.summary, native: nativeLanes.map(n => n.summary) }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
