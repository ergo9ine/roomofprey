#!/usr/bin/env node
// All authored pure predicates x distinct read-byte states from earned routes.
// Native state is explicitly SUPPLIED from model checkpoints, never claimed
// to be a fresh native playthrough. Predicate code itself is original ARM.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { createPredicateCaseCollector, BANKS } from './rop1-predicate-projection.mjs';
import { choiceStateKey } from './rop1-earned-actions-review.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';

export { predicateReadBytes, predicateState } from './rop1-predicate-projection.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
export function nativePredicateStateCommands(state) {
  const hex = list => Buffer.from(list.map(i => i & 255)).toString('hex');
  return [...Object.entries(BANKS).map(([key, [symbol]]) => ({ write: { symbol, hex: hex(state[key]) } })),
    { write: { symbol: '_bag', hex: hex([...state.itemSlots, ...Array(15 - state.itemSlots.length).fill(255)]) } },
    { write: { symbol: '_useData', hex: hex(state.useData) } },
    { write: { symbol: '_cntClear', hex: hex([state.clearCount]) } },
    { write: { symbol: '_triggerType', hex: hex([state.triggerType]) } },
    { call: 'setUseCursorIdx', args: [state.useCursorIdx] }, { call: 'Cursor_ChangeCursorType', args: [state.cursorType] },
    { call: 'Cursor_getCursorType' }];
}
export function predicateCommands(cases, states) {
  const commands = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  for (const c of cases) commands.push(...nativePredicateStateCommands(states[c.state]),
    { call: 'EventMgr_onConditions', args: [c.code, { token_hex: Buffer.from(c.operands).toString('hex') }] });
  return commands;
}
export function comparePredicateResults(cases, states, native) {
  assert.equal(native.status, 'CALLS_RETURNED');
  const rows = native.observations.filter(r => ['Cursor_getCursorType', 'EventMgr_onConditions'].includes(r.call));
  assert.equal(rows.length, cases.length * 2, 'No missing or duplicate observations');
  return cases.map((c, i) => {
    assert.equal(rows[i * 2].call, 'Cursor_getCursorType'); assert.equal(rows[i * 2].r0, states[c.state].cursorType, 'Native supplied cursor state must match');
    assert.equal(rows[i * 2 + 1].call, 'EventMgr_onConditions'); const actual = rows[i * 2 + 1].r0;
    assert.ok(actual === 0 || actual === 1, 'Native predicate is boolean');
    return { case: c.id, expected: c.expected, actual, equal: actual === Number(c.expected) };
  });
}
export async function buildPredicateCases(root) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  const predicates = new Map();
  for (const site of corpus.conditions.filter(c => c.code >= 5 && c.code <= 14)) {
    const key = JSON.stringify([site.code, site.operands]);
    if (!predicates.has(key)) predicates.set(key, { code: site.code, operands: site.operands, sites: [] });
    predicates.get(key).sites.push(site);
  }
  // Process each checkpoint inside the replay callback (QA-05): only the
  // projected state/read-byte cases are retained, never a session clone.
  const collector = createPredicateCaseCollector(predicates);
  for (let id = 0; id < 18; id++) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      const before = choiceStateKey(s);
      const added = collector.add(s, source, before, p => s.evaluateCondition({ code: p.code, operands: p.operands, offset: 0 }, 0));
      if (added) assert.equal(choiceStateKey(s), before, 'Predicate must not mutate checkpoint');
    } }); assert.equal(r.review, null);
  }
  const { states, cases, checkpoints } = collector.result();
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { original_map_digest: corpus.raw_map_digest, input_sha256: Object.fromEntries(inputs), states, cases,
    predicates: [...predicates.values()], checkpoints, corpus_predicate_sites: [...predicates.values()].reduce((n, p) => n + p.sites.length, 0) };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--'));
    flags.add(k); if (k === '--root') root = resolve(args[++i]); else output = resolve(args[++i]); }
  assert.ok(output && !existsSync(output)); const started = performance.now(), before = fingerprint(root), runner = runnerDigest(), plan = await buildPredicateCases(root);
  const chunks = []; for (let at = 0; at < plan.cases.length; at += 1000) chunks.push(plan.cases.slice(at, at + 1000));
  console.log(JSON.stringify({ phase: 'plan', checkpoints: plan.checkpoints, states: plan.states.length, cases: plan.cases.length, predicate_sites: plan.corpus_predicate_sites, chunks: chunks.length }));
  let next = 0; const results = Array(chunks.length), nativeJobs = Array(chunks.length);
  await Promise.all([0, 1].map(async () => { while (next < chunks.length) {
    const index = next++, file = `${output}.native-${index}.json`;
    const r = await runCpuJob(root, predicateCommands(chunks[index], plan.states), file);
    results[index] = comparePredicateResults(chunks[index], plan.states, r);
    nativeJobs[index] = { path: file, sha256: sha(readFileSync(file)), status: r.status, cases: chunks[index].length, guest_sha256: r.guest_sha256, runtime: r.runtime_before };
    console.log(JSON.stringify({ phase: 'native', chunk: index, cases: chunks[index].length, differences: results[index].filter(r => !r.equal).length }));
  } }));
  const after = fingerprint(root), runnerAfter = runnerDigest(), rows = results.flat(), differences = rows.filter(r => !r.equal);
  const sealed = before.fingerprint === after.fingerprint && runner === runnerAfter;
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-predicates-on-earned-model-state', full_pack_parity: 'NOT_PROVEN',
    status: !sealed ? 'INCOMPLETE' : differences.length ? 'DIFFERENCES_FOUND' : 'DECLARED_PREDICATE_DOMAIN_MATCHED',
    source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter,
    streamed: true, cursor_input_mapping: 'foot contact supplied as native temporary type 2; ordinary cursor unchanged',
    ...plan, native_jobs: nativeJobs, rows, differences,
    summary: { checkpoints: plan.checkpoints, native_states: plan.states.length, original_predicate_sites: plan.corpus_predicate_sites,
      distinct_predicates: plan.predicates.length, native_comparisons: rows.length, differences: differences.length },
    not_checked: ['Model-earned checkpoint bytes supplied to native POD objects, NOT fresh native route reachability',
      'Authored pure predicates5..14 only; condition commands0..4/15, queue dispatch, opcodes and effects are separate',
      'Cases merge only equal raw native read bytes, never a web-computed truth value or expected output',
      'Cross-product includes predicates from other maps; it is a finite function test, not proof that each guard was naturally reached',
      'No browser/device/OS/visual/audio identity claim'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms })); process.exitCode = !sealed ? 2 : differences.length ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
