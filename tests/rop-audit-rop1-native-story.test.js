import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { nativeStoryContract, nativeStoryIdle, projectStoryBanks, replayWebStory,
  validateStoryTrace, mapNativeStoryInstructions, compareNativeStory, runNativeStory,
  firstRoomActions, nativeStoryMenuContract } from '../tools/rop-audit/rop1-native-story-review.mjs';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { drainStory } from '../tools/rop-audit/rop1-story-route-review.mjs';

const root = resolve(import.meta.dirname, '..');
const temporary = mkdtempSync(resolve(root, 'scratch/native-story-tests-'));
const job = { start_map: 0, max_frames: 500, step_ms: 55, confirm_every: 1, actions: [] };
// This short native lane tests the tool, not an opening/title/full-route claim.
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, job), n = await runNativeStory(root, job, resolve(temporary, 'room0.json'));
  return { m, corpus, web, n };
})();
const prefix = FIRST_CHAPTER_ROUTE.slice(0, 7);
const menuJob = { ...job, start_map: 105, max_frames: 1500, actions: firstRoomActions(prefix) };
const menuFixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, menuJob, prefix);
  const n = await runNativeStory(root, menuJob, resolve(temporary, 'first-room.json'));
  return { m, corpus, web, n };
})();

test('queue release sentinel and signed-empty native contract are pinned to original code', () => {
  const c = nativeStoryContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(c.reviewed.length, 7); assert.match(c.guest_sha256, /^efbedbec/);
  const s = { process: 'GameFrame_Process', render: 'GameFrame_Render', key: 'GameFrame_KeyPressed', token: [0, 0, 0], queue: [0, 0xffffffff, 0, 0] };
  assert.equal(nativeStoryIdle(s), true);
  assert.equal(nativeStoryIdle({ ...s, queue: [1234, 0, 5, 0] }), true);
  for (const queue of [[1234, 1, 5, 0], [0, 0xfffffffe, 0, 0], [0, 0, 0, 0]]) assert.equal(nativeStoryIdle({ ...s, queue }), false);
  assert.equal(nativeStoryIdle({ ...s, token: [1234, 1, 1] }), false);
  assert.equal(nativeStoryIdle({ ...s, key: 'EventMgr_KeyPressed' }), false);
});

test('Python job parser refuses expected-state injection, ambiguous phase identities and out-of-bound inputs', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const program = `import sys, json
sys.path.insert(0, ${JSON.stringify(resolve(root, 'tools/rop-audit'))})
from rop1_native_story_cpu import validate_job, StoryDriver
job = json.loads(sys.stdin.read())
validate_job(job)
s = dict(process='GameFrame_Process', render='GameFrame_Render', key='GameFrame_KeyPressed', token=[0,0,0], queue=[0,4294967295,0,0])
assert StoryDriver.is_idle(s)
s['queue'] = [1,1,2,0]
assert not StoryDriver.is_idle(s)
`;
  const run = j => spawnSync(python, ['-c', program], { input: JSON.stringify(j), encoding: 'utf8', windowsHide: true, timeout: 10000 });
  assert.equal(run(job).status, 0);
  assert.equal(run(menuJob).status, 0);
  for (const bad of [{ ...job, expected_bank: '00' }, { ...job, max_frames: 5001 }, { ...job, step_ms: true },
    { ...job, actions: [{ id: 'opening', world: [4, 4] }] }, { ...job, actions: [{ id: true, world: [4, 4] }] },
    { ...job, actions: [{ id: 1, world: [4, 4] }, { id: '1', world: [5, 5] }] },
    { ...job, actions: [{ id: 1, world: [4.1, 4] }] }, { ...job, actions: [{ id: 1, world: [-1, 4] }] },
    { ...job, actions: [{ id: 1, world: [4, 4], event: 2 }] },
    { ...job, actions: [{ id: 1, keys: [] }] }, { ...job, actions: [{ id: 1, keys: [true] }] },
    { ...job, actions: [{ id: 1, keys: [999] }] }, { ...job, actions: [{ id: 1, keys: [53], bag: '00' }] },
    { ...job, actions: [{ id: 1, keys: Array(101).fill(53) }] }]) assert.notEqual(run(bad).status, 0);
});

test('original owner loop returns actual idle with every call, clock and phase instruction accounted for', async () => {
  const { n } = await fixture, r = validateStoryTrace(n, job);
  assert.ok(r.frames > 0); assert.equal(r.calls, n.calls.length); assert.equal(n.phases[0].instruction_start, 0);
  assert.ok(n.instructions.length > 0); assert.equal(n.boot_banks.length, 10);
  assert.equal(n.boot_banks.at(-1).banks._bag, 'ff'.repeat(15));
});

test('native token pointers map back to exact opcode locations and bounded prefixes of full original buffers', async () => {
  const { m, corpus, n, web } = await fixture, rows = mapNativeStoryInstructions(m, corpus, n);
  assert.deepEqual(rows.map(r => r.site), web.instructions.map(r => r.site));
  for (const change of [x => x.instructions[0].offset++, x => x.instructions[0].end++, x => x.instructions[0].opcode ^= 1,
    x => x.instructions[0].return_to += 4, x => x.instructions[0].map = 999,
    x => x.script_buffers[x.instructions[0].buffer_sha256].hex = '00']) {
    const bad = structuredClone(n); change(bad); assert.throws(() => mapNativeStoryInstructions(m, corpus, bad));
  }
});

test('partial phase ranges, missing frames, extra calls, clock drift and a busy final state cannot pass', async () => {
  const { n } = await fixture;
  for (const change of [x => x.phases[0].instruction_start = 1, x => x.phases[0].instruction_end--,
    x => x.frames.pop(), x => x.calls.push(x.calls.at(-1)), x => x.calls[0].at_ms++,
    x => x.frames.at(-1).queue[1] = 1, x => x.observations.push({ write: { symbol: '_useData', hex: 'ffffff' } }),
    x => x.runtime_after.python += 'changed', x => x.guest_sha256 = '0'.repeat(64), x => x.status = 'INCOMPLETE']) {
    const bad = structuredClone(n); change(bad); assert.throws(() => validateStoryTrace(bad, job));
  }
});

test('comparator keeps initial use tuple mismatch while separately proving instruction/state projection matches', async () => {
  const { m, corpus, n, web } = await fixture, r = compareNativeStory(m, corpus, n, web, job);
  assert.equal(r.structural_equal, true); assert.equal(r.rows.length, 1); assert.equal(r.rows[0].banks_compared, 12);
  assert.deepEqual(r.rows[0].bank_differences, [{ field: '_useData', native: '000000', web: 'ffffff' }]);
  assert.equal(r.rows[0].native_minimap_tail_zero, true); assert.equal(r.rows[0].instruction_sequence_equal, true);
});

test('real bank, minimap-tail, instruction-order and map differences are not normalized away', async () => {
  const { m, corpus, n, web } = await fixture;
  const bank = structuredClone(n); bank.phases[0].snapshot.banks._bag = '0d' + 'ff'.repeat(14);
  assert.ok(compareNativeStory(m, corpus, bank, web, job).rows[0].bank_differences.some(d => d.field === '_bag'));
  const tail = structuredClone(n); tail.phases[0].snapshot.banks._switchMap = tail.phases[0].snapshot.banks._switchMap.slice(0, -2) + '01';
  assert.equal(compareNativeStory(m, corpus, tail, web, job).structural_equal, false);
  const reordered = structuredClone(web); reordered.instructions.reverse();
  assert.equal(compareNativeStory(m, corpus, n, reordered, job).structural_equal, false);
  const map = structuredClone(web); map.phases[0].map = 1;
  assert.equal(compareNativeStory(m, corpus, n, map, job).structural_equal, false);
});

test('web projector compares logical minimap bytes without manufacturing the native tail', async () => {
  const { m } = await fixture, s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 });
  s.enterMap(0); assert.throws(() => projectStoryBanks(s), /not idle/); drainStory(s, [], [], true);
  const b = projectStoryBanks(s); assert.equal(b._switchMap.length, 16); assert.equal(Object.keys(b).length, 12);
  assert.equal(b._useData, 'ffffff'); assert.equal(Object.hasOwn(b, '_mapToLoad'), false);
});

test('native frame budget exhaustion remains INCOMPLETE and fresh outputs cannot be overwritten', async () => {
  const output = resolve(temporary, 'budget.json');
  await assert.rejects(runNativeStory(root, { ...job, max_frames: 1 }, output), /incomplete/);
  const n = JSON.parse(readFileSync(output)); assert.equal(n.status, 'INCOMPLETE'); assert.match(n.error, /budget/);
  assert.throws(() => runNativeStory(root, job, output), /Fresh evidence/);
});

test('story CLI rejects unknown, duplicate and existing-output arguments before native work', () => {
  const cli = resolve(root, 'tools/rop-audit/rop1-native-story-review.mjs');
  for (const args of [[], ['--unknown', '1'], ['--root', root, '--root', root], ['--output', cli], ['--route', 'all']]) {
    const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', windowsHide: true, timeout: 10000 }); assert.equal(r.status, 2);
  }
});

test('native menu dispatch/grid movement and catalog clearing code are hash-pinned', () => {
  const c = nativeStoryMenuContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(c.reviewed.length, 9); assert.match(c.guest_sha256, /^efbedbec/);
});

test('first-room menu stimuli are explicit, preserve transfer-only steps and reject unreviewed plans', async () => {
  assert.deepEqual(menuJob.actions[4], { id: '5', keys: [-16, 53, 53, 56, 54, 53, 53] });
  const bad = structuredClone(prefix); bad[4].action.transfer.row = 1;
  assert.throws(() => firstRoomActions(bad), /personally reviewed/);
  const { m, corpus } = await fixture;
  assert.throws(() => replayWebStory(m, corpus, menuJob), /semantic input plan/);
  const keys = structuredClone(menuJob); keys.actions[4].keys[4] = 56;
  assert.throws(() => replayWebStory(m, corpus, keys, prefix));
});

test('actual native keys earn item use, transfer and the first room exit without supplied state', async () => {
  const { m, corpus, n, web } = await menuFixture, r = compareNativeStory(m, corpus, n, web, menuJob);
  assert.equal(r.structural_equal, true); assert.equal(r.rows.length, 8); assert.equal(n.key_steps.length, 15);
  assert.equal(r.unique_native_sites, 212); assert.deepEqual(r.native_map_loads, [105, 106, 0, 1]);
  assert.deepEqual(r.rows.slice(3).map(p => p.bank_differences), Array.from({ length: 5 }, () => []));
  assert.deepEqual(r.rows.slice(0, 3).map(p => p.bank_differences), Array.from({ length: 3 },
    () => [{ field: '_useData', native: '000000', web: 'ffffff' }]));
  assert.equal(n.phases[5].frames, 0); assert.equal(Object.hasOwn(n.phases[5], 'selected_event'), false);
  assert.equal(n.phases.at(-1).snapshot.banks._bag, 'ff'.repeat(15));
});

test('missing/reordered menu keys, snapshots, calls, release timing and stray outputs fail closed', async () => {
  const { n } = await menuFixture;
  for (const change of [x => x.key_steps.shift(), x => x.key_steps[0].key = 53,
    x => x.key_steps[0].before.state.clock_ms++, x => x.key_steps[0].after.state.frame++,
    x => x.key_steps[1].before.menu._itemMenuState = 'ff', x => x.key_steps[0].before.menu._charMenu = '00',
    x => x.key_steps.at(-1).after.state.key = 'CharSelMenu_KeyPressed',
    x => x.key_steps.push(x.key_steps.at(-1)), x => x.phases[5].selected_event = 0,
    x => x.calls.find(c => c.name === 'Cursor_getCursorType').name = 'GameData_initUseData',
    x => x.inputs.find(c => c.kind === 'menu-key').frame++, x => x.key_steps[0].after.cursor_type = 999]) {
    const bad = structuredClone(n); change(bad); assert.throws(() => validateStoryTrace(bad, menuJob));
  }
});

test('app catalog wiring removes the degraded-harness character-bank false positive', async () => {
  const { m, corpus, n, web } = await menuFixture;
  class DegradedSession extends m.core.GameSession { constructor(options) { super({ ...options, characterData: null }); } }
  const degraded = replayWebStory({ ...m, core: { ...m.core, GameSession: DegradedSession } }, corpus, menuJob, prefix);
  assert.equal(degraded.phases[3].banks._switchChar, '44045011010000');
  assert.equal(web.phases[3].banks._switchChar, '44041011010000');
  assert.equal(web.phases[3].banks._switchChar, n.phases[3].snapshot.banks._switchChar);
  assert.ok(compareNativeStory(m, corpus, n, degraded, menuJob).rows[3].bank_differences.some(d => d.field === '_switchChar'));
});

test('menu projection retains remembered-item differences without inventing a target for transfer-only input', async () => {
  const { m, corpus, n, web } = await menuFixture, r = compareNativeStory(m, corpus, n, web, menuJob);
  // aea0f2f6c (fix(rop1): preserve native cursor contact and LCD clipping): the menu confirmation now
  // writes setUseCursorIdx(item type) (confirmNativeUseCursor), so the web selected cursor equals the
  // native _iSelCursorIdx (13, 0, 0) instead of the old unwritten -1: no menu difference remains.
  assert.equal(r.menu_differences, 0); assert.deepEqual(r.menu.map(p => p.native_use), ['0d0000', '000000', '000001']);
  assert.deepEqual(r.menu.map(p => [p.native_selected_cursor, p.web_selected_cursor]), [[13, 13], [0, 0], [0, 0]]);
  assert.deepEqual(r.menu.map(p => p.differences), [[], [], []]);
  assert.equal(r.rows[5].selected_event_equal, true); assert.equal(r.rows[5].native_selected_event, null);
  const missing = structuredClone(web); missing.menu.pop();
  assert.throws(() => compareNativeStory(m, corpus, n, missing, menuJob));
  const changed = structuredClone(web); changed.menu[0].cursor_type = 0;
  assert.ok(compareNativeStory(m, corpus, n, changed, menuJob).menu[0].differences.some(d => d.field === 'cursor_type'));
});
