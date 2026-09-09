import test from 'node:test';
import assert from 'node:assert/strict';
import { unionModelSites, validateNativePredicates, freshModelSites } from '../tools/rop-audit/rop1-coverage-evidence.mjs';
const fp = 'a'.repeat(64), runner = 'b'.repeat(64), digest = 'c'.repeat(64);
const sites = [0, 1, 2].map(offset => ({ map: 0, chunk: 1, offset, opcode: 9, operands: [] }));
const corpus = { instructions: 3, sites, raw_map_digest: digest };
const base = { full_pack_parity: 'NOT_PROVEN', original_map_digest: digest, source_fingerprint: fp, unexecuted_sites: sites.slice(1), summary: { executed: 1, remaining_unexecuted: 2, corpus: 3 } };
function report(index = 1) { return { pack: 1, full_pack_parity: 'NOT_PROVEN', source_before: { fingerprint: fp }, source_after: { fingerprint: fp },
  source_baseline: fp, runner_sha256_before: runner, runner_sha256_after: runner, original_map_digest: digest,
  audit_kind: 'earned-sequential-and-boundary-model-replay', status: 'INCOMPLETE', failures: [], cuts: [{ kind: 'action-budget' }],
  observed_sites: [sites[index]], unexecuted_sites: sites.slice(1).filter(s => s.offset !== index), witnesses: [{ new_sites: [sites[index]] }],
  summary: { observed_sites: 1, remaining_unexecuted: 1, previous_unexecuted: 2, newly_executed: 1, corpus: 3, declared_depth_exhausted: false } }; }
test('union counts overlap once and retains an explicit budget frontier as incomplete', () => {
  const r = report(), out = unionModelSites(corpus, base, [r, structuredClone(r), report(2)]);
  assert.deepEqual(out.added_by_run, [1, 0, 1]); assert.equal(out.summary.executed, 3); assert.equal(r.status, 'INCOMPLETE');
});
test('tampered original bytes, duplicate sites and inconsistent missing partitions fail closed', () => {
  for (const mutate of [r => { r.observed_sites[0].opcode = 55; }, r => r.observed_sites.push(r.observed_sites[0]), r => { r.unexecuted_sites = []; }, r => { r.witnesses = []; }]) {
    const r = structuredClone(report()); mutate(r); assert.throws(() => unionModelSites(corpus, base, [r]));
  }
});
test('changed source or runner, execution failures and unexplained incomplete statuses cannot be merged', () => {
  for (const mutate of [r => { r.source_after.fingerprint = 'wrong'; }, r => { r.runner_sha256_after = 'wrong'; }, r => r.failures.push({ error: 'boom' }), r => { r.cuts = []; }]) {
    const r = structuredClone(report()); mutate(r); assert.throws(() => unionModelSites(corpus, base, [r]));
  }
});
test('an empty input domain and baseline accounting errors cannot produce a complete-looking index', () => {
  assert.throws(() => unionModelSites(corpus, base, []));
  const b = structuredClone(base); b.summary.executed = 2; assert.throws(() => unionModelSites(corpus, b, [report()]));
});
test('native predicate differences must remain differences and never act as model-site evidence', () => {
  const r = { pack: 1, audit_kind: 'original-arm-predicates-on-earned-model-state', full_pack_parity: 'NOT_PROVEN',
    source_before: { fingerprint: fp }, source_after: { fingerprint: fp }, original_map_digest: digest,
    runner_sha256_before: runner, runner_sha256_after: runner, status: 'DIFFERENCES_FOUND',
    cases: [{ id: 0, expected: true }], rows: [{ case: 0, expected: true, actual: 0, equal: false }],
    differences: [{ case: 0, expected: true, actual: 0, equal: false }], predicates: [{ sites: [{}] }],
    summary: { native_comparisons: 1, differences: 1, original_predicate_sites: 1 } };
  assert.equal(validateNativePredicates(r, fp, digest).differences, 1);
  assert.throws(() => unionModelSites(corpus, base, [r]));
  r.status = 'DECLARED_PREDICATE_DOMAIN_MATCHED'; assert.throws(() => validateNativePredicates(r, fp, digest));
});

const context = { mode: 'app', loader_sha256: 'd'.repeat(64), catalog_asset_sha256: 'e'.repeat(64) };
const freshReport = index => ({ ...report(index), catalog_context: context });
test('fresh recount starts at zero and does not borrow previously credited target-baseline sites', () => {
  const r = freshModelSites(corpus, [freshReport(1), freshReport(2)], fp, context);
  assert.deepEqual(r.summary, { inherited_sites: 0, executed: 2, remaining_unexecuted: 1, corpus: 3 });
  assert.deepEqual(r.unexecuted_sites, [sites[0]]); assert.deepEqual(r.runs.map(r => r.union_added), [1, 1]);
});

test('fresh recount refuses old missing-catalog evidence, changed bindings and source/runner drift', () => {
  assert.throws(() => freshModelSites(corpus, [report(1)], fp, context));
  for (const mutate of [r => r.catalog_context.mode = 'omitted-control', r => r.catalog_context.loader_sha256 = '0'.repeat(64),
    r => r.source_after.fingerprint = 'changed', r => r.runner_sha256_after = 'changed']) {
    const r = structuredClone(freshReport(1)); mutate(r); assert.throws(() => freshModelSites(corpus, [r], fp, context));
  }
});

test('complete action matrix requires a full original-site partition and an exhausted input domain', () => {
  const r = { ...freshReport(1), audit_kind: 'earned-checkpoint-action-matrix', status: 'MODEL_ACTION_DOMAIN_REPLAYED',
    covered_sites: [sites[0]], unexecuted_sites: sites.slice(1), gaps: [],
    summary: { finite_domain_exhausted: true, checkpoints: 1, processed_checkpoints: 1, original_instruction_sites: 1 } };
  assert.equal(freshModelSites(corpus, [r], fp, context).summary.executed, 1);
  for (const mutate of [x => x.unexecuted_sites.pop(), x => x.covered_sites.push(sites[0]),
    x => x.gaps.push({ budget: true }), x => x.summary.processed_checkpoints = 0]) {
    const bad = structuredClone(r); mutate(bad); assert.throws(() => freshModelSites(corpus, [bad], fp, context));
  }
});

test('branch coverage derives from observed base and action instructions and never hides a remaining queue', () => {
  const r = { ...freshReport(1), audit_kind: 'earned-model-branch-closure', status: 'INCOMPLETE', max_states: 10,
    base_executed_sites: [sites[0]], rows: [{ executed: [sites[1], sites[1]] }], unexecuted_sites: [sites[2]],
    summary: { original_instruction_sites: 2, closure_exhausted: false, states: 10, consumed: 12, queued: 20 } };
  const out = freshModelSites(corpus, [r], fp, context); assert.equal(out.summary.executed, 2); assert.equal(out.runs[0].status, 'INCOMPLETE');
  for (const mutate of [x => x.base_executed_sites = [], x => x.rows[0].executed[0] = sites[2],
    x => x.summary.consumed = 20, x => x.summary.states = 9]) {
    const bad = structuredClone(r); mutate(bad); assert.throws(() => freshModelSites(corpus, [bad], fp, context));
  }
});

test('variant and targeted stops remain their declared input domains instead of becoming full closure', () => {
  for (const [kind, status] of [['fresh-input-single-choice-or-acquisition-variation', 'DECLARED_VARIANT_REPLAYS_RECORDED'],
    ['targeted-earned-input-permutations', 'DECLARED_TARGETED_REPLAYS_RECORDED']]) {
    const r = { ...freshReport(1), audit_kind: kind, status };
    assert.equal(freshModelSites(corpus, [r], fp, context).summary.executed, 1);
    assert.throws(() => freshModelSites(corpus, [{ ...r, status: 'COMPLETE' }], fp, context));
  }
});

test('fresh recount rejects empty inputs, unknown instructions and contradictory target remainder', () => {
  assert.throws(() => freshModelSites(corpus, [], fp, context));
  for (const mutate of [r => r.observed_sites.push(sites[1]), r => r.observed_sites[0] = { ...sites[1], opcode: 88 },
    r => r.unexecuted_sites.push(sites[1]), r => r.summary.observed_sites++]) {
    const r = structuredClone(freshReport(1)); mutate(r); assert.throws(() => freshModelSites(corpus, [r], fp, context));
  }
});
