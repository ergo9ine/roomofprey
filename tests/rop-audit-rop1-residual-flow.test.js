import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { conditionQueues, projectedPredicate, projectWrites, projectRetry, projectFlow, retryCases, retryCommands, compareRetry } from '../tools/rop-audit/rop1-residual-flow-review.mjs';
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
  const root = resolve(import.meta.dirname, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-flow-review.mjs');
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
