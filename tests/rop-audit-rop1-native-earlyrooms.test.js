import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { earlyRoomsActions, nativeStoryMergeContract, replayWebStory, runNativeStory,
  validateStoryTrace, compareNativeStory } from '../tools/rop-audit/rop1-native-story-review.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { nativeViewport, nativeMove } from '../tools/rop-audit/rop1-cursor-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..'), prefix = FIRST_CHAPTER_ROUTE.slice(0, 20);
const job = { start_map: 0, max_frames: 1500, step_ms: 55, confirm_every: 1, actions: earlyRoomsActions(prefix) };
const temporary = mkdtempSync(resolve(root, 'scratch/native-earlyrooms-tests-'));
// The CLI audits both original opening cadences. This independent cold-map0
// fixture also verifies its real C0 redirect through105/106 before the20 actions.
// Starting at0 does not skip the opening; no progress flags are supplied.
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, job, prefix);
  const n = await runNativeStory(root, job, resolve(temporary, 'early-rooms.json'));
  return { m, corpus, web, n };
})();

test('twenty-action input plan preserves actual combine, transfer and room-exit semantics', () => {
  assert.equal(job.actions.length, 20);
  assert.deepEqual(job.actions[10], { id: '11', keys: [-16, 53, 53, 54, 53, 54, 53, 53, -16, -16] });
  assert.deepEqual(job.actions[11], { id: '12', keys: [-16, 53, 54, 53, 54, 53, 53, 53, -16, -16] });
  assert.deepEqual(job.actions[16], { id: '17', world: [164, 142] });
  assert.equal(prefix[16].world.x, 170.8, 'Source model plan remains unchanged');
  assert.ok(job.actions.every(a => Object.keys(a).every(k => ['id', 'world', 'keys'].includes(k))));
  for (const mutate of [p => p.pop(), p => p[10].action.combine.reverse(),
    p => p[12].action.transfer.row = 1, p => p[18].mapId = 99]) {
    const bad = structuredClone(prefix); mutate(bad); assert.throws(() => earlyRoomsActions(bad));
  }
});

test('the explicitly changed map2 point stays inside the original movement domain, not a normalized CPU result', () => {
  const view = nativeViewport(174, 206), old = nativeMove({ x: 80, y: 103 }, { x: 0, y: 0 }, view, 90, 39);
  assert.deepEqual(old.cursor, { x: 164, y: 142 });
  assert.deepEqual(nativeMove({ x: 80, y: 103 }, { x: 0, y: 0 }, view, 84, 39).cursor, old.cursor);
});

test('original merge dispatch, two removals, insertion and popup/back owners are pinned', () => {
  const c = nativeStoryMergeContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(c.reviewed.length, 7); assert.match(c.guest_sha256, /^efbedbec/);
  assert.ok(c.reviewed.every(s => s.size > 0 && /^[0-9a-f]{64}$/.test(s.sha256)));
});

test('original menu keys earn both combinations and subsequent exits with no supplied banks', async () => {
  const { m, corpus, web, n } = await fixture, r = compareNativeStory(m, corpus, n, web, job);
  assert.equal(n.observer_call_binding, 1); assert.equal(r.structural_equal, true);
  assert.deepEqual(r.native_map_loads, [0, 105, 106, 0, 1, 2, 3]); assert.equal(r.rows.length, 21);
  assert.deepEqual(r.mapped.slice(0, 3).map(p => p.site), [
    { map: 0, chunk: 1, offset: 0, opcode: 32, operands: [100] },
    { map: 0, chunk: 3, offset: 0, opcode: 46, operands: [1] },
    { map: 0, chunk: 3, offset: 2, opcode: 25, operands: [105] },
  ]);
  const bag = id => n.phases.find(p => p.id === id).snapshot.banks._bag;
  assert.equal(bag('10'), '010205' + 'ff'.repeat(12));
  assert.equal(bag('11'), '0503' + 'ff'.repeat(13));
  assert.equal(bag('12'), '06' + 'ff'.repeat(14));
  assert.equal(bag('14'), '07' + 'ff'.repeat(14));
  assert.equal(bag('20'), 'ff'.repeat(15));
  assert.ok(r.rows.slice(3).every(p => p.bank_differences.length === 0));
});

test('merge effect observations are tied to the actual confirmation call and slot-removal order', async () => {
  const { n } = await fixture;
  for (const [phase, result] of [['11', 3], ['12', 6]]) {
    const effects = n.observed_calls.filter(c => c.phase === phase &&
      ['processItemMerge', 'Item_removeItem', 'Item_insertItem'].includes(c.name));
    assert.deepEqual(effects.map(c => c.name), ['processItemMerge', 'Item_removeItem', 'Item_removeItem', 'Item_insertItem']);
    assert.deepEqual(effects.slice(1).map(c => c.args[0]), [1, 0, result]);
    assert.ok(effects.every(c => c.driver_call_index === effects[0].driver_call_index));
    assert.equal(n.calls[effects[0].driver_call_index].name, 'MainFrame_KeyPressed');
    assert.deepEqual(n.calls[effects[0].driver_call_index].args, [53]);
  }
});

test('misattributed original effects and missing or reordered combination keys cannot pass', async () => {
  const { n } = await fixture;
  for (const mutate of [x => x.observed_calls.find(c => c.name === 'processItemMerge').phase = '12',
    x => x.observed_calls.find(c => c.name === 'processItemMerge').driver_call_index++,
    x => x.observed_calls.find(c => c.name === 'processItemMerge').frame++,
    x => x.observed_calls.find(c => c.name === 'processItemMerge').clock_ms++,
    x => x.key_steps.splice(x.key_steps.findIndex(c => c.phase === '11'), 1),
    x => x.key_steps.find(c => c.phase === '12').key = 54]) {
    const bad = structuredClone(n); mutate(bad); assert.throws(() => validateStoryTrace(bad, job));
  }
});

test('a wrong native combination result is reported as a difference, not overwritten with route expectations', async () => {
  const { m, corpus, web, n } = await fixture, bad = structuredClone(n);
  const original = '06' + 'ff'.repeat(14), changed = '05' + 'ff'.repeat(14);
  bad.phases.find(p => p.id === '12').snapshot.banks._bag = changed;
  // Preserve repeated receipts of the same boundary, so this reaches the
  // semantic comparator instead of just failing trace continuity validation.
  for (const step of bad.key_steps.filter(p => p.phase === '12'))
    for (const snapshot of [step.before, step.after]) if (snapshot.banks._bag === original) snapshot.banks._bag = changed;
  bad.key_steps.find(p => p.phase === '13').before.banks._bag = changed;
  const r = compareNativeStory(m, corpus, bad, web, job);
  assert.ok(r.rows.find(p => p.id === '12').bank_differences.some(d => d.field === '_bag'));
});
