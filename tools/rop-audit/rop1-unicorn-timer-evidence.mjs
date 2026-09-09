#!/usr/bin/env node
// Saved-only independent grammar for the scoped timer diagnostic. No game,
// WinMM, Unicorn, current runtime probing or source rewrite is performed here.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deriveProbePlan, recomputeGroups, verifyProbeMetadata, savedBytes, pinnedBytes,
  parseSavedJson, exactProbeKeys as keys } from './rop1-unicorn-call-evidence.mjs';

const MAX = 1024 * 1024, SUCCESS = 'SYNTHETIC_TIMER_PHASES_MEASURED_NOT_GAME_EVIDENCE';
const PHASES = ['baseline', 'scoped-1ms', 'restored'];
const SOURCES = ['tools/rop-audit/rop1-unicorn-call-probe.py', 'tests/test_rop1_unicorn_call_probe.py',
  'tools/rop-audit/rop1_native_cpu.py', 'tools/rop-audit/rop1_normal_start_cpu.py',
  'tools/rop-audit/rop1-unicorn-timer-probe.py', 'tests/test_rop1_unicorn_timer_probe.py'];
const REGISTERS = { cpsr: 0x10, pc: 0x10000000, lr: 0x200FF000, sp: 0x40000F00, r0: 0xA5A5A5A5, r1: 0x30000000 };
const integer = (v, low, high) => assert.ok(Number.isSafeInteger(v) && v >= low && v <= high, 'Bounded integer');
const finite = (v, low, high) => assert.ok(typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high, 'Finite bound');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function deriveTimerProbePlan() {
  return { schema: 'rop1-unicorn-synthetic-timer-probe-v1', synthetic_only: true, original_game_executions: 0,
    phases: [...PHASES], returning_plan: deriveProbePlan(), calls_per_phase: 129, synthetic_calls: 387, period_ms: 1,
    minimum_windows_build: 19041, loop_hex: 'feffffea', loop_timeout_us: 20000, loop_count: 0,
    short_watchdog_is_30s_bound_certification: false, child_seconds: 35, wall_seconds: 45, max_bytes: MAX,
    automatic_retry: false, gameplay_timeout_ms_unchanged: 30000, gameplay_wall_seconds_unchanged: 120,
    timeout_zero_gameplay_authorized: false };
}

export function verifyTimerMeasurement(m) {
  keys(m, ['status', 'error', 'windows', 'phases', 'api_receipts', 'synthetic_calls', 'cleanup', 'gameplay_changes',
    'worker_elapsed_ms', 'loaded_primary_dll', 'loaded_winmm', 'winmm_before', 'winmm_after',
    'source_before', 'source_after', 'runtime_before', 'runtime_after']);
  assert.equal(m.status, SUCCESS); assert.equal(m.error, null); assert.equal(m.synthetic_calls, 387);
  assert.equal(m.cleanup, 'PAIRED_END_SUCCESS'); assert.equal(m.gameplay_changes, false);
  keys(m.windows, ['platform', 'major', 'minor', 'build', 'platform_id']);
  assert.equal(m.windows.platform, 'win32'); assert.equal(m.windows.major, 10); assert.equal(m.windows.minor, 0);
  assert.equal(m.windows.platform_id, 2); integer(m.windows.build, 19041, 0x7FFFFFFF);
  assert.deepEqual(m.api_receipts, ['timeBeginPeriod', 'timeEndPeriod'].map((name, index) =>
    ({ index, name, period_ms: 1, returncode: 0, returned: true, error: null })), 'Exact matched positive timer begin/end');
  assert.ok(Array.isArray(m.phases)); assert.equal(m.phases.length, 3); let elapsed = 0;
  const groups = [];
  for (const [pi, phase] of m.phases.entries()) {
    keys(phase, ['name', 'status', 'samples', 'watchdog', 'groups', 'synthetic_code_data_unchanged']);
    assert.equal(phase.name, PHASES[pi]); assert.equal(phase.status, 'OBSERVED'); assert.equal(phase.synthetic_code_data_unchanged, true);
    assert.ok(Array.isArray(phase.samples)); assert.equal(phase.samples.length, 128);
    const originals = phase.samples.map((row, i) => {
      const { global_index, returned, error, ...original } = row;
      assert.equal(global_index, pi * 129 + i); assert.equal(returned, true); assert.equal(error, null);
      elapsed += original.elapsed_ns; return original;
    });
    const recomputed = recomputeGroups(originals); assert.deepEqual(phase.groups, recomputed, 'Independent phase aggregate'); groups.push(recomputed);
    const w = phase.watchdog;
    keys(w, ['global_index', 'begin', 'until', 'timeout_us', 'count', 'code_before_hex', 'registers_before', 'returned', 'error',
      'short_watchdog_is_30s_bound_certification', 'elapsed_ns', 'registers_after', 'code_after_hex', 'stack_tail_hex',
      'data_after_hex', 'query_timeout_value', 'query_timeout']);
    assert.equal(w.global_index, pi * 129 + 128); assert.equal(w.begin, REGISTERS.pc); assert.equal(w.until, REGISTERS.lr);
    assert.equal(w.timeout_us, 20000); assert.equal(w.count, 0); assert.equal(w.returned, true); assert.equal(w.error, null);
    assert.deepEqual(w.registers_before, REGISTERS); assert.deepEqual(w.registers_after, REGISTERS);
    assert.equal(w.code_before_hex, 'feffffea'); assert.equal(w.code_after_hex, 'feffffea');
    assert.equal(w.stack_tail_hex, '00'.repeat(64)); assert.equal(w.data_after_hex, '78563412');
    assert.equal(w.query_timeout_value, 1); assert.equal(w.query_timeout, true); assert.equal(w.short_watchdog_is_30s_bound_certification, false);
    integer(w.elapsed_ns, 0, 34999999999); elapsed += w.elapsed_ns;
  }
  finite(m.worker_elapsed_ms, 0, 34999.999); assert.ok(elapsed / 1e6 <= m.worker_elapsed_ms + 0.0005, 'Measured calls fit worker wall');
  assert.deepEqual(m.winmm_after, m.winmm_before); keys(m.winmm_before, ['path', 'bytes', 'sha256']);
  assert.equal(m.loaded_winmm, m.winmm_before.path);
  assert.ok(typeof m.loaded_winmm === 'string' && isAbsolute(m.loaded_winmm), 'Absolute WinMM module identity');
  assert.equal(resolve(m.loaded_winmm), m.loaded_winmm, 'Canonical WinMM module identity');
  assert.ok(/(?:^|[\\/])(?:Windows[\\/])?System32[\\/]winmm\.dll$/i.test(m.loaded_winmm));
  integer(m.winmm_before.bytes, 1, 32 * MAX); assert.match(m.winmm_before.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(m.source_after, m.source_before); assert.deepEqual(m.runtime_after, m.runtime_before);
  return { phases: PHASES.map((name, index) => ({ name, groups: groups[index], watchdog_elapsed_ms: m.phases[index].watchdog.elapsed_ns / 1e6 })),
    samples_verified: 387, short_watchdog_is_30s_bound_certification: false };
}

export function verifyTimerResult(path) {
  const report = { schema: 'rop1-unicorn-timer-saved-verification-v1', status: 'REJECTED', error: null, saved_only: true,
    probe_executions: 0, original_game_executions: 0, game_pixel_credit: 0, full_rop1_parity: 'NOT_PROVEN',
    timer_resolution_cause: 'NOT_PROVEN', metadata_before_after: 'NOT_PROVEN', source_runtime_files_unchanged: 'NOT_PROVEN_FROM_SAVED_ONLY', raw: {} };
  try {
    const saved = savedBytes(resolve(path), MAX), r = parseSavedJson(saved.raw); report.result = saved.pin;
    keys(r, ['kind', 'status', 'error', 'plan', 'original_game_executions', 'gameplay_changes', 'automatic_retry', 'winjob_containment',
      'universal_host_stall_containment', 'timer_resolution_cause', 'source_before', 'source_after', 'runtime_before', 'runtime_after',
      'child', 'raw', 'measurement', 'elapsed_wall_ms']);
    assert.equal(r.kind, 'synthetic-arm-unicorn-process-local-timer-diagnostic'); assert.equal(r.status, SUCCESS); assert.equal(r.error, null);
    assert.deepEqual(r.plan, deriveTimerProbePlan()); assert.equal(r.original_game_executions, 0);
    for (const name of ['gameplay_changes', 'automatic_retry', 'winjob_containment']) assert.equal(r[name], false);
    assert.equal(r.universal_host_stall_containment, 'NOT_PROVEN'); assert.equal(r.timer_resolution_cause, 'NOT_PROVEN');
    finite(r.elapsed_wall_ms, 0, 44999.999);
    const { root, runtime, originalPin } = verifyProbeMetadata(r, SOURCES); report.raw.original_runtime_receipt = originalPin;
    keys(r.child, ['argv', 'pid', 'owned_children', 'subprocess_descendants_launched', 'returncode', 'waited', 'timeout', 'kill_requested', 'communicate_completed']);
    assert.deepEqual(r.child.argv, [runtime.support[2].path, '-I', '-B', r.source_before[4].path, '--root', root, '--synthetic-child']);
    integer(r.child.pid, 1, 0x7FFFFFFF); assert.equal(r.child.owned_children, 1); assert.equal(r.child.subprocess_descendants_launched, 0);
    assert.equal(r.child.returncode, 0); assert.equal(r.child.waited, true); assert.equal(r.child.timeout, false); assert.equal(r.child.kill_requested, false);
    assert.equal(r.child.communicate_completed, true);
    keys(r.raw, ['stdin', 'stdout', 'stderr']); const raw = {};
    for (const name of ['stdin', 'stdout', 'stderr']) {
      const value = pinnedBytes(r.raw[name], resolve(`${saved.pin.path}.d`, `${name}.bin`), MAX); raw[name] = value.raw; report.raw[name] = value.pin;
    }
    assert.equal(raw.stderr.length, 0); const input = parseSavedJson(raw.stdin); keys(input, ['plan', 'runtime', 'source']);
    assert.deepEqual(input.plan, r.plan); assert.deepEqual(input.runtime, runtime); assert.deepEqual(input.source, r.source_before);
    const m = parseSavedJson(raw.stdout); assert.deepEqual(m, r.measurement, 'Raw child output binds all measurements');
    const checked = verifyTimerMeasurement(m); assert.deepEqual(m.source_before, r.source_before); assert.deepEqual(m.runtime_before, runtime);
    assert.equal(m.loaded_primary_dll, runtime.primary_dll); assert.ok(m.worker_elapsed_ms <= r.elapsed_wall_ms);
    Object.assign(report, checked, { status: 'SAVED_SYNTHETIC_TIMER_RAW_VERIFIED_METADATA_NOT_REPROVEN',
      metadata_before_after: 'EMBEDDED_PINS_EQUAL_NOT_INDEPENDENTLY_REPROVEN' });
  } catch (error) { report.error = `${error.name}: ${error.message}`; }
  return report;
}

function main(args) {
  assert.equal(args.length, 4); assert.equal(args[0], '--result'); assert.equal(args[2], '--output');
  const report = verifyTimerResult(resolve(args[1])), bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  assert.ok(bytes.length <= MAX); writeFileSync(resolve(args[3]), bytes, { flag: 'wx' });
  console.log(JSON.stringify({ status: report.status, error: report.error, output: resolve(args[3]), bytes: bytes.length, sha256: sha(bytes) }));
  return report.status === 'REJECTED' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
