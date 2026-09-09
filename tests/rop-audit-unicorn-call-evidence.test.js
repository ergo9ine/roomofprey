// Synthetic saved-file mutations only. Never import/run Unicorn or a game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { deriveProbePlan, recomputeGroups, verify } from '../tools/rop-audit/rop1-unicorn-call-evidence.mjs';

const sha = raw => createHash('sha256').update(raw).digest('hex');
const clone = value => structuredClone(value);
const empty = sha(Buffer.alloc(0));
const save = (path, value) => { const raw = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value) + '\n');
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, raw); return { path, bytes: raw.length, sha256: sha(raw) }; };
const pin = (path, digit, bytes = 4096) => ({ path, bytes, sha256: digit.repeat(64) });

function fixture() {
  const root = mkdtempSync(resolve(tmpdir(), 'rop1-call-saved-')); const resultPath = resolve(root, 'scratch/rop1-audit-results/probe/result.json');
  const source = ['tools/rop-audit/rop1-unicorn-call-probe.py', 'tests/test_rop1_unicorn_call_probe.py', 'tools/rop-audit/rop1_native_cpu.py', 'tools/rop-audit/rop1_normal_start_cpu.py']
    .map((name, index) => pin(resolve(root, name), String(index + 1)));
  const directory = resolve(root, '.analysis/rop1/unicorn-runtime/unicorn');
  const core = [pin(resolve(directory, '__init__.py'), '5'), pin(resolve(directory, 'lib/unicorn.dll'), '6'),
    { path: resolve(directory, 'unicorn_py3/arch/__init__.py'), bytes: 0, sha256: empty }];
  const nativeRuntime = { python: 'synthetic Python metadata only', unicorn: '2.1.4', pyelftools: '0.33', files:
    Object.fromEntries([...core.map(value => [value.path, value.sha256]), [source[2].path, source[2].sha256]]) };
  const native = { kind: 'original-arm-normal-start-first-stable-room', source_sealed: true, runtime_unchanged: true,
    original_unchanged: true, runtime_before: nativeRuntime, runtime_after: clone(nativeRuntime), driver_sha256: source[3].sha256 };
  const runtime = { version: '2.1.4', core, support: [pin(resolve(directory, 'include/unicorn/unicorn.h'), '7'),
    pin(resolve(directory, '../unicorn-2.1.4.dist-info/METADATA'), '8'), pin(resolve(root, 'runtime/python.exe'), '9')],
    receipt: save(resolve(root, 'scratch/rop1-audit-results/native/native.json'), native), primary_dll: resolve(directory, 'lib/unicorn.dll'),
    python: nativeRuntime.python, package_directory: directory };
  const samples = []; const RETURN = 0x200FF000;
  for (let repeat = 0; repeat < 16; repeat++) for (const stub of ['empty', 'getter']) for (const hook of ['none', 'exact-entry']) {
    for (const timeout_us of repeat % 2 === 0 ? [30000000, 0] : [0, 30000000]) {
      const begin = 0x10000000 + (stub === 'empty' ? 0 : 32);
      samples.push({ index: samples.length, repeat, stub, hook, timeout_us, count: 0, elapsed_ns: 1000000,
        begin, until: RETURN, pc: RETURN, lr: RETURN, sp: 0x40000F00, r0: stub === 'empty' ? 0xA5A5A5A5 : 0x12345678,
        r1: 0x30000000, hook_receipts: hook === 'none' ? [] : [{ pc: begin, size: 4 }], stack_tail_hex: '00'.repeat(64) });
    }
  }
  const measured = { samples, groups: recomputeGroups(samples), synthetic_calls: 128, worker_elapsed_ms: 130,
    synthetic_code_data_unchanged: true, loaded_primary_dll: runtime.primary_dll, runtime_unchanged: true };
  const result = { kind: 'synthetic-arm-unicorn-call-diagnostic', status: 'SYNTHETIC_CALLS_MEASURED_NOT_GAME_EVIDENCE', error: null,
    plan: deriveProbePlan(), original_game_executions: 0, gameplay_changes: false, thread_watchdog_cause: 'NOT_PROVEN',
    universal_host_stall_containment: 'NOT_PROVEN', winjob_containment: false, automatic_retry: false,
    source_before: source, source_after: clone(source), runtime_before: runtime, runtime_after: clone(runtime),
    child: { argv: [runtime.support[2].path, '-I', '-B', source[0].path, '--root', root, '--synthetic-child'], pid: 1234,
      owned_children: 1, subprocess_descendants_launched: 0, returncode: 0, waited: true, timeout: false, kill_requested: false },
    raw: {}, measurement: measured, elapsed_wall_ms: 250 };
  const write = () => {
    result.raw.stdin = save(`${resultPath}.d/stdin.bin`, { plan: result.plan, runtime: result.runtime_before });
    result.raw.stdout = save(`${resultPath}.d/stdout.bin`, result.measurement);
    result.raw.stderr = save(`${resultPath}.d/stderr.bin`, Buffer.alloc(0)); save(resultPath, result);
  };
  write(); return { root, resultPath, result, write, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

function mutation(name, change) {
  test(name, () => { const value = fixture(); try { change(value.result, value); value.write();
    const report = verify(value.resultPath); assert.equal(report.status, 'REJECTED'); assert.ok(report.error); } finally { value.cleanup(); } });
}

test('pure saved verifier preserves platform globals and verifies only saved controls', () => {
  const value = fixture(); const before = { performance: globalThis.performance, fetch: globalThis.fetch, Date: globalThis.Date };
  try { const report = verify(value.resultPath); assert.equal(report.status, 'SAVED_SYNTHETIC_RAW_VERIFIED_METADATA_NOT_REPROVEN');
    assert.equal(report.samples_verified, 128); assert.equal(report.original_game_executions, 0); assert.equal(report.probe_executions, 0);
    assert.equal(report.metadata_before_after, 'EMBEDDED_PINS_EQUAL_NOT_INDEPENDENTLY_REPROVEN');
    assert.equal(report.source_runtime_files_unchanged, 'NOT_PROVEN_FROM_SAVED_ONLY'); assert.equal(report.engine_thread_watchdog_cause, 'NOT_PROVEN');
    for (const [name, object] of Object.entries(before)) assert.equal(globalThis[name], object);
  } finally { value.cleanup(); }
});

test('group recomputation accepts unsorted timing values and exact half median', () => {
  const value = fixture(); try { value.result.measurement.samples.forEach(row => { row.elapsed_ns = (16 - row.repeat) * 100; });
    const groups = recomputeGroups(value.result.measurement.samples); for (const group of Object.values(groups)) {
      assert.equal(group.median_ms, 0.00085); assert.equal(group.total_ms, 0.0136); assert.equal(group.calls, 16);
    } } finally { value.cleanup(); }
});

mutation('v1 failed admission cannot become accepted evidence', result => { result.status = 'INCOMPLETE'; result.error = 'Pin byte/type bound'; result.child = null; result.raw = {}; result.measurement = null; });
mutation('wrong returned r0 rejected even when raw and summary match', result => { result.measurement.samples[0].r0 = 0; });
mutation('wrong return PC rejected', result => { result.measurement.samples[0].pc = 0; });
mutation('wrong LR rejected', result => { result.measurement.samples[0].lr = 0; });
mutation('wrong SP rejected', result => { result.measurement.samples[0].sp++; });
mutation('stack mutation rejected', result => { result.measurement.samples[0].stack_tail_hex = 'ff' + '00'.repeat(63); });
mutation('swapped row order rejected despite balanced groups', result => { [result.measurement.samples[0], result.measurement.samples[1]] = [result.measurement.samples[1], result.measurement.samples[0]]; });
mutation('forged repeat rejected', result => { result.measurement.samples[0].repeat = 1; });
mutation('missing sample rejected', result => { result.measurement.samples.pop(); });
mutation('nonalternating timeout rejected', result => { result.measurement.samples[8].timeout_us = 30000000; });
mutation('count limiter change rejected', result => { result.measurement.samples[0].count = 1; });
mutation('hook omission rejected', result => { result.measurement.samples[2].hook_receipts = []; });
mutation('hook wrong address rejected', result => { result.measurement.samples[2].hook_receipts[0].pc++; });
mutation('unregistered hook in no-hook control rejected', result => { result.measurement.samples[0].hook_receipts = [{ pc: result.measurement.samples[0].begin, size: 4 }]; });
mutation('forged aggregation rejected', result => { result.measurement.groups['empty/none/30000000'].median_ms = 99; });
mutation('bool timing rejected', result => { result.measurement.samples[0].elapsed_ns = true; });
mutation('unsafe integer timing rejected', result => { result.measurement.samples[0].elapsed_ns = Number.MAX_SAFE_INTEGER + 1; });
mutation('nonzero child exit rejected', result => { result.child.returncode = 1; });
mutation('unwaited child rejected', result => { result.child.waited = false; });
mutation('timeout child rejected', result => { result.child.timeout = true; });
mutation('extra child argv rejected', result => { result.child.argv.push('--unexpected'); });
mutation('gameplay timeout mutation rejected', result => { result.plan.gameplay_timeout_ms_unchanged = 0; });
mutation('gameplay claim rejected', result => { result.gameplay_changes = true; });
mutation('before-after source mismatch rejected', result => { result.source_after[0].sha256 = '0'.repeat(64); });
mutation('before-after runtime mismatch rejected', result => { result.runtime_after.core[0].sha256 = '0'.repeat(64); });
mutation('duplicate runtime alias rejected', result => { result.runtime_before.core.push(clone(result.runtime_before.core[0])); result.runtime_after = clone(result.runtime_before); });
mutation('loaded DLL not admitted rejected', result => { result.measurement.loaded_primary_dll = resolve(dirname(result.measurement.loaded_primary_dll), 'wrong.dll'); });
mutation('original backend SHA mismatch rejected', result => { result.source_before[2].sha256 = '0'.repeat(64); result.source_after = clone(result.source_before); });
mutation('missing independent metadata cannot be converted to unchanged claim', result => { result.source_runtime_files_unchanged = true; });

test('raw stdout tampering fails full hash before semantic interpretation', () => {
  const value = fixture(); try { writeFileSync(value.result.raw.stdout.path, Buffer.from('{}\n')); const report = verify(value.resultPath);
    assert.equal(report.status, 'REJECTED'); assert.ok(report.error); } finally { value.cleanup(); }
});

test('duplicate raw JSON key rejected even with recomputed pin', () => {
  const value = fixture(); try { const raw = Buffer.from('{"plan":{},"plan":{},"runtime":{}}\n');
    value.result.raw.stdin = save(value.result.raw.stdin.path, raw); save(value.resultPath, value.result);
    const report = verify(value.resultPath); assert.equal(report.status, 'REJECTED'); assert.match(report.error, /Duplicate JSON key/);
  } finally { value.cleanup(); }
});

test('raw stdout and embedded measurement must be identical', () => {
  const value = fixture(); try { const altered = clone(value.result.measurement); altered.samples[0].elapsed_ns++;
    value.result.raw.stdout = save(value.result.raw.stdout.path, altered); save(value.resultPath, value.result);
    const report = verify(value.resultPath); assert.equal(report.status, 'REJECTED'); assert.match(report.error, /binds embedded/);
  } finally { value.cleanup(); }
});

test('original saved native receipt hash is independently checked', () => {
  const value = fixture(); try { writeFileSync(value.result.runtime_before.receipt.path, Buffer.from('{}\n'));
    const report = verify(value.resultPath); assert.equal(report.status, 'REJECTED'); assert.ok(report.error);
  } finally { value.cleanup(); }
});
