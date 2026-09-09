import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from '../tools/rop-audit/rop1-all-endings-review.mjs';
import { inputOnlyPlan, routeVariations, reviewRouteVariants } from '../tools/rop-audit/rop1-route-variants-review.mjs';

const root = resolve(import.meta.dirname, '..'); let m, corpus, plans, prefix, baseline;
before(async () => {
  m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m);
  ({ plans, prefix } = await readEndingPlans(root)); baseline = replayEnding(m, corpus, 10, plans.get(10), prefix);
  assert.equal(baseline.review, null);
});
test('input-only control keeps real actions/choice synchronization and exactly the same original-byte trace', () => {
  const original = JSON.stringify(plans.get(10)), plan = inputOnlyPlan(plans.get(10));
  const r = replayEnding(m, corpus, 10, plan, prefix);
  assert.equal(r.review, null); assert.deepEqual(r.executed, baseline.executed); assert.deepEqual(r.terminal, baseline.terminal);
  assert.equal(JSON.stringify(plans.get(10)), original);
  assert.ok(plan.some(s => s.wait === 'select')); assert.ok(plan.every(s => !Object.hasOwn(s, 'expInv') && !Object.hasOwn(s, 'obsEvents')));
});
test('an alternate live answer earns the previously absent map111 branch without state writes', () => {
  const r = replayEnding(m, corpus, 10, inputOnlyPlan(plans.get(10), { kind: 'choice', n: 81, pick: 1 }), prefix);
  assert.ok(r.executed.some(i => i.map === 111 && i.chunk === 0));
  assert.equal(r.prefix_actions, 155); // earned profile, not supplied clearCount1
});
test('omitting the actual hammer pickup reaches the no-hammer follow-up through normal inputs', () => {
  const variants = routeVariations(10, plans.get(10), baseline), omit = variants.find(v => v.kind === 'omit-acquisition' && v.gained.includes(29));
  assert.equal(omit.n, 111);
  const r = replayEnding(m, corpus, 10, inputOnlyPlan(plans.get(10), omit), prefix);
  assert.ok(r.executed.some(i => i.map === 17 && i.chunk === 27)); assert.equal(r.prefix_actions, 155);
  assert.ok(!r.rows.some(row => row.phase === 'second-cycle' && row.n === 111));
});
test('invalid variants fail closed; an unowned follow-up stops at the real ownership guard', () => {
  for (const v of [{ kind: 'teleport', n: 111 }, { kind: 'choice', n: 81, pick: 9 }, { kind: 'choice', n: 81, pick: 0 }, { kind: 'omit-acquisition', n: 4 }, { kind: 'omit-acquisition', n: -1 }])
    assert.throws(() => inputOnlyPlan(plans.get(10), v));
  const r = replayEnding(m, corpus, 10, inputOnlyPlan(plans.get(10), { kind: 'omit-acquisition', n: 2 }), prefix);
  assert.match(r.review.error, /Unowned item 13/); assert.equal(r.review.n, 3);
});
test('replay records do not call stopped plans passes, inaccessible branches or native parity', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-route-variants-review.mjs'), 'utf8');
  assert.match(source, /CONTINUATION_STOP_REQUIRES_REVIEW/); assert.match(source, /full_pack_parity: 'NOT_PROVEN'/);
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|insertItem\(|\.deserialize\(|\.importCheckpoint\(/);
});
test('CLI rejects overwritten evidence and malformed/duplicate options; API rejects an empty domain', async () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-route-variants-review.mjs');
  for (const args of [['--output', tool], ['--ids', '0,'], ['--root'], ['--ids', '1', '--ids', '2'], ['--bad']])
    assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }).status, 2);
  await assert.rejects(reviewRouteVariants(root, { ids: [] }));
});
