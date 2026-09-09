#!/usr/bin/env node
// Clock-refined original-record projection plus real ARM timer boundaries.
// No-path classifications never become command execution or full-pack credit.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRetry, reviewResidualFlow } from './rop1-residual-flow-review.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CLOCK_FLOW = Object.freeze({ events: Object.freeze([1, 2, 3, 4, 13, 14, 72, 97, 128, 151]),
  quests: Object.freeze([22, 24, 25]), trackTimer: true, maxStates: 250000 });
export function clockCases() {
  const rows = [];
  for (const mode of ['off-cold', 'off-warm', 'five', 'ten', 'rearm-five', 'rearm-ten'])
    for (const pause of [false, true]) for (const owner of [0, 1]) for (const delta of [-1, 0, 1]) {
      const minutes = mode.endsWith('five') ? 5 : mode.endsWith('ten') ? 10 : 0;
      rows.push({ id: rows.length, mode, minutes, pause, owner, delta, expired: minutes > 0 && delta >= 0 });
    }
  return rows;
}
const op22 = minutes => ({ call: 'EventMgr_setParam1', args: [22, { token_hex: Buffer.from([minutes]).toString('hex') }] });
const timerRead = () => ({ read: { symbol: 'mainFrame', offset: 8, size: 56 } });
export function clockCommands(cases) {
  assert.ok(cases.length && cases.length <= 72);
  const commands = ROOM_BOOT.map(call => ({ call }));
  for (const watch of ['GameFrame_drawTimer', 'getSwitchEvent', 'GameOver_OnMsgOpen', 'EventMgr_checkAndDoEvent', 'GameFrame_TimerOff']) commands.push({ watch });
  for (const c of cases) {
    assert.ok(Number.isInteger(c.id) && c.id >= 0 && [0, 5, 10].includes(c.minutes) && [-1, 0, 1].includes(c.delta));
    const base = 100000 + c.id * 2000000, warm = c.mode === 'off-warm' || c.mode.startsWith('rearm-');
    const retained = c.mode.startsWith('rearm-') ? 4000 : 0;
    commands.push({ clock_ms: base }, { call: 'GameFrame_TimerOff' }, { call: 'initSwitch' });
    if (warm) commands.push(op22(5), { clock_ms: base + 4000 }, { call: 'GameFrame_TimerPause', args: [1] });
    const start = base + 5000, probe = start + (c.minutes ? c.minutes * 60000 - retained : 600000) + c.delta;
    commands.push({ clock_ms: start }, op22(c.minutes), { clock_ms: probe });
    if (c.pause) commands.push({ call: 'GameFrame_TimerPause', args: [1] }, { clock_ms: probe + 1234 });
    commands.push(timerRead(), { call: 'GameFrame_drawTimer', args: [c.owner] },
      { call: 'getSwitchEvent', args: [110] }, timerRead());
  }
  return commands;
}
export function timerFields(hex) {
  const bytes = Buffer.from(hex, 'hex'); assert.equal(bytes.length, 56);
  const number = offset => { const value = bytes.readBigUInt64LE(offset); assert.ok(value <= BigInt(Number.MAX_SAFE_INTEGER)); return Number(value); };
  return { limit: number(8), start: number(16), accumulated: number(24), paused: bytes[32], image: bytes.readUInt32LE(52) };
}
export function validateCallTrace(commands, native) {
  assert.equal(native.status, 'CALLS_RETURNED');
  const calls = commands.filter(c => c.call), observed = native.observations.filter(o => o.call);
  assert.equal(native.calls.length, calls.length); assert.equal(observed.length, calls.length);
  assert.deepEqual(native.observations.map(o => o.call ? { call: o.call } : o.read ? { read: o.read } : o),
    commands.map(c => c.call ? { call: c.call } : c));
  for (let i = 0; i < calls.length; i++) {
    const actual = native.calls[i], expected = calls[i];
    assert.equal(actual.name, expected.call); assert.equal(observed[i].call, expected.call);
    assert.equal(observed[i].r0, actual.args_at_return[0]); assert.equal(actual.args.length, (expected.args ?? []).length);
    for (const [k, arg] of (expected.args ?? []).entries()) {
      if (typeof arg === 'number') assert.equal(actual.args[k], arg);
      else { assert.deepEqual(Object.keys(arg), ['token_hex']); assert.ok(Number.isInteger(actual.args[k]) && actual.args[k] > 0); }
    }
  }
}
export function compareClocks(cases, native) {
  validateCallTrace(clockCommands(cases), native);
  const reads = native.observations.filter(o => o.read), flags = native.observations.filter(o => o.call === 'getSwitchEvent');
  const draws = native.observed_calls.map((c, i) => [c, i]).filter(([c]) => c.name === 'GameFrame_drawTimer');
  assert.equal(reads.length, cases.length * 2); assert.equal(flags.length, cases.length); assert.equal(draws.length, cases.length);
  return cases.map((c, i) => {
    const before = timerFields(reads[i * 2].hex), after = timerFields(reads[i * 2 + 1].hex);
    assert.deepEqual(reads[i * 2].read, timerRead().read); assert.deepEqual(reads[i * 2 + 1].read, timerRead().read);
    assert.equal(draws[i][0].args[0], c.owner);
    const end = native.observed_calls.findIndex((o, n) => n > draws[i][1] && o.name === 'getSwitchEvent');
    assert.ok(end > draws[i][1]); assert.equal(native.observed_calls[end].args[0], 110);
    const during = native.observed_calls.slice(draws[i][1] + 1, end);
    const handoffs = during.filter(o => ['GameOver_OnMsgOpen', 'EventMgr_checkAndDoEvent'].includes(o.name))
      .map(o => ({ name: o.name, args: o.args.slice(0, o.name === 'GameOver_OnMsgOpen' ? 1 : 2) }));
    const expectedHandoffs = c.expired ? [c.owner ? { name: 'GameOver_OnMsgOpen', args: [0] }
      : { name: 'EventMgr_checkAndDoEvent', args: [0xffffffff, 11] }] : [];
    const accumulated = c.minutes ? c.pause ? c.minutes * 60000 + c.delta : c.mode.startsWith('rearm-') ? 4000 : 0 : 0;
    const expected = { limit: c.minutes * 60000, accumulated, paused: c.minutes && c.pause ? 1 : 0,
      image_present: c.minutes > 0, event110: Number(c.expired), after_armed: c.minutes > 0 && !c.expired, handoffs: expectedHandoffs };
    const actual = { limit: before.limit, accumulated: before.accumulated, paused: before.paused,
      image_present: before.image !== 0, event110: flags[i].r0, after_armed: after.limit > 0 && after.image !== 0, handoffs };
    if (c.expired || !c.minutes) assert.deepEqual(after, { limit: 0, start: 0, accumulated: 0, paused: 0, image: 0 });
    assert.equal(during.filter(o => o.name === 'GameFrame_TimerOff').length, Number(c.expired));
    return { ...c, expected, actual, before, after, equal: JSON.stringify(expected) === JSON.stringify(actual) };
  });
}
export function extendedResetCases() {
  const rows = [];
  for (const clear of [0, 1, 2]) for (const set of [false, true]) for (const quest of [0, 1, 2, 3])
    rows.push({ id: rows.length, map: 20, event: 11, pending: null, clear, events: set ? (1 << CLOCK_FLOW.events.length) - 1 : 0,
      quests: CLOCK_FLOW.quests.map(() => quest), timerArmed: false });
  return rows;
}
export function extendedResetCommands(cases) {
  assert.ok(cases.length && cases.length <= 24);
  const commands = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  for (const c of cases) {
    commands.push({ call: 'initSwitch' }, { write: { symbol: '_cntClear', hex: Buffer.from([c.clear]).toString('hex') } });
    CLOCK_FLOW.events.forEach((id, i) => commands.push({ call: 'setSwitchEvent', args: [id, c.events >> i & 1] }));
    CLOCK_FLOW.quests.forEach((id, i) => commands.push({ call: 'setQuestSwitch', args: [id, c.quests[i]] }));
    commands.push({ call: 'GameOver_initGame' });
    CLOCK_FLOW.events.forEach(id => commands.push({ call: 'getSwitchEvent', args: [id] }));
    CLOCK_FLOW.quests.forEach(id => commands.push({ call: 'getSwitchQuest', args: [id] }));
  }
  return commands;
}
export function compareExtendedReset(cases, native) {
  const commands = extendedResetCommands(cases);
  // The generic trace schema calls raw memory writes supplied_state.
  validateCallTrace(commands.map(c => c.write ? { supplied_state: c.write } : c), native);
  const observations = native.observations.filter(o => ['getSwitchEvent', 'getSwitchQuest'].includes(o.call));
  const width = CLOCK_FLOW.events.length + CLOCK_FLOW.quests.length; assert.equal(observations.length, cases.length * width);
  return cases.map((c, i) => {
    const group = observations.slice(i * width, (i + 1) * width), expectedState = projectRetry(c, CLOCK_FLOW);
    const actual = group.map(o => o.r0), expected = [...CLOCK_FLOW.events.map((_, k) => expectedState.events >> k & 1), ...expectedState.quests];
    return { id: c.id, input: c, actual, expected, equal: JSON.stringify(actual) === JSON.stringify(expected) };
  });
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), baseline, output; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--baseline', '--output'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--baseline') baseline = p; else output = p; }
  assert.ok(baseline && output && !existsSync(output)); const started = performance.now(), before = fingerprint(root), runner = runnerDigest(), baselineSha = sha(readFileSync(baseline));
  let review, error = null, jobs = []; const clock = clockCases(), reset = extendedResetCases();
  try {
    review = await reviewResidualFlow(root, baseline, CLOCK_FLOW); assert.equal(review.source_baseline, before.fingerprint);
    const guest = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
    review.clock_contract_spans = [[0x38734, 0x16c], [0x3d084, 0x1a0], [0x3d240, 0x498]].map(([address, size]) => ({ address, size, sha256: sha(guest.read(address, size)) }));
    console.log(JSON.stringify({ phase: 'flow', summary: review.summary, states: review.flow.summary }));
    jobs = await Promise.all([['clock', clock, clockCommands, compareClocks], ['reset', reset, extendedResetCommands, compareExtendedReset]].map(async ([kind, cases, commands, compare]) => {
      const path = `${output}.${kind}.json`, job = { kind, path, rows: [], error: null };
      try {
        const r = await runCpuJob(root, commands(cases), path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: r.status, runtime: r.runtime_before, guest_sha256: r.guest_sha256 });
        assert.equal(r.guest_sha256, guest.sha256); assert.deepEqual(r.runtime_before, r.runtime_after);
        job.rows = compare(cases, r);
      } catch (e) { job.error = e.stack; }
      return job;
    }));
    assert.ok(jobs.every(j => !j.error), 'Incomplete original timer/reset evidence; inspect jobs');
    assert.ok(jobs.every(j => j.rows.every(r => r.equal)), 'Original CPU contradicts refined contract');
  } catch (e) { error = e.stack; }
  const after = fingerprint(root), runnerAfter = runnerDigest(), sealed = !error && before.fingerprint === after.fingerprint && runner === runnerAfter && baselineSha === sha(readFileSync(baseline));
  const report = { schema_version: 1, pack: 1, audit_kind: 'clock-refined-residual-flow', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_CLOCK_PROJECTION_AND_CPU_CONTRACT_MATCHED' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_sha256_before: runner, runner_sha256_after: runnerAfter, baseline: { path: baseline, sha256: baselineSha }, ...review, jobs, error,
    limits: ['Finite projection under declared native write/handoff contract; no command execution credit or whole native play proof',
      'Tracked clock is armed/not armed, not elapsed time; expiry allowed at any armed instruction boundary. Authored spatial/ownership constraints remain relaxed.',
      'CPU timer cases supply time and op22 Token input; 24 reset patterns are not the Cartesian product of all tracked states.',
      'Normal save/load presumed to restore a previously reachable state. Corrupt/imported saves, computed native entry, OS and audible output remain separate.'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: report.status, summary: report.summary, jobs: jobs.map(j => ({ kind: j.kind, rows: j.rows.length, differences: j.rows.filter(r => !r.equal).length, error: j.error })), duration_ms: report.duration_ms, error }));
  process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
