import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { CLOCK_FLOW, clockCases, clockCommands, timerFields, compareClocks, extendedResetCases, extendedResetCommands, compareExtendedReset } from '../tools/rop-audit/rop1-residual-timer-review.mjs';
import { projectRetry } from '../tools/rop-audit/rop1-residual-flow-review.mjs';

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
  const root = resolve(import.meta.dirname, '..'), script = resolve(root, 'tools/rop-audit/rop1-residual-timer-review.mjs');
  for (const args of [['--bad'], ['--root'], ['--root', root, '--root', root], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
