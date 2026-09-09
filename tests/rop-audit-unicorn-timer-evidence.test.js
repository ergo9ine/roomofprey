// Synthetic saved-file controls only: no WinMM/Unicorn/game/current-source reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { recomputeGroups } from '../tools/rop-audit/rop1-unicorn-call-evidence.mjs';
import { deriveTimerProbePlan, verifyTimerMeasurement, verifyTimerResult } from '../tools/rop-audit/rop1-unicorn-timer-evidence.mjs';
const sha = b => createHash('sha256').update(b).digest('hex'), clone = structuredClone;
const pin = (path, digit, bytes = 4096) => ({ path, bytes, sha256: digit.repeat(64) });
const save = (path, value) => { const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value) + '\n');
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); return { path, bytes: bytes.length, sha256: sha(bytes) }; };
const REGS = { cpsr: 0x10, pc: 0x10000000, lr: 0x200FF000, sp: 0x40000F00, r0: 0xA5A5A5A5, r1: 0x30000000 };

function measurement() {
  const phases = ['baseline', 'scoped-1ms', 'restored'].map((name, pi) => {
    const original = [];
    for (let repeat = 0; repeat < 16; repeat++) for (const stub of ['empty', 'getter']) for (const hook of ['none', 'exact-entry'])
      for (const timeout_us of repeat % 2 === 0 ? [30000000, 0] : [0, 30000000]) {
        const begin = 0x10000000 + (stub === 'empty' ? 0 : 32);
        original.push({ index: original.length, repeat, stub, hook, timeout_us, count: 0, elapsed_ns: 1000000,
          begin, until: REGS.lr, pc: REGS.lr, lr: REGS.lr, sp: REGS.sp, r0: stub === 'empty' ? REGS.r0 : 0x12345678,
          r1: REGS.r1, hook_receipts: hook === 'none' ? [] : [{ pc: begin, size: 4 }], stack_tail_hex: '00'.repeat(64) });
      }
    return { name, status: 'OBSERVED', synthetic_code_data_unchanged: true, groups: recomputeGroups(original),
      samples: original.map((r, i) => ({ ...r, global_index: pi * 129 + i, returned: true, error: null })),
      watchdog: { global_index: pi * 129 + 128, begin: REGS.pc, until: REGS.lr, timeout_us: 20000, count: 0,
        code_before_hex: 'feffffea', registers_before: clone(REGS), returned: true, error: null,
        short_watchdog_is_30s_bound_certification: false, elapsed_ns: 20000000, registers_after: clone(REGS), code_after_hex: 'feffffea',
        stack_tail_hex: '00'.repeat(64), data_after_hex: '78563412', query_timeout_value: 1, query_timeout: true } };
  });
  return { status: 'SYNTHETIC_TIMER_PHASES_MEASURED_NOT_GAME_EVIDENCE', error: null, phases,
    windows: { platform: 'win32', major: 10, minor: 0, build: 26200, platform_id: 2 },
    api_receipts: ['timeBeginPeriod', 'timeEndPeriod'].map((name, index) => ({ index, name, period_ms: 1, returncode: 0, returned: true, error: null })),
    synthetic_calls: 387, cleanup: 'PAIRED_END_SUCCESS', gameplay_changes: false, worker_elapsed_ms: 500,
    loaded_primary_dll: 'synthetic', loaded_winmm: resolve(tmpdir(), 'Windows/System32/winmm.dll'),
    winmm_before: pin(resolve(tmpdir(), 'Windows/System32/winmm.dll'), 'b'), winmm_after: pin(resolve(tmpdir(), 'Windows/System32/winmm.dll'), 'b'),
    source_before: [], source_after: [], runtime_before: {}, runtime_after: {} };
}

function fixture() {
  const root = mkdtempSync(resolve(tmpdir(), 'rop1-timer-saved-')), path = resolve(root, 'scratch/rop1-audit-results/timer/result.json');
  const source = ['tools/rop-audit/rop1-unicorn-call-probe.py', 'tests/test_rop1_unicorn_call_probe.py', 'tools/rop-audit/rop1_native_cpu.py',
    'tools/rop-audit/rop1_normal_start_cpu.py', 'tools/rop-audit/rop1-unicorn-timer-probe.py', 'tests/test_rop1_unicorn_timer_probe.py']
    .map((p, i) => pin(resolve(root, p), String(i + 1)));
  const directory = resolve(root, '.analysis/rop1/unicorn-runtime/unicorn');
  const core = [pin(resolve(directory, '__init__.py'), '5'), pin(resolve(directory, 'lib/unicorn.dll'), '6')];
  const nativeRuntime = { python: 'synthetic', unicorn: '2.1.4', pyelftools: '0.33',
    files: Object.fromEntries([...core.map(p => [p.path, p.sha256]), [source[2].path, source[2].sha256]]) };
  const native = { kind: 'original-arm-normal-start-first-stable-room', source_sealed: true, runtime_unchanged: true,
    original_unchanged: true, runtime_before: nativeRuntime, runtime_after: clone(nativeRuntime), driver_sha256: source[3].sha256 };
  const runtime = { version: '2.1.4', core, support: [pin(resolve(directory, 'include/unicorn/unicorn.h'), '7'),
    pin(resolve(directory, '../unicorn-2.1.4.dist-info/METADATA'), '8'), pin(resolve(root, 'runtime/python.exe'), '9')],
    receipt: save(resolve(root, 'scratch/rop1-audit-results/native/native.json'), native), primary_dll: resolve(directory, 'lib/unicorn.dll'),
    python: 'synthetic', package_directory: directory };
  const m = measurement(); Object.assign(m, { loaded_primary_dll: runtime.primary_dll, source_before: source, source_after: clone(source),
    runtime_before: runtime, runtime_after: clone(runtime) });
  const result = { kind: 'synthetic-arm-unicorn-process-local-timer-diagnostic', status: m.status, error: null, plan: deriveTimerProbePlan(),
    original_game_executions: 0, gameplay_changes: false, automatic_retry: false, winjob_containment: false,
    universal_host_stall_containment: 'NOT_PROVEN', timer_resolution_cause: 'NOT_PROVEN', source_before: source, source_after: clone(source),
    runtime_before: runtime, runtime_after: clone(runtime), child: { argv: [runtime.support[2].path, '-I', '-B', source[4].path, '--root', root, '--synthetic-child'],
      pid: 1234, owned_children: 1, subprocess_descendants_launched: 0, returncode: 0, waited: true, timeout: false, kill_requested: false, communicate_completed: true },
    raw: {}, measurement: m, elapsed_wall_ms: 750 };
  const write = () => { result.raw.stdin = save(`${path}.d/stdin.bin`, { plan: result.plan, runtime: result.runtime_before, source: result.source_before });
    result.raw.stdout = save(`${path}.d/stdout.bin`, result.measurement); result.raw.stderr = save(`${path}.d/stderr.bin`, Buffer.alloc(0)); save(path, result); };
  write(); return { root, path, result, write, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('positive measurement verifies 384 returns plus 3 watchdog receipts without game credit', () => {
  const result = verifyTimerMeasurement(measurement()); assert.equal(result.samples_verified, 387);
  assert.equal(result.short_watchdog_is_30s_bound_certification, false); assert.deepEqual(result.phases.map(p => p.name), ['baseline', 'scoped-1ms', 'restored']);
});
test('complete positive saved fixture verifies exact raw and independent sample grammar', () => {
  const f = fixture(); try { const r = verifyTimerResult(f.path); assert.equal(r.status, 'SAVED_SYNTHETIC_TIMER_RAW_VERIFIED_METADATA_NOT_REPROVEN', r.error);
    assert.equal(r.samples_verified, 387); assert.equal(r.probe_executions, 0); assert.equal(r.original_game_executions, 0);
    assert.equal(r.game_pixel_credit, 0); assert.equal(r.full_rop1_parity, 'NOT_PROVEN'); } finally { f.cleanup(); }
});
for (const [name, change] of [
  ['phase order', m => { [m.phases[0], m.phases[1]] = [m.phases[1], m.phases[0]]; }],
  ['phase omission', m => m.phases.pop()], ['extra phase', m => m.phases.push(clone(m.phases[2]))],
  ['return omitted', m => m.phases[0].samples.pop()], ['global index', m => m.phases[1].samples[0].global_index = 0],
  ['return failed', m => m.phases[0].samples[0].returned = false], ['return PC', m => m.phases[0].samples[0].pc = 0],
  ['stack mutation', m => m.phases[0].samples[0].stack_tail_hex = 'ff'.repeat(64)],
  ['timeout disabled', m => m.phases[0].samples[0].timeout_us = 0], ['count limiting', m => m.phases[0].samples[0].count = 1],
  ['extra row keys', m => m.phases[0].samples[0].normalized = true], ['aggregate forged', m => m.phases[0].groups['empty/none/30000000'].median_ms++],
  ['hook omitted', m => m.phases[0].samples[2].hook_receipts = []], ['watchdog query false', m => m.phases[1].watchdog.query_timeout = false],
  ['watchdog query bool', m => m.phases[0].watchdog.query_timeout_value = true], ['watchdog loop changed', m => m.phases[2].watchdog.code_after_hex = '1eff2fe1'],
  ['watchdog register', m => m.phases[0].watchdog.registers_after.pc++], ['watchdog timeout zero', m => m.phases[0].watchdog.timeout_us = 0],
  ['watchdog 30s certificate', m => m.phases[0].watchdog.short_watchdog_is_30s_bound_certification = true],
  ['watchdog omitted', m => m.phases[1].watchdog = null], ['unknown Windows', m => m.windows.major = 11],
  ['pre process-local Windows', m => m.windows.build = 19040], ['Windows bool', m => m.windows.build = true],
  ['unpaired timer', m => m.api_receipts.pop()], ['failed end', m => m.api_receipts[1].returncode = 1],
  ['period mismatch', m => m.api_receipts[1].period_ms = 2], ['bool success', m => m.api_receipts[0].returncode = false],
  ['unproven cleanup', m => m.cleanup = 'END_REQUIRED'], ['elapsed bool', m => m.worker_elapsed_ms = true],
  ['elapsed too short', m => m.worker_elapsed_ms = 1], ['gameplay changed', m => m.gameplay_changes = true],
  ['wrong API path', m => { m.loaded_winmm = resolve(tmpdir(), 'wrong.dll'); m.winmm_before.path = m.loaded_winmm; m.winmm_after.path = m.loaded_winmm; }],
  ['relative API identity', m => { m.loaded_winmm = 'System32/winmm.dll'; m.winmm_before.path = m.loaded_winmm; m.winmm_after.path = m.loaded_winmm; }],
  ['noncanonical API identity', m => { m.loaded_winmm = resolve(tmpdir(), 'Windows') + '/unused/../System32/winmm.dll'; m.winmm_before.path = m.loaded_winmm; m.winmm_after.path = m.loaded_winmm; }],
]) test(`measurement rejects ${name}`, () => { const m = measurement(); change(m); assert.throws(() => verifyTimerMeasurement(m)); });

for (const [name, change] of [
  ['extra child arg', r => r.child.argv.push('--other')], ['wrong child file', r => r.child.argv[3] = r.source_before[0].path],
  ['unwaited', r => r.child.waited = false], ['pipe unsettled', r => r.child.communicate_completed = false], ['child failure', r => r.child.returncode = 2], ['child timeout', r => r.child.timeout = true],
  ['source drift', r => r.source_after[4].sha256 = '0'.repeat(64)], ['game timeout plan', r => r.plan.gameplay_timeout_ms_unchanged = 0],
  ['wall plan', r => r.plan.gameplay_wall_seconds_unchanged = 300], ['new runtime', r => r.runtime_after.core[0].sha256 = '0'.repeat(64)],
]) test(`saved rejects ${name}`, () => { const f = fixture(); try { change(f.result); f.write(); assert.equal(verifyTimerResult(f.path).status, 'REJECTED'); } finally { f.cleanup(); } });

test('saved raw tampering is rejected even if embedded result is unchanged', () => { const f = fixture(); try {
  writeFileSync(f.result.raw.stdout.path, '{}\n'); assert.equal(verifyTimerResult(f.path).status, 'REJECTED'); } finally { f.cleanup(); } });
test('duplicate JSON key with resealed raw pin is rejected', () => { const f = fixture(); try {
  f.result.raw.stdin = save(f.result.raw.stdin.path, Buffer.from('{"plan":{},"plan":{},"runtime":{},"source":[]}\n')); save(f.path, f.result);
  assert.match(verifyTimerResult(f.path).error, /Duplicate JSON key/); } finally { f.cleanup(); } });
