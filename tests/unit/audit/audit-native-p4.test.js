// Consolidated unit suite (10 source files): tests/unit/audit/audit-native-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { readEndingPlans, replayEnding } from '../../../tools/rop-audit/rop1-all-endings-review.mjs';
import { checkpointContext, checkpointMemory } from '../../../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';
import { currentCpuRuntimeEvidence, sha, verifyCpuRuntime } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { reviewContinuations } from '../../../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { verifyNativeCommands } from '../../../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { projectFlow, projectRetry } from '../../../tools/rop-audit/rop1-residual-flow-review.mjs';
import { CLOCK_FLOW, clockCases, clockCommands, compareClocks, compareExtendedReset, extendedResetCases, extendedResetCommands, timerFields } from '../../../tools/rop-audit/rop1-residual-timer-review.mjs';
import { inputOnlyPlan, reviewRouteVariants, routeVariations } from '../../../tools/rop-audit/rop1-route-variants-review.mjs';
import { checkpointReadback, compareSaveProfiles, dirtyCheckpointFields, endingIds, expectedEndings, observeLoad, projectCheckpoint, saveProfileCommands } from '../../../tools/rop-audit/rop1-save-profile-review.mjs';
import { applyStoryAction, drainStory, playStoryMini, replayFirstCycle, routeTuple } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { targetedPlans } from '../../../tools/rop-audit/rop1-targeted-inputs-review.mjs';
import { compareTimerLoad, TIMER_FLOW, timerLoadCases, timerLoadCommands, webTimerLoads } from '../../../tools/rop-audit/rop1-timer-rearm-review.mjs';
import { titleCpuCommands, verifyTitleAuditParent } from '../../../tools/rop-audit/rop1-title-cpu-audit.mjs';
import { readVmCorpus } from '../../../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { projectWallHeap, wallRenderCommands, wallRenderPlan } from '../../../tools/rop-audit/rop1-wall-render-cpu-audit.mjs';
import { auditWorkflowResult, ROP1_DIMENSIONS, unwrapWorkflowPayload } from '../../../tools/rop-audit/verify-result.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop-audit-rop1-residual-timer.test.js ---
await __suiteDescribe("rop-audit-rop1-residual-timer", async () => {
function fakeNative(commands, result = () => 0, read = () => Buffer.alloc(56).toString('hex')) {
  return { status: 'CALLS_RETURNED', observed_calls: [],
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: (c.args ?? []).map(a => typeof a === 'number' ? a : 0x30000100), args_at_return: [result(c), 0, 0, 0] })),
    observations: commands.map(c => c.call ? { call: c.call, r0: result(c) } : c.read ? { read: c.read, hex: read(c) } : c.write ? { supplied_state: c.write } : c) };
}
test('clock domain crosses cold/off/warm/rearm, pause, both owners and all three expiry boundaries', () => {
  const cases = clockCases(); assert.equal(cases.length, 72);
  assert.equal(new Set(cases.map(c => JSON.stringify([c.mode, c.pause, c.owner, c.delta]))).size, 72);
  assert.equal(cases.filter(c => c.expired).length, 32);
  const commands = clockCommands(cases), times = commands.filter(c => c.clock_ms !== undefined).map(c => c.clock_ms);
  assert.ok(times.every((n, i) => !i || n >= times[i - 1]));
  assert.ok(commands.filter(c => c.read).every(c => c.read.symbol === 'mainFrame' && c.read.offset === 8));
  assert.ok(!commands.some(c => c.write)); assert.throws(() => clockCommands([]));
});
test('timer POD uses GameFrame layout, rejects short or unsafe numeric data', () => {
  const bytes = Buffer.alloc(56); bytes.writeBigUInt64LE(300000n, 8); bytes.writeBigUInt64LE(4000n, 24); bytes[32] = 1; bytes.writeUInt32LE(1234, 52);
  assert.deepEqual(timerFields(bytes.toString('hex')), { limit: 300000, start: 0, accumulated: 4000, paused: 1, image: 1234 });
  assert.throws(() => timerFields('00')); bytes.writeBigUInt64LE(1n << 60n, 8); assert.throws(() => timerFields(bytes.toString('hex')));
});
test('native clock comparison binds input order, timer readback and actual mini handoff', () => {
  const c = clockCases().find(c => c.mode === 'five' && !c.pause && c.owner === 1 && c.delta === 0), commands = clockCommands([c]);
  const before = Buffer.alloc(56); before.writeBigUInt64LE(300000n, 8); before.writeUInt32LE(1234, 52); let reads = 0;
  const r = fakeNative(commands, cmd => cmd.call === 'getSwitchEvent' ? 1 : 0, () => reads++ ? Buffer.alloc(56).toString('hex') : before.toString('hex'));
  r.observed_calls = [{ name: 'GameFrame_drawTimer', args: [1] }, { name: 'GameFrame_TimerOff', args: [] },
    { name: 'GameOver_OnMsgOpen', args: [0] }, { name: 'getSwitchEvent', args: [110] }];
  assert.equal(compareClocks([c], r)[0].equal, true);
  const changed = structuredClone(r), at = changed.observations.findIndex(o => o.read);
  const wrong = Buffer.from(changed.observations[at].hex, 'hex'); wrong[32] = 1; changed.observations[at].hex = wrong.toString('hex');
  assert.equal(compareClocks([c], changed)[0].equal, false);
  const missing = structuredClone(r); missing.observed_calls.splice(1, 1); assert.throws(() => compareClocks([c], missing));
  const badArg = structuredClone(r); badArg.calls.find(c => c.name === 'GameFrame_drawTimer').args = [0]; assert.throws(() => compareClocks([c], badArg));
  const unrelated = structuredClone(r); unrelated.observations.find(o => o.read).read.symbol = '_mTimer'; assert.throws(() => compareClocks([c], unrelated));
});
test('extended reset patterns cover all new tracked banks and fail closed on reordered state writes', () => {
  const cases = extendedResetCases(); assert.equal(cases.length, 24);
  assert.equal(new Set(cases.map(c => JSON.stringify([c.clear, c.events, c.quests]))).size, 24);
  const c = cases.at(-1), commands = extendedResetCommands([c]), expected = projectRetry(c, CLOCK_FLOW);
  const result = cmd => cmd.call === 'getSwitchEvent' ? expected.events >> CLOCK_FLOW.events.indexOf(cmd.args[0]) & 1
    : cmd.call === 'getSwitchQuest' ? expected.quests[CLOCK_FLOW.quests.indexOf(cmd.args[0])] : 0;
  const r = fakeNative(commands, result); assert.equal(compareExtendedReset([c], r)[0].equal, true);
  const wrong = structuredClone(r); wrong.observations.find(o => o.supplied_state).supplied_state.hex = '00';
  assert.throws(() => compareExtendedReset([c], wrong));
  const lost = structuredClone(r); lost.calls.pop(); assert.throws(() => compareExtendedReset([c], lost));
});
test('refined clock CLI refuses unknown, missing, duplicate arguments and output overwrites', () => {
  const root = resolve(__TESTS_DIR, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-timer-review.mjs');
  for (const args of [['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
});

// --- tests/rop-audit-rop1-route-variants.test.js ---
await __suiteDescribe("rop-audit-rop1-route-variants", async () => {
const root = resolve(__TESTS_DIR, '..'); let m, corpus, plans, prefix, baseline;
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
});

// --- tests/rop-audit-rop1-save-profile.test.js ---
await __suiteDescribe("rop-audit-rop1-save-profile", async () => {
const root = resolve(__TESTS_DIR, '..');
const data = { route: 1, mapId: 2, charBytes: [1], keywordBytes: [2], questBytes: [3], eventBytes: [4],
  minimapBytes: [5], underBytes: [6], npcSwitches: { 2: { 0: 1, 1: 2 } }, inventory: [3, 42] };
const seed = { data, profile: { endings: [2, 0, 0] } };

test('checkpoint projection keeps fixed native widths, packed NPC order and empty bag sentinel', () => {
  const p = projectCheckpoint(data);
  assert.equal(p._cntClear, '01'); assert.equal(p._mapToLoad, '02');
  assert.equal(p._switchChar, '01000000000000'); assert.equal(p._switchNPC.length, 286);
  assert.equal(Buffer.from(p._switchNPC, 'hex')[4], 0x60);
  assert.equal(p._bag, '032a' + 'ff'.repeat(13));
  const dirty = dirtyCheckpointFields(data);
  assert.equal(dirty._cntClear, '00'); assert.equal(dirty._mapToLoad, '03'); assert.equal(dirty._bag, '63'.repeat(15));
  assert.equal(dirtyCheckpointFields({ ...data, route: 0 })._cntClear, '01');
  for (const invalid of [{ ...data, route: 2 }, { ...data, mapId: 128 }, { ...data, inventory: [100] },
    { ...data, charBytes: Array(8).fill(0) }, { ...data, npcSwitches: { 2: { 0: 4 } } }]) assert.throws(() => projectCheckpoint(invalid));
});

test('profile union retains all24 bits while restricting authored new endings to0..17', () => {
  assert.deepEqual(endingIds([2, 0, 128]), [1, 23]);
  assert.deepEqual(expectedEndings([2, 0, 128], 17), [2, 0, 130]);
  assert.deepEqual(expectedEndings([2, 0, 128], 1), [2, 0, 128]);
  assert.throws(() => expectedEndings([0, 0, 0], 18)); assert.throws(() => endingIds([0, 256, 0]));
});

test('original job uses real map resource before save, late watchers, dirty banks and duplicate unlock control', () => {
  const commands = saveProfileCommands(seed, [1, 17]);
  assert.ok(commands.findIndex(c => c.call === 'onMsgLoadMap') < commands.findIndex(c => c.call === 'GameData_SaveGame'));
  assert.ok(commands.findIndex(c => c.watch === 'MX_desEncrypt') > commands.findIndex(c => c.call === 'MainFrame_Initialize'));
  assert.equal(commands.filter(c => c.call === 'GameData_LoadGame').length, 2);
  assert.equal(commands.filter(c => c.call === 'setSwitchEndOn').length, 6);
  assert.equal(commands.filter(c => c.write?.symbol === '_switchNPC').length, 4);
  for (const ids of [[], [18], [1, 1]]) assert.throws(() => saveProfileCommands(seed, ids));
});

function fakeCpu(s, id) {
  const commands = saveProfileCommands(s, [id]), fields = projectCheckpoint(s.data), endings = Buffer.from(expectedEndings(s.profile.endings, id)).toString('hex');
  const observed_calls = [], storage_events = [{ op: 'read', name: 'ot', size: 10, exists: false }];
  const write = (name, size) => storage_events.push({ op: 'write', name, size, sha256: 'a'.repeat(64) });
  write('ot', 10);
  const watch = (name, size) => observed_calls.push({ name, args: [0, size ?? 0] });
  const profile = () => { watch('OptionMenu_SaveFile'); watch('MX_desEncrypt', 10); write('ot', 10); };
  profile(); for (const _id of endingIds(s.profile.endings)) profile();
  watch('GameData_SaveGame'); watch('MX_desEncrypt', 276); write('xk', 276);
  if (!endingIds(s.profile.endings).includes(id)) profile();
  watch('GameData_LoadGame'); watch('MX_desDecrypt', 276); watch('MX_desDecrypt', 10);
  storage_events.push({ op: 'read', name: 'xk', size: 276, exists: true }, { op: 'read', name: 'ot', size: 10, exists: true });
  return { status: 'CALLS_RETURNED', observed_calls, storage_events,
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: c.args ?? [], args_at_return: [0, 0, 0, 0] })),
    observations: commands.map(c => c.call ? { call: c.call, r0: 0 } : c.write ? { supplied_state: c.write }
      : c.read ? { read: c.read, hex: c.read.symbol === '_switchEnd' ? endings : fields[c.read.symbol] } : c) };
}

test('CPU comparator binds every bank, both ending readbacks and complete encrypted I/O order', () => {
  for (const id of [1, 17]) {
    const native = fakeCpu(seed, id); assert.equal(compareSaveProfiles(seed, [id], native)[0].equal, true);
    for (const symbol of ['_cntClear', '_switchEvent', '_switchNPC', '_bag', '_switchEnd']) {
      const bad = structuredClone(native), row = bad.observations.find(o => o.read?.symbol === symbol);
      row.hex = 'ff' + row.hex.slice(2); assert.equal(compareSaveProfiles(seed, [id], bad)[0].equal, false);
    }
    const bad = structuredClone(native); bad.observations.at(-1).hex = '000000';
    assert.equal(compareSaveProfiles(seed, [id], bad)[0].equal, false);
    for (const mutate of [r => r.observed_calls.shift(), r => r.calls.pop(), r => r.storage_events.pop(),
      r => { r.observed_calls.find(c => c.name === 'MX_desEncrypt').args[1] = 276; },
      r => { r.storage_events.find(e => e.op === 'read' && e.name === 'xk').exists = false; },
      r => { r.observations.find(o => o.read).read.symbol = '_bag'; }]) {
      const changed = structuredClone(native); mutate(changed); assert.throws(() => compareSaveProfiles(seed, [id], changed));
    }
  }
});

test('web observer sees run banks and current profile before real entry, then restores both prototypes', async () => {
  const core = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/vm.js')).href);
  const saves = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/saves.js')).href);
  const context = checkpointContext(), s = new core.GameSession(context); s.enterMap(110);
  const storage = checkpointMemory(), saved = saves.saveGame(storage, saves.RUN_SLOT, s), checkpoint = saved.envelope.checkpoint;
  const profile = { ...s.exportProfile(), endings: [2, 128, 1] }, proto = core.GameSession.prototype;
  const enter = proto.enterMap, execute = proto.execute;
  const result = observeLoad({ core, saves, originalContext: context }, storage, profile, checkpoint);
  assert.deepEqual(result.before_entry.data, checkpoint); assert.deepEqual(result.before_entry.profile, profile);
  assert.deepEqual(result.profile, profile); assert.equal(proto.enterMap, enter); assert.equal(proto.execute, execute);
  const changed = checkpointReadback({ game: { ...s.game, clearCount: 1 } }, 110, checkpoint);
  assert.equal(changed.route, 1); assert.notDeepEqual(changed, checkpoint);
  assert.throws(() => observeLoad({ core, saves: { ...saves, loadGame() { throw Error('deliberate rejection'); } }, originalContext: context }, storage, profile, checkpoint));
  assert.equal(proto.enterMap, enter); assert.equal(proto.execute, execute);
});

test('save/profile CLI refuses missing, repeated, unknown options and existing output', () => {
  const script = resolve(root, 'tools/rop-audit/rop1-save-profile-review.mjs');
  for (const args of [[], ['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
});

// --- tests/rop-audit-rop1-story-route-review.test.js ---
await __suiteDescribe("rop-audit-rop1-story-route-review", async () => {
const root = resolve(__TESTS_DIR, '..'); let modules, result;
before(async () => { modules = await loadMiniExitModules(root); result = await replayFirstCycle(root, { modules }); });
const fresh = () => { const s = new modules.core.GameSession({ ...modules.originalContext, clearCount: 0 }); s.startNewGame(); drainStory(s); return s; };
test('fresh first-cycle155 actions earn ending1, with no supplied inventory or ending bits', () => {
  assert.equal(result.review, null); assert.equal(result.rows.length, 155); assert.equal(result.corpus.maps, 71);
  assert.deepEqual(result.opening, { map: 0, inventory: [], use: [-1, -1, -1], wait: null, pending: null });
  assert.equal(result.terminal.map, 109); assert.deepEqual(result.terminal.pending, { type: 'gameover', id: 1 });
  assert.deepEqual(result.profile.endings, [2, 0, 0]);
});
test('six mini results are earned by rule inputs, including slate return rather than false success', () => {
  const rows = result.rows.filter(r => r.input.mini !== undefined);
  assert.deepEqual(rows.map(r => r.input.mini), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(rows.map(r => r.action.result.outcome), ['success', 'success', 'success', 'return', 'success', 'success']);
  assert.ok(rows.every(r => r.action.inputs.length > 1 && r.action.inputs.every(a => a.type !== 'setDigits')));
  assert.equal(rows.find(r => r.input.mini === 0).action.inputs.filter(a => a.type === 'hit').length, 90);
});
test('actual ending instruction is observed at its original map site, not dispatched by the audit', () => {
  const endings = result.executed.filter(r => r.opcode === 54);
  assert.equal(endings.length, 1); assert.equal(endings[0].map, 109); assert.deepEqual(endings[0].operands, [1]);
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-story-route-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|\.fromJSON\(/);
});
test('teleport and arbitrary dispatch verbs are refused before any state change', () => {
  const s = fresh(), before = routeTuple(s);
  for (const action of [{ enter: 109 }, { dispatch: 11 }, { opening: true }, { inspect: 2, setEvent: 1 }]) assert.throws(() => applyStoryAction(modules, s, { mapId: 0, action }), /Unsupported\/facade/);
  assert.deepEqual(routeTuple(s), before);
});
test('fabricated hotspot and unowned item are not silently admitted by inspect', () => {
  const s = fresh();
  assert.throws(() => applyStoryAction(modules, s, { mapId: 0, world: { x: 95.1, y: 127.2 }, action: { inspect: 999 } }), /Non-live hotspot/);
  assert.throws(() => applyStoryAction(modules, s, { mapId: 0, world: { x: 95.1, y: 127.2 }, action: { inspect: 2, use: 29 } }), /Unowned item/);
});
test('a stale expected tuple stops at the first drift and preserves the failing state', async () => {
  const r = await replayFirstCycle(root, { modules, mutatePlan: plan => { plan[0].expInv = [999]; } });
  assert.equal(r.rows.length, 0); assert.equal(r.review.n, 1); assert.match(r.review.error, /Historical after inventory/);
  assert.deepEqual(r.review.after.inventory, []);
});
test('a mini cannot be solved before the actual pending VM request exists', () => {
  assert.throws(() => playStoryMini(modules, fresh(), { mini: 0 }));
});
test('a wrong puzzle input plan is not replaced by a canned solution or granted success', async () => {
  const r = await replayFirstCycle(root, { modules, mutatePlan: plan => { plan.find(p => p.n === 118).action.cells = []; } });
  assert.equal(r.rows.length, 117); assert.equal(r.review.n, 118); assert.match(r.review.error, /Mini2 not earned/);
  assert.deepEqual(r.terminal.pending, { type: 'minigame', id: 2 });
});
test('CLI rejects duplicate/unknown/missing options and existing evidence', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-story-route-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
});

// --- tests/rop-audit-rop1-targeted-inputs.test.js ---
await __suiteDescribe("rop-audit-rop1-targeted-inputs", async () => {
const root = resolve(__TESTS_DIR, '..'); let m, corpus, plans, prefix;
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
});

// --- tests/rop-audit-rop1-timer-rearm.test.js ---
await __suiteDescribe("rop-audit-rop1-timer-rearm", async () => {
function fixture() {
  const m = { mapsJson: { maps: [{ id: 105, sprites: [], doors: [], conditions: { chunks: [{ id: 0, hex: '00' }] }, functions: { chunks: [{ id: 0 }, { id: 1 }] } }] },
    script: { parseConditionChunk: () => [{ kind: 'func', id: 0 }, { kind: 'func', id: 1 }] } };
  const ins = (chunk, offset, opcode, operands) => ({ map: 105, chunk, offset, opcode, operands });
  const corpus = { conditions: [], sites: [ins(0, 0, 55, [72, 1]), ins(0, 3, 22, [5]), ins(0, 5, 22, [10]), ins(0, 7, 22, [0]), ins(1, 0, 22, [5]), ins(1, 2, 18, [3])] };
  return { m, corpus, opts: { events: [72], quests: [], trackTimer: true, objects: { sprites: [], zones: [] } } };
}

test('instruction observation includes prior writes, prior timers and prior queued functions without altering graph', () => {
  const { m, corpus, opts } = fixture(), plain = projectFlow(m, corpus, opts), watched = projectFlow(m, corpus, { ...opts, observeOpcodes: [22] });
  assert.deepEqual(watched.states, plain.states); assert.deepEqual(watched.summary, plain.summary); assert.deepEqual(watched.config, plain.config);
  assert.ok(!Object.hasOwn(plain, 'instruction_states')); assert.equal(watched.instruction_states.length, 4);
  const first = watched.instruction_states.find(r => r.site.chunk === 0 && r.site.offset === 3);
  assert.ok(first.states.every(r => r.state.events === 1 && !r.state.timerArmed));
  assert.ok(first.states.every(r => watched.states[r.parent].state.events === 0));
  const second = watched.instruction_states.find(r => r.site.offset === 5);
  assert.ok(second.states.some(r => r.state.timerArmed)); assert.ok(second.states.some(r => !r.state.timerArmed));
  const nextFunction = watched.instruction_states.find(r => r.site.chunk === 1);
  assert.ok(nextFunction.states.every(r => !r.state.timerArmed));
  first.states[0].state.events = 255; assert.notEqual(watched.states[first.states[0].parent].state.events, 255);
});

test('observer options reject invalid opcodes and timer review excludes only artificial input emitters', () => {
  const { m, corpus, opts } = fixture();
  for (const observeOpcodes of [[22, 22], [-1], [256], [1.5], '22']) assert.throws(() => projectFlow(m, corpus, { ...opts, observeOpcodes }));
  assert.deepEqual(TIMER_FLOW.objects, { sprites: [], zones: [] }); assert.deepEqual(TIMER_FLOW.observeOpcodes, [22]);
  assert.ok(TIMER_FLOW.events.includes(72)); assert.equal(TIMER_FLOW.trackTimer, true);
});

test('timer load cases cover stopped, full and elapsed five/ten minutes with monotonic clocks and real cleanup', () => {
  const cases = timerLoadCases(); assert.equal(cases.length, 5);
  for (const c of cases) {
    const commands = timerLoadCommands(c), times = commands.filter(x => x.clock_ms).map(x => x.clock_ms);
    assert.ok(times.every((v, i) => i === 0 || v >= times[i - 1]));
    assert.equal(commands.filter(x => x.call === 'GameFrame_ReleaseRes').length, 1);
    assert.equal(commands.filter(x => x.call === 'GameData_SaveGame').length, 1);
    assert.equal(commands.filter(x => x.call === 'GameData_LoadGame').length, 3);
    assert.equal(commands.filter(x => x.read).length, 7);
    assert.ok(commands.findIndex(x => x.call === 'onMsgLoadMap') < commands.findIndex(x => x.call === 'GameData_SaveGame'));
  }
  assert.throws(() => timerLoadCommands({ minutes: 6, elapsed: 0 }));
});

function fakeNative(c) {
  const commands = timerLoadCommands(c), remaining = c.minutes * 60000 - c.elapsed;
  const encode = (limit, accumulated, paused, armed) => {
    const b = Buffer.alloc(56); b.writeBigUInt64LE(BigInt(limit), 8); b.writeBigUInt64LE(BigInt(accumulated), 24); b[32] = paused; b.writeUInt32LE(armed ? 0x30000000 : 0, 52); return b.toString('hex');
  };
  const reads = [encode(c.minutes * 60000, c.elapsed, Number(c.minutes > 0), c.minutes > 0)];
  const observed_calls = [{ name: c.minutes ? 'GameFrame_TimerOn' : 'GameFrame_TimerOff', args: [c.minutes * 60000, 0] }];
  for (const mode of ['direct-warm', 'off-control', 'released-resources']) {
    const warm = mode === 'direct-warm';
    observed_calls.push({ name: 'GameFrame_TimerOff' }, { name: 'GameFrame_TimerOn', args: [600000, 0] });
    if (mode === 'released-resources') observed_calls.push({ name: 'GameFrame_ReleaseRes' });
    if (!warm) observed_calls.push({ name: 'GameFrame_TimerOff' });
    observed_calls.push({ name: 'GameData_LoadGame' }, { name: 'GameFrame_loadTimer', args: [remaining, 0] });
    if (remaining) observed_calls.push({ name: 'GameFrame_TimerOn', args: [remaining, 0] });
    reads.push(warm ? encode(600000, 7000, 1, true) : encode(0, 0, 0, false));
    reads.push(encode(remaining || (warm ? 600000 : 0), warm ? 7000 : 0, Number(remaining > 0 || warm), remaining > 0 || warm));
  }
  return { status: 'CALLS_RETURNED', observed_calls,
    calls: commands.filter(x => x.call).map(x => ({ name: x.call, args: (x.args ?? []).map(a => typeof a === 'number' ? a : 0x30000001), args_at_return: [0, 0, 0, 0] })),
    observations: commands.map(x => x.call ? { call: x.call, r0: 0 } : x.read ? { read: x.read, hex: reads.shift() } : x) };
}

test('load comparator keeps warm residual time and rejects missing reads/calls/cleanup instead of silently matching', () => {
  for (const c of timerLoadCases()) {
    const native = fakeNative(c), rows = compareTimerLoad(c, native); assert.ok(rows.every(r => r.contract_equal));
    assert.equal(rows[0].native_remaining, c.minutes ? c.minutes * 60000 - c.elapsed - 7000 : 593000);
    assert.equal(rows[2].native_remaining, c.minutes * 60000 - c.elapsed);
    const mismatch = structuredClone(native), target = mismatch.observations.filter(o => o.read)[2], b = Buffer.from(target.hex, 'hex');
    b.writeBigUInt64LE(0n, 24); target.hex = b.toString('hex'); assert.equal(compareTimerLoad(c, mismatch)[0].contract_equal, false);
    for (const mutate of [r => r.calls.pop(), r => r.observed_calls.splice(r.observed_calls.findIndex(x => x.name === 'GameFrame_ReleaseRes'), 1),
      r => { r.observations.find(x => x.read).read.offset = 0; }]) {
      const bad = structuredClone(native); mutate(bad); assert.throws(() => compareTimerLoad(c, bad));
    }
  }
});

test('actual host load replaces the paused countdown for all controlled prior clock states', async () => {
  const result = await webTimerLoads(resolve(__TESTS_DIR, '..'), timerLoadCases());
  assert.equal(result.rows.length, 15);
  assert.ok(result.rows.every(r => r.remaining === r.minutes * 60000 - r.elapsed && r.paused && r.map === 110));
});

test('rearm CLI rejects missing, duplicate, unknown and overwrite requests', () => {
  const script = resolve(__TESTS_DIR, '../tools/rop-audit/rop1-timer-rearm-review.mjs');
  for (const args of [[], ['--bad'], ['--root'], ['--root', '.', '--root', '.'], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
});

// --- tests/rop-audit-rop1-title-cpu.test.js ---
await __suiteDescribe("rop-audit-rop1-title-cpu", async () => {
test('runtime verifier rejects omitted oracle or dependency keys even from both manifests', () => {
  const current = currentCpuRuntimeEvidence();
  verifyCpuRuntime({ runtime_before: current, runtime_after: current }, current);
  assert.ok(Object.keys(current.files).some(p => p.endsWith('rop1_native_cpu.py')));
  for (const key of Object.keys(current.files)) {
    const partial = structuredClone(current); delete partial.files[key];
    assert.throws(() => verifyCpuRuntime({ runtime_before: partial, runtime_after: partial }, current));
  }
});

test('title cache requires a sealed producer and pinned artifact, not raw development output', () => {
  const good = { audit_kind: 'original-arm-vs-software-canvas-title', status: 'DIFFERENCES_FOUND',
    source_before: { fingerprint: 'abc' }, source_after: { fingerprint: 'abc' }, native_unchanged: true,
    native_artifact: { path: 'original.json', sha256: 'a'.repeat(64) } };
  verifyTitleAuditParent(good);
  for (const mutate of [p => p.status = 'INCOMPLETE', p => p.raw_input_development_only = true,
    p => p.source_after.fingerprint = 'changed', p => delete p.native_artifact, p => p.native_unchanged = false]) {
    const p = structuredClone(good); mutate(p); assert.throws(() => verifyTitleAuditParent(p));
  }
});

test('title native plan covers one complete cycle and next frame without direct state writes', () => {
  const commands = titleCpuCommands();
  assert.equal(commands.length, 91);
  assert.deepEqual(commands.filter(c => c.frame).map(c => c.frame), Array.from({ length: 42 }, (_, i) => `title-${i}`));
  assert.equal(commands.filter(c => c.call === 'TitleFrame_Render').length, 42);
  assert.ok(commands.every(c => Object.keys(c).length === 1 && (c.call || c.frame)));
});

test('title reuse rejects missing frames, wrong calls/clocks, corrupt pixels and runtime drift', () => {
  const commands = titleCpuCommands(), pixels = Buffer.alloc(240 * 400 * 2);
  const good = { status: 'CALLS_RETURNED', error: null, runtime_before: { id: 1 }, runtime_after: { id: 1 },
    observations: commands.map(c => c.call ? { ...c, r0: 0 } : { ...c, width: 240, height: 400, format: 'RGB565LE',
      sha256: sha(pixels), deflate_base64: deflateSync(pixels).toString('base64') }),
    calls: commands.filter(c => c.call).map(c => ({ name: c.call, args: [], at_ms: 100000 })) };
  verifyNativeCommands(good, commands);
  for (const mutate of [n => n.observations.pop(), n => n.calls[2].name = 'WrongCall', n => n.calls[3].at_ms++,
    n => n.observations[8].sha256 = 'bad', n => n.runtime_after.id++, n => n.status = 'INCOMPLETE']) {
    const n = structuredClone(good); mutate(n); assert.throws(() => verifyNativeCommands(n, commands));
  }
});
});

// --- tests/rop-audit-rop1-wall-render.test.js ---
await __suiteDescribe("rop-audit-rop1-wall-render", async () => {
test('original full Break heap projection keeps signed offsets and independent sprite frames', () => {
  const b = Buffer.alloc(68); b[0] = 1; b[1] = 4; b.set([15, 14, 13, 12, 11, 10], 2);
  b[8] = 1; b.writeInt8(-5, 9); b.writeInt8(4, 10); b[11] = 2;
  b.writeInt32LE(2, 24); b.writeInt32LE(1, 52);
  assert.deepEqual(projectWallHeap(b.toString('hex')), { debrisActive: true, selected: 4, counters: [15, 14, 13, 12, 11, 10],
    hammerSeq: 1, shakeX: -5, shakeY: 4, shakeRemaining: 2, debrisFrame: 2, hammerFrame: 1 });
  assert.throws(() => projectWallHeap(b.subarray(0, 12).toString('hex')));
});

test('wall owner probe brackets key and process with read-only allocation-bounded observations', () => {
  const plan = wallRenderPlan(), commands = wallRenderCommands(plan);
  assert.equal(plan.reduce((n, p) => n + p.frames, 1), 25);
  assert.equal(commands.filter(c => c.frame).length, 25);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Render').length, 25);
  assert.equal(commands.filter(c => c.call === 'MainFrame_Process').length, 25);
  assert.equal(commands.some(c => c.write || c.call === 'MiniGame_Process'), false);
  for (const [i, c] of commands.entries()) {
    if (c.call === 'MainFrame_KeyPressed') {
      assert.equal(commands[i - 1].read_heap.size, 68);
      assert.equal(commands[i + 1].read_heap.size, 68);
    }
    if (c.read_heap) assert.deepEqual(c.read_heap, { symbol: '_iIDMiniBreak', allocation_size: 68, size: 68 });
  }
});
});

// --- tests/rop-audit-rop1-watch-registration.test.js ---
await __suiteDescribe("rop-audit-rop1-watch-registration", async () => {
const root = resolve(__TESTS_DIR, '..');

// Compile only the actual watch/require_function and StoryDriver.call ASTs.
// No module imports, Unicorn engine, APK/guest, game replay or native callback
// executes. Fake hook emission is an observer contract test, not route proof.
const program = String.raw`
import ast, copy, json, sys
from pathlib import Path
root, group = Path(sys.argv[1]), sys.argv[2]
BASE, UC_HOOK_CODE, UC_ARM_REG_LR = 0x10000000, 1, 2

def method_tree(relative, owner, name):
    tree = ast.parse((root / relative).read_text(encoding='utf8'))
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == owner)
    return copy.deepcopy(next(n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name == name))

watch = method_tree('tools/rop-audit/rop1_native_cpu.py', 'NativePack1', 'watch')
require_function = method_tree('tools/rop-audit/rop1_native_cpu.py', 'NativePack1', 'require_function')
story_call = method_tree('tools/rop-audit/rop1_native_story_cpu.py', 'StoryDriver', 'call')
namespace = dict(BASE=BASE, UC_HOOK_CODE=UC_HOOK_CODE, UC_ARM_REG_LR=UC_ARM_REG_LR)
def compiled(method):
    target = ast.fix_missing_locations(ast.Module(body=[method], type_ignores=[]))
    values = dict(namespace)
    exec(compile(target, '<actual-source-method-only>', 'exec'), values)
    return values[method.name]

class FakeCPU:
    def __init__(self):
        self.hooks, self.caches, self.stops = [], [], 0
        self.add_failure = self.cache_failure = False
    def hook_add(self, kind, callback, *, begin, end):
        assert kind == UC_HOOK_CODE and begin == end
        if self.add_failure: raise RuntimeError('fake hook-add failure')
        self.hooks.append((begin, callback))
        return len(self.hooks)
    def ctl_remove_cache(self, begin, end):
        self.caches.append((begin, end))
        if self.cache_failure: raise RuntimeError('fake cache failure')
    def reg_read(self, register):
        assert register == UC_ARM_REG_LR
        return BASE + 0x540
    def emu_stop(self): self.stops += 1
    def emit(self, address):
        for start, callback in list(self.hooks):
            if start == address: callback(self, address, 4, None)

class Native:
    watch, require_function = compiled(watch), compiled(require_function)
    def __init__(self):
        self.cpu = FakeCPU()
        self.symbols = {'MiniGame_Finalize': BASE + 0x10, 'MiniGame_ExitMiniGame': BASE + 0x20,
                        'MiniGame_LoadMiniGame': BASE + 0x30, 'MiniGame_Initialize': BASE + 0x40,
                        'Other': BASE + 0x50, 'Alias': BASE + 0x10, '_data': BASE + 0x60}
        self.symbol_info = {name: ('STT_FUNC', 4) for name in self.symbols}
        self.symbol_info['_data'] = ('STT_OBJECT', 4)
        self.hooks, self.observed_calls, self.calls, self.arg_reads = [], [], [], []
        self.failure, self.clock_ms, self.current_args, self.events = None, 100000, list(range(12)), []
    def args(self, count):
        assert count == 12
        self.arg_reads.append(count)
        return list(self.current_args)
    def commands(self, commands, observations, limits):
        assert limits == {'count': 0, 'timeout_ms': 30000}
        assert len(commands) == 1 and set(commands[0]) == {'call', 'args'}
        self.calls.append(dict(name=commands[0]['call'], args=commands[0]['args']))
        for name, args in self.events:
            self.current_args = list(args)
            self.cpu.emit(self.symbols[name])
        observations.append({'call': commands[0]['call'], 'r0': 7})

def raises(kind, text, fn):
    try: fn()
    except kind as error: assert text in str(error), (text, error)
    else: raise AssertionError('Expected rejection: ' + text)

# Literal original pre-fix watch: negative control must reproduce two receipts
# from two registered callbacks for one fake function-entry emission.
def baseline_watch(self, name):
    self.require_function(name)
    address = self.symbols[name]
    def hook(cpu, pc, size, user):
        if len(self.observed_calls) >= 100000:
            self.failure = 'Observer budget exceeded'
            cpu.emu_stop()
            return
        self.observed_calls.append({'name': name, 'args': self.args(12),
                                    'return_to': cpu.reg_read(UC_ARM_REG_LR) - BASE})
    self.hooks.append(self.cpu.hook_add(UC_HOOK_CODE, hook, begin=address, end=address))
    self.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

if group == 'duplicate':
    baseline = Native()
    baseline_watch(baseline, 'MiniGame_Finalize')
    baseline_watch(baseline, 'MiniGame_Finalize')
    baseline.cpu.emit(baseline.symbols['MiniGame_Finalize'])
    assert len(baseline.hooks) == len(baseline.cpu.caches) == len(baseline.observed_calls) == 2
    assert baseline.observed_calls[0] == baseline.observed_calls[1]
    raises(AssertionError, '', lambda: (_ for _ in ()).throw(AssertionError()) if len(baseline.observed_calls) != 1 else None)
    n = Native()
    # Original run_wall stage's real static MINI_WATCHES list, then the saved
    # nextcycle duplicate Finalize request. This is not execution of that route.
    wall_tree = ast.parse((root / 'tools/rop-audit/rop1_native_wall_story_cpu.py').read_text(encoding='utf8'))
    names = ast.literal_eval(next(x.value for x in wall_tree.body if isinstance(x, ast.Assign)
        and any(isinstance(t, ast.Name) and t.id == 'MINI_WATCHES' for t in x.targets)))
    for i, name in enumerate(names):
        n.symbols.setdefault(name, BASE + 0x100 + i * 4)
        n.symbol_info[name] = ('STT_FUNC', 4)
        n.watch(name)
    count = len(n.hooks)
    n.watch('MiniGame_Finalize')
    n.watch('MiniGame_Finalize', argument_count=12, callback=None)
    assert len(n.hooks) == len(n.cpu.caches) == count == len(names)
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    assert n.observed_calls == [{'name': 'MiniGame_Finalize', 'args': list(range(12)), 'return_to': 0x540}]
elif group == 'repeated':
    n = Native(); n.watch('MiniGame_Finalize')
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    n.watch('MiniGame_Finalize')
    n.cpu.emit(n.symbols['MiniGame_Finalize'])
    assert len(n.observed_calls) == 2 and n.observed_calls[0] == n.observed_calls[1]
    assert n.arg_reads == [12, 12] and n.cpu.caches == [(BASE, BASE + 0x100000)]
    assert len(n.observed_calls) != 1  # no payload/call/frame dedup or validator relaxation
elif group == 'isolation':
    a, b = Native(), Native()
    for n in (a, b): n.watch('MiniGame_Finalize'); n.watch('MiniGame_Finalize')
    assert a._watch_registrations is not b._watch_registrations
    a.watch('Other'); a.watch('Alias')
    a.cpu.emit(a.symbols['MiniGame_Finalize'])
    a.cpu.emit(a.symbols['Other'])
    b.cpu.emit(b.symbols['MiniGame_Finalize'])
    assert [r['name'] for r in a.observed_calls] == ['MiniGame_Finalize', 'Alias', 'Other']
    assert [r['name'] for r in b.observed_calls] == ['MiniGame_Finalize']
    assert len(a.hooks) == 3 and len(b.hooks) == 1
elif group == 'conflicts':
    n = Native(); n.watch('MiniGame_Finalize')
    for count in (0, 8, 13, True, 12.0, '12'):
        raises(ValueError, 'Conflicting native watcher request', lambda count=count: n.watch('MiniGame_Finalize', argument_count=count))
    raises(ValueError, 'Conflicting native watcher request', lambda: n.watch('MiniGame_Finalize', callback=lambda *a: None))
    original = n._watch_registrations['MiniGame_Finalize']
    for contract in ((original[0] + 4, 12, original[2]), (original[0], 8, original[2]),
                     (original[0], 12, 'different-callback-contract')):
        n._watch_registrations['MiniGame_Finalize'] = contract
        raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
    n._watch_registrations['MiniGame_Finalize'] = original
    n.symbols['MiniGame_Finalize'] += 4
    raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
    assert len(n.hooks) == len(n.cpu.caches) == 1 and n.observed_calls == []
elif group == 'failure':
    n = Native()
    for name in ('Unknown', '_data'):
        raises(ValueError, 'non-function', lambda name=name: n.watch(name))
    assert not hasattr(n, '_watch_registrations') and n.hooks == []
    n._watch_registrations = []
    raises(ValueError, 'Invalid native watcher registry', lambda: n.watch('Other'))
    for failure in ('add_failure', 'cache_failure'):
        n = Native(); setattr(n.cpu, failure, True)
        raises(RuntimeError, 'fake ', lambda: n.watch('MiniGame_Finalize'))
        before = (len(n.hooks), len(n.cpu.hooks), len(n.cpu.caches))
        assert n._watch_registrations['MiniGame_Finalize'] is None
        setattr(n.cpu, failure, False)
        raises(ValueError, 'Conflicting native watcher registration', lambda: n.watch('MiniGame_Finalize'))
        assert (len(n.hooks), len(n.cpu.hooks), len(n.cpu.caches)) == before
elif group == 'budget':
    class SizedLog:
        def __init__(self, count): self.count, self.last = count, None
        def __len__(self): return self.count
        def append(self, row): self.count += 1; self.last = row
    nodes = [x for x in ast.walk(watch) if isinstance(x, ast.Constant) and type(x.value) is int and x.value == 100000]
    assert len(nodes) == 1
    # Existing bounded adapter's exact literal-only cap derivation, fake-only.
    for cap in (100000, 200000):
        method = copy.deepcopy(watch)
        for x in ast.walk(method):
            if isinstance(x, ast.Constant) and type(x.value) is int and x.value == 100000: x.value = cap
        n = Native(); n.watch = compiled(method).__get__(n, Native)
        n.observed_calls = SizedLog(cap - 1)
        n.watch('MiniGame_Finalize'); n.watch('MiniGame_Finalize')
        n.cpu.emit(n.symbols['MiniGame_Finalize'])
        assert len(n.observed_calls) == cap and n.failure is None and n.cpu.stops == 0
        assert n.observed_calls.last == {'name': 'MiniGame_Finalize', 'args': list(range(12)), 'return_to': 0x540}
        n.cpu.emit(n.symbols['MiniGame_Finalize'])
        assert len(n.observed_calls) == cap and n.failure == 'Observer budget exceeded' and n.cpu.stops == 1
        assert n.arg_reads == [12] and len(n.hooks) == len(n.cpu.caches) == 1
elif group == 'binding':
    class Driver:
        call = compiled(story_call)
        def __init__(self, native):
            self.native, self.observations = native, []
            self.phase, self.frame = 'wrong', 8
    n = Native(); d = Driver(n)
    for name in ('MiniGame_LoadMiniGame', 'MiniGame_Initialize', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize'):
        n.watch(name); n.watch(name)
    for index, success in enumerate((0, 1)):
        d.phase, d.frame = ('wrong' if not success else 'success'), 8 + index
        n.events = [('MiniGame_LoadMiniGame', [6] + [0] * 11), ('MiniGame_Initialize', [0] * 12)]
        assert d.call('MainFrame_Process') == 7
        n.events = [('MiniGame_ExitMiniGame', [success] + [0] * 11), ('MiniGame_Finalize', [0] * 12)]
        assert d.call('MainFrame_Render') == 7
    for i, row in enumerate(n.observed_calls):
        assert row['driver_call_index'] == i // 2 and row['frame'] == 8 + i // 4
        assert row['phase'] == ('wrong' if i < 4 else 'success') and row['clock_ms'] == 100000
    def census(rows, calls):
        groups = {name: [r for r in rows if r['name'] == name] for name in n.symbols if name != '_data'}
        assert all(len(groups[name]) == 2 for name in ('MiniGame_LoadMiniGame', 'MiniGame_Initialize', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize'))
        assert [r['args'][0] for r in groups['MiniGame_LoadMiniGame']] == [6, 6]
        assert [r['args'][0] for r in groups['MiniGame_ExitMiniGame']] == [0, 1]
        assert all(calls[r['driver_call_index']]['name'] == 'MainFrame_Render' for r in groups['MiniGame_ExitMiniGame'])
    census(n.observed_calls, n.calls)
    altered = copy.deepcopy(n.observed_calls); altered.pop()
    raises(AssertionError, '', lambda: census(altered, n.calls))
    altered = copy.deepcopy(n.observed_calls); altered.append(copy.deepcopy(altered[-1]))
    raises(AssertionError, '', lambda: census(altered, n.calls))
    altered = copy.deepcopy(n.observed_calls); next(r for r in altered if r['name'] == 'MiniGame_ExitMiniGame')['args'][0] = 1
    raises(AssertionError, '', lambda: census(altered, n.calls))
    calls = copy.deepcopy(n.calls); calls[1]['name'] = 'MainFrame_Process'
    raises(AssertionError, '', lambda: census(n.observed_calls, calls))
else:
    raise AssertionError('unknown test group')
print(json.dumps({'group': group, 'status': 'PASS', 'guest_executions': 0}))
`;

function run(group) {
  const result = spawnSync(process.execPath, [resolve(root, 'scripts/run-python.mjs'), '-B', '-I', '-c', program, root, group],
    { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual(JSON.parse(result.stdout), { group, status: 'PASS', guest_executions: 0 });
}

test('watch registration detects the original double hook and registers the earned/continuation symbol once', () => run('duplicate'));
test('two real entry emissions retain two equal receipts with unchanged args, LR and late-hook invalidation', () => run('repeated'));
test('watchers isolate different CPU instances and preserve different symbols including same-address aliases', () => run('isolation'));
test('watchers explicitly reject conflicting argument counts, callback contracts and changed addresses', () => run('conflicts'));
test('unknown/data symbols and partial hook/cache failures stay fail-closed without retry or success registration', () => run('failure'));
test('actual watch cap and literal-only bounded cap retain stop-before-record behavior', () => run('budget'));
test('actual StoryDriver call binding retains strict two-generation counts and rejects missing/repeated/wrong-owned exits', () => run('binding'));
});

// --- tests/rop-audit-tool.test.js ---
await __suiteDescribe("rop-audit-tool", async () => {
const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const WORKFLOW = join(ROOT, 'tools', 'rop-audit', 'rop1-full-audit.workflow.js');
const FINGERPRINT = 'a'.repeat(64);

function loadWorkflow() {
  const source = readFileSync(WORKFLOW, 'utf8').replace(/^export const meta =/m, 'const meta =');
  return new Function(
    `return async function workflow({ agent, parallel, log }) {\n${source}\n}`,
  )();
}

function finding(index, severity = 'minor') {
  return {
    id: `finding-${index}`,
    title: `Finding ${index}`,
    category: 'native-divergence',
    severity,
    difference: 'native and port differ',
    native_evidence: 'Native_fn @0x1000',
    port_evidence: 'src/example.js:1',
    player_visible: 'model only',
    confidence: 'high',
    already_known: 'new',
  };
}

function emptySurface(dimension) {
  return {
    dimension,
    title: dimension,
    finder_status: 'COMPLETE',
    finder_attempts: 1,
    finder_error: '',
    source_before: FINGERPRINT,
    source_after: FINGERPRINT,
    coverage: { checked: [], not_checked: [] },
    duplicate_finding_ids: [],
    findings: [],
    verification_planned: 0,
    verification_completed: 0,
    verification_failed: 0,
  };
}

function completePayload() {
  return {
    schema_version: 2,
    status: 'COMPLETE',
    summary: {
      status: 'COMPLETE',
      expected_surfaces: ROP1_DIMENSIONS.length,
      surfaces: ROP1_DIMENSIONS.length,
      failed_surfaces: 0,
      reported_findings: 0,
      verification_planned: 0,
      verification_completed: 0,
      verification_failed: 0,
      duplicate_finding_ids: 0,
      source_fingerprints: [FINGERPRINT],
      confirmed: 0,
      refuted: 0,
      uncertain: 0,
    },
    surfaces: ROP1_DIMENSIONS.map(emptySurface),
    confirmed: [],
    uncertain: [],
    unverified: [],
    refuted: [],
    coverage: [],
  };
}

test('project workflow is self-contained, bounded, and syntactically valid in a workflow wrapper', () => {
  const source = readFileSync(WORKFLOW, 'utf8');
  assert.doesNotMatch(source, /C:\/Users\/|AppData|scratchpad\/nat1\.py/i);
  assert.match(source, /const FINDER_WORKERS = 4/);
  assert.match(source, /const VERIFIER_WORKERS = 4/);
  assert.match(source, /const VERIFIER_BATCH_SIZE = 4/);
  assert.doesNotMatch(source, /res\.findings\.slice\(0, 12\)/);
  assert.doesNotMatch(source, /findings:\s*\{[\s\S]{0,120}maxItems:/);
  assert.match(source, /verification_status/);
  assert.match(source, /source_fingerprints/);
  for (const dimension of ROP1_DIMENSIONS) assert.match(source, new RegExp(`key: '${dimension}'`));

  assert.doesNotThrow(() => loadWorkflow());
});

test('Windows checkout keeps workflow source free of CR control characters', () => {
  const path = 'tools/rop-audit/rop1-full-audit.workflow.js';
  const checkout = spawnSync('git', ['-c', 'core.autocrlf=true', 'cat-file', '--filters', `HEAD:${path}`], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(checkout.status, 0, checkout.stderr);
  assert.ok(checkout.stdout.includes('\n'), 'exercise a multiline workflow');
  assert.doesNotMatch(checkout.stdout, /[\u0000-\u0008\u000b-\u001f\u007f]/,
    'Workflow scriptPath input must remain valid after checkout, not just in the Git blob');
});

test('workflow schedules all fourteen findings and retries without losing a slot', async () => {
  const workflow = loadWorkflow();
  const calls = [];
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      calls.push(options.label);
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? Array.from({ length: 14 }, (_, i) => finding(i)) : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      if (base === 'verify:primary:vm-functions:0' && options.label.endsWith(':try-1')) return null;
      const ids = [..._prompt.matchAll(/"id": "(finding-\d+)"/g)].map((match) => match[1]);
      return {
        verdicts: ids.map((id) => ({
          id,
          verdict: 'CONFIRMED',
          reason: 'stub verification',
          correction: '',
          severity_override: 'none',
        })),
      };
    },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.summary.reported_findings, 14);
  assert.equal(result.summary.verification_planned, 14);
  assert.equal(result.summary.verification_completed, 14);
  assert.equal(result.summary.verification_failed, 0);
  assert.equal(result.confirmed.length, 14);
  assert.equal(result.summary.primary_verifier_batches, 4);
  assert.equal(result.summary.secondary_verifier_batches, 0);
  assert.equal(result.summary.agent_calls_planned, 27);
  assert.equal(calls.filter((label) => label.startsWith('verify:')).length, 5);
  assert.equal(auditWorkflowResult(result).status, 'COMPLETE');
  assert.equal(auditWorkflowResult(result, ROP1_DIMENSIONS, { currentSourceFingerprint: FINGERPRINT }).status, 'COMPLETE');
  const wrongId = structuredClone(result);
  wrongId.surfaces[0].findings[0].verification_votes[0].verdict.id = 'another-finding';
  const wrongIdAudit = auditWorkflowResult(wrongId);
  assert.equal(wrongIdAudit.status, 'INCOMPLETE');
  assert.equal(wrongIdAudit.counts.confirmed, 13);
  assert.ok(wrongIdAudit.errors.some((error) => error.includes('verdict id does not match finding')));
  const staleAudit = auditWorkflowResult(result, ROP1_DIMENSIONS, { currentSourceFingerprint: 'b'.repeat(64) });
  assert.equal(staleAudit.status, 'INCOMPLETE');
  assert.ok(staleAudit.errors.some((error) => error.includes('does not match audited source')));
});

test('workflow preserves a permanently failed verifier as INCOMPLETE', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0)] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      return null;
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.verification_planned, 1);
  assert.equal(result.summary.verification_completed, 0);
  assert.equal(result.summary.verification_failed, 1);
  assert.equal(result.unverified.length, 1);
  assert.equal(result.unverified[0].verification_status, 'FAILED');
  assert.equal(auditWorkflowResult(result).status, 'INCOMPLETE');
});

test('unfinished or empty finder coverage makes the run incomplete', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: [],
          coverage: base === 'audit:vm-functions'
            ? { checked: ['some opcodes'], not_checked: ['remaining opcodes'] }
            : { checked: ['complete stub'], not_checked: [] },
        };
      }
      throw new Error('no verifier should run for an empty finding set');
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.surfaces[0].finder_status, 'PARTIAL');
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.ok(audit.errors.some((error) => error.includes('coverage.not_checked')));
});

test('blocker and major findings require an independent agreeing second vote', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0, 'major')] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      const id = /"id": "(finding-\d+)"/.exec(prompt)?.[1];
      return {
        verdicts: [{
          id,
          verdict: base.startsWith('verify:secondary:') ? 'REFUTED' : 'CONFIRMED',
          reason: 'independent stub verification',
          correction: '',
          severity_override: 'none',
        }],
      };
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.dual_verification_findings, 1);
  assert.equal(result.summary.verification_disagreements, 1);
  assert.equal(result.summary.primary_verifier_batches, 1);
  assert.equal(result.summary.secondary_verifier_batches, 1);
  assert.equal(result.unverified[0].verification_status, 'DISAGREEMENT');
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.ok(audit.errors.some((error) => error.includes('independent votes disagree')));
  assert.equal(audit.counts.confirmed, 0);
  assert.equal(audit.counts.refuted, 0);
});

test('failed high-risk second votes never inflate confirmed totals, even if COMPLETE is forged', async () => {
  const result = await loadWorkflow()({
    log() {}, parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) return {
        findings: base === 'audit:vm-functions' ? [finding(0, 'major')] : [],
        coverage: { checked: ['stub'], not_checked: [] },
      };
      if (base.startsWith('verify:secondary:')) return null;
      return { verdicts: [{ id: 'finding-0', verdict: 'CONFIRMED', reason: 'primary only', correction: '', severity_override: 'none' }] };
    },
  });
  const audit = auditWorkflowResult(result);
  assert.equal(audit.status, 'INCOMPLETE');
  assert.equal(audit.counts.confirmed, 0);
  assert.equal(audit.counts.verification_completed, 0);
  assert.equal(audit.counts.verification_failed, 1);
  assert.equal(audit.counts.verification_votes_completed, 1);
  assert.ok(!audit.errors.some((error) => /summary.confirmed|top-level confirmed count|independent votes disagree/.test(error)));
  result.surfaces[0].findings[0].verification_status = 'COMPLETE';
  const forged = auditWorkflowResult(result);
  assert.equal(forged.counts.confirmed, 0);
  assert.equal(forged.counts.verification_completed, 0);
  assert.ok(forged.errors.some((error) => error.includes('claimed COMPLETE')));
});

test('missing post-run fingerprint is UNVERIFIED, not evidence of source drift', async () => {
  const run = (after) => loadWorkflow()({
    log() {}, parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(_prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base === 'snapshot:before') return { fingerprint: FINGERPRINT };
      if (base === 'snapshot:after') return after === null ? null : { fingerprint: after };
      return { findings: [], coverage: { checked: ['stub'], not_checked: [] } };
    },
  });
  const missing = await run(null);
  assert.equal(missing.source_guard.status, 'SOURCE_UNVERIFIED');
  const missingAudit = auditWorkflowResult(missing);
  assert.equal(missingAudit.status, 'INCOMPLETE');
  assert.equal(missingAudit.counts.source_guard_comparison, 'UNVERIFIED');
  assert.ok(!missingAudit.errors.includes('source guard detected drift'));
  const changed = await run('b'.repeat(64));
  assert.equal(changed.source_guard.status, 'SOURCE_DRIFT');
  const changedAudit = auditWorkflowResult(changed);
  assert.equal(changedAudit.counts.source_guard_comparison, 'DIFFERENT');
  assert.ok(changedAudit.errors.includes('source guard detected drift'));
});

test('batched verifier omissions are retained and fail closed', async () => {
  const workflow = loadWorkflow();
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        return {
          findings: base === 'audit:vm-functions' ? [finding(0), finding(1)] : [],
          coverage: { checked: ['stub'], not_checked: [] },
        };
      }
      const firstId = /"id": "(finding-\d+)"/.exec(prompt)?.[1];
      return {
        verdicts: [{
          id: firstId,
          verdict: 'CONFIRMED',
          reason: 'only one result returned',
          correction: '',
          severity_override: 'none',
        }],
      };
    },
  });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.summary.verification_completed, 1);
  assert.equal(result.summary.verification_failed, 1);
  assert.equal(result.verification_batches[0].status, 'FAILED');
  assert.ok(result.verification_batches[0].errors.some((error) => error.includes('missing verdict for finding-1')));
  assert.equal(auditWorkflowResult(result).status, 'INCOMPLETE');
});

test('historical 130-finding distribution plans 76 calls and dual-checks 28 high-risk findings', async () => {
  const workflow = loadWorkflow();
  const counts = [5, 9, 4, 8, 6, 14, 10, 9, 3, 3, 4, 11, 6, 4, 7, 6, 5, 6, 5, 2, 3];
  const highRisk = [0, 3, 0, 0, 0, 6, 3, 3, 0, 0, 0, 2, 3, 0, 1, 1, 1, 4, 0, 1, 0];
  const calls = [];
  const result = await workflow({
    log() {},
    parallel: (tasks) => Promise.all(tasks.map((task) => task())),
    async agent(prompt, options) {
      calls.push(options.label);
      const base = options.label.replace(/:try-\d+$/, '');
      if (base.startsWith('snapshot:')) return { fingerprint: FINGERPRINT };
      if (base.startsWith('audit:')) {
        const dimension = base.slice('audit:'.length);
        const surfaceIndex = ROP1_DIMENSIONS.indexOf(dimension);
        return {
          findings: Array.from({ length: counts[surfaceIndex] }, (_, findingIndex) => (
            finding(`${surfaceIndex}-${findingIndex}`, findingIndex < highRisk[surfaceIndex] ? 'major' : 'minor')
          )),
          coverage: { checked: ['historical distribution stub'], not_checked: [] },
        };
      }
      const ids = [...prompt.matchAll(/"id": "(finding-[^"]+)"/g)].map((match) => match[1]);
      return {
        verdicts: ids.map((id) => ({
          id,
          verdict: 'CONFIRMED',
          reason: 'distribution simulation',
          correction: '',
          severity_override: 'none',
        })),
      };
    },
  });
  assert.equal(result.status, 'COMPLETE');
  assert.equal(result.summary.reported_findings, 130);
  assert.equal(result.summary.dual_verification_findings, 28);
  assert.equal(result.summary.primary_verifier_batches, 41);
  assert.equal(result.summary.secondary_verifier_batches, 12);
  assert.equal(result.summary.agent_calls_planned, 76);
  assert.equal(calls.length, 76);
  assert.equal(auditWorkflowResult(result).status, 'COMPLETE');
  const bypass = structuredClone(result);
  const highFinding = bypass.surfaces.flatMap((surface) => surface.findings)
    .find((entry) => entry.severity === 'major');
  highFinding.verification_required = 1;
  const bypassAudit = auditWorkflowResult(bypass);
  assert.equal(bypassAudit.status, 'INCOMPLETE');
  assert.ok(bypassAudit.errors.some((error) => error.includes('expected 2 from severity')));
});

test('result auditor accepts a complete zero-finding run', () => {
  const report = auditWorkflowResult(completePayload());
  assert.equal(report.status, 'COMPLETE');
  assert.deepEqual(report.errors, []);
  assert.equal(report.counts.surfaces, ROP1_DIMENSIONS.length);
});

test('result auditor remains compatible with a complete schema-v2 finding', () => {
  const payload = completePayload();
  const surface = payload.surfaces[0];
  const verified = {
    ...finding(0),
    verification_status: 'COMPLETE',
    verification_attempts: 1,
    verification_error: '',
    verdict: {
      source_before: FINGERPRINT,
      source_after: FINGERPRINT,
      verdict: 'CONFIRMED',
      reason: 'legacy result',
      correction: '',
      severity_override: 'none',
    },
    effective_severity: 'minor',
  };
  surface.findings.push(verified);
  surface.verification_planned = 1;
  surface.verification_completed = 1;
  payload.summary.reported_findings = 1;
  payload.summary.verification_planned = 1;
  payload.summary.verification_completed = 1;
  payload.summary.confirmed = 1;
  payload.confirmed.push({ ...verified, dimension: surface.dimension, surface_title: surface.title });
  assert.equal(auditWorkflowResult(payload).status, 'COMPLETE');
});

test('result auditor rejects a verifier gap even when the workflow claims COMPLETE', () => {
  const payload = completePayload();
  const surface = payload.surfaces[0];
  surface.findings.push({
    id: 'missing-verdict',
    verification_status: 'FAILED',
    verdict: null,
  });
  surface.verification_planned = 1;
  surface.verification_failed = 1;
  payload.summary.reported_findings = 1;
  payload.summary.verification_planned = 1;
  payload.summary.verification_failed = 1;
  const report = auditWorkflowResult(payload);
  assert.equal(report.status, 'INCOMPLETE');
  assert.ok(report.errors.some((error) => error.includes('verification_status=FAILED')));
});

test('result auditor rejects cross-agent source drift', () => {
  const payload = completePayload();
  payload.surfaces[3].source_after = 'b'.repeat(64);
  const report = auditWorkflowResult(payload);
  assert.equal(report.status, 'INCOMPLETE');
  assert.ok(report.errors.some((error) => error.includes('finder source drift')));
});

test('wrapped workflow JSON is unwrapped before validation', () => {
  const payload = completePayload();
  assert.deepEqual(unwrapWorkflowPayload({ result: JSON.stringify(payload) }), payload);
});

test('source fingerprint command emits a stable shaped fingerprint', () => {
  const command = join(ROOT, 'tools', 'rop-audit', 'source-fingerprint.mjs');
  const first = spawnSync(process.execPath, [command, '--root', ROOT, '--pack', '1'], { encoding: 'utf8' });
  const second = spawnSync(process.execPath, [command, '--root', ROOT, '--pack', '1'], { encoding: 'utf8' });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  const a = JSON.parse(first.stdout);
  const b = JSON.parse(second.stdout);
  assert.match(a.fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(a.fingerprint, b.fingerprint);
  assert.equal(a.pack, 1);
  assert.match(a.head, /^[a-f0-9]{40,64}$/);
});
});
