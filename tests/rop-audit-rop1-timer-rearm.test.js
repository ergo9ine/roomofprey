import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { projectFlow } from '../tools/rop-audit/rop1-residual-flow-review.mjs';
import { TIMER_FLOW, timerLoadCases, timerLoadCommands, compareTimerLoad, webTimerLoads } from '../tools/rop-audit/rop1-timer-rearm-review.mjs';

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
  const result = await webTimerLoads(resolve(import.meta.dirname, '..'), timerLoadCases());
  assert.equal(result.rows.length, 15);
  assert.ok(result.rows.every(r => r.remaining === r.minutes * 60000 - r.elapsed && r.paused && r.map === 110));
});

test('rearm CLI rejects missing, duplicate, unknown and overwrite requests', () => {
  const script = resolve(import.meta.dirname, '../tools/rop-audit/rop1-timer-rearm-review.mjs');
  for (const args of [[], ['--bad'], ['--root'], ['--root', '.', '--root', '.'], ['--output', script, '--baseline', script]])
    assert.equal(spawnSync(process.execPath, [script, ...args], { windowsHide: true }).status, 2);
});
