// Consolidated unit suite (7 source files): tests/unit/audit/audit-native-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { withTempDir } from '../../../scripts/lib/node-resources.mjs';
import * as __imp_0_actions from '../../../src/packs/rop1/application/player-actions.js';
import * as cursorModule from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { readEndingPlans, replayEnding } from '../../../tools/rop-audit/rop1-all-endings-review.mjs';
import { sha } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { nativeMove, nativeViewport } from '../../../tools/rop-audit/rop1-cursor-fast-audit.mjs';
import { applyEarnedAction, choiceStateKey, earnedActions } from '../../../tools/rop-audit/rop1-earned-actions-review.mjs';
import { continuationStateKey, menuEdgeActions, reviewContinuations, stepContinuation } from '../../../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { partitionAxis, partitionScene } from '../../../tools/rop-audit/rop1-hotspot-partition.mjs';
import { loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { compareCycleMini, cycleMiniPlan, cycleWallView, firstEndingActions, loadCycleModules, nativeCycleContract, nativeCycleMini, replayCycleMini, replayWebCycle } from '../../../tools/rop-audit/rop1-native-cycle-review.mjs';
import { chapterApproachActions, compareNativeStory, compareStoryTransfers, earlyRoomsActions, firstRoomActions, mapNativeStoryInstructions, nativeStoryChapterContract, nativeStoryContract, nativeStoryIdle, nativeStoryMenuContract, nativeStoryMergeContract, projectStoryBanks, replayWebStory, runNativeStory, STORY_BANKS, validateStoryTrace } from '../../../tools/rop-audit/rop1-native-story-review.mjs';
import { nativeWallContract, nativeWallProjection, projectLiveStoryBanks, replayWebWall, WALL_ENTRY, wallKeys, wallPrefixView } from '../../../tools/rop-audit/rop1-native-wall-story-review.mjs';
import { blockerHalo, collectNoeventCases, compareNoeventResults, noeventCommands, QUERY_CALLS, signedOverlap } from '../../../tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs';
import { COLLISION_CALLS, collisionCases, collisionChunks, collisionCommands, compareCollisions, earnedHitProbes } from '../../../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { comparePredicateResults, predicateCommands, predicateReadBytes } from '../../../tools/rop-audit/rop1-predicates-cpu-audit.mjs';
import { authoredEventSources, nativeDispatchContract, residualEntries } from '../../../tools/rop-audit/rop1-residual-entry-review.mjs';
import { compareRetry, conditionQueues, projectedInputAllowed, projectedPredicate, projectFlow, projectMapEntry, projectRetry, projectWrites, retryCases, retryCommands } from '../../../tools/rop-audit/rop1-residual-flow-review.mjs';
import { comparePersistence, compareZones, OBJECT_FLAGS, objectLanes, objectRunnerFiles, persistenceCases, persistenceCommands, validateImportedCpu, zoneCommands } from '../../../tools/rop-audit/rop1-residual-object-review.mjs';
import { forkSession, liveHotspots } from '../../../tools/rop-audit/rop1-route-branches-review.mjs';
import { drainStory } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { readVmCorpus } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { ENDING1_ROUTE as ending } from '../../headless/fresh-ending1-data.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { before } from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

// --- tests/rop-audit-rop1-native-story.test.js ---
await __suiteDescribe("rop-audit-rop1-native-story", async () => {
const root = resolve(__TESTS_DIR, '..');
const job = { start_map: 0, max_frames: 500, step_ms: 55, confirm_every: 1, actions: [] };
// This short native lane tests the tool, not an opening/title/full-route claim.
const fixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, job);
  const n = await withTempDir('native-story-tests-', (temporary) =>
    runNativeStory(root, job, resolve(temporary, 'room0.json')));
  return { m, corpus, web, n };
})();
const prefix = FIRST_CHAPTER_ROUTE.slice(0, 7);
const menuJob = { ...job, start_map: 105, max_frames: 1500, actions: firstRoomActions(prefix) };
const menuFixture = (async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const web = replayWebStory(m, corpus, menuJob, prefix);
  const n = await withTempDir('native-story-tests-', (temporary) =>
    runNativeStory(root, menuJob, resolve(temporary, 'first-room.json')));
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
  await withTempDir('native-story-tests-', async (temporary) => {
    const output = resolve(temporary, 'budget.json');
    await assert.rejects(runNativeStory(root, { ...job, max_frames: 1 }, output), /incomplete/);
    const n = JSON.parse(readFileSync(output)); assert.equal(n.status, 'INCOMPLETE'); assert.match(n.error, /budget/);
    assert.throws(() => runNativeStory(root, job, output), /Fresh evidence/);
  });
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
});

// --- tests/rop-audit-rop1-native-wall-story.test.js ---
await __suiteDescribe("rop-audit-rop1-native-wall-story", async () => {
  const route = FIRST_CHAPTER_ROUTE;
const root = resolve(__TESTS_DIR, '..'), m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
// Reviewed route used untouched. Historical step-35 inspect=16 fabrication
// and [123,151] hitTest override removed (guarded chapterApproachActions now
// rejects that mutation); ROP1-B115 old-coordinate provenance is retained
// below only as a separate generic hitTest diagnostic control.
const job = { prefix: { start_map: 105, max_frames: 3000, step_ms: 55, confirm_every: 1, host_call_limit: 80000000,
  actions: chapterApproachActions(route.slice(0, 101), m.originalContext) }, entry: structuredClone(WALL_ENTRY), keys: wallKeys() };

test('wall continuation pins only menu, coordinate and103 key inputs', () => {
  assert.equal(job.keys.length, 103); assert.deepEqual(job.keys.slice(0, 4), [53, 50, 52, -16]);
  assert.equal(job.keys.filter(k => k === 53).length, 93);
  assert.deepEqual(job.entry, { id: '102', keys: [-16, 53, 53, 53], world: [149, 54] });
  assert.equal(job.prefix.actions.length, 101);
  assert.deepEqual(job.prefix.actions[34].world, [118, 146], 'step 35 uses the reviewed authored floor');
  const badRoute = structuredClone(route.slice(0, 101));
  badRoute[34].action.inspect = 16; badRoute[34].eventId = 16;
  assert.throws(() => chapterApproachActions(badRoute, m.originalContext), /Unreviewed chapter input plan/,
    'historical mutated step 35 must be rejected');
});

test('original wall render-key-process ordering, cap and real exit are byte-pinned', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const c = nativeWallContract(bytes); assert.equal(c.exit.success_flags[0], 104); assert.equal(c.reviewed.length, 6);
  const bad = Buffer.from(bytes); bad[1000] ^= 1; assert.throws(() => nativeWallContract(bad));
});

test('read-only live-bank projection agrees at idle and does not export or restore a busy save', () => {
  assert.equal(route[34].action.inspect, 9);
  assert.equal(route[34].eventId, 9);
  // ROP1-B115 generic old-coordinate diagnostic control (separate from story
  // routing): port layout at [123,151] hits sprite 6 / event 9; APK layout
  // (sprite 6 not moved to (117,149)) falls through to zone 16.
  const map4 = m.mapsJson.maps.find(x => x.id === 4);
  const s4 = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }); s4.enterMap(4);
  const snap4 = s4.snapshot();
  const base4 = { doors: snap4.doors, zones: snap4.zones, spriteMotions: { '6': 1 } };
  assert.deepEqual(m.actions.hitTest({ x: 123, y: 151 },
    { ...base4, objPos: { '5:6': { x: 117, y: 149 } } }, map4, m.sprites),
    { kind: 'sprite', index: 6, eventId: 9 });
  assert.equal(m.actions.hitTest({ x: 123, y: 151 },
    { ...base4, objPos: { '4:6': { x: 117, y: 149 } } }, map4, m.sprites)?.eventId,
    16, 'B115 APK-layout control still selects event 16 at the old coordinate');
  let s;
  const prefix = replayWebStory(m, corpus, job.prefix, route.slice(0, 101), v => { s = v; });
  assert.deepEqual(prefix.phases.find(p => p.id === '35').hit, { kind: 'sprite', eventId: 9, index: 6 },
    'real phase 35 contact at the reviewed [118,146] coordinate');
  assert.deepEqual(projectLiveStoryBanks(s), projectStoryBanks(s));
  const saved = JSON.stringify(prefix);
  s.inspect(2); assert.equal(JSON.stringify(prefix), saved, 'Continuation must not append to prefix observations');
  assert.throws(() => replayWebStory(m, corpus, job.prefix, route.slice(0, 101), {}));
});

test('web earns the hammer and completes real mini actions, consumes it and reaches map19', () => {
  const w = replayWebWall(m, corpus, job, route);
  assert.deepEqual(w.prefix.phases.find(p => p.id === '35').hit, { kind: 'sprite', eventId: 9, index: 6 });
  // Approved ROP1-B270: the prefix route re-enters Map 3 with switch 18 set,
  // so the synthetic o33(6,4,0) zone re-hide (APPROVED_CORRECTED_INSTRUCTION_SITES,
  // synthetic: true) adds one instruction observation here.
  // Approved ROP1-B383 / B384 / B385 add no instruction observation here:
  // they are APPROVED_SIDE_EFFECTS (src/game/vm.js) with no
  // instruction-count difference, so the web prefix stays at 1903 (with B270).
  assert.equal(w.prefix.instructions.length, 1903); assert.equal(w.prefix.phases.at(-1).map, 17);
  assert.deepEqual(w.maps, [17, 19]); assert.deepEqual(w.phases.map(p => [p.id, p.map]), [['102', 17], ['103', 19]]);
  assert.equal(w.instructions.length, 33); assert.equal(w.phases[0].hit.eventId, 2);
  assert.equal(w.phases[0].banks._bag, '1d' + 'ff'.repeat(14)); assert.equal(w.phases[1].banks._bag, 'ff'.repeat(15));
  assert.equal(w.result.outcome, 'success'); assert.equal(w.result.successFlag, 104);
  assert.equal(w.steps.length, 103); assert.equal(w.steps[0].after.popup, -1);
  for (const i of [1, 2, 3, 19]) assert.deepEqual(w.steps[i].after, w.steps[i].before);
  assert.deepEqual(w.steps.at(-1).before.counters, [15, 15, 15, 15, 15, 15]);
  assert.equal(w.steps.at(-1).before.popup, 2); assert.deepEqual(w.steps.at(-1).after, { alive: false });
  for (const mutate of [j => j.entry.world[0]++, j => j.entry.keys.pop(), j => j.keys.pop(),
    j => { j.prefix.actions[34].world = [123, 151]; }]) {
    const bad = structuredClone(job); mutate(bad); assert.throws(() => replayWebWall(m, corpus, bad, route));
  }
});

test('native mini projection reads actual allocation bytes and rejects malformed captures', () => {
  const banks = { _switchChar: '00'.repeat(7), _switchKeyword: '00'.repeat(21), _switchQuest: '00'.repeat(14),
    _switchEvent: '00'.repeat(27), _switchMap: '00'.repeat(60), _switchUnder: '00'.repeat(3), _switchNPC: '00'.repeat(143),
    _switchEnd: '00'.repeat(3), _useData: 'ff'.repeat(3), _bag: 'ff'.repeat(15), _cntClear: '00', _idxEdgeMap: 'ff'.repeat(4) };
  const v = { snapshot: { banks }, id: 0, info: { pointer: 0x30100000, allocation_size: 24, hex: '00'.repeat(12) + 'ff' },
    wall: { pointer: 0x30100100, allocation_size: 68, hex: '0005' + '0f'.repeat(6) + '00000000' } };
  assert.deepEqual(nativeWallProjection(v), { alive: true, id: 0, popup: -1, selected: 5, counters: [15, 15, 15, 15, 15, 15] });
  assert.deepEqual(nativeWallProjection({ ...v, id: -1, info: null, wall: null }), { alive: false });
  for (const mutate of [v => v.info.allocation_size = 13, v => v.wall.pointer = 0,
    v => v.wall.hex = '0006' + v.wall.hex.slice(4), v => v.info.hex = '00', v => v.id = 1,
    v => v.snapshot.banks._useData = '00']) {
    const bad = structuredClone(v); mutate(bad); assert.throws(() => nativeWallProjection(bad));
  }
});

test('an incomplete or unsealed-prefix shape cannot be promoted by the view adapter', () => {
  assert.throws(() => wallPrefixView({ schema_version: 1, kind: 'original-arm-earned-wall-story', status: 'INCOMPLETE', error: null }));
  assert.throws(() => wallPrefixView({ schema_version: 1, kind: 'original-arm-earned-wall-story', status: 'WALL_STORY_BOUNDARY_REACHED', error: null,
    prefix_boundary: { counts: { calls: 999 } }, job }));
});

test('Python and JS wall plans agree and unknown state/result inputs fail closed', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const code = `import json,sys,copy
sys.path.insert(0, ${JSON.stringify(resolve(root, 'tools/rop-audit'))})
from rop1_native_wall_story_cpu import validate_job,wall_keys
j=json.load(sys.stdin);validate_job(j);assert wall_keys()==j['keys']
for key,value in [('banks',{}),('result',1),('restore',{}),('script',[])]:
    bad=copy.deepcopy(j);bad[key]=value
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('State injection accepted')
for kind in ['bool','entry','keys','prefix']:
    bad=copy.deepcopy(j)
    if kind=='bool':bad['keys'][0]=True
    elif kind=='entry':bad['entry']['world'][0]+=1
    elif kind=='keys':bad['keys'].pop()
    else:bad['prefix']['actions'].pop()
    try:validate_job(bad)
    except ValueError:pass
    else:raise AssertionError('Unreviewed input accepted')
`;
  const r = spawnSync(python, ['-c', code], { input: JSON.stringify(job), encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(r.error, undefined); assert.equal(r.status, 0, r.stderr);
});
});

// --- tests/rop-audit-rop1-noevent-priority-cpu.test.js ---
await __suiteDescribe("rop-audit-rop1-noevent-priority-cpu", async () => {
const root = resolve(__TESTS_DIR, '..');
const inside = { x: 23, y: 119 }, outside = { x: 23, y: 110 }, hit = { kind: 'zone', index: 0, eventId: 4 };
function fixture() {
  const p = { index: 0, x: 32, y: 129, seq: 0, visible: true, eventId: null, resourceId: 94 };
  return { key: '32/0/0', map: 32, blocker: p, edge_map: [-1, -1, -1, 3], layout: { sprites: [p], doors: [], zones: [{ x: 1, y: 76, w: 43, h: 48, eventId: 4, enabled: true }] }, raw_doors: [],
    witness: { world: inside, hit }, probes: [{ world: inside, model_hit: hit }, { world: outside, model_hit: hit }] };
}
function fakeNative(c) {
  const b = Buffer.alloc(44), p = c.blocker; b.writeInt16LE(p.x, 0); b.writeInt16LE(p.y, 2); b.writeInt32LE(p.resourceId, 4); b[16] = 1; b.writeInt32LE(-999, 28);
  const observations = [{ watch: 'EventMgr_OnEventMsgOkKey' }, { read: { symbol: '_idxEdgeMap' }, hex: 'ffffff03' }, { read: { symbol: '_cAniObj' }, hex: b.toString('hex') }];
  for (const [point, selected] of [[inside, -999], [outside, 4], [inside, -999], [inside, 4]]) {
    const values = [point.x, point.y, point.x - 4, point.y - 4, 14, 14, 0, selected];
    QUERY_CALLS.forEach((call, i) => observations.push({ call, r0: values[i] >>> 0 }));
  }
  observations.push({ call: 'Cursor_doingOkKey', r0: 0 });
  return { status: 'CALLS_RETURNED', observations, observed_calls: [] };
}

test('signed negative-one collision has a real integer region, plus a one-pixel control halo', () => {
  const rect = { x: 33, y: 129, w: -1, h: -1 }, dims = { w: 300, h: 220 };
  assert.equal(blockerHalo(rect, dims, 0).length, 196); assert.equal(blockerHalo(rect, dims).length, 256);
  assert.ok(blockerHalo(rect, dims, 0).every(p => signedOverlap(p, rect)));
  assert.equal(blockerHalo(rect, dims).filter(p => signedOverlap(p, rect)).length, 196);
  assert.deepEqual(blockerHalo({ ...rect, w: 0 }, dims), []);
  assert.throws(() => blockerHalo({ ...rect, w: 0.5 }, dims)); assert.throws(() => blockerHalo(rect, dims, 3));
});

test('native commands use full original selector and actual OK; hidden blocker is an explicit separate control', () => {
  const c = fixture(), commands = noeventCommands([c]);
  assert.equal(commands.filter(a => a.call === 'Cursor_CheckObject').length, 4);
  assert.equal(commands.filter(a => a.call === 'Cursor_doingOkKey').length, 1);
  assert.ok(commands.some(a => a.watch === 'EventMgr_OnEventMsgOkKey'));
  assert.ok(commands.some(a => a.call === 'Objects_setShow' && JSON.stringify(a.args) === '[5,0,0]'));
  assert.ok(!commands.some(a => a.write || a.call === 'EventMgr_onFunctions' || a.call === 'EventMgr_checkEvent'));
  assert.throws(() => noeventCommands([])); assert.throws(() => noeventCommands([c, c, c, c]));
});

test('target comparison keeps a blocked click, matching neighbor and hidden-object counterfactual separate', () => {
  const c = fixture(), r = compareNoeventResults([c], fakeNative(c));
  assert.deepEqual(r.rows[0].summary, { probes: 2, differences: 1, equal: 1, original_rejects_web_target: 1 });
  assert.equal(r.rows[0].witness_native_event, -999); assert.equal(r.rows[0].counterfactual_hidden_native_event, 4);
  assert.equal(r.rows[0].counterfactual_matches_web, true); assert.deepEqual(r.native_ok_dispatches, []);
});

test('lost, reordered and surplus native observations cannot be treated as matching', () => {
  const c = fixture(), full = fakeNative(c);
  for (const change of [r => r.observations.pop(), r => r.observations.splice(3, 1), r => r.observations.push({ call: 'getCursorX', r0: 23 }),
    r => { r.observations[3].call = 'getCursorY'; }, r => { r.status = 'INCOMPLETE'; }]) {
    const r = structuredClone(full); change(r); assert.throws(() => compareNoeventResults([c], r));
  }
});

test('cursor clamp, active edge, collision dimensions and supplied native layout are verified', () => {
  const c = fixture(), full = fakeNative(c);
  for (const field of ['getCursorX', 'getCursorColW', 'Cursor_GetCurCanMoveEdge']) {
    const r = structuredClone(full); r.observations.find(o => o.call === field).r0++; assert.throws(() => compareNoeventResults([c], r), /cursor\/edge\/shape/);
  }
  const bad = structuredClone(full); bad.observations[2].hex = '00'.repeat(44); assert.throws(() => compareNoeventResults([c], bad), /object projection/);
});

test('a real unexpected native event dispatch is retained, never relabeled zero', () => {
  const c = fixture(), r = fakeNative(c); r.observed_calls.push({ name: 'EventMgr_OnEventMsgOkKey', args: [4] });
  assert.equal(compareNoeventResults([c], r).native_ok_dispatches.length, 1);
  r.observed_calls.push({ name: 'unknown' }); assert.throws(() => compareNoeventResults([c], r));
});

test('normal ending15 inputs earn all nine map32 candidate motions, with real model inspection witnesses', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  // Unit discovery fixture reconstructed from committed collision results, not
  // a replacement native oracle and not a dependency on ignored scratch logs.
  // The original-native rectangles live in a test fixture: the audit document
  // that used to hold them was removed by e9ca16f61 (historical evidence).
  const index = { collision: JSON.parse(readFileSync(resolve(root, 'tests/fixtures/rop1-collision-native-differences.json'), 'utf8')) };
  const differences = new Map(index.collision.differences.map(r => [`${r.map}/${r.index}/${r.motion}`, r]));
  const rows = collisionCases(m, corpus, m.mapsJson.maps.map(m => m.id)).map(r => ({ ...r,
    native: differences.get(`${r.map}/${r.index}/${r.motion}`)?.native ?? r.model ?? { x: 0, y: 0, w: 0, h: 0 } }));
  const plan = await collectNoeventCases(root, { original_map_digest: corpus.raw_map_digest, rows }, [15]);
  assert.equal(plan.cases.length, 9); assert.ok(plan.cases.every(c => c.map === 32 && c.source.ending === 15));
  assert.deepEqual(new Set(plan.cases.map(c => c.blocker.index)), new Set([3, 4, 5]));
  assert.deepEqual(new Set(plan.cases.map(c => c.blocker.seq)), new Set([0, 1, 2]));
  assert.ok(plan.cases.every(c => c.witness.executed.length && c.probes.length === 256));
  await assert.rejects(collectNoeventCases(root, { original_map_digest: corpus.raw_map_digest, rows: [] }, [15]), /Missing original/);
});

test('priority CLI rejects unknown, duplicate, missing options and evidence overwrites', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-noevent-priority-cpu-audit.mjs');
  for (const args of [['--output', script], ['--root'], ['--root', root, '--root', root], ['--bad']]) assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
});

// --- tests/rop-audit-rop1-object-collision-cpu.test.js ---
await __suiteDescribe("rop-audit-rop1-object-collision-cpu", async () => {
const one = model => [{ map: 24, index: 1, motion: 1, model }];
const native = values => ({ status: 'CALLS_RETURNED', observations: values.map((v, i) => ({ call: COLLISION_CALLS[i], r0: v >>> 0 })) });
test('negative native dimensions survive decoding and are never called zero/empty', () => {
  const r = compareCollisions(one({ x: 141, y: 192, w: 255, h: 255 }), native([141, 192, -1, -1]));
  assert.equal(r[0].native.w, -1); assert.equal(r[0].native_zero_extent, false); assert.equal(r[0].equal, false);
});
test('positive matching rectangles and truly zero extents are controls, not forced differences', () => {
  assert.equal(compareCollisions(one({ x: 8, y: 9, w: 10, h: 11 }), native([8, 9, 10, 11]))[0].equal, true);
  assert.equal(compareCollisions(one(null), native([90, 80, 0, 1]))[0].equal, true);
});

test('observed empty-frame fallback and secondary-only rectangles remain distinct from signed extents', () => {
  const cases = one({ x: 0, y: 0, w: 24, h: 24 });
  cases[0].model_mode = 'missing-frame-fallback';
  assert.equal(compareCollisions(cases, native([0, 0, 0, 0]))[0].difference_kind, 'known-empty-frame-fallback');
  cases[0].model_mode = 'explicit-current-frame';
  cases[0].collision_records = [{ collisionA: { present: false }, collisionB: { present: true } }];
  assert.equal(compareCollisions(cases, native([0, 0, 0, 0]))[0].difference_kind, 'secondary-only-collision');
  assert.equal(compareCollisions(one({ x: 1, y: 2, w: 255, h: 255 }), native([1, 2, -1, -1]))[0].difference_kind, 'signed-extent');
});
test('missing, reordered or incomplete original observations fail closed', () => {
  for (const mutate of [r => r.observations.pop(), r => r.observations.reverse(), r => { r.status = 'INCOMPLETE'; }]) {
    const r = native([1, 2, 3, 4]); mutate(r); assert.throws(() => compareCollisions(one(null), r));
  }
});
test('commands use original map loader, motion setter and all four original geometry functions', () => {
  const commands = collisionCommands(one(null));
  assert.deepEqual(commands.at(-5), { call: 'AniObject_SetMotion', args: [1, 1] });
  assert.deepEqual(commands.slice(-4).map(c => c.call), COLLISION_CALLS);
  assert.ok(commands.some(c => c.call === 'onMsgLoadMap' && c.args[0] === 24));
  assert.ok(commands.every(c => !Object.hasOwn(c, 'write')));
});
test('earned hit probes must replay a real first-cycle route and do not edit flags or model targets', () => {
  const source = readFileSync(resolve(__TESTS_DIR, '../tools/rop-audit/rop1-object-collision-cpu-audit.mjs'), 'utf8');
  assert.match(source, /replayEnding\(m, corpus, id/); assert.match(source, /assert\.equal\(r\.review, null,/);
  assert.doesNotMatch(source, /setSwitch\w*\(|insertItem\(|\.enterMap\(|\.loadMap\(|\.deserialize\(/);
});

test('earned collision probes skip a hidden earlier motion state and use the later visible normal route', async () => {
  const root = resolve(__TESTS_DIR, '..'), m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const geometry = [{ map: 24, index: 1, motion: 1, equal: false, native: { x: 141, y: 192, w: -1, h: -1 } },
    { map: 24, index: 7, motion: 1, equal: false, native: { x: 119, y: 96, w: -20, h: -13 } }];
  const r = await earnedHitProbes(root, m, corpus, geometry, [1]);
  assert.equal(r.baseline_actions, 155); assert.deepEqual(new Set(r.probes.map(p => p.index)), new Set([1, 7]));
  assert.ok(r.probes.every(p => p.source.phase === 'first-cycle' && p.source.n === 150));
  assert.deepEqual(r.unprobed_cases, []);
});
test('bounded map chunks retain every object case exactly once without raising native runtime budgets', () => {
  const cases = Array.from({ length: 25 }, (_, map) => ({ map, index: 0, motion: 0, model: null }));
  const chunks = collisionChunks(cases, cases.map(c => c.map));
  assert.deepEqual(chunks.map(c => c.maps.length), [8, 8, 8, 1]); assert.deepEqual(chunks.flatMap(c => c.cases), cases);
  assert.throws(() => collisionChunks(cases, [], 8)); assert.throws(() => collisionChunks(cases, [0, 0], 8));
  assert.throws(() => collisionChunks(cases, cases.map(c => c.map), 99));
});
});

// --- tests/rop-audit-rop1-predicates-cpu.test.js ---
await __suiteDescribe("rop-audit-rop1-predicates-cpu", async () => {
const state = () => ({ eventBytes: Array(27).fill(0), underBytes: [0, 0, 0], charBytes: Array(7).fill(0), questBytes: Array(14).fill(0),
  itemSlots: [29], useData: [29, 0, 5], useCursorIdx: 0, cursorType: 1, clearCount: 1, triggerType: 255 });
test('predicate projection retains whole addressed bytes, including non-target bits', () => {
  const s = state(), before = predicateReadBytes(s, 11, [8, 255, 255]); s.eventBytes[1] = 128;
  assert.notDeepEqual(predicateReadBytes(s, 11, [8, 255, 255]), before);
  assert.deepEqual(predicateReadBytes(s, 11, [255, 255, 255]), []);
  s.charBytes[1] = 65; assert.deepEqual(predicateReadBytes(s, 5, [7, 1]), [65]);
  s.questBytes[2] = 19; assert.deepEqual(predicateReadBytes(s, 10, [11, 1]), [19]);
});
test('condition projections preserve native item/actor/cursor/clear/trigger inputs', () => {
  const s = state();
  assert.deepEqual(predicateReadBytes(s, 6, [1]), [1]); assert.deepEqual(predicateReadBytes(s, 7, [1]), [1]);
  assert.deepEqual(predicateReadBytes(s, 8, [29]), [29]); assert.deepEqual(predicateReadBytes(s, 9, [5]), [5]);
  assert.deepEqual(predicateReadBytes(s, 13, [255]), [255]); assert.deepEqual(predicateReadBytes(s, 14, [29]), [1, 29]);
  s.useData[0] = -1; assert.deepEqual(predicateReadBytes(s, 14, [29]), [1, -1]);
});
test('non-predicate and original out-of-bank access cannot be silently projected', () => {
  for (const [code, args] of [[4, [1, 0]], [5, [128, 0]], [10, [255, 0]], [11, [254, 255, 255]], [12, [24, 255, 255]]])
    assert.throws(() => predicateReadBytes(state(), code, args));
});
test('commands expose supplied native state and run original EventMgr through real Token parsing', () => {
  const c = predicateCommands([{ id: 0, state: 0, code: 14, operands: [29], expected: true }], [state()]);
  assert.deepEqual(c.at(-1), { call: 'EventMgr_onConditions', args: [14, { token_hex: '1d' }] });
  assert.equal(c.filter(c => c.write).length, 8);
  assert.deepEqual(c.find(c => c.write?.symbol === '_bag').write.hex, '1d' + 'ff'.repeat(14));
});
test('comparison fails closed on lost rows, wrong cursor or non-boolean native returns', () => {
  const cases = [{ id: 0, state: 0, expected: true }], states = [state()];
  const good = { status: 'CALLS_RETURNED', observations: [{ call: 'Cursor_getCursorType', r0: 1 }, { call: 'EventMgr_onConditions', r0: 1 }] };
  assert.equal(comparePredicateResults(cases, states, good)[0].equal, true);
  const diff = structuredClone(good); diff.observations[1].r0 = 0;
  assert.equal(comparePredicateResults(cases, states, diff)[0].equal, false);
  for (const bad of [{ ...good, observations: [] }, { ...good, observations: [{ call: 'Cursor_getCursorType', r0: 0 }, good.observations[1]] },
    { ...good, observations: [good.observations[0], { call: 'EventMgr_onConditions', r0: 2 }] }]) assert.throws(() => comparePredicateResults(cases, states, bad));
});
});

// --- tests/rop-audit-rop1-residual-entry.test.js ---
await __suiteDescribe("rop-audit-rop1-residual-entry", async () => {
const root = resolve(__TESTS_DIR, '..');
test('entry graph includes automatic, nested zone/edge and replacement sources; signed sentinel is not an event', () => {
  const map = { id: 1, sprites: [{ eventId: 3 }, { eventId: null }], doors: [{ eventId: 2 }] };
  const corpus = { conditions: [{ map: 1, code: 0, operands: [0, 10] }, { map: 1, code: 0, operands: [1, 255] }, { map: 1, code: 3, operands: [0, 0, 0, 0, 1, 1, 4] }], sites: [{ map: 1, opcode: 20, operands: [5] }, { map: 1, opcode: 20, operands: [255] }] };
  assert.deepEqual([...new Set(authoredEventSources(map, corpus).map(r => r.event))].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 10, 11]);
  corpus.conditions.push({ map: 1, code: 0, operands: [4, 10] }); assert.throws(() => authoredEventSources(map, corpus), /Out-of-bank/);
});
test('original direct callers retain automatic C1, timer C11 and inspect/edge/replacement paths', () => {
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')), r = nativeDispatchContract(bytes);
  assert.equal(r.direct_arm_callers.find(r => r.target === 0x3943c).addresses.length, 5);
  assert.deepEqual(r.direct_arm_callers.find(r => r.target === 0x392a8).addresses, [0x39420, 0x39464]);
  const bad = Buffer.from(bytes); bad[100] ^= 1; assert.throws(() => nativeDispatchContract(bad), /Unreviewed/);
});
test('30 residual sites have no authored source, never inflated into model execution credit', async () => {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), missing = JSON.parse(readFileSync(resolve(root, 'tests/fixtures/rop1-continuation-unexecuted-sites.json'))).unexecuted_sites; // the docs evidence file was removed by e9ca16f61; same 52-site list pinned verbatim
  const rows = residualEntries(m, corpus, missing), absent = rows.filter(r => !r.incoming.length);
  assert.deepEqual(absent.map(r => [r.map, r.function, r.sites.length]), [[19, 28, 9], [22, 25, 21]]);
  assert.ok(rows.find(r => r.map === 29).incoming.some(r => r.source.kind === 'edge-assignment'));
  assert.throws(() => residualEntries(m, corpus, [])); assert.throws(() => residualEntries(m, corpus, [...missing, missing[0]]));
});
test('entry census CLI refuses duplicate, unknown, missing and existing output arguments', () => {
  const p = resolve(root, 'tools/rop-audit/rop1-residual-entry-review.mjs');
  for (const args of [['--output', p, '--baseline', p], ['--root'], ['--root', root, '--root', root], ['--bad']]) assert.equal(spawnSync(process.execPath, [p, ...args], { windowsHide: true }).status, 2);
});
});

// --- tests/rop-audit-rop1-residual-flow.test.js ---
await __suiteDescribe("rop-audit-rop1-residual-flow", async () => {
const fn = id => ({ kind: 'func', id });
const cond = (code, ...operands) => ({ kind: 'cond', code, operands });
const branch = (...branches) => ({ kind: 'branch', branches });
const config = { events: [1, 2, 3, 4], quests: [22, 24] };
const state = { map: 20, event: 11, clear: 1, events: 15, quests: [1, 2], pending: null };

test('projection retains both unknown predicate outcomes, but known false AND bits reject', () => {
  assert.deepEqual(projectedPredicate(cond(11, 1, 99, 255), state, config), [false, true]);
  assert.deepEqual(projectedPredicate(cond(11, 1, 99, 255), { ...state, events: 0 }, config), [false]);
  assert.deepEqual(projectedPredicate(cond(11, 1, 2, 255), state, config), [true]);
  assert.deepEqual(projectedPredicate(cond(10, 24, 2), state, config), [true]);
  assert.deepEqual(projectedPredicate(cond(7, 2), state, config), [false]);
  assert.deepEqual(projectedPredicate(cond(6, 0), state, config), [false, true]);
  assert.throws(() => projectedPredicate(cond(15), state, config), /Unreviewed/);
});

test('first queued alternative wins even if a later guard in that alternative fails', () => {
  const ast = [branch([fn(1), cond(6, 0)], [fn(2)]), fn(3)];
  assert.deepEqual(conditionQueues(ast, () => [false]), [[1, 3]]);
  assert.deepEqual(conditionQueues([fn(7), cond(6, 0), fn(8)], () => [false]), [[7]]);
});

test('empty successful branch does not hide later branches; unknowns retain queue alternatives', () => {
  assert.deepEqual(conditionQueues([branch([cond(6, 0)], [fn(2)])], () => [true]), [[2]]);
  assert.deepEqual(conditionQueues([branch([cond(6, 0), fn(1)], [fn(2)]), fn(3)], () => [false, true]), [[1, 3], [2, 3]]);
  assert.throws(() => conditionQueues([{ kind: 'unknown' }], () => [true]));
});

test('event writes, quest writes and all displayed choices affect only tracked banks', () => {
  assert.equal(projectWrites([state], { opcode: 55, operands: [1, 0] }, config)[0].events, 14);
  assert.equal(projectWrites([state], { opcode: 55, operands: [99, 1] }, config)[0], state);
  assert.deepEqual(projectWrites([state], { opcode: 58, operands: [24, 7] }, config)[0].quests, [1, 3]);
  assert.deepEqual(projectWrites([{ ...state, quests: [0, 0] }], { opcode: 50, operands: [0, 1, 2, 3, 22, 23, 24] }, config).map(s => s.quests), [[1, 0], [0, 0], [0, 1]]);
  assert.deepEqual(state.quests, [1, 2]);
});

test('native kind0 retry preserves early flags and resets late quests only after a clear', () => {
  assert.deepEqual(projectRetry(state, config), { ...state, map: 16, event: 0, pending: null, quests: [0, 0] });
  assert.deepEqual(projectRetry({ ...state, clear: 0 }, config).quests, [1, 2]);
  const wider = { events: [1, 70, 97, 98, 112, 124, 128], quests: [0, 22, 24, 26] };
  assert.deepEqual(projectRetry({ ...state, events: 127, quests: [3, 2, 1, 3] }, wider),
    { ...state, map: 16, event: 0, events: 9, quests: [0, 0, 0, 3] });
});

function fixture(mini = false) {
  const defs = [
    { id: 105, nodes: [fn(0)], ops: [[55, 1, 1], [25, 0]] },
    { id: 0, nodes: [branch([cond(11, 1, 255, 255), fn(0)], [fn(1)])], ops: mini ? [[19, 0]] : [] },
    { id: 16, nodes: [], ops: [] },
  ];
  const maps = defs.map((d, i) => ({ id: d.id, sprites: [], doors: [], conditions: { chunks: [{ id: 0, hex: i.toString(16).padStart(2, '0') }] }, functions: { chunks: [{ id: 0 }, { id: 1 }] } }));
  const sites = defs.flatMap(d => d.ops.map(([opcode, ...operands], offset) => ({ map: d.id, chunk: 0, offset, opcode, operands })));
  return { m: { mapsJson: { maps }, script: { parseConditionChunk: b => defs[b[0]].nodes } }, corpus: { sites, conditions: [] } };
}

test('finite flow respects forced C0 before input and records no artificial function execution credit', () => {
  const { m, corpus } = fixture(), r = projectFlow(m, corpus);
  assert.ok(r.summary.fixed_point); assert.ok(r.function_states['0/0']); assert.ok(!r.function_states['0/1']);
  assert.ok(!r.idle_states['105']);
  assert.throws(() => projectFlow(m, corpus, { maxStates: 1 }), /budget/);
});

test('mini timeout opens the partial-reset retry edge; it cannot be omitted as a generic saved state', () => {
  const { m, corpus } = fixture(true), r = projectFlow(m, corpus);
  assert.ok(r.idle_states['16']?.length);
  assert.ok(r.states.some(n => n.via?.minigame_timeout_retry));
});

test('optional clock projection rejects inactive mini expiry but preserves an armed timeout retry', () => {
  const { m, corpus } = fixture(true);
  const off = projectFlow(m, corpus, { trackTimer: true });
  assert.ok(!off.states.some(n => n.via?.minigame_timeout_retry));
  const authored = fixture(); authored.m.mapsJson.maps.find(m => m.id === 0).doors.push({ eventId: 11 });
  assert.ok(projectFlow(authored.m, authored.corpus, { trackTimer: true }).states.some(n => n.state.map === 0 && n.state.event === 11 && !n.state.timerArmed));
  corpus.sites.splice(0, 0, { map: 105, chunk: 0, offset: -1, opcode: 22, operands: [5] });
  const on = projectFlow(m, corpus, { trackTimer: true });
  const retries = on.states.filter(n => n.via?.minigame_timeout_retry);
  assert.ok(retries.length); assert.ok(retries.every(n => n.state.timerArmed === false));
  const idle = fixture(); idle.corpus.sites.splice(0, 0, { map: 105, chunk: 0, offset: -1, opcode: 22, operands: [5] });
  assert.ok(projectFlow(idle.m, idle.corpus, { trackTimer: true }).states.some(n => n.via?.timer_expiry_event === 11 && !n.state.timerArmed));
  assert.deepEqual(projectWrites([{ ...state, timerArmed: true }], { opcode: 22, operands: [0] }, { ...config, trackTimer: true })[0], { ...state, timerArmed: false });
});

test('flow CLI rejects unknown/duplicate/missing options and existing-output overwrite', () => {
  const root = resolve(__TESTS_DIR, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-flow-review.mjs');
  for (const args of [['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});

test('retry native domain covers all tracked flag/quest/clear tuples with actual original reset calls', () => {
  const cases = retryCases(); assert.equal(cases.length, 768); assert.equal(new Set(cases.map(c => JSON.stringify([c.clear, c.events, c.quests]))).size, 768);
  const cmds = retryCommands(cases.slice(0, 384)); assert.equal(cmds.filter(c => c.call === 'GameOver_initGame').length, 384);
  assert.ok(cmds.filter(c => c.write).every(c => c.write.symbol === '_cntClear'));
  assert.throws(() => retryCommands(cases)); assert.throws(() => retryCommands([]));
});

test('retry comparator rejects lost/reordered outputs and retains actual differences', () => {
  const c = retryCases()[1], commands = retryCommands([c]);
  const output = cmd => cmd.call === 'getSwitchQuest' && cmd.args[0] === 24 ? 1 : 0;
  const observations = commands.map(cmd => cmd.call ? { call: cmd.call, r0: output(cmd) } : { supplied_state: cmd.write });
  const calls = commands.filter(cmd => cmd.call).map(cmd => ({ name: cmd.call, args: cmd.args ?? [], args_at_return: [output(cmd), 0, 0, 0] }));
  const native = { status: 'CALLS_RETURNED', observations, calls };
  assert.equal(compareRetry([c], native)[0].equal, true);
  const changed = structuredClone(native); changed.observations.at(-1).r0 = 2; changed.calls.at(-1).args_at_return[0] = 2;
  assert.equal(compareRetry([c], changed)[0].equal, false);
  assert.throws(() => compareRetry([c], { ...native, observations: observations.slice(1) }));
  const reordered = structuredClone(native); reordered.calls.at(-1).args = [22]; assert.throws(() => compareRetry([c], reordered));
  const wrongState = structuredClone(native); wrongState.observations.find(o => o.supplied_state).supplied_state.hex = '02';
  assert.throws(() => compareRetry([c], wrongState));
  const wrongReturn = structuredClone(native); wrongReturn.calls.at(-1).args_at_return[0] = 2;
  assert.throws(() => compareRetry([c], wrongReturn));
});
});

// --- tests/rop-audit-rop1-residual-object.test.js ---
await __suiteDescribe("rop-audit-rop1-residual-object", async () => {
const objects = { sprites: [{ map: 2, index: 0, emptyMotions: [1] }], zones: [{ map: 15, index: 5, condition: 0, offset: 70, event: 8 }] };
const config = { events: [15], quests: [], objects };
const state = { map: 2, event: null, clear: 0, events: 1, quests: [], pending: null, npc: [0], zones: [false] };
const c = { map: 2, index: 0, resource: 6, motion: 1, clear: 0, native: { x: 104, y: 160, w: 0, h: 0 } };

test('four declared lanes cover exactly the outstanding functions, with clock refinement only where needed', () => {
  const lanes = objectLanes(); assert.deepEqual(lanes.map(l => `${l.map}/${l.function}`), ['2/16', '15/13', '24/21', '28/12']);
  assert.equal(lanes[0].options.trackTimer, true); assert.ok(lanes[0].options.events.includes(15));
  assert.ok(lanes.slice(1).every(l => !l.options.trackTimer));
  assert.deepEqual(lanes.flatMap(l => l.options.objects.sprites.flatMap(s => s.emptyMotions)), [1, 0, 1, 2, 1, 2]);
});

test('original op30 projection persists only the declared map/index and retry preserves these banks', () => {
  const updated = projectWrites([state], { opcode: 30, operands: [0, 1] }, config)[0];
  assert.deepEqual(updated.npc, [1]); assert.deepEqual(state.npc, [0]);
  assert.deepEqual(projectWrites([updated], { opcode: 30, operands: [1, 0] }, config)[0].npc, [1]);
  assert.deepEqual(projectWrites([{ ...updated, map: 15 }], { opcode: 30, operands: [0, 0] }, config)[0].npc, [1]);
  assert.deepEqual(projectRetry(updated, config).npc, [1]);
  assert.deepEqual(projectMapEntry(updated, 15, config).zones, [true]);
  assert.deepEqual(projectMapEntry(updated, 16, config).zones, [false]);
});

test('tracked zero colliders and hidden zones reject only their own input sources', () => {
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 0 }, state, config), true);
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 0 }, { ...state, npc: [1] }, config), false);
  assert.equal(projectedInputAllowed({ kind: 'doors', index: 0 }, { ...state, npc: [1] }, config), true);
  assert.equal(projectedInputAllowed({ kind: 'sprites', index: 1 }, { ...state, npc: [1] }, config), true);
  const zone = { kind: 'zone-assignment', site: { chunk: 0, offset: 70 } };
  assert.equal(projectedInputAllowed(zone, { ...state, map: 15 }, config), false);
  assert.equal(projectedInputAllowed(zone, { ...state, map: 15, zones: [true] }, config), true);
  assert.equal(projectedInputAllowed({ ...zone, site: { chunk: 0, offset: 78 } }, { ...state, map: 15 }, config), true);
  assert.equal(projectedInputAllowed({ kind: 'map-entry' }, state, config), false);
  assert.equal(projectedInputAllowed({ kind: 'event-replacement' }, state, config), false);
  assert.equal(projectedInputAllowed({ kind: 'timer-expiry' }, state, config), true);
});

test('zone visibility is scene-local, op33 tests equality to one, and map reentry rebuilds defaults', () => {
  const live = { ...state, map: 15, zones: [true] };
  for (const show of [0, 1, 2, 255]) assert.deepEqual(projectWrites([live], { opcode: 33, operands: [6, 5, show] }, config)[0].zones, [show === 1]);
  assert.deepEqual(projectWrites([live], { opcode: 33, operands: [5, 5, 0] }, config)[0].zones, [true]);
  assert.deepEqual(projectWrites([live], { opcode: 33, operands: [6, 6, 0] }, config)[0].zones, [true]);
  assert.deepEqual(projectMapEntry({ ...live, zones: [false] }, 15, config).zones, [true]);
});

function fixture({ zone = false, guarded = false, replacement = false } = {}) {
  const fn = id => ({ kind: 'func', id }), cond = (code, operands, offset = 0) => ({ kind: 'cond', code, operands, offset });
  const defs = [
    { id: 105, tree: [fn(0)], sprites: [] },
    { id: 2, tree: zone ? [...(guarded ? [cond(6, [0])] : []), fn(0), cond(3, [10, 0, 10, 0, 4, 4, 7], 20)] : [fn(0)], sprites: [{ eventId: 7 }] },
    { id: 16, tree: [], sprites: [] },
  ];
  const m = { mapsJson: { maps: defs.map((d, i) => ({ id: d.id, sprites: d.sprites, doors: [], conditions: { chunks: [{ id: 0, hex: i.toString(16).padStart(2, '0') }, { id: 7, hex: 'ff' }] }, functions: { chunks: [{ id: 0 }, { id: 1 }] } })) },
    script: { parseConditionChunk: b => b[0] === 255 ? [fn(1)] : defs[b[0]].tree } };
  const corpus = { sites: [{ map: 105, chunk: 0, offset: 0, opcode: 25, operands: [2] },
    { map: 2, chunk: 0, offset: 0, opcode: 30, operands: [0, 1] }, ...(zone ? [{ map: 2, chunk: 0, offset: 3, opcode: 33, operands: [6, 0, 0] }] : []),
    ...(replacement ? [{ map: 2, chunk: 0, offset: 7, opcode: 20, operands: [0] }] : [])],
  conditions: zone ? [{ map: 2, chunk: 0, offset: 20, code: 3, operands: [10, 0, 10, 0, 4, 4, 7] }] : [] };
  const options = { events: [], quests: [], objects: { sprites: [{ map: 2, index: 0, emptyMotions: [1] }], zones: zone ? [{ map: 2, index: 0, condition: 0, offset: 20, event: 7 }] : [] } };
  return { m, corpus, options };
}

test('forced entry writes close sprite inputs; hidden entry zone is set before queued hide function', () => {
  for (const zone of [false, true]) {
    const f = fixture({ zone }), flow = projectFlow(f.m, f.corpus, f.options);
    assert.ok(flow.summary.fixed_point); assert.ok(!flow.function_states['2/1']);
    assert.ok(flow.states.filter(n => n.state.map === 2 && n.state.event === null).every(n => n.state.npc[0] === 1 && (!zone || !n.state.zones[0])));
    const ungated = projectFlow(f.m, f.corpus, { events: [], quests: [] }); assert.ok(ungated.function_states['2/1']);
  }
});

test('projection refuses repeated or conditional zone setup and unreviewed NPC reset/restore domains', () => {
  for (const opts of [{ zone: true, guarded: true }, { zone: true, replacement: true }]) {
    const f = fixture(opts); assert.throws(() => projectFlow(f.m, f.corpus, f.options));
  }
  for (const map of [17, 20, 100]) {
    const f = fixture(); f.options.objects.sprites[0].map = map; assert.throws(() => projectFlow(f.m, f.corpus, f.options));
  }
  const bad = fixture(); bad.corpus.sites[1].operands[1] = 4; assert.throws(() => projectFlow(bad.m, bad.corpus, bad.options));
});

function fakeNative(commands, result = () => 0, read = () => '') {
  return { status: 'CALLS_RETURNED',
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: (c.args ?? []).map(a => typeof a === 'number' ? a : 0x30000100), args_at_return: [result(c), 0, 0, 0] })),
    observations: commands.map(c => c.call ? { call: c.call, r0: result(c) } : c.read ? { read: c.read, hex: read(c) } : { supplied_state: c.write }) };
}

test('native persistence compares live, reload and retry on all clear tiers with original op30 tokens', () => {
  const cases = persistenceCases([c]); assert.deepEqual(cases.map(c => c.clear), [0, 1, 2]);
  const commands = persistenceCommands([c]);
  assert.deepEqual(commands.find(c => c.call === 'EventMgr_setObjScript').args, [30, { token_hex: '0001' }]);
  assert.equal(commands.filter(c => c.call === 'GameOver_initGame').length, 1);
  const read = Buffer.alloc(44); read.writeInt32LE(1, 36); read.writeInt32LE(6, 4);
  const result = cmd => cmd.call === 'getSwitchNpc' || cmd.call === 'getSwitchEvent' ? 1 : cmd.call === 'getEvtObjColX' ? 104 : cmd.call === 'getEvtObjColY' ? 160 : 0;
  const native = fakeNative(commands, result, () => read.toString('hex'));
  assert.deepEqual(comparePersistence([c], native).map(r => r.equal), [true, true, true]);
  const bad = structuredClone(native); const bytes = Buffer.from(bad.observations.find(o => o.read).hex, 'hex'); bytes.writeInt32LE(0, 36); bad.observations.find(o => o.read).hex = bytes.toString('hex');
  assert.equal(comparePersistence([c], bad)[0].equal, false);
  const wrongAddress = structuredClone(native); wrongAddress.observations.find(o => o.read).read.offset = 44; assert.throws(() => comparePersistence([c], wrongAddress));
  assert.throws(() => comparePersistence([c], { ...native, calls: native.calls.slice(1) }));
  assert.throws(() => persistenceCommands([])); assert.ok(OBJECT_FLAGS.includes(61));
});

test('zone selection compares real event8 with visible and hidden controls without hiding mismatches', () => {
  const z = { motion: 0, show: 1, setup: [[52, 0, 121, 0, 12, 45, 8]], points: [{ x: 52, y: 130 }] };
  const commands = zoneCommands([z]), native = fakeNative(commands, cmd => cmd.call === 'Cursor_getCurEvtNum' ? 8 : 0);
  assert.equal(compareZones([z], native)[0].equal, true);
  const hidden = { ...z, show: 0 }, hiddenNative = fakeNative(zoneCommands([hidden]), cmd => cmd.call === 'Cursor_getCurEvtNum' ? 9 : 0);
  assert.equal(compareZones([hidden], hiddenNative)[0].equal, true);
  const wrong = fakeNative(zoneCommands([hidden]), cmd => cmd.call === 'Cursor_getCurEvtNum' ? 8 : 0);
  assert.equal(compareZones([hidden], wrong)[0].equal, false);
  assert.throws(() => compareZones([z], { ...native, observations: native.observations.slice(1) }));
});

test('object CLI refuses unknown, missing, duplicate options and overwrite', () => {
  const root = resolve(__TESTS_DIR, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-object-review.mjs');
  for (const args of [['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});

test('runner inventory excludes only the unused disassembler and keeps launcher, CPU and projection code', () => {
  const files = objectRunnerFiles(); assert.ok(!Object.hasOwn(files, 'native_elf.py'));
  for (const name of ['run-native-elf.mjs', 'rop1_native_cpu.py', 'rop1-residual-object-review.mjs', 'rop1-residual-flow-review.mjs', 'source-fingerprint.mjs'])
    assert.match(files[name], /^[a-f0-9]{64}$/);
});

test('imported CPU records require unchanged source, guest, geometry, runtime and successful comparisons', () => {
  const file = resolve(__TESTS_DIR, '../tools/rop-audit/rop1_native_cpu.py');
  const runtime = { files: { [file]: sha(readFileSync(file)) } };
  const report = { audit_kind: 'object-refined-residual-flow', pack: 1, status: 'INCOMPLETE', error: null,
    source_before: { fingerprint: 'source' }, source_after: { fingerprint: 'source' }, geometry: { sha256: 'geometry' } };
  const job = { kind: 'persistence', status: 'CALLS_RETURNED', guest_sha256: 'guest', runtime, error: null };
  const raw = { status: 'CALLS_RETURNED', guest_sha256: 'guest', runtime_before: runtime, runtime_after: runtime };
  const expected = { source: 'source', geometry: 'geometry', guest: 'guest', kind: 'persistence', commands: 'commands' };
  assert.doesNotThrow(() => validateImportedCpu(report, job, raw, expected));
  for (const mutate of [r => { r.error = 'prior failure'; }, r => { r.source_after.fingerprint = 'changed'; }, r => { r.geometry.sha256 = 'other'; }]) {
    const bad = structuredClone(report); mutate(bad); assert.throws(() => validateImportedCpu(bad, job, raw, expected));
  }
  assert.throws(() => validateImportedCpu(report, { ...job, commands_sha256: 'other' }, raw, expected));
  const drift = structuredClone(raw); drift.runtime_after.files[file] = 'bad'; assert.throws(() => validateImportedCpu(report, job, drift, expected));
  const changed = { files: { [file]: 'bad' } }; assert.throws(() => validateImportedCpu(report, { ...job, runtime: changed }, { ...raw, runtime_before: changed, runtime_after: changed }, expected));
});
});
