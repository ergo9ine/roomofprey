import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from '../tools/rop-audit/rop1-all-endings-review.mjs';
import { targetedPlans } from '../tools/rop-audit/rop1-targeted-inputs-review.mjs';
import { reviewContinuations } from '../tools/rop-audit/rop1-earned-continuations-review.mjs';
const root = resolve(import.meta.dirname, '..'); let m, corpus, plans, prefix;
before(async () => { m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m); ({ plans, prefix } = await readEndingPlans(root)); });
test('28 declared variations only change actual inputs and preserve source plans', () => {
  const before = JSON.stringify([...plans]), cases = targetedPlans(plans);
  assert.equal(cases.length, 28); assert.equal(new Set(cases.map(c => c.name)).size, 28);
  assert.equal(JSON.stringify([...plans]), before);
  for (const c of cases.filter(c => c.name.startsWith('map32'))) assert.deepEqual(c.plan.filter(p => [275, 276, 277].includes(p.n)).map(p => p.action.use).sort((a, b) => a - b), [60, 67, 68]);
});
test('wrong placements then actual retrieval reach all six alternate return functions', () => {
  const seen = new Set();
  for (const c of targetedPlans(plans).filter(c => c.name.startsWith('map32') && !c.name.endsWith('none'))) {
    const r = replayEnding(m, corpus, c.ending, c.plan, prefix);
    assert.equal(r.prefix_actions, 155);
    for (const i of r.executed.filter(i => i.map === 32)) seen.add(i.chunk);
  }
  assert.ok([6, 7, 16, 17, 25, 26].every(n => seen.has(n)));
});
test('wrong assembled pattern reaches the original bad-pattern ending branch', () => {
  const c = targetedPlans(plans).find(c => c.name === 'map32-place-67-60-68-retrieve-none');
  const r = replayEnding(m, corpus, c.ending, c.plan, prefix);
  assert.ok(r.executed.some(i => i.map === 32 && i.chunk === 36));
  assert.ok(r.executed.some(i => i.opcode === 54 && i.operands[0] === 14));
  assert.ok(r.review, 'A changed ending is not silently recorded as the old target passing');
});
test('omitting only the optional conversation earns the alternate map21 interaction', () => {
  for (const c of targetedPlans(plans).filter(c => c.name.startsWith('map21'))) {
    const r = replayEnding(m, corpus, c.ending, c.plan, prefix);
    assert.ok(r.executed.some(i => i.map === 21 && i.chunk === 12));
  }
});
test('inspection-only and boundary-only domains cannot be silently combined', async () => {
  await assert.rejects(reviewContinuations(root, { boundariesOnly: true, inspectOnly: true }), /Conflicting action domains/);
});
test('observation then retrieval reaches both lever follow-up branches without assembled-state injection', () => {
  const c = targetedPlans(plans).find(c => c.name === 'map32-observe-then-remove-piece-and-retry');
  const r = replayEnding(m, corpus, c.ending, c.plan, prefix);
  for (const chunk of [40, 41]) assert.ok(r.executed.some(i => i.map === 32 && i.chunk === chunk));
});
test('alternate maze choice followed by a real owned-item click reaches the final item-response branch', () => {
  const c = targetedPlans(plans).find(c => c.name === 'map51-alternate-choice-item-response');
  const r = replayEnding(m, corpus, c.ending, c.plan, prefix);
  assert.ok(r.executed.some(i => i.map === 51 && i.chunk === 5));
  assert.equal(r.prefix_actions, 155);
});
